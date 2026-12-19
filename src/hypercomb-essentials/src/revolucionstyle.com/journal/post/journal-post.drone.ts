// revolucionstyle.com/journal/post/journal-post.drone.ts
//
// THE JOURNAL'S POST BEE (W1-09; documentation/open-entry-pools.md, "The page
// a phone sees"). A leader opens their journal for posts and shows the room a
// code; a phone opens the leader's page with `#post=<O>~<nonce>`; the shell
// announces the code (`entries:code`). This bee is asleep until that
// announcement (essentials scripts/passive-queen.ts effectSleeper), takes the
// code from it, never from the address bar, and the same code again is
// nothing new.
//
// WHAT IT DOES, IN ORDER
//   1. reads the opening record at the page's own origin. A record that is
//      not for the journal (offer/journal-form.ts `takesJournalPosts`) is
//      another feature's code: this bee draws NOTHING for it and lets it go,
//      so the page that takes that meaning is the only one shown. A record
//      the host did not serve is not known to be the journal's either: it is
//      let go, and the next announcement of the code asks again;
//   2. from the record and the code works out the pool's address A and its
//      name H, and asks the host: open, closed, expired, or nothing, said in
//      a plain sentence before anyone types;
//   3. open: the form the record names (journal-form.ts, read strictly by its
//      own bytes), drawn as the owner's posting pattern (journal-post-page.ts);
//   4. one press makes a words-only entry (journal-post-entry.ts), signs it
//      with a key made in memory for this page load (never the shell's signer,
//      never stored) and PUTs it at this origin, stamped with the host's time;
//   5. says where it went, or the host's own reason in the page's language;
//   6. under the form, reads the room back: tonight's posts (every row the
//      pool holds: the pool is the evening), the ones of the same cigar as
//      the one typed, and the answers people chose.
//
// What the person has posted is read back from the host after every read of
// the pool, as recipe's post bee does: the members this page load's key
// signed say how many changes are spent and whether the newest stands.
//
// It acts only on a published visitor page. It never joins the room, opens no
// socket, and holds no secret but the code.

