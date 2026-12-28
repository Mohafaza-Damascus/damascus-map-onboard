
// المصدر الأساسي لألوان الواجهة هو src/app/globals.css؛
// تُحفظ قيم hex هنا مباشرةً لأن MapLibre (WebGL) لا يقرأ متغيرات CSS.
export type ThemeKey = 'classic' | 'governorate';
export type MapColorMode = 'light' | 'dark';

export interface ThemeConfig {
  id: ThemeKey;
  label: string;
  badgeBg: string;
  badgeText: string;
  dotColor: string;
  colors: {
    motorway: string;
    motorwayCasing: string;
    primary: string;
    primaryCasing: string;
    secondary: string;
    secondaryCasing: string;
    minor: string;
    minorCasing: string;
    background: string;
    building: string;
    buildingOutline: string;
    text: string;
    halo: string;
  };
}

interface ThemeableMap {
  getLayer(id: string): unknown;
  getPaintProperty(layerId: string, name: string): unknown;
  setPaintProperty(layerId: string, name: string, value: unknown): void;
}

type PaintEntry = [layerId: string, prop: string, value: string];

interface NaturePalette {
  greenFill: string;
  greenOutline: string;
  waterFill: string;
  waterwayLine: string;
  highwayAreaFill: string;
  motorwayLinkLine: string;
  motorwayLinkCasing: string;
}

export const THEMES: Record<ThemeKey, ThemeConfig> = {
  // Basemap colors from map_style.js; identity accents from map.css.
  governorate: {
    id: 'governorate',
    label: 'هوية المحافظة',
    badgeBg: '#064239',
    badgeText: '#ecc988',
    dotColor: '#a8d5a2',
    colors: {
      motorway: '#aeb7ba',
      motorwayCasing: '#ffffff',
      primary: '#aeb7ba',
      primaryCasing: '#ffffff',
      secondary: '#aeb7ba',
      secondaryCasing: '#ffffff',
      minor: '#aeb7ba',
      minorCasing: '#ffffff',
      background: '#edf0e9',
      building: '#f5f5f2',
      buildingOutline: '#d5d8d4',
      text: '#193b35',
      halo: '#ffffff',
    },
  },
  // الهوية الحيادية
  classic: {
    id: 'classic',
    label: 'الهوية الحيادية',
    badgeBg: '#334155',
    badgeText: '#ffffff',
    dotColor: '#94a3b8',
    colors: {
      motorway: '#fc8',
      motorwayCasing: '#e9ac77',
      primary: '#fea',
      primaryCasing: '#e9ac77',
      secondary: '#fea',
      secondaryCasing: '#e9ac77',
      minor: '#ffffff',
      minorCasing: '#cfcdca',
      background: '#f8f4f0',
      building: '#ebd3be',
      buildingOutline: '#dcd1be',
      text: '#666666',
      halo: '#ffffff',
    },
  },
};

const DARK_MAP_COLORS: ThemeConfig['colors'] = {
  motorway: '#c6a878',
  motorwayCasing: '#454943',
  primary: '#aaa895',
  primaryCasing: '#3c423e',
  secondary: '#858e85',
  secondaryCasing: '#343b37',
  minor: '#626e67',
  minorCasing: '#2c3430',
  background: '#252b29',
  building: '#343b37',
  buildingOutline: '#46504a',
  text: '#d0d5cc',
  halo: '#252b29',
};

const GREEN_AREA_LAYERS = [
  'park',
  'landcover-grass',
  'landcover-grass-park',
  'landcover-wood',
];

const WATER_LAYERS = ['water', 'water-intermittent'];

const WATERWAY_LAYERS = [
  'waterway_tunnel',
  'waterway-other',
  'waterway-other-intermittent',
  'waterway-stream-canal',
  'waterway-stream-canal-intermittent',
  'waterway-river',
  'waterway-river-intermittent',
];

const MOTORWAY_LINK_LAYERS = ['tunnel-motorway-link', 'bridge-motorway-link'];

