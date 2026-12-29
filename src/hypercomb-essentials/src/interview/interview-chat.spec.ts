// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InterviewChat, interviewCss, type InterviewChatHost, type InterviewLook } from './interview-chat.js'

const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

function chat(more: Partial<InterviewChatHost> = {}) {
  const view = document.createElement('div')
  document.body.append(view)
  const tell = vi.fn<InterviewChatHost['tell']>()
  const made = new InterviewChat(view, { mark: 'hc-try', words: { type: 'Type here', send: 'Send' }, tell, ...more })
  const q = <T extends HTMLElement>(part: string): T => view.querySelector<T>(`.hc-try-${part}`)!
  const key = (init: KeyboardEventInit): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    made.box.dispatchEvent(event)
    return event
  }
  return { view, tell, made, q, key }
}
afterEach(() => document.body.replaceChildren())

describe('what was said, and what can be said next', () => {
  it('draws words as words, never as a page', () => {
    const { made, q, view } = chat()
    made.app('<img src=x onerror=alert(1)>')
    made.you('<b>me</b>')
    made.offer([{ label: '<i>one</i>', note: '<u>two</u>', press: () => undefined }, '<s>between</s>'])
    made.note('<a href="x">who reads</a>')
    made.paint()
    expect(view.querySelectorAll('img,b,i,u,s,a')).toHaveLength(0)
    expect([...q('log').children].map(one => one.textContent)).toEqual(['<img src=x onerror=alert(1)>', '<b>me</b>'])
  })

  it('stands what an app sets over the lines above them, until the next are offered', () => {
    const { made, q } = chat()
    const ruler = document.createElement('div')
    made.offer([{ label: 'Next', press: () => undefined }], [ruler])
    expect([...q('lines').children]).toEqual([ruler, q('lines').querySelector('button')])
    expect(made.offered).toHaveLength(1)
    made.offer([{ label: 'Skip', press: () => undefined }])
    expect(ruler.isConnected).toBe(false)
  })

  it('says whose words they are, by the host\u2019s own mark, and keeps the host\u2019s own log', () => {
    const said = [{ by: 'app' as const, text: 'Hello' }]
    const { made, q } = chat({ said, appMark: 'journal' })
    made.you('Hi')
    made.paint()
    expect([...q('log').children].map(one => (one as HTMLElement).dataset['by'])).toEqual(['journal', 'you'])
    expect(said).toHaveLength(2)
  })

  it('has a line for each press, one under the other, and what each is', () => {
    const { made, q } = chat()
    const press = vi.fn()
    made.offer([{ label: 'New', main: true, press }, { label: 'Skip', quiet: true, press }, { label: 'Paris', on: true, press }])
    const lines = [...q('lines').children] as HTMLButtonElement[]
    expect(lines.map(one => [one.tagName, one.type, 'main' in one.dataset, 'quiet' in one.dataset, one.getAttribute('aria-pressed')])).toEqual([
      ['BUTTON', 'button', true, false, null], ['BUTTON', 'button', false, true, null], ['BUTTON', 'button', false, false, 'true'],
    ])
    lines[1]!.click()
    expect(press).toHaveBeenCalledOnce()
    made.offer([])
    expect(q('lines').children).toHaveLength(0)
  })

  it('begins at the top of the lines where nothing was said yet, and stays where it is when only drawn again', () => {
    const { made, q } = chat()
    q('said').scrollTop = 140
    made.paint(false)
    expect(q('said').scrollTop).toBe(140)
    made.paint()
    expect(q('said').scrollTop).toBe(0)
  })

  it('adds what is new and leaves the rest as it was drawn, so nothing is read out twice', () => {
    const { made, q } = chat()
    made.app('One'); made.paint()
    const first = q('log').firstChild
    made.you('Two'); made.app('Three'); made.paint(); made.paint()
    expect(q('log').firstChild).toBe(first)
    expect([...q('log').children].map(one => one.textContent)).toEqual(['One', 'Two', 'Three'])
    const three = q('log').lastChild
    made.said.splice(0, 2)
    made.app('Four'); made.paint()
    expect(q('log').firstChild).toBe(three)
    expect([...q('log').children].map(one => one.textContent)).toEqual(['Three', 'Four'])
    made.said.length = 0; made.app('New'); made.paint()
    expect([...q('log').children].map(one => one.textContent)).toEqual(['New'])
  })

  it('keeps a keyboard where it was: on the same words, else on the first line', () => {
    const { made, q } = chat()
    const line = (label: string) => ({ label, press: () => undefined })
    made.offer([line('Ada'), line('Ben')])
    ;(q('lines').children[1] as HTMLElement).focus()
    made.offer([line('Chloe'), 'and', line('Ben')])
    expect(document.activeElement).toBe(q('lines').children[2])
    made.offer([line('Yes'), line('No')])
    expect(document.activeElement).toBe(q('lines').children[0])
    made.box.focus()
    made.offer([line('Ada')])
    expect(document.activeElement, 'never out of the box').toBe(made.box)
    expect(made.offered.map(one => typeof one === 'string' ? one : one.label)).toEqual(['Ada'])
  })

  it('puts a keyboard that fell to the first line on the first of what is drawn next, and leaves one that was moved', () => {
    const { made, q } = chat()
    const line = (label: string) => ({ label, press: () => undefined })
    made.offer([line('Carry on')])
    ;(q('lines').children[0] as HTMLElement).focus()
    made.offer([line('Skip'), line('Something else')])   // the way past a question, drawn first
    made.offer([line('Mild'), line('Full'), line('Skip'), line('Something else')])   // its answers come in over it
    expect(document.activeElement?.textContent).toBe('Mild')
    ;(q('lines').children[2] as HTMLElement).focus()
    made.offer([line('Even'), line('Skip')])
    expect(document.activeElement?.textContent, 'gone to by hand, it is kept').toBe('Skip')
  })

  it('takes a key held down, or struck twice, for one press', () => {
    const { made, q } = chat()
    const line = (label: string) => ({ label, press: () => undefined })
    const now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const strike = (init: KeyboardEventInit, at: number, type = 'keydown'): boolean => {
      const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
      Object.defineProperty(event, 'timeStamp', { value: at })
      document.activeElement!.dispatchEvent(event)
      return event.defaultPrevented
    }
    made.offer([line('Remove someone')])
    ;(q('lines').children[0] as HTMLElement).focus()
    made.offer([line('Ada Moreno'), line('Ben Okafor')])   // came in its place, the keyboard on the first
    expect(document.activeElement?.textContent).toBe('Ada Moreno')
    expect(strike({ key: 'Enter', repeat: true }, now + 30), 'the key still held').toBe(true)
    expect(strike({ key: 'Enter' }, now + 120), 'struck again at once').toBe(true)
    expect(strike({ key: ' ' }, now + 130), 'the space bar as well').toBe(true)
    expect(strike({ key: ' ' }, now + 180, 'keyup'), 'and where it presses coming up').toBe(true)
    expect(strike({ key: ' ' }, now + 190, 'keyup'), 'once').toBe(false)
    expect(strike({ key: 'ArrowDown' }, now + 200), 'no other key is held back').toBe(false)
    expect(strike({ key: 'Enter' }, now + 600), 'a moment later it is a press').toBe(false)
    expect(strike({ key: 'Enter', repeat: true }, now + 5000), 'held, it never is').toBe(true)
    made.offer([{ ...line('Ada Moreno'), on: true }, { ...line('Ben Okafor'), on: false }])   // people are ticked as fast as they are
    expect(strike({ key: 'Enter' }, now + 50), 'a line that is ticked').toBe(false)
    vi.restoreAllMocks()
  })

  it('still presses the line a key is held on, once, when the key comes up', () => {
    const { made, q } = chat()
    const line = (label: string) => ({ label, press: () => undefined })
    const now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const strike = (init: KeyboardEventInit, at: number, type = 'keydown'): boolean => {
      const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })
      Object.defineProperty(event, 'timeStamp', { value: at })
      document.activeElement!.dispatchEvent(event)
      return event.defaultPrevented
    }
    made.offer([line('Remove someone'), line('Keep')])
    ;(q('lines').children[0] as HTMLElement).focus()
    expect(strike({ key: ' ' }, now + 1000), 'the space bar goes down on a line that has stood a while').toBe(false)
    expect(strike({ key: ' ', repeat: true }, now + 1500), 'held, it presses no more').toBe(true)
    expect(strike({ key: ' ' }, now + 1600, 'keyup'), 'and coming up it is the one press').toBe(false)
    // Held back at once, and its coming up never seen (the lines were taken away): the next press is a press.
    made.offer([line('Ada Moreno')])
    ;(q('lines').children[0] as HTMLElement).focus()
    expect(strike({ key: ' ' }, now + 20)).toBe(true)
    expect(strike({ key: ' ' }, now + 2000)).toBe(false)
    expect(strike({ key: ' ' }, now + 2100, 'keyup'), 'not swallowed for the one before').toBe(false)
    vi.restoreAllMocks()
  })

  it('carries no keyboard on from a line a mouse or a finger pressed', () => {
    const { made, q, view } = chat()
    const line = (label: string) => ({ label, press: () => undefined })
    made.offer([line('Remove someone')])
    const first = q('lines').children[0] as HTMLElement
    first.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    first.focus()   // a browser leaves the focus on a button a mouse pressed
    made.offer([line('Ada Moreno'), line('Ben Okafor')])
    expect(q('lines').contains(document.activeElement), 'Enter now presses nobody').toBe(false)
    ;(q('lines').children[1] as HTMLElement).focus()
    view.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Tab' }))   // the keyboard again
    made.offer([line('Remove Ben Okafor'), line('Keep Ben Okafor')])
    expect(document.activeElement?.textContent).toBe('Remove Ben Okafor')
    // Tab struck with the focus outside the chat goes down out there and comes up on the line it reached.
    ;(q('lines').children[0] as HTMLElement).dispatchEvent(new Event('pointerdown', { bubbles: true }))
    made.offer([line('Ada Moreno'), line('Ben Okafor')])
    ;(q('lines').children[0] as HTMLElement).focus()
    q('lines').children[0]!.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'Tab' }))
    made.offer([line('Remove Ada Moreno'), line('Keep Ada Moreno')])
    expect(document.activeElement?.textContent, 'the keyboard keeps its place').toBe('Remove Ada Moreno')
  })

  it('does not take the second tap of a double tap for a press on the line that came in its place', () => {
    const { made, q } = chat()
    const press = vi.fn()
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const tap = (at: number, detail = 1): void => {
      const event = new MouseEvent('click', { bubbles: true, detail })
      Object.defineProperty(event, 'timeStamp', { value: at })
      q('lines').children[0]!.dispatchEvent(event)
    }
    made.offer([{ label: 'Remove Ada', press }])
    tap(now + 120)
    expect(press).not.toHaveBeenCalled()
    tap(now + 130, 0)   // a keyboard's press is meant
    tap(now + 600)
    expect(press).toHaveBeenCalledTimes(2)
    now = 2000
    made.offer([{ label: 'Ada', on: true, press }])   // people are ticked as fast as they are
    tap(now + 50)
    expect(press).toHaveBeenCalledTimes(3)
    vi.restoreAllMocks()
  })

  it('has nothing over the box until there is something to say there', () => {
    const { made, q } = chat()
    expect(q('told').hidden).toBe(true)
    made.note('Read by a model', { label: 'Turn off', press: () => undefined })
    expect(q('told').hidden).toBe(false)
    expect(q('told').querySelector('button')!.textContent).toBe('Turn off')
    made.note('')
    expect(q('told').hidden).toBe(true)
  })
})

