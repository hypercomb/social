// sharing/hive-backup.ts
//
// THE WHOLE HIVE, KEPT ON YOUR HOSTS AS CIPHERTEXT, AND OPENED AGAIN AFTER A BROWSER CLEAR (jwize 2026-11-27: "have our
// host backup our files with a private key … a snapshot of the current operating system as it is but not a full history
// of everything just the genome … I might lose things if a browser clear happens").
//
//   back up:  the hive's seal (one signature for the current tree — no history) → a CARRIER atom { kind, head, at }
//             → the closure of the carrier this hive HOLDS, sealed atom by atom (sealed-publish.ts publishSealed,
//             unchanged) → an envelope sealing the door secret to this key, every device on its key list, AND the
//             RECOVERY KEY → ciphertext, door and envelope uploaded to each host → the envelope named in the signed index
//             under `backup:hive`. ONE slot: the newest backup replaces the last. History is not in it.
//   restore:  the recovery file says which hosts, which index and which recovery secret → the index on each host → the
//             envelope opens with the recovery key → every atom is opened, CHECKED against its signature and kept →
//             the caller makes the carried seal the live hive (seal-restore.ts, exactly as /restore does).
//
// WHY A RECOVERY KEY. This device's signing key lives in this browser's storage only (nostr-signer.ts), so a browser
// clear takes the key with the hive: a backup sealed to it alone could never be opened again. The recovery key is a
// second key, minted on the first backup and handed to the participant ONCE as a file they keep offline — the same
// shape as the mail recovery key (documentation/mail.md). Only its PUBLIC half is remembered here, so the doctrine holds:
// a secret never enters a pool, a layer, an event or an upload (documentation/becoming-a-host.md, jwize 2026-10-07).
//
// WHAT TRAVELS EACH TIME. Atoms are sealed CONVERGENTLY (content-cipher `sealAtom`): the same bytes always seal to the
// same ciphertext, and host sync sends nothing the host already holds (a HEAD first). So a second backup uploads only
// what changed since the first, and a resource that many participants hold — a public picture, a shared package —
// is ONE object on a flat-heap host (the Cloudflare worker dedups by signature for free). Only the door and the
// envelope are new every time.
//
// WHAT IS NOT IN IT. The closure is what this hive HOLDS: an atom the tree names but this browser never fetched (a
// resource it reads from a host on demand) is already on that host, and a restored tree resolves it the same way.
// Pools of meaning outside the tree (chat threads, settings, the hidden lens) are not in the seal and not in the backup.
//
// The orchestration takes its collaborators as arguments; `live*` wires them to the running hive.

import { collectClosure, signBytes } from './sealed-closure.js'
import { openSealedVersion, publishSealed, type SealedPublishDeps } from './sealed-publish.js'
import { envelopeBytes, openEnvelope, parseEnvelope, sealEnvelope, type Nip44 } from './sealed-envelope.js'

const SIG = /^[0-9a-f]{64}$/
const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/

/** The signed index's name for the one hive backup of a key: a colon root, so it is never a place, a door or a page. */
export const BACKUP_ROOT_KEY = 'backup:hive'
export const BACKUP_CARRIER_KIND = 'hive-backup'
/** The pool that remembers the recovery key's PUBLIC half: a colon meaning, so no tile can name it. */
export const BACKUP_RECOVERY_MEANING = 'backup:recovery'
export const RECOVERY_FILE_KIND = 'hypercomb-recovery'

// ── the carrier ──

export type BackupCarrier = { readonly kind: typeof BACKUP_CARRIER_KIND; readonly head: string; readonly at: number }

export const backupCarrierBytes = (head: string, at: number): Uint8Array =>
  new TextEncoder().encode(JSON.stringify({ kind: BACKUP_CARRIER_KIND, head, at }))

/** A carrier, believed only as far as its shape. */
export const parseBackupCarrier = (bytes: Uint8Array | null): BackupCarrier | null => {
  if (!bytes) return null
  let raw: Record<string, unknown>
  try { raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> } catch { return null }
  const head = String(raw?.['head'] ?? '').toLowerCase()
  const at = Number(raw?.['at'])
  if (raw?.['kind'] !== BACKUP_CARRIER_KIND || !SIG.test(head) || !Number.isFinite(at)) return null
  return { kind: BACKUP_CARRIER_KIND, head, at }
}

