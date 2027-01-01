// messages/message-post.ts
//
// PRIVATE MESSAGES BETWEEN PEOPLE'S OWN HOSTS (documentation/messages.md).
// Nothing is sent INTO anybody's host from here, and no server stands between:
//
//   WRITING   what I write is sealed, put on MY host, and named by MY signed
//             index: the atoms first, the lists that name them, then one write
//             of the index (T1). Until that write nothing was sent, and after
//             it everything was.
//   READING   I ask the hosts I follow, and no other (T5): who takes messages
//             there, and what each has left. What opens with my key is mine.
//             A host somebody else's conversation names is never asked until I
//             follow it myself.
//   KEEPING   what I read is kept here as it came, sealed, so a host that is
//             away, or forgets, takes nothing back from me. An opened word is
//             never written down.
//
// WHO SAID IT is whose signed index named it. A message that says it is by
// anybody else is dropped.
//
// A NEW DEVICE IS LET IN BY THE NEXT MESSAGE: an invite says which devices it
// was sealed to, so whoever writes next sends one to those it left out.
//
// Everything it does its work with is handed in (`PostIo`), so a spec needs no
// network and no IoC. Nothing registers here.

import { offeredPageBytes, offeredPageOf, offeredRootKey, readOfferedPools, type OfferedReadIo } from '../pools/offered-pool.js'
import { HOST_CONCURRENCY, mapBounded } from '../sharing/bounded-fetch.js'
import { ROOT_MOVED, type ChangeHiveRootsResult, type HiveRootsChange } from '../sharing/hive-pointer.js'
import {
  EMPTY_BOX, MESSAGE_BOX_ROOT, MESSAGE_CARD_MEANING, MESSAGE_LIMITS, NOTHING_KEPT,
  boxBytes, boxOf, cardBytes, cardOf, cleanName, cleanWords, grown, inviteBytes, listBytes, listLocator, listOf,
  newConversation, openInvite, openMessage, sealMessage, signatureOfBytes, wordsFit,
  type Conversation, type KeptAuthor, type MessageBox, type MessageCard, type MessageKept, type MessageList, type MessagePerson, type OpenSealed,
} from './message-document.js'

/** One key's signed index on one host: read and verified, not there, or not to be had now. */
export type PostIndex = { readonly state: 'held'; readonly roots: Readonly<Record<string, string>> } | { readonly state: 'none' | 'unread' }

/** What messages are read and written with. */
export interface PostIo {
  /** Where this participant writes: their host, the key they publish under, and this device's own. Null where any is missing. */
  own(): Promise<{ readonly host: string; readonly key: string; readonly device: string } | null>
  /** The hosts this participant reads. */
  zones(): Promise<readonly string[]>
  /** How a pool is read (pools/offered-pool.ts); left out, live. */
  readonly offers?: OfferedReadIo
  /** `fresh`: as the host is now, for a write. */
  index(host: string, key: string, fresh: boolean): Promise<PostIndex>
  /** The bytes a host serves under a signature, or null. */
  atom(host: string, sig: string): Promise<Uint8Array | null>
  /** Keep bytes in this hive; answers their signature. */
  keep(bytes: Uint8Array): Promise<string>
  held(sig: string): Promise<Uint8Array | null>
  /** Put atoms on the host, in order: `loose` are ones not kept here. */
  publish(host: string, sigs: readonly string[], loose?: ReadonlyMap<string, Uint8Array>): Promise<{ ok: true } | { ok: false; error: string }>
  change(host: string, change: HiveRootsChange): Promise<Pick<ChangeHiveRootsResult, 'ok' | 'reason'>>
  readonly open: OpenSealed
  /** The keys this participant's own key list names on their host; null where it says nothing. */
  devices(host: string, key: string): Promise<ReadonlySet<string> | null>
  /** This device's place: null, nothing was kept yet; 'unread', it could not be read. */
  load(): Promise<MessageKept | null | 'unread'>
  save(kept: MessageKept): Promise<boolean>
  now(): number
}

/** Somebody who takes messages, among those this participant follows. */
export interface MessageContact extends MessagePerson, MessageCard {
  /** The host itself names this key as one that publishes there. False says nothing either way: a host names
   *  nobody who has published no place on it, its owner included. */
  readonly named: boolean
}

