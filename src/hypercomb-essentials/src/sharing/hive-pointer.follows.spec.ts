// hive-pointer.follows.spec.ts — the card follows essentials: install:debugger
// moves with install:essentials in the SAME signed write while the two name
// the same package, and stays put once the publisher pointed it elsewhere
// (setHiveRoot, HIVE_ROOT_FOLLOWS). Collaborators injected; no network, no IoC.

import { describe, expect, it } from 'vitest'
import { setHiveRoot, type HiveIndexResult, type PutHiveResult } from './hive-pointer.js'

const PUB = 'a'.repeat(64)
const OLD = 'b'.repeat(64)
const NEW = 'c'.repeat(64)
const SLIM = 'd'.repeat(64)
const SITE = 'e'.repeat(64)
const HOST = 'hypercomb.com'

const harness = (roots: Record<string, string> | null) => {
  const puts: Record<string, string>[] = []
  const read: HiveIndexResult = roots
    ? { ok: true, manifest: { roots, createdAt: 1600000000, pubkey: PUB } }
    : { ok: false, reason: 'http', status: 404 } as HiveIndexResult
  const deps = {
    publicKey: async () => PUB,
    fetchIndex: async (): Promise<HiveIndexResult> => read,
    putManifest: async (_host: string, next: Record<string, string>): Promise<PutHiveResult> => {
      puts.push(next)
      return { ok: true, pubkey: PUB, createdAt: 1700000000 }
    },
  }
  return { deps, puts }
}

describe('install:debugger follows install:essentials', () => {
  it('moves with it, in one write, while both name the same package', async () => {
    const { deps, puts } = harness({ 'install:essentials': OLD, 'install:debugger': OLD, site: SITE })
    const result = await setHiveRoot(HOST, 'install:essentials', NEW, deps)
    expect(result).toMatchObject({ ok: true, sig: NEW, followers: ['install:debugger'] })
    expect(puts).toEqual([{ 'install:essentials': NEW, 'install:debugger': NEW, site: SITE }])
  })

  it('a debugger pointed at another package stays put', async () => {
    const { deps, puts } = harness({ 'install:essentials': OLD, 'install:debugger': SLIM })
    const result = await setHiveRoot(HOST, 'install:essentials', NEW, deps)
    expect(result.followers).toBeUndefined()
    expect(puts).toEqual([{ 'install:essentials': NEW, 'install:debugger': SLIM }])
  })

  it('an index with no debugger gains none', async () => {
    const { deps, puts } = harness({ 'install:essentials': OLD })
    await setHiveRoot(HOST, 'install:essentials', NEW, deps)
    expect(puts).toEqual([{ 'install:essentials': NEW }])
  })

  it('a first essentials stamp names no debugger', async () => {
    const { deps, puts } = harness(null)
    await setHiveRoot(HOST, 'install:essentials', NEW, deps)
    expect(puts).toEqual([{ 'install:essentials': NEW }])
  })

  it('moving the debugger itself never moves essentials', async () => {
    const { deps, puts } = harness({ 'install:essentials': OLD, 'install:debugger': OLD })
    await setHiveRoot(HOST, 'install:debugger', SLIM, deps)
    expect(puts).toEqual([{ 'install:essentials': OLD, 'install:debugger': SLIM }])
  })

  it('an unchanged essentials stamp writes nothing, even with a debugger behind', async () => {
    const { deps, puts } = harness({ 'install:essentials': NEW, 'install:debugger': OLD })
    const result = await setHiveRoot(HOST, 'install:essentials', NEW, deps)
    expect(result.reason).toBe('unchanged')
    expect(puts).toEqual([])
  })
})
