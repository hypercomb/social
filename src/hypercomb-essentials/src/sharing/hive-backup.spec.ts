// hive-backup.spec.ts — the whole hive kept as ciphertext on hosts, and opened on a CLEARED browser with only the
// recovery file. The seal and NIP-44 are the real ones (core's ciphers, nostr-tools): the point under test is that a
// key which never lived in the browser opens what the browser's own key sealed.

import { describe, expect, it, vi } from 'vitest'
import { sealAtom } from '@hypercomb/core'
import {
  BACKUP_ROOT_KEY, backupCarrierBytes, backupHive, mintRecoveryKey, nip44FromSecret, parseBackupCarrier,
  openBackup, parseRecoveryFile, recoveryFileText, restoreHive, type BackupDeps, type RestoreDeps,
} from './hive-backup.js'
import { CLOSURE_ATOMS_MAX, signBytes } from './sealed-closure.js'
import { BACKUP_FOLDER_INDEX, folderFetcher, folderRoots, folderTarget, type FolderIo } from './backup-folder.js'

const enc = (text: string): Uint8Array => new TextEncoder().encode(text)
const bytesOf = (data: Uint8Array | undefined): number[] => data ? [...data] : []

type Host = { bytes: Map<string, Uint8Array>; roots: Record<string, string>; puts: number }

const makeWorld = async () => {
  // The device's own key, and the recovery key the participant keeps offline.
  const device = await mintRecoveryKey()
  const recovery = await mintRecoveryKey()

  // A hive of three atoms: a picture, a note, and the root layer that names both.
  const picture = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])
  const pictureSig = await signBytes(picture)
  const note = enc('the bread rises overnight')
  const noteSig = await signBytes(note)
  const root = enc(JSON.stringify({ name: '', notes: [noteSig], resources: [pictureSig] }))
  const head = await signBytes(root)
  const local = new Map<string, Uint8Array>([[pictureSig, picture], [noteSig, note], [head, root]])
  const hosts: Record<string, Host> = {
    'one.example': { bytes: new Map(), roots: {}, puts: 0 },
    'two.example': { bytes: new Map(), roots: {}, puts: 0 },
  }
  const deviceNip44 = (await nip44FromSecret(device.secret))!

  let seal = head
  let clock = 1_000
  const backup = (over: Partial<BackupDeps> = {}): BackupDeps => ({
    hosts: async () => Object.keys(hosts),
    publisher: async () => device.recovery,
    own: async () => device.recovery,
    devices: async () => [],
    nip44: () => deviceNip44,
    seal: async () => seal,
    getBytes: async sig => local.get(sig) ?? null,
    recovery: async () => recovery.recovery,
    // A flat heap: an atom already held is not sent again (host-sync's HEAD).
    upload: host => async (atoms, onSent) => {
      let done = 0
      let sent = 0
      for (const [sig, bytes] of atoms) {
        if (!hosts[host]!.bytes.has(sig)) { hosts[host]!.bytes.set(sig, bytes); hosts[host]!.puts++; sent++ }
        onSent?.(++done, atoms.size)
      }
      return { ok: true, sent, held: atoms.size - sent }
    },
    setRoot: async (host, key, sig) => { hosts[host]!.roots[key] = sig; return { ok: true } },
    now: () => clock++,
    ...over,
  })

  // A cleared browser: an empty store and no key of its own.
  const cleared = () => {
    const store = new Map<string, Uint8Array>()
    const deps: RestoreDeps = {
      roots: async host => hosts[host]?.roots ?? null,
      fetcher: host => async sig => hosts[host]?.bytes.get(sig) ?? null,
      put: async (sig, bytes) => { store.set(sig, bytes); return true },
      nip44: nip44FromSecret,
    }
    return { store, deps }
  }
  const file = () => parseRecoveryFile(recoveryFileText({
    publisher: device.recovery, hosts: Object.keys(hosts), recovery: recovery.recovery, secret: recovery.secret, made: 'now',
  }))

  return {
    device, recovery, picture, pictureSig, note, noteSig, root, head, local, hosts, backup, cleared, file,
    setSeal: (next: string) => { seal = next },
  }
}

