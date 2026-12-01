// sharing/publish.queen.ts
//
// `/share` — open the Share window (the publish differential).
//
// Putting a creation on a domain (local, a subdomain, any domain) is SHARING;
// "publish" is kept for the final step only — a shared community tile
// becoming public to every visitor. The word was `stage` from 2026-11-16
// until jwize, 2026-12-01: "instead of stage Share … phase our staging".
//
// Branch-scoped sharing: what the world sees, what changed here, where a
// branch is shared, and the share/re-share/unpublish acts for that row.
// The durable host and package directory stays in `/hosts`; this surface only
// consumes its destinations.
//
//   share                   toggle the panel
//   share here              share the tile you stand on to the hosts it names
//   share on <domain>       switch that domain's door ON for the tile you stand
//                           on: it names the domain, then shares it (asking
//                           your consent, as `share here` does) — the tile's
//                           name becomes <name>.<domain>
//   share on <domain> as <label>
//                           the same, with its OWN ADDRESS said at the end:
//                           https://<label>.<domain>. The label is checked
//                           first, the consent names that address, and the
//                           address is set once the sharing lands (jwize,
//                           2026-10-25: "as should just be the modifier at
//                           the end")
//   share off <domain>      switch it OFF; the last door off withdraws the tile
//   share as <label> on <domain>
//                           give the tile its OWN ADDRESS on that domain —
//                           https://<label>.<domain> instead of <name>.<domain>
//                           (`@` is the domain itself: its front page). The
//                           tile must already be shared on that domain.
//                           The older spelling of the modifier above.
//   share history           say whether this branch shares its history or
//                           its head only (the default) — changes nothing
//   share history on        share its history too: a `publish:history`
//                           mark on the branch root, then a re-share so the
//                           host sees the new head
//   share history off       back to head only — the mark cleared, re-shared
//
// Every form but the bare word also takes a ROUTE first — `share
// /revolucion/lounge on hypercomb.com` — so a sentence can NAME the tile
// instead of standing on it: a session or a manager acts from wherever it
// is, and the tile is read once, never off a tab that may move meanwhile
// (host-gesture.ts). `share /route` alone is `share here` for that tile.
//
// `history` is a SUB-WORD here, never a behaviour of its own: the word is
// rawArgs, so `history` (a live word in commands/history.queen.ts) never runs
// from this line.
//
// `on`/`off`/`as` are the panel's per-domain switch and its own-address field
// said in words — the same marks and the same signed index, no second
// mechanism.

import { EffectBus, I18N_IOC_KEY, get, lineageKey, requestConfirm, type I18nProvider } from '@hypercomb/core'
import { clearPublicHistory, publicHistoryAt, writePublicHistory } from '../commands/publish-history.js'
import { hostCurrentBranch } from './host-gesture.js'
import { hostZone, hostsOfBranch, setBranchHosts } from './community-hosts.js'
import { setBranchAddress, setBranchDoors, unpublishBranch } from './publish-branch.js'
import { latestByLineageKey, listPublishRecords } from './publish-heads.js'
import { APEX_LABEL, foldDnsLabel, ownAddressRefusal } from './zone-door.js'

type LineageLike = { explorerSegments?: () => readonly string[] }

const say = (message: string, type: 'info' | 'warning' | 'success' = 'info'): void => {
  EffectBus.emit('activity:log', { message, icon: '⇪' })
  if (type !== 'info') EffectBus.emit('toast:show', { type, message })
}

const t = (key: string, fallback: string, params: Record<string, string> = {}): string => {
  const value = get<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
  return value && value !== key ? value : fallback.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? '')
}

/** An answer said in place — the activity line AND a toast, so a status
 *  question is answered where it was asked. */
const answer = (message: string, type: 'tip' | 'success' | 'warning'): void => {
  EffectBus.emit('activity:log', { message, icon: '⇪' })
  EffectBus.emit('toast:show', { type, message })
}

/** A route said first — `/a/b …` — as segments, with the rest of the line. */
const splitRoute = (text: string): { route: string[] | null; rest: string } => {
  if (!text.startsWith('/')) return { route: null, rest: text }
  const m = /^(\S+)\s*([\s\S]*)$/.exec(text)
  const route = (m?.[1] ?? '').split('/').map(s => s.trim()).filter(Boolean)
  return { route, rest: (m?.[2] ?? '').trim() }
}

