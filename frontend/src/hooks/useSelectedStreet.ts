import { useCallback, useState, type MutableRefObject } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { SearchResultItem } from "@/components/search/DamasceneSearchBar";
import { getGeoJSONSource } from "@/lib/map/map-helpers";

const STREET_SOURCE_ID = "selected-street-source";
const STREET_CASING_LAYER_ID = "selected-street-casing";
const STREET_LINE_LAYER_ID = "selected-street-line";
const STREET_LAYERS = [STREET_CASING_LAYER_ID, STREET_LINE_LAYER_ID];
const STREET_FOCUS_ZOOM = 16.5;

function setStreetLayersVisibility(map: MapLibreMap | null, visible: boolean) {
  if (!map) return;
  const visibility = visible ? "visible" : "none";
  for (const id of STREET_LAYERS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visibility);
    }
  }
}

function initStreetLayers(map: MapLibreMap, data: GeoJSON.Feature) {
  map.addSource(STREET_SOURCE_ID, {
    type: "geojson",
    data,
  });

  map.addLayer({
    id: STREET_CASING_LAYER_ID,
    type: "line",
    source: STREET_SOURCE_ID,
    paint: {
      "line-color": "#064239",
      "line-width": 8.0,
      "line-opacity": 0.85,
    },
  });

  map.addLayer({
    id: STREET_LINE_LAYER_ID,
    type: "line",
    source: STREET_SOURCE_ID,
    paint: {
      "line-color": "#c8a76a",
      "line-width": 4.5,
      "line-opacity": 0.95,
    },
  });
}

interface UseSelectedStreetOptions {
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
}

export function useSelectedStreet({
  mapInstanceRef,
}: UseSelectedStreetOptions) {
  const [selectedStreet, setSelectedStreet] =
    useState<SearchResultItem | null>(null);

  const clearSelectedStreet = useCallback(() => {
    setSelectedStreet(null);
    setStreetLayersVisibility(mapInstanceRef.current, false);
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

        const source = getGeoJSONSource(map, STREET_SOURCE_ID);
        if (source) {
          source.setData(geojsonData);
        } else {
          initStreetLayers(map, geojsonData);
        }
        setStreetLayersVisibility(map, true);
      } else {
        setStreetLayersVisibility(map, false);
      }

   

      if (Array.isArray(street.bbox) && street.bbox.length === 4) {
        const [minX, minY, maxX, maxY] = street.bbox;
        map.fitBounds(
          [
            [minX, minY],
            [maxX, maxY],
          ],
          {
            padding: { top: 90, bottom: 90, left: 60, right: 60 },
            maxZoom: STREET_FOCUS_ZOOM,
            duration: 1400,
          },
        );
      } else if (street.coordinates) {
        map.flyTo({
          center: street.coordinates,
          zoom: STREET_FOCUS_ZOOM,
          duration: 1200,
        });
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