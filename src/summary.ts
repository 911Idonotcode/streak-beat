// The streak stats card: the current streak, and everything ever logged, over map contour lines.
import { activityById } from './config'
import type { Units, Workout } from './data'
import { fromMeters, hours, plural, shortDate } from './format'
import { FONT, HEIGHT, W, drawName, type Shape } from './share'
import { allTime } from './stats'
import { streakStatus } from './streak'
import { contours } from './topo'

/** Everything the card may show. Heart rate and effort are deliberately not here. */
export interface Summary {
  days: number
  beside: [string, string]
  /** Empty when the big number already is the longest streak. */
  longest: string
  date: string
  workouts: string
  time: string
  stats: [string, string][]
}

export function summaryFor(list: Workout[], units: Units, today: string): Summary {
  const st = streakStatus(list, today)
  const all = allTime(list)
  return {
    days: st.current || st.longest,
    beside: st.current ? ['day', 'streak'] : [`${st.longest === 1 ? 'day' : 'days'}, my`, 'longest streak'],
    longest: st.current ? plural(st.longest, 'day') : '',
    date: shortDate(today),
    workouts: plural(all.activities, 'workout'),
    time: hours(all.seconds),
    stats: all.each.map((a) => [activityById(a.activity).name, a.meters ? `${fromMeters(a.meters, units)} ${units}` : hours(a.seconds)]),
  }
}

const headline = (s: Summary) => (!s.days ? '' : s.longest ? `${s.days} day streak.` : `My longest streak: ${plural(s.days, 'day')}.`)
const list = (s: Summary) => s.stats.map((x) => x.join(' ')).join(', ')
export const summaryCaption = (s: Summary) => [headline(s), `All time: ${list(s)}.`, '#StreakIt'].filter(Boolean).join(' ')
export const summaryAlt = (s: Summary) =>
  ['STREAK IT stats card over map contour lines:', headline(s), s.longest && `Longest streak ${s.longest}.`, `All time: ${s.workouts}, ${s.time}. ${list(s)}.`].filter(Boolean).join(' ')

// ── drawing ──
export function drawSummary(canvas: HTMLCanvasElement, s: Summary, shape: Shape) {
  const H = HEIGHT[shape]
  const PAD = 72
  // In Stories, stay clear of Instagram's own bars at the top and bottom.
  const top = shape === 'story' ? 250 : 64
  const bottom = H - (shape === 'story' ? 300 : 64)
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const font = (weight: number, size: number) => (ctx.font = `${weight} ${size}px ${FONT}`)
  /** The largest size, up to `size`, at which the text fits. */
  const fit = (text: string, weight: number, size: number, room: number) => {
    font(weight, size)
    font(weight, Math.floor(size * Math.min(1, room / ctx.measureText(text).width)))
  }

  ctx.fillStyle = '#14213D'
  ctx.fillRect(0, 0, W, H)
  contours(ctx, W, H)

  const cols = s.stats.length <= 4 ? 2 : 3
  const rows = Math.ceil(s.stats.length / cols)
  const rowHeight = 132
  const gridTop = bottom - rows * rowHeight
  const allTimeAt = gridTop - 62

  // quieter lines behind the small text
  const g = ctx.createLinearGradient(0, allTimeAt - 220, 0, allTimeAt - 60)
  g.addColorStop(0, 'rgba(20,33,61,0)')
  g.addColorStop(1, 'rgba(20,33,61,.8)')
  ctx.fillStyle = g
  ctx.fillRect(0, allTimeAt - 220, W, H)

  ctx.fillStyle = '#FFF'
  ctx.shadowColor = '#14213D'
  ctx.shadowBlur = 18
  // drawn a few times so the shadow clears the lines away from the letters
  const write = (text: string, x: number, y: number) => { for (let i = 0; i < 4; i++) ctx.fillText(text, x, y) }
  for (let i = 0; i < 4; i++) drawName(ctx, PAD, top + 36)
  font(500, 40)
  ctx.textAlign = 'right'
  write(s.date, W - PAD, top + 36)
  ctx.textAlign = 'left'

  if (s.days) {
    const base = allTimeAt - (s.longest ? 220 : 150)
    font(700, 66)
    const side = Math.max(...s.beside.map((t) => ctx.measureText(t).width))
    fit(String(s.days), 800, 390, W - PAD * 2 - side - 28)
    write(String(s.days), PAD - 10, base)
    const x = PAD + ctx.measureText(String(s.days)).width + 18
    font(700, 66)
    write(s.beside[0], x, base - 74)
    write(s.beside[1], x, base)
    if (s.longest) {
      font(500, 40)
      write(`Longest streak: ${s.longest}`, PAD, base + 84)
    }
  }

  font(800, 46)
  write('All time', PAD, allTimeAt)
  const after = PAD + ctx.measureText('All time').width + 28
  const sums = `${s.workouts}, ${s.time}`
  fit(sums, 500, 40, W - PAD - after)
  ctx.textAlign = 'right'
  write(sums, W - PAD, allTimeAt)
  ctx.textAlign = 'left'
  ctx.fillStyle = '#FFB27D'
  ctx.fillRect(PAD, allTimeAt + 26, W - PAD * 2, 4)
  ctx.fillStyle = '#FFF'

  const width = (W - PAD * 2 + 28) / cols
  s.stats.forEach(([label, value], i) => {
    const x = PAD + (i % cols) * width
    const y = gridTop + Math.floor(i / cols) * rowHeight
    font(500, 34)
    write(label, x, y + 50)
    fit(value, 700, cols === 2 ? 62 : 52, width - 28)
    write(value, x, y + 112)
  })
  ctx.shadowColor = 'transparent'
}
