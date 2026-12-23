// revolucionstyle.com/journal/choices/offer/offer-tag.ts
//
// THE OFFER TAG (W2-20): the participant's own choice to share a typed answer.
//
// When an answer of their own is written from a seal's drawer, a small paper
// tag swings in on its string beside the page: their words in the hand, and
// "Offer to everyone's answers ... on <host>". It is a thing they handle, not
// a form: at rest it hangs at a slight turn from its brass eyelet; under the
// pointer it lifts and tips toward it, its shadow longer; pressed, it sits
// down. Only that press offers the answer (typed-offer.ts, through W1-11's
// offerer). Taken up, it flies off upward, to the lists, and a note settles in
// its place saying how it went, in the hive's language. Refused, it drops back
// onto its string with the reason written under it beside a mark, and a press
// offers it again where that can help.
//
// Left alone it stays until the next answer of one's own lays another (one tag
// to a surface), the caller takes it down, or its surface goes. It never
// offers on its own, and nothing here runs on a timer but the fading of a note
// already read out.
//
// ESCAPE IS THE SCENE'S. In the journal view the scene hears Escape first (a
// window capture listener, decor/scene/seams/lifecycle.ts) and stops it there,
// so the tag's own Escape handler never runs in the room. The scene takes the
// tag down by asking `escapeHangingTag(surface)` as the first step of its
// Escape: true means the tag held the focus and the key was the tag's. The
// tag's own handler serves only a surface outside such a scene.
//
// THE PARTICIPANT'S OWN ACT. A press is believed only when the browser says a
// person made it (`event.isTrusted`), so a script clicking the tag offers
// nothing. Enter and Space press it (it is a button); while it holds the
// focus the hive's shortcuts are held (`keymap:suppress`), so Space does not
// pan the hive. With reduced motion it fades in and out and nothing travels;
// on a touch screen it neither leans nor lifts, and the press is the same.
//
// LOOK. It is the kit's paper tag (kit/parts/tag/tag-page.ts), with a brass
// eyelet: its manila, its cut, its eyelet, its lean toward the pointer, its
// press and its fly-away are the tag's, the same as every tag the journal
// deals. What is the offer's own is what it says, the string it hangs on
// (from its eyelet, plumb), the tug while it is sent and the drop when it is
// refused. The words on the tag are in the daylight inks, as its paper is
// daylight paper in every room (art direction 2.4); the note under it, on
// the scene, and the string are the room's roles through the scene's
// variables, with the daylight value behind each. No colour is written here.
//
// Framework-free DOM. Registers nothing; the caller holds what it lays.

import { EffectBus } from '@hypercomb/core'
import { TAG_PAGE, dressTag, flyTagAway, handleTag, tagDrop, tagSheet } from '../../../decor/kit/parts/tag/tag-page.js'
import { tagHang } from '../../../decor/kit/parts/tag/tag.js'
import { len, role } from '../../../decor/look/surfaces.js'
import {
  EASE, LOOK, MOTION, RADIUS, SPACE, TYPE, easeCss, fontOf, type TypeStyle,
} from '../../../decor/look/journal-look.js'
import { journalWord } from '../../words/journal-words.js'
import { choiceOfferMessage, type ChoiceOfferResult } from '../offer-choice.js'
import CHOICES_FRAGMENT from '../words/words.json'
import FRAGMENT from './words/words.json'
import {
  liveTypedOfferDeps, offerTyped, typedOfferable,
  type TypedAnswer, type TypedOfferable, type TypedOfferDeps,
} from './typed-offer.js'

/** What laying a tag is asked. */
export interface OfferTagAsk {
  /** The surface it hangs on (the scene's host). It is placed absolutely. */
  readonly host: HTMLElement
  /** The answer of their own, as the drawer handed it over. */
  readonly answer: TypedAnswer
  /** Where its eyelet hangs, in the surface's pixels. Left out, at the
   *  surface's lower leading corner. */
  readonly at?: { readonly x: number; readonly y: number } | null
  /** The host and the offer. Left out, the live ones. */
  readonly deps?: TypedOfferDeps
  /** Whether a press was a person's. Left out, the browser's word for it. */
  readonly trusted?: (event: Event) => boolean
  /** Hears how each offer went. */
  readonly offered?: (result: ChoiceOfferResult) => void
}

