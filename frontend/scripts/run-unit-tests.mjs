import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

const readSrc = (relPath) =>
  fs.readFileSync(path.join(frontendRoot, relPath), 'utf8');

const readSrcGroup = (relPaths) =>
  relPaths.map((relPath) => readSrc(relPath)).join('\n');

// 1. Test Static Font Assets & Typography Configuration
test('Font Assets: ITF Qomra Arabic files exist and are non-empty', () => {
  const fontFiles = [
    'itfQomraArabic-Regular.woff2',
    'itfQomraArabic-Regular.woff',
    'itfQomraArabic-Medium.woff2',
    'itfQomraArabic-Medium.woff',
    'itfQomraArabic-Bold.woff2',
    'itfQomraArabic-Bold.woff',
    'itfQomraArabic-Black.woff2',
    'itfQomraArabic-Black.woff',
  ];

  for (const file of fontFiles) {
    const fullPath = path.join(frontendRoot, 'public/fonts', file);
    assert.ok(fs.existsSync(fullPath), `Font file missing: ${file}`);
    const stats = fs.statSync(fullPath);
    assert.ok(
      stats.size > 20000,
      `Font file ${file} too small: ${stats.size} bytes`,
    );
  }
});

test('Typography & Tokens: layout.tsx loads Qomra via next/font/local and globals.css references tokens', () => {
  const css = readSrc('src/app/globals.css');
  const layout = readSrc('src/app/layout.tsx');

  assert.ok(
    layout.includes('itfQomraArabic'),
    'Missing Qomra font loading in layout.tsx',
  );
  assert.ok(css.includes('--stone: #edebe0'), 'Missing --stone: #edebe0 token');
  assert.ok(
    css.includes('var(--font-qomra)'),
    'Missing var(--font-qomra) in body font-family',
  );
});

// 2. Test Map Themes & Stone Theme (#edebe0) Specification
test('Visual Identity: governorate and classic theme definitions', async () => {
  const { THEMES, applyThemeToMap } = await import(
    '../src/lib/map/map-themes.ts'
  );

  const requiredKeys = ['governorate', 'classic'];
  for (const key of requiredKeys) {
    const theme = THEMES[key];
    assert.ok(theme, `Theme ${key} must exist`);
    assert.equal(theme.id, key);
    assert.ok(theme.colors.motorway, `Theme ${key} missing motorway color`);
    assert.ok(theme.colors.primary, `Theme ${key} missing primary color`);
    assert.ok(theme.colors.background, `Theme ${key} missing background color`);
    assert.ok(theme.colors.building, `Theme ${key} missing building color`);
    assert.ok(theme.colors.text, `Theme ${key} missing text color`);
  }

  const paintedLayers = {};
  const mockMap = {
    getLayer: () => true,
    getPaintProperty: () => null,
    setPaintProperty: (layerId, prop, value) => {
      paintedLayers[`${layerId}:${prop}`] = value;
    },
  };

  applyThemeToMap(mockMap, 'governorate', 'light');
  assert.equal(
    paintedLayers['background:background-color'],
    THEMES.governorate.colors.background,
  );
  assert.equal(
    paintedLayers['building:fill-color'],
    THEMES.governorate.colors.building,
  );

  applyThemeToMap(mockMap, 'governorate', 'dark');
  assert.equal(paintedLayers['background:background-color'], '#252b29');
});

// 3. Test API and Asset URL Configurations
test('Deployment Config: getApiBaseUrl and getAssetUrl work under different environments', async () => {
  const { getApiBaseUrl, getAssetUrl, getAssetPath, BASE_PATH } = await import(
    '../src/services/api-config.ts'
  );

  assert.equal(typeof getApiBaseUrl, 'function');
  assert.equal(typeof getAssetUrl, 'function');
  assert.equal(typeof getAssetPath, 'function');

  // Test asset URL formatting
  const tileUrl = getAssetUrl('/vector-tiles/11/1230/822.pbf');
  assert.ok(tileUrl.endsWith('/vector-tiles/11/1230/822.pbf'));

  const styleUrl = getAssetUrl('damascus-clean-style.json');
  assert.ok(styleUrl.endsWith('/damascus-clean-style.json'));

  // Test SSR safety of getAssetPath (always relative, identical on server and client)
  const logoPath = getAssetPath('/damascus_governorate_logo.png');
  assert.equal(logoPath, `${BASE_PATH}/damascus_governorate_logo.png`);

  // Simulate client window and verify MapLibre absolute requirements vs SSR safety
  global.window = { location: { origin: 'http://localhost:3000' } };

  // 1. getAssetPath must remain isomorphic and root-relative on client to prevent hydration mismatches
  const clientLogoPath = getAssetPath('/damascus_governorate_logo.png');
  assert.equal(clientLogoPath, `${BASE_PATH}/damascus_governorate_logo.png`);

  // 2. getAssetUrl on client must be absolute to satisfy MapLibre sprite and glyph specifications
  const clientSpriteUrl = getAssetUrl('/sprites/ofm');
  assert.equal(
    clientSpriteUrl,
    `http://localhost:3000${BASE_PATH}/sprites/ofm`,
  );
  assert.ok(
    clientSpriteUrl.startsWith('http://') ||
      clientSpriteUrl.startsWith('https://'),
    'MapLibre sprite URL must be absolute',
  );

  const clientGlyphsUrl = getAssetUrl('/fonts/{fontstack}/{range}.pbf');
  assert.equal(
    clientGlyphsUrl,
    `http://localhost:3000${BASE_PATH}/fonts/{fontstack}/{range}.pbf`,
  );

  delete global.window;
});

