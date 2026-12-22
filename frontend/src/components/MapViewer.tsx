"use client";
import MapOverlays from "./MapOverlays";
import { useSelectedStreet } from "@/hooks/useSelectedStreet";
import { useTransitLayer } from "@/hooks/useTransitLayer";
import {
  COLOR_MODE_KEY,
  COLOR_MODE_EVENT,
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  type SavedPlaceCamera,
  type PoiGeoJSON,
  subcategorySlugs,
  getGeoJSONSource,
  isFeatureCollection,
  markEventHandled,
  isEventHandled,
  fitDamascusBounds,
  setPoiFilter,
} from "@/lib/map-helpers";
import { useEffect, useRef, useState, useCallback, useMemo,useSyncExternalStore } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type {
  FilterSpecification,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  MapMouseEvent,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { ThemeKey, THEMES, applyThemeToMap } from "@/lib/map-themes";
import DamasceneSearchBar, { SearchResultItem } from "./DamasceneSearchBar";
import CategoryCommandBar from "./CategoryCommandBar";
import type { CategoryInfo } from "./LayersPanel";
import PlaceDetailDrawer, { PlaceDetailData } from "./PlaceDetailDrawer";
import { createPlacePreview } from "@/lib/place-preview";

import { applyDatabaseMapData } from "@/lib/database-map-style";
import UserLocationButton from "./UserLocationButton";
import { useUserLocation } from "./useUserLocation";
import {
  PLATFORM_CATEGORIES,
  mergePlatformCategories,
} from "@/lib/platform-categories";
import RoutingPanel from "./RoutingPanel";
import TransitDrawer from "./TransitDrawer";
import { getApiBaseUrl, getAssetUrl, getAssetPath } from "@/lib/api-config";
import { getFeatureBounds, getChildNeighborhoods, labelAreaMask } from "@/lib/geo-utils";
import {
  setupLandmarkLayers,
  LandmarkSelectPayload,
} from "@/lib/landmarks-layer";
import {
  getPoiPinImageId,
  getSubcategoryPinIcon,
  registerPoiPinIcons,
} from "@/lib/poi-marker-icons";
import {
  Palette,
  Bus,
 ArrowLeft,
  Layers,
  Box,
} from "lucide-react";
import {
  loadAdminAreas,
  loadCategories,
  type AdminAreasGeoJSON,
} from "@/lib/map-data-api";
import AdminAreaCard, { AdminAreaProperties } from "./AdminAreaCard";
import { useRoutingLayer } from "@/hooks/useRoutingLayer";
// interface MapViewerProps {
//   initialCenter?: [number, number];
//   initialZoom?: number;
// }

type AdminFeature = AdminAreasGeoJSON["features"][number];

const subscribeColorMode = (onStoreChange: () => void) => {
  const onStorage = (e: StorageEvent) => {
    if (e.key === COLOR_MODE_KEY) onStoreChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(COLOR_MODE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(COLOR_MODE_EVENT, onStoreChange);
  };
};

const getColorModeSnapshot = () =>
  localStorage.getItem(COLOR_MODE_KEY) === "dark";
 
  export default function MapViewer({}) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const basemapLabels = useRef<SymbolLayerSpecification[]>([]);
  const maskedLabels = useRef(new Set<string>());
 
  const poiRequestRef = useRef<AbortController | null>(null);
 
  const clearPoiHoverRef = useRef(() => {});
  const [loading, setLoading] = useState(true);
  const [mapInstance, setMapInstance] =
  useState<Parameters<typeof useUserLocation>[0]>(null);
  const userLocation = useUserLocation(loading ? null : mapInstance);

  // الهوية البصرية مستقلة عن الوضع الليلي
  const [activeTheme, setActiveTheme] = useState<ThemeKey>("classic");

const isDarkMode = useSyncExternalStore(
  subscribeColorMode,
  getColorModeSnapshot,
  () => false,
);
const [isThreeDNoticeOpen, setIsThreeDNoticeOpen] = useState(false);
const [mapViewMode, setMapViewMode] = useState<"2d" | "3d">("2d");

// تطبيق الوضع على كامل الواجهة
useEffect(() => {
  document.documentElement.classList.toggle("dark", isDarkMode);
}, [isDarkMode]);

  const closeThreeDNotice = () => {
    setIsThreeDNoticeOpen(false);
    setMapViewMode("2d");
  };

  // 1. بيانات الطبقات والتصنيفات (المعالم مخفية افتراضياً عند الإقلاع الأول)
  const [categories, setCategories] =
    useState<CategoryInfo[]>(PLATFORM_CATEGORIES);
  const categoriesRef = useRef(categories);

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const selectedCategoriesRef = useRef<string[]>([]);
 
  const [selectedSubcategory, setSelectedSubcategory] = useState<string | null>(
    null,
  );
  const selectedSubcategoryRef = useRef<string | null>(null);

  const [selectedSector, setSelectedSector] = useState<string | null>(null);
  const selectedSectorRef = useRef<string | null>(null);
  
  const [availableSectors, setAvailableSectors] = useState<
    Array<{ slug: string; label: string }>
  >([]);

  // 2. حالة طبقة التقسيمات الإدارية والتسلسل الهرمي الذكي (البلديات والأحياء)
  const [showAdminAreas, setShowAdminAreas] = useState(true);
  const showAdminAreasRef = useRef(showAdminAreas);

  const [selectedArea, setSelectedArea] = useState<AdminAreaProperties | null>(
    null,
  );
  const [selectedMunicipality, setSelectedMunicipality] =
    useState<AdminAreaProperties | null>(null);
  const [activeAdminSector, setActiveAdminSector] = useState<AdminAreaProperties | null>(null);
  const [selectedNeighborhood, setSelectedNeighborhood] =
    useState<AdminAreaProperties | null>(null);
  const [hoveredAdminArea, setHoveredAdminArea] = useState<{
    name_ar: string;
    level: number;
    parent_name_ar?: string;
    neighborhoods_count?: number;
    point?: { x: number; y: number };
  } | null>(null);
const { selectedStreet, handleHighlightStreet, clearSelectedStreet } =
  useSelectedStreet({ mapInstanceRef });

  const [adminFeatures, setAdminFeatures] = useState<AdminFeature[]>([]);
  const adminGeoJsonRef = useRef<AdminAreasGeoJSON | null>(null);
  const hoveredSectorIdRef = useRef<number | null>(null);
  const hoveredMunIdRef = useRef<number | null>(null);
  const hoveredNeighIdRef = useRef<number | null>(null);
  const selectedMunIdRef = useRef<number | null>(null);
  const selectedNeighIdRef = useRef<number | null>(null);
  const maplibreglRef = useRef<typeof import("maplibre-gl") | null>(null);
  const handleSelectLandmarkRef = useRef<(item: LandmarkSelectPayload) => void>(
    () => {},
  );

  const clearAdminSelection = useCallback(() => {
    const map = mapInstanceRef.current;
  
    for (const ref of [
      selectedMunIdRef,
      selectedNeighIdRef,
      hoveredSectorIdRef,
      hoveredMunIdRef,
      hoveredNeighIdRef,
    ]) {
      if (ref.current !== null && map?.getSource("admin-boundaries")) {
        map.setFeatureState(
          { source: "admin-boundaries", id: ref.current },
          { selected: false, hover: false },
        );
      }
      ref.current = null;
    }
    if (map) map.getCanvas().style.cursor = "";
    setActiveAdminSector(null);
    setSelectedMunicipality(null);
    setSelectedNeighborhood(null);
    setSelectedArea(null);
    setHoveredAdminArea(null);
  }, []);

  // استخراج قائمة الأحياء التابعة للبلدية المختارة
  const childNeighborhoods = useMemo(() => {
    if (!selectedMunicipality || adminFeatures.length === 0) return [];
    return getChildNeighborhoods(adminFeatures, selectedMunicipality.id).map(
      (f) => f.properties,
    );
  }, [selectedMunicipality, adminFeatures]);

  // تحميل الحدود الإدارية من قاعدة البيانات عبر API للخريطة وقوائم الأحياء
  useEffect(() => {
  let active = true;

  loadAdminAreas()
    .then((data) => {
      if (!active) return;

      adminGeoJsonRef.current = data;

      if (data && Array.isArray(data.features)) {
        setAdminFeatures(data.features);

       getGeoJSONSource(mapInstanceRef.current, "admin-boundaries")?.setData(
          data,
        );
      }
    })
    .catch((error) => {
      if (active) {
        console.error("Failed to load admin GeoJSON:", error);
      }
    });

  return () => {
    active = false;
  };
}, []);

  
//const [showTransitLines, setShowTransitLines] = useState(false);
  
 const {
  isTransitDrawerOpen,
  setIsTransitDrawerOpen,
  transitLines,
  selectedTransitLine,
  setSelectedTransitLine,
  handleSelectTransitStop,
} = useTransitLayer({ mapInstanceRef, maplibreglRef });

  const [selectedPlace, setSelectedPlace] = useState<PlaceDetailData | null>(
    null,
  );
  const selectedPlaceRef = useRef<PlaceDetailData | null>(null);
 
 const placeCameraRef = useRef<SavedPlaceCamera | null>(null);
  const focusedPlaceRef = useRef<number | null>(null);
  const closePlace = useCallback(() => {
   
    const camera = placeCameraRef.current;
    placeCameraRef.current = null;
    focusedPlaceRef.current = null;
    selectedPlaceRef.current = null;
    setSelectedPlace(null);
    if (camera && mapInstanceRef.current) {
      mapInstanceRef.current.stop();
      mapInstanceRef.current.flyTo({ ...camera, duration: 800 });
    }
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    
    if (!map?.getSource("places-poi-source")) return;


    if (selectedPlace && selectedPlace.location) {
      const lon = selectedPlace.location.longitude;
      const lat = selectedPlace.location.latitude;
      if (
        typeof lon === "number" &&
        typeof lat === "number" &&
        focusedPlaceRef.current !== selectedPlace.id
      ) {
        if (!placeCameraRef.current) {
          map.stop();
         const center = map.getCenter();
          const padding = map.getPadding();
          placeCameraRef.current = {
            center: [center.lng, center.lat],
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
            padding: {
              top: padding.top ?? 0,
              bottom: padding.bottom ?? 0,
              left: padding.left ?? 0,
              right: padding.right ?? 0,
            },
          };
        }
        focusedPlaceRef.current = selectedPlace.id;
        const isDesktop =
          typeof window !== "undefined" && window.innerWidth >= 640;
        map.flyTo({
          center: [lon, lat],
          zoom: 17.5,
          essential: true,
          duration: 1200,
          padding: {
            left: isDesktop ? 370 : Math.min(300, window.innerWidth - 64),
            right: 0,
            top: 0,
            bottom: 0,
          },
        });
      }

     const source = getGeoJSONSource(map, "places-poi-source");
      if (source) {
        const currentData = source._data;
        if (isFeatureCollection(currentData)) {
          const exists = currentData.features.some(
            (f) => Number(f.properties?.id) === Number(selectedPlace.id),
          );
          const subcategory = categories
            .find((c) => c.slug === selectedPlace.category?.slug)
            ?.subcategories?.find(
              (s) => s.name_ar === selectedPlace.sub_category?.name_ar,
            );
          const subcategoryIcon = getSubcategoryPinIcon(
            subcategory?.slug,
            selectedPlace.sub_category?.icon,
            selectedPlace.category?.icon,
          );
          const pinId = getPoiPinImageId(subcategoryIcon);
          if (
            !exists ||
            (selectedPlace.sub_category?.name_ar &&
              currentData.features.some(
                (f) =>
                  Number(f.properties?.id) === Number(selectedPlace.id) &&
                  f.properties?.poi_pin !== pinId,
              ))
          ) {
            const newFeature: GeoJSON.Feature = {
              type: "Feature",
              id: selectedPlace.id,
              geometry: {
                type: "Point",
                coordinates: [lon, lat],
              },
              properties: {
                id: selectedPlace.id,
                title: selectedPlace.title,
                category_slug: selectedPlace.category?.slug || "",
                sub_category_icon: subcategoryIcon,
                poi_pin: pinId,
              },
            };
            void registerPoiPinIcons(map, [subcategoryIcon])
              .then(() => {
                if (
                  mapInstanceRef.current !== map ||
                  selectedPlaceRef.current !== selectedPlace
                )
                  return;
                const latestSource = getGeoJSONSource(map, "places-poi-source");
                const latest = latestSource?._data;
                if (!latestSource || !isFeatureCollection(latest)) return;
                latestSource.setData({
                  type: "FeatureCollection",
                  features: [
                    newFeature,
                    ...latest.features.filter(
                      (feature) =>
                        Number(feature.properties?.id) !==
                        Number(selectedPlace.id),
                    ),
                  ],
                });
              })
              .catch((error) =>
                console.warn("Could not render place marker icon:", error),
              );
          }
        }
      }
     const placeId = Number(selectedPlace.id);
      setPoiFilter(map, ["==", ["to-number", ["get", "id"]], placeId]);

    } else {
    placeCameraRef.current = null;
      focusedPlaceRef.current = null;
      setPoiFilter(map, null);
  
    }
  }, [loading, selectedPlace, categories]);

const {
  routingDestination,
  setRoutingDestination,
  routePickMode,
  setRoutePickMode,
  routePickModeRef,
  handleApplyRouteGeoJSON,
  handleClearRoute,
} = useRoutingLayer({ mapInstanceRef, maplibreglRef });

useEffect(() => {
  categoriesRef.current = categories;
  selectedCategoriesRef.current = selectedCategories;
  selectedSubcategoryRef.current = selectedSubcategory;
  selectedSectorRef.current = selectedSector;
  showAdminAreasRef.current = showAdminAreas;
  selectedPlaceRef.current = selectedPlace;

}, [
  categories,
  selectedCategories,
  selectedSubcategory,
  selectedSector,
  showAdminAreas,
  selectedPlace,
  routePickMode,
]);
  useEffect(() => {
  let active = true;

  loadCategories()
    .then((data) => {
      if (!active || !data?.results) return;

      setCategories(mergePlatformCategories(data.results));
    })
    .catch((err) => {
      if (active) {
        console.warn("Categories fetch notice:", err);
      }
    });

  return () => {
    active = false;
  };
}, []);

  const refreshPoiLayer = useCallback(
    async (map: MapLibreMap, catSlugs: string[]) => {
      if (!map?.getSource("admin-boundaries")) return;

       let source = getGeoJSONSource(map, "places-poi-source");

      if (!source) {
        map.addSource("places-poi-source", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          cluster: false,
        });

        map.addLayer({
          id: "places-poi-pins",
          type: "symbol",
          source: "places-poi-source",
          minzoom: 0,
          layout: {
            "icon-image": ["get", "poi_pin"],
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              11,
              0.434,
              14,
              0.56,
              17,
              0.63,
            ],
            "icon-anchor": "bottom",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
            "icon-padding": 1,
          },
        });

        map.addLayer({
          id: "places-poi-pin-hover",
          type: "symbol",
          source: "places-poi-source",
          minzoom: 0,
          filter: ["==", ["get", "id"], -1],
          layout: {
            "icon-image": ["concat", ["get", "poi_pin"], "-hover"],
            "icon-size": [
              "interpolate",
              ["linear"],
              ["zoom"],
              11,
              0.434,
              14,
              0.56,
              17,
              0.63,
            ],
            "icon-anchor": "bottom",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        });

        // تسميات الأماكن باللغة العربية
        map.addLayer({
          id: "places-poi-labels",
          type: "symbol",
          source: "places-poi-source",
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
        
        const maplibregl = maplibreglRef.current;
        if (!maplibregl) return;
       const poiPopup = new maplibregl.Popup({
          closeButton: false,
          closeOnClick: false,
          anchor: "bottom",
          offset: 48,
        });
        let hoveredPoiId: number | null = null;
        const clearPoiHover = () => {
          if (hoveredPoiId !== null)
            map.setFilter("places-poi-pin-hover", ["==", ["get", "id"], -1]);
          hoveredPoiId = null;
          poiPopup.remove();
        };

        clearPoiHoverRef.current = clearPoiHover;
        map.on("movestart", clearPoiHover);

        // حدث النقر على المنشأة أو تسميتها
const handlePoiClick = async (e: MapLayerMouseEvent) => {
  if (routePickModeRef.current) return;
  clearPoiHover();
  markEventHandled(e.originalEvent);

  const feature = e.features?.[0];
  if (feature && feature.geometry.type === "Point") {
    clearAdminSelection();
    const placeId = feature.properties.id;
    const preview = createPlacePreview(
      feature.properties,
      feature.geometry.coordinates as [number, number],
    );
    setSelectedPlace(preview);
    setSelectedArea(null);
    setSelectedMunicipality(null);
    setSelectedNeighborhood(null);
    setRoutingDestination(null);
    try {
      const pRes = await fetch(`${getApiBaseUrl()}/places/${placeId}/`);
      if (pRes.ok) {
        const pData = await pRes.json();
        setSelectedPlace((current) =>
          current === preview ? pData : current,
        );
      }
    } catch (err) {
      console.error("Error fetching place detail:", err);
    }
  }
};

        map.on("click", "places-poi-pins", handlePoiClick);
        map.on("click", "places-poi-labels", handlePoiClick);

        map.on("mousemove", "places-poi-pins", (e: MapLayerMouseEvent) => {
          const feature = e.features?.[0];
          if (!feature || feature.geometry.type !== "Point") return;
          const id = Number(feature.properties.id);
          if (hoveredPoiId === id) return;
          clearPoiHover();
          hoveredPoiId = id;
          map.setFilter("places-poi-pin-hover", ["==", ["get", "id"], id]);
          const tooltip = document.createElement("div");
          tooltip.dir = "rtl";
          tooltip.className = "text-center text-xs";
          const title = document.createElement("strong");
          title.className = "block text-[#064239]";
          title.textContent = feature.properties.title;
          const category = document.createElement("span");
          category.className = "text-[#846628]";
          category.textContent =
            feature.properties.sub_category_name ||
            feature.properties.category_name ||
            "";
          tooltip.append(title, category);
          poiPopup
           .setLngLat(feature.geometry.coordinates as [number, number])
            .setDOMContent(tooltip)
            .addTo(map);
        });

        map.on("mouseenter", "places-poi-pins", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "places-poi-pins", () => {
          clearPoiHover();
          map.getCanvas().style.cursor = "";
        });
        map.on("mouseenter", "places-poi-labels", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "places-poi-labels", () => {
          map.getCanvas().style.cursor = "";
        });
            source = getGeoJSONSource(map, "places-poi-source");
      }

      // Abort older category/viewport requests so late responses never replace newer data.
      poiRequestRef.current?.abort();
      const controller = new AbortController();
      poiRequestRef.current = controller;
    if (!catSlugs.length) {
        if (!selectedPlaceRef.current) {
          clearPoiHoverRef.current();
          source?.setData({ type: "FeatureCollection", features: [] });
        }
        return;
      }

      // جلب نقاط التصنيفات المحددة فقط عند الطلب
      try {
        const bounds = map.getBounds();
        const query = new URLSearchParams({
          categories: catSlugs.join(","),
          limit: "5000",
          bbox: [
            Math.max(-180, bounds.getWest()),
            Math.max(-90, bounds.getSouth()),
            Math.min(180, bounds.getEast()),
            Math.min(90, bounds.getNorth()),
          ].join(","),
        });
        const selectedSlugs = subcategorySlugs(categoriesRef.current, selectedSubcategoryRef.current);
        if (selectedSlugs.length)
          query.set("subcategories", selectedSlugs.join(","));
        const res = await fetch(`${getApiBaseUrl()}/places/geojson/?${query}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok) return;
        const geojson = (await res.json()) as PoiGeoJSON;
        if (controller.signal.aborted || mapInstanceRef.current !== map) return;
        if (source) {
          const iconNames = geojson.features.map((feature) =>
            getSubcategoryPinIcon(
              feature.properties?.sub_category_slug,
              feature.properties?.sub_category_icon,
              feature.properties?.category_icon,
            ),
          );
          await registerPoiPinIcons(map, iconNames);
          if (controller.signal.aborted || mapInstanceRef.current !== map)
            return;
          geojson.features = geojson.features.map((feature) => ({
            ...feature,
            properties: {
              ...feature.properties,
              poi_pin: getPoiPinImageId(
                getSubcategoryPinIcon(
                  feature.properties?.sub_category_slug,
                  feature.properties?.sub_category_icon,
                  feature.properties?.category_icon,
                ),
              ),
            },
          }));
          source.setData(geojson);
         if (selectedPlaceRef.current) {
            setPoiFilter(map, [
              "==",
              ["to-number", ["get", "id"]],
              Number(selectedPlaceRef.current.id),
            ]);
          } else if (selectedSectorRef.current) {
            setPoiFilter(map, ["==", ["get", "sector"], selectedSectorRef.current]);
          } else if (selectedSlugs.length) {
            setPoiFilter(map, [
              "in",
              ["get", "sub_category_slug"],
              ["literal", selectedSlugs],
            ]);
          } else {
            setPoiFilter(map, null);
          }
        }
      } catch (e) {
        if (!controller.signal.aborted)
          console.warn("Error refreshing POI layers:", e);
      }
    },
    [clearAdminSelection, routePickModeRef, setRoutingDestination],
  );

 useEffect(() => {
    return () => {
      // Read latest AbortController on unmount; capturing at mount would stay null.
      poiRequestRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (loading) return;
    const map = mapInstanceRef.current;
  
    if (!map) return;
    const moved = () => {
      if (selectedCategoriesRef.current.length)
        void refreshPoiLayer(map, selectedCategoriesRef.current);
    };
    map.on("moveend", moved);
    return () => {map.off("moveend", moved);};
  }, [loading, refreshPoiLayer]);

 


  const selectAdminSector = useCallback((sector: AdminAreaProperties) => {
    const map = mapInstanceRef.current;

    const feature = adminGeoJsonRef.current?.features.find((f) => f.properties.id === sector.id);
    const bounds = feature && getFeatureBounds(feature);
    if (!map || !bounds) return;
    clearAdminSelection();
    setActiveAdminSector(sector);
    const camera = map.cameraForBounds(bounds, { padding: 40, maxZoom: 12.8 });
    if (camera) map.easeTo({ ...camera, zoom: Math.max(12, camera.zoom ??12), duration: 800 });
  }, [clearAdminSelection]);

  // اختيار بلدية معينة (Level 9): عزل حدودها، إظهار أحيائها التابعة، والتقريب الذكي عليها
  const handleSelectMunicipality = useCallback(
    (props: AdminAreaProperties, feature?: Parameters<typeof getFeatureBounds>[0]) => {
      const map = mapInstanceRef.current;

      if (!map) return;

      setShowAdminAreas(true);

      if (
        selectedMunIdRef.current !== null &&
        selectedMunIdRef.current !== props.id
      ) {
        map.setFeatureState(
          { source: "admin-boundaries", id: selectedMunIdRef.current },
          { selected: false },
        );
      }
      if (selectedNeighIdRef.current !== null) {
        map.setFeatureState(
          { source: "admin-boundaries", id: selectedNeighIdRef.current },
          { selected: false },
        );
        selectedNeighIdRef.current = null;
      }

      selectedMunIdRef.current = props.id;
      map.setFeatureState(
        { source: "admin-boundaries", id: props.id },
        { selected: true },
      );

      setSelectedMunicipality(props);
      setSelectedNeighborhood(null);
      setSelectedArea(props);
      setSelectedPlace(null);
      setRoutingDestination(null);

      const feat =
        feature ||
        adminGeoJsonRef.current?.features?.find(
          (f) => Number(f.properties?.id) === Number(props.id),
        );
      if (feat) {
        const bounds = getFeatureBounds(feat);
        if (bounds) {
          const isDesktop =
            typeof window !== "undefined" && window.innerWidth >= 640;
          const camera = map.cameraForBounds(bounds, {
            padding: isDesktop
              ? { top: 90, bottom: 90, left: 360, right: 90 }
              : { top: 80, bottom: 180, left: 24, right: 24 },
            maxZoom: 13.8,
          });
          if (camera) map.easeTo({ ...camera, zoom: Math.max(13, camera.zoom ?? 13), duration: 1200 });
        }
      }
    },
    [setRoutingDestination],
  );

  // اختيار حي وتقريبه ضمن مجال ظهور حدود الأحياء.
  const handleSelectNeighborhood = useCallback((props: AdminAreaProperties, feature?: Parameters<typeof getFeatureBounds>[0]) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      if (
        selectedNeighIdRef.current !== null &&
        selectedNeighIdRef.current !== props.id
      ) {
        map.setFeatureState(
          { source: "admin-boundaries", id: selectedNeighIdRef.current },
          { selected: false },
        );
      }
      selectedNeighIdRef.current = props.id;
      map.setFeatureState(
        { source: "admin-boundaries", id: props.id },
        { selected: true },
      );

      // تعيين البلدية الحاضنة تلقائياً عند النقر المباشر على أي حي
      const parentId = props.parent_id;
      if (parentId) {
        const parentMun =
          adminFeatures.find(
            (f) => Number(f.properties?.id) === Number(parentId),
          ) ||
          adminGeoJsonRef.current?.features?.find(
            (f) => Number(f.properties?.id) === Number(parentId),
          );
        if (parentMun) {
          setSelectedMunicipality(parentMun.properties);
          selectedMunIdRef.current = parentMun.properties.id;
        }
      }

      setSelectedNeighborhood(props);
      setSelectedArea(props);
      setSelectedPlace(null);
      setRoutingDestination(null);

      const feat =
        feature ||
        adminGeoJsonRef.current?.features?.find(
          (f) => Number(f.properties?.id) === Number(props.id),
        );
      if (feat) {
        const bounds = getFeatureBounds(feat);
        if (bounds) {
          const isDesktop =
            typeof window !== "undefined" && window.innerWidth >= 640;
          map.fitBounds(bounds, {
            padding: isDesktop
              ? { top: 90, bottom: 90, left: 360, right: 90 }
              : { top: 80, bottom: 180, left: 24, right: 24 },
            duration: 1000,
            maxZoom: 13.9,
          });
        }
      }
    },
    [adminFeatures, setRoutingDestination],
  );

  const handleResetToMunicipality = useCallback(() => {
    if (selectedMunicipality) handleSelectMunicipality(selectedMunicipality);
  }, [selectedMunicipality, handleSelectMunicipality]);

  const handleResetToAllMunicipalities = useCallback(() => {
    clearAdminSelection();
    setShowAdminAreas(true);
  fitDamascusBounds(mapInstanceRef.current);
  }, [clearAdminSelection]);

  const handleCloseAdminAreaCard = handleResetToAllMunicipalities;

  const handleToggleAdminAreas = useCallback(() => {
    if (selectedCategoriesRef.current.length) return;
    clearAdminSelection();
    if (showAdminAreas) setShowAdminAreas(false);
    else handleResetToAllMunicipalities();
  }, [showAdminAreas, clearAdminSelection, handleResetToAllMunicipalities]);


const mapHandlersRef = useRef<{
    closePlace: typeof closePlace;
    handleResetToAllMunicipalities: typeof handleResetToAllMunicipalities;
    handleSelectMunicipality: typeof handleSelectMunicipality;
    handleSelectNeighborhood: typeof handleSelectNeighborhood;
    refreshPoiLayer: typeof refreshPoiLayer;
    selectAdminSector: typeof selectAdminSector;
    userLocation: typeof userLocation;
  } | null>(null);

  // Sync latest handlers so map event listeners never capture stale closures.
  useEffect(() => {
    mapHandlersRef.current = {
      closePlace,
      handleResetToAllMunicipalities,
      handleSelectMunicipality,
      handleSelectNeighborhood,
      refreshPoiLayer,
      selectAdminSector,
      userLocation,
    };
  });

  // إعداد وتشغيل الخريطة المتجهة لمرة واحدة فقط عند التركيب (Strictly Once on Mount)
  useEffect(() => {
    let isMounted = true;
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    import("maplibre-gl").then(async (maplibregl) => {
      if (!isMounted || !mapContainerRef.current || mapInstanceRef.current)
        return;
      maplibreglRef.current = maplibregl;

      // معالج الخريطة بالخلفية
      if (typeof maplibregl.setWorkerUrl === "function") {
        maplibregl.setWorkerUrl(getAssetUrl("/maplibre-gl-worker.mjs"));
      }

      // تشكيل الخط العربي
      if (
        typeof maplibregl.setRTLTextPlugin === "function" &&
        typeof maplibregl.getRTLTextPluginStatus === "function"
      ) {
        if (maplibregl.getRTLTextPluginStatus() === "unavailable") {
          try {
            await maplibregl.setRTLTextPlugin(
              getAssetUrl("/mapbox-gl-rtl-text.min.js"),
              false,
            );
          } catch (e) {
            console.warn("RTL plugin notice:", e);
          }
        }
      }

      try {
        const res = await fetch(getAssetUrl("/damascus-clean-style.json?v=2"));
        const style = applyDatabaseMapData(await res.json(), getApiBaseUrl());
        basemapLabels.current = style.layers.filter((layer): layer is SymbolLayerSpecification =>
          layer.type === "symbol" && Boolean(layer.layout?.["text-field"]) && layer.layout?.visibility !== "none"
        );

        if (style.sources.openmaptiles?.type === "vector") {
          style.sources.openmaptiles.tiles = [
            getAssetUrl("/vector-tiles/{z}/{x}/{y}.pbf"),
          ];
        }
        style.glyphs = `${getApiBaseUrl()}/fonts/{fontstack}/{range}.pbf?v=3`;
        style.sprite = getAssetUrl("/sprites/ofm");

        const map = new maplibregl.Map({
          container: mapContainerRef.current,
          style: style,
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          minZoom: 10,
          maxZoom: 20.0,
          attributionControl: false,
          maxBounds: [
            [36.1, 33.35],
            [36.58, 33.65],
          ],
        });

        // أدوات التحكم بالخريطة في الزاوية السفلية اليسارية لتفادي تداخلها مع لوحة الطبقات في اليمين
        map.addControl(
          new maplibregl.NavigationControl({ visualizePitch: true }),
          "bottom-left",
        );
        map.addControl(
          new maplibregl.ScaleControl({ unit: "metric" }),
          "bottom-left",
        );
        map.addControl(
          new maplibregl.AttributionControl({ compact: true }),
          "bottom-left",
        );

        // إعداد طبقات التقسيمات الإدارية الذكية (التسلسل الهرمي: بلديات ثم أحياء)
        const setupAdminLayers = () => {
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
            id: "admin-sectors-fill", type: "fill", source: "admin-boundaries",
            maxzoom: 12, filter: ["==", ["get", "level"], 8],
            paint: {
              "fill-color": ["case", ["boolean", ["feature-state", "hover"], false], "#c8a76a", "#064239"],
              "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.28, 0.11],
            },
          });
          map.addLayer({
            id: "admin-sectors-line", type: "line", source: "admin-boundaries",
            maxzoom: 12, filter: ["==", ["get", "level"], 8],
            paint: { "line-color": "#064239", "line-width": 2.5 },
          });
          map.addLayer({
            id: "admin-sectors-label", type: "symbol", source: "admin-boundaries",
            maxzoom: 12, filter: ["==", ["get", "level"], 8],
            layout: { "text-field": ["get", "name_ar"], "text-font": ["Klokantech Noto Sans Regular"] },
            paint: { "text-color": "#064239", "text-halo-color": "#ffffff", "text-halo-width": 2 },
          });

          // 1. طبقة الظل العميق لحدود البلديات (Level 9 Drop Shadow) لرفع الخريطة وإعطائها عمقاً وتمايزاً
          map.addLayer({
            id: "admin-municipalities-shadow",
            type: "line",
            source: "admin-boundaries",
            minzoom: 12,
            maxzoom: 13,
            filter: ["==", ["get", "level"], 9],
            layout: {
              visibility: "none",
            },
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

          // 2. ملء البلديات (Level 9) - تظليل دمشق باللون الأخضر السيادي وتحويم ذهبي متوهج عالي التباين
          map.addLayer({
            id: "admin-municipalities-fill",
            type: "fill",
            source: "admin-boundaries",
            minzoom: 12,
            maxzoom: 13,
            filter: ["==", ["get", "level"], 9],
            layout: {
              visibility: "none",
            },
            paint: {
              "fill-color": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                "#c8a76a", // اللون الذهبي المتوهج عالي التباين عند التحويم المتناسق مع الهوية
                "#064239", // اللون الأساسي السيادي لكامل دمشق
              ],
              "fill-opacity": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                0.28, // شفافية ذهبية واضحة وبارزة جداً تعطي تبايناً جذاباً وفورياً
                ["boolean", ["feature-state", "selected"], false],
                0.14,
                0.11, // شفافية خضراء سيادية راقية تبرز دمشق بالكامل دون حجب معالم الشوارع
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
            layout: {
              visibility: "none",
            },
            paint: {
              "line-color": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                "#dfb76c", // إطار ذهبي مشرق متوهج عند التحويم
                ["boolean", ["feature-state", "selected"], false],
                "#c8a76a",
                "#064239", // اللون الأساسي السيادي لإطار البلديات
              ],
              "line-width": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                3.5, // سماكة واضحة تبرز البلدية المختارة
                ["boolean", ["feature-state", "selected"], false],
                2.8,
                2.0,
              ],
              "line-opacity": 0.88,
            },
          });

          // 3. أسماء البلديات (Level 9)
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
              "text-size": [
                "interpolate",
                ["linear"],
                ["zoom"],
                11,
                11.5,
                14,
                14.5,
              ],
              "text-allow-overlap": false,
            },
            paint: {
              "text-color": "#064239",
              "text-halo-color": "#ffffff",
              "text-halo-width": 2.0,
            },
          });

          // 4. ظل حدود الأحياء (Level 10 Drop Shadow)
          map.addLayer({
            id: "admin-neighborhoods-shadow",
            type: "line",
            source: "admin-boundaries",
            minzoom: 13,
            filter: ["==", ["get", "id"], -1],
            layout: {
              visibility: "none",
            },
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

          // 5. ملء الأحياء (Level 10) - تظهر فقط عند اختيار بلدية
          map.addLayer({
            id: "admin-neighborhoods-fill",
            type: "fill",
            source: "admin-boundaries",
            minzoom: 13,
            filter: ["==", ["get", "id"], -1],
            layout: {
              visibility: "none",
            },
            paint: {
              "fill-color": [
                "case",
                ["boolean", ["feature-state", "selected"], false],
                "#c8a76a", // صبغة ذهبية دمشقية متناسقة للمنطقة المختارة
                ["boolean", ["feature-state", "hover"], false],
                "#c8a76a", // تحويم ذهبي مشرق
                "#064239", // أخضر سيادي متناسق
              ],
              "fill-opacity": [
                "case",
                ["boolean", ["feature-state", "selected"], false],
                0.15, // صبغة متناسقة وأنيقة تبرز كامل مضلع الحي بوضوح تام دون حجب الشوارع
                ["boolean", ["feature-state", "hover"], false],
                0.28,
                0.1,
              ],
            },
          });

          // 6. حدود الأحياء (Level 10)
          map.addLayer({
            id: "admin-neighborhoods-line",
            type: "line",
            source: "admin-boundaries",
            minzoom: 13,
            filter: ["==", ["get", "id"], -1],
            layout: {
              visibility: "none",
            },
            paint: {
              "line-color": [
                "case",
                ["boolean", ["feature-state", "hover"], false],
                "#dfb76c", // إطار ذهبي مضيء
                "#064239", // إطار أخضر سيادي متناسق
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

          // 7. طبقة الاستشعار التفاعلية لكافة الأحياء (Clickable Hit Area) لضمان إمكانية النقر في أي مساحة فارغة
          map.addLayer({
            id: "admin-neighborhoods-hit",
            type: "fill",
            source: "admin-boundaries",
            minzoom: 13,
            filter: ["==", ["get", "level"], 10],
            layout: {
              visibility: "none",
            },
            paint: {
              "fill-color": "#000000",
              "fill-opacity": 0.0001, // شفاف للعين ومستجيب 100% لنقرات الفأرة في أي مساحة فارغة من الحي
            },
          });

          // 8. أسماء الأحياء (Level 10) - تظهر بشكل طبيعي عند التقريب لمنع الازدحام عند التراجع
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

          // أحداث التفاعل مع البلديات (Hover & Click)
          map.on("mousemove", "admin-municipalities-fill", (e) => {
            if (
              !showAdminAreasRef.current ||
              selectedCategoriesRef.current.length
            )
              return;
            if (e.features && e.features[0]) {
              const feat = e.features[0];
              const id = Number(feat.id);
              if (
                hoveredMunIdRef.current !== null &&
                hoveredMunIdRef.current !== id
              ) {
                map.setFeatureState(
                  { source: "admin-boundaries", id: hoveredMunIdRef.current },
                  { hover: false },
                );
              }
              hoveredMunIdRef.current = id;
              map.setFeatureState(
                { source: "admin-boundaries", id },
                { hover: true },
              );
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
            if (routePickModeRef.current || !showAdminAreasRef.current || !e.features?.length) return;
            markEventHandled(e.originalEvent);
            mapHandlersRef.current?.selectAdminSector(e.features[0].properties as AdminAreaProperties);
          });
          const hoverSector = (id: number | null) => {
            const previous = hoveredSectorIdRef.current;
            if (previous === id) return;
            if (previous !== null) map.setFeatureState({ source: "admin-boundaries", id: previous }, { hover: false });
            if (id !== null) map.setFeatureState({ source: "admin-boundaries", id }, { hover: true });
            hoveredSectorIdRef.current = id;
          };
          map.on("mousemove", "admin-sectors-fill", (e) => {
            hoverSector(e.features?.[0]?.properties.id ?? null);
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", "admin-sectors-fill", () => { hoverSector(null); map.getCanvas().style.cursor = ""; });

          map.on("click", "admin-municipalities-fill", (e) => {
            if (routePickModeRef.current) return;
            if (
              !showAdminAreasRef.current ||
              selectedCategoriesRef.current.length
            )
              return;
          markEventHandled(e.originalEvent);
            setHoveredAdminArea(null);
            if (e.features && e.features[0]) {
              const feat = e.features[0];
              const props = feat.properties as AdminAreaProperties;
              mapHandlersRef.current?.handleSelectMunicipality(props, feat);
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

            const poiLayers = ["places-poi-pins", "places-poi-labels"].filter(
              (id) => Boolean(map.getLayer(id)),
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
                Number(feat.properties.id) !==
                  Number(selectedNeighIdRef.current)
              ) {
                mapHandlersRef.current?.handleResetToAllMunicipalities();
                return;
              }
              const props = feat.properties as AdminAreaProperties;
              mapHandlersRef.current?.handleSelectNeighborhood(props, feat);
            }
          };

          const handleNeighMove = (e: MapLayerMouseEvent) => {
            if (selectedCategoriesRef.current.length) return;
            if (e.features && e.features[0]) {
              const isLabel =
                e.features[0].layer?.id === "admin-neighborhoods-label";
              if (showAdminAreasRef.current || isLabel) {
                map.getCanvas().style.cursor = "pointer";
              }

              // إظهار شارة وتأثير تحويم الحي فقط عند تفعيل طبقة التقسيمات الإدارية لتفادي التشويش
              if (showAdminAreasRef.current) {
                const feat = e.features[0];
                const id = Number(feat.id);
                if (
                  hoveredNeighIdRef.current !== null &&
                  hoveredNeighIdRef.current !== id
                ) {
                  map.setFeatureState(
                    {
                      source: "admin-boundaries",
                      id: hoveredNeighIdRef.current,
                    },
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

          // تسجيل النقر على اسم الحي
          map.on("click", "admin-neighborhoods-label", handleNeighClick);
          map.on("mousemove", "admin-neighborhoods-label", handleNeighMove);
          map.on("mouseleave", "admin-neighborhoods-label", handleNeighLeave);

          map.on("click", "admin-neighborhoods-hit", handleNeighClick);
          map.on("mousemove", "admin-neighborhoods-hit", handleNeighMove);
          map.on("mouseleave", "admin-neighborhoods-hit", handleNeighLeave);

          map.on("click", (e: MapMouseEvent) => {
            if (routePickModeRef.current) {
              const point = {
                lon: e.lngLat.lng,
                lat: e.lngLat.lat,
                title: "نقطة محددة على الخريطة",
              };
              setRoutingDestination(point);
              setRoutePickMode(null);
              return;
            }
            if (isEventHandled(e.originalEvent))
              return;

            if (
              selectedMunIdRef.current !== null ||
              selectedNeighIdRef.current !== null
            ) {
              const insideSelectedArea =
                map.queryRenderedFeatures(e.point, {
                  layers: ["admin-selection-hit"],
                }).length > 0;
              if (!insideSelectedArea) {
                mapHandlersRef.current?.handleResetToAllMunicipalities();
                return;
              }
            }

            // التحقق إن كانت النقرة على تسمية حي أو بلدية أو معلم POI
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
            if (selectedPlaceRef.current) mapHandlersRef.current?.closePlace();
          });
        };

        // استدعاء التهيئة لمرة واحدة بدقة وتفادي أي وميض
        let isReadyFired = false;

        const onReady = () => {
          if (!isMounted || isReadyFired) return;
          isReadyFired = true;

          setupAdminLayers();
         
         
          map.on("movestart", (event) => {
            if ("originalEvent" in event && event.originalEvent) {
              mapHandlersRef.current?.userLocation.stopFollowing();
           }
            for (const ref of [hoveredSectorIdRef, hoveredMunIdRef, hoveredNeighIdRef]) {
              if (ref.current !== null)
                map.setFeatureState(
                  { source: "admin-boundaries", id: ref.current },
                  { hover: false },
                );
              ref.current = null;
            }
            setHoveredAdminArea(null);
            map.getCanvas().style.cursor = "";
          });
          setupLandmarkLayers(map, getAssetUrl, (item) =>
            handleSelectLandmarkRef.current?.(item),
          );
          mapHandlersRef.current?.refreshPoiLayer(map, selectedCategoriesRef.current);
          setLoading(false);
fitDamascusBounds(map, 0);
        };

        map.once("style.load", onReady);
        map.once("load", onReady);

        mapInstanceRef.current = map;
        setMapInstance(map);
      } catch (err) {
        console.error("Error initializing map:", err);
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        setMapInstance(null);
      }
    };
  }, [routePickModeRef, setRoutePickMode, setRoutingDestination]);

  useEffect(() => {
    if (!loading) {
      applyThemeToMap(
        mapInstanceRef.current,
        activeTheme,
        isDarkMode ? "dark" : "light",
      );
    }
  }, [loading, activeTheme, isDarkMode]);

  // التحكم بظهور وفلترة طبقات التقسيمات الإدارية الذكية وفق التسلسل الهرمي
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map?.getSource("admin-boundaries")) return;

    const municipalityLayers = [
      "admin-municipalities-shadow",
      "admin-municipalities-fill",
      "admin-municipalities-line",
      "admin-municipalities-label",
    ];
    const neighborhoodLayers = [
      "admin-neighborhoods-shadow",
      "admin-neighborhoods-line",
      "admin-neighborhoods-label",
      "admin-neighborhoods-hit",
    ];
    const setVisible = (layers: string[], visible: boolean) =>
      layers.forEach((id) => {
        const visibility = visible ? "visible" : "none";
        if (
          map.getLayer(id) &&
          map.getLayoutProperty(id, "visibility") !== visibility
        ) {
          map.setLayoutProperty(id, "visibility", visibility);
        }
      });

    const showPlaces = selectedCategories.length > 0 || Boolean(selectedPlace);
    const showBoundaries = showAdminAreas && !showPlaces;
    setVisible(
      ["places-poi-pins", "places-poi-pin-hover", "places-poi-labels"],
      showPlaces,
    );
    const selection = selectedNeighborhood || selectedMunicipality;
    setVisible(["admin-selection-hit"], showBoundaries && Boolean(selection));
    map.setFilter("admin-selection-hit", [
      "==",
      ["to-number", ["get", "id"]],
      Number(selection?.id ?? -1),
    ]);

    municipalityLayers.forEach((id) => {
      if (map.getLayer(id))
        map.setFilter(
          id,
          selectedMunicipality
            ? ["==", ["get", "id"], selectedMunicipality.id]
            : activeAdminSector ? ["==", ["get", "parent_id"], activeAdminSector.id]
            : ["==", ["get", "level"], 9],
        );
    });
    const neighborhoodFilter: FilterSpecification = selectedMunicipality
      ? [
          "all",
          ["==", ["get", "level"], 10],
          ["==", ["get", "parent_id"], selectedMunicipality.id],
        ]
      : activeAdminSector
        ? ["in", ["get", "parent_id"], ["literal", adminFeatures.filter(f => f.properties.parent_id === activeAdminSector.id).map(f => f.properties.id)]]
        : ["==", ["get", "level"], 10];
    neighborhoodLayers.forEach((id) => {
      if (map.getLayer(id)) map.setFilter(id, neighborhoodFilter);
    });
    if (map.getLayer("admin-neighborhoods-fill")) {
      map.setFilter(
        "admin-neighborhoods-fill",
        selectedNeighborhood
          ? [
              "==",
              ["to-number", ["get", "id"]],
              Number(selectedNeighborhood.id),
            ]
          : ["==", ["get", "id"], -1],
      );
    }
    const municipalities = adminFeatures.filter(({ properties: p }) =>
      p.level === 9 && (selectedMunicipality ? p.id === selectedMunicipality.id : !activeAdminSector || p.parent_id === activeAdminSector.id)
    );
    const municipalityIds = new Set(municipalities.map(f => f.properties.id));
    const areasByLevel = [
      adminFeatures.filter(f => f.properties.level === 8),
      municipalities,
      adminFeatures.filter(({ properties: p }) =>
        p.level === 10 &&
  ((!selectedMunicipality && !activeAdminSector) ||
    (p.parent_id !== undefined && municipalityIds.has(p.parent_id)))
      ),
    ];
    let previousLevel: number | undefined;
    let applyBatch: (() => void) | undefined;
    const cancelBatch = () => {
      if (applyBatch) map.off("idle", applyBatch);
      applyBatch = undefined;
    };
    const syncZoomVisibility = () => {
      const zoom = map.getZoom();
      const showNeighborhoods = showBoundaries && zoom >= 13 && zoom < 14;
      const level = !showBoundaries || zoom >= 14 ? -1 : zoom < 12 ? 0 : zoom < 13 ? 1 : 2;
      if (level !== previousLevel) {
        previousLevel = level;
        cancelBatch();
        const areas = areasByLevel[level];
        if (!areas?.length) {
          for (const layer of basemapLabels.current) {
            if (maskedLabels.current.delete(layer.id))
              map.setLayoutProperty(layer.id, "text-field", layer.layout!["text-field"]);
          }
        } else {
          const minZoom = level === 0 ? map.getMinZoom() : 11 + level;
          const pending = basemapLabels.current.filter(layer =>
            (layer.minzoom ?? 0) < 12 + level && (layer.maxzoom ?? Infinity) > minZoom
          ).reverse();
          let mask: ReturnType<typeof labelAreaMask>;
          applyBatch = () => {
            mask ??= labelAreaMask(areas);
            for (const layer of pending.splice(0, 3)) {
  const originalTextField = layer.layout?.["text-field"];
  if (originalTextField === undefined) continue;
  map.setLayoutProperty(
    layer.id,
    "text-field",
    ["case", mask, "", originalTextField] as unknown as NonNullable<
      SymbolLayerSpecification["layout"]
    >["text-field"],
  );
  maskedLabels.current.add(layer.id);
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
      setVisible(["admin-sectors-fill", "admin-sectors-line", "admin-sectors-label"], showBoundaries && zoom < 12);
      setVisible(municipalityLayers, showBoundaries && zoom >= 12 && zoom < 13);
      setVisible(neighborhoodLayers, showNeighborhoods);
      setVisible(
        ["admin-neighborhoods-fill"],
        showNeighborhoods && Boolean(selectedNeighborhood),
      );
    };
    syncZoomVisibility();
    map.on("zoom", syncZoomVisibility);
    return () => {
      cancelBatch();
      map.off("zoom", syncZoomVisibility);
    };
  }, [
    loading,
    showAdminAreas,
    activeAdminSector,
    adminFeatures,
    selectedCategories,
    selectedMunicipality,
    selectedNeighborhood,
    selectedPlace,
  ]);

  

  // تحديث طبقات الـ POIs عند تغيير التحديد فقط وبدون وميض الخريطة
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      refreshPoiLayer(map, selectedCategories);
    }
  }, [
    loading,
    selectedCategories,
    selectedSubcategory,
    selectedSector,
    refreshPoiLayer,
  ]);
// فلترة المعالم فورياً حسب التصنيف الفرعي المختار دون وميض أو تأخير
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map?.getLayer("places-poi-pins")) return;

    if (selectedPlaceRef.current) {
      setPoiFilter(map, [
        "==",
        ["to-number", ["get", "id"]],
        Number(selectedPlaceRef.current.id),
      ]);
      return;
    }

    if (selectedSubcategory) {
      setPoiFilter(map, [
        "in",
        ["get", "sub_category_slug"],
        ["literal", subcategorySlugs(categories, selectedSubcategory)],
      ]);
    } else {
      setPoiFilter(map, null);
    }
  }, [selectedSubcategory, selectedSector, categories]);

  useEffect(() => {
    if (!selectedSubcategory) {
      
      return;
    }

    const controller = new AbortController();
    const category = selectedCategories[0];
    const query = new URLSearchParams({ subcategory: selectedSubcategory });
    if (category) query.set("category", category);
    fetch(`${getApiBaseUrl()}/places/sectors/?${query.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Sector request failed: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setAvailableSectors(
          Array.isArray(data.results) && data.results.length > 0
            ? data.results
            : [],
        );
      })
      .catch((err) => {
        if (err.name !== "AbortError")
          console.warn("Sector fetch notice:", err);
        setAvailableSectors([]);
      });

    return () => controller.abort();
  }, [selectedSubcategory, selectedCategories]);

  const handleSelectCommandCategory = (slug: string | null) => {
    clearAdminSelection();
    clearPoiHoverRef.current();
    poiRequestRef.current?.abort();
    selectedCategoriesRef.current = slug ? [slug] : [];
    selectedPlaceRef.current = null;
    selectedSubcategoryRef.current = null;
    selectedSectorRef.current = null;
    setSelectedCategories(selectedCategoriesRef.current);
    setShowAdminAreas(!slug);
    setSelectedSubcategory(null);
    setSelectedSector(null);
    setSelectedPlace(null);
    placeCameraRef.current = null;
    focusedPlaceRef.current = null;
    const map = mapInstanceRef.current;
   getGeoJSONSource(map, "places-poi-source")?.setData({
   type: "FeatureCollection",
   features: [],
});
   fitDamascusBounds(map);
  };

  const handleSelectCommandSubcategory = (subSlug: string | null) => {
    if (subSlug === null && selectedPlaceRef.current) closePlace();
    setSelectedSubcategory(subSlug);
    setSelectedSector(null);
  };

  const handleSelectCommandSector = (sectorSlug: string | null) => {
    setSelectedSector(sectorSlug);
  };

  // إعادة تمركز الخريطة إلى كامل دمشق
  const handleResetView = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    clearSelectedStreet();
   fitDamascusBounds(map, 1200);
  };

  // التفاعل مع النقر على معالم الاستدلال الثابتة (Landmark Click Handler)
  const handleSelectLandmark = useCallback(
    async (item: LandmarkSelectPayload) => {
      clearAdminSelection();
      const preview = createPlacePreview({ ...item }, item.coordinates);
      setSelectedPlace(preview);
      setSelectedArea(null);
      setSelectedMunicipality(null);
      setSelectedNeighborhood(null);
      setRoutingDestination(null);

      if (item.id) {
        try {
          const res = await fetch(`${getApiBaseUrl()}/places/${item.id}/`);
          if (res.ok) {
            const pData = await res.json();
            setSelectedPlace((current) =>
              current === preview
                ? {
                    ...pData,
                    location: {
                      ...pData.location,
                      longitude: item.coordinates[0],
                      latitude: item.coordinates[1],
                    },
                  }
                : current,
            );
          }
        } catch (err) {
          console.error("Error fetching landmark detail:", err);
        }
      }
    },
  [clearAdminSelection, setRoutingDestination],
  );

  useEffect(() => {
    handleSelectLandmarkRef.current = handleSelectLandmark;
  }, [handleSelectLandmark]);

 

  // التفاعل مع اختيار عنصر من شريط البحث
  const handleSelectSearchResult = async (item: SearchResultItem) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (item.type === "street") {
      setSelectedPlace(null);
      setSelectedArea(null);
      handleHighlightStreet(item);
      return;
    }

    if (
      item.type === "municipality" ||
      (item.type === "area" &&
        (item.level === 9 ||
          item.title.startsWith("دائرة") ||
          item.title.startsWith("بلدية")))
    ) {
      handleSelectCommandCategory(null);
      setShowAdminAreas(true);
      const feat =
        adminFeatures.find(
          (f) => Number(f.properties?.id) === Number(item.id),
        ) ||
        adminGeoJsonRef.current?.features?.find(
          (f) => Number(f.properties?.id) === Number(item.id),
        );
      const props: AdminAreaProperties = feat?.properties || {
        id: item.id,
        name_ar: item.title,
        name_en: "",
        code: item.code || "",
        level: 9,
        level_name: "بلدية",
      };
      handleSelectMunicipality(props, feat);
      return;
    }

    if (
      item.type === "neighborhood" ||
      (item.type === "area" && item.level === 10)
    ) {
      handleSelectCommandCategory(null);
      setShowAdminAreas(true);
      const feat =
        adminFeatures.find(
          (f) => Number(f.properties?.id) === Number(item.id),
        ) ||
        adminGeoJsonRef.current?.features?.find(
          (f) => Number(f.properties?.id) === Number(item.id),
        );
      const parentId = feat?.properties?.parent_id;
      const parentMun = parentId
        ? adminFeatures.find(
            (f) => Number(f.properties?.id) === Number(parentId),
          )
        : null;
      if (parentMun) {
        setSelectedMunicipality(parentMun.properties);
        selectedMunIdRef.current = parentMun.properties.id;
      }
      const props: AdminAreaProperties = feat?.properties || {
        id: item.id,
        name_ar: item.title,
        name_en: "",
        code: item.code || "",
        level: 10,
        level_name: "حي",
        parent_id: parentId,
        parent_name_ar: parentMun?.properties?.name_ar,
      };
      handleSelectNeighborhood(props, feat);
      return;
    }

    if (item.type !== "place")
      map.flyTo({
        center: item.coordinates,
        zoom: 16.5,
        essential: true,
        duration: 1800,
      });

    if (item.type === "place") {
      clearAdminSelection();
      const preview = createPlacePreview({ ...item }, item.coordinates);
      setSelectedPlace(preview);
      setSelectedArea(null);
      setRoutingDestination(null);
      try {
        const res = await fetch(`${getApiBaseUrl()}/places/${item.id}/`);
        if (res.ok) {
          const pData = await res.json();
          setSelectedPlace((current) =>
            current === preview ? pData : current,
          );
          setSelectedArea(null);
          setRoutingDestination(null);

          // إظهار التصنيف التابع له المكان تلقائياً كالتصنيف الوحيد النشط
          if (pData.category && pData.category.slug) {
            setSelectedCategories([pData.category.slug]);
          }
        }
      } catch (err) {
        console.error("Error fetching searched place detail:", err);
      }
    } else if (item.type === "bus") {
      setIsTransitDrawerOpen(true);
      const matched = transitLines.find((l) => l.id === item.id);
      if (matched) {
        setSelectedTransitLine(matched);
      }
    }
  };

  const handleZoomToPlace = (lat: number, lon: number) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const isDesktop = typeof window !== "undefined" && window.innerWidth >= 640;
    map.flyTo({
      center: [lon, lat],
      zoom: 17.5,
      essential: true,
      duration: 1400,
      padding: isDesktop
        ? { left: 240, right: 0, top: 0, bottom: 0 }
        : { left: 0, right: 0, top: 0, bottom: 180 },
    });
  };

  // const getCategoryIcon = (slug: string) => {
  //   switch (slug) {
  //     case "healthcare":
  //       return <Hospital className="w-3.5 h-3.5 text-[#e63946]" />;
  //     case "education":
  //       return <GraduationCap className="w-3.5 h-3.5 text-[#1d3557]" />;
  //     case "government":
  //       return (
  //         <Landmark className="w-3.5 h-3.5 text-[#064239] dark:text-emerald-400" />
  //       );
  //     case "religious":
  //       return <Moon className="w-3.5 h-3.5 text-[#0d9488]" />;
  //     case "tourism":
  //       return <Sparkles className="w-3.5 h-3.5 text-[#c8a76a]" />;
  //     case "public-services":
  //       return <Wrench className="w-3.5 h-3.5 text-[#457b9d]" />;
  //     case "security":
  //       return (
  //         <Shield className="w-3.5 h-3.5 text-[#04352e] dark:text-emerald-400" />
  //       );
  //     case "economy":
  //       return <Coins className="w-3.5 h-3.5 text-[#2d6a4f]" />;
  //     case "transportation":
  //       return <Bus className="w-3.5 h-3.5 text-[#3a6962]" />;
  //     default:
  //       return (
  //         <MapPin className="w-3.5 h-3.5 text-[#064239] dark:text-emerald-400" />
  //       );
  //   }
  // };

  const handleSelectNeighborhoodByName = (neighName: string) => {
    if (!adminGeoJsonRef.current) return;
    const cleanName = neighName.replace(/^حي\s*/, "").trim();
    const feat = adminGeoJsonRef.current.features.find(
      (f) =>
        f.properties.level === 10 &&
        (f.properties.name_ar === cleanName ||
          f.properties.name_ar.includes(cleanName) ||
          cleanName.includes(f.properties.name_ar)),
    );
    if (feat) {
      handleSelectNeighborhood(feat.properties, feat);
    }
  };

  const currentTheme = THEMES[activeTheme];

  return (
    <div
      className="relative w-full h-dvh overflow-hidden"
      style={{ backgroundColor: "#f7f4ed" }}
    >
      {/* 1. حاوية الخريطة بملء الشاشة */}
      <div ref={mapContainerRef} className="w-full h-full" />

      {/* 2. مؤشر التحميل الأولي */}
      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#f8f6f1]/80 backdrop-blur-sm">
          <div className="flex items-center gap-3 bg-[#fdfbf7] text-[#064239] px-6 py-3.5 rounded-2xl shadow-2xl border border-[#064239]/15 text-sm font-bold">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#064239] border-t-transparent" />
            <span>جارٍ تحميل خريطة دمشق والتقسيمات الرسمية...</span>
          </div>
        </div>
      )}

      {/* 3. شريط الرأس الموحد الأنيق (Unified Floating Navigation Header) */}
      <header className="map-topbar" dir="rtl">
        <div className="map-glass-header">
          {/* السطر الأول: شريط الفئات العائم فوق شريط البحث (Category Command Dock) بكامل العرض */}
          <div className="map-header-categories">
            <CategoryCommandBar
              categories={categories}
              selectedCategorySlug={selectedCategories[0] || null}
              selectedSubcategorySlug={selectedSubcategory}
              selectedSectorSlug={selectedSector}
              sectors={selectedSubcategory ? availableSectors : []}
              onSelectCategory={handleSelectCommandCategory}
              onSelectSubcategory={handleSelectCommandSubcategory}
              onSelectSector={handleSelectCommandSector}
            />
          </div>

          {/* السطر الثاني: شريط التحكم والبحث الموحد (Official Emblem + Search Bar + Theme Selector) */}
          {/* اليمين: الشعار الرسمي لمحافظة دمشق (Official Damascus Governorate Emblem) */}
          <button
            type="button"
            onClick={handleResetView}
            className="map-header-logo group"
            title="محافظة دمشق - إعادة التمركز إلى وسط العاصمة"
            aria-label="شعار محافظة دمشق - إعادة التمركز إلى وسط العاصمة"
          >
            <img
              src={getAssetPath("/damascus_governorate_logo.png")}
              alt="شعار محافظة دمشق"
              className="h-16 sm:h-24 w-auto max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
            />
          </button>
        </div>
        {/* الوسط: شريط البحث الذكي المستقر تماماً (Rock-Solid Fixed Search Bar) */}
        <div className="map-header-search min-w-0">
          <DamasceneSearchBar
            onSelectResult={handleSelectSearchResult}
            activeCategorySlug={selectedCategories[0] || null}
            placeholder={
              selectedCategories[0]
                ? `ابحث داخل ${categories.find((c) => c.slug === selectedCategories[0])?.name_ar || "الفئة المحددة"}...`
                : "ابحث في دمشق"
            }
          />
        </div>
      </header>

      <a
        href="https://dec.damascus.gov.sy/portal"
        aria-label="الرئيسية"
        title="بوابة محافظة دمشق"
        className="map-header-back"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>الرئيسية</span>
      </a>

      <div
        className="map-header-theme z-40 flex items-center gap-1 rounded-2xl border border-[#064239]/10 bg-[#fdfbf7]/90 p-1 shadow-lg dark:border-white/10 dark:bg-zinc-900/90"
        dir="rtl"
        role="group"
        aria-label="عرض الخريطة وهويتها"
      >
        {/* <button
  type="button"
  onClick={() => setIsDarkMode((current) => !current)}
  aria-label={isDarkMode ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الليلي"}
  aria-pressed={isDarkMode}
  title={isDarkMode ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الليلي"}
  className="flex h-9 w-9 items-center justify-center rounded-xl text-[#064239] transition-all hover:bg-[#f3eddf] active:scale-95 cursor-pointer dark:text-amber-300 dark:hover:bg-zinc-800"
>
  {isDarkMode ? (
    <Sun className="h-4 w-4" />
  ) : (
    <Moon className="h-4 w-4" />
  )}
</button> */}
        <button
          type="button"
          onClick={() => setActiveTheme(theme => theme === "classic" ? "governorate" : "classic")}
          aria-label="تفعيل هوية المحافظة"
          aria-pressed={activeTheme === "governorate"}
          title={`تبديل الهوية — الحالية: ${currentTheme.label}`}
          className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-[#064239] hover:bg-[#f3eddf] cursor-pointer"
        >
          <Palette className="h-4 w-4" style={{ color: currentTheme.dotColor }} />
          <span className="hidden sm:inline">{currentTheme.label}</span>
        </button>
        <Box className="mx-1 h-4 w-4 text-[#c8a76a]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setMapViewMode("2d")}
          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-black transition-all cursor-pointer active:scale-95 ${
            mapViewMode === "2d"
              ? "bg-[#064239] text-white shadow-sm"
              : "text-[#064239] hover:bg-[#f3eddf] dark:text-zinc-200 dark:hover:bg-zinc-800"
          }`}
          aria-pressed={mapViewMode === "2d"}
          title="العرض ثنائي الأبعاد"
        >
          2D
        </button>
        <button
          type="button"
          onClick={() => {
            setMapViewMode("2d");
            setIsThreeDNoticeOpen(true);
          }}
          className={`rounded-xl px-2.5 py-1.5 text-[11px] font-black transition-all cursor-pointer active:scale-95 ${
            mapViewMode === "3d"
              ? "bg-[#c8a76a] text-[#064239] shadow-sm"
              : "text-[#064239] hover:bg-[#f3eddf]"
          }`}
          aria-pressed={mapViewMode === "3d"}
          title="العرض ثلاثي الأبعاد"
        >
          3D
        </button>
      </div>

      
          

      {/* 4. عناصر التحكم العائمة السفلية (المواصلات العامة والطبقات) في مكدس متناسق */}
      <div
        className="fixed sm:absolute sm:bottom-1 right-3 sm:right-4 z-20 flex flex-col items-start gap-2 sm:gap-2.5 pb-safe pointer-events-none"
        dir="rtl"
      >
        <UserLocationButton
          status={userLocation.status}
          message={userLocation.message}
          onLocate={() => {
            void userLocation.locateAndFollow().catch(() => undefined);
          }}
        />
        {routePickMode && (
          <span className="rounded-xl bg-[#064239] px-3 py-2 text-xs font-bold text-white">
            انقر على الخريطة لاختيار الوجهة
          </span>
        )}
        {/* زر المواصلات العامة العائم المخصص */}
        <div className="pointer-events-auto">
          <button
            type="button"
            onClick={() => setIsTransitDrawerOpen(!isTransitDrawerOpen)}
            className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl shadow-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
              isTransitDrawerOpen || selectedTransitLine
                ? "bg-[#064239] text-[#f7f4ed] border-[#c8a76a] ring-2 ring-[#c8a76a]/40 shadow-[#064239]/20"
                : "bg-[#fdfbf7]/95 dark:bg-zinc-900/95 text-[#064239] dark:text-zinc-200 border-[#064239]/20 hover:border-[#064239]/40 hover:bg-[#f3eddf]"
            }`}
            title="استعراض شبكة المواصلات العامة وباصات دمشق"
          >
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                isTransitDrawerOpen || selectedTransitLine
                  ? "bg-[#c8a76a] text-[#064239]"
                  : "bg-[#064239] text-[#ecc988]"
              }`}
            >
              <Bus className="w-3.5 h-3.5" />
            </div>
            <span>المواصلات العامة</span>
            {selectedTransitLine && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>
        </div>

        {/* إظهار الحدود الإدارية وإخفاؤها مباشرة */}
        <div className="pointer-events-auto">
          <button
            type="button"
            onClick={handleToggleAdminAreas}
            disabled={selectedCategories.length > 0}
            style={
              selectedCategories.length
                ? { opacity: 0.55, cursor: "not-allowed" }
                : undefined
            }
            aria-pressed={showAdminAreas}
            title={
              selectedCategories.length
                ? "ألغِ اختيار الصنف لإظهار الحدود"
                : showAdminAreas
                  ? "إخفاء الحدود الإدارية"
                  : "إظهار الحدود الإدارية"
            }
            className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl shadow-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
              showAdminAreas
                ? "bg-[#064239] text-[#f7f4ed] border-[#c8a76a]"
                : "bg-[#fdfbf7] text-[#064239] border-[#064239]/20 hover:bg-[#f3eddf]"
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>
              {showAdminAreas
                ? "إخفاء الحدود الإدارية"
                : "إظهار الحدود الإدارية"}
            </span>
          </button>
        </div>
      </div>

     {/* 5. بطاقة معلومات المنطقة الإدارية المختارة */}
      {selectedArea && !selectedPlace && !routingDestination && (
        <AdminAreaCard
          area={selectedArea}
          childNeighborhoods={childNeighborhoods}
          onClose={handleCloseAdminAreaCard}
          onResetToMunicipality={handleResetToMunicipality}
          onSelectNeighborhood={(n) => {
            const feat = adminFeatures.find(
              (f) => Number(f.properties?.id) === Number(n.id),
            );
            handleSelectNeighborhood(n, feat);
          }}
        />
      )}

      {/* 6. بطاقة تفاصيل المكان (Market Card Drawer) */}
      <PlaceDetailDrawer
        key={selectedPlace?.id}
        place={selectedPlace}
        onClose={closePlace}
        onStartRouting={(dest) => {
          setSelectedPlace(null);
          setRoutingDestination(dest);
        }}
        onZoomToPlace={handleZoomToPlace}
        onSelectNeighborhood={handleSelectNeighborhoodByName}
      />

      {/* 7. لوحة التوجيه والوصول إلى المكان (Routing Panel) */}
      <RoutingPanel
        destination={routingDestination}
        locationStatus={userLocation.status}
        getCurrentLocation={userLocation.requestFreshPosition}
        onSelectDestination={() => setRoutePickMode("destination")}
        onClose={() => setRoutingDestination(null)}
        onApplyRouteGeoJSON={handleApplyRouteGeoJSON}
        onClearRoute={handleClearRoute}
      />

      {/* 8. مستكشف شبكة المواصلات العامة وباصات دمشق */}
      <TransitDrawer
        isOpen={isTransitDrawerOpen}
        onClose={() => setIsTransitDrawerOpen(false)}
        lines={transitLines}
        selectedLine={selectedTransitLine}
        onSelectLine={setSelectedTransitLine}
        onSelectStop={handleSelectTransitStop}
      />
<MapOverlays
        isThreeDNoticeOpen={isThreeDNoticeOpen}
        onCloseThreeDNotice={closeThreeDNotice}
        showAdminAreas={showAdminAreas}
        hasSelectedCategories={selectedCategories.length > 0}
        activeAdminSector={activeAdminSector}
        selectedMunicipality={selectedMunicipality}
        selectedNeighborhood={selectedNeighborhood}
        childNeighborhoodsCount={childNeighborhoods.length}
        hoveredAdminArea={hoveredAdminArea}
        selectedStreet={selectedStreet}
        onResetToAllMunicipalities={handleResetToAllMunicipalities}
        onSelectAdminSector={selectAdminSector}
        onResetToMunicipality={handleResetToMunicipality}
        onCloseStreet={clearSelectedStreet}
      />
     
    </div>
  );
}
