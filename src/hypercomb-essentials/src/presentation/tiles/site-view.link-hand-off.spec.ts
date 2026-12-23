// site-view.link-hand-off.spec.ts — a site's link to a tile that opens as
// another view hands the tile to that view (cigar journal W1-17).
//
// The Revolucion site's Journal link points at the journal tile, which has no
// page: it opens as the journal. Before, the link read it as a dead end (a tile
// with no page) and the click did nothing. Now, when no reading of the link has
// a page, the first that is a tile opening as another view is asked for with
// `view:open-for-tile`, stamped, wherever that tile stands — inside the site's
// branch or not. The view answers (the journal's lifecycle seam, W1-06), walks
// there and comes up; leaving it lands back on the page, and the website comes
// back as the same session it was: its way out still goes where the site was
// entered from, and its pages read are still there to walk back along.
//
// Pages still win: a link whose reading has a page goes where it went before.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const HOME = 'a1'.padEnd(64, '0')
const ABOUT = 'a2'.padEnd(64, '0')
const CHOICE = 'a3'.padEnd(64, '0')
/** A decoration record: the journal's mark, as `/journal here` writes it. */
const JOURNAL_MARK = 'b1'.padEnd(64, '0')

const LINKS = [
  '<a id="journal" href="/cigar-journal">Journal</a>',
  '<a id="notes" href="notes">Notes</a>',
  '<a id="about" href="about">About</a>',
  '<a id="tree" href="/library">Library</a>',
  '<a id="ghost" href="/nowhere">Nowhere</a>',
  '<a id="choice" href="choice">Choice</a>',
  '<a id="deck" href="/deck">Deck</a>',
  '<a id="warm-only" href="/warm-only">Warm only</a>',
  '<a id="shelf" href="/stacks/shelf">Shelf</a>',
  '<a id="worn" href="/decks/worn">Worn</a>',
  '<a id="quiet" href="/quiet">Quiet</a>',
].join('')
const parts: Record<string, string> = {
  [HOME]: `<main>Home ${LINKS}</main>`,
  [ABOUT]: `<main>About ${LINKS}</main>`,
  [CHOICE]: '<main>A page of its own</main>',
}

/** The tiles, by path. A website page carries its page in the `website` slot. */
const layers: Record<string, Record<string, unknown>> = {
  '': { name: '' },
  'revolucion': { name: 'revolucion', website: [HOME] },
  'revolucion/about': { name: 'about', website: [ABOUT] },
  // Inside the site's branch, no page: opens as the journal by its own mark.
  'revolucion/notes': { name: 'notes' },
  // A page of its own, though it opens as the journal: the page wins.
  'revolucion/choice': { name: 'choice', website: [CHOICE] },
  // The journal tile, top level: OUTSIDE the site's own branch.
  'cigar-journal': { name: 'cigar-journal' },
  'cigar-journal/entry-1': { name: 'entry-1' },
  // Opens as a view that is a way of walking, never handed a tile.
  'library': { name: 'library' },
  // Opens as a view that comes up in place (a deck), never handed a tile.
  'deck': { name: 'deck' },
  // No mark the cold read finds; only the warm index knows what it opens as.
  'warm-only': { name: 'warm-only' },
  // Opens as the journal by its PARENT's default (inherited).
  'stacks': { name: 'stacks' },
  'stacks/shelf': { name: 'shelf' },
  // Wears the journal's mark, under a parent that defaults to an in-place deck.
  'decks': { name: 'decks' },
  'decks/worn': { name: 'worn', decorations: [JOURNAL_MARK] },
  // Wears the journal's mark, but its own default is the hexagons (opted out).
  'quiet': { name: 'quiet', decorations: [JOURNAL_MARK] },
}
/** What each place opens as, its own `view:default` mark (the cold read). */
const marks = vi.hoisted(() => new Map<string, string>([
  ['revolucion', 'website'],
  ['revolucion/notes', 'journal'],
  ['revolucion/choice', 'journal'],
  ['cigar-journal', 'journal'],
  ['library', 'tree'],
  ['deck', 'slides'],
  ['stacks', 'journal'],
  ['decks', 'slides'],
  ['quiet', 'hexagons'],
]))
/** The warm index: the nearest mark among the places it has WARMED, at any
 *  depth. Empty unless a test warms a place. */
