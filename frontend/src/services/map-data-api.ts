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

function createCachedLoader<T>(
  loader: () => Promise<T>,
  shouldCache: (value: T) => boolean = () => true,
): () => Promise<T> {
  let cachedPromise: Promise<T> | null = null;

  return () => {
    if (!cachedPromise) {
     const request = loader()
        .then((value) => {
          if (!shouldCache(value) && cachedPromise === request) {
            cachedPromise = null;
          }
          return value;
        })
        .catch((error) => {
          if (cachedPromise === request) {
            cachedPromise = null;
          }
          throw error;
        });

     cachedPromise = request;
    }
    return cachedPromise;
  };
}

async function fetchJson<T>(url: string, errorLabel: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${errorLabel}: ${response.status}`);
  }

  const payload = await parseJsonSafe(response);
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
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
   }
    return fetchJson<AdminAreasGeoJSON>(
      getAssetUrl(ADMIN_AREAS_FALLBACK_PATH),
      "Admin GeoJSON fallback failed",
    );
  }
}

async function fetchTransitLines(): Promise<TransitLinesResponse | null> {
  const response = await fetch(`${getApiBaseUrl()}/transit/lines/`);
  if (!response.ok) return null;

  const payload = await parseJsonSafe(response);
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
  createCachedLoader<TransitLinesResponse | null>(
    fetchTransitLines,
    (value) => value !== null,
  );

export const loadCategories =
  createCachedLoader<CategoriesResponse>(fetchCategories);