// pools/entry-parts-tray.spec.ts : the tray a posting form's parts are pulled
// from, as DOM (jsdom). It knows no feature: labels in, the key pressed out.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { entryPartsTray, type EntryPartsTrayHandle } from './entry-parts-tray.js'

const PARTS = [
  { key: 'story', label: 'The story', hint: 'Who made this first?' },
  { key: 'need', label: 'What you need' },
]

describe('the parts tray', () => {
  const made: EntryPartsTrayHandle[] = []
  afterEach(() => { for (const tray of made.splice(0)) { tray.dispose(); tray.element.remove() } })

  const tray = () => {
    const added = vi.fn()
    const handle = entryPartsTray({ title: 'Add to your entry', allIn: 'Everything is in.', addWords: label => `Add ${label}`, onAdd: added })
    document.body.append(handle.element)
    made.push(handle)
    return { handle, added, root: handle.element }
  }

  it('is a named region that offers each part as one press, and says which was pressed', () => {
    const { handle, added, root } = tray()
    handle.update(PARTS)
    expect(root.tagName).toBe('ASIDE')
    expect(document.getElementById(root.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Add to your entry')
    const presses = [...root.querySelectorAll<HTMLButtonElement>('button.hc-parts-offer')]
    expect(presses.map(press => press.querySelector('.hc-parts-words')?.textContent)).toEqual(['The story', 'What you need'])
    expect(presses.map(press => press.getAttribute('aria-label'))).toEqual(['Add The story', 'Add What you need'])
    expect(presses.map(press => press.type)).toEqual(['button', 'button'])
    // What a part is for rides on its press; a part with none says nothing.
    expect(presses.map(press => press.title)).toEqual(['Who made this first?', ''])
    // The plus is drawn, never read.
    expect(presses[0]!.querySelector('.hc-parts-mark')?.getAttribute('aria-hidden')).toBe('true')
    presses[1]!.querySelector<HTMLElement>('.hc-parts-words')!.click()
    expect(added.mock.calls).toEqual([['need']])
  })

  it('says so when nothing is left to offer, and offers again when something is', () => {
    const { handle, root } = tray()
    handle.update([])
    expect(root.querySelector<HTMLElement>('.hc-parts-list')?.hidden).toBe(true)
    expect(root.querySelector<HTMLElement>('.hc-parts-all')?.hidden).toBe(false)
    expect(root.querySelector('.hc-parts-all')?.textContent).toBe('Everything is in.')
    expect(handle.focus()).toBe(false)
    handle.update(PARTS)
    expect(root.querySelector<HTMLElement>('.hc-parts-list')?.hidden).toBe(false)
    expect(root.querySelector<HTMLElement>('.hc-parts-all')?.hidden).toBe(true)
  })

  it('puts focus on a named part, or on the first, and says one sentence as an alert', () => {
    const { handle, root } = tray()
    handle.update(PARTS)
    expect(handle.focus('need')).toBe(true)
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('need')
    expect(handle.focus('gone')).toBe(true)
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('story')
    const said = root.querySelector<HTMLElement>('.hc-parts-said')!
    expect(said.hidden).toBe(true)
    handle.say('Add a part first.')
    expect(said.hidden).toBe(false)
    expect(said.getAttribute('role')).toBe('alert')
    expect(said.textContent).toBe('Add a part first.')
    handle.say('')
    expect(said.hidden).toBe(true)
  })

  it('writes a label as text, never as markup, and hears nothing once disposed', () => {
    const { handle, added, root } = tray()
    handle.update([{ key: 'x', label: '<img src=x onerror=1>' }])
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('.hc-parts-words')?.textContent).toBe('<img src=x onerror=1>')
    const press = root.querySelector<HTMLButtonElement>('button.hc-parts-offer')!
    handle.dispose()
    press.click()
    expect(added).not.toHaveBeenCalled()
  })
})
