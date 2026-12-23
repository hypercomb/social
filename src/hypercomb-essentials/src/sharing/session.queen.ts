// sharing/session.queen.ts
//
// `session` — an invitation to a meeting a domain hosts.
//
//   session <domain>                    an invitation for 8 people, good for 4 hours
//   session <domain> <people>           1 to 50 people
//   session <domain> <people> <hours>   1 to 24 hours
//
// The domain keeps the secret that makes an invitation; this hive only asks
// for one, in a request its own key signs (the worker's POST /session/invite).
// The domain answers a key it lists as a host of its meetings and nobody else.
// What comes back is the link, drawn here as a code for phones and one press
// from the clipboard.
//
// WHAT THIS WORD NEVER DOES:
//   - it never sends the key, only a signature that names this one request:
//     the address, POST, and the exact numbers asked for;
//   - it never follows the host to another address;
//   - it never hands on a link that is not `https://<that domain>/session#…`,
//     so a host cannot answer with a link to somewhere else;
//   - it draws the code itself from the link and never uses markup a host sent;
//   - it never writes the link to the console or the activity log: whoever
//     holds the link holds a place in the meeting.

import { EffectBus, get, I18N_IOC_KEY, SignatureService, type I18nProvider } from '@hypercomb/core'
import { fetchWithDeadline } from './bounded-fetch.js'
import { hostZone } from './community-hosts.js'
import { copyLink } from './deliver-link.js'
import { nip98Header } from './hive-pointer.js'
import { showRoomQr } from './room-qr.view.js'

const SIGNER_KEY = '@diamondcoreprocessor.com/NostrSigner'
/** What `session <domain>` asks for when no numbers are said. */
export const SESSION_PEOPLE = 8
export const SESSION_HOURS = 4
/** The door's own limits (blossom-worker `sessionInvite`). */
const PEOPLE_MAX = 50
const HOURS_MAX = 24
/** An answer is a link and three numbers; anything larger is not an answer. */
const ANSWER_MAX = 20_000
const LOOPBACK = /^(localhost|127(?:\.\d+){3})(:\d{1,5})?$/
/** A pass is dotted words of letters, digits, `-` and `_`, nothing else. */
const PASS = /^#[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+){2,5}$/

type SignerLike = { getPublicKeyHex?: () => Promise<string | null> } & Partial<Parameters<typeof nip98Header>[0]>

export type SessionInvitation =
  | { ok: true; link: string; people: number; expires: number }
  | { ok: false; reason: 'say' | 'no-signer' | 'refused' | 'unreachable' | 'not-an-invitation'; status?: number; said?: string }

const toast = (message: string, type = 'info'): void => { EffectBus.emit('toast:show', { type, message }) }
const t = (key: string, fallback: string, params: Record<string, string> = {}): string => {
  const value = get<I18nProvider>(I18N_IOC_KEY)?.t?.(key, params)
  return value && value !== key ? value : fallback.replace(/\{(\w+)\}/g, (_, name: string) => params[name] ?? '')
}

/** A whole number from 1 to `max`, or null. `8`, never `8.5`, `08x` or `1e2`. */
const count = (word: string | undefined, fallback: number, max: number): number | null => {
  if (word === undefined) return fallback
  if (!/^[1-9]\d?$/.test(word)) return null
  const n = Number(word)
  return n <= max ? n : null
}

/** The link a host answered with, only when it is an invitation ON that host. */
export const invitationOn = (origin: string, link: unknown): string | null => {
  if (typeof link !== 'string' || link.length > 600) return null
  let url: URL
  try { url = new URL(link) } catch { return null }
  if (url.origin !== origin || url.pathname !== '/session' || url.search || url.username || url.password) return null
  return PASS.test(url.hash) && url.href === link ? link : null
}

