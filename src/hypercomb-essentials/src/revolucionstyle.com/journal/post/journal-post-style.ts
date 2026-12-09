// revolucionstyle.com/journal/post/journal-post-style.ts
//
// THE LOOK OF THE PHONE POST PAGE (journal-post-page.ts), in the journal's
// daylight tokens (decor/look/journal-look.ts, CT7): the colours are the
// look's roles set once on the page as custom properties (`lookVars`), the
// type is the look's (`fontOf`), the space is the look's steps, the shadow is
// the look's (never black), the focus ring is the look's cased gilt ring, and
// the place a part is dragged to wears the look's drop edge. No colour is
// written here: a role the look lacks is asked of the look's steward.
//
// Narrow first: one column that reads at 375 wide, the rail of parts beside
// the surface, the details of a chosen part as a sheet over the bottom edge.
// Every press and field is at least the look's touch size, fields are never
// under 16px so a phone does not zoom into them, the edges keep clear of the
// notch and the home bar, and every row wraps rather than scrolls sideways.
// From 60rem the details stand as a third column, as the owner's posting
// pattern lays them out (pools/entry-parts-tray.ts).
//
// RICH INTERACTION, NOT WORK UX (journal-art-direction.md). An answer is a
// paper tag with an eyelet, not a bordered chip: it rests with a soft
// shadow and a slight tilt, lifts and straightens under the pointer, and
// once chosen sits flat on the part in the look's chosen pairing (plate on
// loud ink). The room's posts are slips laid on the table, each at its own
// small angle. A failure says so in alert ink beside the alert sign; what
// went well says so in plain ink beside a tick. Reduced motion keeps every
// state and drops every move.

import {
  EASE, MOTION, RADIUS, SPACE, TOUCH_MIN_REM,
  dropEdge, easeCss, elevation, focusRingCased, fontOf, lookVar, lookVars, rem,
} from '../../decor/look/journal-look.js'

export const JOURNAL_POST_STYLE_ID = 'hc-jpost-style'

const v = lookVar
const touch = rem(TOUCH_MIN_REM)
const field = 'max(16px,1rem)'

