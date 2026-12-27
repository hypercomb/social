// revolucionstyle.com/decor/kit/parts/band/band-pick.ts
//
// THE BAND OF THE CIGAR ITSELF, CHOSEN (jwize 2026-12-25: "the actual band of
// the real cigar can be replaced by the participant").
//
// One row, laid in the maker's drawer ahead of its answers. It is one piece
// of the answers' own paper, a row like each of them, not a form:
//
//   NOTHING WORN   "Use a photo of this cigar's band". A press opens the
//                  device's own picture picker (a file input the participant
//                  presses; never the camera or the microphone asked of the
//                  page). The picture chosen is handed to whoever holds the
//                  row (`take`), who keeps it and answers its signature; the
//                  cigar wears it at once (`wear`).
//   WORN           a small picture of the band and "This cigar's own band",
//                  and at the row's end "Take it off". A press on the row
//                  chooses another picture (it is called so for one who
//                  cannot see it); a press on its end takes the band off,
//                  there in the drawer, and the house's bands are back.
//
// THE PICTURE IS TAKEN WHOLE. It goes once round the cigar with its middle at
// the seal (band-own.ts), so a picture of the band pressed flat, edge to edge,
// is what reads best; nothing here crops or straightens it.
//
// It keeps nothing itself: no store, no draft. What is worn is asked
// (`worn`), a signature's picture is asked (`picture`), and the two acts are
// the holder's. Every word is the journal's (words/words.json).
//
// Framework-free DOM. Registers nothing; the caller holds what it makes.

import { RADIUS, SPACE, TOUCH_MIN_REM, TYPE, fontOf } from '../../../look/journal-look.js'
import { PAPER_EDGE, len as r, lift, role } from '../../../look/surfaces.js'
import { journalWord } from '../../../../journal/words/journal-words.js'
import { CARD_PAPER, ON_PAPER } from '../card/card.js'
import { en as ENGLISH } from './words/words.json'

/** Every key the row says, in the band's own fragment. */
export const BAND_PICK_KEYS = Object.freeze({
  pick: 'journal.band.own.pick',
  worn: 'journal.band.own.worn',
  change: 'journal.band.own.change',
  remove: 'journal.band.own.remove',
  taking: 'journal.band.own.taking',
  refused: 'journal.band.own.refused',
} as const)

const word = (key: string): string => {
  const said = journalWord(key)
  return said !== key ? said : (ENGLISH as Readonly<Record<string, string>>)[key] ?? key
}

/** What the row asks of whoever holds it. */
export interface BandPickAsk {
  /** The band the entry wears now, by its picture's signature; null, the house's. */
  worn(): string | null
  /** A signature's picture, to show small. */
  picture(sig: string): Promise<Blob | null>
  /** Keep a picture the participant chose, and answer its signature; null where it cannot be kept. */
  take(picture: Blob): Promise<string | null>
  /** The entry wears this picture; null, it wears none of its own. */
  wear(sig: string | null): void
}

/** The row, made. */
export interface BandPick {
  readonly element: HTMLElement
  /** What is worn changed from outside: it is shown again. */
  refresh(): void
  /** Let go of what it holds (a picture's address). */
  dispose(): void
}

export const BAND_PICK_CLASS = 'hc-journal-band-pick'
const B = `.${BAND_PICK_CLASS}`
const SHEET = 'band-pick'
const TOUCH = r(TOUCH_MIN_REM)

const CSS = `
${B}{${ON_PAPER};box-sizing:border-box;flex:1 1 100%;min-width:0;display:flex;align-items:stretch;min-height:${r(Math.max(TOUCH_MIN_REM, 3))};border-radius:${RADIUS.card};background-color:${role('plate')};background-image:${CARD_PAPER};box-shadow:${PAPER_EDGE},${lift('rest')};color:${role('inkLoud')};font:${fontOf(TYPE.control)}}
${B} [hidden]{display:none!important}
${B}-press,${B}-off{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;font:inherit;border-radius:${RADIUS.card}}
${B}-press{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:${r(SPACE.md)};padding:${r(SPACE.sm)} ${r(SPACE.lg)};text-align:start}
${B}-press[aria-busy="true"]{cursor:progress}
${B}-off{flex:none;display:flex;align-items:center;justify-content:center;min-width:${TOUCH};max-width:45%;padding:${r(SPACE.sm)} ${r(SPACE.md)};border-inline-start:${r(SPACE.hair)} dotted ${role('hairline')};color:${role('inkPlain')};text-align:center;overflow-wrap:anywhere}
${B}-press:focus-visible,${B}-off:focus-visible{outline:${r(0.125)} solid ${role('gilt')};outline-offset:-${r(0.25)}}
${B}-preview{flex:none;inline-size:${r(4.5)};block-size:${r(1.75)};border-radius:${RADIUS.control};overflow:hidden;background-color:${role('sunk')};box-shadow:${PAPER_EDGE}}
${B}-preview>img{display:block;inline-size:100%;block-size:100%;object-fit:cover}
${B}-words{flex:1 1 auto;min-width:0;display:grid;gap:${r(SPACE.hair)};overflow-wrap:anywhere}
${B}-note{font-size:1rem;line-height:1.3;color:${role('alert')}}
`

