// games/solomon/shell/designer-overlay.ts
//
// The full-screen room designer. Owns the DOM (backdrop, toolbar, canvas,
// banners), the requestAnimationFrame loop, pointer input for painting and
// keyboard input for a play test of the room on the canvas. It's a
// self-contained mini-app: it never touches the hex grid or Pixi — it mounts
// above everything as a fixed overlay and tears itself fully down on close.
// The SolomonDrone owns its lifecycle (open/close).

import { EffectBus } from '@hypercomb/core'
import { Engine } from '../engine/engine.js'
import { CANDLE_LOW, TILE, SIM_DT } from '../engine/constants.js'
import { FixedStep } from './fixed-step.js'
import { COMBAT_SKILLS, cloneLevel, type CombatSkillId, type LevelDef } from '../rooms/room-format.js'
import { SKILL_NAMES } from '../places/skill-names.js'
import { Renderer } from '../art/renderer.js'
import { mountPatchGallery } from './patch-gallery.js'
import { patchExchange, type PatchExchange, type Publisher } from '../hive/patch-pool.js'
import { MAX_SIDE } from '../rooms/stamp-format.js'
import { capture, placeStamp, readStamp, type Stamp } from './stamps.js'
import { RELICS, type Cell } from '../rooms/room-format.js'
import { fernLoft } from '../rooms/fern-loft.js'
import { Designer, TOOLS, groupOf, type Depth, type Tool } from './designer.js'
import { loadCreations, forgetCreations } from '../hive/creations-store.js'
import { uniqueCreationName, type Creation } from '../rooms/creations.js'
import { Shaker, ParticleField, easeOutBack, ARCADE } from '../../juice.js'
import { GameAudio } from '../../audio.js'
import { playSound, setVolumes } from '../sound/sound-board.js'
import { installGameGuards } from '../../game-guards.js'
import { SOLOMONS_KINGDOM_CATALOG_KEY } from '../identity.js'
import { OptionsPanel } from '../../kit/options-panel.js'
import { defineGameLook } from '../../look/game-look.js'
import { optionsDoc } from '../hive/options-doc.js'
import { solomonsKingdomOptionSpecs, SOLOMONS_KINGDOM_LOOK_HEADING, SOLOMONS_KINGDOM_OPTIONS_NOTE, SOLOMONS_KINGDOM_OPTIONS_TITLE } from './options.js'

const STYLE_ID = 'sol-overlay-styles'
const Z = 2147483000
/** Why the hive's keymap is held while the designer is up. */
const DESIGNER_GUARD_REASON = 'solomon-designer'
/** The designer's own entry with the hive's back gesture. */
const DESIGNER_BACK_OWNER = 'solomon-designer'

const GAME_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Spacebar', 'Enter',
  'a', 'A', 'd', 'D', 'w', 'W', 's', 'S',
  'j', 'J', 'k', 'K', 'z', 'Z', 'x', 'X', 'm', 'M', 'r', 'R',
  // The Hush (§5.3/§1.6): C strikes, V casts, N/B cycle the held weapon/
  // spell, E reads/takes a stele/chest — straight to the status line here,
  // no modal (this harness has no items table or gain screen to reuse).
  'c', 'C', 'v', 'V', 'n', 'N', 'b', 'B', 'e', 'E',
])

/** 'design' paints the canvas; 'play' is a play test of the room on it. */
type Mode = 'play' | 'design'

// Play-test viewport (tiles). Rooms can be ANY size: bigger than this scroll
// (a camera follows Wren); smaller ones fit + centre. Standard 20×13 rooms are
// unchanged (the cap only kicks in above it).
const VIEW_COLS = 22
const VIEW_ROWS = 14
// Camera feel. HORIZONTAL is a smooth follow — X_FOLLOW is the ease rate (higher =
// tighter tracking). VERTICAL still flip-scrolls room-to-room (ROOM_SLIDE seconds per
// screen) from Wren's grounded position, so a jump never bobs the view.
const ROOM_SLIDE = 0.32
const X_FOLLOW = 9

// Room-clear flow: on clearing the room under test we tally its score (+ any
// perfect bonus) counting up, then the test plays again from the start.
const TALLY_MS = 1.7          // how long the score add-up reads
const PERFECT_BONUS = 1000    // awarded when the room is cleared without dying

/** A room-clear interlude: count the score up, then replay the test. */
interface Transition {
  t: number
  levelScore: number      // points earned in the just-cleared room
  timeBonus: number       // remaining life-meter converted to score (the candle bonus)
  bonus: number           // perfect-clear bonus (0 if a life was lost)
  baseScore: number       // running total at the start of the test
  prev: Engine            // the cleared engine, drawn under the tally
}

export class SolomonOverlay {
  #root: HTMLDivElement | null = null
  #canvas: HTMLCanvasElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #renderer: Renderer | null = null
  #stage: HTMLDivElement | null = null
  #resize: ResizeObserver | null = null
  #banner: HTMLDivElement | null = null
  #status: HTMLSpanElement | null = null
  #levelLabel: HTMLSpanElement | null = null
  #playBar: HTMLDivElement | null = null
  #designBar: HTMLDivElement | null = null
  #nameInput: HTMLInputElement | null = null
  #creationsPanel: HTMLDivElement | null = null
  #toolButtons = new Map<Tool, HTMLButtonElement>()

  // Saved creations put away (hidden) or destroyed (gone), as the one
  // concealment owner reports them — this surface never keeps its own set.
  #hiddenIds = new Set<string>()
  #goneIds = new Set<string>()
  #foldOpen = { hidden: false }
  #offHidden: (() => void) | null = null

  #mode: Mode = 'design'
  #engine: Engine | null = null
  #designer: Designer

  #raf = 0
  #lastTs = 0
  #time = 0
  /** The sim's one clock: whole steps of SIM_DT, at most MAX_STEPS_PER_FRAME a frame. */
  readonly #clock = new FixedStep()
  #overShown = false

  // Room camera: the sliding origin (#cam), the room indices Wren occupies
  // (#room, for hysteresis), and a flag to snap to the starting room on entry.
  #cam = { x: 0, y: 0 }
  #room = { x: 0, y: 0 }
  #anchor = { x: 0, y: 0 }   // Wren's last grounded centre — jumps don't move the room
  #camInit = false

  // Smooth high-res render (matching the Bubble/Arkanoid pipeline): the world is
  // drawn in logical viewport units (#logicalW/H, world px) through a single
  // device-space scale (#scaleBack = cssScale × dpr) with smoothing ON, so curves
  // and gradients render crisp instead of chunky-pixelated.
  #logicalW = 1
  #logicalH = 1
  #scaleBack = 1

  // juice: trauma screen-shake + a short additive particle field + a level-intro
  // title card — the shared "modern vector arcade" kit, mirroring the Bubble
  // overlay. Solomon is pixel-crisp (no scale transform, smoothing OFF), so the
  // shaker runs SMALL and its offset is ROUNDED into the frame each draw. Shake
  // is driven purely by score/lives/conjure deltas read after engine.update().
  #shaker = new Shaker(7, 1.8)
  #field = new ParticleField()
  #audio = new GameAudio()
  #muteBtn: HTMLButtonElement | null = null
  #prevScore = 0
  #prevLives = 3
  #prevConjure = 0
  #prevSmash = 0
  #prevPickup = 0
  // new engine event counters (diffed after update — same doctrine as above)
  #prevKill = 0
  #prevShot = 0
  #prevSpawn = 0
  #prevSecret = 0
  #prevReveal = 0
  #prevResonance = 0
  #prevJump = 0
  #prevLand = 0
  #prevFire = 0
  #prevDoor = false
  #prevFairies = 0
  #prevFairyCount = 0
  #prevLifeLow = false
  #tallyTick = -1
  #intro: { t: number; title: string; sub: string } | null = null

  // Play-test state (see the Transition note above): where the test began, so a
  // clear can show its own gain + award a perfect bonus.
  #transition: Transition | null = null
  #levelStartScore = 0
  #levelStartLives = 3

  // The guards, the back gesture entry, a question asked in the overlay,
  // the options panel and the look view over it.
  #guardsOff: (() => void) | null = null
  #backOff: (() => void) | null = null
  #dialog: HTMLElement | null = null
  #options: OptionsPanel | null = null
  #look: HTMLElement | null = null

  // designer pointer paint state
  #painting = false
  #stamp: Stamp | null = null
  #selecting = false
  #sharing: Publisher | null = null
  #area: { start: Cell; end: Cell; id: string; owner: Publisher } | null = null
  #stopGallery: (() => void) | null = null
  #community: HTMLButtonElement | null = null
  #exchangeChanged = () => {
    if (this.#root && this.exchange.status) this.#flash(this.exchange.status)
  }
  #corner: Cell | null = null
  #hint: HTMLElement | null = null
  #theme: HTMLSelectElement | null = null
  #depth: HTMLSelectElement | null = null
  #group: HTMLSelectElement | null = null
  #lastCell = { col: -1, row: -1 }
  #hover: { col: number; row: number } | null = null
  #onClose: () => void
  /** The options read back from the hive: the levels follow them. */
  readonly #optionsRead = (): void => setVolumes(this.#audio, optionsDoc().value)

  constructor(onClose: () => void, private readonly exchange: PatchExchange = patchExchange(),
    private readonly trial?: { level: LevelDef; won(): void }) {
    this.#designer = trial ? new Designer(trial.level) : Designer.restore()
    this.#onClose = onClose
  }

