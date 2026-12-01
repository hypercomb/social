// recipe/recipe-post-style.ts
//
// THE LOOK OF THE PAGE A PHONE POSTS FROM (recipe-post.ts). It is the recipe
// desk's own vocabulary (recipe-style.ts): the page wears `.hc-recipe`, so its
// colours, fields and buttons are the desk's, and this sheet only lays the
// page out as one column that reads on a phone. Fields are never under 16px so
// a phone does not zoom into them, every press and field is at least 44px
// tall, the edges keep clear of the notch and the home bar (safe-area
// insets), and every row wraps rather than scrolls sideways, the pool's title
// too. Corners stay on the shape ladder (4px at most).

export const RECIPE_POST_STYLE_ID = 'hc-recipe-post-style'

const RECIPE_POST_STYLE = `
.hc-recipe.hc-recipe-post{position:fixed;inset:0;z-index:var(--hc-recipe-post-z,60002);display:flex;flex-direction:column;overflow:hidden;
  font-family:var(--rp-read);font-size:calc(1rem * var(--hc-panel-scale,1));line-height:1.5;}
.hc-recipe-post .hc-recipe-head{padding:calc(env(safe-area-inset-top,0px) + 0.25em) max(0.5em,env(safe-area-inset-right,0px)) 0.25em max(0.9em,env(safe-area-inset-left,0px));}
.hc-recipe-post > .hc-recipe-head{align-items:flex-start;}
.hc-recipe-post > .hc-recipe-head .hc-recipe-title{flex:1 1 auto;align-self:center;white-space:normal;overflow:visible;overflow-wrap:anywhere;}
.hc-recipe-post > .hc-recipe-head .hc-recipe-title:focus:not(:focus-visible){outline:none;}
.hc-recipe-post > .hc-recipe-head .hc-recipe-tool{width:44px;height:44px;}
.hc-recipe-post-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;}
.hc-recipe-post-column{display:flex;flex-direction:column;gap:1.1em;max-width:40rem;margin:0 auto;
  padding:1.1em max(1rem,env(safe-area-inset-right,0px)) calc(3rem + env(safe-area-inset-bottom,0px)) max(1rem,env(safe-area-inset-left,0px));}
.hc-recipe-post-state{margin:0;font-size:1.05em;color:var(--rp-loud);overflow-wrap:anywhere;}
.hc-recipe-post-quiet{margin:0;font-size:0.9em;color:var(--rp-quiet);overflow-wrap:anywhere;}
.hc-recipe-post-form{display:flex;flex-direction:column;gap:1em;min-width:0;}
.hc-recipe-post-part{display:flex;flex-direction:column;gap:0.35em;min-width:0;margin:0;padding:0;border:0;}
.hc-recipe-post-part > .hc-recipe-label{font-family:var(--rp-read);}
.hc-recipe-post .hc-recipe-field{min-height:44px;font-size:max(16px,1rem);}
.hc-recipe-post textarea.hc-recipe-field{min-height:4.6em;resize:vertical;overflow:auto;}
.hc-recipe-post textarea.hc-recipe-field[data-kind="text"]{min-height:7em;}
.hc-recipe-post-form[hidden]{display:none;}
.hc-recipe-post-form[role="form"]{display:grid;grid-template-columns:3.5rem minmax(0,1fr);column-gap:0.75rem;align-items:start;}
.hc-recipe-post-entry{display:flex;flex-direction:column;gap:1em;min-width:0;}
.hc-recipe-post-surface{display:flex;flex-direction:column;gap:1.1em;min-width:0;min-height:11rem;padding:0.85em;border:1px dashed var(--rp-line-firm);border-radius:var(--rp-card,3px);}
.hc-recipe-post-surface.is-empty{align-items:center;justify-content:center;}
.hc-recipe-post-surface.is-target{border-color:var(--rp-loud);}
.hc-recipe-post-surface.is-over{border-style:solid;background:var(--rp-tint);}
.hc-recipe-post-empty{margin:0;max-width:18em;font-size:0.95em;color:var(--rp-quiet);text-align:center;}
.hc-recipe-post-mark{display:block;flex:none;width:1.6rem;height:1.6rem;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;}
.hc-recipe-post-part-head{display:flex;align-items:center;gap:0.5em;min-width:0;}
.hc-recipe-post-part-head > .hc-recipe-post-mark{width:1.25rem;height:1.25rem;color:var(--rp-quiet);}
.hc-recipe-post-part-head > .hc-recipe-label{flex:1 1 auto;font-family:var(--rp-read);min-width:0;overflow-wrap:anywhere;}
.hc-recipe-post .hc-recipe-post-out{flex:0 0 auto;width:44px;height:44px;margin:-0.5em -0.6em -0.5em 0;color:var(--rp-quiet);}
.hc-recipe-post .hc-parts{position:sticky;top:0.5em;min-width:0;margin:0;}
.hc-recipe-post .hc-parts-list{display:flex;flex-direction:column;gap:0.25em;margin:0;padding:0.25em;list-style:none;border-radius:var(--rp-card,3px);background:var(--rp-tint);}
.hc-recipe-post .hc-parts-offer{appearance:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.2em;width:100%;min-height:48px;margin:0;padding:0.35em 0.1em;
  border:0;border-radius:var(--rp-control,2px);background:transparent;color:var(--rp-loud);font:inherit;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;}
.hc-recipe-post .hc-parts-offer:hover,.hc-recipe-post .hc-parts-offer[aria-pressed="true"]{background:var(--rp-tint-strong);}
.hc-recipe-post .hc-parts-offer:focus-visible{outline:2px solid currentColor;outline-offset:-2px;}
.hc-recipe-post .hc-parts-offer.is-in{color:var(--rp-faint);cursor:pointer;}
.hc-recipe-post .hc-parts-offer.is-dragging{opacity:0.4;}
.hc-recipe-post .hc-parts-words{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;}
.hc-recipe-post .hc-parts-ghost{z-index:5;width:3.5rem;transform:translate(-50%,-50%);background:var(--rp-tint-strong);opacity:0.92;cursor:grabbing;}
.hc-recipe-post .hc-parts-details{display:none;flex-direction:column;gap:0.6em;min-width:0;margin:0;padding:0.85em;border-radius:var(--rp-card,3px);background:var(--rp-tint);}
.hc-recipe-post .hc-parts-details[data-chosen]{display:flex;position:fixed;z-index:3;left:0;right:0;bottom:0;border-radius:0;border-top:1px solid var(--rp-line-firm);background:var(--rp-ground);
  padding:0.85em max(1rem,env(safe-area-inset-right,0px)) calc(0.85em + env(safe-area-inset-bottom,0px)) max(1rem,env(safe-area-inset-left,0px));}
.hc-recipe-post .hc-parts-top{display:flex;align-items:center;justify-content:space-between;gap:0.5em;min-width:0;}
.hc-recipe-post .hc-parts-title{margin:0;font:inherit;font-family:var(--rp-read);font-size:1em;font-weight:600;color:var(--rp-loud);overflow-wrap:anywhere;}
.hc-recipe-post .hc-parts-close{appearance:none;flex:none;width:44px;height:44px;margin:-0.5em -0.5em -0.5em 0;padding:0;border:0;background:transparent;color:var(--rp-quiet);font:inherit;font-size:1.4em;line-height:1;cursor:pointer;}
.hc-recipe-post .hc-parts-about,.hc-recipe-post .hc-parts-how,.hc-recipe-post .hc-parts-in{margin:0;font-size:0.92em;color:var(--rp-plain);overflow-wrap:anywhere;}
.hc-recipe-post .hc-parts-how,.hc-recipe-post .hc-parts-in{color:var(--rp-quiet);}
.hc-recipe-post .hc-parts-add{appearance:none;align-self:flex-start;min-height:44px;margin:0;padding:0;border:0;background:transparent;color:var(--rp-loud);font:inherit;font-size:max(16px,0.95em);font-weight:600;
  text-decoration:underline;text-underline-offset:0.2em;cursor:pointer;}
.hc-recipe-post .hc-parts-add:focus-visible,.hc-recipe-post .hc-parts-close:focus-visible{outline:2px solid currentColor;outline-offset:2px;}
.hc-recipe-post .hc-parts-said{margin:0;color:var(--rp-warn);font-size:0.95em;font-weight:600;overflow-wrap:anywhere;}
.hc-recipe-post .hc-parts-details [hidden]{display:none;}
@media (min-width:60rem){
  .hc-recipe-post-column{max-width:70rem;}
  .hc-recipe-post-form[role="form"]{grid-template-columns:5.5rem minmax(0,1fr) 17rem;column-gap:1.5rem;}
  .hc-recipe-post .hc-parts-words{position:static;width:auto;height:auto;overflow:visible;clip-path:none;white-space:normal;font-size:0.68em;line-height:1.2;text-align:center;overflow-wrap:anywhere;}
  .hc-recipe-post .hc-parts-ghost{width:5.5rem;}
  .hc-recipe-post .hc-parts-details,.hc-recipe-post .hc-parts-details[data-chosen]{display:flex;position:sticky;top:0.5em;left:auto;right:auto;bottom:auto;z-index:auto;
    padding:0.85em;border-top:0;border-radius:var(--rp-card,3px);background:var(--rp-tint);}
  .hc-recipe-post .hc-parts-close{display:none;}
}
.hc-recipe-post-notice{margin:0;padding:0.7em 0.85em;border-radius:var(--rp-card,3px);background:var(--rp-tint);
  font-size:0.92em;color:var(--rp-plain);overflow-wrap:anywhere;}
.hc-recipe-post-measure{margin:0;font-size:0.88em;color:var(--rp-quiet);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}
.hc-recipe-post-measure.is-over{color:var(--rp-warn);}
.hc-recipe-post-actions{display:flex;flex-wrap:wrap;align-items:center;gap:0.5em;}
.hc-recipe-post-actions .hc-recipe-btn,.hc-recipe-post-retry{height:auto;min-height:44px;font-size:max(16px,0.95em);}
.hc-recipe-post-retry{align-self:flex-start;margin-left:-0.85em;}
.hc-recipe-post-said{margin:0;font-size:0.95em;color:var(--rp-plain);overflow-wrap:anywhere;}
.hc-recipe-post-said.is-good{color:var(--rp-good);}
.hc-recipe-post-said.is-bad{color:var(--rp-warn);}
.hc-recipe-post-said:empty{display:none;}
.hc-recipe-post-said.is-good,.hc-recipe-post-said.is-bad{padding:0.75em 0.9em;border-radius:var(--rp-card,3px);background:var(--rp-tint-strong);font-size:1em;font-weight:600;}
.hc-recipe-post-wrong{margin:0.4em 0 0;color:var(--rp-warn);font-size:0.95em;font-weight:600;overflow-wrap:anywhere;}
.hc-recipe-post .hc-recipe-field[aria-invalid="true"]{box-shadow:inset 0 -2px 0 var(--rp-warn);}
.hc-recipe-post .hc-recipe-catalogue{position:static;inset:auto;z-index:auto;display:block;background:transparent;font-size:1em;}
.hc-recipe-post .hc-recipe-catalogue-head{padding:0.5em 0 0.4em;}
.hc-recipe-post .hc-recipe-catalogue-scroll{overflow:visible;}
.hc-recipe-post .hc-recipe-catalogue-column{padding:1em 0 0;}
.hc-recipe-post > .hc-recipe{z-index:2;}
.hc-recipe-post > .hc-recipe > .hc-recipe-head{padding-top:calc(env(safe-area-inset-top,0px) + 0.25em);
  padding-right:max(0.5em,env(safe-area-inset-right,0px));padding-left:max(0.9em,env(safe-area-inset-left,0px));}
.hc-recipe-post > .hc-recipe:focus{outline:none;}
`

/** Inject the page's one stylesheet into a document, once. */
export function ensureRecipePostStyles(doc: Document): void {
  if (doc.getElementById(RECIPE_POST_STYLE_ID)) return
  const style = doc.createElement('style')
  style.id = RECIPE_POST_STYLE_ID
  style.textContent = RECIPE_POST_STYLE
  ;(doc.head ?? doc.documentElement).appendChild(style)
}
