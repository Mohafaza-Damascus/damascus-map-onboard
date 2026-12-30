import type {
  ExpressionSpecification,
  FilterSpecification,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  MapLayerMouseEvent,
  MapMouseEvent,
  SymbolLayerSpecification,
} from "maplibre-gl";
import type { MutableRefObject } from "react";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import type { AdminAreasGeoJSON } from "@/services/map-data-api";
import {
   ADMIN_LEVEL_MUNICIPALITY,
   ADMIN_LEVEL_NEIGHBORHOOD,
   labelAreaMask,
 } from "@/lib/geo-utils";
import { isEventHandled, markEventHandled } from "@/lib/map/map-helpers";

type AdminFeature = AdminAreasGeoJSON["features"][number];

const ADMIN_SOURCE_ID = "admin-boundaries";
const MAP_TEXT_FONT = "Klokantech Noto Sans Regular";

const SECTORS_FILL_LAYER_ID = "admin-sectors-fill";
const MUNICIPALITIES_FILL_LAYER_ID = "admin-municipalities-fill";
const NEIGHBORHOODS_FILL_LAYER_ID = "admin-neighborhoods-fill";
const NEIGHBORHOODS_LABEL_LAYER_ID = "admin-neighborhoods-label";
const NEIGHBORHOODS_HIT_LAYER_ID = "admin-neighborhoods-hit";
const SELECTION_HIT_LAYER_ID = "admin-selection-hit";

const SECTOR_LAYERS = [
  SECTORS_FILL_LAYER_ID,
  "admin-sectors-line",
  "admin-sectors-label",
];

const MUNICIPALITY_LAYERS = [
  "admin-municipalities-shadow",
  MUNICIPALITIES_FILL_LAYER_ID,
  "admin-municipalities-line",
  "admin-municipalities-label",
];

const NEIGHBORHOOD_LAYERS = [
  "admin-neighborhoods-shadow",
  "admin-neighborhoods-line",
  NEIGHBORHOODS_LABEL_LAYER_ID,
  NEIGHBORHOODS_HIT_LAYER_ID,
];

const POI_LAYERS = [
  "places-poi-pins",
  "places-poi-pin-hover",
  "places-poi-labels",
];

const POI_CLICK_LAYERS = ["places-poi-pins", "places-poi-labels"];

const BASE_INTERACTIVE_CLICK_LAYERS = [
  NEIGHBORHOODS_LABEL_LAYER_ID,
  "places-poi-pins",
  "places-poi-labels",
  "landmarks-tier1-label",
  "landmarks-tier2-label",
  "landmarks-tier3-label",
];

const NO_MATCH_FILTER: ExpressionSpecification = ["==", ["get", "id"], -1];
const LEVEL_8_FILTER: ExpressionSpecification = ["==", ["get", "level"], 8];
const LEVEL_9_FILTER: ExpressionSpecification = ["==", ["get", "level"], ADMIN_LEVEL_MUNICIPALITY];
const LEVEL_10_FILTER: ExpressionSpecification =["==", ["get", "level"], ADMIN_LEVEL_NEIGHBORHOOD];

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

function setLayersVisibility(
  map: MapLibreMap,
  layers: string[],
  visible: boolean,
) {
  const visibility = visible ? "visible" : "none";
  for (const id of layers) {
    if (
      map.getLayer(id) &&
      map.getLayoutProperty(id, "visibility") !== visibility
    ) {
      map.setLayoutProperty(id, "visibility", visibility);
    }
  }
}

function setLayersFilter(
  map: MapLibreMap,
  layers: string[],
  filter: FilterSpecification,
) {
  for (const id of layers) {
    if (map.getLayer(id)) {
      map.setFilter(id, filter);
    }
  }
}

function updateHoveredFeature(
  map: MapLibreMap,
  ref: MutableRefObject<number | null>,
  nextId: number | null,
) {
  const previousId = ref.current;
  if (previousId === nextId) return;

  if (map.getSource(ADMIN_SOURCE_ID)) {
    if (previousId !== null) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: previousId },
        { hover: false },
      );
    }
    if (nextId !== null) {
      map.setFeatureState(
        { source: ADMIN_SOURCE_ID, id: nextId },
        { hover: true },
      );
    }
  }

  ref.current = nextId;
}

