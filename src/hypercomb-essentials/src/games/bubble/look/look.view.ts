// games/bubble/look/look.view.ts
//
// THE LOOK'S ELEMENT, <hc-bubble-look>: Bubblebee's parts as cards, either
// full-screen over the hosts desk (the host instance, opened by
// `bubble-look:render`) or as a panel inside the game's options (the
// embedded instance, made by the look bee's openEmbedded). Framework-free, in
// an open shadow root. Defined by look.drone.ts on the first open.
//
// What it reads: the parts registry's suppliers, composed and planned as the
// game composes them; the install tree for which pack paths are on or off;
// the honey jar; and, embedded, the game it was opened from. Nothing is
// stored, and every picture is painted live. A pack goes on or off only
// through the hosts desk's one switch, `@diamondcoreprocessor.com/PackageSwitch`.

import { EffectBus, I18N_IOC_KEY, INSTALL_IOC_KEY, SignatureService } from '@hypercomb/core'
import type { I18nProvider, InstallNode, InstallProvider } from '@hypercomb/core'
import { drawBeeIcon } from '../art/bee-sprite.js'
import { BOSS_NAMES } from '../art/hud.js'
import { PASSIVE_LOOKS } from '../art/palette.js'
import { drawRoundThumbnail, drawMazeThumbnail } from '../art/thumbnails.js'
import { layOutCampaign } from '../engine/campaign-plan.js'
import type { CampaignPlan, LaidRound, PlannedWorld } from '../engine/campaign-plan.js'
import { HUSHBELL_ROUNDS, KEEPSAKE_TRAPS, KEEPSAKE_TRIGGERS } from '../engine/constants.js'
import { keepsakeHintText, STAGED_SHORT_NAMES, taskCardText } from '../engine/task-fit.js'
import { PERK_KINDS } from '../engine/types.js'
import type { ItemEffect, PlannedItem, PlayerState, TaskWord } from '../engine/types.js'
import { composeParts } from '../parts/compose.js'
import type { ComposeContext, PartsCatalog } from '../parts/compose.js'
import type { OfferRow, PartRow, PlaceAt, TaskRow } from '../parts/parts-format.js'
import { BUBBLE_PARTS_IOC_KEY } from '../parts/parts-key.js'
import type { PartSupplier } from '../parts/parts-key.js'
import { packKit } from '../parts/pack-kit.js'
import { bubbleParts } from '../parts/parts-registry.js'
import { planCampaign } from '../parts/plan.js'
import type { PlannedCampaign } from '../parts/plan.js'
import { readRunSeed } from '../parts/run-seed.js'
import { ENEMY_KINDS, GOAL_KINDS, parseRound, ROUND_ROWS, WORLD_IDS } from '../rounds/round-format.js'
import type { EnemyKind, GoalKind, RoundDefinition, WorldId } from '../rounds/round-format.js'
import { loadHoney } from '../shell/honey-jar.js'
import { playTunePreview } from '../sound/tunes.js'
import type { LookContext } from './look.drone.js'
import {
  paintBossPortrait, paintGoalCard, paintHushbellStalk, paintItemCard, paintKeepsake, paintPestCard, paintTreatCard, paintWorldCard,
} from './look.paint.js'
import { LOOK_WORDS } from './look.words.js'

export const LOOK_TAG = 'hc-bubble-look'

/** The owner the host instance claims the full-screen contract under. */
export const LOOK_WINDOW = 'bubble-look'
/** The look's words live under this namespace in the host's catalogs. */
const LOOK_NAMESPACE = 'bubblebee'
/** The desk's one switch (§1.48): declared here, never imported from sharing/. */
const PACKAGE_SWITCH_KEY = '@diamondcoreprocessor.com/PackageSwitch'
const MODES_KEY = '@diamondcoreprocessor.com/ModeRegistry'
const BACK_KEY = '@diamondcoreprocessor.com/BackGesture'
const GATE_KEY = '@diamondcoreprocessor.com/InputGate'
/** The package path of the look itself: never a source of parts. */
const LOOK_PATH = 'games/bubble/look'
/** The game's own package path: every pack lives under it. */
const GAME_PATH = 'games/bubble'

/** The sections, in the rail's order. Embedded, 'held' comes first. */
export const LOOK_SECTIONS = [
  'sources', 'worlds', 'rounds', 'items', 'pests', 'bosses', 'mazes', 'keepsakes', 'tasks', 'ladders', 'shop', 'sounds', 'climbs', 'run',
] as const
export type LookSection = (typeof LOOK_SECTIONS)[number] | 'held'

/** A small picture's size in CSS pixels; canvases are painted at twice that. */
const THUMB_W = 32
const THUMB_H = 26
const CARD_PICTURE = 64
const PIXEL_DENSITY = 2

// ── the services the look reads (each a narrow slice, read through a try) ──

interface PackageSwitchSlice {
  switchable(path: string): Promise<string | null>
  toggle(path: string): Promise<{ readonly ok: boolean; readonly live: boolean; readonly reason: string | null }>
}
type ModesSlice = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }
type BackSlice = { register(entry: { owner: string; back: () => void; active?: () => boolean }): () => void }
type GateSlice = { lock(reason: string): void; unlock(reason: string): void }
interface RegistrySlice extends EventTarget { suppliers(): readonly PartSupplier[] }

function iocGet<T>(key: string): T | undefined {
  try {
    return (window as unknown as { ioc?: { get(key: string): unknown } }).ioc?.get(key) as T | undefined
  } catch {
    return undefined
  }
}

/** The bytes of a row's text, as the signature reads them. */
const textBytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer
const COMPOSE_CONTEXT: ComposeContext = {
  sign: text => SignatureService.sign(textBytes(text)),
  signMany: texts => SignatureService.signMany(texts.map(textBytes)),
  kit: packKit,
}

// ── words ────────────────────────────────────────────────────────────────

