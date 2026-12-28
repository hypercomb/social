// revolucionstyle.com/journal/words/journal-words.drone.ts
//
// THE JOURNAL'S WORDS TRAVEL WITH THE MODULE. When the hive's language
// service is there, this bee hands it the journal's words in every language,
// under the module's own namespace. It is the only file in the journal that
// registers a translation. It also answers how every language says one key
// (`everyWay`), so a line written in another language is still read back.
//
// What it registers is journal-words.gathered.json, which assemble-words.mjs
// writes from every package's fragment. Nobody edits that file by hand.
//
// It stays awake (no `renders`, no `wakesOn`): a word has to be there before
// the first thing that says it.

import { Drone, I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import GATHERED from './journal-words.gathered.json'
import { JOURNAL_WORDS_KEY, JOURNAL_WORDS_NAMESPACE } from './journal-words.js'

const WORDS_KEY = JOURNAL_WORDS_KEY

export class JournalWordsDrone extends Drone {
  readonly namespace = JOURNAL_WORDS_NAMESPACE

  public override description =
    'Carries the journal\'s words in every language, under the module\'s own namespace.'

  protected override sense = (): boolean => false

  /** A key as each language the module carries says it, once each: how a
   *  reader knows a line written in another language (journal-words.ts
   *  `journalWordsEverywhere`). */
  everyWay(key: string): readonly string[] {
    const ways = new Set<string>()
    for (const words of Object.values(GATHERED as Record<string, Record<string, string>>)) {
      const said = words[key]
      if (typeof said === 'string' && said.trim()) ways.add(said.trim())
    }
    return [...ways]
  }

  /** Every key that begins this way (journal-words.ts `journalKeysUnder`). */
  keysUnder(prefix: string): readonly string[] {
    return Object.keys((GATHERED as Record<string, Record<string, string>>)['en'] ?? {}).filter(key => key.startsWith(prefix))
  }
}

const ioc = (globalThis as {
  ioc?: {
    register?: (key: string, value: unknown) => void
    whenReady?: (key: string, callback: (value: unknown) => void) => void
  }
}).ioc

ioc?.whenReady?.(I18N_IOC_KEY, (value: unknown) => {
  const i18n = value as I18nProvider
  for (const [locale, words] of Object.entries(GATHERED as Record<string, Record<string, string>>)) {
    i18n.registerTranslations(JOURNAL_WORDS_NAMESPACE, locale, words)
  }
})

ioc?.register?.(WORDS_KEY, new JournalWordsDrone())
