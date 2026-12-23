import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import type { TransitLine, TransitStop } from "@/components/transit/TransitDrawer";
import { loadTransitLines } from "@/services/map-data-api";
import {
  createStopMarkerElement,
  createTerminalMarkerElement,
  getGeoJSONSource,
} from "@/lib/map/map-helpers";

interface UseTransitLayerOptions {
  mapInstanceRef: React.MutableRefObject<MapLibreMap | null>;
  maplibreglRef: React.MutableRefObject<typeof import("maplibre-gl") | null>;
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

  useEffect(() => {
    let active = true;

    loadTransitLines()
      .then((data) => {
        if (!active || !data?.results) return;

        setTransitLines(
          data.results.flatMap(
            (line: TransitLine & { routes: Partial<TransitLine>[] }) =>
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

      transitMarkersRef.current.forEach((m) => m.remove());
      transitMarkersRef.current = [];

      const maplibregl = maplibreglRef.current;

      if (!line) {
        [
          "selected-transit-line",
          "selected-transit-return",
          "selected-transit-casing",
          "selected-transit-shadow",
        ].forEach((id) => {
          if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", "none");
        });
        return;
      }

      const counterpart = transitLines.find(
        (item) => item.id === line.id && item.direction !== line.direction,
      );
      const displayedRoutes = counterpart ? [line, counterpart] : [line];
      const geojsonData: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: displayedRoutes.map((item) => ({
          type: "Feature",
          geometry: item.geometry,
          properties: {
            color: item.color,
            code: item.code,
            name: item.name,
            selected: item.route_id === line.route_id,
          },
        })),
      };

      const transitSource = getGeoJSONSource(map, "selected-transit-source");
      if (transitSource) {
        transitSource.setData(geojsonData);
      } else {
        map.addSource("selected-transit-source", {
          type: "geojson",
          data: geojsonData,
        });
        map.addLayer({
          id: "selected-transit-shadow",
          type: "line",
          source: "selected-transit-source",
          paint: {
            "line-color": "#032d27",
            "line-width": 12.0,
            "line-opacity": 0.35,
            "line-blur": 3.5,
          },
        });
        map.addLayer({
          id: "selected-transit-casing",
          type: "line",
          source: "selected-transit-source",
          paint: {
            "line-color": "#ffffff",
            "line-width": 8.5,
            "line-opacity": 0.98,
          },
        });
        map.addLayer({
          id: "selected-transit-line",
          type: "line",
          source: "selected-transit-source",
          filter: ["==", ["get", "selected"], true],
          paint: {
            "line-color": ["get", "color"],
            "line-width": 5.5,
            "line-opacity": 1.0,
          },
        });
        map.addLayer({
          id: "selected-transit-return",
          type: "line",
          source: "selected-transit-source",
          filter: ["==", ["get", "selected"], false],
          paint: {
            "line-color": ["get", "color"],
            "line-width": 4,
            "line-opacity": 0.8,
            "line-dasharray": [2, 2],
          },
        });
      }

      [
        "selected-transit-shadow",
        "selected-transit-casing",
        "selected-transit-line",
        "selected-transit-return",
      ].forEach((id) => {
        if (map.getLayer(id))
          map.setLayoutProperty(id, "visibility", "visible");
      });
      map.setPaintProperty("selected-transit-line", "line-color", line.color);

      if (maplibregl) {
        const startEl = createTerminalMarkerElement(
          `انطلاق: ${line.start_terminal.name.split("/")[0]}`,
          "#10b981",
          true,
        );
        transitMarkersRef.current.push(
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
        transitMarkersRef.current.push(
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
          transitMarkersRef.current.push(
            new maplibregl.Marker({ element: stopEl, anchor: "center" })
              .setLngLat(stop.coordinates)
              .addTo(map),
          );
        });

        if (line.geometry?.coordinates?.length) {
          const bounds = new maplibregl.LngLatBounds();
          displayedRoutes.forEach((item) =>
            item.geometry.coordinates.forEach((pt: [number, number]) =>
              bounds.extend(pt),
            ),
          );
          const isMobile =
            typeof window !== "undefined" && window.innerWidth < 640;
          map.fitBounds(bounds, {
            padding: isMobile
              ? { top: 90, bottom: 280, left: 30, right: 30 }
              : { top: 90, bottom: 90, left: 400, right: 90 },
            maxZoom: 15.5,
            duration: 1000,
          });
        }
      }
    },
    [transitLines, maplibreglRef],
  );

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      renderSelectedTransitRoute(map, selectedTransitLine);
    }
  }, [selectedTransitLine, renderSelectedTransitRoute, mapInstanceRef]);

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