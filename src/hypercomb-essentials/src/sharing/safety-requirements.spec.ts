// sharing/safety-requirements.spec.ts — the reader's side of the safety index
// (documentation/community-safety-index.md, step 3): your requirements (kept
// here, published only by your own act), safetyOf (a pure derivation from the
// claims read and your requirements), the voices you name read by key, and
// the words that set them.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService, groupSignature } from '@hypercomb/core'

vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async () => ({ ok: true }),
  clearHiveRoot: async () => ({ ok: true }),
}))
vi.mock('./network-hosts.js', () => ({ networkHosts: async () => [] }))
vi.mock('./community-hosts.js', () => ({ listCommunityHosts: async () => [], listZoneBindings: async () => [] }))
vi.mock('./publish-branch.js', () => ({ nodesFor: async () => [] }))
vi.mock('./key-list.client.js', () => ({ publisherKeyHex: async () => '9'.repeat(64) }))

;(window as unknown as { ioc: unknown }).ioc = { register: () => void 0, get: () => undefined }

const {
  NO_SAFETY_REQUIREMENTS, SAFETY_REQUIREMENTS_MEANING, hasSafetyRequirements, heldSafetyRequirements, keepSafetyRequirements,
  namedSafetyVoices, openSafetyRequirements, parseSafetyVoices, publishSafetyRequirements, safetyNodeMeaning, safetyTally,
  safetyVoice, safetyVoicesText, sealSafetyRequirements, withSafetyNeed, withSafetyTally, withSafetyVoice, withdrawSafetyRequirements,
  withoutSafetyLevel, withoutSafetyTally, withoutSafetyVoice,
} = await import('./safety-requirements.js')
type SafetyRequirements = import('./safety-requirements.js').SafetyRequirements
type SafetyRequirementsDeps = import('./safety-requirements.js').SafetyRequirementsDeps
type SafetyPublishDeps = import('./safety-requirements.js').SafetyPublishDeps
const { readSafetyOf, safetyOf } = await import('./safety-of.js')
const { CLAIMERS_PER_HOST, readSafetyClaims } = await import('./safety-claim.js')
type SafetyClaimRead = import('./safety-claim.js').SafetyClaimRead
type SafetyReadDeps = import('./safety-claim.js').SafetyReadDeps
const { parseSafetyArgs } = await import('./safety.queen.js')

const SUBJECT = 'a'.repeat(64)
const CHECKED = 'c'.repeat(64)
const ALICE = '1'.repeat(64), BOB = '2'.repeat(64), CAROL = '3'.repeat(64), DAVE = '4'.repeat(64)

const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
const signBytes = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const signText = (text: string): Promise<string> => signBytes(encode(text))

const voice = (key: string, domain = '') => safetyVoice(key, domain)!
/** Requirements built the way the words build them. */
const requiring = (level: 'sealed' | 'sealed-with-powers', voices: ReturnType<typeof voice>[], need = 1, from: SafetyRequirements = NO_SAFETY_REQUIREMENTS): SafetyRequirements =>
  withSafetyNeed(voices.reduce((held, each) => withSafetyVoice(held, level, each), from), level, need)

/** A hive's store: one current document and a heap of resources. */
const hive = () => {
  const state = { document: null as Uint8Array | null, heap: new Map<string, Uint8Array>(), written: 0 }
  const deps: SafetyRequirementsDeps = {
    document: async () => state.document,
    keepDocument: async bytes => { state.document = bytes; state.written += 1; return true },
    resource: async sig => state.heap.get(sig) ?? null,
    keepResource: async bytes => { const sig = await signBytes(bytes); state.heap.set(sig, bytes); return sig },
  }
  return { state, deps }
}

let serial = 0
/** One claimer's claim as the reader hands it over. */
const said = (pubkey: string, fields: Partial<SafetyClaimRead['claim']> = {}, signedAt = 100): SafetyClaimRead => ({
  pubkey, record: (++serial).toString(16).padStart(64, '0'), signedAt, hosts: ['example.com'],
  claim: { kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1, ...fields },
})

