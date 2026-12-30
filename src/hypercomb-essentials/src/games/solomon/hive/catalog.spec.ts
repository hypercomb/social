// The catalog adapter: the game's parts by family, each row with its one
// description, where it came from, whether it is on and a live painter; and
// `partText`, the one text a part has wherever it is shown.
//
// The member and room readers belong to other lanes, so they are stood in
// for here by readers of a small JSON form, and the content reader by a fake
// that answers what it admitted; the catalog's own listing, sorting,
// switching and remembering are what is under test.

import { describe, expect, it, vi } from 'vitest'

vi.mock('../parts/content-members.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../parts/content-members.js')>()),
  readMember: (text: string) => {
    const [head, body] = text.split('\n')
    try { return { ok: true, meaning: head!.split(' ')[0], value: JSON.parse(body!) } } catch { return { ok: false, code: 'bad-text', line: 2 } }
  },
}))
vi.mock('../rooms/tower-format.js', () => ({
  readTowerRoom: (text: string, admitted: { foe(id: string): unknown }) => {
    const room = JSON.parse(text.split('\n')[1]!)
    if (room.foe && !admitted.foe(room.foe)) return { ok: false, code: 'unknown-foe', line: 2 }
    return { ok: true, room }
  },
}))

import { BUILT_IN_FOES, BUILT_IN_ITEMS } from '../parts/built-ins.js'
import { SolomonsKingdomPartsRegistry, type PartSupplier } from '../parts/parts-registry.js'
import type { PartsSwitch } from '../parts/parts-switch.js'
import type { SolomonsKingdomContent, SolomonsKingdomContentState, SolomonsKingdomMemberRow, SolomonsKingdomRefusalRow, SolomonsKingdomStanding } from './content-pools.js'
import { HELD_PART_TEXT, solomonsKingdomCatalog, partLook, partText, type CatalogPainters, type CatalogRow } from './catalog.js'
import { COMBAT_SKILLS } from '../rooms/room-format.js'

const member = (meaning: string, value: unknown): string => `${meaning} 1\n${JSON.stringify(value)}\nend\n`

const WORLD = member('solomon:tower-world', {
  id: 'mossway', name: 'Mossway Cellars', storey: 1, look: 'cellar', danger: 'roots', candle: 9000, tune: null,
  set: { id: 'set-mossway', name: 'Mosser’s set', pieces: [
    { id: 'moss-trowel', name: 'Moss trowel', look: 'trowel' },
    { id: 'moss-tin', name: 'Moss tin', look: 'tin' },
    { id: 'moss-twine', name: 'Moss twine', look: 'twine' },
  ], unlock: { kind: 'look', id: 'moss-green-hood' } },
})
const FOE = member('solomon:foe', { id: 'thorn-pod', name: 'Thorn pod', note: 'It rolls toward you.', behaviour: 'goblin', look: 'pod', speed: 1, wake: 0 })
const CHARM = member('solomon:item', { id: 'lucky-nail', name: 'Lucky nail', note: 'A spare ember at each room start.', look: 'nail', charm: { effect: 'ember-start', counter: 'crush', count: 10 } })
const OFFER = member('solomon:item', { id: 'offer-candle', name: 'Spare taper', note: 'One more life.', look: 'taper', offer: { effect: 'life', amount: 1, price: 8, unlockedBy: null } })
const TUNE = member('solomon:tune', { id: 'mossway-air', name: 'Mossway air', for: 'mossway', text: 'C D E' })
const ROOM = member('solomon:tower-room', { id: 'moss-1', name: 'Wet steps', world: 'mossway', role: 'pool', tier: 'a', rank: 1, candle: 9000, foe: 'thorn-pod', level: { name: 'Wet steps' }, route: [] })
const BOSS = member('solomon:tower-room', {
  id: 'moss-10', name: 'Root throne', world: 'mossway', role: 'boss', tier: null, rank: null, candle: 9000,
  level: { name: 'Root throne', tower: { boss: { word: 'taproot', hp: 8 } } }, route: [],
})
const LOST = member('solomon:tower-room', { id: 'moss-2', name: 'Lost', world: 'mossway', role: 'pool', tier: 'b', rank: 2, candle: 9000, foe: 'nobody', level: {}, route: [] })

