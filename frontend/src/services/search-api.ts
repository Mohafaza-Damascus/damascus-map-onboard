import type { Geometry } from "geojson";
import { getApiBaseUrl } from "@/services/api-config";

export type SearchItemType =
  | "place"
  | "area"
  | "municipality"
  | "neighborhood"
  | "street"
  | "bus";

export interface SearchResultItem {
  type: SearchItemType;
  id: number;
  title: string;
  subtitle: string;
  icon?: string;
  coordinates: [number, number];
  category_slug?: string;
  level?: number;
  code?: string;
  boundary?: unknown;
  bbox?: [number, number, number, number];
  geometry?: Geometry;
  highway_type?: string;
}

export interface SearchGroupedData {
  municipalities?: SearchResultItem[];
  neighborhoods?: SearchResultItem[];
  streets?: SearchResultItem[];
  places?: SearchResultItem[];
  buses?: SearchResultItem[];
}

export interface SearchCountsData {
  all?: number;
  municipalities?: number;
  neighborhoods?: number;
  streets?: number;
  places?: number;
  buses?: number;
}

export interface SearchResponse {
  results: SearchResultItem[];
  grouped: SearchGroupedData;
  counts: SearchCountsData;
}

export async function fetchSearchResults(
  query: string,
  activeCategorySlug?: string | null,
  signal?: AbortSignal,
): Promise<SearchResponse | null> {
  const catQuery = activeCategorySlug
    ? `&category=${encodeURIComponent(activeCategorySlug)}`
    : "";
  const res = await fetch(
    `${getApiBaseUrl()}/search/?q=${encodeURIComponent(query)}${catQuery}`,
    { signal },
  );
  if (!res.ok) return null;
  const data = await res.json();
  const results = Array.isArray(data.results) ? data.results : [];
  return {
    results,
    grouped: data.grouped || {},
    counts: data.counts || { all: results.length },
  };
}