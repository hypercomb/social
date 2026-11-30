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
.hc-recipe-post-part-head{display:flex;align-items:center;justify-content:space-between;gap:0.5em;min-width:0;}
.hc-recipe-post-part-head > .hc-recipe-label{font-family:var(--rp-read);min-width:0;overflow-wrap:anywhere;}
.hc-recipe-post .hc-recipe-post-out{flex:0 0 auto;width:44px;height:44px;margin:-0.5em -0.6em -0.5em 0;color:var(--rp-quiet);}
.hc-recipe-post .hc-parts{display:flex;flex-direction:column;gap:0.6em;min-width:0;margin:0;padding:0.85em;border-radius:var(--rp-card,3px);background:var(--rp-tint);}
.hc-recipe-post .hc-parts-title{margin:0;font:inherit;font-family:var(--rp-read);font-size:0.95em;font-weight:600;color:var(--rp-loud);}
.hc-recipe-post .hc-parts-list{display:flex;flex-wrap:wrap;gap:0.5em;margin:0;padding:0;list-style:none;}
.hc-recipe-post .hc-parts-list[hidden]{display:none;}
.hc-recipe-post .hc-parts-offer{display:inline-flex;align-items:center;gap:0.45em;min-height:44px;margin:0;padding:0 0.9em 0 0.7em;border:1px solid var(--rp-quiet);
  border-radius:var(--rp-control,2px);background:transparent;color:var(--rp-loud);font:inherit;font-size:max(16px,0.95em);text-align:left;cursor:pointer;}
.hc-recipe-post .hc-parts-offer:hover{background:var(--rp-tint-strong);}
.hc-recipe-post .hc-parts-offer:focus-visible{outline:2px solid currentColor;outline-offset:2px;}
.hc-recipe-post .hc-parts-mark{font-weight:700;}
.hc-recipe-post .hc-parts-all{margin:0;font-size:0.9em;color:var(--rp-quiet);}
.hc-recipe-post .hc-parts-said{margin:0;color:var(--rp-warn);font-size:0.95em;font-weight:600;overflow-wrap:anywhere;}
.hc-recipe-post .hc-parts-all[hidden],.hc-recipe-post .hc-parts-said[hidden]{display:none;}
@media (min-width:60rem){
  .hc-recipe-post-column{max-width:58rem;}
  .hc-recipe-post-form[role="form"]{display:grid;grid-template-columns:minmax(0,1fr) 16rem;column-gap:2rem;align-items:start;}
  .hc-recipe-post-form[role="form"] > *{grid-column:1;}
  .hc-recipe-post-form[role="form"] > .hc-parts{grid-column:2;grid-row:1 / span 12;position:sticky;top:1em;}
  .hc-recipe-post .hc-parts-list{flex-direction:column;flex-wrap:nowrap;}
  .hc-recipe-post .hc-parts-offer{width:100%;}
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
