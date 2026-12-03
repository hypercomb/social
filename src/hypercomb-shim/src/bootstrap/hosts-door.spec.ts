// hosts-door.spec.ts — `hosts`, the word the minimal host keeps on the page (jwize,
// 2026-12-01: "it's just another operating system that we manage from hosts" · "add hosts as
// a primary install item" · "follow other domains and use there packages as well … select the
// items you want active and save a new root signature for the install that you can host on
// your machine"). A press opens the running package's hosts desk when it answers, and the
// host's own root screen when nothing does; the word is the host's, and takes nothing itself.
// It is drawn by the view switch (view-switch.spec.ts), beside `community` and the package.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { manageRecord } from './manage-record'
import { HOSTS_PATH, deskAnswers, doorLeadsTo, doorStandsHere, openHostsDesk, pressHostsDoor } from './hosts-door'

vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))

const here = dirname(fileURLToPath(import.meta.url))

let stops: (() => void)[] = []
/** A package whose hosts desk answers the door, as essentials' HostsDrone does. */
const packageWithDesk = (): ReturnType<typeof vi.fn> => {
  const opened = vi.fn()
  stops.push(EffectBus.on('hosts:open', opened))
  opened.mockClear()
  return opened
}

beforeEach(() => {
  document.body.replaceChildren()
  vi.mocked(manageRecord).mockReturnValue(null)
  delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
})
afterEach(() => {
  for (const stop of stops) stop()
  stops = []
  // The bus replays the last value to a new listener: leave the desk closed.
  EffectBus.emit('hosts:render', { open: false })
})

describe('where a press goes', () => {
  it('is the desk when the package answers its door, and the host\'s own root screen when nothing does', () => {
    expect(doorLeadsTo(true)).toBe('desk')
    expect(doorLeadsTo(false)).toBe('root')
    // /hosts is the front page on a warm host: the view switch's `community`, no longer where this word goes.
    expect(HOSTS_PATH).toBe('/hosts')
  })

  it('goes to the root screen when no package answers — a root with no desk, or one that did not come up', () => {
    const go = vi.fn()
    expect(deskAnswers()).toBe(false)
    expect(openHostsDesk()).toBe(false)
    expect(pressHostsDoor(go, 'https://host.example/somewhere?x=1')).toBe('root')
    expect(go).toHaveBeenCalledTimes(1)
    // This page's own address, asking for the screen: it stands before any package code on the restart.
    expect(go).toHaveBeenCalledWith('/somewhere?x=1&root=')
  })

  it('opens the desk on this page when the package answers, and goes nowhere', () => {
    const opened = packageWithDesk()
    const go = vi.fn()
    expect(deskAnswers()).toBe(true)
    expect(pressHostsDoor(go)).toBe('desk')
    expect(opened).toHaveBeenCalledTimes(1)
    expect(opened).toHaveBeenCalledWith({})
    expect(go).not.toHaveBeenCalled()
  })
})

describe('where the word may stand', () => {
  it('never on a managed site door or a published website', () => {
    vi.mocked(manageRecord).mockReturnValue({ lineage: 'site', publisher: 'f'.repeat(64) } as never)
    expect(doorStandsHere()).toBe(false)

    vi.mocked(manageRecord).mockReturnValue(null)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    expect(doorStandsHere()).toBe(false)

    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
    expect(doorStandsHere()).toBe(true)
  })
})

describe('what the door is made of', () => {
  const SOURCE = readFileSync(join(here, 'hosts-door.ts'), 'utf8')
  const PANEL = readFileSync(join(here, 'host-panel.ts'), 'utf8')
  const code = SOURCE.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')

  it('takes nothing and installs nothing: it opens a desk or asks for the root screen', () => {
    expect(code).not.toMatch(/acquire\(|installPackage\(|applySelection\(|takeRoot|localStorage|sessionStorage/)
    expect(code).not.toMatch(/@angular|@hypercomb\/essentials|@hypercomb\/shared/)
  })

  it('draws nothing itself: the view switch carries the word', () => {
    expect(code).not.toMatch(/customElements|attachShadow|document\.createElement/)
  })

  it('is reached from the host console too, once a package that answers is up', () => {
    const packages = PANEL.slice(PANEL.indexOf('  #packages(zones: string[]): HTMLElement {'), PANEL.indexOf('  /** The first visit to a managed site door'))
    expect(packages).toMatch(/desk\.textContent = 'Choose what runs here…'/)
    // Hidden until something answers: the console is drawn before any package code.
    expect(packages).toMatch(/const reveal = \(\): void => \{ desk\.hidden = !deskAnswers\(\) \}/)
    expect(packages).toMatch(/window\.addEventListener\('hypercomb:runtime-ready', reveal, \{ once: true \}\)/)
    // A press that nothing answers changes nothing; one that is answered hands the page to the desk.
    expect(packages).toMatch(/if \(!openHostsDesk\(\)\) \{ reveal\(\); return \}\s*\/\/[^\n]*\n\s*hideHostPanel\(\)\s*showViewCorner\(\)/)
  })
})
