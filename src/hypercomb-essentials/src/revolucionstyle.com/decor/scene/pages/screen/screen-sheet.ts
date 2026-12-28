// revolucionstyle.com/decor/scene/pages/screen/screen-sheet.ts
//
// HOW THE JOURNAL SCREEN IS LAID (journal-screen.md sections 3 and 6 and the
// two rulings of 2026-12-24; final/PLAN.md section 2). One sheet, and on it
// only words: no panel, card, roller, torn edge or box round anything, and
// none round the viewport.
//
//   EVERYTHING FLOWS. No rule here places a thing by number. A question or
//   an answer of two lines pushes what follows down. The one thing computed
//   is the viewport's box, which journal-screen.ts places.
//
//   COLUMNS COME FROM THE ROOM (`data-columns`, screen-columns.ts). With one
//   the viewport lies across the top and stays there while the page scrolls
//   under a soft fade of the ground; with two or three the cigar lies across
//   the head and everything told is in sight at once. The least a column may
//   be is data, handed in as custom properties: no width is written here.
//
//   NOTHING HERE MAKES TYPE SMALLER AS ROOM SHRINKS. Every voice has one
//   size wherever it stands; the answers and the words are a little larger
//   in one column than beside each other, and nothing is smaller on a
//   narrower surface than on a wider one. The hand is never under 1.1875rem,
//   and nothing read is under 1rem. A hand does not hyphenate: its words go
//   to the next line whole.
//
//   EVERY NUMBER THAT IS A RULE IS DATA (screen-rules.json), handed in as a
//   custom property: the columns, the measure of the words, the fades, the
//   strip, the room the opened told thing may take.
//
//   THREE VOICES. Source Serif 4 italic asks and titles; the hand answers;
//   Inter works. Sizes are rem.
//
//   THE SMOKE'S TIMELINE is a hairline rail in the strip, where the key lay:
//   gilt ticks, a gilt line over a third told, one taller tick for the place
//   in view. Nothing filled, nothing boxed. A line the point in view changed
//   carries a gilt rule at its leading edge, in the margin, so no letter
//   moves for it; and a line holds every way it is answered along the smoke
//   in one place, so it is as tall at every place and nothing under it moves.
//
//   THE BAR (screen-bar-sheet.ts) lies under the rail and has a room of its
//   own, `--hcs-bar`: the height the screen says while an entry has anything
//   for it, and 0px otherwise, so every rule that adds it here is the rule it
//   was before. The page starts under it in one column; beside each other the
//   answers and the words stand clear of it, and side by side the cigar's row
//   keeps it. Its own rules (`screenBarCss`) are put in the document with
//   these, in the one style element and after everything here
//   (`screenStyled`); `screenCss()` stays the screen's own rules, which the
//   screen's own guards read.
//
//   LESS MOTION: nothing slides. Every transition here is inside the
//   `no-preference` query.
//
// Colours are the look's (screen-look.ts), by custom property.

import { EASE, MOTION, TYPE_FAMILY, easeCss } from '../../../look/journal-look.js'
import { screenBarCss } from './screen-bar-sheet.js'

export const SCREEN_CLASS = 'hc-journal-screen'

const S = `.${SCREEN_CLASS}`
const SERIF = TYPE_FAMILY.serif, SANS = TYPE_FAMILY.sans, HAND = TYPE_FAMILY.hand
const hand = (size: string, line: number): string => `font:italic 400 ${size}/${line} ${HAND}`
const ONE = `${S}[data-columns="1"]`, MORE = `${S}:not([data-columns="1"])`, THREE = `${S}[data-columns="3"]`
const LONG = `${MORE}[data-long][data-deep]`
const SIDE = `${MORE}[data-thirds="side"]`
const BARE = `${MORE}[data-bare]`
/** Said, and not shown: for what a reader of the screen hears and no eye needs. */
const UNSEEN = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
/** The page leaves under the viewport through a soft fade of the ground, and meets the ways the same way. */
const PAGE = 'linear-gradient(to bottom,transparent,black var(--hcs-fade),black calc(100% - var(--hcs-fade)),transparent)'
/** Where a room's own scroll has more above or below, it fades there. */
const RUNS = (room: string): string => `linear-gradient(to bottom,transparent,black var(--hcs-${room}-up,0px),black calc(100% - var(--hcs-${room}-down,0px)),transparent)`
const GILT = 'background:linear-gradient(var(--hcs-gilt),var(--hcs-gilt)) 0 100%/100% .125rem no-repeat;padding-bottom:.25rem;-webkit-box-decoration-break:clone;box-decoration-break:clone'

