import { describe, expect, it } from 'vitest'
import type { Workout } from './data'
import { MAX_POST, postLength } from './share'
import { allTime } from './stats'
import { summaryAlt, summaryCaption, summaryFor } from './summary'

let n = 0
const w = (date: string, min: number, activity = 'run', distanceMeters?: number): Workout => ({ key: `k${n++}`, date, activity, durationSeconds: min * 60, distanceMeters, heartRate: 151, effort: 9, createdAt: '' })
const today = '2026-12-30'
const list = [
  w('2026-12-01', 40, 'run', 8047), w('2026-12-10', 90, 'strength'),
  w('2026-12-29', 60, 'ride', 20000), w('2026-12-29', 45, 'sauna'), w(today, 45, 'run', 6437), w(today, 10, 'run'),
]

describe('all-time totals', () => {
  it('counts everything, on or off a streak, longest distance first and then time', () => {
    expect(allTime(list)).toEqual({ activities: 6, seconds: 290 * 60, each: [
      { activity: 'ride', meters: 20000, seconds: 3600 }, { activity: 'run', meters: 14484, seconds: 95 * 60 },
      { activity: 'strength', meters: 0, seconds: 5400 }, { activity: 'sauna', meters: 0, seconds: 2700 },
    ] })
  })
})

describe('streak stats card', () => {
  it('shows the current streak, with miles or time for each activity', () => {
    expect(summaryFor(list, 'mi', today)).toMatchObject({ days: 2, beside: ['day', 'streak'], longest: '2 days', workouts: '6 workouts', time: '4 h 50 min',
      stats: [['Ride', '12.43 mi'], ['Run', '9 mi'], ['Strength', '1 h 30 min'], ['Sauna', '45 min']] })
    expect(summaryFor(list, 'km', today).stats[0]).toEqual(['Ride', '20 km'])
  })
  it('shows the longest streak when there is no current one', () => {
    expect(summaryFor([w('2026-12-01', 30), w('2026-12-02', 30)], 'mi', today)).toMatchObject({ days: 2, beside: ['days, my', 'longest streak'], longest: '' })
  })
  it('works with only short workouts', () => {
    const s = summaryFor([w('2026-12-01', 10)], 'mi', today)
    expect(s).toMatchObject({ days: 1, workouts: '1 workout' })
    expect(summaryCaption(s)).toBe('My longest streak: 1 day. All time: Run 10 min. #StreakIt #echaleganas')
  })
  it('writes a caption that fits, and never mentions heart rate or effort', () => {
    const s = summaryFor(list, 'mi', today)
    expect(summaryCaption(s)).toBe('2 day streak. All time: Ride 12.43 mi, Run 9 mi, Strength 1 h 30 min, Sauna 45 min. #StreakIt #echaleganas')
    expect(JSON.stringify(s) + summaryAlt(s)).not.toMatch(/151|heart|effort/i)
    const all = ['run', 'walk', 'ride', 'swim', 'strength', 'other', 'easy-walk', 'stretching', 'sauna'].map((a) => w(today, 60_001, a, 9_999_999))
    expect(postLength(summaryCaption(summaryFor(all, 'mi', today)))).toBeLessThanOrEqual(MAX_POST)
  })
})
