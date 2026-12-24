// hypercomb-shared/ui/activity-log/activity-log.component.ts
// Minimal activity log — shows recent hive operations as auto-dismissing line items.

import { registerShellSurface } from '@hypercomb/runtime/shell-surface-registry'
import {
  ApplicationRef,
  Component,
  computed,
  inject,
  signal,
  type OnDestroy,
} from '@angular/core'
import { EffectBus, hypercomb, type I18nProvider } from '@hypercomb/core'
import { TranslatePipe } from '../../core/i18n.pipe'
import type { Lineage } from '../../core/lineage'

interface ActivityEntry {
  id: number
  icon: string
  message: string
  timer: ReturnType<typeof setTimeout> | null
  fading: boolean
  revert: (() => Promise<void>) | null
}

const TIMEOUT_S = 10
/** On a phone the log is ONE toast — the newest entry, gone in four
 *  seconds, its ↩ kept. A column of `+ added "…" ×` rows lying across the
 *  list was desktop scaffolding on a screen with room for one line. */
const PHONE_TIMEOUT_MS = 4_000

// Effects hidden from the activity log. Add effect names here to suppress them.
const HIDDEN: Set<string> = new Set([
  'mesh:public-changed',
])

@Component({
  selector: 'hc-activity-log',
  standalone: true,
  imports: [TranslatePipe],
  templateUrl: './activity-log.component.html',
  styleUrls: ['./activity-log.component.scss'],
})
export class ActivityLogComponent implements OnDestroy {

  #appRef = inject(ApplicationRef)
  #entries = signal<ActivityEntry[]>([])
  #nextId = 0
  #ready = false
  #reverting = false
  #unsubs: (() => void)[] = []

