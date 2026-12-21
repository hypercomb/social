// revolucionstyle.com/decor/kit/settings/decor-settings.spec.ts
//
// W1-29: an artifact tile carries its own version. Held here, against a small
// hive of tiles whose traits resolve by core's own rule (resolveTrait,
// traitFiller):
//
//   - the same artifact on two tiles shows two versions;
//   - a field carrying code is refused, from a keep and from a document
//     someone else wrote, and nothing it carries runs;
//   - the document is found through the trait's filler, is typed fields
//     only, and is never written over when it cannot be read;
//   - nothing throws, and no tile is ever made by keeping;
//   - W2-00 (D-38): the code a tile runs is named, renamed and taken off by
//     `name`, a commit like a keep, a signature or nothing.

import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  TRAITS_IOC_KEY, resolveTrait, traitFiller,
  type TraitCandidate, type TraitFill, type TraitResolution, type TraitSpec,
} from '@hypercomb/core'
import { fragmentProblems, paths, shippedLocales } from '../../../journal/words/assemble-words.mjs'
import { LOOK } from '../../look/journal-look.js'
import { DECOR_CONTRACT_VERSION, DECOR_SETTINGS_SLOT, type DecorArtifact, type DecorPropsSchema } from '../decor.js'
import {
  DOCUMENT_LIMIT, DecorSettings, decorSettingsSaying, readSettingsDocument, settingsDocumentText,
  type DecorSettingsServices,
} from './decor-settings.js'

const here = dirname(fileURLToPath(import.meta.url))
const FRAGMENT = JSON.parse(readFileSync(join(here, 'words', 'words.json'), 'utf8')) as Record<string, Record<string, string>>

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')

/** A blob's words, the way the module reads them (the test DOM's blobs have
 *  no `text`). */
const textOf = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result ?? ''))
  reader.onerror = () => reject(reader.error)
  reader.readAsText(blob)
})

// ── an artifact with one field of every kind ──────────────────────────

const PEN_SCHEMA = {
  ink: { kind: 'colour', default: LOOK.inkLoud },
  nib: { kind: 'choice', default: 'medium', options: ['fine', 'medium', 'broad'] },
  size: { kind: 'number', default: 1, min: 0.5, max: 2 },
  inscription: { kind: 'text', default: '', max: 40 },
  capped: { kind: 'flag', default: true },
  picture: { kind: 'signature', default: '' },
} as const satisfies DecorPropsSchema

const PEN: DecorArtifact<typeof PEN_SCHEMA> = {
  name: 'pen',
  label: 'pen',
  role: 'tool',
  schema: PEN_SCHEMA,
  make: () => { throw new Error('never made here') },
}

const DEFAULTS = { ink: LOOK.inkLoud, nib: 'medium', size: 1, inscription: '', capped: true, picture: '' }

// ── a small hive ──────────────────────────────────────────────────────

const pathOf = (segments: readonly string[]): string => '/' + segments.join('/')

type Layer = Record<string, unknown>

/** A hive that commits as the real one does: LEAF-ONLY
 *  (history/layer-committer.drone.ts). Each route has its own bag, whose head
 *  is a layer signature; making a tile is the parent's own commit listing the
 *  child's first signature in its `children`, and changing the tile later
 *  moves only the tile's head, so the parent's listing is a hint that lags.
 *  The children a trait resolves from are that listing (core level-roster).
 *  A bag can answer cold, and bytes can be missing. The journal view declares
 *  `pen` and `cigar` with their own versions, as the journal does, unless a
 *  case says otherwise. Traits resolve by core's rule. */
class Hive {
  /** Each route's own bag head (a layer signature). */
  readonly heads = new Map<string, string>()
  readonly layers = new Map<string, Layer>()
  /** Every layer's name by signature, the way a children manifest keeps it,
   *  so a child is listed by name even when its bytes are not here. */
  readonly names = new Map<string, string>()
  readonly resources = new Map<string, Blob>()
  readonly fills = new Map<string, TraitFill[]>()
  readonly commits: { route: string; layer: Layer }[] = []
  readonly asked: string[] = []
  /** Bags whose read says nothing yet (cold). */
  readonly cold = new Set<string>()
  specs: TraitSpec[] = [{ word: 'pen', own: true }, { word: 'cigar', own: true }]

  /** Make a tile: its first layer, and its parent's commit listing it. */
  tile(...segments: string[]): string {
    const sig = this.hold(segments, { name: segments.at(-1) ?? '' })
    this.list(segments.slice(0, -1), sig)
    return sig
  }

  /** A commit at one route, and only there. */
  hold(segments: readonly string[], layer: Layer): string {
    const sig = this.sign(layer)
    this.heads.set(pathOf(segments), sig)
    return sig
  }

