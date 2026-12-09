// mail/template-letter.ts
//
// THE LETTER YOU FILL IN. A template drawn as the message it makes, with each
// hole a blank in its place among the words: click a blank and type, or Tab
// from one to the next (Shift+Tab back). Enter in a one-line blank goes on to
// the next; in a list it starts the next item, and Backspace in an empty item
// takes it away. A label is the blank's placeholder when it is short, and the
// line above the letter says the whole question for the blank in hand.
//
// ── DRAWN FROM THE STRICT READER'S TREE, NEVER FROM MARKUP ──────────────────
//
// The letter is built from `templateLayout`: the tree the strict reader
// compiled and checked (template.ts). Elements are made by tag name from that
// tree's admitted tags only, words go in through `textContent`, and nothing
// here parses markup. A link is drawn as link-coloured words that go nowhere,
// with a blank for its target when the sender picks it; the message that is
// sent is `renderTemplate`'s, never this drawing.
//
// ── THE SAME CONTRACT AS THE FORM ───────────────────────────────────────────
//
// It returns a `TemplateForm` (template-form.ts): `fill()` collects, and
// `validateFill` alone decides through `problems()`, so the composer takes
// either. A template that cannot be laid out is asked as the form.
// `readonly` draws the same letter with its blanks as placeholders, for
// choosing a template before using it.

import { MAIL_TEMPLATE_LIMITS, templateLayout, validateFill, type LayoutNode, type MailFill, type MailHole, type MailTemplate, type ScalarHoleType } from './template.js'
import { templateForm, type TemplateForm, type TemplateFormOptions, type TemplateFormProblem, type TemplateSay } from './template-form.js'

export interface TemplateLetterOptions extends TemplateFormOptions {
  /** Draw the letter with its blanks as placeholders, nothing to type into: the look of a template before it is chosen. */
  readonly readonly?: boolean
}

/** A text hole longer than this may hold more than one line. */
const LINE_MAX = 200
/** A label longer than this is too long to stand in its blank; its first words, or the hole's name, do. */
const PLACEHOLDER_MAX = 40
const WHOLE = new Set(['too-large', 'not-an-object', 'unreadable', 'too-many-values'])
const PROBLEM = /^([a-z][a-z0-9_-]{0,39})(?:\[(\d+)\])?: ([a-z-]+)$/
const SIG = /^[0-9a-f]{64}$/

const PROBLEM_WORDS: Readonly<Record<string, string>> = {
  required: 'This is needed.',
  'too-long': 'This is too long.',
  'too-many': 'There are too many items.',
  'control-characters': 'This has characters that cannot be sent.',
  'not-a-link': 'This is not a link that can be sent: http, https or mailto, with no password in it.',
  'not-a-number': 'This is not a number.',
  'not-a-date': 'This is not a date.',
  'not-a-signature': 'This is not a 64-character signature.',
  'too-large': 'Everything filled in together is too long.',
}

const interpolate = (text: string, params?: Readonly<Record<string, string>>): string =>
  params ? text.replace(/\{(\w+)\}/g, (whole, key: string) => (Object.hasOwn(params, key) ? params[key] as string : whole)) : text