// ── the recovery key ──

/** What this hive remembers about its recovery key: the public half, and the index it was made for. */
export type RecoveryRecord = { readonly v: 1; readonly recovery: string; readonly publisher: string; readonly at: number }

export const parseRecoveryRecord = (bytes: Uint8Array | null): RecoveryRecord | null => {
  if (!bytes) return null
  let raw: Record<string, unknown>
  try { raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown> } catch { return null }
  const recovery = String(raw?.['recovery'] ?? '').toLowerCase()
  const publisher = String(raw?.['publisher'] ?? '').toLowerCase()
  if (raw?.['v'] !== 1 || !SIG.test(recovery) || !SIG.test(publisher)) return null
  return { v: 1, recovery, publisher, at: Number(raw['at']) || 0 }
}

/** The file the participant keeps offline. It holds the recovery SECRET: it is never written anywhere but the
 *  participant's own download. */
export type RecoveryFile = {
  readonly kind: typeof RECOVERY_FILE_KIND
  readonly v: 1
  /** The key whose signed index names the backup. */
  readonly publisher: string
  /** Where the backup was kept, first to try first. */
  readonly hosts: readonly string[]
  readonly recovery: string
  readonly secret: string
  readonly made: string
}

export const recoveryFileText = (file: Omit<RecoveryFile, 'kind' | 'v'>): string =>
  JSON.stringify({
    kind: RECOVERY_FILE_KIND, v: 1,
    note: 'Keep this file somewhere safe and offline. It opens your hive backup after a browser clear. Anyone holding it can read that backup.',
    ...file,
  }, null, 2)

/** A recovery file, believed only as far as its shape. */
export const parseRecoveryFile = (text: string): RecoveryFile | null => {
  let raw: Record<string, unknown>
  try { raw = JSON.parse(String(text ?? '')) as Record<string, unknown> } catch { return null }
  const publisher = String(raw?.['publisher'] ?? '').toLowerCase()
  const recovery = String(raw?.['recovery'] ?? '').toLowerCase()
  const secret = String(raw?.['secret'] ?? '').toLowerCase()
  const hosts = Array.isArray(raw?.['hosts'])
    ? [...new Set((raw['hosts'] as unknown[]).map(host => String(host ?? '').trim().toLowerCase()).filter(host => HOST.test(host)))].slice(0, 16)
    : []
  if (raw?.['kind'] !== RECOVERY_FILE_KIND || raw?.['v'] !== 1) return null
  // No hosts is a folder-only backup: the restore opens it from the folder.
  if (!SIG.test(publisher) || !SIG.test(recovery) || !SIG.test(secret)) return null
  return { kind: RECOVERY_FILE_KIND, v: 1, publisher, hosts, recovery, secret, made: String(raw['made'] ?? '') }
}

/** NIP-44 for a raw secret: what the recovery key lends while a restore runs, and is then dropped. */
export const nip44FromSecret = async (secretHex: string): Promise<Nip44 | null> => {
  if (!SIG.test(secretHex)) return null
  const nip44 = await import('nostr-tools/nip44')
  const secret = Uint8Array.from(secretHex.match(/../g)!.map(pair => parseInt(pair, 16)))
  return {
    encrypt: async (peer, text) => { try { return nip44.encrypt(text, nip44.getConversationKey(secret, peer)) } catch { return null } },
    decrypt: async (peer, payload) => { try { return nip44.decrypt(payload, nip44.getConversationKey(secret, peer)) } catch { return null } },
  }
}