const warm = vi.hoisted(() => new Map<string, string>())
vi.mock('../../commands/decoration-kind-index.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../commands/decoration-kind-index.js')>(),
  defaultViewWithinSegments: (segments: readonly string[]): string => {
    for (let depth = segments.length; depth >= 0; depth--) {
      const view = warm.get(segments.slice(0, depth).join('/'))
      if (view) return view
    }
    return ''
  },
}))
vi.mock('../../commands/view-default.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../commands/view-default.js')>(),
  defaultViewAt: async (segments: readonly string[]): Promise<string> => marks.get(segments.join('/')) ?? '',
  defaultViewWithinAt: async (segments: readonly string[]): Promise<string> => {
    for (let depth = segments.length; depth >= 0; depth--) {
      const view = marks.get(segments.slice(0, depth).join('/'))
      if (view) return view
    }
    return ''
  },
}))

let mode = 'hexagons'
let previous = 'hexagons'
let segments: string[] = []

const setMode = vi.fn((next: string) => {
  if (next === mode) return
  previous = mode
  mode = next
  viewMode.dispatchEvent(new CustomEvent('change'))
})
class FakeViewMode extends EventTarget {
  get mode(): string { return mode }
  get previous(): string { return previous }
  setMode = setMode
}
const viewMode = new FakeViewMode()
const explorerReplace = vi.fn((next: readonly string[]) => { segments = [...next]; lineage.dispatchEvent(new CustomEvent('change')) })
class FakeLineage extends EventTarget {
  explorerSegments = (): string[] => segments
  explorerReplace = explorerReplace
}
const lineage = new FakeLineage()
const goRaw = vi.fn((next: readonly string[]) => { segments = [...next]; lineage.dispatchEvent(new CustomEvent('change')) })
const viewBee = { releasingArrival: false, arriveAsHexagons: vi.fn(), holdSurfaceOnce: vi.fn() }
const backs = new Map<string, () => void>()
const blobOf = (html: string) => ({ size: html.length, text: async () => html, arrayBuffer: async () => new TextEncoder().encode(html).buffer, slice: () => ({ text: async () => html.slice(0, 64) }) })

/** The views the hive knows (VisualBeeRegistry descriptors). */
const views: Record<string, { view: string; behavior: string; decorationKind?: string; opensOnTileClick?: boolean }> = {
  website: { view: 'website', behavior: 'render', decorationKind: 'visual:website' },
  journal: { view: 'journal', behavior: 'render', decorationKind: 'visual:journal:scene' },
  tree: { view: 'tree', behavior: 'navigation' },
  // Walks to the tile it is asked for, like the journal.
  document: { view: 'document', behavior: 'render' },
  // Comes up in place over the current layer and walks nowhere.
  slides: { view: 'slides', behavior: 'render', decorationKind: 'visual:slides', opensOnTileClick: true },
}

const registered = new Map<string, unknown>()
const services = new Map<string, unknown>([
  ['@hypercomb.social/ViewMode', viewMode],
  ['@hypercomb.social/Lineage', lineage],
  ['@hypercomb.social/Navigation', { goRaw }],
  ['@hypercomb.social/Store', {
    hypercombRoot: {},
    getResource: async (sig: string) => (sig === JOURNAL_MARK
      ? blobOf(JSON.stringify({ kind: 'visual:journal:scene', payload: { version: 1 } }))
      : parts[sig] !== undefined ? blobOf(parts[sig]!) : null),
  }],
  ['@diamondcoreprocessor.com/HistoryService', {
    sign: async (at: { explorerSegments?: () => readonly string[] }) => (at.explorerSegments?.() ?? []).join('/'),
    currentLayerAt: async (where: string) => layers[where] ?? null,
    getLayerBySig: async () => null,
  }],
  ['@diamondcoreprocessor.com/VisualBeeRegistry', {
    get: (view: string) => views[view],
    byDecorationKind: (kind: string) => Object.values(views).find(bee => bee.decorationKind === kind),
  }],
  ['@diamondcoreprocessor.com/ViewBee', viewBee],
  ['@diamondcoreprocessor.com/BackGesture', { register: (entry: { owner: string; back: () => void }) => { backs.set(entry.owner, entry.back); return () => backs.delete(entry.owner) } }],
])
// jsdom lays nothing out; the page's exit button watches its host's size.
;(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { registered.set(key, value) },
  get: (key: string): unknown => services.get(key) ?? registered.get(key),
  whenReady: () => {},
}

const { EffectBus } = await import('@hypercomb/core')
const { markManyAuthored } = await import('../../sharing/authored-sigs.js')
markManyAuthored([HOME, ABOUT, CHOICE])
await import('./site-view.drone.js')
const drone = registered.get('@diamondcoreprocessor.com/SiteViewDrone') as { pulse(g: string): Promise<void> }
await drone.pulse('')

