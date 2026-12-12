// dub/dub.drone.ts
//
// POINT AND CLICK TO DUB (jwize, 2026-11-11: "when the video is playing you
// click the text and get a prompt to record").
//
// A presentation page shows one sentence at a time and plays its voice. Which
// voice, and which words, is answered here from pools:
//
//   1. YOUR OWN RECORD for the sentence (`presentation:dubs`, dub-bank.ts) —
//      a take you recorded, words you edited, or your choice of the original.
//   2. else THE BANK YOU CHOSE (`dub use <name>`), when it has the sentence.
//   3. else THE DEFAULT: a bank offered by the host the page is served from.
//   4. else what the page was built with.
//
// The page and this bee agree on a small face, registered as the DubBank:
//
//   urlOf(key)   the take to play for a sentence, or '' — asked on every play
//   textOf(key)  the sentence's edited words, or ''
//   want(keys)   the sentences a page shows; their takes are read ahead of use
//   canRecord    whether a press may open the audio editor here
//
// and on two DOM events: the page says `hc-sentence` (bubbling, with the
// sentence), and this bee says `hc-dubs-changed` on the window when a take is
// kept, put down, or read. The page names no module and this bee names no
// page: any page that marks its sentences this way can be dubbed.
//
// MANAGE (jwize, 2026-12-02: "edit the lines on the presentation while in the
// manage mode and then also dictate and record our voice"): the page's Manage
// button calls `edit(on)`, the same switch the word `dub` throws, and reads
// `editing` back. Off on every load, as the word always was.
//
// THE AUDIO API (dub-voice.ts): `voice` says a sentence's words through
// OpenRouter in the voice of your sample, and `voiceUnvoiced` does it for
// every sentence whose words you changed and whose sound is older than them.

import { Drone, EffectBus } from '@hypercomb/core'
import { DUB_POOL, asDubRecord, asSoundbank, foldSentence, putDub, readDub, soundStateOf, soundbankOf, unvoiced, type DubRecord, type DubStore, type SoundState, type Soundbank } from './dub-bank.js'
import { CLONE_MODEL, SAMPLE_CLIPS, asSayRules, hasSpeechKey, secondsOf, speakWithOwnKey, spokenOf, wavClip, type SayRule, type VoicedAll, type VoiceOutcome } from './dub-voice.js'
import { bankFor, claimDubPool, hostOf, publishSoundbank, readSoundbanksFrom, readTake, type DubPublishDeps, type OfferedBank } from './dub-network.js'
import { DubQueenBee } from './dub.queen.js'
import { setHiveRoot } from '../sharing/hive-pointer.js'
import { PUBLIC_CONTENT_HOSTS } from '../sharing/hive-link.js'
import { zoneDoor } from '../sharing/zone-door.js'
import { listCommunityHosts } from '../sharing/community-hosts.js'
import { originUrl } from '../sharing/published-pools.js'

const STORE_KEY = '@hypercomb.social/Store'
const HOST_SYNC_KEY = '@diamondcoreprocessor.com/HostSyncService'
export const DUB_BANK_KEY = '@diamondcoreprocessor.com/DubBank'

/** What the page says of a pressed sentence: `say` is what it shows now,
 *  `original` the words it was built with (the same unless reworded), and
 *  `rules` how its voice reads what is written (pronunciations.json). */
type Sentence = { key?: unknown; say?: unknown; original?: unknown; at?: unknown; of?: unknown; rules?: unknown; follow?: unknown }

type FullStore = DubStore & {
  getResourceLocal?: (signature: string) => Promise<Blob | null>
  putResource?: (blob: Blob, options?: { emit?: boolean }) => Promise<string>
}
type HostSyncLike = {
  publishAtoms?(host: string, sigs: readonly string[], bytesOf: (sig: string) => Promise<Uint8Array | null>):
    Promise<{ ok: true; sent: number; held: number } | { ok: false; error: string }>
}

