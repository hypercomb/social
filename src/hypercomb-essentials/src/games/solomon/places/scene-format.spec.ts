// The scene reader: strict, whole or nothing, and it says why in words.
import { describe, expect, it } from 'vitest'
import {
  SCENE_IMAGE_NOT_YET, SCENE_MAX_BYTES, canonicalScene, checkScene, readScene, sceneReadingOrder, spotAt, spotCentroid,
  type SceneDefinition,
} from './scene-format.js'
import { CHART_ROOM_SCENE, SCENES } from './scenes.js'

/** A deep, plain copy to break. */
const copy = (scene: SceneDefinition): Record<string, any> => JSON.parse(JSON.stringify(scene)) // eslint-disable-line @typescript-eslint/no-explicit-any
const base = (): Record<string, any> => copy(CHART_ROOM_SCENE) // eslint-disable-line @typescript-eslint/no-explicit-any
const refused = (raw: unknown, words?: RegExp | string): void => {
  const reading = checkScene(raw)
  expect(reading.ok, String(JSON.stringify(raw)).slice(0, 120)).toBe(false)
  expect(readScene(raw)).toBeNull()
  if (!reading.ok && words !== undefined) {
    if (typeof words === 'string') expect(reading.why).toBe(words)
    else expect(reading.why).toMatch(words)
  }
}
const spot = (id: string, shape: unknown, extra: Record<string, unknown> = {}): Record<string, unknown> => ({ id, name: id, shape, ...extra })

describe('the built-in scenes', () => {
  it('read and round-trip through the canonical text', () => {
    expect(SCENES.map(scene => scene.id)).toEqual(['solomons-kingdom-lookout', 'solomons-kingdom-chart-room', 'solomons-kingdom-painting'])
    for (const scene of SCENES) {
      const read = readScene(copy(scene))
      expect(read, scene.id).toEqual(scene)
      expect(canonicalScene(read!)).toBe(canonicalScene(scene))
      expect(readScene(JSON.parse(canonicalScene(scene)))).toEqual(scene)
    }
  })

  it('writes canonical text with sorted keys and no spaces', () => {
    const text = canonicalScene(CHART_ROOM_SCENE)
    expect(text.startsWith('{"aspect":1.6,"id":"solomons-kingdom-chart-room","kind":"scene","light":"night","name":')).toBe(true)
    expect(text).toBe(JSON.stringify(JSON.parse(text)))
  })

  it('never names a spot the same as the scene it opens', () => {
    const names = new Map(SCENES.map(scene => [scene.id, scene.name]))
    expect(CHART_ROOM_SCENE.spots.find(entry => entry.id === 'painting')!.name).not.toBe(names.get('solomons-kingdom-painting'))
  })
})

