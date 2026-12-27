"use client";

import type { WheelEvent } from "react";
import {
  Hospital,
  GraduationCap,
  Landmark,
  Sparkles,
  Wrench,
  Shield,
  Coins,
  Bus,
  MapPin,
  ChevronRight,
  Check,
  Moon,
  Trees,
} from "lucide-react";
import type { CategoryInfo } from "@/components/map/LayersPanel";

interface SectorOption {
  slug: string;
  label: string;
}

interface CategoryCommandBarProps {
  categories: CategoryInfo[];
  selectedCategorySlug: string | null;
  selectedSubcategorySlug: string | null;
  selectedSectorSlug: string | null;
  sectors: SectorOption[];
  onSelectCategory: (slug: string | null) => void;
  onSelectSubcategory: (subSlug: string | null) => void;
  onSelectSector: (sectorSlug: string | null) => void;
}

const CATEGORY_ICON_MAP: Record<string, typeof MapPin> = {
  culture: Landmark,
  "public-facilities": Trees,
  healthcare: Hospital,
  education: GraduationCap,
  government: Landmark,
  religious: Moon,
  tourism: Sparkles,
  transportation: Bus,
  "public-services": Wrench,
  security: Shield,
  economy: Coins,
};

function getCategoryIcon(slug: string, className = "w-3.5 h-3.5") {
  const Icon =
    (Object.prototype.hasOwnProperty.call(CATEGORY_ICON_MAP, slug)
      ? CATEGORY_ICON_MAP[slug]
      : undefined) ?? MapPin;
  return <Icon className={className} />;
}

function handleHorizontalWheel(e: WheelEvent<HTMLDivElement>) {
  if (e.deltaY !== 0) {
    e.currentTarget.scrollLeft += e.deltaY;
  }
}

function dedupeSectors(sectors: SectorOption[]): SectorOption[] {
  return Array.from(
    new Map(sectors.map((sector) => [sector.slug, sector])).values(),
  );
}

interface FilterChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
}

function FilterChip({ label, selected, onClick }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`shrink-0 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
        selected
          ? "bg-[#064239] text-[#f7f4ed] ring-2 ring-[#c8a76a] scale-[1.02]"
          : "bg-[#fdfbf7]/95 dark:bg-zinc-900/95 text-zinc-700 dark:text-zinc-200 border border-[#064239]/15 hover:bg-[#edebe0] hover:text-[#064239]"
      }`}
    >
      {selected && <Check className="w-3.5 h-3.5 text-[#ecc988]" />}
      <span>{label}</span>
    </button>
  );
}

interface SubcategoryBarProps {
  category: CategoryInfo;
  selectedSubcategorySlug: string | null;
  selectedSectorSlug: string | null;
  sectors: SectorOption[];
  onSelectCategory: (slug: string | null) => void;
  onSelectSubcategory: (subSlug: string | null) => void;
  onSelectSector: (sectorSlug: string | null) => void;
}