describe('the box', () => {
  it('sends on Enter, never on Shift and Enter nor while a word is being composed', async () => {
    const { made, tell, key } = chat()
    made.box.value = '  Ada  '
    expect(key({ key: 'Enter', shiftKey: true }).defaultPrevented).toBe(false)
    key({ key: 'Enter', isComposing: true })
    expect(tell).not.toHaveBeenCalled()
    expect(key({ key: 'Enter' }).defaultPrevented).toBe(true)
    await settle()
    expect(tell).toHaveBeenCalledExactlyOnceWith('Ada')
    expect(made.box.value).toBe('')
  })

  it('says nothing where nothing was typed', async () => {
    const { made, tell, key } = chat()
    made.box.value = ' \n '
    key({ key: 'Enter' }); await settle()
    expect(tell).not.toHaveBeenCalled()
  })

  it('keeps its keys to itself, but for Escape', () => {
    const { view, key } = chat()
    const heard = vi.fn()
    view.addEventListener('keydown', event => heard(event.key))
    key({ key: 'k' }); key({ key: 'Escape' })
    expect(heard.mock.calls).toEqual([['Escape']])
  })

  it('waits while what was typed is dealt with, and takes the next after it', async () => {
    let done = (): void => undefined
    const tell = vi.fn(() => new Promise<void>(end => { done = end }))
    const { made, key } = chat({ tell })
    made.box.value = 'one'; key({ key: 'Enter' })
    expect(made.busy).toBe(true)
    made.box.value = 'two'; key({ key: 'Enter' })
    expect(tell).toHaveBeenCalledExactlyOnceWith('one')
    expect(made.box.value, 'what is typed meanwhile stays').toBe('two')
    done(); await settle()
    expect(made.busy).toBe(false)
    key({ key: 'Enter' })
    expect(tell).toHaveBeenLastCalledWith('two')
  })

  it('has the words back where they could not be taken, and never over newer ones', async () => {
    let done = (_: false): void => undefined
    const { made, key } = chat({ tell: () => new Promise<false>(end => { done = end }) })
    made.box.value = 'Ada'; key({ key: 'Enter' })
    expect(made.box.value).toBe('')
    done(false); await settle()
    expect(made.box.value).toBe('Ada')
    key({ key: 'Enter' })
    made.box.value = 'Ben'
    done(false); await settle()
    expect(made.box.value).toBe('Ben')
  })
})

describe('interviewCss', () => {
  it('is only for the host\u2019s own mark, under its own selector', () => {
    const look = Object.fromEntries(['loud', 'plain', 'accent', 'accentFill', 'accentInk', 'rule', 'sunk', 'voice', 'you', 'press', 'note', 'box', 'send', 'boxRadius', 'sendRadius', 'column']
      .map(name => [name, `var(--${name})`])) as unknown as InterviewLook
    const css = interviewCss('#app', 'hc-try', look)
    const rules = css.split('\n').map(one => one.replace(/^@media[^{]*\{/, '')).filter(Boolean)
    expect(rules.length).toBeGreaterThan(15)
    for (const rule of rules) for (const selector of rule.slice(0, rule.indexOf('{')).split(',')) expect(selector).toMatch(/^#app \.hc-try-/)
    expect(css).not.toContain('undefined')
  })
})
