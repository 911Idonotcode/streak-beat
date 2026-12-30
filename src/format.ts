import type { Units } from './data'
import { addDays } from './streak'

const METERS: Record<Units, number> = { mi: 1609.344, km: 1000 }
const pad = (n: number) => String(n).padStart(2, '0')

export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function duration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return s ? `${m}:${pad(s)} min` : `${m} min`
}

/** Longer totals, such as "9 h 15 min". */
export function hours(seconds: number): string {
  const m = Math.floor(seconds / 60)
  return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`
}

export const toMeters = (n: number, u: Units) => Math.round(n * METERS[u])
/** Up to two decimals, with no trailing zeros. */
export const fromMeters = (m: number, u: Units) => String(Number((m / METERS[u]).toFixed(2)))

export function pace(seconds: number, meters: number, u: Units): string {
  if (!seconds || !meters) return '–'
  const per = Math.round(seconds / (meters / METERS[u]))
  return `${Math.floor(per / 60)}:${pad(per % 60)} /${u}`
}

const noon = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const shortDate = (date: string) => noon(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const longDate = (date: string) =>
  noon(date).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })

export function dayName(date: string, today: string): string {
  if (date === today) return 'Today'
  if (date === addDays(today, -1)) return 'Yesterday'
  const sameYear = date.slice(0, 4) === today.slice(0, 4)
  return noon(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

export const effortWord = (n: number) =>
  n === 1 ? 'very easy' : n <= 3 ? 'easy' : n <= 6 ? 'moderate' : n <= 8 ? 'hard' : n === 9 ? 'very hard' : 'all out'
