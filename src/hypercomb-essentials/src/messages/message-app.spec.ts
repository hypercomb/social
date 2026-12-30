// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InterviewReader } from '../interview/interview-read.js'
import { MessageApp, type AppPost } from './message-app.js'
import type { MessageContact, MessageThread, ThreadLine, WriteOutcome, WriteTo } from './message-post.js'
import { MESSAGE_WORDS } from './message-words.js'

const ANA = 'a'.repeat(64), BEN = 'b'.repeat(64), BEN2 = 'c'.repeat(64)
const contact = (name: string, key: string, host: string): MessageContact => ({ name, key, host, devices: [key], named: true }) as unknown as MessageContact
const line = (by: string, words: string, at = 1_000): ThreadLine => ({ sig: `${by}${at}`, by, at, words, mine: by === ANA })

/** Everything the app is handed, kept in plain fields a test sets. */
class FakePost {
  own: { host: string; key: string } | null = { host: 'ana.example', key: ANA }
  card: { name: string; devices: string[] } | null = { name: 'Ana', devices: [ANA] }
  lacks = '' as AppPost['lacks']
  contacts: MessageContact[] = [contact('Ben', BEN, 'ben.example')]
  reads = false
  held: MessageThread[] = []
  readonly sent: { to: WriteTo; words: string }[] = []
  answer: WriteOutcome | null = null
  seen = vi.fn(async (id: string) => { this.held = this.held.map(one => one.id === id ? { ...one, unread: 0 } : one) })
  gather = vi.fn(async () => true)
  stop = vi.fn(async (): Promise<WriteOutcome> => { this.card = null; this.lacks = 'card'; return { ok: true, thread: '' } })
  take = vi.fn(async (name: string): Promise<WriteOutcome> => { this.card = { name, devices: [ANA] }; this.lacks = ''; return { ok: true, thread: '' } })
  threads = (): MessageThread[] => this.held
  thread = (id: string): MessageThread | null => this.held.find(one => one.id === id) ?? null
  threadWith = (...keys: string[]): string => keys.length === 1 ? `to:${keys[0]}` : `with:${[...keys].sort().join(',')}`
  earlier = async (): Promise<void> => undefined
  letRead = async (on: boolean): Promise<void> => { this.reads = on }
  send = async (to: WriteTo, words: string): Promise<WriteOutcome> => {
    if (this.answer) return this.answer
    this.sent.push({ to, words })
    const id = 'thread' in to ? to.thread : to.people.length === 1 ? `to:${to.people[0]}` : 'group'
    const had = this.thread(id)
    const lines = [...had?.lines ?? [], line(ANA, words, 2_000 + this.sent.length)]
    this.held = [{ ...(had ?? talk(id, [], 'title' in to ? to.title ?? '' : '')), lines }, ...this.held.filter(one => one.id !== id)]
    return { ok: true, thread: id }
  }
}
const talk = (id: string, lines: ThreadLine[], title = '', unread = 0): MessageThread =>
  ({ id, title, people: [{ key: BEN, name: 'Ben', host: 'ben.example', followed: true }], lines, unread, earlier: false }) as unknown as MessageThread

let post: FakePost, app: MessageApp, reader: InterviewReader | null
const follow = vi.fn(async (typed: string) => typed.includes('.') ? typed : '')
const close = vi.fn()
const open = (): void => {
  app = new MessageApp({ post: post as unknown as AppPost, follow, close, reader: () => reader, locale: 'en' })
  document.body.replaceChildren(app.element)
}
const settle = async (): Promise<void> => { for (let i = 0; i < 12; i++) await Promise.resolve() }
const chat = (): HTMLElement => app.element.querySelector('.hc-msg-chatview')!
const side = (): HTMLElement => app.element.querySelector('.hc-msg-messages')!
const buttons = (at: HTMLElement): HTMLButtonElement[] => [...at.querySelectorAll('button')].filter(one => !one.closest('[hidden]'))
const pressIn = async (at: HTMLElement, label: string): Promise<void> => {
  const button = buttons(at).find(one => one.textContent!.startsWith(label))
  if (!button) throw new Error(`no "${label}" among ${buttons(at).map(one => one.textContent).join(' | ')}`)
  button.click()
  await settle()
}
const type = async (words: string): Promise<void> => {
  const box = chat().querySelector('textarea')!
  box.value = words
  box.dispatchEvent(new Event('input', { bubbles: true }))
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
  await settle()
}
const tab = (name: 'Chat' | 'Messages'): void => { [...app.element.querySelectorAll<HTMLButtonElement>('.hc-msg-tab')].find(one => one.textContent === name)!.click() }

