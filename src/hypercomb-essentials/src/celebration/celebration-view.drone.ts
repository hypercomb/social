// celebration/celebration-view.drone.ts
//
// THE CELEBRATION VIEW: a tile opened as a place people are invited to post
// to (documentation/celebration-of-life.md).
//
// IT IS THE CIGAR JOURNAL'S APP, WITH OTHER TYPES OF PAGE (jwize 2026-12-24).
// What is read and written here is the journal's own strip of pages
// (revolucionstyle.com/decor/scene/pages/journal-pages.ts): its Chat and its
// App, its scroll and its hand, its entries swiped through, sending a page to
// a site, and the list of what waits for the owner. Nothing of that is
// written a second time. This drone hands the strip a room
// (celebration-room.ts) whose things are the celebration's templates, says a
// few of its words its own way (`#voice`), and lays around it the little
// that is the celebration's alone (celebration-sheets.ts): whose life it is,
// and the family that keeps it.
//
// WHO IS LOOKING decides what a press does, never which page is drawn:
//
//   a keeper, in their own hive     writes pages, each kept as a tile; shares
//                                   them; publishes or declines what visitors
//                                   sent to THEIR page; follows the others
//                                   who keep a copy, and backs up what those
//                                   approved
//   a visitor, on a published page  reads what that page's keeper shares, and
//                                   by their invite link may write a page
//                                   that goes to that keeper
//
// It opens over the place stood in and never moves anyone, so leaving has one
// destination: the surface that was up when it opened.
//
// The drone sleeps until its view is asked for (`renders`).

import { Drone, EffectBus, get } from '@hypercomb/core'
import type { LayerSlotRegistry } from '../history/layer-slot-registry.js'
import { defaultViewWithinAt, writeDefaultView } from '../commands/view-default.js'
import type { BackGesture } from '../navigation/back-gesture.service.js'
import { LIGHTS_CHANGED, LIGHTS_PUBLISHED } from '../pools/lights-contract.js'
import { HEXAGONS, VIEW_SPAWN_EFFECT, sameSegments, spawnForView, viewExitTarget, type ViewSpawn } from '../presentation/tiles/view-spawn.js'
import { JournalPages } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import type { PagesRoom } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import { pagesReader } from '../revolucionstyle.com/decor/scene/pages/pages-hear.js'
import { pagesVoice, pagesWord, type PagesVoice } from '../revolucionstyle.com/decor/scene/pages/pages-words.js'
import { BACKUP_PICTURE_BYTES, backUpPages, hostsBehind, pagesToBackUp } from './celebration-backup.js'
import {
  CELEBRATION_LIMITS, CELEBRATION_SLOT, CELEBRATION_VIEW,
  newCelebrationId, parseCelebrationLook, parseCelebrationTemplate, promptFor,
  type CelebrationDocument, type CelebrationLook, type CelebrationTemplate,
} from './celebration-document.js'
import { SIGNING_FIELD, entryThingName, entryType, type EntryThing, type EntryType } from './celebration-entry.js'
import { builtInLookKey, builtInLooks, builtInTemplates, builtInWordKey, celebrationKind } from './celebration-kinds.js'
import { celebrationList } from './celebration-list.js'
import { askToJoin, isNetwork, networkAddress, readJoin, readNetwork, type NetworkRow } from './celebration-network.js'
import { networkRoom, networkWaiting, ownCelebration } from './celebration-network-room.js'
import {
  celebrationCanPublish, celebrationDoor, celebrationKeepers, celebrationOwnHost, celebrationReadHosts, celebrationReadsOnly,
  celebrationsToFollow, readSharedCelebrations, readSharedPages, sharedAtom,
  type SharedCelebration, type SharedPage,
} from './celebration-pool.js'
import { PICTURE_THING, celebrationRoom, celebrationWaiting, type CelebrationRoom } from './celebration-room.js'
import { celebrationFrame, type BeginValues, type CelebrationFrame, type FoundCelebration, type Said } from './celebration-sheets.js'
import {
  celebrationPageTiles, keepPicture, liveCelebrationHive, heldBlob, pageLit, readCelebrationTile,
  removePageTile, saveCelebration, sharePages, unsharePage, signatureOf, type CelebrationAtom, type PageTile,
} from './celebration-store.js'
import { followByText, readFollowing, unfollowHost } from '../pools/following.js'
import { layPagesSheets, lookStyle } from './celebration-style.js'
import { CELEBRATION_VIEW_OWNER, celebrationFresh } from './celebration-view-state.js'
import { celebrationSender, celebrationWaitingPlace, readCelebrationWaiting } from './celebration-waiting.js'
import { celebrationCover, celebrationStory, type Welcome, type WelcomePerson } from './celebration-welcome.js'
import { CELEBRATION_WORDS, finishWord, networkWord, say, sayCount, sayOr } from './celebration-words.js'

const HOST_ID = 'hc-celebration-view-host'
/** The tile editor's edges: under whatever band is reserved off the top, beside the rail, above the controls. Opaque. */
const HOST_STYLE =
  'position:fixed;' +
  'top:max(var(--hc-inset-top,0px),var(--hc-safe-top,0px));' +
  'left:var(--hc-controls-left,var(--hc-inset-left,0px));' +
  'right:max(var(--hc-inset-right,0px),var(--hc-controls-right,0px));' +
  'bottom:calc(max(var(--hc-controls-bottom,0px),var(--hc-safe-bottom,0px)) + var(--hc-mobile-row-lift,0px));' +
  'z-index:60001;overflow:hidden;'
const OPEN_FOR_TILE = 'view:open-for-tile'

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }
type ModeRegistryShape = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }

type Held<T> = { readonly sig: string; readonly bytes: Uint8Array } & T
type Target = { segments: string[]; stoodAt: string[]; walked: boolean; /** A page's own tile: the page shown first. */ reveal?: string[] }

