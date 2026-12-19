// revolucionstyle.com/journal/choices/offer/offer.spec.ts
//
// CHOICES IN THE SEALS (W2-20): a typed answer is offered to its word's shared
// list only when the participant presses the tag that says so.
//
//   - which typed answers are offerable: a word with a list, never the
//     wheel's, an answer someone can read, not one the drawer dealt
//   - where: the first host of the nearest branch that names one
//   - the tag: laid only when offerable and a host is known, one to a
//     surface; only a person's press offers, once; taken up it flies and its
//     note says how it went; refused, it says why beside a mark and a press
//     tries again where that helps; Escape takes it down (its own key off
//     the scene, the scene's escapeHangingTag in it); its focus holds
//     the hive's shortcuts
//   - the look: roles only, no colour written, touch size, focus visible,
//     reduced motion
//   - the words: one fragment, fourteen locales, every key it says

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { NEED_LIST_VALUE_MAX } from '../../../../sharing/need-lists.js'
import { MOTION, TOUCH_MIN_REM } from '../../../decor/look/journal-look.js'
import { findFragments, fragmentProblems, paths, shippedLocales } from '../../words/assemble-words.mjs'
import { starterListOf, type StarterList } from '../choice-list.js'
import type { ChoiceOfferAsk, ChoiceOfferResult } from '../offer-choice.js'
import { OFFER_TAG_CSS, escapeHangingTag, hangingTag, layOfferTag, tagWord, type OfferTagAsk } from './offer-tag.js'
import { TAG_CLASS, TAG_CSS, TAG_PAGE } from '../../../decor/kit/parts/tag/tag-page.js'
import { tagHang } from '../../../decor/kit/parts/tag/tag.js'
import {
  hostOfStanding, offerTyped, starterOfDealt, typedOfferable, type TypedOfferDeps,
} from './typed-offer.js'

const here = dirname(fileURLToPath(import.meta.url))
const english = (JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as { en: Record<string, string> }).en

const STRENGTH: StarterList = starterListOf({
  kind: 'choice-list', word: 'strength', values: [{ id: 'mild' }, { id: 'mild-medium', was: ['Mild to medium'] }],
})!

describe('which typed answers are offered', () => {
  it('offers words of their own to the list named by the word', () => {
    expect(typedOfferable({ word: 'pairing', typed: '  Rum   and  coffee ' }))
      .toEqual({ ok: true, word: 'pairing', list: 'pairing', value: 'Rum and coffee', starter: null })
  })

  it('offers nothing for a word that names no list', () => {
    expect(typedOfferable({ word: '', typed: 'Smooth' })).toEqual({ ok: false, why: 'no-list' })
    expect(typedOfferable({ word: 'bees', typed: 'Smooth' })).toEqual({ ok: false, why: 'no-list' })
  })

  it('never offers a flavour: flavours are the wheel\'s alone', () => {
    expect(typedOfferable({ word: 'flavour', typed: 'Toasted almond' })).toEqual({ ok: false, why: 'wheel' })
    expect(typedOfferable({ word: 'Flavour', typed: 'Toasted almond' })).toEqual({ ok: false, why: 'wheel' })
  })

  it('offers nothing that is not an answer someone can read', () => {
    expect(typedOfferable({ word: 'pairing', typed: '   ' })).toEqual({ ok: false, why: 'no-value' })
    expect(typedOfferable({ word: 'pairing', typed: 'Rum\u0007' })).toEqual({ ok: false, why: 'no-value' })
    expect(typedOfferable({ word: 'pairing', typed: 'x'.repeat(NEED_LIST_VALUE_MAX + 1) })).toEqual({ ok: false, why: 'too-long' })
    expect(typedOfferable({ word: 'pairing', typed: 'x'.repeat(NEED_LIST_VALUE_MAX) }).ok).toBe(true)
  })

  it('offers nothing the drawer dealt: a starter value, a tile, what others offered', () => {
    expect(typedOfferable({ word: 'strength', typed: 'Mild to medium', starter: STRENGTH })).toEqual({ ok: false, why: 'dealt' })
    expect(typedOfferable({ word: 'strength', typed: 'mild', starter: STRENGTH })).toEqual({ ok: false, why: 'dealt' })
    const dealt = [{ label: 'Mild', id: 'mild' }, { label: 'Port wine' }]
    expect(typedOfferable({ word: 'strength', typed: 'MILD', dealt })).toEqual({ ok: false, why: 'dealt' })
    expect(typedOfferable({ word: 'pairing', typed: 'port-wine', dealt })).toEqual({ ok: false, why: 'dealt' })
    const offered = typedOfferable({ word: 'strength', typed: 'Full and peppery', starter: STRENGTH })
    expect(offered).toMatchObject({ ok: true, value: 'Full and peppery', starter: STRENGTH })
  })

  it('reads a starter list from the ids the drawer dealt, and only for the word', () => {
    expect(starterOfDealt('strength', [{ label: 'Mild', id: 'mild' }, { label: 'Mild', id: 'mild' }, { label: 'Tea' }]))
      .toEqual({ kind: 'choice-list', word: 'strength', values: [{ id: 'mild' }] })
    expect(starterOfDealt('strength', [{ label: 'Tea' }])).toBeNull()
    expect(starterOfDealt('', [{ label: 'Mild', id: 'mild' }])).toBeNull()
    const other = starterListOf({ kind: 'choice-list', word: 'burn', values: [{ id: 'even' }] })
    // a list for another word gives way to the one read from what was dealt
    expect(typedOfferable({ word: 'strength', typed: 'mild', starter: other, dealt: [{ label: 'Mild', id: 'mild' }] }))
      .toEqual({ ok: false, why: 'dealt' })
  })
})

