// host-view.spec.ts — the two views of a host (jwize, 2026-12-05: "just the host and the
// commmunity plus the switch between the mobile and desktop views"). Mobile is the host
// itself with no package; the choice is kept in a pool, so a refresh never asks again;
// the switch is one quiet line, and the address can press it.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  HOST_VIEW_POOL, hideViewSwitch, hostStandsAlone, isHostView, readHostView, showViewSwitch, viewAskedBy, writeHostView,
} from './host-view'

vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))

const here = dirname(fileURLToPath(import.meta.url))

/** A Store that keeps pool documents in memory, as the real one keeps them in OPFS. */
const fakeStore = () => {
  const docs = new Map<string, ArrayBuffer>()
  const minted: string[] = []
  const handle = (meaning: string) => ({ name: meaning }) as unknown as FileSystemDirectoryHandle
  return {
    docs, minted,
    store: {
      initialize: vi.fn(async () => {}),
      openPool: vi.fn(async (meaning: string) => docs.has(meaning) ? handle(meaning) : null),
      getPool: vi.fn(async (meaning: string) => { minted.push(meaning); return handle(meaning) }),
      getPoolDoc: vi.fn(async (pool: FileSystemDirectoryHandle | undefined) => docs.get((pool as unknown as { name: string }).name) ?? null),
      putPoolDoc: vi.fn(async (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer) => { docs.set((pool as unknown as { name: string }).name, bytes); return 'sig' }),
    },
  }
}

const install = (store: unknown): void => {
  ;(globalThis as { ioc?: unknown }).ioc = { get: (key: string) => key === '@hypercomb.social/Store' ? store : undefined }
}

beforeEach(() => {
  document.body.replaceChildren()
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
})

describe('the choice', () => {
  it('is mobile or desktop, nothing else', () => {
    expect(isHostView('mobile')).toBe(true)
    expect(isHostView('desktop')).toBe(true)
    expect(isHostView('essentials')).toBe(false)
    expect(isHostView(null)).toBe(false)
  })

  it('is kept in its pool and read back, and a read before any choice is nothing and mints nothing', async () => {
    const fake = fakeStore()
    install(fake.store)
    expect(await readHostView()).toBeNull()
    expect(fake.minted).toEqual([])
    expect(await writeHostView('mobile')).toBe(true)
    expect(fake.minted).toEqual([HOST_VIEW_POOL])
    expect(await readHostView()).toBe('mobile')
    await writeHostView('desktop')
    expect(await readHostView()).toBe('desktop')
    expect(fake.store.putPoolDoc).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), undefined, { keep: 'current' })
  })

  it('is nothing when there is no store, or the document is damaged, and never throws', async () => {
    install(undefined)
    expect(await readHostView()).toBeNull()
    expect(await writeHostView('mobile')).toBe(false)
    const fake = fakeStore()
    fake.docs.set(HOST_VIEW_POOL, new TextEncoder().encode('{not json').buffer as ArrayBuffer)
    install(fake.store)
    expect(await readHostView()).toBeNull()
  })

  it('stands the host alone only for mobile', () => {
    expect(hostStandsAlone('mobile')).toBe(true)
    expect(hostStandsAlone('desktop')).toBe(false)
    expect(hostStandsAlone(null)).toBe(false)
  })

  it('can be asked for by the address: ?root=mobile, the `root mobile` word', () => {
    expect(viewAskedBy('?root=mobile')).toBe('mobile')
    expect(viewAskedBy('?root=Mobile')).toBe('mobile')
    expect(viewAskedBy('?root=desktop')).toBeNull()
    expect(viewAskedBy('?root')).toBeNull()
    expect(viewAskedBy('')).toBeNull()
  })
})