describe('a backup says where it is', () => {
  it('reads, then seals, sends and names for each place, every count up to its total', async () => {
    const world = await makeWorld()
    const seen: { step: string; place: string; done: number; total: number }[] = []
    const result = await backupHive(world.backup({ progress: p => seen.push({ ...p }) }))
    expect(result.ok).toBe(true)
    const steps = seen.map(p => `${p.step}:${p.place}`).filter((step, i, all) => step !== all[i - 1])
    expect(steps).toEqual([
      'reading:',
      'sealing:one.example', 'sending:one.example', 'naming:one.example',
      'sealing:two.example', 'sending:two.example', 'naming:two.example',
    ])
    const sent = seen.filter(p => p.step === 'sending' && p.place === 'one.example')
    expect(sent.at(-1)).toMatchObject({ done: sent.at(-1)!.total })
    expect(sent.at(-1)!.total).toBeGreaterThan(3)
    // Sealing counts from none to every atom too: the carrier, the root, the note and the picture.
    const sealing = seen.filter(p => p.step === 'sealing' && p.place === 'one.example')
    expect([sealing[0], sealing.at(-1)]).toMatchObject([{ done: 0, total: 4 }, { done: 4, total: 4 }])
  })
})

describe('a host backup of the whole hive', () => {
  it('is kept on every host as ciphertext only, under one colon root', async () => {
    const world = await makeWorld()
    const result = await backupHive(world.backup())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.head).toBe(world.head)
    expect(result.hosts).toEqual(['one.example', 'two.example'])
    for (const host of Object.values(world.hosts)) {
      expect(Object.keys(host.roots)).toEqual([BACKUP_ROOT_KEY])
      // No plaintext atom reaches a host.
      for (const sig of [world.head, world.noteSig, world.pictureSig]) expect(host.bytes.has(sig)).toBe(false)
      const everything = [...host.bytes.values()].map(bytes => new TextDecoder().decode(bytes)).join('\n')
      expect(everything).not.toContain('bread rises')
    }
  })

  it('opens on a cleared browser with the recovery file alone, every atom checked', async () => {
    const world = await makeWorld()
    await backupHive(world.backup())
    const { store, deps } = world.cleared()
    const restored = await restoreHive(world.file(), deps)
    expect(restored).toMatchObject({ ok: true, head: world.head, host: 'one.example' })
    expect(bytesOf(store.get(world.head))).toEqual(bytesOf(world.root))
    expect(bytesOf(store.get(world.noteSig))).toEqual(bytesOf(world.note))
    expect(bytesOf(store.get(world.pictureSig))).toEqual(bytesOf(world.picture))
  })

  it('sends only what changed on the next backup, and replaces the last one', async () => {
    const world = await makeWorld()
    await backupHive(world.backup())
    const first = world.hosts['one.example']!.puts
    const firstEnvelope = world.hosts['one.example']!.roots[BACKUP_ROOT_KEY]

    // One new note; the picture and the old note are unchanged.
    const added = enc('and is baked at dawn')
    const addedSig = await signBytes(added)
    const nextRoot = enc(JSON.stringify({ name: '', notes: [world.noteSig, addedSig], resources: [world.pictureSig] }))
    const nextHead = await signBytes(nextRoot)
    world.local.set(addedSig, added).set(nextHead, nextRoot)
    world.setSeal(nextHead)
    const next = await backupHive(world.backup())

    // New: the added note, the new root, the carrier, the door and the envelope. The picture and old note are not sent.
    expect(world.hosts['one.example']!.puts - first).toBe(5)
    // And the result says so, place by place: five sent, the picture and the old note already there.
    expect(next.ok && next.places.find(place => place.name === 'one.example')).toEqual({ name: 'one.example', sent: 5, held: 2 })
    expect(world.hosts['one.example']!.roots[BACKUP_ROOT_KEY]).not.toBe(firstEnvelope)
    const { store, deps } = world.cleared()
    expect(await restoreHive(world.file(), deps)).toMatchObject({ ok: true, head: nextHead })
    expect(bytesOf(store.get(addedSig))).toEqual(bytesOf(added))
  })

  it('seals identical files to identical ciphertext, so two hives share one copy on a host', async () => {
    const one = await makeWorld()
    const two = await makeWorld()
    await backupHive(one.backup())
    await backupHive(two.backup({ upload: one.backup().upload, now: () => 5 }))
    // Same three plaintext atoms in both hives → the same three ciphertexts; only each one's carrier, door and envelope differ.
    expect(one.hosts['one.example']!.bytes.size).toBe(3 + 3 * 2)
  })

  it('backs up what this hive holds and leaves out what it reads from a host on demand', async () => {
    const world = await makeWorld()
    world.local.delete(world.pictureSig) // never fetched into this browser
    const result = await backupHive(world.backup())
    expect(result).toMatchObject({ ok: true, atoms: 3 }) // root, note, carrier
  })
})

