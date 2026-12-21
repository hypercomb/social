// revolucionstyle.com/journal/choices/live-choices.spec.ts
//
// THE ONE LIVE READ the offerer adds: what this person's own index names for
// a list on a host. Only a sure "nothing" lets the offerer write. And the one
// stamp it writes with, which expects the root that was read.

import { describe, expect, it } from 'vitest'
import { ROOT_MOVED, type fetchHiveIndex, type HiveIndexResult, type setHiveRoot } from '../../../sharing/hive-pointer.js'
import { needListKey } from '../../../sharing/need-lists.js'
import { offeredHere, stampExpecting } from './live-choices.js'

const sig = (n: number): string => n.toString(16).padStart(64, '0')
const ME = sig(0xa1)

const indexOf = (result: HiveIndexResult): typeof fetchHiveIndex => async () => result
const withRoots = (roots: Record<string, string>): HiveIndexResult =>
  ({ ok: true, manifest: { roots } as unknown as Extract<HiveIndexResult, { ok: true }>['manifest'] })

describe('shared choices: what my own index offers', () => {
  const docs: Record<string, Record<string, unknown>> = {
    [sig(1)]: { kind: 'need-list', name: 'strength', values: ['Smooth', 'Earthy'], at: 1 },
    [sig(2)]: { kind: 'need-list', name: 'vitola', values: ['Robusto'], at: 1 },
  }
  const readJson = async (s: string) => docs[s] ?? null
  const me = async () => ME

  const ask = async (result: HiveIndexResult, pubkey = me) => {
    const key = (await needListKey('strength'))!
    const molecule = key.slice(key.indexOf(':') + 1)
    return offeredHere('one.test', key, molecule, readJson, pubkey, indexOf(result))
  }

  it('reads the list my index names, checked for the word', async () => {
    const key = (await needListKey('strength'))!
    expect(await ask(withRoots({ [key]: sig(1) }))).toEqual({ state: 'held', values: ['Smooth', 'Earthy'], sig: sig(1) })
  })

  it('is nothing only when the host has no index of mine or the index names no list', async () => {
    expect(await ask({ ok: false, reason: 'http', status: 404 })).toEqual({ state: 'none' })
    expect(await ask(withRoots({}))).toEqual({ state: 'none' })
  })

  it('is unread for every other answer, so nothing is written over it', async () => {
    const key = (await needListKey('strength'))!
    expect(await ask({ ok: false, reason: 'unreachable' })).toEqual({ state: 'unread' })
    expect(await ask({ ok: false, reason: 'forged' })).toEqual({ state: 'unread' })
    expect(await ask({ ok: false, reason: 'http', status: 500 })).toEqual({ state: 'unread' })
    expect(await ask(withRoots({ [key]: 'not-a-signature' }))).toEqual({ state: 'unread' })
    expect(await ask(withRoots({ [key]: sig(3) }))).toEqual({ state: 'unread' })
    // a record filed for another word under this word's key is not this list
    expect(await ask(withRoots({ [key]: sig(2) }))).toEqual({ state: 'unread' })
    // without my own key there is no index of mine to read
    expect(await ask(withRoots({ [key]: sig(1) }), async () => '')).toEqual({ state: 'unread' })
    expect(await ask(withRoots({ [key]: sig(1) }), async () => { throw new Error('no key') })).toEqual({ state: 'unread' })
  })
})

describe('shared choices: the stamp that expects a root', () => {
  type Call = Parameters<typeof setHiveRoot>
  const root = (answer: { ok: boolean; reason?: string }) => {
    const calls: Call[] = []
    const set = (async (...args: Call) => {
      calls.push(args)
      return { key: args[1], sig: args[2], host: args[0], pubkey: '', createdAt: 0, ...answer }
    }) as typeof setHiveRoot
    return { calls, set }
  }

  it('hands setHiveRoot the root it expects, or null for none', async () => {
    const live = root({ ok: true })
    expect(await stampExpecting('one.test', 'list:m', sig(2), sig(1), live.set)).toEqual({ ok: true })
    expect(await stampExpecting('one.test', 'list:m', sig(2), null, live.set)).toEqual({ ok: true })
    expect(live.calls.map(call => call[4])).toEqual([{ expect: sig(1) }, { expect: null }])
  })

  it('says moved only for ROOT_MOVED', async () => {
    expect(await stampExpecting('one.test', 'list:m', sig(2), sig(1), root({ ok: false, reason: ROOT_MOVED }).set))
      .toEqual({ ok: false, reason: ROOT_MOVED, moved: true })
    expect(await stampExpecting('one.test', 'list:m', sig(2), sig(1), root({ ok: false, reason: 'no signer' }).set))
      .toEqual({ ok: false, reason: 'no signer' })
  })
})