/** One of the look's words: the host's catalog first, then the English. */
export function lookWord(key: string, params: Record<string, string | number> = {}): string {
  const said = translated(key, params)
  if (said !== null) return said
  const english = LOOK_WORDS['en']
  const count = params['count']
  const text = (count === 1 ? english[`${key}.one`] : undefined) ?? english[`${key}.other`] ?? english[key] ?? key
  return text.replace(/\{([a-z]+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole))
}

/** The hive's own words for a key, or null when it has none (the English is the caller's). */
function translated(key: string, params: Record<string, string | number>): string | null {
  const i18n = iocGet<I18nProvider>(I18N_IOC_KEY)
  if (!i18n) return null
  try {
    const said = i18n.t(key, params, LOOK_NAMESPACE)
    return said && said !== key ? said : null
  } catch {
    return null
  }
}

/** The notes a card for an item adds under its words, by what the item does. */
export function itemNoteKeys(effect: ItemEffect): readonly string[] {
  switch (effect) {
    case 'thistle':
      return ['look.perk.stages', 'look.thistle.stir']
    case 'reed-pipe':
      return ['look.perk.stages', 'look.reed.note']
    case 'nectar': case 'shoe': case 'wings': case 'umbrella': case 'clover': case 'mint': case 'rose':
      return ['look.perk.stages']
    case 'waggle-compass':
      return ['look.compass.note']
    case 'hushbell':
      return ['look.hushbell.note']
    case 'high-jump': case 'wax-shield': case 'thunder-flower': case 'dandelion': case 'swarm-call': case 'pollen-burst':
    case 'extra-bee': case 'keepsake-hint':
      return []
    default: {
      const unhandled: never = effect
      return unhandled
    }
  }
}

/** Where a place mark puts its part, in the look's words. */
function placeWord(at: PlaceAt): string {
  switch (at.kind) {
    case 'slot': return lookWord('look.slot', { slot: at.slot })
    case 'tier': return lookWord(at.tier === 'easy' ? 'look.tier.easy' : 'look.tier.hard')
    case 'bonus': return lookWord('look.at.bonus')
    case 'gem': return lookWord('look.at.gem')
    case 'boss': return lookWord('look.section.bosses')
    case 'maze': return lookWord('look.section.mazes')
    case 'order': return String(at.order)
    case 'keepsakes': return lookWord('look.section.keepsakes')
    case 'ladder': return lookWord('look.section.ladders')
    default: {
      const unhandled: never = at
      return String(unhandled)
    }
  }
}

/** A pest's name for a card: its id read aloud, many when the count is not one. */
const pestName = (kind: EnemyKind, count = 1): string => {
  const name = kind.replace(/-/g, ' ')
  return count === 1 ? name : `${name}s`
}

/** A task's card in the look's words, its numbers filled in. In English (or when the
 *  hive has no words for it) it is the game's own card text, the one the intro card reads. */
export function lookTaskText(task: Pick<TaskRow, 'word' | 'count' | 'seconds' | 'pest'>): string {
  const word: TaskWord = task.word
  const count = task.count ?? 0
  const seconds = task.seconds ?? 0
  const locale = iocGet<I18nProvider>(I18N_IOC_KEY)?.locale ?? 'en'
  if (!/^en\b/i.test(locale)) {
    const said = translated(`look.task.${word}`, {
      count, seconds, pest: task.pest ? pestName(task.pest, count) : 'pests',
    })
    if (said !== null) return said
  }
  return taskCardText({ word, count, seconds, pest: task.pest })
}

// ── reading ──────────────────────────────────────────────────────────────

/** One source of rows as the Sources section shows it. */
export interface LookSource {
  readonly name: string
  readonly label: string
  /** The package path the desk switches; null: always on. */
  readonly path: string | null
  readonly on: boolean
  /** The install node's description (an off pack's only words). */
  readonly description: string
  readonly rows: number
  readonly problems: readonly string[]
}

interface LookReading {
  readonly catalog: PartsCatalog
  readonly planned: PlannedCampaign
  readonly sources: readonly LookSource[]
  readonly honey: number
}

const offBy = (off: ReadonlySet<string>, path: string): boolean =>
  [...off].some(unit => path === unit || path.startsWith(`${unit}/`))

/** The sources (§1.49): the install tree's bee-bearing nodes under the game,
 *  each on or off, joined to the registry's suppliers by path; with no
 *  installed tree (a dev shell), the registry alone. */
export async function readLookSources(suppliers: readonly PartSupplier[], catalog: PartsCatalog): Promise<LookSource[]> {
  const install = iocGet<InstallProvider>(INSTALL_IOC_KEY)
  let nodes: InstallNode[] = []
  let off: ReadonlySet<string> = new Set()
  try {
    const sig = install?.installedSig() ?? null
    if (install && sig) {
      nodes = (await install.nodesOf(sig, [])).filter(node =>
        node.path.startsWith(`${GAME_PATH}/`) && node.bees.length > 0 && node.path !== LOOK_PATH && !node.path.startsWith(`${LOOK_PATH}/`))
      off = install.offUnits()
    }
  } catch {
    nodes = []
  }
  const counted = (supplier: PartSupplier | undefined): Pick<LookSource, 'rows' | 'problems'> => supplier ? {
    rows: catalog.rows.filter(entry => entry.from.some(origin => origin.name === supplier.name)).length,
    problems: catalog.refused.filter(entry => entry.from === supplier.name).flatMap(entry => entry.problems),
  } : { rows: 0, problems: [] }
  const sources: LookSource[] = []
  const joined = new Set<string>()
  for (const supplier of suppliers) {
    if (supplier.path !== null) continue
    sources.push({ name: supplier.name, label: supplier.label, path: null, on: true, description: '', ...counted(supplier) })
    joined.add(supplier.name)
  }
  for (const node of [...nodes].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    const supplier = suppliers.find(each => each.path === node.path)
    if (supplier) joined.add(supplier.name)
    const on = !offBy(off, node.path)
    sources.push({
      name: supplier?.name ?? node.path, label: supplier?.label ?? node.name, path: node.path, on, description: node.description,
      ...counted(on ? supplier : undefined),
    })
  }
  for (const supplier of suppliers) {
    if (joined.has(supplier.name)) continue
    sources.push({ name: supplier.name, label: supplier.label, path: supplier.path, on: true, description: '', ...counted(supplier) })
  }
  return sources
}

// ── the element ──────────────────────────────────────────────────────────

/** A switch's answer, shown under its source until the next read. */
interface SwitchNote { readonly path: string; readonly text: string; readonly restart: boolean; readonly desk: boolean }

export class BubbleLookElement extends HTMLElement {
  #context: LookContext | null = null
  #reading: LookReading | null = null
  #section: LookSection = 'worlds'
  /** The package path it was opened on (the source it marks). */
  #path = GAME_PATH
  #note: SwitchNote | null = null
  #busy = ''
  #preview: { readonly seed: number; readonly laid: readonly LaidRound[] } | null = null
  #seedText = ''
  #seedBad = false
  #reads = 0
  #root: ShadowRoot | null = null
  readonly #cleanup: (() => void)[] = []
  readonly #release: (() => void)[] = []
  #stopTune: (() => void) | null = null
  #audio: AudioContext | null = null

  /** Set by openEmbedded before the element is connected. */
  set context(context: LookContext | null) {
    this.#context = context
  }

  get embedded(): boolean {
    return this.hasAttribute('embedded')
  }

  /** The section on show. */
  get section(): LookSection {
    return this.#section
  }

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = this.attachShadow({ mode: 'open' })
    }
    const registry = this.#registry()
    const reread = (): void => { if (this.embedded || this.hasAttribute('open')) void this.#read() }
    registry.addEventListener('change', reread)
    this.#cleanup.push(() => registry.removeEventListener('change', reread))
    this.#cleanup.push(EffectBus.on('packages:changed', reread))
    if (this.embedded) {
      this.#section = 'held'
      this.#embeddedKeys()
      void this.#read()
    } else {
      this.#cleanup.push(EffectBus.on<{ open?: boolean; path?: string }>('bubble-look:render', payload => {
        if (payload?.open) this.#open(typeof payload.path === 'string' ? payload.path : GAME_PATH)
        else this.#close()
      }))
    }
    this.#render()
  }

  disconnectedCallback(): void {
    this.#close()
    for (const off of this.#cleanup.splice(0)) off()
    this.#stopTune?.()
    this.#stopTune = null
    // playTunePreview's caller owns the context and closes it.
    void this.#audio?.close().catch(() => undefined)
    this.#audio = null
  }

  // ── open and close (the host instance) ───────────────────────────────

  #open(path: string): void {
    this.#path = path
    this.#section = path === GAME_PATH ? 'worlds' : 'sources'
    if (!this.hasAttribute('open')) {
      this.setAttribute('open', '')
      this.#claim()
    }
    void this.#read()
  }

  #close(): void {
    if (!this.hasAttribute('open')) return
    this.removeAttribute('open')
    for (const release of this.#release.splice(0)) {
      try { release() } catch (error) { console.warn('[bubblebee] the parts view could not let go', error) }
    }
    this.#render()
  }

  /** Close the host instance: said on the bus, which its own subscription hears. */
  #closeLook(): void {
    EffectBus.emit('bubble-look:render', { open: false })
  }

  /** The full-screen desk contract (§1.50): the view mode, the keymap, the
   *  input gate, the back gesture and Escape, all let go on close. */
  #claim(): void {
    const modes = iocGet<ModesSlice>(MODES_KEY)
    if (modes) {
      modes.enter('view:active', LOOK_WINDOW)
      this.#release.push(() => modes.exit('view:active', LOOK_WINDOW))
    }
    EffectBus.emit('keymap:suppress', { reason: LOOK_WINDOW })
    this.#release.push(() => EffectBus.emit('keymap:unsuppress', { reason: LOOK_WINDOW }))
    const gate = iocGet<GateSlice>(GATE_KEY)
    if (gate) {
      gate.lock(LOOK_WINDOW)
      this.#release.push(() => gate.unlock(LOOK_WINDOW))
    }
    const back = iocGet<BackSlice>(BACK_KEY)
    if (back) {
      const off = back.register({ owner: LOOK_WINDOW, active: () => this.hasAttribute('open'), back: () => this.#closeLook() })
      this.#release.push(off)
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
      if (this.#typingIn(event)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#closeLook()
    }
    window.addEventListener('keydown', onKeyDown, { capture: true })
    this.#release.push(() => window.removeEventListener('keydown', onKeyDown, { capture: true }))
  }

  /** Embedded, Escape inside the look goes back to the options, and nothing else hears it. */
  #embeddedKeys(): void {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || !event.composedPath().includes(this)) return
      if (this.#typingIn(event)) return
      event.preventDefault()
      event.stopImmediatePropagation()
      this.#context?.back()
    }
    window.addEventListener('keydown', onKeyDown, { capture: true })
    this.#cleanup.push(() => window.removeEventListener('keydown', onKeyDown, { capture: true }))
  }

  /** A field being typed in lets go of Escape first. */
  #typingIn(event: KeyboardEvent): boolean {
    const field = event.composedPath().find(target => target instanceof HTMLInputElement)
    if (!(field instanceof HTMLInputElement)) return false
    if (this.#root?.activeElement !== field) return false
    field.blur()
    return true
  }

  // ── reading ──────────────────────────────────────────────────────────

  #registry(): RegistrySlice {
    return iocGet<RegistrySlice>(BUBBLE_PARTS_IOC_KEY) ?? bubbleParts
  }

  async #read(): Promise<void> {
    const read = ++this.#reads
    const suppliers = this.#registry().suppliers()
    let catalog: PartsCatalog
    try {
      catalog = await composeParts(suppliers, COMPOSE_CONTEXT)
    } catch {
      catalog = { rows: [], refused: [] }
    }
    const given = this.#context?.plan() ?? null
    const planned = given ?? planCampaign(catalog)
    const sources = await readLookSources(suppliers, catalog)
    let honey = 0
    if (this.#context) {
      honey = this.#context.honey()
    } else {
      try { honey = await loadHoney() } catch { honey = 0 }
    }
    if (read !== this.#reads) return
    this.#reading = { catalog, planned, sources, honey }
    this.#render()
    this.dispatchEvent(new CustomEvent('look-read'))
  }

  // ── the switch ───────────────────────────────────────────────────────

  async #flip(path: string): Promise<void> {
    if (this.#busy) return
    const service = iocGet<PackageSwitchSlice>(PACKAGE_SWITCH_KEY)
    if (!service) {
      this.#note = { path, text: '', restart: false, desk: true }
      this.#render()
      return
    }
    this.#busy = path
    this.#render()
    try {
      const why = await service.switchable(path)
      if (why) {
        this.#note = { path, text: why, restart: false, desk: true }
      } else {
        const outcome = await service.toggle(path)
        if (!outcome.ok) this.#note = { path, text: outcome.reason ?? '', restart: false, desk: true }
        else if (!outcome.live) this.#note = { path, text: lookWord('look.apply.restart'), restart: true, desk: false }
        else this.#note = { path, text: lookWord('look.apply.next'), restart: false, desk: false }
      }
    } catch (error) {
      this.#note = { path, text: error instanceof Error ? error.message : String(error), restart: false, desk: true }
    } finally {
      this.#busy = ''
    }
    this.#render()
    void this.#read()
  }

  /** Off here, or refused: the hosts desk, drilled to the path. Embedded,
   *  the jar is saved and the game closed first. */
  async #toDesk(path: string): Promise<void> {
    if (this.#context) {
      try { await this.#context.saveJar?.() } catch { /* the desk still opens */ }
      this.#context.closeGame?.()
    } else {
      this.#closeLook()
    }
    EffectBus.emitTransient('packages:open', { at: path })
  }

  /** A switch that applies after a restart: the jar first, in the game. */
  async #restart(): Promise<void> {
    try { await this.#context?.saveJar?.() } catch { /* restart anyway */ }
    try { window.location.reload() } catch { /* a page with no reload */ }
  }

  // ── the preview ──────────────────────────────────────────────────────

  #previewSeed(text: string): void {
    this.#seedText = text
    const plan = this.#reading?.planned.plan ?? null
    const seed = readRunSeed(text.trim())
    if (seed === null || !plan) {
      this.#seedBad = seed === null
      this.#preview = null
    } else {
      this.#seedBad = false
      this.#preview = { seed, laid: layOutCampaign(plan, seed, 1) }
    }
    this.#render()
  }

  // ── rendering ────────────────────────────────────────────────────────

  #render(): void {
    const root = this.#root
    if (!root) return
    const focused = root.activeElement instanceof HTMLElement ? root.activeElement.dataset['focus'] ?? null : null
    root.replaceChildren()
    const style = document.createElement('style')
    style.textContent = LOOK_STYLE
    root.append(style)
    if (!this.embedded && !this.hasAttribute('open')) return
    const frame = el('div', 'lk-frame')
    frame.setAttribute('role', this.embedded ? 'region' : 'dialog')
    frame.setAttribute('aria-label', lookWord('look.title'))
    const head = el('header', 'lk-head')
    head.append(el('h2', 'lk-title', lookWord('look.title')))
    if (this.#reading) head.append(el('span', 'lk-honey', lookWord('look.honey', { count: this.#reading.honey })))
    const leave = button('lk-leave', lookWord(this.embedded ? 'look.back' : 'look.close'), () => {
      if (this.#context) this.#context.back()
      else this.#closeLook()
    })
    leave.dataset['focus'] = 'leave'
    head.append(leave)
    const rail = el('nav', 'lk-rail')
    const sections: LookSection[] = this.embedded ? ['held', ...LOOK_SECTIONS] : [...LOOK_SECTIONS]
    for (const section of sections) {
      const item = button('lk-rail-item', lookWord(section === 'held' ? 'look.held' : `look.section.${section}`), () => {
        this.#section = section
        this.#render()
      })
      item.dataset['section'] = section
      item.dataset['focus'] = `rail-${section}`
      if (section === this.#section) item.setAttribute('aria-current', 'true')
      rail.append(item)
    }
    const main = el('main', 'lk-main')
    main.dataset['section'] = this.#section
    main.append(...this.#sectionCards())
    frame.append(head, rail, main)
    root.append(frame)
    if (focused) root.querySelector<HTMLElement>(`[data-focus="${focused}"]`)?.focus({ preventScroll: true })
  }

  #sectionCards(): HTMLElement[] {
    const reading = this.#reading
    if (!reading) return []
    const plan = reading.planned.plan
    switch (this.#section) {
      case 'held': return this.#heldCards(reading)
      case 'sources': return this.#sourceCards(reading)
      case 'worlds': return plan ? plan.worlds.map((world, index) => this.#worldCard(world, index)) : [emptyNote()]
      case 'rounds': return this.#roundCards(reading)
      case 'items': return this.#itemCards(reading)
      case 'pests': return this.#pestCards(reading)
      case 'bosses': return this.#bossCards(reading)
      case 'mazes': return rowsOf(reading.catalog, 'maze').map(row => card('maze', [row.value.name], picture(THUMB_W * 2, THUMB_H * 2, (ctx, w, h) => drawMazeThumbnail(ctx, row.value, w, h)), [
        lookWord('look.clock', { count: row.value.clock }), ...(row.value.dark === true ? [lookWord('look.dark')] : []),
      ]))
      case 'keepsakes': return this.#keepsakeCards(reading)
      case 'tasks': return this.#taskCards(reading)
      case 'ladders': return this.#ladderCards(reading)
      case 'shop': return this.#shopCards(reading)
      case 'sounds': return this.#soundCards(plan)
      case 'climbs': return this.#climbCards(plan)
      case 'run': return this.#runCards(reading)
      default: {
        const unhandled: never = this.#section
        return unhandled
      }
    }
  }

  #sourceCards(reading: LookReading): HTMLElement[] {
    return reading.sources.map(source => {
      const lines: string[] = []
      if (source.path) lines.push(source.path)
      const box = card('source', [source.label], null, lines)
      box.dataset['source'] = source.name
      if (source.path === this.#path) box.setAttribute('aria-current', 'true')
      if (!source.on) {
        box.classList.add('lk-off')
        box.append(el('span', 'lk-chip', lookWord('look.off')))
        if (source.description) box.append(el('p', 'lk-line', source.description))
        box.append(el('p', 'lk-line lk-off-here', lookWord('look.off-here')))
      } else {
        box.append(el('p', 'lk-line', lookWord('look.rows', { count: source.rows })))
        if (source.problems.length) {
          box.append(el('p', 'lk-line lk-problems', lookWord('look.problems', { count: source.problems.length })))
          const list = el('ul', 'lk-problem-list')
          for (const problem of source.problems) list.append(el('li', '', problem))
          box.append(list)
        }
      }
      if (source.path === null) {
        box.append(el('span', 'lk-always', lookWord('look.always')))
      } else {
        const path = source.path
        const toggle = button('lk-switch', lookWord(source.on ? 'look.on' : 'look.off'), () => { void this.#flip(path) })
        toggle.setAttribute('role', 'switch')
        toggle.setAttribute('aria-checked', String(source.on))
        toggle.dataset['focus'] = `switch-${path}`
        if (this.#busy) toggle.disabled = true
        box.append(toggle)
      }
      const note = this.#note
      if (note && note.path === source.path) {
        const said = el('div', 'lk-note')
        if (note.text) said.append(el('p', 'lk-line', note.text))
        if (note.restart) said.append(button('lk-restart', lookWord('look.restart'), () => { void this.#restart() }))
        if (note.desk) said.append(button('lk-desk', lookWord('look.desk'), () => { void this.#toDesk(note.path) }))
        box.append(said)
      }
      return box
    }).concat(
      // What the plan left out, in its own words.
      reading.planned.notes.map(note => el('p', 'lk-hint lk-plan-note', note)),
      reading.sources.length ? [el('p', 'lk-hint', lookWord('look.save-hint'))] : [],
    )
  }

  #worldCard(world: PlannedWorld, index: number): HTMLElement {
    const scene = world.fixed[1]?.definition ?? Object.values(world.fixed)[0]?.definition ?? world.easy[0]?.definition ?? null
    const box = card('world', [`${index + 1}. ${world.name}`], scene ? picture(CARD_PICTURE * 2, CARD_PICTURE, (ctx, w, h) => paintWorldCard(ctx, scene, w, h)) : null, [])
    const strip = el('div', 'lk-strip')
    const layout = world.layout
    for (let slot = 1; slot <= layout.slots; slot++) {
      const cell = el('div', 'lk-slot')
      cell.dataset['slot'] = String(slot)
      cell.title = lookWord('look.slot', { slot })
      const tall = layout.tall.includes(slot)
      if (tall) cell.classList.add('lk-tall')
      const fixed = layout.fixed.includes(slot) ? world.fixed[slot] : undefined
      if (fixed) {
        cell.classList.add('lk-fixed')
        cell.append(picture(THUMB_W, tall ? THUMB_H * 2 : THUMB_H, (ctx, w, h) => drawRoundThumbnail(ctx, fixed.definition, w, h)))
      } else if (layout.easy.includes(slot) || layout.hard.includes(slot)) {
        const easy = layout.easy.includes(slot)
        cell.classList.add(easy ? 'lk-tier-easy' : 'lk-tier-hard')
        cell.title = `${lookWord('look.slot', { slot })} · ${lookWord(easy ? 'look.tier.easy' : 'look.tier.hard')}`
        cell.append(el('span', 'lk-count', String((easy ? world.easy : world.hard).length)))
      }
      strip.append(cell)
    }
    box.append(strip)
    const extras = el('div', 'lk-extras')
    if (world.boss) {
      const room = world.boss.room
      extras.append(picture(THUMB_W, THUMB_W, (ctx, w, h, time) => paintBossPortrait(ctx, room, w, h, time)))
    }
    if (world.maze) {
      const maze = world.maze
      extras.append(picture(THUMB_W, THUMB_H, (ctx, w, h) => drawMazeThumbnail(ctx, maze, w, h)))
    }
    if (world.keepsakeNames) extras.append(el('span', 'lk-line', world.keepsakeNames.join(' · ')))
    if (world.ladder) {
      for (const step of world.ladder.steps) {
        const look = step.look
        extras.append(picture(THUMB_H / 2, THUMB_H / 2, (ctx, w, h) => paintTreatCard(ctx, look, w, h)))
      }
    }
    box.append(extras)
    return box
  }

  #roundCards(reading: LookReading): HTMLElement[] {
    const places = rowsOf(reading.catalog, 'place')
    const worlds = rowsOf(reading.catalog, 'world')
    const worldName = (id: string): string => worlds.find(row => row.value.id === id)?.value.name ?? id
    return rowsOf(reading.catalog, 'round').map(row => {
      const definition = row.value
      const tall = definition.map.length > ROUND_ROWS
      const where = places.filter(place => place.value.part === row.sig).map(place => `${worldName(place.value.world)} · ${placeWord(place.value.at)}`)
      const box = card('round', [definition.name],
        picture(THUMB_W * 2, tall ? THUMB_H * 4 : THUMB_H * 2, (ctx, w, h) => drawRoundThumbnail(ctx, definition, w, h)),
        [definition.id, `${definition.world} · ${definition.kind}`, ...where])
      return box
    })
  }

  #itemCards(reading: LookReading): HTMLElement[] {
    const offers = rowsOf(reading.catalog, 'offer')
    return rowsOf(reading.catalog, 'item').map(row => {
      const item = row.value
      const hushbell = item.look === 'hushbell'
      const box = card('item', [item.name], hushbell ? null : picture(CARD_PICTURE / 2, CARD_PICTURE / 2, (ctx, w, h, time) => paintItemCard(ctx, item.look, w, h, time)), [item.does, item.effect])
      box.dataset['item'] = item.id
      box.dataset['effect'] = item.effect
      if (hushbell) box.prepend(hushbellStalks())
      for (const key of itemNoteKeys(item.effect)) box.append(el('p', 'lk-line lk-item-note', lookWord(key)))
      if (item.weight > 0) box.append(el('p', 'lk-line', lookWord('look.weight', { weight: item.weight })))
      for (const offer of offers.filter(each => each.value.item === item.id)) box.append(el('p', 'lk-line lk-price', priceText(offer.value)))
      return box
    })
  }

  #pestCards(reading: LookReading): HTMLElement[] {
    const cast = new Set<EnemyKind>()
    const rooms = [
      ...rowsOf(reading.catalog, 'round').map(row => row.value),
      ...rowsOf(reading.catalog, 'boss').map(row => row.value.room),
    ]
    for (const room of rooms) {
      try {
        for (const enemy of parseRound(room).enemies) cast.add(enemy.kind)
      } catch {
        // A round the game cannot read casts nobody.
      }
    }
    return ENEMY_KINDS.filter(kind => cast.has(kind)).map(kind =>
      card('pest', [pestName(kind)], picture(CARD_PICTURE / 2, CARD_PICTURE / 2, (ctx, w, h, time) => paintPestCard(ctx, kind, w, h, time)), []))
  }

  #bossCards(reading: LookReading): HTMLElement[] {
    const places = rowsOf(reading.catalog, 'place')
    const worlds = rowsOf(reading.catalog, 'world')
    return rowsOf(reading.catalog, 'boss').map(row => {
      const boss = row.value
      const kind = boss.room.bossKind
      const home = places.find(place => place.value.part === row.sig && place.value.at.kind === 'boss')?.value.world
      const homeName = home ? worlds.find(world => world.value.id === home)?.value.name ?? home : null
      return card('boss', [kind ? BOSS_NAMES[kind] : boss.room.name],
        picture(CARD_PICTURE, CARD_PICTURE, (ctx, w, h, time) => paintBossPortrait(ctx, boss.room, w, h, time)), [
          lookWord(boss.class === 'main' ? 'look.class.main' : 'look.class.intermittent'),
          ...(homeName ? [homeName] : []),
          ...(boss.health !== null ? [lookWord('look.health', { count: boss.health })] : []),
        ])
    })
  }

  #keepsakeCards(reading: LookReading): HTMLElement[] {
    return rowsOf(reading.catalog, 'keepsakes').map(row => {
      const box = card('keepsakes', [row.value.id], null, [])
      const set = el('div', 'lk-set')
      row.value.keepsakes.forEach((entry, index) => {
        const figure = el('figure', 'lk-figure')
        figure.append(picture(THUMB_H, THUMB_H, (ctx, w, h, time) => paintKeepsake(ctx, entry.look, w, h, time)), el('figcaption', '', entry.name))
        // Entry i grows on the i-th trigger; the HUD and the intro card read the same hint.
        const trigger = KEEPSAKE_TRIGGERS[index]
        if (trigger) figure.append(el('p', 'lk-line lk-trigger', keepsakeHintText(trigger, KEEPSAKE_TRAPS)))
        set.append(figure)
      })
      box.append(set)
      return box
    })
  }

  #taskCards(reading: LookReading): HTMLElement[] {
    const items = reading.planned.items
    return rowsOf(reading.catalog, 'task').map(row => {
      const task = row.value
      const reward = task.reward
      let icon: HTMLElement | null = null
      let worth = ''
      if (reward.kind === 'item') {
        const effect = items.find(item => item.id === reward.item)?.effect ?? null
        if (effect) icon = picture(THUMB_H, THUMB_H, (ctx, w, h, time) => paintItemCard(ctx, effect, w, h, time))
        worth = items.find(item => item.id === reward.item)?.name ?? reward.item
      } else {
        const look = reward.look
        icon = picture(THUMB_H, THUMB_H, (ctx, w, h) => paintTreatCard(ctx, look, w, h))
        worth = String(reward.value)
      }
      const box = card('task', [lookTaskText(task)], icon, [worth])
      box.dataset['task'] = task.id
      return box
    })
  }

  #ladderCards(reading: LookReading): HTMLElement[] {
    return rowsOf(reading.catalog, 'ladder').map(row => {
      const ladder = row.value
      const box = card('ladder', [ladder.id], null, [])
      const steps = el('div', 'lk-set')
      for (const step of ladder.steps) {
        const figure = el('figure', 'lk-figure')
        const look = step.look
        figure.append(picture(THUMB_H, THUMB_H, (ctx, w, h) => paintTreatCard(ctx, look, w, h)), el('figcaption', '', String(step.value)))
        steps.append(figure)
      }
      const large = el('figure', 'lk-figure lk-large')
      const look = ladder.large.look
      large.append(picture(THUMB_W, THUMB_W, (ctx, w, h) => paintTreatCard(ctx, look, w, h)), el('figcaption', '', `${ladder.large.base} + ${ladder.large.perClimb}`))
      steps.append(large)
      box.append(steps)
      return box
    })
  }

  #shopCards(reading: LookReading): HTMLElement[] {
    const cards: HTMLElement[] = [el('p', 'lk-hint', lookWord('look.honey', { count: reading.honey }))]
    for (const world of reading.planned.plan?.worlds ?? []) {
      if (!world.offers.length) continue
      const box = card('shop', [world.name], null, [])
      for (const offer of world.offers) {
        const line = el('div', 'lk-offer')
        const effect = offer.item.look
        line.append(picture(THUMB_H, THUMB_H, (ctx, w, h, time) => paintItemCard(ctx, effect, w, h, time)), el('span', '', offer.item.name), el('span', 'lk-price', lookWord('look.price', { count: offer.price })))
        box.append(line)
      }
      cards.push(box)
    }
    return cards
  }

  #soundCards(plan: CampaignPlan | null): HTMLElement[] {
    const looks = plan ? [...new Set(plan.worlds.map(world => world.look))] : [...WORLD_IDS]
    return looks.map((look: WorldId) => {
      const box = card('sound', [plan?.worlds.find(world => world.look === look)?.name ?? look], null, [])
      box.append(button('lk-listen', lookWord('look.listen'), () => this.#listen(look)))
      return box
    })
  }

  #listen(look: WorldId): void {
    this.#stopTune?.()
    this.#stopTune = null
    try {
      this.#audio ??= new AudioContext()
      this.#stopTune = playTunePreview(look, this.#audio)
    } catch {
      // No sound on this page.
    }
  }

  #climbCards(plan: CampaignPlan | null): HTMLElement[] {
    return GOAL_KINDS.map((goal: GoalKind) => {
      const where: string[] = []
      for (const world of plan?.worlds ?? []) {
        for (const [slot, round] of Object.entries(world.fixed)) {
          if (round.definition.goal === goal) where.push(`${world.name} · ${lookWord('look.slot', { slot })}`)
        }
      }
      const box = card('climb', [lookWord(`look.goal.${goal}`)], picture(CARD_PICTURE / 2, CARD_PICTURE / 2, (ctx, w, h, time) => paintGoalCard(ctx, goal, w, h, time)), where)
      box.dataset['goal'] = goal
      return box
    })
  }

  #runCards(reading: LookReading): HTMLElement[] {
    const plan = reading.planned.plan
    if (!plan) return [emptyNote()]
    const cards: HTMLElement[] = []
    const form = el('form', 'lk-seed')
    const label = el('label', 'lk-seed-label', lookWord('look.seed'))
    const field = document.createElement('input')
    field.type = 'text'
    field.className = 'lk-seed-field'
    field.value = this.#seedText
    field.autocomplete = 'off'
    field.spellcheck = false
    field.dataset['focus'] = 'seed'
    label.append(field)
    const go = button('lk-preview', lookWord('look.seed.preview'), () => undefined)
    go.type = 'submit'
    form.append(label, go)
    form.addEventListener('submit', event => {
      event.preventDefault()
      this.#previewSeed(field.value)
    })
    cards.push(form)
    if (this.#seedBad) cards.push(el('p', 'lk-line lk-bad', lookWord('look.seed.bad')))
    const game = this.#context?.game() ?? null
    if (this.#preview) {
      cards.push(runGrid(plan, this.#preview.laid, -1))
    } else if (game && game.seed) {
      // Embedded: the run in play, with the bees' place marked.
      cards.push(runGrid(plan, layOutCampaign(plan, game.seed, Math.max(1, game.lap)), game.roundIndex))
    }
    return cards
  }

  #heldCards(reading: LookReading): HTMLElement[] {
    const game = this.#context?.game() ?? null
    if (!game) return []
    return game.players.slice(0, game.playerCount).map(player => heldCard(player, reading.planned.items))
  }
}

// ── pieces ───────────────────────────────────────────────────────────────

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag)
  if (className) made.className = className
  if (text !== undefined) made.textContent = text
  return made
}