/** The page's one stylesheet, made from the look. */
export function journalPostStyle(): string {
  return `
.hc-jpost{${lookVars()};position:fixed;inset:0;z-index:var(--hc-jpost-z,60003);display:flex;flex-direction:column;overflow:hidden;
  background:${v('ground')};color:${v('inkPlain')};font:${fontOf('body')};-webkit-text-size-adjust:100%;}
.hc-jpost *,.hc-jpost *::before,.hc-jpost *::after{box-sizing:border-box;}
.hc-jpost [hidden]{display:none !important;}
.hc-jpost:focus{outline:none;}
.hc-jpost :focus-visible{${focusRingCased()};}
.hc-jpost-head{display:flex;align-items:flex-start;gap:${rem(SPACE.sm)};
  padding:calc(env(safe-area-inset-top,0px) + ${rem(SPACE.sm)}) max(${rem(SPACE.sm)},env(safe-area-inset-right,0px)) ${rem(SPACE.sm)} max(${rem(SPACE.lg)},env(safe-area-inset-left,0px));
  background:${v('plate')};box-shadow:${elevation('contact')};}
.hc-jpost-title{flex:1 1 auto;min-width:0;align-self:center;margin:0;font:${fontOf('title')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.hc-jpost-tool{appearance:none;flex:none;display:inline-flex;align-items:center;justify-content:center;width:${touch};height:${touch};margin:0;padding:0;
  border:0;border-radius:${RADIUS.control};background:transparent;color:${v('inkQuiet')};font:${fontOf('control')};font-size:1.4rem;line-height:1;cursor:pointer;}
.hc-jpost-tool:hover{color:${v('inkLoud')};}
.hc-jpost-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}
.hc-jpost-column{display:flex;flex-direction:column;gap:${rem(SPACE.lg)};max-width:40rem;margin:0 auto;
  padding:${rem(SPACE.lg)} max(${rem(SPACE.lg)},env(safe-area-inset-right,0px)) calc(${rem(SPACE.xxxl)} + env(safe-area-inset-bottom,0px)) max(${rem(SPACE.lg)},env(safe-area-inset-left,0px));}
.hc-jpost-state{margin:0;font:${fontOf('lead')};color:${v('inkLoud')};overflow-wrap:anywhere;}
.hc-jpost-quiet{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};overflow-wrap:anywhere;}
.hc-jpost-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;min-height:${touch};margin:0;padding:0 ${rem(SPACE.lg)};
  border:${rem(SPACE.hair)} solid ${v('gilt')};border-radius:${RADIUS.control};background:${v('plate')};color:${v('inkLoud')};
  font:${fontOf('control')};font-size:${field};cursor:pointer;transition:background ${MOTION.state}ms ${easeCss(EASE.arrive)},box-shadow ${MOTION.state}ms ${easeCss(EASE.arrive)};}
.hc-jpost-btn:hover:not(:disabled){box-shadow:${elevation('rest')};}
.hc-jpost-btn.is-solid{border-color:${v('accentFill')};background:${v('accentFill')};color:${v('accentInk')};font-weight:600;}
.hc-jpost-btn:disabled{cursor:default;border-color:${v('hairline')};background:${v('sunk')};color:${v('inkQuiet')};}
.hc-jpost-retry{align-self:flex-start;}
.hc-jpost-form{display:grid;grid-template-columns:3.5rem minmax(0,1fr);column-gap:${rem(SPACE.md)};align-items:start;min-width:0;}
.hc-jpost-entry{display:flex;flex-direction:column;gap:${rem(SPACE.lg)};min-width:0;}
.hc-jpost-surface{display:flex;flex-direction:column;gap:${rem(SPACE.lg)};min-width:0;min-height:11rem;padding:${rem(SPACE.md)};
  border-radius:${RADIUS.card};background:${v('plate')};box-shadow:${elevation('rest')};transition:background ${MOTION.state}ms ${easeCss(EASE.arrive)};}
.hc-jpost-surface.is-empty{align-items:center;justify-content:center;}
.hc-jpost-surface.is-target{${dropEdge()};}
.hc-jpost-surface.is-over{${dropEdge()};background:${v('groundLit')};}
.hc-jpost-empty{margin:0;max-width:18em;font:${fontOf('caption')};color:${v('inkQuiet')};text-align:center;}
.hc-jpost-part{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};min-width:0;margin:0;padding:0;border:0;}
.hc-jpost-part-head{display:flex;align-items:center;gap:${rem(SPACE.sm)};min-width:0;}
.hc-jpost-part-head > .hc-jpost-mark{width:1.25rem;height:1.25rem;color:${v('inkQuiet')};}
.hc-jpost-label{flex:1 1 auto;min-width:0;font:${fontOf('label')};letter-spacing:0.06em;text-transform:uppercase;color:${v('inkLoud')};overflow-wrap:anywhere;}
.hc-jpost-sub{font:${fontOf('control')};font-size:0.875rem;color:${v('inkPlain')};}
.hc-jpost-hint{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};overflow-wrap:anywhere;}
.hc-jpost-out{margin:-${rem(SPACE.sm)} -${rem(SPACE.sm)} -${rem(SPACE.sm)} 0;}
.hc-jpost-field{display:block;width:100%;min-height:${touch};margin:0;padding:${rem(SPACE.sm)} ${rem(SPACE.md)};
  border:${rem(SPACE.hair)} solid ${v('gilt')};border-radius:${RADIUS.control};background:${v('groundLit')};color:${v('inkLoud')};font:${fontOf('body')};font-size:${field};}
textarea.hc-jpost-field{min-height:7em;resize:vertical;font:${fontOf('hand')};font-size:max(16px,1.125rem);line-height:1.6;}
.hc-jpost-field[aria-invalid="true"]{border-color:${v('alert')};box-shadow:inset 0 -${rem(SPACE.hair * 2)} 0 ${v('alert')};}
.hc-jpost-cigar{display:grid;grid-template-columns:minmax(0,1fr);gap:${rem(SPACE.sm)};}
.hc-jpost-cigar label{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};min-width:0;}
.hc-jpost-chips-label{margin:${rem(SPACE.xs)} 0 0;font:${fontOf('label')};letter-spacing:0.06em;text-transform:uppercase;color:${v('inkQuiet')};}
.hc-jpost-tokens{display:flex;flex-wrap:wrap;gap:${rem(SPACE.sm)} ${rem(SPACE.md)};margin:0;padding:${rem(SPACE.xs)} 0 ${rem(SPACE.sm)};list-style:none;}
.hc-jpost-tokens > li{display:flex;}
.hc-jpost-tokens > li:nth-child(3n+1){--hc-jpost-tilt:-1.6deg;}
.hc-jpost-tokens > li:nth-child(3n+2){--hc-jpost-tilt:1.1deg;}
.hc-jpost-tokens > li:nth-child(3n){--hc-jpost-tilt:-0.6deg;}
.hc-jpost-token{appearance:none;position:relative;display:inline-flex;align-items:center;min-height:${touch};margin:0;
  padding:0 ${rem(SPACE.md)} 0 ${rem(SPACE.xl)};border:0;border-radius:${RADIUS.control} ${RADIUS.card} ${RADIUS.card} ${RADIUS.control};
  background:${v('plate')};color:${v('inkLoud')};box-shadow:${elevation('rest')};font:${fontOf('control')};font-size:${field};
  cursor:pointer;overflow-wrap:anywhere;text-align:start;transform:rotate(var(--hc-jpost-tilt,0deg));
  transition:transform ${MOTION.settle}ms ${easeCss(EASE.arrive)},box-shadow ${MOTION.settle}ms ${easeCss(EASE.arrive)},background ${MOTION.state}ms ${easeCss(EASE.arrive)};}
.hc-jpost-token::before{content:'';position:absolute;left:${rem(SPACE.sm)};top:50%;width:${rem(SPACE.sm)};height:${rem(SPACE.sm)};margin-top:-${rem(SPACE.sm / 2)};
  border-radius:${RADIUS.round};background:${v('ground')};box-shadow:inset 0 0 0 ${rem(SPACE.hair * 2)} ${v('gilt')};}
button.hc-jpost-token:hover{transform:translateY(-${rem(SPACE.xs)}) rotate(0deg);box-shadow:${elevation('lifted')};}
button.hc-jpost-token:active{transform:translateY(0) rotate(0deg) scale(0.98);box-shadow:${elevation('contact')};}
.hc-jpost-token.is-picked{background:${v('inkLoud')};color:${v('plate')};font-weight:600;transform:none;box-shadow:${elevation('contact')};}
.hc-jpost-token.is-picked::before{background:${v('plate')};box-shadow:none;}
button.hc-jpost-token.is-picked:hover{transform:translateY(-${rem(SPACE.hair * 2)});box-shadow:${elevation('rest')};}
span.hc-jpost-token{cursor:default;min-height:auto;padding:${rem(SPACE.xs)} ${rem(SPACE.md)} ${rem(SPACE.xs)} ${rem(SPACE.xl)};font-size:0.875rem;}
.hc-jpost-used{display:flex;flex-direction:column;gap:0;}
.hc-jpost-write{appearance:none;align-self:flex-start;display:inline-flex;align-items:center;gap:${rem(SPACE.sm)};min-height:${touch};margin:0;padding:0 ${rem(SPACE.sm)};
  border:0;border-radius:${RADIUS.control};background:transparent;color:${v('inkPlain')};font:${fontOf('control')};font-size:${field};cursor:pointer;
  text-decoration:underline;text-decoration-color:${v('gilt')};text-underline-offset:0.25em;}
.hc-jpost-write > .hc-jpost-mark{width:1.25rem;height:1.25rem;}
.hc-jpost-write:hover,.hc-jpost-write[aria-expanded="true"]{color:${v('inkLoud')};}
.hc-jpost-writing{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};}
.hc-jpost-marks{display:flex;flex-direction:column;gap:${rem(SPACE.md)};}
.hc-jpost-mark-row{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.xs)} ${rem(SPACE.sm)};}
.hc-jpost-mark-row > .hc-jpost-sub{flex:1 0 100%;}
.hc-jpost-dots{display:flex;gap:${rem(SPACE.xs)};}
.hc-jpost-dot{appearance:none;width:${touch};height:${touch};margin:0;padding:0;border:${rem(SPACE.hair)} solid ${v('gilt')};border-radius:${RADIUS.round};
  background:${v('groundLit')};color:${v('inkLoud')};font:${fontOf('number')};cursor:pointer;transition:background ${MOTION.state}ms ${easeCss(EASE.arrive)};}
.hc-jpost-dot.is-on{background:${v('inkLoud')};color:${v('plate')};}
.hc-jpost-dot:active{transform:scale(0.94);}
.hc-jpost-mark{display:block;flex:none;width:1.6rem;height:1.6rem;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.hc-jpost .hc-parts{position:sticky;top:${rem(SPACE.sm)};min-width:0;margin:0;}
.hc-jpost .hc-parts-list{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};margin:0;padding:${rem(SPACE.xs)};list-style:none;border-radius:${RADIUS.card};background:${v('sunk')};}
.hc-jpost .hc-parts-offer{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${rem(SPACE.xs)};width:100%;min-height:3rem;margin:0;padding:${rem(SPACE.xs)} ${rem(SPACE.hair)};
  border:0;border-radius:${RADIUS.control};background:transparent;color:${v('inkLoud')};font:${fontOf('control')};cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;
  transition:background ${MOTION.state}ms ${easeCss(EASE.arrive)},box-shadow ${MOTION.state}ms ${easeCss(EASE.arrive)};}
.hc-jpost .hc-parts-offer:not(.is-in){background:${v('plate')};box-shadow:${elevation('contact')};}
.hc-jpost .hc-parts-offer:hover:not(.is-in),.hc-jpost .hc-parts-offer[aria-pressed="true"]{box-shadow:${elevation('lifted')};}
.hc-jpost .hc-parts-offer.is-in{color:${v('inkQuiet')};cursor:pointer;}
.hc-jpost .hc-parts-offer.is-dragging{opacity:0.4;}
.hc-jpost .hc-parts-mark{display:flex;align-items:center;justify-content:center;font:${fontOf('label')};font-size:1rem;}
.hc-jpost .hc-parts-words{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
.hc-jpost .hc-parts-ghost{z-index:5;width:3.5rem;transform:translate(-50%,-50%);background:${v('plate')};box-shadow:${elevation('lifted')};cursor:grabbing;}
.hc-jpost .hc-parts-details{display:none;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;margin:0;padding:${rem(SPACE.md)};border-radius:${RADIUS.card};background:${v('plate')};}
.hc-jpost .hc-parts-details[data-chosen]{display:flex;position:fixed;z-index:3;left:0;right:0;bottom:0;border-radius:0;box-shadow:${elevation('lifted')};
  padding:${rem(SPACE.md)} max(${rem(SPACE.lg)},env(safe-area-inset-right,0px)) calc(${rem(SPACE.md)} + env(safe-area-inset-bottom,0px)) max(${rem(SPACE.lg)},env(safe-area-inset-left,0px));}
.hc-jpost .hc-parts-top{display:flex;align-items:center;justify-content:space-between;gap:${rem(SPACE.sm)};min-width:0;}
.hc-jpost .hc-parts-title{margin:0;font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};overflow-wrap:anywhere;}
.hc-jpost .hc-parts-close{appearance:none;flex:none;width:${touch};height:${touch};margin:-${rem(SPACE.sm)} -${rem(SPACE.sm)} -${rem(SPACE.sm)} 0;padding:0;border:0;background:transparent;color:${v('inkQuiet')};font:${fontOf('control')};font-size:1.4rem;line-height:1;cursor:pointer;}
.hc-jpost .hc-parts-about,.hc-jpost .hc-parts-how,.hc-jpost .hc-parts-in{margin:0;font:${fontOf('body')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jpost .hc-parts-how,.hc-jpost .hc-parts-in{font:${fontOf('caption')};color:${v('inkQuiet')};}
.hc-jpost .hc-parts-add{appearance:none;align-self:flex-start;min-height:${touch};margin:0;padding:0 ${rem(SPACE.lg)};border:${rem(SPACE.hair)} solid ${v('accentFill')};border-radius:${RADIUS.control};
  background:${v('accentFill')};color:${v('accentInk')};font:${fontOf('control')};font-size:${field};font-weight:600;cursor:pointer;}
.hc-jpost .hc-parts-said{margin:0;color:${v('alert')};font:${fontOf('control')};font-weight:600;overflow-wrap:anywhere;}
@media (min-width:60rem){
  .hc-jpost-column{max-width:70rem;}
  .hc-jpost-form{grid-template-columns:5.5rem minmax(0,1fr) 17rem;column-gap:${rem(SPACE.xl)};}
  .hc-jpost .hc-parts-words{position:static;width:auto;height:auto;overflow:visible;clip-path:none;white-space:normal;font-size:0.6875rem;line-height:1.2;text-align:center;overflow-wrap:anywhere;}
  .hc-jpost .hc-parts-ghost{width:5.5rem;}
  .hc-jpost .hc-parts-details,.hc-jpost .hc-parts-details[data-chosen]{display:flex;position:sticky;top:${rem(SPACE.sm)};left:auto;right:auto;bottom:auto;z-index:auto;
    padding:${rem(SPACE.md)};border-radius:${RADIUS.card};box-shadow:${elevation('rest')};}
  .hc-jpost .hc-parts-close{display:none;}
  .hc-jpost-cigar{grid-template-columns:repeat(2,minmax(0,1fr));}
}
.hc-jpost-notice{margin:0;padding:${rem(SPACE.md)};border-radius:${RADIUS.card};background:${v('sunk')};font:${fontOf('caption')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jpost-measure{margin:0;font:${fontOf('caption')};font-style:normal;color:${v('inkQuiet')};font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.hc-jpost-measure.is-near{color:${v('inkLoud')};font-weight:600;}
.hc-jpost-measure.is-over{color:${v('alert')};font-weight:600;}
.hc-jpost-measure.is-over,.hc-jpost-said.is-good,.hc-jpost-said.is-bad,.hc-jpost-wrong,.hc-jpost .hc-parts-said{display:flex;align-items:flex-start;gap:${rem(SPACE.sm)};}
.hc-jpost-sign{width:1.25rem;height:1.25rem;margin-top:0.0625rem;}
.hc-jpost-actions{display:flex;flex-wrap:wrap;align-items:center;gap:${rem(SPACE.sm)};}
.hc-jpost-said{margin:0;font:${fontOf('body')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jpost-said:empty{display:none;}
.hc-jpost-said.is-good,.hc-jpost-said.is-bad{padding:${rem(SPACE.md)};border-radius:${RADIUS.card};background:${v('plate')};box-shadow:${elevation('contact')};font-weight:600;}
.hc-jpost-said.is-good{color:${v('inkLoud')};}
.hc-jpost-said.is-bad{color:${v('alert')};}
.hc-jpost-wrong{margin:${rem(SPACE.xs)} 0 0;color:${v('alert')};font:${fontOf('control')};font-weight:600;overflow-wrap:anywhere;}
.hc-jpost-room{display:flex;flex-direction:column;gap:${rem(SPACE.lg)};min-width:0;}
.hc-jpost-room-title{margin:0;font:${fontOf('title')};color:${v('inkLoud')};}
.hc-jpost-section{display:flex;flex-direction:column;gap:${rem(SPACE.sm)};min-width:0;}
.hc-jpost-section-title{margin:0;font:${fontOf('label')};letter-spacing:0.06em;text-transform:uppercase;color:${v('inkLoud')};}
.hc-jpost-cards{display:flex;flex-direction:column;gap:${rem(SPACE.md)};margin:0;padding:0;list-style:none;}
.hc-jpost-card{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};min-width:0;padding:${rem(SPACE.md)} ${rem(SPACE.lg)};border-radius:${RADIUS.card};background:${v('plate')};box-shadow:${elevation('rest')};
  transform:rotate(var(--hc-jpost-tilt,0deg));}
.hc-jpost-card:nth-child(3n+1){--hc-jpost-tilt:-0.5deg;}
.hc-jpost-card:nth-child(3n+2){--hc-jpost-tilt:0.4deg;}
.hc-jpost-card:nth-child(3n){--hc-jpost-tilt:-0.2deg;}
.hc-jpost-card-cigar{margin:0;font:${fontOf('lead')};font-weight:600;color:${v('inkLoud')};overflow-wrap:anywhere;}
.hc-jpost-card-by{margin:0;font:${fontOf('caption')};color:${v('inkQuiet')};overflow-wrap:anywhere;}
.hc-jpost-card-yours{margin-inline-start:${rem(SPACE.sm)};font:${fontOf('label')};font-style:normal;letter-spacing:0.06em;text-transform:uppercase;color:${v('nameRed')};}
.hc-jpost-card-lines{margin:0;font:${fontOf('hand')};font-size:1.125rem;color:${v('inkLoud')};white-space:pre-wrap;overflow-wrap:anywhere;}
.hc-jpost-card-facts{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};margin:0;}
.hc-jpost-card-facts > div{display:flex;flex-wrap:wrap;gap:${rem(SPACE.xs)};align-items:baseline;}
.hc-jpost-card-facts dt{font:${fontOf('label')};letter-spacing:0.06em;text-transform:uppercase;color:${v('inkQuiet')};}
.hc-jpost-card-facts dd{margin:0;font:${fontOf('control')};color:${v('inkPlain')};overflow-wrap:anywhere;}
.hc-jpost-choice{display:flex;flex-direction:column;gap:${rem(SPACE.xs)};}
@media (prefers-reduced-motion:reduce){.hc-jpost *{transition:none !important;}}
`
}

/** Inject the page's one stylesheet into a document, once. */
export function ensureJournalPostStyles(doc: Document): void {
  if (doc.getElementById(JOURNAL_POST_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = JOURNAL_POST_STYLE_ID
  style.textContent = journalPostStyle()
  ;(doc.head ?? doc.documentElement).appendChild(style)
}
