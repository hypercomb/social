/** The island on screen: the canvas, the camera, the minimap, the dialogs and
 *  the resident chat, drawn over the model in rpg-overworld.ts. */

import { BURST_LIFE, IslandPainter, canvasContext, type IslandCamera, type WandBurst } from '../art/island-paint.js'
import { VEIL_ZOOM, veilCanvasPicture, type VeilDirection, type VeilLeg, type VeilPicture } from './place-veil.js'
import { drawPlace, type PlaceGlow } from '../art/island-places.js'
import { LIVE_ACTIVITIES, LIVE_PROPS, PROP_LIGHT, drawDial, drawProp, drawTool, paintSky, type SkyLight } from '../art/living-paint.js'
import { BAKED_LOOKS, islandFeatures, type IslandFeature } from '../art/island-features.js'
import { ridgeCrest } from '../art/island-relief.js'
import { drawWalker, lookFor, wrenWalkerLook } from '../art/island-sprites.js'
import { playChestReveal } from '../art/island-treasure.js'
import type { CommunityPatch } from '../hive/patch-pool.js'
import { thumbnail } from './patch-gallery.js'
import { stones, litKey, fitsLoft } from './waystones.js'
import { appendResidentTurn, askResident, readResidentTalk, type ResidentTalk, type ResidentTurn } from '../hive/resident-chat.js'
import type { EntranceLook, PlaceSprite } from '../places/look-words.js'
import type { LivingContent, LivingProp } from '../places/living-world.js'
import {
  RELIC_LORE, RpgOverworld, SEVENFOLD_VALLEY, TIER_WORDS, componentName,
  type ShrineComponent, type WorldCache, type WorldDefinition, type WorldEncounter, type WorldHooks, type WorldInput,
  type WorldNews, type WorldPerson, type WorldPlace, type WorldPlot, type WorldResident, type WorldShrine, type WorldSnapshot,
} from '../places/rpg-overworld.js'

/** What a bubble beside a place holds: a line for a while, or a question with
 *  its choices until it is answered or walked away from. */
interface WorldSpeech { key: string; until: number; text?: string; nodes?: () => Node[] }
/** Walk this close to a signpost and it shows what it says. */
const SIGN_READ = 1.9

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}
function button(text: string, action: () => void, className = ''): HTMLButtonElement {
  const node = element('button', className, text)
  node.type = 'button'; node.addEventListener('click', action)
  return node
}
const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value))
/** A figure's feet stand a little below its position, at the foot of its collision box. */
const FOOT = 0.22

function placeDetail(place: WorldEncounter): string {
  return place.kind === 'person' || place.kind === 'resident' ? place.role : place.subtitle
}
function placeLook(place: WorldEncounter, model: RpgOverworld): readonly [PlaceSprite | EntranceLook, PlaceGlow] {
  if (place.kind === 'door' && place.look) return [place.look, null]
  if (place.kind === 'shrine') {
    const state = model.shrineStatus(place.id)
    return [place.id === 'pyramid-shrine' ? 'pyramid' : 'shrine', state === 'open' ? 'open' : state === 'ready' ? 'ready' : null]
  }
  if (place.kind === 'dungeon') return ['cavern', null]
  if (place.kind === 'plot') return ['plot', null]
  // A chest that has been filled again since it was opened stands shut once more.
  if (place.kind === 'cache') return [model.cacheFull(place) ? 'cache' : 'cache-open', null]
  return ['sign', null]
}
const MINIMAP_DOT: Readonly<Record<WorldEncounter['kind'], string | null>> = {
  shrine: '#ffd978', dungeon: '#e8c79a', plot: '#bfe3ff', cache: '#f2c96b', door: '#c9a0dc', person: null, resident: null, sign: null,
}
const AREA_MINIMAP_DOT = '#8fcf9a'
const PERSON_MINIMAP_DOT = '#fff4d6'
/** How long a piece of news stays up, in seconds of play. */
const NEWS_SECONDS = 9
const NEWS_EYEBROW: Readonly<Record<WorldNews['kind'], string>> = { stage: 'THE PLACE HAS GROWN', rumour: 'A RUMOUR', secret: 'A SECRET FOUND' }
const PHASE_WORDS = { dawn: 'Dawn', day: 'Day', dusk: 'Dusk', night: 'Night' } as const
const WEATHER_WORDS = { clear: 'Clear', mist: 'Mist', rain: 'Rain' } as const
/** How often the things a place has built, and the glints, are looked at again. */
const PROPS_CHECK_SECONDS = 1

/** Someone with a day of their own: drawn wide, so what they carry fits beside them. */
interface LivingFigure { ctx: CanvasRenderingContext2D; walker: CanvasRenderingContext2D; drawn: string; x: number; y: number; label: HTMLElement; words: string }
/** Something standing on the ground. It gets its element the first time it
 *  comes on screen, and is left alone while it is off it. */
interface GroundMark { x: number; y: number; lift: number; node: HTMLDivElement | null; tile: number }
interface LivingPropMark extends GroundMark { prop: LivingProp; ctx: CanvasRenderingContext2D | null; drawn: string }

/** The shrine's sigil is one hexagon standing on a point: a heart cell half
 *  its size, and six wedges between the heart and the rim, each wedge a
 *  trapezoid with its long side on the rim. Wedge `k` runs clockwise from
 *  the rim corner at the top. Exported for the gains role (2)'s
 *  ItemsTable/GainScreen, which draws the same pattern for a held piece
 *  outside the shrine bubble. */
export function shrinePolygon(component: ShrineComponent): { x: number; y: number }[] {
  const point = (angle: number, radius: number) => ({ x: 120 + Math.cos(angle * Math.PI / 180) * radius, y: 120 + Math.sin(angle * Math.PI / 180) * radius })
  if (component.kind === 'hexagon') return Array.from({ length: 6 }, (_, i) => point(-90 + i * 60, 50))
  const from = -90 + (component.kind === 'triangle' ? component.point : 0) * 60, to = from + 60
  return [point(from, 100), point(to, 100), point(to, 50), point(from, 50)]
}

/** A keyboard-walkable island. The canvases show the land, a camera follows the
 *  player, and people and entrances are real buttons on a layer that moves
 *  with the camera. The shell supplies the animation loop. */
export class RpgOverworldView {
  readonly model: RpgOverworld
  #root: HTMLDivElement | null = null
  #map: HTMLDivElement | null = null
  #layer: HTMLDivElement | null = null
  #ctx: CanvasRenderingContext2D | null = null
  #above: CanvasRenderingContext2D | null = null
  #painter: IslandPainter | null = null
  #minimap: CanvasRenderingContext2D | null = null
  #minimapBase: HTMLCanvasElement | null = null
  #minimapKey = ''
  #regionTitle: HTMLElement | null = null
  #banner: HTMLDivElement | null = null
  #resize: ResizeObserver | null = null
  #player: HTMLCanvasElement | null = null
  #sprite: CanvasRenderingContext2D | null = null
  #spriteKey = ''
  /** The look Wren walks in: 'wren', or a look a whole keepsake set unlocked. */
  #heroLook = 'wren'
  /** The one beside-the-target cue bubble (M9), replacing the old bottom
   *  `.sol-rpg-world-prompt` line — it moves to whatever `model.cue()` names. */
  #cue: HTMLDivElement | null = null
  /** What the cue bubble shows now, so it is rebuilt only when that changes. */
  #cueShown = ''
  #cued: HTMLElement | null = null
  /** A fixed status echo for transient, non-targeted results — a wand cast,
   *  "Entering X.", an unseated portal's empty line — kept separate from the
   *  cue so a message never fights a nearby target's own bubble for space. */
  #status: HTMLDivElement | null = null
  #areaMarkers = new Map<string, HTMLDivElement>()
  #returnMarker: HTMLDivElement | null = null
  #dialog: HTMLDivElement | null = null
  #lastFocus: HTMLElement | null = null
  #places = new Map<string, HTMLButtonElement>()
  #patches: readonly CommunityPatch[] = []
  #updateExhibit?: () => void

  setPatches(patches: readonly CommunityPatch[]): void {
    this.#patches = patches
    this.#updateExhibit?.()
    this.#displayPatches()
  }

