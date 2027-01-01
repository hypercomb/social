// celebration/celebration-room.ts
//
// THE CELEBRATION, AS THE JOURNAL'S PAGES SEE A ROOM. The view a celebration
// is read and written in is the Cigar Journal's own strip of pages
// (revolucionstyle.com/decor/scene/pages/journal-pages.ts), not a second one
// that looks like it (jwize 2026-12-24: "very similar to the Cigar Journal
// app because you're just adding types of resources that show up in some sort
// of view"; 2026-12-18: the same artifact in many places, another only where
// it is different). The strip asks a room for everything it shows
// (`PagesRoom`), and this is that room. What a celebration adds is only:
//
//   ITS TYPES OF PAGE   the celebration's templates, each a thing the strip
//                       offers, with its parts (celebration-entry.ts)
//   WHERE A PAGE LIVES  a tile under the celebration's own, holding the
//                       page's bytes under the page's signature
//                       (celebration-store.ts); for a visitor, their device,
//                       until it is sent to the door's keeper
//   WHOSE PAGES         "mine" is what this hive keeps; "all" is what every
//                       host this participant follows offers for this
//                       celebration (celebration-pool.ts)
//   WHAT WAITS          the pages visitors sent to this keeper's page, which
//                       the keeper publishes or declines (celebration-waiting.ts)
//
// The Chat and the App that add to a page are the strip's, so whatever they
// become there (the one chat every app shares) they become here.
//
// A PAGE IS KEPT WHEN ITS WORDS ARE ONE. Until they hold every part its type
// asks, they are a draft in this room and nothing is written; from then on
// each change is kept in the same place. Nothing here draws.

import type {
  PagesChoice, PagesDone, PagesFollowing, PagesEntries, PagesEntry, PagesIndex, PagesKept, PagesOther, PagesRead, PagesRoom, PagesSends, PagesThing,
  PagesWaiting, PagesWaitingEntry,
} from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import type { WritingAid } from '../revolucionstyle.com/decor/scene/writing/writing-aids.js'
import {
  makeCelebrationPage, newPageSalt, parseCelebrationPage,
  type CelebrationDocument, type CelebrationPage, type CelebrationTemplate,
} from './celebration-document.js'
import {
  SIGNING_FIELD, entryCaret, entryChoose, entryKinds, entryOpening, entryRead, entryThings, entryTitle, entryWords,
  type EntryThing, type EntryType,
} from './celebration-entry.js'
import type { ListedPage } from './celebration-list.js'
import type { SharedPage } from './celebration-pool.js'
import {
  celebrationPageTiles, changePageTile, heldBlob, keepPageTile, keepPicture, liveCelebrationHive, pageLit, readCelebrationTile,
  removePageTile, restorePageTile, unsharePage,
  type CelebrationHive, type PageGone, type sharePages,
} from './celebration-store.js'
import {
  letCelebrationAsk, publishWaitingPage, readCelebrationWaiting, setCelebrationWaiting, stopCelebrationPages, takeCelebrationPages, visitorPages,
  type CelebrationWaitingOne, type VisitorPage, type celebrationWaitingPlace,
} from './celebration-waiting.js'
import type { WaitingSender } from '../pools/waiting-send.js'
import type { InterviewOption } from '../interview/interview-options.js'
import type { pagesReader } from '../revolucionstyle.com/decor/scene/pages/pages-hear.js'

/** The thing that puts a picture on the page. It tells nothing in words. */
export const PICTURE_THING = 'photograph'

type Made = { readonly sig: string; readonly bytes: Uint8Array; readonly page: CelebrationPage }
type Sent = VisitorPage['sent']

