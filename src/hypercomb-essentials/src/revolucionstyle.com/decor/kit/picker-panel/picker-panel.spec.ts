// revolucionstyle.com/decor/kit/picker-panel/picker-panel.spec.ts
//
// THE PICKER PANEL (W1-07, made a drawer by W1-RICH): the one surface every
// picker opens in, and the one code path that offers an aspect's answers
// (scene/seams/choices.ts).
//
//   - what is one answer (CT6): a starter id, else the fold of the words
//   - never a flavour: the wheel's list is the wheel's, never dealt here
//   - closed, open, searching, with suggestions, empty
//   - the keyboard route: move, choose, a letter opens the blank card,
//     without the pointer; the hive's shortcuts held while the drawer is out
//   - the touch route: press, press elsewhere, without a key
//   - things handled: the drawer grows from the press, each card lies as it
//     always lies and leans to the pointer, a chosen card flies to the sheet
//     in an arc, nothing travels with reduced motion
//   - the look: roles and the look's materials only, cards not chips, touch
//     sizes, focus always visible, reduced motion
//   - the words: one fragment, fourteen locales, every key it says
//   - the seam: answers once, the drawer put up beside the page, the
//     artifact's words, a typed answer kept as typed, a naming aspect one
//     decision, a flavour aspect handed to the wheel

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import { LOOK, MATERIAL_TINT, MOTION, TOUCH_MIN_REM } from '../../look/journal-look.js'
import { FLAVOR_CATEGORIES } from '../../../wheel/flavor-data.js'
import { fragmentProblems, shippedLocales, paths as wordPaths } from '../../../journal/words/assemble-words.mjs'
import {
  enterChoice, finds, itemKey, named, offersTyped, typedText, wheelFlavour, type PickerItem,
} from './picker-match.js'
import { PICKER_CSS, openPickerPanel, openingClick, placePickerPanel, type PickerAsk, type PickerPanel } from './picker-panel.js'
import { CARD_CHOSEN, CARD_CLASS, CARD_CSS, CARD_PICTURE_PROPERTY, ON_PAPER, PAPER_ROLES } from '../parts/card/card.js'
import { LIE, lie } from '../parts/lie.js'

// The seam reads the tiles under an aspect's tile through the hive; here the
// hive is a map.
const tilesUnder = new Map<string, string[]>()
vi.mock('../../../../commands/trait-read.js', () => ({
  childNamesAt: async (segments: readonly string[]) => tilesUnder.get(segments.join('/')) ?? [],
}))
vi.mock('../../../../commands/decoration-kind-index.js', () => ({
  titleForLabel: (name: string) => (name === 'titled-one' ? 'A Titled One' : ''),
}))

const here = dirname(fileURLToPath(import.meta.url))
const read = (file: string): string => readFileSync(join(here, file), 'utf8')

const STRENGTH: PickerItem[] = [
  { label: 'Mild', id: 'mild' }, { label: 'Mild to medium', id: 'mild-medium' }, { label: 'Medium', id: 'medium' },
  { label: 'Medium to full', id: 'medium-full' }, { label: 'Full', id: 'full' },
]
/** What was poured with it: three families, none of them the wheel's. */
const DRINKS: PickerItem[] = [
  { label: 'Cognac', group: 'Spirits' }, { label: 'Bourbon', group: 'Spirits' },
  { label: 'Cava', group: 'Wine' }, { label: 'Port', group: 'Wine' },
  { label: 'Apple cider', group: 'Soft', id: 'apple-cider' },
]
/** The flavour wheel's own list, as the flavour seal offers it. */
const WHEEL: PickerItem[] = FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(note => ({ label: note.label, group: family.label })))

let host: HTMLElement
let panel: PickerPanel | null = null
let chosen: { label: string; typed: boolean }[] = []
let aways = 0

beforeEach(() => {
  host = document.createElement('div')
  host.id = 'hc-journal-scene-host'
  document.body.appendChild(host)
  chosen = []
  aways = 0
  tilesUnder.clear()
})

afterEach(() => {
  panel?.close()
  panel = null
  host.remove()
  delete (window as { ioc?: unknown }).ioc
  vi.unstubAllGlobals()
})

function open(ask: Partial<PickerAsk> = {}): PickerPanel {
  panel = openPickerPanel({
    host,
    title: 'How strong it was.',
    label: 'Strength',
    items: STRENGTH,
    chose: (item, how) => { chosen.push({ label: item.label, typed: how.typed }) },
    away: () => { aways++ },
    ...ask,
  })
  return panel
}

const el = (): HTMLElement => panel!.element
const field = (): HTMLInputElement => el().querySelector<HTMLInputElement>('.hc-journal-picker-search')!
const write = (): HTMLButtonElement => el().querySelector<HTMLButtonElement>('.hc-journal-picker-write')!
const answers = (): HTMLButtonElement[] => [...el().querySelectorAll<HTMLButtonElement>('button.hc-journal-picker-option')]
const showing = (): string[] => answers().filter(b => !b.hidden && !b.closest('[hidden]')).map(b => b.firstChild?.textContent ?? '')
const answer = (label: string): HTMLButtonElement => {
  const found = answers().find(b => b.firstChild?.textContent === label)
  if (!found) throw new Error(`no answer ${label}`)
  return found
}
/** Write in the field, opening it first as a participant would. */
const type = (text: string): void => {
  if (field().hidden) write().click()
  field().value = text
  field().dispatchEvent(new Event('input', { bubbles: true }))
}
const key = (target: Element, name: string, more: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...more })
  target.dispatchEvent(event)
  return event
}
const press = (target: Element): void => {
  const Pointer = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent
  target.dispatchEvent(new Pointer('pointerdown', { bubbles: true, cancelable: true }))
}

// ── what is one answer ────────────────────────────────────────────────

describe('one answer, by CT6', () => {
  it('is its starter id, else the fold of its words', () => {
    expect(itemKey({ label: 'Petit Corona' })).toBe('petit-corona')
    expect(itemKey({ label: 'anything', id: 'petit-corona' })).toBe('petit-corona')
    expect(itemKey({ label: 'Petit Corona', id: 'Not An Id' })).toBe('petit-corona')
  })

  it('is found by a folded search, in its words, its family or its id', () => {
    expect(finds({ label: 'Petit Corona' }, 'petit cor')).toBe(true)
    expect(finds({ label: 'Petit Corona' }, 'PETIT-CORONA')).toBe(true)
    expect(finds({ label: 'Port', group: 'Wine' }, 'wine')).toBe(true)
    expect(finds({ label: 'Cava', id: 'sparkling-wine' }, 'sparkling')).toBe(true)
    expect(finds({ label: 'Port' }, 'cava')).toBe(false)
    // A family or an id is found by the start of one of its words, not by any part.
    expect(finds({ label: 'Rum', group: 'Spirits' }, 'ir')).toBe(false)
    expect(finds({ label: 'Pisco', group: 'Spirits' }, 'sc')).toBe(true)
    expect(finds({ label: 'Rum', group: 'Dark spirits' }, 'spirits')).toBe(true)
    expect(finds({ label: 'Cava', id: 'sparkling-wine' }, 'wine')).toBe(true)
    expect(finds({ label: 'Cava', id: 'sparkling-wine' }, 'parkling')).toBe(false)
    expect(finds({ label: 'Port' }, '   ')).toBe(true)
  })

  it('is named exactly by words that fold to it, never by a part of them', () => {
    expect(named(DRINKS, 'apple-cider')?.label).toBe('Apple cider')
    expect(named(DRINKS, 'Apple  Cider')?.label).toBe('Apple cider')
    expect(named(DRINKS, 'apple')).toBeUndefined()
  })

  it('chooses on Enter what the search names, else the first it finds, else the words as typed', () => {
    expect(enterChoice(DRINKS, 'cava', true)).toEqual({ item: DRINKS[2] })
    expect(enterChoice(DRINKS.slice(2, 4), 'o', true)).toEqual({ item: DRINKS[2] })
    expect(enterChoice([], '  rum   and  cola ', true)).toEqual({ typed: 'rum and cola' })
    expect(enterChoice([], 'rum', false)).toBeNull()
    expect(enterChoice(DRINKS, '', true)).toBeNull()
  })

  it('offers the words typed only when they say something and name nothing on offer', () => {
    expect(offersTyped(DRINKS, 'Rum', true)).toBe(true)
    expect(offersTyped(DRINKS, 'COGNAC', true)).toBe(false)
    expect(offersTyped(DRINKS, '   ', true)).toBe(false)
    expect(offersTyped(DRINKS, 'Rum', false)).toBe(false)
    expect(typedText('  a   b ')).toBe('a b')
  })
})

// ── never a flavour ───────────────────────────────────────────────────

