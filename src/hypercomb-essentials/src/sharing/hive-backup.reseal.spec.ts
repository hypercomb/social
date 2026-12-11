// hive-backup.reseal.spec.ts — A DEVICE LISTED AFTER A BACKUP GETS IN, AND THE HIVE IS NOT SENT AGAIN.
//
// The case is jwize's, 2026-12-03: a laptop was paired thirteen minutes after a backup of 8,857 files and could not
// open it, because a backup seals to the key list as it stood when it ran. The crypto here is the real one (core's
// ciphers, nostr-tools), so what is under test is the actual claim — the laptop's own key opens the backup after a
// reseal, the door and every sealed atom are untouched, and exactly one new object is written.

import { describe, expect, it } from 'vitest'
import {
  BACKUP_ROOT_KEY, backupHive, mintRecoveryKey, nip44FromSecret, openBackup, resealBackup,
  type BackupDeps, type ResealDeps, type RestoreDeps,
} from './hive-backup.js'
import { signBytes } from './sealed-closure.js'
import { parseEnvelope } from './sealed-envelope.js'

const enc = (text: string): Uint8Array => new TextEncoder().encode(text)

type Host = { bytes: Map<string, Uint8Array>; roots: Record<string, string>; puts: number }

const makeWorld = async () => {
  const device = await mintRecoveryKey()   // the hive that makes the backup
  const recovery = await mintRecoveryKey() // the file kept offline
  const laptop = await mintRecoveryKey()   // paired AFTER the backup
  const stranger = await mintRecoveryKey() // never listed, never sealed

  const note = enc('the bread rises overnight')
  const noteSig = await signBytes(note)
  const root = enc(JSON.stringify({ name: '', notes: [noteSig], resources: [] }))
  const head = await signBytes(root)
  const local = new Map<string, Uint8Array>([[noteSig, note], [head, root]])

  const hosts: Record<string, Host> = { 'one.example': { bytes: new Map(), roots: {}, puts: 0 } }
  const deviceNip44 = (await nip44FromSecret(device.secret))!

  /** Who the key list names, changed by the test as devices are paired. */
  let listed: string[] = []

  const upload: BackupDeps['upload'] = host => async atoms => {
    for (const [sig, bytes] of atoms) {
      if (!hosts[host]!.bytes.has(sig)) { hosts[host]!.bytes.set(sig, bytes); hosts[host]!.puts++ }
    }
    return { ok: true }
  }

  const backup = (over: Partial<BackupDeps> = {}): BackupDeps => ({
    hosts: async () => Object.keys(hosts),
    publisher: async () => device.recovery,
    own: async () => device.recovery,
    devices: async () => listed,
    nip44: () => deviceNip44,
    seal: async () => head,
    getBytes: async sig => local.get(sig) ?? null,
    recovery: async () => recovery.recovery,
    upload,
    setRoot: async (host, key, sig) => { hosts[host]!.roots[key] = sig; return { ok: true } },
    now: () => 1_000,
    ...over,
  })

  const reseal = (over: Partial<ResealDeps> = {}): ResealDeps => ({
    hosts: async () => Object.keys(hosts),
    publisher: async () => device.recovery,
    own: async () => device.recovery,
    devices: async () => listed,
    recovery: async () => recovery.recovery,
    nip44: () => deviceNip44,
    roots: async host => hosts[host]?.roots ?? null,
    fetcher: host => async sig => hosts[host]?.bytes.get(sig) ?? null,
    upload,
    setRoot: async (host, key, sig) => { hosts[host]!.roots[key] = sig; return { ok: true } },
    ...over,
  })

  const readerDeps = (): Pick<RestoreDeps, 'roots' | 'fetcher' | 'put'> & { store: Map<string, Uint8Array> } => {
    const store = new Map<string, Uint8Array>()
    return {
      store,
      roots: async host => hosts[host]?.roots ?? null,
      fetcher: host => async sig => hosts[host]?.bytes.get(sig) ?? null,
      put: async (sig, bytes) => { store.set(sig, bytes); return true },
    }
  }

  /** Can this key open the backup kept on the host, with nothing but its own key? */
  const opens = async (key: { secret: string; recovery: string }) => {
    const nip44 = (await nip44FromSecret(key.secret))!
    const deps = readerDeps()
    const result = await openBackup({ publisher: device.recovery, hosts: ['one.example'], reader: key.recovery, nip44 }, deps)
    return { result, store: deps.store }
  }

  const envelopeNow = async () => {
    const host = hosts['one.example']!
    const sig = host.roots[BACKUP_ROOT_KEY]!
    return { sig, envelope: parseEnvelope(JSON.parse(new TextDecoder().decode(host.bytes.get(sig)!)))! }
  }

  return {
    device, recovery, laptop, stranger, head, noteSig, hosts, backup, reseal, opens, envelopeNow,
    pair: (key: string) => { listed = [...listed, key] },
  }
}

