// mail/template-letter.spec.ts — the letter you fill in, in jsdom. The
// templates come through parseTemplate, the way a reader holds them: the five
// professional examples as they are offered, and hostile documents written to
// see whether anything the author wrote becomes markup on the page.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { parseTemplate, templateBytes, templateLayout, validateFill, type MailTemplate, type MailTemplateDocument } from './template.js'
import { blankPlaceholder, templateLetter } from './template-letter.js'
import type { TemplateForm, TemplateSay } from './template-form.js'

const parsed = async (doc: MailTemplateDocument): Promise<MailTemplate> => {
  const result = await parseTemplate(templateBytes(doc))
  if (!result.ok) throw new Error(result.reason)
  return result.template
}
const example = async (name: string): Promise<MailTemplate> =>
  parsed(JSON.parse(readFileSync(join(__dirname, 'examples', `${name}.json`), 'utf8')) as MailTemplateDocument)

const english: TemplateSay = (_key, fallback, params) => fallback.replace(/\{(\w+)\}/g, (_w, k: string) => params?.[k] ?? '')

let open: TemplateForm[] = []
const mount = (form: TemplateForm): TemplateForm => { document.body.append(form.element); open.push(form); return form }
afterEach(() => { for (const form of open) form.dispose(); open = []; document.body.replaceChildren() })

/** The blanks in the order Tab reaches them: one entry per blank, by hole. */
const blanks = (form: TemplateForm): HTMLElement[] => [...form.element.querySelectorAll<HTMLElement>('[data-blank]')]
const blank = (form: TemplateForm, name: string, n = 0): HTMLElement => {
  const found = blanks(form).filter(node => node.dataset['blank'] === name)[n]
  if (!found) throw new Error(`no blank ${name}[${n}]`)
  return found
}
const type = (node: HTMLElement, text: string): void => { node.textContent = text; node.dispatchEvent(new Event('input')) }
const key = (node: HTMLElement, name: string): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
  node.dispatchEvent(event)
  return event
}

describe('templateLayout', () => {
  it('copies the compiled tree: words, holes and admitted elements, and no literal link target', async () => {
    const template = await parsed({
      name: 'Links', holes: { reply: { type: 'url' }, who: { type: 'text' } },
      text: 'Hi {{who}}',
      html: '<p>Hi <strong>{{who}}</strong>, <a href="https://example.com/x">read</a> or <a href="{{reply}}">answer</a>.</p>',
    })
    const layout = templateLayout(template)!
    expect(layout.text).toEqual([{ k: 'text', v: 'Hi ' }, { k: 'hole', name: 'who', resource: false, line: null }])
    const p = layout.html![0] as unknown as { k: 'el'; tag: string; kids: { k: string; tag?: string; hrefHole?: string }[] }
    expect(p.tag).toBe('p')
    const links = p.kids.filter(kid => kid.tag === 'a')
    expect(links.map(link => link.hrefHole)).toEqual([undefined, 'reply'])
    expect(JSON.stringify(layout)).not.toContain('example.com')
    expect(Object.isFrozen(layout.html)).toBe(true)
  })
})

describe('blankPlaceholder', () => {
  it('is the label when short, its words before "such as" when not, else the name', () => {
    expect(blankPlaceholder('recipient', { label: 'Who you are writing to' })).toBe('Who you are writing to')
    expect(blankPlaceholder('topic', { label: 'What the meeting is about, such as "the proofs for the spring catalogue"' })).toBe('What the meeting is about')
    expect(blankPlaceholder('thanks_for', { label: 'What you are thanking them for, as it follows "Thank you for", such as "your help"' })).toBe('What you are thanking them for')
    expect(blankPlaceholder('reason', { label: 'Why it matters to them, in a sentence or two' })).toBe('Why it matters to them')
    expect(blankPlaceholder('sender_title', { label: 'x'.repeat(80) })).toBe('sender title')
    expect(blankPlaceholder('when', {})).toBe('when')
  })
})

