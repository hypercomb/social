// The update notice, through Angular itself: a followed channel's offer opens
// Packages and installs nothing; a package door's own offer is taken here.
import '@angular/compiler'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus, INSTALL_IOC_KEY } from '@hypercomb/core'

const ROOT = 'a'.repeat(64)
const acquire = vi.fn(async (_root: string, _zones: readonly string[]): Promise<{ ok: boolean; error?: string }> => ({ ok: true }))
const registry = new Map<string, unknown>([[INSTALL_IOC_KEY, { acquire }]])
const ioc = { get: (key: string) => registry.get(key), register: (key: string, value: unknown) => { registry.set(key, value) } }
Object.assign(globalThis, { get: ioc.get, register: ioc.register, ioc: (globalThis as { ioc?: unknown }).ioc ?? ioc })

type Shown = { nativeElement: HTMLElement; componentInstance: { restart: () => void }; detectChanges(): void; destroy(): void }
let show: () => Shown
let shown: Shown

beforeAll(async () => {
  const { provideZonelessChangeDetection } = await import('@angular/core')
  const { TestBed } = await import('@angular/core/testing')
  const { BrowserTestingModule, platformBrowserTesting } = await import('@angular/platform-browser/testing')
  const { UpgradeIndicatorComponent } = await import('./upgrade-indicator.component')
  TestBed.initTestEnvironment(BrowserTestingModule, platformBrowserTesting())
  show = () => {
    TestBed.resetTestingModule()
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] })
    TestBed.overrideComponent(UpgradeIndicatorComponent, { set: { styleUrls: [], styles: [] } })
    return TestBed.createComponent(UpgradeIndicatorComponent) as unknown as Shown
  }
})
beforeEach(() => {
  sessionStorage.clear(); localStorage.clear(); acquire.mockClear()
  // The bus replays the last offer to a new notice: start each one from none.
  EffectBus.emit('update:available', { available: false, packageSig: '', source: 'channel' })
  shown = show()
})
afterEach(() => { shown.destroy() })

const offer = (source: string): void => { EffectBus.emit('update:available', { available: true, newCount: 0, packageSig: ROOT, source }); shown.detectChanges() }
const press = async (selector: string): Promise<void> => {
  shown.nativeElement.querySelector<HTMLButtonElement>(selector)!.click()
  await new Promise(resolve => setTimeout(resolve, 0)); shown.detectChanges()
}
const phase = (): string | null => shown.nativeElement.querySelector('.upgrade-indicator')?.getAttribute('data-phase') ?? null

describe('the update notice', () => {
  it('a door\'s offer is taken here: exactly its root, from the door, then the page starts again', async () => {
    const restart = vi.fn(); shown.componentInstance.restart = restart
    offer('door')
    expect(phase()).toBe('available')
    await press('.upgrade-take')
    expect(acquire).toHaveBeenCalledExactlyOnceWith(ROOT, [location.host])
    expect(restart).toHaveBeenCalledOnce()
    // The page that comes back says the update finished.
    shown.destroy(); shown = show(); shown.detectChanges()
    expect(phase()).toBe('complete')
    expect(shown.nativeElement.querySelector('.status-text')).not.toBeNull()
  })

  it('a refusal changes nothing, says why, and can be tried again', async () => {
    const restart = vi.fn(); shown.componentInstance.restart = restart
    acquire.mockResolvedValueOnce({ ok: false, error: 'no host has it' })
    offer('door')
    await press('.upgrade-take')
    expect(phase()).toBe('error')
    expect(restart).not.toHaveBeenCalled()
    await press('.upgrade-take')
    expect(acquire).toHaveBeenCalledTimes(2)
    expect(restart).toHaveBeenCalledOnce()
  })

  it('"Not now" puts a door\'s offer away for this session', async () => {
    offer('door')
    await press('.upgrade-dismiss')
    expect(phase()).toBeNull()
    offer('door')
    expect(phase()).toBeNull()
  })

  it('a followed channel\'s offer opens Packages and installs nothing', async () => {
    const opened = vi.fn(); const off = EffectBus.on('packages:open', opened)
    offer('channel')
    expect(shown.nativeElement.querySelector('.upgrade-take')).toBeNull()
    await press('.status-button'); off()
    expect(opened).toHaveBeenCalledWith({ packageSig: ROOT })
    expect(acquire).not.toHaveBeenCalled()
  })

  it('anything else announces nothing', () => { offer('bundled'); expect(phase()).toBeNull() })
})
