// revolucionstyle.com/decor/decor-stage.ts
//
// THE FRAME a decoration is shown in.
//
// It owns the renderer, the room light, the camera and where each artifact
// sits. It knows nothing about any artifact's insides (decor.ts): one cigar
// in a strip above a journal entry and a dozen decorations gathered on the
// whole screen are the same stage, given one artifact or many.
//
// ONE ROOM, MANY SPOTS. The camera stands still, straight on. Each artifact
// is given a SPOT on the surface (where its middle goes and how wide it is
// drawn, in CSS pixels) and is turned on its own: a small cigar beside a
// header and a tall scroll under it are one scene, lit by one lamp. Whoever
// mounts the stage hands out the spots; an artifact nobody placed is given
// its share of the surface.
//
// Hands: an artifact that is PORTABLE is carried by a drag and set down on
// whatever it is let go over (`onDrop`), then goes home. Otherwise: drag an
// artifact to turn it, the wheel (or a pinch) over it brings
// it closer. A press that did not drag is handed to the artifact it landed
// on, and what the artifact asks back (decor.ts `DecorAsk`) is passed on.
//
// Pixi's 3D joins a renderer when the renderer is made, so the stage makes
// its own small application and never draws on the hive's.
//
// A STILL (`debug.frame`) is taken of a SECOND CAST, never of the one on
// show. What stands in the room has lived through whatever frames this
// machine gave it and whatever a hand did to it, and none of that can be run
// again. So the same artifacts are made a second time, stood on the same
// spots in a second room lit the same way, handed the same words, stepped
// from their first frame to the time asked for at a fixed sixtieth of a
// second, drawn once, and let go, room and all. The same time asked twice is
// the same picture, byte for byte. The cast on show is never stepped, written
// on or moved for it: its room is only out of sight for the one draw, and the
// surface is drawn back as it was before the still returns.

import * as PIXI from 'pixi.js'
import type * as P from '@pixi/3d'
import { bridgeNoEvalPixi } from '../../presentation/tiles/pixi3d-no-eval.js'
import type { DecorArtifact, DecorAsk, DecorContext, DecorInstance } from './decor.js'

type Pixi3D = typeof import('@pixi/3d')

export type DecorStageResult =
  | { ok: true; stage: DecorStage }
  | { ok: false; reason: 'webgl' | 'renderer' }

const FOV = 32
/** How far back the camera stands. Only the ratio to a spot matters. */
const BACK = 100
const PITCH_LIMIT = 1.35
/** A press that travels less than this is a press, not a turn. */
const TAP_REACH = 6
/** The steps in a second that a still is reached by: what a good screen draws. */
const STILL_RATE = 60

/** Where an artifact is drawn: its middle, and how wide, in CSS pixels. */
export interface DecorSpot {
  readonly x: number
  readonly y: number
  readonly width: number
}

/** One step of a scene's clock: `seconds` gone since the step before, and
 *  the `time` it lands on. */
export interface DecorStep {
  readonly seconds: number
  readonly time: number
}

/**
 * The steps a still at scene time `at` is reached by: the frame a scene opens
 * on (time 0, no time gone), then a sixtieth of a second at a time, the last
 * step cut short so it lands on `at` exactly. It reads no clock, so the same
 * `at` is always the same steps. A time that is no time (below zero, or not a
 * number) is the opening frame.
 */
export function* stillSteps(at = 0): Generator<DecorStep, void, void> {
  const end = Number.isFinite(at) && at > 0 ? at : 0
  yield { seconds: 0, time: 0 }
  const whole = Math.floor(end * STILL_RATE + 1e-9)
  for (let step = 1; step <= whole; step++) yield { seconds: 1 / STILL_RATE, time: step / STILL_RATE }
  const over = end - whole / STILL_RATE
  if (over > 1e-9) yield { seconds: over, time: end }
}

/** What a harness may ask of a stage. Nothing in the scene calls it. */
export interface DecorStageDebug {
  /**
   * One frame of the scene as it stands at scene time `at` (seconds since its
   * first frame; left out, the first frame), as a PNG data URL of the canvas.
   * It shows the scene as it was arranged (spots, words, what is held to the
   * front) and never what a hand did since (a turn, a pinch, a carry, a
   * press): those are not a matter of the time asked for. The running scene
   * is left as it was: its clock, its artifacts, and what the surface shows.
   */
  frame(at?: number): string
}

