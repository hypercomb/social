// games/look/game-look.ts
//
// The look view, framework-free: a game's parts by family, each drawn live,
// read from the catalog the game registers. Defined on first use. A stub
// until the view is written: the element is defined and shows nothing.

let defined = false

/** Defines `<hc-game-look>` once. */
export function defineGameLook(): void {
  if (defined || typeof customElements === 'undefined') return
  defined = true
  if (customElements.get('hc-game-look')) return
  customElements.define('hc-game-look', class extends HTMLElement {})
}
