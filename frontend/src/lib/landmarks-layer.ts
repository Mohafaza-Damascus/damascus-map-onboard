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

const LANDMARK_TIERS: LandmarkTierConfig[] = [
  {
    id: 'landmarks-tier1-label',
    tier: 1,
    textSize: ['interpolate', ['linear'], ['zoom'], 11, 11.0, 13.5, 12.5, 16, 14.0],
    anchors: ['top', 'bottom', 'left', 'right', 'top-left', 'top-right'],
    maxWidth: 8.5,
    squareColor: '#1e293b',
    haloWidth: 2.2,
    haloBlur: 0.6,
  },
  {
    id: 'landmarks-tier2-label',
    tier: 2,
    textSize: ['interpolate', ['linear'], ['zoom'], 13, 10.5, 15, 12.0, 17, 13.5],
    anchors: ['top', 'bottom', 'left', 'right', 'top-left', 'top-right'],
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
] ;

export function setupLandmarkLayers(
  map: MapLibreMap,
  getAssetUrl: (path: string) => string,
  onSelectLandmark: (item: LandmarkSelectPayload) => void
): void {
  if (!map || map.getSource('damascus-permanent-landmarks')) return;

  // 1. إضافة مصدر بيانات المعالم الدائمة
  map.addSource('damascus-permanent-landmarks', {
    type: 'geojson',
    data: getAssetUrl('/data/damascus_permanent_landmarks.geojson'),
    promoteId: 'id',
  });
LANDMARK_TIERS.forEach((cfg) => {
    map.addLayer({
      id: cfg.id,
      type: 'symbol',
      source: 'damascus-permanent-landmarks',
      filter: ['==', ['get', 'tier'], cfg.tier],
      minzoom: 14,
      layout: {
        'text-field': ['get', 'title'],
        'text-font': ['Klokantech Noto Sans Regular'],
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
          ['==', ['get', 'type'], 'square'], cfg.squareColor,
          ['==', ['get', 'type'], 'park'], '#047857',
          '#064239',
        ],
        'text-halo-color': '#ffffff',
        'text-halo-width': cfg.haloWidth,
        'text-halo-blur': cfg.haloBlur,
      },
    });
  });

  const landmarkLayerIds = LANDMARK_TIERS.map((cfg) => cfg.id);

  landmarkLayerIds.forEach((layerId) => {
    map.on('mouseenter', layerId, () => {
      map.getCanvas().style.cursor = 'pointer';
    });

    map.on('mouseleave', layerId, () => {
      map.getCanvas().style.cursor = '';
    });

   map.on('click', layerId, (e: MapLayerMouseEvent) => {
      if (!e.features || !e.features[0]) return;
      if (e.originalEvent) {
        (e.originalEvent as MouseEvent & { _handledByLayer?: boolean })._handledByLayer = true;
      }
      const feat = e.features[0];
      const props = feat.properties;
      const geom = feat.geometry;
      if (geom.type !== 'Point') return;
      const coords = [geom.coordinates[0], geom.coordinates[1]] as [number, number];

      if (props) {
        onSelectLandmark({
          id: Number(props.id),
          title: props.title || '',
          title_en: props.title_en,
          type: props.type as LandmarkSelectPayload['type'],
          tier: Number(props.tier) || 1,
          coordinates: coords,
          category_slug: props.category_slug,
          description: props.description,
        });
      }
    });
  });
}
