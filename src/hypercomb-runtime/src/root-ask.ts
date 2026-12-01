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

const SIG_RE = /^[a-f0-9]{64}$/

/** sessionStorage: the console asked for the screen. `1`, or the signature to fill in. */
export const ROOT_ASK_KEY = 'hc:root-override'
/** The address parameter that opens the screen. */
export const ROOT_PARAM = 'root'

/** What the address asks: null when it does not ask, '' to open the screen,
 *  a signature to fill the field with. */
export const askedInAddress = (search: string): string | null => {
  let params: URLSearchParams
  try { params = new URLSearchParams(search) } catch { return null }
  if (!params.has(ROOT_PARAM)) return null
  const value = (params.get(ROOT_PARAM) ?? '').trim().toLowerCase()
  return SIG_RE.test(value) ? value : ''
}

/** `hypercomb.root()`: leave the note and restart, so the screen stands before
 *  any package code on the next boot. It takes nothing. */
export const askRootOverride = (sig?: unknown): string => {
  const fill = String(sig ?? '').trim().toLowerCase()
  try { sessionStorage.setItem(ROOT_ASK_KEY, SIG_RE.test(fill) ? fill : '1') } catch {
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

/** Read the request once: the console's note, or the address. null: not asked. */
export const readRootRequest = (): string | null => {
  let asked: string | null = null
  try {
    const note = sessionStorage.getItem(ROOT_ASK_KEY)
    if (note !== null) {
      sessionStorage.removeItem(ROOT_ASK_KEY)
      asked = SIG_RE.test(note) ? note : ''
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