export class PublishQueenBee {
  readonly command = 'share'
  /** `share` is an everyday word ("share a screen", "share a name"), and
   *  this one sends a branch out to hosts: it runs only as the first word of
   *  a line, never lit from prose (`stage` was rare enough not to need it). */
  readonly lineStart = true
  /** Everything after the word is kept verbatim: a route (`/a/b`), a domain
   *  and a label are exact, never prose for the reader to fold — the
   *  Tongue read `share /revolucion/lounge …` as `revolucion/lounge …`. */
  readonly rawArgs = true
  readonly description =
    'Show what your hive is serving right now, next to what has changed here since — one row per branch, with share, re-check and unpublish per row. `share here` shares the layer you stand on to its hosts; `share on <domain>` and `share off <domain>` switch one domain for it, and the tree answers at its own name, <name>.<domain> (when another tree holds that name you choose which answers); `share history` says whether it shares its history or its head only, and `share history on` / `share history off` switch that. Say a route first (`share /a/b on <domain>`) to name the tile instead of standing on it.'
  readonly descriptionKey = 'slash.share'
  readonly options = ['here', 'on <domain>', 'off <domain>', 'history [on|off]']
  readonly examples = [
    { input: '/share', result: 'Opens the Share window, or closes it if it is open: what your hive is serving now, beside what has changed here since' },
    { input: '/share /room-host on hypercomb.com', result: 'Switches hypercomb.com on for that tile and shares it there, asking your consent first; its address becomes room-host.hypercomb.com, whatever depth it sits at; if another tree already answers there you choose which one does' },
    { input: '/share /room-host off hypercomb.com', result: 'Switches that domain off for the tile; when the last domain goes off, the tile is withdrawn' },
  ]

  /** A machine may say only the history forms, and only once the participant
   *  grants it (`grant allow share`, at the destructive and network rungs).
   *  Opening a branch's history is outward and cannot be taken back, so that
   *  is its ceiling. Every other share form stays the participant's. */
  readonly machine = {
    forms: 'history | history on | history off | /<route> history [on|off]',
    example: '/share history',
    reach: 'destructive' as const,
    scope: 'network' as const,
    consequence: "history on serves this branch's earlier versions from its hosts; whatever is served may be copied and cannot be taken back",
    refuse: (args: string): string | undefined =>
      /^history(?:\s+(on|off))?$/i.test(splitRoute(String(args ?? '').trim()).rest)
        ? undefined
        : "only `share history [on|off]` is a machine's to say; every other share form is the participant's",
  }

  async invoke(args: string): Promise<void> {
    const { route, rest } = splitRoute(String(args ?? '').trim())
    const lower = rest.toLowerCase()
    // `share here` — share the layer you stand on to the hosts THIS layer
    // names (its host marks, else your standing host), with the `shared`
    // list riding along: the offering act. Joining offers what this served.
    // With a route and nothing else, the same act for that tile.
    if (lower === 'here' || (route && !rest)) { await hostCurrentBranch(route ?? undefined); return }
    const door = rest.match(/^(on|off)(?:\s+(\S+))?(?:\s+as(?:\s+(\S+))?)?$/i)
    if (door) {
      const label = /\sas(?:\s|$)/i.test(rest) ? (door[3] ?? '').toLowerCase() : null
      await this.#door(route, door[1].toLowerCase() === 'on', door[2] ?? '', label)
      return
    }
    const own = lower.match(/^as(?:\s+(\S+))?(?:\s+on(?:\s+(\S+))?)?$/)
    if (own) { await this.#address(route, own[1] ?? '', own[2] ?? ''); return }
    if (lower === 'history' || lower.startsWith('history ')) {
      const turn = lower.match(/^history(?:\s+(on|off))?$/)
      if (!turn) {
        answer(t('publish-history.usage', 'Say: share history, share history on, or share history off.'), 'warning')
        return
      }
      await this.#history(route, turn[1] === 'on' ? true : turn[1] === 'off' ? false : null)
      return
    }
    if (route) {
      say(`Say what to do with /${route.join('/')}: on <domain>, off <domain>, as <label> on <domain>, or history on|off.`, 'warning')
      return
    }
    EffectBus.emit('publish:view-toggle', {})
  }

  /** The tile a form acts on: the route it named, else where you stand. */
  #segments(route: readonly string[] | null): string[] {
    const segments = (route ?? (window.ioc.get<LineageLike>('@hypercomb.social/Lineage')?.explorerSegments?.()) ?? [])
      .map(s => String(s ?? '').trim()).filter(Boolean)
    if (segments.length === 0) {
      const message = route
        ? 'Say the tile as a route: share /a/b on <domain>.'
        : 'Go into the tile you want to share first — the hive root is not a branch.'
      say(message, 'warning')
      throw new Error(message)
    }
    return segments
  }

