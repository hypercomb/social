// revolucionstyle.com/decor/scene/pages/pages-ink.ts
//
// THE INKS AN ENTRY IS WRITTEN IN, on the pages as on the scroll in the room
// (artifacts/scroll/scroll-type.ts): the cigar's name in the name's red, a
// title in its own word's ink with its colon, the rest in the hand's.

import { LOOK, wordInk } from '../../look/journal-look.js'

const TITLE = /^(\s*([^:：]{1,28})[:：])(.*)$/u

const inkRun = (text: string, ink: string): HTMLElement => {
  const run = document.createElement('span')
  run.style.color = ink
  run.textContent = text
  return run
}

/** A title at the head of its line. */
export function inkLabel(word: string): HTMLElement {
  const label = document.createElement('b')
  label.style.color = wordInk(word)
  label.textContent = `${word}:`
  return label
}

/** Words as they are written, every letter kept; `named`: the first line is the cigar's name unless it opens with a title. */
export function inkLines(words: string, named = false): Node[] {
  return words.split('\n').flatMap((line, index): Node[] => {
    const title = TITLE.exec(line)
    const set: Node[] = title ? [inkRun(title[1]!, wordInk(title[2]!)), document.createTextNode(title[3]!)]
      : named && index === 0 ? [inkRun(line, LOOK.nameRed)] : [document.createTextNode(line)]
    return index ? [document.createTextNode('\n'), ...set] : set
  })
}