/** One artifact standing in the room. */
interface Seated {
  readonly name: string
  /** What it was made from, so a still can make it again. */
  readonly artifact: DecorArtifact
  readonly made: DecorInstance
  /** Tips it toward the viewer (pitch), carries its place and size. */
  readonly tilt: P.Container3D
  /** Turns it about its own upright (yaw). */
  readonly turn: P.Container3D
  spot: DecorSpot | null
  /** The words it was last handed, and the invitation that still stands. */
  said: { readonly words: string; readonly invitation: string | undefined } | null
  yaw: number
  pitch: number
  toYaw: number
  toPitch: number
  close: number
  toClose: number
  /** Until someone takes hold of it, it sways on its own. */
  touched: boolean
  /** Held facing the front, as while it is written on. */
  still: boolean
  /** How far it has been carried from its spot, in CSS pixels. */
  carry: { x: number; y: number }
  carried: boolean
}

export class DecorStage {
  readonly #host: HTMLElement
  readonly #app: PIXI.Application
  readonly #canvas: HTMLCanvasElement
  readonly #lib: Pixi3D
  /** What every artifact is lent to make itself with. */
  readonly #context: DecorContext
  readonly #view: P.View3D
  readonly #seated: Seated[] = []
  readonly #observer: ResizeObserver | null

  /** What an artifact asked for when pressed. */
  onAsk: ((name: string, ask: DecorAsk) => void) | null = null
  /** A carried artifact was let go: over which artifact (if any), and where
   *  on the surface. */
  onDrop: ((carried: string, onto: string | null, at: { x: number; y: number }) => void) | null = null

