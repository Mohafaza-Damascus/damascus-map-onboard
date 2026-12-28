"use client";

import {
  useRef,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import { MapPin, ChevronRight, Check } from "lucide-react";
import type { CategoryInfo } from "@/components/map/LayersPanel";
import { getCategoryIconEntry } from "@/lib/places/category-icons";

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

function getCategoryIcon(slug: string, className = "w-3.5 h-3.5") {
  const Icon = getCategoryIconEntry(slug)?.Icon ?? MapPin;
  return <Icon className={className} />;
}

function useHorizontalScroll() {
  const dragRef = useRef({
    active: false,
    dragged: false,
    pointerId: -1,
    startX: 0,
    startScrollLeft: 0,
  });

  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
      el.scrollLeft -= e.deltaY;
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if (el.scrollWidth <= el.clientWidth) return;

    dragRef.current = {
      active: true,
      dragged: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const el = e.currentTarget;
    const dx = e.clientX - state.startX;
    if (!state.dragged) {
      if (Math.abs(dx) < 5) return;
      state.dragged = true;
      el.setPointerCapture?.(e.pointerId);
      el.style.cursor = "grabbing";
    }

    el.scrollLeft = state.startScrollLeft - dx;
  };

  const endDrag = (e: PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const el = e.currentTarget;
    const wasDragged = state.dragged;
    state.active = false;
    el.style.cursor = "";
    if (el.hasPointerCapture?.(e.pointerId)) {
      el.releasePointerCapture(e.pointerId);
    }
    if (wasDragged) {
      window.setTimeout(() => {
        state.dragged = false;
      }, 0);
    }
  };

  const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
    if (!dragRef.current.dragged) return;
    e.preventDefault();
    e.stopPropagation();
    dragRef.current.dragged = false;
  };

  return {
    onWheel,
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
    onClickCapture,
  };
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
      className={`shrink-0 h-8 sm:h-9 px-3 sm:px-3.5 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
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
  const scrollProps = useHorizontalScroll();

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
      className="flex items-center gap-1.5 sm:gap-2 px-1 max-w-full min-w-0 w-max mx-auto h-full select-none"
      dir="rtl"
    >
      {/* زر العودة ثابت أثناء تمرير الفئات الفرعية */}
      <div className="flex items-center gap-1.5 shrink-0 z-10">
        <button
          type="button"
          onClick={handleBack}
          className="shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-xl text-[#c8a76a] hover:bg-[#c8a76a]/10 flex items-center justify-center cursor-pointer active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a76a]"
          title="العودة لعرض كافة الفئات"
          aria-label="العودة لعرض كافة الفئات"
        >
          <ChevronRight className="w-6 h-6" aria-hidden="true" />
        </button>
      </div>

      {/* فاصل رأسي أنيق بين الأزرار الثابتة وقائمة التمرير */}
      <div className="h-5 w-px bg-[#064239]/15 dark:bg-white/10 shrink-0" />

      {/* شريط التصنيفات الفرعية القابل للتمرير بالسحب أو عجلة الماوس */}
      <div
        {...scrollProps}
        className="flex-1 min-w-0 h-full flex items-center overflow-x-auto overflow-y-hidden no-scrollbar overscroll-x-contain touch-pan-x"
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
  const scrollProps = useHorizontalScroll();

  return (
    <div
      {...scrollProps}
      className="w-full min-w-0 h-full flex items-center overflow-x-auto overflow-y-hidden no-scrollbar overscroll-x-contain touch-pan-x"
      dir="rtl"
    >
      <div className="flex items-center gap-1.5 sm:gap-2 px-1 sm:px-2 min-w-max mx-auto py-0.5">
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
    <div className="w-full min-w-0 h-10 sm:h-11 flex items-center justify-center overflow-hidden relative select-none">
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