// hypercomb-runtime/src/root-history.ts
//
// REMOVING AN INSTALL FROM THE ROOT SCREEN'S HISTORY (jwize, 2026-12-01:
// "remove installs from the install history as well").
//
// The root screen (root-screen.ts) lists two things this device itself keeps:
//
//   RAN HERE BEFORE   the activation record's `previous` (acquire.ts). It is a
//                     hint for a list and nothing else, so removing a line
//                     rewrites that list. A history row is a local forget by
//                     design (jwize, 2026-10-15: "the history is for just not
//                     wanting something on your machine").
//   SAVED IN THIS     members of this hive's `host:packages` pool. The pool is
//   HIVE              APPEND-ONLY (host-pool.ts: a member deleted from the
//                     middle breaks the head), so a saved package is PUT AWAY
//                     instead: it leaves the list, it is named here, and the
//                     screen offers to put it back. Hide first
//                     (documentation/hide-first-delete-second.md); nothing on
//                     the screen deletes one.
//
// Either way no byte leaves the device and nothing about what runs changes: a
// removed root that is held here is still taken by its signature (the HELD
// door). The list of what was put away is the SHELL's, in browser storage
// beside the other install records, because the screen it serves stands before
// any package code loads — the package's own delete area is not there yet.
// It is a list of what not to SHOW. It decides nothing about what may be taken.

import { forgetPreviousRoot } from './acquire.js'

/** The saved packages put away from the root screen's list, newest first. */
export const ROOT_PUT_AWAY_KEY = 'hc:root:put-away'

const SIG_RE = /^[a-f0-9]{64}$/
/** A list nobody prunes by hand stays small. */
const KEPT = 200

/** What was put away, newest first. A damaged record is an empty one. */
export const putAwayRoots = (): string[] => {
  try {
    const listed = JSON.parse(localStorage.getItem(ROOT_PUT_AWAY_KEY) ?? '[]') as unknown
    return Array.isArray(listed)
      ? [...new Set(listed.filter((sig): sig is string => typeof sig === 'string' && SIG_RE.test(sig)))].slice(0, KEPT)
      : []
  } catch { return [] }
}

const keep = (sigs: readonly string[]): void => {
  try {
    if (sigs.length) localStorage.setItem(ROOT_PUT_AWAY_KEY, JSON.stringify(sigs.slice(0, KEPT)))
    else localStorage.removeItem(ROOT_PUT_AWAY_KEY)
  } catch { /* storage refused: the line shows again on the next read */ }
}

/**
 * Take one install off the root screen's list. It stops being a root that ran
 * here before; when it is also a package saved in this hive (`saved`), it is
 * put away as well, so the pool member no longer lists. Nothing else moves.
 */
export const removeFromHistory = (sig: string, saved: boolean): void => {
  const asked = String(sig ?? '').trim().toLowerCase()
  if (!SIG_RE.test(asked)) return
  forgetPreviousRoot(asked)
  if (saved) keep([asked, ...putAwayRoots().filter(other => other !== asked)])
}

/** Put a saved package back in the list. */
export const putBackRoot = (sig: string): void => {
  const asked = String(sig ?? '').trim().toLowerCase()
  keep(putAwayRoots().filter(other => other !== asked))
}

/**
 * A ROOT TAKEN AGAIN IS WANTED AGAIN. Removing a line forgets that the root ran
 * here, and the root that runs cannot be removed — so a put-away root that now
 * runs, or ran here since, was taken by its signature after it was put away.
 * That is the participant choosing it: it goes back in the list, instead of
 * standing in the list and under "removed" at once. `active` is what runs now
 * and the roots that ran here before it.
 */
export const putBackTaken = (active: readonly (string | null | undefined)[]): void => {
  const away = putAwayRoots()
  const kept = away.filter(sig => !active.includes(sig))
  if (kept.length !== away.length) keep(kept)
}
