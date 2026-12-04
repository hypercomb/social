// sharing/safety-claim.spec.ts — the safety claim (documentation/
// community-safety-index.md, step 2): the record, its key in the claimer's
// index, signing, and the reader that asks every host and believes only what
// it can check again.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'

const known = { network: [] as string[], carried: [] as string[], marked: [] as string[], bound: [] as string[] }

vi.mock('./hive-pointer.js', () => ({
  fetchHiveIndex: async () => ({ ok: false, reason: 'http', status: 404 }),
  setHiveRoot: async () => ({ ok: true }),
}))
vi.mock('./network-hosts.js', () => ({ networkHosts: async () => known.network }))
vi.mock('./community-hosts.js', () => ({
  listCommunityHosts: async () => known.carried,
  listZoneBindings: async () => known.bound.map(zone => ({ zone })),
}))
vi.mock('./publish-branch.js', () => ({ nodesFor: async () => known.marked }))

;(window as unknown as { ioc: unknown }).ioc = { register: () => void 0, get: () => undefined }

const {
  SAFETY_LEVELS, defaultSafetyLevel, knownSafetyHosts, parseSafetyClaim, readChecked, readSafetyClaims, safetyClaimRecord,
  safetyClaimText, safetyHostsOf, safetyKey, signSafetyClaim,
} = await import('./safety-claim.js')
type SafetyReadDeps = import('./safety-claim.js').SafetyReadDeps
type SafetySignDeps = import('./safety-claim.js').SafetySignDeps
const { parseSafetyArgs } = await import('./safety.queen.js')

const SUBJECT = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const CHECKED = 'c'.repeat(64)
const ALICE = '1'.repeat(64), BOB = '2'.repeat(64), CAROL = '3'.repeat(64)

const signText = (text: string): Promise<string> => SignatureService.sign(new TextEncoder().encode(text).buffer as ArrayBuffer)
const claimText = (fields: Record<string, unknown> = {}): string => JSON.stringify({
  kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1_764_300_000_000, ...fields,
})

// ── a world of hosts ───────────────────────────────────────────────────────

type Host = {
  /** What the host lists at the subject's pool; null for no pool there. */
  listing: string[] | null
  indexes: Record<string, { roots: Record<string, string>; createdAt: number }>
  heap: Map<string, Uint8Array>
  /** The host answers nothing: its listing, indexes and bytes all fail. */
  down?: boolean
  /** Only its listing fails. */
  listingDown?: boolean
}
let world: Record<string, Host>
const host = (name: string): Host => (world[name] ??= { listing: null, indexes: {}, heap: new Map() })
const put = async (on: string, text: string): Promise<string> => {
  const sig = await signText(text)
  host(on).heap.set(sig, new TextEncoder().encode(text))
  return sig
}
const asked: string[] = []
const indexed: string[] = []
const deps: SafetyReadDeps = {
  address: meaning => signText(meaning),
  listing: async (name, address) => {
    asked.push(`${name} ${address}`)
    if (world[name]?.down || world[name]?.listingDown) throw new Error('unreachable')
    const listing = world[name]?.listing
    return listing ? listing.map(key => `${key}\n`).join('') : null
  },
  index: async (name, pubkey) => {
    indexed.push(`${name} ${pubkey.slice(0, 1)}`)
    if (world[name]?.down) throw new Error('unreachable')
    return world[name]?.indexes[pubkey] ?? null
  },
  bytes: async (name, sig) => {
    if (world[name]?.down) throw new Error('unreachable')
    return world[name]?.heap.get(sig) ?? null
  },
}

beforeEach(() => {
  world = {}
  asked.length = 0
  indexed.length = 0
  known.network = []; known.carried = []; known.marked = []; known.bound = []
})