const BUILDING_LAYERS = ['building', 'building-top'];

const MOTORWAY_LAYERS = [
  'highway-motorway',
  'highway-trunk',
  'tunnel-motorway',
  'tunnel-trunk-primary',
  'bridge-motorway',
  'bridge-trunk-primary',
  'highway-motorway-link',
];

const MOTORWAY_CASING_LAYERS = [
  'highway-motorway-casing',
  'highway-trunk-casing',
  'tunnel-motorway-casing',
  'tunnel-trunk-primary-casing',
  'bridge-motorway-casing',
  'bridge-trunk-primary-casing',
  'highway-motorway-link-casing',
];

const PRIMARY_LAYERS = ['highway-primary'];
const PRIMARY_CASING_LAYERS = ['highway-primary-casing'];

const SECONDARY_LAYERS = [
  'highway-secondary-tertiary',
  'highway-link',
  'tunnel-secondary-tertiary',
  'tunnel-link',
  'bridge-secondary-tertiary',
  'bridge-link',
];

const SECONDARY_CASING_LAYERS = [
  'highway-secondary-tertiary-casing',
  'highway-link-casing',
  'tunnel-secondary-tertiary-casing',
  'tunnel-link-casing',
  'bridge-secondary-tertiary-casing',
  'bridge-link-casing',
];

const MINOR_LAYERS = [
  'highway-minor',
  'highway-path',
  'tunnel-minor',
  'tunnel-service-track',
  'tunnel-path',
  'bridge-minor',
  'bridge-path',
];

const MINOR_CASING_LAYERS = [
  'highway-minor-casing',
  'tunnel-minor-casing',
  'tunnel-service-track-casing',
  'bridge-minor-casing',
  'bridge-path-casing',
];

const LABEL_LAYERS = [
  'highway-name-major',
  'highway-name-minor',
  'highway-name-path',
];

function buildNaturePaint(palette: NaturePalette): PaintEntry[] {
  return [
    ...GREEN_AREA_LAYERS.flatMap((id): PaintEntry[] => [
      [id, 'fill-color', palette.greenFill],
      [id, 'fill-outline-color', palette.greenOutline],
    ]),
    ...WATER_LAYERS.map((id): PaintEntry => [
      id,
      'fill-color',
      palette.waterFill,
    ]),
    ...WATERWAY_LAYERS.map((id): PaintEntry => [
      id,
      'line-color',
      palette.waterwayLine,
    ]),
    ['highway-area', 'fill-color', palette.highwayAreaFill],
    ...MOTORWAY_LINK_LAYERS.flatMap((id): PaintEntry[] => [
      [id, 'line-color', palette.motorwayLinkLine],
      [`${id}-casing`, 'line-color', palette.motorwayLinkCasing],
    ]),
  ];
}

const GOVERNORATE_NATURE_PAINT = buildNaturePaint({
  greenFill: '#a8d5a2',
  greenOutline: '#78ae75',
  waterFill: '#9dcce8',
  waterwayLine: '#79b7db',
  highwayAreaFill: '#aeb7ba',
  motorwayLinkLine: '#aeb7ba',
  motorwayLinkCasing: '#ffffff',
});

const DARK_NATURE_PAINT = buildNaturePaint({
  greenFill: '#29483b',
  greenOutline: '#3b6652',
  waterFill: '#233f50',
  waterwayLine: '#41677d',
  highwayAreaFill: '#343d3b',
  motorwayLinkLine: '#c4aa79',
  motorwayLinkCasing: '#303936',
});

const originalNaturePaint = new WeakMap<ThemeableMap, Map<string, unknown>>();

function getOriginalPaintCache(map: ThemeableMap): Map<string, unknown> {
  let cache = originalNaturePaint.get(map);
  if (!cache) {
    cache = new Map();
    originalNaturePaint.set(map, cache);
  }
  return cache;
}

