import { beforeEach, describe, expect, it, vi } from 'vitest'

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

describe('the journal\u2019s reader', () => {
  beforeEach(() => { hive.ready = []; hive.pick = null; hive.local.clear(); hive.callModel.mockClear() })

  it('is nobody where the hive has none set up, or the one it would pick cannot answer a call', async () => {
    const reader = (await pagesReader())!
    expect(reader.by()).toBe('')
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
    expect(heard?.story).toBe('Good.')
    await reader.read('It rained', '', PARTS)
    expect(hive.callModel.mock.calls[1]![0].messages[0]!.content).toBe('The page so far:\n(empty)\n\nThey say:\nIt rained')
  })
})