  /** The parent's own commit, listing a child signature. */
  list(parent: readonly string[], child: string): void {
    const held = this.layerAt(parent) ?? { name: parent.at(-1) ?? '' }
    const children = Array.isArray(held['children']) ? held['children'] as string[] : []
    this.hold(parent, { ...held, children: [...children, child] })
  }

  sign(layer: Layer): string {
    const sig = sha(JSON.stringify(layer))
    this.layers.set(sig, layer)
    this.names.set(sig, String(layer['name'] ?? ''))
    return sig
  }

  sigAt(segments: readonly string[]): string { return this.heads.get(pathOf(segments)) ?? '' }
  layerAt(segments: readonly string[]): Layer | undefined { return this.layers.get(this.sigAt(segments)) }
  listed(parent: readonly string[]): string[] { return (this.layerAt(parent)?.['children'] as string[] | undefined) ?? [] }

  /** Put a document on a tile by hand, as another participant's hive would. */
  async lay(segments: readonly string[], text: string): Promise<string> {
    const sig = await this.services.store()!.putResource(new Blob([text]))
    this.hold(segments, { ...this.layerAt(segments), [DECOR_SETTINGS_SLOT]: [sig] })
    return sig
  }

  /** The children a trait resolves from: the parent's listing. */
  children(at: readonly string[]) {
    return this.listed(at).map(sig => {
      const name = this.names.get(sig) ?? ''
      return { name, sig, segments: [...at, name] }
    })
  }

  /** Every tile in the hive named the word, outside the tile itself. */
  offers(word: string, at: readonly string[]): TraitCandidate[] {
    const inside = pathOf(at) + '/'
    return [...this.heads].filter(([path]) => path.split('/').at(-1) === word && !path.startsWith(inside))
      .map(([path, sig]) => ({ sig, route: path.slice(1).split('/') }))
  }

  resolve(at: readonly string[]): TraitResolution[] {
    return this.specs.map(spec => resolveTrait(spec, {
      fills: this.fills.get(pathOf(at)) ?? [], children: this.children(at), hive: this.offers(spec.word, at),
    }))
  }

  readonly services: DecorSettingsServices = {
    traits: () => ({
      resolveAt: async at => {
        this.asked.push(`resolveAt ${pathOf(at)}`)
        return this.resolve(at)
      },
    }),
    history: () => ({
      getLayerBySig: async sig => this.layers.get(sig) ?? null,
      sign: async lineage => pathOf(lineage.explorerSegments()),
      // The bag's own head only. A head whose bytes are missing is cold.
      currentLayerAt: async (location, stats) => {
        const head = this.heads.get(location)
        const layer = head ? this.layers.get(head) : undefined
        if (this.cold.has(location) || (head && !layer)) { if (stats) stats.cold = true; return null }
        return layer ?? null
      },
    }),
    store: () => ({
      getResource: async sig => this.resources.get(sig) ?? null,
      putResource: async blob => {
        const sig = sha(await textOf(blob))
        this.resources.set(sig, blob)
        return sig
      },
    }),
    committer: () => ({
      // Leaf-only: the slots over the tile's head (or, for a tile never
      // committed into, over what its parent carries), and only its head moves.
      update: async (segments, layer, nameSlots) => {
        expect(nameSlots?.size ?? 0).toBe(0)
        const { name, ...slots } = layer
        const carried = this.listed(segments.slice(0, -1)).map(sig => this.layers.get(sig)).find(l => l?.['name'] === name)
        const next = { ...(this.layerAt(segments) ?? carried), name, ...slots }
        this.commits.push({ route: pathOf(segments), layer: next })
        return this.hold(segments, next)
      },
    }),
  }

  /** The document a tile's own head names now. */
  async documentAt(segments: readonly string[]): Promise<unknown> {
    const held = this.layerAt(segments)?.[DECOR_SETTINGS_SLOT]
    if (!Array.isArray(held)) return undefined
    return JSON.parse(await textOf(this.resources.get(held.at(-1) as string)!))
  }
}

/** Two journals, each with a pen of its own. */
const twoJournals = (): Hive => {
  const hive = new Hive()
  hive.tile('a'); hive.tile('a', 'pen')
  hive.tile('b'); hive.tile('b', 'pen')
  return hive
}

// ── the cases ─────────────────────────────────────────────────────────