// 4. Test MapLibre Style Specification and Administrative GeoJSON Data Integrity
test('Map Data Integrity: damascus-clean-style.json and damascus_admin_areas.geojson', () => {
  const stylePath = path.join(frontendRoot, 'public/damascus-clean-style.json');
  assert.ok(fs.existsSync(stylePath), 'damascus-clean-style.json missing');
  const style = JSON.parse(fs.readFileSync(stylePath, 'utf8'));
  assert.equal(style.version, 8);
  assert.ok(style.sources.openmaptiles, 'openmaptiles source missing in style');
  assert.ok(Array.isArray(style.layers), 'style layers must be an array');
  assert.ok(style.layers.length > 10, 'style should have at least 10 layers');

  const adminGeoJsonPath = path.join(
    frontendRoot,
    'public/data/damascus_admin_areas.geojson',
  );
  assert.ok(
    fs.existsSync(adminGeoJsonPath),
    'damascus_admin_areas.geojson missing',
  );
  const adminGeoJson = JSON.parse(fs.readFileSync(adminGeoJsonPath, 'utf8'));
  assert.equal(adminGeoJson.type, 'FeatureCollection');
  assert.ok(Array.isArray(adminGeoJson.features));
  assert.equal(
    adminGeoJson.features.length,
    118,
    'Should contain exactly 118 administrative polygons',
  );
});

// 5. Test Theme & Dark Mode Selection Highlighting Contrast Integrity
test('Dark Mode & Selection Contrast: globals.css and components have high-contrast selection and hover rules', () => {
  const css = readSrc('src/app/globals.css');

  // Verify text selection CSS exists for light and dark modes
  assert.ok(css.includes('::selection'), 'globals.css must define ::selection');
  assert.ok(
    css.includes('.dark ::selection'),
    'globals.css must have .dark class selection support',
  );
  assert.ok(
    css.includes('[data-theme="dark"] ::selection'),
    'globals.css must have [data-theme="dark"] selection support',
  );

  // Verify dark mode hover styling across header, overlays, and search results
  const mapHeaderSrc = readSrc('src/components/map/MapHeader.tsx');
  assert.ok(
    mapHeaderSrc.includes('dark:hover:bg-zinc-800'),
    'MapHeader controls must have dark:hover:bg-zinc-800',
  );

  const overlaysSrc = readSrc('src/components/map/MapOverlays.tsx');
  assert.ok(
    overlaysSrc.includes('dark:hover:text-emerald-400'),
    'MapOverlays controls must have high-contrast dark hover text',
  );

  const searchBarSrc = readSrc('src/components/search/DamasceneSearchBar.tsx');
  assert.ok(
    searchBarSrc.includes('dark:group-hover:text-emerald-300'),
    'DamasceneSearchBar must have dark:group-hover:text-emerald-300',
  );
});

// 6. Test Arabic RTL Ergonomics & Floating Card Consistency: Master Controls on Right, Floating Cards on Left
test('Arabic RTL Ergonomics: LayersPanel on right, floating PlaceDetailDrawer on left', () => {
  const controlsSrc = readSrc('src/components/map/MapFloatingControls.tsx');
  assert.ok(
    controlsSrc.includes('right-3') && controlsSrc.includes('sm:right-4'),
    'Bottom controls container in MapFloatingControls must be on the right',
  );

  const mapUiSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/components/map/MapOverlays.tsx',
  ]);
  assert.ok(
    mapUiSrc.includes('<AdminAreaCard'),
    'MapViewer/MapOverlays must render AdminAreaCard',
  );
  assert.ok(
    mapUiSrc.includes('rounded-3xl'),
    'Floating dialogs/cards must have rounded-3xl styling',
  );

  const drawerSrc = readSrc('src/components/places/PlaceDetailDrawer.tsx');
  assert.ok(
    drawerSrc.includes('map-place-card'),
    'PlaceDetailDrawer must use map-place-card layout class',
  );
  assert.ok(
    drawerSrc.includes('rounded-3xl'),
    'PlaceDetailDrawer must have rounded-3xl floating corners',
  );
  assert.ok(
    drawerSrc.includes('backdrop-blur-md'),
    'PlaceDetailDrawer must have backdrop-blur-md frosted glass',
  );
});

