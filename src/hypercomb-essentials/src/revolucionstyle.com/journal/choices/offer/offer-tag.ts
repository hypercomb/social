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
// LOOK. Every colour is a role of the look (look/journal-look.ts) through the
// scene's variables, with the daylight value behind each; the eyelet is the
// look's brass. No colour is written here.
//
// Framework-free DOM. Registers nothing; the caller holds what it lays.

import { EffectBus } from '@hypercomb/core'
import {
  EASE, ELEVATION, FOCUS, LOOK, MATERIAL_TINT, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, TYPE,
  easeCss, fontOf, lookVar, rem, type ElevationName, type LookToken, type TypeStyle,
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
const coarse = (): boolean => asks('(pointer: coarse)')
const reduced = (): boolean => asks('(prefers-reduced-motion: reduce)')

/** How long a note that was read out stays before it fades, in ms. */
const NOTE_MS = 5200
/** How far the tag tips toward the pointer at the most, in degrees. */
const LEAN = { across: 7, down: 6 } as const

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
  const id = `hc-journal-offer-tag-${++made}`
  const trusted = ask.trusted ?? ((event: Event) => event.isTrusted)
  const value = offerable.value

  const tag = document.createElement('div')
  tag.className = T.slice(1)
  tag.id = id
  tag.dataset['state'] = 'resting'
  // Each tag hangs at its own small turn, the same one every time for the same words.
  tag.style.setProperty('--hc-hang', `${lieOf(value)}deg`)
  if (ask.at) {
    tag.style.left = `${Math.round(ask.at.x)}px`
    tag.style.top = `${Math.round(ask.at.y)}px`
  } else {
    tag.classList.add(`${T.slice(1)}-corner`)
  }

  const string = document.createElement('span')
  string.className = `${T.slice(1)}-string`
  string.setAttribute('aria-hidden', 'true')

  const card = document.createElement('button')
  card.type = 'button'
  card.className = `${T.slice(1)}-card`
  card.setAttribute('aria-label', tagWord('journal.choices.share.label', { value, host }))
  card.setAttribute('aria-describedby', `${id}-said`)

  const face = document.createElement('span')
  face.className = `${T.slice(1)}-face`
  face.setAttribute('aria-hidden', 'true')
  const eyelet = document.createElement('span')
  eyelet.className = `${T.slice(1)}-eyelet`
  eyelet.setAttribute('aria-hidden', 'true')
  const head = document.createElement('span')
  head.className = `${T.slice(1)}-head`
  head.textContent = tagWord('journal.choices.share.offer')
  const answer = document.createElement('span')
  answer.className = `${T.slice(1)}-answer`
  answer.textContent = tagWord('journal.choices.share.answer', { value })
  const where = document.createElement('span')
  where.className = `${T.slice(1)}-where`
  where.textContent = tagWord('journal.choices.share.on', { host })
  card.append(face, eyelet, head, answer, where)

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

  tag.append(string, card, said)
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
      // Taken up: it flies to the lists and its note settles where it hung.
      state = 'away'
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

  // Handled: it tips toward the pointer, the side under it dipping.
  const still = (): void => {
    card.style.removeProperty('--hc-lean-x')
    card.style.removeProperty('--hc-lean-y')
  }
  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || coarse() || reduced() || state !== 'resting') return
    const box = card.getBoundingClientRect()
    if (!box.width || !box.height) return
    const across = Math.max(-1, Math.min(1, ((event.clientX - box.left) / box.width) * 2 - 1))
    const down = Math.max(-1, Math.min(1, ((event.clientY - box.top) / box.height) * 2 - 1))
    card.style.setProperty('--hc-lean-y', `${(across * LEAN.across).toFixed(2)}deg`)
    card.style.setProperty('--hc-lean-x', `${(-down * LEAN.down).toFixed(2)}deg`)
  })
  card.addEventListener('pointerleave', still)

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

/** The small turn a tag hangs at, from its words: between -4 and 4 degrees. */
export function lieOf(value: string): number {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return Math.round((((hash >>> 0) % 801) / 100 - 4) * 100) / 100
}

// ── the sheet ─────────────────────────────────────────────────────────

/** A role as CSS: the scene's variable, with the daylight value behind it. */
const role = (token: LookToken): string => lookVar(token).replace(/\)$/, `,${LOOK[token]})`)
const r = (amount: number): string => rem(Math.round(amount * 10000) / 10000)
const veil = (colour: string, percent: number): string => `color-mix(in srgb,${colour} ${Math.round(percent)}%,transparent)`
const blend = (one: string, other: string, percent: number): string => `color-mix(in srgb,${one} ${Math.round(percent)}%,${other})`
const shade = (alpha: number): string => veil(role('shadow'), alpha * 100)
/** An elevation as a `drop-shadow` filter, so the tag's cut outline throws it. */
const drop = (level: ElevationName): string =>
  ELEVATION[level].map(layer => `drop-shadow(${r(layer.x)} ${r(layer.y)} ${r(layer.blur / 2)} ${shade(layer.alpha)})`).join(' ')

