// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TRANSFER_PACKS_MEANING } from '../../hypercomb-runtime/src/transfer-pack.js'
import { packToPublicHost } from './pack-public-host.js'
import { poolAddress } from './pool-address.js'

const ROOT = 'a'.repeat(64)
const POOL = poolAddress(TRANSFER_PACKS_MEANING)
const PACK = createHash('sha256').update('the pack').digest('hex')
let dir: string
let puts: Array<[string, string]>
const lines: string[] = []
const deps = (over = {}) => ({ dirs: [dir], has: async () => false, put: (key: string, bytes: Uint8Array) => { puts.push([key, new TextDecoder().decode(bytes)]) }, log: (line: string) => { lines.push(line) }, ...over })

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'pack-host-'))
  mkdirSync(join(dir, POOL))
  writeFileSync(join(dir, POOL, ROOT), PACK)
  writeFileSync(join(dir, PACK), 'the pack')
  puts = []; lines.length = 0
})
afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

describe('a revision\'s transfer pack on the public host', () => {
  it('leaves the pack first, then the note that names it', async () => {
    expect(await packToPublicHost(ROOT, deps())).toBe(true)
    expect(puts).toEqual([[PACK, 'the pack'], [`${POOL}/${ROOT}`, PACK]])
  })
  it('sends no bytes the host already holds', async () => {
    expect(await packToPublicHost(ROOT, deps({ has: async () => true }))).toBe(true)
    expect(puts).toEqual([[`${POOL}/${ROOT}`, PACK]])
  })
  it('names no pack whose bytes are not what its name says', async () => {
    writeFileSync(join(dir, PACK), 'something else')
    expect(await packToPublicHost(ROOT, deps())).toBe(false)
    expect(puts).toEqual([])
  })
  it('a pack that did not land is not named, and says how to try again', async () => {
    expect(await packToPublicHost(ROOT, deps({ put: (key: string) => { puts.push([key, '']); throw new Error('offline') } }))).toBe(false)
    expect(puts.map(([key]) => key)).toEqual([PACK])
    expect(lines.join('\n')).toContain(`--sig ${ROOT}`)
  })
})
