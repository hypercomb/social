// messages/message-chat.ts
//
// THE CHAT PRIVATE MESSAGES ARE TALKED TO THROUGH: the shared one every app has
// (interview/interview-chat.ts, documentation/interview.md), with what
// messages can do. Five common things, then all of them, one to a line, and
// every line may be typed instead: "tell Ana I am late" is the whole of it.
//
// NOTHING IS SENT ON A GUESS. Words for somebody are shown back, with who they
// are for, and wait for a press or a plain yes.
//
// A MODEL MAY HELP, AND SEES NO CONVERSATION. It is off until switched on. It
// is asked only about what was typed here and could not be placed, never what
// was typed as the words of a message, and it is told what can be done and
// nothing about anybody (interview/interview-read.ts).

import { InterviewChat, type InterviewLine, type InterviewPress } from '../interview/interview-chat.js'
import { commonOptions, foldWords, optionSaid, sameWords, type InterviewOption } from '../interview/interview-options.js'
import type { InterviewReader } from '../interview/interview-read.js'
import type { Lacks, MessageContact, MessagePost, MessageThread, WriteOutcome, WriteTo } from './message-post.js'
import { say, sayWays } from './message-words.js'

export type ChatPost = Pick<MessagePost, 'own' | 'card' | 'lacks' | 'contacts' | 'reads' | 'threads' | 'threadWith' | 'send' | 'take' | 'stop' | 'seen' | 'letRead' | 'gather'>

export interface MessageChatHost {
  readonly post: ChatPost
  /** What was said already, when the chat is drawn again. */
  readonly said: InterviewLine[]
  /** Begin following a domain; its name as a host, or '' where it is none. */
  follow(typed: string): Promise<string>
  /** The address this is, where it is messages' own and a device arrives with nothing named; '' in a hive. */
  readonly address?: string
  /** Show a conversation. */
  show(thread: string): void
  /** Something here changed what the rest of the app shows. */
  changed(): void
  /** The model connected in this hive; null where there is none. */
  reader(): InterviewReader | null
}

export const CHAT_MARK = 'hc-msg-chat'

interface Option extends InterviewOption { readonly run: (rest: string) => void | Promise<void> }
/** What the next typed words are for. */
interface Asking {
  /** Whatever is typed is a message: "no" is one too. */
  readonly words?: true
  take(text: string): void | Promise<void>
}

/** The most people or conversations offered at once: the rest are typed by name. */
const MOST = 8

/** What has to be put right before anything else can be done here; '' for nothing. A host of one's own that
 *  does not answer stops no reading, so it is not one: what is written then says so itself. */
export const stands = (lacks: Lacks): 'wait' | 'host' | 'card' | 'device' | '' => lacks === 'unread' ? '' : lacks

/** What to say where no host is named: in a hive, name one; at messages' own address, let this device in. */
export const hostWords = (address = ''): string => address ? say('messages.lacks.address', { address }) : say('messages.lacks.host')

/** What a thread is called: a group's title, else who is in it. */
export const threadName = (thread: Pick<MessageThread, 'title' | 'people'>): string =>
  thread.title || thread.people.map(one => one.name || one.host).join(', ')

/** Why something was not sent, for a person to act on. */
export function failedWords(outcome: Extract<WriteOutcome, { ok: false }>): string {
  switch (outcome.why) {
    case 'host': return say('messages.lacks.host')
    case 'off': return say('messages.failed.off')
    case 'empty': return say('messages.write')
    case 'refused': return outcome.reason ? say('messages.failed.refused', { reason: outcome.reason }) : say('messages.failed.plain')
    default: return say(`messages.failed.${outcome.why}`)
  }
}

const KNOWN: Readonly<Record<string, string>> = { openrouter: 'OpenRouter', openai: 'OpenAI', anthropic: 'Anthropic' }
/** Who reads, as people know them; '' where nobody can be named, and then nothing is read. */
export const readerName = (reader: InterviewReader | null): string => {
  const of = reader?.of ?? ''
  if (of === 'local' || of === 'elsewhere') return say(`messages.reads.${of}`)
  return KNOWN[of] ?? of.charAt(0).toUpperCase() + of.slice(1)
}

