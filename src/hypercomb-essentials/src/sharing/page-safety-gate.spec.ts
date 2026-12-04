// sharing/page-safety-gate.spec.ts — the page gate's third way through
// (documentation/community-safety-index.md, step 3, second half): a page held
// by the review gate may run SEALED when your requirements are met by the
// voices you named, and a "vouched by" line says why, or why not.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'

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

const { askPageSafety, forgetPageSafety, pageSafetyDecision, vouchedByLine, PAGE_SAFETY_REUSE_MS, PAGE_SAFETY_RETRY_MS } = await import('./page-safety-gate.js')
type PageSafetyDeps = import('./page-safety-gate.js').PageSafetyDeps
const { NO_SAFETY_REQUIREMENTS, keepSafetyRequirements, safetyVoice, withSafetyNeed, withSafetyVoice } = await import('./safety-requirements.js')
type SafetyRequirements = import('./safety-requirements.js').SafetyRequirements
type SafetyRequirementsDeps = import('./safety-requirements.js').SafetyRequirementsDeps
const { safetyOf } = await import('./safety-of.js')
type SafetyClaimRead = import('./safety-claim.js').SafetyClaimRead
type SafetyReadDeps = import('./safety-claim.js').SafetyReadDeps

const SUBJECT = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const CHECKED = 'c'.repeat(64)
const ALICE = '1'.repeat(64), BOB = '2'.repeat(64), CAROL = '3'.repeat(64), STRANGER = '5'.repeat(64)
const KEY = `safety:${SUBJECT}`

const encode = (text: string): Uint8Array => new TextEncoder().encode(text)
const signBytes = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const signText = (text: string): Promise<string> => signBytes(encode(text))
const claimText = (fields: Record<string, unknown> = {}): string => JSON.stringify({
  kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1_764_300_000_000, ...fields,
})

const voice = (key: string, domain = '') => safetyVoice(key, domain)!
const requiring = (level: 'sealed' | 'sealed-with-powers', voices: ReturnType<typeof voice>[], need = 1, from: SafetyRequirements = NO_SAFETY_REQUIREMENTS): SafetyRequirements =>
  withSafetyNeed(voices.reduce((held, each) => withSafetyVoice(held, level, each), from), level, need)

let serial = 0
const said = (pubkey: string, fields: Partial<SafetyClaimRead['claim']> = {}, signedAt = 100): SafetyClaimRead => ({
  pubkey, record: (++serial).toString(16).padStart(64, '0'), signedAt, hosts: ['example.com'],
  claim: { kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1, ...fields },
})
const decide = (claims: SafetyClaimRead[], requirements: SafetyRequirements | null) =>
  pageSafetyDecision(SUBJECT, safetyOf(SUBJECT, 'page', claims, requirements))

// ── a hive and a world of hosts, for the live ask ──────────────────────────

const hive = () => {
  const state = { document: null as Uint8Array | null, heap: new Map<string, Uint8Array>(), reads: 0 }
  const deps: SafetyRequirementsDeps = {
    document: async () => { state.reads += 1; return state.document },
    keepDocument: async bytes => { state.document = bytes; return true },
    resource: async sig => state.heap.get(sig) ?? null,
    keepResource: async bytes => { const sig = await signBytes(bytes); state.heap.set(sig, bytes); return sig },
  }
  return { state, deps }
}

type Host = {
  listing: string[] | null; indexes: Record<string, { roots: Record<string, string>; createdAt: number }>; heap: Map<string, Uint8Array>
  /** The host answers nothing. */
  down?: boolean
}
let world: Record<string, Host>
const host = (name: string): Host => (world[name] ??= { listing: null, indexes: {}, heap: new Map() })
const put = async (on: string, text: string): Promise<string> => {
  const sig = await signText(text)
  host(on).heap.set(sig, encode(text))
  return sig
}
const asked: string[] = []
const unreachable = (name: string): void => { if (world[name]?.down) throw new Error('unreachable') }
const read: SafetyReadDeps = {
  address: meaning => signText(meaning),
  listing: async (name, address) => { asked.push(`listing ${name}`); unreachable(name); const listing = world[name]?.listing; return listing ? listing.join('\n') : null },
  index: async (name, pubkey) => { asked.push(`index ${name} ${pubkey.slice(0, 1)}`); unreachable(name); return world[name]?.indexes[pubkey] ?? null },
  bytes: async (name, sig) => { unreachable(name); return world[name]?.heap.get(sig) ?? null },
}
let clock = 1_000_000
const live = (store: SafetyRequirementsDeps, hosts: string[] = ['one.example']): PageSafetyDeps => ({
  store, read, hosts: async () => hosts, now: () => clock,
})

