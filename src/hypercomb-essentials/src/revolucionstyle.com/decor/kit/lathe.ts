// revolucionstyle.com/decor/kit/lathe.ts
//
// A SHAPE TURNED ON A LATHE — the arrays for a solid of revolution about the
// X axis. Pure numbers, no renderer: an artifact hands the result to whatever
// 3D library the frame lends it.
//
// A cigar, its band, its ash and its ember are all this one shape with a
// different outline, so the outline is the only thing an artifact writes.

/** One ring of the outline: where along the axis, and how far out. */
export interface LatheRing {
  readonly x: number
  readonly r: number
}

export interface LatheArrays {
  readonly positions: Float32Array
  readonly normals: Float32Array
  readonly uvs: Float32Array
  readonly indices: Uint32Array
}

/** Pushes one vertex in or out. Given where it sits (`x` along the axis,
 *  `angle` around it, `r` its outline radius), answers the radius to use. */
export type LatheDisplace = (x: number, angle: number, r: number) => number

/**
 * Turn `profile` about the X axis in `segments` steps.
 *
 * `u` runs once around (the seam vertex is doubled so a picture wraps without
 * a smear), `v` runs along the outline by its drawn length, 0 at the first
 * ring and 1 at the last. Normals are measured from the displaced surface, so
 * a `displace` that roughens the shape is lit as rough.
 */
export function lathe(profile: readonly LatheRing[], segments: number, displace?: LatheDisplace): LatheArrays {
  const rings = profile.length
  const around = Math.max(3, Math.floor(segments))
  if (rings < 2) throw new Error('a lathe needs at least two rings')
  const cols = around + 1
  const count = rings * cols

  const positions = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const uvs = new Float32Array(count * 2)
  const indices = new Uint32Array((rings - 1) * around * 6)

  // v by drawn length along the outline.
  const along = new Float32Array(rings)
  for (let i = 1; i < rings; i++) {
    along[i] = along[i - 1] + Math.hypot(profile[i].x - profile[i - 1].x, profile[i].r - profile[i - 1].r)
  }
  const total = along[rings - 1] || 1

  for (let i = 0; i < rings; i++) {
    const ring = profile[i]
    for (let j = 0; j < cols; j++) {
      // The doubled seam column sits exactly on column 0.
      const angle = ((j % around) / around) * Math.PI * 2
      const r = ring.r <= 0 ? 0 : Math.max(0, displace ? displace(ring.x, angle, ring.r) : ring.r)
      const at = (i * cols + j) * 3
      positions[at] = ring.x
      positions[at + 1] = r * Math.cos(angle)
      positions[at + 2] = r * Math.sin(angle)
      const uv = (i * cols + j) * 2
      uvs[uv] = j / around
      uvs[uv + 1] = along[i] / total
    }
  }

  const p = (i: number, j: number): number => (i * cols + ((j + around) % around)) * 3
  for (let i = 0; i < rings; i++) {
    const before = Math.max(0, i - 1)
    const after = Math.min(rings - 1, i + 1)
    for (let j = 0; j < cols; j++) {
      const a = p(before, j), b = p(after, j)
      const c = p(i, j - 1), d = p(i, j + 1)
      const ax = positions[b] - positions[a], ay = positions[b + 1] - positions[a + 1], az = positions[b + 2] - positions[a + 2]
      const cx = positions[d] - positions[c], cy = positions[d + 1] - positions[c + 1], cz = positions[d + 2] - positions[c + 2]
      // around × along points out of the solid.
      let nx = cy * az - cz * ay
      let ny = cz * ax - cx * az
      let nz = cx * ay - cy * ax
      let length = Math.sqrt(nx * nx + ny * ny + nz * nz)
      if (length < 1e-9) {
        // A pole: the ring has closed to a point, so it faces along the axis.
        const inward = i === 0 ? -1 : 1
        nx = inward; ny = 0; nz = 0; length = 1
      }
      const at = (i * cols + j) * 3
      normals[at] = nx / length
      normals[at + 1] = ny / length
      normals[at + 2] = nz / length
    }
  }

  let k = 0
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * cols + j
      const b = a + cols
      // Counter-clockwise seen from outside.
      indices[k++] = a; indices[k++] = a + 1; indices[k++] = b
      indices[k++] = b; indices[k++] = a + 1; indices[k++] = b + 1
    }
  }

  return { positions, normals, uvs, indices }
}

/** A repeatable random stream: the same seed draws the same cigar. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Smooth noise over a ring: `angle` wraps, `x` does not. Roughly -1..1. */
export function ringNoise(x: number, angle: number, seed: number): number {
  return (
    Math.sin(x * 3.1 + seed) * Math.cos(angle * 3 + seed * 1.7) * 0.5 +
    Math.sin(x * 7.3 + angle * 5 + seed * 0.3) * 0.3 +
    Math.cos(x * 13.7 - angle * 8 + seed * 2.1) * 0.2
  )
}
