// scripts/business-card/card-chat.spec.ts
// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { InterviewHeard } from '../../hypercomb-essentials/src/interview/interview-options.js'
import type { InterviewReader } from '../../hypercomb-essentials/src/interview/interview-read.js'
import { CardChat, type CardPage, type CardWords } from './card-chat.js'
import type { CardGroup, CardPerson } from './groups.js'

const PEOPLE: CardPerson[] = [
  { id: 'site', name: 'Site Owner', company: '', title: '', met: '' },
  { id: 'd1', name: 'Ada Moreno', company: 'Northwind', title: 'Designer', met: 'Tech meetup' },
  { id: 'd2', name: 'Ben Okafor', company: 'Okafor Electric', title: 'Electrician', met: 'Tech meetup' },
  { id: 'd3', name: 'Chloe Tan', company: 'Tan Studio', title: 'Founder', met: '' },
]
const PRIVATE = ['Ada', 'Moreno', 'Ben', 'Okafor', 'Chloe', 'Northwind', '555 0101', 'Makers']

let view: HTMLElement, groups: CardGroup[], mine: { id: string; card: CardWords }[], people: CardPerson[], active: string | null
const ENTRANCE = ['Starts', 'Always', 'Never']
let entrance = 0
let reader: InterviewReader | null, sent: unknown[], page: CardPage & Record<string, unknown>, chat: CardChat

function start(over: Partial<CardPage> = {}): void {
  page = {
    people: () => people,
    card: (id: string) => mine.find(one => one.id === id)?.card ?? (people.some(one => one.id === id)
      ? { n: people.find(one => one.id === id)!.name, ...(id === 'd2' ? { p: '+1 555 0101' } : { e: `${id}@example.com` }) } : null),
    mine: () => mine, shares: () => true, groups: () => groups,
    keepGroups: vi.fn((next: readonly CardGroup[], on?: string | null) => { groups = [...next]; if (on !== undefined) active = on; else if (!groups.some(one => one.id === active)) active = null }),
    active: () => active, activate: vi.fn((id: string | null) => { active = id }),
    open: vi.fn(), keep: vi.fn((text: string) => /^https:|\.(?:example|io)$/.test(text) && Promise.resolve('Kept by its address.')), tell: vi.fn(), scan: vi.fn(), dial: (card: CardWords) => String(card['p'] ?? '').replace(/[^+\d]/g, ''),
    call: vi.fn(), write: vi.fn(), contacts: vi.fn(), pass: vi.fn(), met: vi.fn(),
    remove: vi.fn((id: string) => { people = people.filter(one => one.id !== id) }), updates: () => [], update: vi.fn(), code: vi.fn(), share: vi.fn(),
    keepMine: vi.fn((id: string | null, card: CardWords) => {
      if (id) mine = mine.map(one => one.id === id ? { id, card } : one)
      else mine = [...mine, { id: `c${mine.length + 1}`, card: { ...card } }]
      return { id: id ?? mine.at(-1)!.id }
    }),
    waiting: () => false, edit: vi.fn(), looks: () => [{ name: '', label: 'Honeycomb Edge' }, { name: 'emerald', label: 'Emerald' }], domain: null,
    list: vi.fn(), settings: () => [{ key: 'entrance', label: 'Card entrance', value: ENTRANCE[entrance]!, choices: ENTRANCE.map((label, at) => ({ key: String(at), label, on: at === entrance })) }],
    setting: vi.fn((_key: string, choice: string) => { entrance = Number(choice) }), save: vi.fn(), bring: vi.fn(), how: vi.fn(),
    keeps: () => true, reader: () => reader, reads: () => true, readers: vi.fn(), ...over,
  } as typeof page
  view = document.createElement('section')
  document.body.replaceChildren(view)
  chat = new CardChat(view, 'card-chat', page)
  chat.open()
}

const lines = (): string[] => [...view.querySelectorAll('.card-chat-lines .card-chat-press')].map(one => one.firstChild!.textContent!)
/** Everything that was said, whose words first. */
const talk = (): string[] => [...view.querySelectorAll<HTMLElement>('.card-chat-log p')].map(one => `${one.dataset['by']}: ${one.textContent}`)
const said = (): string => [...view.querySelectorAll('.card-chat-log p[data-by="app"]')].at(-1)!.textContent!
const press = (label: string): void => {
  const line = [...view.querySelectorAll<HTMLButtonElement>('.card-chat-press')].find(one => one.firstChild!.textContent === label)
  if (!line) throw new Error(`no line "${label}" in ${lines().join(' / ')}`)
  line.click()
}
const type = async (text: string): Promise<void> => {
  chat.box.value = text
  view.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
  await settle()
}
const settle = async (): Promise<void> => { for (let turn = 0; turn < 12; turn++) await Promise.resolve() }

beforeEach(() => {
  people = PEOPLE; groups = []; mine = []; active = null; reader = null; sent = []; entrance = 0
  start()
})

describe('what it opens on', () => {
  it('offers five common things and the way to all of them, a line each', () => {
    expect(lines()).toEqual(['Find someone', 'Keep someone\u2019s card', 'Make a group', 'Show my code', 'Make my card', 'List all options'])
  })

  it('lists every option once, each on its own line', () => {
    press('List all options')
    const all = lines()
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBeGreaterThan(15)
    expect(all.at(-1)).toBe('Show the short list')
    press('Show the short list')
    expect(lines()).toHaveLength(6)
  })

  it('still offers five with nobody here yet', () => {
    people = []
    start()
    expect(lines()).toHaveLength(6)
    expect(lines()).not.toContain('Find someone')
  })

  it('says so where nothing is kept', () => {
    start({ keeps: () => false })
    expect(said()).toContain('forgets what you add')
  })

  it('stays where it was left', () => {
    press('Find someone')
    chat.open()
    expect(said()).toContain('Who are you looking for')
    chat.open('group')
    expect(said()).toContain('Who are you looking for')   // no groups yet: nothing to change to
  })
})

describe('people', () => {
  it('finds, and a press opens the card', async () => {
    await type('find northwind')
    press('Open Ada\u2019s card')
    expect(page.open).toHaveBeenCalledWith('d1')
  })

  it('calls only on a press, or on a yes to it', async () => {
    await type('call Ben')
    expect(page.call).not.toHaveBeenCalled()
    await type('yes')
    expect(page.call).toHaveBeenCalledWith('d2')
  })

  it('removes nobody until it is said again', async () => {
    await type('remove Ada')
    expect(page.remove).not.toHaveBeenCalled()
    await type('no')
    expect(page.remove).not.toHaveBeenCalled()
    await type('remove Ada')
    press('Remove Ada Moreno')
    expect(page.remove).toHaveBeenCalledWith('d1')
  })

  it('takes somebody out of a group, not off the device, when a group is named', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }]
    await type('remove Ada from Makers')
    expect(page.remove).not.toHaveBeenCalled()
    expect(groups[0]!.of).toEqual(['d2'])
    press('Undo')
    expect(groups[0]!.of).toEqual(['d1', 'd2'])
  })

  it('notes where they met, in one sentence or in two answers', async () => {
    await type('I met Chloe at the harbour')
    expect(page.met).toHaveBeenCalledWith('d3', 'the harbour')
    await type('note where I met someone')
    press('Chloe Tan')
    await type('A train')
    expect(page.met).toHaveBeenLastCalledWith('d3', 'A train')
  })

  it('keeps a card from an address typed on its own', async () => {
    await type('ada.example')
    expect(page.keep).toHaveBeenCalledWith('ada.example')
  })
})

