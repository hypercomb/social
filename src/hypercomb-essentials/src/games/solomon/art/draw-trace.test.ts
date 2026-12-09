// games/solomon/art/draw-trace.test.ts
//
// A recording 2D context for the renderer's cut check: every call and every
// property set is written down (numbers rounded), so a log can be hashed
// before the renderer is split into files and compared after. The canvases
// the renderer bakes into get recording contexts too. Out of the build and
// out of spec collection.

import { fnvText, hex8 } from '../places/golden-trace.test.js'

/** Numbers are kept to a millionth, so float noise in the last bits never counts. */
const ROUND = 1e6

/** The 2D context methods the recorder answers; anything else is a property. */
const METHODS = new Set([
  'arc', 'arcTo', 'beginPath', 'bezierCurveTo', 'clearRect', 'clip', 'closePath', 'createConicGradient',
  'createImageData', 'createLinearGradient', 'createPattern', 'createRadialGradient', 'drawImage', 'ellipse',
  'fill', 'fillRect', 'fillText', 'getImageData', 'getLineDash', 'getTransform', 'isPointInPath', 'isPointInStroke',
  'lineTo', 'measureText', 'moveTo', 'putImageData', 'quadraticCurveTo', 'rect', 'reset', 'resetTransform',
  'restore', 'rotate', 'roundRect', 'save', 'scale', 'setLineDash', 'setTransform', 'stroke', 'strokeRect',
  'strokeText', 'transform', 'translate',
])

/** The defaults a fresh context reads back before anything is set. */
const DEFAULTS: Readonly<Record<string, unknown>> = {
  globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000', strokeStyle: '#000000',
  lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0, font: '10px sans-serif',
  textAlign: 'start', textBaseline: 'alphabetic', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)',
  shadowOffsetX: 0, shadowOffsetY: 0, imageSmoothingEnabled: true, filter: 'none',
}

/** A width the fake text measure gives per character. */
const GLYPH_WIDTH = 6

/** One recording session: the log every recorder in it writes to. */
export class DrawLog {
  readonly lines: string[] = []
  #ids = new WeakMap<object, string>()
  #next = 0

  name(kind: string, thing: object): string {
    let id = this.#ids.get(thing)
    if (!id) { id = `${kind}${this.#next++}`; this.#ids.set(thing, id) }
    return id
  }

  /** The words for one argument: numbers rounded, recorded objects by name. */
  word(v: unknown): string {
    if (typeof v === 'number') return String(Math.round(v * ROUND) / ROUND)
    if (typeof v === 'string' || typeof v === 'boolean' || v === null || v === undefined) return JSON.stringify(v) ?? 'undefined'
    if (Array.isArray(v)) return `[${v.map(e => this.word(e)).join(',')}]`
    if (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) return `${this.name('canvas', v)}(${v.width}x${v.height})`
    if (v instanceof RecordedPath) return `path[${v.ops.join(';')}]`
    if (typeof v === 'object') {
      const id = this.#ids.get(v)
      if (id) return id
      return `{${Object.keys(v).sort().map(k => `${k}:${this.word((v as Record<string, unknown>)[k])}`).join(',')}}`
    }
    return typeof v
  }

  write(line: string): void { this.lines.push(line) }

  /** The hash of everything written since the last call, then a fresh start. */
  take(): string {
    const h = hex8(fnvText(this.lines.join('\n')))
    this.lines.length = 0
    return h
  }

  /** A recording context; its calls land in this log under its own name. */
  context(owner: string): CanvasRenderingContext2D {
    const log = this
    let state: Record<string, unknown> = { ...DEFAULTS }
    const stack: Record<string, unknown>[] = []
    let dash: number[] = []
    const gradient = (kind: string, args: unknown[]): object => {
      const g = {
        addColorStop(offset: number, color: string): void { log.write(`${log.name('gradient', g)}.addColorStop(${log.word(offset)},${log.word(color)})`) },
      }
      log.write(`${owner}.${kind}(${args.map(a => log.word(a)).join(',')}) -> ${log.name('gradient', g)}`)
      return g
    }
    const target: Record<string, unknown> = {}
    const context = new Proxy(target, {
      get(_t, key) {
        if (typeof key !== 'string') return undefined
        if (!METHODS.has(key)) return key in state ? state[key] : undefined
        return (...args: unknown[]): unknown => {
          if (key === 'createLinearGradient' || key === 'createRadialGradient' || key === 'createConicGradient') return gradient(key, args)
          log.write(`${owner}.${key}(${args.map(a => log.word(a)).join(',')})`)
          if (key === 'save') stack.push({ ...state })
          if (key === 'restore') state = stack.pop() ?? state
          if (key === 'setLineDash') dash = [...(args[0] as number[])]
          if (key === 'getLineDash') return [...dash]
          if (key === 'measureText') {
            const width = String(args[0]).length * GLYPH_WIDTH
            return { width, actualBoundingBoxAscent: GLYPH_WIDTH, actualBoundingBoxDescent: 2, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width }
          }
          if (key === 'createPattern') return { pattern: log.word(args[0]) }
          return undefined
        }
      },
      set(_t, key, value) {
        if (typeof key !== 'string') return false
        state[key] = value
        log.write(`${owner}.${key}=${log.word(value)}`)
        return true
      },
    })
    return context as unknown as CanvasRenderingContext2D
  }
}

/** A path that remembers what was drawn into it. */
export class RecordedPath {
  readonly ops: string[] = []
  constructor(from?: RecordedPath | string) { if (from instanceof RecordedPath) this.ops.push(...from.ops) }
}
for (const op of ['moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'quadraticCurveTo', 'bezierCurveTo', 'rect', 'roundRect', 'closePath']) {
  Object.defineProperty(RecordedPath.prototype, op, {
    value(this: RecordedPath, ...args: number[]) { this.ops.push(`${op}(${args.map(a => Math.round(a * ROUND) / ROUND).join(',')})`) },
  })
}

/** Points every baked canvas at the log and gives the page a path class;
 *  returns the undo. */
export function installRecorder(log: DrawLog): () => void {
  const proto = HTMLCanvasElement.prototype
  const before = proto.getContext
  const hadPath = 'Path2D' in globalThis
  const path = (globalThis as Record<string, unknown>)['Path2D']
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()
  proto.getContext = function (this: HTMLCanvasElement): CanvasRenderingContext2D {
    let context = contexts.get(this)
    if (!context) { context = log.context(log.name('canvas', this)); contexts.set(this, context) }
    return context
  } as unknown as typeof proto.getContext
  ;(globalThis as Record<string, unknown>)['Path2D'] = RecordedPath
  return () => {
    proto.getContext = before
    if (hadPath) (globalThis as Record<string, unknown>)['Path2D'] = path
    else delete (globalThis as Record<string, unknown>)['Path2D']
  }
}