export function screenCss(): string {
  return `
${S}{--hcs-fade:1rem;--hcs-gap:1.5rem;--hcs-strip:1.5rem;--hcs-button:min(2.75rem,56px);--hcs-prose:1.1875rem;position:absolute;inset:0;z-index:6;overflow:hidden;outline:none;color:var(--hcs-plain);font:500 1rem/1.4 ${SANS};text-align:start;-webkit-text-size-adjust:100%;text-size-adjust:100%}
:where(${S}),:where(${S}) *{box-sizing:border-box}
:where(${S}) :where(h1,h2,p,ol,ul,li,figure){margin:0;padding:0;list-style:none;font:inherit}
:where(${S}-say,${S}-act,${S}-open,${S}-step,${S}-ways button,${S}-rail-add,${S}-here-rest,${S}-here-more,${S}-here-add,button${S}-bar-item,${S}-bar-way,${S}-cover-back,${S}-cover-grow){all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent}
${S} [hidden]{display:none!important}
${S} :focus-visible{outline:.125rem solid var(--hcs-gilt);outline-offset:.125rem;border-radius:.125rem}
${S}-ground{position:absolute;inset:0;background:var(--hcs-ground)}
${S}-stage{position:absolute;inset:0;pointer-events:none}
/* One rem, for hearing the text size change. */
${S}-rem{position:absolute;width:1rem;height:1rem;visibility:hidden;pointer-events:none}

/* ── the viewport: its box is the cigar's, its strip the key's ── */
${S}-view{position:absolute;left:0;top:0;z-index:3}
${S}-open{position:absolute;inset:0 0 var(--hcs-strip) 0;cursor:zoom-in;touch-action:pan-y}
/* The keyboard's focus on the viewport is marked in its strip, never over the cigar: the key in gilt, or a gilt line where the key would lie. */
${S} ${S}-open:focus-visible{outline:none}
${S}-view:has(${S}-open:focus-visible) ${S}-key{border-color:var(--hcs-gilt)}
${S}-view:not([data-shows]):has(${S}-open:focus-visible)::after{content:"";position:absolute;left:calc(50% - 1.25rem);bottom:calc(var(--hcs-strip)/2 - .0625rem);width:2.5rem;height:.125rem;border-radius:.125rem;background:var(--hcs-gilt)}
${S}-key{position:absolute;pointer-events:none;border:1px solid var(--hcs-hair);border-start-end-radius:var(--hcs-key-round,.4rem);border-end-end-radius:var(--hcs-key-round,.4rem)}
${S}-key-tick{position:absolute;top:calc(100% + .125rem);height:.125rem;border-radius:.125rem;background:var(--hcs-gilt)}
/* Where the strip has no room under the key, the tick lies on the key's own foot edge. */
${S}-key[data-edge] ${S}-key-tick{top:calc(100% - .125rem)}
/* The steps' presses are the strip's two halves and no more: nothing of them hangs over the page. */
${S}-step{position:absolute;bottom:0;width:50%;height:var(--hcs-strip)}
${S}-step[data-by="-1"]{inset-inline-start:0}
${S}-step[data-by="1"]{inset-inline-end:0}
${S} ${S}-step:focus-visible{outline-offset:-.25rem}
${S}-view:not([data-shows]) :is(${S}-key,${S}-step,${S}-shows){display:none}
${S}-view[data-stripless] :is(${S}-key,${S}-step){display:none}
/* What the viewport shows, said by the key: the told thing's own title, so it is plain with its line out of sight. */
${S}-shows{position:absolute;bottom:0;height:var(--hcs-strip);inset-inline-end:calc(100% - var(--hcs-key-x,50%) + .75rem);max-inline-size:calc(var(--hcs-key-x,50%) - .75rem - var(--hcs-m,1rem));display:flex;align-items:center;pointer-events:none;white-space:nowrap;overflow:hidden;font:italic 600 1rem/1.3 ${SERIF};color:var(--hcs-plain)}
/* Over the key, where there is no room before it: one line across the viewport, the key under it. */
${S}-shows[data-over]{inset-inline:var(--hcs-m,1rem);max-inline-size:none;justify-content:center;height:var(--hcs-caption,1.3rem);bottom:calc(var(--hcs-strip) - var(--hcs-caption,1.3rem))}
${S}-shows[data-tight]{${UNSEEN}}
${S}[data-upright] ${S}-shows{font-style:normal}

/* ── the smoke's timeline: a rail in the strip, where the key lay. Time runs from the foot to the head. ── */
${S}-rail{position:absolute;bottom:0;height:var(--hcs-strip);cursor:ew-resize;touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-user-select:none;user-select:none}
${S} ${S}-rail:focus-visible{outline-offset:-.25rem}
${S}-rail>i{position:absolute;top:50%;pointer-events:none}
${S}-rail-line{inset-inline:0;height:1px;margin-top:-.5px;background:var(--hcs-hair)}
/* The three thirds, ready made: a quiet notch where one ends and the next begins. */
${S}-rail-notch{width:1px;height:var(--hcs-rail-notch,.5rem);margin-top:calc(var(--hcs-rail-notch,.5rem)/-2);background:var(--hcs-hair)}
${S}-rail-tick,${S}-rail-now{width:.125rem;margin-inline-start:-.0625rem;border-radius:.125rem;background:var(--hcs-gilt)}
${S}-rail-tick{height:var(--hcs-rail-tick,.625rem);margin-top:calc(var(--hcs-rail-tick,.625rem)/-2)}
${S}-rail-now{height:var(--hcs-rail-now,.875rem);margin-top:calc(var(--hcs-rail-now,.875rem)/-2)}
/* A third told is a gilt line over its stretch, clear of its neighbours by its own thickness. */
${S}-rail-third{height:.125rem;margin-top:-.0625rem;border-inline:.125rem solid transparent;background:var(--hcs-gilt) padding-box}
/* Where the highlighted thing lies on the cigar: a quiet line under the rail's own, foot to head as the cigar lies over it. */
${S}-rail>${S}-rail-shown{top:calc(50% + .5625rem);height:.125rem;min-inline-size:var(--hcs-rail-tick,.625rem);border-radius:.125rem;background:var(--hcs-plain);opacity:.55}
${S}-rail-add{position:absolute;bottom:0;height:var(--hcs-strip);display:grid;place-items:center;color:var(--hcs-plain)}
${S}-rail-add::before,${S}-here-add::before{content:"";flex:none;width:1rem;height:1rem;background:linear-gradient(var(--hcs-gilt),var(--hcs-gilt)) 50% 50%/100% .125rem no-repeat,linear-gradient(var(--hcs-gilt),var(--hcs-gilt)) 50% 50%/.125rem 100% no-repeat}
${S} ${S}-rail-add:focus-visible{outline-offset:-.25rem}
/* The rail has the strip: the key and the steps' halves give way to it, and the viewport's focus is marked on the rail's own line. */
${S} ${S}-view[data-rail] :is(${S}-key,${S}-step){display:none}
${S} ${S}-view[data-rail]:has(${S}-open:focus-visible)::after{content:none}
${S} ${S}-view[data-rail]:has(${S}-open:focus-visible) ${S}-rail-line{background:var(--hcs-gilt)}

/* ── the voices ── */
${S}-name{font:italic 600 2.75rem/1.12 ${SERIF};letter-spacing:-.012em;color:var(--hcs-name);text-wrap:balance;overflow-wrap:break-word;hyphens:auto}
${S}-date{font:400 1rem/1.4 ${SANS};color:var(--hcs-plain);margin-top:.5rem;overflow-wrap:break-word}
${S}-head[data-nameless] ${S}-date{margin-top:0}
${S}-notice{font:italic 400 1.25rem/1.4 ${SERIF};color:var(--hcs-plain);margin-top:1rem}
${S}-lines{--hcs-hand:1.3125rem;color:var(--hcs-words)}
${S}-line{break-inside:avoid;position:relative}
/* Changed at the point in view: a gilt rule at the line's leading edge, its full height, in the margin. */
${S}-line[data-changed]::before{content:"";position:absolute;inset-block:0;inset-inline-start:-.5rem;inline-size:var(--hcs-changed,.125rem);background:var(--hcs-gilt)}
/* Every way a line is answered along the smoke lies in the one place: the line is as tall as its tallest, at every place. */
${S}-line[data-alts] ${S}-say{display:grid;align-items:center}
${S}-line[data-alts] ${S}-run{grid-area:1/1}
${S}-run:is([data-off],[data-alt]:not([data-on])){visibility:hidden}
${S}-say{display:flex;align-items:center;width:100%;padding-block:.25rem}
${S}-run{display:block;min-width:0;padding-inline-start:1rem;text-indent:-1rem;font-size:var(--hcs-hand);line-height:1.3;overflow-wrap:break-word}
${S}-title{font:italic 600 calc(var(--hcs-hand)*.94)/1.3 ${SERIF};margin-inline-end:.25rem}
${S}-title[data-ink="0"],${S}-one-title[data-ink="0"]{color:var(--hcs-title-0)}${S}-title[data-ink="1"],${S}-one-title[data-ink="1"]{color:var(--hcs-title-1)}${S}-title[data-ink="2"],${S}-one-title[data-ink="2"]{color:var(--hcs-title-2)}
${S}-answers{${hand('var(--hcs-hand)', 1.3)}}
${S}-line[data-now] ${S}-ink,${S}-third[data-now]>${S}-third-title ${S}-ink,${S}-tasted[data-now] ${S}-ink,${S}-third-row[data-now] ${S}-ink{${GILT}}
${S}-under:empty{display:none}
${S}-under{padding-inline-start:1rem}
/* No line of the words is longer than it is read: the measure is so many times the size they are set in. */
${S}-prose p{${hand('var(--hcs-prose)', 1.6)};color:var(--hcs-words);max-inline-size:calc(var(--hcs-prose)*var(--hcs-measure,34));text-wrap:pretty;overflow-wrap:break-word;white-space:pre-line}
${S}-prose p+p{margin-top:1rem}
${S}[data-upright] :is(${S}-answers,${S}-prose p,${S}-one-hand,${S}-one-answers,${S}-tasted,${S}-mark){font-style:normal;font-family:${SANS}}
${S}[data-upright] ${S}-prose p{line-height:1.75}
${S}[data-upright] :is(${S}-name,${S}-title,${S}-third-head,${S}-notice,${S}-whole,${S}-one-name,${S}-one-title){font-style:normal}

/* ── marks: five dots, filled to the mark ── */
${S}-marks{display:grid;gap:.25rem;width:100%;max-width:20rem}
${S}-mark{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:0 1rem;min-height:2rem;${hand('var(--hcs-hand,1.1875rem)', 1.3)}}
${S}-mark>:first-child{min-width:0;overflow-wrap:anywhere}
${S}-dots{display:inline-flex;gap:.25rem;flex:none}
${S}-dots i{width:.625rem;height:.625rem;border-radius:50%;border:.09375rem solid var(--hcs-name)}
${S}-dots i[data-on]{background:var(--hcs-name)}

/* ── a told thing's picture: its room is kept from the first frame ── */
${S}-tastes{display:grid;gap:.75rem;min-height:0;min-width:0;pointer-events:none}
${S}-taste{display:block;min-width:0;min-height:0;opacity:0}
${S}-taste[data-in]{opacity:1}
${S}-taste>*{display:block;width:100%;height:100%;object-fit:contain;object-position:50% 50%}

/* ── thirds: blocks one under the other, each with its step of the stroke ── */
${S}-thirds{display:block}
${S}-stroke{display:none;pointer-events:none}
${S}-stroke-step,${S}-third-stroke{display:block;border-radius:.0625rem;background:var(--hcs-stroke)}
${S}-third{padding-block:.75rem}
${S}-third-head{font:italic 600 1.125rem/1.35 ${SERIF};color:var(--hcs-plain)}
${S}-third ${S}-say{padding-block:0}
${S}-third-title ${S}-say{width:auto;min-width:2.75rem;padding-block:0}
${S}-third-title ${S}-run,${S}-tasted ${S}-run{padding-inline-start:0;text-indent:0}
/* One under the other, a third's step of the stroke lies beside its own part of the length: a third of the measure, never a rule across it. */
${S}-third-stroke{position:relative;height:var(--hcs-thick);inline-size:33.333%;inset-inline-start:calc(var(--hcs-slot,0)*33.333%);margin-block:.5rem .75rem}
${S}-third-tastes{display:flex;gap:.5rem;height:4rem;margin-block:.25rem}
${S}-third-tastes ${S}-taste{flex:0 1 5.5rem;height:100%}
${S}-third-tastes ${S}-taste>*{object-position:0 50%}
${S}-tasted{--hcs-hand:2rem;color:var(--hcs-words);overflow-wrap:break-word}
${S}-third-rows{--hcs-hand:1.375rem;font-size:var(--hcs-hand);line-height:1.4;color:var(--hcs-words)}
${S}-third-rows>li{overflow-wrap:break-word}
/* Opened, a third's answers stand plain, a line each. */
${S}-one ${S}-third-rows>li{padding-inline-start:1rem;text-indent:-1rem}
/* A third's own words stand clear of its answers. */
${S}-third ${S}-prose{--hcs-prose:1.375rem;margin-top:.75rem}
${S}-third ${S}-prose p{line-height:1.5}
${S}-third ${S}-prose p+p{margin-top:.5rem}
${S}-whole{font:italic 600 1.125rem/1.35 ${SERIF};color:var(--hcs-plain);padding-block:.25rem;break-inside:avoid}
/* On an entry with a timeline the heading line is one block of one height, at rest and at every place: the heading (with the way back to the whole smoke), and one slot under it for the comment's first words or the press that writes one. */
${S}-whole:is([data-at],[data-rest]){display:grid;gap:.25rem;padding-block:.25rem .5rem}
${S}-here-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;min-height:2.75rem}
${S}-here-said{font:inherit;line-height:1.2;min-width:0;overflow-wrap:anywhere}
${S}-here-rest{flex:none;display:inline-flex;align-items:center;min-height:2.75rem;min-width:2.75rem;max-width:60%;font:500 1rem/1.3 ${SANS};color:var(--hcs-plain);text-decoration:underline;text-decoration-color:var(--hcs-hair);text-underline-offset:.25rem}
${S}-here-more,${S}-here-add{width:100%;height:max(2.75rem,calc(var(--hcs-preview,2)*1.3*var(--hcs-here-hand,1.25rem)));overflow:hidden;text-align:start}
${S}-here-more{display:block}
${S}-here-text{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--hcs-preview,2);overflow:hidden;${hand('var(--hcs-here-hand,1.25rem)', 1.3)};color:var(--hcs-words);overflow-wrap:break-word}
${S}-here-add{display:flex;align-items:center;gap:.5rem;font:500 1rem/1.3 ${SANS};color:var(--hcs-plain)}
${S}-here-text[data-fit]{display:block;-webkit-line-clamp:unset;overflow:visible}
${S}[data-upright] ${S}-here-said{font-style:normal}
${S}[data-upright] ${S}-here-text{font-style:normal;font-family:${SANS}}

/* ── what the entry holds beside words ── */
${S}-photos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.5rem;margin-bottom:1rem;max-inline-size:calc(var(--hcs-prose)*var(--hcs-measure,34))}
${S}-photos[data-odd]>:first-child{grid-column:1/-1;aspect-ratio:16/9}
${S}-photo{display:block;aspect-ratio:4/3;overflow:hidden;min-width:0}
${S}-photo>*{display:block;width:100%;height:100%;object-fit:cover}
${S}-clips{display:grid;gap:.5rem;margin-bottom:1rem;max-inline-size:calc(var(--hcs-prose)*var(--hcs-measure,34))}
${S}-clip{display:block;min-height:2.75rem;min-width:0}
${S}-clip>*{max-width:100%}

/* ── the end ── */
${S}-ending{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem 1.5rem}
${S}-ending:empty{display:none}
${S}-act{display:inline-flex;align-items:center;min-height:2.75rem;min-width:2.75rem;font:500 1rem/1.4 ${SANS};color:var(--hcs-plain)}
${S}-act[data-primary]{padding-inline:1.5rem;border-radius:.25rem;background:var(--hcs-fill);color:var(--hcs-on-fill)}

/* ── the ways: one line at the foot ── */
${S}-ways{position:absolute;inset-inline:0;bottom:0;z-index:4;height:var(--hcs-ways);display:grid;grid-template-columns:minmax(max-content,1fr) minmax(0,auto) minmax(max-content,1fr);align-items:center;padding-inline:var(--hcs-m);font:500 1rem/1.4 ${SANS};color:var(--hcs-plain)}
${S}-ways::before{content:"";position:absolute;inset-inline:var(--hcs-m);top:0;height:1px;background:var(--hcs-hair)}
${S}-ways button{display:grid;place-items:center;width:var(--hcs-button);height:var(--hcs-button);min-width:44px;min-height:44px}
${S}-ways button[disabled]{visibility:hidden}
${S}-ways svg{display:block;width:1.25rem;height:1.25rem;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
/* Each end's mark stands on the margin: its press runs past it by half of what it is larger than the mark. */
${S}-out{justify-self:start;margin-inline-start:calc((1.25rem - var(--hcs-button))/2)}
${S}-turn{display:flex;gap:.25rem;justify-self:end;margin-inline-end:calc((1.25rem - var(--hcs-button))/2)}
${S}[data-rtl] ${S}-turn svg{transform:scaleX(-1)}
${S}-ways button${S}-where{width:auto;height:auto;min-width:0;max-height:var(--hcs-ways);max-width:100%;padding-inline:min(.5rem,8px);font-size:1rem;line-height:1.3;text-align:center}
/* The middle keeps to its own room: a word longer than the room breaks inside it, and never lies under the ways beside it. */
${S}-here{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--hcs-here,2);overflow:hidden;min-width:0;max-width:100%;overflow-wrap:anywhere;text-wrap:balance}
${S}-ways button${S}-where[data-none]{visibility:hidden}

/* ── one column: the viewport across the top, and under it a page that only scrolls ── */
${ONE} ${S}-port{position:absolute;z-index:2;inset-inline:0;top:calc(var(--hcs-view) + var(--hcs-bar,0px));bottom:var(--hcs-ways);overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none;padding:var(--hcs-fade) var(--hcs-m) 1.5rem;-webkit-mask-image:${PAGE};mask-image:${PAGE}}
${ONE} ${S}-port::-webkit-scrollbar{display:none}
${ONE} ${S}-keep{display:none}
${ONE} ${S}-head{margin-bottom:1rem}
${ONE} ${S}-lines{--hcs-hand:1.375rem}
${ONE} ${S}-say{min-height:2.75rem}
${ONE} ${S}-story{margin-top:1.5rem}
${ONE} ${S}-ending{margin-top:1.5rem}
${S}[data-bare] ${S}-lines{--hcs-hand:2.25rem}
${S}[data-bare] ${S}-told ${S}-prose{--hcs-prose:1.5rem}
${ONE}[data-bare] ${S}-told ${S}-prose{margin-top:1rem}
/* By the whole cigar, in the viewport: only while the thing they are of is highlighted. */
/* The pictures' room is theirs and no more: whatever a picture draws past its own box (a shadow) ends at the room's edge, so the cigar's part of the box stays the cigar's. */
${ONE} ${S}-tastes{position:absolute;display:flex;gap:.5rem;overflow:clip}
${ONE} ${S}-tastes:not([data-on]){display:none}
${ONE} ${S}-tastes ${S}-taste{flex:1 1 0;height:100%}
${S}[data-story="none"] ${S}-story{display:none}
${S}[data-rest="none"] ${S}-rest{display:none}

/* ── two columns and three: the cigar across the head, everything told in sight at once ── */
${MORE} ${S}-port{position:absolute;z-index:2;inset-block:0 var(--hcs-ways);inset-inline:0;overflow:hidden auto;scrollbar-width:none;display:grid;grid-template-columns:minmax(0,1fr) var(--hcs-col-words);column-gap:var(--hcs-gap);grid-template-rows:auto minmax(var(--hcs-air,1rem),1fr) minmax(var(--hcs-least),var(--hcs-most)) auto;grid-template-areas:"head tastes" "air tastes" "keep keep" "told story";padding:var(--hcs-top,1.5rem) var(--hcs-m) 0}
${MORE} ${S}-port::-webkit-scrollbar{display:none}
${MORE} ${S}-rest{display:contents}
${MORE} ${S}-head{grid-area:head}
/* The pictures by the name keep clear of the cigar: the air over it is between them. */
${MORE} ${S}-tastes{grid-area:tastes;margin-top:1.5rem;padding-inline-end:2.5rem;height:min(100% - 1.5rem - var(--hcs-air,1rem),10.5rem);grid-auto-flow:column;grid-auto-columns:minmax(0,12.5rem);justify-content:end}
${MORE} ${S}-keep{grid-area:keep;pointer-events:none;min-width:0;min-height:0}
${MORE} :is(${S}-told,${S}-story){margin-top:max(2.5rem,calc(var(--hcs-strip) + var(--hcs-bar,0px) + .5rem));max-height:var(--hcs-foot,none);overflow:hidden auto;scrollbar-width:none;overscroll-behavior:contain}
${MORE} :is(${S}-told,${S}-story)::-webkit-scrollbar{display:none}
${MORE} ${S}-told{grid-area:told;padding-bottom:1.5rem}
/* The words start level with the first answer: the room a line of the list has over it. */
${MORE} ${S}-story{grid-area:story;padding-block:.25rem 1.5rem}
/* What ends an entry is the last thing in the answers' column; where there are no answers it ends the page. */
${MORE} ${S}-ending{grid-area:end;align-self:end;padding-bottom:.5rem}
${MORE} ${S}-told>${S}-ending{margin-top:.75rem;padding-bottom:0}
/* A list or words longer than their room run on under a fade, and scroll in it. */
${MORE}[data-runs] ${S}-told{-webkit-mask-image:${RUNS('told')};mask-image:${RUNS('told')}}
${MORE}[data-flows] ${S}-story{-webkit-mask-image:${RUNS('story')};mask-image:${RUNS('story')}}
${MORE}[data-runs~="up"]{--hcs-told-up:var(--hcs-runs-up,1.25rem)}${MORE}[data-runs~="down"]{--hcs-told-down:var(--hcs-runs-down,1.5rem)}${MORE}[data-flows~="up"]{--hcs-story-up:var(--hcs-runs-up,1.25rem)}${MORE}[data-flows~="down"]{--hcs-story-down:var(--hcs-runs-down,1.5rem)}
${MORE}[data-story="none"] ${S}-port{grid-template-areas:"head tastes" "air tastes" "keep keep" "told told"}
${MORE}[data-rows="none"] ${S}-port{grid-template-rows:auto minmax(var(--hcs-air,1rem),1fr) minmax(var(--hcs-least),var(--hcs-most)) auto auto;grid-template-areas:"head tastes" "air tastes" "keep keep" "story story" "end end"}
${MORE}[data-rows="none"] ${S}-told{display:none}
${THREE} ${S}-lines{columns:2;column-gap:var(--hcs-gap)}
${MORE} ${S}-prose p{line-height:1.5}
${MORE} ${S}-prose p+p{margin-top:.5rem}
/* Under a finger a line is at least 2.75rem to press. */
@media (any-pointer:coarse){${MORE} ${S}-say{min-height:2.75rem}}
/* Closed in on a place, the cigar has the whole of its box: what lies by it gives way. */
${MORE}[data-shows="place"] ${S}-tastes{visibility:hidden}
${LONG} ${S}-port{grid-template-rows:auto minmax(0,1fr);grid-template-areas:"head keep" "told story"}
${LONG}[data-rows="none"] ${S}-port{grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"head keep" "story story" "end end"}
${LONG} ${S}-keep{height:var(--hcs-back-thick);align-self:start}
${LONG} ${S}-tastes{display:none}
${LONG} ${S}-name{font-size:2.125rem}
${LONG} :is(${S}-told,${S}-story){margin-top:1.5rem;max-height:none}

${BARE} ${S}-port{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,2fr) minmax(var(--hcs-least),var(--hcs-most)) auto auto minmax(0,1fr);grid-template-areas:"air" "keep" "head" "told" "end"}
${BARE} ${S}-tastes{display:none}
/* The name stands clear of the strip and of the bar under it. */
${BARE} ${S}-head{margin-top:max(4rem,calc(var(--hcs-strip) + var(--hcs-bar,0px) + .5rem))}
${BARE} ${S}-told{margin-top:.25rem;padding-bottom:0;max-height:none}
${BARE} ${S}-lines{columns:auto;display:flex;flex-wrap:wrap;column-gap:4rem}
${BARE} ${S}-lines ${S}-say{width:auto}
${BARE} ${S}-told ${S}-prose{margin-top:.5rem}
${BARE} ${S}-told ${S}-prose p{line-height:1.55}
${BARE} ${S}-ending{grid-area:end;align-self:end;padding-bottom:.5rem}

/* Thirds side by side under the cigar, where each keeps its least: the whole smoke's lines run across over it. */
${SIDE} ${S}-port{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:auto auto minmax(calc(var(--hcs-least) + 1.5rem + var(--hcs-strip) + var(--hcs-bar,0px)),calc(var(--hcs-most) + 1.5rem + var(--hcs-strip) + var(--hcs-bar,0px))) auto auto auto minmax(0,1fr) auto;grid-template-areas:"head head head" "lines lines lines" "keep keep keep" "stroke stroke stroke" "t0 t1 t2" "story story story" "air air air" "end end end"}
${SIDE} :is(${S}-told,${S}-thirds){display:contents}
${SIDE} ${S}-tastes{display:none}
${SIDE} ${S}-lines{grid-area:lines;columns:auto;display:flex;flex-wrap:wrap;column-gap:2.5rem;align-items:baseline;margin-top:.25rem}
${SIDE} ${S}-lines ${S}-line{flex:0 1 auto;max-width:100%}
${SIDE} ${S}-lines ${S}-say{width:auto}
${SIDE} ${S}-lines ${S}-whole:is([data-at],[data-rest]){flex:1 1 100%}
${SIDE} ${S}-keep{margin-top:1.5rem;margin-bottom:calc(var(--hcs-strip) + var(--hcs-bar,0px))}
${SIDE} ${S}-stroke{display:grid;grid-area:stroke;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:var(--hcs-gap);align-items:center;height:.75rem}
${SIDE} ${S}-stroke-step{height:var(--hcs-thick);margin-inline-end:-1rem}
${SIDE} ${S}-stroke-step:last-child{margin-inline-end:0}
${SIDE} ${S}-third-stroke{display:none}
${SIDE} ${S}-third{margin-top:.5rem;padding-block:0 1.5rem;min-width:0}
${SIDE} ${S}-third[data-slot="0"]{grid-area:t0}
${SIDE} ${S}-third[data-slot="1"]{grid-area:t1}
${SIDE} ${S}-third[data-slot="2"]{grid-area:t2}
${SIDE} ${S}-third-tastes{height:8.75rem}
${SIDE} ${S}-third-tastes ${S}-taste{flex-basis:13rem}
${SIDE} ${S}-story{grid-area:story;margin-top:0;max-height:none;overflow:visible}
${SIDE} ${S}-ending{grid-area:end}

/* While something is chosen over it, the words give way and the cigar stays in full view. */
/* They are out of sight and out of reach, and what had the focus keeps it: it is where the keyboard stands again when the choosing is over. */
${S}[data-under] :is(${S}-told,${S}-rest,${S}-story,${S}-tastes){opacity:0;pointer-events:none}

/* ── opened to the whole surface: the cigar, one told thing beneath it, the ways along the foot ── */
${S}[data-opened]>:is(${S}-view,${S}-port,${S}-ways){visibility:hidden}
/* Its strip is the key's alone: the steps are along the foot here. */
${S}-opened{--hcs-strip:var(--hcs-fine-strip,1.5rem);position:absolute;inset:0;z-index:8;display:grid;grid-template-rows:minmax(0,1fr) var(--hcs-strip) auto var(--hcs-ways);outline:none}
${S} ${S}-opened:focus-visible{outline:none}
${S}-opened-box{min-height:0;pointer-events:none}
${S}-opened-strip{position:relative;pointer-events:none}
/* The entry's timeline has the opened strip too, as tall as a hand needs: the opened cigar is scrubbed as the small one is. */
${S}-opened[data-rail]{--hcs-strip:var(--hcs-rail-strip,2.75rem)}
${S}-opened[data-rail] ${S}-key{display:none}
${S}-opened-strip ${S}-rail{pointer-events:auto}
/* The told thing gives way to the cigar: it has the room the cigar's share of the surface leaves, and scrolls in that. */
${S}-one{min-height:0;max-height:var(--hcs-one);overflow:hidden auto;scrollbar-width:none;overscroll-behavior:contain;padding:.5rem var(--hcs-m) 1rem;color:var(--hcs-words);outline-offset:-.125rem}
${S}-one::-webkit-scrollbar{display:none}
${S}-one[data-press]{cursor:pointer}
${S}-one[data-more]{-webkit-mask-image:linear-gradient(to bottom,black calc(100% - var(--hcs-runs-down,1.5rem)),transparent);mask-image:linear-gradient(to bottom,black calc(100% - var(--hcs-runs-down,1.5rem)),transparent)}
${S}-one-name{font:italic 600 2.125rem/1.12 ${SERIF};letter-spacing:-.012em;color:var(--hcs-name);text-wrap:balance;overflow-wrap:break-word;hyphens:auto}
${S}-one-date{font:400 1rem/1.4 ${SANS};color:var(--hcs-plain);margin-top:.5rem}
${S}-one-title{font:italic 600 1.5rem/1.3 ${SERIF};color:var(--hcs-plain);overflow-wrap:anywhere;hyphens:auto}
${S}-one-answers{${hand('1.75rem', 1.3)};overflow-wrap:break-word}
/* A thing's pictures in a row: each gives way to the others down to 4rem, and they go on to a second row past that. */
${S}-one-tastes{display:flex;flex-wrap:wrap;gap:.5rem 1rem;margin-block:.25rem}
${S}-one-spot{display:block;flex:1 1 4rem;min-width:0;max-width:7.5rem;height:4rem}
${S}-one-spot ${S}-taste{width:100%;height:100%}
${S}-one-spot ${S}-taste>*{object-position:0 50%}
${S}-one ${S}-prose{--hcs-prose:1.5rem}
${S}-one ${S}-third-rows{--hcs-hand:1.625rem;font-size:1.625rem}
${S}-one ${S}-third-rows ${S}-answers{font-size:1.625rem}
${S}-one ${S}-third-rows ${S}-title{font-size:1.5rem}
${S}-one ${S}-marks{--hcs-hand:1.5rem}
${S}-opened ${S}-ways{position:relative;inset:auto;z-index:auto}
${MORE} ${S}-one-spot{flex-basis:7.5rem;max-width:12.5rem;height:5.5rem}

@media (prefers-reduced-motion:no-preference){
${S}-taste{transition:opacity ${MOTION.state}ms linear}
${S}-key-tick{transition:left ${MOTION.state}ms ${easeCss(EASE.arrive)},width ${MOTION.state}ms ${easeCss(EASE.arrive)}}
${S}-rail-shown{transition:inset-inline-start ${MOTION.state}ms ${easeCss(EASE.arrive)},inline-size ${MOTION.state}ms ${easeCss(EASE.arrive)}}
/* The place glides to where a key or a tap put it; under a hand it is where the hand is. */
${S}-rail:not([data-drag]) ${S}-rail-now{transition:inset-inline-start ${MOTION.state}ms ${easeCss(EASE.arrive)}}
}
`
}

const STYLE = 'data-hc-journal-screen'

/** The sheet is in the document, once: the screen's own rules, and after them the bar's. */
export function screenStyled(doc: Document = document): void {
  if (doc.head.querySelector(`style[${STYLE}]`)) return
  const style = doc.createElement('style')
  style.setAttribute(STYLE, '')
  style.textContent = `${screenCss()}\n${screenBarCss}`
  doc.head.append(style)
}
