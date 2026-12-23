// revolucionstyle.com/decor/artifacts/stamp/stamp-press.ts
//
// WHAT THE STAMP SAYS TO WHOEVER POSTS, AND WHAT IT IS TOLD BACK. Pure: no
// renderer, no store, no words of its own. The stamp's maker (stamp-decor.ts)
// keeps one `StampState` and folds into it what it is told; the post-press
// seam (scene/seams/post-press.ts, W2-17) is the one that posts.
//
// WHY A BUS AND NOT A HANDLE. The stage hands no one the instance it made,
// and where a tile's own code stands in, the frame holds a holder
// (kit/trait-code/trait-host.ts) that forwards only the contract's members.
// So the stamp says what a press meant on the core's EffectBus, by name, and
// is told back the same way: nothing has to hold the stamp, and nothing has
// to import it (D-38: every artifact is loaded only through the registry).
//
//   journal:stamp:press  the stamp → the seam. A press of the participant's
//                        own: `open` (the card was turned up: say how the
//                        entry stands), `post` (let the entry be read at
//                        `reach`, and nowhere wider), `take` (take back what
//                        was posted at `reach`), `shut` (the card was turned
//                        down: nothing is asked of the seam; the room sends
//                        the stamp it brought near to be read home, scene/
//                        seams/layout.ts, W3-R10). Each carries the `entry`
//                        the card it was pressed on stands for (the seam's
//                        own word for it, as the seam last said it; null
//                        while it has said none). It is sent TRANSIENT
//                        (`emitTransient`): a press is never replayed to a
//                        listener that arrives later, so nothing is posted
//                        but by a press made now (D-19). A `post` or `take`
//                        press also asks `use` of the frame, so
//                        `scenePostPress.pressed('stamp', 'use')` is called
//                        right after, with the press already sent.
//   journal:stamp:news   the seam → every stamp. Kept (last-value replay).
//                        Two kinds, told apart by `posted`:
//                        · A STANDING record (`posted` is there, a reach or
//                          null) says how the entry stands, WHOLE: a field it
//                          leaves out is the field's start (no others, no
//                          community, no circle known), never what a stamp
//                          knew before. Every stamp takes it, whichever stamp
//                          it names, so a stamp made again (a new room, the
//                          depth, a still, a swapped trait) shows where its
//                          entry stands from the record kept on the bus.
//                        · Any other news changes only the fields it names.
//                        `stamp` and `seq` say which press an answer ends;
//                        only the stamp that pressed ends its wait by it.
//   journal:stamp:said   the stamp → anyone. The card's words as one plain
//                        sentence each time they change, for a page mirror or
//                        an announcer: the card is painted, so assistive
//                        tools cannot read it.
//
// WHICH ENTRY. An artifact never sees the entry's tile or document (scene.ts
// `DecorDraft` reads and writes by word only), so the stamp cannot know its
// entry by itself: the seam names it (`entry`, its own key) in every standing
// record, the stamp echoes the one it shows in every press, and the seam
// refuses (answers `failed`, then the standing) a `post` or `take` that
// names an entry other than the one the scene stands at (one that names
// none is taken for that one). The seam's part: answer every
// `open` press, and every press it carried out, with a standing record for
// the entry the scene stands at, and send a fresh one whenever that entry
// changes (before a stage is made for it), so a record kept for another entry
// is replaced, whole, before the card can be read.
//
// THE REACHES (D-30) AND WHAT A POST MEANS. Only me is not a place a post
// goes: it is where an entry that is posted nowhere stands, so `posted` is
// a room circle, published, or null, and `me` is refused there. A press of
// the stamp makes the entry stand at the reach chosen on the card:
//   · chosen where it already stands: nothing is sent (the card says how to
//     take a post back, or to choose first);
//   · chosen only me while it is posted: the post is taken back (`take`);
//   · chosen a circle or published: `post` at that reach, and the seam takes
//     back first whatever is WIDER (published → circle unoffers it before it
//     shares it with the circle), so a press never leaves an entry readable
//     wider than the reach pressed.
// THE DEFAULT IS ONLY ME (D-19). A stamp starts with only me chosen and the
// choice is never kept on its tile. Where the seam says the entry is posted,
// the chosen reach follows it: that is the seam's word about the entry, not a
// remembered choice, so D-19 still holds for every entry posted nowhere.

/** The reaches, narrowest first (D-30). */
export const STAMP_REACHES = Object.freeze(['me', 'circle', 'published'] as const)
export type StampReach = typeof STAMP_REACHES[number]
/** Where a post can stand: every reach but only me. */
export type StampPostReach = Exclude<StampReach, 'me'>

