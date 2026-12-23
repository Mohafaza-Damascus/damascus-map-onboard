import { useCallback, useEffect, useRef, useState } from "react";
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
  mapInstanceRef: React.MutableRefObject<MapLibreMap | null>;
  maplibreglRef: React.MutableRefObject<typeof import("maplibre-gl") | null>;
}

const ROUTING_LAYERS = [
  "routing-path-line",
  "routing-walk-casing",
  "routing-walk-line",
  "routing-bus-casing",
  "routing-bus-line",
];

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

  const handleApplyRouteGeoJSON = useCallback(
    (geojson: RouteResult["route_geojson"], result?: RouteResult) => {
      const map = mapInstanceRef.current;
      if (!map || !map.isStyleLoaded()) return;

      // إزالة الإطارات البيضاء القديمة للمسارات نهائياً
      [
        "routing-path-casing",
        "routing-walk-casing",
        "routing-bus-casing",
      ].forEach((id) => {
        if (map.getLayer(id)) {
          map.removeLayer(id);
        }
      });

      const routeData: GeoJSON.GeoJSON = result?.route_legs?.length
        ? {
            type: "FeatureCollection",
            features: result.route_legs.map((leg) => ({
              ...leg.geojson,
              properties: leg.geojson.properties ?? null,
            })),
          }
        : geojson.type === "FeatureCollection"
          ? {
              type: "FeatureCollection",
              features: geojson.features.map((feature) => ({
                ...feature,
                properties: feature.properties ?? null,
              })),
            }
          : {
              ...geojson,
              properties: geojson.properties ?? null,
            };

      const source = getGeoJSONSource(map, "routing-path-source");
      if (source) {
        source.setData(routeData);
      } else {
        map.addSource("routing-path-source", {
          type: "geojson",
          data: routeData,
        });

        const carFilter: FilterSpecification = [
          "any",
          ["==", ["get", "leg_type"], "car"],
          [
            "all",
            ["!", ["has", "leg_type"]],
            ["!=", ["get", "mode"], "walk"],
            ["!=", ["get", "mode"], "transit"],
          ],
        ];
        const walkFilter: FilterSpecification = [
          "any",
          ["==", ["get", "leg_type"], "walk"],
          ["==", ["get", "leg_type"], "connector"],
          ["all", ["!", ["has", "leg_type"]], ["==", ["get", "mode"], "walk"]],
        ];
        const busFilter: FilterSpecification = [
          "any",
          ["==", ["get", "leg_type"], "bus"],
          ["all", ["!", ["has", "leg_type"]], ["==", ["get", "mode"], "transit"]],
        ];
        const roundedLineLayout = {
          "line-cap": "round" as const,
          "line-join": "round" as const,
        };

        map.addLayer({
          id: "routing-path-line",
          type: "line",
          source: "routing-path-source",
          filter: carFilter,
          layout: roundedLineLayout,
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
          source: "routing-path-source",
          filter: walkFilter,
          layout: roundedLineLayout,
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
          source: "routing-path-source",
          filter: walkFilter,
          layout: roundedLineLayout,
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
          source: "routing-path-source",
          filter: busFilter,
          layout: roundedLineLayout,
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
          source: "routing-path-source",
          filter: busFilter,
          layout: roundedLineLayout,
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

      ROUTING_LAYERS.forEach((id) => {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, "visibility", "visible");
        }
      });

      routingMarkersRef.current.forEach((marker) => marker.remove());
      routingMarkersRef.current = [];
      const MarkerClass = maplibreglRef.current?.Marker;
      if (MarkerClass && result?.start && result?.end) {
        const points: Array<
          [number[], string, string, "top" | "bottom" | null, string?]
        > = [
          [
            [result.start.longitude, result.start.latitude],
            "#16a34a",
            "البداية",
            null,
          ],
          [
            [result.end.longitude, result.end.latitude],
            "#dc2626",
            "الوجهة",
            null,
          ],
        ];
        if (result.recommended_mode === "transit") {
          const busLegs = result.route_legs?.filter(
            (leg) => leg.mode === "bus",
          );
          const stops = busLegs?.length ? busLegs : [result];
          stops.forEach((leg) => {
            if (leg.boarding)
              points.push([
                leg.boarding,
                "#D99432",
                "صعود",
                "top",
                leg.line_name,
              ]);
            if (leg.alighting)
              points.push([
                leg.alighting,
                "#2684C7",
                "نزول",
                "bottom",
                leg.line_name,
              ]);
          });
        }
        points.forEach(([coordinates, color, title, side, lineName]) => {
          const element = document.createElement("div");
          element.title = lineName ? `${title}: ${lineName}` : title;
          element.setAttribute("aria-label", element.title);
          element.textContent = side ? title : "";
          element.style.cssText = side
            ? `padding:2px 6px;border-radius:7px;background:${color};color:white;border:1px solid white;font:700 11px/16px sans-serif;white-space:nowrap;box-shadow:0 1px 3px #0005`
            : `width:16px;height:16px;border-radius:50%;background:${color};border:3px solid white;box-shadow:0 1px 5px #0008`;
          routingMarkersRef.current.push(
            new MarkerClass({
              element,
              anchor:
                side === "top"
                  ? "bottom"
                  : side === "bottom"
                    ? "top"
                    : "center",
              offset: [0, side === "top" ? -4 : side === "bottom" ? 4 : 0],
            })
              .setLngLat([coordinates[0], coordinates[1]])
              .addTo(map),
          );
        });
      }

      const coords = extractRouteCoordinates(routeData);
      if (coords.length) {
        let minX = 999,
          minY = 999,
          maxX = -999,
          maxY = -999;
        coords.forEach((pt) => {
          if (pt[0] < minX) minX = pt[0];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[1] > maxY) maxY = pt[1];
        });
        map.fitBounds(
          [
            [minX, minY],
            [maxX, maxY],
          ],
          {
            padding: { top: 120, bottom: 90, left: 380, right: 90 },
            duration: 1600,
          },
        );
      }
    },
    [mapInstanceRef, maplibreglRef],
  );

  const handleClearRoute = useCallback(() => {
    const map = mapInstanceRef.current;
    ROUTING_LAYERS.forEach((id) => {
      if (map?.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
    });
    routingMarkersRef.current.forEach((marker) => marker.remove());
    routingMarkersRef.current = [];
    setRoutePickMode(null);
  }, [mapInstanceRef]);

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