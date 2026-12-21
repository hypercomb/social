// revolucionstyle.com/decor/scene/chrome/chrome.spec.ts
//
// The frame in daylight (W1-05): its surface, its header and way out, its
// loading, empty and error states, its words in fourteen languages, and the
// rules it is held to (no colour of its own, rem only, nothing cut, touch
// targets, the pairings the look allows).

import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import {
  EVENING_LOOK, LOOK, LOOK_PAIRS, TOUCH_MIN_REM, contrast, lookWith, luminance, type LookToken,
} from '../../look/journal-look.js'
import { sceneChrome } from '../seams/chrome.js'
import { CHROME_LOADING_DELAY_MS, JOURNAL_FRAME_ID, chromeSheet, frameStyle } from './chrome-sheet.js'
import { OPEN_JOURNAL_COMMAND, SAID_AFTER_MS, SAID_CLASS, said, showState, shownState } from './chrome-states.js'
import { chromeWord, chromeWordAround } from './chrome-words.js'
import FRAGMENT from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const SEAM = join(here, '..', 'seams', 'chrome.ts')

/** Every source file of the frame: this directory's, and the seam. */
const sources = (): string[] => [
  ...readdirSync(here).filter(name => /\.ts$/.test(name) && !/\.spec\.ts$/.test(name)).map(name => join(here, name)),
  SEAM,
]

/** A language service that knows only the words it is given. */
function speak(words: Record<string, string>): void {
  const i18n = {
    t: (key: string, params?: Record<string, string | number>) =>
      (words[key] ?? key).replace(/\{(\w+)\}/g, (token, name: string) => (params && name in params ? String(params[name]) : token)),
  }
  vi.stubGlobal('ioc', { get: (key: string) => (key === '@hypercomb.social/I18n' ? i18n : undefined) })
}

// A hive with nothing registered in it: the header's title lookup asks it.
beforeEach(() => { vi.stubGlobal('ioc', { get: () => undefined }) })

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

// ── the words ─────────────────────────────────────────────────────────

describe('what the frame says', () => {
  it('has its fragment whole in every locale the shell ships, keys under journal.chrome', () => {
    const locales = shippedLocales(paths.catalogs)
    expect(locales).toHaveLength(14)
    expect(fragmentProblems(FRAGMENT, locales)).toEqual([])
    for (const key of Object.keys(FRAGMENT.en)) expect(key.startsWith('journal.chrome.')).toBe(true)
  })

  it('translates every word rather than copying the English', () => {
    // A product name or a word that is the same in a language (Journal in
    // French and German, WebGL) may match; a whole sentence never does.
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      if (locale === 'en') continue
      const copied = Object.entries(words as Record<string, string>)
        .filter(([key, text]) => text === FRAGMENT.en[key as keyof typeof FRAGMENT.en] && text.split(' ').length > 2)
      expect(copied, locale).toEqual([])
    }
  })

  it('uses every word it carries, and no key it does not carry', () => {
    const code = sources().map(path => readFileSync(path, 'utf8')).join('\n')
    for (const key of Object.keys(FRAGMENT.en)) expect(code.includes(`'${key}'`), key).toBe(true)
    for (const used of code.match(/'journal\.chrome\.[\w.]+'/g) ?? []) {
      expect(Object.keys(FRAGMENT.en)).toContain(used.slice(1, -1))
    }
  })

  it('says its English where no language service is there, never a key', () => {
    expect(chromeWord('journal.chrome.leave')).toBe('Leave the journal')
    expect(chromeWord('journal.chrome.empty.said', { command: 'journal' }))
      .toBe('The journal could not open: its parts have not loaded here yet. Reload the page, or type journal to try again.')
  })

  it('says the hive\'s language where it has the word', () => {
    speak({ 'journal.chrome.leave': FRAGMENT.es['journal.chrome.leave'] })
    expect(chromeWord('journal.chrome.leave')).toBe('Salir del diario')
  })

  it('cuts a sentence where its command stands, in any language', () => {
    expect(chromeWordAround('journal.chrome.empty.body', 'command'))
      .toEqual(['The parts the journal is drawn from have not loaded here yet. Reload the page, or type ', ' to try again.'])
    speak({ 'journal.chrome.empty.body': FRAGMENT.ja['journal.chrome.empty.body'] })
    const [before, after] = chromeWordAround('journal.chrome.empty.body', 'command')
    expect(before.endsWith('再読み込みするか、')).toBe(true)
    expect(after.startsWith(' と入力')).toBe(true)
  })

  it('never sends the participant to a word that cannot mend a scene with nothing to draw', () => {
    // "journal here" only marks the tile; it gives the registry no part, so
    // it cannot bring up a journal whose parts have not loaded. The words
    // that try again are the bare word.
    for (const [locale, words] of Object.entries(FRAGMENT)) {
      for (const [key, text] of Object.entries(words as Record<string, string>)) {
        expect(text.includes('journal here'), `${locale} ${key}`).toBe(false)
      }
      for (const key of ['journal.chrome.empty.body', 'journal.chrome.empty.said'] as const) {
        expect((words as Record<string, string>)[key], `${locale} ${key}`).toContain('{command}')
      }
    }
    expect(sceneChrome.empty('nothing')).toContain(` ${OPEN_JOURNAL_COMMAND} `)
  })
})

