// games/solomon/art/renderer.ts
//
// Canvas2D renderer for the Solomon's Key engine — the high-fidelity remaster.
// Same torch-lit castle identity, rebuilt on the roper renderer's architecture:
//
//   • BAKE the static layers once (backdrop, per-pixel-lit wall terrain with its
//     cavern-rim teeth) and blit them every frame — the single biggest saving.
//   • ZERO shadowBlur (a GPU-less-preview killer): every glow is an additive
//     blit of a cached radial glow sprite (`glowSprite`).
//   • ONE shared candlelight pulse per frame (slow sine + flutter + a gutter
//     stutter, plus an event `spike()` that bleeds off) — every light in the
//     dungeon breathes on the same clock, so events make the whole room flare.
//   • Characters are multi-part procedural sprites (contact shadow, gradient-lit
//     body, sheen, rim light, dark contour, blinking tracked eyes) animated by
//     math off `time` + the engine's state machines (telegraph, playerAnim…).
//   • Deterministic hash noise only — no Math.random in the frame path.
//
// The public API is unchanged (drawWorld / drawHud / drawEditor) plus two small
// hooks the overlay drives: spike(amount) and punch(kind, k). Every read of a
// NEW engine field is defensive (`?? fallback`) so partial objects (the
// designer's markers) never throw.

import { Engine } from '../engine/engine.js'
import { FOE_TUNING, TILE } from '../engine/constants.js'
import { BRICK, CRACKED, WALL, type LevelDef } from '../rooms/room-format.js'
import {
  C, HUD_H, WALL_S, WALL_SETS, bakeWallTile, brickVariant, glow, sol_hash, sol_hash2, sol_noise, sol_shade, themePal,
  type RoomPalette,
} from './palette.js'
import { actor_dana } from './hero-sprite.js'
import { actor_enemy, prop_mirror, type FoeView } from './foe-sprites.js'
import { item_draw, item_fairy, prop_door } from './item-sprites.js'
import {
  fx_ember, fx_hold, fx_hush, fx_materialize, fx_resonance, fx_secretAura, fx_strike, fx_wandTarget, fx_ward,
  proj_fireball, proj_shot, proj_sling,
} from './effects.js'
import { hud_bar, hud_duel } from './hud.js'

// ── the renderer ────────────────────────────────────────────

interface Torch { x: number; y: number; dir: number }

export class Renderer {
  #ctx: CanvasRenderingContext2D

  // room bakes + their invalidation key
  #backdrop: HTMLCanvasElement | null = null
  #backdropKey = ''
  #wallLayer: HTMLCanvasElement | null = null
  #wallMask: Uint8Array | null = null
  #wallTheme = ''
  #torches: Torch[] = []

  // lighting orchestration
  #pulse = 1
  #spikeV = 0
  #lastT = 0

  // per-engine animation state (reset when the engine ref changes)
  #forEngine: unknown = null
  #doorAnim = 0
  #punchLand = 0
  #punchHurt = 0
  #scorePop = 0
  #prevScore = -1

  // The Hush's one-shot fx: Engine's own *Flash fields are bare edge-counters
  // (never a duration — every other consumer in this codebase reads them the
  // same way, see overlay.ts's #senseJuice), so the renderer keeps its own
  // decaying envelope per effect, mirroring #punchLand/#punchHurt above.
  #prevStrike = 0; #strikeT = 0
  #prevWard = 0; #wardT = 0
  #prevEmber = 0; #emberT = 0

  // HUD caches
  #hudPanel: HTMLCanvasElement | null = null
  #hudPanelW = 0
  #vignette: HTMLCanvasElement | null = null
  #vignetteKey = ''

