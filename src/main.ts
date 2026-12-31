import '@fontsource-variable/archivo/wght.css'
import '@fontsource-variable/archivo/wght-italic.css' // the app's name
import './style.css'
import { initSession, isSignInExpired, signIn, signOut, type Session as SignIn } from './auth'
import { ACTIVITIES, activityById } from './config'
import {
  blueskyStore, clearPrivate, loadPrivate, newKey, photoId, savePrivate, saveWithPrivacy,
  type PrivateStats, type Profile, type Store, type Units, type Workout,
} from './data'
import { renderChart } from './chart'
import { renderDone } from './done'
import { countMessage, renderFeed, savedPhoto } from './feed'
import { dayName, duration, effortWord, esc, fromMeters, hours, longDate, pace, plural, toMeters } from './format'
import { altText, caption, cardFor, drawCard, title, toJpeg } from './share'
import { streakTotals, type Range } from './stats'
import { drawSummary, summaryAlt, summaryCaption, summaryFor } from './summary'
import { DAY_GOAL_SECONDS, addDays, canLog, localDate, secondsByDate, streakOn, streakStatus, weekOf } from './streak'
import { attachHandleTypeahead } from './typeahead'

const app = document.querySelector<HTMLElement>('#app')!
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!

// Development only: ?demo=new|empty|risk|reset and ?date=2026-12-27
const dev = import.meta.env.DEV ? new URLSearchParams(location.search) : null
const today = () => dev?.get('date') || localDate()

type View = { view: 'home' } | { view: 'streak' } | { view: 'settings' } | { view: 'share' } | { view: 'log'; key?: string; date?: string } | { view: 'done'; key: string }

let signedIn: SignIn | null = null
let store: Store
let profile: Profile
let workouts: Workout[] = []
let current: View = { view: 'home' }
let shownOn = ''
let feedLimit = 10
let homeScroll = 0

const newestFirst = (a: Workout, b: Workout) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)

// ── small pieces ──
const svg = (body: string, size = 24, width = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
const ICON = {
  home: svg('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', 24, 2.2),
  streak: svg('<path d="M5 20v-6M10 20v-9M15 20V8M20 20V4"/>', 24, 2.6),
  settings: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 24, 2.4),
  alert: svg('<path d="M12 4l9 16H3zM12 10v4M12 17v.1"/>', 24, 2.2),
}

let toastTimer: number | undefined
function toast(text: string) {
  const el = document.querySelector<HTMLElement>('#toast')!
  el.textContent = text
  el.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 4000)
}

const problem = (e: unknown, doing: string) =>
  isSignInExpired(e)
    ? `Your Bluesky sign-in has expired. Sign out in Settings, then sign in again.`
    : `Couldn’t ${doing}. Check your connection and try again.`

// ── moving between screens (the phone's back button works too) ──
function go(v: View) {
  if (current.view === 'home') homeScroll = window.scrollY
  document.querySelector('#toast')!.classList.remove('show')
  history.pushState(v, '')
  show(v)
}
const closeLog = () => history.back()
window.addEventListener('popstate', (e) => {
  if (!store || !profile) return
  const v = (e.state as View | null) ?? { view: 'home' }
  show(v)
  if (v.view === 'home') window.scrollTo(0, homeScroll) // back to the same place in the feed
})
history.scrollRestoration = 'manual'
function show(v: View) {
  current = v
  shownOn = today()
  if (v.view === 'log') renderLog(v)
  else if (v.view === 'done') showDone(v.key)
  else if (v.view === 'streak') renderStreak()
  else if (v.view === 'share') showSummary()
  else if (v.view === 'settings') renderSettings()
  else renderHome()
  window.scrollTo(0, 0)
}
// Coming back to the app on a new day must not show yesterday's numbers.
const refreshDay = () => {
  const watching = current.view === 'streak' || (current.view === 'home' && !app.querySelector('.feed form'))
  if (store && profile && watching && shownOn !== today()) show(current)
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay() })
setInterval(refreshDay, 30_000)

type Tab = 'home' | 'streak' | 'settings'
function nav(active: Tab) {
  const tab = (id: Tab, name: string) =>
    `<button type="button" data-tab="${id}"${active === id ? ' aria-current="page"' : ''}>${ICON[id]}${name}</button>`
  return `<nav aria-label="Main">${tab('home', 'Home')}${tab('streak', 'Streak')}${tab('settings', 'Settings')}</nav>`
}
function bindNav() {
  app.querySelectorAll<HTMLElement>('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.tab !== current.view) go({ view: b.dataset.tab as Tab })
    }),
  )
}