const supplier = (name: string, standing: 'pack' | 'built-in', texts: readonly string[]): PartSupplier =>
  ({ name, label: name, path: null, standing, load: async () => texts })

/** A member's signature, as the catalog and this fake reader both give it: its id is enough here. */
const sigOf = (text: string): string => `sig:${JSON.parse(text.split('\n')[1]!).id}`
const sign = async (bytes: ArrayBuffer): Promise<string> => sigOf(new TextDecoder().decode(bytes))

/** One member the fake reader admitted: where it came from and who offered it. */
interface Admit { readonly text: string; readonly standing?: SolomonsKingdomStanding; readonly hosts?: readonly string[] }

/** What the content reader would answer for `members`, less what `parts` has off. */
function stateOf(members: readonly Admit[], parts: PartsSwitch, refused: readonly SolomonsKingdomRefusalRow[] = []): SolomonsKingdomContentState {
  const worlds: { sig: string; world: never }[] = [], rooms: { sig: string; room: never }[] = [], items: { sig: string; item: never }[] = []
  const foes: { sig: string; foe: never }[] = [], tunes: { sig: string; tune: never }[] = []
  const rows: SolomonsKingdomMemberRow[] = []
  for (const { text, standing = 'pack', hosts = [] } of members) {
    const meaning = text.split(' ')[0]!
    const value = JSON.parse(text.split('\n')[1]!)
    const sig = sigOf(text)
    const on = !parts.off(meaning).has(sig)
    rows.push({ meaning, sig, id: value.id, standing, supplier: standing === 'offered' ? null : 'mossway', hosts, on })
    if (!on) continue
    if (meaning === 'solomon:tower-world') worlds.push({ sig, world: value as never })
    if (meaning === 'solomon:tower-room') rooms.push({ sig, room: value as never })
    if (meaning === 'solomon:item') items.push({ sig, item: value as never })
    if (meaning === 'solomon:foe') foes.push({ sig, foe: value as never })
    if (meaning === 'solomon:tune') tunes.push({ sig, tune: value as never })
  }
  return { admitted: { worlds, rooms, items }, foes, tunes, rows, refused, network: 'none' }
}

type Stage = SolomonsKingdomContentState | Promise<SolomonsKingdomContentState>

/** A content reader that answers `answer()` at each gather: what this hive
 *  holds first, then what the hosts added. It keeps text only for the
 *  members it is told to (`keep`), as the real reader keeps only those on. */
function contentOf(
  registry: SolomonsKingdomPartsRegistry, parts: PartsSwitch, answer: () => { first: Stage; full?: Stage },
): SolomonsKingdomContent & { keep(text: string): void } {
  const content = new EventTarget() as EventTarget & Record<string, unknown>
  const texts = new Map<string, string>()
  content['registry'] = registry
  content['parts'] = parts
  content['gather'] = () => {
    const { first, full = first } = answer()
    return { first: Promise.resolve(first), full: Promise.resolve(full) }
  }
  content['text'] = (sig: string) => texts.get(sig) ?? null
  content['keep'] = (text: string) => { texts.set(sigOf(text), text) }
  // As the real reader: a supplier that comes or goes is a change.
  registry.addEventListener('change', () => content.dispatchEvent(new CustomEvent('change')))
  return content as unknown as SolomonsKingdomContent & { keep(text: string): void }
}

/** A switch with `off` signatures, and a writer when `writes`. */
function switchOf(off: Record<string, string[]>, writes = false): PartsSwitch & { calls: unknown[] } {
  const parts = new EventTarget() as PartsSwitch & { calls: unknown[] }
  parts.calls = []
  parts.off = meaning => new Set(off[meaning] ?? [])
  if (writes) parts.set = (meaning, sig, on) => { parts.calls.push([meaning, sig, on]) }
  return parts
}

