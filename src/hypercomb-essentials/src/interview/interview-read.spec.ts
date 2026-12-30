import { describe, expect, it, vi } from 'vitest'
import { interviewReader, type InterviewRouter } from './interview-read.js'

const ASK = { about: 'You help.', options: [{ name: 'add', label: 'Add someone' }], fields: [{ name: 'name' }] }

function router(answer: string[] | Error, more: Partial<Omit<InterviewRouter, 'stream'>> = {}) {
  const stream = vi.fn(async function* (_: Parameters<InterviewRouter['stream']>[0]) {
    if (answer instanceof Error) { yield { text: '{"option":' }; throw answer }
    for (const text of answer) yield { text }
    yield {}
  })
  return { ready: () => true, designatedProviderId: () => 'openrouter', stream, ...more }
}

describe('interviewReader', () => {
  it('is nobody without a router, or where none can answer now', () => {
    expect(interviewReader(null)).toBeNull()
    expect(interviewReader(undefined)).toBeNull()
    expect(interviewReader(router([], { ready: () => false }))).toBeNull()
    expect(interviewReader(router([], { ready: () => { throw new Error('locked') } }))).toBeNull()
  })

  it('names in the call whoever it says reads', async () => {
    const at = router(['{"option":"add",', '"said":{"name":"Ada"}}'])
    const reader = interviewReader(at)!
    expect(reader.by).toBe('openrouter')
    expect(await reader.read(ASK, 'Add Ada', 'Who?')).toEqual({ option: 'add', said: { name: ['Ada'] } })
    const call = at.stream.mock.calls[0]![0]
    expect(call.providerId).toBe('openrouter')
    expect(call.messages).toEqual([{ role: 'user', content: 'They were asked:\nWho?\n\nThey say:\nAdd Ada' }])
    expect(call.system).toContain('- add: Add someone')
    expect(call.system, 'the app asks what comes next').not.toContain('"ask"')
  })

  it('names nobody where the hive does not say who', async () => {
    const at = router(['{}'], { designatedProviderId: undefined })
    const reader = interviewReader(at)!
    expect(reader.by).toBe('')
    await reader.read(ASK, 'Ada')
    expect(at.stream.mock.calls[0]![0]).not.toHaveProperty('providerId')
    expect(at.stream.mock.calls[0]![0].messages[0]!.content).toBe('They say:\nAda')
  })

  it('says whose reading it is, never by a model\u2019s own id', () => {
    const of = (more: Parameters<typeof router>[1]): string | undefined => interviewReader(router([], more))!.of
    expect(of({})).toBe('openrouter')
    expect(of({ designatedProviderId: () => 'openrouter:anthropic/some-model' }), 'what the id opens with, where the hive says no more').toBe('openrouter')
    expect(of({ designatedProviderId: () => 'openrouter:anthropic/some-model', credentialOwnerOf: () => 'openrouter' })).toBe('openrouter')
    expect(of({ designatedProviderId: () => 'local', providerIsMachineLocal: () => true, credentialOwnerOf: () => 'local' })).toBe('local')
    expect(of({ designatedProviderId: () => 'local', providerIsMachineLocal: () => false, credentialOwnerOf: () => 'local' }), 'their own server on another machine').toBe('elsewhere')
    expect(of({ designatedProviderId: () => 'openai', providerIsMachineLocal: () => { throw new Error('locked') } })).toBe('openai')
    expect(of({ designatedProviderId: () => 'local', providerIsMachineLocal: () => { throw new Error('locked') } }), 'not known to be here, it is not said to be').toBe('elsewhere')
    expect(of({ designatedProviderId: () => 'plan', providerIsMachineLocal: () => true, providerAccountOf: () => 'a vendor\u2019s plan', credentialOwnerOf: () => 'plan' }),
      'served on this computer and sent on to a vendor').toBe('plan')
    expect(of({ designatedProviderId: undefined })).toBe('')
  })

  it('has read nothing where the stream breaks, or the answer is not one', async () => {
    expect(await interviewReader(router(new Error('cut off')))!.read(ASK, 'Ada')).toBeNull()
    expect(await interviewReader(router(['I cannot help with that.']))!.read(ASK, 'Ada')).toBeNull()
  })
})
