// hosts-door.spec.ts — `hosts`, the one item the minimal host keeps on a warm page (jwize,
// 2026-12-01: "it's just another operating system that we manage from hosts" · "add hosts as
// a primary install item" · "follow other domains and use there packages as well … select the
// items you want active and save a new root signature for the install that you can host on
// your machine"). A press opens the running package's hosts desk when it answers, and the
// host's own console when nothing does; the door is the host's, and takes nothing itself.

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EffectBus } from '@hypercomb/core'
import { manageRecord } from './manage-record'
import { HOSTS_PATH, deskAnswers, doorLeadsTo, doorStandsHere, hideHostsDoor, openHostsDesk, pressHostsDoor, showHostsDoor } from './hosts-door'

vi.mock('./manage-record', () => ({ manageRecord: vi.fn(() => null) }))

const here = dirname(fileURLToPath(import.meta.url))
const TAG = 'hc-shim-hosts-door'
const door = (): HTMLElement | null => document.querySelector<HTMLElement>(TAG)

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
  it('is the desk when the package answers its door, and the host\'s own console when nothing does', () => {
    expect(doorLeadsTo(true)).toBe('desk')
    expect(doorLeadsTo(false)).toBe('console')
    expect(HOSTS_PATH).toBe('/hosts')
  })

  it('goes to the host console when no package answers — a root with no desk, or one that did not come up', () => {
    const go = vi.fn()
    expect(deskAnswers()).toBe(false)
    expect(openHostsDesk()).toBe(false)
    expect(pressHostsDoor(go)).toBe('console')
    expect(go).toHaveBeenCalledTimes(1)
    expect(go).toHaveBeenCalledWith('/hosts')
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

describe('the door on the page', () => {
  it('is one word, put up once, and taken down for the host console', () => {
    showHostsDoor()
    showHostsDoor()
    expect(document.querySelectorAll(TAG)).toHaveLength(1)
    const button = door()!.shadowRoot!.querySelector('button')!
    expect(button.textContent).toBe('hosts')
    hideHostsDoor()
    expect(door()).toBeNull()
  })

  it('is a button, never a link: a link invites a second tab on the same hive', () => {
    showHostsDoor()
    expect(door()!.shadowRoot!.querySelector('a')).toBeNull()
    expect(door()!.shadowRoot!.querySelectorAll('button')).toHaveLength(1)
  })

  it('opens the desk on a press when the package answers', () => {
    const opened = packageWithDesk()
    showHostsDoor()
    door()!.shadowRoot!.querySelector('button')!.click()
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('steps aside while the desk is up, and comes back when it closes', () => {
    showHostsDoor()
    expect(door()!.hidden).toBe(false)
    EffectBus.emit('hosts:render', { open: true })
    expect(door()!.hidden).toBe(true)
    EffectBus.emit('hosts:render', { open: false })
    expect(door()!.hidden).toBe(false)
  })

  it('never stands on a managed site door or a published website', () => {
    vi.mocked(manageRecord).mockReturnValue({ lineage: 'site', publisher: 'f'.repeat(64) } as never)
    expect(doorStandsHere()).toBe(false)
    showHostsDoor()
    expect(door()).toBeNull()

    vi.mocked(manageRecord).mockReturnValue(null)
    ;(globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ = true
    expect(doorStandsHere()).toBe(false)
    showHostsDoor()
    expect(door()).toBeNull()

    delete (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__
    expect(doorStandsHere()).toBe(true)
  })
})

describe('what the door is made of', () => {
  const SOURCE = readFileSync(join(here, 'hosts-door.ts'), 'utf8')
  const BOOT = readFileSync(join(here, 'index.ts'), 'utf8')
  const PANEL = readFileSync(join(here, 'host-panel.ts'), 'utf8')
  const code = SOURCE.split('\n').filter((line: string) => !line.trimStart().startsWith('//')).join('\n')

  it('goes when it is hidden: a reset host style would otherwise keep it on the page over the desk', () => {
    expect(SOURCE).toMatch(/:host \{ all: initial \}\n:host\(\[hidden\]\) \{ display: none \}/)
  })

  it('takes nothing and installs nothing: it opens a desk or goes to the console', () => {
    expect(code).not.toMatch(/acquire\(|installPackage\(|applySelection\(|takeRoot|localStorage|sessionStorage/)
    expect(code).not.toMatch(/@angular|@hypercomb\/essentials|@hypercomb\/shared/)
  })

  it('is the host\'s: put up when the console steps aside for a root, taken down when the console is shown', () => {
    expect(BOOT).toMatch(/prompt: \(\) => \{ hideHostsDoor\(\); showHostPanel\(\) \}/)
    expect(BOOT).toMatch(/dismiss: \(\) => \{ hideHostPanel\(\); showHostsDoor\(\) \}/)
  })

  it('is reached from the host console too, once a package that answers is up', () => {
    const packages = PANEL.slice(PANEL.indexOf('  #packages(zones: string[]): HTMLElement {'), PANEL.indexOf('  /** The first visit to a managed site door'))
    expect(packages).toMatch(/desk\.textContent = sayInLanguage\('host-panel\.choose-what-runs-here', 'Choose what runs here…'\)/)
    // Hidden until something answers: the console is drawn before any package code.
    expect(packages).toMatch(/const reveal = \(\): void => \{ desk\.hidden = !deskAnswers\(\) \}/)
    expect(packages).toMatch(/window\.addEventListener\('hypercomb:runtime-ready', reveal, \{ once: true \}\)/)
    // A press that nothing answers changes nothing; one that is answered hands the page to the desk.
    expect(packages).toMatch(/if \(!openHostsDesk\(\)\) \{ reveal\(\); return \}\s*\/\/[^\n]*\n\s*hideHostPanel\(\)\s*showHostsDoor\(\)/)
  })
})
