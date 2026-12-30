import { beforeEach, describe, expect, it } from 'vitest'
import type { Agent } from '@atproto/api'
import { blueskyStore, loadPrivate, parseWorkout, saveWithPrivacy, type Workout } from './data'
import { duration, fromMeters, pace, toMeters } from './format'

const DID = 'did:plc:me'
const mem = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
} as Storage

/** A stand-in Bluesky account that keeps records in memory. */
function account() {
  const records = new Map<string, Record<string, unknown>>()
  let down = false
  const check = () => { if (down) throw new Error('offline') }
  const repo = {
    async putRecord(p: any) { check(); records.set(`${p.collection}/${p.rkey}`, JSON.parse(JSON.stringify(p.record))) },
    async getRecord(p: any) {
      check()
      const value = records.get(`${p.collection}/${p.rkey}`)
      if (!value) throw Object.assign(new Error('Could not locate record'), { error: 'RecordNotFound' })
      return { data: { value } }
    },
    async deleteRecord(p: any) { check(); records.delete(`${p.collection}/${p.rkey}`) },
    async listRecords(p: any) {
      const all = [...records].filter(([k]) => k.startsWith(p.collection + '/')).sort(([a], [b]) => (a < b ? 1 : -1))
      const left = all.filter(([k]) => !p.cursor || k < p.cursor).slice(0, p.limit)
      return { data: { records: left.map(([k, value]) => ({ uri: `at://${DID}/${k}`, value })), cursor: left.length === p.limit ? left.at(-1)![0] : undefined } }
    },
    async applyWrites(p: any) { for (const w of p.writes) records.delete(`${w.collection}/${w.rkey}`) },
  }
  const agent = { com: { atproto: { repo } } } as unknown as Agent
  return { records, store: blueskyStore(agent, DID), offline: (v: boolean) => void (down = v) }
}

const w = (key = 'w1'): Workout => ({ key, date: '2026-12-27', activity: 'run', durationSeconds: 2700, createdAt: 'now' })
const only = (a: ReturnType<typeof account>) => [...a.records.values()][0]

beforeEach(() => mem.clear())

describe('heart rate and effort', () => {
  it('stay on the device when not shared', async () => {
    const a = account()
    await saveWithPrivacy(a.store, w(), { heartRate: 150, effort: 7 }, false)
    expect(only(a)).not.toHaveProperty('heartRate')
    expect(only(a)).not.toHaveProperty('effort')
    expect(loadPrivate(DID).w1).toEqual({ heartRate: 150, effort: 7 })
  })
  it('go public when shared, and come off again when sharing is turned off', async () => {
    const a = account()
    const saved = await saveWithPrivacy(a.store, w(), { heartRate: 150, effort: 7 }, true)
    expect(only(a)).toMatchObject({ heartRate: 150, effort: 7 })
    await saveWithPrivacy(a.store, saved, { heartRate: 150, effort: 7 }, false)
    expect(only(a)).not.toHaveProperty('heartRate')
    expect(loadPrivate(DID).w1).toEqual({ heartRate: 150, effort: 7 })
  })
  it('a failed save changes nothing on the device', async () => {
    const a = account()
    a.offline(true)
    await expect(saveWithPrivacy(a.store, w(), { heartRate: 150 }, false)).rejects.toThrow()
    expect(loadPrivate(DID)).toEqual({})
  })
})

describe('records', () => {
  it('saving again with the same key does not make a second copy', async () => {
    const a = account()
    await a.store.saveWorkout(w())
    await a.store.saveWorkout(w())
    expect(await a.store.listWorkouts()).toHaveLength(1)
  })
  it('reads and deletes more than one page, leaving other apps alone', async () => {
    const a = account()
    a.records.set('app.bsky.feed.post/1', {})
    for (let i = 0; i < 230; i++) await a.store.saveWorkout(w('w' + i))
    expect(await a.store.listWorkouts()).toHaveLength(230)
    await a.store.deleteAll()
    expect([...a.records.keys()]).toEqual(['app.bsky.feed.post/1'])
  })
  it('a dropped connection is not mistaken for a new user', async () => {
    const a = account()
    expect(await a.store.getProfile()).toBeNull()
    a.offline(true)
    await expect(a.store.getProfile()).rejects.toThrow('offline')
  })
  it('keeps a saved photo when the workout is edited, and reads it back', async () => {
    const a = account()
    const photo = { $type: 'blob', ref: { $link: 'bafkphoto' }, mimeType: 'image/jpeg', size: 9 }
    await a.store.saveWorkout({ ...w(), photo, photoX: 50, photoY: 40 })
    const [read] = await a.store.listWorkouts()
    expect(read).toMatchObject({ photoX: 50, photoY: 40 })
    await saveWithPrivacy(a.store, { ...read, note: 'hi' }, { heartRate: 150 }, false)
    expect(only(a)).toMatchObject({ photo, photoX: 50, photoY: 40, note: 'hi' })
    expect(only(a)).not.toHaveProperty('heartRate')
  })
  it('ignores something in the photo field that is not a photo', () => {
    expect(parseWorkout('x', { date: '2026-02-20', durationSeconds: 60, photo: 'hello', photoX: 1 })!.photo).toBeUndefined()
  })
  it('skips broken records', () => {
    expect(parseWorkout('x', { date: '2026-02-30', durationSeconds: 1800 })).toBeNull()
    expect(parseWorkout('x', { date: '2026-02-20', durationSeconds: 'lots' })).toBeNull()
    expect(parseWorkout('x', null)).toBeNull()
  })
})

describe('display', () => {
  it('distance survives saving in meters', () => {
    expect(fromMeters(toMeters(4.5, 'mi'), 'mi')).toBe('4.5')
    expect(fromMeters(toMeters(26.22, 'mi'), 'mi')).toBe('26.22')
  })
  it('pace and time', () => {
    expect(pace(2700, toMeters(4.5, 'mi'), 'mi')).toBe('10:00 /mi')
    expect(pace(3599.7, 5000, 'km')).toBe('12:00 /km')
    expect(duration(2700)).toBe('45 min')
    expect(duration(2105)).toBe('35:05 min')
  })
})
