// celebration/celebration-waiting.ts
//
// PAGES THAT WAIT FOR A KEEPER (jwize 2026-12-24: "We can send a link as an
// invite to post information and then share our view which is dependent on the
// host to moderate and then therefor make live").
//
// The link is the address of the celebration's own published page. Whoever
// opens it may write a page and send it; it goes sealed to the waiting list
// of THAT door's keeper (pools/waiting-seal.ts), who alone reads it, and it is
// live only once they keep it and offer it (celebration-pool.ts). Each family
// host has its own door and its own list: a page is approved by the keeper
// whose door it came through, and the other keepers back it up.
//
// A celebration's list is named in its keeper's index under a key of its own,
// `celebration:desk:<id>`, so one keeper may hold several celebrations.
//
// WORDS ONLY from a visitor. A page that names a picture is refused on the
// way in: a visitor cannot upload one (the host keeps bytes for its own
// people), and must not be able to make a keeper's hive fetch one.
//
// A VISITOR'S PAGES ARE HELD ON THEIR DEVICE, in the browser's own database
// for this address: each with the key drawn for it, the only thing that can
// change it or take it back. Where the browser keeps no database (a private
// window) they last for the visit.

import {
  followWaitingHost, readWaitingList, setHostSeen, setWaitingAi, setWaitingOne, stopWaiting, takeWaiting,
  type WaitingDone, type WaitingHost, type WaitingListRead, type WaitingOne, type WaitingOwnerPlace,
} from '../pools/waiting-owner.js'
import type { WaitingKind } from '../pools/waiting-seal.js'
import { waitingSender, type SendOutcome, type SentStanding, type TakeBackOutcome, type WaitingSender, type WaitingSent } from '../pools/waiting-send.js'
import {
  CELEBRATION_LIMITS, pageFits, pageTitle, parseCelebrationPage,
  type CelebrationDocument, type CelebrationPage, type CelebrationTemplate,
} from './celebration-document.js'
import { CELEBRATION_WAITING_MEANING } from './celebration-kinds.js'
import { keepPageTile, sharePages, type CelebrationHive } from './celebration-store.js'

/** The mark of a celebration's desk document. */
const CELEBRATION_DESK = 'celebration:desk'

export const CELEBRATION_WAITING: WaitingKind = Object.freeze({
  desk: CELEBRATION_DESK, meaning: CELEBRATION_WAITING_MEANING, openBytes: CELEBRATION_LIMITS.pageBytes,
})

/** The key of a keeper's index that names one celebration's waiting list. */
export const celebrationDeskRoot = (id: string): string => `${CELEBRATION_DESK}:${id}`

/** A page a visitor wrote, as a waiting list carries it and a keeper opens it. */
export interface WaitingPage { readonly sig: string; readonly bytes: Uint8Array; readonly page: CelebrationPage }

const utf8 = new TextEncoder()

/** A page of this celebration that fits one of its templates and names no picture; null for anything else. */
export async function waitingPageOf(content: string, celebration: Pick<CelebrationDocument, 'id'>, templates: readonly CelebrationTemplate[]): Promise<WaitingPage | null> {
  const read = await parseCelebrationPage(utf8.encode(content))
  if (!read.ok || read.page.of !== celebration.id || read.page.pictures) return null
  return templates.some(template => pageFits(read.page, template)) ? { sig: read.sig, bytes: read.bytes, page: read.page } : null
}

// ── the keeper's side ───────────────────────────────────────────────────────

export type CelebrationWaitingRead = WaitingListRead<WaitingPage>
export type CelebrationWaitingOne = WaitingOne<WaitingPage>

/** One celebration's list, as the shared waiting list is told it. */
export const celebrationWaitingPlace = (
  route: readonly string[], celebration: Pick<CelebrationDocument, 'id'>,
  templates: readonly { readonly sig: string; readonly bytes: Uint8Array; readonly template: CelebrationTemplate }[],
): WaitingOwnerPlace<WaitingPage> => ({
  kind: CELEBRATION_WAITING,
  root: celebrationDeskRoot(celebration.id),
  route,
  parse: content => waitingPageOf(content, celebration, templates.map(one => one.template)),
  template: async () => templates[0] ? { sig: templates[0].sig, bytes: templates[0].bytes } : null,
})