// 7. Test Google Maps-Style Place Card: Unscrollable, Cover Image, Clean Address, Expandable Description, Bottom CTA
test('Google Maps Place Card: Compact unscrollable layout, cover photo, expandable info, and bottom CTA', () => {
  const drawerSrc = readSrc('src/components/places/PlaceDetailDrawer.tsx');
  const utilsSrc = readSrc('src/lib/places/place-detail-utils.ts');

  // Verify cover photo with Google Maps style placeholder
  assert.ok(
    utilsSrc.includes('DEFAULT_PLACEHOLDERS'),
    'place-detail-utils must define fallback cover photos',
  );
  assert.ok(
    drawerSrc.includes('displayImage'),
    'PlaceDetailDrawer must render cover photo',
  );
  assert.ok(
    utilsSrc.includes('damascus_government_cover.png'),
    'place-detail-utils must use Damascus Governorate sovereign cover for government POIs',
  );
  assert.ok(
    !utilsSrc.includes('photo-1541872703-74c5e44368f9'),
    'Foreign/Obama government placeholder image must be removed',
  );

  const govCoverPath = path.join(
    frontendRoot,
    'public/damascus_government_cover.png',
  );
  assert.ok(
    fs.existsSync(govCoverPath),
    'damascus_government_cover.png must exist',
  );
  assert.ok(
    fs.statSync(govCoverPath).size > 20000,
    'damascus_government_cover.png must be non-empty',
  );

  // Verify expandable "نبذة" button next to name
  assert.ok(
    drawerSrc.includes('showDescription'),
    'PlaceDetailDrawer must have expandable description state',
  );
  assert.ok(
    drawerSrc.includes('نبذة'),
    'PlaceDetailDrawer must feature a "نبذة" button next to title',
  );

  // Verify clean address formatting without title duplication
  assert.ok(
    utilsSrc.includes('formatCleanAddress') &&
      drawerSrc.includes('formatCleanAddress'),
    'PlaceDetailDrawer must clean and format address hierarchy',
  );
  assert.ok(
    drawerSrc.includes('specificStreet'),
    'PlaceDetailDrawer must display formatted address',
  );

  // Verify opening hours and CTA navigation at bottom
  assert.ok(
    drawerSrc.includes('formattedHours'),
    'PlaceDetailDrawer must display formatted opening hours',
  );
  assert.ok(
    drawerSrc.includes('الوصول إلى المكان'),
    'PlaceDetailDrawer must render navigation CTA button',
  );

  // Verify strict React Rules of Hooks compliance: all hooks must be declared before any early return
  const returnIdx = drawerSrc.indexOf('if (!place) return null;');
  const lastHookIdx = Math.max(
    drawerSrc.lastIndexOf('useState('),
    drawerSrc.lastIndexOf('useEffect('),
    drawerSrc.lastIndexOf('useSyncExternalStore('),
  );
  assert.ok(
    returnIdx > lastHookIdx,
    'All React hooks in PlaceDetailDrawer must be called before if (!place) return null',
  );
});

// 8. Test POI Focus & Isolation: Zoom to POI and hide all others
test('POI Focus & Isolation: MapViewer zooms to chosen POI and hides all other markers', () => {
  const mapHelpersSrc = readSrc('src/lib/map/map-helpers.ts');
  const poiFocusSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/hooks/usePoiLayer.ts',
    'src/hooks/useSelectedPlace.ts',
  ]);

  assert.ok(
    mapHelpersSrc.includes('export function setPoiFilter('),
    'map-helpers.ts must export setPoiFilter',
  );
  assert.ok(
    mapHelpersSrc.includes('"places-poi-pins"') &&
      mapHelpersSrc.includes('"places-poi-labels"'),
    'setPoiFilter must target POI pins and labels layers',
  );

  // Verify filter reset logic when place is closed
  assert.ok(
    poiFocusSrc.includes('setPoiFilter(map, null)'),
    'Must reset POI filters when closed',
  );

  // Verify smooth flyTo zoom
  assert.ok(
   poiFocusSrc.includes('PLACE_FOCUS_ZOOM = 17.5') &&
     poiFocusSrc.includes('zoom: PLACE_FOCUS_ZOOM'),
    'Must zoom to 17.5 when focusing on selected POI',
  );
});