function SubcategoryBar({
  category,
  selectedSubcategorySlug,
  selectedSectorSlug,
  sectors,
  onSelectCategory,
  onSelectSubcategory,
  onSelectSector,
}: SubcategoryBarProps) {
  const subcategories = category.subcategories ?? [];
  const activeSubcategory = subcategories.find(
    (sub) => sub.slug === selectedSubcategorySlug,
  );
  const hasChildSubcategories = subcategories.some(
    (sub) => sub.parent_slug === selectedSubcategorySlug,
  );
  const parentSlug =
    activeSubcategory?.parent_slug ||
    (hasChildSubcategories ? selectedSubcategorySlug : null);
  const visibleSubcategories = subcategories.filter((sub) =>
    parentSlug ? sub.parent_slug === parentSlug : !sub.parent_slug,
  );
  const uniqueSectors =
    selectedSubcategorySlug && parentSlug !== selectedSubcategorySlug
      ? dedupeSectors(sectors)
      : [];
  const showSectors = uniqueSectors.length > 0;

  const handleBack = () => {
    if (selectedSubcategorySlug) {
      onSelectSubcategory(activeSubcategory?.parent_slug || null);
    } else {
      onSelectCategory(null);
    }
  };

  return (
    <div
      className="flex items-center gap-1.5 sm:gap-2 px-1 max-w-full w-max mx-auto h-full select-none"
      dir="rtl"
    >
      {/* زر العودة ثابت أثناء تمرير الفئات الفرعية */}
      <div className="flex items-center gap-1.5 shrink-0 z-10">
        <button
          type="button"
          onClick={handleBack}
          className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl hover:bg-red text-[#c8a76a] hover:bg-[#c8a76a]/10 flex items-center justify-center cursor-pointer active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a76a]"
          title="العودة لعرض كافة الفئات"
          aria-label="العودة لعرض كافة الفئات"
        >
          <ChevronRight className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {/* فاصل رأسي أنيق بين الأزرار الثابتة وقائمة التمرير */}
      <div className="h-5 w-px bg-[#064239]/15 dark:bg-white/10 shrink-0" />

      {/* شريط التصنيفات الفرعية القابل للتمرير بأريحية تامة دون إخفاء الأزرار الثابتة */}
      <div
        onWheel={handleHorizontalWheel}
        className="flex-1 min-w-0 h-full flex items-center overflow-x-auto no-scrollbar scroll-smooth overscroll-x-contain touch-pan-x"
        dir="rtl"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 px-1 min-w-max justify-start py-0.5">
          {showSectors ? (
            <>
              <FilterChip
                label="كل القطاعات"
                selected={selectedSectorSlug === null}
                onClick={() => onSelectSector(null)}
              />
              {uniqueSectors.map((sector) => {
                const isSectorSelected = selectedSectorSlug === sector.slug;
                return (
                  <FilterChip
                    key={sector.slug}
                    label={sector.label}
                    selected={isSectorSelected}
                    onClick={() =>
                      onSelectSector(isSectorSelected ? null : sector.slug)
                    }
                  />
                );
              })}
            </>
          ) : (
            <>
              <FilterChip
                label="الكل"
                selected={selectedSubcategorySlug === parentSlug}
                onClick={() => onSelectSubcategory(parentSlug)}
              />
              {visibleSubcategories.map((sub) => {
                const isSubSelected = selectedSubcategorySlug === sub.slug;
                return (
                  <FilterChip
                    key={sub.slug}
                    label={sub.name_ar}
                    selected={isSubSelected}
                    onClick={() =>
                      onSelectSubcategory(
                        isSubSelected ? sub.parent_slug || null : sub.slug,
                      )
                    }
                  />
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

interface MainCategoriesBarProps {
  categories: CategoryInfo[];
  onSelectCategory: (slug: string | null) => void;
}

function MainCategoriesBar({
  categories,
  onSelectCategory,
}: MainCategoriesBarProps) {
  return (
    <div onWheel={handleHorizontalWheel} className="" dir="rtl">
      <div className="flex items-center gap-1.5 sm:gap-2 px-1 sm:px-2 min-w-max justify-start sm:justify-center sm:mx-auto py-0.5">
        {categories.map((cat) => (
          <button
            key={cat.slug}
            type="button"
            onClick={() => onSelectCategory(cat.slug)}
            className="shrink-0 h-9 sm:h-10 px-1.5 sm:px-2 rounded-xl hover:bg-[#064239] hover:text-[#ecc988] text-[#064239] border border-[#064239] hover:border-white transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 group whitespace-nowrap w-auto"
            title={cat.name_ar}
          >
            <span className="group-hover:scale-110 transition-transform">
              {getCategoryIcon(cat.slug, "w-3.5 h-3.5 sm:w-4 sm:h-4 ")}
            </span>
            <span className="text-xs font-extrabold whitespace-nowrap">
              {cat.name_ar}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CategoryCommandBar({
  categories,
  selectedCategorySlug,
  selectedSubcategorySlug,
  selectedSectorSlug,
  sectors,
  onSelectCategory,
  onSelectSubcategory,
  onSelectSector,
}: CategoryCommandBarProps) {
  const activeCategory = categories.find(
    (c) => c.slug === selectedCategorySlug,
  );

  return (
    <div className="w-full h-10 sm:h-11 flex items-center justify-center relative select-none">
      {activeCategory ? (
        <SubcategoryBar
          category={activeCategory}
          selectedSubcategorySlug={selectedSubcategorySlug}
          selectedSectorSlug={selectedSectorSlug}
          sectors={sectors}
          onSelectCategory={onSelectCategory}
          onSelectSubcategory={onSelectSubcategory}
          onSelectSector={onSelectSector}
        />
      ) : (
        <MainCategoriesBar
          categories={categories}
          onSelectCategory={onSelectCategory}
        />
      )}
    </div>
  );
}