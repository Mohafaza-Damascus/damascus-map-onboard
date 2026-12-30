/**
 * طبقة معالم وساحات الاستدلال الثابتة على خريطة دمشق (Cognitive Basemap Waypoints)
 *
 * المبادئ الكارتوغرافية المتبعة (وفق معايير Apple Maps و Mapbox):
 * 1. ظهور دائم كجزء من بنية الخريطة الأساسية (Basemap) دون حجب الشوارع.
 * 2. تدرج هرمي ذكي حسب مستوى التكبير (Zoom-Dependent LOD):
 *    - المستوى 1 (Tier 1 - زووم 14+): المعالم الكبرى ونقاط الاستدلال الرئيسية لكامل العاصمة.
 *    - المستوى 2 (Tier 2 - زووم 12.8+): الساحات الحيوية والصروح والمتاحف والمحاور الرئيسية.
 *    - المستوى 3 (Tier 3 - زووم 14.2+): الساحات والحدائق المحلية للأحياء والشوارع.
 * 3. شارات دقيقة غير مزعجة (Micro-Badges) مع خط قمرة/نوتو العربي مع هالة بيضاء تمنع التداخل (Halo Casing).
 * 4. نظام منع التصادم والتداخل التلقائي (Symbol Collision Avoidance).
 */
import type {
  Map as MapLibreMap,
  MapLayerMouseEvent,
  SymbolLayerSpecification,
} from 'maplibre-gl';
import { markEventHandled } from '@/lib/map/map-helpers';

type SymbolLayout = NonNullable<SymbolLayerSpecification['layout']>;

interface LandmarkTierConfig {
  id: string;
  tier: number;
  textSize: SymbolLayout['text-size'];
  anchors: SymbolLayout['text-variable-anchor'];
  maxWidth: number;
  squareColor: string;
  haloWidth: number;
  haloBlur: number;
}

export interface LandmarkSelectPayload {
  id: number;
  title: string;
  title_en?: string;
  type: 'square' | 'monument' | 'park';
  tier: number;
  coordinates: [number, number];
  category_slug?: string;
  description?: string;
}

const LANDMARKS_SOURCE_ID = 'damascus-permanent-landmarks';
const LANDMARKS_DATA_URL = '/data/damascus_permanent_landmarks.geojson';
const MAP_TEXT_FONT = 'Klokantech Noto Sans Regular';
const LANDMARKS_MIN_ZOOM = 14;

const DEFAULT_ANCHORS: SymbolLayout['text-variable-anchor'] = [
  'top',
  'bottom',
  'left',
  'right',
  'top-left',
  'top-right',
];

const LANDMARK_TIERS: LandmarkTierConfig[] = [
  {
    id: 'landmarks-tier1-label',
    tier: 1,
    textSize: [
      'interpolate',
      ['linear'],
      ['zoom'],
      11,
      11.0,
      13.5,
      12.5,
      16,
      14.0,
    ],
    anchors: DEFAULT_ANCHORS,
    maxWidth: 8.5,
    squareColor: '#1e293b',
    haloWidth: 2.2,
    haloBlur: 0.6,
  },
  {
    id: 'landmarks-tier2-label',
    tier: 2,
    textSize: [
      'interpolate',
      ['linear'],
      ['zoom'],
      13,
      10.5,
      15,
      12.0,
      17,
      13.5,
    ],
    anchors: DEFAULT_ANCHORS,
    maxWidth: 8.0,
    squareColor: '#1e293b',
    haloWidth: 2.0,
    haloBlur: 0.5,
  },
  {
    id: 'landmarks-tier3-label',
    tier: 3,
    textSize: ['interpolate', ['linear'], ['zoom'], 14.5, 10.0, 17, 12.0],
    anchors: ['top', 'bottom', 'left', 'right'],
    maxWidth: 8.0,
    squareColor: '#334155',
    haloWidth: 1.8,
    haloBlur: 0.5,
  },
];

function addLandmarkLayer(map: MapLibreMap, cfg: LandmarkTierConfig): void {
  map.addLayer({
    id: cfg.id,
    type: 'symbol',
    source: LANDMARKS_SOURCE_ID,
    filter: ['==', ['get', 'tier'], cfg.tier],
    minzoom: LANDMARKS_MIN_ZOOM,
    layout: {
      'text-field': ['get', 'title'],
      'text-font': [MAP_TEXT_FONT],
      'text-size': cfg.textSize,
      'text-variable-anchor': cfg.anchors,
      'text-radial-offset': 1.3,
      'text-justify': 'auto',
      'text-max-width': cfg.maxWidth,
      'text-allow-overlap': false,
      'text-ignore-placement': false,
      'symbol-sort-key': ['get', 'tier'],
    },
    paint: {
      'text-color': [
        'case',
        ['==', ['get', 'type'], 'square'],
        cfg.squareColor,
        ['==', ['get', 'type'], 'park'],
        '#047857',
        '#064239',
      ],
      'text-halo-color': '#ffffff',
      'text-halo-width': cfg.haloWidth,
      'text-halo-blur': cfg.haloBlur,
    },
  });
}

export function setupLandmarkLayers(
  map: MapLibreMap,
  getAssetUrl: (path: string) => string,
  onSelectLandmark: (item: LandmarkSelectPayload) => void,
  shouldIgnoreClick?: () => boolean,
): void {
  if (!map || map.getSource(LANDMARKS_SOURCE_ID)) return;

  // 1. إضافة مصدر بيانات المعالم الدائمة
  map.addSource(LANDMARKS_SOURCE_ID, {
    type: 'geojson',
    data: getAssetUrl(LANDMARKS_DATA_URL),
    promoteId: 'id',
  });

  const handleMouseEnter = () => {
    map.getCanvas().style.cursor = 'pointer';
  };

  const handleMouseLeave = () => {
    map.getCanvas().style.cursor = '';
  };

  const handleClick = (e: MapLayerMouseEvent) => {
    if (shouldIgnoreClick?.()) return;
    const feat = e.features?.[0];
    if (!feat) return;

    if (e.originalEvent) {
      markEventHandled(e.originalEvent);
    }

    const { geometry, properties } = feat;
    if (geometry.type !== 'Point' || !properties) return;

    const coordinates: [number, number] = [
      geometry.coordinates[0],
      geometry.coordinates[1],
    ];

    onSelectLandmark({
      id: Number(properties.id),
      title: properties.title || '',
      title_en: properties.title_en,
      type: properties.type as LandmarkSelectPayload['type'],
      tier: Number(properties.tier) || 1,
      coordinates,
      category_slug: properties.category_slug,
      description: properties.description,
    });
  };

  for (const cfg of LANDMARK_TIERS) {
    addLandmarkLayer(map, cfg);
    map.on('mouseenter', cfg.id, handleMouseEnter);
    map.on('mouseleave', cfg.id, handleMouseLeave);
    map.on('click', cfg.id, handleClick);
  }
}