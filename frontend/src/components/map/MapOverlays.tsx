"use client";

import type { CSSProperties } from "react";
import {
  Box,
  ChevronLeft,
  Landmark,
  Layers,
  MapPin,
  Route,
  X,
} from "lucide-react";
import type { AdminAreaProperties } from "@/components/places/AdminAreaCard";
import type { SearchResultItem } from "@/components/search/DamasceneSearchBar";
import type { HoveredAdminArea } from "@/lib/map/admin-layers";
import { THREE_D_VIDEO_URL } from "@/lib/map/map-helpers";
import { ADMIN_LEVEL_MUNICIPALITY } from "@/lib/geo-utils";
export type { HoveredAdminArea };

interface MapOverlaysProps {
  isThreeDNoticeOpen: boolean;
  onCloseThreeDNotice: () => void;
  showAdminAreas: boolean;
  hasSelectedCategories: boolean;
  activeAdminSector: AdminAreaProperties | null;
  selectedMunicipality: AdminAreaProperties | null;
  selectedNeighborhood: AdminAreaProperties | null;
  childNeighborhoodsCount: number;
  hoveredAdminArea: HoveredAdminArea | null;
  selectedStreet: SearchResultItem | null;
  onResetToAllMunicipalities: () => void;
  onSelectAdminSector: (sector: AdminAreaProperties) => void;
  onResetToMunicipality: () => void;
  onCloseStreet: () => void;
}