beforeEach(() => { serial = 0 })

describe('your requirements', () => {
  it('ship as nothing: no default document, no default voice, no default root', async () => {
    const { deps } = hive()
    expect(NO_SAFETY_REQUIREMENTS).toEqual({ levels: {} })
    expect(hasSafetyRequirements(NO_SAFETY_REQUIREMENTS)).toBe(false)
    expect(await heldSafetyRequirements(deps)).toEqual({ ok: true, requirements: { levels: {} }, sig: '' })
    expect(namedSafetyVoices(NO_SAFETY_REQUIREMENTS)).toEqual([])
  })

  it('name a voice by its key and the domain you say it speaks for', () => {
    expect(safetyVoice(ALICE.toUpperCase(), 'https://Alice.Example.com/')).toEqual({ key: ALICE, domain: 'alice.example.com' })
    expect(safetyVoice(ALICE)).toEqual({ key: ALICE, domain: '' })
    expect(safetyVoice('alice')).toBeNull()
    expect(safetyVoice(ALICE, 'not a domain')).toBeNull()
  })

  it('count a key once at a level, need one voice until you say more, and forget a level left empty', () => {
    let held = withSafetyVoice(NO_SAFETY_REQUIREMENTS, 'sealed', voice(BOB))
    held = withSafetyVoice(held, 'sealed', voice(ALICE, 'alice.com'))
    held = withSafetyVoice(held, 'sealed', voice(BOB, 'bob.com'))
    expect(held.levels.sealed).toEqual({ voices: [{ key: ALICE, domain: 'alice.com' }, { key: BOB, domain: 'bob.com' }], need: 1, heldBy: 'any-flag', tallies: [] })
    expect(withSafetyNeed(held, 'sealed', 2).levels.sealed!.need).toBe(2)
    // A number that is not a count, or a level nothing is required at, changes nothing.
    expect(withSafetyNeed(held, 'sealed', 0)).toBe(held)
    expect(withSafetyNeed(held, 'sealed', 1.5)).toBe(held)
    expect(withSafetyNeed(held, 'sealed-with-powers', 2)).toBe(held)
    expect(namedSafetyVoices(held)).toEqual([ALICE, BOB])
    const emptied = withoutSafetyVoice(withoutSafetyVoice(held, 'sealed', ALICE), 'sealed', BOB)
    expect(emptied).toEqual({ levels: {} })
    expect(withoutSafetyLevel(held, 'sealed')).toEqual({ levels: {} })
  })

  it('name a colony by its group mark, derived from its keeper\'s domain and its name', async () => {
    expect(safetyNodeMeaning('colony', 'Example.com', 'Makers')).toBe('colony:example.com:makers')
    expect(safetyNodeMeaning('community', 'example.com', 'first')).toBe('community:example.com:first')
    // The name is never left off, and a family that is not one names nothing.
    expect(safetyNodeMeaning('colony', 'example.com', '')).toBe('')
    expect(safetyNodeMeaning('root', 'example.com', 'makers')).toBe('')
    expect(safetyNodeMeaning('colony', 'not a domain', 'makers')).toBe('')
    const tally = await safetyTally('colony:example.com:makers', 5)
    expect(tally).toEqual({ node: await groupSignature('colony:example.com:makers'), name: 'colony:example.com:makers', minDomains: 5, maxFlaggingDomains: 0 })
    expect(tally!.node).toBe(await signText('group:colony:example.com:makers'))
    expect(await safetyTally('colony:Example.com:Makers', 5)).toBeNull()
    expect(await safetyTally('colony:example.com:makers', 0)).toBeNull()
    const held = withSafetyTally(NO_SAFETY_REQUIREMENTS, 'sealed', tally!)
    expect(held.levels.sealed).toMatchObject({ voices: [], tallies: [tally] })
    expect(withoutSafetyTally(held, 'sealed', tally!.node)).toEqual({ levels: {} })
  })
})

