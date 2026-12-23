// site-manage.face.spec.ts — a managed site door shows the card tile's own
// view as its face (the cigar journal build, W2-27).
//
// When the replica (the page's own tile at /<lineage>) carries a `view:default`
// mark, the door asks for that view the way every way in asks
// (`view:open-for-tile`, stamped), the card's frame stands aside while the view
// is up, and leaving the view runs the card again with the view offered back
// in the bar by its own name. A view that never comes up leaves the card.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sig = (ch: string): string => ch.repeat(64)

const hive = vi.hoisted(() => ({
  bytes: new Map<string, string>(),
  face: '' as string,
  faceReads: [] as string[][],
  mode: 'hexagons',
  stateLayer: true,
  layer: null as unknown,
  coldMarks: new Map<string, string>(),
  coldReads: [] as string[][],
  // The views the shell knows, by token: the name each gives itself.
  known: new Map<string, { labelKey?: string; behavior?: string }>(),
  // The person's language: a key the catalog lacks echoes back.
  words: new Map<string, string>(),
  services: {} as Record<string, unknown>,
}))

vi.hoisted(() => {
  // The runtime's ViewMode: an EventTarget whose `mode` is read live.
  const viewMode = Object.defineProperty(new EventTarget(), 'mode', { get: () => hive.mode })
  const views = Object.assign(new EventTarget(), { get: (view: string) => hive.known.get(view) })
  const services: Record<string, unknown> = hive.services = {
    '@diamondcoreprocessor.com/VisualBeeRegistry': views,
    '@hypercomb.social/I18n': { t: (key: string) => hive.words.get(key) ?? key },
    '@hypercomb.social/Store': {
      getResource: async (s: string) => (hive.bytes.has(s) ? new (globalThis as unknown as { NodeBlob: typeof Blob }).NodeBlob([hive.bytes.get(s)!]) : null),
      getResourceResolvedLocal: async () => null,
    },
    '@diamondcoreprocessor.com/ModeRegistry': { enter: () => { /* noop */ }, exit: () => { /* noop */ } },
    '@diamondcoreprocessor.com/BackGesture': { register: () => () => { /* noop */ } },
    '@hypercomb.social/ViewMode': viewMode,
    // The replica's services: present, so the door reads where the tile stands.
    '@diamondcoreprocessor.com/HistoryService': { sign: async () => 'loc' },
    '@diamondcoreprocessor.com/SwarmAdoptDrone': {},
    '@diamondcoreprocessor.com/ContentBrokerDrone': {},
    '@hypercomb.social/Lineage': {},
  }
  ;(globalThis as unknown as { __faceViewMode: unknown }).__faceViewMode = viewMode
  ;(globalThis as unknown as { __faceViews: unknown }).__faceViews = views
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: () => { /* noop */ },
    get: (key: string) => services[key],
    has: (key: string) => key in services,
    list: () => Object.keys(services),
    whenReady: () => { /* noop */ },
  }
})
;(globalThis as unknown as { NodeBlob: unknown }).NodeBlob = (await import('node:buffer')).Blob

// The replica is the page's own tile: the door reads its state, never a hive.
vi.mock('./site-replica.js', async (actual) => ({
  ...(await actual<typeof import('./site-replica.js')>()),
  reconcile: async () => ({ kind: 'current' }),
  readState: async () => (hive.stateLayer
    ? { loc: 'loc', marker: null, layer: hive.layer, sig: '9'.repeat(64), unpublished: false, newer: false }
    : { loc: 'loc', marker: null, layer: null, sig: null, unpublished: false, newer: false }),
}))
// The tile's marks, read cold: the decorations at exactly the route asked.
vi.mock('../commands/view-default.js', () => ({
  defaultViewAt: async (route: readonly string[]) => {
    hive.coldReads.push([...route])
    return hive.coldMarks.get(route.join('/')) ?? ''
  },
}))
// The revisions panel reads a hive of its own; it is not what this spec is about.
vi.mock('./site-revisions.view.js', () => ({
  SiteRevisionsPanel: class {
    element = document.createElement('div')
    open = false
    state = null
    toggle(): void { /* noop */ }
    async refresh(): Promise<void> { /* noop */ }
  },
  revisionButtonWords: () => '',
  siteChatConvoId: async () => 'convo',
}))

