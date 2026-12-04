// sharing/safety.queen.requirements.spec.ts — the `safety` word, on the
// reader's side (documentation/community-safety-index.md, step 3): what you
// require is kept through the store and nowhere else, a read answers against
// it, and only `requirements publish on <host>` reaches a host.

import { Blob as NodeBlob } from 'node:buffer'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, SignatureService } from '@hypercomb/core'

// The test window's Blob cannot hand its bytes back; the store's can.
;(globalThis as unknown as { Blob: unknown }).Blob = NodeBlob

const OWN = '9'.repeat(64)
const reached: string[] = []
const world: { claims: unknown[]; flags: unknown[]; unread: string[]; named: string[][]; asked: string[][] } = { claims: [], flags: [], unread: [], named: [], asked: [] }

vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async (host: string, key: string) => { reached.push(`stamp ${host} ${key}`); return { ok: true } },
  clearHiveRoot: async (host: string, key: string) => { reached.push(`clear ${host} ${key}`); return { ok: true } },
}))
vi.mock('./network-hosts.js', () => ({ networkHosts: async () => ['example.com'] }))
vi.mock('./community-hosts.js', () => ({ listCommunityHosts: async () => ['carried.example.net'], listZoneBindings: async () => [] }))
vi.mock('./publish-branch.js', () => ({ nodesFor: async () => [] }))
vi.mock('./key-list.client.js', () => ({ publisherKeyHex: async () => OWN }))
vi.mock('./safety-claim.js', async importOriginal => ({
  ...await importOriginal<typeof import('./safety-claim.js')>(),
  readSafetyClaims: async (subject: string, hosts: string[], _deps: unknown, named: string[] = []) => {
    world.named.push(named)
    world.asked.push([...hosts])
    // Every claim here is read by key: no host listed anybody.
    return { subject, claims: world.claims, flags: world.flags, asked: hosts, listed: [], unread: world.unread }
  },
}))

// A store: one current document per pool, and a heap of resources by signature.
const store = {
  documents: new Map<unknown, ArrayBuffer>(),
  heap: new Map<string, Blob>(),
  pools: new Map<string, unknown>(),
  getPool: async (meaning: string) => { if (!store.pools.has(meaning)) store.pools.set(meaning, { meaning }); return store.pools.get(meaning) },
  putPoolDoc: async (pool: unknown, bytes: ArrayBuffer) => { store.documents.set(pool, bytes); return SignatureService.sign(bytes) },
  getPoolDoc: async (pool: unknown) => store.documents.get(pool) ?? null,
  putResource: async (blob: Blob) => { const sig = await SignatureService.sign(await blob.arrayBuffer()); store.heap.set(sig, blob); return sig },
  getResource: async (sig: string) => store.heap.get(sig) ?? null,
}
const sync = {
  publishAtoms: async (host: string, sigs: readonly string[]) => { reached.push(`publish ${host} ${sigs.length}`); return { ok: true } },
}
const held = new Map<string, unknown>([['@hypercomb.social/Store', store], ['@diamondcoreprocessor.com/HostSyncService', sync]])
;(window as unknown as { ioc: unknown }).ioc = {
  register: (key: string, value: unknown) => { held.set(key, value) },
  get: (key: string) => held.get(key),
}

const { SafetyQueenBee } = await import('./safety.queen.js')
const { heldSafetyRequirements } = await import('./safety-requirements.js')

const said: string[] = []
const told: { type: string; message: string }[] = []
EffectBus.on('activity:log', (payload: { message?: string }) => { said.push(String(payload?.message ?? '')) })
EffectBus.on('toast:show', (payload: { type?: string; message?: string }) => { told.push({ type: String(payload?.type), message: String(payload?.message) }) })