describe('the requirements document', () => {
  it('names each voice list by its signature, never inline (I2), in one spelling', async () => {
    const held = requiring('sealed', [voice(BOB), voice(ALICE, 'alice.com')], 2)
    const sealed = await sealSafetyRequirements(held)
    const list = await signText(safetyVoicesText(held.levels.sealed!.voices))
    expect(JSON.parse(new TextDecoder().decode(sealed.bytes))).toEqual({
      kind: 'safety-requirements', levels: { sealed: { voices: list, need: 2, heldBy: 'any-flag' } },
    })
    expect([...sealed.lists.keys()]).toEqual([list])
    expect(sealed.sig).toBe(await signBytes(sealed.bytes))
    // The same requirements, said in another order, are the same signature.
    const again = await sealSafetyRequirements(requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB)], 2))
    expect(again.sig).toBe(sealed.sig)
  })

  it('shares one voice list between two levels that count the same people', async () => {
    const both = requiring('sealed-with-powers', [voice(ALICE)], 1, requiring('sealed', [voice(ALICE)]))
    expect((await sealSafetyRequirements(both)).lists.size).toBe(1)
  })

  it('reads back whole, or not at all', async () => {
    const tally = (await safetyTally('colony:example.com:makers', 5, 1))!
    const held = withSafetyTally(requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB)], 2), 'sealed', tally)
    const sealed = await sealSafetyRequirements(held)
    const resource = async (sig: string) => sealed.lists.get(sig) ?? null
    expect(await openSafetyRequirements(sealed.bytes, resource)).toEqual(held)

    const doc = JSON.parse(new TextDecoder().decode(sealed.bytes)) as { levels: { sealed: Record<string, unknown> } }
    const changed = (fields: Record<string, unknown>, at: Record<string, unknown> = {}) =>
      encode(JSON.stringify({ ...doc, ...at, levels: { sealed: { ...doc.levels.sealed, ...fields } } }))
    // A voice list that is not held, or is not the bytes its name says.
    expect(await openSafetyRequirements(sealed.bytes, async () => null)).toBeNull()
    expect(await openSafetyRequirements(sealed.bytes, async () => encode(safetyVoicesText([voice(CAROL)])))).toBeNull()
    // A rule this reader does not know is never loosened by guessing.
    expect(await openSafetyRequirements(changed({ heldBy: 'no-flag' }), resource)).toBeNull()
    expect(await openSafetyRequirements(changed({ need: 0 }), resource)).toBeNull()
    // A node that is not the mark of the meaning beside it.
    expect(await openSafetyRequirements(changed({ tallies: [{ ...tally, node: 'd'.repeat(64) }] }), resource)).toBeNull()
    expect(await openSafetyRequirements(changed({}, { kind: 'safety-claim' }), resource)).toBeNull()
    expect(await openSafetyRequirements(encode(JSON.stringify({ kind: 'safety-requirements', levels: { 'runs-as-you': doc.levels.sealed } })), resource)).toBeNull()
  })

  it('takes a voice list in one spelling only', () => {
    const text = safetyVoicesText([voice(BOB), voice(ALICE, 'alice.com')])
    expect(parseSafetyVoices(text)).toEqual([{ key: ALICE, domain: 'alice.com' }, { key: BOB, domain: '' }])
    expect(parseSafetyVoices(JSON.stringify({ kind: 'safety-voices', voices: [{ key: BOB }, { key: ALICE }] }))).toBeNull()
    expect(parseSafetyVoices(JSON.stringify({ kind: 'safety-voices', voices: [{ key: 'alice' }] }))).toBeNull()
    expect(parseSafetyVoices('not json')).toBeNull()
  })
})