beforeEach(() => {
  vi.clearAllMocks()
  globalThis.matchMedia = (() => ({ matches: false })) as never
  Element.prototype.scrollTo ??= (() => undefined) as never
  post = new FakePost(); reader = null
  open()
})

describe('the chat', () => {
  it('opens on five things and lists the rest when asked', async () => {
    const five = buttons(chat()).map(one => one.textContent).filter(Boolean)
    for (const key of ['write', 'news', 'open', 'group', 'follow'] as const) expect(five.join('|')).toContain(MESSAGE_WORDS[`messages.option.${key}`])
    expect(five.join('|')).not.toContain(MESSAGE_WORDS['messages.option.stop'])
    await pressIn(chat(), MESSAGE_WORDS['messages.chat.more'])
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.option.stop'])
    // No model connected: nothing about one is offered.
    expect(chat().textContent).not.toContain('AI')
  })

  it('"tell Ben ..." shows who it is for and sends nothing until it is pressed', async () => {
    await type('tell Ben I am running late')
    expect(chat().textContent).toContain('To Ben:')
    expect(post.sent).toEqual([])
    await pressIn(chat(), 'Send')
    expect(post.sent).toEqual([{ to: { people: [BEN] }, words: 'I am running late' }])
    expect(chat().textContent).toContain('Sent to Ben.')
  })

  it('a name with words after it is the same, and a plain yes sends', async () => {
    await type('Ben, dinner at eight?')
    expect(post.sent).toEqual([])
    await type('yes')
    expect(post.sent.map(one => one.words)).toEqual(['dinner at eight?'])
  })

  it('"no" said of what is about to be sent sends nothing', async () => {
    await type('tell Ben hello')
    await type('no')
    expect(post.sent).toEqual([])
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.option.news'])
  })

  it('"no" and "yes" are messages too, where the words are asked for', async () => {
    await type('write to Ben')
    await type('No')
    expect(chat().textContent).toContain('To Ben:\nNo')
    await pressIn(chat(), 'Send')
    expect(post.sent.map(one => one.words)).toEqual(['No'])
  })

  it('two people of one name are asked apart by their hosts', async () => {
    post.contacts = [contact('Ben', BEN, 'ben.example'), contact('Ben', BEN2, 'other.example')]
    await type('tell Ben hello')
    expect(chat().textContent).toContain('Which Ben?')
    await pressIn(chat(), 'Ben other.example')
    await pressIn(chat(), 'Send')
    expect(post.sent).toEqual([{ to: { people: [BEN2] }, words: 'hello' }])
  })

  it('what is new is read out, and can be answered', async () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, 'are you there?')], '', 1)]
    await type("what is new")
    expect(chat().textContent).toContain('Ben wrote:\nare you there?')
    expect(post.seen).toHaveBeenCalledWith(`to:${BEN}`)
    await pressIn(chat(), 'Answer Ben')
    await type('I am')
    await pressIn(chat(), 'Send')
    expect(post.sent).toEqual([{ to: { thread: `to:${BEN}` }, words: 'I am' }])
  })

  it('a group is chosen, named, and begins with its first message', async () => {
    post.contacts = [contact('Ben', BEN, 'ben.example'), contact('Cleo', BEN2, 'cleo.example')]
    await pressIn(chat(), MESSAGE_WORDS['messages.option.group'])
    await pressIn(chat(), 'Ben')
    await pressIn(chat(), 'Cleo')
    await pressIn(chat(), MESSAGE_WORDS['messages.group.done'])
    await type('Saturday')
    expect(post.sent).toEqual([])
    await type('Who is in?')
    await pressIn(chat(), 'Send')
    expect(post.sent).toEqual([{ to: { people: [BEN, BEN2], title: 'Saturday' }, words: 'Who is in?' }])
  })

  it('the same people again are the conversation there already is: it is written in, and not named again', async () => {
    post.contacts = [contact('Ben', BEN, 'ben.example'), contact('Cleo', BEN2, 'cleo.example')]
    const id = post.threadWith(BEN, BEN2)
    post.held = [talk(id, [line(BEN, 'I am in')], 'Saturday')]
    await pressIn(chat(), MESSAGE_WORDS['messages.option.group'])
    await pressIn(chat(), 'Cleo')
    await pressIn(chat(), 'Ben')
    await pressIn(chat(), MESSAGE_WORDS['messages.group.done'])
    await type('So am I')
    await pressIn(chat(), 'Send')
    expect(post.sent).toEqual([{ to: { thread: id }, words: 'So am I' }])
  })

  it('a send that fails says why and keeps the words', async () => {
    post.answer = { ok: false, why: 'unread' }
    await type('tell Ben hello')
    await pressIn(chat(), 'Send')
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.failed.unread'])
    post.answer = null
    await pressIn(chat(), MESSAGE_WORDS['messages.again'])
    expect(post.sent.map(one => one.words)).toEqual(['hello'])
  })

  it('words nobody knows are said to be so, and no model is asked until it was let in', async () => {
    const read = vi.fn(async () => ({ option: 'news', said: {} }))
    reader = { by: 'x', of: 'local', read } as unknown as InterviewReader
    open()
    await type('has anybody been in touch')
    expect(read).not.toHaveBeenCalled()
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.chat.lost'])
    await type(MESSAGE_WORDS['messages.option.reads'])
    expect(post.reads).toBe(true)
    expect(chat().textContent).toContain('The model on this computer reads what you type here')
    await type('has anybody been in touch')
    expect(read).toHaveBeenCalledTimes(1)
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.news.none'])
    // It is told what can be done: no name, no host, no words of a conversation.
    expect(JSON.stringify(read.mock.calls)).not.toMatch(/Ben|example/)
  })

  it('the words of a message are never given to the model', async () => {
    const read = vi.fn(async () => null)
    reader = { by: 'x', of: 'local', read } as unknown as InterviewReader
    post.reads = true
    open()
    await type('write to Ben')
    await type('something nobody else should read')
    expect(read).not.toHaveBeenCalled()
    expect(chat().textContent).toContain('To Ben:')
  })

  it('what a model takes for a message still waits for the press', async () => {
    reader = { by: 'x', of: 'local', read: async () => ({ option: 'write', said: { person: ['Ben'], words: ['hello'] } }) } as unknown as InterviewReader
    post.reads = true
    open()
    await type('could you let my friend know hello')
    expect(chat().textContent).toContain('To Ben:\nhello')
    expect(post.sent).toEqual([])
  })

  it('a hive with no card is asked its name first, and told what that shows', async () => {
    post.lacks = 'card'; post.card = null
    open()
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.start'])
    await type('Ana')
    expect(chat().textContent).toContain('ana.example can see that name')
    expect(post.take).not.toHaveBeenCalled()
    await pressIn(chat(), 'Take messages as Ana')
    expect(post.take).toHaveBeenCalledWith('Ana')
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.option.write'])
  })
})