const { EffectBus } = await import('@hypercomb/core')
const { SiteManageElement, SITE_MANAGE_SURFACE, FACE_WAIT_MS, doorFace } = await import('./site-manage.view.js')
if (!customElements.get(SITE_MANAGE_SURFACE)) customElements.define(SITE_MANAGE_SURFACE, SiteManageElement)

const viewMode = (globalThis as unknown as { __faceViewMode: EventTarget }).__faceViewMode
const views = (globalThis as unknown as { __faceViews: EventTarget }).__faceViews
const setMode = (mode: string): void => { hive.mode = mode; viewMode.dispatchEvent(new Event('change')) }

const HEAD = sig('1'), PAGE_RECORD = sig('2'), PAGE = sig('a')
const VIEW_MODE_KEY = '@hypercomb.social/ViewMode'
const ownViewMode = hive.services[VIEW_MODE_KEY]

const record = (value: unknown): HTMLScriptElement => {
  const script = document.createElement('script')
  script.id = 'hc-manage'
  script.type = 'application/json'
  script.textContent = JSON.stringify(value)
  document.head.appendChild(script)
  return script
}
const settle = async (): Promise<void> => { for (let i = 0; i < 40; i++) await new Promise(r => setTimeout(r, 0)) }

let element: InstanceType<typeof SiteManageElement>
let script: HTMLScriptElement | null = null
let asks: Array<{ view?: unknown; segments?: unknown; at?: unknown }> = []
let offAsk: (() => void) | null = null
const read = doorFace.read

beforeEach(() => {
  hive.bytes.clear()
  hive.bytes.set(HEAD, JSON.stringify({ name: 'cigar-journal', decorations: [PAGE_RECORD] }))
  hive.bytes.set(PAGE_RECORD, JSON.stringify({ kind: 'visual:website:page', payload: { htmlSig: PAGE } }))
  hive.bytes.set(PAGE, '<!doctype html><html><head></head><body><p>the card</p></body></html>')
  hive.mode = 'hexagons'
  hive.face = 'journal'
  hive.stateLayer = true
  hive.layer = JSON.parse(hive.bytes.get(HEAD)!)
  hive.faceReads = []
  hive.known.clear()
  hive.known.set('journal', { labelKey: 'view.journal', behavior: 'render' })
  hive.known.set('tree', { labelKey: 'view.tree', behavior: 'render' })
  hive.known.set('square-tile-view', { labelKey: 'view.squareTileView' })
  hive.words.clear()
  hive.words.set('view.journal', 'Journal')
  hive.words.set('view.squareTileView', 'Square tiles')
  hive.services[VIEW_MODE_KEY] = ownViewMode
  EffectBus.clear()
  asks = []
  offAsk = EffectBus.on<{ view?: unknown; segments?: unknown; at?: unknown }>('view:open-for-tile', ask => { if (ask) asks.push(ask) })
  doorFace.read = async (route: readonly string[]) => { hive.faceReads.push([...route]); return hive.face }
  script = record({ lineage: 'cigar-journal', title: 'Cigar journal', head: HEAD })
})
afterEach(() => {
  vi.useRealTimers()
  element?.remove()
  script?.remove()
  script = null
  offAsk?.()
  doorFace.read = read
  hive.services[VIEW_MODE_KEY] = ownViewMode
})

const mount = async (): Promise<void> => {
  element = document.createElement(SITE_MANAGE_SURFACE) as InstanceType<typeof SiteManageElement>
  document.body.appendChild(element)
  await settle()
}
const frame = (): HTMLIFrameElement => element.querySelector('iframe.sm-frame') as HTMLIFrameElement
const faceButton = (): HTMLButtonElement => element.querySelector('.sm-face') as HTMLButtonElement
const root = (): HTMLElement => element.querySelector('.sm') as HTMLElement