const settle = async (): Promise<void> => {
  for (let round = 0; round < 6; round++) {
    for (let i = 0; i < 40; i++) await Promise.resolve()
    await new Promise(resolve => setTimeout(resolve, 0))
  }
}
const walkTo = (next: string[]): void => { segments = [...next]; lineage.dispatchEvent(new CustomEvent('change')) }
const host = (): HTMLElement | null => document.getElementById('hc-site-view-host')
/** Click a link on the page that is up, as the reader does. */
const click = async (id: string): Promise<void> => {
  const link = host()?.querySelector<HTMLAnchorElement>(`#${id}`)
  if (!link) throw new Error(`no link #${id} on the page: ${host()?.innerHTML ?? '(no page)'}`)
  link.click()
  await settle()
}
/** Open the site the way a reader does: walk to it, then the website comes up. */
const openSite = async (at: string[]): Promise<void> => {
  walkTo(at)
  setMode('website')
  await settle()
}

const asks: Array<{ view?: string; segments?: string[]; at?: number }> = []
let offAsks: (() => void) | null = null

beforeEach(async () => {
  if (mode !== 'hexagons') setMode('hexagons')
  walkTo([])
  await settle()
  asks.length = 0
  offAsks?.()
  let replay = true
  offAsks = EffectBus.on<{ view?: string; segments?: string[]; at?: number }>('view:open-for-tile', ask => { if (!replay) asks.push(ask) })
  replay = false
  setMode.mockClear()
  explorerReplace.mockClear()
  goRaw.mockClear()
  viewBee.holdSurfaceOnce.mockClear()
})

afterEach(() => {
  offAsks?.()
  offAsks = null
})

describe('a site link to a tile that opens as another view', () => {
  it('a tile OUTSIDE the site\'s own branch: the link asks for it, stamped now, and walks nowhere itself', async () => {
    await openSite(['revolucion'])
    expect(host()?.textContent).toContain('Home')
    const before = Date.now()
    await click('journal')
    expect(asks).toHaveLength(1)
    expect(asks[0]!.view).toBe('journal')
    expect(asks[0]!.segments).toEqual(['cigar-journal'])
    expect(asks[0]!.at).toBeGreaterThanOrEqual(before)
    expect(asks[0]!.at).toBeLessThanOrEqual(Date.now())
    // The view walks there: the site never moved the reader, nor held its surface.
    expect(explorerReplace).not.toHaveBeenCalled()
    expect(segments).toEqual(['revolucion'])
    expect(viewBee.holdSurfaceOnce).not.toHaveBeenCalled()
    expect(mode).toBe('website')
  })

  it('a tile inside the site\'s branch with no page of its own is handed over the same way', async () => {
    await openSite(['revolucion'])
    await click('notes')
    expect(asks.map(ask => [ask.view, ask.segments])).toEqual([['journal', ['revolucion', 'notes']]])
    expect(explorerReplace).not.toHaveBeenCalled()
  })

  it('a page still wins: a tile that has a page is walked to as before, even though it opens as the journal', async () => {
    await openSite(['revolucion'])
    await click('choice')
    expect(asks).toHaveLength(0)
    expect(segments).toEqual(['revolucion', 'choice'])
    expect(host()?.textContent).toContain('A page of its own')
  })

  it('an ordinary page link walks as before and asks nothing', async () => {
    await openSite(['revolucion'])
    await click('about')
    expect(asks).toHaveLength(0)
    expect(segments).toEqual(['revolucion', 'about'])
    expect(host()?.textContent).toContain('About')
  })

  it('a view that is a way of walking is never handed a tile: the link is the dead end it always was', async () => {
    await openSite(['revolucion'])
    await click('tree')
    expect(asks).toHaveLength(0)
    expect(segments).toEqual(['revolucion'])
  })

  it('a view that comes up in place (opensOnTileClick) is never handed a tile: no ask, and the website stays up', async () => {
    await openSite(['revolucion'])
    await click('deck')
    expect(asks).toHaveLength(0)
    expect(mode).toBe('website')
    expect(segments).toEqual(['revolucion'])
    expect(host()?.textContent).toContain('Home')
  })

  it('the tile\'s own mark wins over a warmed ancestor: a tile never visited is asked for as what it opens as', async () => {
    // The hive's root is warm as a view that could be handed a tile, while the
    // journal tile's own mark is cold (the reader never stood there).
    warm.set('', 'document')
    try {
      await openSite(['revolucion'])
      await click('journal')
      expect(asks.map(ask => [ask.view, ask.segments])).toEqual([['journal', ['cigar-journal']]])
    } finally {
      warm.clear()
    }
  })

  it('an inherited default is read cold first: a nearer cold mark beats a warmed one further up', async () => {
    // /stacks opens as the journal (cold, never visited); the root is warm as
    // another view that could be handed a tile. The shelf inherits the nearer.
    warm.set('', 'document')
    try {
      await openSite(['revolucion'])
      await click('shelf')
      expect(asks.map(ask => [ask.view, ask.segments])).toEqual([['journal', ['stacks', 'shelf']]])
    } finally {
      warm.clear()
    }
  })

  it('a tile wearing the journal\'s mark (`/journal here`) is handed to the journal, over an in-place default above it', async () => {
    await openSite(['revolucion'])
    await click('worn')
    expect(asks.map(ask => [ask.view, ask.segments])).toEqual([['journal', ['decks', 'worn']]])
    expect(mode).toBe('website')
  })

  it('a tile whose own default is the hexagons is not handed over, whatever mark it wears', async () => {
    await openSite(['revolucion'])
    await click('quiet')
    expect(asks).toHaveLength(0)
    expect(mode).toBe('website')
  })

  it('a tile the cold read finds no mark for is asked for as the warm index has it', async () => {
    warm.set('warm-only', 'journal')
    try {
      await openSite(['revolucion'])
      await click('warm-only')
      expect(asks.map(ask => [ask.view, ask.segments])).toEqual([['journal', ['warm-only']]])
    } finally {
      warm.clear()
    }
  })

  it('a tile that is not there (or not read yet) is never handed over: the link goes the way it always went', async () => {
    await openSite(['revolucion'])
    await click('ghost')
    expect(asks).toHaveLength(0)
    // An unresolved read is never blocked (#navigate): the literal reading.
    expect(segments).toEqual(['nowhere'])
  })
})

