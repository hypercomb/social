// commands/toast.drone.ts
//
// Toast notification system — manages a queue of auto-dismissing notifications.
// All UI communication (tips, successes, warnings, info) flows through here.
//
// Usage:
//   EffectBus.emit('toast:show', { type: 'tip', message: 'Press / for shortcuts' })
//   EffectBus.emit('toast:show', { type: 'success', title: 'Done', message: 'Layout saved' })
//   EffectBus.emit('toast:dismiss', { id: 42 })
//   EffectBus.emit('toast:clear', undefined)
//
// A toast that stands for something that can end (a room you are in, a
// session that is starting) carries a `key`: showing it again replaces the
// one on screen, and `toast:dismiss { key }` takes it down when the thing ends.
//   EffectBus.emit('toast:show', { type: 'info', message: '…', key: 'room-arrival' })
//   EffectBus.emit('toast:dismiss', { key: 'room-arrival' })

import { EffectBus } from '@hypercomb/core'

/** A PRESS IS A COMMAND WHEN IT CARRIES ONE — a chord (`…:invoke`) or a line
 *  for the command line to run (`…:submit`, `command-line:remote-submit`).
 *  Those go out with `emitTransient`, never `emit`: `emit` keeps the payload
 *  and hands it to every LATER subscriber, so a button pressed before its
 *  listener mounted ran the word when it mounted — the participant pressed
 *  once and the line ran later, unasked (the room-asks "Turn on <word>"
 *  toast, before the command line was up). Every other effect keeps `emit`:
 *  a toast may open a lazily loaded view, and the bus's replay of the press
 *  is what opens it (doctrine.spec.ts, "a command is never sent on the
 *  last-value-replay channel"). Same suffixes as that ratchet. */
const COMMAND_EFFECT = /:(?:invoke|submit|remote-submit)$/

const press = (effect: string, payload: unknown): void => {
  if (COMMAND_EFFECT.test(effect)) EffectBus.emitTransient(effect, payload)
  else EffectBus.emit(effect, payload)
}

export type ToastType = 'info' | 'success' | 'tip' | 'warning'

/**
 * A single button on a toast. Multi-action toasts (e.g. an Accept /
 * No thanks consent prompt) pass `actions: ToastAction[]` instead of
 * the legacy single `actionLabel` + `actionEffect`. `kind` drives the
 * visual style — `primary` is filled (the affirmative choice),
 * `secondary` is text-only (the soft decline). Default `secondary`.
 */
export interface ToastAction {
  label: string
  effect: string
  payload?: unknown
  kind?: 'primary' | 'secondary'
}

export interface ToastRequest {
  type: ToastType
  message: string
  title?: string
  duration?: number            // ms — 0 means sticky (no auto-dismiss)
  actionLabel?: string         // legacy single-action label
  actionEffect?: string        // legacy single-action effect to emit
  actionPayload?: unknown      // legacy single-action payload
  actions?: ToastAction[]      // multi-action variant (Material combo)
  key?: string                 // one on screen per key; dismissable by key
}

export interface Toast {
  id: number
  type: ToastType
  title: string
  message: string
  duration: number
  actionLabel: string | null
  actionEffect: string | null
  actionPayload: unknown
  actions: readonly ToastAction[]
  fading: boolean
  createdAt: number
  key: string | null
}

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  info: 5_000,
  success: 4_000,
  tip: 8_000,
  warning: 6_000,
}

const MAX_VISIBLE = 5

/** One line of what was said, kept after the toast is gone. */
export interface ToastRecord {
  id: number
  type: ToastType
  title: string
  message: string
  at: number
}

/** How many past messages the history keeps (memory only: a message is a
 *  passing word, not the participant's data). */
const MAX_HISTORY = 200

export class ToastDrone extends EventTarget {
  #toasts: Toast[] = []
  #history: ToastRecord[] = []
  #nextId = 0
  #timers = new Map<number, ReturnType<typeof setTimeout>>()

