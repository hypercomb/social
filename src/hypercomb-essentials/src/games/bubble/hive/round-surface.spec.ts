import { Blob as NodeBlob } from 'node:buffer'
import { createHash } from 'node:crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { isMetaEnvelope, metaPayloadOf, mintMetaEnvelope } from '@hypercomb/core'
import type { RoundDefinition } from '../rounds/round-format.js'
import { ROUND_BRANCH, encodeRoundText, roundTileName } from './round-tiles.js'
import { readAuthoredRounds, writeRoundTiles } from './round-surface.js'

// jsdom's Blob has no text(); a browser's does, and the surface reads note bytes with it.
;(globalThis as unknown as { Blob: unknown }).Blob = NodeBlob

type Layer = { name?: string; [slot: string]: unknown }
type Update = { segments: readonly string[]; layer: Layer }

const COLUMNS = 32
const ROWS = 26
const OLD_BRANCH = 'bubble-bobble-dos-v1'

function mapOf(paint: (cells: string[][]) => void): string[] {
  const cells: string[][] = Array.from({ length: ROWS }, (_, row) =>
    Array.from({ length: COLUMNS }, (_, col) => (col === 0 || col === COLUMNS - 1 || row === ROWS - 1 ? '#' : '.')))
  for (const row of [21, 17, 13, 9]) for (let col = 4; col <= 27; col++) cells[row][col] = '='
  cells[24][2] = '1'
  paint(cells)
  return cells.map(row => row.join(''))
}

const round = (number: number, name: string): RoundDefinition => ({
  id: `test-${number}`,
  name,
  world: 'meadow',
  kind: 'normal',
  map: mapOf(cells => { cells[24][10 + number] = 'a' }),
  gather: { col: 15, row: 5 },
})
const ROUNDS = [round(1, 'First Light'), round(2, 'Second Wind'), round(3, 'Third Time')]
const NAMES = ROUNDS.map((each, position) => roundTileName(position, each))

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

/**
 * A hive shaped like the real one where the surface touches it: bytes kept by
 * signature, one head per location (history is kept per page, so the copy a
 * parent holds of a child goes stale when the child changes), children and
 * notes filed in incidences the way a commit heals them, and an import that
 * combines into each head and links what it committed by signature, then by
 * name, then at the end.
 */