beforeEach(() => {
  serial = 0
  world = {}
  asked.length = 0
  clock = 1_000_000
  forgetPageSafety()
})

describe('pageSafetyDecision: the most a page may do', () => {
  it('with no requirements, nobody\'s word lets it run: shown', () => {
    for (const requirements of [NO_SAFETY_REQUIREMENTS, null]) {
      const decision = decide([said(ALICE), said(BOB)], requirements)
      expect(decision).toMatchObject({ level: 'shown', runs: false, powers: [], why: 'weighed' })
    }
    expect(pageSafetyDecision(SUBJECT, null)).toMatchObject({ level: 'shown', runs: false, why: 'unread' })
  })

  it('sealed: your rule is met, so it runs sealed', () => {
    const decision = decide([said(ALICE), said(BOB)], requiring('sealed', [voice(ALICE), voice(BOB)], 2))
    expect(decision).toMatchObject({ subject: SUBJECT, level: 'sealed', runs: true, powers: [], why: 'weighed' })
  })

  it('sealed-with-powers: met only with powers enough voices name; the powers are named, never granted', () => {
    const requirements = requiring('sealed-with-powers', [voice(ALICE), voice(BOB)], 2, requiring('sealed', [voice(ALICE)], 1))
    const powered = decide([
      said(ALICE, { level: 'sealed-with-powers', powers: ['camera', 'keep'] }),
      said(BOB, { level: 'sealed-with-powers', powers: ['keep'] }),
    ], requirements)
    expect(powered).toMatchObject({ level: 'sealed-with-powers', runs: true, powers: ['keep'] })
    // Voices behind different powers do not add up: the gate falls to sealed, which Alice alone meets.
    const apart = decide([
      said(ALICE, { level: 'sealed-with-powers', powers: ['camera'] }),
      said(BOB, { level: 'sealed-with-powers', powers: ['keep'] }),
    ], requirements)
    expect(apart).toMatchObject({ level: 'sealed', runs: true, powers: [] })
  })

  it('not enough voices: shown', () => {
    expect(decide([said(ALICE)], requiring('sealed', [voice(ALICE), voice(BOB)], 2))).toMatchObject({ level: 'shown', runs: false })
  })

  it('a flag from a voice you listed holds it back, however many vouch', () => {
    const requirements = requiring('sealed', [voice(ALICE), voice(BOB), voice(CAROL)], 2)
    const decision = decide([said(ALICE), said(BOB), said(CAROL, { verdict: 'unsafe', level: 'shown' })], requirements)
    expect(decision).toMatchObject({ level: 'shown', runs: false })
    // Also when the flag is only on another host, behind a newer vouch from the same voice.
    const elsewhere = decide([said(ALICE), said(BOB, {}, 300), said(BOB, { verdict: 'unsafe', level: 'shown' }, 100)], requiring('sealed', [voice(ALICE), voice(BOB)], 1))
    expect(elsewhere).toMatchObject({ level: 'shown', runs: false })
  })

  it('a flag from a voice you listed at any level holds it back, whatever another level meets', () => {
    // Carol is listed for sealed, Alice and Bob for sealed-with-powers: Carol's flag holds the page.
    const above = requiring('sealed-with-powers', [voice(ALICE), voice(BOB)], 2, requiring('sealed', [voice(CAROL)], 1))
    const powered = [said(ALICE, { level: 'sealed-with-powers', powers: ['keep'] }), said(BOB, { level: 'sealed-with-powers', powers: ['keep'] })]
    expect(decide(powered, above)).toMatchObject({ level: 'sealed-with-powers', runs: true })
    expect(decide([...powered, said(CAROL, { verdict: 'unsafe', level: 'shown' })], above)).toMatchObject({ level: 'shown', runs: false, why: 'weighed' })
    // And the other way: a flag from a voice listed only for sealed-with-powers holds a page sealed is met for.
    const below = requiring('sealed-with-powers', [voice(BOB, 'bob.com')], 1, requiring('sealed', [voice(ALICE, 'alice.com')], 1))
    expect(decide([said(ALICE)], below)).toMatchObject({ level: 'sealed', runs: true })
    const held = decide([said(ALICE), said(BOB, { verdict: 'unsafe', level: 'shown' })], below)
    expect(held).toMatchObject({ level: 'shown', runs: false })
    expect(vouchedByLine(held)).toEqual({ tone: 'held', text: 'Held: 1 of the 1 voices you require for sealed. Flagged by bob.com.' })
  })

  it('a stranger\'s vouch counts for nothing, and a stranger\'s flag holds nothing back', () => {
    const requirements = requiring('sealed', [voice(ALICE)], 1)
    expect(decide([said(STRANGER), said(BOB)], requirements)).toMatchObject({ level: 'shown', runs: false })
    expect(decide([said(ALICE), said(STRANGER, { verdict: 'unsafe', level: 'shown' })], requirements)).toMatchObject({ level: 'sealed', runs: true })
  })

  it('a vouch for other bytes, or for another kind of thing, does not count', () => {
    const requirements = requiring('sealed', [voice(ALICE)], 1)
    expect(decide([said(ALICE, { as: 'script' })], requirements)).toMatchObject({ level: 'shown', runs: false })
    expect(decide([said(ALICE, { subject: OTHER })], requirements)).toMatchObject({ level: 'shown', runs: false })
    // An answer about other bytes or another kind is never taken for this page.
    const script = safetyOf(SUBJECT, 'script', [said(ALICE, { as: 'script' })], requirements)
    expect(script.level).toBe('sealed')
    expect(pageSafetyDecision(SUBJECT, script)).toMatchObject({ level: 'shown', runs: false })
    expect(pageSafetyDecision(OTHER, safetyOf(SUBJECT, 'page', [said(ALICE)], requirements))).toMatchObject({ runs: false })
  })

  it('an answer whose level its own why does not bear out is shown', () => {
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE)], requiring('sealed', [voice(ALICE)], 1))
    const flagged = { ...answer, levels: answer.levels.map(level => level.level === 'sealed' ? { ...level, held: true } : level) }
    expect(pageSafetyDecision(SUBJECT, flagged)).toMatchObject({ runs: false })
    const loud = { ...answer, level: 'sealed-with-powers' as const }
    expect(pageSafetyDecision(SUBJECT, loud)).toMatchObject({ runs: false })
  })

  it('takes no level the answer does not bear out: required, met, with powers, and no flag at any level', () => {
    const requirements = requiring('sealed', [voice(ALICE)], 1)
    const answer = safetyOf(SUBJECT, 'page', [said(ALICE)], requirements)
    const at = (patch: (level: typeof answer.levels[number]) => object) =>
      pageSafetyDecision(SUBJECT, { ...answer, levels: answer.levels.map(level => level.level === 'sealed' ? { ...level, ...patch(level) } : level) })
    expect(pageSafetyDecision(SUBJECT, answer)).toMatchObject({ level: 'sealed', runs: true })
    expect(at(() => ({ required: false }))).toMatchObject({ runs: false, why: 'weighed' })
    expect(at(() => ({ met: false }))).toMatchObject({ runs: false, why: 'weighed' })
    expect(at(() => ({ flagged: [voice(CAROL)] }))).toMatchObject({ runs: false, why: 'weighed' })
    // A flag the answer names at a level you do not require holds the page too.
    const elsewhere = { ...answer, levels: answer.levels.map(level => level.level === 'sealed-with-powers' ? { ...level, flagged: [voice(CAROL)] } : level) }
    expect(pageSafetyDecision(SUBJECT, elsewhere)).toMatchObject({ runs: false })
    // sealed-with-powers is taken only with the powers enough voices name.
    const powered = safetyOf(SUBJECT, 'page', [said(ALICE, { level: 'sealed-with-powers', powers: ['keep'] })], requiring('sealed-with-powers', [voice(ALICE)], 1))
    expect(pageSafetyDecision(SUBJECT, powered)).toMatchObject({ level: 'sealed-with-powers', runs: true, powers: ['keep'] })
    const bare = { ...powered, levels: powered.levels.map(level => ({ ...level, powers: [] })) }
    expect(pageSafetyDecision(SUBJECT, bare)).toMatchObject({ runs: false })
    // No answer, or a subject that is no signature: nothing was weighed.
    expect(pageSafetyDecision(SUBJECT, null)).toMatchObject({ runs: false, why: 'unread' })
    expect(pageSafetyDecision('not a signature', answer)).toMatchObject({ runs: false, why: 'unread' })
  })

  it('a flag another host holds about another kind of thing holds the page, behind a newer vouch as a page', () => {
    const requirements = requiring('sealed', [voice(ALICE), voice(BOB)], 1)
    const decision = decide([said(ALICE), said(BOB, {}, 300), said(BOB, { verdict: 'unsafe', level: 'shown', as: 'script' }, 100)], requirements)
    expect(decision).toMatchObject({ level: 'shown', runs: false })
  })

  it('never says more than sealed-with-powers: there is no "runs as you"', () => {
    const decision = decide([said(ALICE, { level: 'sealed-with-powers', powers: ['keep'] })], requiring('sealed-with-powers', [voice(ALICE)], 1))
    expect(['shown', 'sealed', 'sealed-with-powers']).toContain(decision.level)
  })
})

