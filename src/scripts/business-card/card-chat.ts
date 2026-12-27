// scripts/business-card/card-chat.ts
//
// THE CARD'S CHAT (documentation/business-card.md, "Chat"). It opens on five
// common things and "List all options"; every option is a line that is pressed,
// and every one can be typed instead. Groups are made and looked after here and
// nowhere else. The chat itself is the part every app shares
// (hypercomb-essentials/src/interview); this is what a business card has to
// ask and do, and the page (`CardPage`) is what does it.
//
// Nothing leaves without a press: a call, a message, a share and a removal
// are offered as a line, however they were asked for. Where the participant
// has a model switched on, it reads what is typed. It is sent those words, the
// question they answer and the names of what can be done here, and never who
// is in the Hyperdex: the people it names are looked up here, on this device.

import { InterviewChat, type InterviewPress } from '../../hypercomb-essentials/src/interview/interview-chat.js'
import { Interview, type InterviewQuestion } from '../../hypercomb-essentials/src/interview/interview.js'
import { commonOptions, foldWords, optionSaid, sameWords, type InterviewField, type InterviewHeard, type InterviewOption } from '../../hypercomb-essentials/src/interview/interview-options.js'
import type { InterviewReader } from '../../hypercomb-essentials/src/interview/interview-read.js'
import {
  ALL_OF_THEM, GROUP_NAME_MOST, MAX_GROUPS, changed, findPeople, groupMeant, groupMissed, groupName, groupNamed, groupSaid, groupWords, groupsToMake, inGroup, peopleSaid, withGroup,
  type CardGroup, type CardPerson, type PeopleSaid,
} from './groups.js'

/** A card's own words, by the letters they are kept under. */
export type CardWords = Record<string, unknown> & { readonly n?: string }

/** A choice a setting has. */
export interface CardChoice { readonly key: string; readonly label: string; readonly on: boolean }
export interface CardSetting { readonly key: string; readonly label: string; readonly value: string; readonly choices: readonly CardChoice[] }

/** What the page does for the chat. */
export interface CardPage {
  /** Everyone with a card here, in the list's order: the cards made here among them. */
  people(): readonly CardPerson[]
  /** The card one of them has. */
  card(id: string): CardWords | null
  /** The cards made here. */
  mine(): readonly { readonly id: string; readonly card: CardWords }[]
  /** Whether there is a card to share: made here, a domain's, or the site's. */
  shares(): boolean
  groups(): readonly CardGroup[]
  /** `active`: the group that is the active one again with them, no card opened. */
  keepGroups(groups: readonly CardGroup[], active?: string | null): void
  active(): string | null
  /** Make a group the active one (null: everyone) and open its card. */
  activate(id: string | null): void
  open(id: string): void
  /** Keep a card from a link or an address that was typed; false where it is
   *  neither. What came of it, to be said; empty where the card opened. */
  keep(text: string): false | Promise<string>
  scan(): void
  dial(card: CardWords): string
  call(id: string): void
  write(id: string): void
  contacts(id: string): void
  pass(id: string): void
  met(id: string, note: string): void
  remove(id: string): void
  /** Who has a newer card on offer. */
  updates(): readonly string[]
  /** Somebody's newer card, to take or to leave. */
  update(id: string): void
  code(): void
  share(): void
  /** Keep a card of one's own: a new one (null) or a changed one. The id it has, or why it could not be kept. */
  keepMine(id: string | null, card: CardWords): { readonly id: string } | { readonly why: string }
  /** An edit on the card itself waits: it is finished there, not here. */
  waiting(id: string): boolean
  edit(id: string | null): void
  /** The looks a card can have; the first is the one it has when it names none, and its name is ''. */
  looks(): readonly { readonly name: string; readonly label: string }[]
  /** Keep the participant's own domain, as `keep` does. Null where that cannot be done here. */
  domain: ((text: string) => false | Promise<string>) | null
  list(): void
  settings(): readonly CardSetting[]
  setting(key: string, choice: string): void | Promise<void>
  save(): void
  bring(): void
  how(): void
  /** Say something in passing: the chat is about something else by now. */
  tell(text: string): void
  /** What is made here is still here next time. */
  keeps(): boolean
  reader(): InterviewReader | null
  /** Whether the participant lets the reader read; `readers(on)` keeps their choice. */
  reads(): boolean
  readers(on: boolean): void
}

/** What was said along with an option. */
interface Said {
  /** What was typed after its name. */
  readonly rest?: string
  /** People by their ids: a line that was pressed knows who it is about. */
  readonly ids?: readonly string[]
  readonly people?: string
  readonly group?: string
  readonly name?: string
  readonly note?: string
  readonly address?: string
  readonly card?: CardWords
  /** Out of a group, not into one. */
  readonly out?: boolean
  /** A model made it out of what was typed, so nothing is changed without a press. */
  readonly heard?: boolean
}

interface CardOption extends InterviewOption {
  readonly part: string
  /** There is nothing to do it with yet: known when it is typed, and not listed. */
  readonly empty?: boolean
  readonly run: (said: Said) => void
}

interface CardField {
  readonly key: string
  readonly label: string
  /** Other names people have for it. */
  readonly ways: readonly string[]
  readonly ask: string
  readonly means: string
  readonly wrong?: (text: string) => string
}

/** What is asked for a card, in order. */
const CARD_FIELDS: readonly CardField[] = [
  { key: 'n', label: 'Name', ways: ['full name'], ask: 'What name goes on your card?', means: 'their own full name, for their own card' },
  { key: 't', label: 'Title', ways: ['job title', 'position'], ask: 'What is your title?', means: 'their own job title' },
  { key: 'b', label: 'Second line', ways: ['tagline'], ask: 'What do you make or do, in one line?', means: 'one line on what they make or do' },
  { key: 'o', label: 'Company', ways: ['project', 'employer', 'organization'], ask: 'Which company or project are you with?', means: 'their own company or project' },
  { key: 'r', label: 'Role there', ways: ['role'], ask: 'What is your role there?', means: 'their role at that company' },
  { key: 'w', label: 'Website', ways: ['site', 'web site', 'web address'], ask: 'What is your website?', means: 'their own website', wrong: text => /^\S+\.\S+$/.test(text) ? '' : 'That is not a web address. It looks like yourname.com.' },
  { key: 'e', label: 'Email', ways: ['email address', 'e-mail'], ask: 'What is your email address?', means: 'their own email address', wrong: text => /^\S+@\S+\.\S+$/.test(text) ? '' : 'That is not an email address. It looks like you@yourname.com.' },
  { key: 'p', label: 'Phone', ways: ['phone number', 'number', 'mobile'], ask: 'What is your phone number?', means: 'their own phone number', wrong: text => (text.match(/\d/g) ?? []).length > 2 ? '' : 'That is not a phone number.' },
  { key: 'a', label: 'Location', ways: ['city', 'town'], ask: 'Where are you based?', means: 'where they are based' },
]
const LOOK = 'h'
/** What a person makes or does is a sentence of their own: nothing has to read it. */
const LINE = 'b'
const FIELD_MOST = 300

const FIELDS: readonly InterviewField[] = [
  { name: 'people', means: 'other people they mean, by name, company or where they met', many: true, most: 80 },
  { name: 'group', means: 'an existing group they mean, by its name', most: GROUP_NAME_MOST },
  { name: 'name', means: 'a new name for a group', most: GROUP_NAME_MOST },
  { name: 'note', means: 'where they met somebody' },
  { name: 'address', means: "another person's card address or link" },
  ...CARD_FIELDS.map(one => ({ name: `my ${one.label.toLowerCase()}`, means: one.means, most: FIELD_MOST })),
]
const MY_FIELDS = FIELDS.slice(5)
const ABOUT = 'You help somebody with the business cards they keep, their groups of people, and their own card.'