describe('groups', () => {
  it('makes one from people who were met in the same place', () => {
    press('Make a group')
    press('Tech meetup')
    press('Chloe Tan')
    press('Done: 3 people')
    expect(groups).toEqual([{ id: 'g1', name: 'Tech meetup', of: ['d1', 'd2', 'd3'] }])
    press('Open Tech meetup')
    expect(page.activate).toHaveBeenCalledWith('g1')
  })

  it('makes one in a sentence, and never puts the site\u2019s own card in it', async () => {
    await type('make a group Makers with Ada and Site Owner')
    expect(said()).toBe('I did not find \u201cSite Owner\u201d. Who else is in Makers?')
    expect(lines()).not.toContain('Site Owner')
    await type('take out Ada')
    await type('Ben')
    await type('done')
    expect(groups).toEqual([{ id: 'g1', name: 'Makers', of: ['d2'] }])
  })

  it('goes on with the group there is when the name is taken', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]
    await type('make a group makers')
    expect(said()).toContain('There is a group called Makers already')
    press('Ben Okafor')
    press('Done: 2 people')
    expect(groups).toEqual([{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }])
  })

  it('changes group by a press or by its name, and back to everyone', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }, { id: 'g2', name: 'Friends', of: ['d3'] }]
    start()
    press('Change group')
    expect(lines().slice(0, 3)).toEqual(['Everyone', 'Makers', 'Friends'])
    press('Friends')
    expect(page.activate).toHaveBeenLastCalledWith('g2')
    await type('switch to makers')
    expect(page.activate).toHaveBeenLastCalledWith('g1')
    await type('change group everyone')
    expect(page.activate).toHaveBeenLastCalledWith(null)
  })

  it('renames and removes one, each with a way back', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]
    await type('rename Makers to Builders')
    expect(groups[0]!.name).toBe('Builders')
    press('Undo')
    expect(groups[0]!.name).toBe('Makers')
    await type('remove a group')
    expect(groups).toHaveLength(1)
    press('Remove the group Makers')
    expect(groups).toHaveLength(0)
    press('Undo')
    expect(groups[0]!.of).toEqual(['d1'])
  })

  it('hears another wish in the middle of a question', async () => {
    press('Make a group')
    press('Tech meetup')
    await type('call Ben')
    expect(said()).toContain('Ben Okafor')
    expect(lines()).toContain('Call Ben Okafor')
  })
})

describe('my card', () => {
  it('asks one thing after another and makes it', async () => {
    press('Make my card')
    expect(lines()).toEqual(['Something else'])   // a card needs a name
    await type('Sam Rivers')
    press('Skip')
    await type('Boats')
    press('Skip')
    await type('nowhere')
    expect(said()).toContain('not a web address')
    await type('sam.example')
    press('That is all: make my card')
    expect(mine).toEqual([{ id: 'c1', card: { n: 'Sam Rivers', b: 'Boats', w: 'sam.example' } }])
  })

  it('keeps what was said when it is left half way', async () => {
    press('Make my card')
    await type('Sam Rivers')
    press('Something else')
    press('Make my card')
    expect(said()).toContain('title')
  })

  it('changes one thing at a time, with a way back', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers', t: 'Builder', h: 'emerald' } }]
    start()
    press('Change my card')
    press('Title')
    await type('Captain')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', t: 'Captain', h: 'emerald' })
    press('Undo')
    expect(mine[0]!.card['t']).toBe('Builder')
    await type('change my card')
    press('Look')
    press('Honeycomb Edge')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', t: 'Builder' })
  })
})

describe('a model that reads what is typed', () => {
  const answers = (heard: InterviewHeard | null): void => {
    reader = { by: 'openrouter', read: async (ask, text, asked) => { sent.push({ ask, text, asked }); return heard } }
  }

  it('is sent what was typed and what can be done, and nobody who is kept', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    answers(null)
    start()
    press('List all options')
    await type('call Ben')
    await type('could you help me with this please')
    press('Change my card')
    await type('something is wrong with it')
    expect(sent.length).toBeGreaterThan(1)
    const all = JSON.stringify(sent)
    for (const name of PRIVATE) expect(all).not.toContain(name)
    expect(view.querySelector('.card-chat-told')!.textContent).toContain('OpenRouter reads what you type here')
  })

  it('may choose an option, and still changes nothing without a press', async () => {
    answers({ option: 'remove', said: { people: ['Ada'] }, ask: '' } as InterviewHeard)
    start()
    await type('I never want to see that designer again')
    expect(page.remove).not.toHaveBeenCalled()
    expect(lines()[0]).toBe('Remove Ada Moreno')

    answers({ option: 'setting:entrance', said: {}, ask: '' } as InterviewHeard)
    start()
    await type('it should not move when I open it')
    expect(page.setting).not.toHaveBeenCalled()
    expect(said()).toBe('Card entrance is set to Starts.')
    press('Never')
    expect(page.setting).toHaveBeenCalledWith('entrance', '2')
  })

  it('fills several answers of my card from one sentence', async () => {
    answers({ option: '', said: { 'my name': ['Sam Rivers'], 'my title': ['Captain'], 'my email': ['not one'] }, ask: '' } as InterviewHeard)
    start()
    press('Make my card')
    await type('hello I am Sam Rivers and I am a captain')
    expect(said()).toContain('What do you make or do')
    press('That is all: make my card')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', t: 'Captain' })
  })
})

describe('yes and no', () => {
  it('never take a line by its place: no to somebody who was found calls nobody', async () => {
    for (const no of ['no', 'No.', 'no thanks!']) {
      await type('find Ben')
      await type(no)
    }
    await type('find Ada')
    await type('n')
    expect(page.call).not.toHaveBeenCalled()
    expect(page.write).not.toHaveBeenCalled()
    expect(said()).toBe('What would you like to do?')
  })

  it('answer only what is asked now, never the question before it', async () => {
    await type('remove Ada')
    await type('make my card')
    await type('Sam Rivers')
    for (const yes of ['sure', 'ok', 'Yes.']) await type(yes)
    expect(page.remove).not.toHaveBeenCalled()
    expect(mine).toEqual([])
    expect(said()).toBe('What is your title?')

    await type('something else')
    await type('find Ben')
    await type('make my card')
    await type('no')   // skips the title
    expect(page.call).not.toHaveBeenCalled()
    expect(said()).toContain('What do you make or do')
  })

  it('no longer reach back to an undo that was offered before', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]
    await type('remove the group Makers')
    await type('yes')
    expect(groups).toEqual([])
    await type('make my card')
    await type('undo')
    expect(groups).toEqual([])
  })
})

