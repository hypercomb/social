// revolucionstyle.com/decor/aspect-decor.ts
//
// THE ASPECTS — wax seals on the shelf beside the page.
//
// Each aspect of a cigar (its flavour, its strength, which cigar it was) is
// its own artifact (decor.ts): a small wax seal, pressed with the aspect's
// initial, that is picked up and set down on the page. What it tells the page
// is the artifact's own `aspect`: the word its line opens with, and the
// decisions it offers. The page and the frame know nothing about any of them;
// a new aspect is one more entry at the bottom of this file, or one more
// artifact added to the registry by another module.
//
// The seal lies facing the viewer: a turned puddle of wax with a raised rim,
// and a pressed face painted on a canvas.

import type * as P from '@pixi/3d'
import type { Texture } from 'pixi.js'
import type { DecorArtifact, DecorAsk, DecorAspect, DecorChoice, DecorContext, DecorInstance } from './decor.js'
import { lathe, ringNoise, type LatheArrays, type LatheRing } from './lathe.js'
import { FLAVOR_CATEGORIES } from '../wheel/flavor-data.js'
import type { Cigar } from '../journal/journal-entry.js'

const FACE = 0.74
const THICK = 0.14

/** What one seal is: its word, how it reads, its wax, and what it tells. */
interface SealSpec {
  readonly name: string
  readonly label: string
  readonly hint: string
  /** The wax, and the darker tone its pressed letter sinks to. */
  readonly wax: string
  readonly deep: string
  readonly aspect: DecorAspect
}

type Ctx2D = CanvasRenderingContext2D

// ── paint ─────────────────────────────────────────────────────────────

/** The pressed face: the aspect's initial sunk into the wax inside a ring.
 *  Outside the circle the picture is clear. */
