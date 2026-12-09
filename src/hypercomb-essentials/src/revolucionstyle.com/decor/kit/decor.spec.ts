import { describe, expect, it } from 'vitest'
import { DecorRegistry, decorWords, writeAspect, type DecorArtifact } from './decor.js'
import { lathe, seeded } from './lathe.js'

const artifact = (name: string): DecorArtifact => ({ name, label: name, make: () => { throw new Error('not made in a spec') } })

describe('decorWords', () => {
  const known = (word: string): boolean => word === 'cigar' || word === 'ashtray'

  it('shows every trait that names a decoration, in order, once', () => {
    expect(decorWords(['origin', 'Ashtray', 'cigar', 'ashtray'], 'journal', known)).toEqual(['ashtray', 'cigar'])
  })

  it('a tile that is a decoration shows itself alone', () => {
    expect(decorWords(['cigar', 'ashtray'], 'Cigar', known)).toEqual(['cigar'])
  })

  it('shows nothing where nothing is a decoration', () => {
    expect(decorWords(['origin', 'pairing'], 'journal', known)).toEqual([])
  })
})

describe('DecorRegistry', () => {
  it('gathers in the order asked and drops what it does not have', () => {
    const registry = new DecorRegistry()
    registry.add(artifact('cigar'))
    registry.add(artifact('ashtray'))
    expect(registry.gather(['ashtray', 'lighter', 'cigar']).map(a => a.name)).toEqual(['ashtray', 'cigar'])
    expect(registry.gather().map(a => a.name)).toEqual(['cigar', 'ashtray'])
  })

  it('says when it changes', () => {
    const registry = new DecorRegistry()
    let changes = 0
    registry.addEventListener('change', () => changes++)
    registry.add(artifact('cigar'))
    expect(changes).toBe(1)
  })
})

describe('lathe', () => {
  const shape = lathe([{ x: 0, r: 0 }, { x: 1, r: 1 }, { x: 2, r: 1 }, { x: 3, r: 0 }], 8)

  it('makes a doubled seam column so a picture wraps', () => {
    expect(shape.positions.length).toBe(4 * 9 * 3)
    expect(shape.indices.length).toBe(3 * 8 * 6)
    // column 8 sits on column 0, one full turn of u later
    const ring = 1 * 9
    expect(shape.positions[(ring + 8) * 3 + 1]).toBeCloseTo(shape.positions[ring * 3 + 1])
    expect(shape.uvs[(ring + 8) * 2]).toBe(1)
    expect(shape.uvs[ring * 2]).toBe(0)
  })

  it('faces every normal out of the solid', () => {
    for (let ring = 1; ring <= 2; ring++) {
      for (let j = 0; j < 9; j++) {
        const at = (ring * 9 + j) * 3
        const out = shape.positions[at + 1] * shape.normals[at + 1] + shape.positions[at + 2] * shape.normals[at + 2]
        expect(out).toBeGreaterThan(0)
      }
    }
    // the closed ends face along the axis, away from the middle
    expect(shape.normals[0]).toBe(-1)
    expect(shape.normals[3 * 9 * 3]).toBe(1)
  })

  it('winds its triangles counter-clockwise seen from outside', () => {
    const [a, b, c] = [shape.indices[8 * 6], shape.indices[8 * 6 + 1], shape.indices[8 * 6 + 2]].map(i => i * 3)
    const p = shape.positions
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2]
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    // the triangle sits near angle 0, where "out" is +Y
    expect(face[1]).toBeGreaterThan(0)
    void ux; void vx
  })

  it('writes an aspect as its own line, and adds to the line once it is there', () => {
    let words = writeAspect('Padron 1964', 'Flavour', 'Cocoa')
    expect(words).toBe('Padron 1964\nFlavour: Cocoa')
    words = writeAspect(words, 'flavour', 'Cedar')
    expect(words).toBe('Padron 1964\nFlavour: Cocoa, Cedar')
    expect(writeAspect(words, 'Flavour', 'cocoa')).toBe(words)
    expect(writeAspect(words, 'Pairing', '')).toBe('Padron 1964\nFlavour: Cocoa, Cedar\nPairing: ')
    expect(writeAspect('Pairing: ', 'Pairing', 'Rum')).toBe('Pairing: Rum')
  })

  it('a naming aspect sets the first line and leaves the parts alone', () => {
    expect(writeAspect('', 'Cigar', 'Padron 1964', true)).toBe('Padron 1964')
    expect(writeAspect('Old name\nBurn: even', 'Cigar', 'Padron 1964', true)).toBe('Padron 1964\nBurn: even')
    expect(writeAspect('Burn: even', 'Cigar', 'Padron 1964', true)).toBe('Padron 1964\nBurn: even')
  })

  it('draws the same stream from the same seed', () => {
    const a = seeded(7), b = seeded(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})
