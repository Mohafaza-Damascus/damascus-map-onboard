import { useEffect, useState } from 'react'
import { ArrowDownLeftIcon, ArrowUpRightIcon, CaretDownIcon, CaretUpIcon } from '@phosphor-icons/react'
import { getBuses } from '../api'
import { formatNumber } from '../lib/format'
import type { BusSummary, Direction } from '../types'

type Props = {
  onSelectDirection: (
    bus: BusSummary,
    direction: Direction,
  ) => void
}

export default function RoutesListPage({
  onSelectDirection,
}: Props) {
  const [buses, setBuses] = useState<BusSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedBusId, setSelectedBusId] = useState<number | null>(null)

  useEffect(() => {
    getBuses()
      .then(setBuses)
      .catch((e) => {
        console.error('Failed to load buses:', e)
        setError(e instanceof Error ? e.message : 'تعذر تحميل الباصات')
      })
      .finally(() => setLoading(false))
  }, [])

  return (
    <section className="routes-section buses-page">
      <div className="buses-page-header">
        <div>
          <h2>الباصات</h2>
          <p>جميع الباصات المسجلة في نظام النقل العام</p>
        </div>

        <span className="buses-count">
          {buses.length} باص
        </span>
      </div>

      {error && (
        <p className="routes-editor-error">{error}</p>
      )}

      {loading && (
        <p className="buses-message">جاري تحميل الباصات...</p>
      )}

      {!loading && !error && buses.length === 0 && (
        <p className="buses-message">
          لا توجد باصات مسجلة حالياً.
        </p>
      )}

      <div className="buses-grid">
        {buses.map((bus) => {
          const expanded = selectedBusId === bus.id

          return (
            <article
              key={bus.id}
              className={`bus-card ${expanded ? 'expanded' : ''}`}
            >
              <button
                type="button"
                className="bus-card-main"
                aria-expanded={expanded}
                onClick={() => {
                  setSelectedBusId(expanded ? null : bus.id)
                }}
              >
                <span
                  className="bus-card-color"
                  style={{ backgroundColor: bus.color }}
                />

                <span className="bus-card-info">
                  <strong>{bus.name}</strong>
                  <small>
                    الأجرة: {formatNumber(Number(bus.new_price))} ل.س
                  </small>
                </span>

                <span
                  className={`bus-status ${
                    bus.is_active ? 'active' : 'inactive'
                  }`}
                >
                  {bus.is_active ? 'نشط' : 'غير نشط'}
                </span>

                <span className="bus-expand-icon">
                  {expanded ? <CaretUpIcon weight="bold" /> : <CaretDownIcon weight="bold" />}
                </span>
              </button>

              {expanded && (
                <div className="bus-directions">
                  <p>اختر اتجاه المسار الذي تريد استعراضه:</p>

                  <div className="bus-direction-actions">
                    <button
                      type="button"
                      onClick={() => onSelectDirection(bus, 'ذهاب')}
                    >
                      <ArrowUpRightIcon weight="bold" aria-hidden="true" />
                      الذهاب
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectDirection(bus, 'إياب')}
                    >
                      <ArrowDownLeftIcon weight="bold" aria-hidden="true" />
                      الإياب
                    </button>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
