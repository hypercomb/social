// revolucionstyle.com/decor/scene/pages/pages-screen-pictures.ts
//
// A TOLD ANSWER'S PICTURE, for the journal screen (D-59): what a thing that
// shows nowhere on the cigar (a flavour) is seen by while it is highlighted.
//
// The picture is the one the package ships for that answer, the same one its
// chooser shows: the drawing room's still, by the thing's own name and the
// answer's id (kit/parts/drawn `drawnPictures`), shown by the kit's place for
// an answer's picture (kit/answer-picture). Nothing here knows a thing or an
// answer by name, and nothing is fetched from anywhere but where the kit
// reads a shipped file. An answer nobody drew has no picture, and the screen
// keeps no room for one.
//
// Every place made is let go of together (`drop`), when the screen closes.

import { answerPicture, type AnswerPictureSlot } from '../../kit/answer-picture/answer-picture.js'
import { drawnPictures } from '../../kit/parts/drawn/drawn-pictures.js'
import { LOOK } from '../../look/journal-look.js'

export interface ToldPictures {
  /** A place holding the picture of one answer of a thing; null where nobody drew one. */
  of(name: string, id: string): HTMLElement | null
  /** Let go of every place made. */
  drop(): void
}

/** The most device pixels to one CSS pixel a still is asked at. */
const DENSEST = 2

export function toldPictures(): ToldPictures {
  const slots: AnswerPictureSlot[] = []
  return {
    of(name, id) {
      const pictures = drawnPictures(name)
      if (!pictures?.has(id)) return null
      const place = document.createElement('span')
      place.style.cssText = 'position:relative;display:block;width:100%;height:100%'
      const dense = Math.min(DENSEST, globalThis.devicePixelRatio || 1)
      const [wide, high] = pictures.room
      try {
        const slot = answerPicture(place, pictures)
        slots.push(slot)
        // The shipped picture alone: nobody paints a list of them live on a phone.
        slot.show({ id, seed: 0, width: Math.round(wide * dense), height: Math.round(high * dense), look: LOOK }, 'still')
      } catch {
        return null
      }
      return place
    },
    drop() {
      for (const slot of slots.splice(0)) slot.dispose()
    },
  }
}
