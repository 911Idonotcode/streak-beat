const NS = 'io.github.911idonotcode.streakbeat'
export const COLLECTION_PROFILE = `${NS}.profile`
export const COLLECTION_WORKOUT = `${NS}.workout`

export interface Activity {
  id: string
  name: string
  /** As in "45 minute run". */
  phrase: string
  recovery?: boolean
  distance?: boolean
}

export const ACTIVITIES: Activity[] = [
  { id: 'run', name: 'Run', phrase: 'run', distance: true },
  { id: 'walk', name: 'Walk', phrase: 'walk', distance: true },
  { id: 'ride', name: 'Ride', phrase: 'ride', distance: true },
  { id: 'swim', name: 'Swim', phrase: 'swim', distance: true },
  { id: 'strength', name: 'Strength', phrase: 'strength workout' },
  { id: 'other', name: 'Other', phrase: 'workout', distance: true },
  { id: 'easy-walk', name: 'Easy walk', phrase: 'easy walk', recovery: true, distance: true },
  { id: 'stretching', name: 'Stretching', phrase: 'stretch', recovery: true },
  { id: 'sauna', name: 'Sauna', phrase: 'sauna session', recovery: true },
]

export const activityById = (id: string) => ACTIVITIES.find((a) => a.id === id) ?? ACTIVITIES.find((a) => a.id === 'other')!