export const isStampReach = (value: unknown): value is StampReach =>
  typeof value === 'string' && (STAMP_REACHES as readonly string[]).includes(value)
const isPostReach = (value: unknown): value is StampPostReach => value === 'circle' || value === 'published'

export const STAMP_PRESS_EFFECT = 'journal:stamp:press'
export const STAMP_NEWS_EFFECT = 'journal:stamp:news'
export const STAMP_SAID_EFFECT = 'journal:stamp:said'

/** What a press meant. */
export type StampPressKind = 'open' | 'post' | 'take' | 'shut'

/** A press, as the stamp sends it. `seq` counts the presses of one stamp
 *  that wait for an answer; news with that `seq` answers it. `stamp` tells
 *  two stamps apart (one artifact stands in several places). */
export interface StampPress {
  readonly stamp: string
  readonly seq: number
  readonly kind: StampPressKind
  readonly reach: StampReach
  /** The entry the card stands for, as the seam last named it; null while
   *  the seam has named none. */
  readonly entry: string | null
}

/** Where a room circle stands for this participant. */
export interface StampCircle {
  /** A room is joined, so its circle can read an entry. */
  readonly joined: boolean
  /** The room's name, to say whose secret it is. */
  readonly room?: string
}

/** What the seam tells the stamp. */
export interface StampNews {
  /** Which stamp's press it answers; left out, none. */
  readonly stamp?: string
  /** The press it answers; left out, none. */
  readonly seq?: number
  /** Where the entry is posted now; null, nowhere. Present, the news is a
   *  STANDING record and says the whole of how the entry stands. */
  readonly posted?: StampPostReach | null
  /** Which entry the standing is for: the seam's own key. */
  readonly entry?: string | null
  /** How many others wrote about this cigar. Shown only above zero. */
  readonly others?: number
  /** The published journal is also in a community: published reads "public". */
  readonly community?: boolean
  /** Where a room circle stands; null, not known. */
  readonly circle?: StampCircle | null
  /** The press is being carried out: keep waiting. */
  readonly busy?: boolean
  /** The press could not be done: nothing changed. */
  readonly failed?: boolean
}

/** How long a press waits for an answer before it says nothing was posted. */
export const STAMP_WAIT_SECONDS = 12
/** How much of a room's name the card shows; the rest is said aloud. */
export const STAMP_ROOM_SHOWN = 24

/** Where the card stands. */
export type StampStage = 'shut' | 'open' | 'pressing'

/** Why the last press changed nothing: it failed, or nobody answered. */
export type StampWhy = 'failed' | 'unheard'

export interface StampState {
  readonly stage: StampStage
  /** The reach chosen on the card. */
  readonly reach: StampReach
  /** Where the entry is posted (the seam's word); null, nowhere: only me. */
  readonly posted: StampPostReach | null
  /** The entry the standing is for (the seam's word). */
  readonly entry: string | null
  readonly others: number
  readonly community: boolean
  readonly circle: StampCircle | null
  /** The press waiting for its answer, and what it was. */
  readonly waiting: { readonly seq: number; readonly kind: 'post' | 'take'; readonly reach: StampReach; readonly since: number } | null
  readonly why: StampWhy | null
}

/** Every stamp starts here: the card turned down, only me chosen, nothing known. */
export const STAMP_START: StampState = Object.freeze({
  stage: 'shut', reach: 'me', posted: null, entry: null, others: 0, community: false, circle: null, waiting: null, why: null,
})

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

/** What came over the bus, read as news, or null where it is not news. A
 *  field of the wrong shape is left out, never trusted; `posted: 'me'` is
 *  the wrong shape (only me is where an entry posted nowhere stands). */
export function readNews(payload: unknown): StampNews | null {
  if (!isRecord(payload)) return null
  const news: { -readonly [K in keyof StampNews]: StampNews[K] } = {}
  if (typeof payload['stamp'] === 'string') news.stamp = payload['stamp']
  if (Number.isInteger(payload['seq'])) news.seq = payload['seq'] as number
  if (payload['posted'] === null || isPostReach(payload['posted'])) news.posted = payload['posted'] as StampPostReach | null
  const entry = payload['entry']
  if (entry === null) news.entry = null
  else if (typeof entry === 'string' && entry.trim()) news.entry = entry.trim().slice(0, 200)
  const others = payload['others']
  if (typeof others === 'number' && Number.isFinite(others) && others >= 0) news.others = Math.floor(others)
  if (typeof payload['community'] === 'boolean') news.community = payload['community']
  const circle = payload['circle']
  if (circle === null) news.circle = null
  else if (isRecord(circle) && typeof circle['joined'] === 'boolean') {
    const room = typeof circle['room'] === 'string' && circle['room'].trim() ? circle['room'].trim().slice(0, 80) : undefined
    news.circle = room ? { joined: circle['joined'], room } : { joined: circle['joined'] }
  }
  if (typeof payload['busy'] === 'boolean') news.busy = payload['busy']
  if (typeof payload['failed'] === 'boolean') news.failed = payload['failed']
  return news
}