function addAdminSourceAndLayers(
  map: MapLibreMap,
  initialData: AdminAreasGeoJSON | null,
) {
  map.addSource(ADMIN_SOURCE_ID, {
    type: "geojson",
    data: initialData || {
      type: "FeatureCollection",
      features: [],
    },
    promoteId: "id",
  });

  // القطاعات (Level 8)
  map.addLayer({
    id: SECTORS_FILL_LAYER_ID,
    type: "fill",
    source: ADMIN_SOURCE_ID,
    maxzoom: 12,
    filter: LEVEL_8_FILTER,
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
    source: ADMIN_SOURCE_ID,
    maxzoom: 12,
    filter: LEVEL_8_FILTER,
    paint: { "line-color": "#064239", "line-width": 2.5 },
  });
  map.addLayer({
    id: "admin-sectors-label",
    type: "symbol",
    source: ADMIN_SOURCE_ID,
    maxzoom: 12,
    filter: LEVEL_8_FILTER,
    layout: {
      "text-field": ["get", "name_ar"],
      "text-font": [MAP_TEXT_FONT],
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
    source: ADMIN_SOURCE_ID,
    minzoom: 12,
    maxzoom: 13,
    filter: LEVEL_9_FILTER,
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
    id: MUNICIPALITIES_FILL_LAYER_ID,
    type: "fill",
    source: ADMIN_SOURCE_ID,
    minzoom: 12,
    maxzoom: 13,
    filter: LEVEL_9_FILTER,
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
    source: ADMIN_SOURCE_ID,
    minzoom: 12,
    maxzoom: 13,
    filter: LEVEL_9_FILTER,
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
    source: ADMIN_SOURCE_ID,
    filter: LEVEL_9_FILTER,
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
      "text-font": [MAP_TEXT_FONT],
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
    source: ADMIN_SOURCE_ID,
    minzoom: 13,
    filter: NO_MATCH_FILTER,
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
    id: NEIGHBORHOODS_FILL_LAYER_ID,
    type: "fill",
    source: ADMIN_SOURCE_ID,
    minzoom: 13,
    filter: NO_MATCH_FILTER,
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
    source: ADMIN_SOURCE_ID,
    minzoom: 13,
    filter: NO_MATCH_FILTER,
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
    id: NEIGHBORHOODS_HIT_LAYER_ID,
    type: "fill",
    source: ADMIN_SOURCE_ID,
    minzoom: 13,
    filter: LEVEL_10_FILTER,
    layout: { visibility: "none" },
    paint: {
      "fill-color": "#000000",
      "fill-opacity": 0.0001,
    },
  });

  // 9. أسماء الأحياء (Level 10)
  map.addLayer({
    id: NEIGHBORHOODS_LABEL_LAYER_ID,
    type: "symbol",
    source: ADMIN_SOURCE_ID,
    minzoom: 13,
    filter: LEVEL_10_FILTER,
    layout: {
      visibility: "none",
      "text-field": ["get", "name_ar"],
      "text-font": [MAP_TEXT_FONT],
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
    id: SELECTION_HIT_LAYER_ID,
    type: "fill",
    source: ADMIN_SOURCE_ID,
    filter: NO_MATCH_FILTER,
    layout: { visibility: "none" },
    paint: { "fill-opacity": 0 },
  });
}

function bindAdminEvents(deps: SetupAdminLayersDeps) {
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

  const clearHoverArea = (ref: MutableRefObject<number | null>) => {
    updateHoveredFeature(map, ref, null);
    map.getCanvas().style.cursor = "";
    setHoveredAdminArea(null);
  };
     let cachedMunCountId: number | null = null;
     let cachedMunChildCount: number | undefined;
  // أحداث التفاعل مع القطاعات
  map.on("click", SECTORS_FILL_LAYER_ID, (e) => {
    if (routePickModeRef.current || !showAdminAreasRef.current) return;
    const feat = e.features?.[0];
    if (!feat) return;
    markEventHandled(e.originalEvent);
    onSelectAdminSector(feat.properties as AdminAreaProperties);
  });

  map.on("mousemove", SECTORS_FILL_LAYER_ID, (e) => {
    const rawId = e.features?.[0]?.properties?.id;
    const sectorId =
      rawId !== undefined && rawId !== null ? Number(rawId) : null;
    updateHoveredFeature(
      map,
      hoveredSectorIdRef,
     sectorId !== null && Number.isFinite(sectorId) ? sectorId : null,
    );
    map.getCanvas().style.cursor = "pointer";
  });

  map.on("mouseleave", SECTORS_FILL_LAYER_ID, () => {
    updateHoveredFeature(map, hoveredSectorIdRef, null);
    map.getCanvas().style.cursor = "";
  });

  // أحداث التفاعل مع البلديات
  map.on("mousemove", MUNICIPALITIES_FILL_LAYER_ID, (e) => {
    if (!showAdminAreasRef.current || selectedCategoriesRef.current.length) {
      return;
    }
    const feat = e.features?.[0];
    if (!feat) return;

    const id = Number(feat.id);
    if (!Number.isFinite(id)) return;
    updateHoveredFeature(map, hoveredMunIdRef, id);
    map.getCanvas().style.cursor = "pointer";

    const p = feat.properties as AdminAreaProperties;
   if (cachedMunCountId !== id || cachedMunChildCount === undefined) {
      cachedMunCountId = id;
      cachedMunChildCount = adminGeoJsonRef.current
        ? adminGeoJsonRef.current.features.filter(
            (f) =>
              Number(f.properties?.level) === ADMIN_LEVEL_NEIGHBORHOOD &&
              Number(f.properties?.parent_id) === id,
          ).length
       : undefined;
    }

    setHoveredAdminArea({
      name_ar: p.name_ar,
      level: ADMIN_LEVEL_MUNICIPALITY,
     neighborhoods_count: cachedMunChildCount,
      point: { x: e.point.x, y: e.point.y },
    });
  });

  map.on("mouseleave", MUNICIPALITIES_FILL_LAYER_ID, () => {
    clearHoverArea(hoveredMunIdRef);
  });

  map.on("click", MUNICIPALITIES_FILL_LAYER_ID, (e) => {
    if (routePickModeRef.current) return;
    if (!showAdminAreasRef.current || selectedCategoriesRef.current.length) {
      return;
    }
    markEventHandled(e.originalEvent);
    setHoveredAdminArea(null);

    const feat = e.features?.[0];
    if (!feat) return;
    onSelectMunicipality(feat.properties as AdminAreaProperties, feat);
  });

  // أحداث التفاعل والنقر على الأحياء
  const handleNeighClick = (e: MapLayerMouseEvent) => {
    if (routePickModeRef.current) return;
    if (
      !showAdminAreasRef.current ||
      selectedCategoriesRef.current.length ||
      isEventHandled(e.originalEvent)
    ) {
      return;
    }
    markEventHandled(e.originalEvent);

    const activePoiLayers = POI_CLICK_LAYERS.filter((id) =>
      Boolean(map.getLayer(id)),
    );
    const poiHits =
      activePoiLayers.length > 0
        ? map.queryRenderedFeatures(e.point, { layers: activePoiLayers })
        : [];
    if (poiHits.length > 0) return;

    setHoveredAdminArea(null);
    const feat = e.features?.[0];
    if (!feat) return;

    if (
      selectedNeighIdRef.current !== null &&
      Number(feat.properties.id) !== Number(selectedNeighIdRef.current)
    ) {
      onResetToAllMunicipalities();
      return;
    }
    onSelectNeighborhood(feat.properties as AdminAreaProperties, feat);
  };

  const handleNeighMove = (e: MapLayerMouseEvent) => {
    if (selectedCategoriesRef.current.length) return;
    const feat = e.features?.[0];
    if (!feat) return;

    const isLabel = feat.layer?.id === NEIGHBORHOODS_LABEL_LAYER_ID;
    if (showAdminAreasRef.current || isLabel) {
      map.getCanvas().style.cursor = "pointer";
    }
    if (!showAdminAreasRef.current) return;

    const neighId = Number(feat.id);
    if (Number.isFinite(neighId)) {
      updateHoveredFeature(map, hoveredNeighIdRef, neighId);
    }

    const p = feat.properties as AdminAreaProperties;
    setHoveredAdminArea({
      name_ar: p.name_ar,
      level: ADMIN_LEVEL_NEIGHBORHOOD,
      parent_name_ar: p.parent_name_ar,
      point: { x: e.point.x, y: e.point.y },
    });
  };

  const handleNeighLeave = () => {
    clearHoverArea(hoveredNeighIdRef);
  };

  for (const layerId of [
    NEIGHBORHOODS_LABEL_LAYER_ID,
    NEIGHBORHOODS_HIT_LAYER_ID,
  ]) {
    map.on("click", layerId, handleNeighClick);
    map.on("mousemove", layerId, handleNeighMove);
    map.on("mouseleave", layerId, handleNeighLeave);
  }

  // نقرة الخريطة العامة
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
      showAdminAreasRef.current &&
      !selectedCategoriesRef.current.length &&
      (selectedMunIdRef.current !== null ||
        selectedNeighIdRef.current !== null) &&
      map.getLayer(SELECTION_HIT_LAYER_ID)
    ) {
      const insideSelectedArea =
        map.queryRenderedFeatures(e.point, {
          layers: [SELECTION_HIT_LAYER_ID],
        }).length > 0;
      if (!insideSelectedArea) {
        onResetToAllMunicipalities();
        return;
      }
    }

    const interactiveLayers = showAdminAreasRef.current
      ? [
          ...BASE_INTERACTIVE_CLICK_LAYERS,
          MUNICIPALITIES_FILL_LAYER_ID,
          NEIGHBORHOODS_FILL_LAYER_ID,
        ]
      : BASE_INTERACTIVE_CLICK_LAYERS;

    const activeLayers = interactiveLayers.filter((id) =>
      Boolean(map.getLayer(id)),
    );
    const hits =
      activeLayers.length > 0
        ? map.queryRenderedFeatures(e.point, { layers: activeLayers })
        : [];
    if (hits.length > 0) return;
    if (selectedPlaceRef.current) onClosePlace();
  });
}

