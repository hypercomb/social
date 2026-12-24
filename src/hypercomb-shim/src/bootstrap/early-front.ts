// hypercomb-shim/src/bootstrap/early-front.ts
//
// THE FRONT PAGE BEFORE THE HOST (jwize 2026-12-23, of hypercomb.com: "Load it
// directly"). A host whose presentation is one of its own staged pages names it
// in its index.html (`<meta name="hypercomb:front">`, written by
// host/deploy-azure.mjs), and index.html draws it at once, before the shell has
// loaded. Moving a frame reloads it, and a visitor may already be on its second
// scene, so the host never takes that frame into its own page: it leaves it
// standing where it is, and only says whether it stays.

/** The id index.html gives the frame it draws. */
export const EARLY_FRONT_ID = 'hc-front'

/** Take the early frame down, where there is one. */
export const dropEarlyFront = (): void => { document.getElementById(EARLY_FRONT_ID)?.remove() }

/** Is the early frame already showing this presentation? Then it is named and stays.
 *  One showing anything else is taken down, and the caller draws its own. */
export const keepEarlyFront = (address: string, title: string): boolean => {
  const frame = document.getElementById(EARLY_FRONT_ID)
  if (!frame) return false
  if (!address || frame.getAttribute('src') !== address) { dropEarlyFront(); return false }
  frame.title = title
  return true
}
