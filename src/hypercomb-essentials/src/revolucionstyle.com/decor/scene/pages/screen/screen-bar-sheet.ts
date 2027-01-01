// revolucionstyle.com/decor/scene/pages/screen/screen-bar-sheet.ts
//
// HOW THE BAR UNDER THE TIMELINE IS LAID (jwize 2026-12-27: "when there are
// items in range they can be added to an icon bar"). It is part of the
// journal screen's one sheet (screen-sheet.ts takes this text in), and keeps
// that sheet's rules:
//
//   ONE ROW, AND ONLY MARKS AND WORDS ON IT. No box, card, capsule or pill
//   round anything; an item is a small drawn mark, and what the reader is on
//   wears a gilt line under it. The row never wraps and never grows: what it
//   cannot hold scrolls sideways under a finger, and its ends fade only
//   while there is more that way.
//
//   WHAT THE PLUS OFFERS IS ALL IN SIGHT. The chooser is a row as the bar's
//   is, but a choice that is out of sight is a choice not offered: in a
//   narrow bar (a phone, large text, long words) what its row cannot hold
//   goes onto another line, and the screen gives the bar the room for it
//   while the chooser is up (journal-screen.ts `#chooserRoom`). Beside the
//   rail (a low surface) it stays one row that moves under a finger.
//
//   A THUMBNAIL IS SHOWN ONCE ITS PICTURE IS THERE TO SEE (`data-shown`,
//   said by screen-bar.ts when the image has loaded). Until then, and for
//   one that never comes or will not draw, the kind's own mark stands: the
//   press is never a blank.
//
//   EVERY SIZE IS REM OR DATA (screen-bar.json `sizes`, handed in as custom
//   properties). Nothing read is under 1rem. What is pressed is as tall and
//   as wide as a finger needs, whatever the mark's own size.
//
//   WHAT A TICK WEARS IS ALL THERE. Its marks stand one over another above
//   the rail's line as far as the strip has room (`--hcs-bar-fits`, set on
//   each by screen-bar.ts), and the rest beside them: on a low strip they lie
//   side by side, and none is left out.
//
//   WHAT A POINT TELLS SITS ON THE TICK ITSELF (`data-seat`; screen-bar.json
//   `seated`), where the tick crosses the rail's line: the same seat on every
//   tick, alone or under other marks, and no part of the column over the
//   tick, which is as wide as it was before a point's answers wore a mark.
//   It is a little larger than a mark over the tick (`sizes.seat`), so its
//   shape is read where one pixel is one pixel, with the tick through it.
//
//   A THING WITH NO PICTURE OF ITS OWN SAYS ITS TITLE beside the mark every
//   such thing wears, in the row's own type and no wider than a clip that
//   plays: past that it ends in "…" (the item's own name says it whole).
//
//   A NAME NEVER CROWDS OUT WHAT IS PRESSED. A point's name in the row is at
//   most as wide as leaves one press beside it in sight, whatever the text
//   size and the language; past that it ends in "…" (the item's own name
//   says it whole).
//
//   ON A LOW SURFACE THE BAR TAKES NO ROOM OF ITS OWN. A phone on its side
//   has little height: there the bar lies in the strip beside the rail
//   (`data-beside`, placed by the screen) and the page keeps every line.
//
//   WHAT COVERS THE VIEWPORT FITS IT, AND CAN BE MADE LARGER. A video is as
//   large as the room lets it be whole, its length and what takes it off
//   beside it and counted in; `data-full` lays the cover over the whole
//   surface, the presses along its top and the video's own under it. A
//   picture kept at a place is a clip too: it has all of the room, whole and
//   never cropped, with what takes it off where a video's stands. A flat
//   photograph is a plain picture, large and whole.
//
//   LOGICAL DIRECTIONS ONLY: it reads from the right where the language
//   does. The play wedge is the one thing never turned round.
//
//   COLOURS ARE THE SCREEN'S SIX, by custom property; none is set here.
//
//   LESS MOTION: nothing fades in. Every transition and animation here is
//   inside the `no-preference` query.
//
//   A CLIP IS DRAWN BY ITS OWN SHEET (clips/clips-sheet.ts), written for the
//   pages. Here it is drawn SMALL inside the bar (its mark, its length, its
//   line while it plays) and WHOLE inside what covers the viewport, in the
//   screen's inks. Those rules are written as heavy as the clip's own.
//
// It reads `--hcs-bar`, `--hcs-strip`, `--hcs-m` and the six colours, and
// sets none of them.
//
// This file takes in nothing of the screen's but its data: screen-sheet.ts
// takes THIS in, so the screen's class is written here and held to the
// sheet's own by screen-bar-sheet.spec.ts.

