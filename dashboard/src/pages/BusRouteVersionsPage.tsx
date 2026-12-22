
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRightIcon } from '@phosphor-icons/react'
import * as maplibregl from 'maplibre-gl'
import {
  getBusRouteVersions,
  updateBusRouteStatus,
} from '../api'
import { setSourceData } from '../map/setup'
import { useRoutesMap } from '../hooks/useRoutesMap'
import type { BusRouteVersion, Direction } from '../types'

type Props = {
  busId: number
  direction: Direction
  onBack: () => void
}

export default function BusRouteVersionsPage({
  busId,
  direction,
  onBack,
}: Props) {
  const mapRef = useRef<maplibregl.Map | null>(null)

  const [routes, setRoutes] = useState<BusRouteVersion[]>([])
  const [visibleIds, setVisibleIds] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  const onMapClick = useCallback(() => {}, [])
  const { mapEl, ready } = useRoutesMap(mapRef, onMapClick)

  const loadVersions = useCallback(async () => {
    if (!busId || !Number.isInteger(busId)) {
      setError('رقم الباص غير صالح.')
      setLoading(false)
      return
    }

    try {
      setError('')
      const data = await getBusRouteVersions(busId, direction)

      setRoutes(data)
      setVisibleIds(data.map((route) => route.id))
    } catch (e) {
      console.error('Failed to load route versions:', e)
      setError(e instanceof Error ? e.message : 'تعذر تحميل إصدارات المسار')
    } finally {
      setLoading(false)
    }
  }, [busId, direction])

  useEffect(() => {
    setLoading(true)
    loadVersions()
  }, [loadVersions])

  // عرض الإصدارات المحددة فقط على الخريطة.
  useEffect(() => {
    if (!ready) return

    const features = routes
      .filter(
        (route) =>
          visibleIds.includes(route.id) &&
          route.geometry?.type === 'LineString',
      )
      .map((route) => ({
        type: 'Feature' as const,
        properties: {
          id: route.id,
          route_name: `${route.route_name} - إصدار ${route.version}`,
          color: route.color,
        },
        geometry: route.geometry,
      }))

    setSourceData(mapRef.current, 'routes', {
      type: 'FeatureCollection',
      features,
    })
  }, [routes, visibleIds, ready])

  const toggleVisibility = (routeId: number) => {
    setVisibleIds((current) =>
      current.includes(routeId)
        ? current.filter((id) => id !== routeId)
        : [...current, routeId],
    )
  }

  const handleStatusChange = async (route: BusRouteVersion) => {
    const nextStatus = !route.is_active

    try {
      setUpdatingId(route.id)
      setError('')

      await updateBusRouteStatus(route.id, nextStatus)

      // تحديث الحالة محلياً.
      setRoutes((current) =>
        current.map((item) => {
          if (item.id === route.id) {
            return { ...item, is_active: nextStatus }
          }

          // عند التفعيل، باقي إصدارات الاتجاه تصبح غير نشطة.
          if (nextStatus && item.direction === route.direction) {
            return { ...item, is_active: false }
          }

          return item
        }),
      )
    } catch (e) {
      console.error('Failed to update route status:', e)
      setError(e instanceof Error ? e.message : 'تعذر تحديث حالة الإصدار')
    } finally {
      setUpdatingId(null)
    }
  }

  const activeRoute = routes.find((route) => route.is_active)

  return (
    <section className="bus-versions-page">
      <div className="bus-versions-header">
        <div>
          <button
            type="button"
            className="bus-versions-back"
            onClick={onBack}
          >
            <ArrowRightIcon weight="bold" aria-hidden="true" /> العودة إلى الباصات
          </button>

          <h2>
            {routes[0]?.route_name ?? 'إصدارات المسار'}
          </h2>

          <p>
            اتجاه {direction} · {routes.length} إصدار
          </p>
        </div>

        <div className="bus-versions-summary">
          {activeRoute ? (
            <span className="bus-status active">
              الإصدار النشط: {activeRoute.version}
            </span>
          ) : (
            <span className="bus-status inactive">
              لا يوجد إصدار نشط
            </span>
          )}
        </div>
      </div>

      {error && <p className="routes-editor-error">{error}</p>}

      <div className="bus-versions-layout">
        <div className="bus-versions-map" ref={mapEl} />

        <aside className="bus-versions-panel">
          <h3>إصدارات المسار</h3>

          {loading && (
            <p className="buses-message">جاري تحميل الإصدارات...</p>
          )}

          {!loading && routes.length === 0 && !error && (
            <p className="buses-message">
              لا توجد إصدارات لهذا الاتجاه.
            </p>
          )}

          {routes.map((route) => {
            const visible = visibleIds.includes(route.id)

            return (
              <article
                key={route.id}
                className={`version-card ${
                  route.is_active ? 'version-card-active' : ''
                }`}
              >
                <div className="version-card-heading">
                  <span
                    className="route-color"
                    style={{ backgroundColor: route.color }}
                  />

                  <div className="version-card-title">
                    <strong>الإصدار {route.version}</strong>
                    <small>
                      {route.start_point} ← {route.end_point}
                    </small>
                  </div>
                </div>

                <div className="version-card-status">
                  <span
                    className={`bus-status ${
                      route.is_active ? 'active' : 'inactive'
                    }`}
                  >
                    {route.is_active ? 'نشط' : 'غير نشط'}
                  </span>

                  {route.is_active && (
                    <small>الإصدار المعتمد حالياً</small>
                  )}
                </div>

                <div className="version-card-actions">
                  <button
                    type="button"
                    className={visible ? 'visibility-on' : ''}
                    onClick={() => toggleVisibility(route.id)}
                  >
                    {visible ? 'إخفاء من الخريطة' : 'إظهار على الخريطة'}
                  </button>

                  <button
                    type="button"
                    className={route.is_active ? 'deactivate-button' : 'activate-button'}
                    disabled={updatingId !== null}
                    onClick={() => handleStatusChange(route)}
                  >
                    {updatingId === route.id
                      ? 'جاري التحديث...'
                      : route.is_active
                        ? 'تعطيل الإصدار'
                        : 'تفعيل الإصدار'}
                  </button>
                </div>
              </article>
            )
          })}
        </aside>
      </div>
    </section>
  )
}
