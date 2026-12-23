import { useCallback, useState } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { SearchResultItem } from "@/components/search/DamasceneSearchBar";
import { getGeoJSONSource } from "@/lib/map/map-helpers";

interface UseSelectedStreetOptions {
  mapInstanceRef: React.MutableRefObject<MapLibreMap | null>;
}

export function useSelectedStreet({
  mapInstanceRef,
}: UseSelectedStreetOptions) {
  const [selectedStreet, setSelectedStreet] =
    useState<SearchResultItem | null>(null);

  const clearSelectedStreet = useCallback(() => {
    setSelectedStreet(null);
    const map = mapInstanceRef.current;
    if (!map) return;
    if (map.getLayer("selected-street-casing")) {
      map.setLayoutProperty("selected-street-casing", "visibility", "none");
    }
    if (map.getLayer("selected-street-line")) {
      map.setLayoutProperty("selected-street-line", "visibility", "none");
    }
  }, [mapInstanceRef]);

  const handleHighlightStreet = useCallback(
    (street: SearchResultItem) => {
      const map = mapInstanceRef.current;
      if (!map || !map.isStyleLoaded()) return;

      setSelectedStreet(street);

      if (street.geometry) {
        const geojsonData: GeoJSON.Feature = {
          type: "Feature",
          properties: { title: street.title },
          geometry: street.geometry,
        };

        const source = getGeoJSONSource(map, "selected-street-source");
        if (source) {
          source.setData(geojsonData);
        } else {
          map.addSource("selected-street-source", {
            type: "geojson",
            data: geojsonData,
          });

          map.addLayer({
            id: "selected-street-casing",
            type: "line",
            source: "selected-street-source",
            paint: {
              "line-color": "#064239",
              "line-width": 8.0,
              "line-opacity": 0.85,
            },
          });

          map.addLayer({
            id: "selected-street-line",
            type: "line",
            source: "selected-street-source",
            paint: {
              "line-color": "#c8a76a",
              "line-width": 4.5,
              "line-opacity": 0.95,
            },
          });
        }
      }

      if (map.getLayer("selected-street-casing")) {
        map.setLayoutProperty(
          "selected-street-casing",
          "visibility",
          "visible",
        );
      }
      if (map.getLayer("selected-street-line")) {
        map.setLayoutProperty("selected-street-line", "visibility", "visible");
      }

      if (
        street.bbox &&
        Array.isArray(street.bbox) &&
        street.bbox.length === 4
      ) {
        const [minX, minY, maxX, maxY] = street.bbox;
        map.fitBounds(
          [
            [minX, minY],
            [maxX, maxY],
          ],
          {
            padding: { top: 90, bottom: 90, left: 60, right: 60 },
            maxZoom: 16.5,
            duration: 1400,
          },
        );
      } else if (street.coordinates) {
        map.flyTo({ center: street.coordinates, zoom: 16.5, duration: 1200 });
      }
    },
    [mapInstanceRef],
  );

  return {
    selectedStreet,
    handleHighlightStreet,
    clearSelectedStreet,
  };
}