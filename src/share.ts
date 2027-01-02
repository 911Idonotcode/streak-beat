// The streak card, its caption, and where it goes. Adapted from shipit.
import { RichText, type Agent } from '@atproto/api'
import { activityById } from './config'
import type { Units, Workout } from './data'
import { duration, fromMeters, pace, shortDate } from './format'
import { addDays, streakOn, streakStatus } from './streak'
import { contours } from './topo'

export const W = 1080
/** `post` is for Bluesky and the feed. Instagram posts are `square`, because Instagram crops taller pictures to a square. */
export type Shape = 'post' | 'square' | 'story'
/** 4:5 for Bluesky and the Instagram feed, 9:16 for Stories. */
export const HEIGHT: Record<Shape, number> = { post: 1350, square: 1080, story: 1920 }
export const MAX_POST = 300
export const MAX_MESSAGE = 140
/** On everything shared: in Bluesky captions, and printed on the picture, because Instagram takes no caption from a website. */
export const HASHTAG = '#echaleganas'
/** Adds the app's hashtags to a caption, leaving out any it already has. */
export const withTags = (text: string) =>
  [text, ...['#StreakIt', HASHTAG].filter((t) => !text.toLowerCase().split(/\s+/).includes(t.toLowerCase()))].join(' ')

/** Everything the card may show. Heart rate is only ever in `stats`, and only when asked for. Effort never is. */
export interface Card {
  streak: number
  message?: string
  alive: boolean
  /** As "2026-12-28" */
  date: string
  when: string
  phrase: string
  stats: [string, string][]
}

/** `heartRate` is passed in only where it may be shown: the user's own feed, or a card they chose to show it on. */
export function cardFor(w: Workout, workouts: Workout[], units: Units, today: string, heartRate?: number): Card {
  const streak = streakOn(workouts, w.date)
  const minutes = Math.max(1, Math.floor(w.durationSeconds / 60))
  const now = streakStatus(workouts, today)
  const activity = activityById(w.activity)
  const stats: [string, string][] = [[activity.name, duration(w.durationSeconds)]]
  if (w.distanceMeters) {
    stats.push(['Distance', `${fromMeters(w.distanceMeters, units)} ${units}`], ['Pace', pace(w.durationSeconds, w.distanceMeters, units)])
  }
  if (heartRate) stats.push(['Heart rate', `${heartRate} bpm`])
  return {
    streak,
    message: w.note,
    alive: streak > 0 && now.current > 0 && w.date > addDays(now.safeUntil!, -2 - now.current),
    date: w.date,
    when: w.date === today ? 'today' : w.date === addDays(today, -1) ? 'yesterday' : `on ${shortDate(w.date)}`,
    phrase: `${minutes} minute ${activity.phrase}`,
    stats,
  }
}

export const title = (c: Card) => `Day ${c.streak}.${!c.alive ? '' : c.streak === 1 ? ' Streak started.' : ' Streak alive.'}`
export function caption(c: Card): string {
  return withTags(`${title(c)} ${c.message || `${c.phrase} ${c.when}.`}`)
}
export const altText = (c: Card, photo: boolean) =>
  `STREAK IT card${photo ? ' over a photo' : ''}: ${c.streak} day streak, ${shortDate(c.date)}. ${c.stats.map((s) => s.join(' ')).join(', ')}.`

// ── drawing ──
export interface Photo {
  image: HTMLCanvasElement
  /** Which part shows when it's cropped: 0 is left or top, 1 is right or bottom. */
  fx: number
  fy: number
}

/** Where to draw a photo so it always covers the card. */
export function photoBox(pw: number, ph: number, w: number, h: number, fx: number, fy: number) {
  const s = Math.max(w / pw, h / ph)
  return { x: (w - pw * s) * fx, y: (h - ph * s) * fy, w: pw * s, h: ph * s }
}

/** Redraws the photo at a workable size. This also drops hidden data, such as the location. */
export async function loadPhoto(file: Blob, longest = 2000): Promise<Photo> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const s = Math.min(1, longest / Math.max(bmp.width, bmp.height))
  const image = document.createElement('canvas')
  image.width = Math.max(1, Math.round(bmp.width * s))
  image.height = Math.max(1, Math.round(bmp.height * s))
  image.getContext('2d')!.drawImage(bmp, 0, 0, image.width, image.height)
  bmp.close()
  return { image, fx: 0.5, fy: 0.4 }
}