function safeSetPaint(
  map: ThemeableMap,
  layerId: string,
  prop: string,
  value: unknown,
) {
  try {
    if (map.getLayer(layerId)) {
      map.setPaintProperty(layerId, prop, value);
    }
  } catch {
    // طبقة اختيارية غير متوفرة
  }
}

function setLayersPaint(
  map: ThemeableMap,
  layers: string[],
  prop: string,
  value: unknown,
) {
  for (const id of layers) {
    safeSetPaint(map, id, prop, value);
  }
}

function syncNaturePaint(map: ThemeableMap, activeNaturePaint: PaintEntry[]) {
  const originalPaint = getOriginalPaintCache(map);

  // حفظ القيم الأصلية مرة واحدة ثم استعادتها قبل تطبيق لوحة الوضع الحالي
  for (const [id, prop] of GOVERNORATE_NATURE_PAINT) {
    if (!map.getLayer(id)) continue;

    const key = `${id}:${prop}`;
    if (!originalPaint.has(key)) {
      originalPaint.set(key, map.getPaintProperty(id, prop) ?? null);
    }

    safeSetPaint(map, id, prop, originalPaint.get(key));
  }

  for (const [id, prop, color] of activeNaturePaint) {
    safeSetPaint(map, id, prop, color);
  }
}

/**
 * دالة تطبيق النمط اللوني على الخريطة مباشرة وفورياً باستخدام WebGL paint properties
 */
export function applyThemeToMap(
  map: ThemeableMap | null | undefined,
  themeKey: ThemeKey,
  colorMode: MapColorMode = 'light',
) {
  if (!map || typeof map.getLayer !== 'function') return;

  const theme = THEMES[themeKey];
  if (!theme) return;

  const colors = colorMode === 'dark' ? DARK_MAP_COLORS : theme.colors;
  const activeNaturePaint =
    colorMode === 'dark'
      ? DARK_NATURE_PAINT
      : themeKey === 'governorate'
        ? GOVERNORATE_NATURE_PAINT
        : [];

  syncNaturePaint(map, activeNaturePaint);

  // 1. خلفية الخريطة
  safeSetPaint(map, 'background', 'background-color', colors.background);

  // 2. الكتل المعمارية والأبنية
  setLayersPaint(map, BUILDING_LAYERS, 'fill-color', colors.building);
  setLayersPaint(
    map,
    BUILDING_LAYERS,
    'fill-outline-color',
    colors.buildingOutline,
  );

  // 3. الأوتوسترادات والطرق السريعة (Motorways & Trunks)
  setLayersPaint(map, MOTORWAY_LAYERS, 'line-color', colors.motorway);
  setLayersPaint(
    map,
    MOTORWAY_CASING_LAYERS,
    'line-color',
    colors.motorwayCasing,
  );

  // 4. الشوارع الرئيسية (Primary)
  setLayersPaint(map, PRIMARY_LAYERS, 'line-color', colors.primary);
  setLayersPaint(
    map,
    PRIMARY_CASING_LAYERS,
    'line-color',
    colors.primaryCasing,
  );

  // 5. الشوارع الشريانية والفرعية (Secondary & Tertiary & Links)
  setLayersPaint(map, SECONDARY_LAYERS, 'line-color', colors.secondary);
  setLayersPaint(
    map,
    SECONDARY_CASING_LAYERS,
    'line-color',
    colors.secondaryCasing,
  );

  // 6. الأزقة وحارات دمشق القديمة (Minor, Service, Path)
  setLayersPaint(map, MINOR_LAYERS, 'line-color', colors.minor);
  setLayersPaint(map, MINOR_CASING_LAYERS, 'line-color', colors.minorCasing);

  // 7. أسماء الشوارع والساحات (Street Labels)
  for (const id of LABEL_LAYERS) {
    safeSetPaint(map, id, 'text-color', colors.text);
    safeSetPaint(map, id, 'text-halo-color', colors.halo);
    if (colorMode === 'dark' || themeKey !== 'governorate') {
      safeSetPaint(map, id, 'text-halo-width', 2.0);
    }
  }
}