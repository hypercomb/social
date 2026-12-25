// pools/offered-pool.extras.spec.ts : the large files a pool's members name
// (a video, a voice note), sent beside the list (`extras`) once the list is
// on the host, what a publish says of the ones that did not go (`left`), and
// of the ones this hive could not send at all (`stays`, `stayed`). Above all:
// with none, every publisher's path is exactly what it was.

import { describe, expect, it, vi } from 'vitest'
import { SignatureService } from '@hypercomb/core'
import type { LightsPublished } from './lights-contract.js'
import {
  OFFERED_EXTRAS_FAILURES,
  offeredListBytes,
  publishOfferedPool,
  sendOfferedExtras,
  type OfferedPublishDeps,
  type OfferedPublishResult,
} from './offered-pool.js'
import { publishLitPools, publishedLeftSaid, type LitPoolsDeps, type PoolContribution } from './pool-contributions.js'

const meaning = 'journal:entry'
const sigOf = (ch: string): string => ch.repeat(64)
const enc = new TextEncoder()
const sign = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
const atomOf = async (text: string): Promise<{ sig: string; bytes: Uint8Array }> => {
  const bytes = enc.encode(text)
  return { sig: await sign(bytes), bytes }
}

/**
 * A hive's side of a publish: a store, every call to `publish` as it was made, and what the host was asked in order.
 * `onHost` is what the host holds already: as the hive's sender does, it asks the host first and reads nothing then.
 * `turns` is every call and every stamp, in the order they were made. `read` is every signature whose bytes were asked for.
 */
const publishWorld = (atoms: readonly { sig: string; bytes: Uint8Array }[], failing: ReadonlySet<string> = new Set(), onHost: ReadonlySet<string> = new Set()) => {
  const held = new Map(atoms.map(atom => [atom.sig, atom.bytes]))
  const log: string[] = []
  const calls: string[][] = []
  const turns: string[] = []
  const read: string[] = []
  const deps: OfferedPublishDeps = {
    put: async bytes => { const sig = await sign(bytes); held.set(sig, bytes); log.push(`put ${sig}`); return sig },
    bytesOf: async sig => { read.push(sig); return held.get(sig) ?? null },
    publish: async (host, sigs, bytesOf) => {
      calls.push([...sigs])
      turns.push(`call ${sigs.join(' ')}`)
      for (const sig of sigs) {
        if (failing.has(sig)) return { ok: false, error: `${sig.slice(0, 12)} did not go` }
        if (onHost.has(sig)) continue
        if (!await bytesOf(sig)) return { ok: false, error: `${sig.slice(0, 12)} is not held here` }
        log.push(`send ${host} ${sig}`)
      }
      return { ok: true }
    },
    stamp: async (host, key, sig) => { log.push(`stamp ${host} ${key} ${sig}`); turns.push('stamp'); return { ok: true } },
    clear: async (host, key) => { log.push(`clear ${host} ${key}`); return { ok: true } },
  }
  return { deps, log, calls, turns, read }
}

