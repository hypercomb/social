// interview/interview-chat.ts
//
// THE CHAT AN APP IS TALKED TO THROUGH (documentation/interview.md). One look
// and one way of working for every app: what was said, then what can be said
// next, ONE TO A LINE, then a box to type in. Everything the lines do can be
// typed as well.
//
// It knows no app. The host says what is asked and what a press does; this
// draws it, keeps the last question in sight, and hands over what is typed.
// It keeps nothing and sends nothing. Plain DOM and no imports, so an app in
// the hive imports it and a page carries it (scripts/business-card).

export interface InterviewLine {
  /** Whose words: the app's, or the person's. */
  readonly by: 'app' | 'you'
  readonly text: string
}

/** A line that is pressed. */
export interface InterviewPress {
  readonly label: string
  readonly press: () => void
  /** The one most people want here. */
  readonly main?: boolean
  /** A way past the question rather than an answer to it. */
  readonly quiet?: boolean
  /** What a plain "no" says here: the way back, or past. */
  readonly no?: boolean
  /** An answer that is on or off, and which it is. */
  readonly on?: boolean
  /** Said after the label, smaller. */
  readonly note?: string
}

export interface InterviewChatHost {
  /** What every class name here opens with; its styles are `interviewCss` of the same. */
  readonly mark: string
  readonly words: { readonly type: string; readonly send: string }
  /** What was typed. The box waits until this is done; `false` puts the words
   *  back in it, for what could not be taken yet. */
  readonly tell: (text: string) => void | false | Promise<void | false>
  /** What was said already, when the chat is drawn again. */
  readonly said?: InterviewLine[]
  /** What the app's own lines are marked with; `app` unless the host says so. */
  readonly appMark?: string
}

function make<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, name: string, text?: string): HTMLElementTagNameMap[Tag] {
  const node = document.createElement(tag)
  if (name) node.className = name
  if (text !== undefined) node.textContent = text
  return node
}

/** How long new lines stand before a press is one on them, in milliseconds. */
const SETTLE = 350

/** One line to press, as every chat draws it. */
export function interviewPress(mark: string, line: InterviewPress): HTMLButtonElement {
  const button = make('button', `${mark}-press`, line.label)
  button.type = 'button'
  if (line.main) button.dataset['main'] = ''
  if (line.quiet) button.dataset['quiet'] = ''
  if (line.on !== undefined) button.setAttribute('aria-pressed', String(line.on))
  if (line.note) button.append(' ', make('small', '', line.note))
  button.addEventListener('click', line.press)
  return button
}

export class InterviewChat {
  /** What was said, in order. The host may hold it and hand it back. */
  readonly said: InterviewLine[]
  readonly box: HTMLTextAreaElement
  #host: InterviewChatHost
  #offered: readonly (InterviewPress | string)[] = []
  /** When the lines were last drawn. */
  #offeredAt = 0
  /** The line a keyboard is on only because its own was gone. */
  #fell: Element | null = null
  /** The key whose press was held back, until it comes up. */
  #hushed = ''
  /** The line a key went down on and was let through. */
  #down: Element | null = null
  /** A finger or a mouse was the last thing on the lines, and no key since. */
  #pointed = false
  /** What was said that is drawn, a row each. */
  #drawn: InterviewLine[] = []
  #scroll: HTMLElement
  #log: HTMLElement
  #lines: HTMLElement
  #send: HTMLButtonElement
  #note: HTMLElement