/** A fresh recovery key pair. The secret goes to the participant's file and nowhere else. */
export const mintRecoveryKey = async (): Promise<{ secret: string; recovery: string }> => {
  const { generateSecretKey, getPublicKey } = await import('nostr-tools/pure')
  const secretBytes = generateSecretKey()
  const secret = [...secretBytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
  return { secret, recovery: getPublicKey(secretBytes).toLowerCase() }
}

// ── back up ──

export type BackupDeps = {
  /** The hosts that take uploads for the hive, first to try first. */
  readonly hosts: () => Promise<readonly string[]>
  /** The key the index is signed under, and this device's own. */
  readonly publisher: () => Promise<string>
  readonly own: () => Promise<string>
  /** The keys this key's list names on `host`: each device of the participant's. Empty when it holds no list. */
  readonly devices: (host: string, publisher: string) => Promise<readonly string[]>
  readonly nip44: () => Nip44 | null
  /** The hive's current seal — one signature for the whole current tree — or null when it cannot be sealed. */
  readonly seal: () => Promise<string | null>
  readonly getBytes: (sig: string) => Promise<Uint8Array | null>
  /** The recovery key's public half, when this hive holds one for `publisher`. */
  readonly recovery: (publisher: string) => Promise<string | null>
  readonly upload: (host: string) => SealedPublishDeps['upload']
  /** Name the envelope under `key` in this key's signed index on `host`. */
  readonly setRoot: (host: string, key: string, sig: string) => Promise<{ ok: boolean; reason?: string }>
  /** A folder to keep the backup in as well (backup-folder.ts), or null when there is none. */
  readonly folder?: () => Promise<BackupTarget | null>
  /** Where a backup is, as it goes: a whole hive takes minutes, and silence reads as nothing happening (jwize
   *  2026-11-30: "there is no way of knowing what is going on how much time is left … or when it finished"). */
  readonly progress?: (progress: BackupProgress) => void
  readonly now?: () => number
}

/** One step of a backup: reading the hive (no total yet), sealing it for a place, sending it there, naming it. */
export type BackupProgress = { readonly step: 'reading' | 'sealing' | 'sending' | 'naming'; readonly place: string; readonly done: number; readonly total: number }

/** A place a backup is kept: a host, or a folder the participant picked. */
export type BackupTarget = {
  readonly kind: 'host' | 'folder'
  readonly name: string
  /** The keys this key's list names there: each device of the participant's. */
  readonly devices: () => Promise<readonly string[]>
  readonly upload: SealedPublishDeps['upload']
  /** Name the envelope under `key` for `publisher` there. */
  readonly setRoot: (publisher: string, key: string, sig: string) => Promise<{ ok: boolean; reason?: string }>
}

/** What one place took: the files written, and the files it already had and so were not sent again (jwize 2026-12-03:
 *  "in the message you should put how many were skipped because they already existed"). Absent when it cannot tell. */
export type BackupPlaceCount = { readonly name: string; readonly sent?: number; readonly held?: number }

export type BackupResult =
  | { ok: true; head: string; hosts: string[]; folder: string | null; atoms: number; failed: { host: string; reason: string }[]; places: BackupPlaceCount[] }
  | { ok: false; reason: 'no-nip44' | 'no-signer' | 'no-host' | 'no-seal' | 'no-recovery' | 'nowhere'; failed?: { host: string; reason: string }[] }

/** Keep the whole current hive on every upload host, as ciphertext only this key, its devices and the recovery key
 *  open. The newest backup replaces the last one in the index; atoms the host already holds are not sent again. */
export async function backupHive(deps: BackupDeps): Promise<BackupResult> {
  const nip44 = deps.nip44()
  if (!nip44) return { ok: false, reason: 'no-nip44' }
  const publisher = (await deps.publisher().catch(() => '')).toLowerCase()
  const own = (await deps.own().catch(() => '')).toLowerCase()
  if (!SIG.test(publisher) || !SIG.test(own)) return { ok: false, reason: 'no-signer' }
  const recovery = String((await deps.recovery(publisher).catch(() => null)) ?? '').toLowerCase()
  if (!SIG.test(recovery)) return { ok: false, reason: 'no-recovery' }
  const hosts = [...new Set(await deps.hosts().catch(() => [] as string[]))]
  const folder = deps.folder ? await deps.folder().catch(() => null) : null
  if (!hosts.length && !folder) return { ok: false, reason: 'no-host' }
  const head = String((await deps.seal().catch(() => null)) ?? '').toLowerCase()
  if (!SIG.test(head)) return { ok: false, reason: 'no-seal' }

  const carrier = backupCarrierBytes(head, (deps.now ?? Date.now)())
  const carrierSig = await signBytes(carrier)
  let read = 0
  const getBytes = async (sig: string): Promise<Uint8Array | null> => {
    deps.progress?.({ step: 'reading', place: '', done: ++read, total: 0 })
    return sig === carrierSig ? carrier : deps.getBytes(sig)
  }
  // Walked once, then sealed from memory for every host. NO CEILING: the sharing walk stops at CLOSURE_ATOMS_MAX, and
  // jwize's own hive (12,634 places, ~22,000 atoms on 2026-11-27) is past it, so a capped backup refused the very hive
  // it exists for. A backup that keeps part of the tree would be worse than none; this one keeps all of it.
  const closure = await collectClosure(carrierSig, getBytes, Infinity)
  if (!closure.has(head)) return { ok: false, reason: 'no-seal' }
  const held = async (sig: string): Promise<Uint8Array | null> => closure.get(sig) ?? null

  const targets: BackupTarget[] = [
    ...hosts.map((host): BackupTarget => ({
      kind: 'host', name: host,
      devices: () => deps.devices(host, publisher),
      upload: deps.upload(host),
      setRoot: (_publisher, key, sig) => deps.setRoot(host, key, sig),
    })),
    ...(folder ? [folder] : []),
  ]
  const kept: BackupTarget[] = []
  const failed: { host: string; reason: string }[] = []
  const places: BackupPlaceCount[] = []
  let atoms = 0
  for (const target of targets) {
    const devices = (await target.devices().catch(() => [] as string[])).map(key => key.toLowerCase()).filter(key => SIG.test(key))
    const result = await publishSealed(carrierSig, [...new Set([publisher, recovery, ...devices])], {
      getBytes: held, upload: target.upload, nip44, publisher: own, limit: Infinity,
      progress: (step, done, total) => deps.progress?.({ step, place: target.name, done, total }),
      // One backup per key: the newest envelope replaces the last, never a list. Not history — the genome.
      setSealed: async envelopes => {
        deps.progress?.({ step: 'naming', place: target.name, done: 0, total: 1 })
        return target.setRoot(publisher, BACKUP_ROOT_KEY, envelopes[0]!)
      },
    })
    if (result.ok) {
      kept.push(target)
      atoms = result.atoms
      places.push({
        name: target.name,
        ...(typeof result.sent === 'number' ? { sent: result.sent } : {}),
        ...(typeof result.held === 'number' ? { held: result.held } : {}),
      })
    }
    else failed.push({ host: target.name, reason: result.detail ? `${result.reason}: ${result.detail}` : result.reason })
  }
  if (!kept.length) return { ok: false, reason: 'nowhere', failed }
  return {
    ok: true, head, atoms, failed, places,
    hosts: kept.filter(target => target.kind === 'host').map(target => target.name),
    folder: kept.find(target => target.kind === 'folder')?.name ?? null,
  }
}

// ── restore ──

export type RestoreDeps = {
  /** The roots of `publisher`'s verified signed index on `host`; null when it could not be read. */
  readonly roots: (host: string, publisher: string) => Promise<Readonly<Record<string, string>> | null>
  readonly fetcher: (host: string) => (sig: string) => Promise<Uint8Array | null>
  /** Keep one verified plaintext atom under its signature. */
  readonly put: (sig: string, bytes: Uint8Array) => Promise<boolean>
  readonly nip44: (secret: string) => Promise<Nip44 | null>
}

export type RestoreResult =
  | { ok: true; head: string; at: number; host: string; atoms: number }
  | { ok: false; reason: 'no-file' | 'no-backup' | 'unopened' | 'incomplete' | 'write-failed'; unread: string[] }

/** Bring the backup a recovery file names into this hive's store: every atom opened, checked and kept, the head last.
 *  It does not make the backup live — the caller does that with the returned head, as a new revision. */
export async function restoreHive(file: RecoveryFile | null, deps: RestoreDeps): Promise<RestoreResult> {
  if (!file) return { ok: false, reason: 'no-file', unread: [] }
  const nip44 = await deps.nip44(file.secret).catch(() => null)
  if (!nip44) return { ok: false, reason: 'no-file', unread: [] }
  return openBackup({ publisher: file.publisher, hosts: file.hosts, reader: file.recovery, nip44 }, deps)
}

/** How many atoms a restore fetches, opens and checks at once: as many as a backup sends at once (sealed-publish.ts
 *  UPLOAD_LANES). Each atom is a fetch from the host and three trips to the platform's crypto, and almost all of that is
 *  waiting — on a far host, and on a busy machine. One after another, a hive of twenty thousand atoms is twenty
 *  thousand round trips to its host end to end; eight at a time shares each wait among eight. Measured 2026-12-08 on
 *  two cores kept busy, with the host in memory: two thousand atoms took 83 seconds to open one at a time and one to
 *  two seconds eight at a time (sixteen was no faster).
 *
 *  Eight is gentle on the host. No host counts reads of a signature — the relay's buckets meter its socket, the worker
 *  and the Pages door serve every GET, hypercomb-serve only sheds past 64 connections at once — a browser opens at most
 *  six connections to one host however many reads wait, and the backup that put these atoms there sent them eight at a
 *  time with three requests each. A read the host refuses (a 429, a 5xx, a dropped connection) is a missing atom, as it
 *  was one at a time: that host's read ends whole, the lanes take no other atom from it, nothing from it is written,
 *  and the next host is asked. */
const RESTORE_LANES = 8

/** Who opens a backup: the key its index is signed under, the hosts to look on, and the key that reads the envelope
 *  with its NIP-44. The recovery key is one reader; a device on the key list is another (every backup seals to each). */
export type BackupOpener = { readonly publisher: string; readonly hosts: readonly string[]; readonly reader: string; readonly nip44: Nip44 }

/** Bring a backup into this hive's store with whichever key opens it. A DEVICE OF YOURS NEEDS NO FILE (jwize
 *  2026-11-30: "build option 2"): once `keys accept` lists the laptop's own key, the next backup seals to it, and the
 *  laptop opens it with that key alone — no secret ever crosses between the two. */
export async function openBackup(opener: BackupOpener, deps: Pick<RestoreDeps, 'roots' | 'fetcher' | 'put'>): Promise<RestoreResult> {
  const file = { publisher: opener.publisher.toLowerCase(), hosts: opener.hosts, recovery: opener.reader.toLowerCase() }
  const nip44 = opener.nip44
  if (!SIG.test(file.publisher) || !SIG.test(file.recovery)) return { ok: false, reason: 'no-file', unread: [] }
  const unread: string[] = []
  let worst: 'no-backup' | 'unopened' | 'incomplete' | 'write-failed' = 'no-backup'
  const rank = { 'no-backup': 0, unopened: 1, incomplete: 2, 'write-failed': 3 } as const
  const note = (reason: typeof worst): void => { if (rank[reason] > rank[worst]) worst = reason }

  for (const host of file.hosts) {
    const roots = await deps.roots(host, file.publisher).catch(() => null)
    if (!roots) { unread.push(host); continue }
    const envelope = String(roots[BACKUP_ROOT_KEY] ?? '').toLowerCase()
    if (!SIG.test(envelope)) continue
    const opened = await openSealedVersion([envelope], file.recovery, nip44, deps.fetcher(host)).catch(() => null)
    const carrier = opened ? parseBackupCarrier(await opened.read(opened.head).catch(() => null)) : null
    if (!opened || !carrier) { note('unopened'); continue }
    const wanted = opened.atoms.filter(sig => sig !== opened.head)
    // Kept by position, so the atoms go into the store in the order the key index names them however the lanes finish.
    const read: (Uint8Array | undefined)[] = new Array(wanted.length)
    let complete = true
    let next = 0
    const lane = async (): Promise<void> => {
      while (complete && next < wanted.length) {
        const at = next++
        const bytes = await opened.read(wanted[at]!).catch(() => null)
        // One atom that does not open and check ends the read: no lane takes another, and nothing is written.
        if (!bytes) { complete = false; return }
        read[at] = bytes
      }
    }
    // No lane rejects (a read that throws is a missing atom), so this waits for every read in flight: nothing is still
    // being fetched from this host once it is passed over for the next.
    await Promise.all(Array.from({ length: Math.min(RESTORE_LANES, wanted.length) }, lane))
    const atoms = new Map<string, Uint8Array>()
    if (complete) for (let at = 0; at < wanted.length; at++) atoms.set(wanted[at]!, read[at]!)
    if (!complete || !atoms.has(carrier.head)) { note('incomplete'); continue }
    // The head goes last: a hive that holds the head holds the whole tree.
    const order = [...atoms.keys()].filter(sig => sig !== carrier.head).concat(carrier.head)
    let written = true
    for (const sig of order) {
      const bytes = atoms.get(sig)!
      if (bytes.byteLength && !(await deps.put(sig, bytes).catch(() => false))) { written = false; break }
    }
    if (!written) { note('write-failed'); continue }
    return { ok: true, head: carrier.head, at: carrier.at, host, atoms: atoms.size }
  }
  return { ok: false, reason: worst, unread }
}

// ── the live collaborators ──

const ioc = <T,>(key: string): T | undefined => (window as unknown as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined

type StoreLike = {
  getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | undefined>
  openPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | undefined>
  getPoolDoc?: (pool: FileSystemDirectoryHandle | undefined) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'current' }) => Promise<string | null>
  writeLayerBytes?: (signature: string, bytes: ArrayBuffer) => Promise<void>
}
const store = (): StoreLike | undefined => ioc<StoreLike>('@hypercomb.social/Store')