describe('never a flavour: the wheel\'s list is the wheel\'s', () => {
  it('knows an answer of the wheel by its id or its words, and its family', () => {
    expect(wheelFlavour({ label: 'Black pepper' })).toBe('spice')
    expect(wheelFlavour({ label: 'Pimienta negra', id: 'black-pepper' })).toBe('spice')
    expect(wheelFlavour({ label: 'CEDAR' })).toBe('wood')
    expect(wheelFlavour({ label: 'Port' })).toBeUndefined()
  })

  it('never guesses the wheel\'s list from what it holds: a pairing of Espresso, Tea, Rum and Whiskey is dealt whole', () => {
    expect(WHEEL.length).toBeGreaterThan(20)
    // Half of these are flavours of the wheel, from two of its families; they
    // are still what was drunk with it, and the drawer deals every one.
    const drinks = ['Espresso', 'Tea', 'Rum', 'Whiskey'].map(label => ({ label }))
    expect(drinks.filter(drink => wheelFlavour(drink)).length).toBeGreaterThanOrEqual(2)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    open({ items: drinks })
    expect(showing()).toEqual(['Espresso', 'Tea', 'Rum', 'Whiskey'])
    // Even the wheel's own list is dealt when nobody says it is the wheel's.
    panel!.close()
    open({ items: WHEEL.slice(0, 6) })
    expect(showing()).toEqual(WHEEL.slice(0, 6).map(item => item.label))
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('deals none of the wheel\'s flavours into the drawer when the caller says the list is the wheel\'s', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    open({ wheel: true, items: [...WHEEL, { label: 'Rum raisin', group: 'Yours' }], suggestions: [{ label: 'Cedar', note: 'others who smoked this' }] })
    expect(showing()).toEqual(['Rum raisin'])
    expect(answers().some(b => wheelFlavour({ label: b.firstChild?.textContent ?? '' }))).toBe(false)
    type('cedar')
    expect(showing()).toEqual(['Use “cedar”'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})

// ── closed and open ───────────────────────────────────────────────────

describe('closed and open', () => {
  it('is nothing on the surface until it is opened', () => {
    expect(host.querySelector('.hc-journal-picker')).toBeNull()
  })

  it('opens as a labelled dialog: the question, the answers in one listbox, the field behind "write your own"', () => {
    open()
    expect(el().parentElement).toBe(host)
    expect(el().getAttribute('role')).toBe('dialog')
    expect(el().getAttribute('aria-label')).toBe('Strength')
    expect(document.getElementById(el().getAttribute('aria-describedby')!)?.textContent).toMatch(/Arrow keys/)
    expect(el().querySelector('.hc-journal-picker-title')?.textContent).toBe('How strong it was.')
    const list = el().querySelector('[role="listbox"]')!
    expect(list.getAttribute('aria-multiselectable')).toBe('true')
    expect(field().getAttribute('aria-controls')).toBe(list.id)
    // No search box is the first thing seen: a quiet gesture opens it.
    expect(field().hidden).toBe(true)
    expect(write().hidden).toBe(false)
    expect(write().textContent).toBe('Write your own')
    expect(write().getAttribute('aria-controls')).toBe(field().id)
    expect(write().getAttribute('aria-expanded')).toBe('false')
    expect(list.contains(write())).toBe(false)
    expect(document.activeElement).toBe(answer('Mild'))
    expect(answers().map(b => b.textContent)).toEqual(STRENGTH.map(item => item.label))
    expect(answers().every(b => b.type === 'button' && b.getAttribute('role') === 'option' && list.contains(b))).toBe(true)
    expect(answers().every(b => b.getAttribute('aria-selected') === 'false')).toBe(true)
  })

  it('lists the answers family by family, under each family\'s name, with the caller\'s names on the parts', () => {
    open({ items: DRINKS, name: 'hc-journal-scene-choices' })
    expect(el().classList.contains('hc-journal-scene-choices')).toBe(true)
    expect(el().querySelector('.hc-journal-scene-choices-title')?.textContent).toBe('How strong it was.')
    expect([...el().querySelectorAll('.hc-journal-scene-choices-group')].map(h => h.textContent)).toEqual(['Spirits', 'Wine', 'Soft'])
    const rows = [...el().querySelectorAll('.hc-journal-scene-choices-row')].map(row => [...row.querySelectorAll('button')].map(b => b.textContent))
    expect(rows).toEqual([['Cognac', 'Bourbon'], ['Cava', 'Port'], ['Apple cider']])
    for (const group of el().querySelectorAll('[role="group"][aria-labelledby]')) {
      expect(document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent).toBeTruthy()
    }
  })

  it('is one decision only when asked, so the list is not a multiple choice', () => {
    open({ one: true })
    expect(el().querySelector('[role="listbox"]')?.hasAttribute('aria-multiselectable')).toBe(false)
  })

  it('comes up with what is already said marked chosen, by label, id or fold', () => {
    open({ chosen: ['Medium', 'full', 'MILD to Medium'] })
    expect(answers().filter(b => b.classList.contains('chosen')).map(b => b.textContent)).toEqual(['Mild to medium', 'Medium', 'Full'])
  })

  it('opens the field at "write your own", and puts it back once it is left empty', () => {
    open()
    write().click()
    expect(field().hidden).toBe(false)
    expect(write().hidden).toBe(true)
    expect(write().getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(field())
    answer('Mild').focus()
    expect(field().hidden).toBe(true)
    expect(write().hidden).toBe(false)
    // Holding words, it stays open when left.
    type('med')
    answer('Medium').focus()
    expect(field().hidden).toBe(false)
  })

  it('takes no choice from the click a finger\'s tap leaves behind once the drawer is out under it (MS3)', () => {
    // The browser's click for the tap that opened the drawer: from a pointer,
    // made by the browser, with no press begun in the drawer. It turns no card.
    expect(openingClick(false, { isTrusted: true, detail: 1 })).toBe(true)
    // A press begun in the drawer, the keys (no count), or a click a script made: they count.
    expect(openingClick(true, { isTrusted: true, detail: 1 })).toBe(false)
    expect(openingClick(false, { isTrusted: true, detail: 0 })).toBe(false)
    expect(openingClick(false, { isTrusted: false, detail: 1 })).toBe(false)
    // On a drawer, a press begun on the blank card and its click turn it.
    open()
    press(write())
    write().click()
    expect(field().hidden).toBe(false)
  })

  it('says "search" where its own answers are all it takes', () => {
    open({ typed: false })
    expect(write().textContent).toBe('Search the answers')
  })

  it('closes cleanly: off the surface, the focus given back, a later press outside heard by nobody', () => {
    const before = document.createElement('button')
    host.appendChild(before)
    before.focus()
    open()
    expect(document.activeElement).toBe(answer('Mild'))
    panel!.close()
    expect(host.querySelector('.hc-journal-picker')).toBeNull()
    expect(document.activeElement).toBe(before)
    expect(panel!.open).toBe(false)
    press(host)
    expect(aways).toBe(0)
    panel!.close()
  })

  it('keeps one sheet on its surface however often it opens', () => {
    open(); panel!.close(); open()
    expect(host.querySelectorAll('style[data-journal-sheet="picker"]')).toHaveLength(1)
  })

  it('forgets a press outside once its surface is gone with it', () => {
    open()
    host.remove()
    press(document.body)
    expect(aways).toBe(0)
  })
})

// ── searching ─────────────────────────────────────────────────────────

describe('searching', () => {
  it('narrows the answers by the fold, and hides a family with none left', () => {
    open({ items: DRINKS })
    type('co')
    expect(showing()).toEqual(['Cognac', 'Use “co”'])
    const families = [...el().querySelectorAll<HTMLElement>('.hc-journal-picker-section:not(.hc-journal-picker-typed)')]
    expect(families.map(f => f.hidden)).toEqual([false, true, true])
    type('wine')
    expect(showing()).toEqual(['Cava', 'Port', 'Use “wine”'])
    type('')
    expect(showing()).toEqual(DRINKS.map(item => item.label))
  })

  it('says how many it found, for assistive tools, and nothing when nothing is searched', () => {
    open({ items: DRINKS })
    const status = el().querySelector('[role="status"]')!
    expect(status.textContent).toBe('')
    type('o')
    expect(status.textContent).toBe('3 answers')
    type('port')
    expect(status.textContent).toBe('1 answer')
  })

  it('says when nothing matches, and offers the words as typed', () => {
    open({ items: DRINKS })
    type('  rum ')
    expect(showing()).toEqual(['Use “rum”'])
    const note = el().querySelector<HTMLElement>('.hc-journal-picker-empty')!
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Nothing here matches “rum”.')
  })

  it('marks what Enter will choose', () => {
    open({ items: DRINKS })
    type('o')
    expect([...el().querySelectorAll('.hc-journal-picker-next')].map(b => b.textContent)).toEqual(['Cognac'])
    type('port')
    expect([...el().querySelectorAll('.hc-journal-picker-next')].map(b => b.textContent)).toEqual(['Port'])
    type('')
    expect(el().querySelectorAll('.hc-journal-picker-next')).toHaveLength(0)
  })

  it('takes typed words that name an answer as that answer, with its id', () => {
    const got: PickerItem[] = []
    open({ items: DRINKS, chose: item => { got.push(item) } })
    type('APPLE CIDER')
    expect(el().querySelector('.hc-journal-picker-use')).toBeNull()
    key(field(), 'Enter')
    expect(got).toEqual([DRINKS[4]])
    expect(answer('Apple cider').classList.contains('chosen')).toBe(true)
    expect(field().value).toBe('')
  })

  it('keeps new words as typed, chosen in a row of their own, and offers them once', () => {
    open({ items: DRINKS })
    type('Rum  punch')
    key(field(), 'Enter')
    expect(chosen).toEqual([{ label: 'Rum punch', typed: true }])
    expect(field().value).toBe('')
    const yours = answer('Rum punch')
    expect(yours.closest('.hc-journal-picker-yours')).not.toBeNull()
    expect(yours.getAttribute('aria-selected')).toBe('true')
    type('rum punch')
    expect(el().querySelector('.hc-journal-picker-use')).toBeNull()
    expect(showing()).toEqual(['Rum punch'])
  })

  it('never offers typed words when the picker takes only its own answers', () => {
    open({ items: DRINKS, typed: false })
    type('rum')
    expect(showing()).toEqual([])
    key(field(), 'Enter')
    expect(chosen).toEqual([])
    expect(field().placeholder).toBe('Search the answers')
  })
})

// ── suggestions ───────────────────────────────────────────────────────

describe('a row for suggestions', () => {
  const SUGGESTED: PickerItem[] = [{ label: 'Cava', note: 'others who smoked this' }, { label: 'Mezcal' }]

  it('comes first, under its own heading, while nothing is searched', () => {
    open({ items: DRINKS, suggestions: SUGGESTED, name: 'hc-journal-scene-choices' })
    const first = el().querySelector('.hc-journal-picker-section')!
    expect(first.querySelector('.hc-journal-picker-heading')?.textContent).toBe('Suggested')
    expect([...first.querySelectorAll('button')].map(b => b.firstChild?.textContent)).toEqual(['Cava', 'Mezcal'])
    expect(first.querySelector('.hc-journal-picker-note')?.textContent).toBe('others who smoked this')
    // It is not one of the families: the caller's family names leave it alone.
    expect(first.querySelector('.hc-journal-scene-choices-group, .hc-journal-scene-choices-row')).toBeNull()
    type('mez')
    expect(first.hasAttribute('hidden')).toBe(true)
    expect(showing()).toEqual(['Use “mez”'])
  })

  it('chooses the same answer as the list does, and both show it chosen', () => {
    open({ items: DRINKS, suggestions: SUGGESTED })
    const suggested = answers().find(b => b.firstChild?.textContent === 'Cava')!
    suggested.click()
    expect(chosen).toEqual([{ label: 'Cava', typed: false }])
    expect(answers().filter(b => b.firstChild?.textContent === 'Cava').every(b => b.classList.contains('chosen'))).toBe(true)
  })

  it('is found by its whole name and chosen by Enter, though a search hides the row', () => {
    const got: { label: string; typed: boolean }[] = []
    open({ items: DRINKS, suggestions: SUGGESTED, chose: (item, how) => { got.push({ label: item.label, typed: how.typed }) } })
    type('mezcal')
    // Never a dead end: the words are offered, and they ARE the suggestion.
    expect(showing()).toEqual(['Use “mezcal”'])
    key(field(), 'Enter')
    expect(got).toEqual([{ label: 'Mezcal', typed: false }])
    expect(field().value).toBe('')
    expect(answers().find(b => b.firstChild?.textContent === 'Mezcal')?.classList.contains('chosen')).toBe(true)
  })

  it('shows chosen in the row what is chosen in the list by its id, though the row has only its words', () => {
    open({ suggestions: [{ label: 'Mild to medium', note: 'others who smoked this' }] })
    answers().filter(b => b.firstChild?.textContent === 'Mild to medium')[1]!.click()
    expect(answers().filter(b => b.firstChild?.textContent === 'Mild to medium').map(b => b.getAttribute('aria-selected'))).toEqual(['true', 'true'])
  })
})

// ── empty ─────────────────────────────────────────────────────────────

describe('empty', () => {
  it('invites the participant\'s own words when there is nothing to choose', () => {
    open({ items: [] })
    const note = el().querySelector<HTMLElement>('.hc-journal-picker-empty')!
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Nothing to choose from yet. Write your own above.')
    expect(answers()).toEqual([])
  })

  it('says only that, when its own answers are all it takes', () => {
    open({ items: [], typed: false })
    expect(el().querySelector('.hc-journal-picker-empty')?.textContent).toBe('Nothing to choose from yet.')
  })
})

// ── the keyboard route ────────────────────────────────────────────────

describe('by keyboard alone', () => {
  it('opens on the first answer, moves along them, and up to "write your own" and back', () => {
    open()
    expect(document.activeElement).toBe(answer('Mild'))
    key(answer('Mild'), 'ArrowUp')
    expect(document.activeElement).toBe(write())
    key(write(), 'ArrowDown')
    expect(document.activeElement).toBe(answer('Mild'))
    key(answer('Mild'), 'ArrowRight')
    expect(document.activeElement).toBe(answer('Mild to medium'))
    key(answer('Mild to medium'), 'ArrowDown')
    expect(document.activeElement).toBe(answer('Medium'))
    key(answer('Medium'), 'End')
    expect(document.activeElement).toBe(answer('Full'))
    key(answer('Full'), 'ArrowDown')
    expect(document.activeElement).toBe(answer('Full'))
    key(answer('Full'), 'Home')
    expect(document.activeElement).toBe(answer('Mild'))
    // With the field open, Up from the first answer goes to it, and Down back.
    key(answer('Mild'), 'm')
    expect(document.activeElement).toBe(field())
    key(field(), 'ArrowDown')
    expect(document.activeElement).toBe(answer('Mild'))
    key(answer('Mild'), 'ArrowUp')
    expect(document.activeElement).toBe(field())
  })

  it('opens the field at a letter typed anywhere in the drawer, with that letter in it', () => {
    open({ items: DRINKS })
    key(write(), 'c')
    expect(field().hidden).toBe(false)
    expect(document.activeElement).toBe(field())
    expect(field().value).toBe('c')
    expect(showing()).toEqual(['Cognac', 'Cava', 'Apple cider', 'Use “c”'])
  })

  it('keeps one answer in the tab order, the one the arrows last reached', () => {
    open()
    const tabbable = (): string[] => answers().filter(b => b.tabIndex === 0).map(b => b.textContent ?? '')
    expect(tabbable()).toEqual(['Mild'])
    answer('Medium').focus()
    expect(tabbable()).toEqual(['Medium'])
    type('full')
    expect(tabbable()).toEqual(['Medium to full'])
  })

  it('sends a letter typed on an answer to the search, and Backspace too', () => {
    open({ items: DRINKS })
    // Backspace with nothing written does nothing at all.
    expect(key(document.activeElement!, 'Backspace').defaultPrevented).toBe(true)
    expect(field().hidden).toBe(true)
    key(document.activeElement!, 'o')
    expect(document.activeElement).toBe(field())
    expect(field().value).toBe('o')
    // "o" is in Cognac, Bourbon and Port; no family or id opens with it.
    expect(showing()).toEqual(['Cognac', 'Bourbon', 'Port', 'Use “o”'])
    key(field(), 'ArrowDown')
    key(document.activeElement!, 'Backspace')
    expect(field().value).toBe('')
    expect(document.activeElement).toBe(field())
  })

  it('chooses from the search with Enter, clears it for the next, and stays for more', () => {
    open({ items: DRINKS })
    type('cav')
    key(field(), 'Enter')
    type('port')
    key(field(), 'Enter')
    expect(chosen.map(c => c.label)).toEqual(['Cava', 'Port'])
    expect(panel!.open).toBe(true)
    expect(document.activeElement).toBe(field())
  })

  it('does nothing with Enter on an empty search', () => {
    open()
    key(field(), 'Enter')
    expect(chosen).toEqual([])
  })

  it('never chooses while an input method is still composing', () => {
    open({ items: DRINKS })
    type('cav')
    key(field(), 'Enter', { isComposing: true })
    const legacy = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    Object.defineProperty(legacy, 'keyCode', { value: 229 })
    field().dispatchEvent(legacy)
    expect(key(field(), 'ArrowDown', { isComposing: true }).defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(field())
    expect(chosen).toEqual([])
    expect(field().value).toBe('cav')
    // The composition done, Enter chooses.
    key(field(), 'Enter')
    expect(chosen.map(c => c.label)).toEqual(['Cava'])
  })

  describe('the hive\'s own shortcuts', () => {
    /** The keymap as the hive has it: listening on the window in the capture
     *  phase, before the panel hears anything, held by `keymap:suppress`. */
    let invoked: string[] = []
    let offs: (() => void)[] = []
    const holds = new Set<string>()
    const keymap = (event: KeyboardEvent): void => { if (!holds.size) invoked.push(event.key) }

    beforeEach(() => {
      offs = [
        EffectBus.on<{ reason: string }>('keymap:suppress', ({ reason }) => { holds.add(reason) }),
        EffectBus.on<{ reason: string }>('keymap:unsuppress', ({ reason }) => { holds.delete(reason) }),
      ]
      // What the bus replays from earlier specs is not this one's.
      holds.clear()
      invoked = []
      window.addEventListener('keydown', keymap, true)
    })
    afterEach(() => {
      window.removeEventListener('keydown', keymap, true)
      for (const off of offs) off()
    })

    it('do not hear the keys pressed on an answer, Backspace and the arrows included', () => {
      open({ items: DRINKS })
      expect(holds.size).toBe(1)
      for (const name of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'Backspace', 'Home', 'End', 'a', 'p', 'c']) {
        answer('Cognac').focus()
        key(answer('Cognac'), name)
      }
      expect(invoked).toEqual([])
    })

    it('do not hear the panel itself on a coarse pointer', () => {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
      open()
      key(el(), 'ArrowDown')
      key(el(), 'h')
      expect(invoked).toEqual([])
    })

    it('hear again once it closes', () => {
      open()
      panel!.close()
      expect(holds.size).toBe(0)
      key(document.body, 'a')
      expect(invoked).toEqual(['a'])
    })

    it('hear again when its surface is taken down with it, without a press', async () => {
      open()
      host.remove()
      await new Promise(resolve => setTimeout(resolve, 0))
      expect(holds.size).toBe(0)
      expect(panel!.open).toBe(false)
    })

    it('hear Escape, which is the scene\'s, and nothing further out hears the rest', () => {
      open()
      const out: string[] = []
      const ear = (event: KeyboardEvent): void => { out.push(event.key) }
      window.addEventListener('keydown', ear)
      try {
        key(answer('Mild'), 'x')
        key(field(), 'Escape')
      } finally { window.removeEventListener('keydown', ear) }
      expect(out).toEqual(['Escape'])
    })
  })
})

// ── the touch route ───────────────────────────────────────────────────

describe('by touch alone', () => {
  it('opens on a coarse pointer without putting the keyboard up', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' }))
    open()
    expect(document.activeElement).toBe(el())
  })

  it('chooses at a press, stays up for more, and goes at a press outside, once', () => {
    open()
    press(answer('Medium'))
    answer('Medium').click()
    expect(chosen).toEqual([{ label: 'Medium', typed: false }])
    expect(answer('Medium').classList.contains('chosen')).toBe(true)
    expect(aways).toBe(0)
    press(host)
    press(host)
    expect(aways).toBe(1)
  })
  it('is pushed in by a tap on its pull, once (MS2 defect 4)', () => {
    open()
    const pull = el().querySelector('.hc-journal-picker-pull') as HTMLElement
    press(pull)
    expect(aways).toBe(0)
    pull.click()
    pull.click()
    expect(aways).toBe(1)
  })
})

// ── where it comes up ─────────────────────────────────────────────────

describe('where it comes up', () => {
  const sized = (width: number, height: number, panelWidth: number, panelHeight: number): HTMLElement => {
    Object.defineProperty(host, 'clientWidth', { configurable: true, value: width })
    Object.defineProperty(host, 'clientHeight', { configurable: true, value: height })
    const element = document.createElement('div')
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: panelWidth })
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: panelHeight })
    return element
  }

  it('stands beside the page, level with where it was asked for', () => {
    const element = sized(1440, 900, 352, 300)
    placePickerPanel(element, host, { beside: { x: 600, width: 400 }, at: { x: 0, y: 400 } })
    expect([element.style.left, element.style.top]).toEqual(['812px', '250px'])
  })

  it('keeps inside the surface, at a phone\'s width too', () => {
    const element = sized(375, 812, 352, 300)
    placePickerPanel(element, host, { beside: { x: 141, width: 260 }, at: { x: 0, y: 900 } })
    expect([element.style.left, element.style.top]).toEqual(['15px', '504px'])
    placePickerPanel(element, host, { at: { x: 0, y: -50 } })
    expect([element.style.left, element.style.top]).toEqual(['15px', '8px'])
  })

  it('grows out of the point pressed, else out of its near edge', () => {
    const element = sized(1440, 900, 352, 300)
    placePickerPanel(element, host, { beside: { x: 600, width: 400 }, at: { x: 300, y: 400 } })
    expect(element.style.getPropertyValue('--hc-picker-origin')).toBe('-512px 150px')
    placePickerPanel(element, host, {})
    expect(element.style.getPropertyValue('--hc-picker-origin')).toBe('0px 150px')
  })

  it('keeps the thing pressed in sight at its leading edge: beside it where there is room, never over it', () => {
    // A seal 56 wide, right of the page, pressed: the drawer stands just past
    // it, narrower than it would be, and grows out of it.
    const wide = sized(1440, 900, 432, 300)
    placePickerPanel(wide, host, { beside: { x: 600, width: 650 }, at: { x: 988, y: 826, width: 56 } })
    expect([wide.style.left, wide.style.top, wide.style.width]).toEqual(['1028px', '592px', '404px'])
    expect(wide.style.getPropertyValue('--hc-picker-origin')).toBe('-40px 234px')
    // On a phone the seals stand at the right edge: the drawer comes out on
    // their left, over the page, the seal still showing at its edge.
    const phone = sized(375, 812, 359, 300)
    placePickerPanel(phone, host, { beside: { x: 141, width: 260 }, at: { x: 330, y: 400, width: 56 } })
    expect([phone.style.left, phone.style.width]).toEqual(['8px', '282px'])
    expect(parseFloat(phone.style.left) + parseFloat(phone.style.width)).toBeLessThanOrEqual(330 - 28)
    // With no room either side for even the narrowest drawer, it comes up as
    // for a point, and its width is its own.
    const cramped = sized(320, 600, 300, 200)
    placePickerPanel(cramped, host, { at: { x: 160, y: 300, width: 56 } })
    expect([cramped.style.left, cramped.style.width]).toEqual(['12px', ''])
    // A press that is a point (a seal set down on the page) is as before.
    const dropped = sized(1440, 900, 352, 300)
    placePickerPanel(dropped, host, { beside: { x: 600, width: 400 }, at: { x: 640, y: 400 } })
    expect([dropped.style.left, dropped.style.width]).toEqual(['812px', ''])
  })

  it('stays on the surface as it grows after it is placed, and lets go once it is down', () => {
    // The first drawer on a cold page is measured before its words' own faces
    // arrive, and grows when they do: it comes back in, never off the foot.
    const watched: { callback: () => void; disconnected: boolean }[] = []
    vi.stubGlobal('ResizeObserver', class {
      readonly entry: { callback: () => void; disconnected: boolean }
      constructor(callback: () => void) { watched.push(this.entry = { callback, disconnected: false }) }
      observe(): void {}
      disconnect(): void { this.entry.disconnected = true }
    })
    try {
      let tall = 524
      const element = sized(375, 812, 282, 0)
      Object.defineProperty(element, 'offsetHeight', { configurable: true, get: () => tall })
      host.appendChild(element)
      placePickerPanel(element, host, { at: { x: 330, y: 500, width: 56 } })
      expect(element.style.top).toBe('238px')
      expect(watched).toHaveLength(1)
      tall = 633
      watched[0]!.callback()
      expect(element.style.top).toBe('171px')
      // Smaller again, it stays where it is: it only ever comes back in.
      tall = 400
      watched[0]!.callback()
      expect(element.style.top).toBe('171px')
      // Put in place again, the old watch is let go; taken off, so is the new.
      placePickerPanel(element, host, { at: { x: 330, y: 500, width: 56 } })
      expect(watched.map(one => one.disconnected)).toEqual([true, false])
      element.remove()
      watched[1]!.callback()
      expect(watched[1]!.disconnected).toBe(true)
    } finally { vi.unstubAllGlobals() }
  })

  it('stops keeping a drawer on its surface when it closes', () => {
    const watched: { disconnected: boolean }[] = []
    vi.stubGlobal('ResizeObserver', class {
      readonly entry = { disconnected: false }
      constructor() { watched.push(this.entry) }
      observe(): void {}
      disconnect(): void { this.entry.disconnected = true }
    })
    try {
      const panel = open({ items: STRENGTH })
      placePickerPanel(panel.element, host, { at: { x: 100, y: 100 } })
      expect(watched.map(one => one.disconnected)).toEqual([false])
      panel.close()
      expect(watched.map(one => one.disconnected)).toEqual([true])
    } finally { vi.unstubAllGlobals() }
  })
})

// ── things handled ────────────────────────────────────────────────────

describe('a chosen card flies to the sheet', () => {
  let flights: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; done: () => void }[] = []
  beforeEach(() => {
    flights = []
    ;(HTMLElement.prototype as { animate?: unknown }).animate = function (keyframes: Keyframe[], options: KeyframeAnimationOptions) {
      const heard: Record<string, () => void> = {}
      const flight = { keyframes, options, done: () => heard['finish']?.() }
      flights.push(flight)
      return { addEventListener: (name: string, then: () => void) => { heard[name] = then } }
    }
  })
  afterEach(() => { delete (HTMLElement.prototype as { animate?: unknown }).animate })

  const placed = (): void => {
    Object.defineProperty(host, 'clientWidth', { configurable: true, value: 1440 })
    Object.defineProperty(host, 'clientHeight', { configurable: true, value: 900 })
    placePickerPanel(el(), host, { beside: { x: 600, y: 420, width: 400 }, at: { x: 300, y: 400 } })
  }

  it('as a copy that nobody can reach, gone once it lands, while the card itself is set down', () => {
    open()
    placed()
    answer('Medium').click()
    const copy = host.querySelector<HTMLElement>('.hc-journal-picker-flight')!
    expect(copy).not.toBeNull()
    expect(el().contains(copy)).toBe(false)
    expect([copy.getAttribute('aria-hidden'), copy.getAttribute('role'), copy.tabIndex]).toEqual(['true', null, -1])
    expect(copy.classList.contains('chosen')).toBe(true)
    expect(flights).toHaveLength(1)
    expect(flights[0]!.options.duration).toBe(MOTION.depth + MOTION.settle)
    // It is set down whole on the middle of the page, then sinks into it.
    const down = flights[0]!.keyframes.at(-2)!
    expect(String(down['transform'])).toMatch(/^translate\(600px,420px\) rotate\(-4deg\) scale\(0\.62\)$/)
    expect([down['opacity'], down.offset]).toEqual([1, 0.82])
    expect(String(flights[0]!.keyframes.at(-1)!['transform'])).toMatch(/^translate\(600px,420px\) rotate\(-4deg\) scale\(0\.55\)$/)
    expect(flights[0]!.keyframes.at(-1)!['opacity']).toBe(0)
    // Each leg eases on its own; the whole runs straight through.
    expect(flights[0]!.options.easing).toBe('linear')
    expect(flights[0]!.keyframes[0]!.easing).toMatch(/^cubic-bezier/)
    // On its way it is carried up in an arc, above the straight line there.
    const middle = flights[0]!.keyframes[1]!
    const [, across, up] = /^translate\((-?\d+)px,(-?\d+)px\)/.exec(String(middle['transform']))!.map(Number)
    expect(across).toBe(Math.round(600 * Number(middle.offset)))
    expect(up).toBeLessThan(420 * Number(middle.offset) - 16)
    expect(answer('Medium').classList.contains('chosen')).toBe(true)
    flights[0]!.done()
    expect(host.querySelector('.hc-journal-picker-flight')).toBeNull()
  })

  it('for words as typed too', () => {
    open()
    placed()
    type('Strong as an ox')
    key(field(), 'Enter')
    expect(flights).toHaveLength(1)
    expect(chosen).toEqual([{ label: 'Strong as an ox', typed: true }])
  })

  it('not with reduced motion, nor with nowhere to fly', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
    open()
    placed()
    answer('Medium').click()
    expect(flights).toHaveLength(0)
    panel!.close()
    vi.unstubAllGlobals()
    open()
    answer('Medium').click()
    expect(flights).toHaveLength(0)
    expect(chosen).toHaveLength(2)
  })
})

