// games/bubble/parts/compose.spec.ts
//
// The composition reads every supplier's rows, makes each canonical, signs
// it and dedupes by signature. A refused text and a supplier that throws are
// counted, never fatal. A pack's and the built-in rows are signed once per
// supplier; the hive's are read afresh.

import { describe, expect, it } from 'vitest'
import { encodeRoundText } from '../hive/round-tiles.js'
import { MEADOW_ROUNDS } from '../rounds/meadow.js'
import { composeParts } from './compose.js'
import { canonicalPartText } from './parts-format.js'
import { partsContext, signText, supplierOf } from './parts-fixture.test.js'

const ROUND = canonicalPartText('round', MEADOW_ROUNDS[0])
const OFFER = canonicalPartText('offer', { item: 'wings', price: 7, world: 'any' })

describe('composeParts', () => {
  it('signs each canonical text, and one row given twice meets at one signature with both origins', async () => {
    // The same offer, written loosely by one supplier and canonically by another.
    const loose = 'bubblebee:offer 1\n\nWORLD: any\nprice:   7\nitem: wings\n'
    const catalog = await composeParts([
      supplierOf('games/bubble/packs/a', 'pack', [ROUND, OFFER]),
      supplierOf('games/bubble/packs/b', 'pack', [loose]),
    ], partsContext())
    expect(catalog.refused).toEqual([])
    expect(catalog.rows.map(entry => entry.row.sig)).toEqual([signText(ROUND), signText(OFFER)].sort())
    const offer = catalog.rows.find(entry => entry.row.kind === 'offer')!
    expect(offer.row.text).toBe(OFFER)
    expect(offer.row.id).toBe('')
    expect(offer.from).toEqual([
      { name: 'games/bubble/packs/a', standing: 'pack', index: 1 },
      { name: 'games/bubble/packs/b', standing: 'pack', index: 0 },
    ])
    expect(catalog.rows.find(entry => entry.row.kind === 'round')!.row.id).toBe('meadow-1')
  })

  it('an unedited hive tile and a pack\'s round dedupe: the hive supplier lifts tiles with the header', async () => {
    const catalog = await composeParts([
      supplierOf('games/bubble/packs/meadow', 'pack', [ROUND]),
      supplierOf('hive:bubblebee-v1', 'hive', [canonicalPartText('round', MEADOW_ROUNDS[0])]),
    ], partsContext())
    expect(catalog.rows).toHaveLength(1)
    expect(catalog.rows[0].from.map(origin => origin.standing)).toEqual(['pack', 'hive'])
  })

  it('refuses a headerless text from a pack, naming the supplier, and keeps the rest', async () => {
    const catalog = await composeParts([supplierOf('games/bubble/packs/a', 'pack', [encodeRoundText(MEADOW_ROUNDS[1]), OFFER])], partsContext())
    expect(catalog.rows.map(entry => entry.row.kind)).toEqual(['offer'])
    expect(catalog.refused).toEqual([{ from: 'games/bubble/packs/a', problems: ['part: the first line must be the header bubblebee:<kind> 1, like bubblebee:round 1'] }])
  })

  it('a supplier that throws costs one refusal; the others still count', async () => {
    const catalog = await composeParts([
      supplierOf('games/bubble/packs/broken', 'pack', async () => { throw new Error('no rows file') }),
      supplierOf('games/bubble/packs/a', 'pack', [OFFER]),
    ], partsContext())
    expect(catalog.rows).toHaveLength(1)
    expect(catalog.refused).toEqual([{ from: 'games/bubble/packs/broken', problems: ['games/bubble/packs/broken: its rows could not be read (no rows file)'] }])
  })

  it('signs a pack\'s and the built-in rows once per supplier object, and the hive\'s every time', async () => {
    let hiveLoads = 0
    let packLoads = 0
    const pack = supplierOf('games/bubble/packs/a', 'pack', async () => { packLoads++; return [OFFER] })
    const builtIn = supplierOf('built-in', 'built-in', async () => [ROUND])
    const hive = supplierOf('hive:bubblebee-v1', 'hive', async () => { hiveLoads++; return [ROUND] })
    const context = partsContext()
    const first = await composeParts([pack, builtIn, hive], context)
    const signedOnce = context.signed()
    const second = await composeParts([pack, builtIn, hive], context)
    expect(second).toEqual(first)
    expect(packLoads).toBe(1)
    expect(hiveLoads).toBe(2)
    expect(context.signed() - signedOnce).toBe(1)
    // A new supplier object is read anew.
    await composeParts([supplierOf('games/bubble/packs/a', 'pack', async () => { packLoads++; return [OFFER] })], context)
    expect(packLoads).toBe(2)
  })

  it('gives the same catalog whatever order a supplier lists its rows in', async () => {
    const texts = [ROUND, OFFER, canonicalPartText('round', MEADOW_ROUNDS[2])]
    const one = await composeParts([supplierOf('p', 'pack', texts)], partsContext())
    const two = await composeParts([supplierOf('p', 'pack', [...texts].reverse())], partsContext())
    expect(two.rows.map(entry => entry.row)).toEqual(one.rows.map(entry => entry.row))
  })
})