describe('a device of yours opens the backup with its own key', () => {
  it('opens on the laptop with no recovery file once its key is on the list', async () => {
    const world = await makeWorld()
    // The laptop made its own key; `keys accept` put the public half on the list. Its secret never left it.
    const laptop = await mintRecoveryKey()
    await backupHive(world.backup({ devices: async () => [laptop.recovery] }))
    const { store, deps } = world.cleared()
    const restored = await openBackup({
      publisher: world.device.recovery, hosts: ['one.example'], reader: laptop.recovery, nip44: (await nip44FromSecret(laptop.secret))!,
    }, deps)
    expect(restored).toMatchObject({ ok: true, head: world.head, host: 'one.example' })
    expect(bytesOf(store.get(world.noteSig))).toEqual(bytesOf(world.note))
  })

  it('does not open for a key that was not on the list when the backup was made', async () => {
    const world = await makeWorld()
    const stranger = await mintRecoveryKey()
    await backupHive(world.backup())
    const { store, deps } = world.cleared()
    const restored = await openBackup({
      publisher: world.device.recovery, hosts: ['one.example'], reader: stranger.recovery, nip44: (await nip44FromSecret(stranger.secret))!,
    }, deps)
    expect(restored).toMatchObject({ ok: false, reason: 'unopened' })
    expect(store.size).toBe(0)
  })
})

describe('what a backup refuses', () => {
  it('refuses without a recovery key, so nothing is sealed only to a key a clear would lose', async () => {
    const world = await makeWorld()
    expect(await backupHive(world.backup({ recovery: async () => null }))).toEqual({ ok: false, reason: 'no-recovery' })
    expect(world.hosts['one.example']!.puts).toBe(0)
  })

  it('refuses with no host, no seal or no encryption', async () => {
    const world = await makeWorld()
    expect(await backupHive(world.backup({ hosts: async () => [] }))).toEqual({ ok: false, reason: 'no-host' })
    expect(await backupHive(world.backup({ seal: async () => null }))).toEqual({ ok: false, reason: 'no-seal' })
    expect(await backupHive(world.backup({ nip44: () => null }))).toEqual({ ok: false, reason: 'no-nip44' })
  })

  it('keeps a hive past the sharing ceiling whole, and it opens whole', async () => {
    const world = await makeWorld()
    // Real atoms, each named by its own signature: one more than a shared branch may carry.
    const notes = await Promise.all(Array.from({ length: CLOSURE_ATOMS_MAX }, async (_, i) => {
      const bytes = enc(`note ${i}`)
      const sig = await signBytes(bytes)
      world.local.set(sig, bytes)
      return sig
    }))
    const big = enc(JSON.stringify({ name: '', notes }))
    const bigSig = await signBytes(big)
    world.local.set(bigSig, big)
    world.setSeal(bigSig)
    const kept = await backupHive(world.backup({ hosts: async () => ['one.example'] }))
    expect(kept).toMatchObject({ ok: true, atoms: CLOSURE_ATOMS_MAX + 2 }) // the notes, the root, the carrier
    const { store, deps } = world.cleared()
    expect(await restoreHive(world.file(), deps)).toMatchObject({ ok: true, head: bigSig })
    expect(store.size).toBe(CLOSURE_ATOMS_MAX + 1) // the notes and the root; the carrier is not hive content
  }, 240_000)

  it('names one host failing and keeps on the rest', async () => {
    const world = await makeWorld()
    const result = await backupHive(world.backup({
      setRoot: async (host, key, sig) => host === 'one.example' ? { ok: false, reason: 'index-unsafe: unreachable' } : (world.hosts[host]!.roots[key] = sig, { ok: true }),
    }))
    expect(result).toMatchObject({ ok: true, hosts: ['two.example'], failed: [{ host: 'one.example' }] })
  })
})

