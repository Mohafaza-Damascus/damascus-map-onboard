import { BusIcon, MapPinIcon } from '@phosphor-icons/react'
import logo from '../assets/logo.png'
import type { Page } from '../types'

export default function HomePage({ onNavigate }: { onNavigate: (page: Page) => void }) {
  return (
    <main dir="rtl" className="home-page">
      <section className="home-card">
        <img src={logo} alt="محافظة دمشق" width={132} height={128} />
        <div className="home-brand">دليل دمشق</div>
        <h1>ماذا تريد أن تضيف؟</h1>
        <p>اختر نوع البيانات التي تريد إضافتها إلى النظام.</p>
        <div className="home-actions">
          <button type="button" onClick={() => onNavigate('routes-new')}>
            <BusIcon size={32} weight="fill" aria-hidden="true" />
            إضافة طريق
          </button>
          <button type="button" onClick={() => onNavigate('places-new')}>
            <MapPinIcon size={32} weight="fill" aria-hidden="true" />
            إضافة مكان
          </button>
        </div>
      </section>
    </main>
  )
}