describe('the messages', () => {
  it('lists conversations, opens one and answers in it', async () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, 'are you there?')], '', 1)]
    app.draw()
    expect(app.element.querySelector('.hc-msg-tab[data-unread="1"]')).not.toBeNull()
    tab('Messages')
    await pressIn(side(), 'Ben')
    expect(app.showing).toBe(`to:${BEN}`)
    expect(side().querySelector('.hc-msg-lines')!.textContent).toContain('are you there?')
    expect(post.seen).toHaveBeenCalled()
    side().querySelector('textarea')!.value = 'I am'
    await pressIn(side(), 'Send')
    expect(post.sent).toEqual([{ to: { thread: `to:${BEN}` }, words: 'I am' }])
    expect(side().querySelector('.hc-msg-said[data-mine]')!.textContent).toContain('I am')
    expect(side().querySelector('textarea')!.value).toBe('')
  })

  it('what somebody wrote is letters, never markup', async () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, '<img src=x onerror=alert(1)> https://x.example')])]
    tab('Messages')
    app.show(`to:${BEN}`)
    expect(side().querySelector('img, a')).toBeNull()
    expect(side().textContent).toContain('<img src=x')
  })

  it('a line being written stays when messages come in', async () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, 'one')])]
    app.show(`to:${BEN}`)
    const box = side().querySelector('textarea')!
    box.value = 'half a'
    box.dispatchEvent(new Event('input'))
    post.held = [talk(`to:${BEN}`, [line(BEN, 'one'), line(BEN, 'two', 3_000)])]
    app.draw()
    expect(side().querySelector('textarea')).toBe(box)
    expect(box.value).toBe('half a')
    expect(side().textContent).toContain('two')
  })

  it('a person nobody wrote to yet opens on an empty conversation, and nothing exists until it is sent', async () => {
    tab('Messages')
    await pressIn(side(), MESSAGE_WORDS['messages.option.write'])
    await pressIn(side(), 'Ben')
    expect(post.held).toEqual([])
    side().querySelector('textarea')!.value = 'hello'
    await pressIn(side(), 'Send')
    expect(post.sent).toEqual([{ to: { people: [BEN] }, words: 'hello' }])
  })

  it('says why it was not sent and keeps the words', async () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, 'one')])]
    app.show(`to:${BEN}`)
    post.answer = { ok: false, why: 'refused', reason: 'no room' }
    const box = side().querySelector('textarea')!
    box.value = 'hello'
    await pressIn(side(), 'Send')
    expect(side().querySelector('[role="status"]')!.textContent).toBe('It was not sent: no room')
    expect(side().querySelector('textarea')!.value).toBe('hello')
  })

  it('goes back one step at a time', () => {
    post.held = [talk(`to:${BEN}`, [line(BEN, 'one')])]
    app.show(`to:${BEN}`)
    expect(app.back()).toBe(true)
    expect(app.showing).toBe('')
    expect(app.back()).toBe(false)
    app.element.querySelector<HTMLButtonElement>('.hc-msg-back')!.click()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('says nothing is missing while it is not known, and reads on when their own host does not answer', async () => {
    post.lacks = 'wait'
    open()
    expect(chat().querySelector('.hc-msg-chat-log')!.textContent).toBe('')
    tab('Messages')
    expect(side().textContent).toBe('')
    post.lacks = 'unread'
    post.held = [talk(`to:${BEN}`, [line(BEN, 'are you there?')])]
    app.draw()
    expect(chat().textContent).toContain(MESSAGE_WORDS['messages.chat.hello'])
    expect(side().textContent).toContain('are you there?')
    expect(app.element.textContent).not.toContain(MESSAGE_WORDS['messages.start'])
  })

  it('a hive with no host says so, and offers nothing to write with', () => {
    post.lacks = 'host'; post.own = null
    open()
    tab('Messages')
    expect(side().textContent).toContain(MESSAGE_WORDS['messages.lacks.host'])
    expect(side().querySelector('textarea')).toBeNull()
  })

  it('at an address of its own, a device nobody let in yet is told how, on both sides', () => {
    post.lacks = 'host'; post.own = null
    app = new MessageApp({ post: post as unknown as AppPost, follow, close, reader: () => reader, locale: 'en', address: 'messages.ana.example' })
    document.body.replaceChildren(app.element)
    const said = MESSAGE_WORDS['messages.lacks.address']!.replace('{address}', 'messages.ana.example')
    expect(said).toContain('keys allow messages.ana.example')
    expect(chat().textContent).toContain(said)
    tab('Messages')
    expect(side().textContent).toContain(said)
    expect(app.element.textContent).not.toContain(MESSAGE_WORDS['messages.lacks.host'])
  })
})