function button(className: string, text: string, act: () => void): HTMLButtonElement {
  const made = el('button', className, text)
  made.type = 'button'
  made.addEventListener('click', act)
  return made
}

type Painter = (ctx: CanvasRenderingContext2D, width: number, height: number, time: number) => void

/** A small canvas painted once at twice its CSS size. A picture that fails
 *  to paint is left blank: one card never breaks the look. */
function picture(width: number, height: number, paint: Painter): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.className = 'lk-picture'
  canvas.width = width * PIXEL_DENSITY
  canvas.height = height * PIXEL_DENSITY
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    ctx = null
  }
  if (ctx) {
    try {
      ctx.save()
      ctx.scale(PIXEL_DENSITY, PIXEL_DENSITY)
      paint(ctx, width, height, 0)
      ctx.restore()
    } catch (error) {
      console.warn('[bubblebee] a card picture could not be painted', error)
    }
  }
  return canvas
}

function card(kind: string, title: readonly string[], art: HTMLElement | null, lines: readonly string[]): HTMLElement {
  const box = el('article', `lk-card lk-${kind}`)
  if (art) box.append(art)
  for (const text of title) box.append(el('h3', 'lk-name', text))
  for (const text of lines) box.append(el('p', 'lk-line', text))
  return box
}

function emptyNote(): HTMLElement {
  return el('p', 'lk-hint lk-empty', lookWord('look.empty'))
}

