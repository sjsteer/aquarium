// The tank as SVG layers, all of one size and laid over each other. A layer's
// markup changes only when its own fish or bubble does, and all movement is CSS
// inside it, so a redraw never touches the rest of the tank.
import type { Bubble, Fish, Place, Stance } from '../types'
import { BUBBLE, cut } from './fish'

export type Size = { width: number; height: number }
type Point = { x: number; y: number }

const HEIGHT = 400
const LEAVE_MS = 4000
const GLIDE_MS = 1200
const CELL = { width: 158, height: 84 }
const FONT = 'font-family="system-ui,-apple-system,sans-serif"'

// shortcut: takes a column as 9px wide and rounds up, since the app shrinks a
// picture to the pane but never widens it. Use the real width once a surface says it.
// In steps, so that dragging the pane's edge does not redraw the tank all the way.
export const tankSize = (columns: number): Size => ({
  width: Math.min(1600, Math.max(320, Math.ceil((columns * 9) / 40) * 40)),
  height: HEIGHT,
})

export const isStuck = (fish: Fish) => fish.mode === 'waiting' || fish.mode === 'circling'
export const isGone = (fish: Fish, now: number) => !!fish.end && now - fish.end.at > LEAVE_MS

/** The bubbles still rising, the newest of each parity: a layer each. */
export function bubblesShown(fish: Fish, now: number) {
  const rising = fish.bubbles.filter(one => now - one.at < BUBBLE.ms).slice(fish.isSmall ? -1 : -2)
  return [rising.find(one => one.id % 2 === 0), rising.find(one => one.id % 2 === 1)] as const
}

const escape = (text: string) =>
  text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const n = (value: number) => +value.toFixed(1)
const fraction = (value: number) => value - Math.floor(value)

const svg = ({ width, height }: Size, style: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
  `<style>${style}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>${body}</svg>`

// ---- Pixel art ----

type Paint = (x: number, y: number) => string | undefined

/** Paints a grid of pixels, one path per colour. */
function pixels(columns: number, rows: number, paint: Paint) {
  const paths = new Map<string, string>()
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns;) {
      const color = paint(x, y)
      const from = x
      do x++
      while (x < columns && paint(x, y) === color)
      if (color) paths.set(color, `${paths.get(color) ?? ''}M${from} ${y}h${x - from}v1h${from - x}z`)
    }
  }
  return [...paths].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('')
}

/** Dark to light. */
type Ramp = readonly [string, string, string, string, string]
type Species = { body: Ramp; mark: Ramp; belly: string; tall: number; marks: (x: number, y: number) => boolean }

const RAMPS = {
  orange: ['#7a2412', '#b93f16', '#e8651d', '#ff9238', '#ffc777'],
  blue: ['#14246e', '#1e46ab', '#2c74dc', '#4fa6f5', '#9fdcff'],
  yellow: ['#7d5410', '#b98313', '#e9b41f', '#ffd84d', '#fff2a6'],
  pink: ['#651a55', '#9c2a78', '#d14a99', '#f47dbb', '#ffc0dd'],
  teal: ['#0c4550', '#13707a', '#1fa39f', '#50d3bd', '#b3f5db'],
  white: ['#6d7f9c', '#9fb2ca', '#cfdcea', '#eef5fb', '#ffffff'],
  navy: ['#0b1236', '#131d50', '#1e2d6c', '#2f4390', '#5069b8'],
} as const satisfies Record<string, Ramp>

