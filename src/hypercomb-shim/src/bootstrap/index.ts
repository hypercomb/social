// hypercomb-shim/src/bootstrap/index.ts
//
// THE BOOTSTRAP BUNDLE. Acquisition, delivered as signed content.
//
// This file is NOT part of main.js. It is built separately into one ESM
// module, hashed, and written to the origin under its own signature — and the
// shim reaches it the same way it reaches everything else: by signature,
// verified before it runs. That is the whole point of Phase 4. The installer
// stops being privileged code baked into the shell and becomes a thing you can
// fork, pin, audit, and replace, exactly like a bee.
//
// THE CHICKEN-AND-EGG, and how it is resolved: acquisition cannot be fetched
// from OPFS when OPFS is empty, so something has to know one address before
// anything is installed. The shim knows exactly ONE signature — the pin — and
// nothing else. Everything downstream of that is content-addressed.
//
// WHAT MAY LIVE HERE: anything that only needs `window.ioc` and
// `@hypercomb/core`. Nothing else may be imported from shared — a second copy
// of a stateful shared module (Store above all) would mint a second instance
// and a second IoC registration. The two pure modules this bundle does carry
// (the replication walker and the sealed-package validator) are stateless
// functions over bytes, which is exactly why they are safe to duplicate.
//
// `@hypercomb/core` is EXTERNAL — resolved through the import map, which the
// shim attaches before it loads this bundle. Its `@hypercomb/core` entry is
// unconditional (set before any OPFS access), so it resolves on the coldest
// possible boot.

import { hideHostPanel, showHostPanel } from './host-panel'
import { hideHostsDoor, showHostsDoor } from './hosts-door'
import { rootIsAsked } from '@hypercomb/runtime/root-ask'
import { hostDefaultEntry, hostEnterDesktop } from './default-entry'
import { hostStandsAlone, readHostView, showViewSwitch, viewAskedBy, writeHostView, type HostView } from './host-view'
import { installedPackageSig } from './replicate'
import { registerManagedPublish } from './managed-publish'
import { hostRootScreen } from './root-screen'

export type BootstrapContext = {
  /** Why the shim loaded us: 'cold' when nothing mounted, 'warm' otherwise.
   *  Present so this bundle can grow an update check without the shim having
   *  to learn what an update is. */
  reason?: 'cold' | 'warm'
  /** Cache the import map a newly taken root makes, so the restart replays it
   *  (the entry's import-map.ts). Handed in because it reads the Store, which
   *  this bundle reaches through IoC and never bundles. */
  cacheImportMap?: () => Promise<void>
  /** Load the visitor's own language before a screen this bundle draws ahead
   *  of the runtime (the root screen, the first visit's question). Handed in
   *  because the catalogs resolve through the entry's locales.ts. Absent from
   *  an older entry: the screens then speak English, as before. */
  words?: () => Promise<void>
}

export type Acquisition = {
  /** Put the add-a-domain card up. Idempotent. */
  prompt(): void
  /** Let an imported surface take over after its first pulse. The host keeps
   *  one word on the page, `hosts` (hosts-door.ts): the way back to where what
   *  runs here is managed. */
  dismiss(): void
  /** THE ROOT SCREEN (root-screen.ts): resolves at once unless the console or
   *  the address asked for it. Awaited before the console is shown and before
   *  any package code loads. Optional: a pin from before 2026-12 has none. */
  rootScreen?(): Promise<void>
  /** THE HOST'S DEFAULT PACKAGE FOR THIS DEVICE (default-entry.ts): on a first
   *  visit, `mobile` on a phone and `desktop` otherwise, when this domain
   *  offers one under that name. Started after the console is shown and never
   *  awaited: the front page stands while the package arrives, and the page
   *  starts again on it. Optional: a pin from before 2026-12 has none. */
  defaultEntry?(): Promise<void>
  /** THE HOST'S OWN VIEW (host-view.ts): true when this browser chose `mobile`,
   *  the host and its community with no package. main.ts then stops before the
   *  first dependency: the front page is the whole page. Awaited after the
   *  console is shown. Optional: a pin from before 2026-12-05 has none. */
  standsAlone?(): Promise<boolean>
}

/**
 * The bundle's entry point. Called once per boot, immediately after the shim
 * verifies these bytes against the pin.
 *
 * It deliberately does NOT install anything on its own. Acquisition is
 * consumer-requested by doctrine (install-by-replication.md: "The consumer
 * asks; the icon is the answer; the human decides"), so the only thing that
 * ever writes to the heap is a person clicking a package.
 *
 * ONE EXCEPTION, the owner's and opt-in per host (jwize, 2026-12-02: "mobile
 * is the default for mobile and desktop for desktop"): a domain that offers a
 * package named `mobile` or `desktop` has set its entrance, and a first visit
 * enters the one for its device (default-entry.ts). A host that names neither
 * installs nothing on its own, as before.
 */
export const boot = (context: BootstrapContext = {}): Acquisition => {
  // A MANAGED SITE DOOR publishes one root with its own listed key
  // (managed-publish.ts). Lent here, before the first pulse, so the bees that
  // draw the card find it; it lives in this bundle because the key, the invite
  // and the index signing do — main.js carries no signer at all.
  registerManagedPublish()
  // Whether the root screen was asked for is read BEFORE the screen spends the question.
  let rootAsked = false
  // The view this browser chose, read once per boot (host-view.ts).
  let chosen: Promise<HostView | null> | null = null
  const view = (): Promise<HostView | null> => (chosen ??= readHostView())
  // A press on the switch: keep the choice, and start the page again in that view.
  const press = (next: HostView): void => {
    void writeHostView(next).then(() => {
      if (next === 'mobile') location.reload()
      else void hostEnterDesktop(context.cacheImportMap, context.words)
    })
  }
  // On the host's own page the view in effect is mobile; over a running package it is desktop.
  const offerSwitch = async (current: HostView): Promise<void> => {
    if (current === 'desktop' || installedPackageSig() || await view()) showViewSwitch(current, press)
  }
  return {
    // The console and the door are the same place: only one of them is up.
    prompt: () => { hideHostsDoor(); showHostPanel(); void offerSwitch('mobile') },
    dismiss: () => { hideHostPanel(); showHostsDoor(); void offerSwitch('desktop') },
    rootScreen: async () => {
      // `?root=mobile` (the `root mobile` word) is the switch's press from the address: no screen, no package.
      if (viewAskedBy(location.search) === 'mobile') {
        await writeHostView('mobile')
        chosen = Promise.resolve('mobile')
        history.replaceState(history.state, '', location.pathname + location.hash)
        return
      }
      rootAsked = rootIsAsked()
      await hostRootScreen(context.cacheImportMap, context.words)
    },
    defaultEntry: async () => {
      await hostDefaultEntry(rootAsked, await view(), () => { chosen = Promise.resolve('mobile'); showViewSwitch('mobile', press) }, context.cacheImportMap, context.words)
    },
    standsAlone: async () => hostStandsAlone(await view()),
  }
}

export { acquire, installPackage, installedPackageSig, listHostPackages } from './replicate'
export { addHostZone, hostZone, listHostZones, removeHostZone } from './hosts'