test('POI Pin Icons: MapLibre uses Phosphor subcategory icons inside pin markers', () => {
  const poiSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/hooks/usePoiLayer.ts',
  ]);
  const markerPath = path.join(
    frontendRoot,
   'src/lib/places/poi-marker-icons.ts',
 );
  assert.ok(
    fs.existsSync(markerPath),
    'src/lib/places/poi-marker-icons.ts must exist',
  );
  const markerSrc = fs.readFileSync(markerPath, 'utf8');
  assert.ok(poiSrc.includes('type: "symbol"'), 'POIs must render as map symbols');
  assert.ok(
    poiSrc.includes('"icon-image": ["get", "poi_pin"]'),
    'POIs must use their subcategory pin image',
  );
  assert.ok(
    poiSrc.includes('feature.properties?.sub_category_icon'),
    'POI data must use the subcategory icon',
  );
  assert.ok(
    markerSrc.includes('default: { fill: "#c8a76a", icon: "#064239" }') &&
      markerSrc.includes('hovered: { fill: "#064239", icon: "#c8a76a" }') &&
      markerSrc.includes(
        'const colors = hovered ? PIN_COLORS.hovered : PIN_COLORS.default;',
     ) &&
     markerSrc.includes('fill="${colors.fill}"'),
    'POI pin must have a gold fill and invert on hover',
  );
  assert.ok(
    markerSrc.includes('@phosphor-icons/react/ssr'),
    'POI icons must use Phosphor',
  );
  assert.ok(
   markerSrc.includes('fill="${colors.icon}"'),
    'Phosphor glyph must be green and invert on hover',
  );
});

// 9. Test Single POI Category Selection Enforcement & Radio Semantics
test('POI Single Category Selection: MapViewer and LayersPanel enforce single-select behavior', () => {
  const categoryStateSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/hooks/useSelectedPlace.ts',
  ]);

  // Verify single-select state update logic
  assert.ok(
    categoryStateSrc.includes(
      'selectedCategoriesRef.current = slug ? [slug] : []',
    ),
    'MapViewer handleSelectCommandCategory must enforce single-select category state',
  );
  assert.ok(
    categoryStateSrc.includes('setSelectedCategories([pData.category.slug])'),
    'Search selection must set single category array',
  );

  const layersPanelSrc = readSrc('src/components/map/LayersPanel.tsx');

  // Verify radio button indicator (rounded-full with inner dot) instead of checkbox
  assert.ok(
    layersPanelSrc.includes('rounded-full flex items-center justify-center'),
    'LayersPanel must use rounded-full radio circle indicator',
  );
  assert.ok(
    layersPanelSrc.includes('w-2 h-2 rounded-full bg-[#064239]'),
    'LayersPanel must display inner dot for selected radio item',
  );

  // Verify single-select header labels
  assert.ok(
    layersPanelSrc.includes('اختر تصنيفاً واحداً'),
    'LayersPanel must indicate single selection prompt',
  );
  assert.ok(
    layersPanelSrc.includes('إلغاء التحديد'),
    'LayersPanel must provide clear deselect option',
  );
});

