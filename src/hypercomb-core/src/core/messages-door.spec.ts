// messages-door.spec.ts: the messages door predicate, beside the swarm door's.

import { describe, expect, it } from 'vitest'
import { messagesDoorOf, packageDoorOf, sandboxDoorOf, swarmDoorOf } from './sandbox-door.js'

describe('messagesDoorOf', () => {
  it('reads messages.<zone>, port ignored, *.localhost counted', () => {
    expect(messagesDoorOf('messages.hypercomb.com')).toEqual({ label: 'messages', zone: 'hypercomb.com' })
    expect(messagesDoorOf('Messages.Jwize.com:443')).toEqual({ label: 'messages', zone: 'jwize.com' })
    expect(messagesDoorOf('messages.localhost:4251')).toEqual({ label: 'messages', zone: 'localhost' })
  })

  it('is no other name', () => {
    for (const host of ['hypercomb.com', 'messages', 'message.hypercomb.com', 'my-messages.hypercomb.com', 'try-messages.hypercomb.com', 'x.messages.hypercomb.com']) {
      expect(messagesDoorOf(host)).toBeNull()
    }
  })

  it('is a package door of its own kind, neither a sandbox nor the swarm door', () => {
    expect(packageDoorOf('messages.hypercomb.com')).toEqual({ label: 'messages', zone: 'hypercomb.com', kind: 'messages' })
    expect(sandboxDoorOf('messages.hypercomb.com')).toBeNull()
    expect(swarmDoorOf('messages.hypercomb.com')).toBeNull()
  })
})
