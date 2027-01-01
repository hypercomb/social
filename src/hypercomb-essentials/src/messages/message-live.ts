// messages/message-live.ts
//
// WHAT MESSAGES ARE READ AND WRITTEN WITH IN A HIVE: its store, its host
// service, its key, and the hosts it follows. The one file here that knows
// IoC; message-post.ts is handed what this gives.
//
// The key never leaves the signer: it opens what was sealed to it, and is
// asked for nothing else. Nothing registers here.

import { get } from '@hypercomb/core'
import { contentZones } from '../pools/content-gather.js'
import { liveOfferedPublishDeps, liveOfferedReadIo } from '../pools/offered-pool.js'
import { sourcesStore } from '../pools/pool-sources.js'
import { ANCHOR_BINDING_IOC_KEY, type AnchorBinding } from '../sharing/anchor-binding.js'
import { isPublishedVisitorShell } from '../sharing/behavior-enablement.js'
import { changeHiveRoots, fetchHiveIndex } from '../sharing/hive-pointer.js'
import { listedKeys } from '../sharing/key-list.client.js'
import { isPublishNode, zoneDoor } from '../sharing/zone-door.js'
import { MESSAGE_KEPT_MEANING, MESSAGE_LIMITS, keptBytes, keptOf } from './message-document.js'
import type { PostIo } from './message-post.js'

const SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'
type Signer = {
  getPublicKeyHex?(): Promise<string | null>
  nip44Decrypt?(peer: string, payload: string): Promise<string | null>
}

const signer = (): Signer | undefined => { try { return get<Signer>(SIGNER_KEY) } catch { return undefined } }

/** A shell that only reads: a published page's visitor, or a hive opened read-only. Messages are nobody's business there. */
export const messagesClosed = (): boolean => {
  try { return isPublishedVisitorShell() || (globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__ === true } catch { return true }
}

/** A device let in by an invite names no host of its own: its owner's is where the list that names it was held. */
const letIn = async (): Promise<{ host: string; pubkey: string } | null> => {
  let binding: AnchorBinding | undefined
  try { binding = get<AnchorBinding>(ANCHOR_BINDING_IOC_KEY) } catch { return null }
  await binding?.ready?.()
  const pubkey = binding?.anchor?.() ?? '', host = zoneDoor(binding?.sources?.()[0] ?? '')
  return host && pubkey ? { host, pubkey } : null
}

const exact = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer

export function livePostIo(): PostIo {
  const offers = liveOfferedReadIo()
  const deps = (): NonNullable<ReturnType<typeof liveOfferedPublishDeps>> => {
    const live = liveOfferedPublishDeps()
    if (!live) throw new Error('the hive is not ready')
    return live
  }
  return {
    offers,
    own: async () => {
      if (messagesClosed()) return null
      const own = await offers.own() ?? await letIn()
      const device = own && isPublishNode(own.host) ? await signer()?.getPublicKeyHex?.() : null
      return own && device ? { host: own.host, key: own.pubkey, device: device.toLowerCase() } : null
    },
    // As kept, never as the domain shelf last said them: a host followed a moment ago is one of them.
    zones: () => contentZones({ announced: () => null }),
    index: async (host, key, fresh) => {
      const read = await fetchHiveIndex(host, key, undefined, { fresh })
      return read.ok ? { state: 'held', roots: read.manifest.roots } : { state: read.reason === 'http' && read.status === 404 ? 'none' : 'unread' }
    },
    atom: (host, sig) => offers.atom(host, sig, MESSAGE_LIMITS.bytes),
    keep: bytes => deps().put(bytes),
    held: async sig => {
      const blob = await get<{ getResourceLocal?(sig: string): Promise<Blob | null> }>('@hypercomb.social/Store')?.getResourceLocal?.(sig)
      return blob ? new Uint8Array(await blob.arrayBuffer()) : null
    },
    publish: (host, sigs, loose) => {
      const live = deps()
      return live.publish(host, sigs, async sig => loose?.get(sig) ?? await live.bytesOf(sig))
    },
    change: (host, change) => changeHiveRoots(host, change),
    open: async (peer, payload) => await signer()?.nip44Decrypt?.(peer, payload) ?? null,
    devices: (host, key) => listedKeys(host, key),
    load: async () => {
      const store = sourcesStore()
      if (!store?.openPool || !store.getPoolDoc) return 'unread'
      await store.initialize?.()
      const pool = await store.openPool(MESSAGE_KEPT_MEANING)
      const bytes = pool ? await store.getPoolDoc(pool) : null
      return bytes ? keptOf(new Uint8Array(bytes)) ?? 'unread' : null
    },
    save: async kept => {
      const store = sourcesStore()
      const pool = await store?.getPool?.(MESSAGE_KEPT_MEANING)
      return !!pool && !!await store?.putPoolDoc?.(pool, exact(keptBytes(kept)), undefined, { keep: 'current' })
    },
    now: () => Date.now(),
  }
}