  /** For a harness that takes stills. Nothing in the scene calls it. */
  readonly debug: DecorStageDebug = { frame: (at = 0) => this.#still(at) }

  #pointers = new Map<number, { x: number; y: number }>()
  #press: { x: number; y: number; moved: boolean } | null = null
  #held: Seated | null = null
  #pinch = 0

  #raf = 0
  #last = 0
  #time = 0
  /** Whether the scene has drawn a frame of its own yet. */
  #drawn = false
  #disposed = false

  static async create(lib: Pixi3D, host: HTMLElement, artifacts: readonly DecorArtifact[]): Promise<DecorStageResult> {
    let probe: WebGL2RenderingContext | null = null
    try { probe = document.createElement('canvas').getContext('webgl2') } catch { probe = null }
    if (!probe) return { ok: false, reason: 'webgl' }
    // A Pixi that may not eval needs the 3D package's uniform parsers handed
    // to it as functions before the first draw (pixi3d-no-eval.ts).
    if (bridgeNoEvalPixi(PIXI) === 'unknown-parser') return { ok: false, reason: 'renderer' }
    try { probe.getExtension('WEBGL_lose_context')?.loseContext() } catch { /* not supported */ }

    const app = new PIXI.Application()
    try {
      await app.init({
        preference: 'webgl',
        width: Math.max(1, host.clientWidth),
        height: Math.max(1, host.clientHeight),
        resolution: Math.min(2, window.devicePixelRatio || 1),
        autoDensity: true,
        antialias: true,
        backgroundAlpha: 0,
        autoStart: false,
        sharedTicker: false,
      })
      return { ok: true, stage: new DecorStage(lib, host, app, artifacts) }
    } catch (error) {
      console.warn('[decor-stage] the 3D stage could not be made:', error)
      try { app.destroy(true, { children: true }) } catch { /* never initialised */ }
      return { ok: false, reason: 'renderer' }
    }
  }

  constructor(lib: Pixi3D, host: HTMLElement, app: PIXI.Application, artifacts: readonly DecorArtifact[]) {
    this.#host = host
    this.#app = app
    this.#lib = lib
    this.#context = { pixi: PIXI, p3d: lib }
    this.#canvas = app.canvas
    this.#canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab'
    host.appendChild(this.#canvas)

    this.#view = this.#room()
    for (const artifact of artifacts) {
      const seat = this.#seat(artifact, this.#view)
      if (seat) this.#seated.push(seat)
    }

    this.#canvas.addEventListener('pointerdown', this.#down)
    this.#canvas.addEventListener('pointermove', this.#move)
    this.#canvas.addEventListener('pointerup', this.#up)
    this.#canvas.addEventListener('pointercancel', this.#cancel)
    this.#canvas.addEventListener('wheel', this.#wheel, { passive: false })
    document.addEventListener('visibilitychange', this.#visibility)
    this.#observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#resize()) : null
    this.#observer?.observe(host)
    this.#resize()
    this.#raf = requestAnimationFrame(this.#frame)
  }

  /** How many artifacts came up. A frame with none should not stay open. */
  get count(): number {
    return this.#seated.length
  }

  /** The artifacts that came up, by the word each is asked for. */
  get names(): string[] {
    return this.#seated.map(seat => seat.name)
  }

  /** The room an artifact takes, so a spot can be cut to its shape. */
  shape(name: string): { x: number; y: number; z: number } | null {
    const made = this.#named(name)?.made
    return made ? { ...made.extent } : null
  }

  /** Whether an artifact is one that is carried about. */
  portable(name: string): boolean {
    return !!this.#named(name)?.made.portable
  }

  /** Where on itself an artifact is written, as a part of its extent. */
  page(name: string): DecorInstance['page'] | null {
    return this.#named(name)?.made.page ?? null
  }

  /** Give an artifact its spot: where its middle goes on the surface and how
   *  wide it is drawn, in CSS pixels. */
  spot(name: string, spot: DecorSpot): void {
    const seat = this.#named(name)
    if (seat) seat.spot = { x: spot.x, y: spot.y, width: Math.max(1, spot.width) }
  }

  /** Hand an artifact its words. */
  write(name: string, words: string, invitation?: string): void {
    const seat = this.#named(name)
    if (!seat) return
    // An invitation left out leaves the one already standing, as an artifact
    // that is written on keeps it; a still hands its second cast both.
    seat.said = { words, invitation: invitation ?? seat.said?.invitation }
    seat.made.write?.(words, invitation)
  }

  /** Hold an artifact facing the front (while it is written on), or let it go. */
  still(name: string, held: boolean): void {
    const seat = this.#named(name)
    if (seat) seat.still = held
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    cancelAnimationFrame(this.#raf)
    this.#observer?.disconnect()
    document.removeEventListener('visibilitychange', this.#visibility)
    for (const seat of this.#seated) {
      try { seat.made.dispose() } catch (error) { console.warn('[decor-stage] an artifact did not let go cleanly:', error) }
    }
    this.#seated.length = 0
    this.#canvas.remove()
    try { this.#app.destroy(true, { children: true }) } catch { /* already gone */ }
  }

  #named(name: string): Seated | undefined {
    return this.#seated.find(seat => seat.name === name)
  }

  /** A room on the surface: the view artifacts stand in, where its camera
   *  stands, and its light. The room on show and the room of a still are
   *  both made here, so they cannot come to be lit differently. */
  #room(): P.View3D {
    const lib = this.#lib
    // A dim lounge: a little warm air everywhere, one warm lamp from the
    // front, one cool edge from behind so dark leaf separates from dark room.
    const view = new lib.View3D({
      autoResize: true,
      toneMapping: 'aces',
      exposure: 1.15,
      environment: { skyColor: 0xffe2c4, groundColor: 0x2a1c14, intensity: 0.42 },
    })
    this.#app.stage.addChild(view)
    const camera = view.camera
    camera.fov = FOV
    camera.near = 1
    camera.far = BACK * 4
    camera.position.set(0, 0, BACK)
    camera.lookAt({ x: 0, y: 0, z: 0 })

    const lamp = new lib.DirectionalLight({ color: 0xfff0dc, intensity: 3.1, castShadow: false, parent: view.root })
    lamp.position.set(-8, 14, 16)
    lamp.lookAt({ x: 0, y: 0, z: 0 })
    const edge = new lib.DirectionalLight({ color: 0xa8c4ff, intensity: 1.5, castShadow: false, parent: view.root })
    edge.position.set(10, 6, -16)
    edge.lookAt({ x: 0, y: 0, z: 0 })
    return view
  }

  /** Make one artifact and stand it in a room, turned the way it rests. */
  #seat(artifact: DecorArtifact, room: P.View3D): Seated | null {
    let made: DecorInstance
    try { made = artifact.make(this.#context) }
    catch (error) { console.warn(`[decor-stage] ${artifact.name} could not be made:`, error); return null }
    const tilt = new this.#lib.Container3D({ parent: room.root })
    const turn = new this.#lib.Container3D({ parent: tilt })
    turn.addChild(made.node)
    const yaw = made.rest?.yaw ?? 0, pitch = made.rest?.pitch ?? 0
    return {
      name: artifact.name, artifact, made, tilt, turn, spot: null, said: null,
      yaw, pitch, toYaw: yaw, toPitch: pitch, close: 1, toClose: 1,
      touched: false, still: false, carry: { x: 0, y: 0 }, carried: false,
    }
  }

  // ── places ───────────────────────────────────────────────────────────

  #resize(): void {
    const width = Math.max(1, this.#host.clientWidth), height = Math.max(1, this.#host.clientHeight)
    this.#app.renderer.resize(width, height)
  }

  /** The spot of an artifact nobody placed: its share of the surface, side
   *  by side, as large as fits. */
  #share(seats: readonly Seated[], index: number): DecorSpot {
    const width = Math.max(1, this.#host.clientWidth), height = Math.max(1, this.#host.clientHeight)
    const unplaced = seats.filter(seat => !seat.spot)
    const column = width / Math.max(1, unplaced.length)
    const seat = seats[index]
    const at = unplaced.indexOf(seat)
    const { x, y } = seat.made.extent
    return { x: column * (at + 0.5), y: height / 2, width: Math.min(column * 0.8, height * 0.8 * (x / y)) }
  }

  /** Stand every artifact of a cast on its spot, turned as it is turned now. */
  #place(seats: readonly Seated[]): void {
    const width = Math.max(1, this.#host.clientWidth), height = Math.max(1, this.#host.clientHeight)
    // World units to one CSS pixel, on the plane the artifacts stand on.
    const unit = (2 * BACK * Math.tan((FOV * Math.PI) / 360)) / height
    seats.forEach((seat, index) => {
      const spot = seat.spot ?? this.#share(seats, index)
      const size = ((spot.width * unit) / seat.made.extent.x) * seat.close
      // In the hand it is lifted off the table and held a little larger.
      const lift = seat.carried ? 1.25 : 1
      seat.tilt.position.set(
        (spot.x + seat.carry.x - width / 2) * unit,
        (height / 2 - spot.y - seat.carry.y) * unit,
        seat.carried ? 6 : 0,
      )
      seat.tilt.scale.set(size * lift, size * lift, size * lift)
      seat.tilt.rotation.x = seat.pitch
      seat.turn.rotation.y = -seat.yaw
    })
  }

  // ── the frame loop ───────────────────────────────────────────────────

  readonly #frame = (now: number): void => {
    if (this.#disposed) return
    this.#raf = requestAnimationFrame(this.#frame)
    // Taken out of the page: the frame that mounted it is gone.
    if (!this.#canvas.isConnected) { this.dispose(); return }
    const seconds = this.#last ? Math.min(0.1, (now - this.#last) / 1000) : 0
    this.#last = now
    this.#time += seconds

    this.#step(this.#seated, seconds, this.#time)
    this.#app.render()
    this.#drawn = true
  }

  /** One step of a cast: each artifact eases toward how it is to stand, is
   *  stood there, and steps its own motion. The cast on show and the second
   *  cast of a still are stepped by this and nothing else, so a still cannot
   *  come to look unlike the scene. */
  #step(seats: readonly Seated[], seconds: number, time: number): void {
    const ease = 1 - Math.exp(-seconds * 9)
    for (const seat of seats) {
      const rest = seat.made.rest
      let toYaw = seat.toYaw, toPitch = seat.toPitch
      if (seat.still) { toYaw = 0; toPitch = 0 }
      else if (!seat.touched) toYaw = (rest?.yaw ?? 0) + Math.sin(time * 0.16) * (rest?.sway ?? 0)
      seat.yaw += (toYaw - seat.yaw) * ease
      seat.pitch += (toPitch - seat.pitch) * ease
      seat.close += (seat.toClose - seat.close) * ease
      // Let go, it slides home.
      if (!seat.carried) { seat.carry.x -= seat.carry.x * ease; seat.carry.y -= seat.carry.y * ease }
    }
    this.#place(seats)

    for (const seat of seats) seat.made.update(seconds, time)
  }

  readonly #visibility = (): void => {
    // A hidden tab gets no frames; do not let the gap arrive as one long step.
    this.#last = 0
  }

  // ── a still ──────────────────────────────────────────────────────────

  /** One frame at scene time `at`, as a PNG data URL (see the head of this
   *  file, and `DecorStageDebug.frame`). */
  #still(at: number): string {
    if (this.#disposed) throw new Error('[decor-stage] no still: the stage is gone')
    // The second cast stands in a second room, not in the one on show. A
    // view draws from lists it keeps and edits between frames, so how a
    // guest in the room on show was drawn on its one frame would rest on
    // what that room had drawn before. A room made for the one draw has no
    // before, and letting it go takes nothing from the room on show.
    const room = this.#room()
    const cast: Seated[] = []
    this.#view.visible = false
    try {
      for (const shown of this.#seated) {
        const seat = this.#seat(shown.artifact, room)
        if (!seat) continue
        cast.push(seat)
        seat.spot = shown.spot
        seat.still = shown.still
        if (shown.said) seat.made.write?.(shown.said.words, shown.said.invitation)
      }
      for (const { seconds, time } of stillSteps(at)) this.#step(cast, seconds, time)
      this.#app.render()
      return this.#canvas.toDataURL('image/png')
    } finally {
      for (const seat of cast) {
        try { seat.made.dispose() } catch (error) { console.warn('[decor-stage] an artifact did not let go cleanly:', error) }
      }
      room.destroy({ children: true })
      // The surface goes back to what it showed: bare before the scene's own
      // first frame, the scene as it stands after. Nothing is stepped, and
      // the loop's clock is not touched: the time a still took reaches the
      // scene as any stall does, as one short step.
      this.#view.visible = this.#drawn
      try { this.#app.render() }
      finally { this.#view.visible = true }
    }
  }

  // ── hands ────────────────────────────────────────────────────────────

  /** The artifact under a point of the surface; alone in the room, it is
   *  the one meant wherever the hand lands. */
  #under(x: number, y: number): { seat: Seated; part: P.Container3D | null } | null {
    const hit = this.#view.raycast({ x, y })
    const part = (hit?.target ?? null) as P.Container3D | null
    for (const seat of this.#seated) {
      for (let at: P.Container3D | null = part; at; at = at.parent as P.Container3D | null) {
        if (at === seat.made.node) return { seat, part }
      }
    }
    return this.#seated.length === 1 ? { seat: this.#seated[0], part: null } : null
  }

  /** The standing artifact whose spot a point of the surface falls in:
   *  what a carried one is set down on. */
  #over(x: number, y: number, except: Seated): Seated | null {
    for (const seat of this.#seated) {
      if (seat === except || seat.made.portable || !seat.spot) continue
      const tall = seat.spot.width * (seat.made.extent.y / seat.made.extent.x)
      if (Math.abs(x - seat.spot.x) <= seat.spot.width / 2 && Math.abs(y - seat.spot.y) <= tall / 2) return seat
    }
    return null
  }

  #local(event: { clientX: number; clientY: number }): { x: number; y: number } {
    const box = this.#canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  readonly #down = (event: PointerEvent): void => {
    this.#canvas.setPointerCapture(event.pointerId)
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (this.#pointers.size === 1) {
      this.#press = { x: event.clientX, y: event.clientY, moved: false }
      const at = this.#local(event)
      this.#held = this.#under(at.x, at.y)?.seat ?? null
    } else this.#press = null
    this.#pinch = this.#spread()
    this.#canvas.style.cursor = 'grabbing'
  }

  readonly #move = (event: PointerEvent): void => {
    const held = this.#pointers.get(event.pointerId)
    if (!held) return
    const dx = event.clientX - held.x, dy = event.clientY - held.y
    held.x = event.clientX
    held.y = event.clientY

    if (this.#pointers.size >= 2) {
      const spread = this.#spread()
      if (this.#pinch > 0 && spread > 0) this.#closer(this.#held, this.#pinch / spread)
      this.#pinch = spread
      return
    }
    const press = this.#press
    if (press && !press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) < TAP_REACH) return
    if (press) press.moved = true
    const seat = this.#held
    if (!seat || seat.still) return
    if (seat.made.portable) {
      seat.carried = true
      seat.carry.x += dx
      seat.carry.y += dy
      return
    }
    seat.touched = true
    seat.toYaw -= dx * 0.008
    seat.toPitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, seat.toPitch + dy * 0.008))
  }