describe('publishOfferedPool with no extras is what it was', () => {
  it('asks the host for the same things in the same order, and answers the same result', async () => {
    const one = await atomOf('one'), two = await atomOf('two'), picture = await atomOf('a picture one names')
    const listSig = await sign(offeredListBytes(meaning, [one.sig, two.sig]))
    const expected = [
      `put ${listSig}`,
      `send example.com ${picture.sig}`, `send example.com ${one.sig}`, `send example.com ${two.sig}`, `send example.com ${listSig}`,
      `stamp example.com pool:${meaning} ${listSig}`,
    ]
    for (const options of [{ closure: [picture.sig] }, { closure: [picture.sig], extras: [] }, { closure: [picture.sig], extras: undefined }, { closure: [picture.sig], extras: [], stays: [] }]) {
      const world = publishWorld([one, two, picture])
      const done = await publishOfferedPool('example.com', meaning, [one.sig, two.sig], { ...options, deps: world.deps })
      // Exactly these keys: no `left` where nothing was left.
      expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 2 })
      expect(Object.keys(done)).toEqual(['ok', 'host', 'meaning', 'count'])
      expect(world.log).toEqual(expected)
      // One call to the host's sender, with everything in it, as before.
      expect(world.calls).toEqual([[picture.sig, one.sig, two.sig, listSig]])
    }
  })

  it('still stamps nothing when an atom of the list could not be sent', async () => {
    const one = await atomOf('one'), media = await atomOf('a video')
    const world = publishWorld([one, media], new Set([one.sig]))
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [media.sig], stays: [sigOf('9')], deps: world.deps })
    expect(done.ok).toBe(false)
    expect(world.log.some(line => line.startsWith('stamp'))).toBe(false)
    // Neither the extras nor what cannot go are tried when the list itself did not go.
    expect(world.calls).toHaveLength(1)
  })

  it('sends no file either when the stamp is refused', async () => {
    const one = await atomOf('one'), media = await atomOf('a video')
    const world = publishWorld([one, media])
    world.deps.stamp = async () => ({ ok: false, reason: 'The signed index refused the change.' })
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [media.sig], deps: world.deps })
    expect(done).toEqual({ ok: false, reason: 'The signed index refused the change.' })
    expect(world.calls).toHaveLength(1)
  })
})

describe('publishOfferedPool with extras', () => {
  it('stamps the list first, then sends each file, one at a time', async () => {
    const one = await atomOf('one'), a = await atomOf('video a'), b = await atomOf('voice b')
    const world = publishWorld([one, a, b])
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [a.sig, b.sig, a.sig], deps: world.deps })
    const listSig = await sign(offeredListBytes(meaning, [one.sig]))
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1 })
    expect(world.calls).toEqual([[one.sig, listSig], [a.sig], [b.sig]])
    expect(world.log.slice(-3)).toEqual([`stamp example.com pool:${meaning} ${listSig}`, `send example.com ${a.sig}`, `send example.com ${b.sig}`])
    // The list is named on the host before the first large file is even asked after.
    expect(world.turns).toEqual([`call ${one.sig} ${listSig}`, 'stamp', `call ${a.sig}`, `call ${b.sig}`])
  })

  it('a file that never arrives holds the list back by nothing: the list is stamped before it is tried', async () => {
    const one = await atomOf('one'), a = await atomOf('video a')
    const world = publishWorld([one, a])
    const send = world.deps.publish
    let stampedWhenTried: boolean | undefined
    world.deps.publish = async (host, sigs, bytesOf) => {
      if (sigs[0] === a.sig) stampedWhenTried = world.turns.includes('stamp')
      return send(host, sigs, bytesOf)
    }
    await publishOfferedPool('example.com', meaning, [one.sig], { extras: [a.sig], deps: world.deps })
    expect(stampedWhenTried).toBe(true)
  })

  it('a file that does not go stops nothing: the list is stamped, and the file is named in `left`', async () => {
    const one = await atomOf('one'), a = await atomOf('video a'), b = await atomOf('voice b')
    const world = publishWorld([one, a, b], new Set([a.sig]))
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [a.sig, b.sig], deps: world.deps })
    const listSig = await sign(offeredListBytes(meaning, [one.sig]))
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1, left: [a.sig] })
    expect(world.log).toContain(`send example.com ${b.sig}`)
    expect(world.log).toContain(`stamp example.com pool:${meaning} ${listSig}`)
  })

  it('a file this hive does not hold, or a sender that throws, is left behind the same way', async () => {
    const one = await atomOf('one'), gone = await atomOf('never held'), b = await atomOf('voice b')
    const world = publishWorld([one, b])
    expect(await publishOfferedPool('example.com', meaning, [one.sig], { extras: [gone.sig, b.sig], deps: world.deps }))
      .toMatchObject({ ok: true, left: [gone.sig] })

    const thrown = publishWorld([one, b])
    const send = thrown.deps.publish
    thrown.deps.publish = async (host, sigs, bytesOf) => {
      if (sigs.length === 1 && sigs[0] === b.sig) throw new Error('the line dropped')
      return send(host, sigs, bytesOf)
    }
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [b.sig], deps: thrown.deps })
    expect(done).toMatchObject({ ok: true, count: 1, left: [b.sig] })
    expect(thrown.log.some(line => line.startsWith('stamp '))).toBe(true)
  })

  it('after two failures the rest wait for the next publish, untried, and are named too', async () => {
    expect(OFFERED_EXTRAS_FAILURES).toBe(2)
    const one = await atomOf('one')
    const files = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(name => atomOf(`file ${name}`)))
    const [a, b, c, d, e] = files as [typeof one, typeof one, typeof one, typeof one, typeof one]
    const world = publishWorld([one, ...files], new Set([b.sig, c.sig]))
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: files.map(file => file.sig), deps: world.deps })
    expect(done).toMatchObject({ ok: true, count: 1, left: [b.sig, c.sig, d.sig, e.sig] })
    // a went, b and c were tried and failed, d and e were never tried.
    expect(world.calls.slice(1)).toEqual([[a.sig], [b.sig], [c.sig]])
    expect(world.turns[1]).toBe('stamp')
  })

  it('what the list already carries is not sent twice, and what is not a signature names nothing', async () => {
    const one = await atomOf('one'), picture = await atomOf('a picture'), a = await atomOf('video a')
    const world = publishWorld([one, picture, a])
    const done = await publishOfferedPool('example.com', meaning, [one.sig], {
      closure: [picture.sig], extras: [picture.sig, one.sig, 'holiday.mp4', a.sig.toUpperCase()], deps: world.deps,
    })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1 })
    expect(world.calls.slice(1)).toEqual([[a.sig]])
  })

  it('a pool withdrawn sends none', async () => {
    const a = await atomOf('video a')
    const world = publishWorld([a])
    expect(await publishOfferedPool('example.com', meaning, [], { extras: [a.sig], stays: [sigOf('9')], deps: world.deps })).toEqual({ ok: true, host: 'example.com', meaning, count: 0 })
    expect(world.calls).toEqual([])
    expect(world.log).toEqual([`clear example.com pool:${meaning}`])
  })
})