/** Whether a reach can be chosen now: the circle only where a room is joined. */
export const stampCanReach = (state: Pick<StampState, 'circle'>, reach: StampReach): boolean =>
  reach !== 'circle' || !!state.circle?.joined

/** Where the entry can be read now: where it is posted, else only me. */
export const stampStanding = (state: Pick<StampState, 'posted'>): StampReach => state.posted ?? 'me'

/** What a press of the stamp sends now, or null where it sends nothing:
 *  the entry already stands at the chosen reach (D-19's only me included). */
export function stampPressFor(state: Pick<StampState, 'reach' | 'posted'>): { readonly kind: 'post' | 'take'; readonly reach: StampReach } | null {
  if (state.reach === stampStanding(state)) return null
  if (state.reach === 'me') return { kind: 'take', reach: state.posted! }
  return { kind: 'post', reach: state.reach }
}

/** Fold news into the state. How the entry stands is taken from any news,
 *  whichever stamp it names; a STANDING record (`posted` there) replaces all
 *  of it. Only an answer to this stamp's waiting press ends the wait. */
export function stampHeard(state: StampState, news: StampNews, me: string, now: number): StampState {
  const standing = news.posted !== undefined
  let next: StampState = standing
    ? {
      ...state,
      posted: news.posted ?? null,
      entry: news.entry ?? null,
      others: news.others ?? 0,
      community: news.community ?? false,
      circle: news.circle ?? null,
    }
    : {
      ...state,
      ...(news.entry !== undefined ? { entry: news.entry } : {}),
      ...(news.others !== undefined ? { others: news.others } : {}),
      ...(news.community !== undefined ? { community: news.community } : {}),
      ...(news.circle !== undefined ? { circle: news.circle } : {}),
    }
  // Where the seam says the entry now stands, the choice follows it.
  if (next.posted !== state.posted) next = { ...next, reach: stampStanding(next) }
  // A circle that can no longer be read by leaves the choice at only me.
  if (next.reach === 'circle' && !stampCanReach(next, 'circle')) next = { ...next, reach: 'me' }
  const waiting = state.waiting
  const mine = news.stamp === undefined || news.stamp === me
  if (!waiting || !mine || news.seq !== waiting.seq) return next
  if (news.busy && !news.failed) return { ...next, waiting: { ...waiting, since: now } }
  if (news.failed) return { ...next, stage: 'open', waiting: null, why: 'failed' }
  return { ...next, stage: 'open', waiting: null, why: null }
}

/** A press waited too long: nobody answered, so nothing changed. */
export function stampWaited(state: StampState, now: number): StampState {
  if (!state.waiting || now - state.waiting.since < STAMP_WAIT_SECONDS) return state
  return { ...state, stage: 'open', waiting: null, why: 'unheard' }
}

/** The words of the card, by key, as a stamp says them. */
export type StampSay = (key: string, params?: Readonly<Record<string, string | number>>) => string

/** One reach of the card: what it is called and who can read it there. */
export interface StampLine {
  readonly reach: StampReach
  readonly label: string
  /** Who can read it, as the card paints it (a long room's name shortened,
   *  visibly, to `STAMP_ROOM_SHOWN`). */
  readonly said: string
  /** The same, whole, as it is said aloud. */
  readonly saidWhole: string
  readonly chosen: boolean
  /** It can be chosen now. */
  readonly open: boolean
  readonly posted: boolean
}

/** The card's words. */
export interface StampCard {
  readonly title: string
  readonly lines: readonly StampLine[]
  /** Where the entry can be read now: where it is posted, else only me. */
  readonly standing: StampLine
  /** How the entry stands, in a sentence. */
  readonly stands: string
  /** The reach in focus (one just refused, else the chosen), and its
   *  sentence, which the card shows in the room its tokens leave. */
  readonly focus: StampLine
  readonly sentence: string
  /** The published journal is also in a community: published reads public. */
  readonly community: boolean
  /** How many others wrote about this cigar; empty at zero. */
  readonly others: string
  /** What a press does now, or what the last one came to. */
  readonly status: string
  /** Whether the status is a failure, said in the alert ink beside its icon. */
  readonly alert: boolean
  /** That a post stays until it is taken back: said while nothing is posted. */
  readonly stays: string
  /** All of it, as one plain sentence each. */
  readonly spoken: string
}