const iocGet = <T>(key: string): T | undefined =>
  (window as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined
const store = (): FullStore | undefined => iocGet<FullStore>(STORE_KEY)

const t = (key: string, fallback: string, params?: Record<string, string | number>): string => {
  const fill = (text: string): string =>
    params ? text.replace(/\{(\w+)\}/g, (whole, name: string) => name in params ? String(params[name]) : whole) : text
  const i18n = iocGet<{ t?: (key: string, params?: Record<string, string | number>) => string }>('@hypercomb.social/I18n')
  const said = i18n?.t?.(key, params)
  return said && said !== key ? said : fill(fallback)
}

const toast = (message: string, type: 'info' | 'success' | 'warning' = 'info'): void => {
  EffectBus.emit('toast:show', { type, title: '/dub', message, duration: 6000 })
}

const SIG = /^[a-f0-9]{64}$/
/** The pool's own documents, beside the per-sentence records. */
const INDEX_DOC = 'index'
const BANKS_DOC = 'banks'
const CHOICE_DOC = 'choice'
/** Your voice sample: the recording the audio API clones from. */
const SAMPLE_DOC = 'sample'
/** The choice that means "no bank: my own takes, and the page's voice". */
export const NO_BANK = '-'

/** The editor's module, once a press has loaded it (never at boot). */
type RecorderView = typeof import('./dub-recorder.js')

const visitor = (): boolean => {
  try { return document.documentElement.dataset['hypercombMode'] === 'visitor' } catch { return true }
}

/** The bank as the page sees it. */
export class DubBank {
  /** Sentence → the object URL of the take that plays ('' once resolved to none). */
  readonly #urls = new Map<string, string>()
  /** Sentence → the words shown in place of the page's own ('' for none). */
  readonly #texts = new Map<string, string>()
  /** Sentence → your own record, once read. */
  readonly #records = new Map<string, DubRecord>()
  readonly #reading = new Map<string, Promise<void>>()
  /** Every sentence a page has asked about this session, to re-resolve on a change. */
  readonly #wanted = new Set<string>()
  /** The sentences you hold a record for. */
  #index = new Set<string>()
  #offered: OfferedBank[] = []
  /** '' the default, NO_BANK, or a bank's signature. */
  #chosen = ''
  #loaded: Promise<void> | null = null
  readonly #onEdit: (on: boolean) => void

  constructor(onEdit: (on: boolean) => void = on => { this.editing = on && !visitor() }) {
    this.#onEdit = onEdit
  }

  /** The audio editor's switch. Off on every load; the word `dub` turns it on
   *  for the session (dub.queen.ts). Never persisted: an authoring tool left on
   *  must not be waiting in the next session, or in anything published. */
  editing = false

  /** The page's Manage button: the same switch as the word, thrown at once so
   *  a press on a sentence right after it already records. */
  edit = (on: boolean): void => { this.#onEdit(on) }

  /** A press opens the editor only while it is on. A visitor's page plays; it
   *  never records, whatever the switch says. A browser with no microphone
   *  still opens it: the words, a file of your own and the audio API need none
   *  (the editor hides Record there). */
  get canRecord(): boolean {
    if (!this.editing || visitor()) return false
    return true
  }

  urlOf = (key: string): string => this.#urls.get(key) ?? ''

  /** The sentence's words when they were edited in place, or '' for the page's own. */
  textOf = (key: string): string => this.#texts.get(key) ?? ''

  /** What plays for a sentence, for the Manage editor and the page's sentence
   *  list: the page's voice, your recording, a take the audio API made, or a
   *  soundbank's; and whether it says other words than the ones shown. Null
   *  until the sentence has been read (`want`). */
  stateOf = (key: string): SoundState | null => {
    if (!this.#urls.has(key) && !this.#records.has(key)) return null
    return soundStateOf(this.#records.get(key), !!this.#urls.get(key))
  }

  /** Read the takes of these sentences ahead of their use. */
  want = (keys: readonly string[]): void => {
    const fresh = [...new Set(keys)].filter(key => SIG.test(key) && !this.#urls.has(key) && !this.#reading.has(key))
    for (const key of fresh) this.#wanted.add(key)
    if (!fresh.length) return
    void Promise.all(fresh.map(key => this.#read(key))).then(() => {
      if (fresh.some(key => this.#urls.get(key) || this.#texts.get(key))) this.#changed()
    })
  }

  // ── the pool's own documents ──────────────────────────────────────────────

  async #doc<T>(subKey: string): Promise<T | null> {
    try {
      const held = store()
      const pool = await held?.getPool?.(DUB_POOL)
      const bytes = pool ? await held?.getPoolDoc?.(pool, subKey) : null
      return bytes ? JSON.parse(new TextDecoder().decode(bytes)) as T : null
    } catch { return null }
  }

  async #putDoc(subKey: string, value: unknown): Promise<boolean> {
    try {
      const held = store()
      const pool = await held?.getPool?.(DUB_POOL)
      if (!pool || !held?.putPoolDoc) return false
      const bytes = new TextEncoder().encode(JSON.stringify(value)).buffer as ArrayBuffer
      return !!(await held.putPoolDoc(pool, bytes, subKey, { keep: 'current' }))
    } catch { return false }
  }

  /** What this hive remembers between sessions: which sentences are yours, the
   *  banks hosts have offered, and the one you chose. Read once. */
  #load(): Promise<void> {
    return this.#loaded ??= (async () => {
      const index = await this.#doc<{ keys?: unknown }>(INDEX_DOC)
      this.#index = new Set((Array.isArray(index?.keys) ? index!.keys as unknown[] : []).filter((key): key is string => typeof key === 'string' && SIG.test(key)))
      const choice = await this.#doc<{ bank?: unknown }>(CHOICE_DOC)
      const bank = String(choice?.bank ?? '')
      this.#chosen = bank === NO_BANK || SIG.test(bank) ? bank : ''
      const banks = await this.#doc<{ banks?: unknown }>(BANKS_DOC)
      for (const row of (Array.isArray(banks?.banks) ? banks!.banks as Array<{ sig?: unknown; origin?: unknown; bank?: unknown }> : [])) {
        const bankDoc = asSoundbank(row?.bank)
        const sig = String(row?.sig ?? '')
        if (bankDoc && SIG.test(sig) && typeof row?.origin === 'string' && !this.#offered.some(offer => offer.sig === sig)) {
          this.#offered.push({ sig, origin: row.origin, bank: bankDoc })
        }
      }
    })()
  }

  #read(key: string): Promise<void> {
    const reading = (async () => {
      await this.#load()
      if (!this.#records.has(key)) {
        const record = await readDub(store(), key)
        if (record) this.#records.set(key, record)
      }
      await this.#resolve(key)
    })().finally(() => this.#reading.delete(key))
    this.#reading.set(key, reading)
    return reading
  }

  /** Decide what plays and shows for a sentence, by the order in the header. */
  async #resolve(key: string): Promise<void> {
    const before = this.#urls.get(key)
    let url = ''
    let text = ''
    const own = this.#records.get(key)
    if (own) {
      text = own.reworded ? own.text : ''
      if (own.voice) {
        const blob = await store()?.getResource?.(own.voice).catch(() => null)
        if (blob) url = URL.createObjectURL(own.type ? new Blob([blob], { type: own.type }) : blob)
      }
    } else if (this.#chosen !== NO_BANK) {
      const offer = bankFor(key, this.#offered, this.#chosen, typeof location === 'undefined' ? '' : location.host)
      const entry = offer?.bank.voices[key]
      if (offer && entry) {
        text = entry.text ?? ''
        if (entry.voice) {
          const bytes = await readTake(offer.origin, entry.voice)
          if (bytes) url = URL.createObjectURL(new Blob([bytes], entry.type ? { type: entry.type } : undefined))
        }
      }
    }
    this.#urls.set(key, url)
    this.#texts.set(key, text)
    if (before) URL.revokeObjectURL(before)
  }

  /** Resolve every sentence a page has asked about again, then say so. */
  async #resolveAll(): Promise<void> {
    await Promise.all([...this.#wanted].map(key => this.#resolve(key)))
    this.#changed()
  }

  /**
   * Save what changed for a sentence, as one record:
   *   take    a Blob keeps that take; null puts the kept one down (the page's
   *           own voice plays); left out, the take already kept stays.
   *   text    the sentence's words now. Different from the page's own
   *           (`sentence.say`) they are shown and read in their place; the
   *           same, the page's words stand again.
   *   made    who made a new take: left out for your own recording or file,
   *           `openrouter:<model>` for one the audio API voiced.
   * A new take is read from the words it is kept with; new words with no new
   * take leave the kept take saying the words before (`read`).
   */
  keep = async (
    sentence: { key: string; say: string },
    change: { take?: Blob | null; seconds?: number; text?: string; made?: string },
  ): Promise<boolean> => {
    const held = store()
    if (!held?.putResource) return false
    try {
      await this.#load()
      const before = this.#records.get(sentence.key) ?? await readDub(held, sentence.key)
      const voice = change.take === undefined ? (before?.voice ?? '') : change.take ? await held.putResource(change.take) : ''
      const type = change.take === undefined ? (before?.type ?? '') : (change.take?.type ?? '')
      const seconds = change.take === undefined ? (before?.seconds ?? 0) : change.take ? (change.seconds ?? 0) : 0
      const words = foldSentence(change.text ?? (before?.reworded ? before.text : sentence.say))
      const reworded = !!words && words !== foldSentence(sentence.say)
      const text = reworded ? words : foldSentence(sentence.say)
      const read = !voice ? undefined : change.take ? text : (before?.read ?? (before?.voice ? foldSentence(before.text || sentence.say) : undefined))
      const made = !voice ? undefined : change.take ? change.made : before?.made
      return await this.#write({
        kind: 'presentation:dub', v: 1, say: sentence.key, text,
        voice, type, seconds, at: Date.now(), ...(reworded ? { reworded: true } : {}),
        ...(read !== undefined ? { read } : {}), ...(made ? { made } : {}),
      })
    } catch { return false }
  }

  /** Put a record down, keep the index, and tell the pages. */
  async #write(record: DubRecord): Promise<boolean> {
    const held = store()
    if (!(await putDub(held, record))) return false
    this.#records.set(record.say, record)
    if (!this.#index.has(record.say)) {
      this.#index.add(record.say)
      await this.#putDoc(INDEX_DOC, { keys: [...this.#index].sort() })
    }
    this.#wanted.add(record.say)
    await this.#resolve(record.say)
    this.#changed()
    return true
  }

  // ── the audio API ─────────────────────────────────────────────────────────

  /** Whether you have kept a voice sample. */
  hasSample = async (): Promise<boolean> => {
    const sample = await this.#doc<{ voice?: unknown }>(SAMPLE_DOC)
    return typeof sample?.voice === 'string' && SIG.test(sample.voice)
  }

  /** Keep a recording as your voice sample: the voice the audio API speaks in. */
  setSample = async (take: Blob, seconds: number): Promise<boolean> => {
    const held = store()
    if (!held?.putResource) return false
    try {
      const voice = await held.putResource(take)
      return await this.#putDoc(SAMPLE_DOC, { voice, type: take.type, seconds, at: Date.now() })
    } catch { return false }
  }

  /** The clips the audio API clones from: your sample, else your own longest
   *  kept takes (never one it made itself). */
  async #clips(): Promise<string[]> {
    await this.#load()
    const held = store()
    const blobs: Blob[] = []
    const sample = await this.#doc<{ voice?: unknown; type?: unknown }>(SAMPLE_DOC)
    if (typeof sample?.voice === 'string' && SIG.test(sample.voice)) {
      const blob = await held?.getResource?.(sample.voice).catch(() => null)
      if (blob) blobs.push(typeof sample.type === 'string' && sample.type ? new Blob([blob], { type: sample.type }) : blob)
    }
    if (!blobs.length) {
      const own: DubRecord[] = []
      for (const key of this.#index) {
        const record = this.#records.get(key) ?? await readDub(held, key)
        if (record?.voice && !record.made) own.push(record)
      }
      for (const record of own.sort((a, b) => b.seconds - a.seconds).slice(0, SAMPLE_CLIPS)) {
        const blob = await held?.getResource?.(record.voice).catch(() => null)
        if (blob) blobs.push(record.type ? new Blob([blob], { type: record.type }) : blob)
      }
    }
    const clips: string[] = []
    for (const blob of blobs) { const clip = await wavClip(blob); if (clip) clips.push(clip) }
    return clips
  }

  /** Say `text` through the audio API in your voice. The take comes back to be
   *  heard; nothing is kept here. */
  voice = async (text: string, rules: readonly SayRule[] = []): Promise<VoiceOutcome> => {
    if (!hasSpeechKey()) return { ok: false, missing: 'key', error: 'no OpenRouter key' }
    const clips = await this.#clips()
    if (!clips.length) return { ok: false, missing: 'sample', error: 'no sample of your voice' }
    return speakWithOwnKey(spokenOf(text, rules), clips)
  }

  /** Your sentences whose words changed and whose sound does not say them yet;
   *  with `keys`, only those sentences (the scene the editor is open on). */
  unvoiced = async (keys?: readonly string[]): Promise<DubRecord[]> => {
    await this.#load()
    const held = store()
    const records: DubRecord[] = []
    const only = keys ? new Set(keys) : null
    for (const key of this.#index) {
      if (only && !only.has(key)) continue
      const record = this.#records.get(key) ?? await readDub(held, key)
      if (record) { this.#records.set(key, record); records.push(record) }
    }
    return unvoiced(records)
  }

  /** Voice every sentence in `unvoiced` (of `keys` when given), one at a time,
   *  and keep each take. Stops at the first refusal, since the next would be
   *  refused the same way, and between sentences when `stop` says so: each
   *  take is the participant's own credit spent. */
  voiceUnvoiced = async (
    rules: readonly SayRule[],
    progress: (done: number, of: number) => void = () => undefined,
    keys?: readonly string[],
    stop: () => boolean = () => false,
  ): Promise<VoicedAll> => {
    const todo = await this.unvoiced(keys)
    let voiced = 0
    for (const record of todo) {
      if (stop()) break
      progress(voiced, todo.length)
      const outcome = await this.voice(record.text, rules)
      if (!outcome.ok) return { voiced, of: todo.length, error: outcome.error, ...('missing' in outcome ? { missing: outcome.missing } : {}) }
      const held = store()
      if (!held?.putResource) return { voiced, of: todo.length, error: 'the store is not loaded' }
      const voice = await held.putResource(outcome.take)
      const seconds = await secondsOf(outcome.take)
      const text = foldSentence(record.text)
      if (!(await this.#write({ ...record, voice, type: outcome.take.type, seconds, at: Date.now(), read: text, made: `openrouter:${CLONE_MODEL}` }))) {
        return { voiced, of: todo.length, error: 'the take could not be kept' }
      }
      voiced++
    }
    progress(voiced, todo.length)
    return { voiced, of: todo.length }
  }

  // ── banks ─────────────────────────────────────────────────────────────────

  /** Your own bank: every sentence you hold a take or new words for. */
  ownBank = async (name: string): Promise<Soundbank> => {
    await this.#load()
    const held = store()
    const records: DubRecord[] = []
    for (const key of this.#index) {
      const record = this.#records.get(key) ?? await readDub(held, key)
      const read = record ? asDubRecord(record) : null
      if (read) records.push(read)
    }
    return soundbankOf(records, name, Date.now())
  }

  /** The banks hosts have offered, newest first, and which one is chosen. */
  banks = async (): Promise<{ offered: readonly OfferedBank[]; chosen: string }> => {
    await this.#load()
    return { offered: [...this.#offered].sort((a, b) => b.bank.at - a.bank.at), chosen: this.#chosen }
  }

  /** Take a bank a host offered. Yours stay on top of it. */
  accept = async (offers: readonly OfferedBank[]): Promise<number> => {
    await this.#load()
    let added = 0
    for (const offer of offers) {
      if (this.#offered.some(held => held.sig === offer.sig)) continue
      this.#offered.push(offer)
      added++
    }
    if (!added) return 0
    await this.#putDoc(BANKS_DOC, { banks: this.#offered })
    await this.#resolveAll()
    return added
  }

  /** Choose a bank by signature, NO_BANK for none, or '' for the default. */
  use = async (bank: string): Promise<boolean> => {
    await this.#load()
    if (bank !== '' && bank !== NO_BANK && !this.#offered.some(offer => offer.sig === bank)) return false
    this.#chosen = bank
    await this.#putDoc(CHOICE_DOC, { bank })
    await this.#resolveAll()
    return true
  }

  /** Tell every page showing sentences that the bank, or the switch, changed. */
  changed(): void { this.#changed() }

  #changed(): void {
    try { window.dispatchEvent(new CustomEvent('hc-dubs-changed')) } catch { /* no window */ }
  }
}

/** A host as a URL: loopback on http, everything else https. */
const hostUrl = (host: string): string => originUrl(zoneDoor(host))

/** What this hive publishes with: its store to put, its host service to ship, its key to stamp. */
const publishDeps = (): DubPublishDeps | null => {
  const held = store()
  const sync = iocGet<HostSyncLike>(HOST_SYNC_KEY)
  const putResource = held?.putResource?.bind(held)
  const publishAtoms = sync?.publishAtoms?.bind(sync)
  if (!putResource || !publishAtoms) return null
  const bytesOf = async (sig: string): Promise<Uint8Array | null> => {
    const blob = await (held?.getResourceLocal?.(sig).catch(() => null) ?? Promise.resolve(null))
      ?? await (held?.getResource?.(sig).catch(() => null) ?? Promise.resolve(null))
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null
  }
  return {
    put: (text, type) => putResource(new Blob([text], { type }), { emit: false }),
    publish: async (host, sigs) => { const done = await publishAtoms(host, sigs, bytesOf); return done.ok ? { ok: true } : { ok: false, error: done.error } },
    stamp: (host, key, sig) => setHiveRoot(host, key, sig),
  }
}

export class DubDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'presentation'
  override description = 'Fills a presentation\'s sentences from pools: your own takes and words, a bank you chose, or the host\'s. With the audio editor on, a press on a sentence records it in place.'

  protected override deps = {}
  protected override listens = ['dub:editing', 'dub:offer', 'dub:sync', 'dub:use', 'dub:banks']
  protected override emits = ['activity:log', 'toast:show']

  #bound = false
  /** The editor's module once loaded, so turning Manage off can ask an open
   *  editor, there and then, whether it holds a take you have not kept. */
  #view: RecorderView | null = null
  readonly #bank = new DubBank(on => this.#setEditing(on))
  #onSentence = (event: Event): void => { void this.#record(event) }

  protected override heartbeat = async (): Promise<void> => {
    if (this.#bound) return
    this.#bound = true
    window.ioc.register(DUB_BANK_KEY, this.#bank)
    document.addEventListener('hc-sentence', this.#onSentence)
    // A domain the participant learns may offer banks through the same probe
    // every published pool takes; placing the offer is what brings them in.
    claimDubPool(offer => { void this.#bank.accept([offer]) })
    // The bus lives for the session, so the editor starts off on every load;
    // an ask made before this bee was listening is replayed and still counts.
    this.onEffect<{ on?: boolean; toggle?: boolean }>('dub:editing', payload => {
      this.#setEditing(payload?.toggle ? !this.#bank.editing : payload?.on === true)
    })
    // The words are acts, never state: the queen sends them transient, so
    // nothing is replayed to a bee that loads later (an offer is never re-sent).
    this.onEffect<{ host?: string }>('dub:offer', payload => { void this.#offer(String(payload?.host ?? '')) })
    this.onEffect<{ host?: string }>('dub:sync', payload => { void this.#sync(String(payload?.host ?? '')) })
    this.onEffect<{ bank?: string }>('dub:use', payload => { void this.#use(String(payload?.bank ?? '')) })
    this.onEffect('dub:banks', () => { void this.#list() })
  }

  /** Let go while the hive runs: the listener, the recorder if it is open. */
  override dispose(): void {
    document.removeEventListener('hc-sentence', this.#onSentence)
    window.ioc.unregister?.(DUB_BANK_KEY)
    this.#view?.closeDubRecorder()
    this.#bound = false
  }

  #setEditing(on: boolean): void {
    const next = on && !visitor()
    if (this.#bank.editing === next) return
    // ONE WAY OUT, AND IT NEVER THROWS WORK AWAY: Done on the page, Done in the
    // editor and `dub off` all land here. An editor holding a take you have not
    // kept, or words you have not saved, asks first and leaves Manage on; its
    // answer (keep or throw away) comes back here to finish leaving.
    if (!next && this.#view && !this.#view.leaveDubRecorder(() => this.#setEditing(false))) return
    this.#bank.editing = next
    if (!next) this.#view?.closeDubRecorder()
    this.#bank.changed()
    EffectBus.emit('activity:log', { message: next
      ? t('dub.on', 'Audio editor on: press a sentence to record it or edit its words')
      : t('dub.off', 'Audio editor off') })
  }

  /** `dub offer @host`: your bank, its takes, and the pointer under your key. */
  async #offer(rawHost: string): Promise<void> {
    // A WRITE goes only to the host the participant names — there is no default.
    const host = zoneDoor(rawHost)
    if (!host) { toast(t('dub.nohost', 'Your soundbank was not offered: no host is named. Say dub offer @<host>.'), 'warning'); return }
    const deps = publishDeps()
    if (!deps) { toast(t('dub.unoffered', 'Your soundbank was not offered: {reason}', { reason: 'the store or the host service is not loaded' }), 'warning'); return }
    const bank = await this.#bank.ownBank(hostOf(typeof location === 'undefined' ? '' : location.host))
    const done = await publishSoundbank(host, bank, deps)
    if (!done.ok) { toast(t('dub.unoffered', 'Your soundbank was not offered: {reason}', { reason: done.error }), 'warning'); return }
    toast(t('dub.offered', 'Offered your soundbank to {host}: {count} sentences, {takes} takes, under your key. The host lists it once its operator lists presentation:dubs.', {
      host, count: Object.keys(bank.voices).length, takes: done.takes,
    }), 'success')
    EffectBus.emit('dub:offered', { host, bank: done.sig, sentences: Object.keys(bank.voices).length })
  }

  /** `dub sync [@host]`: read the banks the hosts you follow carry. */
  async #sync(rawHost: string): Promise<void> {
    const named = zoneDoor(rawHost)
    const here = typeof location === 'undefined' ? '' : location.host
    const hosts = [...new Set([...(named ? [named] : []), here, ...PUBLIC_CONTENT_HOSTS, ...(await listCommunityHosts().catch(() => []))].map(zoneDoor).filter(Boolean))]
    let answered = 0
    const found: OfferedBank[] = []
    for (const host of hosts) {
      const read = await readSoundbanksFrom(hostUrl(host))
      if (read.answered) answered++
      found.push(...read.banks)
    }
    const added = await this.#bank.accept(found)
    if (!found.length) { toast(t('dub.nosync', 'No soundbanks found on {hosts} hosts.', { hosts: answered }), 'warning'); return }
    toast(t('dub.synced', 'Found {count} soundbanks on {hosts} hosts, {added} new. Say dub banks to see them.', { count: found.length, hosts: answered, added }), 'success')
  }

  /** `dub use <name|signature|default|none>`. */
  async #use(raw: string): Promise<void> {
    const word = raw.trim().toLowerCase()
    const { offered } = await this.#bank.banks()
    const bank = word === '' || word === 'default' ? ''
      : word === 'none' || word === 'mine' ? NO_BANK
        : offered.find(offer => offer.sig === word || offer.sig.startsWith(word) || offer.bank.name.toLowerCase() === word || hostOf(offer.origin) === word)?.sig
    if (bank === undefined || !(await this.#bank.use(bank))) {
      toast(t('dub.nobank', 'No soundbank answers to "{name}". Say dub banks to see the ones you have.', { name: raw.trim() }), 'warning')
      return
    }
    toast(bank === '' ? t('dub.use-default', 'Sentences play the host\'s soundbank again, under your own takes.')
      : bank === NO_BANK ? t('dub.use-none', 'Only your own takes play; every other sentence keeps the voice it was built with.')
        : t('dub.use-bank', 'Sentences play the soundbank you chose, under your own takes.'), 'success')
  }

  /** `dub banks`: what you have, and which one plays. */
  async #list(): Promise<void> {
    const { offered, chosen } = await this.#bank.banks()
    if (!offered.length) { toast(t('dub.nobanks', 'You have no soundbanks from a host yet. Say dub sync to look.')); return }
    const lines = offered.map(offer =>
      `${offer.sig === chosen ? '● ' : ''}${offer.bank.name || offer.sig.slice(0, 8)} @${hostOf(offer.origin)} (${Object.keys(offer.bank.voices).length})`)
    toast(lines.join(' · '))
  }

  async #record(event: Event): Promise<void> {
    const detail = (event as CustomEvent<Sentence>).detail
    const key = String(detail?.key ?? '')
    const say = String(detail?.say ?? '')
    if (!SIG.test(key) || !say.trim() || !this.#bank.canRecord) return
    const view = this.#view ??= await import('./dub-recorder.js')
    // Manage may have gone off while the editor was loading: it opens only while it is on.
    if (!this.#bank.canRecord) return
    const { openDubRecorder } = view
    // The record is placed against the words the page was built with.
    const original = String(detail?.original ?? '').trim() || say
    const sentence = { key, say: original }
    // How the page's voice reads what is written, so a voiced take says it the same way.
    const rules = asSayRules(detail?.rules)
    const at = Number(detail?.at) || 0
    // The scene of the page that asked: the editor leaves when it does, steps
    // through its sentences by pressing the page's own sentence buttons (every
    // planted page has them), and reads the scene's sentences from its steps.
    const above = event.target instanceof Element ? event.target.querySelector('.scene') : null
    const steps = sceneSteps(above)
    const keys = steps.map(step => step.key).filter(sceneKey => SIG.test(sceneKey))
    // A sentence the page was built with no voice for plays nothing until it has a take.
    const voiced = steps.length ? !!steps[at]?.voice : true
    openDubRecorder({
      key,
      say,
      original,
      at,
      of: Number(detail?.of) || 1,
      follow: detail?.follow === true,
      voiced,
      kept: this.#bank.urlOf(key),
      current: () => this.#bank.urlOf(key),
      sound: () => {
        const state = this.#bank.stateOf(key) ?? { sound: 'page' as const, seconds: 0, stale: false }
        // Nothing plays, so nothing says earlier words.
        return state.sound === 'page' && !voiced ? { ...state, sound: 'none' as const, stale: false } : state
      },
      above,
      step: above ? (delta: number) => {
        const row = above.querySelectorAll('.say')[at + delta]
        if (row instanceof HTMLElement) row.click()
      } : undefined,
      done: () => this.#setEditing(false),
      canVoice: () => hasSpeechKey(),
      t,
      keep: async (take, seconds, text, made) => {
        const ok = await this.#bank.keep(sentence, { take, seconds, text, ...(made ? { made } : {}) })
        if (ok) EffectBus.emit('activity:log', { message: t('dub.kept', 'Your take is this sentence\'s voice now') })
        return ok
      },
      voice: text => this.#bank.voice(text, rules),
      made: `openrouter:${CLONE_MODEL}`,
      setSample: async (take, seconds) => {
        const ok = await this.#bank.setSample(take, seconds)
        if (ok) EffectBus.emit('activity:log', { message: t('dub.sample-kept', 'Voice it with AI speaks in this sample of your voice now') })
        return ok
      },
      // The changed sentences of THIS scene: one press spends your credit on
      // what you can see, never on every scene you ever reworded.
      unvoiced: async () => (await this.#bank.unvoiced(keys)).length,
      voiceUnvoiced: (progress, stop) => this.#bank.voiceUnvoiced(rules, progress, keys, stop),
      reword: async (text) => {
        const ok = await this.#bank.keep(sentence, { text })
        if (ok) EffectBus.emit('activity:log', { message: t('dub.reworded', 'The sentence reads your words now') })
        return ok
      },
      originalVoice: async () => {
        const ok = await this.#bank.keep(sentence, { take: null })
        if (ok) EffectBus.emit('activity:log', { message: voiced ? t('dub.put-down', "The page's voice plays again") : t('dub.removed', 'This sentence has no voice now') })
        return ok
      },
    })
  }
}

/** A scene's sentences as the page carries them: its steps, in order. */
const sceneSteps = (scene: Element | null): Array<{ key: string; voice: unknown }> => {
  try {
    const steps = JSON.parse(scene?.querySelector('script[type="application/json"]')?.textContent ?? '[]') as unknown
    return Array.isArray(steps) ? steps.map(step => ({ key: String((step as { key?: unknown })?.key ?? ''), voice: (step as { voice?: unknown })?.voice ?? null })) : []
  } catch { return [] }
}

const _dub = new DubDrone()
window.ioc.register('@diamondcoreprocessor.com/DubDrone', _dub)
// THE BEE WIRES: the word that turns the audio editor on and off is this
// feature's, so this module registers it.
window.ioc.register('@diamondcoreprocessor.com/DubQueenBee', new DubQueenBee())
