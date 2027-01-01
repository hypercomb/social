import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface Provider { readonly id: string; readonly label: string; readonly credentialsFrom?: string; readonly account?: string }
const hive = vi.hoisted(() => ({
  /** Who can answer, who would be picked, and which of them are on this machine. */
  ready: [] as Provider[],
  pick: null as Provider | null,
  local: new Set<string>(),
  callModel: vi.fn(async (_call: { providerId?: string; system?: string; messages: readonly { content: string }[] }) => ({ text: '{"story":"Good."}' })),
}))
vi.mock('../../../../assistant/llm-dispatch.js', () => ({
  callModel: hive.callModel,
  configuredProviders: () => hive.ready,
  resolveProvider: () => { if (!hive.pick) throw new Error('no AI provider is set up yet'); return hive.pick },
  llmRouter: { providerIsMachineLocal: (id: string) => hive.local.has(id) },
}))
vi.mock('../../../../assistant/llm-provider-registry.js', () => ({
  llmProviderRegistry: () => ({ get: (id: string) => [...hive.ready, { id: 'openrouter', label: 'OpenRouter' }].find(one => one.id === id) }),
}))
import { pagesReader } from './pages-hear.js'

const PARTS = [{ name: 'cigar', ways: ['Cigar'], names: true }, { name: 'draw', ways: ['Draw'] }]
const picks = (one: Provider, ready = true): void => { hive.pick = one; hive.ready = ready ? [one] : [] }

beforeEach(() => { hive.ready = []; hive.pick = null; hive.local.clear(); hive.callModel.mockClear() })

describe('the journal\u2019s reader', () => {
  it('is nobody where the hive has none set up, or the one it would pick cannot answer a call', async () => {
    const reader = (await pagesReader())!
    expect(reader.by()).toBe('')
    expect(reader.byLink).toBe(false)
    picks({ id: 'bridge', label: 'A bridge' }, false)
    expect(reader.by()).toBe('')
    expect(await reader.read('Mild', '', PARTS)).toBeNull()
    expect(hive.callModel).not.toHaveBeenCalled()
  })

  it('names who reads as people know them: whose key a model goes through, or the model on this computer', async () => {
    const reader = (await pagesReader())!
    picks({ id: 'openrouter:anthropic/claude-haiku-4.5', label: 'Claude Haiku 4.5', credentialsFrom: 'openrouter' })
    expect(reader.by()).toBe('OpenRouter')
    picks({ id: 'local', label: 'Local model' })
    expect(reader.by(), 'reached on another machine, it is not this computer\u2019s').toBe('Local model')
    hive.local.add('local')
    expect(reader.by()).toBe('The model on this computer')
    picks({ id: 'plan', label: 'A plan (subscription)', account: 'a vendor\u2019s plan' })
    hive.local.add('plan')
    expect(reader.by(), 'served here, sent on to the vendor: the words do not stay on this computer').toBe('A plan (subscription)')
  })

  it('reads with whoever it named, and sends the entry, what was asked and what was typed', async () => {
    const reader = (await pagesReader())!
    picks({ id: 'openrouter', label: 'OpenRouter' })
    reader.by()
    hive.pick = { id: 'other', label: 'Another' }   // the pick moved after it was said who reads
    const heard = await reader.read('good, a little tight at first', 'Robusto One', PARTS, [], 'How was the draw?')
    const call = hive.callModel.mock.calls[0]![0]
    expect(call.providerId).toBe('openrouter')
    expect(call.messages[0]!.content).toBe('The page so far:\nRobusto One\n\nThey were asked:\nHow was the draw?\n\nThey say:\ngood, a little tight at first')
    expect(call.system, 'the chat asks what comes next').not.toContain('"ask"')
    expect(call.system, 'their own model is not the site\u2019s guide').not.toContain('"help"')
    expect(heard?.story).toBe('Good.')
    await reader.read('It rained', '', PARTS)
    expect(hive.callModel.mock.calls[1]![0].messages[0]!.content).toBe('The page so far:\n(empty)\n\nThey say:\nIt rained')
  })
})

describe('the reader by an invite link', () => {
  const PATH = { page: 'https://ada.example', address: 'a'.repeat(64), by: 'b'.repeat(64), until: 1_800_000_000 }
  const LIFE = [{ name: 'memory', ways: ['Memory'] }]
  const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
  beforeEach(() => { vi.stubGlobal('location', { origin: 'https://ada.example' }); vi.stubGlobal('fetch', fetched) })
  afterEach(() => { vi.unstubAllGlobals(); fetched.mockReset() })

  it('sends nothing with no model and no link', async () => {
    for (const link of [undefined, async () => null, async () => { throw new Error('down') }]) {
      const reader = (await pagesReader({ link }))!
      expect(reader.byLink).toBe(false)
      expect(await reader.read('Hello', '', LIFE)).toBeNull()
    }
    expect(fetched).not.toHaveBeenCalled()
  })

  it('is the participant\u2019s own model before the host\u2019s', async () => {
    picks({ id: 'ollama', label: 'Ollama' })
    const reader = (await pagesReader({ link: async () => PATH }))!
    expect(reader.by()).toBe('Ollama')
    expect(reader.byLink).toBe(false)
    expect((await reader.read('Hello', '', LIFE))!.story).toBe('Good.')
    expect(fetched).not.toHaveBeenCalled()
  })

  it('asks the page\u2019s own host, in words that fit the page, and takes back only words for parts it has', async () => {
    fetched.mockResolvedValue(new Response('{"name":"Ines","parts":{"Memory":["Plum cake"],"Script":["alert(1)"]},"story":"","help":"Only the owner reads it."}'))
    const reader = (await pagesReader({ about: 'life', link: async () => PATH }))!
    expect(reader.by()).toBe('')
    expect(reader.byLink).toBe(true)
    const heard = await reader.read('x'.repeat(9_000), 'y'.repeat(9_000), LIFE, [], 'What do you remember?', 'en')
    expect(heard).toMatchObject({ name: 'Ines', parts: [{ thing: LIFE[0], answers: ['Plum cake'] }], help: 'Only the owner reads it.' })
    const [url, init] = fetched.mock.calls[0]!
    expect(url).toBe('https://ada.example/ai/chat')
    const body = JSON.parse(String(init.body)) as { system: string; text: string }
    expect(Object.keys(body).sort()).toEqual(['address', 'by', 'system', 'text', 'until'])
    expect(body.system).toContain('celebration of life')
    expect(body.system).not.toMatch(/cigar/i)
    expect(body.system).toContain('/llms.txt')
    expect(body.system.length).toBeLessThan(4_000)
    expect(body.text.length).toBeLessThanOrEqual(6_000)
    expect(body.text).toContain('They were asked:\nWhat do you remember?')
    expect(hive.callModel).not.toHaveBeenCalled()
  })

  it('goes back to the page\u2019s own questions when the host refuses, does not answer, or the link was closed', async () => {
    let path: typeof PATH | null = PATH
    const { read } = (await pagesReader({ link: async () => path }))!
    fetched.mockResolvedValueOnce(new Response('no', { status: 403 }))
    expect(await read('Hello', '', LIFE)).toBeNull()
    fetched.mockRejectedValueOnce(new Error('down'))
    expect(await read('Hello', '', LIFE)).toBeNull()
    fetched.mockResolvedValueOnce(new Response('I would rather not.'))
    expect(await read('Hello', '', LIFE)).toBeNull()
    path = null
    expect(await read('Hello', '', LIFE)).toBeNull()
    expect(fetched).toHaveBeenCalledTimes(3)
  })
})