  #displayPatches(): void {
    for (const [index, stone] of stones.entries()) {
      const marker = this.#places.get(stone.id)
      if (!marker) continue
      const old = marker.querySelector<HTMLCanvasElement>('.sol-rpg-patch')
      const patch = this.#featured(index)
      if (!patch) { old?.remove(); continue }
      if (old?.dataset['sig'] === patch.sig) continue
      const art = thumbnail(patch.stamp)
      art.className = 'sol-rpg-patch'
      art.dataset['sig'] = patch.sig
      art.title = patch.pubkey.slice(0, 8) + ' @ ' + patch.host
      old?.remove()
      marker.append(art)
    }
  }

  #featured(index: number): CommunityPatch | undefined {
    if (!this.#patches.length) return undefined
    const phase = this.model.clock.day + Number(this.model.clock.dark > 0.35)
    return this.#patches[(index + phase) % this.#patches.length]
  }
  readonly #placeArt = new Map<string, CanvasRenderingContext2D>()
  readonly #placeLooks = new Map<string, string>()
  readonly #bursts: WandBurst[] = []
  #stopReveal: (() => void) | null = null
  /** Speech beside people, signs, shrines and plots: in the world, never in a
   *  dialog. Jaime, 2026-09-11: "these kind of messages should be eradicated
   *  … when there are choices you still want the open view style … if they
   *  ask you a question you can answer and then you can do something
   *  different." A question keeps its bubble open, with its choices inside,
   *  until it is answered or the player walks away. */
  #speechLayer: HTMLDivElement | null = null
  readonly #bubbles = new Map<string, HTMLDivElement>()
  readonly #speech = new Map<string, WorldSpeech>()
  #approachedShrine: string | null = null
  #askSerial = 0
  /** The one resident chat that is open. The model holds that resident still. */
  #chat: { readonly id: string } | null = null
  /** Content that came while something was open, taken once it is closed. */
  #waiting: LivingContent | null = null
  #notice = ''
  readonly #camera: IslandCamera = { x: 0, y: 0, width: 0, height: 0, tile: 32, dpr: 1 }
  /** Where the story's current step happens: a marker bobs over it when it
   *  is on screen, and an arrow on the map's edge points to it when not. */
  #guide: string | null = null
  #guideMark: HTMLDivElement | null = null
  #guideArrow: HTMLDivElement | null = null
  readonly #look = { x: 0, y: 0, ready: false }
  #time = 0
  /** The hour and the weather, laid over everything. */
  #sky: CanvasRenderingContext2D | null = null
  #dial: CanvasRenderingContext2D | null = null
  #dialDrawn = ''
  #hudDay: HTMLElement | null = null
  #hudHour: HTMLElement | null = null
  #secretsButton: HTMLButtonElement | null = null
  #newsStack: HTMLDivElement | null = null
  readonly #newsShown: { node: HTMLElement; until: number }[] = []
  readonly #figures = new Map<string, LivingFigure>()
  readonly #props = new Map<string, LivingPropMark>()
  readonly #glints = new Map<string, GroundMark>()
  #propsAt = -Infinity
  #region = ''
  #pendingRegion = ''
  #pendingFor = 0
  constructor(hooks: WorldHooks, world: WorldDefinition = SEVENFOLD_VALLEY) { this.model = new RpgOverworld(hooks, world) }
  get isDialogOpen(): boolean { return this.#dialog !== null }
  exportState(): WorldSnapshot { return this.model.exportState() }
  restoreState(raw: unknown): void {
    this.closeDialog()
    this.#speech.clear()
    this.#endChat()
    this.#approachedShrine = null
    this.model.restoreState(raw)
    this.#notice = ''
    this.#region = this.model.regionAt()
    if (this.#regionTitle) this.#regionTitle.textContent = this.#region
    // The wand may have changed any baked cell; start the island's bakes from scratch.
    if (this.#painter) this.#painter = this.#islandPainter()
    this.#look.ready = false
    this.refresh()
    this.#draw(0)
  }

  /** The island as the veil sees it: the map's canvases at one cell per
   *  block, scaled around an island point — the entrance you take, or where
   *  you stand when you come back up. Read lazily, from the camera as it is
   *  when the veil draws. */
  leaveLeg(at: { x: number; y: number }, direction: VeilDirection): VeilLeg | null { return this.#veilLeg(at, VEIL_ZOOM[direction].leave) }
  arriveLeg(at: { x: number; y: number }, direction: VeilDirection): VeilLeg | null { return this.#veilLeg(at, VEIL_ZOOM[direction].arrive) }
  #veilLeg(at: { x: number; y: number }, scale: number): VeilLeg | null {
    const map = this.#map, ground = this.#ctx?.canvas, camera = this.#camera
    if (!map || !ground) return null
    const canvases = [ground, this.#above?.canvas].filter((canvas): canvas is HTMLCanvasElement => !!canvas)
    const picture: VeilPicture = {
      get cols() { return Math.ceil(camera.width / camera.tile) },
      get rows() { return Math.ceil(camera.height / camera.tile) },
      paint(ctx, block) { veilCanvasPicture(canvases, this.cols, this.rows).paint(ctx, block) },
    }
    return {
      element: map, picture, scale,
      get origin(): readonly [number, number] {
        return camera.width && camera.height ? [clamp((at.x * camera.tile - camera.x) / camera.width, 0, 1), clamp((at.y * camera.tile - camera.y) / camera.height, 0, 1)] : [0.5, 0.5]
      },
    }
  }

  /** The island's painter, with the ways in its ground draws. */
  #islandPainter(features: readonly IslandFeature[] = this.#features()): IslandPainter {
    return new IslandPainter(this.model.island, (col, row) => this.model.terrainAt(col, row), undefined, { features })
  }
  #features(): IslandFeature[] { return islandFeatures(this.model.world, (col, row) => this.model.terrainAt(col, row), ridgeCrest(this.model.island)) }

  mount(host: HTMLElement): void {
    this.dispose()
    const land = this.model.island
    const root = element('div', 'sol-rpg-world')
    root.append(element('style', '', WORLD_STYLE))
    const heading = element('div', 'sol-rpg-world-heading')
    this.#region = this.model.regionAt()
    this.#regionTitle = element('h2', '', this.#region)
    heading.append(element('span', 'sol-rpg-eyebrow', 'THE ISLAND ABOVE'), this.#regionTitle, element('p', '', 'Meet its people. Learn the signs. Open the way below.'))
    const journal = button('Knowledge journal', () => {
      if (this.model.hooks.onItems) this.model.hooks.onItems()
      else this.#openJournal()
    }, 'sol-rpg-journal')
    heading.append(journal); root.append(heading)
    const map = element('div', 'sol-rpg-map')
    this.#map = map
    map.setAttribute('role', 'group'); map.setAttribute('aria-label', 'Island map. Move with arrow keys or W A S D; the view follows you. Walk into a marked entrance to enter. Interact with nearby people and shrines for options. Z raises the wand at the cell in front of you.')
    const canvas = element('canvas', 'sol-rpg-canvas')
    canvas.setAttribute('aria-hidden', 'true')
    this.#ctx = canvasContext(canvas)
    const features = this.#features()
    this.#painter = this.#islandPainter(features)
    const baked = new Set(features.filter(feature => feature.baked).map(feature => feature.place))
    const layer = element('div', 'sol-rpg-layer')
    this.#layer = layer
    const speech = element('div', 'sol-rpg-speech')
    speech.setAttribute('aria-live', 'polite')
    this.#speechLayer = speech
    for (const place of this.model.encounters) {
      const marker = button('', () => this.interact(place.id), `sol-rpg-place sol-rpg-place-${place.kind}`)
      marker.setAttribute('aria-label', `${place.name}, ${placeDetail(place)}`)
      const walker = place.kind === 'person' || place.kind === 'resident'
      // Someone with a day of their own is drawn wide: what they carry reaches out beside them.
      const living = place.kind === 'resident' && this.model.doing(place.id) !== null
      const art = element('canvas', living ? 'sol-rpg-figure sol-rpg-figure-wide' : walker ? 'sol-rpg-figure' : 'sol-rpg-sprite')
      art.width = living ? 128 : walker ? 64 : 96; art.height = 96
      art.setAttribute('aria-hidden', 'true')
      const artContext = canvasContext(art)
      const label = element('span', 'sol-rpg-place-label', place.name)
      if (artContext && living) {
        const scratch = element('canvas', '')
        scratch.width = 64; scratch.height = 96
        const walkerContext = canvasContext(scratch)
        if (walkerContext) this.#figures.set(place.id, { ctx: artContext, walker: walkerContext, drawn: '', x: NaN, y: NaN, label, words: place.name })
      } else if (artContext && walker) drawWalker(artContext, lookFor(place.id, place.color), 'down', 0)
      else if (artContext) this.#placeArt.set(place.id, artContext)
      // A door with no look is drawn by the house it sits in; a baked look is drawn by the ground.
      if (place.kind === 'door' && (!place.look || BAKED_LOOKS.has(place.look))) art.hidden = true
      // A cave the ground draws needs no sprite of its own either.
      if (baked.has(place.id)) art.hidden = true
      if (place.kind === 'door' && place.look) marker.dataset['look'] = place.look
      marker.style.zIndex = String(Math.round(place.y * 10))
      marker.append(art, label)
      this.#places.set(place.id, marker); layer.append(marker)
      if (place.kind !== 'dungeon' && place.kind !== 'cache' && place.kind !== 'door') {
        const bubble = element('div', `sol-rpg-bubble sol-rpg-bubble-${place.kind}`)
        bubble.dataset['for'] = place.id
        speech.append(bubble)
        this.#bubbles.set(place.id, bubble)
      }
    }
    for (const area of this.model.world.areas) {
      const marker = element('div', 'sol-rpg-area')
      marker.dataset['for'] = area.id
      marker.append(element('span', 'sol-rpg-area-label', area.name))
      marker.setAttribute('aria-hidden', 'true')
      this.#areaMarkers.set(area.id, marker); layer.append(marker)
    }
    if (this.model.hooks.onReturn) {
      const back = element('div', 'sol-rpg-return')
      back.textContent = 'Return'
      back.setAttribute('role', 'img')
      back.setAttribute('aria-label', 'Walk here to return through the entrance')
      this.#returnMarker = back
      layer.append(back)
    }
    this.#player = element('canvas', 'sol-rpg-player')
    this.#player.width = 64; this.#player.height = 96
    this.#player.setAttribute('role', 'img'); this.#player.setAttribute('aria-label', 'You')
    this.#sprite = canvasContext(this.#player)
    this.#spriteKey = ''
    layer.append(this.#player)
    const above = element('canvas', 'sol-rpg-canvas sol-rpg-above')
    above.setAttribute('aria-hidden', 'true')
    this.#above = canvasContext(above)
    const sky = element('canvas', 'sol-rpg-canvas sol-rpg-sky')
    sky.setAttribute('aria-hidden', 'true')
    this.#sky = canvasContext(sky)
    const hud = element('div', 'sol-rpg-hud')
    const dial = element('canvas', 'sol-rpg-dial')
    dial.width = 96; dial.height = 96
    dial.setAttribute('aria-hidden', 'true')
    this.#dial = canvasContext(dial)
    this.#dialDrawn = ''
    const words = element('div', 'sol-rpg-hud-words')
    this.#hudDay = element('span', 'sol-rpg-hud-day')
    this.#hudHour = element('span', 'sol-rpg-hud-hour')
    words.append(this.#hudDay, this.#hudHour)
    this.#secretsButton = button('', () => this.#openSecrets(), 'sol-rpg-secrets')
    this.#secretsButton.hidden = true
    hud.append(dial, words, this.#secretsButton)
    this.#newsStack = element('div', 'sol-rpg-news')
    this.#newsStack.setAttribute('aria-live', 'polite')
    this.#banner = element('div', 'sol-rpg-region')
    this.#banner.setAttribute('aria-hidden', 'true')
    const minimap = element('canvas', 'sol-rpg-minimap')
    minimap.setAttribute('aria-hidden', 'true')
    minimap.width = land.cols; minimap.height = land.rows
    this.#minimap = canvasContext(minimap)
    this.#minimapBase = this.#minimap ? this.#painter.minimap() : null
    this.#cue = element('div', 'sol-rpg-cue')
    this.#cue.hidden = true
    layer.append(this.#cue)
    this.#guideMark = element('div', 'sol-rpg-guide-mark')
    this.#guideMark.hidden = true
    this.#guideMark.setAttribute('aria-hidden', 'true')
    layer.append(this.#guideMark)
    this.#guideArrow = element('div', 'sol-rpg-guide-arrow')
    this.#guideArrow.hidden = true
    this.#guideArrow.setAttribute('aria-hidden', 'true')
    this.#guideArrow.append(element('span', 'sol-rpg-guide-pointer'), element('span', 'sol-rpg-guide-label'))
    map.append(canvas, layer, above, sky, speech, this.#banner, hud, this.#newsStack, minimap, this.#guideArrow)
    this.#status = element('div', 'sol-rpg-status')
    this.#status.setAttribute('aria-live', 'polite')
    const controls = element('div', 'sol-rpg-world-controls')
    controls.append(element('span', '', 'WASD / arrows · Walk'), button('E · Interact or search', () => this.interact()), button('Z · Wand', () => this.cast()))
    root.append(map, this.#status, controls)
    host.append(root); this.#root = root
    this.#layout(); this.refresh(); this.#fit()
    this.#displayPatches()
    if (typeof ResizeObserver !== 'undefined') {
      this.#resize = new ResizeObserver(() => this.#fit())
      this.#resize.observe(map)
    }
  }

  update(dt: number, input: WorldInput = {}): void {
    if (this.isDialogOpen) return
    const beforeX = this.model.player.x, beforeY = this.model.player.y
    const pushResult = this.model.update(dt, input)
    const moved = beforeX !== this.model.player.x || beforeY !== this.model.player.y
    if (moved) {
      this.#notice = ''
      this.#offerNearbyShrine()
    }
    if (pushResult) this.#notice = pushResult.message
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0
    this.#time += step
    for (const burst of this.#bursts) burst.age += step
    while (this.#bursts.length && this.#bursts[0]!.age >= BURST_LIFE) this.#bursts.shift()
    if (this.#player) this.#player.dataset['moving'] = String(moved)
    for (const news of this.model.takeNews()) this.#announce(news)
    this.#trackRegion(step)
    this.refresh()
    this.#draw(step)
  }

  /** Raises the wand at the cell in front of the player. */
  cast(): void {
    if (this.isDialogOpen) return
    const target = this.model.wandTarget()
    const result = this.model.cast()
    const change = result.wand
    if (change && this.#painter) {
      this.#painter.invalidate(change.col, change.row)
      // A way in may stand on the cell: measure its footprint on the ground anew.
      this.#painter.setFeatures(this.#features())
      if (change.seal) {
        const land = this.model.island
        for (const seal of this.model.sealCells(land.stampOf[change.row * land.cols + change.col] ?? -1)) this.#painter.invalidate(seal.col, seal.row)
      }
    }
    const lays = change?.terrain === 'laid' || change?.terrain === 'stone' || change?.terrain === 'crack'
    this.#bursts.push({ x: target.col + 0.5, y: target.row + 0.5, age: 0, kind: !change ? 'deny' : lays ? 'lay' : 'lift' })
    this.#notice = result.message
    this.refresh()
    this.#draw(0.0001)
  }

  /** Dresses Wren in a look on the island: 'wren', or a look a keepsake set unlocked. */
  setHeroLook(word: string): void {
    if (word === this.#heroLook) return
    this.#heroLook = word
    if (this.#player) this.refresh()
  }

  refresh(): void {
    const tile = this.#camera.tile
    const { player } = this.model
    if (this.#player) {
      this.#player.style.left = `${player.x * tile}px`
      this.#player.style.top = `${(player.y + FOOT) * tile}px`
      this.#player.style.zIndex = String(Math.round(player.y * 10))
      this.#player.dataset['facing'] = player.facing
      const step = this.#player.dataset['moving'] === 'true' ? Math.floor(this.#time * 8) % 4 : 0
      const key = `${this.#heroLook}:${player.facing}:${step}`
      if (this.#sprite && key !== this.#spriteKey) {
        this.#spriteKey = key
        drawWalker(this.#sprite, wrenWalkerLook(this.#heroLook), player.facing, step)
      }
    }
    for (const shrine of this.model.world.shrines) {
      const marker = this.#places.get(shrine.id)
      if (marker) marker.dataset['state'] = this.model.shrineStatus(shrine.id)
    }
    for (const place of this.model.encounters) {
      const marker = this.#places.get(place.id)
      if (!marker) continue
      const close = Math.hypot(player.x - place.x, player.y - place.y) < 4
      if (close !== ('near' in marker.dataset)) {
        if (close) marker.dataset['near'] = ''
        else delete marker.dataset['near']
      }
      const art = this.#placeArt.get(place.id)
      if (!art) continue
      const [sprite, glow] = placeLook(place, this.model)
      const look = `${sprite}:${glow}`
      if (this.#placeLooks.get(place.id) === look) continue
      this.#placeLooks.set(place.id, look)
      drawPlace(art, sprite, glow)
    }
    this.#walkFigures()
    this.#keepProps()
    this.#keepHud()
    for (const place of this.model.encounters) {
      const bubble = this.#bubbles.get(place.id)
      if (!bubble) continue
      const distance = Math.hypot(player.x - place.x, player.y - place.y)
      const spoken = this.#speech.get(place.id)
      if (spoken && (spoken.until < this.#time || distance > 4.5)) this.#speech.delete(place.id)
      const speech = this.#speech.get(place.id)
      if (place.kind === 'resident' && this.model.doing(place.id)) {
        // The bubble walks with whoever is speaking.
        bubble.style.left = `${place.x * tile}px`
        bubble.style.top = `${(place.y + FOOT) * tile}px`
      }
      const signText = place.kind === 'sign' && distance < SIGN_READ ? place.text : ''
      const key = speech?.key ?? (signText ? `sign:${place.id}` : '')
      // Keep the words while fading out, so the bubble does not empty as it goes.
      if (key && bubble.dataset['key'] !== key) {
        bubble.dataset['key'] = key
        if (speech?.nodes) bubble.replaceChildren(...speech.nodes())
        else bubble.textContent = speech?.text ?? signText
      }
      bubble.classList.toggle('is-shown', !!key)
      bubble.classList.toggle('is-live', !!speech?.nodes)
      // A bubble near the top of the view opens downward, so it stays on screen.
      bubble.classList.toggle('is-below', this.#camera.height > 0 && place.y * tile - this.#camera.y < this.#camera.height * 0.42)
    }
    if (this.#status) this.#status.textContent = this.#notice
      || (this.model.world === SEVENFOLD_VALLEY ? 'Walk the valley. Mira, by the west path, has your first clue.' : `Walk ${this.model.world.name}.`)
    const cue = this.model.cue()
    if (this.#cue) {
      this.#cue.hidden = !cue
      if (cue) {
        const shown = `${cue.id}|${cue.words}|${cue.leadsIn}`
        if (this.#cueShown !== shown) {
          this.#cueShown = shown
          this.#cue.replaceChildren(document.createTextNode(cue.words))
          const inside = cue.leadsIn ? this.#insideMap(cue.id) : null
          if (inside) this.#cue.append(inside)
        }
        this.#cue.dataset['action'] = cue.action
        this.#cue.style.left = `${cue.x * tile}px`
        this.#cue.style.top = `${(cue.y + FOOT) * tile}px`
        this.#cue.classList.toggle('is-below', this.#camera.height > 0 && cue.y * tile - this.#camera.y < this.#camera.height * 0.42)
      }
    }
    for (const area of this.model.world.areas) this.#areaMarkers.get(area.id)?.classList.toggle('is-near', cue?.id === area.id)
    // Whatever the cue names says its name there: its own label steps aside.
    const cued = cue?.action === 'act' ? this.#places.get(cue.id) ?? null : null
    if (cued !== this.#cued) {
      this.#cued?.removeAttribute('data-cued')
      cued?.setAttribute('data-cued', '')
      this.#cued = cued
    }
    if (this.#chat && !this.#speech.has(this.#chat.id)) this.#endChat()
    if (this.#waiting && !this.#occupied) this.setLiving(this.#waiting)
  }

  /** Something is open, or being said: drawing everyone anew would take it away. */
  get #occupied(): boolean { return this.isDialogOpen || this.#speech.size > 0 }
  /** The resident who was being spoken with may walk on. */
  #endChat(): void {
    if (!this.#chat) return
    this.#chat = null
    this.model.speakingWith(null)
  }

  /** Takes a new set of living-world members, as a gather admitted it. When
   *  who stands in this world changed, everyone is drawn anew. It waits while
   *  the traveller has something open. */
  setLiving(content: LivingContent): void {
    if (this.#root && this.#occupied) { this.#waiting = content; return }
    this.#waiting = null
    const changed = this.model.setLiving(content)
    this.#propsAt = -Infinity
    const host = this.#root?.parentElement
    if (!changed || !host) { if (this.#root) this.refresh(); return }
    const focused = [...this.#places].find(([, marker]) => marker === document.activeElement)?.[0]
    const news = this.#newsShown.splice(0)
    this.mount(host)
    for (const card of news) { this.#newsStack?.append(card.node); this.#newsShown.push(card) }
    if (focused) this.#places.get(focused)?.focus({ preventScroll: true })
  }

  /** Puts everyone with a day of their own where they are this moment, facing
   *  the way they walk, with whatever they are busy with in their hands. */
  #walkFigures(): void {
    const tile = this.#camera.tile
    for (const place of this.model.encounters) {
      if (place.kind !== 'resident') continue
      const figure = this.#figures.get(place.id)
      const marker = this.#places.get(place.id)
      const now = this.model.doing(place.id)
      if (!figure || !marker || !now) continue
      if (figure.x !== place.x || figure.y !== place.y) {
        figure.x = place.x; figure.y = place.y
        marker.style.left = `${place.x * tile}px`
        marker.style.top = `${(place.y + FOOT) * tile}px`
        marker.style.zIndex = String(Math.round(place.y * 10))
      }
      if (marker.hidden) continue
      const step = now.moving ? Math.floor(this.#time * 8) % 4 : 0
      const frame = LIVE_ACTIVITIES.has(now.doing) ? Math.floor(this.#time * 3) % 4 : 0
      const key = `${now.facing}:${step}:${now.doing}:${frame}`
      if (figure.drawn !== key) {
        figure.drawn = key
        drawWalker(figure.walker, lookFor(place.id, place.color), now.facing, step)
        const ctx = figure.ctx
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
        if (now.doing === 'sleeping') ctx.globalAlpha = 0.82
        ctx.drawImage(figure.walker.canvas, 32, 0)
        ctx.globalAlpha = 1
        drawTool(ctx, now.doing, now.facing, frame)
      }
      const words = now.doing === 'idle' || now.doing === 'walking' ? place.name : `${place.name} · ${now.doing}`
      if (figure.words !== words) { figure.words = words; figure.label.textContent = words }
    }
  }

  /** What the places here have built so far, and the glints over what is
   *  hidden and heard of: looked at again every so often. */
  #keepProps(): void {
    if (!this.#layer || (this.#time - this.#propsAt < PROPS_CHECK_SECONDS && this.#time >= this.#propsAt)) return
    this.#propsAt = this.#time
    const standing = new Set<string>()
    for (const prop of this.model.living.props()) {
      const key = `${prop.look}@${prop.x},${prop.y}`
      standing.add(key)
      if (!this.#props.has(key)) this.#props.set(key, { prop, x: prop.x, y: prop.y, lift: FOOT, node: null, tile: 0, ctx: null, drawn: '' })
    }
    for (const [key, mark] of this.#props) if (!standing.has(key)) { mark.node?.remove(); this.#props.delete(key) }
    const glinting = new Set<string>()
    for (const secret of this.model.living.glints()) {
      const key = `${secret.id}@${secret.x},${secret.y}`
      glinting.add(key)
      if (!this.#glints.has(key)) this.#glints.set(key, { x: secret.x, y: secret.y, lift: 0, node: null, tile: 0 })
    }
    for (const [key, mark] of this.#glints) if (!glinting.has(key)) { mark.node?.remove(); this.#glints.delete(key) }
    const notes = this.model.secretNotes()
    if (this.#secretsButton) {
      this.#secretsButton.hidden = !notes.length && !this.model.hooks.onTrial
      const words = `Secrets ${notes.filter(note => note.state === 'found').length} / ${notes.length}` + (this.model.hooks.onTrial ? ' · Waystones' : '')
      if (this.#secretsButton.textContent !== words) this.#secretsButton.textContent = words
    }
  }

  /** Draws what was built, and the glints, where the camera looks. Anything
   *  off screen is hidden once and then costs nothing. */
  #drawProps(): void {
    const lit = this.model.clock.dark > 0.35
    for (const mark of this.#props.values()) {
      if (!this.#stands(mark)) continue
      if (!mark.node) {
        const art = element('canvas', '')
        art.width = 96; art.height = 96
        this.#standUp(mark, 'sol-rpg-prop', 0).append(art)
        mark.ctx = canvasContext(art)
      }
      this.#putDown(mark)
      const look = mark.prop.look
      const burns = look === 'bonfire' || look === 'signal-fire'
      const glows = LIVE_PROPS.has(look) && lit
      const frame = burns ? Math.floor(this.#time * 6) % 4 : 0
      const state = `${glows}:${frame}`
      if (mark.drawn === state || !mark.ctx) continue
      mark.drawn = state
      drawProp(mark.ctx, look, { lit: glows, frame })
    }
    for (const mark of this.#glints.values()) {
      if (!this.#stands(mark)) continue
      if (!mark.node) this.#standUp(mark, 'sol-rpg-glint', 1)
      this.#putDown(mark)
    }
  }
  /** Whether a mark is on or near the screen; one that has left it is hidden. */
  #stands(mark: GroundMark): boolean {
    const seen = !this.#offscreen(mark)
    if (mark.node && mark.node.hidden === seen) mark.node.hidden = !seen
    return seen
  }
  #standUp(mark: GroundMark, className: string, above: number): HTMLDivElement {
    const node = element('div', className)
    node.setAttribute('aria-hidden', 'true')
    node.style.zIndex = String(Math.round(mark.y * 10) + above)
    this.#layer?.append(node)
    mark.node = node
    return node
  }
  /** Places a mark, again only when the cell size has changed. */
  #putDown(mark: GroundMark): void {
    const tile = this.#camera.tile
    if (!mark.node || mark.tile === tile) return
    mark.tile = tile
    mark.node.style.left = `${mark.x * tile}px`
    mark.node.style.top = `${(mark.y + mark.lift) * tile}px`
  }
  /** Well clear of the view, by the margin that lets things walk in unseen. */
  #offscreen(at: { readonly x: number; readonly y: number }): boolean {
    const camera = this.#camera, margin = camera.tile * 3
    const px = at.x * camera.tile, py = at.y * camera.tile
    return px < camera.x - margin || px > camera.x + camera.width + margin || py < camera.y - margin || py > camera.y + camera.height + margin
  }

  /** The dial and its words: the day, the part of it, the hour and the weather. */
  #keepHud(): void {
    const clock = this.model.clock
    const hour = clock.hour
    const minutes = Math.floor(hour * 60 / 10) * 10
    const drawn = `${minutes}:${clock.weather}`
    if (drawn !== this.#dialDrawn) {
      this.#dialDrawn = drawn
      if (this.#patches.length) this.#displayPatches()
      if (this.#dial) drawDial(this.#dial, hour, clock.dark, clock.weather)
      if (this.#hudDay) this.#hudDay.textContent = `Day ${clock.day + 1} · ${PHASE_WORDS[clock.phase]}`
      if (this.#hudHour) this.#hudHour.textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')} · ${WEATHER_WORDS[clock.weather]}`
    }
    while (this.#newsShown.length && this.#newsShown[0]!.until < this.#time) this.#newsShown.shift()!.node.remove()
  }

  /** Something happened in the world: a place grew, a rumour was let slip, a
   *  secret was found. It is said at the side, and play goes on. */
  #announce(news: WorldNews): void {
    // The shell's own reveal shows a found secret; without one, it is said here.
    if (news.kind === 'secret' && this.model.hooks.gain) return
    const stack = this.#newsStack
    if (!stack) return
    const card = element('div', 'sol-rpg-news-card')
    card.dataset['kind'] = news.kind
    card.append(element('span', 'sol-rpg-eyebrow', NEWS_EYEBROW[news.kind]), element('strong', '', news.title), element('p', '', news.text))
    stack.append(card)
    this.#newsShown.push({ node: card, until: this.#time + NEWS_SECONDS })
    while (this.#newsShown.length > 3) this.#newsShown.shift()!.node.remove()
  }

  /** Every light standing in the world after dark: the lantern in hand, the
   *  doors of the houses, what the places have lit, whoever carries a flame. */
  #lights(): SkyLight[] {
    const { player } = this.model
    const lights: SkyLight[] = [{ x: player.x, y: player.y - 0.3, radius: 4.6, flicker: true }]
    for (const place of this.model.encounters) {
      if (place.kind === 'door') lights.push({ x: place.x, y: place.y - 0.4, radius: 2.5 })
      else if (place.kind === 'plot' && this.model.hooks.knows?.('waystone:' + place.id)) lights.push({ x: place.x, y: place.y - 0.5, radius: 5, cool: true })
      else if (place.kind === 'shrine' && this.model.shrineStatus(place.id) !== 'missing') lights.push({ x: place.x, y: place.y - 0.5, radius: 3.2, cool: true })
      else if (place.kind === 'resident' && this.model.present(place.id) && this.model.doing(place.id)?.doing === 'lamplighting') lights.push({ x: place.x, y: place.y - 1, radius: 3.4, flicker: true })
    }
    // Every house on screen has its windows lit: the front of each, where the door is.
    const camera = this.#camera, tile = camera.tile
    const c0 = Math.floor(camera.x / tile) - 2, c1 = Math.ceil((camera.x + camera.width) / tile) + 2
    const r0 = Math.floor(camera.y / tile) - 2, r1 = Math.ceil((camera.y + camera.height) / tile) + 2
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      if (this.model.terrainAt(col, row) !== 'house' || this.model.terrainAt(col, row + 1) === 'house') continue
      lights.push({ x: col + 0.5, y: row + 0.7, radius: 1.9 })
    }
    for (const { prop } of this.#props.values()) {
      const radius = PROP_LIGHT[prop.look]
      if (radius) lights.push({ x: prop.x, y: prop.y - 0.6, radius, flicker: prop.look === 'bonfire' || prop.look === 'signal-fire' })
    }
    return lights
  }

  /** What is known of each secret of this world: found ones told in full, the
   *  ones heard of with what was said and by whom, the rest only counted. */
  #openSecrets(): void {
    const notes = this.model.secretNotes()
    const body = this.#openDialog(`Secrets of ${this.model.world.name}`, 'WHAT THE LAND KEEPS')
    if (this.model.hooks.onTrial) {
      const lit = stones.filter(s => this.model.hooks.knows?.(litKey(s)))
      const recall = lit.length === stones.length
      body.append(element('h3', '', recall ? 'Beacon Call' : 'Waystones · ' + lit.length + '/4'),
        element('p', 'sol-rpg-clue', recall ? 'Call any beacon from anywhere on the island.' :
          'Find the four stone foundations. Clear any two trials to travel between them. Light all four to call a beacon from anywhere on the island.'))
      const routes = element('div', 'sol-rpg-choices')
      for (const plot of this.model.world.plots) {
        if (recall) routes.append(this.#travelButton(plot))
        else routes.append(element('p', '', (lit.some(s => s.id === plot.id) ? '✦ ' : '◇ ') + plot.name + ' · ' + plot.clue))
      }
      body.append(routes)
    }
    body.append(element('p', '', 'Nothing here is marked on a map. People let things slip when the hour, the weather or the day is right: listen, go where they say, and search the ground with E. The deepest ones ask for something learned in another world.'))
    const ledger = element('div', 'sol-rpg-ledger')
    for (const note of notes) {
      const card = element('div', 'sol-rpg-secret')
      card.dataset['state'] = note.state
      const pips = element('div', 'sol-rpg-pips')
      pips.setAttribute('aria-label', TIER_WORDS[note.secret.tier].toLowerCase())
      for (let pip = 1; pip <= 4; pip++) pips.append(element('span', `sol-rpg-pip${pip <= note.secret.tier ? ' is-on' : ''}`))
      card.append(pips, element('span', 'sol-rpg-eyebrow', TIER_WORDS[note.secret.tier]))
      if (note.state === 'found') {
        card.append(element('h3', '', note.secret.name), element('p', '', note.secret.found.words))
        if (note.secret.found.items.length) card.append(element('p', 'sol-rpg-reply', `Found: ${note.secret.found.items.map(item => item.name).join(', ')}`))
      } else if (note.state === 'rumoured') {
        card.append(element('h3', '', 'Heard of'))
        for (const rumour of note.rumours) card.append(element('p', '', rumour))
      } else {
        card.append(element('h3', '', 'Not yet heard of'), element('p', '', 'Someone knows. Nobody has said.'))
      }
      ledger.append(card)
    }
    body.append(ledger)
  }

  /** Look into a thing that leads somewhere and see a map of where: the
   *  place seated behind it, one pixel per square, before you walk in. */
  #insideMap(entrance: string): HTMLCanvasElement | null {
    const seed = this.model.hooks.seatSeed?.(entrance) as { cols?: unknown; rows?: unknown; rgb?: unknown } | null | undefined
    if (!seed || typeof seed.cols !== 'number' || typeof seed.rows !== 'number' || !(seed.rgb instanceof Uint8ClampedArray)) return null
    const { cols, rows, rgb } = seed as { cols: number; rows: number; rgb: Uint8ClampedArray }
    if (cols < 1 || rows < 1 || rgb.length < cols * rows * 3) return null
    const canvas = element('canvas', 'sol-rpg-inside')
    canvas.width = cols
    canvas.height = rows
    canvas.setAttribute('aria-hidden', 'true')
    const context = canvasContext(canvas)
    if (!context) return null
    const image = context.createImageData(cols, rows)
    for (let cell = 0; cell < cols * rows; cell++) {
      image.data[cell * 4] = rgb[cell * 3]!
      image.data[cell * 4 + 1] = rgb[cell * 3 + 1]!
      image.data[cell * 4 + 2] = rgb[cell * 3 + 2]!
      image.data[cell * 4 + 3] = 255
    }
    context.putImageData(image, 0, 0)
    return canvas
  }
  /** Points the way to where the story's current step happens: an island
   *  encounter or area id, or null for nowhere in particular. */
  setGuide(id: string | null): void {
    if (id === this.#guide) return
    this.#guide = id
    this.#minimapKey = ''
    this.#placeGuide()
  }
  /** Looked up each time: the one it names may walk, or be drawn anew. */
  #guided(): WorldPlace | null {
    const id = this.#guide
    return id ? this.model.encounters.find(place => place.id === id) ?? this.model.world.areas.find(area => area.id === id) ?? null : null
  }
  #placeGuide(): void {
    const target = this.#guided(), mark = this.#guideMark, arrow = this.#guideArrow, camera = this.#camera
    if (!mark || !arrow) return
    if (!target || !camera.width || !camera.height) { mark.hidden = true; arrow.hidden = true; return }
    const tile = camera.tile
    const x = target.x * tile - camera.x, y = target.y * tile - camera.y
    const inset = tile * 1.5
    const onScreen = x > inset && x < camera.width - inset && y > inset && y < camera.height - inset
    mark.hidden = !onScreen
    arrow.hidden = onScreen
    if (onScreen) {
      mark.style.left = `${target.x * tile}px`
      mark.style.top = `${(target.y + FOOT) * tile}px`
      return
    }
    const cx = camera.width / 2, cy = camera.height / 2, dx = x - cx, dy = y - cy
    const reach = Math.max(0, Math.min((cx - 90) / Math.max(Math.abs(dx), 1e-6), (cy - 26) / Math.max(Math.abs(dy), 1e-6)))
    arrow.style.left = `${cx + dx * reach}px`
    arrow.style.top = `${cy + dy * reach}px`
    arrow.style.setProperty('--guide-angle', `${Math.atan2(dy, dx)}rad`)
    const label = arrow.lastElementChild
    if (label && label.textContent !== target.name) label.textContent = target.name
  }
  /** A question is waiting beside someone or something: a person's choices,
   *  or a shrine's sockets. Play goes on around it. */
  get isSpeaking(): boolean { return [...this.#speech.values()].some(speech => !!speech.nodes) }
  /** Puts every open question away; true when one was open. */
  dismiss(): boolean {
    const open = this.isSpeaking
    for (const [id, speech] of this.#speech) if (speech.nodes) this.#speech.delete(id)
    if (open) this.refresh()
    return open
  }
  interact(targetId?: string): void {
    if (this.isDialogOpen) return
    const result = this.model.interact(targetId)
    if (!result.encounter) {
      // Open ground: a search. What it turned up is said, found or not.
      this.#notice = result.ok && !result.secret ? '' : result.message
      if (result.secret) this.#propsAt = -Infinity
      this.refresh()
      return
    }
    const place = result.encounter
    // E opened this question, so E puts it away again.
    if (!targetId && this.#speech.get(place.id)?.nodes) { this.#speech.delete(place.id); this.#notice = ''; this.refresh(); return }
    if (place.kind === 'person') { this.#notice = ''; this.#openPerson(place) }
    else if (place.kind === 'shrine' && this.model.shrineStatus(place.id) !== 'open') { this.#notice = ''; this.#openShrine(place) }
    else if (place.kind === 'resident') { this.#notice = ''; this.#openResidentChat(place) }
    else if (place.kind === 'plot') { this.#notice = ''; this.#openPlot(place) }
    else if (place.kind === 'cache') { this.#notice = ''; this.#openCache(place, result.fresh === true) }
    else if (place.kind === 'sign') { this.#notice = ''; this.#speak(place, place.text) }
    // A dungeon, a door, or an open shrine: a portal outcome (M9) — no
    // dialog, just the "Entering X." / empty message, in #notice already.
    else this.#notice = result.message
    this.refresh()
  }
  closeDialog(): void {
    this.#updateExhibit = undefined
    this.#stopReveal?.(); this.#stopReveal = null
    this.#dialog?.remove(); this.#dialog = null
    this.#lastFocus?.focus({ preventScroll: true }); this.#lastFocus = null
    this.refresh()
  }
  dispose(): void {
    this.#updateExhibit = undefined
    this.#stopReveal?.(); this.#stopReveal = null
    this.#endChat()
    // What was waiting for something to close belongs to the model all the same.
    if (this.#waiting) { this.model.setLiving(this.#waiting); this.#waiting = null }
    this.#resize?.disconnect(); this.#resize = null
    this.#dialog = null; this.#lastFocus = null
    this.#root?.remove(); this.#root = null; this.#map = null; this.#layer = null; this.#player = null
    this.#cue = null; this.#cueShown = ''; this.#status = null; this.#areaMarkers.clear()
    this.#returnMarker = null
    this.#guideMark = null; this.#guideArrow = null
    this.#places.clear(); this.#cued = null; this.#placeArt.clear(); this.#placeLooks.clear(); this.#bursts.length = 0
    this.#bubbles.clear(); this.#speech.clear(); this.#speechLayer = null
    this.#ctx = null; this.#above = null; this.#sprite = null; this.#spriteKey = ''; this.#painter = null
    this.#minimap = null; this.#minimapBase = null; this.#minimapKey = ''
    this.#regionTitle = null; this.#banner = null
    this.#sky = null; this.#dial = null; this.#dialDrawn = ''; this.#hudDay = null; this.#hudHour = null; this.#secretsButton = null
    this.#newsStack = null; this.#newsShown.length = 0
    this.#figures.clear(); this.#props.clear(); this.#glints.clear(); this.#propsAt = -Infinity
    this.#camera.width = this.#camera.height = 0; this.#look.ready = false
  }

  /** Sizes the canvases to the map and picks a cell size that shows a
   *  comfortable stretch of land on a phone and on a wide screen alike. */
  #fit(): void {
    const map = this.#map
    if (!map || !map.clientWidth || !map.clientHeight) return
    const width = map.clientWidth, height = map.clientHeight
    const dpr = clamp(globalThis.devicePixelRatio || 1, 1, 2)
    const tile = clamp(Math.round(Math.min(width / 22, height / 13)), 26, 48)
    const rescaled = tile !== this.#camera.tile
    Object.assign(this.#camera, { width, height, dpr, tile })
    for (const surface of [this.#ctx?.canvas, this.#above?.canvas, this.#sky?.canvas]) {
      if (surface) { surface.width = Math.round(width * dpr); surface.height = Math.round(height * dpr) }
    }
    if (rescaled) this.#layout()
    this.#look.ready = false
    this.refresh()
    this.#draw(0)
  }

  #layout(): void {
    const tile = this.#camera.tile
    if (this.#returnMarker) {
      this.#returnMarker.style.left = `${this.model.world.start.x * tile}px`
      this.#returnMarker.style.top = `${(this.model.world.start.y + FOOT) * tile}px`
    }
    this.#map?.style.setProperty('--sprite-scale', String(Math.round(tile / 36 * 100) / 100))
    for (const place of this.model.encounters) {
      const marker = this.#places.get(place.id)
      if (!marker) continue
      marker.style.left = `${place.x * tile}px`
      marker.style.top = `${(place.y + FOOT) * tile}px`
    }
    for (const place of this.model.encounters) {
      const bubble = this.#bubbles.get(place.id)
      if (!bubble) continue
      bubble.style.left = `${place.x * tile}px`
      bubble.style.top = `${(place.y + FOOT) * tile}px`
    }
    // Whoever walks is placed anew at this cell size.
    for (const figure of this.#figures.values()) figure.x = NaN
    for (const area of this.model.world.areas) {
      const marker = this.#areaMarkers.get(area.id)
      if (!marker) continue
      const cols = area.cells.map(([c]) => c), rows = area.cells.map(([, r]) => r)
      const minCol = Math.min(...cols), minRow = Math.min(...rows)
      marker.style.left = `${minCol * tile}px`
      marker.style.top = `${minRow * tile}px`
      marker.style.width = `${(Math.max(...cols) - minCol + 1) * tile}px`
      marker.style.height = `${(Math.max(...rows) - minRow + 1) * tile}px`
    }
  }

  #draw(dt: number): void {
    const camera = this.#camera
    if (!camera.width || !camera.height) return
    const { player } = this.model, tile = camera.tile
    const targetX = clamp(player.x * tile - camera.width / 2, 0, Math.max(0, this.model.island.cols * tile - camera.width))
    const targetY = clamp(player.y * tile - camera.height / 2, 0, Math.max(0, this.model.island.rows * tile - camera.height))
    if (!this.#look.ready || dt <= 0) {
      this.#look.x = targetX; this.#look.y = targetY; this.#look.ready = true
    } else {
      const follow = 1 - Math.exp(-dt * 9)
      this.#look.x += (targetX - this.#look.x) * follow
      this.#look.y += (targetY - this.#look.y) * follow
    }
    camera.x = Math.round(this.#look.x)
    camera.y = Math.round(this.#look.y)
    const shift = `translate3d(${-camera.x}px, ${-camera.y}px, 0)`
    if (this.#layer) this.#layer.style.transform = shift
    if (this.#speechLayer) this.#speechLayer.style.transform = shift
    this.#drawProps()
    if (this.#ctx && this.#painter) {
      this.#painter.paint(this.#ctx, this.#above, camera, this.#time)
      if (this.#above) this.#painter.paintOverlay(this.#above, camera, this.#time, this.#bursts, this.model.canCast() ? this.model.wandTarget() : null)
    }
    if (this.#sky) {
      const clock = this.model.clock, dark = clock.dark
      paintSky(this.#sky, camera, {
        dark, hour: clock.hour, weather: clock.weather, time: this.#time,
        lights: dark > 0.01 ? this.#lights() : [],
        meadow: (col, row) => this.model.terrainAt(col, row) === 'grass',
      })
    }
    // Only places on or near the screen take part in the focus order.
    for (const place of this.model.encounters) {
      const marker = this.#places.get(place.id)
      if (!marker) continue
      // Someone away in another world is not here to be seen or spoken to.
      const unseen = this.#offscreen(place) || (place.kind === 'cache' && this.model.enclosed(place)) || (place.kind === 'resident' && !this.model.present(place.id))
      if (marker.hidden !== unseen) marker.hidden = unseen
    }
    this.#paintMinimap()
    this.#placeGuide()
  }

  #paintMinimap(): void {
    const ctx = this.#minimap, base = this.#minimapBase
    if (!ctx || !base) return
    const { player } = this.model, camera = this.#camera, guided = this.#guided()
    const walkers = this.model.encounters.filter(place => place.kind === 'resident' && this.#figures.has(place.id) && this.model.present(place.id))
    const key = `${camera.x},${camera.y},${camera.width},${camera.height},${camera.tile},${Math.round(player.x * 2)},${Math.round(player.y * 2)},${guided ? `${guided.id}@${Math.round(guided.x)}.${Math.round(guided.y)}` : ''},${walkers.map(place => `${Math.round(place.x)}.${Math.round(place.y)}`).join()}`
    if (key === this.#minimapKey) return
    this.#minimapKey = key
    ctx.drawImage(base, 0, 0)
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.85)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(camera.x / camera.tile, camera.y / camera.tile, camera.width / camera.tile, camera.height / camera.tile)
    for (const place of this.model.encounters) {
      const color = MINIMAP_DOT[place.kind]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect(place.x - 2, place.y - 2, 4, 4)
    }
    for (const area of this.model.world.areas) {
      ctx.fillStyle = AREA_MINIMAP_DOT
      ctx.fillRect(area.x - 2, area.y - 2, 4, 4)
    }
    ctx.fillStyle = PERSON_MINIMAP_DOT
    for (const place of walkers) ctx.fillRect(place.x - 1, place.y - 1, 2, 2)
    if (guided) {
      ctx.strokeStyle = '#ffd76a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(guided.x, guided.y, 6, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#1b2a2f'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(player.x, player.y, 3.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  /** The region title changes once the player has actually arrived, so
   *  brushing along a border does not flicker the banner. */
  #trackRegion(dt: number): void {
    const region = this.model.regionAt()
    if (region === this.#region) { this.#pendingRegion = ''; return }
    if (region !== this.#pendingRegion) { this.#pendingRegion = region; this.#pendingFor = 0 }
    this.#pendingFor += dt
    if (this.#pendingFor < 0.4) return
    this.#region = region
    this.#pendingRegion = ''
    if (this.#regionTitle) this.#regionTitle.textContent = region
    const banner = this.#banner
    if (!banner) return
    banner.textContent = region
    banner.classList.remove('is-shown')
    void banner.offsetWidth // restart the animation
    banner.classList.add('is-shown')
  }

  /** A line spoken in the world, beside whoever said it, for long enough to read. */
  #speak(place: WorldEncounter, text: string): void {
    if (!text) return
    this.#speech.set(place.id, { key: `say:${text}`, text, until: this.#time + Math.max(4, text.length / 16) })
    this.refresh()
  }
  /** Something asked beside a place, with its choices inside the bubble. It
   *  stays until answered or walked away from; a timed one fades. */
  #ask(place: WorldEncounter, nodes: () => Node[], seconds = Infinity): void {
    this.#speech.set(place.id, { key: `ask:${place.id}:${++this.#askSerial}`, nodes, until: seconds === Infinity ? Infinity : this.#time + seconds })
    this.refresh()
  }
  #travelButton(plot: WorldPlot): HTMLButtonElement {
    return button('Travel to ' + plot.name, () => {
      this.closeDialog()
      this.model.land(plot.id)
      this.refresh()
    })
  }

  #openPlot(plot: WorldPlot): void {
    const trial = this.model.hooks.onTrial
    const stone = stones.find(s => s.id === plot.id)
    if (!trial || !stone) { this.#speak(plot, plot.clue + ' No shrine stands here yet.'); return }
    const night = this.model.clock.dark > 0.35
    const lit = stones.filter(s => this.model.hooks.knows?.(litKey(s)))
    const active = lit.includes(stone)
    const body = this.#openDialog(stone.name, plot.name + ' · ' + lit.length + '/4 waystones lit')
    const exhibit = element('div', 'sol-rpg-exhibit')
    const picture = element('div', '')
    const credit = element('span', '')
    const index = stones.indexOf(stone)
    let selected = this.#featured(index)
    const next = button('Next patch', () => {
      selected = this.#patches[(this.#patches.indexOf(selected!) + 1) % this.#patches.length]
      this.#updateExhibit?.()
    }, 'sol-rpg-next-patch')
    exhibit.append(picture, credit, next)
    this.#updateExhibit = () => {
      selected = this.#patches.find(p => p.sig === selected?.sig) ?? this.#featured(index)
      exhibit.hidden = !selected
      if (!selected) return
      next.hidden = this.#patches.length < 2
      const { stamp, host, pubkey } = selected
      picture.replaceChildren(thumbnail(stamp))
      credit.textContent = pubkey.slice(0, 8) + ' @ ' + host + ' · ' + stamp.width + ' × ' + stamp.height +
        (fitsLoft(selected) ? ' · Find this in the upper loft' : ' · Available in Designer → Community')
    }
    this.#updateExhibit()
    body.append(element('p', '', plot.clue), exhibit, element('p', 'sol-rpg-clue', stone.clue),
      element('p', '', night ? 'Moonlight extends the middle shelf.' : 'At night, moonlight builds a longer ledge.'),
      button(active ? 'Replay trial' : 'Enter trial', () => {
        this.closeDialog()
        trial(plot.id, night, () => {
          this.model.hooks.learn?.(litKey(stone), stone.name + ' shines at ' + plot.name + '.')
          this.#openPlot(plot)
        }, selected && fitsLoft(selected) ? selected.sig : undefined)
      }, 'sol-rpg-primary'))
    body.append(element('h3', '', active ? 'Waystone lit' : 'Light this stone to travel'))
    const routes = element('div', 'sol-rpg-choices')
    for (const target of this.model.world.plots) {
      if (target.id === plot.id) continue
      if (active && lit.some(s => s.id === target.id)) {
        routes.append(this.#travelButton(target))
      } else {
        const direction = (target.y < plot.y ? 'north' : 'south') + (target.x < plot.x ? 'west' : 'east')
        routes.append(element('p', '', target.name + ' · ' + direction))
      }
    }
    body.append(routes)
    if (lit.length === stones.length) body.append(element('p', 'sol-rpg-reply', 'Beacon Call unlocked. Open Waystones anywhere on the island to travel.'))
  }
  /** The chest opens on a small stage — lid, light, and what it held rising
   *  out — the first time; afterwards it shows the settled scene. */
  #openCache(cache: WorldCache, fresh: boolean): void {
    const body = this.#openDialog(cache.name, cache.subtitle)
    const stage = element('canvas', 'sol-rpg-treasure')
    stage.width = 480; stage.height = 260
    stage.setAttribute('aria-hidden', 'true')
    const list = element('ul', `sol-rpg-items${fresh ? ' is-fresh' : ''}`)
    list.setAttribute('aria-label', 'Inside the chest')
    cache.items.forEach((item, index) => {
      const entry = element('li', 'sol-rpg-item', item.name)
      entry.style.animationDelay = `${0.9 + index * 0.22}s`
      list.append(entry)
    })
    body.append(stage, list, element('p', 'sol-rpg-clue', cache.lore))
    const context = canvasContext(stage)
    if (context) this.#stopReveal = playChestReveal(context, cache.items.map(item => item.kind), fresh)
  }

  #openDialog(title: string, subtitle: string): HTMLDivElement {
    const previousFocus = this.#lastFocus ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    this.#stopReveal?.(); this.#stopReveal = null
    this.#dialog?.remove()
    const backdrop = element('div', 'sol-rpg-dialog-backdrop')
    const body = element('div', 'sol-rpg-dialog')
    body.setAttribute('role', 'dialog'); body.setAttribute('aria-modal', 'true'); body.setAttribute('aria-label', title)
    body.tabIndex = -1
    const close = button('×', () => this.closeDialog(), 'sol-rpg-close')
    close.setAttribute('aria-label', 'Close (E)')
    close.title = 'Close (E)'
    body.append(close, element('span', 'sol-rpg-eyebrow', subtitle), element('h2', '', title))
    backdrop.append(body); this.#root?.append(backdrop); this.#dialog = backdrop; this.#lastFocus = previousFocus
    body.addEventListener('keydown', event => {
      // Enter activates the focused choice; keep the shell's movement keys out
      // of the conversation so a selection cannot also move the player. E
      // opened the conversation, so E puts it away again.
      if (event.key === 'Escape' || (event.key.toLowerCase() === 'e' && !event.repeat)) { event.preventDefault(); event.stopPropagation(); this.closeDialog(); return }
      if (event.key === 'Tab') {
        const actions = Array.from(body.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
        const first = actions[0], last = actions[actions.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === body)) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === body)) { event.preventDefault(); first?.focus() }
      }
      event.stopPropagation()
    })
    body.addEventListener('keyup', event => event.stopPropagation())
    body.focus({ preventScroll: true })
    return body
  }
  /** A person speaks beside themselves. A question keeps its choices in the
   *  bubble until it is answered; a wrong answer can be corrected; once it
   *  is answered, the reply and the insight fade in their own time. */
  #openPerson(person: WorldPerson, reply = ''): void {
    const solved = this.model.solved.has(person.id)
    this.#ask(person, () => {
      const nodes: Node[] = [element('p', 'sol-rpg-clue', person.clue)]
      if (reply) nodes.push(element('p', 'sol-rpg-reply', reply))
      if (solved) {
        if (!reply) nodes.push(element('p', 'sol-rpg-reply', this.model.personLine(person)))
        return nodes
      }
      nodes.push(element('h4', '', person.question))
      const choices = element('div', 'sol-rpg-choices')
      person.answers.forEach((answer, index) => choices.append(button(answer, () => {
        const result = this.model.answer(person.id, index)
        this.#openPerson(person, result.message)
      })))
      nodes.push(choices)
      return nodes
    }, solved ? 9 : Infinity)
  }
  /** A resident's chat: their next scripted beat (still deterministic — it is
   *  what fires quest-gated `later` reveals, see resident-chat.ts) seeds the
   *  conversation, then the player can type freely and the reply comes back
   *  in the resident's voice. Persisted per resident, so leaving and coming
   *  back resumes where it left off, all but the rumours: those belong to
   *  this journey, and the saved talk is shared by every one. */
  #openResidentChat(resident: WorldResident): void {
    // One chat at a time: turning to someone else lets the first walk on.
    if (this.#chat && this.#chat.id !== resident.id) this.#speech.delete(this.#chat.id)
    const chat = this.#chat = { id: resident.id }
    this.model.speakingWith(resident.id)
    const open = (): boolean => this.#chat === chat
    const unsaved: ResidentTurn[] = []
    let talk: ResidentTalk = { kind: 'resident-talk', residentId: resident.id, turns: [] }
    let pending = false
    const submit = (raw: string): void => {
      const message = raw.trim()
      if (!message || pending) return
      pending = true
      talk = { ...talk, turns: [...talk.turns, { role: 'user', text: message, at: Date.now() }] }
      render()
      void (async () => {
        talk = await appendResidentTurn(resident.id, 'user', message)
        // They are asked with everything they said in view, the unsaved rumour too: it is what gets asked about.
        const reply = await askResident(resident, { ...talk, turns: [...talk.turns, ...unsaved].sort((a, b) => a.at - b.at) }, message)
        if (reply) talk = await appendResidentTurn(resident.id, 'assistant', reply)
        else if (open()) await sayNext()
        pending = false
        render()
      })()
    }
    /** Their next scripted line. A refusal is the game speaking, not them. */
    const sayNext = async (): Promise<void> => {
      const said = this.model.talk(resident.id)
      if (!said.ok) this.#notice = said.message
      // It keeps the time of the turn it follows, so it is shown right after it.
      // A rumour belongs to this journey, and a line told of them is not theirs: both are shown and neither is kept.
      else if (said.told || this.#isRumour(said.message)) unsaved.push({ role: 'assistant', text: said.message, at: talk.turns.at(-1)?.at ?? 0 })
      else if (said.message) talk = await appendResidentTurn(resident.id, 'assistant', said.message)
    }
    // A chat that was put away stays away: a late answer is only saved.
    const render = (): void => {
      if (!open()) return
      const shown = { ...talk, turns: [...talk.turns, ...unsaved].sort((a, b) => a.at - b.at) }
      this.#ask(resident, () => this.#residentChatNodes(resident, shown, pending, submit), Infinity)
    }
    render()
    void (async () => {
      talk = await readResidentTalk(resident.id)
      if (open()) await sayNext()
      render()
    })()
  }
  #isRumour(text: string): boolean {
    return this.model.living.content.secrets.some(secret => secret.hints.some(hint => hint.text === text))
  }
  /** The chat bubble's contents: the turn log, a "…thinking" line while a
   *  reply is in flight, and an input + send that stay out of the movement
   *  keys' way (overlay.ts's key handler skips a focused text field). */
  #residentChatNodes(resident: WorldResident, talk: ResidentTalk, pending: boolean, submit: (text: string) => void): Node[] {
    const log = element('div', 'sol-rpg-chat-log')
    for (const turn of talk.turns) log.append(element('p', `sol-rpg-chat-turn is-${turn.role}`, turn.text))
    if (pending) log.append(element('p', 'sol-rpg-chat-turn is-pending', '…'))
    const input = element('input', 'sol-rpg-chat-input')
    input.type = 'text'
    input.placeholder = `Say something to ${resident.name}…`
    input.disabled = pending
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.repeat) { event.preventDefault(); submit(input.value); input.value = '' }
    })
    const send = button('Send', () => { submit(input.value); input.value = '' }, 'sol-rpg-chat-send')
    send.disabled = pending
    const form = element('div', 'sol-rpg-chat-form')
    form.append(input, send)
    const close = button('×', () => this.dismiss(), 'sol-rpg-chat-close')
    close.setAttribute('aria-label', 'Close')
    queueMicrotask(() => { log.scrollTop = log.scrollHeight; if (!pending) input.focus({ preventScroll: true }) })
    return [close, log, form]
  }
  /** Offer the sockets within interaction range, before the entrance. */
  #offerNearbyShrine(): void {
    const shrine = this.model.world.shrines.find(place => this.model.near(place) && this.model.shrineStatus(place.id) !== 'open')
    const id = shrine?.id ?? null
    if (id === this.#approachedShrine) return
    this.#approachedShrine = id
    if (shrine && !this.#speech.has(shrine.id)) this.#openShrine(shrine)
  }

  /** The last piece replaces the choices with an invitation to walk in. */
  #openShrine(shrine: WorldShrine, reply = ''): void {
    this.#approachedShrine = shrine.id
    this.#ask(shrine, () => [
      element('p', '', 'Fill each marked socket with its matching piece. Every piece stays with you as a permanent ability.'),
      this.#shrinePattern(shrine),
      ...(reply ? [element('p', 'sol-rpg-reply', reply)] : []),
      element('p', 'sol-rpg-pattern-key', 'Lit sockets can be filled. Numbered wedges surround the heart cell (H). The way opens when every marked socket is filled.'),
    ])
  }
  #shrinePattern(shrine: WorldShrine): HTMLElement {
    const pattern = element('div', 'sol-rpg-shrine-pattern')
    pattern.setAttribute('role', 'group'); pattern.setAttribute('aria-label', 'Hexagon shrine: six wedges around one heart cell')
    const outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    outline.setAttribute('viewBox', '0 0 240 240'); outline.setAttribute('aria-hidden', 'true')
    const allPieces: ShrineComponent[] = [...Array.from({ length: 6 }, (_, point) => ({ kind: 'triangle' as const, point })), { kind: 'hexagon' }]
    for (const component of allPieces) {
      const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
      polygon.setAttribute('points', shrinePolygon(component).map(point => `${point.x},${point.y}`).join(' '))
      outline.append(polygon)
    }
    pattern.append(outline)
    for (let index = 0; index < shrine.components.length; index++) {
      const piece = shrine.components[index]!
      const filled = this.model.socketFilled(shrine.id, index), owned = this.model.owns(piece)
      const socket = button('', () => {
        const result = this.model.fillSocket(shrine.id, index)
        if (result.ok && this.model.shrineStatus(shrine.id) === 'open') {
          this.#speak(shrine, result.message)
          return
        }
        this.#openShrine(shrine, result.message)
      }, `sol-rpg-socket${filled ? ' is-filled' : owned ? ' is-owned' : ''}`)
      const vertices = shrinePolygon(piece)
      const minX = Math.min(...vertices.map(point => point.x)), maxX = Math.max(...vertices.map(point => point.x))
      const minY = Math.min(...vertices.map(point => point.y)), maxY = Math.max(...vertices.map(point => point.y))
      socket.style.left = `${minX / 240 * 100}%`; socket.style.top = `${minY / 240 * 100}%`
      socket.style.width = `${(maxX - minX) / 240 * 100}%`; socket.style.height = `${(maxY - minY) / 240 * 100}%`
      socket.style.clipPath = `polygon(${vertices.map(point => `${(point.x - minX) / (maxX - minX) * 100}% ${(point.y - minY) / (maxY - minY) * 100}%`).join(',')})`
      const state = filled ? 'Placed · ability retained' : owned ? 'Place piece' : 'Piece not yet found'
      const label = piece.kind === 'triangle' ? String(piece.point + 1) : 'H'
      const glyph = element('span', 'sol-rpg-socket-glyph', filled ? '✓' : label)
      // The corners' average keeps the mark inside each wedge.
      glyph.style.left = `${(vertices.reduce((sum, point) => sum + point.x, 0) / vertices.length - minX) / (maxX - minX) * 100}%`
      glyph.style.top = `${(vertices.reduce((sum, point) => sum + point.y, 0) / vertices.length - minY) / (maxY - minY) * 100}%`
      socket.append(glyph)
      socket.setAttribute('aria-label', `${componentName(piece)}: ${state}`)
      socket.title = `${componentName(piece)} · ${state}`
      socket.disabled = filled || !owned
      pattern.append(socket)
    }
    return pattern
  }
  #openJournal(): void {
    const body = this.#openDialog('Knowledge journal', 'PIECES REMEMBER WHAT YOU LEARN')
    body.append(element('p', '', 'Shrines recognize your permanent collection. Place each component at an entrance, then use its clue to recognize matching objects within the rooms.'))
    for (const person of this.model.world.people) if (this.model.met.has(person.id)) {
      body.append(element('h3', '', `${person.name} · ${person.role}`), element('p', '', this.model.solved.has(person.id) ? person.insight : person.clue))
    }
    let known = 0
    for (const [key, lore] of Object.entries(RELIC_LORE)) {
      const requirement: ShrineComponent = key.startsWith('triangle:') ? { kind: 'triangle', point: Number(key.split(':')[1]) } : { kind: key as 'hexagon' | 'star' }
      if (!this.model.owns(requirement)) continue
      known++; body.append(element('h3', '', lore.title), element('p', '', lore.text))
    }
    for (const cache of this.model.world.caches) if (this.model.opened.has(cache.id)) {
      known++; body.append(element('h3', '', cache.name), element('p', '', cache.lore), element('p', 'sol-rpg-reply', `Found: ${cache.items.map(item => item.name).join(', ')}`))
    }
    if (!known && !this.model.met.size) body.append(element('p', 'sol-rpg-clue', 'Your first page is waiting. Talk to Mira beside the west path.'))
  }
}

const WORLD_STYLE = `
.sol-rpg-world{position:relative;width:100%;height:100%;min-height:0;display:flex;flex-direction:column;align-items:stretch;overflow:hidden;color:#f5edd9;background:radial-gradient(ellipse at 50% 45%,#233938,#111e25 75%);font-family:system-ui,sans-serif;box-sizing:border-box;padding:12px 18px 8px}
.sol-rpg-world [hidden]{display:none!important}.sol-rpg-world *{box-sizing:border-box}.sol-rpg-world button{font:inherit;color:inherit;cursor:pointer}.sol-rpg-world button:focus-visible{outline:3px solid #ffdd83;outline-offset:4px}.sol-rpg-world button:disabled{cursor:default;opacity:.7}
.sol-rpg-world-heading{position:relative;flex-shrink:0;padding-right:170px;margin-bottom:10px}.sol-rpg-eyebrow{display:block;font-size:10px;font-weight:750;letter-spacing:.18em;color:#dfbd7a}.sol-rpg-world h2{margin:4px 0;font-size:clamp(17px,2.4vw,26px);font-weight:650}.sol-rpg-world-heading p{margin:0;font-size:12px;color:#b5c8c2}.sol-rpg-journal{position:absolute;right:0;top:14px;border:1px solid #758574;background:#30433d;border-radius:4px;padding:10px 12px;font-size:11px!important}
.sol-rpg-map{position:relative;flex:1 1 auto;min-height:200px;border:1px solid #adba87;border-radius:4px;background:#1d5274;box-shadow:0 18px 60px #0005;isolation:isolate;overflow:hidden;--sprite-scale:1}
.sol-rpg-canvas{position:absolute;z-index:0;inset:0;width:100%;height:100%;display:block}.sol-rpg-above{z-index:2;pointer-events:none}
.sol-rpg-layer{position:absolute;z-index:1;left:0;top:0;width:0;height:0;will-change:transform}
.sol-rpg-place{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;transform:translate(-50%,-46px) scale(var(--sprite-scale));transform-origin:50% 46px;border:0;background:transparent;padding:0}
.sol-rpg-patch{position:absolute;bottom:100%;width:60px;height:40px;pointer-events:none;border:1px solid #cfb16a;background:#15272b;border-radius:5px}
.sol-rpg-exhibit:not([hidden]){display:flex;align-items:center;gap:12px;flex-wrap:wrap;color:#f2d799;font-size:13px;overflow-wrap:anywhere}
.sol-rpg-exhibit span{flex:1;min-width:100px}.sol-rpg-exhibit canvas{width:108px;background:#15272b;border-radius:5px}.sol-rpg-exhibit button{margin:0;padding:10px 12px;background:#3b5745;color:#f8efd7;border:1px solid #a5b48e;border-radius:4px}.sol-rpg-exhibit button[hidden]{display:none}
.sol-rpg-sprite{display:block;width:48px;height:48px}.sol-rpg-figure{display:block;width:32px;height:48px}
.sol-rpg-place-label{margin-top:1px;white-space:nowrap;background:rgba(14,22,26,.76);border:1px solid rgba(255,240,200,.24);border-radius:4px;padding:2px 9px;color:#fff4d6;font-size:11px;font-weight:600;letter-spacing:.02em;line-height:1.3;box-shadow:0 2px 6px rgba(0,0,0,.35);transition:opacity .25s}
.sol-rpg-place-resident:not([data-near]) .sol-rpg-place-label,.sol-rpg-place-sign:not([data-near]) .sol-rpg-place-label,.sol-rpg-place-cache:not([data-near]) .sol-rpg-place-label{opacity:0}
.sol-rpg-place[data-cued] .sol-rpg-place-label{opacity:0}
.sol-rpg-place-shrine[data-state=open] .sol-rpg-place-label{color:#c6ffe0}.sol-rpg-place-plot .sol-rpg-place-label{border-style:dashed;color:#d8e6ee}
.sol-rpg-place-door{width:26px;height:34px;justify-content:flex-end}.sol-rpg-place-door::before{content:'';display:block;width:22px;height:30px;border-radius:4px 4px 2px 2px;background:linear-gradient(180deg,#6b4a2c,#4a3018);border:1px solid #2c1c0d;box-shadow:inset -4px 0 0 #00000022}.sol-rpg-place-door[data-look]:not([data-look="door"])::before{display:none}.sol-rpg-place-door .sol-rpg-place-label{opacity:0}.sol-rpg-place-door[data-near] .sol-rpg-place-label{opacity:1}
.sol-rpg-area{position:absolute;left:0;top:0;pointer-events:none;border:1px dashed #6f9a6f88;border-radius:4px;background:radial-gradient(ellipse at 50% 40%,#2d4a2d55,transparent 75%);transition:border-color .2s}.sol-rpg-area.is-near{border-color:#a9d9a9cc}.sol-rpg-area-label{position:absolute;left:50%;top:-1.6em;transform:translateX(-50%);white-space:nowrap;font-size:11px;color:#cfe8cf;background:rgba(14,22,26,.7);border-radius:4px;padding:2px 9px}
.sol-rpg-return{position:absolute;z-index:18;transform:translate(-50%,-50%);padding:7px 10px;border:1px solid #d3c486;border-radius:50%;background:#263c37;color:#fff2bd;font-size:11px;pointer-events:none;box-shadow:0 2px 12px #0008}
.sol-rpg-player{position:absolute;pointer-events:none;width:32px;height:48px;transform:translate(-50%,-46px) scale(var(--sprite-scale));transform-origin:50% 46px}
.sol-rpg-region{position:absolute;z-index:4;left:50%;top:12%;transform:translateX(-50%);pointer-events:none;opacity:0;padding:7px 28px;font-size:clamp(14px,2.2vw,22px);font-weight:600;letter-spacing:.24em;text-transform:uppercase;white-space:nowrap;color:#fff3cf;border-top:1px solid #f1d99a99;border-bottom:1px solid #f1d99a99;background:linear-gradient(90deg,transparent,#0c1a1fcc 18%,#0c1a1fcc 82%,transparent);text-shadow:0 2px 3px #0008}.sol-rpg-region.is-shown{animation:sol-rpg-region 2.8s ease both}@keyframes sol-rpg-region{0%{opacity:0;transform:translate(-50%,-6px)}14%{opacity:1;transform:translate(-50%,0)}78%{opacity:1}100%{opacity:0}}
.sol-rpg-minimap{position:absolute;z-index:4;right:10px;bottom:10px;width:152px;height:114px;border:1px solid #e9d9a488;border-radius:4px;background:#1d5274;opacity:.93;pointer-events:none;box-shadow:0 6px 18px #0006}
.sol-rpg-world-controls{display:flex;flex-shrink:0;justify-content:center;gap:14px;align-items:center;font-size:10px;color:#c5d1c5}.sol-rpg-world-controls button{border:1px solid #61736a;background:#294137;padding:5px 12px;border-radius:4px}
.sol-rpg-dialog-backdrop{position:absolute;inset:0;z-index:10;background:#09171dcc;display:flex;align-items:center;justify-content:center;padding:20px;backdrop-filter:blur(4px)}.sol-rpg-dialog{position:relative;max-width:650px;width:100%;max-height:100%;overflow:auto;padding:26px;border-radius:4px;border:1px solid #a9a17e;background:linear-gradient(145deg,#263d39,#172b2e);box-shadow:0 20px 70px #0008;outline:none}.sol-rpg-dialog h2{font-size:24px;padding-right:28px}.sol-rpg-dialog h3{font-size:14px;color:#f2d799;margin:20px 0 8px}.sol-rpg-dialog p{font-size:13px;line-height:1.65;color:#d5e2d9}.sol-rpg-dialog .sol-rpg-close{position:absolute;right:13px;top:12px;width:30px;height:30px;border:1px solid #657b71;background:#314740;border-radius:50%;font-size:21px}.sol-rpg-clue{background:#b6cdac12;border-left:3px solid #b8ca96;border-radius:3px;padding:12px 15px}.sol-rpg-reply{color:#f9dea1!important}.sol-rpg-choices{display:grid;gap:8px}.sol-rpg-choices button,.sol-rpg-primary{padding:11px 14px;border:1px solid #a5b48e;border-radius:4px;background:#3b5745;text-align:left;font-size:13px!important}.sol-rpg-primary{display:block;margin-top:18px;background:#826f38;border-color:#d5b970;color:#fff4d8!important;font-weight:650!important}.sol-rpg-socket{display:flex;flex-direction:column;align-items:center;gap:5px;background:#15272b;border:1px dashed #7b8977;border-radius:4px;padding:10px 6px}.sol-rpg-socket strong{font-size:12px}.sol-rpg-socket small{font-size:10px;color:#b8c7bd}.sol-rpg-socket-glyph{font-size:30px;color:#9eab91}.sol-rpg-socket.is-owned{border:1px solid #d8b769;background:#564d30}.sol-rpg-socket.is-owned .sol-rpg-socket-glyph{color:#ffe19a}.sol-rpg-socket.is-filled{border:1px solid #86ba9b;background:#294c3a;opacity:1!important}.sol-rpg-socket.is-filled .sol-rpg-socket-glyph{color:#bbf7ce}
@media(max-width:600px){.sol-rpg-world{padding:10px 8px 6px}.sol-rpg-world-heading{padding-right:0;margin-bottom:8px}.sol-rpg-world-heading p{max-width:62%;font-size:10px}.sol-rpg-journal{top:18px;padding:7px;font-size:10px!important}.sol-rpg-map{border-radius:4px}.sol-rpg-minimap{width:96px;height:72px;right:6px;bottom:6px}.sol-rpg-place-label{max-width:84px;white-space:normal;text-align:center}.sol-rpg-status{font-size:10px}.sol-rpg-dialog{padding:20px}.sol-rpg-dialog-backdrop{padding:10px}.sol-rpg-dialog p{font-size:12px}.sol-rpg-socket strong{font-size:10px}.sol-rpg-socket small{font-size:9px}}
.sol-rpg-shrine-pattern{position:relative;display:block;width:min(100%,280px);aspect-ratio:1;margin:12px auto 0;background:radial-gradient(circle,#8097731c,transparent 68%)}.sol-rpg-shrine-pattern svg{position:absolute;inset:0;width:100%;height:100%;fill:#172d30;stroke:#718571;stroke-width:2;stroke-linejoin:round}.sol-rpg-shrine-pattern .sol-rpg-socket{position:absolute;display:block;padding:0;border:0;border-radius:0;background:#5a6559;opacity:1}.sol-rpg-shrine-pattern .sol-rpg-socket.is-owned{background:#be9f50}.sol-rpg-shrine-pattern .sol-rpg-socket.is-filled{background:#68a787}.sol-rpg-shrine-pattern .sol-rpg-socket:not(:disabled):hover,.sol-rpg-shrine-pattern .sol-rpg-socket:focus-visible{background:#efd087;filter:brightness(1.25);outline:none}.sol-rpg-shrine-pattern .sol-rpg-socket-glyph{position:absolute;transform:translate(-50%,-50%);color:#fff9e5!important;font-size:18px;font-weight:750;text-shadow:0 1px 2px #0005}.sol-rpg-pattern-key{text-align:center;font-size:11px!important;color:#b6c6b7!important;margin:0 0 12px}.sol-rpg-shrine-information{margin:22px 0 0;border-top:1px solid #69816b55;padding-top:3px}.sol-rpg-shrine-information dt{font-size:12px;font-weight:650;color:#f2d799;margin-top:15px}.sol-rpg-shrine-information dd{font-size:12px;line-height:1.6;margin:4px 0 0;color:#c3d4c8}
.sol-rpg-world .sol-rpg-status{flex-shrink:0;max-width:100%;min-height:30px;padding:8px 6px 3px;line-height:1.5;font-size:12px;text-align:center;color:#f0dbb4}
.sol-rpg-cue{position:absolute;left:0;top:0;transform:translate(-50%,calc(-100% - 40px * var(--sprite-scale)));width:max-content;max-width:220px;padding:5px 10px;border-radius:4px;background:rgba(14,22,26,.86);border:1px solid rgba(255,240,200,.3);color:#fff4d6;font-size:11.5px;font-weight:600;text-align:center;box-shadow:0 4px 12px rgba(0,0,0,.35);pointer-events:none}
.sol-rpg-cue[data-action=tag]{font-weight:500;color:#d9e6df;border-style:dashed}
.sol-rpg-inside{display:block;margin:6px auto 1px;width:112px;height:auto;image-rendering:pixelated;border-radius:4px;border:1px solid rgba(255,240,200,.28);box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}
.sol-rpg-cue.is-below{transform:translate(-50%,calc(10px * var(--sprite-scale)))}
.sol-rpg-guide-mark{position:absolute;z-index:5;left:0;top:0;width:0;height:0;border-left:9px solid transparent;border-right:9px solid transparent;border-top:13px solid #ffd76a;transform:translate(-50%,calc(-100% - 58px * var(--sprite-scale)));filter:drop-shadow(0 2px 2px #0009);pointer-events:none;animation:sol-rpg-guide-bob 1.1s ease-in-out infinite}
@keyframes sol-rpg-guide-bob{0%,100%{translate:0 0}50%{translate:0 -5px}}
@media(prefers-reduced-motion:reduce){.sol-rpg-guide-mark{animation:none}}
.sol-rpg-guide-arrow{position:absolute;z-index:5;left:0;top:0;display:flex;align-items:center;gap:6px;transform:translate(-50%,-50%);padding:3px 9px 3px 6px;border-radius:4px;background:rgba(14,22,26,.82);border:1px solid rgba(255,215,106,.5);color:#ffe9b0;font-size:11px;font-weight:600;white-space:nowrap;pointer-events:none;box-shadow:0 3px 10px #0006}
.sol-rpg-guide-pointer{width:0;height:0;border-top:6px solid transparent;border-bottom:6px solid transparent;border-left:10px solid #ffd76a;transform:rotate(var(--guide-angle,0rad))}
.sol-rpg-speech{position:absolute;z-index:3;left:0;top:0;width:0;height:0;pointer-events:none;will-change:transform}.sol-rpg-bubble{position:absolute;width:max-content;max-width:230px;padding:7px 11px;border:2px solid #1c1230;border-radius:4px;background:rgba(255,249,234,.97);color:#2a2118;font-size:12px;line-height:1.4;font-weight:500;box-shadow:0 6px 16px rgba(0,0,0,.35);transform:translate(-50%,calc(-100% - 54px * var(--sprite-scale)));opacity:0;transition:opacity .25s}.sol-rpg-bubble.is-shown{opacity:1}.sol-rpg-bubble::after{content:'';position:absolute;left:50%;bottom:-7px;width:11px;height:11px;background:inherit;border-right:2px solid #1c1230;border-bottom:2px solid #1c1230;transform:translateX(-50%) rotate(45deg)}.sol-rpg-bubble-sign{background:rgba(240,224,186,.97);font-family:Georgia,serif;font-size:12.5px}
.sol-rpg-bubble.is-below{transform:translate(-50%,calc(16px * var(--sprite-scale)))}.sol-rpg-bubble.is-below::after{bottom:auto;top:-7px;border:0;border-left:2px solid #1c1230;border-top:2px solid #1c1230}
.sol-rpg-bubble.is-live{pointer-events:auto;max-width:290px;text-align:left}.sol-rpg-bubble p{margin:0 0 6px;font-size:12px;line-height:1.45}.sol-rpg-bubble p:last-child{margin-bottom:0}.sol-rpg-bubble .sol-rpg-clue{background:transparent;border-left:0;border-radius:0;padding:0}.sol-rpg-bubble h4{margin:6px 0 5px;font-size:12px;color:#3a2a10}.sol-rpg-bubble .sol-rpg-choices{display:grid;gap:5px;margin-bottom:2px}.sol-rpg-bubble .sol-rpg-choices button{padding:6px 9px;border:1px solid #8a7550;border-radius:4px;background:#fff6e0;color:#2a2118;text-align:left;font-size:11.5px;cursor:pointer}.sol-rpg-bubble .sol-rpg-choices button:hover,.sol-rpg-bubble .sol-rpg-choices button:focus-visible{background:#ffe9b8;outline:none}.sol-rpg-bubble .sol-rpg-reply{color:#7a4b0b!important;font-weight:600}.sol-rpg-bubble .sol-rpg-shrine-pattern{width:160px;margin:4px auto 2px}.sol-rpg-bubble .sol-rpg-shrine-pattern .sol-rpg-socket-glyph{font-size:14px}.sol-rpg-bubble .sol-rpg-pattern-key{font-size:10px!important;color:#5a4a30!important;margin:4px 0 0;text-align:left}
.sol-rpg-chat-close{position:absolute;right:6px;top:4px;width:20px;height:20px;line-height:18px;text-align:center;padding:0;border:1px solid #8a7550;border-radius:50%;background:#fff6e0;color:#2a2118;font-size:14px}.sol-rpg-chat-log{max-height:170px;overflow-y:auto;margin:2px 0 6px;padding-right:18px}.sol-rpg-chat-turn{max-width:88%;padding:5px 9px;border-radius:4px;font-size:11.5px!important;line-height:1.4}.sol-rpg-chat-turn.is-assistant{margin-right:auto;background:#fff6e0;color:#2a2118!important}.sol-rpg-chat-turn.is-user{margin-left:auto;background:#3b5745;color:#eef6ee!important}.sol-rpg-chat-turn.is-pending{margin-right:auto;background:transparent;color:#7a6a50!important;font-style:italic}.sol-rpg-chat-form{display:flex;gap:6px}.sol-rpg-chat-input{flex:1;min-width:0;padding:6px 9px;border:1px solid #8a7550;border-radius:4px;background:#fff6e0;color:#2a2118;font-size:11.5px}.sol-rpg-chat-input::placeholder{color:#8a7c5c}.sol-rpg-chat-send{padding:6px 12px;border:1px solid #8a7550;border-radius:4px;background:#826f38;color:#fff4d8!important;font-size:11.5px!important;font-weight:650!important}
.sol-rpg-figure-wide{width:64px;height:48px}.sol-rpg-sky{z-index:2;pointer-events:none}
.sol-rpg-prop{position:absolute;left:0;top:0;pointer-events:none;width:48px;height:48px;transform:translate(-50%,-46px) scale(var(--sprite-scale));transform-origin:50% 46px}.sol-rpg-prop canvas{display:block;width:48px;height:48px}
.sol-rpg-glint{position:absolute;left:0;top:0;pointer-events:none;width:22px;height:22px;transform:translate(-50%,-50%);background:radial-gradient(circle,#fffbe0 0 14%,#ffe08acc 34%,transparent 68%);clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);animation:sol-rpg-glint 1.6s ease-in-out infinite}
@keyframes sol-rpg-glint{0%,100%{opacity:.2;scale:.6}50%{opacity:1;scale:1.3}}@media(prefers-reduced-motion:reduce){.sol-rpg-glint{animation:none}}
.sol-rpg-hud{position:absolute;z-index:4;left:10px;top:10px;display:flex;align-items:center;gap:9px;padding:5px 8px 5px 5px;border-radius:999px;background:rgba(14,22,26,.74);border:1px solid rgba(255,240,200,.26);box-shadow:0 4px 14px #0006;pointer-events:none}
.sol-rpg-dial{display:block;width:40px;height:40px}.sol-rpg-hud-words{display:flex;flex-direction:column;line-height:1.3;padding-right:4px}.sol-rpg-hud-day{font-size:12px;font-weight:650;color:#fff3cf;white-space:nowrap}.sol-rpg-hud-hour{font-size:10.5px;color:#b9cbc4;white-space:nowrap}
.sol-rpg-secrets{pointer-events:auto;border:1px solid #d5b97099!important;background:#3a3423;border-radius:999px;padding:6px 12px;font-size:11px!important;color:#ffe9b0!important;font-weight:600!important;white-space:nowrap}
.sol-rpg-news{position:absolute;z-index:4;left:10px;top:68px;display:flex;flex-direction:column;gap:6px;max-width:min(330px,72%);pointer-events:none}
.sol-rpg-news-card{padding:8px 12px;border-radius:4px;background:rgba(14,22,26,.88);border:1px solid rgba(255,240,200,.3);border-left:3px solid #ffd76a;box-shadow:0 6px 16px #0006;animation:sol-rpg-news .4s ease both}.sol-rpg-news-card[data-kind=rumour]{border-left-color:#9fd0e8}.sol-rpg-news-card[data-kind=secret]{border-left-color:#c6ffe0}
.sol-rpg-news-card .sol-rpg-eyebrow{font-size:9px}.sol-rpg-news-card strong{display:block;font-size:13px;color:#fff3cf;margin:2px 0}.sol-rpg-news-card p{margin:0;font-size:11.5px;line-height:1.45;color:#d5e2d9}
@keyframes sol-rpg-news{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
.sol-rpg-ledger{display:grid;grid-template-columns:repeat(auto-fill,minmax(172px,1fr));gap:10px;margin-top:14px}
.sol-rpg-secret{padding:12px 12px 10px;border-radius:4px;border:1px dashed #6f8478;background:#15272b;min-height:104px}.sol-rpg-secret[data-state=rumoured]{border:1px solid #9fd0e8aa;background:#1b3038}.sol-rpg-secret[data-state=found]{border:1px solid #d8b769;background:linear-gradient(150deg,#4a4226,#2c3a2c)}
.sol-rpg-secret .sol-rpg-eyebrow{font-size:9px}.sol-rpg-secret h3{margin:3px 0 4px!important;font-size:13px!important}.sol-rpg-secret p{margin:4px 0 0!important;font-size:11.5px!important;line-height:1.45!important}.sol-rpg-secret[data-state=unknown] h3,.sol-rpg-secret[data-state=unknown] p{color:#8fa39a!important}
.sol-rpg-pips{display:flex;gap:5px;margin:1px 0 8px 2px}.sol-rpg-pip{width:7px;height:7px;transform:rotate(45deg);border:1px solid #d8b769}.sol-rpg-pip.is-on{background:#d8b769}
.sol-rpg-treasure{display:block;width:100%;max-width:440px;aspect-ratio:240/130;margin:6px auto 2px;border-radius:4px;background:radial-gradient(ellipse at 50% 78%,#3d311d,#16130f 72%)}.sol-rpg-items{list-style:none;display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:10px 0 4px;padding:0}.sol-rpg-item{padding:4px 11px;border-radius:4px;background:rgba(255,220,140,.12);border:1px solid rgba(255,220,140,.4);color:#ffe8b0;font-size:12px;font-weight:600}.sol-rpg-items.is-fresh .sol-rpg-item{animation:sol-rpg-item .45s ease both}@keyframes sol-rpg-item{from{opacity:0;transform:translateY(8px) scale(.9)}to{opacity:1;transform:none}}
`