const SPECIES: Species[] = [
  {
    body: RAMPS.orange,
    mark: RAMPS.white,
    belly: '#ffd9a0',
    tall: 7.4,
    marks: x => (x > 23 && x < 27) || (x > 14 && x < 18),
  },
  {
    body: RAMPS.blue,
    mark: RAMPS.navy,
    belly: '#8fd0ff',
    tall: 7,
    marks: (x, y) => x < 25 && Math.abs(y - 9 + (x - 18) * 0.12) < 1.6,
  },
  {
    body: RAMPS.yellow,
    mark: RAMPS.navy,
    belly: '#fff6c8',
    tall: 8.6,
    marks: x => x === 27 || x === 28 || x === 12 || x === 13,
  },
  { body: RAMPS.pink, mark: RAMPS.yellow, belly: '#ffdcec', tall: 6.6, marks: x => x < 17 },
  {
    body: RAMPS.teal,
    mark: RAMPS.white,
    belly: '#d5ffee',
    tall: 7.2,
    marks: (x, y) => (x + y * 2) % 7 === 0 && x < 27,
  },
]
/** One flat color a fish, for the terminal's tank. */
export const FISH_COLORS = SPECIES.map(({ body }) => body[3])

const SPRITE = { columns: 38, rows: 24, pixel: 1.4, middle: 12 }
const BAYER = [0, 0.5, 0.75, 0.25]
const dither = (x: number, y: number) => ((BAYER[(x & 1) + (y & 1) * 2] ?? 0) - 0.375) * 0.16
const tone = (ramp: Ramp, light: number) => ramp[Math.min(4, Math.max(0, Math.floor(light * 5)))]

function paintBody({ body, mark, belly, tall, marks }: Species): Paint {
  return (x, y) => {
    const dx = (x - 22) / 13.5
    const dy = (y - SPRITE.middle) / (tall * (dx < 0 ? 1 - 0.45 * dx * dx : 1))
    const edge = dx * dx + dy * dy

    if (edge <= 1) {
      if (x >= 29 && x <= 31 && y >= 9 && y <= 11)
        return x === 29 && y === 9 ? '#ffffff' : x >= 30 && y >= 10 ? '#0a0f22' : '#e9f2fb'
      if (x === 34 && y === 14) return body[0]
      // Lit from above and a little behind, as by the shafts of light.
      const light = 0.42 - 0.5 * dy - 0.12 * dx + 0.34 * Math.sqrt(1 - edge) + dither(x, y)
      if (edge > 0.86 && dy > 0) return body[0]
      if (dy > 0.45 && !marks(x, y) && light > 0.2) return belly
      // The gill.
      if (x === 26 && Math.abs(y - 12) < 3) return body[1]
      return tone(marks(x, y) ? mark : body, light)
    }
    // The fin along the back, and a small one below.
    const top = SPRITE.middle - tall
    if (x > 13 && x < 27 && y < SPRITE.middle && y > top - 4 + Math.abs(x - 18) * 0.32)
      return tone(mark, 0.35 + (x % 3) * 0.17)
    if (x > 14 && x < 21 && y > SPRITE.middle && y < SPRITE.middle + tall + 3 - (21 - x) * 0.4)
      return tone(mark, 0.2 + (x % 2) * 0.16)
  }
}

const paintTail =
  ({ mark }: Species): Paint =>
  (x, y) => {
    const spread = 1.6 + (10 - x) * 0.72
    const off = Math.abs(y - SPRITE.middle)
    if (x > 10 || off > spread || (x < 4 && off < (4 - x) * 1.1)) return
    return tone(mark, 0.66 - off * 0.05 - (y % 2) * 0.18 + dither(x, y))
  }

const paintFin =
  ({ body }: Species): Paint =>
  (x, y) =>
    x + y < 7 && y < 5 && x < 6 ? tone(body, 0.75 - y * 0.14 - (x % 2) * 0.12) : undefined

