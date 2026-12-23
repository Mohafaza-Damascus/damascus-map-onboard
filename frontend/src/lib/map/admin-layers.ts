import type {
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapLayerMouseEvent,
  MapMouseEvent,
} from "maplibre-gl";
import type { MutableRefObject } from "react";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import type { AdminAreasGeoJSON } from "@/services/map-data-api";
import { isEventHandled, markEventHandled } from "@/lib/map/map-helpers";

export interface HoveredAdminArea {
  name_ar: string;
  level: number;
  parent_name_ar?: string;
  neighborhoods_count?: number;
  point?: { x: number; y: number };
}

export interface SetupAdminLayersDeps {
  map: MapLibreMap;
  adminGeoJsonRef: MutableRefObject<AdminAreasGeoJSON | null>;
  showAdminAreasRef: MutableRefObject<boolean>;
  selectedCategoriesRef: MutableRefObject<string[]>;
  routePickModeRef: MutableRefObject<"destination" | null>;
  selectedPlaceRef: MutableRefObject<unknown | null>;
  hoveredSectorIdRef: MutableRefObject<number | null>;
  hoveredMunIdRef: MutableRefObject<number | null>;
  hoveredNeighIdRef: MutableRefObject<number | null>;
  selectedMunIdRef: MutableRefObject<number | null>;
  selectedNeighIdRef: MutableRefObject<number | null>;
  setHoveredAdminArea: (area: HoveredAdminArea | null) => void;
  setRoutingDestination: (dest: {
    lon: number;
    lat: number;
    title: string;
  }) => void;
  setRoutePickMode: (mode: "destination" | null) => void;
  onSelectAdminSector: (sector: AdminAreaProperties) => void;
  onSelectMunicipality: (
    props: AdminAreaProperties,
    feature?: MapGeoJSONFeature,
  ) => void;
  onSelectNeighborhood: (
    props: AdminAreaProperties,
    feature?: MapGeoJSONFeature,
  ) => void;
  onResetToAllMunicipalities: () => void;
  onClosePlace: () => void;
}

