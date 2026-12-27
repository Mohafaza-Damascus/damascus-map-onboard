"use client";

import { useEffect, type MouseEvent } from "react";
import { X, Video, ChevronLeft, ChevronRight } from "lucide-react";
import type { PlaceDetailData } from "@/components/places/PlaceDetailDrawer";
import {
  DEFAULT_PLACEHOLDERS,
  getEmbedVideoUrl,
  getVideoThumbnail,
} from "@/lib/places/place-detail-utils";

type PlaceMediaItem = PlaceDetailData["media"][number];

interface PlaceMediaLightboxProps {
  title: string;
  categorySlug: string;
  media: PlaceDetailData["media"];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

const NAV_BUTTON_BASE_CLASS =
  "absolute z-20 w-10 h-10 rounded-full bg-black/60 hover:bg-black/90 text-white flex items-center justify-center transition-all cursor-pointer active:scale-90";

const getPreviousIndex = (current: number, total: number) =>
  current > 0 ? current - 1 : total - 1;

const getNextIndex = (current: number, total: number) =>
  current < total - 1 ? current + 1 : 0;

const getPlaceholderUrl = (categorySlug: string) =>
  DEFAULT_PLACEHOLDERS[categorySlug] || DEFAULT_PLACEHOLDERS.default;

const stopPropagation = (e: MouseEvent<HTMLDivElement>) => {
  e.stopPropagation();
};

function LightboxMediaViewer({
  item,
  title,
}: {
  item: PlaceMediaItem | undefined;
  title: string;
}) {
  if (item?.type === "video") {
    const embedUrl = getEmbedVideoUrl(item.url);
    if (embedUrl) {
      return (
        <iframe
          src={embedUrl}
          title={item.caption || title}
          className="w-full max-w-4xl aspect-video rounded-2xl shadow-2xl border border-white/10"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      );
    }

    return (
      <video
        src={item.url}
        controls
        autoPlay
        className="max-h-[75vh] max-w-[90vw] rounded-2xl shadow-2xl border border-white/10"
      />
    );
  }

  return (
    <img
      src={item?.url}
      alt={item?.caption || title}
      className="max-h-[75vh] max-w-[90vw] object-contain rounded-2xl shadow-2xl transition-all"
    />
  );
}

interface LightboxThumbnailsProps {
  media: PlaceMediaItem[];
  categorySlug: string;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

function LightboxThumbnails({
  media,
  categorySlug,
  activeIndex,
  onSelectIndex,
}: LightboxThumbnailsProps) {
  return (
    <div className="flex items-center gap-1.5 p-1 rounded-xl bg-black/40 backdrop-blur-md max-w-full overflow-x-auto no-scrollbar">
      {media.map((item, idx) => {
        const isVideo = item.type === "video";
        const thumbnailUrl = isVideo
          ? getVideoThumbnail(item.url) || getPlaceholderUrl(categorySlug)
          : item.url;

        return (
          <button
            key={item.id || idx}
            type="button"
            onClick={() => onSelectIndex(idx)}
            className={`relative w-12 h-10 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
              activeIndex === idx
                ? "border-[#c8a76a] scale-105"
                : "border-transparent opacity-50 hover:opacity-80"
            }`}
          >
            <img
              src={thumbnailUrl}
              alt=""
              className="w-full h-full object-cover"
            />
            {isVideo && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Video className="w-3 h-3 text-white" />
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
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
  const hasMultipleMedia = mediaCount > 1;
  const currentItem = media[activeIndex];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (hasMultipleMedia && e.key === "ArrowRight") {
        onChangeIndex(getPreviousIndex(activeIndex, mediaCount));
      } else if (hasMultipleMedia && e.key === "ArrowLeft") {
        onChangeIndex(getNextIndex(activeIndex, mediaCount));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeIndex, hasMultipleMedia, mediaCount, onChangeIndex, onClose]);

  const handlePrevious = () => {
    onChangeIndex(getPreviousIndex(activeIndex, mediaCount));
  };

  const handleNext = () => {
    onChangeIndex(getNextIndex(activeIndex, mediaCount));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/95 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 animate-in fade-in duration-200 select-none"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between text-white z-20 shrink-0"
        onClick={stopPropagation}
      >
        <div className="flex items-center gap-2">
          <h3 className="font-bold text-sm sm:text-base text-zinc-100">
            {title}
          </h3>
          {hasMultipleMedia && (
            <span className="text-xs bg-white/15 px-2 py-0.5 rounded-full text-zinc-200">
              {activeIndex + 1} / {mediaCount}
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
        onClick={stopPropagation}
      >
        {hasMultipleMedia && (
          <button
            type="button"
            onClick={handlePrevious}
            className={`${NAV_BUTTON_BASE_CLASS} right-2 sm:right-4`}
            title="السابق"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        <LightboxMediaViewer item={currentItem} title={title} />

        {hasMultipleMedia && (
          <button
            type="button"
            onClick={handleNext}
            className={`${NAV_BUTTON_BASE_CLASS} left-2 sm:left-4`}
            title="التالي"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
      </div>

      <div
        className="flex flex-col items-center gap-2 z-20 shrink-0"
        onClick={stopPropagation}
      >
        {currentItem?.caption && (
          <p className="text-xs sm:text-sm text-zinc-300 text-center font-medium max-w-xl px-4 py-1 rounded-full bg-black/50 backdrop-blur-md">
            {currentItem.caption}
          </p>
        )}
        {hasMultipleMedia && (
          <LightboxThumbnails
            media={media}
            categorySlug={categorySlug}
            activeIndex={activeIndex}
            onSelectIndex={onChangeIndex}
          />
        )}
      </div>
    </div>
  );
}