const sprites = new Map<number, string>()
/** A fish facing right, its middle at the origin; its mouth is at `MOUTH`. */
function sprite(species: number) {
  const known = sprites.get(species)
  if (known) return known
  const kind = SPECIES[species]!
  const drawn =
    `<g transform="scale(${SPRITE.pixel}) translate(-20 -${SPRITE.middle})" shape-rendering="crispEdges">` +
    `<g class="tail">${pixels(11, SPRITE.rows, paintTail(kind))}</g>` +
    pixels(SPRITE.columns, SPRITE.rows, paintBody(kind)) +
    `<g transform="translate(18 13)"><g class="fin">${pixels(6, 5, paintFin(kind))}</g></g></g>`
  sprites.set(species, drawn)
  return drawn
}
const MOUTH = 15.5 * SPRITE.pixel
const SPRITE_STYLE =
  '.tail{transform-origin:11px 12px;animation:tail .5s ease-in-out infinite alternate}' +
  '@keyframes tail{from{transform:scaleX(1)}to{transform:scaleX(.62)}}' +
  '.fin{animation:fin .7s ease-in-out infinite alternate}@keyframes fin{from{transform:rotate(-8deg)}to{transform:rotate(28deg)}}'

// ---- Where a fish is ----

/** The lap a working fish swims: across the tank and back, at its lane's depth and pace. */
function lapOf(lane: number, { width, height }: Size) {
  const seconds = 24 + ((lane * 7) % 11)
  return {
    left: 64,
    right: width - 64,
    // Deep enough for a bubble to rise all its way.
    y: 110 + fraction(0.42 + lane * 0.618) * (height - 196),
    seconds,
    ahead: fraction(0.12 + lane * 0.382) * seconds,
  }
}

/** The middle of a stuck fish's place: hooked ones fill from the surface, dizzy ones from the bottom. */
function spotOf({ mode, spot }: Stance, { width, height }: Size): Point {
  const columns = Math.max(1, Math.floor(width / CELL.width))
  const rows = Math.floor(height / CELL.height)
  const turn = spot % columns
  // From the middle column outwards; for dizzy ones the other way, so that where
  // the two meet in a row they share a place only once the tank is full.
  const nth = mode === 'waiting' ? turn : columns - 1 - turn
  const column = Math.floor((columns - 1) / 2) + (nth % 2 ? (nth + 1) / 2 : -nth / 2)
  const row = Math.floor(spot / columns)
  // shortcut: past a full tank signs overlap, shifted; the rows below still name every one.
  const again = Math.floor(row / rows) * 12
  const fromTop = mode === 'waiting' ? row % rows : rows - 1 - (row % rows)
  return { x: ((column + 0.5) * width) / columns + again, y: 38 + fromTop * CELL.height + again }
}

/** Where the lap has a fish `seconds` in. The curve is CSS's ease-in-out, within a pixel or two. */
function onLap(lane: number, seconds: number, size: Size): Point & { isBack: boolean } {
  const lap = lapOf(lane, size)
  const half = fraction((lap.ahead + seconds) / lap.seconds) * 2
  const isBack = half >= 1
  const part = half % 1
  const eased = part * part * (3 - 2 * part)
  return { x: lap.left + (lap.right - lap.left) * (isBack ? 1 - eased : eased), y: lap.y, isBack }
}

const rest = (stance: Stance, lane: number, at: number, size: Size): Point =>
  stance.mode === 'waiting' || stance.mode === 'circling'
    ? spotOf(stance, size)
    : onLap(lane, (at - stance.since) / 1000, size)

/** Where a fish is at a time, on its way from its last stance included. */
// shortcut: counts from when the stance changed, so once the pane was hidden and
// shown again bubbles may rise beside their fish until its next change of stance.
function positionAt(place: Place, lane: number, at: number, size: Size): Point {
  const to = rest(place, lane, at, size)
  const { x, y } = glideFrom(place, lane, size)
  const left = (1 - Math.min(1, (at - place.since) / GLIDE_MS)) ** 3
  return { x: to.x + x * left, y: to.y + y * left }
}

/** How far from its new place a fish is as its stance changes. */
function glideFrom(place: Place, lane: number, size: Size): Point {
  const from = rest(place.was, lane, place.since, size)
  const to = rest(place, lane, place.since, size)
  return { x: from.x - to.x, y: from.y - to.y }
}

// ---- Layers ----

const scaleOf = (fish: Fish) => (fish.isSmall ? 0.55 : 1) * (fish.isChild ? 0.72 : 1)

