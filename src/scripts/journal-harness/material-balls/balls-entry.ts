// scripts/journal-harness/material-balls/balls-entry.ts
//
// THE MATERIAL-BALL PAGE: `window.MaterialBalls`.
//
// The real stage (stage/decor-stage.ts), made in the studio setting
// (balls-fixture.ts) with look/light.ts's rig, which builds the room's
// light from that setting's light record and nothing else. One artifact for
// each sample: a ball (or the blank card) in its preset, made by
// look/materials.ts on whatever road this device allows (or the one the
// device column asks for: `?device=plain`, `?device=low`), resting on its
// contact shadow. Each is given its spot on a three-by-three grid. A still
// is the stage's own `debug.frame(at)` and nothing else: the canvas is
// never read here.
//
// The page answers what the driver asks: what came up and on which road,
// what each preset weighs and how long it took to make, and the stills.
//
// The entry of both bundles (bundle-balls.ts); it runs in the page, after
// balls-pre.ts.

import * as PIXI from 'pixi.js'
import * as P3D from '@pixi/3d'
import { NO_EVAL_UNIFORM_TABLE } from '../../../hypercomb-essentials/src/presentation/tiles/pixi3d-no-eval.js'
import {
  DECOR_ANCHORS, type DecorAnchor, type DecorAnchors, type DecorArtifact, type DecorContext, type DecorInstance, type DecorSettingRecord,
} from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/kit/decor.js'
import { DecorStage } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/stage/decor-stage.js'
import { SHEET_FLOOR, luminance } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/journal-look.js'
import {
  MATERIAL_PRESETS, makeMaterial, materialSupport, type MadeMaterial, type MaterialSupport,
} from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/materials.js'
import { SETTING_LIGHT_RIG, lightRig, makeContactShadow, type ContactShadow } from '../../../hypercomb-essentials/src/revolucionstyle.com/decor/look/light.js'
import { tallyOf } from '../scene-walk.js'
import type { ArtifactTally } from '../wire.js'
import { DEVICE_ASKS, SAMPLES, STUDIO, TURN_RATE, isDevice, spotOf, type BallSample, type Device } from './balls-fixture.js'

/** Which Pixi this bundle carries. Set by the bundler (bundle-balls.ts). */
declare const MATERIAL_BALLS_BUILD: string

/** One sample, as the cast on show made it. */
export interface SampleSeen {
  readonly name: string
  readonly preset: string
  readonly tint: string
  readonly path: string
  readonly uses: readonly string[]
  /** What `makeMaterial` says its pictures take (the shadow's mask not counted). */
  readonly materialBytes: number
  /** The contact shadow's mask. */
  readonly shadowBytes: number
  /** Milliseconds to make the material: its pictures painted and its textures made. */
  readonly materialMs: number
  /** The whole sample's tally, read off the library's own fields (../scene-walk.ts). */
  readonly tally: ArtifactTally
  readonly spot: { readonly x: number; readonly y: number; readonly width: number }
  readonly extent: { readonly x: number; readonly y: number }
}

export interface BallsOpen {
  readonly ok: boolean
  readonly reason?: string
  readonly build: string
  /** The device column this page was opened as. */
  readonly device: Device
  readonly noEvalTables: boolean
  readonly evalAllowed: boolean
  /** As a fresh WebGL 2 context reports it, after balls-pre.ts. */
  readonly floatColourBuffer: boolean
  readonly renderer: string
  /** What `materialSupport` answered. */
  readonly support: MaterialSupport | null
  readonly samples: readonly SampleSeen[]
  /** The host's computed background: the setting's ground, the page behind the canvas. */
  readonly ground: string
  /** `luminance(SHEET_FLOOR)`: the darkest the lit sheet may be where words go. */
  readonly sheetFloor: number
  /** Milliseconds from asking for the stage to its being made. */
  readonly stageMs: number
}

export interface MaterialBallsPage {
  readonly ready: Promise<BallsOpen>
  still(at: number): string
  violations(): string[]
}

