import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import type { Map as MapLibreMap, MapLayerMouseEvent } from "maplibre-gl";
import type { CategoryInfo } from "@/components/map/LayersPanel";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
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
  setSelectedPlace: React.Dispatch<React.SetStateAction<PlaceDetailData | null>>;
  setSelectedArea: (area: AdminAreaProperties | null) => void;
  setSelectedMunicipality: (area: AdminAreaProperties | null) => void;
  setSelectedNeighborhood: (area: AdminAreaProperties | null) => void;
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
  setSelectedArea,
  setSelectedMunicipality,
  setSelectedNeighborhood,
  setRoutingDestination,
}: UsePoiLayerDeps) {
  
  const poiRequestRef = useRef<AbortController | null>(null);
  const clearPoiHoverRef = useRef(() => {});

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
              const pData = await fetchPlaceDetail(placeId);
              if (pData) {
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
          poiDataRef.current = geojson;
          source.setData(geojson);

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
        }
      } catch (e) {
        if (!controller.signal.aborted)
          console.warn("Error refreshing POI layers:", e);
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
      setSelectedArea,
      setSelectedMunicipality,
      setSelectedNeighborhood,
      setRoutingDestination,
    ],
  );

  useEffect(() => {
    return () => {
      poiRequestRef.current?.abort();
    };
  }, []);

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