describe('keeping and publishing', () => {
  it('keeps the document and its voice lists in this hive, and reads them back', async () => {
    const { state, deps } = hive()
    const held = requiring('sealed', [voice(ALICE, 'alice.com')])
    const sig = await keepSafetyRequirements(held, deps)
    expect(sig).toBe((await sealSafetyRequirements(held)).sig)
    expect(state.heap.size).toBe(1)
    expect(await heldSafetyRequirements(deps)).toEqual({ ok: true, requirements: held, sig })
  })

  it('counts nothing when a kept document cannot be read whole', async () => {
    const { state, deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)]), deps)
    state.heap.clear()
    expect(await heldSafetyRequirements(deps)).toEqual({ ok: false })
    expect(await heldSafetyRequirements({ ...deps, document: async () => { throw new Error('the store is not open') } })).toEqual({ ok: false })
  })

  it('reaches no host when you set, change or read your requirements: only publishing does', async () => {
    const { deps } = hive()
    const reached: string[] = []
    const out: SafetyPublishDeps = {
      publish: async (host, atoms) => { reached.push(`publish ${host} ${atoms.size}`); return { ok: true } },
      stamp: async (host, key) => { reached.push(`stamp ${host} ${key}`); return { ok: true } },
      clear: async (host, key) => { reached.push(`clear ${host} ${key}`); return { ok: true } },
    }
    const held = requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB)], 2)
    await keepSafetyRequirements(held, deps)
    await heldSafetyRequirements(deps)
    expect(reached).toEqual([])

    const published = await publishSafetyRequirements('example.com', out, deps)
    const sealed = await sealSafetyRequirements(held)
    expect(published).toEqual({ ok: true, sig: sealed.sig })
    // The document and its one voice list, then your own index names the document.
    expect(reached).toEqual(['publish example.com 2', `stamp example.com ${SAFETY_REQUIREMENTS_MEANING}`])
    expect(SAFETY_REQUIREMENTS_MEANING).toBe('safety:requirements')
  })

  it('publishes nothing when you require nothing, or when the host or your index refuses', async () => {
    const { deps } = hive()
    const stamped: string[] = []
    const out: SafetyPublishDeps = {
      publish: async () => ({ ok: true }),
      stamp: async (_host, _key, sig) => { stamped.push(sig); return { ok: true } },
      clear: async () => ({ ok: true }),
    }
    expect(await publishSafetyRequirements('example.com', out, deps)).toEqual({ ok: false, problem: 'none' })
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)]), deps)
    expect(await publishSafetyRequirements('example.com', { ...out, publish: async () => ({ ok: false, error: 'host refused' }) }, deps)).toEqual({ ok: false, error: 'host refused' })
    expect(await publishSafetyRequirements('example.com', { ...out, stamp: async () => ({ ok: false, reason: 'no signer' }) }, deps)).toEqual({ ok: false, error: 'no signer' })
    expect(await publishSafetyRequirements('example.com', out, { ...deps, resource: async () => null })).toEqual({ ok: false, problem: 'unreadable' })
    expect(stamped).toEqual([])
  })

  it('withdraws by taking the key out of your own index, and says when there was none', async () => {
    const cleared: string[] = []
    expect(await withdrawSafetyRequirements('example.com', { clear: async (host, key) => { cleared.push(`${host} ${key}`); return { ok: true } } })).toEqual({ ok: true, changed: true })
    expect(cleared).toEqual(['example.com safety:requirements'])
    expect(await withdrawSafetyRequirements('example.com', { clear: async () => ({ ok: true, reason: 'unchanged' }) })).toEqual({ ok: true, changed: false })
    expect(await withdrawSafetyRequirements('example.com', { clear: async () => ({ ok: false, reason: 'no signer' }) })).toEqual({ ok: false, error: 'no signer' })
  })
})

