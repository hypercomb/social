import { SignatureService } from '@hypercomb/core'
import { ParticipantDocument } from '../../../preferences/participant-document.js'
import { contentZones } from '../../../pools/content-gather.js'
import {
  editOfferedPool, freshOfferedHead, liveOfferedPublishDeps, liveOfferedReadIo, offeredPublisher, readOfferedPools,
  type OfferedPublishDeps, type OfferedReadIo,
} from '../../../pools/offered-pool.js'
import { readStamp, type Stamp } from '../rooms/stamp-format.js'

export const PATCH_POOL = 'solomon:patch'
const SIG = /^[a-f0-9]{64}$/
const LIMIT = 65536
const MAX_LOCAL = 128
export interface Publisher { host: string; pubkey: string }
export interface Contribution extends Publisher {
  id: string
  stamp: Stamp | null
  // Keep signatures even across a lost acknowledgement. A later edit or
  // withdrawal supersedes both the last confirmed and attempted versions.
  prior: string[]
  pending: boolean
}
export interface CommunityPatch extends Publisher { stamp: Stamp; sig: string }
interface PatchDeps {
  io: Required<OfferedReadIo>
  activate?: () => Promise<Publisher | null>
  zones: () => Promise<readonly string[]>
  publisher: () => OfferedPublishDeps | null
  head: typeof freshOfferedHead
}
type Journal = Pick<ParticipantDocument<Contribution[]>, 'hydrated' | 'value' | 'write'>
const same = (a: Publisher, b: Publisher | null) => a.host === b?.host && a.pubkey === b.pubkey
const encode = (stamp: Stamp) => new TextEncoder().encode(JSON.stringify(stamp))
const validate = (stamp: unknown) => readStamp(JSON.stringify(stamp) ?? '')

export function readContributions(raw: unknown): Contribution[] | null {
  if (!Array.isArray(raw) || raw.length > MAX_LOCAL) return null
  const clean: Contribution[] = []
  for (const row of raw) {
    if (!row || typeof row.id !== 'string' || !/^[a-f0-9-]{36}$/.test(row.id)
      || clean.some(c => c.id === row.id) || typeof row.host !== 'string' || !row.host
      || typeof row.pubkey !== 'string' || !SIG.test(row.pubkey) || typeof row.pending !== 'boolean'
      || !Array.isArray(row.prior) || !row.prior.every((sig: unknown) => typeof sig === 'string' && SIG.test(sig))) return null
    const stamp = row.stamp === null ? null : validate(row.stamp)
    if (!stamp && (row.stamp !== null || !row.pending)) return null
    clean.push({ id: row.id, host: row.host, pubkey: row.pubkey, prior: row.prior, pending: row.pending, stamp })
  }
  return clean
}

/** Only deliberately shared rectangles enter this journal. Never enumerate
 * creations or draft data to decide what belongs in a public pool. */
export class PatchExchange extends EventTarget {
  #timer?: ReturnType<typeof setTimeout>
  #running?: Promise<void>
  #delay = 4000
  status = ''
  constructor(private readonly journal: Journal, private readonly deps: PatchDeps) { super() }

