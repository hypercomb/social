// revolucionstyle.com/decor/scene/chrome/chrome-sheet.ts
//
// THE FRAME IN DAYLIGHT: how the surface the stage draws into is painted, and
// the style sheet of everything the frame puts on it (the header, the way
// out, and the loading, empty and error states).
//
// Every colour, size, shadow and time is asked of the look
// (look/journal-look.ts); this file writes none. The surface is given the
// look's roles as custom properties once (`lookVars`), and every rule reads a
// role through `lookVar`, so a setting that lays its own look over the
// daylight one changes the whole frame by painting the surface again.
//
// THE PAGE IS BARE ON PURPOSE (jwize, 2026-12-05): the journal's header, and
// under it the scene. The header lies BEHIND the stage (the canvas is clear
// where nothing is drawn), so the smoke crosses in front of the words and the
// two read as one picture. Nothing is cut off: a long name wraps.
//
// The layout (seams/layout.ts) sets the header's left edge; until it first
// does, the header stands a small space in from the surface's edge, never on
// it. Wherever its left edge is put, its width is what the surface has left
// to the right of it less that same small space (an absolutely placed box
// with no right edge of its own is as wide as its words or that room,
// whichever is less), so a long name set beside the cigar wraps inside the
// surface rather than running off it.
//
// The surface stands where every covering view stands (between the rails,
// under the shell's own bars), so the shell's chrome stays where it is.

import {
  EASE, LOOK, MOTION, RADIUS, SPACE, TOUCH_MIN_REM, easeCss, elevation, focusRing, focusRingCased, fontOf, lookVar, lookVars, rem,
  type Look,
} from '../../look/journal-look.js'

/** The surface's id. Everything the frame styles is found under it. */
export const JOURNAL_FRAME_ID = 'hc-journal-scene-host'

/** How long the frame waits before it says it is loading, in milliseconds:
 *  a scene that comes up sooner never shows the words, so nothing flashes. */
export const CHROME_LOADING_DELAY_MS = 400

/**
 * The surface's own declarations: where it stands, the look's roles as
 * custom properties, and the room's light washed across it (the ground,
 * lighter where the window's light falls a little above the middle, deeper
 * toward the edges).
 */
export function frameStyle(look: Look = LOOK): string {
  return [
    'position:fixed', 'top:0', 'bottom:0',
    'left:var(--hc-inset-left,0px)', 'right:var(--hc-inset-right,0px)',
    'z-index:150', 'overflow:hidden',
    lookVars(look),
    `color:${look.inkPlain}`,
    `background-color:${look.ground}`,
    `background-image:radial-gradient(ellipse at 50% 38%,${look.groundLit} 0%,${look.ground} 55%,${look.groundFar} 100%)`,
  ].join(';')
}

/** Paint the surface in a look: the daylight one, or a setting's laid over it. */
export function paintFrame(host: HTMLElement, look: Look = LOOK): void {
  host.style.cssText = frameStyle(look)
}

const SCOPE = `#${JOURNAL_FRAME_ID}`
const state = `${MOTION.state}ms`
const arrive = easeCss(EASE.arrive)