export function fishLayer(fish: Fish, size: Size) {
  const drawn = sprite(fish.lane % SPECIES.length)
  const from = glideFrom(fish, fish.lane, size)
  const glide =
    `.glide{animation:glide ${GLIDE_MS}ms cubic-bezier(.2,.7,.3,1)}` +
    `@keyframes glide{from{transform:translate(${n(from.x)}px,${n(from.y)}px)}}`
  if (isStuck(fish)) return stuckLayer(fish, size, drawn, glide)

  const scale = scaleOf(fish)
  const lap = lapOf(fish.lane, size)
  const at = (x: number) => `transform:translate(${n(x)}px,${n(lap.y)}px)`
  const delay = `${-n(lap.ahead)}s`
  const name = fish.isSmall || fish.end ? '' : label(cut(fish.name, 22), 24 * scale + 12)
  // One that just appeared fades in; one that ended speeds on and fades out.
  const isNew = fish.was.since === fish.since
  const first = onLap(fish.lane, 0, size)
  const away = first.isBack ? -first.x - 60 : size.width - first.x + 60
  const show = fish.end
    ? `.show{opacity:0;animation:leave ${LEAVE_MS}ms ease-in}@keyframes leave{0%{opacity:1}60%{opacity:.8}to{opacity:0;transform:translate(${n(away)}px,-14px)}}`
    : isNew
      ? '.show{animation:show 1s}@keyframes show{from{opacity:0}}'
      : ''

  return svg(
    size,
    `${SPRITE_STYLE}${glide}${show}` +
      `.swim{${at(first.x)};animation:swim ${lap.seconds}s ease-in-out ${delay} infinite}` +
      `@keyframes swim{0%,to{${at(lap.left)}}50%{${at(lap.right)}}}` +
      `.turn{animation:turn ${lap.seconds}s linear ${delay} infinite}` +
      '@keyframes turn{0%,to{transform:scaleX(0)}1.5%,48.5%{transform:scaleX(1)}51.5%,98.5%{transform:scaleX(-1)}}' +
      '.bob{animation:bob 2.6s ease-in-out infinite alternate}@keyframes bob{from{transform:translateY(-3px)}to{transform:translateY(3px)}}',
    `<g class="show"><g class="glide"><g class="swim"><g class="bob"><g class="turn"><g transform="scale(${n(scale * 100) / 100})">${drawn}</g></g>${name}</g></g></g></g>`,
  )
}

const label = (text: string, y: number) =>
  `<text y="${n(y)}" text-anchor="middle" ${FONT} font-size="11" font-weight="500" fill="#e6f4ff" stroke="#04182f" stroke-width="3" stroke-opacity=".6" paint-order="stroke">${escape(text)}</text>`

