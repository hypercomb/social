// hypercomb-shim/src/bootstrap/meeting-row.ts
//
// THE MEETING, ON THE COMMUNITY PAGE (jwize 2026-12-20: "it should be the new chat/community directory as we have
// been creating"). A host that runs a meeting says so in one row above its creations: what people post there, and
// how to get in.
//
// WHAT THE ROW KNOWS IS WHAT THE HOST ALREADY PUBLISHES. The kinds of post a meeting takes are records in the public
// pool `requirements:records`; one that needs an invitation carries `access: "session"`. A host that lists none has
// no row. Who is in the meeting, and what anybody posted, is the meeting's own: this page never asks for it.
//
// The door is `/?session`, the meeting at this domain's root. The invitation itself is a link its holder has; this
// page neither holds one nor can make one.

import { SignatureService } from '@hypercomb/core'
import { say } from '@hypercomb/runtime/root-screen'

const SIG = /^[0-9a-f]{64}$/

/** The public pool a host lists what can be posted in. */
export const RECORDS_MEANING = 'requirements:records'
/** Where the meeting opens on this domain. */
export const MEETING_DOOR = '/?session'
const KINDS_MAX = 24
const WORDS_MAX = 80
const RECORD_BYTES_MAX = 16_384

const sha = (bytes: Uint8Array): Promise<string> => SignatureService.sign(bytes.slice().buffer as ArrayBuffer)

/** What one record invites people to post, when it takes an invitation; else ''. Pure. */
export const meetingKind = (raw: unknown): string => {
  const record = raw as { access?: unknown; need?: { description?: unknown } | null } | null
  if (record?.access !== 'session' || typeof record.need?.description !== 'string') return ''
  return [...record.need.description.replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, WORDS_MAX).join('').trim()
}

/** The kinds of post this host's meeting takes, in the order it lists them; none when it runs no meeting or cannot be read. */
export const readMeeting = async (): Promise<string[]> => {
  const get = (path: string): Promise<Response> => fetch(path, { credentials: 'omit', signal: AbortSignal.timeout(8_000) })
  try {
    const listing = await get(`/${await sha(new TextEncoder().encode(RECORDS_MEANING))}/?held`)
    // A host with no such pool answers 204, and a static one may answer its own page.
    if (listing.status !== 200 || !/^text\/plain/i.test(listing.headers.get('content-type') ?? '')) return []
    const names = (await listing.text()).split(/\s+/).filter(name => SIG.test(name)).slice(0, KINDS_MAX)
    const kinds = await Promise.all(names.map(async name => {
      try {
        const response = await get(`/${name}`)
        if (!response.ok) return ''
        const bytes = new Uint8Array(await response.arrayBuffer())
        if (bytes.byteLength > RECORD_BYTES_MAX || await sha(bytes) !== name) return ''
        return meetingKind(JSON.parse(new TextDecoder().decode(bytes)))
      } catch { return '' }
    }))
    return [...new Set(kinds.filter(Boolean))]
  } catch { return [] }
}

export type MeetingRow = {
  readonly element: HTMLElement
  /** What the host's meeting takes; none hides the row. */
  readonly set: (kinds: readonly string[]) => void
  /** Draw it or not for what is being looked for; says whether it is drawn. */
  readonly show: (allowed: boolean, terms: readonly string[]) => boolean
}