const BRASS = MATERIAL_TINT.brass
const STATE = `${MOTION.state}ms`
const SETTLE = `${MOTION.settle}ms`
const DEPTH = `${MOTION.depth}ms`
const ARRIVE = easeCss(EASE.arrive)
const TOUCH = r(TOUCH_MIN_REM)
const RISE = r(SPACE.sm)
/** The answer, in the hand, a little smaller than the sheet's. */
const HAND: TypeStyle = { ...TYPE.hand, size: 1.125, line: 1.5 }
/** The cut corners of a tag's leading end, in rem. */
const CUT = r(SPACE.md)
/** Manila: the sheet's own tint, a little deeper away from the window. */
const MANILA = `linear-gradient(160deg,${role('plate')} 0%,${role('plate')} 40%,${blend(role('plate'), role('sunk'), 55)} 100%)`
/** The tag's own edge: lit at the upper left, its thickness at the lower right. */
const EDGE = `inset ${r(SPACE.hair)} ${r(SPACE.hair)} 0 ${role('plate')},inset -${r(SPACE.hair)} -${r(SPACE.hair)} 0 ${shade(0.18)}`
const EYELET = `radial-gradient(circle at 35% 30%,${BRASS.bright} 0%,${BRASS.base} 55%,${BRASS.shade} 100%)`
const T = '.hc-journal-offer-tag'

