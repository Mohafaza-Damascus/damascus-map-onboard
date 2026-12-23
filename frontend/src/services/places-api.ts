import { getApiBaseUrl } from "@/services/api-config";
import type { PoiGeoJSON } from "@/lib/map/map-helpers";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";

export interface PlaceSector {
  slug: string;
  label: string;
}

export async function fetchPlaceDetail(
  placeId: number,
  signal?: AbortSignal,
): Promise<PlaceDetailData | null> {
  const res = await fetch(`${getApiBaseUrl()}/places/${placeId}/`, { signal });
  if (!res.ok) return null;
  return (await res.json()) as PlaceDetailData;
}

export async function fetchPlacesGeoJSON(
  params: {
    categories: string[];
    bbox: [number, number, number, number];
    subcategories?: string[];
    limit?: number;
  },
  signal?: AbortSignal,
): Promise<PoiGeoJSON | null> {
  const query = new URLSearchParams({
    categories: params.categories.join(","),
    limit: String(params.limit ?? 5000),
    bbox: params.bbox.join(","),
  });
  if (params.subcategories?.length) {
    query.set("subcategories", params.subcategories.join(","));
  }
  const res = await fetch(`${getApiBaseUrl()}/places/geojson/?${query}`, {
    signal,
    cache: "no-store",
  });
  if (!res.ok) return null;
  return (await res.json()) as PoiGeoJSON;
}

export async function fetchPlaceSectors(
  subcategory: string,
  category?: string,
  signal?: AbortSignal,
): Promise<PlaceSector[]> {
  const query = new URLSearchParams({ subcategory });
  if (category) query.set("category", category);
  const res = await fetch(`${getApiBaseUrl()}/places/sectors/?${query}`, {
    signal,
  });
  if (!res.ok) throw new Error(`Sector request failed: ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.results) && data.results.length > 0
    ? data.results
    : [];
}