describe('safetyOf', () => {
  it('meets nothing without requirements, whoever vouches: the level is shown', () => {
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB), said(CAROL)], NO_SAFETY_REQUIREMENTS)
    expect(answer).toMatchObject({ subject: SUBJECT, as: 'page', level: 'shown', met: null, unlisted: 3 })
    expect(answer.levels.map(level => [level.level, level.required, level.met])).toEqual([['sealed-with-powers', false, false], ['sealed', false, false]])
    expect(safetyOf(SUBJECT, 'page', [said(ALICE)], null).level).toBe('shown')
  })

  it('meets a level when enough of your voices vouch, and says who', () => {
    const held = requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB)], 2)
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB), said(CAROL)], held)
    expect(answer).toMatchObject({ level: 'sealed', met: 'sealed', unlisted: 1 })
    expect(answer.levels[1]).toMatchObject({
      level: 'sealed', required: true, met: true, need: 2, short: 0, held: false,
      vouched: [{ key: ALICE, domain: 'alice.com' }, { key: BOB, domain: '' }], flagged: [], unclear: [], silent: [],
      counted: { vouch: 2, flag: 0, of: 2 }, keys: { vouch: 2, flag: 0, unclear: 0, of: 2 },
    })
  })

  it('says what is missing: how many more, and which voices said nothing that counts', () => {
    const held = requiring('sealed', [voice(ALICE), voice(BOB), voice(CAROL)], 2)
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB, { verdict: 'unclear', level: 'shown' })], held)
    expect(answer).toMatchObject({ level: 'shown', met: null })
    expect(answer.levels[1]).toMatchObject({ met: false, short: 1, vouched: [{ key: ALICE }], unclear: [{ key: BOB }], silent: [{ key: CAROL }] })
  })

  it('never counts a stranger, however many there are', () => {
    const strangers = Array.from({ length: 50 }, (_, at) => said((at + 16).toString(16).padStart(64, 'e')))
    const answer = safetyOf(SUBJECT, 'page', [...strangers, said(ALICE)], requiring('sealed', [voice(ALICE), voice(BOB)], 2))
    expect(answer).toMatchObject({ level: 'shown', unlisted: 50 })
    expect(answer.levels[1]!.counted).toEqual({ vouch: 1, flag: 0, of: 2 })
  })

  it('is held back by one flag from a voice you listed, however many vouch', () => {
    const held = requiring('sealed', [voice(ALICE), voice(BOB), voice(CAROL)], 1)
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB), said(CAROL, { verdict: 'unsafe', level: 'shown', as: 'script' })], held)
    expect(answer).toMatchObject({ level: 'shown', met: null })
    expect(answer.levels[1]).toMatchObject({ met: false, held: true, short: 0, flagged: [{ key: CAROL }], counted: { vouch: 2, flag: 1, of: 3 } })
    // A stranger's flag holds nothing back: it is a number, never a rule.
    expect(safetyOf(SUBJECT, 'page', [said(ALICE), said(DAVE, { verdict: 'unsafe', level: 'shown' })], held)).toMatchObject({ level: 'sealed', unlisted: 1 })
  })

  it('counts domains, not keys: voices on one domain count once', () => {
    const held = requiring('sealed', [voice(ALICE, 'makers.com'), voice(BOB, 'makers.com'), voice(CAROL, 'other.com')], 2)
    const one = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB)], held)
    expect(one).toMatchObject({ level: 'shown' })
    expect(one.levels[1]).toMatchObject({ short: 1, counted: { vouch: 1, flag: 0, of: 2 }, keys: { vouch: 2, flag: 0, unclear: 0, of: 3 } })
    expect(safetyOf(SUBJECT, 'page', [said(ALICE), said(CAROL)], held)).toMatchObject({ level: 'sealed' })
    // A domain flags when any key on it flags, and then it does not vouch.
    const flagged = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB, { verdict: 'unsafe', level: 'shown' }), said(CAROL)], held)
    expect(flagged.levels[1]).toMatchObject({ met: false, held: true, counted: { vouch: 1, flag: 1, of: 2 } })
  })

  it('counts a vouch only for what it says the bytes are, and only up to its level', () => {
    const held = requiring('sealed-with-powers', [voice(ALICE)], 1, requiring('sealed', [voice(ALICE)]))
    expect(safetyOf(SUBJECT, 'script', [said(ALICE, { as: 'page' })], held)).toMatchObject({ level: 'shown' })
    expect(safetyOf(SUBJECT, 'page', [said(ALICE, { level: 'shown' })], held)).toMatchObject({ level: 'shown' })
    const sealed = safetyOf(SUBJECT, 'page', [said(ALICE)], held)
    expect(sealed).toMatchObject({ level: 'sealed', met: 'sealed' })
    expect(sealed.levels[0]).toMatchObject({ level: 'sealed-with-powers', met: false, silent: [{ key: ALICE }] })
  })

  it('reaches sealed-with-powers only for powers enough of your voices name', () => {
    const held = requiring('sealed-with-powers', [voice(ALICE), voice(BOB)], 2)
    const powered = (key: string, powers: string[]) => said(key, { level: 'sealed-with-powers', powers })
    const answer = safetyOf(SUBJECT, 'page', [powered(ALICE, ['camera', 'keep']), powered(BOB, ['keep'])], held)
    expect(answer).toMatchObject({ level: 'sealed-with-powers', met: 'sealed-with-powers' })
    expect(answer.levels[0]!.powers).toEqual(['keep'])
    const apart = safetyOf(SUBJECT, 'page', [powered(ALICE, ['camera']), powered(BOB, ['keep'])], held)
    expect(apart).toMatchObject({ level: 'shown' })
    expect(apart.levels[0]).toMatchObject({ met: false, powers: [], counted: { vouch: 2 } })
  })

  it('never reads a count from a colony: it is kept, reported unread, and adds nothing', async () => {
    const tally = (await safetyTally('colony:example.com:makers', 1))!
    const held = withSafetyTally(NO_SAFETY_REQUIREMENTS, 'sealed', tally)
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE), said(BOB)], held)
    expect(answer).toMatchObject({ level: 'shown', met: null })
    expect(answer.levels[1]).toMatchObject({ required: true, met: false, unread: [tally], counted: { vouch: 0, flag: 0, of: 0 } })
  })

  it('is a pure derivation: the same claims and requirements give the same answer, in any order', () => {
    const held = requiring('sealed', [voice(CAROL), voice(ALICE, 'alice.com'), voice(BOB)], 2)
    const claims = [said(ALICE), said(BOB, { verdict: 'unclear', level: 'shown' }), said(CAROL), said(DAVE)]
    const first = safetyOf(SUBJECT, 'page', claims, held)
    expect(safetyOf(SUBJECT, 'page', [...claims].reverse(), held)).toEqual(first)
    expect(JSON.stringify(safetyOf(SUBJECT, 'page', claims, held))).toBe(JSON.stringify(first))
    // A claim about other bytes is not about these.
    expect(safetyOf(SUBJECT, 'page', [said(ALICE, { subject: 'b'.repeat(64) })], held).levels[1]!.counted.vouch).toBe(0)
  })
})

