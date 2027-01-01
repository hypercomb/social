// revolucionstyle.com/decor/scene/pages/pages-hear.ts
//
// The chat's reader: a model of the participant's own, where one is switched
// on (assistant/llm-dispatch.ts, the one seam every caller goes through); else
// the AI of the host the page stands on, where an invite link opens it
// (pools/waiting-ask.ts). With neither, there is none: the interview asks from
// the page's parts alone, and nothing is sent anywhere. What is sent is what
// was typed, what was just asked, and the words of the entry it goes on. What
// a model answers only ever becomes words on the page, words said in the chat
// (`help`), or the name of one thing the chat offers (`heardFrom`): never
// code, never a part the room has not.

import type { InterviewOption } from '../../../../interview/interview-options.js'
import type { EntryPoolPath } from '../../../../pools/open-entries.js'
import { askedWords, heardFrom, type Heard, type PagePart, type PagesAbout } from './pages-model.js'
import { pagesWord } from './pages-words.js'

/** How much of the page and of what was typed goes with a question to a host, which takes no more. */
const PAGE_MOST = 3_000, TYPED_MOST = 2_500

const said = (typed: string, words: string, asked?: string): string =>
  `The page so far:\n${words || '(empty)'}\n\n${asked ? `They were asked:\n${asked}\n\n` : ''}They say:\n${typed}`

export interface PagesReader {
  /** Who of the participant's own reads now, as people know them; '' where nobody of theirs can. */
  by(): string
  /** Nobody of theirs reads, and the host's AI does, by the link the page was opened with: what is typed goes there. */
  readonly byLink: boolean
  /** Read by whoever `by` named last, else by the link, and nobody in their place. */
  read(typed: string, words: string, parts: readonly PagePart[], asks?: readonly InterviewOption[], asked?: string, language?: string): Promise<Heard | null>
}

export interface PagesReaderOptions {
  readonly about?: PagesAbout
  /** Where the link this page was opened by lets it ask the host's AI; null where it does not. */
  readonly link?: (() => Promise<EntryPoolPath | null>) | undefined
}

type Own = Pick<PagesReader, 'by' | 'read'> & { named(): string }

const FAST = { tier: 'fast' } as const

/** The reader, or null where there is neither a hive to ask nor a link. */
export async function pagesReader({ about, link }: PagesReaderOptions = {}): Promise<PagesReader | null> {
  const own = await ownReader(about)
  const linked = !!link && !!await link().catch(() => null)
  if (!own && !linked) return null
  return {
    by: () => own?.by() ?? '',
    get byLink() { return linked && !own?.by() },
    read: async (typed, words, parts, asks, asked, language) => {
      if (own?.named()) return own.read(typed, words, parts, asks, asked, language)
      if (!linked) return null
      // Asked again each time: the owner may have closed it since.
      const path = await link!().catch(() => null)
      if (!path) return null
      const { askByLink } = await import('../../../../pools/waiting-ask.js')
      const answer = await askByLink(path, askedWords(parts, asks, undefined, about, true, language), said(typed.slice(0, TYPED_MOST), words.slice(0, PAGE_MOST), asked))
      return answer === null ? null : heardFrom(answer, parts, asks)
    },
  }
}

/** The participant's own model, whichever the hive would pick; null where this hive has no way to one. */
async function ownReader(about?: PagesAbout): Promise<Own | null> {
  try {
    const [{ callModel, configuredProviders, llmRouter, resolveProvider }, { llmProviderRegistry }] = await Promise.all([
      import('../../../../assistant/llm-dispatch.js'), import('../../../../assistant/llm-provider-registry.js'),
    ])
    let named = ''
    return {
      named: () => named,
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
      read: async (typed, words, parts, asks, asked, language) => {
        if (!named) return null
        const answer = await callModel({
          providerId: named,
          need: FAST,
          thinking: false,
          maxTokens: 600,
          system: askedWords(parts, asks, undefined, about, false, language),
          messages: [{ role: 'user', content: said(typed, words, asked) }],
          signal: AbortSignal.timeout(30_000),
        })
        return heardFrom(answer.text, parts, asks)
      },
    }
  } catch { return null }
}
