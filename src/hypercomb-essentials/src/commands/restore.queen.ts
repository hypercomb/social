// commands/restore.queen.ts
//
// `/restore <name>` — make a named snapshot the current hive again.
//
//   /restore before the redesign   → that tree becomes the live tree
//   /restore                       → lists what you can go back to
//
// ── How it works ──────────────────────────────────────────────────────
//
// A snapshot names a sealed merkle root. Restoring walks that root and
// appends a head marker at every location whose content differs, via
// the shared seal-restore walk (`commitLayer`). Nothing is deleted and nothing is
// rewritten: history stays linear and append-only, exactly like the
// Make-HEAD promote the history viewer already performs. Locations whose
// head already matches cost nothing — commitLayer dedups byte-identical
// content without writing a marker.
//
// Tiles that exist now but not in the snapshot simply stop being
// reachable from the new head. Their bags, markers and bytes all
// survive, and the markers written before the restore still name them —
// which is precisely what makes "go back to where I was" work. Being
// enabled IS being reachable from the current root; there is no separate
// flag to flip, here or in the installer.
//
// ── Two safeties ──────────────────────────────────────────────────────
//
// 1. A restore point is taken FIRST, automatically. Restore appends a
//    marker at many locations, so undo (which is per-location) is a poor
//    way back. Snapshotting the current state first makes the way back
//    the same gesture: /restore the auto-named point.
//
// 2. The `snapshots` slot is carried FORWARD rather than reverted. The
//    seal holds the index as it was, so promoting it verbatim would
//    erase every later restore point and make restore a one-way door.
//    See snapshots-slot.ts — the index is monotonic by design.

import { EffectBus, get, requestConfirm, I18N_IOC_KEY, QueenBee, type I18nProvider } from '@hypercomb/core'
import { SNAPSHOTS_SLOT, readSnapshots, findSnapshot, snapshotNames } from '../history/snapshots-slot.js'
import { applySealAt } from '../history/seal-restore.js'
import { inWords } from './in-words.js'

const LINEAGE_KEY = '@hypercomb.social/Lineage'
const SNAPSHOT_QUEEN_KEY = '@diamondcoreprocessor.com/SnapshotQueenBee'

interface LineageLike { explorerSegments?: () => readonly string[] }
interface SnapshotQueenLike { invoke?: (args: string) => Promise<void> }

