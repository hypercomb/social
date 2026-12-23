// revolucionstyle.com/decor/scene/scene-host.ts
//
// Two small things every part of the scene does: ask the hive for a service
// by its key, and give the scene's surface a part's style sheet once. Each
// part of the chrome brings its own sheet (the frame, the shelf's names, the
// writing box, the decisions panel) and the sheet goes with the surface when
// the scene is taken down.

/** A service the hive registered under a key, if it is there yet. */
export const sceneService = <T,>(key: string): T | undefined =>
  (window as { ioc?: { get?: (k: string) => T } }).ioc?.get?.(key)

/** Give the surface a part's sheet, once: a second asking leaves it alone. */
export function sceneSheet(host: HTMLElement, part: string, css: string): void {
  if (host.querySelector(`style[data-journal-sheet="${part}"]`)) return
  const style = document.createElement('style')
  style.dataset['journalSheet'] = part
  style.textContent = css
  host.appendChild(style)
}
