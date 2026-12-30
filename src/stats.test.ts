import { describe, expect, it } from 'vitest'
import type { Workout } from './data'
import { chart, feed, move, niceAxis, streakTotals } from './stats'
import { addDays, streakStatus } from './streak'

let n = 0
const w = (date: string, min: number, activity = 'run', distanceMeters?: number): Workout => ({ key: `k${n++}`, date, activity, durationSeconds: min * 60, distanceMeters, createdAt: String(n) })
const today = '2026-12-30' // a Wednesday
const totals = (list: Workout[], now = today) => streakTotals(list, streakStatus(list, now))

describe('totals for the current streak', () => {
  const streak = [w('2026-12-28', 45, 'run', 7000), w('2026-12-29', 20, 'run', 3000), w('2026-12-29', 15, 'stretching'), w('2026-12-30', 60, 'ride', 20000)]
  it('counts activities, time and distance per activity', () => {
    expect(totals(streak)).toEqual({ activities: 4, seconds: 140 * 60, distance: [{ activity: 'ride', meters: 20000 }, { activity: 'run', meters: 10000 }] })
  })
  it('leaves out workouts from before the streak', () => {
    expect(totals([w('2026-12-20', 90, 'run', 9999), w('2026-12-27', 10), ...streak]).activities).toBe(4)
  })
  it('leaves out today until it reaches 30 minutes', () => {
    expect(totals([w('2026-12-29', 30), w(today, 10)]).activities).toBe(1)
  })
  it('at risk: counts the streak that can still be saved, not today', () => {
    expect(totals([w('2026-12-27', 30), w('2026-12-28', 30), w(today, 45)])).toMatchObject({ activities: 2, seconds: 3600 })
  })
  it('is empty when there is no streak', () => {
    expect(totals([w('2026-12-01', 45)])).toEqual({ activities: 0, seconds: 0, distance: [] })
  })
})

describe('feed', () => {
  const shape = (list: Workout[]) => feed(list, today).map((i) => ('rest' in i ? i.rest : i.workout.date.slice(8)))
  it('is newest first and keeps every workout, streak or not', () => {
    expect(shape([w('2026-12-28', 10), w('2026-12-30', 45), w('2026-12-29', 30)])).toEqual(['30', '29', '28'])
  })
  it('shows rest days between workouts', () => {
    expect(shape([w('2026-12-30', 45), w('2026-12-27', 45), w('2026-12-26', 45)])).toEqual(['30', 2, '27', '26'])
  })
  it('does not call today or yesterday a rest day while they can still be logged', () => {
    expect(shape([w('2026-12-28', 45)])).toEqual(['28'])
    expect(shape([w('2026-12-27', 45)])).toEqual([1, '27'])
  })
  it('two workouts on one day have no gap', () => {
    expect(shape([w('2026-12-30', 45), w('2026-12-30', 5)])).toEqual(['30', '30'])
  })
  it('is empty with no workouts', () => expect(feed([], today)).toEqual([]))
})

describe('chart', () => {
  const list = [w('2026-12-28', 45), w('2026-12-29', 20), w('2026-12-29', 15, 'stretching'), w('2026-12-30', 10), w('2026-11-30', 40), w('2025-12-30', 99)]
  it('day: one bar per workout', () => {
    const c = chart(list, 'day', '2026-12-29')
    expect(c.bars.map((b) => [b.name, b.streak, b.other])).toEqual([['Run', 1200, 0], ['Stretching', 900, 0]])
    expect(c.total).toBe(2100)
  })
  it('week: Monday to Sunday, with short days counted separately', () => {
    const c = chart(list, 'week', today)
    expect(c.bars.map((b) => b.streak / 60)).toEqual([45, 35, 0, 0, 0, 0, 0])
    expect(c.bars.map((b) => b.other / 60)).toEqual([0, 0, 10, 0, 0, 0, 0])
    expect(c.title).toBe('Dec 28 – Jan 3')
  })
  it('month: a bar for every day', () => {
    expect(chart(list, 'month', today).bars).toHaveLength(31)
    expect(chart(list, 'month', '2028-02-10').bars).toHaveLength(29)
    expect(chart(list, 'month', today).total).toBe(90 * 60)
  })
  it('year: a bar for every month, only that year', () => {
    const c = chart(list, 'year', today)
    expect(c.bars).toHaveLength(12)
    expect([c.bars[10].streak, c.bars[11].streak, c.bars[11].other]).toEqual([2400, 4800, 600])
    expect(c.total).toBe(130 * 60)
  })
  it('moves back and forward a period at a time', () => {
    expect(move('day', '2026-01-01', -1)).toBe('2025-12-31')
    expect(move('week', today, -1)).toBe(addDays(today, -7))
    expect(move('month', '2026-03-31', -1)).toBe('2026-02-01')
    expect(move('month', '2026-12-30', 1)).toBe('2027-01-01')
    expect(move('year', today, -1)).toBe('2025-01-01')
  })
  it('picks a readable axis that fits the tallest bar', () => {
    for (const m of [0, 1, 29, 45, 61, 200, 1000, 9000]) {
      const a = niceAxis(m * 60)
      expect(a.max).toBeGreaterThanOrEqual(m * 60)
      expect(a.ticks.length).toBeLessThanOrEqual(5)
    }
  })
})
