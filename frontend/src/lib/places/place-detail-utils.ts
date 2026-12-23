import { getAssetPath } from "@/services/api-config";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";

export const DEFAULT_PLACEHOLDERS: Record<string, string> = {
  healthcare:
    "https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=800&q=80",
  education:
    "https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?auto=format&fit=crop&w=800&q=80",
  government: getAssetPath("/damascus_government_cover.png"),
  religious:
    "https://upload.wikimedia.org/wikipedia/commons/d/d5/Umayyad_Mosque%2C_Damascus.jpg",
  tourism:
    "https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=800&q=80",
  "public-services":
    "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80",
  security:
    "https://images.unsplash.com/photo-1517048676732-d65bc937f952?auto=format&fit=crop&w=800&q=80",
  economy:
    "https://images.unsplash.com/photo-1559526324-4b87b5e36e44?auto=format&fit=crop&w=800&q=80",
  transportation:
    "https://images.unsplash.com/photo-1570125909232-eb263c188f7e?auto=format&fit=crop&w=800&q=80",
  default:
    "https://upload.wikimedia.org/wikipedia/commons/d/d5/Umayyad_Mosque%2C_Damascus.jpg",
};

export function getEmbedVideoUrl(url: string): string | null {
  if (!url) return null;
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=0&rel=0`;
  }
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?([0-9]+)/);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }
  return null;
}

export function getVideoThumbnail(url: string): string | null {
  if (!url) return null;
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  if (ytMatch) {
    return `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`;
  }
  return null;
}

export function formatWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, "");
  if (digits.startsWith("09") && digits.length === 10) {
    return `https://wa.me/963${digits.slice(1)}`;
  }
  return `https://wa.me/${digits}`;
}

export function formatWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function formatCleanAddress(
  loc: PlaceDetailData["location"],
  title: string,
): string {
  if (!loc?.address_text) return "";
  const cleaned = loc.address_text
    .replace(/^دمشق\s*[-–—:,]\s*/i, "")
    .replace(new RegExp(`^${title}\\s*[-–—:,]?\\s*`, "i"), "")
    .replace(new RegExp(`[-–—:,]?\\s*${title}$`, "i"), "")
    .trim();
  const neigh = (loc.neighborhood || "").replace(/^حي\s+/, "").trim();
  if (
    !cleaned ||
    cleaned === title ||
    cleaned === neigh ||
    cleaned === `حي ${neigh}`
  ) {
    return "";
  }
  return cleaned;
}

export function hasOpeningHours(hours: unknown): boolean {
  if (typeof hours === "string") return Boolean(hours.trim());
  if (!hours || typeof hours !== "object") return false;
  return Object.entries(hours).some(
    ([key, value]) =>
      key !== "description" &&
      typeof value === "string" &&
      Boolean(value.trim()),
  );
}