import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import { getApiBaseUrl, getAssetUrl } from "@/services/api-config";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import type { TransitLine } from "@/components/transit/TransitDrawer";
import type { mergePlatformCategories } from "@/lib/places/platform-categories";

export type AdminAreasGeoJSON = FeatureCollection<
  Polygon | MultiPolygon,
  AdminAreaProperties
>;

export interface TransitLinesResponse {
  results?: Array<TransitLine & { routes: Partial<TransitLine>[] }>;
}

export interface CategoriesResponse {
  results?: Parameters<typeof mergePlatformCategories>[0];
}

const ADMIN_AREAS_FALLBACK_PATH = "/data/damascus_admin_areas.geojson";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function createCachedLoader<T>(loader: () => Promise<T>): () => Promise<T> {
  let cachedPromise: Promise<T> | null = null;

  return () => {
    if (!cachedPromise) {
      cachedPromise = loader().catch((error) => {
        cachedPromise = null;
        throw error;
      });
    }
    return cachedPromise;
  };
}

async function fetchJson<T>(url: string, errorLabel: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${errorLabel}: ${response.status}`);
  }

  const payload: unknown = await response.json();
  if (!isRecord(payload)) {
    throw new Error(`${errorLabel}: invalid JSON response`);
  }

  return payload as unknown as T;
}

async function fetchAdminAreas(): Promise<AdminAreasGeoJSON> {
  try {
    return await fetchJson<AdminAreasGeoJSON>(
      `${getApiBaseUrl()}/admin-areas/`,
      "Admin areas request failed",
    );
  } catch {
    return fetchJson<AdminAreasGeoJSON>(
      getAssetUrl(ADMIN_AREAS_FALLBACK_PATH),
      "Admin GeoJSON fallback failed",
    );
  }
}

async function fetchTransitLines(): Promise<TransitLinesResponse | null> {
  const response = await fetch(`${getApiBaseUrl()}/transit/lines/`);
  if (!response.ok) return null;

  const payload: unknown = await response.json();
  return isRecord(payload)
    ? (payload as unknown as TransitLinesResponse)
    : null;
}

function fetchCategories(): Promise<CategoriesResponse> {
  return fetchJson<CategoriesResponse>(
    `${getApiBaseUrl()}/categories/`,
    "Categories request failed",
  );
}

export const loadAdminAreas =
  createCachedLoader<AdminAreasGeoJSON>(fetchAdminAreas);

export const loadTransitLines =
  createCachedLoader<TransitLinesResponse | null>(fetchTransitLines);

export const loadCategories =
  createCachedLoader<CategoriesResponse>(fetchCategories);