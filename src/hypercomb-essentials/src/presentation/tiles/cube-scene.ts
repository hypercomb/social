// presentation/tiles/cube-scene.ts
//
// THE CUBE SCENE — the structure (cube-structure.ts) drawn in 3D.
//
// Pixels only. What the cubes ARE and where each arrangement stands them is
// the structure; what a click does is the drone's business
// (cubes-view.drone.ts). This file draws what it is handed and answers two
// questions about the drawing: which cube is under this point (`pick`), and
// where on screen does this cube stand (`project`) — the second is what lets
// the tile NAMES stay DOM text over the scene.
//
// EVERY CUBE KEEPS ITS TILE'S PICTURE, on all six faces. A face is drawn once
// per tile: the picture inset in a dark face, its edge feathered so it does
// not stop abruptly, a thin rounded liner round it. The border is the face's
// own design, the same on every side — never a part standing off the cube. The
// faces are lit by a lamp that travels with the camera, which is what makes a
// block of pictures read as a solid.
//
// THE INPUT is a small pin in the middle of the front face — the face a tile
// is entered through. THE OUTPUT is a pin on the back face, and a link runs
// from it to the input of each tile it holds: out, across, in, square at the
// turns. Seen from the side that is a pin on a square's left edge, one on its
// right, and the elbows of a file tree between.
//
// THE SHIFT FROM THE HEXAGONS is one shape, not two: the body's outline is
// twelve points that stand on the tile's hexagon when the view opens and on a
// square when it has settled, while the slab thickens to a cube. All cubes
// share that one shape, so the whole page turns together.
//
// The renderer is Pixi's own 3D (`@pixi/3d`) on a Pixi application this view
// owns; the module namespace is handed in, never imported (see lift-scene.ts
// for why a lazily loaded 3D view cannot sit on the hive's own stage). Render
// on demand: a frame is drawn only when something changed or is moving.

import * as PIXI from 'pixi.js'
import { Application, CanvasSource, Matrix, Texture } from 'pixi.js'
import type * as P from '@pixi/3d'
import { limbColor } from './tree-layout.js'
import {
  OUTLINE_POINTS, TREE_EDGE, TREE_ROW, cubeFaceKey, fitTree, morphOutline, poseAt, sameFit, squareCover, squareOutline,
  type CubeArrangement, type CubePose, type CubeStructure, type PlacedCube,
} from './cube-structure.js'
import { bridgeNoEvalPixi } from './pixi3d-no-eval.js'

type Pixi3D = typeof import('@pixi/3d')

export type CubeSceneCreate =
  | { readonly ok: true; readonly scene: CubeScene }
  | { readonly ok: false; readonly reason: 'webgl' | 'renderer' }

/** What a cube's output says: it makes a face of its own (a website, a view,
 *  a behaviour), it holds tiles, or nothing comes out of it yet. */
export type CubeOutput = 'makes' | 'holds' | 'none'

const INPUT_COLOUR = 0x19c7d6   // teal — what goes in
const OUTPUT_COLOUR: Readonly<Record<CubeOutput, number>> = {
  makes: 0xffa21f,              // amber — a face of its own comes out
  holds: 0x7eb6d6,              // steel — its tiles come out
  none: 0x3a4a58,
}
const TRUNK_COLOUR = 0x9fb4c2

/** Half the thickness of the hexagon slab the shape starts as, in cube edges. */
const SLAB_HALF = 0.07
/** The collar stands this far off the front face, the stud this far off the back. */
const COLLAR_DEPTH = 0.045
const STUD_DEPTH = 0.045
/** A port is a small pin in the middle of its face. */
const PORT_SIDE = 0.12
/** Straight runs per link: out, across, in. */
const LINK_PIECES = 3

const FOV_PAGE = 40
/** The lens the swing to the side ends on, just before the view goes flat. */
const FOV_TREE = 9
const PAGE_YAW = 0.62
const PAGE_PITCH = 0.4
const TREE_YAW = Math.PI / 2
const MORPH_MS = 700
const SWING_MS = 900
const ARRANGE_MS = 900

const VERTS_BODY = 2 * (OUTLINE_POINTS + 1) + 4 * OUTLINE_POINTS
const VERTS_RIM = 4 * OUTLINE_POINTS + 8

type Tween = { from: number; to: number; start: number; duration: number }
type Vec = { x: number; y: number; z: number }

type CubeMesh = {
  /** Where the cube stands. Handed in again when the file tree is laid anew
   *  (`repose`): the mesh stays, only its poses change. */
  cube: PlacedCube
  readonly group: P.Container3D
  readonly body: P.Mesh3D
  readonly bodyMat: P.Material3D
  readonly rimMat: P.FlatMaterial
  readonly collar: P.Mesh3D
  readonly stud: P.Mesh3D
  texture: Texture | null
  /** The picture the face was drawn from (the caller's object URL); null for
   *  the bare face. A face is never drawn twice from the same picture. */
  pictureUrl: string | null
  pictureToken: number
  hovered: boolean
}

/** A drawn face kept from one build for the same tile's cube in the next. */
type KeptFace = { readonly texture: Texture; readonly pictureUrl: string | null }

const ease = (t: number): number => {
  const k = Math.min(1, Math.max(0, t))
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
}
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
const reducedMotion = (): boolean => {
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** A box, eight corners, wound counter-clockwise seen from outside. For the
 *  unlit parts only: it carries no normals. */
const addBox = (
  positions: number[], indices: number[],
  cx: number, cy: number, cz: number, sx: number, sy: number, sz: number,
): void => {
  const base = positions.length / 3
  for (const [x, y, z] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
    positions.push(cx + (x! * sx) / 2, cy + (y! * sy) / 2, cz + (z! * sz) / 2)
  }
  for (const [a, b, c, d] of [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]]) {
    indices.push(base + a!, base + b!, base + c!, base + a!, base + c!, base + d!)
  }
}

/** An `hsl(h s% l%)` colour as 0xRRGGBB. */
const hslHex = (css: string): number => {
  const m = /hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/.exec(css)
  if (!m) return TRUNK_COLOUR
  const h = Number(m[1]) / 360
  const s = Number(m[2]) / 100
  const l = Number(m[3]) / 100
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t: number): number => {
    const k = ((t % 1) + 1) % 1
    const v = k < 1 / 6 ? p + (q - p) * 6 * k : k < 0.5 ? q : k < 2 / 3 ? p + (q - p) * (2 / 3 - k) * 6 : p
    return Math.round(Math.min(1, Math.max(0, v)) * 255)
  }
  return (channel(h + 1 / 3) << 16) | (channel(h) << 8) | channel(h - 1 / 3)
}

export class CubeScene {
  readonly #lib: Pixi3D
  readonly #host: HTMLElement
  readonly #app: Application
  readonly #canvas: HTMLCanvasElement
  readonly #view: P.View3D
  /** Everything the structure draws. `view.root` also holds the camera and the
   *  lamp, so it is never cleared — this is. */
  readonly #content: P.Container3D
  readonly #lamp: P.DirectionalLight