/** A content reader that admits every text `registry` supplies when asked, each from its supplier. */
function admitsAll(registry: SolomonsKingdomPartsRegistry, parts: PartsSwitch): SolomonsKingdomContent {
  const read = async (): Promise<SolomonsKingdomContentState> => {
    const admitted: Admit[] = []
    for (const one of registry.suppliers()) {
      for (const text of await one.load()) admitted.push({ text, standing: one.standing === 'built-in' ? 'built-in' : 'pack' })
    }
    for (const { text } of admitted) if (!parts.off(text.split(' ')[0]!).has(sigOf(text))) content.keep(text)
    return stateOf(admitted, parts)
  }
  const content = contentOf(registry, parts, () => ({ first: read() }))
  return content
}

const drawn: string[] = []
const painters: CatalogPainters = {
  hero: (_ctx, look) => { drawn.push(`hero ${look}`) },
  foe: (_ctx, look) => { drawn.push(`foe ${look}`) },
  boss: (_ctx, look) => { drawn.push(`boss ${look}`) },
  item: (_ctx, look) => { drawn.push(`item ${look}`) },
}

const rowsOf = (catalog: { families(): readonly { id: string; rows: readonly CatalogRow[] }[] }, id: string): readonly CatalogRow[] =>
  catalog.families().find(family => family.id === id)?.rows ?? []

