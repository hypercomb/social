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
// door).
//
// WHERE THE LIST IS KEPT. What was put away is the participant's own choice
// and nothing rebuilds it, so it is a document in a pool of meaning,
// `root:put-away`, written through the Store like every other durable record
// (never a browser key). It is read by the SHELL, because the screen it serves
// stands before any package code loads — the package's own delete area is not
// there yet. It is a list of what not to SHOW. It decides nothing about what
// may be taken.

import { forgetPreviousRoot } from './acquire.js'

/** The pool of meaning holding the saved packages put away from the root screen's list. */
export const ROOT_PUT_AWAY_POOL = 'root:put-away'

const SIG_RE = /^[a-f0-9]{64}$/
/** A list nobody prunes by hand stays small. */
const KEPT = 200

type PoolStore = {
  initialize?: () => Promise<void>
  /** Open without minting: a read never creates the pool. */
  openPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPool?: (meaning: string) => Promise<FileSystemDirectoryHandle | null>
  getPoolDoc?: (pool: FileSystemDirectoryHandle | undefined, subKey?: string) => Promise<ArrayBuffer | null>
  putPoolDoc?: (pool: FileSystemDirectoryHandle, bytes: ArrayBuffer, subKey?: string, options?: { keep?: 'versions' | 'current' }) => Promise<string | null>
}

const store = async (): Promise<PoolStore | undefined> => {
  const found = (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as PoolStore | undefined
  await found?.initialize?.()
  return found
}

/** What was put away, newest first. No pool, or a damaged document, is an empty list. */
export const putAwayRoots = async (): Promise<string[]> => {
  try {
    const held = await store()
    const pool = await held?.openPool?.(ROOT_PUT_AWAY_POOL)
    const bytes = pool ? await held?.getPoolDoc?.(pool) : null
    if (!bytes) return []
    const listed = (JSON.parse(new TextDecoder().decode(bytes)) as { roots?: unknown } | null)?.roots
    return Array.isArray(listed)
      ? [...new Set(listed.filter((sig): sig is string => typeof sig === 'string' && SIG_RE.test(sig)))].slice(0, KEPT)
      : []
  } catch { return [] }
}

/** Write the list. `byHand`: a press of the participant's keeps the versions before it. */
const keep = async (sigs: readonly string[], byHand: boolean): Promise<void> => {
  try {
    const held = await store()
    const pool = await held?.getPool?.(ROOT_PUT_AWAY_POOL)
    if (!pool || !held?.putPoolDoc) return
    const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, roots: sigs.slice(0, KEPT) }))
    await held.putPoolDoc(pool, bytes.buffer as ArrayBuffer, undefined, byHand ? undefined : { keep: 'current' })
  } catch { /* the store refused: the line shows again on the next read */ }
}

/**
 * Take one install off the root screen's list. It stops being a root that ran
 * here before; when it is also a package saved in this hive (`saved`), it is
 * put away as well, so the pool member no longer lists. Nothing else moves.
 */
export const removeFromHistory = async (sig: string, saved: boolean): Promise<void> => {
  const asked = String(sig ?? '').trim().toLowerCase()
  if (!SIG_RE.test(asked)) return
  forgetPreviousRoot(asked)
  if (saved) await keep([asked, ...(await putAwayRoots()).filter(other => other !== asked)], true)
}

/** Put a saved package back in the list. */
export const putBackRoot = async (sig: string): Promise<void> => {
  const asked = String(sig ?? '').trim().toLowerCase()
  const away = await putAwayRoots()
  if (away.includes(asked)) await keep(away.filter(other => other !== asked), true)
}

/**
 * A ROOT TAKEN AGAIN IS WANTED AGAIN. Removing a line forgets that the root ran
 * here, and the root that runs cannot be removed — so a put-away root that now
 * runs, or ran here since, was taken by its signature after it was put away.
 * That is the participant choosing it: it goes back in the list, instead of
 * standing in the list and under "removed" at once. `active` is what runs now
 * and the roots that ran here before it.
 */
export const putBackTaken = async (active: readonly (string | null | undefined)[]): Promise<void> => {
  const away = await putAwayRoots()
  const kept = away.filter(sig => !active.includes(sig))
  if (kept.length !== away.length) await keep(kept, false)
}
