import { API_URL } from './config'
import type {
  CalculatedRoute,
  Direction,
  LngLat,
  MapRoute,
  RouteCreatePayload,
  RouteSummary,
  RouteUpdatePayload,
  BusSummary,
  BusRouteVersion,
} from './types'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })

  if (!res.ok) {
    const body = await res.json().catch(() => null)
        const validationErrors = body?.errors
      ? Object.values(body.errors).flat().join(', ')
      : ''

    const message =
      validationErrors ||
      body?.message ||
      body?.detail

    throw new Error(
      typeof message === 'string' && message
        ? message
        : `HTTP ${res.status}`,
    )
  }

  return res.json() as Promise<T>
}

export const getRoutes = async (): Promise<RouteSummary[]> => {
  const response = await request<{ data: RouteSummary[] }>('/admin/routes')

  return response.data
}
/**
 * جلب جميع الباصات، النشطة وغير النشطة.
 */
export const getBuses = async (): Promise<BusSummary[]> => {
  const response = await request<{ data: BusSummary[] }>('/admin/routes')

  return response.data
}

/**
 * جلب جميع إصدارات مسارات باص معين حسب الاتجاه.
 */
export const getBusRouteVersions = async (
  busId: number,
  direction: Direction,
): Promise<BusRouteVersion[]> => {
  const response = await request<{ data: BusRouteVersion[] }>(
    `/admin/routes/buses/${busId}/routes?direction=${encodeURIComponent(direction)}`,
  )

  return response.data
}

/**
 * تفعيل أو تعطيل إصدار معين.
 */
export const updateBusRouteStatus = (
  routeId: number,
  isActive: boolean,
) =>
  request<{
    message: string
    bus_id: number
    bus_is_active: boolean
    route_id: number
    direction: Direction
    version: number
    is_active: boolean
  }>(`/admin/routes/${routeId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({
      is_active: isActive,
    }),
  })
export const getMapRoutes = async (): Promise<MapRoute[]> => {
  const response = await request<{ data: MapRoute[] }>('/admin/routes/map')

  return response.data
}
export const calculateRoute = (points: LngLat[]) =>
  request<CalculatedRoute>('/admin/routes/brouter-waypoints', {
    method: 'POST',
    body: JSON.stringify({
      waypoints: points.map(([lon, lat]) => ({ lon, lat })),
    }),
  })

export const createRoute = (payload: RouteCreatePayload) =>
  request<{ id: number; bus_id: number; route_name: string; version: number }>(
    '/admin/routes',
    {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        waypoints: payload.waypoints.map(([lon, lat]) => ({ lon, lat })),
      }),
    },
  )


export const addDirectionToBus = (
  busId: number,
  payload: {
    direction: Direction
    start_point: string
    end_point: string
    waypoints: LngLat[]
  },
) =>
  request<{
    id: number
    bus_id: number
    route_name: string
    version: number
    direction: Direction
  }>(`/admin/routes/buses/${busId}/routes`, {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      waypoints: payload.waypoints.map(([lon, lat]) => ({ lon, lat })),
    }),
  })


export const updateRoute = (id: number, payload: RouteUpdatePayload) =>
  request<{ id: number; bus_id: number; route_name: string; version: number }>(
    `/admin/routes/${id}`,
    {
      method: 'PUT',
      body: JSON.stringify({
        ...payload,
        waypoints: payload.waypoints.map(([lon, lat]) => ({ lon, lat })),
      }),
    },
  )

// تعديل الأجرة فقط، بدون إعادة حساب المسار ولا إنشاء إصدار جديد
export const updateFare = (routeId: number, price: number) =>
  request<{ message: string }>(`/admin/routes/${routeId}`, {
    method: 'PUT',
    body: JSON.stringify({ price }),
  })

export const deleteRoute = (id: number) =>
  request<{ id: number; bus_id: number; deleted: boolean; is_active: boolean }>(
    `/admin/routes/${id}`,
    {
      method: 'DELETE',
    },
  )

export const deleteBus = (busId: number) =>
  request<{ id: number; deleted: boolean; is_active: boolean }>(
    `/admin/routes/buses/${busId}`,
    {
      method: 'DELETE',
    },
  )