describe('the safety-claim record', () => {
  it('is the eight fields of the design, in one spelling', () => {
    const made = safetyClaimRecord({ subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1_764_300_000_000 })
    expect(made).toEqual({ ok: true, record: { kind: 'safety-claim', subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: [], checked: CHECKED, at: 1_764_300_000_000 } })
    if (!made.ok) return
    expect(Object.keys(JSON.parse(safetyClaimText(made.record)))).toEqual(['kind', 'subject', 'as', 'verdict', 'level', 'powers', 'checked', 'at'])
    expect(parseSafetyClaim(safetyClaimText(made.record), SUBJECT)).toEqual(made.record)
  })

  it('holds what was checked as a signature, never as inline text (I2)', () => {
    const base = { subject: SUBJECT, as: 'page', verdict: 'safe', at: 1 }
    expect(safetyClaimRecord({ ...base, checked: 'I read every script by hand' })).toEqual({ ok: false, problem: 'checked' })
    expect(safetyClaimRecord({ ...base, checked: { text: 'read by hand' } })).toEqual({ ok: false, problem: 'checked' })
    expect(parseSafetyClaim(claimText({ checked: 'I read every script by hand' }), SUBJECT)).toBeNull()
  })

  it('names each field that is wrong', () => {
    const good = { subject: SUBJECT, as: 'page', verdict: 'safe', checked: CHECKED, at: 1 }
    expect(safetyClaimRecord({ ...good, subject: 'my-page' })).toEqual({ ok: false, problem: 'subject' })
    expect(safetyClaimRecord({ ...good, as: 'bee' })).toEqual({ ok: false, problem: 'as' })
    expect(safetyClaimRecord({ ...good, verdict: 'accept' })).toEqual({ ok: false, problem: 'verdict' })
    expect(safetyClaimRecord({ ...good, level: 'trusted' })).toEqual({ ok: false, problem: 'level' })
    expect(safetyClaimRecord({ ...good, at: Number.NaN })).toEqual({ ok: false, problem: 'at' })
  })

  it('has no level for running as the participant: community trust never grants it', () => {
    expect([...SAFETY_LEVELS]).toEqual(['shown', 'sealed', 'sealed-with-powers'])
    for (const level of ['runs-as-you', 'as-you', 'own', 'full']) {
      expect(safetyClaimRecord({ subject: SUBJECT, as: 'page', verdict: 'safe', level, checked: CHECKED, at: 1 })).toEqual({ ok: false, problem: 'level' })
      expect(parseSafetyClaim(claimText({ level }), SUBJECT)).toBeNull()
    }
  })

  it('names powers exactly when the level carries them', () => {
    const good = { subject: SUBJECT, as: 'page', verdict: 'safe', checked: CHECKED, at: 1 }
    expect(safetyClaimRecord({ ...good, level: 'sealed', powers: ['camera'] })).toEqual({ ok: false, problem: 'powers' })
    expect(safetyClaimRecord({ ...good, level: 'sealed-with-powers', powers: [] })).toEqual({ ok: false, problem: 'powers' })
    expect(safetyClaimRecord({ ...good, level: 'sealed-with-powers', powers: ['Run Anything'] })).toEqual({ ok: false, problem: 'powers' })
    const made = safetyClaimRecord({ ...good, level: 'sealed-with-powers', powers: ['keep', 'camera', 'keep'] })
    expect(made.ok && made.record.powers).toEqual(['camera', 'keep'])
  })

  it('vouches for sealed when a safe claim names no level, and for nothing running otherwise', () => {
    expect(defaultSafetyLevel('safe')).toBe('sealed')
    expect(defaultSafetyLevel('unsafe')).toBe('shown')
    expect(defaultSafetyLevel('unclear')).toBe('shown')
    const flag = safetyClaimRecord({ subject: SUBJECT, as: 'script', verdict: 'unsafe', checked: CHECKED, at: 1 })
    expect(flag.ok && flag.record.level).toBe('shown')
  })

  it('is read only as a claim about exactly the subject asked for', () => {
    expect(parseSafetyClaim(claimText(), SUBJECT)).toMatchObject({ subject: SUBJECT, verdict: 'safe' })
    expect(parseSafetyClaim(claimText(), OTHER)).toBeNull()
    expect(parseSafetyClaim(claimText({ kind: 'module-assessment' }), SUBJECT)).toBeNull()
    expect(parseSafetyClaim(claimText({ kind: 'pheromone' }), SUBJECT)).toBeNull()
    expect(parseSafetyClaim(claimText({ powers: undefined }), SUBJECT)).toBeNull()
    expect(parseSafetyClaim('not json', SUBJECT)).toBeNull()
    expect(parseSafetyClaim(claimText({ note: 'x'.repeat(5_000) }), SUBJECT)).toBeNull()
  })
})