// 11. Test Smart City Interactive Hierarchy: Admin Areas, Neighborhood Drill-Down, and Breadcrumbs
test('Smart City Admin Hierarchy: Interactive polygons, child neighborhoods isolation, and breadcrumbs', async () => {
  const { getFeatureBounds, getChildNeighborhoods, getMunicipalityById } =
    await import('../src/lib/geo-utils.ts');

  const adminGeoJsonPath = path.join(
    frontendRoot,
    'public/data/damascus_admin_areas.geojson',
  );
  const adminGeoJson = JSON.parse(fs.readFileSync(adminGeoJsonPath, 'utf8'));

  // Verify bounding box calculation
  const sampleMun = adminGeoJson.features.find(
    (f) => f.properties.level === 9,
  );
  const bounds = getFeatureBounds(sampleMun);
  assert.ok(
    Array.isArray(bounds) && bounds.length === 2,
    'getFeatureBounds must return 2 corner points',
  );
  assert.ok(bounds[0][0] < bounds[1][0], 'minLng must be less than maxLng');
  assert.ok(bounds[0][1] < bounds[1][1], 'minLat must be less than maxLat');

  // Verify parent-child neighborhood filtering (المهاجرين has 7 neighborhoods)
  const muhajireenId = 357;
  const muhajireenMun = getMunicipalityById(adminGeoJson.features, muhajireenId);
  assert.equal(muhajireenMun.properties.name_ar, 'المهاجرين');
  const childNeighborhoods = getChildNeighborhoods(
    adminGeoJson.features,
    muhajireenId,
  );
  assert.equal(
    childNeighborhoods.length,
    7,
    'المهاجرين must contain exactly 7 neighborhoods',
  );

  // Verify hierarchy layers and interaction logic across refactored map modules
  const adminSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/components/map/MapOverlays.tsx',
    'src/hooks/useAdminSelection.ts',
    'src/lib/map/admin-layers.ts',
    'src/lib/map/map-helpers.ts',
  ]);

  assert.ok(
    adminSrc.includes('admin-municipalities-fill'),
    'Must define admin-municipalities-fill layer',
  );
  assert.ok(
    adminSrc.includes('admin-neighborhoods-fill'),
    'Must define admin-neighborhoods-fill layer',
  );
  assert.ok(
    adminSrc.includes('admin-neighborhoods-label'),
    'Must define admin-neighborhoods-label layer',
  );
  assert.ok(
    adminSrc.includes('admin-neighborhoods-hit'),
    'Must define admin-neighborhoods-hit layer for empty area clicks',
  );
  assert.ok(
    adminSrc.includes('admin-municipalities-shadow'),
    'Must define admin-municipalities-shadow layer for depth',
  );
  assert.ok(
    adminSrc.includes('handleSelectMunicipality'),
    'Must implement handleSelectMunicipality',
  );
  assert.ok(
    adminSrc.includes('handleSelectNeighborhood'),
    'Must implement handleSelectNeighborhood',
  );
  assert.ok(
    adminSrc.includes('handleToggleAdminAreas'),
    'Must implement handleToggleAdminAreas',
  );
  assert.ok(
    adminSrc.includes('DAMASCUS_BOUNDS'),
    'Must define full DAMASCUS_BOUNDS',
  );
  assert.ok(
    adminSrc.includes('hoveredAdminArea'),
    'Must support polygon hover feedback',
  );

  // Verify sovereign Damascene high contrast styling, depth, and clean arrival without lingering polygons
  assert.ok(
    adminSrc.includes('#064239'),
    'Damascus overview must use Sovereign Emerald base fill',
  );
  assert.ok(
    adminSrc.includes('#c8a76a'),
    'Hover must use radiant Damascene gold highlight',
  );
  assert.ok(
    adminSrc.includes('#dfb76c'),
    'Hover outline must use illuminated gold border',
  );
  assert.ok(
    adminSrc.includes('translate(-50%, -100%)'),
    'Hover badge must position precisely above cursor',
  );
  assert.ok(
    adminSrc.includes('const visibility = visible ? "visible" : "none"'),
    'Must toggle layer visibility cleanly',
  );

  // Verify robust admin exit, safe layer querying, and zoom-tiered visibility
  assert.ok(
    adminSrc.includes('handleCloseAdminAreaCard'),
    'Must implement handleCloseAdminAreaCard',
  );
  assert.ok(
    adminSrc.includes('onClose={handleCloseAdminAreaCard}'),
    'AdminAreaCard must receive handleCloseAdminAreaCard',
  );
  assert.ok(
    adminSrc.includes('Boolean(map.getLayer(id))'),
    'POI layer query must guard against non-existent layers',
  );
  assert.ok(
    adminSrc.includes('const [showAdminAreas, setShowAdminAreas] = useState(true)'),
    'Administrative areas default state must be explicit',
  );
  assert.ok(
    adminSrc.includes('const showBoundaries = showAdminAreas && !showPlaces'),
    'Admin boundaries must hide when places/categories are active',
  );
  assert.ok(
    adminSrc.includes(
      'setLayersVisibility(map, NEIGHBORHOOD_LAYERS, showNeighborhoods)',
    ),
    'Neighborhood layers must sync visibility with zoom',
  );
  assert.ok(
    adminSrc.includes('showNeighborhoods && Boolean(selectedNeighborhood)'),
    'Neighborhood fill must render only for selected neighborhood',
  );
  assert.ok(
    adminSrc.includes('["boolean", ["feature-state", "selected"], false]'),
    'Neighborhood fill must support selected feature state',
  );
  assert.ok(
    adminSrc.includes('0.15'),
    'Neighborhood fill opacity for selected state must be 0.15',
  );
  assert.ok(
    adminSrc.includes('minzoom: 13'),
    'Neighborhood layers must have minzoom to prevent clutter when zoomed out',
  );

  // Verify LayersPanel displays smart hierarchy status
  const layersPanelSrc = readSrc('src/components/map/LayersPanel.tsx');
  assert.ok(
    layersPanelSrc.includes('selectedMunicipalityName'),
    'LayersPanel must support selectedMunicipalityName',
  );
});

