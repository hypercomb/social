// sharing/site-manage.view.ts
//
// <hc-site-manage> — A MANAGED SITE DOOR'S CARD, WITH THE CHAT (jwize,
// 2026-11-12: "I need to be only with the visual card and the chat ai to
// improve", "the card is showing https://business-card.jwize.com so I need a
// way to show my ai chat new non angular version and then connect and enter
// my api key and start working").
//
// The owner opened <name>.<zone>/@hypercomb once; the worker now serves the
// framework-free page there to that browser and tells it what it manages (a
// page record, <script id="hc-manage">: the site, its title, its publisher and
// the head they published). This element fills the screen with that head's
// card, running exactly as the website runs it (the revision viewer's frame:
// revision-viewer.model.ts versionFrame), and lays a thin bar over the top:
// what is managed, the Chat, and the way back to the website. The chat opens
// over the card (it stacks above), so the card stays in view while you talk.
//
// THE CARD IS THE PAGE'S OWN TILE (jwize, 2026-11-13: "The whole idea is we
// are upgrading something that we replicated"). Once the bees are up, the
// published head comes into this page's hive as the tile at /<lineage> (the
// visit is the participant action; site-replica.ts), and the frame follows
// that tile LIVE: every marker written at its location re-runs the card, so
// what the chat changes shows as it lands. The bar says when the tile holds
// changes the site does not ("Unpublished changes", with Publish once the
// page's publish port is installed), and when a newer card was published over
// an edited one ("Use it" takes it; the edits stay one step back in history).
// The Chat opens on the card tile's own conversation.
//
// THE CARD'S REVISIONS (jwize, 2026-11-16: "save named revisions and then
// incremental subitems … put our development away for a bit"): one button in
// the bar names the revision in hand and its step, and opens the panel that
// saves, opens and discards (site-revisions.view.ts). A conversation belongs
// to the revision it was held in (assistant/chat-revisions.ts), so the Chat
// opens a conversation of the revision in hand, and opening another revision
// while the chat is up moves the chat to that revision's conversation.
//
// HOME, HELD (jwize, 2026-11-20): Publish carries the owner's code drafts
// with the card (site-drafts.ts), so the bar offers Publish when the drafts
// here are not the ones the card carries, even with no other change; on his
// other devices they arrive held (site-replica.ts restoreDrafts), and the bar
// says how many came home.
//
// THE CARD TILE'S OWN FACE (the cigar journal build, W2-27): a tile can carry
// the view it opens as (its `view:default` mark, commands/view-default.ts),
// and the replica carries the publisher's mark with it. When the card tile
// opens as a view (the journal, say), that view is the door's face: once the
// tile is this page's own, and only when the view can come up on this page
// (the shell has its view modes and knows the view), the door asks for it
// the way every way in does (`view:open-for-tile`, stamped, so the runtime
// wakes a sleeping view and the view walks to the tile). The card keeps
// running while the ask waits, and stands aside only once the view is up.
// While the view is up the bar steps down to the bottom edge so the view's
// own header and close stay in reach; a view the face hands on to (the
// journal's tree, say) keeps the card aside, until the hexagons come back.
// Leaving is never a trap: the card runs again, and the bar offers the view
// back by the name the view gives itself (its registered `labelKey`). A
// `website` mark is the card itself, so it changes nothing here. Only the
// tile's OWN mark counts: the door's hive holds the card and nothing the
// publisher kept above it.
//
// A dependency: it exports the element and registers nothing. The bee beside
// it (site-manage.drone.ts) defines it and adds it to the shell, only on a
// page that carries the record.
//
// MIRRORED: hypercomb-shim/src/bootstrap/manage-record.ts reads the same record
// (a module may not import the shim). Every field is untrusted page text.

import { EffectBus, I18N_IOC_KEY, INSTALL_IOC_KEY, MODULE_DRAFTS_IOC_KEY, requestConfirm, type I18nProvider, type InstallProvider, type ModuleDraftsProvider } from '@hypercomb/core'
import { FRAME_MAX_ONE, versionFrame, type FrameReader, type FrameLayer } from '../history/revision-viewer.model.js'
import { askFrame, type FrameReport } from '../history/frame-watch.js'
// Where an offered update's bytes are asked for lives in its own file, so a
// reader that asks the same hosts need not import this view.
import { managedSiteZone, updateSources } from './update-sources.js'
import { managedRecordText } from './managed-record.js'
import { SiteRevisionsPanel, revisionButtonWords, siteChatConvoId } from './site-revisions.view.js'
import { codeReviewButton } from './site-code-review.js'
import { HEXAGONS_SURFACE, defaultViewForSegments, normalizeViewToken } from '../commands/decoration-kind-index.js'
import { defaultViewAt } from '../commands/view-default.js'
import { carryDrafts, draftsOwed, planDrafts, portCarriesDependencyParts, portCarriesDrafts } from './site-drafts.js'
import {
  BROKER_KEY, COMMITTER_KEY, HISTORY_KEY, LINEAGE_KEY, MANAGED_PUBLISH_KEY, STORE_KEY, SWARM_ADOPT_KEY,
  landed, notePublished, readReceipt, readState, reconcile, replicaLocation, replicaRoute, takePublished,
  type AdoptLike, type BrokerLike, type CommitterLike, type DraftsHome, type HistoryLike, type ManagedPublishLike, type ReplicaServices,
  type ReplicaSite, type ReplicaState, type StoreLike as ReplicaStoreLike,
} from './site-replica.js'

export const SITE_MANAGE_SURFACE = 'hc-site-manage'
export const SITE_MANAGE_OWNER = '@diamondcoreprocessor.com/SiteManageView'
const STYLE_ID = 'hc-site-manage-style'
const LEAVE_HREF = '/@hypercomb/leave'
const SIG_RE = /^[0-9a-f]{64}$/

export type SiteManageRecord = { readonly lineage: string; readonly title: string; readonly head: string | null }

/** The record the worker put in the page, or null on any other page. */
export function siteManageRecord(doc: Document = document): SiteManageRecord | null {
  try {
    // Only the worker's record counts (managed-record.ts).
    const raw = managedRecordText(doc)
    if (!raw) return null
    const value = JSON.parse(raw) as Record<string, unknown>
    const lineage = typeof value['lineage'] === 'string' ? value['lineage'].slice(0, 200) : ''
    if (!lineage) return null
    const title = typeof value['title'] === 'string' && value['title'] ? value['title'].slice(0, 200) : lineage
    const head = typeof value['head'] === 'string' && SIG_RE.test(value['head']) ? value['head'] : null
    return { lineage, title, head }
  } catch {
    return null
  }
}

