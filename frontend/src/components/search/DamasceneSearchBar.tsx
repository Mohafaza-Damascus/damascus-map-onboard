'use client';

import { useState, useEffect, useRef, useMemo, type KeyboardEvent } from 'react';
import {
  Search,
  X,
  MapPin,
  Building2,
  Bus,
  Landmark,
  Navigation,
  Loader2,
  Route,
  Home,

} from 'lucide-react';
import { getCategoryIconEntry } from '@/lib/places/category-icons';
import {
  fetchSearchResults,
  type SearchCountsData,
  type SearchGroupedData,
  type SearchItemType,
  type SearchResultItem,
} from '@/services/search-api';
import { getHighlightMatchParts } from '@/lib/search/arabic-highlight';

export type { SearchItemType, SearchResultItem };

interface SearchBarProps {
  onSelectResult: (item: SearchResultItem) => void;
  placeholder?: string;
  activeCategorySlug?: string | null;
}

type FilterTabKey = 'all' | 'admin' | 'streets' | 'places' | 'buses';

interface FilterTabItem {
  key: FilterTabKey;
  label: string;
  count: number;
}

interface IconEntry {
  Icon: typeof MapPin;
  className: string;
}

interface BadgeConfig {
  label: string;
  className: string;
}

const MIN_QUERY_LENGTH = 2;
const SEARCH_DEBOUNCE_MS = 220;
const BADGE_BASE_CLASS = 'text-[10px] font-bold px-2 py-0.5 rounded-full';

const DEFAULT_PLACE_ICON: IconEntry = {
  Icon: Building2,
  className: 'w-4 h-4 text-[#064239] dark:text-emerald-400',
};

const TYPE_ICON_MAP: Partial<Record<SearchItemType, IconEntry>> = {
  municipality: { Icon: Landmark, className: 'w-4 h-4 text-[#c8a76a]' },
  neighborhood: { Icon: Home, className: 'w-4 h-4 text-[#3a6962]' },
  street: {
    Icon: Route,
    className: 'w-4 h-4 text-[#4338ca] dark:text-indigo-400',
  },
  area: { Icon: MapPin, className: 'w-4 h-4 text-[#c8a76a]' },
  bus: { Icon: Bus, className: 'w-4 h-4 text-[#3a6962]' },
};


const DEFAULT_BADGE: BadgeConfig = {
  label: 'منشأة',
  className:
    'bg-[#064239]/10 text-[#064239] dark:bg-emerald-950/50 dark:text-emerald-300 border border-[#064239]/15',
};

const TYPE_BADGE_MAP: Partial<Record<SearchItemType, BadgeConfig>> = {
  municipality: {
    label: 'بلدية',
    className:
      'bg-[#c8a76a]/20 text-[#8a6827] dark:bg-amber-950/60 dark:text-amber-300 border border-[#c8a76a]/30',
  },
  neighborhood: {
    label: 'حي',
    className:
      'bg-[#3a6962]/20 text-[#29514b] dark:bg-teal-950/60 dark:text-teal-300 border border-[#3a6962]/30',
  },
  street: {
    label: 'شارع',
    className:
      'bg-indigo-500/15 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-500/25',
  },
  bus: {
    label: 'خط باص',
    className:
      'bg-[#3a6962]/15 text-[#3a6962] dark:bg-teal-950/50 dark:text-teal-300 border border-[#3a6962]/20',
  },
};

function getResultIcon(item: SearchResultItem) {
  const typeEntry = Object.prototype.hasOwnProperty.call(TYPE_ICON_MAP, item.type)
    ? TYPE_ICON_MAP[item.type]
    : undefined;
  const categoryEntry = getCategoryIconEntry(item.category_slug);
  const { Icon, className } = typeEntry ?? categoryEntry ?? DEFAULT_PLACE_ICON;

  return <Icon className={className} />;
}

function getResultBadge(item: SearchResultItem) {
  const badge =
    (Object.prototype.hasOwnProperty.call(TYPE_BADGE_MAP, item.type)
      ? TYPE_BADGE_MAP[item.type]
      : undefined) ?? DEFAULT_BADGE;

  return (
    <span className={`${BADGE_BASE_CLASS} ${badge.className}`}>
      {badge.label}
    </span>
  );
}

