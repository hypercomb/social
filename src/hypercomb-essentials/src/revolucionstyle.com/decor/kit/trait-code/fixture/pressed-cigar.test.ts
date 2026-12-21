// revolucionstyle.com/decor/kit/trait-code/fixture/pressed-cigar.test.ts
//
// THE FIXTURE (W2-00): A SECOND CIGAR, made to look nothing like the one the
// package ships, so a still shows at a glance which one a tile runs. Where
// the shipped cigar is a round habano robusto, lit, smoking, wearing the
// Hypercomb band, this one is a BOX-PRESSED toro (square in section, its
// corners softened), in a dark wrapper, UNLIT, its foot showing the filler,
// wearing a band in the house colours. It rests the other way round.
//
// It is an artifact like any other (kit/decor.ts, contract version 4): it
// depends on no other artifact, imports no renderer (the libraries are lent),
// and takes its colours from the look. Its own schema differs from the
// shipped cigar's on purpose (`shade` and `pressed`, no `vitola`, no
// `band`), so a tile's settings read against it show which fields each takes.
//
// A FIXTURE, NOT PACKAGE SOURCE. The `.test.ts` name keeps it out of the
// package's barrels and its build (scripts/source-filters.ts `isSpecFile`)
// and out of the test runner's collection; the specs import it by path, and
// the module that offers it (pressed-cigar.module.test.ts) is bundled into
// bytes of its own to be signed and run by signature.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import { BAND_TINT, MAP_DATA, MATERIAL_TINT, toNumber, type Tier } from '../../../look/journal-look.js'
import { makeMaterial, materialSupport, type MadeMaterial, type MaterialLent, type MaterialSupport } from '../../../look/materials.js'
import { blankCanvas, canvasTexture } from '../../canvas-texture.js'
import {
  decorDefaults, decorProps,
  type DecorAct, type DecorArtifactV2, type DecorContext, type DecorFixture, type DecorInstance, type DecorPropsOf, type DecorPropsSchema,
} from '../../decor.js'
import { Owned } from '../../dispose.js'
import { lathe, type LatheDisplace, type LatheRing } from '../../lathe.js'
import { en as ENGLISH } from '../words/words.json'

// ── what it varies by ─────────────────────────────────────────────────

/** The dark wrappers it comes in: the three darkest the look has. */
export const PRESSED_CIGAR_SHADES = Object.freeze(['colorado-maduro', 'maduro', 'oscuro'] as const)

export const PRESSED_CIGAR_SCHEMA = {
  shade: { kind: 'choice', default: 'oscuro', options: PRESSED_CIGAR_SHADES },
  pressed: { kind: 'flag', default: true },
} as const satisfies DecorPropsSchema

export type PressedCigarProps = DecorPropsOf<typeof PRESSED_CIGAR_SCHEMA>

/** Every key it says, in this directory's words (../words/words.json). */
export const PRESSED_CIGAR_KEYS = Object.freeze({
  label: 'journal.trait-code.pressed-cigar.label',
  hint: 'journal.trait-code.pressed-cigar.hint',
  roll: 'journal.trait-code.pressed-cigar.roll',
} as const)

const english = (key: string): string => (ENGLISH as Record<string, string>)[key] ?? key

// ── its shape ─────────────────────────────────────────────────────────
//
// One unit is a centimetre. A toro: six inches long, a 52 ring gauge.

const LENGTH = 6 * 2.54
const RADIUS = (52 / 64) * 2.54 / 2
const HALF = LENGTH / 2
/** How square the press makes it: the sides sit this far in, the corners
 *  stand a little out, so the leaf's girth is about what it was. */
const FLAT = 0.93
/** Where its band sits along it, from the head, and how wide it is. */
const BAND_FROM = 1.7
const BAND_WIDE = 2.1
/** Steps round its section, by the stage's tier. */
const AROUND: Readonly<Record<Tier, number>> = { high: 48, mid: 32, low: 20 }

/** A box-pressed section: a rounded square. 1 at a side's middle before the
 *  press, a little more at a corner. */
const squared = (angle: number): number => {
  const c = Math.abs(Math.cos(angle)) ** 4
  const s = Math.abs(Math.sin(angle)) ** 4
  return FLAT / (c + s) ** 0.25
}

