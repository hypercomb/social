// celebration/celebration-style.ts
//
// HOW THE CELEBRATION LOOKS: as the journal does. Its pages are the journal's
// own strip, and the little laid around them (celebration-sheets.ts) is drawn
// in the same look, by the same colours under the same names
// (revolucionstyle.com/decor/look/journal-look.ts), so a look that changes
// the pages changes all of it.
//
// A look (celebration-document.ts) is colours by those names. One the pages
// do not know, or that is not a colour, colours nothing (`lookWith`).
//
// THE STRIP'S SHEETS are written for the journal's own frame, by its id. The
// celebration's frame is another element, and two elements may not share an
// id, so the same sheets are laid here under this frame's id: the same rules,
// read from the journal's files, never written again.
//
// Sizes are in rem (the page is never docked), and no corner is rounder than 4px.

import { RADIUS, SPACE, TYPE_FAMILY, lookVar, lookVars, lookWith, rem } from '../revolucionstyle.com/decor/look/journal-look.js'
import { JOURNAL_FRAME_ID } from '../revolucionstyle.com/decor/scene/chrome/chrome-sheet.js'
import { PAGES_CLASS, PAGES_CSS } from '../revolucionstyle.com/decor/scene/pages/pages-sheet.js'
import { WRITING_AIDS_CSS } from '../revolucionstyle.com/decor/scene/writing/writing-aids.js'
import type { CelebrationLook } from './celebration-document.js'

const STYLE_ID = 'hc-celebration-styles'
/** The element the strip is laid in: what the journal's frame is to the journal. */
export const CELEBRATION_PAGES_ID = 'hc-celebration-pages'

/** A look, as the frame's own style: the journal's colours with this look's laid over them. */
export const lookStyle = (look: Pick<CelebrationLook, 'colours'> | null): string => lookVars(lookWith(look?.colours))

/** A sheet written for the journal's frame, for this one. */
export const forCelebration = (css: string): string => css.replaceAll(`#${JOURNAL_FRAME_ID}`, `#${CELEBRATION_PAGES_ID}`)

/**
 * Make an element the place the strip is laid: its id, and the strip's sheets
 * under that id. The strip asks for its own sheet by name and leaves one that
 * is there alone (scene-host.ts `sceneSheet`), so this one stands.
 */
export function layPagesSheets(pages: HTMLElement): void {
  pages.id = CELEBRATION_PAGES_ID
  for (const [part, css] of [['pages', PAGES_CSS + PLAIN_PAGE_CSS], ['celebration-writing-aids', WRITING_AIDS_CSS]] as const) {
    if (pages.querySelector(`style[data-journal-sheet="${part}"]`)) continue
    const style = document.createElement('style')
    style.dataset['journalSheet'] = part
    style.textContent = forCelebration(css)
    pages.appendChild(style)
  }
}

const PAPER = `#${JOURNAL_FRAME_ID} .${PAGES_CLASS} .${PAGES_CLASS}-paper`

/**
 * A celebration's page is a plain sheet (jwize, 2026-12-24: "The memorial has
 * different graphics so leave the scroll out of it"). The scroll is the
 * journal's own picture: its rollers, its torn sides and its worn edge are
 * taken off here, after the strip's rules and so over them, and the journal's
 * sheet is untouched. What stays is the paper's colour and the inks on it,
 * which is where a celebration's own graphics are to be laid.
 */
export const PLAIN_PAGE_CSS = `
#${JOURNAL_FRAME_ID} .${PAGES_CLASS}-roller{display:none}
${PAPER}{--torn:${rem(SPACE.md)}}
${PAPER}::before{mask:none;background:${lookVar('plate')};border:1px solid ${lookVar('hairline')};border-radius:${RADIUS.card}}
${PAPER}::after{content:none}
@container (min-width:48rem){${PAPER}{--torn:${rem(SPACE.xl)}}}
`

const P = '.hc-cel'
const v = lookVar
const mix = (token: Parameters<typeof lookVar>[0], share: number): string => `color-mix(in srgb,${v(token)} ${share}%,transparent)`

