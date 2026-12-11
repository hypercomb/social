// games/solomon/art/sprite-recorder.test.ts
//
// A fake 2D context for the sprite specs: it keeps the transform and the
// clip, and writes down every fill, stroke and image with the colour it used
// and the box it covers on the page (the path's points through the
// transform, cut to the clip). The specs ask it where a sprite drew and in
// which colours, never what pixels came out. Out of the build and out of
// spec collection.

/** One paint: what was done, in which colour, at what alpha, covering what. */
export interface SpritePaint {
  readonly op: 'fill' | 'stroke' | 'image'
  readonly style: string
  readonly alpha: number
  readonly composite: string
  readonly box: SpriteBox
  /** How many points the path had (moveTo and lineTo each count one). */
  readonly points: number
}

/** A box on the page: left, top, right, bottom. */
export interface SpriteBox { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

type Matrix = [number, number, number, number, number, number]

interface RecorderState {
  m: Matrix
  clip: SpriteBox | null
  fillStyle: unknown
  strokeStyle: unknown
  globalAlpha: number
  globalCompositeOperation: string
  lineWidth: number
  lineCap: string
  lineJoin: string
  font: string
  textAlign: string
  textBaseline: string
  imageSmoothingEnabled: boolean
}

const EMPTY: SpriteBox = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }

function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ]
}

/** The union of two boxes. */
export function spriteBoxUnion(a: SpriteBox, b: SpriteBox): SpriteBox {
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }
}

function intersect(a: SpriteBox, b: SpriteBox | null): SpriteBox {
  if (!b) return a
  return { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) }
}

/** A recording context and the paints it has seen. */
export class SpriteRecorder {
  readonly paints: SpritePaint[] = []
  readonly calls: string[] = []
  readonly canvas: { width: number; height: number }
  #state: RecorderState
  #stack: RecorderState[] = []
  #path: SpriteBox = EMPTY
  #points = 0