  get #i18n(): I18nProvider | undefined {
    return get('@hypercomb.social/I18n') as I18nProvider | undefined
  }

  readonly entries = this.#entries.asReadonly()
  readonly hasEntries = computed(() => this.#entries().length > 0)
  /** The one definition of a phone — MobileModeService's verdict, seeded
   *  from the stamp it leaves on <html> (in the web shell essentials arrive
   *  from OPFS after this component mounts) and then read from its
   *  last-value-replayed effect. Never a media query of our own. */
  readonly isMobile = signal(document.documentElement.getAttribute('data-hc-mobile') === 'on')

  constructor() {
    // Outside the #ready gate on purpose: that gate drops replays, and the
    // replay is exactly what tells us which shell we are in.
    this.#unsubs.push(
      EffectBus.on<{ active?: boolean }>('mobile:mode', p => {
        this.isMobile.set(p?.active === true)
      }),
    )
    this.#unsubs.push(
      EffectBus.on<{ cell: string; quiet?: boolean }>('cell:added', p => {
        // `quiet`: the surface that made it says so itself.
        if (!this.#ready || !p?.cell || p.quiet || HIDDEN.has('cell:added')) return
        const msg = this.#i18n?.t('activity.added', { cell: p.cell }) ?? `added "${p.cell}"`
        if (this.#reverting) { this.#addEntry('+', msg); return }
        this.#addEntry('+', msg, () => this.#revertAdd(p.cell))
      }),
      EffectBus.on<{ cell: string; quiet?: boolean }>('cell:removed', p => {
        if (!this.#ready || !p?.cell || p.quiet || HIDDEN.has('cell:removed')) return
        const msg = this.#i18n?.t('activity.removed', { cell: p.cell }) ?? `removed "${p.cell}"`
        if (this.#reverting) { this.#addEntry('\u2212', msg); return }
        this.#addEntry('\u2212', msg, () => this.#revertRemove(p.cell))
      }),
      EffectBus.on<{ count: number; failed?: string[] }>('shelf:place-done', p => {
        if (!this.#ready || !p || HIDDEN.has('shelf:place-done')) return
        const msg = this.#i18n?.t('activity.placed', { count: p.count }) ?? `placed ${p.count} tile${p.count === 1 ? '' : 's'} from the shelf`
        this.#addEntry('\u2398', msg)
        if (p.failed && p.failed.length > 0) {
          const failedMsg = this.#i18n?.t('activity.place-failed', { count: p.failed.length })
            ?? `${p.failed.length} tile${p.failed.length === 1 ? '' : 's'} could not be placed (source missing)`
          this.#addEntry('!', failedMsg)
        }
      }),
      EffectBus.on('move:committed', () => {
        if (!this.#ready || HIDDEN.has('move:committed')) return
        this.#addEntry('\u2194', this.#i18n?.t('activity.moved') ?? 'tile moved')
      }),
      EffectBus.on<{ public: boolean }>('mesh:public-changed', p => {
        if (!this.#ready || !p || HIDDEN.has('mesh:public-changed')) return
        const key = p.public ? 'activity.mesh-public' : 'activity.mesh-private'
        this.#addEntry('\u25C6', this.#i18n?.t(key) ?? (p.public ? 'mesh \u2192 public' : 'mesh \u2192 private'))
      }),
      EffectBus.on<{ icon?: string; message: string }>('activity:log', p => {
        if (!this.#ready || !p?.message) return
        this.#addEntry(p.icon ?? '\u2139', p.message)
      }),
    )

    queueMicrotask(() => { this.#ready = true })
  }

  ngOnDestroy(): void {
    for (const unsub of this.#unsubs) unsub()
    for (const entry of this.#entries()) entry.timer != null && clearTimeout(entry.timer)
  }

  #addEntry(icon: string, message: string, revert?: () => Promise<void>): void {
    const id = this.#nextId++
    const phone = this.isMobile()
    const timer = setTimeout(() => this.dismiss(id), phone ? PHONE_TIMEOUT_MS : TIMEOUT_S * 1000)
    const entry: ActivityEntry = { id, icon, message, timer, fading: false, revert: revert ?? null }
    if (phone) {
      // Newest only: the toast replaces what was there, timers and all.
      for (const old of this.#entries()) old.timer != null && clearTimeout(old.timer)
      this.#entries.set([entry])
    } else {
      this.#entries.update(list => [entry, ...list].slice(0, 10))
    }
    this.#appRef.tick()
  }

  /** Revert an add — emit `cell:removed` so the children-slot
   *  subscriber rewrites the parent layer without this cell. Layer is
   *  the only source of truth for hierarchy; the legacy `removeEntry`
   *  on a phantom OPFS dir is retired. */
  async #revertAdd(cell: string): Promise<void> {
    const lineage = get('@hypercomb.social/Lineage') as Lineage
    const segments = (lineage.explorerSegments?.() ?? []).map(s => String(s ?? ''))
    this.#reverting = true
    EffectBus.emit('cell:removed', { cell, segments })
    this.#reverting = false
    await new hypercomb().act()
  }

  /** Revert a remove — emit `cell:added` so the children-slot
   *  subscriber re-includes the cell in the parent layer's children.
   *  No folder mint: the layer is authoritative. Every add links the
   *  cell's existing bag head (a remove only unlinks; adding the name
   *  back is the reveal), so `revive` no longer changes anything — it is
   *  kept as the gesture's name. */
  async #revertRemove(cell: string): Promise<void> {
    const lineage = get('@hypercomb.social/Lineage') as Lineage
    const segments = (lineage.explorerSegments?.() ?? []).map(s => String(s ?? ''))
    this.#reverting = true
    EffectBus.emit('cell:added', { cell, segments, revive: true })
    this.#reverting = false
    await new hypercomb().act()
  }

  async revertEntry(id: number): Promise<void> {
    const entry = this.#entries().find(e => e.id === id)
    if (!entry?.revert) return
    await entry.revert()
    this.dismiss(id)
  }

  dismiss(id: number): void {
    const list = this.#entries()
    const entry = list.find(e => e.id === id)
    if (!entry || entry.fading) return

    entry.timer != null && clearTimeout(entry.timer)
    entry.fading = true
    this.#entries.set([...list])
    this.#appRef.tick()

    setTimeout(() => {
      this.#entries.update(l => l.filter(e => e.id !== id))
      this.#appRef.tick()
    }, 200)
  }

  clearAll(): void {
    for (const entry of this.#entries()) entry.timer != null && clearTimeout(entry.timer)
    this.#entries.set([])
    this.#appRef.tick()
  }
}

// Registry-fed shell surface — mounted by <hc-shell-surfaces>, never by an
// app.html tag (see shell-surface-registry.ts).
registerShellSurface({
  name: 'hc-activity-log',
  owner: '@hypercomb.shared/ActivityLogComponent',
  component: ActivityLogComponent,
  order: 360,
})
