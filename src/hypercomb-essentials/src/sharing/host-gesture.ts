// sharing/host-gesture.ts
//
// Publish the CURRENT branch as a STATIC hive and mint its link.
//
// THERE IS NO `/host` BEHAVIOUR. Hosting infrastructure and publishing a
// branch are different things: a branch is published from its own line in
// Publish. This module keeps the one-call share-sheet GESTURE — consent,
// progress, the outcome toast, link delivery — because the phone
// share sheet still needs exactly one call that puts a branch into the world
// and hands back a link a cold stranger can open.
//
// The publisher side of static hive hosting: no swarm, no relay, no
// hc:mesh-public — the whole flow rides the HTTPS byte tier.
//
// THE SEQUENCE ITSELF LIVES IN `publish-branch.ts`. This module owns only the
// gesture: consent, progress notes, the outcome toast, and link delivery. The
// publish panel drives the same routine, so there is exactly one
// implementation of "put a branch into the world" and the two surfaces can
// never drift into publishing differently.
//
//   1. Consent — the operator confirms bytes go to the public content
//      endpoint and that their Nostr key will sign the uploads + index.
//   2..7 publishBranch(): mark public → seal (heal + retry) → stage + drain →
//      availability gate → index PUT behind the wipe guard → link bundle →
//      ledger record → confirmation round trip.

import { EffectBus, get, lineageKey, requestConfirm, I18N_IOC_KEY, type I18nProvider } from '@hypercomb/core'
import { hostsOfBranch } from './community-hosts.js'
import { deliverLink } from './deliver-link.js'
import { doorAddress, listPublishResults } from './publish-results.js'
import { publishBranch, type PublishProgress } from './publish-branch.js'
import { STAGE_SHARED } from './stage-succession.js'

const LINEAGE_KEY = '@hypercomb.social/Lineage'

/** How often the availability wait prints a progress note. The wait itself
 *  can run for minutes on a big first-time branch. */
const PROGRESS_NOTE_MS = 15_000

import { inWords } from '../commands/in-words.js'

interface LineageLike { explorerSegments?: () => readonly string[] }

/** `inWords` and not `i18n?.t(...) ?? fallback`: the bare fallback does not
 *  interpolate, so a hive with no provider registered said "Branch shared.
 *  {link}" with the link itself missing. Most fallbacks here are template
 *  literals and were never affected; four were plain strings and were.
 *  See commands/in-words.ts. */
const t = (i18n: I18nProvider | undefined, key: string, fallback: string, params?: Record<string, unknown>): string =>
  inWords(i18n, key, fallback, params)

const activity = (message: string, icon: string): void => {
  EffectBus.emit('activity:log', { message, icon })
}

const toast = (type: string, title: string, message: string): void => {
  EffectBus.emit('toast:show', { type, title, message })
}

/** WHERE IT GOES, said before the press (jwize, 2026-10-25: "the prompt should
 *  tell you where it is publishing to"). Per domain the branch names: the
 *  address the caller is about to give it (`share … as <label>`), else the
 *  one its last publish opened at, else the one the host gives it by rule. A
 *  domain with no address a reader could open is said as itself. Empty when
 *  the branch names none, or they cannot be read — the plain message is kept. */