// ── before signing in ──
function renderSignIn(message = '') {
  app.innerHTML = `<div class="screen">
    <header class="bar"><span class="brand">STREAK IT</span></header>
    <main>
      <section class="hero">
        <h1><span class="big">30</span><span class="side">minutes<br>a day</span></h1>
        <div class="bars" aria-hidden="true">${'<span class="on"></span>'.repeat(30)}</div>
        <p>Keep a daily fitness streak. A walk, a ride, a swim or a good stretch all count.</p>
      </section>
      <form class="card">
        <label class="field">Bluesky handle
          <span class="wrap"><input name="handle" type="text" placeholder="you.bsky.social" autocapitalize="none" autocorrect="off" spellcheck="false" required></span>
        </label>
        <p class="error" role="alert">${esc(message)}</p>
        <button class="cta">Sign in with Bluesky</button>
        <p class="muted">You’ll enter your password on Bluesky, never here. No account yet? <a href="https://bsky.app" target="_blank" rel="noopener">Create one on Bluesky</a>.</p>
      </form>
    </main></div>`
  const input = $<HTMLInputElement>('input')
  attachHandleTypeahead(input)
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const btn = $<HTMLButtonElement>('.cta')
    btn.disabled = true
    btn.textContent = 'Opening Bluesky…'
    try {
      await signIn(input.value)
    } catch {
      $('.error').textContent = 'Couldn’t start sign-in. Check your handle and connection, then try again.'
      btn.disabled = false
      btn.textContent = 'Sign in with Bluesky'
    }
  })
}

function renderMessage(title: string, body: string, retry?: () => void) {
  app.innerHTML = `<div class="screen"><header class="bar"><span class="brand">STREAK IT</span></header><main>
    <section class="card"><h1 class="h2">${esc(title)}</h1><p>${esc(body)}</p>${retry ? '<button class="cta">Try again</button>' : ''}</section></main></div>`
  if (retry) $('.cta').addEventListener('click', retry)
}

/** First use: name, units, and a plain notice that workouts are public. */
function renderWelcome(suggested: string) {
  app.innerHTML = `<div class="screen"><header class="bar"><span class="brand">STREAK IT</span></header><main>
    <form class="stack">
      <section class="card">
        <h1 class="title">Welcome</h1>
        <label class="field">Your name<input name="name" type="text" maxlength="60" value="${esc(suggested)}" autocomplete="given-name" required></label>
        <fieldset class="field"><legend>Distance in</legend>${unitSwitch('mi')}</fieldset>
      </section>
      <section class="card">
        <h2>Your workouts are public</h2>
        <p>Your name, activities, times, distances, messages and saved photos are kept in your Bluesky account, where anyone can see them.</p>
        <p>Heart rate and effort stay on this phone unless you choose to share them for a workout.</p>
      </section>
      <p class="error" role="alert"></p>
      <button class="cta">I understand, let’s start</button>
    </form></main></div>`
  let units: Units = 'mi'
  bindUnits((u) => (units = u))
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const name = $<HTMLInputElement>('[name=name]').value.trim()
    if (!name) return void ($('.error').textContent = 'Add your name to continue.')
    const btn = $<HTMLButtonElement>('.cta')
    btn.disabled = true
    const p: Profile = { name, units, createdAt: new Date().toISOString() }
    try {
      await store.saveProfile(p)
      profile = p
      history.replaceState({ view: 'home' }, '')
      show({ view: 'home' })
    } catch (err) {
      $('.error').textContent = problem(err, 'save')
      btn.disabled = false
    }
  })
}

const unitSwitch = (u: Units) => `<div class="switch" role="group" aria-label="Distance units">
  <button type="button" data-unit="mi" aria-pressed="${u === 'mi'}">Miles</button>
  <button type="button" data-unit="km" aria-pressed="${u === 'km'}">Kilometers</button></div>`
