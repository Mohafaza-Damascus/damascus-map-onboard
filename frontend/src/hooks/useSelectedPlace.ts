"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import type { CategoryInfo } from "@/components/map/LayersPanel";
import {
  type PoiGeoJSON,
  type SavedPlaceCamera,
  getGeoJSONSource,
  isFeatureCollection,
  setPoiFilter,
} from "@/lib/map/map-helpers";
import {
  getPoiPinImageId,
  getSubcategoryPinIcon,
  registerPoiPinIcons,
} from "@/lib/places/poi-marker-icons";

const POI_SOURCE_ID = "places-poi-source";
const PLACE_FOCUS_ZOOM = 17.5;

function isDesktopViewport() {
  return typeof window !== "undefined" && window.innerWidth >= 640;
}

function captureMapCamera(map: MapLibreMap): SavedPlaceCamera {
  const center = map.getCenter();
  const padding = map.getPadding();
  return {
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

function resolvePlacePin(place: PlaceDetailData, categories: CategoryInfo[]) {
  const subcategory = categories
    .find((c) => c.slug === place.category?.slug)
    ?.subcategories?.find((s) => s.name_ar === place.sub_category?.name_ar);

  const subcategoryIcon = getSubcategoryPinIcon(
    subcategory?.slug,
    place.sub_category?.icon,
    place.category?.icon,
  );

  return {
    subcategoryIcon,
    pinId: getPoiPinImageId(subcategoryIcon),
  };
}

interface UseSelectedPlaceOptions {
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  poiDataRef: MutableRefObject<PoiGeoJSON>;
  categories: CategoryInfo[];
  loading: boolean;
}

export function useSelectedPlace({
  mapInstanceRef,
  poiDataRef,
  categories,
  loading,
}: UseSelectedPlaceOptions) {
  const [selectedPlace, setSelectedPlace] = useState<PlaceDetailData | null>(
    null,
  );
  const selectedPlaceRef = useRef<PlaceDetailData | null>(null);
  const placeCameraRef = useRef<SavedPlaceCamera | null>(null);
  const focusedPlaceRef = useRef<number | null>(null);

  useEffect(() => {
    selectedPlaceRef.current = selectedPlace;
  }, [selectedPlace]);

  const resetPlaceCamera = useCallback(() => {
    placeCameraRef.current = null;
    focusedPlaceRef.current = null;
  }, []);

  const closePlace = useCallback(() => {
    const camera = placeCameraRef.current;
    resetPlaceCamera();
    selectedPlaceRef.current = null;
    setSelectedPlace(null);
    if (camera && mapInstanceRef.current) {
      mapInstanceRef.current.stop();
      mapInstanceRef.current.flyTo({ ...camera, duration: 800 });
    }
  }, [mapInstanceRef, resetPlaceCamera]);

  const handleZoomToPlace = useCallback(
    (lat: number, lon: number) => {
      const map = mapInstanceRef.current;
      if (!map) return;

      map.flyTo({
        center: [lon, lat],
        zoom: PLACE_FOCUS_ZOOM,
        essential: true,
        duration: 1400,
        padding: isDesktopViewport()
          ? { left: 240, right: 0, top: 0, bottom: 0 }
          : { left: 0, right: 0, top: 0, bottom: 180 },
      });
    },
    [mapInstanceRef],
  );

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const source = getGeoJSONSource(map, POI_SOURCE_ID);
    if (!source) return;

    if (!selectedPlace?.location) {
      resetPlaceCamera();
      setPoiFilter(map, null);
      return;
    }

    const placeId = Number(selectedPlace.id);
    const lon = selectedPlace.location.longitude;
    const lat = selectedPlace.location.latitude;
    const hasValidCoords = typeof lon === "number" && typeof lat === "number";

    if (hasValidCoords && focusedPlaceRef.current !== selectedPlace.id) {
      if (!placeCameraRef.current) {
        map.stop();
        placeCameraRef.current = captureMapCamera(map);
      }
      focusedPlaceRef.current = selectedPlace.id;

      map.flyTo({
        center: [lon, lat],
        zoom: PLACE_FOCUS_ZOOM,
        essential: true,
        duration: 1200,
        padding: {
          left: isDesktopViewport()
            ? 370
            : Math.min(300, window.innerWidth - 64),
          right: 0,
          top: 0,
          bottom: 0,
        },
      });
    }

    let isCancelled = false;
    const currentData = poiDataRef.current;

    if (hasValidCoords && isFeatureCollection(currentData)) {
      const { subcategoryIcon, pinId } = resolvePlacePin(
        selectedPlace,
        categories,
      );
      const matchingFeatures = currentData.features.filter(
        (f) => Number(f.properties?.id) === placeId,
      );
      const shouldUpdateMarker =
        matchingFeatures.length === 0 ||
        (Boolean(selectedPlace.sub_category?.name_ar) &&
          matchingFeatures.some((f) => f.properties?.poi_pin !== pinId));

      if (shouldUpdateMarker) {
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
              isCancelled ||
              mapInstanceRef.current !== map ||
              selectedPlaceRef.current !== selectedPlace
            ) {
              return;
            }
            const latestSource = getGeoJSONSource(map, POI_SOURCE_ID);
            const latest = poiDataRef.current;
            if (!latestSource || !isFeatureCollection(latest)) return;

            const nextData: PoiGeoJSON = {
              type: "FeatureCollection",
              features: [
                newFeature,
                ...latest.features.filter(
                  (feature) => Number(feature.properties?.id) !== placeId,
                ),
              ],
            };
            poiDataRef.current = nextData;
            latestSource.setData(nextData);
          })
          .catch((error) => {
            if (!isCancelled) {
              console.warn("Could not render place marker icon:", error);
            }
          });
      }
    }

    setPoiFilter(map, ["==", ["to-number", ["get", "id"]], placeId]);

    return () => {
      isCancelled = true;
    };
  }, [
    loading,
    selectedPlace,
    categories,
    mapInstanceRef,
    poiDataRef,
    resetPlaceCamera,
  ]);

  return {
    selectedPlace,
    setSelectedPlace,
    selectedPlaceRef,
    closePlace,
    resetPlaceCamera,
    handleZoomToPlace,
  };
}