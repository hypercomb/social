// revolucionstyle.com/decor/journal-scene.drone.ts
//
// THE JOURNAL, AS A SCENE — the `journal` view.
//
// A journal tile opens as a three-dimensional scene of its decorations. Which
// decorations is not written here: the view declares the words it wants as
// TRAITS (decor.ts `JOURNAL_TRAITS`, documentation/traits.md), a tile may be
// given more with the `trait` word, and each word that names a decoration is
// drawn (decor.ts `decorWords`). A child tile of that name fills the trait, so
// the journal's children are the scene's parts; a tile that IS a decoration
// shows itself alone.
//
// THE PAGE IS BARE ON PURPOSE (jwize, 2026-12-05): the journal's header, and
// under it the scene. Nothing else — no hint line, no panel. What a press
// does is found by pressing.
//
// This file is only the frame around the stage: where it mounts, the header
// and the way out. The stage (decor-stage.ts) owns
// the renderer; each artifact owns itself.
//
// NEVER TRAPS: nothing to show, or no 3D to show it with, goes straight back
// to the hexagons.

import { Drone, EffectBus, I18N_IOC_KEY, TRAITS_IOC_KEY, type I18nProvider, type TraitProvider } from '@hypercomb/core'
import { titleForLabel } from '../../commands/decoration-kind-index.js'
import { childNamesAt } from '../../commands/trait-read.js'
import type { BackGesture } from '../../navigation/back-gesture.service.js'
import { cigarDecor } from './cigar-decor.js'
import { scrollDecor } from './scroll-decor.js'
import { aspectDecors } from './aspect-decor.js'
import { DECOR_REGISTRY_KEY, DecorRegistry, JOURNAL_VIEW, decorWords, writeAspect, type DecorChoice } from './decor.js'
import { DecorStage, type DecorSpot } from './decor-stage.js'
import { JOURNAL_QUEEN_KEY, JournalQueenBee, journalView } from './journal.queen.js'
import type { VisualBeeRegistry } from '../../commands/visual-bee-registry.js'

const HEXAGONS = 'hexagons'

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type LineageShape = { explorerSegments?: () => readonly string[] }
type NoteShape = { id: string; text: string }
type NotesShape = { getNotesAtSegments(segments: readonly string[]): Promise<NoteShape[]> }
type HistoryShape = {
  sign(lineage: { explorerSegments: () => readonly string[] }): Promise<string>
  currentLayerAt(locSig: string): Promise<Record<string, unknown> | null>
}
type CommitterShape = {
  update(segments: readonly string[], layer: { name?: string; [slot: string]: unknown }, nameSlots?: ReadonlySet<string>): Promise<string>
}
type StoreShape = { putResource(blob: Blob): Promise<string>; getResource(sig: string): Promise<Blob | null> }
type SlotRegistryShape = { register(slot: { slot: string; triggers: readonly string[] }): void }

/** The layer slot a written artifact's tile keeps its words in: the
 *  signature of the words, never the words. */
const PAGE_SLOT = 'page'

type ModeRegistryShape = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }

const get = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => T } }).ioc?.get?.(key)