describe('the index key', () => {
  it('is safety:<subject>, a colon meaning, one per subject (P4)', () => {
    expect(safetyKey(SUBJECT)).toBe(`safety:${SUBJECT}`)
    expect(safetyKey(SUBJECT.toUpperCase())).toBe(`safety:${SUBJECT}`)
    expect(safetyKey('my-page')).toBe('')
    expect(safetyKey(undefined)).toBe('')
  })
})

describe('signing a claim', () => {
  const signing = () => {
    const published: { host: string; atoms: Map<string, string> }[] = []
    const stamped: { host: string; key: string; sig: string }[] = []
    let clock = 1_764_300_000_000
    const sign: SafetySignDeps = {
      publish: async (name, atoms) => { published.push({ host: name, atoms: new Map([...atoms].map(([sig, bytes]) => [sig, new TextDecoder().decode(bytes)])) }); return { ok: true } },
      stamp: async (name, key, sig) => { stamped.push({ host: name, key, sig }); return { ok: true } },
      now: () => clock++,
    }
    return { published, stamped, sign }
  }

  it('puts what was checked, its envelope and the claim on the host, and names the claim in the claimer\'s own index', async () => {
    const { published, stamped, sign } = signing()
    const signed = await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'safe', how: 'read every script by hand' }, sign)
    expect(signed.ok).toBe(true)
    if (!signed.ok) return
    expect(stamped).toEqual([{ host: 'example.com', key: `safety:${SUBJECT}`, sig: signed.sig }])
    const atoms = published[0]!.atoms
    expect(atoms.size).toBe(3)
    // Every atom is named by the hash of its own bytes.
    for (const [sig, text] of atoms) expect(await signText(text)).toBe(sig)
    expect(JSON.parse(atoms.get(signed.sig)!)).toEqual(signed.record)
    // `checked` is a signature: an envelope with one hop to the words (L2).
    const envelope = JSON.parse(atoms.get(signed.record.checked)!) as { meta: number; resource: string; relation: string }
    expect(envelope).toMatchObject({ meta: 1, relation: 'checked' })
    expect(atoms.get(envelope.resource)).toBe('read every script by hand')
    expect(atoms.get(signed.sig)).not.toContain('read every script')
  })

  it('a new claim about the same subject takes the same key: the last one wins', async () => {
    const { stamped, sign } = signing()
    const first = await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'safe', how: 'read it' }, sign)
    const second = await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'unsafe', how: 'it posts what you type elsewhere' }, sign)
    expect(first.ok && second.ok).toBe(true)
    expect(stamped.map(entry => entry.key)).toEqual([`safety:${SUBJECT}`, `safety:${SUBJECT}`])
    expect(stamped[0]!.sig).not.toBe(stamped[1]!.sig)
  })

  it('signs nothing without saying how it was checked, or when the claim is not one', async () => {
    const { published, stamped, sign } = signing()
    expect(await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'safe', how: '  ' }, sign)).toEqual({ ok: false, problem: 'how' })
    expect(await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'safe', level: 'sealed', powers: ['camera'], how: 'read it' }, sign)).toEqual({ ok: false, problem: 'powers' })
    expect(published).toEqual([])
    expect(stamped).toEqual([])
  })

  it('does not name a claim the host refused to hold', async () => {
    const { stamped, sign } = signing()
    const refused = await signSafetyClaim('example.com', { subject: SUBJECT, as: 'page', verdict: 'safe', how: 'read it' }, { ...sign, publish: async () => ({ ok: false, error: 'refused: not your host' }) })
    expect(refused).toEqual({ ok: false, error: 'refused: not your host' })
    expect(stamped).toEqual([])
  })
})

