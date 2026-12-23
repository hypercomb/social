// revolucionstyle.com/journal/post/stamp-page-press.ts
//
// THE STAMP'S OWN PRESS, RAISED FROM A PAGE (W3-R17). The flat page and the
// wall post the participant's own entry exactly as the room's stamp does: they
// set out the stamp (stamp-page.ts) and say what a press meant in the stamp's
// own protocol (decor/artifacts/stamp/stamp-press.ts), on the core's bus,
// where the one seam that answers it (decor/scene/seams/post-press.ts) is
// listening. Nothing posts here, and no page keeps a way of its own to post:
//
//   journal:stamp:press  said TRANSIENT, as the room's stamp says it: `open`
//                        when the card is turned up, `post` at the chosen
//                        reach, `take` back to only me. Each names this
//                        stamp, a `seq` for the presses that wait, and the
//                        entry the seam last named.
//   journal:stamp:news   heard as every stamp hears it: a standing record
//                        says how the entry stands, whole, and an answer
//                        with this stamp's name and `seq` ends its wait.
//
// THE STATE IS THE PROTOCOL'S. What the stamp shows, what a press sends and
// how news is folded in are the protocol's own pure functions (`stampHeard`,
// `stampPressFor`, `stampWaited`, `stampCard`), so the page's stamp and the
// room's can never come to disagree: one card, one rule (D-19: it starts at
// only me and never keeps a choice; D-30: the reaches). Where nobody is
// listening for the press, nothing is said to have been posted: the card says
// that posting did not answer here.
//
// WHICH ENTRY. The page names it to the seam (`scenePostPress.stand`, as the
// scene does before it makes a stage) and sets the stamp out only once the
// seam has told how that entry stands (`heard`); the seam says the entry in
// every standing record, and a press for another entry is refused there. A
// stamp made for an entry (`entry`, the seam's key: the route joined by '/')
// folds in no standing record told for another: the bus keeps the last one
// and hands it to every late listener, and it may be the room's last tile,
// or a page opened earlier. Until its own entry's record comes, it shows
// nothing it was not told.
//
// WHAT A PRESS CAME TO. `answered` is told when a press of this stamp that
// posts or takes back is answered by the seam (`ok`: it was done), so a page
// that shows what is posted (the wall) can read again.
//
// Its words are the stamp's own keys (decor/artifacts/stamp/words/), asked
// of the journal's words, and the stamp fragment's English where nobody has
// them yet.
//
// TWO KNOWN DEBTS, said here so they are never copied as a pattern:
//   - THE STATE CHANGES MIRROR THE ROOM'S STAMP. send, listened, the card
//     turned up and down, choose, post (waiting first, then said), the
//     press of the stamp, take back and the news folded in follow
//     decor/artifacts/stamp/stamp-decor.ts ("what a press does", about lines
//     741-859) step for step, without its motion. Both call the protocol's
//     pure functions, but the steps between them are written twice. They
//     are to be lifted into the protocol as pure steps (open, fold, choose,
//     press: each the next state and the press to send), and both stamps
//     then call them, keeping only their own drawing and motion.
//   - THE PROTOCOL IS IMPORTED FROM THE ARTIFACT'S FOLDER. stamp-press.ts
//     and stamp-words.ts (with the stamp fragment's words) are bundled into
//     the pages, where every artifact is otherwise brought only through the
//     registry (D-38; the seam, decor/scene/seams/post-press.ts, imports
//     only their types for this reason). They are the protocol, not the
//     stamp's drawing, and are to move into a kit part
//     (decor/kit/parts/stamp-press/) that both import, as the tag and the
//     wax already are. Until then this is the one exception, not a pattern.

import { EffectBus } from '@hypercomb/core'
import {
  STAMP_NEWS_EFFECT, STAMP_PRESS_EFFECT, STAMP_START, isStampReach, readNews, stampCanReach, stampCard, stampHeard,
  stampPressFor, stampWaited, type StampPress, type StampPressKind, type StampReach, type StampSay, type StampState,
} from '../../decor/artifacts/stamp/stamp-press.js'
import { STAMP_KEYS, stampEnglish } from '../../decor/artifacts/stamp/stamp-words.js'
import { journalWord } from '../words/journal-words.js'
import { stampPage, type StampPageView } from './stamp-page.js'