export class JournalSceneDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'presentation'
  override description =
    'Journal scene — shows the decorations a journal tile asks for, in three dimensions; Escape returns to the hexagons.'

  readonly #registry = new DecorRegistry()
  #host: HTMLElement | null = null
  #stage: DecorStage | null = null
  /** What is on the stage now, so a reconcile that changes nothing leaves a
   *  live scene alone. */
  #shown = ''
  #bound = false
  #active = false
  /** A reconcile bails after any wait once a newer one has started. */
  #gen = 0
  #backOff: (() => void) | null = null
  #resizer: ResizeObserver | null = null
  /** Where each artifact was put, so a writing box can be laid over one. */
  readonly #spots = new Map<string, DecorSpot>()
  /** What is written on each artifact that carries words. */
  readonly #written = new Map<string, string>()
  #writing: HTMLTextAreaElement | null = null
  /** The decisions an aspect is offering, while they are up. */
  #deciding: HTMLElement | null = null
  #keeping: Promise<void> = Promise.resolve()
  /** The tile the scene was made for. Everything the scene reads and keeps
   *  goes by this, never by where the participant has walked to since. */
  #at: string[] = []
  /** The tile each written artifact keeps its words on. */
  readonly #homes = new Map<string, string[]>()
  /** The scene's first read of its words; nothing is written before it. */
  #reading: Promise<void> = Promise.resolve()

  constructor() {
    super()
    this.#registry.add(cigarDecor)
    this.#registry.add(scrollDecor)
    for (const aspect of aspectDecors) this.#registry.add(aspect)
    window.ioc.register(DECOR_REGISTRY_KEY, this.#registry)
    window.ioc.whenReady<SlotRegistryShape>(
      '@diamondcoreprocessor.com/LayerSlotRegistry',
      registry => registry.register(PAGE_SLOT_ENTRY),
    )
  }

  protected override heartbeat = async (): Promise<void> => {
    if (!this.#bound) {
      this.#vm()?.addEventListener('change', this.#change)
      window.addEventListener('keydown', this.#key, true)
      get<EventTarget>('@hypercomb.social/Lineage')?.addEventListener?.('change', this.#change)
      // A trait given or a child made while the scene is up changes the scene.
      this.onEffect('decorations:changed', this.#change)
      this.#registry.addEventListener('change', this.#change)
      this.#backOff = get<BackGesture>('@diamondcoreprocessor.com/BackGesture')
        ?.register({ owner: JOURNAL_VIEW, back: () => this.#leave() }) ?? null
      this.#bound = true
    }
    await this.#reconcile()
  }

  protected override dispose(): void {
    this.#vm()?.removeEventListener('change', this.#change)
    get<EventTarget>('@hypercomb.social/Lineage')?.removeEventListener?.('change', this.#change)
    window.removeEventListener('keydown', this.#key, true)
    this.#registry.removeEventListener('change', this.#change)
    this.#backOff?.()
    this.#backOff = null
    this.#teardown()
  }

  readonly #change = (): void => { void this.#reconcile() }

  readonly #key = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || this.#vm()?.mode !== JOURNAL_VIEW) return
    event.preventDefault()
    event.stopImmediatePropagation()
    // Escape while writing puts the pen down; the next one leaves.
    if (this.#deciding) this.#undecide()
    else if (this.#writing) this.#writing.blur()
    else this.#leave()
  }

  #vm(): ViewModeShape | undefined {
    return get<ViewModeShape>('@hypercomb.social/ViewMode')
  }

  #leave(): void {
    this.#vm()?.setMode(HEXAGONS)
  }

  /** The decorations the tile the participant stands on shows. */
  async #words(segments: readonly string[]): Promise<string[]> {
    const traits = get<TraitProvider>(TRAITS_IOC_KEY)
    const declared = traits?.declaredByView(JOURNAL_VIEW) ?? []
    const given = await traits?.traitsAt(segments).catch(() => []) ?? []
    const words = [...declared, ...given].map(trait => trait.word)
    return decorWords(words, segments.at(-1) ?? '', word => !!this.#registry.named(word))
  }

  async #reconcile(): Promise<void> {
    const gen = ++this.#gen
    if (this.#vm()?.mode !== JOURNAL_VIEW) { this.#teardown(); return }

    const segments = [...(get<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])]
    const words = await this.#words(segments)
    if (gen !== this.#gen || this.#vm()?.mode !== JOURNAL_VIEW) return
    // WHERE is part of what is shown: every ordinary tile asks for the same
    // decorations, so the words alone would keep one tile's page up over
    // another tile.
    const shown = `${segments.join('/')}\n${words.join(' ')}`
    if (this.#host && this.#shown === shown) return
    this.#teardown()

    if (!words.length) { this.#giveUp('Nothing here to show as a journal scene'); return }

    const host = this.#frame()
    let made: Awaited<ReturnType<typeof DecorStage.create>>
    try {
      made = await DecorStage.create(await import('@pixi/3d'), host, this.#registry.gather(words))
    } catch (error) {
      console.warn('[journal-scene] the scene could not be made:', error)
      made = { ok: false, reason: 'renderer' }
    }
    if (gen !== this.#gen || this.#vm()?.mode !== JOURNAL_VIEW) {
      if (made.ok) made.stage.dispose()
      host.remove()
      return
    }
    if (!made.ok || !made.stage.count) {
      if (made.ok) made.stage.dispose()
      host.remove()
      this.#giveUp(made.ok || made.reason === 'renderer'
        ? 'The journal scene could not be drawn here'
        : 'The journal scene needs WebGL, and this browser is not giving it up')
      return
    }

    this.#host = host
    this.#stage = made.stage
    this.#shown = shown
    this.#at = segments
    this.#chrome(host)
    this.#layout()
    made.stage.onAsk = (name, ask) => {
      if (ask === 'write') void this.#reading.then(() => { if (this.#stage === made.stage) this.#write(name) })
      // A pressed aspect goes to the page as if it had been carried there.
      else if (ask === 'use') void this.#setDown(name, this.#pageName(), this.#spots.get(name) ?? null)
    }
    made.stage.onDrop = (carried, onto, at) => { void this.#setDown(carried, onto, at) }
    this.#reading = this.#read(gen).catch(() => undefined)
    this.#resizer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.#layout()) : null
    this.#resizer?.observe(host)
    this.#setActive(true)
  }

  #giveUp(message: string): void {
    this.#vm()?.setMode(HEXAGONS)
    EffectBus.emit('activity:log', { message, icon: 'local_fire_department' })
  }

  /** The surface the stage draws into: the whole viewport between the rails,
   *  a dim room behind a transparent canvas. */
  #frame(): HTMLElement {
    const host = document.createElement('div')
    host.id = 'hc-journal-scene-host'
    host.setAttribute('data-consumes-wheel', '')
    host.style.cssText =
      'position:fixed;top:0;bottom:0;' +
      'left:var(--hc-inset-left,0px);right:var(--hc-inset-right,0px);' +
      'z-index:150;overflow:hidden;' +
      'background:radial-gradient(ellipse at 50% 55%,#2a1c12 0%,#120b07 60%,#070403 100%)'
    document.body.appendChild(host)
    return host
  }

  /** The page's own words: the journal's header above the scene, and a way
   *  out. The header is the tile's name; standing nowhere, it is the view's. */
  #chrome(host: HTMLElement): void {
    const style = document.createElement('style')
    style.textContent = SCENE_CHROME_CSS

    const name = this.#at.at(-1) ?? ''
    const fallback = get<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
    const header = document.createElement('h1')
    header.className = 'hc-journal-scene-header'
    // A tile with no title of its own is read from its name: cigar-journal
    // is "cigar journal".
    header.textContent = (name && (titleForLabel(name) || name.replace(/[-_]+/g, ' ')))
      || (fallback && fallback !== 'view.journal' ? fallback : 'Journal')

    const close = document.createElement('button')
    close.type = 'button'
    close.className = 'hc-journal-scene-close'
    close.textContent = '×'
    close.title = 'Leave the journal'
    close.setAttribute('aria-label', close.title)
    close.onclick = () => this.#leave()

    host.append(style, header, close)
  }

  /**
   * THE PAGE: the journal's words centred on the page, and the cigar, small,
   * to their left as the journal's symbol (jwize, 2026-12-05);
   * under the line, the scroll takes what is left. Every artifact shares the
   * one surface, so smoke is never cut off and crosses in front of the words.
   * A lone artifact (a tile that IS a decoration) is left to fill the room.
   */
  #layout(): void {
    const host = this.#host, stage = this.#stage
    const header = host?.querySelector<HTMLElement>('.hc-journal-scene-header')
    if (!host || !stage || !header) return
    const width = host.clientWidth, height = host.clientHeight
    if (!width || !height) return
    const names = stage.names
    this.#spots.clear()
    const put = (name: string, spot: DecorSpot): void => {
      this.#spots.set(name, spot)
      stage.spot(name, spot)
    }
    if (names.length < 2) {
      header.style.left = `${Math.max(8, (width - header.offsetWidth) / 2)}px`
      // Alone, it fills the room; its spot is still known, so a writing box
      // can be laid over it.
      const only = names[0], shape = only ? stage.shape(only) : null
      if (only && shape) put(only, { x: width / 2, y: height / 2, width: Math.min(width * 0.8, height * 0.8 * (shape.x / shape.y)) })
      this.#seatWriting()
      return
    }

    const under = header.offsetTop + header.offsetHeight
    if (names.includes('cigar')) {
      const cigar = Math.max(96, Math.min(230, width * 0.15))
      const gap = cigar * 0.16
      // The words sit in the middle of the page; the cigar stands to their
      // left and does not push them off centre. Only a page too narrow for
      // both moves the words over.
      const words = Math.max(8 + cigar + gap, (width - header.offsetWidth) / 2)
      const left = words - gap - cigar
      header.style.left = `${words}px`
      // Level with the words, not with the rule under them.
      put('cigar', { x: left + cigar / 2, y: header.offsetTop + header.offsetHeight * 0.4, width: cigar })
    } else header.style.left = `${Math.max(8, (width - header.offsetWidth) / 2)}px`

    // What is carried about stands on a SHELF down the right side, each with
    // its name beside it; whatever else came up shares the room that is left.
    const shelf = names.filter(name => name !== 'cigar' && stage.portable(name))
    const rest = names.filter(name => name !== 'cigar' && !stage.portable(name))
    const top = under + height * 0.035, bottom = height - height * 0.035
    const tall = Math.max(40, bottom - top)
    const seal = shelf.length ? Math.max(30, Math.min(58, (tall / shelf.length) * 0.8)) : 0
    // The shelf's width: the seal, and its name when there is room for names.
    const named = width > 620
    const shelfWide = shelf.length ? seal + (named ? seal * 2.6 : 0) + seal * 0.6 : 0
    const room = width - shelfWide
    const column = room / Math.max(1, rest.length)
    let edge = room
    rest.forEach((name, index) => {
      const shape = stage.shape(name)
      if (!shape) return
      const wide = Math.min(column * 0.92, tall * (shape.x / shape.y))
      put(name, { x: column * (index + 0.5), y: (top + bottom) / 2, width: wide })
      if (index === rest.length - 1) edge = column * (index + 0.5) + wide / 2
    })
    // The shelf keeps close to what it is carried to, not out at the wall.
    const shelfX = Math.min(width - shelfWide + seal * 0.8, edge + seal * 1.1)
    const step = Math.min(seal * 1.5, tall / Math.max(1, shelf.length))
    const first = (top + bottom) / 2 - (step * (shelf.length - 1)) / 2
    const labels = new Set<string>()
    shelf.forEach((name, index) => {
      const y = first + step * index
      put(name, { x: shelfX, y, width: seal })
      if (!named) return
      labels.add(name)
      let label = host.querySelector<HTMLElement>(`.hc-journal-scene-aspect[data-name="${name}"]`)
      if (!label) {
        label = document.createElement('div')
        label.className = 'hc-journal-scene-aspect'
        label.dataset['name'] = name
        const artifact = this.#registry.named(name)
        label.textContent = artifact?.label ?? name
        if (artifact?.hint) label.title = artifact.hint
        host.appendChild(label)
      }
      label.style.left = `${shelfX + seal * 0.75}px`
      label.style.top = `${y}px`
      label.style.fontSize = `${Math.max(11, seal * 0.3)}px`
    })
    for (const label of host.querySelectorAll<HTMLElement>('.hc-journal-scene-aspect')) {
      if (!labels.has(label.dataset['name'] ?? '')) label.remove()
    }
    this.#seatWriting()
  }

  // ── aspects ──────────────────────────────────────────────────────────
  //
  // An aspect is an artifact that tells a page something (decor.ts
  // `DecorAspect`). Set down on a page it offers its decisions; the one
  // chosen is written into the page's words as that part's line.

  /** The artifact that is written on: where a pressed aspect goes. */
  #pageName(): string | null {
    const stage = this.#stage
    return stage?.names.find(name => !!stage.page(name)) ?? null
  }

  async #setDown(carried: string, onto: string | null, at: { x: number; y: number } | null): Promise<void> {
    const stage = this.#stage
    const aspect = this.#registry.named(carried)?.aspect
    if (!stage || !aspect || !onto || !stage.page(onto)) return
    await this.#reading
    if (this.#stage !== stage) return
    // Put the pen down first, so the decision joins what was just written.
    this.#writing?.blur()
    let choices: readonly DecorChoice[] = []
    try { choices = await aspect.choices() } catch (error) { console.warn(`[journal-scene] ${carried} has nothing to offer:`, error) }
    // THE CHOICES ARE TILES TOO: every tile under the aspect's own tile is a
    // decision it offers, ahead of the ones it came with. Add one among the
    // hexagons and it is here the next time the seal is set down.
    const own = await childNamesAt(this.#tileOf(carried)).catch(() => [] as string[])
    const have = new Set(choices.map(choice => choice.label.trim().toLowerCase()))
    const mine = own
      .map(name => titleForLabel(name) || name.replace(/[-_]+/g, ' '))
      .filter(label => label.trim() && !have.has(label.trim().toLowerCase()))
      .map(label => ({ label }))
    choices = [...mine, ...choices]
    if (this.#stage !== stage) return
    if (!choices.length) {
      // Nothing to choose among: open the line and hand over the pen.
      const words = writeAspect(this.#written.get(onto) ?? '', aspect.part, '', !!aspect.names)
      this.#write(onto, words)
      return
    }
    this.#decide(carried, onto, choices, at)
  }

  /** Offer an aspect's decisions, near where it was set down. */
  #decide(carried: string, onto: string, choices: readonly DecorChoice[], at: { x: number; y: number } | null): void {
    const host = this.#host
    const artifact = this.#registry.named(carried)
    const aspect = artifact?.aspect
    if (!host || !aspect) return
    this.#undecide()
    const panel = document.createElement('div')
    panel.className = 'hc-journal-scene-choices'
    panel.setAttribute('role', 'listbox')
    panel.setAttribute('aria-label', artifact.label)
    const title = document.createElement('div')
    title.className = 'hc-journal-scene-choices-title'
    title.textContent = artifact.hint ?? artifact.label
    panel.appendChild(title)
    let group: string | undefined
    let row: HTMLElement | null = null
    for (const choice of choices) {
      if (!row || choice.group !== group) {
        group = choice.group
        if (group) {
          const heading = document.createElement('div')
          heading.className = 'hc-journal-scene-choices-group'
          heading.textContent = group
          panel.appendChild(heading)
        }
        row = document.createElement('div')
        row.className = 'hc-journal-scene-choices-row'
        panel.appendChild(row)
      }
      const button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('role', 'option')
      button.textContent = choice.label
      button.onclick = () => {
        const before = this.#written.get(onto) ?? ''
        const words = writeAspect(before, aspect.part, choice.label, !!aspect.names)
        button.classList.add('chosen')
        this.#stage?.write(onto, words, this.#invitation())
        void this.#keep(onto, words).catch(() => undefined)
        // A naming aspect is one decision; the others can take several.
        if (aspect.names) this.#undecide()
      }
      row.appendChild(button)
    }
    host.appendChild(panel)
    // Beside the page it writes on, not over it: the line can be watched as
    // it fills. With no room beside, it keeps to the surface's right edge.
    const wide = panel.offsetWidth, tall = panel.offsetHeight
    const spot = this.#spots.get(onto)
    const beside = spot ? spot.x + spot.width / 2 + 12 : host.clientWidth
    const x = Math.max(8, Math.min(host.clientWidth - wide - 8, beside))
    const y = Math.max(8, Math.min(host.clientHeight - tall - 8, (at?.y ?? host.clientHeight / 2) - tall / 2))
    panel.style.left = `${x}px`
    panel.style.top = `${y}px`
    this.#deciding = panel
    // A press anywhere else is "that will do".
    const away = (event: PointerEvent): void => {
      if (panel.contains(event.target as Node)) return
      if (this.#deciding === panel) this.#undecide()
      window.removeEventListener('pointerdown', away, true)
    }
    window.addEventListener('pointerdown', away, true)
  }

  #undecide(): void {
    this.#deciding?.remove()
    this.#deciding = null
  }

  // ── words ────────────────────────────────────────────────────────────
  //
  // What is written on an artifact belongs to its own tile: the child of the
  // journal named for it (or the tile itself, when the tile is it). The
  // tile's layer holds, in its `page` slot, the SIGNATURE of the words; the
  // words are a resource. Every save is a commit, so every version of the
  // page is in the tile's history.
  //
  // Not the tile's notes: a tile's notes belong to its WORD (every tile named
  // `scroll` would read the same page) and are a list that is added to, where
  // a page is one thing that is rewritten.

  /** The tile named for an artifact: the tile the scene stands on when that
   *  is the artifact itself, else its child of that name. */
  #tileOf(name: string): string[] {
    return this.#at.at(-1)?.trim().toLowerCase() === name ? [...this.#at] : [...this.#at, name]
  }

  /**
   * Where an artifact's words are kept. Its own tile when there is one. When
   * the journal has no child of that name (the view's own version is standing
   * in), the words go on the JOURNAL's tile: a layer at a place no tile's
   * children name is reached by nothing, so it would not travel when the
   * journal is shared. Nothing is made among the hexagons either way.
   */
  async #homeOf(name: string): Promise<string[]> {
    const own = this.#tileOf(name)
    if (own.length === this.#at.length || !this.#at.length) return own
    const children = await childNamesAt(this.#at).catch(() => [] as string[])
    return children.some(child => child.trim().toLowerCase() === name) ? own : [...this.#at]
  }

  /** The words a tile's page holds, and whether it has a page at all. */
  async #pageAt(segments: readonly string[]): Promise<{ has: boolean; text: string }> {
    const history = get<HistoryShape>('@diamondcoreprocessor.com/HistoryService')
    const store = get<StoreShape>('@hypercomb.social/Store')
    if (!history || !store) return { has: false, text: '' }
    const layer = await history.currentLayerAt(await history.sign({ explorerSegments: () => segments }))
    const held = layer?.[PAGE_SLOT]
    const sig = Array.isArray(held) ? held[0] : held
    if (typeof sig !== 'string' || !sig) return { has: false, text: '' }
    const words = await store.getResource(sig)
    // A page that was emptied still has its slot: it is empty, not missing.
    return { has: true, text: words ? (await words.text()).replace(/\s+$/, '') : '' }
  }

  /** Hand every written artifact the words its tile holds. */
  async #read(gen: number): Promise<void> {
    const stage = this.#stage
    if (!stage) return
    // A save still on its way (the scene before this one) lands first.
    await this.#keeping
    for (const name of stage.names) {
      if (!stage.page(name)) continue
      const home = await this.#homeOf(name)
      let page = await this.#pageAt(home).catch(() => ({ has: false, text: '' }))
      // Words kept on the journal before the artifact had a tile of its own.
      if (!page.has && home.length > this.#at.length) {
        page = await this.#pageAt(this.#at).catch(() => ({ has: false, text: '' }))
      }
      // A page written before it had its own slot was the tile's first note.
      if (!page.has) {
        const first = (await get<NotesShape>('@diamondcoreprocessor.com/NotesService')
          ?.getNotesAtSegments(this.#tileOf(name)).catch(() => []))?.[0]
        page = { has: false, text: first?.text ?? '' }
      }
      if (gen !== this.#gen || this.#stage !== stage) return
      this.#homes.set(name, home)
      this.#written.set(name, page.text)
      if (this.#writing?.dataset['name'] !== name) stage.write(name, page.text, this.#invitation())
    }
  }

  /** What an empty page says to whoever is looking at it. */
  #invitation(): string {
    const key = 'view.journal.scroll.invite'
    const said = get<I18nProvider>(I18N_IOC_KEY)?.t(key)
    return said && said !== key
      ? said
      : 'Press here and tell this cigar’s story. Begin with its name, then give each part its own line, like Flavour: cocoa and cedar.'
  }

  /** Let the participant write on an artifact: a clear box laid over its
   *  page, in its hand. The painted words step aside while the pen is down. */
  #write(name: string, opening?: string): void {
    const host = this.#host, stage = this.#stage
    if (!host || !stage || this.#writing || !stage.page(name)) return
    const box = document.createElement('textarea')
    box.className = 'hc-journal-scene-writing'
    box.dataset['name'] = name
    box.spellcheck = false
    box.value = opening ?? this.#written.get(name) ?? ''
    box.placeholder = this.#invitation()
    const called = get<I18nProvider>(I18N_IOC_KEY)?.t('view.journal')
    box.setAttribute('aria-label', called && called !== 'view.journal' ? called : 'Journal')
    box.addEventListener('blur', () => { void this.#put(name, box) })
    // Keys typed here are words, not the hive's shortcuts.
    box.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation() })
    this.#writing = box
    host.appendChild(box)
    stage.still(name, true)
    // No words and no invitation under the box: the box says both itself.
    stage.write(name, '', '')
    this.#seatWriting()
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }

  /** Keep the writing box over the page it writes on. */
  #seatWriting(): void {
    const box = this.#writing, stage = this.#stage
    const name = box?.dataset['name'] ?? ''
    const spot = this.#spots.get(name), shape = stage?.shape(name), page = stage?.page(name)
    if (!box || !spot || !shape || !page) return
    const tall = spot.width * (shape.y / shape.x)
    const left = spot.x - spot.width / 2, top = spot.y - tall / 2
    const line = ((page.bottom - page.top) * tall) / page.lines
    box.style.left = `${left + page.left * spot.width}px`
    box.style.top = `${top + page.top * tall}px`
    box.style.width = `${(page.right - page.left) * spot.width}px`
    box.style.height = `${(page.bottom - page.top) * tall}px`
    box.style.lineHeight = `${line}px`
    const size = line * (38 / 74)
    box.style.fontSize = `${size}px`
    box.style.letterSpacing = `${size * page.spacing}px`
  }

  /** The pen is down: paint the words on the artifact and keep them as its
   *  tile's note. */
  async #put(name: string, box: HTMLTextAreaElement): Promise<void> {
    if (this.#writing !== box) return
    this.#writing = null
    const text = box.value.replace(/\s+$/, '')
    box.remove()
    this.#stage?.still(name, false)
    this.#stage?.write(name, text, this.#invitation())
    await this.#keep(name, text)
  }

  /** Keep an artifact's words on its tile. One save at a time, in order.
   *  Where they go is settled HERE, while the scene that wrote them is still
   *  up, so a save that runs after the scene has gone still lands on the tile
   *  the words were written for. */
  #keep(name: string, text: string): Promise<void> {
    // What the page says now is known at once; what is kept follows.
    if (this.#written.get(name) === text) return Promise.resolve()
    this.#written.set(name, text)
    const home = this.#homes.get(name) ?? this.#tileOf(name)
    const next = this.#keeping.then(() => this.#keepNow(home, text))
    this.#keeping = next.catch(() => undefined)
    return next
  }

  async #keepNow(home: readonly string[], text: string): Promise<void> {
    const committer = get<CommitterShape>('@diamondcoreprocessor.com/LayerCommitter')
    const store = get<StoreShape>('@hypercomb.social/Store')
    const label = home.at(-1)
    if (!committer || !store || !label) return
    try {
      // An emptied page is kept as empty words, not as no slot: a slot with
      // nothing in it is dropped from the layer, and the page would read as
      // never written.
      const sig = await store.putResource(new Blob([text], { type: 'text/plain' }))
      // Only the page slot is named, so nothing else on the tile is touched;
      // the value is a signature, never a name to resolve.
      await committer.update([...home], { name: label, [PAGE_SLOT]: [sig] }, new Set())
    } catch (error) {
      console.warn('[journal-scene] the words could not be kept:', error)
      EffectBus.emit('activity:log', { message: 'The words on the scroll could not be kept', icon: 'error' })
    }
  }

  #teardown(): void {
    // The pen is put down first: whatever way the scene is left, what was
    // being written is kept.
    const box = this.#writing
    if (box) void this.#keep(box.dataset['name'] ?? '', box.value.replace(/\s+$/, '')).catch(() => undefined)
    this.#resizer?.disconnect()
    this.#resizer = null
    this.#writing = null
    this.#deciding = null
    this.#spots.clear()
    this.#written.clear()
    this.#homes.clear()
    this.#at = []
    this.#stage?.dispose()
    this.#stage = null
    this.#host?.remove()
    this.#host = null
    this.#shown = ''
    this.#setActive(false)
  }

  #setActive(active: boolean): void {
    if (this.#active === active) return
    this.#active = active
    const modes = get<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')
    if (active) modes?.enter('view:active', JOURNAL_VIEW)
    else modes?.exit('view:active', JOURNAL_VIEW)
  }
}

/** One object, so registering it again (a hot reload) is the same slot. */
const PAGE_SLOT_ENTRY = { slot: PAGE_SLOT, triggers: [] as string[] }

/** Brass on espresso, dim until looked for: the lounge's manners. */
// The header lies BEHIND the scene (the canvas is clear where nothing is
// drawn), so the smoke crosses in front of the words and the two read as one
// picture.
const SCENE_CHROME_CSS = `
#hc-journal-scene-host .hc-journal-scene-close{position:absolute;z-index:5;top:calc(.75rem + env(safe-area-inset-top,0px));right:calc(.75rem + env(safe-area-inset-right,0px));width:2.25rem;height:2.25rem;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(20,12,7,.82);border:1px solid rgba(212,175,55,.45);color:#e8d9ae;cursor:pointer;padding:0;font:1.3rem/1 serif;opacity:.55;transition:opacity .16s ease}
#hc-journal-scene-host .hc-journal-scene-close:hover,#hc-journal-scene-host .hc-journal-scene-close:focus-visible{opacity:1}
#hc-journal-scene-host canvas{z-index:1}
#hc-journal-scene-host .hc-journal-scene-header{position:absolute;z-index:0;top:calc(11% + env(safe-area-inset-top,0px));left:0;margin:0;max-width:92vw;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#e8d9ae;font:400 clamp(1.6rem,4.2vw,3.2rem)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.22em;text-transform:uppercase;padding:0 .22em .5em;border-bottom:1px solid rgba(212,175,55,.45);box-sizing:border-box;pointer-events:none;text-shadow:0 2px 18px rgba(0,0,0,.6)}
#hc-journal-scene-host .hc-journal-scene-writing{position:absolute;z-index:3;margin:0;padding:0;border:0;outline:0;resize:none;overflow:hidden;background:transparent;color:#3b2410;caret-color:#7a1616;font-style:italic;font-family:"Segoe Script","Bradley Hand","Snell Roundhand","Apple Chancery","Brush Script MT",cursive;box-sizing:border-box}
#hc-journal-scene-host .hc-journal-scene-writing::placeholder{color:rgba(92,58,24,.5)}
#hc-journal-scene-host .hc-journal-scene-aspect{position:absolute;z-index:0;transform:translateY(-50%);color:#d9c79a;font-family:Georgia,"Times New Roman",serif;letter-spacing:.14em;text-transform:uppercase;white-space:nowrap;pointer-events:none;opacity:.8}
#hc-journal-scene-host .hc-journal-scene-choices{position:absolute;z-index:4;box-sizing:border-box;width:min(22rem,86vw);max-height:70%;overflow:auto;padding:.9rem 1rem 1rem;border-radius:var(--hc-radius-floating,4px);background:rgba(24,15,9,.96);border:1px solid rgba(212,175,55,.5);box-shadow:0 18px 50px rgba(0,0,0,.6);color:#e8d9ae;font-family:Georgia,"Times New Roman",serif}
#hc-journal-scene-host .hc-journal-scene-choices-title{font-size:1rem;font-style:italic;margin-bottom:.6rem;color:#f0e2b8}
#hc-journal-scene-host .hc-journal-scene-choices-group{margin:.7rem 0 .35rem;font-size:.72rem;letter-spacing:.16em;text-transform:uppercase;color:#b89a55}
#hc-journal-scene-host .hc-journal-scene-choices-row{display:flex;flex-wrap:wrap;gap:.4rem}
#hc-journal-scene-host .hc-journal-scene-choices button{font:inherit;font-size:.92rem;padding:.32rem .7rem;border-radius:999px;border:1px solid rgba(212,175,55,.4);background:rgba(212,175,55,.06);color:#e8d9ae;cursor:pointer;transition:background .14s ease,border-color .14s ease}
#hc-journal-scene-host .hc-journal-scene-choices button:hover,#hc-journal-scene-host .hc-journal-scene-choices button:focus-visible{background:rgba(212,175,55,.2);border-color:rgba(212,175,55,.85);outline:0}
#hc-journal-scene-host .hc-journal-scene-choices button.chosen{background:rgba(212,175,55,.85);border-color:#d4af37;color:#1c120a}
`

// The scene's bee wires everything that belongs to it: itself, its word, and
// the view the hive lists.
const _journalScene = new JournalSceneDrone()
window.ioc.register('@revolucionstyle.com/JournalSceneDrone', _journalScene)
window.ioc.register(JOURNAL_QUEEN_KEY, new JournalQueenBee())
window.ioc.whenReady<VisualBeeRegistry>(
  '@diamondcoreprocessor.com/VisualBeeRegistry',
  registry => registry.register(journalView),
)
