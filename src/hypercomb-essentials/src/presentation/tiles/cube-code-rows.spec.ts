// cube-code-rows.spec.ts — the code under a cube, as rows: what a tile makes,
// what it is made of, the source behind what it makes, and which rows show.

import { describe, expect, it } from 'vitest'
import type { Composition, PartHow, PartNode, PartState, TileFile } from '../../assistant/composed-parts.js'
import type { CodeHit } from '../../assistant/hive-tree-reader.js'
import type { InspectFrame } from '../../assistant/inspect-window.view.js'
import type { VisualBeeDescriptor } from '../../commands/visual-bee-registry.js'
import {
  ROW_KEY_JOIN, codeRowKey, decorationSignatures, flattenRows, joinRowKey, makesRows, noteRow, openPolicy,
  partKindWord, partRows, partStateWord, readCodeRecord, sourceRows, tileFiles, tileRowKey, toggleRowOpen,
  type CodeBee, type CodeComposition, type CodePart, type CodePartHow, type CodePartState, type CodeRecord,
  type CodeRow, type CodeRowOpens, type CodeSourceHit, type CodeTileFile, type SayWord,
} from './cube-code-rows.js'

// ── the shapes written out in cube-code-rows.ts are the originals' ─────
// Checked by the compiler, not at run time: a copy that drifts from the type
// it mirrors stops this file compiling.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Fits<A, B> = [A] extends [B] ? true : false
const holds = <T extends true>(): T => true as T
holds<Same<CodePartHow, PartHow>>()
holds<Same<CodePartState, PartState>>()
holds<Same<CodePart, PartNode>>()
holds<Same<CodeComposition, Composition>>()
holds<Same<CodeSourceHit, CodeHit>>()
holds<Same<CodeTileFile, TileFile>>()
holds<Same<CodeRowOpens, InspectFrame>>()
holds<Fits<VisualBeeDescriptor, CodeBee>>()

const sig = (letter: string): string => letter.repeat(64)

const WORDS: Record<string, string> = {
  'view.website': 'Website',
  'view.slides': 'Slides',
  'code-tree.page': 'Page!',
  'code-tree.card': 'Card!',
  'code-tree.kind.script': 'script!',
  'code-tree.kind.picture': 'picture!',
  'code-tree.field.dataSig': 'details!',
  'code-tree.more-parts': '{count} more!',
}
/** A catalog that knows a few words and gives the fallback for the rest. */
const say: SayWord = (key, fallback) => WORDS[key] ?? fallback

// ── MAKES ──────────────────────────────────────────────────────────────

const website: CodeBee = {
  view: 'website', slashCommand: '/website', iconName: 'website', toggleIcon: 'web',
  decorationKind: 'visual:website:page', labelKey: 'view.website',
}
const slides: CodeBee = {
  view: 'slides', slashCommand: '/present', iconName: 'slides', toggleIcon: 'slideshow',
  decorationKind: 'visual:diagram:slide', alsoKinds: ['visual:site:artifact'], legacyKinds: ['visual:slides:slide'],
  labelKey: 'view.slides',
}
const tutor: CodeBee = {
  view: 'tutor', slashCommand: ' /tutor ', iconName: 'tutor', toggleIcon: 'school',
  decorationKind: 'visual:tutor:lesson', slot: 'tutor', labelKey: 'view.tutor',
}
const portal: CodeBee = {
  view: 'portal', behavior: 'navigation', iconName: 'portal', toggleIcon: 'Not A Glyph',
  decorationKind: 'visual:portal:door',
}
const bees = [website, slides, tutor, portal]
const record = (letter: string, kind: string, payload?: unknown, bytes?: number): CodeRecord =>
  ({ sig: sig(letter), kind, payload, ...(bytes === undefined ? {} : { bytes }) })

