// The Home feed: every workout as a card, with a message underneath.
import type { Units, Workout } from './data'
import { activityById } from './config'
import { duration, esc, plural } from './format'
import { MAX_MESSAGE, altText, cardFor, drawCard, loadFonts, loadPhoto, postLength, type Photo } from './share'
import { feed } from './stats'

interface Options {
  workouts: Workout[]
  units: Units
  today: string
  limit: number
  photo: (w: Workout) => Promise<Blob>
  /** Only the user sees their own feed, so it can show heart rate kept on this phone. */
  heartRate: (w: Workout) => number | undefined
  saveMessage: (w: Workout, message: string) => Promise<Workout>
  share: (key: string) => void
  edit: (key: string) => void
  problem: (e: unknown, doing: string) => string
}

/** A photo with the part of it the card should show. */
export async function savedPhoto(blob: Blob, w: Workout, longest?: number): Promise<Photo> {
  return { ...(await loadPhoto(blob, longest)), fx: (w.photoX ?? 50) / 100, fy: (w.photoY ?? 40) / 100 }
}

/** Shows how much of the message is left, and says whether it fits. */
export function countMessage(text: string, out: HTMLElement): boolean {
  const left = MAX_MESSAGE - postLength(text.trim())
  out.textContent = left < 0 ? `${-left} characters too long` : `${left} characters left`
  return left >= 0
}

let watcher: IntersectionObserver | null = null

export function renderFeed(root: HTMLElement, o: Options) {
  const items = feed(o.workouts, o.today)
  const byKey = new Map(o.workouts.map((w) => [w.key, w]))
  let shown = 0
  root.innerHTML = items
    .map((item) => {
      if ('rest' in item) return shown < o.limit ? `<p class="rest"><span>${plural(item.rest, 'rest day')}</span></p>` : ''
      if (shown++ >= o.limit) return ''
      const w = item.workout
      return `<article class="post" data-key="${esc(w.key)}" aria-label="${esc(activityById(w.activity).name)}, ${duration(w.durationSeconds)}">
        <canvas role="img" aria-label="${esc(altText(cardFor(w, o.workouts, o.units, o.today, o.heartRate(w)), !!w.photo))}"></canvas><div class="under"></div></article>`
    })
    .join('')

  root.querySelectorAll<HTMLElement>('.post').forEach((el) => under(el))

  function under(el: HTMLElement) {
    const w = byKey.get(el.dataset.key!)!
    const box = el.querySelector<HTMLElement>('.under')!
    box.innerHTML = `${w.note ? `<p class="said">${esc(w.note)}</p>` : ''}
      <div class="acts"><button type="button" data-say>${w.note ? 'Edit message' : 'Add a message'}</button><button type="button" data-share>Photo and share</button><button type="button" data-edit>Edit</button></div>`
    box.querySelector('[data-share]')!.addEventListener('click', () => o.share(w.key))
    box.querySelector('[data-edit]')!.addEventListener('click', () => o.edit(w.key))
    box.querySelector('[data-say]')!.addEventListener('click', () => write(el, w, box))
  }

  function write(el: HTMLElement, w: Workout, box: HTMLElement) {
    box.innerHTML = `<form><label class="field">Message<textarea rows="3">${esc(w.note ?? '')}</textarea></label>
      <p class="muted"><span data-left></span>. Anyone can see it.</p><p class="error" role="alert"></p>
      <div class="two"><button type="button" class="second">Cancel</button><button class="cta small">Save</button></div></form>`
    const text = box.querySelector('textarea')!
    const save = box.querySelector<HTMLButtonElement>('.cta')!
    const check = () => { save.disabled = !countMessage(text.value, box.querySelector('[data-left]')!) }
    text.addEventListener('input', check)
    check()
    text.focus({ preventScroll: true })
    box.scrollIntoView({ block: 'center' })
    text.setSelectionRange(text.value.length, text.value.length)
    box.querySelector('.second')!.addEventListener('click', () => under(el))
    box.querySelector('form')!.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (save.disabled) return
      save.disabled = text.disabled = true
      try {
        byKey.set(w.key, await o.saveMessage(w, text.value.trim()))
        under(el)
      } catch (err) {
        box.querySelector('.error')!.textContent = o.problem(err, 'save your message')
        save.disabled = text.disabled = false
      }
    })
  }

  // Pictures use a lot of memory on a phone, so only the cards near the screen are drawn.
  watcher?.disconnect()
  const near = new Set<Element>()
  async function paint(el: HTMLElement) {
    const w = byKey.get(el.dataset.key!)!
    const canvas = el.querySelector('canvas')!
    const card = cardFor(w, o.workouts, o.units, o.today, o.heartRate(w))
    const scale = Math.min(1, ((canvas.clientWidth || 358) * Math.min(2, devicePixelRatio || 1)) / 1080)
    await loadFonts()
    if (!near.has(el)) return
    drawCard(canvas, card, null, 'post', scale)
    if (!w.photo) return
    try {
      const photo = await savedPhoto(await o.photo(w), w, 1000)
      if (near.has(el)) drawCard(canvas, card, photo, 'post', scale)
    } catch {
      /* the plain card stays; it tries again next time it scrolls into view */
    }
  }
  watcher = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          near.add(target)
          paint(target as HTMLElement)
        } else if (near.delete(target)) target.querySelector('canvas')!.width = 0
      }
    },
    { rootMargin: '900px 0px' },
  )
  root.querySelectorAll('.post').forEach((el) => watcher!.observe(el))
}
