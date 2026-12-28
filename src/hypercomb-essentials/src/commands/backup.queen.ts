// commands/backup.queen.ts
//
// `/backup` — keep the whole hive, as it is now, on your hosts as ciphertext.
//
//   /backup           → asks once, then seals the hive and keeps it on every host the root publishes to
//   /backup folder    → the same, and also into a folder you pick (a disk, a USB stick, a OneDrive folder); every
//                       later /backup keeps it there too. With no host turned on, /backup asks for a folder.
//   /backup restore   → asks once, then opens a recovery file and makes the kept hive live again — from the hosts it
//                       names, or from the backup folder when they do not hold it
//   /backup jwize.com → the same, kept on that host too, even when the root publishes nowhere (jwize 2026-11-30: "I
//                       want to get it on a private host … then restore it to my laptop"). The host must take your
//                       uploads; it serves only ciphertext. `/backup restore jwize.com` reads it from there, even with
//                       a recovery file that named no host.
//
// A DEVICE OF YOURS RESTORES WITH ITS OWN KEY. `/backup restore` tries this device's key first: list the laptop with
// `keys allow` (here) and `keys accept` (there), run `/backup keys jwize.com` here so the backup opens for the laptop
// too, then `/backup restore jwize.com` there — no recovery file, and no secret crosses. The file is the way back when
// every device is lost.
//
// WHO MAY OPEN IT IS NOT WHAT IS IN IT. A backup seals to the key list as it stood when it ran, so a device listed
// afterwards cannot open it — and until `/backup keys` the only way in was to send the whole hive again (jwize
// 2026-12-03: a laptop paired thirteen minutes after a backup of 8,857 files). `/backup keys` writes one new envelope
// and nothing else: the same door, the same atoms, the key list as it stands now.
//
// One gesture, one confirm. It backs up the GENOME — the seal of the current tree, one signature — never the history,
// and it sends only what the host does not already hold (sharing/hive-backup.ts says why both are true).
//
// THE RECOVERY FILE. A browser clear takes this device's signing key with the hive, so the first backup mints a
// recovery key and saves its secret as a file the participant keeps offline. Every backup is sealed to it as well. A
// restore asks for that file; nothing else can open the backup on a fresh browser. Only the key's public half is kept
// in the hive.
//
// Restore is a forward commit through the same walk as /restore (seal-restore.ts): nothing is deleted, and a restore
// point is taken first when there is anything to come back to.

import { EffectBus, get, requestConfirm, I18N_IOC_KEY, QueenBee, type I18nProvider } from '@hypercomb/core'
import { SNAPSHOTS_SLOT, readSnapshots } from '../history/snapshots-slot.js'
import { applySealAt } from '../history/seal-restore.js'
import type { HistoryService } from '../history/history.service.js'
import {
  backupHive, liveBackupDeps, liveBackupHosts, liveDeviceOpener, liveRestoreDeps, mintRecoveryKey, openBackup, parseRecoveryFile,
  liveResealDeps, readRecoveryRecord, recoveryFileText, resealBackup, restoreHive, writeRecoveryRecord,
  type BackupProgress, type BackupResult, type ResealResult, type RestoreResult,
} from '../sharing/hive-backup.js'
import {
  folderFetcher, folderRoots, folderTarget, hasBackupFolder, liveFolderIo, pickBackupFolder, rememberedBackupFolder,
} from '../sharing/backup-folder.js'

const LINEAGE_KEY = '@hypercomb.social/Lineage'
const SNAPSHOT_QUEEN_KEY = '@diamondcoreprocessor.com/SnapshotQueenBee'
const HISTORY_KEY = '@diamondcoreprocessor.com/HistoryService'

interface SnapshotQueenLike { createRestorePoint?: (name: string) => Promise<boolean> }
interface LineageLike { explorerSegments?: () => readonly string[] }

