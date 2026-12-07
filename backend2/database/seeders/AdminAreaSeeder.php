<?php

namespace Database\Seeders;

use App\Models\AdminArea;
use App\Models\Place;
use App\Models\Street;
use App\Support\Geometry;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class AdminAreaSeeder extends Seeder
{
    private const RETIRED_AREA_REPLACEMENTS = [
        352 => 361,
        407 => 397,
        422 => 406,
        458 => 370,
    ];

    private const RENAMED_AREA_IDS = [397, 406, 439];

    public function run(): void
    {
        $path = database_path('seeders/data/damascus_admin_areas.geojson');

        if (! is_file($path)) {
            $this->command->error("GeoJSON file not found: {$path}");

            return;
        }

        // الأعلى مستوى أولاً حتى يكون الأب موجود قبل الابن (FK)
        $features = collect(json_decode(file_get_contents($path), true)['features'] ?? [])
            ->sortBy(fn ($f) => $f['properties']['level'])
            ->values();

        $this->command->info("Found {$features->count()} features in GeoJSON. Beginning import...");

        // id => name_ar، لحساب search_text (اسم الأب) بدون الاعتماد على أحداث الموديل
        $names = $features
            ->mapWithKeys(fn ($f) => [$f['properties']['id'] => $f['properties']['name_ar']])
            ->all();

        $areaTargets = $features
            ->filter(fn ($feature) => $feature['properties']['level'] === 10)
            ->map(fn ($feature) => [
                'id' => $feature['properties']['id'],
                'geometry' => $feature['geometry'],
                'bounds' => Geometry::bounds($feature['geometry']),
            ])
            ->values()
            ->all();

        DB::transaction(function () use ($features, $names, $areaTargets) {
            // unguarded لأن id مو بالـ $fillable ونحن بدنا نحافظ على نفس الـ ids القديمة
            Model::unguarded(function () use ($features, $names) {
                foreach ($features as $feature) {
                    AdminArea::updateOrCreate(
                        ['id' => $feature['properties']['id']],
                        $this->attributesFor($feature, $names)
                    );
                }
            });

            $this->refreshLinkedRecords($areaTargets);

            if (AdminArea::where('parent_id', 352)->exists()) {
                throw new \RuntimeException('Cannot retire municipality 352 while it still has child areas.');
            }

            $retiredIds = array_keys(self::RETIRED_AREA_REPLACEMENTS);
            if (Place::whereIn('admin_area_id', $retiredIds)->exists()
                || Street::whereIn('admin_area_id', $retiredIds)->exists()) {
                throw new \RuntimeException('Some places or streets still reference retired administrative areas.');
            }

            AdminArea::whereIn('id', $retiredIds)->delete();

            // لأننا أدخلنا ids يدوياً، لازم نحرّك الـ sequence وإلا أي إدخال جديد رح يتعارض
            if (DB::getDriverName() === 'pgsql') {
                DB::statement("SELECT setval(pg_get_serial_sequence('admin_areas', 'id'), (SELECT COALESCE(MAX(id), 1) FROM admin_areas))");
            }
        });

        $this->command->info("Imported {$features->count()} administrative areas");
    }

    /**
     * @param  array<int, array{id: int, geometry: array, bounds: ?array}>  $areaTargets
     */
    private function refreshLinkedRecords(array $areaTargets): void
    {
        $affectedIds = array_values(array_unique([
            ...array_keys(self::RETIRED_AREA_REPLACEMENTS),
            ...self::RENAMED_AREA_IDS,
        ]));

        foreach ([
            [Place::class, 'longitude', 'latitude'],
            [Street::class, 'center_lon', 'center_lat'],
        ] as [$modelClass, $longitudeField, $latitudeField]) {
            $modelClass::query()
                ->whereIn('admin_area_id', $affectedIds)
                ->orderBy('id')
                ->chunkById(500, function ($records) use ($areaTargets, $longitudeField, $latitudeField) {
                    foreach ($records as $record) {
                        $areaId = (int) $record->admin_area_id;

                        if (array_key_exists($areaId, self::RETIRED_AREA_REPLACEMENTS)) {
                            $record->admin_area_id = $this->findAreaForPoint(
                                (float) $record->{$longitudeField},
                                (float) $record->{$latitudeField},
                                $areaTargets
                            ) ?? self::RETIRED_AREA_REPLACEMENTS[$areaId];
                        }

                        $record->save();
                    }
                });
        }
    }

    /**
     * @param  array<int, array{id: int, geometry: array, bounds: ?array}>  $areaTargets
     */
    private function findAreaForPoint(float $longitude, float $latitude, array $areaTargets): ?int
    {
        foreach ($areaTargets as $area) {
            $bounds = $area['bounds'];
            if ($bounds === null
                || $longitude < $bounds[0]
                || $latitude < $bounds[1]
                || $longitude > $bounds[2]
                || $latitude > $bounds[3]) {
                continue;
            }

            if (Geometry::pointInGeometry($longitude, $latitude, $area['geometry'])) {
                return $area['id'];
            }
        }

        return null;
    }

    /**
     * @param  array<string, mixed>  $feature
     * @param  array<int, string>  $names  id => name_ar
     * @return array<string, mixed>
     */
    private function attributesFor(array $feature, array $names): array
    {
        $p = $feature['properties'];
        $parentName = isset($p['parent_id']) ? ($names[$p['parent_id']] ?? null) : null;

        return [
            'level' => $p['level'],
            'parent_id' => $p['parent_id'] ?? null,
            'name_ar' => $p['name_ar'],
            'name_en' => $p['name_en'] ?? '',
            'code' => $p['code'] ?? '',
            'pcode' => $p['pcode'] ?? null,
            'boundary' => $feature['geometry'],
            // نحسبه هون صراحةً: ما بنعتمد على أحداث الموديل لأنها بتتعطّل بـ WithoutModelEvents
            'search_text' => AdminArea::searchTextFor($p['name_ar'], $p['name_en'] ?? '', $parentName, $p['code'] ?? ''),
        ];
    }
}
