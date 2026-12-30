// interview/interview.ts
//
// ASKING FOR ONE THING AFTER ANOTHER (documentation/interview.md). An app says
// what is still open and what to do with an answer; this asks, offers the
// answers a line each, takes what is pressed or typed, and goes on to the next.
// A question passed over is not asked again. An answer that cannot be taken is
// said back with the reason, and the same thing is asked for again.

import type { InterviewChat, InterviewPress } from './interview-chat.js'
import { sameWords } from './interview-options.js'

/** An answer: what it says, and what it stands for where that is something. */
export interface InterviewAnswer {
  readonly label: string
  readonly id?: string
}

export interface InterviewQuestion<Answer extends InterviewAnswer = InterviewAnswer> {
  readonly name: string
  readonly ask: string
  /** Answers to press, where there are any to offer. */
  readonly choices?: () => readonly Answer[] | Promise<readonly Answer[]>
}

export interface InterviewRun<Answer extends InterviewAnswer = InterviewAnswer> {
  /** What is still to be asked, in order. */
  readonly open: () => readonly InterviewQuestion<Answer>[]
  /** Take an answer, pressed or typed. A string says why it cannot be. */
  readonly take: (name: string, answer: Answer | InterviewAnswer, typed: boolean) => string | void | Promise<string | void>
  /** Nothing is left to ask. */
  readonly end: () => void
  readonly skip: string
  /** The lines under the answers; the way past the question alone unless the host says more. */
  readonly last?: (question: InterviewQuestion<Answer>, skip: InterviewPress) => readonly InterviewPress[]
  /** The most answers offered at once. */
  readonly most?: number
}

export class Interview<Answer extends InterviewAnswer = InterviewAnswer> {
  /** Asked and answered, or passed over: not asked again. */
  readonly passed = new Set<string>()
  #about: InterviewQuestion<Answer> | null = null
  #chat: InterviewChat
  #run: InterviewRun<Answer>

  constructor(chat: InterviewChat, run: InterviewRun<Answer>) {
    this.#chat = chat
    this.#run = run
  }

  /** What is asked now. */
  get about(): InterviewQuestion<Answer> | null { return this.#about }

  /** Ask the next thing. `ready` is said in place of its plain question. */
  next(ready = ''): void {
    this.#about = this.#run.open().find(one => !this.passed.has(one.name)) ?? null
    if (!this.#about) { this.#run.end(); return }
    this.#chat.app(ready || this.#about.ask)
    this.#offer(this.#about)
  }

  /** Stop asking; what is pressed or typed next is the host's. */
  stop(): void { this.#about = null }

  /** Take what was typed for what is asked now. The host may have said it already. */
  async typed(text: string): Promise<void> { await this.#take({ label: text }, true) }

  #offer(question: InterviewQuestion<Answer>): void {
    const skip: InterviewPress = { label: this.#run.skip, quiet: true, press: () => { this.passed.add(question.name); this.next() } }
    const last = this.#run.last?.(question, skip) ?? [skip]
    this.#chat.offer(last)
    this.#chat.paint()
    if (!question.choices) return
    void Promise.resolve(question.choices()).then(answers => {
      if (this.#about !== question || !answers.length) return
      this.#chat.offer([...answers.slice(0, this.#run.most ?? 8).map(answer => ({ label: answer.label, press: () => { void this.#take(answer, false) } })), ...last])
      this.#chat.paint()
    }).catch(() => undefined)
  }

  async #take(answer: Answer | InterviewAnswer, typed: boolean): Promise<void> {
    const question = this.#about
    if (!question) return
    const last = this.#chat.said.at(-1)
    if (last?.by !== 'you' || !sameWords(last.text, answer.label)) this.#chat.you(answer.label)
    const why = await this.#run.take(question.name, answer, typed)
    if (this.#about !== question) return
    if (why) { this.#chat.app(why); this.#offer(question); return }
    this.passed.add(question.name)
    this.next()
  }
}
