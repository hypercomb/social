// revolucionstyle.com/journal/night/journal-night.drone.ts
//
// The lounge night's one bee (W3-08). It answers the effect `journal:night`
// and sleeps until it is said. Two things say it:
//
//   A SURFACE, with a structured ask: `{ at, act, host, event, ... }`. A
//   stamp, a wall or the phone page that wants a night announced, its room
//   opened, its code shown or everything under it read asks here and hears
//   `journal:night:answered`. No surface imports this directory.
//   THE LINE: `{ word: 'night', segments, rest, at }`, read by journal-night.ts
//   `parseNightLine`. NOT REACHABLE YET, and not by adding a sub-word alone.
//   A night's line carries colons (`19:30`, `: <name>`), a dotted host and the
//   words open, close, keep, list and code. The journal's queen (decor/scene/
//   journal.queen.ts, the Scene steward's) does not keep her arguments as said
//   (`rawArgs`), so the command line reads a colon as tag grammar and never
//   calls her, walks the dots, and runs every behaviour word on the line as an
//   act of its own. `journal night ...` works only once the journal word keeps
//   its arguments verbatim (which changes how new, posts, wall, here, unmark
//   and off are read, and is that steward's decision), or the night is given a
//   word of its own that does, as calendar/event.queen.ts is. Until one is
//   chosen, only a surface's structured ask reaches this bee.
//
// SO NO SENTENCE TEACHES A LINE. Every refusal says what to do next as a
// surface does it (keep that night first, open the night's room once more,
// let the earlier room go), never as a line to type; journal-night.spec.ts
// holds every locale to that. Wiring the line is a MERGE CONDITION for the
// first surface that asks `journal:night`, not a note: that surface does not
// land until the line reaches this bee verbatim, or until it is agreed the
// night has no line at all. Only then may a sentence name a line again.
//
// AN ASK IS ANSWERED ONCE. The replay that wakes this bee is also what a later
// subscriber would hear long after the ask was answered, so each ask's own
// `at` is answered at most once.
//
// IT WRITES ONLY WHAT IT WAS ASKED. Announcing, opening, closing and keeping
// sign the leader's own index on the host the ask names; there is no default
// host. Reading signs nothing. Opening a real room for real people is the
// owner's act (the master plan's OA-14): this bee does it when the leader
// presses, never on its own.
//
// It registers itself and nothing else. What a night is lives in
// journal-night.ts; what is done with one in journal-night-flows.ts, loaded
// when a night is first asked for.

import { Drone } from '@hypercomb/core'
import type { Going } from '../../../calendar/event.js'
import { NIGHT_ACTS, nightWord, parseNightLine, type NightAct, type NightAsk } from './journal-night.js'
import type { JournalNightDeps } from './journal-night-flows.js'

const DRONE_KEY = '@revolucionstyle.com/JournalNightDrone'
const ANSWERED = 'journal:night:answered'
/** The journal's own mark in the activity log (decor/scene/journal.queen.ts says the same one). */
const ICON = 'local_fire_department'
/** Nights one `list` sentence names, and so the nights whose doors are asked how many are coming. */
const LISTED_MAX = 8

/** What is asked of a night. `at` is the ask's own moment: an ask is answered once. */
export interface NightAsked {
  readonly at: number
  // The line's shape (decor/scene/sub-words.ts JournalSubWordAsked).
  readonly word?: string
  readonly segments?: readonly string[]
  readonly rest?: string
  // A surface's shape.
  readonly act?: NightAct
  /** The host the leader's index is kept on. */
  readonly host?: string
  /** The night, by its signature or its day. */
  readonly event?: string
  /** Whose night it is, when not the asker's own: a key. */
  readonly by?: string
  /** A room's code, to read its night as a guest. */
  readonly link?: string
  /** A night to announce: its `series` and `door` may be left to the tile it is asked on and the host. */
  readonly night?: Partial<NightAsk>
  /** Who is coming. */
  readonly name?: string
  readonly going?: Going
  /** The page a room's code opens. */
  readonly page?: string
  /** Open though the page's last room still holds smokes not brought home. */
  readonly letGo?: boolean
}

/** What was answered: the ask's own `at`, a sentence, and what the flow answered (journal-night-flows.ts). */
export interface NightAnswered {
  readonly at: number
  readonly act: NightAct | ''
  readonly ok: boolean
  readonly said: string
  readonly result?: unknown
}

type Flows = typeof import('./journal-night-flows.js')
type Told = { readonly ok: boolean; readonly said?: string; readonly reason?: string }

const isAct = (value: unknown): value is NightAct => (NIGHT_ACTS as readonly unknown[]).includes(value)
const sentenceOf = (told: Told): string => (told.ok ? told.said : told.reason) ?? ''