function stuckLayer(fish: Fish, size: Size, drawn: string, glide: string) {
  const isHooked = fish.mode === 'waiting'
  const color = isHooked ? '#ffb224' : '#ff6b8a'
  const { x, y } = spotOf(fish, size)
  const scale = 0.7 * (fish.isChild ? 0.8 : 1)
  const width = CELL.width - 6
  // A long command is cut, never the words around it: they say what is wrong.
  const why = fish.sign.replace(/`(.*)`/, (all, what: string) => cut(what, 27 - (fish.sign.length - all.length)))
  const sign =
    `<g transform="translate(0 24)"><rect x="${-width / 2}" width="${width}" height="34" rx="7" fill="#07142b" fill-opacity=".94" stroke="${color}" stroke-width="1.5"/>` +
    `<text text-anchor="middle" ${FONT} font-size="11"><tspan x="0" y="14" font-weight="650" fill="#fff">${escape(cut(fish.name, 24))}</tspan>` +
    `<tspan x="0" y="27" font-size="10.5" fill="${color}">${escape(why)}</tspan></text></g>`
  const glow =
    `<defs><radialGradient id="g"><stop stop-color="${color}" stop-opacity=".75"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient></defs>` +
    '<circle class="glow" r="40" fill="url(#g)"/>'
  const mouth = -16
  // Up to the surface, or in a lower row to the sign above, which it must not cross.
  const line = y < CELL.height ? -y - 400 : mouth - 10
  const body = isHooked
    ? `<path d="M0 ${mouth}V${line}" stroke="#eaf6ff" stroke-width="1" stroke-opacity=".8"/>` +
      `<g transform="translate(0 ${mouth})"><g class="swing"><g transform="rotate(-72) scale(${scale}) translate(${-MOUTH} -3)">${drawn}</g>` +
      '<path d="M0-3v5a3 3 0 0 1-6 0" fill="none" stroke="#dfe9f3" stroke-width="1.6"/></g></g>'
    : `<g class="spin"><g transform="translate(0 -9) scale(${scale})">${drawn}</g></g>` +
      `<g class="stars" fill="#ffe08a">${[0, 120, 240].map(turn => `<path transform="rotate(${turn}) translate(0 -25)" d="M0-3 1-1 3 0 1 1 0 3-1 1-3 0-1-1z"/>`).join('')}</g>`

  return svg(
    size,
    `${SPRITE_STYLE}${glide}` +
      '.glow{animation:glow 1.4s ease-in-out infinite alternate}@keyframes glow{from{opacity:.55}to{opacity:1}}' +
      '.swing{animation:swing 1.5s ease-in-out infinite alternate}@keyframes swing{from{transform:rotate(-9deg)}to{transform:rotate(9deg)}}' +
      '.spin{animation:spin 1.7s linear infinite}.stars{animation:spin 3s linear infinite reverse}@keyframes spin{to{transform:rotate(360deg)}}',
    `<g transform="translate(${n(x)} ${n(y)})"><g class="glide">${glow}${body}${sign}</g></g>`,
  )
}

export function bubbleLayer(fish: Fish, bubble: Bubble, size: Size) {
  const text = cut(bubble.text, 30)
  // shortcut: letter widths are guessed, there is no way to measure text here.
  const width = Math.min(size.width - 8, [...text].length * 6 + 20)
  const from = positionAt(bubble.from, fish.lane, bubble.at, size)
  const x = Math.min(size.width - width / 2 - 4, Math.max(width / 2 + 4, from.x))
  const y = Math.max(BUBBLE.rise + 14, from.y - 24) + bubble.drop
  const up = (part: number) => `translateY(${n(-BUBBLE.rise * part)}px)`

  return svg(
    size,
    `.rise{animation:rise ${BUBBLE.ms}ms linear forwards}` +
      `@keyframes rise{0%{opacity:0;transform:${up(0)} scale(.4)}6%{opacity:1;transform:${up(0.06)} scale(1)}95%{opacity:1;transform:${up(0.95)} scale(1)}to{opacity:0;transform:${up(1)} scale(1.2)}}` +
      '.sway{animation:sway 1.8s ease-in-out infinite alternate}@keyframes sway{from{transform:translateX(-3px)}to{transform:translateX(3px)}}' +
      // Placed by where a moving fish would be; the row shows the same text.
      '@media (prefers-reduced-motion:reduce){.rise{display:none}}',
    `<g transform="translate(${n(x)} ${n(y)})"><g class="rise"><g class="sway">` +
      `<rect x="${-width / 2}" y="-11" width="${width}" height="22" rx="11" fill="#0d3a63" fill-opacity=".78" stroke="#bfe9ff" stroke-opacity=".75"/>` +
      `<path d="M${-width / 2 + 10}-8h${Math.min(26, width / 3)}" stroke="#fff" stroke-opacity=".55" stroke-width="1.5" stroke-linecap="round"/>` +
      `<text y="4" text-anchor="middle" ${FONT} font-size="11" fill="#f2faff">${escape(text)}</text></g></g></g>`,
  )
}