test('Public Transit Redesign: Zero-Clutter Route Display, Terminals & Stops', () => {
  // 1. Verify TransitDrawer component exists and has required features
  const transitDrawerPath = path.join(
    frontendRoot,
    'src/components/transit/TransitDrawer.tsx',
  );
  assert.ok(fs.existsSync(transitDrawerPath), 'TransitDrawer.tsx must exist');
  const drawerSrc = fs.readFileSync(transitDrawerPath, 'utf8');
  assert.ok(
    drawerSrc.includes('TransitLine'),
    'TransitDrawer must export TransitLine interface',
  );
  assert.ok(
    drawerSrc.includes('TransitStop'),
    'TransitDrawer must export TransitStop interface',
  );
  assert.ok(
    drawerSrc.includes('onSelectLine'),
    'TransitDrawer must support onSelectLine',
  );
  assert.ok(
    drawerSrc.includes('onSelectStop'),
    'TransitDrawer must support onSelectStop',
  );
  assert.ok(
    drawerSrc.includes('searchQuery'),
    'TransitDrawer must support search filtering',
  );
  assert.ok(
    drawerSrc.includes('selectedCorridor'),
    'TransitDrawer must support corridor filtering',
  );
  assert.ok(
    drawerSrc.includes('counterpartLine'),
    'TransitDrawer must support direction switching',
  );

  // 2. Verify dedicated floating pill and zero clutter route rendering across transit modules
  const transitSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/components/map/MapFloatingControls.tsx',
    'src/hooks/useTransitLayer.ts',
  ]);
  assert.ok(
    transitSrc.includes('isTransitDrawerOpen'),
    'Must manage isTransitDrawerOpen state',
  );
  assert.ok(
    transitSrc.includes('selectedTransitLine'),
    'Must manage selectedTransitLine state',
  );
  assert.ok(
    transitSrc.includes('renderSelectedTransitRoute'),
    'Must implement renderSelectedTransitRoute',
  );
  assert.ok(
    transitSrc.includes('selected-transit-line'),
    'Must define selected-transit-line layer',
  );
  assert.ok(
    transitSrc.includes('selected-transit-casing'),
    'Must define selected-transit-casing layer',
  );
  assert.ok(
    transitSrc.includes('start_terminal'),
    'Must render start terminal marker',
  );
  assert.ok(
    transitSrc.includes('destination_terminal'),
    'Must render destination terminal marker',
  );
  assert.ok(
    transitSrc.includes('المواصلات العامة'),
    'Must have dedicated floating Transit button',
  );
});

test('Damascus Governorate Official Logo: Asset existence & MapHeader top-right emblem integration', () => {
  const logoPath = path.join(
    frontendRoot,
    'public/damascus_governorate_logo.png',
  );
  assert.ok(
    fs.existsSync(logoPath),
    'damascus_governorate_logo.png must exist in frontend/public',
  );
  const stats = fs.statSync(logoPath);
  assert.ok(stats.size > 20000, `Logo file too small: ${stats.size} bytes`);

  const headerSrc = readSrc('src/components/map/MapHeader.tsx');
  assert.ok(
    headerSrc.includes('damascus_governorate_logo.png'),
    'MapHeader must reference damascus_governorate_logo.png',
  );
  assert.ok(
    headerSrc.includes('شعار محافظة دمشق'),
    'MapHeader must include accessible alt text for Damascus logo',
  );
  // Brand green #064239 is applied across MapHeader controls (e.g., active 2D button)
  assert.ok(
    headerSrc.includes('#064239'),
    'MapHeader must use primary Syrian visual identity green #064239',
  );
});

test('Permanent Damascus Waypoints & Landmarks: Data Integrity & 3-Tier Cartographic Layer', () => {
  // 1. Check GeoJSON file existence and structure
  const geojsonPath = path.join(
    frontendRoot,
    'public/data/damascus_permanent_landmarks.geojson',
  );
  assert.ok(
    fs.existsSync(geojsonPath),
    'damascus_permanent_landmarks.geojson must exist',
  );
  const data = JSON.parse(fs.readFileSync(geojsonPath, 'utf8'));
  assert.equal(data.type, 'FeatureCollection');
  assert.ok(
    data.features.length >= 40,
    `Expected >= 40 landmarks, got ${data.features.length}`,
  );

  // 2. Validate landmark tiers and types
  const tier1 = data.features.filter((f) => f.properties.tier === 1);
  const tier2 = data.features.filter((f) => f.properties.tier === 2);
  const tier3 = data.features.filter((f) => f.properties.tier === 3);
  assert.ok(
    tier1.length >= 8,
    'Tier 1 must have at least 8 macro-landmarks',
  );
  assert.ok(
    tier2.length >= 20,
    'Tier 2 must have at least 20 corridor hubs',
  );
  assert.ok(
    tier3.length >= 5,
    'Tier 3 must have at least 5 neighborhood landmarks',
  );

  // Verify coordinates are within Damascus bounding box
  for (const f of data.features) {
    const [lon, lat] = f.geometry.coordinates;
    assert.ok(
      lon >= 36.15 && lon <= 36.45,
      `Longitude out of Damascus range: ${lon} for ${f.properties.title}`,
    );
    assert.ok(
      lat >= 33.4 && lat <= 33.6,
      `Latitude out of Damascus range: ${lat} for ${f.properties.title}`,
    );
    assert.ok(
      ['square', 'monument', 'park'].includes(f.properties.type),
      `Invalid type: ${f.properties.type}`,
    );
  }

  // 3. Verify landmarks-layer.ts library and MapViewer integration
  const layerLibPath = path.join(
    frontendRoot,
    'src/lib/map/landmarks-layer.ts',
  );
  assert.ok(fs.existsSync(layerLibPath), 'landmarks-layer.ts must exist');
  const libSrc = fs.readFileSync(layerLibPath, 'utf8');
  assert.ok(
    libSrc.includes('setupLandmarkLayers'),
    'setupLandmarkLayers must be exported',
  );
  assert.ok(
    libSrc.includes('landmarks-tier1-label'),
    'Tier 1 label layer must be defined',
  );
  assert.ok(
    libSrc.includes('text-halo-color'),
    'Text halo casing must be present for legibility',
  );

  const mapViewerSrc = readSrc('src/components/map/MapViewer.tsx');
  assert.ok(
    mapViewerSrc.includes('setupLandmarkLayers'),
    'MapViewer must call setupLandmarkLayers',
  );
  assert.ok(
    mapViewerSrc.includes('handleSelectLandmark'),
    'MapViewer must implement handleSelectLandmark',
  );

  // 4. Verify complete absence of old regime wording in landmarks dataset
  const rawGeoJson = fs.readFileSync(geojsonPath, 'utf8');
  for (const forbidden of ['تشرين', '٨ أذار', '8 آذار']) {
    assert.ok(
      !rawGeoJson.includes(forbidden),
      `Found forbidden regime wording '${forbidden}' in landmarks GeoJSON`,
    );
  }
});

