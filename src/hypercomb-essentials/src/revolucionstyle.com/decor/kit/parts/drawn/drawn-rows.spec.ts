// revolucionstyle.com/decor/kit/parts/drawn/drawn-rows.spec.ts
//
// THE ROWS AGAINST THE LISTS THE APP KEEPS. Every answer the journal offers
// (every `choice-list` file, every stop of choice-tuning.json, every flavour
// of the wheel) has a row, every row belongs to an answer, and no row names
// a colour the look owns. An answer nobody described has no picture.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { EVENING_LOOK, LOOK, lookWith } from '../../../look/journal-look.js'
import { FLAVOR_CATEGORIES } from '../../../../wheel/flavor-data.js'
import { COMPOSERS } from './compose.js'
import { PICTURE_FILES, drawnPictures, drawnWords, stillName } from './drawn-pictures.js'
import { PictureRows, READERS, type PictureRow, type RowValue } from './rows.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const DOMAIN = resolve(HERE, '..', '..', '..', '..')

/** Every `choice-list` file under the domain: word -> ids. */
function lists(): Map<string, string[]> {
  const found = new Map<string, string[]>()
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const at = join(dir, name)
      if (statSync(at).isDirectory()) {
        if (name !== 'node_modules' && name !== 'stills' && name !== 'sets') walk(at)
        continue
      }
      if (!name.endsWith('-starter.json')) continue
      const file = JSON.parse(readFileSync(at, 'utf8')) as { kind?: string; word?: string; values?: { id: string }[] }
      if (file.kind === 'choice-list' && file.word && file.values) found.set(file.word, file.values.map(value => value.id))
    }
  }
  walk(DOMAIN)
  return found
}

/** Every stop of every answer that has stops: word -> answer -> stops. */
const stops = (): Record<string, Record<string, string[]>> =>
  JSON.parse(readFileSync(join(DOMAIN, 'journal', 'choices', 'choice-tuning.json'), 'utf8')) as Record<string, Record<string, string[]>>

const rowsOf = (): PictureRows[] => PICTURE_FILES.map(file => new PictureRows(file))

const everyValue = (value: RowValue | undefined, seen: (key: string, value: RowValue) => void, key = ''): void => {
  if (value === undefined) return
  seen(key, value)
  if (Array.isArray(value)) value.forEach(one => everyValue(one as RowValue, seen, key))
  else if (typeof value === 'object' && value !== null) for (const [name, one] of Object.entries(value as PictureRow)) everyValue(one, seen, name)
}

