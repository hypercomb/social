// The living world's own pictures: what a place builds as it grows (a stall,
// a lantern post, a boat on the shingle), what people carry while they are
// about their day (a rod, a bow, a basket, a hammer), and the hour and the
// weather laid over everything: dusk, night with pools of lamplight, rain,
// mist, fireflies. Same cartoon language as island-places.ts and
// island-sprites.ts: flat colour, one shade, a fat ink outline.
//
// Every look here is a WORD a member carries (places/living-world.ts:
// PROP_LOOKS, ACTIVITIES), so a member from any hive is drawn by this code
// and never brings a picture of its own.

import { islandHash } from '../places/island.js'
import type { Activity, PropLook, Weather } from '../places/living-world.js'
import type { IslandCamera } from './island-paint.js'
import { outlined, part, rounded } from './island-places.js'

const INK = '#1c1230'
const TAU = Math.PI * 2
const WOOD = '#8a5a33', WOOD_DARK = '#5e3c22', CLOTH = '#d9c7a0', STONE = '#b8b2a3', FLAME = '#ffb347', FLAME_CORE = '#fff0a8'

function line(ctx: CanvasRenderingContext2D, color: string, width: number, points: readonly (readonly [number, number])[]): void {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
  ctx.stroke()
}
function flame(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, frame: number): void {
  const lean = [0, 0.5, -0.3, 0.2][frame & 3]! * size * 0.3
  part(ctx, FLAME, () => {
    ctx.moveTo(x - size * 0.6, y)
    ctx.quadraticCurveTo(x - size * 0.8, y - size * 0.7, x + lean, y - size * 1.7)
    ctx.quadraticCurveTo(x + size * 0.8, y - size * 0.7, x + size * 0.6, y)
    ctx.closePath()
  })
  ctx.fillStyle = FLAME_CORE
  ctx.beginPath()
  ctx.ellipse(x + lean * 0.4, y - size * 0.45, size * 0.28, size * 0.5, 0, 0, TAU)
  ctx.fill()
}

/** How a prop stands this moment: its lamp lit, its flame on this frame. */
export interface PropState { readonly lit: boolean; readonly frame: number }
/** The looks that change with the hour or burn, so they are redrawn as time passes. */
export const LIVE_PROPS: ReadonlySet<PropLook> = new Set<PropLook>(['lantern-post', 'bonfire', 'signal-fire', 'stall', 'tent'])
/** How far each look throws light after dark, in cells; absent, it throws none. */
export const PROP_LIGHT: Readonly<Partial<Record<PropLook, number>>> = { 'lantern-post': 3.6, bonfire: 4.6, 'signal-fire': 5.4, stall: 2.4, tent: 2 }

