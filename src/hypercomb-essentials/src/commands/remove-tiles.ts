// commands/remove-tiles.ts
//
// THE SHARED MUTATION CORE BEHIND /remove — the word and the tutorial's
// cleanup both take tiles off a page through it. A bee is never imported for
// a value (atomic-modules-plan.md), so it lives here, in a dependency both
// import.

import { EffectBus, normalizeCell } from '@hypercomb/core'
import { resolveCurrentLayer } from '../history/layer-placement.js'
import type { PlacementHistory } from '../history/layer-placement.js'

export type LineageLike = {
  domain?: () => string
  explorerSegments?: () => readonly string[]
}

export type HistoryServiceLike = {
  sign(l: LineageLike): Promise<string>
  currentLayerAt(locationSig: string): Promise<{ children?: readonly string[]; [k: string]: unknown } | null>
  getLayerBySig(sig: string): Promise<{ name?: string } | null>
}

export type LayerCommitterLike = {
  commitChildrenDeltas(
    segments: readonly string[],
    changes: { removes?: readonly { sig?: string; label?: string }[] },
  ): Promise<string>
}

/**
 * Sig-preserving drop of `targets` (canonical rendered names) from the layer
 * at `segments` — the shared mutation core behind /remove and the tutorial's
 * provenance-gated cleanup. NO confirmation of its own: callers own consent
 * (the queen passes the nested-children dialog via `opts.confirm`; the
 * tutorial only ever targets a tour-minted planner whose merkle sig is
 * verified unchanged). `quiet`: the caller says so itself, so the activity
 * log does not. Returns true when a commit actually ran.
 */
export async function removeTilesAt(
  segments: readonly string[],
  targets: readonly string[],
  opts: { quiet?: boolean; confirm?: (history: HistoryServiceLike, parent: { children?: readonly string[] }) => Promise<boolean> } = {},
): Promise<boolean> {
  if (targets.length === 0) return false

  const lineage = get('@hypercomb.social/Lineage') as LineageLike | undefined
  const history = get('@diamondcoreprocessor.com/HistoryService') as HistoryServiceLike | undefined
  const committer = get('@diamondcoreprocessor.com/LayerCommitter') as LayerCommitterLike | undefined
  if (!lineage || !history || !committer) return false

  // Resolve the parent layer ROBUSTLY. The bare currentLayerAt(sign(segments))
  // reads the location's OWN history bag, which is COLD/empty for any location
  // never committed into (its content lives as a child sig in its parent,
  // pool-addressed) or simply not yet warmed after a reload — so it returns
  // null even when the layer plainly renders, and the old `if (!parent) return`
  // made delete a silent no-op ("tile never disappears"). resolveCurrentLayer
  // walks the parent chain, then falls back to the cursor (the source the
  // renderer warms for the current location). Mirrors the clipboard worker's
  // #resolveParentLayer and the move drone's #resolveCurrentParent.
  const cursor = get('@diamondcoreprocessor.com/HistoryCursorService') as { currentLayerSig?: string } | undefined
  const parent = await resolveCurrentLayer(
    history as unknown as PlacementHistory,
    lineage.domain,
    segments,
    cursor?.currentLayerSig,
  )
  if (!parent) return false

  if (opts.confirm && !(await opts.confirm(history, parent))) return false

  // SIG-NATIVE drop: name the target sigs and nothing else. The list is never
  // rebuilt here — not from survivor NAMES (committer.update resolves a name
  // slot via latestMarkerSigFor on each survivor's own bag, which auto-mints an
  // empty {name} layer for a cold one and paints it as a no-image tile), and
  // not from survivor SIGS either: a whole list written from this read undid
  // any commit that landed at this page between the read and the write. A
  // removes delta applies to the page's head inside the commit queue, so
  // every sibling — cold, unread, or just added — rides through untouched.
  const childSigs = Array.isArray(parent.children) ? parent.children : []
  // /remove parses a display name to its canonical cell address (lowercase,
  // punctuation folded). Stored layer names can retain their display spelling,
  // so compare both sides in that same canonical form before dropping a sig.
  const targetSet = new Set(targets.map(normalizeCell))
  const removes: { sig: string; label: string }[] = []
  for (const sig of childSigs) {
    const child = await history.getLayerBySig(sig)
    // Remove only sigs we can positively identify as a target.
    if (child && typeof child.name === 'string' && targetSet.has(normalizeCell(child.name))) {
      removes.push({ sig: String(sig), label: child.name })
    }
  }

  // NOTHING MATCHED, NOTHING HAPPENED — and it must not say otherwise. The
  // commit would have been a no-op, and the receipt read "removed" for a name
  // this page never held (surface audit, false success).
  if (removes.length === 0) return false

  // Notify downstream UI subscribers (activity log, substrate, slot
  // machine, tile-overlay) BEFORE awaiting the commit so the visual
  // unmount runs immediately. LayerCommitter.update is O(siblings)
  // per ancestor depth and can take seconds with large layers; gating
  // the visual on it makes deletes feel broken.
  //
  // `viaUpdate: true` tells LayerCommitter's per-event commit listener
  // to skip queueing — the upcoming children delta IS the atomic commit
  // for this whole operation. Without the flag, N tiles
  // produce N history markers (one per event); with it, the whole
  // multi-delete collapses into a single marker.
  for (const name of targets) {
    EffectBus.emit('cell:removed', { cell: name, segments, viaUpdate: true, ...(opts.quiet ? { quiet: true } : {}) })
  }

  // Other slots (decorations, notes, properties) ride through — the delta
  // hydrates every slot from the head. A refused commit answers '' (it logs
  // "children deltas refused — no address resolvable"); that is a removal
  // that did not land.
  const landed = await committer.commitChildrenDeltas(segments, { removes })
  return typeof landed === 'string' ? landed !== '' : true
}
