// root-override.spec.ts — the root screen as THIS shell stands it up: where the gate is
// in main.ts, whose word is the default, and that nothing of the screen itself is left
// in the Angular shell. (jwize, 2026-11-13: "a place where we can do an override and set
// a new signature root so that we can host any os" · "before dynamic loads so that we
// have an injection point to save a corrupted or compromised build". 2026-12-01: "phase
// out any angular".)
//
// The screen — the plan, each door, each refusal, the take, the list — is runtime's, and
// is ratcheted there: hypercomb-runtime/src/root-screen.spec.ts.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { acquire, rootHolder, trustedHere } from '@hypercomb/runtime/acquire'
import { INSTALLED_KEY } from '@hypercomb/runtime/installed-package'
import * as screen from '@hypercomb/runtime/root-screen'
import { askRootOverride, askedInAddress, planOverride, readsAsPackageRoot, rootOverrideGate, takeRoot, type Vouch } from './root-override'

vi.mock('@hypercomb/runtime/acquire', () => ({
  acquire: vi.fn(), applySelection: vi.fn(), layersIoFor: vi.fn(), previousRoots: vi.fn(() => []), rootHolder: vi.fn(), trustedHere: vi.fn(),
}))
vi.mock('@hypercomb/runtime/host-zones', async importOriginal => ({
  ...(await importOriginal<Record<string, unknown>>()),
  listHostZones: vi.fn(async () => ['carried.example']),
}))
vi.mock('./resolve-import-map', () => ({ cacheImportMap: vi.fn() }))
vi.mock('./install-follow', () => ({
  shellDefaultFollow: vi.fn(() => ({ pubkey: 'f'.repeat(64), hosts: ['publisher.example'], channel: 'essentials' })),
  shellInstallFollow: vi.fn(() => ({ pubkey: 'f'.repeat(64), hosts: ['publisher.example'], channel: 'essentials' })),
  verifyIndexEvent: async () => true,
}))

const RUNNING = 'a'.repeat(64)
const SIGNED = 'c'.repeat(64)

describe('the screen this shell draws is runtime\'s', () => {
  it('hands on the very functions, not copies of them', () => {
    expect(planOverride).toBe(screen.planOverride)
    expect(takeRoot).toBe(screen.takeRoot)
    expect(readsAsPackageRoot).toBe(screen.readsAsPackageRoot)
    expect(askedInAddress).toBe(screen.askedInAddress)
    expect(askRootOverride).toBe(screen.askRootOverride)
  })

  it('still takes the default through the override door from this shell — the seam did not move the take', async () => {
    localStorage.clear()
    localStorage.setItem(INSTALLED_KEY, RUNNING)
    vi.mocked(trustedHere).mockReturnValue(false)
    vi.mocked(acquire).mockResolvedValue({ ok: true, packageSig: SIGNED, fetched: 3, present: 0, holes: [], refused: [] })
    const named: Vouch[] = [{ kind: 'default', read: { state: 'named', packageSig: SIGNED, zone: 'publisher.example', createdAt: 1 }, hosts: ['publisher.example'], pubkey: 'f'.repeat(64) }]
    expect(await takeRoot(SIGNED, named)).toEqual({ ok: true, by: 'signed' })
    expect(acquire).toHaveBeenCalledWith(SIGNED, ['publisher.example', 'carried.example'], { alone: true, override: true })
    expect(rootHolder).not.toHaveBeenCalled()
  })
})

describe('the gate, as this shell calls it', () => {
  beforeEach(() => {
    sessionStorage.clear()
    document.body.replaceChildren()
  })

  it('draws nothing when nobody asked', async () => {
    await rootOverrideGate()
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
  })

  it('draws runtime\'s screen when the console asked, and goes on untouched on Continue', async () => {
    sessionStorage.setItem(screen.ROOT_ASK_KEY, '1')
    const gate = rootOverrideGate()
    await Promise.resolve()
    const drawn = document.querySelector('[data-hc-root-screen]')!
    expect(drawn).not.toBeNull()
    ;[...drawn.querySelectorAll('button')].find(button => button.type === 'button' && !button.closest('li'))!.click()
    await gate
    expect(document.querySelector('[data-hc-root-screen]')).toBeNull()
  })
})

describe('where it stands', () => {
  const MAIN = readFileSync(join(__dirname, '..', 'main.ts'), 'utf8')
  const SOURCE = readFileSync(join(__dirname, 'root-override.ts'), 'utf8')
  const APP = readFileSync(join(__dirname, '..', 'app', 'app.ts'), 'utf8')

  it('is asked before ensureInstall, the import map and every dynamic load', () => {
    const at = MAIN.indexOf('await rootOverrideGate()')
    expect(at).toBeGreaterThan(MAIN.indexOf('if (await packedStoreBlocksBoot('))
    for (const later of ['await ensureInstall()', 'await attachImportMap()', 'await loader?.load?.()', 'loadBootBees?.()', 'await bootstrapApplication(']) {
      expect(MAIN.indexOf(later), later).toBeGreaterThan(at)
    }
  })

  it('answers from the console before bootstrap, and the App keeps the word', () => {
    expect(MAIN.indexOf('root: askRootOverride,')).toBeGreaterThan(0)
    expect(MAIN.indexOf('root: askRootOverride,')).toBeLessThan(MAIN.indexOf('const bootstrap = async'))
    expect(APP).toMatch(/root: askRootOverride,/)
  })

  it('reads the default from the publisher the shell ships with, never from browser storage', () => {
    const FOLLOW = readFileSync(join(__dirname, 'install-follow.ts'), 'utf8')
    expect(FOLLOW).toMatch(/export const shellDefaultFollow = \(\): InstallFollow \| null => readInstallFollow\(null, INSTALL_PUBLISHER\)/)
    // The seam is handed exactly those: the shipped publisher as the default, the participant's record only beside it.
    expect(SOURCE).toMatch(/defaultFollow: shellDefaultFollow,/)
    expect(SOURCE).toMatch(/ownFollow: shellInstallFollow,/)
    expect(SOURCE).toMatch(/verify: verifyIndexEvent,/)
    expect(SOURCE).toMatch(/cacheImportMap,/)
  })

  it('keeps nothing of the screen here: no take, no door, no record, no signer — only the wiring', () => {
    const code = SOURCE.split('\n').filter(line => !line.trimStart().startsWith('//')).join('\n')
    expect(code).not.toMatch(/acquire\(|applySelection\(|planOverride\s*=|document\.createElement|localStorage|sessionStorage/)
    expect(code).not.toMatch(/signEvent|finalizeEvent|nostr-tools/)
    expect(code).not.toMatch(/@angular|registerShellSurface|@hypercomb\/essentials|@hypercomb\/shared/)
    // The one thing it does is call runtime's gate.
    expect([...code.matchAll(/rootScreenGate\(/g)]).toHaveLength(1)
  })
})
