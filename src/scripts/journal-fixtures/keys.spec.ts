// @vitest-environment node
// scripts/journal-fixtures/keys.spec.ts
//
// The three fixture keys: made by script, kept only under the ignored scratch
// root, the same on every later run, and never printed.

import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { verifyEvent } from 'nostr-tools/pure'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { FIXTURE_KEY_NAMES, fixtureKeys, keyNamed, keysFile, signAs, strangerKey } from './lib/keys.js'
import { FIXTURES, REPO_TMP, ROOT, isScratch, scratchRoot } from './lib/paths.js'
import { specScratch, type SpecScratch } from './lib/spec-scratch.js'

let own: SpecScratch
beforeAll(() => { own = specScratch('keys') })
afterAll(() => own.done())

describe('the fixture keys', () => {
  it('are made once, under the scratch root and nowhere in the source tree', () => {
    const first = fixtureKeys()
    expect(first.made).toBe(true)
    expect(first.keys.map(key => key.name)).toEqual([...FIXTURE_KEY_NAMES])
    expect(first.file).toBe(keysFile())
    expect(isScratch(first.file)).toBe(true)
    expect(relative(REPO_TMP, first.file).startsWith('..')).toBe(false)
    expect(relative(ROOT, first.file).startsWith('..')).toBe(true)
    for (const key of first.keys) {
      expect(key.secret).toMatch(/^[0-9a-f]{64}$/)
      expect(key.pubkey).toMatch(/^[0-9a-f]{64}$/)
      expect(key.role.length).toBeGreaterThan(0)
    }
    expect(new Set(first.keys.map(key => key.pubkey)).size).toBe(3)
  })

  it('are the same three on every later run, so seeding is repeatable', () => {
    const first = fixtureKeys()
    const again = fixtureKeys()
    expect(again.made).toBe(false)
    expect(again.keys).toEqual(first.keys)
    expect(keyNamed(again.keys, 'ben').pubkey).toBe(first.keys[1]?.pubkey)
    expect(() => keyNamed(again.keys, 'dora')).toThrow(/no fixture key "dora"/)
  })

  it('sign as themselves', () => {
    const ana = keyNamed(fixtureKeys().keys, 'ana')
    const event = signAs(ana, { kind: 1, created_at: 1_700_000_000, tags: [], content: 'fixture' })
    expect(event.pubkey).toBe(ana.pubkey)
    expect(verifyEvent(event as never)).toBe(true)
    expect(strangerKey().pubkey).not.toBe(ana.pubkey)
  })

  it('are thrown away only when asked', () => {
    const before = fixtureKeys().keys
    const renewed = fixtureKeys({ renew: true })
    expect(renewed.made).toBe(true)
    expect(renewed.keys.map(key => key.pubkey)).not.toEqual(before.map(key => key.pubkey))
    // A file that is there and is not three sound keys is never silently replaced.
    writeFileSync(keysFile(), '{"keys":[]}')
    expect(() => fixtureKeys()).toThrow(/does not hold three sound fixture keys/)
    expect(fixtureKeys({ renew: true }).made).toBe(true)
  })

  it('cannot be sent anywhere but the ignored scratch root', () => {
    const held = process.env['JOURNAL_FIXTURES_TMP']
    try {
      process.env['JOURNAL_FIXTURES_TMP'] = join(ROOT, 'scripts', 'journal-fixtures', 'keys-here')
      expect(() => scratchRoot()).toThrow(/must be a folder inside/)
      expect(() => fixtureKeys()).toThrow(/must be a folder inside/)
    } finally { process.env['JOURNAL_FIXTURES_TMP'] = held }
  })

  it('are never printed: the command shows public keys only', () => {
    const { keys } = fixtureKeys()
    const tsx = pathToFileURL(join(ROOT, 'node_modules', 'tsx', 'dist', 'loader.mjs')).href
    for (const flags of [[], ['--json']]) {
      const ran = spawnSync(process.execPath, ['--import', tsx, join(FIXTURES, 'keys.ts'), ...flags], { encoding: 'utf8', env: process.env, cwd: ROOT })
      expect(ran.status, ran.stderr).toBe(0)
      const printed = `${ran.stdout}\n${ran.stderr}`
      for (const key of keys) {
        expect(printed).toContain(key.pubkey)
        expect(printed).not.toContain(key.secret)
      }
    }
    // The command read the keys this spec made; it made no others.
    expect(JSON.parse(readFileSync(keysFile(), 'utf8')).keys.map((key: { pubkey: string }) => key.pubkey)).toEqual(keys.map(key => key.pubkey))
  }, 60_000)
})