// Each case mounts the door and lets its reads settle; under a loaded test
// run that alone can pass five seconds, so the cases get room.
describe('a managed door shows the card tile’s own view as its face', { timeout: 20_000 }, () => {
  it('asks for the face once the tile is the page’s own, the way every way in asks', async () => {
    await mount()
    expect(hive.faceReads).toEqual([['cigar-journal']])
    expect(asks).toHaveLength(1)
    expect(asks[0]).toMatchObject({ view: 'journal', segments: ['cigar-journal'] })
    // Stamped: the runtime wakes a sleeping view for it, and the bus's replay is answered once.
    expect(typeof asks[0]!.at).toBe('number')
    // While the ask waits, the card keeps running: never a blank page under the bar.
    expect(root().dataset['face']).toBe('asked')
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(true)
  })

  it('puts the card aside only once the face is up, and the bar steps to the bottom edge', async () => {
    await mount()
    expect(frame().hidden).toBe(false)
    setMode('journal')
    expect(root().dataset['face']).toBe('up')
    expect(frame().hidden).toBe(true)
    expect(faceButton().hidden).toBe(true)
    const style = document.getElementById('hc-site-manage-style')?.textContent ?? ''
    expect(style).toMatch(/\.sm\[data-face="up"\] \.sm-bar \{\s*top: auto; bottom: 0;/)
  })

  it('a view the face hands on to keeps the card aside, until the hexagons come back', async () => {
    await mount()
    setMode('journal')
    // The journal opens its tree: still inside the face, which still holds Back.
    setMode('tree')
    await settle()
    expect(root().dataset['face']).toBe('up')
    expect(frame().hidden).toBe(true)
    expect(faceButton().hidden).toBe(true)
    // The way back ends at the hexagons: only then does the card run again.
    setMode('hexagons')
    await settle()
    expect(root().dataset['face']).toBe('')
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(false)
  })

  it('a view up before the face came up is not the face’s session', async () => {
    hive.mode = 'tree'
    await mount()
    expect(asks).toHaveLength(1)
    expect(root().dataset['face']).toBe('asked')
    expect(frame().hidden).toBe(false)
  })

  it('never traps: leaving the face runs the card again and offers the face back by its own name', async () => {
    await mount()
    setMode('journal')
    setMode('hexagons')
    await settle()
    expect(root().dataset['face']).toBe('')
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(false)
    // The name the view gives itself (its registered labelKey), in the person's language.
    expect(faceButton().textContent).toBe('Journal')
    // A marker landing at the card does not ask again: the owner put it down.
    EffectBus.emit('history:marker-wrote', { lineageSig: 'loc' })
    await new Promise(r => setTimeout(r, 350))
    await settle()
    expect(asks).toHaveLength(1)
    // The owner's press asks again; the card stays until the view is up.
    faceButton().click()
    expect(asks).toHaveLength(2)
    expect(frame().hidden).toBe(false)
    expect(faceButton().hidden).toBe(true)
    setMode('journal')
    expect(frame().hidden).toBe(true)
  })

  it('names the face by the view’s own labelKey, never a key built from its token', async () => {
    hive.face = 'square-tile-view'
    await mount()
    setMode('square-tile-view')
    setMode('hexagons')
    await settle()
    expect(faceButton().textContent).toBe('Square tiles')
    // A view that gives itself no name, or one the catalog lacks, is its token.
    hive.words.delete('view.squareTileView')
    element.remove()
    document.body.appendChild(element)
    await settle()
    expect(faceButton().textContent).toBe('square-tile-view')
  })

  it('keeps the card in place, and offers the face again, when the view never comes up', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    element = document.createElement(SITE_MANAGE_SURFACE) as InstanceType<typeof SiteManageElement>
    document.body.appendChild(element)
    for (let i = 0; i < 40; i++) await vi.advanceTimersByTimeAsync(0)
    // The card runs all the while the ask waits.
    expect(asks).toHaveLength(1)
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(true)
    await vi.advanceTimersByTimeAsync(FACE_WAIT_MS + 1)
    for (let i = 0; i < 40; i++) await vi.advanceTimersByTimeAsync(0)
    expect(root().dataset['face']).toBe('')
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(false)
  })

  it('a shell without view modes never asks: the card is the face, and nothing is offered', async () => {
    delete hive.services[VIEW_MODE_KEY]
    await mount()
    expect(hive.faceReads).toEqual([['cigar-journal']])
    expect(asks).toHaveLength(0)
    expect(root().dataset['face']).toBe('')
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(true)
  })

  it('a view this shell does not know is not asked for, until the shell learns it', async () => {
    hive.known.delete('journal')
    await mount()
    expect(asks).toHaveLength(0)
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(true)
    // A navigation behaviour is a place, never a face.
    hive.known.set('journal', { labelKey: 'view.journal', behavior: 'navigation' })
    views.dispatchEvent(new Event('change'))
    expect(asks).toHaveLength(0)
    // The view's word registers late: the door weighs the face again, and asks.
    hive.known.set('journal', { labelKey: 'view.journal', behavior: 'render' })
    views.dispatchEvent(new Event('change'))
    expect(asks).toHaveLength(1)
    expect(asks[0]).toMatchObject({ view: 'journal', segments: ['cigar-journal'] })
    expect(frame().hidden).toBe(false)
  })

  it('a tile that opens as itself keeps the card as the face', async () => {
    hive.face = ''
    await mount()
    expect(asks).toHaveLength(0)
    expect(frame().hidden).toBe(false)
    expect(frame().srcdoc).toContain('the card')
    expect(faceButton().hidden).toBe(true)
  })

  it('reads no face before the tile is the page’s own', async () => {
    hive.stateLayer = false
    await mount()
    expect(hive.faceReads).toEqual([])
    expect(asks).toHaveLength(0)
    expect(frame().srcdoc).toContain('the card')
  })

  it('stops following the view when the door goes', async () => {
    await mount()
    expect(root().dataset['face']).toBe('asked')
    element.remove()
    // Gone, the door starts again from the card, and no longer hears the view.
    expect(root().dataset['face']).toBe('')
    setMode('journal')
    expect(root().dataset['face']).toBe('')
    // Mounted again, it reads the face anew; the view is already up, so it
    // takes it as the face without asking a second time.
    document.body.appendChild(element)
    await settle()
    expect(asks).toHaveLength(1)
    expect(root().dataset['face']).toBe('up')
    expect(frame().hidden).toBe(true)
  })
})

describe('what the card tile opens as', () => {
  beforeEach(() => { hive.coldMarks.clear(); hive.coldReads = [] })

  it('is the tile’s own mark, read cold when the warm index has not seen it', async () => {
    hive.coldMarks.set('cigar-journal', 'journal')
    expect(await read(['cigar-journal'])).toBe('journal')
    expect(hive.coldReads).toEqual([['cigar-journal']])
  })

  it('never borrows a mark from above the tile: the door holds the card and nothing over it', async () => {
    hive.coldMarks.set('business', 'journal')
    expect(await read(['business', 'card'])).toBe('')
    expect(hive.coldReads).toEqual([['business', 'card']])
  })

  it('an explicit hexagons, no mark, or no tile at all is the card', async () => {
    hive.coldMarks.set('plain', 'hexagons')
    expect(await read(['plain'])).toBe('')
    expect(await read(['unmarked'])).toBe('')
    expect(await read([])).toBe('')
  })

  it('a tile that opens as its website is the card: the door already runs that page', async () => {
    hive.coldMarks.set('shop', 'website')
    expect(await read(['shop'])).toBe('')
  })
})