  readonly #up = (event: PointerEvent): void => {
    const press = this.#press
    const carried = this.#held?.carried ? this.#held : null
    this.#cancel(event)
    const at = this.#local(event)
    if (carried) {
      this.onDrop?.(carried.name, this.#over(at.x, at.y, carried)?.name ?? null, at)
      return
    }
    if (!press || press.moved || event.button !== 0) return
    const under = this.#under(at.x, at.y)
    if (!under?.part) return
    const ask = under.seat.made.tap?.(under.part)
    if (ask) this.onAsk?.(under.seat.name, ask)
  }

  readonly #cancel = (event: PointerEvent): void => {
    this.#pointers.delete(event.pointerId)
    this.#press = null
    this.#pinch = this.#spread()
    if (!this.#pointers.size) {
      this.#canvas.style.cursor = 'grab'
      if (this.#held) this.#held.carried = false
      this.#held = null
    }
  }

  readonly #wheel = (event: WheelEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    const at = this.#local(event)
    this.#closer(this.#under(at.x, at.y)?.seat ?? null, Math.exp(event.deltaY * 0.0012))
  }

  /** Bring one artifact closer or set it back, within reason. */
  #closer(seat: Seated | null, by: number): void {
    if (!seat || seat.still) return
    seat.toClose = Math.max(0.5, Math.min(3, seat.toClose / by))
  }

  #spread(): number {
    if (this.#pointers.size < 2) return 0
    const [a, b] = [...this.#pointers.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
}
