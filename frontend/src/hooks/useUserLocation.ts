"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Marker, type Map as MapLibreMap } from "maplibre-gl";

export type UserLocation = {
  lat: number;
  lon: number;
  accuracy: number;
  timestamp: number;
};

export type LocationStatus =
  | "idle"
  | "loading"
  | "live"
  | "stale"
  | "denied"
  | "unavailable";

type WaitingLocation = {
  resolve: (value: UserLocation) => void;
  reject: (error: Error) => void;
  timer: number;
};

const GEO_ERROR_PERMISSION_DENIED = 1;
const GEO_ERROR_TIMEOUT = 3;

const GEOLOCATION_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 5000,
  timeout: 30000,
};

const FOREGROUND_REFRESH_OPTIONS: PositionOptions = {
  ...GEOLOCATION_OPTIONS,
  maximumAge: 0,
  timeout: 10000,
};
const STALE_FIX_AGE_MS = 60_000;
const COARSE_ACCURACY_METERS = 100;
const WORSE_ACCURACY_RATIO = 2;
function isGeolocationSupported() {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    Boolean(navigator.geolocation)
  );
}

function clearWaiting(
  waiting: Set<WaitingLocation>,
  action: (request: WaitingLocation) => void,
) {
  for (const request of waiting) {
    window.clearTimeout(request.timer);
    action(request);
  }
  waiting.clear();
}

