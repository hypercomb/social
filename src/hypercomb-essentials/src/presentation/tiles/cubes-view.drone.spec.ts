// cubes-view.drone.spec.ts — the Side arrangement is the tree of code.
//
// The drone is run whole against a hive made of maps. The scene is a stand-in
// that keeps the structure it is handed and says where each cube would be
// drawn seen flat from the side: that is all the drone asks of it to lay the
// rows of code. What is proven here is the part no pure spec reaches:
//
//   • what is read when (what a tile makes in 3D, for its pin; what it is made
//     of only in the tree; the source only when its row is unfolded);
//   • that the rows drawn are exactly the rows the layout left room for;
//   • that folding, unfolding and opening a tile deeper do what a press says,
//     and that what was unfolded outlives a rebuild;
//   • that the rows never take the wheel or a drag from the scene;
//   • what a write costs: the same cubes are moved, never built again, and
//     however many turns of reading begin, only a few reads are out at once.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { TREE_EDGE, TREE_ROW, type CubeStructure } from './cube-structure.js'
import type { TreeNode } from './tree-layout.js'

type Composition = { parts: unknown[]; also: unknown[] }

const world = vi.hoisted(() => ({
  scene: null as unknown,
  walkTree: (async () => null) as (...args: unknown[]) => Promise<unknown>,
  expandNodes: (async () => null) as (...args: unknown[]) => Promise<unknown>,
  composedParts: (async () => null) as (...args: unknown[]) => Promise<unknown>,
  listAttachments: (async () => []) as (...args: unknown[]) => Promise<unknown>,
  openChatCode: (async () => undefined) as (...args: unknown[]) => Promise<void>,
}))

vi.mock('@pixi/3d', () => ({}))
vi.mock('./cube-scene.js', () => ({
  CubeScene: { create: async () => ({ ok: true, scene: world.scene }) },
}))
vi.mock('./page-cells.js', () => ({
  onPageCellsChanged: () => () => {},
  pageKeyOf: (segments: readonly string[]) => `/${segments.join('/')}`,
  // No page answer: the walk stands as it is.
  whenPageCells: async () => null,
}))
vi.mock('./tree-walk.js', () => ({
  walkTree: (...args: unknown[]) => world.walkTree(...args),
  expandNodes: (...args: unknown[]) => world.expandNodes(...args),
}))
vi.mock('./picture-urls.js', () => ({
  PictureUrls: class { urlFor = async (): Promise<null> => null; dispose(): void {} },
}))
vi.mock('../../editor/tile-properties.js', () => ({
  readTilePropertiesAt: async () => ({}),
  recoverableTileImageSig: () => '',
}))
vi.mock('../../commands/decoration-kind-index.js', () => ({
  referenceFaceForLabel: () => '',
  titleForLabel: () => '',
}))
vi.mock('../../assistant/composed-parts.js', () => ({
  composedParts: (...args: unknown[]) => world.composedParts(...args),
}))
vi.mock('../../assistant/composed-parts-reader.js', () => ({ hiveParts: () => ({}) }))
/** The module a tile's files are listed by, as the drone loads it. A function
 *  declaration: the mock below is lifted above everything else in this file. */
function filesAttachment(): { listAttachments: (...args: unknown[]) => Promise<unknown> } {
  return { listAttachments: (...args: unknown[]) => world.listAttachments(...args) }
}
vi.mock('../../files/files-attachment.js', () => filesAttachment())
vi.mock('../../assistant/chat-code.js', () => ({
  openChatCode: (...args: unknown[]) => world.openChatCode(...args),
}))

/** How long a tree cube's edge is drawn, and where the head of the tree is. */
const EDGE_PX = 30
const HEAD = { x: 200, y: 60 }

/** The scene, as far as the drone leans on it: it keeps the structure, counts
 *  what it was asked, draws a frame a moment after anything changed, and says
 *  where a cube stands seen flat from the side. Like the real one it builds
 *  only for cubes that differ: the same cubes handed in again are moved. */
class FakeScene {
  structure: CubeStructure | null = null
  shown: 'page' | 'tree' = 'page'
  onFrame: (() => void) | null = null
  outputs = new Map<number, string>()
  /** How long a tree cube's edge is drawn: the zoom. */
  edgePx = EDGE_PX
  /** The cube under the pointer, and every hover the drone asked for. */
  picked: number | null = null
  hovers: Array<number | null> = []
  /** Every picture handed in, by cube. */
  pictures: Array<[number, string | null]> = []
  built = 0
  reposed = 0
  framed = 0
  refits = 0
  zooms = 0
  pans = 0
  disposed = false
  #pending = false

