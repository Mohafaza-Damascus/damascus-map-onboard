import type {
  FilterSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
} from "maplibre-gl";
import type { CategoryInfo } from "@/components/map/LayersPanel";

// --- الثوابت ---
export const COLOR_MODE_KEY = "damasguide-color-mode";
export const COLOR_MODE_EVENT = "damasguide-color-mode-change";

export const DAMASCUS_BOUNDS: [[number, number], [number, number]] = [
  [36.175, 33.445],
  [36.37, 33.58],
];
export const DEFAULT_CENTER: [number, number] = [36.273, 33.512];
export const DEFAULT_ZOOM = 11.2;
export const THREE_D_VIDEO_URL =
  "https://youtu.be/LDo_ec-INyQ?si=NyE6a-28GdyKHIvJ";

const POI_FILTER_LAYERS = ["places-poi-pins", "places-poi-labels"];

// --- الأنواع ---
export type GeoJSONSourceWithData = GeoJSONSource & { _data?: unknown };
type HandledMouseEvent = Event & { _handledByLayer?: boolean };

export interface SavedPlaceCamera {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
  padding: { top: number; bottom: number; left: number; right: number };
}

export interface PoiFeatureProperties {
  sub_category_slug?: string;
  sub_category_icon?: string;
  category_icon?: string;
  [key: string]: unknown;
}

export type PoiGeoJSON = GeoJSON.FeatureCollection<
  GeoJSON.Geometry,
  PoiFeatureProperties
>;

// --- دوال التصنيفات و GeoJSON ---
export function subcategorySlugs(
  categories: CategoryInfo[],
  slug: string | null,
): string[] {
  if (!slug) return [];

  const childSlugs = categories.flatMap((category) =>
    (category.subcategories ?? [])
      .filter((sub) => sub.parent_slug === slug)
      .map((sub) => sub.slug),
  );

  return [slug, ...childSlugs];
}

export function getGeoJSONSource(
  map: MapLibreMap | null,
  id: string,
): GeoJSONSourceWithData | undefined {
  const source = map?.getSource(id);
  return source && source.type === "geojson"
    ? (source as GeoJSONSourceWithData)
    : undefined;
}

export function isFeatureCollection(
  value: unknown,
): value is GeoJSON.FeatureCollection {
  return (
    typeof value === "object" &&
    value !== null &&
    "features" in value &&
    Array.isArray((value as { features?: unknown }).features)
  );
}

function isLngLatPair(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

export function extractRouteCoordinates(data: unknown): [number, number][] {
  if (!data || typeof data !== "object") return [];

  const record = data as {
    type?: string;
    features?: Array<{ geometry?: { coordinates?: unknown } }>;
    geometry?: { coordinates?: unknown };
  };

  let raw: unknown[] = [];
  if (record.type === "FeatureCollection" && Array.isArray(record.features)) {
    raw = record.features.flatMap((feature) =>
      Array.isArray(feature.geometry?.coordinates)
        ? feature.geometry.coordinates
        : [],
    );
  } else if (Array.isArray(record.geometry?.coordinates)) {
    raw = record.geometry.coordinates;
  }

  return raw.filter(isLngLatPair);
}

// --- تتبّع أحداث النقر على الطبقات ---
export function markEventHandled(event?: Event) {
  if (event) (event as HandledMouseEvent)._handledByLayer = true;
}

export function isEventHandled(event?: Event) {
  return Boolean(event && (event as HandledMouseEvent)._handledByLayer);
}

// --- الكاميرا وفلاتر الطبقات ---
export function fitDamascusBounds(map: MapLibreMap | null, duration = 1000) {
  if (!map) return;
  map.fitBounds(DAMASCUS_BOUNDS, {
    padding: { top: 60, bottom: 60, left: 60, right: 60 },
    duration,
    maxZoom: 11.6,
  });
}

export function setPoiFilter(
  map: MapLibreMap | null,
  filter: FilterSpecification | null,
) {
  if (!map) return;
  for (const layerId of POI_FILTER_LAYERS) {
    if (map.getLayer(layerId)) {
      map.setFilter(layerId, filter);
    }
  }
}

// --- عناصر DOM لعلامات النقل ---
export function createTerminalMarkerElement(
  label: string,
  color: string,
  withDot: boolean,
  prefixIcon?: string,
) {
  const wrapper = document.createElement("div");
  wrapper.className = "pointer-events-auto cursor-pointer";

  const inner = document.createElement("div");
  inner.className = "transition-transform duration-200 hover:scale-110";
  inner.style.cssText =
    "display:flex;flex-direction:column;align-items:center;";

  const badge = document.createElement("div");
  badge.style.cssText = `background-color:${color};color:#fff;border:2px solid #fff;box-shadow:0 8px 25px rgba(0,0,0,0.4);border-radius:9999px;padding:4px 10px;font-size:11px;font-weight:900;display:flex;align-items:center;gap:6px;white-space:nowrap;direction:rtl;`;

  if (withDot) {
    const dot = document.createElement("span");
    dot.style.cssText =
      "width:8px;height:8px;border-radius:50%;background-color:#fff;display:inline-block;";
    badge.appendChild(dot);
  } else if (prefixIcon) {
    const icon = document.createElement("span");
    icon.textContent = prefixIcon;
    badge.appendChild(icon);
  }

  const text = document.createElement("span");
  text.textContent = label;
  badge.appendChild(text);

  const stem = document.createElement("div");
  stem.style.cssText = `width:2px;height:6px;background-color:${color};`;

  const pin = document.createElement("div");
  pin.style.cssText = `width:12px;height:12px;border-radius:50%;background-color:${color};border:2.5px solid #fff;box-shadow:0 0 10px ${color};`;

  inner.append(badge, stem, pin);
  wrapper.appendChild(inner);
  return wrapper;
}

export function createStopMarkerElement(
  number: number,
  color: string,
  title: string,
) {
  const wrapper = document.createElement("div");
  wrapper.className = "pointer-events-auto cursor-pointer";
  wrapper.title = title;

  const circle = document.createElement("div");
  circle.className = "transition-transform duration-150 hover:scale-125";
  circle.style.cssText = `width:24px;height:24px;border-radius:50%;background-color:#fff;color:#18181b;border:3px solid ${color};box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900;font-family:monospace;transform-origin:center center;`;
  circle.textContent = String(number);

  wrapper.appendChild(circle);
  return wrapper;
}