export function useUserLocation(map: MapLibreMap | null) {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [message, setMessage] = useState("");
  const [trackingEnabled, setTrackingEnabled] = useState(false);
  const [cameraFollowing, setCameraFollowing] = useState(false);

  const watchId = useRef<number | null>(null);
  const generation = useRef(0);
  const latest = useRef<UserLocation | null>(null);
  const marker = useRef<Marker | null>(null);
  const following = useRef(false);
  const waiting = useRef(new Set<WaitingLocation>());

  const stopWatch = useCallback(() => {
    generation.current++;
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
  }, []);

  const stopFollowing = useCallback(() => {
    following.current = false;
    setCameraFollowing(false);
  }, []);

  const rejectWaiting = useCallback((reason: string) => {
    clearWaiting(waiting.current, (request) =>
      request.reject(new Error(reason)),
    );
  }, []);

  const updateMarker = useCallback(
    (value: UserLocation, stale = false) => {
      if (!map) return;

      if (!marker.current) {
        const dot = document.createElement("div");
        dot.className = "user-location-dot";
        dot.setAttribute("role", "img");
        marker.current = new Marker({ element: dot })
          .setLngLat([value.lon, value.lat])
          .addTo(map);
      } else {
        marker.current.setLngLat([value.lon, value.lat]);
      }

      const dot = marker.current.getElement();
      dot.style.backgroundColor = stale ? "#9ca3af" : "#2563eb";
      dot.style.boxShadow = stale ? "0 0 0 5px rgba(156,163,175,.15)" : "";
      dot.title = stale
        ? "آخر موقع معروف — قد لا يكون حديثًا"
        : "موقعك الحالي";
      dot.setAttribute("aria-label", dot.title);
    },
    [map],
  );

  const acceptPosition = useCallback(
    (position: GeolocationPosition) => {
      const value: UserLocation = {
        lat: position.coords.latitude,
        lon: position.coords.longitude,
        accuracy: position.coords.accuracy,
        timestamp: position.timestamp || Date.now(),
      };

const prev = latest.current;
      const isMuchWorseRecentFix =
        prev !== null &&
        value.timestamp - prev.timestamp < STALE_FIX_AGE_MS &&
      value.accuracy > COARSE_ACCURACY_METERS &&
       value.accuracy > prev.accuracy * WORSE_ACCURACY_RATIO;
      if (isMuchWorseRecentFix) return;

      latest.current = value;
      setLocation(value);
      setStatus("live");
      setMessage("");
      updateMarker(value);
      clearWaiting(waiting.current, (request) => request.resolve(value));

      if (following.current && map) {
        map.easeTo({ center: [value.lon, value.lat] });
      }
    },
    [map, updateMarker],
  );

  const handleError = useCallback(
    (error: GeolocationPositionError) => {
      if (error.code === GEO_ERROR_TIMEOUT && latest.current) return;

      stopWatch();
      setTrackingEnabled(false);
      const lastPosition = latest.current;
      latest.current = null;

      const isPermissionDenied = error.code === GEO_ERROR_PERMISSION_DENIED;
      const detail = isPermissionDenied
        ? "إذن الموقع مرفوض. فعّله من إعدادات المتصفح ثم اضغط تحديد موقعي."
        : "خدمة الموقع غير متاحة. فعّلها على الجهاز ثم اضغط تحديد موقعي.";

      setMessage(detail);
      if (isPermissionDenied) {
        setStatus("denied");
        stopFollowing();
      } else {
        setStatus("unavailable");
      }

      if (lastPosition) updateMarker(lastPosition, true);
      rejectWaiting(detail);
    },
    [rejectWaiting, stopFollowing, stopWatch, updateMarker],
  );

  const startWatch = useCallback(
    (restart = false) => {
      if (restart && watchId.current !== null) {
        stopWatch();
      }
      if (watchId.current !== null || !isGeolocationSupported()) return;

      const currentGeneration = ++generation.current;
      setTrackingEnabled(true);
      setStatus("loading");
      setMessage("");
      watchId.current = navigator.geolocation.watchPosition(
        (position) => {
          if (generation.current === currentGeneration) {
            acceptPosition(position);
          }
        },
        (error) => {
          if (generation.current === currentGeneration) {
            handleError(error);
          }
        },
        GEOLOCATION_OPTIONS,
      );
    },
    [acceptPosition, handleError, stopWatch],
  );

  useEffect(() => {
    if (!map || !isGeolocationSupported()) return;

    startWatch();

    const onVisible = () => {
      if (document.visibilityState !== "visible" || !latest.current) return;
      const currentGeneration = generation.current;

      navigator.geolocation.getCurrentPosition(
        (position) => {
          if (generation.current === currentGeneration) {
            acceptPosition(position);
          }
        },
        (error) => {
          if (
            generation.current === currentGeneration &&
            error.code !== GEO_ERROR_TIMEOUT
          ) {
            handleError(error);
          }
        },
        FOREGROUND_REFRESH_OPTIONS,
      );
    };

    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [acceptPosition, handleError, map, startWatch]);

  const requestFreshPosition = useCallback(
    (retry = false) =>
      new Promise<UserLocation>((resolve, reject) => {
        if (!isGeolocationSupported()) {
          const error = new Error(
            "تحديد الموقع يحتاج اتصال HTTPS ومتصفحًا يدعم GPS.",
          );
          setMessage(error.message);
          setStatus("unavailable");
          reject(error);
          return;
        }

        const current = latest.current;
        if (current) {
          resolve(current);
          return;
        }

        if (!retry && (status === "denied" || status === "unavailable")) {
          reject(
            new Error(message || "فعّل خدمة الموقع ثم اضغط تحديد موقعي."),
          );
          return;
        }

        startWatch();
        const request: WaitingLocation = { resolve, reject, timer: 0 };
        request.timer = window.setTimeout(() => {
          waiting.current.delete(request);
          reject(
            new Error(
              "تعذر تحديد الموقع. فعّل خدمة الموقع ثم اضغط تحديد موقعي.",
            ),
          );
        }, GEOLOCATION_OPTIONS.timeout);
        waiting.current.add(request);
      }),
    [message, startWatch, status],
  );

  const locateAndFollow = useCallback(async () => {
    following.current = true;
    setCameraFollowing(true);
    const retry = !latest.current;
    if (retry) startWatch(true);
    const value = await requestFreshPosition(retry);
    map?.flyTo({
      center: [value.lon, value.lat],
      zoom: Math.max(map.getZoom(), 15),
    });
  }, [map, requestFreshPosition, startWatch]);

  useEffect(
    () => () => {
      stopWatch();
      rejectWaiting("تم إيقاف متابعة الموقع.");
      marker.current?.remove();
      marker.current = null;
    },
    [rejectWaiting, stopWatch],
  );

  return {
    location,
    status,
    message,
    trackingEnabled,
    cameraFollowing,
    locateAndFollow,
    requestFreshPosition,
    stopFollowing,
  };
}