describe('the switch', () => {
  const buttons = (): HTMLButtonElement[] =>
    [...(document.querySelector('hc-shim-view-switch')?.shadowRoot?.querySelectorAll('button') ?? [])]

  it('is one line, mobile · desktop, with the view the page is in lit', () => {
    showViewSwitch('mobile', () => {})
    expect(buttons().map(button => button.dataset['view'])).toEqual(['mobile', 'desktop'])
    expect(buttons().map(button => button.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    showViewSwitch('desktop', () => {})
    expect(document.querySelectorAll('hc-shim-view-switch')).toHaveLength(1)
    expect(buttons().map(button => button.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
  })

  it('presses the other view, and the lit one does nothing', () => {
    const press = vi.fn()
    showViewSwitch('mobile', press)
    buttons()[0]!.click()
    expect(press).not.toHaveBeenCalled()
    buttons()[1]!.click()
    expect(press).toHaveBeenCalledWith('desktop')
  })

  it('speaks the visitor\'s language, and a press still takes the name', () => {
    // jwize, 2026-12-09: "translate … the mobile · desktop switch too".
    const german: Record<string, string> = { 'host-view.label': 'Ansicht', 'host-view.mobile': 'Mobil', 'host-view.desktop': 'Desktop' }
    ;(globalThis as { ioc?: unknown }).ioc = {
      get: (key: string) => key === '@hypercomb.social/I18n' ? { t: (word: string) => german[word] ?? word } : undefined,
    }
    try {
      const press = vi.fn()
      showViewSwitch('desktop', press)
      expect(buttons().map(button => button.textContent)).toEqual(['Mobil', 'Desktop'])
      expect(document.querySelector('hc-shim-view-switch')!.shadowRoot!.querySelector('nav')!.getAttribute('aria-label')).toBe('Ansicht')
      buttons()[0]!.click()
      expect(press).toHaveBeenCalledWith('mobile')
    } finally { delete (globalThis as { ioc?: unknown }).ioc }
    // Without a catalog the words are the names, as before.
    showViewSwitch('mobile', () => {})
    expect(buttons().map(button => button.textContent)).toEqual(['mobile', 'desktop'])
  })

  it('never stands on a published website, and comes down when asked', () => {
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    showViewSwitch('mobile', () => {})
    expect(document.querySelector('hc-shim-view-switch')).toBeNull()
    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
    showViewSwitch('mobile', () => {})
    hideViewSwitch()
    expect(document.querySelector('hc-shim-view-switch')).toBeNull()
  })
})

describe('the way back from the community search', () => {
  it('reads `root`, `/root` and `root <name|signature>` as the root word, and anything else as a search', async () => {
    const { rootFromSearch, rootSearchAddress } = await import('./showcase')
    expect(rootFromSearch('root')).toBe('')
    expect(rootFromSearch(' /root ')).toBe('')
    expect(rootFromSearch('root desktop')).toBe('desktop')
    expect(rootFromSearch('Root Mobile')).toBe('mobile')
    expect(rootFromSearch('root ' + 'a'.repeat(64))).toBe('a'.repeat(64))
    expect(rootFromSearch('roots')).toBeNull()
    expect(rootFromSearch('meetups')).toBeNull()
    expect(rootFromSearch('root two words')).toBeNull()
    expect(rootSearchAddress('https://host.example/?x=1', '')).toBe('/?x=1&root=')
    expect(rootSearchAddress('https://host.example/', 'mobile')).toBe('/?root=mobile')
  })
})

describe('where the host stands alone', () => {
  it('stops the boot before the first dependency when the host stands alone', () => {
    const MAIN = readFileSync(join(here, '..', 'main.ts'), 'utf8')
    const gate = MAIN.indexOf('if (await acquisition.standsAlone?.())')
    expect(gate).toBeGreaterThan(MAIN.indexOf('acquisition.prompt()'))
    expect(gate).toBeLessThan(MAIN.indexOf("get<DependencyLoader>('@hypercomb.social/DependencyLoader')"))
  })

  it('keeps no browser key: the choice goes through the Store', () => {
    const SOURCE = readFileSync(join(here, 'host-view.ts'), 'utf8')
    expect(SOURCE).not.toMatch(/localStorage|sessionStorage/)
    expect(SOURCE).not.toMatch(/@angular|@hypercomb\/essentials|@hypercomb\/shared/)
  })
})