/** The recovery record this hive keeps, or null. */
// ── reseal: let a device paired since the backup in, without sending the hive again ──
//
// THE RECIPIENT SET IS FIXED AT BACKUP TIME, and that is the defect this answers (jwize 2026-12-03: a laptop was
// paired THIRTEEN MINUTES after a backup and could not open it, on a hive of 8,857 files). `publishSealed` mints a
// fresh door secret on every run, so a key added to the list afterwards has no seal, and the only way in was to send
// the whole hive again. Nothing about the CONTENT changes when the audience does, though — so nothing about the
// content needs to move. A reseal keeps the door and every sealed atom exactly where they are and writes ONE new
// envelope: the same door secret, sealed to the key list as it stands now.
//
// ANY DEVICE THE BACKUP ALREADY OPENS CAN DO IT. NIP-44's conversation key is symmetric, so a member opens the seal
// the publisher made for it, and the publisher opens its own; whoever reseals becomes the new envelope's `from`,
// and every member reads against that. A device with no seal of its own cannot let itself in — which is the point.

export type ResealDeps = {
  readonly hosts: () => Promise<readonly string[]>
  readonly publisher: () => Promise<string>
  readonly own: () => Promise<string>
  readonly devices: (host: string, publisher: string) => Promise<readonly string[]>
  readonly recovery: (publisher: string) => Promise<string | null>
  readonly nip44: () => Nip44 | null
  readonly roots: RestoreDeps['roots']
  readonly fetcher: RestoreDeps['fetcher']
  readonly upload: (host: string) => SealedPublishDeps['upload']
  /** Name the envelope under `key` in this key's signed index on `host`. */
  readonly setRoot: (host: string, key: string, sig: string) => Promise<{ ok: boolean; reason?: string }>
  readonly progress?: (progress: BackupProgress) => void
}