describe('where it is offered', () => {
  it('takes the first host of the nearest branch that names one, deepest first', async () => {
    const marks = new Map<string, string[]>([['journal', [' One.Test ', 'two.test']], ['journal/entry/notes', []]])
    const asked: string[] = []
    const hostsOf = async (segments: readonly string[]) => { asked.push(segments.join('/')); return marks.get(segments.join('/')) ?? [] }
    expect(await hostOfStanding(['journal', 'entry', 'notes'], hostsOf)).toBe('one.test')
    expect(asked).toEqual(['journal/entry/notes', 'journal/entry', 'journal'])
  })

  it('asks the hive\'s root last, as contribute does', async () => {
    const asked: string[] = []
    const rootOnly = async (segments: readonly string[]) => { asked.push(segments.join('/')); return segments.length ? [] : ['Root.Test'] }
    expect(await hostOfStanding(['journal', 'entry', 'notes'], rootOnly)).toBe('root.test')
    expect(asked).toEqual(['journal/entry/notes', 'journal/entry', 'journal', ''])
    // standing at the root, the root is asked
    expect(await hostOfStanding([], async () => ['one.test'])).toBe('one.test')
  })

  it('says no host when no branch names one, or a read fails', async () => {
    const asked: string[] = []
    expect(await hostOfStanding(['a', 'b'], async segments => { asked.push(segments.join('/')); return [] })).toBe('')
    expect(asked).toEqual(['a/b', 'a', ''])
    expect(await hostOfStanding([], async () => [])).toBe('')
    expect(await hostOfStanding(['a'], async () => { throw new Error('cold') })).toBe('')
  })

  it('hands the offerer the list, the words and the starter, and never throws', async () => {
    const offerable = typedOfferable({ word: 'Strength', typed: 'Full and peppery', starter: STRENGTH })
    if (!offerable.ok) throw new Error('offerable')
    const asked: ChoiceOfferAsk[] = []
    const ok: ChoiceOfferResult = { ok: true, value: 'Full and peppery', host: 'one.test', already: false, values: ['Full and peppery'] }
    expect(await offerTyped(offerable, 'one.test', { offer: async ask => { asked.push(ask); return ok } })).toBe(ok)
    expect(asked).toEqual([{ host: 'one.test', word: 'strength', typed: 'Full and peppery', starter: STRENGTH }])
    expect(await offerTyped(offerable, 'one.test', { offer: async () => { throw new Error('down') } }))
      .toEqual({ ok: false, reason: 'failed', value: 'Full and peppery', host: 'one.test', detail: 'down' })
  })
})

// ── the tag ───────────────────────────────────────────────────────────

const surfaces: HTMLElement[] = []
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  for (const surface of surfaces.splice(0)) surface.remove()
})

const surface = (): HTMLElement => {
  const host = document.createElement('div')
  document.body.appendChild(host)
  surfaces.push(host)
  return host
}

const done = (value = 'Rum and coffee', host = 'one.test'): ChoiceOfferResult =>
  ({ ok: true, value, host, already: false, sig: 'a'.repeat(64), values: [value] })