/** The frame's style sheet, in a look. */
export function chromeSheet(look: Look = LOOK): string {
  const control = [
    'box-sizing:border-box', `min-width:${rem(TOUCH_MIN_REM)}`, `min-height:${rem(TOUCH_MIN_REM)}`,
    `padding:${rem(SPACE.sm)} ${rem(SPACE.lg)}`, `font:${fontOf('control')}`, 'white-space:normal', 'text-align:center',
    `border:${rem(SPACE.hair)} solid ${lookVar('gilt')}`, `border-radius:${RADIUS.control}`, 'cursor:pointer',
    `transition:background-color ${state} ${arrive},box-shadow ${state} ${arrive}`,
  ].join(';')

  return `
${SCOPE} canvas{z-index:1}
${SCOPE} .hc-journal-scene-header{position:absolute;z-index:0;top:calc(11% + env(safe-area-inset-top,0px));left:${rem(SPACE.sm)};margin:0 ${rem(SPACE.sm)} 0 0;max-width:92%;box-sizing:border-box;padding:0 ${rem(SPACE.sm)} ${rem(SPACE.sm)};text-align:center;white-space:normal;overflow-wrap:anywhere;hyphens:auto;text-wrap:balance;color:${lookVar('inkLoud')};font:${fontOf('header')};border-bottom:${rem(SPACE.hair)} solid ${lookVar('hairline')};pointer-events:none}
${SCOPE} .hc-journal-scene-close{position:absolute;z-index:6;top:calc(${rem(SPACE.md)} + env(safe-area-inset-top,0px));right:calc(${rem(SPACE.md)} + env(safe-area-inset-right,0px));box-sizing:border-box;width:${rem(TOUCH_MIN_REM)};height:${rem(TOUCH_MIN_REM)};display:flex;align-items:center;justify-content:center;padding:0;border-radius:${RADIUS.round};background:${lookVar('plate')};border:${rem(SPACE.hair)} solid ${lookVar('gilt')};color:${lookVar('inkLoud')};box-shadow:${elevation('rest', look)};cursor:pointer;transition:background-color ${state} ${arrive},box-shadow ${state} ${arrive}}
${SCOPE} .hc-journal-scene-close svg{width:${rem(SPACE.xl)};height:${rem(SPACE.xl)};display:block}
${SCOPE} .hc-journal-scene-close:hover{background:${lookVar('sunk')};box-shadow:${elevation('lifted', look)}}
${SCOPE} .hc-journal-scene-close:active{box-shadow:${elevation('contact', look)}}
${SCOPE} .hc-journal-scene-close:focus-visible{${focusRingCased(look, elevation('rest', look))}}
${SCOPE} .hc-journal-scene-said{position:absolute;width:${rem(SPACE.hair)};height:${rem(SPACE.hair)};margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${SCOPE} .hc-journal-scene-state{position:absolute;inset:0;z-index:5;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:calc(${rem(SPACE.xxxl)} + env(safe-area-inset-top,0px)) ${rem(SPACE.lg)} ${rem(SPACE.xl)};overflow:auto}
${SCOPE} .hc-journal-scene-state[data-state="loading"]{pointer-events:none;animation:hc-journal-scene-arrive ${state} ${arrive} ${CHROME_LOADING_DELAY_MS}ms both}
${SCOPE} .hc-journal-scene-state-card{box-sizing:border-box;width:100%;max-width:32rem;display:flex;flex-direction:column;align-items:flex-start;gap:${rem(SPACE.md)};padding:${rem(SPACE.xl)};text-align:start;color:${lookVar('inkPlain')}}
${SCOPE} .hc-journal-scene-state[data-state="empty"] .hc-journal-scene-state-card,${SCOPE} .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-card{background:${lookVar('plate')};border-radius:${RADIUS.card};box-shadow:${elevation('rest', look)}}
${SCOPE} .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-card{align-items:center;text-align:center}
${SCOPE} .hc-journal-scene-state-mark{width:${rem(SPACE.xxl)};height:${rem(SPACE.xxl)};flex:none;color:${lookVar('gilt')}}
${SCOPE} .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-mark{color:${lookVar('alert')}}
${SCOPE} .hc-journal-scene-state-title{margin:0;color:${lookVar('inkLoud')};font:${fontOf('title')};overflow-wrap:anywhere}
${SCOPE} .hc-journal-scene-state[data-state="error"] .hc-journal-scene-state-title{color:${lookVar('alert')}}
${SCOPE} .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-title{padding-bottom:${rem(SPACE.sm)};border-bottom:${rem(SPACE.hair)} solid ${lookVar('hairline')}}
${SCOPE} .hc-journal-scene-state-body{margin:0;color:${lookVar('inkPlain')};font:${fontOf('body')};overflow-wrap:anywhere}
${SCOPE} .hc-journal-scene-state[data-state="loading"] .hc-journal-scene-state-body{color:${lookVar('inkQuiet')};font:${fontOf('caption')}}
${SCOPE} .hc-journal-scene-state-command{display:inline-block;margin:0;padding:0 ${rem(SPACE.sm)};border-radius:${RADIUS.control};background:${lookVar('sunk')};color:${lookVar('inkLoud')};font:${fontOf('control')};white-space:nowrap;unicode-bidi:isolate;direction:ltr}
${SCOPE} .hc-journal-scene-state-actions{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)};margin-top:${rem(SPACE.sm)}}
${SCOPE} .hc-journal-scene-state-primary{${control};background:${lookVar('accentFill')};color:${lookVar('accentInk')}}
${SCOPE} .hc-journal-scene-state-secondary{${control};background:${lookVar('plate')};color:${lookVar('inkLoud')}}
${SCOPE} .hc-journal-scene-state-primary:hover{box-shadow:${elevation('lifted', look)}}
${SCOPE} .hc-journal-scene-state-secondary:hover{background:${lookVar('sunk')}}
${SCOPE} .hc-journal-scene-state-primary:active,${SCOPE} .hc-journal-scene-state-secondary:active{box-shadow:${elevation('contact', look)}}
${SCOPE} .hc-journal-scene-state-primary:focus-visible,${SCOPE} .hc-journal-scene-state-secondary:focus-visible{${focusRing(look)}}
@keyframes hc-journal-scene-arrive{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){${SCOPE} .hc-journal-scene-close,${SCOPE} .hc-journal-scene-state-primary,${SCOPE} .hc-journal-scene-state-secondary{transition:none}}
`
}
