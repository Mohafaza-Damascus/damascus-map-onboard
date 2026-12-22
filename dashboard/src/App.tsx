import { useEffect, useState } from 'react'

import './App.css'
import './places.css'
import './submission.css'

import PlaceSubmissionPage from './pages/PlaceSubmissionPage'
import PlacesExplorerPage from './pages/PlacesExplorerPage'
import EditPlacePage from './pages/EditPlacePage'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import FaresPage from './pages/FaresPage'
import RoutesListPage from './pages/RoutesListPage'
import RoutesMapPage from './pages/RoutesMapPage'
import BusRouteVersionsPage from './pages/BusRouteVersionsPage'

import Sidebar from './components/Sidebar'

import type { Page, BusSummary, Direction } from './types'

const paths: Record<Page, string> = {
  home: '/',
  dashboard: '/admin',
  routes: '/admin/routes',
  'routes-map': '/admin/routes/map',
  'routes-new': '/admin/routes/new',
  'routes-versions': '/admin/routes/versions',
  places: '/admin/places',
  'places-new': '/admin/places/new',
  'places-edit': '/admin/places/edit',
  fares: '/admin/fares',
}

const titles: Partial<Record<Page, string>> = {
  dashboard: 'لوحة التحكم',
  places: 'الأماكن',
  'places-edit': 'الأماكن',
  routes: 'خطوط النقل',
  'routes-versions': 'خطوط النقل',
  'routes-map': 'المسارات',
  'routes-new': 'المسارات',
  fares: 'الأجور',
}

const currentPage = (): Page => {
  const pathname = window.location.pathname.replace(/\/$/, '') || '/'

  return (
    (Object.entries(paths).find(
      ([, path]) => path === pathname,
    )?.[0] as Page) ?? 'dashboard'
  )
}

function App() {
  const [page, setPage] = useState<Page>(currentPage)

  const navigate = (next: Page) => {
    window.history.pushState({}, '', paths[next])
    setPage(next)
  }

  const openPlaces = (filters: Record<string, string>) => {
    const query = new URLSearchParams(filters).toString()
    window.history.pushState({}, '', query ? `${paths.places}?${query}` : paths.places)
    setPage('places')
  }

  const openBusVersions = (
    bus: BusSummary,
    direction: Direction,
  ) => {
    const url = `${paths['routes-versions']}?busId=${bus.id}&direction=${encodeURIComponent(direction)}`

    window.history.pushState({}, '', url)
    setPage('routes-versions')
  }

  useEffect(() => {
    const pop = () => {
      setPage(currentPage())
    }

    window.addEventListener('popstate', pop)

    return () => {
      window.removeEventListener('popstate', pop)
    }
  }, [])

  if (window.location.pathname.replace(/\/$/, '') === '/places/new') {
    return <PlaceSubmissionPage />
  }

  if (page === 'places-new') {
    return <PlaceSubmissionPage />
  }

  if (page === 'home') {
    return <HomePage onNavigate={navigate} />
  }

  const searchParams = new URLSearchParams(window.location.search)

  const busId = Number(searchParams.get('busId'))
  const direction = searchParams.get('direction') as Direction

  return (
    <div dir="rtl" className="dashboard">
      <Sidebar active={page} onNavigate={navigate} />

      <div className="dashboard-main">
        <header className="dashboard-header">
          <h1>{titles[page]}</h1>
        </header>

        <main className="dashboard-content">
          {page === 'dashboard' && (
            <DashboardPage onOpenPlaces={openPlaces} onOpenRoutes={() => navigate('routes')} />
          )}

          {page === 'routes' && (
            <RoutesListPage
              onSelectDirection={openBusVersions}
            />
          )}

          {(page === 'routes-map' || page === 'routes-new') && (
            <RoutesMapPage
              startAdding={page === 'routes-new'}
            />
          )}

          {page === 'routes-versions' && (
            <BusRouteVersionsPage
              busId={busId}
              direction={direction}
              onBack={() => navigate('routes')}
            />
          )}

          {page === 'fares' && <FaresPage />}

          {page === 'places' && (
            <PlacesExplorerPage
              onAdd={() => navigate('places-new')}
              onEdit={(id) => {
                window.history.pushState(
                  {},
                  '',
                  `${paths['places-edit']}?id=${id}`,
                )

                setPage('places-edit')
              }}
            />
          )}

          {page === 'places-edit' && (
            <EditPlacePage />
          )}
        </main>
      </div>
    </div>
  )
}

export default App