  #frame(): void {
    if (this.#pending) return
    this.#pending = true
    setTimeout(() => {
      this.#pending = false
      if (!this.disposed) this.onFrame?.()
    }, 0)
  }

  setStructure(structure: CubeStructure): void { this.structure = structure; this.built++; this.#frame() }
  repose(structure: CubeStructure): boolean {
    const before = this.structure
    const same = !!before && before.cubes.length === structure.cubes.length && structure.cubes.every((cube, at) => {
      const was = before.cubes[at]!
      return cube.id === was.id && cube.parent === was.parent && cube.depth === was.depth && cube.hue === was.hue && cube.name === was.name
    })
    if (!same) { this.setStructure(structure); return false }
    this.structure = structure
    this.reposed++
    this.#frame()
    return true
  }
  setOutputs(outputs: ReadonlyMap<number, string>): void { this.outputs = new Map(outputs); this.#frame() }
  async setPicture(id: number, url: string | null): Promise<boolean> { this.pictures.push([id, url]); return true }
  setHover(id: number | null): void { this.hovers.push(id); this.#frame() }
  open(): void { this.shown = 'page'; this.framed++; this.#frame() }
  arrange(next: 'page' | 'tree'): void { this.shown = next; this.framed++; this.#frame() }
  settle(next: 'page' | 'tree'): void { this.shown = next; this.framed++; this.#frame() }
  refit(): void { this.refits++; this.#frame() }
  pan(): void { this.pans++; this.#frame() }
  zoomAt(): void { this.zooms++; this.#frame() }
  orbit(): void {}
  pick(): number | null { return this.picked }
  dispose(): void { this.disposed = true }
  get arrangement(): 'page' | 'tree' { return this.shown }

  project(id: number): { x: number; y: number; size: number; visible: boolean } | null {
    const structure = this.structure
    const cube = structure?.cubes[id]
    if (!structure || !cube) return null
    if (this.shown === 'page') return { x: cube.page.x, y: 0 - cube.page.y, size: cube.page.size, visible: cube.page.size > 0 }
    if (!(cube.tree.size > 0)) return { x: 0, y: 0, size: 0, visible: false }
    const perUnit = this.edgePx / (structure.edge * TREE_EDGE)
    return {
      x: HEAD.x + (0 - cube.tree.z) * perUnit,
      y: HEAD.y + (structure.centre.y - cube.tree.y) * perUnit,
      size: this.edgePx,
      visible: true,
    }
  }

  treeMetrics(): { edge: number; width: number; height: number; settled: boolean } {
    return { edge: this.edgePx, width: 1400, height: 900, settled: this.shown === 'tree' }
  }

  /** Zoom, and draw the frame the zoom asks for. */
  zoomTo(edgePx: number): void { this.edgePx = edgePx; this.onFrame?.() }
}

const services = new Map<string, unknown>()
const strays: Array<{ markDisposed?: () => void }> = []
;(globalThis as unknown as { ioc: unknown }).ioc = {
  get: (key: string) => services.get(key),
  register: (_key: string, value: unknown) => { strays.push(value as { markDisposed?: () => void }) },
  whenReady: () => void 0,
}

const { CubesViewDrone } = await import('./cubes-view.drone.js')
while (strays.length) strays.pop()?.markDisposed?.()

class ViewModeStub extends EventTarget {
  mode = 'cubes'
  setMode(next: string): void {
    if (next === this.mode) return
    this.mode = next
    this.dispatchEvent(new Event('change'))
  }
}

const sig = (n: number): string => n.toString(16).padStart(64, '0')
const PAGE = sig(1)
const SHELL = sig(2)
const SHEET = sig(3)
const README = sig(4)
const WEBSITE_RECORD = sig(5)
const TAG_RECORD = sig(6)
const MODULE = sig(7)
const DEEP_LAYER = sig(13)
const QUOTING_LINE = "decorationKind: 'visual:website:page',"

/** shop holds site and notes; site holds deep, whose own two tiles the first
 *  walk did not reach. */
const walked = (): TreeNode[] => [
  { id: 0, parent: -1, sig: 'location-of-shop', name: 'shop', depth: 0, segments: ['shop'], childCount: 2, walked: true },
  { id: 1, parent: 0, sig: sig(11), name: 'site', depth: 1, segments: ['shop', 'site'], childCount: 1, walked: true },
  { id: 2, parent: 0, sig: sig(12), name: 'notes', depth: 1, segments: ['shop', 'notes'], childCount: 0, walked: true },
  { id: 3, parent: 1, sig: DEEP_LAYER, name: 'deep', depth: 2, segments: ['shop', 'site', 'deep'], childCount: 2, walked: false },
]

const siteParts = (): Composition => ({
  parts: [{
    key: 'page', how: 'page', label: '', sig: PAGE, size: 1200,
    opens: { kind: 'resource', sig: PAGE, name: 'page' },
    children: [
      {
        key: 'page>shell', how: 'shell', label: 'page.shell.html', sig: SHELL, size: 300,
        opens: { kind: 'resource', sig: SHELL, name: 'page.shell.html', file: { route: ['shop', 'site'], name: 'page.shell.html' } },
      },
      {
        key: 'page>style', how: 'style', label: 'site.css', sig: SHEET, size: 90,
        opens: { kind: 'resource', sig: SHEET, name: 'site.css', file: { route: ['shop', 'site'], name: 'site.css' } },
      },
    ],
  }],
  also: [
    // A child tile is a cube in this tree, never a row.
    { key: 'tile:deep', how: 'tile', label: 'deep', unfold: { segments: ['shop', 'site', 'deep'] } },
    {
      key: 'file:readme.txt', how: 'file', label: 'readme.txt', sig: README, size: 10,
      opens: { kind: 'resource', sig: README, name: 'readme.txt', file: { route: ['shop', 'site'], name: 'readme.txt' } },
    },
  ],
})

let scene: FakeScene
let viewMode: ViewModeStub
let drone: InstanceType<typeof CubesViewDrone>
let composed: string[]
let expanded: number[][]
let opened: unknown[]
let codeQuoting: ReturnType<typeof vi.fn>

const wait = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const until = async (holds: () => boolean, ms = 3000): Promise<void> => {
  const end = Date.now() + ms
  while (!holds()) {
    if (Date.now() > end) throw new Error('waited too long')
    await wait(10)
  }
}

const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.hc-cubes-row')]
const nameOf = (row: HTMLElement): string => row.querySelector('.hc-cubes-row-name')?.textContent ?? ''
const rowNamed = (name: string): HTMLElement | undefined => rows().find(row => nameOf(row) === name)
/** Where a row is laid, top to bottom: the second number of its first translate. */
const yOf = (row: HTMLElement): number => Number(/translate\(\s*[-\d.]+px,\s*([-\d.]+)px\)/.exec(row.style.transform)?.[1])
const tileRow = (name: string): HTMLElement | undefined =>
  [...document.querySelectorAll<HTMLElement>('.hc-cubes-name')].find(el => el.children[1]?.textContent === name)
const twistyOf = (name: string): HTMLElement => tileRow(name)!.querySelector<HTMLElement>('.hc-cubes-twisty')!
const cubeNamed = (name: string) => scene.structure!.cubes.find(cube => cube.name === name)

/** A press that never moves: what a click is to the view. */
const press = (el: Element): void => {
  el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 5, clientY: 5 }))
  el.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 5, clientY: 5 }))
}

/** Turn the cubes side-on and wait for the last row of site's code. */
const side = async (): Promise<void> => {
  EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
  await until(() => rowNamed('readme.txt') !== undefined)
}

beforeEach(async () => {
  EffectBus.clear()
  services.clear()
  scene = new FakeScene()
  world.scene = scene
  composed = []
  expanded = []
  opened = []
  world.listAttachments = async () => []

  world.walkTree = async () => ({ nodes: walked(), truncated: true, rootSigIsLocation: true })
  world.expandNodes = async (existing, targetIds) => {
    const nodes = [...(existing as TreeNode[])]
    expanded.push([...(targetIds as number[])])
    for (const id of targetIds as number[]) {
      const node = nodes[id]!
      nodes[id] = { ...node, walked: true }
      for (const name of ['a', 'b']) {
        nodes.push({
          id: nodes.length, parent: id, sig: sig(100 + nodes.length), name, depth: node.depth + 1,
          segments: [...(node.segments ?? []), name], childCount: 0, walked: true,
        })
      }
    }
    return { nodes, added: 2 }
  }
  world.composedParts = async (_reader, at) => {
    const path = (at as { segments: readonly string[] }).segments.join('/')
    composed.push(path)
    return path === 'shop/site' ? siteParts() : { parts: [], also: [] }
  }
  world.openChatCode = async frame => { opened.push(frame) }

  viewMode = new ViewModeStub()
  services.set('@hypercomb.social/ViewMode', viewMode)
  services.set('@hypercomb.social/Lineage', Object.assign(new EventTarget(), { explorerSegments: () => ['shop'] }))
  services.set('@diamondcoreprocessor.com/HistoryService', {
    sign: async (lineage: { explorerSegments: () => readonly string[] }) => lineage.explorerSegments().join('/'),
    // site carries a website (a record a view owns) and a tag (a mark), and
    // holds deep.
    currentLayerAt: async (location: string) =>
      location === 'shop/site'
        ? { name: 'site', decorations: [WEBSITE_RECORD, TAG_RECORD], children: [DEEP_LAYER] }
        : { name: location, decorations: [] },
    getLayerBySig: async (at: string) => (at === DEEP_LAYER ? { name: 'deep' } : null),
  })
  const records = new Map<string, string>([
    [WEBSITE_RECORD, JSON.stringify({ kind: 'visual:website:page', payload: { label: 'Storefront', htmlSig: PAGE } })],
    [TAG_RECORD, JSON.stringify({ kind: 'tag', payload: { name: 'retail' } })],
  ])
  services.set('@hypercomb.social/Store', {
    // The record's bytes as the store hands them (jsdom's Blob has no text()).
    getResource: async (at: string) => {
      const text = records.get(at)
      return text === undefined ? null : { size: text.length, text: async () => text }
    },
  })
  services.set('@diamondcoreprocessor.com/VisualBeeRegistry', {
    all: () => [
      { view: 'website', slashCommand: '/website', iconName: 'web', toggleIcon: 'web', behavior: 'render', decorationKind: 'visual:website:page', labelKey: 'view.website' },
      { view: 'tree', slashCommand: '/tree', iconName: 'account_tree', toggleIcon: 'account_tree', behavior: 'navigation', decorationKind: 'visual:tree:branch', labelKey: 'view.tree' },
    ],
  })
  codeQuoting = vi.fn(async () => ({
    hits: [{ sig: MODULE, name: '@diamondcoreprocessor.com/commands', section: 'src/commands/website.queen.ts', at: 120, text: `    ${QUOTING_LINE}` }],
    more: false,
  }))
  services.set('@diamondcoreprocessor.com/HypercombHiveTreeReader', { codeQuoting })

  drone = new CubesViewDrone()
  await drone.pulse('')
  await until(() => scene.structure !== null && scene.outputs.size > 0)
})

afterEach(() => {
  drone.markDisposed()
  document.body.innerHTML = ''
})

describe('the cubes in 3D', () => {
  it('read what each tile makes, for its output pin and its name, and nothing of its code', async () => {
    const site = cubeNamed('site')!
    expect([...scene.outputs]).toEqual([[site.id, 'makes']])
    expect(tileRow('site')!.querySelector('.hc-cubes-makes')!.textContent).toBe('Storefront')
    await wait(60)
    expect(composed).toEqual([])
    expect(codeQuoting).not.toHaveBeenCalled()
    expect(rows()).toEqual([])
  })

  it('tells the scene a cube has no picture, so a face kept from before does not outlive it', async () => {
    const site = cubeNamed('site')!
    await until(() => scene.pictures.some(([id]) => id === site.id))
    // Nothing decodes here: every cube with a path is said to be bare.
    expect(scene.pictures.find(([id]) => id === site.id)).toEqual([site.id, null])
  })

  it('says the page has nothing to stand as cubes in 3D only: the file tree lists the place’s own code', async () => {
    const notice = (): HTMLElement => document.querySelector<HTMLElement>('.hc-cubes-notice')!
    expect(notice().style.display).toBe('none')
    world.walkTree = async () => ({ nodes: [{ ...walked()[0]!, childCount: 0 }], truncated: false, rootSigIsLocation: true })
    EffectBus.emit('cell:removed', {})
    await until(() => notice().style.display !== 'none')
    expect(notice().textContent).toBe('Nothing on this page to stand as cubes.')
    EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
    expect(notice().style.display).toBe('none')
    EffectBus.emit('cubes:arrange', { arrangement: 'page' })
    expect(notice().style.display).toBe('')
  })
})

describe('the Side arrangement — the tree of code', () => {
  it('reads what the shown tiles are made of, and not a tile that is shut', async () => {
    await side()
    await wait(60)
    // The hive above the place keeps its code shut; deep was never walked.
    expect([...composed].sort()).toEqual(['shop', 'shop/notes', 'shop/site'])
    expect(codeQuoting).not.toHaveBeenCalled()
  })

  it('lists what a tile makes, then what it is made of, under the tile and before its tiles', async () => {
    await side()
    const listed = rows().sort((a, b) => yOf(a) - yOf(b))
    expect(listed.map(nameOf)).toEqual(['Storefront', 'Page', 'page.shell.html', 'site.css', 'readme.txt'])
    // A mark is not a row, and a child tile is a cube.
    expect(rowNamed('retail')).toBeUndefined()
    expect(rowNamed('deep')).toBeUndefined()
    expect(rowNamed('Storefront')!.textContent).toContain('/website')
    // What a tile makes is said by a small record that points at it: that
    // record's few bytes are not the size of the website.
    expect(rowNamed('Storefront')!.textContent).not.toMatch(/\d\s*(B|KB|MB)\b/)
    expect(rowNamed('page.shell.html')!.textContent).toContain('300 B')
    const site = scene.project(cubeNamed('site')!.id)!
    const deep = scene.project(cubeNamed('deep')!.id)!
    for (const row of listed) {
      expect(yOf(row)).toBeGreaterThan(site.y)
      expect(yOf(row)).toBeLessThan(deep.y)
    }
  })

  it('draws exactly the rows the layout left room for, one to a row', async () => {
    await side()
    const structure = scene.structure!
    const tiles = structure.cubes.filter(cube => cube.tree.size > 0)
    expect(structure.rows).toBe(tiles.length + rows().length)
    const pitch = EDGE_PX * TREE_ROW
    const taken = [...tiles.map(cube => scene.project(cube.id)!.y), ...rows().map(yOf)]
      .map(y => Math.round((y - HEAD.y) / pitch))
      .sort((a, b) => a - b)
    expect(taken).toEqual(Array.from({ length: structure.rows }, (_, row) => row))
  })

  it('folds a row with rows under it by moving the cubes, and nothing above it moves', async () => {
    await side()
    const built = scene.built
    const before = scene.structure!.rows
    const above = yOf(rowNamed('Storefront')!)
    const untouched = rowNamed('Storefront')!.querySelector('.hc-cubes-row-name')
    press(rowNamed('Page')!)
    await until(() => rowNamed('page.shell.html') === undefined)
    expect(scene.structure!.rows).toBe(before - 2)
    expect(scene.built).toBe(built)
    expect(yOf(rowNamed('Storefront')!)).toBe(above)
    // A row that did not change is not drawn again: its own elements stand.
    expect(rowNamed('Storefront')!.querySelector('.hc-cubes-row-name')).toBe(untouched)
    expect(rowNamed('Page')!.getAttribute('aria-expanded')).toBe('false')
    expect(rowNamed('readme.txt')).toBeDefined()
    press(rowNamed('Page')!)
    await until(() => rowNamed('page.shell.html') !== undefined)
    expect(scene.structure!.rows).toBe(before)
  })

  it('opens a row with nothing under it in the inspect surface', async () => {
    await side()
    press(rowNamed('readme.txt')!)
    await until(() => opened.length === 1)
    expect(opened[0]).toEqual({ kind: 'resource', sig: README, name: 'readme.txt', file: { route: ['shop', 'site'], name: 'readme.txt' } })
  })

  it('reads the source behind what a tile makes only when its row is unfolded', async () => {
    await side()
    expect(rowNamed('Storefront')!.getAttribute('aria-expanded')).toBe('false')
    press(rowNamed('Storefront')!)
    await until(() => rowNamed('website.queen.ts') !== undefined)
    expect(codeQuoting).toHaveBeenCalledTimes(1)
    expect(codeQuoting.mock.calls[0]![0]).toBe('visual:website:page')
    // The folders are folded as the code tree folds them: no `src`.
    expect(rowNamed('commands')).toBeDefined()
    expect(rowNamed('src')).toBeUndefined()
    const structure = scene.structure!
    expect(structure.rows).toBe(structure.cubes.filter(cube => cube.tree.size > 0).length + rows().length)
    press(rowNamed(QUOTING_LINE)!)
    await until(() => opened.length === 1)
    expect(opened[0]).toEqual({
      kind: 'section', sig: MODULE, section: 'src/commands/website.queen.ts', at: 120, name: '@diamondcoreprocessor.com/commands',
    })
  })

  it('opens the kind of what a tile makes from its glyph', async () => {
    await side()
    press(rowNamed('Storefront')!.querySelector('.hc-cubes-glyph')!)
    await until(() => opened.length === 1)
    expect(opened[0]).toEqual({ kind: 'word', word: 'visual:website:page' })
    expect(codeQuoting).not.toHaveBeenCalled()
  })

  it('says the code is not loaded yet when the reader of the running code is missing', async () => {
    services.delete('@diamondcoreprocessor.com/HypercombHiveTreeReader')
    await side()
    press(rowNamed('Storefront')!)
    await until(() => rowNamed('The code is not loaded yet.') !== undefined)
    expect(rowNamed('The code is not loaded yet.')!.hasAttribute('data-press')).toBe(false)
  })

  it('walks a tile whose own tiles were not walked one ring deeper when it is opened', async () => {
    await side()
    const built = scene.built
    const framed = scene.framed
    const refits = scene.refits
    expect(twistyOf('deep').textContent).toBe('chevron_right')
    press(twistyOf('deep'))
    await until(() => cubeNamed('a') !== undefined)
    expect(expanded).toEqual([[3]])
    expect(scene.built).toBe(built + 1)
    expect(twistyOf('deep').textContent).toBe('expand_more')
    expect(cubeNamed('b')!.segments).toEqual(['shop', 'site', 'deep', 'b'])
    // New cubes, the same camera: nothing framed or fitted the scene again,
    // not even the rows that arrive for the new tiles.
    await until(() => composed.includes('shop/site/deep/b'))
    await wait(400)
    expect(scene.framed).toBe(framed)
    expect(scene.refits).toBe(refits)
    // And the rows that were open are open still.
    expect(rowNamed('page.shell.html')).toBeDefined()
  })

  it('folds a tile in the tree alone: its code goes and its tiles are drawn into its row', async () => {
    await side()
    const built = scene.built
    press(twistyOf('site'))
    await until(() => rows().length === 0)
    const deep = cubeNamed('deep')!
    const site = cubeNamed('site')!
    expect(deep.tree.size).toBe(0)
    expect(deep.tree.y).toBe(site.tree.y)
    expect(deep.page.size).toBeGreaterThan(0)
    expect(scene.built).toBe(built)
    expect(twistyOf('site').textContent).toBe('chevron_right')
    press(twistyOf('site'))
    await until(() => rowNamed('readme.txt') !== undefined)
    expect(cubeNamed('deep')!.tree.size).toBeGreaterThan(0)
  })

  it('keeps the code of the tiles above the place shut until their twisty is pressed', async () => {
    await side()
    // Shut, it is the glyph for code: a chevron would say the branch that
    // stands open under it is closed.
    expect(twistyOf('Hive').textContent).toBe('code')
    press(twistyOf('Hive'))
    await until(() => composed.includes(''))
    expect(twistyOf('Hive').textContent).toBe('expand_more')
    // The way down to where you stand is never folded away.
    expect(cubeNamed('shop')!.tree.size).toBeGreaterThan(0)
  })

  it('says so when a tile above the place is opened onto nothing, and keeps saying it while it is read again', async () => {
    await side()
    const before = scene.structure!.rows
    press(twistyOf('Hive'))
    await until(() => rowNamed('Nothing else here.') !== undefined)
    expect(rowNamed('Nothing else here.')!.hasAttribute('data-press')).toBe(false)
    expect(scene.structure!.rows).toBe(before + 1)
    // A write: everything is read again. The row stands through it, so the
    // tree under it does not jump up a row and back.
    const reads = composed.length
    let fewest = scene.structure!.rows
    const watch = setInterval(() => { fewest = Math.min(fewest, scene.structure!.rows) }, 5)
    EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
    await until(() => composed.length >= reads + 4)
    await wait(350)
    clearInterval(watch)
    expect(fewest).toBe(before + 1)
    expect(rowNamed('Nothing else here.')).toBeDefined()
  })

  it('keeps a twisty’s place by a name that has none, so the names of a column line up', async () => {
    await side()
    // notes holds no tiles and has no code: nothing to press, the place kept.
    expect(twistyOf('notes').style.visibility).toBe('hidden')
    expect(twistyOf('notes').style.display).toBe('')
    expect(twistyOf('site').style.visibility).toBe('')
  })

  it('hides a tile’s name when its rows of code go, at the same row height and not before', async () => {
    await side()
    const host = document.querySelector<HTMLElement>('.hc-cubes-view')!
    // 10px cubes stand on 13.4px rows: short, and still read.
    scene.zoomTo(10)
    expect(host.style.getPropertyValue('--hc-cubes-row')).toBe('13.4px')
    expect(rowNamed('readme.txt')).toBeDefined()
    expect(tileRow('site')!.style.display).toBe('')
    // 9px cubes stand on rows under 13px: the code goes, and the names with it.
    scene.zoomTo(9)
    expect(rows()).toEqual([])
    expect(tileRow('site')!.style.display).toBe('none')
    scene.zoomTo(EDGE_PX)
    expect(rowNamed('readme.txt')).toBeDefined()
    expect(tileRow('site')!.style.display).toBe('')
  })

  it('keeps what was folded through a rebuild', async () => {
    await side()
    press(rowNamed('Page')!)
    await until(() => rowNamed('page.shell.html') === undefined)
    const built = scene.built
    const reads = composed.length
    EffectBus.emit('cell:added', {})
    // The rebuild walks and reads everything again.
    await until(() => composed.length >= reads + 3)
    await until(() => rowNamed('readme.txt') !== undefined)
    await wait(400)
    // The same cubes came back: none was built again.
    expect(scene.built).toBe(built)
    expect(rowNamed('page.shell.html')).toBeUndefined()
    expect(rowNamed('Page')!.getAttribute('aria-expanded')).toBe('false')
    const structure = scene.structure!
    expect(structure.rows).toBe(structure.cubes.filter(cube => cube.tree.size > 0).length + rows().length)
  })

  it('reads the code again after a write that moves no tile, the cubes standing as they are', async () => {
    await side()
    await wait(60)
    const built = scene.built
    const reads = composed.length
    // A commit as the hive makes one: its marker, then the layer it wrote.
    EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
    EffectBus.emit('content:wrote', { sig: 'a-layer' })
    await until(() => composed.length >= reads + 3)
    await wait(60)
    expect(scene.built).toBe(built)
    expect(rowNamed('readme.txt')).toBeDefined()
  })

  it('keeps the hovered cube through a rebuild of the same cubes, so its highlight can be taken off', async () => {
    await side()
    const host = document.querySelector<HTMLElement>('.hc-cubes-view')!
    const site = cubeNamed('site')!
    scene.picked = site.id
    host.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 300 }))
    expect(scene.hovers.at(-1)).toBe(site.id)
    const reads = composed.length
    EffectBus.emit('content:wrote', { sig: 'a-layer' })
    await until(() => composed.length >= reads + 3)
    scene.picked = null
    host.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 900, clientY: 700 }))
    expect(scene.hovers.at(-1)).toBeNull()
  })

  it('has only a few reads out however many turns of reading begin', async () => {
    let out = 0
    let most = 0
    let release = (): void => {}
    const held = new Promise<void>(resolve => { release = resolve })
    const read = world.composedParts
    world.composedParts = async (...args) => {
      out++
      most = Math.max(most, out)
      try { await held; return await read(...args) } finally { out-- }
    }
    EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
    await until(() => out === 3)
    // Two more turns begin while the first one's reads are still out.
    EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
    await wait(450)
    EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
    await wait(450)
    expect(most).toBe(3)
    release()
    // The turn in hand takes the places as they come free.
    await until(() => rowNamed('readme.txt') !== undefined)
    expect(most).toBe(3)
  })

  it('asks again for the reader of composed parts after a load of it that failed', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      // One of the modules behind a tile's parts is a chunk that cannot be
      // fetched just now: its import is refused.
      vi.doMock('../../files/files-attachment.js', () => { throw new Error('the chunk is not there') })
      EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
      await until(() => warned.mock.calls.some(call => String(call[0]).includes('composed parts')))
      await wait(60)
      expect(rowNamed('readme.txt')).toBeUndefined()
      // The failure is not kept: once the chunk can be had, the next turn of
      // reading loads it, and reads.
      vi.doMock('../../files/files-attachment.js', () => filesAttachment())
      EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
      await until(() => rowNamed('readme.txt') !== undefined)
    } finally {
      vi.doMock('../../files/files-attachment.js', () => filesAttachment())
      warned.mockRestore()
    }
  })

  it('reads a tile’s own tiles and files itself, never through the reader every conversation shares', async () => {
    const readNode = vi.fn(async () => ({ ok: false }))
    services.set('@diamondcoreprocessor.com/HypercombHiveTreeReader', { codeQuoting, readNode })
    world.listAttachments = async segments => ((segments as readonly string[]).join('/') === 'shop/site'
      ? [
          { sig: sig(20), payload: { name: 'readme.txt', mime: 'text/plain', size: 4, sig: sig(21) } },
          { sig: sig(22), payload: { name: 'readme.txt', mime: 'text/plain', size: 10, sig: README } },
        ]
      : [])
    const held = new Map<string, unknown>()
    world.composedParts = async (reader, at) => {
      const segments = (at as { segments: readonly string[] }).segments
      held.set(segments.join('/'), await (reader as { tile(segments: readonly string[]): Promise<unknown> }).tile(segments))
      return { parts: [], also: [] }
    }
    EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
    await until(() => held.size >= 3)
    expect(readNode).not.toHaveBeenCalled()
    expect(held.get('shop/site')).toEqual({
      children: [{ name: 'deep', sig: DEEP_LAYER }],
      files: [{ name: 'readme.txt', sig: README, size: 10 }],
    })
    // The hive itself carries no files; a tile that holds nothing answers so.
    expect(held.get('shop/notes')).toEqual({ children: [], files: [] })
  })

  it('leaves the wheel and a drag over a row to the scene', async () => {
    await side()
    const row = rowNamed('Page')!
    row.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 120 }))
    expect(scene.zooms).toBe(1)
    row.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }))
    row.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 30 }))
    row.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 40, clientY: 30 }))
    expect(scene.pans).toBe(1)
    await wait(60)
    // A drag is not a press: nothing folded.
    expect(rowNamed('page.shell.html')).toBeDefined()
  })

  it('follows the tree with the camera while it fills, until something in it is pressed', async () => {
    await side()
    await wait(350)
    const refits = scene.refits
    expect(refits).toBeGreaterThan(0)
    press(rowNamed('Storefront')!)
    await until(() => rowNamed('website.queen.ts') !== undefined)
    await wait(350)
    expect(scene.refits).toBe(refits)
  })

  it('drops a reading that comes back after the view was left, and reads afresh when it is opened again', async () => {
    let release = (): void => {}
    const held = new Promise<void>(resolve => { release = resolve })
    const read = world.composedParts
    world.composedParts = async (...args) => { await held; return read(...args) }
    EffectBus.emit('cubes:arrange', { arrangement: 'tree' })
    await wait(60)
    viewMode.setMode('hexagons')
    await wait(30)
    expect(scene.disposed).toBe(true)
    // The readings of the view that is gone come back now, into nothing.
    release()
    await wait(350)
    expect(document.querySelector('.hc-cubes-view')).toBeNull()
    expect(rows()).toEqual([])

    scene = new FakeScene()
    world.scene = scene
    viewMode.setMode('cubes')
    await until(() => rowNamed('readme.txt') !== undefined)
    const structure = scene.structure!
    expect(structure.rows).toBe(structure.cubes.filter(cube => cube.tree.size > 0).length + rows().length)
    expect(document.querySelectorAll('.hc-cubes-view').length).toBe(1)
  })

  it('takes its rows away in 3D, and everything down when the view is left', async () => {
    await side()
    EffectBus.emit('cubes:arrange', { arrangement: 'page' })
    await until(() => rows().length === 0)
    viewMode.setMode('hexagons')
    await wait(30)
    expect(document.querySelector('.hc-cubes-view')).toBeNull()
    expect(scene.disposed).toBe(true)
    // Nothing left behind fires into a view that is gone.
    EffectBus.emit('history:marker-wrote', { lineageSig: 'somewhere' })
    await wait(450)
    expect(document.querySelector('.hc-cubes-row')).toBeNull()
  })
})