/** A tag that is laid. */
export interface OfferTag {
  readonly element: HTMLElement
  /** What it offers, and where. */
  readonly value: string
  readonly host: string
  /** Take it down, unless it is already on its way to the lists. */
  dismiss(): void
}

/** The reasons a press may help with: the host or the index, not the answer. */
const AGAIN = new Set(['moved', 'failed', 'unread'])

// ── words ─────────────────────────────────────────────────────────────

type Fragment = { readonly en: Readonly<Record<string, string>> }
/** This package's English and the offerer's, for a hive whose words do not
 *  carry the key yet. */
const ENGLISH: Readonly<Record<string, string>> = {
  ...(CHOICES_FRAGMENT as Fragment).en,
  ...(FRAGMENT as Fragment).en,
}

const filled = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, token: string) => (token in params ? String(params[token]) : whole)) : text

/** The journal's word for a key; this package's English when nobody knows it. */
export const tagWord = (key: string, params?: Record<string, string | number>): string => {
  const said = journalWord(key, params)
  return said !== key ? said : filled(ENGLISH[key] ?? key, params)
}

// ── laying it ─────────────────────────────────────────────────────────

/** The tag hanging on each surface: one to a surface. */
const hanging = new WeakMap<HTMLElement, OfferTag>()

const asks = (query: string): boolean => typeof matchMedia === 'function' && !!matchMedia(query)?.matches
const reduced = (): boolean => asks('(prefers-reduced-motion: reduce)')

/** How long a note that was read out stays before it fades, in ms. */
const NOTE_MS = 5200

let made = 0

/**
 * Lay the offer tag for a typed answer beside the page, when it is one that
 * can be offered and a host is known for where the participant stands. Null
 * otherwise: nothing is laid, nothing is offered. A tag already hanging on the
 * surface, not yet pressed, is taken down for this one.
 */
export async function layOfferTag(ask: OfferTagAsk): Promise<OfferTag | null> {
  const offerable = typedOfferable(ask.answer)
  if (!offerable.ok) return null
  const deps = ask.deps ?? liveTypedOfferDeps()
  const host = await deps.hostOf().catch(() => '')
  if (!host || !ask.host.isConnected) return null
  hanging.get(ask.host)?.dismiss()
  const tag = hangTag(ask, offerable, host, deps)
  hanging.set(ask.host, tag)
  return tag
}

/** The tag hanging on a surface now, if any. */
export const hangingTag = (surface: HTMLElement): OfferTag | null => hanging.get(surface) ?? null

/**
 * Escape, as the scene hears it: when a tag hanging on the surface holds the
 * focus, it is taken down (unless already on its way to the lists) and lets
 * the focus go, and the key was the tag's: true. False otherwise, and the
 * scene's Escape goes on (the drawer, the pen, leaving).
 */
export function escapeHangingTag(surface: HTMLElement): boolean {
  const tag = hanging.get(surface)
  const focused = typeof document !== 'undefined' ? document.activeElement : null
  if (!tag || !focused || !tag.element.contains(focused)) return false
  tag.dismiss()
  ;(focused as HTMLElement).blur?.()
  return true
}