/** The words that stand in an empty blank: the label when it is short, else its words before the first comma, "such as" or bracket, else the hole's name. */
export function blankPlaceholder(name: string, hole: Pick<MailHole, 'label'>): string {
  const label = (hole.label ?? '').trim()
  if (label && label.length <= PLACEHOLDER_MAX) return label
  const head = label.split(/,|\s+such as\b|\s*\(/i)[0]?.trim() ?? ''
  if (head && head.length <= PLACEHOLDER_MAX) return head
  return name.replace(/[_-]+/g, ' ').trim() || name
}

/** One blank that holds a value. */
interface Blank {
  readonly control: HTMLElement
  read(): string | number | undefined
}

/** Everything drawn for one hole: where focus goes, how it reads, where its problems show. */
interface Field {
  readonly name: string
  readonly hole: MailHole
  focus(): void
  read(): string | number | readonly (string | number)[] | undefined
  show(item: number | undefined, words: string | null): void
  /** What its mirrors show: the value as words, or empty. */
  shown(): string
}

const has = (template: MailTemplate, name: string): boolean => Object.hasOwn(template.holes, name)

export function templateLetter(template: MailTemplate, say: TemplateSay, options: TemplateLetterOptions = {}): TemplateForm {
  const layout = templateLayout(template)
  if (!layout) return templateForm(template, say, options)
  const editable = !options.readonly
  const life = new AbortController()
  const signal = life.signal
  let disposed = false

  const words = (key: string, fallback: string, params?: Readonly<Record<string, string>>): string => {
    try {
      const said = say(key, fallback, params)
      return typeof said === 'string' && said ? said : interpolate(fallback, params)
    } catch { return interpolate(fallback, params) }
  }
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag)
    if (className) node.className = className
    if (text !== undefined) node.textContent = text
    return node
  }
  const initial = (name: string): unknown => (options.initial && Object.hasOwn(options.initial, name) ? options.initial[name] : undefined)

  const fields = new Map<string, Field>()
  const mirrors = new Map<string, HTMLElement[]>()
  const order: Field[] = []

  const root = make('div', 'hc-mail-letter')
  if (!editable) root.classList.add('is-readonly')
  const hint = make('p', 'hc-mail-letter-hint')
  hint.setAttribute('aria-live', 'polite')
  hint.textContent = editable ? words('mail.template.letter-hint', 'Click a blank to fill it in, or press Tab to go from one to the next.') : ''
  const page = make('div', 'hc-mail-letter-page')
  const summary = make('ul', 'hc-mail-letter-problems')
  summary.hidden = true
  if (editable) root.append(hint)
  root.append(page)
  if (editable) root.append(summary)

  const paintMirrors = (name: string): void => {
    const field = fields.get(name)
    const value = field?.shown() ?? ''
    for (const mirror of mirrors.get(name) ?? []) {
      mirror.textContent = value || blankPlaceholder(name, template.holes[name] ?? {})
      mirror.classList.toggle('is-empty', !value)
    }
  }
  const changed = (name: string): void => {
    if (disposed) return
    paintMirrors(name)
    options.onChange?.()
  }
  const say_question = (name: string): void => {
    const hole = template.holes[name]
    if (!hole || !editable) return
    const question = hole.label ?? name
    hint.textContent = hole.required ? words('mail.template.required', '{label} (required)', { label: question }) : question
  }

  /** The next blank after `from` in the order they are drawn, or null at the last. */
  const blanksInOrder = (): HTMLElement[] => [...page.querySelectorAll<HTMLElement>('[data-blank]')]
  const focusNext = (from: HTMLElement): void => {
    const all = blanksInOrder()
    const next = all[all.indexOf(from) + 1]
    next?.focus()
  }

  /** A word-sized blank you type into. */
  const typedBlank = (name: string, type: ScalarHoleType, hole: MailHole, start: unknown, onEnter: (control: HTMLElement, event: KeyboardEvent) => void): Blank => {
    // A list's item is one line: Enter there starts the next item.
    const multiline = type === 'text' && hole.type === 'text' && (hole.max ?? MAIL_TEMPLATE_LIMITS.textDefault) > LINE_MAX
    const node = make('span', `hc-mail-blank is-${type}`)
    node.dataset['blank'] = name
    node.dataset['placeholder'] = blankPlaceholder(name, hole)
    const first = typeof start === 'string' || typeof start === 'number' ? String(start) : ''
    node.textContent = first
    node.classList.toggle('is-empty', !first)
    if (!editable) {
      node.textContent = ''
      node.classList.add('is-empty')
      return { control: node, read: () => undefined }
    }
    try { node.contentEditable = 'plaintext-only' } catch { node.contentEditable = 'true' }
    if (node.contentEditable !== 'plaintext-only') node.contentEditable = 'true'
    node.tabIndex = 0
    node.spellcheck = type === 'text'
    node.setAttribute('role', 'textbox')
    node.setAttribute('aria-label', hole.label ?? name)
    if (multiline) node.setAttribute('aria-multiline', 'true')
    if (type === 'number') node.setAttribute('inputmode', 'decimal')
    if (type === 'url') node.setAttribute('inputmode', 'url')
    node.addEventListener('input', () => {
      node.classList.toggle('is-empty', !node.textContent)
      node.classList.remove('is-bad')
      node.removeAttribute('aria-invalid')
      changed(name)
    }, { signal })
    node.addEventListener('keydown', event => {
      // Enter in a one-line blank (or Ctrl+Enter in a long one) moves on; it never writes a line break there.
      if (event.key !== 'Enter' || event.shiftKey || (multiline && !event.ctrlKey && !event.metaKey)) return
      event.preventDefault()
      onEnter(node, event)
    }, { signal })
    // A pasted page is its words alone, whatever the browser would carry with it.
    node.addEventListener('paste', event => {
      if (node.contentEditable === 'plaintext-only') return
      event.preventDefault()
      const text = event.clipboardData?.getData('text/plain') ?? ''
      const selection = window.getSelection()
      if (!selection?.rangeCount) return
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(document.createTextNode(multiline ? text : text.replace(/\s*\n\s*/g, ' ')))
      selection.collapseToEnd()
      node.dispatchEvent(new Event('input'))
    }, { signal })
    node.addEventListener('focus', () => say_question(name), { signal })
    const read = (): string | number | undefined => {
      const raw = (node.textContent ?? '').replace(/ /g, ' ')
      if (type === 'text') return raw.trim() === '' ? undefined : raw
      const value = raw.trim()
      if (value === '') return undefined
      if (type === 'number') { const n = Number(value); return Number.isFinite(n) ? n : value }
      if (type === 'resource') return value.toLowerCase()
      return value
    }
    return { control: node, read }
  }

  /** A date: a day and, if wanted, a time of that day here, sent as the instant it names. */
  const dateBlank = (name: string, hole: MailHole, start: unknown): Blank => {
    const wrap = make('span', 'hc-mail-blank is-date')
    const day = make('input')
    day.type = 'date'
    const time = make('input')
    time.type = 'time'
    day.dataset['blank'] = name
    time.dataset['blank'] = name
    day.setAttribute('aria-label', hole.label ?? name)
    time.setAttribute('aria-label', words('mail.template.time', 'Time (optional)'))
    const text = typeof start === 'string' ? start : ''
    day.value = text.slice(0, 10)
    if (text.length > 10) {
      const at = new Date(text)
      if (Number.isFinite(at.getTime())) {
        const pad = (n: number): string => String(n).padStart(2, '0')
        day.value = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
        time.value = `${pad(at.getHours())}:${pad(at.getMinutes())}`
      }
    }
    day.disabled = !editable
    time.disabled = !editable
    for (const input of [day, time]) {
      input.addEventListener('input', () => { day.removeAttribute('aria-invalid'); wrap.classList.remove('is-bad'); changed(name) }, { signal })
      input.addEventListener('focus', () => say_question(name), { signal })
    }
    wrap.append(day, time)
    return {
      control: day,
      read: () => {
        if (day.value === '') return time.value === '' ? undefined : time.value
        if (time.value === '') return day.value
        const at = new Date(`${day.value}T${time.value}`)
        return Number.isFinite(at.getTime()) ? at.toISOString() : `${day.value}T${time.value}`
      },
    }
  }

  /** The element a blank of this type is drawn as, and the control focus goes to. */
  const scalarBlank = (name: string, type: ScalarHoleType, hole: MailHole, start: unknown, onEnter: (control: HTMLElement, event: KeyboardEvent) => void): { element: HTMLElement; blank: Blank } => {
    if (type === 'date') {
      const blank = dateBlank(name, hole, start)
      return { element: blank.control.parentElement as HTMLElement, blank }
    }
    const blank = typedBlank(name, type, hole, start, onEnter)
    if (type !== 'resource' || !options.pickResource || !editable) return { element: blank.control, blank }
    const wrap = make('span', 'hc-mail-blank-group')
    const pick = make('button', 'hc-mail-do is-small', words('mail.template.pick', 'From the shelf'))
    pick.type = 'button'
    pick.tabIndex = -1
    pick.addEventListener('click', () => {
      void options.pickResource?.(name).then(sig => {
        if (disposed || typeof sig !== 'string' || !SIG.test(sig.trim().toLowerCase())) return
        blank.control.textContent = sig.trim().toLowerCase()
        blank.control.dispatchEvent(new Event('input'))
      }, () => undefined)
    }, { signal })
    wrap.append(blank.control, pick)
    return { element: wrap, blank }
  }

  const mark = (control: HTMLElement, text: string | null): void => {
    const target = control.closest('.hc-mail-blank') ?? control
    target.classList.toggle('is-bad', !!text)
    if (text) { control.setAttribute('aria-invalid', 'true'); control.title = text }
    else { control.removeAttribute('aria-invalid'); control.removeAttribute('title') }
  }

  /** A scalar hole's blank, made the first time it is met. */
  const scalarField = (name: string, hole: MailHole): { element: HTMLElement; field: Field } => {
    const { element, blank } = scalarBlank(name, hole.type as ScalarHoleType, hole, initial(name), control => focusNext(control))
    const field: Field = {
      name,
      hole,
      focus: () => blank.control.focus(),
      read: blank.read,
      show: (_item, text) => mark(blank.control, text),
      shown: () => { const value = blank.read(); return value === undefined ? '' : String(value) },
    }
    return { element, field }
  }

  /** A list hole: its items as list items, lines, or words with commas, by where it stands. */
  const listField = (name: string, hole: MailHole, shape: 'items' | 'lines' | 'inline'): { element: HTMLElement; field: Field } => {
    const of = (hole.of ?? 'text') as ScalarHoleType
    const max = hole.max ?? MAIL_TEMPLATE_LIMITS.listDefault
    const group = make('span', `hc-mail-letter-list is-${shape}`)
    if (shape === 'items') group.style.display = 'contents'
    group.setAttribute('role', 'group')
    group.setAttribute('aria-label', hole.label ?? name)
    type Item = { readonly element: HTMLElement; readonly blank: Blank }
    const items: Item[] = []
    const add = make('button', 'hc-mail-letter-add', '+')
    add.type = 'button'
    add.tabIndex = -1
    add.title = words('mail.template.add-item', 'Add')
    add.setAttribute('aria-label', words('mail.template.add-another', 'Add another to “{label}”', { label: blankPlaceholder(name, hole) }))
    const refresh = (): void => {
      items.forEach((item, n) => item.element.classList.toggle('is-first', n === 0))
      add.hidden = !editable || items.length >= max
    }
    const addItem = (start: unknown, after?: Item): Item | null => {
      if (items.length >= max) return null
      const element = make(shape === 'items' ? 'li' : 'span', `hc-mail-letter-item is-${shape}`)
      if (shape === 'lines') element.append(document.createTextNode('- '))
      const item = { element } as { element: HTMLElement; blank: Blank }
      const made = scalarBlank(name, of, hole, start, (control, event) => {
        event.preventDefault()
        const at = items.indexOf(item)
        if (item.blank.read() !== undefined && items.length < max) addItem(undefined, items[at])?.blank.control.focus()
        else focusNext(control)
      })
      item.blank = made.blank
      element.append(made.element)
      made.blank.control.addEventListener('keydown', event => {
        if (event.key !== 'Backspace' || items.length <= 1 || (made.blank.control.textContent ?? '') !== '') return
        event.preventDefault()
        const at = items.indexOf(item)
        items.splice(at, 1)
        element.remove()
        refresh()
        changed(name)
        const before = items[Math.max(0, at - 1)]?.blank.control
        if (before) {
          before.focus()
          const selection = window.getSelection()
          if (selection && before.isContentEditable) { selection.selectAllChildren(before); selection.collapseToEnd() }
        }
      }, { signal })
      const at = after ? items.indexOf(after) + 1 : items.length
      items.splice(at, 0, item)
      const next = items[at + 1]
      if (next) group.insertBefore(element, next.element)
      else group.insertBefore(element, add)
      refresh()
      return item
    }
    group.append(add)
    add.addEventListener('click', () => { addItem(undefined)?.blank.control.focus(); changed(name) }, { signal })
    const start = initial(name)
    if (Array.isArray(start) && start.length) for (const value of start.slice(0, max)) addItem(value)
    else addItem(undefined)
    const filled = (): Item[] => items.filter(item => item.blank.read() !== undefined)
    const field: Field = {
      name,
      hole,
      focus: () => items[0]?.blank.control.focus(),
      read: () => {
        const values = filled().map(item => item.blank.read()).filter((v): v is string | number => v !== undefined)
        return values.length ? values : undefined
      },
      show: (item, text) => {
        if (item === undefined) { for (const each of items) mark(each.blank.control, null); if (text && items[0]) mark(items[0].blank.control, text); return }
        const target = filled()[item]
        if (target) mark(target.blank.control, text)
      },
      shown: () => filled().map(item => String(item.blank.read())).join(', '),
    }
    return { element: group, field }
  }

  /** Where a hole is met: its blank the first time, a mirror after (which shows its value, and a click on it goes to the blank). */
  const holeAt = (name: string, resource: boolean, context: 'inline' | 'items' | 'lines'): Node => {
    if (resource) return make('span', 'hc-mail-letter-picture', words('mail.template.picture', '[picture: {label}]', { label: name }))
    if (!has(template, name)) return document.createTextNode('')
    const hole = template.holes[name] as MailHole
    if (fields.has(name)) {
      const mirror = make('span', 'hc-mail-letter-mirror')
      mirror.addEventListener('click', () => fields.get(name)?.focus(), { signal })
      mirrors.set(name, [...(mirrors.get(name) ?? []), mirror])
      queueMicrotask(() => paintMirrors(name))
      return mirror
    }
    const made = hole.type === 'list' ? listField(name, hole, context) : scalarField(name, hole)
    fields.set(name, made.field)
    order.push(made.field)
    return made.element
  }

  /** The html, element by admitted element. */
  const drawHtml = (nodes: readonly LayoutNode[], into: HTMLElement, parent: string): void => {
    for (const node of nodes) {
      if (node.k === 'text') { into.append(document.createTextNode(node.v)); continue }
      if (node.k === 'hole') {
        const hole = template.holes[node.name]
        const listHere = hole?.type === 'list' && (parent === 'ul' || parent === 'ol')
        into.append(holeAt(node.name, node.resource, listHere ? 'items' : 'inline'))
        continue
      }
      if (node.tag === 'a') {
        // Words in the colour of a link, going nowhere; the target the sender picks is a blank beside them.
        const words_ = make('span', 'hc-mail-letter-link')
        drawHtml(node.kids, words_, 'a')
        into.append(words_)
        if (node.hrefHole) into.append(document.createTextNode(' '), holeAt(node.hrefHole, false, 'inline'))
        continue
      }
      const element = document.createElement(node.tag)
      if (node.tag === 'ol' && node.start !== undefined) element.setAttribute('start', String(node.start))
      drawHtml(node.kids, element, node.tag)
      into.append(element)
    }
  }

  /** The plain body: its words as written, a list alone on its line drawn as lines. */
  const drawText = (nodes: readonly LayoutNode[], into: HTMLElement): void => {
    for (const node of nodes) {
      if (node.k === 'text') { into.append(document.createTextNode(node.v)); continue }
      if (node.k !== 'hole') continue
      const hole = template.holes[node.name]
      const lines = hole?.type === 'list' && node.line !== null && node.line !== undefined
      into.append(holeAt(node.name, node.resource, lines ? 'lines' : 'inline'))
    }
  }

  if (layout.subject.length) {
    const subject = make('p', 'hc-mail-letter-subject')
    subject.append(make('span', 'hc-mail-letter-subject-label', words('mail.subject', 'Subject')))
    const line = make('span', 'hc-mail-letter-subject-line')
    drawText(layout.subject, line)
    subject.append(line)
    page.append(subject)
  }
  const body = make('div', layout.html ? 'hc-mail-letter-body' : 'hc-mail-letter-body is-text')
  if (layout.html) drawHtml(layout.html, body, 'root')
  else drawText(layout.text, body)
  page.append(body)

  // A hole the drawing never shows (it is in the text body only, say) is still asked, after the letter.
  const rest = Object.entries(template.holes).filter(([name]) => !fields.has(name))
  if (rest.length) {
    const more = make('div', 'hc-mail-letter-more')
    more.append(make('p', 'hc-mail-letter-more-title', words('mail.template.letter-more', 'Also asked')))
    for (const [name, hole] of rest) {
      const row = make('p', 'hc-mail-letter-more-row')
      row.append(make('span', 'hc-mail-letter-more-label', hole.label ?? name), document.createTextNode(' '))
      row.append(holeAt(name, false, hole.type === 'list' ? 'lines' : 'inline'))
      more.append(row)
    }
    page.append(more)
  }
  for (const name of fields.keys()) paintMirrors(name)

  const fill = (): MailFill => {
    const out: Record<string, string | number | readonly (string | number)[]> = {}
    for (const field of order) {
      const value = field.read()
      if (value !== undefined) out[field.name] = value
    }
    return Object.freeze(out) as MailFill
  }

  const problems = (): readonly TemplateFormProblem[] => {
    for (const field of order) field.show(undefined, null)
    summary.replaceChildren()
    summary.hidden = true
    if (!editable) return []
    const checked = validateFill(template, fill())
    if (checked.ok) return []
    const out: TemplateFormProblem[] = []
    for (const problem of checked.problems) {
      const m = PROBLEM.exec(problem)
      const why = m ? (m[3] as string) : 'other'
      const said = words(`mail.template.problem.${Object.hasOwn(PROBLEM_WORDS, why) ? why : 'other'}`, PROBLEM_WORDS[why] ?? 'This could not be used.')
      const hole = m && !(m[1] === 'fill' && WHOLE.has(why)) ? (m[1] as string) : null
      const item = m?.[2] !== undefined ? Number(m[2]) : undefined
      const field = hole ? fields.get(hole) : undefined
      field?.show(item, said)
      // Each problem is said under the letter too, and pressing it goes to its blank.
      const line = make('li')
      if (field) {
        const go = make('button', 'hc-mail-letter-problem', `${blankPlaceholder(field.name, field.hole)}: ${said}`)
        go.type = 'button'
        go.addEventListener('click', () => field.focus(), { signal })
        line.append(go)
      } else line.textContent = said
      summary.append(line)
      out.push({ hole: field ? hole : null, ...(item !== undefined ? { item } : {}), why, words: said })
    }
    summary.hidden = !out.length
    return out
  }

  return {
    element: root,
    fill,
    problems,
    dispose: () => {
      if (disposed) return
      disposed = true
      life.abort()
      root.remove()
    },
  }
}
