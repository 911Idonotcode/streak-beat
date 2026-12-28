const NS = 'io.github.911idonotcode.streakbeat'
export const COLLECTION_PROFILE = `${NS}.profile`
export const COLLECTION_WORKOUT = `${NS}.workout`

export interface Activity {
  id: string
  name: string
  recovery?: boolean
  distance?: boolean
}

export const ACTIVITIES: Activity[] = [
  { id: 'run', name: 'Run', distance: true },
  { id: 'walk', name: 'Walk', distance: true },
  { id: 'ride', name: 'Ride', distance: true },
  { id: 'swim', name: 'Swim', distance: true },
  { id: 'strength', name: 'Strength' },
  { id: 'other', name: 'Other', distance: true },
  { id: 'easy-walk', name: 'Easy walk', recovery: true, distance: true },
  { id: 'stretching', name: 'Stretching', recovery: true },
  { id: 'sauna', name: 'Sauna', recovery: true },
]

export const activityById = (id: string) => ACTIVITIES.find((a) => a.id === id) ?? ACTIVITIES.find((a) => a.id === 'other')!