describe('an artifact tile carries its own version', () => {
  it('the same artifact on two tiles shows two versions', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    const journalA = hive.sigAt(['a'])

    const a = await settings.keep(['a'], PEN, { ink: LOOK.ground, nib: 'fine' })
    const b = await settings.keep(['b'], PEN, { nib: 'broad', inscription: 'for the long evenings' })
    expect(a).toMatchObject({ kept: true, refused: [], tile: ['a', 'pen'] })
    expect(b).toMatchObject({ kept: true, refused: [], tile: ['b', 'pen'] })
    expect(a.signature).not.toBe(b.signature)

    const onA = await settings.read(['a'], PEN)
    const onB = await settings.read(['b'], PEN)
    expect(onA).toEqual({ has: true, refused: [], props: { ...DEFAULTS, ink: LOOK.ground, nib: 'fine' } })
    expect(onB).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'broad', inscription: 'for the long evenings' } })

    // Each version is on its own tile, as a signature in the settings slot,
    // and nothing else on either journal was touched.
    expect(hive.commits.map(c => c.route)).toEqual(['/a/pen', '/b/pen'])
    expect(hive.layerAt(['a', 'pen'])?.[DECOR_SETTINGS_SLOT]).toEqual([a.signature])
    expect(hive.layerAt(['b', 'pen'])?.[DECOR_SETTINGS_SLOT]).toEqual([b.signature])
    expect(hive.sigAt(['a'])).toBe(journalA)
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { ink: LOOK.ground, nib: 'fine' } })

    // A third journal with a pen that was never set shows the pen as it comes.
    hive.tile('c'); hive.tile('c', 'pen')
    expect(await settings.read(['c'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
  })

  it('is read through the trait filler of the tile stood on', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await settings.read(['a'], PEN)
    // One resolution of the tile stood on; its filler for the word is core's
    // traitFiller over it, which is what fillerAt answers.
    expect(hive.asked).toEqual(['resolveAt /a'])
    const pen = hive.resolve(['a']).find(r => r.word === 'pen')!
    expect(pen).toMatchObject({ rung: 'child', route: ['a', 'pen'] })
    expect(traitFiller(pen)).toBe(hive.sigAt(['a', 'pen']))
  })

  it('reads the filler\'s own head, not its parent\'s hint: two keeps, then the journal, and both stand', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    const first = hive.sigAt(['a', 'pen'])
    expect((await settings.keep(['a'], PEN, { ink: LOOK.ground })).kept).toBe(true)
    expect((await settings.keep(['a'], PEN, { size: 1.5 })).kept).toBe(true)
    // The journal still lists the pen it was made with: commits are leaf-only.
    expect(hive.listed(['a'])).toEqual([first])
    expect(hive.sigAt(['a', 'pen'])).not.toBe(first)
    // Read from the journal, the pen's own head stands, with both fields.
    expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [], props: { ...DEFAULTS, ink: LOOK.ground, size: 1.5 } })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { ink: LOOK.ground, size: 1.5 } })
  })

  it('a field carrying code is refused, and nothing it carries runs', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    let ran = 0
    const code = () => { ran++; return LOOK.ground }
    const given = {
      ink: code,
      nib: { toString: () => { ran++; return 'fine' } },
      size: '1 + 1',
      inscription: ['a', 'list'],
      capped: 'true',
      picture: 'javascript:alert(1)',
      onload: 'alert(1)',
    }
    const kept = await settings.keep(['a'], PEN, given)
    expect(kept.kept).toBe(false)
    expect(kept.why).toBe('refused')
    expect(kept.props).toEqual(DEFAULTS)
    expect(Object.fromEntries(kept.refused.map(r => [r.field, r.why]))).toEqual({
      ink: 'kind', nib: 'kind', size: 'kind', inscription: 'kind', capped: 'kind', picture: 'shape', onload: 'unknown',
    })
    expect(ran).toBe(0)
    expect(hive.commits).toEqual([])
    expect(await settings.read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })

    // Beside a field that is taken, the ones carrying code are still refused,
    // and only the typed value is kept.
    const mixed = await settings.keep(['a'], PEN, { nib: 'fine', ink: code })
    expect(mixed).toMatchObject({ kept: true, refused: [{ field: 'ink', why: 'kind' }] })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { nib: 'fine' } })
    expect(ran).toBe(0)

    // A whole thing that is not a record of fields is refused as a document.
    expect((await settings.keep(['a'], PEN, code)).refused).toEqual([{ field: '', why: 'document' }])
    expect(ran).toBe(0)
  })

  it('a document someone else wrote is read as data: code in it is refused and nothing is polluted', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await hive.lay(['a', 'pen'], '{"version":2,"artifact":"pen","props":{"nib":"broad","ink":{"$code":"alert(1)"},'
      + '"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"onload":"alert(1)","size":"2"}}')
    const read = await settings.read(['a'], PEN)
    expect(read.has).toBe(true)
    expect(read.props).toEqual({ ...DEFAULTS, nib: 'broad' })
    expect(Object.fromEntries(read.refused.map(r => [r.field, r.why]))).toEqual({
      ink: 'kind', ['__proto__']: 'unknown', constructor: 'unknown', onload: 'unknown', size: 'kind',
    })
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined()
    expect(Object.getPrototypeOf(read.props)).toBe(Object.prototype)

    // Keeping over it carries forward only what was taken.
    await settings.keep(['a'], PEN, { size: 1.5 })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { nib: 'broad', size: 1.5 } })
  })

  it('words that look like code in a text field stay words: taken as typed, never run or read as markup', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    const words = '<img src=x onerror=alert(1)>'
    await settings.keep(['a'], PEN, { inscription: words })
    expect((await settings.read(['a'], PEN)).props.inscription).toBe(words)
    // Control characters are not words.
    expect((await settings.keep(['a'], PEN, { inscription: 'one\u0000two' })).refused).toEqual([{ field: 'inscription', why: 'shape' }])
  })

  it('keeps over what the tile holds, one keep at a time, and leaves every version in the history', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    // Not awaited between: the second lands over the first.
    const first = settings.keep(['a'], PEN, { ink: LOOK.ground })
    const second = settings.keep(['a'], PEN, { size: 2 })
    const [one, two] = await Promise.all([first, second])
    expect(one.kept && two.kept).toBe(true)
    expect((await settings.read(['a'], PEN)).props).toEqual({ ...DEFAULTS, ink: LOOK.ground, size: 2 })
    // Both documents are still held; the tile's history names each.
    expect(hive.resources.has(one.signature!)).toBe(true)
    expect(hive.commits.map(c => c.layer[DECOR_SETTINGS_SLOT])).toEqual([[one.signature], [two.signature]])
  })

  it('keeping what is already kept commits nothing', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await settings.keep(['a'], PEN, { nib: 'fine', size: 1.5 })
    const again = await settings.keep(['a'], PEN, { size: 1.5, nib: 'fine' })
    expect(again).toMatchObject({ kept: false, why: 'unchanged' })
    expect(hive.commits).toHaveLength(1)
  })

  it('the same settings always make the same document', () => {
    expect(settingsDocumentText('pen', { nib: 'fine', size: 2 })).toBe(settingsDocumentText('pen', { size: 2, nib: 'fine' }))
  })

  it('no tile is ever made by keeping: with nothing filling the word, the defaults stand', async () => {
    const hive = new Hive()
    hive.tile('a')
    const settings = new DecorSettings(hive.services)
    expect(await settings.read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
    expect(await settings.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'no-tile', props: DEFAULTS })
    expect(hive.commits).toEqual([])
    expect(hive.heads.has('/a/pen')).toBe(false)
  })

  it('on the artifact\'s own tile, that tile is the one read and kept', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    expect(await settings.keep(['a', 'pen'], PEN, { nib: 'broad' })).toMatchObject({ kept: true, tile: ['a', 'pen'] })
    expect((await settings.read(['a', 'pen'], PEN)).props.nib).toBe('broad')
    expect((await settings.read(['a'], PEN)).props.nib).toBe('broad')
  })

  it('a chosen filler is read; with no place to commit to, keeping says so', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await settings.keep(['b'], PEN, { nib: 'broad' })
    hive.tile('c')
    hive.fills.set('/c', [{ word: 'pen', sig: hive.sigAt(['b', 'pen']) }])
    expect((await settings.read(['c'], PEN)).props.nib).toBe('broad')
    expect(await settings.keep(['c'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'elsewhere' })
  })

  it('a document for another artifact is not this one\'s', async () => {
    const hive = twoJournals()
    await hive.lay(['a', 'pen'], settingsDocumentText('cigar', { nib: 'fine' }))
    expect(await new DecorSettings(hive.services).read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
  })

  it('what cannot be read is never written over', async () => {
    for (const text of ['not json', '[1,2]', '{"version":"2","artifact":"pen","props":{}}', '{"version":2,"artifact":"pen","props":"nib=fine"}', ' '.repeat(DOCUMENT_LIMIT + 1)]) {
      const hive = twoJournals()
      const settings = new DecorSettings(hive.services)
      await hive.lay(['a', 'pen'], text)
      expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [{ field: '', why: 'document' }], props: DEFAULTS })
      expect(await settings.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable' })
      expect(hive.commits).toEqual([])
    }
    // Bytes this hive does not hold.
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    hive.hold(['a', 'pen'], { ...hive.layerAt(['a', 'pen']), [DECOR_SETTINGS_SLOT]: [sha('elsewhere')] })
    expect(await settings.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable' })
    expect(hive.commits).toEqual([])
  })

  it('a tile whose layer is not here is unreadable, and keeping never writes over it', async () => {
    // The pen's own bag is cold: its head may be newer than the journal's
    // hint, so keeping does not merge over the hint; reading may show it.
    {
      const hive = new Hive()
      hive.tile('a'); hive.tile('a', 'pen')
      const settings = new DecorSettings(hive.services)
      await settings.keep(['a'], PEN, { nib: 'fine' })
      hive.commits.length = 0
      hive.cold.add('/a/pen')
      expect(await settings.keep(['a'], PEN, { size: 2 })).toMatchObject({ kept: false, why: 'unreadable', tile: ['a', 'pen'] })
      expect(await settings.read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
      expect(hive.commits).toEqual([])
    }
    // A child-rung filler whose layer bytes are missing: the head's and the
    // hint's alike. A known signature with no bytes is unreadable, not empty.
    {
      const hive = new Hive()
      hive.tile('a'); const pen = hive.tile('a', 'pen')
      hive.layers.delete(pen)
      const settings = new DecorSettings(hive.services)
      expect(await settings.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable', tile: ['a', 'pen'] })
      expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [{ field: '', why: 'document' }], props: DEFAULTS })
      // With no head of its own either, the journal lists a pen whose bytes
      // are not here: still unreadable.
      hive.heads.delete('/a/pen')
      expect(await settings.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable' })
      expect(await settings.keep(['a', 'pen'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable' })
      expect(hive.commits).toEqual([])
    }
    // Standing on the pen whose own bag is cold.
    {
      const hive = twoJournals()
      hive.cold.add('/a/pen')
      const settings = new DecorSettings(hive.services)
      expect(await settings.keep(['a', 'pen'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unreadable', tile: ['a', 'pen'] })
      expect(hive.commits).toEqual([])
    }
  })

  it('a tile never committed into is read and kept from what its parent carries', async () => {
    const hive = new Hive()
    hive.tile('a')
    const document = await hive.services.store()!.putResource(new Blob([settingsDocumentText('pen', { nib: 'broad', inscription: 'carried' })]))
    // Pasted or adopted: the journal carries the pen's layer; the pen has no
    // bag of its own, so its own read answers an authoritative null.
    hive.list(['a'], hive.sign({ name: 'pen', [DECOR_SETTINGS_SLOT]: [document] }))
    expect(hive.heads.has('/a/pen')).toBe(false)
    const settings = new DecorSettings(hive.services)
    const carried = { ...DEFAULTS, nib: 'broad', inscription: 'carried' }
    expect(await settings.read(['a', 'pen'], PEN)).toEqual({ has: true, refused: [], props: carried })
    expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [], props: carried })
    // Kept over the carried document, which is not lost.
    expect(await settings.keep(['a', 'pen'], PEN, { size: 2 })).toMatchObject({ kept: true, tile: ['a', 'pen'] })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { inscription: 'carried', nib: 'broad', size: 2 } })
    expect((await settings.read(['a'], PEN)).props).toEqual({ ...carried, size: 2 })
  })

  it('a filler elsewhere in the hive is read, and never kept from this journal', async () => {
    const hive = new Hive()
    hive.specs = [{ word: 'pen', own: false }]
    hive.tile('b'); hive.tile('b', 'pen'); hive.tile('d')
    const settings = new DecorSettings(hive.services)
    // Kept on b, whose own child it is.
    expect((await settings.keep(['b'], PEN, { nib: 'broad' })).kept).toBe(true)
    hive.commits.length = 0
    // From d, the one pen in the hive fills the word: read, never written.
    expect(hive.resolve(['d'])[0]).toMatchObject({ rung: 'hive', route: ['b', 'pen'] })
    expect((await settings.read(['d'], PEN)).props).toEqual({ ...DEFAULTS, nib: 'broad' })
    expect(await settings.keep(['d'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'elsewhere', props: { ...DEFAULTS, nib: 'broad' } })
    expect(hive.commits).toEqual([])
    expect((await settings.read(['b'], PEN)).props.nib).toBe('broad')

    // Two pens in the hive: several offered, none chosen.
    hive.tile('a'); hive.tile('a', 'pen')
    expect(hive.resolve(['d'])[0]).toMatchObject({ rung: 'choose' })
    expect(await settings.read(['d'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
    expect(await settings.keep(['d'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'no-tile', props: DEFAULTS })
    expect(hive.commits).toEqual([])
  })

  it('never throws: with no services, or services that fail, the defaults stand', async () => {
    const none = new DecorSettings({ traits: () => undefined, history: () => undefined, store: () => undefined, committer: () => undefined })
    expect(await none.read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
    expect(await none.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unavailable' })

    const hive = twoJournals()
    const failing = new DecorSettings({
      ...hive.services,
      committer: () => ({ update: async () => { throw new Error('refused') } }),
    })
    expect(await failing.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'failed', props: DEFAULTS })
    const broken = new DecorSettings({ ...hive.services, traits: () => { throw new Error('gone') } })
    expect(await broken.read(['a'], PEN)).toEqual({ has: false, refused: [], props: DEFAULTS })
    expect(await broken.keep(['a'], PEN, { nib: 'fine' })).toMatchObject({ kept: false, why: 'unavailable' })
  })

  it('asks the hive\'s own services by key when none are handed to it', async () => {
    const hive = twoJournals()
    const keys: Record<string, unknown> = {
      [TRAITS_IOC_KEY]: hive.services.traits(),
      '@diamondcoreprocessor.com/HistoryService': hive.services.history(),
      '@hypercomb.social/Store': hive.services.store(),
      '@diamondcoreprocessor.com/LayerCommitter': hive.services.committer(),
    }
    const held = (globalThis as { ioc?: unknown }).ioc
    ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => keys[key] }
    try {
      const settings = new DecorSettings()
      expect((await settings.keep(['a'], PEN, { nib: 'fine' })).kept).toBe(true)
      expect((await settings.read(['a'], PEN)).props.nib).toBe('fine')
    } finally {
      (globalThis as { ioc?: unknown }).ioc = held
    }
  })

  it('reads a document by itself, without a hive', () => {
    const { mine, read, taken } = readSettingsDocument(settingsDocumentText('pen', { size: 9, nib: 'fine' }), PEN)
    expect(mine).toBe(true)
    expect(taken).toEqual({ nib: 'fine' })
    expect(read.refused).toEqual([{ field: 'size', why: 'range' }])
  })
})

// ── D-38: the module the tile runs ────────────────────────────────────
//
// A trait is replaced by swapping the tile's code (contract version 3,
// kit/decor.ts `DecorSettingsDocument.module`). The document names the
// module by signature; the reader answers it or refuses it, and never brings
// or runs it.

/** A module's signature, made here so no scan takes it for a real one. */
const MODULE = sha('the pen, as someone else carved it')

/** A document's text, written by hand as another hive would write it. */
const documentWith = (module: unknown, props: Record<string, unknown> = { nib: 'broad' }): string =>
  JSON.stringify({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module, props })

describe('the module a tile runs (D-38)', () => {
  it('a document that names a module by signature is read with it, and its props stand', () => {
    const { mine, read, taken } = readSettingsDocument(documentWith(MODULE), PEN)
    expect(mine).toBe(true)
    expect(read).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'broad' }, module: MODULE })
    expect(taken).toEqual({ nib: 'broad' })
  })

  it.each([
    ['words that are no signature', 'pen-v2', 'shape'],
    ['a signature in capitals', MODULE.toUpperCase(), 'shape'],
    ['a signature cut short', MODULE.slice(1), 'shape'],
    ['an address to code', 'https://example.invalid/pen.js', 'shape'],
    ['empty words', '', 'shape'],
    ['code', { $code: 'alert(1)' }, 'kind'],
    ['a list', [MODULE], 'kind'],
    ['a number', 7, 'kind'],
    ['nothing at all', null, 'kind'],
  ])('a module that is %s is refused, and the props still stand', (_what, module, why) => {
    const { mine, read, taken } = readSettingsDocument(documentWith(module), PEN)
    expect(mine).toBe(true)
    expect(read.has).toBe(true)
    expect(read.refused).toEqual([{ field: 'module', why }])
    expect(read.props).toEqual({ ...DEFAULTS, nib: 'broad' })
    expect(read).not.toHaveProperty('module')
    expect(taken).toEqual({ nib: 'broad' })
  })

  it('a document that names none reads as it always did', () => {
    const text = settingsDocumentText('pen', { nib: 'broad' })
    expect(JSON.parse(text)).not.toHaveProperty('module')
    const { read } = readSettingsDocument(text, PEN)
    expect(read).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'broad' } })
    expect(read).not.toHaveProperty('module')
    // A refused field beside a refused module: each is said once.
    expect(readSettingsDocument(documentWith('pen-v2', { size: 9, nib: 'fine' }), PEN).read.refused)
      .toEqual([{ field: 'size', why: 'range' }, { field: 'module', why: 'shape' }])
  })

  it('the writer writes a module only as a signature, and the same bytes as before when there is none', () => {
    expect(JSON.parse(settingsDocumentText('pen', { nib: 'fine' }, MODULE)))
      .toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: MODULE, props: { nib: 'fine' } })
    expect(settingsDocumentText('pen', { nib: 'fine' }, 'pen-v2')).toBe(settingsDocumentText('pen', { nib: 'fine' }))
    expect(settingsDocumentText('pen', { nib: 'fine' }, undefined)).toBe(settingsDocumentText('pen', { nib: 'fine' }))
    // What it writes, the reader reads back whole.
    expect(readSettingsDocument(settingsDocumentText('pen', { nib: 'fine' }, MODULE), PEN).read.module).toBe(MODULE)
  })

  it('is read through the tile, never brought: the module\'s bytes are not asked for', async () => {
    const hive = twoJournals()
    const fetched: string[] = []
    const store = hive.services.store()!
    const settings = new DecorSettings({
      ...hive.services,
      store: () => ({ ...store, getResource: async sig => { fetched.push(sig); return store.getResource(sig) } }),
    })
    // The module's bytes are even here, and are still not read.
    const module = await store.putResource(new Blob(['export default { name: "pen" }']))
    const document = await hive.lay(['a', 'pen'], documentWith(module))
    expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'broad' }, module })
    expect(fetched).toEqual([document])
    // Another journal's pen names none.
    expect(await settings.read(['b'], PEN)).not.toHaveProperty('module')
  })

  it('a keep carries the module the tile runs, so changing a field never swaps the code back', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await hive.lay(['a', 'pen'], documentWith(MODULE))
    const kept = await settings.keep(['a'], PEN, { size: 1.5 })
    expect(kept).toMatchObject({ kept: true, refused: [] })
    expect(await hive.documentAt(['a', 'pen']))
      .toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: MODULE, props: { nib: 'broad', size: 1.5 } })
    expect((await settings.read(['a'], PEN)).module).toBe(MODULE)
    // Keeping what is already kept still commits nothing.
    expect(await settings.keep(['a'], PEN, { size: 1.5 })).toMatchObject({ kept: false, why: 'unchanged' })
  })

  it('a keep does not carry a module the reader refused; the document that named it stays in the history', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    const before = await hive.lay(['a', 'pen'], documentWith('pen-v2'))
    expect(await settings.keep(['a'], PEN, { size: 1.5 })).toMatchObject({ kept: true })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { nib: 'broad', size: 1.5 } })
    expect(hive.resources.has(before)).toBe(true)
  })
})