export const emptySign = (size: Size) =>
  svg(
    size,
    '',
    `<g transform="translate(${size.width / 2} ${size.height * 0.42})">${label('No subagents running', 0).replace('font-size="11"', 'font-size="14"')}</g>`,
  )

// ---- Scenery ----

const backgrounds = new Map<number, string>()
export function background(size: Size) {
  const known = backgrounds.get(size.width)
  if (known) return known
  const drawn = scenery(size)
  backgrounds.set(size.width, drawn)
  return drawn
}

/** A stepped ridge along the bottom, filled down to it, with a dithered edge. */
function ridge({ width, height }: Size, base: number, wave: number, step: number, color: string, seed: number) {
  let d = `M0 ${height}`
  for (let x = 0; x < width; x += step) {
    const lift = Math.sin(x / 71 + seed) * 0.6 + Math.sin(x / 29 + seed * 2.3) * 0.3 + Math.sin(x / 11 + seed) * 0.1
    d += `V${Math.round((height - base - lift * wave) / 3) * 3}h${step}`
  }
  d += `V${height}z`
  return `<path fill="${color}" d="${d}"/><path fill="url(#lit)" d="${d}"/>`
}

function kelp(x: number, bottom: number, tall: number, colors: [string, string, string], delay: number) {
  const leaves = pixels(11, tall, (px, py) => {
    const stem = 5 + Math.round(Math.sin(py / 4) * 1.2)
    if (px === stem) return colors[1]
    const leaf = py % 6
    const side = Math.floor(py / 6) % 2 ? px - stem : stem - px
    return leaf < 4 && side > 0 && side <= 4 - leaf ? colors[leaf < 1 ? 2 : leaf < 3 ? 1 : 0] : undefined
  })
  return `<g transform="translate(${x} ${bottom - tall * 2.5})"><g class="kelp" style="transform-origin:14px ${tall * 2.5}px;animation-delay:${-delay}s"><g transform="scale(2.5)">${leaves}</g></g></g>`
}

function coral(x: number, bottom: number, colors: [string, string, string]) {
  const drawn = pixels(22, 18, (px, py) => {
    for (const [stem, top, reach] of [
      [10, 1, 0],
      [4, 5, 6],
      [17, 4, 7],
      [7, 8, 3],
      [14, 9, 4],
    ] as const) {
      const isStem = Math.abs(px - stem) <= 1 && py >= top && py < 18 - (reach ? 5 : 0)
      const isArm = reach > 0 && py >= 11 && py <= 12 && px >= Math.min(stem, 10) && px <= Math.max(stem, 10)
      if (isStem || isArm) return colors[py < top + 2 ? 2 : px < stem ? 1 : 0]
    }
  })
  return `<g transform="translate(${x} ${bottom - 45}) scale(2.5)">${drawn}</g>`
}

function rock(x: number, bottom: number, wide: number, tall: number) {
  const drawn = pixels(wide, tall, (px, py) => {
    const dx = (px - wide / 2) / (wide / 2)
    const dy = (tall - py) / tall
    if (dx * dx + dy * dy > 1 + Math.sin(px * 1.7) * 0.06) return
    const light = dy * 0.75 - dx * 0.25 + dither(px, py) * 2 + Math.sin(px * 0.9 + py * 1.3) * 0.08
    return ['#10294a', '#183a5e', '#245174', '#356d8c'][Math.min(3, Math.max(0, Math.floor(light * 4)))]
  })
  return `<g transform="translate(${x} ${bottom - tall * 2.5}) scale(2.5)">${drawn}</g>`
}