describe('the catalog', () => {
  it('lists every family the reader admitted, each row with its name, note, source, hosts and painter', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    registry.add(supplier('built-in', 'built-in', [FOE]))
    registry.add(supplier('mossway', 'pack', [WORLD, CHARM, OFFER, TUNE, ROOM, BOSS]))
    const catalog = solomonsKingdomCatalog(admitsAll(registry, switchOf({})), painters, { sign })
    await catalog.ready
    const families = catalog.families()
    expect(families.map(family => family.id)).toEqual(['hero', 'worlds', 'rooms', 'foes', 'bosses', 'charms', 'offers', 'keepsakes', 'tunes'])
    expect(rowsOf(catalog, 'hero').map(row => row.id)).toEqual(['wren', 'moss-green-hood'])
    expect(rowsOf(catalog, 'hero')[1]).toMatchObject({ name: 'Moss green hood', source: 'pack' })
    expect(rowsOf(catalog, 'worlds')[0]).toMatchObject({ id: 'mossway', name: 'Mossway Cellars', note: 'Storey 1: lifted root stone grows back.' })
    expect(rowsOf(catalog, 'foes')[0]).toMatchObject({ id: 'thorn-pod', name: 'Thorn pod', note: 'It rolls toward you.', source: 'built-in', on: true, hosts: [] })
    expect(rowsOf(catalog, 'charms')[0]).toMatchObject({ id: 'lucky-nail', name: 'Lucky nail', note: 'A spare ember at each room start. Crush 10 foes.' })
    expect(rowsOf(catalog, 'offers')[0]).toMatchObject({ id: 'offer-candle', name: 'Spare taper' })
    expect(rowsOf(catalog, 'keepsakes').map(row => row.name)).toEqual(['Moss trowel', 'Moss tin', 'Moss twine'])
    expect(rowsOf(catalog, 'bosses')[0]).toMatchObject({ id: 'taproot', name: 'Old Taproot' })
    expect(rowsOf(catalog, 'bosses')[0]!.note).toMatch(/8 hits bring it down\.$/)
    expect(rowsOf(catalog, 'rooms').map(row => row.id)).toEqual(['moss-1', 'moss-10'])
    // The hero, keepsakes and guardians come and go with their world or room: no switch of their own.
    for (const family of ['hero', 'keepsakes', 'bosses']) expect(rowsOf(catalog, family).every(row => row.switchable === false), family).toBe(true)
    expect(rowsOf(catalog, 'foes')[0]!.switchable).not.toBe(false)
    // Every row paints live with its own look.
    drawn.length = 0
    const ctx = { fillRect: () => {} } as unknown as CanvasRenderingContext2D
    for (const family of families) for (const row of family.rows) row.draw(ctx, 48, 0)
    expect(drawn).toEqual(expect.arrayContaining(['hero wren', 'hero moss-green-hood', 'foe pod', 'boss taproot', 'item nail', 'item taper', 'item trowel']))
    // No tune player: no play button.
    expect(rowsOf(catalog, 'tunes')[0]!.play).toBeUndefined()
  })

  it('lists only what the reader admitted, never a supplied text it refused', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    registry.add(supplier('mossway', 'pack', [WORLD, ROOM, LOST]))
    // The reader left out the room whose foe is not here.
    const content = contentOf(registry, switchOf({}), () => ({ first: stateOf([{ text: WORLD }], switchOf({})) }))
    const catalog = solomonsKingdomCatalog(content, painters, { sign })
    await catalog.ready
    expect(rowsOf(catalog, 'rooms')).toEqual([])
    expect(rowsOf(catalog, 'worlds').map(row => row.id)).toEqual(['mossway'])
  })

  it('says a member is off when the parts record has its signature off, reads its words from its supplier, and switches only where it may', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    registry.add(supplier('mossway', 'pack', [FOE, CHARM]))
    const off = switchOf({ 'solomon:foe': ['sig:thorn-pod'] })
    const readOnly = solomonsKingdomCatalog(admitsAll(registry, off), painters, { sign })
    await readOnly.ready
    // The reader keeps no text for a member switched off: its words still show.
    expect(rowsOf(readOnly, 'foes')[0]).toMatchObject({ id: 'thorn-pod', name: 'Thorn pod', on: false })
    expect(rowsOf(readOnly, 'charms')[0]!.on).toBe(true)
    expect(readOnly.toggle).toBeUndefined()
    const parts = switchOf({}, true)
    const writable = solomonsKingdomCatalog(admitsAll(registry, parts), painters, { sign })
    await writable.ready
    writable.toggle!('lucky-nail', false)
    expect(parts.calls).toEqual([['solomon:item', 'sig:lucky-nail', false]])
  })

  it('reads again when the content says it changed, and says so', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    const catalog = solomonsKingdomCatalog(admitsAll(registry, switchOf({})), painters, { sign })
    await catalog.ready
    expect(catalog.families().map(family => family.id)).toEqual(['hero'])
    const changed = vi.fn()
    catalog.addEventListener('change', changed)
    registry.add(supplier('mossway', 'pack', [FOE]))
    await catalog.ready
    expect(catalog.families().map(family => family.id)).toEqual(['hero', 'foes'])
    expect(changed).toHaveBeenCalled()
  })

  it('stops following the content and the parts switch once disposed', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    const parts = switchOf({})
    const catalog = solomonsKingdomCatalog(admitsAll(registry, parts), painters, { sign })
    await catalog.ready
    const changed = vi.fn()
    catalog.addEventListener('change', changed)
    catalog.dispose()
    registry.add(supplier('mossway', 'pack', [FOE]))
    parts.dispatchEvent(new CustomEvent('change'))
    await catalog.ready
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(catalog.families().map(family => family.id)).toEqual(['hero'])
    expect(changed).not.toHaveBeenCalled()
  })

  it('lists what this hive holds first, then what other hosts offer, foes and tunes included, each with its hosts', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    registry.add(supplier('mossway', 'pack', [CHARM]))
    const parts = switchOf({})
    const bell = member('solomon:item', { id: 'far-bell', name: 'Far bell', note: 'From over the water.', look: 'bell' })
    const hosts = ['one.example', 'two.example']
    let release: () => void = () => {}
    const later = new Promise<void>(resolve => { release = resolve })
    const content = contentOf(registry, parts, () => ({
      first: stateOf([{ text: CHARM }], parts),
      full: later.then(() => stateOf([
        { text: CHARM },
        { text: bell, standing: 'offered', hosts }, { text: FOE, standing: 'offered', hosts: ['one.example'] }, { text: TUNE, standing: 'offered', hosts },
      ], parts)),
    }))
    content.keep(CHARM)
    const catalog = solomonsKingdomCatalog(content, painters, { sign })
    await new Promise(resolve => setTimeout(resolve, 0))
    // This hive's own answer shows before the hosts answer.
    expect(rowsOf(catalog, 'charms').map(row => row.id)).toEqual(['lucky-nail'])
    expect(rowsOf(catalog, 'foes')).toEqual([])
    release()
    await catalog.ready
    expect(rowsOf(catalog, 'items')).toMatchObject([{ id: 'far-bell', source: 'offered', hosts }])
    expect(rowsOf(catalog, 'foes')).toMatchObject([{ id: 'thorn-pod', source: 'offered', hosts: ['one.example'] }])
    expect(rowsOf(catalog, 'tunes')).toMatchObject([{ id: 'mossway-air', source: 'offered', hosts }])
    expect(rowsOf(catalog, 'charms')).toMatchObject([{ id: 'lucky-nail', source: 'pack', hosts: [] }])
  })

  it('never lists a member the reader refused, nor lets it change a part’s words; it shows the refusal and its code', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    // A pack hands over an item that claims the game's own `key`.
    const forged = member('solomon:item', { id: 'key', name: 'Forged key', note: 'Not the game’s own words.', look: 'nail' })
    registry.add(supplier('mossway', 'pack', [forged, CHARM]))
    const parts = switchOf({}, true)
    const refused: SolomonsKingdomRefusalRow[] = [{ meaning: 'solomon:item', sig: 'sig:key', standing: 'pack', supplier: 'mossway', host: null, code: 'id-taken' }]
    const content = contentOf(registry, parts, () => ({ first: stateOf([{ text: CHARM }], parts, refused) }))
    const catalog = solomonsKingdomCatalog(content, painters, { sign })
    await catalog.ready
    expect(catalog.families().flatMap(family => family.rows).some(row => row.id === 'key')).toBe(false)
    const key = BUILT_IN_ITEMS.find(each => each.id === 'key')!
    expect(partText('key')).toEqual({ name: key.name, note: key.note })
    expect(catalog.refusals()).toEqual([{ meaning: 'solomon:item', sig: 'sig:key', source: 'pack', from: 'mossway', code: 'id-taken' }])
    const shown = rowsOf(catalog, 'refused')
    expect(shown).toHaveLength(1)
    expect(shown[0]).toMatchObject({ name: 'Item from mossway', on: false, switchable: false })
    expect(shown[0]!.note).toContain('id-taken')
  })

  it('leaves no words behind for a part it no longer reads', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    const pack = supplier('mossway', 'pack', [CHARM])
    registry.add(pack)
    const catalog = solomonsKingdomCatalog(admitsAll(registry, switchOf({})), painters, { sign })
    await catalog.ready
    expect(partText('lucky-nail')?.name).toBe('Lucky nail')
    registry.remove(pack.name)
    await catalog.ready
    expect(partText('lucky-nail')).toBeNull()
  })
})

