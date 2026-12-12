// locales.spec.ts — the visitor's own language, loaded ahead of the runtime for the
// screens the bootstrap draws before it: the root screen and the first visit's question.
// (jwize, 2026-12-08: "Yes, translate them".) A locale is content: it resolves by
// signature and is verified; this only proves WHEN and HOW OFTEN it is asked for.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const GERMAN = { 'root.title': 'Paketwurzel', 'default-entry.open-as': 'Diesen Host öffnen als' }
const bytesOf = (value: unknown): ArrayBuffer => {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const signOf = async (buffer: ArrayBuffer): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', buffer))].map(byte => byte.toString(16).padStart(2, '0')).join('')

type Registered = { namespace: string; locale: string; catalog: Record<string, string> }

const host = async (locale: string, served: ArrayBuffer = bytesOf(GERMAN)) => {
  const catalogSig = await signOf(bytesOf(GERMAN))
  const fetched: string[] = []
  const registered: Registered[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    fetched.push(url)
    if (url === '/locales.json') return { ok: true, json: async () => ({ de: catalogSig }) }
    if (url === `/${catalogSig}`) return { ok: true, arrayBuffer: async () => served }
    return { ok: false }
  }))
  ;(window as unknown as { ioc?: unknown }).ioc = {
    get: (key: string) => key === '@hypercomb.social/I18n'
      ? { locale, registerTranslations: (namespace: string, at: string, catalog: Record<string, string>) => { registered.push({ namespace, locale: at, catalog }) } }
      : undefined,
  }
  return { fetched, registered, catalogSig }
}

beforeEach(() => { vi.resetModules() })
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as unknown as { ioc?: unknown }).ioc
})

describe('the visitor\'s own language, ahead of the runtime', () => {
  it('an English visitor loads nothing: every line carries its English', async () => {
    const { fetched, registered } = await host('en')
    const { loadVisitorWords } = await import('./locales')
    await loadVisitorWords()
    expect(fetched).toEqual([])
    expect(registered).toEqual([])
  })

  it('another visitor gets their own catalog, verified, registered once — and the runtime finds it resolved', async () => {
    const { fetched, registered, catalogSig } = await host('de')
    const { loadVisitorWords, signatureCatalogs } = await import('./locales')
    await loadVisitorWords()
    expect(registered).toEqual([{ namespace: 'app', locale: 'de', catalog: GERMAN }])
    expect(fetched).toEqual(['/locales.json', `/${catalogSig}`])
    // The second screen asks again: nothing more is fetched or registered.
    await loadVisitorWords()
    expect(registered).toHaveLength(1)
    // initializeRuntime's own load of the same locale is the same answer, not a second fetch.
    expect(await signatureCatalogs('de')).toEqual(GERMAN)
    expect(fetched).toHaveLength(2)
  })

  it('bytes that do not hash to their name are refused, and the English stands', async () => {
    const { registered } = await host('de', bytesOf({ 'root.title': 'Gefälscht' }))
    const { loadVisitorWords } = await import('./locales')
    await loadVisitorWords()
    expect(registered).toEqual([])
  })

  it('a host that publishes no catalog for the language leaves the English, and never throws', async () => {
    const { registered } = await host('fr')
    const { loadVisitorWords } = await import('./locales')
    await expect(loadVisitorWords()).resolves.toBeUndefined()
    expect(registered).toEqual([])
  })
})

describe('the first page waits for it, and only so long', () => {
  // jwize, 2026-12-09: "translate the front page and the mobile · desktop switch too". main.ts keeps the
  // splash up until the language is here, so the front page draws in it; a slow link gets the English page.
  it('returns once the catalog is registered', async () => {
    const { registered } = await host('de')
    const { visitorWordsWithin } = await import('./locales')
    await visitorWordsWithin()
    expect(registered).toHaveLength(1)
  })

  it('a language that never arrives holds the page no longer than the wait', async () => {
    vi.useFakeTimers()
    try {
      await host('de')
      vi.stubGlobal('fetch', vi.fn(() => new Promise(() => { /* never answers */ })))
      const { FIRST_PAGE_WORDS_WAIT_MS, visitorWordsWithin } = await import('./locales')
      let done = false
      const waiting = visitorWordsWithin().then(() => { done = true })
      await vi.advanceTimersByTimeAsync(FIRST_PAGE_WORDS_WAIT_MS - 1)
      expect(done).toBe(false)
      await vi.advanceTimersByTimeAsync(1)
      await waiting
      expect(done).toBe(true)
    } finally { vi.useRealTimers() }
  })
})
