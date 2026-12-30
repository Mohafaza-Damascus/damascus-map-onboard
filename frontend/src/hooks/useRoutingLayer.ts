import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type {
  FilterSpecification,
  Map as MapLibreMap,
  Marker,
} from "maplibre-gl";
import type { RouteResult } from "@/services/routing-api";
import { extractRouteCoordinates, getGeoJSONSource } from "@/lib/map/map-helpers";

export interface RoutingDestination {
  lat: number;
  lon: number;
  title: string;
}

interface UseRoutingLayerOptions {
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  maplibreglRef: MutableRefObject<typeof import("maplibre-gl") | null>;
}

interface RoutingMarkerSpec {
  coordinates: number[];
  color: string;
  title: string;
  side: "top" | "bottom" | null;
  lineName?: string;
}

const ROUTING_SOURCE_ID = "routing-path-source";

const LEGACY_CASING_LAYERS = [
  "routing-path-casing",
  "routing-walk-casing",
  "routing-bus-casing",
];

const ROUTING_LAYERS = [
  "routing-path-line",
  "routing-walk-casing",
  "routing-walk-line",
  "routing-bus-casing",
  "routing-bus-line",
];

const CAR_FILTER: FilterSpecification = [
  "any",
  ["==", ["get", "leg_type"], "car"],
  [
    "all",
    ["!", ["has", "leg_type"]],
    ["!=", ["get", "mode"], "walk"],
    ["!=", ["get", "mode"], "transit"],
  ],
];

const WALK_FILTER: FilterSpecification = [
  "any",
  ["==", ["get", "leg_type"], "walk"],
  ["==", ["get", "leg_type"], "connector"],
  ["all", ["!", ["has", "leg_type"]], ["==", ["get", "mode"], "walk"]],
];

const BUS_FILTER: FilterSpecification = [
  "any",
  ["==", ["get", "leg_type"], "bus"],
  ["all", ["!", ["has", "leg_type"]], ["==", ["get", "mode"], "transit"]],
];

const ROUNDED_LINE_LAYOUT = {
  "line-cap": "round" as const,
  "line-join": "round" as const,
};

function buildRouteData(
  geojson: RouteResult["route_geojson"],
  result?: RouteResult,
): GeoJSON.GeoJSON {
  if (result?.route_legs?.length) {
    return {
      type: "FeatureCollection",
      features: result.route_legs.map((leg) => ({
        ...leg.geojson,
        properties: leg.geojson.properties ?? null,
      })),
    };
  }

  if (geojson.type === "FeatureCollection") {
    return {
      type: "FeatureCollection",
      features: geojson.features.map((feature) => ({
        ...feature,
        properties: feature.properties ?? null,
      })),
    };
  }

  return {
    ...geojson,
    properties: geojson.properties ?? null,
  };
}

function setRoutingLayersVisibility(map: MapLibreMap | null, visible: boolean) {
  if (!map) return;
  const visibility = visible ? "visible" : "none";
  for (const id of ROUTING_LAYERS) {
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, "visibility", visibility);
    }
  }
}

function initRoutingLayers(map: MapLibreMap, routeData: GeoJSON.GeoJSON) {
  map.addSource(ROUTING_SOURCE_ID, {
    type: "geojson",
    data: routeData,
  });

  map.addLayer({
    id: "routing-path-line",
    type: "line",
    source: ROUTING_SOURCE_ID,
    filter: CAR_FILTER,
    layout: ROUNDED_LINE_LAYOUT,
    paint: {
      "line-color": "#3A6962",
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        4.5,
        14,
        6.5,
        17,
        9,
      ],
      "line-opacity": 0.75,
    },
  });

  map.addLayer({
    id: "routing-walk-casing",
    type: "line",
    source: ROUTING_SOURCE_ID,
    filter: WALK_FILTER,
    layout: ROUNDED_LINE_LAYOUT,
    paint: {
      "line-color": "#FFFFFF",
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        6,
        14,
        8.5,
        17,
        11,
      ],
      "line-dasharray": [2, 2],
      "line-opacity": 1,
    },
  });

  map.addLayer({
    id: "routing-walk-line",
    type: "line",
    source: ROUTING_SOURCE_ID,
    filter: WALK_FILTER,
    layout: ROUNDED_LINE_LAYOUT,
    paint: {
      "line-color": "#3A6962",
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        3.5,
        14,
        5.5,
        17,
        8,
      ],
      "line-dasharray": [2, 2],
      "line-opacity": 0.75,
    },
  });

  map.addLayer({
    id: "routing-bus-casing",
    type: "line",
    source: ROUTING_SOURCE_ID,
    filter: BUS_FILTER,
    layout: ROUNDED_LINE_LAYOUT,
    paint: {
      "line-color": "#FFFFFF",
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        9,
        14,
        11.5,
        17,
        14,
      ],
      "line-opacity": 1,
    },
  });

  map.addLayer({
    id: "routing-bus-line",
    type: "line",
    source: ROUTING_SOURCE_ID,
    filter: BUS_FILTER,
    layout: ROUNDED_LINE_LAYOUT,
    paint: {
      "line-color": "#B8912E",
      "line-width": [
        "interpolate",
        ["linear"],
        ["zoom"],
        11,
        5.5,
        14,
        8,
        17,
        10.5,
      ],
      "line-opacity": 0.78,
    },
  });
}

