// commands/toast.drone.spec.ts — what the toasts said stays readable after they go.

import { describe, expect, it, vi } from 'vitest'

const registry = vi.hoisted(() => {
  const held = new Map<string, unknown>()
  ;(globalThis as unknown as { window: unknown }).window = globalThis
  ;(globalThis as unknown as { ioc: unknown }).ioc = { register: (k: string, v: unknown) => { held.set(k, v) }, get: (k: string) => held.get(k), whenReady: () => {} }
  return held
})

import { EffectBus } from '@hypercomb/core'
import type { ToastDrone } from './toast.drone.js'
import './toast.drone.js'

const drone = (): ToastDrone => registry.get('@diamondcoreprocessor.com/ToastDrone') as ToastDrone

describe('the toast history', () => {
  it('keeps every message, newest first, after the toast has gone', () => {
    EffectBus.emit('toast:show', { type: 'info', message: 'one', duration: 1 })
    EffectBus.emit('toast:show', { type: 'success', title: 'Done', message: 'two', duration: 1 })
    expect(drone().history.map(r => r.message)).toEqual(['two', 'one'])
    expect(drone().history[0]).toMatchObject({ type: 'success', title: 'Done' })
  })

  it('is capped, and can be cleared', () => {
    drone().clearHistory()
    for (let i = 0; i < 230; i++) EffectBus.emit('toast:show', { type: 'tip', message: `m${i}`, duration: 1 })
    expect(drone().history).toHaveLength(200)
    expect(drone().history[0]!.message).toBe('m229')
    drone().clearHistory()
    expect(drone().history).toHaveLength(0)
  })
})

describe('a toast with a key already on screen', () => {
  it('changes in place: one toast and one history line, however often it is said', () => {
    drone().clearHistory()
    for (let i = 1; i <= 50; i++) EffectBus.emit('toast:show', { type: 'info', message: `${i} of 50`, duration: 0, key: 'count' })
    const live = drone().toasts.filter(t => t.key === 'count')
    expect(live).toHaveLength(1)
    expect(live[0]!.message).toBe('50 of 50')
    expect(drone().history.filter(line => line.message.endsWith('of 50'))).toHaveLength(1)
    expect(drone().history[0]!.message).toBe('50 of 50')
    EffectBus.emit('toast:dismiss', { key: 'count' })
    expect(drone().toasts.find(t => t.key === 'count' && !t.fading)).toBeUndefined()
  })
})

// A PRESS THAT RUNS A LINE RUNS IT ONCE. The room-asks toast binds "Turn on
// <word>" to `command-line:remote-submit`; sent with emit() the press was kept
// and handed to the command line when it subscribed, so a press made before the
// command line was up ran the word later, with nobody pressing anything.
describe('a toast button', () => {
  const late = (effect: string): unknown[] => {
    const heard: unknown[] = []
    const off = EffectBus.on(effect, payload => { heard.push(payload) })
    off()
    return heard
  }
  const showAndPress = (effect: string, payload: unknown, legacy = false): void => {
    EffectBus.emit('toast:show', legacy
      ? { type: 'info', message: `press ${effect}`, duration: 0, actionLabel: 'Go', actionEffect: effect, actionPayload: payload }
      : { type: 'info', message: `press ${effect}`, duration: 0, actions: [{ label: 'Go', effect, payload }] })
    const toast = drone().toasts.find(t => t.message === `press ${effect}`)!
    if (legacy) drone().executeAction(toast.id)
    else drone().executeActionAt(toast.id, 0)
  }

  it('that says a line is heard by a listener already there, and never by one that comes later', () => {
    const heard: unknown[] = []
    const off = EffectBus.on('command-line:remote-submit', payload => { heard.push(payload) })
    showAndPress('command-line:remote-submit', { text: 'record' })
    off()
    expect(heard).toEqual([{ text: 'record' }])
    expect(late('command-line:remote-submit')).toEqual([])
  })

  it('is a command for every line-to-run and chord effect, on both press paths', () => {
    for (const effect of ['command:submit', 'voice:submit', 'keymap:invoke']) {
      showAndPress(effect, { text: 'x' })
      expect(late(effect), effect).toEqual([])
    }
    showAndPress('legacy:submit', { text: 'y' }, true)
    expect(late('legacy:submit')).toEqual([])
  })

  it('that opens a door still reaches a view made by the press', () => {
    // A door's listener is a lazily loaded view the first press makes, and the
    // bus's replay of that press is what opens it — that stays.
    showAndPress('test:door-open', { at: 'here' })
    expect(late('test:door-open')).toEqual([{ at: 'here' }])
  })
})
