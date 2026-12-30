import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import type {
  FilterSpecification,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  SymbolLayerSpecification,
} from "maplibre-gl";
import type { CategoryInfo } from "@/components/map/LayersPanel";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import { createPlacePreview } from "@/lib/places/place-preview";
import {
  getGeoJSONSource,
  markEventHandled,
  setPoiFilter,
  subcategorySlugs,
  type PoiGeoJSON,
} from "@/lib/map/map-helpers";
import {
  getPoiPinImageId,
  getSubcategoryPinIcon,
  registerPoiPinIcons,
} from "@/lib/places/poi-marker-icons";
import { fetchPlaceDetail, fetchPlacesGeoJSON } from "@/services/places-api";

const POI_SOURCE_ID = "places-poi-source";
const POI_PINS_LAYER_ID = "places-poi-pins";
const POI_HOVER_LAYER_ID = "places-poi-pin-hover";
const POI_LABELS_LAYER_ID = "places-poi-labels";
const NO_HOVER_FILTER: FilterSpecification = ["==", ["get", "id"], -1];
const POI_ICON_SIZE: NonNullable<
  SymbolLayerSpecification["layout"]
>["icon-size"] = [
  "interpolate",
  ["linear"],
  ["zoom"],
  11,
  0.434,
  14,
  0.56,
  17,
  0.63,
];

function createPoiTooltip(properties: Record<string, unknown>) {
  const tooltip = document.createElement("div");
  tooltip.dir = "rtl";
  tooltip.className = "text-center text-xs";

  const title = document.createElement("strong");
  title.className = "block text-[#064239]";
  title.textContent = String(properties.title ?? "");

  const category = document.createElement("span");
  category.className = "text-[#846628]";
  category.textContent = String(
    properties.sub_category_name || properties.category_name || "",
  );

  tooltip.append(title, category);
  return tooltip;
}

interface InitPoiLayersDeps {
  map: MapLibreMap;
  maplibregl: typeof import("maplibre-gl");
  routePickModeRef: MutableRefObject<"destination" | null>;
  clearAdminSelection: () => void;
  setSelectedPlace: Dispatch<SetStateAction<PlaceDetailData | null>>;
  setRoutingDestination: (
    dest: { lon: number; lat: number; title: string } | null,
  ) => void;
  clearPoiHoverRef: MutableRefObject<() => void>;
  placeDetailRequestRef: MutableRefObject<AbortController | null>;
 }