const PROPS: Readonly<Record<PropLook, (ctx: CanvasRenderingContext2D, state: PropState) => void>> = {
  stall(ctx, state) {
    part(ctx, WOOD_DARK, () => ctx.rect(4.4, 9, 1.2, 13))
    part(ctx, WOOD_DARK, () => ctx.rect(18.4, 9, 1.2, 13))
    part(ctx, WOOD, () => rounded(ctx, 3.6, 15.4, 16.8, 6.4, 0.6), 14)
    for (let k = 0; k < 4; k++) {
      part(ctx, k % 2 ? '#f3ead2' : '#c4572e', () => { ctx.moveTo(2.6 + k * 4.7, 5.2); ctx.lineTo(7.3 + k * 4.7, 5.2); ctx.lineTo(7.3 + k * 4.7, 9.6); ctx.quadraticCurveTo(4.95 + k * 4.7, 11.2, 2.6 + k * 4.7, 9.6); ctx.closePath() })
    }
    part(ctx, '#e8b84a', () => ctx.arc(8, 14.4, 1.3, 0, TAU))
    part(ctx, '#b8432c', () => ctx.arc(11.4, 14.5, 1.2, 0, TAU))
    part(ctx, '#7fae5a', () => ctx.arc(14.8, 14.4, 1.3, 0, TAU))
    if (state.lit) { part(ctx, '#3a2a1c', () => ctx.rect(11.4, 9.6, 1.2, 1.6)); part(ctx, FLAME_CORE, () => ctx.arc(12, 12, 1.1, 0, TAU)) }
  },
  'lantern-post'(ctx, state) {
    part(ctx, '#3d4450', () => ctx.rect(11.3, 8, 1.4, 14))
    part(ctx, '#3d4450', () => rounded(ctx, 9.4, 20.6, 5.2, 1.6, 0.5))
    part(ctx, '#3d4450', () => { ctx.moveTo(9, 4.2); ctx.lineTo(15, 4.2); ctx.lineTo(13.6, 2.4); ctx.lineTo(10.4, 2.4); ctx.closePath() })
    part(ctx, state.lit ? FLAME_CORE : '#9fb3bd', () => rounded(ctx, 9.6, 4.2, 4.8, 4.4, 0.6))
    if (state.lit) { ctx.fillStyle = FLAME; ctx.beginPath(); ctx.ellipse(12, 6.6, 1, 1.5, 0, 0, TAU); ctx.fill() }
  },
  banner(ctx) {
    part(ctx, WOOD_DARK, () => ctx.rect(6.4, 2.6, 1.1, 19.6))
    part(ctx, '#c4572e', () => { ctx.moveTo(7.5, 3.4); ctx.lineTo(18.6, 3.4); ctx.lineTo(16.4, 8.2); ctx.lineTo(18.6, 13); ctx.lineTo(7.5, 13); ctx.closePath() }, 14)
    part(ctx, '#ffe08a', () => { for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + k * Math.PI / 3; const x = 12 + Math.cos(a) * 2.4, y = 8.2 + Math.sin(a) * 2.4; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y) } ctx.closePath() })
  },
  boat(ctx) {
    part(ctx, WOOD, () => { ctx.moveTo(1.6, 15); ctx.lineTo(22.4, 15); ctx.quadraticCurveTo(20.8, 21.4, 15.6, 21.6); ctx.lineTo(7.6, 21.6); ctx.quadraticCurveTo(3, 21.2, 1.6, 15); ctx.closePath() }, 14)
    part(ctx, '#f3ead2', () => ctx.rect(2.4, 15, 19.2, 1.3))
    part(ctx, WOOD_DARK, () => ctx.rect(11.5, 3, 1, 12))
    part(ctx, CLOTH, () => { ctx.moveTo(12.5, 3.6); ctx.quadraticCurveTo(20, 8, 18.4, 13.4); ctx.lineTo(12.5, 13.4); ctx.closePath() }, 16)
    part(ctx, '#c4572e', () => { ctx.moveTo(11.5, 3); ctx.lineTo(8.4, 4.1); ctx.lineTo(11.5, 5.2); ctx.closePath() })
  },
  well(ctx) {
    part(ctx, WOOD_DARK, () => ctx.rect(5.2, 6, 1.2, 12))
    part(ctx, WOOD_DARK, () => ctx.rect(17.6, 6, 1.2, 12))
    part(ctx, '#a3513a', () => { ctx.moveTo(3.2, 7.4); ctx.lineTo(12, 2.6); ctx.lineTo(20.8, 7.4); ctx.closePath() }, 12)
    line(ctx, INK, 0.4, [[12, 7.4], [12, 12.6]])
    part(ctx, WOOD, () => rounded(ctx, 10.6, 12.2, 2.8, 2.6, 0.5))
    part(ctx, STONE, () => rounded(ctx, 4.2, 15.4, 15.6, 6.6, 1.6), 14)
    part(ctx, '#27506a', () => ctx.ellipse(12, 16.4, 6.2, 1.5, 0, 0, TAU))
  },
  bonfire(ctx, state) {
    part(ctx, WOOD_DARK, () => { ctx.moveTo(4, 21.6); ctx.lineTo(18.6, 17); ctx.lineTo(19.6, 18.8); ctx.lineTo(5, 23.2); ctx.closePath() })
    part(ctx, WOOD, () => { ctx.moveTo(20, 21.6); ctx.lineTo(5.4, 17); ctx.lineTo(4.4, 18.8); ctx.lineTo(19, 23.2); ctx.closePath() })
    for (const [x, y] of [[4.4, 22], [8.2, 23], [15.8, 23], [19.6, 22]] as const) part(ctx, STONE, () => ctx.ellipse(x, y, 1.5, 1, 0, 0, TAU))
    flame(ctx, 12, 19.4, 5.4, state.frame)
    flame(ctx, 9.4, 19.8, 2.6, state.frame + 1)
    flame(ctx, 14.8, 19.8, 2.8, state.frame + 2)
  },
  statue(ctx) {
    part(ctx, STONE, () => rounded(ctx, 5.4, 18.4, 13.2, 3.8, 0.6), 14)
    part(ctx, '#d3cdbe', () => rounded(ctx, 7.2, 15.8, 9.6, 2.8, 0.5), 14)
    part(ctx, '#d3cdbe', () => { ctx.moveTo(9, 15.8); ctx.quadraticCurveTo(8.2, 10, 10.2, 8.4); ctx.lineTo(13.8, 8.4); ctx.quadraticCurveTo(15.8, 10, 15, 15.8); ctx.closePath() }, 12.6)
    part(ctx, '#e3ddd0', () => ctx.arc(12, 6.2, 2.5, 0, TAU), 12.8)
    part(ctx, '#d3cdbe', () => { ctx.moveTo(14.6, 10.2); ctx.lineTo(18.4, 5.2); ctx.lineTo(19.4, 6); ctx.lineTo(15.6, 11.6); ctx.closePath() })
    part(ctx, '#ffe08a', () => ctx.arc(19.2, 4.6, 1.2, 0, TAU))
  },
  'flower-bed'(ctx) {
    part(ctx, WOOD, () => rounded(ctx, 2.6, 17.6, 18.8, 4.6, 0.8), 14)
    part(ctx, '#3f2d1f', () => rounded(ctx, 3.6, 17, 16.8, 2.2, 0.8))
    const bloom = ['#e8667a', '#ffd36b', '#f3ead2', '#b78be0', '#e8667a', '#ffd36b']
    bloom.forEach((color, k) => {
      const x = 5.2 + k * 2.75, y = 14.4 - (k % 2) * 1.6
      line(ctx, '#4d7a3a', 0.7, [[x, 17.4], [x, y]])
      part(ctx, color, () => ctx.arc(x, y, 1.45, 0, TAU))
      ctx.fillStyle = '#7a4b0b'; ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill()
    })
  },
  crates(ctx) {
    const crate = (x: number, y: number, s: number): void => {
      part(ctx, WOOD, () => rounded(ctx, x, y, s, s, 0.4), x + s * 0.6)
      line(ctx, WOOD_DARK, 0.5, [[x + 0.6, y + 0.6], [x + s - 0.6, y + s - 0.6]])
      line(ctx, WOOD_DARK, 0.5, [[x + s - 0.6, y + 0.6], [x + 0.6, y + s - 0.6]])
    }
    crate(3, 14.4, 7.6); crate(11.4, 13, 9); crate(6.6, 7.6, 6.6)
    part(ctx, '#6b4a2c', () => ctx.ellipse(18.6, 20.8, 2.6, 1.3, 0, 0, TAU))
  },
  scaffold(ctx) {
    for (const x of [4, 19]) part(ctx, WOOD_DARK, () => ctx.rect(x, 3, 1.1, 19.4))
    for (const y of [7, 14]) part(ctx, WOOD, () => ctx.rect(3, y, 18.2, 1.4))
    line(ctx, WOOD_DARK, 0.7, [[4.6, 8.4], [19.4, 14]])
    line(ctx, WOOD_DARK, 0.7, [[19.4, 8.4], [4.6, 14]])
    part(ctx, STONE, () => rounded(ctx, 7, 17.4, 4.4, 4.8, 0.4), 9.6)
    part(ctx, '#c8c0ae', () => rounded(ctx, 12, 18.6, 5.2, 3.6, 0.4), 15)
    part(ctx, '#c8c0ae', () => rounded(ctx, 8.6, 4.4, 4, 2.6, 0.4))
  },
  'fish-rack'(ctx) {
    for (const x of [3.4, 19.6]) part(ctx, WOOD_DARK, () => ctx.rect(x, 6, 1.1, 16.2))
    part(ctx, WOOD, () => ctx.rect(2.4, 7.2, 19.4, 1.2))
    for (let k = 0; k < 5; k++) {
      const x = 5.6 + k * 3.2
      line(ctx, INK, 0.3, [[x, 8.4], [x, 9.8]])
      part(ctx, k % 2 ? '#9fb6c4' : '#c7d3d8', () => { ctx.moveTo(x, 9.6); ctx.quadraticCurveTo(x + 1.5, 12.6, x, 15.6); ctx.lineTo(x + 1, 17.2); ctx.lineTo(x - 1, 17.2); ctx.lineTo(x, 15.6); ctx.quadraticCurveTo(x - 1.5, 12.6, x, 9.6); ctx.closePath() })
    }
  },
  tent(ctx, state) {
    part(ctx, CLOTH, () => { ctx.moveTo(12, 4); ctx.lineTo(21.6, 21.6); ctx.lineTo(2.4, 21.6); ctx.closePath() }, 13.4)
    part(ctx, state.lit ? '#8a5a1c' : '#3a2a1c', () => { ctx.moveTo(12, 10.4); ctx.lineTo(15, 21.6); ctx.lineTo(9, 21.6); ctx.closePath() })
    if (state.lit) { ctx.fillStyle = FLAME_CORE; ctx.beginPath(); ctx.arc(12, 19.4, 1.1, 0, TAU); ctx.fill() }
    part(ctx, WOOD_DARK, () => ctx.rect(11.5, 2.2, 1, 2.6))
    part(ctx, '#c4572e', () => { ctx.moveTo(12.5, 2.2); ctx.lineTo(15.6, 3.1); ctx.lineTo(12.5, 4); ctx.closePath() })
  },
  'standing-stone'(ctx) {
    part(ctx, '#8d9396', () => { ctx.moveTo(8, 21.8); ctx.quadraticCurveTo(6.6, 9, 10, 4.2); ctx.quadraticCurveTo(13.4, 2.4, 15.2, 5.6); ctx.quadraticCurveTo(17.6, 13, 16.2, 21.8); ctx.closePath() }, 12.6)
    line(ctx, '#e9f3ef', 0.6, [[10.6, 9], [13.4, 9], [12, 11.6], [10.6, 9]])
    line(ctx, '#e9f3ef', 0.6, [[12, 13.4], [12, 17.4]])
    part(ctx, '#6f9a5a', () => ctx.ellipse(8.2, 21.4, 2.6, 1.1, 0, 0, TAU))
  },
  cart(ctx) {
    part(ctx, WOOD, () => { ctx.moveTo(3.6, 9.6); ctx.lineTo(19, 9.6); ctx.lineTo(17.8, 16.4); ctx.lineTo(4.8, 16.4); ctx.closePath() }, 13)
    line(ctx, WOOD_DARK, 1, [[19, 12], [23, 9.4]])
    part(ctx, '#c9b27a', () => ctx.ellipse(11.2, 9.4, 6.6, 2.6, 0, Math.PI, TAU))
    for (const x of [6.6, 15.6]) {
      part(ctx, WOOD_DARK, () => ctx.arc(x, 18.6, 3.3, 0, TAU))
      part(ctx, '#c9a877', () => ctx.arc(x, 18.6, 1.9, 0, TAU))
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, 18.6, 0.6, 0, TAU); ctx.fill()
    }
  },
  bell(ctx) {
    for (const x of [4.6, 18.4]) part(ctx, WOOD_DARK, () => ctx.rect(x, 5, 1.2, 17.2))
    part(ctx, WOOD, () => ctx.rect(3.6, 4, 17, 1.6))
    part(ctx, '#d9a441', () => { ctx.moveTo(8.6, 15.6); ctx.quadraticCurveTo(8.4, 7.4, 12, 7); ctx.quadraticCurveTo(15.6, 7.4, 15.4, 15.6); ctx.lineTo(16.6, 17.2); ctx.lineTo(7.4, 17.2); ctx.closePath() }, 12.8)
    part(ctx, '#8a5a1c', () => ctx.arc(12, 18.2, 1.1, 0, TAU))
    line(ctx, INK, 0.5, [[12, 5.6], [12, 7]])
  },
  beehive(ctx) {
    part(ctx, WOOD, () => rounded(ctx, 5.6, 19.4, 12.8, 2.6, 0.5), 13)
    for (let k = 0; k < 4; k++) {
      const w = 12.4 - k * 2.3
      part(ctx, k % 2 ? '#e0b04a' : '#eec463', () => rounded(ctx, 12 - w / 2, 16.2 - k * 3, w, 3.4, 1.5), 13)
    }
    part(ctx, '#3a2a1c', () => ctx.ellipse(12, 17.6, 1.2, 0.9, 0, 0, TAU))
    for (const [x, y] of [[17.6, 8.4], [6, 11.6], [19, 13.6]] as const) { ctx.fillStyle = '#2a2118'; ctx.beginPath(); ctx.arc(x, y, 0.55, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(x + 0.5, y, 0.4, 0, TAU); ctx.fill() }
  },
  'signal-fire'(ctx, state) {
    part(ctx, STONE, () => { ctx.moveTo(5.4, 21.8); ctx.lineTo(7.4, 11.4); ctx.lineTo(16.6, 11.4); ctx.lineTo(18.6, 21.8); ctx.closePath() }, 13)
    part(ctx, '#3d4450', () => { ctx.moveTo(5.8, 11.4); ctx.lineTo(18.2, 11.4); ctx.lineTo(16.8, 8.6); ctx.lineTo(7.2, 8.6); ctx.closePath() })
    line(ctx, 'rgba(28,18,48,0.4)', 0.4, [[7, 15], [17, 15]])
    line(ctx, 'rgba(28,18,48,0.4)', 0.4, [[6.4, 18.4], [17.6, 18.4]])
    flame(ctx, 12, 8.8, 4.4, state.frame)
    flame(ctx, 9.8, 8.8, 2, state.frame + 2)
  },
  bench(ctx) {
    for (const x of [5, 17.8]) part(ctx, WOOD_DARK, () => ctx.rect(x, 13, 1.2, 9))
    part(ctx, WOOD, () => rounded(ctx, 3.4, 16.4, 17.2, 1.9, 0.5), 14)
    part(ctx, WOOD, () => rounded(ctx, 3.8, 11.4, 16.4, 1.6, 0.5), 14)
    part(ctx, WOOD, () => rounded(ctx, 3.8, 13.8, 16.4, 1.4, 0.5), 14)
  },
}