// ── the look ──────────────────────────────────────────────────────────

describe('the look', () => {
  const SOURCES = ['picker-panel.ts', 'picker-match.ts', '../../scene/seams/choices.ts', '../parts/card/card.ts']
  const COLOUR = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:white|black)\b(?=\s*[;,)}])/i
  /** Everything the drawer gives its surface: the card's sheet, then its own. */
  const SHEETS = `${CARD_CSS}${PICKER_CSS}`

  it('writes no colour: no literal in its source, and every colour in its sheet a role or a material of the look', () => {
    for (const file of SOURCES) {
      const code = read(file).split('\n').filter(line => !/^\s*(\/\/|\/?\*)/.test(line)).join('\n')
      expect(COLOUR.test(code), `${file} holds a colour literal`).toBe(false)
    }
    // The drawer is the look's wood and brass, and its paper the daylight
    // look's paper roles (`ON_PAPER`); everything else a role.
    const materials = new Set<string>([
      ...Object.values(MATERIAL_TINT.wood), ...Object.values(MATERIAL_TINT.brass), ...PAPER_ROLES.map(token => LOOK[token]),
    ])
    const values = SHEETS.match(/(?:background|color|border(?:-top)?|outline):[^;}]*/g) ?? []
    for (const value of values) {
      if (/:(?:none|0|inherit|transparent)$/.test(value)) continue
      if (materials.has(value.slice(value.indexOf(':') + 1))) continue
      expect(value, value).toMatch(/var\(--journal-[a-z-]+,#[0-9a-f]{6}\)/)
    }
    const loose = SHEETS.replace(/var\(--journal-[a-z-]+,#[0-9a-f]{6}\)/g, '').match(/#[0-9a-f]{3,8}\b/gi) ?? []
    expect(loose.filter(hex => !materials.has(hex.toLowerCase()))).toEqual([])
    expect(loose.length).toBeGreaterThan(0)
    expect(SHEETS).not.toMatch(/rgba?\(|hsla?\(/)
    // The browser's own clear button in a search field wears its colour, not the look's.
    expect(PICKER_CSS).toMatch(/search-cancel-button[^{]*\{-webkit-appearance:none;appearance:none\}/)
  })

  const rule = (selector: string, css = PICKER_CSS): string => css.match(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`))?.[1] ?? ''
  const cardRule = (selector: string): string => rule(selector, CARD_CSS)

  it('deals the journal\'s one card: each answer is it, with its parts named for the drawer, and the card\'s sheet goes up first', () => {
    open({ suggestions: [{ label: 'Cava', note: 'others who smoked this' }] })
    for (const card of answers()) expect(card.classList.contains(CARD_CLASS), card.textContent ?? '').toBe(true)
    expect(el().querySelector(`.${CARD_CLASS}-note`)?.classList.contains('hc-journal-picker-note')).toBe(true)
    const sheets = [...host.querySelectorAll('style')].map(style => (style as HTMLElement).dataset['journalSheet'])
    expect(sheets).toEqual(['card', 'picker'])
    // The drawer keeps none of the card's own look: no paper, edge, frame or tick of its own.
    expect(read('picker-panel.ts')).not.toMatch(/function pickerLie|const (?:FRAME_CHOSEN|TIPPED|BRASS_ROUND|LEAN|TIP_SHADE) =|linear-gradient\(160deg|repeating-linear-gradient/)
  })

  it('makes everything pressed at least 2.75rem each way', () => {
    expect(TOUCH_MIN_REM).toBe(2.75)
    // A card in a hand lies partly under the next: what still shows of it is
    // at least 2.75rem wide.
    expect(cardRule(`.${CARD_CLASS}`)).toMatch(/min-height:2\.75rem;min-width:2\.75rem/)
    const card = rule('.hc-journal-picker-option')
    const least = Number(/min-width:([\d.]+)rem/.exec(card)?.[1])
    const under = Number(/margin-inline-end:-([\d.]+)rem/.exec(card)?.[1])
    expect(under).toBeGreaterThan(0)
    expect(least - under).toBeGreaterThanOrEqual(2.75)
    expect(rule('.hc-journal-picker-write')).toMatch(/min-height:2\.75rem;min-width:2\.75rem/)
    expect(rule('.hc-journal-picker-search')).toMatch(/min-height:2\.75rem/)
  })

  it('makes answers paper cards, not bordered chips: no border, nothing printed round them, the paper\'s edge and a shadow under it', () => {
    const card = cardRule(`.${CARD_CLASS}`)
    expect(card).toMatch(/;border:0;/)
    // The edge is the paper's: lit at the upper left, its thickness at the lower right.
    expect(card).toMatch(/box-shadow:inset 0\.0625rem 0\.0625rem 0 var\(--journal-plate,#[0-9a-f]{6}\),inset -0\.0625rem -0\.0625rem 0 color-mix\(in srgb,var\(--journal-shadow,#[0-9a-f]{6}\) 18%,transparent\),[^;]*color-mix\(in srgb,var\(--journal-shadow,#[0-9a-f]{6}\) \d+%,transparent\)/)
    // No frame printed inside the edge (an inset ring), and no gilt, but on a chosen card and at focus.
    expect(card).not.toMatch(/inset 0 0 0 /)
    expect(card).not.toContain('--journal-gilt')
    expect(rule('.hc-journal-picker-option')).not.toContain('--journal-gilt')
    for (const lifted of [/\.hc-journal-card:hover\{([^}]*)\}/, /\n\.hc-journal-picker-next\{([^}]*)\}/, /\n\.hc-journal-card:active\{([^}]*)\}/]) {
      expect(SHEETS.match(lifted)?.[1] ?? '', String(lifted)).not.toContain('--journal-gilt')
    }
    expect(card).toMatch(/background-color:var\(--journal-plate,#[0-9a-f]{6}\);background-image:linear-gradient\(160deg,/)
    // The drawer is no bordered box either: wood, with a felt well inside.
    expect(rule('.hc-journal-picker')).toMatch(/;border:0;[^;]*;background-color:#[0-9a-f]{6};background-image:/)
    expect(rule('.hc-journal-picker')).toContain(`background-color:${MATERIAL_TINT.wood.honey}`)
    expect(rule('.hc-journal-picker-list')).toMatch(/background-color:var\(--journal-sunk,#[0-9a-f]{6}\);[^;]*;box-shadow:inset /)
    expect(SHEETS).not.toMatch(/-option\{[^}]*border:[^0]/)
    expect(SHEETS).not.toMatch(/journal-card\{[^}]*border:[^0]/)
  })

  it('deals a family as a hand: each card turned its own way, never straight, lying over part of the one before it', () => {
    const turns: number[] = []
    for (const key of ['medium', 'apple-cider', 'a', '', ...DRINKS.map(itemKey), ...STRENGTH.map(itemKey)]) {
      const lying = lie(key, LIE.hand)
      expect(lying).toEqual(lie(key, LIE.hand))
      expect(Math.abs(lying.turn)).toBeGreaterThanOrEqual(2)
      expect(Math.abs(lying.turn)).toBeLessThanOrEqual(4.5)
      expect(Math.abs(lying.nudge)).toBeLessThanOrEqual(0.4)
      turns.push(lying.turn)
    }
    // Both ways, and not all alike.
    expect(turns.some(turn => turn > 0) && turns.some(turn => turn < 0)).toBe(true)
    expect(new Set(STRENGTH.map(item => lie(itemKey(item)).turn)).size).toBeGreaterThan(2)
    open()
    expect(answer('Mild to medium').style.getPropertyValue('--hc-lie')).toBe(`${lie('mild-medium').turn}deg`)
    expect(answer('Mild to medium').style.getPropertyValue('--hc-nudge')).toBe(`${lie('mild-medium').nudge}rem`)
    const card = cardRule(`.${CARD_CLASS}`)
    expect(card).toMatch(/--hc-turn:calc\(var\(--hc-lie,0deg\) \* var\(--hc-lie-scale,1\)\);/)
    expect(card).toMatch(/transform:perspective\(var\(--hc-near,12rem\)\) translateY\(calc\(var\(--hc-nudge\) \+ var\(--hc-rise\)\)\) rotate\(var\(--hc-turn\)\) rotateX\(var\(--hc-lean-x\)\) rotateY\(var\(--hc-lean-y\)\)/)
    // Each lies over a sixth or so of the one before; its words keep clear of
    // a neighbour lying over it or picked up beside it (that much more paper
    // on both sides), and the row has room for the last card's overhang.
    const option = rule('.hc-journal-picker-option')
    expect(option).toMatch(/margin-inline-end:-0\.875rem;/)
    expect(option).toMatch(/padding-inline:1\.625rem;/)
    expect(rule('.hc-journal-picker-row')).toMatch(/gap:0\.75rem 0;[^}]*padding-inline:0\.25rem 1\.125rem/)
    // The suggestions are laid apart, not in a hand, and turned half as far.
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker-nearest \.hc-journal-picker-option\{--hc-lie-scale:0\.5;margin-inline-end:0;/)
    // A family's name is pencilled on the felt: the hand, no tab, no gilt.
    const name = rule('.hc-journal-picker-heading')
    expect(name).toMatch(/font:italic 400 0\.9375rem\//)
    expect(name).not.toMatch(/gilt|box-shadow|(?:^|;)border(?:-[a-z]+)?:|background-color/)
    expect(name).toMatch(/transform:rotate\(-1\.5deg\)/)
  })

  it('lays the answers as rows of a list: full width, one under the other, upright, a touch tall, and none tips toward the pointer', () => {
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker-row,\.hc-journal-picker-nearest \.hc-journal-picker-row\{flex-direction:column;flex-wrap:nowrap;align-items:stretch;/)
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker-row \.hc-journal-picker-option,[^{]*\{display:flex;[^}]*width:100%;[^}]*min-height:3rem;margin:0;[^}]*text-align:start;transform:none!important;rotate:none!important;scale:none!important;/)
    // Stated after the card's own manners, so it is what holds.
    expect(PICKER_CSS.indexOf('flex-direction:column;flex-wrap:nowrap')).toBeGreaterThan(PICKER_CSS.indexOf('.hc-journal-picker-next{'))
    open()
    const card = answer('Medium')
    card.getBoundingClientRect = () => ({ left: 100, top: 100, width: 200, height: 50, right: 300, bottom: 150, x: 100, y: 100, toJSON: () => ({}) })
    const event = new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 100 })
    Object.defineProperty(event, 'pointerType', { value: 'mouse' })
    card.dispatchEvent(event)
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('')
    expect(card.style.getPropertyValue('--hc-lean-x')).toBe('')
  })

  it('is drawn out of the press, its well slides open, its cards are dealt, and writing waits behind a blank card', () => {
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker\{[^}]*transform-origin:var\(--hc-picker-origin,0 50%\);animation:hc-journal-picker-in 360ms/)
    expect(PICKER_CSS).toMatch(/@keyframes hc-journal-picker-in\{from\{opacity:0;transform:perspective\(60rem\) rotateX\(28deg\) scale\(0\.22\)\}/)
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker-list\{[^}]*animation:hc-journal-picker-slide 220ms [^;]*backwards;animation-delay:78ms\}/)
    expect(PICKER_CSS).toMatch(/@keyframes hc-journal-picker-slide\{from\{clip-path:inset\(0 0 100% 0\)\}/)
    expect(PICKER_CSS).toMatch(/animation:hc-journal-picker-deal 220ms [^;]*backwards;animation-delay:calc\(130ms \+ var\(--hc-deal,0\) \* 28ms\)/)
    // The blank card: ruled, with a pen nib on it, in the hand.
    expect(rule('.hc-journal-picker-write')).toMatch(/background-image:repeating-linear-gradient\(180deg,/)
    expect(rule('.hc-journal-picker-write')).toMatch(/font:italic 400 0\.9375rem\//)
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-write::before\{content:"\\2712"/)
    // The front lip and its brass pull are wood and metal, never words.
    open()
    const pull = el().querySelector('.hc-journal-picker-pull')!
    expect(pull.getAttribute('aria-hidden')).toBe('true')
    expect(pull.textContent).toBe('')
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-pull::after\{[^}]*background-image:linear-gradient\(180deg,#[0-9a-f]{6} 0%/)
  })

  it('writes where a suggestion came from on it like a note, in the hand', () => {
    expect(cardRule(`.${CARD_CLASS}-note`)).toMatch(/font:italic 400 0\.9375rem\//)
    // Pencilled small, so in the loud ink: the plain ink read under 4.5 on the still.
    expect(cardRule(`.${CARD_CLASS}-note`)).toMatch(/color:var\(--journal-ink-loud,#[0-9a-f]{6}\)/)
  })

  it('always shows focus: a cased gilt ring on the answers, the controls and the panel', () => {
    for (const selector of [`.${CARD_CLASS}:focus-visible`, `.${CARD_CLASS}.chosen:focus-visible`, '.hc-journal-picker-search:focus', '.hc-journal-picker:focus-visible', '.hc-journal-picker-write:focus-visible']) {
      const rule = SHEETS.split('\n').find(line => line.startsWith(`${selector}{`)) ?? ''
      expect(rule, selector).toMatch(/outline:0\.125rem solid var\(--journal-gilt,#[0-9a-f]{6}\)/)
      expect(rule, selector).toMatch(/box-shadow:0 0 0 0\.4375rem var\(--journal-plate,#[0-9a-f]{6}\)/)
    }
    // Focus is never taken away without the ring put in its place.
    expect(SHEETS).not.toMatch(/:focus-visible\{[^}]*outline:(?:0|none)[;}]/)
  })

  it('shows a chosen answer by more than colour: a wax tick, pressed into the felt, its frame heavier', () => {
    expect(CARD_CSS).toMatch(/\.hc-journal-card\.chosen::before\{content:"\\2713";[^}]*background-image:radial-gradient\([^}]*var\(--journal-name-red,#[0-9a-f]{6}\)[^}]*color:var\(--journal-plate,#[0-9a-f]{6}\)/)
    // The wax is lit toward the key, so its crown is its brightest part in the evening too.
    expect(CARD_CSS).toMatch(/\.chosen::before\{[^}]*radial-gradient\(circle at 35% 30%,color-mix\(in srgb,var\(--journal-name-red,#[0-9a-f]{6}\) 80%,var\(--journal-light-key,#[0-9a-f]{6}\)\)/)
    const chosenRule = cardRule(`.${CARD_CLASS}.chosen`)
    // Still paper, a shade deeper: the card's stock under a veil of its well, never a hole.
    expect(chosenRule).toMatch(/background-color:var\(--journal-sunk,#[0-9a-f]{6}\);background-image:linear-gradient\(color-mix\(in srgb,var\(--journal-sunk,#[0-9a-f]{6}\) 60%,transparent\),[^;]*linear-gradient\(160deg,/)
    // It lies over the card dealt after it, so its frame and tick are whole; a card picked up or focused lies over it.
    expect(chosenRule).toMatch(/;z-index:2;/)
    expect(CARD_CSS).toContain('@media (hover:hover){.hc-journal-card.chosen:hover{z-index:3}}')
    expect(cardRule(`.${CARD_CLASS}:focus-visible`)).toMatch(/^z-index:3;/)
    expect(chosenRule).toMatch(/box-shadow:inset 0 0 0 0\.25rem var\(--journal-plate,#[0-9a-f]{6}\),inset 0 0 0 0\.375rem var\(--journal-gilt,#[0-9a-f]{6}\)/)
    open({ chosen: ['medium'] })
    expect(answer('Medium').classList.contains(CARD_CHOSEN)).toBe(true)
  })

  it('is paper in every room: the card, its back and the drawer\'s label, blank card and note wear the daylight paper\'s roles, the room keeps its shadow', () => {
    for (const token of ['plate', 'sunk', 'inkLoud', 'inkPlain', 'inkQuiet', 'hairline', 'gilt'] as const) {
      expect(ON_PAPER, token).toContain(`--journal-${token.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`)}:${LOOK[token]}`)
    }
    expect(ON_PAPER).not.toMatch(/--journal-(?:shadow|light-|ground)/)
    expect(CARD_CSS.startsWith(`\n.${CARD_CLASS},.${CARD_CLASS}-turn{${ON_PAPER}}\n`)).toBe(true)
    expect(PICKER_CSS).toContain(`\n.hc-journal-picker-title,.hc-journal-picker-write,.hc-journal-picker-search,.hc-journal-picker-empty{${ON_PAPER}}\n`)
    // The well and the headings pencilled on the felt stay the room's.
    expect(PICKER_CSS).not.toMatch(/\.hc-journal-picker-(?:list|heading)[^{]*\{--journal-/)
  })

  it('answers a state within 130 ms, and with reduced motion nothing travels: it only fades', () => {
    expect(cardRule(`.${CARD_CLASS}`)).toMatch(/transition:transform 130ms cubic-bezier\([^)]*\),scale 130ms cubic-bezier\([^)]*\),box-shadow 130ms ease,background-color 130ms ease/)
    const still = PICKER_CSS.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\n/)?.[1] ?? ''
    const cardStill = CARD_CSS.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\n/)?.[1] ?? ''
    expect(still).toMatch(/^\.hc-journal-picker\{animation:hc-journal-picker-fade 130ms/)
    expect(still).toMatch(/\.hc-journal-picker-list\{animation:none\}/)
    // Nothing rises, grows or tips, under the pointer or for Enter; the cards
    // lie as they were dealt (a lie is not a motion), and every change fades.
    expect(cardStill).toMatch(/^\.hc-journal-card,\.hc-journal-card:hover,\.hc-journal-card:active\{--hc-turn:calc\(var\(--hc-lie,0deg\) \* var\(--hc-lie-scale,1\)\);--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none\}/)
    expect(cardStill).toMatch(/\.hc-journal-card\{transition:box-shadow 130ms linear,background-color 130ms linear\}/)
    expect(still).toMatch(/\.hc-journal-picker-next\{--hc-turn:calc\(var\(--hc-lie,0deg\) \* var\(--hc-lie-scale,1\)\);--hc-rise:0rem;--hc-lean-x:0deg;--hc-lean-y:0deg;scale:none\}/)
    expect(still).toMatch(/\.hc-journal-picker-option\{animation:hc-journal-picker-fade 130ms linear backwards;animation-delay:0ms\}/)
    expect(still).toMatch(/\.hc-journal-picker-title,[^{]*\.hc-journal-picker-write,[^{]*\{transform:none\}/)
    expect(still).toMatch(/\.hc-journal-picker-flight\{display:none\}/)
    // With reduced motion a pointer never tilts a card.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
    open()
    const card = answer('Medium')
    card.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 40, right: 100, bottom: 40, x: 0, y: 0, toJSON: () => ({}) })
    const event = new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 0 })
    Object.defineProperty(event, 'pointerType', { value: 'mouse' })
    card.dispatchEvent(event)
    expect(card.style.getPropertyValue('--hc-lean-y')).toBe('')
  })

  it('sizes its words in rem, none under 0.8125rem, and never cuts one off', () => {
    const sizes = [...SHEETS.matchAll(/ (\d*\.?\d+)rem\//g)].map(m => Number(m[1]))
    expect(sizes.length).toBeGreaterThan(0)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.8125)
    expect(SHEETS).not.toMatch(/text-overflow|line-clamp|font-size:[\d.]+(?:px|em)/)
    // Long words wrap rather than run out of their answer.
    expect(CARD_CSS).toMatch(/\.hc-journal-card\{[^}]*overflow-wrap:anywhere/)
  })

  it('deals an answer that carries a picture with a window onto it, and hands each card to its caller as it is dealt', () => {
    const dressed: string[] = []
    open({
      items: [{ label: 'Daylight desk', id: 'daylight-desk', picture: 'data:image/png;base64,DAY' }, { label: 'Evening lounge', id: 'evening-lounge', picture: null }, { label: 'Bare', id: 'bare' }],
      dress: (item, card) => { dressed.push(`${item.id}:${card.firstChild?.textContent}`); card.dataset['room'] = item.id },
    })
    expect(dressed).toEqual(['daylight-desk:Daylight desk', 'evening-lounge:Evening lounge', 'bare:Bare'])
    const day = answer('Daylight desk'), evening = answer('Evening lounge'), bare = answer('Bare')
    expect(day.dataset['room']).toBe('daylight-desk')
    expect(day.querySelector(`.${CARD_CLASS}-window`)?.getAttribute('aria-hidden')).toBe('true')
    expect(day.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('url("data:image/png;base64,DAY")')
    expect(evening.querySelector(`.${CARD_CLASS}-window`)).not.toBeNull()
    expect(evening.style.getPropertyValue(CARD_PICTURE_PROPERTY)).toBe('')
    expect(bare.querySelector(`.${CARD_CLASS}-window`)).toBeNull()
    // The window says nothing: the card is named by its words alone.
    expect(day.textContent).toBe('Daylight desk')
  })
})

// ── the words ─────────────────────────────────────────────────────────

describe('the words', () => {
  const fragment = JSON.parse(read('words/words.json')) as Record<string, Record<string, string>>

  it('are one sound fragment, in every locale the shell ships', () => {
    const locales = shippedLocales(wordPaths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(fragment, locales)).toEqual([])
  })

  it('are said in each locale\'s own words, never the English copied', () => {
    for (const [locale, words] of Object.entries(fragment)) {
      if (locale === 'en') continue
      const same = Object.keys(words).filter(k => words[k] === fragment['en']![k] && !/^\d|\{count\}/.test(words[k]!))
      expect(same, locale).toEqual([])
    }
  })

  it('names every key the panel says, and says every key it names', () => {
    const said = new Set([...read('picker-panel.ts').matchAll(/'(journal\.picker\.[a-z.-]+)'/g)].map(m => m[1]))
    expect([...said].sort()).toEqual(Object.keys(fragment['en']!).sort())
  })

  it('come from the hive\'s language when it has them', () => {
    const t = (k: string, params?: Record<string, unknown>): string =>
      k === 'journal.picker.suggested' ? 'Vorschläge' : k === 'journal.picker.typed' ? `„${String(params?.['text'])}“ verwenden` : k
    ;(window as { ioc?: unknown }).ioc = { get: (k: string) => (k === I18N_IOC_KEY ? { t } : undefined) }
    open({ items: DRINKS, suggestions: [{ label: 'Cava' }] })
    expect(el().querySelector('.hc-journal-picker-heading')?.textContent).toBe('Vorschläge')
    type('rum')
    expect(el().querySelector('.hc-journal-picker-use')?.textContent).toBe('„rum“ verwenden')
  })
})

// ── the seam ──────────────────────────────────────────────────────────

describe('the choices seam', () => {
  const seam = async () => (await import('../../scene/seams/choices.js')).sceneChoices
  const aspect = (choices: PickerItem[]) => ({ part: 'Burn', choices: () => choices })

  it('offers the tiles under the aspect\'s tile first, then its own, each answer once by the fold', async () => {
    tilesUnder.set('cigar-journal/burn', ['tunnelled', 'razor-even', 'Razor_Even', 'self_correcting', 'titled-one', 'mild'])
    const got = await (await seam()).answers('burn', aspect([
      { label: 'Razor even' }, { label: 'Even' }, { label: 'Mild', id: 'mild' }, { label: 'Even', group: 'Again' },
    ]), () => ['cigar-journal', 'burn'])
    expect(got.map(c => c.label)).toEqual(['tunnelled', 'self correcting', 'A Titled One', 'Razor even', 'Even', 'Mild', 'Even'])
    expect(got.find(c => c.label === 'Mild')).toEqual({ label: 'Mild', id: 'mild' })
  })

  it('lets a tile named for a shipped answer\'s words give way to it, though its id is not their fold', async () => {
    tilesUnder.set('j/strength', ['mild-to-medium', 'Mild_to_Medium', 'medium-full', 'strong'])
    const got = await (await seam()).answers('strength', aspect(STRENGTH), () => ['j', 'strength'])
    expect(got.map(c => c.label)).toEqual(['strong', ...STRENGTH.map(item => item.label)])
    expect(got.filter(c => c.label === 'Mild to medium')).toEqual([{ label: 'Mild to medium', id: 'mild-medium' }])
  })

  it('offers its own answers when its tile cannot be read, and the tiles when it has none to give', async () => {
    tilesUnder.set('j/x', ['only-tile'])
    const sad = { part: 'X', choices: () => { throw new Error('gone') } }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect((await (await seam()).answers('x', sad, () => ['j', 'x'])).map(c => c.label)).toEqual(['only tile'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('puts the panel up beside the page, in the scene\'s names, saying the artifact\'s words', async () => {
    const t = (k: string): string => (k === 'journal.seal.strength.hint' ? 'Wie stark sie war.' : k)
    ;(window as { ioc?: unknown }).ioc = { get: (k: string) => (k === I18N_IOC_KEY ? { t } : undefined) }
    const decided: unknown[] = []
    const up = (await seam()).offer({
      host,
      artifact: { label: 'Strength', labelKey: 'journal.seal.strength', hint: 'How strong it was.', hintKey: 'journal.seal.strength.hint' },
      choices: STRENGTH,
      beside: undefined,
      at: null,
      chose: choice => { decided.push(choice) },
      away: () => { aways++ },
    })
    const shown = host.querySelector<HTMLElement>('.hc-journal-scene-choices')!
    expect(shown.getAttribute('aria-label')).toBe('Strength')
    expect(shown.querySelector('.hc-journal-scene-choices-title')?.textContent).toBe('Wie stark sie war.')
    expect(shown.style.left).not.toBe('')
    shown.querySelector<HTMLButtonElement>('button.hc-journal-picker-option')!.click()
    shown.querySelector<HTMLButtonElement>('.hc-journal-picker-write')!.click()
    const search = shown.querySelector<HTMLInputElement>('.hc-journal-picker-search')!
    search.value = 'Strong as an ox'
    search.dispatchEvent(new Event('input'))
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    expect(decided).toEqual([{ label: 'Mild', id: 'mild' }, { label: 'Strong as an ox' }])
    // Its answers are a multiple choice: this aspect does not name the entry.
    expect(shown.querySelector('[role="listbox"]')?.getAttribute('aria-multiselectable')).toBe('true')
    up.close()
    expect(host.querySelector('.hc-journal-scene-choices')).toBeNull()
  })

  it('makes an aspect that names the entry one decision, unless the caller says otherwise', async () => {
    const naming = { label: 'Humidor', aspect: { names: true } }
    const offer = async (one?: boolean): Promise<HTMLElement> => {
      const up = (await seam()).offer({
        host, artifact: naming, choices: STRENGTH, beside: undefined, at: null,
        ...(one !== undefined ? { one } : {}),
        chose: () => undefined, away: () => undefined,
      })
      const list = host.querySelector<HTMLElement>('.hc-journal-scene-choices [role="listbox"]')!
      const multiple = list.getAttribute('aria-multiselectable')
      up.close()
      list.dataset['multiple'] = String(multiple)
      return list
    }
    expect((await offer()).dataset['multiple']).toBe('null')
    expect((await offer(false)).dataset['multiple']).toBe('true')
  })

  describe('what a page says for a part, and taking an answer off it', () => {
    it('reads the answers on a part\'s line as written, whatever the case of the part or its colon', async () => {
      const s = await seam()
      expect(s.said('Padron 1964\nFlavour: Cocoa, Cedar ,  Black pepper\nBurn: Even', 'flavour')).toEqual(['Cocoa', 'Cedar', 'Black pepper'])
      expect(s.said('Burn： Even, Canoed', 'Burn')).toEqual(['Even', 'Canoed'])
      expect(s.said('Pairing: ', 'Pairing')).toEqual([])
      expect(s.said('Padron 1964', 'Flavour')).toEqual([])
      expect(s.said(undefined, 'Flavour')).toEqual([])
    })

    it('takes one answer off, by its words or its id, and drops a line left with nothing', async () => {
      const s = await seam()
      const page = 'Padron 1964\nFlavour: Cocoa, Cedar, Pimienta negra\nBurn: Even'
      expect(s.unsaid(page, 'Flavour', { label: 'cedar' })).toBe('Padron 1964\nFlavour: Cocoa, Pimienta negra\nBurn: Even')
      expect(s.unsaid(page, 'flavour', { label: 'Black pepper', id: 'pimienta-negra' })).toBe('Padron 1964\nFlavour: Cocoa, Cedar\nBurn: Even')
      expect(s.unsaid('Burn： Even, Canoed', 'Burn', { label: 'Even' })).toBe('Burn： Canoed')
      expect(s.unsaid('Padron 1964\nFlavour: Cocoa\nBurn: Even', 'Flavour', { label: 'Cocoa' })).toBe('Padron 1964\nBurn: Even')
      // Nothing to take: the words come back as they were.
      expect(s.unsaid(page, 'Flavour', { label: 'Honey' })).toBe(page)
      expect(s.unsaid(page, 'Pairing', { label: 'Cocoa' })).toBe(page)
    })
  })

  describe('an answer that comes in stops', () => {
    it('says its stop right after it, one at a time, whatever else the line says', async () => {
      const s = await seam()
      const at = (page: string, stop: string): string => s.tuned(page, 'Burn', 'burn', { label: 'Canoed', id: 'canoed' }, { label: stop, id: stop })
      const once = at('Padron\nBurn: Even, Canoed\nDraw: Easy', 'a-long-run')
      expect(once).toBe('Padron\nBurn: Even, Canoed, a-long-run\nDraw: Easy')
      expect(at(once, 'ran-right-down-one-side')).toBe('Padron\nBurn: Even, Canoed, ran-right-down-one-side\nDraw: Easy')
      expect(at(once, 'canoed'), 'the plain stop is the answer alone').toBe('Padron\nBurn: Even, Canoed\nDraw: Easy')
    })

    it('goes with its answer, and only with its own', async () => {
      const s = await seam()
      const page = 'Padron\nBurn: Even, a-little-ragged, Canoed, a-long-run'
      expect(s.unsaid(page, 'Burn', { label: 'Canoed', id: 'canoed' }, 'burn')).toBe('Padron\nBurn: Even, a-little-ragged')
      expect(s.unsaid(page, 'Burn', { label: 'Even', id: 'even' }, 'burn')).toBe('Padron\nBurn: Canoed, a-long-run')
    })

    it('is known for what it is of, and says where it stands', async () => {
      const s = await seam()
      expect(s.stopOf('burn', { label: 'a-long-run' })?.answer.id).toBe('canoed')
      expect(s.stopOf('burn', { label: 'Canoed', id: 'canoed' })).toBeNull()
      expect(s.stops('burn', { label: 'Canoed', id: 'canoed' }, ['canoed', 'a-long-run'])).toMatchObject({ at: 2 })
      expect(s.stops('draw', { label: 'Easy', id: 'easy' }, [])).toBeNull()
    })
  })

  describe('a flavour aspect', () => {
    /** The wheel as the hive has it: listening for `wheel:open` and
     *  `wheel:close` (wheel/flavor-wheel.drone.ts). */
    let opened: unknown[] = []
    let closed = 0
    let offs: (() => void)[] = []
    const wheelUp = (): void => {
      offs.push(
        EffectBus.on('wheel:open', payload => { opened.push(payload) }),
        EffectBus.on('wheel:close', () => { closed++ }),
      )
    }
    beforeEach(() => { opened = []; closed = 0; offs = [] })
    afterEach(() => { for (const off of offs) off() })

    const flavour = { name: 'flavour', label: 'Flavour', hint: 'What it tasted of.' }

    it('is handed to the wheel, which opens on what the page says, and never to the drawer', async () => {
      wheelUp()
      // A selection left on the bus by an earlier opening is not this one's.
      EffectBus.emit('wheel:selection-changed', { selected: ['oak'] })
      const decided: unknown[] = []
      const up = (await seam()).offer({
        host, artifact: flavour, choices: WHEEL, chosen: ['cedar'], beside: undefined, at: null,
        chose: choice => { decided.push(choice) }, away: () => { aways++ },
      })
      expect(host.querySelector('.hc-journal-picker')).toBeNull()
      expect(opened).toEqual([{ profile: { selected: ['cedar'] } }])
      expect(decided).toEqual([])
      // Each flavour the wheel selects is written once, by its id, in its family.
      EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'black-pepper'] })
      EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'black-pepper'] })
      expect(decided).toEqual([{ label: 'Black pepper', group: 'Spice', id: 'black-pepper' }])
      up.close()
      up.close()
      expect(closed).toBe(1)
      EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'black-pepper', 'honey'] })
      expect(decided).toHaveLength(1)
    })

    it('keeps the page saying what the wheel says: a flavour let go of is taken back, and written again when chosen again', async () => {
      wheelUp()
      const decided: unknown[] = []
      const taken: unknown[] = []
      const up = (await seam()).offer({
        host, artifact: flavour, choices: WHEEL, chosen: ['Cedar', 'Rum raisin'], beside: undefined, at: null,
        chose: choice => { decided.push(choice) }, unchose: choice => { taken.push(choice) }, away: () => undefined,
      })
      // What the page says is compared by the wheel's own identity: "Cedar" on
      // the page is the wheel's `cedar`, and the page's own words are kept to
      // take it back by.
      EffectBus.emit('wheel:selection-changed', { selected: ['cedar', 'Rum raisin', 'black-pepper'] })
      expect(decided).toEqual([{ label: 'Black pepper', group: 'Spice', id: 'black-pepper' }])
      expect(taken).toEqual([])
      EffectBus.emit('wheel:selection-changed', { selected: ['black-pepper'] })
      expect(taken).toEqual([{ label: 'Cedar', group: 'Wood', id: 'cedar' }, { label: 'Rum raisin' }])
      EffectBus.emit('wheel:selection-changed', { selected: ['black-pepper', 'cedar'] })
      expect(decided).toEqual([
        { label: 'Black pepper', group: 'Spice', id: 'black-pepper' },
        { label: 'Cedar', group: 'Wood', id: 'cedar' },
      ])
      // A caller that cannot take an answer back is never asked to.
      up.close()
      const quiet = (await seam()).offer({
        host, artifact: flavour, choices: WHEEL, chosen: ['Cedar'], beside: undefined, at: null,
        chose: () => undefined, away: () => undefined,
      })
      expect(() => EffectBus.emit('wheel:selection-changed', { selected: [] })).not.toThrow()
      quiet.close()
    })

    it('lets go, and takes the wheel down, when its surface is taken away', async () => {
      wheelUp()
      const decided: unknown[] = []
      ;(await seam()).offer({
        host, artifact: flavour, choices: WHEEL, beside: undefined, at: null,
        chose: choice => { decided.push(choice) }, away: () => { aways++ },
      })
      host.remove()
      // Heard as the surface goes (the scene tearing down)...
      await new Promise(done => setTimeout(done, 0))
      expect(closed).toBe(1)
      // ...and a flavour chosen after that is written nowhere.
      EffectBus.emit('wheel:selection-changed', { selected: ['honey'] })
      expect(decided).toEqual([])
      expect(closed).toBe(1)
    })

    it('lets go of a flavour chosen after its surface is gone, though it had not heard it go', async () => {
      wheelUp()
      const watcher = globalThis.MutationObserver
      vi.stubGlobal('MutationObserver', undefined)
      try {
        const decided: unknown[] = []
        ;(await seam()).offer({
          host, artifact: flavour, choices: WHEEL, beside: undefined, at: null,
          chose: choice => { decided.push(choice) }, away: () => undefined,
        })
        host.remove()
        EffectBus.emit('wheel:selection-changed', { selected: ['honey'] })
        expect(decided).toEqual([])
        expect(closed).toBe(1)
      } finally { vi.stubGlobal('MutationObserver', watcher) }
    })

    it('lets go when the wheel is closed by its own hand, and tells the scene "that will do"', async () => {
      wheelUp()
      // The wheel's service as the hive has it: it says whether the wheel is up.
      class Wheel extends EventTarget {
        visible = false
        show(on: boolean): void { this.visible = on; this.dispatchEvent(new CustomEvent('change')) }
      }
      const wheel = new Wheel()
      ;(window as { ioc?: unknown }).ioc = { get: (k: string) => (k === '@revolucionstyle.com/FlavorWheelService' ? wheel : undefined) }
      offs.push(EffectBus.on('wheel:open', () => wheel.show(true)))
      const decided: unknown[] = []
      let away = 0
      const up = (await seam()).offer({
        host, artifact: flavour, choices: WHEEL, beside: undefined, at: null,
        chose: choice => { decided.push(choice) }, away: () => { away++ },
      })
      expect(wheel.visible).toBe(true)
      expect(away).toBe(0)
      // Its Done (or its backdrop): the wheel hides, saying nothing on the bus.
      wheel.show(false)
      expect(away).toBe(1)
      EffectBus.emit('wheel:selection-changed', { selected: ['honey'] })
      expect(decided).toEqual([])
      // The scene's own close after that closes nothing more.
      up.close()
      expect(closed).toBe(0)
      wheel.show(false)
      expect(away).toBe(1)
    })

    it('leaves a pairing to the drawer, though a wheel listens and its tiles are Espresso, Tea, Rum and Whiskey', async () => {
      wheelUp()
      tilesUnder.set('j/pairing', ['espresso', 'tea', 'rum', 'whiskey'])
      const s = await seam()
      const choices = await s.answers('pairing', { part: 'Pairing', choices: () => [] }, () => ['j', 'pairing'])
      expect(choices.map(c => c.label)).toEqual(['espresso', 'tea', 'rum', 'whiskey'])
      const up = s.offer({
        host, artifact: { name: 'pairing', label: 'Pairing' }, choices, beside: undefined, at: null,
        chose: () => undefined, away: () => undefined,
      })
      expect(opened).toEqual([])
      const drawer = host.querySelector<HTMLElement>('.hc-journal-scene-choices')!
      expect([...drawer.querySelectorAll('button.hc-journal-picker-option')].map(b => b.firstChild?.textContent))
        .toEqual(['espresso', 'tea', 'rum', 'whiskey'])
      up.close()
      // And with no wheel listening, all four still.
      for (const off of offs.splice(0)) off()
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const alone = s.offer({
        host, artifact: { name: 'pairing', label: 'Pairing' }, choices, beside: undefined, at: null,
        chose: () => undefined, away: () => undefined,
      })
      expect(host.querySelectorAll('.hc-journal-scene-choices button.hc-journal-picker-option')).toHaveLength(4)
      expect(warn).not.toHaveBeenCalled()
      alone.close()
      warn.mockRestore()
    })

    it('opens the drawer with not one flavour in it when no wheel is listening', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      expect(EffectBus.listens('wheel:open')).toBe(false)
      const up = (await seam()).offer({
        host, artifact: flavour, choices: WHEEL, beside: undefined, at: null,
        chose: () => undefined, away: () => undefined,
      })
      const drawer = host.querySelector<HTMLElement>('.hc-journal-scene-choices')!
      expect(drawer).not.toBeNull()
      expect(drawer.querySelectorAll('button.hc-journal-picker-option')).toHaveLength(0)
      expect(drawer.querySelector<HTMLElement>('.hc-journal-picker-empty')?.textContent).toBe('Nothing to choose from yet. Write your own above.')
      up.close()
      warn.mockRestore()
    })

    it('leaves an aspect that is not the wheel\'s to the drawer, though a wheel listens', async () => {
      wheelUp()
      const up = (await seam()).offer({
        host, artifact: { name: 'pairing', label: 'Pairing' }, choices: DRINKS, beside: undefined, at: null,
        chose: () => undefined, away: () => undefined,
      })
      expect(opened).toEqual([])
      expect(host.querySelectorAll('.hc-journal-scene-choices button.hc-journal-picker-option')).toHaveLength(DRINKS.length)
      up.close()
    })
  })
})

