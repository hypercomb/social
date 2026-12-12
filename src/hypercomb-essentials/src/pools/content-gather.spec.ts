// pools/content-gather.spec.ts : one family's members gathered from what a
// game ships, the participant's own, and fake hosts. No network and no IoC:
// the hosts, the store and the shelf are injected.

import { afterEach, describe, expect, it } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'
import { contentZones, gatherContent, memoizedOfferedReadIo, type ContentFamily, type ContentStore } from './content-gather.js'
import { SOURCES_CHANGED, type SourcesState } from './lights-contract.js'
import { offeredListBytes, offeredRootKey, type OfferedReadIo } from './offered-pool.js'

const MEANING = 'test:thing'
const enc = new TextEncoder()
const dec = new TextDecoder()
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const bytesOf = (text: string): Uint8Array => enc.encode(text)
const sigOf = (text: string): Promise<string> => sign(bytesOf(text))
const NEVER = new Promise<never>(() => undefined)

interface Thing { readonly id: string; readonly atoms: readonly string[] }

/** `thing <id>`, then a closure signature a line; anything else does not read. */
const family = (more: Partial<ContentFamily<Thing>> = {}): ContentFamily<Thing> => ({
  meaning: MEANING,
  maxBytes: 512,
  read: bytes => {
    const [head, ...rest] = dec.decode(bytes).split('\n')
    if (!head.startsWith('thing ')) return { ok: false, code: 'bad-text' }
    return { ok: true, value: { id: head.slice('thing '.length), atoms: [] }, closure: rest.filter(Boolean) }
  },
  idOf: thing => thing.id,
  ...more,
})

/** Fake hosts: per host one publisher key, its signed roots, and the atoms it serves. Every call is logged. */
const hostsWorld = () => {
  const keys = new Map<string, string>()
  const roots = new Map<string, Record<string, string>>()
  const atoms = new Map<string, Uint8Array>()
  const calls = { keysOf: [] as string[], indexOf: [] as string[], atom: [] as string[], offerersOf: [] as string[] }
  const keyFor = (host: string): string => {
    let key = keys.get(host)
    if (!key) { key = '0123456789abcdef'[keys.size].repeat(64); keys.set(host, key) }
    return key
  }
  const io: OfferedReadIo = {
    keysOf: async host => { calls.keysOf.push(host); return keys.has(host) ? [keys.get(host) as string] : [] },
    indexOf: async (host, pubkey) => { calls.indexOf.push(`${host} ${pubkey}`); return roots.get(`${host}|${pubkey}`) ?? null },
    atom: async (host, sig, limit) => { calls.atom.push(`${host} ${limit}`); return atoms.get(`${host}|${sig}`) ?? null },
    own: async () => null,
    offerersOf: async (host, meaning) => { calls.offerersOf.push(`${host} ${meaning}`); return [] },
  }
  /** Serves raw bytes under a name, whether or not they hash to it. */
  const serve = (host: string, sig: string, bytes: Uint8Array): void => { atoms.set(`${host}|${sig}`, bytes) }
  const offer = async (host: string, texts: readonly string[], meaning = MEANING): Promise<string[]> => {
    const sigs: string[] = []
    for (const text of texts) {
      const sig = await sigOf(text)
      serve(host, sig, bytesOf(text))
      sigs.push(sig)
    }
    const list = offeredListBytes(meaning, sigs)
    const listSig = await sign(list)
    serve(host, listSig, list)
    const pubkey = keyFor(host)
    roots.set(`${host}|${pubkey}`, { ...(roots.get(`${host}|${pubkey}`) ?? {}), [offeredRootKey(meaning)]: listSig })
    return sigs
  }
  return { io, calls, serve, offer }
}

/** A participant's own members: the list, and the bytes held under each name. */
const storeOf = (own: readonly (readonly [string, Uint8Array])[]): ContentStore => ({
  openPool: async () => own.map(([sig]) => sig),
  getResourceLocal: async sig => own.find(([held]) => held === sig)?.[1] ?? null,
})

const NOTHING_OFF = new Set<string>()

afterEach(() => { EffectBus.clear() })