function sheet(host: ParentNode): void {
  if (host.querySelector(`style[data-journal-sheet="${SHEET}"]`)) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = SHEET
  style.textContent = CSS
  host.appendChild(style)
}

/**
 * The row. `host` is the surface it is laid on (its sheet is given to it
 * once). It shows what is worn as it is made; a picture chosen is taken, worn
 * and shown at once.
 */
export function bandPick(host: HTMLElement, ask: BandPickAsk): BandPick {
  sheet(host)
  const element = document.createElement('div')
  element.className = BAND_PICK_CLASS

  const press = document.createElement('button')
  press.type = 'button'
  press.className = `${BAND_PICK_CLASS}-press`
  const preview = document.createElement('span')
  preview.className = `${BAND_PICK_CLASS}-preview`
  preview.setAttribute('aria-hidden', 'true')
  const image = document.createElement('img')
  image.alt = ''
  image.decoding = 'async'
  preview.appendChild(image)
  const words = document.createElement('span')
  words.className = `${BAND_PICK_CLASS}-words`
  const said = document.createElement('span')
  const note = document.createElement('span')
  note.className = `${BAND_PICK_CLASS}-note`
  note.setAttribute('role', 'status')
  words.append(said, note)
  press.append(preview, words)

  const off = document.createElement('button')
  off.type = 'button'
  off.className = `${BAND_PICK_CLASS}-off`
  off.textContent = word(BAND_PICK_KEYS.remove)

  // The device's own picture picker: pressed by the participant, never opened for them.
  const file = document.createElement('input')
  file.type = 'file'
  file.accept = 'image/*'
  file.hidden = true
  file.tabIndex = -1
  file.setAttribute('aria-hidden', 'true')

  element.append(press, off, file)

  let disposed = false
  let busy = false
  let refused = false
  let url: string | null = null
  /** The signature whose picture is shown, or asked for. */
  let shown: string | null = null

  const forget = (): void => {
    if (url) { try { URL.revokeObjectURL(url) } catch { /* gone */ } }
    url = null
    image.removeAttribute('src')
  }

  const draw = (): void => {
    const sig = ask.worn()
    preview.hidden = !sig
    off.hidden = !sig || busy
    press.setAttribute('aria-busy', busy ? 'true' : 'false')
    said.textContent = word(busy ? BAND_PICK_KEYS.taking : sig ? BAND_PICK_KEYS.worn : BAND_PICK_KEYS.pick)
    // A picture that could not be used is said on the row; what a press on a worn band does is said to one who cannot see the picture.
    note.textContent = refused ? word(BAND_PICK_KEYS.refused) : ''
    note.hidden = !refused
    if (sig && !busy) press.setAttribute('aria-description', word(BAND_PICK_KEYS.change))
    else press.removeAttribute('aria-description')
    if (sig === shown) return
    shown = sig
    forget()
    if (!sig) return
    void ask.picture(sig).then(blob => {
      if (disposed || shown !== sig || !blob) return
      url = URL.createObjectURL(blob)
      image.src = url
    }, () => undefined)
  }

  press.addEventListener('click', () => { if (!busy && !disposed) file.click() })
  off.addEventListener('click', () => {
    if (busy || disposed) return
    refused = false
    ask.wear(null)
    draw()
    press.focus({ preventScroll: true })
  })
  file.addEventListener('change', () => {
    const picture = file.files?.[0]
    // The same picture chosen again is a change again.
    file.value = ''
    if (!picture || busy || disposed) return
    busy = true
    refused = false
    draw()
    void ask.take(picture).then(sig => sig, () => null).then(sig => {
      busy = false
      if (disposed) return
      if (sig) ask.wear(sig)
      else refused = true
      draw()
    })
  })
  // A press on the hidden picker is its own: it never reaches the drawer as a choice.
  file.addEventListener('click', event => event.stopPropagation())

  draw()
  return {
    element,
    refresh: () => { if (!disposed) draw() },
    dispose: () => { disposed = true; forget() },
  }
}
