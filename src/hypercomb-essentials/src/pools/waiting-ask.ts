// pools/waiting-ask.ts
//
// THE HOST'S AI, BY AN INVITE LINK (documentation/invite-links.md): the page a
// link opened asks the host it stands on, and the host asks its AI, with the
// owner's key, which never leaves the host. Two strings go and one comes back.
// It is words: nothing here runs it, and a caller may only read it as text.
//
// The pool's address is the invitation, as it is for a post, so no other key
// or code is asked for. Only the page's own origin is asked.

import { fetchWithDeadline } from '../sharing/bounded-fetch.js'
import type { EntryPoolPath } from './open-entries.js'

/** The host's own caps (worker.js AI_CHAT_*). */
const SYSTEM_MAX = 4_000, TEXT_MAX = 6_000
const ANSWER_MS = 40_000

/** What the host's AI answered; null where it did not, for whatever reason. Never rejects. */
export async function askByLink(path: EntryPoolPath, system: string, text: string): Promise<string | null> {
  try {
    const answer = await fetchWithDeadline(`${location.origin}/ai/chat`, {
      method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ address: path.address, by: path.by, until: path.until, system: system.slice(0, SYSTEM_MAX), text: text.slice(0, TEXT_MAX) }),
    }, { timeoutMs: ANSWER_MS })
    return answer.ok ? await answer.text() : null
  } catch { return null }
}

/** Whether the host a page stands on has an AI to share at all. Never rejects. */
export async function hostSharesAi(page: string): Promise<boolean> {
  try {
    const answer = await fetchWithDeadline(new URL('/ai/chat', /^[a-z]+:\/\//.test(page) ? page : `https://${page}`).href, { credentials: 'omit' })
    // A host from before this route answers any address with its page.
    return answer.ok && (await answer.text()).trim() === 'on'
  } catch { return false }
}