import { EASE, MOTION, TYPE_FAMILY, easeCss } from '../../../look/journal-look.js'
import DATA from './screen-bar.json'

/** The screen's class (screen-sheet.ts `SCREEN_CLASS`). */
export const SCREEN_BAR_SCREEN = 'hc-journal-screen'
/** A clip's class (clips/clips-sheet.ts `CLIP_CLASS`). */
export const SCREEN_BAR_CLIP = 'hc-journal-clip'
/** What the clip's own sheet stands every rule of its under: these rules stand under it too, so they outweigh it. */
export const SCREEN_BAR_CLIP_UNDER = ':is(#hc-journal-scene-host,html)'

const S = `.${SCREEN_BAR_SCREEN}`
const BAR = `${S}-bar`
const COVER = `${S}-cover`
const KINDS = `${S}-rail-kinds`
const CLIP = `.${SCREEN_BAR_CLIP}`
const SERIF = TYPE_FAMILY.serif, SANS = TYPE_FAMILY.sans
const Z = DATA.sizes

/** Said, and not shown. */
const UNSEEN = 'position:absolute;inline-size:.0625rem;block-size:.0625rem;overflow:hidden;clip-path:inset(50%);white-space:nowrap'
/** A row's two ends fade while it has more that way; reading from the right, the gradient runs from the right. */
const FADE = (turn: number): string =>
  `linear-gradient(${turn}deg,transparent,black var(--hcs-bar-from,0px),black calc(100% - var(--hcs-bar-to,0px)),transparent)`
/** One row that scrolls sideways and never wraps. */
const ROW = 'flex:1 1 auto;min-inline-size:0;block-size:max(100%,var(--hcs-bar-press));display:flex;flex-wrap:nowrap;align-items:center;padding-inline:var(--hcs-m,1rem);overflow-x:auto;overflow-y:hidden;overscroll-behavior-x:contain;touch-action:pan-x;scrollbar-width:none;white-space:nowrap'
const RING = 'outline:.125rem solid var(--hcs-gilt);outline-offset:-.25rem'

/** A clip inside one of the screen's parts, or a part of that clip, in a state of its own. */
const clip = (within: string, part = '', state = ''): string =>
  `${SCREEN_BAR_CLIP_UNDER} ${within} ${CLIP}${state}${part ? ` ${CLIP}-${part}` : ''}`
/** The clip small, in the bar. */
const SMALL = `${BAR} ${BAR}-item`
/** The clip whole, in what covers the viewport. */
const WHOLE = `${COVER} ${COVER}-within`
/** The same, with the cover over the whole surface. */
const FULL = `${COVER}[data-full] ${COVER}-within`
/** While a clip plays, is on its way or is held, it shows its line and what takes it off. */
const HEARD = `:is(${(DATA.widens as readonly string[]).map(state => `[data-state="${state}"]`).join(',')})`
const VIDEO = '[data-kind="video"]'
/** A picture kept at a place: the clip's own element (clips/clips-shown.ts), which says `data-picture` once any image shows. */
const PICTURE = '[data-kind="picture"]'

/** The shape each mark of a tick is drawn as (screen-bar.json `mark`: a kind's, or a thing's a point tells). The wedge is a play mark: it is not turned round. */
export const SCREEN_BAR_MARKS: Readonly<Record<string, string>> = Object.freeze({
  dash: 'inline-size:calc(var(--hcs-bar-mark)*1.5);background:linear-gradient(currentColor,currentColor) 50% 50%/100% .125rem no-repeat',
  dot: 'border-radius:50%;background:currentColor',
  wedge: 'background:currentColor;clip-path:polygon(0 0,100% 50%,0 100%)',
  square: 'border:.0625rem solid currentColor',
  lozenge: 'background:currentColor;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)',
})