// 15. Test Category Command Bar & Sovereign Search Stack
test('Category Command Bar & Sovereign Search Stack: Dock above search bar, zero layout shift, subcategory drilldown, and default minimized layers panel', () => {
  const commandBarPath = path.join(
    frontendRoot,
    'src/components/places/CategoryCommandBar.tsx',
  );
  assert.ok(
    fs.existsSync(commandBarPath),
    'CategoryCommandBar.tsx component must exist',
  );
  const barSrc = fs.readFileSync(commandBarPath, 'utf8');
  const categoryIconsSrc = readSrc('src/lib/places/category-icons.ts');

  // Verify fixed height container preventing cumulative layout shift (CLS = 0)
  assert.ok(
    barSrc.includes('h-10 sm:h-11'),
    'CategoryCommandBar must have fixed h-10 sm:h-11 container',
  );
  assert.ok(
    barSrc.includes('overflow-x-auto'),
    'CategoryCommandBar must support smooth horizontal scrolling',
  );
  assert.ok(
    barSrc.includes('whitespace-nowrap'),
    'CategoryCommandBar must prevent text truncation',
  );
  assert.ok(
    !barSrc.includes('places_count'),
    'CategoryCommandBar must not show number of POIs',
  );

  // Verify concise macro categories including religious (centralized in category-icons.ts)
  for (const slug of [
    'healthcare',
    'education',
    'government',
    'religious',
    'tourism',
    'transportation',
  ]) {
    assert.ok(
      categoryIconsSrc.includes(slug),
      `category-icons.ts must include ${slug}`,
    );
  }

  // Verify subcategory drill-down and back button
  assert.ok(
    barSrc.includes('كافة الفئات'),
    'CategoryCommandBar must feature back button to return to all categories',
  );
  assert.ok(
    barSrc.includes('visibleSubcategories.map'),
    'CategoryCommandBar must render subcategory chips when category is active',
  );

  // Verify MapHeader integration: CategoryCommandBar is placed before DamasceneSearchBar
  const headerSrc = readSrc('src/components/map/MapHeader.tsx');
  const commandBarIdx = headerSrc.indexOf('<CategoryCommandBar');
  const searchBarIdx = headerSrc.indexOf('<DamasceneSearchBar');
  assert.ok(
    commandBarIdx !== -1,
    'MapHeader must render CategoryCommandBar',
  );
  assert.ok(
    searchBarIdx !== -1,
    'MapHeader must render DamasceneSearchBar',
  );
  assert.ok(
    commandBarIdx < searchBarIdx,
    'CategoryCommandBar must be placed BEFORE DamasceneSearchBar',
  );

  // Verify LayersPanel is minimized by default
  const layersSrc = readSrc('src/components/map/LayersPanel.tsx');
  assert.ok(
    layersSrc.includes('useState(false)'),
    'LayersPanel must default isExpanded to false (minimized)',
  );
});

