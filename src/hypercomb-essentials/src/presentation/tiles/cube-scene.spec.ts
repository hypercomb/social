// cube-scene.spec.ts — what the scene keeps, and where it leaves the camera.
//
// The scene is run whole against a 3D library made of plain objects: nothing
// is drawn, and what is proven is what the scene decides.
//
//   • a swing onto the tree's side that the participant interrupts still ends
//     flat on its side, where the rows of code are laid against the cubes —
//     and a swing in 3D still stops where it was taken;
//   • a refit to where the camera already stands draws no frames;
//   • a face drawn for a tile is drawn once: it is carried into the next
//     build, and a picture handed in again is not decoded or composed again.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  TREE_EDGE, composeStructure, fitTree, layoutCubes, type CubeStructure,
} from './cube-structure.js'
import type { TreeNode } from './tree-layout.js'

const pixi = vi.hoisted(() => {
  /** Every face drawn: a texture is made once per composed face. */
  const textures: Array<{ destroyed: boolean }> = []
  class Texture {
    static WHITE: Texture
    destroyed = false
    constructor() { textures.push(this) }
    destroy(): void { this.destroyed = true }
  }
  Texture.WHITE = new Texture()
  textures.length = 0
  return { textures, Texture }
})

vi.mock('pixi.js', () => ({
  Application: class {},
  CanvasSource: class {},
  Matrix: class {},
  Texture: pixi.Texture,
}))
vi.mock('./pixi3d-no-eval.js', () => ({ bridgeNoEvalPixi: () => 'bridged' }))

const { CubeScene } = await import('./cube-scene.js')

// ── a 3D library made of plain objects ─────────────────────────────────

class Point {
  x = 0; y = 0; z = 0
  set(x: number, y: number, z: number): void { this.x = x; this.y = y; this.z = z }
}
class Container3D {
  visible = true
  eventMode = ''
  readonly position = new Point()
  readonly scale = new Point()
  addChild(): void {}
  destroy(): void {}
}
class Mesh3D extends Container3D {
  material: unknown
  constructor(options: { material?: unknown }) { super(); this.material = options.material }
}
class Geometry3D {
  readonly positions: Float32Array
  readonly normals: Float32Array | undefined
  readonly attributes = { aPosition: { buffer: { update(): void {} } }, aNormal: { buffer: { update(): void {} } } }
  constructor(options: { positions: Float32Array; normals?: Float32Array }) {
    this.positions = options.positions
    this.normals = options.normals
  }
  destroy(): void {}
}
class Material {
  baseColor = 0
  alpha = 1
  readonly textures: Record<string, unknown> = {}
  destroy(): void {}
}
class Camera {
  fov = 0
  mode = 'perspective'
  orthographicSize = 0
  near = 0
  far = 0
  readonly position = new Point()
  looksAt = { x: 0, y: 0, z: 0 }
  lookAt(target: { x: number; y: number; z: number }): void { this.looksAt = { x: target.x, y: target.y, z: target.z } }
}
let camera: Camera
class View3D {
  readonly camera = new Camera()
  readonly root = new Container3D()
  constructor() { camera = this.camera }
  screenToWorld(): null { return null }
  worldToScreen(): { x: number; y: number } { return { x: 0, y: 0 } }
}
class DirectionalLight extends Container3D { lookAt(): void {} }
const lib = {
  View3D, Container3D, Mesh3D, Geometry3D, DirectionalLight,
  Material3D: Material, FlatMaterial: Material,
  Vector3: class {}, Plane: class {},
  srgbToLinear: (value: number): number => value,
}

// ── the frames, by hand ────────────────────────────────────────────────

const VIEW = { width: 1440, height: 900 }
let clock = 1000
let asked: Array<(now: number) => void> = []
let render: ReturnType<typeof vi.fn>

/** Let `ms` pass and draw the frames that were asked for. */
const frame = (ms = 16): void => {
  clock += ms
  const due = asked
  asked = []
  for (const draw of due) draw(clock)
}
/** Draw until nothing asks for another frame; says how many were drawn. */
const settle = (): number => {
  const before = render.mock.calls.length
  for (let guard = 0; asked.length && guard < 400; guard++) frame()
  return render.mock.calls.length - before
}

/** Where the camera stands from what it looks at: its turn and its tilt. */
const turn = (): { yaw: number; pitch: number } => {
  const x = camera.position.x - camera.looksAt.x
  const y = camera.position.y - camera.looksAt.y
  const z = camera.position.z - camera.looksAt.z
  const far = Math.hypot(x, y, z)
  return { yaw: Math.atan2(x, z), pitch: Math.asin(y / far) }
}

// ── the structure ──────────────────────────────────────────────────────