export const readCelebrationWaiting = (place: WaitingOwnerPlace<WaitingPage>): Promise<CelebrationWaitingRead> => readWaitingList(place)
export const takeCelebrationPages = (place: WaitingOwnerPlace<WaitingPage>, title: string): Promise<WaitingDone> => takeWaiting(place, title)
export const stopCelebrationPages = (place: WaitingOwnerPlace<WaitingPage>): Promise<WaitingDone> => stopWaiting(place)
/** Let the invite link open the host's AI chat, or no more. */
export const letCelebrationAsk = (place: WaitingOwnerPlace<WaitingPage>, on: boolean): Promise<WaitingDone> => setWaitingAi(place, on)
/** Somebody replied with a host of their own: follow it, once it says it is theirs; or take the reply off the list. */
export const followCelebrationReply = (place: WaitingOwnerPlace<WaitingPage>, one: WaitingHost): ReturnType<typeof followWaitingHost> => followWaitingHost(place, one)
export const leaveCelebrationReply = (place: WaitingOwnerPlace<WaitingPage>, one: WaitingHost): Promise<WaitingDone> => setHostSeen(place, one)
/** Take one off the list without keeping it, or put it back on. */
export const setCelebrationWaiting = (place: WaitingOwnerPlace<WaitingPage>, one: CelebrationWaitingOne, waits: boolean): Promise<WaitingDone> =>
  setWaitingOne(place, one.row, waits)

/** `kept`: it is a tile of the keeper's now, and is not shared yet. */
export type WaitingPublished = { readonly ok: true } | { readonly ok: false; readonly kept: boolean; readonly reason: string }

/**
 * Approve one: keep it as a tile under the celebration, by the bytes its
 * writer sent and so under its writer's own signature, light it and publish,
 * then take it off the list. Each step finds the one before it done, so a
 * press that stopped half way is finished by the next.
 */
export async function publishWaitingPage(
  place: WaitingOwnerPlace<WaitingPage>, one: CelebrationWaitingOne, templates: readonly CelebrationTemplate[],
  options: { readonly hive?: CelebrationHive | null; readonly share?: typeof sharePages; readonly locale?: string } = {},
): Promise<WaitingPublished> {
  const title = pageTitle(one.said.page, templates.find(template => template.meaning === one.said.page.meaning))
  const kept = await keepPageTile(place.route, one.said, { title, ...(options.locale ? { locale: options.locale } : {}) }, ...(options.hive === undefined ? [] : [options.hive]))
  if (!kept.ok) return { ok: false, kept: false, reason: '' }
  const shared = await (options.share ?? sharePages)([kept.segments])
  if (!shared.ok) return { ok: false, kept: true, reason: shared.reason }
  const off = await setWaitingOne(place, one.row, false)
  return off.ok ? { ok: true } : { ok: false, kept: true, reason: off.reason }
}

// ── the visitor's side ──────────────────────────────────────────────────────

export type { SendOutcome, SentStanding, TakeBackOutcome }

/** One page a visitor wrote, as their device holds it. */
export interface VisitorPage {
  /** The page's signature: its name here and, once approved, on the host. */
  readonly sig: string
  /** The celebration it is for. */
  readonly of: string
  readonly bytes: Uint8Array
  /** When it was written here, milliseconds. */
  readonly at: number
  readonly sent?: WaitingSent | undefined
}

const DATABASE = 'hc-celebration-pages'
const TABLE = 'pages'

let database: Promise<IDBDatabase | null> | null = null
const opened = (): Promise<IDBDatabase | null> => database ??= new Promise(done => {
  try {
    const asked = indexedDB.open(DATABASE, 1)
    asked.onupgradeneeded = () => { asked.result.createObjectStore(TABLE, { keyPath: 'sig' }) }
    asked.onsuccess = () => done(asked.result)
    asked.onerror = () => done(null)
    asked.onblocked = () => done(null)
  } catch { done(null) }
})

async function run<T>(mode: IDBTransactionMode, act: (table: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const from = await opened()
  if (!from) return null
  return new Promise(done => {
    try {
      const work = from.transaction(TABLE, mode)
      const asked = act(work.objectStore(TABLE))
      work.oncomplete = () => done(asked.result)
      work.onerror = work.onabort = () => done(null)
    } catch { done(null) }
  })
}

// What the database could not keep is held for the visit.
const visit = new Map<string, VisitorPage>()

export const visitorPages = {
  /** The visitor's pages for one celebration, newest first. */
  async list(of: string): Promise<VisitorPage[]> {
    const held = await run<VisitorPage[]>('readonly', table => table.getAll())
    const all = new Map<string, VisitorPage>([...(held ?? []).map(row => [row.sig, row] as const), ...visit])
    return [...all.values()].filter(row => row.of === of && ArrayBuffer.isView(row.bytes)).sort((a, b) => b.at - a.at)
  },
  /** Hold a page, or hold it again with how it was sent. `lasting` false: only for this visit. */
  async put(page: VisitorPage): Promise<{ readonly lasting: boolean }> {
    visit.set(page.sig, page)
    return { lasting: await run('readwrite', table => table.put(page)) !== null }
  },
  async remove(sig: string): Promise<void> {
    visit.delete(sig)
    await run('readwrite', table => table.delete(sig))
  },
}

/** A celebration's door, as a visitor's page sends to it. What the public sees of a member is the same on every one. */
export const celebrationSender = (id: string): WaitingSender =>
  waitingSender({ kind: CELEBRATION_WAITING, root: celebrationDeskRoot(id), plain: { name: 'Visitor', title: 'A page' } })