export function setupAdminLayers(deps: SetupAdminLayersDeps) {
  if (deps.map.getSource(ADMIN_SOURCE_ID)) return;

  addAdminSourceAndLayers(deps.map, deps.adminGeoJsonRef.current);
  bindAdminEvents(deps);
}

function getActiveAdminLevel(zoom: number, showBoundaries: boolean) {
  if (!showBoundaries || zoom >= 14) return -1;
  if (zoom < 12) return 0;
  if (zoom < 13) return 1;
  return 2;
}

function applyAdminFilters(
  map: MapLibreMap,
  showBoundaries: boolean,
  activeAdminSector: AdminAreaProperties | null,
  selectedMunicipality: AdminAreaProperties | null,
  selectedNeighborhood: AdminAreaProperties | null,
  adminFeatures: AdminFeature[],
) {
  const selection = selectedNeighborhood || selectedMunicipality;
  setLayersVisibility(
    map,
    [SELECTION_HIT_LAYER_ID],
    showBoundaries && Boolean(selection),
  );
  setLayersFilter(
    map,
    [SELECTION_HIT_LAYER_ID],
    ["==", ["to-number", ["get", "id"]], Number(selection?.id ?? -1)],
  );

  const municipalityFilter: FilterSpecification = selectedMunicipality
    ? ["==", ["get", "id"], selectedMunicipality.id]
    : activeAdminSector
      ? ["==", ["get", "parent_id"], activeAdminSector.id]
      : LEVEL_9_FILTER;
  setLayersFilter(map, MUNICIPALITY_LAYERS, municipalityFilter);

  const neighborhoodFilter: FilterSpecification = selectedMunicipality
    ? [
        "all",
        LEVEL_10_FILTER,
        ["==", ["get", "parent_id"], selectedMunicipality.id],
      ]
    : activeAdminSector
      ? [
          "in",
          ["get", "parent_id"],
          [
            "literal",
            adminFeatures
              .filter((f) => f.properties.parent_id === activeAdminSector.id)
              .map((f) => f.properties.id),
          ],
        ]
      : LEVEL_10_FILTER;
  setLayersFilter(map, NEIGHBORHOOD_LAYERS, neighborhoodFilter);

  const neighborhoodFillFilter: FilterSpecification = selectedNeighborhood
    ? [
        "==",
        ["to-number", ["get", "id"]],
        Number(selectedNeighborhood.id),
      ]
    : NO_MATCH_FILTER;
  setLayersFilter(map, [NEIGHBORHOODS_FILL_LAYER_ID], neighborhoodFillFilter);
}

