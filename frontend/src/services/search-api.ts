import type { Geometry } from "geojson";
import { getApiBaseUrl } from "@/services/api-config";

export type SearchItemType =
  | "place"
  | "area"
  | "municipality"
  | "neighborhood"
  | "street"
  | "bus";

type SearchGroupKey =
  | "municipalities"
  | "neighborhoods"
  | "streets"
  | "places"
  | "buses";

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

export type SearchGroupedData = Partial<
  Record<SearchGroupKey, SearchResultItem[]>
>;

export type SearchCountsData = Partial<Record<"all" | SearchGroupKey, number>>;

export interface SearchResponse {
  results: SearchResultItem[];
  grouped: SearchGroupedData;
  counts: SearchCountsData;
}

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

function buildSearchUrl(
  query: string,
  activeCategorySlug?: string | null,
): string {
  const params = new URLSearchParams({ q: query });
  if (activeCategorySlug) {
    params.set("category", activeCategorySlug);
  }
  return `${getApiBaseUrl()}/search/?${params.toString()}`;
}

export async function fetchSearchResults(
  query: string,
  activeCategorySlug?: string | null,
  signal?: AbortSignal,
): Promise<SearchResponse | null> {
  const res = await fetch(buildSearchUrl(query, activeCategorySlug), { signal });
  if (!res.ok) return null;

  const payload = await parseJsonSafe(res);
  if (!isRecord(payload)) return null;

  const results = Array.isArray(payload.results)
    ? (payload.results as SearchResultItem[])
    : [];

  return {
    results,
    grouped: isRecord(payload.grouped)
      ? (payload.grouped as SearchGroupedData)
      : {},
    counts: isRecord(payload.counts)
      ? (payload.counts as SearchCountsData)
      : { all: results.length },
  };
}