export interface CelebrationRoomOptions {
  /** Where the strip is laid. */
  readonly host: HTMLElement
  /** The celebration's own tile. */
  readonly route: readonly string[]
  readonly celebration: Pick<CelebrationDocument, 'id' | 'title'>
  /** The celebration's templates, each with what its parts are called. */
  readonly types: readonly EntryType[]
  /** What a thing is called, in the reader's language. */
  called(thing: EntryThing | typeof PICTURE_THING): string
  /** A visitor on a published page: nothing is kept in a hive, and a page goes to the door's keeper. */
  readonly reads: boolean
  /** Whether a page may be written here now: always for a keeper; for a visitor, while the door takes pages. */
  readonly writes: boolean
  /** What every host this participant follows offers for this celebration. */
  shared(): Promise<readonly SharedPage[]>
  ownHost(): Promise<string>
  /** A picture this hive does not hold, from one of the hosts that offer its page. */
  fetched(sig: string, hosts: readonly string[]): Promise<Blob | null>
  /** Put the pen to the page. */
  edit(opening: string, caret: number): void
  /** A picture chosen from the device; null where none was. */
  pick(): Promise<Blob | null>
  readonly waiting?: PagesWaiting<CelebrationWaitingEntry> | undefined
  /** Whom the keeper follows, and who follows them; none for a visitor. */
  readonly following?: PagesFollowing | undefined
  /** All entries opens on a list of them: given what a page is by its signature, it draws them. Absent, they are only swiped through. */
  list?(about: (sig: string) => ListedPage | null): PagesIndex
  /** The door a visitor's page is sent to. */
  readonly sender?: WaitingSender | undefined
  /** What reads what is typed in the chat; null where nothing does. */
  readonly reader?: ReturnType<typeof pagesReader> | undefined
  /** A keeper's way to share a page they wrote, and why nothing can be shared from here ('' where it can). */
  readonly share?: typeof sharePages | undefined
  cannot?(): string
  readonly locale?: string
  /** Open on this page of the keeper's. */
  readonly reveal?: readonly string[] | undefined
  readonly hive?: CelebrationHive | null
}

interface Draft {
  /** The tile it is kept on; for a visitor, never. */
  route: readonly string[] | null
  words: string
  pictures: readonly string[]
  /** Whole seconds, set when it first became a page, and then its own for good. */
  when: number
  salt: string
  /** What is kept, by signature; '' while it is only a draft. */
  sig: string
  bytes: Uint8Array | null
  sent?: Sent
  /** The signature it was last known to be shared as, by a keeper. */
  shared?: string
}

type Gone = { readonly keeper: PageGone } | { readonly visitor: VisitorPage; readonly left?: boolean }

const SIGNING: EntryThing = { name: SIGNING_FIELD, ways: [], names: true, field: SIGNING_FIELD, meaning: null }
const blank = (): Draft => ({ route: null, words: '', pictures: [], when: 0, salt: '', sig: '', bytes: null })
const same = (a: readonly string[] | null, b: readonly string[]): boolean => !!a && a.length === b.length && a.every((part, at) => part === b[at])
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

export interface CelebrationRoom extends PagesRoom {
  readonly entries: PagesEntries<Gone>
  /** Everything asked to be kept has been, or was not a page. */
  settled(): Promise<void>
  /** What this hive keeps changed from outside the pages (shared, backed up): the list is read again. */
  changed(): void
}

