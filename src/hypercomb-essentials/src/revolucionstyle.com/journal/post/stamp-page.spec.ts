// revolucionstyle.com/journal/post/stamp-page.spec.ts
//
// THE STAMP WHEREVER SOMETHING IS POSTED (W3-R17). The flat page, the wall and
// the phone's post page set out the same stamp (stamp-page.ts) and none keeps
// a post control or a wax mark of its own. These cases hold:
//   - the stamp drawn on a page: its first press turns the card up, the card
//     is a group of radio tokens, the wax lies on the token where the entry
//     is posted and, pressed, takes it back; Escape turns the card down and
//     gives the focus back to the stamp; a stamp that cannot be pressed now
//     says so and asks nothing; the arrow keys walk the tokens;
//   - the stamp's own press on the bus (stamp-page-press.ts), answered by the
//     room's own seam (scene/seams/post-press.ts) with every means stood in
//     for: open, choose who can read it, press, the wax lands; the wax takes
//     it back; a press nobody hears says so and changes nothing;
//   - the flat page sets it out at the sheet's foot on an entry it can change,
//     telling the seam which entry it stands at; a reader gets none;
//   - the wall sets it out in its head when it is opened on an entry of the
//     participant's own, and none for a reader or a tile with no entry;
//   - the post fragment says the stamp's words in every language;
//   - no colour is written in the stamp's page files.
// Nothing here reaches a host.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { stampEnglish } from '../../decor/artifacts/stamp/stamp-words.js'
import { scenePostPress, type PostPressIo } from '../../decor/scene/seams/post-press.js'
import type { EntryKept, EntryRead } from '../entry/journal-store.js'
import { FlatJournalMount } from '../flat/flat-journal-mount.js'
import { flatEnglish } from '../flat/flat-journal-words.js'
import { JournalWallMount } from '../wall/wall-mount.js'
import { sourcesState } from '../../../pools/pool-sources.js'
import { STAMP_PAGE_CLASS, STAMP_PAGE_CSS, stampPage, type StampPageActions, type StampPageView } from './stamp-page.js'
import { pageStamp, type StampBus } from './stamp-page-press.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const ENTRY = ['cigar-journal', 'padron-1964-2026-12-11-a1b2c3']
const ENTRY_SIG = 'e'.repeat(64)

const flush = async (): Promise<void> => { for (let turn = 0; turn < 6; turn++) await new Promise(done => setTimeout(done, 0)) }

/** A seam standing in for the room's: told which entry, it says how that entry stands (posted nowhere), as the seam does. */
const standing = () => vi.fn(async (at: readonly string[]) => { EffectBus.emit('journal:stamp:news', { posted: null, entry: at.join('/') }) })