describe('what this hive cannot send at all (`stays`)', () => {
  it('is never read and never sent: the host is asked whether it holds it, and one it does not hold is named in `stayed`', async () => {
    const one = await atomOf('one'), a = await atomOf('video a')
    const elsewhere = sigOf('7'), large = sigOf('8')
    // The host holds `elsewhere` already: another device sent it.
    const world = publishWorld([one, a], new Set(), new Set([elsewhere]))
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [a.sig], stays: [elsewhere, large, large], deps: world.deps })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1, stayed: [large] })
    const listSig = await sign(offeredListBytes(meaning, [one.sig]))
    expect(world.turns).toEqual([`call ${one.sig} ${listSig}`, 'stamp', `call ${a.sig}`, `call ${elsewhere}`, `call ${large}`])
    // Nothing of either was read here, and nothing of either went.
    expect(world.read).not.toContain(elsewhere)
    expect(world.read).not.toContain(large)
    expect(world.log.filter(line => line.startsWith('send ')).some(line => line.includes(elsewhere) || line.includes(large))).toBe(false)
  })

  it('never counts as a failure: every file that can go is still tried', async () => {
    const one = await atomOf('one')
    const files = await Promise.all(['a', 'b', 'c'].map(name => atomOf(`file ${name}`)))
    const world = publishWorld([one, ...files])
    const done = await publishOfferedPool('example.com', meaning, [one.sig], {
      extras: files.map(file => file.sig), stays: [sigOf('5'), sigOf('6'), sigOf('7')], deps: world.deps,
    })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1, stayed: [sigOf('5'), sigOf('6'), sigOf('7')] })
    for (const file of files) expect(world.log).toContain(`send example.com ${file.sig}`)
  })

  it('a file named both ways is sent, and what the list carries is not asked after', async () => {
    const one = await atomOf('one'), a = await atomOf('video a')
    const world = publishWorld([one, a])
    const done = await publishOfferedPool('example.com', meaning, [one.sig], { extras: [a.sig], stays: [a.sig, one.sig, 'holiday.mp4'], deps: world.deps })
    expect(done).toEqual({ ok: true, host: 'example.com', meaning, count: 1 })
    expect(world.calls.slice(1)).toEqual([[a.sig]])
  })

  it('a sender that throws on the question names the file all the same', async () => {
    const one = await atomOf('one')
    const world = publishWorld([one])
    const send = world.deps.publish
    world.deps.publish = async (host, sigs, bytesOf) => {
      if (sigs[0] === sigOf('7')) throw new Error('the line dropped')
      return send(host, sigs, bytesOf)
    }
    expect(await publishOfferedPool('example.com', meaning, [one.sig], { stays: [sigOf('7')], deps: world.deps }))
      .toEqual({ ok: true, host: 'example.com', meaning, count: 1, stayed: [sigOf('7')] })
  })
})