const pressedBy = (pressed: boolean, scale = 1): LatheDisplace | undefined =>
  pressed ? (_x, angle, r) => r * squared(angle) * scale : scale === 1 ? undefined : (_x, _angle, r) => r * scale

/** The body, head to foot: a rounded cap, a straight roll, a cut foot. */
function bodyOutline(): LatheRing[] {
  const head: LatheRing[] = [0, 0.18, 0.36, 0.54, 0.72, 0.9].map(t => {
    const turn = (t * Math.PI) / 2
    return { x: -HALF + RADIUS * 0.9 * (1 - Math.cos(turn)), r: RADIUS * Math.sin(turn) }
  })
  const roll: LatheRing[] = []
  for (let i = 1; i <= 12; i++) roll.push({ x: -HALF + RADIUS * 0.9 + (LENGTH - RADIUS * 0.9) * (i / 12), r: RADIUS })
  return [...head, ...roll, { x: HALF, r: 0 }]
}

/** The filler showing at the cut foot, a hair proud of the wrapper. */
const FOOT: readonly LatheRing[] = [{ x: HALF + 0.01, r: RADIUS * 0.95 }, { x: HALF + 0.01, r: 0 }]

/** The band: a short ring standing just proud of the roll. */
const BAND: readonly LatheRing[] = [
  { x: -HALF + BAND_FROM, r: RADIUS }, { x: -HALF + BAND_FROM + BAND_WIDE, r: RADIUS },
]

/** The room it takes. */
const EXTENT = Object.freeze({ x: LENGTH + 1, y: RADIUS * 2.3 + 1, z: RADIUS * 2.3 + 1 })

// ── its surfaces ──────────────────────────────────────────────────────

/** The band in the house colours: black, a broad stripe of the yellow, and a
 *  thin white rule either side of it. Rows run along the cigar. */
function paintBand(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const { black, white, yellow } = BAND_TINT.house
  ctx.fillStyle = black
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = white
  ctx.fillRect(0, height * 0.27, width, height * 0.05)
  ctx.fillRect(0, height * 0.68, width, height * 0.05)
  ctx.fillStyle = yellow
  ctx.fillRect(0, height * 0.36, width, height * 0.28)
}

// ── made ──────────────────────────────────────────────────────────────

/** A quarter turn, the roll a press gives it. */
const QUARTER = Math.PI / 2