function hangTag(
  ask: OfferTagAsk,
  offerable: Extract<TypedOfferable, { ok: true }>,
  host: string,
  deps: TypedOfferDeps,
): OfferTag {
  const surface = ask.host
  tagSheet(surface)
  offerSheet(surface)
  const id = `hc-journal-offer-tag-${++made}`
  const trusted = ask.trusted ?? ((event: Event) => event.isTrusted)
  const value = offerable.value

  const tag = document.createElement('div')
  tag.className = T.slice(1)
  tag.id = id
  tag.dataset['state'] = 'resting'
  // Each tag hangs at its own small turn, the same one every time for the
  // same words (the kit's tag), turning about its eyelet.
  const hang = tagHang(value)
  tag.style.setProperty('--hc-tag-hang', `${hang}deg`)
  if (ask.at) {
    tag.style.left = `${Math.round(ask.at.x)}px`
    tag.style.top = `${Math.round(ask.at.y)}px`
  } else {
    tag.classList.add(`${T.slice(1)}-corner`)
  }

  const string = document.createElement('span')
  string.className = `${T.slice(1)}-string`
  string.setAttribute('aria-hidden', 'true')

  // The kit's paper tag, with a brass eyelet.
  const card = dressTag(document.createElement('button'), { words: value, mark: 'eyelet', cut: 'cut' }, { hang })
  card.type = 'button'
  card.classList.add(`${T.slice(1)}-card`)
  card.setAttribute('aria-label', tagWord('journal.choices.share.label', { value, host }))
  card.setAttribute('aria-describedby', `${id}-said`)

  const head = document.createElement('span')
  head.className = `${T.slice(1)}-head`
  head.textContent = tagWord('journal.choices.share.offer')
  const answer = document.createElement('span')
  answer.className = `${T.slice(1)}-answer`
  answer.textContent = tagWord('journal.choices.share.answer', { value })
  const where = document.createElement('span')
  where.className = `${T.slice(1)}-where`
  where.textContent = tagWord('journal.choices.share.on', { host })
  // The string it hangs on runs up from its eyelet, through the paper's top,
  // and turns back against the tag's own turn, so it hangs plumb.
  card.append(string, head, answer, where)

  // The note under it: read out as it changes (it is there, empty, from the start).
  const said = document.createElement('p')
  said.className = `${T.slice(1)}-said`
  said.id = `${id}-said`
  said.setAttribute('role', 'status')
  said.setAttribute('aria-live', 'polite')
  const mark = document.createElement('span')
  mark.className = `${T.slice(1)}-mark`
  mark.setAttribute('aria-hidden', 'true')
  mark.hidden = true
  const words = document.createElement('span')
  said.append(mark, words)

  tag.append(card, said)
  surface.appendChild(tag)

  let state: 'resting' | 'sending' | 'away' | 'gone' = 'resting'
  let held = false
  let fading: ReturnType<typeof setTimeout> | null = null

  let watch: MutationObserver | null = null
  // While the shortcuts are held, a tag taken off the page with its surface
  // (the scene torn down) lets them go: a removed button is not always blurred.
  const hold = (on: boolean): void => {
    if (on === held) return
    held = on
    EffectBus.emit(on ? 'keymap:suppress' : 'keymap:unsuppress', { reason: id })
    watch?.disconnect()
    watch = null
    if (on && typeof MutationObserver === 'function') {
      watch = new MutationObserver(() => { if (!tag.isConnected) remove() })
      watch.observe(document, { childList: true, subtree: true })
    }
  }

  const remove = (): void => {
    if (state === 'gone') return
    state = 'gone'
    if (fading) clearTimeout(fading)
    fading = null
    hold(false)
    tag.remove()
    if (hanging.get(surface) === handle) hanging.delete(surface)
  }

  /** Fade it out, then take it off the surface. */
  const leave = (after: number): void => {
    if (fading) clearTimeout(fading)
    fading = setTimeout(() => {
      fading = null
      if (!tag.isConnected) { remove(); return }
      tag.dataset['state'] = 'leaving'
      fading = setTimeout(remove, reduced() ? MOTION.state : MOTION.settle)
    }, after)
  }

  const say = (text: string, alert: boolean): void => {
    words.textContent = text
    mark.hidden = !alert
    said.classList.toggle('alert', alert)
  }

  const press = async (event: Event): Promise<void> => {
    if (!trusted(event)) return
    if (state !== 'resting' || !surface.isConnected) return
    state = 'sending'
    tag.dataset['state'] = 'sending'
    card.setAttribute('aria-busy', 'true')
    say(tagWord('journal.choices.share.sending'), false)
    const result = await offerTyped(offerable, host, deps)
    card.removeAttribute('aria-busy')
    try { ask.offered?.(result) } catch { /* a listener's trouble is not the offer's */ }
    if (state !== 'sending') return
    if (!tag.isConnected) { remove(); return }
    const message = choiceOfferMessage(result, tagWord)
    if (result.ok) {
      // Taken up: it flies off to the lists (the kit's fly-away) and its
      // note settles where it hung.
      state = 'away'
      void flyTagAway(card, surface)
      tag.dataset['state'] = 'away'
      card.setAttribute('aria-disabled', 'true')
      say(message, false)
      leave(NOTE_MS)
      return
    }
    // Refused: it drops back on its string, the reason under it.
    if (AGAIN.has(result.reason)) {
      state = 'resting'
      tag.dataset['state'] = 'refused'
      say(`${message} ${tagWord('journal.choices.share.again')}`, true)
      return
    }
    state = 'away'
    tag.dataset['state'] = 'refused'
    card.setAttribute('aria-disabled', 'true')
    say(message, true)
    leave(NOTE_MS)
  }

  card.addEventListener('click', event => { void press(event) })
  // On a surface outside the journal scene; in the scene, Escape is the
  // scene's and reaches the tag through `escapeHangingTag`.
  card.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    handle.dismiss()
  })
  card.addEventListener('focus', () => hold(true))
  card.addEventListener('blur', () => hold(false))

  // Handled: it tips toward the pointer, the side under it dipping, while it rests.
  handleTag(card, () => state === 'resting')

  const handle: OfferTag = {
    element: tag,
    value,
    host,
    dismiss: () => {
      if (state === 'gone' || state === 'away' || state === 'sending') return
      if (!tag.isConnected) { remove(); return }
      state = 'away'
      card.setAttribute('aria-disabled', 'true')
      tag.dataset['state'] = 'leaving'
      if (fading) clearTimeout(fading)
      fading = setTimeout(remove, reduced() ? MOTION.state : MOTION.settle)
    },
  }
  return handle
}