describe('templateLetter: the meeting request', () => {
  it('draws the letter with its subject, its paragraphs and a blank where each hole stands, in reading order', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    const page = form.element.querySelector('.hc-mail-letter-page')!
    expect(page.querySelector('.hc-mail-letter-subject')?.textContent).toContain('Meeting request: ')
    expect(page.querySelectorAll('.hc-mail-letter-body > p').length).toBeGreaterThan(4)
    expect(page.querySelector('.hc-mail-letter-body')?.textContent).toContain('Could we meet to discuss')
    // Tab goes subject → body → signature: the order the reader reads it.
    expect([...new Set(blanks(form).map(node => node.dataset['blank']))]).toEqual(
      ['topic', 'recipient', 'reason', 'duration', 'agenda', 'times', 'place', 'call', 'reply', 'sender', 'sender_title'])
    // The agenda is a list in the letter: its items are list items, one blank each.
    expect(blank(form, 'agenda').closest('li')?.parentElement?.closest('ul')).not.toBeNull()
  })

  it('collects what is typed, and a hole met again shows what was typed there', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    type(blank(form, 'topic'), 'the spring catalogue')
    type(blank(form, 'recipient'), 'Maria')
    expect(form.fill()).toEqual({ topic: 'the spring catalogue', recipient: 'Maria' })
    const mirror = form.element.querySelector('.hc-mail-letter-mirror')!
    expect(mirror.textContent).toBe('the spring catalogue')
    expect(mirror.classList.contains('is-empty')).toBe(false)
  })

  it('Enter in a list item starts the next, Backspace in an empty one takes it away', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    const first = blank(form, 'agenda')
    type(first, 'The proofs')
    expect(key(first, 'Enter').defaultPrevented).toBe(true)
    const second = blank(form, 'agenda', 1)
    expect(document.activeElement).toBe(second)
    type(second, 'The schedule')
    expect(form.fill()['agenda']).toEqual(['The proofs', 'The schedule'])
    key(second, 'Enter')
    const third = blank(form, 'agenda', 2)
    expect(key(third, 'Backspace').defaultPrevented).toBe(true)
    expect(blanks(form).filter(node => node.dataset['blank'] === 'agenda')).toHaveLength(2)
    expect(document.activeElement).toBe(second)
  })

  it('a list stops at its most, and Enter there goes on to the next blank', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    for (let n = 0; n < 3; n++) { type(blank(form, 'times', n), `Slot ${n}`); key(blank(form, 'times', n), 'Enter') }
    expect(blanks(form).filter(node => node.dataset['blank'] === 'times')).toHaveLength(3)
    expect(document.activeElement).toBe(blank(form, 'place'))
  })

  it('Enter in a one-line blank goes on to the next; in a long one it is a new line', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    const recipient = blank(form, 'recipient')
    expect(key(recipient, 'Enter').defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(blank(form, 'reason'))
    expect(key(blank(form, 'reason'), 'Enter').defaultPrevented).toBe(false)
  })

  it('a link is its words, going nowhere, with a blank for the target the sender picks', async () => {
    const form = mount(templateLetter(await example('meeting-request'), english))
    expect(form.element.querySelector('a')).toBeNull()
    expect(form.element.querySelector('[href]')).toBeNull()
    const link = form.element.querySelector('.hc-mail-letter-link')!
    expect(link.textContent).toBe('pick a time that suits you')
    expect(link.nextElementSibling?.getAttribute('data-blank')).toBe('reply')
  })

  it('says what is missing beside each blank and under the letter, and a problem pressed goes to its blank', async () => {
    const template = await example('meeting-request')
    const form = mount(templateLetter(template, english))
    const said = form.problems()
    const expected = validateFill(template, {})
    expect(expected.ok).toBe(false)
    expect(said.map(p => p.hole).sort()).toEqual(['agenda', 'duration', 'place', 'reason', 'recipient', 'sender', 'times', 'topic'])
    expect(blank(form, 'topic').getAttribute('aria-invalid')).toBe('true')
    expect(blank(form, 'topic').classList.contains('is-bad')).toBe(true)
    const problems = [...form.element.querySelectorAll<HTMLButtonElement>('.hc-mail-letter-problem')]
    expect(problems).toHaveLength(said.length)
    problems.find(p => p.textContent?.startsWith('Who you are writing to'))!.click()
    expect(document.activeElement).toBe(blank(form, 'recipient'))
    type(blank(form, 'recipient'), 'Maria')
    expect(blank(form, 'recipient').getAttribute('aria-invalid')).toBeNull()
  })

  it('every professional template fills to a message that renders, by typing into its blanks alone', async () => {
    for (const name of ['meeting-request', 'meeting-follow-up', 'status-update', 'introduction', 'thank-you']) {
      const template = await example(name)
      const form = mount(templateLetter(template, english))
      for (const [hole, declared] of Object.entries(template.holes)) {
        if (!declared.required) continue
        const node = blank(form, hole)
        if (node instanceof HTMLInputElement) { node.value = '2026-12-08'; node.dispatchEvent(new Event('input')); continue }
        type(node, declared.type === 'url' || declared.of === 'url' ? 'https://example.com/a' : `Some ${hole}`)
      }
      expect(form.problems(), name).toEqual([])
      expect(validateFill(template, form.fill()).ok, name).toBe(true)
    }
  })
})

