import { afterEach, describe, expect, it, vi } from 'vitest'

const own = vi.hoisted(() => ({ providers: [] as string[], call: vi.fn(async () => ({ text: '{"story":"mine"}' })) }))
vi.mock('../../../../assistant/llm-dispatch.js', () => ({ configuredProviders: () => own.providers, callModel: own.call }))

import { pagesReader } from './pages-hear.js'

const PATH = { page: 'https://ada.example', address: 'a'.repeat(64), by: 'b'.repeat(64), until: 1_800_000_000 }
const PARTS = [{ name: 'memory', ways: ['Memory'] }]

describe('what reads the chat', () => {
  const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
  const at = (): void => { vi.stubGlobal('location', { origin: 'https://ada.example' }); vi.stubGlobal('fetch', fetched) }
  afterEach(() => { vi.unstubAllGlobals(); fetched.mockReset(); own.call.mockClear(); own.providers = [] })

  it('is nothing, and nothing is sent, with no model and no link', async () => {
    at()
    expect(await pagesReader()).toBeNull()
    expect(await pagesReader({ link: async () => null })).toBeNull()
    expect(await pagesReader({ link: async () => { throw new Error('down') } })).toBeNull()
    expect(fetched).not.toHaveBeenCalled()
  })

  it('is the participant\'s own model before the host\'s', async () => {
    at()
    own.providers = ['ollama']
    const reader = await pagesReader({ link: async () => PATH })
    expect(reader!.byLink).toBe(false)
    expect((await reader!.read('Hello', '', PARTS, 'en'))!.story).toBe('mine')
    expect(fetched).not.toHaveBeenCalled()
  })

  it('by a link asks the page\'s own host, in words that fit the page, and takes back only words for parts it has', async () => {
    at()
    fetched.mockResolvedValue(new Response('{"name":"Ines","parts":{"Memory":["Plum cake"],"Script":["alert(1)"]},"story":"","ask":"When was that?"}'))
    const reader = await pagesReader({ about: 'life', link: async () => PATH })
    expect(reader!.byLink).toBe(true)
    const heard = await reader!.read('x'.repeat(9_000), 'y'.repeat(9_000), PARTS, 'en')
    expect(heard).toMatchObject({ name: 'Ines', parts: [{ thing: PARTS[0], answers: ['Plum cake'] }], ask: 'When was that?' })
    const [url, init] = fetched.mock.calls[0]!
    expect(url).toBe('https://ada.example/ai/chat')
    const body = JSON.parse(String(init.body)) as { system: string; text: string }
    expect(Object.keys(body).sort()).toEqual(['address', 'by', 'system', 'text', 'until'])
    expect(body.system).toContain('celebration of life')
    expect(body.system).not.toMatch(/cigar/i)
    expect(body.system).toContain('/llms.txt')
    expect(body.system.length).toBeLessThan(4_000)
    expect(body.text.length).toBeLessThanOrEqual(6_000)
  })

  it('goes back to the page\'s own questions when the host refuses, does not answer, or the link was closed', async () => {
    at()
    let path: typeof PATH | null = PATH
    const { read } = (await pagesReader({ link: async () => path }))!
    fetched.mockResolvedValueOnce(new Response('no', { status: 403 }))
    expect(await read('Hello', '', PARTS, 'en')).toBeNull()
    fetched.mockRejectedValueOnce(new Error('down'))
    expect(await read('Hello', '', PARTS, 'en')).toBeNull()
    fetched.mockResolvedValueOnce(new Response('I would rather not.'))
    expect(await read('Hello', '', PARTS, 'en')).toBeNull()
    path = null
    expect(await read('Hello', '', PARTS, 'en')).toBeNull()
    expect(fetched).toHaveBeenCalledTimes(3)
  })
})