const frame = (): Promise<number> => new Promise(resolve => requestAnimationFrame(resolve))

function evalAllowed(): boolean {
  try { return new Function('return 1')() === 1 } catch { return false }
}

function device(): { floatColourBuffer: boolean; renderer: string } {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return { floatColourBuffer: false, renderer: 'no WebGL 2' }
    const named = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = String(named ? gl.getParameter(named.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    const floatColourBuffer = !!gl.getExtension('EXT_color_buffer_float')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { floatColourBuffer, renderer }
  } catch (error) {
    return { floatColourBuffer: false, renderer: `unknown (${String(error)})` }
  }
}

/** The studio as a whole setting record. Its anchors are never used (every
 *  sample is given a spot); a record must carry one for every place. */
function studioSetting(): DecorSettingRecord {
  const middle: DecorAnchor = { at: { x: 0, y: 0, z: 0 }, room: { x: 0.2, y: 0.2 }, step: { x: 0.2, y: 0, z: 0 } }
  const anchors = Object.fromEntries(DECOR_ANCHORS.map(name => [name, middle])) as unknown as DecorAnchors
  return { name: 'material-ball-studio', light: STUDIO.light, ground: STUDIO.ground, exposure: STUDIO.exposure, anchors, look: STUDIO.look, traits: [] }
}

const SETTING = studioSetting()
const RIG = lightRig(SETTING)

/** The column this page is: `?device=` in its address, `float` otherwise. */
const DEVICE: Device = (() => {
  const asked = new URLSearchParams(location.search).get('device')
  return isDevice(asked) ? asked : 'float'
})()
const ASKS = DEVICE_ASKS[DEVICE]

/** The cast on show's numbers, by name: the first making of each. */
const seen = new Map<string, Omit<SampleSeen, 'spot'>>()
let support: MaterialSupport | null = null

/** One sample as an artifact the stage stands in its room. */
function sampleArtifact(sample: BallSample): DecorArtifact {
  return {
    name: sample.name,
    label: sample.name,
    make(context: DecorContext): DecorInstance {
      const from = performance.now()
      support ??= materialSupport(context)
      const made: MadeMaterial = makeMaterial(context, sample.preset, { support, ...ASKS })
      const materialMs = performance.now() - from
      const owned: { destroy(): void }[] = [made]
      const node = new context.p3d.Container3D()
      let turning: InstanceType<typeof P3D.Container3D> | null = null
      let shadow: ContactShadow
      let extent: { x: number; y: number; z: number }

      if (sample.shape === 'ball') {
        const geometry = new context.p3d.SphereGeometry({ radius: 1, widthSegments: 64, heightSegments: 32 })
        owned.push(geometry)
        turning = new context.p3d.Mesh3D({ geometry, material: made.material, parent: node })
        // It rests on the desk behind it: its shadow lies there, one radius back.
        shadow = makeContactShadow(context, RIG, { width: 2, depth: 2, lift: 1, level: 'contact', round: true, shade: MATERIAL_PRESETS[sample.preset].shade, tier: ASKS.tier })
        shadow.node.position.z = -1
        // Glass shows what is behind it: a line of ink lies on the desk under it.
        if (sample.preset === 'glass') {
          const ink = makeMaterial(context, 'ink', { support, ...ASKS })
          const line = new context.p3d.PlaneGeometry({ width: 2.8, height: 0.08 })
          owned.push(ink, line)
          const under = new context.p3d.Mesh3D({ geometry: line, material: ink.material, parent: node })
          under.position.set(0, 0.25, -0.995)
        }
        extent = { x: 2, y: 2, z: 2 }
      } else {
        // The blank card lies flat on the desk, facing the window.
        const geometry = new context.p3d.PlaneGeometry({ width: 2, height: 2.5 })
        owned.push(geometry)
        new context.p3d.Mesh3D({ geometry, material: made.material, parent: node })
        shadow = makeContactShadow(context, RIG, { width: 2, depth: 2.5, lift: 0.05, level: 'rest', round: false, tier: ASKS.tier })
        shadow.node.position.z = -0.01
        extent = { x: 2, y: 2.5, z: 0.05 }
      }
      node.addChild(shadow.node)
      owned.push(shadow)

      if (!seen.has(sample.name)) {
        seen.set(sample.name, {
          name: sample.name, preset: sample.preset, tint: made.tint, path: made.path, uses: made.uses,
          materialBytes: made.textureBytes, shadowBytes: shadow.textureBytes, materialMs,
          tally: tallyOf(sample.name, performance.now() - from, node),
          extent: { x: extent.x, y: extent.y },
        })
      }

      let gone = false
      return {
        node,
        extent,
        rest: { yaw: 0, pitch: 0, sway: 0 },
        update(_seconds: number, time: number): void {
          if (turning) turning.rotation.y = time * TURN_RATE
        },
        dispose(): void {
          if (gone) return
          gone = true
          try { node.destroy({ children: true }) } catch { /* already gone */ }
          for (const thing of owned) { try { thing.destroy() } catch { /* already gone */ } }
        },
      }
    },
  }
}

const violations: string[] = []
document.addEventListener('securitypolicyviolation', event => {
  violations.push(`${event.effectiveDirective}: ${event.blockedURI}`)
})

async function open(): Promise<{ result: BallsOpen; stage: DecorStage | null }> {
  const about = {
    build: MATERIAL_BALLS_BUILD,
    device: DEVICE,
    noEvalTables: Array.isArray((PIXI as Record<string, unknown>)[NO_EVAL_UNIFORM_TABLE]),
    evalAllowed: evalAllowed(),
    ...device(),
    sheetFloor: luminance(SHEET_FLOOR),
  }
  document.documentElement.style.cssText = 'margin:0;height:100%'
  document.body.style.cssText = 'margin:0;height:100%'
  const host = document.createElement('div')
  host.style.cssText = `position:relative;width:100vw;height:100vh;overflow:hidden;background:${RIG.ground}`
  document.body.appendChild(host)
  const ground = getComputedStyle(host).backgroundColor
  const answer = (ok: boolean, stageMs: number, reason?: string): BallsOpen => ({
    ok, reason, ...about, support, ground, stageMs,
    samples: SAMPLES.flatMap(sample => {
      const made = seen.get(sample.name)
      return made ? [{ ...made, spot: spotOf(sample, { width: host.clientWidth, height: host.clientHeight }) }] : []
    }),
  })

  const asked = performance.now()
  try {
    // The setup W1-01's stage is made with: the 3D library, the setting, and
    // the rig that lights it (here look/light.ts's, for every setting).
    const made = await DecorStage.create({ p3d: P3D, setting: SETTING, rig: SETTING_LIGHT_RIG, tier: ASKS.tier }, host, SAMPLES.map(sampleArtifact))
    const stageMs = performance.now() - asked
    if (!made.ok) return { result: answer(false, stageMs, `the stage was not made: ${made.reason}`), stage: null }
    const surface = { width: host.clientWidth, height: host.clientHeight }
    for (const sample of SAMPLES) made.stage.spot(sample.name, spotOf(sample, surface))
    for (let i = 0; i < 10; i++) await frame()
    const missing = SAMPLES.filter(sample => !made.stage.names.includes(sample.name)).map(sample => sample.name)
    if (missing.length) return { result: answer(false, stageMs, `not made: ${missing.join(', ')}`), stage: made.stage }
    return { result: answer(true, stageMs), stage: made.stage }
  } catch (error) {
    return { result: answer(false, performance.now() - asked, String(error instanceof Error ? error.stack ?? error.message : error)), stage: null }
  }
}

let shown: DecorStage | null = null
const page: MaterialBallsPage = {
  ready: open().then(made => { shown = made.stage; return made.result }),
  still(at: number): string {
    if (!shown) throw new Error(`the stage is not up, so there is no still at ${at}s`)
    return shown.debug.frame(at)
  },
  violations: () => [...violations],
}
;(window as unknown as { MaterialBalls: MaterialBallsPage }).MaterialBalls = page