/** Draws something a place built, on the 24 × 24 grid drawPlace uses. */
export function drawProp(ctx: CanvasRenderingContext2D, look: PropLook, state: PropState = { lit: false, frame: 0 }): void {
  outlined(ctx, ground => {
    ground.fillStyle = 'rgba(0, 0, 0, 0.28)'
    ground.beginPath()
    ground.ellipse(12, 22.4, look === 'lantern-post' || look === 'banner' ? 4 : 9.4, 1.6, 0, 0, TAU)
    ground.fill()
  }, art => PROPS[look](art, state))
}

// ── what people carry ─────────────────────────────────────────────────────

/** Activities whose tool moves, so the figure is redrawn as time passes. */
export const LIVE_ACTIVITIES: ReadonlySet<Activity> = new Set<Activity>(['fishing', 'smithing', 'stargazing', 'digging', 'singing', 'sleeping', 'lamplighting', 'gardening', 'carving', 'mending'])

/** Draws what someone is busy with beside a walker, on a 32 × 24 grid: the
 *  walker stands in the middle sixteen units, the tool reaches out to the
 *  side they face. `frame` is 0–3. */
export function drawTool(ctx: CanvasRenderingContext2D, doing: Activity, facing: 'up' | 'down' | 'left' | 'right', frame: number): void {
  if (doing === 'idle' || doing === 'walking') return
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.setTransform(width / 32, 0, 0, height / 24, 0, 0)
  // A tool turns with its holder; the letters over a sleeper would read backwards.
  if (facing === 'left' && doing !== 'sleeping') { ctx.translate(32, 0); ctx.scale(-1, 1) }
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const beat = frame & 3
  const inked = (color: string, path: () => void, width = 0.5): void => { ctx.fillStyle = color; ctx.beginPath(); path(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = width; ctx.stroke() }
  const stick = (color: string, w: number, points: readonly (readonly [number, number])[]): void => { line(ctx, INK, w + 0.7, points); line(ctx, color, w, points) }
  switch (doing) {
    case 'fishing': {
      const dip = beat === 1 ? 0.7 : beat === 3 ? -0.4 : 0
      stick(WOOD, 0.6, [[20, 17], [29.4, 4.6]])
      line(ctx, 'rgba(255,255,255,0.8)', 0.25, [[29.4, 4.6], [30.6, 19 + dip]])
      inked('#e8452e', () => ctx.arc(30.6, 19.6 + dip, 0.9, 0, TAU), 0.35)
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.3
      ctx.beginPath(); ctx.ellipse(30.6, 21.2, 1.4 + beat * 0.3, 0.5, 0, 0, TAU); ctx.stroke()
      break
    }
    case 'hunting': {
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(19.4, 14.4, 5.4, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke()
      ctx.strokeStyle = WOOD; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(19.4, 14.4, 5.4, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke()
      line(ctx, '#f3ead2', 0.25, [[20.9, 9.5], [20.9, 19.3]])
      inked('#6b4a2c', () => rounded(ctx, 8.6, 11.6, 2.2, 6.4, 0.6))
      for (const x of [9, 9.8, 10.5]) line(ctx, '#e8667a', 0.45, [[x, 11.6], [x - 0.2, 9.6]])
      break
    }
    case 'foraging': {
      inked('#c9a877', () => { ctx.moveTo(20, 17.4); ctx.lineTo(26, 17.4); ctx.lineTo(25.2, 21.6); ctx.lineTo(20.8, 21.6); ctx.closePath() })
      ctx.strokeStyle = INK; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(23, 17.4, 2.6, Math.PI, TAU); ctx.stroke()
      for (const [x, color] of [[21.4, '#b8432c'], [23, '#7fae5a'], [24.6, '#e8b84a']] as const) inked(color, () => ctx.arc(x, 17, 0.9, 0, TAU), 0.3)
      break
    }
    case 'trading': {
      inked('#d9a441', () => ctx.arc(21.6, 16.8, 1.3, 0, TAU), 0.4)
      inked('#f3d58a', () => ctx.arc(23.4, 18.4, 1.1, 0, TAU), 0.4)
      inked('#6b4a2c', () => rounded(ctx, 20.2, 19.4, 4.6, 2.4, 0.8))
      break
    }
    case 'mending': {
      const pull = beat % 2 ? 0.5 : 0
      ctx.strokeStyle = '#d8cfb8'; ctx.lineWidth = 0.3
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(19 + k * 1.6, 14.4); ctx.lineTo(18 + k * 2.4, 21.6); ctx.stroke() }
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(18.6 - k * 0.3, 15.6 + k * 1.8); ctx.lineTo(26 + k * 0.7, 15.6 + k * 1.8); ctx.stroke() }
      stick('#c9a877', 0.5, [[21, 14.6 - pull], [23.6, 12.4 - pull]])
      break
    }
    case 'smithing': {
      inked('#3d4450', () => { ctx.moveTo(19, 17.6); ctx.lineTo(27.6, 17.6); ctx.lineTo(26, 19.4); ctx.lineTo(24.4, 19.4); ctx.lineTo(24.8, 21.6); ctx.lineTo(21, 21.6); ctx.lineTo(21.4, 19.4); ctx.lineTo(20, 19.4); ctx.closePath() })
      const up = beat < 2
      ctx.save()
      ctx.translate(20.4, 14.6); ctx.rotate(up ? -0.9 : 0.35)
      stick(WOOD, 0.6, [[0, 0], [4.6, 0]])
      inked('#8d9396', () => rounded(ctx, 4.2, -1.4, 2.2, 2.8, 0.4))
      ctx.restore()
      if (!up) for (const [dx, dy] of [[-1.6, -1.4], [1.4, -1.8], [2.4, -0.4]] as const) { ctx.fillStyle = FLAME_CORE; ctx.beginPath(); ctx.arc(24 + dx, 17 + dy, 0.4, 0, TAU); ctx.fill() }
      break
    }
    case 'stargazing': {
      ctx.save()
      ctx.translate(19.8, 9.8); ctx.rotate(-0.85)
      inked('#d9a441', () => rounded(ctx, 0, -0.8, 5.4, 1.6, 0.4))
      inked('#8a5a1c', () => rounded(ctx, 5, -1.1, 1.8, 2.2, 0.4))
      ctx.restore()
      for (const [x, y, r] of [[26.4, 3.2, 0.55], [29, 6.4, 0.4], [24.6, 1.6, 0.35]] as const) { ctx.fillStyle = '#fff6c8'; ctx.beginPath(); ctx.arc(x, y, r + (beat === 2 ? 0.12 : 0), 0, TAU); ctx.fill() }
      break
    }
    case 'patrolling': {
      stick(WOOD, 0.6, [[20.6, 22], [20.6, 3.6]])
      inked('#c7d3d8', () => { ctx.moveTo(20.6, 0.8); ctx.lineTo(21.8, 3.8); ctx.lineTo(19.4, 3.8); ctx.closePath() }, 0.4)
      break
    }
    case 'gardening': {
      const tip = beat % 2 ? 0.5 : 0
      inked('#7d9aa6', () => rounded(ctx, 20, 15.2, 4.2, 3.6, 0.6))
      stick('#7d9aa6', 0.5, [[24.2, 16.2], [27, 14.6 + tip]])
      ctx.strokeStyle = INK; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(22.1, 15.2, 1.5, Math.PI, TAU); ctx.stroke()
      if (tip) for (const dx of [0, 0.8, 1.6]) line(ctx, '#bfe3ff', 0.3, [[27.2 + dx, 15.6], [27.4 + dx, 18.4]])
      inked('#7fae5a', () => ctx.ellipse(28, 21.4, 1.8, 0.9, 0, 0, TAU), 0.35)
      break
    }
    case 'carving': {
      inked('#c9a877', () => rounded(ctx, 20.4, 15.6, 4.6, 6, 0.8))
      line(ctx, WOOD_DARK, 0.3, [[21.4, 17.4], [24, 17.4]])
      line(ctx, WOOD_DARK, 0.3, [[21.4, 19.2], [24, 19.2]])
      stick('#8d9396', 0.45, [[19.4, 14.4 + (beat % 2 ? 0.5 : 0)], [21.6, 16]])
      break
    }
    case 'lamplighting': {
      stick(WOOD, 0.55, [[20.4, 21.6], [22.4, 5.4]])
      const glow = ctx.createRadialGradient(22.6, 4, 0.2, 22.6, 4, 4.4)
      glow.addColorStop(0, 'rgba(255, 224, 138, 0.8)'); glow.addColorStop(1, 'rgba(255, 224, 138, 0)')
      ctx.fillStyle = glow; ctx.fillRect(18, 0, 10, 9)
      inked(beat % 2 ? FLAME_CORE : FLAME, () => ctx.ellipse(22.6, 4, 0.9, 1.4, 0, 0, TAU), 0.35)
      break
    }
    case 'sleeping': {
      ctx.fillStyle = '#e9f0ff'
      ctx.font = 'bold 3.4px system-ui, sans-serif'
      const rise = beat * 0.5
      ctx.globalAlpha = 0.9; ctx.fillText('z', 19.6, 6.8 - rise)
      ctx.globalAlpha = 0.7; ctx.font = 'bold 2.6px system-ui, sans-serif'; ctx.fillText('z', 22, 4.2 - rise)
      ctx.globalAlpha = 0.5; ctx.font = 'bold 2px system-ui, sans-serif'; ctx.fillText('z', 23.8, 2.4 - rise)
      break
    }
    case 'sketching': {
      stick(WOOD_DARK, 0.5, [[20.6, 22], [22.6, 11.6]])
      stick(WOOD_DARK, 0.5, [[26.4, 22], [24.4, 11.6]])
      inked('#f3ead2', () => rounded(ctx, 19.8, 9.4, 7.4, 6, 0.4))
      line(ctx, '#5d7fa3', 0.4, [[21, 13.6], [22.6, 11.4], [24, 13], [25.8, 10.8]])
      break
    }
    case 'digging': {
      const sunk = beat % 2 ? 1 : 0
      stick(WOOD, 0.6, [[19.6, 11.6], [22.8, 19.4 + sunk]])
      inked('#8d9396', () => { ctx.moveTo(21.6, 19 + sunk); ctx.lineTo(24.4, 18.6 + sunk); ctx.lineTo(24, 22 + sunk); ctx.closePath() }, 0.4)
      inked('#6b4a2c', () => ctx.ellipse(26.4, 21.6, 2.4, 1.1, 0, 0, TAU), 0.35)
      break
    }
    case 'singing': {
      const lift = beat * 0.5
      ctx.fillStyle = '#fff6c8'; ctx.strokeStyle = INK; ctx.lineWidth = 0.25
      for (const [x, y] of [[20.4, 7.4 - lift], [23.4, 4.6 - lift * 0.7]] as const) {
        ctx.beginPath(); ctx.ellipse(x, y, 0.9, 0.7, -0.4, 0, TAU); ctx.fill(); ctx.stroke()
        line(ctx, '#fff6c8', 0.35, [[x + 0.8, y], [x + 0.8, y - 2.6], [x + 1.9, y - 2.1]])
      }
      break
    }
    case 'watching': {
      inked('#d9a441', () => rounded(ctx, 19.4, 8, 4.4, 1.5, 0.4))
      inked('#8a5a1c', () => rounded(ctx, 23.4, 7.7, 1.6, 2.1, 0.4))
      break
    }
    case 'herding': {
      stick(WOOD, 0.55, [[20.2, 22], [20.2, 6]])
      ctx.strokeStyle = INK; ctx.lineWidth = 1.25; ctx.beginPath(); ctx.arc(21.8, 6, 1.6, Math.PI, TAU); ctx.stroke()
      ctx.strokeStyle = WOOD; ctx.lineWidth = 0.55; ctx.beginPath(); ctx.arc(21.8, 6, 1.6, Math.PI, TAU); ctx.stroke()
      inked('#efe9dc', () => ctx.ellipse(26.6, 18.6, 2.9, 2, 0, 0, TAU))
      inked('#efe9dc', () => ctx.arc(29.4, 16.8, 1.3, 0, TAU))
      line(ctx, INK, 0.55, [[25.2, 20.2], [25.2, 22]])
      line(ctx, INK, 0.55, [[28, 20.2], [28, 22]])
      line(ctx, '#8d9396', 0.4, [[29.6, 15.6], [30.6, 14.6]])
      break
    }
    case 'praying': {
      const glow = ctx.createRadialGradient(16, 6, 0.4, 16, 6, 7)
      glow.addColorStop(0, 'rgba(198, 255, 224, 0.5)'); glow.addColorStop(1, 'rgba(198, 255, 224, 0)')
      ctx.fillStyle = glow; ctx.fillRect(8, 0, 16, 13)
      break
    }
  }
  ctx.restore()
}

// ── the hour and the weather ──────────────────────────────────────────────

/** A light standing in the world, in cells. */
export interface SkyLight { readonly x: number; readonly y: number; readonly radius: number; readonly flicker?: boolean; readonly cool?: boolean }
export interface Sky {
  /** 0 by day, 1 in the dead of night, between at dawn and dusk. */
  readonly dark: number
  readonly hour: number
  readonly weather: Weather
  readonly time: number
  readonly lights: readonly SkyLight[]
  /** Open ground, where fireflies drift; absent, there are none. */
  readonly meadow?: (col: number, row: number) => boolean
}

let scratchNight: HTMLCanvasElement | null = null

/** Lays the hour and the weather over the whole view. The canvas is cleared
 *  first, so by a clear day it draws nothing at all. */
export function paintSky(ctx: CanvasRenderingContext2D, camera: IslandCamera, sky: Sky): void {
  const { width, height, tile, dpr } = camera
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  if (!width || !height) return
  const dark = Math.max(0, Math.min(1, sky.dark))
  if (dark > 0.01) {
    // Night is painted on its own sheet, the lights cut out of it, and the
    // sheet laid down once: overlapping lights never punch through twice.
    const half = 2
    const w = Math.max(1, Math.ceil(width / half)), h = Math.max(1, Math.ceil(height / half))
    if (!scratchNight) scratchNight = document.createElement('canvas')
    if (scratchNight.width !== w) scratchNight.width = w
    if (scratchNight.height !== h) scratchNight.height = h
    let night: CanvasRenderingContext2D | null = null
    try { night = scratchNight.getContext('2d') } catch { night = null }
    if (night) {
      night.setTransform(1, 0, 0, 1, 0, 0)
      night.globalCompositeOperation = 'source-over'
      night.clearRect(0, 0, w, h)
      // Deep blue at night; the sun going down or coming up warms the edge of it.
      const edge = Math.sin(dark * Math.PI)
      night.fillStyle = `rgba(${Math.round(12 + edge * 70)}, ${Math.round(18 + edge * 22)}, ${Math.round(54 - edge * 8)}, ${0.68 * dark})`
      night.fillRect(0, 0, w, h)
      night.globalCompositeOperation = 'destination-out'
      for (const light of sky.lights) {
        const x = (light.x * tile - camera.x) / half, y = (light.y * tile - camera.y) / half
        const wobble = light.flicker ? 1 + Math.sin(sky.time * 9 + light.x * 3.1) * 0.05 + Math.sin(sky.time * 23 + light.y) * 0.03 : 1
        const r = light.radius * tile * wobble / half
        if (x < -r || y < -r || x > w + r || y > h + r) continue
        const pool = night.createRadialGradient(x, y, r * 0.12, x, y, r)
        pool.addColorStop(0, 'rgba(0, 0, 0, 0.92)'); pool.addColorStop(0.55, 'rgba(0, 0, 0, 0.5)'); pool.addColorStop(1, 'rgba(0, 0, 0, 0)')
        night.fillStyle = pool
        night.fillRect(x - r, y - r, r * 2, r * 2)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(scratchNight, 0, 0, w * half, h * half)
    }
    // The lights themselves are warm.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'lighter'
    for (const light of sky.lights) {
      const x = light.x * tile - camera.x, y = light.y * tile - camera.y
      const r = light.radius * tile * 0.8
      if (x < -r || y < -r || x > width + r || y > height + r) continue
      const warm = ctx.createRadialGradient(x, y, 0, x, y, r)
      warm.addColorStop(0, light.cool ? `rgba(120, 220, 190, ${0.2 * dark})` : `rgba(255, 176, 92, ${0.24 * dark})`)
      warm.addColorStop(1, 'rgba(0, 0, 0, 0)')
      ctx.fillStyle = warm
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    ctx.globalCompositeOperation = 'source-over'
    if (dark > 0.55 && sky.weather === 'clear' && sky.meadow) fireflies(ctx, camera, sky.time, (dark - 0.55) / 0.45, sky.meadow)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (sky.weather === 'rain') rain(ctx, camera, sky.time, dark)
  else if (sky.weather === 'mist') mist(ctx, camera, sky.time)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

function fireflies(ctx: CanvasRenderingContext2D, camera: IslandCamera, time: number, strength: number, meadow: (col: number, row: number) => boolean): void {
  const { tile } = camera
  const BLOCK = 4
  const c0 = Math.floor(camera.x / tile / BLOCK) - 1, c1 = Math.ceil((camera.x + camera.width) / tile / BLOCK) + 1
  const r0 = Math.floor(camera.y / tile / BLOCK) - 1, r1 = Math.ceil((camera.y + camera.height) / tile / BLOCK) + 1
  ctx.globalCompositeOperation = 'lighter'
  for (let br = r0; br <= r1; br++) for (let bc = c0; bc <= c1; bc++) {
    if (islandHash(bc, br, 911) > 0.5) continue
    const col = bc * BLOCK + islandHash(bc, br, 913) * BLOCK, row = br * BLOCK + islandHash(bc, br, 917) * BLOCK
    if (!meadow(Math.floor(col), Math.floor(row))) continue
    const phase = islandHash(bc, br, 919) * TAU
    const x = (col + Math.sin(time * 0.6 + phase) * 0.8) * tile - camera.x
    const y = (row + Math.cos(time * 0.45 + phase * 1.7) * 0.6 - 0.8) * tile - camera.y
    const blink = Math.max(0, Math.sin(time * 1.7 + phase * 3)) * strength
    if (blink < 0.05) continue
    const r = tile * 0.34
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, `rgba(214, 255, 140, ${0.85 * blink})`); glow.addColorStop(0.3, `rgba(190, 255, 120, ${0.3 * blink})`); glow.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  ctx.globalCompositeOperation = 'source-over'
}

function rain(ctx: CanvasRenderingContext2D, camera: IslandCamera, time: number, dark: number): void {
  const { width, height, tile } = camera
  ctx.fillStyle = `rgba(52, 72, 98, ${0.24 * (1 - dark * 0.6)})`
  ctx.fillRect(0, 0, width, height)
  // Streaks fall in the world, so walking through the rain moves through it.
  const span = tile * 7, fall = tile * 15, slant = 0.22
  ctx.strokeStyle = 'rgba(214, 232, 248, 0.5)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  const count = Math.ceil(width * height / 3400)
  for (let k = 0; k < count; k++) {
    const sx = islandHash(k, 3, 701) * (width + span), speed = 0.8 + islandHash(k, 5, 701) * 0.5
    const y = ((islandHash(k, 7, 701) * (height + span) + time * fall * speed - camera.y * 0.6) % (height + span) + (height + span)) % (height + span) - span * 0.5
    const x = ((sx - y * slant - camera.x * 0.6) % (width + span) + (width + span)) % (width + span) - span * 0.5
    const length = tile * (0.42 + islandHash(k, 9, 701) * 0.3)
    ctx.moveTo(x, y)
    ctx.lineTo(x - length * slant, y + length)
  }
  ctx.stroke()
  // Rings where drops land.
  ctx.strokeStyle = 'rgba(214, 232, 248, 0.3)'
  ctx.lineWidth = 1
  const rings = Math.ceil(count / 5)
  for (let k = 0; k < rings; k++) {
    const life = (time * (0.9 + islandHash(k, 11, 703) * 0.5) + islandHash(k, 13, 703)) % 1
    const beat = Math.floor(time * (0.9 + islandHash(k, 11, 703) * 0.5) + islandHash(k, 13, 703))
    const x = islandHash(k, beat, 705) * width, y = islandHash(beat, k, 707) * height
    ctx.globalAlpha = 1 - life
    ctx.beginPath()
    ctx.ellipse(x, y, tile * 0.3 * life, tile * 0.13 * life, 0, 0, TAU)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function mist(ctx: CanvasRenderingContext2D, camera: IslandCamera, time: number): void {
  const { width, height, tile } = camera
  ctx.fillStyle = 'rgba(214, 226, 230, 0.14)'
  ctx.fillRect(0, 0, width, height)
  const span = tile * 26
  for (let k = 0; k < 9; k++) {
    const drift = time * tile * (0.18 + islandHash(k, 3, 801) * 0.16)
    const wx = islandHash(k, 5, 801) * span * 3 + drift, wy = islandHash(k, 7, 801) * span * 2
    const x = ((wx - camera.x) % (width + span) + (width + span)) % (width + span) - span * 0.5
    const y = ((wy - camera.y) % (height + span) + (height + span)) % (height + span) - span * 0.5
    const rx = tile * (7 + islandHash(k, 9, 801) * 5), ry = rx * 0.42
    ctx.save()
    ctx.translate(x, y); ctx.scale(1, ry / rx)
    const bank = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
    bank.addColorStop(0, 'rgba(236, 242, 244, 0.34)'); bank.addColorStop(1, 'rgba(236, 242, 244, 0)')
    ctx.fillStyle = bank
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2)
    ctx.restore()
  }
}

/** The little dial that shows the hour: the sun or the moon on its arc over a
 *  horizon, the sky behind it the colour of that hour, a cloud when it rains. */
export function drawDial(ctx: CanvasRenderingContext2D, hour: number, dark: number, weather: Weather): void {
  const { width, height } = ctx.canvas
  ctx.setTransform(width / 24, 0, 0, height / 24, 0, 0)
  ctx.clearRect(0, 0, 24, 24)
  ctx.save()
  ctx.beginPath(); ctx.arc(12, 12, 11, 0, TAU); ctx.clip()
  const edge = Math.sin(Math.max(0, Math.min(1, dark)) * Math.PI)
  const sky = ctx.createLinearGradient(0, 1, 0, 16)
  const mix = (day: number, night: number, warm: number): number => Math.round(day + (night - day) * dark + (warm - day) * edge * 0.6)
  sky.addColorStop(0, `rgb(${mix(96, 14, 120)}, ${mix(176, 20, 96)}, ${mix(226, 58, 140)})`)
  sky.addColorStop(1, `rgb(${mix(196, 40, 255)}, ${mix(228, 50, 170)}, ${mix(240, 96, 110)})`)
  ctx.fillStyle = sky; ctx.fillRect(0, 0, 24, 24)
  if (dark > 0.6) for (const [x, y] of [[5, 5], [9, 3.4], [17.4, 4.6], [19.6, 8.4], [3.6, 9.6], [13.4, 6.6]] as const) { ctx.fillStyle = `rgba(255, 250, 220, ${(dark - 0.6) * 2.2})`; ctx.beginPath(); ctx.arc(x, y, 0.42, 0, TAU); ctx.fill() }
  // The sun rides from six to eighteen, the moon the other half of the day.
  const day = hour >= 6 && hour < 18
  const along = day ? (hour - 6) / 12 : ((hour + 6) % 24) / 12
  const angle = Math.PI * (1 - along)
  const x = 12 + Math.cos(angle) * 8.4, y = 15.4 - Math.sin(angle) * 10
  if (day) {
    ctx.fillStyle = 'rgba(255, 226, 130, 0.35)'; ctx.beginPath(); ctx.arc(x, y, 4.2, 0, TAU); ctx.fill()
    ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, TAU); ctx.fill()
  } else {
    ctx.fillStyle = '#f2f0dc'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, TAU); ctx.fill()
    ctx.fillStyle = `rgb(${mix(96, 14, 120)}, ${mix(176, 20, 96)}, ${mix(226, 58, 140)})`; ctx.beginPath(); ctx.arc(x + 1.1, y - 0.6, 2.1, 0, TAU); ctx.fill()
  }
  ctx.fillStyle = dark > 0.5 ? '#1f3b34' : '#4f8a4c'
  ctx.beginPath(); ctx.moveTo(0, 17.2); ctx.quadraticCurveTo(7, 13.6, 12, 16.2); ctx.quadraticCurveTo(18, 19, 24, 15.4); ctx.lineTo(24, 24); ctx.lineTo(0, 24); ctx.closePath(); ctx.fill()
  if (weather !== 'clear') {
    ctx.fillStyle = weather === 'rain' ? '#8fa0b0' : 'rgba(236, 242, 244, 0.85)'
    for (const [cx, cy, r] of [[8.4, 9.4, 2.6], [11.6, 8, 3.2], [15, 9.6, 2.6]] as const) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill() }
    ctx.fillRect(8.4, 9.4, 6.6, 2.8)
    if (weather === 'rain') { ctx.strokeStyle = '#cfe4f6'; ctx.lineWidth = 0.6; ctx.beginPath(); for (const rx of [9, 12, 15]) { ctx.moveTo(rx, 13.4); ctx.lineTo(rx - 0.7, 15.6) } ctx.stroke() }
    else { ctx.fillStyle = 'rgba(236, 242, 244, 0.5)'; ctx.fillRect(0, 13.4, 24, 2.4) }
  }
  ctx.restore()
  ctx.strokeStyle = '#e9d9a4'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(12, 12, 11, 0, TAU); ctx.stroke()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}
