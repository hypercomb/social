import { describe, expect, it } from 'vitest'
import { MATERIAL_TINT } from '../decor/look/journal-look.js'
import VITOLA_STARTER from '../decor/artifacts/seal/seals/vitola-starter.json'
import WRAPPER_STARTER from '../decor/artifacts/seal/seals/wrapper-starter.json'
import { cigarWordsOf } from './cigar.js'
import { makeCigarRecord } from './cigar-record.js'
import { foldValue, isValueId } from './cigar-words.js'
import {
  CIGAR_DEFAULT_SHADE, CIGAR_DEFAULT_VITOLA, CIGAR_SHADES, CIGAR_TIP, CIGAR_VITOLAS, CIGAR_VITOLAS_BY_LENGTH,
  CIGAR_VITOLA_SIZES, CM_PER_INCH, cigarFormOf, cigarHeadLength, cigarLength, cigarOutline, cigarPath, cigarRadius,
  cigarRadiusAt, isCigarShade, isCigarVitola, isPointed, pointedEase, pointedHead, shadeOf, vitolaOf,
  type CigarRing, type CigarVitola,
} from './cigar-form.js'

/** The radius of a ringed outline at `x`, read between its rings. */
const between = (rings: readonly CigarRing[], x: number): number => {
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!, b = rings[i]!
    if (x <= b.x) return a.r + (b.r - a.r) * (b.x === a.x ? 1 : (x - a.x) / (b.x - a.x))
  }
  return rings.at(-1)!.r
}