  #structure: CubeStructure | null = null
  #cubes: CubeMesh[] = []
  #flat = false
  #edge = 40
  #reach = 400

  #bodyGeometry: P.Geometry3D | null = null
  #rimGeometry: P.Geometry3D | null = null
  #collarGeometry: P.Geometry3D | null = null
  #studGeometry: P.Geometry3D | null = null
  #collarMat: P.FlatMaterial | null = null
  #studMats: Record<CubeOutput, P.FlatMaterial> | null = null
  #limbLinks: { mesh: P.Mesh3D; geometry: P.Geometry3D; material: P.FlatMaterial; ids: number[] } | null = null
  #trunkLinks: { mesh: P.Mesh3D; geometry: P.Geometry3D; material: P.FlatMaterial; ids: number[] } | null = null
  #outputs = new Map<number, CubeOutput>()

  /** 0 = the hexagon tile, 1 = the cube. */
  #morph = 1
  #morphDrawn = -1
  #morphTween: Tween | null = null
  /** 0 = the page, 1 = the tree. */
  #mix = 0
  #mixTween: Tween | null = null
  #arrangement: CubeArrangement = 'page'

  #target: Vec = { x: 0, y: 0, z: 0 }
  /** Half the height of the world the view shows at what it looks at. */
  #viewHalf = 400
  #yaw = 0
  #pitch = 0
  #cameraTween: { from: { target: Vec; viewHalf: number; yaw: number; pitch: number }; to: { target: Vec; viewHalf: number; yaw: number; pitch: number }; start: number; duration: number } | null = null
  #orthographic = false
  #hover: number | null = null
  /** Once the participant pans, zooms or turns, a resize stops refitting. */
  #userMoved = false

  #raf = 0
  #disposed = false
  #width = 1
  #height = 1
  #pixelRatio = 1
  readonly #observer: ResizeObserver | null

  /** Called after every drawn frame — the drone places the DOM names here. */
  onFrame: (() => void) | null = null

  /** Probe WebGL, then make the application. Nothing GPU-side exists before
   *  this is called, and a failed probe makes nothing at all. */
  static async create(lib: Pixi3D, host: HTMLElement): Promise<CubeSceneCreate> {
    let probe: WebGL2RenderingContext | null = null
    try { probe = document.createElement('canvas').getContext('webgl2') } catch { probe = null }
    if (!probe) return { ok: false, reason: 'webgl' }
    // A Pixi that may not eval needs the 3D package's uniform parsers as
    // functions before the first draw (pixi3d-no-eval.ts).
    if (bridgeNoEvalPixi(PIXI) === 'unknown-parser') {
      console.warn('[cube-scene] this Pixi cannot eval, and @pixi/3d brought a uniform parser the bridge does not know')
      return { ok: false, reason: 'renderer' }
    }
    try { probe.getExtension('WEBGL_lose_context')?.loseContext() } catch { /* not supported */ }

    const app = new Application()
    try {
      await app.init({
        preference: 'webgl',
        width: Math.max(1, host.clientWidth),
        height: Math.max(1, host.clientHeight),
        resolution: Math.min(2, window.devicePixelRatio || 1),
        autoDensity: true,
        antialias: true,
        backgroundAlpha: 0,
        autoStart: false,
        sharedTicker: false,
      })
    } catch (error) {
      console.warn('[cube-scene] the renderer could not be made:', error)
      try { app.destroy(true) } catch { /* never initialised */ }
      return { ok: false, reason: 'renderer' }
    }
    try {
      return { ok: true, scene: new CubeScene(lib, host, app) }
    } catch (error) {
      console.warn('[cube-scene] the 3D view could not be made:', error)
      try { app.destroy(true, { children: true }) } catch { /* already gone */ }
      return { ok: false, reason: 'renderer' }
    }
  }