type StoreLike = {
  getResource(sig: string): Promise<Blob | null>
  getResourceResolvedLocal?(sig: string): Promise<Blob | null>
}
type Ioc = { get?: <T>(key: string) => T | undefined; whenReady?: (key: string, cb: () => void) => void }
type ModesLike = { enter(mode: string, owner: string): void; exit(mode: string, owner: string): void }
const ioc = (): Ioc | undefined => (window as { ioc?: Ioc }).ioc
const store = (): StoreLike | undefined => ioc()?.get?.<StoreLike>('@hypercomb.social/Store')
const modes = (): ModesLike | undefined => ioc()?.get?.<ModesLike>('@diamondcoreprocessor.com/ModeRegistry')
type ViewModeLike = EventTarget & { readonly mode?: string }
const viewMode = (): ViewModeLike | undefined => ioc()?.get?.<ViewModeLike>('@hypercomb.social/ViewMode')
type GestureLike = { register(entry: { owner: string; exact?: boolean; back: () => void }): () => void }
const gesture = (): GestureLike | undefined => ioc()?.get?.<GestureLike>('@diamondcoreprocessor.com/BackGesture')
const install = (): Pick<InstallProvider, 'installedSig' | 'acquire'> | undefined =>
  ioc()?.get?.<Pick<InstallProvider, 'installedSig' | 'acquire'>>(INSTALL_IOC_KEY)
const moduleDrafts = (): ModuleDraftsProvider | undefined => ioc()?.get?.<ModuleDraftsProvider>(MODULE_DRAFTS_IOC_KEY)

/** What changes the drafts a Publish would carry: a draft written, a ruling made. */
const DRAFTS_CHANGE_ON = ['module:drafted', 'brood:ruled'] as const

/** What the bar says of drafts that came with the card, or ''. */
const draftsHomeWords = (drafts: DraftsHome | undefined): string => [
  drafts?.home ? t('site-manage.drafts.home', drafts.home === 1 ? '1 code draft came home, held until you accept it.' : '{drafts} code drafts came home, held until you accept them.', { drafts: drafts.home, count: drafts.home }) : '',
  drafts?.otherBuild ? t('site-manage.drafts.other-build', drafts.otherBuild === 1 ? '1 code draft waits for the same build here: Update, then open the card again.' : '{drafts} code drafts wait for the same build here: Update, then open the card again.', { drafts: drafts.otherBuild, count: drafts.otherBuild }) : '',
  drafts?.olderBuild ? t('site-manage.drafts.older-build', drafts.olderBuild === 1 ? '1 code draft was written over an older build than this device runs, so it cannot come home here: draft it again here.' : '{drafts} code drafts were written over an older build than this device runs, so they cannot come home here: draft them again here.', { drafts: drafts.olderBuild, count: drafts.olderBuild }) : '',
  drafts?.tampered ? t('site-manage.drafts.tampered', drafts.tampered === 1 ? '1 code draft the card carried did not pass the checks here, so it stays out: draft it again here.' : '{drafts} code drafts the card carried did not pass the checks here, so they stay out: draft them again here.', { drafts: drafts.tampered, count: drafts.tampered }) : '',
].filter(Boolean).join(' ')

export { managedSiteZone, updateSources } from './update-sources.js'

/** How the page starts again on the package it just took. A seam, so a test can watch it. */
export const restartPage = { run: (): void => { location.reload() } }
/** How long an update failure is said over the card before its own note returns. */
const UPDATE_FAILED_MS = 8000
/** How long after a marker lands at the card's location before the card is
 *  read again: the marker is announced before the head moves (history.service
 *  emits, then sets the head), and a burst of commits is one re-read — the
 *  revision viewer's RELIST_MS. */
export const RELIST_MS = 300
/** WHAT THE PAGE DID (history/frame-watch.ts). After a write, how long to
 *  wait for the card to begin running again (a write that changed nothing
 *  the card carries never does), and how long a run is given before it is
 *  asked what it did: long enough for its scripts to start and fail. */
export const RUN_WAIT_MS = 2500
export const RUN_SETTLE_MS = 1200

/** The effect a tile is asked to open as a view on: the one way in every
 *  view answers (the tile's icon, the tree, a site's link, this door). */
const OPEN_FOR_TILE = 'view:open-for-tile'
/** How long the door holds back the offer of the face after asking for it
 *  (the card runs all the while): a view that refused, or never came up, is
 *  offered again in the bar after this. */
export const FACE_WAIT_MS = 5000
/** The site's own surface (commands/view.bee.ts WEBSITE_VIEW): a card tile
 *  that opens as its website opens as the card, which this door already runs. */
const SITE_SURFACE = 'website'
/** The views this shell knows: their words, and the names they give themselves. */
const VIEWS_KEY = '@diamondcoreprocessor.com/VisualBeeRegistry'
type ViewsLike = EventTarget & { get(view: string): { labelKey?: string; behavior?: string } | undefined }
const views = (): ViewsLike | undefined => ioc()?.get?.<ViewsLike>(VIEWS_KEY)

/** WHAT THE CARD TILE OPENS AS: its own `view:default` mark, the warm index
 *  first, else the tile's decorations read cold. '' when it opens as itself
 *  (no mark, an explicit `hexagons`, or `website`, the page this door already
 *  runs): then the card is the face. A seam, so a test can say what the tile
 *  opens as without a hive. */
export const doorFace = {
  read: async (route: readonly string[]): Promise<string> => {
    if (!route.length) return ''
    const warm = normalizeViewToken(String(defaultViewForSegments(route) ?? '').trim())
    const view = warm || await defaultViewAt(route).catch(() => '')
    return view && view !== HEXAGONS_SURFACE && view !== SITE_SURFACE ? view : ''
  },
}

/** CAN THE FACE COME UP ON THIS PAGE? The shell has its view modes (a host
 *  without them answers no ask), and it knows the view as a render surface
 *  (its word is registered, whether or not its renderer still sleeps). */
const faceCanComeUp = (face: string): boolean => {
  if (!face || !viewMode()) return false
  const known = views()?.get(face)
  return !!known && known.behavior !== 'navigation'
}

/** The name a view gives itself (its registered `labelKey`), the token when
 *  it gives none or the catalog lacks it: the one way a view is named. */
const faceName = (face: string): string => {
  const key = views()?.get(face)?.labelKey
  return key ? t(key, face) : face
}