const SUBJECT = 'a'.repeat(64)
const ALICE = '1'.repeat(64), BOB = '2'.repeat(64)
const safety = (line: string): Promise<void> => new SafetyQueenBee().invoke(line)
const claimBy = (pubkey: string, fields: Record<string, unknown> = {}) => ({
  pubkey, record: 'd'.repeat(64), signedAt: 100, hosts: ['example.com'],
  claim: { kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: 'c'.repeat(64), at: 1, ...fields },
})

beforeEach(() => {
  store.documents.clear(); store.heap.clear(); store.pools.clear()
  reached.length = 0; said.length = 0; told.length = 0
  world.claims = []; world.flags = []; world.unread = []; world.named = []; world.asked = []
})

describe('safety require', () => {
  it('keeps what you require in the safety:requirements pool, and reaches no host', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    await safety('require sealed voice me')
    await safety('require sealed need 2')
    expect([...store.pools.keys()]).toEqual(['safety:requirements'])
    const kept = await heldSafetyRequirements()
    expect(kept).toMatchObject({ ok: true, requirements: { levels: { sealed: { need: 2, voices: [{ key: ALICE, domain: 'alice.com' }, { key: OWN, domain: '' }] } } } })
    expect(told.map(toast => toast.type)).toEqual(['success', 'success', 'success'])
    expect(reached).toEqual([])
  })

  it('changes nothing on a line it cannot read', async () => {
    await safety(`require runs-as-you voice ${ALICE}`)
    await safety('require sealed voice alice')
    await safety('require sealed need 2')
    await safety('require sealed colony makers domains 5')
    expect(told.map(toast => toast.type)).toEqual(['warning', 'warning', 'warning', 'warning'])
    expect(store.documents.size).toBe(0)
  })

  it('keeps a colony you take a count from, and drops a voice or a whole level', async () => {
    await safety(`require sealed voice ${ALICE}`)
    await safety('require sealed colony example.com:makers domains 5')
    expect(await heldSafetyRequirements()).toMatchObject({ requirements: { levels: { sealed: { tallies: [{ name: 'colony:example.com:makers', minDomains: 5, maxFlaggingDomains: 0 }] } } } })
    await safety(`drop sealed voice ${ALICE}`)
    expect(await heldSafetyRequirements()).toMatchObject({ requirements: { levels: { sealed: { voices: [] } } } })
    await safety('drop sealed')
    expect(await heldSafetyRequirements()).toMatchObject({ ok: true, requirements: { levels: {} } })
  })

  it('changes nothing on a line that names a host: requirements change in this hive only', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    const kept = await heldSafetyRequirements()
    told.length = 0
    // `on <host>` is not `of <domain>`, and a host never empties a level.
    await safety(`require sealed voice ${BOB} on bob.com`)
    await safety('drop sealed on example.com')
    await safety(`drop sealed voice ${ALICE} @example.com`)
    expect(told.map(toast => toast.type)).toEqual(['warning', 'warning', 'warning'])
    expect(told[0]!.message).toContain('names no host (bob.com)')
    expect(await heldSafetyRequirements()).toEqual(kept)
    expect(reached).toEqual([])
  })

  it('says so, and keeps nothing, when a line changes nothing', async () => {
    const changed: unknown[] = []
    const off = EffectBus.on('safety:requirements-changed', (payload: unknown) => { if (payload) changed.push(payload) })
    await safety(`require sealed voice ${ALICE}`)
    const kept = await heldSafetyRequirements()
    const writes = store.documents.size
    changed.length = 0; told.length = 0
    await safety('require sealed need 2000')
    await safety(`drop sealed voice ${BOB}`)
    await safety(`require sealed voice ${ALICE}`)
    await safety('drop sealed-with-powers')
    expect(told.map(toast => toast.type)).toEqual(['warning', 'warning', 'warning', 'warning'])
    expect(told[0]!.message).toContain('from 1 to 1000')
    expect(told.slice(1).every(toast => toast.message.includes('changes nothing'))).toBe(true)
    expect(changed).toEqual([])
    expect(store.documents.size).toBe(writes)
    expect(await heldSafetyRequirements()).toEqual(kept)
    off?.()
  })
})

