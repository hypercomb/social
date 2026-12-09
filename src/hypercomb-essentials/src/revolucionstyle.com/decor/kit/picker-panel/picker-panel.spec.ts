// revolucionstyle.com/decor/kit/picker-panel/picker-panel.spec.ts
//
// THE PICKER PANEL (W1-07): the one surface every picker opens in, and the
// one code path that offers an aspect's answers (scene/seams/choices.ts).
//
//   - what is one answer (CT6): a starter id, else the fold of the words
//   - closed, open, searching, with suggestions, empty
//   - the keyboard route: move, choose, a letter opens the field, without
//     the pointer; the hive's shortcuts held while the tray is up
//   - the touch route: press, press elsewhere, without a key
//   - things handled: the tray grows from the press, a chosen card flies to
//     the sheet, nothing travels with reduced motion
//   - the look: roles only, no bordered chips, touch sizes, focus always
//     visible, reduced motion
//   - the words: one fragment, fourteen locales, every key it says
//   - the seam: answers once, the panel put up beside the page, the
//     artifact's words, a typed answer kept as typed, a naming aspect one
//     decision

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, I18N_IOC_KEY } from '@hypercomb/core'
import { TOUCH_MIN_REM } from '../../look/journal-look.js'
import { fragmentProblems, shippedLocales, paths as wordPaths } from '../../../journal/words/assemble-words.mjs'
import { enterChoice, finds, itemKey, named, offersTyped, typedText, type PickerItem } from './picker-match.js'
import { PICKER_CSS, openPickerPanel, placePickerPanel, type PickerAsk, type PickerPanel } from './picker-panel.js'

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
const FLAVOURS: PickerItem[] = [
  { label: 'Cocoa', group: 'Sweet' }, { label: 'Honey', group: 'Sweet' },
  { label: 'Cedar', group: 'Wood' }, { label: 'Oak', group: 'Wood' },
  { label: 'Black pepper', group: 'Spice', id: 'black-pepper' },
]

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
    expect(finds({ label: 'Oak', group: 'Wood' }, 'wood')).toBe(true)
    expect(finds({ label: 'Pimienta', id: 'black-pepper' }, 'black')).toBe(true)
    expect(finds({ label: 'Oak' }, 'cedar')).toBe(false)
    // A family or an id is found by the start of one of its words, not by any part.
    expect(finds({ label: 'Clove', group: 'Spice' }, 'ce')).toBe(false)
    expect(finds({ label: 'Incense', group: 'Smoke char' }, 'ce')).toBe(true)
    expect(finds({ label: 'Anise', group: 'Smoke char' }, 'char')).toBe(true)
    expect(finds({ label: 'Pimienta', id: 'black-pepper' }, 'pepper')).toBe(true)
    expect(finds({ label: 'Pimienta', id: 'black-pepper' }, 'epper')).toBe(false)
    expect(finds({ label: 'Oak' }, '   ')).toBe(true)
  })

  it('is named exactly by words that fold to it, never by a part of them', () => {
    expect(named(FLAVOURS, 'black-pepper')?.label).toBe('Black pepper')
    expect(named(FLAVOURS, 'Black  Pepper')?.label).toBe('Black pepper')
    expect(named(FLAVOURS, 'black')).toBeUndefined()
  })

  it('chooses on Enter what the search names, else the first it finds, else the words as typed', () => {
    expect(enterChoice(FLAVOURS, 'cedar', true)).toEqual({ item: FLAVOURS[2] })
    expect(enterChoice(FLAVOURS.slice(2, 4), 'o', true)).toEqual({ item: FLAVOURS[2] })
    expect(enterChoice([], '  rum   and  cola ', true)).toEqual({ typed: 'rum and cola' })
    expect(enterChoice([], 'rum', false)).toBeNull()
    expect(enterChoice(FLAVOURS, '', true)).toBeNull()
  })

  it('offers the words typed only when they say something and name nothing on offer', () => {
    expect(offersTyped(FLAVOURS, 'Rum', true)).toBe(true)
    expect(offersTyped(FLAVOURS, 'COCOA', true)).toBe(false)
    expect(offersTyped(FLAVOURS, '   ', true)).toBe(false)
    expect(offersTyped(FLAVOURS, 'Rum', false)).toBe(false)
    expect(typedText('  a   b ')).toBe('a b')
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

  it('lists the answers family by family, under each family\'s heading, with the caller\'s names on the parts', () => {
    open({ items: FLAVOURS, name: 'hc-journal-scene-choices' })
    expect(el().classList.contains('hc-journal-scene-choices')).toBe(true)
    expect(el().querySelector('.hc-journal-scene-choices-title')?.textContent).toBe('How strong it was.')
    expect([...el().querySelectorAll('.hc-journal-scene-choices-group')].map(h => h.textContent)).toEqual(['Sweet', 'Wood', 'Spice'])
    const rows = [...el().querySelectorAll('.hc-journal-scene-choices-row')].map(row => [...row.querySelectorAll('button')].map(b => b.textContent))
    expect(rows).toEqual([['Cocoa', 'Honey'], ['Cedar', 'Oak'], ['Black pepper']])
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
    open({ items: FLAVOURS })
    type('co')
    expect(showing()).toEqual(['Cocoa', 'Use “co”'])
    const families = [...el().querySelectorAll<HTMLElement>('.hc-journal-picker-section:not(.hc-journal-picker-typed)')]
    expect(families.map(f => f.hidden)).toEqual([false, true, true])
    type('wood')
    expect(showing()).toEqual(['Cedar', 'Oak', 'Use “wood”'])
    type('')
    expect(showing()).toEqual(FLAVOURS.map(item => item.label))
  })

  it('says how many it found, for assistive tools, and nothing when nothing is searched', () => {
    open({ items: FLAVOURS })
    const status = el().querySelector('[role="status"]')!
    expect(status.textContent).toBe('')
    type('o')
    expect(status.textContent).toBe('3 answers')
    type('oak')
    expect(status.textContent).toBe('1 answer')
  })

  it('says when nothing matches, and offers the words as typed', () => {
    open({ items: FLAVOURS })
    type('  rum ')
    expect(showing()).toEqual(['Use “rum”'])
    const note = el().querySelector<HTMLElement>('.hc-journal-picker-empty')!
    expect(note.hidden).toBe(false)
    expect(note.textContent).toBe('Nothing here matches “rum”.')
  })

  it('marks what Enter will choose', () => {
    open({ items: FLAVOURS })
    type('o')
    expect([...el().querySelectorAll('.hc-journal-picker-next')].map(b => b.textContent)).toEqual(['Cocoa'])
    type('oak')
    expect([...el().querySelectorAll('.hc-journal-picker-next')].map(b => b.textContent)).toEqual(['Oak'])
    type('')
    expect(el().querySelectorAll('.hc-journal-picker-next')).toHaveLength(0)
  })

  it('takes typed words that name an answer as that answer, with its id', () => {
    const got: PickerItem[] = []
    open({ items: FLAVOURS, chose: item => { got.push(item) } })
    type('BLACK PEPPER')
    expect(el().querySelector('.hc-journal-picker-use')).toBeNull()
    key(field(), 'Enter')
    expect(got).toEqual([FLAVOURS[4]])
    expect(answer('Black pepper').classList.contains('chosen')).toBe(true)
    expect(field().value).toBe('')
  })

  it('keeps new words as typed, chosen in a row of their own, and offers them once', () => {
    open({ items: FLAVOURS })
    type('Rum  raisin')
    key(field(), 'Enter')
    expect(chosen).toEqual([{ label: 'Rum raisin', typed: true }])
    expect(field().value).toBe('')
    const yours = answer('Rum raisin')
    expect(yours.closest('.hc-journal-picker-yours')).not.toBeNull()
    expect(yours.getAttribute('aria-selected')).toBe('true')
    type('rum raisin')
    expect(el().querySelector('.hc-journal-picker-use')).toBeNull()
    expect(showing()).toEqual(['Rum raisin'])
  })

  it('never offers typed words when the picker takes only its own answers', () => {
    open({ items: FLAVOURS, typed: false })
    type('rum')
    expect(showing()).toEqual([])
    key(field(), 'Enter')
    expect(chosen).toEqual([])
    expect(field().placeholder).toBe('Search the answers')
  })
})