  async #door(route: readonly string[] | null, on: boolean, raw: string, label: string | null = null): Promise<void> {
    const segments = this.#segments(route)
    const fail = (message: string): never => { say(message, 'warning'); throw new Error(message) }
    const zone = hostZone(raw)
    if (!zone) fail(`Say the domain: share ${on ? 'on' : 'off'} <domain>, for example hypercomb.com.`)
    // The address is checked before anything is published, so a bad name
    // never leaves the tile published somewhere it did not ask for.
    if (label !== null) {
      if (!on) fail('An address goes with on: share on <domain> as <label>.')
      if (!label) fail(`Say the name: share /${segments.join('/')} on ${zone} as <label>, for example as meet-ups — "@" is the domain itself.`)
      const refusal = ownAddressRefusal(label)
      if (refusal === 'not-a-label') fail('An address name is letters, digits and hyphens, up to 63 characters, with no hyphen at either end.')
      if (refusal === 'reserved') fail('"content", "host" and names starting with "try-" belong to the host — choose another name.')
    }

    const name = segments[segments.length - 1]
    const named = await hostsOfBranch(segments)
    const next = on ? [...new Set([...named, zone])] : named.filter(z => z !== zone)

    if (on) {
      await setBranchHosts(segments, next)
      // Publishing reads the marks just written: the doors follow them. The
      // tile goes in as read above, never re-read from a tab that may move.
      const own = label ? { [zone]: label === APEX_LABEL ? zone : `${label}.${zone}` } : {}
      const published = await hostCurrentBranch(segments, own)
      if (published && label) await this.#address(segments, label, zone)
      // No label said: the address is the tree's own name, wherever it sits.
      else if (published) await this.#nameAddress(segments, zone)
      return
    }

