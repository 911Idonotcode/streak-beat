// The streak stats card: the current streak, and everything ever logged, over map contour lines.
import { activityById } from './config'
import type { Units, Workout } from './data'
import { fromMeters, hours, plural, shortDate } from './format'
import { FONT, HEIGHT, W, type Shape } from './share'
import { allTime } from './stats'
import { streakStatus } from './streak'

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
export const summaryCaption = (s: Summary) => [headline(s), `All time: ${list(s)}.`, '#StreakBeat'].filter(Boolean).join(' ')
export const summaryAlt = (s: Summary) =>
  ['Streak Beat stats card over map contour lines:', headline(s), s.longest && `Longest streak ${s.longest}.`, `All time: ${s.workouts}, ${s.time}. ${list(s)}.`].filter(Boolean).join(' ')

// ── drawing ──
const LINES = { orange: '255,178,125', gray: '214,220,232' }
export type LineColor = keyof typeof LINES

/** Made-up hills, always the same ones: [across, down, width, height of the hill]. */
const HILLS = [
  [0.86, 0.17, 0.3, 1], [0.6, 0.33, 0.24, 0.55], [0.1, 0.24, 0.26, 0.5], [1.02, 0.56, 0.3, 0.7],
  [0.3, 0.62, 0.32, 0.65], [0.72, 0.86, 0.3, 0.75], [0.04, 0.98, 0.28, 0.6], [0.4, 0.02, 0.22, -0.45],
]
function contours(ctx: CanvasRenderingContext2D, H: number, color: LineColor) {
  const step = 12
  const cols = Math.ceil(W / step)
  const rows = Math.ceil(H / step)
  const height = (x: number, y: number) => {
    let z = 0.07 * Math.sin(x * 9 + y * 4) + 0.06 * Math.sin(y * 11 - x * 5) + 0.03 * Math.sin(x * 23 + y * 17)
    for (const [hx, hy, r, h] of HILLS) z += h * Math.exp(-((x - hx) ** 2 + ((y - hy) * (H / W)) ** 2) / (2 * r * r * 0.55))
    return z * 15
  }
  const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => height((i * step) / W, (j * step) / H)))
  const thin = new Path2D()
  const thick = new Path2D() // every fifth line, as on a paper map
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const c = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
      for (let level = Math.ceil(Math.min(...c)); level <= Math.max(...c); level++) {
        // where this level crosses each side of the square
        const p: [number, number][] = []
        const cross = (a: number, b: number, x0: number, y0: number, x1: number, y1: number) => {
          if (a < level === b < level) return
          const t = (level - a) / (b - a)
          p.push([(i + x0 + (x1 - x0) * t) * step, (j + y0 + (y1 - y0) * t) * step])
        }
        cross(c[0], c[1], 0, 0, 1, 0)
        cross(c[1], c[2], 1, 0, 1, 1)
        cross(c[2], c[3], 1, 1, 0, 1)
        cross(c[3], c[0], 0, 1, 0, 0)
        const path = level % 5 ? thin : thick
        for (let k = 0; k + 1 < p.length; k += 2) {
          path.moveTo(...p[k])
          path.lineTo(...p[k + 1])
        }
      }
    }
  }
  ctx.lineCap = 'round'
  ctx.strokeStyle = `rgba(${LINES[color]},.34)`
  ctx.lineWidth = 2
  ctx.stroke(thin)
  ctx.strokeStyle = `rgba(${LINES[color]},.6)`
  ctx.lineWidth = 3.5
  ctx.stroke(thick)
}

export function drawSummary(canvas: HTMLCanvasElement, s: Summary, shape: Shape, color: LineColor = 'orange') {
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
  contours(ctx, H, color)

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
  font(800, 40)
  write('Streak Beat', PAD, top + 36)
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