describe('sendOfferedExtras, for a list already on the host', () => {
  it('sends what goes, asks after what cannot, and answers both', async () => {
    const a = await atomOf('video a'), b = await atomOf('voice b')
    const world = publishWorld([a, b], new Set([b.sig]))
    expect(await sendOfferedExtras('example.com', { extras: [a.sig, b.sig], stays: [sigOf('7')] }, world.deps)).toEqual({ left: [b.sig], stayed: [sigOf('7')] })
    expect(world.calls).toEqual([[a.sig], [b.sig], [sigOf('7')]])
    expect(world.log.some(line => line.startsWith('stamp') || line.startsWith('put'))).toBe(false)
  })

  it('with nothing to send asks the host nothing', async () => {
    const world = publishWorld([])
    expect(await sendOfferedExtras('example.com', {}, world.deps)).toEqual({ left: [], stayed: [] })
    expect(await sendOfferedExtras('example.com', { extras: [], stays: ['not a signature'] }, world.deps)).toEqual({ left: [], stayed: [] })
    expect(world.calls).toEqual([])
  })

  it('to no host that takes a publish, everything is left and nothing is tried', async () => {
    const a = await atomOf('video a')
    const world = publishWorld([a])
    expect(await sendOfferedExtras('', { extras: [a.sig], stays: [sigOf('7')] }, world.deps)).toEqual({ left: [a.sig], stayed: [sigOf('7')] })
    expect(world.calls).toEqual([])
  })
})

// ── through every lit pool ──────────────────────────────────────────────────

const label: PoolContribution['label'] = { key: 'test.row', one: '1 row', other: '{count} rows' }

/** Every lit pool's publish: `failing` are the files that do not go, `absent` the ones the host does not hold. `turns` is the order of it all. */
const litWorld = (contributions: readonly PoolContribution[], failing: readonly string[] = [], absent: readonly string[] = []) => {
  const turns: string[] = []
  const publish = vi.fn(async (host: string, meaning: string, members: readonly string[], _options?: { closure?: readonly string[] }): Promise<OfferedPublishResult> => {
    turns.push(`list ${meaning}`)
    return { ok: true, host, meaning, count: members.length }
  })
  const beside = vi.fn(async (_host: string, files: { extras: readonly string[]; stays: readonly string[] }) => {
    turns.push(`files ${[...files.extras, ...files.stays].map(sig => sig[0]).join('')}`)
    return { left: files.extras.filter(sig => failing.includes(sig)), stayed: files.stays.filter(sig => absent.includes(sig)) }
  })
  const deps: LitPoolsDeps = {
    host: () => 'example.com', lit: async () => [{ segments: ['notes'], branch: false }],
    childrenOf: async () => [], contributions: () => contributions, publish, beside, now: () => 7,
  }
  return { deps, publish, beside, turns }
}

