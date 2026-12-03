// sharing/share-names.drone.ts
//
// THE BEE THAT CARRIES THE SHARE NAMES AT BOOT (share-names-carry.ts, deployment-stages.md §8). The newer version
// migrates the index itself: once the store is up and the hive has had a moment, the participant's own index on each
// host it publishes to gains `listed:<word>` / `shared:<zone>` beside any `stage:<word>` / `staged:<zone>` it still
// holds. Nothing is asked of an older version, a host or the participant, and nothing is deleted.

import { Drone } from '@hypercomb/core'
import { carryShareNamesOnce } from './share-names-carry.js'

export class ShareNamesDrone extends Drone {
  readonly namespace = 'diamondcoreprocessor.com'
  override genotype = 'sharing'
  override description =
    'Names the shared lists under their new keys (listed:, shared:) on the hosts this hive publishes to, once per session'

  /** Runs once at boot, not a pulse-driven behaviour. */
  protected override sense = (): boolean => false

  constructor() {
    super()
    // Detached from boot and given a moment, as device sync is.
    window.ioc.whenReady('@hypercomb.social/Store', () => { setTimeout(() => { void carryShareNamesOnce() }, 5_000) })
  }
}

window.ioc.register('@diamondcoreprocessor.com/ShareNamesDrone', new ShareNamesDrone())
