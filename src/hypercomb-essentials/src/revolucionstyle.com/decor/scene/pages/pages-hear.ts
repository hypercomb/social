// revolucionstyle.com/decor/scene/pages/pages-hear.ts
//
// The chat's reader, where the participant has a model of their own switched
// on (assistant/llm-dispatch.ts, the one seam every caller goes through).
// With none, there is none: the interview asks from the page's parts alone,
// and nothing is sent anywhere. What is sent is what was typed, what was just
// asked, and the words of the entry it goes on. What a model answers only ever
// becomes words on the page, or the name of one thing the chat offers
// (`heardFrom`): never code, never a part the room has not.

import type { InterviewOption } from '../../../../interview/interview-options.js'
import { askedWords, heardFrom, type Heard, type PagePart } from './pages-model.js'
import { pagesWord } from './pages-words.js'

export interface PagesReader {
  /** Who reads now, as people know them; '' where nobody can. */
  by(): string
  /** Read by whoever `by` named last, and nobody in their place. */
  read(typed: string, words: string, parts: readonly PagePart[], asks?: readonly InterviewOption[], asked?: string): Promise<Heard | null>
}

const FAST = { tier: 'fast' } as const

/** The reader, or null where this hive has none. */
export async function pagesReader(): Promise<PagesReader | null> {
  try {
    const [{ callModel, configuredProviders, llmRouter, resolveProvider }, { llmProviderRegistry }] = await Promise.all([
      import('../../../../assistant/llm-dispatch.js'), import('../../../../assistant/llm-provider-registry.js'),
    ])
    let named = ''
    return {
      by: () => {
        named = ''
        try {
          const { id, label, credentialsFrom, account } = resolveProvider({ need: FAST })
          if (!configuredProviders().some(one => one.id === id)) return ''
          named = id
          // A model added through OpenRouter is sent to OpenRouter: that is who reads.
          return llmRouter.providerIsMachineLocal(id) && !account ? pagesWord('chat.reader.local') : llmProviderRegistry().get(credentialsFrom ?? id)?.label ?? label
        } catch { return '' }
      },
      read: async (typed, words, parts, asks, asked) => {
        if (!named) return null
        const answer = await callModel({
          providerId: named,
          need: FAST,
          thinking: false,
          maxTokens: 600,
          system: askedWords(parts, asks),
          messages: [{ role: 'user', content: `The page so far:\n${words || '(empty)'}\n\n${asked ? `They were asked:\n${asked}\n\n` : ''}They say:\n${typed}` }],
          signal: AbortSignal.timeout(30_000),
        })
        return heardFrom(answer.text, parts, asks)
      },
    }
  } catch { return null }
}