describe('the "vouched by" line', () => {
  it('names who vouched and which rule that met', () => {
    const decision = decide([said(ALICE), said(BOB)], requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB, 'bob.com')], 2))
    expect(vouchedByLine(decision)).toEqual({
      tone: 'runs', text: 'Runs sealed: vouched for by alice.com, bob.com, which meets your rule of 2 of your 2 voices for sealed.',
    })
  })

  it('counts a domain once, and names a voice with no domain by enough of its key', () => {
    const decision = decide([said(ALICE), said(BOB), said(CAROL)], requiring('sealed', [voice(ALICE, 'one.com'), voice(BOB, 'one.com'), voice(CAROL)], 2))
    expect(vouchedByLine(decision)!.text).toBe(`Runs sealed: vouched for by one.com, ${CAROL.slice(0, 12)}…, which meets your rule of 2 of your 2 voices for sealed.`)
  })

  it('says powers were vouched for and are not given', () => {
    const decision = decide([said(ALICE, { level: 'sealed-with-powers', powers: ['keep'] })], requiring('sealed-with-powers', [voice(ALICE, 'alice.com')], 1))
    expect(vouchedByLine(decision)).toMatchObject({ tone: 'runs' })
    expect(vouchedByLine(decision)!.text).toBe('Runs sealed: vouched for by alice.com, which meets your rule of 1 of your 1 voices for sealed-with-powers, and enough of them name the powers keep. A sealed page is not given powers yet, so it runs with none.')
  })

  it('held: how far short, and who flagged; a stranger is never named', () => {
    const requirements = requiring('sealed', [voice(ALICE, 'alice.com'), voice(BOB, 'bob.com'), voice(CAROL, 'carol.com')], 2)
    const decision = decide([said(ALICE), said(CAROL, { verdict: 'unsafe', level: 'shown' }), said(STRANGER)], requirements)
    expect(vouchedByLine(decision)).toEqual({ tone: 'held', text: 'Held: 1 of the 2 voices you require for sealed. Flagged by carol.com.' })
  })

  it('held: measured against the lowest level you require, naming every voice that flagged', () => {
    const requirements = requiring('sealed-with-powers', [voice(ALICE, 'alice.com'), voice(BOB, 'bob.com')], 2, requiring('sealed', [voice(ALICE, 'alice.com'), voice(CAROL, 'carol.com')], 2))
    expect(vouchedByLine(decide([said(ALICE)], requirements))).toEqual({ tone: 'held', text: 'Held: 1 of the 2 voices you require for sealed.' })
    // Bob is listed only for sealed-with-powers: his flag is named on the sealed line all the same.
    const flagged = decide([said(ALICE), said(CAROL), said(BOB, { verdict: 'unsafe', level: 'shown' })], requirements)
    expect(vouchedByLine(flagged)).toEqual({ tone: 'held', text: 'Held: 2 of the 2 voices you require for sealed. Flagged by bob.com.' })
  })

  it('says why nothing was weighed, and says nothing at all to a hive that set no requirements', () => {
    const shown = (why: 'no-requirements' | 'unreadable' | 'no-hosts' | 'unread', unread: string[] = []) =>
      vouchedByLine({ subject: SUBJECT, level: 'shown', runs: false, powers: [], why, answer: null, requirements: '', unread })
    expect(shown('no-requirements')).toBeNull()
    expect(shown('unreadable')).toMatchObject({ tone: 'held', text: expect.stringContaining('could not be read whole') })
    expect(shown('no-hosts')!.text).toContain('knows no host to ask')
    expect(shown('unread')!.text).toBe('Not run on anyone\'s word: the hosts could not be read just now.')
    expect(shown('unread', ['one.example', 'two.example'])!.text).toBe('Not run on anyone\'s word: one.example, two.example could not be read just now, and a voice you named may have spoken there.')
  })
})

