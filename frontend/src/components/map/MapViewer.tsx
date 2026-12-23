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
import { setupAdminLayers } from "@/lib/map/admin-layers";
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
  type SavedPlaceCamera,
  type PoiGeoJSON,
  subcategorySlugs,
  getGeoJSONSource,
  isFeatureCollection,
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
  FilterSpecification,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  SymbolLayerSpecification,
} from "maplibre-gl";
import { type ThemeKey, applyThemeToMap } from "@/lib/map/map-themes";
import type { SearchResultItem } from "@/components/search/DamasceneSearchBar";
import type { CategoryInfo } from "./LayersPanel";
import PlaceDetailDrawer, {
  PlaceDetailData,
} from "@/components/places/PlaceDetailDrawer";
import { createPlacePreview } from "@/lib/places/place-preview";
import { applyDatabaseMapData } from "@/lib/map/database-map-style";
import {
  PLATFORM_CATEGORIES,
  mergePlatformCategories,
} from "@/lib/places/platform-categories";
import RoutingPanel from "@/components/routing/RoutingPanel";
import TransitDrawer from "@/components/transit/TransitDrawer";
import { getApiBaseUrl, getAssetUrl } from "@/services/api-config";
import { labelAreaMask } from "@/lib/geo-utils";
import {
  setupLandmarkLayers,
  LandmarkSelectPayload,
} from "@/lib/map/landmarks-layer";
import {
  getPoiPinImageId,
  getSubcategoryPinIcon,
  registerPoiPinIcons,
} from "@/lib/places/poi-marker-icons";
import { loadCategories } from "@/services/map-data-api";
import AdminAreaCard, {
  AdminAreaProperties,
} from "@/components/places/AdminAreaCard";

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

  const [availableSectors, setAvailableSectors] = useState<PlaceSector[]>([]);

  // المكان المحدد وحفظ الكاميرا
  const [selectedPlace, setSelectedPlace] = useState<PlaceDetailData | null>(
    null,
  );
  const selectedPlaceRef = useRef<PlaceDetailData | null>(null);
  const placeCameraRef = useRef<SavedPlaceCamera | null>(null);
  const focusedPlaceRef = useRef<number | null>(null);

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

  const clearPlaceOnly = useCallback(() => setSelectedPlace(null), []);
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
    setSelectedMunicipality,
    activeAdminSector,
    selectedNeighborhood,
    setSelectedNeighborhood,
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
    setSelectedArea,
    setSelectedMunicipality,
    setSelectedNeighborhood,
    setRoutingDestination,
  });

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
    categoriesRef.current = categories;
    selectedCategoriesRef.current = selectedCategories;
    selectedSubcategoryRef.current = selectedSubcategory;
    selectedSectorRef.current = selectedSector;
    selectedPlaceRef.current = selectedPlace;
  }, [
    categories,
    selectedCategories,
    selectedSubcategory,
    selectedSector,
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
        const currentData = poiDataRef.current;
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
            const newFeature: PoiGeoJSON["features"][number] = {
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
                const latest = poiDataRef.current;
                if (!latestSource || !isFeatureCollection(latest)) return;
                const nextData: PoiGeoJSON = {
                  type: "FeatureCollection",
                  features: [
                    newFeature,
                    ...latest.features.filter(
                      (feature) =>
                        Number(feature.properties?.id) !==
                        Number(selectedPlace.id),
                    ),
                  ],
                };
                poiDataRef.current = nextData;
                latestSource.setData(nextData);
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
        const res = await fetch(getAssetUrl("/damascus-clean-style.json?v=2"));
        const style = applyDatabaseMapData(await res.json(), getApiBaseUrl());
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

          setupLandmarkLayers(map, getAssetUrl, (item) =>
            handleSelectLandmarkRef.current?.(item),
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
            : activeAdminSector
              ? ["==", ["get", "parent_id"], activeAdminSector.id]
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
    const municipalities = adminFeatures.filter(
      ({ properties: p }) =>
        p.level === 9 &&
        (selectedMunicipality
          ? p.id === selectedMunicipality.id
          : !activeAdminSector || p.parent_id === activeAdminSector.id),
    );
    const municipalityIds = new Set(municipalities.map((f) => f.properties.id));
    const areasByLevel = [
      adminFeatures.filter((f) => f.properties.level === 8),
      municipalities,
      adminFeatures.filter(
        ({ properties: p }) =>
          p.level === 10 &&
          ((!selectedMunicipality && !activeAdminSector) ||
            (p.parent_id !== undefined && municipalityIds.has(p.parent_id))),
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
      const level =
        !showBoundaries || zoom >= 14 ? -1 : zoom < 12 ? 0 : zoom < 13 ? 1 : 2;
      if (level !== previousLevel) {
        previousLevel = level;
        cancelBatch();
        const areas = areasByLevel[level];
        if (!areas?.length) {
          for (const layer of basemapLabels.current) {
            if (maskedLabels.current.delete(layer.id))
              map.setLayoutProperty(
                layer.id,
                "text-field",
                layer.layout!["text-field"],
              );
          }
        } else {
          const minZoom = level === 0 ? map.getMinZoom() : 11 + level;
          const pending = basemapLabels.current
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
      setVisible(
        ["admin-sectors-fill", "admin-sectors-line", "admin-sectors-label"],
        showBoundaries && zoom < 12,
      );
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
    fetchPlaceSectors(
      selectedSubcategory,
      selectedCategories[0],
      controller.signal,
    )
      .then((results) => setAvailableSectors(results))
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
      setSelectedArea(null);
      setSelectedMunicipality(null);
      setSelectedNeighborhood(null);
      setRoutingDestination(null);

      if (item.id) {
        try {
          const pData = await fetchPlaceDetail(item.id);
          if (pData) {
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
    [
      clearAdminSelection,
      setRoutingDestination,
      setSelectedArea,
      setSelectedMunicipality,
      setSelectedNeighborhood,
    ],
  );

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
        (item.level === 9 ||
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
        const pData = await fetchPlaceDetail(item.id);
        if (pData) {
          setSelectedPlace((current) =>
            current === preview ? pData : current,
          );
          setSelectedArea(null);
          setRoutingDestination(null);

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
        sectors={selectedSubcategory ? availableSectors : []}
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
        onZoomToPlace={handleZoomToPlace}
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