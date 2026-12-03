// hypercomb-shim/src/bootstrap/hosts-door.ts
//
// HOSTS, THE WORD THE MINIMAL HOST KEEPS ON THE PAGE.
//
// jwize, 2026-12-01, of what a desktop runs at a host's own address: "it's just
// another operating system that we manage from hosts" · "add hosts as a primary
// install item" · "it should allow you to add a new operating system entrance
// signature root to allow the behaviors to be limited to that install. You
// should be able to follow other domains and use there packages as well. You
// should be able to select the items you want active and save a new root
// signature for the install that you can host on your machine."
//
// A root taken at this address runs alone, and the host console steps aside
// for it (main.ts). Everything that could have said `hosts` after that — the
// command line, the rail's launcher — is chrome of the Angular shell, which
// this host does not carry. So the host itself keeps the word on the page. It
// is one of the three words of the view switch (view-switch.ts: community, the
// package, hosts), which draws it; this file is what the word DOES.
//
// WHAT A PRESS DOES
//
//   • the package running here answers the hosts desk's door (`hosts:open`):
//     the DESK opens, on this page, with nothing reloaded. That is where an
//     install is composed — packages on and off, packages of the domains you
//     follow, what runs saved as a root of its own and sent to your host
//     (documentation/packages-window.md).
//   • nothing answers — a root with no desk in it, a package that did not
//     come up, or the front page, which stands before any package code: the
//     page starts again on the ROOT SCREEN (runtime root-screen.ts), where a
//     package is taken by its name, the one before is gone back to, or a root
//     is set by its signature. (Until 2026-12-03 this went to /hosts, the
//     front page; that is the switch's `community` now.)
//
// It is the host's, not the package's: a root that limits what runs to three
// behaviours still has it, and a package cannot take it away. It never stands
// on a managed site door, a published website or a sandbox door.

import { EffectBus, isSandboxDoor } from '@hypercomb/core'
import { rootScreenHref } from '@hypercomb/runtime/root-ask'
import { manageRecord } from './manage-record'

/** The host's own front page on a warm host (main.ts keeps the console up there): the switch's `community`. */
export const HOSTS_PATH = '/hosts'

/** The effect the hosts desk opens on (essentials sharing/hosts.drone.ts). */
const DESK_OPEN = 'hosts:open'
/** Does the package running here answer the hosts desk's door? */
export const deskAnswers = (): boolean => {
  try { return EffectBus.listens(DESK_OPEN) } catch { return false }
}

/** Where a press on the word goes — pure. */
export const doorLeadsTo = (answers: boolean): 'desk' | 'root' => answers ? 'desk' : 'root'

/** May the host's words stand on this page at all? Not on a managed site door (the
 *  owner's card and chat, which follows its publisher's package), not on a
 *  published website and not on a sandbox door (which writes nothing). */
export const doorStandsHere = (): boolean =>
  !manageRecord()
  && (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ !== true
  && !isSandboxDoor()

/** Open the hosts desk of the package running here. False when nothing answers. */
export const openHostsDesk = (): boolean => {
  if (!deskAnswers()) return false
  EffectBus.emit(DESK_OPEN, {})
  return true
}

/** A press on the word: the desk when the package answers, else the host's own
 *  root screen. `go` is the navigation and `href` this page's address, handed in
 *  so the choice can be tested. */
export const pressHostsDoor = (
  go: (path: string) => void = path => location.assign(path),
  href: string = location.href,
): 'desk' | 'root' => {
  if (doorLeadsTo(deskAnswers()) === 'desk' && openHostsDesk()) return 'desk'
  go(rootScreenHref(href))
  return 'root'
}