/** One host's backup after a reseal: the envelope that now names it, and which keys it let in. */
export type ResealPlace = { readonly host: string; readonly envelope: string; readonly added: readonly string[]; readonly members: number }

export type ResealResult =
  | { ok: true; places: ResealPlace[]; failed: { host: string; reason: string }[] }
  | { ok: false; reason: 'no-nip44' | 'no-signer' | 'no-host' | 'no-recovery' | 'nowhere'; failed?: { host: string; reason: string }[] }

/** Seal the backup each host already holds to the key list as it stands now. The door and every atom stay as they
 *  are: one envelope is written per host, and a host where every key is already in is reported and left alone. */
export async function resealBackup(deps: ResealDeps): Promise<ResealResult> {
  const nip44 = deps.nip44()
  if (!nip44) return { ok: false, reason: 'no-nip44' }
  const publisher = (await deps.publisher().catch(() => '')).toLowerCase()
  const own = (await deps.own().catch(() => '')).toLowerCase()
  if (!SIG.test(publisher) || !SIG.test(own)) return { ok: false, reason: 'no-signer' }
  const recovery = String((await deps.recovery(publisher).catch(() => null)) ?? '').toLowerCase()
  if (!SIG.test(recovery)) return { ok: false, reason: 'no-recovery' }
  const hosts = [...new Set(await deps.hosts().catch(() => [] as string[]))]
  if (!hosts.length) return { ok: false, reason: 'no-host' }

  const places: ResealPlace[] = []
  const failed: { host: string; reason: string }[] = []
  for (const host of hosts) {
    const note = (reason: string): void => { failed.push({ host, reason }) }
    const roots = await deps.roots(host, publisher).catch(() => null)
    if (!roots) { note('the index could not be read'); continue }
    const named = String(roots[BACKUP_ROOT_KEY] ?? '').toLowerCase()
    if (!SIG.test(named)) { note('no backup is kept here'); continue }
    const bytes = await deps.fetcher(host)(named).catch(() => null)
    if (!bytes || (await signBytes(bytes)) !== named) { note('the envelope is not served'); continue }
    let raw: unknown
    try { raw = JSON.parse(new TextDecoder().decode(bytes)) } catch { note('the envelope could not be read'); continue }
    const envelope = parseEnvelope(raw)
    if (!envelope) { note('the envelope could not be read'); continue }
    // Opened, never assumed: a device with no seal here must not be able to write a new audience over the backup.
    const secret = await openEnvelope(envelope, own, nip44).catch(() => null)
    if (!secret) { note('this device cannot open the backup kept here'); continue }

    const devices = (await deps.devices(host, publisher).catch(() => [] as string[])).map(key => String(key).toLowerCase()).filter(key => SIG.test(key))
    const members = [...new Set([publisher, recovery, own, ...devices])]
    const added = members.filter(key => !envelope.seals[key])
    if (!added.length) { places.push({ host, envelope: named, added: [], members: Object.keys(envelope.seals).length }); continue }

    deps.progress?.({ step: 'sealing', place: host, done: 0, total: 1 })
    const resealed = await sealEnvelope({ door: envelope.door, secret, publisher: own, members }, nip44)
    if (!resealed) { note('the envelope could not be sealed'); continue }
    const data = envelopeBytes(resealed)
    const sig = await signBytes(data)
    // The bytes go first, the index after: the index only ever names what is served (as publishSealed).
    deps.progress?.({ step: 'sending', place: host, done: 0, total: 1 })
    const sent = await deps.upload(host)(new Map([[sig, data]])).catch(() => ({ ok: false as const, reason: 'the envelope could not be sent' }))
    if (!sent.ok) { note(sent.reason); continue }
    deps.progress?.({ step: 'naming', place: host, done: 0, total: 1 })
    const set = await deps.setRoot(host, BACKUP_ROOT_KEY, sig).catch(() => ({ ok: false, reason: 'the index could not be named' }))
    if (!set.ok) { note(set.reason ?? 'the index could not be named'); continue }
    places.push({ host, envelope: sig, added, members: Object.keys(resealed.seals).length })
  }
  if (!places.length) return { ok: false, reason: 'nowhere', failed }
  return { ok: true, places, failed }
}

