"use client";

import { Landmark, X, ChevronLeft } from "lucide-react";
import {
   ADMIN_LEVEL_MUNICIPALITY,
   ADMIN_LEVEL_NEIGHBORHOOD,
 } from "@/lib/geo-utils";

export interface AdminAreaProperties {
  id: number;
  name_ar: string;
  name_en: string;
  code: string;
  level: number;
  level_name: string;
  parent_id?: number;
  parent_name_ar?: string;
}

interface AdminAreaCardProps {
  area: AdminAreaProperties;
  childNeighborhoods: AdminAreaProperties[];
  onClose: () => void;
  onResetToMunicipality: () => void;
  onSelectNeighborhood: (neighborhood: AdminAreaProperties) => void;
}

export default function AdminAreaCard({
  area,
  childNeighborhoods,
  onClose,
  onResetToMunicipality,
  onSelectNeighborhood,
}: AdminAreaCardProps) {
  const isMunicipality = area.level === ADMIN_LEVEL_MUNICIPALITY;
  const isNeighborhood = area.level === ADMIN_LEVEL_NEIGHBORHOOD;
  const levelLabel = isMunicipality ? "بلدية / دائرة خدمية" : "حي سكني";
  const hasChildNeighborhoods = isMunicipality && childNeighborhoods.length > 0;

  return (
    <div
      className="fixed sm:absolute top-1/2 -translate-y-1/2 inset-x-3 sm:inset-x-auto sm:left-4 z-20 sm:w-84 max-h-[80vh] overflow-y-auto bg-[#fdfbf7]/95 dark:bg-zinc-900/95 backdrop-blur-md rounded-3xl p-4 sm:p-5 shadow-2xl border border-[#064239]/20 dark:border-white/10 animate-in fade-in duration-200 pb-safe"
      dir="rtl"
    >
      <div className="flex items-start justify-between gap-3 border-b border-black/5 dark:border-white/5 pb-3 mb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#064239] text-[#f7f4ed] flex items-center justify-center shadow-xs shrink-0 mt-0.5">
            <Landmark className="w-5 h-5 text-[#c8a76a]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#064239]/10 text-[#064239] dark:bg-emerald-950/60 dark:text-emerald-300">
                {levelLabel}
              </span>
              <span className="text-[11px] text-zinc-400 font-mono">
                #{area.code}
              </span>
            </div>
            <h3 className="text-base font-extrabold text-[#064239] dark:text-emerald-400 mt-1">
              {area.name_ar}
            </h3>
            {area.name_en && (
              <p className="text-xs text-zinc-500 font-medium">
                {area.name_en}
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-full bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/20 flex items-center justify-center text-zinc-500 dark:text-zinc-300 transition-colors cursor-pointer shrink-0"
          title="إغلاق بطاقة المنطقة"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2 text-xs bg-[#f7f4ed] dark:bg-zinc-800/60 p-3 rounded-2xl border border-[#064239]/10 text-zinc-600 dark:text-zinc-300">
        {isNeighborhood && area.parent_name_ar && (
          <div className="flex items-center justify-between py-1 border-b border-black/5 dark:border-white/5">
            <span className="text-zinc-500 dark:text-zinc-400">
              البلدية التابع لها:
            </span>
            <button
              type="button"
              onClick={onResetToMunicipality}
              className="font-bold text-[#064239] dark:text-emerald-300 hover:underline cursor-pointer"
            >
              {area.parent_name_ar}
            </button>
          </div>
        )}
        <div className="flex items-center justify-between py-1 border-b border-black/5 dark:border-white/5">
          <span className="text-zinc-500 dark:text-zinc-400">المحافظة:</span>
          <span className="font-bold text-zinc-800 dark:text-zinc-200">
            محافظة دمشق
          </span>
        </div>
        <div className="flex items-center justify-between py-1">
          <span className="text-zinc-500 dark:text-zinc-400">
            حالة التوثيق:
          </span>
          <span className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
            معتمد رسمياً
          </span>
        </div>

        {/* في حال اختيار بلدية: عرض أحيائها كأزرار تفاعلية سريعة */}
        {hasChildNeighborhoods && (
          <div className="pt-2 border-t border-black/5 dark:border-white/5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
              <span>الأحياء التابعة ({childNeighborhoods.length}):</span>
              <span className="text-[10px] text-[#064239] dark:text-emerald-400 font-normal">
                انقر للتقريب
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto no-scrollbar py-0.5">
              {childNeighborhoods.map((neighborhood) => (
                <button
                  key={neighborhood.id}
                  type="button"
                  onClick={() => onSelectNeighborhood(neighborhood)}
                  className="px-2 py-0.5 text-[11px] rounded-lg bg-white dark:bg-zinc-800 border border-black/10 dark:border-white/10 hover:border-[#064239] dark:hover:border-emerald-400 hover:text-[#064239] dark:hover:text-emerald-300 font-bold transition-all shadow-2xs cursor-pointer active:scale-95"
                >
                  {neighborhood.name_ar}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* في حال اختيار حي: زر العودة السريعة للبلدية الحاضنة */}
        {isNeighborhood && (
          <div className="pt-2 border-t border-black/5 dark:border-white/5">
            <button
              type="button"
              onClick={onResetToMunicipality}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-[#064239]/10 hover:bg-[#064239]/20 text-[#064239] dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 font-bold text-xs transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>
                العودة لكافة أحياء {area.parent_name_ar || "البلدية"}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}