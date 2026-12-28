// The streak card, its caption, and where it goes. Adapted from shipit.
import { RichText, type Agent } from '@atproto/api'
import { activityById } from './config'
import type { Units, Workout } from './data'
import { duration, fromMeters, pace, shortDate } from './format'
import { addDays, streakOn, streakStatus } from './streak'

export const W = 1080
export type Shape = 'post' | 'story'
/** 4:5 for Bluesky and the Instagram feed, 9:16 for Stories. */
export const HEIGHT: Record<Shape, number> = { post: 1350, story: 1920 }
export const MAX_POST = 300

/** Everything the card may show. Heart rate, effort and notes are deliberately not here. */
export interface Card {
  streak: number
  alive: boolean
  date: string
  when: string
  phrase: string
  stats: [string, string][]
}

/** The card for a workout, or null when its day is under 30 minutes. */
export function cardFor(w: Workout, workouts: Workout[], units: Units, today: string): Card | null {
  const streak = streakOn(workouts, w.date)
  if (!streak) return null
  const now = streakStatus(workouts, today)
  const activity = activityById(w.activity)
  const date = shortDate(w.date)
  const stats: [string, string][] = [[activity.name, duration(w.durationSeconds)]]
  if (w.distanceMeters) {
    stats.push(['Distance', `${fromMeters(w.distanceMeters, units)} ${units}`], ['Pace', pace(w.durationSeconds, w.distanceMeters, units)])
  }
  return {
    streak,
    alive: now.current > 0 && w.date > addDays(now.safeUntil!, -2 - now.current),
    date,
    when: w.date === today ? 'today' : w.date === addDays(today, -1) ? 'yesterday' : `on ${date}`,
    phrase: `${Math.max(1, Math.floor(w.durationSeconds / 60))} minute ${activity.phrase}`,
    stats,
  }
}

export const title = (c: Card) => `Day ${c.streak}.${!c.alive ? '' : c.streak === 1 ? ' Streak started.' : ' Streak alive.'}`
export const caption = (c: Card) => `${title(c)} ${c.phrase} ${c.when}. #StreakBeat`
export const altText = (c: Card, photo: boolean) =>
  `Streak Beat card${photo ? ' over a photo' : ''}: ${c.streak} day streak, ${c.date}. ${c.stats.map((s) => s.join(' ')).join(', ')}.`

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
export async function loadPhoto(file: File): Promise<Photo> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
  const image = document.createElement('canvas')
  image.width = Math.max(1, Math.round(bmp.width * s))
  image.height = Math.max(1, Math.round(bmp.height * s))
  image.getContext('2d')!.drawImage(bmp, 0, 0, image.width, image.height)
  bmp.close()
  return { image, fx: 0.5, fy: 0.4 }
}

const FONT = '"Archivo Variable", Archivo, system-ui, sans-serif'
export const loadFonts = () =>
  Promise.all([500, 700, 800].map((w) => document.fonts.load(`${w} 40px ${FONT}`, 'day 13'))).catch(() => [])

export function drawCard(canvas: HTMLCanvasElement, card: Card, photo: Photo | null, shape: Shape) {
  const H = HEIGHT[shape]
  const PAD = 72
  // In Stories, stay clear of Instagram's own bars at the top and bottom.
  const top = shape === 'story' ? 250 : 64
  const bottom = H - (shape === 'story' ? 300 : 64)
  if (canvas.width !== W) canvas.width = W
  if (canvas.height !== H) canvas.height = H
  const ctx = canvas.getContext('2d')!
  const font = (weight: number, size: number) => (ctx.font = `${weight} ${size}px ${FONT}`)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.shadowColor = 'transparent'

  ctx.fillStyle = '#14213D'
  ctx.fillRect(0, 0, W, H)
  if (photo) {
    const b = photoBox(photo.image.width, photo.image.height, W, H, photo.fx, photo.fy)
    ctx.drawImage(photo.image, b.x, b.y, b.w, b.h)
    let g = ctx.createLinearGradient(0, 0, 0, top + 130)
    g.addColorStop(0, 'rgba(20,33,61,.8)')
    g.addColorStop(1, 'rgba(20,33,61,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, top + 130)
    g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0.46, 'rgba(20,33,61,0)')
    g.addColorStop(0.7, 'rgba(20,33,61,.85)')
    g.addColorStop(1, 'rgba(20,33,61,.96)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.shadowColor = 'rgba(20,33,61,.9)'
    ctx.shadowBlur = 14
  }

  ctx.fillStyle = '#FFF'
  font(800, 40)
  ctx.fillText('Streak Beat', PAD, top + 36)
  font(500, 40)
  ctx.textAlign = 'right'
  ctx.fillText(card.date, W - PAD, top + 36)
  ctx.textAlign = 'left'

  // stats, spread from edge to edge
  const widths = card.stats.map(([label, value]) => {
    font(700, 52)
    const v = ctx.measureText(value).width
    font(500, 34)
    return Math.max(v, ctx.measureText(label).width)
  })
  const gap = card.stats.length > 1 ? (W - PAD * 2 - widths.reduce((a, b) => a + b, 0)) / (card.stats.length - 1) : 0
  let x = PAD
  card.stats.forEach(([label, value], i) => {
    font(500, 34)
    ctx.fillText(label, x, bottom - 66)
    font(700, 52)
    ctx.fillText(value, x, bottom - 8)
    x += widths[i] + gap
  })

  // the 30 bars, one per minute
  const barsTop = bottom - 206
  ctx.fillStyle = '#FFB27D'
  for (let i = 0; i < 30; i++) {
    ctx.beginPath()
    ctx.roundRect(PAD + (i * (W - PAD * 2 - 16)) / 29, barsTop, 16, 66, 8)
    ctx.fill()
  }

  // the streak number: larger when there's no photo, as in the Done design
  ctx.fillStyle = '#FFF'
  const text = String(card.streak)
  const side = photo ? 54 : 66
  font(700, side)
  const sideWidth = ctx.measureText('streak').width
  let size = photo ? 300 : 560
  font(800, size)
  const room = W - PAD * 2 - sideWidth - 28
  const natural = ctx.measureText(text).width
  if (natural > room) size = Math.floor((size * room) / natural)
  font(800, size)
  const base = photo ? barsTop - 46 : barsTop - (shape === 'story' ? 200 : 130)
  ctx.fillText(text, PAD - size * 0.03, base)
  const sx = PAD + ctx.measureText(text).width + 24
  font(700, side)
  ctx.fillText('day', sx, base - side * 1.12)
  ctx.fillText('streak', sx, base)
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
