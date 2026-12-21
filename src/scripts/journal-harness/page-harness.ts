// scripts/journal-harness/page-harness.ts
//
// THE PAGE'S HALF OF THE HARNESS: `window.JournalHarness`.
//
// It opens the real journal scene on the fixture named in the address
// (`?fixture=default`), against a hive that is not there (stand-ins.ts), and
// answers what the driver asks: a still, where things are, what each artifact
// weighs, how the frames are coming.
//
// It imports no journal source. Everything it knows about the scene comes
// through a SEAM handed to it by scene-entry.ts, the one file that does.
//
// STILLS COME FROM THE HOOK, AND ONLY FROM IT. A still is
// `stage.debug.frame(at)`: one frame with every artifact stepped to scene time
// `at`, as a PNG data URL, the running scene left as it was. A stage without
// the hook gives no still: asking for one throws, and the driver reports it.
// (The running canvas is never read for a still: its scene time is whatever
// the scene's own clock said, so two runs could never be compared.)
//
// SMOKE IS WHAT THE SCENE SAYS IT IS. A smoke-off still puts out of sight the
// nodes the seam's `isSmoke` picks, and no others: the ember's glow is a
// particle cloud too, and it is not smoke. How many were hidden goes back
// with the still, and into the report.

import { EffectBus } from '@hypercomb/core'
import { fixtureNamed, type Build, type Fixture } from './fixtures.js'
import { FLOAT_COLOUR_BUFFER } from './no-float.js'
import { hideWhere, showAgain, tallyOf, type NodeLike } from './scene-walk.js'
import { HEXAGONS, StandInHive } from './stand-ins.js'
import type {
  ArtifactTally, BenchRaw, Boxes, CssBox, JournalHarnessPage, OpenResult, StillAsk, StillResult,
} from './wire.js'

/** Which Pixi this bundle carries. Set by the bundler (bundle-journal.ts). */
declare const JOURNAL_HARNESS_BUILD: Build

/** The stage, as far as the harness needs it. The real stage fits this shape. */
export interface StageLike {
  readonly names: string[]
  shape(name: string): { x: number; y: number; z: number } | null
  page(name: string): { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } | null | undefined
  /** The capture hook. Absent on a stage that does not have it yet. */
  readonly debug?: { frame(at?: number): string }
  /** Where an artifact is drawn now, given a spot or stood at an anchor.
   *  Absent on a stage from before anchors. */
  spotOf?(name: string): { x: number; y: number; width: number } | null
}

export interface ArtifactSeen {
  readonly name: string
  /** The node everything the artifact draws hangs from. */
  readonly node: unknown
  /** Milliseconds its `make` took. */
  readonly makeMs: number
}

/** One stage the scene made. */
export interface StageSeen {
  readonly stage: StageLike
  readonly host: HTMLElement
  /** Where the scene put each artifact: its middle and width, in CSS pixels.
   *  Filled as the scene lays itself out. */
  readonly spots: ReadonlyMap<string, { x: number; y: number; width: number }>
}

/** What scene-entry.ts hands over: the scene, with its insides left out. */
export interface SceneSeam {
  /** The view the scene answers to. */
  readonly view: string
  /** Run the scene's bee once. Its first run binds it to the hive. */
  pulse(): Promise<void>
  /** Hear of every stage the scene makes, once it is made. */
  onStage(listener: (seen: StageSeen) => void): void
  /** Hear of every artifact as it is made: the ones a stage puts on show
   *  (before the stage itself is announced), and the second cast the capture
   *  hook makes for each still. */
  onMake(listener: (made: ArtifactSeen) => void): void
  /** The scene's header, while it is page text: a selector inside the host. */
  readonly header?: string
  /** This bundle's Pixi carries the no-eval tables. */
  readonly noEvalTables: boolean
  /** Whether a node of an artifact is the scene's smoke: what a smoke-off
   *  still puts out of sight, and V7 is the measure of. */
  isSmoke(node: unknown): boolean
  /** That same rule in words, for whoever reads the report. */
  readonly smokeIs: string
  /**
   * Hand the next stage the scene makes this arrangement of its room
   * (`Fixture.arrangement`). Answers whether it can; the stage tells, as it
   * is announced, which arrangement it was handed (`arranged`).
   */
  arrange?(name: string): boolean
  /** The arrangement the last stage was handed by `arrange`, if any. */
  arranged?(): string | null
  /**
   * Stand the journal in this room, as its `setting` tile would keep it
   * (`Fixture.room`). Answers whether it could, and whether the room had to
   * be added to the registry because the hive's bees hold it back.
   */
  room?(name: string): Promise<{ readonly ok: boolean; readonly added: boolean }>
  /** The room the last stage was made in, if any stage was made. */
  roomed?(): string | null
}

