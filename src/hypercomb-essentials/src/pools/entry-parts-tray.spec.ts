// pools/entry-parts-tray.spec.ts : the rail a posting form's parts are dragged
// from and the details that say what a part is, as DOM (jsdom). It knows no
// feature: labels in, the key added or taken out.

import { afterEach, describe, expect, it, vi } from 'vitest'
import { entryPartsTray, type EntryPartsTrayHandle } from './entry-parts-tray.js'

const PARTS = [
  { key: 'story', label: 'The story', description: 'Who made this first?' },
  { key: 'need', label: 'What you need', how: 'One a line.' },
  { key: 'name', label: 'Your name', in: true },
]

describe('the parts tray', () => {
  const made: { handle: EntryPartsTrayHandle; surface: HTMLElement }[] = []
  afterEach(() => { for (const one of made.splice(0)) { one.handle.dispose(); one.handle.rail.remove(); one.handle.details.remove(); one.surface.remove() } })

  const tray = (draw?: (key: string) => Node | null) => {
    const added = vi.fn()
    const removed = vi.fn()
    const surface = document.createElement('div')
    surface.getBoundingClientRect = () => ({ left: 100, right: 500, top: 0, bottom: 400, width: 400, height: 400, x: 100, y: 0, toJSON: () => ({}) })
    const handle = entryPartsTray({
      title: 'Add to your entry', pick: 'Drag a part onto your entry.', add: 'Add to my entry', remove: 'Take it out', inEntry: 'This is in your entry.', close: 'Close',
      surface, onAdd: added, onRemove: removed, ...(draw ? { draw } : {}),
    })
    document.body.append(handle.rail, surface, handle.details)
    made.push({ handle, surface })
    const press = (key: string): HTMLButtonElement => handle.rail.querySelector<HTMLButtonElement>(`button.hc-parts-offer[data-part="${key}"]`)!
    const pointer = (target: Element, type: string, x: number, y: number): void => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y })) }
    return { handle, added, removed, surface, rail: handle.rail, details: handle.details, press, pointer }
  }

  it('is a named rail with one icon for each part, and marks the ones already in the entry', () => {
    const { handle, rail, press } = tray(key => (key === 'story' ? document.createElementNS('http://www.w3.org/2000/svg', 'svg') : null))
    handle.update(PARTS)
    expect(rail.tagName).toBe('NAV')
    expect(rail.getAttribute('aria-label')).toBe('Add to your entry')
    const presses = [...rail.querySelectorAll<HTMLButtonElement>('button.hc-parts-offer')]
    expect(presses.map(one => one.querySelector('.hc-parts-words')?.textContent)).toEqual(['The story', 'What you need', 'Your name'])
    expect(presses.map(one => one.title)).toEqual(['The story', 'What you need', 'Your name'])
    expect(presses.map(one => one.type)).toEqual(['button', 'button', 'button'])
    expect(presses.map(one => one.classList.contains('is-in'))).toEqual([false, false, true])
    // The icon is drawn, never read; a part with none wears its first letter.
    expect(press('story').querySelector('.hc-parts-mark')?.getAttribute('aria-hidden')).toBe('true')
    expect(press('story').querySelector('.hc-parts-mark svg')).not.toBeNull()
    expect(press('need').querySelector('.hc-parts-mark')?.textContent).toBe('W')
  })

  it('says in the details what a pressed part is, and adds it or takes it out from there', () => {
    const { handle, added, removed, details, press } = tray()
    handle.update(PARTS)
    const act = details.querySelector<HTMLButtonElement>('.hc-parts-add')!
    // Nothing chosen: how the page works, and no press.
    expect(document.getElementById(details.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Add to your entry')
    expect(details.querySelector('.hc-parts-about')?.textContent).toBe('Drag a part onto your entry.')
    expect(act.hidden).toBe(true)
    expect(details.hasAttribute('data-chosen')).toBe(false)
    // Pressed: chosen, never added.
    press('story').querySelector<HTMLElement>('.hc-parts-words')!.click()
    expect(details.dataset['chosen']).toBe('story')
    expect(details.querySelector('.hc-parts-title')?.textContent).toBe('The story')
    expect(details.querySelector('.hc-parts-about')?.textContent).toBe('Who made this first?')
    expect(details.querySelector<HTMLElement>('.hc-parts-how')?.hidden).toBe(true)
    expect(press('story').getAttribute('aria-pressed')).toBe('true')
    expect(press('need').getAttribute('aria-pressed')).toBe('false')
    expect(act.textContent).toBe('Add to my entry')
    expect(added).not.toHaveBeenCalled()
    act.click()
    expect(added.mock.calls).toEqual([['story']])
    // A part with no description shows how it is written.
    press('need').click()
    expect(details.querySelector<HTMLElement>('.hc-parts-about')?.hidden).toBe(true)
    expect(details.querySelector('.hc-parts-how')?.textContent).toBe('One a line.')
    // A part in the entry says so, and its press takes it out.
    press('name').click()
    expect(details.querySelector<HTMLElement>('.hc-parts-in')?.hidden).toBe(false)
    expect(act.textContent).toBe('Take it out')
    act.click()
    expect(removed.mock.calls).toEqual([['name']])
    // Closed: nothing is chosen, and focus goes back to the icon.
    details.querySelector<HTMLButtonElement>('.hc-parts-close')!.click()
    expect(details.hasAttribute('data-chosen')).toBe(false)
    expect(document.activeElement).toBe(press('name'))
    // A part that is no longer offered is no longer chosen.
    handle.choose('story')
    handle.update(PARTS.slice(1))
    expect(details.hasAttribute('data-chosen')).toBe(false)
  })

  it('adds a part dragged onto the surface where it was let go, and nothing let go elsewhere', () => {
    const { handle, added, rail, surface, details, press, pointer } = tray()
    handle.update(PARTS)
    // A small move is still a press.
    pointer(press('story'), 'pointerdown', 20, 20)
    pointer(press('story'), 'pointermove', 22, 22)
    expect(rail.querySelector('.hc-parts-ghost')).toBeNull()
    pointer(press('story'), 'pointerup', 22, 22)
    // Moved: a copy follows the pointer and the surface says it will take it.
    pointer(press('story'), 'pointerdown', 20, 20)
    pointer(press('story'), 'pointermove', 60, 20)
    const ghost = rail.querySelector<HTMLElement>('.hc-parts-ghost')!
    expect(ghost.getAttribute('aria-hidden')).toBe('true')
    expect(ghost.hasAttribute('data-part')).toBe(false)
    expect(surface.classList.contains('is-target')).toBe(true)
    expect(surface.classList.contains('is-over')).toBe(false)
    pointer(press('story'), 'pointermove', 300, 200)
    expect(surface.classList.contains('is-over')).toBe(true)
    expect(ghost.style.left).toBe('300px')
    pointer(press('story'), 'pointerup', 300, 200)
    expect(added.mock.calls).toEqual([['story', { x: 300, y: 200 }]])
    expect(rail.querySelector('.hc-parts-ghost')).toBeNull()
    expect(surface.classList.contains('is-target') || surface.classList.contains('is-over')).toBe(false)
    // The click that ends a drag chooses nothing.
    press('story').click()
    expect(details.hasAttribute('data-chosen')).toBe(false)
    // Let go off the surface: nothing.
    pointer(press('need'), 'pointerdown', 20, 60)
    pointer(press('need'), 'pointermove', 60, 300)
    pointer(press('need'), 'pointerup', 60, 300)
    expect(added).toHaveBeenCalledTimes(1)
    // A part already in the entry does not drag.
    press('need').click()
    pointer(press('name'), 'pointerdown', 20, 100)
    pointer(press('name'), 'pointermove', 300, 200)
    expect(rail.querySelector('.hc-parts-ghost')).toBeNull()
  })

  it('puts focus on a named part, or on the first, and says one sentence as an alert', () => {
    const { handle, details } = tray()
    expect(handle.focus()).toBe(false)
    handle.update(PARTS)
    expect(handle.focus('need')).toBe(true)
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('need')
    expect(handle.focus('gone')).toBe(true)
    expect((document.activeElement as HTMLElement).dataset['part']).toBe('story')
    const said = details.querySelector<HTMLElement>('.hc-parts-said')!
    expect(said.hidden).toBe(true)
    handle.say('Add a part first.')
    expect(said.hidden).toBe(false)
    expect(said.getAttribute('role')).toBe('alert')
    expect(said.textContent).toBe('Add a part first.')
    handle.say('')
    expect(said.hidden).toBe(true)
  })

  it('writes a label as text, never as markup, and hears nothing once disposed', () => {
    const { handle, added, rail, details, press, pointer } = tray()
    handle.update([{ key: 'x', label: '<img src=x onerror=1>', description: '<b>bold</b>' }])
    press('x').click()
    expect(rail.querySelector('img')).toBeNull()
    expect(details.querySelector('b')).toBeNull()
    expect(rail.querySelector('.hc-parts-words')?.textContent).toBe('<img src=x onerror=1>')
    const one = press('x')
    handle.dispose()
    details.querySelector<HTMLButtonElement>('.hc-parts-add')!.click()
    pointer(one, 'pointerdown', 20, 20)
    pointer(one, 'pointermove', 300, 200)
    pointer(one, 'pointerup', 300, 200)
    expect(added).not.toHaveBeenCalled()
  })
})
