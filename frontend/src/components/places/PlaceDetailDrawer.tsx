"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type AnimationEvent,
} from "react";
import {
  openingHoursForDay,
  subscribeToLocalDay,
  WEEKDAYS,
} from "@/lib/places/opening-hours";
import {
  X,
  MapPin,
  MessageCircle,
  Clock,
  Navigation,
  CheckCircle2,
  Share2,
  Send,
  Info,
  ChevronDown,
  Video,
  Maximize2,
} from "lucide-react";
import {
  formatCleanAddress,
  getEmbedVideoUrl,
  getPlaceholderUrl,
  getVideoThumbnail,
  hasOpeningHours,
  type PlaceMediaItem,
} from "@/lib/places/place-detail-utils";
import PlaceContactList from "@/components/places/PlaceContactList";
import PlaceMediaLightbox from "@/components/places/PlaceMediaLightbox";

export interface PlaceDetailData {
  id: number;
  title: string;
  title_en?: string;
  description?: string;
  sector?: "public" | "private" | "joint" | string;
  sector_label?: string;
  category: {
    id: number;
    name_ar: string;
    slug: string;
    icon: string;
  };
  sub_category?: {
    name_ar: string;
    icon?: string;
    is_private: boolean;
  };
  location: {
    latitude: number;
    longitude: number;
    address_text: string;
    neighborhood: string;
    municipality: string;
  };
  contact: {
    phone?: string;
    mobile?: string;
    short_number?: string;
    whatsapp?: string;
    email?: string;
    website?: string;
    fax?: string;
    social_media?: Record<string, string>;
    opening_hours?: unknown;
  };
  is_verified: boolean;
  media: Array<{
    id: number;
    url: string;
    type: string;
    caption?: string;
    is_cover: boolean;
  }>;
}



interface PlaceDetailDrawerProps {
  place: PlaceDetailData | null;
  onClose: () => void;
  onStartRouting: (destination: {
    lat: number;
    lon: number;
    title: string;
  }) => void;
  
  onSelectNeighborhood?: (neighborhoodName: string) => void;
}

const PLACE_CARD_EXIT_ANIMATION = "place-card-exit";
const COPIED_TOAST_DURATION_MS = 2000;
const GOOGLE_MAPS_SEARCH_URL = "https://www.google.com/maps/search/?api=1&query=";
const MUNICIPALITY_PREFIX_REGEX = /^(بلدية|دائرة خدمات)\s+/;
const NEIGHBORHOOD_PREFIX_REGEX = /^حي\s+/;
const EXTERNAL_LINK_PROPS = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;



function buildLocationShareUrl(place: PlaceDetailData): string {
  const latitude = place.location?.latitude;
  const longitude = place.location?.longitude;
  const hasValidCoords = Boolean(
    latitude && longitude && (latitude !== 0 || longitude !== 0),
  );
  const query = hasValidCoords
    ? `${latitude},${longitude}`
    : encodeURIComponent(`${place.title} دمشق`);
  return `${GOOGLE_MAPS_SEARCH_URL}${query}`;
}

interface HeroMediaContentProps {
  activeMedia: PlaceMediaItem | null;
  displayImage: string;
  title: string;
  categorySlug: string;
}

function HeroMediaContent({
  activeMedia,
  displayImage,
  title,
  categorySlug,
}: HeroMediaContentProps) {
  if (activeMedia?.type === "video") {
    const embedUrl = getEmbedVideoUrl(activeMedia.url);
    if (embedUrl) {
      return (
        <iframe
          src={embedUrl}
          title={activeMedia.caption || title}
          className="w-full h-full border-0 pointer-events-none"
        />
      );
    }

    return (
      <video
        src={activeMedia.url}
        className="w-full h-full object-cover pointer-events-none"
        poster={getPlaceholderUrl(categorySlug)}
      />
    );
  }

  return (
    <img
      src={displayImage}
      alt={title}
      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
      loading="eager"
      fetchPriority="high"
      decoding="async"
    />
  );
}

interface PlaceHeroMediaProps extends HeroMediaContentProps {
  onOpenLightbox: () => void;
  onShare: () => void;
  onClose: () => void;
}