/** Ask `host` for one invitation. One signed POST; nothing is kept here. */
export async function askInvitation(host: string, people: number, hours: number, io: {
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  sign?: (url: string, body: string) => Promise<string | null>
} = {}): Promise<SessionInvitation> {
  const zone = hostZone(host)
  if (!zone || !Number.isInteger(people) || people < 1 || people > PEOPLE_MAX || !Number.isInteger(hours) || hours < 1 || hours > HOURS_MAX) {
    return { ok: false, reason: 'say' }
  }
  // A signed request travels in the clear only to this machine itself.
  const origin = `${LOOPBACK.test(zone) ? 'http' : 'https'}://${zone}`
  const url = `${origin}/session/invite`
  const body = JSON.stringify({ seats: people, hours })
  const sign = io.sign ?? (async (to: string, sent: string) => {
    const signer = get<SignerLike>(SIGNER_KEY)
    if (!signer?.signEvent) return null
    // The nonce keeps two requests made in one second apart: the door makes
    // one invitation per signed request.
    return nip98Header(signer as Parameters<typeof nip98Header>[0], to, 'POST',
      await SignatureService.sign(new TextEncoder().encode(sent).buffer as ArrayBuffer), [['nonce', crypto.randomUUID()]])
  })
  const auth = await sign(url, body)
  if (!auth) return { ok: false, reason: 'no-signer' }
  const doFetch = io.fetch ?? ((to, init) => fetchWithDeadline(to, init))
  let raw: string
  try {
    const res = await doFetch(url, {
      method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body,
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    })
    raw = (await res.text()).slice(0, ANSWER_MAX)
    if (!res.ok) return { ok: false, reason: 'refused', status: res.status, said: raw.slice(0, 200) }
  } catch (err) {
    return { ok: false, reason: 'unreachable', said: String((err as Error)?.message ?? err).slice(0, 200) }
  }
  let answer: { link?: unknown; expires?: unknown; seats?: unknown }
  try { answer = JSON.parse(raw) ?? {} } catch { return { ok: false, reason: 'not-an-invitation' } }
  const link = invitationOn(origin, answer.link)
  if (!link) return { ok: false, reason: 'not-an-invitation' }
  return { ok: true, link, people, expires: Number(answer.expires) || Date.now() + hours * 3_600_000 }
}

export class SessionQueenBee {
  readonly command = 'session'
  readonly description = 'Make an invitation to a meeting a domain hosts, signed by this hive, and show it as a code for phones'
  readonly descriptionKey = 'slash.session'
  readonly examples = [
    { input: '/session yourdomain.com', result: `Asks yourdomain.com for an invitation for ${SESSION_PEOPLE} people that lasts ${SESSION_HOURS} hours, and shows it as a code with the link one press from the clipboard` },
    { input: '/session yourdomain.com 20 2', result: 'An invitation for 20 people that lasts 2 hours' },
  ]
  readonly options = ['<domain>', '<domain> <people>', '<domain> <people> <hours>']

  async invoke(args: string): Promise<void> {
    const [domain = '', ...numbers] = args.trim().split(/\s+/).filter(Boolean)
    const host = hostZone(domain)
    const people = count(numbers[0], SESSION_PEOPLE, PEOPLE_MAX)
    const hours = count(numbers[1], SESSION_HOURS, HOURS_MAX)
    if (!host || people === null || hours === null || numbers.length > 2) {
      toast(t('session.say', 'Say session <domain> <people> <hours>, such as session yourdomain.com 8 4: 1 to 50 people, 1 to 24 hours.'), 'warning')
      return
    }
    const made = await askInvitation(host, people, hours)
    if (!made.ok) {
      if (made.reason === 'no-signer') {
        toast(t('session.nosigner', 'No signing key is unlocked here, so {host} cannot be asked. An invitation is signed by a key {host} lists as a host of its meetings.', { host }), 'warning')
      } else if (made.reason === 'refused') {
        // The key is said: it is what the domain's operator lists to let this hive invite.
        const key = String(await get<SignerLike>(SIGNER_KEY)?.getPublicKeyHex?.().catch(() => null) ?? '')
        toast(t('session.refused', '{host} made no invitation for the key {key} ({status}): {reason}', { host, status: String(made.status ?? ''), reason: made.said ?? '', key }), 'warning')
      } else if (made.reason === 'unreachable') {
        toast(t('session.unreachable', '{host} did not answer: {reason}', { host, reason: made.said ?? '' }), 'warning')
      } else {
        toast(t('session.notinvitation', '{host} answered with something that is not an invitation to {host}, so nothing was shown or copied.', { host }), 'warning')
      }
      return
    }
    const params = { host, people: String(people), hours: String(hours) }
    console.log(`[session] invitation to ${host}: ${people} people, ${hours} hours`)
    const shown = showRoomQr(made.link, {
      title: t('session.qr.title', 'Meet on {host}', params),
      note: t('session.qr.note', "Point a phone's camera at this. It lets {people} people into one meeting on {host} for {hours} hours. Whoever holds the link holds a place, so show it only to the people you invite.", params),
      copy: t('invite.qr.copy', 'Copy the link'),
      copied: t('invite.qr.copied', 'Link copied'),
      close: t('invite.qr.close', 'Close'),
    }, () => copyLink(made.link))
    if (shown) return
    await copyLink(made.link)
    toast(t('session.copied', 'The invitation to {host} is too long to draw as a code, so its link was copied: {people} people, {hours} hours.', params), 'success')
  }
}

const _session = new SessionQueenBee()
window.ioc.register('@diamondcoreprocessor.com/SessionQueenBee', _session)
