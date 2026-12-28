/**
 * geo-utils.ts
 * دوال مساعدة لحساب الحدود الجغرافية والتسلسل الهرمي للبلديات والأحياء في دمشق
 */

import type { Feature, Geometry, MultiPolygon, Polygon, Position } from "geojson";

export type LngLatBoundsLike = [[number, number], [number, number]];

type BoundsFeatureInput =
  | {
      geometry?: { coordinates?: unknown } | Geometry | null;
    }
  | null
  | undefined;

interface AdminFeatureLike {
  properties?: {
    level?: number | string | null;
    parent_id?: number | string | null;
    id?: number | string | null;
  } | null;
}

interface BoundedPolygon {
  coordinates: Position[][];
  bounds: LngLatBoundsLike;
}

export const ADMIN_LEVEL_MUNICIPALITY = 9;
export const ADMIN_LEVEL_NEIGHBORHOOD = 10;
const MIN_LINEAR_RING_POSITIONS = 4;
const LONGITUDE_BAND_COUNT = 8;
const MASK_BOUNDS_PADDING_DEG = 0.001;

function withinMultiPolygon(coordinates: Position[][][]) {
  return ["within", { type: "MultiPolygon", coordinates }];
}

function buildRectangleMask(
  west: number,
  east: number,
  south: number,
  north: number,
) {
  return withinMultiPolygon([
    [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  ]);
}

function extractBoundedPolygons(
  areas: Feature<Polygon | MultiPolygon>[],
): BoundedPolygon[] {
  const result: BoundedPolygon[] = [];

  for (const { geometry } of areas) {
    const rawPolygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.coordinates;

    for (const coordinates of rawPolygons) {
      if ((coordinates[0]?.length ?? 0) < MIN_LINEAR_RING_POSITIONS) continue;

      const bounds = getFeatureBounds({ geometry: { coordinates } });
      if (!bounds) continue;

      result.push({ coordinates, bounds });
    }
  }

  return result;
}

function computeCombinedBounds(items: BoundedPolygon[]) {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;

  for (const { bounds } of items) {
    if (bounds[0][0] < west) west = bounds[0][0];
    if (bounds[0][1] < south) south = bounds[0][1];
    if (bounds[1][0] > east) east = bounds[1][0];
    if (bounds[1][1] > north) north = bounds[1][1];
  }

  return { west, south, east, north };
}

// A label wholly inside a longitude band only needs the polygons touching that band.
// Features crossing bands use the complete geometry, including holes and multipart areas.
export function labelAreaMask(areas: Feature<Polygon | MultiPolygon>[]) {
  const boundedPolygons = extractBoundedPolygons(areas);
  if (boundedPolygons.length === 0) return false;

  const fullMask = withinMultiPolygon(
    boundedPolygons.map(({ coordinates }) => coordinates),
  );
  if (boundedPolygons.length === 1) return fullMask;

  const { west, south, east, north } = computeCombinedBounds(boundedPolygons);
  const paddedSouth = south - MASK_BOUNDS_PADDING_DEG;
  const paddedNorth = north + MASK_BOUNDS_PADDING_DEG;
  const span = east - west;

  const bands: unknown[] = ["case"];
  for (let i = 0; i < LONGITUDE_BAND_COUNT; i++) {
    const bandWest = west + (span * i) / LONGITUDE_BAND_COUNT;
    const bandEast = west + (span * (i + 1)) / LONGITUDE_BAND_COUNT;
    const nearbyPolygons = boundedPolygons
      .filter(
        ({ bounds }) => bounds[0][0] <= bandEast && bounds[1][0] >= bandWest,
      )
      .map(({ coordinates }) => coordinates);

    bands.push(
      buildRectangleMask(bandWest, bandEast, paddedSouth, paddedNorth),
      nearbyPolygons.length > 0 && withinMultiPolygon(nearbyPolygons),
    );
  }

  return [
    "all",
    buildRectangleMask(
      west - MASK_BOUNDS_PADDING_DEG,
      east + MASK_BOUNDS_PADDING_DEG,
      paddedSouth,
      paddedNorth,
    ),
    [...bands, fullMask],
  ];
}

/**
 * حساب الحدود الجغرافية الدقيقة لأي مضلع أو مضلع متعدد (Bounding Box)
 */
export function getFeatureBounds(
  feature: BoundsFeatureInput,
): LngLatBoundsLike | null {
  if (!feature?.geometry || !("coordinates" in feature.geometry)) return null;

  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  function scan(coords: unknown) {
    if (!Array.isArray(coords)) return;

    const lng = coords[0];
    const lat = coords[1];
    if (typeof lng === "number" && typeof lat === "number") {
      if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;
      if (lng < minLng) minLng = lng;
      if (lat < minLat) minLat = lat;
      if (lng > maxLng) maxLng = lng;
      if (lat > maxLat) maxLat = lat;
      return;
    }

    for (const item of coords) {
      scan(item);
    }
  }

  scan(feature.geometry.coordinates);
  if (minLng === Infinity || maxLng === -Infinity) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/**
 * استخراج الأحياء التابعة لبلدية معينة من الـ GeoJSON
 */
export function getChildNeighborhoods<T extends AdminFeatureLike>(
  features: T[],
  municipalityId: number,
): T[] {
  if (!Array.isArray(features)) return [];
  const targetId = Number(municipalityId);
  return features.filter(
    (feature) =>
      Number(feature.properties?.level) === ADMIN_LEVEL_NEIGHBORHOOD &&
      Number(feature.properties?.parent_id) === targetId,
  );
}

/**
 * استخراج بيانات البلدية بواسطة معرفها ID
 */
export function getMunicipalityById<T extends AdminFeatureLike>(
  features: T[],
  municipalityId: number,
): T | null {
  if (!Array.isArray(features)) return null;
  const targetId = Number(municipalityId);
  return (
    features.find(
      (feature) =>
        Number(feature.properties?.level) === ADMIN_LEVEL_MUNICIPALITY &&
        Number(feature.properties?.id) === targetId,
    ) ?? null
  );
}