/** The tag's manners, given to its surface once. */
export const OFFER_TAG_CSS = `
${T}{position:absolute;z-index:5;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;gap:${r(SPACE.xs)};max-width:min(17rem,calc(100% - 2rem));margin:0;padding:0;color:${role('inkPlain')};font:${fontOf('body')};text-align:start;pointer-events:none;transform-origin:${r(SPACE.lg)} 0;animation:hc-journal-offer-in ${DEPTH} ${ARRIVE} both}
${T}-corner{inset-inline-start:${r(SPACE.lg)};bottom:${r(SPACE.xl)}}
${T}-string{position:absolute;top:-${r(SPACE.xl)};inset-inline-start:${r(SPACE.lg + SPACE.sm)};width:${r(SPACE.hair * 1.5)};height:${r(SPACE.xl + SPACE.sm)};background:${role('inkQuiet')};opacity:0.7;transform:rotate(calc(var(--hc-hang,0deg) * -1.6));transform-origin:50% 0}
${T}-card{--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;position:relative;box-sizing:border-box;display:flex;flex-direction:column;align-items:flex-start;gap:${r(SPACE.hair * 2)};min-height:${TOUCH};min-width:${r(TOUCH_MIN_REM * 3)};max-width:100%;margin:0;padding:${r(SPACE.sm)} ${r(SPACE.lg)} ${r(SPACE.sm)} ${r(SPACE.xl + SPACE.md)};border:0;border-radius:${RADIUS.card};background:none;filter:${drop('rest')};color:${role('inkPlain')};text-align:start;overflow-wrap:anywhere;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent;transform:perspective(14rem) translateY(var(--hc-rise)) rotate(var(--hc-hang,0deg)) rotateX(var(--hc-lean-x)) rotateY(var(--hc-lean-y));transform-origin:${r(SPACE.lg)} 50%;transition:transform ${STATE} ${ARRIVE},filter ${STATE} ease}
${T}-card:dir(rtl){padding:${r(SPACE.sm)} ${r(SPACE.xl + SPACE.md)} ${r(SPACE.sm)} ${r(SPACE.lg)}}
${T}-face{position:absolute;inset:0;z-index:0;border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${MANILA};box-shadow:${EDGE};clip-path:polygon(${CUT} 0,100% 0,100% 100%,${CUT} 100%,0 calc(100% - ${CUT}),0 ${CUT})}
${T}-card:dir(rtl) ${T}-face{clip-path:polygon(0 0,calc(100% - ${CUT}) 0,100% ${CUT},100% calc(100% - ${CUT}),calc(100% - ${CUT}) 100%,0 100%)}
${T}-head,${T}-answer,${T}-where{position:relative;z-index:1}
@media (hover:hover){${T}[data-state=resting] ${T}-card:hover,${T}[data-state=refused] ${T}-card:hover{--hc-rise:-${RISE};filter:${drop('lifted')}}}
${T}-card:active{--hc-rise:0rem;filter:${drop('contact')};transition-duration:${Math.round(MOTION.state / 2)}ms}
${T}-card:focus{outline:none}
${T}-card:focus-visible{outline:${r(FOCUS.width)} solid ${role('gilt')};outline-offset:${r(FOCUS.offset)};box-shadow:0 0 0 ${r(FOCUS.offset + FOCUS.width + FOCUS.casing)} ${role('plate')}}
${T}-card[aria-disabled=true]{cursor:default}
${T}-eyelet{position:absolute;z-index:1;top:50%;inset-inline-start:${r(SPACE.md)};width:${r(SPACE.md)};height:${r(SPACE.md)};margin-top:-${r(SPACE.md / 2)};border-radius:${RADIUS.round};background:${EYELET};box-shadow:inset 0 0 0 ${r(SPACE.hair * 3)} ${veil(BRASS.shade, 80)},0 0 0 ${r(SPACE.hair)} ${veil(role('plate'), 90)}}
${T}-head{font:${fontOf('label')};letter-spacing:${r(TYPE.label.size * (TYPE.label.tracking ?? 0))};color:${role('inkPlain')}}
${T}-answer{font:${fontOf(HAND)};letter-spacing:${r(HAND.size * (HAND.tracking ?? 0))};color:${role('inkLoud')}}
${T}-where{font:${fontOf('caption')};color:${role('inkQuiet')}}
${T}-said{box-sizing:border-box;max-width:100%;margin:0;padding:0 ${r(SPACE.sm)};font:${fontOf('caption')};color:${role('inkLoud')};overflow-wrap:anywhere;pointer-events:auto}
${T}-said.alert{color:${role('alert')}}
${T}-mark{display:inline-block;box-sizing:border-box;width:1.1em;height:1.1em;margin-inline-end:${r(SPACE.xs)};border:${r(SPACE.hair * 2)} solid currentColor;border-radius:${RADIUS.round};font:${fontOf('label')};line-height:1;text-align:center;vertical-align:-0.15em}
${T}-mark::before{content:"!"}
${T}[data-state=sending] ${T}-card{--hc-rise:-${r(SPACE.md)};filter:${drop('lifted')};cursor:progress;animation:hc-journal-offer-tug ${Math.round(MOTION.depth * 2)}ms ease-in-out infinite alternate}
${T}[data-state=away] ${T}-card{animation:hc-journal-offer-away ${Math.round(MOTION.depth * 2)}ms ${ARRIVE} forwards;pointer-events:none}
${T}[data-state=away] ${T}-string{animation:hc-journal-offer-fade-out ${DEPTH} linear forwards}
${T}[data-state=away] ${T}-said{animation:hc-journal-offer-note ${SETTLE} ${ARRIVE} ${DEPTH} backwards}
${T}[data-state=refused] ${T}-card{animation:hc-journal-offer-drop ${SETTLE} ${ARRIVE}}
${T}[data-state=leaving]{animation:hc-journal-offer-fade-out ${SETTLE} linear forwards;pointer-events:none}
${T}[data-state=leaving] *{pointer-events:none}
${T} [hidden]{display:none!important}
@keyframes hc-journal-offer-in{from{opacity:0;transform:translateY(${r(SPACE.xl)}) rotate(-14deg)}55%{opacity:1;transform:rotate(3deg)}80%{transform:rotate(-1deg)}to{opacity:1;transform:none}}
@keyframes hc-journal-offer-tug{from{transform:perspective(14rem) translateY(var(--hc-rise)) rotate(var(--hc-hang,0deg))}to{transform:perspective(14rem) translateY(calc(var(--hc-rise) - ${r(SPACE.xs)})) rotate(calc(var(--hc-hang,0deg) - 2deg))}}
@keyframes hc-journal-offer-away{0%{opacity:1;transform:perspective(14rem) translateY(var(--hc-rise)) rotate(var(--hc-hang,0deg))}30%{opacity:1;transform:perspective(14rem) translateY(-${r(SPACE.xl)}) rotate(-6deg) scale(1.04)}to{opacity:0;transform:perspective(14rem) translate(${r(SPACE.xl)},-${r(SPACE.xxxl * 2)}) rotate(-18deg) rotateX(24deg) scale(0.7)}}
@keyframes hc-journal-offer-drop{0%{transform:perspective(14rem) translateY(-${r(SPACE.md)}) rotate(var(--hc-hang,0deg))}60%{transform:perspective(14rem) translateY(${r(SPACE.xs)}) rotate(calc(var(--hc-hang,0deg) + 3deg))}to{transform:perspective(14rem) translateY(0) rotate(var(--hc-hang,0deg))}}
@keyframes hc-journal-offer-note{from{opacity:0;transform:translateY(-${r(SPACE.sm)}) rotate(-1.5deg)}to{opacity:1;transform:none}}
@keyframes hc-journal-offer-fade-out{from{opacity:1}to{opacity:0}}
@keyframes hc-journal-offer-fade-in{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${T}{animation:hc-journal-offer-fade-in ${STATE} linear both}${T}-card,${T}-card:hover,${T}-card:active{--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;transition:filter ${STATE} linear}${T}[data-state=sending] ${T}-card{--hc-rise:0rem;animation:none}${T}[data-state=refused] ${T}-card{animation:none}${T}[data-state=away] ${T}-card{animation:hc-journal-offer-fade-out ${STATE} linear forwards}${T}[data-state=away] ${T}-said{animation:hc-journal-offer-fade-in ${STATE} linear backwards}${T}[data-state=leaving]{animation:hc-journal-offer-fade-out ${STATE} linear forwards}}
`

/** Give the surface the tag's sheet, once. */
function tagSheet(host: HTMLElement): void {
  if (host.querySelector('style[data-journal-sheet="offer-tag"]')) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = 'offer-tag'
  style.textContent = OFFER_TAG_CSS
  host.appendChild(style)
}