describe('through the journal\'s own answer (its lifecycle seam)', () => {
  type Lifecycle = typeof import('../../revolucionstyle.com/decor/scene/seams/lifecycle.js')['sceneLifecycle']
  let lifecycle: Lifecycle
  let unbind: (() => void) | null = null

  // The scene binds its seam once, as it does in the hive. The bus replays its
  // last ask to a new listener, and a fresh stamped one is answered (the ask
  // that woke the scene): the asks above are not that, so one that names no
  // view is the last word before the seam listens.
  beforeAll(async () => {
    EffectBus.emit('view:open-for-tile', { view: '', segments: [] })
    lifecycle = (await import('../../revolucionstyle.com/decor/scene/seams/lifecycle.js')).sceneLifecycle
    unbind = lifecycle.bind({ change: () => {}, escape: () => {} })
  })
  afterAll(() => {
    unbind?.()
    unbind = null
  })
  afterEach(() => {
    if (mode !== 'hexagons') setMode('hexagons')
  })

  it('opens the journal on its tile, and leaving lands back on the page the link was on, in the website', async () => {
    await openSite(['revolucion'])
    await click('about')
    await click('journal')
    expect(mode).toBe('journal')
    expect(segments).toEqual(['cigar-journal'])
    expect(host()).toBeNull()

    lifecycle.close()
    await settle()
    expect(mode).toBe('website')
    expect(segments).toEqual(['revolucion', 'about'])
    expect(host()?.textContent).toContain('About')
  })

  it('the website comes back as the same session: back walks the pages read before the link, then leaves the way the site was entered', async () => {
    walkTo(['family'])                         // where the reader stood
    walkTo(['revolucion'])
    setMode('website')
    EffectBus.emit('view:arrival', { segments: ['revolucion'], view: 'website' })   // the site opened as they arrived
    await settle()
    await click('about')
    await click('journal')
    expect(mode).toBe('journal')
    lifecycle.close()
    await settle()
    expect(segments).toEqual(['revolucion', 'about'])

    // Back: the page read before the link, not the journal tile.
    backs.get('site-view')?.()
    await settle()
    expect(mode).toBe('website')
    expect(segments).toEqual(['revolucion'])
    // Back again at the entry: out, to where the site was entered from.
    backs.get('site-view')?.()
    await settle()
    expect(mode).toBe('hexagons')
    expect(segments).toEqual(['family'])
  })

  it('the exit from the website after the return still goes back where the site was opened, not to the journal tile', async () => {
    await openSite(['revolucion'])
    await click('journal')
    lifecycle.close()
    await settle()
    expect(mode).toBe('website')
    setMode('hexagons')                         // the exit button / Escape
    await settle()
    expect(segments).toEqual(['revolucion'])
  })

  it('a journal left somewhere else does not bring an old site session back later', async () => {
    await openSite(['revolucion'])
    await click('journal')
    expect(mode).toBe('journal')
    walkTo(['cigar-journal', 'entry-1'])       // into an entry
    lifecycle.close()                          // out from there: stays put
    await settle()
    expect(mode).toBe('hexagons')
    expect(segments).toEqual(['cigar-journal', 'entry-1'])
    walkTo(['cigar-journal'])                  // a walk on the hexagons
    setMode('website')                         // a website toggled on here
    await settle()
    setMode('hexagons')                        // and off again
    await settle()
    expect(segments).toEqual(['cigar-journal'])
  })
})