function bindUnits(pick: (u: Units) => void) {
  app.querySelectorAll<HTMLElement>('[data-unit]').forEach((b) =>
    b.addEventListener('click', () => {
      app.querySelectorAll('[data-unit]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
      pick(b.dataset.unit as Units)
    }),
  )
}

// ── Home ──
function weekMark(date: string, now: string, totals: Map<string, number>) {
  const mark = (label: string, body: string) =>
    `<svg width="32" height="32" viewBox="0 0 32 32" role="img" aria-label="${label}">${body}</svg>`
  if ((totals.get(date) ?? 0) >= DAY_GOAL_SECONDS) {
    const recovery = workouts.every((w) => w.date !== date || activityById(w.activity).recovery)
    return recovery
      ? mark('Active recovery', '<circle cx="16" cy="16" r="14.5" fill="#FFF" stroke="#15803D" stroke-width="3"/><path d="M9 18c2.5-4 4.5-4 7 0s4.5 4 7 0" fill="none" stroke="#15803D" stroke-width="2.6" stroke-linecap="round"/>')
      : mark('Workout', '<circle cx="16" cy="16" r="16" fill="#C2410C"/><path d="M10 16.5l4 4 8-9" fill="none" stroke="#FFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>')
  }
  if (date === now) return mark('Today, not done yet', '<circle cx="16" cy="16" r="14.5" fill="none" stroke="#6B7690" stroke-width="2" stroke-dasharray="4 4"/>')
  if (date > now) return mark('Not here yet', '<circle cx="16" cy="16" r="14.5" fill="none" stroke="#DCE1EA" stroke-width="2"/>')
  return mark('Under 30 minutes', '<circle cx="16" cy="16" r="15" fill="#E9ECF2"/><path d="M11 16h10" stroke="#56607A" stroke-width="2.6" stroke-linecap="round"/>')
}

function renderHome() {
  const now = today()
  const st = streakStatus(workouts, now)
  const yesterdayMin = Math.floor(st.yesterdaySeconds / 60)
  const risk = st.atRisk
    ? `<section class="card risk">
        <h2>${ICON.alert}Streak at risk</h2>
        <p>Log yesterday by midnight to keep your streak.${yesterdayMin ? ` Yesterday has ${yesterdayMin} of 30 minutes so far.` : ''}</p>
        <button type="button" class="second" data-yesterday>Log yesterday</button>
      </section>`
    : ''

  app.innerHTML = `<div class="screen has-nav">
    <header class="bar"><h1 class="brand">STREAK IT</h1><span class="date">${longDate(now)}</span></header>
    <main>
      ${risk}
      <div class="feed"></div>
      ${workouts.length > feedLimit ? '<button type="button" class="link" data-older>Show older workouts</button>' : ''}
      ${workouts.length ? '' : '<section class="card"><h2>Your workouts will show up here</h2><p>Each one gets its own card, whether or not you’re on a streak.</p></section>'}
    </main>
    <div class="dock"><button type="button" class="cta" data-log>Log workout</button></div>
    ${nav('home')}</div>`
  bindNav()
  renderFeed($('.feed'), {
    workouts, units: profile.units, today: now, limit: feedLimit, problem,
    photo: photoBlob,
    async saveMessage(w, message) {
      const next: Workout = { ...w, note: message || undefined }
      await store.saveWorkout(next)
      workouts = workouts.map((x) => (x.key === w.key ? next : x))
      return next
    },
    share: (key) => go({ view: 'done', key }),
    edit: (key) => go({ view: 'log', key }),
  })
  $('[data-log]').addEventListener('click', () => go({ view: 'log' }))
  app.querySelector('[data-yesterday]')?.addEventListener('click', () => go({ view: 'log', date: addDays(now, -1) }))
  app.querySelector('[data-older]')?.addEventListener('click', () => {
    const y = window.scrollY
    feedLimit += 20
    renderHome()
    window.scrollTo(0, y)
  })
}

/** Photos already fetched, still compressed, so scrolling back doesn't fetch them again. */
const photos = new Map<string, Promise<Blob>>()
function photoBlob(w: Workout): Promise<Blob> {
  const id = photoId(w.photo)!
  let p = photos.get(id)
  if (!p) {
    p = store.getPhoto(w.photo)
    photos.set(id, p)
    p.catch(() => photos.delete(id))
    if (photos.size > 40) photos.delete(photos.keys().next().value!)
  }
  return p
}

// ── Streak: everything about the current streak ──
const chartState: { range: Range; anchor: string } = { range: 'week', anchor: '' }

function renderStreak() {
  const now = today()
  const st = streakStatus(workouts, now)
  const sums = streakTotals(workouts, st)
  const totals = secondsByDate(workouts)
  const u = profile.units
  const restart = !st.current && st.longest ? `<p class="muted">Your longest streak, ${plural(st.longest, 'day')}, is still yours. Start again whenever you’re ready.</p>` : ''

  const distances = sums.distance
    .map((d) => `<li><span>${activityById(d.activity).name}</span><b>${fromMeters(d.meters, u)} ${u}</b></li>`)
    .join('')
  app.innerHTML = `<div class="screen has-nav">
    <header class="bar"><h1 class="title">Streak</h1></header>
    <main>
      <section class="card streak">
        <div class="top">
          <h2 class="count"><span class="num len${String(st.current).length}">${st.current}</span><span class="side">day<br>streak</span></h2>
          <p class="longest">Longest<br><b>${plural(st.longest, 'day')}</b></p>
        </div>
        ${st.atRisk ? '<p><b>At risk.</b> Log yesterday by midnight to keep it.</p>' : ''}${restart}
      </section>
      ${workouts.length ? '<button type="button" class="cta" data-share-streak>Share my streak</button>' : ''}
      <div class="two tiles">
        <section class="card"><h2>Activities</h2><p class="figure">${sums.activities}</p></section>
        <section class="card"><h2>Time invested</h2><p class="figure">${hours(sums.seconds)}</p></section>
      </div>
      <section class="card"><h2>Distance</h2>${distances ? `<ul class="sums">${distances}</ul>` : `<p class="muted">No distance logged in this streak yet.</p>`}</section>
      <section class="card">
        <h2>This week</h2>
        <div class="week">${weekOf(now).map((d, i) => `<div><span>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</span>${weekMark(d, now, totals)}</div>`).join('')}</div>
        <p class="legend">Filled is a workout. The green wave is active recovery.</p>
      </section>
      <section class="card chart"></section>
    </main>${nav('streak')}</div>`
  bindNav()
  app.querySelector('[data-share-streak]')?.addEventListener('click', () => go({ view: 'share' }))
  chartState.anchor = now
  renderChart($('.chart'), workouts, now, chartState)
}

// ── The streak stats card to share ──
function showSummary() {
  if (!workouts.length) return show({ view: 'streak' })
  const s = summaryFor(workouts, profile.units, today())
  renderDone(app, {
    heading: 'Share my streak',
    caption: summaryCaption(s),
    alt: () => summaryAlt(s),
    drawing: (canvas, _photo, shape) => drawSummary(canvas, s, shape),
    fileName: `streak-it-stats-${today()}.jpg`,
    saved: null,
    close: () => history.back(),
    post: store.post,
    problem,
  })
}

// ── Done: the card to share ──
function showDone(key: string) {
  const found = workouts.find((x) => x.key === key)
  if (!found) return show({ view: 'home' })
  let w = found
  const card = cardFor(w, workouts, profile.units, today())
  renderDone(app, {
    heading: title(card),
    caption: caption(card),
    alt: (photo) => altText(card, photo),
    drawing: (canvas, photo, shape) => drawCard(canvas, card, photo, shape),
    fileName: `streak-it-${w.date}.jpg`,
    saved: w.photo ? async () => savedPhoto(await photoBlob(w), w) : null,
    async savePhoto(photo, changed) {
      const { photo: old, photoX: _x, photoY: _y, ...rest } = w
      const next: Workout = photo
        ? { ...rest, photo: changed ? await store.uploadPhoto(await toJpeg(photo.image)) : old, photoX: Math.round(photo.fx * 100), photoY: Math.round(photo.fy * 100) }
        : rest
      await store.saveWorkout(next)
      w = next
      workouts = workouts.map((x) => (x.key === key ? next : x))
    },
    close: () => history.back(),
    post: store.post,
    problem,
  })
}

// ── Log and edit ──
function renderLog(v: { key?: string; date?: string }) {
  const now = today() // kept, so a form opened before midnight still means the day it says
  const editing = v.key ? workouts.find((w) => w.key === v.key) : undefined
  if (v.key && !editing) return show({ view: 'home' })
  const locked = !!editing && !canLog(editing.date, now)
  const device: PrivateStats = editing ? (loadPrivate(store.did)[editing.key] ?? {}) : {}
  const wasShared = !!(editing?.heartRate || editing?.effort)
  const key = editing?.key ?? newKey()
  const createdAt = editing?.createdAt || new Date().toISOString()
  const units = profile.units

  const recent = [...new Set([...workouts].sort(newestFirst).map((w) => activityById(w.activity).id))]
  const choices = [...recent.map(activityById), ...ACTIVITIES.filter((a) => !recent.includes(a.id))]

  let date = editing?.date ?? v.date ?? now
  let activity: string | null = editing ? activityById(editing.activity).id : null
  let effort = editing ? (device.effort ?? editing.effort) : undefined
  const heart = editing ? (device.heartRate ?? editing.heartRate) : undefined
  const distance = editing?.distanceMeters ? fromMeters(editing.distanceMeters, units) : ''
  let detailsOpen = locked || !!(editing && (editing.distanceMeters || editing.note || heart || effort))
  let removing = false

  const chooser = locked
    ? `<section class="card"><h2>${esc(activityById(editing!.activity).name)}, ${duration(editing!.durationSeconds)}</h2>
        <p>${dayName(editing!.date, now)}. The time to change this day has passed, so its activity and time are locked. You can still change the details or delete it.</p></section>`
    : `<div class="switch" role="group" aria-label="Day">
        <button type="button" data-day="${now}">Today</button><button type="button" data-day="${addDays(now, -1)}">Yesterday</button></div>
      <section class="card tight">
        <h2>What did you do?</h2>
        <div class="grid">${choices.map((a) => `<button type="button" class="pick" data-act="${a.id}">${a.name}</button>`).join('')}</div>
        <p class="hint" data-sauna hidden>You can split this up or combine it with stretching or an easy walk.</p>
      </section>
      <section class="card tight">
        <h2>How long?</h2>
        <div class="grid">${[30, 45, 60].map((m) => `<button type="button" class="pick strong" data-min="${m}">${m} min</button>`).join('')}</div>
        <div class="two">
          <label class="unit"><span aria-hidden="true">min</span><input name="min" type="text" inputmode="numeric" maxlength="4" aria-label="Minutes" placeholder="0" value="${editing ? Math.floor(editing.durationSeconds / 60) : ''}"></label>
          <label class="unit"><span aria-hidden="true">sec</span><input name="sec" type="text" inputmode="numeric" maxlength="2" aria-label="Seconds" placeholder="00" value="${editing ? String(editing.durationSeconds % 60).padStart(2, '0') : ''}"></label>
        </div>
        <p class="hint" data-preview aria-live="polite"></p>
      </section>`

  app.innerHTML = `<form class="screen log" novalidate>
    <header class="bar"><h1 class="title">${editing ? 'Edit workout' : 'Log workout'}</h1><button type="button" class="x" aria-label="Close">${ICON.close}</button></header>
    <main>${chooser}
      <section class="card details">
        <button type="button" class="toggle" aria-controls="details"><span>Add details <i>(optional)</i></span><span class="blue"></span></button>
        <div id="details">
          <div class="two" data-distance>
            <label class="field">Distance (${units})<input name="distance" type="text" inputmode="decimal" maxlength="7" value="${distance}"></label>
            <div class="field">Pace<b class="pace"></b></div>
          </div>
          <div><label class="field">Message<textarea name="note" rows="2">${esc(editing?.note ?? '')}</textarea></label><p class="muted" data-left></p></div>
          <div class="private">
            <div class="line"><label for="hr">Average heart rate (bpm)</label><input id="hr" name="hr" type="text" inputmode="numeric" maxlength="3" placeholder="–" value="${heart ?? ''}"></div>
            <div><label class="line" for="effort"><span>Effort</span><span data-effort></span></label>
              <input id="effort" type="range" min="1" max="10" step="1" value="${effort ?? 5}">
              <button type="button" class="link small" data-clear>Clear effort</button></div>
            <label class="line share"><span><b>Share heart rate and effort</b><br><small></small></span><input type="checkbox" name="share"${wasShared ? ' checked' : ''}></label>
          </div>
        </div>
      </section>
      ${editing ? '<button type="button" class="danger" data-delete>Delete workout</button>' : ''}
    </main>
    <div class="dock">
      <p class="error" role="alert"></p>
      <button class="cta">${editing ? 'Save changes' : 'Save workout'}</button>
      <p class="public">Activity, time, distance and message are saved publicly to your Bluesky account.</p>
    </div></form>`

  const input = (name: string) => app.querySelector<HTMLInputElement>(`[name=${name}]`)
  const share = input('share')!
  const range = $<HTMLInputElement>('#effort')
  const message = $<HTMLTextAreaElement>('[name=note]')
  const error = (text: string) => { $('.error').textContent = text }

  /** Time entered, in seconds, or null when it isn't a real time. */
  const seconds = (): number | null => {
    if (locked) return editing!.durationSeconds
    const m = input('min')!.value.trim() || '0'
    const s = input('sec')!.value.trim() || '0'
    if (!/^\d+$/.test(m) || !/^\d+$/.test(s) || Number(s) > 59) return null
    const total = Number(m) * 60 + Number(s)
    return total <= 86400 ? total : null
  }
  /** Distance in meters; undefined when empty, null when it isn't a number. */
  const meters = (): number | undefined | null => {
    const t = input('distance')!.value.trim().replace(',', '.')
    if (!t || !activity || !activityById(activity).distance) return undefined
    if (editing?.distanceMeters && t === distance) return editing.distanceMeters
    const n = Number(t)
    return n > 0 && n <= 3000 ? toMeters(n, units) || null : null
  }

  function preview(): string {
    const secs = seconds()
    if (secs === null) return 'Use minutes, and seconds from 0 to 59.'
    if (!secs) return '30 minutes in a day keeps your streak going.'
    const day = date === now ? 'today' : 'yesterday'
    const others = workouts.filter((w) => w.key !== key)
    const before = streakStatus(others, now)
    const after = streakStatus([...others, { date, durationSeconds: secs }], now)
    const had = day === 'today' ? before.todaySeconds : before.yesterdaySeconds
    const total = had + secs
    if (total < DAY_GOAL_SECONDS) {
      const left = Math.ceil((DAY_GOAL_SECONDS - total) / 60)
      return `That makes ${Math.floor(total / 60)} of 30 minutes ${day}. ${left} more to go.`
    }
    if (had >= DAY_GOAL_SECONDS) return `${day === 'today' ? 'Today' : 'Yesterday'} is already covered. This adds to it.`
    if (after.atRisk) return `That covers today. Log yesterday too, by midnight, to keep your streak.`
    if (after.current > before.current) return `That covers ${day}. Saving takes you to day ${after.current}.`
    return `That covers ${day}. Saving keeps your streak at ${plural(after.current, 'day')}.`
  }

  function refresh() {
    app.querySelectorAll<HTMLElement>('[data-day]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.day === date)))
    app.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === activity)))
    const secs = seconds()
    app.querySelectorAll<HTMLElement>('[data-min]').forEach((b) => b.setAttribute('aria-pressed', String(secs === Number(b.dataset.min) * 60)))
    if (!locked) {
      $('[data-sauna]').hidden = activity !== 'sauna'
      $('[data-preview]').textContent = preview()
    }
    countMessage(message.value, $('[data-left]'))
    $('.toggle').setAttribute('aria-expanded', String(detailsOpen))
    $('.toggle .blue').textContent = detailsOpen ? 'Hide' : 'Show'
    $('#details').hidden = !detailsOpen
    $('[data-distance]').hidden = !activity || !activityById(activity).distance
    $('.pace').textContent = pace(secs ?? 0, meters() ?? 0, units)
    $('[data-effort]').textContent = effort ? `${effort} of 10, ${effortWord(effort)}` : 'Not set'
    range.classList.toggle('unset', !effort)
    range.setAttribute('aria-valuetext', effort ? `${effort} of 10, ${effortWord(effort)}` : 'Not set')
    $('[data-clear]').hidden = !effort
    $('.share small').textContent = share.checked
      ? 'On. Anyone can see them with this workout.'
      : wasShared
        ? 'Off. Saving removes them from public view, but others may already have seen or copied them.'
        : 'Off. They stay on this phone.'
  }

  app.querySelectorAll<HTMLElement>('[data-day]').forEach((b) => b.addEventListener('click', () => { date = b.dataset.day!; refresh() }))
  app.querySelectorAll<HTMLElement>('[data-act]').forEach((b) => b.addEventListener('click', () => { activity = b.dataset.act!; error(''); refresh() }))
  app.querySelectorAll<HTMLElement>('[data-min]').forEach((b) =>
    b.addEventListener('click', () => {
      input('min')!.value = b.dataset.min!
      input('sec')!.value = '00'
      error('')
      refresh()
    }),
  )
  $('.toggle').addEventListener('click', () => { detailsOpen = !detailsOpen; refresh() })
  const setEffort = () => { effort = Number(range.value); refresh() }
  range.addEventListener('input', setEffort)
  range.addEventListener('click', setEffort) // choosing 5 doesn't move the slider, but it is still a choice
  $('[data-clear]').addEventListener('click', () => { effort = undefined; range.value = '5'; refresh() })
  $('form').addEventListener('input', refresh)
  $('.x').addEventListener('click', closeLog)

  let busy = false
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    if (busy) return
    error('')
    const openDetails = () => { detailsOpen = true; refresh() }
    if (!activity) return error('Pick what you did.')
    const secs = seconds()
    if (secs === null) return error('Check the time: minutes, and seconds from 0 to 59.')
    if (!secs) return error('Add how long it took.')
    const m = meters()
    if (m === null) { openDetails(); return error('Check the distance. It should be a number.') }
    const hrText = input('hr')!.value.trim()
    const heartRate = hrText ? Number(hrText) : undefined
    if (heartRate !== undefined && !(Number.isInteger(heartRate) && heartRate >= 30 && heartRate <= 250)) {
      openDetails()
      return error('Check the heart rate. It should be between 30 and 250.')
    }
    if (message.value.trim() !== editing?.note && !countMessage(message.value, $('[data-left]'))) {
      openDetails()
      return error('Your message is too long. It can be up to 140 characters.')
    }
    // Checked against the clock at the moment of saving, in case midnight passed meanwhile.
    if (!locked && !canLog(date, today())) return error('That day can no longer be logged. Only today and yesterday can.')
    if (editing && !locked && !canLog(editing.date, today())) return error('The time to change this day has passed.')

    busy = true
    const btn = $<HTMLButtonElement>('.cta')
    const label = btn.textContent
    btn.disabled = true
    btn.textContent = 'Saving…'
    try {
      const saved = await saveWithPrivacy(
        store,
        {
          key, date, createdAt,
          activity: locked ? editing!.activity : activity,
          durationSeconds: secs,
          distanceMeters: m,
          note: message.value.trim() || undefined,
          photo: editing?.photo,
          photoX: editing?.photoX,
          photoY: editing?.photoY,
        },
        { heartRate, effort },
        share.checked,
      )
      workouts = [...workouts.filter((w) => w.key !== key), saved]
      const after = streakStatus(workouts, today())
      if (!editing) homeScroll = 0 // the new card is at the top
      // Below 30 minutes there's more to log today, and a streak at risk needs yesterday logged first.
      const showCard = !editing && !after.atRisk && streakOn(workouts, saved.date) > 0
      if (!showCard || !form.isConnected) toast('Saved.')
      if (form.isConnected && showCard) {
        const next: View = { view: 'done', key }
        history.replaceState(next, '') // so going back leads Home, not to the form
        show(next)
      } else if (form.isConnected) closeLog()
      else if (current.view === 'home') show(current)
    } catch (err) {
      if (!form.isConnected) return toast(problem(err, 'save your workout'))
      error(problem(err, 'save'))
      btn.disabled = false
      btn.textContent = label
      busy = false
    }
  })
  const form = $('form')

  app.querySelector('[data-delete]')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement
    if (busy) return
    if (!removing) {
      removing = true
      const left = streakStatus(workouts.filter((w) => w.key !== key), today()).current
      const drop = left < streakStatus(workouts, today()).current
      btn.textContent = drop ? `Tap again to delete. Your streak becomes ${left}.` : 'Tap again to delete'
      return
    }
    busy = true
    btn.disabled = true
    try {
      await store.deleteWorkout(key)
      savePrivate(store.did, key, null)
      workouts = workouts.filter((w) => w.key !== key)
      toast('Workout deleted.')
      if (form.isConnected) closeLog()
      else if (current.view === 'home') show(current)
    } catch (err) {
      busy = false
      btn.disabled = false
      if (form.isConnected) error(problem(err, 'delete it'))
      else toast(problem(err, 'delete your workout'))
    }
  })
  refresh()
}