describe('a card asked for in words', () => {
  it('takes every line typed: skip, and that is all', async () => {
    await type('make my card')
    await type('Sam Rivers.')
    await type('skip')
    await type('Skip.')
    await type('none')
    expect(said()).toContain('website')
    await type('that is all')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers' })
  })

  it('says every answer once', async () => {
    press('Make my card')
    await type('Sam Rivers')
    await type('Captain')
    expect(talk().slice(-5)).toEqual(['you: Make my card', 'app: What name goes on your card?', 'you: Sam Rivers', 'app: What is your title?', 'you: Captain'].concat('app: What do you make or do, in one line?').slice(-5))
    expect(talk().filter(one => one === 'you: Sam Rivers')).toHaveLength(1)
  })

  it('takes what is said about another thing for that thing', async () => {
    press('Make my card')
    await type('my name is Sam Rivers')
    await type('my website is sam.example')
    expect(said()).toBe('Website: sam.example. What is your title?')
    await type('that\u2019s it')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', w: 'sam.example' })
  })

  it('changes one thing in a sentence, with no model', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    start()
    await type('change my title to Captain.')
    expect(mine[0]!.card['t']).toBe('Captain')
    await type('my phone number is +1 555 0199')
    expect(mine[0]!.card['p']).toBe('+1 555 0199')
    await type('set my email to nowhere')
    expect(said()).toContain('not an email address')
    await type('sam@sam.example')
    expect(mine[0]!.card['e']).toBe('sam@sam.example')
    await type('change my look to emerald')
    expect(mine[0]!.card['h']).toBe('emerald')
    press('Change something else')
    await type('company to Harbour Ltd.')
    expect(mine[0]!.card['o']).toBe('Harbour Ltd.')
    press('Change something else')
    await type('call Ben')
    expect(lines()[0]).toBe('Call Ben Okafor')
  })

  it('never puts an old card over a newer one', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers', p: '1111' } }]
    start()
    press('Change my card')
    press('Title')
    mine = [{ id: 'c1', card: { n: 'Sam Rivers', p: '2222' } }]   // changed on the card itself meanwhile
    await type('Captain')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', p: '2222', t: 'Captain' })
  })

  it('asks which of two cards is meant', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }, { id: 'c2', card: { n: 'Sam the Sailor' } }]
    start()
    await type('edit on the card itself')
    expect(page.edit).not.toHaveBeenCalled()
    press('Sam the Sailor')
    expect(page.edit).toHaveBeenCalledWith('c2')
    await type('change my title to Captain')
    press('Sam Rivers')
    expect(mine.map(one => one.card['t'])).toEqual(['Captain', undefined])
  })
})

describe('who is meant', () => {
  const twins: CardPerson[] = [
    { id: 'd1', name: 'Ada Moreno', company: 'Northwind', title: '', met: '' },
    { id: 'd2', name: 'Ada Moreno', company: 'Southwind', title: '', met: '' },
    { id: 'd3', name: 'Sam', company: 'Boats', title: '', met: '' },
    { id: 'd4', name: 'Samantha Reed', company: 'Samsung', title: '', met: '' },
    { id: 'd5', name: 'Sam', company: 'Boats', title: '', met: '', address: 'https://sam.example/' },
  ]

  it('never takes the first of two with one name', async () => {
    people = twins
    start()
    await type('remove Ada')
    await type('Ada Moreno')
    expect(said()).toBe('2 are called Ada Moreno. Press the one you mean.')
    view.querySelectorAll<HTMLButtonElement>('.card-chat-press')[1]!.click()
    expect(said()).toContain('Remove Ada Moreno, Southwind, from your Hyperdex?')
    await type('yes')
    expect(page.remove).toHaveBeenCalledExactlyOnceWith('d2')
    // Two who share a company as well are told apart by where their card came from.
    await type('find boats')
    expect([...view.querySelectorAll('.card-chat-press small')].map(one => one.textContent)).toEqual(['Boats, from a link', 'Boats, sam.example'])
  })

  it('puts the one that was pressed in a group, and nobody else of that name', async () => {
    people = twins; groups = [{ id: 'g1', name: 'Makers', of: [] }]
    start()
    await type('find Southwind')
    press('Put Ada in a group')
    expect(groups[0]!.of).toEqual(['d2'])
  })

  it('asks where a name fits more than one, and adds nobody before', async () => {
    people = twins; groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]
    start()
    await type('add Sam to Makers')
    expect(groups[0]!.of).toEqual(['d1'])
    expect(said()).toContain('2 people fit \u201cSam\u201d. Press the one you mean.')
    expect(lines()).toContain('Samantha Reed')
    // Said of the list that is open, it is that list's; nothing is kept before Done.
    press('Samantha Reed')
    await type('take Samantha out of Makers')
    expect(said()).toContain('Samantha Reed is out.')
    press('Something else')
    // Only one Ada is in it, so there is nothing to ask when that one goes.
    await type('take Ada out of Makers')
    expect(groups[0]!.of).toEqual([])
  })

  it('finds a company that is called like an address before it goes there', async () => {
    people = [{ id: 'd1', name: 'Ada Moreno', company: 'Crate.io', title: '', met: '' }]
    start()
    await type('crate.io')
    expect(page.keep).not.toHaveBeenCalled()
    expect(said()).toContain('Ada Moreno')
    await type('https://crate.io')
    expect(page.keep).toHaveBeenCalledWith('https://crate.io')
  })

  it('finds two who are named together, and does things to them one at a time', async () => {
    await type('find Ada and Ben')
    expect(lines().slice(0, 2)).toEqual(['Ada Moreno', 'Ben Okafor'])
    await type('remove Ada and Ben')
    expect(said()).toBe('One at a time. Who should be removed?')
    expect(lines().slice(0, 2)).toEqual(['Ada Moreno', 'Ben Okafor'])
  })

  it('says what somebody has not got, not that they are not here', async () => {
    await type('call Ada')
    expect(said()).toBe('Ada Moreno has no phone number on their card.')
  })

  it('leaves out the person\u2019s own domain where others are meant', async () => {
    people = [{ id: 'd9', name: 'Sam Rivers', company: '', title: '', met: '', me: true }, ...PEOPLE]
    start()
    press('List all options')
    press('Note where I met someone')
    expect(lines()).not.toContain('Sam Rivers')
    await type('find Sam')
    expect(lines().join()).not.toContain('Note where')
  })

  it('passes on somebody else\u2019s card when it is theirs that is named', async () => {
    await type('share Ada\u2019s card')
    expect(lines()[0]).toBe('Pass on Ada Moreno\u2019s card')
    await type('share my card')
    press('Share my card')
    expect(page.share).toHaveBeenCalled()
    expect(page.pass).not.toHaveBeenCalled()
  })
})

describe('groups said in words', () => {
  beforeEach(() => { groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }]; start() })

  it('takes out whoever is asked to be out, however it is said', async () => {
    for (const out of ['remove Ada in Makers', 'delete Ada from Makers', 'take out Ada from Makers', 'take Ada out']) {
      groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }]
      await type(out)
      expect(groups[0]!.of, out).toEqual(['d2'])
    }
    expect(page.remove).not.toHaveBeenCalled()
  })

  it('never puts anybody in another group than the one that was named', async () => {
    await type('add Ben and Ada to Friends')
    expect(groups).toEqual([{ id: 'g1', name: 'Makers', of: ['d1'] }])
    expect(said()).toContain('There is no group called \u201cFriends\u201d')
    press('Make the group Friends')
    press('Done: 2 people')
    expect(groups[1]).toEqual({ id: 'g2', name: 'Friends', of: ['d1', 'd2'] })
    await type('take Ada out of Enemies')
    expect(groups[0]!.of).toEqual(['d1'])
    expect(lines()).not.toContain('Make the group Enemies')
  })

  it('says who was named and is not here', async () => {
    await type('add Ben and Zoe to Makers')
    expect(groups[0]!.of).toEqual(['d1', 'd2'])
    expect(said()).toBe('Ben Okafor is in Makers. I did not find \u201cZoe\u201d.')
    await type('make a group with Ada and Ben called Friends')
    expect(said()).toContain('Who is in Friends')
    press('Done: 2 people')
    expect(groups[1]!.name).toBe('Friends')
    await type('make a group Sailors with Zoe')
    expect(said()).toBe('I did not find \u201cZoe\u201d. Who else is in Sailors?')
  })

  it('knows a group by its name alone', async () => {
    await type('Makers.')
    expect(page.activate).toHaveBeenLastCalledWith('g1')
    await type('who is in Makers')
    expect(said()).toBe('Who is in Makers? Press a name, or type one.')
    await type('delete Makers')
    expect(said()).toContain('Remove the group Makers?')
    people = [...PEOPLE, { id: 'd8', name: 'Makers', company: '', title: '', met: '' }]
    await type('delete Makers')
    expect(said()).toBe('Which do you mean?')
    press('The group Makers')
    expect(said()).toContain('Remove the group Makers?')
  })

  it('is finished with "no" and its like, and keeps who was named', async () => {
    for (const enough of ['no', 'nobody else', 'that\u2019s it.', 'Done.']) {
      groups = []
      await type('make a group Fair with Ada')
      await type('Ben')
      await type(enough)
      expect(groups, enough).toEqual([{ id: 'g1', name: 'Fair', of: ['d1', 'd2'] }])
    }
    press('Undo')
    expect(groups).toEqual([])
  })

  it('hears a new name with a "to" in it', async () => {
    groups = [{ id: 'g1', name: 'Road to Rio', of: ['d1'] }, { id: 'g2', name: 'Makers', of: [] }]
    await type('rename Road to Rio to Way to Rome')
    expect(groups[0]!.name).toBe('Way to Rome')
    await type('rename Nobody to Rio')
    expect(said()).toContain('There is no group called \u201cNobody\u201d')
    press('Makers')
    expect(groups[1]!.name).toBe('Makers')
    expect(said()).toBe('What should Makers be called?')
  })

  it('gives back the group that was active, too', async () => {
    active = 'g1'
    await type('remove the group Makers')
    press('Remove the group Makers')
    expect(active).toBeNull()
    press('Undo')
    expect(active).toBe('g1')
    expect(page.activate).not.toHaveBeenCalled()
  })

  it('makes the first one out of "add Ada to Friends"', async () => {
    groups = []
    start()
    await type('add Ada to Friends')
    press('Done: 1 person')
    expect(groups).toEqual([{ id: 'g1', name: 'Friends', of: ['d1'] }])
  })

  it('makes no more than are kept, whichever way it is asked', async () => {
    groups = Array.from({ length: 64 }, (_, at) => ({ id: `g${at + 1}`, name: `Group ${at + 1}`, of: [] }))
    await type('find Tech meetup')
    press('Make a group of these 2')
    expect(said()).toBe('64 groups is the most kept here.')
  })
})