describe('the union', () => {
  it('is one row a signature: the first source, and every host that offered it, whatever the host order', async () => {
    const text = 'thing lamp'
    const sig = await sigOf(text)
    const answers = []
    for (const zones of [['alpha.example', 'beta.example'], ['beta.example', 'alpha.example']]) {
      const world = hostsWorld()
      await world.offer('alpha.example', [text])
      await world.offer('beta.example', [text])
      const run = gatherContent(family(), {
        shipped: [bytesOf(text)], zones, off: NOTHING_OFF, io: world.io, store: storeOf([[sig, bytesOf(text)]]),
      })
      answers.push(await run.full)
    }
    expect(answers[0]).toEqual(answers[1])
    expect(answers[0].members.map(member => [member.sig, member.source, member.hosts])).toEqual([[sig, 'shipped', ['alpha.example', 'beta.example']]])
    expect(answers[0].network).toBe('done')
  })

  it('keeps an own member only when its bytes hash to the name it is listed under', async () => {
    const good = 'thing mine'
    const goodSig = await sigOf(good)
    const forged = await sigOf('thing forged')
    const run = gatherContent(family(), {
      shipped: [], zones: [], off: NOTHING_OFF, store: storeOf([[goodSig, bytesOf(good)], [forged, bytesOf('thing other')]]),
    })
    const first = await run.first
    expect(first.members.map(member => [member.sig, member.source])).toEqual([[goodSig, 'own']])
    expect(first.refused).toEqual([{ sig: forged, source: 'own', host: null, code: 'bad-signature' }])
    expect(dec.decode(first.members[0].bytes)).toBe(good)
  })
})

describe('the union cap', () => {
  it('holds at most 256 members a meaning: every shipped one, then the offered ones lowest signature first', async () => {
    const world = hostsWorld()
    const shipped = ['thing s1', 'thing s2', 'thing s3']
    // A host offers at most 64 a pool, so four hosts offer 256 between them.
    const zones = ['alpha.example', 'beta.example', 'gamma.example', 'delta.example']
    const offeredSigs: string[] = []
    for (const [at, host] of zones.entries()) {
      offeredSigs.push(...await world.offer(host, Array.from({ length: 64 }, (_, one) => `thing o${at}-${one}`)))
    }
    const full = await gatherContent(family(), { shipped: shipped.map(bytesOf), zones, off: NOTHING_OFF, io: world.io }).full
    expect(full.members).toHaveLength(256)
    expect(full.members.filter(member => member.source === 'shipped')).toHaveLength(3)
    const kept = full.members.filter(member => member.source === 'offered').map(member => member.sig)
    expect(kept).toEqual([...offeredSigs].sort().slice(0, 253))
  })
})

describe('strictness and order', () => {
  it('refuses a member whole with one code, and none of it reaches the answer', async () => {
    const world = hostsWorld()
    const offeredSigs = await world.offer('alpha.example', ['not a thing', 'thing kept'])
    const big = `thing big ${'x'.repeat(600)}`
    const run = gatherContent(family(), { shipped: [bytesOf(big), bytesOf('also not')], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io })
    const full = await run.full
    expect(full.members.map(member => member.value.id)).toEqual(['kept'])
    const codes = new Map(full.refused.map(refusal => [refusal.sig, `${refusal.source} ${refusal.code} ${refusal.host}`]))
    expect(codes.get(offeredSigs[0])).toBe('offered bad-text alpha.example')
    expect(codes.get(await sigOf(big))).toBe('shipped too-large null')
    expect(codes.get(await sigOf('also not'))).toBe('shipped bad-text null')
  })

  it('sorts members and refusals by signature, whatever order they were handed over in', async () => {
    const texts = ['thing a', 'thing b', 'thing c', 'thing d', 'nope 1', 'nope 2']
    const forward = await gatherContent(family(), { shipped: texts.map(bytesOf), zones: [], off: NOTHING_OFF }).first
    const backward = await gatherContent(family(), { shipped: [...texts].reverse().map(bytesOf), zones: [], off: NOTHING_OFF }).first
    expect(backward).toEqual(forward)
    const sigs = forward.members.map(member => member.sig)
    expect(sigs).toEqual([...sigs].sort())
    expect(forward.refused.map(refusal => refusal.sig)).toEqual(forward.refused.map(refusal => refusal.sig).sort())
  })

  it('gives an id to the earlier source, then the lower signature', async () => {
    const shipped = 'thing lamp\n'
    const offeredTwins = ['thing lamp', 'thing lamp\n\n', 'thing wick', 'thing wick\n']
    const world = hostsWorld()
    const sigs = await world.offer('alpha.example', offeredTwins)
    const full = await gatherContent(family(), { shipped: [bytesOf(shipped)], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io }).full
    const lampWinner = await sigOf(shipped)
    const wickWinner = [sigs[2], sigs[3]].sort()[0]
    expect(full.members.map(member => member.sig).sort()).toEqual([lampWinner, wickWinner].sort())
    const taken = full.refused.filter(refusal => refusal.code === 'id-taken').map(refusal => refusal.sig).sort()
    expect(taken).toEqual([sigs[0], sigs[1], [sigs[2], sigs[3]].sort()[1]].sort())
  })

  it('sets a switched-off member aside, shipped included, and it keeps its id so nothing stands in', async () => {
    const shipped = 'thing lamp'
    const world = hostsWorld()
    const [offered] = await world.offer('alpha.example', ['thing lamp\n'])
    const off = new Set([await sigOf(shipped)])
    const full = await gatherContent(family(), { shipped: [bytesOf(shipped)], zones: ['alpha.example'], off, io: world.io }).full
    expect(full.members).toEqual([])
    expect(full.off.map(member => member.sig)).toEqual([...off])
    expect(full.refused).toEqual([{ sig: offered, source: 'offered', host: 'alpha.example', code: 'id-taken' }])
  })

  it('tells the family where a member came from', async () => {
    const world = hostsWorld()
    await world.offer('alpha.example', ['thing far'])
    const seen: string[] = []
    const watching = family({ read: (bytes, source) => { seen.push(`${dec.decode(bytes)} ${source}`); return family().read(bytes, source) } })
    await gatherContent(watching, { shipped: [bytesOf('thing near')], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io }).full
    expect([...new Set(seen)].sort()).toEqual(['thing far offered', 'thing near shipped'])
  })
})

