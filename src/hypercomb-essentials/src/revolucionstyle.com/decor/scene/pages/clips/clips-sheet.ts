// revolucionstyle.com/decor/scene/pages/clips/clips-sheet.ts
//
// HOW A CLIP LOOKS, on the page and on the sheet it is made on (D-55).
//
// One sheet, and nothing on it but what is told. A voice note is a line in
// the hand with its length, and the line under it fills as it plays. A video
// is its still, the play mark on it, its length under it. A picture is the
// picture itself, whole and at its own shape, never cropped; pressed, it is
// shown as it was kept. What is pressed is
// a row or a plain word in Inter, as tall as a finger; rows are parted by a
// hairline of the text's own ink. There is no frame around anything, no pill
// and nothing that looks like a form. Gilt is only the line under what is
// being heard, and what is chosen.
//
// Colours, type, space and corners are the look's. Everything is in rem and
// in logical directions: it holds at twice the text size and reads from the
// right where the language does. The play mark and the ring are not turned
// round: time runs the same way everywhere.

import { LOOK, RADIUS, SPACE, TYPE_FAMILY, focusRing, lookVar, rem } from '../../../look/journal-look.js'
import { sceneSheet } from '../../scene-host.js'
import { handFont } from '../pages-paper.js'

/** A clip where it is shown. */
export const CLIP_CLASS = 'hc-journal-clip'
/** The sheet a clip is made on. */
export const TAKE_CLASS = 'hc-journal-clips-take'

const SCENE = 'hc-journal-scene-host'
// As heavy as the scene's own rules, wherever it is put: the pages give every
// button of theirs one face, and a clip's controls keep their own.
const S = `:is(#${SCENE},html)`
const C = `${S} .${CLIP_CLASS}`
const T = `${S} .${TAKE_CLASS}`
// A picture once it shows: until then it is a line with its name, as a voice note is. It reads from the
// right as the video does: the columns are logical, so the bin is at the line's end either way.
const P = `${C}[data-kind="picture"][data-picture]`
const v = lookVar
/** A hairline: the text's ink at a quarter. */
const HAIR = `color-mix(in srgb,${v('inkLoud')} 24%,transparent)`
const SAFE_BOTTOM = 'max(env(safe-area-inset-bottom,0px),var(--hc-safe-bottom,0px))'
/** What is pressed is 48 px each way, and more where it has room. */
const TOUCH = rem(3)
const sans = (size: number, weight = 500, line = 1.3): string => `${weight} ${size}rem/${line} ${TYPE_FAMILY.sans}`
const PLAIN = 'appearance:none;box-sizing:border-box;margin:0;border:0;border-radius:0;background:none;padding:0;color:inherit;text-align:start;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent'
const NUMBERS = 'font-variant-numeric:tabular-nums;direction:ltr;unicode-bidi:isolate'

const c = (part: string): string => `${C} .${CLIP_CLASS}-${part}`
const t = (part: string): string => `${T} .${TAKE_CLASS}-${part}`