describe('the rows of every list', () => {
  const offered = lists()
  const tuned = stops()

  it('finds the lists where the app keeps them', () => {
    expect([...offered.keys()].sort()).toEqual(['burn', 'cut', 'draw', 'flavour', 'light', 'moment', 'pairing', 'strength', 'timepiece', 'vitola', 'wrapper'])
    expect(Object.keys(tuned).sort()).toEqual(['burn', 'wrapper'])
  })

  it('has pictures for every list, and for nothing else', () => {
    expect([...drawnWords()].sort()).toEqual([...offered.keys()].sort())
  })

  it('has a row for every answer of every list', () => {
    const missing: string[] = []
    for (const [word, ids] of offered) for (const id of ids) if (!drawnPictures(word)?.has(id)) missing.push(`${word}/${id}`)
    expect(missing).toEqual([])
  })

  it('has a row for every stop of every answer that has stops', () => {
    const missing: string[] = []
    for (const [word, answers] of Object.entries(tuned))
      for (const [answer, its] of Object.entries(answers)) {
        expect(offered.get(word)).toContain(answer)
        for (const stop of its) if (!drawnPictures(word)?.has(stop)) missing.push(`${word}/${stop}`)
      }
    expect(missing).toEqual([])
  })

  it('has a row for every flavour of the wheel', () => {
    const wheel = FLAVOR_CATEGORIES.flatMap(family => family.flavors.map(flavour => flavour.id))
    expect(wheel.length).toBe(63)
    expect(wheel.filter(id => !drawnPictures('flavour')?.has(id))).toEqual([])
  })

  it('has no row that is nobody\'s answer', () => {
    const strays: string[] = []
    for (const rows of rowsOf()) {
      const known = new Set([...(offered.get(rows.word) ?? []), ...Object.values(tuned[rows.word] ?? {}).flat()])
      for (const id of rows.ids()) if (!known.has(id)) strays.push(`${rows.word}/${id}`)
    }
    expect(strays).toEqual([])
  })

  it('lets a stop inherit its answer\'s row and change only what it lists', () => {
    let inherits = 0
    for (const rows of rowsOf())
      for (const id of rows.ids()) {
        const own = rows.written(id) as PictureRow
        const whole = rows.row(id)
        expect(whole, `${rows.word}/${id}`).not.toBeNull()
        const parent = rows.of(id)
        if (!parent) {
          expect(whole).toEqual(own)
          continue
        }
        inherits++
        // the answer it is a stop of is a row of the same file
        expect(rows.ids(), `${rows.word}/${id} of ${parent}`).toContain(parent)
        const from = rows.row(parent) as PictureRow
        // everything of its answer's row, and over it only what the stop lists
        const { of: _of, ...lists } = own
        expect(whole, `${rows.word}/${id}`).toEqual({ ...from, ...lists })
        // a stop of a tuned answer differs from it; a moment may be shown as another is
        if (tuned[rows.word]) expect(Object.keys(lists).length, `${rows.word}/${id} lists something`).toBeGreaterThan(0)
      }
    // the stops of a burn and of a wrapper are written this way
    expect(inherits).toBeGreaterThan(20)
  })

  it('names a composer that is there, and a reader that is there', () => {
    for (const rows of rowsOf()) {
      expect(COMPOSERS[rows.draws], rows.word).toBeDefined()
      if (rows.reads) expect(READERS[rows.reads], rows.word).toBeDefined()
      expect(rows.room[0]).toBeGreaterThan(0)
      expect(rows.room[1]).toBeGreaterThan(0)
    }
  })

  it('names no colour the look owns, and no token of the look', () => {
    const owned = new Set([...Object.values(LOOK), ...Object.values(EVENING_LOOK)].map(colour => String(colour).toLowerCase()))
    const tokens = new Set([...Object.keys(LOOK), ...Object.keys(EVENING_LOOK)])
    const named: string[] = []
    for (const rows of rowsOf())
      for (const id of rows.ids())
        everyValue(rows.written(id) as PictureRow, (key, value) => {
          if (typeof value === 'string' && owned.has(value.toLowerCase())) named.push(`${rows.word}/${id}: ${value}`)
          if (tokens.has(key)) named.push(`${rows.word}/${id}: ${key}`)
        })
    expect(named).toEqual([])
  })

  it('writes no sentence: a row is numbers, names of things and colours of things', () => {
    const said: string[] = []
    for (const rows of rowsOf())
      for (const id of rows.ids())
        everyValue(rows.written(id) as PictureRow, (key, value) => {
          if (typeof value === 'string' && /\s/.test(value)) said.push(`${rows.word}/${id}.${key}: ${value}`)
        })
    expect(said).toEqual([])
  })

  it('names every still as the delivery can carry it', () => {
    for (const rows of rowsOf())
      for (const id of rows.ids()) expect(stillName(rows.word, id)).toMatch(/^[a-z0-9@][a-z0-9._@/-]*\.webp$/)
  })

  it('has a still on disk for every row, and no still without a row', () => {
    const stills = join(HERE, 'stills')
    if (!existsSync(stills)) return
    const lacking: string[] = []
    for (const rows of rowsOf()) {
      for (const id of rows.ids()) if (!existsSync(join(stills, rows.word, `${id}.webp`))) lacking.push(`${rows.word}/${id}`)
      const there = existsSync(join(stills, rows.word)) ? readdirSync(join(stills, rows.word)) : []
      for (const file of there) expect(rows.ids(), `${rows.word}/${file}`).toContain(file.replace(/\.webp$/, ''))
    }
    expect(lacking).toEqual([])
  })

  it('ships no still heavier than its cap: 6 KB a row, 20 KB a moment, under 1 MB together', () => {
    const stills = join(HERE, 'stills')
    if (!existsSync(stills)) return
    const heavy: string[] = []
    let all = 0
    for (const rows of rowsOf()) {
      // a moment is a whole lit sheet: its cap is its own
      const most = (rows.draws === 'moment' ? 20 : 6) * 1024
      for (const id of rows.ids()) {
        const file = join(stills, rows.word, `${id}.webp`)
        if (!existsSync(file)) continue
        const bytes = statSync(file).size
        all += bytes
        if (bytes > most) heavy.push(`${rows.word}/${id}: ${bytes}`)
      }
    }
    expect(heavy).toEqual([])
    expect(all).toBeLessThan(1024 * 1024)
  })
})

describe('an answer nobody described', () => {
  it('has no picture', () => {
    for (const word of drawnWords()) {
      const pictures = drawnPictures(word)!
      expect(pictures.has('something nobody wrote down'), word).toBe(false)
      expect(pictures.still('something nobody wrote down'), word).toBeNull()
    }
  })

  it('has the picture of the answer it is like', () => {
    const flavour = drawnPictures('flavour')!
    expect(flavour.has('my grandfather\'s shed', 'cedar')).toBe(true)
    expect(flavour.has('my grandfather\'s shed', 'nothing we know')).toBe(false)
  })

  it('has a picture where its own words say the thing: a size, a time', () => {
    const vitola = drawnPictures('vitola')!
    expect(vitola.has('5 x 50')).toBe(true)
    expect(vitola.has('6 1/8 × 52')).toBe(true)
    expect(vitola.has('a fat one')).toBe(false)
    const time = drawnPictures('timepiece')!
    expect(time.has('70 min')).toBe(true)
    expect(time.has('a long while')).toBe(false)
  })

  it('says what a picture is of, the same for the same ask and other for another seed', () => {
    const flavour = drawnPictures('flavour')!
    const ask = { id: 'cedar', seed: 7, width: 396, height: 154, look: LOOK }
    expect(flavour.source(ask)).toEqual(flavour.source({ ...ask }))
    expect(flavour.source(ask)).not.toEqual(flavour.source({ ...ask, seed: 8 }))
    expect(flavour.source(ask)).not.toEqual(flavour.source({ ...ask, look: lookWith(EVENING_LOOK) }))
  })
})

describe('the drawing room keeps its chance in one place', () => {
  it('reads no clock and rolls no dice of its own', () => {
    const found: string[] = []
    for (const name of readdirSync(HERE)) {
      if (!name.endsWith('.ts') || name.endsWith('.spec.ts')) continue
      const code = readFileSync(join(HERE, name), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
      if (/Math\s*\.\s*random|\bDate\b|performance\s*\.\s*now|crypto\s*\.\s*getRandomValues/.test(code)) found.push(name)
    }
    expect(found).toEqual([])
  })
})
