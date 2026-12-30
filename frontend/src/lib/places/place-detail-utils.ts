import { getAssetPath } from "@/services/api-config";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
export type PlaceMediaItem = PlaceDetailData["media"][number];
const UMAYYAD_MOSQUE_PLACEHOLDER =
  "https://upload.wikimedia.org/wikipedia/commons/d/d5/Umayyad_Mosque%2C_Damascus.jpg";
const CITY_TRANSIT_PLACEHOLDER =
  "https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=800&q=80";

const YOUTUBE_ID_REGEX =
  /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;
const VIMEO_ID_REGEX = /vimeo\.com\/(?:video\/)?([0-9]+)/;
const CITY_PREFIX_REGEX = /^دمشق\s*[-–—:,]\s*/i;
const NEIGHBORHOOD_PREFIX_REGEX = /^حي\s+/;
const HTTP_PROTOCOL_REGEX = /^https?:\/\//i;

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const match = url.match(YOUTUBE_ID_REGEX);
  return match ? match[1] : null;
}

export const DEFAULT_PLACEHOLDERS: Record<string, string> = {
  healthcare:
    "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=800&q=80",
  education:
    "https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=800&q=80",
"damascus-governorate": getAssetPath("/damascus_government_cover.png"),
  religious: UMAYYAD_MOSQUE_PLACEHOLDER,
  tourism: CITY_TRANSIT_PLACEHOLDER,
  "public-services":
    "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80",
  security:
    "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=800&q=80",
  economy:
    "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=800&q=80",
  transportation: CITY_TRANSIT_PLACEHOLDER,
  default: UMAYYAD_MOSQUE_PLACEHOLDER,
};

export function getPlaceholderUrl(categorySlug: string): string {
  return (
    (Object.prototype.hasOwnProperty.call(DEFAULT_PLACEHOLDERS, categorySlug)
      ? DEFAULT_PLACEHOLDERS[categorySlug]
      : undefined) || DEFAULT_PLACEHOLDERS.default
  );
}

export function getEmbedVideoUrl(url: string): string | null {
  if (!url) return null;

  const youtubeId = extractYouTubeId(url);
  if (youtubeId) {
    return `https://www.youtube.com/embed/${youtubeId}?autoplay=0&rel=0`;
  }

  const vimeoMatch = url.match(VIMEO_ID_REGEX);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }

  return null;
}

export function getVideoThumbnail(url: string): string | null {
  const youtubeId = extractYouTubeId(url);
  return youtubeId
    ? `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`
    : null;
}

export function formatWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("09") && digits.length === 10) {
    return `https://wa.me/963${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}`;
}

export function formatWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  return HTTP_PROTOCOL_REGEX.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function formatCleanAddress(
  loc: PlaceDetailData["location"],
  title: string,
): string {
  if (!loc?.address_text) return "";

  let cleaned = loc.address_text.replace(CITY_PREFIX_REGEX, "");

  const escapedTitle = escapeRegExp(title);
  if (escapedTitle) {
    cleaned = cleaned
      .replace(new RegExp(`^${escapedTitle}\\s*[-–—:,]?\\s*`, "i"), "")
      .replace(new RegExp(`[-–—:,]?\\s*${escapedTitle}$`, "i"), "");
  }

  cleaned = cleaned.trim();
  const neighborhood = (loc.neighborhood || "")
    .replace(NEIGHBORHOOD_PREFIX_REGEX, "")
    .trim();

  if (
    !cleaned ||
    cleaned === title ||
    (neighborhood &&
      (cleaned === neighborhood || cleaned === `حي ${neighborhood}`))
  ) {
    return "";
  }

  return cleaned;
}

export function hasOpeningHours(hours: unknown): boolean {
  if (typeof hours === "string") return Boolean(hours.trim());
  if (!hours || typeof hours !== "object" || Array.isArray(hours)) {
   return false;
  }

  return Object.entries(hours).some(
    ([key, value]) =>
      key !== "description" &&
      typeof value === "string" &&
      Boolean(value.trim()),
  );
}