export class BackupQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'backup'
  override description = 'Keep the whole hive as it is now on your hosts, encrypted — only what changed is sent'
  override descriptionKey = 'slash.backup'
  override options = ['restore', 'folder', 'keys']
  override examples = [
    { input: '/backup', result: 'Seals the hive and keeps it on your hosts as ciphertext only you can open' },
    { input: '/backup your-domain.com', result: 'Also keeps it on that host, which takes your uploads and serves only ciphertext' },
    { input: '/backup folder', result: 'Also keeps it in a folder you pick, as ciphertext; later backups keep it there too' },
    { input: '/backup restore', result: 'Opens your recovery file and makes the kept hive live again' },
    { input: '/backup keys', result: 'Lets a device you listed since the last backup open it, without sending the hive again' },
  ]

  #running = false

  protected async execute(args: string): Promise<void> {
    if (this.#running) return
    this.#running = true
    try {
      const words = String(args ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
      const { isPublishNode } = await import('../sharing/zone-door.js')
      // A host named on the line: a domain, never a word of its own.
      const named = [...new Set(words.filter(word => word.includes('.') || word.includes(':')).filter(isPublishNode))]
      if (words.includes('keys')) await this.#reseal(named)
      else if (words.includes('restore')) await this.#restore(named)
      else await this.#backup(words.includes('folder'), named)
    } finally { this.#running = false }
  }

  // ── back up ─────────────────────────────────────────────

  async #backup(pickFolder: boolean, named: readonly string[] = []): Promise<void> {
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    const title = this.#t(i18n, 'backup.title', 'Backup')
    const hosts = [...new Set([...(await liveBackupHosts().catch(() => [] as string[])), ...named])]
    if (named.length) {
      // A named host holds the key list before any byte goes up, as the root's hosts do.
      const { prepareAnchorHosts } = await import('../sharing/key-list.client.js')
      await prepareAnchorHosts([...named]).catch(() => undefined)
    }
    const remembered = await hasBackupFolder().catch(() => false)
    // No host and no folder yet: a folder is where it goes.
    if (!hosts.length && !remembered) pickFolder = true
    if (pickFolder && !this.#canPickFolder()) {
      if (!hosts.length) {
        this.#toast('error', title, this.#t(i18n, 'backup.no-host',
          'No host takes your uploads yet — turn on a host for your hive, then run /backup again.'))
        return
      }
      this.#toast('info', title, this.#t(i18n, 'backup.folder.unsupported', 'This browser cannot write to a folder, so only your hosts are used.'))
      pickFolder = false
    }
    const folderWord = pickFolder
      ? this.#t(i18n, 'backup.folder.pick-next', 'a folder you pick next')
      : remembered ? this.#t(i18n, 'backup.folder.yours', 'your backup folder') : ''
    const places = [...hosts, ...(folderWord ? [folderWord] : [])].join(', ')

    const { publisherKeyHex } = await import('../sharing/key-list.client.js')
    const publisher = String((await publisherKeyHex().catch(() => '')) ?? '').toLowerCase()
    if (!/^[0-9a-f]{64}$/.test(publisher)) {
      this.#toast('error', title, this.#t(i18n, 'backup.no-signer', 'This browser has no signing key to back up with.'))
      return
    }
    const record = await readRecoveryRecord().catch(() => null)
    const needsRecovery = !record || record.publisher !== publisher

    const confirmed = await requestConfirm({
      title: 'backup.confirm.title',
      message: 'backup.confirm.message',
      messageParams: { hosts: places },
      ...(needsRecovery ? { warning: 'backup.confirm.recovery' } : {}),
      confirmLabel: 'backup.confirm.go',
      cancelLabel: 'backup.confirm.cancel',
    })
    if (!confirmed) return

    // The folder first, while the confirm click still counts as the participant's gesture (the browser asks for it).
    const handle = pickFolder ? await pickBackupFolder('readwrite') : remembered ? await rememberedBackupFolder().catch(() => null) : null
    if (pickFolder && !handle && !hosts.length) return
    if ((pickFolder || remembered) && !handle) this.#activity(this.#t(i18n, 'backup.folder.skipped', 'backup folder not opened — keeping it on your hosts only'), '✕')
    const io = handle ? await liveFolderIo(handle, true).catch(() => null) : null

    // The recovery key first: a backup sealed to a key nobody saved could not be opened after a clear.
    if (needsRecovery) {
      const key = await mintRecoveryKey()
      this.#save(recoveryFileText({ publisher, hosts, recovery: key.recovery, secret: key.secret, made: new Date().toISOString() }))
      if (!(await writeRecoveryRecord({ v: 1, recovery: key.recovery, publisher, at: Date.now() }))) {
        this.#toast('error', title, this.#t(i18n, 'backup.recovery-failed', 'The recovery key could not be remembered — nothing was backed up.'))
        return
      }
      this.#activity(this.#t(i18n, 'backup.recovery-saved', 'recovery file saved — keep it offline'), '🔑')
    }

    // The seal is the snapshot's: one signature for the current tree, and a local restore point beside it.
    this.#activity(this.#t(i18n, 'backup.sealing', 'sealing your hive…'), '●')
    const seal = async (): Promise<string | null> => {
      const snapshot = get<SnapshotQueenLike>(SNAPSHOT_QUEEN_KEY)
      if (!snapshot?.createRestorePoint) return null
      const label = `host backup ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
      if (!(await snapshot.createRestorePoint(label))) return null
      return (await readSnapshots()).at(-1)?.seal ?? null
    }
    const sendingTo = [...hosts, ...(io && handle ? [handle.name] : [])].join(', ')
    this.#activity(this.#t(i18n, 'backup.sending', 'keeping it on {hosts}…', { hosts: sendingTo }), '●')
    const progress = this.#progress(i18n, title)
    const result = await backupHive({
      ...(await liveBackupDeps(seal)),
      hosts: async () => hosts,
      folder: async () => io && handle ? folderTarget(io, handle.name) : null,
      progress: progress.show,
    }).finally(progress.end)
    this.#reportBackup(i18n, title, result)
  }

  /** ONE TOAST THAT SAYS WHERE THE BACKUP IS (jwize 2026-11-30: "there is no way of knowing what is going on how much
   *  time is left, if it is doing anything at all or when it finished"). It stays up, changes in place at most once a
   *  second, gives the time left once a step has run long enough to measure, and goes when the backup ends — the done
   *  or failed toast follows it. */
  #progress(i18n: I18nProvider | undefined, title: string): { show: (p: BackupProgress) => void; end: () => void } {
    const key = 'backup-progress'
    let shown = 0
    let lastStep = ''
    let stepStart = 0
    const count = (n: number): string => n.toLocaleString()
    const left = (done: number, total: number): string => {
      const spent = Date.now() - stepStart
      if (done < 20 || spent < 5_000 || total <= done) return ''
      const minutes = Math.ceil(((spent / done) * (total - done)) / 60_000)
      return minutes <= 1
        ? this.#t(i18n, 'backup.progress.left-minute', ' — under a minute left')
        : this.#t(i18n, 'backup.progress.left', ' — about {minutes} min left', { minutes })
    }
    const show = (p: BackupProgress): void => {
      const step = `${p.step}|${p.place}`
      if (step !== lastStep) { lastStep = step; stepStart = Date.now(); shown = 0 }
      const now = Date.now()
      if (now - shown < 1_000 && p.done !== p.total) return
      shown = now
      const message =
        p.step === 'reading' ? this.#t(i18n, 'backup.progress.reading', 'Reading your hive — {done} files so far', { done: count(p.done) })
        : p.step === 'sealing' ? this.#t(i18n, 'backup.progress.sealing', 'Encrypting {done} of {total} files for {place}', { done: count(p.done), total: count(p.total), place: p.place }) + left(p.done, p.total)
        : p.step === 'sending' ? this.#t(i18n, 'backup.progress.sending', 'Sending to {place}: {done} of {total} files', { done: count(p.done), total: count(p.total), place: p.place }) + left(p.done, p.total)
        : this.#t(i18n, 'backup.progress.naming', 'Naming the backup on {place}…', { place: p.place })
      EffectBus.emit('toast:show', { type: 'info', title, message, duration: 0, key })
    }
    return { show, end: () => EffectBus.emit('toast:dismiss', { key }) }
  }

  #reportBackup(i18n: I18nProvider | undefined, title: string, result: BackupResult): void {
    if (result.ok) {
      for (const miss of result.failed) this.#activity(`${miss.host}: ${miss.reason}`, '✕')
      // Each place says how many files it took and how many it already had, so a repeat backup shows it skipped them.
      const count = (n: number): string => n.toLocaleString()
      const places = result.places.map(place =>
        typeof place.sent === 'number' && typeof place.held === 'number'
          ? this.#t(i18n, 'backup.done.place', '{place}: {sent} sent, {held} already there', { place: place.name, sent: count(place.sent), held: count(place.held) })
          : place.name).join('; ')
      this.#toast(result.failed.length ? 'info' : 'success', title, this.#t(i18n, 'backup.done.counts',
        'Backed up {seal}, {atoms} files. {places}.',
        { seal: result.head.slice(0, 8), atoms: count(result.atoms), places }))
      return
    }
    for (const miss of result.failed ?? []) this.#activity(`${miss.host}: ${miss.reason}`, '✕')
    const reasons: Record<string, string> = {
      'no-nip44': 'This signer cannot encrypt (no NIP-44), so nothing was backed up.',
      'no-signer': 'This browser has no signing key to back up with.',
      'no-host': 'No host takes your uploads yet — turn on a host for your hive, then run /backup again.',
      'no-seal': 'The hive could not be sealed, so nothing was backed up.',
      'no-recovery': 'There is no recovery key for this hive yet — run /backup again.',
      nowhere: 'No host took the backup — see the activity log.',
    }
    this.#toast('error', title, this.#t(i18n, `backup.failed.${result.reason}`, reasons[result.reason] ?? result.reason))
  }

  // ── restore ─────────────────────────────────────────────

  async #restore(named: readonly string[] = []): Promise<void> {
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    const title = this.#t(i18n, 'backup.restore.title', 'Restore backup')
    const confirmed = await requestConfirm({
      title: 'backup.restore.confirm.title',
      message: 'backup.restore.confirm.message',
      confirmLabel: 'backup.restore.confirm.go',
      cancelLabel: 'backup.restore.confirm.cancel',
    })
    if (!confirmed) return

    const live = await liveRestoreDeps()
    let result: RestoreResult = { ok: false, reason: 'no-backup', unread: [] }
    // This device's own key first: once `keys accept` listed it, every backup since is sealed to it, and no file is
    // needed. The recovery file is asked for only when this key opens nothing.
    const device = await liveDeviceOpener(named).catch(() => null)
    if (device?.hosts.length) {
      this.#activity(this.#t(i18n, 'backup.restore.device', 'opening your backup with this device\'s key on {hosts}…', { hosts: device.hosts.join(', ') }), '●')
      result = await openBackup(device, live)
    }
    if (!result.ok && result.reason !== 'write-failed') result = await this.#restoreWithFile(i18n, title, named, live)
    if (!result.ok) {
      if (result.reason !== 'no-file') this.#reportRestoreFailure(i18n, title, result)
      return
    }
    await this.#makeLive(i18n, title, result)
  }

  /** The recovery file's way: the hosts it names (and any named on the line), then the backup folder. A failure the
   *  participant already heard about, or a pick they cancelled, comes back as `no-file`. */
  async #restoreWithFile(i18n: I18nProvider | undefined, title: string, named: readonly string[], live: Awaited<ReturnType<typeof liveRestoreDeps>>): Promise<RestoreResult> {
    const quiet: RestoreResult = { ok: false, reason: 'no-file', unread: [] }
    const text = await this.#pick()
    if (text === null) return quiet
    const parsed = parseRecoveryFile(text)
    // A host named on the line is read first, beside the ones the file names.
    const file = parsed ? { ...parsed, hosts: [...new Set([...named, ...parsed.hosts])] } : null
    if (!file) {
      this.#toast('error', title, this.#t(i18n, 'backup.restore.bad-file', 'That is not a Hypercomb recovery file.'))
      return quiet
    }

    let result: RestoreResult = { ok: false, reason: 'no-backup', unread: [] }
    if (file.hosts.length) {
      this.#activity(this.#t(i18n, 'backup.restore.fetching', 'opening your backup on {hosts}…', { hosts: file.hosts.join(', ') }), '●')
      result = await restoreHive(file, live)
    }
    // Not on the hosts (or none named, or no network): the backup folder. A fresh confirm, because picking a folder
    // needs the participant's own gesture.
    if (!result.ok && result.reason !== 'write-failed' && this.#canPickFolder()) {
      const fromFolder = await requestConfirm({
        title: 'backup.restore.folder.title',
        message: file.hosts.length ? 'backup.restore.folder.message' : 'backup.restore.folder.only',
        confirmLabel: 'backup.restore.folder.go',
        cancelLabel: 'backup.restore.confirm.cancel',
      })
      const handle = fromFolder ? await pickBackupFolder('read') : null
      const io = handle ? await liveFolderIo(handle, false).catch(() => null) : null
      if (handle && !io) {
        this.#toast('error', title, this.#t(i18n, 'backup.restore.folder.none', 'That folder holds no Hypercomb backup — pick the folder you backed up to.'))
        return quiet
      }
      if (io && handle) {
        this.#activity(this.#t(i18n, 'backup.restore.fetching', 'opening your backup on {hosts}…', { hosts: handle.name }), '●')
        result = await restoreHive({ ...file, hosts: [handle.name] }, {
          ...live, roots: (_host, publisher) => folderRoots(io, publisher), fetcher: () => folderFetcher(io),
        })
      } else if (!file.hosts.length) return quiet
    }
    return result
  }

  async #makeLive(i18n: I18nProvider | undefined, title: string, result: Extract<RestoreResult, { ok: true }>): Promise<void> {
    // A WAY BACK THAT IS ONE GESTURE, ALWAYS (jwize 2026-12-03: "make restore always take a restore point"). It was taken
    // only when the hive already had snapshots, so a browser that never snapshotted had no single way back: the restore
    // writes one marker in every place that differs, and undo is per place. The point is a seal — one signature that
    // enters the whole tree as it is now — so `/restore` brings it back from whatever root is live then.
    // A hive that was never written (a new laptop) has nothing to come back to: no point, and no warning about one.
    const nothingHere = await this.#hiveIsUntouched()
    const point = `before host restore ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`
    const taken = !nothingHere
      && (await get<SnapshotQueenLike>(SNAPSHOT_QUEEN_KEY)?.createRestorePoint?.(point).catch(() => false) ?? false)
    if (!taken && !nothingHere) {
      // No way back could be kept: the participant decides, never the restore. Said in words, not keys: this module
      // reaches a site before the site's own catalog does, and the dialog prints a key it cannot find.
      const anyway = await requestConfirm({
        title: this.#t(i18n, 'backup.restore.nopoint.title', 'No way back could be saved'),
        message: this.#t(i18n, 'backup.restore.nopoint.message',
          'A restore point of the hive here could not be taken, so after restoring there is no single step back to it. Restore anyway?'),
        confirmLabel: this.#t(i18n, 'backup.restore.nopoint.go', 'Restore anyway'),
        cancelLabel: this.#t(i18n, 'backup.restore.confirm.cancel', 'Not now'),
      })
      if (!anyway) {
        this.#toast('info', title, this.#t(i18n, 'backup.restore.nopoint.stopped',
          'Nothing in your hive was changed.'))
        return
      }
    }
    const applied = await applySealAt([], result.head, [SNAPSHOTS_SLOT])
    this.#repaint()
    if (applied.failed > 0 && applied.changed === 0) {
      this.#toast('error', title, this.#t(i18n, 'backup.restore.apply-failed',
        'The backup was brought in, but its tree could not be made live.'))
      return
    }
    this.#toast('success', title, taken
      ? this.#t(i18n, 'backup.restore.done.point',
        'Restored the backup from {when} — {changed} places changed. /restore {point} brings back what was here before.',
        { when: new Date(result.at).toLocaleString(), changed: applied.changed, point })
      : this.#t(i18n, 'backup.restore.done',
        'Restored the backup from {when} — {changed} places changed. Run /backup to save a new recovery file for this browser.',
        { when: new Date(result.at).toLocaleString(), changed: applied.changed }))
  }

  /** Nothing was ever written at the root of this hive. A doubt answers no, so the restore point is still tried. */
  async #hiveIsUntouched(): Promise<boolean> {
    try {
      const history = get<HistoryService>(HISTORY_KEY)
      if (!history?.isUntouched) return false
      return await history.isUntouched(await history.sign({ explorerSegments: () => [] }))
    } catch { return false }
  }

  #reportRestoreFailure(i18n: I18nProvider | undefined, title: string, result: Extract<RestoreResult, { ok: false }>): void {
    for (const host of result.unread) this.#activity(`${host}: could not be read`, '✕')
    const reasons: Record<string, string> = {
      'no-file': 'That recovery file could not be used.',
      'no-backup': 'No backup was found on the hosts this file names.',
      unopened: 'A backup was found, but this recovery file does not open it.',
      incomplete: 'The backup is missing files on its host, so nothing was restored.',
      'write-failed': 'The backup could not be written into this browser.',
    }
    this.#toast('error', title, this.#t(i18n, `backup.restore.failed.${result.reason}`, reasons[result.reason] ?? result.reason))
  }

  // ── let the devices in ──────────────────────────────────

  /** `/backup keys` — seal the backup each host already holds to the key list as it stands now. A device listed
   *  after the last backup has no seal and cannot open it; this gives it one without sending the hive again. */
  async #reseal(named: readonly string[] = []): Promise<void> {
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    const title = this.#t(i18n, 'backup.title', 'Backup')
    if (named.length) {
      const { prepareAnchorHosts } = await import('../sharing/key-list.client.js')
      await prepareAnchorHosts([...named]).catch(() => undefined)
    }
    const deps = await liveResealDeps()
    const hosts = [...new Set([...(await deps.hosts().catch(() => [] as string[])), ...named])]
    if (!hosts.length) {
      this.#toast('error', title, this.#t(i18n, 'backup.no-host',
        'No host takes your uploads yet — turn on a host for your hive, then run /backup again.'))
      return
    }
    this.#activity(this.#t(i18n, 'backup.keys.working', 'letting your devices into the backup on {hosts}…', { hosts: hosts.join(', ') }), '●')
    const progress = this.#progress(i18n, title)
    let result: ResealResult
    try {
      result = await resealBackup({ ...deps, hosts: async () => hosts, progress: progress.show })
    } finally { progress.end() }
    this.#reportReseal(i18n, title, result)
  }

  #reportReseal(i18n: I18nProvider | undefined, title: string, result: ResealResult): void {
    if (result.ok) {
      const places = result.places.map(place => place.added.length
        ? this.#t(i18n, 'backup.keys.place', '{place}: {added} let in', { place: place.host, added: String(place.added.length) })
        : this.#t(i18n, 'backup.keys.place.already', '{place}: every device was already in', { place: place.host }))
      const let_in = result.places.reduce((count, place) => count + place.added.length, 0)
      this.#toast(result.failed.length ? 'info' : 'success', title, let_in
        ? this.#t(i18n, 'backup.keys.done', 'Your backup opens for every device on your list now. {places}. Nothing was sent again — only who may open it changed.',
          { places: places.join('; ') })
        : this.#t(i18n, 'backup.keys.already', 'Every device on your list could already open your backup. {places}.', { places: places.join('; ') }))
      for (const failure of result.failed) {
        this.#toast('info', title, this.#t(i18n, 'backup.keys.skipped', '{place}: {reason}', { place: failure.host, reason: failure.reason }))
      }
      return
    }
    const reasons: Record<string, string> = {
      'no-nip44': 'This browser cannot open a seal, so the backup cannot be resealed.',
      'no-signer': 'No key of yours answers here.',
      'no-host': 'No host takes your uploads yet — name one, as /backup keys your-domain.com.',
      'no-recovery': 'This hive holds no recovery key, so it has made no backup to reseal.',
      nowhere: 'No backup could be resealed.',
    }
    const said = this.#t(i18n, `backup.keys.failed.${result.reason}`, reasons[result.reason] ?? result.reason)
    const why = (result.failed ?? []).map(failure => `${failure.host}: ${failure.reason}`).join('; ')
    this.#toast('error', title, why ? `${said} ${why}.` : said)
  }

  // ── helpers ─────────────────────────────────────────────

  #canPickFolder = (): boolean => typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'

  /** Hand the participant their recovery file: their own download, never an upload. */
  #save(text: string): void {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    try {
      const a = document.createElement('a')
      a.href = url
      a.download = `hypercomb-recovery-${new Date().toISOString().slice(0, 10)}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
    } finally { setTimeout(() => URL.revokeObjectURL(url), 0) }
  }

  /** The recovery file's text, or null when the participant picked nothing. */
  #pick(): Promise<string | null> {
    return new Promise(resolve => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.style.display = 'none'
      let settled = false
      const done = (value: string | null): void => { if (!settled) { settled = true; input.remove(); resolve(value) } }
      input.addEventListener('change', async () => {
        const chosen = input.files?.[0]
        done(chosen && chosen.size < 64 * 1024 ? await chosen.text().catch(() => null) : null)
      })
      input.addEventListener('cancel', () => done(null))
      document.body.appendChild(input)
      input.click()
    })
  }

  #repaint(): void {
    const lineage = get<LineageLike>(LINEAGE_KEY)
    const here = (lineage?.explorerSegments?.() ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    EffectBus.emit('fs:changed', { segments: [] })
    if (here.length > 0) EffectBus.emit('fs:changed', { segments: here })
  }

  #t = (i18n: I18nProvider | undefined, key: string, fallback: string, params?: Record<string, unknown>): string => {
    const said = i18n?.t(key, params as never)
    if (said && said !== key) return said
    return fallback.replace(/\{(\w+)\}/g, (whole, name: string) => params && name in params ? String(params[name]) : whole)
  }

  #activity = (message: string, icon: string): void => {
    EffectBus.emit('activity:log', { message, icon })
  }

  #toast = (type: string, title: string, message: string): void => {
    EffectBus.emit('toast:show', { type, title, message })
  }
}

// ── registration ────────────────────────────────────────

const _backup = new BackupQueenBee()
window.ioc.register('@diamondcoreprocessor.com/BackupQueenBee', _backup)