describe('a backup on a busy machine', () => {
  it('seals and opens many atoms at once, so the waits overlap instead of adding up', async () => {
    // Every atom is several trips to the platform's crypto and, on a restore, a fetch from the host. One atom at a time,
    // the hive past the ceiling above took fifteen seconds alone and ran out its four minutes on a busy runner: the
    // waits added up. This holds the overlap itself, which no timing can hold steadily.
    const world = await makeWorld()
    const notes = await Promise.all(Array.from({ length: 40 }, async (_, i) => {
      const bytes = enc(`lane note ${i}`)
      const sig = await signBytes(bytes)
      world.local.set(sig, bytes)
      return sig
    }))
    const root = enc(JSON.stringify({ name: '', notes }))
    const rootSig = await signBytes(root)
    world.local.set(rootSig, root)
    world.setSeal(rootSig)

    let hashing = 0
    let mostHashing = 0
    const digest = crypto.subtle.digest.bind(crypto.subtle)
    const spy = vi.spyOn(crypto.subtle, 'digest').mockImplementation(async (...args: Parameters<SubtleCrypto['digest']>) => {
      mostHashing = Math.max(mostHashing, ++hashing)
      try { return await digest(...args) } finally { hashing-- }
    })
    try {
      expect(await backupHive(world.backup({ hosts: async () => ['one.example'] }))).toMatchObject({ ok: true })
    } finally { spy.mockRestore() }
    expect(mostHashing).toBeGreaterThan(1)

    let fetching = 0
    let mostFetching = 0
    const { store, deps } = world.cleared()
    const restored = await restoreHive(world.file(), {
      ...deps,
      fetcher: host => async sig => {
        mostFetching = Math.max(mostFetching, ++fetching)
        // A host answers later, never in the same breath.
        await Promise.resolve()
        try { return world.hosts[host]?.bytes.get(sig) ?? null } finally { fetching-- }
      },
    })
    expect(restored).toMatchObject({ ok: true, head: rootSig })
    expect(store.size).toBe(41)
    expect(mostFetching).toBeGreaterThan(1)
  })
})

