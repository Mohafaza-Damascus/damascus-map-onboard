import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from places.geo_lookup import geometry_bounds, point_in_geometry
from places.models import AdminArea, Place, Street


RETIRED_AREA_REPLACEMENTS = {
    352: 361,
    407: 397,
    422: 406,
    458: 370,
}
RENAMED_AREA_IDS = [397, 406, 439]


def area_for_point(longitude, latitude, area_targets):
    for area in area_targets:
        bounds = area['bounds']
        if (
            bounds is None
            or longitude < bounds[0]
            or latitude < bounds[1]
            or longitude > bounds[2]
            or latitude > bounds[3]
        ):
            continue
        if point_in_geometry(longitude, latitude, area['geometry']):
            return area['id']
    return None


class Command(BaseCommand):
    help = "Import Damascus sectors, municipalities and neighborhoods from GeoJSON"

    @transaction.atomic
    def handle(self, *args, **options):
        geojson_path = Path(__file__).resolve().parent.parent.parent.parent / "data" / "damascus_admin_areas.geojson"
        
        if not geojson_path.exists():
            self.stderr.write(self.style.ERROR(f"GeoJSON file not found: {geojson_path}"))
            return

        with open(geojson_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        features = data.get("features", [])
        self.stdout.write(f"Found {len(features)} features in GeoJSON. Beginning import...")
        area_targets = [
            {
                'id': feature['properties']['id'],
                'geometry': feature['geometry'],
                'bounds': geometry_bounds(feature['geometry']),
            }
            for feature in features
            if feature['properties']['level'] == 10
        ]

        for feature in sorted(features, key=lambda item: item["properties"]["level"]):
            props = feature["properties"]
            AdminArea.objects.update_or_create(
                id=props["id"],
                defaults={
                    "level": props["level"], "parent_id": props["parent_id"],
                    "name_ar": props["name_ar"], "name_en": props.get("name_en") or "",
                    "code": props.get("code") or "", "pcode": props.get("pcode"),
                    "boundary": feature["geometry"],
                },
            )

        self._refresh_linked_records(area_targets)

        if AdminArea.objects.filter(parent_id=352).exists():
            raise CommandError('Cannot retire municipality 352 while it still has child areas.')

        retired_ids = list(RETIRED_AREA_REPLACEMENTS)
        if (
            Place.objects.filter(admin_area_id__in=retired_ids).exists()
            or Street.objects.filter(admin_area_id__in=retired_ids).exists()
        ):
            raise CommandError('Some places or streets still reference retired administrative areas.')

        AdminArea.objects.filter(id__in=retired_ids).delete()
        self.stdout.write(self.style.SUCCESS(f"Imported {len(features)} administrative areas"))

    def _refresh_linked_records(self, area_targets):
        affected_ids = set(RETIRED_AREA_REPLACEMENTS) | set(RENAMED_AREA_IDS)
        for model, longitude_field, latitude_field in (
            (Place, 'longitude', 'latitude'),
            (Street, 'center_lon', 'center_lat'),
        ):
            last_id = 0
            while True:
                records = list(
                    model.objects
                    .filter(admin_area_id__in=affected_ids, id__gt=last_id)
                    .order_by('id')[:500]
                )
                if not records:
                    break

                for record in records:
                    area_id = record.admin_area_id
                    if area_id in RETIRED_AREA_REPLACEMENTS:
                        record.admin_area_id = area_for_point(
                            getattr(record, longitude_field),
                            getattr(record, latitude_field),
                            area_targets,
                        ) or RETIRED_AREA_REPLACEMENTS[area_id]
                    record.save(update_fields=['admin_area', 'search_text'])
                last_id = records[-1].id
