// games/solomon/parts/built-in-supplier.ts
//
// The game's own members: the names and looks of the foes, the hero and the
// items it has always had. They are loaded only when asked for, so nothing of
// them arrives with the drone.

import type { PartSupplier } from './parts-registry.js'

export const BUILT_IN_SUPPLIER: PartSupplier = {
  name: 'built-in',
  label: 'Built in',
  path: 'games/solomon',
  standing: 'built-in',
  load: () => import('./built-ins.js').then(module => module.BUILT_IN_ROWS),
}
