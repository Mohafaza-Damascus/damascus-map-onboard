import { getApiBaseUrl, getAssetUrl } from "./api-config";

let adminAreasPromise: Promise<any> | null = null;
let transitLinesPromise: Promise<any> | null = null;
let categoriesPromise: Promise<any> | null = null;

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