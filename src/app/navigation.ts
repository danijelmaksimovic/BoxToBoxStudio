import { BookOpen, CalendarDays, Home, Layers, Settings, Shapes } from 'lucide-react'
import type { MessageKey } from '@/i18n'

export type NavItem = {
  to: string
  label: MessageKey
  /** Shorter label for the mobile bottom bar. */
  shortLabel?: MessageKey
  icon: typeof Home
  /** Shown in the mobile bottom bar (max 4; the rest is under "Više"). */
  mobile: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'nav.dashboard', icon: Home, mobile: true },
  { to: '/sessions', label: 'nav.sessions', icon: CalendarDays, mobile: true },
  { to: '/exercises', label: 'nav.exercises', icon: BookOpen, mobile: true },
  { to: '/board', label: 'nav.board', shortLabel: 'nav.boardShort', icon: Layers, mobile: true },
  { to: '/legends', label: 'nav.legends', icon: Shapes, mobile: false },
  { to: '/settings', label: 'nav.settings', icon: Settings, mobile: false },
]