export function celebrationRoom(o: CelebrationRoomOptions): CelebrationRoom {
  const hive = (): CelebrationHive | null => o.hive === undefined ? liveCelebrationHive() : o.hive
  const locale = o.locale ?? 'en'
  let draft = blank()
  let lasting = true
  // The page asked for by its own tile is shown first; after that the strip is as it always is.
  let first = !!o.reveal
  const watchers = new Set<() => void>()
  const makers = new Set<() => void>()
  let turn: Promise<unknown> = Promise.resolve()

  // Every page read so far, by its signature: what a list says of one beyond its name.
  const known = new Map<string, { readonly page: CelebrationPage; readonly hosts: readonly string[] }>()
  const about = (sig: string): ListedPage | null => {
    const held = known.get(sig)
    const type = held && o.types.find(one => one.template.meaning === held.page.meaning)
    if (!held || !type) return null
    const body = type.template.order.find(field => field !== SIGNING_FIELD) ?? ''
    const picture = held.page.pictures?.[0]
    return {
      kind: type.ways[body]?.[0] ?? '', says: String(held.page.values[body] ?? ''),
      ...(picture ? { picture, hosts: held.hosts } : {}),
    }
  }

  const things = (): EntryThing[] => entryThings(draft.words, o.types, [o.called(SIGNING)])
  const told = (): void => {
    for (const tell of [...watchers]) tell()
  }

  /** The draft as a page, where its words are one. */
  async function made(now: Draft): Promise<Made | null> {
    const read = entryRead(now.words, o.types)
    if (!read || read.lacks.length) return null
    if (!now.when) { now.when = Math.floor(Date.now() / 1000); now.salt = newPageSalt() }
    const page = await makeCelebrationPage({
      of: o.celebration.id, meaning: read.type.template.meaning, values: read.values, when: now.when, salt: now.salt,
      ...(now.pictures.length ? { pictures: [...now.pictures] } : {}),
    })
    return page.ok ? { sig: page.sig, bytes: page.bytes, page: page.page } : null
  }

  async function keepNow(now: Draft): Promise<void> {
    const page = await made(now)
    // Not a page yet, or no longer one: what was kept before stays as it was.
    if (!page || page.sig === now.sig) return
    if (o.reads) {
      const before = now.sig
      const put = await visitorPages.put({ sig: page.sig, of: o.celebration.id, bytes: page.bytes, at: now.when * 1000, ...(now.sent ? { sent: now.sent } : {}) })
      lasting = put.lasting
      if (before) await visitorPages.remove(before)
      now.sig = page.sig; now.bytes = page.bytes
      if (!before) for (const tell of [...makers]) tell()
      return
    }
    const title = entryTitle(page.page, o.types)
    const kept = now.route
      ? await changePageTile(now.route, page, { title, locale }, hive())
      : await keepPageTile(o.route, page, { title, locale }, hive())
    if (!kept.ok) return
    const fresh = !now.route
    now.route = kept.segments; now.sig = page.sig; now.bytes = page.bytes
    if (fresh) for (const tell of [...makers]) tell()
  }

  /** Keep what is on the page, after whatever was asked before it. */
  const keep = (): void => {
    const now = draft
    turn = turn.then(() => keepNow(now)).catch(() => undefined)
  }

  const read = (page: CelebrationPage, picture: (sig: string) => Promise<Blob | null>): PagesRead =>
    ({ words: entryWords(page, o.types), marks: null, pictures: page.pictures ?? [], picture })

  const visitorRow = async (sig: string): Promise<VisitorPage | undefined> => (await visitorPages.list(o.celebration.id)).find(row => row.sig === sig)

  const entries: PagesEntries<Gone> = {
    async list(): Promise<PagesEntry[]> {
      await turn
      if (o.reads) {
        const rows = await visitorPages.list(o.celebration.id)
        const out: PagesEntry[] = []
        for (const row of rows) {
          const parsed = await parseCelebrationPage(row.bytes, row.sig)
          if (!parsed.ok) continue
          if (!known.has(row.sig)) known.set(row.sig, { page: parsed.page, hosts: [] })
          const standing = row.sent && o.sender ? await o.sender.standing(row.sent, row.sig) : null
          out.push({
            entry: [row.sig], title: entryTitle(parsed.page, o.types), when: parsed.page.when, posted: false,
            open: row.sig === draft.sig, sig: row.sig, ...(standing ? { sent: standing } : {}),
          })
        }
        return out
      }
      const { pages } = await celebrationPageTiles(o.route, o.celebration.id, hive())
      for (const tile of pages) if (!known.has(tile.sig)) known.set(tile.sig, { page: tile.page, hosts: [] })
      return pages.map(tile => ({
        entry: tile.segments, title: entryTitle(tile.page, o.types), when: tile.page.when, posted: tile.lit,
        open: same(draft.route, tile.segments), sig: tile.sig,
      }))
    },

    async read(entry): Promise<PagesRead | null> {
      if (o.reads) {
        const row = await visitorRow(entry[0] ?? '')
        const parsed = row ? await parseCelebrationPage(row.bytes, row.sig) : null
        return parsed?.ok ? read(parsed.page, async () => null) : null
      }
      const tile = await readCelebrationTile(entry, hive())
      return tile.state === 'page' ? read(tile.page, sig => heldBlob(sig, hive())) : null
    },

    made(change): () => void {
      makers.add(change)
      return () => { makers.delete(change) }
    },

    async open(entry): Promise<void> {
      await turn
      let next = blank()
      if (entry && o.reads) {
        const row = await visitorRow(entry[0] ?? '')
        const parsed = row ? await parseCelebrationPage(row.bytes, row.sig) : null
        if (row && parsed?.ok) {
          next = { route: null, words: entryWords(parsed.page, o.types), pictures: [], when: parsed.page.when, salt: parsed.page.salt, sig: row.sig, bytes: row.bytes, ...(row.sent ? { sent: row.sent } : {}) }
        }
      } else if (entry) {
        const tile = await readCelebrationTile(entry, hive())
        if (tile.state === 'page') {
          next = { route: [...entry], words: entryWords(tile.page, o.types), pictures: tile.page.pictures ?? [], when: tile.page.when, salt: tile.page.salt, sig: tile.sig, bytes: tile.bytes }
        }
      }
      draft = next
      told()
    },

    async remove(entry): Promise<Gone | null> {
      await turn
      if (o.reads) {
        const row = await visitorRow(entry[0] ?? '')
        if (!row) return null
        const back = row.sent && o.sender ? await o.sender.takeBack(row.sent) : 'back'
        if (back === 'unreached') return null
        await visitorPages.remove(row.sig)
        if (draft.sig === row.sig) { draft = blank(); told() }
        return { visitor: row, ...(back === 'left' ? { left: true } : {}) }
      }
      // Shared, it is taken back from everyone first: a tile gone while its page is still offered would be a page nobody can take down.
      if (pageLit(entry) && !(await unsharePage(entry)).ok) return null
      const gone = await removePageTile(entry, hive())
      if (!gone) return null
      if (same(draft.route, entry)) { draft = blank(); told() }
      return { keeper: gone }
    },

    async restore(gone): Promise<boolean> {
      if ('keeper' in gone) return restorePageTile(gone.keeper)
      // Back on the device as it was written; what was sent was taken back, so it is not sent.
      const { sent: _sent, ...row } = gone.visitor
      lasting = (await visitorPages.put(row)).lasting
      return true
    },

    stays: () => o.reads ? (lasting ? 'device' : 'visit') : 'hive',
  }

  /** The things the words still lack before they are a page; none while nothing is written. */
  const lacks = (): string[] => {
    const read = draft.words.trim() ? entryRead(draft.words, o.types) : null
    if (!read?.lacks.length) return []
    return things().filter(thing => read.lacks.includes(thing.field) && (!thing.meaning || thing.meaning === read.type.template.meaning)).map(thing => thing.name)
  }

  // What the hosts offer, read once for where a shared page stands.
  let offered: Promise<readonly SharedPage[]> | null = null
  /** How a keeper's page stands with everyone else: not shared, shared as it is, or changed since. */
  async function sharedAs(now: Draft): Promise<'waiting' | 'changed' | null> {
    if (!now.route || !pageLit(now.route)) return null
    if (now.shared === now.sig) return 'waiting'
    if (now.shared) return 'changed'
    const all = await (offered ??= o.shared().catch(() => []))
    const same = all.filter(one => one.page.salt === now.salt && one.page.when === now.when)
    now.shared = same.length && !same.some(one => one.sig === now.sig) ? same[0]!.sig : now.sig
    return now.shared === now.sig ? 'waiting' : 'changed'
  }

  // A keeper finishes a page as a visitor does, by the same row and the same press: a visitor's goes to the family, a keeper's to everyone.
  const shares: PagesSends | undefined = !o.reads && o.writes && o.share ? {
    async at() {
      await turn
      const now = draft
      if (!now.sig || lacks().length) return null
      return { host: await o.ownHost().catch(() => ''), standing: await sharedAs(now) }
    },
    async send() {
      await turn
      const now = draft
      if (!now.sig || !now.route) return 'unreached'
      if (o.cannot?.()) return 'closed'
      if (!(await o.share!([now.route])).ok) return 'unreached'
      now.shared = now.sig
      return 'sent'
    },
  } : undefined

  const sends: PagesSends | undefined = shares ?? (o.reads && o.sender ? {
    async at() {
      await turn
      const host = await o.sender!.takes()
      if (!host || !draft.sig || lacks().length) return null
      return { host: host.replace(/^https?:\/\//, ''), standing: await o.sender!.standing(draft.sent, draft.sig) }
    },
    async send() {
      await turn
      const now = draft
      if (!now.sig || !now.bytes) return 'unreached'
      const done = await o.sender!.send(async () => ({ sig: now.sig, content: text(now.bytes!) }), now.sent)
      if (done.outcome === 'sent' && done.sent) {
        now.sent = done.sent
        lasting = (await visitorPages.put({ sig: now.sig, of: o.celebration.id, bytes: now.bytes, at: now.when * 1000, sent: done.sent })).lasting
      }
      return done.outcome
    },
    link: () => o.sender!.link(),
  } : undefined)

  const choicesOf = (thing: EntryThing): PagesChoice[] => {
    const type = o.types.find(one => one.template.meaning === thing.meaning)
    const field = type?.template.fields[thing.field]
    return field && 'choices' in field ? field.choices.map(label => ({ label })) : []
  }

  const ready: Promise<void> = o.reveal ? entries.open(o.reveal).catch(() => undefined) : Promise.resolve()
  // Shown once: from the next breath on, a new page is a new page.
  if (o.reveal) void ready.then(() => setTimeout(() => { first = false }, 0))

  const room: CelebrationRoom = {
    host: o.host,
    ready,
    writes: o.writes,
    // The celebration's own head, over the strip, is the way out.
    leaves: false,
    entries,
    sends,
    lacks,
    ...(o.reader ? {
      reads: async () => (await o.reader)?.by() ?? '',
      hear: async (typed: string, asks: readonly InterviewOption[], _words: string, asked: string) =>
        (await o.reader)?.read(typed, draft.words, things(), asks, asked, o.locale ?? 'en') ?? null,
      hearsByLink: async () => !!(await o.reader)?.byLink,
    } : {}),
    waiting: o.waiting,
    following: o.following,
    ...(o.list ? { index: o.list(about) } : {}),
    settled: async () => { await turn },
    changed: () => { for (const tell of [...makers]) tell() },

    kinds: () => entryKinds(o.types),

    things(): PagesThing[] {
      const list: PagesThing[] = things().map(thing => ({
        name: thing.name, ways: thing.ways, ...(thing.names ? { names: true } : {}),
        called: o.called(thing), tells: true, choices: async () => choicesOf(thing),
      }))
      // A visitor's page is words: a picture is not sent.
      if (!o.reads) list.push({ name: PICTURE_THING, ways: [], called: o.called(PICTURE_THING), tells: false, choices: async () => [] })
      return list
    },

    aids(): WritingAid[] {
      return things().map(thing => ({
        name: thing.name, part: thing.ways[0] ?? thing.field, label: o.called(thing), ...(thing.names ? { names: true } : {}),
        choices: () => choicesOf(thing).map(choice => choice.label),
      }))
    },

    words: () => draft.words,

    kept(): PagesKept {
      return { marks: null, pictures: { name: PICTURE_THING, sigs: draft.pictures }, said: new Set(draft.pictures.length ? [PICTURE_THING] : []) }
    },

    picture: sig => heldBlob(sig, hive()),

    watch(change): () => void {
      watchers.add(change)
      return () => { watchers.delete(change) }
    },

    takeOff(sig): void {
      if (!draft.pictures.includes(sig)) return
      draft.pictures = draft.pictures.filter(one => one !== sig)
      told()
      keep()
    },

    write(words): void {
      if (!o.writes || words === draft.words) return
      draft.words = words
      told()
      keep()
    },

    open(name): void {
      if (!o.writes) return
      if (name === PICTURE_THING) {
        const now = draft
        void o.pick().then(async file => {
          const sig = file ? await keepPicture(file, hive()) : null
          if (!sig || now !== draft || now.pictures.includes(sig)) return
          now.pictures = [...now.pictures, sig]
          told()
          keep()
        }).catch(() => undefined)
        return
      }
      const all = things()
      const thing = all.find(one => one.name === name)
      if (!thing) return
      const words = entryOpening(draft.words, thing, all)
      o.edit(words, entryCaret(words, thing, all))
    },

    choose(name, choice, on): void {
      const all = things()
      const thing = all.find(one => one.name === name)
      if (thing) room.write(entryChoose(draft.words, thing, choice.label, on, all))
    },

    fixed: () => first,

    others: {
      near: o.reads,
      async read() {
        const [pages, own] = await Promise.all([o.shared(), o.ownHost().catch(() => '')])
        for (const page of pages) known.set(page.sig, { page: page.page, hosts: page.hosts })
        const entries: PagesOther[] = pages.map(page => ({
          sig: page.sig, title: entryTitle(page.page, o.types), when: page.page.when, by: page.hosts.join(', '),
          ...(own && page.hosts.includes(own) ? { mine: true } : {}),
          read: async () => read(page.page, async sig => await heldBlob(sig, hive()) ?? o.fetched(sig, page.hosts)),
        }))
        return { entries, missing: false }
      },
    },
  }

  return room
}

// ── what waits for the keeper ───────────────────────────────────────────────

/** A page a visitor sent, as the strip lists it, with the one it stands for. */
export interface CelebrationWaitingEntry extends PagesWaitingEntry { readonly one: CelebrationWaitingOne }

export interface CelebrationWaitingOptions {
  readonly place: ReturnType<typeof celebrationWaitingPlace>
  readonly types: readonly EntryType[]
  /** What the list is called on the host: the celebration's name is in it. */
  readonly title: string
  readonly locale: string
  /** Light the tiles and publish, the celebration's own tile with them. */
  readonly share: typeof sharePages
  /** Why nothing can be published from here; '' where it can. */
  cannot(): string
}

const done = (came: { readonly ok: true } | { readonly ok: false; readonly reason: string }): PagesDone => came.ok ? { ok: true } : { ok: false, reason: came.reason }

/** The pages visitors sent to this keeper's page, and what the keeper does with one: the strip's Waiting. */
export function celebrationWaiting(o: CelebrationWaitingOptions): PagesWaiting<CelebrationWaitingEntry> {
  const templates: CelebrationTemplate[] = o.types.map(type => type.template)
  return {
    async read() {
      const now = await readCelebrationWaiting(o.place)
      return {
        state: now.state, page: now.page, link: now.link, ai: now.ai, until: now.until, closed: now.closed,
        entries: now.entries.map(one => ({
          title: entryTitle(one.said.page, o.types), when: one.said.page.when, words: entryWords(one.said.page, o.types), marks: null, one,
        })),
      }
    },
    take: async () => done(await takeCelebrationPages(o.place, o.title)),
    stop: async () => done(await stopCelebrationPages(o.place)),
    ai: async on => done(await letCelebrationAsk(o.place, on)),
    async publish(entry) {
      const cannot = o.cannot()
      if (cannot) return { ok: false, reason: cannot }
      const came = await publishWaitingPage(o.place, entry.one, templates, { locale: o.locale, share: o.share })
      return came.ok ? { ok: true } : { ok: false, reason: came.reason, ...(came.kept ? { kept: true } : {}) }
    },
    waits: async (entry, on) => done(await setCelebrationWaiting(o.place, entry.one, on)),
  }
}
