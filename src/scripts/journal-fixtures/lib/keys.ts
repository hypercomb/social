// scripts/journal-fixtures/lib/keys.ts
//
// THE THREE FIXTURE KEYS. Made once by script and kept only in the ignored
// scratch root (`<repo>/.tmp/W0-15/keys.json`), never in the source tree, so
// every run of the fixtures signs as the same three participants and every
// fixture host admits the same three keys.
//
//   ana   the fixture hive's own participant; the relay's one writer (its operator),
//         and a friend of the worker, so her hive can publish to either host
//   ben   the publisher bound to the fixture worker's zone; a stranger to the relay
//   cleo  a friend of the fixture worker: stores there; a stranger to the relay
//
// A secret is never printed. Commands show public keys only.

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'
import { isScratch, scratchFile } from './paths.js'

export const FIXTURE_KEY_NAMES = ['ana', 'ben', 'cleo'] as const
export type FixtureKeyName = typeof FIXTURE_KEY_NAMES[number]

export const FIXTURE_KEY_ROLES: Readonly<Record<FixtureKeyName, string>> = {
  ana: "the fixture hive's own participant; the relay's writer; a friend of the worker",
  ben: "the publisher bound to the worker's zone; a stranger to the relay",
  cleo: 'a friend of the worker; a stranger to the relay',
}

/** Anything that can sign: a fixture key, or a throwaway one a proof makes for a stranger. */
export interface Signer {
  /** 64 hex characters. Never printed. */
  readonly secret: string
  readonly pubkey: string
}

export interface FixtureKey extends Signer {
  readonly name: FixtureKeyName
  readonly role: string
}

export interface UnsignedEvent { kind: number; created_at: number; tags: string[][]; content: string }
export interface SignedEvent extends UnsignedEvent { id: string; pubkey: string; sig: string }

const HEX64 = /^[0-9a-f]{64}$/
const toHex = (bytes: Uint8Array): string => Buffer.from(bytes).toString('hex')
const fromHex = (hex: string): Uint8Array => new Uint8Array(Buffer.from(hex, 'hex'))

/** Where the keys are kept. Always inside the ignored scratch root. */
export const keysFile = (): string => scratchFile('keys.json')

const readKeys = (file: string): FixtureKey[] | null => {
  if (!existsSync(file)) return null
  try {
    const held = JSON.parse(readFileSync(file, 'utf8')) as { keys?: unknown }
    const keys = Array.isArray(held.keys) ? held.keys as FixtureKey[] : []
    const sound = FIXTURE_KEY_NAMES.every((name, index) => {
      const key = keys[index]
      return key?.name === name && HEX64.test(key.secret) && key.pubkey === getPublicKey(fromHex(key.secret))
    })
    return sound && keys.length === FIXTURE_KEY_NAMES.length
      ? keys.map(key => ({ name: key.name, role: FIXTURE_KEY_ROLES[key.name], secret: key.secret, pubkey: key.pubkey }))
      : null
  } catch { return null }
}

/**
 * The three keys: read from the scratch root, made there the first time.
 * `renew` throws the old ones away, which also means every fixture host must
 * be restarted and every seeded profile is another participant's.
 */
export function fixtureKeys(options: { renew?: boolean } = {}): { keys: FixtureKey[]; file: string; made: boolean } {
  const file = keysFile()
  if (!isScratch(file)) throw new Error(`fixture keys are kept only under the ignored scratch root; ${file} is not there`)
  const held = options.renew ? null : readKeys(file)
  if (held) return { keys: held, file, made: false }
  if (existsSync(file) && !options.renew) {
    throw new Error(`${file} is there and does not hold three sound fixture keys; delete it or run keys.ts --renew`)
  }
  const keys: FixtureKey[] = FIXTURE_KEY_NAMES.map(name => {
    const secret = generateSecretKey()
    return { name, role: FIXTURE_KEY_ROLES[name], secret: toHex(secret), pubkey: getPublicKey(secret) }
  })
  writeFileSync(file, JSON.stringify({
    about: 'Fixture keys for the cigar journal build (scripts/journal-fixtures). Throwaway keys for loopback hosts only. This file stays in the ignored scratch root and is never committed.',
    made: new Date().toISOString(),
    keys,
  }, null, 2) + '\n')
  return { keys, file, made: true }
}

export const keyNamed = (keys: readonly FixtureKey[], name: string): FixtureKey => {
  const key = keys.find(one => one.name === name)
  if (!key) throw new Error(`no fixture key "${name}"; the three are ${FIXTURE_KEY_NAMES.join(', ')}`)
  return key
}

/** A key no host knows, held in memory only: for showing that a stranger is refused. */
export function strangerKey(): Signer {
  const secret = generateSecretKey()
  return { secret: toHex(secret), pubkey: getPublicKey(secret) }
}

/** Sign an event as a key. */
export const signAs = (key: Signer, event: UnsignedEvent): SignedEvent =>
  finalizeEvent(event, fromHex(key.secret)) as unknown as SignedEvent