function PlaceHeroMedia({
  activeMedia,
  displayImage,
  title,
  categorySlug,
  onOpenLightbox,
  onShare,
  onClose,
}: PlaceHeroMediaProps) {
  return (
    <div
      onClick={onOpenLightbox}
      className="relative h-32 sm:h-50 w-full overflow-hidden shrink-0 bg-zinc-800 cursor-pointer group"
      title="انقر لفتح الصورة أو الفيديو بحجم كامل"
    >
      <HeroMediaContent
        activeMedia={activeMedia}
        displayImage={displayImage}
        title={title}
        categorySlug={categorySlug}
      />
      <div className="absolute top-3 right-3 flex items-center gap-1.5 z-20">
        <div
          className="w-8 h-8 rounded-full bg-black/40 group-hover:bg-black/60 backdrop-blur-md text-white flex items-center justify-center transition-all shadow-md"
          title="عرض ملء الشاشة"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/35 pointer-events-none" />
      <div className="absolute top-3 left-3 flex items-center gap-1.5 z-20">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onShare();
          }}
          aria-label="مشاركة الرابط"
          className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white active:scale-90 flex items-center justify-center transition-all cursor-pointer"
          title="مشاركة الرابط"
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="إغلاق تفاصيل المكان"
          className="w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 backdrop-blur-md text-white active:scale-90 flex items-center justify-center transition-all cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