function fakeHive() {
  const bytes = new Map<string, string>()
  const heads = new Map<string, string>()
  const cold = new Set<string>()
  const broken = new Set<string>()
  const imports: Update[][] = []
  const flags = { previewActive: false, rewound: false }

  const put = (text: string): string => { const sig = sha(text); bytes.set(sig, text); return sig }
  const parse = (sig: string): unknown => { const text = bytes.get(sig); return text === undefined ? null : JSON.parse(text) }
  const location = (segments: readonly string[]): string => sha(`location:${segments.join('/')}`)
  const envelope = (fields: Parameters<typeof mintMetaEnvelope>[0]): string => put(JSON.stringify(mintMetaEnvelope(fields)))
  const note = (text: string): string => put(JSON.stringify({ children: [], mark: null, note: text, shape: null }))

  const layerOf = (sig: string): Layer | null => {
    const value = parse(sig)
    if (isMetaEnvelope(value)) {
      const payload = metaPayloadOf(value)
      return payload?.kind === 'layer' ? layerOf(payload.sig) : null
    }
    return value && typeof value === 'object' ? value as Layer : null
  }
  const headOf = (segments: readonly string[]): Layer | null => {
    const sig = heads.get(location(segments))
    return sig ? layerOf(sig) : null
  }
  const listOf = (layer: Layer | null, slot: string): string[] =>
    Array.isArray(layer?.[slot]) ? [...layer[slot] as string[]] : []
  const filed = (sig: string, fields: Parameters<typeof mintMetaEnvelope>[0]): string =>
    isMetaEnvelope(parse(sig)) ? sig : envelope(fields)

  /** A layer's bytes, its raw sigs filed in incidences as commitLayer heals them. */
  const layerBytes = (layer: Layer): string => {
    const healed: Layer = { ...layer }
    if (Array.isArray(layer.children)) healed.children = listOf(layer, 'children').map(sig => filed(sig, { layer: sig, relation: 'children' }))
    if (Array.isArray(layer.notes)) healed.notes = listOf(layer, 'notes').map(sig => filed(sig, { resource: sig, relation: 'notes' }))
    return put(JSON.stringify(healed))
  }
  /** A new head for one location only, as an edit on that page makes. */
  const commit = (segments: readonly string[], layer: Layer): string => {
    const sig = layerBytes(layer)
    heads.set(location(segments), sig)
    return sig
  }
  /** Set a tile up as a hive that made it would have it: its own head, listed by every parent up to the root. */
  const seed = (segments: readonly string[], layer: Layer = {}): string => {
    const name = segments.at(-1) ?? 'root'
    const sig = commit(segments, { ...headOf(segments), ...layer, name })
    if (segments.length > 0) {
      const above = segments.slice(0, -1)
      const parent = headOf(above)
      const children = listOf(parent, 'children').filter(child => layerOf(child)?.name !== name)
      seed(above, { ...parent, children: [...children, sig] })
    }
    return sig
  }
  /** Take a child off its parent's list, the way removing a tile does: its own bag keeps its head. */
  const unlink = (segments: readonly string[]): void => {
    const above = segments.slice(0, -1)
    const parent = headOf(above)!
    commit(above, { ...parent, children: listOf(parent, 'children').filter(child => layerOf(child)?.name !== segments.at(-1)) })
  }
  const childNames = (segments: readonly string[]): string[] =>
    listOf(headOf(segments), 'children').map(sig => layerOf(sig)?.name ?? '?')
  const noteTexts = (layer: Layer | null): string[] => listOf(layer, 'notes').map(entry => {
    let sig = entry
    for (let value = parse(sig); isMetaEnvelope(value); value = parse(sig)) sig = metaPayloadOf(value)!.sig
    return String((parse(sig) as { note?: unknown }).note)
  })

  const history = {
    get previewActive(): boolean { return flags.previewActive },
    sign: async (lineage: { explorerSegments: () => readonly string[] }): Promise<string> => location(lineage.explorerSegments()),
    currentLayerAt: async (sig: string, stats?: { cold?: boolean }): Promise<Layer | null> => {
      if (broken.has(sig)) throw new Error('boom')
      if (cold.has(sig)) { if (stats) stats.cold = true; return null }
      const head = heads.get(sig)
      return head ? layerOf(head) : null
    },
    getLayerBySig: async (sig: string): Promise<Layer | null> => layerOf(sig),
  }
  const store = {
    getResource: async (sig: string): Promise<Blob | null> =>
      bytes.has(sig) ? new Blob([bytes.get(sig)!], { type: 'application/json' }) : null,
    putResource: async (blob: Blob): Promise<string> => put(await blob.text()),
    putArtifactMeta: async (kind: 'resource', sig: string, incidence: Record<string, unknown> = {}): Promise<string> =>
      envelope({ [kind]: sig, ...incidence }),
  }
  const key = (segments: readonly string[]): string => segments.join('\u0000')
  const committer = {
    settled: async (): Promise<void> => undefined,
    importTree: async (updates: Update[], nameSlots: ReadonlySet<string> = new Set(['children'])): Promise<void> => {
      if (flags.rewound) throw Object.assign(new Error('history cursor is rewound'), { name: 'RewoundCommitError' })
      if (flags.previewActive) return
      imports.push(updates.map(update => ({ segments: [...update.segments], layer: { ...update.layer } })))
      const updateAt = new Map(updates.map(update => [key(update.segments), update]))
      const affected = new Map<string, readonly string[]>()
      for (const update of updates) {
        affected.set(key(update.segments), update.segments)
        if (update.segments.length > 0) affected.set(key(update.segments.slice(0, -1)), update.segments.slice(0, -1))
      }
      const transitions = new Map<string, { prevSig: string; newSig: string; name: string }>()
      for (const segments of [...affected.values()].sort((a, b) => b.length - a.length)) {
        const name = segments.at(-1) ?? 'root'
        const prevSig = heads.get(location(segments)) ?? ''
        const layer: Layer = { ...headOf(segments), name }
        // Combine: the owner's values win, lists gain only what they lack, nothing is removed.
        for (const [slot, value] of Object.entries(updateAt.get(key(segments))?.layer ?? {})) {
          if (slot === 'name' || value === undefined || value === null) continue
          if (!Array.isArray(value)) { if (layer[slot] === undefined) layer[slot] = value; continue }
          if (nameSlots.has(slot)) throw new Error(`this fake resolves no names, but ${slot} was named`)
          const own = listOf(layer, slot)
          layer[slot] = [...own, ...value.map(String).filter(sig => !own.includes(sig))]
        }
        for (const [childKey, transition] of transitions) {
          const child = affected.get(childKey)!
          if (child.length !== segments.length + 1 || key(child.slice(0, -1)) !== key(segments)) continue
          const children = listOf(layer, 'children')
          let at = children.indexOf(transition.prevSig)
          if (at < 0) at = children.findIndex(sig => layerOf(sig)?.name === transition.name)
          if (at < 0) children.push(transition.newSig)
          else children[at] = transition.newSig
          layer.children = children
        }
        transitions.set(key(segments), { prevSig, newSig: commit(segments, layer), name })
      }
    },
  }
  const services = new Map<string, unknown>([
    ['@diamondcoreprocessor.com/HistoryService', history],
    ['@hypercomb.social/Store', store],
    ['@diamondcoreprocessor.com/LayerCommitter', committer],
    ['@hypercomb.social/Lineage', { explorerSegments: () => [], domain: () => 'hypercomb.io' }],
  ])
  ;(window as unknown as { ioc?: unknown }).ioc = { get: (name: string) => services.get(name) }
  seed([], { name: 'root' })

  return {
    bytes, heads, cold, broken, imports, flags,
    put, note, envelope, location, layerOf, headOf, commit, seed, unlink, childNames, noteTexts,
  }
}