/** An offer that answers what it is told, counting each one. */
const deps = (answers: ChoiceOfferResult[] = [done()], host = 'one.test') => {
  const asked: ChoiceOfferAsk[] = []
  let gate: (() => void) | null = null
  const value: TypedOfferDeps & { asked: ChoiceOfferAsk[]; hold(): void; let(): void } = {
    asked,
    hostOf: async () => host,
    offer: async ask => {
      asked.push(ask)
      if (gate !== null) await new Promise<void>(resolve => { gate = resolve })
      return answers.shift() ?? done()
    },
    hold: () => { gate = () => undefined },
    let: () => { const go = gate; gate = null; go?.() },
  }
  return value
}

const flush = async (): Promise<void> => { for (let i = 0; i < 8; i++) await Promise.resolve() }

const lay = (ask: Partial<OfferTagAsk> & Pick<OfferTagAsk, 'host'>) =>
  layOfferTag({ answer: { word: 'pairing', typed: 'Rum and coffee' }, trusted: () => true, ...ask })

const cardOf = (tag: { element: HTMLElement }): HTMLButtonElement => tag.element.querySelector('button')!
const saidOf = (tag: { element: HTMLElement }): HTMLElement => tag.element.querySelector('[role=status]')!

describe('the offer tag', () => {
  it('is laid only for an answer that can be offered, and only when a host is known', async () => {
    const host = surface()
    expect(await lay({ host, answer: { word: 'flavour', typed: 'Cedar' }, deps: deps() })).toBeNull()
    expect(await lay({ host, deps: deps([], '') })).toBeNull()
    expect(host.querySelector('.hc-journal-offer-tag')).toBeNull()
    const offer = deps()
    expect(offer.asked).toEqual([])
  })

  it('hangs beside the page saying what it offers and where, and offers nothing by itself', async () => {
    const host = surface()
    const offer = deps()
    const tag = (await lay({ host, deps: offer, at: { x: 40.4, y: 120.6 } }))!
    expect(tag.element.parentElement).toBe(host)
    expect(tag.element.style.left).toBe('40px')
    expect(tag.element.style.top).toBe('121px')
    expect(tag.value).toBe('Rum and coffee')
    expect(tag.host).toBe('one.test')
    const card = cardOf(tag)
    expect(card.type).toBe('button')
    expect(card.getAttribute('aria-label')).toBe(tagWord('journal.choices.share.label', { value: 'Rum and coffee', host: 'one.test' }))
    expect(card.textContent).toContain('Rum and coffee')
    expect(card.textContent).toContain('one.test')
    expect(card.textContent).toContain(english['journal.choices.share.offer'])
    // the note is there from the start, empty, so what it later says is read out
    expect(saidOf(tag).getAttribute('aria-live')).toBe('polite')
    expect(saidOf(tag).textContent).toBe('')
    await flush()
    expect(offer.asked).toEqual([])
    expect(host.querySelectorAll('style[data-journal-sheet="offer-tag"]')).toHaveLength(1)
  })

  it('hangs at the surface\'s lower leading corner when no spot is given', async () => {
    const tag = (await lay({ host: surface(), deps: deps() }))!
    expect(tag.element.classList.contains('hc-journal-offer-tag-corner')).toBe(true)
  })

  it('offers nothing for a press no person made', async () => {
    const host = surface()
    const offer = deps()
    const tag = (await layOfferTag({ host, answer: { word: 'pairing', typed: 'Rum and coffee' }, deps: offer }))!
    cardOf(tag).click() // a script's click: not trusted
    await flush()
    expect(offer.asked).toEqual([])
    expect(tag.element.dataset['state']).toBe('resting')
  })

  it('offers once when pressed, then flies to the lists and says how it went', async () => {
    const host = surface()
    const offer = deps()
    const heard: ChoiceOfferResult[] = []
    const tag = (await lay({ host, deps: offer, offered: result => heard.push(result) }))!
    offer.hold()
    cardOf(tag).click()
    cardOf(tag).click()
    await flush()
    expect(tag.element.dataset['state']).toBe('sending')
    expect(cardOf(tag).getAttribute('aria-busy')).toBe('true')
    expect(saidOf(tag).textContent).toBe(english['journal.choices.share.sending'])
    offer.let()
    await flush()
    expect(offer.asked).toEqual([{ host: 'one.test', word: 'pairing', typed: 'Rum and coffee', starter: null }])
    expect(heard).toHaveLength(1)
    expect(tag.element.dataset['state']).toBe('away')
    expect(cardOf(tag).getAttribute('aria-disabled')).toBe('true')
    expect(saidOf(tag).textContent).toBe('Offered “Rum and coffee” to everyone\'s answers on one.test.')
    cardOf(tag).click()
    await flush()
    expect(offer.asked).toHaveLength(1)
  })

  it('takes itself away once its note has been read out', async () => {
    vi.useFakeTimers()
    const host = surface()
    const tag = (await lay({ host, deps: deps() }))!
    cardOf(tag).click()
    await vi.advanceTimersByTimeAsync(0)
    expect(tag.element.dataset['state']).toBe('away')
    await vi.advanceTimersByTimeAsync(5200)
    expect(tag.element.dataset['state']).toBe('leaving')
    await vi.advanceTimersByTimeAsync(MOTION.settle)
    expect(tag.element.isConnected).toBe(false)
    expect(hangingTag(host)).toBeNull()
  })

  it('says why when refused, beside a mark, and a press tries again where that helps', async () => {
    const host = surface()
    const offer = deps([{ ok: false, reason: 'moved', value: 'Rum and coffee', host: 'one.test' }, done()])
    const tag = (await lay({ host, deps: offer }))!
    cardOf(tag).click()
    await flush()
    expect(tag.element.dataset['state']).toBe('refused')
    const said = saidOf(tag)
    expect(said.classList.contains('alert')).toBe(true)
    expect((said.querySelector('.hc-journal-offer-tag-mark') as HTMLElement).hidden).toBe(false)
    expect(said.textContent).toContain('changed in another place')
    expect(said.textContent).toContain(english['journal.choices.share.again'])
    cardOf(tag).click()
    await flush()
    expect(offer.asked).toHaveLength(2)
    expect(tag.element.dataset['state']).toBe('away')
    expect((said.querySelector('.hc-journal-offer-tag-mark') as HTMLElement).hidden).toBe(true)
  })

  it('cannot be pressed again for a refusal a press would not help', async () => {
    const offer = deps([{ ok: false, reason: 'too-long', value: 'Rum and coffee', host: 'one.test' }])
    const tag = (await lay({ host: surface(), deps: offer }))!
    cardOf(tag).click()
    await flush()
    expect(cardOf(tag).getAttribute('aria-disabled')).toBe('true')
    cardOf(tag).click()
    await flush()
    expect(offer.asked).toHaveLength(1)
  })

  it('is one to a surface: a new answer of one\'s own takes the unpressed tag down', async () => {
    vi.useFakeTimers()
    const host = surface()
    const first = (await lay({ host, deps: deps() }))!
    const second = (await lay({ host, deps: deps(), answer: { word: 'pairing', typed: 'Cold brew' } }))!
    expect(first.element.dataset['state']).toBe('leaving')
    expect(hangingTag(host)).toBe(second)
    await vi.advanceTimersByTimeAsync(MOTION.settle)
    expect(first.element.isConnected).toBe(false)
    expect(second.element.isConnected).toBe(true)
  })

  it('on a surface outside the scene, goes on its own Escape and keeps the key from the surface', async () => {
    vi.useFakeTimers()
    const host = surface()
    const outside = vi.fn()
    host.addEventListener('keydown', outside)
    const tag = (await lay({ host, deps: deps() }))!
    cardOf(tag).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(outside).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(MOTION.settle)
    expect(tag.element.isConnected).toBe(false)
  })

  it('in the scene, where Escape is heard first on the window, goes through escapeHangingTag', async () => {
    vi.useFakeTimers()
    const host = surface()
    const tag = (await lay({ host, deps: deps() }))!
    // The scene's Escape, as lifecycle.ts binds it: window capture, stopped
    // there; its first step asks the tag, then the drawer, the pen, leaving.
    const went: string[] = []
    const sceneKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopImmediatePropagation()
      went.push(escapeHangingTag(host) ? 'tag' : 'leave')
    }
    window.addEventListener('keydown', sceneKey, true)
    try {
      cardOf(tag).focus()
      cardOf(tag).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      // the tag was the one with the focus: the key was its, not the journal's
      expect(went).toEqual(['tag'])
      expect(tag.element.dataset['state']).toBe('leaving')
      expect(tag.element.contains(document.activeElement)).toBe(false)
      await vi.advanceTimersByTimeAsync(MOTION.settle)
      expect(tag.element.isConnected).toBe(false)
      // the next Escape is the scene's own
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      expect(went).toEqual(['tag', 'leave'])
    } finally {
      window.removeEventListener('keydown', sceneKey, true)
    }
  })

  it('leaves Escape to the scene when the tag does not hold the focus', async () => {
    const host = surface()
    expect(escapeHangingTag(host)).toBe(false)
    const tag = (await lay({ host, deps: deps() }))!
    expect(escapeHangingTag(host)).toBe(false)
    expect(tag.element.dataset['state']).not.toBe('leaving')
    expect(tag.element.isConnected).toBe(true)
  })

  it('lets the hive\'s shortcuts go when its surface is taken away while it holds the focus', async () => {
    const emitted = vi.spyOn(EffectBus, 'emit')
    const host = surface()
    const tag = (await lay({ host, deps: deps() }))!
    cardOf(tag).focus()
    host.remove()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(emitted).toHaveBeenCalledWith('keymap:unsuppress', { reason: tag.element.id })
    expect(hangingTag(host)).toBeNull()
  })

  it('holds the hive\'s shortcuts while it has the focus, so Space does not pan the hive', async () => {
    const emitted = vi.spyOn(EffectBus, 'emit')
    const tag = (await lay({ host: surface(), deps: deps() }))!
    const card = cardOf(tag)
    card.focus()
    expect(emitted).toHaveBeenCalledWith('keymap:suppress', { reason: tag.element.id })
    card.blur()
    expect(emitted).toHaveBeenCalledWith('keymap:unsuppress', { reason: tag.element.id })
  })

  it('hangs at the same small turn every time for the same words: the kit\'s tag\'s turn', async () => {
    expect(tagHang('Rum and coffee')).toBe(tagHang('Rum and coffee'))
    for (const words of ['a', 'Rum and coffee', 'Cold brew', '珈琲']) {
      expect(Math.abs(tagHang(words))).toBeLessThanOrEqual(4)
    }
    const tag = (await lay({ host: surface(), deps: deps() }))!
    expect(tag.element.style.getPropertyValue('--hc-tag-hang')).toBe(`${tagHang(tag.value)}deg`)
  })

  it('is the kit\'s paper tag with a brass eyelet, the tag\'s sheet given to its surface once', async () => {
    const host = surface()
    const tag = (await lay({ host, deps: deps() }))!
    const card = cardOf(tag)
    expect(card.classList.contains(TAG_CLASS)).toBe(true)
    expect(card.dataset['mark']).toBe('eyelet')
    expect(card.dataset['cut']).toBe('cut')
    expect(host.querySelectorAll('style[data-journal-sheet="tag"]')).toHaveLength(1)
    expect(host.querySelectorAll('style[data-journal-sheet="offer-tag"]')).toHaveLength(1)
    // No face or eyelet of its own: the tag draws them.
    expect(tag.element.querySelector('.hc-journal-offer-tag-face, .hc-journal-offer-tag-eyelet')).toBeNull()
  })
})