interface PlaceMediaThumbnailsProps {
  media: PlaceMediaItem[];
  categorySlug: string;
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

function PlaceMediaThumbnails({
  media,
  categorySlug,
  activeIndex,
  onSelectIndex,
}: PlaceMediaThumbnailsProps) {
  return (
    <div className="flex items-center gap-1.5 px-3 py-2 bg-black/5 dark:bg-white/5 border-b border-black/5 overflow-x-auto no-scrollbar shrink-0">
      {media.map((item, idx) => {
        const isVideo = item.type === "video";
        const thumbnailUrl = isVideo
          ? getVideoThumbnail(item.url) || getPlaceholderUrl(categorySlug)
          : item.url;
        const itemTitle =
          item.caption || (isVideo ? `فيديو ${idx + 1}` : `صورة ${idx + 1}`);

        return (
          <button
            key={item.id || idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectIndex(idx);
            }}
            className={`relative w-12 h-10 rounded-lg overflow-hidden border-2 transition-all shrink-0 cursor-pointer ${
              activeIndex === idx
                ? "border-[#c8a76a] scale-105 shadow-md"
                : "border-transparent opacity-70 hover:opacity-100"
            }`}
            title={itemTitle}
          >
            <img
              src={thumbnailUrl}
              alt=""
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
            {isVideo && (
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Video className="w-3.5 h-3.5 text-white" />
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface PlaceShareDialogProps {
  title: string;
  shareUrl: string;
  onClose: () => void;
  onCopyLink: () => void;
}

function PlaceShareDialog({
  title,
  shareUrl,
  onClose,
  onCopyLink,
}: PlaceShareDialogProps) {
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${title} - ${shareUrl}`)}`;
  const telegramUrl = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(title)}`;

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center bg-black/30 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[280px] rounded-2xl bg-[#fdfbf7] dark:bg-zinc-800 p-4 shadow-2xl border border-[#064239]/15 dark:border-white/10"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="مشاركة المكان"
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-black text-sm text-[#064239] dark:text-zinc-100">
            مشاركة المكان
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="إغلاق نافذة المشاركة"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2">
          <a
            href={whatsappUrl}
            {...EXTERNAL_LINK_PROPS}
            className="flex items-center gap-2 w-full p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 font-bold text-xs cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" /> واتساب
          </a>
          <button
            type="button"
            onClick={onCopyLink}
            className="flex items-center gap-2 w-full p-2.5 rounded-xl bg-[#f7f4ed] dark:bg-zinc-700 text-[#064239] dark:text-zinc-100 font-bold text-xs cursor-pointer"
          >
            <Share2 className="w-4 h-4" /> نسخ الرابط
          </button>
          <a
            href={telegramUrl}
            {...EXTERNAL_LINK_PROPS}
            className="flex items-center gap-2 w-full p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 font-bold text-xs cursor-pointer"
          >
            <Send className="w-4 h-4" /> تيليغرام
          </a>
        </div>
      </div>
    </div>
  );
}

export default function PlaceDetailDrawer({
  place,
  onClose,
  onStartRouting,
  onSelectNeighborhood,
}: PlaceDetailDrawerProps) {
  const [copyStatus, setCopyStatus] = useState<"copied" | "error" | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showDescription, setShowDescription] = useState(false);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [closingPlaceId, setClosingPlaceId] = useState<number | null>(null);
  const localDay = useSyncExternalStore<number | null>(
    subscribeToLocalDay,
    () => new Date().getDay(),
    () => null,
  );
  const clearCopyTimer = useCallback(() => {
    if (copyTimerRef.current !== null) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCopyTimer, [clearCopyTimer]);

  if (!place) return null;

  const isClosing = closingPlaceId === place.id;
  const hasMedia = Boolean(place.media && place.media.length > 0);
  const activeMedia = hasMedia ? (place.media[activeMediaIndex] ?? null) : null;
  const displayImage =
    activeMedia?.url ||
    place.media?.find((m) => m.is_cover)?.url ||
    getPlaceholderUrl(place.category.slug);
  const allMedia: PlaceMediaItem[] = hasMedia
    ? place.media
    : [
        {
          id: 0,
          url: displayImage,
          type: "image",
          caption: place.title,
          is_cover: true,
        },
      ];

  const cleanMunicipality = (place.location?.municipality || "")
    .replace(MUNICIPALITY_PREFIX_REGEX, "")
    .trim();
  const cleanNeighborhood = (place.location?.neighborhood || "")
    .replace(NEIGHBORHOOD_PREFIX_REGEX, "")
    .trim();
  const specificStreet = formatCleanAddress(place.location, place.title);

  const hours: unknown = place.contact?.opening_hours;
  const formattedHours =
    localDay === null || !hasOpeningHours(hours)
      ? null
      : openingHoursForDay(hours, localDay);

  const locationShareUrl = buildLocationShareUrl(place);

  const handleClose = () => setClosingPlaceId(place.id);
  const handleAnimationEnd = (event: AnimationEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      event.animationName !== PLACE_CARD_EXIT_ANIMATION ||
      !isClosing
    ) {
      return;
    }
    setClosingPlaceId(null);
    onClose();
  };

  const handleCopyLink = async () => {
   clearCopyTimer();
    try {
      await navigator.clipboard.writeText(locationShareUrl);
      setCopyStatus("copied");
    } catch (err) {
      console.warn("Clipboard copy failed:", err);
      setCopyStatus("error");
    }
    setIsShareOpen(false);
   copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopyStatus(null);
    }, COPIED_TOAST_DURATION_MS);
  };

  return (
    <>
      <div
        className={`map-place-card z-50 bg-[#fdfbf7] dark:bg-zinc-900 shadow-2xl rounded-3xl border border-[#064239]/20 dark:border-white/10 flex flex-col overflow-hidden ${isClosing ? "map-place-card-closing" : ""}`}
        onAnimationEnd={handleAnimationEnd}
        role="region"
        aria-label={`تفاصيل ${place.title}`}
        dir="rtl"
      >
        <PlaceHeroMedia
          activeMedia={activeMedia}
          displayImage={displayImage}
          title={place.title}
          categorySlug={place.category.slug}
          onOpenLightbox={() => setLightboxIndex(activeMediaIndex)}
          onShare={() => setIsShareOpen(true)}
          onClose={handleClose}
        />

        {place.media && place.media.length > 1 && (
          <PlaceMediaThumbnails
            media={place.media}
            categorySlug={place.category.slug}
            activeIndex={activeMediaIndex}
            onSelectIndex={setActiveMediaIndex}
          />
        )}

        <div className="map-place-card-content p-3.5 sm:p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-lg font-black text-[#064239] dark:text-zinc-100 leading-tight">
                  {place.title}
                </h2>
              </div>
              {place.title_en && (
                <p className="text-[11px] font-medium text-zinc-400 truncate mt-0.5">
                  {place.title_en}
                </p>
              )}
            </div>
            {place.description && (
              <button
                type="button"
                onClick={() => setShowDescription((prev) => !prev)}
                className={`shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer select-none active:scale-95 ${
                  showDescription
                    ? "bg-[#064239] text-[#f7f4ed] shadow-xs"
                    : "bg-[#c8a76a]/15 text-[#846628] dark:bg-amber-950/50 dark:text-amber-300 hover:bg-[#c8a76a]/25"
                }`}
                title="عرض نبذة تعريفية عن المكان"
              >
                <Info className="w-3.5 h-3.5" />
                <span>نبذة</span>
                {place.is_verified && (
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                    aria-label="موثق رسمياً"
                  />
                )}
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-200 ${showDescription ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </div>

          {showDescription && place.description && (
            <div className="p-3 rounded-2xl bg-[#f7f4ed] dark:bg-zinc-800/80 border border-[#064239]/15 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed animate-in fade-in slide-in-from-top-1 duration-150">
              <p>{place.description}</p>
            </div>
          )}

          <div className="bg-[#f7f4ed] dark:bg-zinc-800/60 p-3 rounded-2xl border border-[#064239]/10 space-y-2">
            <div className="flex items-start gap-2 text-xs">
              <MapPin className="w-4 h-4 text-[#c8a76a] shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1 space-y-1">
                {specificStreet && (
                  <div className="font-bold text-zinc-800 dark:text-zinc-100 text-xs leading-snug">
                    {specificStreet}
                  </div>
                )}
                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                  {cleanNeighborhood && (
                    <button
                      type="button"
                      onClick={() => onSelectNeighborhood?.(cleanNeighborhood)}
                      className="font-bold px-2 py-0.5 rounded-md bg-[#064239]/10 hover:bg-[#064239]/20 text-[#064239] dark:text-emerald-300 transition-colors cursor-pointer"
                      title={`عرض كافة معالم حي ${cleanNeighborhood}`}
                    >
                      حي {cleanNeighborhood}
                    </button>
                  )}
                  {cleanMunicipality && (
                    <span className="font-medium text-zinc-500 dark:text-zinc-400">
                      - بلدية {cleanMunicipality}
                    </span>
                  )}
                  <span className="text-zinc-400 font-normal">• دمشق</span>
                </div>
              </div>
            </div>

            {formattedHours && (
              <div className="flex items-center gap-2 text-xs pt-2 border-t border-black/5 dark:border-white/5">
                <Clock className="w-4 h-4 text-[#064239] dark:text-emerald-400 shrink-0" />
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-bold text-emerald-700 dark:text-emerald-400">
                    دوام اليوم ({WEEKDAYS[localDay ?? 0]}):
                  </span>
                  <span className="text-zinc-600 dark:text-zinc-300 text-[11px]">
                    {formattedHours}
                  </span>
                </div>
              </div>
            )}
          </div>

          <PlaceContactList contact={place.contact} />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onStartRouting({
                  lat: place.location.latitude,
                  lon: place.location.longitude,
                  title: place.title,
                })
              }
              className="w-full py-2.5 px-3 rounded-xl bg-[#064239] hover:bg-[#04352e] text-[#f7f4ed] font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Navigation className="w-3.5 h-3.5 text-[#c8a76a]" />
              <span>الوصول إلى المكان</span>
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-0 inset-x-0 h-6 bg-gradient-to-t from-[#fdfbf7] dark:from-zinc-900 to-transparent z-20" />

        {copyStatus && (
          <div
            role={copyStatus === "error" ? "alert" : "status"}
           className={`absolute bottom-3 inset-x-4 p-2 rounded-xl text-xs font-bold text-center z-30 shadow-lg animate-in fade-in slide-in-from-bottom-2 ${
              copyStatus === "error"
                ? "bg-red-700 text-white"
                : "bg-[#064239] text-[#f7f4ed]"
            }`}
          >
            {copyStatus === "error"
             ? "تعذر نسخ الرابط تلقائياً."
              : "تم نسخ رابط المكان بنجاح!"}
          </div>
        )}

        {isShareOpen && (
          <PlaceShareDialog
            title={place.title}
            shareUrl={locationShareUrl}
            onClose={() => setIsShareOpen(false)}
            onCopyLink={handleCopyLink}
          />
        )}
      </div>

      {lightboxIndex !== null && (
        <PlaceMediaLightbox
          title={place.title}
          categorySlug={place.category.slug}
          media={allMedia}
          activeIndex={lightboxIndex}
          onChangeIndex={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}