const CSS = `
${P}-frame{position:absolute;inset:0;display:flex;flex-direction:column;overflow:hidden;outline:none;
  background:${v('ground')};color:${v('inkLoud')};font:400 0.9375rem/1.5 ${TYPE_FAMILY.sans}}
${P}-frame *{box-sizing:border-box}
${P}-frame button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer;text-align:start}
${P}-frame button:disabled{opacity:.45;cursor:default}
${P}-frame :focus-visible{outline:2px solid ${v('accentFill')};outline-offset:2px}

${P}-head{flex:0 0 auto;display:flex;align-items:center;gap:0.5rem;min-height:3.25rem;padding:0.25rem 0.75rem;
  background:${v('plate')};border-bottom:1px solid ${mix('hairline', 45)}}
${P}-frame ${P}-close{flex:0 0 auto;width:2.75rem;height:2.75rem;position:relative}
${P}-close::before{content:'';position:absolute;left:1.15rem;top:1.05rem;width:0.6rem;height:0.6rem;border-left:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg)}
[dir="rtl"] ${P}-close::before{transform:rotate(-135deg);left:0.9rem}
${P}-frame ${P}-who{flex:1 1 auto;min-width:0;min-height:2.75rem;display:flex;align-items:center;gap:0.625rem}
${P}-portrait{flex:0 0 auto;width:2.25rem;height:2.25rem;object-fit:cover;border-radius:4px}
${P}-told{min-width:0;display:flex;flex-direction:column}
${P}-name{font:600 1.125rem/1.25 ${TYPE_FAMILY.serif};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P}-line{font-size:0.8125rem;line-height:1.3;color:${v('inkQuiet')};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P}-frame ${P}-tool{flex:0 0 auto;min-height:2.75rem;padding:0 0.75rem;color:${v('inkPlain')}}
${P}-frame ${P}-tool:hover{color:${v('inkLoud')}}

${P}-said[data-tone="bad"]{color:${v('alert')}}

${P}-pages{flex:1 1 auto;min-height:0;position:relative}
${P}-unread{margin:3rem auto;max-width:28rem;padding:0 1rem;text-align:center;color:${v('inkPlain')}}

${P}-over{position:absolute;inset:0;z-index:20;display:none;overflow:auto;padding:1rem;background:${mix('shadow', 55)}}
${P}-over[data-up]{display:flex;justify-content:center;align-items:flex-start}
${P}-sheet{width:min(34rem,100%);margin:auto 0;display:flex;flex-direction:column;gap:0.75rem;padding:1.25rem;
  background:${v('plate')};border:1px solid ${mix('hairline', 55)};border-radius:4px;box-shadow:0 0.75rem 2rem ${mix('shadow', 35)}}
${P}-heading{margin:0;font:600 1.375rem/1.25 ${TYPE_FAMILY.serif}}
${P}-part{margin:0.75rem 0 0;font-size:0.8125rem;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:${v('inkQuiet')}}
${P}-about{margin:0;color:${v('inkPlain')}}
${P}-strong{color:${v('inkLoud')};font-weight:600}
${P}-quieter{color:${v('inkQuiet')}}
${P}-said{margin:0;min-height:1.5em;color:${v('inkPlain')}}
${P}-field{display:flex;flex-direction:column;gap:0.25rem}
${P}-prompt{font-size:0.875rem;color:${v('inkQuiet')}}
${P}-input{width:100%;min-height:2.75rem;padding:0.5rem 0.625rem;font:inherit;color:inherit;background:${v('sunk')};border:1px solid ${mix('hairline', 55)};border-radius:4px}
textarea${P}-input{resize:vertical}
${P}-row{display:flex;flex-wrap:wrap;align-items:center;gap:0.5rem}
${P}-row>${P}-input{flex:1 1 12rem;width:auto}
/* What finishes a piece of work is a whole row wide, everywhere; beside a field or among its like, it is as wide as its words. */
${P}-frame ${P}-go,${P}-frame ${P}-act{width:100%;min-height:3.25rem;padding:0.5rem 1rem;border-radius:4px;text-align:center;font-weight:600}
${P}-row>${P}-act{width:auto}
${P}-frame ${P}-go{background:${v('accentFill')};color:${v('accentInk')};font-weight:600}
${P}-frame ${P}-act{border:1px solid ${mix('hairline', 70)}}
${P}-frame ${P}-act[aria-pressed="true"]{border-color:${v('accentFill')};box-shadow:inset 0 0 0 1px ${v('accentFill')}}
${P}-frame ${P}-quiet{width:100%;min-height:2.75rem;padding:0 0.5rem;color:${v('inkPlain')};text-align:center}
${P}-pick{display:flex;align-items:center;gap:0.5rem;min-height:2.75rem;color:${v('inkPlain')};cursor:pointer;text-decoration:underline;text-underline-offset:0.2em}
${P}-pick input{position:absolute;width:1px;height:1px;opacity:0}
${P}-pick:focus-within{outline:2px solid ${v('accentFill')};outline-offset:2px}
${P}-picture{align-self:center;max-width:100%;max-height:16rem;object-fit:contain;border-radius:4px}
${P}-hosts{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:0.25rem}
${P}-host{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.25rem 0.75rem}
${P}-host-name{font-weight:600}
${P}-standing{color:${v('inkQuiet')}}
${P}-list{max-width:52rem;margin-inline:auto;padding:0.5rem 1rem 2rem}
${P}-list ul{list-style:none;margin:0;padding:0}
${P}-list li{display:flex}
#${CELEBRATION_PAGES_ID} ${P}-list ${P}-entry{display:flex;align-items:center;gap:0.875rem;flex:1 1 auto;min-width:0;min-height:4.5rem;padding:0.75rem 0.25rem;text-align:start;border-bottom:1px solid ${mix('hairline', 40)}}
@media (hover:hover){#${CELEBRATION_PAGES_ID} ${P}-list ${P}-entry:hover{background:${v('sunk')}}}
#${CELEBRATION_PAGES_ID} ${P}-list ${P}-entry:active ${P}-face{transform:scale(.96)}
${P}-face{flex:0 0 auto;display:grid;place-items:center;width:3.5rem;height:3.5rem;overflow:hidden;border-radius:4px;
  background:${v('sunk')};box-shadow:inset 0 0 0 1px ${mix('hairline', 55)};color:${v('nameRed')};font:400 1.75rem/1 ${TYPE_FAMILY.hand}}
${P}-face img{display:block;width:100%;height:100%;object-fit:cover}
${P}-entry-words{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:0.125rem}
${P}-entry-name{font:400 1.5rem/1.25 ${TYPE_FAMILY.hand};color:${v('nameRed')};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${P}-entry-says{font:400 1rem/1.4 ${TYPE_FAMILY.serif};font-style:normal;color:${v('inkLoud')};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
${P}-entry-where{font-size:0.8125rem;line-height:1.3;color:${v('inkQuiet')};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#${CELEBRATION_PAGES_ID} ${P}-list ${P}-entry-off{flex:0 0 auto;align-self:stretch;max-width:9rem;min-height:2.75rem;padding:0 0.25rem 0 0.75rem;border-bottom:1px solid ${mix('hairline', 40)};text-align:end;font-size:0.875rem;color:${v('inkQuiet')};text-decoration:underline;text-underline-offset:0.2em}
${P}-list-said{margin:1.5rem 0 0;font:400 1.125rem/1.4 ${TYPE_FAMILY.serif};color:${v('inkPlain')}}
${P}-found{display:flex;flex-direction:column;gap:0.5rem;margin-top:0.5rem;padding-top:0.5rem;border-top:1px solid ${mix('hairline', 40)}}
${P}-found-one{display:flex;flex-direction:column;gap:0.25rem;padding-bottom:0.5rem}
${P}-found-name{margin:0;font:600 1.0625rem/1.3 ${TYPE_FAMILY.serif}}

@media (max-width:40rem){
  ${P}-over{padding:0}
  ${P}-sheet{width:100%;min-height:100%;margin:0;border:0;border-radius:0}
  ${P}-line{display:none}
  ${P}-name{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.15}
}
`

/** Put the styles in the document once. */
export function ensureCelebrationStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = STYLE_ID
  style.textContent = CSS
  doc.head.append(style)
}
