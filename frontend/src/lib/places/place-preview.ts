import type { PlaceDetailData } from '@/components/places/PlaceDetailDrawer';

const DEFAULT_PLACE_TITLE = 'مكان';
const DEFAULT_CATEGORY_NAME = 'معلم على الخريطة';

function readText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return '';
}

function readFirstText(values: unknown[], fallback = ''): string {
  for (const value of values) {
    const text = readText(value);
    if (text) return text;
  }
  return fallback;
}

function readNumericId(value: unknown): number {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed || 0 : 0;
}

// Show the map's own data immediately, even if the detail API is unavailable.
export function createPlacePreview(
  properties: Record<string, unknown>,
  coordinates: [number, number],
): PlaceDetailData {
  const [longitude, latitude] = coordinates;

  return {
    id: readNumericId(properties.id),
    title: readFirstText(
      [properties.title, properties.name],
      DEFAULT_PLACE_TITLE,
    ),
    title_en: readText(properties.title_en),
    description: readText(properties.description),
    category: {
      id: 0,
      name_ar: readFirstText(
        [properties.category_name_ar, properties.category_name],
        DEFAULT_CATEGORY_NAME,
      ),
      slug: readText(properties.category_slug),
      icon: readText(properties.icon),
    },
    location: {
      longitude,
      latitude,
      address_text: readText(properties.address_text),
      neighborhood: '',
      municipality: '',
    },
    contact: {},
    is_verified: false,
    media: [],
  };
}