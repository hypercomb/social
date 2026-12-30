// Architecture is painted in room coordinates. Only the silhouette of permanent
// terrain follows the tile grid. The strata underneath run across the entire cut.
import { TILE } from '../engine/constants.js'
import { sol_noise, type RoomPalette } from './palette.js'

type Brush = CanvasRenderingContext2D
const tau = Math.PI * 2

function polygon(x: Brush, colour: string, ...points: number[]): void {
  x.beginPath()
  x.moveTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) x.lineTo(points[i], points[i + 1])
  x.closePath()
  x.fillStyle = colour
  x.fill()
}

function halo(x: Brush, cx: number, cy: number, size: number, colour: string): void {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, size)
  g.addColorStop(0, colour)
  g.addColorStop(1, colour.slice(0, 7) + '00')
  x.fillStyle = g
  x.fillRect(cx - size, cy - size, size * 2, size * 2)
}

const halls: Record<string, string[]> = {
  sandstone: ['#201426', '#a55542', '#ffd583', '#523041', '#301c30', '#160f20', '#882b32'],
  crystal: ['#0d102e', '#504da4', '#94edff', '#31306a', '#1b1b46', '#0c0c24', '#503883'],
  verdant: ['#071d26', '#22716b', '#e4ffa1', '#1c4f4c', '#0f3136', '#081b23', '#34603b'],
  abyss: ['#07112c', '#135077', '#6deacc', '#18355a', '#10203b', '#070f22', '#264558'],
}

/** An opening onto a sunken city. The silhouettes, columns and suspended
 * ornaments are drawn back-to-front once, then cached by the renderer. */