/** The points of a flat path, in the order they are drawn. */
const pointsOf = (path: string): { x: number; y: number }[] =>
  [...path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(found => ({ x: Number(found[1]), y: Number(found[2]) }))

// ── the size table ────────────────────────────────────────────────────

describe('the one size table', () => {
  it('holds the trade\'s standard sizes, as jwize\'s open question 4 was answered', () => {
    const sold = (vitola: CigarVitola): [number, number] => [CIGAR_VITOLA_SIZES[vitola].inches, CIGAR_VITOLA_SIZES[vitola].ring]
    expect(sold('corona')).toEqual([5.5, 42])
    expect(sold('robusto')).toEqual([5, 50])
    expect(sold('toro')).toEqual([6, 50])
    expect(sold('churchill')).toEqual([7, 47])
    expect(sold('panatela')).toEqual([6, 38])
    expect(sold('lonsdale')).toEqual([6.5, 42])
    expect(sold('torpedo')).toEqual([6.125, 52])
    expect(sold('gordo')).toEqual([6, 60])
    expect(sold('lancero')).toEqual([7.5, 38])
    // The three the answer did not name keep the size the cigar and the
    // humidor already agreed on.
    expect(sold('petit-corona')).toEqual([4.5, 42])
    expect(sold('belicoso')).toEqual([5.5, 52])
    expect(sold('perfecto')).toEqual([5, 48])
  })

  it('names exactly the vitolas the vitola seal offers, in its order, and keeps no second list', () => {
    expect(CIGAR_VITOLAS).toEqual(VITOLA_STARTER.values.map(value => value.id))
    expect(Object.keys(CIGAR_VITOLA_SIZES)).toEqual([...CIGAR_VITOLAS])
    for (const vitola of CIGAR_VITOLAS) {
      // A vitola's word is a stable id and its own fold: it is found by what was written.
      expect(isValueId(vitola), vitola).toBe(true)
      expect(foldValue(vitola), vitola).toBe(vitola)
      expect(isCigarVitola(vitola), vitola).toBe(true)
    }
    expect(isCigarVitola('cohiba')).toBe(false)
    expect(isCigarVitola('toString')).toBe(false)
    expect(isCigarVitola(undefined)).toBe(false)
    expect(isCigarVitola(CIGAR_DEFAULT_VITOLA)).toBe(true)
  })

  it('cannot be changed by whoever reads it', () => {
    expect(Object.isFrozen(CIGAR_VITOLA_SIZES)).toBe(true)
    expect(Object.isFrozen(CIGAR_VITOLAS)).toBe(true)
    expect(Object.isFrozen(CIGAR_VITOLAS_BY_LENGTH)).toBe(true)
    for (const vitola of CIGAR_VITOLAS) expect(Object.isFrozen(CIGAR_VITOLA_SIZES[vitola]), vitola).toBe(true)
  })

  it('measures a vitola in whatever unit is asked', () => {
    expect(cigarLength('robusto')).toBeCloseTo(12.7, 9)
    expect(cigarLength('robusto', 1)).toBe(5)
    expect(cigarRadius('robusto', 1)).toBe(50 / 64 / 2)
    expect(cigarRadius('robusto')).toBeCloseTo((50 / 64) * CM_PER_INCH / 2, 12)
    expect(cigarLength('churchill')).toBeGreaterThan(cigarLength('robusto'))
    expect(cigarLength('robusto')).toBeGreaterThan(cigarLength('petit-corona'))
    expect(cigarRadius('robusto')).toBeGreaterThan(cigarRadius('petit-corona'))
  })

  it('lays a chart shortest first, the slimmer first at one length', () => {
    expect([...CIGAR_VITOLAS_BY_LENGTH].sort()).toEqual([...CIGAR_VITOLAS].sort())
    expect(CIGAR_VITOLAS_BY_LENGTH).toEqual([
      'petit-corona', 'perfecto', 'robusto', 'corona', 'belicoso', 'panatela', 'toro', 'gordo', 'torpedo', 'lonsdale', 'churchill', 'lancero',
    ])
  })
})

// ── which vitola some words name ──────────────────────────────────────

describe('the vitola some words name', () => {
  it('reads a vitola by the one fold, however it was spelled', () => {
    for (const spelling of ['Petit Corona', 'petit corona', 'petit-corona', 'Petit-Corona', 'PETIT CORONA', 'Petit Corona.', '  petit   corona ']) {
      expect(vitolaOf(spelling), spelling).toBe('petit-corona')
    }
    expect(vitolaOf(' Robusto')).toBe('robusto')
    expect(vitolaOf('TORPEDO')).toBe('torpedo')
  })

  it('names a vitola only by its own word', () => {
    expect(vitolaOf('Double Corona')).toBeNull()
    expect(vitolaOf('Gran Robusto')).toBeNull()
    expect(vitolaOf('Pyramid')).toBeNull()
    expect(vitolaOf('other')).toBeNull()
    expect(vitolaOf('')).toBeNull()
    expect(vitolaOf(undefined)).toBeNull()
    expect(vitolaOf(42)).toBeNull()
  })

  it('resolves every vitola the seal offers to its own size, named', () => {
    for (const { id } of VITOLA_STARTER.values) {
      const form = cigarFormOf(id)
      expect(form.how, id).toBe('named')
      expect(form.vitola, id).toBe(id)
      expect(form.size, id).toBe(CIGAR_VITOLA_SIZES[id as CigarVitola])
      expect(form.size.inches, id).toBeGreaterThan(4)
      expect(form.size.ring, id).toBeGreaterThanOrEqual(38)
    }
  })

  it('resolves every vitola the old form offered, its "petit corona" with a space among them', () => {
    // journal/journal-entry.ts `Vitola` and the old form's select (journal-entry.drone.ts).
    const old = ['robusto', 'toro', 'corona', 'churchill', 'lancero', 'gordo', 'belicoso', 'torpedo', 'perfecto', 'petit corona', 'lonsdale', 'panatela']
    for (const word of old) {
      const form = cigarFormOf(word)
      expect(form.how, word).toBe('named')
      expect(form.vitola, word).toBe(foldValue(word))
    }
    // "Not one of these" says nothing about the cigar.
    expect(cigarFormOf('other').how).toBe('stand-in')
    expect(cigarWordsOf({ brand: 'Padrón', vitola: 'other' })?.vitola).toBeUndefined()
  })

  it('resolves every vitola the catalog names to a size', async () => {
    // Every vitola word the catalog's own specs and the journal's fixtures
    // write (cigar/**, decor/**, journal/**, scripts/journal-*), as written.
    const written: readonly (readonly [string, CigarVitola, 'named' | 'alike' | 'stand-in'])[] = [
      ['Torpedo', 'torpedo', 'named'], ['torpedo', 'torpedo', 'named'], ['TORPEDO', 'torpedo', 'named'],
      ['Robusto', 'robusto', 'named'], ['robusto', 'robusto', 'named'],
      ['Petit Corona', 'petit-corona', 'named'], ['petit corona', 'petit-corona', 'named'], ['petit-corona', 'petit-corona', 'named'],
      ['Petit-Corona', 'petit-corona', 'named'], ['Petit corona', 'petit-corona', 'named'], ['Petit Corona.', 'petit-corona', 'named'],
      ['churchill', 'churchill', 'named'], ['Churchill', 'churchill', 'named'],
      ['Toro', 'toro', 'named'], ['Corona', 'corona', 'named'], ['lancero', 'lancero', 'named'],
      ['Perfecto', 'perfecto', 'named'], ['Belicoso', 'belicoso', 'named'],
      ['Double Corona', 'churchill', 'alike'], ['Gran Robusto', 'robusto', 'alike'], ['Figurado', 'perfecto', 'alike'],
      ['Short Story', 'robusto', 'stand-in'], ['Hemingway', 'robusto', 'stand-in'],
    ]
    for (const [word, vitola, how] of written) {
      // As the catalog holds it: folded into a record (CT5), and read from there.
      const made = await makeCigarRecord({ brand: 'House', vitola: word })
      expect(made.ok, word).toBe(true)
      if (!made.ok) continue
      for (const said of [word, made.record.vitola]) {
        const form = cigarFormOf(said)
        expect(form.vitola, word).toBe(vitola)
        expect(form.how, word).toBe(how)
        expect(form.size, word).toBe(CIGAR_VITOLA_SIZES[vitola])
        expect(cigarLength(form.vitola), word).toBeGreaterThan(10)
        expect(cigarRadius(form.vitola), word).toBeGreaterThan(0.7)
      }
    }
  })

  it('always answers a form: a cigar with no vitola, or words nobody listed, is the stand-in', () => {
    for (const nothing of [undefined, null, '', '   ', 7, {}, 'Lusitania', 'toString', '葉巻', '???']) {
      const form = cigarFormOf(nothing)
      expect(form.how).toBe('stand-in')
      expect(form.vitola).toBe(CIGAR_DEFAULT_VITOLA)
      expect(form.size).toBe(CIGAR_VITOLA_SIZES[CIGAR_DEFAULT_VITOLA])
    }
    expect(Object.isFrozen(cigarFormOf('robusto'))).toBe(true)
  })

  it('finds a vitola inside more words, and never calls that its measure', () => {
    expect(cigarFormOf('Belicoso Fino')).toMatchObject({ vitola: 'belicoso', how: 'alike' })
    expect(cigarFormOf('Torpedo No. 2')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Box-pressed Toro')).toMatchObject({ vitola: 'toro', how: 'alike' })
    expect(cigarFormOf('Gran Robusto')).toMatchObject({ vitola: 'robusto', how: 'alike' })
    // Another name for a shape, in English or Spanish, with or without its accent.
    for (const word of ['Pyramid', 'Piramide', 'Pirámide']) expect(cigarFormOf(word), word).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Panetela')).toMatchObject({ vitola: 'panatela', how: 'alike' })
    expect(cigarFormOf('Diadema')).toMatchObject({ vitola: 'perfecto', how: 'alike' })
    expect(cigarFormOf('Double Corona')).toMatchObject({ vitola: 'churchill', how: 'alike' })
  })

  it('reads the plural a box is labelled with, as alike and never as its measure', () => {
    const plurals: readonly (readonly [string, CigarVitola])[] = [
      ['Robustos', 'robusto'], ['Churchills', 'churchill'], ['Lanceros', 'lancero'], ['Toros', 'toro'], ['Gordos', 'gordo'],
      ['Coronas', 'corona'], ['Lonsdales', 'lonsdale'], ['Panatelas', 'panatela'], ['Panetelas', 'panatela'],
      ['Petit Coronas', 'petit-corona'], ['Petits Coronas', 'petit-corona'], ['Double Coronas', 'churchill'],
      ['Torpedos', 'torpedo'], ['Belicosos', 'belicoso'], ['Belicosos Finos', 'belicoso'], ['Perfectos', 'perfecto'],
      ['Pyramids', 'torpedo'], ['Piramides', 'torpedo'], ['Pirámides', 'torpedo'], ['Figurados', 'perfecto'], ['Diademas', 'perfecto'],
      ['ROBUSTOS', 'robusto'], ['Robustos Extra', 'robusto'], ['Gran Coronas', 'corona'],
      // The plural as English and French write it.
      ['Torpedoes', 'torpedo'], ['Pyramides', 'torpedo'],
    ]
    for (const [word, vitola] of plurals) {
      expect(cigarFormOf(word), word).toMatchObject({ vitola, how: 'alike' })
      // Only the vitola's own word names it: a plural's measure is not said.
      expect(vitolaOf(word), word).toBeNull()
    }
    // Every vitola the table holds, and every other name for one, in the plural.
    for (const vitola of CIGAR_VITOLAS) expect(cigarFormOf(`${vitola}s`), vitola).toMatchObject({ vitola, how: 'alike' })
    // The plural's `s` or `es` and nothing else: a longer word that merely holds a vitola is not it.
    for (const word of ['Coronation', 'Coronita', 'Torpedito', 'Robustoss', 'Toross', 'Storo', 'Gordon', 'Perfection', 'Lancerotti']) {
      expect(cigarFormOf(word).how, word).toBe('stand-in')
    }
  })

  it('where more than one name is said: a shape word over a size word, then the last said, then the longer of two that end together', () => {
    // 1. A shape word says how the head is finished; a size word only how big.
    expect(cigarFormOf('Churchill Torpedo')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Robusto Torpedo')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Torpedo Robusto')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Lonsdale Figurado')).toMatchObject({ vitola: 'perfecto', how: 'alike' })
    expect(cigarFormOf('Panatela Perfecto')).toMatchObject({ vitola: 'perfecto', how: 'alike' })
    expect(cigarFormOf('Petit Corona Pyramid')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    expect(cigarFormOf('Double Corona Perfecto')).toMatchObject({ vitola: 'perfecto', how: 'alike' })
    expect(cigarFormOf('Belicosos Finos Churchills')).toMatchObject({ vitola: 'belicoso', how: 'alike' })
    // 2. Of two of one kind, the last one said.
    expect(cigarFormOf('Toro Gordo')).toMatchObject({ vitola: 'gordo', how: 'alike' })
    expect(cigarFormOf('Gordo Toro')).toMatchObject({ vitola: 'toro', how: 'alike' })
    expect(cigarFormOf('Robusto Churchill')).toMatchObject({ vitola: 'churchill', how: 'alike' })
    expect(cigarFormOf('Churchill Robusto')).toMatchObject({ vitola: 'robusto', how: 'alike' })
    expect(cigarFormOf('Torpedo Belicoso')).toMatchObject({ vitola: 'belicoso', how: 'alike' })
    expect(cigarFormOf('Belicoso Torpedo')).toMatchObject({ vitola: 'torpedo', how: 'alike' })
    // 3. Of two that end together, the longer: `petit corona` before `corona`,
    //    `double corona` before either.
    expect(cigarFormOf('Petit Corona Especial')).toMatchObject({ vitola: 'petit-corona', how: 'alike' })
    expect(cigarFormOf('Double Corona Reserva')).toMatchObject({ vitola: 'churchill', how: 'alike' })
    expect(cigarFormOf('Corona Petit Corona')).toMatchObject({ vitola: 'petit-corona', how: 'alike' })

    // And nothing is left to the order of a table: every two names, said in
    // either order, read by the rule alone.
    const names: readonly (readonly [string, CigarVitola])[] = [
      ...CIGAR_VITOLAS.map(vitola => [vitola.replace('-', ' '), vitola] as const),
      ['panetela', 'panatela'], ['pyramid', 'torpedo'], ['piramide', 'torpedo'], ['pirámide', 'torpedo'],
      ['figurado', 'perfecto'], ['diadema', 'perfecto'], ['double corona', 'churchill'],
    ]
    const shaped = (vitola: CigarVitola): boolean => CIGAR_VITOLA_SIZES[vitola].taper > 0
    let pairs = 0
    for (const [first, firstVitola] of names) {
      for (const [last, lastVitola] of names) {
        if (first === last) continue
        const expected = shaped(firstVitola) !== shaped(lastVitola) ? (shaped(firstVitola) ? firstVitola : lastVitola) : lastVitola
        for (const said of [`${first} ${last}`, `${first}s ${last}s`, `Gran ${first}, ${last} (caja)`]) {
          expect(cigarFormOf(said), said).toMatchObject({ vitola: expected, how: 'alike' })
          pairs++
        }
      }
    }
    expect(pairs).toBe(19 * 18 * 3)
  })
})

// ── the pointed head ──────────────────────────────────────────────────

describe('the one pointed-head rule', () => {
  it('says which vitolas come to a point', () => {
    expect(CIGAR_VITOLAS.filter(vitola => isPointed(vitola))).toEqual(['belicoso', 'torpedo', 'perfecto'])
    for (const vitola of CIGAR_VITOLAS) expect(isPointed(vitola), vitola).toBe(CIGAR_VITOLA_SIZES[vitola].taper > 0)
  })

  it('answers the same for what someone wrote: every word the flat page\'s pattern knew, alone, in the plural, or beside a size word', () => {
    // journal/flat/flat-journal-page.ts `POINTED`, the rule this replaces.
    const knew = ['torpedo', 'belicoso', 'pyramid', 'piramide', 'figurado', 'perfecto', 'diadema']
    for (const word of knew) {
      expect(isPointed(word), word).toBe(true)
      expect(isPointed(word.toUpperCase()), word).toBe(true)
      expect(isPointed(`${word} extra`), word).toBe(true)
      expect(isPointed(`${word}s`), word).toBe(true)
    }
    // A size word beside a shape word hides nothing, in either order.
    for (const word of [
      'Churchill Torpedo', 'Robusto Torpedo', 'Torpedo Robusto', 'Lonsdale Figurado', 'Panatela Perfecto', 'Petit Corona Pyramid',
      'Double Corona Perfecto', 'Torpedos', 'Belicosos Finos', 'Piramides', 'Pirámides', 'Perfectos', 'Figurados',
    ]) {
      expect(isPointed(word), word).toBe(true)
      expect(cigarFormOf(word).how, word).toBe('alike')
    }
    for (const word of ['robusto', 'Toro', 'Churchill', 'Petit Corona', 'Double Corona', 'Robustos', 'Churchills', 'Petit Coronas', 'other', 'Hemingway', '', undefined]) {
      expect(isPointed(word), String(word)).toBe(false)
    }
  })

  it('loses nothing the flat page\'s pattern answered, but a longer word that merely holds a shape word, dropped on purpose', () => {
    // The retired rule itself, kept here only to be measured against: a
    // pattern found anywhere in the vitola's letters.
    const retired = /torpedo|belicoso|pyramid|piramide|figurado|perfecto|diadema/
    const knew = ['torpedo', 'belicoso', 'pyramid', 'piramide', 'figurado', 'perfecto', 'diadema']
    const sizes = [...CIGAR_VITOLAS.filter(vitola => CIGAR_VITOLA_SIZES[vitola].taper === 0).map(vitola => vitola.replace('-', ' ')), 'double corona', 'panetela']
    expect(sizes.length).toBe(11)
    let tried = 0
    for (const shape of knew) {
      const said = [shape, `${shape}s`, `${shape}es`, `gran ${shape}`, `${shape} no. 2`, `${shape}s finos`, `${shape}-extra`, `(${shape})`]
      for (const size of sizes) {
        said.push(`${size} ${shape}`, `${shape} ${size}`, `${size}s ${shape}s`, `${shape}s ${size}s`, `${size} ${shape} reserva`, `${size}, ${shape}`, `${shape}/${size}`)
      }
      for (const words of said) {
        for (const written of [words, words.toUpperCase(), foldValue(words)]) {
          // Whatever the old rule called pointed, as the page was handed it (folded, lowercase), still is.
          expect(retired.test(foldValue(written)), written).toBe(true)
          expect(isPointed(written), written).toBe(true)
          tried++
        }
      }
    }
    expect(tried).toBe(7 * (8 + 11 * 7) * 3)
    // Every size word alone or in the plural was straight to the old rule and is straight to this one.
    for (const size of sizes) {
      for (const written of [size, `${size}s`, `gran ${size}`, `${size} extra`]) {
        expect(retired.test(written), written).toBe(false)
        expect(isPointed(written), written).toBe(false)
      }
    }
    // Gained: the accent the old pattern could not read.
    expect(retired.test(foldValue('Pirámides'))).toBe(false)
    expect(isPointed('Pirámides')).toBe(true)
    // DROPPED ON PURPOSE, and the only loss: a shape word run into a longer
    // word that is not its plural. The old pattern called these pointed
    // because it looked for letters; this rule reads words, so `Coronation`
    // is not a corona and `Perfection` not a perfecto. They are the stand-in.
    for (const word of ['Supertorpedo', 'Torpedoboat', 'Minibelicoso', 'Perfectomundo', 'Figuradores', 'Diademado', 'Pyramidal']) {
      expect(retired.test(foldValue(word)), word).toBe(true)
      expect(isPointed(word), word).toBe(false)
      expect(cigarFormOf(word).how, word).toBe('stand-in')
    }
  })

  it('a pointed head is a cone that eases into the roll, at one angle whatever its length', () => {
    expect(pointedHead(0)).toBe(CIGAR_TIP)
    expect(pointedHead(1)).toBe(1)
    expect(pointedHead(-1)).toBe(CIGAR_TIP)
    expect(pointedHead(2)).toBe(1)
    expect(pointedHead(0.25)).toBeLessThan(0.5)
    expect(pointedEase(2.3)).toBeCloseTo(1.6, 12)
    expect(pointedEase(1.8)).toBeLessThan(pointedEase(2.3))
    expect(pointedEase(0.2)).toBe(1.15)
    expect(pointedEase(9)).toBe(1.6)
  })
})

// ── the outline ───────────────────────────────────────────────────────

describe('the one outline', () => {
  it('draws one size for one vitola, in the round and flat: its length and its ring gauge exactly', () => {
    const at = { x0: 196, yc: 100, perInch: 52 }
    for (const vitola of CIGAR_VITOLAS) {
      const { inches, ring } = CIGAR_VITOLA_SIZES[vitola]
      // In the round, as the cigar on the desk and the cigars in the humidor are turned.
      const turnedCm = cigarOutline(vitola)
      expect(turnedCm[0], vitola).toEqual({ x: 0, r: 0 })
      expect(turnedCm.at(-1)!.x, vitola).toBeCloseTo(inches * CM_PER_INCH, 9)
      expect(turnedCm.at(-1)!.r, vitola).toBe(0)
      // Widest at its gauge and never wider. A belly's widest ring lies a hair
      // beside its very middle, so that one is read to a hundredth of a millimetre.
      const widest = Math.max(...turnedCm.map(one => one.r))
      expect(widest, vitola).toBeCloseTo((ring / 64) * CM_PER_INCH / 2, CIGAR_VITOLA_SIZES[vitola].belly ? 3 : 12)
      expect(widest, vitola).toBeLessThanOrEqual(cigarRadius(vitola))
      // Flat, as the chart in the humidor's lid draws it: the same two numbers.
      const points = pointsOf(cigarPath(vitola, at, { rings: 32 }))
      const xs = points.map(point => point.x), ys = points.map(point => point.y)
      expect(Math.min(...xs), vitola).toBeCloseTo(at.x0, 3)
      expect(Math.max(...xs) - Math.min(...xs), vitola).toBeCloseTo(inches * at.perInch, 3)
      expect(Math.max(...ys) - Math.min(...ys), vitola).toBeCloseTo((ring / 64) * at.perInch, 2)
      expect((Math.max(...ys) + Math.min(...ys)) / 2, vitola).toBeCloseTo(at.yc, 2)
    }
  })

  it('is one outline however it is sampled: every ring lies on it, in any unit, from either end', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const length = cigarLength(vitola)
      const rings = cigarOutline(vitola, { rings: 40 })
      // Along the axis, never back.
      for (let i = 1; i < rings.length; i++) expect(rings[i]!.x, vitola).toBeGreaterThanOrEqual(rings[i - 1]!.x)
      // Every ring but the flat closing of the foot is the outline itself.
      for (const ring of rings.slice(0, -1)) expect(ring.r, vitola).toBeCloseTo(cigarRadiusAt(vitola, ring.x), 12)
      // Inches are centimetres scaled, nothing else.
      const inches = cigarOutline(vitola, { rings: 40, perInch: 1 })
      expect(inches.length).toBe(rings.length)
      inches.forEach((ring, i) => {
        expect(ring.x * CM_PER_INCH, vitola).toBeCloseTo(rings[i]!.x, 9)
        expect(ring.r * CM_PER_INCH, vitola).toBeCloseTo(rings[i]!.r, 9)
      })
      // Foot first is the same rings read from the other end.
      const footFirst = cigarOutline(vitola, { rings: 40, footFirst: true })
      expect(footFirst.length).toBe(rings.length)
      footFirst.forEach((ring, i) => {
        const twin = rings[rings.length - 1 - i]!
        expect(ring.x, vitola).toBeCloseTo(length - twin.x, 9)
        expect(ring.r, vitola).toBe(twin.r)
      })
      expect(footFirst[0], vitola).toEqual({ x: 0, r: 0 })
      // A coarser turning is the same shape with fewer rings.
      const coarse = cigarOutline(vitola, { steps: 4, rings: 1 })
      expect(coarse.length).toBeLessThan(rings.length)
      for (const ring of coarse.slice(0, -1)) expect(ring.r, vitola).toBeCloseTo(cigarRadiusAt(vitola, ring.x), 12)
      // Nothing outside its length.
      expect(cigarRadiusAt(vitola, -0.01)).toBe(0)
      expect(cigarRadiusAt(vitola, length + 0.01)).toBe(0)
      expect(cigarRadiusAt(vitola, Number.NaN)).toBe(0)
    }
  })

  it('a round cap is a quarter of an ellipse, a little flatter than a ball, and the roll runs straight from it', () => {
    for (const vitola of CIGAR_VITOLAS.filter(name => !isPointed(name))) {
      const R = cigarRadius(vitola)
      const cap = cigarHeadLength(vitola)
      expect(cap, vitola).toBeCloseTo(R * 0.92, 12)
      expect(cigarRadiusAt(vitola, cap / 2), vitola).toBeCloseTo(R * Math.sqrt(0.75), 9)
      expect(cigarRadiusAt(vitola, cap), vitola).toBeCloseTo(R, 12)
      expect(cigarRadiusAt(vitola, cigarLength(vitola) / 2), vitola).toBe(R)
      // Its foot is cut straight across at the roll's own width.
      expect(cigarRadiusAt(vitola, cigarLength(vitola)), vitola).toBe(R)
      // Straight sides need no ring between cap and foot.
      const rings = cigarOutline(vitola)
      expect(rings.filter(ring => ring.x > cap + 1e-9).length, vitola).toBe(2)
    }
  })

  it('a pointed head comes to a point: a cone from a small round tip, never a bullet nose', () => {
    // The look rule of the cigar on the desk (decor/artifacts/cigar/cigar.spec.ts), held for the one outline.
    for (const vitola of CIGAR_VITOLAS.filter(name => isPointed(name))) {
      const R = cigarRadius(vitola)
      const head = cigarHeadLength(vitola)
      const taper = CIGAR_VITOLA_SIZES[vitola].taper
      const tip = head - taper
      const rings = cigarOutline(vitola, { rings: 90 })
      const at = (x: number): number => between(rings, x)
      // Closed at the very end, and only a little round there.
      expect(rings[0]!.r, vitola).toBe(0)
      expect(tip, vitola).toBeGreaterThan(0)
      expect(tip, vitola).toBeLessThanOrEqual(CIGAR_TIP * R + 1e-12)
      expect(at(tip), vitola).toBeLessThanOrEqual(CIGAR_TIP * R * 1.25)
      // A quarter of the way along its taper it is still under half the roll.
      expect(at(tip + taper * 0.25), vitola).toBeLessThan(0.5 * R)
      expect(at(tip + taper * 0.5), vitola).toBeLessThan(0.75 * R)
      // It leaves its tip at a point's angle however short its taper: three
      // millimetres in, a belicoso is as narrow as a torpedo, not a dome.
      expect(at(tip + 0.3), vitola).toBeLessThan(0.32 * R)
      // And it meets the roll at the taper's end, with no step.
      expect(at(head), vitola).toBeCloseTo(cigarRadiusAt(vitola, head + 1e-9), 6)
      expect(cigarRadiusAt(vitola, tip - 1e-9), vitola).toBeCloseTo(cigarRadiusAt(vitola, tip + 1e-9), 6)
    }
  })

  it('a perfecto is widest in its middle, at its ring gauge, and its foot is closed narrow', () => {
    const R = cigarRadius('perfecto')
    const length = cigarLength('perfecto')
    expect(cigarRadiusAt('perfecto', length / 2)).toBeCloseTo(R, 3)
    expect(cigarRadiusAt('perfecto', length * 0.3)).toBeLessThan(R)
    expect(cigarRadiusAt('perfecto', length * 0.3)).toBeGreaterThan(R * 0.9)
    // The foot: narrow at its very end, level where it meets the roll.
    const foot = cigarRadiusAt('perfecto', length)
    expect(foot).toBeLessThan(R * 0.45)
    expect(foot).toBeGreaterThan(R * 0.3)
    const rings = cigarOutline('perfecto')
    const footRings = rings.filter(ring => ring.x > length - 2.2 + 1e-9 && ring.r > 0)
    expect(footRings.length).toBeGreaterThan(6)
    for (let i = 1; i < footRings.length; i++) expect(footRings[i]!.r).toBeLessThan(footRings[i - 1]!.r)
    // Nothing straight-sided narrows anywhere along its roll.
    for (const vitola of CIGAR_VITOLAS.filter(name => name !== 'perfecto')) {
      const from = cigarHeadLength(vitola)
      for (const ring of cigarOutline(vitola, { rings: 12 }).filter(one => one.x >= from && one.r > 0)) {
        expect(ring.r, vitola).toBe(cigarRadius(vitola))
      }
    }
  })

  it('a lit cigar is the same outline cut at its burn line, left open there', () => {
    for (const vitola of CIGAR_VITOLAS) {
      const burn = cigarLength(vitola) * 0.78
      const whole = cigarOutline(vitola, { rings: 90 })
      const lit = cigarOutline(vitola, { rings: 90, until: burn })
      expect(lit.at(-1)!.x, vitola).toBeCloseTo(burn, 12)
      expect(lit.at(-1)!.r, vitola).toBeCloseTo(cigarRadiusAt(vitola, burn), 12)
      expect(lit.at(-1)!.r, vitola).toBeGreaterThan(cigarRadius(vitola) * 0.9)
      // The head is ring for ring the whole cigar's.
      const head = cigarHeadLength(vitola)
      const headRings = (rings: readonly CigarRing[]): CigarRing[] => rings.filter(ring => ring.x <= head + 1e-12)
      expect(headRings(lit), vitola).toEqual(headRings(whole))
      // As many rings along the roll as were asked for, so a wound leaf's lap has its steps.
      expect(lit.length - headRings(lit).length, vitola).toBeGreaterThanOrEqual(88)
      for (const ring of lit) expect(ring.r, vitola).toBeCloseTo(cigarRadiusAt(vitola, ring.x), 12)
    }
    // What burns first is a perfecto's narrow foot: lit, none of it is left.
    const perfecto = cigarOutline('perfecto', { until: cigarLength('perfecto') * 0.78 })
    expect(perfecto.at(-1)!.r).toBeGreaterThan(cigarRadius('perfecto') * 0.9)
    // In the caller's units, and never past the foot or before the head.
    expect(cigarOutline('robusto', { perInch: 1, until: 3 }).at(-1)!.x).toBeCloseTo(3, 12)
    expect(cigarOutline('robusto', { perInch: 1, until: 99 }).at(-1)).toEqual({ x: 5, r: 50 / 64 / 2 })
    expect(cigarOutline('robusto', { until: 0 }).length).toBeGreaterThanOrEqual(2)
    expect(cigarOutline('torpedo', { until: 1 }).at(-1)!.x).toBeCloseTo(1, 12)
  })

  it('writes the flat outline as a closed path a canvas and an SVG both draw', () => {
    const at = { x0: 10, yc: 20, perInch: 10 }
    const path = cigarPath('robusto', at)
    expect(path).toMatch(/^M-?[\d.]+,-?[\d.]+( L-?[\d.]+,-?[\d.]+)+ Z$/)
    const points = pointsOf(path)
    // The foot at x0, cut straight: it starts on the axis and goes up its width.
    expect(points[0]).toEqual({ x: 10, y: 20 })
    expect(points[1]!.x).toBe(10)
    expect(points[1]!.y).toBeCloseTo(20 - (50 / 64) * 10 / 2, 3)
    // The head to the right, closed on the axis.
    const far = points.reduce((a, b) => (b.x > a.x ? b : a))
    expect(far).toEqual({ x: 60, y: 20 })
    // Above and below the axis are the same outline.
    const above = points.filter(point => point.y < 20), below = points.filter(point => point.y > 20)
    expect(below.length).toBe(above.length)
    for (const point of above) expect(below.some(twin => twin.x === point.x && Math.abs(twin.y + point.y - 40) < 2e-3)).toBe(true)
    // A torpedo's path is pointed where a robusto's is round: narrower a tenth of an inch from its end.
    const half = (vitola: CigarVitola, back: number): number => cigarRadiusAt(vitola, back, 10) / cigarRadius(vitola, 10)
    expect(half('torpedo', 1)).toBeLessThan(half('robusto', 1))
    expect(cigarPath('torpedo', at)).not.toBe(cigarPath('belicoso', at))
  })
})

// ── the leaf ──────────────────────────────────────────────────────────

describe('the one wrapper-to-leaf reader', () => {
  it('has exactly the look\'s nine shades, which are the wrapper seal\'s nine answers', () => {
    expect(CIGAR_SHADES).toEqual(Object.keys(MATERIAL_TINT.leaf))
    expect(Object.isFrozen(CIGAR_SHADES)).toBe(true)
    expect([...CIGAR_SHADES].sort()).toEqual(WRAPPER_STARTER.values.map(value => value.id).sort())
    for (const shade of CIGAR_SHADES) {
      expect(isCigarShade(shade), shade).toBe(true)
      expect(foldValue(shade), shade).toBe(shade)
      expect(shadeOf(shade), shade).toBe(shade)
    }
    expect(isCigarShade('corojo')).toBe(false)
    expect(isCigarShade('toString')).toBe(false)
    expect(isCigarShade(CIGAR_DEFAULT_SHADE)).toBe(true)
    expect(CIGAR_DEFAULT_SHADE).toBe('habano')
  })

  it('reads a shade however it was spelled, and every wrapper the old form offered', () => {
    expect(shadeOf('Maduro')).toBe('maduro')
    expect(shadeOf('COLORADO  MADURO')).toBe('colorado-maduro')
    // journal/journal-entry.ts `WrapperType`.
    for (const word of ['natural', 'maduro', 'oscuro', 'claro', 'colorado', 'colorado maduro', 'connecticut', 'habano', 'sumatra']) {
      expect(shadeOf(word), word).toBe(foldValue(word))
    }
    expect(shadeOf('other')).toBeNull()
  })

  it('reads a shade with more said around it', () => {
    // What the humidor's reader understood (humidor.spec.ts), kept.
    expect(shadeOf('Connecticut shade')).toBe('connecticut')
    expect(shadeOf('Maduro San Andrés')).toBe('maduro')
    expect(shadeOf('Colorado Maduro San Andrés')).toBe('colorado-maduro')
    expect(shadeOf('Corojo')).toBeNull()
    // And what it did not: the shade said after the seed or the country.
    expect(shadeOf('Ecuador Habano')).toBe('habano')
    expect(shadeOf('San Andrés Maduro')).toBe('maduro')
    expect(shadeOf('Ecuadorian Sumatra, aged')).toBe('sumatra')
  })

  it('where two shades are said, the last wins, and the longer of two that end together', () => {
    // Named by its seed, graded by its colour: the colour is what is drawn.
    expect(shadeOf('Connecticut Broadleaf Maduro')).toBe('maduro')
    expect(shadeOf('Habano Oscuro')).toBe('oscuro')
    expect(shadeOf('Habano Colorado Maduro')).toBe('colorado-maduro')
    expect(shadeOf('Colorado, Maduro')).toBe('colorado-maduro')
    expect(shadeOf('Maduro Colorado')).toBe('colorado')
  })

  it('answers nothing for nothing, and whole words only', () => {
    for (const nothing of [undefined, null, '', '  ', 3, {}, 'Cameroon', 'Maduros', 'Habanos Reserva', '???']) expect(shadeOf(nothing)).toBeNull()
  })
})
