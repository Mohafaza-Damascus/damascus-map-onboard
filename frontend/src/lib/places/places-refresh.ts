/** Poll only while visible; retry immediately on focus, visibility and reconnect. */
export const PLACES_REFRESH_MS = 15_000;

export type PlacesWatcherPage = Pick<
  Document,
  'hidden' | 'addEventListener' | 'removeEventListener'
>;
export type PlacesWatcherEvents = Pick<
  Window,
  'addEventListener' | 'removeEventListener'
>;
export type PlacesWatcherTimers = Pick<
  typeof globalThis,
  'setInterval' | 'clearInterval'
>;

const VISIBILITY_EVENT = 'visibilitychange';
const WINDOW_REFRESH_EVENTS = ['focus', 'online'] as const;

export function watchPlaces(
  refresh: () => Promise<void>,
  page: PlacesWatcherPage = document,
  events: PlacesWatcherEvents = window,
  timers: PlacesWatcherTimers = globalThis,
): () => void {
  let busy = false;
  let stopped = false;

  const tick = async () => {
    if (page.hidden || busy || stopped) return;
    busy = true;
    try {
      await refresh();
    } finally {
      busy = false;
    }
  };

  const triggerRefresh = () => {
    void tick();
  };

  const interval = timers.setInterval(triggerRefresh, PLACES_REFRESH_MS);
  page.addEventListener(VISIBILITY_EVENT, triggerRefresh);
  for (const eventName of WINDOW_REFRESH_EVENTS) {
    events.addEventListener(eventName, triggerRefresh);
  }

  return () => {
    if (stopped) return;
    stopped = true;
    timers.clearInterval(interval);
    page.removeEventListener(VISIBILITY_EVENT, triggerRefresh);
    for (const eventName of WINDOW_REFRESH_EVENTS) {
      events.removeEventListener(eventName, triggerRefresh);
    }
  };
}