type Mount = {
  /** A network of celebrations (celebration-network.ts): a list, where nothing is written. */
  network: boolean
  host: HTMLDivElement
  frame: CelebrationFrame
  /** The journal's strip, laid on this celebration's room. Null while the tile holds no celebration. */
  pages: JournalPages | null
  room: CelebrationRoom | null
  /** What somebody who arrives is met with, while it is up (celebration-welcome.ts). */
  welcome: Welcome | null
  /** Everyone on a network, once its list is read. */
  people: readonly NetworkRow[] | null
  /** Told when that first is. */
  listed: ((rows: readonly NetworkRow[]) => void)[]
  /** Gives the strip's words back to the journal. */
  unvoice: (() => void) | null
  segments: string[]
  /** Null: the tile holds no celebration yet, and the frame is the sheet one is begun on. */
  doc: CelebrationDocument | null
  templates: Held<{ template: CelebrationTemplate }>[]
  looks: Held<{ look: CelebrationLook }>[]
  /** The templates as types of page, each part with what it is called. */
  types: EntryType[]
  /** What the chat asks for each thing, by the thing's name; who it is from, by the type's meaning. */
  asks: Map<string, string>
  /** A visitor's shell: nothing is kept in a hive, and a page written goes to the door's keeper. */
  reads: boolean
  /** Whether a page may be written here now. */
  writes: boolean
  held: readonly PageTile[]
  shared: readonly SharedPage[]
  /** The hosts, among those followed, that offer a celebration of this id. */
  keepers: readonly string[]
  /** What the people followed share, on the sheet a celebration is begun on. */
  found: readonly SharedCelebration[]
  /** Addresses made for pictures, given back when the frame comes down. */
  urls: string[]
  /** One reading at a time; a newer one outruns an older one. */
  turn: number
}

const live = <T>(key: string): T | undefined => {
  try { return get<T>(key) } catch { return undefined }
}

const names = (segments: unknown): string[] =>
  Array.isArray(segments) ? segments.map(part => String(part ?? '').trim()).filter(Boolean) : []

const good = (words: string): Said => ({ ok: true, words })
const bad = (words: string): Said => ({ ok: false, words })
/** A field's name as a word, where nothing better is known. */
const plainWord = (field: string): string => field.charAt(0).toUpperCase() + field.slice(1).replace(/[-_]+/g, ' ')

export class CelebrationViewDrone extends Drone {
  /** THE VIEW THIS BEE RENDERS, and nowhere else does it act: it may sleep until the view mode enters it. */
  readonly renders: readonly string[] = [CELEBRATION_VIEW]

  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'presentation'
  override description =
    'The celebration view. When the view mode is "celebration", opens the tile as a place people are invited to post to, on the journal\'s own strip of pages: the pages the family hosts share, the pages waiting for this keeper, and the Chat and the App a new page is written with.'

  protected override deps = {
    lineage: '@hypercomb.social/Lineage',
    viewMode: '@hypercomb.social/ViewMode',
  }
  protected override listens: string[] = [OPEN_FOR_TILE, VIEW_SPAWN_EFFECT, LIGHTS_CHANGED, LIGHTS_PUBLISHED, 'locale:changed']
  protected override emits: string[] = ['view:active', 'keymap:hold', 'keymap:release', 'activity:log', LIGHTS_CHANGED]

  #bound = false
  #mount: Mount | null = null
  #target: Target | null = null
  #viewActive = false
  #gen = 0
  /** The surface and place this was opened from: where leaving lands. */
  #spawn: ViewSpawn | null = null
  #session = false
  /** The places whose welcome was seen: it is shown once, and again only when asked for. */
  readonly #met = new Set<string>()
  /** Leaving sets the view mode a second time, from inside the mode-change handler. */
  #restoring = false