afterEach(() => {
  delete (window as unknown as { ioc?: unknown }).ioc
})

describe('reading the rounds a hive holds', () => {
  it('reads nothing when there is no hive to read', async () => {
    expect(await readAuthoredRounds()).toBeNull()
    await expect(writeRoundTiles(ROUNDS)).rejects.toThrow('the hive is not ready')
  })

  it('reads nothing when the root has no branch', async () => {
    const hive = fakeHive()
    hive.seed(['recipes'])
    expect(await readAuthoredRounds()).toBeNull()
  })

  it('reads nothing while the root is still arriving, and will not write then', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    hive.cold.add(hive.location([]))
    expect(await readAuthoredRounds()).toBeNull()
    await expect(writeRoundTiles(ROUNDS)).rejects.toThrow('the hive\'s root is still loading')
  })

  it('skips the tiles that hold no playable round and says why', async () => {
    const hive = fakeHive()
    const text = (each: RoundDefinition) => encodeRoundText(each)
    hive.seed([ROUND_BRANCH, '001-test-1'], { notes: [hive.note(text(ROUNDS[0]))] })
    hive.seed([ROUND_BRANCH, '002-broken'], { notes: [hive.note(text(ROUNDS[1]).split('\n').slice(0, -1).join('\n'))] })
    hive.seed([ROUND_BRANCH, '003-readme'], { notes: [hive.note('just words about the rounds')] })
    hive.seed([ROUND_BRANCH, '004-test-1-again'], { notes: [hive.note(text(ROUNDS[0]))] })
    hive.seed([ROUND_BRANCH, '005-test-3'], { notes: [hive.note('a thought first'), hive.note(text(ROUNDS[2]))] })
    expect(await readAuthoredRounds()).toEqual({
      rounds: [ROUNDS[0], ROUNDS[2]],
      problems: [
        '002-broken: test-2: the map has 25 rows; it needs 26',
        '003-readme: has no round in its notes (a note with the round\'s settings and a map: line)',
        '004-test-1-again: round test-1 is already the round in 001-test-1, so this tile was skipped',
      ],
    })
  })

  it('reads the tiles in place order, whatever order the branch lists them in', async () => {
    const hive = fakeHive()
    for (const position of [2, 0, 1]) {
      hive.seed([ROUND_BRANCH, NAMES[position]], { notes: [hive.note(encodeRoundText(ROUNDS[position]))] })
    }
    expect(hive.childNames([ROUND_BRANCH])).toEqual([NAMES[2], NAMES[0], NAMES[1]])
    expect((await readAuthoredRounds())?.rounds).toEqual(ROUNDS)
  })

  it('reads each tile\'s own head, not the copy the branch still holds', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    // An edit in the notes panel: a fresh note filed with its time, on the tile's own page only.
    const edited = { ...ROUNDS[1], name: 'Edited Wind' }
    const tile = [ROUND_BRANCH, NAMES[1]]
    hive.commit(tile, { ...hive.headOf(tile), notes: [hive.envelope({ resource: hive.note(encodeRoundText(edited)), relation: 'notes', at: 1765200000000 })] })
    expect((await readAuthoredRounds())?.rounds).toEqual([ROUNDS[0], edited, ROUNDS[2]])
  })

  it('reads a tall round whole, and skips a gem room, which the game opens by itself', async () => {
    const hive = fakeHive()
    const tallRows = 78
    const cells: string[][] = Array.from({ length: tallRows }, (_, row) =>
      Array.from({ length: COLUMNS }, (_, col) => (col === 0 || col === COLUMNS - 1 || row === tallRows - 1 ? '#' : '.')))
    for (let row = tallRows - 5, step = 0; row >= 5; row -= 4, step++) {
      for (let col = step % 2 ? 14 : 4; col <= (step % 2 ? 25 : 15); col++) cells[row][col] = '='
    }
    cells[tallRows - 2][3] = '1'
    cells[tallRows - 2][18] = 'a'
    const climb: RoundDefinition = {
      ...round(4, 'Up the Stalk'),
      map: cells.map(row => row.join('')),
      gather: { col: 16, row: 4 },
      gathers: [{ col: 16, row: 4 }, { col: 16, row: 31 }, { col: 16, row: 57 }],
      hurry: 90,
    }
    const gems: RoundDefinition = {
      ...round(5, 'Dew Cellar'),
      kind: 'gem',
      map: mapOf(map => { for (let col = 6; col < 14; col++) map[23][col] = '*' }),
    }
    hive.seed([ROUND_BRANCH, '001-test-4'], { notes: [hive.note(encodeRoundText(climb))] })
    hive.seed([ROUND_BRANCH, '002-test-5'], { notes: [hive.note(encodeRoundText(gems))] })
    expect(await readAuthoredRounds()).toEqual({
      rounds: [climb],
      problems: ['002-test-5: round test-5 is a gem room, which the game opens by itself, so this tile was skipped'],
    })
  })

  it('never throws: a tile that cannot be read becomes a problem', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    hive.broken.add(hive.location([ROUND_BRANCH, NAMES[1]]))
    expect(await readAuthoredRounds()).toEqual({
      rounds: [ROUNDS[0], ROUNDS[2]],
      problems: [`${NAMES[1]}: could not be read (boom)`],
    })
  })
})

