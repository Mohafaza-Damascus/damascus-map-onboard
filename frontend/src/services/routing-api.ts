export type RoutingPoint = { lat: number; lon: number; title: string };
export type RoutingMode = 'transit' | 'car' | 'walk';
export type RouteDirection = 'outbound' | 'inbound';

export type RouteFeature = {
  type: 'Feature';
  geometry: { type: 'LineString'; coordinates: number[][] };
  properties?: Record<string, unknown>;
};

export type RouteGeoJSON =
  | RouteFeature
  | { type: 'FeatureCollection'; features: RouteFeature[] };

export type RouteStep = {
  instruction: string;
  icon: string;
  duration_mins: number;
};

export type RouteAlternative = {
  mode: 'walk';
  summary: string;
  distance_m: number;
  duration_s: number;
  legs: RouteLeg[];
};

export type GeoPoint = {
  longitude: number;
  latitude: number;
};

export interface RouteLeg {
  mode: 'walk' | 'bus';
  distance_m: number;
  duration_seconds: number;
  geojson: RouteFeature;
  line_name?: string;
  bus_route_id?: number;
  direction?: RouteDirection;
  boarding?: number[];
  alighting?: number[];
  boarding_label?: string;
  alighting_label?: string;
}

export interface RouteResult {
  mode: RoutingMode;
  mode_title: string;
  summary: string;
  line_name?: string;
  direction?: RouteDirection;
  alternatives?: RouteAlternative[];
  recommended_mode?: 'transit' | 'walk';
  cost_syp: number;
  total_distance_km: number;
  duration_minutes: number;
  calories_burned?: number;
  steps: RouteStep[];
  route_geojson: RouteGeoJSON;
  transfers_count?: number;
  planning_buffer_minutes?: number;
  duration_estimated?: boolean;
  distance_m?: number;
  duration_seconds?: number;
  walking_distance_km?: number;
  walking_duration_minutes?: number;
  bus_distance_km?: number;
  bus_duration_minutes?: number;
  waiting_time_minutes?: number | null;
  boarding?: number[];
  alighting?: number[];
  boarding_label?: string;
  alighting_label?: string;
  boarding_safety_verified?: boolean;
  start?: GeoPoint;
  end?: GeoPoint;
  route_legs?: RouteLeg[];
}

const DEFAULT_ROUTING_ENGINE = 'database';
const DEFAULT_ROUTE_ERROR = 'لم يُعثر على مسار قابل للقيادة.';
const INVALID_RESPONSE_ERROR = 'استجابة التوجيه غير صالحة.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRouteResult(value: unknown): value is RouteResult {
  return (
    isRecord(value) &&
    isRecord(value.route_geojson) &&
    Array.isArray(value.steps)
  );
}

function buildRoutingUrl(
  apiBaseUrl: string,
  origin: RoutingPoint,
  destination: RoutingPoint,
  mode: RoutingMode,
): string {
  const query = new URLSearchParams({
    start_lat: String(origin.lat),
    start_lon: String(origin.lon),
    end_lat: String(destination.lat),
    end_lon: String(destination.lon),
    mode,
    routing_engine: DEFAULT_ROUTING_ENGINE,
  });

  return `${apiBaseUrl}/routing/?${query.toString()}`;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return null;
  }
}

export async function fetchRoutingResult(
  apiBaseUrl: string,
  origin: RoutingPoint,
  destination: RoutingPoint,
  mode: RoutingMode,
  signal: AbortSignal,
): Promise<RouteResult> {
  const url = buildRoutingUrl(apiBaseUrl, origin, destination, mode);
  const response = await fetch(url, { signal });
  const payload = await parseJsonSafe(response);

  if (!response.ok) {
    const serverError =
      isRecord(payload) &&
      typeof payload.error === 'string' &&
      payload.error.trim()
        ? payload.error
        : DEFAULT_ROUTE_ERROR;
    throw new Error(serverError);
  }

  if (!isRouteResult(payload)) {
    throw new Error(INVALID_RESPONSE_ERROR);
  }

  return payload;
}