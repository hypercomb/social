// revolucionstyle.com/decor/kit/parts/hexagon.ts
//
// THE HEXAGON, POINT UP.
//
// The Hypercomb mark stands on a point: one corner straight up, one straight
// down, two flat sides left and right. A band's medallion, the stamp's die,
// the mark of an entry that is published and the cells of a band's lattice
// are all this outline at a different size.

/** As much of a brush as an outline needs: a canvas's, or a `Path2D`. */
export interface OutlineBrush {
  beginPath?(): void
  moveTo(x: number, y: number): void
  lineTo(x: number, y: number): void
  closePath(): void
}

/** The six corners of a hexagon `r` from its middle at (x, y), from the top
 *  corner, clockwise as a canvas draws (y down). */
export function hexagonCorners(x: number, y: number, r: number): [number, number][] {
  const corners: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 3
    corners.push([x + r * Math.cos(a), y + r * Math.sin(a)])
  }
  return corners
}

/** Begin a path and trace the hexagon on it, closed. The caller fills,
 *  strokes or clips. */
export function hexagonPath(brush: OutlineBrush, x: number, y: number, r: number): void {
  brush.beginPath?.()
  hexagonCorners(x, y, r).forEach(([px, py], i) => (i === 0 ? brush.moveTo(px, py) : brush.lineTo(px, py)))
  brush.closePath()
}
