"use client";

import MapOverlays from "./MapOverlays";
import MapHeader from "./MapHeader";
import MapFloatingControls from "./MapFloatingControls";
import { useSelectedStreet } from "@/hooks/useSelectedStreet";
import { useTransitLayer } from "@/hooks/useTransitLayer";
import { useAdminSelection } from "@/hooks/useAdminSelection";
import { usePoiLayer } from "@/hooks/usePoiLayer";
import { useRoutingLayer } from "@/hooks/useRoutingLayer";
import { useUserLocation } from "@/hooks/useUserLocation";
import { setupAdminLayers, bindAdminVisibility } from "@/lib/map/admin-layers";
import {
  fetchPlaceDetail,
  fetchPlaceSectors,
  type PlaceSector,
} from "@/services/places-api";
import {
  COLOR_MODE_KEY,
  COLOR_MODE_EVENT,
  DEFAULT_CENTER,
  DEFAULT_ZOOM,
  type PoiGeoJSON,
  subcategorySlugs,
  getGeoJSONSource,
  fitDamascusBounds,
  setPoiFilter,
} from "@/lib/map/map-helpers";
import {
  useEffect,
  useRef,
  useState,
  useCallback,
  useSyncExternalStore,
} from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type {
  Map as MapLibreMap,
  MapGeoJSONFeature,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { type ThemeKey, applyThemeToMap } from "@/lib/map/map-themes";
import type { SearchResultItem } from "@/components/search/DamasceneSearchBar";
import type { CategoryInfo } from "./LayersPanel";
import PlaceDetailDrawer from "@/components/places/PlaceDetailDrawer";
import { createPlacePreview } from "@/lib/places/place-preview";
import { applyDatabaseMapData } from "@/lib/map/database-map-style";
import {
  PLATFORM_CATEGORIES,
  mergePlatformCategories,
} from "@/lib/places/platform-categories";
import RoutingPanel from "@/components/routing/RoutingPanel";
import TransitDrawer from "@/components/transit/TransitDrawer";
import { getApiBaseUrl, getAssetUrl } from "@/services/api-config";
import {
  setupLandmarkLayers,
  LandmarkSelectPayload,
} from "@/lib/map/landmarks-layer";
import { useSelectedPlace } from "@/hooks/useSelectedPlace";

import { loadCategories } from "@/services/map-data-api";
import AdminAreaCard, {
  AdminAreaProperties,
} from "@/components/places/AdminAreaCard";
import {
  ADMIN_LEVEL_MUNICIPALITY,
  ADMIN_LEVEL_NEIGHBORHOOD,
} from "@/lib/geo-utils";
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

  const getColorModeSnapshot = () => {
  try {
    return localStorage.getItem(COLOR_MODE_KEY) === "dark";
  } catch {
    return false;
  }
  };
export default function MapViewer() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const maplibreglRef = useRef<typeof import("maplibre-gl") | null>(null);
  const basemapLabels = useRef<SymbolLayerSpecification[]>([]);
  const maskedLabels = useRef(new Set<string>());
  const poiDataRef = useRef<PoiGeoJSON>({
    type: "FeatureCollection",
    features: [],
  });
  const handleSelectLandmarkRef = useRef<(item: LandmarkSelectPayload) => void>(
    () => {},
  );
  const placeDetailRequestRef = useRef<AbortController | null>(null);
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

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
  }, [isDarkMode]);

  const closeThreeDNotice = () => {
    setIsThreeDNoticeOpen(false);
    setMapViewMode("2d");
  };

  // بيانات الطبقات والتصنيفات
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

  const [sectorsState, setSectorsState] = useState<{
    key: string;
    items: PlaceSector[];
  }>({ key: "", items: [] });
  const primaryCategorySlug = selectedCategories[0];
  const sectorQueryKey = selectedSubcategory
    ? `${primaryCategorySlug ?? ""}:${selectedSubcategory}`
    : "";
   const {
    selectedPlace,
    setSelectedPlace,
    selectedPlaceRef,
    closePlace,
    resetPlaceCamera,
  } = useSelectedPlace({
    mapInstanceRef,
    poiDataRef,
    categories,
    loading,
  });
  const { selectedStreet, handleHighlightStreet, clearSelectedStreet } =
    useSelectedStreet({ mapInstanceRef });

  const {
    isTransitDrawerOpen,
    setIsTransitDrawerOpen,
    transitLines,
    selectedTransitLine,
    setSelectedTransitLine,
    handleSelectTransitStop,
  } = useTransitLayer({ mapInstanceRef, maplibreglRef });

  const {
    routingDestination,
    setRoutingDestination,
    routePickMode,
    setRoutePickMode,
    routePickModeRef,
    handleApplyRouteGeoJSON,
    handleClearRoute,
  } = useRoutingLayer({ mapInstanceRef, maplibreglRef });

  const clearPlaceOnly = useCallback(() => setSelectedPlace(null), [setSelectedPlace]);
  const clearRoutingOnly = useCallback(
    () => setRoutingDestination(null),
    [setRoutingDestination],
  );

  const {
    showAdminAreas,
    setShowAdminAreas,
    showAdminAreasRef,
    selectedArea,
    setSelectedArea,
    selectedMunicipality,
    activeAdminSector,
    selectedNeighborhood,
    hoveredAdminArea,
    setHoveredAdminArea,
    adminFeatures,
    adminGeoJsonRef,
    adminFeaturesById,
    childNeighborhoods,
    hoveredSectorIdRef,
    hoveredMunIdRef,
    hoveredNeighIdRef,
    selectedMunIdRef,
    selectedNeighIdRef,
    clearAdminSelection,
    selectAdminSector,
    handleSelectMunicipality,
    handleSelectNeighborhood,
    handleSelectNeighborhoodByName,
    handleResetToMunicipality,
    handleResetToAllMunicipalities,
    handleCloseAdminAreaCard,
    handleToggleAdminAreas,
  } = useAdminSelection({
    mapInstanceRef,
    selectedCategoriesRef,
    onClearPlace: clearPlaceOnly,
    onClearRouting: clearRoutingOnly,
  });

  const { poiRequestRef, clearPoiHoverRef, refreshPoiLayer } = usePoiLayer({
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
  });



  useEffect(() => {
    categoriesRef.current = categories;
    selectedCategoriesRef.current = selectedCategories;
    selectedSubcategoryRef.current = selectedSubcategory;
    selectedSectorRef.current = selectedSector;
  
  }, [
    categories,
    selectedCategories,
    selectedSubcategory,
    selectedSector,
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


  const mapHandlersRef = useRef<{
    closePlace: typeof closePlace;
    handleResetToAllMunicipalities: typeof handleResetToAllMunicipalities;
    handleSelectMunicipality: typeof handleSelectMunicipality;
    handleSelectNeighborhood: typeof handleSelectNeighborhood;
    refreshPoiLayer: typeof refreshPoiLayer;
    selectAdminSector: typeof selectAdminSector;
    userLocation: typeof userLocation;
  } | null>(null);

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

  // إعداد وتشغيل الخريطة المتجهة لمرة واحدة فقط عند التركيب
  useEffect(() => {
    let isMounted = true;
    if (!mapContainerRef.current || mapInstanceRef.current) return;
     const styleController = new AbortController();
    import("maplibre-gl").then(async (maplibregl) => {
      if (!isMounted || !mapContainerRef.current || mapInstanceRef.current)
        return;
      maplibreglRef.current = maplibregl;

      if (typeof maplibregl.setWorkerUrl === "function") {
        maplibregl.setWorkerUrl(getAssetUrl("/maplibre-gl-worker.mjs"));
      }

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
       const res = await fetch(getAssetUrl("/damascus-clean-style.json?v=2"), {
          signal: styleController.signal,
        });
        if (!res.ok) {
          throw new Error(`Map style request failed: ${res.status}`);
        }
        const styleJson = await res.json();
        if (!isMounted || !mapContainerRef.current || mapInstanceRef.current)
          return;

        const style = applyDatabaseMapData(styleJson, getApiBaseUrl());
        basemapLabels.current = style.layers.filter(
          (layer): layer is SymbolLayerSpecification =>
            layer.type === "symbol" &&
            Boolean(layer.layout?.["text-field"]) &&
            layer.layout?.visibility !== "none",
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

        let isReadyFired = false;

        const onReady = () => {
          if (!isMounted || isReadyFired) return;
          isReadyFired = true;

          setupAdminLayers({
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
            onSelectAdminSector: (sector: AdminAreaProperties) =>
              mapHandlersRef.current?.selectAdminSector(sector),
            onSelectMunicipality: (
              props: AdminAreaProperties,
              feat?: MapGeoJSONFeature,
            ) => mapHandlersRef.current?.handleSelectMunicipality(props, feat),
            onSelectNeighborhood: (
              props: AdminAreaProperties,
              feat?: MapGeoJSONFeature,
            ) => mapHandlersRef.current?.handleSelectNeighborhood(props, feat),
            onResetToAllMunicipalities: () =>
              mapHandlersRef.current?.handleResetToAllMunicipalities(),
            onClosePlace: () => mapHandlersRef.current?.closePlace(),
          });

          map.on("movestart", (event) => {
            if ("originalEvent" in event && event.originalEvent) {
              mapHandlersRef.current?.userLocation.stopFollowing();
            }
            for (const ref of [
              hoveredSectorIdRef,
              hoveredMunIdRef,
              hoveredNeighIdRef,
            ]) {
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

         setupLandmarkLayers(
            map,
            getAssetUrl,
            (item) => handleSelectLandmarkRef.current?.(item),
            () => Boolean(routePickModeRef.current),
          );
          mapHandlersRef.current?.refreshPoiLayer(
            map,
            selectedCategoriesRef.current,
          );
          setLoading(false);
          fitDamascusBounds(map, 0);
        };

        map.once("style.load", onReady);
        map.once("load", onReady);

        mapInstanceRef.current = map;
        setMapInstance(map);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        console.error("Error initializing map:", err);
        if (isMounted) setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      styleController.abort();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        setMapInstance(null);
      }
    };
  }, [
    adminGeoJsonRef,
    hoveredMunIdRef,
    hoveredNeighIdRef,
    hoveredSectorIdRef,
    routePickModeRef,
    selectedMunIdRef,
    selectedNeighIdRef,
    setHoveredAdminArea,
    setRoutePickMode,
    setRoutingDestination,
    showAdminAreasRef,
    selectedPlaceRef
  ]);

  useEffect(() => {
    if (!loading) {
      applyThemeToMap(
        mapInstanceRef.current,
        activeTheme,
        isDarkMode ? "dark" : "light",
      );
    }
  }, [loading, activeTheme, isDarkMode]);
// التحكم بظهور وفلترة طبقات التقسيمات الإدارية وفق التسلسل الهرمي
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map?.getSource("admin-boundaries")) return;

    return bindAdminVisibility({
      map,
      showAdminAreas,
      showPlaces: selectedCategories.length > 0 || Boolean(selectedPlace),
      activeAdminSector,
      selectedMunicipality,
      selectedNeighborhood,
      adminFeatures,
      basemapLabelsRef: basemapLabels,
      maskedLabelsRef: maskedLabels,
    });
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

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (map) {
      refreshPoiLayer(map, selectedCategories);
    }
  }, [
    loading,
    selectedCategories,
    selectedSubcategory,
    refreshPoiLayer,
  ]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map?.getLayer("places-poi-pins")) return;

    if (selectedPlace?.location) {
      setPoiFilter(map, [
        "==",
        ["to-number", ["get", "id"]],
        Number(selectedPlace.id),
      ]);
      return;
    }

    if (selectedSector) {
      setPoiFilter(map, ["==", ["get", "sector"], selectedSector]);
    } else if (selectedSubcategory) {
      setPoiFilter(map, [
        "in",
        ["get", "sub_category_slug"],
        ["literal", subcategorySlugs(categories, selectedSubcategory)],
      ]);
    } else {
      setPoiFilter(map, null);
    }
 }, [selectedPlace, selectedSector, selectedSubcategory, categories]);

  useEffect(() => {
    if (!selectedSubcategory || !sectorQueryKey) {
      return;
    }

    const controller = new AbortController();
    fetchPlaceSectors(
      selectedSubcategory,
      primaryCategorySlug,
      controller.signal,
    )
      .then((results) =>
        setSectorsState({ key: sectorQueryKey, items: results }),
      )
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.warn("Sector fetch notice:", err);
          setSectorsState({ key: sectorQueryKey, items: [] });
        }
      });

    return () => controller.abort();
  }, [selectedSubcategory, primaryCategorySlug, sectorQueryKey]);

  const handleSelectCommandCategory = (slug: string | null) => {
    clearAdminSelection();
    clearPoiHoverRef.current();
    poiRequestRef.current?.abort();
    placeDetailRequestRef.current?.abort();
    selectedCategoriesRef.current = slug ? [slug] : [];
    selectedPlaceRef.current = null;
    selectedSubcategoryRef.current = null;
    selectedSectorRef.current = null;
    setSelectedCategories(selectedCategoriesRef.current);
    setShowAdminAreas(!slug);
    setSelectedSubcategory(null);
    setSelectedSector(null);
    setSelectedPlace(null);
    resetPlaceCamera();
    const map = mapInstanceRef.current;
    const emptyData: PoiGeoJSON = { type: "FeatureCollection", features: [] };
    poiDataRef.current = emptyData;
    getGeoJSONSource(map, "places-poi-source")?.setData(emptyData);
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

  const handleResetView = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    clearSelectedStreet();
    fitDamascusBounds(map, 1200);
  };

  const handleSelectLandmark = useCallback(
    async (item: LandmarkSelectPayload) => {
      clearAdminSelection();
      const preview = createPlacePreview({ ...item }, item.coordinates);
      setSelectedPlace(preview);
      setRoutingDestination(null);

      if (item.id) {
        placeDetailRequestRef.current?.abort();
        const controller = new AbortController();
        placeDetailRequestRef.current = controller;
        try {
         const pData = await fetchPlaceDetail(item.id, controller.signal);
         if (pData && !controller.signal.aborted) {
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
          if (err instanceof Error && err.name === "AbortError") return;
          console.error("Error fetching landmark detail:", err);
        }
      }
   }, [clearAdminSelection, setRoutingDestination, setSelectedPlace]);

  useEffect(() => {
    handleSelectLandmarkRef.current = handleSelectLandmark;
  }, [handleSelectLandmark]);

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
       (item.level === ADMIN_LEVEL_MUNICIPALITY ||
          item.title.startsWith("دائرة") ||
          item.title.startsWith("بلدية")))
    ) {
      handleSelectCommandCategory(null);
      setShowAdminAreas(true);

      const feat = adminFeaturesById.get(Number(item.id));
      const props: AdminAreaProperties = feat?.properties || {
        id: item.id,
        name_ar: item.title,
        name_en: "",
        code: item.code || "",
        level: ADMIN_LEVEL_MUNICIPALITY,
        level_name: "بلدية",
      };
      handleSelectMunicipality(props, feat);
      return;
    }

    if (
      item.type === "neighborhood" ||
      (item.type === "area" && item.level === ADMIN_LEVEL_NEIGHBORHOOD)
    ) {
      handleSelectCommandCategory(null);
      setShowAdminAreas(true);
      const feat = adminFeaturesById.get(Number(item.id));
      const parentId = feat?.properties?.parent_id;
      const parentMun = parentId
        ? adminFeaturesById.get(Number(parentId))
        : undefined;
      const props: AdminAreaProperties = feat?.properties || {
        id: item.id,
        name_ar: item.title,
        name_en: "",
        code: item.code || "",
        level: ADMIN_LEVEL_NEIGHBORHOOD,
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
      selectedPlaceRef.current = preview;
      setSelectedPlace(preview);
      setRoutingDestination(null);
      placeDetailRequestRef.current?.abort();
      const controller = new AbortController();
      placeDetailRequestRef.current = controller;
      try {
       const pData = await fetchPlaceDetail(item.id, controller.signal);
        if (
          pData &&
          !controller.signal.aborted &&
          selectedPlaceRef.current === preview
        ) {
          setSelectedPlace(pData);
          setRoutingDestination(null);

          if (pData.category?.slug) {
            setSelectedCategories([pData.category.slug]);
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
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

  return (
    <div
      className="relative w-full h-dvh overflow-hidden"
      style={{ backgroundColor: "#f7f4ed" }}
    >
      <div ref={mapContainerRef} className="w-full h-full" />

      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#f8f6f1]/80 backdrop-blur-sm">
          <div className="flex items-center gap-3 bg-[#fdfbf7] text-[#064239] px-6 py-3.5 rounded-2xl shadow-2xl border border-[#064239]/15 text-sm font-bold">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#064239] border-t-transparent" />
            <span>جارٍ تحميل خريطة دمشق والتقسيمات الرسمية...</span>
          </div>
        </div>
      )}

      <MapHeader
        categories={categories}
        selectedCategorySlug={selectedCategories[0] || null}
        selectedSubcategorySlug={selectedSubcategory}
        selectedSectorSlug={selectedSector}
        sectors={sectorsState.key === sectorQueryKey ? sectorsState.items : []}
        activeTheme={activeTheme}
        mapViewMode={mapViewMode}
        onSelectCategory={handleSelectCommandCategory}
        onSelectSubcategory={handleSelectCommandSubcategory}
        onSelectSector={handleSelectCommandSector}
        onResetView={handleResetView}
        onSelectSearchResult={handleSelectSearchResult}
        onToggleTheme={() =>
          setActiveTheme((theme) =>
            theme === "classic" ? "governorate" : "classic",
          )
        }
        onSelect2D={() => setMapViewMode("2d")}
        onOpen3DNotice={() => {
          setMapViewMode("2d");
          setIsThreeDNoticeOpen(true);
        }}
      />

      <MapFloatingControls
        locationStatus={userLocation.status}
        locationMessage={userLocation.message}
        onLocate={() => {
          void userLocation.locateAndFollow().catch(() => undefined);
        }}
        routePickMode={routePickMode}
        isTransitDrawerOpen={isTransitDrawerOpen}
        hasSelectedTransitLine={Boolean(selectedTransitLine)}
        onToggleTransitDrawer={() =>
          setIsTransitDrawerOpen(!isTransitDrawerOpen)
        }
        showAdminAreas={showAdminAreas}
        hasSelectedCategories={selectedCategories.length > 0}
        onToggleAdminAreas={handleToggleAdminAreas}
      />

      {selectedArea && !selectedPlace && !routingDestination && (
        <AdminAreaCard
          area={selectedArea}
          childNeighborhoods={childNeighborhoods}
          onClose={handleCloseAdminAreaCard}
          onResetToMunicipality={handleResetToMunicipality}
          onSelectNeighborhood={(n) => {
            const feat = adminFeaturesById.get(Number(n.id));
            handleSelectNeighborhood(n, feat);
          }}
        />
      )}

      <PlaceDetailDrawer
        key={selectedPlace?.id}
        place={selectedPlace}
        onClose={closePlace}
        onStartRouting={(dest) => {
          setSelectedPlace(null);
          setRoutingDestination(dest);
        }}
       
        onSelectNeighborhood={handleSelectNeighborhoodByName}
      />

      <RoutingPanel
        destination={routingDestination}
        locationStatus={userLocation.status}
        getCurrentLocation={userLocation.requestFreshPosition}
        onSelectDestination={() => setRoutePickMode("destination")}
        onClose={() => setRoutingDestination(null)}
        onApplyRouteGeoJSON={handleApplyRouteGeoJSON}
        onClearRoute={handleClearRoute}
      />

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