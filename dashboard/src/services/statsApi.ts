import { API_URL } from '../config'

export type CategoryStats = {
  id: number
  slug: string
  name_ar: string
  total: number
  subcategories: { id: number; parent_id: number | null; name_ar: string; total: number }[]
}

export type Stats = {
  places: { total: number; visible: number; hidden: number; verified: number; unverified: number }
  categories: CategoryStats[]
  transit: { buses: number; active_buses: number; active_routes: number }
}

export async function getStats(signal?: AbortSignal): Promise<Stats> {
  const response = await fetch(`${API_URL}/admin/stats`, { signal, cache: 'no-store' })
  if (!response.ok) throw new Error('تعذر تحميل الإحصائيات.')
  return response.json()
}
