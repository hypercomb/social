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
// The record wins over a seal's answer: it is the cigar itself. A word the
// cigar has no shape for (a vitola it does not know, a wrapper that is not
// one of the nine shades) is left out, and the cigar keeps what it showed.
// Where nothing is chosen the cigar is as its tile's settings say.
//
// The record arrives when it arrives. Nothing waits for it: the cigar shows
// what it already knows, and is set again when the record comes. A record
// that comes for a cigar no longer chosen is dropped, whenever it comes: it
// never takes the place of the record of the cigar that is chosen now.

import type { DecorScene } from '../../kit/scene.js'
import type { DecorValue } from '../../kit/decor.js'
import { parseCigarRecord } from '../../../cigar/cigar-record.js'
import { shadeOf as formShade, vitolaOf as formVitola, type CigarShade, type CigarVitola } from '../../../cigar/cigar-form.js'

/** The words the cigar reads the entry by. */
export const CIGAR_CHOSEN_WORDS = Object.freeze({ cigar: 'cigar', vitola: 'vitola', wrapper: 'wrapper' } as const)

/** What the entry says of the cigar. Either may be absent. */
export interface CigarChosen {
  readonly vitola?: CigarVitola
  readonly shade?: CigarShade
}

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
 * chosen now, at once, and again whenever it changes. Answers the way to stop
 * following. Without a scene there is nothing to follow.
 */
export function followChosenCigar(scene: DecorScene | undefined, show: (chosen: CigarChosen) => void): () => void {
  if (!scene?.draft) return () => {}
  const draft = scene.draft
  let record: { sig: string; chosen: CigarChosen } | null = null
  let asking = ''
  let gone = false
  let last = ''

  const tell = (): void => {
    if (gone) return
    const sig = lastText(draft.read(CIGAR_CHOSEN_WORDS.cigar))
    const fromRecord = record && record.sig === sig ? record.chosen : {}
    const vitola = vitolaOf(lastText(draft.read(CIGAR_CHOSEN_WORDS.vitola)))
    const shade = shadeOf(lastText(draft.read(CIGAR_CHOSEN_WORDS.wrapper)))
    const chosen: CigarChosen = { ...(vitola ? { vitola } : {}), ...(shade ? { shade } : {}), ...fromRecord }
    const said = JSON.stringify(chosen)
    if (said === last) return
    last = said
    show(chosen)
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
        record = { sig, chosen: { ...(vitola ? { vitola } : {}), ...(shade ? { shade } : {}) } }
        tell()
      })
      .catch(() => { /* not here: the cigar keeps what it shows */ })
      .finally(() => { if (asking === sig) asking = '' })
  }

  const stop = draft.watch(word => {
    if (word !== CIGAR_CHOSEN_WORDS.cigar && word !== CIGAR_CHOSEN_WORDS.vitola && word !== CIGAR_CHOSEN_WORDS.wrapper) return
    if (word === CIGAR_CHOSEN_WORDS.cigar) ask()
    tell()
  })
  ask()
  tell()
  return () => {
    gone = true
    stop()
  }
}