// ── W2-00: swapping the code on the tile ──────────────────────────────

describe('swapping the code a tile runs (name)', () => {
  const ANOTHER = sha('the pen, carved again')

  it('names a module on the tile: a new document and a commit, the tile\'s fields carried', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await settings.keep(['a'], PEN, { nib: 'fine', size: 1.5 })
    const named = await settings.name(['a'], PEN, MODULE)
    expect(named).toMatchObject({ kept: true, refused: [], tile: ['a', 'pen'], props: { ...DEFAULTS, nib: 'fine', size: 1.5 } })
    expect(await hive.documentAt(['a', 'pen']))
      .toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: MODULE, props: { nib: 'fine', size: 1.5 } })
    expect(hive.layerAt(['a', 'pen'])?.[DECOR_SETTINGS_SLOT]).toEqual([named.signature])
    expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'fine', size: 1.5 }, module: MODULE })
    // Only the tile that fills the word was written; the other journal's pen
    // names nothing.
    expect(hive.commits.map(c => c.route)).toEqual(['/a/pen', '/a/pen'])
    expect(await settings.read(['b'], PEN)).not.toHaveProperty('module')
  })

  it('a tile with no settings yet is given a document that names the module and nothing else', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    expect(await settings.name(['a'], PEN, MODULE)).toMatchObject({ kept: true, props: DEFAULTS })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: MODULE, props: {} })
  })

  it('renames it (a new version is a new signature), and taking it off brings the package\'s artifact back; every version stays', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await hive.lay(['a', 'pen'], documentWith(MODULE))
    const renamed = await settings.name(['a'], PEN, ANOTHER)
    expect(renamed).toMatchObject({ kept: true })
    expect((await settings.read(['a'], PEN)).module).toBe(ANOTHER)
    const removed = await settings.name(['a'], PEN, null)
    expect(removed).toMatchObject({ kept: true })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { nib: 'broad' } })
    expect(await settings.read(['a'], PEN)).toEqual({ has: true, refused: [], props: { ...DEFAULTS, nib: 'broad' } })
    // Each was its own document, and every one is still held.
    expect(new Set([renamed.signature, removed.signature]).size).toBe(2)
    expect(hive.resources.has(renamed.signature!)).toBe(true)
  })

  it('naming what the tile already names commits nothing', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await hive.lay(['a', 'pen'], documentWith(MODULE))
    expect(await settings.name(['a'], PEN, MODULE)).toMatchObject({ kept: false, why: 'unchanged', refused: [] })
    // No module on a tile that names none, with a document or without one.
    expect(await settings.name(['b'], PEN, null)).toMatchObject({ kept: false, why: 'unchanged' })
    await settings.keep(['b'], PEN, { nib: 'fine' })
    expect(await settings.name(['b'], PEN, null)).toMatchObject({ kept: false, why: 'unchanged' })
    expect(hive.commits.map(c => c.route)).toEqual(['/b/pen'])
  })

  it.each([
    ['words that are no signature', 'pen-v2', 'shape'],
    ['a signature in capitals', MODULE.toUpperCase(), 'shape'],
    ['an address to code', 'https://example.invalid/pen.js', 'shape'],
    ['empty words', '', 'shape'],
    ['code', { $code: 'alert(1)' }, 'kind'],
    ['a number', 7, 'kind'],
  ])('refuses %s, and nothing is read or written', async (_what, module, why) => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    const named = await settings.name(['a'], PEN, module as string)
    expect(named).toEqual({ kept: false, why: 'refused', refused: [{ field: 'module', why }], props: DEFAULTS })
    expect(hive.commits).toEqual([])
    expect(hive.asked).toEqual([])
    expect(decorSettingsSaying('pen', named)).toEqual({ key: 'journal.settings.refused', params: { word: 'pen', fields: 'module' } })
  })

  it('a document whose module the reader refused is written over when none is asked for', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    await hive.lay(['a', 'pen'], documentWith('pen-v2'))
    expect(await settings.name(['a'], PEN, null)).toMatchObject({ kept: true })
    expect(await hive.documentAt(['a', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', props: { nib: 'broad' } })
  })

  it('names only on this journal\'s own tile, never a cold one, and runs one at a time with keeps', async () => {
    const hive = twoJournals()
    const settings = new DecorSettings(hive.services)
    // No tile fills the word: none is made.
    hive.tile('c')
    expect(await settings.name(['c'], PEN, MODULE)).toMatchObject({ kept: false, why: 'no-tile' })
    // A filler elsewhere in the hive is read, never named from here.
    hive.specs = [{ word: 'pen', own: false }]
    expect(await settings.name(['c'], PEN, MODULE)).toMatchObject({ kept: false, why: 'elsewhere' })
    hive.specs = [{ word: 'pen', own: true }, { word: 'cigar', own: true }]
    // A cold bag is never written over.
    hive.cold.add('/a/pen')
    expect(await settings.name(['a'], PEN, MODULE)).toMatchObject({ kept: false, why: 'unreadable', tile: ['a', 'pen'] })
    hive.cold.clear()
    // A keep and a name asked together land in the order asked, each over the last.
    const [kept, named] = await Promise.all([settings.keep(['b'], PEN, { nib: 'fine' }), settings.name(['b'], PEN, MODULE)])
    expect(kept.kept && named.kept).toBe(true)
    expect(await hive.documentAt(['b', 'pen'])).toEqual({ version: DECOR_CONTRACT_VERSION, artifact: 'pen', module: MODULE, props: { nib: 'fine' } })
    expect(hive.commits.map(c => c.route)).toEqual(['/b/pen', '/b/pen'])
  })

  it('never throws: with no services, nothing is named', async () => {
    const settings = new DecorSettings({ traits: () => undefined, history: () => undefined, store: () => undefined, committer: () => undefined })
    expect(await settings.name(['a'], PEN, MODULE)).toMatchObject({ kept: false, why: 'unavailable' })
  })
})