describe('what is not an answer', () => {
  it('is something else that can be done here', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    start()
    for (const ask of ['Keep someone\u2019s card', 'Change my card']) {
      press(ask)
      await type('find Ben')
      expect(said(), ask).toContain('Ben Okafor')
      await type('something else')
    }
    press('Find someone')
    await type('everything.')
    expect(said()).toBe('This is everything I can do.')
  })

  it('leaves with "forget it", and looks for nobody called that', async () => {
    people = [{ id: 'd1', name: 'Ada Smith', company: '', title: '', met: '' }]
    start()
    for (const word of ['forget it', 'never mind.', 'thanks']) {
      await type('find Ada')
      await type(word)
      expect(said()).toBe('What would you like to do?')
    }
  })

  it('shows a setting, and changes it on a press or a yes to that very change', async () => {
    await type('card entrance')
    expect(page.setting).not.toHaveBeenCalled()
    expect(lines().slice(0, 3)).toEqual(ENTRANCE)
    await type('card entrance never')
    expect(said()).toBe('Card entrance: change it from Starts to Never?')
    await type('no')
    expect(page.setting).not.toHaveBeenCalled()
    await type('card entrance never')
    await type('yes')
    expect(page.setting).toHaveBeenCalledExactlyOnceWith('entrance', '2')
    expect(said()).toBe('Card entrance is set to Never.')
    press('Undo')
    await settle()
    expect(said()).toBe('Card entrance is set to Starts.')
  })
})

describe('a card that is read from its address', () => {
  it('says what came of it, and only what came of it', async () => {
    await type('ada.example')
    expect(talk().slice(-2)).toEqual(['app: I am reading that card.', 'app: Kept by its address.'])
  })

  it('says it in passing where the chat has moved on', async () => {
    let come = (_: string): void => undefined
    start({ keep: () => new Promise<string>(done => { come = done }) })
    await type('ada.example')
    await type('find Ben')
    come('That address isn\u2019t a card.')
    await settle()
    expect(said()).toContain('Ben Okafor')
    expect(page.tell).toHaveBeenCalledWith('That address isn\u2019t a card.')
  })
})

describe('what a model made of it', () => {
  const hears = (option: string, told: Record<string, string[]>): void => {
    reader = { by: 'openrouter', read: async () => ({ option, said: told, ask: '' }) as InterviewHeard }
    start()
  }
  beforeEach(() => { groups = [{ id: 'g1', name: 'Makers', of: ['d2'] }]; mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }] })

  it('is shown first, and done on a press or a yes', async () => {
    hears('members', { people: ['Ada'], group: ['Makers'] })
    await type('that designer belongs with my workshop crowd')
    expect(groups[0]!.of).toEqual(['d2'])
    expect(lines()[0]).toBe('Put Ada Moreno in Makers')
    await type('yes')
    expect(groups[0]!.of).toEqual(['d2', 'd1'])

    hears('out', { people: ['Ada'], group: ['Makers'] })
    await type('that designer has no business there')
    press('Take Ada Moreno out of Makers')
    expect(groups[0]!.of).toEqual(['d2'])

    hears('rename', { group: ['Makers'], name: ['Builders'] })
    await type('the workshop crowd builds nowadays')
    expect(groups[0]!.name).toBe('Makers')
    press('Give Makers the name Builders')
    expect(groups[0]!.name).toBe('Builders')

    hears('card', { 'my title': ['Pilot'] })
    await type('actually I fly planes these days')
    expect(mine[0]!.card['t']).toBeUndefined()
    press('Change your title to Pilot')
    expect(mine[0]!.card['t']).toBe('Pilot')

    hears('met', { people: ['Chloe'], note: ['the harbour'] })
    await type('that founder was down by the boats')
    expect(page.met).not.toHaveBeenCalled()
    press('Note where you met Chloe Tan: the harbour')
    expect(page.met).toHaveBeenCalledWith('d3', 'the harbour')
  })

  it('never fetches from an address the person did not write', async () => {
    hears('keep', { address: ['made.example'] })
    await type('please hold on to that one')
    expect(page.keep).not.toHaveBeenCalled()
    expect(said()).toContain('Scan their code')
    await type('something else')
    hears('keep', { address: ['made.example'] })
    await type('could you look after made.example for me')
    expect(page.keep).not.toHaveBeenCalled()
    press('Keep the card at made.example')
    expect(page.keep).toHaveBeenCalledWith('made.example')
  })

  it('is let go when the person has gone on meanwhile', async () => {
    let come = (_: InterviewHeard): void => undefined
    reader = { by: 'openrouter', read: () => new Promise(done => { come = done }) }
    start()
    await type('that crowd builds nowadays')
    expect(lines()).toEqual(['Something else'])
    chat.open()   // to Info and back: it is still being read
    expect(lines()).toEqual(['Something else'])
    press('Something else')
    await settle()
    chat.box.value = 'find Ben'   // the box waits for nothing
    view.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }))
    await settle()
    come({ option: 'rename', said: { group: ['Makers'], name: ['Builders'] } })
    await settle()
    expect(said()).toContain('Ben Okafor')
  })

  it('leaves what it did not hear to be asked for, and says what it took', async () => {
    mine = []
    hears('', { 'my location': ['Halifax'] })
    press('Make my card')
    await type('Sam Rivers')
    await type('I am mostly to be found somewhere in Halifax')
    expect(said()).toBe('Location: Halifax. What is your title?')
    await type('Captain')
    // One line on what they do is a sentence of their own, and is kept as it is.
    await type('I build wooden boats for people in Halifax')
    await type('that is all')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', a: 'Halifax', t: 'Captain', b: 'I build wooden boats for people in Halifax' })
  })

  it('can be stopped where it is said', () => {
    hears('', {})
    ;[...view.querySelectorAll<HTMLButtonElement>('.card-chat-told button')].find(one => one.textContent === 'Stop')!.click()
    expect(page.readers).toHaveBeenCalledWith(false)
  })
})