/** The keys the card is said with (stamp-words.ts holds the same list). */
export const STAMP_CARD_KEYS = Object.freeze({
  title: 'journal.stamp.title',
  reach: (reach: StampReach | 'public'): string => `journal.stamp.reach.${reach}`,
  said: (said: StampReach | 'public' | 'apart'): string => `journal.stamp.said.${said}`,
  others: 'journal.stamp.others',
  prompt: 'journal.stamp.prompt',
  ask: (ask: 'open' | 'choose' | 'take' | 'only'): string => `journal.stamp.ask.${ask}`,
  busy: 'journal.stamp.busy',
  taking: 'journal.stamp.taking',
  posted: 'journal.stamp.posted',
  /** Posted to the published journal: the reach is the posting, so it is
   *  said alone, never "Published (Published)" (W3-12 F22). */
  postedPublished: 'journal.stamp.posted-published',
  unposted: 'journal.stamp.unposted',
  stays: 'journal.stamp.stays',
  failed: 'journal.stamp.failed',
  unheard: 'journal.stamp.unheard',
  chosen: 'journal.stamp.chosen',
})

/** What a reach is called now: published reads "public" where the journal is
 *  also in a community (the owner's rule of 2026-11-12). */
export const stampReachKey = (state: Pick<StampState, 'community'>, reach: StampReach): string =>
  STAMP_CARD_KEYS.reach(reach === 'published' && state.community ? 'public' : reach)

/** A room's name as the card shows it: whole up to `STAMP_ROOM_SHOWN`
 *  letters, else cut there with an ellipsis, so the cut is seen. */
export function shownRoom(room: string): string {
  const letters = [...room]
  return letters.length <= STAMP_ROOM_SHOWN ? room : `${letters.slice(0, STAMP_ROOM_SHOWN - 1).join('').trimEnd()}…`
}

/** The card's words for a state. `focus` is the reach whose sentence the
 *  card shows under its tokens (one just refused); left out, the chosen. */
export function stampCard(state: StampState, say: StampSay, focus?: StampReach | null): StampCard {
  const K = STAMP_CARD_KEYS
  const lines: StampLine[] = STAMP_REACHES.map(reach => {
    const open = stampCanReach(state, reach)
    const room = state.circle?.room ?? ''
    const saidAt = (name: string): string => reach === 'circle'
      ? (open ? say(K.said('circle'), { room: name }) : say(K.said('apart')))
      : say(K.said(reach === 'published' && state.community ? 'public' : reach))
    return {
      reach,
      label: say(stampReachKey(state, reach)),
      said: saidAt(shownRoom(room)),
      saidWhole: saidAt(room),
      chosen: state.reach === reach,
      open,
      posted: state.posted === reach,
    }
  })
  const lineOf = (reach: StampReach): StampLine => lines[STAMP_REACHES.indexOf(reach)]!
  const standing = lineOf(stampStanding(state))
  const stands = !state.posted ? say(K.unposted)
    : state.posted === 'published' && !state.community ? say(K.postedPublished)
      : say(K.posted, { reach: standing.label })
  const others = state.others > 0 ? say(K.others, { count: state.others }) : ''
  const alert = state.why !== null && state.stage !== 'pressing'
  const status = state.stage === 'pressing' ? say(state.waiting?.kind === 'take' ? K.taking : K.busy)
    : state.why ? say(state.why === 'failed' ? K.failed : K.unheard)
    : state.stage === 'shut' ? say(K.ask('open'))
    : state.reach === standing.reach ? say(state.posted ? K.ask('take') : K.ask('choose'))
    : state.reach === 'me' ? say(K.ask('only'))
    : say(K.prompt)
  const stays = state.posted || alert ? '' : say(K.stays)
  const title = say(K.title)
  const focused = lineOf(focus ?? state.reach)
  const spoken = [
    `${title}.`,
    stands,
    ...lines.map(line => `${line.label}${line.chosen ? ` ${say(K.chosen)}` : ''}: ${line.saidWhole}`),
    others, status, stays,
  ].filter(Boolean).join(' ')
  return { title, lines, standing, stands, focus: focused, sentence: focused.said, community: state.community, others, status, alert, stays, spoken }
}
