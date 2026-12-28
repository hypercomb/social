// commands/backup-restore-point.spec.ts
//
// WHEN `/backup restore` WARNS, AND IN WHAT WORDS (2026-12-23).
//
// A restore takes a restore point first and asks before going on without one.
// On a hive that was never written — the laptop the backup exists for — there
// is nothing to save, and the restore called that a failure: an error, then a
// warning. And because the module reaches a site before the site's catalog
// does, the warning's title, text and button were printed as their keys.

import { beforeEach, describe, expect, it, vi } from 'vitest'

const registrations = new Map<string, unknown>()
const ioc = {
  register: (key: string, value: unknown) => registrations.set(key, value),
  get: (key: string) => registrations.get(key),
  whenReady: () => { /* unused here */ },
}
;(globalThis as unknown as { window: unknown }).window = { ioc }
;(globalThis as unknown as { ioc: unknown }).ioc = ioc

const applySealAt = vi.fn(async (..._args: unknown[]) => ({ changed: 3, failed: 0 }))
vi.mock('../history/seal-restore.js', () => ({ applySealAt: (...args: unknown[]) => applySealAt(...args) }))
vi.mock('../sharing/hive-backup.js', () => ({
  liveRestoreDeps: async () => ({}),
  liveDeviceOpener: async () => ({ hosts: ['host.test'] }),
  openBackup: async () => ({ ok: true, head: 'a'.repeat(64), at: 0 }),
}))
vi.mock('../sharing/backup-folder.js', () => ({}))

const { EffectBus, I18N_IOC_KEY } = await import('@hypercomb/core')
const { BackupQueenBee } = await import('./backup.queen.js')

type Ask = { id: string; title: string; message: string; confirmLabel?: string; cancelLabel?: string }
let asks: Ask[] = []
let toasts: { type: string; message: string }[] = []
let untouched: () => Promise<boolean>
let goOn = true
const createRestorePoint = vi.fn(async (_name: string) => true)

beforeEach(() => {
  EffectBus.clear()
  registrations.clear()
  asks = []; toasts = []; goOn = true
  untouched = async () => false
  applySealAt.mockClear()
  createRestorePoint.mockReset().mockResolvedValue(true)
  registrations.set('@diamondcoreprocessor.com/SnapshotQueenBee', { createRestorePoint })
  registrations.set('@diamondcoreprocessor.com/HistoryService', { sign: async () => 'b'.repeat(64), isUntouched: () => untouched() })
  EffectBus.on<Ask>('confirm:request', ask => {
    asks.push(ask)
    // The first question is the restore itself; the second is the one under test.
    queueMicrotask(() => EffectBus.emit('confirm:response', { id: ask.id, confirmed: asks.length === 1 || goOn }))
  })
  EffectBus.on<{ type: string; message: string }>('toast:show', toast => { toasts.push(toast) })
})

const restore = () => new BackupQueenBee().invoke('restore')

describe('/backup restore and its restore point', () => {
  it('a hive never written to: no point, no warning, restored', async () => {
    untouched = async () => true
    await restore()
    expect(createRestorePoint).not.toHaveBeenCalled()
    expect(asks).toHaveLength(1)
    expect(applySealAt).toHaveBeenCalledOnce()
    expect(toasts.map(toast => toast.type)).toEqual(['success'])
    expect(toasts[0].message).not.toContain('/restore before')
  })

  it('a hive with something in it: the point is taken and named', async () => {
    await restore()
    expect(createRestorePoint).toHaveBeenCalledOnce()
    expect(asks).toHaveLength(1)
    expect(toasts.at(-1)?.message).toContain('/restore before host restore')
  })

  it.each([
    ['the hive cannot say whether it is empty', async () => { throw new Error('busy') }],
    ['the hive has something in it', async () => false],
  ])('the point fails and %s: it asks, and "no" changes nothing', async (_why, answer) => {
    untouched = answer
    createRestorePoint.mockResolvedValue(false)
    goOn = false
    await restore()
    expect(createRestorePoint).toHaveBeenCalledOnce()
    expect(asks).toHaveLength(2)
    expect(applySealAt).not.toHaveBeenCalled()
  })

  it('an older module set without the check still tries the point', async () => {
    registrations.set('@diamondcoreprocessor.com/HistoryService', { sign: async () => 'b'.repeat(64) })
    await restore()
    expect(createRestorePoint).toHaveBeenCalledOnce()
  })

  it.each([
    ['no catalog at all', undefined],
    ['a catalog older than the words', { t: (key: string) => key }],
  ])('the warning is said in words with %s', async (_what, i18n) => {
    if (i18n) registrations.set(I18N_IOC_KEY, i18n)
    createRestorePoint.mockResolvedValue(false)
    await restore()
    const { title, message, confirmLabel, cancelLabel } = asks[1]
    for (const said of [title, message, confirmLabel, cancelLabel]) expect(said).not.toMatch(/^backup\./)
    expect(confirmLabel).toBe('Restore anyway')
  })

  it('a catalog that has the words is used', async () => {
    registrations.set(I18N_IOC_KEY, { t: (key: string) => `de:${key}` })
    createRestorePoint.mockResolvedValue(false)
    await restore()
    expect(asks[1].title).toBe('de:backup.restore.nopoint.title')
  })
})