describe('a device paired after a backup', () => {
  it('cannot open it, and can once the backup is resealed — without the hive being sent again', async () => {
    const world = await makeWorld()
    expect((await backupHive(world.backup())).ok).toBe(true)

    const before = await world.envelopeNow()
    const sentByTheBackup = world.hosts['one.example']!.puts

    // The laptop is paired now — listed, but the envelope was sealed before it existed.
    world.pair(world.laptop.recovery)
    expect((await world.opens(world.laptop)).result.ok).toBe(false)

    const resealed = await world.reseal()
    const result = await resealBackup(resealed)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.places).toHaveLength(1)
    expect(result.places[0]!.added).toEqual([world.laptop.recovery])

    // EXACTLY ONE new object: the envelope. Not one atom of the hive moved.
    expect(world.hosts['one.example']!.puts).toBe(sentByTheBackup + 1)

    const after = await world.envelopeNow()
    expect(after.sig).not.toBe(before.sig)
    expect(after.envelope.door).toBe(before.envelope.door)

    // And the laptop opens the backup with its own key alone — the same hive the device backed up.
    const opened = await world.opens(world.laptop)
    expect(opened.result.ok).toBe(true)
    if (!opened.result.ok) return
    expect(opened.result.head).toBe(world.head)
    expect(opened.store.has(world.noteSig)).toBe(true)
  })

  it('leaves everyone who could already open it able to', async () => {
    const world = await makeWorld()
    expect((await backupHive(world.backup())).ok).toBe(true)
    world.pair(world.laptop.recovery)
    expect((await resealBackup(world.reseal())).ok).toBe(true)

    expect((await world.opens(world.recovery)).result.ok).toBe(true)
    expect((await world.opens(world.device)).result.ok).toBe(true)
  })
})

describe('a reseal with nothing to let in', () => {
  it('says so and writes nothing', async () => {
    const world = await makeWorld()
    expect((await backupHive(world.backup())).ok).toBe(true)
    const named = world.hosts['one.example']!.roots[BACKUP_ROOT_KEY]
    const sent = world.hosts['one.example']!.puts

    const result = await resealBackup(world.reseal())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.places[0]!.added).toEqual([])
    expect(world.hosts['one.example']!.puts).toBe(sent)
    expect(world.hosts['one.example']!.roots[BACKUP_ROOT_KEY]).toBe(named)
  })
})

describe('a device the backup does not open', () => {
  it('cannot reseal it, so it cannot write itself an audience', async () => {
    const world = await makeWorld()
    expect((await backupHive(world.backup())).ok).toBe(true)
    const before = await world.envelopeNow()

    const strangerNip44 = (await nip44FromSecret(world.stranger.secret))!
    const result = await resealBackup(world.reseal({
      own: async () => world.stranger.recovery,
      nip44: () => strangerNip44,
    }))

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('nowhere')
    expect(result.failed?.[0]?.reason).toContain('cannot open')
    expect((await world.envelopeNow()).sig).toBe(before.sig)
    expect((await world.opens(world.stranger)).result.ok).toBe(false)
  })
})

describe('a host with no backup', () => {
  it('is reported, not written to', async () => {
    const world = await makeWorld()
    const result = await resealBackup(world.reseal())
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('nowhere')
    expect(result.failed?.[0]?.reason).toBe('no backup is kept here')
  })
})
