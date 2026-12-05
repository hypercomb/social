// commands/line-here/line-here.drone.ts
//
// THE LINE ON A MINIMAL HOST — the bee (line-here.view.ts is the line). It puts
// the line's tag in the ShellSurfaceRegistry, which the minimal host's surface
// host renders, and defines the element; nothing more.
//
// ONE LINE PER PAGE. A page with an Angular shell (hypercomb-web, hypercomb-dev:
// both put `<app-root>` in their index.html, before any package loads) has its
// own command line, so there this bee adds nothing and the view never loads.
// The Angular line also says it is mounted (`@hypercomb.social/CommandLine`,
// the key create-cells.ts asks); a page where it has said so is the same.

import { Drone } from '@hypercomb/core'

// Written out, as the keyboard desk writes its own: importing even a constant
// from the view would load the view on a page that will never draw it.
const LINE_HERE_SURFACE = 'hc-line-here'
const LINE_HERE_OWNER = '@diamondcoreprocessor.com/LineHereView'
const COMMAND_LINE_IOC_KEY = '@hypercomb.social/CommandLine'

/** True on a page that has the Angular command line, or will. */
export const hasOwnCommandLine = (): boolean =>
  typeof document !== 'undefined' && !!document.querySelector('app-root')
  || !!window.ioc?.get?.(COMMAND_LINE_IOC_KEY)

export class LineHereDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'

  public override description =
    'A command line for a page with none: type a word, like root, and it runs.'

  protected override sense = (): boolean => false
}

if (!hasOwnCommandLine()) {
  void import('./line-here.view.js').then(({ LineHereElement }) => {
    if (!customElements.get(LINE_HERE_SURFACE)) customElements.define(LINE_HERE_SURFACE, LineHereElement)
  }).catch((error: unknown) => console.warn('[line-here] the line did not load:', error))

  window.ioc.whenReady('@hypercomb.social/ShellSurfaceRegistry', (registry: { add(s: unknown): void }) => {
    try {
      registry.add({ name: LINE_HERE_SURFACE, owner: LINE_HERE_OWNER, element: LINE_HERE_SURFACE, order: 240 })
    } catch {
      // duplicate add (hot reload) — the mounted surface is already live
    }
  })
}

window.ioc.register('@diamondcoreprocessor.com/LineHereDrone', new LineHereDrone())