describe('publishLitPools and what a pool\'s members name', () => {
  it('a contribution with no such files is published exactly as before: the same options, the same result', async () => {
    const plain: PoolContribution = { meaning: 'recipe:template', label, membersOf: async () => [sigOf('a')], closureOf: async () => [sigOf('b')] }
    const none: PoolContribution = { meaning: 'journal:entry', label, membersOf: async () => [sigOf('c')], closureOf: async () => [], extrasOf: async () => [] }
    const { deps, publish, beside } = litWorld([plain, none])
    const done = await publishLitPools(deps)
    expect(publish.mock.calls.map(call => call[3])).toEqual([{ closure: [sigOf('b')] }, { closure: [] }])
    for (const call of publish.mock.calls) expect(Object.keys(call[3]!)).toEqual(['closure'])
    expect(done).toEqual({
      at: 7, ok: true, host: 'example.com',
      pools: [{ meaning: 'recipe:template', count: 1 }, { meaning: 'journal:entry', count: 1 }],
    })
    expect(Object.keys(done)).toEqual(['at', 'ok', 'host', 'pools'])
    for (const pool of done.pools) expect(Object.keys(pool)).toEqual(['meaning', 'count'])
    // With no such file, the host is asked nothing more.
    expect(beside).not.toHaveBeenCalled()
  })

  it('publishes every pool\'s list first, then sends the files, and carries what was left behind to the pool and to the whole result', async () => {
    const journal: PoolContribution = {
      meaning: 'journal:entry', label, membersOf: async () => [sigOf('c')], closureOf: async () => [sigOf('d')],
      extrasOf: async members => { expect(members).toEqual([sigOf('c')]); return [sigOf('e'), sigOf('f'), sigOf('e'), 'not a signature'] },
    }
    const other: PoolContribution = { meaning: 'recipe:template', label, membersOf: async () => [sigOf('a')] }
    const { deps, publish, beside, turns } = litWorld([journal, other], [sigOf('f')])
    const done = await publishLitPools(deps)
    // The journal's list is published as any list is: the files are no part of it.
    expect(publish.mock.calls[0]![3]).toEqual({ closure: [sigOf('d')] })
    expect(publish.mock.calls[1]![3]).toEqual({ closure: [] })
    expect(beside.mock.calls).toEqual([['example.com', { extras: [sigOf('e'), sigOf('f')], stays: [] }]])
    // A video on a dropping line holds back neither its own list nor the pool after it.
    expect(turns).toEqual(['list journal:entry', 'list recipe:template', 'files ef'])
    // Published all the same: `ok`, with what did not go named.
    expect(done).toEqual({
      at: 7, ok: true, host: 'example.com',
      pools: [{ meaning: 'journal:entry', count: 1, left: [sigOf('f')] }, { meaning: 'recipe:template', count: 1 }],
      left: [sigOf('f')],
    })
  })

  it('names what could not go from this device at all, apart from what a later publish sends', async () => {
    const journal: PoolContribution = {
      meaning: 'journal:entry', label, membersOf: async () => [sigOf('c')],
      extrasOf: async () => [sigOf('e')],
      staysOf: async members => { expect(members).toEqual([sigOf('c')]); return [sigOf('1'), sigOf('2'), sigOf('e'), 'not a signature'] },
    }
    const { deps, beside } = litWorld([journal], [], [sigOf('2')])
    const done = await publishLitPools(deps)
    // What goes is never asked after as something that stays.
    expect(beside.mock.calls).toEqual([['example.com', { extras: [sigOf('e')], stays: [sigOf('1'), sigOf('2')] }]])
    expect(done).toEqual({
      at: 7, ok: true, host: 'example.com',
      pools: [{ meaning: 'journal:entry', count: 1, stayed: [sigOf('2')] }],
      stayed: [sigOf('2')],
    })
  })

  it('a pool whose list did not go sends none of its files, and the other pools\' files still go', async () => {
    const journal: PoolContribution = { meaning: 'journal:entry', label, membersOf: async () => [sigOf('c')], extrasOf: async () => [sigOf('e')] }
    const other: PoolContribution = { meaning: 'recipe:template', label, membersOf: async () => [sigOf('a')], extrasOf: async () => [sigOf('f')] }
    const { deps, publish, beside } = litWorld([journal, other])
    publish.mockImplementationOnce(async () => ({ ok: false, reason: 'The host could not be reached.' }))
    const done = await publishLitPools(deps)
    expect(beside.mock.calls).toEqual([['example.com', { extras: [sigOf('f')], stays: [] }]])
    expect(done).toEqual({ at: 7, ok: false, host: 'example.com', pools: [{ meaning: 'recipe:template', count: 1 }], reason: 'The host could not be reached.' })
  })

  it('files that could not even be tried are all named, never passed over', async () => {
    const journal: PoolContribution = { meaning: 'journal:entry', label, membersOf: async () => [sigOf('c')], extrasOf: async () => [sigOf('e')], staysOf: async () => [sigOf('1')] }
    const { deps, beside } = litWorld([journal])
    beside.mockImplementationOnce(async () => { throw new Error('the line dropped') })
    const done = await publishLitPools(deps)
    expect(done).toMatchObject({ ok: true, pools: [{ meaning: 'journal:entry', count: 1, left: [sigOf('e')], stayed: [sigOf('1')] }], left: [sigOf('e')], stayed: [sigOf('1')] })
  })

  it('a pool with no members asks for no extras', async () => {
    const asked = vi.fn(async () => [sigOf('e')])
    const { deps, publish, beside } = litWorld([{ meaning: 'journal:entry', label, membersOf: async () => [], extrasOf: asked, staysOf: asked }])
    await publishLitPools(deps)
    expect(asked).not.toHaveBeenCalled()
    expect(publish.mock.calls[0]![3]).toEqual({ closure: [] })
    expect(beside).not.toHaveBeenCalled()
  })
})