// ── a world of hosts, as safety-claim.spec.ts builds one ───────────────────

type Host = { listing: string[] | null; indexes: Record<string, { roots: Record<string, string>; createdAt: number }>; heap: Map<string, Uint8Array> }
let world: Record<string, Host>
const host = (name: string): Host => (world[name] ??= { listing: null, indexes: {}, heap: new Map() })
const indexReads: string[] = []
const readDeps: SafetyReadDeps = {
  address: meaning => signText(meaning),
  listing: async name => { const listing = world[name]?.listing; return listing ? listing.map(key => `${key}\n`).join('') : null },
  index: async (name, pubkey) => { indexReads.push(`${name} ${pubkey}`); return world[name]?.indexes[pubkey] ?? null },
  bytes: async (name, sig) => world[name]?.heap.get(sig) ?? null,
}
/** A claim signed by `pubkey` on `on`: the record on the host, named in their index. Listed unless said otherwise. */
const claimOn = async (on: string, pubkey: string, fields: Record<string, unknown> = {}, at = 100, listed = true): Promise<string> => {
  const text = JSON.stringify({ kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1, ...fields })
  const sig = await signText(text)
  host(on).heap.set(sig, encode(text))
  host(on).indexes[pubkey] = { roots: { [`safety:${SUBJECT}`]: sig }, createdAt: at }
  if (listed) host(on).listing = [...(host(on).listing ?? []), pubkey]
  return sig
}

