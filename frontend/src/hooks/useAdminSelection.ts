"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import type { HoveredAdminArea } from "@/lib/map/admin-layers";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import {
  loadAdminAreas,
  type AdminAreasGeoJSON,
} from "@/services/map-data-api";
import { getChildNeighborhoods, getFeatureBounds } from "@/lib/geo-utils";
import { fitDamascusBounds, getGeoJSONSource } from "@/lib/map/map-helpers";

type AdminFeature = AdminAreasGeoJSON["features"][number];

interface UseAdminSelectionOptions {
  mapInstanceRef: MutableRefObject<MapLibreMap | null>;
  selectedCategoriesRef: MutableRefObject<string[]>;
  onClearPlace: () => void;
  onClearRouting: () => void;
}

export function useAdminSelection({
  mapInstanceRef,
  selectedCategoriesRef,
  onClearPlace,
  onClearRouting,
}: UseAdminSelectionOptions) {
  const [showAdminAreas, setShowAdminAreas] = useState(true);
  const showAdminAreasRef = useRef(showAdminAreas);

  const [selectedArea, setSelectedArea] = useState<AdminAreaProperties | null>(
    null,
  );
  const [selectedMunicipality, setSelectedMunicipality] =
    useState<AdminAreaProperties | null>(null);
  const [activeAdminSector, setActiveAdminSector] =
    useState<AdminAreaProperties | null>(null);
  const [selectedNeighborhood, setSelectedNeighborhood] =
    useState<AdminAreaProperties | null>(null);
  const [hoveredAdminArea, setHoveredAdminArea] =
    useState<HoveredAdminArea | null>(null);

  const [adminFeatures, setAdminFeatures] = useState<AdminFeature[]>([]);
  const adminGeoJsonRef = useRef<AdminAreasGeoJSON | null>(null);
  const hoveredSectorIdRef = useRef<number | null>(null);
  const hoveredMunIdRef = useRef<number | null>(null);
  const hoveredNeighIdRef = useRef<number | null>(null);
  const selectedMunIdRef = useRef<number | null>(null);
  const selectedNeighIdRef = useRef<number | null>(null);

  useEffect(() => {
    showAdminAreasRef.current = showAdminAreas;
  }, [showAdminAreas]);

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
  }, [mapInstanceRef]);

  const childNeighborhoods = useMemo(() => {
    if (!selectedMunicipality || adminFeatures.length === 0) return [];
    return getChildNeighborhoods(adminFeatures, selectedMunicipality.id).map(
      (f) => f.properties,
    );
  }, [selectedMunicipality, adminFeatures]);

  const adminFeaturesById = useMemo(() => {
    const map = new Map<number, AdminFeature>();
    for (const f of adminFeatures) {
      map.set(Number(f.properties?.id), f);
    }
    return map;
  }, [adminFeatures]);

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
  }, [mapInstanceRef]);

  const selectAdminSector = useCallback(
    (sector: AdminAreaProperties) => {
      const map = mapInstanceRef.current;
      const feature = adminFeaturesById.get(Number(sector.id));
      const bounds = feature && getFeatureBounds(feature);
      if (!map || !bounds) return;

      clearAdminSelection();
      setActiveAdminSector(sector);
      const camera = map.cameraForBounds(bounds, {
        padding: 40,
        maxZoom: 12.8,
      });
      if (camera) {
        map.easeTo({
          ...camera,
          zoom: Math.max(12, camera.zoom ?? 12),
          duration: 800,
        });
      }
    },
    [mapInstanceRef, clearAdminSelection, adminFeaturesById],
  );

  const handleSelectMunicipality = useCallback(
    (
      props: AdminAreaProperties,
      feature?: Parameters<typeof getFeatureBounds>[0],
    ) => {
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
      onClearPlace();
      onClearRouting();

      const feat = feature || adminFeaturesById.get(Number(props.id));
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
          if (camera) {
            map.easeTo({
              ...camera,
              zoom: Math.max(13, camera.zoom ?? 13),
              duration: 1200,
            });
          }
        }
      }
    },
    [mapInstanceRef, onClearPlace, onClearRouting, adminFeaturesById],
  );

  const handleSelectNeighborhood = useCallback(
    (
      props: AdminAreaProperties,
      feature?: Parameters<typeof getFeatureBounds>[0],
    ) => {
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

      const parentId = props.parent_id;
      if (parentId) {
        const parentMun = adminFeaturesById.get(Number(parentId));
        if (parentMun) {
          setSelectedMunicipality(parentMun.properties);
          selectedMunIdRef.current = parentMun.properties.id;
        }
      }

      setSelectedNeighborhood(props);
      setSelectedArea(props);
      onClearPlace();
      onClearRouting();

      const feat = feature || adminFeaturesById.get(Number(props.id));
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
    [mapInstanceRef, adminFeaturesById, onClearPlace, onClearRouting],
  );

  const handleSelectNeighborhoodByName = useCallback(
    (neighName: string) => {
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
    },
    [handleSelectNeighborhood],
  );

  const handleResetToMunicipality = useCallback(() => {
    if (selectedMunicipality) handleSelectMunicipality(selectedMunicipality);
  }, [selectedMunicipality, handleSelectMunicipality]);

  const handleResetToAllMunicipalities = useCallback(() => {
    clearAdminSelection();
    setShowAdminAreas(true);
    fitDamascusBounds(mapInstanceRef.current);
  }, [clearAdminSelection, mapInstanceRef]);

  const handleCloseAdminAreaCard = handleResetToAllMunicipalities;

  const handleToggleAdminAreas = useCallback(() => {
    if (selectedCategoriesRef.current.length) return;
    clearAdminSelection();
    if (showAdminAreas) setShowAdminAreas(false);
    else handleResetToAllMunicipalities();
  }, [
    selectedCategoriesRef,
    showAdminAreas,
    clearAdminSelection,
    handleResetToAllMunicipalities,
  ]);

  return {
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
  };
}