/** The services the replica needs, once each is registered (the bees are up). */
function whenServices(): Promise<ReplicaServices> {
  const need = (key: string): Promise<unknown> => new Promise(resolve => {
    const held = ioc()?.get?.<unknown>(key)
    if (held) { resolve(held); return }
    ioc()?.whenReady?.(key, () => resolve(ioc()?.get?.<unknown>(key)))
  })
  return Promise.all([need(HISTORY_KEY), need(STORE_KEY), need(SWARM_ADOPT_KEY), need(BROKER_KEY), need(LINEAGE_KEY)])
    .then(([history, store, adopt, broker]) => ({
      history: history as HistoryLike,
      store: store as ReplicaStoreLike,
      adopt: adopt as AdoptLike,
      broker: broker as BrokerLike,
      // Read when a take needs it (the whole tree in one queued step), never waited on.
      get committer() { return ioc()?.get?.<CommitterLike>(COMMITTER_KEY) },
      // Read when drafts are carried or come home; either may arrive late.
      get publish() { return ioc()?.get?.<ManagedPublishLike>(MANAGED_PUBLISH_KEY) },
      get drafts() { return ioc()?.get?.<ModuleDraftsProvider>(MODULE_DRAFTS_IOC_KEY) },
    }))
}

/** Where this door's bytes come from: the door, its zone, the followed hosts. */
const doorWhere = (): { host: string; zone: string; sources: string[] } =>
  ({ host: location.host, zone: managedSiteZone(location.host), sources: updateSources(location.host) })

const t = (key: string, fallback: string, params?: Record<string, string | number>): string => {
  try {
    const value = ioc()?.get?.<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
    if (typeof value === 'string' && value && value !== key) return value
  } catch { /* the fallback below */ }
  return fallback.replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? ''))
}

const ElementBase: typeof HTMLElement = typeof HTMLElement === 'undefined'
  ? (class {} as unknown as typeof HTMLElement)
  : HTMLElement

export class SiteManageElement extends ElementBase {
  #record: SiteManageRecord | null = null
  #built = false
  #ticket = 0
  #bytes = new Map<string, Uint8Array>()
  #missing = new Set<string>()
  #frame: HTMLIFrameElement | null = null
  #note: HTMLDivElement | null = null
  #retry: HTMLButtonElement | null = null
  #title: HTMLSpanElement | null = null
  #chat: HTMLButtonElement | null = null
  #back: HTMLAnchorElement | null = null
  #update: HTMLButtonElement | null = null
  /** The package the publisher's channel names now, when it is not what runs here. */
  #offer: string | null = null
  #updating = false
  #offUpdate: (() => void) | null = null
  /** What the note says for the card itself, so a passing update failure gives it back. */
  #cardNote: { text: string; retry: boolean } = { text: '', retry: false }
  #failTimer = 0
  /** Where the replica stands in the bar: what it holds, and what to do about it. */
  #status: HTMLSpanElement | null = null
  #publish: HTMLButtonElement | null = null
  #useNewer: HTMLButtonElement | null = null
  /** The card's revisions: the bar's button and the panel it opens. */
  #revisions: HTMLButtonElement | null = null
  #panel: SiteRevisionsPanel | null = null
  /** Whether the chat window is up, so opening a revision can move it. */
  #chatOpen = false
  #offChatState: (() => void) | null = null
  /** The replica's services and its location bag, once the bees are up. */
  #services: ReplicaServices | null = null
  #loc: string | null = null
  #state: ReplicaState | null = null
  /** The head this page published, while the page record still names the old one. */
  #liveHead: string | null = null
  /** Why the card could not be brought in, said in the bar until it lands. */
  #refused = ''
  /** An adopt that deferred: the tile may still land, and its receipt is owed. */
  #replicaOwed = false
  #busy: '' | 'take' | 'publish' = ''
  /** Why the last publish from this page did not complete. It stays in the
   *  bar until the next publish: said only as a passing note it was gone in
   *  eight seconds, and the owner was left with a site that had not changed
   *  and nothing saying why (jwize, 2026-11-15: "when I published … it
   *  wasn't updated"). */
  #publishFailed = ''
  /** The drafts here are not the ones the card carries: Publish carries them. */
  #draftsOwed = false
  /** What the card's drafts did when it came onto this device. */
  #draftsHome = ''
  #offDrafts: Array<() => void> = []
  /** Bumped on every disconnect, so a continuation of an earlier life stops. */
  #life = 0
  #offHistory: Array<() => void> = []
  #relist = 0