export class MessageChat {
  readonly #chat: InterviewChat
  readonly #host: MessageChatHost
  #asking: Asking | null = null
  /** Counts what was gone on to: an answer that comes back late to something left is let go. */
  #turn = 0

  constructor(view: HTMLElement, host: MessageChatHost) {
    this.#host = host
    this.#chat = new InterviewChat(view, {
      mark: CHAT_MARK, words: { type: say('messages.type'), send: say('messages.send') }, said: host.said, tell: text => this.#tell(text),
    })
    this.home()
  }

  get box(): HTMLTextAreaElement { return this.#chat.box }

  get #post(): ChatPost { return this.#host.post }

  // ── what can be done ─────────────────────────────────────────────────────

  #options(): Option[] {
    const reader = readerName(this.#host.reader())
    const option = (name: 'write' | 'news' | 'open' | 'group' | 'follow' | 'people' | 'name' | 'private', common: boolean, means: string, run: Option['run']): Option =>
      ({ name, label: say(`messages.option.${name}`), ways: sayWays(`messages.option.${name}.ways`), common, means, run })
    return [
      option('write', true, 'write a private message to a person', rest => this.#write(rest)),
      option('news', true, 'read messages that have come in', () => this.#news()),
      option('open', true, 'open a conversation there already is', rest => this.#open(rest)),
      option('group', true, 'begin a conversation with several people', () => this.#group()),
      option('follow', true, 'add a person by the domain of their host', rest => this.#follow(rest)),
      option('people', false, 'list the people who can be written to', () => this.#people()),
      option('name', false, 'change the name other people see', rest => this.#name(rest)),
      { name: 'stop', label: say('messages.option.stop'), means: 'no longer be found by people who want to write', run: () => this.#stop() },
      option('private', false, 'say who can read messages', () => this.#private()),
      ...(reader ? [{
        name: 'reads', label: say(this.#post.reads ? 'messages.option.reads.stop' : 'messages.option.reads'), means: 'switch the reading of typed words by AI on or off',
        run: () => this.#reads(!this.#post.reads),
      }] : []),
    ]
  }

  /** What to begin with, or what is in the way of it. */
  home(said = ''): void {
    this.#leave()
    if (said) this.#chat.app(said)
    const lacks = stands(this.#post.lacks)
    if (lacks === 'wait') { this.#offer([]); return }
    if (lacks === 'host') {
      if (!said) this.#chat.app(hostWords(this.#host.address))
      this.#offer([{ label: say('messages.lacks.again'), main: true, press: () => { void this.#again() } }])
      return
    }
    if (lacks === 'device') {
      this.#chat.app(say('messages.lacks.device'))
      this.#offer([{ label: say('messages.lacks.device.go'), main: true, press: () => { void this.#take(this.#post.card!.name) } }])
      return
    }
    if (lacks === 'card') { this.#askName(); return }
    if (!said && !this.#chat.said.length) this.#chat.app(say('messages.chat.hello'))
    this.#offer([...commonOptions(this.#options()).map(one => this.#line(one)), { label: say('messages.chat.more'), quiet: true, press: () => this.#all() }])
  }

  /** What stood in the way is another thing now, or nothing. */
  refresh(): void { this.home() }

  #line(option: Option): InterviewPress {
    return { label: option.label, press: () => { this.#chat.you(option.label); this.#leave(); void option.run('') } }
  }

  #all(): void { this.#offer(this.#options().map(one => this.#line(one))) }

  #leave(): void { this.#asking = null; this.#turn++ }

  #offer(lines: readonly InterviewPress[]): void {
    this.#chat.offer(lines)
    this.#chat.paint()
    this.#note()
  }

  /** Who reads what is typed, while anybody does. */
  #note(): void {
    const who = this.#post.reads ? readerName(this.#host.reader()) : ''
    if (who) this.#chat.note(say('messages.reads.note', { who }), { label: say('messages.reads.stop'), press: () => { void this.#reads(false) } })
    else this.#chat.note('')
  }

  #ask(question: string, asking: Asking, lines: readonly InterviewPress[] = []): void {
    this.#leave()
    this.#asking = asking
    this.#chat.app(question)
    // Where the question is what stands in the way, there is nothing to go back to.
    this.#offer(stands(this.#post.lacks) ? lines : [...lines, this.#notNow()])
  }

  #notNow(): InterviewPress {
    return { label: say('messages.not.now'), quiet: true, no: true, press: () => this.home() }
  }

  // ── what is typed ────────────────────────────────────────────────────────

  async #tell(text: string): Promise<void | false> {
    const lines = this.#chat.offered.filter((line): line is InterviewPress => typeof line !== 'string')
    const line = lines.find(one => sameWords(one.label, text))
      ?? (this.#asking?.words ? undefined : /^(yes|ok|okay)$/.test(foldWords(text)) ? lines.find(one => one.main) : foldWords(text) === 'no' ? lines.find(one => one.no) : undefined)
    // An option's own line says it was chosen; any other is said here.
    if (line) {
      if (!this.#options().some(one => one.label === line.label)) this.#chat.you(text)
      line.press()
      return
    }
    this.#chat.you(text)
    if (this.#asking) { await this.#asking.take(text); return }
    if (stands(this.#post.lacks)) { this.home(); return }
    const said = optionSaid(text, this.#options())
    if (said) { await said.option.run(said.rest); return }
    const person = this.#personSaid(text)
    if (person?.people.length) { this.#to(person.people, person.rest); return }
    await this.#read(text)
  }

  /** Words nothing here knows: read by the model where one was let in, else said so. */
  async #read(text: string): Promise<void> {
    const reader = this.#post.reads ? this.#host.reader() : null
    if (!reader || !readerName(reader)) { this.home(say('messages.chat.lost')); return }
    const turn = ++this.#turn
    this.#chat.paint()
    const options = this.#options()
    const heard = await reader.read({
      about: 'You help someone use their private messages.', options,
      fields: [{ name: 'person', means: 'the name of the person it is for' }, { name: 'words', means: 'the words to send, exactly as they said them', most: 8_000 }],
    }, text)
    if (turn !== this.#turn) return
    const option = options.find(one => one.name === heard?.option)
    if (!option) { this.home(say('messages.chat.lost')); return }
    const person = heard!.said['person']?.[0] ?? '', words = heard!.said['words']?.[0] ?? ''
    // What a model took for a wish is asked again wherever it cannot be taken back (`#to`, `#stop`).
    if (option.name === 'write' && person) { this.#to(this.#personSaid(person)?.people ?? [], words); return }
    await option.run('')
  }

  /** The people whose name typed words open with, and what was said after it. */
  #personSaid(text: string): { people: MessageContact[]; rest: string } | null {
    const { contacts } = this.#post
    const said = optionSaid(text, contacts.map(one => ({ name: one.key, label: one.name, ways: [one.host] })))
    if (!said) return null
    const first = contacts.find(one => one.key === said.option.name)!
    // Two people of one name are two people, unless it was a domain that was said.
    const named = foldWords(text).startsWith(foldWords(first.name))
    return { people: named ? contacts.filter(one => sameWords(one.name, first.name)) : contacts.filter(one => one.host === first.host), rest: said.rest }
  }

  // ── writing ──────────────────────────────────────────────────────────────

  #write(rest: string): void {
    const person = rest ? this.#personSaid(rest) : null
    this.#to(person?.people ?? [], person?.rest ?? '')
  }

  /** Go on with who was named: nobody yet, one, or several of one name. */
  #to(people: readonly MessageContact[], words: string): void {
    if (people.length === 1) {
      const one = people[0]!
      const to: WriteTo = { people: [one.key] }
      if (words) this.#confirm(to, one.name, words)
      else this.#words(to, one.name, say('messages.what', { name: one.name }))
      return
    }
    if (!this.#post.contacts.length) { this.#nobody(); return }
    this.#ask(people.length ? say('messages.who.which', { name: people[0]!.name }) : say('messages.who'),
      { take: text => {
        const said = this.#personSaid(text)
        this.#to(said?.people ?? [], words || said?.rest || '')
      } }, this.#personLines(people.length ? people : this.#post.contacts, one => this.#to([one], words)))
  }

  #personLines(people: readonly MessageContact[], press: (one: MessageContact) => void): InterviewPress[] {
    return people.slice(0, MOST).map(one => ({
      label: one.name, note: one.named ? one.host : say('messages.person.on', { host: one.host }),
      press: () => { this.#chat.you(one.name); press(one) },
    }))
  }

  #nobody(): void {
    this.#leave()
    this.#chat.app(say('messages.who.none'))
    const follow = this.#options().find(one => one.name === 'follow')!
    this.#offer([{ ...this.#line(follow), main: true }, this.#notNow()])
  }

  /** The words themselves. Whatever is typed is the message, and no model is asked about it. */
  #words(to: WriteTo, name: string, question: string): void {
    this.#ask(question, { words: true, take: text => this.#confirm(to, name, text) })
  }

  #confirm(to: WriteTo, name: string, words: string): void {
    this.#leave()
    this.#chat.app(`${say('messages.confirm', { name })}\n${words}`)
    this.#offer([
      { label: say('messages.send'), main: true, press: () => { void this.#send(to, name, words) } },
      { label: say('messages.confirm.change'), press: () => {
        this.#words(to, name, say('messages.what', { name }))
        this.#chat.box.value = words
        this.#chat.box.focus()
      } },
      this.#notNow(),
    ])
  }

  async #send(to: WriteTo, name: string, words: string): Promise<void> {
    this.#leave()
    const turn = this.#turn
    this.#offer([])
    this.#chat.note(say('messages.sending'))
    const done = await this.#post.send(to, words)
    this.#host.changed()
    if (turn !== this.#turn) return
    if (done.ok) {
      this.#leave()
      this.#chat.app(say('messages.sent', { name }))
      this.#offer([{ label: say('messages.option.open'), note: name, main: true, press: () => this.#host.show(done.thread) }, ...commonOptions(this.#options()).filter(one => one.name !== 'open').map(one => this.#line(one)), { label: say('messages.chat.more'), quiet: true, press: () => this.#all() }])
      return
    }
    this.#chat.app(failedWords(done))
    this.#offer([{ label: say('messages.again'), main: true, press: () => { void this.#send(to, name, words) } }, this.#notNow()])
  }

  async #group(): Promise<void> {
    if (!this.#post.contacts.length) { this.#nobody(); return }
    const chosen = new Set<string>()
    const draw = (): void => this.#offer([
      ...this.#post.contacts.map(one => ({ label: one.name, note: one.host, on: chosen.has(one.key), press: () => { if (!chosen.delete(one.key)) chosen.add(one.key); draw() } })),
      ...(chosen.size ? [{ label: say('messages.group.done'), main: true, press: () => this.#groupTitle([...chosen]) }] : []),
      this.#notNow(),
    ])
    this.#leave()
    this.#asking = { take: text => {
      for (const one of this.#personSaid(text)?.people ?? []) chosen.add(one.key)
      draw()
    } }
    this.#chat.app(say('messages.group.who'))
    draw()
  }

  #groupTitle(people: readonly string[]): void {
    // The same people are the same conversation: there is one already, so it is written in, and not named again.
    const id = this.#post.threadWith(...people), had = this.#post.threads().find(one => one.id === id)
    const known = had ? threadName(had) : people.length === 1 ? this.#post.contacts.find(one => one.key === people[0])?.name : ''
    if (known) { this.#words(had ? { thread: id } : { people }, known, say('messages.what', { name: known })); return }
    this.#ask(say('messages.group.title'), { take: title => this.#words({ people, title }, title, say('messages.group.first', { name: title })) })
  }

  // ── reading ──────────────────────────────────────────────────────────────

  async #news(): Promise<void> {
    await this.#post.gather()
    this.#host.changed()
    const threads = this.#post.threads().filter(one => one.unread)
    if (!threads.length) { this.home(say('messages.news.none')); return }
    this.#leave()
    for (const thread of threads.slice(0, MOST)) {
      this.#chat.app([say('messages.news.from', { name: threadName(thread) }), ...thread.lines.filter(line => !line.mine).slice(-thread.unread).map(line => line.words)].join('\n'))
    }
    const lines = threads.slice(0, MOST).map((thread): InterviewPress => {
      const name = threadName(thread)
      return { label: say('messages.answer', { name }), press: () => this.#words({ thread: thread.id }, name, say('messages.what', { name })) }
    })
    for (const thread of threads.slice(0, MOST)) await this.#post.seen(thread.id)
    this.#host.changed()
    this.#offer([...lines, this.#notNow()])
  }

  #open(rest: string): void {
    const threads = this.#post.threads()
    if (!threads.length) { this.home(say('messages.open.none')); return }
    const named = (text: string): MessageThread | undefined => {
      const said = optionSaid(text, threads.map(one => ({ name: one.id, label: threadName(one) })))
      return threads.find(one => one.id === said?.option.name)
    }
    const go = (thread: MessageThread): void => { this.home(); this.#host.show(thread.id) }
    const thread = rest ? named(rest) : undefined
    if (thread) { go(thread); return }
    this.#ask(say('messages.open.which'), { take: text => { const one = named(text); if (one) go(one); else this.#open('') } },
      threads.slice(0, MOST).map(one => ({ label: threadName(one), press: () => go(one) })))
  }

  #people(): void {
    if (!this.#post.contacts.length) { this.#nobody(); return }
    this.#leave()
    this.#offer([...this.#personLines(this.#post.contacts, one => this.#to([one], '')), this.#notNow()])
  }

  // ── who you are, and whom you follow ─────────────────────────────────────

  #askName(): void {
    this.#ask(say('messages.start'), { take: text => this.#name(text) })
  }

  #name(typed: string): void {
    const name = typed.replace(/\s+/g, ' ').trim()
    if (!name) { this.#askName(); return }
    this.#leave()
    this.#chat.app(say('messages.start.words', { host: this.#post.own?.host ?? '' }))
    this.#offer([{ label: say('messages.start.as', { name }), main: true, press: () => { void this.#take(name) } }, this.#notNow()])
  }

  async #take(name: string): Promise<void> {
    this.#leave()
    this.#offer([])
    const done = await this.#post.take(name)
    this.#host.changed()
    if (done.ok) { this.home(say('messages.start.done', { name })); return }
    this.#chat.app(failedWords(done))
    this.#offer([{ label: say('messages.again'), main: true, press: () => { void this.#take(name) } }, this.#notNow()])
  }

  async #again(): Promise<void> {
    await this.#post.gather()
    this.#host.changed()
    this.home()
  }

  #follow(rest: string): void | Promise<void> {
    if (rest) return this.#followed(rest)
    this.#ask(say('messages.follow.ask'), { take: text => this.#followed(text) })
  }

  async #followed(typed: string): Promise<void> {
    const host = await this.#host.follow(typed)
    if (!host) { this.#ask(say('messages.follow.bad'), { take: text => this.#followed(text) }); return }
    await this.#post.gather()
    this.#host.changed()
    const there = this.#post.contacts.filter(one => one.host === host)
    this.home(there.length ? say('messages.follow.done', { host, names: there.map(one => one.name).join(', ') }) : say('messages.follow.quiet', { host }))
  }

  #stop(): void {
    this.#leave()
    this.#chat.app(say('messages.stop.ask'))
    this.#offer([{ label: say('messages.option.stop'), main: true, press: () => { void this.#stopped() } }, this.#notNow()])
  }

  async #stopped(): Promise<void> {
    const done = await this.#post.stop()
    this.#host.changed()
    if (done.ok) this.#chat.app(say('messages.stop.done'))
    this.home(done.ok ? '' : failedWords(done))
  }

  #private(): void { this.home(say('messages.private', { host: this.#post.own?.host ?? '' })) }

  async #reads(on: boolean): Promise<void> {
    await this.#post.letRead(on)
    this.home()
  }
}