describe('where from', () => {
  it('reads the zones the shelf last announced', async () => {
    const state: SourcesState = { zones: ['alpha.example'], all: ['alpha.example', 'beta.example'], query: '' }
    expect(await contentZones({ announced: () => state, followed: () => NEVER, off: () => NEVER })).toEqual(['alpha.example'])
    EffectBus.emit(SOURCES_CHANGED, { ...state, zones: ['beta.example'] })
    expect(await contentZones({ followed: () => NEVER, off: () => NEVER })).toEqual(['beta.example'])
  })

  it('with no announcement, reads the followed hosts less those switched off', async () => {
    const zones = await contentZones({
      announced: () => null,
      followed: async () => ['alpha.example', 'beta.example', 'gamma.example'],
      off: async () => ['beta.example'],
    })
    expect(zones).toEqual(['alpha.example', 'gamma.example'])
  })

  it('never asks a host that is not in the zones', async () => {
    const world = hostsWorld()
    await world.offer('alpha.example', ['thing a'])
    await world.offer('beta.example', ['thing b'])
    const zones = await contentZones({ announced: () => null, followed: async () => ['alpha.example', 'beta.example'], off: async () => ['beta.example'] })
    const full = await gatherContent(family(), { shipped: [], zones, off: NOTHING_OFF, io: world.io }).full
    expect(full.members.map(member => member.value.id)).toEqual(['a'])
    expect(world.calls.keysOf).toEqual(['alpha.example'])
  })
})

describe('one io for many meanings', () => {
  it('reads each host ledger and each key index once for six meanings', async () => {
    const world = hostsWorld()
    const meanings = ['test:one', 'test:two', 'test:three', 'test:four', 'test:five', 'test:six']
    for (const meaning of meanings) {
      await world.offer('alpha.example', [`thing ${meaning}`], meaning)
      await world.offer('beta.example', [`thing ${meaning} too`], meaning)
    }
    const io = memoizedOfferedReadIo(world.io)
    const answers = await Promise.all(meanings.map(meaning =>
      gatherContent(family({ meaning }), { shipped: [], zones: ['alpha.example', 'beta.example'], off: NOTHING_OFF, io }).full))
    expect(answers.map(answer => answer.members.length)).toEqual([2, 2, 2, 2, 2, 2])
    expect(world.calls.keysOf.sort()).toEqual(['alpha.example', 'beta.example'])
    expect(world.calls.indexOf).toHaveLength(2)
    // Each host's offerers list is read once a meaning, however often it is asked.
    expect(world.calls.offerersOf).toHaveLength(new Set(world.calls.offerersOf).size)
    await io.offerersOf('alpha.example', 'test:one')
    expect(world.calls.offerersOf.filter(call => call === 'alpha.example test:one')).toHaveLength(1)
  })
})