function initPoiLayers({
  map,
  maplibregl,
  routePickModeRef,
  clearAdminSelection,
  setSelectedPlace,
  setRoutingDestination,
  clearPoiHoverRef,
  placeDetailRequestRef,
}: InitPoiLayersDeps) {
  map.addSource(POI_SOURCE_ID, {
    type: "geojson",
    data: { type: "FeatureCollection", features: [] },
    cluster: false,
  });

  map.addLayer({
    id: POI_PINS_LAYER_ID,
    type: "symbol",
    source: POI_SOURCE_ID,
    minzoom: 0,
    layout: {
      "icon-image": ["get", "poi_pin"],
      "icon-size": POI_ICON_SIZE,
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 1,
    },
  });

  map.addLayer({
    id: POI_HOVER_LAYER_ID,
    type: "symbol",
    source: POI_SOURCE_ID,
    minzoom: 0,
    filter: NO_HOVER_FILTER,
    layout: {
      "icon-image": ["concat", ["get", "poi_pin"], "-hover"],
      "icon-size": POI_ICON_SIZE,
      "icon-anchor": "bottom",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  });

  map.addLayer({
    id: POI_LABELS_LAYER_ID,
    type: "symbol",
    source: POI_SOURCE_ID,
    minzoom: 0,
    layout: {
      "text-field": ["get", "title"],
      "text-font": ["Klokantech Noto Sans Regular"],
      "text-size": 13.5,
      "text-offset": [0, -0.25],
      "text-anchor": "top",
      "text-allow-overlap": false,
    },
    paint: {
      "text-color": "#000000",
      "text-halo-color": "#ffffff",
      "text-halo-width": 2.0,
    },
  });

  const poiPopup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    anchor: "bottom",
    offset: 48,
  });

  let hoveredPoiId: number | null = null;
  const clearPoiHover = () => {
    if (hoveredPoiId !== null && map.getLayer(POI_HOVER_LAYER_ID)) {
      map.setFilter(POI_HOVER_LAYER_ID, NO_HOVER_FILTER);
    }
    hoveredPoiId = null;
    poiPopup.remove();
  };

  clearPoiHoverRef.current = clearPoiHover;
  map.on("movestart", clearPoiHover);

  const handlePoiClick = async (e: MapLayerMouseEvent) => {
    if (routePickModeRef.current) return;
    clearPoiHover();
    markEventHandled(e.originalEvent);

    const feature = e.features?.[0];
    if (!feature || feature.geometry.type !== "Point") return;

    clearAdminSelection();
    const placeId = feature.properties.id;
    const preview = createPlacePreview(
      feature.properties,
      feature.geometry.coordinates as [number, number],
    );
    setSelectedPlace(preview);
    setRoutingDestination(null);

    placeDetailRequestRef.current?.abort();
    const controller = new AbortController();
    placeDetailRequestRef.current = controller;

    try {
     const pData = await fetchPlaceDetail(placeId, controller.signal);
      if (pData && !controller.signal.aborted) {
        setSelectedPlace((current) => (current === preview ? pData : current));
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      console.error("Error fetching place detail:", err);
    }
  };

  map.on("click", POI_PINS_LAYER_ID, handlePoiClick);
  map.on("click", POI_LABELS_LAYER_ID, handlePoiClick);

  map.on("mousemove", POI_PINS_LAYER_ID, (e: MapLayerMouseEvent) => {
    const feature = e.features?.[0];
    if (!feature || feature.geometry.type !== "Point") return;
    const id = Number(feature.properties.id);
    if (hoveredPoiId === id) return;

    clearPoiHover();
    hoveredPoiId = id;
    map.setFilter(POI_HOVER_LAYER_ID, ["==", ["get", "id"], id]);
    poiPopup
      .setLngLat(feature.geometry.coordinates as [number, number])
      .setDOMContent(createPoiTooltip(feature.properties))
      .addTo(map);
  });

  map.on("mouseenter", POI_PINS_LAYER_ID, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", POI_PINS_LAYER_ID, () => {
    clearPoiHover();
    map.getCanvas().style.cursor = "";
  });
  map.on("mouseenter", POI_LABELS_LAYER_ID, () => {
    map.getCanvas().style.cursor = "pointer";
  });
  map.on("mouseleave", POI_LABELS_LAYER_ID, () => {
    map.getCanvas().style.cursor = "";
  });
}

interface UsePoiLayerDeps {
  poiDataRef: MutableRefObject<PoiGeoJSON>;
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  maplibreglRef: MutableRefObject<typeof import("maplibre-gl") | null>;
  loading: boolean;
  categoriesRef: MutableRefObject<CategoryInfo[]>;
  selectedCategoriesRef: MutableRefObject<string[]>;
  selectedSubcategoryRef: MutableRefObject<string | null>;
  selectedSectorRef: MutableRefObject<string | null>;
  selectedPlaceRef: MutableRefObject<PlaceDetailData | null>;
  routePickModeRef: MutableRefObject<"destination" | null>;
  clearAdminSelection: () => void;
  setSelectedPlace: Dispatch<SetStateAction<PlaceDetailData | null>>;
  setRoutingDestination: (
    dest: { lon: number; lat: number; title: string } | null,
  ) => void;
}

