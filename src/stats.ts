// Numbers for the feed and the Streak tab, with no screen code.
import { activityById } from './config'
import type { Workout } from './data'
import { shortDate, longDate } from './format'
import { DAY_GOAL_SECONDS, addDays, secondsByDate, weekOf, type StreakStatus } from './streak'

const newestFirst = (a: Workout, b: Workout) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

export type FeedItem = { workout: Workout } | { rest: number }

/** Every workout, newest first, with the number of rest days between them. */
export function feed(workouts: Workout[], today: string): FeedItem[] {
  const out: FeedItem[] = []
  // Today and yesterday can still be logged, so they aren't rest days yet.
  let next = addDays(today, -1)
  for (const workout of [...workouts].sort(newestFirst)) {
    const rest = Math.round((Date.parse(next) - Date.parse(workout.date)) / 86_400_000) - 1
    if (rest > 0) out.push({ rest })
    out.push({ workout })
    if (workout.date < next || out.length === 1) next = workout.date
  }
  return out
}

export interface Totals {
  activities: number
  seconds: number
  distance: { activity: string; meters: number }[]
}

/** What went into the current streak. */
export function streakTotals(workouts: Workout[], st: StreakStatus): Totals {
  const to = st.safeUntil && addDays(st.safeUntil, -2)
  const from = to && addDays(to, 1 - st.current)
  const mine = to && from ? workouts.filter((w) => w.date >= from && w.date <= to) : []
  const meters = new Map<string, number>()
  for (const w of mine) {
    const id = activityById(w.activity).id
    if (w.distanceMeters) meters.set(id, (meters.get(id) ?? 0) + w.distanceMeters)
  }
  return {
    activities: mine.length,
    seconds: mine.reduce((n, w) => n + w.durationSeconds, 0),
    distance: [...meters].map(([activity, m]) => ({ activity, meters: m })).sort((a, b) => b.meters - a.meters),
  }
}

export interface AllTime {
  activities: number
  seconds: number
  each: { activity: string; meters: number; seconds: number }[]
}

/** Everything ever logged. Longest distance first, then the activities with only time. */
export function allTime(workouts: Workout[]): AllTime {
  const by = new Map<string, { activity: string; meters: number; seconds: number }>()
  for (const w of workouts) {
    const { id } = activityById(w.activity)
    const sum = by.get(id) ?? { activity: id, meters: 0, seconds: 0 }
    by.set(id, { activity: id, meters: sum.meters + (w.distanceMeters ?? 0), seconds: sum.seconds + w.durationSeconds })
  }
  return {
    activities: workouts.length,
    seconds: workouts.reduce((n, w) => n + w.durationSeconds, 0),
    each: [...by.values()].sort((a, b) => b.meters - a.meters || b.seconds - a.seconds),
  }
}

export type Range = 'day' | 'week' | 'month' | 'year'
export interface Bar {
  /** Short text under the bar; empty where there's no room. */
  label: string
  name: string
  /** Time on days that reached 30 minutes, and on days that didn't. */
  streak: number
  other: number
}
export interface Chart {
  title: string
  bars: Bar[]
  total: number
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The period containing `anchor`. */
export function chart(workouts: Workout[], range: Range, anchor: string): Chart {
  const totals = secondsByDate(workouts)
  const split = (date: string, seconds = totals.get(date) ?? 0) =>
    (totals.get(date) ?? 0) >= DAY_GOAL_SECONDS ? { streak: seconds, other: 0 } : { streak: 0, other: seconds }
  const [year, month] = anchor.split('-')
  let title: string
  let bars: Bar[]

  if (range === 'day') {
    title = longDate(anchor)
    bars = workouts
      .filter((w) => w.date === anchor)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((w) => ({ label: '', name: activityById(w.activity).name, ...split(anchor, w.durationSeconds) }))
  } else if (range === 'week') {
    const days = weekOf(anchor)
    title = `${shortDate(days[0])} – ${shortDate(days[6])}`
    bars = days.map((d, i) => ({ label: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i], name: longDate(d), ...split(d) }))
  } else if (range === 'month') {
    title = `${MONTHS[Number(month) - 1]} ${year}`
    bars = []
    for (let d = `${year}-${month}-01`; d.slice(0, 7) === `${year}-${month}`; d = addDays(d, 1)) {
      const n = Number(d.slice(8))
      bars.push({ label: n === 1 || n % 7 === 1 ? String(n) : '', name: longDate(d), ...split(d) })
    }
  } else {
    title = year
    bars = MONTHS.map((name) => ({ label: name[0], name: `${name} ${year}`, streak: 0, other: 0 }))
    for (const [date, seconds] of totals) {
      if (date.slice(0, 4) !== year) continue
      const bar = bars[Number(date.slice(5, 7)) - 1]
      bar[seconds >= DAY_GOAL_SECONDS ? 'streak' : 'other'] += seconds
    }
  }
  return { title, bars, total: bars.reduce((n, b) => n + b.streak + b.other, 0) }
}

/** A date in the period before or after. */
export function move(range: Range, anchor: string, by: 1 | -1): string {
  if (range === 'day') return addDays(anchor, by)
  if (range === 'week') return addDays(anchor, by * 7)
  const [y, m] = anchor.split('-').map(Number)
  if (range === 'year') return `${y + by}-01-01`
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 10)
}

/** Up to four even steps that fit the tallest bar, in seconds. */
export function niceAxis(tallest: number): { max: number; ticks: number[] } {
  const minutes = [15, 30, 60, 120, 300, 600, 1200, 3000, 6000, 12000]
  const step = (minutes.find((m) => m * 60 * 4 >= tallest) ?? 45000) * 60
  const count = Math.max(2, Math.ceil(tallest / step))
  return { max: step * count, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) }
}