// ── the sheet ─────────────────────────────────────────────────────────

const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
/** The answer, in the hand, a little smaller than the sheet's. */
const HAND: TypeStyle = { ...TYPE.hand, size: 1.125, line: 1.5 }
const T = '.hc-journal-offer-tag'
/** Where its eyelet is across the tag, from its leading edge: the kit's hole's middle. */
const EYELET = len(TAG_PAGE.holeAt + TAG_PAGE.hole / 2)
/** How thick its string is. */
const STRING = SPACE.hair * 1.5

/**
 * What is the offer's own, given to its surface once beside the tag's sheet
 * (kit/parts/tag/tag-page.ts, `TAG_CSS`): where it hangs, the string it hangs
 * on, its words, the note under it, and its coming, its tug while it is sent,
 * its drop when it is refused and its going. The tag itself (its manila, its
 * cut, its eyelet, its lean, its press, its focus) is the kit's.
 */
export const OFFER_TAG_CSS = `
${T}{position:absolute;z-index:5;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;gap:${len(SPACE.xs)};max-width:min(17rem,calc(100% - 2rem));margin:0;padding:0;color:${role('inkPlain')};font:${fontOf('body')};text-align:start;pointer-events:none;transform-origin:${EYELET} -${len(SPACE.xl)};animation:hc-journal-offer-in ${DEPTH} ${ARRIVE} both}
${T}-corner{inset-inline-start:${len(SPACE.lg)};bottom:${len(SPACE.xl)}}
${T}-string{position:absolute;z-index:0;bottom:50%;inset-inline-start:calc(${EYELET} - ${len(STRING / 2)});width:${len(STRING)};height:calc(50% + ${len(SPACE.xl)});background:${role('inkQuiet')};opacity:0.7;transform:rotate(calc(var(--hc-tag-hang,0deg) * -1));transform-origin:50% 100%;pointer-events:none}
${T}-card[aria-hidden=true] ${T}-string{display:none}
${T}-card{gap:${len(SPACE.hair * 2)};min-width:${len(SPACE.xxxl * 2)};padding-block:${len(SPACE.sm)};pointer-events:auto}
${T}-head{font:${fontOf('label')};letter-spacing:${len(TYPE.label.size * (TYPE.label.tracking ?? 0))};color:${LOOK.inkPlain}}
${T}-answer{font:${fontOf(HAND)};letter-spacing:${len(HAND.size * (HAND.tracking ?? 0))};color:${LOOK.inkLoud}}
${T}-where{font:${fontOf('caption')};color:${LOOK.inkQuiet}}
${T}-said{box-sizing:border-box;max-width:100%;margin:0;padding:0 ${len(SPACE.sm)};font:${fontOf('caption')};color:${role('inkLoud')};overflow-wrap:anywhere;pointer-events:auto}
${T}-said.alert{color:${role('alert')}}
${T}-mark{display:inline-block;box-sizing:border-box;width:1.1em;height:1.1em;margin-inline-end:${len(SPACE.xs)};border:${len(SPACE.hair * 2)} solid currentColor;border-radius:${RADIUS.round};font:${fontOf('label')};line-height:1;text-align:center;vertical-align:-0.15em}
${T}-mark::before{content:"!"}
${T}[data-state=sending] ${T}-card${T}-card{--hc-tag-rise:-${len(SPACE.md)};filter:${tagDrop('lifted')};cursor:progress;animation:hc-journal-offer-tug ${Math.round(MOTION.depth * 2)}ms ease-in-out infinite alternate}
${T}[data-state=away] ${T}-card{visibility:hidden;pointer-events:none}
${T}[data-state=away] ${T}-string{visibility:visible;animation:hc-journal-offer-fade-out ${DEPTH} linear forwards}
${T}[data-state=away] ${T}-said{animation:hc-journal-offer-note ${SETTLE} ${ARRIVE} ${DEPTH} backwards}
${T}[data-state=refused] ${T}-card{animation:hc-journal-offer-drop ${SETTLE} ${ARRIVE}}
${T}[data-state=leaving]{animation:hc-journal-offer-fade-out ${SETTLE} linear forwards;pointer-events:none}
${T}[data-state=leaving] *{pointer-events:none}
${T} [hidden]{display:none!important}
@keyframes hc-journal-offer-in{from{opacity:0;transform:translateY(${len(SPACE.xl)}) rotate(-14deg)}55%{opacity:1;transform:rotate(3deg)}80%{transform:rotate(-1deg)}to{opacity:1;transform:none}}
@keyframes hc-journal-offer-tug{from{rotate:0deg;translate:0 var(--hc-tag-rise)}to{rotate:-2deg;translate:0 calc(var(--hc-tag-rise) - ${len(SPACE.xs)})}}
@keyframes hc-journal-offer-drop{0%{translate:0 -${len(SPACE.md)}}60%{rotate:3deg;translate:0 ${len(SPACE.xs)}}to{rotate:0deg;translate:0 0}}
@keyframes hc-journal-offer-note{from{opacity:0;transform:translateY(-${len(SPACE.sm)}) rotate(-1.5deg)}to{opacity:1;transform:none}}
@keyframes hc-journal-offer-fade-out{from{opacity:1}to{opacity:0}}
@keyframes hc-journal-offer-fade-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${T}{animation:hc-journal-offer-fade-in ${STATE} linear both}${T}[data-state=sending] ${T}-card${T}-card{--hc-tag-rise:-${len(TAG_PAGE.chosen)};animation:none}${T}[data-state=refused] ${T}-card{animation:none}${T}[data-state=away] ${T}-said{animation:hc-journal-offer-fade-in ${STATE} linear backwards}${T}[data-state=leaving]{animation:hc-journal-offer-fade-out ${STATE} linear forwards}}
`

/** Give the surface the offer's own sheet, once (the tag's is given by `tagSheet`). */
function offerSheet(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="offer-tag"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'offer-tag'
  style.textContent = OFFER_TAG_CSS
  host.appendChild(style)
}