export function paintVault(x: Brush, w: number, h: number, theme: string, seed: number): void {
  const [sky, mist, light, far, stone, ink, silk] = halls[theme] ?? halls.sandstone
  const random = sol_noise(seed)
  const bays = Math.max(3, Math.round(w / (theme === 'crystal' ? 118 : 165)) | 1)
  const span = w / bays
  const horizon = h * .68
  const cy = h * .315
  const cx = w / 2
  const radius = Math.min(span * .13, h * .075)
  const skyWash = x.createLinearGradient(0, 0, 0, h)
  skyWash.addColorStop(0, sky)
  skyWash.addColorStop(.44, mist)
  skyWash.addColorStop(.65, light)
  skyWash.addColorStop(1, stone)
  x.fillStyle = skyWash
  x.fillRect(0, 0, w, h)
  halo(x, cx, cy, radius * 5, light + 'ab')
  // A suspended astrolabe in the high window.
  x.save()
  x.translate(cx, cy)
  x.strokeStyle = light + 'b0'
  for (const ring of [1.1, 1.38, 1.5, 2.25]) {
    x.lineWidth = ring === 1.38 ? 1.4 : .55
    x.beginPath(); x.arc(0, 0, radius * ring, 0, tau); x.stroke()
  }
  for (let i = 0; i < 48; i++) {
    x.rotate(tau / 48)
    const len = i % 6 ? 1.65 : 2.55
    polygon(x, light + 'aa', -1, radius * 1.5, 0, radius * len, 1, radius * 1.5)
  }
  x.fillStyle = light
  x.beginPath(); x.arc(0, 0, radius, 0, tau); x.fill()
  if (theme !== 'sandstone') {
    x.fillStyle = mist
    x.beginPath(); x.arc(radius * .29, -radius * .18, radius * .84, 0, tau); x.fill()
  }
  x.restore()
  // Haze separates the spires on the far shore from the broken aqueduct.
  for (let layer = 0; layer < 2; layer++) {
    const tone = layer ? stone : far
    x.globalAlpha = layer ? .82 : .52
    for (let a = -8; a < w;) {
      const b = 6 + random() * 17
      const y = horizon - h * (.015 + random() * (layer ? .16 : .24))
      const top = y - random() * b * 1.8
      x.fillStyle = tone
      x.fillRect(a, y, b, h - y)
      polygon(x, tone, a - 2, y, a + b / 2, top, a + b + 2, y)
      x.fillRect(a + b / 2, top - 6, 1, 10)
      x.fillStyle = light + '85'
      for (let j = 0; j < 3; j++) if (random() > .42) x.fillRect(a + b / 2, y + 4 + j * 6, 1.3, 3)
      a += b + random() * 5
    }
  }
  x.globalAlpha = 1
  const water = x.createLinearGradient(0, horizon, 0, h)
  water.addColorStop(0, mist); water.addColorStop(.45, stone); water.addColorStop(1, ink)
  x.fillStyle = water; x.fillRect(0, horizon, w, h - horizon)
  for (let i = 0; i < w; i++) {
    const a = random() * w
    x.fillStyle = light + (Math.abs(a - cx) < radius * 1.6 ? '60' : '1c')
    x.fillRect(a, horizon + random() * (h - horizon), random() * 16, .8)
  }
  for (let a = 0; a < w; a += 44) {
    const base = horizon - 18 + Math.sin(a / 95) * 7
    x.fillStyle = ink
    x.beginPath(); x.moveTo(a, h); x.lineTo(a, base); x.lineTo(a + 44, base - 3)
    x.lineTo(a + 44, h); x.lineTo(a + 41, h); x.lineTo(a + 41, base + 23)
    x.arc(a + 22, base + 23, 19, 0, Math.PI, true)
    x.lineTo(a + 3, h); x.fill()
  }
  // Ribbed vaults, recessed fluting and pendant standards.
  const spring = h * .41
  for (let i = 0; i < bays; i++) {
    const a = i * span, mid = a + span / 2
    const peak = h * (i === (bays - 1) / 2 ? .10 : .19)
    x.beginPath(); x.moveTo(a, spring)
    x.bezierCurveTo(a, spring - h * .14, mid - span * .23, peak + h * .06, mid, peak)
    x.bezierCurveTo(mid + span * .23, peak + h * .06, a + span, spring - h * .14, a + span, spring)
    x.lineTo(a + span, 0); x.lineTo(a, 0); x.closePath()
    x.fillStyle = ink; x.fill()
    for (const [thickness, colour] of [[26, ink], [22, far], [19, stone], [12, ink], [8, mist], [6, stone]] as const) {
      x.lineWidth = thickness; x.strokeStyle = colour; x.stroke()
    }
    for (const sign of [-1, 1]) {
      const px = mid + sign * span * .32
      x.fillStyle = stone
      x.fillRect(px, peak + h * .10, 2, h)
      x.fillRect(px + 4, peak + h * .10, 1, h)
    }
    if (i !== (bays - 1) / 2) {
      const py = peak + h * (.13 + random() * .09)
      x.fillStyle = ink; x.fillRect(mid - .8, 0, 1.6, py)
      polygon(x, ink, mid, py - 10, mid + 7, py, mid, py + 14, mid - 7, py)
      polygon(x, light, mid, py - 5, mid + 4, py, mid, py + 9, mid - 4, py)
      halo(x, mid, py, 34, light + '97')
    }
  }
  for (let i = 0; i <= bays; i++) {
    const a = i * span
    const g = x.createLinearGradient(a - 15, 0, a + 15, 0)
    g.addColorStop(0, far); g.addColorStop(.18, stone); g.addColorStop(.6, ink); g.addColorStop(1, stone)
    x.fillStyle = g; x.fillRect(a - 15, spring - 10, 30, h)
    for (const dx of [-12, -8, 7, 11]) {
      x.fillStyle = ink; x.fillRect(a + dx, spring, 2, h)
    }
    for (const y of [spring - 13, h * .78]) {
      for (const [dy, width, height] of [[0, 44, 6], [6, 38, 5], [11, 34, 4]]) {
        x.fillStyle = g; x.fillRect(a - width / 2, y + dy, width, height)
        x.fillStyle = light + '58'; x.fillRect(a - width / 2, y + dy, width, 1)
      }
    }
    const end = spring + 38 + random() * 27
    polygon(x, silk, a - 11, 0, a + 11, 0, a + 11, end, a, end + 14, a - 11, end)
    x.fillStyle = light + '7a'
    for (const dx of [-9, 8]) x.fillRect(a + dx, 0, 1, end)
    polygon(x, light + '95', a, end - 37, a + 6, end - 17, a, end + 4, a - 6, end - 17)
    polygon(x, silk, a, end - 30, a + 4, end - 17, a, end - 4, a - 4, end - 17)
  }
  // Pools of light in the distance stay behind the playable plane.
  const shade = x.createRadialGradient(cx, cy, radius, cx, cy, Math.max(h, w) * .64)
  shade.addColorStop(0, ink + '33'); shade.addColorStop(.65, ink + '82'); shade.addColorStop(1, ink + 'ea')
  x.fillStyle = shade; x.fillRect(0, 0, w, h)
  for (let i = 0; i < 12; i++) {
    const a = cx - span * .36 + random() * span * .72
    polygon(x, light + '09', a, cy - radius, a + random() * 20, cy, a - 40, h, a - 125, h)
  }
  // Clusters grow from the foot of each arch, below the playable layer.
  for (let i = 0; i < bays; i++) {
    const root = (i + .17 + .66 * random()) * span
    const floor = h - TILE + 4
    if (theme === 'sandstone') {
      const y = floor - 34 - random() * 28
      polygon(x, ink, root - 6, floor, root - 3, y, root + 3, y, root + 6, floor)
      halo(x, root, y - 8, 46, '#ff883e62')
      for (let f = -2; f <= 2; f++) {
        const a = root + f * 3
        polygon(x, '#ffb852ad', a - 4, y, a + 2, y - 7 - random() * 12, a + 4, y)
      }
      polygon(x, stone, root - 14, y, root + 14, y, root + 5, y + 9, root - 5, y + 9)
      x.fillStyle = '#cf8348'; x.fillRect(root - 14, y, 28, 2)
      continue
    }
    for (let j = -4; j <= 4; j++) {
      const a = root + j * 5
      const tip = a + j * (3 + random() * 5)
      const top = floor - (1 - Math.abs(j) * .14) * (30 + 68 * random())
      if (theme === 'crystal') {
        polygon(x, '#403a84', a - 8, floor, tip - 6, top + 15, tip, top, tip + 7, top + 12, a + 9, floor)
        polygon(x, '#757ac2', tip - 6, top + 15, tip, top, tip + 7, top + 12, tip + 1, top + 19)
        polygon(x, '#272355', tip + 1, top + 19, tip + 7, top + 12, a + 9, floor, a, floor)
        polygon(x, '#89c6ed', tip - 6, top + 15, tip, top, tip - 4, top + 15)
      } else {
        x.beginPath(); x.moveTo(a, floor)
        x.quadraticCurveTo(a - 15, top + 24, tip, top)
        x.quadraticCurveTo(a + 9, top + 25, a + 7, floor)
        x.fillStyle = j % 2 ? stone : far; x.fill()
        if (j % 3 === 0) {
          halo(x, tip, top, 14, light + '38')
          x.fillStyle = light + 'a8'; x.fillRect(tip, top, 2, 2)
        }
      }
    }
  }
  for (let i = 0; i < w * h / 240; i++) {
    x.fillStyle = random() > .5 ? '#ffefbf12' : '#080b181c'
    x.fillRect(random() * w, random() * h, random() * 2, 1)
  }
}