function paintFace(ctx: Ctx2D, S: number, spec: SealSpec): void {
  const c = S / 2
  ctx.clearRect(0, 0, S, S)
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, c - 2, 0, Math.PI * 2)
  ctx.clip()
  const wax = ctx.createRadialGradient(c * 0.8, c * 0.7, S * 0.05, c, c, c)
  wax.addColorStop(0, spec.wax)
  wax.addColorStop(1, spec.deep)
  ctx.fillStyle = wax
  ctx.fillRect(0, 0, S, S)
  // The ring the die left, a light edge above a dark one.
  for (const [shift, ink] of [[2, 'rgba(0,0,0,.45)'], [-2, 'rgba(255,255,255,.28)']] as const) {
    ctx.strokeStyle = ink
    ctx.lineWidth = S * 0.022
    ctx.beginPath()
    ctx.arc(c, c + shift, c * 0.8, 0, Math.PI * 2)
    ctx.stroke()
  }
  // The initial, pressed in: its shadow above, its lit lip below.
  const letter = [...spec.label.trim()][0]?.toUpperCase() ?? ''
  ctx.font = `700 ${S * 0.56}px Georgia,"Times New Roman",serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,.3)'
  ctx.fillText(letter, c, c + S * 0.035)
  ctx.fillStyle = 'rgba(0,0,0,.55)'
  ctx.fillText(letter, c, c + S * 0.01)
  ctx.fillStyle = spec.deep
  ctx.fillText(letter, c, c + S * 0.022)
  ctx.restore()
}

// ── shape ─────────────────────────────────────────────────────────────

/** The puddle of wax, turned about X: a soft back, a wide uneven edge, a
 *  raised rim, and a recess where the die pressed. */
function waxProfile(): LatheRing[] {
  return [
    { x: -THICK, r: 0 },
    { x: -THICK, r: 0.8 },
    { x: -THICK * 0.6, r: 0.97 },
    { x: 0, r: 1 },
    { x: THICK * 0.6, r: 0.95 },
    { x: THICK, r: 0.88 },
    { x: THICK, r: FACE + 0.05 },
    { x: THICK * 0.55, r: FACE },
    { x: THICK * 0.55, r: 0 },
  ]
}

/** A flat square facing +Z, for the pressed face's picture. */
function faceArrays(): LatheArrays {
  const h = FACE
  return {
    positions: new Float32Array([-h, h, 0, h, h, 0, -h, -h, 0, h, -h, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    uvs: new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  }
}

// ── the artifact ──────────────────────────────────────────────────────

function makeSeal(spec: SealSpec, { pixi, p3d }: DecorContext): DecorInstance {
  const owned: { destroy(...args: never[]): void }[] = []
  const surface = document.createElement('canvas')
  surface.width = surface.height = 256
  paintFace(surface.getContext('2d')!, 256, spec)
  const picture: Texture = new pixi.Texture({
    source: new pixi.CanvasSource({ resource: surface, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear' }),
  })

  const node = new p3d.Container3D()
  const mesh = (arrays: LatheArrays, material: P.BaseMaterial3D): P.Mesh3D => {
    const shape = new p3d.Geometry3D(arrays)
    owned.push(shape, material)
    return new p3d.Mesh3D({
      geometry: shape, material, parent: node,
      castShadow: false, receiveShadow: false, eventMode: 'static', hitVolume: 'geometry',
    })
  }

  // No two puddles of wax run the same: the edge wanders by the seal's name.
  let seed = 0
  for (const letter of spec.name) seed = (seed * 31 + letter.charCodeAt(0)) % 997
  const wax = mesh(
    lathe(waxProfile(), 40, (x, angle, r) => r > FACE + 0.06 ? r * (1 + ringNoise(x, angle, seed) * 0.07) : r),
    new p3d.Material3D({ baseColor: parseInt(spec.wax.slice(1), 16), roughness: 0.42, metallic: 0 }),
  )
  // Turned on a lathe about X; a seal faces the viewer.
  wax.rotation.y = -Math.PI / 2
  const face = mesh(faceArrays(), new p3d.Material3D({
    baseColorTexture: picture, roughness: 0.5, metallic: 0, alphaMode: 'mask', alphaCutoff: 0.5,
  }))
  face.position.set(0, 0, THICK * 0.56)

  // Pressed, it dips and comes back.
  let dip = 0
  const update = (seconds: number): void => {
    if (dip <= 0) return
    dip = Math.max(0, dip - seconds * 3.2)
    const s = 1 - Math.sin(dip * Math.PI) * 0.12
    node.scale.set(s, s, s)
  }

  return {
    node,
    extent: { x: 2.2, y: 2.2, z: 0.6 },
    rest: { yaw: 0, pitch: 0.1, sway: 0.28 },
    portable: true,
    update,
    tap: (): DecorAsk => { dip = 1; return 'use' },
    dispose(): void {
      node.destroy({ children: true })
      for (const thing of owned) { try { thing.destroy() } catch { /* already gone */ } }
      try { picture.destroy(true) } catch { /* already gone */ }
    },
  }
}

const seal = (spec: SealSpec): DecorArtifact => ({
  name: spec.name,
  label: spec.label,
  hint: spec.hint,
  aspect: spec.aspect,
  make: context => makeSeal(spec, context),
})

const listed = (...labels: string[]): (() => DecorChoice[]) => () => labels.map(label => ({ label }))

// ── the aspects ───────────────────────────────────────────────────────

/** The cigars the participant has kept (cigar/cigar-catalog.service.ts),
 *  listed by maker. With none kept, the name is written by hand. */
async function keptCigars(): Promise<DecorChoice[]> {
  type Catalog = { load(): Promise<void>; search(query: string): Cigar[] }
  const catalog = (window as { ioc?: { get?: (key: string) => Catalog | undefined } }).ioc
    ?.get?.('@revolucionstyle.com/CigarCatalogService')
  if (!catalog) return []
  await catalog.load().catch(() => undefined)
  return catalog.search('')
    .map(cigar => ({
      label: [cigar.brand, cigar.line, cigar.name].map(word => word?.trim()).filter(Boolean).join(' '),
      group: cigar.brand?.trim() || undefined,
    }))
    .filter(choice => choice.label)
    .sort((a, b) => a.label.localeCompare(b.label))
}

export const aspectDecors: readonly DecorArtifact[] = [
  seal({
    name: 'humidor', label: 'Cigar', hint: 'Which cigar this was, from the ones you have kept.',
    wax: '#8f1d1d', deep: '#4f0c0c',
    aspect: { part: 'Cigar', names: true, choices: keptCigars },
  }),
  seal({
    name: 'flavour', label: 'Flavour', hint: 'What it tasted of.',
    wax: '#6b3a8f', deep: '#3a1c52',
    aspect: {
      part: 'Flavour',
      choices: () => FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(note => ({ label: note.label, group: family.label }))),
    },
  }),
  seal({
    name: 'strength', label: 'Strength', hint: 'How strong it was.',
    wax: '#a8580a', deep: '#5f2f02',
    aspect: { part: 'Strength', choices: listed('Mild', 'Mild to medium', 'Medium', 'Medium to full', 'Full') },
  }),
  seal({
    name: 'wrapper', label: 'Wrapper', hint: 'The leaf it was wrapped in.',
    wax: '#4d6418', deep: '#28350a',
    aspect: {
      part: 'Wrapper',
      choices: listed('Claro', 'Connecticut', 'Natural', 'Colorado', 'Colorado maduro', 'Habano', 'Sumatra', 'Maduro', 'Oscuro'),
    },
  }),
  seal({
    name: 'vitola', label: 'Vitola', hint: 'Its shape and size.',
    wax: '#1f5673', deep: '#0e2e40',
    aspect: {
      part: 'Vitola',
      choices: listed('Petit corona', 'Corona', 'Robusto', 'Toro', 'Gordo', 'Churchill', 'Lonsdale', 'Lancero', 'Panatela', 'Belicoso', 'Torpedo', 'Perfecto'),
    },
  }),
  seal({
    name: 'burn', label: 'Burn', hint: 'How it burned.',
    wax: '#b23a12', deep: '#651a04',
    aspect: { part: 'Burn', choices: listed('Razor even', 'Even', 'A little wavy', 'Canoed', 'Needed relighting') },
  }),
  seal({
    name: 'draw', label: 'Draw', hint: 'How it drew.',
    wax: '#0f6257', deep: '#06362f',
    aspect: { part: 'Draw', choices: listed('Tight', 'Firm', 'Just right', 'Easy', 'Loose') },
  }),
  seal({
    name: 'pairing', label: 'Pairing', hint: 'What you had with it, in your own words.',
    wax: '#34408f', deep: '#1a2152',
    aspect: { part: 'Pairing', choices: () => [] },
  }),
]