/**
 * دالة ذكية آمنة لإبراز الكلمات دون كسر اتصال الحروف العربية المتصلة (Ligature-Safe Highlighter)
 */
function renderHighlightedText(text: string, query: string) {
  const parts = getHighlightMatchParts(text, query);
  if (!parts) return text;

  const { before, match, after, connectsLeft, connectsRight, isMidWord } = parts;
  const leftJoiner = connectsLeft ? '\u200D' : '';
  const rightJoiner = connectsRight ? '\u200D' : '';

  return (
    <>
      {before}
      {leftJoiner}
      <span
        className={`text-[#064239] dark:text-emerald-300 font-extrabold bg-[#c8a76a]/25 dark:bg-amber-900/40 rounded-xs ${
          isMidWord ? 'px-0 mx-0 inline' : 'px-0.5'
        }`}
      >
        {leftJoiner}
        {match}
        {rightJoiner}
      </span>
      {rightJoiner}
      {after}
    </>
  );
}

interface SearchResultsPanelProps {
  query: string;
  filterTabs: FilterTabItem[];
  activeTab: FilterTabKey;
  filteredResults: SearchResultItem[];
  selectedIndex: number;
  onSelectTab: (tab: FilterTabKey) => void;
  onHighlightIndex: (index: number) => void;
  onSelectItem: (item: SearchResultItem) => void;
}