// Collapse adjacent exposed faces into uninterrupted ledges. Outside the
// room is solid, so no line is drawn around the outside of the viewport.
export function rimRuns(mask: Uint8Array, cols: number, rows: number,
  run: (axis: 'x' | 'y', start: number, end: number, edge: number, inward: number) => void): void {
  for (const axis of ['x', 'y'] as const) {
    const horizontal = axis === 'x'
    const along = horizontal ? cols : rows, across = horizontal ? rows : cols
    const at = (a: number, b: number) => mask[horizontal ? b * cols + a : a * cols + b]
    for (let b = 1; b < across; b++) {
      let start = 0, dir = 0
      for (let a = 0; a <= along; a++) {
        const next = a === along ? 0 : at(a, b) - at(a, b - 1)
        if (next === dir) continue
        if (dir) run(axis, start, a, b, dir)
        start = a
        dir = next
      }
    }
  }
}

export function paintBedrock(x: Brush, mask: Uint8Array, cols: number, rows: number, pal: RoomPalette, theme: string): void {
  const w = cols * TILE, h = rows * TILE
  const random = sol_noise(5137 + cols * 103 + rows)
  x.save()
  x.beginPath()
  for (let r = 0; r < rows; r++) {
    let start = 0
    for (let c = 0; c <= cols; c++) {
      if (c < cols && mask[r * cols + c]) continue
      if (c > start) x.rect(start * TILE, r * TILE, (c - start) * TILE, TILE)
      start = c + 1
    }
  }
  x.clip()
  const body = x.createLinearGradient(0, 0, w * .25, h)
  body.addColorStop(0, pal.rockDark); body.addColorStop(.45, pal.rock); body.addColorStop(1, pal.rockDark)
  x.fillStyle = body; x.fillRect(0, 0, w, h)
  // Long mineral bands, fine veins and scattered inclusions share one clip.
  for (let y = -h * .2; y < h * 1.4; y += 8 + random() * 18) {
    let py = y
    x.beginPath(); x.moveTo(-5, y)
    for (let px = 0; px <= w + 80; px += 32 + random() * 44) {
      py += random() * 28 - 16
      x.lineTo(px, py)
    }
    x.strokeStyle = random() < .6 ? '#08061736' : '#ffc99812'
    x.lineWidth = 2 + random() * 10; x.stroke()
    x.strokeStyle = '#fff5d419'; x.lineWidth = .6; x.stroke()
  }
  for (let i = 0; i < w * h / 58; i++) {
    const px = random() * w, py = random() * h, s = 1 + random() * 4
    polygon(x, random() > .53 ? '#09071444' : '#fff4c824', px, py, px + s, py - .4, px - 1, py + s * .4)
  }
  const trim = theme === 'crystal' ? '#b8def8' : theme === 'abyss' ? '#93dfcf' : '#e4b873'
  rimRuns(mask, cols, rows, (axis, start, end, edge, inward) => {
    const top = axis === 'x' && inward === 1
    const length = (end - start) * TILE
    x.save()
    if (axis === 'x') x.transform(1, 0, 0, inward, start * TILE, edge * TILE)
    else x.transform(0, 1, inward, 0, edge * TILE, start * TILE)
    const bevel = x.createLinearGradient(0, 0, 0, 17)
    bevel.addColorStop(0, top ? pal.stoneLite : pal.rockLite)
    bevel.addColorStop(.24, pal.rock)
    bevel.addColorStop(.29, pal.rockDark)
    bevel.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = bevel; x.fillRect(0, 0, length, 17)
    x.fillStyle = top ? trim : pal.stoneLite; x.fillRect(0, 0, length, top ? 2 : 1.2)
    x.fillStyle = '#070a1699'; x.fillRect(0, 5, length, 1)
    if (length > TILE * 1.5) {
      x.fillStyle = trim + '88'; x.fillRect(6, 8, length - 12, 1)
      for (const p of [7, length - 7]) {
        polygon(x, trim, p - 3, 8, p, 5, p + 3, 8, p, 11)
        polygon(x, pal.rockDark, p - 1, 8, p, 7, p + 1, 8, p, 9)
      }
    }
    if (length >= 5 * TILE) {
      const p = length / 2
      polygon(x, trim, p - 15, 8, p, 3, p + 15, 8, p, 15)
      polygon(x, pal.rockDark, p - 12, 8, p, 4, p + 12, 8, p, 13)
      polygon(x, trim, p - 4, 8, p, 5, p + 4, 8, p, 12)
    }
    x.restore()
  })
  x.restore()
  rimRuns(mask, cols, rows, (axis, start, end, edge, inward) => {
    x.save()
    if (axis === 'x') x.transform(1, 0, 0, -inward, start * TILE, edge * TILE)
    else x.transform(0, 1, -inward, 0, edge * TILE, start * TILE)
    const fall = axis === 'x' && inward < 0 ? 18 : 9
    const shade = x.createLinearGradient(0, 0, 0, fall)
    shade.addColorStop(0, '#04020caa'); shade.addColorStop(1, '#04020c00')
    x.fillStyle = shade; x.fillRect(0, 0, (end - start) * TILE, fall)
    x.restore()
  })
}