describe('closure atoms', () => {
  const closed = (seen: string[] = []) => family({
    atomMaxBytes: 64,
    complete: (thing, atoms) => {
      seen.push([...atoms.keys()].sort().join(' '))
      return { ok: true, value: { ...thing, atoms: [...atoms.values()].map(bytes => dec.decode(bytes)) } }
    },
  })

  it('fetches each atom from the host that offered the member, checked against its name', async () => {
    const world = hostsWorld()
    const atom = 'a picture'
    const atomSig = await sigOf(atom)
    world.serve('alpha.example', atomSig, bytesOf(atom))
    await world.offer('alpha.example', [`thing framed\n${atomSig}`])
    const full = await gatherContent(closed(), { shipped: [], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io }).full
    expect(full.members.map(member => member.value)).toEqual([{ id: 'framed', atoms: [atom] }])
  })

  it('refuses a member whose atom does not hash to its name', async () => {
    const world = hostsWorld()
    const atomSig = await sigOf('the real picture')
    world.serve('alpha.example', atomSig, bytesOf('a swapped picture'))
    const [member] = await world.offer('alpha.example', [`thing framed\n${atomSig}`])
    const full = await gatherContent(closed(), { shipped: [], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io }).full
    expect(full.members).toEqual([])
    expect(full.refused).toEqual([{ sig: member, source: 'offered', host: 'alpha.example', code: 'closure-missing' }])
  })

  it('asks for an atom no larger than its limit, and refuses one that comes back larger', async () => {
    const world = hostsWorld()
    const atom = 'p'.repeat(65)
    const atomSig = await sigOf(atom)
    world.serve('alpha.example', atomSig, bytesOf(atom))
    await world.offer('alpha.example', [`thing framed\n${atomSig}`])
    const full = await gatherContent(closed(), { shipped: [], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io }).full
    expect(full.refused.map(refusal => refusal.code)).toEqual(['closure-missing'])
    expect(world.calls.atom.filter(call => call.endsWith(' 64'))).toEqual(['alpha.example 64'])
  })

  it('falls back to the store for an atom no host serves', async () => {
    const atom = 'kept here'
    const atomSig = await sigOf(atom)
    const store: ContentStore = { openPool: async () => [], getResourceLocal: async sig => (sig === atomSig ? bytesOf(atom) : null) }
    const first = await gatherContent(closed(), { shipped: [bytesOf(`thing framed\n${atomSig}`)], zones: [], off: NOTHING_OFF, store }).first
    expect(first.members.map(member => member.value.atoms)).toEqual([[atom]])
  })

  it('refuses more than four atoms, or a closure deeper than two', async () => {
    const atoms = await Promise.all(['one', 'two', 'three', 'four', 'five'].map(async text => [await sigOf(text), bytesOf(text)] as const))
    const store: ContentStore = { openPool: async () => [], getResourceLocal: async sig => atoms.find(([held]) => held === sig)?.[1] ?? null }
    const five = `thing wide\n${atoms.map(([sig]) => sig).join('\n')}`
    const wide = await gatherContent(closed(), { shipped: [bytesOf(five)], zones: [], off: NOTHING_OFF, store }).first
    expect(wide.refused.map(refusal => refusal.code)).toEqual(['closure-refused'])

    // Each round names one atom more than it was handed; the third is never fetched.
    const handed: number[] = []
    const deep = family({ complete: (thing, got) => { handed.push(got.size); return { ok: true, value: thing, more: [atoms[got.size][0]] } } })
    const answer = await gatherContent(deep, { shipped: [bytesOf(`thing deep\n${atoms[0][0]}`)], zones: [], off: NOTHING_OFF, store }).first
    expect(answer.refused.map(refusal => refusal.code)).toEqual(['closure-refused'])
    expect(Math.max(...handed)).toBe(2)
  })
})

