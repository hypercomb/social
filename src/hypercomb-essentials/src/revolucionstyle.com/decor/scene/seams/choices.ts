// revolucionstyle.com/decor/scene/seams/choices.ts
//
// SEAM (CT11): offer an aspect's answers. Owned by W1-07.
//
// THE ONE CODE PATH that offers an aspect's answers. An aspect is an artifact
// that tells a page something (kit/decor.ts `DecorAspect`). Set down on a
// page, or pressed, it offers its answers in the picker panel
// (kit/picker-panel/), beside the page it writes on; each one chosen is
// written into the page's words as that part's line. Seals and pickers call
// this; none replaces it.
//
//   answers  what an aspect offers: the tiles under its own tile first, then
//            the ones it came with, each answer once. "Once" is CT6's rule:
//            a starter value is its id, anything else the fold of its words
//            (cigar/cigar-words.ts), so a tile `petit-corona` and a shipped
//            "Petit Corona" are one answer; and a tile that says a shipped
//            answer's words gives way to it even where its id is not the
//            fold of those words (`mild-to-medium` and `mild-medium`).
//   offer    put the panel up: searchable, keyboard first, a row for
//            suggestions when the caller has any, and the participant's own
//            words as an answer when they name none of the others. An aspect
//            that names the entry is one decision, unless the caller says.

import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { childNamesAt } from '../../../../commands/trait-read.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import type { DecorAspect, DecorChoice } from '../../kit/decor.js'
import { itemKey, saidKey } from '../../kit/picker-panel/picker-match.js'
import { openPickerPanel, placePickerPanel } from '../../kit/picker-panel/picker-panel.js'
import type { DecorSpot } from '../../stage/decor-stage.js'

export type SceneChoice = DecorChoice

/** What the panel is asked to offer. */
export interface SceneChoicesAsk {
  readonly host: HTMLElement
  /** The aspect's artifact: what it is called, and what a press does; each
   *  said in the hive's language when it states its key. */
  readonly artifact: {
    readonly label: string
    readonly hint?: string
    readonly labelKey?: string
    readonly hintKey?: string
    /** Its aspect, as far as the panel needs it: one that names the entry
     *  is one decision. */
    readonly aspect?: { readonly names?: boolean }
  }
  readonly choices: readonly DecorChoice[]
  /** Answers offered in a row of their own, ahead of the rest, while nothing
   *  is searched (what others chose, what matches this cigar). */
  readonly suggestions?: readonly DecorChoice[]
  /** What the page already says for this part: labels, ids or words. Each
   *  answer they name comes up chosen. */
  readonly chosen?: readonly string[]
  /** One decision only. Left out, the artifact's aspect says: one that
   *  names the entry is one. */
  readonly one?: boolean
  /** Whether the participant's own words may be the answer. Left out, they may. */
  readonly typed?: boolean
  /** The spot of the page it writes on, when known. */
  readonly beside: DecorSpot | undefined
  /** Where on the surface it was set down. */
  readonly at: { readonly x: number; readonly y: number } | null
  /** An answer was chosen: one offered, or words as typed (a choice with a
   *  label and nothing else, kept as typed). */
  chose(choice: DecorChoice): void
  /** A press anywhere else: "that will do". */
  away(): void
}

/** A panel that is up. */
export interface SceneChoicesPanel {
  close(): void
}

export interface SceneChoices {
  /** Every answer an aspect offers: the tiles under its own tile first, then
   *  the ones it came with, each once. `carried` names it in a warning;
   *  `tile` is its own tile, asked for once its own answers are in. */
  answers(carried: string, aspect: DecorAspect, tile: () => readonly string[]): Promise<DecorChoice[]>
  /** Put the panel up. */
  offer(ask: SceneChoicesAsk): SceneChoicesPanel
}

/** A word said in the hive's language when it states a key the hive knows,
 *  else as the artifact wrote it. */
const said = (key: string | undefined, written: string): string => {
  if (!key) return written
  const word = journalWord(key)
  return word && word !== key ? word : written
}

/** The class the panel's parts carry for the scene. */
const SCENE_PANEL = 'hc-journal-scene-choices'

export const sceneChoices: SceneChoices = {
  async answers(carried, aspect, tile) {
    let choices: readonly DecorChoice[] = []
    try { choices = await aspect.choices() } catch (error) { console.warn(`[journal-scene] ${carried} has nothing to offer:`, error) }
    // THE CHOICES ARE TILES TOO: every tile under the aspect's own tile is an
    // answer it offers, ahead of the ones it came with. Add one among the
    // hexagons and it is here the next time the seal is set down.
    const own = await childNamesAt(tile()).catch(() => [] as string[])
    // What it came with is kept as it came (a word may stand in two
    // families); a tile that names one of those gives way to it, and its id,
    // rather than standing in for it, and two tiles that are one answer are
    // offered once.
    const came = choices.filter(choice => typeof choice?.label === 'string')
    // Each shipped answer is known by its id AND by the fold of its words, so
    // a tile named for the words of an answer whose id is not their fold
    // (`mild-to-medium`, shipped as "Mild to medium" with id `mild-medium`)
    // is that answer, not a second one.
    const have = new Set(came.flatMap(choice => [itemKey(choice), saidKey(choice.label)]).filter(Boolean))
    const mine: DecorChoice[] = []
    for (const name of own) {
      const label = (titleForLabel(name) || name.replace(/[-_]+/g, ' ')).trim()
      const key = itemKey({ label })
      if (!key || have.has(key) || have.has(saidKey(name))) continue
      have.add(key)
      mine.push({ label })
    }
    return [...mine, ...came]
  },

  offer(ask) {
    const { host, artifact } = ask
    const label = said(artifact.labelKey, artifact.label)
    const panel = openPickerPanel<DecorChoice>({
      host,
      title: artifact.hint !== undefined ? said(artifact.hintKey, artifact.hint) : label,
      label,
      items: ask.choices,
      ...(ask.suggestions ? { suggestions: ask.suggestions } : {}),
      ...(ask.chosen ? { chosen: ask.chosen } : {}),
      one: ask.one ?? !!artifact.aspect?.names,
      ...(ask.typed !== undefined ? { typed: ask.typed } : {}),
      name: SCENE_PANEL,
      chose: (item, how) => ask.chose(how.typed ? { label: item.label } : choiceOf(item)),
      away: () => ask.away(),
    })
    placePickerPanel(panel.element, host, { beside: ask.beside, at: ask.at })
    return { close: () => panel.close() }
  },
}

/** An answer as a decision: its words, its family and its id, nothing else. */
const choiceOf = (item: DecorChoice & { readonly note?: string }): DecorChoice => ({
  label: item.label,
  ...(item.group !== undefined ? { group: item.group } : {}),
  ...(item.id !== undefined ? { id: item.id } : {}),
})
