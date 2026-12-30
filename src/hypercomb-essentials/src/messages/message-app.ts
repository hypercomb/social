// messages/message-app.ts
//
// PRIVATE MESSAGES AS A PERSON MEETS THEM: two words at the top, Chat and
// Messages, and what each opens. Chat is the one every app has
// (message-chat.ts). Messages is what was said: the conversations, one of them
// open, and a line to write on.
//
// On a phone it is one thing at a time, and a finger drawn across an open
// conversation goes to the one beside it. Where there is room the
// conversations stand beside the one that is open.
//
// WHAT FINISHES SOMETHING is one row at the very bottom, as wide as the page.
//
// Every word somebody else wrote is put in as text, never as markup, and a
// link in it is only its letters. Plain DOM: it knows no hive, and is handed
// what it needs. Nothing registers here.

import type { InterviewLine } from '../interview/interview-chat.js'
import type { InterviewReader } from '../interview/interview-read.js'
import { MESSAGE_LIMITS, cleanWords } from './message-document.js'
import { MessageChat, failedWords, hostWords, stands, threadName, type ChatPost } from './message-chat.js'
import type { MessageContact, MessagePost, MessageThread, WriteTo } from './message-post.js'
import { say, sayCount } from './message-words.js'

export type AppPost = ChatPost & Pick<MessagePost, 'thread' | 'threadWith' | 'earlier'>

export interface MessageAppHost {
  readonly post: AppPost
  follow(typed: string): Promise<string>
  reader(): InterviewReader | null
  close(): void
  /** The address this is, where it is messages' own; '' in a hive. */
  readonly address?: string
  readonly locale: string
}

type Tab = 'chat' | 'messages'
/** What the Messages side shows: the conversations alone, the people to write to, or one conversation. */
type Place = { readonly at: 'list' } | { readonly at: 'people' } | { readonly at: 'thread'; readonly id: string; readonly to: WriteTo }

const make = <Tag extends keyof HTMLElementTagNameMap>(tag: Tag, name = '', text?: string): HTMLElementTagNameMap[Tag] => {
  const node = document.createElement(tag)
  if (name) node.className = name
  if (text !== undefined) node.textContent = text
  return node
}
const press = (name: string, text: string, act: () => void): HTMLButtonElement => {
  const button = make('button', name, text)
  button.type = 'button'
  button.addEventListener('click', act)
  return button
}

/** How far a finger goes across before it was meant. */
const SWIPE = 64

export class MessageApp {
  readonly element = make('div', 'hc-msg')
  readonly #host: MessageAppHost
  readonly #tabs: Record<Tab, HTMLButtonElement>
  readonly #chatView = make('section', 'hc-msg-chatview')
  readonly #side = make('section', 'hc-msg-messages')
  readonly #list = make('div', 'hc-msg-list')
  readonly #open = make('div', 'hc-msg-open')
  readonly #said: InterviewLine[] = []
  readonly #chat: MessageChat
  #tab: Tab = 'chat'
  #place: Place = { at: 'list' }
  /** What is being written, by whom it is for: kept while the page is open, and nowhere else. */
  readonly #drafts = new Map<string, string>()
  #stands: ReturnType<typeof stands>
  /** What the open side was last drawn from: the same again is not drawn again. */
  #drawn = ''
  #busy = false

  constructor(host: MessageAppHost) {
    this.#host = host
    this.#stands = stands(host.post.lacks)
    const head = make('header', 'hc-msg-head')
    const tabs = make('div', 'hc-msg-tabs')
    tabs.setAttribute('role', 'tablist')
    const tab = (name: Tab): HTMLButtonElement => {
      const button = press('hc-msg-tab', say(`messages.tab.${name}`), () => this.#go(name))
      button.setAttribute('role', 'tab')
      tabs.append(button)
      return button
    }
    this.#tabs = { chat: tab('chat'), messages: tab('messages') }
    head.append(press('hc-msg-back', say('messages.close'), () => { if (!this.back()) host.close() }), tabs)
    this.#side.append(this.#list, this.#open)
    this.element.append(head, this.#chatView, this.#side)
    this.#chat = new MessageChat(this.#chatView, {
      post: host.post, said: this.#said, reader: host.reader, follow: host.follow,
      show: thread => this.show(thread), changed: () => this.draw(),
      ...(host.address ? { address: host.address } : {}),
    })
    this.#swipes()
    this.#go('chat', false)
  }

  /** The conversation on screen; '' for none. */
  get showing(): string { return this.#tab === 'messages' && this.#place.at === 'thread' ? this.#place.id : '' }

  // ── going about ──────────────────────────────────────────────────────────

  #go(tab: Tab, focus = true): void {
    this.#tab = tab
    this.element.dataset['tab'] = tab
    for (const name of ['chat', 'messages'] as const) this.#tabs[name].setAttribute('aria-selected', String(name === tab))
    this.#chatView.hidden = tab !== 'chat'
    this.#side.hidden = tab !== 'messages'
    this.draw()
    if (focus && tab === 'chat' && matchMedia('(hover:hover)').matches) this.#chat.box.focus()
  }

