// presentation/tiles/cubes-view.drone.ts
//
// THE CUBES VIEW — the place you stand on, shifted from hexagons into 3D:
// every tile a cube with an input and an output, and the same cubes moved into
// a tree seen from the side, where each is a square (jwize 2026-12-03).
//
// A tile is entered through its INPUT face — the one it turns to you on the
// page — and what it holds comes out of its OUTPUT face, behind. So the page
// is its tiles' inputs, and behind each tile its own tiles hang off its
// output, ring under ring. Turn the structure side-on and it is a tree: input
// on the left edge of every square, output on the right, a link from each
// output to the inputs it feeds. What a tile MAKES — a website, a view, a
// behaviour it carries — is said on its output, so those are read in the
// structure they are made from.
//
// THE SIDE ARRANGEMENT IS THE TREE OF CODE. jwize, 2026-12-03: "on the
// treeview it is a special view so the cubes can act as icons but really the
// tree of code is what is exposed in a nicely organized tree for any branch".
// A tile's cube is the picture beside its row; under that row, before the
// tile's own tiles, stand the rows of what the tile is in code
// (cube-code-rows.ts): what it makes, what it is made of, and — unfolded —
// the running source behind what it makes. Those rows are DOM text laid
// against the cubes, never meshes. A tile folds and unfolds, and one whose own
// tiles were not walked is walked a ring deeper when it is opened, so the tree
// goes as deep as the branch does.
//
// THE SAME ENGINE AS THE GRID. The place is the hive's one location (Lineage);
// ring one is the grid's own answer for it (page-cells.ts: filters, hidden
// tiles, the participant filter — all of it), at the seats the grid drew; the
// rings under it are the tree's walk (tree-walk.ts). A click on a cube enters
// that tile and the real address moves; right-click and the back button step
// back out a level, and only at the level the view was opened on do they leave
// it for the hexagons. The view follows the location, it never closes on it.
//
// Pixi's 3D is loaded only here, on mount (`await import('@pixi/3d')`); the
// renderer is made only after a WebGL probe (cube-scene.ts), and a hive
// without WebGL gets a notice, not a blank page. Tile names are DOM text over
// the scene, never canvas text. Nothing is ever written from this view: it
// only reads.

import { Drone, EffectBus, I18N_IOC_KEY, childLayersOf, resolveLevelLayer } from '@hypercomb/core'
// A size a person reads (19 KB), as the code tree says it. A file of plain
// functions: it brings nothing else of the assistant with it.
import { sizeWords } from '../../assistant/tile-holds.js'
import { referenceFaceForLabel, titleForLabel } from '../../commands/decoration-kind-index.js'
import type { VisualBeeRegistry } from '../../commands/visual-bee-registry.js'
import { readTilePropertiesAt, recoverableTileImageSig } from '../../editor/tile-properties.js'
import type { PlacementLayer } from '../../history/layer-placement.js'
import type { BackGesture } from '../../navigation/back-gesture.service.js'
import { isLongPressMenu } from '../../navigation/browser-menu.js'
import { DEFAULT_HEX_GEOMETRY, type HexGeometry } from '../grid/hex-geometry.js'
import { onPageCellsChanged, pageKeyOf, whenPageCells, type PageCell } from './page-cells.js'
import { PictureUrls, type PictureStore } from './picture-urls.js'
import { axialToPixel, pictureCandidates } from './lift-deck.js'
import type { TreeNode } from './tree-layout.js'
import { expandNodes, walkTree, type WalkHistory, type WalkStore } from './tree-walk.js'
import { CubeScene, type CubeOutput } from './cube-scene.js'
import {
  decorationSignatures, flattenRows, makesRows, noteRow, openPolicy, pageBlockRows, partRows, partStateWord, readCodeRecord,
  sourceRows, tileFiles, tileRowKey, toggleRowOpen, withRowsUnder,
  type CodePageBlock, type CodeRecord, type CodeRow, type CodeRowOpens, type CodeSourceHit, type CodeTileFile, type SayWord,
  type VisibleCodeRow,
} from './cube-code-rows.js'
import {
  CUBES_VIEW, TREE_ROW, codeRowOffset, composeStructure, cubesInTreeOrder, layoutCubes,
  type CubeArrangement, type CubeLayoutOptions, type CubeStructure, type PlacedCube,
} from './cube-structure.js'

export { CUBES_VIEW }

const OWNER = 'cubes'
/** Level with the lift view: one above #pixi-host, below the bars. */
const Z_BASE = 59990
const SIG_RE = /^[0-9a-f]{64}$/
/** Rings walked under the place: its tiles, theirs, and theirs again. A tile
 *  opened in the file tree is walked a ring deeper, as deep as it goes. */
const RINGS = 3
const MAX_CUBES = 360
const REBUILD_MS = 400
const DRAG_SLOP = 4
/** A cube drawn smaller than this on the page wears no name under it (px). */
const NAME_MIN_PX = 40
/** A row of code drawn shorter than this is not drawn (px): its text could
 *  not be read, and a column of it is only noise beside the cubes. */
const CODE_ROW_MIN_PX = 13
/** In the file tree a tile's name goes when its rows of code go, at the same
 *  row height and not before: rows of code under squares with no name could
 *  not be told apart, and a tile's twisty lives in its name. Said as the edge
 *  of a cube, which is what a name is measured against. */
const NAME_MIN_TREE_PX = CODE_ROW_MIN_PX / TREE_ROW
/** The tree is laid anew for rows that arrive no more often than this (ms):
 *  they come one tile at a time, and a tree that jumps for each is unreadable. */
const REFLOW_MS = 280
/** Tiles read at once: for what they make (every cube, for its output pin),
 *  and for what they are made of (the file tree's shown rows). Few, because
 *  every read goes to the store the hive itself is drawing from. Counted
 *  across every turn of reading, not per turn: a read that belongs to a turn
 *  left behind still runs to its end, and still holds its place. */
const MAKES_AT_ONCE = 6
const PARTS_AT_ONCE = 3
/** Parts listed under one tile before the rest are only counted: a folder's
 *  worth, as the code tree lists one (code-tree.view.ts). A tile can hold a
 *  whole source tree as files, and every row is laid out on every reflow. */
const PARTS_LISTED = 400
/** Lines of running code asked for behind one thing a tile makes. */
const SOURCE_LINES = 80
/** The reader of the running code, by its key: the module behind it is far
 *  too large to bring into the cubes view for one question. */
const TREE_READER_KEY = '@diamondcoreprocessor.com/HypercombHiveTreeReader'

type ViewModeShape = EventTarget & { mode: string; setMode(next: string): void }
type LineageShape = EventTarget & { explorerSegments?: () => readonly string[] }
type NavigationShape = { goRaw?(segments: readonly string[]): void; back?(): void }
type I18nShape = { t(key: string, params?: Record<string, string | number>): string }
type ModeRegistryShape = {
  enter(mode: string, owner: string): void
  exit(mode: string, owner: string): void
  ownersOf(mode: string): readonly string[]
}
type ViewBeeShape = { holdSurfaceOnce?: () => void; releaseSurfaceHold?: () => void }
type AxialShape = { items?: Map<number, { q: number; r: number }> }
type SubstrateShape = {
  ensureLoaded?(): Promise<void>
  pickImageForLabel?(label: string): string | null
}
/** The grid's own drawing: the container its tiles sit in, and its canvas. */
type GridHostPayload = {
  readonly container?: { readonly worldTransform: { a: number; d: number; tx: number; ty: number } }
  readonly canvas?: HTMLCanvasElement
}
type CellCountPayload = {
  readonly locationKey?: string
  readonly labels?: readonly string[]
  readonly coords?: readonly { q: number; r: number }[]
  readonly settled?: boolean
}
/** What is asked of the reader of the running code (assistant/hive-tree-reader.ts). */
type TreeReaderShape = {
  codeQuoting?(word: string, options?: { readonly max?: number; readonly signal?: AbortSignal }):
    Promise<{ readonly hits: readonly CodeSourceHit[]; readonly more: boolean }>
}
/** The hive's own reader of what a tile is made of. Loaded when the file tree
 *  first reads a tile, so the cubes open without it. */
type PartsModules = {
  readonly composedParts: typeof import('../../assistant/composed-parts.js').composedParts
  readonly hiveParts: typeof import('../../assistant/composed-parts-reader.js').hiveParts
  readonly listAttachments: typeof import('../../files/files-attachment.js').listAttachments
  readonly pageOutline: typeof import('../../files/page-parts.js').pageOutline
  readonly pagePartPath: typeof import('../../files/page-parts.js').pagePartPath
  readonly pagePartText: typeof import('../../files/page-parts.js').pagePartText
  readonly MARKUP_PATH: string
}
/** A tile's own tiles and files, as the reader of composed parts asks for them. */
type TileHeld = {
  readonly children: readonly { readonly name: string; readonly sig?: string }[]
  readonly files: readonly CodeTileFile[]
}

type Mount = {
  host: HTMLDivElement
  stage: HTMLDivElement
  names: HTMLDivElement
  rows: HTMLDivElement
  hoverLine: HTMLDivElement
  notice: HTMLDivElement
  title: HTMLSpanElement
  count: HTMLSpanElement
  page: HTMLButtonElement
  tree: HTMLButtonElement
}

/** What was walked under the place. Kept, because a tile opened in the file
 *  tree grows it a ring deeper. */
type Walked = {
  readonly place: string[]
  readonly page: readonly PageCell[] | null
  readonly nodes: TreeNode[]
  readonly truncated: boolean
}

/** What a tile is in code, as far as it has been read. `makes` comes from its
 *  records (read for every cube: the output pin needs it), `parts` from the
 *  hive's reader of composed parts (read only in the file tree). */
type TileCode = {
  makes: readonly CodeRow[]
  parts: readonly CodeRow[]
  /** Read since the hive last changed under the view. Rows read before that
   *  stay on screen until they are read again, so the tree does not fold shut
   *  and open again on every change. */
  makesRead: boolean
  partsRead: boolean
  /** Answered at least once. An empty list is then a known nothing, and stays
   *  one while it is read again; before that it is only not read yet. */
  makesKnown: boolean
  partsKnown: boolean
}

/** One turn of reading the tiles' code. A new one begins whenever the hive
 *  may have changed, and a read that belongs to an older turn is dropped when
 *  it comes back. */
type ReadTurn = {
  readonly gen: number
  readonly making: Set<string>
  readonly composing: Set<string>
}

/** A tile whose code rows are shown, and those rows from the top down. */
type CodeTile = { readonly id: number; readonly key: string; readonly segments: readonly string[]; readonly rows: readonly VisibleCodeRow[] }

/** The file tree as the participant has it: which tiles are folded, and how
 *  many rows of code stand under each tile that shows them. */
type RowPlan = {
  readonly folded: Set<number>
  readonly codeRows: Map<number, number>
  readonly tiles: CodeTile[]
  /** Two plans with the same word lay the cubes out the same. */
  readonly word: string
}

/** What a press on a row does: fold or unfold a tile, fold or unfold a row of
 *  code, or open what the row stands for. By key, never by element: the rows
 *  on screen are made again while a finger is still down. */
type Press = { readonly what: 'tile' | 'fold' | 'open'; readonly key: string }

type NameEl = { readonly el: HTMLDivElement; readonly twisty: HTMLSpanElement; readonly made: HTMLSpanElement }

