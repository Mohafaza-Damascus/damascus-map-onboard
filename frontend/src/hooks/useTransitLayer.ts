import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type {
  TransitLine,
  TransitStop,
} from "@/components/transit/TransitDrawer";
import { loadTransitLines } from "@/services/map-data-api";
import {
  createStopMarkerElement,
  createTerminalMarkerElement,
  getGeoJSONSource,
} from "@/lib/map/map-helpers";

type MapLibreModule = typeof import("maplibre-gl");
type TransitLineResponse = TransitLine & { routes: Partial<TransitLine>[] };

const TRANSIT_SOURCE_ID = "selected-transit-source";
const TRANSIT_SHADOW_LAYER_ID = "selected-transit-shadow";
const TRANSIT_CASING_LAYER_ID = "selected-transit-casing";
const TRANSIT_LINE_LAYER_ID = "selected-transit-line";
const TRANSIT_RETURN_LAYER_ID = "selected-transit-return";

const TRANSIT_LAYERS = [
  TRANSIT_SHADOW_LAYER_ID,
  TRANSIT_CASING_LAYER_ID,
  TRANSIT_LINE_LAYER_ID,
  TRANSIT_RETURN_LAYER_ID,
];

function setTransitLayersVisibility(map: MapLibreMap, visible: boolean) {
  const visibility = visible ? "visible" : "none";
  for (const id of TRANSIT_LAYERS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visibility);
    }
  }
}

function buildTransitRouteData(
  displayedRoutes: TransitLine[],
  selectedRouteId: TransitLine["route_id"],
): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: displayedRoutes.map((item) => ({
      type: "Feature",
      geometry: item.geometry,
      properties: {
        color: item.color,
        code: item.code,
        name: item.name,
        selected: item.route_id === selectedRouteId,
      },
    })),
  };
}

function initTransitLayers(
  map: MapLibreMap,
  geojsonData: GeoJSON.FeatureCollection,
) {
  map.addSource(TRANSIT_SOURCE_ID, {
    type: "geojson",
    data: geojsonData,
  });

  map.addLayer({
    id: TRANSIT_SHADOW_LAYER_ID,
    type: "line",
    source: TRANSIT_SOURCE_ID,
    paint: {
      "line-color": "#032d27",
      "line-width": 12.0,
      "line-opacity": 0.35,
      "line-blur": 3.5,
    },
  });

  map.addLayer({
    id: TRANSIT_CASING_LAYER_ID,
    type: "line",
    source: TRANSIT_SOURCE_ID,
    paint: {
      "line-color": "#ffffff",
      "line-width": 8.5,
      "line-opacity": 0.98,
    },
  });

  map.addLayer({
    id: TRANSIT_LINE_LAYER_ID,
    type: "line",
    source: TRANSIT_SOURCE_ID,
    filter: ["==", ["get", "selected"], true],
    paint: {
      "line-color": ["get", "color"],
      "line-width": 5.5,
      "line-opacity": 1.0,
    },
  });

  map.addLayer({
    id: TRANSIT_RETURN_LAYER_ID,
    type: "line",
    source: TRANSIT_SOURCE_ID,
    filter: ["==", ["get", "selected"], false],
    paint: {
      "line-color": ["get", "color"],
      "line-width": 4,
      "line-opacity": 0.8,
      "line-dasharray": [2, 2],
    },
  });
}

function createTransitMarkers(
  map: MapLibreMap,
  maplibregl: MapLibreModule,
  line: TransitLine,
): Marker[] {
  const markers: Marker[] = [];

  const startEl = createTerminalMarkerElement(
    `انطلاق: ${line.start_terminal.name.split("/")[0]}`,
    "#10b981",
    true,
  );
  markers.push(
    new maplibregl.Marker({ element: startEl, anchor: "bottom" })
      .setLngLat(line.start_terminal.coordinates)
      .addTo(map),
  );

  const destEl = createTerminalMarkerElement(
    `وصول: ${line.destination_terminal.name.split("/")[0]}`,
    "#ea580c",
    false,
    "🏁",
  );
  markers.push(
    new maplibregl.Marker({ element: destEl, anchor: "bottom" })
      .setLngLat(line.destination_terminal.coordinates)
      .addTo(map),
  );

  line.stops.forEach((stop, idx) => {
    if (idx === 0 || idx === line.stops.length - 1) return;

    const stopEl = createStopMarkerElement(
      idx + 1,
      line.color,
      `موقف ${idx + 1}: ${stop.name}`,
    );
    stopEl.addEventListener("click", (e) => {
      e.stopPropagation();
      map.flyTo({ center: stop.coordinates, zoom: 16, duration: 600 });
    });

    markers.push(
      new maplibregl.Marker({ element: stopEl, anchor: "center" })
        .setLngLat(stop.coordinates)
        .addTo(map),
    );
  });

  return markers;
}