describe('offline', () => {
  it('answers `first` from what ships, never waiting on hosts that do not answer', async () => {
    const silent: OfferedReadIo = { keysOf: () => NEVER, indexOf: () => NEVER, atom: () => NEVER, own: () => NEVER }
    const run = gatherContent(family(), { shipped: [bytesOf('thing lamp')], zones: ['alpha.example'], off: NOTHING_OFF, io: silent })
    const first = await run.first
    expect(first.members.map(member => member.value.id)).toEqual(['lamp'])
    expect(first.network).toBe('none')
    const settled = await Promise.race([run.full.then(() => 'full'), new Promise(resolve => setTimeout(() => resolve('waiting'), 50))])
    expect(settled).toBe('waiting')
  })

  it('waits at most a second for a store that does not answer', async () => {
    const stuck: ContentStore = { openPool: () => NEVER, getResourceLocal: () => NEVER }
    const started = Date.now()
    const first = await gatherContent(family(), { shipped: [bytesOf('thing lamp')], zones: [], off: NOTHING_OFF, store: stuck }).first
    expect(first.members.map(member => member.value.id)).toEqual(['lamp'])
    expect(Date.now() - started).toBeLessThan(5_000)
  })

  it('answers `full` only with the participant\'s own members, however long past a second the store takes', async () => {
    const mine = 'thing mine'
    const mineSig = await sigOf(mine)
    /** A store that answers well after the second `first` waits. */
    const slow = (): ContentStore => {
      const listed = new Promise<readonly string[]>(resolve => setTimeout(() => resolve([mineSig]), 1_500))
      return { openPool: () => listed, getResourceLocal: async sig => (sig === mineSig ? bytesOf(mine) : null) }
    }
    const world = hostsWorld()
    const [offered] = await world.offer('alpha.example', ['thing far'])
    const run = gatherContent(family(), { shipped: [bytesOf('thing lamp')], zones: ['alpha.example'], off: NOTHING_OFF, io: world.io, store: slow() })
    const first = await run.first
    expect(first.members.map(member => member.value.id)).toEqual(['lamp'])
    const full = await run.full
    expect(full.members.map(member => member.value.id).sort()).toEqual(['far', 'lamp', 'mine'])
    expect(full.members.find(member => member.sig === offered)?.source).toBe('offered')
    expect(full.members.find(member => member.sig === mineSig)?.source).toBe('own')
    expect(full.network).toBe('done')
    const bare = await gatherContent(family(), { shipped: [bytesOf('thing lamp')], zones: [], off: NOTHING_OFF, store: slow() }).full
    expect(bare.members.map(member => member.value.id).sort()).toEqual(['lamp', 'mine'])
  }, 30_000)

  it('never answers `full` without the participant\'s own members while the store never answers', async () => {
    const stuck: ContentStore = { openPool: () => NEVER, getResourceLocal: () => NEVER }
    const full = gatherContent(family(), { shipped: [bytesOf('thing lamp')], zones: [], off: NOTHING_OFF, store: stuck }).full
    const settled = await Promise.race([full.then(() => 'full'), new Promise(resolve => setTimeout(() => resolve('waiting'), 1_500))])
    expect(settled).toBe('waiting')
  }, 30_000)
})

describe('a family that throws', () => {
  it('refuses the one member whose `complete` throws, and keeps the rest', async () => {
    const atom = 'a picture'
    const atomSig = await sigOf(atom)
    const store: ContentStore = { openPool: async () => [], getResourceLocal: async sig => (sig === atomSig ? bytesOf(atom) : null) }
    const throwing = family({
      complete: (thing, atoms) => {
        if (thing.id === 'broken') throw new Error('the family broke')
        return { ok: true, value: { ...thing, atoms: [...atoms.values()].map(bytes => dec.decode(bytes)) } }
      },
    })
    const broken = `thing broken\n${atomSig}`
    const run = gatherContent(throwing, { shipped: [bytesOf(broken), bytesOf(`thing framed\n${atomSig}`)], zones: [], off: NOTHING_OFF, store })
    const first = await run.first
    expect(first.members.map(member => member.value)).toEqual([{ id: 'framed', atoms: [atom] }])
    expect(first.refused).toEqual([{ sig: await sigOf(broken), source: 'shipped', host: null, code: 'bad-text' }])
    expect((await run.full).members.map(member => member.value.id)).toEqual(['framed'])
  })

  it('refuses the one member whose `idOf` throws, and keeps the rest', async () => {
    const throwing = family({
      idOf: thing => {
        if (thing.id === 'broken') throw new Error('the family broke')
        return thing.id
      },
    })
    const run = gatherContent(throwing, { shipped: [bytesOf('thing broken'), bytesOf('thing lamp')], zones: [], off: NOTHING_OFF })
    const first = await run.first
    expect(first.members.map(member => member.value.id)).toEqual(['lamp'])
    expect(first.refused).toEqual([{ sig: await sigOf('thing broken'), source: 'shipped', host: null, code: 'bad-text' }])
    expect((await run.full).members.map(member => member.value.id)).toEqual(['lamp'])
  })
})