const node = (id: number, parent: number, name: string, depth: number, segments: string[], childCount = 0): TreeNode =>
  ({ id, parent, sig: `sig-${id}`, name, depth, segments, childCount, walked: true })
const here = ['hall', 'place']
const walked: TreeNode[] = [
  node(0, -1, 'place', 0, here, 3),
  node(1, 0, 'a', 1, [...here, 'a'], 2),
  node(2, 0, 'b', 1, [...here, 'b']),
  node(3, 0, 'c', 1, [...here, 'c'], 1),
  node(4, 1, 'a1', 2, [...here, 'a', 'a1']),
  node(5, 1, 'a2', 2, [...here, 'a', 'a2']),
  node(6, 3, 'c1', 2, [...here, 'c', 'c1']),
]
const options = { radius: 40, spacing: 44, flat: false }
const lay = (nodes: readonly TreeNode[], rowsUnderThePlace = 0): CubeStructure => {
  const composed = composeStructure(nodes, here, null)
  return layoutCubes(composed.nodes, composed.place, new Map(), {
    ...options, codeRows: new Map([[composed.place, rowsUnderThePlace]]),
  })
}
const idOf = (structure: CubeStructure, name: string): number => structure.cubes.find(cube => cube.name === name)!.id

let scene: InstanceType<typeof CubeScene>
let fetched: ReturnType<typeof vi.fn>

beforeEach(() => {
  clock = 1000
  asked = []
  pixi.textures.length = 0
  vi.stubGlobal('requestAnimationFrame', (draw: (now: number) => void) => { asked.push(draw); return asked.length })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
  // A face is composed on a canvas; here every stroke of it goes nowhere.
  const pen = new Proxy({}, {
    get: (_target, word) => (word === 'createLinearGradient' ? () => ({ addColorStop(): void {} }) : () => {}),
    set: () => true,
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => pen as never)
  fetched = vi.fn(async () => ({ blob: async () => new Blob(['picture']) }))
  vi.stubGlobal('fetch', fetched)
  vi.stubGlobal('createImageBitmap', async () => ({ width: 8, height: 8, close(): void {} }))

  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: VIEW.width })
  Object.defineProperty(host, 'clientHeight', { value: VIEW.height })
  document.body.appendChild(host)
  render = vi.fn()
  const app = {
    canvas: document.createElement('canvas'),
    stage: { addChild(): void {} },
    renderer: { resize(): void {} },
    render,
    destroy(): void {},
  }
  scene = new CubeScene(lib as never, host, app as never)
})

afterEach(() => {
  scene.dispose()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a swing the participant interrupts', () => {
  beforeEach(() => {
    scene.setStructure(lay(walked), false)
    scene.settle('page')
    settle()
  })

  for (const [gesture, act] of [
    ['a wheel notch', () => scene.zoomAt(700, 400, 1.1)],
    ['a drag', () => scene.pan(6, 4)],
  ] as const) {
    it(`ends flat on the tree’s side after ${gesture} in the middle of the turn`, () => {
      scene.arrange('tree')
      frame(300)
      const mid = turn()
      // The turn is under way: neither where it began nor on the side yet.
      expect(mid.yaw).toBeGreaterThan(0.62)
      expect(mid.yaw).toBeLessThan(Math.PI / 2 - 0.05)
      act()
      settle()
      frame(700)
      settle()
      // The cubes are in their rows and the view has gone flat: the rows of
      // code are laid by plain arithmetic from here, so the camera must be
      // looking from the side, level.
      expect(scene.treeMetrics().settled).toBe(true)
      expect(turn().yaw).toBeCloseTo(Math.PI / 2, 9)
      expect(turn().pitch).toBeCloseTo(0, 9)
    })
  }

  it('still stops a swing in 3D where it was taken', () => {
    scene.arrange('tree')
    frame(1000)
    settle()
    scene.arrange('page')
    frame(300)
    const taken = turn()
    scene.pan(6, 4)
    frame(900)
    settle()
    // Not finished for them: in 3D the camera is theirs to turn.
    expect(turn().yaw).toBeCloseTo(taken.yaw, 9)
    expect(turn().pitch).toBeCloseTo(taken.pitch, 9)
    expect(taken.yaw).toBeGreaterThan(0.62 + 0.05)
    expect(taken.yaw).toBeLessThan(Math.PI / 2 - 0.05)
  })
})