import { Drone, EffectBus, I18N_IOC_KEY, get, type I18nProvider, type PostCode } from '@hypercomb/core'
import { generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { postEntryMember, type OpenEntriesDeps } from '../../../pools/open-entries-flows.js'
import {
  ENTRY_LIMITS,
  entryPoolAddress,
  entryPoolName,
  entryRoomLeft,
  newEntryPage,
  parseEntryRecord,
  readEntryAtom,
  readEntryAtomAnswer,
  readEntryListing,
  readEntryPool,
  type EntryMember,
  type EntryOpeningRecord,
  type EntryPoolPath,
  type EntryPoolRead,
  type EntryReadDeps,
} from '../../../pools/open-entries.js'
import { isPublishedVisitorShell } from '../../../sharing/behavior-enablement.js'
import { fetchWithDeadline } from '../../../sharing/bounded-fetch.js'
import { newJournalSalt } from '../entry/journal-document.js'
import { namedMarks } from '../marks/marks-words.js'
import { JOURNAL_FORM_LIMITS, journalPostForm, journalPostRefusalWords, takesJournalPosts, type JournalForm } from '../offer/journal-form.js'
import {
  JOURNAL_POST_CHANGES,
  answerLabel,
  journalPostChanges,
  journalPostContent,
  journalPostDraft,
  journalPostEntry,
  journalPostHostRefusal,
  journalPostMeasure,
  journalPostTitle,
  percentOf,
  readRoomPosts,
  roomChoices,
  roomSameCigar,
  roomTonight,
  typedCigarSig,
  type JournalPostStanding,
  type RoomPost,
} from './journal-post-entry.js'
import { cigarLine } from '../wall/wall-read.js'
import { journalWord } from '../words/journal-words.js'
import { journalPostPage, type JournalPostPageHandle, type RoomCard, type RoomView } from './journal-post-page.js'
import { holdFlavourWheel, type FlavourWheelOpener } from '../../wheel/flavour-wheel-hold.js'
import { postLabel, postWord } from './journal-post-words.js'

/** The keymap hold's owner while the page is up. */
const OWNER = 'journal-post'
const HOST_TIMEOUT_MS = 8_000
const SIG = /^[0-9a-f]{64}$/
const NONCE = /^[0-9a-f]{32}$/
/** What a draft is measured with: a salt of the real width. */
const MEASURE_SALT = '0'.repeat(32)

/** Every external this bee touches. Each optional: the live one stands in for any left out. */
export interface JournalPostDeps {
  /** The page's own origin: where the pool is read and posted. */
  origin?(): string
  /** Is this a published visitor page? Only there does the bee act. */
  visitor?(): boolean
  fetch?(url: string, init: RequestInit): Promise<Response>
  /** Milliseconds on this device's clock. */
  now?(): number
  /** The key this page load signs with. */
  newSecretKey?(): Uint8Array
  /** A fresh post's page. */
  newPage?(): string
  /** A fresh salt for each document posted. */
  newSalt?(): string
  /** Where the page is mounted. */
  mount?(): HTMLElement
  /** How the one flavour wheel is opened for the flavour part (wheel/flavour-wheel-hold.ts). */
  wheel?: FlavourWheelOpener
}

/** The person's own post in one pool, for as long as this tab lives. `at`: the stamp of its newest member. */
type Mine = { page: string; used: number; standing: JournalPostStanding; name: string; title: string; at: number }

type Session = {
  key: string
  code: PostCode
  origin: string
  page: JournalPostPageHandle
  record: EntryOpeningRecord
  path: EntryPoolPath
  /** H. */
  pool: string
  form: JournalForm | null
  read: EntryPoolRead | null
  posts: readonly RoomPost[]
  unread: number
  offset: number
  busy: boolean
  sending: 'post' | 'back'
  asking: boolean
  full: boolean
  gone: boolean
  /** A room drawing is under way; `again` asks for one more after it. */
  drawing: boolean
  again: boolean
  aside: HTMLElement[]
}

const localeOf = (): string => {
  try { return get<I18nProvider>(I18N_IOC_KEY)?.locale || document.documentElement.lang || '' } catch { return '' }
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

const oneLine = (text: string): string => String(text ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 200)

/** When a pool ends, as this reader's clock and language say it. */
const endsAt = (until: number, locale: string): string => {
  const when = new Date(Math.floor(Number(until)) * 1000)
  try { return new Intl.DateTimeFormat(locale || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(when) } catch { return when.toISOString() }
}

export class JournalPostDrone extends Drone {
  /** THE EFFECT THAT WAKES THIS BEE: the shell's announcement of a code, replayed to it when it loads. */
  readonly wakesOn: readonly string[] = ['entries:code']

  readonly namespace = 'revolucionstyle.com'

  public override description =
    'The page a phone posts a smoke from: when a leader\'s code for the journal opens their page, asks the host about the room, draws the form, posts the smoke in words with a key made for this page load, and reads the room back.'

  protected override listens: string[] = ['entries:code']
  protected override emits: string[] = ['keymap:hold', 'keymap:release']

  readonly #deps: JournalPostDeps
  #initialized = false
  #code = ''
  #session: Session | null = null
  #secret: Uint8Array | null = null
  #pubkey = ''
  readonly #mine = new Map<string, Mine>()

  constructor(deps: JournalPostDeps = {}) {
    super()
    this.#deps = deps
  }

  protected override sense = () => true
  protected override heartbeat = async (): Promise<void> => {
    if (this.#initialized) return
    this.#initialized = true
    this.onEffect<PostCode>('entries:code', code => { void this.#take(code) })
  }

  protected override dispose(): void {
    this.#end()
  }

  // ── the deps, live where none was given ──────────────────────────────────

  #origin(): string { return this.#deps.origin?.() ?? location.origin }
  #now(): number { return (this.#deps.now ?? Date.now)() }
  #fetch(url: string, init: RequestInit): Promise<Response> {
    return this.#deps.fetch ? this.#deps.fetch(url, init) : fetchWithDeadline(url, init, { timeoutMs: HOST_TIMEOUT_MS })
  }
  #readDeps(): EntryReadDeps { return { fetch: (url, init) => this.#fetch(url, init), now: () => this.#now() } }
  #postDeps(): OpenEntriesDeps {
    return {
      now: () => this.#now(),
      listing: path => readEntryListing(path, this.#readDeps()),
      putMember: async (url, bytes) => {
        try {
          const response = await this.#fetch(url, { method: 'PUT', body: exact(bytes), credentials: 'omit' })
          const said = response.headers.get('X-Reason') ?? await response.text().catch(() => '')
          return { status: response.status, said: response.ok ? oneLine(said) : journalPostHostRefusal(said) }
        } catch { return { said: '' } }
      },
    }
  }
  #key(): Uint8Array {
    if (!this.#secret) {
      this.#secret = (this.#deps.newSecretKey ?? generateSecretKey)()
      this.#pubkey = getPublicKey(this.#secret)
    }
    return this.#secret
  }
  /** The host's clock now, whole seconds, as the last read measured it. */
  #hostNow(session: Session): number { return Math.floor(this.#now() / 1000) + session.offset }

  // ── a code arrives ───────────────────────────────────────────────────────

  async #take(code: PostCode | undefined): Promise<void> {
    const record = String(code?.record ?? '')
    const nonce = String(code?.nonce ?? '')
    if (!SIG.test(record) || !NONCE.test(nonce)) return
    const key = `${record}~${nonce}`
    if (key === this.#code) return
    const visitor = this.#deps.visitor ?? (() => isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true)
    if (!visitor()) return
    this.#code = key
    const origin = this.#origin()
    // Step 1, before anything is drawn: a code for another meaning is another page's.
    const answer = await readEntryAtomAnswer(origin, record, ENTRY_LIMITS.recordBytes, this.#readDeps())
    const parsed = answer.bytes ? await parseEntryRecord(answer.bytes, record) : null
    if (this.#code !== key) return
    if (!parsed?.ok || !takesJournalPosts(parsed.record)) {
      // Not known to be the journal's: let it go, so the same code announced again is asked again.
      this.#code = ''
      return
    }
    const address = await entryPoolAddress(record, nonce)
    const pool = address ? await entryPoolName(address, parsed.record.by, parsed.record.until) : ''
    if (this.#code !== key || !pool) { if (!pool) this.#code = ''; return }
    this.#end()
    this.#key()
    const session: Session = {
      key, code: { record, nonce }, origin, record: parsed.record, pool,
      path: { page: origin, address, by: parsed.record.by, until: parsed.record.until },
      page: journalPostPage({
        title: parsed.record.title,
        onClose: () => { this.#code = ''; this.#end() },
        onInput: () => { this.#measure(session); this.#room(session) },
        onPost: () => { void this.#post(session, false) },
        onTakeBack: () => { void this.#post(session, true) },
        onRetry: () => { void this.#retry(session) },
        // Flavour is chosen on the one wheel, never on chips of the page's own (W3-R16).
        wheel: this.#deps.wheel ?? holdFlavourWheel,
      }),
      form: null, read: null, posts: [], unread: 0, offset: 0, busy: false, sending: 'post', asking: false, full: false, gone: false,
      drawing: false, again: false, aside: [],
    }
    this.#session = session
    if (!this.#mine.has(pool)) this.#mine.set(pool, { page: (this.#deps.newPage ?? newEntryPage)(), used: 0, standing: 'none', name: '', title: '', at: 0 })
    const element = session.page.element
    ;(this.#deps.mount?.() ?? document.body).appendChild(element)
    // The page is the whole screen while it is up: what is under it is not reached by touch, keys or a screen reader.
    for (const sibling of Array.from(element.parentElement?.children ?? [])) {
      if (sibling === element || !(sibling instanceof HTMLElement) || sibling.hasAttribute('inert')) continue
      sibling.setAttribute('inert', '')
      session.aside.push(sibling)
    }
    session.page.focus()
    EffectBus.emitTransient('keymap:hold', { reason: OWNER })
    await this.#begin(session)
  }

  async #retry(session: Session): Promise<void> {
    if (session.gone || session.asking || session.busy || this.#session !== session) return
    this.#code = session.key
    await this.#begin(session)
  }

  async #begin(session: Session): Promise<void> {
    session.asking = true
    try { await this.#refresh(session) } finally { session.asking = false }
  }

  #unknown(session: Session): void {
    session.page.setState(postWord('journal.post.state.unknown'))
    session.page.setForm(null)
    session.page.setRoom(null)
  }

  /** Step 2, and again after every post: ask the host, then draw what it said. */
  async #refresh(session: Session): Promise<void> {
    const { page, record } = session
    page.setRetry(false)
    if (!session.read) page.setState(postWord('journal.post.state.reading'))
    const read = await readEntryPool(session.path, session.pool, this.#readDeps())
    if (session.gone) return
    session.read = read
    session.offset = read.offset
    if (!read.reached) {
      page.setState(postWord('journal.post.state.unreachable'))
      page.setRetry(true)
      page.setForm(null)
      page.setRoom(null)
      return
    }
    if (read.state === null) { this.#unknown(session); return }
    if (read.state === 'expired') {
      page.setState(postWord('journal.post.state.expired'))
      page.setForm(null)
      page.setRoom(null)
      return
    }
    this.#derive(session, read)
    const rows = await readRoomPosts(read.rows)
    if (session.gone) return
    session.posts = rows.posts
    session.unread = rows.unread
    if (read.state === 'open' && this.#full(session, read)) {
      page.setState(postWord('journal.post.state.full'))
      page.setForm(null)
    } else if (read.state === 'closed') {
      page.setState(postWord('journal.post.state.closed'))
      page.setForm(null)
    } else {
      const ends = postWord('journal.post.state.ends', { when: endsAt(record.until, localeOf()) })
      const form = await this.#form(session)
      if (session.gone) return
      if (!form.ok) {
        page.setState(form.reason, ends)
        page.setRetry(form.retry)
        page.setForm(null)
      } else {
        page.setState(postWord('journal.post.state.open'), ends)
        page.setForm(form.form)
      }
    }
    this.#measure(session)
    this.#room(session)
  }

  /** No room for anyone: the listing is full and none of it is this key's, or the host already refused a post as full. */
  #full(session: Session, read: EntryPoolRead): boolean {
    if (session.full) return true
    const members = read.members ?? []
    if (!read.over && members.length < ENTRY_LIMITS.listed) return false
    return !members.some(member => member.signer === this.#pubkey)
  }

  /** What the person has posted, as the host holds it (recipe-post.drone.ts, the same rule). */
  #derive(session: Session, read: EntryPoolRead): void {
    const mine = this.#mine.get(session.pool)
    if (!mine || !this.#pubkey) return
    const own = new Map<string, EntryMember>()
    for (const member of read.members ?? []) if (member.signer === this.#pubkey) own.set(member.name, member)
    if (!own.size) return
    mine.used = Math.max(mine.used, own.size)
    const onPage = [...own.values()]
      .filter(member => member.page === mine.page)
      .sort((a, b) => b.at - a.at || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    const newest = onPage[0]
    if (newest && newest.at >= mine.at) {
      mine.standing = newest.gone ? 'gone' : 'posted'
      if (!newest.gone || !mine.name) { mine.name = newest.label; mine.title = newest.title }
    }
    mine.at = Math.max(mine.at, ...[...own.values()].map(member => member.at))
  }

  /** The form the record names, read once at this origin and held for the page's life. */
  async #form(session: Session): Promise<{ ok: true; form: JournalForm } | { ok: false; reason: string; retry: boolean }> {
    if (session.form) return { ok: true, form: session.form }
    const answer = await readEntryAtomAnswer(session.origin, session.record.template, JOURNAL_FORM_LIMITS.bytes, this.#readDeps())
    if (!answer.bytes) return { ok: false, reason: postWord('journal.post.state.no-form'), retry: true }
    const checked = await journalPostForm(session.record, answer.bytes)
    if (!checked.ok) return { ok: false, reason: journalPostRefusalWords(checked.refusal), retry: false }
    session.form = checked.form
    return { ok: true, form: checked.form }
  }

  // ── the room ─────────────────────────────────────────────────────────────

  /** Draw the room read back, coalesced: one drawing at a time, one more if something changed while it ran. */
  #room(session: Session): void {
    if (session.drawing) { session.again = true; return }
    session.drawing = true
    void (async () => {
      try {
        do {
          session.again = false
          const view = await this.#roomView(session)
          if (session.gone) return
          session.page.setRoom(view)
        } while (session.again && !session.gone)
      } finally { session.drawing = false }
    })()
  }

  async #roomView(session: Session): Promise<RoomView | null> {
    const read = session.read
    if (!read?.reached || (read.state !== 'open' && read.state !== 'closed')) return null
    const words = session.form?.aspects ?? []
    const ratingWords = session.form?.ratings ?? []
    const posts = session.posts
    const cardOf = (post: RoomPost): RoomCard => {
      // Named as the wall names the same post: its cigar as the wall writes it, its title and its day.
      const cigar = cigarLine(post.cigar)
      const answerWords = [...words, ...Object.keys(post.aspects).filter(word => !words.includes(word)).sort()]
      return {
        member: post.member, sig: post.row ?? post.sig, title: post.title, ...(post.when !== undefined ? { when: post.when } : {}),
        cigar, by: post.label, own: !!this.#pubkey && post.signer === this.#pubkey,
        ...(post.lines ? { lines: post.lines } : {}),
        answers: answerWords.flatMap(word => {
          const values = Object.hasOwn(post.aspects, word) ? post.aspects[word] ?? [] : []
          return values.length ? [{ label: postLabel('aspect', word), values: values.map(value => answerLabel(word, value)) }] : []
        }),
        // The one model of marks reads them, in the rows and by the names the room's board reads them (journal/marks).
        marks: namedMarks(post.ratings, ratingWords, journalWord).filter(row => row.mark > 0).map(({ label, mark }) => ({ label, mark })),
      }
    }
    const tonight = roomTonight(posts)
    const fields = session.page.fields()
    const typed = fields.cigar ? await typedCigarSig(fields) : ''
    const same = roomSameCigar(tonight, typed).filter(post => post.signer !== this.#pubkey)
    const note = read.why === 'hidden-unread'
      ? postWord('journal.post.room.hidden-unread')
      : read.over ? postWord('journal.post.room.over', { max: ENTRY_LIMITS.listed })
        : session.unread ? postWord('journal.post.room.unread') : ''
    return {
      tonight: tonight.map(cardOf),
      same: { asked: !!typed, cards: same.map(cardOf) },
      choices: roomChoices(tonight, words).map(one => ({ word: one.word, chips: one.values.map(value => ({ label: value.label, stored: value.stored, count: value.count })) })),
      note,
      // The invitation to post first is said only where a post can be made.
      offered: read.state === 'open' && !this.#full(session, read) && !!session.form,
    }
  }

  // ── the form ─────────────────────────────────────────────────────────────

  /** The room left in one post, said only when near or over; the changes left; which presses are open. */
  #measure(session: Session): void {
    const mine = this.#mine.get(session.pool)
    const form = session.form
    if (!mine || !form || session.read?.state !== 'open') return
    const fields = session.page.fields()
    const when = this.#hostNow(session)
    const draft = journalPostDraft(form, fields, when, MEASURE_SALT)
    const content = journalPostContent(draft)
    const name = fields.name.trim()
    const title = journalPostTitle(fields)
    const room = entryRoomLeft({ pool: session.pool, page: mine.page, name, title, content })
    const whole = entryRoomLeft({ pool: session.pool, page: mine.page, name: '', title: '', content: '' })
    const measured = journalPostMeasure(room, whole)
    const share = percentOf(measured.share, localeOf())
    const changes = journalPostChanges(mine.used, mine.standing)
    const lines: string[] = []
    if (measured.tone === 'near') lines.push(postWord('journal.post.measure.near', { share }))
    if (measured.tone === 'over') lines.push(postWord('journal.post.measure.over', { share }))
    // The changes are said once one is spent: a fresh page has all of them and says nothing about it.
    if (mine.used > 0) lines.push(postWord('journal.post.measure.changes', { left: changes.left, max: JOURNAL_POST_CHANGES }))
    if (!changes.post && changes.takeBack) lines.push(postWord('journal.post.measure.kept'))
    session.page.setMeasure(lines.join(' '), measured.tone)
    session.page.setActions({
      post: changes.post && measured.tone !== 'over' && !session.busy,
      takeBack: changes.takeBack && !session.busy,
      posted: mine.standing === 'posted',
      sending: session.busy ? session.sending : null,
    })
  }

  /** Steps 4 and 5: one press posts the smoke, or takes it back, and says where it went. */
  async #post(session: Session, back: boolean): Promise<void> {
    const mine = this.#mine.get(session.pool)
    const { path, form, record } = session
    if (session.busy || session.asking || session.gone || session.full || !mine || !form || session.read?.state !== 'open') return
    const changes = journalPostChanges(mine.used, mine.standing)
    if (back ? !changes.takeBack : !changes.post) return
    session.busy = true
    session.sending = back ? 'back' : 'post'
    this.#measure(session)
    let entry: { page: string; name: string; title: string; content: string; gone?: boolean }
    if (back) entry = { page: mine.page, name: mine.name, title: mine.title, content: '', gone: true }
    else {
      const built = await journalPostEntry(form, session.page.fields(), { when: this.#hostNow(session), salt: (this.#deps.newSalt ?? newJournalSalt)() })
      if (!built.ok) {
        session.busy = false
        if (session.gone) return
        session.page.setSaid(built.reason, 'bad', built.at)
        this.#measure(session)
        return
      }
      entry = { page: mine.page, name: built.name, title: built.title, content: built.content }
    }
    if (session.gone) { session.busy = false; return }
    session.page.setSaid(back ? postWord('journal.post.taking-back') : postWord('journal.post.posting'))
    const offset = Math.max(session.offset, mine.at + 1 - Math.floor(this.#now() / 1000))
    const result = await postEntryMember({ path, pool: session.pool, secretKey: this.#key(), offset, entry }, this.#postDeps())
    session.busy = false
    if (session.gone) return
    if (!result.ok) {
      session.page.setSaid(result.reason, 'bad')
      if (result.status === 507) session.full = true
      if ([403, 404, 410, 429, 507].includes(result.status ?? 0)) await this.#refresh(session)
      else if (result.status === undefined) await this.#refresh(session)
      else this.#measure(session)
      return
    }
    mine.at = Math.max(mine.at, result.event.created_at)
    const where = { title: record.title, host: new URL(session.origin).host }
    const wasPosted = mine.standing === 'posted'
    if (!result.held) mine.used += 1
    if (back) {
      mine.standing = 'gone'
      session.page.setSaid(postWord('journal.post.taken-back', where), 'good')
    } else {
      mine.standing = 'posted'
      mine.name = entry.name
      mine.title = entry.title
      session.page.setSaid(wasPosted ? postWord('journal.post.changed', where) : postWord('journal.post.posted', where), 'good')
    }
    await this.#refresh(session)
  }

  // ── leaving ──────────────────────────────────────────────────────────────

  #end(): void {
    const session = this.#session
    if (!session) return
    this.#session = null
    session.gone = true
    session.page.dispose()
    for (const sibling of session.aside.splice(0)) sibling.removeAttribute('inert')
    EffectBus.emitTransient('keymap:release', { reason: OWNER })
  }
}

window.ioc.register('@revolucionstyle.com/JournalPostDrone', new JournalPostDrone())