describe('said the way people say it', () => {
  const makers = (): CardGroup[] => [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }]

  it('never writes on somebody whose name only has the letters in it', async () => {
    people = [{ id: 'd1', name: 'Hannah Reed', company: '', title: '', met: 'School reunion' }]
    start()
    await type('I met Ann at the fair')
    expect(page.met).not.toHaveBeenCalled()
    expect(said()).toBe('Nobody here is called \u201cAnn\u201d. Who did you meet?')
    press('Hannah Reed')
    expect(page.met).toHaveBeenCalledWith('d1', 'the fair')
  })

  it('takes out who is named, where it was asked who should go', async () => {
    groups = makers()
    await type('take someone out of a group')
    await type('Ada')
    expect(said()).toBe('Ada Moreno is out. Who else goes out of Makers?')
    await type('done')
    expect(groups[0]!.of).toEqual(['d2'])
  })

  it('says what a whole name did to the list, and shows what was typed', async () => {
    await type('make a group Fair with Ada')
    await type('Ada Moreno')
    expect(said()).toBe('Ada Moreno is in. Who else is in Fair?')
    await type('take out Ada')
    expect(said()).toBe('Ada Moreno is out. Who else is in Fair?')
    press('Something else')
    await type('call Ben')
    await type('yes')
    expect(talk().at(-1)).toBe('you: yes')
  })

  it('knows somebody by their card or their number', async () => {
    for (const text of ['open Ada\u2019s card', 'show me Ada\u2019s card']) {
      await type(text)
      expect(said(), text).toBe('Ada Moreno, Northwind')
    }
    await type('remove Ada\u2019s card')
    expect(said()).toContain('Remove Ada Moreno')
    await type('keep her')
    expect(said()).toBe('Ada Moreno stays.')
    await type('remove Ben from my Hyperdex')
    expect(said()).toContain('Remove Ben Okafor')
    await type('keep Ben')
    expect(said()).toBe('Ben Okafor stays.')
    expect(page.remove).not.toHaveBeenCalled()
  })

  it('notes, saves and passes on with the name in the middle', async () => {
    await type('note where I met Chloe at the tool fair')
    expect(page.met).toHaveBeenCalledWith('d3', 'the tool fair')
    await type('save Ada to my contacts')
    press('Save Ada Moreno to contacts')
    expect(page.contacts).toHaveBeenCalledWith('d1')
    for (const text of ['share Ada\u2019s card with Ben', 'share Ada', 'send Ada\u2019s card to Ben']) {
      await type(text)
      expect(lines()[0], text).toBe('Pass on Ada Moreno\u2019s card')
    }
    for (const text of ['share my card with Ben', 'send Ben my card', 'share']) {
      await type(text)
      expect(lines()[0], text).toBe('Share my card')
    }
    await type('add Zoe to my list')
    expect(said()).toContain('Scan their code')
  })

  it('takes a group by every name people give it, and makes no second one', async () => {
    for (const [text, tells] of [
      ['add Chloe to the Makers group', 'Chloe Tan is in Makers.'], ['remove Ada from the Makers group', 'Ada Moreno is out of Makers.'],
      ['go to the Makers group', 'You are in Makers.'], ['switch to the group Makers', 'You are in Makers.'], ['change group to Makers', 'You are in Makers.'],
      ['rename the group Makers to Builders', 'Makers is called Builders now.'], ['delete the Makers group', 'Remove the group Makers?'],
    ] as const) {
      groups = makers()
      await type(text)
      expect(said(), text).toContain(tells)
      expect(groups, text).toHaveLength(1)
    }
    await type('delete the Sailors group')
    expect(said()).toBe('There is no group called \u201cSailors\u201d. Which group should go?')
  })

  it('goes back to everyone when everyone is asked for', async () => {
    groups = makers(); active = 'g1'
    await type('everyone')
    expect(page.activate).toHaveBeenLastCalledWith(null)
    await type('go to Makers')
    await type('show everyone')
    expect(page.activate).toHaveBeenLastCalledWith(null)
  })

  it('keeps a group\u2019s whole name, and asks for one where only people were named', async () => {
    for (const name of ['Board of Directors', 'Friends from work']) {
      groups = []
      await type(`make a group ${name} with Ada and Ben`)
      await type('done')
      expect(groups, name).toEqual([{ id: 'g1', name, of: ['d1', 'd2'] }])
    }
    groups = []
    await type('make a group of everyone')
    expect(said()).toBe('What is the group called?')
    await type('yes')
    expect(said()).toBe('What is the group called?')
    await type('called All of us')
    expect(lines()).toContain('Done: 3 people')
  })

  it('puts one\u2019s own card in for "me", and nobody for "her"', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    people = [{ id: 'c1', name: 'Sam Rivers', company: '', title: '', met: '' }, { id: 'd4', name: 'Herbert Lom', company: '', title: '', met: 'The meetup' }]
    groups = [{ id: 'g1', name: 'Makers', of: [] }]
    start()
    await type('add me to Makers')
    expect(groups[0]!.of).toEqual(['c1'])
    await type('add her to Makers')
    expect(groups[0]!.of).toEqual(['c1'])
    expect(said()).toContain('I did not find \u201cher\u201d')
  })

  it('says which of two it is, where only one can be called', async () => {
    people = [{ id: 'd2', name: 'Ada Moreno', company: 'Northwind', title: '', met: '' }, { id: 'd1', name: 'Ada Moreno', company: 'Southwind', title: '', met: '' }]
    start()
    await type('call Ada')
    expect(said()).toBe('Ada Moreno, Northwind: +1 555 0101')
  })

  it('knows a wish nobody can be asked for yet, and does not list it', async () => {
    people = PEOPLE.filter(one => one.id !== 'd2')
    start()
    await type('call Ada')
    expect(said()).toBe('Ada Moreno has no phone number on their card.')
    await type('call')
    expect(said()).toBe('There is no phone number on any card here.')
    await type('list all options')
    expect(lines()).not.toContain('Call someone')
    expect(lines()).toContain('Email someone')
  })

  it('asks which, where a group has the name and more people fit it', async () => {
    groups = [{ id: 'g1', name: 'Tech meetup', of: ['d2'] }]
    await type('find Tech meetup')
    expect(said()).toBe('Which do you mean?')
    // The line names one person, and opens that one.
    press('Ada Moreno')
    expect(said()).toBe('Ada Moreno, Northwind')
    await type('Tech meetup')
    expect(page.activate).toHaveBeenLastCalledWith('g1')
  })

  it('takes everyday words for what it can do', async () => {
    groups = makers()
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    for (const [text, tells] of [
      ['what is Ada\u2019s number', 'Ada Moreno, Northwind'], ['who do I know at Northwind', 'Ada Moreno, Northwind'], ['show me the designers please', 'Ada Moreno, Northwind'],
      ['where did I meet Ada', 'You met Ada Moreno: Tech meetup.'], ['show my groups', 'Which group?'], ['make a group for the tech meetup', 'Who is in Tech meetup?'],
      ['add my phone number', 'What is your phone number?'], ['change the title to Captain', 'Your card is changed.'], ['add rivers.example', 'Kept by its address.'],
      ['leave the group', 'You are with everyone again.'], ['delete my card', 'Your own card is deleted where it is edited'], ['go back', 'What would you like to do?'],
      ['text Ben', 'Ben Okafor, Okafor Electric'], ['next group', 'Which group?'], ['delete all groups', 'Remove the group Makers?'], ['title: Captain', 'Your card is changed.'],
      ['I met Chloe yesterday', 'Where did you meet Chloe Tan?'], ['email the Makers', 'One at a time. Who would you like to email?'], ['undo', 'There is nothing to take back.'], ['Ada', 'Ada Moreno: d1@example.com'],
      ['turn off the card entrance', 'Card entrance is set to'], ['ring Ben please', 'Ben Okafor: +1 555 0101'],
    ] as const) {
      await type(text)
      expect(said(), text).toContain(tells)
    }
  })

  it('leaves the chat for the card when that is said, and for nothing longer', async () => {
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    start()
    await type('close friends')
    expect(page.open).not.toHaveBeenCalled()
    await type('close')
    expect(page.open).toHaveBeenCalledWith('c1')
  })

  it('lets a model read a broad word where nobody fits it, and says so where it cannot', async () => {
    const read = vi.fn(async () => null)
    reader = { by: 'openrouter', read }
    chat.open()   // the reader is named over the box before anything is typed
    await type('show northwind')
    expect(read).not.toHaveBeenCalled()
    await type('what is a good way to begin')
    expect(read).toHaveBeenCalledOnce()
    expect(said()).toContain('I do not know that one')
  })

  it('takes a domain said in a sentence', async () => {
    const domain = vi.fn((text: string) => text === 'rivers.example' && Promise.resolve('It is yours.'))
    start({ domain })
    await type('my domain is rivers.example')
    expect(domain).toHaveBeenCalledWith('rivers.example')
  })
})