const frame = (): Promise<number> => new Promise(resolve => requestAnimationFrame(resolve))
const pause = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))

/** Whether this page lets a string run as code. Under a policy that forbids
 *  it the attempt throws, which is the answer. */
function evalAllowed(): boolean {
  try { return new Function('return 1')() === 1 } catch { return false }
}

function device(): { floatColourBuffer: boolean; renderer: string } {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return { floatColourBuffer: false, renderer: 'no WebGL 2' }
    const named = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = String(named ? gl.getParameter(named.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    const floatColourBuffer = FLOAT_COLOUR_BUFFER.every(name => !!gl.getExtension(name))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { floatColourBuffer, renderer }
  } catch (error) {
    return { floatColourBuffer: false, renderer: `unknown (${String(error)})` }
  }
}

export function startHarness(seam: SceneSeam): void {
  const hive = new StandInHive()
  hive.install()
  const asked = new URLSearchParams(location.search)
  /** The stage's capture hook, when it has one. */
  const hookOf = (stage: StageLike | undefined): { frame(at?: number): string } | null =>
    typeof stage?.debug?.frame === 'function' ? stage.debug : null
  // Heard from the start, before anything asks whether eval is allowed.
  const violations: string[] = []
  document.addEventListener('securitypolicyviolation', event => {
    violations.push(`${event.effectiveDirective}: ${event.blockedURI}`)
  })
  const said: string[] = []
  EffectBus.on('activity:log', (entry: { message?: string } | undefined) => { if (entry?.message) said.push(entry.message) })

  let seen: StageSeen | null = null
  let askedAt = 0
  let stageMs: number | null = null
  let firstLitMs: number | null = null
  /** The artifacts on show: what the stage made before it was announced. */
  let cast: ArtifactSeen[] = []
  /** Made since the last stage was announced. */
  let making: ArtifactSeen[] = []
  /** While a smoke-off still is taken through the hook, the smoke of the cast
   *  the hook makes for it is put out of sight as each artifact is made. */
  let smokeOff = false
  /** What is out of sight for the still being taken. */
  const hidden: NodeLike[] = []

  /** Hide the scene's smoke under one artifact's node: what the seam's own
   *  test picks, and nothing else that happens to be a particle cloud. */
  const hideSmoke = (node: unknown): void => { hidden.push(...hideWhere(node, part => seam.isSmoke(part))) }

  seam.onMake(made => {
    if (smokeOff) hideSmoke(made.node)
    making.push(made)
  })

  const canvasOf = (): HTMLCanvasElement | null => seen?.host.querySelector('canvas') ?? null

  /** Watch for the first frame with anything in it. Asked for after the
   *  stage's own frame callback, so it runs after the stage has drawn and
   *  while the drawing is still on the canvas. */
  async function watchFirstLit(): Promise<void> {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 32
    const pen = probe.getContext('2d', { willReadFrequently: true })
    for (let tries = 0; tries < 240 && pen && firstLitMs === null; tries++) {
      await frame()
      const canvas = canvasOf()
      if (!canvas || !canvas.width || !canvas.height) continue
      pen.clearRect(0, 0, 32, 32)
      pen.drawImage(canvas, 0, 0, 32, 32)
      const pixels = pen.getImageData(0, 0, 32, 32).data
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i]! > 0) { firstLitMs = performance.now() - askedAt; break }
      }
    }
  }

  seam.onStage(made => {
    seen = made
    cast = making
    making = []
    stageMs = performance.now() - askedAt
    firstLitMs = null
    void watchFirstLit()
  })

  /** Wait until the scene has stopped asking the hive anything: it has read
   *  its words and laid itself out. */
  async function quiet(): Promise<void> {
    for (let still = 0, last = -1; still < 3;) {
      await frame()
      await pause(20)
      if (hive.asks === last) still++
      else { still = 0; last = hive.asks }
    }
  }

  async function open(fixture: Fixture | undefined, name: string): Promise<OpenResult> {
    const about = {
      fixture: name,
      build: JOURNAL_HARNESS_BUILD,
      noEvalTables: seam.noEvalTables,
      evalAllowed: evalAllowed(),
      ...device(),
    }
    /** The fixture's room had to be added to the registry (`Fixture.room`). */
    let roomAdded = false
    const answer = (ok: boolean, reason?: string): OpenResult => ({
      ok, reason, ...about,
      names: seen ? [...seen.stage.names] : [],
      hook: !!hookOf(seen?.stage),
      smokeIs: seam.smokeIs,
      firstLitMs, stageMs,
      said: [...said],
      slots: hive.slots,
      traits: hive.traitsOf(seam.view),
      arrangement: seam.arranged?.() ?? null,
      room: seam.roomed?.() ?? null,
      roomAdded,
    })
    if (!fixture) return answer(false, `no fixture is named "${name}"`)
    try {
      if (fixture.arrangement && !seam.arrange?.(fixture.arrangement)) {
        return answer(false, `the room cannot be handed the arrangement "${fixture.arrangement}"`)
      }
      if (fixture.room) {
        const stood = await seam.room?.(fixture.room)
        if (!stood?.ok) return answer(false, `the journal cannot be stood in the room "${fixture.room}"`)
        roomAdded = stood.added
      }
      await hive.plant(fixture)
      askedAt = performance.now()
      hive.lineage.go(fixture.at)
      hive.viewMode.setMode(seam.view)
      await seam.pulse()
      if (hive.viewMode.mode !== seam.view || !seen) {
        return answer(false, said.at(-1) ?? 'the scene went back to the hexagons without saying why')
      }
      await document.fonts.ready
      await quiet()
      // Give the first-lit watch the frames it needs before answering.
      for (let tries = 0; tries < 120 && firstLitMs === null; tries++) await frame()
      return answer(true)
    } catch (error) {
      return answer(false, String(error instanceof Error ? error.stack ?? error.message : error))
    }
  }

  function need(): StageSeen {
    if (!seen || hive.viewMode.mode === HEXAGONS) throw new Error('the scene is not up')
    return seen
  }

  async function still(ask: StillAsk = {}): Promise<StillResult> {
    const made = need()
    const debug = hookOf(made.stage)
    if (!debug) throw new Error('the stage has no capture hook (stage.debug.frame), so no still can be taken')
    hidden.length = 0
    try {
      const at = ask.at ?? 0
      // The hook draws a second cast, made now: `onMake` hides its smoke as
      // each artifact is made. The cast on show is not in the still and is
      // left alone.
      smokeOff = ask.smoke === false
      const dataUrl = debug.frame(at)
      return { dataUrl, at, hidden: hidden.length }
    } finally {
      smokeOff = false
      // A cast made for a still is let go by the stage; only what is still
      // standing is put back in sight.
      showAgain(hidden)
      hidden.length = 0
      making = []
    }
  }

  function boxes(): Boxes {
    const made = need()
    const host = made.host
    const canvas = canvasOf()
    const artifacts: Record<string, CssBox> = {}
    const pages: Record<string, CssBox> = {}
    for (const name of made.stage.names) {
      // A spot the scene handed out, or, on a stage that stands its artifacts
      // at the setting's anchors, where the anchor puts it.
      const spot = made.spots.get(name) ?? made.stage.spotOf?.(name) ?? undefined
      const shape = made.stage.shape(name)
      if (!spot || !shape || !shape.x) continue
      const width = spot.width, height = spot.width * (shape.y / shape.x)
      const box = { x: spot.x - width / 2, y: spot.y - height / 2, width, height }
      artifacts[name] = box
      const page = made.stage.page(name)
      if (page) {
        pages[name] = {
          x: box.x + page.left * width,
          y: box.y + page.top * height,
          width: (page.right - page.left) * width,
          height: (page.bottom - page.top) * height,
        }
      }
    }
    const around = host.getBoundingClientRect()
    const heading = seam.header ? host.querySelector<HTMLElement>(seam.header) : null
    const rect = heading?.getBoundingClientRect()
    const style = getComputedStyle(host)
    return {
      surface: { width: host.clientWidth, height: host.clientHeight },
      scale: canvas && host.clientWidth ? canvas.width / host.clientWidth : 1,
      artifacts,
      pages,
      header: heading && rect
        ? { x: rect.left - around.left, y: rect.top - around.top, width: rect.width, height: rect.height, text: heading.textContent ?? '' }
        : null,
      ground: { color: style.backgroundColor, image: style.backgroundImage },
    }
  }

  /** What each artifact on show weighs, read off its node (scene-walk.ts). */
  function tallies(): ArtifactTally[] {
    need()
    return cast.map(artifact => tallyOf(artifact.name, artifact.makeMs, artifact.node))
  }

  async function bench(seconds: number): Promise<BenchRaw> {
    need()
    const frameMs: number[] = []
    const until = performance.now() + seconds * 1000
    let last = await frame()
    while (performance.now() < until) {
      const now = await frame()
      frameMs.push(now - last)
      last = now
    }
    return { frameMs, seconds }
  }

  const name = asked.get('fixture') ?? 'default'
  const harness: JournalHarnessPage = {
    ready: open(fixtureNamed(name), name), still, boxes, tallies, bench,
    violations: () => [...violations],
  }
  ;(window as unknown as { JournalHarness: JournalHarnessPage }).JournalHarness = harness
}
