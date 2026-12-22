import {
  BankIcon,
  BookOpenIcon,
  BuildingsIcon,
  CoinsIcon,
  GraduationCapIcon,
  MapPinIcon,
  MoonStarsIcon,
  PhoneIcon,
  StethoscopeIcon,
  TicketIcon,
  TreeIcon,
} from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'

const icons: Record<string, Icon> = {
  'damascus-governorate': BuildingsIcon,
  government: BankIcon,
  'public-facilities': TreeIcon,
  communications: PhoneIcon,
  healthcare: StethoscopeIcon,
  economy: CoinsIcon,
  religious: MoonStarsIcon,
  culture: BookOpenIcon,
  education: GraduationCapIcon,
  tourism: TicketIcon,
}

export const categoryIcon = (slug: string): Icon => icons[slug] ?? MapPinIcon
