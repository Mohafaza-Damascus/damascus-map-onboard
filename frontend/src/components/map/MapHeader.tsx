"use client";

import { ArrowLeft, Box, Palette } from "lucide-react";
import DamasceneSearchBar, {
  type SearchResultItem,
} from "@/components/search/DamasceneSearchBar";
import CategoryCommandBar from "@/components/places/CategoryCommandBar";
import type { CategoryInfo } from "@/components/map/LayersPanel";
import type { PlaceSector } from "@/services/places-api";
import { THEMES, type ThemeKey } from "@/lib/map/map-themes";
import { getAssetPath } from "@/services/api-config";

const PORTAL_URL = "https://dec.damascus.gov.sy/portal";
const LOGO_PATH = "/damascus_governorate_logo.png";
const VIEW_MODE_BUTTON_BASE_CLASS =
  "rounded-xl px-2.5 py-1.5 text-[11px] font-black transition-all cursor-pointer active:scale-95";

interface MapHeaderProps {
  categories: CategoryInfo[];
  selectedCategorySlug: string | null;
  selectedSubcategorySlug: string | null;
  selectedSectorSlug: string | null;
  sectors: PlaceSector[];
  activeTheme: ThemeKey;
  mapViewMode: "2d" | "3d";
  onSelectCategory: (slug: string | null) => void;
  onSelectSubcategory: (slug: string | null) => void;
  onSelectSector: (slug: string | null) => void;
  onResetView: () => void;
  onSelectSearchResult: (item: SearchResultItem) => void;
  onToggleTheme: () => void;
  onSelect2D: () => void;
  onOpen3DNotice: () => void;
}

export default function MapHeader({
  categories,
  selectedCategorySlug,
  selectedSubcategorySlug,
  selectedSectorSlug,
  sectors,
  activeTheme,
  mapViewMode,
  onSelectCategory,
  onSelectSubcategory,
  onSelectSector,
  onResetView,
  onSelectSearchResult,
  onToggleTheme,
  onSelect2D,
  onOpen3DNotice,
}: MapHeaderProps) {
  const currentTheme = THEMES[activeTheme];
  const isGovernorateTheme = activeTheme === "governorate";
  const is2D = mapViewMode === "2d";
  const is3D = mapViewMode === "3d";

  const activeCategoryName = selectedCategorySlug
    ? categories.find((c) => c.slug === selectedCategorySlug)?.name_ar ||
      "الفئة المحددة"
    : null;
  const searchPlaceholder = activeCategoryName
    ? `ابحث داخل ${activeCategoryName}...`
    : "ابحث في دمشق";

  return (
    <>
      <header className="map-topbar" dir="rtl">
        <div className="map-glass-header">
          <div className="map-header-categories">
            <CategoryCommandBar
              categories={categories}
              selectedCategorySlug={selectedCategorySlug}
              selectedSubcategorySlug={selectedSubcategorySlug}
              selectedSectorSlug={selectedSectorSlug}
              sectors={sectors}
              onSelectCategory={onSelectCategory}
              onSelectSubcategory={onSelectSubcategory}
              onSelectSector={onSelectSector}
            />
          </div>

          <button
            type="button"
            onClick={onResetView}
            className="map-header-logo group"
            title="محافظة دمشق - إعادة التمركز إلى وسط العاصمة"
            aria-label="شعار محافظة دمشق - إعادة التمركز إلى وسط العاصمة"
          >
            <img
              src={getAssetPath(LOGO_PATH)}
              alt="شعار محافظة دمشق"
              className="h-16 sm:h-24 w-auto max-w-full object-contain transition-transform duration-200 group-hover:scale-105"
            />
          </button>
        </div>

        <div className="map-header-search min-w-0">
          <DamasceneSearchBar
            onSelectResult={onSelectSearchResult}
            activeCategorySlug={selectedCategorySlug}
            placeholder={searchPlaceholder}
          />
        </div>
      </header>

      <a
        href={PORTAL_URL}
        aria-label="الرئيسية"
        title="بوابة محافظة دمشق"
        className="map-header-back"
      >
        <ArrowLeft className="w-5 h-5" />
        <span>الرئيسية</span>
      </a>

      <div
        className="map-header-theme z-40 flex items-center gap-1 rounded-2xl border border-[#064239]/10 bg-[#fdfbf7]/90 p-1 shadow-lg dark:border-white/10 dark:bg-zinc-900/90"
        dir="rtl"
        role="group"
        aria-label="عرض الخريطة وهويتها"
      >
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="تفعيل هوية المحافظة"
          aria-pressed={isGovernorateTheme}
          title={`تبديل الهوية — الحالية: ${currentTheme.label}`}
          className="flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold text-[#064239] hover:bg-[#f3eddf] cursor-pointer"
        >
          <Palette
            className="h-4 w-4"
            style={{ color: currentTheme.dotColor }}
          />
          <span className="hidden sm:inline">{currentTheme.label}</span>
        </button>

        <Box className="mx-1 h-4 w-4 text-[#c8a76a]" aria-hidden="true" />

        <button
          type="button"
          onClick={onSelect2D}
          className={`${VIEW_MODE_BUTTON_BASE_CLASS} ${
            is2D
              ? "bg-[#064239] text-white shadow-sm"
              : "text-[#064239] hover:bg-[#f3eddf] dark:text-zinc-200 dark:hover:bg-zinc-800"
          }`}
          aria-pressed={is2D}
          title="العرض ثنائي الأبعاد"
        >
          2D
        </button>

        <button
          type="button"
          onClick={onOpen3DNotice}
          className={`${VIEW_MODE_BUTTON_BASE_CLASS} ${
            is3D
              ? "bg-[#c8a76a] text-[#064239] shadow-sm"
              : "text-[#064239] hover:bg-[#f3eddf]"
          }`}
          aria-pressed={is3D}
          title="العرض ثلاثي الأبعاد"
        >
          3D
        </button>
      </div>
    </>
  );
}