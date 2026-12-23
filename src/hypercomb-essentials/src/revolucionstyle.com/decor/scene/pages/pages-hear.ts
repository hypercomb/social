// revolucionstyle.com/decor/scene/pages/pages-hear.ts
//
// The chat's reader, where the participant has a model of their own switched
// on (assistant/llm-dispatch.ts, the one seam every caller goes through).
// With none, there is none: the interview asks from the page's parts alone,
// and nothing is sent anywhere. What a model answers only ever becomes words
// on the page (`heardFrom`): never code, never a part the room has not.

import { askedWords, heardFrom, type Heard, type PagePart } from './pages-model.js'

/** The reader, or null where no model is set up. */
export async function pagesReader(): Promise<((typed: string, words: string, parts: readonly PagePart[], language: string) => Promise<Heard | null>) | null> {
  try {
    const { callModel, configuredProviders } = await import('../../../../assistant/llm-dispatch.js')
    if (!configuredProviders().length) return null
    return async (typed, words, parts, language) => {
      const answer = await callModel({
        need: { tier: 'fast' },
        thinking: false,
        maxTokens: 600,
        system: askedWords(parts, language),
        messages: [{ role: 'user', content: `The page so far:\n${words || '(empty)'}\n\nThey say:\n${typed}` }],
        signal: AbortSignal.timeout(30_000),
      })
      return heardFrom(answer.text, parts)
    }
  } catch { return null }
}
