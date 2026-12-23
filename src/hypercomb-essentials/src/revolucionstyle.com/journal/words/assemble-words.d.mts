// revolucionstyle.com/journal/words/assemble-words.d.mts
//
// The types of assemble-words.mjs, for the specs that hold it to the
// convention. Written by hand beside the script; nothing emits it.

/** One locale's words: key to text. */
export type LocaleWords = Record<string, string>

/** A fragment, and the gathered document: locale to that locale's words. */
export type Words = Record<string, LocaleWords>

export interface FoundFragment {
  /** The fragment's path under the directory it was found in, forward slashes. */
  readonly where: string
  /** What the file parsed to; `undefined` when it is not JSON. */
  readonly fragment: unknown
}

export interface AssemblerPaths {
  readonly domain: string
  readonly catalogs: string
  readonly gathered: string
}

export type Destination = 'catalogs' | 'module' | 'both'

export const PREFIX: string
export const FRAGMENT_DIRECTORY: string
export const FRAGMENT_FILE: string
export const DESTINATION: Destination
export const paths: AssemblerPaths

export function placeholders(text: string): string[]
export function fragmentProblems(fragment: unknown, locales: readonly string[]): string[]
export function gather(fragments: readonly FoundFragment[], locales: readonly string[]): { words: Words; problems: string[] }
export function assembleCatalog(catalog: LocaleWords, words: LocaleWords): LocaleWords
export function serialize(value: unknown, like?: string): string
export function shippedLocales(catalogDirectory: string): string[]
export function findFragments(directory: string): FoundFragment[]
export function plan(to?: Destination, at?: AssemblerPaths): {
  locales: string[]
  fragments: FoundFragment[]
  words: Words
  problems: string[]
  files: { file: string; now: string; next: string }[]
}