export interface ThreadLine {
  readonly sig: string
  readonly by: string
  readonly at: number
  readonly words: string
  readonly mine: boolean
}

/** Somebody in a thread, as they can be shown. */
export interface ThreadPerson extends MessagePerson {
  /** The name on their card; '' where they have none we read. */
  readonly name: string
  /** What they write can be read: their host is one this participant follows. */
  readonly followed: boolean
}

/** What is said between the same domains. WHO IS IN IT IS THE THREAD (jwize, 2026-12-30: "the domain combinations
 *  are the message threads"): the same ones are always in the same thread, whoever began it and whatever it was called. */
export interface MessageThread {
  readonly id: string
  readonly title: string
  /** Everybody in it but the reader. */
  readonly people: readonly ThreadPerson[]
  readonly lines: readonly ThreadLine[]
  readonly unread: number
  /** There is more before the first line, not read yet. */
  readonly earlier: boolean
}

/** Whom words are for: a thread there is, or people to begin one with. */
export type Lacks = 'wait' | 'host' | 'card' | 'device' | 'unread' | ''

export type WriteTo = { readonly thread: string } | { readonly people: readonly string[]; readonly title?: string }

export type WriteOutcome =
  | { readonly ok: true; readonly thread: string }
  | { readonly ok: false; readonly why: 'host' | 'off' | 'empty' | 'long' | 'nobody' | 'many' | 'unread' | 'refused'; readonly reason?: string }

/** Lists read of one conversation when it is first seen, from each of its people; more are read when asked for. */
const DEPTH = 2
/** The most lists walked to see whether one head holds another. */
const WALK = 64
/** Heads kept beside each other when neither holds the other. */
const HEADS = 4
const TRIES = 3

/** The thread of these others with `own`. A person stands for their domain, and is told by their key: two who share a
 *  domain are never taken for each other, and one who publishes from several is one. */
const threadId = (others: readonly string[], own: string): string =>
  others.length === 1 ? `to:${others[0]!}` : `with:${[own, ...others].sort().join(',')}`
/** The others a thread's id names; none for what is no thread's id. */
const othersIn = (id: string, own: string): string[] =>
  /^(?:to|with):/.test(id) ? id.slice(id.indexOf(':') + 1).split(',').filter(key => key !== own) : []
/** Several conversations may be one thread: everyone writes in the first, so it is one from then on. */
const firstBegun = (rooms: readonly Room[]): Room[] =>
  [...rooms].sort((one, other) => one.conversation.began - other.conversation.began || (one.conversation.id < other.conversation.id ? -1 : 1))

interface Author { invites: string[]; lists: Record<string, string[]> }
interface Room { conversation: Conversation; covers: Set<string>; locators: Map<string, string>; depth: number; earlier: boolean; lines: Map<string, ThreadLine> }

const roomOf = async (conversation: Conversation): Promise<Room> => ({
  conversation, covers: new Set(), depth: DEPTH, earlier: false, lines: new Map(),
  locators: new Map(await Promise.all(conversation.people.map(async one => [one.key, await listLocator(conversation, one.key)] as const))),
})

export class MessagePost {
  readonly #io: PostIo
  #kept: MessageKept = NOTHING_KEPT
  /** What was kept could not be read: nothing is written over it. */
  #blind = false
  #own: { host: string; key: string; device: string } | null = null
  #contacts: MessageContact[] = []
  #mine: MessageCard | null | undefined = undefined
  #zones: readonly string[] = []
  readonly #authors = new Map<string, Author>()
  readonly #rooms = new Map<string, Room>()
  /** Invites read and not for this device, or not to be read at all. */
  readonly #passed = new Set<string>()
  /** Messages that hash to their name and are none. */
  readonly #broken = new Set<string>()
  /** Read since this was opened, though written before what was seen last. */
  readonly #late = new Set<string>()
  /** Sealed already and not known to have gone: sent again, it is the same one. */
  readonly #pending = new Map<string, string>()
  /** Conversations begun and not known to have gone, by whom they are with. */
  readonly #begun = new Map<string, Room>()
  /** The box last read whole of each key on each host. */
  readonly #taken = new Map<string, string>()
  #writing: Promise<unknown> = Promise.resolve()
  #reading: Promise<boolean> | null = null
  #ready = false
  /** The hosts were asked at least once. */
  #asked = false