  get engine(): Engine | null { return this.#engine }
  isMounted(): boolean { return !!this.#root }

  /** Show the designer's canvas (used by `/solomon design` and `/solomons-kingdom design`). */
  showDesigner(): void { this.#showCanvas() }

  // ── lifecycle ────────────────────────────────────────────

  mount(): void {
    if (this.#root) return
    const options = optionsDoc()
    setVolumes(this.#audio, options.value)
    options.addEventListener('change', this.#optionsRead)
    this.#injectStyles()
    this.#build()
    this.exchange.addEventListener('change', this.#exchangeChanged)
    this.exchange.schedule()
    if (this.trial) this.#designerTest()
    else this.#showCanvas()
    const root = this.#root!
    this.#guardsOff = installGameGuards({
      reason: DESIGNER_GUARD_REASON,
      root,
      panelHolds: event => this.#panelHolds(event),
      yieldTo: () => false,
      onKey: (event, down) => (down ? this.#onKeyDown(event) : this.#onKeyUp(event)),
      onBlur: () => this.#releaseKeys(),
    })
    this.#backOff = this.#answerRightClick(root)
    window.addEventListener('resize', this.#fit)
    // Designer paint tracks via WINDOW-level pointer events (not canvas-level)
    // so dragging a stroke past the canvas edge keeps painting to the last
    // in-bounds cell instead of freezing until the cursor returns. pointerdown
    // stays on the canvas — a stroke can only START on the grid.
    window.addEventListener('pointermove', this.#onPointerMove)
    window.addEventListener('pointerup', this.#onPointerUp)
    window.addEventListener('pointercancel', this.#onPointerUp)
    this.#offHidden = EffectBus.on<{ items?: { sig?: string }[]; gone?: string[] }>('hidden:render', payload => {
      this.#hiddenIds = new Set((payload?.items ?? []).map(i => String(i?.sig ?? '').toLowerCase()))
      this.#goneIds = new Set((payload?.gone ?? []).map(sig => String(sig ?? '').toLowerCase()))
      // Destroyed in the delete area → forget the saved level on this device.
      if (this.#goneIds.size) forgetCreations(this.#goneIds)
      if (this.#designer.editingId && this.#goneIds.has(this.#designer.editingId)) {
        this.#designer.editingId = null   // the canvas stays; it is simply not filed any more
        this.#designer.persist()
      }
      this.#renderCreations()
    })
    this.#lastTs = 0
    this.#raf = requestAnimationFrame(this.#loop)
  }

  unmount(): void {
    if (this.#raf) cancelAnimationFrame(this.#raf)
    this.#raf = 0
    this.exchange.removeEventListener('change', this.#exchangeChanged)
    this.#endSharing()
    this.#guardsOff?.()
    this.#guardsOff = null
    optionsDoc().removeEventListener('change', this.#optionsRead)
    this.#backOff?.()
    this.#backOff = null
    this.#closeDialog()
    this.#closeOptions()
    this.#options = null
    this.#resize?.disconnect()
    window.removeEventListener('resize', this.#fit)
    window.removeEventListener('pointermove', this.#onPointerMove)
    window.removeEventListener('pointerup', this.#onPointerUp)
    window.removeEventListener('pointercancel', this.#onPointerUp)
    this.#offHidden?.()
    this.#offHidden = null
    if (!this.trial) this.#designer.persist()
    this.#audio.stopAmbience()
    this.#audio.dispose()
    this.#root?.remove()
    this.#root = null
    this.#canvas = null
    this.#ctx = null
    this.#renderer = null
    this.#engine = null
  }

  // ── DOM construction ─────────────────────────────────────

  #build(): void {
    const root = el('div', { class: 'sol-overlay' }) as HTMLDivElement
    root.style.zIndex = String(Z)

    // ── top bar ──
    const bar = el('div', { class: 'sol-bar' })
    bar.appendChild(el('span', { class: 'sol-logo', text: "⬡ Solomon's Kingdom" }))

    // play-test controls
    const playBar = el('div', { class: 'sol-ctl sol-hidden' }) as HTMLDivElement
    const label = el('span', { class: 'sol-level-label' }) as HTMLSpanElement
    const restart = el('button', { class: 'sol-btn', text: '↻ Restart' }) as HTMLButtonElement
    const edit = el('button', { class: 'sol-btn', text: this.trial ? 'Return' : '✎ Edit', title: this.trial ? 'Return to island' : 'Back to the canvas (M or Esc)' }) as HTMLButtonElement
    restart.onclick = () => this.#designerTest()
    edit.onclick = () => this.#showCanvas()
    playBar.append(label, restart, edit)
    bar.appendChild(playBar)
    this.#playBar = playBar
    this.#levelLabel = label

    // design controls
    const designBar = el('div', { class: 'sol-ctl' }) as HTMLDivElement
    designBar.classList.add('sol-workshop')
    const group = this.#group = document.createElement('select')
    group.setAttribute('aria-label', 'Brush group')
    for (const name of new Set(TOOLS.map(t => groupOf(t.tool)))) group.add(new Option(name, name))
    group.onchange = () => this.#setTool(TOOLS.find(t => groupOf(t.tool) === group.value)!.tool)
    const palette = el('div', { class: 'sol-palette' })
    designBar.append(group)
    for (const t of TOOLS) {
      const b = el('button', { class: 'sol-tool', title: t.label, text: t.glyph }) as HTMLButtonElement
      if (Object.hasOwn(RELICS, t.tool)) b.style.color = RELICS[t.tool as keyof typeof RELICS].color
      b.setAttribute('aria-label', t.label)
      b.onclick = () => this.#setTool(t.tool)
      this.#toolButtons.set(t.tool, b)
      palette.appendChild(b)
    }
    designBar.appendChild(palette)
    // One barrier brush can require any of the six skills.
    const barrierNeeds = el('select', { class: 'sol-barrier-needs', title: 'Barrier needs' }) as HTMLSelectElement
    for (const skill of COMBAT_SKILLS) {
      const option = el('option', { text: SKILL_NAMES[skill] }) as HTMLOptionElement
      option.value = skill
      barrierNeeds.appendChild(option)
    }
    barrierNeeds.value = this.#designer.barrierNeeds
    barrierNeeds.addEventListener('change', () => {
      this.#designer.setBarrierNeeds(barrierNeeds.value as CombatSkillId)
      this.#designer.persist()
    })
    barrierNeeds.setAttribute('aria-label', 'Barrier needs')
    const depth = this.#depth = document.createElement('select')
    depth.setAttribute('aria-label', 'Treasure depth')
    depth.add(new Option('Visible', 'visible'))
    depth.add(new Option('Hidden · cast', 'secret'))
    depth.add(new Option('Deep · lay then lift', 'deep'))
    depth.value = this.#designer.depth
    depth.onchange = () => { this.#designer.depth = depth.value as Depth; this.#setTool(this.#designer.tool) }
    const theme = this.#theme = document.createElement('select')
    theme.setAttribute('aria-label', 'Room atmosphere')
    for (const name of ['Sandstone', 'Verdant', 'Crystal', 'Abyss']) theme.add(new Option(name, name.toLowerCase()))
    theme.onchange = () => {
      this.#designer.checkpoint()
      this.#designer.level.theme = theme.value
      this.#designer.persist()
    }
    const hint = this.#hint = el('span', { class: 'sol-brush-hint' })
    hint.setAttribute('aria-live', 'polite')
    designBar.append(barrierNeeds, depth, hint)
    const actions = el('div', { class: 'sol-actions' })
    designBar.append(actions)
    this.#community = btn('Community', () => this.#openCommunity(), 'Share a live area or place a patch from a followed hive')
    this.#community.classList.add('sol-community')
    actions.append(this.#community, theme, btn('Undo', () => this.#history('undo')), btn('Redo', () => this.#history('redo')),
      btn('Copy patch', () => {
        this.#sharing = null
        this.#stamp = this.#corner = null
        this.#selecting = true
        hint.textContent = 'Pick two opposite corners. Tap the same cell twice for a single block.'
      }), btn('Paste patch', () => this.#ask({
        text: 'Paste a shared patch, then choose its upper-left corner on the canvas.',
        field: 'Patch code', yes: 'Preview', no: 'Cancel',
      }, text => {
        this.#setTool(this.#designer.tool)
        const stamp = readStamp(text)
        if (!stamp) { this.#flash('Invalid patch. The canvas is unchanged.'); return }
        this.#armStamp(stamp)
      })), btn('Fern Loft', () => this.#replaceCanvas(() => {
        this.#designer.duplicate(fernLoft(), uniqueCreationName('The Fern Loft', loadCreations().map(c => c.level.name)))
        this.#canvasReplaced()
        this.#setTool('bridge')
        this.#flash('Press Test. Duck and cast at the gap to build a bridge.')
      }), 'Try a room with all three relics. Edit it to make it yours.'))
    const nameInput = el('input', { class: 'sol-name', placeholder: 'level name' }) as HTMLInputElement
    nameInput.value = this.#designer.level.name
    nameInput.addEventListener('input', () => { this.#designer.level.name = nameInput.value; this.#designer.persist() })
    actions.appendChild(nameInput)
    this.#nameInput = nameInput
    actions.appendChild(btn('New', () => this.#designerNew()))
    actions.appendChild(btn('Save', () => this.#designerSave(), 'Save this level, then start a fresh canvas'))
    actions.appendChild(btn('▶ Test', () => this.#designerTest()))
    actions.appendChild(btn('📂 Creations', () => this.#toggleCreations(), 'Continue editing or duplicate a saved level'))
    actions.appendChild(btn('Export', () => this.#designerExport()))
    actions.appendChild(btn('Import', () => this.#designerImport()))
    root.appendChild(bar)
    root.appendChild(designBar)
    this.#designBar = designBar

    const status = el('span', { class: 'sol-status' }) as HTMLSpanElement
    bar.appendChild(status)
    this.#status = status
    if (typeof ResizeObserver !== 'undefined') {
      this.#resize = new ResizeObserver(() => this.#fit())
    }

    const mute = el('button', { class: 'sol-btn', text: this.#audio.muted ? '🔇' : '🔊', title: 'Sound on/off' }) as HTMLButtonElement
    mute.onclick = () => {
      this.#audio.unlock()
      mute.textContent = this.#audio.toggleMuted() ? '🔇' : '🔊'
    }
    bar.appendChild(mute)
    this.#muteBtn = mute

    const close = el('button', { class: 'sol-close', text: '✕', title: 'Close (Esc)' }) as HTMLButtonElement
    close.onclick = () => this.trial ? this.#showCanvas() : this.#onClose()
    bar.appendChild(close)

    status.setAttribute('role', 'status')

    // ── stage ──
    const stage = el('div', { class: 'sol-stage' }) as HTMLDivElement
    const canvas = el('canvas', { class: 'sol-canvas' }) as HTMLCanvasElement
    canvas.addEventListener('pointerdown', this.#onPointerDown)
    stage.appendChild(canvas)
    const banner = el('div', { class: 'sol-banner sol-hidden' }) as HTMLDivElement
    stage.appendChild(banner)
    const creations = el('div', { class: 'sol-creations sol-hidden' }) as HTMLDivElement
    stage.appendChild(creations)
    this.#creationsPanel = creations
    root.appendChild(stage)
    this.#stage = stage
    this.#resize?.observe(stage)
    this.#banner = banner

    // ── help ──
    const help = el('div', { class: 'sol-help' })
    help.innerHTML = '<b>Test:</b> <b>← →</b> move · <b>↑</b> jump · <b>↓</b> duck · <b>Z</b> lay / lift stone · <b>X</b> ember <i>(needs an ember jar)</i> · <b>R</b> restart · <b>M</b> back to the canvas · <b>Tab</b> options · <b>Esc</b> back'
    if (this.trial) help.textContent = '← → Walk · ↑ Jump · ↓ Duck · Z Lay or lift stone · R Restart · Esc Return to island'
    const pad = el('div', { class: 'sol-pad' })
    for (const [label, key] of [['←', 'ArrowLeft'], ['→', 'ArrowRight'], ['Duck', 'ArrowDown'],
      ['Jump', 'ArrowUp'], ['Wand', 'z'], ['Fire', 'x'], ['Use', 'e'], ['Strike', 'c'], ['Spell', 'v']] as const) {
      const control = el('button', { class: 'sol-btn', text: label })
      control.setAttribute('aria-label', key === 'ArrowLeft' ? 'Move left' : key === 'ArrowRight' ? 'Move right' : label)
      control.onpointerdown = event => {
        event.preventDefault()
        control.setPointerCapture?.(event.pointerId)
        this.#onKeyDown(new KeyboardEvent('keydown', { key }))
      }
      control.onlostpointercapture = () => this.#onKeyUp(new KeyboardEvent('keyup', { key }))
      pad.appendChild(control)
    }
    root.append(pad, help)

    document.body.appendChild(root)
    this.#root = root
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    if (this.#ctx) { this.#ctx.imageSmoothingEnabled = true; this.#renderer = new Renderer(this.#ctx) }
  }

  // ── mode + level control ─────────────────────────────────

  /** The canvas: any play test ends and the toolbar shows the tools. */
  #showCanvas(): void {
    if (this.trial) {
      const won = this.#engine?.state === 'won'
      this.#onClose()
      if (won) this.trial.won()
      return
    }
    this.#mode = 'design'
    this.#engine = null
    this.#transition = null
    this.#intro = null
    this.#hideBanner()
    this.#updateToolButtons()
    this.#playBar?.classList.add('sol-hidden')
    this.#designBar?.classList.remove('sol-hidden')
    this.#sizeCanvasTo(this.#designer.level)
    this.#audio.startAmbience({ level: 0.5 })
  }

  #sizeCanvasTo(level: { cols: number; rows: number }): void {
    this.#logicalW = level.cols * TILE
    this.#logicalH = level.rows * TILE
    this.#fit()
  }

  /** Size the LOGICAL viewport to the play-test viewport — capped so big rooms scroll
   *  while small ones still fit exactly (no letterbox). The backing store is sized in
   *  #fit (logical × cssScale × dpr) for a crisp high-res render. */
  #sizeCanvasToView(level: { cols: number; rows: number }): void {
    this.#logicalW = Math.min(level.cols, VIEW_COLS) * TILE
    this.#logicalH = Math.min(level.rows, VIEW_ROWS) * TILE
    this.#fit()
  }

  /** ROOM CAMERA. HORIZONTAL is a smooth follow — the screen glides
   *  sideways to keep Wren framed across the terrain. VERTICAL flip-scrolls
   *  room-to-room from Wren's GROUNDED position: a jump is a transient hop back to the
   *  same ground, so it never bobs the view; only landing in a new vertical band shifts
   *  it. A big airborne fall drags the vertical anchor so Wren can't drift off-screen;
   *  death-respawn snaps both axes. */
  #roomCamera(e: Engine, dt: number): { x: number; y: number } {
    const vw = this.#logicalW || e.width, vh = this.#logicalH || e.height
    const init = !this.#camInit
    const px = e.player.x + e.player.w / 2, py = e.player.y + e.player.h / 2
    // Vertical anchor: hold at Wren's grounded centre; catch up on a long fall/leap.
    if (init || e.onGround) this.#anchor.y = py
    else if (Math.abs(py - this.#anchor.y) > vh * 0.55) this.#anchor.y = py

    const maxX = Math.max(0, e.width - vw), maxY = Math.max(0, e.height - vh)
    const tx = maxX <= 0 ? 0 : Math.max(0, Math.min(px - vw / 2, maxX))   // smooth horizontal follow
    const ty = this.#axisCam('y', this.#anchor.y, vh, maxY, e.height, init) // discrete vertical room-shift

    if (init) { this.#cam.x = tx; this.#cam.y = ty; this.#camInit = true }
    else {
      // X eases toward the live target (tight, smooth G'nG scroll); a respawn snaps.
      if (Math.abs(tx - this.#cam.x) > vw * 1.05) this.#cam.x = tx
      else this.#cam.x += (tx - this.#cam.x) * Math.min(1, dt * X_FOLLOW)
      // Y flip-scrolls at the room-slide speed; a multi-room jump (respawn) snaps.
      if (Math.abs(ty - this.#cam.y) > vh * 1.05) this.#cam.y = ty
      else this.#cam.y += Math.max(-(vh / ROOM_SLIDE) * dt, Math.min(ty - this.#cam.y, (vh / ROOM_SLIDE) * dt))
    }
    return { x: this.#cam.x, y: this.#cam.y }
  }

  /** Per-axis room-origin target — ALWAYS discrete (no smooth follow). `maxO` = max
   *  camera offset (level − viewport). Hysteresis (a margin past the boundary) keeps a
   *  seam from jittering. `p` is the grounded anchor, so jumps don't change the band. */
  #axisCam(axis: 'x' | 'y', p: number, view: number, maxO: number, levelDim: number, reset: boolean): number {
    if (maxO <= 0) return 0                                            // level fits this axis
    const rooms = Math.ceil(levelDim / view)
    const band = levelDim / rooms                                      // one room's width in world px
    const m = TILE * 0.8                                               // hysteresis margin
    let idx = reset ? Math.max(0, Math.min(rooms - 1, Math.floor(p / band))) : this.#room[axis]
    while (idx > 0 && p < idx * band - m) idx--
    while (idx < rooms - 1 && p > (idx + 1) * band + m) idx++
    this.#room[axis] = idx
    return Math.round(idx * (maxO / (rooms - 1)))
  }

  /** Fit the LOGICAL viewport into the stage, then size the backing store to the
   *  displayed pixels × dpr (capped at 2) for a crisp, smoothed high-res render.
   *  #scaleBack maps world units → device pixels in the loop's setTransform. */
  #fit = (): void => {
    const c = this.#canvas, s = this.#stage
    if (!c || this.#logicalW <= 0 || this.#logicalH <= 0) return
    const availW = (s?.clientWidth ?? 0) - 24
    const availH = (s?.clientHeight ?? 0) - 24
    // Before the stage has laid out (avail ≤ 0) fall back to a 1:1 fit so the canvas
    // is never 0×0; a later #fit (resize / mode change) refines it.
    const cssScale = availW > 0 && availH > 0 ? Math.min(availW / this.#logicalW, availH / this.#logicalH) : 1
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    c.width = Math.round(this.#logicalW * cssScale * dpr)
    c.height = Math.round(this.#logicalH * cssScale * dpr)
    c.style.width = `${Math.round(this.#logicalW * cssScale)}px`
    c.style.height = `${Math.round(this.#logicalH * cssScale)}px`
    this.#scaleBack = cssScale * dpr
    if (this.#ctx) this.#ctx.imageSmoothingEnabled = true
  }

  // ── the loop ─────────────────────────────────────────────

  #loop = (ts: number): void => {
    if (!this.#root) return
    if (!this.#lastTs) this.#lastTs = ts
    const dt = Math.min((ts - this.#lastTs) / 1000, 0.1)
    this.#lastTs = ts
    this.#time += dt

    const ctx = this.#ctx, r = this.#renderer
    if (!ctx || !r) { this.#raf = requestAnimationFrame(this.#loop); return }

    // Everything is drawn in LOGICAL world units through #scaleBack (cssScale × dpr)
    // for a crisp, smoothed high-res render. Clear the whole backing buffer in device
    // space first (so a shake/camera translate can never smear the trailing edge),
    // then set the world transform per pass: WORLD passes fold in the camera + shake,
    // SCREEN passes (HUD / intro / designer) use the bare scale.
    const SB = this.#scaleBack
    const view = { w: this.#logicalW, h: this.#logicalH }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)

    if (this.#mode === 'play' && this.#engine) {
      this.#shaker.update(dt)
      // Screen shake is the player's to switch off in the options.
      const sh = optionsDoc().value.motion ? this.#shaker.offset() : { x: 0, y: 0 }
      if (this.#transition) {
        // Room cleared: the sim is frozen while the score tallies, then the test replays.
        ctx.setTransform(SB, 0, 0, SB, 0, 0)
        this.#stepTransition(dt)
        if (!this.#root) return
        this.#drawTransition(r, view)
      } else {
        // Fixed-timestep sim: deterministic arcs for the block puzzles, never more
        // than the fixed step's cap a frame (the rest is dropped on a long stall), and
        // nothing at all while the options are open; camera / shake / particles /
        // tally still integrate with the frame dt.
        const engine = this.#engine
        if (!this.#paused()) this.#clock.advance(dt, () => engine.update(SIM_DT))
        this.#senseJuice(dt)
        // The room camera locks to Wren's screen and slides between rooms; the
        // shake folds into the same world translate.
        const cam = this.#roomCamera(this.#engine, dt)
        ctx.setTransform(SB, 0, 0, SB, (-cam.x + sh.x) * SB, (-cam.y + sh.y) * SB)
        r.drawWorld(this.#engine, this.#time)
        this.#field.update(dt)
        this.#field.draw(ctx)
        // HUD + intro are screen-fixed (no camera, no shake)
        ctx.setTransform(SB, 0, 0, SB, 0, 0)
        r.drawHud(this.#engine, this.#time, view.w, view.h)
        this.#drawIntro(ctx, view, dt)
        if (this.#engine.state === 'won') this.#beginClear()
        else if (this.#engine.state === 'gameover' && !this.#overShown) { this.#overShown = true; this.#showGameOver() }
      }
    } else if (this.#mode === 'design') {
      ctx.setTransform(SB, 0, 0, SB, 0, 0)
      r.drawEditor(this.#designer.level, this.#hover, this.#time)
      if (this.#area) {
        const { start, end } = this.#area
        ctx.save()
        ctx.strokeStyle = '#ffc366'; ctx.lineWidth = 3
        ctx.strokeRect(start.col * TILE + 1, start.row * TILE + 1,
          (end.col - start.col + 1) * TILE - 2, (end.row - start.row + 1) * TILE - 2)
        ctx.restore()
      }
      if (this.#hover && (this.#corner || this.#stamp)) {
        const { col, row } = this.#hover
        ctx.save()
        ctx.fillStyle = 'rgba(108,235,217,.28)'
        ctx.strokeStyle = '#a4f7dc'; ctx.lineWidth = 2
        if (this.#stamp) {
          ctx.font = '16px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          for (const c of this.#stamp.cells) {
            const x = (col + c.col) * TILE, y = (row + c.row) * TILE
            ctx.fillStyle = 'rgba(24,71,75,.88)'
            ctx.fillRect(x, y, TILE, TILE)
            ctx.fillStyle = c.depth ? '#ffd476' : '#dcfff7'
            ctx.fillText(TOOLS.find(t => t.tool === c.tool)!.glyph, x + TILE / 2, y + TILE / 2)
          }
          ctx.strokeRect(col * TILE, row * TILE, this.#stamp.width * TILE, this.#stamp.height * TILE)
        } else if (this.#corner) {
          const x = this.#corner.col, y = this.#corner.row
          ctx.strokeRect(Math.min(x, col) * TILE, Math.min(y, row) * TILE,
            (Math.abs(col - x) + 1) * TILE, (Math.abs(row - y) + 1) * TILE)
        }
        ctx.restore()
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    this.#raf = requestAnimationFrame(this.#loop)
  }

  // ── juice: shake + particles + level intro ───────────────

  /** Procedural sounds from the sound board (sound/sound-board.ts); no
   *  assets. Intensity `k` scales the impact sounds. */
  #sfx(name: string, k = 1): void {
    playSound(this.#audio, name, k)
  }

  /** Read the post-update engine state and convert meaningful changes into
   *  shake, particles, light spikes and SFX. Pure inference over the engine's
   *  flash counters keeps the sim free of any view concerns. Called inside the
   *  shaken frame, so bursts land in world units under the same translate. */
  #senseJuice(_dt: number): void {
    const e = this.#engine
    const r = this.#renderer
    if (!e) return
    const cellXY = (c: { col: number; row: number }): [number, number] => [c.col * TILE + TILE / 2, c.row * TILE + TILE / 2]

    // Life lost — big kick, sparks, a hurt tint and a master-volume duck.
    if (e.lives < this.#prevLives) {
      this.#shaker.add(0.9)
      r?.spike(0.8)
      r?.punch('hurt')
      this.#sfx('death')
      const px = e.player.x + e.player.w / 2
      const py = e.player.y + e.player.h / 2
      this.#field.burst(px, py, {
        count: 22, speed: 140, gravity: 260, life: 0.6,
        size: 2.6, color: [...ARCADE.spark],
      })
    }

    // Takeoff + landing — feet dust scaled by the impact speed.
    if (e.jumpFlash > this.#prevJump) {
      this.#sfx('jump')
      this.#field.burst(e.player.x + e.player.w / 2, e.player.y + e.player.h, {
        count: 3, speed: 40, gravity: 60, life: 0.3, size: 1.8,
        color: ['#c9b8a0', '#8a7a64'], angle: Math.PI / 2, arc: 1.2,
      })
    }
    if (e.landFlash > this.#prevLand + 1e-4) {
      const k = Math.min(1.4, e.landVy / 400)
      r?.punch('land', k)
      this.#sfx('land', k)
      if (e.landVy > 180) {
        this.#field.burst(e.player.x + e.player.w / 2, e.player.y + e.player.h, {
          count: Math.round(5 + k * 8), speed: 55, gravity: 90, life: 0.5, size: 2,
          color: ['#c9b8a0', '#8a7a64', '#6b5b48'], angle: -Math.PI / 2, arc: 2.4,
        })
      }
    }

    // Conjure / dispel — the wand's stone-dust puff at the target cell.
    if (e.conjureFlash > this.#prevConjure + 1e-4) {
      this.#shaker.add(0.18)
      r?.spike(0.25)
      const [cx, cy] = cellXY(e.targetCell())
      this.#field.burst(cx, cy, {
        count: 10, speed: 90, gravity: 120, life: 0.45,
        size: 2.2, color: [...ARCADE.ember], angle: -Math.PI / 2, arc: 1.6,
      })
    }

    // Brick cracked or shattered (head-butt, goblin punch, ghost/neul smash,
    // enemy shots) — debris at the cell; a lighter tick for a first-hit crack.
    if (e.smashFlash > this.#prevSmash + 1e-4) {
      if (e.smashFlash <= 0.11) this.#sfx('crack')
      else if (e.smashCell) {
        this.#shaker.add(0.34)
        r?.spike(0.3)
        this.#sfx('shatter')
        const [sx, sy] = cellXY(e.smashCell)
        this.#field.burst(sx, sy, {
          count: 16, speed: 130, gravity: 340, life: 0.5,
          size: 2.6, color: [...ARCADE.ember],
        })
      }
    }

    // Item grabbed — sparkle + a per-kind chime (looked up via the pickup cell).
    if (e.pickupFlash > this.#prevPickup && e.pickupCell) {
      const [cx, cy] = cellXY(e.pickupCell)
      this.#field.burst(cx, cy, {
        count: 12, speed: 80, gravity: 30, life: 0.5,
        size: 2.2, color: [...ARCADE.spark],
      })
      const it = e.items.find(i => i.taken && i.col === e.pickupCell!.col && i.row === e.pickupCell!.row)
      if (it?.relic) {
        const relic = RELICS[it.relic]
        this.#flash(relic.name + ' · ' + relic.hint)
        if (this.#levelLabel) this.#levelLabel.textContent = [...new Set(e.items.flatMap(i =>
          i.taken && i.relic ? [RELICS[i.relic].name] : []))].join(' · ')
        this.#field.burst(cx, cy, { count: 20, speed: 112, gravity: -55, life: 0.8, size: 2.5, color: [relic.color, '#fff7cf'] })
      }
      const kind = it?.kind
      if (it?.relic) this.#sfx('secret')
      else if (kind === 'key') this.#sfx('key')
      else if (kind === 'hourglass' || kind === 'hourglassHalf') this.#sfx('hourglass')
      else if (kind === 'bell') this.#sfx('bell')
      else if (kind === 'fairy' || kind === 'seal' || kind === 'zodiac') this.#sfx('fairy')
      else this.#sfx('pickup')
    }

    // Enemy killed — a cause-colored squish burst at the cell.
    if (e.killFlash > this.#prevKill && e.killCell) {
      const [kx, ky] = cellXY(e.killCell)
      const colors = e.killCause === 'crush' ? [...ARCADE.ember]
        : e.killCause === 'fire' ? [...ARCADE.spark]
          : e.killCause === 'expire' ? ['#8a6a9a', '#5a4a6a']
            : ['#c9b8a0', '#8a7a64']
      this.#field.burst(kx, ky, { count: e.killCause === 'expire' ? 8 : 14, speed: 110, gravity: 200, life: 0.5, size: 2.4, color: colors })
      if (e.killCause !== 'expire') { this.#shaker.add(0.25); r?.spike(0.3); this.#sfx('kill') }
      else this.#sfx('poof')
    }

    // Enemy shot loosed — muzzle puff at the barrel.
    if (e.shotFlash > this.#prevShot && e.shotCell) {
      const [sx, sy] = cellXY(e.shotCell)
      this.#field.burst(sx, sy, { count: 5, speed: 60, gravity: 20, life: 0.25, size: 1.8, color: ['#ff8a5a', '#ffd08a'] })
      this.#sfx('spit')
    }

    // Mirror emission — violet burst at the glass.
    if (e.spawnFlash > this.#prevSpawn && e.spawnCell) {
      const [mx, my] = cellXY(e.spawnCell)
      this.#field.burst(mx, my, { count: 12, speed: 90, gravity: 20, life: 0.45, size: 2.2, color: ['#b478ff', '#8a5aff', '#e0ccff'] })
      r?.spike(0.2)
      this.#sfx('spawn')
    }

    // A wand-found SECRET — the discovery flourish (distinct from a plain reveal):
    // a violet-gold bloom + a slower halo of drifting embers.
    if (e.secretFlash > this.#prevSecret && e.secretCell) {
      const [sx, sy] = cellXY(e.secretCell)
      this.#field.burst(sx, sy, { count: 22, speed: 85, gravity: -26, life: 0.7, size: 2.2, color: ['#ceb8ff', '#e8deff', '#ffd678', '#fff'] })
      this.#field.burst(sx, sy, { count: 8, speed: 28, gravity: -34, life: 1.1, size: 1.5, drag: 0.5, color: ['#ffd678', '#e8deff'] })
      r?.spike(0.55)
      this.#sfx('secret')
    }

    // The wand HUMMED — a cast landed near a sleeping secret (the dowsing hint).
    // Sparse motes at the CAST cell; the renderer's ring + the hum carry it.
    if (e.resonanceFlash > this.#prevResonance && e.resonanceCell) {
      const [hx, hy] = cellXY(e.resonanceCell)
      this.#field.burst(hx, hy, { count: e.resonanceHot ? 7 : 4, speed: 26, gravity: -14, life: 0.7, size: 1.4, drag: 0.6, color: ['#ceb8ff', '#9a86d8'] })
      this.#sfx(e.resonanceHot ? 'resonateHot' : 'resonate')
    }

    // A hidden item uncovered by a broken brick.
    if (e.revealFlash > this.#prevReveal && e.revealCell) {
      const [rx, ry] = cellXY(e.revealCell)
      this.#field.burst(rx, ry, { count: 8, speed: 60, gravity: -10, life: 0.5, size: 1.8, color: [...ARCADE.spark] })
      this.#sfx('reveal')
    }

    // Door swings open — gold sparkle + a gong.
    if (!this.#prevDoor && e.doorOpen) {
      const [dx, dy] = cellXY(e.level.door)
      this.#field.burst(dx, dy, { count: 14, speed: 70, gravity: -30, life: 0.7, size: 2.2, color: ['#ffd76a', '#ffe9b0', '#fff'] })
      r?.spike(0.5)
      this.#sfx('doorOpen')
    }

    // A bell freed a fairy; collecting one chimes separately.
    if (e.fairies.length > this.#prevFairies) this.#sfx('bell')
    if (e.fairyCount > this.#prevFairyCount) this.#sfx('fairy')

    // The meter runs low — one warning toll at the threshold.
    const low = e.life > 0 && e.life < CANDLE_LOW
    if (low && !this.#prevLifeLow) this.#sfx('lowLife')

    // Wren's own ember leaving the wand.
    if (e.fireFlash > this.#prevFire) this.#sfx('fireball')

    // Any score gain — a small proportional shake + light flare.
    const ds = e.score - this.#prevScore
    if (ds > 0) { this.#shaker.add(Math.min(0.5, 0.12 + ds / 1500)); r?.spike(Math.min(0.4, ds / 2000)) }

    this.#prevScore = e.score
    this.#prevLives = e.lives
    this.#prevConjure = e.conjureFlash
    this.#prevSmash = e.smashFlash
    this.#prevPickup = e.pickupFlash
    this.#prevKill = e.killFlash
    this.#prevShot = e.shotFlash
    this.#prevSpawn = e.spawnFlash
    this.#prevSecret = e.secretFlash
    this.#prevReveal = e.revealFlash
    this.#prevResonance = e.resonanceFlash
    this.#prevJump = e.jumpFlash
    this.#prevLand = e.landFlash
    this.#prevFire = e.fireFlash
    this.#prevDoor = e.doorOpen
    this.#prevFairies = e.fairies.length
    this.#prevFairyCount = e.fairyCount
    this.#prevLifeLow = low
  }

  /** Snap the juice baselines to an engine without firing shake (level swaps),
   *  and reset the shaker + particle field so nothing carries across a level. */
  #syncJuice(e: Engine): void {
    this.#prevScore = e.score
    this.#prevLives = e.lives
    this.#prevConjure = e.conjureFlash
    this.#prevSmash = e.smashFlash
    this.#prevPickup = e.pickupFlash
    this.#prevKill = e.killFlash
    this.#prevShot = e.shotFlash
    this.#prevSpawn = e.spawnFlash
    this.#prevSecret = e.secretFlash
    this.#prevReveal = e.revealFlash
    this.#prevResonance = e.resonanceFlash
    this.#prevJump = e.jumpFlash
    this.#prevLand = e.landFlash
    this.#prevFire = e.fireFlash
    this.#prevDoor = e.doorOpen
    this.#prevFairies = e.fairies.length
    this.#prevFairyCount = e.fairyCount
    this.#prevLifeLow = false
    this.#tallyTick = -1
    this.#shaker = new Shaker(7, 1.8)
    this.#field.clear()
  }

  #beginIntro(title: string, sub: string): void { this.#intro = { t: 0, title, sub } }

  /** A short, non-blocking title card that pops in (overshoot), holds, then fades.
   *  Drawn in the canvas's world pixels over the live game so play never stalls.
   *  Cyan title + gold sub to match the arcade suite. */
  #drawIntro(ctx: CanvasRenderingContext2D, dims: { w: number; h: number }, dt: number): void {
    const intro = this.#intro
    if (!intro) return
    intro.t += dt
    const DUR = 1.7
    if (intro.t >= DUR) { this.#intro = null; return }
    const p = intro.t / DUR
    const appear = easeOutBack(Math.min(1, p / 0.22))
    const fade = p > 0.72 ? Math.max(0, 1 - (p - 0.72) / 0.28) : 1
    const { w, h } = dims
    ctx.save()
    ctx.globalAlpha = fade
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.translate(w / 2, h * 0.36)
    ctx.scale(0.62 + 0.38 * appear, 0.62 + 0.38 * appear)
    ctx.font = '800 ' + Math.round(h * 0.085) + 'px "Segoe UI", system-ui, sans-serif'
    // additive echo instead of shadowBlur (GPU-less-preview safe): a slightly
    // larger dim copy glows behind the crisp title
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = fade * 0.35
    ctx.scale(1.05, 1.08)
    ctx.fillStyle = 'rgba(126,224,255,0.6)'
    ctx.fillText(intro.title, 0, 0)
    ctx.restore()
    ctx.fillStyle = ARCADE.cyan
    ctx.fillText(intro.title, 0, 0)
    ctx.fillStyle = ARCADE.gold
    ctx.font = '600 ' + Math.round(h * 0.04) + 'px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(intro.sub, 0, h * 0.08)
    ctx.restore()
  }

  // ── input: play ──────────────────────────────────────────

  /** A key that came through the guards: the hive never hears it, a typed
   *  field has its own keys, and a Ctrl, Meta or Alt chord is the browser's.
   *  True when the designer used it. */
  #onKeyDown = (e: KeyboardEvent): boolean => {
    // First gesture unlocks audio; ambience level tracks the mode (idempotent).
    this.#audio.unlock()
    this.#audio.startAmbience({ level: this.#mode === 'play' ? 1 : 0.5 })
    if (this.#dialog || this.#options?.isOpen || this.#look) return this.#panelKey(e)
    if (e.key === 'Escape') { if (!e.repeat) this.#designerBack(); return true }
    // Tab opens the options while playing; in the designer it walks the toolbar.
    if (e.key === 'Tab') {
      if (e.shiftKey || this.#mode === 'design') return false
      if (!e.repeat) this.#openOptions()
      return true
    }


    // The canvas takes no keys: the toolbar keeps Enter and Space, and the
    // browser keeps the rest (F5, F11, the page keys).
    if (this.#mode === 'design') return false
    if (this.#mode !== 'play' || !this.#engine) return false
    const eng = this.#engine
    if (!GAME_KEYS.has(e.key)) return false
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': eng.input.left = true; break
      case 'ArrowRight': case 'd': case 'D': eng.input.right = true; break
      case 'ArrowUp': case 'w': case 'W': case ' ': case 'Spacebar':
        eng.input.jump = true; break   // held — the engine buffers the press edge and cuts on release
      case 'ArrowDown': case 's': case 'S': eng.input.down = true; break
      case 'j': case 'J': case 'z': case 'Z':
        if (!e.repeat) {
          const r = eng.cast()   // conjure / dispel a block (the cast SFX knows which)
          if (r === 'dispel') this.#sfx('dispel')
          else if (r === 'conjure') this.#sfx('conjure')
          else if (eng.state === 'playing') this.#sfx('deny')   // a blocked cast still answers — never a swallowed press
        }
        break
      case 'k': case 'K': case 'x': case 'X': if (!e.repeat) eng.fireball(); break // fireball (needs ammo)
      case 'm': case 'M': this.#showCanvas(); break                                 // back to the canvas
      case 'r': case 'R': this.#designerTest(); break                              // restart the test
      case 'c': case 'C': if (!e.repeat) eng.strike(); break                       // the Hush's weapons
      case 'v': case 'V':
        if (!e.repeat) { const r = eng.castSpell(); if (r === 'no-sand') this.#flash('Not enough wax.') }
        break
      case 'n': case 'N': if (!e.repeat) eng.nextWeapon(); break
      case 'b': case 'B': if (!e.repeat) eng.nextSpell(); break
      case 'e': case 'E':
        // No modal, first or second — a deliberate simplification of a
        // second shell's own reveal dialog for this stateless playtest
        // harness (§1.6): straight to the existing status line.
        if (!e.repeat) {
          const r = eng.interact()
          if (r) this.#flash(r.kind === 'again' ? `${SKILL_NAMES[r.id]} — already known.` : `${SKILL_NAMES[r.id]} learned.`)
        }
        break
    }
    return true
  }

  /** A key let go always reaches the walker, so no key sticks. */
  #onKeyUp = (e: KeyboardEvent): boolean => {
    if (!this.#engine) return false
    switch (e.key) {
      case 'ArrowLeft': case 'a': case 'A': this.#engine.input.left = false; break
      case 'ArrowRight': case 'd': case 'D': this.#engine.input.right = false; break
      case 'ArrowDown': case 's': case 'S': this.#engine.input.down = false; break
      case 'ArrowUp': case 'w': case 'W': case ' ': case 'Spacebar':
        this.#engine.input.jump = false; break   // the release signal → variable jump height
    }
    return this.#mode === 'play' && GAME_KEYS.has(e.key)
  }

  /** The window lost focus: every held key is let go. */
  #releaseKeys(): void {
    const engine = this.#engine
    if (engine) engine.input.left = engine.input.right = engine.input.down = engine.input.jump = false
  }

  // ── back, right-click, dialogs, options ─────────────────

  /** One step back, Escape and the right button alike: a question asked in
   *  the overlay, the look view, the options, the creations list, a play
   *  test (back to the canvas), and last the designer closes. */
  #designerBack(): void {
    if (this.#dialog) { this.#closeDialog(); return }
    if (this.#look) { this.#closeLook(); return }
    if (this.#options?.isOpen) { this.#resume(); return }
    if (this.#creationsPanel && !this.#creationsPanel.classList.contains('sol-hidden')) { this.#closeCreations(); return }
    if (this.#selecting || this.#stamp) { this.#setTool(this.#designer.tool); return }
    if (this.#mode === 'play') { this.#showCanvas(); return }
    this.#onClose()
  }

  /** The right button comes back out one step. Inside the hive the gesture is
   *  the shell's: the designer registers its own entry, scoped to its root, so
   *  a right-click here never walks the hive. A page with no shell answers
   *  from the root. */
  #answerRightClick(root: HTMLElement): () => void {
    const gesture = (window as unknown as { ioc?: { get<T>(key: string): T | undefined } }).ioc
      ?.get<{ register(entry: { owner: string; back: () => void; within?: () => Element | null }): () => void }>('@diamondcoreprocessor.com/BackGesture')
    if (gesture) return gesture.register({ owner: DESIGNER_BACK_OWNER, within: () => this.#root, back: () => this.#designerBack() })
    const answer = (event: MouseEvent): void => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return
      event.preventDefault()
      this.#designerBack()
    }
    root.addEventListener('contextmenu', answer)
    return () => root.removeEventListener('contextmenu', answer)
  }

  /** True while play waits: a question, the options or the look view is up. */
  #paused(): boolean { return !!this.#dialog || !!this.#options?.isOpen || !!this.#look }

  /** A question, the options or the look view has the event: every key while
   *  one is up, and a wheel turned over one of them. */
  #panelHolds(event: Event): boolean {
    if (event.type === 'keydown' || event.type === 'keyup') return this.#paused()
    const origin = event.composedPath?.()[0] ?? event.target
    const over = (element: HTMLElement | null): boolean => !!element && origin instanceof Node && element.contains(origin)
    return over(this.#dialog) || over(this.#look) || !!this.#options?.holds(event)
  }

  /** A key while a question, the options or the look view is up; true when used. */
  #panelKey(e: KeyboardEvent): boolean {
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if (e.key === 'Escape') { if (!e.repeat) this.#designerBack(); return true }
    if (this.#dialog) return this.#dialogKey(this.#dialog, e)
    if (this.#look) return (this.#look as HTMLElement & { keyDown?(event: KeyboardEvent): boolean }).keyDown?.(e) === true
    const options = this.#options
    if (!options) return false
    if (e.key === 'p' || e.key === 'P') { if (!e.repeat) this.#resume(); return true }
    if (options.keyDown(e)) return true
    return !options.holds(e)
  }

  /** Inside a question: Tab and Shift+Tab walk its controls and wrap, Enter
   *  presses the focused button, and its text field keeps every other key. */
  #dialogKey(dialog: HTMLElement, e: KeyboardEvent): boolean {
    const controls = [...dialog.querySelectorAll<HTMLElement>('textarea, button:not(:disabled)')].filter(control => !control.hidden)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
    const focused = document.activeElement
    if (e.key === 'Tab') {
      const index = controls.findIndex(control => control === focused)
      const next = index < 0 ? 0 : (index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length
      controls[next]?.focus({ preventScroll: true })
      return true
    }
    if (focused instanceof HTMLTextAreaElement && dialog.contains(focused)) return false
    if ((e.key === 'Enter' || e.key === ' ') && focused instanceof HTMLButtonElement && dialog.contains(focused)) {
      if (!e.repeat) focused.click()
      return true
    }
    return true
  }

  /** Asks in the overlay, never in a browser box. `answer` runs on the yes,
   *  with the text typed when the question has a field. */
  #ask(question: { readonly text: string; readonly yes: string; readonly no: string; readonly field?: string }, answer: (value: string) => void): void {
    const stage = this.#stage
    if (!stage) return
    this.#closeDialog()
    this.#releaseKeys()
    const backdrop = el('div', { class: 'sol-ask' })
    backdrop.setAttribute('role', 'dialog')
    backdrop.setAttribute('aria-modal', 'true')
    backdrop.setAttribute('aria-label', question.text)
    const card = el('div', { class: 'sol-ask-card' })
    card.append(el('p', { class: 'sol-ask-text', text: question.text }))
    let field: HTMLTextAreaElement | null = null
    if (question.field) {
      field = el('textarea', { class: 'sol-ask-field' }) as HTMLTextAreaElement
      field.setAttribute('aria-label', question.field)
      card.append(field)
    }
    const no = btn(question.no, () => this.#closeDialog())
    const yes = btn(question.yes, () => {
      const value = field?.value ?? ''
      this.#closeDialog()
      answer(value)
    })
    const actions = el('div', { class: 'sol-ask-actions' })
    actions.append(no, yes)
    card.append(actions)
    backdrop.append(card)
    stage.append(backdrop)
    this.#dialog = backdrop
    ;(field ?? no).focus({ preventScroll: true })
  }

  #closeDialog(): void {
    if (!this.#dialog) return
    this.#stopGallery?.()
    this.#stopGallery = null
    this.#dialog.remove()
    this.#dialog = null
    this.#root?.focus?.({ preventScroll: true })
  }

  /** Opens the options over play; play waits until they close. */
  #openOptions(): void {
    const root = this.#root
    if (!root || this.#options?.isOpen) return
    this.#releaseKeys()
    this.#options ??= new OptionsPanel(root, () => solomonsKingdomOptionSpecs(optionsDoc(), [], () => this.#openLook(), () => this.#resume(),
      options => setVolumes(this.#audio, options)),
      { title: SOLOMONS_KINGDOM_OPTIONS_TITLE, note: SOLOMONS_KINGDOM_OPTIONS_NOTE, closed: () => this.#resume() })
    this.#options.open()
  }

  #openLook(): void {
    const root = this.#root
    if (!root || this.#look) return
    defineGameLook()
    const look = document.createElement('hc-game-look')
    look.className = 'sol-look'
    look.setAttribute('embedded', '')
    look.setAttribute('open', '')
    look.setAttribute('heading', SOLOMONS_KINGDOM_LOOK_HEADING)
    look.setAttribute('catalog', SOLOMONS_KINGDOM_CATALOG_KEY)
    look.addEventListener('close', () => this.#closeLook())
    look.tabIndex = -1
    root.append(look)
    this.#look = look
    look.focus({ preventScroll: true })
  }

  #closeLook(): void {
    if (!this.#look) return
    this.#look.remove()
    this.#look = null
    this.#options?.element?.querySelector<HTMLElement>('button, [role="slider"]')?.focus({ preventScroll: true })
  }

  #closeOptions(): void {
    if (this.#look) { this.#look.remove(); this.#look = null }
    this.#options?.close()
  }

  /** Back to play: the options close and the clock starts over, so the
   *  paused time is never run as one long frame. */
  #resume(): void {
    this.#closeOptions()
    this.#lastTs = 0
    this.#clock.restart()
    this.#root?.focus?.({ preventScroll: true })
  }

  // ── input: designer painting ─────────────────────────────

  #cellFromEvent(e: PointerEvent): { col: number; row: number } | null {
    const c = this.#canvas
    if (!c) return null
    const rect = c.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    // CSS px → logical world px (the displayed element spans #logicalW × #logicalH).
    const col = Math.floor((e.clientX - rect.left) / rect.width * this.#logicalW / TILE)
    const row = Math.floor((e.clientY - rect.top) / rect.height * this.#logicalH / TILE)
    return { col, row }
  }

  #onPointerDown = (e: PointerEvent): void => {
    this.#audio.unlock()
    if (this.#mode !== 'design' || this.#dialog) return
    const cell = this.#cellFromEvent(e)
    if (!cell) return
    if (this.#selecting) {
      if (!this.#corner) { this.#corner = cell; return }
      const owner = this.#sharing
      const start = { col: Math.min(this.#corner.col, cell.col), row: Math.min(this.#corner.row, cell.row) }
      const end = { col: Math.max(this.#corner.col, cell.col), row: Math.max(this.#corner.row, cell.row) }
      const stamp = capture(this.#designer.level, start, end)
      this.#setTool(this.#designer.tool)
      if (!stamp) { this.#flash(`Select painted cells up to ${MAX_SIDE} × ${MAX_SIDE}.`); return }
      if (owner) {
        this.#ask({
          text: `Make this ${stamp.width} × ${stamp.height} area public on ${owner.host}? Edits inside the gold border will publish automatically until you stop, close or replace this canvas. Other builders can reuse copies.`,
          yes: 'Publish area', no: 'Cancel',
        }, () => {
          try {
            const id = this.exchange.queue(owner, stamp)
            this.#area = { owner, start, end, id }
            if (this.#community) this.#community.textContent = 'Community · Live'
          } catch (error) { this.#flash(String(error)) }
        })
        return
      }
      this.#armStamp(stamp)
      const code = JSON.stringify(stamp)
      this.#ask({ text: 'Share this patch or place a copy on your canvas.', field: 'Patch code',
        yes: 'Copy code', no: 'Done' }, () => {
        if (!navigator.clipboard) { this.#flash('Clipboard unavailable. Copy the selected text manually.'); return }
        void navigator.clipboard.writeText(code).then(() => this.#flash('Patch copied.')).catch(() => this.#flash('Clipboard unavailable. Copy the selected text manually.'))
      })
      const field = (this.#dialog as HTMLElement | null)?.querySelector('textarea')
      if (field) { field.value = code; field.readOnly = true; field.select() }
      return
    }
    if (this.#stamp) {
      if (!placeStamp(this.#designer, this.#stamp, cell)) { this.#flash('Keep the patch inside the room and clear of Wren and the exit.'); return }
      this.#designer.persist()
      this.#syncArea()
      this.#setTool(this.#designer.tool)
      return
    }
    this.#designer.checkpoint()
    this.#painting = true
    this.#lastCell = { col: -1, row: -1 }
    this.#paintAt(cell)
    this.#canvas?.setPointerCapture?.(e.pointerId)
  }

  #onPointerMove = (e: PointerEvent): void => {
    if (this.#mode !== 'design') return
    const cell = this.#cellFromEvent(e)
    this.#hover = cell
    if (this.#painting && cell) this.#paintAt(cell)
  }

  #onPointerUp = (): void => {
    if (this.#painting) {
      this.#designer.persist()
      this.#syncArea()
    }
    this.#painting = false
  }

  #paintAt(cell: { col: number; row: number }): void {
    if (cell.col === this.#lastCell.col && cell.row === this.#lastCell.row) return
    this.#lastCell = cell
    this.#designer.paint(cell.col, cell.row)
  }

  // ── designer actions ─────────────────────────────────────

  #endSharing(): void {
    this.#area = null
    this.#sharing = null
    if (this.#community) this.#community.textContent = 'Community'
  }

  #syncArea(): void {
    if (!this.#area) return
    const { owner, start, end, id } = this.#area
    const stamp = capture(this.#designer.level, start, end)
    try { this.exchange.queue(owner, stamp, id) }
    catch (error) { this.#flash(String(error)) }
  }

  #openCommunity(): void {
    if (!this.#root || this.#dialog) return
    this.#closeCreations()
    this.#setTool(this.#designer.tool)
    const dialog = el('div', { class: 'sol-ask sol-gallery' })
    dialog.setAttribute('role', 'dialog')
    dialog.setAttribute('aria-modal', 'true')
    dialog.setAttribute('aria-label', 'Community patches')
    this.#root.appendChild(dialog)
    this.#dialog = dialog
    this.#stopGallery = mountPatchGallery(dialog, this.exchange, {
      close: () => this.#closeDialog(),
      live: !!this.#area,
      stop: () => { this.#endSharing(); this.#closeDialog(); this.#flash('Automatic updates stopped.') },
      place: stamp => { this.#closeDialog(); this.#armStamp(stamp) },
      share: owner => {
        this.#closeDialog()
        this.#sharing = owner
        this.#selecting = true
        if (this.#hint) this.#hint.textContent = 'Select two corners to share. Tap twice for a single block.'
      },
      withdraw: row => {
        this.#closeDialog()
        this.#ask({ text: `Withdraw this patch from ${row.host}? Existing copies will remain with other builders.`,
          yes: 'Withdraw patch', no: 'Cancel' }, () => {
          if (this.#area?.id === row.id) this.#endSharing()
          try { this.exchange.queue(row, null, row.id) } catch (error) { this.#flash(String(error)) }
        })
      },
    })
  }

  #armStamp(stamp: Stamp): void {
    this.#stamp = stamp
    if (this.#hint) this.#hint.textContent = `${stamp.width} × ${stamp.height} patch · Tap to place. Choose a brush to cancel.`
  }

  #history(direction: 'undo' | 'redo'): void {
    if (this.#designer.history(direction)) {
      this.#canvasReplaced(true)
      this.#syncArea()
    }
    else this.#flash('Nothing to ' + direction)
  }

  #setTool(tool: Tool): void {
    this.#selecting = false
    this.#sharing = null
    this.#stamp = this.#corner = null
    this.#designer.setTool(tool)
    this.#designer.persist()
    this.#updateToolButtons()
  }

  #updateToolButtons(): void {
    const active = this.#designer.tool
    const group = groupOf(active)
    if (this.#group) this.#group.value = group
    if (this.#theme) this.#theme.value = this.#designer.level.theme ?? 'sandstone'
    if (this.#depth) this.#depth.hidden = group !== 'Finds' && group !== 'Relics'
    this.#designBar?.querySelector('.sol-barrier-needs')?.classList.toggle('sol-hidden', active !== 'barrier')
    for (const [tool, b] of this.#toolButtons) {
      b.classList.toggle('on', tool === active)
      b.setAttribute('aria-pressed', String(tool === active))
      b.classList.toggle('sol-hidden', groupOf(tool) !== group && tool !== 'erase')
      if (tool === active && this.#hint) this.#hint.textContent = b.title
    }
    this.#fit()
  }

  /** The designer's canvas was replaced — sync the chrome to it and remember it. */
  #canvasReplaced(history = false): void {
    if (!history) this.#endSharing()
    this.#setTool(this.#designer.tool)
    if (this.#nameInput) this.#nameInput.value = this.#designer.level.name
    this.#sizeCanvasTo(this.#designer.level)
    this.#renderCreations()
  }

  /** Replacing a canvas with unsaved work asks first, in the overlay; the
   *  draft is sticky, so nothing else ever throws work away. `then` runs once
   *  the canvas may be replaced. */
  #replaceCanvas(then: () => void): void {
    if (!this.#designer.unsaved(loadCreations())) { then(); return }
    this.#ask({ text: `“${this.#designer.level.name}” has unsaved changes. Replace it?`, yes: 'Replace it', no: 'Keep editing' }, then)
  }

  #startBlank(): void {
    this.#designer.newLevel(uniqueCreationName('My Level', loadCreations().map(c => c.level.name)))
    this.#canvasReplaced()
  }

  #designerNew(): void {
    this.#replaceCanvas(() => {
      this.#startBlank()
      this.#flash('new blank level')
    })
  }

  #designerSave(): void {
    const name = (this.#nameInput?.value ?? '').trim() || 'My Level'
    const saved = this.#designer.save(name)
    // Filed — the canvas refreshes so the next creation starts clean. The saved
    // one waits under Creations to be continued or duplicated.
    this.#startBlank()
    this.#flash(`saved “${saved.level.name}” — fresh canvas ready`)
  }

  #designerTest(): void {
    if (!this.trial) this.#setTool(this.#designer.tool)
    this.#closeCreations()
    // Playtest the in-progress level without requiring a save.
    this.#mode = 'play'
    this.#engine = new Engine(cloneLevel(this.#designer.level))
    this.#transition = null
    this.#overShown = false
    this.#levelStartScore = this.#engine.score
    this.#levelStartLives = this.#engine.lives
    this.#syncJuice(this.#engine)
    this.#camInit = false   // snap the room camera to the starting room
    this.#clock.restart()
    this.#hideBanner()
    this.#playBar?.classList.remove('sol-hidden')
    this.#designBar?.classList.add('sol-hidden')
    this.#sizeCanvasToView(this.#designer.level)
    this.#audio.startAmbience({ level: 1 })
    if (this.#levelLabel) this.#levelLabel.textContent = this.trial ? this.#designer.level.name : `${this.#designer.level.name}  (test)`
    if (this.#status) this.#status.textContent = ''
    this.#beginIntro(this.#designer.level.name, this.trial ? 'WAYSTONE' : 'TEST')
  }

  #designerEdit(creation: Creation): void {
    const edit = (): void => {
      this.#designer.edit(creation)
      this.#closeCreations()
      this.#canvasReplaced()
      this.#flash(`editing “${creation.level.name}” — Save files over it`)
    }
    if (creation.id === this.#designer.editingId) edit()
    else this.#replaceCanvas(edit)
  }

  #designerDuplicate(level: LevelDef): void {
    this.#replaceCanvas(() => {
      const name = uniqueCreationName(`${level.name} copy`, loadCreations().map(c => c.level.name))
      this.#designer.duplicate(level, name)
      this.#closeCreations()
      this.#canvasReplaced()
      this.#flash(`duplicated as “${name}” — Save to keep it`)
    })
  }

  /** Hide / show a saved level. Hide first, delete second: the list only puts a
   *  level away; destroying one happens in the delete area, on a hidden one. */
  #designerConceal(creation: Creation, hidden: boolean): void {
    if (hidden) {
      EffectBus.emit('hidden:conceal', {
        sig: creation.id,
        scope: 'solomon-level',
        label: creation.level.name,
        from: "Solomon's Kingdom designer",
        deletable: true,
      })
    } else {
      EffectBus.emit('hidden:reveal', { sig: creation.id })
    }
  }

  #toggleCreations(): void {
    const panel = this.#creationsPanel
    if (!panel) return
    const opening = panel.classList.contains('sol-hidden')
    panel.classList.toggle('sol-hidden', !opening)
    if (opening) { EffectBus.emit('hidden:refresh', {}); this.#renderCreations() }
  }

  #closeCreations(): void { this.#creationsPanel?.classList.add('sol-hidden') }

  /** Saved levels, newest first: continue editing or duplicate each one; hidden
   *  ones wait in the delete area. */
  #renderCreations(): void {
    const panel = this.#creationsPanel
    if (!panel || panel.classList.contains('sol-hidden')) return
    const creations = loadCreations().filter(c => !this.#goneIds.has(c.id)).sort((a, b) => b.savedAt - a.savedAt)
    const shown = creations.filter(c => !this.#hiddenIds.has(c.id))
    const hidden = creations.filter(c => this.#hiddenIds.has(c.id))

    const head = el('div', { class: 'sol-cr-head' })
    head.append(el('b', { text: 'Your creations' }), btn('✕', () => this.#closeCreations(), 'Close'))
    const list = el('div', { class: 'sol-cr-list' })
    if (!shown.length) list.append(el('div', { class: 'sol-cr-empty', text: 'Nothing saved yet — Save files the canvas here.' }))
    for (const c of shown) {
      list.append(this.#creationRow(c, [
        btn('Edit', () => this.#designerEdit(c), 'Continue editing — Save files over it'),
        btn('Duplicate', () => this.#designerDuplicate(c.level), 'Start a new level from a copy'),
        btn('Hide', () => this.#designerConceal(c, true), 'Put away — it waits in the delete area'),
      ]))
    }
    panel.replaceChildren(head, list)

    if (hidden.length) {
      panel.append(this.#fold('hidden', `Delete area (${hidden.length})`, hidden.map(c => this.#creationRow(c, [
        btn('Show', () => this.#designerConceal(c, false), 'Put it back in the list'),
        btn('Delete', () => EffectBus.emit('hidden:delete', { sig: c.id }), 'Forget this saved level on this device'),
      ]))))
    }
  }

  #creationRow(c: Creation, actions: HTMLElement[]): HTMLElement {
    const current = c.id === this.#designer.editingId
    const row = el('div', { class: current ? 'sol-cr-row on' : 'sol-cr-row' })
    const info = el('div', { class: 'sol-cr-info' })
    const when = c.savedAt ? new Date(c.savedAt).toLocaleString() : 'saved earlier'
    info.append(
      el('span', { class: 'sol-cr-name', text: c.level.name }),
      el('span', { class: 'sol-cr-meta', text: `${c.level.cols}×${c.level.rows} · ${when}${current ? ' · on the canvas' : ''}` }),
    )
    row.append(info, ...actions)
    return row
  }

  /** A fold whose open state survives the panel re-rendering under it. */
  #fold(key: 'hidden', title: string, rows: HTMLElement[]): HTMLElement {
    const fold = el('details', { class: 'sol-cr-fold' }) as HTMLDetailsElement
    fold.open = this.#foldOpen[key]
    fold.addEventListener('toggle', () => { this.#foldOpen[key] = fold.open })
    fold.append(el('summary', { text: title }), ...rows)
    return fold
  }

  #designerExport(): void {
    const json = this.#designer.exportJson()
    try {
      void navigator.clipboard?.writeText(json)
      this.#flash('level JSON copied to clipboard')
    } catch { this.#flash('copy failed — see console'); console.log(json) }
  }

  #designerImport(): void {
    this.#replaceCanvas(() => this.#ask({ text: 'Paste a level’s JSON here.', yes: 'Import', no: 'Cancel', field: 'Level JSON' }, text => {
      if (!text.trim()) return
      if (this.#designer.importJson(text)) {
        this.#canvasReplaced()
        this.#flash('level imported — Save to keep it')
      } else this.#flash('import failed — invalid JSON')
    }))
  }

  // ── room clear → tally → the test again ──────────────────

  /** The room under test is cleared. Compute the score gain + bonuses and open
   *  the tally interlude; the test then plays again. */
  #beginClear(): void {
    const eng = this.#engine
    if (!eng || this.#transition) return
    const levelScore = Math.max(0, eng.score - this.#levelStartScore)
    const timeBonus = Math.round(eng.life) // life left at the door → time bonus
    const bonus = eng.lives >= this.#levelStartLives ? PERFECT_BONUS : 0
    this.#transition = {
      t: 0, levelScore, timeBonus, bonus, baseScore: this.#levelStartScore,
      prev: eng,
    }
    this.#tallyTick = 0
    this.#sfx('clear')
    this.#hideBanner()
  }

  /** Count the tally up; when it finishes, the test plays again. */
  #stepTransition(dt: number): void {
    const tr = this.#transition
    if (!tr) return
    tr.t += dt
    // count-up ticks while the numbers roll, one ding when they settle
    const step = Math.floor(tr.t * 16)
    if (tr.t < TALLY_MS * 0.94 && step !== this.#tallyTick) { this.#tallyTick = step; this.#sfx('tick') }
    else if (tr.t >= TALLY_MS * 0.94 && this.#tallyTick >= 0) { this.#tallyTick = -1; this.#sfx('ding') }
    if (tr.t < TALLY_MS) return
    if (this.trial) {
      this.#showCanvas()
      return
    }
    this.#transition = null
    this.#designerTest()
  }

  /** Draw the cleared room (camera-framed) under the score tally. */
  #drawTransition(r: Renderer, view: { w: number; h: number }): void {
    const tr = this.#transition
    const ctx = this.#ctx
    if (!tr || !ctx) return
    // hold on the room Wren cleared in (the camera is already settled there). The
    // loop set the base scale transform; we compose the camera translate on top.
    ctx.save(); ctx.translate(-this.#cam.x, -this.#cam.y); r.drawWorld(tr.prev, this.#time); ctx.restore()
    r.drawHud(tr.prev, this.#time, view.w, view.h)
    this.#drawTally(ctx, { w: view.w, h: view.h }, tr)
  }

  /** The score add-up overlay: level gain counts up first, then any perfect
   *  bonus, with the running total ticking alongside. Drawn in world units. */
  #drawTally(ctx: CanvasRenderingContext2D, dims: { w: number; h: number }, tr: Transition): void {
    const { w, h } = dims
    const cx = w / 2
    const p = Math.min(1, tr.t / TALLY_MS)
    // Count the lines in sequence: level score, then the time bonus, then any
    // perfect-clear bonus — each ticking up as its window opens.
    const clamp = (a: number, b: number) => Math.max(0, Math.min(1, (p - a) / b))
    const levelP = clamp(0, 0.40)
    const timeP = clamp(0.36, 0.30)
    const bonusP = tr.bonus > 0 ? clamp(0.68, 0.26) : 0
    const shownLevel = Math.round(tr.levelScore * levelP)
    const shownTime = Math.round(tr.timeBonus * timeP)
    const shownBonus = Math.round(tr.bonus * bonusP)
    const shownTotal = tr.baseScore + shownLevel + shownTime + shownBonus
    const font = (size: number, weight = 700) =>
      `${weight} ${Math.round(size)}px "Segoe UI", system-ui, sans-serif`

    ctx.save()
    ctx.fillStyle = 'rgba(6,4,14,0.62)'
    ctx.fillRect(0, 0, w, h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.fillStyle = '#ffd24d'
    ctx.font = font(h * 0.10, 800)
    ctx.fillText('ROOM CLEAR', cx, h * 0.26)

    ctx.fillStyle = '#ffffff'
    ctx.font = font(h * 0.05)
    ctx.fillText(`Score  +${shownLevel}`, cx, h * 0.42)

    ctx.fillStyle = timeP > 0 ? '#9ee0ff' : 'rgba(158,224,255,0.28)'
    ctx.fillText(`Time Bonus  +${shownTime}`, cx, h * 0.52)

    if (tr.bonus > 0) {
      ctx.fillStyle = bonusP > 0 ? '#ffd76a' : 'rgba(255,215,106,0.28)'
      ctx.fillText(`Perfect Bonus  +${shownBonus}`, cx, h * 0.62)
    }

    ctx.fillStyle = '#cfd2ff'
    ctx.font = font(h * 0.06, 800)
    ctx.fillText(`✦ ${shownTotal}`, cx, h * 0.74)
    ctx.restore()
  }

  // ── banners + status ─────────────────────────────────────

  #showGameOver(): void {
    this.#sfx('gameover')
    const score = this.#engine?.score ?? 0
    this.#showBanner('Game Over', `✦ ${score}`, [
      { label: this.trial ? 'Retry' : '↻ Test again', fn: () => this.#designerTest() },
      { label: this.trial ? 'Return' : '✎ Edit', fn: () => this.#showCanvas() },
    ])
  }

  #showBanner(title: string, sub: string, actions: { label: string; fn: () => void }[]): void {
    const b = this.#banner
    if (!b) return
    b.innerHTML = ''
    b.appendChild(el('div', { class: 'sol-banner-title', text: title }))
    b.appendChild(el('div', { class: 'sol-banner-sub', text: sub }))
    const row = el('div', { class: 'sol-banner-actions' })
    for (const a of actions) {
      const btn = el('button', { class: 'sol-btn sol-btn-lg', text: a.label }) as HTMLButtonElement
      btn.onclick = a.fn
      row.appendChild(btn)
    }
    b.appendChild(row)
    b.classList.remove('sol-hidden')
  }

  #hideBanner(): void { this.#banner?.classList.add('sol-hidden') }

  #flashTimer = 0
  #flash(msg: string): void {
    if (!this.#status) return
    this.#status.textContent = msg
    if (this.#flashTimer) clearTimeout(this.#flashTimer)
    this.#flashTimer = window.setTimeout(() => { if (this.#status) this.#status.textContent = '' }, 2600)
  }

  // ── styles ───────────────────────────────────────────────

  #injectStyles(): void {
    if (document.getElementById(STYLE_ID)) return
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)
  }
}

// ── tiny DOM helpers ───────────────────────────────────────

function el(tag: string, props: { class?: string; text?: string; title?: string; placeholder?: string } = {}): HTMLElement {
  const e = document.createElement(tag)
  if (props.class) e.className = props.class
  if (props.text != null) e.textContent = props.text
  if (props.title) e.title = props.title
  if (props.placeholder) (e as HTMLInputElement).placeholder = props.placeholder
  return e
}

function btn(text: string, onClick: () => void, title?: string): HTMLButtonElement {
  const b = el('button', { class: 'sol-btn', text, title }) as HTMLButtonElement
  b.onclick = onClick
  return b
}

const CSS = `
.sol-overlay{position:fixed;inset:0;display:flex;flex-direction:column;
  background:radial-gradient(120% 120% at 50% 0%,#1c1233 0%,#0a0716 60%,#050309 100%);
  font-family:'Segoe UI',system-ui,sans-serif;color:#e7e3ff;user-select:none;
  animation:sol-in .18s ease both}
@keyframes sol-in{from{opacity:0}to{opacity:1}}
.sol-bar{display:flex;align-items:center;gap:.6rem;padding:.45rem .7rem;
  background:rgba(10,7,22,.7);border-bottom:1px solid rgba(126,182,214,.25);flex-wrap:wrap}
.sol-logo{font-weight:700;letter-spacing:.04em;color:#ffd24d;white-space:nowrap}
.sol-ctl{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}
.sol-level-label{min-width:9rem;text-align:center;font-size:.85rem;color:#cfd2ff}
.sol-btn{background:rgba(126,182,214,.12);border:1px solid rgba(126,182,214,.3);
  color:#dfe7ff;padding:.22rem .6rem;border-radius:4px;cursor:pointer;font-size:.82rem}
.sol-btn:hover{background:rgba(126,182,214,.26)}
.sol-btn-lg{padding:.5rem 1.1rem;font-size:.95rem}
.sol-pad{display:none;touch-action:none}
@media (pointer:coarse),(max-width:700px){
  .sol-overlay:has(.sol-workshop.sol-hidden) .sol-pad{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;padding:8px}
  .sol-pad button{min-height:44px;touch-action:none}
  .sol-overlay:has(.sol-workshop.sol-hidden) .sol-help{display:none}
  .sol-bar .sol-status:not(:empty){order:5;flex-basis:100%}
  .sol-overlay:has(.sol-workshop.sol-hidden) .sol-logo{display:none}
  .sol-play-label,.sol-level-label{max-width:11rem;min-width:0;font-size:.74rem}
  .sol-bar{gap:.28rem}
  .sol-pad button:active{background:#33585d;border-color:#97edda}
}
.sol-community{color:#99f5d7;border-color:#3d9a86}
.sol-workshop>.sol-actions .sol-community{font-weight:700}
.sol-patch-panel{display:flex;flex-direction:column;gap:.6rem;max-height:88vh;overflow:auto;width:min(48rem,92vw);padding:1rem;
  box-sizing:border-box;background:#16152d;color:#e7e3ff;border:1px solid #60578c;border-radius:12px;box-shadow:0 12px 48px #050414}
.sol-patch-panel strong{margin-right:auto;color:#ffe3a3}
.sol-patch-panel p,.sol-patch-panel span{margin:0;font-size:.85rem;color:#bcd9ed;overflow-wrap:anywhere}
.sol-patch-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(12rem,1fr));gap:.5rem;overflow:auto}
.sol-patch-list article{padding:.6rem;border:1px solid #464262;border-radius:.5rem;background:#22213f;overflow-wrap:anywhere}
.sol-patch-list canvas{display:block;margin:0 auto .5rem;background:#121226;border-radius:6px}
.sol-patch-list strong,.sol-patch-list small{display:block;font-size:.82rem;margin:0 0 .4rem}
.sol-patch-list small{color:#99ddcf}
.sol-patch-list button{margin-right:.3rem}
.sol-workshop{background:#14122b;padding:.45rem .8rem;max-height:34vh;overflow:auto;border-bottom:1px solid #393354}
.sol-workshop select{border:1px solid #524d72;border-radius:6px;background:#252440;color:#f3eeff;padding:.35rem;font:inherit;font-size:.82rem}
.sol-actions,.sol-palette{display:flex;align-items:center;flex-wrap:wrap;gap:.25rem}
.sol-actions{width:100%;padding-top:.35rem;border-top:1px solid #302c4e}
.sol-brush-hint{color:#97edda;font-size:.82rem;flex:1;min-width:11rem;padding-left:.4rem}
.sol-workshop button:focus-visible{outline:2px solid #ffd476}
.sol-workshop .sol-btn{min-height:2rem}
.sol-canvas{touch-action:none}
.sol-status{flex:1;font-size:.86rem;color:#ffe2a1}
.sol-tool{width:2rem;height:2rem;display:flex;align-items:center;justify-content:center;
  background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.15);border-radius:4px;
  color:#fff;cursor:pointer;font-size:1rem;line-height:1}
.sol-tool.on{background:rgba(120,220,255,.3);border-color:rgba(120,220,255,.8);box-shadow:0 0 8px rgba(120,220,255,.5)}
.sol-name{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.2);
  color:#fff;border-radius:4px;padding:.25rem .5rem;width:9rem;font-size:.82rem}
.sol-barrier-needs{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.2);
  color:#fff;border-radius:4px;padding:.2rem .35rem;font-size:.78rem}
.sol-creations{position:absolute;top:12px;right:12px;bottom:12px;width:min(27rem,calc(100% - 24px));
  overflow:auto;display:flex;flex-direction:column;gap:.45rem;padding:.6rem;border-radius:4px;
  background:rgba(10,7,22,.95);border:1px solid rgba(126,182,214,.3);box-shadow:0 12px 40px rgba(0,0,0,.55)}
.sol-cr-head{display:flex;align-items:center;justify-content:space-between;color:#ffd24d}
.sol-cr-list{display:flex;flex-direction:column;gap:.3rem}
.sol-cr-row{display:flex;align-items:center;gap:.3rem;padding:.3rem .4rem;border-radius:4px;background:rgba(255,255,255,.04)}
.sol-cr-row.on{box-shadow:inset 0 0 0 1px rgba(120,220,255,.6)}
.sol-cr-info{flex:1;min-width:0;display:flex;flex-direction:column}
.sol-cr-name{font-size:.85rem;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sol-cr-meta{font-size:.72rem;color:#9c98c4}
.sol-cr-empty{font-size:.8rem;color:#9c98c4;padding:.4rem}
.sol-cr-fold summary{cursor:pointer;font-size:.8rem;color:#cfd2ff;padding:.25rem 0}
.sol-cr-fold .sol-cr-row{margin-top:.3rem}
.sol-status{margin-left:auto;font-size:.8rem;color:#9ad9b0;min-height:1em}
.sol-close{width:2rem;height:2rem;border-radius:50%;border:none;cursor:pointer;
  background:rgba(255,80,80,.18);color:#ff9a9a;font-size:1rem}
.sol-close:hover{background:rgba(255,80,80,.34);color:#fff}
.sol-stage{flex:1;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden;padding:12px}
.sol-canvas{image-rendering:auto;border-radius:4px;
  box-shadow:0 12px 48px rgba(0,0,0,.6),0 0 0 1px rgba(126,182,214,.2);background:#070512}
.sol-banner{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;
  justify-content:center;gap:.7rem;background:rgba(6,4,14,.78);backdrop-filter:blur(2px)}
.sol-banner-title{font-size:2.2rem;font-weight:800;color:#ffd24d;text-shadow:0 2px 18px rgba(255,180,40,.5)}
.sol-banner-sub{font-size:1.1rem;color:#cfd2ff}
.sol-banner-actions{display:flex;gap:.6rem;margin-top:.4rem}
.sol-help{padding:.4rem .8rem;text-align:center;font-size:.78rem;color:#9c98c4;
  background:rgba(10,7,22,.6);border-top:1px solid rgba(126,182,214,.15)}
.sol-help b{color:#dfe7ff}
.sol-hidden{display:none!important}
.sol-ask{position:absolute;inset:0;z-index:5;display:grid;place-items:center;padding:12px;background:rgba(6,4,14,.72)}
.sol-ask-card{width:min(100%,30rem);display:flex;flex-direction:column;gap:.6rem;padding:1rem;border:1px solid rgba(126,182,214,.35);
  border-radius:4px;background:rgba(14,10,30,.97);box-shadow:0 12px 40px rgba(0,0,0,.55)}
.sol-ask-text{margin:0;font-size:.9rem;color:#e7e3ff}
.sol-ask-field{min-height:8rem;resize:vertical;padding:.4rem;border:1px solid rgba(255,255,255,.2);border-radius:4px;
  background:rgba(255,255,255,.06);color:#fff;font:.78rem/1.4 ui-monospace,monospace;user-select:text}
.sol-ask-actions{display:flex;gap:.4rem;justify-content:flex-end}
.sol-ask button:focus-visible{outline:2px solid #ffd24d;outline-offset:2px}
.sol-overlay>.sol-look{position:absolute;inset:0;z-index:70;display:block;overflow:auto;background:rgba(5,3,9,.95)}
`