export const readRecoveryRecord = async (): Promise<RecoveryRecord | null> => {
  const s = store()
  const pool = await (s?.openPool ?? s?.getPool)?.call(s, BACKUP_RECOVERY_MEANING).catch(() => undefined)
  const bytes = pool ? await s?.getPoolDoc?.(pool).catch(() => null) : null
  return parseRecoveryRecord(bytes ? new Uint8Array(bytes) : null)
}

/** Remember the recovery key's PUBLIC half. Replaces the last one: only the current recovery key seals new backups. */
export const writeRecoveryRecord = async (record: RecoveryRecord): Promise<boolean> => {
  const s = store()
  const pool = await s?.getPool?.(BACKUP_RECOVERY_MEANING).catch(() => undefined)
  if (!pool || !s?.putPoolDoc) return false
  const bytes = new TextEncoder().encode(JSON.stringify(record))
  return !!(await s.putPoolDoc(pool, bytes.buffer as ArrayBuffer, undefined, { keep: 'current' }).catch(() => null))
}

/** The hosts the hive's root publishes to — the same doors a root publish writes through. */
export const liveBackupHosts = async (): Promise<string[]> => {
  const { nodesFor } = await import('./publish-branch.js')
  const { isPublishNode } = await import('./zone-door.js')
  const { prepareAnchorHosts } = await import('./key-list.client.js')
  const hostSync = ioc<Parameters<typeof nodesFor>[1]>('@diamondcoreprocessor.com/HostSyncService')
  const hosts = (await nodesFor([], hostSync).catch(() => [] as string[])).filter(isPublishNode)
  // A device that keeps for an anchor has each host hold the anchor's list before any byte goes up.
  await prepareAnchorHosts(hosts).catch(() => undefined)
  return hosts
}

