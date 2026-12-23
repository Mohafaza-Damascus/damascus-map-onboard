"use client";

import { Bus, Layers } from "lucide-react";
import UserLocationButton from "@/components/map/UserLocationButton";
import type { useUserLocation } from "@/hooks/useUserLocation";

interface MapFloatingControlsProps {
  locationStatus: ReturnType<typeof useUserLocation>["status"];
  locationMessage: ReturnType<typeof useUserLocation>["message"];
  onLocate: () => void;
  routePickMode: "destination" | null;
  isTransitDrawerOpen: boolean;
  hasSelectedTransitLine: boolean;
  onToggleTransitDrawer: () => void;
  showAdminAreas: boolean;
  hasSelectedCategories: boolean;
  onToggleAdminAreas: () => void;
}

export default function MapFloatingControls({
  locationStatus,
  locationMessage,
  onLocate,
  routePickMode,
  isTransitDrawerOpen,
  hasSelectedTransitLine,
  onToggleTransitDrawer,
  showAdminAreas,
  hasSelectedCategories,
  onToggleAdminAreas,
}: MapFloatingControlsProps) {
  return (
    <div
      className="fixed sm:absolute sm:bottom-1 right-3 sm:right-4 z-20 flex flex-col items-start gap-2 sm:gap-2.5 pb-safe pointer-events-none"
      dir="rtl"
    >
      <UserLocationButton
        status={locationStatus}
        message={locationMessage}
        onLocate={onLocate}
      />
      {routePickMode && (
        <span className="rounded-xl bg-[#064239] px-3 py-2 text-xs font-bold text-white">
          انقر على الخريطة لاختيار الوجهة
        </span>
      )}
      <div className="pointer-events-auto">
        <button
          type="button"
          onClick={onToggleTransitDrawer}
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl shadow-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
            isTransitDrawerOpen || hasSelectedTransitLine
              ? "bg-[#064239] text-[#f7f4ed] border-[#c8a76a] ring-2 ring-[#c8a76a]/40 shadow-[#064239]/20"
              : "bg-[#fdfbf7]/95 dark:bg-zinc-900/95 text-[#064239] dark:text-zinc-200 border-[#064239]/20 hover:border-[#064239]/40 hover:bg-[#f3eddf]"
          }`}
          title="استعراض شبكة المواصلات العامة وباصات دمشق"
        >
          <div
            className={`w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
              isTransitDrawerOpen || hasSelectedTransitLine
                ? "bg-[#c8a76a] text-[#064239]"
                : "bg-[#064239] text-[#ecc988]"
            }`}
          >
            <Bus className="w-3.5 h-3.5" />
          </div>
          <span>المواصلات العامة</span>
          {hasSelectedTransitLine && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          )}
        </button>
      </div>

      <div className="pointer-events-auto">
        <button
          type="button"
          onClick={onToggleAdminAreas}
          disabled={hasSelectedCategories}
          style={
            hasSelectedCategories
              ? { opacity: 0.55, cursor: "not-allowed" }
              : undefined
          }
          aria-pressed={showAdminAreas}
          title={
            hasSelectedCategories
              ? "ألغِ اختيار الصنف لإظهار الحدود"
              : showAdminAreas
                ? "إخفاء الحدود الإدارية"
                : "إظهار الحدود الإدارية"
          }
          className={`flex items-center gap-2 px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-2xl shadow-xl border text-xs font-bold transition-all cursor-pointer active:scale-95 ${
            showAdminAreas
              ? "bg-[#064239] text-[#f7f4ed] border-[#c8a76a]"
              : "bg-[#fdfbf7] text-[#064239] border-[#064239]/20 hover:bg-[#f3eddf]"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>
            {showAdminAreas
              ? "إخفاء الحدود الإدارية"
              : "إظهار الحدود الإدارية"}
          </span>
        </button>
      </div>
    </div>
  );
}