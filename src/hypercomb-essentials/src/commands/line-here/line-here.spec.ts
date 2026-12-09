// line-here.spec.ts — THE LINE ON A MINIMAL HOST: a page with no Angular
// command line gets one; a page with one gets nothing; Enter runs the line
// through the same reading the command line uses, and a line that did not run
// stays, with the reason under it.

import { describe, expect, it, vi } from 'vitest'
import type { OwnLineOutcome } from '../utterance/say-here.js'

vi.hoisted(() => {
  ;(globalThis as unknown as { __added: unknown[] }).__added = []
  ;(window as unknown as { ioc: unknown }).ioc = {
    register: () => { /* noop */ },
    get: () => undefined,
    whenReady: (key: string, callback: (registry: unknown) => void) => {
      if (key !== '@hypercomb.social/ShellSurfaceRegistry') return
      callback({ add: (surface: unknown) => { (globalThis as unknown as { __added: unknown[] }).__added.push(surface) } })
    },
  }
})

const TAG = 'hc-line-here'
const added = (): unknown[] => (globalThis as unknown as { __added: unknown[] }).__added

type LineElement = HTMLElement & { run: (text: string) => Promise<OwnLineOutcome>; submit(): Promise<OwnLineOutcome | null> }

const mount = async (outcome: (text: string) => OwnLineOutcome): Promise<{ line: LineElement; input: HTMLInputElement; said: HTMLElement; typed: string[] }> => {
  await customElements.whenDefined(TAG)
  const line = document.createElement(TAG) as LineElement
  const typed: string[] = []
  line.run = async text => { typed.push(text); return outcome(text) }
  document.body.appendChild(line)
  return {
    line, typed,
    input: line.querySelector('input') as HTMLInputElement,
    said: line.querySelector('.hc-line-here-said') as HTMLElement,
  }
}

const enter = (input: HTMLInputElement, text: string): void => {
  input.value = text
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
}

const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

describe('the line on a minimal host', () => {
  it('is added as a surface and defined on a page with no Angular shell', async () => {
    await import('./line-here.drone.js')
    expect(added()).toContainEqual(expect.objectContaining({ name: TAG, element: TAG }))
    await customElements.whenDefined(TAG)
    expect(customElements.get(TAG)).toBeDefined()
  })

  it('is one plain input with no buttons, and says what it is for', async () => {
    const { line, input } = await mount(() => ({ kind: 'ran', actions: [] }))
    expect(line.querySelectorAll('button')).toHaveLength(0)
    expect(input.type).toBe('text')
    expect(input.placeholder).toMatch(/root/)
    expect(input.getAttribute('aria-label')).toBeTruthy()
  })

  it('runs the typed line on Enter and clears it when a word ran', async () => {
    const { input, said, typed } = await mount(text => ({ kind: 'ran', actions: [{ command: text, args: '', ok: true }] }))
    enter(input, '  root ')
    await settle()
    expect(typed).toEqual(['root'])
    expect(input.value).toBe('')
    expect(said.textContent).toBe('')
  })

  it('keeps a line that did not run, with the reason under it', async () => {
    const { input, said } = await mount(() => ({ kind: 'refused', reason: 'that line names no behaviour, so nothing ran' }))
    enter(input, 'banana bread')
    await settle()
    expect(input.value).toBe('banana bread')
    expect(said.textContent).toMatch(/names no behaviour/)
  })

  it('names the claimants when a word is claimed twice, and runs nothing', async () => {
    const { input, said } = await mount(() => ({ kind: 'ambiguous', word: 'images', candidates: ['images', 'lightbox'] }))
    enter(input, 'images')
    await settle()
    expect(input.value).toBe('images')
    expect(said.textContent).toMatch(/images, lightbox/)
  })

  it('says which word failed when a behaviour threw', async () => {
    const { input, said } = await mount(() => ({ kind: 'ran', actions: [{ command: 'root', args: '', ok: false, error: 'boom' }] }))
    enter(input, 'root')
    await settle()
    expect(input.value).toBe('root')
    expect(said.textContent).toMatch(/root.*boom/)
  })

  it('keeps its keys from the hive, and Escape clears it', async () => {
    const { input } = await mount(() => ({ kind: 'ran', actions: [] }))
    const heard: string[] = []
    const listen = (event: KeyboardEvent): void => { heard.push(event.key) }
    window.addEventListener('keydown', listen)
    input.value = 'ro'
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', bubbles: true }))
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    window.removeEventListener('keydown', listen)
    expect(heard).toEqual([])
    expect(input.value).toBe('')
  })

  it('runs nothing for an empty line', async () => {
    const { input, typed } = await mount(() => ({ kind: 'ran', actions: [] }))
    enter(input, '   ')
    await settle()
    expect(typed).toEqual([])
  })
})

describe('a page with its own command line', () => {
  it('is told apart by its Angular shell, or by the command line saying it is mounted', async () => {
    const { hasOwnCommandLine } = await import('./line-here.drone.js')
    expect(hasOwnCommandLine()).toBe(false)
    const root = document.createElement('app-root')
    document.body.appendChild(root)
    expect(hasOwnCommandLine()).toBe(true)
    root.remove()
    const ioc = (window as unknown as { ioc: { get: (key: string) => unknown } }).ioc
    const before = ioc.get
    ioc.get = key => key === '@hypercomb.social/CommandLine' ? { mounted: true } : undefined
    expect(hasOwnCommandLine()).toBe(true)
    ioc.get = before
  })
})
