// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InterviewChat } from './interview-chat.js'
import { Interview, type InterviewAnswer, type InterviewQuestion, type InterviewRun } from './interview.js'

const settle = (): Promise<void> => new Promise(done => setTimeout(done, 0))

/** An app that asks for a name, a town and a year, and keeps what it is told. */
function app(more: Partial<InterviewRun> = {}, towns: () => readonly InterviewAnswer[] | Promise<readonly InterviewAnswer[]> = () => [{ label: 'Paris', id: 'p' }, { label: 'Rome', id: 'r' }]) {
  const view = document.createElement('div')
  document.body.append(view)
  const chat = new InterviewChat(view, { mark: 'hc-try', words: { type: '', send: '' }, tell: text => interview.typed(text) })
  const held: Record<string, string> = {}
  const questions: InterviewQuestion[] = [{ name: 'name', ask: 'Who?' }, { name: 'town', ask: 'Where?', choices: towns }, { name: 'year', ask: 'When?' }]
  const take = vi.fn((name: string, answer: InterviewAnswer): string | void => { held[name] = answer.label })
  const end = vi.fn()
  const interview: Interview = new Interview(chat, { open: () => questions.filter(one => !held[one.name]), take, end, skip: 'Skip', ...more })
  const lines = (): HTMLButtonElement[] => [...view.querySelectorAll<HTMLButtonElement>('.hc-try-lines button')]
  const press = async (label: string): Promise<void> => { lines().find(one => one.textContent === label)!.click(); await settle() }
  return { interview, chat, held, take, end, lines, press, said: () => chat.said.map(one => `${one.by}: ${one.text}`) }
}
afterEach(() => document.body.replaceChildren())

describe('an interview', () => {
  it('asks for one thing after another, pressed or typed, and ends when nothing is open', async () => {
    const { interview, held, take, end, press, said } = app()
    interview.next()
    expect(interview.about?.name).toBe('name')
    await interview.typed('Ada'); await settle()
    await press('Rome')
    await interview.typed('1843')
    expect(held).toEqual({ name: 'Ada', town: 'Rome', year: '1843' })
    expect(take.mock.calls.map(one => [one[0], one[1], (one as unknown[])[2]])).toEqual([
      ['name', { label: 'Ada' }, true], ['town', { label: 'Rome', id: 'r' }, false], ['year', { label: '1843' }, true],
    ])
    expect(said()).toEqual(['app: Who?', 'you: Ada', 'app: Where?', 'you: Rome', 'app: When?', 'you: 1843'])
    expect(end).toHaveBeenCalledOnce()
    expect(interview.about).toBeNull()
  })

  it('says an answer once, where the host has said what was typed', async () => {
    const { interview, chat, said } = app()
    interview.next()
    chat.you('ada')
    await interview.typed('Ada')
    expect(said()).toEqual(['app: Who?', 'you: ada', 'app: Where?'])
  })

  it('says a question of its own in place of the plain one, once', async () => {
    const { interview, said } = app()
    interview.next('And who was it with?')
    await interview.typed('Ada')
    expect(said()).toEqual(['app: And who was it with?', 'you: Ada', 'app: Where?'])
  })

  it('passes a question over and does not ask it again', async () => {
    const { interview, take, press, end } = app()
    interview.next()
    await press('Skip')
    expect(interview.about?.name).toBe('town')
    await press('Skip'); await press('Skip')
    expect(end).toHaveBeenCalledOnce()
    interview.next()
    expect(end).toHaveBeenCalledTimes(2)
    expect(take).not.toHaveBeenCalled()
  })

  it('says why an answer cannot be taken, and asks for the same thing again', async () => {
    let bad = true
    const { interview, lines, said, chat } = app({ take: () => bad ? 'That is not a name.' : undefined })
    interview.next()
    await interview.typed('???')
    expect(interview.about?.name).toBe('name')
    expect(chat.said.at(-1)).toEqual({ by: 'app', text: 'That is not a name.' })
    expect(lines().map(one => one.textContent)).toEqual(['Skip'])
    bad = false
    await interview.typed('Ada')
    expect(said().at(-1)).toBe('app: Where?')
  })

  it('offers a line for each answer, no more than it was told, with the way past under them', async () => {
    const { interview, lines } = app({ most: 1, last: (question, skip) => [{ label: `Look up a ${question.name}`, press: () => undefined }, skip] })
    interview.next()
    await interview.typed('Ada'); await settle()
    expect(lines().map(one => one.textContent)).toEqual(['Paris', 'Look up a town', 'Skip'])
  })

  it('leaves a keyboard on the first answer of the next question, never on the way past it', async () => {
    const asked: InterviewQuestion[] = [
      { name: 'strength', ask: 'How strong?', choices: () => [{ label: 'Mild' }, { label: 'Full' }] },
      { name: 'burn', ask: 'How did it burn?', choices: async () => [{ label: 'Even' }] },
    ]
    const { interview, lines, press } = app({ open: () => asked })
    interview.next(); await settle()
    lines()[0]!.focus()
    await press('Mild')
    expect(interview.about?.name).toBe('burn')
    expect(document.activeElement?.textContent, 'a second Enter answers, and does not pass over').toBe('Even')
  })

  it('leaves out answers that come after the question moved on, or after it was stopped', async () => {
    let come = (_: readonly InterviewAnswer[]): void => undefined
    const { interview, lines, press } = app({}, () => new Promise(done => { come = done }))
    interview.next()
    await interview.typed('Ada')
    expect(lines().map(one => one.textContent), 'the way past does not wait for them').toEqual(['Skip'])
    const late = come
    await press('Skip')
    late([{ label: 'Paris' }]); await settle()
    expect(interview.about?.name).toBe('year')
    expect(lines().map(one => one.textContent)).toEqual(['Skip'])

    const other = app({}, () => new Promise(done => { come = done }))
    other.interview.next()
    await other.interview.typed('Ada')
    other.interview.stop()
    come([{ label: 'Paris' }]); await settle()
    expect(other.lines().map(one => one.textContent)).toEqual(['Skip'])
  })

  it('goes on where the answers cannot be had', async () => {
    const { interview, lines } = app({}, () => Promise.reject(new Error('gone')))
    interview.next()
    await interview.typed('Ada'); await settle()
    expect(lines().map(one => one.textContent)).toEqual(['Skip'])
  })

  it('takes nothing once it is stopped, and is not moved on by an answer still being taken', async () => {
    let taken = (): void => undefined
    const { interview, take, said } = app({ take: () => new Promise<void>(done => { taken = done }) })
    interview.next()
    const typing = interview.typed('Ada')
    interview.stop()
    taken(); await typing
    expect(interview.about).toBeNull()
    expect(said()).toEqual(['app: Who?', 'you: Ada'])
    await interview.typed('Ben')
    expect(take).not.toHaveBeenCalled()
    expect(said()).toHaveLength(2)
  })
})