describe('a row of the caller\'s own', () => {
  it('is laid at the back of the drawer, ahead of the answers and outside their list, and is the caller\'s to hear', () => {
    const ahead = document.createElement('div')
    const press = document.createElement('button')
    press.type = 'button'
    let pressed = 0
    press.addEventListener('click', () => { pressed++ })
    ahead.append(press)
    open({ ahead })
    const head = el().querySelector('.hc-journal-picker-head')!, list = el().querySelector('.hc-journal-picker-list')!
    expect([head.contains(ahead), list.contains(ahead), ahead.classList.contains('hc-journal-picker-ahead')]).toEqual([true, false, true])
    // It comes before the answers in the order read.
    expect(ahead.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // A press on it from the keys chooses no answer.
    press.click()
    expect([pressed, chosen]).toEqual([1, []])
  })

  it('is not there unless a caller hands one', () => {
    open()
    expect(el().querySelector('.hc-journal-picker-ahead')).toBeNull()
  })
})

describe('the choices seam offers a picture of the thing itself where the aspect wears one', () => {
  const seam = async () => (await import('../../scene/seams/choices.js')).sceneChoices
  const MAKER = { name: 'maker', label: 'Maker' }

  it('lays the row that chooses the cigar\'s own band ahead of the answers, and wears and takes off through what it is handed', async () => {
    const wears: (string | null)[] = []
    let worn: string | null = 'c'.repeat(64)
    const getResource = vi.fn(async () => new Blob(['x'], { type: 'image/webp' }))
    ;(window as { ioc?: unknown }).ioc = { get: (k: string) => (k === '@hypercomb.social/Store' ? { getResource } : undefined) }
    const up = (await seam()).offer({
      host, artifact: MAKER, choices: [{ label: 'A maker' }], beside: undefined, at: null,
      chose: () => undefined, away: () => undefined,
      wears: { worn: () => worn, wear: sig => { worn = sig; wears.push(sig) } },
    })
    const drawer = host.querySelector<HTMLElement>('.hc-journal-scene-choices')!
    const row = drawer.querySelector<HTMLElement>('.hc-journal-band-pick')!
    expect(row.classList.contains('hc-journal-picker-ahead')).toBe(true)
    expect(row.querySelector('input[type="file"][accept="image/*"]')).not.toBeNull()
    // What it wears is shown by its signature, read from the store.
    expect(getResource).toHaveBeenCalledWith('c'.repeat(64))
    row.querySelector<HTMLElement>('.hc-journal-band-pick-off')!.click()
    expect(wears).toEqual([null])
    // The answers are still there to choose among.
    expect(drawer.querySelectorAll('button.hc-journal-picker-option')).toHaveLength(1)
    up.close()
  })

  it('lays no such row for an aspect that wears nothing', async () => {
    const up = (await seam()).offer({
      host, artifact: MAKER, choices: [{ label: 'A maker' }], beside: undefined, at: null,
      chose: () => undefined, away: () => undefined,
    })
    expect(host.querySelector('.hc-journal-band-pick')).toBeNull()
    up.close()
  })
})