  constructor(ctx: CanvasRenderingContext2D) { this.#ctx = ctx }

  /** Event light-flare: everything glowing flares briefly, then bleeds off. */
  spike(amount: number): void { this.#spikeV = Math.min(2.2, this.#spikeV + amount) }

  /** Impact envelopes the overlay drives (landing squash, hurt tint). */
  punch(kind: 'land' | 'hurt', k = 1): void {
    if (kind === 'land') this.#punchLand = Math.min(1.4, Math.max(this.#punchLand, k))
    else this.#punchHurt = 1
  }

  // ── play view ────────────────────────────────────────────

  drawWorld(e: Engine, time: number): void {
    const ctx = this.#ctx
    const dt = this.#syncFrame(e, time)
    this.#ensureBakes(e.grid, e.cols, e.rows, e.level.theme ?? 'sandstone')
    const pulse = this.#pulse

    if (e.doorOpen) this.#doorAnim = Math.min(1, this.#doorAnim + dt * 1.6)

    if (this.#backdrop) ctx.drawImage(this.#backdrop, 0, 0)
    bg_motes(ctx, e.width, e.height, time, pulse)
    if (this.#wallLayer) ctx.drawImage(this.#wallLayer, 0, 0, e.width, e.height)
    room_bricks(ctx, e.grid, e.cols, e.rows, pulse)
    light_pools(ctx, this.#torches, time, pulse, e.level.door, this.#doorAnim)
    torch_fixtures(ctx, this.#torches, time)

    for (const m of e.mirrors) prop_mirror(ctx, m.col, m.row, time, pulse, m.telegraph ?? 0)
    prop_door(ctx, e.level.door.col, e.level.door.row, this.#doorAnim, time, pulse)

    this.#actors(e, time, pulse)
  }

  /** Transparent actor pass for the native Hypercomb square surface. Terrain,
   *  passages and sigils are rendered from their actual child tile layers. */
  drawActors(e: Engine, time: number): void {
    this.#syncFrame(e, time)
    const ctx = this.#ctx
    for (const m of e.mirrors) prop_mirror(ctx, m.col, m.row, time, this.#pulse, m.telegraph ?? 0)
    this.#actors(e, time, this.#pulse)
  }

  #actors(e: Engine, time: number, pulse: number): void {
    const ctx = this.#ctx
    for (const it of e.items) {
      if (it.kind === 'stele' || it.kind === 'chest') {
        // Permanent landmarks (§5.3/M9) — engine.interact() sets `taken` the
        // first time they're read/taken, but that never hides them the way a
        // normal one-time pickup vanishes; a second E just re-shows the words.
        if (it.hidden) continue
      } else if (it.kind === 'barrier') {
        // Drawn only while sealed — opened, its cell is plain floor and needs
        // no prop, exactly like an already-latched chamber shutter.
        if (it.hidden || !e.solidAt(it.col, it.row)) continue
      } else {
        if (it.taken) continue
        if (it.hidden) { if (it.secret) fx_secretAura(ctx, it.col, it.row, time); continue }
        if (it.secret && it.reveal > 0) fx_materialize(ctx, it.col, it.row, it.reveal)
      }
      item_draw(ctx, it.kind, it.col, it.row, time, pulse, it.reveal, false)
    }
    for (const f of e.fairies) if (!f.taken) item_fairy(ctx, f.x, f.y, time, pulse)

    for (const en of e.enemies) actor_enemy(ctx, en as FoeView, time, pulse, e.player.x + e.player.w / 2, e.player.y + e.player.h / 2)
    actor_dana(ctx, e, time, this.#punchLand, this.#punchHurt)

    for (const f of e.fireballs) proj_fireball(ctx, f, time, pulse)
    for (const s of e.shots) proj_shot(ctx, s, time, pulse)
    if (e.sling) proj_sling(ctx, e.sling, time, pulse)
    fx_wandTarget(ctx, e, pulse)
    fx_resonance(ctx, e)

    // ── the Hush: strike/ward/ember one-shots, the Hold freeze, the duel ring ──
    if (e.strikeFlash !== this.#prevStrike) { this.#prevStrike = e.strikeFlash; this.#strikeT = 1 }
    if (e.wardFlash !== this.#prevWard) { this.#prevWard = e.wardFlash; this.#wardT = 1 }
    if (e.emberFlash !== this.#prevEmber) { this.#prevEmber = e.emberFlash; this.#emberT = 1 }
    if (this.#strikeT > 0) fx_strike(ctx, e, this.#strikeT)
    if (this.#wardT > 0) fx_ward(ctx, e, this.#wardT)
    if (this.#emberT > 0) fx_ember(ctx, this.#emberT, e.emberCell)
    if (e.stillT > 0) fx_hold(ctx, e, time)
    if (e.battle) fx_hush(ctx, e, time)
  }

  drawHud(e: Engine, time: number, viewW: number, viewH: number): void {
    const ctx = this.#ctx
    // warm vignette framing the viewport (cached, screen-space)
    const vKey = `${viewW}x${viewH}`
    if (this.#vignetteKey !== vKey) {
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, viewW); cv.height = Math.max(1, viewH)
      const x = cv.getContext('2d')!
      const vg = x.createRadialGradient(viewW / 2, viewH * 0.5, viewH * 0.36, viewW / 2, viewH * 0.5, viewH * 0.82)
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(8,4,0,0.5)')
      x.fillStyle = vg; x.fillRect(0, 0, viewW, viewH)
      this.#vignette = cv
      this.#vignetteKey = vKey
    }
    if (this.#vignette) ctx.drawImage(this.#vignette, 0, 0)

    // score pop envelope
    if (this.#prevScore >= 0 && e.score > this.#prevScore) this.#scorePop = 1
    this.#prevScore = e.score
    this.#scorePop = Math.max(0, this.#scorePop - 0.06)

    hud_bar(ctx, e, time, viewW, this.#panel(viewW), this.#scorePop, this.#pulse)
    if (e.battle) hud_duel(ctx, e, time, viewW)

    if (e.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255,40,40,${0.35 * (e.hurtFlash / 0.5)})`
      ctx.fillRect(0, 0, viewW, viewH)
    }
  }

  // ── designer view ────────────────────────────────────────

  drawEditor(level: LevelDef, hover: { col: number; row: number } | null, time: number): void {
    const ctx = this.#ctx
    const w = level.cols * TILE, h = level.rows * TILE
    this.#syncFrame(level, time)
    this.#ensureBakes(level.tiles, level.cols, level.rows, level.theme ?? 'sandstone')
    const pulse = this.#pulse

    if (this.#backdrop) ctx.drawImage(this.#backdrop, 0, 0)
    bg_motes(ctx, w, h, time, pulse)
    if (this.#wallLayer) ctx.drawImage(this.#wallLayer, 0, 0, w, h)
    room_bricks(ctx, level.tiles, level.cols, level.rows, pulse)
    light_pools(ctx, this.#torches, time, pulse, level.door, 0)
    torch_fixtures(ctx, this.#torches, time)

    for (const m of level.mirrors) prop_mirror(ctx, m.col, m.row, time, pulse, 0)
    prop_door(ctx, level.door.col, level.door.row, 0, time, pulse)
    for (const it of level.items) item_draw(ctx, it.kind, it.col, it.row, time, pulse, 0, !!it.hidden)
    for (const en of level.enemies) {
      const kind = en.kind ?? 'goblin'
      const ew = FOE_TUNING[kind].w, eh = FOE_TUNING[kind].h
      actor_enemy(ctx, {
        kind, x: en.col * TILE + (TILE - ew) / 2, y: en.row * TILE + (TILE - eh), w: ew, h: eh,
        alive: true, squash: 0, dir: en.dir ?? 1, anim: time * 60,
      }, time, pulse, en.col * TILE - TILE * 2, en.row * TILE)
    }
    // spawn marker
    ctx.strokeStyle = 'rgba(120,220,160,0.9)'; ctx.lineWidth = 2
    ctx.strokeRect(level.player.col * TILE + 3, level.player.row * TILE + 3, TILE - 6, TILE - 6)
    ctx.fillStyle = 'rgba(120,220,160,0.9)'
    ctx.font = `${Math.floor(TILE * 0.5)}px sans-serif`
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('P', level.player.col * TILE + TILE / 2, level.player.row * TILE + TILE / 2 + 1)

    // grid + hover
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 1
    for (let c = 0; c <= level.cols; c++) { ctx.beginPath(); ctx.moveTo(c * TILE + .5, 0); ctx.lineTo(c * TILE + .5, h); ctx.stroke() }
    for (let r = 0; r <= level.rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * TILE + .5); ctx.lineTo(w, r * TILE + .5); ctx.stroke() }
    if (hover && hover.col >= 0 && hover.row >= 0 && hover.col < level.cols && hover.row < level.rows) {
      ctx.strokeStyle = 'rgba(120,220,255,0.9)'
      ctx.lineWidth = 2
      ctx.strokeRect(hover.col * TILE + 1, hover.row * TILE + 1, TILE - 2, TILE - 2)
    }
  }

  // ── orchestration ────────────────────────────────────────

  /** Advance the frame clock, decay envelopes, compute the shared pulse.
   *  Resets per-engine anim state when the engine/level ref changes. */
  #syncFrame(owner: unknown, time: number): number {
    const dt = Math.max(0, Math.min(0.1, time - this.#lastT))
    this.#lastT = time
    if (this.#forEngine !== owner) {
      this.#forEngine = owner
      this.#doorAnim = 0
      this.#punchLand = this.#punchHurt = 0
      this.#scorePop = 0
      this.#prevScore = -1
      this.#prevStrike = this.#prevWard = this.#prevEmber = 0
      this.#strikeT = this.#wardT = this.#emberT = 0
    }
    this.#spikeV = Math.max(0, this.#spikeV - this.#spikeV * 3.2 * dt - 0.02 * dt)
    this.#punchLand = Math.max(0, this.#punchLand - dt * 4.5)
    this.#punchHurt = Math.max(0, this.#punchHurt - dt * 6)
    this.#strikeT = Math.max(0, this.#strikeT - dt * 3.5)
    this.#wardT = Math.max(0, this.#wardT - dt * 2.5)
    this.#emberT = Math.max(0, this.#emberT - dt * 2.2)
    const slow = Math.sin(time * 2.1) * 0.31
    const flutter = Math.sin(time * 11.3) * 0.13
    const stutter = (sol_hash(Math.floor(time * 8)) - 0.5) * 0.12
    this.#pulse = Math.max(0.45, Math.min(1, 0.72 + slow + flutter + stutter)) + this.#spikeV * 0.5
    return dt
  }

  /** Rebuild the backdrop + lit wall layer when the WALL mask OR the theme
   *  changes (level load, designer wall paints). Conjure/dispel never touches
   *  WALL cells, so gameplay frames only pay a tiny byte-compare. */
  #ensureBakes(grid: ArrayLike<number>, cols: number, rows: number, theme: string): void {
    const n = cols * rows
    const pal = themePal(theme)
    let dirty = !this.#wallMask || this.#wallMask.length !== n || this.#wallTheme !== theme
    if (!dirty) {
      const m = this.#wallMask!
      for (let i = 0; i < n; i++) {
        if ((grid[i] === WALL ? 1 : 0) !== m[i]) { dirty = true; break }
      }
    }
    const bKey = `${cols}x${rows}:${theme}`
    if (this.#backdropKey !== bKey) {
      this.#backdrop = bakeBackdrop(cols * TILE, rows * TILE, pal)
      this.#backdropKey = bKey
    }
    if (!dirty) return
    const mask = new Uint8Array(n)
    for (let i = 0; i < n; i++) mask[i] = grid[i] === WALL ? 1 : 0
    this.#wallMask = mask
    this.#wallTheme = theme
    this.#wallLayer = bakeWallLayer(mask, cols, rows, pal, theme)
    this.#torches = findTorches(mask, cols, rows)
  }

  #panel(viewW: number): HTMLCanvasElement {
    if (this.#hudPanel && this.#hudPanelW === viewW) return this.#hudPanel
    const cv = document.createElement('canvas')
    cv.width = Math.max(1, viewW); cv.height = HUD_H
    const x = cv.getContext('2d')!
    const g = x.createLinearGradient(0, 0, 0, HUD_H)
    g.addColorStop(0, 'rgba(12,8,4,0.88)'); g.addColorStop(1, 'rgba(24,14,6,0.82)')
    x.fillStyle = g; x.fillRect(0, 0, viewW, HUD_H)
    x.fillStyle = 'rgba(255,178,74,0.35)'; x.fillRect(0, HUD_H - 1, viewW, 1)
    // faint torch bleed in the corners
    for (const cx of [0, viewW]) {
      const rg = x.createRadialGradient(cx, 0, 0, cx, 0, HUD_H * 2.2)
      rg.addColorStop(0, 'rgba(255,170,80,0.10)'); rg.addColorStop(1, 'rgba(255,170,80,0)')
      x.fillStyle = rg; x.fillRect(0, 0, viewW, HUD_H)
    }
    this.#hudPanel = cv
    this.#hudPanelW = viewW
    return cv
  }
}

// ── room bakes ──────────────────────────────────────────────

/** The static backdrop: themed depth gradient, two value-noise vault-arch
 *  ridge silhouettes, a floor-glow band, and a wash of static dust. */
function bakeBackdrop(w: number, h: number, pal: RoomPalette): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, w); cv.height = Math.max(1, h)
  const x = cv.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, pal.bgTop); g.addColorStop(0.65, pal.bgMid); g.addColorStop(1, pal.bgBot)
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  // distant vault arches — two dark ridge silhouettes
  for (const [base, amp, tone, seed] of [[0.52, 0.16, pal.archNear, 3], [0.7, 0.12, pal.archFar, 9]] as const) {
    x.fillStyle = tone
    x.beginPath()
    x.moveTo(0, h)
    for (let px = 0; px <= w; px += 8) {
      const k = px / 90
      const y = h * base - (Math.sin(k + seed) * 0.5 + Math.sin(k * 2.7 + seed * 2) * 0.3 + sol_hash(px + seed * 999) * 0.2) * h * amp
      x.lineTo(px, y)
    }
    x.lineTo(w, h)
    x.closePath()
    x.fill()
  }
  // glow rising from the depths
  const fg = x.createLinearGradient(0, h * 0.72, 0, h)
  fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, pal.floorGlow)
  x.fillStyle = fg; x.fillRect(0, h * 0.72, w, h * 0.28)
  // static dust wash, tinted by the theme's light
  const rnd = sol_noise(0x5eed)
  const dust = sol_shade(pal.stoneLite, 0.3)
  for (let i = 0; i < Math.max(30, (w * h) / 16000); i++) {
    x.globalAlpha = 0.03 + rnd() * 0.05
    x.fillStyle = dust
    x.fillRect((rnd() * w) | 0, (rnd() * h) | 0, 1.5, 1.5)
  }
  x.globalAlpha = 1
  return cv
}

/** The lit WALL terrain, baked at WALL_S×: ashlar tile variants, then a light
 *  pass (top rim highlights, dark undersides, soft drop shadows into the open
 *  cells) and the organic cavern-rim teeth. */
function bakeWallLayer(mask: Uint8Array, cols: number, rows: number, pal: RoomPalette, theme: string): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, cols * TILE * WALL_S)
  cv.height = Math.max(1, rows * TILE * WALL_S)
  const x = cv.getContext('2d')!
  x.scale(WALL_S, WALL_S)
  let variants = WALL_SETS.get(theme)
  if (!variants) {
    variants = [bakeWallTile(0, pal), bakeWallTile(1, pal), bakeWallTile(2, pal)]
    WALL_SETS.set(theme, variants)
  }
  const at = (c: number, r: number) => (c < 0 || c >= cols || r < 0 || r >= rows) ? 1 : mask[r * cols + c]

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!at(c, r)) continue
      const v = variants[(sol_hash2(c, r) * 3) | 0] ?? variants[0]
      x.drawImage(v, c * TILE, r * TILE, TILE, TILE)
    }
  }

  // light pass — top-lit bias in the theme's light
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!at(c, r)) continue
      const px = c * TILE, py = r * TILE
      if (!at(c, r - 1)) {   // open above → rim highlight
        const g = x.createLinearGradient(0, py, 0, py + 5)
        g.addColorStop(0, pal.rim); g.addColorStop(1, 'rgba(0,0,0,0)')
        x.fillStyle = g; x.fillRect(px, py, TILE, 5)
      }
      if (!at(c, r + 1)) {   // open below → dark underside + soft shadow into the room
        x.fillStyle = 'rgba(0,0,0,0.32)'; x.fillRect(px, py + TILE - 3, TILE, 3)
        const g = x.createLinearGradient(0, py + TILE, 0, py + TILE + 9)
        g.addColorStop(0, 'rgba(0,0,0,0.30)'); g.addColorStop(1, 'rgba(0,0,0,0)')
        x.fillStyle = g; x.fillRect(px, py + TILE, TILE, 9)
      }
      if (!at(c - 1, r)) { x.globalAlpha = 0.25; x.fillStyle = pal.rim; x.fillRect(px, py, 2, TILE); x.globalAlpha = 1 }
      if (!at(c + 1, r)) { x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(px + TILE - 2, py, 2, TILE) }
    }
  }

  // organic rock teeth on every rock↔open edge (baked — was per-frame before)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!at(c, r)) continue
      const px = c * TILE, py = r * TILE
      const rnd = sol_noise(((c + 1) * 73856093) ^ ((r + 1) * 19349663))
      if (!at(c, r + 1)) teeth(x, px, py + TILE, TILE, true, 1, rnd, pal)
      if (!at(c, r - 1)) teeth(x, px, py, TILE, true, -1, rnd, pal)
      if (!at(c - 1, r)) teeth(x, py, px, TILE, false, -1, rnd, pal)
      if (!at(c + 1, r)) teeth(x, py, px + TILE, TILE, false, 1, rnd, pal)
    }
  }
  return cv
}

function teeth(x: CanvasRenderingContext2D, a: number, edge: number, span: number, horiz: boolean, dir: number, rnd: () => number, pal: RoomPalette): void {
  for (let i = 0; i < 2; i++) {
    const p = a + (i + 0.2 + rnd() * 0.5) * (span / 2)
    const len = TILE * (horiz ? 0.16 + rnd() * 0.22 : 0.1 + rnd() * 0.14)
    const half = 2 + rnd() * 2.4
    x.fillStyle = pal.rockDark
    x.beginPath()
    if (horiz) { x.moveTo(p - half, edge); x.lineTo(p + half, edge); x.lineTo(p, edge + dir * len) }
    else { x.moveTo(edge, p - half); x.lineTo(edge, p + half); x.lineTo(edge + dir * len, p) }
    x.closePath(); x.fill()
    x.fillStyle = pal.toothLite
    x.beginPath()
    if (horiz) { x.moveTo(p - half, edge); x.lineTo(p - half + 1.5, edge); x.lineTo(p, edge + dir * len * 0.6) }
    else { x.moveTo(edge, p - half); x.lineTo(edge, p - half + 1.5); x.lineTo(edge + dir * len * 0.6, p) }
    x.closePath(); x.fill()
  }
}

/** Sparse deterministic torch mounts on WALL faces beside open cells — keyed to
 *  the WALL mask only, so conjured bricks never move a torch. */
function findTorches(mask: Uint8Array, cols: number, rows: number): Torch[] {
  const at = (c: number, r: number) => (c < 0 || c >= cols || r < 0 || r >= rows) ? 1 : mask[r * cols + c]
  const out: Torch[] = []
  for (let r = 2; r < rows - 2; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (!at(c, r)) continue
      const openR = !at(c + 1, r), openL = !at(c - 1, r)
      if (!openR && !openL) continue
      if ((c * 7 + r * 5) % 6 !== 0) continue
      const dir = openR ? 1 : -1
      out.push({ x: dir > 0 ? (c + 1) * TILE + TILE * 0.16 : c * TILE - TILE * 0.16, y: r * TILE + TILE * 0.42, dir })
    }
  }
  return out
}

// ── frame layers ────────────────────────────────────────────

/** Drifting ember motes — deterministic per-index paths, alpha rides the pulse. */
function bg_motes(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, pulse: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 26; i++) {
    const speed = 3 + (i % 4)
    const px = ((i * 97.13) % w + Math.sin(time * 0.3 + i * 1.7) * 7 + w) % w
    const py = (((i * 57.3) - time * speed) % h + h) % h
    ctx.globalAlpha = (0.05 + sol_hash(i) * 0.1) * pulse
    ctx.fillStyle = '#ffc478'
    ctx.fillRect(px | 0, py | 0, 2, 2)
  }
  ctx.restore()
}

/** Live BRICK/CRACKED cells from the baked variants + an additive top sheen. */
function room_bricks(ctx: CanvasRenderingContext2D, grid: ArrayLike<number>, cols: number, rows: number, pulse: number): void {
  ctx.save()
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = grid[r * cols + c]
      if (t !== BRICK && t !== CRACKED) continue
      ctx.drawImage(brickVariant(c, r, t === CRACKED), c * TILE, r * TILE, TILE, TILE)
    }
  }
  // one additive pass: a faint warm sheen along brick tops so they sit in the torchlight
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = 0.07 * pulse
  ctx.fillStyle = C.TORCH
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = grid[r * cols + c]
      if (t !== BRICK && t !== CRACKED) continue
      ctx.fillRect(c * TILE + 2, r * TILE + 1, TILE - 4, 3)
    }
  }
  ctx.restore()
}

/** ONE additive batch of warm light pools: every torch + the open door spill. */
function light_pools(
  ctx: CanvasRenderingContext2D, torches: Torch[], time: number, pulse: number,
  door: { col: number; row: number }, doorAnim: number,
): void {
  for (const t of torches) {
    const flick = 0.82 + Math.sin(time * 9 + t.x * 0.7) * 0.12 + Math.sin(time * 23 + t.y) * 0.05
    glow(ctx, C.TORCH, t.x, t.y, TILE * 4.2 * flick, 0.4 * flick * pulse)
  }
  if (doorAnim > 0) {
    glow(ctx, C.DOOR_GOLD, door.col * TILE + TILE / 2, door.row * TILE + TILE / 2, TILE * 3 * doorAnim, 0.5 * doorAnim * pulse)
  }
}

/** The sconces + layered teardrop flames + two rising embers per torch. */
function torch_fixtures(ctx: CanvasRenderingContext2D, torches: Torch[], time: number): void {
  for (const t of torches) {
    ctx.fillStyle = '#3a2a18'
    ctx.fillRect(Math.round(t.dir > 0 ? t.x - TILE * 0.18 : t.x + TILE * 0.18 - 3), Math.round(t.y + 2), 3, 6)
    const flick = Math.sin(time * 12 + t.x) * 1.4 + Math.sin(time * 7 + t.y) * 0.8
    const fx = t.x, fy = t.y - 2
    ctx.fillStyle = C.TORCH
    ctx.beginPath(); ctx.ellipse(fx, fy, 3.2, 6 + flick, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#ffe1a6'
    ctx.beginPath(); ctx.ellipse(fx, fy + 1, 1.6, 3.4 + flick * 0.6, 0, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#fff7e0'
    ctx.beginPath(); ctx.arc(fx, fy + 2, 1.1, 0, Math.PI * 2); ctx.fill()
    // rising embers on deterministic loops
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 2; i++) {
      const ph = ((time * (0.5 + i * 0.23) + sol_hash((t.x + i * 31) | 0)) % 1)
      ctx.globalAlpha = (1 - ph) * 0.5
      ctx.fillStyle = C.EMBER
      ctx.fillRect(fx + Math.sin((ph * 5 + i) * 3) * 3, fy - 4 - ph * 16, 1.6, 1.6)
    }
    ctx.restore()
  }
}

/** What a room's picture is filled with until the thumbnail is written. */
const ROOM_THUMB_STUB = '#3d3550'

/** A room as a small picture, filling a `size` square: painted live, never
 *  stored. A plain square until the thumbnail is written. */
export function drawRoomThumb(ctx: CanvasRenderingContext2D, _level: LevelDef, size: number): void {
  ctx.fillStyle = ROOM_THUMB_STUB
  ctx.fillRect(0, 0, size, size)
}