// ── the rules it is held to ───────────────────────────────────────────

describe('the frame\'s manners', () => {
  // The look spec's own test for a colour literal (journal-look.spec.ts).
  const LITERAL = /(?<![\w.])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b(?!\s*[=(:?!])|\b0x[0-9a-f]{6}\b|\b(?:rgba?|hsla?|oklch|oklab|color-mix)\(/i

  it('holds no colour of its own: every colour is asked of the look', () => {
    const holders = sources().filter(path => LITERAL.test(readFileSync(path, 'utf8')))
    expect(holders).toEqual([])
  })

  it('sizes everything in rem: no em, and pixels only as a missing inset\'s nothing', () => {
    const sheet = chromeSheet() + frameStyle()
    expect(sheet.match(/\d(?:\.\d+)?em\b/g) ?? []).toEqual([])
    const pixels = sheet.match(/[\d.]+px\b/g) ?? []
    expect(new Set(pixels)).toEqual(new Set(['0px']))
  })

  it('cuts no words: the header and the states wrap, nothing ellipsised or held to one line but a command', () => {
    const sheet = chromeSheet()
    expect(sheet).not.toMatch(/text-overflow/)
    const nowrap = sheet.split('\n').filter(rule => rule.includes('white-space:nowrap'))
    // The live region is held to one line only out of sight: it is read, never shown.
    expect(nowrap.map(rule => rule.slice(0, rule.indexOf('{')))).toEqual([
      `#${JOURNAL_FRAME_ID} .${SAID_CLASS}`, `#${JOURNAL_FRAME_ID} .hc-journal-scene-state-command`,
    ])
    expect(rule(sheet, `.${SAID_CLASS}`)).toContain('clip-path:inset(50%)')
    expect(rule(sheet, '.hc-journal-scene-header')).toContain('white-space:normal')
  })

  it('makes everything pressed at least the touch size each way', () => {
    const sheet = chromeSheet()
    const close = rule(sheet, '.hc-journal-scene-close')
    expect(close).toContain(`width:${TOUCH_MIN_REM}rem`)
    expect(close).toContain(`height:${TOUCH_MIN_REM}rem`)
    for (const weight of ['primary', 'secondary']) {
      const button = rule(sheet, `.hc-journal-scene-state-${weight}`)
      expect(button).toContain(`min-width:${TOUCH_MIN_REM}rem`)
      expect(button).toContain(`min-height:${TOUCH_MIN_REM}rem`)
    }
  })

  it('shows focus on everything pressed, cased where it lies over the scene', () => {
    const sheet = chromeSheet()
    expect(rule(sheet, '.hc-journal-scene-close:focus-visible')).toMatch(/outline:.*box-shadow:/)
    expect(sheet).toMatch(/\.hc-journal-scene-state-secondary:focus-visible\{outline:/)
    expect(sheet).not.toMatch(/outline:(?:0|none)[;}]/)
  })

  it('writes only pairings the look allows', () => {
    // Every ink the frame sets, on the surface it is set on.
    const used: [LookToken, LookToken][] = [
      ['inkLoud', 'ground'], ['inkLoud', 'groundLit'], ['inkLoud', 'groundFar'], // the header, the loading title
      ['inkQuiet', 'ground'], ['inkQuiet', 'groundLit'], ['inkQuiet', 'groundFar'], // the loading words
      ['inkLoud', 'plate'], ['inkPlain', 'plate'], ['alert', 'plate'], // a state's card
      ['inkLoud', 'sunk'], // a command, the way out under the pointer
      ['accentInk', 'accentFill'], // the one primary action
      ['gilt', 'plate'], ['gilt', 'ground'], ['gilt', 'sunk'], // control edges and the marks
    ]
    for (const [ink, on] of used) {
      const pair = LOOK_PAIRS.find(allowed => allowed.ink === ink && allowed.on === on)
      expect(pair, `${ink} on ${on}`).toBeDefined()
      expect(contrast(LOOK[ink], LOOK[on])).toBeGreaterThanOrEqual(pair!.least)
    }
  })

  it('is light: its darkest ground is far above the rubric\'s median (V1)', () => {
    for (const on of ['ground', 'groundLit', 'groundFar'] as const) expect(luminance(LOOK[on])).toBeGreaterThan(0.55)
  })

  it('shows one primary action at most in any state', () => {
    const host = document.createElement('div')
    const states = [
      { kind: 'loading' as const },
      { kind: 'empty' as const, leave: () => undefined },
      { kind: 'empty' as const, leave: () => undefined, retry: () => undefined },
      { kind: 'error' as const, why: 'renderer' as const, leave: () => undefined, retry: () => undefined },
      { kind: 'error' as const, why: 'webgl' as const, leave: () => undefined },
    ]
    for (const state of states) {
      showState(host, state)
      expect(host.querySelectorAll('.hc-journal-scene-state-primary').length).toBeLessThanOrEqual(1)
    }
  })
})

// ── the surface ───────────────────────────────────────────────────────

describe('the surface', () => {
  it('stands between the rails as every covering view does, in the daylight look', () => {
    const host = sceneChrome.frame()
    expect(host.parentElement).toBe(document.body)
    expect(host.id).toBe(JOURNAL_FRAME_ID)
    expect(host.hasAttribute('data-consumes-wheel')).toBe(true)
    expect(host.style.position).toBe('fixed')
    expect(host.style.left).toBe('var(--hc-inset-left,0px)')
    expect(host.style.right).toBe('var(--hc-inset-right,0px)')
    expect(host.style.zIndex).toBe('150')
    expect(host.style.getPropertyValue('--journal-ground')).toBe(LOOK.ground)
    expect(host.style.getPropertyValue('--journal-ink-loud')).toBe(LOOK.inkLoud)
    expect(host.style.backgroundColor).toBe(rgb(LOOK.ground))
    expect(host.style.backgroundImage).toContain('radial-gradient')
    expect(host.style.backgroundImage).toContain(rgb(LOOK.groundLit))
    expect(host.style.backgroundImage).toContain(rgb(LOOK.groundFar))
  })

  it('is painted in a setting\'s look when it is given one', () => {
    const host = sceneChrome.frame(lookWith(EVENING_LOOK))
    expect(host.style.getPropertyValue('--journal-ground')).toBe(EVENING_LOOK.ground)
    expect(host.style.backgroundColor).toBe(rgb(EVENING_LOOK.ground))
  })

  it('says it is loading while the desk is set out, after a moment so a quick scene never flashes it', () => {
    vi.useFakeTimers()
    const host = sceneChrome.frame()
    const loading = shownState(host)!
    expect(loading.dataset['state']).toBe('loading')
    expect(loading.textContent).toContain('Opening the journal')
    expect(rule(chromeSheet(), '.hc-journal-scene-state[data-state="loading"]')).toContain(`${CHROME_LOADING_DELAY_MS}ms both`)
    expect(loading.querySelectorAll('button')).toHaveLength(0)

    // Heard through the surface's own live region, there and empty from the
    // start, its words set when the card is shown: a region that arrives
    // already holding its words is often not read.
    const region = said(host)
    expect(host.querySelectorAll(`.${SAID_CLASS}`)).toHaveLength(1)
    expect([region.getAttribute('role'), region.getAttribute('aria-live'), region.getAttribute('aria-atomic')]).toEqual(['status', 'polite', 'true'])
    expect(region.textContent).toBe('')
    vi.advanceTimersByTime(CHROME_LOADING_DELAY_MS - 1)
    expect(region.textContent).toBe('')
    vi.advanceTimersByTime(1)
    expect(region.textContent).toBe('Opening the journal. Setting out the desk. The first time can take a few seconds.')
  })

  it('is never busy: a busy region is not read until it is done, and a load taken away is never done', () => {
    vi.useFakeTimers()
    const host = sceneChrome.frame()
    vi.advanceTimersByTime(CHROME_LOADING_DELAY_MS)
    expect(host.hasAttribute('aria-busy')).toBe(false)
    expect(host.querySelectorAll('[aria-busy]')).toHaveLength(0)
    expect(shownState(host)!.hasAttribute('role')).toBe(false)
  })

  it('stops the loading words when the scene comes up first, and says nothing once dressed', () => {
    vi.useFakeTimers()
    const host = sceneChrome.frame()
    sceneChrome.dress(host, ['a'], () => undefined)
    vi.advanceTimersByTime(CHROME_LOADING_DELAY_MS * 2)
    expect(said(host).textContent).toBe('')
  })

  it('shows the way out while it loads when it is given one, and keeps that one once dressed', () => {
    const pressed: string[] = []
    const host = sceneChrome.frame(undefined, () => pressed.push('loading'))
    const close = host.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect(close).not.toBeNull()
    expect(close.getAttribute('aria-label')).toBe('Leave the journal')
    close.click()
    expect(pressed).toEqual(['loading'])

    sceneChrome.dress(host, ['a'], () => pressed.push('dressed'))
    expect(host.querySelectorAll('.hc-journal-scene-close')).toHaveLength(1)
    host.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!.click()
    expect(pressed).toEqual(['loading', 'dressed'])
    // The header stands before the way out, as when dress made both.
    expect([...host.children].map(child => child.className).filter(name => /header|close/.test(name)))
      .toEqual(['hc-journal-scene-header', 'hc-journal-scene-close'])
  })

  it('says where it goes where it steps one level up, with an arrow, not the cross (W3-12 owed 1: the stamp\'s level)', () => {
    let pressed = 0
    const up = Object.assign(() => { pressed++ }, { to: ['cigars', 'my_cigar--journal'] })
    const host = sceneChrome.frame(undefined, up)
    const loading = host.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect(loading.getAttribute('aria-label')).toBe('Back to my cigar journal')
    const marked = (button: HTMLButtonElement): string => button.querySelector('path')?.getAttribute('d') ?? ''
    const leaving = sceneChrome.frame(undefined, () => undefined).querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect(marked(loading)).not.toBe(marked(leaving))

    sceneChrome.dress(host, ['cigars', 'my_cigar--journal', 'stamp'], up)
    const dressed = host.querySelectorAll<HTMLButtonElement>('.hc-journal-scene-close')
    expect(dressed).toHaveLength(1)
    expect([dressed[0]!.title, dressed[0]!.getAttribute('aria-label')]).toEqual(['Back to my cigar journal', 'Back to my cigar journal'])
    dressed[0]!.click()
    expect(pressed).toBe(1)
    // Dressed again where it leaves (the level the scene was entered at): it says so again.
    sceneChrome.dress(host, ['cigars', 'my_cigar--journal'], () => undefined)
    expect(host.querySelector('.hc-journal-scene-close')?.getAttribute('aria-label')).toBe('Leave the journal')
  })

  it('shows no way out where the scene gives none, taking away one it showed while loading', () => {
    // The root of a published door offers no way out (sceneLifecycle.closable).
    const host = sceneChrome.frame(undefined, () => undefined)
    sceneChrome.dress(host, ['a'])
    expect(host.querySelector('.hc-journal-scene-close')).toBeNull()
    expect(sceneChrome.header(host)?.textContent).toBe('a')
  })

  it('shows no way out while it loads when none is given (the scene\'s own Escape still leaves)', () => {
    const host = sceneChrome.frame()
    expect(host.querySelector('.hc-journal-scene-close')).toBeNull()
  })

  it('keeps the way out above any state, so it can always be pressed', () => {
    const z = (selector: string): number => Number(/z-index:(\d+)/.exec(rule(chromeSheet(), selector))?.[1])
    expect(z('.hc-journal-scene-close')).toBeGreaterThan(z('.hc-journal-scene-state'))
  })

  it('never puts the header against the surface\'s edge, before the layout places it or after', () => {
    const header = rule(chromeSheet(), '.hc-journal-scene-header')
    expect(header).toMatch(/(?:^|;)left:0\.5rem;/)
    expect(header).toMatch(/(?:^|;)margin:0 0\.5rem 0 0;/)
    expect(header).not.toMatch(/(?:^|;)right:/)
    expect(header).not.toMatch(/(?:^|;)width:/)
  })

  it('takes the loading words away and puts up the header and the way out when dressed', () => {
    const host = sceneChrome.frame()
    let left = 0
    sceneChrome.dress(host, ['my_cigar--journal'], () => { left++ })

    expect(shownState(host)).toBeNull()
    const header = sceneChrome.header(host)!
    expect(header.tagName).toBe('H1')
    expect(header.textContent).toBe('my cigar journal')

    const close = host.querySelector<HTMLButtonElement>('.hc-journal-scene-close')!
    expect([close.type, close.title, close.getAttribute('aria-label')]).toEqual(['button', 'Leave the journal', 'Leave the journal'])
    expect(close.textContent).toBe('')
    expect(close.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    close.click()
    expect(left).toBe(1)
  })

  it('heads the page with the view\'s name where no tile is stood on, in the hive\'s language', () => {
    let host = sceneChrome.frame()
    sceneChrome.dress(host, [], () => undefined)
    expect(sceneChrome.header(host)?.textContent).toBe('Journal')
    host.remove()

    speak({ 'view.journal': 'Diario' })
    host = sceneChrome.frame()
    sceneChrome.dress(host, [], () => undefined)
    expect(sceneChrome.header(host)?.textContent).toBe('Diario')
  })

  it('gives the surface its style sheet once', () => {
    const host = sceneChrome.frame()
    sceneChrome.dress(host, ['a'], () => undefined)
    expect(host.querySelectorAll('style[data-journal-sheet="chrome"]')).toHaveLength(1)
  })
})

// ── the states ────────────────────────────────────────────────────────

describe('the states', () => {
  it('says what is missing when there is nothing to draw: the words that try again, and the way back', () => {
    vi.useFakeTimers()
    const host = sceneChrome.frame()
    vi.advanceTimersByTime(CHROME_LOADING_DELAY_MS)
    let left = 0
    sceneChrome.state(host, { kind: 'empty', leave: () => { left++ } })

    const shown = shownState(host)!
    expect(host.querySelectorAll('.hc-journal-scene-state')).toHaveLength(1)
    expect(shown.dataset['state']).toBe('empty')
    expect(shown.querySelector('h2')?.textContent).toBe('The journal\'s parts have not loaded yet')
    expect(shown.querySelector('kbd')?.textContent).toBe(OPEN_JOURNAL_COMMAND)
    expect(OPEN_JOURNAL_COMMAND).toBe('journal')
    const body = 'The parts the journal is drawn from have not loaded here yet. Reload the page, or type journal to try again.'
    expect(shown.querySelector('p')?.textContent).toBe(body)
    // With no way to try again here, the way back is the one action.
    expect([...shown.querySelectorAll('button')].map(button => [button.className, button.textContent]))
      .toEqual([['hc-journal-scene-state-primary', 'Back to the hexagons']])
    shown.querySelector<HTMLButtonElement>('button')!.click()
    expect(left).toBe(1)

    // Said a beat after the card, in the region the surface already had; the
    // card itself is not a live region.
    expect(shown.hasAttribute('role')).toBe(false)
    expect(said(host).textContent).toBe('')
    vi.advanceTimersByTime(SAID_AFTER_MS)
    expect(said(host).textContent).toBe(`The journal's parts have not loaded yet. ${body}`)
  })

  it('tries again first, when the scene hands it a way to', () => {
    const host = sceneChrome.frame()
    const pressed: string[] = []
    sceneChrome.state(host, { kind: 'empty', leave: () => pressed.push('leave'), retry: () => pressed.push('retry') })
    const shown = shownState(host)!
    const primary = shown.querySelector<HTMLButtonElement>('.hc-journal-scene-state-primary')!
    const secondary = shown.querySelector<HTMLButtonElement>('.hc-journal-scene-state-secondary')!
    expect([primary.textContent, secondary.textContent]).toEqual(['Try again', 'Back to the hexagons'])
    primary.click()
    secondary.click()
    expect(pressed).toEqual(['retry', 'leave'])
  })

  it('ends the title as a sentence in its own script when it says a state', () => {
    vi.useFakeTimers()
    speak(FRAGMENT.ja)
    const host = sceneChrome.frame()
    vi.advanceTimersByTime(CHROME_LOADING_DELAY_MS)
    expect(said(host).textContent).toBe(`${FRAGMENT.ja['journal.chrome.loading.title']}。${' '}${FRAGMENT.ja['journal.chrome.loading.body']}`)
  })

  it('says what failed and what to do when the scene could not be drawn, trying again first where it can', () => {
    const host = sceneChrome.frame()
    const pressed: string[] = []
    sceneChrome.state(host, { kind: 'error', why: 'renderer', leave: () => pressed.push('leave'), retry: () => pressed.push('retry') })

    const shown = shownState(host)!
    expect(shown.getAttribute('role')).toBe('alert')
    // The alert is read as it arrives; the live region says nothing beside it.
    expect(said(host).textContent).toBe('')
    expect(shown.querySelector('.hc-journal-scene-state-mark')).not.toBeNull()
    expect(shown.querySelector('h2')?.textContent).toBe('The journal could not be drawn here')
    expect(shown.querySelector('p')?.textContent).toContain('reload the page')
    const primary = shown.querySelector<HTMLButtonElement>('.hc-journal-scene-state-primary')!
    const secondary = shown.querySelector<HTMLButtonElement>('.hc-journal-scene-state-secondary')!
    expect([primary.textContent, secondary.textContent]).toEqual(['Try again', 'Back to the hexagons'])
    primary.click()
    secondary.click()
    expect(pressed).toEqual(['retry', 'leave'])
  })

  it('sends the participant to their browser\'s settings when there is no WebGL, the way back the one action', () => {
    const host = sceneChrome.frame()
    sceneChrome.state(host, { kind: 'error', why: 'webgl', leave: () => undefined })
    const shown = shownState(host)!
    expect(shown.querySelector('h2')?.textContent).toBe('This browser is not giving the journal its 3D')
    expect(shown.querySelector('p')?.textContent).toContain('hardware acceleration')
    expect([...shown.querySelectorAll('button')].map(button => [button.className, button.textContent]))
      .toEqual([['hc-journal-scene-state-primary', 'Back to the hexagons']])
  })

  it('shows one state at a time, and none once asked for none', () => {
    const host = sceneChrome.frame()
    sceneChrome.state(host, { kind: 'empty', leave: () => undefined })
    sceneChrome.state(host, { kind: 'error', why: 'webgl', leave: () => undefined })
    expect(host.querySelectorAll('.hc-journal-scene-state')).toHaveLength(1)
    sceneChrome.state(host, null)
    expect(shownState(host)).toBeNull()
  })

  it('speaks each state in the hive\'s language', () => {
    speak(FRAGMENT.de)
    const host = sceneChrome.frame()
    sceneChrome.state(host, { kind: 'empty', leave: () => undefined })
    const shown = shownState(host)!
    expect(shown.querySelector('h2')?.textContent).toBe('Die Teile des Journals sind noch nicht geladen')
    expect(shown.querySelector('p')?.textContent).toBe(
      'Die Teile, aus denen das Journal gezeichnet wird, sind hier noch nicht geladen. Die Seite neu laden oder journal eingeben, um es erneut zu versuchen.',
    )
    expect(shown.querySelector('button')?.textContent).toBe('Zurück zu den Sechsecken')
  })
})

// ── what is said on the way back ──────────────────────────────────────

describe('what is said on going back with no scene', () => {
  it('names what happened and the words to type next', () => {
    expect(sceneChrome.empty('nothing')).toBe(
      `The journal could not open: its parts have not loaded here yet. Reload the page, or type ${OPEN_JOURNAL_COMMAND} to try again.`,
    )
    expect(sceneChrome.empty('renderer')).toBe(
      `The journal could not be drawn here. Type ${OPEN_JOURNAL_COMMAND} to try again, and reload the page if it happens a second time.`,
    )
    expect(sceneChrome.empty('webgl')).toBe(
      'The journal needs WebGL. Turn on hardware acceleration in the browser\'s settings, or open it in another browser.',
    )
  })
})

// ── helpers ───────────────────────────────────────────────────────────

/** The declarations of the first rule whose selector ends with the one given. */
function rule(sheet: string, selector: string): string {
  const line = sheet.split('\n').find(text => text.slice(0, text.indexOf('{')).trim().endsWith(selector))
  return line ? line.slice(line.indexOf('{') + 1, line.lastIndexOf('}')) : ''
}

/** A look colour as jsdom serialises it. */
function rgb(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