describe('refit — following the tree as its rows arrive', () => {
  /** The edge a tree cube is drawn with when the camera sits on a fit. */
  const drawnAt = (structure: CubeStructure): number =>
    (structure.edge * TREE_EDGE * VIEW.height) / (2 * fitTree(structure, VIEW.width, VIEW.height).viewHalf)

  it('draws no frames when the camera is already where the fit has it', () => {
    scene.setStructure(lay(walked, 100), false)
    scene.settle('tree')
    settle()
    scene.refit()
    expect(asked).toEqual([])
    // Rows arrive under a tree taller than the view: the cubes move once,
    // and the camera, already fitted, does not glide to where it stands.
    expect(scene.repose(lay(walked, 140), false)).toBe(true)
    scene.refit()
    expect(settle()).toBe(1)
  })

  it('glides to a fit that did change, and lands on it', () => {
    const short = lay(walked)
    // Enough rows that the whole tree no longer fits at a thumbnail's full
    // size: a few more rows under a short tree change nothing, the cubes are
    // already as large as a thumbnail stands.
    const fuller = lay(walked, 31)
    scene.setStructure(short, false)
    scene.settle('tree')
    settle()
    expect(scene.treeMetrics().edge).toBeCloseTo(drawnAt(short))
    scene.repose(fuller, false)
    scene.refit()
    frame(16)
    expect(asked.length).toBe(1)
    frame(400)
    settle()
    expect(scene.treeMetrics().edge).toBeCloseTo(drawnAt(fuller))
    // And having landed a hair off it or not, there is nothing left to do.
    scene.refit()
    expect(asked).toEqual([])
  })
})

describe('a face is drawn once', () => {
  it('carries every face into the next build, and draws only the cubes that are new', async () => {
    const first = lay(walked)
    scene.setStructure(first, false)
    expect(pixi.textures.length).toBe(first.cubes.length)
    expect(await scene.setPicture(idOf(first, 'c1'), 'blob:picture-of-c1')).toBe(true)
    const drawn = pixi.textures.length
    expect(drawn).toBe(first.cubes.length + 1)

    // A ring walked deeper: b1 arrives and takes the number c1 had.
    const grown = lay([...walked, node(7, 2, 'b1', 2, [...here, 'b', 'b1'])])
    expect(idOf(grown, 'b1')).toBe(idOf(first, 'c1'))
    scene.setStructure(grown, false)
    expect(pixi.textures.length - drawn).toBe(1)
    expect(pixi.textures.filter(texture => !texture.destroyed).length).toBe(grown.cubes.length)

    // c1 kept its picture on its new cube: handed in again, nothing is
    // fetched, decoded or composed.
    fetched.mockClear()
    expect(await scene.setPicture(idOf(grown, 'c1'), 'blob:picture-of-c1')).toBe(true)
    expect(fetched).not.toHaveBeenCalled()
    expect(pixi.textures.length - drawn).toBe(1)
    // And b1, on c1's old number, did not inherit it.
    expect(await scene.setPicture(idOf(grown, 'b1'), null)).toBe(true)
    expect(pixi.textures.length - drawn).toBe(1)
  })

  it('draws a face again only when its picture changed, and bares it when the picture is gone', async () => {
    const structure = lay(walked)
    scene.setStructure(structure, false)
    const a = idOf(structure, 'a')
    const bare = pixi.textures.length
    // A cube with no picture is already bare.
    await scene.setPicture(a, null)
    expect(pixi.textures.length).toBe(bare)
    await scene.setPicture(a, 'blob:one')
    await scene.setPicture(a, 'blob:one')
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(pixi.textures.length).toBe(bare + 1)
    await scene.setPicture(a, 'blob:two')
    expect(pixi.textures.length).toBe(bare + 2)
    // A face kept through a rebuild does not outlive a picture taken off its tile.
    scene.setStructure(lay(walked), false)
    await scene.setPicture(a, null)
    expect(pixi.textures.length).toBe(bare + 3)
    expect(pixi.textures.filter(texture => !texture.destroyed).length).toBe(structure.cubes.length)
  })

  it('lets go of the face of a tile that left', () => {
    scene.setStructure(lay(walked), false)
    const fewer = lay(walked.filter(tile => tile.name !== 'c1'))
    scene.setStructure(fewer, false)
    expect(pixi.textures.filter(texture => !texture.destroyed).length).toBe(fewer.cubes.length)
    scene.dispose()
    expect(pixi.textures.every(texture => texture.destroyed)).toBe(true)
  })

  it('makes nothing again for the same cubes stood somewhere else', () => {
    scene.setStructure(lay(walked), false)
    const drawn = pixi.textures.length
    expect(scene.repose(lay(walked, 12), false)).toBe(true)
    expect(pixi.textures.length).toBe(drawn)
    // Cubes that differ are built, and say so.
    expect(scene.repose(lay(walked.filter(tile => tile.name !== 'b')), false)).toBe(false)
  })
})
