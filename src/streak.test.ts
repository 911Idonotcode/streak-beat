import { describe, expect, it } from 'vitest'
import { addDays, canLog, localDate, streakStatus, weekOf, type Session } from './streak'

const MIN = 60
const s = (date: string, seconds = 30 * MIN): Session => ({ date, durationSeconds: seconds })
/** `n` qualifying days in a row, starting on `first`. */
const run = (first: string, n: number) => Array.from({ length: n }, (_, i) => s(addDays(first, i)))

// "Day N" in the brief is the Nth of March 2026 here.
const day = (n: number) => addDays('2026-03-01', n - 1)
const twelve = run(day(1), 12)

describe('what counts as a day', () => {
  it.each([['1 second', 1], ['26 min 11 sec', 26 * MIN + 11], ['2 hours', 120 * MIN]])('any logged workout counts: %s', (_name, seconds) => {
    expect(streakStatus([s(day(1), seconds)], day(1))).toMatchObject({ current: 1, longest: 1 })
    expect(streakStatus([...twelve, s(day(13), seconds)], day(13)).current).toBe(13)
  })
  it('several workouts on one day are still one day', () => {
    expect(streakStatus([s(day(1), 10 * MIN), s(day(1), 20 * MIN)], day(1)).current).toBe(1)
  })
  it('sauna counts like any workout', () => {
    const sauna = { ...s(day(1)), activity: 'sauna' }
    expect(streakStatus([sauna], day(1)).current).toBe(1)
  })
  it('short workouts two days running make a 2 day streak', () => {
    expect(streakStatus([s(day(1), 5 * MIN), s(day(2), 15 * MIN)], day(2)).current).toBe(2)
  })
})

describe('late logging', () => {
  it('days 1 to 12 done, nothing yet on day 13: 12, safe until the end of day 14', () => {
    expect(streakStatus(twelve, day(13))).toMatchObject({ current: 12, atRisk: false, safeUntil: day(14) })
  })
  it('day 13 missed, opened on day 14: 12, at risk', () => {
    expect(streakStatus(twelve, day(14))).toMatchObject({ current: 12, atRisk: true, safeUntil: day(14) })
  })
  it('day 13 missed, day 14 logged: still at risk that evening', () => {
    expect(streakStatus([...twelve, s(day(14))], day(14))).toMatchObject({ current: 12, atRisk: true })
  })
  it('day 14 logged first, then day 13 logged on day 14: 14', () => {
    const r = streakStatus([...twelve, s(day(14)), s(day(13))], day(14))
    expect(r).toMatchObject({ current: 14, longest: 14, atRisk: false })
  })
  it('day 13 missed, day 14 logged, opened on day 15: 1, longest 12', () => {
    expect(streakStatus([...twelve, s(day(14))], day(15))).toMatchObject({ current: 1, longest: 12, atRisk: false })
  })
  it('days 13 and 14 both missed, opened on day 15: 0, longest 12', () => {
    expect(streakStatus(twelve, day(15))).toMatchObject({ current: 0, longest: 12, atRisk: false, safeUntil: null })
  })
  it('restarts at 1 after a reset', () => {
    expect(streakStatus([...twelve, s(day(15))], day(15))).toMatchObject({ current: 1, longest: 12 })
  })
})

describe('which days can be logged', () => {
  it('today and yesterday are allowed', () => {
    expect(canLog(day(14), day(14))).toBe(true)
    expect(canLog(day(13), day(14))).toBe(true)
  })
  it('two days ago is refused', () => expect(canLog(day(12), day(14))).toBe(false))
  it('tomorrow is refused', () => expect(canLog(day(15), day(14))).toBe(false))
})

describe('calendar edges', () => {
  it.each([
    ['month end', '2026-04-28', '2026-05-02', 5],
    ['year end', '2026-12-29', '2027-01-02', 5],
    ['leap day', '2028-02-27', '2028-03-01', 4],
    ['no leap day', '2027-02-27', '2027-03-01', 3],
    ['clocks go forward', '2026-03-06', '2026-03-10', 5],
    ['clocks go back', '2026-10-30', '2026-11-03', 5],
  ])('%s', (_name, first, last, days) => {
    expect(addDays(first, days - 1)).toBe(last)
    expect(streakStatus(run(first, days), last)).toMatchObject({ current: days, longest: days })
  })
  // The test command runs in New York time, where these are 23 and 25 hour days.
  it('reads the local date just after midnight and just before it on clock-change days', () => {
    for (const [m, d, want] of [[2, 8, '2026-03-08'], [10, 1, '2026-11-01']] as const) {
      expect(localDate(new Date(2026, m, d, 0, 5))).toBe(want)
      expect(localDate(new Date(2026, m, d, 23, 55))).toBe(want)
    }
    const hours = (new Date(2026, 2, 9).getTime() - new Date(2026, 2, 8).getTime()) / 3.6e6
    expect(hours).toBe(23)
  })
  it('weeks run Monday to Sunday', () => {
    const w = weekOf('2026-12-27')
    expect([w[0], w[6], w.length]).toEqual(['2026-12-21', '2026-12-27', 7])
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28')
  })
})

describe('changes', () => {
  it('deleting one of two workouts keeps the day, and deleting both works the streak out again', () => {
    const keep = s(day(13), 20 * MIN)
    const gone = s(day(13), 10 * MIN)
    const all = [...twelve, keep, gone]
    expect(streakStatus(all, day(13)).current).toBe(13)
    expect(streakStatus(all.filter((w) => w !== gone), day(13)).current).toBe(13)
    expect(streakStatus(twelve, day(13)).current).toBe(12)
  })
  it('deleting from the middle splits the run', () => {
    expect(streakStatus(twelve.filter((w) => w.date !== day(5)), day(12))).toMatchObject({ current: 7, longest: 7 })
  })
  it('no workouts at all is 0', () => {
    expect(streakStatus([], day(1))).toMatchObject({ current: 0, longest: 0, atRisk: false })
  })
  it('ignores days dated in the future', () => {
    expect(streakStatus([s(day(3))], day(2))).toMatchObject({ current: 0, longest: 0 })
  })
})
