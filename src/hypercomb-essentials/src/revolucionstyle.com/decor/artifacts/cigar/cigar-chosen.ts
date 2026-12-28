// revolucionstyle.com/decor/artifacts/cigar/cigar-chosen.ts
//
// THE CIGAR THAT WAS CHOSEN. The cigar on the desk is the cigar of this
// smoke: when the entry names a cigar, or the page is told its vitola or its
// wrapper, the cigar is shown as that one.
//
// It reads the entry in progress through the scene, by word, and never the
// store (kit/scene.ts `DecorDraft`, `resource`):
//
//   cigar    the entry's cigar: the signature of its record (CT5,
//            cigar/cigar-record.ts). The record is asked of the scene and
//            read strictly; its vitola and wrapper are what is shown.
//   vitola   an answer the vitola seal set down on the page
//   wrapper  an answer the wrapper seal set down on the page
//
// EVERYTHING ELSE THE ENTRY TELLS (D-54) is read beside them: how it burned
// and drew, what it tasted of, its moment, its minutes, its marks
// (cigar-told.ts), and its MAKER, for the band: the `brand` said on the page,
// else the record's. The house's own name keeps the house's bands.
//
// The record wins over a seal's vitola or wrapper: it is the cigar itself. A word the
// cigar has no shape for (a vitola it does not know, a wrapper that is not
// one of the nine shades) is left out, and the cigar keeps what it showed.
// Where nothing is chosen the cigar is as its tile's settings say.
//
// THE LEAF IT WEARS (`CigarTold.wrap`) is the wrapper the page tells, at the
// stop it is told at, wherever that is the shade the cigar is shown in. Where
// the record names another wrapper, or the page's words name a shade and no
// answer the journal offers (`Maduro San Andrés`), it is that shade's own
// leaf, plainly. Nobody saying a wrapper, it wears none: the plain cigar.
//
// The record arrives when it arrives. Nothing waits for it: the cigar shows
// what it already knows, and is set again when the record comes. A record
// that comes for a cigar no longer chosen is dropped, whenever it comes: it
// never takes the place of the record of the cigar that is chosen now.

import type { DecorScene } from '../../kit/scene.js'
import type { DecorValue } from '../../kit/decor.js'
import { parseCigarRecord } from '../../../cigar/cigar-record.js'
import { foldValue } from '../../../cigar/cigar-words.js'
import { ratingDraftWord, ratingRows } from '../../../journal/marks/rating-marks.js'
import { HOUSE_BAND_WORD, HOUSE_NAME } from '../../kit/parts/band/band.js'
import { CIGAR_BANDS_OFF_WORD, CIGAR_BURNT_WORD, CIGAR_TOLD_WORDS, CIGAR_WHEN_WORD, CIGAR_WRAPPER_WORD, cigarTold, cigarWrap, isMarkWord, type CigarTold } from './cigar-told.js'
import { shadeOf as formShade, vitolaOf as formVitola, type CigarShade, type CigarVitola } from '../../../cigar/cigar-form.js'

/** The words the cigar reads the entry by. */
export const CIGAR_CHOSEN_WORDS = Object.freeze({ cigar: 'cigar', vitola: 'vitola', wrapper: CIGAR_WRAPPER_WORD } as const)
/** The word a maker's name is said under. */
export const BRAND_WORD = 'brand'

/** What the entry says of the cigar. Either may be absent. */
export interface CigarChosen {
  readonly vitola?: CigarVitola
  readonly shade?: CigarShade
}

/** A name as two spellings of it meet: folded, its accents off. */
const plainName = (name: string): string => foldValue(name).normalize('NFD').replace(/\p{M}+/gu, '')
const HOUSE = [HOUSE_NAME, HOUSE_BAND_WORD].map(plainName)

/** The maker whose band it wears: the brand said on the page, else the
 *  record's, and nobody for the house's own cigars. The page is asked first:
 *  a cigar named in words nobody knows is recorded with them as its maker. */
function makerOf(said: string | undefined, recorded: string | undefined): string {
  const name = said?.trim() || (recorded?.replace(/-/g, ' ') ?? '')
  return HOUSE.includes(plainName(name)) ? '' : name
}

/** Every word that changes the cigar, but for the marks. */
const WATCHED: ReadonlySet<string> = new Set([...Object.values(CIGAR_CHOSEN_WORDS), BRAND_WORD, CIGAR_WHEN_WORD, CIGAR_BURNT_WORD, CIGAR_BANDS_OFF_WORD, ...CIGAR_TOLD_WORDS])