// ── Settings ──
function renderSettings() {
  app.innerHTML = `<div class="screen has-nav">
    <header class="bar"><h1 class="title">Settings</h1></header>
    <main>
      <form class="card">
        <label class="field">Name<input name="name" type="text" maxlength="60" value="${esc(profile.name)}" autocomplete="given-name"></label>
        <fieldset class="field"><legend>Distance in</legend>${unitSwitch(profile.units)}</fieldset>
        <p class="error" role="alert"></p>
        <button class="second" data-save>Save</button>
      </form>
      <section class="card">
        <h2>Privacy</h2>
        <p>Your name, activities, times, distances, messages and saved photos are public in your Bluesky account.</p>
        <p>Heart rate and effort are kept only on this phone unless you share them. If you clear your browser or change phones, they’re gone, so download a copy now and then.</p>
      </section>
      <section class="card">
        <h2>Your data</h2>
        <button type="button" class="second" data-download>Download my data</button>
        <button type="button" class="danger" data-wipe>Delete my data</button>
        <div class="confirm" hidden>
          <p><b>Delete everything?</b> This removes all your STREAK IT workouts, photos and your streak from your Bluesky account, and heart rate and effort from this phone. It can’t be undone. Your Bluesky account and posts stay.</p>
          <button type="button" class="danger solid" data-wipe-yes>Yes, delete it all</button>
          <button type="button" class="second" data-wipe-no>Keep my data</button>
        </div>
      </section>
      <button type="button" class="second" data-out>Sign out</button>
      <p class="muted center">Signing out keeps your heart rate and effort on this phone.</p>
    </main>${nav('settings')}</div>`
  bindNav()

  let units = profile.units
  bindUnits((u) => (units = u))
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault()
    const name = $<HTMLInputElement>('[name=name]').value.trim()
    if (!name) return void ($('.error').textContent = 'Add a name.')
    $('.error').textContent = ''
    const btn = $<HTMLButtonElement>('[data-save]')
    btn.disabled = true
    const next = { ...profile, name, units }
    try {
      await store.saveProfile(next)
      profile = next
      toast('Settings saved.')
    } catch (err) {
      toast(problem(err, 'save'))
    }
    btn.disabled = false
  })

  $('[data-download]').addEventListener('click', () => {
    const device = loadPrivate(store.did)
    const data = {
      app: 'STREAK IT',
      downloadedAt: new Date().toISOString(),
      profile,
      workouts: [...workouts].sort(newestFirst).map((w) => ({
        ...w,
        ...device[w.key],
        heartRateAndEffortShared: !!(w.heartRate || w.effort),
      })),
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    link.download = `streak-it-${today()}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  })

  const ask = (on: boolean) => { $('.confirm').hidden = !on; $('[data-wipe]').hidden = on }
  $('[data-wipe]').addEventListener('click', () => ask(true))
  $('[data-wipe-no]').addEventListener('click', () => ask(false))
  $('[data-wipe-yes]').addEventListener('click', async (e) => {
    const btn = e.currentTarget as HTMLButtonElement
    btn.disabled = true
    btn.textContent = 'Deleting…'
    try {
      await store.deleteAll()
      clearPrivate(store.did)
      await leave()
      toast('Your STREAK IT data is deleted.')
    } catch (err) {
      btn.disabled = false
      btn.textContent = 'Yes, delete it all'
      toast(isSignInExpired(err) ? problem(err, '') : 'Couldn’t delete everything. Some of it may remain. Check your connection and try again.')
    }
  })
  $('[data-out]').addEventListener('click', leave)
}

async function leave() {
  if (signedIn) await signOut(signedIn)
  // Start clean, so nothing from this account stays in memory.
  signedIn = null
  workouts = []
  photos.clear()
  feedLimit = 10
  homeScroll = 0
  profile = undefined as unknown as Profile
  history.replaceState(null, '', location.pathname)
  renderSignIn()
}

// ── start ──
async function start() {
  app.innerHTML = '<p class="loading" role="status">Loading…</p>'
  const demo = dev?.get('demo')
  if (import.meta.env.DEV && demo !== null && demo !== undefined) {
    store = (await import('./demo')).demoStore(demo, today())
  } else {
    const returning = location.hash.includes('state=')
    try {
      signedIn = await initSession()
    } catch (e) {
      console.error(e)
      if (returning) return renderSignIn('Sign-in wasn’t finished. Please try again.')
      return renderMessage('Can’t reach Bluesky', 'Your streak is safe. Check your connection and try again.', start)
    }
    if (!signedIn) return renderSignIn()
    store = blueskyStore(signedIn.agent, signedIn.did)
  }
  try {
    const [p, list] = await Promise.all([store.getProfile(), store.listWorkouts()])
    workouts = list
    if (!p) return renderWelcome(await suggestedName())
    profile = { ...p, name: String(p.name ?? ''), units: p.units === 'km' ? 'km' : 'mi' }
  } catch (e) {
    console.error(e)
    if (isSignInExpired(e)) { await leave(); return renderSignIn('Your sign-in has expired. Please sign in again.') }
    return renderMessage('Can’t load your streak', 'It’s safe in your Bluesky account. Check your connection and try again.', start)
  }
  history.replaceState({ view: 'home' }, '')
  show({ view: 'home' })
}

async function suggestedName(): Promise<string> {
  if (!signedIn) return ''
  try {
    const r = await fetch(`https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(signedIn.did)}`)
    return r.ok ? ((await r.json()).displayName ?? '').slice(0, 60) : ''
  } catch {
    return '' // only a convenience
  }
}

start()