function SearchResultsPanel({
  query,
  filterTabs,
  activeTab,
  filteredResults,
  selectedIndex,
  onSelectTab,
  onHighlightIndex,
  onSelectItem,
}: SearchResultsPanelProps) {
  return (
    <div
      id="map-search-panel"
    className="w-full bg-[#fdfbf7] dark:bg-zinc-900 rounded-2xl shadow-2xl border border-[#064239]/15 overflow-hidden max-h-[65vh] flex flex-col animate-in fade-in slide-in-from-top-2 duration-200"
      dir="rtl"
    >
      {/* تبويبات تصفية النتائج */}
      <div
        onWheel={(e) => {
          if (
            e.currentTarget.scrollWidth > e.currentTarget.clientWidth &&
            e.deltaY !== 0
          ) {
            e.currentTarget.scrollLeft -= e.deltaY;
          }
        }}
        className="search-tabs-scroll flex items-center gap-1 p-2 border-b border-[#064239]/10 bg-[#f7f4ed]/90 dark:bg-zinc-800/80 overflow-x-auto touch-pan-x shrink-0"
      >
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => onSelectTab(tab.key)}
            className={`flex-1 min-w-fit px-1.5 py-1 rounded-lg text-[11px] font-bold text-center transition-all cursor-pointer whitespace-nowrap ${
              activeTab === tab.key
                ? 'bg-[#064239] text-white shadow-xs'
                : 'bg-white/70 dark:bg-zinc-700/60 text-zinc-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-700'
            }`}
          >
            {tab.label} ({tab.count})
          </button>
        ))}
      </div>

      {/* عناصر النتائج */}
      <div className="search-results-scroll sm:p-2 space-y-1 overflow-y-auto overscroll-contain flex-1">
        {filteredResults.map((item, idx) => {
          const isSelected = selectedIndex === idx;

          return (
            <button
              key={`${item.type}-${item.id}-${idx}`}
              type="button"
              onClick={() => onSelectItem(item)}
              onMouseEnter={() => onHighlightIndex(idx)}
              className={`w-full flex items-center justify-between p-2.5 sm:p-3 rounded-xl transition-all text-right cursor-pointer group min-h-[44px] ${
                isSelected
                  ? 'bg-[#ede5d3] dark:bg-zinc-800 shadow-xs ring-1 ring-[#064239]/20'
                  : 'hover:bg-[#f3eddf]/70 dark:hover:bg-zinc-800/60'
              }`}
            >
              <div className="flex flex-1 items-center gap-2.5 sm:gap-3 min-w-0">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white dark:bg-zinc-800 border border-black/5 flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                  {getResultIcon(item)}
                </div>

                <div className="min-w-0">
                  <h4 className="text-sm font-extrabold text-[#064239] dark:text-zinc-100 group-hover:text-[#04352e] dark:group-hover:text-emerald-300 whitespace-normal break-words">
                    {renderHighlightedText(item.title, query)}
                  </h4>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 font-medium mt-0.5 whitespace-normal break-words">
                    {item.subtitle}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pr-2">
                {getResultBadge(item)}
                <Navigation className="w-3.5 h-3.5 text-zinc-300 dark:text-zinc-600 group-hover:text-[#064239] dark:group-hover:text-emerald-400 transition-colors" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SearchEmptyState({ query }: { query: string }) {
  return (
    <div
      id="map-search-panel"
      dir="rtl"
   className="w-full bg-[#fdfbf7] dark:bg-zinc-900 rounded-2xl shadow-2xl border border-[#064239]/15 px-4 py-3 text-right text-sm font-medium leading-7 text-[#064239] dark:text-zinc-200 whitespace-normal break-words animate-in fade-in slide-in-from-top-2 duration-200"
     
    >
      لم يتم العثور على نتائج تطابق &quot;{query}&quot; في دمشق
    </div>
  );
}

export default function DamasceneSearchBar({
  onSelectResult,
  placeholder,
  activeCategorySlug,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [grouped, setGrouped] = useState<SearchGroupedData>({});
  const [counts, setCounts] = useState<SearchCountsData>({ all: 0 });
  const [activeTab, setActiveTab] = useState<FilterTabKey>('all');
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isSearchOpen) inputRef.current?.focus();
  }, [isSearchOpen]);

  // إغلاق القائمة عند النقر خارجها
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setIsSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // بحث فوري متجاوب مع تأخير خفيف (Debounce 220ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (!isSearchOpen || trimmed.length < MIN_QUERY_LENGTH) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const data = await fetchSearchResults(
          trimmed,
          activeCategorySlug,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (data) {
          setResults(data.results);
          setGrouped(data.grouped);
          setCounts(data.counts);
          const nextAdminCount =
            (data.counts.municipalities || 0) +
            (data.counts.neighborhoods || 0);
          const nextTabCounts: Record<FilterTabKey, number> = {
            all: data.results.length,
            admin: nextAdminCount,
            streets: data.counts.streets || 0,
            places: data.counts.places || 0,
            buses: data.counts.buses || 0,
          };
          setActiveTab((prev) =>
            prev !== 'all' && nextTabCounts[prev] === 0 ? 'all' : prev,
          );
          setSelectedIndex(-1);
          setIsOpen(true);
          } else {
          setResults([]);
          setGrouped({});
          setCounts({ all: 0 });
          setActiveTab('all');
          setSelectedIndex(-1);
          setIsOpen(false)
        }
      } catch (e: unknown) {
        if (!(e instanceof Error && e.name === 'AbortError')) {
          console.error('Search request failed:', e);
          if (!controller.signal.aborted) {
            setResults([]);
            setGrouped({});
            setCounts({ all: 0 });
            setActiveTab('all');
            setSelectedIndex(-1);
            setIsOpen(false);
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
 }, [query, activeCategorySlug, isSearchOpen]);

  // تصفية النتائج بحسب التبويب النشط
  const filteredResults = useMemo(() => {
    switch (activeTab) {
      case 'admin':
        return [
          ...(grouped.municipalities || []),
          ...(grouped.neighborhoods || []),
        ];
      case 'streets':
        return grouped.streets || [];
      case 'places':
        return grouped.places || [];
      case 'buses':
        return grouped.buses || [];
      default:
        return results;
    }
  }, [activeTab, results, grouped]);

  const hasMinQuery = query.trim().length >= MIN_QUERY_LENGTH;
  const adminCount = (counts.municipalities || 0) + (counts.neighborhoods || 0);
  const allTabs: FilterTabItem[] = [
    { key: 'all', label: 'الكل', count: results.length },
    { key: 'admin', label: 'البلديات والأحياء', count: adminCount },
    { key: 'streets', label: 'الشوارع', count: counts.streets || 0 },
    { key: 'places', label: 'المنشآت', count: counts.places || 0 },
    { key: 'buses', label: 'خطوط الباص', count: counts.buses || 0 },
  ];
  const filterTabs = allTabs.filter((tab) => tab.key === 'all' || tab.count > 0);
  const showResultsPanel = isSearchOpen && isOpen && results.length > 0;
  const showEmptyState =
    isSearchOpen && isOpen && hasMinQuery && results.length === 0 && !loading;

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    if (nextQuery.trim().length < MIN_QUERY_LENGTH) {
      setResults([]);
      setGrouped({});
      setCounts({ all: 0 });
      setActiveTab('all');
      setLoading(false);
      setSelectedIndex(-1);
    }
  };

  const handleToggleSearch = () => {
    if (isSearchOpen) {
      setIsSearchOpen(false);
      setIsOpen(false);
      return;
    }
    setIsSearchOpen(true);
    setIsOpen(hasMinQuery);
  };

  const handleSelect = (item: SearchResultItem) => {
    setIsOpen(false);
    setIsSearchOpen(false);
    searchButtonRef.current?.focus();
    onSelectResult(item);
  };

  const handleSelectTab = (tabKey: FilterTabKey) => {
    setActiveTab(tabKey);
    setSelectedIndex(-1);
  };

  const handleContainerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setIsSearchOpen(false);
      setIsOpen(false);
      searchButtonRef.current?.focus();
    }
  };

  // التحكم عبر لوحة المفاتيح
  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || filteredResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev < filteredResults.length - 1 ? prev + 1 : 0,
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev > 0 ? prev - 1 : filteredResults.length - 1,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const targetItem =
        selectedIndex >= 0 && selectedIndex < filteredResults.length
          ? filteredResults[selectedIndex]
          : filteredResults[0];
      if (targetItem) handleSelect(targetItem);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div
      ref={searchContainerRef}
      dir="rtl"
      className="relative z-[100] flex items-center shrink-0"
      onKeyDown={handleContainerKeyDown}
    >
      {/* Search Icon - داخل الناف بار */}
      <button
        ref={searchButtonRef}
        type="button"
        onClick={handleToggleSearch}
        aria-label={isSearchOpen ? 'إغلاق البحث' : 'بحث'}
        aria-expanded={isSearchOpen}
        className="flex size-10 sm:size-11 shrink-0 items-center justify-center rounded-full bg-[#fdfbf7] border border-[#064239] text-[#064239] cursor-pointer"
      >
        {isSearchOpen ? (
          <X className="w-5 h-5" />
        ) : (
          <Search className="w-5 h-5" />
        )}
      </button>

      {/* Search Input - يظهر تحت الناف بار */}
      {isSearchOpen && (
        <div className="map-search-below">
          <div className="relative flex items-center w-full h-11 rounded-full bg-[#fdfbf7] dark:bg-zinc-900 border border-[#064239] shadow-lg overflow-hidden">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={handleInputKeyDown}
              onFocus={() => {
                if (results.length > 0) setIsOpen(true);
              }}
              placeholder={placeholder || 'ابحث في دمشق'}
              aria-label="البحث في دمشق"
              dir="rtl"
              tabIndex={0}
              className="h-full w-full min-w-0 bg-transparent pr-9 pl-10 text-sm font-semibold text-[#064239] dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
            />

            {loading && (
              <Loader2 className="absolute left-4 w-4 h-4 animate-spin text-[#064239]" />
            )}
          </div>
       

      {/* قائمة النتائج المنسدلة */}
      {showResultsPanel && (
        <SearchResultsPanel
          query={query}
          filterTabs={filterTabs}
          activeTab={activeTab}
          filteredResults={filteredResults}
          selectedIndex={selectedIndex}
          onSelectTab={handleSelectTab}
          onHighlightIndex={setSelectedIndex}
          onSelectItem={handleSelect}
        />
      )}

      {/* حالة عدم وجود نتائج */}
      {showEmptyState && <SearchEmptyState query={query} />}
       </div>
      )}
    </div>
  );
}