/**
 * Configuration helper for API and asset URLs.
 * Supports both local development (http://127.0.0.1:8000) and production subpaths (/developer/dalil).
 */

function stripTrailingSlashes(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

export const BASE_PATH = stripTrailingSlashes(
  process.env.NEXT_PUBLIC_BASE_PATH || '',
);

const LOCAL_API_BASE_URL = 'http://127.0.0.1:8000/api';
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1']);

export function getApiBaseUrl(): string {
 const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL
    ? stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL)
    : '';

  if (configuredApiUrl) {
    return configuredApiUrl;
  }

  if (
    typeof window !== 'undefined' &&
    !LOCAL_HOSTNAMES.has(window.location.hostname)
  ) {
    // Public tunnel: proxy API requests through the same origin.
    return `${BASE_PATH}/api`;
  }

  return LOCAL_API_BASE_URL;
}

/**
 * Returns a root-relative path for static assets, respecting BASE_PATH.
 * Isomorphic & SSR-safe: returns the exact same string on both server and client.
 * Use this for JSX elements (like <img src={getAssetPath(...) />) to prevent hydration mismatches.
 */
export function getAssetPath(path: string): string {
 const cleanPath = `/${path.replace(/^\/+/, '')}`;
  return `${BASE_PATH}${cleanPath}`;
}

/**
 * Returns a fully qualified absolute URL in browser environments.
 * Required by MapLibre GL for style specifications, sprites, glyphs, and Web Workers.
 */
export function getAssetUrl(path: string): string {
  const assetPath = getAssetPath(path);
  return typeof window !== 'undefined'
    ? `${window.location.origin}${assetPath}`
    : assetPath;
}