  constructor(width = 64, height = 64) {
    this.canvas = { width, height }
    this.#state = {
      m: [1, 0, 0, 1, 0, 0], clip: null, fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1,
      globalCompositeOperation: 'source-over', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
      font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', imageSmoothingEnabled: true,
    }
  }

  /** This recorder typed as the context the painters take. */
  get ctx(): CanvasRenderingContext2D { return this as unknown as CanvasRenderingContext2D }

  /** Every paint (fill and stroke, not images) in one of these colours. */
  inColour(...styles: string[]): SpritePaint[] {
    const want = new Set(styles.map(s => s.toLowerCase()))
    return this.paints.filter(p => p.op !== 'image' && want.has(p.style.toLowerCase()))
  }

  /** The box covered by the given paints (or by every fill and stroke). */
  bounds(paints: readonly SpritePaint[] = this.paints.filter(p => p.op !== 'image')): SpriteBox {
    return paints.filter(p => p.box.x0 <= p.box.x1 && p.box.y0 <= p.box.y1).reduce((acc, p) => spriteBoxUnion(acc, p.box), EMPTY)
  }

  // ── state ──
  get fillStyle(): unknown { return this.#state.fillStyle }
  set fillStyle(v: unknown) { this.#state.fillStyle = v }
  get strokeStyle(): unknown { return this.#state.strokeStyle }
  set strokeStyle(v: unknown) { this.#state.strokeStyle = v }
  get globalAlpha(): number { return this.#state.globalAlpha }
  set globalAlpha(v: number) { this.#state.globalAlpha = v }
  get globalCompositeOperation(): string { return this.#state.globalCompositeOperation }
  set globalCompositeOperation(v: string) { this.#state.globalCompositeOperation = v }
  get lineWidth(): number { return this.#state.lineWidth }
  set lineWidth(v: number) { this.#state.lineWidth = v }
  get lineCap(): string { return this.#state.lineCap }
  set lineCap(v: string) { this.#state.lineCap = v }
  get lineJoin(): string { return this.#state.lineJoin }
  set lineJoin(v: string) { this.#state.lineJoin = v }
  get font(): string { return this.#state.font }
  set font(v: string) { this.#state.font = v }
  get textAlign(): string { return this.#state.textAlign }
  set textAlign(v: string) { this.#state.textAlign = v }
  get textBaseline(): string { return this.#state.textBaseline }
  set textBaseline(v: string) { this.#state.textBaseline = v }
  get imageSmoothingEnabled(): boolean { return this.#state.imageSmoothingEnabled }
  set imageSmoothingEnabled(v: boolean) { this.#state.imageSmoothingEnabled = v }

  save(): void { this.#stack.push({ ...this.#state, m: [...this.#state.m] as Matrix }) }
  restore(): void { const s = this.#stack.pop(); if (s) this.#state = s }

  // ── transform ──
  translate(x: number, y: number): void { this.#apply([1, 0, 0, 1, x, y]) }
  scale(x: number, y: number): void { this.calls.push(`scale(${x},${y})`); this.#apply([x, 0, 0, y, 0, 0]) }
  rotate(a: number): void { const c = Math.cos(a), s = Math.sin(a); this.#apply([c, s, -s, c, 0, 0]) }
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.#apply([a, b, c, d, e, f]) }
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void { this.#state.m = [a, b, c, d, e, f] }
  resetTransform(): void { this.#state.m = [1, 0, 0, 1, 0, 0] }
  #apply(t: Matrix): void { this.#state.m = multiply(this.#state.m, t) }
  #point(x: number, y: number, rx = 0, ry = rx): void {
    const m = this.#state.m
    for (const [dx, dy] of rx || ry ? [[-rx, -ry], [rx, -ry], [-rx, ry], [rx, ry]] : [[0, 0]]) {
      const px = m[0] * (x + dx!) + m[2] * (y + dy!) + m[4], py = m[1] * (x + dx!) + m[3] * (y + dy!) + m[5]
      this.#path = spriteBoxUnion(this.#path, { x0: px, y0: py, x1: px, y1: py })
    }
  }

  // ── paths ──
  beginPath(): void { this.#path = EMPTY; this.#points = 0 }
  closePath(): void {}
  moveTo(x: number, y: number): void { this.#point(x, y); this.#points++ }
  lineTo(x: number, y: number): void { this.#point(x, y); this.#points++ }
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void { this.#point(cx, cy); this.#point(x, y); this.#points++ }
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void { this.#point(c1x, c1y); this.#point(c2x, c2y); this.#point(x, y); this.#points++ }
  arcTo(x1: number, y1: number, x2: number, y2: number): void { this.#point(x1, y1); this.#point(x2, y2); this.#points++ }
  arc(x: number, y: number, r: number): void { this.#point(x, y, Math.abs(r)); this.#points++ }
  ellipse(x: number, y: number, rx: number, ry: number, turn = 0): void {
    const flat = Math.abs(Math.sin(turn)) < 1e-6
    const r = Math.max(Math.abs(rx), Math.abs(ry))
    if (flat) this.#point(x, y, Math.abs(rx), Math.abs(ry)); else this.#point(x, y, r)
    this.#points++
  }
  rect(x: number, y: number, w: number, h: number): void { this.#point(x, y); this.#point(x + w, y + h); this.#points += 4 }
  roundRect(x: number, y: number, w: number, h: number): void { this.rect(x, y, w, h) }

  // ── painting ──
  fill(): void { this.#paint('fill', this.#path, this.#state.fillStyle) }
  stroke(): void { this.#paint('stroke', this.#path, this.#state.strokeStyle) }
  clip(): void { this.#state.clip = intersect(this.#path, this.#state.clip) }
  fillRect(x: number, y: number, w: number, h: number): void { this.#rectPaint('fill', x, y, w, h, this.#state.fillStyle) }
  strokeRect(x: number, y: number, w: number, h: number): void { this.#rectPaint('stroke', x, y, w, h, this.#state.strokeStyle) }
  clearRect(): void { this.calls.push('clearRect') }
  drawImage(_img: unknown, ...args: number[]): void {
    const [x, y, w, h] = args.length >= 8 ? args.slice(4) : args
    const saved = this.#path
    this.#path = EMPTY
    this.#point(x ?? 0, y ?? 0); this.#point((x ?? 0) + (w ?? 0), (y ?? 0) + (h ?? 0))
    this.#paint('image', this.#path, 'image')
    this.#path = saved
  }
  fillText(): void {}
  strokeText(): void {}
  measureText(text: string): { width: number } { return { width: text.length * 6 } }
  setLineDash(d: number[]): void { this.calls.push(`setLineDash(${d.join(',')})`) }
  getLineDash(): number[] { return [] }
  createLinearGradient(): { addColorStop: () => void } { return { addColorStop: () => {} } }
  createRadialGradient(): { addColorStop: () => void } { return { addColorStop: () => {} } }
  createPattern(): null { return null }

  #rectPaint(op: 'fill' | 'stroke', x: number, y: number, w: number, h: number, style: unknown): void {
    const saved = this.#path, savedPoints = this.#points
    this.#path = EMPTY
    this.#point(x, y); this.#point(x + w, y + h)
    this.#points = 4
    this.#paint(op, this.#path, style)
    this.#path = saved
    this.#points = savedPoints
  }
  #paint(op: SpritePaint['op'], box: SpriteBox, style: unknown): void {
    this.paints.push({
      op, style: typeof style === 'string' ? style : 'gradient', alpha: this.#state.globalAlpha,
      composite: this.#state.globalCompositeOperation, box: intersect(box, this.#state.clip), points: this.#points,
    })
  }
}

/** Page canvases (the glow sprites bake into one) get a recorder too. */
export function installSpriteCanvas(): void {
  const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement) => unknown }
  proto.getContext = function (this: HTMLCanvasElement) { return new SpriteRecorder(this.width, this.height) }
}
