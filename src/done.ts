// The share screen: a card, a photo if the card takes one, and the two ways to share it.
import { esc } from './format'
import {
  HEIGHT, MAX_POST, W, loadFonts, loadPhoto, photoBox, postLength, postUrl, shareImage, toJpeg,
  type Photo, type Shape,
} from './share'

interface Options {
  heading: string
  caption: string
  alt: (photo: boolean) => string
  drawing: (canvas: HTMLCanvasElement, photo: Photo | null, shape: Shape) => void
  fileName: string
  /** The photo already saved with this workout, if any. */
  saved: (() => Promise<Photo>) | null
  /** Turns heart rate on the card on or off. Left out when the workout has none. */
  heart?: (on: boolean) => void
  /** Saves the photo, or removes it. `changed` is false when only its position moved. Leave out for a card with no photo. */
  savePhoto?: (photo: Photo | null, changed: boolean) => Promise<void>
  close: () => void
  post: (text: string, image: Blob, alt: string) => Promise<string>
  problem: (e: unknown, doing: string) => string
}

export function renderDone(app: HTMLElement, { heading, caption, alt, drawing, fileName, saved, heart, savePhoto, close, post, problem }: Options) {
  app.innerHTML = `<div class="screen done">
    <header><h1>${esc(heading)}</h1><p>Your card is ready to share.</p></header>
    <main>
      <div class="switch" role="group" aria-label="Card shape">
        <button type="button" data-shape="story">Story</button><button type="button" data-shape="square">Post</button></div>
      <div class="cardbox"><canvas role="img"></canvas></div>
      <div class="photo"${savePhoto ? '' : ' hidden'}>
        <label class="link filebtn"><span data-add>Add a photo</span><input type="file" accept="image/*"></label>
        <button type="button" class="link" data-remove hidden>Remove photo</button>
      </div>
      <p class="muted center"${savePhoto ? '' : ' hidden'}>Photos you save or post are public in your Bluesky account.<span data-tip hidden> Drag the photo to move it, and check it for anything that shows where you live or train.</span></p>
      ${heart ? '<section class="card"><label class="line"><span><b>Show heart rate</b><br><small></small></span><input type="checkbox" name="heart"></label></section>' : ''}
      <p class="error center" role="alert"></p>
      <button type="button" class="second" data-save hidden>Save photo</button>
      <form class="card" hidden>
        <label class="field">Your Bluesky post<textarea name="text" rows="4">${esc(caption)}</textarea></label>
        <p class="muted" data-count></p>
        <button class="cta">Post to Bluesky</button>
        <button type="button" class="link" data-cancel>Cancel</button>
      </form>
      <section class="card" data-posted hidden><h2>Posted to Bluesky</h2><a target="_blank" rel="noopener">See your post</a></section>
    </main>
    <div class="actions">
      <button type="button" class="cta" data-bluesky>Share to Bluesky</button>
      <button type="button" class="second tall" data-instagram>Share to Instagram</button>
      <button type="button" class="link plain" data-close>Not now</button>
      <p class="public">${heart ? 'Effort is never on the card.' : 'Heart rate and effort are not on this card.'}</p>
    </div></div>`

  const $ = <T extends HTMLElement = HTMLElement>(s: string) => app.querySelector<T>(s)!
  const canvas = $<HTMLCanvasElement>('canvas')
  const file = $<HTMLInputElement>('input[type=file]')
  const text = $<HTMLTextAreaElement>('textarea')
  const form = $<HTMLFormElement>('form')
  const error = (t: string) => { $('.error').textContent = t }
  let posted = false
  // Instagram gets the shape on screen. It starts on Story, because a shorter picture leaves blank space around it there.
  let shape: Shape = 'story'
  let before: Shape = shape // goes back to this after a Bluesky post, which always uses the post shape
  let photo: Photo | null = null
  let busy = false
  let dirty = false // the photo or its position isn't saved yet
  let changed = false // it's a different photo, or removed

  // The picture is made ahead of time: phones only open the share menu straight after a tap.
  let picture: Promise<Blob> | null = null
  let timer: number | undefined
  function draw() {
    drawing(canvas, photo, shape)
    canvas.setAttribute('aria-label', alt(!!photo))
    canvas.classList.toggle('movable', !!photo)
    // A photo that only moves sideways leaves up and down swipes to scroll the page.
    const sideways = photo && photoBox(photo.image.width, photo.image.height, W, HEIGHT[shape], 0, 0).h - HEIGHT[shape] <= 1
    canvas.style.touchAction = sideways ? 'pan-y' : ''
    app.querySelectorAll<HTMLElement>('[data-shape]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.shape === 'story') === (shape === 'story'))))
    $('[data-add]').textContent = photo ? 'Change photo' : 'Add a photo'
    $('[data-remove]').hidden = $('[data-tip]').hidden = !photo
    $('[data-save]').hidden = !dirty
    $('[data-save]').textContent = photo ? 'Save photo' : 'Save without the photo'
    $('[data-close]').textContent = dirty ? 'Close without saving' : posted ? 'Done' : 'Not now'
    picture = null
    clearTimeout(timer)
    timer = window.setTimeout(() => { getPicture().catch(() => {}) }, 150)
  }
  function getPicture() {
    clearTimeout(timer)
    return (picture ??= toJpeg(canvas))
  }

  app.querySelectorAll<HTMLElement>('[data-shape]').forEach((b) =>
    b.addEventListener('click', () => {
      if (busy) return
      compose(false) // Bluesky posts always use the post shape
      shape = b.dataset.shape as Shape
      draw()
    }),
  )
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0]
    file.value = ''
    if (!chosen || busy) return
    error('')
    try {
      photo = await loadPhoto(chosen)
      dirty = changed = true
      if (canvas.isConnected) draw()
    } catch {
      error('That photo couldn’t be opened. Try another one, or a screenshot of it.')
    }
  })
  $('[data-remove]').addEventListener('click', () => { if (busy) return
    photo = null
    dirty = changed = !!saved
    draw() })

  // Off every time, because sharing the card makes it public.
  const beat = app.querySelector<HTMLInputElement>('[name=heart]')
  const showHeart = () => {
    heart!(beat!.checked)
    $('.line small').textContent = beat!.checked ? 'On. Anyone who sees this card can see it.' : 'Off. It stays private.'
    draw()
  }
  beat?.addEventListener('change', showHeart)

  // Drag to choose which part of the photo shows.
  let from: { x: number; y: number; fx: number; fy: number; moving: boolean } | null = null
  canvas.addEventListener('pointerdown', (e) => {
    if (!photo || busy) return
    canvas.setPointerCapture(e.pointerId)
    from = { x: e.clientX, y: e.clientY, fx: photo.fx, fy: photo.fy, moving: false }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!from || !photo || busy) return
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y]
    if (!from.moving) {
      if (Math.hypot(dx, dy) < 8) return // just a tap so far
      if (canvas.style.touchAction && Math.abs(dy) > Math.abs(dx)) return void (from = null) // scrolling the page
      from.moving = true
    }
    const scale = W / canvas.getBoundingClientRect().width
    const box = photoBox(photo.image.width, photo.image.height, W, HEIGHT[shape], 0, 0)
    const slide = (start: number, moved: number, spare: number) => (spare > 1 ? Math.min(1, Math.max(0, start - (moved * scale) / spare)) : start)
    photo.fx = slide(from.fx, dx, box.w - W)
    photo.fy = slide(from.fy, dy, box.h - HEIGHT[shape])
    dirty = true
    draw()
  })
  for (const end of ['pointerup', 'pointercancel']) canvas.addEventListener(end, () => (from = null))

  async function keep() {
    if (!dirty || !savePhoto) return
    await savePhoto(photo, changed)
    dirty = changed = false
    saved = photo ? async () => photo! : null
  }
  $('[data-save]').addEventListener('click', async () => {
    if (busy) return
    const btn = $<HTMLButtonElement>('[data-save]')
    busy = btn.disabled = true
    error('')
    btn.textContent = 'Saving…'
    try {
      await keep()
    } catch (err) {
      error(problem(err, 'save the photo'))
    }
    busy = btn.disabled = false
    draw()
  })

  // Bluesky: check the words, then post
  function compose(on: boolean) {
    form.hidden = !on
    $('.actions').hidden = on
    error('')
  }
  const count = () => {
    const left = MAX_POST - postLength(text.value)
    $('[data-count]').textContent = left < 0 ? `${-left} characters too long` : `${left} characters left`
    if (!busy) $<HTMLButtonElement>('form .cta').disabled = left < 0
  }
  text.addEventListener('input', count)
  $('[data-bluesky]').addEventListener('click', () => {
    before = shape
    shape = 'post'
    draw()
    compose(true)
    count()
    form.scrollIntoView({ block: 'end' })
  })
  $('[data-cancel]').addEventListener('click', () => { if (busy) return
    compose(false)
    shape = before
    draw() })
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (busy || postLength(text.value) > MAX_POST) return
    busy = true
    error('')
    const btn = $<HTMLButtonElement>('form .cta')
    btn.disabled = text.disabled = true
    if (beat) beat.disabled = true
    btn.textContent = 'Posting…'
    try {
      const uri = await post(text.value.trim(), await getPicture(), alt(!!photo))
      compose(false)
      $<HTMLAnchorElement>('[data-posted] a').href = postUrl(uri)
      $('[data-posted]').hidden = false
      $('[data-bluesky]').hidden = true
      posted = true
      shape = before
      // Now that it's public anyway, keep the photo with the workout too.
      await keep().catch((err) => error(problem(err, 'save the photo with your workout')))
      draw()
    } catch (err) {
      error(`${problem(err, 'post')} Look at Bluesky first, in case it went through.`)
    }
    busy = false
    text.disabled = false
    if (beat) beat.disabled = false
    btn.textContent = 'Post to Bluesky'
    count()
  })

  $('[data-instagram]').addEventListener('click', async () => {
    if (busy) return
    error('')
    try {
      const how = await shareImage(await getPicture(), fileName)
      if (how === 'downloaded') error('This browser has no share menu, so the card was downloaded. You can add it to Instagram from there.')
    } catch {
      error('Couldn’t make the picture. Please try again.')
    }
  })
  $('[data-close]').addEventListener('click', close)

  if (beat) showHeart()
  else draw()
  if (saved) {
    saved().then(
      (p) => { if (canvas.isConnected && !dirty && !photo) { photo = p; draw() } },
      () => { if (canvas.isConnected) error('Your saved photo couldn’t be loaded. Check your connection.') },
    )
  }
  loadFonts().then(() => { if (canvas.isConnected) draw() })
}