function priceText(offer: OfferRow): string {
  return lookWord('look.price', { count: offer.price })
}

/** The hushbell's card picture: its three stalks, 1, 3 and 5 bells, each named. */
function hushbellStalks(): HTMLElement {
  const set = el('div', 'lk-set lk-stalks')
  for (const rounds of HUSHBELL_ROUNDS) {
    const figure = el('figure', 'lk-figure lk-stalk')
    figure.dataset['rounds'] = String(rounds)
    figure.append(picture(THUMB_W, THUMB_W, (ctx, w, h, time) => paintHushbellStalk(ctx, rounds, w, h, time)), el('figcaption', '', lookWord('look.rounds', { count: rounds })))
    set.append(figure)
  }
  return set
}

function rowsOf<K extends PartRow['kind']>(catalog: PartsCatalog, kind: K): PartRow<K>[] {
  return catalog.rows.map(entry => entry.row).filter((row): row is PartRow<K> => row.kind === kind)
}

/** One bee's perks and where each came from. */
function heldCard(player: PlayerState, items: readonly PlannedItem[]): HTMLElement {
  const box = el('article', 'lk-card lk-held')
  box.dataset['bee'] = String(player.slot)
  box.append(picture(THUMB_H, THUMB_H, (ctx, w, h) => drawBeeIcon(ctx, player.slot, w / 2, h / 2, Math.min(w, h))))
  for (const perk of PERK_KINDS) {
    if (!player.powers[perk]) continue
    const line = el('div', 'lk-offer')
    const named = items.find(item => item.effect === perk)?.name ?? STAGED_SHORT_NAMES[perk]
    line.append(picture(THUMB_H, THUMB_H, (ctx, w, h, time) => paintItemCard(ctx, perk, w, h, time)), el('span', '', named))
    const source = player.perkSources[perk]
    if (source) {
      const from = (source.row ? items.find(item => item.id === source.row)?.name : undefined) ?? source.how
      line.append(el('span', 'lk-source', lookWord('look.source', { name: from })))
    }
    box.append(line)
  }
  return box
}