export const CLIPS_CSS = `
${C}{--at:0;position:relative;box-sizing:border-box;display:flex;flex-wrap:wrap;align-items:center;column-gap:${rem(SPACE.sm)};max-inline-size:100%;margin:0;color:${v('inkLoud')}}
${c('play')}{${PLAIN};position:relative;display:inline-flex;align-items:baseline;gap:${rem(SPACE.sm)};max-inline-size:100%;min-inline-size:${TOUCH};min-block-size:${TOUCH};padding-block:${rem(SPACE.sm)} ${rem(SPACE.md)};font:${handFont(1.3125, 1.5)};font-size:var(--hc-clip-hand,1.3125rem)}
${c('play')}:focus-visible,${c('off')}:focus-visible,${c('undo')}:focus-visible{${focusRing(LOOK)}}
${c('mark')}{flex:none;align-self:center;display:block;inline-size:.875rem;block-size:.875rem;fill:currentColor}
${c('mark')} [data-shows]{display:none}
${C}:not([data-state="playing"]) .${CLIP_CLASS}-mark [data-shows="play"],${C}[data-state="playing"] .${CLIP_CLASS}-mark [data-shows="pause"]{display:inline}
${c('time')}{font:${sans(1, 500)};${NUMBERS};color:${v('inkPlain')}}
${c('line')}{position:absolute;inset-inline:0;inset-block-end:${rem(SPACE.xs)};display:block;block-size:${rem(SPACE.hair)};background:${HAIR};pointer-events:none}
${c('line')}>i{display:block;block-size:.125rem;margin-block-start:-.03125rem;inline-size:calc(var(--at) * 100%);background:${v('gilt')};transition:inline-size 260ms linear}
${C}:not([data-state="playing"]) .${CLIP_CLASS}-line>i{transition:none}
${c('off')}{${PLAIN};flex:none;display:grid;place-items:center;inline-size:${TOUCH};block-size:${TOUCH};color:${v('inkQuiet')}}
${c('off')}:hover{color:${v('inkLoud')}}
${c('off')} svg{display:block;inline-size:1rem;block-size:1rem;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round}
${c('say')}{flex:1 1 100%;margin:0;font:${sans(1, 400, 1.45)};color:${v('inkPlain')}}
${c('say')}:empty{display:none}
${c('gone')}{display:none}
${C}[data-state="off"]>:not(.${CLIP_CLASS}-gone){display:none}
${C}[data-state="off"]>.${CLIP_CLASS}-gone{display:flex;flex-wrap:wrap;align-items:center;column-gap:${rem(SPACE.md)};min-block-size:${TOUCH};font:${sans(1, 400, 1.45)};color:${v('inkPlain')}}
${c('undo')}{${PLAIN};min-inline-size:${TOUCH};min-block-size:${TOUCH};padding-inline:${rem(SPACE.xs)};font:${sans(1, 600)};color:${v('inkLoud')};text-decoration:underline;text-decoration-color:${HAIR};text-decoration-thickness:${rem(SPACE.hair)};text-underline-offset:.3em}
${C}[data-kind="none"] .${CLIP_CLASS}-play{min-inline-size:9rem;font:${sans(1, 500)}}

${C}[data-kind="video"]{display:grid;grid-template-columns:minmax(0,1fr) auto;inline-size:min(100%,var(--hc-clip-wide,26rem))}
${C}[data-kind="video"] .${CLIP_CLASS}-play{grid-column:1/-1;display:block;inline-size:100%;aspect-ratio:var(--shape,16/9);padding:0;overflow:hidden;border-radius:${RADIUS.control};background:${v('sunk')}}
${c('still')},${c('video')}{position:absolute;inset:0;display:block;inline-size:100%;block-size:100%;object-fit:cover}
${c('video')}[hidden],${c('still')}[hidden]{display:none}
${C}[data-kind="video"] .${CLIP_CLASS}-mark{position:absolute;inset:0;margin:auto;inline-size:3.5rem;block-size:3.5rem;fill:${v('inkLoud')}}
${C}[data-kind="video"][data-picture] .${CLIP_CLASS}-mark{fill:${v('plate')};filter:drop-shadow(0 .0625rem .375rem color-mix(in srgb,${v('shadow')} 75%,transparent))}
${C}[data-kind="video"][data-state="playing"] .${CLIP_CLASS}-mark{display:none}
${C}[data-kind="video"] .${CLIP_CLASS}-line{position:relative;inset:auto;grid-column:1/-1;margin-block-start:${rem(SPACE.sm)}}
${C}[data-kind="video"] .${CLIP_CLASS}-time{grid-column:1;display:flex;align-items:center;justify-content:flex-start;min-block-size:${TOUCH}}
[dir="rtl"] ${C}[data-kind="video"] .${CLIP_CLASS}-time{justify-content:flex-end}
${C}[data-kind="video"] .${CLIP_CLASS}-off{grid-column:2}
${C}[data-kind="video"] .${CLIP_CLASS}-say,${C}[data-kind="video"] .${CLIP_CLASS}-gone{grid-column:1/-1}

${P}{display:grid;grid-template-columns:minmax(0,1fr) auto;inline-size:min(100%,var(--hc-clip-wide,26rem))}
${P} .${CLIP_CLASS}-play{grid-column:1/-1;display:block;inline-size:100%;max-block-size:var(--hc-clip-tall,min(70vh,32rem));aspect-ratio:var(--shape,4/3);padding:0;overflow:hidden;border-radius:${RADIUS.control}}
${C}[data-kind="picture"] .${CLIP_CLASS}-still{object-fit:contain}
${P} .${CLIP_CLASS}-name{display:none}
${P} .${CLIP_CLASS}-off{grid-column:2}
${P} .${CLIP_CLASS}-say,${P} .${CLIP_CLASS}-gone{grid-column:1/-1}

${T}{box-sizing:border-box;display:flex;flex-direction:column;gap:${rem(SPACE.lg)};inline-size:100%;min-block-size:100%;max-block-size:100%;overflow:hidden auto;overscroll-behavior:contain;padding:${rem(SPACE.xl)} max(${rem(SPACE.xl)},env(safe-area-inset-right,0px)) 0 max(${rem(SPACE.xl)},env(safe-area-inset-left,0px));background:${v('ground')};color:${v('inkLoud')};font:${sans(1, 400, 1.5)};outline:none}
${T}>*{box-sizing:border-box;flex:none;inline-size:100%;max-inline-size:34rem;margin:0 auto}
${t('title')}{font:italic 600 1.5rem/1.2 ${TYPE_FAMILY.serif};color:${v('inkLoud')};outline:none}
${t('called')}{margin-block-start:calc(-1 * ${rem(SPACE.md)});font:${sans(1, 400)};color:${v('inkPlain')}}
${t('called')}:empty{display:none}
${t('stage')}{display:flex;flex-direction:column;gap:${rem(SPACE.md)}}
${t('stage')}:empty{display:none}
${t('ways')}{display:flex;flex-direction:column;border-block-start:${rem(SPACE.hair)} solid ${HAIR}}
${t('ways')}:empty{display:none}
${t('way')}{${PLAIN};display:flex;align-items:center;inline-size:100%;min-block-size:3.5rem;padding-block:${rem(SPACE.md)};border-block-end:${rem(SPACE.hair)} solid ${HAIR};font:${sans(1.0625, 500)};color:${v('inkLoud')}}
${t('way')}:hover{background:color-mix(in srgb,${v('inkLoud')} 4%,transparent)}
${t('way')}[aria-pressed="true"]{box-shadow:inset 0 -.125rem 0 ${v('gilt')}}
${t('way')}:focus-visible,${t('ring')}:focus-visible,${t('done')}:focus-visible,${t('undo')}:focus-visible{${focusRing(LOOK)}}
${t('way')}:focus-visible{outline-offset:-.125rem}
${t('say')}{display:flex;flex-wrap:wrap;align-items:center;column-gap:${rem(SPACE.md)};scroll-margin-block:${rem(SPACE.lg)} 6rem;font:${sans(1.0625, 500, 1.45)};color:${v('inkLoud')}}
${t('say')}:empty{display:none}
${t('undo')}{${PLAIN};min-inline-size:${TOUCH};min-block-size:${TOUCH};padding-inline:${rem(SPACE.xs)};font:${sans(1.0625, 600)};color:${v('inkLoud')};text-decoration:underline;text-decoration-color:${HAIR};text-decoration-thickness:${rem(SPACE.hair)};text-underline-offset:.3em}
${t('shown')}{display:flex;justify-content:flex-start}
${t('live')}{display:block;inline-size:auto;max-inline-size:100%;max-block-size:min(40vh,20rem);margin-inline:auto;border-radius:${RADIUS.control};background:${v('sunk')}}
${t('live')}[hidden]{display:none}
${t('rec')}{display:grid;justify-items:center;gap:${rem(SPACE.sm)};padding-block:${rem(SPACE.md)};scroll-margin-block:${rem(SPACE.lg)} calc(6rem + ${SAFE_BOTTOM})}
${t('ring')}{${PLAIN};position:relative;display:grid;place-items:center;inline-size:5.5rem;block-size:5.5rem;border-radius:${RADIUS.round};color:${v('inkLoud')}}
${t('ring')} svg{display:block;inline-size:100%;block-size:100%;overflow:visible}
${t('ring')} [data-ring="track"]{fill:none;stroke:${HAIR};stroke-width:3}
${t('ring')} [data-ring="left"]{fill:none;stroke:${v('gilt')};stroke-width:3;stroke-dasharray:100;stroke-dashoffset:var(--gone,100);transition:stroke-dashoffset 250ms linear}
${t('ring')} [data-ring="start"],${t('ring')} [data-ring="stop"]{fill:currentColor}
${T}[data-stage="recording"] .${TAKE_CLASS}-ring [data-ring="start"],${T}:not([data-stage="recording"]) .${TAKE_CLASS}-ring [data-ring="stop"]{display:none}
${T}[data-stage="asking"] .${TAKE_CLASS}-ring [data-ring="start"]{opacity:.45}
${t('ring-word')}{font:${sans(1.0625, 600)};color:${v('inkLoud')};text-align:center}
${t('left')}{min-block-size:1.5em;font:${sans(1, 400)};${NUMBERS};color:${v('inkPlain')};text-align:center}
[dir="rtl"] ${t('left')}{direction:rtl}
${t('notes')}{display:flex;flex-direction:column;gap:${rem(SPACE.sm)}}
${t('notes')}:empty{display:none}
${t('notes')} p{margin:0;font:${sans(1, 400, 1.5)};color:${v('inkPlain')}}
${t('foot')}{position:sticky;inset-block-end:0;z-index:1;display:flex;justify-content:flex-end;margin-block-start:auto;padding-block:${rem(SPACE.sm)} calc(${rem(SPACE.lg)} + ${SAFE_BOTTOM});background:${v('ground')}}
${t('done')}{${PLAIN};min-inline-size:4.5rem;min-block-size:${TOUCH};padding-inline:${rem(SPACE.lg)};text-align:center;font:${sans(1.0625, 600)};color:${v('inkLoud')}}
${t('done')}:hover{background:color-mix(in srgb,${v('inkLoud')} 4%,transparent)}
${T} [hidden]{display:none}

@media (prefers-reduced-motion:reduce){${c('line')}>i,${t('ring')} [data-ring="left"]{transition:none}}
`

/**
 * Give the surface the clips' sheet, once. The scene's own surface where
 * there is one, so the sheet goes when the scene is taken down; the page's
 * head anywhere else.
 */
export function clipsStyled(near?: Element | null): void {
  if (typeof document === 'undefined') return
  const host = near?.closest<HTMLElement>(`#${SCENE}`) ?? document.getElementById(SCENE) ?? document.head
  if (host) sceneSheet(host, 'clips', CLIPS_CSS)
}
