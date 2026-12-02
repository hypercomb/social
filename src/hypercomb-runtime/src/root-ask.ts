// hypercomb-runtime/src/root-ask.ts
//
// ASKING FOR THE ROOT SCREEN: the console's word and the address.
//
// The screen itself (root-screen.ts) reaches acquisition, so a shell that
// keeps acquisition out of its entry bundle cannot import it there. This half
// reaches nothing but the page's own storage and address, so every shell can
// define `hypercomb.root()` before anything else has loaded, which is exactly
// when a broken build needs it.
//
// Neither door can take a root. A note or a link OPENS the screen and may FILL
// its field; the take is a press on the screen's own form.
//
// WHAT MAY FILL THE FIELD: a root's signature, or ONE WORD — a package's name as
// the hosts desk saves one, or `previous` (jwize, 2026-12-02: "create a named
// Package and that package can be switched between" · "some sort of command line
// … we just go back to a previous package or go to a new"). So
// `hypercomb.root('dashboard')` and `?root=previous` open the screen with the
// word in its field, and Enter there is the press. What the word MEANS is the
// screen's to say (root-screen.ts rootForWord); here it is only text.

const SIG_RE = /^[a-f0-9]{64}$/
/** One word: a package's name (the hosts desk's grammar) or `previous`. */
const WORD_RE = /^[a-z][a-z0-9-]{0,39}$/

/** What the field may be filled with: a signature or one word, else nothing. */
const fillOf = (raw: unknown): string => {
  const value = String(raw ?? '').trim().toLowerCase()
  return SIG_RE.test(value) || WORD_RE.test(value) ? value : ''
}

/** sessionStorage: the console asked for the screen. `1`, or what to fill the field with. */
export const ROOT_ASK_KEY = 'hc:root-override'
/** The address parameter that opens the screen. */
export const ROOT_PARAM = 'root'

/** What the address asks: null when it does not ask, '' to open the screen,
 *  a signature or a word to fill the field with. */
export const askedInAddress = (search: string): string | null => {
  let params: URLSearchParams
  try { params = new URLSearchParams(search) } catch { return null }
  if (!params.has(ROOT_PARAM)) return null
  return fillOf(params.get(ROOT_PARAM))
}

/** `hypercomb.root()`: leave the note and restart, so the screen stands before
 *  any package code on the next boot. It takes nothing. */
export const askRootOverride = (sig?: unknown): string => {
  try { sessionStorage.setItem(ROOT_ASK_KEY, fillOf(sig) || '1') } catch {
    return 'This page cannot keep a note across a restart — open the address with ?root instead.'
  }
  setTimeout(() => location.reload(), 0)
  return 'Restarting onto the root screen — it stands before any package code loads.'
}

/** This page's own address, asking for the screen. A link or a button goes
 *  here where no note can be kept; the screen takes the parameter off again. */
export const rootScreenHref = (href: string): string => {
  const url = new URL(href)
  url.searchParams.set(ROOT_PARAM, '')
  return url.pathname + url.search + url.hash
}

/** Is the screen asked for on this boot? A look that spends nothing, for a
 *  shell that must know before the screen is shown (readRootRequest spends it). */
export const rootIsAsked = (): boolean => {
  try { if (sessionStorage.getItem(ROOT_ASK_KEY) !== null) return true } catch { /* the address alone */ }
  try { return askedInAddress(location.search) !== null } catch { return false }
}

/** Read the request once: the console's note, or the address. null: not asked. */
export const readRootRequest = (): string | null => {
  let asked: string | null = null
  try {
    const note = sessionStorage.getItem(ROOT_ASK_KEY)
    if (note !== null) {
      sessionStorage.removeItem(ROOT_ASK_KEY)
      asked = fillOf(note)
    }
  } catch { /* no session storage: the address alone */ }
  const fromAddress = askedInAddress(location.search)
  if (fromAddress !== null) {
    asked = asked || fromAddress
    // The address stops asking: a restart after a take must not land back here.
    try {
      const url = new URL(location.href)
      url.searchParams.delete(ROOT_PARAM)
      history.replaceState(history.state, '', url.pathname + url.search + url.hash)
    } catch { /* the address stays; the screen still closes */ }
  }
  return asked
}