// ── suggestions ───────────────────────────────────────────────────────

describe('a row for suggestions', () => {
  const SUGGESTED: PickerItem[] = [{ label: 'Cedar', note: 'others who smoked this' }, { label: 'Leather' }]

  it('comes first, under its own heading, while nothing is searched', () => {
    open({ items: FLAVOURS, suggestions: SUGGESTED, name: 'hc-journal-scene-choices' })
    const first = el().querySelector('.hc-journal-picker-section')!
    expect(first.querySelector('.hc-journal-picker-heading')?.textContent).toBe('Suggested')
    expect([...first.querySelectorAll('button')].map(b => b.firstChild?.textContent)).toEqual(['Cedar', 'Leather'])
    expect(first.querySelector('.hc-journal-picker-note')?.textContent).toBe('others who smoked this')
    // It is not one of the families: the caller's family names leave it alone.
    expect(first.querySelector('.hc-journal-scene-choices-group, .hc-journal-scene-choices-row')).toBeNull()
    type('lea')
    expect(first.hasAttribute('hidden')).toBe(true)
    expect(showing()).toEqual(['Use “lea”'])
  })

  it('chooses the same answer as the list does, and both show it chosen', () => {
    open({ items: FLAVOURS, suggestions: SUGGESTED })
    const suggested = answers().find(b => b.firstChild?.textContent === 'Cedar')!
    suggested.click()
    expect(chosen).toEqual([{ label: 'Cedar', typed: false }])
    expect(answers().filter(b => b.firstChild?.textContent === 'Cedar').every(b => b.classList.contains('chosen'))).toBe(true)
  })

  it('is found by its whole name and chosen by Enter, though a search hides the row', () => {
    const got: { label: string; typed: boolean }[] = []
    open({ items: FLAVOURS, suggestions: SUGGESTED, chose: (item, how) => { got.push({ label: item.label, typed: how.typed }) } })
    type('leather')
    // Never a dead end: the words are offered, and they ARE the suggestion.
    expect(showing()).toEqual(['Use “leather”'])
    key(field(), 'Enter')
    expect(got).toEqual([{ label: 'Leather', typed: false }])
    expect(field().value).toBe('')
    expect(answers().find(b => b.firstChild?.textContent === 'Leather')?.classList.contains('chosen')).toBe(true)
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

  it('opens the field at a letter typed anywhere in the tray, with that letter in it', () => {
    open({ items: FLAVOURS })
    key(write(), 'c')
    expect(field().hidden).toBe(false)
    expect(document.activeElement).toBe(field())
    expect(field().value).toBe('c')
    expect(showing()).toEqual(['Cocoa', 'Cedar', 'Black pepper', 'Use “c”'])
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
    open({ items: FLAVOURS })
    // Backspace with nothing written does nothing at all.
    expect(key(document.activeElement!, 'Backspace').defaultPrevented).toBe(true)
    expect(field().hidden).toBe(true)
    key(document.activeElement!, 'o')
    expect(document.activeElement).toBe(field())
    expect(field().value).toBe('o')
    // "o" is in Cocoa, Honey and Oak; no family or id opens with it.
    expect(showing()).toEqual(['Cocoa', 'Honey', 'Oak', 'Use “o”'])
    key(field(), 'ArrowDown')
    key(document.activeElement!, 'Backspace')
    expect(field().value).toBe('')
    expect(document.activeElement).toBe(field())
  })

  it('chooses from the search with Enter, clears it for the next, and stays for more', () => {
    open({ items: FLAVOURS })
    type('ced')
    key(field(), 'Enter')
    type('oak')
    key(field(), 'Enter')
    expect(chosen.map(c => c.label)).toEqual(['Cedar', 'Oak'])
    expect(panel!.open).toBe(true)
    expect(document.activeElement).toBe(field())
  })

  it('does nothing with Enter on an empty search', () => {
    open()
    key(field(), 'Enter')
    expect(chosen).toEqual([])
  })

  it('never chooses while an input method is still composing', () => {
    open({ items: FLAVOURS })
    type('ced')
    key(field(), 'Enter', { isComposing: true })
    const legacy = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    Object.defineProperty(legacy, 'keyCode', { value: 229 })
    field().dispatchEvent(legacy)
    expect(key(field(), 'ArrowDown', { isComposing: true }).defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(field())
    expect(chosen).toEqual([])
    expect(field().value).toBe('ced')
    // The composition done, Enter chooses.
    key(field(), 'Enter')
    expect(chosen.map(c => c.label)).toEqual(['Cedar'])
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
      open({ items: FLAVOURS })
      expect(holds.size).toBe(1)
      for (const name of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp', 'Backspace', 'Home', 'End', 'a', 'p', 'c']) {
        answer('Cocoa').focus()
        key(answer('Cocoa'), name)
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
    expect(flights[0]!.options.duration).toBe(360)
    expect(String(flights[0]!.keyframes.at(-1)!['transform'])).toMatch(/^translate\(600px,420px\) scale\(0\.5\)/)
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
  const SOURCES = ['picker-panel.ts', 'picker-match.ts', '../../scene/seams/choices.ts']
  const COLOUR = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\b(?:white|black)\b(?=\s*[;,)}])/i

  it('writes no colour: no literal in its source, and every colour in its sheet a role of the look', () => {
    for (const file of SOURCES) {
      const code = read(file).split('\n').filter(line => !/^\s*(\/\/|\/?\*)/.test(line)).join('\n')
      expect(COLOUR.test(code), `${file} holds a colour literal`).toBe(false)
    }
    const values = PICKER_CSS.match(/(?:background|color|border(?:-top)?|outline):[^;}]*/g) ?? []
    for (const value of values) {
      if (/:(?:none|0|inherit|transparent)$/.test(value)) continue
      expect(value, value).toMatch(/var\(--journal-[a-z-]+,#[0-9a-f]{6}\)/)
    }
    expect(PICKER_CSS).not.toMatch(/rgba\(0,0,0/)
    // The browser's own clear button in a search field wears its colour, not the look's.
    expect(PICKER_CSS).toMatch(/search-cancel-button[^{]*\{-webkit-appearance:none;appearance:none\}/)
  })

  it('makes everything pressed at least 2.75rem each way', () => {
    const rule = (selector: string): string => PICKER_CSS.match(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`))?.[1] ?? ''
    expect(TOUCH_MIN_REM).toBe(2.75)
    expect(rule('.hc-journal-picker-option')).toMatch(/min-height:2\.75rem;min-width:2\.75rem/)
    expect(rule('.hc-journal-picker-write')).toMatch(/min-height:2\.75rem;min-width:2\.75rem/)
    expect(rule('.hc-journal-picker-search')).toMatch(/min-height:2\.75rem/)
  })

  it('makes answers cards, not bordered chips: no border, a shadow for an edge, a slight turn at rest', () => {
    const rule = (selector: string): string => PICKER_CSS.match(new RegExp(`\\n${selector.replace(/[.]/g, '\\.')}\\{([^}]*)\\}`))?.[1] ?? ''
    const card = rule('.hc-journal-picker-option')
    expect(card).toMatch(/;border:0;/)
    expect(card).toMatch(/box-shadow:[^;]*color-mix\(in srgb,var\(--journal-shadow,#[0-9a-f]{6}\) \d+%,transparent\)/)
    expect(card).toMatch(/transform:perspective\(24rem\) translateY\(var\(--hc-rise\)\) rotate\(var\(--hc-turn\)\)/)
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-option:nth-child\(3n\+1\)\{--hc-turn:-0\.6deg\}/)
    // The tray itself has no border either: it is a plate at rest.
    expect(rule('.hc-journal-picker')).toMatch(/border:0;/)
    expect(PICKER_CSS).not.toMatch(/-option\{[^}]*border:[^0]/)
  })

  it('lifts a card under the pointer, and the one Enter will choose, and settles it when pressed', () => {
    expect(PICKER_CSS).toMatch(/@media \(hover:hover\)\{\.hc-journal-picker-option:hover\{--hc-rise:-0\.1875rem;box-shadow:[^}]*\}\}/)
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker-next\{--hc-rise:-0\.1875rem;box-shadow:/)
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-option:active\{--hc-rise:0rem;[^}]*box-shadow:[^;}]* 14%,transparent\);transition-duration:65ms\}/)
  })

  it('grows out of the press and deals its cards, and writing waits behind its gesture', () => {
    expect(PICKER_CSS).toMatch(/\n\.hc-journal-picker\{[^}]*transform-origin:var\(--hc-picker-origin,0 50%\);animation:hc-journal-picker-in 360ms/)
    expect(PICKER_CSS).toMatch(/@keyframes hc-journal-picker-in\{from\{opacity:0;transform:scale\(0\.4\)\}/)
    expect(PICKER_CSS).toMatch(/animation:hc-journal-picker-deal 220ms [^;]*backwards;animation-delay:calc\(130ms \+ var\(--hc-deal,0\) \* 24ms\)/)
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-write::before\{content:"\\270E"/)
  })

  it('always shows focus: a cased gilt ring on the answers, the controls and the panel', () => {
    for (const selector of ['.hc-journal-picker-option:focus-visible', '.hc-journal-picker-search:focus', '.hc-journal-picker:focus-visible', '.hc-journal-picker-write:focus-visible']) {
      const rule = PICKER_CSS.split('\n').find(line => line.startsWith(`${selector}{`)) ?? ''
      expect(rule, selector).toMatch(/outline:0\.125rem solid var\(--journal-gilt,#[0-9a-f]{6}\)/)
      expect(rule, selector).toMatch(/box-shadow:0 0 0 0\.4375rem var\(--journal-plate,#[0-9a-f]{6}\)/)
    }
    // Focus is never taken away without the ring put in its place.
    expect(PICKER_CSS).not.toMatch(/:focus-visible\{[^}]*outline:(?:0|none)[;}]/)
  })

  it('shows a chosen answer by more than colour: a tick, and set down dark (plate on loud ink)', () => {
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-option\.chosen::before\{content:"\\2713"/)
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-option\.chosen\{--hc-rise:0rem;background:var\(--journal-ink-loud,#[0-9a-f]{6}\);color:var\(--journal-plate,#[0-9a-f]{6}\)/)
  })

  it('answers a state within 130 ms, and with reduced motion nothing travels: it only fades', () => {
    expect(PICKER_CSS).toMatch(/transition:transform 130ms cubic-bezier\([^)]*\),box-shadow 130ms ease,background-color 130ms ease,color 130ms ease/)
    const still = PICKER_CSS.match(/@media \(prefers-reduced-motion:reduce\)\{(.*)\}\n/)?.[1] ?? ''
    expect(still).toMatch(/^\.hc-journal-picker\{animation:hc-journal-picker-fade 130ms/)
    expect(still).toMatch(/\.hc-journal-picker-option\{transform:none;[^}]*animation:hc-journal-picker-fade 130ms linear backwards;animation-delay:0ms\}/)
    expect(still).toMatch(/\.hc-journal-picker-flight\{display:none\}/)
  })

  it('sizes its words in rem, none under 0.8125rem, and never cuts one off', () => {
    const sizes = [...PICKER_CSS.matchAll(/ (\d*\.?\d+)rem\//g)].map(m => Number(m[1]))
    expect(sizes.length).toBeGreaterThan(0)
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(0.8125)
    expect(PICKER_CSS).not.toMatch(/text-overflow|line-clamp|font-size:[\d.]+(?:px|em)/)
    // Long words wrap rather than run out of their answer.
    expect(PICKER_CSS).toMatch(/\.hc-journal-picker-option\{[^}]*overflow-wrap:anywhere/)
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
    open({ items: FLAVOURS, suggestions: [{ label: 'Cedar' }] })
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
})
