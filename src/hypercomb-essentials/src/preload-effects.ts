// auto-generated
// post-render preload lane — non-critical self-registering modules
// Classification is derived from source paths; do not edit manually.

let loading: Promise<void> | undefined

export function preloadEffects(): Promise<void> {
  return loading ??= Promise.all([
  import('./games/arkanoid/arkanoid.drone'),
  import('./games/arkanoid/arkanoid.queen'),
  import('./games/arkanoid/theme'),
  import('./games/bubble/bubble.drone'),
  import('./games/bubble/bubble.queen'),
  import('./games/bubble/look/look.drone'),
  import('./games/bubble/look/look.view'),
  import('./games/bubble/packs/bubble-bosses/bubble-bosses.drone'),
  import('./games/bubble/packs/bubble-greenhouse/bubble-greenhouse.drone'),
  import('./games/bubble/packs/bubble-honeycomb/bubble-honeycomb.drone'),
  import('./games/bubble/packs/bubble-keepsakes/bubble-keepsakes.drone'),
  import('./games/bubble/packs/bubble-mazes/bubble-mazes.drone'),
  import('./games/bubble/packs/bubble-meadow/bubble-meadow.drone'),
  import('./games/bubble/packs/bubble-night-garden/bubble-night-garden.drone'),
  import('./games/bubble/packs/bubble-orchard/bubble-orchard.drone'),
  import('./games/bubble/packs/bubble-pond/bubble-pond.drone'),
  import('./games/bubble/packs/bubble-royal-chamber/bubble-royal-chamber.drone'),
  import('./games/bubble/packs/bubble-shop/bubble-shop.drone'),
  import('./games/bubble/packs/bubble-storm/bubble-storm.drone'),
  import('./games/bubble/packs/bubble-tasks/bubble-tasks.drone'),
  import('./games/roper/roper.drone'),
  import('./games/roper/roper.queen'),
  import('./games/solomon/packs/cellar/cellar.drone'),
  import('./games/solomon/packs/crown/crown.drone'),
  import('./games/solomon/packs/kiln/kiln.drone'),
  import('./games/solomon/packs/loft/loft.drone'),
  import('./games/solomon/packs/tide/tide.drone'),
  import('./games/solomon/packs/tower-common/tower-common.drone'),
  import('./games/solomon/solomon.drone'),
  import('./games/solomon/solomon.queen'),
  import('./games/story.queen'),
  import('./games/tutor/game-registry')
  ]).then(() => undefined)
}