/** The site's own card can be found and opened; it is nobody's to put in a group. */
const SITE = 'site'
/** How many people are offered before the rest are asked for. */
const PEOPLE_SHOWN = 8
/** The most of the conversation that stays. */
const SAID_MOST = 200

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`
const people = (n: number): string => count(n, 'person', 'people')
const listed = (names: readonly string[]): string => names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
const quoted = (text: string): string => `\u201c${text}\u201d`
/** Who a sentence named that nobody can act on yet. */
const unsure = ({ missed, several }: PeopleSaid, where = ''): string => [
  missed.length ? `I did not find ${listed(missed.map(quoted))}${where}.` : '',
  ...several.map(one => `${people(one.ids.length)} fit ${quoted(one.said)}${where}. Press the one you mean.`),
].filter(Boolean).join(' ')
/** Everyone a sentence may have meant. */
const maybe = (said: PeopleSaid): string[] => [...said.ids, ...said.several.flatMap(one => one.ids)]
/** A provider's name as people know it. */
const called = ({ by, of = by.split(':')[0]! }: InterviewReader): string =>
  ({ openrouter: 'OpenRouter', openai: 'OpenAI', anthropic: 'Anthropic', local: 'The model on this computer', elsewhere: 'Your own model server' } as Record<string, string>)[of]
  ?? (of ? of[0]!.toUpperCase() + of.slice(1) : 'Your AI provider')
const noteOf = (reader: InterviewReader | null): string => reader ? `${called(reader)} reads what you type here. The people you keep are not sent.` : ''

/** What typed words answer. `false`: they are no answer to this, and may mean something else here. */
type Answers = (text: string) => void | false | Promise<void | false>
/** What is offered; made again when the chat is come back to, where people or groups may have changed meanwhile. */
type Lines = readonly (InterviewPress | string)[] | (() => readonly (InterviewPress | string)[])

export class CardChat {
  #page: CardPage
  #view: HTMLElement
  #chat: InterviewChat
  /** What typed words answer now; null where they may be anything. */
  #answers: Answers | null = null
  /** The lines under the question that is open, where they are made again. */
  #again: (() => void) | null = null
  /** A card half asked for, and what was asked for it: left for something else, it carries on where it was. */
  #making: Record<string, unknown> = {}
  #asked: ReadonlySet<string> = new Set()
  /** A model is reading; called when something else is offered meanwhile, and its answer is let go. */
  #left: (() => void) | null = null

  constructor(view: HTMLElement, mark: string, page: CardPage) {
    this.#page = page
    this.#view = view
    this.#chat = new InterviewChat(view, { mark, words: { type: 'Type what you want', send: 'Send' }, tell: text => this.#told(text) })
  }

  get box(): HTMLTextAreaElement { return this.#chat.box }
  /** A question is open. */
  get asking(): boolean { return !!this.#answers || !!this.#left }

  /** The chat came into view: where it was left, or the five it opens on.
   *  `option`: straight to that one. */
  open(option?: string): void {
    this.#readerNote()
    const named = option && this.#options().find(one => one.name === option)
    if (named) named.run({})
    else if (!this.asking) this.#start()
    else {
      if (!this.#left) this.#again?.()
      this.#chat.paint()
    }
  }

  #groupable(): CardPerson[] { return this.#page.people().filter(one => one.id !== SITE) }
  #held(): CardPerson[] { return this.#page.people().filter(one => one.id[0] === 'd') }
  /** The people whose cards are kept, without the participant's own domain. */
  #others(): CardPerson[] { return this.#page.people().filter(one => one.id[0] === 'd' && !one.me) }
  /** What stands beside a name: enough to know two of the same name apart. */
  #beside(one: CardPerson): string {
    const plain = (each: CardPerson): string => each.company || each.title || each.met
    const twin = this.#page.people().some(each => each.id !== one.id && sameWords(each.name, one.name) && plain(each) === plain(one))
    return [plain(one), twin && (one.id[0] === 'c' ? 'your own card' : one.address?.replace(/^https?:\/\/|\/$/g, '') || 'from a link')].filter(Boolean).join(', ')
  }
  #names(ids: readonly string[]): string {
    return ids.length > 3 ? people(ids.length) : listed(ids.map(id => this.#page.people().find(one => one.id === id)?.name ?? ''))
  }

  // ── what it opens on ────────────────────────────────────────────────

  #start(): void {
    const first = !this.#chat.said.length
    this.#say(first
      ? `Here are the things most people do. Press one, or type what you want.${this.#page.keeps() ? '' : ' This page forgets what you add when you close it.'}`
      : 'What would you like to do?')
    this.#short()
  }

  #short(): void {
    this.#answers = null
    this.#offer([
      ...commonOptions(this.#options()).map(one => this.#line(one)),
      { label: ALL.label, press: () => { this.#you(ALL.label); this.#all() } },
    ], false)
    this.#chat.paint()
  }

  /** Every option there is, a line each, under what it is about. */
  #all(): void {
    this.#answers = null
    this.#say('This is everything I can do.')
    const lines: (InterviewPress | string)[] = []
    let part = ''
    for (const one of this.#options().filter(each => !each.empty)) {
      if (one.part !== part) lines.push(part = one.part)
      lines.push(this.#line(one))
    }
    this.#offer([...lines, { label: 'Show the short list', quiet: true, press: () => this.#start() }], false)
    this.#chat.paint()
  }

  #line(one: CardOption): InterviewPress {
    return { label: one.label, press: () => { this.#you(one.label); one.run({}) } }
  }

  #options(): CardOption[] {
    const page = this.#page, all = page.people(), groups = page.groups(), mine = page.mine(), groupable = this.#groupable()
    const held = this.#held(), others = this.#others()
    const some = (when: boolean, one: CardOption): CardOption[] => when ? [one] : []
    const PEOPLE = 'People', GROUPS = 'Groups', MINE = 'My card', APP = 'This app'
    const share = (): void => this.#out('Send your card\u2019s address to somebody.', 'Share my card', () => page.share())
    const passOn = (said: Said): void => this.#reach(said, 'Whose card do you want to pass on?', one => this.#beside(one) || 'their card', one => `Pass on ${one.name}\u2019s card`, id => page.pass(id), '', () => this.#held())
    return [
      ...some(all.length > 1, { part: PEOPLE, name: 'find', label: 'Find someone', common: true, ways: ['find', 'find me', 'look for', 'search for', 'search', 'who is', 'what is', 'what\u2019s', 'show', 'show me', 'open', 'who do i know at', 'who do i know from', 'who works at', 'who did i meet at', 'who did i meet in', 'people from', 'people at', 'contact', 'message', 'text'], means: 'open the card of a person they name', run: said => this.#find(said.people || said.rest || '') }),
      ...some(groups.length > 0, { part: GROUPS, name: 'group', label: 'Change group', common: true, ways: ['change groups', 'switch group', 'switch to', 'go to', 'groups', 'my groups', 'show groups', 'show my groups', 'which groups', 'which groups do i have', 'next group', 'previous group', 'other groups', 'another group'], means: 'go to a group, or to everyone', run: said => this.#change(said.group || said.rest || '') }),
      ...some(groupable.length > 1, { part: GROUPS, name: 'make', label: 'Make a group', common: !groups.length, ways: ['make group', 'make a new group', 'new group', 'create a group', 'create group', 'create a new group', 'start a group', 'start a new group'], means: 'make a new group of people', run: said => this.#make(said.name || said.group || said.rest || '', said.people) }),
      { part: PEOPLE, name: 'keep', label: 'Keep someone\u2019s card', common: true, ways: ['keep', 'keep a card', 'add a card', 'add someone', 'scan', 'scan a code', 'scan a card'], means: 'keep the card of a person from its address, link or code', run: (said: Said) => this.#keep(said.address || said.rest || '', said.heard) },
      ...some(page.shares(), { part: MINE, name: 'code', label: 'Show my code', common: true, ways: ['my code', 'my qr code', 'qr code', 'qr', 'code'], means: 'show the QR code of their own card', run: () => { this.#done('Your code is up. Ask them to point their camera at it.'); page.code() } }),
      { part: MINE, name: 'card', label: mine.length ? 'Change my card' : 'Make my card', common: true, ways: ['my card', 'make my card', 'make a card', 'create my card', 'create your own card', 'edit my card', 'change my card'], means: 'make or change their own card', run: (said: Said) => this.#mine(said.card ?? {}, said.heard) },
      ...some(mine.length > 0, { part: MINE, name: 'see', label: 'Show my card', ways: ['see my card', 'open my card'], run: () => this.#whichCard(id => { this.#answers = null; page.open(id) }) }),
      ...some(mine.length > 0, { part: MINE, name: 'another', label: 'Make another card', ways: ['another card', 'a second card', 'new card'], run: said => this.#interview(said.card ?? {}) }),
      ...some(page.shares(), { part: MINE, name: 'share', label: 'Share my card', ways: ['share', 'send my card'], means: 'send their own card to somebody', run: said => {
        // "share Ada's card" is hers, not one's own.
        const whose = said.people || said.rest?.replace(TO_SOMEBODY, '') || ''
        if (whose && !/^my\b/i.test(whose) && maybe(peopleSaid(held, whose)).length) passOn({ rest: whose })
        else share()
      } }),
      { part: MINE, name: 'edit', label: EDIT_LINE, ways: ['edit on the card', 'move the words', 'template'], means: 'move and size the words on their own card, or change its look', run: () => this.#edit() },
      ...some(!!page.domain, { part: MINE, name: 'domain', label: 'Add my own domain', ways: ['my domain', 'my address'], run: said => this.#domain(said.rest ?? '') }),
      ...some(others.length > 0, { part: PEOPLE, name: 'met', label: 'Note where I met someone', ways: ['where we met', 'where i met', 'where did i meet', 'where did we meet', 'i met', 'met', 'note', 'note where i met', 'note where we met', 'note that i met'], means: 'write down where they met somebody', run: said => this.#met(said) }),
      ...some(all.length > 0, { part: PEOPLE, name: 'call', empty: !all.some(one => page.dial(page.card(one.id) ?? {})), label: 'Call someone', ways: ['call', 'phone', 'ring'], run: said => this.#reach(said, 'Who would you like to call?', one => page.dial(page.card(one.id) ?? {}) && String(page.card(one.id)?.['p']), one => `Call ${one.name}`, id => page.call(id), 'phone number') }),
      ...some(all.length > 0, { part: PEOPLE, name: 'write', empty: !all.some(one => page.card(one.id)?.['e']), label: 'Email someone', ways: ['email', 'mail', 'write to'], run: said => this.#reach(said, 'Who would you like to email?', one => String(page.card(one.id)?.['e'] ?? ''), one => `Email ${one.name}`, id => page.write(id), 'email address') }),
      ...some(held.length > 0, { part: PEOPLE, name: 'contacts', label: 'Save someone to my phone contacts', ways: ['save to contacts', 'save to my contacts'], run: said => this.#reach(said, 'Whose card goes to your contacts?', one => this.#beside(one) || 'their card', one => `Save ${one.name} to contacts`, id => page.contacts(id), '', () => this.#held()) }),
      ...some(held.length > 0, { part: PEOPLE, name: 'pass', label: 'Pass someone\u2019s card on', ways: ['pass on', 'send', 'share the card of', 'send the card of'], means: 'send somebody else\u2019s card to a person', run: said => {
        // "send Ben my card" is one's own.
        if (page.shares() && /\bmy card$/i.test(said.rest ?? '')) share()
        else passOn({ ...said, rest: said.rest?.replace(TO_SOMEBODY, '') })
      } }),
      ...some(page.updates().length > 0, { part: PEOPLE, name: 'updates', label: 'See who has a newer card', ways: ['updates', 'newer cards'], run: () => this.#updates() }),
      ...some(held.length > 0, { part: PEOPLE, name: 'remove', label: 'Remove someone', ways: ['remove', 'delete', 'forget'], means: 'remove a person from the cards they keep', run: said => this.#remove(said) }),
      ...some(groups.length > 0, { part: GROUPS, name: 'members', label: 'Change who is in a group', ways: ['add', 'put', 'who is in', 'change a group'], means: 'put people in an existing group', run: said => this.#members(said) }),
      ...some(groups.length > 0, { part: GROUPS, name: 'out', label: 'Take someone out of a group', ways: ['take', 'take out'], means: 'take people out of a group they are in', run: said => this.#members({ ...said, out: true }) }),
      ...some(groups.length > 0, { part: GROUPS, name: 'rename', label: 'Rename a group', ways: ['rename'], run: said => this.#rename(said) }),
      ...some(groups.length > 0, { part: GROUPS, name: 'ungroup', label: 'Remove a group', ways: ['remove the group', 'remove group', 'delete the group', 'delete group'], means: 'take a group away; its people stay', run: said => this.#ungroup(said.group || said.rest || '') }),
      { part: APP, name: 'list', label: 'Open my list', common: true, ways: ['list', 'my list', 'the list', 'show the list', 'show my list', 'open the list', 'hyperdex', 'my hyperdex'], means: 'show the list of everyone', run: () => { this.#done('Here is your list.'); page.list() } },
      { part: APP, name: 'how', label: 'How it works', common: true, ways: ['help', 'how does this work'], run: () => { this.#done('Read as much as you like, and come back here any time.'); page.how() } },
      ...page.settings().map((one): CardOption => ({ part: APP, name: `setting:${one.key}`, label: `${one.label}: ${one.value}`, ways: [one.label], run: said => this.#setting(one.key, said.rest) })),
      { part: APP, name: 'save', label: 'Save my cards to a file', ways: ['save my cards', 'export', 'backup', 'back up', 'back up my cards'], run: () => this.#out('One file holds your cards, the people you keep and your groups.', 'Save the file', () => page.save()) },
      { part: APP, name: 'bring', label: 'Bring cards from a file', ways: ['bring cards', 'import'], run: () => this.#out('Choose the file you saved. What you have here stays.', 'Choose the file', () => page.bring()) },
      ...some(!!page.reader(), { part: APP, name: 'reader', label: page.reads() ? 'Stop AI from reading what I type' : 'Let AI read what I type', ways: page.reads() ? READER_OFF : READER_ON,
        run: said => this.#mean(said.heard || (!page.reads() && !!said.rest), page.reads() ? 'Stop AI from reading what I type' : 'Let AI read what I type', () => this.#reads(!page.reads())) }),
    ].sort((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part)) as CardOption[]
  }

  // ── what is typed ───────────────────────────────────────────────────

  async #told(text: string): Promise<void> {
    const said = foldWords(text), page = this.#page, offered = pressed(this.#chat.offered)
    const same = offered.filter(one => sameWords(one.label, text))
    this.#you(text)
    // A line on offer, said in its own words, is that line. One that is on or off is what its question makes of the name.
    if (same.length === 1 && (same[0]!.on === undefined || !this.#answers)) { same[0]!.press(); this.#chat.paint(false); return }
    if (same.length > 1) { this.#ask(`${same.length} are called ${same[0]!.label}. Press the one you mean.`, same, this.#answers); return }
    // No is the way back or past where a line says so, and else it is something else. Never a line by its place.
    if (NO.has(said)) { const back = offered.find(one => one.no); if (back) back.press(); else this.#start(); return }
    // Yes is an answer only where nothing but yes was asked for.
    if (YES.has(said) && !this.#answers) { const main = offered.find(one => one.main); if (main) { main.press(); this.#chat.paint(false) } else this.#start(); return }
    // "keep him" or "remove Ben", to "Remove Ben Okafor?"
    const near = this.#answers ? undefined : offered.find(one => (one.main || one.no) && nearly(said, one, page.groups().filter(each => !findPeople(page.people(), each.name).length)))
    if (near) { near.press(); this.#chat.paint(false); return }
    // No Undo line is on offer: whatever is asked stays asked.
    if (said === 'undo') { this.#say('There is nothing to take back.'); this.#chat.paint(); return }
    const options = this.#options(), plain = text.replace(/^please\s+|[\s,]+please[.!]*$/gi, ''), turned = /^turn\s+(?:on|off)\s+(?:the\s+)?(.+)$/i.exec(plain)?.[1]
    // "turn off the card entrance" names a setting: it is shown with its choices, and a press sets it.
    const wish = turned && page.settings().some(one => sameWords(one.label, turned)) ? turned : plain, known = [...options, ALL, START], whole = optionSaid(sought(wish), known), bare = whole && !whole.rest ? whole.option : foldWords(sought(wish)) === 'all' && !groupMeant(page.groups(), 'all') && !findPeople(page.people(), 'all').length ? ALL : null
    // Out of the chat is where Info goes: one's own card, else the list.
    const out = LEAVE.has(said) && (options.find(one => one.name === 'see') ?? options.find(one => one.name === 'list'))
    if (out) { this.#run(out); return }
    // Said whole, an option is that option, whatever was asked.
    if (bare && (!this.#answers || bare === START || sameWords(bare.label, wish))) { this.#run(bare); return }
    if (this.#answers && await this.#answers(text) !== false) return
    const own = this.#own(wish)
    if (own) { this.#ownField(own); return }
    if (bare === ALL) { this.#all(); return }
    if (ENOUGH.has(said)) { this.#start(); return }
    if (/^(?:show )?(?:everyone|everybody)$/.test(said) || /^leave (?:the |this |my )?group$/.test(said)) { if (page.groups().length) this.#change('everyone'); else this.#find('everyone'); return }
    // "save Ada to my contacts", "add Zoe to my list": who it is stands in the middle.
    const into = INTO_MINE.exec(wish), contacts = into && /contacts$/i.test(wish) && options.find(one => one.name === 'contacts')
    if (into && !groupSaid(page.groups(), into[1]!)) {
      if (contacts) contacts.run({ rest: /^some(?:one|body)$/i.test(into[2]!) ? '' : into[2]! })
      else this.#keep(ADDRESS.test(into[2]!) ? into[2]! : '')
      return
    }
    const site = /^(?:add|save|open)\s+(\S+)$/i.exec(wish)?.[1] ?? ''
    if (ADDRESS.test(site) && !findPeople(page.people(), site).length) { this.#keep(site); return }
    // "what is" may be about somebody, and may be anything: where nobody fits it, a model reads it first.
    const nobody = whole?.option.name === 'find' && !!whole.rest && !groupMeant(page.groups(), whole.rest)
      && !findPeople(page.people(), whole.rest).length && !maybe(peopleSaid(page.people(), whole.rest)).length
    // "show settings", "what is my code": what is to be shown may be an option, and no person.
    const shown = nobody ? [whole.rest, whole.rest.replace(/^me\s+/i, '')].map(rest => foldWords(rest) === 'all' ? { option: ALL, rest: '' } : optionSaid(rest, known)).find(one => one && !one.rest && one.option.name !== 'find') : null
    if (shown) { this.#run(shown.option); return }
    const vague = nobody && VAGUE.test(wish), lost = nobody && (vague || !!this.#reader())
    if (whole && 'run' in whole.option && !lost) { (whole.option as CardOption).run({ rest: whole.rest }); return }
    const found = findPeople(page.people(), text).length > 0, group = groupMeant(page.groups(), text)
    // A company may be called like an address: only what can be nothing else is one before it is somebody.
    if (ADDRESS.test(text) && (!found || /:\/\/|#/.test(text))) { const told = page.keep(text); if (told) { this.#reading(told); return } }
    if (group) { this.#either(text, group, () => this.#find(text, true), () => this.#change(text)); return }
    if (found) { this.#find(text); return }
    // "add Ada to Friends" before there is any group is how the first one is made.
    const put = !page.groups().length && /^(?:add|put)\s+(.+)$/i.exec(text), first = put && groupMissed(put[1]!)
    if (first && !first.out && maybe(peopleSaid(this.#groupable(), first.people)).length) { this.#make(first.group, first.people); return }
    const heard = await this.#read(text, options)
    if (heard === undefined || (heard && this.#heard(heard, options, text))) return
    if (lost && !vague) { this.#find(whole.rest); return }
    this.#say(`I did not find ${quoted(sought(text))} in your list, and I do not know that one. These are the things most people do.`)
    this.#short()
  }

  #run(option: InterviewOption): void {
    if (option === ALL) this.#all()
    else if (option === START) this.#start()
    else (option as CardOption).run({})
  }

  /** Whether words open with something that can be done here. */
  #means(text: string): boolean { return !!optionSaid(text, [...this.#options(), ALL, START]) || !!this.#own(text) }

  /** Whether words are a wish of their own, where an answer is kept as it is
   *  typed: an option said whole, or one with somebody's or a group's name after it. "Search
   *  engineer" is a title, whoever here is an engineer. */
  #wish(text: string): boolean {
    const said = optionSaid(text, this.#options())
    if (!said?.rest) return !!said && foldWords(text).includes(' ')
    return !!groupMeant(this.#page.groups(), said.rest) || maybe(peopleSaid(this.#page.people().map(one => ({ ...one, company: '', title: '', met: '' })), said.rest)).length > 0
  }

  /** What a model makes of it; null where none reads, or it did not answer;
   *  undefined where the person went on to something else meanwhile.
   *  `asked` goes with it, so it is only ever a question that names nobody. */
  async #read(text: string, options: readonly CardOption[], fields: readonly InterviewField[] = FIELDS, asked = ''): Promise<InterviewHeard | null | undefined> {
    const reader = this.#page.reads() ? this.#page.reader() : null
    // Nobody the box did not name when this was typed reads it: who reads now is said, and the next words are theirs.
    if (noteOf(reader) !== this.#noted) { this.#readerNote(); return null }
    if (!reader) return null
    this.#offer(['One moment.'])
    this.#chat.paint()
    const left = new Promise<undefined>(done => { this.#left = () => done(undefined) })
    try { return await Promise.race([reader.read({ about: ABOUT, options, fields }, text, asked), left]) } finally { this.#left = null }
  }

  #heard({ option, said }: InterviewHeard, options: readonly CardOption[], typed: string): boolean {
    const card = cardSaid(said)
    const named = options.find(one => one.name === option)
      ?? options.find(one => one.name === (Object.keys(card).length ? 'card' : said['people'] ? 'find' : said['group'] ? 'group' : ''))
    if (!named) return false
    const one = (name: string): string | undefined => said[name]?.[0]
    // An address is fetched from, so it is one the person wrote and never one a model did.
    const address = one('address'), theirs = address && typed.toLowerCase().includes(address.toLowerCase()) ? address : undefined
    named.run({ people: said['people']?.join(', '), group: one('group'), name: one('name'), note: one('note'), address: theirs, card, heard: true })
    return true
  }

  /** Do it; where a model made it out of what was typed, say what it is and wait for a press. */
  #mean(heard: boolean | undefined, label: string, act: () => void): void {
    if (heard) this.#ask('Is this what you mean?', [{ label, main: true, press: act }], null)
    else act()
  }

  /** A card is being read. What came of it is said here, or in passing where the chat is about something else by then. */
  #reading(told: Promise<string>): void {
    this.#done('I am reading that card.')
    const lines = this.#chat.offered
    void told.catch(() => 'That card could not be read.').then(text => {
      if (!text) return
      if (this.#chat.offered === lines && !this.#view.closest('.hidden')) this.#done(text)
      else this.#page.tell(text)
    })
  }

  // ── people ──────────────────────────────────────────────────────────

  /** A name a group has, and a person too: which is meant. `others`: people who are not in it and fit the name as well. */
  #either(text: string, group: CardGroup, person: () => void, act: () => void, others: readonly CardPerson[] = []): void {
    const whole = this.#page.people().find(each => sameWords(each.name, text)), only = !whole && others.length === 1 ? others[0] : undefined, one = whole ?? only
    if (!one && !others.length) { act(); return }
    this.#ask('Which do you mean?', [
      { label: `The group ${group.name}`, press: act },
      one ? { label: one.name, note: this.#beside(one) || 'the person', press: only ? () => this.#person(only) : person } : { label: `Everyone who fits ${quoted(text)}`, press: person },
    ], null)
  }

  #find(text: string, person = false): void {
    const all = this.#page.people()
    text = sought(text)
    const again = (typed: string): void | false => this.#means(typed) && !findPeople(all, typed).length ? false : this.#find(typed)
    if (!text) { this.#ask('Who are you looking for? Type a name, a company, or where you met.', [], again); return }
    const found = findPeople(all, text), some = found.filter(one => one.id !== SITE), group = person ? null : groupMeant(this.#page.groups(), text)
    if (group) { this.#either(text, group, () => this.#find(text, true), () => this.#change(text), found.filter(one => !group.of.includes(one.id))); return }
    if (found.length === 1) { this.#person(found[0]!); return }
    if (!found.length) {
      // Nobody fits all of it: it may name several.
      const said = peopleSaid(all, text), ids = maybe(said), named = all.filter(one => ids.includes(one.id))
      if (named.length) this.#pick(said.missed.length ? unsure({ ...said, several: [] }) : `Here are ${people(named.length)}.`, () => named, one => this.#page.open(one.id), again)
      else this.#ask(`Nobody here matches ${quoted(text)}. Try another name, a company, or where you met.`, [], again)
      return
    }
    this.#pick(`${people(found.length)} match ${quoted(text)}.`, () => found, one => this.#page.open(one.id), null, some.length > 1
      ? [{ label: `Make a group of these ${some.length}`, press: () => { this.#you('Make a group of these'); this.#name(some.map(one => one.id)) } }] : [])
  }

  /** One person, and what can be done with their card. */
  #person(one: CardPerson): void {
    const page = this.#page, card = page.card(one.id) ?? {}, held = one.id[0] === 'd', first = one.name.split(' ')[0]!
    const line = (label: string, press: () => void): InterviewPress => ({ label, press })
    this.#ask([one.name, this.#beside(one)].filter(Boolean).join(', '), [
      { label: `Open ${first}\u2019s card`, main: true, press: () => page.open(one.id) },
      ...(page.dial(card) ? [line(`Call ${first}`, () => page.call(one.id))] : []),
      ...(card['e'] ? [line(`Email ${first}`, () => page.write(one.id))] : []),
      ...(held && !one.me && !one.met ? [line(`Note where I met ${first}`, () => { this.#you(`Note where I met ${first}`); this.#met({ ids: [one.id] }) })] : []),
      ...(page.groups().length && one.id !== SITE ? [line(`Put ${first} in a group`, () => { this.#you(`Put ${first} in a group`); this.#members({ ids: [one.id] }) })] : []),
    ], null)
  }

  /** People to press, a line each: the first few, and the rest when asked for. */
  #pick(ask: string, from: () => readonly CardPerson[], press: (one: CardPerson) => void, answers: Answers | null, more: readonly InterviewPress[] = []): void {
    let shown = PEOPLE_SHOWN
    const lines = (): InterviewPress[] => {
      const all = from()
      return [
        ...all.slice(0, shown).map(one => ({ label: one.name, note: this.#beside(one), press: () => press(one) })),
        ...(all.length > shown ? [{ label: `Show all ${all.length}`, quiet: true, press: () => { shown = Infinity; this.#offer(lines) } }] : []),
        ...more,
      ]
    }
    this.#ask(ask, lines, answers)
  }

  /** One person, by what was said or by asking. `lacks`: what somebody who is
   *  here, and not among `from`, has not got. */
  #who(ask: string, among: () => readonly CardPerson[], text: string, then: (one: CardPerson) => void, lacks = ''): void {
    const from = among()
    text = sought(text)
    let found = text ? findPeople(from, text) : [], told = ''
    if (found.length === 1) {
      // A search finds "Ann" in Hannah; something is done to somebody only by a name they have.
      if (maybe(peopleSaid(from, text)).includes(found[0]!.id)) { then(found[0]!); return }
      told = `Nobody here is called ${quoted(text)}. `
    }
    if (text && !found.length) {
      const here = lacks ? findPeople(this.#page.people(), text) : []
      if (here.length === 1) { this.#ask(`${here[0]!.name} has no ${lacks} on their card.`, [{ label: `Open ${here[0]!.name.split(' ')[0]}\u2019s card`, press: () => this.#page.open(here[0]!.id) }], null); return }
      // Two people named together are done one at a time.
      const ids = maybe(peopleSaid(from, text)), group = groupMeant(this.#page.groups(), text)
      found = from.filter(one => ids.includes(one.id) || group?.of.includes(one.id))
      told = found.length ? 'One at a time. ' : `Nobody here matches ${quoted(text)}. `
    }
    this.#pick(told + ask, () => found.length ? among().filter(one => found.some(each => each.id === one.id)) : among(), one => { this.#you(one.name); then(one) },
      typed => this.#means(typed) && !findPeople(among(), typed).length ? false : this.#who(ask, among, typed, then, lacks))
  }

  #keep(text: string, heard?: boolean): void {
    if (text && heard) { this.#mean(true, `Keep the card at ${text}`, () => this.#keep(text)); return }
    const told = text && this.#page.keep(text)
    if (told) { this.#reading(told); return }
    this.#ask(text ? 'That is not a card\u2019s address or link. Paste it here, or scan their code.' : 'Scan their code, or paste their card\u2019s address or link here.',
      [{ label: 'Scan their code', main: true, press: () => { this.#answers = null; this.#page.scan() } }], typed => !ADDRESS.test(typed) && this.#means(typed) ? false : this.#keep(typed))
  }

  #met({ ids, people: named = '', rest = '', note = '', heard }: Said): void {
    const page = this.#page
    // "I met Ada at the tech meetup"
    rest = rest.replace(WHEN, '')
    const split = /^(.+?)\s+(?:at|in|on)\s+(.+)$/i.exec(rest)
    const who = named || (split ? split[1]! : rest), where = note || (split ? split[2]! : '')
    const write = (one: CardPerson, text: string): void => {
      if (!this.#others().some(each => each.id === one.id)) { this.#done(`${one.name} is not in your Hyperdex any more.`); return }
      page.met(one.id, text)
      const next = this.#others().find(each => !each.met)
      this.#done(`Noted: you met ${one.name}, ${text}.`, [
        { label: 'Undo', press: () => { page.met(one.id, one.met); this.#done('It is as it was.') } },
        ...(next ? [{ label: `Note where I met ${next.name}`, press: () => this.#met({ ids: [next.id] }) }] : []),
      ])
    }
    const about = (one: CardPerson, asked = false): void => {
      if (where) { this.#mean(heard, `Note where you met ${one.name}: ${where}`, () => write(one, where)); return }
      if (one.met && !asked) {
        this.#done(`You met ${one.name}: ${one.met}.`, [{ label: 'Change it', press: () => about(one, true) }])
        return
      }
      const places = [...new Set(page.people().map(each => each.met).filter(each => each && each !== one.met))].slice(0, 5)
      this.#ask(`Where did you meet ${one.name}?${one.met ? ` It says ${quoted(one.met)} now.` : ''}`,
        places.map(place => ({ label: place, press: () => { this.#you(place); write(one, place) } })), this.#words(() => about(one, true), typed => write(one, typed)))
    }
    const one = ids && this.#others().find(each => each.id === ids[0])
    if (one) about(one)
    // Those with no note lead.
    else this.#who('Who did you meet?', () => this.#others().sort((a, b) => Number(!!a.met) - Number(!!b.met)), who, about)
  }

  /** Something that goes out to somebody: found by typing, done by a press. */
  #reach({ people: named = '', rest = '' }: Said, ask: string, by: (one: CardPerson) => string, label: (one: CardPerson) => string, act: (id: string) => void, lacks = '', from = (): readonly CardPerson[] => this.#page.people()): void {
    const text = named || rest
    if (!text && !from().some(one => by(one))) { this.#done(`There is no ${lacks} on any card here.`); return }
    this.#who(ask, () => from().filter(one => by(one)), text, one => {
      // Another has the same name and cannot be reached this way: which one this is has to be seen.
      const beside = this.#beside(one), twin = beside !== by(one) && this.#page.people().some(each => each.id !== one.id && sameWords(each.name, one.name))
      this.#ask(`${one.name}${twin && beside ? `, ${beside}` : ''}: ${by(one)}`, [{ label: label(one), main: true, press: () => { this.#answers = null; act(one.id) } }], null)
    }, lacks)
  }

  #remove({ people: named = '', rest = '' }: Said, person = false): void {
    const page = this.#page, held = this.#held(), split = groupSaid(page.groups(), rest)
    if (!split) rest = rest.replace(FROM_MINE, '')
    if (page.mine().length && /^my(?: own)? card$/i.test(rest)) {
      this.#ask('Your own card is deleted where it is edited: open the menu there and press Delete this card.', [{ label: EDIT_LINE, press: () => this.#edit() }], null)
      return
    }
    // "remove Ben from Tech meetup" takes nobody's card away, whether or not there is such a group.
    const from = groupMissed(rest), group = person ? null : groupMeant(page.groups(), rest)
    if (split || (from && !findPeople(held, rest).length && maybe(peopleSaid(held, from.people)).length)) { this.#members({ rest, out: true }); return }
    if (group) { this.#either(rest, group, () => this.#remove({ rest }, true), () => this.#ungroup(rest)); return }
    if (/\sgroup$/i.test(rest) && !findPeople(held, rest).length) { this.#ungroup(rest); return }
    // They go one at a time, each with its own press.
    if (page.groups().length && /^(?:all\s+)?(?:(?:my|the)\s+)?groups$/i.test(rest)) { this.#ungroup(''); return }
    this.#who('Who should be removed?', () => this.#held(), named || rest, one => {
      const beside = this.#beside(one)
      this.#ask(`Remove ${one.name}${beside ? `, ${beside},` : ''} from your Hyperdex? Their card leaves this device and every group they are in.`, [
        { label: `Remove ${one.name}`, main: true, press: () => { page.remove(one.id); this.#done(`${one.name} is removed.`) } },
        { label: `Keep ${one.name}`, no: true, press: () => this.#done(`${one.name} stays.`) },
      ], null)
    })
  }

  #updates(): void {
    const page = this.#page, newer = new Set(page.updates())
    this.#pick('These people have a newer card. Open one to take it or leave it.',
      () => page.people().filter(one => newer.has(one.id)), one => { this.#answers = null; page.update(one.id) }, null)
  }

  // ── groups ──────────────────────────────────────────────────────────

  #size(group: CardGroup): number { return inGroup(group, new Set(this.#page.people().map(one => one.id))).length }

  /** What puts the groups back as they are now, and the active one with them. */
  #undo(said = 'It is as it was.'): InterviewPress {
    const page = this.#page, groups = page.groups(), active = page.active()
    return { label: 'Undo', press: () => { page.keepGroups(groups, active); this.#done(said) } }
  }

  #full(): boolean {
    if (this.#page.groups().length < MAX_GROUPS) return false
    this.#done(`${MAX_GROUPS} groups is the most kept here.`)
    return true
  }

  #change(text: string): void {
    const page = this.#page, said = foldWords(text)
    const go = (group: CardGroup | null): void => {
      if (group && !this.#size(group)) { this.#tick(group.name, [], group.id, `Nobody is in ${group.name} yet. Press a name, or type one.`); return }
      this.#done(group ? `You are in ${group.name}. Swipe a card left or right for the next person, up or down for the next group.` : 'You are with everyone again.')
      page.activate(group?.id ?? null)
    }
    const named = groupMeant(page.groups(), text) ?? (said ? page.groups().find(one => foldWords(one.name).startsWith(said)) : undefined)
    if (named) { go(named); return }
    if (ALL_OF_THEM.test(said) || /^(?:all|no group|none)$/.test(said)) { go(null); return }
    this.#ask(text ? `There is no group called ${quoted(groupWords(text) || text)}. Which group?` : 'Which group?', () => [
      { label: 'Everyone', on: page.active() === null, press: () => { this.#you('Everyone'); go(null) } },
      ...page.groups().map(one => ({ label: one.name, note: people(this.#size(one)), on: page.active() === one.id, press: () => { this.#you(one.name); go(one) } })),
      { label: 'Make a group', quiet: true, press: () => { this.#you('Make a group'); this.#make('') } },
    ], typed => this.#means(typed) && !groupMeant(page.groups(), typed) ? false : this.#change(typed))
  }

  #make(text: string, named = ''): void {
    if (this.#full()) return
    const all = this.#groupable()
    let name = text, who = named
    // "with Ada and Ben called Makers", "Makers with Ada and Ben", "called Makers", "of Ada and Ben"
    const last = /^(?:with|of|from)\s+(.+?)\s+(?:called|named)\s+(.+)$/i.exec(text)
    // A group's own name may have an "of" or a "from" in it: "Friends from work with Ada".
    const split = !named && !last && ((!/^(?:of|from)\s/i.test(text) && /^(?:(?:called|named)\s+)?(.*?)\s*\b(with)\s+(.+)$/i.exec(text))
      || /^(?:(?:called|named)\s+)?(.*?)\s*\b(of|from)\s+(.+)$/i.exec(text))
    if (last) { who = last[1]!; name = last[2]! }
    else if (split && (/^with$/i.test(split[2]!) || maybe(peopleSaid(all, split[3]!)).length)) { name = split[1]!; who = split[3]! }
    const said = peopleSaid(all, who), told = unsure(said), plain = groupName(name.replace(/^(?:called|named|(?:for|of)(?:\s+(?:the|my))?)\s+/i, ''))
    // "for the tech meetup": they are known already.
    const met = who ? undefined : groupsToMake(all, this.#page.groups(), Infinity).find(one => sameWords(one.name, plain))
    if (met) this.#tick(met.name, met.of)
    else if (plain) this.#tick(plain, said.ids, undefined, told && `${told} Who else is in ${plain}?`, maybe(said))
    else this.#name(said.ids, told)
  }

  /** What a new group is called: typed, or one that is there to be made. */
  #name(of: readonly string[], told = ''): void {
    const page = this.#page
    if (this.#full()) return
    this.#ask(`${told ? `${told} ` : ''}What is the group called?`, () => of.length ? [] : groupsToMake(this.#groupable(), page.groups()).map(one => (
      { label: one.name, note: people(one.of.length), press: () => { this.#you(one.name); this.#tick(one.name, one.of) } })),
    this.#words(() => this.#name(of), typed => {
      const name = groupName(typed.replace(/^(?:called|named)\s+/i, '')), there = groupNamed(page.groups(), name)
      if (there) { this.#tick(there.name, [...there.of, ...of], there.id, `There is a group called ${there.name} already. Who is in it?`); return }
      this.#tick(name, of)
    }))
  }

  /** Who is in a group: a line each, on or off, until it is done. `see`: who is looked at first. `away`: it was asked who should go. */
  #tick(name: string, of: readonly string[], id?: string, ask = '', see: readonly string[] = [], away = false): void {
    const page = this.#page, there = id ? undefined : groupNamed(page.groups(), name)
    if (there) { this.#tick(there.name, [...there.of, ...of], there.id, ask || `There is a group called ${there.name} already. Who is in it?`, see); return }
    if (!id && this.#full()) return
    const called = groupName(name), into = new Set(of)
    // Those in it lead, and stay where they are while they are switched.
    let order: CardPerson[] = []
    /** Who is here now: somebody may be kept or removed while the question is open. */
    const here = (): CardPerson[] => {
      const all = this.#groupable()
      for (const one of into) if (!all.some(each => each.id === one)) into.delete(one)
      const fresh = all.filter(one => !order.some(each => each.id === one.id))
      order = [...order.flatMap(one => all.find(each => each.id === one.id) ?? []), ...fresh.filter(one => into.has(one.id)), ...fresh.filter(one => !into.has(one.id))]
      return all
    }
    here()
    let shown = Math.max(PEOPLE_SHOWN, into.size)
    /** Whoever was named is seen, whatever their place in the list. */
    const seen = (ids: readonly string[]): void => {
      for (const one of ids) { const at = order.findIndex(each => each.id === one); if (at >= shown) order.unshift(...order.splice(at, 1)) }
    }
    seen(see)
    const done = (): void => {
      const all = here(), back = this.#undo(), was = page.groups().find(one => one.id === id)?.of ?? []
      // In the order they were in, and the new ones after them. Whoever is not held here now is not this list's to take out.
      const kept = [...was.filter(one => into.has(one) || !all.some(each => each.id === one)), ...order.map(one => one.id).filter(one => into.has(one) && !was.includes(one))]
      let group = id
      if (id) page.keepGroups(changed(page.groups(), id, { of: kept }))
      else { const made = withGroup(page.groups(), called, kept); page.keepGroups(made.groups); group = made.made.id }
      this.#done(`${called} has ${people(into.size)}.${into.size > 1 ? ' Open it, then swipe a card left or right to go through them.' : ''}`, [
        ...(into.size ? [{ label: `Open ${called}`, main: true, press: () => { this.#answers = null; page.activate(group!) } }] : []),
        back,
      ])
    }
    const lines = (): InterviewPress[] => {
      here()
      return [
        ...order.slice(0, shown).map(one => ({
          label: one.name, note: this.#beside(one), on: into.has(one.id),
          press: () => { if (!into.delete(one.id)) into.add(one.id); this.#offer(lines) },
        })),
        ...(order.length > shown ? [{ label: `Show all ${order.length}`, quiet: true, press: () => { shown = Infinity; this.#offer(lines) } }] : []),
        // "No" to "Who else is in it?" is that nobody else is.
        ...(into.size || id ? [{ label: `Done: ${people(into.size)}`, main: true, no: true, press: () => { this.#you('Done'); done() } }] : []),
      ]
    }
    const typed = (text: string): void | false => {
      const words = foldWords(text)
      if ((ENOUGH.has(words) || NOBODY.has(words) || YES.has(words)) && (into.size || id)) { done(); return undefined }
      if (ENOUGH.has(words) || NOBODY.has(words)) { this.#done(`${called} is not made: nobody is in it.`); return undefined }
      if (YES.has(words)) { this.#ask(`Who is in ${called}? Press a name, or type one.`, lines, typed); return undefined }
      // "add my phone number" is about one's own card.
      if (this.#own(text)) return false
      const add = /^(?:add|put in|put|and)\s+(.+)$/i.exec(text), taken = /^(?:take out|take|remove|without|not)\s+(.+?)(?:\s+out)?$/i.exec(text), out = taken ?? (away && !add ? [text, text] : null)
      // "take Ada out of Makers", said of the list that is open, is this list's too; another group's is not.
      const asked = out?.[1] ?? add?.[1] ?? text, ours = groupSaid([{ id: '', name: called, of: [] }], asked)
      if (!ours && groupSaid(page.groups(), asked)) return false
      // Only who is in it can be taken out.
      const said = peopleSaid(here().filter(one => !out || into.has(one.id)), ours?.people ?? asked), meant = optionSaid(text, [...this.#options(), ALL, START])?.option.name
      // "remove Zed" is said about this list; "call Ben" is something else.
      if (!maybe(said).length && meant && !((taken || add) && ['members', 'out', 'remove'].includes(meant))) return false
      for (const one of said.ids) { if (out) into.delete(one); else into.add(one) }
      seen(maybe(said))
      const are = said.ids.length > 1 ? 'are' : 'is'
      this.#ask([said.ids.length && `${this.#names(said.ids)} ${are} ${out ? 'out' : 'in'}.`, unsure(said, out ? ` in ${called}` : ''), away ? `Who else goes out of ${called}?` : `Who else is in ${called}?`].filter(Boolean).join(' '), lines, typed)
      return undefined
    }
    this.#ask(ask || `Who is in ${called}? Press a name, or type one.`, lines, typed)
  }

  /** One group, by what was said, by being the only one, or by asking. `make`: it may be made, too. */
  #which(ask: string, text: string, then: (group: CardGroup) => void, make?: (name: string) => void): void {
    const groups = this.#page.groups(), named = groupMeant(groups, text), name = groupWords(text) || text
    if (named) { then(named); return }
    const here = THIS_GROUP.test(text.trim()), active = here ? groups.find(one => one.id === this.#page.active()) : undefined
    if (active) { then(active); return }
    if (here) text = ''
    if (groups.length === 1 && !text) { then(groups[0]!); return }
    if (!groups.length && !make) { this.#done('There are no groups here yet.'); return }
    this.#ask(text ? `There is no group called ${quoted(name)}. ${ask}` : ask, () => [
      ...this.#page.groups().map(one => ({ label: one.name, note: people(this.#size(one)), press: () => { this.#you(one.name); then(one) } })),
      ...(text && make ? [{ label: `Make the group ${groupName(name)}`, quiet: true, press: () => make(name) }] : []),
    ], typed => this.#means(typed) && !groupMeant(this.#page.groups(), typed) ? false : this.#which(ask, typed, then, make))
  }

  /** People into a group, or out of one. */
  #members({ ids, people: named = '', group = '', rest = '', out: away = false, heard }: Said): void {
    const page = this.#page, groups = page.groups(), all = this.#groupable()
    // "Ada and Ben to Tech meetup", "Ben out of Tech meetup", "Tech meetup", "Ada", "Ada to a group that is not there"
    const split = groupSaid(groups, rest), only = split ? null : groupMeant(groups, rest), missed = split || only ? null : groupMissed(rest)
    const other = missed && (missed.sure || !maybe(peopleSaid(all, rest)).length) ? missed : null, said = split ?? other
    const who = named || (said ? said.people : only ? '' : rest.replace(/\s+out$/i, '')), out = away || !!said?.out
    this.#which(out ? 'Out of which group?' : 'Which group?', group || split?.group.name || only?.name || (other ? other.group || (THIS_TAIL.test(rest) ? 'this group' : '') : ''), one => {
      const where = out ? ` in ${one.name}` : ''
      // Only who is in a group can be taken out of it.
      // Somebody may have been removed while it was asked which group.
      const now = this.#groupable(), still = ids?.filter(id => now.some(each => each.id === id))
      const found: PeopleSaid = still ? { ids: still, missed: [], several: [] } : peopleSaid(out ? now.filter(each => one.of.includes(each.id)) : now, who), told = unsure(found, where)
      if (!found.ids.length || found.several.length) {
        this.#tick(one.name, out ? one.of.filter(id => !found.ids.includes(id)) : [...one.of, ...found.ids], one.id,
          told ? `${told} Who is in ${one.name}?` : out ? `Who is in ${one.name}? Press a name to take them out.` : '', maybe(found), out)
        return
      }
      const names = this.#names(found.ids), are = found.ids.length > 1 ? 'are' : 'is'
      this.#mean(heard, out ? `Take ${names} out of ${one.name}` : `Put ${names} in ${one.name}`, () => {
        const back = this.#undo()
        page.keepGroups(changed(page.groups(), one.id, { of: out ? one.of.filter(id => !found.ids.includes(id)) : [...new Set([...one.of, ...found.ids])] }))
        const now = page.groups().find(each => each.id === one.id)
        this.#done(`${names} ${are} ${out ? 'out of' : 'in'} ${one.name}.${told ? ` ${told}` : ''}`, [
          back,
          ...(now && this.#size(now) ? [{ label: `Open ${one.name}`, press: () => { this.#answers = null; page.activate(one.id) } }] : []),
        ])
      })
    }, out ? undefined : name => { if (ids) this.#tick(groupName(name), ids); else this.#make(name, who) })
  }

  #rename({ group = '', name = '', rest = '', heard }: Said): void {
    const page = this.#page, groups = page.groups()
    let from = group || rest, to = name
    // A group's own name may have a "to" in it: the words before one count only where they are a group.
    if (!group && !groupMeant(groups, rest)) {
      const at = [...rest.matchAll(/\s+(?:to|as)\s+/gi)], named = at.find(each => groupMeant(groups, rest.slice(0, each.index))) ?? at.find(each => THIS_GROUP.test(rest.slice(0, each.index).trim()))
      if (named) { from = rest.slice(0, named.index); to = rest.slice(named.index + named[0].length) }
      else if (at[0]) from = rest.slice(0, at[0].index)
    }
    this.#which('Which group should have a new name?', from, one => {
      const give = (text: string): void => {
        const next = groupName(text), there = groupNamed(page.groups(), next)
        if (!next || (there && there.id !== one.id)) { this.#ask(there ? `There is a group called ${there.name} already. What else could it be called?` : 'What is its new name?', [], given); return }
        this.#mean(heard, `Give ${one.name} the name ${next}`, () => {
          const back = this.#undo()
          page.keepGroups(changed(page.groups(), one.id, { name: next }))
          this.#done(`${one.name} is called ${next} now.`, [back])
        })
      }
      const ask = (): void => this.#ask(`What should ${one.name} be called?`, [], given), given = this.#words(ask, give)
      if (to) give(to)
      else ask()
    })
  }

  #ungroup(text: string): void {
    const page = this.#page
    this.#which('Which group should go?', text, one =>
      this.#ask(`Remove the group ${one.name}? Its people stay in your Hyperdex.`, [
        { label: `Remove the group ${one.name}`, main: true, press: () => {
          const back = this.#undo(`${one.name} is back.`)
          page.keepGroups(page.groups().filter(each => each.id !== one.id))
          this.#done(`The group ${one.name} is gone. Its people are still here.`, [back])
        } },
        { label: `Keep the group ${one.name}`, no: true, press: () => this.#done(`${one.name} stays.`) },
      ], null))
  }

  // ── my card ─────────────────────────────────────────────────────────

  /** One of the cards made here: the only one, or the one that is pressed. */
  #whichCard(then: (id: string) => void): void {
    const mine = this.#page.mine()
    if (mine.length === 1) { then(mine[0]!.id); return }
    this.#ask('Which card?', mine.map(one => ({ label: String(one.card.n ?? ''), note: String(one.card['t'] ?? one.card['o'] ?? ''), press: () => { this.#you(String(one.card.n ?? '')); then(one.id) } })), null)
  }

  #mine(said: CardWords, heard?: boolean, then = (id: string): void => this.#fields(id)): void {
    if (!this.#page.mine().length) { this.#interview(said); return }
    this.#whichCard(id => {
      if (this.#waits(id)) return
      if (Object.keys(said).length) this.#mean(heard, `Change ${listed(CARD_FIELDS.filter(one => said[one.key]).map(one => `your ${one.label.toLowerCase()} to ${String(said[one.key])}`))}`, () => this.#kept(id, { ...this.#page.card(id), ...said }))
      else then(id)
    })
  }

  #edit(): void {
    const edit = (id: string | null): void => { this.#done('Tap a line on the card to change it.'); this.#page.edit(id) }
    if (this.#page.mine().length) this.#whichCard(edit); else edit(null)
  }

  /** An edit on the card itself is not finished: it is carried on with there, and nothing is changed here. */
  #waits(id: string): boolean {
    if (!this.#page.waiting(id)) return false
    this.#ask('You were changing this card, and it is not finished.', [{ label: 'Carry on with it', main: true, press: () => { this.#answers = null; this.#page.edit(id) } }], null)
    return true
  }

  /** "change my title to Captain", "remove my phone number": one thing about one's own card, said whole.
   *  A long sentence may say more than that, where there is a model to read it. */
  #own(text: string): FieldSaid | null {
    const gone = /^(?:remove|delete|clear|take)\s+(?:off\s+)?my\s+(.+?)(?:\s+(?:off|from)(?:\s+my\s+card)?)?$/i.exec(text), field = gone && optionSaid(gone[1]!, FIELD_NAMES)
    if (field && !field.rest) return { key: field.option.name, text: '', sure: true, off: true }
    // "title: Captain"
    const pair = /^([^:]{2,24}):\s+(\S.*)$/.exec(text), named = pair && optionSaid(pair[1]!, FIELD_NAMES)
    if (named && !named.rest) return { key: named.option.name, text: pair![2]!, sure: true }
    const mine = /^(?:(?:change|set|update|make|put|add)\s+(?:my|the)|my)\s+(.+)$/i.exec(text), said = mine && fieldSaid(mine[1]!)
    return said?.sure && (said.text.split(/\s+/).length <= LONG || !this.#reader()) ? said : null
  }

  #ownField({ key, text, off }: FieldSaid): void {
    if (off) { this.#mine({}, false, id => this.#off(id, key)); return }
    const value = worded(key, text), look = key === LOOK && this.#page.looks().find(one => sameWords(one.label, value))
    if (look) this.#mine({}, false, id => this.#kept(id, withLook(this.#page.card(id) ?? {}, look.name)))
    else if (key === LOOK || !value || wrongFor(key, value)) this.#mine({}, false, id => this.#field(id, key, value && wrongFor(key, value)))
    else this.#mine({ [key]: value })
  }

  /** Take one thing off a card. It has a name and a look whatever is said. */
  #off(id: string, key: string): void {
    const { [key]: was, ...rest } = this.#page.card(id) ?? {}
    if (key === LOOK) this.#field(id, key)
    else if (key === 'n') this.#field(id, key, 'A card needs a name. What name goes on it?')
    else if (was) this.#kept(id, rest)
    else this.#done('That is not on your card.')
  }

  /** What a card says, a line each: press one to change it. */
  #fields(id: string, said = 'What would you like to change?'): void {
    const page = this.#page
    const put = ({ key, text, off }: FieldSaid): void => {
      if (off) { this.#off(id, key); return }
      const value = worded(key, text), why = value && wrongFor(key, value)
      if (key === LOOK || !value || why) this.#field(id, key, why)
      else this.#kept(id, { ...page.card(id), [key]: value })
    }
    this.#ask(said, () => [
      ...CARD_FIELDS.map(field => ({ label: field.label, note: String(page.card(id)?.[field.key] ?? '') || 'nothing yet', press: () => { this.#you(field.label); this.#field(id, field.key) } })),
      ...this.#lookLine(page.card(id) ?? {}, () => this.#field(id, LOOK)),
      { label: 'Show my card', main: true, press: () => { this.#answers = null; page.open(id) } },
    ], async typed => {
      const none = foldWords(typed)
      if (NONE.has(none) || PAST.has(none) || ENOUGH.has(none)) { this.#done('Your card is as it was.'); return undefined }
      const field = this.#own(typed) ?? fieldSaid(typed)
      if (field?.sure) { put(field); return undefined }
      if (this.#means(typed)) return false
      const heard = await this.#read(typed, [], MY_FIELDS)
      if (heard === undefined) return undefined
      const words = heard ? cardSaid(heard.said) : {}
      if (Object.keys(words).length) this.#mine(words, true)
      else if (field) put(field)
      else this.#fields(id, 'Press the one you want to change.')
      return undefined
    })
  }

  #lookLine(card: CardWords, press: () => void): InterviewPress[] {
    const looks = this.#page.looks()
    return looks.length > 1 ? [{ label: 'Look', note: (looks.find(one => one.name === (card[LOOK] ?? '')) ?? looks[0]!).label, press }] : []
  }

  /** One thing on a card, asked for. The card is read again when it is
   *  answered: it may have been changed on the card itself meanwhile. */
  #field(id: string, key: string, first = ''): void {
    const page = this.#page, now = (): CardWords => page.card(id) ?? {}, field = CARD_FIELDS.find(one => one.key === key)
    if (!field) {
      const wear = (look: { readonly name: string }): void => this.#kept(id, withLook(now(), look.name))
      this.#ask('Which look?', () => page.looks().map(one => ({ label: one.label, on: (now()[LOOK] ?? '') === one.name, press: () => { this.#you(one.label); wear(one) } })),
        typed => { const look = page.looks().find(one => sameWords(one.label, typed)); return look ? wear(look) : this.#means(typed) ? false : this.#field(id, key) })
      return
    }
    const off = (): InterviewPress[] => now()[key] && key !== 'n' ? [{ label: `Take ${field.label.toLowerCase()} off my card`, press: () => this.#off(id, key) }] : []
    const take = (text: string): void | false => {
      const own = this.#own(text), said = foldWords(text)
      if (own ? own.off || own.key !== key : this.#wish(text)) return false
      if (YES.has(said)) return this.#field(id, key)
      if (NONE.has(said)) return this.#off(id, key)
      if (PAST.has(said) || ENOUGH.has(said)) return this.#done('Your card is as it was.')
      // "change my title", said again, is still the question and no title.
      if (own && !own.text) return this.#field(id, key)
      const value = worded(key, own?.text || text), why = wrongFor(key, value)
      if (why && this.#means(text) && !own) return false
      if (why) this.#ask(why, off, take)
      else this.#kept(id, { ...now(), [key]: value })
      return undefined
    }
    this.#ask(first || `${field.ask}${now()[key] ? ` It says ${quoted(String(now()[key]))} now.` : ''}`, off, take)
  }

  /** A change to one's own card, kept, and the way back from it. */
  #kept(id: string, card: CardWords): void {
    if (this.#waits(id)) return
    const page = this.#page, before = page.card(id) ?? {}, kept = page.keepMine(id, card)
    if ('why' in kept) { this.#done(kept.why); return }
    this.#done('Your card is changed.', [
      { label: 'Show my card', main: true, press: () => { this.#answers = null; page.open(id) } },
      { label: 'Change something else', press: () => this.#fields(id) },
      { label: 'Undo', press: () => { page.keepMine(id, before); this.#done('Your card is as it was.') } },
    ])
  }

  /** A new card, asked for one thing after another. */
  #interview(said: CardWords): void {
    const page = this.#page, card = this.#making = { ...this.#making, ...said }
    this.#again = null
    const finish = (): void => {
      const kept = page.keepMine(null, card as CardWords)
      if ('why' in kept) { this.#done(kept.why); return }
      this.#making = {}
      this.#asked = new Set()
      this.#done('Your card is made.', [
        { label: 'Show my card', main: true, press: () => { this.#answers = null; page.open(kept.id) } },
        { label: 'Show my code', press: () => page.code() },
        { label: 'Change something', press: () => this.#fields(kept.id) },
      ])
    }
    const open = (): InterviewQuestion[] => [
      ...CARD_FIELDS.filter(one => !card[one.key] && (one.key !== 'r' || card['o'])).map(one => ({ name: one.key, ask: one.ask })),
      ...(card[LOOK] || page.looks().length < 2 ? [] : [{ name: LOOK, ask: 'Which look do you like?', choices: () => page.looks().map(one => ({ label: one.label, id: one.name })) }]),
    ]
    const asking = new Interview(this.#chat, {
      open, skip: 'Skip', end: finish,
      take: (name, answer) => {
        const text = worded(name, answer.label)
        if (name === LOOK) {
          const look = page.looks().find(one => one.name === answer.id || sameWords(one.label, text))
          if (!look) return 'Press the look you like, or skip it.'
          card[LOOK] = look.name
          return undefined
        }
        const why = wrongFor(name, text)
        if (why) return why
        if (text) card[name] = text
        return undefined
      },
      last: (_, skip) => [
        ...(card['n'] ? [{ ...skip, no: true }, { label: ENOUGH_LINE, main: true, press: () => { asking.stop(); finish() } }] : []),
        this.#else(),
      ],
    })
    for (const name of this.#asked) asking.passed.add(name)
    this.#asked = asking.passed
    /** Say something, and ask the next thing with it. */
    const on = (told: string): void => {
      const next = open().find(one => !asking.passed.has(one.name))
      asking.next(next && `${told} ${next.ask}`.trim())
    }
    /** Several answers at once: what they filled is said, then the next is asked for. */
    const fill = (words: CardWords): void => {
      Object.assign(card, words)
      on(CARD_FIELDS.filter(one => words[one.key]).map(one => `${one.label}: ${String(words[one.key])}.`).join(' '))
    }
    /** Something about the card was named in the middle of a question. False: it answers that very question. */
    const named = ({ key, text, off }: FieldSaid, about: string): boolean => {
      const value = worded(key, text), look = key === LOOK && page.looks().find(one => sameWords(one.label, value)), why = value && wrongFor(key, value)
      if (off && key !== 'n') { delete card[key]; asking.passed.add(key); on('That is left off.') }
      else if (look) { card[LOOK] = look.name; asking.passed.add(LOOK); on(`Look: ${look.label}.`) }
      else if (key === about && value) return false
      else if (key !== LOOK && value && !why) fill({ [key]: value })
      // Asked for again: what it said is let go, and its question comes round.
      else { delete card[key]; asking.passed.delete(key); on(why || (key === LOOK && value ? `There is no look called ${quoted(value)}.` : '')) }
      return true
    }
    this.#answers = async text => {
      const about = asking.about, words = foldWords(text), line = (which: (one: InterviewPress) => boolean): InterviewPress | undefined => pressed(this.#chat.offered).find(which)
      if (!about) return false
      const skip = (NONE.has(words) || PAST.has(words)) && line(one => !!one.no), end = ENOUGH.has(words) && line(one => one.label === ENOUGH_LINE)
      if (skip || end) { (skip || end as InterviewPress).press(); return undefined }
      // "Yes" and "none" are on nobody's card.
      if (YES.has(words) || NONE.has(words) || PAST.has(words) || ENOUGH.has(words)) { this.#say(about.ask); this.#chat.paint(); return undefined }
      const own = this.#own(text)
      if (own) { if (!named(own, about.name)) await asking.typed(own.text); return undefined }
      if (this.#wish(text)) return false
      // A sentence may answer several at once, where there is a model to read it.
      if (about.name !== LOOK && about.name !== LINE && text.split(/\s+/).length > LONG) {
        const heard = await this.#read(text, [], MY_FIELDS, about.ask)
        if (heard === undefined || asking.about !== about) return undefined
        // What was said already stays, but for what is asked now.
        const found = Object.fromEntries(Object.entries(heard ? cardSaid(heard.said) : {}).filter(([key]) => key === about.name || !card[key])) as CardWords
        if (Object.keys(found).length) { fill(found); return undefined }
      }
      await asking.typed(text)
      return undefined
    }
    if (Object.keys(said).length) on(CARD_FIELDS.filter(one => said[one.key]).map(one => `${one.label}: ${String(said[one.key])}.`).join(' '))
    else asking.next()
  }

  // ── this app ────────────────────────────────────────────────────────

  /** What a setting is and what it could be, a line each. `to`: the one that was named with it. */
  #setting(key: string, to = ''): void {
    const page = this.#page, now = (): CardSetting | undefined => page.settings().find(each => each.key === key), one = now()
    if (!one) return
    const set = async (choice: CardChoice): Promise<void> => {
      const was = now()?.choices.find(each => each.on)
      await page.setting(key, choice.key)
      const is = now()
      if (is) this.#done(`${is.label} is set to ${is.value}.`, was && was.label !== is.value ? [{ label: 'Undo', press: () => { void set(was) } }] : [])
    }
    const named = to && one.choices.find(each => sameWords(each.label, to.replace(/^(?:to|is)\s+/i, '')))
    if (named && !named.on) {
      this.#ask(`${one.label}: change it from ${one.value} to ${named.label}?`, [
        { label: `Set it to ${named.label}`, main: true, press: () => { void set(named) } },
        { label: `Leave it at ${one.value}`, no: true, press: () => this.#done(`It stays at ${one.value}.`) },
      ], null)
    } else {
      this.#ask(`${one.label} is set to ${one.value}.`, one.choices.map(each => ({ label: each.label, on: each.on, press: () => { this.#you(each.label); void set(each) } })), null)
    }
  }

  #domain(typed: string): void {
    const text = typed.replace(/^(?:is|to)\s+/i, ''), told = text && this.#page.domain?.(text)
    if (told) { this.#reading(told); return }
    this.#ask(text ? 'That is not a domain\u2019s address. It looks like yourname.com.' : 'What is your domain? Type the address you run, such as yourname.com.', [],
      next => !ADDRESS.test(next) && this.#means(next) ? false : this.#domain(next))
  }

  #reads(on: boolean): void {
    this.#page.readers(on)
    this.#readerNote()
    this.#done(on ? 'What you type here is read by your AI provider, so you can say things your own way.' : 'What you type stays on this device. Press the lines, or use their words.')
  }

  #reader(): InterviewReader | null { return this.#page.reads() ? this.#page.reader() : null }
  /** What stands over the box. */
  #noted = ''

  /** Who reads what is typed, said where it is typed, with the way to stop it. */
  #readerNote(): void {
    this.#chat.note(this.#noted = noteOf(this.#reader()), { label: 'Stop', quiet: true, press: () => this.#reads(false) })
  }

  // ── saying and asking ───────────────────────────────────────────────

  #say(text: string): void {
    const { said } = this.#chat
    if (said.at(-1)?.by === 'app' && said.at(-1)?.text === text) return
    this.#chat.app(text)
    if (said.length > SAID_MOST) said.splice(0, said.length - SAID_MOST)
  }
  /** What the person said; a line typed in its own words is said once. */
  #you(text: string): void {
    const last = this.#chat.said.at(-1)
    if (last?.by !== 'you' || !sameWords(last.text, text)) this.#chat.you(text)
  }

  #else(): InterviewPress { return { label: START.label, quiet: true, press: () => this.#start() } }

  /** `back`: with the way back to what it opens on. */
  #offer(lines: Lines, back = true): void {
    this.#left?.()
    this.#again = typeof lines === 'function' ? () => this.#offer(lines, back) : null
    const now = typeof lines === 'function' ? lines() : lines
    this.#chat.offer(back ? [...now, this.#else()] : now)
  }

  /** Ask, and say what typed words answer; null: they may be anything. */
  #ask(text: string, lines: Lines, answers: Answers | null): void {
    this.#answers = answers
    this.#say(text)
    this.#offer(lines)
    this.#chat.paint()
  }

  /** Answers that are kept as they are typed: "yes" is none, and "none" is nothing to keep. */
  #words(again: () => void, keep: (text: string) => void): Answers {
    return text => {
      const said = foldWords(text)
      if (this.#wish(text)) return false
      if (YES.has(said)) again()
      else if (NONE.has(said) || PAST.has(said) || ENOUGH.has(said)) this.#start()
      else keep(text)
      return undefined
    }
  }

  /** It is done, and what may come after it. */
  #done(text: string, lines: readonly InterviewPress[] = []): void { this.#ask(text, lines, null) }

  /** Something that leaves this page or opens a file: said first, done by a press. */
  #out(text: string, label: string, act: () => void): void {
    this.#ask(text, [{ label, main: true, press: () => { this.#answers = null; act() } }], null)
  }
}

const words = (...all: readonly string[]): ReadonlySet<string> => new Set(all.map(foldWords))
const YES = words('yes', 'y', 'yep', 'yeah', 'yes please', 'ok', 'okay', 'sure', 'do it', 'go ahead')
const NO = words('no', 'n', 'nope', 'no thanks', 'no thank you', 'not now')
/** Nothing goes there. */
const NONE = words('none', 'nothing', 'not applicable', 'i have none', "i don't have one", 'i do not have one', 'remove it', 'delete it', 'clear it', 'take it off', 'leave it empty', 'leave it blank')
/** On to the next, and this stays as it is. */
const PAST = words('skip', 'pass', 'skip it', 'skip this', 'next', 'leave it', 'keep it', "i don't know", 'i do not know', "i don't remember", 'i do not remember')
const NOBODY = words('nobody', 'nobody else', 'no one', 'no one else')
/** Enough was said. */
const ENOUGH = words('done', 'finished', 'that is all', "that's all", 'thats all', 'that is it', "that's it", 'thats it', 'nothing else', 'no more')
const ENOUGH_LINE = 'That is all: make my card'
const EDIT_LINE = 'Edit on the card itself'
/** More words than one answer has. */
const LONG = 5
/** A card's link, or a domain that stands alone. */
const ADDRESS = /^(?:https?:\/\/\S+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/?(?:#\S+)?)$/i
const PARTS = ['People', 'Groups', 'My card', 'This app']
const ALL: InterviewOption = { name: 'all', label: 'List all options', ways: ['all options', 'options', 'settings', 'everything', 'what can you do', 'what can i do'] }
const START: InterviewOption = { name: 'start', label: 'Something else', ways: ['cancel', 'back', 'go back', 'stop', 'start again', 'menu', 'show the short list', 'forget it', 'never mind', 'nevermind', 'hello', 'hi', 'thanks', 'thank you'] }

const pressed = (lines: readonly (InterviewPress | string)[]): InterviewPress[] => lines.filter(one => typeof one !== 'string')

const READER_OFF = ['stop reading', 'stop reading what i type', 'stop ai', 'stop the ai', 'turn off ai', 'turn off the ai', 'do not read what i type', 'don\u2019t read what i type', 'stop ai reading']
const READER_ON = ['let ai read', 'let the ai read', 'turn on ai', 'turn on the ai', 'read what i type']
/** What is looked for, without the mark a question or a sentence ends on. */
const sought = (text: string): string => text.replace(/[?!]+$|(?<=\p{L}{2})\.+$/u, '').trim()
/** Asked to be shown or told about: it may be anything, and is somebody only where somebody fits. */
const VAGUE = /^(?:what|show|open)\b/i
/** A group that is not named: the one that is the active one, or the only one. */
const THIS_GROUP = /^(?:(?:from|of|in|to|into|out of)\s+)?(?:(?:this|that|the|my|the current|the active)(?:\s+(?:group|one))?|group)$/i
const THIS_TAIL = /\s(?:this|that|the|my|the current|the active)\s+(?:group|one)$/i
const LEAVE = words('info', 'close', 'close the chat', 'exit', 'leave')
/** When somebody was met is not who they are, and is not kept. */
const WHEN = /\s+(?:yesterday|today|tonight|just now|earlier|last (?:night|week|month|year)|this (?:morning|afternoon|evening|week))(?=\s+(?:at|in|on)\s|$)/i
/** "with Ben", "to Ben": who gets a card is chosen where it is sent. */
const TO_SOMEBODY = /(?:^|\s+)(?:with|to)\s+.+$/i
/** The Hyperdex as people call it, which is no group of theirs. */
const FROM_MINE = /\s+(?:from|out of|off)\s+(?:my|the)\s+(?:hyperdex|list|cards)$/i
const INTO_MINE = /^(?:save|add|put|keep)\s+((.+?)\s+(?:to|in|into)\s+(?:(?:my\s+)?(?:phone\s+)?contacts|my\s+(?:hyperdex|list|cards)))$/i
const THAT = words('it', 'him', 'her', 'them', 'that', 'this')
/** Words that say a line on offer in short: "keep him" is "Keep Ben Okafor". */
const nearly = (said: string, { label, no }: InterviewPress, groups: readonly CardGroup[] = []): boolean => {
  const [verb, ...rest] = said.split(' '), line = foldWords(label).split(' '), ofGroup = groups.some(one => (' ' + foldWords(label)).endsWith(' ' + foldWords(one.name)))
  return verb === line[0] && (rest.length > 0 || !!no) && rest.every(word => line.includes(word) || THAT.has(word) || word === 'the' || (ofGroup && word === 'group')) && (!rest.length || rest.some(word => word !== 'the'))
}

const withLook = (card: CardWords, look: string): CardWords => {
  const { [LOOK]: _, ...rest } = card
  return look ? { ...rest, [LOOK]: look } : rest
}

const FIELD_NAMES: readonly InterviewOption[] = [...CARD_FIELDS.map(one => ({ name: one.key, label: one.label, ways: one.ways })), { name: LOOK, label: 'Look', ways: ['theme', 'template'] }]
const wrongFor = (key: string, text: string): string => CARD_FIELDS.find(one => one.key === key)?.wrong?.(text) ?? ''
/** An answer as a card keeps it. A phone's keyboard and dictation end it with a full stop; "Ltd." keeps its own. */
const worded = (key: string, text: string): string => {
  const plain = text.replace(/\s+/g, ' ').trim()
  return plain.replace(CARD_FIELDS.some(one => one.key === key && one.wrong) ? /\.+$/ : /(?<=\p{L}{4})\.$/u, '').slice(0, FIELD_MOST)
}

interface FieldSaid {
  readonly key: string
  readonly text: string
  /** It can hardly mean anything else. */
  readonly sure: boolean
  /** It is to be taken off. */
  readonly off?: boolean
}

/** One thing on a card and what it should say: "title to Captain", "phone +1 555 0101". */
function fieldSaid(text: string): FieldSaid | null {
  const named = optionSaid(text, FIELD_NAMES)
  if (!named) return null
  const key = named.option.name, joined = /^(?:to|is|as|should be|should say)\s+(.+)$/i.exec(named.rest), said = joined?.[1] ?? named.rest
  const fits = CARD_FIELDS.some(one => one.key === key && one.wrong && !one.wrong(said))
  return { key, text: said, sure: !named.rest || !!joined || fits || /^[\p{L}\s-]+:\s/u.test(text) }
}

/** The card's own words out of what a model heard. */
function cardSaid(said: InterviewHeard['said']): CardWords {
  const card: Record<string, string> = {}
  for (const field of CARD_FIELDS) {
    const text = worded(field.key, said[`my ${field.label.toLowerCase()}`]?.[0] ?? '')
    if (text && !field.wrong?.(text)) card[field.key] = text
  }
  return card as CardWords
}