describe('the reader refuses a scene whole', () => {
  it('thirteen spots', () => {
    const raw = base()
    raw.spots = Array.from({ length: 13 }, (_, index) => spot(`s${index}`, { ellipse: [0.04 + index * 0.07, 0.5, 0.03, 0.03] }))
    refused(raw, /1 to 12 spots/)
  })
  it('no spots', () => { const raw = base(); raw.spots = []; refused(raw) })
  it('a 49-character spot name, an empty one, a control character, a padded one', () => {
    for (const name of ['x'.repeat(49), '', 'line\nbreak', ' padded', 'tab\there', 'bell\u007f']) {
      const raw = base(); raw.spots[0].name = name; refused(raw)
    }
    const raw = base(); raw.spots[0].name = 'x'.repeat(48)
    expect(readScene(raw)).not.toBeNull()
  })
  it('a scene name past 80 characters, a subtitle past 160', () => {
    const named = base(); named.name = 'n'.repeat(81); refused(named)
    const subtitled = base(); subtitled.subtitle = 's'.repeat(161); refused(subtitled)
    const empty = base(); empty.subtitle = ''
    expect(readScene(empty)).not.toBeNull()
  })
  it('words that are empty or too long', () => {
    for (const say of ['', 'w'.repeat(281)]) { const raw = base(); raw.spots[3].say = say; refused(raw) }
  })
  it('a coordinate of -0.01 or 1.01, NaN or Infinity', () => {
    for (const bad of [-0.01, 1.01]) {
      const raw = base(); raw.spots[4].shape.polygon[0] = [bad, 0.03]; refused(raw, /outside the picture/)
      const centre = base(); centre.spots[0].shape.ellipse[0] = bad; refused(centre)
    }
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const raw = base(); raw.spots[0].shape.ellipse[1] = bad; refused(raw, /finite/)
      const aspect = base(); aspect.aspect = bad; refused(aspect)
    }
  })
  it('a 2-point or 13-point polygon', () => {
    const two = base(); two.spots[4].shape.polygon = [[0.76, 0.03], [0.92, 0.21]]; refused(two, /3 to 12 points/)
    const thirteen = base()
    thirteen.spots[4].shape.polygon = Array.from({ length: 13 }, (_, i) => [0.84 + 0.07 * Math.cos(i / 13 * Math.PI * 2), 0.12 + 0.07 * Math.sin(i / 13 * Math.PI * 2)])
    refused(thirteen, /3 to 12 points/)
  })
  it('a zero-area polygon and a bow-tie', () => {
    const flat = base(); flat.spots[4].shape.polygon = [[0.76, 0.03], [0.84, 0.03], [0.92, 0.03]]; refused(flat, /too small/)
    const bow = base(); bow.spots[4].shape.polygon = [[0.76, 0.03], [0.92, 0.21], [0.92, 0.03], [0.76, 0.21]]; refused(bow, /crosses itself/)
  })
  it('an ellipse whose box spills out, or whose radii are out of bounds', () => {
    const spill = base(); spill.spots[0].shape.ellipse = [0.02, 0.5, 0.03, 0.03]; refused(spill, /spills out/)
    const thin = base(); thin.spots[0].shape.ellipse = [0.4, 0.45, 0.019, 0.03]; refused(thin)
    const wide = base(); wide.spots[0].shape.ellipse = [0.5, 0.5, 0.51, 0.03]; refused(wide)
    const short = base(); short.spots[0].shape.ellipse = [0.4, 0.45, 0.03]; refused(short)
    const both = base(); both.spots[0].shape = { ellipse: [0.4, 0.45, 0.03, 0.03], polygon: [[0, 0], [1, 0], [1, 1]] }; refused(both)
  })
  it('duplicate spot ids and a bad id', () => {
    const twice = base(); twice.spots[1].id = twice.spots[0].id; refused(twice, /used twice/)
    for (const id of ['Pin', 'pin spine', 'p'.repeat(33), '', 'pin/spine']) { const raw = base(); raw.spots[0].id = id; refused(raw) }
    for (const id of ['Chart', 'c'.repeat(65), 'a.b', '']) { const raw = base(); raw.id = id; refused(raw) }
  })
  it('both paint and image, or neither, and a bad seed', () => {
    const both = base(); both.picture = { paint: 'chart', seed: 1, image: 'a'.repeat(64) }; refused(both, /not both/)
    const neither = base(); neither.picture = {}; refused(neither)
    for (const seed of [-1, 1.5, 2 ** 31, '7']) { const raw = base(); raw.picture.seed = seed; refused(raw) }
    const extra = base(); extra.picture.tint = 'red'; refused(extra, /unknown field "tint"/)
  })
  it('a picture by signature, with words: this version paints its scenes only', () => {
    const raw = base(); raw.picture = { image: 'a'.repeat(64) }
    refused(raw, SCENE_IMAGE_NOT_YET)
    for (const image of ['A'.repeat(64), 'a'.repeat(63), 'https://example.com/picture.png', `${'a'.repeat(60)}.png`]) {
      const bad = base(); bad.picture = { image }; refused(bad, /signature/)
    }
  })
  it('an unknown key at any level, including "at"', () => {
    const top = base(); top.at = 'island/chart-door'; refused(top, /unknown field "at"/)
    const inSpot = base(); inSpot.spots[0].at = 'x'; refused(inSpot, /unknown field "at"/)
  })
  it('more than 16 KiB', () => {
    const padded = base(); padded.subtitle = 'x'.repeat(SCENE_MAX_BYTES)
    refused(padded, /larger than 16 KiB/)
  })
  it('nesting deeper than a scene needs', () => {
    const raw = base(); raw.spots[4].shape.polygon[0] = [[[0.76]], 0.03]; refused(raw, /nested deeper/)
  })
  it('version 2, another kind, a non-record, functions and odd values', () => {
    const two = base(); two.version = 2; refused(two, /version 1/)
    const kind = base(); kind.kind = 'world'; refused(kind)
    for (const raw of [null, undefined, 7, 'scene', [], new Date()]) refused(raw)
    const fn = base(); fn.spots[0].say = () => 'hi'; refused(fn, /plain data/)
    const yes = base(); yes.light = true; refused(yes)
    const dull = base(); dull.light = 'noon'; refused(dull, /dawn, day, dusk or night/)
  })
  it('a spot whose middle lies inside an earlier spot, or outside its own shape', () => {
    const covered = base(); covered.spots[1].shape.ellipse = [0.404, 0.453, 0.028, 0.045]; refused(covered, /inside "pin-spine"/)
    const hollow = base()
    // A thin L whose area centroid falls in the notch.
    hollow.spots[4].shape.polygon = [[0.6, 0.02], [0.98, 0.02], [0.98, 0.06], [0.64, 0.06], [0.64, 0.4], [0.6, 0.4]]
    refused(hollow, /outside its own shape/)
  })
})

describe('reading forward', () => {
  it('an unknown painter word paints parchment, and the spots still work', () => {
    const raw = base(); raw.picture.paint = 'fresco'
    const scene = readScene(raw)
    expect(scene?.picture).toEqual({ paint: 'parchment', seed: 77 })
    expect(scene?.spots).toEqual(CHART_ROOM_SCENE.spots)
  })
  it('keeps no reference to the raw value', () => {
    const raw = base()
    const scene = readScene(raw)!
    raw.spots[0].name = 'changed'
    expect(scene.spots[0]!.name).toBe('The Spine Stair')
  })
})

describe('choosing a spot', () => {
  it('finds the spot under a point; the first in list order wins', () => {
    for (const entry of CHART_ROOM_SCENE.spots) {
      const [x, y] = spotCentroid(entry.shape)
      expect(spotAt(CHART_ROOM_SCENE, x, y)?.id).toBe(entry.id)
    }
    expect(spotAt(CHART_ROOM_SCENE, 0.02, 0.02)).toBeNull()
  })
  it('orders spots for reading: rows, then left to right', () => {
    const ids = sceneReadingOrder(CHART_ROOM_SCENE).map(index => CHART_ROOM_SCENE.spots[index]!.id)
    expect(ids).toEqual(['painting', 'pin-spine', 'pin-whisperwood', 'pin-wayfarer', 'pin-tidewater'])
  })
})