function makePressedCigar(context: DecorContext, given?: PressedCigarProps): DecorInstance<PressedCigarProps> {
  const { pixi, p3d, scene } = context
  const lent = context as unknown as MaterialLent
  const tier: Tier = scene?.tier ?? 'high'
  const around = AROUND[tier]
  const support: MaterialSupport = materialSupport(lent)
  let props: PressedCigarProps = { ...decorDefaults(PRESSED_CIGAR_SCHEMA), ...decorProps(PRESSED_CIGAR_SCHEMA, given ?? {}).props }
  let disposed = false

  /** What lives as long as it does. */
  const owned = new Owned()
  /** What one section made (pressed or round): let go when the other is shown. */
  let shape = new Owned()

  const node = new p3d.Container3D()
  // It lies the other way from the shipped cigar: a little down to the right.
  const tilt = new p3d.Container3D({ parent: node })
  tilt.rotation.z = -0.07
  const roller = new p3d.Container3D({ parent: tilt })

  const geometry = (outline: readonly LatheRing[], displace: LatheDisplace | undefined, into: Owned): P.Geometry3D =>
    into.thing(new p3d.Geometry3D(lathe(outline, around, displace)))
  const mesh = (geometry: P.Geometry3D, material: P.BaseMaterial3D): P.Mesh3D =>
    new p3d.Mesh3D({ geometry, material, parent: roller, castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry' })

  // ── the wrapper: the kit's leaf, in the shade asked for ──
  const leafOf = (shade: string): MadeMaterial => makeMaterial(lent, 'leaf', { tint: shade, tier, support, repeat: [4, 3] })
  let leaf = leafOf(props.shade)

  // ── the filler at the foot: one flat colour of a paler leaf ──
  const filler = owned.thing(new p3d.Material3D({ baseColor: toNumber(MATERIAL_TINT.leaf.sumatra), roughness: 0.95 }))

  // ── the band ──
  const bandCanvas = blankCanvas(32, 128)
  paintBand(bandCanvas.ctx, 32, 128)
  const bandTexture: Texture = owned.texture(canvasTexture({ pixi }, bandCanvas.canvas, { repeat: true }))
  const bandPaper = owned.thing(new p3d.Material3D({ baseColor: toNumber(MAP_DATA.full), baseColorTexture: bandTexture, roughness: 0.55 }))

  const body = mesh(geometry(bodyOutline(), pressedBy(props.pressed), shape), leaf.material)
  const foot = mesh(geometry(FOOT, pressedBy(props.pressed), shape), filler)
  const band = mesh(geometry(BAND, pressedBy(props.pressed, 1.03), shape), bandPaper)

  /** Turn it to the section asked for. */
  const reshape = (): void => {
    const next = new Owned()
    body.geometry = geometry(bodyOutline(), pressedBy(props.pressed), next)
    foot.geometry = geometry(FOOT, pressedBy(props.pressed), next)
    band.geometry = geometry(BAND, pressedBy(props.pressed, 1.03), next)
    const old = shape
    shape = next
    old.release()
  }

  /** Wrap it in the shade asked for. */
  const rewrap = (): void => {
    const next = leafOf(props.shade)
    body.material = next.material
    const old = leaf
    leaf = next
    old.destroy()
  }

  // ── rolling ──
  let rolled = 0
  let toRoll = 0
  const roll = (): void => { if (!disposed) toRoll += QUARTER }

  const acts: readonly DecorAct[] = Object.freeze([
    { key: PRESSED_CIGAR_KEYS.roll, label: english(PRESSED_CIGAR_KEYS.roll), ready: () => !disposed, run: () => { roll() } },
  ])

  return {
    node,
    extent: EXTENT,
    get rest() {
      // Seen from round its head and a little above; it drifts less than the
      // shipped one, and not at all where less motion is asked for.
      return { yaw: -0.45, pitch: 0.28, sway: scene?.calm ? 0 : 0.2 }
    },
    acts,
    update(seconds: number): void {
      if (disposed) return
      if (scene?.calm) rolled = toRoll
      else rolled += (toRoll - rolled) * Math.min(1, seconds * 6)
      roller.rotation.x = rolled
    },
    tap(): void {
      roll()
    },
    set(next: Partial<PressedCigarProps>): void {
      if (disposed) return
      const fields = Object.keys(next).filter(field => next[field as keyof PressedCigarProps] !== undefined)
      const read = decorProps(PRESSED_CIGAR_SCHEMA, Object.fromEntries(fields.map(field => [field, next[field as keyof PressedCigarProps]])))
      const refused = new Set(read.refused.map(refusal => refusal.field))
      const before = props
      props = { ...props, ...Object.fromEntries(fields.filter(field => !refused.has(field)).map(field => [field, read.props[field as keyof PressedCigarProps]])) } as PressedCigarProps
      if (props.pressed !== before.pressed) reshape()
      if (props.shade !== before.shade) rewrap()
    },
    dispose(): void {
      if (disposed) return
      disposed = true
      try {
        owned.release(node)
      } finally {
        shape.release()
        leaf.destroy()
      }
    },
  }
}

export const pressedCigar: DecorArtifactV2<typeof PRESSED_CIGAR_SCHEMA> = {
  name: 'cigar',
  label: english(PRESSED_CIGAR_KEYS.label),
  labelKey: PRESSED_CIGAR_KEYS.label,
  hint: english(PRESSED_CIGAR_KEYS.hint),
  hintKey: PRESSED_CIGAR_KEYS.hint,
  // The place the room keeps for the word: the shipped cigar's own.
  role: 'beside-header',
  schema: PRESSED_CIGAR_SCHEMA,
  still: { at: 1 },
  make: makePressedCigar,
}

/** The ways it is shown, for conformance and a contact sheet. */
export const pressedCigarFixtures: readonly DecorFixture<typeof PRESSED_CIGAR_SCHEMA>[] = [
  { name: 'as it comes' },
  { name: 'maduro', props: { shade: 'maduro' } },
  { name: 'round', props: { pressed: false, shade: 'colorado-maduro' } },
]
