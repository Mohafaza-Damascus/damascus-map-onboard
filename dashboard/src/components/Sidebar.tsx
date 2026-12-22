import { BusIcon, ChartBarIcon, CoinsIcon, MapPinIcon, PathIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import logo from '../assets/logo.png'
import type { Page } from '../types'

type NavItem = { page: Page; icon: Icon; label: string; also?: Page[] }

const NAV_ITEMS: NavItem[] = [
  { page: 'dashboard', icon: ChartBarIcon, label: 'لوحة التحكم' },
  { page: 'places', icon: MapPinIcon, label: 'الأماكن', also: ['places-edit'] },
  { page: 'routes', icon: BusIcon, label: 'خطوط النقل', also: ['routes-versions'] },
  { page: 'routes-map', icon: PathIcon, label: 'المسارات', also: ['routes-new'] },
  { page: 'fares', icon: CoinsIcon, label: 'الأجور' },
]

type Props = {
  active: Page
  onNavigate: (page: Page) => void
}

export default function Sidebar({ active, onNavigate }: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <img src={logo} alt="محافظة دمشق" width={84} height={82} />
        <h2>دليل دمشق</h2>
      </div>

      <nav className="sidebar-nav" aria-label="أقسام لوحة الإدارة">
        {NAV_ITEMS.map(({ page, icon: ItemIcon, label, also }) => {
          const current = page === active || Boolean(also?.includes(active))
          return (
            <button
              key={page}
              type="button"
              className={`nav-item ${current ? 'active' : ''}`}
              aria-current={current ? 'page' : undefined}
              onClick={() => onNavigate(page)}
            >
              <ItemIcon size={21} weight="fill" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