describe('safety requirements', () => {
  it('says there are none until you set one, and then shows them as private', async () => {
    await safety('requirements')
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('no requirements')
    said.length = 0
    await safety(`require sealed voice ${ALICE} of alice.com`)
    await safety('requirements')
    expect(said[0]).toContain('sealed needs 1 of these 1 voices')
    expect(said[0]).toContain('alice.com')
    // True before a publish and after one: a host holds only what was last published there.
    expect(said.at(-1)).toContain('kept in this hive. A host holds only what you last published there')
    expect(reached).toEqual([])
  })

  it('publishes only when you say so and name the host, and withdraws the same way', async () => {
    await safety(`require sealed voice ${ALICE}`)
    await safety('requirements publish')
    expect(reached).toEqual([])
    expect(told.at(-1)!.type).toBe('warning')
    await safety('requirements publish on example.com')
    expect(reached).toEqual(['publish example.com 2', 'stamp example.com safety:requirements'])
    await safety('requirements withdraw on example.com')
    expect(reached.at(-1)).toBe('clear example.com safety:requirements')
  })

  it('publishes nothing when you require nothing', async () => {
    await safety('requirements publish on example.com')
    expect(reached).toEqual([])
    expect(told.at(-1)!.type).toBe('warning')
  })
})

describe('safety <subject>', () => {
  it('asks every host this hive knows when no host is named', async () => {
    world.claims = [claimBy(ALICE)]
    await safety(SUBJECT)
    await safety(`require sealed voice ${ALICE}`)
    await safety(`${SUBJECT} page`)
    expect(world.asked).toEqual([['carried.example.net', 'example.com'], ['carried.example.net', 'example.com']])
  })

  it('asks only the host you name, for the plain read and for the read that ends with the answer', async () => {
    world.claims = [claimBy(ALICE)]
    // No requirements yet: the plain read.
    await safety(`${SUBJECT} on other.example.org`)
    await safety(`@other.example.org ${SUBJECT}`)
    // With requirements: the same read, ending with the answer, voices asked by key.
    await safety(`require sealed voice ${ALICE}`)
    await safety(`${SUBJECT} page on other.example.org`)
    expect(world.asked).toEqual([['other.example.org'], ['other.example.org'], ['other.example.org']])
    expect(world.named.at(-1)).toEqual([ALICE])
    expect(said.at(-1)).toContain('as a page, this is sealed')
    // A host this hive already knows, named, is still the only one asked.
    await safety(`${SUBJECT} on example.com`)
    expect(world.asked.at(-1)).toEqual(['example.com'])
  })

  it('says nothing counts as safe for you until you have requirements', async () => {
    world.claims = [claimBy(ALICE), claimBy(BOB)]
    await safety(SUBJECT)
    expect(world.named).toEqual([[]])
    expect(said.at(-1)).toContain('you have set no requirements')
  })

  it('asks for the voices you name by key, and says which rule the claims meet and who vouched', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    world.claims = [claimBy(ALICE), claimBy(BOB)]
    await safety(SUBJECT)
    expect(world.named).toEqual([[ALICE]])
    expect(said.some(line => line.includes('meets your rule for sealed: 1 of the 1 voices you need (alice.com'))).toBe(true)
    expect(said.some(line => line.includes('1 who claimed are not voices you named'))).toBe(true)
    expect(said.at(-1)).toContain('as a page, this is sealed')
    expect(said.at(-1)).toContain('never as you')
  })

  it('counts the hosts claims were read from, though no host listed anybody', async () => {
    await safety(`require sealed voice ${ALICE}`)
    world.claims = [claimBy(ALICE)]
    await safety(SUBJECT)
    expect(said.some(line => line.includes('read from 1 of the 2 hosts asked'))).toBe(true)
  })

  it('says why sealed-with-powers is not met when the voices vouch for different powers', async () => {
    await safety(`require sealed-with-powers voice ${ALICE}`)
    await safety(`require sealed-with-powers voice ${BOB}`)
    await safety('require sealed-with-powers need 2')
    world.claims = [
      claimBy(ALICE, { level: 'sealed-with-powers', powers: ['camera'] }),
      claimBy(BOB, { level: 'sealed-with-powers', powers: ['keep'] }),
    ]
    await safety(`${SUBJECT} page`)
    expect(said.some(line => line.includes('does not meet your rule for sealed-with-powers: 2 of the 2 voices you need'))).toBe(true)
    expect(said.some(line => line.includes('no one power has 2 of them behind it'))).toBe(true)
  })

  it('says what is missing and who flagged', async () => {
    await safety(`require sealed voice ${ALICE}`)
    await safety(`require sealed voice ${BOB} of bob.com`)
    await safety('require sealed need 2')
    world.claims = [claimBy(ALICE), claimBy(BOB, { verdict: 'unsafe', level: 'shown' })]
    await safety(`${SUBJECT} page`)
    expect(said.some(line => line.includes('does not meet your rule for sealed: 1 of the 2 voices you need'))).toBe(true)
    expect(said.some(line => line.includes('flagged by bob.com'))).toBe(true)
    expect(said.at(-1)).toContain('this is shown')
  })

  it('lists a flag another host still holds beside the newest word, and is never silent about it', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    // Alice's newest word is a vouch; another host still names her flag (#261).
    world.claims = [claimBy(ALICE)]
    world.flags = [claimBy(ALICE, { verdict: 'unsafe', level: 'shown' })]
    ;(world.flags[0] as { hosts: string[] }).hosts = ['old.example']
    await safety(`${SUBJECT} page`)
    expect(said.some(line => line.includes(`${ALICE.slice(0, 12)}… still says page unsafe on old.example`))).toBe(true)
    expect(said.some(line => line.includes('held back at sealed: flagged by alice.com'))).toBe(true)
    expect(said.at(-1)).toContain('this is shown')
    // With her newest index silent, the held flag is still said: never "nobody has claimed anything".
    said.length = 0
    world.claims = []
    await safety(SUBJECT)
    expect(said.some(line => line.includes('nobody has claimed anything'))).toBe(false)
    expect(said.some(line => line.includes('still says page unsafe on old.example'))).toBe(true)
    // And it is counted as the unsafe word it is, from the host that holds it.
    expect(said.some(line => line.includes('has 0 safe, 1 unsafe and 0 unclear, read from 1 of the'))).toBe(true)
    expect(said.at(-1)).toContain('this is shown')
  })

  it('names a voice you listed at another level when its flag holds this one back', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    await safety(`require sealed-with-powers voice ${BOB} of bob.com`)
    world.claims = [claimBy(ALICE), claimBy(BOB, { verdict: 'unsafe', level: 'shown' })]
    await safety(`${SUBJECT} page`)
    expect(said.some(line => line.includes('does not meet your rule for sealed: 1 of the 1 voices you need'))).toBe(true)
    expect(said.some(line => line.includes('held back at sealed: flagged by bob.com'))).toBe(true)
    expect(said.at(-1)).toContain('this is shown')
  })

  it('says which hosts could not be read for your voices, and that nothing runs on the answer until they can be', async () => {
    await safety(`require sealed voice ${ALICE} of alice.com`)
    world.claims = [claimBy(ALICE)]
    world.unread = ['down.example']
    await safety(`${SUBJECT} page`)
    expect(said.some(line => line.includes('meets your rule for sealed'))).toBe(true)
    expect(said.at(-1)).toBe('safety: down.example could not be read just now, and a voice you named may have spoken there, so nothing runs on this answer until they can be.')
    // Also when nothing was read at all.
    said.length = 0
    world.claims = []
    await safety(SUBJECT)
    expect(said.at(-1)).toContain('down.example could not be read just now')
  })
})