describe('what is on nobody\u2019s card', () => {
  const SAM = { n: 'Sam Rivers', t: 'Carpenter', p: '+1 555 0199' }
  beforeEach(() => { mine = [{ id: 'c1', card: { ...SAM } }]; start() })

  it('is never written on one: none, yes, skip, remove it', async () => {
    for (const [text, card] of [
      ['none', { n: SAM.n, p: SAM.p }], ['remove it', { n: SAM.n, p: SAM.p }], ['remove my title', { n: SAM.n, p: SAM.p }],
      ['yes', SAM], ['skip', SAM], ['done', SAM],
    ] as const) {
      mine = [{ id: 'c1', card: { ...SAM } }]
      await type('change my title')
      await type(text)
      expect(mine[0]!.card, text).toEqual(card)
      press(text === 'yes' ? 'Something else' : lines().at(-1)!)
    }
    await type('change my name')
    await type('none')
    expect(mine[0]!.card.n).toBe('Sam Rivers')
    expect(said()).toContain('A card needs a name')
  })

  it('is taken off when that is what was said, and comes back', async () => {
    await type('remove my phone number')
    expect(mine[0]!.card).toEqual({ n: SAM.n, t: SAM.t })
    press('Undo')
    expect(mine[0]!.card).toEqual(SAM)
    await type('remove my website')
    expect(said()).toBe('That is not on your card.')
    expect(page.remove).not.toHaveBeenCalled()
  })

  it('is not a wish of its own, whatever was asked', async () => {
    await type('where did we meet')
    await type('Chloe')
    await type('show my card')
    expect(page.met).not.toHaveBeenCalled()
    expect(page.open).toHaveBeenCalledWith('c1')
    await type('change my title')
    await type('call Ben')
    expect(said()).toContain('Ben Okafor: +1 555 0101')
    expect(mine[0]!.card).toEqual(SAM)
    await type('change my title')
    people = [...PEOPLE, { id: 'd6', name: 'Dev Patel', company: '', title: 'Engineer', met: '' }]
    await type('Search engineer')
    expect(mine[0]!.card.t).toBe('Search engineer')
  })

  it('is not another wish about the card, said while one is made', async () => {
    mine = []
    start()
    await type('make my card')
    await type('none')
    expect(said()).toBe('What name goes on your card?')
    await type('Sam Rivers')
    await type('my email is sam at rivers')
    expect(said()).toBe('That is not an email address. It looks like you@yourname.com. What is your title?')
    await type('Carpenter')
    await type('my look is emerald')
    await type('change my title')
    expect(said()).toBe('What is your title?')
    await type('Pilot')
    await type('Boats')
    await type('done')
    expect(mine[0]!.card).toEqual({ n: 'Sam Rivers', t: 'Pilot', b: 'Boats', h: 'emerald' })
  })

  it('is not asked again once it was skipped, also after something else', async () => {
    mine = []
    start()
    await type('make my card')
    await type('Sam Rivers')
    press('Skip')
    press('Something else')
    await type('make my card')
    expect(said()).toBe('What do you make or do, in one line?')
  })
})

describe('a question that is come back to', () => {
  it('knows who was kept and who was removed meanwhile', async () => {
    await type('make a group Fair with Ada and Ben')
    people = [...PEOPLE.filter(one => one.id !== 'd1'), { id: 'd9', name: 'Zed Four', company: '', title: '', met: '' }]
    chat.open()
    expect(lines()).not.toContain('Ada Moreno')
    expect(lines()).toContain('Done: 1 person')
    await type('Zed')
    await type('done')
    expect(groups[0]!.of).toEqual(['d2', 'd9'])
    await type('where we met')
    people = [...people, { id: 'd10', name: 'Yara Five', company: '', title: '', met: '' }]
    chat.open()
    expect(lines()).toContain('Yara Five')
    await type('Yara')
    expect(said()).toBe('Where did you meet Yara Five?')
  })

  it('ticks the group that is active now', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1'] }, { id: 'g2', name: 'Pals', of: ['d2'] }]; active = 'g1'
    await type('change group')
    active = 'g2'
    chat.open()
    expect([...view.querySelectorAll('.card-chat-press[aria-pressed="true"]')].map(one => one.firstChild!.textContent)).toEqual(['Pals'])
  })

  it('changes no card that is being edited by then', async () => {
    let waits = false
    mine = [{ id: 'c1', card: { n: 'Sam Rivers' } }]
    start({ waiting: () => waits })
    await type('my card')
    waits = true
    await type('title: Captain')
    expect(page.keepMine).not.toHaveBeenCalled()
    press('Carry on with it')
    expect(page.edit).toHaveBeenCalledWith('c1')
  })
})