export const FONT = '"Archivo Variable", Archivo, system-ui, sans-serif'
/** The app's name is always in capitals and italics. */
const NAME_FONT = `italic 800 52px ${FONT}`
function drawName(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.font = NAME_FONT
  const second = x + ctx.measureText('STREAK ').width + 8 // a slightly wider gap, so it reads as two words
  ctx.fillText('STREAK', x, y)
  ctx.fillText('IT', second, y)
}

/** Digital numbers, like the date printed on photos by a point-and-shoot camera. */
const STAMP_FONT = '34px "DSEG7 Classic"'
/** "2026-12-28" becomes 12, 28 and '26. */
export const stampParts = (date: string) => {
  const [y, m, d] = date.split('-')
  return [String(Number(m)), String(Number(d)), `'${y.slice(2)}`]
}

/** Where the name and date sit. A Story leaves room above for Instagram's profile row, which covers the top of the picture. */
const HEADER: Record<Shape, number> = { post: 76, square: 76, story: 240 }

/** The name on the left and the date on the right, at the top of every card. A shared card has the hashtag under the name. */
export function drawHeader(ctx: CanvasRenderingContext2D, date: string, shape: Shape, pad: number, shared: boolean) {
  drawName(ctx, pad, HEADER[shape])
  if (shared) {
    ctx.font = `700 34px ${FONT}`
    for (let i = 0; i < 3; i++) ctx.fillText(HASHTAG, pad, HEADER[shape] + 46)
  }
  ctx.save()
  ctx.font = STAMP_FONT
  ctx.fillStyle = '#FFA23A'
  // Placed one part at a time: the font's own spaces are so narrow that "1 1" would read as 11.
  let x = W - pad
  for (const part of stampParts(date).reverse()) {
    x -= ctx.measureText(part).width
    for (let i = 0; i < 3; i++) ctx.fillText(part, x, HEADER[shape]) // repeated to deepen the shadow behind the thin digits
    x -= 22
  }
  ctx.restore()
}
export const loadFonts = () =>
  Promise.all([...[500, 700, 800].map((w) => `${w} 40px ${FONT}`), NAME_FONT, STAMP_FONT].map((f) => document.fonts.load(f, 'STREAK day 13'))).catch(() => [])

