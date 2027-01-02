import { describe, expect, it } from 'vitest'
import type { Workout } from './data'
import { altText, caption, cardFor, photoBox, stampParts, title } from './share'
import { addDays, streakOn } from './streak'

const run = (first: string, n: number): Workout[] =>
  Array.from({ length: n }, (_, i) => ({ key: `k${i}`, date: addDays(first, i), activity: 'run', durationSeconds: 1800, createdAt: '' }))
const today = '2026-12-28'
const thirteen = run('2026-12-16', 13)
const last: Workout = { ...thirteen[12], durationSeconds: 2700, distanceMeters: 7242 }

describe('streak number on the card', () => {
  it('counts up to the day of the workout, not beyond it', () => {
    expect(streakOn(thirteen, '2026-12-28')).toBe(13)
    expect(streakOn(thirteen, '2026-12-27')).toBe(12)
  })
  it('a short workout counts, so it shows the streak too', () => {
    const short: Workout = { ...last, activity: 'strength', distanceMeters: undefined, durationSeconds: 1571 }
    const c = cardFor(short, [...thirteen.slice(0, 12), short], 'mi', today)
    expect(c).toMatchObject({ streak: 13, stats: [['Strength', '26:11 min']] })
    expect(caption(c)).toBe('Day 13. Streak alive. 26 minute strength workout today. #StreakIt #echaleganas')
  })
})

describe('card and caption', () => {
  const card = cardFor(last, thirteen, 'mi', today)
  it('shows streak, activity, time, distance and pace', () => {
    expect(card).toMatchObject({ streak: 13, date: '2026-12-28', stats: [['Run', '45 min'], ['Distance', '4.5 mi'], ['Pace', '10:00 /mi']] })
  })
  it('leaves out distance and pace when there is none', () => {
    expect(cardFor({ ...last, activity: 'sauna', distanceMeters: undefined }, thirteen, 'mi', today).stats).toEqual([['Sauna', '45 min']])
  })
  it('describes the picture with a date people can read', () => {
    expect(altText(card, false)).toContain('13 day streak, Dec 28.')
  })
  it('fills in the caption', () => {
    expect(caption(card)).toBe('Day 13. Streak alive. 45 minute run today. #StreakIt #echaleganas')
  })
  it('uses the message in the caption when there is one', () => {
    expect(caption(cardFor({ ...last, note: 'Windy but worth it.' }, thirteen, 'mi', today))).toBe('Day 13. Streak alive. Windy but worth it. #StreakIt #echaleganas')
  })
  it('does not repeat a hashtag that is already in the message', () => {
    expect(caption(cardFor({ ...last, note: 'Uphill! #EchaleGanas' }, thirteen, 'mi', today))).toBe('Day 13. Streak alive. Uphill! #EchaleGanas #StreakIt')
  })
  it('says yesterday, and names older days', () => {
    expect(caption(cardFor({ ...last, date: '2026-12-27' }, thirteen, 'mi', today))).toContain('45 minute run yesterday.')
    expect(caption(cardFor({ ...last, date: '2026-12-20' }, thirteen, 'mi', today))).toContain('45 minute run on Dec 20.')
  })
  it('day 1 starts a streak, and a finished streak is not called alive', () => {
    expect(title(cardFor(thirteen[0], thirteen.slice(0, 1), 'mi', '2026-12-16'))).toBe('Day 1. Streak started.')
    expect(title(cardFor(last, thirteen, 'mi', '2027-01-05'))).toBe('Day 13.')
  })
  it('shows heart rate only when asked to, and never in the caption', () => {
    const c = cardFor({ ...last, effort: 9 }, thirteen, 'mi', today, 151)
    expect(c.stats).toEqual([...card.stats, ['Heart rate', '151 bpm']])
    expect(caption(c)).not.toMatch(/151|heart/i)
    expect(JSON.stringify(c) + altText(c, true)).not.toMatch(/effort/i)
  })
  it('leaves heart rate and effort out otherwise, even when shared on the workout', () => {
    const c = cardFor({ ...last, heartRate: 151, effort: 9 }, thirteen, 'mi', today)
    const all = JSON.stringify(c) + caption(c) + altText(c, true)
    expect(all).not.toMatch(/151|effort|heart/i)
    expect(c).toEqual(card)
  })
})

describe('date stamp', () => {
  it('reads like a point-and-shoot camera: month, day, year', () => {
    expect(stampParts('2026-12-28')).toEqual(['12', '28', "'26"])
    expect(stampParts('2027-01-01')).toEqual(['1', '1', "'27"])
  })
})

describe('photo fit', () => {
  it('always covers the card, wherever it is moved', () => {
    for (const [pw, ph] of [[1500, 2000], [4000, 3000], [900, 3000], [1080, 1350]])
      for (const h of [1350, 1920])
        for (const f of [0, 0.4, 1]) {
          const b = photoBox(pw, ph, 1080, h, f, f)
          expect(b.x).toBeLessThanOrEqual(0.001)
          expect(b.y).toBeLessThanOrEqual(0.001)
          expect(b.x + b.w).toBeGreaterThanOrEqual(1079.999)
          expect(b.y + b.h).toBeGreaterThanOrEqual(h - 0.001)
          expect(b.w / b.h).toBeCloseTo(pw / ph, 5)
        }
  })
})