describe('makesRows — what a tile carries that runs', () => {
  it('gives a mark the tile wears no row', () => {
    const marks = ['tag', 'title', 'reference', 'context', 'view:default', 'launch:target', 'group', 'visual:unknown:thing']
    expect(makesRows(marks.map((kind, i) => record(String(i % 10), kind, { view: 'website' })), null, bees, say)).toEqual([])
  })

  it('says a website, a behaviour that navigates, and a view apart', () => {
    const rows = makesRows([
      record('a', 'visual:website:page'), record('b', 'visual:portal:door'), record('c', 'visual:diagram:slide'),
    ], null, bees, say)
    expect(rows.map(row => [row.key, row.kind])).toEqual([
      ['makes:website', 'website'], ['makes:portal', 'behaviour'], ['makes:slides', 'view'],
    ])
  })

  it('names a row by the record’s own label, else the view’s word, else the view', () => {
    const named = (payload: unknown, kind = 'visual:website:page') => makesRows([record('a', kind, payload)], null, bees, say)[0]!.name
    expect(named({ label: '  The shop  ' })).toBe('The shop')
    expect(named({ label: '   ' })).toBe('Website')
    expect(named({ label: 7 })).toBe('Website')
    expect(named(undefined)).toBe('Website')
    // A word no catalog has, and a view with no word at all: the view's own name.
    expect(makesRows([record('a', 'visual:tutor:lesson')], null, bees, say)[0]!.name).toBe('tutor')
    expect(named(null, 'visual:portal:door')).toBe('portal')
  })

  it('is one row for a view several records carry: the first names it, the size is all of them', () => {
    const rows = makesRows([
      record('a', 'visual:website:page', { label: 'First' }, 120),
      record('m', 'tag', {}, 999),
      record('b', 'visual:website:page', { label: 'Second' }, 30),
      record('c', 'visual:website:page', {}),
    ], null, bees, say)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ key: 'makes:website', name: 'First', sig: sig('a'), size: 150 })
  })

  it('leaves the size unsaid when no record’s size is known', () => {
    const row = makesRows([record('a', 'visual:website:page'), record('b', 'visual:website:page', {}, Number.NaN)], null, bees, say)[0]!
    expect('size' in row).toBe(false)
  })

  it('finds the view behind a further live kind and a retired one, and searches for the kind it writes', () => {
    for (const kind of ['visual:site:artifact', 'visual:slides:slide']) {
      const row = makesRows([record('a', kind)], null, bees, say)[0]!
      expect(row).toMatchObject({ key: 'makes:slides', kind: 'view', name: 'Slides', word: 'visual:diagram:slide' })
    }
  })

  it('carries what a pressed row needs: the slash word, the glyph, the word to search, the frame to open', () => {
    expect(makesRows([record('a', 'visual:website:page', {}, 64)], null, bees, say)).toEqual([{
      key: 'makes:website', kind: 'website', name: 'Website', tail: '/website', glyph: 'web', sig: sig('a'), size: 64,
      word: 'visual:website:page', lazy: 'source', opens: { kind: 'word', word: 'visual:website:page' },
    }])
    // A view with no slash word has no tail, and one whose glyph is not a
    // glyph name is drawn with the hive's own.
    const door = makesRows([record('b', 'visual:portal:door')], null, bees, say)[0]!
    expect('tail' in door).toBe(false)
    expect(door.glyph).toBe('extension')
    expect(makesRows([record('c', 'visual:tutor:lesson')], null, bees, say)[0]!.tail).toBe('/tutor')
    expect(makesRows([record('d', 'visual:website:page')], null, [{ ...website, toggleIcon: undefined }], say)[0]!.glyph).toBe('web')
  })

  it('reads a view carried by a slot of the layer, and a website by the website slot', () => {
    const layer = { name: 'shop', tutor: [sig('1'), 'not-a-signature', sig('2')], website: [sig('3'), sig('4')], children: [sig('9')] }
    const rows = makesRows([], layer, bees, say)
    expect(rows.map(row => [row.key, row.kind, row.sig])).toEqual([
      ['makes:website', 'website', sig('4')],
      ['makes:tutor', 'view', sig('2')],
    ])
    expect(rows.every(row => !('size' in row) && row.lazy === 'source')).toBe(true)
  })

  it('does not take an empty slot, or one that holds no signature, as carried', () => {
    for (const slot of [[], ['x'], 'text', null, undefined, { 0: sig('a') }]) {
      expect(makesRows([], { tutor: slot, website: slot }, bees, say)).toEqual([])
    }
    expect(makesRows([], undefined, bees, say)).toEqual([])
  })

  it('keeps the record’s row when a slot carries the same view, and puts slot-only views after the records', () => {
    const rows = makesRows(
      [record('b', 'visual:portal:door'), record('a', 'visual:tutor:lesson', { label: 'Lesson one' }, 10)],
      { tutor: [sig('2')], website: [sig('4')] }, bees, say,
    )
    expect(rows.map(row => [row.key, row.name, row.sig])).toEqual([
      ['makes:portal', 'portal', sig('b')],
      ['makes:tutor', 'Lesson one', sig('a')],
      ['makes:website', 'Website', sig('4')],
    ])
  })
})