  // Every byte the card names is read from its host, never "this device only":
  // the revision viewer asks local-only because its hive already holds the
  // tile, but a managed site door's hive is empty — read local-only, the card's
  // own data never arrived and the page fell back to its list. versionFrame
  // bounds what is carried (FRAME_MAX_CARRIED), so this is no fetch storm.
  readonly #reader: FrameReader = {
    bytes: sig => this.#bytesOf(sig),
    missing: sig => this.#missing.has('any:' + sig),
  }
  #covering = false
  #offBack: (() => void) | null = null
  /** How many times the card has started running, and when it last did. */
  #runs = 0
  #ranAt = 0
  /** THE TILE'S FACE: the view the card tile is marked to open as, the face
   *  the door offers ('' = the card: no mark, or a view that cannot come up
   *  here yet), the face last asked for (asked once a visit, and again on
   *  the owner's press), whether it is up, whether an ask is still waiting
   *  for it, and whether the reader is inside the face's session (it came
   *  up, and the hexagons have not come back since: a view it hands on to
   *  keeps the card aside). */
  #marked = ''
  #face = ''
  #faceAsked = ''
  #faceUp = false
  #facePending = false
  #faceSession = false
  #faceTimer = 0
  #offFace: (() => void) | null = null
  #offViews: (() => void) | null = null
  #root: HTMLDivElement | null = null
  #faceButton: HTMLButtonElement | null = null

  connectedCallback(): void {
    ensureStyles()
    this.#record = siteManageRecord()
    if (!this.#record) { this.replaceChildren(); return }
    this.#build()
    this.#cover(true)
    // THE PUBLISHER'S NEWER BUILD, OFFERED HERE (jwize, 2026-11-12: "Yes, add
    // it"). The update scout asks once per boot whether the signed channel has
    // moved past what runs here and says so on `update:available` (replayed to
    // a late listener). The hive's own update pill lives in chrome this page
    // does not show, so the bar carries the offer; the owner decides.
    this.#offUpdate ??= EffectBus.on<{ available?: boolean; packageSig?: unknown; source?: unknown }>('update:available', payload => {
      const sig = String(payload?.packageSig ?? '').toLowerCase()
      const fresh = payload?.available === true && payload.source === 'channel' && SIG_RE.test(sig) && sig !== install()?.installedSig()
      this.#offer = fresh ? sig : null
      this.#label()
    })
    this.#offChatState ??= EffectBus.on<{ open?: unknown }>('chat:window-state', payload => { this.#chatOpen = payload?.open === true })
    if (!this.#offDrafts.length) this.#offDrafts = DRAFTS_CHANGE_ON.map(effect => EffectBus.on(effect, () => { void this.#recountDrafts() }))
    void this.#show()
    void this.#begin()
  }

  disconnectedCallback(): void {
    this.#ticket++
    this.#life++
    this.#cover(false)
    clearTimeout(this.#failTimer)
    clearTimeout(this.#relist)
    clearTimeout(this.#faceTimer)
    this.#offFace?.()
    this.#offFace = null
    this.#offViews?.()
    this.#offViews = null
    this.#faceUp = false
    this.#facePending = false
    this.#faceSession = false
    this.#faceAsked = ''
    this.#face = ''
    this.#marked = ''
    // Mounted again, the door starts from the card and reads the face anew.
    this.#placeFace()
    this.#offUpdate?.()
    this.#offUpdate = null
    this.#offChatState?.()
    this.#offChatState = null
    for (const off of this.#offDrafts.splice(0)) off()
    for (const off of this.#offHistory.splice(0)) off()
  }

  /** The site as the replica is judged against it: the record's head, or the
   *  head this page has since published. */
  #site(): ReplicaSite | null {
    const record = this.#record
    return record ? { lineage: record.lineage, head: this.#liveHead ?? record.head } : null
  }

  /** BRING THE CARD IN, THEN FOLLOW IT. Once the bees are up: the one decision
   *  of site-replica.ts reconcile (replicate on the first visit, take a newer
   *  publish over an unedited replica, or leave the choice to the owner), then
   *  every marker at the card's location re-reads it. */
  async #begin(): Promise<void> {
    const life = this.#life
    const record = this.#record
    if (!record) return
    const services = await whenServices()
    if (life !== this.#life) return
    this.#services = services
    let loc: string
    try { loc = await replicaLocation(services.history, record.lineage) } catch { return }
    if (life !== this.#life) return
    this.#loc = loc
    this.#follow(loc)
    const site = this.#site()
    if (!site) return
    // The adopt says WHY it refused on features:outcome (code it cannot take,
    // a closure it cannot reach). Listened to only while it runs; the bus's
    // replay of an older outcome is not this one.
    let armed = false
    let heard = ''
    const offOutcome = EffectBus.on<{ cell?: unknown; ok?: unknown; message?: unknown }>('features:outcome', outcome => {
      if (!armed || outcome?.ok !== false || outcome.cell !== record.lineage) return
      heard = typeof outcome.message === 'string' ? outcome.message : ''
    })
    armed = true
    let outcome: Awaited<ReturnType<typeof reconcile>>
    try { outcome = await reconcile(services, site, doorWhere()) } catch { outcome = { kind: 'refused', status: 'failed', pending: false } } finally { offOutcome() }
    if (life !== this.#life) return
    if (outcome.kind === 'refused') {
      this.#refused = t('site-manage.refused', 'Your card could not be brought onto this device. {reason}', { reason: heard || outcome.status }).trim()
      this.#replicaOwed = outcome.pending
    } else if (outcome.kind === 'take-failed') {
      this.#flash(t('site-manage.take-failed', 'The newer card could not be taken. {reason}', { reason: outcome.error }).trim())
    } else if (outcome.kind === 'replicated' || outcome.kind === 'taken' || outcome.kind === 'current') {
      this.#draftsHome = draftsHomeWords(outcome.drafts)
    }
    await this.#refresh()
  }

  /** Re-read the card whenever its location gains a marker — a chat edit, an
   *  adopt that landed late, another tab's commit. */
  #follow(loc: string): void {
    for (const off of this.#offHistory.splice(0)) off()
    const later = (): void => {
      clearTimeout(this.#relist)
      this.#relist = window.setTimeout(() => { void this.#refresh() }, RELIST_MS)
    }
    const here = (payload: { lineageSig?: unknown } | null | undefined): void => { if (payload?.lineageSig === loc) later() }
    this.#offHistory.push(
      EffectBus.on<{ lineageSig?: unknown }>('history:marker-wrote', here),
      EffectBus.on<{ lineageSig?: unknown }>('history:head-external', here),
    )
  }

  /** Read where the replica stands, say it in the bar, and run the card. */
  async #refresh(): Promise<void> {
    const life = this.#life
    const services = this.#services
    const loc = this.#loc
    const site = this.#site()
    if (services && loc && site) {
      let state = await readState(services, site, loc).catch(() => null)
      if (life !== this.#life) return
      // A deferred adopt that has landed since: the card is here now, and its
      // receipt is the head it was taken from.
      if (state?.layer && this.#replicaOwed && site.head) {
        this.#replicaOwed = false
        this.#refused = ''
        // Its drafts come home with it, as an immediate adopt's do.
        const home = await landed(services, { ...site, head: site.head }, state.sig)
        if (life !== this.#life) return
        if (home.drafts) this.#draftsHome = draftsHomeWords(home.drafts)
        state = await readState(services, site, loc).catch(() => state)
        if (life !== this.#life) return
      }
      if (state?.layer) this.#refused = ''
      this.#state = state
      const port = ioc()?.get?.<ManagedPublishLike>(MANAGED_PUBLISH_KEY)
      this.#draftsOwed = state?.layer && portCarriesDrafts(port)
        ? await draftsOwed(moduleDrafts(), site.lineage, undefined, undefined, portCarriesDependencyParts(port)).catch(() => false)
        : false
      if (life !== this.#life) return
      this.#label()
      // Where the revisions stand moves with the card (a change makes the
      // step in hand "changed"); read beside the card, never before it.
      if (state?.layer) void this.#panel?.refresh()
      // What the card tile opens as, read once the tile is this page's own
      // (a chat edit may mark it later): a face not asked for yet is asked.
      if (state?.layer) {
        const marked = await doorFace.read(replicaRoute(site.lineage)).catch(() => '')
        if (life !== this.#life) return
        this.#marked = marked
        this.#considerFace()
      }
    }
    await this.#show()
  }

  /** The face the tile is marked with, offered only when it can come up on
   *  this page, and asked for once a visit. A face that cannot come up yet
   *  (the shell's view modes or the view's word not here) leaves the card,
   *  with no offer, and is weighed again when the shell learns a view. */
  #considerFace(): void {
    const marked = this.#marked
    const ready = faceCanComeUp(marked)
    this.#face = ready ? marked : ''
    if (this.#face && this.#face !== this.#faceAsked) this.#openFace()
    else this.#placeFace()
    if (marked && !ready) this.#awaitViews()
  }

  /** Weigh the face again when the shell learns a view, or gets its view
   *  modes: once a life, and only while the face waits for one. */
  #awaitViews(): void {
    if (this.#offViews) return
    const life = this.#life
    const again = (): void => {
      if (life !== this.#life || !this.#covering || this.#face || !this.#marked) return
      this.#considerFace()
      if (this.#face) { this.#offViews?.(); this.#offViews = null }
    }
    const listen = (): void => {
      const known = views()
      if (!known || this.#offViews || life !== this.#life) return
      known.addEventListener('change', again)
      this.#offViews = () => known.removeEventListener('change', again)
    }
    listen()
    if (!this.#offViews) ioc()?.whenReady?.(VIEWS_KEY, () => { listen(); again() })
    if (!viewMode()) ioc()?.whenReady?.('@hypercomb.social/ViewMode', again)
  }

  /** ASK FOR THE TILE'S FACE, as every way in asks: the view walks to the
   *  tile and comes up there (`view:open-for-tile`, stamped, so the runtime
   *  wakes a sleeping view and the bus's replay of it is answered once). The
   *  card keeps running while the ask waits, and stands aside only once the
   *  view is up; the offer waits FACE_WAIT_MS, then the bar offers it again. */
  #openFace(): void {
    const face = this.#face
    const lineage = this.#record?.lineage ?? ''
    if (!face || !lineage || !this.#covering) return
    this.#faceAsked = face
    this.#watchFace()
    clearTimeout(this.#faceTimer)
    if (String(viewMode()?.mode ?? '').trim() === face) {
      this.#faceSession = true
      this.#faceUp = true
      this.#facePending = false
      this.#placeFace()
      return
    }
    this.#facePending = true
    this.#placeFace()
    const life = this.#life
    this.#faceTimer = window.setTimeout(() => {
      if (life !== this.#life || !this.#facePending) return
      this.#facePending = false
      this.#placeFace()
    }, FACE_WAIT_MS)
    EffectBus.emit(OPEN_FOR_TILE, { view: face, segments: replicaRoute(lineage), at: Date.now() })
  }

  /** Follow the view mode while the door is up. The face coming up opens its
   *  session and puts the card aside; any view the face hands on to keeps
   *  the session (the journal's tree, a child the room opens elsewhere); only
   *  the hexagons coming back close it and run the card again. One listener
   *  a life, bound when the service is there. */
  #watchFace(): void {
    if (this.#offFace) return
    const bind = (): void => {
      const vm = viewMode()
      if (!vm || this.#offFace || !this.#covering) return
      const changed = (): void => {
        const mode = String(vm.mode ?? '').trim()
        if (!mode || mode === HEXAGONS_SURFACE) this.#faceSession = false
        else if (this.#faceAsked && mode === this.#faceAsked) this.#faceSession = true
        const up = this.#faceSession
        if (up === this.#faceUp) return
        this.#faceUp = up
        if (up) { clearTimeout(this.#faceTimer); this.#facePending = false }
        this.#placeFace()
        if (!up) void this.#show()
      }
      vm.addEventListener('change', changed)
      this.#offFace = () => vm.removeEventListener('change', changed)
      changed()
    }
    bind()
    if (!this.#offFace) ioc()?.whenReady?.('@hypercomb.social/ViewMode', bind)
  }

  /** Where the face stands, on the page: the card's frame aside only while
   *  the face is up, the bar at the bottom edge while it is up, and the offer
   *  of the face, by its own name, while the card is shown and no ask waits. */
  #placeFace(): void {
    if (this.#root) this.#root.dataset['face'] = this.#faceUp ? 'up' : this.#facePending ? 'asked' : ''
    if (this.#frame) this.#frame.hidden = this.#faceUp
    if (this.#faceButton) {
      this.#faceButton.hidden = !this.#face || this.#faceUp || this.#facePending
      this.#faceButton.textContent = this.#face ? faceName(this.#face) : ''
    }
  }

  /**
   * WHAT THE CARD'S PAGE DID WHEN IT LAST RAN: the errors it threw and what
   * it shows (history/frame-watch.ts). Called after a write: the write's
   * marker re-runs the card a moment later, so this waits for that run to
   * begin, gives it time to start, and then asks the frame. `reran` is false
   * when no run began in that time: the card does not carry what was
   * written, and the report is of the run before it. Null when there is no
   * card or it does not answer.
   */
  async pageReport(waits: { run?: number; settle?: number; answer?: number } = {}): Promise<(FrameReport & { readonly reran: boolean }) | null> {
    const frame = this.#frame
    if (!frame?.srcdoc) return null
    const pause = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
    const seen = this.#runs
    const until = Date.now() + (waits.run ?? RUN_WAIT_MS)
    while (this.#runs === seen && Date.now() < until) await pause(50)
    const settle = waits.settle ?? RUN_SETTLE_MS
    while (Date.now() - this.#ranAt < settle) await pause(50)
    const reran = this.#runs !== seen
    const report = await askFrame(frame, waits.answer ?? 1500)
    return report ? { ...report, reran } : null
  }

  /** A draft was written or ruled on: whether Publish owes the card its drafts. */
  async #recountDrafts(): Promise<void> {
    const life = this.#life
    const lineage = this.#record?.lineage
    if (!lineage || !this.#state?.layer) return
    const port = ioc()?.get?.<ManagedPublishLike>(MANAGED_PUBLISH_KEY)
    const owed = portCarriesDrafts(port)
      ? await draftsOwed(moduleDrafts(), lineage, undefined, undefined, portCarriesDependencyParts(port)).catch(() => false)
      : false
    if (life !== this.#life || owed === this.#draftsOwed) return
    this.#draftsOwed = owed
    this.#label()
  }

  /** THE CONVERSATION THE CHAT OPENS: the card's, of the revision in hand
   *  (site-replica replicaChatConvoId, assistant/chat-revisions.ts). */
  #chatConvo(): Promise<string> {
    return siteChatConvoId(this.#record?.lineage ?? '')
  }

  /** "Use it": the newer published card replaces the replica; the edits it
   *  replaces stay one step back in history. */
  async #takeNewer(): Promise<void> {
    const services = this.#services
    const site = this.#site()
    if (!services || !site?.head || this.#busy) return
    this.#busy = 'take'
    this.#label()
    const taken = await takePublished(services, { ...site, head: site.head }, doorWhere())
      .catch((error: unknown) => ({ ok: false as const, error: error instanceof Error ? error.message : '' }))
    this.#busy = ''
    if (!taken.ok) this.#flash(t('site-manage.take-failed', 'The newer card could not be taken. {reason}', { reason: taken.error }).trim())
    else this.#draftsHome = draftsHomeWords(taken.drafts)
    await this.#refresh()
  }

  /** PUBLISH: the owner's yes in the consent dialog, then the page's own
   *  publish port (its listed key) moves the site's root to this replica's head.
   *  The owner's code drafts go on the card first (site-drafts.ts), and the
   *  dialog says how many, that their text can be read on the host, and how
   *  many it takes off the card. They go on BEFORE the dialog: the port asks
   *  for the owner's own tap (navigator.userActivation), which lasts only a
   *  few seconds, so nothing may stand between the yes and the publish. A
   *  "Not yet" leaves them on the card here, unpublished, as any edit is. */
  async #publishNow(): Promise<void> {
    const record = this.#record
    const services = this.#services
    const port = ioc()?.get?.<ManagedPublishLike>(MANAGED_PUBLISH_KEY)
    if (!record || !services || !this.#state?.sig || !port || this.#busy) return
    // Drafts that came home here and settled are this device's to drop.
    const settled = (await readReceipt(services.store, record.lineage).catch(() => null))?.drafts ?? []
    // A port from before drafts travelled cannot upload their modules: the card stays as it is.
    const carries = portCarriesDrafts(port)
    // One from before dependency drafts travelled cannot send their bundles: the bee drafts still go.
    const dependencyParts = portCarriesDependencyParts(port)
    const provider = moduleDrafts()
    const plan = carries ? await planDrafts(provider, replicaRoute(record.lineage), undefined, undefined, settled, dependencyParts).catch(() => undefined) : undefined
    // The dialog tells what the card carries: drafts that cannot be read now
    // (the card may still carry a record a "Not yet" left on it) publish
    // nothing, rather than a card whose code goes out unannounced.
    const unread = (): void => this.#flash(t('site-manage.publish-drafts-unread', 'Nothing was published: the code drafts on this card could not be read just now. Try again in a moment.'))
    if (carries && typeof provider?.carry === 'function' && !plan) { unread(); return }
    const drafts = plan?.drafts ?? 0
    const dropped = plan?.dropped ?? 0
    // The head Publish publishes is the card's after its drafts are on it:
    // the very plan the dialog shows is the one written, never planned again.
    let sig = this.#state?.sig ?? ''
    try {
      if (carries) sig = (await carryDrafts({ history: services.history, committer: services.committer, drafts: provider, settled, dependencyParts, ...(plan ? { plan } : {}) }, record.lineage)) ?? sig
    } catch { unread(); return }
    const message = dropped
      ? (drafts ? 'site-manage.publish-confirm.drafts-off' : 'site-manage.publish-confirm.drafts-all-off')
      : drafts ? 'site-manage.publish-confirm.drafts' : 'site-manage.publish-confirm.message'
    const yes = await requestConfirm({
      title: 'site-manage.publish-confirm.title',
      message,
      messageParams: dropped ? { title: record.title, drafts, dropped, count: dropped } : drafts ? { title: record.title, drafts } : { title: record.title },
      confirmLabel: 'site-manage.publish',
      cancelLabel: 'site-manage.publish-confirm.cancel',
      danger: false,
    })
    if (!yes || this.#busy) return
    const before = this.#site()
    this.#busy = 'publish'
    this.#publishFailed = ''
    this.#label()
    let result: { ok: boolean; error?: string; head?: string }
    try {
      result = SIG_RE.test(sig) ? await port.publishRoot(record.lineage, sig) : { ok: false, error: '' }
    } catch (error) {
      result = { ok: false, error: error instanceof Error ? error.message : '' }
    }
    this.#busy = ''
    // Written but not yet shown: the index on the write host already names the
    // head (the port returns it); only the site door's view lags. That IS a
    // publish — recorded as one, so a reload never takes the old card back.
    const written = typeof result.head === 'string' && /^[0-9a-f]{64}$/.test(result.head)
    if (result.ok || written) {
      const live = written ? result.head! : sig
      if (before) await notePublished(services.store, before, live, sig, plan?.running ?? [])
      this.#liveHead = live
      this.#flash(result.ok
        ? t('site-manage.published', 'Your card is live.')
        : t('site-manage.published-catching-up', 'Published. The site will show it in a moment.'))
    } else {
      this.#publishFailed = t('site-manage.publish-failed', 'The publish did not complete. {reason}', { reason: result.error ?? '' }).trim()
      // Kept where a later look can find it, too.
      console.warn('[site-manage]', this.#publishFailed)
      this.#flash(this.#publishFailed)
    }
    await this.#refresh()
  }

  /** Take the offered package — exactly that signature, admitted by the gate
   *  the way every install is (the attester the installed package carries
   *  vouches for its publisher) — then start again on it. Its bytes come from
   *  the site's zone and from the hosts the offer was read from (the follow
   *  record's), as the Packages window takes an update: the zone may not carry
   *  the channel's newest root yet. */
  async #adopt(): Promise<void> {
    const sig = this.#offer
    const port = install()
    if (!sig || !port || this.#updating) return
    this.#updating = true
    this.#label()
    let failed = ''
    try {
      const outcome = await port.acquire(sig, updateSources(location.host))
      if (outcome.ok) { restartPage.run(); return }
      failed = outcome.error ?? ''
    } catch (error) {
      failed = error instanceof Error ? error.message : ''
    }
    this.#updating = false
    this.#label()
    this.#flash(t('site-manage.update-failed', 'The update did not complete. {reason}', { reason: failed }).trim())
  }

  /** Said over the card for a moment, then the card's own note comes back —
   *  its Try again included — unless the card has said something newer since. */
  #flash(said: string): void {
    const card = this.#cardNote
    this.#paint(said, card.retry)
    clearTimeout(this.#failTimer)
    this.#failTimer = window.setTimeout(() => {
      if (this.#cardNote === card) this.#paint(card.text, card.retry)
    }, UPDATE_FAILED_MS)
  }

  // THE CARD COVERS THE CANVAS, as a takeover view does: it holds `view:active`
  // in the owner-counted ModeRegistry, so the hive's own surfaces stand aside —
  // the empty-layer prompt ("No tiles yet"), the command line and the controls —
  // and only the card, its bar and the chat are here.
  //
  // A view that holds `view:active` owns the Back press too (navigation/
  // view-back.ts traps it while any view is up), so the card says what Back
  // means here: leave the page, as it did before it covered anything — one
  // step back through the browser's history. `exact`: the hive's lineage under
  // the card is not the way out.
  #cover(on: boolean): void {
    if (this.#covering === on) return
    this.#covering = on
    if (on) {
      const claim = (): void => { if (this.#covering) modes()?.enter('view:active', SITE_MANAGE_OWNER) }
      const owns = (): void => {
        if (!this.#covering || this.#offBack) return
        this.#offBack = gesture()?.register({ owner: SITE_MANAGE_OWNER, exact: true, back: () => { history.back() } }) ?? null
      }
      // The way out first, so no Back press can find the claim without it.
      owns()
      if (!this.#offBack) ioc()?.whenReady?.('@diamondcoreprocessor.com/BackGesture', owns)
      claim()
      if (!modes()) ioc()?.whenReady?.('@diamondcoreprocessor.com/ModeRegistry', claim)
      return
    }
    modes()?.exit('view:active', SITE_MANAGE_OWNER)
    this.#offBack?.()
    this.#offBack = null
  }

  /** Run the card: the hive's own tile at /<lineage> once it holds one (so an
   *  edit shows as it lands), the published head while it does not. */
  async #show(): Promise<void> {
    const record = this.#record
    const frame = this.#frame
    if (!record || !frame) return
    const ticket = ++this.#ticket
    // The tile's face is up: the card waits behind it, silent.
    if (this.#faceUp) {
      if (this.#cardNote.text || this.#cardNote.retry) this.#say('')
      return
    }
    const local = this.#state?.layer ?? null
    if (!local && !record.head) { this.#say(t('site-manage.nothing', 'Nothing is published here yet.')); return }
    // A re-run over a card already shown says nothing: the frame stays as it is
    // until the new one is ready.
    if (!frame.srcdoc) this.#say(t('site-manage.loading', 'Loading your card…'))
    let layer: FrameLayer | null = local as FrameLayer | null
    if (!layer && record.head) {
      const layerBytes = await this.#bytesOf(record.head)
      try { layer = layerBytes ? JSON.parse(new TextDecoder().decode(layerBytes)) as FrameLayer : null } catch { layer = null }
    }
    if (ticket !== this.#ticket) return
    if (!layer) { this.#say(t('site-manage.cold', 'Your card is not on this device yet.'), true); return }
    const framed = await versionFrame(layer, [record.lineage], this.#reader).catch(() => null)
    if (ticket !== this.#ticket) return
    if (!framed || framed.problem === 'cold' || !framed.doc) {
      this.#say(framed?.problem === 'no-page'
        ? t('site-manage.nothing', 'Nothing is published here yet.')
        : t('site-manage.cold', 'Your card is not on this device yet.'), framed?.problem !== 'no-page')
      return
    }
    // Only a card note that says something is cleared, so a passing flash
    // (published, a failed update) keeps its moment over a re-run.
    if (this.#cardNote.text || this.#cardNote.retry) this.#say('')
    if (frame.srcdoc !== framed.doc) frame.srcdoc = framed.doc
  }

  async #bytesOf(sig: string, localOnly = false): Promise<Uint8Array | null> {
    const kept = this.#bytes.get(sig)
    if (kept) return kept
    const asked = (localOnly ? 'here:' : 'any:') + sig
    if (this.#missing.has(asked)) return null
    const s = store()
    const blob = await (localOnly && s?.getResourceResolvedLocal ? s.getResourceResolvedLocal(sig) : s?.getResource(sig))?.catch(() => null)
    if (!blob) { this.#missing.add(asked); return null }
    if (blob.size > FRAME_MAX_ONE) return null
    const bytes = new Uint8Array(await blob.arrayBuffer())
    this.#bytes.set(sig, bytes)
    return bytes
  }

  #build(): void {
    if (this.#built) return
    this.#built = true
    const root = document.createElement('div')
    root.className = 'sm'
    this.#root = root

    const frame = this.#frame = document.createElement('iframe')
    frame.className = 'sm-frame'
    // The card runs with scripts only: an opaque origin, no storage, no way to
    // the parent or the hive, and (its document says so) no network.
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.setAttribute('referrerpolicy', 'no-referrer')
    frame.addEventListener('load', () => { this.#runs++; this.#ranAt = Date.now() })

    const bar = document.createElement('header')
    bar.className = 'sm-bar'
    const title = this.#title = document.createElement('span')
    title.className = 'sm-title'
    const chat = this.#chat = document.createElement('button')
    chat.type = 'button'
    chat.className = 'sm-btn sm-chat'
    // A command, never a state: transient, so it is not replayed to a late
    // listener. It opens on the card tile's own conversation, so the chat's
    // subject — and every change it makes — is the card; a conversation the
    // owner put away is not the one it opens (site-replica replicaChatConvoId).
    chat.addEventListener('click', () => {
      const lineage = this.#record?.lineage ?? ''
      if (!lineage) { EffectBus.emitTransient('chat:open', {}); return }
      void this.#chatConvo().then(convoId => EffectBus.emitTransient('chat:open', { convoId }))
    })
    const panel = this.#panel = new SiteRevisionsPanel({
      segments: () => this.#record ? replicaRoute(this.#record.lineage) : null,
      onState: () => this.#label(),
      // Another revision is live: a chat that is up moves to its conversation.
      onOpened: () => {
        if (!this.#chatOpen) return
        void this.#chatConvo().then(convoId => EffectBus.emitTransient('chat:open', { convoId }))
      },
    })
    const revisions = this.#revisions = document.createElement('button')
    revisions.type = 'button'
    revisions.className = 'sm-btn sm-revisions'
    revisions.hidden = true
    revisions.setAttribute('aria-haspopup', 'dialog')
    revisions.addEventListener('click', () => {
      panel.toggle()
      revisions.setAttribute('aria-expanded', String(panel.open))
    })
    const back = this.#back = document.createElement('a')
    back.className = 'sm-btn'
    back.href = LEAVE_HREF
    const update = this.#update = document.createElement('button')
    update.type = 'button'
    update.className = 'sm-btn sm-update'
    update.hidden = true
    update.addEventListener('click', () => { void this.#adopt() })
    const status = this.#status = document.createElement('span')
    status.className = 'sm-state'
    status.setAttribute('role', 'status')
    status.hidden = true
    const useNewer = this.#useNewer = document.createElement('button')
    useNewer.type = 'button'
    useNewer.className = 'sm-btn sm-use-newer'
    useNewer.hidden = true
    useNewer.addEventListener('click', () => { void this.#takeNewer() })
    const publish = this.#publish = document.createElement('button')
    publish.type = 'button'
    publish.className = 'sm-btn sm-publish'
    publish.hidden = true
    publish.addEventListener('click', () => { void this.#publishNow() })
    // The drafts a model wrote here wait for the owner's hand: this opens the
    // brood, where they are read, accepted or refused (site-code-review.ts).
    const review = codeReviewButton('sm-btn sm-code-review')
    // The tile's face, offered back by its own name while the card is shown.
    const face = this.#faceButton = document.createElement('button')
    face.type = 'button'
    face.className = 'sm-btn sm-face'
    face.hidden = true
    face.addEventListener('click', () => this.#openFace())
    bar.append(title, status, face, revisions, review.element, useNewer, publish, update, chat, back)

    const note = this.#note = document.createElement('div')
    note.className = 'sm-note'
    note.setAttribute('role', 'status')
    const retry = this.#retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'sm-btn'
    retry.hidden = true
    retry.addEventListener('click', () => { this.#missing.clear(); void this.#show() })
    note.append(document.createElement('span'), retry)

    root.append(frame, bar, note, panel.element)
    this.replaceChildren(root)
    this.#label()
    const words = ioc()?.get?.<EventTarget>(I18N_IOC_KEY)
    words?.addEventListener?.('change', () => this.#label())
    // The publish port may arrive after the card: Publish shows when it does.
    if (!ioc()?.get?.(MANAGED_PUBLISH_KEY)) ioc()?.whenReady?.(MANAGED_PUBLISH_KEY, () => this.#label())
  }

  /** The bar's words, in the person's language. */
  #label(): void {
    const record = this.#record
    if (this.#title && record) this.#title.textContent = t('site-manage.managing', 'Managing {title}', { title: record.title })
    if (this.#chat) this.#chat.textContent = t('site-manage.chat', 'Chat')
    if (this.#back) this.#back.textContent = t('site-manage.back', 'Back to the site')
    if (this.#retry) this.#retry.textContent = t('site-manage.retry', 'Try again')
    if (this.#faceButton && this.#face) this.#faceButton.textContent = faceName(this.#face)
    if (this.#update) {
      this.#update.hidden = !this.#offer
      this.#update.disabled = this.#updating
      this.#update.textContent = this.#updating ? t('site-manage.updating', 'Updating…') : t('site-manage.update', 'Update')
    }
    const state = this.#state
    if (this.#status) {
      // One line: why the card is not here, else a newer card waiting, else
      // changes the site does not have yet — and, when a publish of them did
      // not complete, why, until the next one.
      const said = this.#refused
        || (state?.newer ? t('site-manage.newer', 'A newer card is published.') : '')
        || (state?.unpublished || this.#draftsOwed ? this.#publishFailed || t('site-manage.unpublished', 'Unpublished changes') : '')
        || this.#draftsHome
      this.#status.textContent = said
      this.#status.hidden = !said
    }
    if (this.#useNewer) {
      this.#useNewer.hidden = !state?.newer
      this.#useNewer.disabled = this.#busy !== ''
      this.#useNewer.textContent = this.#busy === 'take' ? t('site-manage.taking', 'Taking it…') : t('site-manage.use-newer', 'Use it')
    }
    if (this.#publish) {
      const port = ioc()?.get?.<ManagedPublishLike>(MANAGED_PUBLISH_KEY)
      this.#publish.hidden = !(state?.unpublished || (this.#draftsOwed && !!state?.sig)) || typeof port?.publishRoot !== 'function'
      this.#publish.disabled = this.#busy !== ''
      this.#publish.textContent = this.#busy === 'publish' ? t('site-manage.publishing', 'Publishing…') : t('site-manage.publish', 'Publish')
    }
    if (this.#revisions) {
      // Only once the card is this page's own tile: there is nothing to save
      // a revision of before that.
      this.#revisions.hidden = !state?.layer
      this.#revisions.textContent = revisionButtonWords(this.#panel?.state ?? null)
      this.#revisions.title = t('site-revisions.title', 'Revisions of this card')
    }
    this.#frame?.setAttribute('title', record?.title ?? '')
  }

  /** The card's own state, said in the note. */
  #say(text: string, offerRetry = false): void {
    this.#cardNote = { text, retry: offerRetry }
    this.#paint(text, offerRetry)
  }

  #paint(text: string, offerRetry: boolean): void {
    if (!this.#note) return
    ;(this.#note.firstChild as HTMLElement).textContent = text
    this.#note.hidden = !text
    if (this.#retry) this.#retry.hidden = !offerRetry
  }
}

// The card fills the screen under everything the hive draws for you (the chat
// stacks at 100001 and above), with the bar over its top edge.
function ensureStyles(): void {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  const T = SITE_MANAGE_SURFACE
  style.textContent = `
${T} { display: contents; }
${T} [hidden] { display: none !important; }
${T} .sm-code-review { color: rgb(201, 162, 39); }
${T} .sm-frame { position: fixed; inset: 0; width: 100%; height: 100%; border: 0; z-index: 99990; background: #050505; }
${T} .sm-bar {
  position: fixed; top: 0; left: 0; right: 0; z-index: 99991; display: flex; align-items: center; gap: 0.6rem;
  padding: 0.35rem 0.75rem; background: rgba(8, 10, 13, 0.82); color: #e8e8ea;
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  font: 500 0.78rem/1.4 var(--hc-mono, ui-monospace, monospace); border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}
${T} .sm-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #c8975a; }
${T} .sm-btn {
  flex-shrink: 0; padding: 0.25rem 0.7rem; border-radius: 4px; border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.06); color: #e8e8ea; font: inherit; cursor: pointer; text-decoration: none;
}
${T} .sm-btn:hover { background: rgba(255, 255, 255, 0.14); }
${T} .sm-chat, ${T} .sm-face { border-color: rgba(200, 151, 90, 0.6); }
${T} .sm-update { border-color: rgba(120, 200, 140, 0.7); color: #bfe8c8; }
${T} .sm-publish { border-color: rgba(120, 200, 140, 0.7); color: #bfe8c8; }
${T} .sm-state { flex-shrink: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #e3c48f; }
${T} .sm-btn:disabled { opacity: 0.6; cursor: progress; }
${T} .sm-note {
  position: fixed; left: 50%; top: 3.2rem; transform: translateX(-50%); z-index: 99991; display: flex; align-items: center;
  gap: 0.6rem; padding: 0.45rem 0.8rem; border-radius: 4px; background: rgba(0, 0, 0, 0.78); color: #ddd;
  font: 0.8rem/1.4 system-ui, sans-serif;
}
${T} .sm[data-face="up"] .sm-bar {
  top: auto; bottom: 0; border-bottom: 0; padding-bottom: calc(0.35rem + env(safe-area-inset-bottom, 0px));
}
${T} .sm[data-face="up"] .sm-note { top: auto; bottom: 3.2rem; }
`
  document.head.appendChild(style)
}