// 16. Test Mobile Responsiveness, Safe Areas & Touch Architecture
test('Mobile Ergonomics: Dynamic Island safe areas, unified search row, touch isolation & zero bottom collisions', () => {
  const css = readSrc('src/app/globals.css');

  // Verify safe area insets for notches & Dynamic Island
  assert.ok(css.includes('pt-safe'), 'globals.css must define pt-safe');
  assert.ok(css.includes('pb-safe'), 'globals.css must define pb-safe');
  assert.ok(
    css.includes('max(2.75rem, env(safe-area-inset-top'),
    'pt-safe must reserve >= 2.75rem on mobile for Dynamic Island',
  );

  // Verify CategoryCommandBar touch ergonomics
  const barSrc = readSrc('src/components/places/CategoryCommandBar.tsx');
  assert.ok(
    barSrc.includes('touch-pan-x'),
    'CategoryCommandBar must have touch-pan-x to avoid dragging map canvas',
  );
  assert.ok(
    barSrc.includes('overscroll-x-contain'),
    'CategoryCommandBar must isolate horizontal overscroll',
  );
  assert.ok(
    barSrc.includes('min-w-max mx-auto'),
    'CategoryCommandBar must center with min-w-max mx-auto while preserving RTL scroll',
  );

  // Verify CategoryCommandBar pinned primary actions (كافة الفئات and الكل do not scroll away)
  assert.ok(
    barSrc.includes('shrink-0 z-10'),
    'CategoryCommandBar must pin primary actions so they do not scroll away',
  );
  assert.ok(
    barSrc.includes('w-max mx-auto'),
    'CategoryCommandBar Level 2 must center with w-max mx-auto to prevent lateral pivot',
  );

  // Verify map layout, header classes & bottom stack
  const mapViewerSrc = readSrc('src/components/map/MapViewer.tsx');
  const headerSrc = readSrc('src/components/map/MapHeader.tsx');
  const controlsSrc = readSrc('src/components/map/MapFloatingControls.tsx');

  assert.ok(
    mapViewerSrc.includes('attributionControl: false'),
    'MapViewer must disable default attributionControl to prevent bottom-right button overlap',
  );
  assert.ok(
    headerSrc.includes('map-topbar'),
    'MapHeader must use unified map-topbar header layout',
  );
  assert.ok(
    headerSrc.includes('map-header-logo'),
    'MapHeader must render Damascus emblem with map-header-logo class',
  );
  assert.ok(
    headerSrc.includes('map-header-theme'),
    'MapHeader must render theme/view controls with map-header-theme class',
  );
  assert.ok(
    headerSrc.includes('map-header-search'),
    'MapHeader must render search bar with map-header-search class',
  );
  assert.ok(
    controlsSrc.includes('items-start'),
    'MapFloatingControls bottom stack must use items-start for RTL alignment',
  );
});

// 17. Test Multi-Tiered Urban Search (Municipalities, Neighborhoods & Streets)
test('Multi-Tiered Urban Search: Segmented tabs, street geometry dataset, badges & zero result soup', () => {
  // 1. Verify damascus_streets.geojson data integrity
  const streetsPath = path.join(
    frontendRoot,
    'public/data/damascus_streets.geojson',
  );
  assert.ok(
    fs.existsSync(streetsPath),
    'damascus_streets.geojson must exist in public/data',
  );
  const streetsData = JSON.parse(fs.readFileSync(streetsPath, 'utf8'));
  assert.strictEqual(
    streetsData.type,
    'FeatureCollection',
    'Must be a valid GeoJSON FeatureCollection',
  );
  assert.ok(
    streetsData.features.length >= 500,
    `Must contain >= 500 streets (found ${streetsData.features.length})`,
  );

  const sampleStreet = streetsData.features[0];
  assert.ok(sampleStreet.properties.name_ar, 'Street feature must have name_ar');
  assert.ok(
    sampleStreet.properties.bbox,
    'Street feature must have bbox for map bounds',
  );
  assert.ok(sampleStreet.geometry, 'Street feature must have geometry');

  // 2. Verify DamasceneSearchBar architecture
  const searchBarSrc = readSrc('src/components/search/DamasceneSearchBar.tsx');
  assert.ok(
    searchBarSrc.includes('FilterTabKey'),
    'DamasceneSearchBar must define filter tabs',
  );
  assert.ok(
    searchBarSrc.includes('البلديات والأحياء'),
    'DamasceneSearchBar must have admin tab',
  );
  assert.ok(
    searchBarSrc.includes('الشوارع'),
    'DamasceneSearchBar must have streets tab',
  );
  assert.ok(
    searchBarSrc.includes('renderHighlightedText'),
    'DamasceneSearchBar must have substring query highlighter',
  );
  assert.ok(
    searchBarSrc.includes('ArrowDown'),
    'DamasceneSearchBar must support keyboard navigation',
  );

  // 3. Verify street vector highlighting across MapViewer and useSelectedStreet
  const streetSrc = readSrcGroup([
    'src/components/map/MapViewer.tsx',
    'src/hooks/useSelectedStreet.ts',
  ]);
  assert.ok(
    streetSrc.includes('selected-street-source'),
    'Must define selected-street-source',
  );
  assert.ok(
    streetSrc.includes('selected-street-casing'),
    'Must define glowing casing for street vector',
  );
  assert.ok(
    streetSrc.includes('selected-street-line'),
    'Must define accent line for street vector',
  );
  assert.ok(
    streetSrc.includes('selectedStreet'),
    'Must maintain selectedStreet state',
  );
});