function createRoutingMarkers(
  map: MapLibreMap,
  MarkerClass: (typeof import("maplibre-gl"))["Marker"],
  result: RouteResult,
): Marker[] {
  if (!result.start || !result.end) return [];
  const specs: RoutingMarkerSpec[] = [
    {
      coordinates: [result.start.longitude, result.start.latitude],
      color: "#16a34a",
      title: "البداية",
      side: null,
    },
    {
      coordinates: [result.end.longitude, result.end.latitude],
      color: "#dc2626",
      title: "الوجهة",
      side: null,
    },
  ];

  if (result.recommended_mode === "transit") {
    const busLegs = result.route_legs?.filter((leg) => leg.mode === "bus");
    const stops = busLegs?.length ? busLegs : [result];

    for (const leg of stops) {
      if (leg.boarding) {
        specs.push({
          coordinates: leg.boarding,
          color: "#D99432",
          title: "صعود",
          side: "top",
          lineName: leg.line_name,
        });
      }
      if (leg.alighting) {
        specs.push({
          coordinates: leg.alighting,
          color: "#2684C7",
          title: "نزول",
          side: "bottom",
          lineName: leg.line_name,
        });
      }
    }
  }

  return specs.map(({ coordinates, color, title, side, lineName }) => {
    const element = document.createElement("div");
    element.title = lineName ? `${title}: ${lineName}` : title;
    element.setAttribute("aria-label", element.title);
    element.textContent = side ? title : "";
    element.style.cssText = side
      ? `padding:2px 6px;border-radius:7px;background:${color};color:white;border:1px solid white;font:700 11px/16px sans-serif;white-space:nowrap;box-shadow:0 1px 3px #0005`
      : `width:16px;height:16px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 1px 5px #0008`;

    return new MarkerClass({
      element,
      anchor:
        side === "top" ? "bottom" : side === "bottom" ? "top" : "center",
      offset: [0, side === "top" ? -4 : side === "bottom" ? 4 : 0],
    })
      .setLngLat([coordinates[0], coordinates[1]])
      .addTo(map);
  });
}

function getCoordinatesBounds(
  coords: number[][],
): [[number, number], [number, number]] | null {
  if (!coords.length) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [lon, lat] of coords) {
    if (lon < minX) minX = lon;
    if (lon > maxX) maxX = lon;
    if (lat < minY) minY = lat;
    if (lat > maxY) maxY = lat;
  }

  return [
    [minX, minY],
    [maxX, maxY],
  ];
}
function getRoutingBoundsPadding() {
  const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
  return isMobile
    ? { top: 90, bottom: 260, left: 30, right: 30 }
    : { top: 120, bottom: 90, left: 380, right: 90 };
}

export function useRoutingLayer({
  mapInstanceRef,
  maplibreglRef,
}: UseRoutingLayerOptions) {
  const [routingDestination, setRoutingDestination] =
    useState<RoutingDestination | null>(null);
  const [routePickMode, setRoutePickMode] = useState<"destination" | null>(
    null,
  );
  const routePickModeRef = useRef<"destination" | null>(null);
  const routingMarkersRef = useRef<Marker[]>([]);

  useEffect(() => {
    routePickModeRef.current = routePickMode;
  }, [routePickMode]);

  const clearMarkers = useCallback(() => {
    routingMarkersRef.current.forEach((marker) => marker.remove());
    routingMarkersRef.current = [];
  }, []);
  useEffect(() => clearMarkers, [clearMarkers]);
  const handleApplyRouteGeoJSON = useCallback(
    (geojson: RouteResult["route_geojson"], result?: RouteResult) => {
      const map = mapInstanceRef.current;
      if (!map || !map.isStyleLoaded()) return;

      // إزالة الإطارات البيضاء القديمة للمسارات نهائياً
      for (const id of LEGACY_CASING_LAYERS) {
        if (map.getLayer(id)) {
          map.removeLayer(id);
        }
      }

      const routeData = buildRouteData(geojson, result);
      const source = getGeoJSONSource(map, ROUTING_SOURCE_ID);

      if (source) {
        source.setData(routeData);
      } else {
        initRoutingLayers(map, routeData);
      }

      setRoutingLayersVisibility(map, true);

      clearMarkers();
      const MarkerClass = maplibreglRef.current?.Marker;
      if (MarkerClass && result?.start && result?.end) {
        routingMarkersRef.current = createRoutingMarkers(
          map,
          MarkerClass,
          result,
        );
      }

      const bounds = getCoordinatesBounds(extractRouteCoordinates(routeData));
      if (bounds) {
        map.fitBounds(bounds, {
          padding: getRoutingBoundsPadding(),
          duration: 1600,
        });
      }
    },
    [mapInstanceRef, maplibreglRef, clearMarkers],
  );

  const handleClearRoute = useCallback(() => {
    setRoutingLayersVisibility(mapInstanceRef.current, false);
    clearMarkers();
    setRoutePickMode(null);
  }, [mapInstanceRef, clearMarkers]);

  return {
    routingDestination,
    setRoutingDestination,
    routePickMode,
    setRoutePickMode,
    routePickModeRef,
    handleApplyRouteGeoJSON,
    handleClearRoute,
  };
}