export const screenBarCss: string = `
/* ── the bar: one row under the rail, holding what is in range of the place ── */
${BAR},${COVER},${KINDS}{--hcs-bar-side:max(var(--hcs-bar-press),3rem);--hcs-bar-press:max(${Z.least}px,min(${Z.highCoarse}rem,${Z.most}px));--hcs-bar-glyph:${Z.glyph}rem;--hcs-bar-thumb:${Z.thumb}rem;--hcs-bar-gap:${Z.gap}rem;--hcs-bar-wide:${Z.wide}rem;--hcs-bar-fade:${Z.fade}rem;--hcs-bar-mark:${Z.mark}rem;--hcs-bar-mark-gap:${Z.markGap}rem;--hcs-bar-seat:${Z.seat}rem}
${BAR}{position:absolute;inset-block-start:100%;inset-inline:0;block-size:var(--hcs-bar,0px);container-type:inline-size;display:flex;align-items:center;font:500 1rem/1.3 ${SANS};color:var(--hcs-plain);-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
${S}-view[data-stripless] ${BAR}{display:none}
/* On a low surface it lies in the strip beside the rail (the screen says where) and takes nothing from the page. */
${BAR}[data-beside]{inset-block:auto 0;inset-inline:auto;block-size:var(--hcs-strip,var(--hcs-bar-press))}
${BAR}[data-beside] :is(${BAR}-row,${BAR}-choose){padding-inline:0}
${BAR}-row{position:relative;${ROW};gap:var(--hcs-bar-gap)}
${BAR}-row::-webkit-scrollbar,${BAR}-choose::-webkit-scrollbar,${COVER}-within::-webkit-scrollbar{display:none}
:is(${BAR}-row,${BAR}-choose)[data-more]{-webkit-mask-image:${FADE(90)};mask-image:${FADE(90)}}
${S}[data-rtl] :is(${BAR}-row,${BAR}-choose)[data-more]{-webkit-mask-image:${FADE(270)};mask-image:${FADE(270)}}
:is(${BAR}-row,${BAR}-choose)[data-more~="start"]{--hcs-bar-from:var(--hcs-bar-fade)}
:is(${BAR}-row,${BAR}-choose)[data-more~="end"]{--hcs-bar-to:var(--hcs-bar-fade)}
/* More lies that way than the fade alone says: a small gilt chevron in the margin at that end, which takes no press (found 2026-12-28: at rest on a phone a picture lay past the edge with nothing saying so). */
${BAR}:has(>${BAR}-row[data-more~="end"])::after,${BAR}:has(>${BAR}-row[data-more~="start"])::before{content:"";position:absolute;z-index:1;inset-block-start:calc(50% - .375rem);inline-size:.4375rem;block-size:.75rem;background:var(--hcs-gilt);clip-path:polygon(0 0,30% 0,100% 50%,30% 100%,0 100%,70% 50%);pointer-events:none}
${BAR}:has(>${BAR}-row[data-more~="end"])::after{inset-inline-end:.3125rem}
${BAR}:has(>${BAR}-row[data-more~="start"])::before{inset-inline-start:.3125rem;transform:rotate(180deg)}
${S}[data-rtl] ${BAR}:has(>${BAR}-row[data-more~="end"])::after{transform:rotate(180deg)}
${S}[data-rtl] ${BAR}:has(>${BAR}-row[data-more~="start"])::before{transform:none}
${BAR}[data-choosing]::before,${BAR}[data-choosing]::after{display:none}
/* A point's name before what it holds, where the row holds more than one point's. */
${BAR}-where{flex:none;display:block;max-inline-size:max(4rem,calc(100cqi - var(--hcs-m,1rem)*2 - var(--hcs-bar-press) - var(--hcs-bar-gap)*2));overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:italic 600 1rem/1.3 ${SERIF};color:var(--hcs-plain)}
/* A hairline before the name of every run but the first. */
${BAR}-where:not(:first-child){padding-inline-start:calc(var(--hcs-bar-gap) + .0625rem);background:linear-gradient(var(--hcs-hair),var(--hcs-hair)) 0 50%/.0625rem 1rem no-repeat}
${S}[data-rtl] ${BAR}-where:not(:first-child){background-position:100% 50%}
${S}[data-upright] :is(${BAR}-where,${BAR}-choose-said){font-style:normal}
/* An item: a small mark, and a press as wide and as tall as a finger needs. */
${BAR}-item{flex:none;position:relative;display:inline-flex;align-items:center;justify-content:center;gap:.375rem;min-inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press);padding-inline:.375rem;color:var(--hcs-plain)}
:is(${BAR}-item,${BAR}-way,${COVER}-back,${COVER}-grow)>svg{flex:none;display:block;inline-size:var(--hcs-bar-glyph);block-size:var(--hcs-bar-glyph);fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
${BAR}-time{font:500 1rem/1 ${SANS};font-variant-numeric:tabular-nums}
/* The title of a thing the data draws no mark for, beside the mark all such things wear: two of them at one point are told apart by eye. */
${BAR}-said{flex:none;display:block;max-inline-size:var(--hcs-bar-wide);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 1rem/1.3 ${SANS}}
/* A small picture, wider than tall so more of it is told: as tall as the press leaves it above the gilt line (it stands from the press's top, and the line lies clear under it), whatever the text size. */
${BAR}-thumb{flex:none;align-self:flex-start;display:block;inline-size:var(--hcs-bar-thumb);block-size:calc(var(--hcs-bar-press) - .625rem);margin-block-start:.125rem;overflow:hidden;pointer-events:none}
${BAR}-thumb>*{display:block;inline-size:100%;block-size:100%;object-fit:cover}
/* Its picture once it is there to see (screen-bar.ts says data-shown when it has loaded); the kind's own mark until then, and where the picture never came or will not draw: the press is never a blank. */
${BAR}-thumb:empty,${BAR}-thumb:not([data-shown]),${BAR}-thumb[data-shown]:not(:empty)+svg{display:none}
/* What belongs to the point in view: the hand's ink, and a gilt line under it. */
${BAR}-item[data-on]{color:var(--hcs-words)}
${BAR}-item[data-on]::after{content:"";position:absolute;inset-inline:.375rem;inset-block-end:.25rem;block-size:.125rem;background:var(--hcs-gilt);pointer-events:none}
${S} :is(${BAR}-item,${BAR}-way,${COVER}-back,${COVER}-grow):focus-visible{outline-offset:-.25rem}

/* ── a clip that plays where it lies: its own element, drawn small ── */
${BAR}-item[data-opens="plays"]{padding-inline:0;gap:0}
${BAR}-item[data-opens="plays"]>svg{position:absolute;inset-inline-start:.375rem;inset-block-start:calc(50% - var(--hcs-bar-glyph)/2)}
/* While it is heard its own play mark stands where the kind's mark stood; taken off, only what puts it back is there. */
${BAR}-item[data-opens="plays"]:has(${CLIP}:is(${HEARD},[data-state="off"]))>svg{display:none}
${clip(SMALL)}{display:inline-flex;flex-wrap:nowrap;align-items:center;column-gap:0;max-inline-size:none;color:inherit}
${clip(SMALL, 'play')}{display:inline-flex;align-items:center;justify-content:center;gap:.375rem;min-inline-size:var(--hcs-bar-press);min-block-size:0;block-size:var(--hcs-bar-press);padding-block:0;padding-inline:calc(var(--hcs-bar-glyph) + .75rem) .375rem;font:500 1rem/1 ${SANS};color:inherit}
${clip(SMALL, 'name')}{${UNSEEN}}
${clip(SMALL, 'mark')}{display:none;inline-size:.875rem;block-size:.875rem}
${clip(SMALL, 'time')}{font:500 1rem/1 ${SANS};color:inherit}
${clip(SMALL, 'line')},${clip(SMALL, 'off')}{display:none}
/* Taken off, only what puts it back is there: said one heavier than the play press's own rule above, which would keep a dead press in sight. */
${SCREEN_BAR_CLIP_UNDER} ${SMALL} ${CLIP}[data-state="off"]>:not(${CLIP}-gone){display:none}
${clip(SMALL, 'say')}{flex:none;margin-inline:.375rem;font:400 1rem/1.3 ${SANS};color:var(--hcs-plain);white-space:nowrap}
${clip(SMALL, 'play', HEARD)}{min-inline-size:var(--hcs-bar-wide);padding-inline:.375rem}
${clip(SMALL, 'mark', HEARD)}{display:block}
${clip(SMALL, 'line', HEARD)}{display:block;inset-inline:.375rem;inset-block-end:.25rem;block-size:.0625rem;background:var(--hcs-hair)}
${clip(SMALL, 'line')}>i{background:var(--hcs-gilt)}
${clip(SMALL, 'off', HEARD)}{display:grid;inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press);color:var(--hcs-plain)}
${clip(SMALL, 'off')}:hover,${clip(WHOLE, 'off')}:hover{color:var(--hcs-words)}
${SCREEN_BAR_CLIP_UNDER} ${SMALL} ${CLIP}[data-state="off"]>${CLIP}-gone{flex-wrap:nowrap;min-block-size:0;padding-inline:.375rem;white-space:nowrap;color:var(--hcs-plain)}
${clip(SMALL, 'undo')}{min-inline-size:var(--hcs-bar-press);min-block-size:var(--hcs-bar-press);color:var(--hcs-words);text-decoration-color:var(--hcs-hair)}
${SCREEN_BAR_CLIP_UNDER} :is(${SMALL},${WHOLE}) ${CLIP} :is(${CLIP}-play,${CLIP}-off,${CLIP}-undo):focus-visible{${RING}}

/* ── the marks a tick wears: what is kept there, before the reader scrubs to it ── */
${KINDS}{position:absolute;inset-block-end:calc(100% + var(--hcs-bar-mark-gap));inset-inline:-.5rem;display:grid;grid-auto-flow:column;grid-template-rows:repeat(var(--hcs-bar-fits,1),auto);justify-content:center;align-content:end;justify-items:center;align-items:center;gap:var(--hcs-bar-mark-gap) calc(var(--hcs-bar-mark-gap)*2);pointer-events:none;color:var(--hcs-plain)}
:is([data-on]>${KINDS},${KINDS}[data-on]){color:var(--hcs-gilt)}
${KINDS}>i{display:block;inline-size:var(--hcs-bar-mark);block-size:var(--hcs-bar-mark)}
${Object.entries(SCREEN_BAR_MARKS).map(([mark, shape]) => `${KINDS}>i[data-mark="${mark}"]{${shape}}`).join('\n')}
/* What a point tells sits on the tick itself, where it crosses the rail's line: the same seat on every tick, and no part of what stands over it. */
${KINDS}[data-seat]{inset-block:calc(50% - var(--hcs-bar-seat)/2) auto}
${KINDS}[data-seat]>i{inline-size:var(--hcs-bar-seat);block-size:var(--hcs-bar-seat)}

/* ── what the plus offers, unfolded in the bar's own row ── */
${BAR}[data-choosing]>${BAR}-row{display:none}
${BAR}-choose{${ROW};gap:1.25rem}
${BAR}-choose-said{flex:none;font:italic 600 1rem/1.3 ${SERIF};color:var(--hcs-plain)}
/* In a narrow bar (a phone) the row is for what can be added: where it is added is said by the heading under it, and to whoever hears the page by the row's own name. */
@container (max-inline-size:${Z.said}rem){${BAR}-choose-said{display:none}}
/* And every choice is in sight there: what the row cannot hold goes onto another line (the screen gives the bar the room while the chooser is up), so none is cut off and none has to be dragged into sight. Beside the rail it stays one row. */
@container (max-inline-size:${Z.said}rem){${BAR}:not([data-beside])>${BAR}-choose{flex-wrap:wrap;align-content:center;block-size:auto;min-block-size:max(100%,var(--hcs-bar-press));overflow:visible;gap:0 .5rem;touch-action:auto}}
/* Drawn a little closer there, so the four of them lie on one line of a phone (found 2026-12-28: the last stood alone on a second line). */
@container (max-inline-size:${Z.said}rem){${BAR}:not([data-beside])>${BAR}-choose>${BAR}-way{gap:.375rem}}
${BAR}-way{flex:none;display:inline-flex;align-items:center;gap:.5rem;min-inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press);font:500 1rem/1.3 ${SANS};color:var(--hcs-plain)}
/* A hairline under the one the hand or the keys are on. */
${BAR}-way:is(:hover,:focus-visible){color:var(--hcs-words);background:linear-gradient(var(--hcs-hair),var(--hcs-hair)) 0 calc(100% - .5rem)/100% .0625rem no-repeat}

/* ── what covers the viewport: a video or a picture where the cigar is, and the way back to it ── */
${COVER}{position:absolute;inset-block:0 var(--hcs-strip,0px);inset-inline:0;z-index:2;display:grid;grid-template-columns:var(--hcs-bar-press) minmax(0,1fr) var(--hcs-bar-press);grid-template-rows:minmax(0,1fr);padding-inline:max(0rem,calc(var(--hcs-m,1rem) - (var(--hcs-bar-press) - var(--hcs-bar-glyph))/2));background:var(--hcs-ground);color:var(--hcs-words)}
${COVER}-back{grid-column:1;grid-row:1;align-self:start;display:grid;place-items:center;inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press);color:var(--hcs-plain)}
/* What makes it larger stands across from the way back. */
${COVER}-grow{grid-column:3;grid-row:1;align-self:start;display:grid;place-items:center;inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press);color:var(--hcs-plain)}
/* What it holds stands in the middle while there is room round it, and from the top where there is none: nothing is ever cut off above. */
${COVER}-within{grid-column:2;grid-row:1;container-type:size;min-inline-size:0;min-block-size:0;display:grid;grid-template:minmax(0,1fr)/minmax(0,1fr);overflow:hidden auto;scrollbar-width:none}
${COVER}-within>*{margin:auto}
/* Made larger: over the whole surface, the two presses along its top and what it holds under them. */
${COVER}[data-full]{inset:0;z-index:5;grid-template-columns:minmax(0,1fr) auto;grid-template-rows:var(--hcs-bar-press) minmax(0,1fr)}
${COVER}[data-full] ${COVER}-back{grid-column:1;justify-self:start}
${COVER}[data-full] ${COVER}-grow{grid-column:2}
${COVER}[data-full] ${COVER}-within{grid-column:1/-1;grid-row:2}
/* A picture, large and whole: never cropped. */
${COVER}-within>:not(${CLIP}),${COVER}-within>:not(${CLIP}) :is(img,video,canvas,picture){display:block;inline-size:100%;block-size:100%;object-fit:contain}
/* The clip whole, in the screen's inks. */
${clip(WHOLE)}{margin:auto;max-inline-size:100%;color:var(--hcs-words)}
${clip(WHOLE, 'time')},${clip(WHOLE, 'off')},${clip(WHOLE, 'say')}{color:var(--hcs-plain)}
${clip(WHOLE, 'line')}{background:var(--hcs-hair)}
${clip(WHOLE, 'line')}>i{background:var(--hcs-gilt)}
${SCREEN_BAR_CLIP_UNDER} ${WHOLE} ${CLIP}[data-state="off"]>${CLIP}-gone{color:var(--hcs-plain)}
${clip(WHOLE, 'undo')}{color:var(--hcs-words);text-decoration-color:var(--hcs-hair)}
/* A video is as large as the room lets it be whole: its length and what takes it off stand beside it in a column of their own width (--hcs-bar-side, counted in what the video may have), its line under it. Nothing of the clip's own sheet holds it larger than that. */
${clip(WHOLE, '', VIDEO)}{display:grid;grid-template-columns:auto var(--hcs-bar-side);grid-template-rows:auto minmax(0,1fr) auto;column-gap:.5rem;align-items:start;inline-size:auto;max-inline-size:100%}
${clip(WHOLE, 'play', VIDEO)}{grid-column:1;grid-row:1/3;inline-size:auto;min-inline-size:0;min-block-size:0;block-size:min(calc(100cqb - 1rem),calc((100cqi - var(--hcs-bar-side) - .5rem)/(var(--shape,16/9))));aspect-ratio:var(--shape,16/9);background:none}
${clip(WHOLE, 'line', VIDEO)}{grid-column:1;grid-row:3}
${clip(WHOLE, 'time', VIDEO)}{grid-column:2;grid-row:1;min-inline-size:0;min-block-size:0;font:500 1rem/1.3 ${SANS}}
${clip(WHOLE, 'off', VIDEO)}{grid-column:2;grid-row:2;inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press)}
/* Over the whole surface the video has the whole width: its length and what takes it off stand under it. */
${clip(FULL, '', VIDEO)}{grid-template-columns:minmax(0,1fr) auto;grid-template-rows:auto auto auto;justify-items:start}
${clip(FULL, 'play', VIDEO)}{grid-column:1/-1;grid-row:1;justify-self:center;block-size:min(calc(100cqb - var(--hcs-bar-press) - 1rem),calc(100cqi/(var(--shape,16/9))))}
${clip(FULL, 'line', VIDEO)}{position:static;grid-column:1/-1;grid-row:2;justify-self:stretch}
${clip(FULL, 'time', VIDEO)}{grid-column:1;grid-row:3;display:flex;align-items:center;min-block-size:var(--hcs-bar-press)}
${clip(FULL, 'off', VIDEO)}{grid-column:2;grid-row:3}
${clip(WHOLE, 'mark', VIDEO)}{fill:var(--hcs-words)}
${clip(WHOLE, 'mark', `${VIDEO}[data-picture]`)}{fill:var(--hcs-ground);filter:drop-shadow(0 .0625rem .375rem var(--hcs-words))}
/* A picture kept at a place has all of the room: its press fills it with no shape, ground or corner of its own, and the picture lies in that whole, never cropped. What takes it off stands beside it, where a video's does, in a column one press wide: a picture has no length to say there, and with large text a wider column would take the picture's own room. */
${clip(WHOLE, '', PICTURE)}{display:grid;grid-template-columns:minmax(0,1fr) var(--hcs-bar-press);grid-template-rows:auto minmax(0,1fr) auto;column-gap:.5rem;align-items:start;margin:0;inline-size:100%;block-size:100%;max-inline-size:100%}
${clip(WHOLE, 'play', PICTURE)}{position:relative;grid-column:1;grid-row:1/3;align-self:stretch;display:grid;place-items:center;inline-size:100%;block-size:100%;min-inline-size:0;min-block-size:0;padding:0;aspect-ratio:auto;overflow:hidden;border-radius:0;background:none}
${clip(WHOLE, 'still', PICTURE)}{position:absolute;inset:0;inline-size:100%;block-size:100%;max-inline-size:none;max-block-size:none;object-fit:contain;object-position:center}
/* Its name is read while no image is there yet; once one shows it is said, and not shown. */
${clip(WHOLE, 'name', `${PICTURE}[data-picture]`)}{${UNSEEN}}
${clip(WHOLE, 'off', PICTURE)}{grid-column:2;grid-row:2;inline-size:var(--hcs-bar-press);block-size:var(--hcs-bar-press)}
${clip(WHOLE, 'say', PICTURE)},${clip(WHOLE, 'gone', PICTURE)}{grid-column:1/-1}
/* Taken off, only what puts it back is there: in the middle, as any clip is. */
${clip(WHOLE, '', `${PICTURE}[data-state="off"]`)}{margin:auto;inline-size:auto;block-size:auto}
/* Over the whole surface the picture has the whole width: what takes it off stands under it. */
${clip(FULL, '', PICTURE)}{grid-template-columns:minmax(0,1fr) auto;grid-template-rows:minmax(0,1fr) auto auto}
/* It has all the room there is, in the middle of it: never the height a clip is held to where it lies in the page. */
${clip(FULL, 'play', PICTURE)}{grid-column:1/-1;grid-row:1;block-size:100%;max-block-size:none;aspect-ratio:auto}
${clip(FULL, 'off', PICTURE)}{grid-column:2;grid-row:2}

@media (hover:hover){
:is(button${BAR}-item,${BAR}-way,${COVER}-back,${COVER}-grow):hover{color:var(--hcs-words)}
}
@media (prefers-reduced-motion:no-preference){
@keyframes ${SCREEN_BAR_SCREEN}-bar-in{from{opacity:0}to{opacity:1}}
/* What comes into range fades in; nothing slides. */
${BAR}-item,${BAR}-where,${BAR}-choose{animation:${SCREEN_BAR_SCREEN}-bar-in ${MOTION.state}ms linear both}
${COVER}{animation:${SCREEN_BAR_SCREEN}-bar-in ${MOTION.settle}ms ${easeCss(EASE.arrive)} both}
:is(${BAR}-item,${BAR}-way,${COVER}-back,${COVER}-grow){transition:color ${MOTION.state}ms linear}
}
`
