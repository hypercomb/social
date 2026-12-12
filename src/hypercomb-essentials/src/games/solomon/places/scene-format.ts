// games/solomon/places/scene-format.ts
//
// The shape of a picture scene: one painted picture filling the view, each
// spot on it an entrance. Where a scene sits is never in its body: it is a
// story seat. The reader is strict: any fault refuses the whole scene and
// says why in words, and nothing is partly kept. Pure: no DOM, no storage.

export const SCENE_VERSION = 1
/** The most a scene may weigh, as UTF-8 JSON. */
export const SCENE_MAX_BYTES = 16 * 1024
export const SCENE_MAX_SPOTS = 12
export const SCENE_MAX_POINTS = 12
/** The deepest nesting a scene needs: scene, spots, spot, shape, polygon, point. */
export const SCENE_MAX_DEPTH = 6
export const SCENE_NAME_MAX = 80
export const SCENE_SUBTITLE_MAX = 160
export const SPOT_NAME_MAX = 48
export const SPOT_SAY_MAX = 280
export const SCENE_ASPECT_MIN = 0.5
export const SCENE_ASPECT_MAX = 2.5
export const SPOT_RADIUS_MIN = 0.02
export const SPOT_RADIUS_MAX = 0.5
/** The smallest polygon a spot may be, in squared fractions of the picture. */
export const SPOT_AREA_MIN = 0.0004
export const SCENE_SEED_MAX = 2 ** 31 - 1
/** Spots are visited in reading order: rows this tall, then left to right. */
export const SCENE_READING_BAND = 0.12

/** Which of our own painters draws the picture. */
export type ScenePainter = 'vista' | 'chart' | 'painting' | 'parchment'
export const SCENE_PAINTERS: readonly ScenePainter[] = ['vista', 'chart', 'painting', 'parchment']
export type SceneLight = 'dawn' | 'day' | 'dusk' | 'night'
export const SCENE_LIGHTS: readonly SceneLight[] = ['dawn', 'day', 'dusk', 'night']
/** The picture: our own procedural art by word, or a picture resource by its signature (never a URL). */
export type ScenePicture =
  | { readonly paint: ScenePainter; readonly seed: number }
  | { readonly image: string }
/** A spot's outline, in fractions 0..1 of the picture box. */
export type SceneShape =
  | { readonly ellipse: readonly [cx: number, cy: number, rx: number, ry: number] }
  | { readonly polygon: readonly (readonly [x: number, y: number])[] }
export interface SceneSpot {
  /** The entrance id. */
  readonly id: string
  /** Its label, and its button's accessible name. */
  readonly name: string
  readonly shape: SceneShape
  /** Said when nothing is seated behind it. */
  readonly say?: string
}
export interface SceneDefinition {
  readonly version: 1
  readonly kind: 'scene'
  /** The place id. */
  readonly id: string
  readonly name: string
  readonly subtitle: string
  readonly picture: ScenePicture
  /** Absent: day. */
  readonly light?: SceneLight
  /** The picture's width over its height. */
  readonly aspect: number
  readonly spots: readonly SceneSpot[]
}

/** A reading: the scene, or the one reason it was refused. */
export type SceneReading =
  | { readonly ok: true; readonly scene: SceneDefinition }
  | { readonly ok: false; readonly why: string }

/** Said when a scene asks for a picture resource: this version paints its scenes only. */
export const SCENE_IMAGE_NOT_YET = 'This scene asks for a picture resource. This version paints its scenes and shows no pictures yet.'

const SCENE_ID = /^[a-z0-9-]{1,64}$/
const SPOT_ID = /^[a-z0-9-]{1,32}$/
const SIGNATURE = /^[a-f0-9]{64}$/
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/
const SCENE_KEYS = new Set(['version', 'kind', 'id', 'name', 'subtitle', 'picture', 'light', 'aspect', 'spots'])
const SPOT_KEYS = new Set(['id', 'name', 'shape', 'say'])

type Point = readonly [number, number]

class Refusal extends Error {}
const refuse = (why: string): never => { throw new Refusal(why) }

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

/** UTF-8 length of a string, counted without any platform encoder. */
function utf8Length(text: string): number {
  let bytes = 0
  for (const character of text) {
    const code = character.codePointAt(0)!
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4
  }
  return bytes
}

/** Walks the raw value once, without recursion: only plain objects, arrays,
 *  strings and finite numbers, no deeper than SCENE_MAX_DEPTH. */