describe('everyday sentences, each on a fresh chat', () => {
  beforeEach(() => {
    people = [{ id: 'c1', name: 'Sam Rivers', company: 'Boats', title: 'Carpenter', met: '' }, ...PEOPLE.slice(1)]
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, { id: 'g2', name: 'Pals', of: ['d3'] }]
    mine = [{ id: 'c1', card: { n: 'Sam Rivers', t: 'Carpenter' } }]; active = 'g1'
    start()
  })

  // Typed by somebody who has never seen the options. Each was not understood once.
  it.each([
    ['where did I meet Ada', 'You met Ada Moreno:'],
    ['what is Ada\u2019s number', 'Ada Moreno, Northwind'],
    ['who do I know at Northwind', 'Ada Moreno, Northwind'],
    ['people from Northwind', 'Ada Moreno, Northwind'],
    ['designers', 'Ada Moreno, Northwind'],
    ['show me the designers', 'Ada Moreno, Northwind'],
    ['who did I meet at the tech meetup', '2 people match \u201cthe tech meetup\u201d.'],
    ['I met Ada yesterday', 'You met Ada Moreno:'],
    ['met Chloe at the bakery', 'Noted: you met Chloe Tan, the bakery.'],
    ['where did I meet Chloe', 'Where did you meet Chloe Tan?'],
    ['ring Ben please', 'Ben Okafor: +1 555 0101'],
    ['text Ben', 'Ben Okafor, Okafor Electric'],
    ['email the Makers', 'One at a time.'],
    ['message Ada', 'Ada Moreno, Northwind'],
    ['create a group for the tech meetup', 'Who is in Tech meetup?'],
    ['create a new group called Friends with Ada and Ben', 'Who is in Friends?'],
    ['make a group of my friends', 'Who is in friends?'],
    ['next group', 'Which group?'],
    ['show my groups', 'Which group?'],
    ['which groups do I have', 'Which group?'],
    ['delete all groups', 'Which group should go?'],
    ['leave the group', 'You are with everyone again.'],
    ['title: Captain', 'Your card is changed.'],
    ['add my phone number', 'What is your phone number?'],
    ['add my website rivers.example', 'Your card is changed.'],
    ['delete my card', 'Your own card is deleted where it is edited:'],
    ['change the look', 'Which look?'],
    ['scan a code', 'Scan their code, or paste their card\u2019s address or link here.'],
    ['add rivers.example', 'Kept by its address.'],
    ['settings', 'This is everything I can do.'],
    ['turn off the card entrance', 'Card entrance is set to Starts.'],
    ['backup', 'One file holds your cards, the people you keep and your grou'],
    ['undo', 'There is nothing to take back.'],
    ['back', 'What would you like to do?'],
    ['go back', 'What would you like to do?'],
    ['open the list', 'Here is your list.'],
    ['close', 'Here are the things most people do.'],
    ['exit', 'Here are the things most people do.'],
    ['done', 'What would you like to do?'],
  ])('\u201c%s\u201d', async (typed, tells) => {
    await type(typed)
    expect(said()).toContain(tells)
  })

  it('still does not know what it cannot know', async () => {
    for (const text of ['adaa', 'asdf', 'make it green']) {
      await type(text)
      expect(said(), text).toContain('I do not know that one')
    }
    expect(page.remove).not.toHaveBeenCalled()
    expect(page.keepMine).not.toHaveBeenCalled()
  })
})

describe('words that only look like an answer', () => {
  const two = (): CardGroup[] => [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, { id: 'g2', name: 'Pals', of: [] }]
  const sam = (): typeof mine => [{ id: 'c1', card: { n: 'Sam Rivers', t: 'Carpenter' } }]

  it('never presses a line about a person with words about a group', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }]
    await type('remove Ben')
    expect(said()).toContain('Remove Ben Okafor')
    await type('remove the group')
    expect(page.remove).not.toHaveBeenCalled()
    expect(said()).toBe('Remove the group Makers? Its people stay in your Hyperdex.')
    await type('keep the group')
    expect(said()).toBe('Makers stays.')
    await type('remove Ada')
    await type('remove that group')
    expect(page.remove).not.toHaveBeenCalled()
    await type('remove the group')
    expect(groups).toEqual([])
    await type('call Ben')
    await type('call the group')
    expect(page.call).not.toHaveBeenCalled()
    await type('email Ada')
    await type('email the group')
    expect(page.write).not.toHaveBeenCalled()
  })

  it('still takes him, her and it for the one who is asked about', async () => {
    await type('remove Ben')
    await type('keep him')
    expect(said()).toBe('Ben Okafor stays.')
    await type('remove Ben')
    await type('remove him')
    expect(page.remove).toHaveBeenCalledWith('d2')
  })

  it('takes no word for enough as a name', async () => {
    await type('make my card')
    for (const word of ['done', 'that\u2019s it', 'finished']) {
      await type(word)
      expect(said(), word).toBe('What name goes on your card?')
    }
    expect(page.keepMine).not.toHaveBeenCalled()
  })

  it('asks again where the question is said back to it', async () => {
    mine = sam()
    start()
    await type('change my title')
    expect(said()).toContain('What is your title?')
    await type('change my title')
    expect(said()).toContain('What is your title?')
    await type('my title')
    expect(said()).toContain('What is your title?')
    expect(page.keepMine).not.toHaveBeenCalled()
  })

  it('puts nobody in a group who was removed while it asked which group', async () => {
    groups = two()
    await type('add Chloe')
    expect(said()).toBe('Which group?')
    people = people.filter(one => one.id !== 'd3')
    await type('Pals')
    expect(said()).toContain('Chloe')
    expect(said()).toContain('Who is in Pals?')
    expect(page.keepGroups).not.toHaveBeenCalled()
  })

  it('notes no place for somebody who was removed meanwhile', async () => {
    await type('I met Chloe')
    expect(said()).toBe('Where did you meet Chloe Tan?')
    people = people.filter(one => one.id !== 'd3')
    await type('the harbour')
    expect(page.met).not.toHaveBeenCalled()
    expect(said()).toBe('Chloe Tan is not in your Hyperdex any more.')
  })

  it('stops the reading by everyday words, and sends none of them', async () => {
    const read = vi.fn(async () => null)
    reader = { by: 'openrouter', read }
    for (const text of ['stop reading what I type', 'turn off the AI', 'stop reading']) await type(text)
    expect(read).not.toHaveBeenCalled()
    expect(page.readers).toHaveBeenCalledTimes(3)
    expect(page.readers).toHaveBeenLastCalledWith(false)
  })

  it('asks for a press where a model says the reading should stop', async () => {
    reader = { by: 'openrouter', read: async () => ({ option: 'reader', said: {} }) }
    chat.open()   // the reader is named over the box before anything is typed
    await type('I would rather nobody looked at this')
    expect(said()).toBe('Is this what you mean?')
    expect(page.readers).not.toHaveBeenCalled()
    press('Stop AI from reading what I type')
    expect(page.readers).toHaveBeenCalledWith(false)
  })

  it('shows what the app has, where that is what is asked to be shown', async () => {
    await type('show settings')
    expect(said()).toBe('This is everything I can do.')
    await type('show help')
    expect(page.how).toHaveBeenCalledOnce()
    await type('what is my code')
    expect(page.code).toHaveBeenCalledOnce()
    await type('show me the list')
    expect(page.list).toHaveBeenCalledOnce()
    await type('what is this')
    expect(said()).toContain('I do not know that one')
    expect(lines()).toContain('List all options')
    await type('find Zed')
    expect(said()).toBe('Nobody here matches \u201cZed\u201d. Try another name, a company, or where you met.')
  })

  it('takes \u201cthis group\u201d for the active one, and never for a group called this', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, { id: 'g2', name: 'Pals', of: ['d3'] }]; active = 'g1'
    await type('rename this group to Builders')
    expect(groups[0]!.name).toBe('Builders')
    await type('take Ada out of this group')
    expect(groups[0]!.of).toEqual(['d2'])
    await type('add Ada to the group')
    expect(groups[0]!.of).toEqual(['d2', 'd1'])
    active = null
    for (const text of ['delete this group', 'rename the group', 'rename my group to Crew']) {
      await type(text)
      expect(said(), text).not.toContain('There is no group called')
      expect(lines().join(' '), text).not.toContain('Make the group')
    }
    expect(groups.map(one => one.name)).toEqual(['Builders', 'Pals'])
  })

  it('does not look for the mark a question ends on', async () => {
    await type('Who do I know at Northwind?')
    expect(said()).toBe('Ada Moreno, Northwind')
    await type('who is Zed?')
    expect(said()).toContain('Nobody here matches \u201cZed\u201d.')
    await type('call Zed!')
    expect(said()).toBe('Nobody here matches \u201cZed\u201d. Who would you like to call?')
  })

  it('lets go of when somebody was met, before the place as well as after it', async () => {
    await type('I met Chloe yesterday at the harbour')
    expect(page.met).toHaveBeenCalledWith('d3', 'the harbour')
    await type('I met Ben at the fair last week')
    expect(page.met).toHaveBeenLastCalledWith('d2', 'the fair')
  })

  it('makes no group out of \u201cdone\u201d with nobody in it', async () => {
    await type('make a group')
    await type('Quilters')
    expect(said()).toContain('Who is in Quilters?')
    await type('done')
    expect(said()).toBe('Quilters is not made: nobody is in it.')
    expect(page.keepGroups).not.toHaveBeenCalled()
  })

  it('leaves \u201cWhat would you like to change?\u201d by nothing, done or skip', async () => {
    mine = sam()
    start()
    for (const word of ['nothing', 'done', 'that\u2019s all', 'skip']) {
      await type('change my card')
      expect(said(), word).toBe('What would you like to change?')
      await type(word)
      expect(said(), word).toBe('Your card is as it was.')
    }
    expect(page.keepMine).not.toHaveBeenCalled()
  })

  it('says so where a look that is asked for is not there', async () => {
    await type('make my card')
    await type('Sam Rivers')
    await type('my look is purple')
    expect(said()).toBe('There is no look called \u201cpurple\u201d. What is your title?')
    await type('my look is emerald')
    expect(said()).toBe('Look: Emerald. What is your title?')
  })
})

