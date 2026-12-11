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
//   offer    draw the drawer out (the picker panel): its answers dealt as
//            cards, suggestions laid nearest with where they came from
//            written on them, the participant's own words on a blank card
//            that also searches, keyboard first. An aspect that names the
//            entry is one decision, unless the caller says. Pressed, the
//            drawer stands beside the thing pressed (`at`, its spot), which
//            stays in sight at its leading edge.
//   said     what a page already says for an aspect's part: the answers on
//            its line, as written. The caller hands them to `offer` as
//            `chosen`, so the drawer and the wheel open on the page.
//   unsaid   the page's words with one answer taken off its part's line,
//            the counterpart of kit/decor.ts `writeAspect` (a line left with
//            nothing on it goes). The contract has no such writer yet (CT1);
//            until it has, this is the one.
//
// FLAVOURS ARE THE WHEEL'S. Flavours are chosen only in the flavour wheel
// (wheel/flavor-wheel.drone.ts and its service), never dealt in the drawer.
// Which aspect is the wheel's is said by its identity, never guessed from
// its answers: the artifact asked for by the word the wheel answers
// (`FLAVOUR_WORD`, the flavour seal). A pairing whose tiles happen to be
// Espresso and Tea is a pairing, and its drawer deals them.
//
// The flavour aspect is handed to the wheel: `wheel:open` with what the page
// already says, and from then on the page says what the wheel says. The
// wheel's whole selection is the aspect's answer: a flavour it selects is
// written, by its id, and one it lets go of is taken off the page again
// (`unchose`), each compared by the wheel's own identity (choice-list.ts
// `valueKey`). It lets go of the wheel when the scene closes it
// (`wheel:close`), when the wheel is closed by its own hand (its Done, its
// backdrop: the scene hears `away`), and when the surface it was opened on is
// taken away (it closes the wheel). With no wheel listening, the drawer opens
// with not a single flavour in it: the participant's own words only.

import { EffectBus } from '@hypercomb/core'
import { titleForLabel } from '../../../../commands/decoration-kind-index.js'
import { childNamesAt } from '../../../../commands/trait-read.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { valueKey } from '../../../journal/choices/choice-list.js'
import { journalWord } from '../../../journal/words/journal-words.js'
import { FLAVOR_INDEX, FLAVOUR_STARTER, FLAVOUR_WORD } from '../../../wheel/flavor-data.js'
import type { DecorAspect, DecorChoice } from '../../kit/decor.js'
import { itemKey, saidKey, typedText } from '../../kit/picker-panel/picker-match.js'
import { openPickerPanel, placePickerPanel } from '../../kit/picker-panel/picker-panel.js'
import type { DecorSpot } from '../../stage/decor-stage.js'

export type SceneChoice = DecorChoice