    // A domain already gone from the marks may still open the branch: a branch
    // with no door entry opens everywhere, and a turn-off whose index write
    // failed has dropped the mark already. Off then closes the doors to the
    // marks that remain. With no mark left there is nothing to keep, and
    // withdrawing everywhere is not what "off one domain" says.
    if (!named.includes(zone) && named.length === 0) { say(`"${name}" was not on ${zone}`); return }
    if (named.includes(zone)) await setBranchHosts(segments, next)
    const published = (await latestByLineageKey()).has(lineageKey(segments))
    if (!published) { say(`"${name}" is no longer meant for ${zone}`); return }
    // The domain turned off is named as left: its mark is gone already, and
    // it may be the only door that holds the index.
    const result = next.length === 0 ? await unpublishBranch(segments, [zone]) : await setBranchDoors(segments, next, [zone])
    if (!result.ok) fail(`"${name}" could not be taken off ${zone} (${result.failure}).`)
    say(next.length === 0 ? `"${name}" is withdrawn — ${zone} was its last door` : `"${name}" is off ${zone}`, 'success')
  }

  /** THE TREE'S OWN NAME is its address: `<name>.<zone>`, at the root or any
   *  depth. Two trees can share a name and only one can answer there, so when
   *  another already holds the address the participant picks: keep that one
   *  (this tree stays published, at its path) or let this tree take it. A name
   *  that is not an address (no usable letters, reserved) leaves the host's
   *  own door for the tile as it was. */
  async #nameAddress(segments: readonly string[], zone: string): Promise<void> {
    const name = segments[segments.length - 1]
    const label = foldDnsLabel(name)
    if (!label || ownAddressRefusal(label)) return
    const path = `/${segments.join('/')}`
    const result = await setBranchAddress(segments, zone, label)
    if (result.ok) { say(`"${name}" answers at https://${result.host}/`, 'success'); return }
    if (result.failure !== 'taken') {
      say(`"${name}" is published, but ${label}.${zone} could not be set (${result.failure}${result.reason ? `: ${result.reason}` : ''}).`, 'warning')
      return
    }
    const other = (await listPublishRecords()).find(e => e.record.lineageKey === result.reason)
    const otherPath = other ? `/${other.record.segments.join('/')}` : 'another tree'
    const take = await requestConfirm({
      title: 'publish.pick.title',
      message: `${label}.${zone} is answered by ${otherPath}. Let ${path} answer there instead?`,
      confirmLabel: 'publish.pick.take',
      cancelLabel: 'publish.pick.keep',
    })
    if (!take) { say(`"${name}" is published; ${label}.${zone} stays with ${otherPath}.`, 'info'); return }
    const taken = await setBranchAddress(segments, zone, label, { replace: true })
    say(taken.ok ? `"${name}" now answers at https://${taken.host}/` : `${label}.${zone} could not move to "${name}" (${taken.failure}).`,
      taken.ok ? 'success' : 'warning')
  }

  /** PUBLIC HISTORY — `turn` null asks (never changes anything); true / false
   *  writes / clears the `publish:history` mark on the branch root and, when
   *  the branch is published, re-shares it the way `share here` does so
   *  the host sees the new head. An unpublished branch keeps the mark for the
   *  next time it is published. */
  async #history(route: readonly string[] | null, turn: boolean | null): Promise<void> {
    const segments = this.#segments(route)
    const name = segments[segments.length - 1]
    const isPublic = (await publicHistoryAt(segments)) === true
    const status = (): string => isPublic
      ? t('publish-history.status-public', '"{name}" shares its history — its earlier versions are public, not only its head.', { name })
      : t('publish-history.status-head', '"{name}" shares its head only — no record of its earlier versions.', { name })

    if (turn === null || turn === isPublic) { answer(status(), 'tip'); return }

    if (turn) await writePublicHistory(segments)
    else await clearPublicHistory(segments)

    const said = turn
      ? t('publish-history.on', 'History is now public for "{name}". Whatever is served while history is public may be copied or cached elsewhere — turning it off cannot take that back.', { name })
      : t('publish-history.off', '"{name}" now shares its head only.', { name })
    const published = (await latestByLineageKey()).has(lineageKey(segments))
    if (!published) {
      answer(`${said} ${t('publish-history.not-published', 'It is not shared yet — this takes effect the next time you share it.')}`, 'success')
      return
    }
    answer(said, 'success')
    // The mark changed the head: share it, as `share here` does, so the
    // host serves (or stops serving) the record from the new root.
    await hostCurrentBranch(segments)
  }

  /** OWN ADDRESS — `<label>.<zone>` for a tile already published on that
   *  zone's door (`@` = the zone itself). One signed index rewrite, the same
   *  the panel's own-address field makes; nothing is uploaded. */
  async #address(route: readonly string[] | null, label: string, raw: string): Promise<void> {
    const segments = this.#segments(route)
    const fail = (message: string): never => { say(message, 'warning'); throw new Error(message) }
    const path = `/${segments.join('/')}`
    if (!label) fail(`Say the name: share as <label> on <domain>, for example share ${path} as virtual-lounge on hypercomb.com — "@" is the domain itself.`)
    const zone = hostZone(raw)
    if (!zone) fail(`Say the domain: share as ${label} on <domain>, for example hypercomb.com.`)
    const refusal = ownAddressRefusal(label)
    if (refusal === 'not-a-label') fail('An address name is letters, digits and hyphens, up to 63 characters, with no hyphen at either end.')
    if (refusal === 'reserved') fail('"content", "host" and names starting with "try-" belong to the host — choose another name.')

    const name = segments[segments.length - 1]
    const named = await hostsOfBranch(segments)
    if (!named.includes(zone)) fail(`"${name}" is not on ${zone} — say: share ${path} on ${zone} first.`)
    const result = await setBranchAddress(segments, zone, label)
    if (result.ok) {
      say(label === APEX_LABEL
        ? `${zone} now opens on "${name}" — its host card is at host.${zone}`
        : `"${name}" answers at https://${result.host}/`, 'success')
      return
    }
    if (result.failure === 'not-published') fail(`"${name}" is not shared on ${zone} yet — say: share ${path} on ${zone} first.`)
    const address = label === APEX_LABEL ? zone : `${label}.${zone}`
    fail(`"${name}" could not take ${address} (${result.failure}${result.reason ? `: ${result.reason}` : ''}).`)
  }
}

const _publish = new PublishQueenBee()
window.ioc.register('@diamondcoreprocessor.com/PublishQueenBee', _publish)