const SIGNATURE = /^[0-9a-f]{64}$/

/** The last value held under a word, as text. */
const lastText = (values: readonly DecorValue[]): string | undefined => {
  for (let i = values.length - 1; i >= 0; i--) if (typeof values[i] === 'string' && values[i]) return values[i] as string
  return undefined
}

/** A vitola or a shade from what was written: the one form's readers
 *  (cigar/cigar-form.ts), a vitola by its own name and a shade as the one
 *  wrapper-to-leaf reader reads it (`Connecticut shade`, `Maduro San
 *  Andrés`). Nothing where they name none. */
const vitolaOf = (word: unknown): CigarVitola | undefined => formVitola(word) ?? undefined
const shadeOf = (word: unknown): CigarShade | undefined => formShade(word) ?? undefined

/** A blob's bytes. */
const bytesOf = async (blob: Blob): Promise<Uint8Array> => {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer())
  // A FileReader answers where a stand-in blob has no `arrayBuffer`.
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer))
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

/**
 * Follow what the entry says of the cigar. `show` is called with what is
 * chosen now and everything else that is told, at once, and again whenever
 * either changes, with the word that changed it ('' the first time). Answers
 * the way to stop following. Without a scene there is nothing to follow.
 */
export function followChosenCigar(scene: DecorScene | undefined, show: (chosen: CigarChosen, told: CigarTold, word: string) => void): () => void {
  if (!scene?.draft) return () => {}
  const draft = scene.draft
  let record: { sig: string; chosen: CigarChosen; brand: string } | null = null
  // The marks' rows: the form's, and any other the entry is told one under.
  const marks = new Set(ratingRows().map(ratingDraftWord))
  let asking = ''
  let gone = false
  let last = ''

  const tell = (word: string): void => {
    if (gone) return
    const sig = lastText(draft.read(CIGAR_CHOSEN_WORDS.cigar))
    const fromRecord = record && record.sig === sig ? record.chosen : {}
    const maker = makerOf(lastText(draft.read(BRAND_WORD)), record && record.sig === sig ? record.brand : undefined)
    const read = cigarTold(asked => draft.read(asked), [...marks], maker)
    const vitola = vitolaOf(lastText(draft.read(CIGAR_CHOSEN_WORDS.vitola)))
    // A wrapper answered in words the form does not read is the shade its answer is.
    const shade = shadeOf(lastText(draft.read(CIGAR_CHOSEN_WORDS.wrapper))) ?? shadeOf(read.wrap?.of)
    const chosen: CigarChosen = { ...(vitola ? { vitola } : {}), ...(shade ? { shade } : {}), ...fromRecord }
    // The leaf is the shade's it is shown in: the page's own stop of it, else that shade plainly.
    const told = chosen.shade && read.wrap?.of !== chosen.shade
      ? Object.freeze({ ...read, wrap: cigarWrap(chosen.shade, draft.read(CIGAR_WHEN_WORD).at(-1)) })
      : read
    const said = JSON.stringify([chosen, told])
    if (said === last) return
    last = said
    show(chosen, told, word)
  }

  const ask = (): void => {
    const sig = lastText(draft.read(CIGAR_CHOSEN_WORDS.cigar))
    if (!sig || !SIGNATURE.test(sig) || sig === asking || record?.sig === sig) return
    asking = sig
    void scene.resource(sig)
      .then(async blob => {
        if (gone || !blob) return
        const parsed = await parseCigarRecord(await bytesOf(blob), sig)
        // Reads finish in any order: one for a cigar the entry no longer
        // names is dropped, never kept over the record of the one it does.
        if (gone || !parsed.ok || lastText(draft.read(CIGAR_CHOSEN_WORDS.cigar)) !== sig) return
        const vitola = vitolaOf(parsed.record.vitola)
        const shade = shadeOf(parsed.record.wrapper)
        record = { sig, chosen: { ...(vitola ? { vitola } : {}), ...(shade ? { shade } : {}) }, brand: parsed.record.brand }
        tell(CIGAR_CHOSEN_WORDS.cigar)
      })
      .catch(() => { /* not here: the cigar keeps what it shows */ })
      .finally(() => { if (asking === sig) asking = '' })
  }

  const stop = draft.watch(word => {
    if (isMarkWord(word)) marks.add(word)
    else if (!WATCHED.has(word)) return
    if (word === CIGAR_CHOSEN_WORDS.cigar) ask()
    tell(word)
  })
  ask()
  tell('')
  return () => {
    gone = true
    stop()
  }
}
