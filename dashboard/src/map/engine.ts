import { setRTLTextPlugin, getRTLTextPluginStatus, setWorkerUrl } from 'maplibre-gl'
// ?worker&url بتخلي Vite يبني ملف الـ worker مع المشروع. بدونها الخريطة بتطلع فاضية بعد النشر.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(new URL(workerUrl, window.location.origin).href)

// وصل الأحرف العربية واتجاهها على الخريطة
if (getRTLTextPluginStatus() === 'unavailable') {
  setRTLTextPlugin(`${window.location.origin}/mapbox-gl-rtl-text.min.js`, false).catch((e) =>
    console.warn('RTL plugin:', e),
  )
}