describe('what a publish left behind, said', () => {
  const published = (pools: LightsPublished['pools']): Pick<LightsPublished, 'pools'> => ({ pools })

  it('one sentence for each pool that left files behind, in that feature\'s own words', () => {
    const said = publishedLeftSaid(
      published([{ meaning: 'journal:entry', count: 2, left: [sigOf('a'), sigOf('b')] }, { meaning: 'recipe:template', count: 1 }]),
      meaning => meaning === 'journal:entry' ? { leftSaid: count => `${count} clips stayed behind.` } : undefined,
    )
    expect(said).toEqual(['2 clips stayed behind.'])
  })

  it('and one for the files that could not go from this device at all', () => {
    const words = { leftSaid: (count: number) => `${count} did not go.`, stayedSaid: (count: number) => `${count} cannot go from here.` }
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, left: [sigOf('a')], stayed: [sigOf('b'), sigOf('c')] }]), () => words))
      .toEqual(['1 did not go.', '2 cannot go from here.'])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, stayed: [sigOf('b')] }]), () => words)).toEqual(['1 cannot go from here.'])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, stayed: [sigOf('b')] }]), () => ({ leftSaid: words.leftSaid }))).toEqual([])
  })

  it('nothing when everything went, when the feature has no words for it, or when its words fail', () => {
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2 }]), () => ({ leftSaid: () => 'x' }))).toEqual([])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, left: [] }]), () => ({ leftSaid: () => 'x' }))).toEqual([])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, left: [sigOf('a')] }]), () => ({}))).toEqual([])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, left: [sigOf('a')] }]), () => undefined)).toEqual([])
    expect(publishedLeftSaid(published([{ meaning: 'journal:entry', count: 2, left: [sigOf('a')] }]), () => ({ leftSaid: () => { throw new Error('no words') } }))).toEqual([])
  })
})