  constructor(view: HTMLElement, host: InterviewChatHost) {
    const { mark, words } = host
    this.#host = host
    this.said = host.said ?? []
    this.#scroll = make('div', `${mark}-said`)
    this.#log = make('div', `${mark}-log`)
    this.#log.setAttribute('role', 'log')
    this.#log.setAttribute('aria-live', 'polite')
    this.#lines = make('div', `${mark}-lines`)
    // The second tap of a double tap is meant for the line that was there, not for the one that came in its place.
    this.#lines.addEventListener('click', event => {
      const line = (event.target as Element).closest('button')
      if (event.detail > 0 && event.timeStamp - this.#offeredAt < SETTLE && !line?.hasAttribute('aria-pressed')) event.stopPropagation()
    }, true)
    // A mouse or a finger on a line leaves no keyboard there. A key struck in the chat afterwards is the keyboard again.
    this.#lines.addEventListener('pointerdown', () => { this.#pointed = true }, true)
    for (const key of ['keydown', 'keyup'] as const) view.addEventListener(key, () => { this.#pointed = false }, true)
    // A key held down, or struck twice, is one press: on the line that was there, never on the one that came in its place.
    this.#lines.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      const line = (event.target as Element).closest('button')
      if (!event.repeat) {
        const early = event.timeStamp - this.#offeredAt < SETTLE && !line?.hasAttribute('aria-pressed')
        this.#hushed = early ? event.key : ''
        this.#down = early ? null : line
        if (early) event.preventDefault()
        return
      }
      event.preventDefault()
      if (line !== this.#down) this.#hushed = event.key
    }, true)
    // Where a browser presses on the key coming up, that is held back with it.
    this.#lines.addEventListener('keyup', event => {
      if (event.key !== this.#hushed) return
      this.#hushed = ''
      event.preventDefault()
    }, true)
    this.#scroll.append(this.#log, this.#lines)
    this.#note = make('div', `${mark}-told`)
    this.#note.hidden = true
    const tell = make('form', `${mark}-tell`)
    this.box = make('textarea', '')
    this.box.rows = 1
    this.box.placeholder = words.type
    this.box.setAttribute('aria-label', words.type)
    this.#send = make('button', '', words.send)
    this.#send.type = 'submit'
    tell.append(this.box, this.#send)
    view.append(this.#scroll, this.#note, tell)
    tell.addEventListener('submit', event => { event.preventDefault(); void this.#submit() })
    this.box.addEventListener('keydown', event => {
      if (event.key !== 'Escape') event.stopPropagation()
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void this.#submit() }
    })
  }

  get busy(): boolean { return this.#send.disabled }
  /** The lines on offer now, whoever offered them: what typed words may press. */
  get offered(): readonly (InterviewPress | string)[] { return this.#offered }

  app(text: string): void { this.said.push({ by: 'app', text }) }
  you(text: string): void { this.said.push({ by: 'you', text }) }

  /** What can be said next: a line for each, and plain words between them. A
   *  keyboard that was on a line stays: on the same words, else on the first.
   *  Put on the first, it is on the first of what is drawn next as well: the
   *  answers to a question come in over the way past it. A line pressed by
   *  a mouse or a finger carries nothing on: the next Enter is no press of a
   *  line nobody saw the keyboard on. `over`: what the app stands over the
   *  lines until the next are offered, something of its own to set an answer on. */
  offer(lines: readonly (InterviewPress | string)[], over: readonly HTMLElement[] = []): void {
    const words = (line: Element | null): string | undefined => line?.firstChild?.textContent ?? undefined
    const was = this.#lines.querySelector('button:focus'), on = was === this.#fell ? undefined : words(was), keyed = !!was && !this.#pointed
    this.#offered = lines
    this.#offeredAt = performance.now()
    this.#lines.replaceChildren(...over, ...lines.map(line => typeof line === 'string' ? make('p', '', line) : interviewPress(this.#host.mark, line)))
    if (!keyed) { this.#fell = null; return }
    const now = [...this.#lines.querySelectorAll('button')], same = now.find(one => words(one) === on)
    this.#fell = same ? null : now[0] ?? null
    ;(same ?? now[0])?.focus({ preventScroll: true })
  }

  /** What stands over the box: who reads what is typed, say. Nothing by default. */
  note(text: string, press?: InterviewPress): void {
    this.#note.hidden = !text
    this.#note.replaceChildren(...(text ? [make('p', '', text), ...(press ? [interviewPress(this.#host.mark, press)] : [])] : []))
  }

  /** Draw what was said, and only what is new of it: a screen reader reads out
   *  whatever is added here. `asking`: what was said last stands at the top of
   *  what is seen, with its answers under it; the lines do, where nothing was said. */
  paint(asking = true): void {
    const cut = this.said.length ? this.#drawn.indexOf(this.said[0]!) : this.#drawn.length
    this.#forget(0, cut < 0 ? this.#drawn.length : cut)
    const same = this.#drawn.findIndex((line, at) => line !== this.said[at])
    if (same >= 0) this.#forget(same, this.#drawn.length)
    for (const line of this.said.slice(this.#drawn.length)) {
      const row = make('p', '', line.text)
      row.dataset['by'] = line.by === 'app' ? this.#host.appMark ?? 'app' : 'you'
      this.#log.append(row)
      this.#drawn.push(line)
    }
    const last = this.#log.lastElementChild as HTMLElement | null
    if (asking) this.#scroll.scrollTop = last ? Math.max(0, last.offsetTop - 12) : 0   // measured inside the scrolling box: the answer comes to the top
  }

  #forget(from: number, to: number): void {
    for (const row of [...this.#log.children].slice(from, to)) row.remove()
    this.#drawn.splice(from, to - from)
  }

  async #submit(): Promise<void> {
    const text = this.box.value.trim()
    if (!text || this.busy) return
    this.#send.disabled = true
    this.box.value = ''
    try {
      if (await this.#host.tell(text) === false && !this.box.value) this.box.value = text
    } finally { this.#send.disabled = false }
  }
}

/** What a chat's styles are set in: values an app's own look already has. */
export interface InterviewLook {
  /** Words to read. */
  readonly loud: string
  /** Words beside them. */
  readonly plain: string
  /** The person's own words, and what most people want. */
  readonly accent: string
  readonly accentFill: string
  readonly accentInk: string
  /** The rule under a line. */
  readonly rule: string
  /** The box's ground. */
  readonly sunk: string
  /** The app's voice, the person's, and a line that is pressed; the font shorthand. */
  readonly voice: string
  readonly you: string
  readonly press: string
  readonly note: string
  readonly box: string
  readonly send: string
  readonly boxRadius: string
  readonly sendRadius: string
  /** How wide the words run on a wide screen. */
  readonly column: string
}

/** The chat's styles: for a host's `mark`, inside `under` (a selector). */
export const interviewCss = (under: string, mark: string, look: InterviewLook): string => {
  const at = `${under} .${mark}`
  return `
${at}-said{position:relative;flex:1 1 auto;min-height:0;overflow:hidden auto;overscroll-behavior:auto contain;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,${look.plain} 45%,transparent) transparent;scrollbar-gutter:stable both-edges;padding:1rem}
${at}-log,${at}-said>.${mark}-lines{width:100%;max-width:${look.column};margin-inline:auto}
${at}-log p{margin:0 0 .75rem;font:${look.voice};color:${look.loud};overflow-wrap:anywhere;white-space:pre-line}
${at}-log p[data-by="you"]{font:${look.you};color:${look.accent};text-align:end}
${at}-lines{display:flex;flex-direction:column}
${at}-lines p{margin:.75rem 0;font:${look.voice};color:${look.plain};text-wrap:pretty}
${at}-press{appearance:none;display:block;width:100%;min-height:2.875rem;margin:0;padding:.75rem 0;border:0;border-bottom:.0625rem solid ${look.rule};border-radius:0;background:none;font:${look.press};color:${look.loud};text-align:start;overflow-wrap:anywhere;cursor:pointer;touch-action:manipulation}
${at}-press small{font:${look.note};color:${look.plain}}
${at}-press[data-main]{font-weight:600;color:${look.accent}}
${at}-press[data-quiet]{color:${look.plain}}
${at}-press[aria-pressed]{display:flex;align-items:baseline;gap:.5rem}
${at}-press[aria-pressed]::after{content:"";flex:none;align-self:center;width:.625rem;height:1.125rem;margin-inline:auto .375rem;border:solid transparent;border-width:0 .15rem .15rem 0;transform:rotate(45deg)}
${at}-press[aria-pressed="true"]{color:${look.accent}}
${at}-press[aria-pressed="true"]::after{border-color:currentColor}
@media (hover:hover){${at}-press:hover{border-bottom-color:currentColor}}
${at}-press:disabled{opacity:.45}
${at}-told{flex:none;width:100%;max-width:calc(${look.column} + 2rem);margin-inline:auto;padding:0 1rem}
${at}-told p{margin:.5rem 0 0;font:${look.note};color:${look.plain}}
${at}-told .${mark}-press{min-height:2.75rem;border-bottom:0;font:${look.note}}
${at}-tell{flex:none;display:flex;align-items:flex-end;gap:.5rem;width:100%;max-width:calc(${look.column} + 2rem);margin:0 auto;padding:.5rem 1rem .75rem;border-top:.0625rem solid ${look.rule}}
${at}-tell textarea{flex:1 1 auto;width:auto;min-width:0;min-height:3rem;max-height:9rem;margin:0;padding:.75rem 1rem;border:0;border-radius:${look.boxRadius};resize:none;background:${look.sunk};color:${look.loud};font:${look.box}}
${at}-tell button{appearance:none;flex:none;min-height:3rem;padding:0 1rem;border:0;border-radius:${look.sendRadius};background:${look.accentFill};color:${look.accentInk};font:${look.send};cursor:pointer}
${at}-tell button:disabled{opacity:.45}
`
}