const get = <T,>(key: string): T | undefined => window.ioc?.get<T>(key)
const startsWith = (path: readonly string[], prefix: readonly string[]): boolean =>
  prefix.every((part, i) => path[i] === part)

export class CubesViewDrone extends Drone {
  /** THE VIEW THIS BEE RENDERS, and nowhere else does it act: it sleeps until
   *  the view mode enters it (scripts/passive-queen.ts). */
  readonly renders: readonly string[] = ['cubes']

  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'presentation'
  override description =
    'Cubes view renderer — the place shifted from hexagons into 3D cubes with an input and an output face, and the same cubes as squares in a tree seen from the side, where each tile’s code stands in rows under it.'

  #bound = false
  #gen = 0
  #mount: Mount | null = null
  #scene: CubeScene | null = null
  #sceneFailed = false
  #pictures: PictureUrls | null = null
  #structure: CubeStructure | null = null
  /** The place the structure on screen was built for. */
  #placeKey: string | null = null
  /** The place the view was opened on: back leaves the view only from here. */
  #entry: string[] = []
  #arrangement: CubeArrangement = 'page'
  /** The latest settled `render:cell-count`: the grid coordinates the 2D page
   *  drew each label at. */
  #coords = { key: '', byLabel: new Map<string, { q: number; r: number }>() }
  #geometry: HexGeometry = DEFAULT_HEX_GEOMETRY
  /** Where the grid is drawing right now, so the cubes can rise out of the
   *  tiles exactly where they are on screen. */
  #grid: GridHostPayload | null = null
  #meshOffset = { x: 0, y: 0 }
  #flat = false
  #substrate: SubstrateShape | undefined
  #nameEls = new Map<number, NameEl>()
  #hover: number | null = null
  #rebuildTimer: ReturnType<typeof setTimeout> | null = null
  #backOff: (() => void) | null = null
  #pageCellsOff: (() => void) | null = null
  #pointers = new Map<number, { x: number; y: number }>()
  #drag: { button: number; orbit: boolean; x: number; y: number; moved: boolean; press: Press | null } | null = null
  #pinch: { distance: number } | null = null
  #rightDragged = false

  // ── the tree of code ──
  #walk: Walked | null = null
  /** The walk as cubes-to-be, and what the layout was given besides: kept so
   *  the same cubes can be laid out again when a row opens. */
  #composed: { nodes: TreeNode[]; place: number } | null = null
  #seats = new Map<string, { x: number; y: number }>()
  #layoutBase: CubeLayoutOptions = { radius: 0, spacing: 0, flat: false }
  /** Counts the times the scene was handed new cubes: a picture read for one
   *  set is never put on the cubes of the next. */
  #standing = 0
  /** Each cube's tile key (cube-code-rows.ts tileRowKey), by cube id; '' for
   *  a cube with no path of its own. And the way back. */
  #tileKeys: string[] = []
  #idOfKey = new Map<string, number>()
  /** WHAT IS UNFOLDED, BY STABLE KEYS — a tile's path, a row's own key under
   *  it — and never by a cube's number, which is handed out again on every
   *  build. Tiles the participant folded; tiles they opened past the walked
   *  rings; tiles on the way down to the place whose code they opened; rows of
   *  code they opened (read on demand) and rows they closed (cube-code-rows.ts
   *  openPolicy). */
  #tileFolded = new Set<string>()
  #deepened = new Set<string>()
  #lineageOpened = new Set<string>()
  #opened = new Set<string>()
  #closed = new Set<string>()
  /** What each tile is in code, by tile key. */
  #code = new Map<string, TileCode>()
  /** Decoration records by signature: a signature's bytes never change, so a
   *  record read once is read for every tile that carries it. */
  #records = new Map<string, Promise<CodeRecord | null>>()
  /** The running code that quotes a kind, as rows, by the kind. It does not
   *  change with a tile, so it is read once while the view is up. */
  #sources = new Map<string, readonly CodeRow[] | 'reading' | 'failed'>()
  #parts: Promise<PartsModules | null> | null = null
  #turn: ReadTurn | null = null
  /** Reads that are out, whatever turn began them. Never reset: a read still
   *  out counts itself back in when it returns, even into a view that is gone. */
  #makingOut = 0
  #composingOut = 0
  #abort: AbortController | null = null
  #growing = false
  #reflowTimer: ReturnType<typeof setTimeout> | null = null
  #reflowedAt = 0
  #codeTimer: ReturnType<typeof setTimeout> | null = null
  #plan: RowPlan | null = null
  #planWord = ''
  #outputsWord: string | null = null
  /** The tiles whose code rows are shown, from the head of the tree down, and
   *  every shown row by its whole key. */
  #codeTiles: CodeTile[] = []
  #rowByKey = new Map<string, VisibleCodeRow>()
  /** The rows that are on screen: only those have an element. `room` is the
   *  width it was last given, up to the view's right edge. */
  #rowEls = new Map<string, { el: HTMLDivElement; shown: VisibleCodeRow | null; room: number }>()
  #presses = new WeakMap<Element, Press>()
  #rowPitch = -1
  /** The cubes were stood or moved and the scene has not drawn them yet:
   *  until it does, where it says a cube stands is where the cube stood
   *  before, and a row laid against that would be laid in the wrong place. */
  #undrawn = false
  /** The participant folded or opened something in the file tree: from then
   *  on the tree is theirs, and rows that arrive do not move the camera. */
  #treeInHand = false

  readonly #say: SayWord = (key, fallback, params) => this.#t(key, fallback, params)