/** The bus, as far as the stamp speaks on it (the core's EffectBus). */
export interface StampBus {
  emitTransient(effect: string, payload: unknown): void
  on<T = unknown>(effect: string, handler: (payload: T) => void): () => void
  listens(effect: string): boolean
}

export interface PageStampOptions {
  readonly doc?: Document
  /** The stamp's words; left out, the journal's, then the stamp fragment's English. */
  readonly say?: StampSay
  readonly bus?: StampBus
  /** The clock, in seconds. */
  readonly now?: () => number
  /** What the page is called in the stamp's name, so two pages' stamps are told apart. */
  readonly name?: string
  /** How often a waiting press looks at the clock, in milliseconds. */
  readonly every?: number
  /** The entry the stamp is set out for, as the seam keys it (the route joined by '/'): a standing record told
   *  for another entry is not folded in. Left out, every record is. */
  readonly entry?: string
  /** The card's question, where the page names what it posts (the wall); left out, the stamp's own. */
  readonly title?: string
  /** What the stamp posts, said beside it (the wall); left out, nothing. */
  readonly about?: string
  /** The card turns up as a layer over what is below the stamp, not in the page's flow (the wall). */
  readonly float?: boolean
  /** A press of this stamp that posts or takes back was answered: `ok`, it was done. */
  readonly answered?: (kind: 'post' | 'take', ok: boolean) => void
}

/** What a page hands the stamp's maker: everything but the bus, the clock and the words. */
export type PageStampMade = Pick<PageStampOptions, 'entry' | 'title' | 'about' | 'float' | 'answered'>

export interface PageStamp {
  readonly element: HTMLElement
  /** Where the card stands, for a spec. */
  readonly state: StampState
  /** A standing record for its own entry has been heard (always, where it was made for no entry). */
  readonly heard: boolean
  /** Show the stamp artifact's own still as its face; null, the drawn stand-in. */
  face(url: string | null): void
  focus(): void
  dispose(): void
}

/** The journal's word for a stamp key; the stamp fragment's English where nobody has it. */
export const pageStampWord: StampSay = (key, params) => {
  const said = journalWord(key, params ? { ...params } : undefined)
  return said !== key ? said : stampEnglish(key, params)
}

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000

let made = 0

/**
 * Set the stamp out on a page, speaking the stamp's own protocol on the bus.
 * Its element is the page's to place; `dispose` stops it hearing and takes it down.
 */