describe('the voices you name are read by key', () => {
  beforeEach(() => { world = {}; indexReads.length = 0 })

  it('finds a named voice a host does not list at all', async () => {
    await claimOn('example.com', ALICE, {}, 100, false)
    expect((await readSafetyClaims(SUBJECT, ['example.com'], readDeps)).claims).toEqual([])
    const reading = await readSafetyClaims(SUBJECT, ['example.com'], readDeps, [ALICE])
    expect(reading.claims.map(read => read.pubkey)).toEqual([ALICE])
    // The listing is discovery: this host listed nobody, and still was asked.
    expect(reading.listed).toEqual([])
  })

  it('finds a named voice pushed out of a listing by junk keys', async () => {
    const junk = Array.from({ length: CLAIMERS_PER_HOST }, (_, at) => at.toString(16).padStart(64, 'f'))
    await claimOn('example.com', ALICE)
    host('example.com').listing = [...junk, ALICE]
    expect((await readSafetyClaims(SUBJECT, ['example.com'], readDeps)).claims).toEqual([])
    expect((await readSafetyClaims(SUBJECT, ['example.com'], readDeps, [ALICE])).claims.map(read => read.pubkey)).toEqual([ALICE])
  })

  it('believes a named voice no more than a listed one: the record must hash and be about this subject', async () => {
    host('example.com').indexes[ALICE] = { roots: { [`safety:${SUBJECT}`]: 'd'.repeat(64) }, createdAt: 100 }
    host('example.com').heap.set('d'.repeat(64), encode('{"kind":"safety-claim"}'))
    expect((await readSafetyClaims(SUBJECT, ['example.com'], readDeps, [ALICE])).claims).toEqual([])
  })

  it('does not read silence on a host that never listed the voice as a withdrawal', async () => {
    await claimOn('one.example.com', ALICE, {}, 100)
    // A newer index of hers on another host, which never named this subject.
    host('two.example.com').indexes[ALICE] = { roots: { 'install:essentials': 'e'.repeat(64) }, createdAt: 200 }
    expect((await readSafetyClaims(SUBJECT, ['one.example.com', 'two.example.com'], readDeps, [ALICE])).claims.map(read => read.pubkey)).toEqual([ALICE])
    // Where the host listed her, a newer index that dropped the key still withdraws.
    host('two.example.com').listing = [ALICE]
    expect((await readSafetyClaims(SUBJECT, ['one.example.com', 'two.example.com'], readDeps, [ALICE])).claims).toEqual([])
  })

  it('asks each named key once per host, and takes no key that is not one', async () => {
    await claimOn('example.com', ALICE)
    await readSafetyClaims(SUBJECT, ['example.com'], readDeps, [ALICE, ALICE.toUpperCase(), 'alice', ''])
    expect(indexReads).toEqual([`example.com ${ALICE}`])
  })

  it('reads your requirements, asks for the voices they name, and answers', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB)], 2), deps)
    await claimOn('example.com', ALICE, {}, 100, false)
    await claimOn('example.com', BOB, {}, 100, false)
    await claimOn('example.com', CAROL)
    const read = await readSafetyOf(SUBJECT, ['example.com'], readDeps, deps)
    expect(read.reading.claims.map(each => each.pubkey)).toEqual([ALICE, BOB, CAROL])
    expect(read.answer('page')).toMatchObject({ level: 'sealed', met: 'sealed', unlisted: 1 })
    expect(read.answer('script')).toMatchObject({ level: 'shown' })
  })

  it('answers shown, and names nobody to ask, when a kept document cannot be read', async () => {
    const { state, deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)]), deps)
    state.heap.clear()
    await claimOn('example.com', ALICE, {}, 100, false)
    const read = await readSafetyOf(SUBJECT, ['example.com'], readDeps, deps)
    expect(read.requirements).toBeNull()
    expect(read.reading.claims).toEqual([])
    expect(read.answer('page')).toMatchObject({ level: 'shown', met: null })
  })
})

