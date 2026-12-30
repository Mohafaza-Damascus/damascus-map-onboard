import { getApiBaseUrl } from "@/services/api-config";
import type { PoiGeoJSON } from "@/lib/map/map-helpers";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";

export interface PlaceSector {
  slug: string;
  label: string;
}

export interface PlacesGeoJSONParams {
  categories: string[];
  bbox: [number, number, number, number];
  subcategories?: string[];
  limit?: number;
}

const DEFAULT_GEOJSON_LIMIT = 5000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    return null;
  }
}

async function fetchJsonObject<T>(
  url: string,
  init?: RequestInit,
): Promise<T | null> {
  const res = await fetch(url, init);
  if (!res.ok) return null;

  const payload = await parseJsonSafe(res);
  return isRecord(payload) ? (payload as unknown as T) : null;
}

function buildPlacesGeoJSONUrl(params: PlacesGeoJSONParams): string {
  const query = new URLSearchParams({
    categories: params.categories.join(","),
    limit: String(params.limit ?? DEFAULT_GEOJSON_LIMIT),
    bbox: params.bbox.join(","),
  });
  if (params.subcategories?.length) {
    query.set("subcategories", params.subcategories.join(","));
  }

  return `${getApiBaseUrl()}/places/geojson/?${query.toString()}`;
}

export function fetchPlaceDetail(
  placeId: number,
  signal?: AbortSignal,
): Promise<PlaceDetailData | null> {
  return fetchJsonObject<PlaceDetailData>(
    `${getApiBaseUrl()}/places/${placeId}/`,
    { signal },
  );
}

export function fetchPlacesGeoJSON(
  params: PlacesGeoJSONParams,
  signal?: AbortSignal,
): Promise<PoiGeoJSON | null> {
  return fetchJsonObject<PoiGeoJSON>(buildPlacesGeoJSONUrl(params), {
    signal,
    cache: "no-store",
  });
}

export async function fetchPlaceSectors(
  subcategory: string,
  category?: string,
  signal?: AbortSignal,
): Promise<PlaceSector[]> {
  const query = new URLSearchParams({ subcategory });
  if (category) query.set("category", category);

  const res = await fetch(
    `${getApiBaseUrl()}/places/sectors/?${query.toString()}`,
    { signal },
  );
  if (!res.ok) throw new Error(`Sector request failed: ${res.status}`);

  const payload: unknown = await res.json();
  if (!isRecord(payload) || !Array.isArray(payload.results)) {
    return [];
  }

  return payload.results as PlaceSector[];
}