export const liveBackupDeps = async (seal: () => Promise<string | null>): Promise<BackupDeps> => {
  const sealed = await import('./sealed-publish.js')
  const pointer = await import('./hive-pointer.js')
  const { publisherKeyHex, listedKeys } = await import('./key-list.client.js')
  return {
    hosts: liveBackupHosts,
    publisher: publisherKeyHex,
    own: async () => String((await ioc<{ getPublicKeyHex?: () => Promise<string | null> }>('@diamondcoreprocessor.com/NostrSigner')?.getPublicKeyHex?.().catch(() => null)) ?? ''),
    devices: async (host, publisher) => [...((await listedKeys(host, publisher).catch(() => null)) ?? [])],
    nip44: sealed.liveNip44,
    seal,
    getBytes: sealed.liveGetBytes,
    recovery: async publisher => {
      const record = await readRecoveryRecord()
      return record && record.publisher === publisher ? record.recovery : null
    },
    upload: sealed.liveUpload,
    setRoot: async (host, key, sig) => {
      const set = await pointer.setHiveRoot(host, key, sig)
      return { ok: set.ok, ...(set.reason && !set.ok ? { reason: set.reason } : {}) }
    },
  }
}

/** This device as the reader of a backup: its own key, the key it publishes for (the anchor `keys accept` bound it
 *  to), and the hosts to look on — the ones named, then the anchor's. Null with no signer that decrypts. */
