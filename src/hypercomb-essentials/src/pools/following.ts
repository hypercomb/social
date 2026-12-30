// pools/following.ts
//
// WHO THIS PARTICIPANT FOLLOWS, AND WHO FOLLOWS THEM (documentation/
// invite-links.md; jwize 2026-12-29: "the domain notification should happen
// silently" and "you can view the domains and remove them if you like").
//
// Whom they follow is the hosts they carry, the one list the host directory
// shows as well (sharing/community-hosts.ts). Nothing here keeps a second.
//
// Who follows them is known of those who answered an invite link with a host
// of their own: answering is following, and the domain has said that it is
// theirs. That is written down once, in `community:followers`, and it is also
// what keeps a removal: a host already written down is never followed again
// by itself, however often it answers.

import { zoneDoor } from '../sharing/zone-door.js'
import { addCommunityHost, hostZone, listCommunityHosts, removeCommunityHost } from '../sharing/community-hosts.js'
import { hostVouches, readInvite, replyWithHost, type ReplySigner, type SaidHost } from './waiting-host.js'

export const FOLLOWERS_POOL = 'community:followers'
/** How many are written down. Whoever holds a link may answer it, so there is an end to it. */
const FOLLOWERS_MAX = 200

interface PoolStore {
  getPool?(meaning: string): Promise<FileSystemDirectoryHandle | null>
  getPoolDoc?(pool: FileSystemDirectoryHandle): Promise<ArrayBuffer | null>
  putPoolDoc?(pool: FileSystemDirectoryHandle, bytes: ArrayBuffer): Promise<string | null>
}

const live = <T>(key: string): T | undefined => {
  try { return (globalThis as { ioc?: { get?: (key: string) => unknown } }).ioc?.get?.(key) as T | undefined } catch { return undefined }
}

/** The participant's own host; '' where they have none. */
export const ownHost = (): string => {
  const sync = live<{ publicHostDomain?(): string; ownHostDomain?(): string }>('@diamondcoreprocessor.com/HostSyncService')
  return zoneDoor(sync?.publicHostDomain?.() || sync?.ownHostDomain?.() || '')
}

const pool = async (): Promise<{ store: PoolStore; dir: FileSystemDirectoryHandle } | null> => {
  const store = live<PoolStore>('@hypercomb.social/Store')
  const dir = await store?.getPool?.(FOLLOWERS_POOL)
  return store && dir ? { store, dir } : null
}

/** The hosts written down as following this participant; null where that could not be read. */
async function readFollowers(): Promise<Set<string> | null> {
  try {
    const at = await pool()
    if (!at?.store.getPoolDoc) return null
    const bytes = await at.store.getPoolDoc(at.dir)
    const held = bytes ? (JSON.parse(new TextDecoder().decode(bytes)) as { hosts?: unknown }).hosts : []
    return new Set((Array.isArray(held) ? held : []).map(hostZone).filter(Boolean))
  } catch { return null }
}

async function keepFollower(host: string): Promise<boolean> {
  const held = await readFollowers(), at = await pool()
  if (!held || !at?.store.putPoolDoc) return false
  const bytes = new TextEncoder().encode(JSON.stringify({ hosts: [...held.add(host)].sort() }))
  return !!await at.store.putPoolDoc(at.dir, bytes.buffer as ArrayBuffer)
}

/** A name anybody can look up. Nothing on this computer or its own network is asked because a stranger wrote it. */
export const isPublicName = (host: string): boolean =>
  /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host) && !/\.(?:local|localhost|internal|intranet|lan|home|corp|private|arpa|test)$/.test(host)

/**
 * Somebody answered this participant's link with a host. Ask that domain
 * whether it is theirs, and follow it if so, without a word. `done`: the
 * answer has been dealt with, whichever way; false where the domain did not
 * say, and is worth asking another day. Never rejects.
 */
export async function welcomeHost(one: SaidHost, asks: (one: SaidHost) => ReturnType<typeof hostVouches> = hostVouches): Promise<boolean> {
  try {
    if (!isPublicName(one.host) || one.host === ownHost()) return true
    const known = await readFollowers()
    if (!known) return false
    if (known.has(one.host) || known.size >= FOLLOWERS_MAX) return true
    const says = await asks(one)
    if (says !== 'theirs') return says === 'not'
    // Written down first: one that is followed and not written down would come back after it is removed.
    return await keepFollower(one.host) && !!await addCommunityHost(one.host)
  } catch { return false }
}

export interface FollowedHost {
  readonly host: string
  /** This participant follows it. */
  readonly follows: boolean
  /** It follows this participant, as far as is known. */
  readonly followsBack: boolean
}

/** Every host on either side, by name. */
export async function readFollowing(): Promise<FollowedHost[]> {
  const own = ownHost()
  const follows = new Set(await listCommunityHosts()), back = await readFollowers() ?? new Set<string>()
  return [...new Set([...follows, ...back])].filter(host => host !== own).sort()
    .map(host => ({ host, follows: follows.has(host), followsBack: back.has(host) }))
}

/** Follow no more. What was already copied stays. */
export const unfollowHost = (host: string): Promise<boolean> => removeCommunityHost(host)

/** What following came to. An invite link is also answered with the participant's own domain: `sent`; `alone`, they have none; `failed`, it did not arrive. */
export interface Followed { readonly came: 'bad' | 'followed' | 'sent' | 'alone' | 'failed'; readonly host: string; readonly own: string }

/** Follow the domain somebody typed, or whoever gave the invite link they pasted. */
export async function followByText(typed: string): Promise<Followed> {
  const invite = readInvite(typed), own = ownHost()
  let host = ''
  try { host = await addCommunityHost(invite?.host ?? typed) } catch { /* said below */ }
  if (!host) return { came: 'bad', host, own }
  if (!invite) return { came: 'followed', host, own }
  const signer = live<ReplySigner>('@diamondcoreprocessor.com/NostrSigner')
  if (!own || !signer) return { came: 'alone', host, own }
  return { came: await replyWithHost(typed, own, signer) === 'sent' ? 'sent' : 'failed', host, own }
}