  protected override heartbeat = async (): Promise<void> => {
    if (!this.#bound) this.#bind()
    // Never awaited: pages still being read from a host must not hold up the pulse.
    void this.#reconcile()
  }

  protected override dispose(): void {
    this.#teardown()
  }

  // ── binding ────────────────────────────────────────────────────────────

  #bind(): void {
    this.#bound = true
    const vm = this.#vm()
    if (vm?.addEventListener) {
      this.listen(vm, 'change', this.#onModeChange)
      if (vm.mode === CELEBRATION_VIEW) this.#session = true
    }
    const lineage = this.resolve<LineageShape>('lineage')
    if (lineage?.addEventListener) this.listen(lineage, 'change', this.#onLineageChange)
    this.listen(window, 'keydown', this.#onKeyDown as EventListener, true)

    // Where the word that opened this was said FROM. The subscription's own
    // replay is honoured only while its stamp is fresh: that is the press
    // that just woke this bee, never a record from an earlier session.
    let replay = true
    this.onEffect<{ at?: unknown }>(VIEW_SPAWN_EFFECT, payload => {
      if (replay && !celebrationFresh(payload?.at, Date.now())) return
      const spawn = spawnForView(payload, CELEBRATION_VIEW)
      if (spawn) this.#spawn = spawn
    })
    replay = false

    this.onEffect<{ view?: string; segments?: unknown; at?: unknown }>(OPEN_FOR_TILE, payload => {
      if (payload?.view !== CELEBRATION_VIEW) return
      if (payload.at !== undefined && !celebrationFresh(payload.at, Date.now())) return
      this.#target = { segments: names(payload.segments), stoodAt: this.#here(), walked: false }
      this.#vm()?.setMode(CELEBRATION_VIEW)
      void this.#reconcile()
    })

    // A tile was lit or unlit, or a Publish went, here or on the grid: what each page says of itself follows.
    const again = (): void => { this.#mount?.room?.changed() }
    this.onEffect(LIGHTS_CHANGED, again)
    this.onEffect(LIGHTS_PUBLISHED, again)
    this.onEffect('locale:changed', () => { void this.#rebuild() })

    const dropBack = live<BackGesture>('@diamondcoreprocessor.com/BackGesture')
      ?.register({ owner: CELEBRATION_VIEW_OWNER, back: () => this.#back() })
    if (dropBack) this.own(dropBack)
  }

  #vm(): ViewModeShape | undefined {
    return this.resolve<ViewModeShape>('viewMode')
  }

  #here(): string[] {
    return names([...(this.resolve<LineageShape>('lineage')?.explorerSegments?.() ?? [])])
  }

  // ── reactivity ─────────────────────────────────────────────────────────

  readonly #onModeChange = (): void => {
    if (!this.#restoring) {
      const mode = this.#vm()?.mode
      if (mode === CELEBRATION_VIEW) this.#session = true
      else if (this.#session) {
        const spawn = this.#spawn
        this.#session = false
        this.#spawn = null
        if (spawn && mode === HEXAGONS) this.#returnToSpawn(spawn)
      }
    }
    void this.#reconcile()
  }

  /** It opened in place, so the place is where it was: only the surface comes back, and only when nobody walked since. */
  #returnToSpawn(spawn: ViewSpawn): void {
    const target = viewExitTarget(spawn, spawn.segments, this.#here(), HEXAGONS)
    if (!target || target.mode === CELEBRATION_VIEW) return
    this.#restoring = true
    try { this.#vm()?.setMode(target.mode) } finally { this.#restoring = false }
  }

  readonly #onLineageChange = (): void => {
    if (this.#vm()?.mode !== CELEBRATION_VIEW) return
    const here = this.#here()
    if (this.#target && sameSegments(this.#target.stoodAt, here)) return
    this.#target = { segments: here, stoodAt: here, walked: true }
    void this.#reconcile()
  }

  /** Escape from outside the page. Inside it the page answers first; a field elsewhere keeps its own Escape. */
  readonly #onKeyDown = (event: KeyboardEvent): void => {
    const mount = this.#mount
    if (event.key !== 'Escape' || !mount || this.#vm()?.mode !== CELEBRATION_VIEW) return
    const from = event.composedPath?.()[0] ?? event.target
    if (from instanceof Element && mount.host.contains(from)) return
    if (from instanceof Element && from.closest('input, textarea, select, [contenteditable]')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    this.#back()
  }

  // ── reconcile / mount ──────────────────────────────────────────────────

  async #reconcile(): Promise<void> {
    const gen = ++this.#gen
    if (this.#vm()?.mode !== CELEBRATION_VIEW) {
      this.#target = null
      this.#teardown()
      return
    }
    const here = this.#here()
    const target = this.#target ??= { segments: here, stoodAt: here, walked: false }
    if (this.#mount && sameSegments(this.#mount.segments, target.segments)) return
    this.#teardown(true)

    if (!target.segments.length && !celebrationDoor()) {
      this.#log(say('celebration.word.root'))
      this.#leave()
      return
    }
    let tile = await readCelebrationTile(target.segments)
    // A visitor's page may be asked for a moment before its bytes are here: it is asked again, and only then said to be unread.
    for (let wait = 250; celebrationReadsOnly() && tile.state === 'unread' && wait <= 4000 && gen === this.#gen; wait *= 2) {
      await new Promise(done => setTimeout(done, wait))
      if (gen === this.#gen) tile = await readCelebrationTile(target.segments)
    }
    if (gen !== this.#gen) return
    // A page's own tile opens the celebration it belongs to, on that page.
    if (tile.state === 'page' && target.segments.length > 1) {
      target.reveal = [...target.segments]
      target.segments = target.segments.slice(0, -1)
      tile = await readCelebrationTile(target.segments)
      if (gen !== this.#gen) return
    }
    const reads = celebrationReadsOnly()
    if (tile.state === 'page' || (tile.state === 'none' && (reads || target.walked))) {
      // Nothing to show, and (for a visitor, or a walk) nothing to begin.
      this.#leave()
      return
    }
    const doc = tile.state === 'celebration' ? tile.celebration : null
    const [templates, looks] = doc ? await Promise.all([this.#templatesOf(doc), this.#looksOf(doc)]) : [[], []]
    if (gen !== this.#gen || this.#vm()?.mode !== CELEBRATION_VIEW) return
    await this.#build(target, doc, tile.state === 'unread', templates, looks, reads)
  }

  /** The templates a celebration names: a built-in by its signature, else the bytes this hive holds, checked. */
  async #templatesOf(doc: CelebrationDocument): Promise<Mount['templates']> {
    const built = await builtInTemplates()
    const out: Mount['templates'] = []
    for (const sig of doc.templates) {
      const own = built.find(one => one.sig === sig)
      if (own) { out.push({ sig, bytes: own.bytes, template: own.template }); continue }
      const blob = await heldBlob(sig)
      const read = blob && blob.size <= CELEBRATION_LIMITS.documentBytes ? await parseCelebrationTemplate(new Uint8Array(await blob.arrayBuffer()), sig) : null
      if (read?.ok) out.push({ sig, bytes: read.bytes, template: read.template })
    }
    return out
  }

  /** The looks to choose from: the ones that ship, and the celebration's own when somebody else made it. The first is the one worn. */
  async #looksOf(doc: CelebrationDocument): Promise<Mount['looks']> {
    const built = (await builtInLooks()).map(one => ({ sig: one.sig, bytes: one.bytes, look: one.look }))
    if (!doc.look) return built
    const worn = built.find(one => one.sig === doc.look)
    if (worn) return [worn, ...built.filter(one => one !== worn)]
    const blob = await heldBlob(doc.look)
    const read = blob && blob.size <= CELEBRATION_LIMITS.documentBytes ? await parseCelebrationLook(new Uint8Array(await blob.arrayBuffer()), doc.look) : null
    return read?.ok ? [{ sig: read.sig, bytes: read.bytes, look: read.look }, ...built] : built
  }

  /**
   * The templates as types of page. A part is called by its word in the
   * reader's language, and still read by its English word and its field's
   * own name, so a page begun in one language reads in another.
   */
  async #types(doc: CelebrationDocument, templates: Mount['templates']): Promise<{ types: EntryType[]; asks: Map<string, string> }> {
    const types: EntryType[] = []
    const asks = new Map<string, string>()
    for (const { sig, template } of templates) {
      const ways: Record<string, string[]> = {}
      for (const field of template.order) {
        const prompt = promptFor(sayOr(await builtInWordKey(sig, `prompt.${field}`), template.prompts[field] ?? field, { name: doc.title }), doc.title)
        asks.set(field === SIGNING_FIELD ? template.meaning : entryThingName(template.meaning, field), prompt)
        if (field === SIGNING_FIELD) continue
        const key = await builtInWordKey(sig, `part.${field}`)
        const english = key ? (CELEBRATION_WORDS as Record<string, string>)[key] : undefined
        ways[field] = [...new Set([sayOr(key, english ?? plainWord(field)), ...(english ? [english] : []), plainWord(field)])]
      }
      types.push({ template, ways })
    }
    return { types, asks }
  }

  /** What a thing is called under its icon, and at the head of its line. */
  #called(mount: Mount, thing: EntryThing | typeof PICTURE_THING): string {
    if (thing === PICTURE_THING) return say('celebration.part.photograph')
    if (thing.field === SIGNING_FIELD) return say('celebration.part.signature')
    return mount.types.find(type => type.template.meaning === thing.meaning)?.ways[thing.field]?.[0] ?? plainWord(thing.field)
  }

  /**
   * The few words the journal's pages say that are about a cigar or a
   * journal, said for a celebration. Every other word is the pages' own.
   */
  #voice(mount: Mount): PagesVoice {
    const QUESTION = 'journal.pages.question.'
    return (key, params) => {
      const doc = mount.doc
      if (!doc) return undefined
      if (mount.network) return networkWord(key, params)
      if (key === 'journal.pages.invite') return say('celebration.pages.invite', { name: doc.title })
      if (key === 'journal.pages.start') return say('celebration.pages.start', { name: doc.title })
      if (key === 'journal.pages.start.new') return say('celebration.pages.start.new')
      if (key === 'journal.pages.waiting.title') return say('celebration.invite.poolTitle', { name: mount.doc?.title ?? '' })
      if (key === 'journal.pages.all.none') return say(mount.writes ? 'celebration.pages.none' : 'celebration.pages.none.closed')
      // Who it is from is asked for as a person would ask.
      if (key === 'journal.pages.next.part' && params?.['part'] === say('celebration.part.signature')) return say('celebration.sign')
      const finish = finishWord(key, mount.reads)
      if (finish !== undefined) return finish
      if (!mount.reads && key === 'journal.pages.send.going') return pagesWord('waiting.publishing')
      if (key === 'journal.pages.waiting.title') return doc.title
      if (key === 'journal.pages.waiting.unpublished') return say('celebration.invite.unpublished')
      if (!key.startsWith(QUESTION)) return undefined
      const name = key.slice(QUESTION.length)
      if (name !== SIGNING_FIELD) return mount.asks.get(name)
      // Who it is from is asked as the page's own type asks it.
      const type = entryType(mount.room?.words() ?? '', mount.types) ?? mount.types.find(one => one.template.order.includes(SIGNING_FIELD))
      return type ? mount.asks.get(type.template.meaning) : undefined
    }
  }

  async #build(target: Target, doc: CelebrationDocument | null, unread: boolean, templates: Mount['templates'], looks: Mount['looks'], reads: boolean): Promise<void> {
    const gen = this.#gen
    const segments = [...target.segments]
    const lookNames = await Promise.all(looks.map(async one => ({ sig: one.sig, name: sayOr(await builtInLookKey(one.sig), one.look.name) })))
    const { types, asks } = doc ? await this.#types(doc, templates) : { types: [], asks: new Map<string, string>() }
    const network = isNetwork(templates.map(one => one.template))
    const sender = doc && reads ? celebrationSender(doc.id) : undefined
    // A keeper may always write; whether a visitor may is the door's to say.
    const writes = network || !reads || !!(await sender?.takes())
    if (gen !== this.#gen) return

    const host = document.createElement('div')
    host.id = HOST_ID
    host.setAttribute('style', HOST_STYLE + lookStyle(looks[0]?.look ?? null))
    // The view owns its surface: without this the hex wheel-zoom handler takes the wheel and no sheet scrolls.
    host.setAttribute('data-consumes-wheel', '')

    let mount: Mount
    const door = reads ? celebrationDoor() : ''
    const frame = celebrationFrame({
      title: doc?.title ?? '', words: doc?.words ?? '', picture: doc?.picture ?? '',
      keeper: !reads, network,
      ...(doc || unread ? {} : { begin: true }),
      ...(unread ? { unread: say('celebration.unread') } : {}),
      looks: lookNames, lookSig: looks[0]?.sig ?? '',
      ...(door ? { door } : {}),
      ...(reads ? { link: `${location.origin}${location.pathname}` } : {}),
      waitingWord: pagesWord('waiting'),
      pictureSrc: sig => this.#pictureSrc(mount, sig, []),
      onClose: () => this.#backOut(),
      ...(doc && types.length ? { onWelcome: () => this.#welcome(mount) } : {}),
      onEscape: () => this.#back(),
      onBegin: values => this.#begin(mount, values),
      onLook: sig => this.#wear(mount, sig),
      onFamilyOpen: () => { void this.#refreshFamily(mount) },
      onFollowHost: typed => this.#followHost(mount, typed),
      onFollow: one => this.#keepCopy(mount, one),
      onJoin: typed => this.#join(mount, typed),
      onShare: () => this.#shareCelebration(mount),
      onSharePages: () => this.#sharePages(mount),
      onBackUp: () => this.#backUpAll(mount),
    })
    mount = { network, host, frame, pages: null, room: null, welcome: null, people: null, listed: [], unvoice: null, segments, doc, templates, looks, types, asks, reads, writes, held: [], shared: [], keepers: [], found: [], urls: [], turn: 0 }
    host.append(frame.element)
    document.body.appendChild(host)
    this.#mount = mount
    if (!this.#viewActive) {
      this.#setViewActive(true)
      // The view's keys are its own while it is up: Escape and what is typed reach it unclaimed.
      EffectBus.emitTransient('keymap:hold', { reason: CELEBRATION_VIEW_OWNER })
    }
    if (!doc) { if (!unread) await this.#find(mount); return }
    if (!types.length) return

    layPagesSheets(frame.pages)
    if (network) {
      mount.unvoice = pagesVoice(this.#voice(mount))
      mount.pages = new JournalPages(this.#networkRoom(mount, doc, sender))
      this.#meet(mount, target)
      return
    }
    const place = reads ? null : celebrationWaitingPlace(segments, doc, templates)
    // Its words are said its own way from the first of them.
    mount.unvoice = pagesVoice(this.#voice(mount))
    const room = mount.room = celebrationRoom({
      host: frame.pages, route: segments, celebration: doc, types, reads, writes,
      called: thing => this.#called(mount, thing),
      shared: async () => mount.shared = await readSharedPages(doc, templates.map(one => one.template), await celebrationReadHosts()),
      ownHost: () => celebrationOwnHost(),
      fetched: (sig, hosts) => this.#fetched(mount, sig, hosts),
      edit: (opening, caret) => mount.pages?.edit(opening, { caret }),
      pick: () => this.#pick(mount),
      ...(place ? {
        waiting: celebrationWaiting({
          place, types, title: say('celebration.invite.poolTitle', { name: doc.title }), locale: document.documentElement.lang || 'en',
          share: this.#share(mount), cannot: () => celebrationCanPublish() ? '' : say('celebration.share.noHost'),
        }),
      } : {}),
      ...(reads ? {} : { following: { read: readFollowing, follow: followByText, unfollow: unfollowHost } }),
      ...(sender ? { sender } : {}),
      ...(writes ? { reader: pagesReader({ about: 'life', link: sender ? () => sender.asks() : undefined }) } : {}),
      share: this.#share(mount), cannot: () => celebrationCanPublish() ? '' : say('celebration.share.noHost'),
      list: about => celebrationList({
        about, pictureSrc: (sig, hosts) => this.#pictureSrc(mount, sig, hosts), locale: document.documentElement.lang || 'en',
        words: { none: pagesWord('all.none'), busy: pagesWord('waiting.busy'), unreached: pagesWord('unreached'), shared: pagesWord('posted'), untitled: pagesWord('untitled') },
      }),
      locale: document.documentElement.lang || 'en',
      ...(target.reveal ? { reveal: target.reveal } : {}),
    })
    mount.pages = new JournalPages(room)
    this.#meet(mount, target)
  }

  // ── the welcome ────────────────────────────────────────────────────────

  /** A visitor who arrives is welcomed, once; one who came for a page is shown that page, and a keeper is at work. */
  #meet(mount: Mount, target: Target): void {
    if (mount.reads && !target.reveal && !this.#met.has(mount.segments.join('/'))) this.#welcome(mount)
  }

  #welcome(mount: Mount): void {
    const { doc, pages } = mount
    if (!doc || !pages || mount.welcome) return
    const into = (then?: () => void) => (): void => { this.#met.add(mount.segments.join('/')); this.#unwelcome(mount); then?.() }
    const look = mount.looks[0]?.look ?? null
    const all = { label: say('celebration.network.start.all'), go: into(() => pages.all()) }
    if (mount.network) {
      const people = new Promise<readonly NetworkRow[]>(done => { if (mount.people) done(mount.people); else mount.listed.push(done) })
      mount.welcome = celebrationStory({
        look, all, own: ownCelebration(mount.reads),
        ways: [{ label: say('celebration.story.find'), go: into() }],
        people: people.then(rows => rows.map((row): WelcomePerson => ({ title: row.title, says: row.says, go: () => this.#visit(mount, row) }))),
      })
    } else {
      const read = { label: say('celebration.cover.read'), go: into(() => pages.all()) }
      mount.welcome = celebrationCover({
        look, title: doc.title, words: doc.words, writes: mount.writes,
        picture: doc.picture ? this.#pictureSrc(mount, doc.picture, []) : Promise.resolve(''),
        voices: celebrationReadHosts().then(hosts => readSharedPages(doc, mount.templates.map(one => one.template), hosts)).then(shared => shared.map(({ page }) => ({
          words: Object.entries(page.values).filter(([field]) => field !== SIGNING_FIELD).map(([, value]) => String(value)).join('\n'),
          by: String(page.values[SIGNING_FIELD] ?? ''),
        }))),
        ways: mount.writes ? [{ label: say('celebration.cover.add'), go: into(() => pages.begin()) }] : [read],
        ...(mount.writes ? { read } : {}),
      })
    }
    mount.frame.cover(mount.welcome.element)
  }

  #unwelcome(mount: Mount): boolean {
    if (!mount.welcome) return false
    mount.welcome.dispose()
    mount.welcome = null
    mount.frame.cover(null)
    return true
  }

  /** Go to a celebration on a network. A visitor's is the same visit; a hive stays open behind it. */
  #visit(mount: Mount, row: NetworkRow): void {
    if (mount.reads) location.assign(networkAddress(row))
    else window.open(networkAddress(row), '_blank', 'noopener,noreferrer')
  }

  // ── a network ──────────────────────────────────────────────────────────

  #networkRoom(mount: Mount, doc: CelebrationDocument, sender: ReturnType<typeof celebrationSender> | undefined): PagesRoom {
    const { templates, reads, segments } = mount, forms = templates.map(one => one.template)
    let on: ReadonlyMap<string, NetworkRow> = new Map()
    const locale = document.documentElement.lang || 'en'
    const open = (row: NetworkRow | undefined): void => { if (row) this.#visit(mount, row) }
    return networkRoom({
      host: mount.frame.pages, reads, locale, open,
      read: async () => { const read = await readNetwork(doc, forms); on = new Map(read.rows.map(row => [row.sig, row])); mount.people = read.rows; for (const told of mount.listed.splice(0)) told(read.rows); return read },
      index: celebrationList({
        about: sig => { const row = on.get(sig); return row ? { kind: '', says: row.says, ...(row.picture ? { picture: row.picture, hosts: [row.host] } : {}) } : null },
        open: sig => open(on.get(sig)),
        ...(reads ? {} : {
          off: (sig: string) => on.get(sig)?.listed ? { label: say('celebration.network.off'), ask: say('celebration.network.off.ask'), act: () => this.#takeOff(mount, sig) } : null,
        }),
        pictureSrc: (sig, hosts) => this.#pictureSrc(mount, sig, hosts), locale,
        words: { none: pagesWord('all.none'), busy: pagesWord('waiting.busy'), unreached: pagesWord('unreached'), shared: '', untitled: pagesWord('untitled') },
      }),
      ...(reads ? {} : {
        waiting: networkWaiting({
          place: { ...celebrationWaitingPlace(segments, doc, templates), open: true, parse: content => readJoin(content, doc, forms) },
          templates: forms, title: say('celebration.invite.poolTitle', { name: doc.title }), locale,
          share: this.#share(mount), cannot: () => celebrationCanPublish() ? '' : say('celebration.share.noHost'),
        }),
        following: { read: readFollowing, follow: followByText, unfollow: unfollowHost },
      }),
      reader: pagesReader({ about: 'network', link: sender ? () => sender.asks() : undefined }),
    })
  }

  /** Take a listing off this keeper's network: no longer offered, and its tile put away. */
  async #takeOff(mount: Mount, sig: string): Promise<boolean> {
    const tile = mount.doc && (await celebrationPageTiles(mount.segments, mount.doc.id)).pages.find(one => one.sig === sig)
    return !!tile && (await unsharePage(tile.segments)).ok && !!await removePageTile(tile.segments)
  }

  /** Ask a network to list this celebration, signed by this hive's key. */
  async #join(mount: Mount, typed: string): Promise<Said> {
    if (!mount.doc || mount.reads) return bad('')
    const place = celebrationWaitingPlace(mount.segments, mount.doc, mount.templates)
    const now = await readCelebrationWaiting(place).catch(() => null)
    if (!now?.page) return bad(say('celebration.join.first'))
    const { came, host } = await askToJoin(typed, now.page, mount.doc)
    return came === 'sent' ? good(say('celebration.join.sent', { host })) : bad(say(`celebration.join.${came}`, { host }))
  }

  // ── reading ────────────────────────────────────────────────────────────

  /** What the Family sheet says: who keeps a copy, what is not shared yet, what is not backed up, and the link people are invited with. */
  async #refreshFamily(mount: Mount): Promise<void> {
    const doc = mount.doc
    if (!doc || mount.reads) return
    const turn = ++mount.turn
    const templates = mount.templates.map(one => one.template)
    // Whom this keeper follows is whom the celebration is read from: pages, and who else keeps a copy.
    const zones = await celebrationReadHosts()
    const place = mount.templates.length ? celebrationWaitingPlace(mount.segments, doc, mount.templates) : null
    const [held, shared, celebrations, waiting, own] = await Promise.all([
      celebrationPageTiles(mount.segments, doc.id),
      readSharedPages(doc, templates, zones),
      readSharedCelebrations(zones),
      place ? readCelebrationWaiting(place).catch(() => null) : Promise.resolve(null),
      celebrationOwnHost(),
    ])
    if (this.#mount !== mount || mount.turn !== turn) return
    mount.held = held.pages; mount.shared = shared
    mount.keepers = celebrationKeepers(doc.id, celebrations)
    const others = mount.keepers.filter(host => host !== own)
    const page = waiting?.state === 'open' ? waiting.link || waiting.page : ''
    mount.frame.setFamily({
      invite: { link: page ? (/^[a-z]+:\/\//.test(page) ? page : `https://${page}`) : '', until: waiting?.until ?? 0 },
      keepers: { own, shared: !!own && mount.keepers.includes(own), others, behind: hostsBehind(shared, others) },
      address: (waiting && waiting.state !== 'unpublished' ? waiting.page : '').replace(/^https?:\/\//, '').replace(/\/$/, ''),
      unshared: held.pages.filter(one => !one.lit).length,
      backup: pagesToBackUp(shared, held.pages).length,
    })
  }

  /** A picture this hive does not hold, from a host that offers it, by its own hash. */
  async #fetched(mount: Mount, sig: string, hosts: readonly string[]): Promise<Blob | null> {
    const door = celebrationDoor()
    for (const host of [...new Set([...hosts, ...(door ? [door] : []), ...mount.keepers])]) {
      const bytes = await sharedAtom(host, sig, BACKUP_PICTURE_BYTES)
      if (bytes) return new Blob([bytes.slice().buffer])
    }
    return null
  }

  /** A picture to draw on the frame: from this hive when it holds it, else from a host. */
  async #pictureSrc(mount: Mount, sig: string, hosts: readonly string[]): Promise<string> {
    const blob = await heldBlob(sig) ?? await this.#fetched(mount, sig, hosts)
    if (!blob || this.#mount !== mount) return ''
    const url = URL.createObjectURL(blob)
    mount.urls.push(url)
    return url
  }

  /** A picture chosen from the device. Null where the choosing was given up. */
  #pick(mount: Mount): Promise<Blob | null> {
    return new Promise(done => {
      const input = document.createElement('input')
      input.type = 'file'; input.accept = 'image/*'; input.hidden = true
      const end = (file: Blob | null): void => { input.remove(); done(file) }
      input.addEventListener('change', () => end(input.files?.[0] ?? null))
      input.addEventListener('cancel', () => end(null))
      mount.host.append(input)
      input.click()
    })
  }

  // ── the celebration itself ─────────────────────────────────────────────

  /** Save the celebration with one thing changed. */
  async #change(mount: Mount, next: CelebrationDocument, atoms: readonly CelebrationAtom[] = []): Promise<boolean> {
    const saved = await saveCelebration(mount.segments, next, atoms)
    if (saved.ok && this.#mount === mount) mount.doc = next
    return saved.ok
  }

  async #begin(mount: Mount, values: BeginValues): Promise<Said> {
    if (mount.reads || !liveCelebrationHive()) return bad(say('celebration.begin.failed'))
    let picture = mount.doc?.picture
    if (values.picture) {
      const kept = await keepPicture(values.picture)
      if (!kept) return bad(say('celebration.begin.pictureFailed'))
      picture = kept
    }
    if (mount.doc) {
      const next: CelebrationDocument = { ...mount.doc, title: values.title, words: values.words, ...(picture ? { picture } : {}) }
      if (!(await this.#change(mount, next))) return bad(say('celebration.begin.failed'))
      // The questions carry the name: the view is built again on the same tile.
      void this.#rebuild()
      return good('')
    }
    const kind = await celebrationKind()
    const doc: CelebrationDocument = {
      id: newCelebrationId(), title: values.title, words: values.words,
      ...(picture ? { picture } : {}), ...(kind.look ? { look: kind.look.sig } : {}),
      templates: kind.templates.map(one => one.sig),
    }
    const atoms = [...kind.templates, ...(kind.look ? [kind.look] : [])].map(one => ({ sig: one.sig, bytes: one.bytes }))
    const saved = await saveCelebration(mount.segments, doc, atoms)
    if (!saved.ok) return bad(say('celebration.begin.failed'))
    // Walked into or loaded on, the tile opens as its celebration: that is what its published page shows a visitor.
    try { if (!(await defaultViewWithinAt(mount.segments))) await writeDefaultView(mount.segments, CELEBRATION_VIEW) } catch { /* it opens by its mark and the word all the same */ }
    void this.#rebuild()
    return good('')
  }

  /** Wear another look: the celebration's own from then on. */
  async #wear(mount: Mount, sig: string): Promise<Said> {
    const look = mount.looks.find(one => one.sig === sig)
    if (!look || mount.reads || !mount.doc) return bad('')
    if (mount.doc.look !== sig && !(await this.#change(mount, { ...mount.doc, look: sig }, [{ sig: look.sig, bytes: look.bytes }]))) return bad(say('celebration.begin.failed'))
    mount.host.setAttribute('style', HOST_STYLE + lookStyle(look.look))
    return good('')
  }

  // ── sharing and following ──────────────────────────────────────────────

  /** A page shared is a celebration shared: its own tile is lit with the first of them, so the people who follow this keeper can find it. */
  #withPlace(mount: Mount, routes: readonly (readonly string[])[]): (readonly string[])[] {
    return !mount.segments.length || pageLit(mount.segments) ? [...routes] : [mount.segments, ...routes]
  }

  readonly #share = (mount: Mount): typeof sharePages => routes => sharePages(this.#withPlace(mount, routes))

  #shared(done: Awaited<ReturnType<typeof sharePages>>): Said {
    return done.ok ? good(say('celebration.share.done', { host: done.host }))
      : bad(done.reason ? say('celebration.share.failed', { reason: done.reason }) : say('celebration.share.failedPlain'))
  }

  /** Share the celebration itself from this keeper's host. */
  async #shareCelebration(mount: Mount): Promise<Said> {
    if (!mount.doc || mount.reads) return bad('')
    if (!celebrationCanPublish()) return bad(say('celebration.share.noHost'))
    const done = await sharePages([mount.segments])
    await this.#refreshFamily(mount)
    return this.#shared(done)
  }

  /** Share every page kept here that is not shared yet. */
  async #sharePages(mount: Mount): Promise<Said> {
    if (!mount.doc || mount.reads) return bad('')
    if (!celebrationCanPublish()) return bad(say('celebration.share.noHost'))
    const { pages } = await celebrationPageTiles(mount.segments, mount.doc.id)
    const done = await this.#share(mount)(pages.filter(one => !one.lit).map(one => one.segments))
    mount.room?.changed()
    await this.#refreshFamily(mount)
    return this.#shared(done)
  }

  /** Begin following the host somebody typed, and read again: what it keeps is now part of what is shown. */
  async #followHost(mount: Mount, typed: string): Promise<Said> {
    if (mount.reads) return bad('')
    const { came, host, own } = await followByText(typed)
    if (came === 'bad') return bad(say('celebration.follow.bad'))
    if (mount.doc) await this.#refreshFamily(mount)
    else await this.#find(mount)
    if (came === 'followed') return good(say('celebration.follow.done', { host }))
    if (came === 'alone') return good(say('celebration.reply.alone', { host }))
    return came === 'sent' ? good(say('celebration.reply.sent', { host, own })) : bad(say('celebration.reply.failed', { host }))
  }

  /** What the people followed share, for the sheet a celebration is begun on. */
  async #find(mount: Mount): Promise<void> {
    if (mount.doc || mount.reads) return
    const turn = ++mount.turn
    const shared = celebrationsToFollow(await readSharedCelebrations(await celebrationReadHosts()))
    if (this.#mount !== mount || mount.turn !== turn) return
    mount.found = shared
    mount.frame.setFound(shared.map(one => ({ sig: one.sig, title: one.celebration.title, words: one.celebration.words, hosts: one.hosts })))
  }

  /**
   * Keep a copy of a celebration somebody followed shares, on this tile: the
   * same bytes, so the same signature and the same id, with what it names
   * read from a host that keeps it and checked by its own hash. Whole or not
   * at all.
   */
  async #keepCopy(mount: Mount, chosen: FoundCelebration): Promise<Said> {
    const found = mount.found.find(one => one.sig === chosen.sig)
    if (!found || mount.doc || mount.reads) return bad(say('celebration.follow.failed'))
    const doc = found.celebration
    const built = new Map([...await builtInTemplates(), ...await builtInLooks()].map(one => [one.sig, one.bytes] as const))
    const atoms: CelebrationAtom[] = []
    const named: [string, number][] = [
      ...[...doc.templates, ...(doc.look ? [doc.look] : [])].map((sig): [string, number] => [sig, CELEBRATION_LIMITS.documentBytes]),
      ...(doc.picture ? [[doc.picture, BACKUP_PICTURE_BYTES] as [string, number]] : []),
    ]
    for (const [sig, limit] of named) {
      let bytes = built.get(sig) ?? null
      for (const host of bytes ? [] : found.hosts) {
        const served = await sharedAtom(host, sig, limit)
        if (served && await signatureOf(served) === sig) { bytes = served; break }
      }
      if (!bytes) return bad(say('celebration.follow.failed'))
      atoms.push({ sig, bytes, type: sig === doc.picture ? 'application/octet-stream' : 'application/json' })
    }
    const saved = await saveCelebration(mount.segments, doc, atoms)
    if (!saved.ok) return bad(say('celebration.follow.failed'))
    try { if (!(await defaultViewWithinAt(mount.segments))) await writeDefaultView(mount.segments, CELEBRATION_VIEW) } catch { /* it opens by its mark and the word all the same */ }
    void this.#rebuild()
    return good('')
  }

  // ── backing up ─────────────────────────────────────────────────────────

  #backedUp(done: Awaited<ReturnType<typeof backUpPages>>): Said {
    if (done.failed && !done.kept) return bad(sayCount('celebration.backup.failed', done.failed))
    if (done.kept && done.published && !done.published.ok) return bad(sayCount('celebration.backup.keptOnly', done.kept))
    const words = [done.kept ? sayCount('celebration.backup.done', done.kept) : '', done.failed ? sayCount('celebration.backup.failed', done.failed) : '']
    return { ok: !done.failed, words: words.filter(Boolean).join(' ') || say('celebration.backup.none') }
  }

  /** Keep, and offer, every page another keeper approved that is not kept here yet. */
  async #backUpAll(mount: Mount): Promise<Said> {
    if (!mount.doc || mount.reads) return bad('')
    if (!celebrationCanPublish()) return bad(say('celebration.share.noHost'))
    const done = await backUpPages(mount.segments, pagesToBackUp(mount.shared, mount.held), mount.templates.map(one => one.template), { share: this.#share(mount) })
    mount.room?.changed()
    await this.#refreshFamily(mount)
    return this.#backedUp(done)
  }

  // ── leaving ────────────────────────────────────────────────────────────

  #log(message: string): void {
    EffectBus.emit('activity:log', { message, icon: 'view_carousel' })
  }

  /** One step back: a sheet closed, else the pen put down or the strip back where a page is added, else out. */
  #back(): void {
    const mount = this.#mount
    if (mount && (mount.frame.back() || this.#leaveWelcome(mount) || mount.pages?.back())) return
    this.#teardown()
    this.#vm()?.setMode(HEXAGONS)
  }

  #leaveWelcome(mount: Mount): boolean {
    this.#met.add(mount.segments.join('/'))
    return this.#unwelcome(mount)
  }

  /** The page's own close obeys the arrival-face rule the right button does. */
  #backOut(): void {
    const vm = this.#vm()
    if (!vm || vm.mode !== CELEBRATION_VIEW) return
    const peel = (): void => {
      this.#teardown()
      vm.setMode(HEXAGONS)
    }
    const gesture = live<BackGesture>('@diamondcoreprocessor.com/BackGesture')
    if (gesture?.backOutOfView) gesture.backOutOfView(peel)
    else peel()
  }

  /** Nothing to show here: back to the hexagons, holding no surface. */
  #leave(): void {
    this.#target = null
    this.#vm()?.setMode(HEXAGONS)
  }

  /** Build the page again on the same tile: its name changed, a celebration was begun, or the language did. */
  async #rebuild(): Promise<void> {
    if (!this.#mount) return
    this.#teardown(true)
    await this.#reconcile()
  }

  /** Take the page down. `keepChrome`: another page of this view goes up in the same breath. */
  #teardown(keepChrome = false): void {
    const mount = this.#mount
    if (mount) {
      mount.welcome?.dispose()
      mount.pages?.drop()
      mount.unvoice?.()
      mount.frame.dispose()
      mount.host.remove()
      for (const url of mount.urls) URL.revokeObjectURL(url)
      this.#mount = null
      if (!keepChrome) EffectBus.emitTransient('keymap:release', { reason: CELEBRATION_VIEW_OWNER })
    }
    if (!keepChrome) this.#setViewActive(false)
  }

  #setViewActive(active: boolean): void {
    if (this.#viewActive === active) return
    this.#viewActive = active
    // Owner-counted, never a raw boolean: something closing on top must not unhide the chrome while this is still open.
    const modes = live<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')
    if (active) modes?.enter('view:active', CELEBRATION_VIEW_OWNER)
    else modes?.exit('view:active', CELEBRATION_VIEW_OWNER)
  }
}

window.ioc.register('@diamondcoreprocessor.com/CelebrationViewDrone', new CelebrationViewDrone())

// THE BEE WIRES: the slot is declared by the behaviour that reads and writes it. No triggers: it changes only when its keeper saves it.
window.ioc.whenReady<LayerSlotRegistry>('@diamondcoreprocessor.com/LayerSlotRegistry', slots => slots.register({ slot: CELEBRATION_SLOT, triggers: [] }))
