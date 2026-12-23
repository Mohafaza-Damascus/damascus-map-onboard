import { getApiBaseUrl, getAssetUrl } from "@/services/api-config";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import type { TransitLine } from "@/components/transit/TransitDrawer";
import type { mergePlatformCategories } from "@/lib/places/platform-categories";

export type AdminAreasGeoJSON = GeoJSON.FeatureCollection<
  GeoJSON.Polygon | GeoJSON.MultiPolygon,
  AdminAreaProperties
>;

export interface TransitLinesResponse {
  results?: Array<TransitLine & { routes: Partial<TransitLine>[] }>;
}

export interface CategoriesResponse {
  results?: Parameters<typeof mergePlatformCategories>[0];
}

let adminAreasPromise: Promise<AdminAreasGeoJSON> | null = null;
let transitLinesPromise: Promise<TransitLinesResponse | null> | null = null;
let categoriesPromise: Promise<CategoriesResponse> | null = null;

export function loadAdminAreas() {
  if (!adminAreasPromise) {
    adminAreasPromise = (async () => {
      try {
        const response = await fetch(`${getApiBaseUrl()}/admin-areas/`);

        if (!response.ok) {
          throw new Error(`Admin areas request failed: ${response.status}`);
        }

        return await response.json();
      } catch {
        const response = await fetch(
          getAssetUrl("/data/damascus_admin_areas.geojson"),
        );

        if (!response.ok) {
          throw new Error(`Admin GeoJSON fallback failed: ${response.status}`);
        }

        return await response.json();
      }
    })().catch((error) => {
      adminAreasPromise = null;
      throw error;
    });
  }

  return adminAreasPromise;
}

export function loadTransitLines() {
  if (!transitLinesPromise) {
    transitLinesPromise = fetch(`${getApiBaseUrl()}/transit/lines/`)
      .then((res) => (res.ok ? res.json() : null))
      .catch((error) => {
        transitLinesPromise = null;
        throw error;
      });
  }

  return transitLinesPromise;
}

export function loadCategories() {
  if (!categoriesPromise) {
    categoriesPromise = fetch(`${getApiBaseUrl()}/categories/`)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Categories request failed: ${res.status}`);
        }
        return res.json();
      })
      .catch((error) => {
        categoriesPromise = null;
        throw error;
      });
  }

  return categoriesPromise;
}