export function drawCard(canvas: HTMLCanvasElement, card: Card, photo: Photo | null, shape: Shape, scale = 1, shared = false) {
  const H = HEIGHT[shape]
  const PAD = 72
  // In Stories, stay clear of Instagram's own bar at the bottom.
  const bottom = H - (shape === 'story' ? 300 : 64)
  // over a photo, the bars and number are smaller so they cover less of it
  const barHeight = photo ? 44 : 66
  const barsEnd = bottom - 140
  const barsTop = barsEnd - barHeight
  const [cw, ch] = [Math.round(W * scale), Math.round(H * scale)]
  if (canvas.width !== cw) canvas.width = cw
  if (canvas.height !== ch) canvas.height = ch
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(cw / W, 0, 0, ch / H, 0, 0)
  const font = (weight: number, size: number) => (ctx.font = `${weight} ${size}px ${FONT}`)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.shadowColor = 'transparent'

  const shadow = (blur: number, strength: number) => {
    ctx.shadowColor = `rgba(20,33,61,${strength})`
    ctx.shadowBlur = blur * scale // shadows ignore the scale set above
  }

  ctx.fillStyle = '#14213D'
  ctx.fillRect(0, 0, W, H)
  if (photo) {
    const b = photoBox(photo.image.width, photo.image.height, W, H, photo.fx, photo.fy)
    ctx.drawImage(photo.image, b.x, b.y, b.w, b.h)
    const fade = HEADER[shape] + (shared ? 160 : 110)
    let g = ctx.createLinearGradient(0, 0, 0, fade)
    g.addColorStop(0, `rgba(20,33,61,${shape === 'story' ? 0.7 : 0.8})`)
    g.addColorStop(1, 'rgba(20,33,61,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, fade)
    // the photo stays clear down to the bars, and the blue starts below them
    g = ctx.createLinearGradient(0, barsEnd, 0, H)
    g.addColorStop(0, 'rgba(20,33,61,0)')
    // a Story has a lot of picture below the text, so it is only tinted there
    g.addColorStop(Math.min(1, 70 / (H - barsEnd)), `rgba(20,33,61,${shape === 'story' ? 0.55 : 0.82})`)
    g.addColorStop(1, `rgba(20,33,61,${shape === 'story' ? 0.35 : 0.96})`)
    ctx.fillStyle = g
    ctx.fillRect(0, barsEnd, W, H - barsEnd)
    shadow(14, 0.9)
  } else {
    contours(ctx, W, H)
    // quieter lines behind the bars and small text
    const g = ctx.createLinearGradient(0, barsTop - 130, 0, barsTop)
    g.addColorStop(0, 'rgba(20,33,61,0)')
    g.addColorStop(1, 'rgba(20,33,61,.8)')
    ctx.fillStyle = g
    ctx.fillRect(0, barsTop - 130, W, H)
    shadow(18, 1)
  }

  ctx.fillStyle = '#FFF'
  drawHeader(ctx, card.date, shape, PAD, shared)

  // stats, spread from edge to edge
  const measure = (k: number) => card.stats.map(([label, value]) => {
    font(700, 52 * k)
    const v = ctx.measureText(value).width
    font(500, 34 * k)
    return Math.max(v, ctx.measureText(label).width)
  })
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
  const space = W - PAD * 2 - 40 * (card.stats.length - 1)
  const k = Math.min(1, space / sum(measure(1))) // four long stats get a little smaller to fit
  const widths = measure(k)
  const gap = card.stats.length > 1 ? (W - PAD * 2 - sum(widths)) / (card.stats.length - 1) : 0
  let x = PAD
  card.stats.forEach(([label, value], i) => {
    font(500, 34 * k)
    ctx.fillText(label, x, bottom - 66)
    font(700, 52 * k)
    ctx.fillText(value, x, bottom - 8)
    x += widths[i] + gap
  })

  // the 30 bars
  shadow(10, 0.7)
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = '#FFB27D'
    ctx.beginPath()
    ctx.roundRect(PAD + (i * (W - PAD * 2 - 16)) / 29, barsTop, 16, barHeight, 8)
    ctx.fill()
  }

  // the big number: larger when there's no photo
  ctx.fillStyle = '#FFF'
  const text = String(card.streak)
  const beside = ['day', 'streak']
  const side = photo ? 40 : 66
  font(700, side)
  const sideWidth = Math.max(...beside.map((t) => ctx.measureText(t).width))
  let size = photo ? 200 : 560
  font(800, size)
  const room = W - PAD * 2 - sideWidth - 28
  const natural = ctx.measureText(text).width
  if (natural > room) size = Math.floor((size * room) / natural)
  size = Math.round(size * 0.7) // the owner asked for a smaller number
  font(800, size)
  const base = photo ? barsTop - 32 : barsTop - (shape === 'story' ? 200 : 130)
  const sx = PAD + ctx.measureText(text).width + (photo ? 18 : 24)
  // layered shadows keep white text readable, even over something white in a photo
  for (const blur of photo ? [60, 30, 12] : [18, 18, 18]) {
    shadow(blur, 0.9)
    font(800, size)
    ctx.fillText(text, PAD - size * 0.03, base)
    font(700, side)
    ctx.fillText(beside[0], sx, base - side * 1.12)
    ctx.fillText(beside[1], sx, base)
  }
}

/** JPEG under Bluesky's image limit. */
export async function toJpeg(canvas: HTMLCanvasElement, maxBytes = 950_000): Promise<Blob> {
  let blob: Blob | null = null
  for (const q of [0.92, 0.85, 0.78, 0.7, 0.6, 0.5]) {
    blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q))
    if (blob && blob.size <= maxBytes) return blob
  }
  if (!blob) throw new Error('Could not make the picture')
  return blob
}

// ── sharing ──
export const postLength = (text: string) => new RichText({ text }).graphemeLength

export async function postToBluesky(agent: Agent, text: string, image: Blob, alt: string): Promise<string> {
  const rt = new RichText({ text })
  await rt.detectFacets(agent) // links, #tags and @mentions
  const { data } = await agent.uploadBlob(new Uint8Array(await image.arrayBuffer()), { encoding: 'image/jpeg' })
  const res = await agent.post({
    text: rt.text,
    facets: rt.facets,
    embed: { $type: 'app.bsky.embed.images', images: [{ image: data.blob, alt, aspectRatio: { width: W, height: HEIGHT.post } }] },
    createdAt: new Date().toISOString(),
  })
  return res.uri
}

/** bsky.app address for a post. */
export function postUrl(uri: string) {
  const [, , did, , rkey] = uri.split('/')
  return `https://bsky.app/profile/${did}/post/${rkey}`
}

/** Opens the phone's share menu, or downloads the picture where there isn't one. */
export async function shareImage(image: Blob, name: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([image], name, { type: 'image/jpeg' })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return 'downloaded'
}
