import type { CategoryInfo } from '@/components/map/LayersPanel';

type PlatformCategorySeed = readonly [
  slug: string,
  name_ar: string,
  name_en: string,
  icon: string,
];

const PLATFORM_CATEGORY_SEEDS: readonly PlatformCategorySeed[] = [
  ['damascus-governorate', 'مباني محافظة دمشق', 'Damascus Governorate Buildings', 'landmark'],
  ['government', 'مباني حكومية', 'Government Buildings', 'landmark'],
  ['economy', 'اقتصاد', 'Economy', 'coins'],
  ['public-facilities', 'المرافق العامة', 'Public Facilities', 'trees'],
  ['communications', 'اتصالات', 'Communications', 'phone'],
  ['education', 'تربية وتعليم', 'Education', 'graduation-cap'],
  ['religious', 'دور العبادة', 'Places of Worship', 'moon'],
  ['healthcare', 'صحة', 'Healthcare', 'hospital'],
];

export const PLATFORM_CATEGORIES: CategoryInfo[] = PLATFORM_CATEGORY_SEEDS.map(
  ([slug, name_ar, name_en, icon], index) => ({
    id: -(index + 1),
    slug,
    name_ar,
    name_en,
    icon,
    sort_order: index + 1,
    places_count: 0,
    subcategories: [],
  }),
);

const PLATFORM_CATEGORY_SLUGS = new Set(
  PLATFORM_CATEGORIES.map((category) => category.slug),
);

function indexFirstBySlug(
  categories: CategoryInfo[],
): Map<string, CategoryInfo> {
  const bySlug = new Map<string, CategoryInfo>();
  for (const category of categories) {
    if (!bySlug.has(category.slug)) {
      bySlug.set(category.slug, category);
    }
  }
  return bySlug;
}

function compareCategories(a: CategoryInfo, b: CategoryInfo): number {
  return (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id;
}

export function mergePlatformCategories(
  categories: CategoryInfo[],
): CategoryInfo[] {
  const existingBySlug = indexFirstBySlug(categories);

  const main = PLATFORM_CATEGORIES.map((category) => {
    const existing = existingBySlug.get(category.slug);
    return existing
      ? { ...category, ...existing, name_ar: category.name_ar }
      : { ...category };
  });

  // Keep existing categories (including holy sites) accessible without reclassifying places.
  const extra = categories.filter(
    (category) => !PLATFORM_CATEGORY_SLUGS.has(category.slug),
  );

  return [...main, ...extra].sort(compareCategories);
}