export const liveDeviceOpener = async (named: readonly string[] = []): Promise<BackupOpener | null> => {
  const { liveNip44 } = await import('./sealed-publish.js')
  const { publisherKeyHex } = await import('./key-list.client.js')
  const nip44 = liveNip44()
  const reader = String((await ioc<{ getPublicKeyHex?: () => Promise<string | null> }>('@diamondcoreprocessor.com/NostrSigner')?.getPublicKeyHex?.().catch(() => null)) ?? '').toLowerCase()
  const publisher = String((await publisherKeyHex().catch(() => '')) ?? '').toLowerCase()
  if (!nip44 || !SIG.test(reader) || !SIG.test(publisher)) return null
  const anchored = ioc<{ sources?: () => readonly string[] }>('@hypercomb.social/AnchorBinding')?.sources?.() ?? []
  // Not the root's hosts: finding those prepares the key list on each (a write), and a restore only reads.
  const hosts = [...new Set([...named, ...anchored].map(host => String(host ?? '').toLowerCase()).filter(host => HOST.test(host)))]
  return { publisher, hosts, reader, nip44 }
}

export const liveRestoreDeps = async (): Promise<RestoreDeps> => {
  const sealed = await import('./sealed-publish.js')
  const pointer = await import('./hive-pointer.js')
  return {
    roots: async (host, publisher) => {
      const read = await pointer.fetchHiveIndex(host, publisher, undefined, { fresh: true })
      return read.ok ? read.manifest.roots : read.reason === 'http' && read.status === 404 ? {} : null
    },
    fetcher: sealed.hostFetcher,
    // `writeLayerBytes`, as private-keep.ts: a sig-named file at the flat root, refused when the bytes do not hash to
    // their name, and never announced as something the participant authored.
    put: async (sig, bytes) => {
      const s = store()
      if (!s?.writeLayerBytes) return false
      try {
        await s.writeLayerBytes(sig, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)
        return true
      } catch { return false }
    },
    nip44: nip44FromSecret,
  }
}

/** This device, resealing: the backup collaborators for who may open it and where it is kept, and the restore ones
 *  for reading the index and the envelope back. Composed from both rather than written again, so a change to either
 *  reaches the reseal too. `liveBackupDeps` wants a seal to make a backup from; a reseal never makes one and never
 *  calls it, so it is handed a thunk that has nothing to give. */
export const liveResealDeps = async (): Promise<ResealDeps> => {
  const backup = await liveBackupDeps(async () => null)
  const restore = await liveRestoreDeps()
  return {
    hosts: backup.hosts,
    publisher: backup.publisher,
    own: backup.own,
    devices: backup.devices,
    recovery: backup.recovery,
    nip44: backup.nip44,
    upload: backup.upload,
    setRoot: backup.setRoot,
    roots: restore.roots,
    fetcher: restore.fetcher,
  }
}