describe('what a restore refuses', () => {
  it('does not open with a different recovery key', async () => {
    const world = await makeWorld()
    await backupHive(world.backup())
    const stranger = await mintRecoveryKey()
    const forged = parseRecoveryFile(recoveryFileText({
      publisher: world.device.recovery, hosts: ['one.example'], recovery: stranger.recovery, secret: stranger.secret, made: '',
    }))
    const { store, deps } = world.cleared()
    expect(await restoreHive(forged, deps)).toEqual({ ok: false, reason: 'unopened', unread: [] })
    expect(store.size).toBe(0)
  })

  it('writes nothing when a ciphertext is missing on the host', async () => {
    const world = await makeWorld()
    await backupHive(world.backup())
    for (const host of Object.values(world.hosts)) {
      const envelope = host.roots[BACKUP_ROOT_KEY]
      // Drop every atom but the envelope and the door: the key index opens, an atom does not.
      const door = JSON.parse(new TextDecoder().decode(host.bytes.get(envelope!)!)).door as string
      for (const sig of [...host.bytes.keys()]) if (sig !== envelope && sig !== door) { host.bytes.delete(sig); break }
    }
    const { store, deps } = world.cleared()
    const restored = await restoreHive(world.file(), deps)
    expect(restored.ok).toBe(false)
    expect(store.size).toBe(0)
  })

  it('passes over a host that refuses one read while others are in flight, writes nothing from it, and opens from the next', async () => {
    // A host answers a 429 or drops a request now and then, and the fetcher says null for it (sealed-publish.ts
    // hostFetcher). Many reads are in flight at once; the one refusal still ends that host's read whole.
    const world = await makeWorld()
    const notes = await Promise.all(Array.from({ length: 40 }, async (_, i) => {
      const bytes = enc(`refused read note ${i}`)
      const sig = await signBytes(bytes)
      world.local.set(sig, bytes)
      return { sig, bytes }
    }))
    const root = enc(JSON.stringify({ name: '', notes: notes.map(note => note.sig) }))
    const rootSig = await signBytes(root)
    world.local.set(rootSig, root)
    world.setSeal(rootSig)
    expect(await backupHive(world.backup())).toMatchObject({ ok: true, hosts: ['one.example', 'two.example'] })

    // Sealing is convergent, so the sixth note's ciphertext is known here: one.example will not serve it.
    const refused = await signBytes((await sealAtom(notes[5]!.bytes)).bytes)
    expect(world.hosts['one.example']!.bytes.has(refused)).toBe(true)
    let readsOfOne = 0
    let puts = 0
    const { store, deps } = world.cleared()
    const restored = await restoreHive(world.file(), {
      ...deps,
      fetcher: host => async sig => {
        if (host === 'one.example') readsOfOne++
        // A host answers later, never in the same breath.
        await Promise.resolve()
        return host === 'one.example' && sig === refused ? null : world.hosts[host]?.bytes.get(sig) ?? null
      },
      put: async (sig, bytes) => { puts++; store.set(sig, bytes); return true },
    })
    expect(restored).toMatchObject({ ok: true, head: rootSig, host: 'two.example' })
    // Everything written came from two.example, each atom once: the root and the forty notes.
    expect(puts).toBe(41)
    expect(store.size).toBe(41)
    // one.example's read ended at the refusal: its envelope, door and carrier, and fewer than its forty-one atoms.
    expect(readsOfOne).toBeLessThan(3 + 41)
  })

  it('says no backup when the hosts name none, and which hosts could not be read', async () => {
    const world = await makeWorld()
    const { deps } = world.cleared()
    const file = parseRecoveryFile(recoveryFileText({
      publisher: world.device.recovery, hosts: ['one.example', 'gone.example'], recovery: world.recovery.recovery, secret: world.recovery.secret, made: '',
    }))
    expect(await restoreHive(file, deps)).toEqual({ ok: false, reason: 'no-backup', unread: ['gone.example'] })
  })
})

describe('the files a backup is made of', () => {
  it('reads a carrier and nothing else as one', () => {
    const head = 'a'.repeat(64)
    expect(parseBackupCarrier(backupCarrierBytes(head, 5))).toEqual({ kind: 'hive-backup', head, at: 5 })
    expect(parseBackupCarrier(enc('{"kind":"private-tile","head":"' + head + '","at":1}'))).toBeNull()
    expect(parseBackupCarrier(enc('nope'))).toBeNull()
  })

  it('reads a recovery file only when every part of it is whole', async () => {
    const key = await mintRecoveryKey()
    const good = recoveryFileText({ publisher: key.recovery, hosts: ['Jwize.com', 'localhost:7777'], recovery: key.recovery, secret: key.secret, made: 'x' })
    expect(parseRecoveryFile(good)).toMatchObject({ hosts: ['jwize.com', 'localhost:7777'], secret: key.secret })
    expect(parseRecoveryFile(good.replace(key.secret, 'short'))).toBeNull()
    // No hosts is a folder-only backup, still a whole file.
    expect(parseRecoveryFile(recoveryFileText({ publisher: key.recovery, hosts: [], recovery: key.recovery, secret: key.secret, made: '' }))).toMatchObject({ hosts: [] })
    expect(parseRecoveryFile('{}')).toBeNull()
    expect(parseRecoveryFile('not json')).toBeNull()
  })
})

