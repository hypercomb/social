// hypercomb-shim/src/bootstrap/root-screen.ts
//
// THE ROOT SCREEN ON THE MINIMAL HOST (jwize, 2026-12-01: "basically a
// signature install of your choice. Basically it's just another operating
// system that we manage from hosts … we have access to the hosts setup that we
// can set a new signature as the root" · "phase out any angular and add this to
// our minimal host setup").
//
// The screen is runtime's (`@hypercomb/runtime/root-screen`), the one the web
// shell draws. This is the host's half of it — the little a shell hands in:
//
//   • NO DEFAULT PUBLISHER. The host compiles in no domain and no key, so
//     nothing here is "the publisher this shell ships with". What a host
//     offers is what its own address serves: the screen lists that first, and
//     the take goes by the origin door (the activation gate's SELF door).
//   • the participant's own follow record, when they keep one: its signed
//     root is offered beside, named by its key, exactly as in the web shell;
//   • the schnorr check, which this bundle already carries for signed indexes;
//   • the import map the entry bundle caches, handed in through the boot
//     context (it reads the Store, which this bundle must not bundle twice).
//   • THE BUILT-IN ENTRANCES (entrances.json), and `mobile`, the host's own view
//     (host-view.ts, jwize 2026-12-05), listed beside them and opened, never taken.
//     The entrances, `mobile` and `desktop`: jwize,
//     2026-12-04: "the first time you are guided to the need either mobile or
//     desktop the signatures for these are embedded and always options to go
//     back to from ?root even if you divide the packages into other named
//     items." They are part of THIS bundle's bytes, so the pin that verified
//     the bundle vouches for them: they head the screen's list on every host,
//     can never be removed from it, and are taken only when chosen or named.
//     A slot with no signature yet (a package never published under the name)
//     is simply not offered. Change one by editing the file; the next build
//     makes a new pin.
//
// It lives in the PINNED BOOTSTRAP, not in main.js: a take is acquisition, and
// main.js carries none. The entry awaits it before the host console is shown
// and before any dependency or bee is imported, so on a page where the screen
// is up no package code has run.
//
// A managed site door stands aside: it runs the package its publisher names
// and follows it (debugger-package.ts), so another root there would only be
// taken back on the next boot.

import { verifyEvent } from 'nostr-tools/pure'
import { readInstallFollow, type VerifyIndexEvent } from '@hypercomb/runtime/host-packages'
import { rootScreenGate, type Entrance, type RootScreenShell } from '@hypercomb/runtime/root-screen'
import ENTRANCES from './entrances.json'
import { manageRecord } from './manage-record'
import { readHostView, writeHostView } from './host-view'

/** The roots this host carries by name, from its own verified bytes. */
export const builtInEntrances = (): readonly Entrance[] => (ENTRANCES as { entrances: Entrance[] }).entrances

const verify: VerifyIndexEvent = event => {
  try { return verifyEvent(structuredClone(event) as never) } catch { return false }
}

/** What the minimal host hands the screen. */
export const hostRootShell = (cacheImportMap?: () => Promise<void>, words?: () => Promise<void>): RootScreenShell => ({
  defaultFollow: () => null,
  ownFollow: () => {
    let storage: Storage | null = null
    try { storage = localStorage } catch { /* no storage: nobody is followed */ }
    return readInstallFollow(storage, null)
  },
  verify,
  entrances: builtInEntrances,
  // `mobile` is the host itself (host-view.ts): listed as the way back, and opened, never taken.
  views: () => [{ name: 'mobile', open: () => { void writeHostView('mobile').then(() => location.assign(location.pathname || '/')) } }],
  // On mobile no package code runs, so the screen names mobile as running, not the package held here.
  viewInEffect: async () => (await readHostView()) === 'mobile' ? 'mobile' : null,
  // A root chosen here is a package to run: the desktop view, whatever was kept before.
  chose: async () => { await writeHostView('desktop') },
  ...(cacheImportMap ? { cacheImportMap } : {}),
  // The screen stands before the runtime loads any catalog: it asks for the visitor's language itself.
  ...(words ? { words } : {}),
})

/** The gate: resolves at once when nothing asked for the screen. */
export const hostRootScreen = async (cacheImportMap?: () => Promise<void>, words?: () => Promise<void>): Promise<void> => {
  if (manageRecord()) return
  await rootScreenGate(hostRootShell(cacheImportMap, words))
}