export function pageStamp(options: PageStampOptions = {}): PageStamp {
  const bus: StampBus = options.bus ?? EffectBus
  const say = options.say ?? pageStampWord
  const now = options.now ?? clock
  const me = `${options.name ?? 'page'}-stamp-${++made}-${Math.random().toString(36).slice(2, 7)}`
  let state: StampState = STAMP_START
  let seq = 0
  /** The reach whose sentence the card shows: one just refused, else the chosen. */
  let focus: StampReach | null = null
  let gone = false
  let timer: ReturnType<typeof setInterval> | null = null
  const entry = options.entry
  let heard = entry === undefined

  const view = stampPage({
    stamp: () => pressStamp(),
    choose: key => { if (isStampReach(key)) choose(key) },
    take: () => takeBack(),
    fold: () => turnDown(),
  }, options.doc ?? document, { float: options.float === true })

  const viewOf = (): StampPageView => {
    const card = stampCard(state, say, focus)
    const asked = stampPressFor(state)
    return {
      stage: state.stage,
      title: options.title || card.title,
      ...(options.about ? { about: options.about } : {}),
      lines: card.lines.map(line => ({ key: line.reach, label: line.label, chosen: line.chosen, open: line.open, posted: line.posted })),
      sentence: card.sentence,
      others: card.others,
      status: card.status,
      alert: card.alert,
      stays: card.stays,
      stands: card.stands,
      act: state.stage === 'shut' ? say(STAMP_KEYS.open)
        : state.stage === 'pressing' ? card.status
          : say(asked?.kind === 'take' ? STAMP_KEYS.take : STAMP_KEYS.post),
      take: say(STAMP_KEYS.take),
      fold: say(STAMP_KEYS.close),
      ready: state.stage !== 'pressing',
    }
  }

  const draw = (): void => { if (!gone) view.update(viewOf()) }

  /** A press waiting for its answer looks at the clock until it is answered or has waited too long. */
  const watch = (): void => {
    if (state.waiting && !timer) {
      timer = setInterval(() => setState(stampWaited(state, now())), options.every ?? 1000)
    } else if (!state.waiting && timer) {
      clearInterval(timer)
      timer = null
    }
  }

  const setState = (next: StampState): void => {
    if (gone) return
    state = next
    watch()
    draw()
  }

  const send = (kind: StampPressKind, reach: StampReach, at = 0): void => {
    const payload: StampPress = { stamp: me, seq: at, kind, reach, entry: state.entry }
    try { bus.emitTransient(STAMP_PRESS_EFFECT, payload) } catch { /* a listener that throws posts nothing it did not say */ }
  }
  const listened = (): boolean => {
    try { return bus.listens(STAMP_PRESS_EFFECT) } catch { return false }
  }

  const turnUp = (): void => {
    if (state.stage !== 'shut') return
    setState({ ...state, stage: 'open', why: null })
    send('open', state.reach)
  }
  const turnDown = (): void => {
    if (state.stage !== 'open') return
    focus = null
    setState({ ...state, stage: 'shut', why: null })
  }
  const choose = (reach: StampReach): void => {
    if (state.stage !== 'open' || state.reach === reach) return
    if (!stampCanReach(state, reach)) {
      // Refused: the card says why, under the token that was pressed.
      focus = reach
      draw()
      return
    }
    focus = null
    setState({ ...state, reach, why: null })
  }
  const post = (kind: 'post' | 'take', reach: StampReach): void => {
    if (state.stage !== 'open') return
    if (!listened()) { setState({ ...state, why: 'unheard' }); return }
    // Waiting first, then said: an answer that comes at once finds the press it answers.
    const at = ++seq
    focus = null
    setState({ ...state, stage: 'pressing', why: null, waiting: { seq: at, kind, reach, since: now() } })
    send(kind, reach, at)
  }
  const pressStamp = (): void => {
    if (state.stage === 'shut') { turnUp(); return }
    if (state.stage !== 'open') return
    const asked = stampPressFor(state)
    // It already stands where it is chosen: the card says what to do instead.
    if (!asked) { focus = null; setState({ ...state, why: null }); return }
    post(asked.kind, asked.reach)
  }
  const takeBack = (): void => {
    if (state.stage === 'open' && state.posted) post('take', state.posted)
  }

  const unhear = bus.on<unknown>(STAMP_NEWS_EFFECT, payload => {
    if (gone) return
    const news = readNews(payload)
    if (!news) return
    // A record told for another entry (kept on the bus, handed to every late listener) is not this stamp's.
    if (entry !== undefined && news.entry !== undefined && news.entry !== entry) return
    if (news.posted !== undefined) heard = true
    const was = state.waiting
    setState(stampHeard(state, news, me, now()))
    // This stamp's press answered, done or not: the page is told.
    if (was && !state.waiting && state.why !== 'unheard') {
      try { options.answered?.(was.kind, state.why !== 'failed') } catch { /* the page's own trouble */ }
    }
  })
  draw()

  return {
    element: view.element,
    get state() { return state },
    get heard() { return heard },
    face: url => view.face(url),
    focus: () => view.focus(),
    dispose() {
      if (gone) return
      gone = true
      if (timer) clearInterval(timer)
      timer = null
      try { unhear() } catch { /* already gone */ }
      view.dispose()
    },
  }
}