function ThreeDNoticeDialog({ onClose }: { onClose: () => void }) {
  const handleOpenVideo = () => {
    if (THREE_D_VIDEO_URL) {
      window.open(THREE_D_VIDEO_URL, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#064239]/20 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="relative w-full max-w-sm rounded-3xl border border-white/60 bg-white/35 p-6 text-center shadow-2xl backdrop-blur-xl dark:border-white/20 dark:bg-zinc-900/35"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="three-d-notice-title"
        dir="rtl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق والعودة إلى العرض ثنائي الأبعاد"
          title="العودة إلى 2D"
          className="absolute left-3 top-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-[#064239] transition-colors hover:bg-white/50 dark:text-white dark:hover:bg-white/10"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/60 bg-white/35 text-[#064239] shadow-lg dark:border-white/20 dark:bg-white/10 dark:text-emerald-300">
          <Box className="h-6 w-6" />
        </div>
        <h2
          id="three-d-notice-title"
          className="text-base font-black text-[#064239] dark:text-white"
        >
          العرض ثلاثي الأبعاد
        </h2>
        <p className="mt-2 text-sm font-medium leading-relaxed text-[#31534d] dark:text-zinc-200">
          هذه الميزة ستتوفر قريباً.
        </p>
        <button
          type="button"
          disabled={!THREE_D_VIDEO_URL}
          onClick={handleOpenVideo}
          className="mt-5 w-full cursor-pointer rounded-2xl border border-white/60 bg-white/45 px-4 py-2.5 text-xs font-black text-[#064239] shadow-lg transition-all hover:bg-white/65 active:scale-95 disabled:cursor-pointer disabled:opacity-50 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
        >
          شاهد الفيديو التوضيحي
        </button>
      </div>
    </div>
  );
}

interface AdminBreadcrumbProps {
  activeAdminSector: AdminAreaProperties | null;
  selectedMunicipality: AdminAreaProperties | null;
  selectedNeighborhood: AdminAreaProperties | null;
  childNeighborhoodsCount: number;
  onResetToAllMunicipalities: () => void;
  onSelectAdminSector: (sector: AdminAreaProperties) => void;
  onResetToMunicipality: () => void;
}

function AdminBreadcrumb({
  activeAdminSector,
  selectedMunicipality,
  selectedNeighborhood,
  childNeighborhoodsCount,
  onResetToAllMunicipalities,
  onSelectAdminSector,
  onResetToMunicipality,
}: AdminBreadcrumbProps) {
  return (
    <div
      className="map-header-breadcrumb fixed sm:absolute right-3 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-20 flex items-center gap-1.5 px-3.5 py-1.5 bg-[#fdfbf7]/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl shadow-xl border border-[#064239]/20 dark:border-white/10 text-xs font-bold animate-in fade-in slide-in-from-top-2 duration-200"
      dir="rtl"
    >
      <button
        type="button"
        onClick={onResetToAllMunicipalities}
        className="flex items-center gap-1 text-zinc-500 hover:text-[#064239] dark:hover:text-emerald-400 cursor-pointer transition-colors"
        title="العودة لعرض كافة قطاعات دمشق"
      >
        <Layers className="w-3.5 h-3.5 text-[#064239] dark:text-emerald-400" />
        <span>قطاعات دمشق</span>
      </button>
      <ChevronLeft className="w-3.5 h-3.5 text-zinc-400" />
      {activeAdminSector && (
        <button
          type="button"
          onClick={() => onSelectAdminSector(activeAdminSector)}
        >
          {activeAdminSector.name_ar}
        </button>
      )}
      {selectedMunicipality && (
        <button
          type="button"
          onClick={onResetToMunicipality}
          className={`flex items-center gap-1 cursor-pointer transition-colors ${
            selectedNeighborhood
              ? "text-zinc-500 hover:text-[#064239] dark:hover:text-emerald-400"
              : "text-[#064239] dark:text-emerald-400 font-extrabold"
          }`}
        >
          <Landmark className="w-3.5 h-3.5" />
          <span>{selectedMunicipality.name_ar}</span>
          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[#064239]/10 dark:bg-white/10">
            {childNeighborhoodsCount}
          </span>
        </button>
      )}
      {selectedNeighborhood && (
        <>
          <ChevronLeft className="w-3.5 h-3.5 text-zinc-400" />
          <span className="text-[#c8a76a] dark:text-amber-300 font-extrabold flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>{selectedNeighborhood.name_ar}</span>
          </span>
        </>
      )}
      <button
        type="button"
        onClick={onResetToAllMunicipalities}
        className="mr-2 pr-2 border-r border-black/10 dark:border-white/10 text-[11px] font-extrabold text-rose-600 hover:text-rose-700 cursor-pointer"
        title="إلغاء التحديد وعرض دمشق كاملة"
      >
        إلغاء
      </button>
    </div>
  );
}

function AdminHoverTooltip({ area }: { area: HoveredAdminArea }) {
  const tooltipStyle: CSSProperties = area.point
    ? {
        left: area.point.x,
        top: area.point.y,
        transform: "translate(-50%, -100%) translateY(-14px)",
      }
    : {
        left: "50%",
        bottom: "24px",
        transform: "translateX(-50%)",
      };

  return (
    <div
      className="pointer-events-none absolute z-30 select-none animate-in fade-in duration-100"
      style={tooltipStyle}
      dir="rtl"
    >
      <div className="flex flex-col items-center justify-center px-4 py-2 bg-[#fdfbf7]/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl shadow-xl border border-[#064239]/20 dark:border-white/10 text-center min-w-32 whitespace-nowrap">
        <span className="font-bold text-xs text-[#064239] dark:text-emerald-300">
          {area.name_ar}
        </span>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="text-[10px] font-bold text-[#c8a76a]">
           {area.level === ADMIN_LEVEL_MUNICIPALITY ? "بلدية رسمية" : "حي سكني"}
           </span>
          {area.neighborhoods_count !== undefined && (
            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono">
              - {area.neighborhoods_count} أحياء
            </span>
          )}
        </div>
      </div>
      <div className="w-2.5 h-2.5 bg-[#fdfbf7]/95 dark:bg-zinc-900/95 border-b border-r border-[#064239]/20 dark:border-white/10 transform rotate-45 mx-auto -mt-1.5 shadow-2xs" />
    </div>
  );
}

function SelectedStreetCard({
  street,
  onClose,
}: {
  street: SearchResultItem;
  onClose: () => void;
}) {
  return (
    <div
      className="pointer-events-auto fixed bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 z-40 max-w-md w-[calc(100%-2rem)] sm:w-auto bg-[#fdfbf7]/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-2xl shadow-2xl border border-[#c8a76a]/40 p-3.5 sm:p-4 animate-in fade-in slide-in-from-bottom-4 duration-200 translate-y-3"
      dir="rtl"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#064239] text-[#c8a76a] flex items-center justify-center shrink-0 shadow-md">
            <Route className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-[#064239] dark:text-zinc-100 truncate">
                {street.title}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-500/25">
                شارع
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium mt-0.5 truncate">
              {street.subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 text-zinc-500 dark:text-zinc-300 flex items-center justify-center cursor-pointer transition-colors"
            aria-label="إغلاق بطاقة الشارع"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MapOverlays({
  isThreeDNoticeOpen,
  onCloseThreeDNotice,
  showAdminAreas,
  hasSelectedCategories,
  activeAdminSector,
  selectedMunicipality,
  selectedNeighborhood,
  childNeighborhoodsCount,
  hoveredAdminArea,
  selectedStreet,
  onResetToAllMunicipalities,
  onSelectAdminSector,
  onResetToMunicipality,
  onCloseStreet,
}: MapOverlaysProps) {
  const showBreadcrumb =
    Boolean(activeAdminSector || selectedMunicipality) && showAdminAreas;
  const showHoverTooltip = Boolean(
    hoveredAdminArea &&
      showAdminAreas &&
      !hasSelectedCategories &&
      !selectedNeighborhood,
  );

  return (
    <>
      {isThreeDNoticeOpen && (
        <ThreeDNoticeDialog onClose={onCloseThreeDNotice} />
      )}

      {showBreadcrumb && (
        <AdminBreadcrumb
          activeAdminSector={activeAdminSector}
          selectedMunicipality={selectedMunicipality}
          selectedNeighborhood={selectedNeighborhood}
          childNeighborhoodsCount={childNeighborhoodsCount}
          onResetToAllMunicipalities={onResetToAllMunicipalities}
          onSelectAdminSector={onSelectAdminSector}
          onResetToMunicipality={onResetToMunicipality}
        />
      )}

      {showHoverTooltip && hoveredAdminArea && (
        <AdminHoverTooltip area={hoveredAdminArea} />
      )}

      {selectedStreet && (
        <SelectedStreetCard street={selectedStreet} onClose={onCloseStreet} />
      )}
    </>
  );
}