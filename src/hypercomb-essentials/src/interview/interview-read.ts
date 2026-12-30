// interview/interview-read.ts
//
// THE CHAT'S READER, WHERE THE PARTICIPANT HAS A MODEL SWITCHED ON
// (documentation/interview.md). It goes through the hive's one seam for every
// call (assistant/llm-dispatch.ts, registered as LlmRouter), so the provider,
// OpenRouter or another, is the participant's own choice and the key never
// comes near an app. Where there is no hive there is no reader: a page served
// on its own has none, and its chat works from its lines and plain words.
//
// What is sent is what the person typed, what was just asked, and the names of
// what the app can do. The app adds nothing about anybody else. What comes
// back is read by `interviewHeard`: words for things the app has, never code.

import { interviewHeard, interviewTold, type InterviewAsk, type InterviewHeard } from './interview-options.js'

/** The part of the hive's router a reader needs (assistant/llm-dispatch.ts `llmRouter`). */
export interface InterviewRouter {
  ready(call: { need: { tier: 'fast' } }): boolean
  designatedProviderId?(need: { tier: 'fast' }): string | undefined
  providerIsMachineLocal?(providerId: string): boolean
  credentialOwnerOf?(providerId: string): string | undefined
  providerAccountOf?(providerId: string): string | undefined
  stream(call: {
    providerId?: string; need: { tier: 'fast' }; thinking: false; maxTokens: number; system: string
    messages: { role: 'user'; content: string }[]; signal: AbortSignal
  }): AsyncIterable<{ readonly text?: string }>
}

export interface InterviewReader {
  /** Who reads, by the id of the provider; '' where the hive does not say. */
  readonly by: string
  /** Whose reading that is, for an app to name: `local` for a model on this
   *  computer, `elsewhere` for the participant's own server on another, else
   *  whoever holds the key (a model added through OpenRouter is read by
   *  OpenRouter). Never a model's own id. */
  readonly of?: string
  /** What was typed, as the app's options and fields; null where it was not read. */
  readonly read: (ask: InterviewAsk, typed: string, asked?: string) => Promise<InterviewHeard | null>
}

const FAST = { tier: 'fast' } as const
/** Whose reading a provider's is. A server the participant runs is on this computer or it is elsewhere, whatever it is called. */
const readerOf = (router: InterviewRouter, by: string): string => {
  if (!by) return ''
  try {
    if (router.providerIsMachineLocal?.(by) && !router.providerAccountOf?.(by)) return 'local'
    const owner = router.credentialOwnerOf?.(by) ?? by.split(':')[0]!
    return owner === 'local' ? 'elsewhere' : owner
  } catch { const owner = by.split(':')[0]!; return owner === 'local' ? 'elsewhere' : owner }
}
/** The longest a person waits for their words to be read. */
const WAIT = 30_000

/** The reader, or null where nobody can answer now. */
export function interviewReader(router: InterviewRouter | null | undefined): InterviewReader | null {
  try {
    if (!router?.ready({ need: FAST })) return null
    // Named in the call: whoever the app says reads, reads, and nobody in their place.
    const by = router.designatedProviderId?.(FAST) ?? ''
    return {
      by,
      of: readerOf(router, by),
      read: async (ask, typed, asked) => {
        try {
          let answer = ''
          for await (const piece of router.stream({
            ...(by ? { providerId: by } : {}), need: FAST, thinking: false, maxTokens: 600, system: interviewTold(ask),
            messages: [{ role: 'user', content: asked ? `They were asked:\n${asked}\n\nThey say:\n${typed}` : `They say:\n${typed}` }],
            signal: AbortSignal.timeout(WAIT),
          })) answer += piece.text ?? ''
          return interviewHeard(answer, ask)
        } catch { return null }
      },
    }
  } catch { return null }
}