function buildAreasByLevel(
  adminFeatures: AdminFeature[],
  activeAdminSector: AdminAreaProperties | null,
  selectedMunicipality: AdminAreaProperties | null,
): AdminFeature[][] {
  const municipalities = adminFeatures.filter(
    ({ properties: p }) =>
      p.level === ADMIN_LEVEL_MUNICIPALITY &&
      (selectedMunicipality
        ? p.id === selectedMunicipality.id
        : !activeAdminSector || p.parent_id === activeAdminSector.id),
  );
  const municipalityIds = new Set(municipalities.map((f) => f.properties.id));

  return [
    adminFeatures.filter((f) => f.properties.level === 8),
    municipalities,
    adminFeatures.filter(
      ({ properties: p }) =>
      p.level === ADMIN_LEVEL_NEIGHBORHOOD &&
        ((!selectedMunicipality && !activeAdminSector) ||
          (p.parent_id !== undefined && municipalityIds.has(p.parent_id))),
    ),
  ];
}

function restoreMaskedLabels(
  map: MapLibreMap,
  basemapLabels: SymbolLayerSpecification[],
  maskedLabels: Set<string>,
) {
  for (const layer of basemapLabels) {
    const originalTextField = layer.layout?.["text-field"];
    if (
      maskedLabels.delete(layer.id) &&
      originalTextField !== undefined &&
      map.getLayer(layer.id)
    ) {
      map.setLayoutProperty(layer.id, "text-field", originalTextField);
    }
  }
}