function checkPlainData(raw: unknown): void {
  const stack: { value: unknown; depth: number }[] = [{ value: raw, depth: 1 }]
  while (stack.length) {
    const { value, depth } = stack.pop()!
    if (typeof value === 'string') continue
    if (typeof value === 'number') { if (!Number.isFinite(value)) refuse('A number in the scene is not finite.'); continue }
    const isArray = Array.isArray(value)
    if (!isArray && !isPlainObject(value)) refuse('The scene holds something that is not plain data.')
    if (depth > SCENE_MAX_DEPTH) refuse(`The scene is nested deeper than ${SCENE_MAX_DEPTH}.`)
    const children = isArray ? value as unknown[] : Object.values(value as Record<string, unknown>)
    for (const child of children) stack.push({ value: child, depth: depth + 1 })
  }
}

function onlyKeys(record: Record<string, unknown>, allowed: ReadonlySet<string>, where: string): void {
  for (const key of Object.keys(record)) if (!allowed.has(key)) refuse(`${where} has an unknown field "${key}".`)
}

function text(value: unknown, min: number, max: number, what: string): string {
  if (typeof value !== 'string') refuse(`${what} must be text.`)
  const words = value as string
  const length = [...words].length
  if (length < min || length > max) refuse(min > 0 ? `${what} must be ${min} to ${max} characters long.` : `${what} must be at most ${max} characters long.`)
  if (CONTROL.test(words)) refuse(`${what} holds a control character.`)
  if (words !== words.trim()) refuse(`${what} starts or ends with a space.`)
  return words
}

const inUnit = (value: number): boolean => value >= 0 && value <= 1

function finite(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) refuse(`${what} must be a finite number.`)
  return value as number
}

function point(value: unknown, where: string): Point {
  if (!Array.isArray(value) || value.length !== 2) refuse(`${where}: each point must be two numbers.`)
  const [x, y] = [finite((value as unknown[])[0], where), finite((value as unknown[])[1], where)]
  if (!inUnit(x) || !inUnit(y)) refuse(`${where}: a point lies outside the picture.`)
  return [x, y]
}

/** Twice the signed area of a polygon. */
function doubledArea(points: readonly Point[]): number {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]!, [x2, y2] = points[(i + 1) % points.length]!
    sum += x1 * y2 - x2 * y1
  }
  return sum
}

const orientation = (a: Point, b: Point, c: Point): number => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
const onSegment = (a: Point, b: Point, c: Point): boolean =>
  Math.min(a[0], b[0]) <= c[0] && c[0] <= Math.max(a[0], b[0]) && Math.min(a[1], b[1]) <= c[1] && c[1] <= Math.max(a[1], b[1])

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const o1 = orientation(a, b, c), o2 = orientation(a, b, d), o3 = orientation(c, d, a), o4 = orientation(c, d, b)
  if (o1 !== o2 && o3 !== o4) return true
  return (o1 === 0 && onSegment(a, b, c)) || (o2 === 0 && onSegment(a, b, d)) || (o3 === 0 && onSegment(c, d, a)) || (o4 === 0 && onSegment(c, d, b))
}

function shape(value: unknown, where: string): SceneShape {
  if (!isPlainObject(value)) refuse(`${where}: the shape must be an ellipse or a polygon.`)
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length !== 1 || (keys[0] !== 'ellipse' && keys[0] !== 'polygon')) refuse(`${where}: the shape must be one ellipse or one polygon.`)
  if (keys[0] === 'ellipse') {
    const raw = record['ellipse']
    if (!Array.isArray(raw) || raw.length !== 4) refuse(`${where}: an ellipse is four numbers.`)
    const [cx, cy, rx, ry] = (raw as unknown[]).map(part => finite(part, where)) as [number, number, number, number]
    if (!inUnit(cx) || !inUnit(cy)) refuse(`${where}: the ellipse's centre lies outside the picture.`)
    if (rx < SPOT_RADIUS_MIN || rx > SPOT_RADIUS_MAX || ry < SPOT_RADIUS_MIN || ry > SPOT_RADIUS_MAX) refuse(`${where}: an ellipse's radii are ${SPOT_RADIUS_MIN} to ${SPOT_RADIUS_MAX}.`)
    if (!inUnit(cx - rx) || !inUnit(cx + rx) || !inUnit(cy - ry) || !inUnit(cy + ry)) refuse(`${where}: the ellipse spills out of the picture.`)
    return { ellipse: [cx, cy, rx, ry] }
  }
  const raw = record['polygon']
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > SCENE_MAX_POINTS) refuse(`${where}: a polygon has 3 to ${SCENE_MAX_POINTS} points.`)
  const points = (raw as unknown[]).map(entry => point(entry, where))
  const n = points.length
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue
    if (segmentsCross(points[i]!, points[(i + 1) % n]!, points[j]!, points[(j + 1) % n]!)) refuse(`${where}: the polygon crosses itself.`)
  }
  if (Math.abs(doubledArea(points)) / 2 < SPOT_AREA_MIN) refuse(`${where}: the polygon is too small to choose.`)
  return { polygon: points }
}

