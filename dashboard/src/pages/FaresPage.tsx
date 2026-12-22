import { useEffect, useState } from 'react'
import { FloppyDiskIcon } from '@phosphor-icons/react'
import { getBuses, getMapRoutes, updateFare } from '../api'
import { formatNumber } from '../lib/format'
import type { BusSummary, MapRoute } from '../types'

const validFare = (value: string) => /^\d+(\.\d{1,2})?$/.test(value.trim())

export default function FaresPage() {
  const [buses, setBuses] = useState<BusSummary[]>([])
  const [routes, setRoutes] = useState<MapRoute[]>([])
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = () =>
    Promise.all([getBuses(), getMapRoutes()]).then(([busList, routeList]) => {
      setBuses(busList)
      setRoutes(routeList)
    })

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : 'تعذر تحميل الأجور.'))
      .finally(() => setLoading(false))
  }, [])

  const save = async (bus: BusSummary, routeId: number, value: string) => {
    if (savingId !== null) return
    setSavingId(bus.id)
    setError('')
    setNotice('')
    try {
      // الأجرة مرتبطة بالباص، فبتتغير للذهاب والإياب سوا
      await updateFare(routeId, Number(value))
      setDrafts((old) => ({ ...old, [bus.id]: '' }))
      setNotice(`تم حفظ أجرة «${bus.name}».`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذر حفظ الأجرة.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="fares-page">
      <p className="page-intro">الأجرة موحّدة للذهاب والإياب، وتظهر على الخريطة العامة فور حفظها.</p>
      {error && <p role="alert" className="places-error">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}
      {loading && <p role="status" className="buses-message">جارٍ تحميل الأجور…</p>}
      {!loading && !error && buses.length === 0 && <p className="buses-message">لا توجد خطوط مسجّلة. أضف خطًا من قسم المسارات أولًا.</p>}

      {buses.length > 0 && (
        <div className="table-wrap">
          <table className="fares-table">
            <thead>
              <tr>
                <th scope="col">الخط</th>
                <th scope="col">الأجرة الحالية</th>
                <th scope="col">الأجرة السابقة</th>
                <th scope="col">أجرة جديدة</th>
              </tr>
            </thead>
            <tbody>
              {buses.map((bus) => {
                const route = routes.find((item) => item.bus_id === bus.id)
                const draft = drafts[bus.id] ?? ''
                const canSave = validFare(draft) && Number(draft) !== Number(bus.new_price)
                return (
                  <tr key={bus.id}>
                    <th scope="row">
                      <span className="route-color" style={{ backgroundColor: bus.color }} />
                      {bus.name}
                    </th>
                    <td><strong>{formatNumber(Number(bus.new_price))}</strong> ل.س</td>
                    <td>{bus.old_price === null ? 'لا يوجد' : `${formatNumber(Number(bus.old_price))} ل.س`}</td>
                    <td>
                      {route ? (
                        <form onSubmit={(e) => { e.preventDefault(); if (canSave) void save(bus, route.id, draft) }}>
                          <input
                            inputMode="decimal"
                            dir="ltr"
                            aria-label={`أجرة جديدة لخط ${bus.name}`}
                            value={draft}
                            onChange={(e) => setDrafts((old) => ({ ...old, [bus.id]: e.target.value }))}
                          />
                          <button type="submit" className="btn btn-primary" disabled={!canSave || savingId !== null}>
                            <FloppyDiskIcon size={18} weight="fill" aria-hidden="true" />
                            {savingId === bus.id ? 'جارٍ الحفظ…' : 'حفظ'}
                          </button>
                        </form>
                      ) : (
                        <small>فعّل مسارًا لهذا الخط لتعديل أجرته.</small>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