const destinations = async (segments: readonly string[], own: Readonly<Record<string, string>>, i18n?: I18nProvider): Promise<{ labels: string[]; blocked: string[] }> => {
  try {
    const key = lineageKey(segments)
    const zones = [...new Set([...await hostsOfBranch(segments), ...Object.keys(own)])]
    const mine = (await listPublishResults()).filter(r => r.op === 'publish' && r.lineageKey === key).reverse()
    const bare = (address: string): string => address.replace(/^https?:\/\//, '').replace(/\/$/, '')
    // THE FIREWALL SAYS ITS STATE: a shell that runs the outgoing firewall
    // names its owned zones and which of them are paused. Each such domain is
    // said as open or blocked, because a blocked one cannot be reached by this
    // publish. A shell without the firewall says nothing.
    const wall = (window as { __hcFirewall?: { zones(): string[]; paused(): string[] } }).__hcFirewall
    // A blocked one is opened by the press itself (see hostCurrentBranch), and
    // the popup says so — the participant never has to leave it to unblock.
    const held = wall?.paused() ?? []
    const blocked = new Set<string>()
    const state = (zone: string): string => {
      const owned = wall?.zones().find(z => zone === z || zone.endsWith(`.${z}`))
      if (!owned) return ''
      if (held.includes(owned)) { blocked.add(owned); return ` (${t(i18n, 'host.confirm.domain-blocked', 'blocked — Share will open it')})` }
      return ` (${t(i18n, 'host.confirm.domain-open', 'open')})`
    }
    const labels = zones.map(zone => (bare(own[zone] || mine.find(r => r.zone === zone)?.address || doorAddress(zone, segments, key)) || zone) + state(zone))
    return { labels, blocked: [...blocked] }
  } catch { return { labels: [], blocked: [] } }
}

/** Publish a branch after the participant's consent. True when it published.
 *  `own` maps a domain to the address the caller will give the branch there
 *  right after (`share … on <domain> as <label>`), so the consent names it. */
export const hostCurrentBranch = async (at?: readonly string[], own: Readonly<Record<string, string>> = {}): Promise<boolean> => {
    const i18n = get(I18N_IOC_KEY) as I18nProvider | undefined
    const lineage = get<LineageLike>(LINEAGE_KEY)

    // THE TILE IS READ ONCE. A caller that already read it (`share on`)
    // passes it in: reading the tab again could publish whatever tile the tab
    // moved to meanwhile — measured 2026-10-15, two sessions sharing one tab.
    const segments = (at ?? lineage?.explorerSegments?.() ?? [])
      .map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) {
      // The whole hive root is not a branch — name the gesture precisely.
      toast('tip', t(i18n, 'host.title', 'Share branch'),
        t(i18n, 'host.not-branch', 'Navigate into the branch you want to share, then try again.'))
      return false
    }
    const name = segments[segments.length - 1] ?? ''

    // 1. Consent — names where the bytes go (the hosts named for the
    //    branch; there is no default host) and the signer, before anything.
    //    Said first, so whoever asked (a session, a manager) hears that the
    //    publish now waits on a person, and a decline is never silent.
    const path = `/${segments.join('/')}`
    const dest = await destinations(segments, own, i18n)
    const where = dest.labels.join(', ')
    activity(t(i18n, 'host.consent-waiting', `waiting for your consent to publish ${path}`, { path }), '○')
    const confirmed = await requestConfirm({
      title: 'host.confirm.title',
      message: where ? 'host.confirm.message-where' : 'host.confirm.message',
      messageParams: where ? { name, where } : { name },
      confirmLabel: 'host.confirm.allow',
      cancelLabel: 'host.confirm.deny',
    })
    if (!confirmed) {
      const declined = t(i18n, 'host.consent-declined', `Not published: ${path} was not allowed.`, { path })
      activity(declined, '○')
      toast('tip', t(i18n, 'host.title', 'Share branch'), declined)
      return false
    }

    // THE FIREWALL OPENS ON THE FLY: the participant was told, in the popup, that
    // pressing Publish opens a blocked destination. It stays open afterwards —
    // blocking it again is the hosts panel's switch.
    const wall = (window as { __hcFirewall?: { setPaused(zone: string, on: boolean): string[] } }).__hcFirewall
    for (const zone of dest.blocked) {
      wall?.setPaused(zone, false)
      activity(t(i18n, 'host.firewall-opened', `opened ${zone} in the firewall for this publish`, { zone }), '●')
    }

    let nextNote = 0
    const onProgress = (p: PublishProgress): void => {
      if (p.phase === 'queued') {
        activity(t(i18n, 'host.queued', 'waiting for another share to finish…'), '○')
        return
      }
      if (p.phase === 'staging') {
        activity(t(i18n, 'host.uploading', 'uploading branch to its hosts…'), '●')
        nextNote = Date.now() + PROGRESS_NOTE_MS
        return
      }
      if (p.phase !== 'waiting' || Date.now() < nextNote) return
      nextNote = Date.now() + PROGRESS_NOTE_MS
      activity(
        typeof p.pending === 'number'
          ? t(i18n, 'host.progress', `still uploading — ${p.pending} pending`, { pending: p.pending })
          : t(i18n, 'host.progress-quiet', 'still uploading…'),
        '○')
    }

    const result = await publishBranch(segments, { onProgress, stages: [STAGE_SHARED] })

    if (!result.ok) {
      switch (result.failure) {
        case 'services':
          toast('error', t(i18n, 'host.title', 'Share branch'), 'Core services are not ready yet.')
          return false
        case 'no-branch':
          toast('tip', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.not-branch', 'Navigate into the branch you want to share, then try again.'))
          return false
        case 'no-host':
          toast('tip', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.no-host',
              'Nowhere to put the bytes ({reason}) — add a host to this branch, or set one in the hosts panel, then share again. Nothing was shared.',
              { reason: result.reason ?? 'no node' }))
          return false
        case 'not-a-node':
          toast('tip', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'publish.failure.not-a-node', "{hosts} can't take uploads. A publish goes to a domain without a port — a tunnel's name is one — or to a host on this computer. Nothing was published.",
              { hosts: result.reason ?? '' }))
          return false
        case 'seal-failed':
          toast('error', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.seal-failed', 'The branch could not be sealed (a child is cold or unresolvable) — visit its tiles once, then try again.'))
          return false
        case 'no-signer':
          toast('error', t(i18n, 'host.title', 'Share branch'), 'No signing key available — the hive index must be signed.')
          return false
        case 'not-available': {
          // The node said no (TS-4): nothing is uploading, so "publish again
          // in a moment" would be a promise nobody keeps. Name it and its words.
          if (result.refused) {
            const node = result.refused.host || 'The host'
            const reason = result.refused.reason || result.refused.state || 'refused'
            toast('error', t(i18n, 'host.title', 'Share branch'),
              t(i18n, 'host.publish.refused', `${node} refused the upload (${reason}) — nothing was published`, { node, reason }))
            return false
          }
          toast('info', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.failed', 'The branch is still uploading — your hive index was NOT advanced, so no link points at missing bytes. Uploads retry on their own; share again in a moment.'))
          return false
        }
        case 'index-unsafe':
          // The refusal that protects every OTHER branch: rewriting the index
          // off a read we could not verify would drop the ones we cannot see.
          toast('error', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.index-unsafe',
              'Your hive index could not be read back ({reason}), so it was left untouched — the bytes are hosted; try again when the host answers.',
              { reason: result.reason ?? 'unreachable' }))
          return false
        case 'index-split':
          // Visitors read an index none of the publisher's hosts holds
          // (indexHome): writing beside it would split the index in two.
          toast('error', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.index-split',
              'Visitors at {hosts} read a copy of your hive index that none of your hosts holds, so nothing was shared and every other branch is untouched. Follow the host that serves {hosts}, then share again.',
              { hosts: result.reason ?? '' }))
          return false
        case 'index-failed':
          toast('error', t(i18n, 'host.title', 'Share branch'),
            t(i18n, 'host.index-failed', 'The bytes are hosted but the hive index update failed ({reason}) — try again to retry the index.', { reason: result.reason ?? 'unknown' }))
          return false
        default:
          toast('error', t(i18n, 'host.title', 'Share branch'), 'Could not create the link bundle resource.')
          return false
      }
    }

    // The availability gate above can run for minutes, so this lands far
    // outside the tap's activation — deliverLink descends sheet → clipboard →
    // fresh-tap offer, and on phones that offer is the path that actually
    // fires (mobile browsers refuse both sheet and clipboard this late).
    // The share link is WHERE THE CREATION LIVES — the domain's root path, or
    // its own address when it has one (zone-door.ts); the bundle link is the
    // fallback only when no domain took the publish.
    const shared = result.address || result.url
    const delivery = await deliverLink(shared, name)
    const linkText = delivery === 'shared'
      ? 'Link shared — anyone who opens it can preview, then adopt.'
      : delivery === 'copied'
        ? 'Link copied — anyone who opens it can preview, then adopt.'
        : shared
    const doneMsg = result.linkReceipted
      ? t(i18n, 'host.done', 'Branch shared. {link}', { link: linkText })
      : t(i18n, 'host.done-pending-link', 'Branch shared; the link itself is still uploading (retries automatically). {link}', { link: delivery === 'offered' ? shared : 'Link ready.' })
    toast(result.status === 'confirmed' ? 'success' : 'info',
      t(i18n, 'host.title', 'Share branch'),
      result.status === 'confirmed'
        ? doneMsg
        : t(i18n, 'host.done-unconfirmed',
          'Branch shared — its host has not served it back yet. Open /share to watch it go live. {link}',
          { link: linkText }))

    // Evidence of a past index wipe (or a publish from another device): our
    // own ledger names branches the live index does not carry. Reported, never
    // silently re-asserted — republishing them is the participant's call.
    if (result.missingFromIndex.length > 0) {
      toast('info', t(i18n, 'host.title', 'Share branch'),
        t(i18n, 'host.index-gaps',
          '{count} branch(es) you shared before are missing from your hive index — open /share to share them again.',
          { count: result.missingFromIndex.length }))
    }

    // A branch whose picture walk could not read a document (reach A6) is
    // named, never dropped: its picture is offered to no reader yet.
    if (result.pictureGap) {
      toast('info', t(i18n, 'host.title', 'Share branch'),
        t(i18n, 'publish.picture-gap',
          '{branch} was published without its picture entry — {count} of its documents are neither on this device nor on its hosts.',
          { branch: result.pictureGap.branch, count: result.pictureGap.unread.length }))
    }

    console.log(`[host] "${name}" sealed=${result.sealed.slice(0, 12)}… index=${result.host}/<sign('hive:indexes')>/${result.pubkey.slice(0, 12)}… link=${result.url} status=${result.status}`)
    return true
  }