  constructor(io: PostIo) { this.#io = io }

  // ── what there is ────────────────────────────────────────────────────────

  /** Where this participant writes; null until they have named a host. */
  get own(): { readonly host: string; readonly key: string } | null { return this.#own }
  /** This participant's card; null while they take no messages. */
  get card(): MessageCard | null { return this.#mine ?? null }
  /** What stands in the way of writing: no host named, no card, or a card this device is not on. '' for nothing.
   *  `wait` while it is not known yet, and `unread` where their own host has not answered: neither says there is none. */
  get lacks(): Lacks {
    if (!this.#ready) return 'wait'
    if (!this.#own) return 'host'
    if (this.#mine === undefined) return this.#asked ? 'unread' : 'wait'
    return !this.#mine ? 'card' : this.#mine.sealTo.includes(this.#own.device) ? '' : 'device'
  }
  /** Everyone followed who takes messages, by name. */
  get contacts(): readonly MessageContact[] { return this.#contacts }
  get reads(): boolean { return this.#kept.reads }

  /** Every thread, the one written in last first. */
  threads(): MessageThread[] {
    const byId = new Map<string, Room[]>()
    for (const room of this.#rooms.values()) {
      const id = this.#threadOf(room.conversation)
      byId.set(id, [...byId.get(id) ?? [], room])
    }
    return [...byId].map(([id, rooms]) => this.#thread(id, rooms)).filter(one => one.lines.length || one.title)
      .sort((one, other) => (other.lines.at(-1)?.at ?? 0) - (one.lines.at(-1)?.at ?? 0) || (one.id < other.id ? -1 : 1))
  }

  thread(id: string): MessageThread | null {
    const rooms = this.#roomsOf(id)
    return rooms.length ? this.#thread(id, rooms) : null
  }

  /** The thread with these people, whether anything was said in it or not. */
  threadWith(...keys: readonly string[]): string {
    const own = this.#own?.key ?? ''
    return threadId([...new Set(keys)].filter(key => key !== own), own)
  }

  #threadOf(conversation: Conversation): string {
    return this.threadWith(...conversation.people.map(one => one.key))
  }

  #roomsOf(id: string): Room[] {
    return [...this.#rooms.values()].filter(room => this.#threadOf(room.conversation) === id)
  }

  #thread(id: string, rooms: readonly Room[]): MessageThread {
    const seen = this.#kept.seen[id] ?? 0
    const lines = [...new Map(rooms.flatMap(room => [...room.lines])).values()].sort((one, other) => one.at - other.at || (one.sig < other.sig ? -1 : 1))
    const people = new Map(rooms.flatMap(room => room.conversation.people).filter(one => one.key !== this.#own?.key).map(one => [one.key, one]))
    return {
      // Two people need no title. A group keeps the first it was given, the same for everybody in it.
      id, title: people.size > 1 ? firstBegun(rooms).find(room => room.conversation.title)?.conversation.title ?? '' : '',
      people: [...people.values()].map(one => this.#person(one)),
      lines, unread: lines.filter(line => !line.mine && (line.at > seen || this.#late.has(line.sig))).length,
      earlier: rooms.some(room => room.earlier),
    }
  }

  #person(one: MessagePerson): ThreadPerson {
    const contact = this.#contacts.find(other => other.key === one.key)
    return { key: one.key, host: contact?.host ?? one.host, name: contact?.name ?? '', followed: !!contact || this.#zones.includes(one.host) }
  }

  // ── opening and reading ──────────────────────────────────────────────────

  /** Read this device's place, and what it holds already: a hive with no line out still shows what was said. */
  async open(): Promise<void> {
    if (this.#ready) return
    this.#own = await this.#io.own().catch(() => null)
    const kept = await this.#io.load().catch(() => 'unread' as const)
    this.#blind = kept === 'unread'
    if (kept && kept !== 'unread') this.#kept = kept
    for (const [key, one] of Object.entries(this.#kept.authors)) {
      this.#authors.set(key, { invites: [...one.invites], lists: Object.fromEntries(Object.entries(one.lists).map(([at, heads]) => [at, [...heads]])) })
    }
    this.#ready = true
    await this.#fill(() => [], true)
  }

  /** Ask the hosts followed what is new. `people`: also who takes messages there. True where anything changed. */
  gather(people = true): Promise<boolean> {
    return this.#reading ??= this.#gather(people).catch(() => false).finally(() => { this.#reading = null; this.#asked = true })
  }

  async #gather(people: boolean): Promise<boolean> {
    await this.open()
    const before = this.#mark()
    this.#own = await this.#io.own().catch(() => null)
    this.#zones = await this.#io.zones().catch(() => [])
    if (people || !this.#contacts.length) await this.#gatherPeople()
    // Whoever takes messages, whoever is in a conversation, and this participant's other devices; each only where followed.
    const hosts = new Map<string, Set<string>>()
    const ask = (one: MessagePerson): void => { hosts.set(one.key, (hosts.get(one.key) ?? new Set()).add(one.host)) }
    this.#contacts.forEach(ask)
    for (const room of this.#rooms.values()) room.conversation.people.filter(one => this.#zones.includes(one.host)).forEach(ask)
    if (this.#own) ask(this.#own)
    const pairs = [...hosts].flatMap(([key, at]) => [...at].map(host => ({ key, host })))
    await mapBounded(pairs, HOST_CONCURRENCY, async ({ key, host }) => {
      const index = await this.#io.index(host, key, false).catch((): PostIndex => ({ state: 'unread' }))
      const head = index.state === 'held' ? index.roots[MESSAGE_BOX_ROOT] : undefined
      if (head) await this.#take(key, host, head)
    })
    await this.#fill(key => [...hosts.get(key) ?? []], false)
    this.#asked = true
    const changed = this.#mark() !== before
    if (changed) await this.#save()
    return changed
  }

  #mark(): string {
    return JSON.stringify([this.lacks, this.#own, this.#mine, this.#contacts, [...this.#authors], [...this.#rooms.values()].map(room => [room.conversation.id, room.lines.size, room.covers.size])])
  }

  async #gatherPeople(): Promise<void> {
    const cards = await readOfferedPools(this.#zones, MESSAGE_CARD_MEANING, { ...(this.#io.offers ? { io: this.#io.offers } : {}), maxMemberBytes: MESSAGE_LIMITS.bytes })
    const found = new Map<string, MessageContact>()
    for (const { bytes, offers } of cards) {
      const card = cardOf(bytes)
      if (!card) continue
      for (const offer of offers) {
        const had = found.get(offer.pubkey)
        // On a host that names them before one that only lists them.
        if (!had || (!had.named && !offer.guest)) found.set(offer.pubkey, { ...card, key: offer.pubkey, host: offer.host, named: !offer.guest })
      }
    }
    if (this.#own) {
      const own = await this.#readCard(this.#own.host, this.#own.key)
      if (own !== undefined) this.#mine = own
      found.delete(this.#own.key)
    }
    this.#contacts = [...found.values()].sort((one, other) => one.name.localeCompare(other.name) || (one.key < other.key ? -1 : 1))
  }

  /** The card one key offers on one host; null, none; undefined, it could not be read now. */
  async #readCard(host: string, key: string): Promise<MessageCard | null | undefined> {
    const index = await this.#io.index(host, key, false).catch((): PostIndex => ({ state: 'unread' }))
    if (index.state === 'unread') return undefined
    const page = index.state === 'held' ? index.roots[offeredRootKey(MESSAGE_CARD_MEANING)] : undefined
    if (!page) return null
    const bytes = await this.#bytes(page, [host])
    const named = bytes && offeredPageOf(bytes, MESSAGE_CARD_MEANING)?.members.at(-1)
    const card = named ? await this.#bytes(named, [host]) : null
    return card ? cardOf(card) ?? undefined : undefined
  }

  /** Bytes by their signature: from this hive, else from these hosts, checked and kept as they came. */
  async #bytes(sig: string, hosts: readonly string[]): Promise<Uint8Array | null> {
    const held = await this.#io.held(sig).catch(() => null)
    if (held) return held
    for (const host of hosts) {
      const bytes = await this.#io.atom(host, sig).catch(() => null)
      if (!bytes || bytes.byteLength > MESSAGE_LIMITS.bytes || await signatureOfBytes(bytes) !== sig) continue
      await this.#io.keep(bytes).catch(() => '')
      return bytes
    }
    return null
  }

  async #list(sig: string, hosts: readonly string[]): Promise<MessageList | null> {
    const bytes = await this.#bytes(sig, hosts)
    return bytes && listOf(bytes)
  }

  /** A box as a host serves it. It is not kept: what it names is. */
  async #box(sig: string, host: string): Promise<MessageBox | null> {
    const bytes = await this.#io.atom(host, sig).catch(() => null)
    return bytes && bytes.byteLength <= MESSAGE_LIMITS.bytes && await signatureOfBytes(bytes) === sig ? boxOf(bytes) : null
  }

  /** What one person's box names now, taken beside what was read of them before. One read whole is not read again. */
  async #take(key: string, host: string, sig: string, given?: MessageBox): Promise<void> {
    const from = `${host} ${key}`
    if (this.#taken.get(from) === sig) return
    const box = given ?? await this.#box(sig, host)
    if (!box) return
    const author = this.#author(key)
    let whole = true
    const merge = async (heads: readonly string[], head: string): Promise<string[]> => {
      const merged = await this.#merged(heads, head, host)
      whole &&= !!merged
      return merged ?? [...heads]
    }
    if (box.invites) author.invites = await merge(author.invites, box.invites)
    for (const [at, head] of Object.entries(box.lists)) author.lists[at] = await merge(author.lists[at] ?? [], head)
    if (whole) this.#taken.set(from, sig)
  }

  #author(key: string): Author {
    let author = this.#authors.get(key)
    if (!author) this.#authors.set(key, author = { invites: [], lists: {} })
    return author
  }

  /**
   * The heads to go on from, given a new one. A list only grows, so a new head
   * holds the old one; where a host gives back an earlier list, the old head
   * holds the new one and stands. Where neither does, both are kept: nothing
   * once read is lost because a host said less. Null: the new one cannot be had
   * yet, and is asked for again next time.
   */
  async #merged(heads: readonly string[], head: string, host: string): Promise<string[] | null> {
    if (heads.includes(head)) return [...heads]
    if (!(await this.#list(head, [host]))) return null
    for (const old of heads) if (await this.#holds(old, head, host)) return [...heads]
    const beside: string[] = []
    for (const old of heads) if (!(await this.#holds(head, old, host))) beside.push(old)
    return [head, ...beside].slice(0, HEADS)
  }

  /** Whether everything the list `other` leads to is on the one `head` leads to. */
  async #holds(head: string, other: string, host: string): Promise<boolean> {
    const want = await this.#list(other, [host])
    if (!want) return false
    let at: string | null = head
    for (let step = 0; at && step < WALK; step++) {
      if (at === other) return true
      const list: MessageList | null = await this.#list(at, [host])
      if (!list) return false
      if (list.before === want.before) return want.members.every(one => list.members.includes(one))
      at = list.before
    }
    return false
  }

  /** Open every invite there is, then what was written in each conversation. `kept`: only what is held here. */
  async #fill(hostsOf: (key: string) => readonly string[], kept: boolean): Promise<void> {
    const own = this.#own
    if (!own) return
    for (const [key, author] of this.#authors) {
      for (const sig of await this.#members(author.invites, hostsOf(key), WALK)) {
        if (this.#passed.has(sig)) continue
        const bytes = await this.#bytes(sig, hostsOf(key))
        if (!bytes) continue
        this.#passed.add(sig)
        const invite = await openInvite(bytes, this.#io.open)
        // Whoever sends one is in it, and so is whoever reads it.
        if (!invite || ![key, own.key].every(one => invite.conversation.people.some(person => person.key === one))) continue
        await this.#enter(invite.conversation, invite.covers)
      }
    }
    await mapBounded([...this.#rooms.values()], HOST_CONCURRENCY, room => this.#read(room, hostsOf, kept))
  }

  async #enter(conversation: Conversation, covers: readonly string[]): Promise<Room> {
    let room = this.#rooms.get(conversation.id)
    if (!room) this.#rooms.set(conversation.id, room = await roomOf(conversation))
    for (const device of covers) room.covers.add(device)
    return room
  }

  /** What the lists under these heads name, the newest first; `depth` lists of each at most. */
  async #members(heads: readonly string[], hosts: readonly string[], depth: number, more: () => void = () => undefined): Promise<string[]> {
    const found = new Set<string>()
    for (const head of heads) {
      let at: string | null = head
      for (let step = 0; at; step++) {
        if (step >= depth) { more(); break }
        const list: MessageList | null = await this.#list(at, hosts)
        if (!list) break
        for (const sig of [...list.members].reverse()) found.add(sig)
        at = list.before
      }
    }
    return [...found]
  }

  async #read(room: Room, hostsOf: (key: string) => readonly string[], kept: boolean): Promise<void> {
    const { conversation, locators, lines } = room
    const seen = this.#kept.seen[this.#threadOf(conversation)] ?? 0
    let earlier = false
    for (const { key } of conversation.people) {
      const heads = this.#authors.get(key)?.lists[locators.get(key)!] ?? []
      const wanted = (await this.#members(heads, hostsOf(key), room.depth, () => { earlier = true })).filter(sig => !lines.has(sig) && !this.#broken.has(sig))
      await mapBounded(wanted, HOST_CONCURRENCY, async sig => {
        const bytes = await this.#bytes(sig, hostsOf(key))
        if (!bytes) return
        const message = await openMessage(bytes, conversation)
        // It is by whoever's index named it, or it is nobody's.
        if (!message || message.by !== key) { this.#broken.add(sig); return }
        const mine = key === this.#own?.key
        // A clock that runs ahead puts nothing after what is written later.
        lines.set(sig, { sig, by: key, at: Math.min(message.at, this.#io.now()), words: message.words, mine })
        if (!kept && !mine && message.at <= seen && room.depth === DEPTH) this.#late.add(sig)
      })
    }
    room.earlier = earlier
  }

  /** Read further back in a thread. */
  async earlier(id: string): Promise<void> {
    const rooms = this.#roomsOf(id).filter(room => room.earlier)
    for (const room of rooms) {
      room.depth *= 2
      await this.#read(room, key => this.#contacts.filter(one => one.key === key).map(one => one.host)
        .concat(room.conversation.people.filter(one => one.key === key && (this.#zones.includes(one.host) || key === this.#own?.key)).map(one => one.host)), false)
    }
  }

  // ── what this device keeps ───────────────────────────────────────────────

  /** What there is in a thread now was seen. */
  async seen(id: string): Promise<void> {
    const thread = this.thread(id)
    if (!thread?.unread) return
    for (const line of thread.lines) this.#late.delete(line.sig)
    this.#kept = { ...this.#kept, seen: { ...this.#kept.seen, [id]: Math.max(this.#kept.seen[id] ?? 0, ...thread.lines.map(line => line.at)) } }
    await this.#save()
  }

  /** Whether their model may read what they type to the chat. */
  async letRead(reads: boolean): Promise<void> {
    if (this.#kept.reads === reads) return
    this.#kept = { ...this.#kept, reads }
    await this.#save()
  }

  async #save(): Promise<void> {
    const authors: Record<string, KeptAuthor> = Object.fromEntries([...this.#authors].filter(([, one]) => one.invites.length || Object.keys(one.lists).length))
    this.#kept = { ...this.#kept, authors }
    if (!this.#blind) await this.#io.save(this.#kept).catch(() => false)
  }

  // ── writing ──────────────────────────────────────────────────────────────

  /** One write at a time: two would each leave out what the other left. */
  #turn<T>(act: () => Promise<T>): Promise<T> {
    const run = this.#writing.then(act, act)
    this.#writing = run.catch(() => undefined)
    return run
  }

  /** Take messages, under this name: public, on this participant's own host. */
  take(name: string): Promise<WriteOutcome> {
    return this.#turn(async () => {
      const own = this.#own = await this.#io.own().catch(() => null)
      if (!own) return { ok: false, why: 'host' }
      if (!cleanName(name)) return { ok: false, why: 'empty' }
      const had = await this.#readCard(own.host, own.key)
      if (had === undefined) return { ok: false, why: 'unread' }
      const card = { name: cleanName(name), sealTo: await this.#devices(own, had) }
      const { sigs, root } = await this.#cardAtoms(card)
      const sent = await this.#io.publish(own.host, sigs)
      if (!sent.ok) return { ok: false, why: 'refused', reason: sent.error }
      const done = await this.#io.change(own.host, { set: root })
      if (!done.ok) return { ok: false, why: 'refused', ...(done.reason ? { reason: done.reason } : {}) }
      this.#mine = card
      return { ok: true, thread: '' }
    })
  }

  /** Take no more: the card comes down. What was written stays where it is. */
  stop(): Promise<WriteOutcome> {
    return this.#turn(async () => {
      const own = await this.#io.own().catch(() => null)
      if (!own) return { ok: false, why: 'host' }
      const done = await this.#io.change(own.host, { drop: [offeredRootKey(MESSAGE_CARD_MEANING)] })
      if (!done.ok) return { ok: false, why: 'refused', ...(done.reason ? { reason: done.reason } : {}) }
      this.#mine = null
      return { ok: true, thread: '' }
    })
  }

  /** The devices this participant's card names: this one, and the ones it named that are still theirs. */
  async #devices(own: { host: string; key: string; device: string }, card: MessageCard | null): Promise<string[]> {
    const listed = await this.#io.devices(own.host, own.key).catch(() => null)
    const others = (card?.sealTo ?? []).filter(one => one !== own.device && (!listed || one === own.key || listed.has(one)))
    return [own.device, ...others].slice(0, MESSAGE_LIMITS.devices)
  }

  async #cardAtoms(card: MessageCard): Promise<{ sigs: string[]; root: Record<string, string> }> {
    const member = await this.#io.keep(cardBytes(card))
    const page = await this.#io.keep(offeredPageBytes(MESSAGE_CARD_MEANING, [member]))
    return { sigs: [member, page], root: { [offeredRootKey(MESSAGE_CARD_MEANING)]: page } }
  }

  /** Write to somebody. Nothing was sent unless it answers ok; asked again with the same words, it is the same message. */
  send(to: WriteTo, typed: string): Promise<WriteOutcome> {
    return this.#turn(async () => {
      const words = cleanWords(typed)
      if (!words) return { ok: false, why: 'empty' }
      if (!wordsFit(words)) return { ok: false, why: 'long' }
      const own = this.#own = await this.#io.own().catch(() => null)
      if (!own) return { ok: false, why: 'host' }
      const found = await this.#roomFor(to, own)
      if (typeof found === 'string') return { ok: false, why: found }
      const { conversation } = found
      const room = found
      const id = this.#threadOf(conversation)
      const again = `${id}\n${words}`
      const at = this.#io.now()
      const message = this.#pending.get(again) ?? await this.#io.keep(await sealMessage(conversation, { by: own.key, at, words }))
      this.#pending.set(again, message)
      const invite = await this.#inviteFor(room, own)
      const done = await this.#leave(own, async box => {
        const locator = room.locators.get(own.key)!
        const lists: string[] = []
        const add = async (head: string | null, sig: string): Promise<string | null> => {
          const list = head ? await this.#list(head, [own.host]) : null
          if (head && !list) return null
          const next = await this.#io.keep(listBytes(grown(list, head, sig)))
          lists.push(next)
          return next
        }
        const messages = await add(box.lists[locator] ?? null, message)
        const invites = invite ? await add(box.invites, invite.sig) : box.invites
        if (!messages || (invite && !invites)) return null
        if (!(locator in box.lists) && Object.keys(box.lists).length >= MESSAGE_LIMITS.lists) return null
        return { box: { invites, lists: { ...box.lists, [locator]: messages } }, atoms: [message, ...(invite ? [invite.sig] : []), ...lists] }
      })
      if (!done.ok) return done
      this.#pending.delete(again)
      for (const [whom, one] of this.#begun) if (one === room) this.#begun.delete(whom)
      this.#rooms.set(conversation.id, room)
      if (invite) { this.#passed.add(invite.sig); invite.covers.forEach(one => room.covers.add(one)) }
      if (!room.lines.has(message)) room.lines.set(message, { sig: message, by: own.key, at, words, mine: true })
      await this.#take(own.key, own.host, done.sig, done.box)
      await this.#save()
      return { ok: true, thread: id }
    })
  }

  /** The conversation to write in: the one these people have, else a new one, which is nothing until it is sent. */
  async #roomFor(to: WriteTo, own: MessagePerson): Promise<Room | 'nobody' | 'many'> {
    const title = 'people' in to ? cleanName(to.title) : ''
    const keys = 'people' in to ? [...new Set(to.people)].filter(key => key !== own.key) : []
    const id = 'thread' in to ? to.thread : keys.length ? threadId(keys, own.key) : ''
    const held = id ? firstBegun(this.#roomsOf(id))[0] : undefined
    if (held) return held
    const wanted = keys.length ? keys : othersIn(id, own.key)
    const people = wanted.map(key => this.#contacts.find(one => one.key === key))
    if (!people.length || people.some(one => !one)) return 'nobody'
    if (people.length >= MESSAGE_LIMITS.people) return 'many'
    // One that did not go the first time is the same one the second.
    const whom = JSON.stringify([title, ...wanted].sort())
    const before = this.#begun.get(whom)
    if (before) return before
    const conversation = await newConversation([own, ...people as MessageContact[]].map(({ key, host }) => ({ key, host })), this.#io.now(), title)
    if (!conversation) return 'nobody'
    const room = await roomOf(conversation)
    this.#begun.set(whom, room)
    return room
  }

  /** An invite for the devices of these people no invite was sealed to yet; null where there are none. */
  async #inviteFor(room: Room, own: { key: string; device: string }): Promise<{ sig: string; covers: string[] } | null> {
    const there = new Set(room.conversation.people.map(one => one.key))
    const devices = new Set([own.device, ...this.#mine?.sealTo ?? [], ...this.#contacts.filter(one => there.has(one.key)).flatMap(one => one.sealTo)])
    const covers = [...devices].filter(one => !room.covers.has(one))
    return covers.length ? { sig: await this.#io.keep(await inviteBytes(room.conversation, covers)), covers } : null
  }

  /**
   * Change what this participant has left: read their box as it stands, put
   * the parts on their host, and name the new box in one write that is refused
   * if another of their devices wrote in between. Then it is read again.
   */
  async #leave(
    own: { host: string; key: string },
    change: (box: MessageBox) => Promise<{ box: MessageBox; atoms: readonly string[] } | null>,
  ): Promise<{ ok: true; sig: string; box: MessageBox } | Extract<WriteOutcome, { ok: false }>> {
    for (let attempt = 0; attempt < TRIES; attempt++) {
      const index = await this.#io.index(own.host, own.key, true).catch((): PostIndex => ({ state: 'unread' }))
      // What cannot be seen is never written over.
      if (index.state === 'unread') return { ok: false, why: 'unread' }
      const roots = index.state === 'held' ? index.roots : {}
      if (!roots[offeredRootKey(MESSAGE_CARD_MEANING)]) return { ok: false, why: 'off' }
      const head = roots[MESSAGE_BOX_ROOT] ?? null
      const box = head ? await this.#box(head, own.host) : EMPTY_BOX
      const next = box && await change(box)
      if (!next) return { ok: false, why: 'unread' }
      const bytes = boxBytes(next.box), sig = await signatureOfBytes(bytes)
      const sent = await this.#io.publish(own.host, [...next.atoms, sig], new Map([[sig, bytes]]))
      if (!sent.ok) return { ok: false, why: 'refused', reason: sent.error }
      const done = await this.#io.change(own.host, { set: { [MESSAGE_BOX_ROOT]: sig }, expect: { [MESSAGE_BOX_ROOT]: head } })
      if (done.ok) return { ok: true, sig, box: next.box }
      if (done.reason !== ROOT_MOVED) return { ok: false, why: 'refused', ...(done.reason ? { reason: done.reason } : {}) }
    }
    return { ok: false, why: 'unread' }
  }
}