  async owner(activate = false): Promise<Publisher | null> {
    if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__) return null
    try {
      return await (activate && this.deps.activate ? this.deps.activate() : this.deps.io.own())
    } catch { return null }
  }

  mine(owner: Publisher): Contribution[] { return this.journal.value.filter(row => same(row, owner)) }
  get ready(): boolean { return this.journal.hydrated }

  async browse(): Promise<CommunityPatch[]> {
    const zones = await this.deps.zones()
    // Private drafts and unlisted submissions belong only in the designer.
    const members = await readOfferedPools(zones, PATCH_POOL, {
      io: { ...this.deps.io, own: async () => null }, maxMemberBytes: LIMIT,
    })
    const patches: CommunityPatch[] = []
    for (const { bytes, host, pubkey, sig } of members) {
      try {
        const stamp = readStamp(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
        if (stamp) patches.push({ stamp, host, pubkey, sig })
      } catch { /* one invalid encoding never hides the other builders */ }
      if (patches.length === 256) break
    }
    return patches
  }

  #say(message: string): void {
    this.status = message
    this.dispatchEvent(new Event('change'))
  }

  /** Repeated edits to one selection collapse into its latest snapshot. */
  queue(owner: Publisher, value: Stamp | null, id: string = crypto.randomUUID()): string {
    if (!this.ready) throw new Error('Waiting for your hive store.')
    if ((globalThis as { __HC_READONLY__?: boolean }).__HC_READONLY__) throw new Error('Visitors cannot publish.')
    const stamp = value === null ? null : validate(value)
    if (value !== null && !stamp) throw new Error('This selection cannot be shared.')
    const rows = this.journal.value
    const old = rows.find(r => r.id === id)
    if (old && !same(old, owner)) throw new Error('This area belongs to another publisher.')
    if (!old && !stamp) return id
    if (!old && rows.length >= MAX_LOCAL) throw new Error('Withdraw a patch before adding another.')
    if (old && JSON.stringify(old.stamp) === JSON.stringify(stamp)) return id
    const row: Contribution = { id, host: owner.host, pubkey: owner.pubkey, prior: old?.prior ?? [], stamp, pending: true }
    this.journal.write([...rows.filter(r => r.id !== id), row])
    this.#say(stamp ? 'Queued for the hive' : 'Withdrawal queued')
    this.schedule(700)
    return id
  }

  schedule(ms = 0): void {
    clearTimeout(this.#timer)
    if (this.journal.value.some(row => row.pending)) this.#timer = setTimeout(() => void this.flush(), ms)
  }

  flush(): Promise<void> {
    clearTimeout(this.#timer)
    if (this.#running) return this.#running
    this.#running = this.#send().catch((error: unknown) => {
      this.#say((error instanceof Error ? error.message : 'Publishing failed.') + ' Changes queued.')
      this.schedule(this.#delay)
      this.#delay = Math.min(120000, this.#delay * 2)
    }).finally(() => { this.#running = undefined })
    return this.#running
  }

  async #send(): Promise<void> {
    const owner = await this.owner()
    if (!owner) throw new Error('Connect your publishing identity and home domain.')
    const pending = this.mine(owner).filter(r => r.pending)
    if (!pending.length) {
      if (this.journal.value.some(r => r.pending)) throw new Error('Waiting for the original publishing account and domain.')
      return
    }
    const deps = this.deps.publisher()
    if (!deps) throw new Error('Host sync is unavailable.')
    this.#say('Publishing to ' + owner.host)
    const sending = new Map<string, { row: Contribution; sig: string | null }>()
    for (const row of pending) {
      let sig: string | null = null
      if (row.stamp) {
        const bytes = encode(row.stamp)
        sig = await SignatureService.sign(bytes.slice().buffer as ArrayBuffer)
        if (await deps.put(bytes) !== sig) throw new Error('The patch could not be verified locally.')
      }
      sending.set(row.id, { row, sig })
    }
    // A stroke that arrived during the local writes supersedes this batch.
    if (pending.some(row => !this.journal.value.includes(row))) { this.schedule(700); return }
    const attempted = this.journal.value.map(row => {
      const sig = sending.get(row.id)?.sig
      return sig && !row.prior.includes(sig) ? { ...row, prior: [...row.prior, sig] } : row
    })
    this.journal.write(attempted)
    const head = async () => {
      const sig = await this.deps.head(owner.host, owner.pubkey, PATCH_POOL)
      if (!same(owner, await this.owner())) throw new Error('Publisher changed.')
      return sig
    }
    const keep = new Set(this.mine(owner).filter(r => !r.pending).flatMap(r => r.prior))
    const remove = pending.flatMap(r => r.prior).filter(sig => !keep.has(sig))
    const add = [...sending.values()].flatMap(r => r.sig ? [r.sig] : [])
    const result = await editOfferedPool(owner.host, PATCH_POOL, remove, add, head, deps, this.deps.io)
    if (!result.ok) throw new Error(result.reason)
    if (add.length) {
      // An upload grant alone can write an index without a public listing.
      // Read back as a visitor, never using the reader's own-key fallback.
      const io = this.deps.io
      const onlyMe = (key: string) => key.toLowerCase() === owner.pubkey
      const visible = await readOfferedPools([owner.host], PATCH_POOL, {
        maxMemberBytes: LIMIT,
        io: {
          ...io, own: async () => null,
          keysOf: async host => (await io.keysOf(host)).filter(onlyMe),
          offerersOf: async (host, meaning) => (await io.offerersOf(host, meaning)).filter(onlyMe),
        },
      })
      const found = new Set(visible.map(row => row.sig))
      if (add.some(sig => !found.has(sig))) {
        throw new Error('Uploaded but not visible yet. Check publishing access on ' + owner.host + '.')
      }
    }
    // Do not acknowledge newer drafts when an earlier upload completes.
    const next: Contribution[] = []
    for (const row of this.journal.value) {
      const sent = sending.get(row.id)
      if (!sent || !attempted.includes(row)) next.push(row)
      else if (sent.sig) next.push({ ...row, prior: [sent.sig], pending: false })
    }
    this.journal.write(next)
    this.#delay = 4000
    this.#say(add.length ? 'Published on ' + owner.host : 'Withdrawn from ' + owner.host)
    this.schedule(700)
  }
}

let live: PatchExchange | undefined
export function patchExchange(deps?: PatchDeps): PatchExchange {
  if (live) return live
  const journal = new ParticipantDocument<Contribution[]>({
    meaning: 'solomon:levels', subKey: 'community-patches', keep: 'current', empty: [], parse: readContributions,
  })
  const exchange = live = new PatchExchange(journal, deps ?? {
    io: liveOfferedReadIo(), activate: () => offeredPublisher(false), publisher: liveOfferedPublishDeps, head: freshOfferedHead, zones: contentZones,
  })
  journal.addEventListener('hydrated', () => {
    exchange.dispatchEvent(new Event('change'))
    exchange.schedule()
  })
  window.addEventListener('online', () => exchange.schedule())
  return exchange
}
