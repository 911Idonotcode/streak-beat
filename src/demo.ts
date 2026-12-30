// A pretend account for previews. Development only; never included in the live site.
import { photoId, type Profile, type Store, type Workout } from './data'
import { addDays } from './streak'

export function demoStore(kind: string, today: string): Store {
  let profile: Profile | null = kind === 'new' ? null : { name: 'Sample', units: 'mi', createdAt: '' }
  const photos = new Map<string, Blob>()
  const map = new Map<string, Workout>()
  const add = (back: number, activity: string, min: number, more: Partial<Workout> = {}) => {
    const key = `d${map.size}`
    map.set(key, { key, date: addDays(today, -back), activity, durationSeconds: min * 60, createdAt: String(1000 - back), ...more })
  }
  const offset = kind === 'risk' ? 1 : kind === 'reset' ? 2 : 0
  if (kind !== 'new' && kind !== 'empty') {
    const acts = ['stretching', 'run', 'strength', 'easy-walk', 'ride', 'run', 'walk', 'swim', 'run', 'sauna', 'run', 'ride']
    acts.forEach((a, i) => add(i + 1 + offset, a, i === 0 ? 35 : 45, a === 'run' ? { distanceMeters: 7242, ...(i === 1 ? { note: 'Windy along the river, but worth it.' } : {}) } : a === 'ride' ? { distanceMeters: 19000 } : {}))
    add(16 + offset, 'walk', 20, { note: 'Short one. Knee felt better.' })
    for (let i = 0; i < 21; i++) add(20 + i, 'walk', 30)
  }
  return {
    did: 'did:plc:demo',
    getProfile: async () => profile,
    saveProfile: async (p) => void (profile = p),
    listWorkouts: async () => [...map.values()],
    saveWorkout: async (w) => {
      if (kind === 'fail') throw new Error('offline')
      map.set(w.key, w)
    },
    deleteWorkout: async (k) => void map.delete(k),
    uploadPhoto: async (image) => {
      const id = `demo${photos.size}`
      photos.set(id, image)
      return { ref: { $link: id } }
    },
    getPhoto: async (p) => photos.get(photoId(p)!)!,
    post: async () => 'at://did:plc:demo/app.bsky.feed.post/demo',
    deleteAll: async () => { map.clear(); profile = null },
  }
}
