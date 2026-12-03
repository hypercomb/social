// hypercomb-web/src/setup/root-override.ts
//
// THE ROOT SCREEN, AS THIS SHELL STANDS IT UP.
//
// The screen itself is runtime's (`@hypercomb/runtime/root-screen`): the plan,
// the take, the list and the form are the same in every shell, framework-free,
// so the minimal host draws the one this shell draws (jwize, 2026-12-01: "phase
// out any angular and add this to our minimal host setup"). What stays here is
// only what is this shell's own:
//
//   • THE DEFAULT's publisher: the record this shell ships with
//     (install-publisher.json, read by install-follow.ts), never the follow
//     record in browser storage — that record is exactly what a compromised
//     build could have rewritten, and "load the default" has to mean the one
//     it could not touch;
//   • the schnorr check (runtime carries none);
//   • the import map this shell caches for the restart.
//
// `rootOverrideGate()` is called from bootstrap() in main.ts after the
// packed-store gate and BEFORE ensureInstall, the import map and every
// dependency and bee: on a page where the screen is up, no package code has
// run. See documentation/root-override.md.

import { rootScreenGate } from '@hypercomb/runtime/root-screen'
import { cacheImportMap } from './resolve-import-map'
import { shellDefaultFollow, shellInstallFollow, verifyIndexEvent } from './install-follow'

export {
  ROOT_ASK_KEY, ROOT_PARAM, askRootOverride, askedInAddress, planOverride, readsAsPackageRoot, takeRoot,
  type OverridePlan, type TakeOutcome, type Vouch,
} from '@hypercomb/runtime/root-screen'

/** The gate, with this shell's own publisher, verifier and import-map cache. */
export const rootOverrideGate = (): Promise<void> => rootScreenGate({
  defaultFollow: shellDefaultFollow,
  ownFollow: shellInstallFollow,
  verify: verifyIndexEvent,
  cacheImportMap,
})