describe('askPageSafety: the live ask', () => {
  it('a hive that set nothing asks no host anything, and the page is shown', async () => {
    const { deps } = hive()
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ level: 'shown', runs: false, why: 'no-requirements' })
    expect(asked).toEqual([])
  })

  it('requirements kept but unreadable: shown, and no host is asked', async () => {
    const { state, deps } = hive()
    state.document = encode('{"kind":"safety-requirements","levels":{"sealed":{"voices":"' + 'd'.repeat(64) + '","need":1,"heldBy":"any-flag"}}}')
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: false, why: 'unreadable' })
    expect(asked).toEqual([])
  })

  it('reads your voices by key and runs sealed when they meet your rule', async () => {
    const { deps } = hive()
    expect(await keepSafetyRequirements(requiring('sealed', [voice(ALICE, 'alice.com')], 1), deps)).toBeTruthy()
    // Alice is not listed by the host: she is read by her key.
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    const decision = await askPageSafety(SUBJECT, live(deps))
    expect(decision).toMatchObject({ level: 'sealed', runs: true, why: 'weighed' })
    expect(vouchedByLine(decision)!.text).toBe('Runs sealed: vouched for by alice.com, which meets your rule of 1 of your 1 voices for sealed.')
  })

  it('a flag on another host holds it back, whatever the newest index says', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE, 'alice.com')], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' })) }, createdAt: 10 }
    host('two.example').indexes[ALICE] = { roots: { [KEY]: await put('two.example', claimText()) }, createdAt: 99 }
    const decision = await askPageSafety(SUBJECT, live(deps, ['one.example', 'two.example']))
    expect(decision).toMatchObject({ level: 'shown', runs: false })
    expect(vouchedByLine(decision)!.text).toContain('Flagged by alice.com.')
  })

  it('a stranger the host lists does not count, and is never read', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').listing = [STRANGER]
    host('one.example').indexes[STRANGER] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    const decision = await askPageSafety(SUBJECT, live(deps))
    expect(decision).toMatchObject({ level: 'shown', runs: false, why: 'weighed' })
    expect(asked).toEqual(['listing one.example', 'index one.example 1'])
  })

  it('no host to ask: shown', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    expect(await askPageSafety(SUBJECT, live(deps, []))).toMatchObject({ runs: false, why: 'no-hosts' })
  })

  it('a read that fails is shown, reused only briefly, and asked again after', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    const failing: PageSafetyDeps = { ...live(deps), read: { ...read, address: async () => { throw new Error('down') } } }
    expect(await askPageSafety(SUBJECT, failing)).toMatchObject({ runs: false, why: 'unread' })
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    // Held for a moment: reusing a failure never lets anything run.
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: false, why: 'unread' })
    expect(asked).toEqual([])
    clock += PAGE_SAFETY_RETRY_MS
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: true })
  })

  it('a host that cannot be read for one of your voices holds the page, and the line names it', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE, 'alice.com')], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    host('two.example').down = true                                         // may hold her flag
    const decision = await askPageSafety(SUBJECT, live(deps, ['one.example', 'two.example']))
    expect(decision).toMatchObject({ level: 'shown', runs: false, why: 'unread', unread: ['two.example'] })
    expect(vouchedByLine(decision)!.text).toBe('Not run on anyone\'s word: two.example could not be read just now, and a voice you named may have spoken there.')
  })

  it('a record of one of your voices that no host serves holds the page', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 30 }
    host('two.example').indexes[ALICE] = { roots: { [KEY]: 'e'.repeat(64) }, createdAt: 10 }   // an older record nobody serves: maybe a flag
    expect(await askPageSafety(SUBJECT, live(deps, ['one.example', 'two.example']))).toMatchObject({ runs: false, why: 'unread', unread: ['two.example'] })
  })

  it('hosts that never answer hold the page once the deadline passes', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    const stalled: PageSafetyDeps = { ...live(deps), read: { ...read, index: () => new Promise(() => void 0) }, deadlineMs: 20 }
    expect(await askPageSafety(SUBJECT, stalled)).toMatchObject({ level: 'shown', runs: false, why: 'unread', unread: [] })
  })

  it('tells the surface it is asking, under which requirements, and not when an answer is reused', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    const told: string[] = []
    const first = await askPageSafety(SUBJECT, live(deps), sig => told.push(sig))
    expect(first).toMatchObject({ runs: true })
    expect(first.requirements).toMatch(/^[a-f0-9]{64}$/)
    expect(told).toEqual([first.requirements])
    expect(await askPageSafety(SUBJECT, live(deps), sig => told.push(sig))).toBe(first)
    expect(told).toHaveLength(1)
    // Other requirements: another document, so another signature, told before the hosts are asked.
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE), voice(BOB)], 2), deps)
    const second = await askPageSafety(SUBJECT, live(deps), sig => told.push(sig))
    expect(told).toEqual([first.requirements, second.requirements])
    expect(second.requirements).not.toBe(first.requirements)
    // A surface that throws is not the gate's trouble.
    forgetPageSafety()
    expect(await askPageSafety(SUBJECT, live(deps), () => { throw new Error('the surface') })).toMatchObject({ runs: false, why: 'weighed' })
  })

  it('tells a pass that joins an ask still waiting on the hosts, under which requirements', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    let open!: () => void
    const waiting = new Promise<void>(resolve => { open = resolve })
    const slow: PageSafetyDeps = { ...live(deps), read: { ...read, index: async (name, pubkey) => { await waiting; return read.index(name, pubkey) } } }
    const told: string[] = []
    const first = askPageSafety(SUBJECT, slow, sig => told.push(`first ${sig}`))
    try {
      await vi.waitFor(() => expect(told).toHaveLength(1))
      const joining = askPageSafety(SUBJECT, slow, sig => told.push(`joined ${sig}`))
      await vi.waitFor(() => expect(told).toHaveLength(2))
      expect(told.map(each => each.split(' ')[0])).toEqual(['first', 'joined'])
      open()
      expect(await joining).toBe(await first)
    } finally { open() }
    const answer = await first
    // Once answered, a reuse tells nobody.
    expect(await askPageSafety(SUBJECT, slow, sig => told.push(`late ${sig}`))).toBe(answer)
    expect(told).toEqual([`first ${answer.requirements}`, `joined ${answer.requirements}`])
  })

  it('a clock that stepped back does not keep an answer', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    await askPageSafety(SUBJECT, live(deps))
    const before = asked.length
    clock -= 1_000
    await askPageSafety(SUBJECT, live(deps))
    expect(asked.length).toBeGreaterThan(before)
  })

  it('reuses an answer briefly, and asks again once what you require changes', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: true })
    const first = asked.length
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: true })
    expect(asked.length).toBe(first)
    // Tighter requirements: a new document, so a new ask, at once.
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE), voice(BOB)], 2), deps)
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: false })
    expect(asked.length).toBeGreaterThan(first)
    // And past the reuse window, the hosts are asked again.
    const before = asked.length
    clock += PAGE_SAFETY_REUSE_MS
    await askPageSafety(SUBJECT, live(deps))
    expect(asked.length).toBeGreaterThan(before)
  })

  it('weighs with the requirements it is kept under, even when they change while the hosts are asked', async () => {
    const { deps } = hive()
    const tight = requiring('sealed', [voice(ALICE), voice(BOB)], 2)
    const loose = requiring('sealed', [voice(ALICE)], 1)
    await keepSafetyRequirements(tight, deps)
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    // While the hosts are being asked, the participant loosens what they require.
    let loosened = false
    const racing: PageSafetyDeps = {
      ...live(deps),
      hosts: async () => {
        if (!loosened) { loosened = true; await keepSafetyRequirements(loose, deps) }
        return ['one.example']
      },
    }
    expect(await askPageSafety(SUBJECT, racing)).toMatchObject({ runs: false })   // weighed under the tight rule it was asked with
    expect(await askPageSafety(SUBJECT, racing)).toMatchObject({ runs: true })    // the loose document is a new ask
    // Back to the tight rule within the minute: the answer reused is the tight one.
    await keepSafetyRequirements(tight, deps)
    expect(await askPageSafety(SUBJECT, racing)).toMatchObject({ runs: false })
  })

  it('reads what you require without creating its pool', async () => {
    const opened: string[] = [], created: string[] = []
    const store = {
      getPool: async (meaning: string) => { created.push(meaning); return {} },
      openPool: async (meaning: string) => { opened.push(meaning); return null },
      getPoolDoc: async () => null,
    }
    const ioc = (window as unknown as { ioc: unknown }).ioc
    ;(window as unknown as { ioc: unknown }).ioc = { register: () => void 0, get: (key: string) => (key === '@hypercomb.social/Store' ? store : undefined) }
    try {
      const decision = await askPageSafety(SUBJECT)
      expect(decision).toMatchObject({ runs: false, why: 'no-requirements' })
      expect(vouchedByLine(decision)).toBeNull()
      expect(opened).toEqual(['safety:requirements'])
      expect(created).toEqual([])
    } finally {
      ;(window as unknown as { ioc: unknown }).ioc = ioc
    }
  })

  it('a subject that is not a signature asks nothing', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    expect(await askPageSafety('my-page', live(deps))).toMatchObject({ runs: false, why: 'unread' })
    expect(asked).toEqual([])
  })

  it('waits out the retry window counted from when an unread answer came, not when it was asked', async () => {
    const { deps } = hive()
    await keepSafetyRequirements(requiring('sealed', [voice(ALICE)], 1), deps)
    host('one.example').down = true
    // The hosts take 16 s to fail: longer than the retry window.
    const slow: PageSafetyDeps = { ...live(deps), hosts: async () => { clock += 16_000; return ['one.example'] } }
    expect(await askPageSafety(SUBJECT, slow)).toMatchObject({ runs: false, why: 'unread' })
    const before = asked.length
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: false, why: 'unread' })
    expect(asked.length).toBe(before)
    clock += PAGE_SAFETY_RETRY_MS
    expect(await askPageSafety(SUBJECT, live(deps))).toMatchObject({ runs: false, why: 'unread' })
    expect(asked.length).toBeGreaterThan(before)
  })
})
