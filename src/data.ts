import type { Agent } from '@atproto/api'
import { postToBluesky } from './share'
import { COLLECTION_PROFILE, COLLECTION_WORKOUT } from './config'

export type Units = 'mi' | 'km'

export interface Profile {
  name: string
  units: Units
  teams?: string[]
  createdAt: string
}

/** The public record in the user's Bluesky account. Whole numbers only: records can't hold decimals. */
export interface WorkoutRecord {
  /** The user's local calendar date. Never worked out again from createdAt. */
  date: string
  activity: string
  durationSeconds: number
  distanceMeters?: number
  /** The message under the card. Named `note` in the record since phase 1. */
  note?: string
  /** A photo stored in the user's account, and which part of it the card shows (0 to 100). */
  photo?: unknown
  photoX?: number
  photoY?: number
  /** Present only when the user shared them for this workout. */
  heartRate?: number
  effort?: number
  createdAt: string
}

export interface Workout extends WorkoutRecord {
  key: string
}

/** Kept on this device only. */
export interface PrivateStats {
  heartRate?: number
  effort?: number
}

/** Everything the screens need. Bluesky in real use, a stand-in for previews and tests. */
export interface Store {
  did: string
  getProfile(): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>
  listWorkouts(): Promise<Workout[]>
  saveWorkout(w: Workout): Promise<void>
  deleteWorkout(key: string): Promise<void>
  /** Stores a photo in the user's account. It is kept only once a workout refers to it. */
  uploadPhoto(image: Blob): Promise<unknown>
  getPhoto(photo: unknown): Promise<Blob>
  /** Makes a public Bluesky post and returns its address. */
  post(text: string, image: Blob, alt: string): Promise<string>
  /** Removes every Streak Beat record. Bluesky posts and other apps are left alone. */
  deleteAll(): Promise<void>
}

export const newKey = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

const wholeNumber = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : undefined

/** The stored photo's ID, whether read raw or through the API client. */
export function photoId(photo: unknown): string | null {
  const ref = (photo as { ref?: { $link?: string } } | null | undefined)?.ref
  if (!ref || typeof ref !== 'object') return null
  return ref.$link ?? String(ref)
}

/** Other tools can edit these records, so check them before use. */
export function parseWorkout(key: string, value: unknown): Workout | null {
  const v = (value ?? {}) as Record<string, unknown>
  const durationSeconds = wholeNumber(v.durationSeconds, 1, 86400)
  if (typeof v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !durationSeconds) return null
  const t = new Date(`${v.date}T00:00:00Z`)
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== v.date) return null
  const photo = photoId(v.photo) ? { photo: v.photo, photoX: wholeNumber(v.photoX, 0, 100), photoY: wholeNumber(v.photoY, 0, 100) } : {}
  return {
    ...photo,
    key,
    date: v.date,
    activity: typeof v.activity === 'string' ? v.activity : 'other',
    durationSeconds,
    distanceMeters: wholeNumber(v.distanceMeters, 1, 5e6),
    note: typeof v.note === 'string' && v.note ? v.note : undefined,
    heartRate: wholeNumber(v.heartRate, 30, 250),
    effort: wholeNumber(v.effort, 1, 10),
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : '',
  }
}

const isMissing = (e: unknown) => {
  const x = e as { error?: string; message?: string }
  return x?.error === 'RecordNotFound' || /could not locate record/i.test(x?.message ?? '')
}

/** Drops empty fields, so nothing unset is ever written. */
const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))

export function blueskyStore(agent: Agent, did: string): Store {
  const repo = agent.com.atproto.repo
  return {
    did,
    async getProfile() {
      try {
        const res = await repo.getRecord({ repo: did, collection: COLLECTION_PROFILE, rkey: 'self' })
        return res.data.value as unknown as Profile
      } catch (e) {
        // Only "no such record" means a new user. A dropped connection must not look like one.
        if (isMissing(e)) return null
        throw e
      }
    },
    async saveProfile(p) {
      await repo.putRecord({
        repo: did, collection: COLLECTION_PROFILE, rkey: 'self',
        record: { ...clean(p), $type: COLLECTION_PROFILE }, validate: false,
      })
    },
    async listWorkouts() {
      const out: Workout[] = []
      let cursor: string | undefined
      do {
        const res = await repo.listRecords({ repo: did, collection: COLLECTION_WORKOUT, limit: 100, cursor })
        for (const r of res.data.records) {
          const w = parseWorkout(r.uri.split('/').pop()!, r.value)
          if (w) out.push(w)
        }
        cursor = res.data.cursor
      } while (cursor)
      return out
    },
    async saveWorkout({ key, ...rec }) {
      // The key is chosen before saving, so trying again never makes a second copy.
      await repo.putRecord({
        repo: did, collection: COLLECTION_WORKOUT, rkey: key,
        record: { ...clean(rec), $type: COLLECTION_WORKOUT }, validate: false,
      })
    },
    async deleteWorkout(key) {
      await repo.deleteRecord({ repo: did, collection: COLLECTION_WORKOUT, rkey: key })
    },
    async uploadPhoto(image) {
      const res = await agent.uploadBlob(new Uint8Array(await image.arrayBuffer()), { encoding: 'image/jpeg' })
      return res.data.blob
    },
    async getPhoto(photo) {
      const res = await agent.com.atproto.sync.getBlob({ did, cid: photoId(photo)! })
      return new Blob([res.data as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
    },
    post: (text, image, alt) => postToBluesky(agent, text, image, alt),
    async deleteAll() {
      for (const collection of [COLLECTION_WORKOUT, COLLECTION_PROFILE]) {
        let cursor: string | undefined
        do {
          const res = await repo.listRecords({ repo: did, collection, limit: 100, cursor })
          const writes = res.data.records.map((r) => ({
            $type: 'com.atproto.repo.applyWrites#delete' as const,
            collection,
            rkey: r.uri.split('/').pop()!,
          }))
          if (writes.length) await repo.applyWrites({ repo: did, writes })
          cursor = res.data.cursor
        } while (cursor)
      }
    },
  }
}

// ── heart rate and effort, on this device ──
const privateKey = (did: string) => `streakbeat:${did}:private`

export function loadPrivate(did: string): Record<string, PrivateStats> {
  try {
    return JSON.parse(localStorage.getItem(privateKey(did)) || '{}') ?? {}
  } catch {
    return {}
  }
}

export function savePrivate(did: string, key: string, stats: PrivateStats | null) {
  const all = loadPrivate(did)
  const kept = stats ? clean(stats) : {}
  if (Object.keys(kept).length) all[key] = kept
  else delete all[key]
  localStorage.setItem(privateKey(did), JSON.stringify(all))
}

export const clearPrivate = (did: string) => localStorage.removeItem(privateKey(did))

/**
 * Saves a workout, putting heart rate and effort in the public record only when shared.
 * The device copy is written first, so turning sharing off can never lose the numbers.
 */
export async function saveWithPrivacy(store: Store, w: Workout, stats: PrivateStats, share: boolean): Promise<Workout> {
  const { heartRate: _h, effort: _e, ...pub } = w
  const rec: Workout = share ? { ...pub, ...stats } : pub
  const before = loadPrivate(store.did)[w.key] ?? null
  savePrivate(store.did, w.key, stats)
  try {
    await store.saveWorkout(rec)
  } catch (e) {
    savePrivate(store.did, w.key, before)
    throw e
  }
  return rec
}