describe('templateLetter: what an author writes stays words', () => {
  it('draws the author\'s words, entities and labels as text, never as markup', async () => {
    const template = await parsed({
      name: 'Hostile',
      subject: 'Hi {{who}}',
      holes: { who: { type: 'text', label: '<img src=x onerror=alert(1)>' }, items: { type: 'list', of: 'text' } },
      text: '{{who}}\n  {{items}}',
      html: '<p>&lt;script&gt;alert(1)&lt;/script&gt; {{who}}</p><ul>{{items}}</ul>',
    })
    const form = mount(templateLetter(template, english))
    expect(form.element.querySelector('script, img, iframe')).toBeNull()
    expect(form.element.querySelector('.hc-mail-letter-body')?.textContent).toContain('<script>alert(1)</script>')
    expect(blank(form, 'who').dataset['placeholder']).toBe('<img src=x onerror=alert(1)>')
    type(blank(form, 'who'), '<b>bold</b>')
    expect(form.element.querySelector('b')).toBeNull()
    expect(form.fill()).toEqual({ who: '<b>bold</b>' })
  })

  it('a template with no html is drawn from its text, a list alone on its line as lines', async () => {
    const template = await parsed({
      name: 'Plain', holes: { who: { type: 'text' }, items: { type: 'list', of: 'text' } },
      text: 'Hello {{who}},\n\nThe list:\n  {{items}}\n\nBye',
    })
    const form = mount(templateLetter(template, english))
    const body = form.element.querySelector('.hc-mail-letter-body')!
    expect(body.classList.contains('is-text')).toBe(true)
    expect(body.textContent).toContain('The list:')
    expect(blank(form, 'items').closest('.hc-mail-letter-item')?.classList.contains('is-lines')).toBe(true)
  })

  it('a hole the drawing never shows is still asked, after the letter', async () => {
    const template = await parsed({
      name: 'Split', holes: { who: { type: 'text' }, note: { type: 'text', label: 'A note' } },
      text: 'Hi {{who}} {{note}}', html: '<p>Hi {{who}}</p>',
    })
    const form = mount(templateLetter(template, english))
    expect(form.element.querySelector('.hc-mail-letter-more')?.textContent).toContain('A note')
    type(blank(form, 'note'), 'Later')
    expect(form.fill()).toEqual({ note: 'Later' })
  })
})

describe('templateLetter: read only, for choosing', () => {
  it('draws the same letter with nothing to type into or tab to', async () => {
    const form = mount(templateLetter(await example('status-update'), english, { readonly: true }))
    expect(form.element.classList.contains('is-readonly')).toBe(true)
    expect(form.element.querySelector('[contenteditable], [tabindex="0"], .hc-mail-letter-hint')).toBeNull()
    expect(blanks(form).length).toBeGreaterThan(3)
    expect(blanks(form).filter(node => node.tagName === 'SPAN').every(node => node.classList.contains('is-empty'))).toBe(true)
    expect(blanks(form).filter(node => node instanceof HTMLInputElement).every(node => (node as HTMLInputElement).disabled)).toBe(true)
    expect(form.fill()).toEqual({})
    expect(form.problems()).toEqual([])
  })
})