function scenery(size: Size) {
  const { width, height } = size
  const shafts = [0.08, 0.27, 0.46, 0.7, 0.88].map((at, i) => {
    const x = at * width
    const wide = 26 + ((i * 17) % 30)
    return `<path class="shaft" style="animation-delay:${-i * 2.3}s" fill="url(#shaft)" d="M${n(x)} 0h${wide}L${n(x + wide * 2.4 - 70)} ${height}h${-wide * 2}z"/>`
  })
  const specks = Array.from({ length: 26 }, (_, i) => {
    const x = Math.round(fraction(i * 0.618 + 0.1) * width)
    const y = Math.round(fraction(i * 0.755 + 0.3) * (height - 90)) + 20
    return `<path class="speck" style="animation-delay:${-(i % 9) * 1.4}s" fill="#c9f0ff" fill-opacity="${n(0.2 + (i % 4) * 0.12)}" d="M${x} ${y}h2v2h-2z"/>`
  })
  const surface = Array.from({ length: Math.ceil(width / 12) }, (_, i) => {
    const y = Math.round(Math.sin(i * 0.9) + Math.sin(i * 0.37) * 1.5) + 4
    return `<path fill="#d9fbff" fill-opacity="${i % 3 ? 0.55 : 0.85}" d="M${i * 12} ${y}h12v2h-12z"/>`
  })
  const green: [string, string, string] = ['#0d4a4c', '#17705f', '#38a077']
  const far: [string, string, string] = ['#0f3f5e', '#144e6b', '#1c607a']

  return svg(
    size,
    '.shaft{animation:shaft 9s ease-in-out infinite alternate}@keyframes shaft{from{opacity:.35}to{opacity:1}}' +
      '.kelp{animation:kelp 5s ease-in-out infinite alternate}@keyframes kelp{from{transform:skewX(-5deg)}to{transform:skewX(5deg)}}' +
      '.speck{animation:speck 13s ease-in-out infinite alternate}@keyframes speck{from{transform:translate(-8px,10px)}to{transform:translate(8px,-14px)}}',
    '<defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#2f9fc6"/><stop offset=".16" stop-color="#1b76ab"/><stop offset=".5" stop-color="#0e447f"/><stop offset="1" stop-color="#071f4b"/></linearGradient>' +
      '<linearGradient id="shaft" x2="0" y2="1"><stop stop-color="#c8f6ff" stop-opacity=".3"/><stop offset=".9" stop-color="#c8f6ff" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="lit" x2="0" y2="1"><stop stop-color="#bff0ff" stop-opacity=".2"/><stop offset=".6" stop-color="#021029" stop-opacity=".25"/></linearGradient>' +
      '<radialGradient id="deep" cy=".4" r=".8"><stop offset=".55" stop-color="#020b20" stop-opacity="0"/><stop offset="1" stop-color="#020b20" stop-opacity=".55"/></radialGradient>' +
      '<pattern id="grain" width="6" height="6" patternUnits="userSpaceOnUse"><path fill="#ffe9b0" fill-opacity=".16" d="M0 0h2v2H0zM3 3h2v2H3z"/></pattern></defs>' +
      `<path fill="url(#sea)" d="M0 0h${width}v${height}H0z"/>${shafts.join('')}` +
      `<g shape-rendering="crispEdges">${ridge(size, 92, 30, 6, '#0f4a7c', 1)}` +
      kelp(width * 0.33, height - 60, 30, far, 1) +
      kelp(width * 0.72, height - 58, 36, far, 3) +
      ridge(size, 58, 20, 6, '#0c3767', 4) +
      rock(width * 0.6, height - 22, 34, 18) +
      kelp(width * 0.05, height - 18, 40, green, 0) +
      kelp(width * 0.11, height - 14, 28, green, 2) +
      kelp(width * 0.9, height - 16, 44, green, 1.5) +
      ridge(size, 24, 9, 3, '#8a6f58', 2) +
      `<path fill="url(#grain)" d="M0 ${height - 18}h${width}v18H0z"/>` +
      rock(width * 0.17, height - 6, 20, 9) +
      coral(width * 0.24, height - 10, ['#7d2350', '#c13f6f', '#ff86a3']) +
      coral(width * 0.8, height - 8, ['#7a3a16', '#cf6a2a', '#ffb066']) +
      `${surface.join('')}</g>${specks.join('')}<path fill="url(#deep)" d="M0 0h${width}v${height}H0z"/>`,
  )
}
