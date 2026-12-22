// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import DashboardPage from './DashboardPage'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('shows how many places each category has and opens them filtered', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({
    places: { total: 70, visible: 68, hidden: 2, verified: 50, unverified: 20 },
    categories: [{ id: 9, slug: 'healthcare', name_ar: 'صحة', total: 62, subcategories: [{ id: 34, parent_id: null, name_ar: 'المستشفيات', total: 62 }] }],
    transit: { buses: 1, active_buses: 1, active_routes: 2 },
  }) }))
  const open = vi.fn()
  render(<DashboardPage onOpenPlaces={open} onOpenRoutes={() => {}} />)
  fireEvent.click(await screen.findByRole('button', { name: /المستشفيات.*62/ }))
  expect(open).toHaveBeenCalledWith({ category_id: '9', subcategory_id: '34' })
})
