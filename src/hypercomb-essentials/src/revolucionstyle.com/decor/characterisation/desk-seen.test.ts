// revolucionstyle.com/decor/characterisation/desk-seen.test.ts
//
// THE DESK, SEEN. The journal opens as its pages on every surface (D-49), with
// the desk whole under them. The specs that pin the desk itself (its layout,
// its writing box, its rail) ask for it here, as it is shown when the seam
// does not want the pages: on a wide surface. Narrow, the pages lie over it.
//
//   vi.mock('…/scene/seams/pages.js', load => deskSeen(load))

import type * as Seam from '../scene/seams/pages.js'
import { isNarrow } from '../scene/narrow/narrow-plan.js'

export async function deskSeen(load: () => Promise<unknown>): Promise<typeof Seam> {
  const seam = await load() as typeof Seam
  return { ...seam, scenePages: { ...seam.scenePages, wanted: host => isNarrow(host.clientWidth, host.clientHeight) } }
}