describe('what a mend must not take with it', () => {
  it('asks before AI reading is switched on by a sentence that only begins with its words', async () => {
    let on = false
    reader = { by: 'openrouter', read: vi.fn(async () => null) }
    start({ reads: () => on, readers: vi.fn((next: boolean) => { on = next }) })
    await type('let AI read Ada\u2019s card')
    expect(said()).toBe('Is this what you mean?')
    expect(lines()).toContain('Let AI read what I type')
    expect(page.readers, 'nothing is switched before the press').not.toHaveBeenCalled()
    expect(reader.read, 'and nothing is sent').not.toHaveBeenCalled()
    press('Something else')
    await type('turn on the AI')
    expect(page.readers, 'said whole, it is meant').toHaveBeenCalledWith(true)
  })

  it('renames the group that has the name, before \u201cthis group\u201d is read into it', async () => {
    groups = [{ id: 'g1', name: 'The to do list', of: ['d1'] }, { id: 'g2', name: 'Makers', of: ['d2'] }]
    active = 'g2'
    start()
    await type('rename the to do list to Chores')
    expect(said()).toBe('The to do list is called Chores now.')
    expect(groups.map(one => one.name)).toEqual(['Chores', 'Makers'])
    await type('rename this group to Builders')
    expect(groups.map(one => one.name), 'and this group is still the active one').toEqual(['Chores', 'Builders'])
  })

  it('asks which group for \u201ca group\u201d and \u201ca new group\u201d, with one active', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, { id: 'g2', name: 'Friends', of: ['d1'] }]
    active = 'g2'
    start()
    for (const told of ['add Chloe to a new group', 'add Chloe to a group', 'put Chloe in a group', 'add Chloe to group']) {
      await type(told)
      expect(said(), told).toBe('Which group?')
      press('Something else')
    }
    await type('take Ada out of a group')
    expect(said()).toBe('Out of which group?')
    expect(groups[1]!.of, 'nobody was moved').toEqual(['d1'])
    press('Something else')
    await type('add Chloe to this group')
    expect(said()).toBe('Chloe Tan is in Friends.')
  })

  it('takes \u201call\u201d as an answer where something is asked, and as the list of options only where nothing is', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }, { id: 'g2', name: 'Friends', of: ['d1'] }]
    active = 'g1'
    start()
    await type('change group')
    expect(said()).toBe('Which group?')
    await type('all')
    expect(page.activate).toHaveBeenCalledWith(null)
    await type('all')
    expect(said(), 'with nothing asked').toBe('This is everything I can do.')
    await type('show all')
    expect(said()).toBe('This is everything I can do.')
  })

  it('keeps a half-made group through \u201call\u201d', async () => {
    await type('make a group')
    await type('Quilters')
    await type('Ada')
    await type('all')
    expect(said()).toContain('Who else is in Quilters?')
    await type('all but Ben')
    expect(said()).toContain('Who else is in Quilters?')
    await type('done')
    expect(said()).toContain('Quilters has 1 person.')
    expect(groups.map(one => [one.name, one.of])).toEqual([['Quilters', ['d1']]])
  })

  it('says what a model put on a new card before it asks on', async () => {
    reader = { by: 'openrouter', read: async () => ({ option: 'card', said: { 'my name': ['Sam'], 'my email': ['sam@invented.example'] }, ask: '' }) as InterviewHeard }
    start()
    await type('people call me Sam around here mostly')
    expect(said()).toBe('Name: Sam. Email: sam@invented.example. What is your title?')
    expect(page.keepMine, 'and nothing is made yet').not.toHaveBeenCalled()
  })

  it('still presses a line said in short with \u201cthe\u201d, and a group\u2019s line with \u201cgroup\u201d', async () => {
    await type('find Ada')
    await type('open the card')
    expect(page.open).toHaveBeenCalledWith('d1')
    await type('make a group Quilters with Ada and Ben')
    await type('done')
    expect(said()).toContain('Quilters has 2 people.')
    expect(lines()).toContain('Open Quilters')
    await type('open the group')
    expect(page.activate).toHaveBeenCalledWith(groups[0]!.id)
  })

  it('presses nobody\u2019s line with \u201cthe group\u201d all the same', async () => {
    groups = [{ id: 'g1', name: 'Makers', of: ['d1', 'd2'] }]
    start()
    await type('remove Ben')
    expect(said()).toContain('Remove Ben Okafor')
    for (const told of ['open the group', 'call the group', 'remove the']) {
      await type(told)
      expect(page.remove, told).not.toHaveBeenCalled()
      expect(page.call, told).not.toHaveBeenCalled()
    }
  })

  it('sends a sentence only to whoever the box named while it was typed', async () => {
    const told = (): string => view.querySelector('.card-chat-told')!.textContent!
    const read = vi.fn(async () => null)
    reader = { by: 'local', of: 'local', read }
    start()
    expect(told()).toContain('The model on this computer reads what you type here.')
    reader = { by: 'openrouter:anthropic/some-model', of: 'openrouter', read }   // the hive's choice moves while the chat stays open
    await type('could you ring up the electrician for me')
    expect(read, 'typed under another name, it is read by nobody').not.toHaveBeenCalled()
    expect(told()).toContain('OpenRouter reads what you type here.')
    await type('could you ring up the electrician for me')
    expect(read).toHaveBeenCalledOnce()
    // Nobody could read when the chat opened, and somebody can now: the first sentence is nobody's.
    reader = null
    start()
    expect(view.querySelector<HTMLElement>('.card-chat-told')!.hidden).toBe(true)
    reader = { by: 'openrouter', of: 'openrouter', read }
    await type('that designer belongs with my workshop crowd')
    expect(read).toHaveBeenCalledOnce()
    expect(told()).toContain('OpenRouter reads what you type here.')
  })

  it('names who reads as people know them, never by a model\u2019s id', () => {
    const told = (): string => view.querySelector('.card-chat-told')!.textContent!
    reader = { by: 'openrouter:anthropic/some-model', of: 'openrouter', read: async () => null }
    start()
    expect(told()).toContain('OpenRouter reads what you type here.')
    reader = { by: 'openrouter:anthropic/some-model', read: async () => null }
    start()
    expect(told()).toContain('OpenRouter reads what you type here.')
    reader = { by: 'local', of: 'local', read: async () => null }
    start()
    expect(told()).toContain('The model on this computer reads what you type here.')
    reader = { by: 'local', of: 'elsewhere', read: async () => null }
    start()
    expect(told()).toContain('Your own model server reads what you type here.')
    reader = { by: '', read: async () => null }
    start()
    expect(told()).toContain('Your AI provider reads what you type here.')
  })
})
