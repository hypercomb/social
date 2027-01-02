// celebration/celebration-network-room.ts
//
// A NETWORK, AS THE JOURNAL'S PAGES SEE A ROOM (celebration-network.ts). The
// same strip, with nothing written on it here: Chat helps somebody to the one
// they came for, App is every celebration as a list, and each opens at its own
// address, where memories and messages are added. What waits for the network's
// keeper is the requests of hosts that would be listed.

import { HIVE_APP_ORIGIN } from '../sharing/hive-link.js'
import { hostVouches } from '../pools/waiting-host.js'
import { followByText } from '../pools/following.js'
import type { PagesAnswer, PagesDone, PagesFollowing, PagesIndex, PagesLine, PagesRoom, PagesWaiting, PagesWaitingEntry } from '../revolucionstyle.com/decor/scene/pages/journal-pages.js'
import type { pagesReader } from '../revolucionstyle.com/decor/scene/pages/pages-hear.js'
import type { CelebrationTemplate } from './celebration-document.js'
import { namedIn, type NetworkRow, type WaitingListing } from './celebration-network.js'
import { publishWaitingPage, readCelebrationWaiting, setCelebrationWaiting, stopCelebrationPages, takeCelebrationPages, letCelebrationAsk, type CelebrationWaitingOne } from './celebration-waiting.js'
import type { sharePages } from './celebration-store.js'
import type { WaitingOwnerPlace } from '../pools/waiting-owner.js'
import { say } from './celebration-words.js'

/** The most the chat offers by name at once. */
const NAMED = 8

export interface NetworkRoomOptions {
  readonly host: HTMLElement
  /** A visitor on its published page. */
  readonly reads: boolean
  read(): Promise<{ readonly rows: readonly NetworkRow[]; readonly missing: boolean }>
  /** Go to a celebration, at its own address. */
  open(row: NetworkRow): void
  readonly index: PagesIndex
  readonly waiting?: PagesWaiting<NetworkWaitingEntry> | undefined
  readonly following?: PagesFollowing | undefined
  readonly reader?: ReturnType<typeof pagesReader> | undefined
  readonly locale: string
}

/** How somebody adds a celebration of their own, in words, and where they go to do it. */
export function ownCelebration(reads: boolean): { readonly says: string; readonly lines: readonly { readonly label: string; go(): void }[] } {
  const away = (label: string, address: string) => ({ label, go: () => { window.open(address, '_blank', 'noopener,noreferrer') } })
  return reads
    ? { says: say('celebration.network.own', { host: location.host }), lines: [away(say('celebration.network.own.hive'), HIVE_APP_ORIGIN), away(say('celebration.network.own.steps'), '/llms.txt')] }
    : { says: say('celebration.network.own.keeper'), lines: [] }
}

export function networkRoom(o: NetworkRoomOptions): PagesRoom {
  let rows: readonly NetworkRow[] = []
  // What the chat answers from is what the list shows, read once for both.
  let reading: Promise<readonly NetworkRow[]> | null = null
  const read = async (): Promise<{ readonly rows: readonly NetworkRow[]; readonly missing: boolean }> => {
    const now = o.read()
    reading = now.then(one => rows = one.rows, () => rows)
    return now
  }
  const known = (): Promise<readonly NetworkRow[]> => reading ?? read().then(one => one.rows, () => [])
  const people = (some: readonly NetworkRow[]): PagesLine[] => some.slice(0, NAMED).map(row => ({ label: row.title, go: () => o.open(row) }))
  const whole: PagesLine = { label: say('celebration.network.start.all'), app: true }

  const starts: PagesLine[] = [
    {
      label: say('celebration.network.start.add'),
      answer: async () => {
        const all = await known()
        return all.length ? { says: say('celebration.network.who'), lines: [...people(all), ...(all.length > NAMED ? [whole] : [])] } : { says: say('celebration.network.none'), lines: [] }
      },
    },
    whole,
    {
      label: say('celebration.network.start.own'),
      answer: async () => ownCelebration(o.reads),
    },
  ]

  return {
    host: o.host,
    ready: Promise.resolve(),
    writes: true,
    leaves: false,
    things: () => [],
    aids: () => [],
    words: () => '',
    write: () => undefined,
    open: () => undefined,
    choose: () => undefined,
    waiting: o.waiting,
    following: o.following,
    index: o.index,
    others: {
      near: true,
      async read() {
        const now = await read()
        return { missing: now.missing, entries: now.rows.map(row => ({ sig: row.sig, title: row.title, when: 0, by: row.host, read: async () => null })) }
      },
    },
    ...(o.reader ? { hearsByLink: async () => !!(await o.reader)?.byLink } : {}),
    guide: {
      starts: () => starts,
      async hear(typed): Promise<PagesAnswer> {
        const named = namedIn(typed, await known())
        if (named.length) return { says: say('celebration.network.found'), lines: people(named) }
        const heard = await (await o.reader)?.read(typed, '', [], o.locale).catch(() => null)
        return heard?.help ? { says: heard.help, lines: [] } : { says: say('celebration.network.unknown'), lines: [] }
      },
    },
  }
}

// ── the hosts that ask ──────────────────────────────────────────────────────

export interface NetworkWaitingEntry extends PagesWaitingEntry { readonly one: CelebrationWaitingOne }

const done = (came: { readonly ok: true } | { readonly ok: false; readonly reason: string }): PagesDone => came.ok ? { ok: true } : { ok: false, reason: came.reason }

export function networkWaiting(o: {
  readonly place: WaitingOwnerPlace<WaitingListing>
  readonly templates: readonly CelebrationTemplate[]
  readonly title: string
  readonly locale: string
  readonly share: typeof sharePages
  cannot(): string
  /** Whether a domain says a key is its own (a spec hands in its own). */
  readonly vouches?: typeof hostVouches
  readonly follow?: (host: string) => Promise<unknown>
}): PagesWaiting<NetworkWaitingEntry> {
  return {
    async read() {
      const now = await readCelebrationWaiting(o.place)
      return { ...now, entries: now.entries.map(one => ({
        title: String(one.said.page.values['person']), when: one.said.page.when, marks: null, one,
        words: `${one.said.page.values['person']}\n${one.said.page.values['words']}\n\n${one.said.page.values['address']}`,
      })) }
    },
    take: async () => done(await takeCelebrationPages(o.place, o.title)),
    stop: async () => done(await stopCelebrationPages(o.place)),
    ai: async on => done(await letCelebrationAsk(o.place, on)),
    async publish(entry) {
      const cannot = o.cannot()
      if (cannot) return { ok: false, reason: cannot }
      const { host, key } = entry.one.said as WaitingListing
      // Whose the domain is, the domain says: a signature alone only says which key asked.
      const says = await (o.vouches ?? hostVouches)({ host, key }).catch(() => 'unreached' as const)
      if (says !== 'theirs') return { ok: false, reason: say(says === 'not' ? 'celebration.network.notTheirs' : 'celebration.network.noAnswer', { host }) }
      const came = await publishWaitingPage(o.place, entry.one, o.templates, { locale: o.locale, share: o.share })
      if (!came.ok) return { ok: false, reason: came.reason, ...(came.kept ? { kept: true } : {}) }
      await (o.follow ?? followByText)(host).catch(() => undefined)
      return { ok: true }
    },
    waits: async (entry, on) => done(await setCelebrationWaiting(o.place, entry.one, on)),
  }
}