describe('the look', () => {
  const sources = ['offer-tag.ts', 'typed-offer.ts'].map(name => readFileSync(join(here, name), 'utf8'))

  it('writes no colour of its own: every colour is a role of the look', () => {
    for (const source of sources) {
      expect(source).not.toMatch(/#[0-9a-f]{3,8}\b/i)
      expect(source).not.toMatch(/\b(?:rgba?|hsla?)\(/i)
    }
    expect(TAG_CSS).toContain('var(--journal-plate,')
    expect(OFFER_TAG_CSS).toContain('var(--journal-alert,')
  })

  it('is a thing to press with a finger, its focus always seen, and still with reduced motion', () => {
    expect(TAG_CSS).toContain(`min-height:${TOUCH_MIN_REM}rem`)
    expect(TAG_CSS).toMatch(/\.hc-journal-tag:focus-visible\{outline:/)
    expect(TAG_CSS).toContain('@media (prefers-reduced-motion:reduce)')
    expect(OFFER_TAG_CSS).toContain('@media (prefers-reduced-motion:reduce)')
    // Its look is the tag's: no manila, eyelet or fly-away of its own.
    expect(OFFER_TAG_CSS).not.toMatch(/-face\{|-eyelet\{|hc-journal-offer-away/)
    expect(OFFER_TAG_CSS).not.toMatch(/border:[^;]*solid[^;]*var\(--journal-hairline/) // no bordered chip
  })

  it('rings its focus cased in plate: it hangs over the scene, not on one of the five surfaces', () => {
    const ring = /\.hc-journal-tag:focus-visible\{([^}]*)\}/.exec(TAG_CSS)?.[1] ?? ''
    expect(ring).toMatch(/outline:[^;]*var\(--journal-gilt,/)
    expect(ring).toMatch(/box-shadow:0 0 0 [\d.]+rem var\(--journal-plate,/)
    // No rule of the offer's own takes the casing away.
    expect(OFFER_TAG_CSS).not.toMatch(/focus-visible/)
  })

  it('stands lifted, in its lifted shadow, while it is sent, whatever the pointer is over', async () => {
    const { tag, card } = await layTagForLook()
    // The kit's hover lift leaves a busy tag alone, so the offer's own lift holds.
    expect(TAG_CSS).toMatch(/:not\(\[aria-disabled=true\],\[aria-busy=true\]\):hover/)
    const sending = /\.hc-journal-offer-tag\[data-state=sending\] ([^{]*)\{([^}]*)\}/.exec(OFFER_TAG_CSS)
    expect(sending?.[1]).toBe('.hc-journal-offer-tag-card.hc-journal-offer-tag-card')
    expect(sending?.[2]).toMatch(/--hc-tag-rise:-/)
    expect(sending?.[2]).toMatch(/filter:var\(--hc-tag-shadow,drop-shadow/)
    expect(tag.element.contains(card)).toBe(true)
  })

  it('hangs from its eyelet on a string that runs up from it, plumb', async () => {
    const { card } = await layTagForLook()
    const string = card.querySelector('.hc-journal-offer-tag-string')
    expect(string?.getAttribute('aria-hidden')).toBe('true')
    const rule = /\.hc-journal-offer-tag-string\{([^}]*)\}/.exec(OFFER_TAG_CSS)?.[1] ?? ''
    // Its foot at the eyelet's middle: half way down the tag, across at the kit's hole.
    expect(rule).toContain('bottom:50%')
    expect(rule).toContain(`inset-inline-start:calc(${TAG_PAGE.holeAt + TAG_PAGE.hole / 2}rem - `)
    // Turned back against the tag's own turn.
    expect(rule).toContain('rotate(calc(var(--hc-tag-hang,0deg) * -1))')
    // The picture that flies away leaves its string behind.
    expect(OFFER_TAG_CSS).toContain('.hc-journal-offer-tag-card[aria-hidden=true] .hc-journal-offer-tag-string{display:none}')
  })
})

/** A tag laid on a surface for the look's checks. */
async function layTagForLook(): Promise<{ tag: NonNullable<Awaited<ReturnType<typeof layOfferTag>>>; card: HTMLElement }> {
  const tag = await lay({ host: surface(), deps: deps() })
  if (!tag) throw new Error('no tag was laid')
  return { tag, card: cardOf(tag) }
}

describe('the words', () => {
  it('is a sound fragment in every locale the shell ships, and names no key another fragment names', () => {
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8'))
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
    const mine = Object.keys(english)
    const elsewhere = findFragments(paths.domain).filter(({ where }) => where !== 'journal/choices/offer/words/words.json')
    expect(elsewhere.length).toBeGreaterThan(0)
    for (const { fragment: other } of elsewhere) {
      const theirs = Object.keys((other as { en?: Record<string, string> } | undefined)?.en ?? {})
      expect(theirs.filter(key => mine.includes(key))).toEqual([])
    }
    expect(mine.every(key => key.startsWith('journal.choices.share.'))).toBe(true)
  })

  it('carries every key the tag says, and each locale is its own words', () => {
    const source = readFileSync(join(here, 'offer-tag.ts'), 'utf8')
    const said = [...source.matchAll(/'(journal\.choices\.share\.[a-z-]+)'/g)].map(([, key]) => key!)
    expect(new Set(said)).toEqual(new Set(Object.keys(english)))
    const fragment = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    for (const [locale, table] of Object.entries(fragment)) {
      if (locale === 'en') continue
      expect(table['journal.choices.share.label'], locale).not.toBe(english['journal.choices.share.label'])
    }
  })
})