describe('reading a tile’s decoration records', () => {
  it('lists the record signatures of a layer in order, and nothing that is not one', () => {
    expect(decorationSignatures({ decorations: [sig('a'), 'tag', 5, sig('b')] })).toEqual([sig('a'), sig('b')])
    expect(decorationSignatures({ decorations: 'x' })).toEqual([])
    expect(decorationSignatures({})).toEqual([])
    expect(decorationSignatures(null)).toEqual([])
  })

  it('reads a stored record for its kind and payload', () => {
    const text = JSON.stringify({ kind: 'visual:website:page', appliesTo: ['shop'], payload: { label: 'Shop' } })
    expect(readCodeRecord(sig('a'), text, 88)).toEqual({ sig: sig('a'), kind: 'visual:website:page', payload: { label: 'Shop' }, bytes: 88 })
    expect(readCodeRecord(sig('a'), text)).toEqual({ sig: sig('a'), kind: 'visual:website:page', payload: { label: 'Shop' } })
    expect('bytes' in readCodeRecord(sig('a'), text, -1)!).toBe(false)
  })

  it('answers null for text that is not a record', () => {
    for (const text of ['', 'not json', '[]', '"word"', 'null', '{"payload":{}}', '{"kind":""}', '{"kind":7}']) {
      expect(readCodeRecord(sig('a'), text)).toBeNull()
    }
  })
})

describe('tileFiles — a tile’s files, read without the reader every conversation shares', () => {
  /** A file record; with no size said, ten bytes. */
  const attached = (name: unknown, letter: string, ...size: unknown[]) =>
    ({ payload: { name, sig: sig(letter), size: size.length ? size[0] : 10 } })

  it('is one file per name, the newest record of it, in the order they were last written', () => {
    expect(tileFiles([
      attached('page.shell.html', 'a', 300),
      attached('site.css', 'b', 90),
      attached('page.shell.html', 'c', 320),
    ])).toEqual([
      { name: 'site.css', sig: sig('b'), size: 90 },
      { name: 'page.shell.html', sig: sig('c'), size: 320 },
    ])
    // Names that differ only by case are one file, said as it was last written.
    expect(tileFiles([attached('ReadMe.txt', 'a'), attached('readme.TXT', 'b')])).toEqual([{ name: 'readme.TXT', sig: sig('b'), size: 10 }])
  })

  it('leaves out a record that is not a file: no name, a name too long, no signature', () => {
    expect(tileFiles([
      attached('', 'a'),
      attached('   ', 'b'),
      attached(7, 'c'),
      attached('x'.repeat(201), 'd'),
      { payload: { name: 'unsigned.txt', sig: 'not-a-signature', size: 4 } },
      { payload: { name: 'no-sig.txt', size: 4 } },
      { payload: null },
      {},
      attached('x'.repeat(200), 'e'),
    ])).toEqual([{ name: 'x'.repeat(200), sig: sig('e'), size: 10 }])
  })

  it('cleans a name of what cannot be shown, and takes a size it cannot trust as none', () => {
    expect(tileFiles([attached('  a\u0000b\u001f.txt\u007f ', 'a')])).toEqual([{ name: 'ab.txt', sig: sig('a'), size: 10 }])
    for (const size of [-1, 1.5, Number.NaN, '12', null, undefined]) {
      expect(tileFiles([attached('a.txt', 'a', size)])).toEqual([{ name: 'a.txt', sig: sig('a'), size: 0 }])
    }
    expect(tileFiles([])).toEqual([])
  })

  it('answers every file, however many: what is listed under a tile is the view’s to cut', () => {
    const many = Array.from({ length: 150 }, (_, at) => attached(`file-${at}.txt`, 'a', at))
    expect(tileFiles(many)).toHaveLength(150)
  })
})

// ── MADE OF ────────────────────────────────────────────────────────────

const here = 'tile:/shop'
const shellOpens = { kind: 'resource', sig: sig('2'), name: 'page.shell.html', file: { route: ['shop'], name: 'page.shell.html' } } as const
const composition: CodeComposition = {
  parts: [
    {
      key: `${here}>page`, how: 'page', label: '', sig: sig('1'), opens: { kind: 'resource', sig: sig('1'), name: 'page' },
      children: [
        { key: `${here}>shell`, how: 'shell', label: 'page.shell.html', sig: sig('2'), size: 900, opens: shellOpens },
        { key: `${here}>part:0`, how: 'script', label: 'main.js', sig: sig('3'), size: 4_000, opens: { kind: 'resource', sig: sig('3'), name: 'main.js' } },
        { key: `${here}>part:1`, how: 'style', label: 'look.css', sig: sig('4'), state: 'absent' },
        { key: `${here}>trait:header`, how: 'trait', label: 'header', state: 'own', opens: shellOpens },
        { key: `${here}>ref:${sig('5')}`, how: 'picture', label: '', sig: sig('5'), size: 12 },
        { key: `${here}>ref:${sig('6')}`, how: 'picture', label: 'hero.png', sig: sig('6'), size: 70_000 },
        { key: `${here}>ref:${sig('7')}`, how: 'named', label: '', sig: sig('7'), state: 'absent' },
        { key: `${here}>more`, how: 'more', label: '', count: 4 },
      ],
    },
    {
      key: `${here}>card`, how: 'card', label: '',
      children: [
        { key: `${here}>card:dataSig:${sig('8')}`, how: 'field', label: 'dataSig', sig: sig('8'), size: 300 },
        { key: `${here}>card:themeSig:${sig('9')}`, how: 'field', label: 'themeSig', sig: sig('9'), state: 'absent' },
        { key: `${here}>card:mapSig:${sig('a')}`, how: 'field', label: 'mapSig', sig: sig('a') },
        { key: `${here}>card:plain:${sig('b')}`, how: 'field', label: 'plain', sig: sig('b') },
      ],
    },
    {
      key: `${here}>trait:footer`, how: 'trait', label: 'footer', state: 'filled',
      opens: { kind: 'tile', segments: ['shop', 'footer'] }, unfold: { segments: ['shop', 'footer'] },
    },
  ],
  also: [
    { key: 'tile:/shop/aisle', how: 'tile', label: 'aisle', opens: { kind: 'tile', segments: ['shop', 'aisle'] }, unfold: { segments: ['shop', 'aisle'] } },
    { key: `${here}#notes.txt`, how: 'file', label: 'notes.txt', sig: sig('c'), size: 40 },
    { key: 'tile:/shop/till', how: 'tile', label: 'till', unfold: { segments: ['shop', 'till'] } },
    { key: `${here}#old.shell.html`, how: 'file', label: 'old.shell.html', sig: sig('d'), size: 5, state: 'stale' },
  ],
}