export function usePoiLayer({
  mapInstanceRef,
  maplibreglRef,
  poiDataRef,
  loading,
  categoriesRef,
  selectedCategoriesRef,
  selectedSubcategoryRef,
  selectedSectorRef,
  selectedPlaceRef,
  routePickModeRef,
  clearAdminSelection,
  setSelectedPlace,
  setRoutingDestination,
}: UsePoiLayerDeps) {
  const poiRequestRef = useRef<AbortController | null>(null);
  const placeDetailRequestRef = useRef<AbortController | null>(null);
  const clearPoiHoverRef = useRef(() => {});


  const refreshPoiLayer = useCallback(
    async (map: MapLibreMap, catSlugs: string[]) => {
      if (!map?.getSource("admin-boundaries")) return;

      let source = getGeoJSONSource(map, POI_SOURCE_ID);

      if (!source) {
        const maplibregl = maplibreglRef.current;
        if (!maplibregl) return;

        initPoiLayers({
          map,
          maplibregl,
          routePickModeRef,
          clearAdminSelection,
          setSelectedPlace,
          setRoutingDestination,
          clearPoiHoverRef,
          placeDetailRequestRef,
        });
        source = getGeoJSONSource(map, POI_SOURCE_ID);
      }

      poiRequestRef.current?.abort();
   
      const controller = new AbortController();
      poiRequestRef.current = controller;

      if (!catSlugs.length) {
        if (!selectedPlaceRef.current) {
          clearPoiHoverRef.current();
          const emptyData: PoiGeoJSON = {
            type: "FeatureCollection",
            features: [],
          };
          poiDataRef.current = emptyData;
          source?.setData(emptyData);
        }
        return;
      }

      try {
        const bounds = map.getBounds();
        const selectedSlugs = subcategorySlugs(
          categoriesRef.current,
          selectedSubcategoryRef.current,
        );
        const geojson = await fetchPlacesGeoJSON(
          {
            categories: catSlugs,
            bbox: [
              Math.max(-180, bounds.getWest()),
              Math.max(-90, bounds.getSouth()),
              Math.min(180, bounds.getEast()),
              Math.min(90, bounds.getNorth()),
            ],
            subcategories: selectedSlugs,
          },
          controller.signal,
        );
        if (!geojson) return;
        if (controller.signal.aborted || mapInstanceRef.current !== map) return;

        if (!source) return;

        const iconNames = geojson.features.map((feature) =>
          getSubcategoryPinIcon(
            feature.properties?.sub_category_slug,
            feature.properties?.sub_category_icon,
            feature.properties?.category_icon,
          ),
        );
        await registerPoiPinIcons(map, iconNames);
        if (controller.signal.aborted || mapInstanceRef.current !== map) return;

        const updatedGeoJSON: PoiGeoJSON = {
          ...geojson,
          features: geojson.features.map((feature, index) => ({
            ...feature,
            properties: {
              ...feature.properties,
              poi_pin: getPoiPinImageId(iconNames[index]),
            },
          })),
        };
        poiDataRef.current = updatedGeoJSON;
        source.setData(updatedGeoJSON);

        if (selectedPlaceRef.current) {
          setPoiFilter(map, [
            "==",
            ["to-number", ["get", "id"]],
            Number(selectedPlaceRef.current.id),
          ]);
        } else if (selectedSectorRef.current) {
          setPoiFilter(map, [
            "==",
            ["get", "sector"],
            selectedSectorRef.current,
          ]);
        } else if (selectedSlugs.length) {
          setPoiFilter(map, [
            "in",
            ["get", "sub_category_slug"],
            ["literal", selectedSlugs],
          ]);
        } else {
          setPoiFilter(map, null);
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          console.warn("Error refreshing POI layers:", e);
        }
      }
    },
    [
      mapInstanceRef,
      maplibreglRef,
      poiDataRef,
      categoriesRef,
      selectedSubcategoryRef,
      selectedSectorRef,
      selectedPlaceRef,
      routePickModeRef,
      clearAdminSelection,
      setSelectedPlace,
      setRoutingDestination,
    ],
  );
const abortPendingRequests = useCallback(() => {
    poiRequestRef.current?.abort();
    placeDetailRequestRef.current?.abort();  }, []);
  useEffect(() => abortPendingRequests, [abortPendingRequests]);

  useEffect(() => {
    if (loading) return;
    const map = mapInstanceRef.current;
    if (!map) return;

    const moved = () => {
      if (selectedCategoriesRef.current.length) {
        void refreshPoiLayer(map, selectedCategoriesRef.current);
      }
    };
    map.on("moveend", moved);
    return () => {
      map.off("moveend", moved);
    };
  }, [loading, mapInstanceRef, selectedCategoriesRef, refreshPoiLayer]);

  return {
    poiRequestRef,
    clearPoiHoverRef,
    refreshPoiLayer,
  };
}