describe('reading the index across hosts', () => {
  const KEY = `safety:${SUBJECT}`

  it('is the union of the pools on every host asked, not one', async () => {
    const alice = await put('one.example', claimText())
    const bob = await put('two.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: alice }, createdAt: 10 }
    host('two.example').listing = [BOB]
    host('two.example').indexes[BOB] = { roots: { [KEY]: bob }, createdAt: 11 }
    host('three.example')                                             // never saw a claimer: lists nobody
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example', 'three.example'], deps)
    expect(reading.claims.map(read => [read.pubkey, read.claim.verdict, read.hosts])).toEqual([
      [ALICE, 'safe', ['one.example']],
      [BOB, 'unsafe', ['two.example']],
    ])
    expect(reading.asked).toEqual(['one.example', 'two.example', 'three.example'])
    expect(reading.listed).toEqual(['one.example', 'two.example'])
    // Every host was asked the one derived address, sign('safety:<subject>').
    const pool = await signText(KEY)
    expect(asked.sort()).toEqual([`one.example ${pool}`, `three.example ${pool}`, `two.example ${pool}`])
  })

  it('a listing is never the claim: a listed key counts only by its own signed index (P6, M1, M2)', async () => {
    const real = await put('one.example', claimText())
    host('one.example').listing = [ALICE, BOB, CAROL, 'not-a-key']
    host('one.example').indexes[ALICE] = { roots: { [KEY]: real }, createdAt: 10 }
    host('one.example').indexes[BOB] = { roots: { [`safety:${OTHER}`]: real }, createdAt: 10 }   // an index that does not name this subject
    // CAROL: the host lists her and serves no index she signed.
    const reading = await readSafetyClaims(SUBJECT, ['one.example'], deps)
    expect(reading.claims.map(read => read.pubkey)).toEqual([ALICE])
  })

  it('believes a record only when its bytes hash to the signature the index names', async () => {
    const good = await put('one.example', claimText())
    host('one.example').heap.set(good, new TextEncoder().encode(claimText({ verdict: 'unsafe' })))   // other bytes under that name
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: good }, createdAt: 10 }
    expect((await readSafetyClaims(SUBJECT, ['one.example'], deps)).claims).toEqual([])
    // Another host that serves the true bytes is believed for the same name.
    await put('two.example', claimText())
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)
    expect(reading.claims.map(read => [read.pubkey, read.claim.verdict])).toEqual([[ALICE, 'safe']])
  })

  it('does not count a record that is a claim about other bytes, or no claim at all', async () => {
    const about = await put('one.example', claimText({ subject: OTHER }))
    const assessment = await put('one.example', JSON.stringify({ kind: 'module-assessment', root: SUBJECT, verdict: 'accept' }))
    host('one.example').listing = [ALICE, BOB]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: about }, createdAt: 10 }
    host('one.example').indexes[BOB] = { roots: { [KEY]: assessment }, createdAt: 10 }
    expect((await readSafetyClaims(SUBJECT, ['one.example'], deps)).claims).toEqual([])
  })

  it('takes the claimer\'s newest index wherever it is held: the last one wins', async () => {
    const old = await put('one.example', claimText({ at: 1 }))
    const newer = await put('two.example', claimText({ verdict: 'unsafe', level: 'shown', at: 2 }))
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: old }, createdAt: 10 }
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: { [KEY]: newer }, createdAt: 20 }
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)
    expect(reading.claims).toHaveLength(1)
    expect(reading.claims[0]).toMatchObject({ pubkey: ALICE, record: newer, signedAt: 20, hosts: ['two.example'] })
    expect(reading.claims[0]!.claim.verdict).toBe('unsafe')
  })

  it('a flag another host still names is read beside the newest word (fail closed)', async () => {
    // Alice flagged on one host, vouched on another, then wrote something unrelated there.
    const flag = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown', at: 2 }))
    const vouch = await put('two.example', claimText({ at: 1 }))
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: flag }, createdAt: 10 }
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch, [`safety:${OTHER}`]: vouch }, createdAt: 30 }
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)
    expect(reading.claims.map(read => [read.pubkey, read.claim.verdict])).toEqual([[ALICE, 'safe']])
    expect(reading.flags).toHaveLength(1)
    expect(reading.flags[0]).toMatchObject({ pubkey: ALICE, record: flag, signedAt: 10, hosts: ['one.example'] })
    expect(reading.flags[0]!.claim.verdict).toBe('unsafe')
  })

  it('a flag is read even where the newest index withdrew, and only a flag is: an older vouch is not', async () => {
    const flag = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    const vouch = await put('three.example', claimText())
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: flag }, createdAt: 10 }
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: {}, createdAt: 20 }
    host('three.example').listing = [BOB]
    host('three.example').indexes[BOB] = { roots: { [KEY]: vouch }, createdAt: 5 }
    host('two.example').indexes[BOB] = { roots: {}, createdAt: 15 }
    host('two.example').listing = [ALICE, BOB]
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example', 'three.example'], deps)
    expect(reading.claims).toEqual([])
    expect(reading.flags.map(read => [read.pubkey, read.record])).toEqual([[ALICE, flag]])
  })

  it('two indexes as new as each other that disagree are no word, and a flag either names is read (fail closed)', async () => {
    const flag = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    const vouch = await put('two.example', claimText())
    host('one.example').indexes[ALICE] = { roots: { [KEY]: flag }, createdAt: 20 }
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch }, createdAt: 20 }
    for (const order of [['one.example', 'two.example'], ['two.example', 'one.example']]) {
      const reading = await readSafetyClaims(SUBJECT, order, deps, [ALICE])
      expect(reading.claims).toEqual([])
      expect(reading.flags.map(read => [read.pubkey, read.record, read.hosts])).toEqual([[ALICE, flag, ['one.example']]])
      expect(reading.unread).toEqual([])
    }
  })

  it('a newest index that dropped the key withdrew the claim, whatever an older copy says', async () => {
    const old = await put('one.example', claimText())
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: old }, createdAt: 10 }
    host('two.example').listing = [ALICE]                             // membership is never taken away
    host('two.example').indexes[ALICE] = { roots: {}, createdAt: 20 }
    expect((await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)).claims).toEqual([])
  })

  it('a flag goes only when no host\'s copy of the index names it', async () => {
    const flag = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: flag }, createdAt: 10 }
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: {}, createdAt: 20 }
    expect((await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)).flags.map(read => read.record)).toEqual([flag])
    host('one.example').indexes[ALICE] = { roots: {}, createdAt: 21 }                  // taken out on that host too
    const after = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)
    expect([after.claims, after.flags]).toEqual([[], []])
  })

  it('a flag fails closed only by its bytes: a record that is no flag, or no claim, holds nothing back', async () => {
    const vouch = await put('two.example', claimText({ at: 2 }))
    const forged = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    host('one.example').heap.set(forged, new TextEncoder().encode(claimText({ verdict: 'unsafe', level: 'shown', at: 9 })))
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: forged }, createdAt: 10 }
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch }, createdAt: 30 }
    // two.example serves the forged name nothing; one.example serves other bytes under it.
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps)
    expect(reading.claims.map(read => [read.record, read.claim.verdict])).toEqual([[vouch, 'safe']])
    expect(reading.flags).toEqual([])
  })

  it('a host that does not answer costs only its own members', async () => {
    const alice = await put('one.example', claimText())
    host('one.example').listing = [ALICE]
    host('one.example').indexes[ALICE] = { roots: { [KEY]: alice }, createdAt: 10 }
    host('down.example').down = true
    const reading = await readSafetyClaims(SUBJECT, ['down.example', 'one.example'], deps)
    expect(reading.claims.map(read => read.pubkey)).toEqual([ALICE])
    expect(reading.listed).toEqual(['one.example'])
    expect(reading.unread).toEqual([])
  })

  it('a host that cannot be read for a voice you named is unread, never their silence', async () => {
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    host('down.example').down = true
    const reading = await readSafetyClaims(SUBJECT, ['down.example', 'one.example'], deps, [ALICE])
    expect(reading.claims.map(read => read.pubkey)).toEqual([ALICE])
    expect(reading.unread).toEqual(['down.example'])
    // An index that is not theirs, or an error, is the same: unknown, not silent.
    world = {}
    host('one.example').indexes[ALICE] = { roots: { [KEY]: await put('one.example', claimText()) }, createdAt: 10 }
    const failing: SafetyReadDeps = { ...deps, index: async (name, pubkey) => { if (name === 'two.example') throw new Error('forged'); return deps.index(name, pubkey) } }
    expect((await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], failing, [ALICE])).unread).toEqual(['two.example'])
  })

  it('a key you did not name never adds to what is unread', async () => {
    host('one.example').listing = [BOB]
    host('one.example').indexes[BOB] = { roots: { [KEY]: 'e'.repeat(64) }, createdAt: 10 }   // a record no host serves
    host('down.example').down = true
    const reading = await readSafetyClaims(SUBJECT, ['down.example', 'one.example'], deps, [ALICE])
    expect(reading.claims).toEqual([])
    expect(reading.unread).toEqual(['down.example'])                    // Alice could not be read there; Bob is nobody's concern
    expect((await readSafetyClaims(SUBJECT, ['one.example'], deps, [ALICE])).unread).toEqual([])
  })

  it('a record of a voice you named that no host serves whole is unread: it may be a flag', async () => {
    host('one.example').indexes[ALICE] = { roots: { [KEY]: 'e'.repeat(64) }, createdAt: 10 }
    expect(await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE])).toMatchObject({ claims: [], flags: [], unread: ['one.example'] })
    // Bytes that do not hash to the name are no record either.
    const forged = await put('one.example', claimText({ verdict: 'unsafe', level: 'shown' }))
    host('one.example').heap.set(forged, new TextEncoder().encode(claimText({ verdict: 'unsafe', level: 'shown', at: 9 })))
    host('one.example').indexes[ALICE] = { roots: { [KEY]: forged }, createdAt: 10 }
    expect((await readSafetyClaims(SUBJECT, ['one.example'], deps, [ALICE])).unread).toEqual(['one.example'])
    // An older record of theirs that no host serves, behind a vouch they signed since, is unread too.
    const vouch = await put('two.example', claimText())
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch }, createdAt: 30 }
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE])
    expect(reading.claims.map(read => [read.pubkey, read.record])).toEqual([[ALICE, vouch]])
    expect(reading.unread).toEqual(['one.example'])
  })

  it('a voice silent where the listing could not be read is unread when that silence is as new as their word', async () => {
    const vouch = await put('two.example', claimText())
    host('two.example').listing = [ALICE]
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch }, createdAt: 10 }
    host('one.example').listingDown = true
    host('one.example').indexes[ALICE] = { roots: {}, createdAt: 20 }       // may have withdrawn here, if the listing names her
    const newer = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE])
    expect(newer.claims.map(read => read.pubkey)).toEqual([ALICE])
    expect(newer.unread).toEqual(['one.example'])
    host('one.example').indexes[ALICE] = { roots: {}, createdAt: 5 }        // older than her word: it withdraws nothing
    expect((await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE])).unread).toEqual([])
  })

  it('voices only: nobody else\'s index is fetched, and a voice\'s silence where a host lists them still withdraws', async () => {
    const stranger = await put('one.example', claimText())
    const vouch = await put('two.example', claimText())
    host('one.example').listing = [BOB, ALICE]
    host('one.example').indexes[BOB] = { roots: { [KEY]: stranger }, createdAt: 10 }
    host('one.example').indexes[ALICE] = { roots: {}, createdAt: 20 }       // she withdrew here, where she is listed
    host('two.example').indexes[ALICE] = { roots: { [KEY]: vouch }, createdAt: 10 }
    const reading = await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE], { voicesOnly: true })
    expect(reading).toMatchObject({ claims: [], flags: [], listed: ['one.example'], unread: [] })
    expect(indexed.sort()).toEqual(['one.example 1', 'two.example 1'])
    // Read for everyone, the stranger is there.
    expect((await readSafetyClaims(SUBJECT, ['one.example', 'two.example'], deps, [ALICE])).claims.map(read => read.pubkey)).toEqual([BOB])
  })

  it('reads nothing for a subject that is not a signature', async () => {
    expect(await readSafetyClaims('my-page', ['one.example'], deps)).toEqual({ subject: '', claims: [], flags: [], asked: ['one.example'], listed: [], unread: [] })
    expect(asked).toEqual([])
  })

  it('opens what was checked through its envelope, by signature', async () => {
    const words = await put('one.example', 'ran it sealed and watched the network')
    const envelope = await put('one.example', JSON.stringify({ meta: 1, resource: words, relation: 'checked' }))
    expect(await readChecked({ checked: envelope }, ['two.example', 'one.example'], deps)).toBe('ran it sealed and watched the network')
    expect(await readChecked({ checked: OTHER }, ['one.example'], deps)).toBeNull()
  })
})