/** The middle of a spot's shape: an ellipse's centre, a polygon's area centroid. */
export function spotCentroid(spotShape: SceneShape): Point {
  if ('ellipse' in spotShape) return [spotShape.ellipse[0], spotShape.ellipse[1]]
  const points = spotShape.polygon
  const doubled = doubledArea(points)
  if (doubled === 0) {
    const sum = points.reduce((total, [x, y]) => [total[0] + x, total[1] + y] as const, [0, 0] as const)
    return [sum[0] / points.length, sum[1] / points.length]
  }
  let cx = 0, cy = 0
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]!, [x2, y2] = points[(i + 1) % points.length]!
    const cross = x1 * y2 - x2 * y1
    cx += (x1 + x2) * cross
    cy += (y1 + y2) * cross
  }
  return [cx / (3 * doubled), cy / (3 * doubled)]
}

/** The box around a spot's shape, as [left, top, right, bottom] fractions. */
export function spotBounds(spotShape: SceneShape): readonly [number, number, number, number] {
  if ('ellipse' in spotShape) {
    const [cx, cy, rx, ry] = spotShape.ellipse
    return [cx - rx, cy - ry, cx + rx, cy + ry]
  }
  const xs = spotShape.polygon.map(([x]) => x), ys = spotShape.polygon.map(([, y]) => y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** Whether a point (fractions of the picture) lies inside a spot's shape. */
export function spotContains(spotShape: SceneShape, x: number, y: number): boolean {
  if ('ellipse' in spotShape) {
    const [cx, cy, rx, ry] = spotShape.ellipse
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
  }
  let inside = false
  const points = spotShape.polygon
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]!, [xj, yj] = points[j]!
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function picture(value: unknown): ScenePicture {
  if (!isPlainObject(value)) refuse('The picture must say how it is painted.')
  const record = value as Record<string, unknown>
  const keys = Object.keys(record)
  const painted = 'paint' in record, imaged = 'image' in record
  if (painted === imaged) refuse('The picture must name a painter or a picture resource, and not both.')
  if (imaged) {
    if (keys.length !== 1) refuse('A picture resource carries only its signature.')
    if (typeof record['image'] !== 'string' || !SIGNATURE.test(record['image'])) refuse('A picture resource must be named by its signature: 64 lowercase hex characters.')
    return refuse(SCENE_IMAGE_NOT_YET)
  }
  onlyKeys(record, new Set(['paint', 'seed']), 'The picture')
  if (typeof record['paint'] !== 'string') refuse('The painter must be named by a word.')
  const seed = record['seed']
  if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 0 || seed > SCENE_SEED_MAX) refuse(`The picture's seed must be a whole number from 0 to ${SCENE_SEED_MAX}.`)
  // A painter word this version does not know is paint, not behaviour: the
  // scene is drawn on parchment and its spots still work.
  const word = record['paint'] as string
  const paint = (SCENE_PAINTERS as readonly string[]).includes(word) ? word as ScenePainter : 'parchment'
  return { paint, seed: seed as number }
}

function spot(value: unknown, index: number): SceneSpot {
  const where = `Spot ${index + 1}`
  if (!isPlainObject(value)) refuse(`${where} must be a record.`)
  const record = value as Record<string, unknown>
  onlyKeys(record, SPOT_KEYS, where)
  if (typeof record['id'] !== 'string' || !SPOT_ID.test(record['id'])) refuse(`${where}: its id must be 1 to 32 lowercase letters, digits or dashes.`)
  const id = record['id'] as string
  const name = text(record['name'], 1, SPOT_NAME_MAX, `${where}'s name`)
  const outline = shape(record['shape'], where)
  if (!('say' in record)) return { id, name, shape: outline }
  return { id, name, shape: outline, say: text(record['say'], 1, SPOT_SAY_MAX, `${where}'s words`) }
}

function readWhole(raw: unknown): SceneDefinition {
  checkPlainData(raw)
  if (!isPlainObject(raw)) refuse('A scene must be a record.')
  const record = raw as Record<string, unknown>
  if (utf8Length(JSON.stringify(record)) > SCENE_MAX_BYTES) refuse(`The scene is larger than ${SCENE_MAX_BYTES / 1024} KiB.`)
  onlyKeys(record, SCENE_KEYS, 'The scene')
  if (record['version'] !== SCENE_VERSION) refuse(`This version reads scenes of version ${SCENE_VERSION} only.`)
  if (record['kind'] !== 'scene') refuse('A scene must say its kind is "scene".')
  if (typeof record['id'] !== 'string' || !SCENE_ID.test(record['id'])) refuse('The scene id must be 1 to 64 lowercase letters, digits or dashes.')
  const name = text(record['name'], 1, SCENE_NAME_MAX, "The scene's name")
  const subtitle = text(record['subtitle'], 0, SCENE_SUBTITLE_MAX, "The scene's subtitle")
  const art = picture(record['picture'])
  let light: SceneLight | undefined
  if ('light' in record) {
    if (!(SCENE_LIGHTS as readonly unknown[]).includes(record['light'])) refuse('The light must be dawn, day, dusk or night.')
    light = record['light'] as SceneLight
  }
  const aspect = finite(record['aspect'], 'The aspect')
  if (aspect < SCENE_ASPECT_MIN || aspect > SCENE_ASPECT_MAX) refuse(`The aspect must be ${SCENE_ASPECT_MIN} to ${SCENE_ASPECT_MAX}.`)
  const rawSpots = record['spots']
  if (!Array.isArray(rawSpots) || rawSpots.length < 1 || rawSpots.length > SCENE_MAX_SPOTS) refuse(`A scene has 1 to ${SCENE_MAX_SPOTS} spots.`)
  const spots = (rawSpots as unknown[]).map(spot)
  const seen = new Set<string>()
  spots.forEach((entry, index) => {
    if (seen.has(entry.id)) refuse(`Spot ${index + 1}: the id "${entry.id}" is used twice.`)
    seen.add(entry.id)
    const [x, y] = spotCentroid(entry.shape)
    if (!spotContains(entry.shape, x, y)) refuse(`Spot ${index + 1}: its middle lies outside its own shape, so it cannot be chosen there.`)
    const earlier = spots.slice(0, index).find(other => spotContains(other.shape, x, y))
    if (earlier) refuse(`Spot ${index + 1}: its middle lies inside "${earlier.id}", so it cannot be chosen there.`)
  })
  return {
    version: SCENE_VERSION, kind: 'scene', id: record['id'] as string, name, subtitle, picture: art,
    ...(light ? { light } : {}), aspect, spots,
  }
}

/** Reads a scene strictly, saying why when it refuses. */
export function checkScene(raw: unknown): SceneReading {
  try {
    return { ok: true, scene: readWhole(raw) }
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, why: error.message }
    return { ok: false, why: 'The scene could not be read.' }
  }
}

/** Reads a scene strictly: any fault refuses it whole. */
export function readScene(raw: unknown): SceneDefinition | null {
  const reading = checkScene(raw)
  return reading.ok ? reading.scene : null
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).filter(key => record[key] !== undefined).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

/** The scene's canonical text: sorted keys, no spaces. Its identity is the signature of these bytes. */
export function canonicalScene(scene: SceneDefinition): string { return canonicalJson(scene) }

/** The spot under a point (fractions of the picture); the first in list order wins. */
export function spotAt(scene: SceneDefinition, x: number, y: number): SceneSpot | null {
  return scene.spots.find(entry => spotContains(entry.shape, x, y)) ?? null
}

/** Spot indices in reading order: rows SCENE_READING_BAND tall, top to bottom, then left to right. */
export function sceneReadingOrder(scene: SceneDefinition): number[] {
  const keyed = scene.spots.map((entry, index) => {
    const [x, y] = spotCentroid(entry.shape)
    return { index, band: Math.floor(y / SCENE_READING_BAND), x }
  })
  return keyed.sort((a, b) => a.band - b.band || a.x - b.x || a.index - b.index).map(entry => entry.index)
}