  get toasts(): readonly Toast[] { return this.#toasts }

  /** Everything said this session, newest first. */
  get history(): readonly ToastRecord[] { return this.#history }

  clearHistory(): void {
    this.#history = []
    this.#emit()
  }

  constructor() {
    super()

    EffectBus.on<ToastRequest>('toast:show', request => {
      if (!request?.message) return
      this.#show(request)
    })

    EffectBus.on<{ id?: number; key?: string }>('toast:dismiss', payload => {
      if (payload?.id != null) this.dismiss(payload.id)
      if (payload?.key) this.#dismissKey(payload.key)
    })

    EffectBus.on('toast:clear', () => this.#clearAll())
  }

  #show(request: ToastRequest): void {
    const key = typeof request.key === 'string' && request.key ? request.key : null
    const duration = request.duration ?? DEFAULT_DURATIONS[request.type] ?? 5_000
    // THE SAME KEY ON SCREEN CHANGES IN PLACE: a running count (a backup's files) is one toast that updates, not a
    // fade and a new toast every second — and one line in the history, not hundreds.
    const live = key ? this.#toasts.find(t => t.key === key && !t.fading) : undefined
    if (live) {
      const timer = this.#timers.get(live.id)
      if (timer != null) { clearTimeout(timer); this.#timers.delete(live.id) }
      const next: Toast = { ...live, type: request.type, title: request.title ?? '', message: request.message, duration }
      this.#toasts = this.#toasts.map(t => t.id === live.id ? next : t)
      this.#history = this.#history.map(line => line.id === live.id ? { ...line, type: next.type, title: next.title, message: next.message } : line)
      this.#emit()
      if (duration > 0) this.#timers.set(live.id, setTimeout(() => this.dismiss(live.id), duration))
      return
    }
    const id = this.#nextId++

    const toast: Toast = {
      id,
      type: request.type,
      title: request.title ?? '',
      message: request.message,
      duration,
      actionLabel: request.actionLabel ?? null,
      actionEffect: request.actionEffect ?? null,
      actionPayload: request.actionPayload ?? null,
      actions: Array.isArray(request.actions)
        ? request.actions.filter(a => !!a?.label && !!a?.effect).slice(0, 4)
        : [],
      fading: false,
      createdAt: Date.now(),
      key,
    }

    // prepend — newest first
    this.#toasts = [toast, ...this.#toasts].slice(0, MAX_VISIBLE)
    this.#history = [{ id, type: toast.type, title: toast.title, message: toast.message, at: toast.createdAt }, ...this.#history].slice(0, MAX_HISTORY)
    this.#emit()

    // schedule auto-dismiss
    if (duration > 0) {
      const timer = setTimeout(() => this.dismiss(id), duration)
      this.#timers.set(id, timer)
    }
  }

  dismiss(id: number): void {
    const toast = this.#toasts.find(t => t.id === id)
    if (!toast || toast.fading) return

    // clear timer
    const timer = this.#timers.get(id)
    if (timer != null) { clearTimeout(timer); this.#timers.delete(id) }

    // fade out
    toast.fading = true
    this.#toasts = [...this.#toasts]
    this.#emit()

    setTimeout(() => {
      this.#toasts = this.#toasts.filter(t => t.id !== id)
      this.#emit()
    }, 280)
  }

  #dismissKey(key: string): void {
    for (const t of this.#toasts) if (t.key === key) this.dismiss(t.id)
  }

  executeAction(id: number): void {
    const toast = this.#toasts.find(t => t.id === id)
    if (!toast?.actionEffect) return
    press(toast.actionEffect, toast.actionPayload)
    this.dismiss(id)
  }

  /** Execute one button from a multi-action toast (index into the
   *  `actions` array as ordered at show-time). Emits the bound effect
   *  and dismisses the toast. Safe to call with out-of-range index — no
   *  effect fires, no dismiss. */
  executeActionAt(id: number, actionIndex: number): void {
    const toast = this.#toasts.find(t => t.id === id)
    if (!toast) return
    const action = toast.actions?.[actionIndex]
    if (!action?.effect) return
    press(action.effect, action.payload)
    this.dismiss(id)
  }

  #clearAll(): void {
    for (const timer of this.#timers.values()) clearTimeout(timer)
    this.#timers.clear()
    this.#toasts = []
    this.#emit()
  }

  #emit(): void {
    this.dispatchEvent(new Event('change'))
    EffectBus.emit('toast:state', { toasts: this.#toasts })
  }
}

const _toast = new ToastDrone()
window.ioc.register('@diamondcoreprocessor.com/ToastDrone', _toast)
