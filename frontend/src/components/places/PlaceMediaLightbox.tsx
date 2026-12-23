"use client";

import { useEffect } from "react";
import { X, Video, ChevronLeft, ChevronRight } from "lucide-react";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import {
  DEFAULT_PLACEHOLDERS,
  getEmbedVideoUrl,
  getVideoThumbnail,
} from "@/lib/places/place-detail-utils";

interface PlaceMediaLightboxProps {
  title: string;
  categorySlug: string;
  media: PlaceDetailData["media"];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

export default function PlaceMediaLightbox({
  title,
  categorySlug,
  media,
  activeIndex,
  onChangeIndex,
  onClose,
}: PlaceMediaLightboxProps) {
  const mediaCount = media.length;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowRight") {
        onChangeIndex(activeIndex > 0 ? activeIndex - 1 : mediaCount - 1);
      } else if (e.key === "ArrowLeft") {
        onChangeIndex(activeIndex < mediaCount - 1 ? activeIndex + 1 : 0);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, mediaCount, onChangeIndex, onClose]);

  const currentItem = media[activeIndex];

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 animate-in fade-in duration-200 select-none"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between text-white z-20 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-sm sm:text-base text-zinc-100">
            {title}
          </h3>
          {media.length > 1 && (
            <span className="text-xs bg-white/15 px-2 py-0.5 rounded-full text-zinc-200">
              {activeIndex + 1} / {media.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer active:scale-95"
          title="إغلاق (Esc)"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <div
        className="flex-1 flex items-center justify-center relative my-2 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {media.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onChangeIndex(activeIndex > 0 ? activeIndex - 1 : media.length - 1)
            }
            className="absolute right-2 sm:right-4 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all cursor-pointer active:scale-90"
            title="السابق"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
        {currentItem?.type === "video" ? (
          (() => {
            const embed = getEmbedVideoUrl(currentItem.url);
            return embed ? (
              <iframe
                src={embed}
                title={currentItem.caption || title}
                className="w-full max-w-4xl aspect-video rounded-2xl shadow-2xl border border-white/10"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <video
                src={currentItem.url}
                controls
                autoPlay
                className="max-h-[75vh] max-w-[90vw] rounded-2xl shadow-2xl border border-white/10"
              />
            );
          })()
        ) : (
          <img
            src={currentItem?.url}
            alt={currentItem?.caption || title}
            className="max-h-[75vh] max-w-[90vw] object-contain rounded-2xl shadow-2xl transition-all"
          />
        )}
        {media.length > 1 && (
          <button
            type="button"
            onClick={() =>
              onChangeIndex(activeIndex < media.length - 1 ? activeIndex + 1 : 0)
            }
            className="absolute left-2 sm:left-4 z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all cursor-pointer active:scale-90"
            title="التالي"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
      </div>
      <div
        className="flex flex-col items-center gap-2 z-20 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        {currentItem?.caption && (
          <p className="text-xs sm:text-sm text-zinc-300 text-center font-medium max-w-xl px-4 py-1 rounded-full bg-black/50 backdrop-blur-md">
            {currentItem.caption}
          </p>
        )}
        {media.length > 1 && (
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 backdrop-blur-md max-w-full overflow-x-auto no-scrollbar">
            {media.map((m, idx) => (
              <button
                key={m.id || idx}
                type="button"
                onClick={() => onChangeIndex(idx)}
                className={`relative w-12 h-10 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
                  activeIndex === idx
                    ? "border-[#c8a76a] scale-105"
                    : "border-transparent opacity-50 hover:opacity-80"
                }`}
              >
                <img
                  src={
                    m.type === "video"
                      ? getVideoThumbnail(m.url) ||
                        DEFAULT_PLACEHOLDERS[categorySlug] ||
                        DEFAULT_PLACEHOLDERS.default
                      : m.url
                  }
                  alt=""
                  className="w-full h-full object-cover"
                />
                {m.type === "video" && (
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Video className="w-3 h-3 text-white" />
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}