/** A run laid out: a row a world, a column a slot, each with its marks. */
function runGrid(plan: CampaignPlan, laid: readonly LaidRound[], here: number): HTMLElement {
  const grid = el('div', 'lk-run')
  plan.worlds.forEach((world, index) => {
    const row = el('div', 'lk-run-row')
    row.dataset['world'] = String(index)
    row.append(el('span', 'lk-run-name', world.name))
    laid.forEach((round, at) => {
      if (round.world !== index) return
      row.append(runCell(round, at === here))
    })
    if (world.boss) {
      const room = world.boss.room
      const boss = el('span', 'lk-mark lk-mark-boss')
      boss.title = room.bossKind ? BOSS_NAMES[room.bossKind] : room.name
      boss.append(picture(THUMB_H, THUMB_H, (ctx, w, h, time) => paintBossPortrait(ctx, room, w, h, time)))
      row.append(boss)
    }
    grid.append(row)
  })
  return grid
}

function runCell(round: LaidRound, here: boolean): HTMLElement {
  const cell = el('div', 'lk-run-cell')
  cell.dataset['slot'] = String(round.slot)
  if (round.tier === 'fixed') cell.classList.add('lk-fixed')
  if (here) cell.classList.add('lk-here')
  const definition: RoundDefinition = round.definition
  const tall = definition.map.length > ROUND_ROWS
  if (tall) cell.classList.add('lk-tall')
  cell.append(picture(THUMB_W, tall ? THUMB_H * 2 : THUMB_H, (ctx, w, h) => drawRoundThumbnail(ctx, definition, w, h)))
  const marks = el('div', 'lk-marks')
  if (round.task) {
    const task = el('span', 'lk-mark lk-mark-task', '!')
    task.title = lookTaskText(round.task)
    marks.append(task)
  }
  if (round.wander) {
    const wander = el('span', 'lk-mark lk-mark-wander', '?')
    wander.title = lookWord('look.class.intermittent')
    marks.append(wander)
  }
  if (round.passive) {
    const bell = el('span', 'lk-mark lk-mark-bell')
    bell.dataset['rounds'] = String(round.passive.rounds)
    bell.style.background = PASSIVE_LOOKS[round.passive.kind].colour(round.passive.rounds)
    bell.title = round.passive.item.name
    marks.append(bell)
  }
  if (round.trapHold > 1) {
    const z = el('span', 'lk-mark lk-mark-z', 'z')
    z.title = `× ${round.trapHold}`
    marks.append(z)
  }
  for (const [dealt, mark] of [[round.compass, 'lk-mark-compass'], [round.reed, 'lk-mark-reed']] as const) {
    if (!dealt) continue
    const icon = el('span', `lk-mark ${mark}`)
    icon.title = dealt.name
    const effect = dealt.look
    icon.append(picture(THUMB_H / 2, THUMB_H / 2, (ctx, w, h, time) => paintItemCard(ctx, effect, w, h, time)))
    marks.append(icon)
  }
  cell.append(marks)
  return cell
}