describe('writing rounds out as tiles', () => {
  it('lays every round out under the branch in one import, each tile\'s note its round', async () => {
    const hive = fakeHive()
    expect(await writeRoundTiles(ROUNDS)).toBe(3)
    expect(hive.imports).toHaveLength(1)
    expect(hive.childNames([])).toEqual([ROUND_BRANCH])
    expect(hive.childNames([ROUND_BRANCH])).toEqual(NAMES)
    ROUNDS.forEach((each, position) => {
      const tile = hive.headOf([ROUND_BRANCH, NAMES[position]])
      expect(hive.noteTexts(tile)).toEqual([encodeRoundText(each)])
      // Filed as a notes slot files a note, so the notes panel shows it.
      const entry = (tile?.notes as string[])[0]
      expect(metaPayloadOf(JSON.parse(hive.bytes.get(entry)!))?.kind).toBe('resource')
    })
    expect(await readAuthoredRounds()).toEqual({ rounds: ROUNDS, problems: [] })
  })

  it('writes nothing the second time', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    const before = new Map(hive.heads)
    expect(await writeRoundTiles(ROUNDS)).toBe(0)
    expect(hive.imports).toHaveLength(1)
    expect(hive.heads).toEqual(before)
    expect(hive.childNames([ROUND_BRANCH])).toEqual(NAMES)
  })

  it('keeps a round the owner edited', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    const edited = { ...ROUNDS[0], name: 'My First Light' }
    const tile = [ROUND_BRANCH, NAMES[0]]
    hive.commit(tile, { ...hive.headOf(tile), notes: [hive.note(encodeRoundText(edited))] })
    expect(await writeRoundTiles(ROUNDS)).toBe(0)
    expect(hive.noteTexts(hive.headOf(tile))).toEqual([encodeRoundText(edited)])
    expect((await readAuthoredRounds())?.rounds).toEqual([edited, ROUNDS[1], ROUNDS[2]])
  })

  it('never writes over a tile whose round text is broken, or a round kept under another name', async () => {
    const hive = fakeHive()
    const brokenText = encodeRoundText(ROUNDS[0]).replace('gather: 15 5', 'gather: up high')
    hive.seed([ROUND_BRANCH, NAMES[0]], { notes: [hive.note(brokenText)] })
    hive.seed([ROUND_BRANCH, 'my-favourite'], { notes: [hive.note(encodeRoundText(ROUNDS[1]))] })
    expect(await writeRoundTiles(ROUNDS)).toBe(1)
    expect(hive.noteTexts(hive.headOf([ROUND_BRANCH, NAMES[0]]))).toEqual([brokenText])
    expect(hive.childNames([ROUND_BRANCH])).toEqual([NAMES[0], 'my-favourite', NAMES[2]])
  })

  it('gives a tile that has no round yet its round, beside the notes it has', async () => {
    const hive = fakeHive()
    hive.seed([ROUND_BRANCH, NAMES[1]], { notes: [hive.note('make this one harder')] })
    expect(await writeRoundTiles(ROUNDS)).toBe(3)
    expect(hive.noteTexts(hive.headOf([ROUND_BRANCH, NAMES[1]]))).toEqual(['make this one harder', encodeRoundText(ROUNDS[1])])
    expect((await readAuthoredRounds())?.rounds).toEqual(ROUNDS)
  })

  it('writes back a round whose tile was taken away, and only that one, without a second note', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    hive.unlink([ROUND_BRANCH, NAMES[1]])
    expect((await readAuthoredRounds())?.rounds).toEqual([ROUNDS[0], ROUNDS[2]])
    expect(await writeRoundTiles(ROUNDS)).toBe(1)
    expect(hive.imports).toHaveLength(2)
    expect(hive.imports[1].map(update => update.segments)).toEqual([[ROUND_BRANCH, NAMES[1]]])
    expect(hive.noteTexts(hive.headOf([ROUND_BRANCH, NAMES[1]]))).toEqual([encodeRoundText(ROUNDS[1])])
    expect((await readAuthoredRounds())?.rounds).toEqual(ROUNDS)
  })

  it('puts a branch taken off the root back, which it reads as none until then', async () => {
    const hive = fakeHive()
    await writeRoundTiles(ROUNDS)
    hive.unlink([ROUND_BRANCH])
    expect(await readAuthoredRounds()).toBeNull()
    expect(await writeRoundTiles(ROUNDS)).toBe(0)
    expect(hive.childNames([])).toEqual([ROUND_BRANCH])
    expect((await readAuthoredRounds())?.rounds).toEqual(ROUNDS)
  })

  it('keeps the tiles of a branch the root carries but this hive never opened', async () => {
    const hive = fakeHive()
    // Adopted from elsewhere: the root lists the branch, but neither it nor its tiles has a head here.
    const tiles = ROUNDS.slice(0, 2).map((each, position) =>
      hive.put(JSON.stringify({ name: NAMES[position], notes: [hive.envelope({ resource: hive.note(encodeRoundText(each)), relation: 'notes' })] })))
    const branch = hive.put(JSON.stringify({ name: ROUND_BRANCH, children: tiles.map(sig => hive.envelope({ layer: sig, relation: 'children' })) }))
    hive.commit([], { name: 'root', children: [branch] })
    expect(hive.headOf([ROUND_BRANCH])).toBeNull()
    expect((await readAuthoredRounds())?.rounds).toEqual(ROUNDS.slice(0, 2))
    expect(await writeRoundTiles(ROUNDS)).toBe(1)
    expect(hive.childNames([ROUND_BRANCH])).toEqual(NAMES)
    expect(await readAuthoredRounds()).toEqual({ rounds: ROUNDS, problems: [] })
  })

  it('leaves every other branch alone, the old one included', async () => {
    const hive = fakeHive()
    hive.seed([OLD_BRANCH, 'level-01'], { notes: [hive.note('the owner\'s own level')] })
    hive.seed(['notes-to-self'])
    const theirs = [[OLD_BRANCH], [OLD_BRANCH, 'level-01'], ['notes-to-self']].map(path => hive.heads.get(hive.location(path)))
    expect(await writeRoundTiles(ROUNDS)).toBe(3)
    expect([[OLD_BRANCH], [OLD_BRANCH, 'level-01'], ['notes-to-self']].map(path => hive.heads.get(hive.location(path)))).toEqual(theirs)
    expect(hive.childNames([])).toEqual([OLD_BRANCH, 'notes-to-self', ROUND_BRANCH])
    expect(hive.imports.flat().every(update => update.segments[0] === ROUND_BRANCH)).toBe(true)
  })

  it('writes a round given twice once', async () => {
    const hive = fakeHive()
    expect(await writeRoundTiles([ROUNDS[0], { ...ROUNDS[0], name: 'Same Id Again' }])).toBe(1)
    expect(hive.childNames([ROUND_BRANCH])).toEqual([NAMES[0]])
  })

  it('refuses during a preview, and writes nothing', async () => {
    const hive = fakeHive()
    hive.flags.previewActive = true
    const before = new Map(hive.heads)
    await expect(writeRoundTiles(ROUNDS)).rejects.toThrow('a preview of another hive is open')
    expect(hive.imports).toHaveLength(0)
    expect(hive.heads).toEqual(before)
  })

  it('says so when the hive is looking at the past', async () => {
    const hive = fakeHive()
    hive.flags.rewound = true
    await expect(writeRoundTiles(ROUNDS)).rejects.toThrow('you are viewing the past')
  })
})
