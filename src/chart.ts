// The daily time chart on the Streak tab.
import type { Workout } from './data'
import { esc, hours } from './format'
import { chart, move, niceAxis, type Range } from './stats'

const RANGES: Range[] = ['day', 'week', 'month', 'year']
const arrow = (d: string) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

/** Square at the baseline, rounded at the top when it's the end of the bar. */
const column = (x: number, y: number, w: number, h: number, round: boolean, color: string) => {
  const r = round ? Math.min(4, w / 2, h) : 0
  return `<path d="M${x} ${y + h}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + h}z" fill="${color}"/>`
}
const STREAK = '#2563EB'
const OTHER = '#8A94A8'

export function renderChart(root: HTMLElement, workouts: Workout[], today: string, state: { range: Range; anchor: string }) {
  root.innerHTML = `<h2>Active time</h2>
    <div class="switch four" role="group" aria-label="Chart period">${RANGES.map((r) => `<button type="button" data-range="${r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
    <div class="period"><button type="button" data-move="-1" aria-label="Earlier">${arrow('M15 6l-6 6 6 6')}</button><strong aria-live="polite"></strong><button type="button" data-move="1" aria-label="Later">${arrow('M9 6l6 6-6 6')}</button></div>
    <p class="readout" aria-live="polite"></p>
    <div class="plot"></div>
    <div class="key"><span><i style="background:${STREAK}"></i>Days with 30 minutes or more</span><span><i style="background:${OTHER}"></i>Shorter days</span></div>
    <details><summary>Show as a list</summary><table><tbody></tbody></table></details>`
  const $ = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector<T>(s)!

  function draw() {
    const { range, anchor } = state
    const c = chart(workouts, range, anchor)
    const whole = `<b>${hours(c.total)}</b> in total`
    root.querySelectorAll<HTMLElement>('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.range === range)))
    $('.period strong').textContent = c.title
    $<HTMLButtonElement>('[data-move="1"]').disabled = move(range, anchor, 1) > today
    $('.readout').innerHTML = whole
    const listed = c.bars.filter((b) => b.streak + b.other)
    $('tbody').innerHTML = listed.map((b) => `<tr><th scope="row">${esc(b.name)}</th><td>${hours(b.streak + b.other)}</td></tr>`).join('')
    $('details').hidden = !listed.length || range === 'day'
    $('.key').hidden = !listed.length

    if (!listed.length) {
      $('.plot').innerHTML = `<p class="none">Nothing logged in this ${range}.</p>`
      return
    }
    if (range === 'day') {
      const top = Math.max(...c.bars.map((b) => b.streak + b.other))
      $('.plot').innerHTML = `<ul class="daybars">${c.bars
        .map((b) => `<li><span>${esc(b.name)}</span><b>${hours(b.streak + b.other)}</b><i style="width:${(100 * (b.streak + b.other)) / top}%;background:${b.streak ? STREAK : OTHER}"></i></li>`)
        .join('')}</ul>`
      return
    }

    const [W, H, left, top, base] = [326, 196, 42, 12, 172]
    const axis = niceAxis(Math.max(...c.bars.map((b) => b.streak + b.other)))
    const y = (s: number) => base - ((base - top) * s) / axis.max
    const slot = (W - left) / c.bars.length
    const bw = Math.min(24, Math.max(4, slot - (slot > 12 ? 8 : 2)))
    const inHours = axis.max >= 7200
    const tick = (s: number) => (!s ? '0' : inHours ? `${s / 3600} h` : `${s / 60} min`)
    const grid = axis.ticks.map((t) => `<path d="M${left} ${y(t)}H${W}" stroke="${t ? '#E6E9EF' : '#C5CCD9'}"/><text x="${left - 6}" y="${y(t) + 4}" text-anchor="end">${tick(t)}</text>`).join('')
    const cols = c.bars
      .map((b, i) => {
        const mid = left + slot * (i + 0.5)
        const x = mid - bw / 2
        const all = b.streak + b.other
        const seam = y(b.streak)
        const gap = b.streak && b.other ? 2 : 0 // a sliver of white between stacked parts
        return `<g data-i="${i}" tabindex="${all ? 0 : -1}" role="img" aria-label="${esc(b.name)}: ${hours(all)}">
          <rect x="${left + slot * i}" y="${top}" width="${slot}" height="${H - top}" fill="transparent"/>
          ${b.streak ? column(x, seam, bw, base - seam, !b.other, STREAK) : ''}
          ${b.other ? column(x, Math.min(y(all), seam - gap - 1), bw, Math.max(1, seam - gap - y(all)), true, OTHER) : ''}
          ${b.label ? `<text x="${mid}" y="${H - 6}" text-anchor="middle">${b.label}</text>` : ''}</g>`
      })
      .join('')
    // The daily goal. A month of totals has no daily goal, so the year view leaves it out.
    const goal = range === 'year' ? '' : `<path d="M${left} ${y(1800)}H${W}" stroke="#56607A" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/>`
    $('.plot').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Time per ${range === 'year' ? 'month' : 'day'}, ${esc(c.title)}">${grid}${cols}${goal}</svg>${goal ? '<p class="goal">Dashed line: 30 minutes, the daily goal</p>' : ''}`

    const pick = (g: SVGGElement | null) => {
      root.querySelectorAll('.plot g').forEach((x) => x.classList.toggle('dim', !!g && x !== g))
      const b = g && c.bars[Number(g.dataset.i)]
      const parts = b && range === 'year' && b.streak && b.other ? ` (${hours(b.other)} on shorter days)` : ''
      $('.readout').innerHTML = b ? `<b>${hours(b.streak + b.other)}</b> ${esc(b.name)}${parts}` : whole
    }
    root.querySelectorAll<SVGGElement>('.plot g').forEach((g) => {
      g.addEventListener('pointerenter', () => pick(g))
      g.addEventListener('click', () => pick(g))
      g.addEventListener('focus', () => pick(g))
      g.addEventListener('blur', () => pick(null))
    })
    $('.plot svg').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') pick(null) })
  }

  root.querySelectorAll<HTMLElement>('[data-range]').forEach((b) => b.addEventListener('click', () => { state.range = b.dataset.range as Range; draw() }))
  root.querySelectorAll<HTMLElement>('[data-move]').forEach((b) =>
    b.addEventListener('click', () => {
      const to = move(state.range, state.anchor, Number(b.dataset.move) as 1 | -1)
      state.anchor = to > today ? today : to
      draw()
    }),
  )
  draw()
}