describe('partRows — what a tile is made of', () => {
  const rows = partRows(composition, say)
  const page = rows[0]!
  const card = rows[1]!

  it('lists the parts, then the files, and leaves the child tiles to their cubes', () => {
    expect(rows.map(row => [row.kind, row.name])).toEqual([
      ['page', 'Page!'], ['card', 'Card!'], ['trait', 'footer'], ['file', 'notes.txt'], ['file', 'old.shell.html'],
    ])
    expect(JSON.stringify(rows)).not.toContain('aisle')
  })

  it('keeps what came with a part under it, in the order it came', () => {
    expect(page.children!.map(row => row.kind)).toEqual(['shell', 'script', 'style', 'trait', 'picture', 'picture', 'named', 'more'])
    expect(card.children!.map(row => row.kind)).toEqual(['field', 'field', 'field', 'field'])
    // A row with nothing under it carries no list at all.
    for (const row of [rows[2]!, rows[3]!, ...page.children!, ...card.children!]) expect('children' in row).toBe(false)
  })

  it('names a part as the code tree names it', () => {
    expect(page.children!.map(row => row.name)).toEqual([
      'page.shell.html', 'main.js', 'look.css', 'header',
      `picture! · ${'5'.repeat(12)}`, 'hero.png', `resource · ${'7'.repeat(12)}`, '4 more!',
    ])
    // A field by the hive's word for it, else by its own name less its ending.
    expect(card.children!.map(row => row.name)).toEqual(['details!', 'theme', 'map', 'plain'])
  })

  it('says the kind beside a part that goes by its own name, where the hive has the word', () => {
    expect(page.children!.map(row => row.tail)).toEqual([undefined, 'script!', 'style sheet', undefined, undefined, 'picture!', undefined, undefined])
    expect(card.children!.every(row => row.tail === undefined)).toBe(true)
    expect(page.tail).toBeUndefined()
  })

  it('draws each kind of part with the code tree’s glyph, and a count of more with none', () => {
    expect(page.glyph).toBe('web')
    expect(card.glyph).toBe('badge')
    expect(page.children!.map(row => row.glyph)).toEqual(['description', 'code', 'palette', 'extension', 'image', 'image', 'data_object', ''])
    expect(card.children![0]!.glyph).toBe('data_object')
    expect(rows[3]!.glyph).toBe('description')
  })

  it('carries the signature, the size, how the part stands, and what a press opens', () => {
    const [shell, script, style] = page.children!
    expect(shell).toMatchObject({ sig: sig('2'), size: 900, opens: shellOpens })
    expect(script).toMatchObject({ sig: sig('3'), size: 4_000, opens: { kind: 'resource', sig: sig('3'), name: 'main.js' } })
    expect(style).toMatchObject({ sig: sig('4'), state: 'absent' })
    expect('size' in style!).toBe(false)
    expect('opens' in style!).toBe(false)
    expect(rows[2]).toMatchObject({ state: 'filled', opens: { kind: 'tile', segments: ['shop', 'footer'] } })
    expect(rows[4]).toMatchObject({ state: 'stale', size: 5 })
  })

  it('keys every row by its part, so the same part is the same row after a rebuild', () => {
    expect(page.key).toBe(`part:${here}>page`)
    expect(page.children![1]!.key).toBe(`part:${here}>part:0`)
    expect(rows[3]!.key).toBe(`part:${here}#notes.txt`)
    expect(partRows(composition, say)).toEqual(rows)
    const keys = [...rows, ...page.children!, ...card.children!].map(row => row.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('falls back to plain words when nothing says them', () => {
    const plain = partRows(composition)
    expect(plain[0]!.name).toBe('Page')
    expect(plain[1]!.name).toBe('Card')
    expect(plain[0]!.children![4]!.name).toBe(`picture · ${'5'.repeat(12)}`)
    expect(plain[0]!.children![7]!.name).toBe('4 more are not listed.')
    expect(plain[1]!.children![0]!.name).toBe('details')
  })

  it('names an unnamed part with no signature by its kind alone', () => {
    const bare = partRows({ parts: [{ key: 'k', how: 'named', label: '' }, { key: 'm', how: 'more', label: '' }], also: [] })
    expect(bare.map(row => row.name)).toEqual(['resource', '0 more are not listed.'])
  })

  it('has nothing to say of a tile that is made of nothing', () => {
    expect(partRows({ parts: [], also: [] })).toEqual([])
    expect(partRows({ parts: [], also: [{ key: 'tile:/a/b', how: 'tile', label: 'b' }] })).toEqual([])
  })

  it('knows the hive’s words for a kind of part and for how a part stands', () => {
    expect(partKindWord('style')).toEqual({ key: 'code-tree.kind.style', fallback: 'style sheet' })
    expect(partKindWord('page')).toEqual({ key: 'code-tree.page', fallback: 'Page' })
    for (const how of ['shell', 'trait', 'field', 'file', 'tile', 'more'] as const) expect(partKindWord(how)).toBeNull()
    expect(partStateWord('absent')).toEqual({ key: 'code-tree.state.absent', fallback: 'not on this device' })
    expect(partStateWord('stale')).toEqual({ key: 'code-tree.state.stale', fallback: 'older than the page' })
  })
})

// ── SOURCE ─────────────────────────────────────────────────────────────

const hit = (module: string, name: string, at: number, text: string, section?: string): CodeSourceHit =>
  ({ sig: sig(module), name, at, text, ...(section ? { section } : {}) })

/** The rows as nested names, to read a tree's shape at a glance. */
const shape = (rows: readonly CodeRow[]): unknown[] =>
  rows.map(row => (row.children ? [`${row.kind}:${row.name}`, shape(row.children)] : `${row.kind}:${row.name}`))

describe('sourceRows — the running code that quotes a word', () => {
  // A shell whose modules bundle many files: each hit says its section.
  const bundled = [
    hit('a', 'Cubes View', 410, "    kind: 'visual:cubes:structure',  ", 'src/presentation/tiles/cubes-view.drone.ts'),
    hit('a', 'Cubes View', 20, "export const CUBES_KIND = 'visual:cubes:structure'", 'src/presentation/tiles/cube-structure.ts'),
    hit('a', 'Cubes View', 900, "if (kind === 'visual:cubes:structure') return", 'src/presentation/tiles/cubes-view.drone.ts'),
    hit('b', '@hypercomb/essentials/commands', 77, "decorationKind: 'visual:cubes:structure',", 'src/commands/cubes.queen.ts'),
  ]

  it('folds bundled files into folders, files by name, lines in the order found', () => {
    expect(shape(sourceRows(bundled))).toEqual([
      ['folder:commands', [['source:cubes.queen.ts', ["line:decorationKind: 'visual:cubes:structure',"]]]],
      ['folder:presentation/tiles', [
        ['source:cube-structure.ts', ["line:export const CUBES_KIND = 'visual:cubes:structure'"]],
        ['source:cubes-view.drone.ts', ["line:kind: 'visual:cubes:structure',", "line:if (kind === 'visual:cubes:structure') return"]],
      ]],
    ])
  })

  it('gives a file and a line what opens them: the module, the file inside it, the place in the file', () => {
    const tiles = sourceRows(bundled)[1]!
    const file = tiles.children![1]!
    expect(file).toMatchObject({
      key: 'source:src/presentation/tiles/cubes-view.drone.ts', kind: 'source', glyph: 'code', sig: sig('a'),
      path: 'src/presentation/tiles/cubes-view.drone.ts',
      opens: { kind: 'section', sig: sig('a'), section: 'src/presentation/tiles/cubes-view.drone.ts', name: 'Cubes View' },
    })
    expect(file.children![1]).toEqual({
      key: `line:${sig('a')}:900`, kind: 'line', name: "if (kind === 'visual:cubes:structure') return", glyph: '',
      sig: sig('a'), path: 'src/presentation/tiles/cubes-view.drone.ts', at: 900,
      opens: { kind: 'section', sig: sig('a'), section: 'src/presentation/tiles/cubes-view.drone.ts', at: 900, name: 'Cubes View' },
    })
    expect(tiles).toMatchObject({ key: 'folder:presentation/tiles', kind: 'folder', glyph: 'folder', path: 'presentation/tiles' })
  })

  // A shell whose modules are one source file each: no section, and the
  // module's name is the file's path.
  const single = [
    hit('c', 'hypercomb-essentials/src/presentation/tiles/cubes-view.drone.ts', 410, "kind: 'visual:cubes:structure',"),
    hit('d', 'hypercomb-essentials/src/commands/cubes.queen.ts', 77, "decorationKind: 'visual:cubes:structure',"),
    hit('e', 'hypercomb-essentials/src/presentation/tiles/cube-structure.ts', 20, "export const CUBES_KIND = 'visual:cubes:structure'"),
  ]

  it('folds one-file modules by their names, which are their paths', () => {
    expect(shape(sourceRows(single))).toEqual([
      ['folder:hypercomb-essentials/src', [
        ['folder:commands', [['source:cubes.queen.ts', ["line:decorationKind: 'visual:cubes:structure',"]]]],
        ['folder:presentation/tiles', [
          ['source:cube-structure.ts', ["line:export const CUBES_KIND = 'visual:cubes:structure'"]],
          ['source:cubes-view.drone.ts', ["line:kind: 'visual:cubes:structure',"]],
        ]],
      ]],
    ])
  })

  it('opens a one-file module whole, and its line by the place in the module', () => {
    const file = sourceRows(single)[0]!.children![0]!.children![0]!
    expect(file.opens).toEqual({ kind: 'section', sig: sig('d'), name: 'hypercomb-essentials/src/commands/cubes.queen.ts' })
    expect(file.path).toBe('hypercomb-essentials/src/commands/cubes.queen.ts')
    expect(file.children![0]!.opens).toEqual({
      kind: 'section', sig: sig('d'), at: 77, name: 'hypercomb-essentials/src/commands/cubes.queen.ts',
    })
  })

  it('reads a lone chain of folders as one row down to the folder that holds the file', () => {
    expect(shape(sourceRows([single[0]!]))).toEqual([
      ['folder:hypercomb-essentials/src/presentation/tiles', [['source:cubes-view.drone.ts', ["line:kind: 'visual:cubes:structure',"]]]],
    ])
    expect(shape(sourceRows([bundled[3]!]))).toEqual([
      ['folder:commands', [['source:cubes.queen.ts', ["line:decorationKind: 'visual:cubes:structure',"]]]],
    ])
  })

  it('puts folders before files, and a module that is no path beside them', () => {
    const rows = sourceRows([
      hit('a', 'Zebra Behaviour', 1, 'zebra'),
      hit('b', 'x', 2, 'top', 'src/tiles/b.ts'),
      hit('b', 'x', 3, 'deep', 'src/tiles/inner/a.ts'),
      hit('b', 'x', 4, 'index', 'src/index.ts'),
    ])
    expect(shape(rows)).toEqual([
      ['folder:tiles', [
        ['folder:inner', [['source:a.ts', ['line:deep']]]],
        ['source:b.ts', ['line:top']],
      ]],
      ['source:index.ts', ['line:index']],
      ['source:Zebra Behaviour', ['line:zebra']],
    ])
    // A file straight in src keeps its whole path as what it is.
    expect(rows[1]).toMatchObject({ key: 'source:src/index.ts', path: 'src/index.ts' })
  })

  it('is one file for a source two modules bundle, and one line for a line said twice', () => {
    const rows = sourceRows([
      hit('a', 'First', 40, "  on('cubes')  ", 'src/shared/words.ts'),
      hit('b', 'Second', 40, "on('cubes')", 'src/shared/words.ts'),
      hit('b', 'Second', 95, "off('cubes')", 'src/shared/words.ts'),
    ])
    const file = rows[0]!.children![0]!
    expect(file).toMatchObject({ sig: sig('a'), opens: { kind: 'section', sig: sig('a'), section: 'src/shared/words.ts', name: 'First' } })
    expect(file.children!.map(line => [line.name, line.sig, line.at])).toEqual([
      ["on('cubes')", sig('a'), 40], ["off('cubes')", sig('b'), 95],
    ])
  })

  it('keeps a file with no readable line, and skips a hit that names no file', () => {
    expect(shape(sourceRows([hit('a', 'x', 0, '   ', 'src/a.ts'), hit('b', '  ', 0, 'lost')]))).toEqual(['source:a.ts'])
    expect(sourceRows([])).toEqual([])
  })

  it('gives the same rows, with the same keys, for the same hits', () => {
    expect(sourceRows(bundled)).toEqual(sourceRows([...bundled]))
    const keys = (rows: readonly CodeRow[]): string[] => rows.flatMap(row => [row.key, ...keys(row.children ?? [])])
    const all = keys(sourceRows(bundled))
    expect(new Set(all).size).toBe(all.length)
  })
})

// ── which rows are shown ───────────────────────────────────────────────

describe('flattenRows — the rows of one tile, top to bottom', () => {
  const makes = makesRows([record('a', 'visual:website:page')], null, bees, say)
  const rows: CodeRow[] = [...makes, ...partRows(composition, say)]
  const source = sourceRows([
    hit('a', 'Site View', 5, "kind: 'visual:website:page'", 'src/presentation/tiles/site-view.drone.ts'),
  ])
  const names = (shown: ReturnType<typeof flattenRows>) => shown.map(entry => `${'  '.repeat(entry.depth)}${entry.row.name}`)

  it('shows the first level, opens what came with its rows, and keeps what is read on demand closed', () => {
    const shown = flattenRows(rows)
    expect(names(shown)).toEqual([
      'Website',
      'Page!',
      '  page.shell.html', '  main.js', '  look.css', '  header', `  picture! · ${'5'.repeat(12)}`, '  hero.png',
      `  resource · ${'7'.repeat(12)}`, '  4 more!',
      'Card!',
      '  details!', '  theme', '  map', '  plain',
      'footer', 'notes.txt', 'old.shell.html',
    ])
    expect(shown[0]).toMatchObject({ hasChildren: true, open: false, depth: 0 })
    expect(shown[1]).toMatchObject({ hasChildren: true, open: true, depth: 0 })
    expect(shown[2]).toMatchObject({ hasChildren: false, open: false, depth: 1 })
    expect(shown.at(-1)).toMatchObject({ hasChildren: false, open: false, depth: 0 })
  })

  it('hands out each row’s whole key: the keys from the first level down to its own', () => {
    const shown = flattenRows(rows)
    expect(shown[0]!.key).toBe('makes:website')
    expect(shown[3]!.key).toBe(`part:${here}>page${ROW_KEY_JOIN}part:${here}>part:0`)
    expect(shown[3]!.key).toBe(joinRowKey(shown[1]!.key, shown[3]!.row.key))
    expect(new Set(shown.map(entry => entry.key)).size).toBe(shown.length)
  })

  it('starts every key with what the rows stand under, so the key is the tile’s path and the row’s own', () => {
    const under = tileRowKey(['shop'])
    const shown = flattenRows(rows, undefined, { under })
    expect(shown[0]!.key).toBe(codeRowKey(['shop'], 'makes:website'))
    expect(shown[3]!.key).toBe(codeRowKey(['shop'], `part:${here}>page`, `part:${here}>part:0`))
    expect(shown.every(entry => entry.key.startsWith(`${under}${ROW_KEY_JOIN}`))).toBe(true)
  })

  it('folds a row the participant closed, and everything under it', () => {
    const closed = new Set([`part:${here}>page`])
    const shown = flattenRows(rows, openPolicy(new Set(), closed))
    expect(names(shown)).toEqual([
      'Website', 'Page!', 'Card!', '  details!', '  theme', '  map', '  plain', 'footer', 'notes.txt', 'old.shell.html',
    ])
    expect(shown[1]).toMatchObject({ hasChildren: true, open: false })
  })

  it('unfolds a row read on demand once its key is opened, with the rows read for it', () => {
    const opened = new Set(['makes:website'])
    const read = new Map([['makes:website', source]])
    const shown = flattenRows(makes, openPolicy(opened, new Set()), { children: key => read.get(key) })
    expect(names(shown)).toEqual([
      'Website', '  presentation/tiles', '    site-view.drone.ts', "      kind: 'visual:website:page'",
    ])
    expect(shown.map(entry => entry.open)).toEqual([true, true, true, false])
    expect(shown[3]!.key).toBe([
      'makes:website', 'folder:presentation/tiles', 'source:src/presentation/tiles/site-view.drone.ts', `line:${sig('a')}:5`,
    ].join(ROW_KEY_JOIN))
    // Not opened: the rows read for it are not shown.
    expect(flattenRows(makes, openPolicy(new Set(), new Set()), { children: key => read.get(key) })).toHaveLength(1)
  })

  it('shows an opened row whose rows have not arrived as open, with nothing under it yet', () => {
    const shown = flattenRows(makes, openPolicy(new Set(['makes:website']), new Set()))
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ hasChildren: true, open: true })
    const waiting = flattenRows(makes, () => true, {
      children: key => (key === 'makes:website' ? [noteRow('reading', 'Reading…')] : undefined),
    })
    expect(names(waiting)).toEqual(['Website', '  Reading…'])
    expect(waiting[1]!.row).toEqual({ key: 'reading', kind: 'note', name: 'Reading…', glyph: '' })
  })

  it('never calls a row with nothing under it open', () => {
    const shown = flattenRows([{ key: 'a', kind: 'file', name: 'a', glyph: 'description', children: [] }], () => true)
    expect(shown).toEqual([expect.objectContaining({ hasChildren: false, open: false })])
  })

  it('folds and unfolds by the set the policy reads: opened for a row read on demand, closed for the rest', () => {
    const opened = new Set<string>()
    const closed = new Set<string>()
    const page = partRows(composition, say)[0]!
    expect(toggleRowOpen('k1', makes[0]!, opened, closed)).toBe(true)
    expect([...opened]).toEqual(['k1'])
    expect(toggleRowOpen('k1', makes[0]!, opened, closed)).toBe(false)
    expect(toggleRowOpen('k2', page, opened, closed)).toBe(false)
    expect([[...opened], [...closed]]).toEqual([[], ['k2']])
    expect(toggleRowOpen('k2', page, opened, closed)).toBe(true)
    expect(closed.size).toBe(0)
    // What the toggle says is what the policy then answers.
    toggleRowOpen('k1', makes[0]!, opened, closed)
    toggleRowOpen('k2', page, opened, closed)
    const policy = openPolicy(opened, closed)
    expect([policy('k1', makes[0]!), policy('k2', page), policy('other', page), policy('other', makes[0]!)]).toEqual([true, false, true, false])
  })
})

describe('row keys — a tile’s path and a row’s own key, as one string', () => {
  it('keys a tile by its path, the hive by none', () => {
    expect(tileRowKey([])).toBe('tile:/')
    expect(tileRowKey(['hall', 'place'])).toBe('tile:/hall/place')
  })

  it('joins a row’s keys under its tile, the same way every time', () => {
    expect(joinRowKey('', 'makes:website')).toBe('makes:website')
    expect(joinRowKey('tile:/a', 'makes:website')).toBe(`tile:/a${ROW_KEY_JOIN}makes:website`)
    expect(codeRowKey(['a'])).toBe(tileRowKey(['a']))
    expect(codeRowKey(['a'], 'x', 'y')).toBe(joinRowKey(joinRowKey(tileRowKey(['a']), 'x'), 'y'))
    // A tile's own name cannot pass for a row under another tile.
    expect(codeRowKey(['a', 'b'])).not.toBe(codeRowKey(['a'], 'b'))
  })
})

// ── the code written into a page ───────────────────────────────────────

import { pageBlockRows, withRowsUnder } from './cube-code-rows.js'

describe('pageBlockRows — the code written into a page', () => {
  const rows = pageBlockRows('a'.repeat(64), [
    { path: 'src/page/markup.html', kind: 'markup', bytes: 120 },
    { path: 'src/page/style-1.css', kind: 'style', bytes: 64 },
    { path: 'src/page/script-2.js', kind: 'script', bytes: 31 },
  ])

  it('names each block as the hive reads it, sized in bytes, in the page’s own order', () => {
    expect(rows.map(row => [row.name, row.kind, row.size, row.path])).toEqual([
      ['markup.html', 'shell', 120, 'src/page/markup.html'],
      ['style-1.css', 'style', 64, 'src/page/style-1.css'],
      ['script-2.js', 'script', 31, 'src/page/script-2.js'],
    ])
  })

  it('keys a block by its path, so it keeps its place across a rebuild', () => {
    expect(rows.map(row => row.key)).toEqual(['inline:src/page/markup.html', 'inline:src/page/style-1.css', 'inline:src/page/script-2.js'])
    expect(new Set(rows.map(row => row.key)).size).toBe(rows.length)
  })

  it('opens the page the block is written in', () => {
    for (const row of rows) expect(row.opens).toEqual({ kind: 'resource', sig: 'a'.repeat(64), name: row.path })
  })

  it('wears the glyph of its kind, never an empty one', () => {
    for (const row of rows) expect(row.glyph).not.toBe('')
  })
})

describe('withRowsUnder — hung after what the row already holds', () => {
  const page = { key: 'page', kind: 'page' as const, name: 'Page', glyph: 'web', children: [{ key: 'shell', kind: 'shell' as const, name: 'page.shell.html', glyph: 'description' }] }
  const file = { key: 'file:notes.md', kind: 'file' as const, name: 'notes.md', glyph: 'description' }
  const inline = pageBlockRows('b'.repeat(64), [{ path: 'src/page/script-1.js', kind: 'script', bytes: 9 }])

  it('adds under the named row only, after its own children', () => {
    const out = withRowsUnder([page, file], 'page', inline)
    expect(out[0]!.children!.map(row => row.key)).toEqual(['shell', 'inline:src/page/script-1.js'])
    expect(out[1]).toBe(file)
  })

  it('changes nothing when there is nothing to add, and never the list it was given', () => {
    const given = [page, file]
    const out = withRowsUnder(given, 'page', [])
    expect(out).toEqual(given)
    expect(out).not.toBe(given)
    expect(page.children).toHaveLength(1)
  })
})