afterEach(() => {
  scenePostPress.using(null)
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

// ── the stamp drawn on a page ────────────────────────────────────────────

const VIEW: StampPageView = {
  stage: 'shut',
  title: 'Who can read this',
  lines: [
    { key: 'me', label: 'Only me', chosen: true, open: true, posted: false },
    { key: 'circle', label: 'This room', chosen: false, open: false, posted: false },
    { key: 'published', label: 'Everyone', chosen: false, open: true, posted: false },
  ],
  sentence: 'Only you can read this.',
  others: '',
  status: 'Press the stamp to choose who can read this.',
  alert: false,
  stays: '',
  stands: '',
  act: 'Turn the card over',
  take: 'Take it back',
  fold: 'Turn the card down',
  ready: true,
}

const drawn = (over: Partial<StampPageView> = {}) => {
  const actions = { stamp: vi.fn(), choose: vi.fn(), take: vi.fn(), fold: vi.fn() } satisfies StampPageActions
  const page = stampPage(actions)
  document.body.append(page.element)
  page.update({ ...VIEW, ...over })
  const root = page.element
  const press = root.querySelector<HTMLButtonElement>('.hc-jstamp-press')!
  const card = root.querySelector<HTMLElement>('.hc-jstamp-card')!
  return { page, actions, root, press, card }
}

describe('the stamp drawn on a page', () => {
  it('stands with its card turned down: the stamp says what a press does, and its card is not shown', () => {
    const { root, press, card, actions } = drawn()
    expect(root.classList.contains(STAMP_PAGE_CLASS)).toBe(true)
    expect(press.getAttribute('aria-label')).toBe('Turn the card over')
    expect(press.getAttribute('aria-expanded')).toBe('false')
    expect(press.getAttribute('aria-controls')).toBe(card.id)
    expect(card.hidden).toBe(true)
    expect(root.querySelector('[role="status"]')!.textContent).toBe('Press the stamp to choose who can read this.')
    press.click()
    expect(actions.stamp).toHaveBeenCalledTimes(1)
  })

  it('turns the card up as a group of radio tokens: the chosen one checked, one not open still pressed so the card can say why', () => {
    const { root, card, actions, press } = drawn({ stage: 'open', act: 'Post' })
    expect(card.hidden).toBe(false)
    expect(press.getAttribute('aria-expanded')).toBe('true')
    const group = card.querySelector('[role="radiogroup"]')!
    const tokens = [...group.querySelectorAll<HTMLElement>('[role="radio"]')]
    expect(tokens.map(one => one.textContent)).toEqual(['Only me', 'This room', 'Everyone'])
    expect(tokens.map(one => one.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
    expect(tokens[1]!.getAttribute('aria-disabled')).toBe('true')
    expect(card.querySelector('h3')!.textContent).toBe('Who can read this')
    tokens[2]!.click()
    tokens[1]!.click()
    expect(actions.choose.mock.calls).toEqual([['published'], ['circle']])
    // No seal while nothing is posted.
    expect(root.querySelector('.hc-jstamp-seal')).toBeNull()
  })

  it('lays the wax on the token where the entry is posted; pressed, it takes it back, never while a press is carried out', () => {
    const lines = VIEW.lines.map(line => line.key === 'published' ? { ...line, posted: true } : line)
    const { root, actions, page } = drawn({ stage: 'open', lines })
    const seal = root.querySelector<HTMLButtonElement>('[data-key="stamp-seal-published"]')!
    expect(seal).not.toBeNull()
    expect(seal.getAttribute('aria-label')).toBe('Take it back')
    // The wax part's own mark, never a drawn dot of the page's.
    expect(seal.querySelector('.hc-journal-wax')).not.toBeNull()
    seal.click()
    expect(actions.take).toHaveBeenCalledTimes(1)
    page.update({ ...VIEW, stage: 'pressing', lines, ready: false })
    const busy = root.querySelector<HTMLButtonElement>('[data-key="stamp-seal-published"]')!
    expect(busy.getAttribute('aria-disabled')).toBe('true')
    busy.click()
    page.update({ ...VIEW, stage: 'open', lines, takeable: false })
    root.querySelector<HTMLButtonElement>('[data-key="stamp-seal-published"]')!.click()
    expect(actions.take).toHaveBeenCalledTimes(1)
  })

  it('a stamp that cannot be pressed now says so and asks nothing', () => {
    const { press, actions } = drawn({ stage: 'open', ready: false })
    expect(press.getAttribute('aria-disabled')).toBe('true')
    press.click()
    expect(actions.stamp).not.toHaveBeenCalled()
  })

  it('Escape turns the card down and gives the focus back to the stamp; the page behind does not hear it', () => {
    const { root, actions, press } = drawn({ stage: 'open' })
    const behind = vi.fn()
    document.body.addEventListener('keydown', behind)
    const token = root.querySelector<HTMLElement>('[role="radio"]')!
    token.focus()
    token.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(actions.fold).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(press)
    expect(behind).not.toHaveBeenCalled()
    document.body.removeEventListener('keydown', behind)
  })

  it('Escape with the card down is the page\'s own', () => {
    const { actions, press } = drawn()
    const behind = vi.fn()
    document.body.addEventListener('keydown', behind)
    press.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    expect(actions.fold).not.toHaveBeenCalled()
    expect(behind).toHaveBeenCalledTimes(1)
    document.body.removeEventListener('keydown', behind)
  })

  it('the arrow keys walk the tokens, as a group of radios does', () => {
    const { root } = drawn({ stage: 'open' })
    const tokens = [...root.querySelectorAll<HTMLElement>('[role="radio"]')]
    tokens[0]!.focus()
    tokens[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(tokens[1])
    tokens[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }))
    expect(document.activeElement).toBe(tokens[0])
  })

  it('wears the lit eyelet only on the chosen token, so the dot and the foil say the same thing in every state', () => {
    const { root, page } = drawn({ stage: 'open' })
    const marks = (): (string | undefined)[] => [...root.querySelectorAll<HTMLElement>('[role="radio"]')].map(one => one.dataset['mark'])
    expect(marks()).toEqual(['eyelet', 'hole', 'hole'])
    // Posted at Everyone, Everyone chosen: the wax and the eyelet both lie there, never on Only me.
    const lines = VIEW.lines.map(line => ({ ...line, chosen: line.key === 'published', posted: line.key === 'published' }))
    page.update({ ...VIEW, stage: 'open', lines })
    expect(marks()).toEqual(['hole', 'hole', 'eyelet'])
    expect(root.querySelector('[data-reach="published"] .hc-jstamp-seal')).not.toBeNull()
  })

  it('wears the stamp artifact\'s still as its face once handed one, and its drawn stand-in until then', () => {
    const { root, page, press } = drawn()
    expect(root.hasAttribute('data-face')).toBe(false)
    expect(press.querySelector('.hc-jstamp-knob')).not.toBeNull()
    page.face('blob:stamp-still')
    const face = press.querySelector<HTMLImageElement>('img.hc-jstamp-face')!
    expect(face.getAttribute('src')).toBe('blob:stamp-still')
    expect(face.alt).toBe('')
    expect(root.hasAttribute('data-face')).toBe(true)
    // The press is still the button, with its words: the picture is only its face.
    expect(press.getAttribute('aria-label')).toBe('Turn the card over')
    page.face(null)
    expect(press.querySelector('img')).toBeNull()
    expect(root.hasAttribute('data-face')).toBe(false)
  })

  it('names what it posts where the page says so, and turns its card up as a layer where the page asks', () => {
    const actions = { stamp: vi.fn(), choose: vi.fn(), take: vi.fn(), fold: vi.fn() } satisfies StampPageActions
    const page = stampPage(actions, document, { float: true })
    document.body.append(page.element)
    page.update({ ...VIEW, about: 'Your smoke of Padrón 1964 Torpedo, Dec 18, 2026' })
    expect(page.element.hasAttribute('data-float')).toBe(true)
    expect(page.element.querySelector('.hc-jstamp-about')!.textContent).toBe('Your smoke of Padrón 1964 Torpedo, Dec 18, 2026')
    page.update({ ...VIEW })
    expect(page.element.querySelector<HTMLElement>('.hc-jstamp-about')!.hidden).toBe(true)
    page.dispose()
  })

  it('draws the dog-ear as the card\'s own corner turned over: cut from the card, folded in its back stock with a crease', () => {
    const corner = STAMP_PAGE_CSS.slice(STAMP_PAGE_CSS.indexOf('.hc-jstamp-card{'))
    expect(corner).toMatch(/clip-path:polygon\(/)
    const flap = STAMP_PAGE_CSS.slice(STAMP_PAGE_CSS.indexOf('.hc-jstamp-fold::before{'))
    // Never the ground colour painted into the corner: the page behind shows through the cut.
    expect(flap.slice(0, flap.indexOf('}'))).not.toMatch(/--hc-journal-ground|ground\)/)
    expect(flap.slice(0, flap.indexOf('}'))).toMatch(/linear-gradient\(to bottom left/)
  })

  it('an alert is never colour alone: the sign stands beside it', () => {
    const { root } = drawn({ stage: 'open', status: 'Nothing changed.', alert: true })
    expect(root.querySelector('[role="status"] svg')).not.toBeNull()
  })
})

// ── the stamp's own press, answered by the room's seam ───────────────────

/** A hive the seam works with, as the seam's own spec stands one in. */
class Hive {
  lit = false
  readonly calls: string[] = []
  io(): PostPressIo {
    return {
      visitor: async () => false,
      lit: async () => this.lit,
      light: async (_route, on) => { this.calls.push(on ? 'light' : 'unlight'); this.lit = on; return true },
      publish: async () => { this.calls.push('publish'); return { ok: true, pools: [{ meaning: 'journal:entry', count: this.lit ? 1 : 0 }] } },
      row: async () => ({ ok: true, sig: 'r'.repeat(64), journal: 'j'.repeat(64) }),
      circle: async () => ({ joined: false }),
      inCircle: async () => false,
      share: async () => false,
      wall: async () => ({ others: 0, pile: null }),
      holds: async () => null,
      nameCigar: async () => undefined,
      answers: async () => undefined,
    }
  }
}

const reachToken = (root: HTMLElement, reach: string): HTMLElement => root.querySelector<HTMLElement>(`[data-key="stamp-reach-${reach}"]`)!

describe('the stamp\'s own press, from a page', () => {
  it('posts the entry: the card turned up, who can read it chosen, pressed, and the wax lands where it went; the wax takes it back', async () => {
    const hive = new Hive()
    scenePostPress.using(hive.io())
    const stamp = pageStamp({ name: 'spec', say: stampEnglish })
    document.body.append(stamp.element)
    await scenePostPress.stand(ENTRY)
    await flush()
    expect(stamp.state.entry).toBe(ENTRY.join('/'))
    const press = stamp.element.querySelector<HTMLButtonElement>('.hc-jstamp-press')!
    press.click()
    expect(stamp.state.stage).toBe('open')
    // Every entry starts where only its writer reads it.
    expect(reachToken(stamp.element, 'me').getAttribute('aria-checked')).toBe('true')
    reachToken(stamp.element, 'published').click()
    expect(stamp.state.reach).toBe('published')
    press.click()
    await vi.waitFor(() => expect(stamp.state.posted).toBe('published'), { timeout: 2000, interval: 5 })
    expect(stamp.state.stage).toBe('open')
    expect(hive.lit).toBe(true)
    expect(hive.calls).toEqual(['light', 'publish'])
    const seal = stamp.element.querySelector<HTMLButtonElement>('[data-key="stamp-seal-published"]')!
    expect(seal).not.toBeNull()
    seal.click()
    await vi.waitFor(() => expect(stamp.state.posted).toBeNull(), { timeout: 2000, interval: 5 })
    expect(hive.lit).toBe(false)
    expect(stamp.element.querySelector('.hc-jstamp-seal')).toBeNull()
    await scenePostPress.settled()
    stamp.dispose()
  })

  it('a press nobody hears says so, and changes nothing', () => {
    const sent: unknown[] = []
    const bus: StampBus = { emitTransient: (_effect, payload) => { sent.push(payload) }, on: () => () => undefined, listens: () => false }
    const stamp = pageStamp({ name: 'spec', bus, say: stampEnglish })
    document.body.append(stamp.element)
    const press = stamp.element.querySelector<HTMLButtonElement>('.hc-jstamp-press')!
    press.click()
    reachToken(stamp.element, 'published').click()
    press.click()
    expect(stamp.state.why).toBe('unheard')
    expect(stamp.state.posted).toBeNull()
    // Only the card's turning up was said; no post.
    expect(sent.map(one => (one as { kind: string }).kind)).toEqual(['open'])
    expect(stamp.element.textContent).toContain(stampEnglish('journal.stamp.unheard'))
    stamp.dispose()
  })

  it('taken down, it hears nothing more and leaves the page', () => {
    const stop = vi.fn()
    const bus: StampBus = { emitTransient: () => undefined, on: () => stop, listens: () => true }
    const stamp = pageStamp({ name: 'spec', bus })
    document.body.append(stamp.element)
    stamp.dispose()
    expect(stop).toHaveBeenCalledTimes(1)
    expect(stamp.element.isConnected).toBe(false)
  })
})

// ── the flat page ────────────────────────────────────────────────────────

const flatMount = (over: { readOnly?: boolean; read?: EntryRead } = {}) => {
  const read = vi.fn(async (): Promise<EntryRead> =>
    over.read ?? ({ from: 'journal', sig: ENTRY_SIG, journal: { when: 1, salt: 's'.repeat(32), sig: ENTRY_SIG }, text: 'Even burn.', wordsHeld: true } as unknown as EntryRead))
  const stand = standing()
  const mount = new FlatJournalMount({
    store: () => ({ read, keep: async () => ({ ok: false, unkept: 'hive' }) as EntryKept }),
    registry: () => ({ names: () => [], has: () => false, roleOf: () => undefined, load: async () => [] }) as never,
    resolve: { words: async () => [], bring: async () => [] },
    choices: { answers: async () => [], offer: () => ({ close: () => undefined }) },
    catalog: () => undefined,
    ratingWords: async () => [],
    readOnly: () => over.readOnly === true,
    say: flatEnglish,
    locale: () => 'en',
    post: { stand },
    stamp: made => pageStamp({ ...made, name: 'flat', say: stampEnglish }),
  })
  return { mount, stand }
}

describe('the flat page', () => {
  it('sets the stamp out at the sheet\'s foot on an entry it can change, telling the seam which entry it stands at', async () => {
    const { mount, stand } = flatMount()
    mount.open(ENTRY)
    await flush()
    const at = mount.page!.element.querySelector('.hc-jflat-stamp')!
    expect(at).not.toBeNull()
    expect(at.querySelector(`.${STAMP_PAGE_CLASS}`)).not.toBeNull()
    expect(stand).toHaveBeenCalledWith(ENTRY)
    // The page's own line is said before the stamp's.
    const statuses = [...mount.page!.element.querySelectorAll('[role="status"]')]
    expect(statuses.at(-1)!.closest(`.${STAMP_PAGE_CLASS}`)).not.toBeNull()
    // Read again on the same tile, the same stamp stands: its card keeps where it was.
    const stamp = at.querySelector(`.${STAMP_PAGE_CLASS}`)
    mount.open(ENTRY)
    await flush()
    expect(mount.page!.element.querySelector(`.${STAMP_PAGE_CLASS}`)).toBe(stamp)
    expect(stand).toHaveBeenCalledTimes(1)
    mount.close()
    expect(stamp!.isConnected).toBe(false)
  })

  it('offers a reader no stamp', async () => {
    const { mount, stand } = flatMount({ readOnly: true })
    mount.open(ENTRY)
    await flush()
    expect(mount.page!.element.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    expect(stand).not.toHaveBeenCalled()
    mount.close()
  })

  it('sets out no stamp where the tile holds no entry', async () => {
    const { mount, stand } = flatMount({ read: { from: 'none' } as EntryRead })
    mount.open(ENTRY)
    await flush()
    expect(mount.page!.element.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    expect(stand).not.toHaveBeenCalled()
    mount.close()
  })
})

// ── the wall ─────────────────────────────────────────────────────────────

const wallMount = (over: { readOnly?: boolean; entry?: boolean } = {}) => {
  const stand = standing()
  const entry = vi.fn(async (_segments: readonly string[]) => over.entry !== false)
  const mount = new JournalWallMount({
    say: key => key,
    readOnly: () => over.readOnly === true,
    sources: async () => sourcesState([], [], ''),
    read: async () => ({ cards: [], pools: 0 }),
    entry,
    post: { stand },
    stamp: made => pageStamp({ ...made, name: 'wall', say: stampEnglish }),
  })
  return { mount, stand, entry }
}

describe('the wall', () => {
  it('sets the stamp out in its head when it is opened on an entry of the participant\'s own', async () => {
    const { mount, stand } = wallMount()
    mount.open(ENTRY)
    await flush()
    const posting = document.querySelector<HTMLElement>('.hc-journal-wall-posting')!
    expect(posting.hidden).toBe(false)
    const stamp = posting.querySelector(`.${STAMP_PAGE_CLASS}`)
    expect(stamp).not.toBeNull()
    expect(stand).toHaveBeenCalledWith(ENTRY)
    mount.close()
    expect(stamp!.isConnected).toBe(false)
    EffectBus.clear()
  })

  it('offers a reader no stamp, nor a tile with no entry of the participant\'s', async () => {
    const reader = wallMount({ readOnly: true })
    reader.mount.open(ENTRY)
    await flush()
    expect(document.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    expect(reader.entry).not.toHaveBeenCalled()
    reader.mount.close()
    const none = wallMount({ entry: false })
    none.mount.open(ENTRY)
    await flush()
    expect(document.querySelector(`.${STAMP_PAGE_CLASS}`)).toBeNull()
    expect(document.querySelector<HTMLElement>('.hc-journal-wall-posting')!.hidden).toBe(true)
    expect(none.stand).not.toHaveBeenCalled()
    none.mount.close()
    EffectBus.clear()
  })
})

// ── words and colour ─────────────────────────────────────────────────────

describe('the stamp\'s words on the post page', () => {
  it('are said in every language the post fragment speaks, each in its own words', () => {
    const words = JSON.parse(readFileSync(join(HERE, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>
    const keys = ['title', 'turn', 'fold', 'open', 'post', 'change', 'posted', 'stands'].map(key => `journal.post.stamp.${key}`)
    expect(Object.keys(words)).toHaveLength(14)
    for (const [locale, said] of Object.entries(words)) {
      for (const key of keys) {
        expect(said[key], `${locale} ${key}`).toBeTruthy()
        if (locale !== 'en') expect(said[key], `${locale} ${key}`).not.toBe(words['en']![key])
      }
    }
  })
})

describe('colour', () => {
  it('is never written in the stamp\'s page files: every colour comes from the look', () => {
    for (const file of ['stamp-page.ts', 'stamp-page-press.ts']) {
      const source = readFileSync(join(HERE, file), 'utf8')
      expect(source, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(/)
    }
  })
})