describe('requirement lines', () => {
  const none = { key: '', domain: '', need: 0, node: '', minDomains: 0, maxFlaggingDomains: 0 }

  it('reads a subject with the kind of thing it is asked about', () => {
    expect(parseSafetyArgs(`${SUBJECT} script`)).toEqual({ verb: 'read', subject: SUBJECT, host: '', as: 'script' })
    expect(parseSafetyArgs(`${SUBJECT} page on example.com`)).toEqual({ verb: 'read', subject: SUBJECT, host: 'example.com', as: 'page' })
  })

  it('shows, publishes and withdraws, and publishes nowhere by default', () => {
    expect(parseSafetyArgs('requirements')).toEqual({ verb: 'requirements', act: 'show', host: '' })
    expect(parseSafetyArgs('requirements publish on example.com')).toEqual({ verb: 'requirements', act: 'publish', host: 'example.com' })
    expect(parseSafetyArgs('requirements withdraw on example.com')).toEqual({ verb: 'requirements', act: 'withdraw', host: 'example.com' })
    expect(parseSafetyArgs('requirements publish')).toEqual({ verb: 'requirements', act: 'publish', host: '' })
    expect(parseSafetyArgs('requirements share')).toEqual({ verb: 'requirements', act: '', host: '' })
  })

  it('names a voice by key or as me, with the domain it speaks for', () => {
    expect(parseSafetyArgs(`require sealed voice ${ALICE} of alice.com`)).toEqual({ verb: 'require', level: 'sealed', what: 'voice', ...none, key: ALICE, domain: 'alice.com' })
    expect(parseSafetyArgs('require sealed-with-powers voice me')).toEqual({ verb: 'require', level: 'sealed-with-powers', what: 'voice', ...none, key: 'me' })
    expect(parseSafetyArgs(`drop sealed voice ${ALICE}`)).toEqual({ verb: 'drop', level: 'sealed', what: 'voice', ...none, key: ALICE })
    // Anything else after the key is not a voice line.
    expect(parseSafetyArgs(`require sealed voice ${ALICE} from alice.com`)).toMatchObject({ what: 'voice', key: '' })
    expect(parseSafetyArgs('require sealed voice alice')).toMatchObject({ what: 'voice', key: '' })
  })

  it('takes a count as a whole number, and a colony by its keeper\'s domain and name', () => {
    expect(parseSafetyArgs('require sealed need 2')).toEqual({ verb: 'require', level: 'sealed', what: 'need', ...none, need: 2 })
    expect(parseSafetyArgs('require sealed need two')).toMatchObject({ what: 'need', need: 0 })
    expect(parseSafetyArgs('require sealed colony Example.com:Makers domains 5 flags 1')).toEqual({
      verb: 'require', level: 'sealed', what: 'node', ...none, node: 'colony:example.com:makers', minDomains: 5, maxFlaggingDomains: 1,
    })
    expect(parseSafetyArgs('require sealed community example.com:first domains 3')).toMatchObject({ node: 'community:example.com:first', minDomains: 3, maxFlaggingDomains: 0 })
    expect(parseSafetyArgs('require sealed colony example.com:makers')).toMatchObject({ what: 'node', node: '' })
    expect(parseSafetyArgs('require sealed colony makers domains 5')).toMatchObject({ what: 'node', node: '' })
    expect(parseSafetyArgs('drop sealed colony example.com:makers')).toMatchObject({ verb: 'drop', what: 'node', node: 'colony:example.com:makers' })
  })

  it('has no level for running as you, and drops a whole level only when nothing more is said', () => {
    expect(parseSafetyArgs(`require runs-as-you voice ${ALICE}`)).toMatchObject({ level: '', what: '' })
    expect(parseSafetyArgs(`require shown voice ${ALICE}`)).toMatchObject({ level: '', what: '' })
    expect(parseSafetyArgs('drop sealed')).toMatchObject({ verb: 'drop', level: 'sealed', what: 'level' })
    expect(parseSafetyArgs('require sealed')).toMatchObject({ verb: 'require', level: 'sealed', what: '' })
    expect(parseSafetyArgs('drop sealed need 2')).toMatchObject({ what: '' })
  })
})