export class RestoreQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'restore'
  override description = 'Go back to a named snapshot — its tiles and behaviours become the live hive again'
  override descriptionKey = 'slash.restore'
  override options = ['<name>']
  override examples = [
    { input: '/restore before the redesign', result: 'That snapshot’s tree becomes the live hive' },
    { input: '/restore', result: 'Lists the snapshots you can go back to' },
  ]

  /** Completions are the snapshot labels themselves, so the participant
   *  can tab through their own restore points. Best-effort and sync —
   *  the labels are refreshed on every list/restore, and PRIMED on the
   *  first completion ask: they used to be empty until `/restore` had
   *  been run once, so the one gesture that could have told you the
   *  names was the one that needed you to know them already. */
  public override slashComplete(args: string): readonly string[] {
    if (this.#labels.length === 0) this.#primeLabels()
    const q = String(args ?? '').trim().toLowerCase()
    return this.#labels.filter(l => !q || l.toLowerCase().startsWith(q))
  }

  #labels: string[] = []
  #priming = false

  /** Read the index behind a sync completion ask — the next keystroke has
   *  the labels. Guarded so an empty index does not read on every key, and
   *  silent: a completion list is never worth an error. */
  #primeLabels(): void {
    if (this.#priming) return
    this.#priming = true
    void readSnapshots()
      .then(records => { this.#labels = this.#labelsOf(records) })
      .catch(() => { /* best-effort — completions are a convenience */ })
      .finally(() => { this.#priming = false })
  }

  #labelsOf = (records: readonly { label: string }[]): string[] =>
    records.map(r => String(r.label ?? '').trim()).filter(Boolean)

  protected async execute(args: string): Promise<void> {
    const name = String(args ?? '').trim()
    const records = await readSnapshots()
    this.#labels = this.#labelsOf(records)
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined

    if (records.length === 0) {
      this.#toast('info', this.#t(i18n, 'restore.title', 'Restore'),
        this.#t(i18n, 'snapshot.none', 'No snapshots yet — run /snapshot <name> to take one.'))
      return
    }

    // Bare `/restore` lists rather than guessing which point was meant.
    if (!name) {
      for (const r of records) this.#activity(`${r.label} — ${r.seal.slice(0, 8)}`, '◆')
      // The names go IN the message. Pointing at the activity log asked the
      // participant to read lines that dismiss themselves after ten
      // seconds, and `/restore` cannot be run without one of these words.
      const { names, more } = snapshotNames(records)
      this.#toast('info', this.#t(i18n, 'restore.title', 'Restore'),
        more > 0
          ? this.#t(i18n, 'restore.pick-more', 'Run /restore <name> — you have: {names} — and {more} older.',
            { names, more })
          : this.#t(i18n, 'restore.pick', 'Run /restore <name> — you have: {names}', { names }))
      return
    }

    const target = findSnapshot(records, name)
    if (!target) {
      this.#toast('error', this.#t(i18n, 'restore.title', 'Restore'),
        this.#t(i18n, 'restore.unknown', 'No snapshot named “{name}”. Run /restore to see the list.', { name }))
      return
    }

    const confirmed = await requestConfirm({
      title: 'restore.confirm.title',
      message: 'restore.confirm.message',
      messageParams: { name: target.label },
      confirmLabel: 'restore.confirm.go',
      cancelLabel: 'restore.confirm.cancel',
    })
    if (!confirmed) return

    // Safety 1 — a way back that is one gesture, not N undos.
    const snapshotQueen = get<SnapshotQueenLike>(SNAPSHOT_QUEEN_KEY)
    if (snapshotQueen?.invoke) {
      this.#activity(this.#t(i18n, 'restore.marking', 'saving a restore point first…'), '●')
      await snapshotQueen.invoke(`before restore to "${target.label}"`)
    }

    this.#activity(this.#t(i18n, 'restore.working', 'restoring “{name}”…', { name: target.label }), '●')
    const result = await applySealAt([], target.seal, [SNAPSHOTS_SLOT])

    if (result.failed > 0 && result.changed === 0) {
      this.#toast('error', this.#t(i18n, 'restore.title', 'Restore'),
        this.#t(i18n, 'restore.failed',
          'Nothing could be restored — the snapshot’s layers are not available locally.'))
      return
    }

    this.#repaint()
    this.#toast(result.failed === 0 ? 'success' : 'info', this.#t(i18n, 'restore.title', 'Restore'),
      result.failed === 0
        ? this.#t(i18n, 'restore.done', 'Restored “{name}” — {changed} places changed.',
          { name: target.label, changed: result.changed })
        : this.#t(i18n, 'restore.done-partial',
          'Restored “{name}” — {changed} places changed, {failed} could not be resolved.',
          { name: target.label, changed: result.changed, failed: result.failed }))
  }

  // ── helpers ─────────────────────────────────────────────

  /** Invalidate the lineage caches and repaint where the participant is
   *  standing. The whole tree moved, so root and the current location
   *  both need the signal. */
  #repaint(): void {
    const lineage = get<LineageLike>(LINEAGE_KEY)
    const here = (lineage?.explorerSegments?.() ?? []).map(s => String(s ?? '').trim()).filter(Boolean)
    EffectBus.emit('fs:changed', { segments: [] })
    if (here.length > 0) EffectBus.emit('fs:changed', { segments: here })
  }

  /** `inWords` and not `i18n?.t(...) ?? fallback`: the bare fallback does not
   *  interpolate, so a hive with no provider registered showed `{names}`
   *  verbatim. See commands/in-words.ts. */
  #t = (i18n: I18nProvider | undefined, key: string, fallback: string, params?: Record<string, unknown>): string =>
    inWords(i18n, key, fallback, params)

  #activity = (message: string, icon: string): void => {
    EffectBus.emit('activity:log', { message, icon })
  }

  #toast = (type: string, title: string, message: string): void => {
    EffectBus.emit('toast:show', { type, title, message })
  }
}

// ── registration ────────────────────────────────────────

const _restore = new RestoreQueenBee()
window.ioc.register('@diamondcoreprocessor.com/RestoreQueenBee', _restore)