describe('what the scene can say about a keep', () => {
  it('says each outcome by a key in this package\'s fragment, and nothing when there is nothing to say', () => {
    const english = FRAGMENT['en']!
    const said = [
      decorSettingsSaying('pen', { kept: true, refused: [{ field: 'onload', why: 'unknown' }] }),
      decorSettingsSaying('pen', { kept: false, why: 'refused', refused: [{ field: 'ink', why: 'kind' }] }),
      decorSettingsSaying('pen', { kept: false, why: 'no-tile', refused: [] }),
      decorSettingsSaying('pen', { kept: false, why: 'elsewhere', refused: [] }),
      decorSettingsSaying('pen', { kept: false, why: 'failed', refused: [] }),
      decorSettingsSaying('pen', { kept: false, why: 'refused', refused: [{ field: '', why: 'document' }] }),
    ]
    for (const saying of said) expect(english[saying!.key]).toBeTruthy()
    expect(said[0]).toEqual({ key: 'journal.settings.refused', params: { word: 'pen', fields: 'onload' } })
    expect(said[5]?.key).toBe('journal.settings.not-kept')
    expect(decorSettingsSaying('pen', { kept: true, refused: [] })).toBeNull()
    expect(decorSettingsSaying('pen', { kept: false, why: 'unchanged', refused: [] })).toBeNull()
  })

  it('the fragment is sound in every locale the shell ships', () => {
    expect(fragmentProblems(FRAGMENT, shippedLocales(paths.catalogs))).toEqual([])
    for (const locale of Object.keys(FRAGMENT)) {
      if (locale === 'en') continue
      for (const key of Object.keys(FRAGMENT['en']!)) expect(FRAGMENT[locale]![key]).not.toBe(FRAGMENT['en']![key])
    }
  })
})