describe('a backup kept in a folder', () => {
  const memoryFolder = () => {
    const files = new Map<string, Uint8Array>()
    let writes = 0
    const io: FolderIo = {
      has: async (name, size) => files.get(name)?.byteLength === size,
      read: async name => files.get(name) ?? null,
      write: async (name, bytes) => { files.set(name, bytes); writes++ },
    }
    return { files, io, writes: () => writes }
  }

  it('keeps ciphertext only, with no host at all, and opens on a cleared browser from the folder', async () => {
    const world = await makeWorld()
    const folder = memoryFolder()
    const result = await backupHive(world.backup({ hosts: async () => [], folder: async () => folderTarget(folder.io, 'Backups') }))
    expect(result).toMatchObject({ ok: true, hosts: [], folder: 'Backups', head: world.head })
    for (const sig of [world.head, world.noteSig, world.pictureSig]) expect(folder.files.has(sig)).toBe(false)
    const everything = [...folder.files.values()].map(bytes => new TextDecoder().decode(bytes)).join(' ')
    expect(everything).not.toContain('bread rises')
    expect(Object.values(world.hosts).every(host => host.bytes.size === 0)).toBe(true)

    const { store, deps } = world.cleared()
    const file = parseRecoveryFile(recoveryFileText({
      publisher: world.device.recovery, hosts: [], recovery: world.recovery.recovery, secret: world.recovery.secret, made: 'now',
    }))!
    const restored = await restoreHive({ ...file, hosts: ['Backups'] }, {
      ...deps, roots: (_host, publisher) => folderRoots(folder.io, publisher), fetcher: () => folderFetcher(folder.io),
    })
    expect(restored).toMatchObject({ ok: true, head: world.head })
    expect(bytesOf(store.get(world.noteSig))).toEqual(bytesOf(world.note))
    expect(bytesOf(store.get(world.pictureSig))).toEqual(bytesOf(world.picture))
  })

  it('is kept beside the hosts, and the next backup writes only what changed', async () => {
    const world = await makeWorld()
    const folder = memoryFolder()
    const withFolder = () => world.backup({ folder: async () => folderTarget(folder.io, 'Backups') })
    const first = await backupHive(withFolder())
    expect(first).toMatchObject({ ok: true, hosts: ['one.example', 'two.example'], folder: 'Backups' })
    const firstWrites = folder.writes()

    const second = await backupHive(withFolder())
    // Same hive: the atoms are the same files; only the carrier, door, envelope and index are new.
    expect(folder.writes() - firstWrites).toBeLessThanOrEqual(4)
    // The folder counts what it skipped: every sealed atom already there, only the new carrier, door and envelope sent.
    const kept = second.ok ? second.places.find(place => place.name === 'Backups') : null
    expect(kept?.sent).toBeLessThanOrEqual(3)
    expect((kept?.sent ?? 0) + (kept?.held ?? 0)).toBe(second.ok ? second.atoms + 2 : -1)
    expect(kept?.held).toBeGreaterThan(0)
  })

  it('names nothing for another key', async () => {
    const world = await makeWorld()
    const folder = memoryFolder()
    await backupHive(world.backup({ hosts: async () => [], folder: async () => folderTarget(folder.io, 'Backups') }))
    expect(folder.files.has(BACKUP_FOLDER_INDEX)).toBe(true)
    expect(await folderRoots(folder.io, world.device.recovery)).not.toBeNull()
    expect(await folderRoots(folder.io, 'b'.repeat(64))).toBeNull()
  })
})