export class JournalNightDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'journal'
  public override description =
    'A lounge night: an evening announced as a meeting, with a room whose code takes smokes from a phone, and everything posted that night gathered under it.'

  // The effect is spelled out here and where it is subscribed, never through a
  // constant: the build reads both as written (scripts/passive-queen.ts
  // `effectSleeper`), and a bee whose wake effect it cannot read is loaded at
  // startup with everything it imports. journal-night.drone.spec.ts holds this
  // file to that rule.
  readonly wakesOn: readonly string[] = ['journal:night']

  protected override deps = {}
  protected override listens: string[] = ['journal:night']
  protected override emits: string[] = [ANSWERED, 'activity:log']

  /** What the flows reach for. A spec hands its own in; the hive's own stand in for the rest. */
  flowDeps: JournalNightDeps = {}
  /** The flows, loaded on the first ask. A spec hands its own in. */
  flows: () => Promise<Flows> = () => import('./journal-night-flows.js')
  #answered = new Set<number>()

  constructor() {
    super()
    this.onEffect<NightAsked>('journal:night', asked => { void this.#heard(asked) })
  }

  async #heard(asked: NightAsked | undefined): Promise<void> {
    const at = Number(asked?.at)
    if (!asked || !Number.isFinite(at) || this.#answered.has(at)) return
    this.#answered.add(at)
    const answered = await this.answer(asked)
    this.emitEffect(ANSWERED, answered)
    if (answered.said) this.emitEffect('activity:log', { message: answered.said, icon: ICON })
  }

  /** Answer one ask. Never throws. A surface that holds this bee may ask directly and say the sentence its own way. */
  async answer(asked: NightAsked): Promise<NightAnswered> {
    const at = Number(asked?.at)
    const ask = this.#read(asked)
    const act = ask.act ?? ''
    const done = (told: Told, result: unknown = told): NightAnswered => ({ at, act, ok: told.ok, said: sentenceOf(told), result })
    const refused = (said: string): NightAnswered => ({ at, act, ok: false, said })
    try {
      if (!act) return refused(nightWord('journal.night.refusal.line'))
      const flows = await this.flows()
      const deps = this.flowDeps
      if (act === 'read' && ask.link) return done(await flows.readNightByCode(ask.link, deps))
      const host = String(ask.host ?? '').trim()
      if (!host) return refused(nightWord('journal.night.refusal.host'))
      const series = String(ask.night?.series ?? ask.segments?.[ask.segments.length - 1] ?? '').trim().toLowerCase()

      if (act === 'announce') {
        const night = ask.night ?? {}
        return done(await flows.announceNight({
          host, series,
          title: night.title || nightWord('journal.night.type'),
          date: night.date ?? '', where: night.where ?? '',
          ...(night.time ? { time: night.time } : {}), ...(night.ends ? { ends: night.ends } : {}),
          ...(night.type ? { type: night.type } : {}), ...(night.door ? { door: night.door } : {}),
          ...(night.replaces ? { replaces: night.replaces } : {}),
        }, deps))
      }

      if (act === 'list') {
        const read = await flows.readNights({ host, ...(ask.by ? { by: ask.by } : {}), counts: LISTED_MAX }, deps)
        if (!read.ok) return done(read)
        if (!read.nights.length) return done({ ok: true, said: nightWord('journal.night.none', { host: read.host }) }, read)
        const nights = read.nights.slice(0, LISTED_MAX)
          .map(night => nightWord('journal.night.listed.one', { title: night.record.title, date: night.record.date, coming: night.coming ?? 0 }))
          .join(' ')
        return done({ ok: true, said: nightWord('journal.night.listed', { host: read.host, total: read.nights.length, nights }) }, read)
      }

      // Every other act is about one night, named by its signature or its day.
      const named = await flows.resolveNight({ host, ref: ask.event ?? '', series, ...(ask.by ? { by: ask.by } : {}) }, deps)
      if (!named.ok) return done(named)
      const one = { host: named.host, event: named.event }
      if (act === 'open') return done(await flows.openNightRoom({ ...one, ...(ask.page ? { page: ask.page } : {}), ...(ask.letGo ? { letGo: true } : {}) }, deps))
      if (act === 'code') return done(await flows.showNightCode(one, deps))
      if (act === 'close') return done(await flows.closeNightRoom(one, deps))
      if (act === 'keep') return done(await flows.keepNight(one, deps))
      if (act === 'coming' || act === 'arrived') {
        return done(await flows.joinNight({
          event: named.event, door: named.record.host, title: named.record.title,
          name: ask.name ?? '', going: act === 'arrived' ? 'here' : ask.going === 'no' ? 'no' : 'yes',
        }, deps))
      }
      return done(await flows.readNight({ ...one, ...(ask.by ? { by: ask.by } : {}) }, deps))
    } catch {
      return refused(nightWord('journal.night.refusal.failed'))
    }
  }

  /** An ask as a surface says it, whichever way it came: the line's words are read into the same shape. */
  #read(asked: NightAsked): NightAsked {
    if (isAct(asked?.act)) return asked
    if (typeof asked?.rest !== 'string') return { ...asked, at: Number(asked?.at) }
    const line = parseNightLine(asked.rest)
    if (!line.act) return { at: asked.at, ...(asked.segments ? { segments: asked.segments } : {}) }
    return {
      at: asked.at,
      act: line.act,
      ...(asked.segments ? { segments: asked.segments } : {}),
      ...(line.host ? { host: line.host } : {}),
      ...(line.ref ? { event: line.ref } : {}),
      ...(line.who ? { name: line.who } : {}),
      ...(line.letGo ? { letGo: true } : {}),
      ...(line.act === 'announce' ? {
        night: {
          date: line.date, where: line.where,
          ...(line.title ? { title: line.title } : {}), ...(line.time ? { time: line.time } : {}), ...(line.ends ? { ends: line.ends } : {}),
          ...(line.type ? { type: line.type } : {}), ...(line.replaces ? { replaces: line.replaces } : {}),
        },
      } : {}),
    }
  }
}

window.ioc.register(DRONE_KEY, new JournalNightDrone())
