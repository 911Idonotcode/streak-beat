// Streak rules, with no screen code. Days are calendar dates as text ("2026-12-27").

export const DAY_GOAL_SECONDS = 1800

export interface Session {
  date: string
  durationSeconds: number
}

export interface StreakStatus {
  current: number
  longest: number
  /** Yesterday was missed, but can still be logged until midnight tonight. */
  atRisk: boolean
  /** Last day on which the current streak can still be kept, or null when there is no streak. */
  safeUntil: string | null
  todaySeconds: number
  yesterdaySeconds: number
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The user's own calendar date. */
export const localDate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Moves by calendar date. UTC is used only as a calendar with no clock changes. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

/** The seven dates, Monday to Sunday, of the week containing `date`. */
export function weekOf(date: string): string[] {
  const sinceMonday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - sinceMonday))
}

/** Only today and yesterday can be logged. */
export const canLog = (date: string, today: string) => date === today || date === addDays(today, -1)

export function secondsByDate(sessions: Session[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const s of sessions) out.set(s.date, (out.get(s.date) ?? 0) + s.durationSeconds)
  return out
}

/** How long the streak was on a given day, or 0 if that day didn't reach 30 minutes. */
export function streakOn(sessions: Session[], date: string): number {
  const totals = secondsByDate(sessions)
  let n = 0
  for (let d = date; (totals.get(d) ?? 0) >= DAY_GOAL_SECONDS; d = addDays(d, -1)) n++
  return n
}

export function streakStatus(sessions: Session[], today: string): StreakStatus {
  const totals = secondsByDate(sessions)
  const qualifies = (date: string) => date <= today && (totals.get(date) ?? 0) >= DAY_GOAL_SECONDS
  const runEndingOn = (date: string) => {
    let n = 0
    for (let d = date; qualifies(d); d = addDays(d, -1)) n++
    return n
  }

  const yesterday = addDays(today, -1)
  const dayBefore = addDays(today, -2)
  const atRisk = !qualifies(yesterday) && qualifies(dayBefore)
  const lastDay = atRisk ? dayBefore : qualifies(today) ? today : yesterday
  const current = runEndingOn(lastDay)

  let longest = 0
  for (const date of totals.keys()) {
    // Count each run once, from its last day.
    if (qualifies(date) && !qualifies(addDays(date, 1))) longest = Math.max(longest, runEndingOn(date))
  }

  return {
    current,
    longest,
    atRisk,
    safeUntil: current ? addDays(lastDay, 2) : null,
    todaySeconds: totals.get(today) ?? 0,
    yesterdaySeconds: totals.get(yesterday) ?? 0,
  }
}