describe('the hosts the hive knows', () => {
  it('are its community hosts and the hosts it publishes to, each once', async () => {
    known.network = ['community.example', 'public.example']
    known.carried = ['community.example', 'carried.example']
    known.marked = ['mine.example']
    known.bound = ['held.example', 'mine.example']
    expect(await knownSafetyHosts()).toEqual(['carried.example', 'community.example', 'held.example', 'mine.example', 'public.example'])
  })

  it('fold to one spelling and drop what is not a host', () => {
    expect(safetyHostsOf(['https://One.Example/', 'one.example'], ['', null, 'two.example'])).toEqual(['one.example', 'two.example'])
  })
})

describe('safety lines', () => {
  it('reads a subject, and the host when one is named', () => {
    expect(parseSafetyArgs(SUBJECT)).toEqual({ verb: 'read', subject: SUBJECT, host: '', as: '' })
    expect(parseSafetyArgs(`${SUBJECT} on example.com`)).toEqual({ verb: 'read', subject: SUBJECT, host: 'example.com', as: '' })
    expect(parseSafetyArgs(`@example.com ${SUBJECT}`)).toEqual({ verb: 'read', subject: SUBJECT, host: 'example.com', as: '' })
    expect(parseSafetyArgs('my-page')).toEqual({ verb: 'read', subject: '', host: '', as: '' })
  })

  it('reads a claim: what it is, the verdict, the level, the powers, and how it was checked, as said', () => {
    expect(parseSafetyArgs(`claim ${SUBJECT} page safe sealed read every script by hand on example.com`)).toEqual({
      verb: 'claim', subject: SUBJECT, host: 'example.com', as: 'page', verdict: 'safe', level: 'sealed', powers: [], how: 'read every script by hand',
    })
    expect(parseSafetyArgs(`claim ${SUBJECT} template safe sealed-with-powers with keep,camera Ran it sealed on example.com`)).toMatchObject({
      as: 'template', level: 'sealed-with-powers', powers: ['keep', 'camera'], how: 'Ran it sealed',
    })
    // No level said: the words after the verdict are how it was checked.
    expect(parseSafetyArgs(`claim ${SUBJECT} script unsafe it posts what you type on another host @example.com`)).toMatchObject({
      as: 'script', verdict: 'unsafe', level: '', how: 'it posts what you type on another host', host: 'example.com',
    })
  })

  it('a claim line that names no host has none: nothing is signed by default', () => {
    expect(parseSafetyArgs(`claim ${SUBJECT} page safe read it by hand`)).toMatchObject({ verb: 'claim', host: '', how: 'read it by hand' })
    expect(parseSafetyArgs(`claim ${SUBJECT} page`)).toMatchObject({ as: 'page', verdict: '', how: '' })
  })
})