  show(thread: string): void {
    this.#at({ at: 'thread', id: thread, to: { thread } })
    this.#go('messages')
  }

  #at(place: Place): void {
    this.#place = place
    this.#drawn = ''
    this.draw()
  }

  /** One step back inside the app; false where there is none. */
  back(): boolean {
    if (this.#tab !== 'messages' || this.#place.at === 'list') return false
    this.#at({ at: 'list' })
    return true
  }

  /** Draw what there is now. A line being written, and the place read to, stay. */
  draw(): void {
    const { post } = this.#host
    if (this.#stands !== stands(post.lacks)) {
      this.#stands = stands(post.lacks)
      this.#drawn = ''
      this.#chat.refresh()
    }
    const threads = post.threads()
    const unread = threads.reduce((sum, one) => sum + one.unread, 0)
    this.#tabs.messages.dataset['unread'] = unread ? String(unread) : ''
    this.#tabs.messages.setAttribute('aria-label', [say('messages.tab.messages'), unread ? sayCount('messages.new', unread) : ''].filter(Boolean).join(', '))
    if (this.#tab !== 'messages') return
    // What was said can be read whatever stands in the way of writing more.
    const start = !!this.#stands && !threads.length
    this.#side.dataset['at'] = start ? 'start' : this.#place.at
    if (start) { this.#drawStart(); return }
    this.#drawList(threads)
    if (this.#place.at === 'thread') this.#drawThread(this.#place)
    else if (this.#place.at === 'people') this.#drawPeople()
    else { this.#drawn = ''; this.#open.replaceChildren() }
  }

  /** Whether the open side has something else to show than it does. */
  #new(what: unknown): boolean {
    const now = JSON.stringify(what)
    if (now === this.#drawn) return false
    this.#drawn = now
    return true
  }

  // ── before the first message ─────────────────────────────────────────────

  #drawStart(): void {
    const { post } = this.#host
    if (!this.#new(['start', post.lacks, post.own?.host])) return
    this.#list.replaceChildren()
    if (post.lacks === 'wait') { this.#open.replaceChildren(); return }
    const page = make('div', 'hc-msg-page')
    if (post.lacks === 'host') {
      page.append(make('p', 'hc-msg-words', hostWords(this.#host.address)))
      this.#open.replaceChildren(page, this.#finish(say('messages.lacks.again'), async () => { await post.gather(); this.#drawn = ''; this.draw(); return '' }))
      return
    }
    const known = post.lacks === 'device' ? post.card!.name : ''
    const name = make('input', 'hc-msg-field')
    name.maxLength = MESSAGE_LIMITS.name
    name.value = known
    name.placeholder = say('messages.start.name')
    name.setAttribute('aria-label', say('messages.start.name'))
    page.append(
      make('p', 'hc-msg-ask', known ? say('messages.lacks.device') : say('messages.start')), ...(known ? [] : [name]),
      make('p', 'hc-msg-words', say('messages.start.words', { host: post.own?.host ?? '' })))
    const go = this.#finish(known ? say('messages.lacks.device.go') : say('messages.start.go'), async () => {
      if (!name.value.trim()) { name.focus(); return say('messages.start') }
      const done = await post.take(name.value)
      this.draw()
      return done.ok ? '' : failedWords(done)
    })
    name.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); go.querySelector('button')?.click() } })
    this.#open.replaceChildren(page, go)
  }

  /** The row at the foot that finishes something, and over it what went wrong. */
  #finish(label: string, act: () => Promise<string>): HTMLElement {
    const row = make('div', 'hc-msg-finish'), told = make('p', 'hc-msg-told')
    told.setAttribute('role', 'status')
    const button = press('hc-msg-go', label, () => {
      if (button.disabled) return
      button.disabled = true
      void act().then(words => { told.textContent = words }).catch(() => { told.textContent = say('messages.failed.plain') }).finally(() => { button.disabled = false })
    })
    row.append(told, button)
    return row
  }

  // ── the conversations ────────────────────────────────────────────────────

  #when(at: number): string {
    const then = new Date(at), now = new Date()
    return then.toDateString() === now.toDateString()
      ? then.toLocaleTimeString(this.#host.locale, { hour: 'numeric', minute: '2-digit' })
      : then.toLocaleDateString(this.#host.locale, { day: 'numeric', month: 'short', ...(then.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
  }

  #drawList(threads: readonly MessageThread[]): void {
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.['thread']
    const rows = threads.map(thread => {
      const last = thread.lines.at(-1)
      const row = press('hc-msg-row', '', () => this.#at({ at: 'thread', id: thread.id, to: { thread: thread.id } }))
      row.dataset['thread'] = thread.id
      if (thread.unread) row.dataset['unread'] = ''
      if (this.showing === thread.id) row.setAttribute('aria-current', 'true')
      const top = make('span', 'hc-msg-row-top')
      top.append(make('b', '', threadName(thread)), make('small', '', last ? this.#when(last.at) : ''))
      row.append(top, make('span', 'hc-msg-row-last', last ? (last.mine ? `${say('messages.you')}: ${last.words}` : last.words).replace(/\s+/g, ' ').slice(0, 160) : ''))
      if (thread.unread) row.append(make('span', 'hc-msg-hidden', sayCount('messages.new', thread.unread)))
      return row
    })
    const scroll = make('div', 'hc-msg-rows')
    const top = this.#list.querySelector('.hc-msg-rows')?.scrollTop ?? 0
    scroll.append(...(rows.length ? rows : [make('p', 'hc-msg-words', say('messages.none'))]))
    const foot = make('div', 'hc-msg-finish')
    foot.append(press(threads.length ? 'hc-msg-go is-quiet' : 'hc-msg-go', say('messages.option.write'), () => this.#at({ at: 'people' })))
    this.#list.replaceChildren(scroll, foot)
    scroll.scrollTop = top
    if (focused) rows.find(row => row.dataset['thread'] === focused)?.focus({ preventScroll: true })
  }

  #drawPeople(): void {
    const { post } = this.#host
    if (!this.#new(['people', post.contacts])) return
    const page = make('div', 'hc-msg-page')
    page.append(make('p', 'hc-msg-ask', post.contacts.length ? say('messages.who') : say('messages.who.none')))
    for (const one of post.contacts) page.append(this.#personRow(one))
    const domain = make('input', 'hc-msg-field')
    domain.placeholder = say('messages.follow.placeholder')
    domain.inputMode = 'url'; domain.autocapitalize = 'off'; domain.spellcheck = false
    domain.setAttribute('aria-label', say('messages.option.follow'))
    page.append(make('p', 'hc-msg-ask', say('messages.option.follow')), domain)
    const foot = this.#finish(say('messages.follow.go'), async () => {
      const host = await this.#host.follow(domain.value)
      if (!host) return say('messages.follow.bad')
      await post.gather()
      if (this.#place.at !== 'people') return ''
      this.draw()
      const there = post.contacts.filter(one => one.host === host)
      const told = there.length ? say('messages.follow.done', { host, names: there.map(one => one.name).join(', ') }) : say('messages.follow.quiet', { host })
      // Drawn again, the row that was pressed is gone: it is said on the one that took its place.
      const line = this.#open.querySelector('.hc-msg-told')
      if (line) line.textContent = told
      return told
    })
    domain.addEventListener('keydown', event => { if (event.key !== 'Escape') event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); foot.querySelector('button')?.click() } })
    this.#open.replaceChildren(page, foot)
  }

  #personRow(one: MessageContact): HTMLElement {
    const row = press('hc-msg-row', '', () => {
      const id = this.#host.post.threadWith(one.key)
      this.#at({ at: 'thread', id, to: { people: [one.key] } })
    })
    row.append(make('b', '', one.name), make('span', 'hc-msg-row-last', one.named ? one.host : say('messages.person.on', { host: one.host })))
    return row
  }

  // ── one conversation ─────────────────────────────────────────────────────

  #drawThread(place: Extract<Place, { at: 'thread' }>): void {
    const { post } = this.#host
    const thread = post.thread(place.id)
    const person = post.contacts.find(one => post.threadWith(one.key) === place.id)
    if (!thread && !person) { this.#at({ at: 'list' }); return }
    const name = thread ? threadName(thread) : person!.name
    const people = thread?.people ?? [{ ...person!, followed: true }]
    if (thread?.unread) void post.seen(place.id).then(() => this.draw())
    if (!this.#new(['thread', place.id, name, people, thread?.lines, thread?.earlier])) return

    const same = this.#open.dataset['thread'] === place.id
    const was = this.#open.querySelector<HTMLElement>('.hc-msg-lines')
    // Read to the end, it stays at the end; read back, it stays where it was.
    const end = !same || !was || was.scrollHeight - was.scrollTop - was.clientHeight < 48
    const from = was ? was.scrollHeight - was.scrollTop : 0
    this.#open.dataset['thread'] = place.id

    const title = make('div', 'hc-msg-title')
    title.append(make('h2', '', name), make('small', '', people.map(one => thread?.title ? one.name || one.host : one.host).join(', ')))
    const lines = make('div', 'hc-msg-lines')
    lines.setAttribute('role', 'log')
    lines.tabIndex = 0
    lines.setAttribute('aria-label', name)
    if (thread?.earlier) lines.append(press('hc-msg-line', say('messages.earlier'), () => { void post.earlier(place.id).then(() => this.draw()) }))
    let day = '', by = ''
    for (const line of thread?.lines ?? []) {
      const on = new Date(line.at).toLocaleDateString(this.#host.locale, { weekday: 'long', day: 'numeric', month: 'long' })
      if (on !== day) { lines.append(make('p', 'hc-msg-day', on)); day = on; by = '' }
      const row = make('div', 'hc-msg-said')
      if (line.mine) row.dataset['mine'] = ''
      if (by !== line.by) {
        const who = line.mine ? say('messages.you') : people.find(one => one.key === line.by)
        const top = make('div', 'hc-msg-by')
        top.append(make('b', '', typeof who === 'string' ? who : who?.name || who?.host || ''), make('time', '', this.#when(line.at)))
        row.append(top)
        by = line.by
      }
      const words = make('p', '', line.words)
      words.dir = 'auto'
      row.append(words)
      lines.append(row)
    }
    const strangers = people.filter(one => !one.followed)
    for (const one of strangers) {
      lines.append(make('p', 'hc-msg-words', say('messages.unfollowed', { host: one.host })))
      lines.append(press('hc-msg-line', say('messages.unfollowed.go', { host: one.host }), () => { void this.#host.follow(one.host).then(async () => { await post.gather(); this.draw() }) }))
    }
    const own = post.own?.host
    if (own && !strangers.length && !(thread?.lines ?? []).some(line => !line.mine)) lines.append(make('p', 'hc-msg-words', say('messages.waiting', { name, host: own })))

    if (same && was) was.replaceWith(lines)
    else this.#open.replaceChildren(title, lines, this.#writing(place))
    this.#open.querySelector('.hc-msg-title')?.replaceWith(title)
    lines.scrollTop = end ? lines.scrollHeight : lines.scrollHeight - from
  }

  #writing(place: Extract<Place, { at: 'thread' }>): HTMLElement {
    const box = make('textarea', 'hc-msg-field')
    box.rows = 1
    box.dir = 'auto'
    box.placeholder = say('messages.write')
    box.setAttribute('aria-label', say('messages.write'))
    box.value = this.#drafts.get(place.id) ?? ''
    const foot = this.#finish(say('messages.send'), async () => {
      const words = box.value
      if (!cleanWords(words)) { box.focus(); return '' }
      if (this.#busy) return ''
      this.#busy = true
      box.readOnly = true
      try {
        const done = await this.#host.post.send(place.to, words)
        if (!done.ok) return failedWords(done)
        this.#drafts.delete(place.id)
        box.value = ''
        grow()
        this.#open.querySelector('.hc-msg-lines')?.scrollTo({ top: 1e9 })
        this.draw()
        return ''
      } finally { this.#busy = false; box.readOnly = false; if (this.showing === place.id) box.focus({ preventScroll: true }) }
    })
    const go = foot.querySelector('button')!
    const grow = (): void => {
      go.classList.toggle('is-quiet', !cleanWords(box.value))
      box.style.height = 'auto'
      box.style.height = `${Math.min(box.scrollHeight, 200)}px`
    }
    box.addEventListener('input', () => { this.#drafts.set(place.id, box.value); grow() })
    box.addEventListener('keydown', event => {
      if (event.key !== 'Escape') event.stopPropagation()
      // A finger's keyboard has no other way to begin a new line.
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !matchMedia('(pointer:coarse)').matches) { event.preventDefault(); go.click() }
    })
    foot.prepend(box)
    queueMicrotask(grow)
    return foot
  }

  /** A finger across an open conversation: the one beside it. */
  #swipes(): void {
    let from: { x: number; y: number } | null = null
    this.#open.addEventListener('touchstart', event => {
      const touch = event.touches[0]
      from = event.touches.length === 1 && touch && !(event.target as Element).closest('textarea,input') ? { x: touch.clientX, y: touch.clientY } : null
    }, { passive: true })
    this.#open.addEventListener('touchend', event => {
      const touch = event.changedTouches[0]
      if (!from || !touch || this.#place.at !== 'thread') return
      const across = touch.clientX - from.x, down = touch.clientY - from.y
      from = null
      if (Math.abs(across) < SWIPE || Math.abs(across) < Math.abs(down) * 2) return
      const threads = this.#host.post.threads(), here = threads.findIndex(one => one.id === this.showing)
      const on = getComputedStyle(this.element).direction === 'rtl' ? across > 0 : across < 0
      const next = here < 0 ? undefined : threads[here + (on ? 1 : -1)]
      if (next) this.#at({ at: 'thread', id: next.id, to: { thread: next.id } })
    }, { passive: true })
  }
}