/** What the panel is asked to offer. */
export interface SceneChoicesAsk {
  readonly host: HTMLElement
  /** The aspect's artifact: what it is called, and what a press does; each
   *  said in the hive's language when it states its key. */
  readonly artifact: {
    /** The word it is asked for by: the wheel's word goes to the wheel. */
    readonly name?: string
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
  /** Where on the surface it was set down; pressed, the spot of the thing
   *  pressed (with its `width`), which the drawer keeps in sight. */
  readonly at: { readonly x: number; readonly y: number; readonly width?: number } | null
  /** An answer was chosen: one offered, or words as typed (a choice with a
   *  label and nothing else, kept as typed). */
  chose(choice: DecorChoice): void
  /** An answer was taken back: the wheel let go of a flavour the page says
   *  (its words as the page says them, and its id). The page loses it
   *  (`unsaid`). Left out, nothing is taken off the page, and a flavour let
   *  go of on the wheel stays written. */
  unchose?(choice: DecorChoice): void
  /** A press anywhere else, or the wheel closed by its own hand: "that will do". */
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
  /** What a page's words already say for a part: the answers on its line, as
   *  written, in order. None for a page that has no such line. */
  said(words: string | undefined, part: string): string[]
  /** The page's words with one answer taken off its part's line: the one
   *  whose words fold to the choice's, or that is its id. A line left with
   *  nothing on it goes; words with no such answer come back as they were. */
  unsaid(words: string, part: string, choice: DecorChoice): string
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

/** The wheel's own effects (wheel/flavor-wheel.drone.ts and its service). */
const WHEEL_OPEN = 'wheel:open'
const WHEEL_CLOSE = 'wheel:close'
const WHEEL_PICKED = 'wheel:selection-changed'

/** The wheel's own service, where the hive has it (registered by
 *  wheel/flavor-wheel.drone.ts): what says whether the wheel is up. */
const WHEEL_SERVICE = '@revolucionstyle.com/FlavorWheelService'

/** Whether an aspect is the flavour wheel's: by its identity, the word the
 *  wheel answers. Never by what its answers happen to say. */
const answeredByWheel = (word: string | undefined): boolean =>
  !!foldValue(word) && foldValue(word) === foldValue(FLAVOUR_WORD)

/** A flavour's identity as the wheel keeps it: its id when it is one of the
 *  wheel's, else the fold of its words (choice-list.ts `valueKey`). */
const wheelKey = (value: unknown): string => valueKey(FLAVOUR_STARTER, value)

/** A flavour as a decision: one of the wheel's by its words, family and id;
 *  anything else as it was written. `words` are kept as the page says them. */
function flavourChoice(value: unknown, words?: string): DecorChoice {
  const found = FLAVOR_INDEX.get(wheelKey(value))
  if (!found) return { label: typedText(words ?? value) }
  return { label: words !== undefined ? typedText(words) : found.note.label, group: found.category.label, id: found.note.id }
}

/** What says whether the wheel is up, as far as the seam reads it. */
interface WheelShown extends EventTarget { readonly visible: boolean }

const wheelService = (): WheelShown | undefined => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(WHEEL_SERVICE)
  return found instanceof EventTarget && 'visible' in found ? found as WheelShown : undefined
}

/**
 * Hand an aspect to the flavour wheel: open it on what the page already
 * says, and from then on keep the page saying what the wheel has selected.
 * Null when no wheel is listening.
 */
function toWheel(ask: SceneChoicesAsk): SceneChoicesPanel | null {
  if (!EffectBus.listens(WHEEL_OPEN)) return null
  // What the page says, by the wheel's key: the decision written for each.
  const written = new Map<string, DecorChoice>()
  for (const said of ask.chosen ?? []) {
    const key = wheelKey(said)
    if (key && !written.has(key)) written.set(key, flavourChoice(said, typeof said === 'string' ? said : undefined))
  }
  const service = wheelService()
  let ready = false
  let up = true
  let watch: MutationObserver | null = null

  /** Let go of the wheel, once; closing it too, unless it closed itself. */
  const release = (closing: boolean): void => {
    if (!up) return
    up = false
    off()
    service?.removeEventListener('change', shut)
    watch?.disconnect()
    if (closing) EffectBus.emitTransient(WHEEL_CLOSE, {})
  }

  // The bus hands a new listener the last selection at once: an older
  // opening's, not this one's, so it is let pass.
  const off = EffectBus.on<{ readonly selected?: readonly unknown[] } | undefined>(WHEEL_PICKED, profile => {
    if (!ready || !up) return
    // Its surface is gone (the scene torn down): nothing is written on a
    // page nobody holds, and the wheel goes with it.
    if (!ask.host.isConnected) { release(true); return }
    const now = new Map<string, unknown>()
    for (const value of profile?.selected ?? []) {
      const key = wheelKey(value)
      if (key && !now.has(key)) now.set(key, value)
    }
    for (const [key, value] of now) {
      if (written.has(key)) continue
      const choice = flavourChoice(value)
      written.set(key, choice)
      ask.chose(choice)
    }
    for (const [key, choice] of [...written]) {
      if (now.has(key)) continue
      written.delete(key)
      ask.unchose?.(choice)
    }
  })

  // The wheel closed by its own hand (its Done, its backdrop) says nothing on
  // the bus; its service says it is no longer up. That will do.
  function shut(): void {
    if (!up || !service || service.visible) return
    release(false)
    ask.away()
  }
  service?.addEventListener('change', shut)

  EffectBus.emitTransient(WHEEL_OPEN, { profile: { selected: [...(ask.chosen ?? [])] } })
  ready = true

  // A surface taken off the page while the wheel is up (the scene torn
  // down) lets go without waiting for a flavour, and takes the wheel down.
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    watch = new MutationObserver(() => { if (!ask.host.isConnected) release(true) })
    watch.observe(document, { childList: true, subtree: true })
  }
  return { close: () => release(true) }
}

/** Where a part's line starts, as kit/decor.ts `writeAspect` finds it: the
 *  part's word and its colon. */
const PART_HEAD = /^\s*([^:：]{1,28})[:：]/
const partOf = (line: string): string => PART_HEAD.exec(line)?.[1] ?? ''
const samePart = (line: string, part: string): boolean => partOf(line).trim().toLowerCase() === part.trim().toLowerCase()
/** The answers a part's line holds, as written. */
const answersOf = (line: string): string[] =>
  line.replace(/^[^:：]*[:：]/, '').split(',').map(answer => answer.trim()).filter(Boolean)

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
    // Flavours are the wheel's. With no wheel to hand them to, the drawer is
    // told the list is the wheel's, and deals none of its flavours.
    const wheel = answeredByWheel(artifact.name)
    if (wheel) {
      const handed = toWheel(ask)
      if (handed) return handed
    }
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
      ...(wheel ? { wheel } : {}),
      name: SCENE_PANEL,
      chose: (item, how) => ask.chose(how.typed ? { label: item.label } : choiceOf(item)),
      away: () => ask.away(),
    })
    placePickerPanel(panel.element, host, { beside: ask.beside, at: ask.at })
    return { close: () => panel.close() }
  },

  said(words, part) {
    if (typeof words !== 'string' || !part.trim()) return []
    const line = words.split(/\r?\n/).find(one => samePart(one, part))
    return line === undefined ? [] : answersOf(line)
  },

  unsaid(words, part, choice) {
    const lines = words.split(/\r?\n/)
    const at = lines.findIndex(one => samePart(one, part))
    if (at < 0) return words
    const gone = new Set([saidKey(choice.label), choice.id ?? ''].filter(Boolean))
    const had = answersOf(lines[at]!)
    const kept = had.filter(answer => !gone.has(saidKey(answer)))
    if (kept.length === had.length) return words
    if (kept.length) lines[at] = `${PART_HEAD.exec(lines[at]!)?.[0] ?? `${part}:`} ${kept.join(', ')}`
    else lines.splice(at, 1)
    return lines.join('\n')
  },
}

/** An answer as a decision: its words, its family and its id, nothing else. */
const choiceOf = (item: DecorChoice & { readonly note?: string }): DecorChoice => ({
  label: item.label,
  ...(item.group !== undefined ? { group: item.group } : {}),
  ...(item.id !== undefined ? { id: item.id } : {}),
})