function fitTransitRouteBounds(
  map: MapLibreMap,
  maplibregl: MapLibreModule,
  displayedRoutes: TransitLine[],
) {
  const bounds = new maplibregl.LngLatBounds();
  for (const item of displayedRoutes) {
    item.geometry.coordinates.forEach((pt: [number, number]) =>
      bounds.extend(pt),
    );
  }

  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  map.fitBounds(bounds, {
    padding: isMobile
      ? { top: 90, bottom: 280, left: 30, right: 30 }
      : { top: 90, bottom: 90, left: 400, right: 90 },
    maxZoom: 15.5,
    duration: 1000,
  });
}

interface UseTransitLayerOptions {
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  maplibreglRef: MutableRefObject<MapLibreModule | null>;
}

export function useTransitLayer({
  mapInstanceRef,
  maplibreglRef,
}: UseTransitLayerOptions) {
  const [isTransitDrawerOpen, setIsTransitDrawerOpen] = useState(false);
  const [transitLines, setTransitLines] = useState<TransitLine[]>([]);
  const [selectedTransitLine, setSelectedTransitLine] =
    useState<TransitLine | null>(null);
  const transitMarkersRef = useRef<Marker[]>([]);

  const clearMarkers = useCallback(() => {
    transitMarkersRef.current.forEach((marker) => marker.remove());
    transitMarkersRef.current = [];
  }, []);

  useEffect(() => {
    let active = true;

    loadTransitLines()
      .then((data) => {
        if (!active || !data?.results) return;

        setTransitLines(
          data.results.flatMap((line: TransitLineResponse) =>
            line.routes
              .filter((route) => route.geometry?.coordinates?.length)
              .map((route) => ({
                ...line,
                ...route,
                name: line.name,
              })),
          ),
        );
      })
      .catch((err) => {
        if (active) {
          console.warn("Failed to load transit lines:", err);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const renderSelectedTransitRoute = useCallback(
    (map: MapLibreMap, line: TransitLine | null) => {
      if (!map || !map.isStyleLoaded()) return;

      clearMarkers();

      if (!line) {
        setTransitLayersVisibility(map, false);
        return;
      }

      const counterpart = transitLines.find(
        (item) => item.id === line.id && item.direction !== line.direction,
      );
      const displayedRoutes = counterpart ? [line, counterpart] : [line];
      const geojsonData = buildTransitRouteData(displayedRoutes, line.route_id);

      const transitSource = getGeoJSONSource(map, TRANSIT_SOURCE_ID);
      if (transitSource) {
        transitSource.setData(geojsonData);
      } else {
        initTransitLayers(map, geojsonData);
      }

      setTransitLayersVisibility(map, true);
      if (map.getLayer(TRANSIT_LINE_LAYER_ID)) {
        map.setPaintProperty(TRANSIT_LINE_LAYER_ID, "line-color", line.color);
      }

      const maplibregl = maplibreglRef.current;
      if (!maplibregl) return;

      transitMarkersRef.current = createTransitMarkers(map, maplibregl, line);

      if (line.geometry?.coordinates?.length) {
        fitTransitRouteBounds(map, maplibregl, displayedRoutes);
      }
    },
    [transitLines, maplibreglRef, clearMarkers],
  );

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      renderSelectedTransitRoute(map, selectedTransitLine);
    }
  }, [selectedTransitLine, renderSelectedTransitRoute, mapInstanceRef]);

  useEffect(() => clearMarkers, [clearMarkers]);

  const handleSelectTransitStop = useCallback(
    (stop: TransitStop) => {
      const map = mapInstanceRef.current;
      if (!map) return;
      map.flyTo({
        center: stop.coordinates,
        zoom: 16,
        duration: 800,
        essential: true,
      });
    },
    [mapInstanceRef],
  );

  return {
    isTransitDrawerOpen,
    setIsTransitDrawerOpen,
    transitLines,
    selectedTransitLine,
    setSelectedTransitLine,
    handleSelectTransitStop,
  };
}