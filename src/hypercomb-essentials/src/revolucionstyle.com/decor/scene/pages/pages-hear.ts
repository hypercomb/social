// revolucionstyle.com/decor/scene/pages/pages-hear.ts
//
// The chat's reader: a model of the participant's own, where one is switched
// on (assistant/llm-dispatch.ts, the one seam every caller goes through); else
// the AI of the host the page stands on, where an invite link opens it
// (pools/waiting-ask.ts). With neither, there is none: the interview asks from the page's parts alone,
// and nothing is sent anywhere. What a model answers only ever becomes words
// on the page (`heardFrom`): never code, never a part the room has not.

import type { EntryPoolPath } from '../../../../pools/open-entries.js'
import { askedWords, heardFrom, type Heard, type PagePart, type PagesAbout } from './pages-model.js'

/** How much of the page and of what was typed goes with a question to a host, which takes no more. */
const PAGE_MOST = 3_000, TYPED_MOST = 2_500

const asked = (typed: string, words: string): string => `The page so far:\n${words || '(empty)'}\n\nThey say:\n${typed}`

export type PagesReader = (typed: string, words: string, parts: readonly PagePart[], language: string) => Promise<Heard | null>

export interface PagesReaderOptions {
  readonly about?: PagesAbout
  /** Where the link this page was opened by lets it ask the host's AI; null where it does not. */
  readonly link?: (() => Promise<EntryPoolPath | null>) | undefined
}

/** The reader, or null where there is no model to ask. `byLink`: it is the host's, and what is typed goes there. */
export async function pagesReader({ about, link }: PagesReaderOptions = {}): Promise<{ readonly read: PagesReader; readonly byLink: boolean } | null> {
  const own = await ownReader(about)
  if (own) return { read: own, byLink: false }
  if (!link || !await link().catch(() => null)) return null
  return {
    byLink: true,
    // Asked again each time: the owner may have closed it since.
    read: async (typed, words, parts, language) => {
      const path = await link()
      if (!path) return null
      const { askByLink } = await import('../../../../pools/waiting-ask.js')
      const answer = await askByLink(path, askedWords(parts, language, undefined, about, true), asked(typed.slice(0, TYPED_MOST), words.slice(0, PAGE_MOST)))
      return answer === null ? null : heardFrom(answer, parts)
    },
  }
}

async function ownReader(about?: PagesAbout): Promise<PagesReader | null> {
  try {
    const { callModel, configuredProviders } = await import('../../../../assistant/llm-dispatch.js')
    if (!configuredProviders().length) return null
    return async (typed, words, parts, language) => {
      const answer = await callModel({
        need: { tier: 'fast' },
        thinking: false,
        maxTokens: 600,
        system: askedWords(parts, language, undefined, about),
        messages: [{ role: 'user', content: asked(typed, words) }],
        signal: AbortSignal.timeout(30_000),
      })
      return heardFrom(answer.text, parts)
    }
  } catch { return null }
}