/** The row: closed until pressed. `onToggle` is told when its height changes. */
export const meetingRow = (icon: () => Element, chevron: () => Element, onToggle: () => void): MeetingRow => {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag)
    node.className = className
    if (text) node.textContent = text
    return node
  }
  const element = make('details', 'meeting-row')
  element.hidden = true
  const head = make('summary', 'meeting-head')
  const art = make('span', 'meeting-art')
  art.append(icon())
  const words = make('span', 'meeting-words')
  const name = make('span', 'meeting-name', say('showcase.meeting', 'Meeting'))
  words.append(name, make('span', 'meeting-by', say('showcase.meeting-by-invitation', 'By invitation')))
  const turn = make('span', 'meeting-chevron')
  turn.append(chevron())
  head.append(art, words, turn)
  const body = make('div', 'meeting-body')
  const list = make('ul', 'meeting-kinds')
  const door = make('a', 'meeting-door', say('showcase.meeting-open', 'Open the meeting'))
  door.href = MEETING_DOOR
  body.append(
    make('p', 'meeting-lead', say('showcase.meeting-what-people-post', 'What people post there:')), list,
    make('p', 'meeting-note', say('showcase.meeting-how-to-join',
      'To join, open your invitation link or scan its code. What people post is seen only in the meeting.')),
    door)
  element.append(head, body)
  element.addEventListener('toggle', onToggle)
  let kinds: readonly string[] = []
  return {
    element,
    set: next => {
      kinds = [...next]
      list.replaceChildren(...kinds.map(kind => { const row = document.createElement('li'); row.textContent = kind; return row }))
    },
    show: (allowed, terms) => {
      const found = `${name.textContent} ${kinds.join(' ')}`.toLowerCase()
      const drawn = allowed && kinds.length > 0 && terms.every(term => found.includes(term))
      element.hidden = !drawn
      return drawn
    },
  }
}

export const MEETING_ROW_STYLE = `
/* the meeting: one row in the list's own shape, above the creations, opening in place */
.meeting-row { box-sizing: border-box; margin: .5rem .5rem 0; overflow: hidden; border-radius: var(--hc-radius-card, 3px);
  background: color-mix(in srgb, var(--md-surface-c-lowest) 80%, transparent); border: 1px solid var(--md-outline-variant); }
.meeting-row[hidden] { display: none; }
.meeting-head { display: flex; align-items: center; gap: .75rem; min-height: 3.4rem; box-sizing: border-box; padding: .45rem .75rem;
  cursor: pointer; list-style: none; }
.meeting-head::-webkit-details-marker { display: none; }
.meeting-head:hover { background: color-mix(in srgb, var(--md-primary) 10%, transparent); }
.meeting-head:focus-visible, .meeting-door:focus-visible { outline: 2px solid var(--md-primary); outline-offset: 2px; }
.meeting-art { flex: none; display: grid; place-items: center; width: 2.6rem; height: 2.6rem; border-radius: 22%; color: var(--md-primary);
  background: color-mix(in srgb, var(--md-primary) 14%, transparent); }
.meeting-art svg { width: 1.4rem; height: 1.4rem; }
.meeting-words { flex: 1 1 auto; min-width: 0; display: grid; gap: .1rem; }
.meeting-name { color: var(--md-on-surface-strong); font-weight: 600; font-size: .92rem; line-height: 1.2; }
.meeting-by { color: var(--md-on-surface-var); font-size: .78rem; line-height: 1.3; }
.meeting-chevron { flex: none; display: grid; color: var(--md-on-surface-var); transition: transform .18s; }
.meeting-chevron svg { width: 1.1rem; height: 1.1rem; }
.meeting-row[open] .meeting-chevron { transform: rotate(180deg); }
.meeting-body { padding: .75rem .9rem .9rem; color: var(--md-on-surface); font-size: .9rem; line-height: 1.45; }
.meeting-lead, .meeting-note { margin: 0 0 .5rem; color: var(--md-on-surface-var); }
.meeting-kinds { display: flex; flex-wrap: wrap; gap: .4rem; margin: 0 0 .8rem; padding: 0; list-style: none; }
.meeting-kinds li { padding: .3rem .65rem; border-radius: 999px; background: color-mix(in srgb, var(--md-on-surface) 8%, transparent); }
.meeting-door { display: inline-block; margin-top: .2rem; padding: .55rem 1rem; border-radius: var(--hc-radius-control, 2px);
  background: var(--md-primary); color: var(--md-on-primary); font-weight: 600; text-decoration: none; }
/* wider than a phone the creations stand in a panel, and the row takes its edges */
@media (min-width: 721px) { .meeting-row { margin: 0 0 .5rem; border-radius: .75rem; } }
`