interface BindAdminVisibilityOptions {
  map: MapLibreMap;
  showAdminAreas: boolean;
  showPlaces: boolean;
  activeAdminSector: AdminAreaProperties | null;
  selectedMunicipality: AdminAreaProperties | null;
  selectedNeighborhood: AdminAreaProperties | null;
  adminFeatures: AdminFeature[];
  basemapLabelsRef: MutableRefObject<SymbolLayerSpecification[]>;
  maskedLabelsRef: MutableRefObject<Set<string>>;
}

export function bindAdminVisibility({
  map,
  showAdminAreas,
  showPlaces,
  activeAdminSector,
  selectedMunicipality,
  selectedNeighborhood,
  adminFeatures,
  basemapLabelsRef,
  maskedLabelsRef,
}: BindAdminVisibilityOptions): () => void {
  const showBoundaries = showAdminAreas && !showPlaces;

  setLayersVisibility(map, POI_LAYERS, showPlaces);
  applyAdminFilters(
    map,
    showBoundaries,
    activeAdminSector,
    selectedMunicipality,
    selectedNeighborhood,
    adminFeatures,
  );

  const areasByLevel = buildAreasByLevel(
    adminFeatures,
    activeAdminSector,
    selectedMunicipality,
  );

  let previousLevel: number | undefined;
  let applyBatch: (() => void) | undefined;
  const cancelBatch = () => {
    if (applyBatch) map.off("idle", applyBatch);
    applyBatch = undefined;
  };

  const syncZoomVisibility = () => {
    const zoom = map.getZoom();
    const showNeighborhoods = showBoundaries && zoom >= 13 && zoom < 14;
    const level = getActiveAdminLevel(zoom, showBoundaries);

    if (level !== previousLevel) {
      previousLevel = level;
      cancelBatch();
      const areas = areasByLevel[level];

      if (!areas?.length) {
        restoreMaskedLabels(
          map,
          basemapLabelsRef.current,
          maskedLabelsRef.current,
        );
      } else {
        const minZoom = level === 0 ? map.getMinZoom() : 11 + level;
        const pending = basemapLabelsRef.current
          .filter(
            (layer) =>
              (layer.minzoom ?? 0) < 12 + level &&
              (layer.maxzoom ?? Infinity) > minZoom,
          )
          .reverse();
        let mask: ReturnType<typeof labelAreaMask>;

        applyBatch = () => {
          mask ??= labelAreaMask(areas);
          for (const layer of pending.splice(0, 3)) {
            const originalTextField = layer.layout?.["text-field"];
            if (originalTextField === undefined || !map.getLayer(layer.id))
              continue;
            map.setLayoutProperty(
              layer.id,
              "text-field",
              ["case", mask, "", originalTextField] as unknown as NonNullable<
                SymbolLayerSpecification["layout"]
              >["text-field"],
            );
            maskedLabelsRef.current.add(layer.id);
          }
          if (pending.length) {
            map.once("idle", applyBatch);
            map.triggerRepaint();
          }
        };
        map.once("idle", applyBatch);
        map.triggerRepaint();
      }
    }

    setLayersVisibility(map, SECTOR_LAYERS, showBoundaries && zoom < 12);
    setLayersVisibility(
      map,
      MUNICIPALITY_LAYERS,
      showBoundaries && zoom >= 12 && zoom < 13,
    );
    setLayersVisibility(map, NEIGHBORHOOD_LAYERS, showNeighborhoods);
    setLayersVisibility(
      map,
      [NEIGHBORHOODS_FILL_LAYER_ID],
      showNeighborhoods && Boolean(selectedNeighborhood),
    );
  };

  syncZoomVisibility();
  map.on("zoom", syncZoomVisibility);

  return () => {
    cancelBatch();
    map.off("zoom", syncZoomVisibility);
  };
}