// ── style (CSS radius only 4px or 50%) ───────────────────────────────────

const LOOK_STYLE = `
:host{--lk-ink:#f4ead2;--lk-panel:#1d1408;--lk-accent:#ffb32e;--lk-line:rgba(244,234,210,0.22);display:none;font:13px/1.4 system-ui,sans-serif;color:var(--lk-ink);}
:host([open]){display:block;position:fixed;inset:0;z-index:60002;background:var(--lk-panel);}
:host([embedded]){display:block;position:relative;height:100%;--lk-ink:var(--bb-ink,#f4ead2);--lk-panel:var(--bb-panel,#1d1408);--lk-accent:var(--bb-accent,#ffb32e);background:var(--lk-panel);}
.lk-frame{display:grid;grid-template-columns:11rem 1fr;grid-template-rows:auto 1fr;height:100%;box-sizing:border-box;}
.lk-head{grid-column:1/3;display:flex;align-items:center;gap:12px;padding:8px 12px;border-bottom:1px solid var(--lk-line);}
.lk-title{margin:0;font-size:15px;flex:1;}
.lk-honey{color:var(--lk-accent);}
button{font:inherit;color:inherit;background:transparent;border:1px solid var(--lk-line);border-radius:4px;padding:3px 9px;cursor:pointer;}
button:focus-visible,input:focus-visible{outline:2px solid var(--lk-accent);outline-offset:1px;}
.lk-rail{display:flex;flex-direction:column;gap:2px;padding:8px;overflow:auto;border-right:1px solid var(--lk-line);}
.lk-rail-item{border-color:transparent;text-align:left;}
.lk-rail-item[aria-current]{border-color:var(--lk-accent);color:var(--lk-accent);}
.lk-main{display:flex;flex-wrap:wrap;align-content:flex-start;gap:8px;padding:8px;overflow:auto;}
.lk-card{border:1px solid var(--lk-line);border-radius:4px;padding:8px;min-width:9rem;max-width:22rem;}
.lk-card[aria-current]{border-color:var(--lk-accent);}
.lk-off{filter:saturate(50%);opacity:0.75;}
.lk-chip{display:inline-block;border:1px solid var(--lk-line);border-radius:4px;padding:0 6px;font-size:11px;}
.lk-name{margin:4px 0 2px;font-size:13px;}
.lk-line{margin:2px 0;font-size:12px;opacity:0.9;}
.lk-hint{flex-basis:100%;margin:2px 0;opacity:0.8;}
.lk-picture{display:block;image-rendering:pixelated;}
.lk-switch[aria-checked="true"]{border-color:var(--lk-accent);color:var(--lk-accent);}
.lk-strip,.lk-extras,.lk-set,.lk-marks{display:flex;flex-wrap:wrap;gap:4px;align-items:flex-end;margin-top:6px;}
.lk-slot,.lk-run-cell{position:relative;border:1px solid var(--lk-line);border-radius:4px;min-width:32px;min-height:26px;}
.lk-fixed{border-color:#ffd23f;}
.lk-count{display:block;text-align:center;font-size:11px;line-height:26px;}
.lk-figure{margin:0;text-align:center;font-size:11px;}
.lk-offer{display:flex;align-items:center;gap:6px;margin:2px 0;}
.lk-price{color:var(--lk-accent);}
.lk-run{flex-basis:100%;display:flex;flex-direction:column;gap:4px;}
.lk-run-row{display:flex;flex-wrap:wrap;align-items:flex-end;gap:3px;}
.lk-run-name{min-width:7rem;font-size:12px;}
.lk-here{outline:2px solid var(--lk-accent);}
.lk-marks{margin:0;gap:2px;}
.lk-mark{display:inline-flex;align-items:center;justify-content:center;min-width:10px;height:10px;border-radius:50%;font-size:9px;line-height:1;}
.lk-mark-z{color:var(--lk-ink);font-weight:700;}
.lk-seed{display:flex;gap:8px;align-items:center;flex-basis:100%;}
.lk-seed-field{font:inherit;color:inherit;background:transparent;border:1px solid var(--lk-line);border-radius:4px;padding:2px 6px;margin-left:6px;width:7rem;}
.lk-bad{color:#ff8a7a;}
`