describe('partText, the one description', () => {
  it('reads a member once a catalog has read it, the held parts, and the skills from their attainments', async () => {
    const registry = new SolomonsKingdomPartsRegistry()
    registry.add(supplier('mossway', 'pack', [WORLD, CHARM]))
    const catalog = solomonsKingdomCatalog(admitsAll(registry, switchOf({})), painters, { sign })
    await catalog.ready
    expect(partText('lucky-nail')).toEqual({ name: 'Lucky nail', note: 'A spare ember at each room start.' })
    expect(partLook('lucky-nail')).toBe('nail')
    expect(partText('moss-tin')).toEqual({ name: 'Moss tin', note: 'One of the three pieces of the Mosser’s set.' })
    expect(partText('wand')).toBe(HELD_PART_TEXT['wand'])
    // The game's own members are known before any catalog reads them.
    const key = BUILT_IN_ITEMS.find(member => member.id === 'key')!
    expect(partText('key')).toEqual({ name: key.name, note: key.note })
    expect(partText('stand')?.name).toBeTruthy()
    expect(partText('no-such-part')).toBeNull()
    expect(partLook('no-such-part')).toBe('no-such-part')
  })

  it('gives no built-in member an id the held parts, the hero or a skill already describe', () => {
    const taken = new Set([...Object.keys(HELD_PART_TEXT), 'wren', ...COMBAT_SKILLS])
    for (const member of [...BUILT_IN_FOES, ...BUILT_IN_ITEMS]) expect(taken.has(member.id), member.id).toBe(false)
  })
})
