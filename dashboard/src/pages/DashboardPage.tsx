import { useEffect, useState } from 'react'
import { BusIcon, EyeSlashIcon, MapPinIcon, SealQuestionIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { categoryIcon } from '../components/categoryIcons'
import { formatNumber } from '../lib/format'
import { getStats, type Stats } from '../services/statsApi'

type Props = {
  onOpenPlaces: (filters: Record<string, string>) => void
  onOpenRoutes: () => void
}

function Tile({ icon: TileIcon, value, label, onClick }: { icon: Icon; value: number; label: string; onClick: () => void }) {
  return (
    <button type="button" className="stat-tile" onClick={onClick}>
      <TileIcon size={26} weight="fill" aria-hidden="true" />
      <span>
        <strong>{formatNumber(value)}</strong>
        <small>{label}</small>
      </span>
    </button>
  )
}

export default function DashboardPage({ onOpenPlaces, onOpenRoutes }: Props) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getStats(controller.signal)
      .then((data) => { setStats(data); setError('') })
      .catch((e) => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [attempt])

  if (error) {
    return (
      <p role="alert" className="places-error">
        {error}{' '}
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button>
      </p>
    )
  }
  if (!stats) return <p role="status" className="buses-message">جارٍ تحميل الإحصائيات…</p>

  const { places, transit } = stats

  return (
    <section className="stats-page">
      <div className="stat-tiles">
        <Tile icon={MapPinIcon} value={places.total} label="مكان مسجّل" onClick={() => onOpenPlaces({})} />
        <Tile icon={EyeSlashIcon} value={places.hidden} label="مكان مخفي عن الخريطة" onClick={() => onOpenPlaces({ is_visible: 'false' })} />
        <Tile icon={SealQuestionIcon} value={places.unverified} label="مكان غير موثّق" onClick={() => onOpenPlaces({ is_verified: 'false' })} />
        <Tile icon={BusIcon} value={transit.active_buses} label="خط نقل نشط" onClick={onOpenRoutes} />
      </div>

      <h2 className="stats-heading">الأماكن حسب التصنيف</h2>

      <div className="category-grid">
        {stats.categories.map((category) => {
          const CategoryIcon = categoryIcon(category.slug)
          const max = Math.max(1, ...category.subcategories.map((sub) => sub.total))
          // الفروع بتنعرض مباشرة تحت التصنيف الأب
          const rows = category.subcategories
            .filter((sub) => sub.parent_id === null)
            .flatMap((sub) => [sub, ...category.subcategories.filter((child) => child.parent_id === sub.id)])

          return (
            <article key={category.id} className="category-card">
              <button
                type="button"
                className="category-card-head"
                onClick={() => onOpenPlaces({ category_id: String(category.id) })}
              >
                <CategoryIcon size={22} weight="fill" aria-hidden="true" />
                <h3>{category.name_ar}</h3>
                <strong>{formatNumber(category.total)}</strong>
              </button>

              <ul>
                {rows.map((sub) => (
                  <li key={sub.id} className={sub.parent_id === null ? '' : 'is-child'}>
                    <button
                      type="button"
                      disabled={sub.total === 0}
                      onClick={() => onOpenPlaces({ category_id: String(category.id), subcategory_id: String(sub.id) })}
                    >
                      <span>{sub.name_ar}</span>
                      <b>{formatNumber(sub.total)}</b>
                      <i aria-hidden="true"><i style={{ width: `${(sub.total / max) * 100}%` }} /></i>
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          )
        })}
      </div>
    </section>
  )
}