  constructor(lib: Pixi3D, host: HTMLElement, app: Application) {
    this.#lib = lib
    this.#host = host
    this.#app = app
    this.#canvas = app.canvas
    this.#canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;'
    host.appendChild(this.#canvas)

    // A hemisphere fill is not divided by pi, and a direct light is: together
    // a face turned to the camera shows its picture at full strength, and a
    // face turned away keeps about a third of it.
    this.#view = new lib.View3D({
      autoResize: true,
      environment: { skyColor: 0xf2f8ff, groundColor: 0x8a8298, intensity: 0.38 },
    })
    app.stage.addChild(this.#view)
    this.#view.camera.fov = FOV_PAGE
    this.#lamp = new lib.DirectionalLight({ color: 0xffffff, intensity: 2.0, castShadow: false })
    this.#view.root.addChild(this.#lamp)
    this.#content = new lib.Container3D()
    this.#view.root.addChild(this.#content)

    document.addEventListener('visibilitychange', this.#onVisibility)
    window.addEventListener('resize', this.#onWindowResize)
    this.resize()
    this.#observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.resize()) : null
    this.#observer?.observe(host)
    requestAnimationFrame(() => { if (!this.#disposed) this.resize() })
  }

  // ── structure ────────────────────────────────────────────────────────

  /** Rebuild every mesh for a new structure. Pictures are handed in
   *  afterwards (`setPicture`) — the shape does not wait for them.
   *
   *  THE FACES ARE CARRIED OVER. A face is the costly part of a cube (two
   *  canvases, a blur and a picture decoded for it), and most rebuilds change
   *  few tiles: a ring walked deeper adds a handful. So a tile that stood
   *  before keeps the face it wore (cube-structure.ts `cubeFaceKey`), and only
   *  a tile that is new is drawn bare. Nothing blinks to its wash and back. */
  setStructure(structure: CubeStructure, flat: boolean): void {
    const faces = new Map<string, KeptFace>()
    for (const made of this.#cubes) {
      const key = cubeFaceKey(made.cube)
      if (key === null || !made.texture || faces.has(key)) continue
      faces.set(key, { texture: made.texture, pictureUrl: made.pictureUrl })
      // Taken off the mesh, so clearing the meshes leaves it alone.
      made.bodyMat.textures['baseColor'] = Texture.WHITE
      made.texture = null
    }
    this.#clearMeshes()
    const lib = this.#lib
    this.#structure = structure
    this.#flat = flat
    this.#edge = structure.edge
    this.#morphDrawn = -1
    this.#hover = null
    this.#reach = this.#reachOf(structure)

    const square = squareOutline()
    this.#bodyGeometry = new lib.Geometry3D({
      positions: new Float32Array(VERTS_BODY * 3),
      // Rewritten with the shape: every face keeps a true normal as it turns.
      normals: new Float32Array(VERTS_BODY * 3),
      quantizeNormals: false,
      uvs: this.#bodyUvs(square),
      indices: this.#bodyIndices(),
      dynamic: true,
    })
    this.#rimGeometry = new lib.Geometry3D({
      positions: new Float32Array(VERTS_RIM * 3), topology: 'line-list', dynamic: true,
    })

    // The ports are pins, not frames: a small one in the middle of the input
    // face and one in the middle of the output face — where a link meets a
    // cube. Built centred on z = 0; each cube sets them on its own faces.
    const collar = { positions: [] as number[], indices: [] as number[] }
    addBox(collar.positions, collar.indices, 0, 0, 0, PORT_SIDE, PORT_SIDE, COLLAR_DEPTH)
    this.#collarGeometry = new lib.Geometry3D({
      positions: new Float32Array(collar.positions), indices: new Uint16Array(collar.indices),
    })
    const stud = { positions: [] as number[], indices: [] as number[] }
    addBox(stud.positions, stud.indices, 0, 0, 0, PORT_SIDE, PORT_SIDE, STUD_DEPTH)
    this.#studGeometry = new lib.Geometry3D({
      positions: new Float32Array(stud.positions), indices: new Uint16Array(stud.indices),
    })
    this.#collarMat = new lib.FlatMaterial({ baseColor: INPUT_COLOUR })
    this.#studMats = {
      makes: new lib.FlatMaterial({ baseColor: OUTPUT_COLOUR.makes }),
      holds: new lib.FlatMaterial({ baseColor: OUTPUT_COLOUR.holds }),
      none: new lib.FlatMaterial({ baseColor: OUTPUT_COLOUR.none }),
    }

    this.#cubes = structure.cubes.map(cube => this.#cube(cube, faces))
    // The face of a tile that is gone.
    for (const left of faces.values()) left.texture.destroy(true)
    // The lineage, the place and the links into the page's own tiles belong to
    // the tree: on the page you stand at the place, and nothing is drawn from it.
    this.#limbLinks = this.#links(structure.cubes.filter(c => c.parent >= 0 && c.depth >= 2).map(c => c.id), false)
    this.#trunkLinks = this.#links(structure.cubes.filter(c => c.parent >= 0 && c.depth <= 1).map(c => c.id), true)
    this.#request()
  }

  /**
   * THE SAME CUBES, STOOD WHERE A STRUCTURE LAID ANEW HAS THEM. A row of the
   * file tree opened or folded: the tiles under it move a row, and nothing
   * about any cube changed. So only the poses are taken — no mesh, no face and
   * no picture is made again, the links follow on the next frame as they do on
   * every frame — and the camera stays where the participant put it.
   *
   * Answers true when that is what happened. A structure that is not the same
   * cubes is built whole (`setStructure`) and the answer is false: its
   * pictures are the caller's to hand in again.
   */
  repose(structure: CubeStructure, flat: boolean): boolean {
    const before = this.#structure
    const same = !!before && flat === this.#flat && structure.edge === before.edge
      && structure.place === before.place && structure.cubes.length === before.cubes.length
      && structure.cubes.every((cube, at) => {
        const was = before.cubes[at]!
        // What a mesh was made from: its number, what it hangs off, how deep
        // it is and its limb. Its name with them, so a face is never left on
        // another tile's cube.
        return cube.id === was.id && cube.parent === was.parent && cube.depth === was.depth
          && cube.hue === was.hue && cube.name === was.name
      })
    if (!same) {
      this.setStructure(structure, flat)
      return false
    }
    this.#structure = structure
    this.#cubes.forEach((made, at) => { made.cube = structure.cubes[at]! })
    this.#reach = this.#reachOf(structure)
    this.#request()
    return true
  }

  /** How far the structure reaches from its middle, in either arrangement:
   *  what the zoom and the camera's far side are measured against. The file
   *  tree reaches to its last row, which may be a row of a tile's code that no
   *  cube stands on. */
  #reachOf(structure: CubeStructure): number {
    let reach = structure.edge * 4
    for (const cube of structure.cubes) {
      for (const pose of [cube.page, cube.tree]) {
        reach = Math.max(reach, Math.hypot(pose.x - structure.centre.x, pose.y - structure.centre.y, pose.z) + pose.size)
      }
    }
    const row = structure.edge * TREE_EDGE * TREE_ROW
    return Math.max(reach, Math.max(0, structure.rows - 1) * row + structure.edge)
  }

  get arrangement(): CubeArrangement { return this.#arrangement }
  get cubeCount(): number { return this.#cubes.length }

  /** What each cube's output says. A cube with no word holds its tiles, or
   *  nothing. */
  setOutputs(outputs: ReadonlyMap<number, CubeOutput>): void {
    this.#outputs = new Map(outputs)
    for (const made of this.#cubes) made.stud.material = this.#studMats![this.#outputOf(made.cube)]
    this.#request()
  }

  /** The tile's picture (an object URL the caller owns), or null to clear it.
   *  It is drawn into the face every side of the cube wears. */
  async setPicture(id: number, url: string | null): Promise<boolean> {
    const made = this.#cubes[id]
    if (!made) return false
    // The token moves first: a picture still being decoded for this cube is
    // superseded even when nothing is drawn here.
    const token = ++made.pictureToken
    // The face already wears it (null: it is already bare). The pictures are
    // handed in again after every rebuild, and most of them did not change.
    if (url === made.pictureUrl) return true
    if (!url) {
      this.#wear(made, null)
      made.pictureUrl = null
      this.#request()
      return true
    }
    let bitmap: ImageBitmap
    try {
      bitmap = await createImageBitmap(await (await fetch(url)).blob())
    } catch {
      return false   // undecodable: the caller tries the next candidate
    }
    if (this.#disposed || made.pictureToken !== token || this.#cubes[id] !== made) {
      bitmap.close()
      return true   // superseded, not failed
    }
    this.#wear(made, bitmap)
    made.pictureUrl = url
    bitmap.close()
    this.#request()
    return true
  }

  setHover(id: number | null): void {
    if (id === this.#hover) return
    const before = this.#hover === null ? null : this.#cubes[this.#hover]
    this.#hover = id
    if (before) { before.hovered = false; before.rimMat.baseColor = this.#rimColour(before.cube) }
    const now = id === null ? null : this.#cubes[id]
    if (now) { now.hovered = true; now.rimMat.baseColor = 0xffffff }
    this.#request()
  }

  // ── arrangements and camera ──────────────────────────────────────────

  /** The shift from the hexagons: face-on, every tile a hexagon at its own
   *  seat — then the slabs square up into cubes, the rings behind them grow
   *  out of their outputs, and the camera comes round to show the tree in 3D.
   *  `from` is the grid's own view (what it looks at, and how much of the
   *  world it shows): given it, the cubes rise out of the tiles exactly where
   *  they are on screen. */
  open(from?: { target: { x: number; y: number }; viewHalf: number }): void {
    this.#userMoved = false
    this.#arrangement = 'page'
    this.#mix = 0
    this.#mixTween = null
    this.#setOrthographic(false)
    const fitted = this.#fit('page')
    const start = from && from.viewHalf > 0
      ? { target: { x: from.target.x, y: from.target.y, z: 0 }, viewHalf: from.viewHalf }
      : fitted
    this.#target = start.target
    this.#viewHalf = start.viewHalf
    this.#yaw = 0
    this.#pitch = 0
    const now = performance.now()
    const still = reducedMotion()
    this.#morph = still ? 1 : 0
    this.#morphTween = still ? null : { from: 0, to: 1, start: now + 220, duration: MORPH_MS }
    this.#cameraTween = {
      from: { target: start.target, viewHalf: start.viewHalf, yaw: 0, pitch: 0 },
      to: { target: fitted.target, viewHalf: fitted.viewHalf, yaw: PAGE_YAW, pitch: PAGE_PITCH },
      start: now + (still ? 0 : 420), duration: still ? 0 : SWING_MS,
    }
    this.#request()
  }

  /** Move the same cubes into the other arrangement, the camera with them:
   *  the tree is the structure seen from the side, where a cube is a square. */
  arrange(arrangement: CubeArrangement, animate = true): void {
    if (arrangement === this.#arrangement && !this.#mixTween) return
    this.#arrangement = arrangement
    this.#userMoved = false
    this.#morph = 1
    this.#morphTween = null
    this.#setOrthographic(false)
    const to = arrangement === 'tree' ? 1 : 0
    const duration = animate && !reducedMotion() ? ARRANGE_MS : 0
    const now = performance.now()
    const fitted = this.#fit(arrangement)
    this.#mixTween = { from: this.#mix, to, start: now, duration }
    this.#cameraTween = {
      from: { target: this.#target, viewHalf: this.#viewHalf, yaw: this.#yaw, pitch: this.#pitch },
      to: {
        target: fitted.target, viewHalf: fitted.viewHalf,
        yaw: arrangement === 'tree' ? TREE_YAW : PAGE_YAW,
        pitch: arrangement === 'tree' ? 0 : PAGE_PITCH,
      },
      start: now, duration,
    }
    this.#request()
  }

  /** Stand in an arrangement at once, fitted: a new place under a view that
   *  is already open does not replay the shift from the hexagons. */
  settle(arrangement: CubeArrangement): void {
    this.#arrangement = arrangement
    this.#userMoved = false
    this.#morph = 1
    this.#morphTween = null
    this.#mixTween = null
    this.#cameraTween = null
    this.#mix = arrangement === 'tree' ? 1 : 0
    const fitted = this.#fit(arrangement)
    this.#target = fitted.target
    this.#viewHalf = fitted.viewHalf
    this.#yaw = arrangement === 'tree' ? TREE_YAW : PAGE_YAW
    this.#pitch = arrangement === 'tree' ? 0 : PAGE_PITCH
    this.#request()
  }

  /** The structure changed under a view that is already up (a tile arrived, a
   *  seat moved): keep looking where the participant put the camera, or — if
   *  they have not moved it — follow the structure to its new fit. A swing
   *  already under way lands on the new fit instead of the old one. */
  refit(): void {
    if (this.#userMoved) return
    const fitted = this.#fit(this.#arrangement)
    if (this.#cameraTween) {
      this.#cameraTween.to.target = fitted.target
      this.#cameraTween.to.viewHalf = fitted.viewHalf
    } else {
      // Already there: no glide to where the camera stands, and no frames
      // drawn for one. Rows arriving under a tree taller than the view ask
      // for this several times a second, and its fit does not change.
      if (sameFit(fitted, { target: this.#target, viewHalf: this.#viewHalf })) return
      const here = { target: this.#target, viewHalf: this.#viewHalf, yaw: this.#yaw, pitch: this.#pitch }
      this.#cameraTween = {
        from: here, to: { ...here, target: fitted.target, viewHalf: fitted.viewHalf },
        start: performance.now(), duration: reducedMotion() ? 0 : 320,
      }
    }
    this.#request()
  }

  /** Where the camera settles for an arrangement. */
  #fit(arrangement: CubeArrangement): { target: Vec; viewHalf: number } {
    const structure = this.#structure
    const aspect = this.#width / this.#height || 1
    const edge = this.#edge
    if (!structure || structure.cubes.length === 0) {
      return { target: { x: 0, y: 0, z: 0 }, viewHalf: edge * 4 }
    }
    if (arrangement === 'page') {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (const cube of structure.cubes) {
        if (cube.depth !== 1) continue
        minX = Math.min(minX, cube.page.x); maxX = Math.max(maxX, cube.page.x)
        minY = Math.min(minY, cube.page.y); maxY = Math.max(maxY, cube.page.y)
      }
      if (minX === Infinity) { minX = maxX = structure.centre.x; minY = maxY = structure.centre.y }
      const width = maxX - minX + edge * 3
      const height = maxY - minY + edge * 3
      return {
        target: { x: (minX + maxX) / 2, y: (minY + maxY) / 2, z: 0 },
        viewHalf: Math.max(height / 2, width / 2 / aspect, edge * 2.5),
      }
    }
    // The file tree is framed like a page of text, from its top left corner
    // (cube-structure.ts `fitTree`).
    return fitTree(structure, this.#width, this.#height)
  }

  /** Move the structure under the pointer by a screen delta (px). */
  pan(dx: number, dy: number): void {
    this.#takeCamera()
    const perPx = (2 * this.#viewHalf) / this.#height
    const { right, up } = this.#basis()
    const t = this.#target
    this.#target = {
      x: t.x - right.x * dx * perPx + up.x * dy * perPx,
      y: t.y - right.y * dx * perPx + up.y * dy * perPx,
      z: t.z - right.z * dx * perPx + up.z * dy * perPx,
    }
    this.#userMoved = true
    this.#request()
  }

  /** Zoom by `factor` (< 1 = closer), holding the point under the pointer. */
  zoomAt(clientX: number, clientY: number, factor: number): void {
    if (!Number.isFinite(factor) || factor <= 0) return
    const point = this.#local(clientX, clientY)
    const least = this.#edge * 1.2
    const most = Math.max(this.#reach * 3, this.#edge * 12)
    const next = Math.min(most, Math.max(least, this.#viewHalf * factor))
    if (next === this.#viewHalf) return
    this.#takeCamera()
    if (point) {
      // The point under the pointer stays put: what the view lost or gained
      // on that side is taken up by the target.
      const before = (2 * this.#viewHalf) / this.#height
      const after = (2 * next) / this.#height
      const dx = (point.x - this.#width / 2) * (before - after)
      const dy = (point.y - this.#height / 2) * (before - after)
      const { right, up } = this.#basis()
      const t = this.#target
      this.#target = {
        x: t.x + right.x * dx - up.x * dy,
        y: t.y + right.y * dx - up.y * dy,
        z: t.z + right.z * dx - up.z * dy,
      }
    }
    this.#viewHalf = next
    this.#userMoved = true
    this.#request()
  }

  /** The participant took the camera in hand: a swing under way stops where it
   *  is. Except the turn onto the tree's side, which is finished for them: no
   *  gesture can finish it (orbit does nothing in the tree), and a tree left
   *  half turned is not the flat side view its rows of code are laid against. */
  #takeCamera(): void {
    const tween = this.#cameraTween
    this.#cameraTween = null
    if (tween && this.#arrangement === 'tree') {
      this.#yaw = tween.to.yaw
      this.#pitch = tween.to.pitch
    }
  }

  /** Turn round the structure. The tree is a flat side view and does not turn. */
  orbit(dx: number, dy: number): void {
    if (this.#arrangement === 'tree') return
    this.#cameraTween = null
    this.#userMoved = true
    this.#yaw = Math.max(-1.5, Math.min(1.5, this.#yaw - dx * 0.005))
    this.#pitch = Math.max(-0.35, Math.min(1.3, this.#pitch + dy * 0.005))
    this.#request()
  }

  // ── questions about the drawing ──────────────────────────────────────

  /** The cube under a client point, nearest first; null over empty space.
   *  The cubes are boxes square to the world, so this is a ray against each
   *  box, worked here: the shape is rewritten as it morphs, and a hit test
   *  that reads a shape's first bounds would never find it. */
  pick(clientX: number, clientY: number): number | null {
    const point = this.#local(clientX, clientY)
    if (!point || !this.#structure) return null
    const lib = this.#lib
    const back = this.#back()
    const t = this.#target
    const normal = new lib.Vector3(back.x, back.y, back.z)
    const through = back.x * t.x + back.y * t.y + back.z * t.z
    // Two points under the pointer, on planes facing the camera: the ray.
    const a = this.#view.screenToWorld(point, new lib.Plane(normal, -(through + this.#edge * 4)))
    if (!a) return null
    const origin = { x: a.x, y: a.y, z: a.z }
    const b = this.#view.screenToWorld(point, new lib.Plane(normal, -through))
    if (!b) return null
    const dir = { x: b.x - origin.x, y: b.y - origin.y, z: b.z - origin.z }
    let best: number | null = null
    let bestAt = Infinity
    for (const made of this.#cubes) {
      if (!made.group.visible) continue
      const half = made.group.scale.x / 2
      const c = made.group.position
      let enter = -Infinity
      let leave = Infinity
      let hit = true
      for (const axis of ['x', 'y', 'z'] as const) {
        const o = origin[axis] - c[axis]
        const d = dir[axis]
        if (Math.abs(d) < 1e-9) {
          if (Math.abs(o) > half) { hit = false; break }
          continue
        }
        const t1 = (-half - o) / d
        const t2 = (half - o) / d
        enter = Math.max(enter, Math.min(t1, t2))
        leave = Math.min(leave, Math.max(t1, t2))
        if (enter > leave) { hit = false; break }
      }
      if (hit && enter < bestAt) { bestAt = enter; best = made.cube.id }
    }
    return best
  }

  /** Where a cube stands on screen (its middle, relative to the host) and how
   *  long its edge is drawn there. */
  project(id: number): { x: number; y: number; size: number; visible: boolean } | null {
    const made = this.#cubes[id]
    if (!made) return null
    const { x, y, z } = made.group.position
    const size = (made.group.scale.x * this.#height) / (2 * this.#viewHalf)
    const at = made.group.visible ? this.#view.worldToScreen({ x, y, z }) : null
    if (!at) return { x: 0, y: 0, size, visible: false }
    const visible = at.x >= -60 && at.y >= -40 && at.x <= this.#width + 60 && at.y <= this.#height + 40
    return { x: at.x, y: at.y, size, visible }
  }

  /** How the file tree is drawn right now: the edge of one of its cubes on
   *  screen, in pixels, WITHOUT the little a hovered cube grows by; the view's
   *  own size; and whether the view has come to rest flat on its side. Only
   *  then is the drawing plain arithmetic — a row down is one step down the
   *  screen, a level in is one step across — which is what lets rows of text
   *  be laid against the cubes (cube-structure.ts `codeRowOffset`). A camera
   *  that is only being moved keeps that true, so it does not unsettle it;
   *  the swing between the arrangements does. */
  treeMetrics(): { readonly edge: number; readonly width: number; readonly height: number; readonly settled: boolean } {
    const edge = (this.#edge * TREE_EDGE * this.#height) / (2 * this.#viewHalf)
    const settled = this.#arrangement === 'tree' && this.#mix === 1 && !this.#mixTween && !this.#morphTween && this.#orthographic
    return { edge, width: this.#width, height: this.#height, settled }
  }

  // ── lifecycle ────────────────────────────────────────────────────────

  /** Match the drawing buffer and the camera to the host's CSS size, then
   *  draw at once — never leave a frame drawn at a stale size waiting on an
   *  animation frame a background tab may never deliver. */
  resize(): void {
    if (this.#disposed) return
    const width = Math.max(1, this.#host.clientWidth)
    const height = Math.max(1, this.#host.clientHeight)
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (width === this.#width && height === this.#height && ratio === this.#pixelRatio) return
    this.#width = width
    this.#height = height
    this.#pixelRatio = ratio
    this.#app.renderer.resize(width, height, ratio)
    if (!this.#userMoved && this.#structure && !this.#cameraTween) {
      const fitted = this.#fit(this.#arrangement)
      this.#target = fitted.target
      this.#viewHalf = fitted.viewHalf
    }
    this.#canvas.dataset['renderSize'] = `${width}x${height}@${ratio}`
    this.#draw(performance.now())
  }

  dispose(): void {
    if (this.#disposed) return
    this.#disposed = true
    if (this.#raf) cancelAnimationFrame(this.#raf)
    this.#raf = 0
    document.removeEventListener('visibilitychange', this.#onVisibility)
    window.removeEventListener('resize', this.#onWindowResize)
    this.#observer?.disconnect()
    this.#clearMeshes()
    this.onFrame = null
    // The canvas and the context go with the application. Pixi's global
    // pools are the hive's too, so they are left alone.
    try { this.#app.destroy(true, { children: true }) } catch { /* already gone */ }
    this.#canvas.remove()
  }

  // ── internals: the shape ─────────────────────────────────────────────

  /** A face's picture box, per vertex. Fixed: it is the CUBE'S mapping, so the
   *  picture squares up with the outline. Each side face runs its picture the
   *  way it reads when you come to that face. */
  #bodyUvs(square: ReadonlyArray<{ x: number; y: number }>): Float32Array {
    const uvs: number[] = []
    uvs.push(0.5, 0.5)
    for (const p of square) uvs.push(p.x + 0.5, p.y + 0.5)
    // The back is read from behind: left and right change places.
    uvs.push(0.5, 0.5)
    for (const p of square) uvs.push(0.5 - p.x, p.y + 0.5)
    for (let i = 0; i < OUTLINE_POINTS; i++) {
      const a = square[i]!
      const b = square[(i + 1) % OUTLINE_POINTS]!
      const face = Math.floor(i / 3)
      // Order: (a, back), (b, back), (b, front), (a, front).
      if (face === 0) uvs.push(1, a.y + 0.5, 1, b.y + 0.5, 0, b.y + 0.5, 0, a.y + 0.5)             // right: front on the left
      else if (face === 1) uvs.push(a.x + 0.5, 1, b.x + 0.5, 1, b.x + 0.5, 0, a.x + 0.5, 0)        // top: front at the foot
      else if (face === 2) uvs.push(0, a.y + 0.5, 0, b.y + 0.5, 1, b.y + 0.5, 1, a.y + 0.5)        // left: front on the right
      else uvs.push(a.x + 0.5, 0, b.x + 0.5, 0, b.x + 0.5, 1, a.x + 0.5, 1)                        // bottom: front at the head
    }
    return new Float32Array(uvs)
  }

  #bodyIndices(): Uint16Array {
    const indices: number[] = []
    const n = OUTLINE_POINTS
    for (let i = 0; i < n; i++) indices.push(0, 1 + i, 1 + ((i + 1) % n))
    const back = n + 1
    for (let i = 0; i < n; i++) indices.push(back, back + 1 + ((i + 1) % n), back + 1 + i)
    for (let i = 0; i < n; i++) {
      const base = 2 * (n + 1) + 4 * i
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    return new Uint16Array(indices)
  }

  /** Half the body's thickness at the current morph. */
  #halfDepth(): number { return lerp(SLAB_HALF, 0.5, this.#morph) }

  /** Write the shape at the current morph into the two shared geometries:
   *  where every point stands, and which way every face looks. */
  #shape(): void {
    if (this.#morph === this.#morphDrawn || !this.#bodyGeometry || !this.#rimGeometry) return
    this.#morphDrawn = this.#morph
    const ring = morphOutline(this.#morph, this.#flat)
    const d = this.#halfDepth()
    const n = OUTLINE_POINTS

    const body = this.#bodyGeometry.positions as Float32Array
    const normals = this.#bodyGeometry.normals as Float32Array
    let o = 0
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number): void => {
      normals[o] = nx; normals[o + 1] = ny; normals[o + 2] = nz
      body[o++] = x; body[o++] = y; body[o++] = z
    }
    put(0, 0, d, 0, 0, 1)
    for (const p of ring) put(p.x, p.y, d, 0, 0, 1)
    put(0, 0, -d, 0, 0, -1)
    for (const p of ring) put(p.x, p.y, -d, 0, 0, -1)
    for (let i = 0; i < n; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % n]!
      // The outline runs counter-clockwise, so a side looks out to its right.
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const nx = (b.y - a.y) / length
      const ny = -(b.x - a.x) / length
      put(a.x, a.y, -d, nx, ny, 0); put(b.x, b.y, -d, nx, ny, 0); put(b.x, b.y, d, nx, ny, 0); put(a.x, a.y, d, nx, ny, 0)
    }
    this.#bodyGeometry.attributes['aPosition']!.buffer.update()
    this.#bodyGeometry.attributes['aNormal']!.buffer.update()

    const rim = this.#rimGeometry.positions as Float32Array
    o = 0
    const line = (a: { x: number; y: number }, za: number, b: { x: number; y: number }, zb: number): void => {
      rim[o++] = a.x; rim[o++] = a.y; rim[o++] = za
      rim[o++] = b.x; rim[o++] = b.y; rim[o++] = zb
    }
    for (let i = 0; i < n; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % n]!
      line(a, d, b, d)
      line(a, -d, b, -d)
      // The uprights stand at the four corners the cube will have.
      if (i % 3 === 0) line(a, -d, a, d)
    }
    this.#rimGeometry.attributes['aPosition']!.buffer.update()
  }

  /** A cube's accent: its limb's colour, or the trunk's on the lineage. */
  #accentCss(cube: PlacedCube): string {
    return cube.hue === null ? 'hsl(204 22% 69%)' : limbColor(cube.hue, Math.max(0, cube.depth - 1))
  }

  /**
   * THE FACE every side of a cube wears, drawn once per tile: a dark face, the
   * tile's picture inset in it with its edge FEATHERED so it does not stop
   * abruptly, and a thin rounded LINER round it. The border is part of the
   * face's own design, the same on all six sides — not a part standing off the
   * cube. A tile with no picture shows a soft wash of its limb's colour.
   */
  #face(cube: PlacedCube, bitmap: ImageBitmap | null): HTMLCanvasElement {
    const side = cube.depth <= 1 ? 512 : 256
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = side
    const g = canvas.getContext('2d')!
    const accent = this.#accentCss(cube)
    const rounded = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void => {
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.arcTo(x + w, y, x + w, y + h, r)
      ctx.arcTo(x + w, y + h, x, y + h, r)
      ctx.arcTo(x, y + h, x, y, r)
      ctx.arcTo(x, y, x + w, y, r)
      ctx.closePath()
    }
    g.fillStyle = '#0c1218'
    g.fillRect(0, 0, side, side)

    const inset = side * 0.055
    const inner = side - inset * 2
    const radius = side * 0.1
    const feather = side * 0.022
    const layer = document.createElement('canvas')
    layer.width = layer.height = side
    const l = layer.getContext('2d')!
    if (bitmap) {
      const fit = squareCover(bitmap.width / (bitmap.height || 1))
      l.imageSmoothingQuality = 'high'
      l.drawImage(
        bitmap,
        fit.offset.u * bitmap.width, fit.offset.v * bitmap.height,
        fit.repeat.u * bitmap.width, fit.repeat.v * bitmap.height,
        inset, inset, inner, inner,
      )
    } else {
      const wash = l.createLinearGradient(0, inset, 0, side - inset)
      wash.addColorStop(0, accent)
      wash.addColorStop(1, '#16202a')
      l.globalAlpha = 0.55
      l.fillStyle = wash
      l.fillRect(inset, inset, inner, inner)
      l.globalAlpha = 1
    }
    // Keep only a rounded window of it, the window's own edge blurred: that
    // blur is the feather.
    l.globalCompositeOperation = 'destination-in'
    l.filter = `blur(${feather.toFixed(1)}px)`
    l.fillStyle = '#000'
    rounded(l, inset + feather, inset + feather, inner - feather * 2, inner - feather * 2, radius)
    l.fill()
    g.drawImage(layer, 0, 0)

    g.strokeStyle = accent
    g.globalAlpha = 0.92
    g.lineWidth = Math.max(1.5, side * 0.0065)
    const edge = inset * 0.42
    rounded(g, edge, edge, side - edge * 2, side - edge * 2, radius * 1.18)
    g.stroke()
    return canvas
  }

  /** Give a cube its face, with or without a picture in it. */
  #wear(made: CubeMesh, bitmap: ImageBitmap | null): void {
    const canvas = this.#face(made.cube, bitmap)
    // A face is often seen at a slant, and small: the smaller copies of it
    // keep a turned face clean where it would otherwise break up into grain.
    const texture = new Texture({
      source: new CanvasSource({
        resource: canvas, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', maxAnisotropy: 16,
      }),
    })
    const before = made.texture
    made.texture = texture
    made.bodyMat.textures['baseColor'] = texture
    before?.destroy(true)
  }

  #rimColour(cube: PlacedCube): number {
    return cube.hue === null ? TRUNK_COLOUR : hslHex(limbColor(cube.hue, Math.max(0, cube.depth - 1)))
  }

  #outputOf(cube: PlacedCube): CubeOutput {
    return this.#outputs.get(cube.id) ?? (cube.childCount > 0 ? 'holds' : 'none')
  }

  #cube(cube: PlacedCube, faces?: Map<string, KeptFace>): CubeMesh {
    const lib = this.#lib
    const group = new lib.Container3D()
    const unshadowed = { castShadow: false, receiveShadow: false }

    // A canvas draws top row first and a face's v runs up: the transform is
    // the flip. The face itself carries the picture's fit.
    const bodyMat = new lib.Material3D({
      baseColor: 0xffffff, roughness: 0.62, metallic: 0, uvTransform: new Matrix(1, 0, 0, -1, 0, 1),
    })
    const body = new lib.Mesh3D({ geometry: this.#bodyGeometry!, material: bodyMat, ...unshadowed })

    const rimMat = new lib.FlatMaterial({ baseColor: this.#rimColour(cube) })
    const rim = new lib.Mesh3D({ geometry: this.#rimGeometry!, material: rimMat, ...unshadowed })
    rim.eventMode = 'none'

    const collar = new lib.Mesh3D({ geometry: this.#collarGeometry!, material: this.#collarMat!, ...unshadowed })
    collar.eventMode = 'none'
    const stud = new lib.Mesh3D({
      geometry: this.#studGeometry!, material: this.#studMats![this.#outputOf(cube)], ...unshadowed,
    })
    stud.eventMode = 'none'

    group.addChild(body, rim, collar, stud)
    this.#content.addChild(group)
    const made: CubeMesh = {
      cube, group, body, bodyMat, rimMat, collar, stud, texture: null, pictureUrl: null, pictureToken: 0, hovered: false,
    }
    const key = cubeFaceKey(cube)
    const kept = key === null ? undefined : faces?.get(key)
    if (kept && key !== null) {
      // Taken once: a path stood twice (a gathering filter) keeps one face.
      faces!.delete(key)
      made.texture = kept.texture
      made.pictureUrl = kept.pictureUrl
      bodyMat.textures['baseColor'] = kept.texture
    } else {
      this.#wear(made, null)
    }
    return made
  }

  /** One line mesh for a set of links, each coloured as the limb it runs in.
   *  The places it joins move, so it is rewritten whenever they do. */
  #links(ids: number[], trunk: boolean): { mesh: P.Mesh3D; geometry: P.Geometry3D; material: P.FlatMaterial; ids: number[] } | null {
    if (!ids.length || !this.#structure) return null
    const lib = this.#lib
    const perLink = LINK_PIECES * 2
    const colors = new Float32Array(ids.length * perLink * 4)
    ids.forEach((id, index) => {
      const colour = trunk ? TRUNK_COLOUR : this.#rimColour(this.#structure!.cubes[id]!)
      // Vertex colours are linear light.
      const r = lib.srgbToLinear(((colour >> 16) & 0xff) / 255)
      const g = lib.srgbToLinear(((colour >> 8) & 0xff) / 255)
      const b = lib.srgbToLinear((colour & 0xff) / 255)
      for (let v = 0; v < perLink; v++) colors.set([r, g, b, 1], (index * perLink + v) * 4)
    })
    const geometry = new lib.Geometry3D({
      positions: new Float32Array(ids.length * perLink * 3), colors, topology: 'line-list', dynamic: true,
    })
    // The trunk's links fade in with the tree: on the page the place is where
    // you stand, and nothing is drawn from it.
    const material = new lib.FlatMaterial({ baseColor: 0xffffff, vertexColors: true, alphaMode: 'blend', alpha: trunk ? 0 : 0.9 })
    const mesh = new lib.Mesh3D({ geometry, material, castShadow: false, receiveShadow: false })
    mesh.eventMode = 'none'
    this.#content.addChild(mesh)
    return { mesh, geometry, material, ids }
  }

  /** Each link: straight out of the parent's output, across, and straight
   *  into the child's input — three runs, square at the turns. Side-on that
   *  is the elbow of a file tree. */
  #writeLinks(set: { geometry: P.Geometry3D; ids: number[] } | null, poses: readonly CubePose[]): void {
    if (!set || !this.#structure) return
    const out = set.geometry.positions as Float32Array
    let o = 0
    const run = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
      out[o++] = ax; out[o++] = ay; out[o++] = az
      out[o++] = bx; out[o++] = by; out[o++] = bz
    }
    const least = this.#edge * 0.004
    for (const id of set.ids) {
      const cube = this.#structure.cubes[id]!
      const from = poses[cube.parent]!
      const to = poses[id]!
      // A cube that is not drawn has no link: one folded away in the file
      // tree stands on the tile that folded it, with no size, and a run to it
      // would be a stub out of that tile's output.
      if (!(from.size > least) || !(to.size > least)) {
        for (let piece = 0; piece < LINK_PIECES; piece++) run(from.x, from.y, from.z, from.x, from.y, from.z)
        continue
      }
      const z0 = from.z - from.size * (0.5 + STUD_DEPTH)
      const z1 = to.z + to.size * (0.5 + COLLAR_DEPTH)
      const turn = (z0 + z1) / 2
      run(from.x, from.y, z0, from.x, from.y, turn)
      run(from.x, from.y, turn, to.x, to.y, turn)
      run(to.x, to.y, turn, to.x, to.y, z1)
    }
    set.geometry.attributes['aPosition']!.buffer.update()
  }

  #dropTexture(made: CubeMesh): void {
    if (!made.texture) return
    made.bodyMat.textures['baseColor'] = Texture.WHITE
    made.texture.destroy(true)
    made.texture = null
  }

  #clearMeshes(): void {
    for (const made of this.#cubes) {
      this.#dropTexture(made)
      made.group.destroy({ children: true })
      made.bodyMat.destroy()
      made.rimMat.destroy()
    }
    for (const set of [this.#limbLinks, this.#trunkLinks]) {
      if (!set) continue
      set.mesh.destroy()
      set.material.destroy()
      set.geometry.destroy(true)
    }
    this.#collarMat?.destroy()
    if (this.#studMats) for (const material of Object.values(this.#studMats)) material.destroy()
    for (const geometry of [this.#bodyGeometry, this.#rimGeometry, this.#collarGeometry, this.#studGeometry]) geometry?.destroy(true)
    this.#bodyGeometry = this.#rimGeometry = this.#collarGeometry = this.#studGeometry = null
    this.#collarMat = null
    this.#studMats = null
    this.#limbLinks = this.#trunkLinks = null
    this.#cubes = []
    this.#structure = null
  }

  // ── internals: the frame ─────────────────────────────────────────────

  /** Every cube at its pose for the current mix, its ports grown as far as
   *  the shape has squared up, and the links between them. */
  #place(): void {
    const structure = this.#structure
    if (!structure) return
    this.#shape()
    const d = this.#halfDepth()
    // The ports belong to the cube: they grow out as the shape arrives.
    const ports = Math.min(1, Math.max(0, (this.#morph - 0.55) / 0.45))
    const poses: CubePose[] = new Array(this.#cubes.length)
    const least = this.#edge * 0.004
    for (const made of this.#cubes) {
      const pose = poseAt(made.cube, this.#mix)
      // A ring under a tile grows out of it while the page turns into cubes.
      const size = pose.size * (made.cube.depth >= 2 ? this.#morph : 1)
      poses[made.cube.id] = { ...pose, size }
      const shown = size > least
      if (made.group.visible !== shown) made.group.visible = shown
      if (!shown) continue
      made.group.position.set(pose.x, pose.y, pose.z)
      const drawn = made.hovered ? size * 1.06 : size
      made.group.scale.set(drawn, drawn, drawn)
      const showPorts = ports > 0.01
      if (made.collar.visible !== showPorts) { made.collar.visible = showPorts; made.stud.visible = showPorts }
      if (showPorts) {
        made.collar.position.set(0, 0, d + (COLLAR_DEPTH * ports) / 2)
        made.collar.scale.set(ports, ports, ports)
        made.stud.position.set(0, 0, -d - (STUD_DEPTH * ports) / 2)
        made.stud.scale.set(ports, ports, ports)
      }
    }
    this.#writeLinks(this.#limbLinks, poses)
    this.#writeLinks(this.#trunkLinks, poses)
    if (this.#limbLinks) {
      const alpha = 0.9 * ports
      if (this.#limbLinks.material.alpha !== alpha) this.#limbLinks.material.alpha = alpha
    }
    if (this.#trunkLinks) {
      const alpha = 0.9 * this.#mix
      if (this.#trunkLinks.material.alpha !== alpha) this.#trunkLinks.material.alpha = alpha
      this.#trunkLinks.mesh.visible = alpha > 0.01
    }
  }

  /** Where the camera stands, as a direction from what it looks at. */
  #back(): Vec {
    return {
      x: Math.sin(this.#yaw) * Math.cos(this.#pitch),
      y: Math.sin(this.#pitch),
      z: Math.cos(this.#yaw) * Math.cos(this.#pitch),
    }
  }

  /** The camera's right and up, in the world: +Y is up. */
  #basis(): { right: Vec; up: Vec } {
    const back = this.#back()
    const rl = Math.hypot(back.z, back.x) || 1
    const right = { x: back.z / rl, y: 0, z: -back.x / rl }
    const up = {
      x: back.y * right.z - back.z * right.y,
      y: back.z * right.x - back.x * right.z,
      z: back.x * right.y - back.y * right.x,
    }
    return { right, up }
  }

  #setOrthographic(on: boolean): void {
    if (this.#orthographic === on) return
    this.#orthographic = on
    this.#view.camera.mode = on ? 'orthographic' : 'perspective'
  }

  #updateCamera(): void {
    const camera = this.#view.camera
    // The lens narrows as the cubes go into the tree, the camera backing off
    // to hold the same view; at the end the view goes flat, and a cube seen
    // from the side is a square.
    const fov = lerp(FOV_PAGE, FOV_TREE, this.#mix)
    const distance = this.#viewHalf / Math.tan((fov * Math.PI) / 360)
    const back = this.#back()
    const t = this.#target
    this.#setOrthographic(this.#mix === 1 && !this.#mixTween && this.#arrangement === 'tree')
    if (this.#orthographic) camera.orthographicSize = this.#viewHalf * (this.#width / this.#height || 1)
    else if (camera.fov !== fov) camera.fov = fov
    camera.position.set(t.x + back.x * distance, t.y + back.y * distance, t.z + back.z * distance)
    camera.lookAt(t, { x: 0, y: 1, z: 0 })
    camera.near = Math.max(0.5, distance * 0.04)
    camera.far = distance * 2 + this.#reach * 4
    // The lamp travels with the camera, a little above and to its right, so
    // the faces you are looking at are the lit ones in either arrangement.
    const { right, up } = this.#basis()
    this.#lamp.position.set(
      t.x + (back.x + right.x * 0.35 + up.x * 0.45) * distance,
      t.y + (back.y + right.y * 0.35 + up.y * 0.45) * distance,
      t.z + (back.z + right.z * 0.35 + up.z * 0.45) * distance,
    )
    this.#lamp.lookAt(t)
  }

  /** Advance the tweens; true while anything is still moving. */
  #step(now: number): boolean {
    let moving = false
    if (this.#morphTween) {
      const t = this.#morphTween
      const k = t.duration <= 0 ? 1 : (now - t.start) / t.duration
      if (k > 0) this.#morph = lerp(t.from, t.to, ease(k))
      if (k >= 1) { this.#morph = t.to; this.#morphTween = null } else moving = true
    }
    if (this.#mixTween) {
      const t = this.#mixTween
      const k = t.duration <= 0 ? 1 : (now - t.start) / t.duration
      this.#mix = lerp(t.from, t.to, ease(k))
      if (k >= 1) { this.#mix = t.to; this.#mixTween = null } else moving = true
    }
    if (this.#cameraTween) {
      const t = this.#cameraTween
      const k = t.duration <= 0 ? 1 : (now - t.start) / t.duration
      if (k > 0) {
        const e = ease(k)
        this.#target = {
          x: lerp(t.from.target.x, t.to.target.x, e),
          y: lerp(t.from.target.y, t.to.target.y, e),
          z: lerp(t.from.target.z, t.to.target.z, e),
        }
        this.#viewHalf = lerp(t.from.viewHalf, t.to.viewHalf, e)
        this.#yaw = lerp(t.from.yaw, t.to.yaw, e)
        this.#pitch = lerp(t.from.pitch, t.to.pitch, e)
      }
      if (k >= 1) this.#cameraTween = null
      else moving = true
    }
    return moving
  }

  #request(): void {
    if (this.#disposed || this.#raf) return
    if (typeof document !== 'undefined' && document.hidden) return
    this.#raf = requestAnimationFrame(this.#frame)
  }

  readonly #frame = (now: number): void => {
    this.#raf = 0
    if (this.#disposed) return
    if (Math.max(1, this.#host.clientWidth) !== this.#width || Math.max(1, this.#host.clientHeight) !== this.#height) {
      this.resize()
      return
    }
    this.#draw(now)
  }

  #draw(now: number): void {
    const moving = this.#step(now)
    this.#place()
    this.#updateCamera()
    this.#app.render()
    try { this.onFrame?.() } catch (error) { console.error('[cube-scene] frame listener threw:', error) }
    if (moving) this.#request()
  }

  readonly #onWindowResize = (): void => { this.resize() }

  readonly #onVisibility = (): void => {
    if (!document.hidden) this.#request()
  }

  /** A client point in the canvas's own CSS pixels — the space the view's
   *  picking and projection speak. */
  #local(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.#canvas.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return null
    return {
      x: ((clientX - rect.left) / rect.width) * this.#width,
      y: ((clientY - rect.top) / rect.height) * this.#height,
    }
  }
}