export function setupAdminLayers(deps: SetupAdminLayersDeps) {
  const {
    map,
    adminGeoJsonRef,
    showAdminAreasRef,
    selectedCategoriesRef,
    routePickModeRef,
    selectedPlaceRef,
    hoveredSectorIdRef,
    hoveredMunIdRef,
    hoveredNeighIdRef,
    selectedMunIdRef,
    selectedNeighIdRef,
    setHoveredAdminArea,
    setRoutingDestination,
    setRoutePickMode,
    onSelectAdminSector,
    onSelectMunicipality,
    onSelectNeighborhood,
    onResetToAllMunicipalities,
    onClosePlace,
  } = deps;

  if (map.getSource("admin-boundaries")) return;

  map.addSource("admin-boundaries", {
    type: "geojson",
    data: adminGeoJsonRef.current || {
      type: "FeatureCollection",
      features: [],
    },
    promoteId: "id",
  });

  map.addLayer({
    id: "admin-sectors-fill",
    type: "fill",
    source: "admin-boundaries",
    maxzoom: 12,
    filter: ["==", ["get", "level"], 8],
    paint: {
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        "#c8a76a",
        "#064239",
      ],
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        0.28,
        0.11,
      ],
    },
  });
  map.addLayer({
    id: "admin-sectors-line",
    type: "line",
    source: "admin-boundaries",
    maxzoom: 12,
    filter: ["==", ["get", "level"], 8],
    paint: { "line-color": "#064239", "line-width": 2.5 },
  });
  map.addLayer({
    id: "admin-sectors-label",
    type: "symbol",
    source: "admin-boundaries",
    maxzoom: 12,
    filter: ["==", ["get", "level"], 8],
    layout: {
      "text-field": ["get", "name_ar"],
      "text-font": ["Klokantech Noto Sans Regular"],
    },
    paint: {
      "text-color": "#064239",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2,
    },
  });

  // 1. طبقة الظل العميق لحدود البلديات (Level 9 Drop Shadow)
  map.addLayer({
    id: "admin-municipalities-shadow",
    type: "line",
    source: "admin-boundaries",
    minzoom: 12,
    maxzoom: 13,
    filter: ["==", ["get", "level"], 9],
    layout: { visibility: "none" },
    paint: {
      "line-color": "#032d27",
      "line-width": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        8.0,
        5.0,
      ],
      "line-blur": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        5.0,
        3.5,
      ],
      "line-opacity": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        0.4,
        0.28,
      ],
    },
  });

  // 2. ملء البلديات (Level 9)
  map.addLayer({
    id: "admin-municipalities-fill",
    type: "fill",
    source: "admin-boundaries",
    minzoom: 12,
    maxzoom: 13,
    filter: ["==", ["get", "level"], 9],
    layout: { visibility: "none" },
    paint: {
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        "#c8a76a",
        "#064239",
      ],
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        0.28,
        ["boolean", ["feature-state", "selected"], false],
        0.14,
        0.11,
      ],
    },
  });

  // 3. حدود البلديات (Level 9)
  map.addLayer({
    id: "admin-municipalities-line",
    type: "line",
    source: "admin-boundaries",
    minzoom: 12,
    maxzoom: 13,
    filter: ["==", ["get", "level"], 9],
    layout: { visibility: "none" },
    paint: {
      "line-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        "#dfb76c",
        ["boolean", ["feature-state", "selected"], false],
        "#c8a76a",
        "#064239",
      ],
      "line-width": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        3.5,
        ["boolean", ["feature-state", "selected"], false],
        2.8,
        2.0,
      ],
      "line-opacity": 0.88,
    },
  });

  // 4. أسماء البلديات (Level 9)
  map.addLayer({
    id: "admin-municipalities-label",
    type: "symbol",
    source: "admin-boundaries",
    filter: ["==", ["get", "level"], 9],
    minzoom: 12,
    maxzoom: 13,
    layout: {
      visibility: "none",
      "text-field": [
        "case",
        [
          "==",
          ["slice", ["to-string", ["get", "name_ar"]], 0, 12],
          "دائرة خدمات ",
        ],
        ["slice", ["to-string", ["get", "name_ar"]], 12],
        ["get", "name_ar"],
      ],
      "text-font": ["Klokantech Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 11, 11.5, 14, 14.5],
      "text-allow-overlap": false,
    },
    paint: {
      "text-color": "#064239",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2.0,
    },
  });

  // 5. ظل حدود الأحياء (Level 10 Drop Shadow)
  map.addLayer({
    id: "admin-neighborhoods-shadow",
    type: "line",
    source: "admin-boundaries",
    minzoom: 13,
    filter: ["==", ["get", "id"], -1],
    layout: { visibility: "none" },
    paint: {
      "line-color": "#032d27",
      "line-width": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        6.0,
        4.0,
      ],
      "line-blur": 3.0,
      "line-opacity": 0.25,
    },
  });

  // 6. ملء الأحياء (Level 10)
  map.addLayer({
    id: "admin-neighborhoods-fill",
    type: "fill",
    source: "admin-boundaries",
    minzoom: 13,
    filter: ["==", ["get", "id"], -1],
    layout: { visibility: "none" },
    paint: {
      "fill-color": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        "#c8a76a",
        ["boolean", ["feature-state", "hover"], false],
        "#c8a76a",
        "#064239",
      ],
      "fill-opacity": [
        "case",
        ["boolean", ["feature-state", "selected"], false],
        0.15,
        ["boolean", ["feature-state", "hover"], false],
        0.28,
        0.1,
      ],
    },
  });

  // 7. حدود الأحياء (Level 10)
  map.addLayer({
    id: "admin-neighborhoods-line",
    type: "line",
    source: "admin-boundaries",
    minzoom: 13,
    filter: ["==", ["get", "id"], -1],
    layout: { visibility: "none" },
    paint: {
      "line-color": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        "#dfb76c",
        "#064239",
      ],
      "line-width": [
        "case",
        ["boolean", ["feature-state", "hover"], false],
        3.0,
        1.6,
      ],
      "line-dasharray": [2, 1],
      "line-opacity": 0.88,
    },
  });

  // 8. طبقة الاستشعار التفاعلية لكافة الأحياء
  map.addLayer({
    id: "admin-neighborhoods-hit",
    type: "fill",
    source: "admin-boundaries",
    minzoom: 13,
    filter: ["==", ["get", "level"], 10],
    layout: { visibility: "none" },
    paint: {
      "fill-color": "#000000",
      "fill-opacity": 0.0001,
    },
  });

  // 9. أسماء الأحياء (Level 10)
  map.addLayer({
    id: "admin-neighborhoods-label",
    type: "symbol",
    source: "admin-boundaries",
    minzoom: 13,
    filter: ["==", ["get", "level"], 10],
    layout: {
      visibility: "visible",
      "text-field": ["get", "name_ar"],
      "text-font": ["Klokantech Noto Sans Regular"],
      "text-size": [
        "interpolate",
        ["linear"],
        ["zoom"],
        12.0,
        11,
        14,
        12.5,
        16,
        14.5,
      ],
      "text-allow-overlap": false,
      "text-padding": 4,
    },
    paint: {
      "text-color": "#064239",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2.2,
      "text-halo-blur": 0.5,
    },
  });

  map.addLayer({
    id: "admin-selection-hit",
    type: "fill",
    source: "admin-boundaries",
    filter: ["==", ["get", "id"], -1],
    layout: { visibility: "none" },
    paint: { "fill-opacity": 0 },
  });

  // أحداث التفاعل مع البلديات
  map.on("mousemove", "admin-municipalities-fill", (e) => {
    if (!showAdminAreasRef.current || selectedCategoriesRef.current.length)
      return;
    if (e.features && e.features[0]) {
      const feat = e.features[0];
      const id = Number(feat.id);
      if (hoveredMunIdRef.current !== null && hoveredMunIdRef.current !== id) {
        map.setFeatureState(
          { source: "admin-boundaries", id: hoveredMunIdRef.current },
          { hover: false },
        );
      }
      hoveredMunIdRef.current = id;
      map.setFeatureState({ source: "admin-boundaries", id }, { hover: true });
      map.getCanvas().style.cursor = "pointer";

      const p = feat.properties as AdminAreaProperties;
      const childCount = adminGeoJsonRef.current
        ? adminGeoJsonRef.current.features.filter(
            (f) =>
              Number(f.properties?.level) === 10 &&
              Number(f.properties?.parent_id) === id,
          ).length
        : undefined;
      setHoveredAdminArea({
        name_ar: p.name_ar,
        level: 9,
        neighborhoods_count: childCount,
        point: { x: e.point.x, y: e.point.y },
      });
    }
  });

  map.on("mouseleave", "admin-municipalities-fill", () => {
    if (hoveredMunIdRef.current !== null) {
      map.setFeatureState(
        { source: "admin-boundaries", id: hoveredMunIdRef.current },
        { hover: false },
      );
      hoveredMunIdRef.current = null;
    }
    map.getCanvas().style.cursor = "";
    setHoveredAdminArea(null);
  });

  map.on("click", "admin-sectors-fill", (e) => {
    if (
      routePickModeRef.current ||
      !showAdminAreasRef.current ||
      !e.features?.length
    )
      return;
    markEventHandled(e.originalEvent);
    onSelectAdminSector(e.features[0].properties as AdminAreaProperties);
  });

  const hoverSector = (id: number | null) => {
    const previous = hoveredSectorIdRef.current;
    if (previous === id) return;
    if (previous !== null)
      map.setFeatureState(
        { source: "admin-boundaries", id: previous },
        { hover: false },
      );
    if (id !== null)
      map.setFeatureState(
        { source: "admin-boundaries", id },
        { hover: true },
      );
    hoveredSectorIdRef.current = id;
  };

  map.on("mousemove", "admin-sectors-fill", (e) => {
    hoverSector(e.features?.[0]?.properties.id ?? null);
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", "admin-sectors-fill", () => {
    hoverSector(null);
    map.getCanvas().style.cursor = "";
  });

  map.on("click", "admin-municipalities-fill", (e) => {
    if (routePickModeRef.current) return;
    if (!showAdminAreasRef.current || selectedCategoriesRef.current.length)
      return;
    markEventHandled(e.originalEvent);
    setHoveredAdminArea(null);
    if (e.features && e.features[0]) {
      const feat = e.features[0];
      const props = feat.properties as AdminAreaProperties;
      onSelectMunicipality(props, feat);
    }
  });

  // أحداث التفاعل والنقر على الأحياء
  const handleNeighClick = (e: MapLayerMouseEvent) => {
    if (routePickModeRef.current) return;
    if (
      !showAdminAreasRef.current ||
      selectedCategoriesRef.current.length ||
      isEventHandled(e.originalEvent)
    )
      return;
    markEventHandled(e.originalEvent);

    const poiLayers = ["places-poi-pins", "places-poi-labels"].filter((id) =>
      Boolean(map.getLayer(id)),
    );
    const poiHits =
      poiLayers.length > 0
        ? map.queryRenderedFeatures(e.point, { layers: poiLayers })
        : [];
    if (poiHits && poiHits.length > 0) return;

    setHoveredAdminArea(null);
    if (e.features && e.features[0]) {
      const feat = e.features[0];
      if (
        selectedNeighIdRef.current !== null &&
        Number(feat.properties.id) !== Number(selectedNeighIdRef.current)
      ) {
        onResetToAllMunicipalities();
        return;
      }
      const props = feat.properties as AdminAreaProperties;
      onSelectNeighborhood(props, feat);
    }
  };

  const handleNeighMove = (e: MapLayerMouseEvent) => {
    if (selectedCategoriesRef.current.length) return;
    if (e.features && e.features[0]) {
      const isLabel = e.features[0].layer?.id === "admin-neighborhoods-label";
      if (showAdminAreasRef.current || isLabel) {
        map.getCanvas().style.cursor = "pointer";
      }

      if (showAdminAreasRef.current) {
        const feat = e.features[0];
        const id = Number(feat.id);
        if (
          hoveredNeighIdRef.current !== null &&
          hoveredNeighIdRef.current !== id
        ) {
          map.setFeatureState(
            { source: "admin-boundaries", id: hoveredNeighIdRef.current },
            { hover: false },
          );
        }
        hoveredNeighIdRef.current = id;
        map.setFeatureState(
          { source: "admin-boundaries", id },
          { hover: true },
        );

        const p = feat.properties as AdminAreaProperties;
        setHoveredAdminArea({
          name_ar: p.name_ar,
          level: 10,
          parent_name_ar: p.parent_name_ar,
          point: { x: e.point.x, y: e.point.y },
        });
      }
    }
  };

  const handleNeighLeave = () => {
    if (hoveredNeighIdRef.current !== null) {
      map.setFeatureState(
        { source: "admin-boundaries", id: hoveredNeighIdRef.current },
        { hover: false },
      );
      hoveredNeighIdRef.current = null;
    }
    map.getCanvas().style.cursor = "";
    setHoveredAdminArea(null);
  };

  map.on("click", "admin-neighborhoods-label", handleNeighClick);
  map.on("mousemove", "admin-neighborhoods-label", handleNeighMove);
  map.on("mouseleave", "admin-neighborhoods-label", handleNeighLeave);

  map.on("click", "admin-neighborhoods-hit", handleNeighClick);
  map.on("mousemove", "admin-neighborhoods-hit", handleNeighMove);
  map.on("mouseleave", "admin-neighborhoods-hit", handleNeighLeave);

  map.on("click", (e: MapMouseEvent) => {
    if (routePickModeRef.current) {
      setRoutingDestination({
        lon: e.lngLat.lng,
        lat: e.lngLat.lat,
        title: "نقطة محددة على الخريطة",
      });
      setRoutePickMode(null);
      return;
    }
    if (isEventHandled(e.originalEvent)) return;

    if (
      selectedMunIdRef.current !== null ||
      selectedNeighIdRef.current !== null
    ) {
      const insideSelectedArea =
        map.queryRenderedFeatures(e.point, {
          layers: ["admin-selection-hit"],
        }).length > 0;
      if (!insideSelectedArea) {
        onResetToAllMunicipalities();
        return;
      }
    }

    const interactiveLayers = [
      "admin-neighborhoods-label",
      "places-poi-pins",
      "places-poi-labels",
      "landmarks-tier1-label",
      "landmarks-tier2-label",
      "landmarks-tier3-label",
    ];
    if (showAdminAreasRef.current) {
      interactiveLayers.push(
        "admin-municipalities-fill",
        "admin-neighborhoods-fill",
      );
    }
    const activeLayers = interactiveLayers.filter((id) =>
      Boolean(map.getLayer(id)),
    );
    const hits =
      activeLayers.length > 0
        ? map.queryRenderedFeatures(e.point, { layers: activeLayers })
        : [];
    if (hits && hits.length > 0) return;
    if (selectedPlaceRef.current) onClosePlace();
  });
}