  protected override heartbeat = async (): Promise<void> => {
    if (!this.#bound) {
      this.#vm()?.addEventListener('change', this.#change)
      get<LineageShape>('@hypercomb.social/Lineage')?.addEventListener?.('change', this.#change)
      this.onEffect('global:escape', this.#escape)
      this.onEffect<CellCountPayload>('render:cell-count', this.#cellCount)
      this.onEffect<GridHostPayload>('render:host-ready', payload => { this.#grid = payload ?? null })
      this.onEffect<{ x: number; y: number }>('render:mesh-offset', offset => {
        if (offset && Number.isFinite(offset.x) && Number.isFinite(offset.y)) this.#meshOffset = { x: offset.x, y: offset.y }
      })
      this.onEffect<HexGeometry>('render:geometry-changed', geometry => {
        if (geometry && geometry.circumRadiusPx > 0) this.#geometry = geometry
      })
      this.onEffect<{ flat: boolean }>('render:set-orientation', payload => {
        const flat = payload?.flat === true
        if (flat === this.#flat) return
        this.#flat = flat
        this.#scheduleRebuild()
      })
      // The word (`cubes page`, `cubes side`) and the bar say the same thing.
      this.onEffect<{ arrangement?: string }>('cubes:arrange', payload => {
        const next: CubeArrangement = payload?.arrangement === 'tree' ? 'tree' : 'page'
        this.#arrange(next)
      })
      this.onEffect('cell:added', this.#scheduleRebuild)
      this.onEffect('cell:removed', this.#scheduleRebuild)
      this.onEffect('content:wrote', this.#scheduleRebuild)
      this.onEffect('decorations:changed', this.#scheduleRebuild)
      // A commit says both: its marker, then `content:wrote` for its layer.
      // So a write that moves no tile — a file put on one, a part of its page
      // — comes as a rebuild, and the rebuild is what must be cheap: the same
      // cubes keep their meshes and their faces (`#stand`), and only the code
      // is read again. A marker that comes alone reads the code and no more.
      this.onEffect('history:marker-wrote', this.#scheduleCodeRead)
      // An arrival on a step walked inside the view arms the next one, so a
      // step back out — by the right button, the back button or the browser —
      // keeps the view up (view.bee.ts: a retreat otherwise releases it).
      this.onEffect('view:arrival', this.#armHold)
      this.#pageCellsOff = onPageCellsChanged(this.#scheduleRebuild)
      this.#backOff = get<BackGesture>('@diamondcoreprocessor.com/BackGesture')
        ?.register({ owner: OWNER, back: () => this.#back(), exact: true }) ?? null
      this.#bound = true
    }
    await this.#reconcile()
  }

  protected override dispose(): void {
    this.#vm()?.removeEventListener('change', this.#change)
    get<LineageShape>('@hypercomb.social/Lineage')?.removeEventListener?.('change', this.#change)
    this.#backOff?.()
    this.#backOff = null
    this.#pageCellsOff?.()
    this.#pageCellsOff = null
    this.#teardown()
  }

  // ── mode ─────────────────────────────────────────────────────────────

  readonly #change = (): void => { void this.#reconcile() }

  readonly #escape = (): void => {
    if (this.#vm()?.mode !== CUBES_VIEW) return
    const top = get<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')?.ownersOf('view:active').at(-1)
    if (top && top !== OWNER) return
    this.#leave()
  }

  #vm(): ViewModeShape | undefined {
    return get<ViewModeShape>('@hypercomb.social/ViewMode')
  }

  #place(): string[] {
    return [...(get<LineageShape>('@hypercomb.social/Lineage')?.explorerSegments?.() ?? [])].map(String)
  }

  #leave(): void {
    this.#vm()?.setMode('hexagons')
  }

  /** Is the place a step walked in from where the view was opened? */
  #steppedIn(place: readonly string[] = this.#place()): boolean {
    return place.length > this.#entry.length && startsWith(place, this.#entry)
  }

  /**
   * THE ONE BACK — the right button and the back button both come here. A
   * step walked inside the view is walked back, the view staying up; at the
   * level the view was opened on, back leaves it for the hexagons.
   */
  #back(): void {
    const place = this.#place()
    if (!this.#mount || !this.#steppedIn(place)) { this.#leave(); return }
    get<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.holdSurfaceOnce?.()
    const navigation = get<NavigationShape>('@hypercomb.social/Navigation')
    if (navigation?.back) navigation.back()
    else navigation?.goRaw?.(place.slice(0, -1))
  }

  readonly #armHold = (): void => {
    if (this.#mount && this.#steppedIn()) get<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.holdSurfaceOnce?.()
  }

  async #reconcile(): Promise<void> {
    const gen = ++this.#gen
    if (this.#vm()?.mode === CUBES_VIEW) { await this.#open(gen); return }
    this.#teardown()
  }

  async #open(gen: number): Promise<void> {
    const place = this.#place()
    if (!this.#mount) {
      this.#mount = this.#build()
      document.body.appendChild(this.#mount.host)
      this.#entry = place
      this.#pictures = new PictureUrls(() => get<PictureStore>('@hypercomb.social/Store'))
      this.#setActive(true)
    }
    if (!this.#scene && !this.#sceneFailed) {
      let pixi3d: typeof import('@pixi/3d')
      try {
        pixi3d = await import('@pixi/3d')
      } catch (error) {
        console.warn('[cubes-view] @pixi/3d could not be loaded:', error)
        if (gen !== this.#gen) return
        this.#sceneFailed = true
        this.#notice(this.#t('cubes.webgl', 'The cubes view needs WebGL, and this browser has none to give.'))
        return
      }
      if (gen !== this.#gen || !this.#mount) return
      const made = await CubeScene.create(pixi3d, this.#mount.stage)
      // The view may have been left, or reopened, while the renderer was made.
      if (gen !== this.#gen || !this.#mount) {
        if (made.ok) made.scene.dispose()
        return
      }
      if (!made.ok) {
        this.#sceneFailed = true
        this.#notice(this.#t('cubes.webgl', 'The cubes view needs WebGL, and this browser has none to give.'))
        return
      }
      this.#scene = made.scene
      this.#scene.onFrame = this.#sceneDrew
    }
    if (!this.#scene) return
    await this.#load(gen, place)
  }

  #teardown(): void {
    if (this.#rebuildTimer) clearTimeout(this.#rebuildTimer)
    this.#rebuildTimer = null
    if (this.#reflowTimer) clearTimeout(this.#reflowTimer)
    this.#reflowTimer = null
    if (this.#codeTimer) clearTimeout(this.#codeTimer)
    this.#codeTimer = null
    // A search of the running code still out is told to stop, and every read
    // still out belongs to a turn that is no longer the view's.
    this.#abort?.abort()
    this.#abort = null
    this.#turn = null
    this.#scene?.dispose()
    this.#scene = null
    this.#sceneFailed = false
    this.#mount?.host.remove()
    const wasUp = this.#mount !== null
    this.#mount = null
    this.#pictures?.dispose()
    this.#pictures = null
    this.#structure = null
    this.#placeKey = null
    this.#entry = []
    this.#nameEls.clear()
    this.#hover = null
    this.#pointers.clear()
    this.#drag = null
    this.#pinch = null
    this.#walk = null
    this.#composed = null
    this.#seats = new Map()
    this.#standing++
    this.#tileKeys = []
    this.#idOfKey.clear()
    this.#tileFolded.clear()
    this.#deepened.clear()
    this.#lineageOpened.clear()
    this.#opened.clear()
    this.#closed.clear()
    this.#code.clear()
    this.#records.clear()
    this.#sources.clear()
    this.#plan = null
    this.#planWord = ''
    this.#outputsWord = null
    this.#codeTiles = []
    this.#rowByKey.clear()
    this.#rowEls.clear()
    this.#presses = new WeakMap()
    this.#rowPitch = -1
    this.#reflowedAt = 0
    this.#undrawn = false
    this.#treeInHand = false
    // A hold armed ahead and never spent must not reach an unrelated arrival.
    if (wasUp) get<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.releaseSurfaceHold?.()
    this.#setActive(false)
  }

  #active = false
  #setActive(active: boolean): void {
    if (this.#active === active) return
    this.#active = active
    const modes = get<ModeRegistryShape>('@diamondcoreprocessor.com/ModeRegistry')
    if (active) modes?.enter('view:active', OWNER)
    else modes?.exit('view:active', OWNER)
  }

  readonly #scheduleRebuild = (): void => {
    if (!this.#mount || !this.#scene) return
    if (this.#rebuildTimer) clearTimeout(this.#rebuildTimer)
    this.#rebuildTimer = setTimeout(() => {
      this.#rebuildTimer = null
      if (this.#vm()?.mode === CUBES_VIEW) void this.#reconcile()
    }, REBUILD_MS)
  }

  /** The tiles' code is read again a moment after the last write, the cubes
   *  standing as they are. A rebuild already on its way reads it all anyway. */
  readonly #scheduleCodeRead = (): void => {
    if (!this.#mount || !this.#scene || !this.#structure) return
    if (this.#codeTimer) clearTimeout(this.#codeTimer)
    this.#codeTimer = setTimeout(() => {
      this.#codeTimer = null
      if (!this.#scene || this.#rebuildTimer || this.#vm()?.mode !== CUBES_VIEW) return
      this.#beginTurn(this.#gen)
      this.#pumpMakes()
      this.#pumpParts()
    }, REBUILD_MS)
  }

  readonly #cellCount = (payload: CellCountPayload): void => {
    if (!payload || payload.settled === false) return
    const key = String(payload.locationKey ?? '')
    if (!key) return
    const labels = payload.labels ?? []
    const coords = payload.coords ?? []
    const byLabel = new Map<string, { q: number; r: number }>()
    labels.forEach((label, i) => {
      const c = coords[i]
      if (c && Number.isFinite(c.q) && Number.isFinite(c.r)) byLabel.set(label, { q: c.q, r: c.r })
    })
    this.#coords = { key, byLabel }
  }

  // ── the structure ────────────────────────────────────────────────────

  async #load(gen: number, place: string[]): Promise<void> {
    const history = get<WalkHistory>('@diamondcoreprocessor.com/HistoryService')
    const store = get<WalkStore>('@hypercomb.social/Store')
    const live = (): boolean => gen === this.#gen && !!this.#scene && this.#vm()?.mode === CUBES_VIEW
    // Most loads are here because the hive changed under the view, so what
    // was read of the tiles' code is read again from now.
    this.#beginTurn(gen)

    // Ring one is the page's one answer; the rings under it are the walk.
    const [page, walk] = await Promise.all([
      whenPageCells(place),
      history && store
        ? walkTree({ segments: place }, history, store, { maxDepth: RINGS, maxNodes: MAX_CUBES, cancelled: () => !live() })
            .catch(() => null)
        : Promise.resolve(null),
    ])
    if (!live()) return
    // What the participant opened past the walked rings stays open: a tile's
    // path does not change when the tree is walked again.
    let nodes = walk?.nodes ?? []
    if (history && store && nodes.length) {
      nodes = await this.#deepen(nodes, history, store, () => !live())
      if (!live()) return
    }
    this.#walk = { place, page: page?.cells ?? null, nodes, truncated: walk?.truncated === true }

    const placeKey = pageKeyOf(place)
    const first = this.#placeKey === null
    const moved = this.#placeKey !== placeKey
    this.#placeKey = placeKey
    if (moved) {
      // Where you stand is shown open: a fold put on this tile from the level
      // above is lifted by stepping into it. And a new place is a tree nobody
      // has taken in hand yet.
      this.#tileFolded.delete(tileRowKey(place))
      this.#treeInHand = false
    }
    const structure = this.#stand()
    if (!structure) return
    // The shift from the hexagons plays once, on the way in. A step to another
    // place stands the new structure where the arrangement has it; a change
    // on the same place leaves the camera where the participant put it, and
    // leaves a file tree they have folded or opened where it is.
    if (first && this.#arrangement === 'page') this.#scene!.open(this.#gridView())
    else if (first || moved) this.#scene!.settle(this.#arrangement)
    else if (this.#arrangement !== 'tree' || !this.#treeInHand) this.#scene!.refit()
    this.#dress()
    this.#syncBar(place, walk?.truncated === true)
    this.#syncEmpty()

    this.#substrate = get<SubstrateShape>('@diamondcoreprocessor.com/SubstrateService')
    try { await this.#substrate?.ensureLoaded?.() } catch { /* no substrate: cubes keep their limb colour */ }
    if (!live()) return
    // The cubes that stand NOW: a tile opened deeper while the substrate
    // loaded stood them again.
    this.#paint()
  }

  /**
   * STAND THE WALK AS CUBES. What was walked is composed with the page's own
   * answer, laid out as the participant has the tree unfolded, and handed to
   * the scene. For a walk that may have changed — a load, or a tile opened a
   * ring deeper. Most loads are a write somewhere in the hive that moved no
   * tile, so the scene is asked to keep what it has: the same cubes are only
   * stood where the layout has them (cube-scene.ts `repose`), and cubes that
   * differ are built with the faces the tiles already wore.
   */
  #stand(): CubeStructure | null {
    const walk = this.#walk
    const scene = this.#scene
    if (!walk || !scene) return null
    const composed = composeStructure(walk.nodes, walk.place, walk.page)
    const nodes = composed.nodes

    const spacing = this.#geometry.circumRadiusPx + this.#geometry.gapPx
    const drawn = this.#coords.key === pageKeyOf(walk.place) ? this.#coords.byLabel : new Map<string, { q: number; r: number }>()
    const axial = get<AxialShape>('@diamondcoreprocessor.com/AxialService')?.items
    const seats = new Map<string, { x: number; y: number }>()
    nodes.filter(node => node.depth === 1).forEach((node, position) => {
      const at = drawn.get(node.name) ?? axial?.get(position)
      if (at && Number.isFinite(at.q) && Number.isFinite(at.r)) seats.set(node.name, axialToPixel(at.q, at.r, spacing, this.#flat))
    })
    this.#composed = composed
    this.#seats = seats
    this.#layoutBase = { radius: this.#geometry.circumRadiusPx, spacing, flat: this.#flat }

    // A tile is kept by its path. A filter that gathers tiles from elsewhere
    // can stand one path twice; the second cube is then only a cube, so two
    // rows are never kept as one.
    this.#idOfKey.clear()
    this.#tileKeys = nodes.map(node => {
      const key = node.segments ? tileRowKey(node.segments) : ''
      if (!key || this.#idOfKey.has(key)) return ''
      this.#idOfKey.set(key, node.id)
      return key
    })
    for (const key of [...this.#code.keys()]) if (!this.#idOfKey.has(key)) this.#code.delete(key)

    const plan = this.#planOf(nodes)
    const structure = layoutCubes(nodes, composed.place, seats, { ...this.#layoutBase, codeRows: plan.codeRows, folded: plan.folded })
    this.#plan = plan
    this.#planWord = plan.word
    this.#structure = structure
    this.#standing++
    this.#outputsWord = null
    // Built anew, no cube is hovered any more. Kept, the hovered cube still
    // is: forgetting it here would leave its highlight on with nothing to
    // take it off.
    if (!scene.repose(structure, this.#flat)) this.#hover = null
    this.#undrawn = true
    return structure
  }

  /** Say that the page has nothing to stand as cubes: in 3D, where that is an
   *  empty view. In the file tree the lineage and the place stand, and the
   *  place's own code is listed under it. */
  #syncEmpty(): void {
    const structure = this.#structure
    // No structure: the notice up is the one that says there is no WebGL.
    if (!structure || !this.#scene) return
    const bare = this.#arrangement === 'page' && !structure.cubes.some(cube => cube.depth === 1)
    this.#notice(bare ? this.#t('cubes.empty', 'Nothing on this page to stand as cubes.') : '')
  }

  /** Give the cubes that were just stood their names, their rows and their
   *  output pins. The scene draws them on its next frame, and the names and
   *  rows are placed from that frame. */
  #dress(): void {
    this.#syncNames()
    this.#showPlan()
  }

  /**
   * LAY THE SAME CUBES OUT AGAIN: a row opened or folded, or rows arrived.
   * Nothing is walked and nothing is built — the scene only moves its cubes
   * (cube-scene.ts `repose`) and the camera stays where it is. Says whether
   * the tree was laid anew, or stands as it stood.
   */
  #reflow(): boolean {
    const composed = this.#composed
    const scene = this.#scene
    if (!composed || !scene || !this.#structure) return false
    const plan = this.#planOf(composed.nodes)
    const laid = plan.word !== this.#planWord
    if (laid) {
      const structure = layoutCubes(composed.nodes, composed.place, this.#seats, { ...this.#layoutBase, codeRows: plan.codeRows, folded: plan.folded })
      this.#planWord = plan.word
      this.#structure = structure
      if (!scene.repose(structure, this.#flat)) {
        // The scene made its cubes anew after all: they are bare until their
        // pictures and their outputs are handed in again.
        this.#standing++
        this.#outputsWord = null
        this.#paint()
      }
      this.#undrawn = true
    }
    this.#plan = plan
    this.#showPlan()
    // Cubes laid anew are drawn on the scene's next frame, and the names and
    // rows are placed from it; until then the old rows stand with the old
    // cubes. With nothing laid anew there is no frame coming, so place them now.
    if (!laid) this.#placeNames()
    return laid
  }

  /** Rows arrived from a read. The tree is laid anew for them, at most a few
   *  times a second however fast they come. Until the participant moves the
   *  camera or folds something, the camera follows the tree as it fills: it
   *  was fitted to the tiles alone. The fit hangs from the head at a size a
   *  row can be read at (cube-structure.ts `fitTree`), so following it barely
   *  moves a short tree and does not move a tall one at all. */
  #rowsArrived(): void {
    if (this.#reflowTimer || !this.#mount) return
    const wait = Math.max(0, REFLOW_MS - (performance.now() - this.#reflowedAt))
    this.#reflowTimer = setTimeout(() => {
      this.#reflowTimer = null
      this.#reflowedAt = performance.now()
      if (this.#reflow() && this.#arrangement === 'tree' && !this.#treeInHand) this.#scene?.refit()
    }, wait)
  }

  /** Is this tile's row unfolded? A tile on the way down to the place folds
   *  only its code, shut until asked for: the way to where you stand is never
   *  folded away, and the tree does not open on the code of every tile above
   *  it. Any other tile is open down to the walked rings, and past them once
   *  the participant opens it. */
  #tileOpen(node: TreeNode): boolean {
    const key = this.#tileKeys[node.id]
    if (!key) return true
    if (node.depth < 0) return this.#lineageOpened.has(key)
    if (this.#tileFolded.has(key)) return false
    return node.walked || node.childCount <= 0 || this.#deepened.has(key)
  }

  /** A tile's rows of code, first level: what it makes, then what it is made
   *  of, as far as each has been read. */
  #rowsOf(node: TreeNode, key: string): CodeRow[] {
    const code = this.#code.get(key)
    const rows: CodeRow[] = code ? [...code.makes, ...code.parts] : []
    // Opened past the walked rings with no room left for the tiles it holds.
    if (!node.walked && node.childCount > 0 && this.#deepened.has(key) && (this.#walk?.nodes.length ?? 0) >= MAX_CUBES) {
      rows.push(noteRow('note:ceiling', this.#t('cubes.code.ceiling', 'The tree stops at {n} cubes.', { n: MAX_CUBES })))
    }
    // A tile on the way down always has a twisty (it holds the next tile), so
    // it can be opened onto nothing: say so, or the press seems to do nothing.
    // Only once both readings have answered, and from then on while they are
    // read again, so the row does not come and go with every write.
    if (node.depth < 0 && !rows.length && code?.makesKnown && code.partsKnown) {
      rows.push(noteRow('note:nothing', this.#t('code-tree.only', 'Nothing else here.')))
    }
    return rows
  }

  /** The rows under an opened row that reads them on demand: the running code
   *  behind something a tile makes. Asking for them is what starts the read. */
  readonly #sourceUnder = (key: string, row: CodeRow): readonly CodeRow[] | undefined => {
    if (row.lazy !== 'source' || !this.#opened.has(key)) return undefined
    const word = row.word ?? ''
    this.#wantSource(word)
    const held = this.#sources.get(word)
    if (held === 'reading') return [noteRow('note:reading', this.#t('code-tree.reading', 'Reading…'))]
    if (!held || held === 'failed') return [noteRow('note:unloaded', this.#t('cubes.code.unloaded', 'The code is not loaded yet.'))]
    return held
  }

  #planOf(nodes: readonly TreeNode[]): RowPlan {
    const folded = new Set<number>()
    const codeRows = new Map<number, number>()
    const tiles: CodeTile[] = []
    const hidden = new Array<boolean>(nodes.length).fill(false)
    const isOpen = openPolicy(this.#opened, this.#closed)
    // Parents come before their children, so one pass knows what a fold hides.
    for (const node of nodes) {
      if (node.parent >= 0 && (hidden[node.parent] || folded.has(node.parent))) { hidden[node.id] = true; continue }
      const key = this.#tileKeys[node.id]
      if (!key || !node.segments) continue
      if (!this.#tileOpen(node)) {
        if (node.depth >= 0) folded.add(node.id)
        continue
      }
      const rows = flattenRows(this.#rowsOf(node, key), isOpen, { under: key, children: this.#sourceUnder })
      if (rows.length) codeRows.set(node.id, rows.length)
      tiles.push({ id: node.id, key, segments: node.segments, rows })
    }
    const word = `${[...folded].join(',')}|${[...codeRows].map(([id, count]) => `${id}:${count}`).join(',')}`
    return { folded, codeRows, tiles, word }
  }

  /** Take the plan as what is shown: the rows the file tree draws, each tile's
   *  twisty and what it makes, the output pins — and ask for what is not read. */
  #showPlan(): void {
    const plan = this.#plan
    const structure = this.#structure
    if (!plan || !structure) return
    // From the head of the tree down: the order they are read in.
    const planned = new Map(plan.tiles.map(tile => [tile.id, tile] as const))
    this.#codeTiles = cubesInTreeOrder(structure).flatMap(cube => planned.get(cube.id) ?? [])
    this.#rowByKey.clear()
    for (const tile of this.#codeTiles) for (const row of tile.rows) this.#rowByKey.set(row.key, row)
    this.#syncMarks()
    this.#syncOutputs()
    this.#pumpMakes()
    this.#pumpParts()
  }

  /** What the grid shows at the middle of this view, and how much of the world
   *  it shows: the tiles' own places on screen, read off the grid's drawing
   *  (the same transform the tile names follow). Undefined when the grid has
   *  not drawn, and the opening falls back to a fitted page. */
  #gridView(): { target: { x: number; y: number }; viewHalf: number } | undefined {
    const container = this.#grid?.container
    const canvas = this.#grid?.canvas
    const stage = this.#mount?.stage
    if (!container || !canvas || !stage) return undefined
    const m = container.worldTransform
    if (!(Math.abs(m.a) > 0) || !(Math.abs(m.d) > 0)) return undefined
    const drawn = canvas.getBoundingClientRect()
    const view = stage.getBoundingClientRect()
    if (!(drawn.width > 0) || !(view.height > 0)) return undefined
    const x = (view.left + view.width / 2 - drawn.left - m.tx) / m.a - this.#meshOffset.x
    const y = (view.top + view.height / 2 - drawn.top - m.ty) / m.d - this.#meshOffset.y
    if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined
    return { target: { x, y: 0 - y }, viewHalf: view.height / (2 * Math.abs(m.d)) }
  }

  /** Hand every cube that stands now its picture. */
  #paint(): void {
    const structure = this.#structure
    if (!structure) return
    const gen = this.#gen
    const standing = this.#standing
    const live = (): boolean => gen === this.#gen && standing === this.#standing && !!this.#scene
    for (const cube of structure.cubes) void this.#picture(live, cube)
  }

  /** Put a tile's picture on its cube, walking its candidates until one
   *  DECODES: what its props name, best first, then the stand-in the grid
   *  would paint (NO IMAGELESS TILES, as on the grid). A cube keeps its limb
   *  colour only when nothing at all decodes. */
  async #picture(live: () => boolean, cube: PlacedCube): Promise<void> {
    const segments = cube.segments
    const candidates: string[] = []
    if (segments?.length) {
      const props = await readTilePropertiesAt(segments.slice(0, -1), cube.name).catch(() => ({}))
      const best = recoverableTileImageSig(props, this.#flat)
      for (const sig of [best, ...pictureCandidates(props, this.#flat)]) {
        if (sig && SIG_RE.test(sig) && !candidates.includes(sig)) candidates.push(sig)
      }
    }
    const face = cube.depth === 1 ? referenceFaceForLabel(cube.name) : ''
    const standIn = SIG_RE.test(face) ? face : this.#substrate?.pickImageForLabel?.(cube.name) ?? ''
    if (SIG_RE.test(standIn) && !candidates.includes(standIn)) candidates.push(standIn)
    for (const sig of candidates) {
      if (!live()) return
      // The page's own tiles take the hex capture itself; the rings behind
      // them are small, and a thumbnail is enough.
      const url = await this.#pictures?.urlFor(sig, cube.depth <= 1)
      if (!url) continue
      const scene = this.#scene
      if (!scene || !live()) return
      if (await scene.setPicture(cube.id, url)) return
    }
    // Nothing decodes: the cube wears its bare face. Said, because a cube may
    // have kept a face from before the picture was taken off its tile.
    if (live()) void this.#scene?.setPicture(cube.id, null)
  }

  #arrange(arrangement: CubeArrangement): void {
    // The scene frames an arrangement afresh when it changes to it, so the
    // tree is nobody's again until something in it is pressed.
    if (arrangement !== this.#arrangement) this.#treeInHand = false
    this.#arrangement = arrangement
    this.#syncEmpty()
    this.#scene?.arrange(arrangement)
    this.#syncSwitch()
    // The code under the tiles is read once the tree is asked for, not before.
    if (arrangement === 'tree') this.#reflow()
  }

  // ── reading the code (never writing) ─────────────────────────────────

  /** A new turn of reading. Every tile's code counts as unread from here; the
   *  rows already on screen stay until their new reading arrives. */
  #beginTurn(gen: number): void {
    this.#turn = { gen, making: new Set(), composing: new Set() }
    for (const code of this.#code.values()) code.makesRead = code.partsRead = false
  }

  /** May a read that began in `turn` still touch the view? The same question
   *  `#load` asks, and that the turn is still the one in hand. */
  #liveTurn(turn: ReadTurn): boolean {
    return turn === this.#turn && turn.gen === this.#gen && !!this.#mount && !!this.#scene && this.#vm()?.mode === CUBES_VIEW
  }

  #codeOf(key: string): TileCode {
    let code = this.#code.get(key)
    if (!code) {
      code = { makes: [], parts: [], makesRead: false, partsRead: false, makesKnown: false, partsKnown: false }
      this.#code.set(key, code)
    }
    return code
  }

  /** Read what the cubes make, a few tiles at a time: every cube that has a
   *  path, in either arrangement, because the pin on its output says it. */
  #pumpMakes(): void {
    const turn = this.#turn
    const structure = this.#structure
    if (!turn || !structure || !this.#liveTurn(turn)) return
    while (this.#makingOut < MAKES_AT_ONCE) {
      const cube = structure.cubes.find(candidate => {
        const key = this.#tileKeys[candidate.id]
        return !!key && !turn.making.has(key) && !this.#code.get(key)?.makesRead
      })
      if (!cube) return
      const key = this.#tileKeys[cube.id]!
      turn.making.add(key)
      this.#makingOut++
      void this.#readMakes(turn, key, cube).finally(() => {
        // Its place is free for the turn in hand, whichever turn it was read for.
        this.#makingOut--
        turn.making.delete(key)
        this.#pumpMakes()
      })
    }
  }

  /**
   * WHAT A TILE MAKES, read where it is written: ONE pass over the tile's own
   * decoration records, and the slots of its layer, through the registry of
   * views (cube-code-rows.ts makesRows). Never the grid's index of kinds: that
   * is warm only for the page being drawn, and the rings behind it read empty.
   * The same rows are the amber pin on the cube's output, the words by its
   * name, and the first rows under it in the file tree.
   */
  async #readMakes(turn: ReadTurn, key: string, cube: PlacedCube): Promise<void> {
    const live = (): boolean => this.#liveTurn(turn)
    const history = get<WalkHistory>('@diamondcoreprocessor.com/HistoryService')
    const store = get<WalkStore>('@hypercomb.social/Store')
    let rows: CodeRow[] | null = null
    try {
      const layer = history ? await this.#layerOf(cube, history) : null
      if (!live()) return
      if (layer) {
        const read = store ? await Promise.all(decorationSignatures(layer).map(sig => this.#record(sig, store))) : []
        if (!live()) return
        const records = read.filter((record): record is CodeRecord => record !== null)
        const bees = get<VisualBeeRegistry>('@diamondcoreprocessor.com/VisualBeeRegistry')?.all?.() ?? []
        rows = makesRows(records, layer, bees, this.#say)
      } else {
        rows = []
      }
    } catch {
      if (!live()) return
    }
    const code = this.#codeOf(key)
    // A read that failed leaves what was read before standing.
    if (rows) { code.makes = rows; code.makesKnown = true }
    code.makesRead = true
    this.#rowsArrived()
  }

  /** A tile's layer: the head of its own page, which answers with the layer
   *  its parent carries for a tile never stepped into; failing that, the layer
   *  the walk found it by. */
  async #layerOf(cube: PlacedCube, history: WalkHistory): Promise<PlacementLayer | null> {
    const segments = cube.segments ?? []
    const own = await history.currentLayerAt(await history.sign({ explorerSegments: () => segments })).catch(() => null)
    if (own || !SIG_RE.test(cube.sig)) return own
    return history.getLayerBySig(cube.sig).catch(() => null)
  }

  /** One decoration record, read once for every tile that carries it. */
  #record(sig: string, store: WalkStore): Promise<CodeRecord | null> {
    const held = this.#records.get(sig)
    if (held) return held
    const read = (async (): Promise<CodeRecord | null> => {
      try {
        const blob = await store.getResource(sig)
        // Its size is not asked for: a record is a pointer to what the tile
        // makes, and its few bytes beside a row would read as the size of the
        // website or the view itself.
        return blob ? readCodeRecord(sig, await blob.text()) : null
      } catch {
        return null
      }
    })()
    this.#records.set(sig, read)
    // Bytes that were not here may arrive: a miss is asked again next time.
    // The map may be another view's by then, so only this read's own entry goes.
    void read.then(record => { if (!record && this.#records.get(sig) === read) this.#records.delete(sig) })
    return read
  }

  /** Read what the shown tiles are made of, from the head of the tree down, a
   *  few at a time. Only in the file tree: while the cubes stand in 3D nothing
   *  is read for it. */
  #pumpParts(): void {
    const turn = this.#turn
    if (!turn || this.#arrangement !== 'tree' || !this.#liveTurn(turn)) return
    while (this.#composingOut < PARTS_AT_ONCE) {
      const tile = this.#codeTiles.find(candidate => !turn.composing.has(candidate.key) && !this.#code.get(candidate.key)?.partsRead)
      if (!tile) return
      turn.composing.add(tile.key)
      this.#composingOut++
      void this.#readParts(turn, tile.key, tile.segments).finally(() => {
        this.#composingOut--
        turn.composing.delete(tile.key)
        this.#pumpParts()
      })
    }
  }

  /** WHAT A TILE IS MADE OF, from the hive's own reader of composed parts
   *  (assistant/composed-parts.ts): the page and what it is made of, the card
   *  and its fields, the traits, the files. The child tiles are left out: they
   *  stand in this tree as cubes. The reader's answers are the hive's own but
   *  for one: a tile's tiles and files are read here (`#tileHeld`). */
  async #readParts(turn: ReadTurn, key: string, segments: readonly string[]): Promise<void> {
    const live = (): boolean => this.#liveTurn(turn)
    let rows: CodeRow[] | null = null
    try {
      const modules = await this.#partsModules()
      if (!live()) return
      if (modules) {
        const reader = { ...modules.hiveParts(), tile: (at: readonly string[]) => this.#tileHeld(at, modules) }
        const composition = await modules.composedParts(reader, { segments })
        if (!live()) return
        let all = partRows(composition, this.#say)
        // A page's own code: the stylesheets and scripts written into it, and
        // its markup when it was never broken into parts. The reader of
        // composed parts lists a page's FILES; what still lives inside the
        // page is read here, by the hive's own outline of a page.
        for (const page of all.filter(row => row.kind === 'page' && row.sig)) {
          // The page's files are the answer already in hand: a page whose text
          // cannot be read keeps its row, and only goes without this.
          const html = typeof reader.text === 'function' ? await reader.text(page.sig!).catch(() => null) : null
          if (!live()) return
          if (!html) continue
          const outline = modules.pageOutline(html)
          const bytes = (path: string): number => new TextEncoder().encode(modules.pagePartText(html, path) ?? '').length
          const blocks: CodePageBlock[] = []
          // A page in parts already shows its shell; its markup is that shell.
          if (!page.children?.length) blocks.push({ path: modules.MARKUP_PATH, kind: 'markup', bytes: bytes(modules.MARKUP_PATH) })
          for (const block of outline.blocks) {
            if (block.part) continue   // moved out: it is a file row already
            const path = modules.pagePartPath({ id: block.block, kind: block.kind, ...(block.type ? { type: block.type } : {}) })
            blocks.push({ path, kind: block.kind, bytes: bytes(path) })
          }
          // Markup alone is the page itself, said twice.
          if (blocks.some(block => block.kind !== 'markup')) all = withRowsUnder(all, page.key, pageBlockRows(page.sig!, blocks))
        }
        rows = all.length > PARTS_LISTED
          ? [
              ...all.slice(0, PARTS_LISTED),
              noteRow('note:more-parts', this.#t('code-tree.more-parts', '{count} more are not listed.', { count: all.length - PARTS_LISTED })),
            ]
          : all
      }
    } catch {
      if (!live()) return
    }
    const code = this.#codeOf(key)
    if (rows) { code.parts = rows; code.partsKnown = true }
    code.partsRead = true
    this.#rowsArrived()
  }

  /**
   * A TILE'S OWN TILES AND FILES, for the reader of composed parts — read
   * HERE, off the layer, and not through the hive tree reader the live reader
   * asks. That reader is the one every conversation shares, and each of its
   * reads of a tile keeps a snapshot for the assistant to check its work
   * against, in a table that holds a few hundred and drops the oldest. A sweep
   * of this tree reads more tiles than the table holds: it would push out the
   * snapshots of a conversation open beside the cubes, and the assistant's
   * next step would be refused as if the tree had changed under it. This read
   * mints nothing. It answers the same two things the same way: the tiles a
   * level holds, one per name (level-roster.ts), and the newest file of each
   * name among the tile's attachment records (cube-code-rows.ts tileFiles).
   *
   * Any path is taken, not only a cube's: the composing also asks for a child
   * that holds a part of the page. Answers, never throws: null is a tile that
   * could not be read.
   */
  async #tileHeld(segments: readonly string[], modules: PartsModules): Promise<TileHeld | null> {
    try {
      const history = get<WalkHistory>('@diamondcoreprocessor.com/HistoryService')
      const store = get<WalkStore>('@hypercomb.social/Store')
      if (!history || !store) return null
      const { layer } = await resolveLevelLayer(segments, history)
      if (!layer) return null
      const children = (await childLayersOf(layer, history, store)).map(({ name, sig }) => ({ name, sig }))
      // The hive itself carries no files, as the tree reader has it.
      const files = segments.length ? tileFiles(await modules.listAttachments(segments)) : []
      return { children, files }
    } catch {
      return null
    }
  }

  /** The hive's reader of composed parts, loaded once. Modules are not the
   *  view's state, so they outlive it. */
  #partsModules(): Promise<PartsModules | null> {
    this.#parts ??= Promise.all([
      import('../../assistant/composed-parts.js'),
      import('../../assistant/composed-parts-reader.js'),
      import('../../files/files-attachment.js'),
      import('../../files/page-parts.js'),
    ]).then(
      ([parts, reader, files, page]): PartsModules => ({
        composedParts: parts.composedParts, hiveParts: reader.hiveParts, listAttachments: files.listAttachments,
        pageOutline: page.pageOutline, pagePartPath: page.pagePartPath, pagePartText: page.pagePartText, MARKUP_PATH: page.MARKUP_PATH,
      }),
      (error: unknown) => {
        console.warn('[cubes-view] the reader of composed parts could not be loaded:', error)
        // A load that failed is not kept: the next read asks again.
        this.#parts = null
        return null
      },
    )
    return this.#parts
  }

  /** Read the running code that quotes a kind, once: the source behind a row
   *  of something a tile makes, asked for when that row is unfolded. */
  #wantSource(word: string): void {
    if (!word || this.#sources.has(word) || this.#arrangement !== 'tree') return
    const mount = this.#mount
    const reader = get<TreeReaderShape>(TREE_READER_KEY)
    // No reader yet: the row says the code is not loaded, and asks again the
    // next time the tree is laid out.
    if (!mount || !reader?.codeQuoting) return
    this.#sources.set(word, 'reading')
    const signal = (this.#abort ??= new AbortController()).signal
    void (async (): Promise<void> => {
      let rows: CodeRow[] | null = null
      try {
        const answer = await reader.codeQuoting!(word, { max: SOURCE_LINES, signal })
        // The view this was read for is gone, or is another one by now.
        if (this.#mount !== mount || signal.aborted) return
        rows = sourceRows(answer.hits)
        if (!rows.length) rows = [noteRow('note:unquoted', this.#t('cubes.code.unquoted', 'No running code quotes this.'))]
        else if (answer.more) rows.push(noteRow('note:more', this.#t('cubes.code.more', 'More lines quote it than are listed.')))
      } catch {
        if (this.#mount !== mount || signal.aborted) return
      }
      this.#sources.set(word, rows ?? 'failed')
      this.#rowsArrived()
    })()
  }

  // ── deeper than the walked rings ─────────────────────────────────────

  /** The tiles the participant opened whose own tiles are not walked yet. */
  #unwalked(nodes: readonly TreeNode[], tried: ReadonlySet<string>): TreeNode[] {
    if (!this.#deepened.size || nodes.length >= MAX_CUBES) return []
    return nodes.filter(node => {
      if (node.walked || node.childCount <= 0 || !node.segments) return false
      const key = tileRowKey(node.segments)
      return this.#deepened.has(key) && !tried.has(key)
    })
  }

  /** Walk one ring deeper under every tile the participant opened, and again
   *  under what that brings, until none is left or the cubes run out. Answers
   *  the grown list, or the very list it was given when nothing was walked. */
  async #deepen(nodes: TreeNode[], history: WalkHistory, store: WalkStore, cancelled: () => boolean): Promise<TreeNode[]> {
    let grown = nodes
    const tried = new Set<string>()
    for (;;) {
      if (cancelled()) return nodes
      const targets = this.#unwalked(grown, tried)
      if (!targets.length) return grown
      for (const target of targets) tried.add(tileRowKey(target.segments ?? []))
      try {
        grown = (await expandNodes(grown, targets.map(target => target.id), history, store, { maxNodes: MAX_CUBES, cancelled })).nodes
      } catch {
        return grown
      }
    }
  }

  /** A tile was opened past the walked rings: walk it, and stand the cubes it
   *  brings. This is the one press that builds the scene's meshes again — new
   *  tiles need new cubes — with every face that was drawn, the camera and
   *  everything unfolded left as they are. */
  async #grow(): Promise<void> {
    const walk = this.#walk
    const history = get<WalkHistory>('@diamondcoreprocessor.com/HistoryService')
    const store = get<WalkStore>('@hypercomb.social/Store')
    // A walk already growing takes up whatever is opened while it grows.
    if (!walk || !history || !store || this.#growing) return
    if (!this.#unwalked(walk.nodes, new Set()).length) return
    const gen = this.#gen
    const live = (): boolean =>
      gen === this.#gen && this.#walk === walk && !!this.#scene && this.#vm()?.mode === CUBES_VIEW
    this.#growing = true
    let nodes: TreeNode[]
    try {
      nodes = await this.#deepen(walk.nodes, history, store, () => !live())
    } finally {
      this.#growing = false
    }
    if (!live()) {
      // Another walk took this one's place while it grew. A load opens what
      // was opened by itself; this asks once more for what it could not know of.
      if (this.#walk && this.#walk !== walk) void this.#grow()
      return
    }
    if (nodes === walk.nodes) { this.#reflow(); return }
    this.#walk = { ...walk, nodes }
    if (!this.#stand()) return
    this.#dress()
    this.#syncBar(walk.place, walk.truncated)
    this.#paint()
  }

  // ── names (DOM text) ─────────────────────────────────────────────────

  #syncNames(): void {
    const mount = this.#mount
    if (!mount) return
    for (const held of this.#nameEls.values()) held.el.remove()
    this.#nameEls.clear()
    for (const cube of this.#structure?.cubes ?? []) {
      const el = document.createElement('div')
      el.className = 'hc-cubes-name'
      el.style.display = 'none'
      // In the file tree a tile's row folds and unfolds here. It is the one
      // part of a name that takes a press.
      const twisty = document.createElement('span')
      twisty.className = 'mat-sym hc-cubes-twisty'
      twisty.setAttribute('role', 'button')
      twisty.setAttribute('data-press', 'tile')
      // Hidden, never removed: a name with no twisty keeps the twisty's place,
      // so the names of one column line up and none steps aside when its
      // tile's code arrives.
      twisty.style.visibility = 'hidden'
      const key = this.#tileKeys[cube.id]
      if (key) this.#presses.set(twisty, { what: 'tile', key })
      const name = document.createElement('span')
      name.textContent = this.#titleOf(cube)
      const made = document.createElement('span')
      made.className = 'hc-cubes-makes'
      made.style.display = 'none'
      el.append(twisty, name, made)
      mount.names.appendChild(el)
      this.#nameEls.set(cube.id, { el, twisty, made })
    }
  }

  /** Has the tile's row a twisty, and which way does it point? A tile has one
   *  when it holds tiles or has rows of code. A tile the participant folded
   *  keeps it whatever has been read since: what a folded tile is made of is
   *  not read, and a fold with nothing to press could never be undone. */
  #twistyOf(cube: PlacedCube): 'open' | 'closed' | null {
    const key = this.#tileKeys[cube.id]
    if (!key) return null
    const code = this.#code.get(key)
    const under = cube.childCount > 0 || !!code?.makes.length || !!code?.parts.length || this.#tileFolded.has(key)
    if (!under) return null
    return this.#tileOpen(cube) ? 'open' : 'closed'
  }

  /** What a tile makes, in words: the names of the rows its records gave. */
  #wordsOf(cube: PlacedCube): string[] {
    const key = this.#tileKeys[cube.id]
    const words: string[] = []
    for (const row of (key ? this.#code.get(key)?.makes : undefined) ?? []) {
      if (!words.includes(row.name)) words.push(row.name)
    }
    return words
  }

  /** Each name's twisty, and what its tile makes, as they stand now. */
  #syncMarks(): void {
    for (const cube of this.#structure?.cubes ?? []) {
      const held = this.#nameEls.get(cube.id)
      if (!held) continue
      const twisty = this.#twistyOf(cube)
      // A tile on the way down to the place folds only its code: shut, its
      // twisty is the glyph for code and not a chevron, which would say the
      // branch standing open under it is closed.
      const drawn = twisty === null ? '' : twisty === 'open' ? 'expand_more' : cube.depth < 0 ? 'code' : 'chevron_right'
      if (held.twisty.textContent !== drawn) held.twisty.textContent = drawn
      held.twisty.style.visibility = drawn ? '' : 'hidden'
      held.el.classList.toggle('hc-cubes-leaf', !drawn)
      if (twisty) {
        held.twisty.setAttribute('aria-expanded', String(twisty === 'open'))
        held.twisty.setAttribute('aria-label', twisty === 'open'
          ? this.#t('cubes.code.fold', 'Fold')
          : this.#t('code-tree.unfold', 'Unfold'))
      }
      const words = this.#wordsOf(cube).join(' · ')
      if (held.made.textContent !== words) held.made.textContent = words
      held.made.style.display = words ? '' : 'none'
    }
  }

  /** The pin on each cube's output: amber where the tile makes something. */
  #syncOutputs(): void {
    const structure = this.#structure
    const scene = this.#scene
    if (!structure || !scene) return
    const outputs = new Map<number, CubeOutput>()
    for (const cube of structure.cubes) {
      const key = this.#tileKeys[cube.id]
      if (key && this.#code.get(key)?.makes.length) outputs.set(cube.id, 'makes')
    }
    const word = [...outputs.keys()].join(',')
    if (word === this.#outputsWord) return
    this.#outputsWord = word
    scene.setOutputs(outputs)
  }

  #titleOf(cube: PlacedCube): string {
    // The hive's own root has no name to give (its layer answers '/').
    if (!cube.segments?.length) return this.#t('cubes.root', 'Hive')
    return titleForLabel(cube.name) || cube.name
  }

  /** The scene drew a frame: where it says a cube stands is true again, and
   *  everything laid against the cubes is laid from it. */
  readonly #sceneDrew = (): void => {
    this.#undrawn = false
    this.#placeNames()
  }

  #placeNames(): void {
    const mount = this.#mount
    const scene = this.#scene
    if (!mount || !scene) return
    // On the page a name sits under its cube; in the file tree it sits beside
    // its row, the way a file's name sits beside its icon.
    const beside = this.#arrangement === 'tree'
    const least = beside ? NAME_MIN_TREE_PX : NAME_MIN_PX
    mount.names.classList.toggle('hc-cubes-beside', beside)
    for (const [id, { el }] of this.#nameEls) {
      const at = scene.project(id)
      if (!at?.visible || (at.size < least && id !== this.#hover)) {
        if (el.style.display !== 'none') el.style.display = 'none'
        continue
      }
      if (el.style.display !== '') el.style.display = ''
      el.style.transform = beside
        ? `translate(${Math.round(at.x + at.size * 0.78)}px, ${Math.round(at.y)}px) translate(0, -50%)`
        : `translate(${Math.round(at.x)}px, ${Math.round(at.y + at.size * 0.62)}px) translate(-50%, 0)`
    }
    this.#placeHoverLine()
    this.#placeRows()
  }

  #placeHoverLine(): void {
    const mount = this.#mount
    const scene = this.#scene
    if (!mount || !scene) return
    const cube = this.#hover === null ? undefined : this.#structure?.cubes[this.#hover]
    const at = cube ? scene.project(cube.id) : null
    if (!cube || !at?.visible) { mount.hoverLine.style.display = 'none'; return }
    const parts = [this.#titleOf(cube)]
    if (cube.childCount > 0) parts.push(this.#t('cubes.holds', '{n} inside', { n: cube.childCount }))
    const makes = this.#wordsOf(cube)
    if (makes.length) parts.push(this.#t('cubes.makes', 'makes {what}', { what: makes.join(', ') }))
    mount.hoverLine.textContent = parts.join(' — ')
    mount.hoverLine.style.display = ''
    mount.hoverLine.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y - at.size * 0.7)}px) translate(-50%, -100%)`
  }

  // ── the rows of code (DOM text) ──────────────────────────────────────

  /**
   * Lay the rows of code against the cubes. Only while the scene has come to
   * rest flat on its side: there a row down is one step down the screen, so a
   * tile's rows stand by plain arithmetic from where its cube is drawn
   * (cube-structure.ts codeRowOffset). Only the rows on screen have an
   * element, and none is drawn when a row is too short to read.
   */
  #placeRows(): void {
    const mount = this.#mount
    const scene = this.#scene
    if (!mount || !scene) return
    const metrics = scene.treeMetrics()
    const pitch = metrics.edge * TREE_ROW
    if (this.#arrangement === 'tree') {
      // Said on the view, not on the rows: a tile's name beside its cube
      // follows the same height, so it fits a row as short as the rows of code.
      const step = Math.round(pitch * 10) / 10
      if (step !== this.#rowPitch) {
        this.#rowPitch = step
        mount.host.style.setProperty('--hc-cubes-row', `${step}px`)
      }
    }
    if (this.#arrangement !== 'tree' || !metrics.settled || pitch < CODE_ROW_MIN_PX) {
      if (mount.rows.style.display !== 'none') mount.rows.style.display = 'none'
      // Rows that are not shown keep no element.
      if (this.#rowEls.size) {
        for (const held of this.#rowEls.values()) held.el.remove()
        this.#rowEls.clear()
      }
      return
    }
    // Asked between a new layout and the frame that draws it (a pointer moved):
    // the rows on screen stay with the cubes on screen until that frame.
    if (this.#undrawn) return
    if (mount.rows.style.display !== '') mount.rows.style.display = ''
    const seen = new Set<string>()
    for (const tile of this.#codeTiles) {
      if (!tile.rows.length) continue
      const at = scene.project(tile.id)
      if (!at) continue
      // Row `position` stands (position + 1) steps under its tile.
      const first = Math.max(0, Math.ceil((0 - pitch - at.y) / pitch) - 1)
      const last = Math.min(tile.rows.length - 1, Math.floor((metrics.height + pitch - at.y) / pitch) - 1)
      for (let position = first; position <= last; position++) {
        const row = tile.rows[position]!
        const off = codeRowOffset(position, row.depth, metrics.edge)
        // A row begins where a cube of its level would: half an edge left of
        // the middle of its column.
        const x = at.x + off.x - metrics.edge / 2
        if (x > metrics.width) continue
        let held = this.#rowEls.get(row.key)
        if (!held) {
          const el = document.createElement('div')
          mount.rows.appendChild(el)
          held = { el, shown: null, room: -1 }
          this.#rowEls.set(row.key, held)
        }
        // Every layout hands out new rows-as-drawn for the same rows: an
        // element is filled again only when what it draws changed.
        const was = held.shown
        if (!was || was.row !== row.row || was.open !== row.open || was.hasChildren !== row.hasChildren || was.depth !== row.depth) {
          this.#fillRow(held.el, row)
        }
        held.shown = row
        // A row ends at the view's right edge at the latest: its name then
        // ends in an ellipsis there, where the edge would only slice it.
        const room = Math.max(0, Math.round(metrics.width - x))
        if (room !== held.room) {
          held.room = room
          held.el.style.maxWidth = `min(46rem, 86vw, ${room}px)`
        }
        held.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(at.y + off.y)}px) translate(0, -50%)`
        seen.add(row.key)
      }
    }
    for (const [key, held] of this.#rowEls) {
      if (seen.has(key)) continue
      held.el.remove()
      this.#rowEls.delete(key)
    }
  }

  /** Draw one row: its twisty when it unfolds, its glyph, its name, a quiet
   *  word for its kind, and how it stands or how large it is. */
  #fillRow(el: HTMLDivElement, shown: VisibleCodeRow): void {
    const row = shown.row
    el.className = `hc-cubes-row hc-cubes-row-${row.kind}`
    el.replaceChildren()
    el.setAttribute('role', 'treeitem')
    el.setAttribute('aria-level', String(shown.depth + 1))
    if (shown.hasChildren) el.setAttribute('aria-expanded', String(shown.open))
    else el.removeAttribute('aria-expanded')
    el.title = row.path ?? row.sig ?? ''
    // A row that unfolds folds and unfolds wherever it is pressed; one with
    // nothing under it opens what it is.
    this.#takes(el, shown.hasChildren ? 'fold' : row.opens ? 'open' : null, shown.key)

    const span = (className: string, text: string): HTMLSpanElement => {
      const part = document.createElement('span')
      part.className = className
      part.textContent = text
      return part
    }
    const twisty = span('mat-sym hc-cubes-twisty', shown.hasChildren ? (shown.open ? 'expand_more' : 'chevron_right') : '')
    twisty.setAttribute('aria-hidden', 'true')
    el.append(twisty)
    if (row.glyph) {
      const drawn = span('mat-sym hc-cubes-glyph', row.glyph)
      drawn.setAttribute('aria-hidden', 'true')
      // A row that unfolds may be something to open as well (a page, a source
      // file): its glyph opens it, the way a tile's cube enters the tile.
      if (shown.hasChildren && row.opens) {
        this.#takes(drawn, 'open', shown.key)
        drawn.title = this.#t('cubes.code.open', 'Open')
      }
      el.append(drawn)
    }
    el.append(span('hc-cubes-row-name', row.name))
    // A row that goes by its kind's own word (a website named “Website”) does
    // not say it twice.
    const kind = this.#kindWord(row)
    if (kind && kind.toLocaleLowerCase() !== row.name.toLocaleLowerCase()) el.append(span('hc-cubes-row-tail', kind))
    if (row.tail) el.append(span('hc-cubes-row-tail', row.tail))
    const state = row.state ? partStateWord(row.state) : null
    const end = state ? this.#t(state.key, state.fallback) : sizeWords(row.size ?? -1)
    if (end) el.append(span('hc-cubes-row-tail', end))
  }

  /** Say what a press on an element does, or that it takes none. */
  #takes(el: Element, what: Press['what'] | null, key: string): void {
    if (!what) {
      el.removeAttribute('data-press')
      this.#presses.delete(el)
      return
    }
    el.setAttribute('data-press', what)
    this.#presses.set(el, { what, key })
  }

  /** The quiet word for what a row is, where neither its name nor its tail
   *  already says it. A part the hive has a word for carries that word from
   *  the code tree's own catalog keys (cube-code-rows.ts partRows). */
  #kindWord(row: CodeRow): string {
    switch (row.kind) {
      case 'view': return this.#t('cubes.kind.view', 'view')
      case 'website': return this.#t('cubes.kind.website', 'website')
      case 'behaviour': return this.#t('cubes.kind.behaviour', 'behaviour')
      case 'shell': return this.#t('cubes.kind.shell', 'shell')
      case 'trait': return this.#t('cubes.kind.trait', 'trait')
      case 'field': return this.#t('cubes.kind.field', 'field')
      case 'file': return this.#t('cubes.kind.file', 'file')
      default: return ''
    }
  }

  // ── presses on rows ──────────────────────────────────────────────────

  /** What a press that began on this element does, if it is a row's. */
  #pressAt(target: EventTarget | null): Press | null {
    const el = (target as Element | null)?.closest?.('[data-press]')
    return el ? this.#presses.get(el) ?? null : null
  }

  #pressed(press: Press): void {
    if (press.what === 'tile') {
      this.#treeInHand = true
      this.#toggleTile(press.key)
      return
    }
    // The tree may have been laid anew since the press began.
    const shown = this.#rowByKey.get(press.key)
    if (!shown) return
    if (press.what === 'open') {
      if (shown.row.opens) void this.#openCode(shown.row.opens)
      return
    }
    if (!shown.hasChildren) return
    this.#treeInHand = true
    // A source that could not be read is asked for again when its row is opened.
    const word = shown.row.lazy ? shown.row.word ?? '' : ''
    if (word && !shown.open && this.#sources.get(word) === 'failed') this.#sources.delete(word)
    toggleRowOpen(shown.key, shown.row, this.#opened, this.#closed)
    this.#reflow()
  }

  /** Fold a tile's row, or unfold it. Folding hides everything under it in
   *  the file tree alone; opening a tile whose own tiles were never walked
   *  walks them. */
  #toggleTile(key: string): void {
    const id = this.#idOfKey.get(key)
    const cube = id === undefined ? undefined : this.#structure?.cubes[id]
    if (!cube) return
    if (cube.depth < 0) {
      if (this.#lineageOpened.has(key)) this.#lineageOpened.delete(key)
      else this.#lineageOpened.add(key)
    } else if (this.#tileOpen(cube)) {
      this.#tileFolded.add(key)
    } else {
      this.#tileFolded.delete(key)
      if (!cube.walked && cube.childCount > 0) {
        this.#deepened.add(key)
        void this.#grow()
      }
    }
    this.#reflow()
  }

  /** Open what a row stands for in the hive's own inspect surface: a file or
   *  a resource, a source file at a line, a kind and the code that quotes it.
   *  That surface is loaded when a row is first pressed, not with the cubes. */
  async #openCode(opens: CodeRowOpens): Promise<void> {
    const mount = this.#mount
    try {
      const { openChatCode } = await import('../../assistant/chat-code.js')
      // Left, or left and opened again, while it loaded: the press belonged
      // to a view that is gone.
      if (!mount || this.#mount !== mount) return
      await openChatCode(opens)
    } catch (error) {
      console.warn('[cubes-view] the code could not be opened:', error)
    }
  }

  // ── gestures ─────────────────────────────────────────────────────────

  readonly #onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    const delta = event.deltaMode === 0 ? event.deltaY : event.deltaY * 40
    this.#scene?.zoomAt(event.clientX, event.clientY, Math.exp(delta * 0.0015))
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    if (!this.#scene || (event.target as Element | null)?.closest?.('.hc-cubes-bar')) return
    this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    try { (event.currentTarget as Element).setPointerCapture(event.pointerId) } catch { /* not capturable */ }
    if (this.#pointers.size === 2) {
      const [a, b] = [...this.#pointers.values()]
      this.#pinch = { distance: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1 }
      this.#drag = null
      return
    }
    if (this.#pointers.size > 2) return
    if (event.button !== 0 && event.button !== 2) return
    const orbit = event.button === 2 || (event.button === 0 && event.shiftKey)
    // A press that begins on a row is still a drag if it moves: the rows lie
    // over the scene and must not stop it being moved. What the row does is
    // kept for a press that never moves.
    const press = event.button === 0 && !orbit ? this.#pressAt(event.target) : null
    this.#drag = { button: event.button, orbit, x: event.clientX, y: event.clientY, moved: false, press }
    if (event.button === 2) this.#rightDragged = false
  }

  readonly #onPointerMove = (event: PointerEvent): void => {
    const scene = this.#scene
    if (!scene) return
    if (this.#pointers.has(event.pointerId)) this.#pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (this.#pinch && this.#pointers.size === 2) {
      const [a, b] = [...this.#pointers.values()]
      const distance = Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1
      scene.zoomAt((a!.x + b!.x) / 2, (a!.y + b!.y) / 2, this.#pinch.distance / distance)
      this.#pinch.distance = distance
      return
    }
    const drag = this.#drag
    if (drag) {
      const dx = event.clientX - drag.x
      const dy = event.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_SLOP) return
      drag.moved = true
      if (drag.button === 2) this.#rightDragged = true
      drag.x = event.clientX
      drag.y = event.clientY
      if (drag.orbit) scene.orbit(dx, dy)
      else scene.pan(dx, dy)
      return
    }
    if (event.pointerType === 'touch') return
    // Over a row the pointer is on the row, not on a cube behind it.
    this.#setHover(this.#pressAt(event.target) ? null : scene.pick(event.clientX, event.clientY))
  }

  readonly #onPointerUp = (event: PointerEvent): void => {
    const drag = this.#drag
    const wasPinch = this.#pinch !== null
    this.#pointers.delete(event.pointerId)
    if (this.#pointers.size < 2) this.#pinch = null
    if (this.#pointers.size === 0) this.#drag = null
    // A press that never moved is a click: left goes IN, as on the grid.
    if (event.type !== 'pointerup' || wasPinch || !drag || drag.moved || drag.button !== 0 || drag.orbit) return
    // On a row it is the row's: fold, unfold, or open what it stands for.
    if (drag.press) { this.#pressed(drag.press); return }
    const id = this.#scene?.pick(event.clientX, event.clientY)
    if (id === null || id === undefined) return
    const cube = this.#structure?.cubes[id]
    if (cube) this.#enter(cube)
  }

  /** Enter a tile. A tile of the page goes through the grid's own enter (the
   *  same readiness gates, references and flattened tiles as a press on a
   *  hexagon); a tile deeper in the structure is walked to by its path. */
  #enter(cube: PlacedCube): void {
    const segments = cube.segments
    if (!segments || cube.id === this.#structure?.place) return
    const place = this.#place()
    // A cube on the lineage above is a step back out: the view comes along.
    if (cube.depth < 0) {
      get<ViewBeeShape>('@diamondcoreprocessor.com/ViewBee')?.holdSurfaceOnce?.()
      get<NavigationShape>('@hypercomb.social/Navigation')?.goRaw?.(segments)
      return
    }
    if (!segments.length) return
    const onPage = cube.depth === 1 && segments.length === place.length + 1 && startsWith(segments, place)
    if (onPage) EffectBus.emit('tile:enter-request', { label: cube.name })
    else get<NavigationShape>('@hypercomb.social/Navigation')?.goRaw?.(segments)
  }

  #setHover(id: number | null): void {
    // The place itself is where you already stand: nothing to enter.
    const next = id === this.#structure?.place ? null : id
    if (next === this.#hover) return
    this.#hover = next
    this.#scene?.setHover(next)
    if (this.#mount) this.#mount.host.style.cursor = next === null ? '' : 'pointer'
    this.#placeNames()
  }

  /** A right-DRAG turned the structure, so it claims the gesture; a plain
   *  right-click is left to the BackGesture service — the way out, as
   *  everywhere. */
  readonly #onContextMenu = (event: MouseEvent): void => {
    if (isLongPressMenu(event)) return
    if (this.#rightDragged) {
      event.preventDefault()
      this.#rightDragged = false
    }
  }

  // ── chrome ───────────────────────────────────────────────────────────

  #syncBar(place: readonly string[], truncated: boolean): void {
    const mount = this.#mount
    if (!mount) return
    const label = place[place.length - 1] ?? ''
    mount.title.textContent = label ? (titleForLabel(label) || label) : this.#t('cubes.root', 'Hive')
    const n = this.#structure?.cubes.filter(cube => cube.depth >= 1).length ?? 0
    mount.count.textContent = truncated
      ? this.#t('cubes.count.first', 'the first {n} tiles', { n })
      : this.#t('cubes.count', '{n} tiles', { n })
    this.#syncSwitch()
  }

  #syncSwitch(): void {
    const mount = this.#mount
    if (!mount) return
    mount.page.setAttribute('aria-pressed', String(this.#arrangement === 'page'))
    mount.tree.setAttribute('aria-pressed', String(this.#arrangement === 'tree'))
  }

  #notice(text: string): void {
    const notice = this.#mount?.notice
    if (!notice) return
    notice.textContent = text
    notice.style.display = text ? '' : 'none'
  }

  #build(): Mount {
    const host = document.createElement('div')
    host.className = 'hc-cubes-view'
    host.id = 'hc-cubes-view-host'
    // Opt out of the always-on hex wheel-zoom handler: this view owns the wheel.
    host.setAttribute('data-consumes-wheel', '')
    const style = document.createElement('style')
    style.textContent = CUBES_CSS
    host.appendChild(style)

    const stage = document.createElement('div')
    stage.className = 'hc-cubes-stage'
    // The rows of code in the file tree. They lie over the scene and take no
    // listener of their own: the wheel and a drag over them reach the host's
    // handlers below, and so does the press that a row answers.
    const rows = document.createElement('div')
    rows.className = 'hc-cubes-rows'
    rows.setAttribute('role', 'tree')
    rows.style.display = 'none'
    const names = document.createElement('div')
    names.className = 'hc-cubes-names'
    const hoverLine = document.createElement('div')
    hoverLine.className = 'hc-cubes-hover'
    hoverLine.style.display = 'none'
    names.appendChild(hoverLine)
    const notice = document.createElement('div')
    notice.className = 'hc-cubes-notice'
    notice.style.display = 'none'

    const bar = document.createElement('div')
    bar.className = 'hc-cubes-bar'
    const title = document.createElement('span')
    title.className = 'hc-cubes-title'
    const count = document.createElement('span')
    count.className = 'hc-cubes-dim'
    const button = (text: string, onClick: () => void): HTMLButtonElement => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = text
      b.addEventListener('click', onClick)
      return b
    }
    const switcher = document.createElement('span')
    switcher.className = 'hc-cubes-switch'
    const page = button(this.#t('cubes.page', '3D'), () => this.#arrange('page'))
    const tree = button(this.#t('cubes.tree', 'Side'), () => this.#arrange('tree'))
    switcher.append(page, tree)
    const legend = document.createElement('span')
    legend.className = 'hc-cubes-legend'
    for (const [key, fallback] of [['in', 'input'], ['out', 'output'], ['made', 'makes a face']] as const) {
      const item = document.createElement('span')
      item.className = `hc-cubes-key hc-cubes-key-${key}`
      item.textContent = this.#t(`cubes.key.${key}`, fallback)
      legend.appendChild(item)
    }
    const leave = button(this.#t('cubes.leave', 'Leave'), () => this.#leave())
    bar.append(title, count, switcher, legend, leave)

    host.append(stage, rows, names, notice, bar)
    host.addEventListener('wheel', this.#onWheel, { passive: false })
    host.addEventListener('pointerdown', this.#onPointerDown)
    host.addEventListener('pointermove', this.#onPointerMove)
    host.addEventListener('pointerup', this.#onPointerUp)
    host.addEventListener('pointercancel', this.#onPointerUp)
    host.addEventListener('pointerleave', () => { if (!this.#drag) this.#setHover(null) })
    host.addEventListener('contextmenu', this.#onContextMenu)
    return { host, stage, names, rows, hoverLine, notice, title, count, page, tree }
  }

  /** Localised text with an inline fallback. The shell's `t()` answers the
   *  RAW KEY on a miss, so the fallback is chosen on `value === key`, and is
   *  interpolated too — a literal "{n}" on screen is a bug. */
  #t(key: string, fallback: string, params?: Record<string, string | number>): string {
    const value = get<I18nShape>(I18N_IOC_KEY)?.t?.(key, params)
    if (value && value !== key) return value
    if (!params) return fallback
    return fallback.replace(/\{(\w+)\}/g, (whole, token: string) =>
      token in params ? String(params[token]) : whole)
  }
}

// The ground is the theme's own (`--md-surface`) under a soft vignette, and
// OPAQUE: the shell's boot underlay must not show through. The WebGL canvas
// stays alpha so this ground is what sits behind the cubes.
//
// The rows of code are written in the theme's own ink, on a wash of the
// theme's own ground: a light hive and a dark one both read them, where the
// tile names keep their dark chips. Their text follows the height a row is
// drawn at (`--hc-cubes-row`, set on the view as the scene zooms), between two
// sizes it never leaves — and so does a tile's name beside its cube, which
// stands on a row of the same height.
const CUBES_CSS = `
.hc-cubes-view{position:fixed;top:0;bottom:0;left:var(--hc-inset-left,0px);right:var(--hc-inset-right,0px);z-index:${Z_BASE};overflow:hidden;outline:none;
 background:radial-gradient(130% 100% at 50% 45%,transparent 52%,rgba(0,0,0,.42) 100%),var(--md-surface,#10161d);color:#d8e6ee;font-family:inherit;overscroll-behavior:contain;touch-action:none;-webkit-user-select:none;user-select:none;
 --hc-cubes-text:clamp(.62rem,calc(var(--hc-cubes-row,21px)*.6),.8rem)}
.hc-cubes-stage{position:absolute;inset:0}
.hc-cubes-names{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.hc-cubes-name{position:absolute;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:.1rem;max-width:10rem;padding:.1rem .4rem;border-radius:var(--hc-radius-control,2px);
 background:rgba(8,12,18,.55);color:rgba(232,240,244,.94);font-size:.8rem;line-height:1.25;will-change:transform}
.hc-cubes-name>span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hc-cubes-beside .hc-cubes-name{flex-direction:row;align-items:baseline;gap:.4rem;max-width:16rem;padding-block:0;font-size:var(--hc-cubes-text);line-height:1.2}
.hc-cubes-beside .hc-cubes-leaf{background:none}
.hc-cubes-beside .hc-cubes-leaf>span:not(.hc-cubes-twisty):not(.hc-cubes-makes){padding:0 .4rem;margin-left:-.4rem;border-radius:var(--hc-radius-control,2px);background:rgba(8,12,18,.55)}
.hc-cubes-makes{color:#ffc56e;font-size:.7rem}
.hc-cubes-beside .hc-cubes-makes{font-size:calc(var(--hc-cubes-text)*.9)}
.hc-cubes-view .hc-cubes-twisty{flex:0 0 auto;width:1rem;font-size:calc(var(--hc-cubes-text)*1.25);line-height:1;text-align:center;overflow:visible}
.hc-cubes-name .hc-cubes-twisty{align-self:center;margin:0 -.15rem 0 -.25rem;pointer-events:auto;cursor:pointer;color:rgba(232,240,244,.78)}
.hc-cubes-name .hc-cubes-twisty:hover{color:#fff}
.hc-cubes-names:not(.hc-cubes-beside) .hc-cubes-twisty{display:none!important}
.hc-cubes-rows{position:absolute;inset:0;pointer-events:none;overflow:hidden;font-size:var(--hc-cubes-text);line-height:1.2;color:var(--md-on-surface,#d8e6ee)}
.hc-cubes-row{position:absolute;left:0;top:0;display:flex;align-items:center;gap:.3rem;box-sizing:border-box;height:min(var(--hc-cubes-row,24px),1.7rem);max-width:min(46rem,86vw);
 padding:0 .5rem 0 .1rem;border-radius:var(--hc-radius-control,2px);white-space:nowrap;will-change:transform;
 background:color-mix(in srgb,var(--md-surface,#10161d) 72%,transparent)}
.hc-cubes-row[data-press]{pointer-events:auto;cursor:pointer}
.hc-cubes-row[data-press]:hover{background:color-mix(in srgb,var(--md-on-surface,#d8e6ee) 10%,var(--md-surface,#10161d))}
.hc-cubes-row>span{flex:0 0 auto}
.hc-cubes-row>.hc-cubes-row-name{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.hc-cubes-row .hc-cubes-twisty{color:var(--md-on-surface-var,rgba(216,230,238,.66))}
.hc-cubes-row .hc-cubes-glyph{font-size:calc(var(--hc-cubes-text)*1.35);line-height:1;color:var(--md-on-surface-var,rgba(216,230,238,.66))}
.hc-cubes-row .hc-cubes-glyph[data-press]:hover{color:var(--md-primary,#7eb6d6)}
.hc-cubes-row-view .hc-cubes-glyph,.hc-cubes-row-website .hc-cubes-glyph,.hc-cubes-row-behaviour .hc-cubes-glyph{color:color-mix(in srgb,#ffa21f 82%,var(--md-on-surface,#d8e6ee))}
.hc-cubes-row-tail{color:var(--md-on-surface-var,rgba(216,230,238,.66));font-size:calc(var(--hc-cubes-text)*.9)}
.hc-cubes-row-line>.hc-cubes-row-name{font-family:var(--hc-mono,ui-monospace,monospace);color:var(--md-on-surface-var,rgba(216,230,238,.8))}
.hc-cubes-row-note>.hc-cubes-row-name,.hc-cubes-row-more>.hc-cubes-row-name{color:var(--md-on-surface-faint,rgba(216,230,238,.55));font-style:italic}
.hc-cubes-hover{position:absolute;left:0;top:0;padding:.3rem .6rem;border-radius:var(--hc-radius-floating,4px);background:rgba(8,12,18,.9);border:1px solid rgba(126,182,214,.35);
 color:#e8f0f4;font-size:.8rem;line-height:1.3;white-space:nowrap;box-shadow:0 .4rem 1.2rem rgba(0,0,0,.45)}
.hc-cubes-notice{position:absolute;top:1rem;left:50%;transform:translateX(-50%);max-width:min(40rem,92vw);padding:.6rem .9rem;border-radius:var(--hc-radius-floating,4px);
 background:rgba(8,12,18,.94);border:1px solid rgba(126,182,214,.4);color:#e8f0f4;font-size:.85rem;line-height:1.4;text-align:center}
.hc-cubes-bar{position:absolute;left:50%;bottom:max(1rem,env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:flex;align-items:center;gap:.75rem;flex-wrap:wrap;justify-content:center;
 max-width:calc(100% - 2rem);box-sizing:border-box;padding:.45rem .8rem;border-radius:var(--hc-radius-floating,4px);background:rgba(10,15,21,.72);border:1px solid rgba(126,182,214,.2);
 backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);font-size:.8rem;line-height:1.2;cursor:default}
.hc-cubes-title{color:#e8f0f4;font-weight:600;max-width:14rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hc-cubes-dim{color:rgba(216,230,238,.55)}
.hc-cubes-switch{display:flex;gap:.15rem}
.hc-cubes-legend{display:flex;gap:.6rem;color:rgba(216,230,238,.7)}
.hc-cubes-key::before{content:'';display:inline-block;width:.55rem;height:.55rem;margin-right:.3rem;vertical-align:-.02rem;background:var(--k)}
.hc-cubes-key-in{--k:#19c7d6}.hc-cubes-key-out{--k:#7eb6d6}.hc-cubes-key-made{--k:#ffa21f}
.hc-cubes-bar button{min-height:2rem;padding:.25rem .55rem;border:0;border-radius:var(--hc-radius-control,2px);background:none;color:rgba(216,230,238,.85);font:inherit;cursor:pointer}
.hc-cubes-bar button:hover{background:rgba(126,182,214,.12);color:#fff}
.hc-cubes-bar button[aria-pressed="true"]{background:rgba(126,182,214,.22);color:#fff}
.hc-cubes-bar button:focus-visible{outline:2px solid rgb(126,182,214);outline-offset:2px}
@media(max-width:560px){.hc-cubes-legend{display:none}}
`

const _cubesView = new CubesViewDrone()
window.ioc.register('@diamondcoreprocessor.com/CubesViewDrone', _cubesView)
