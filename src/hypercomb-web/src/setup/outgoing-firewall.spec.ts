// @vitest-environment jsdom
//
// The outgoing firewall is an inline classic script in the local shell, not a
// module a bee can import and replace. These tests run that script, and they
// run the worker's host filter, which is the egress path the page policy does
// not cover.

import { readFileSync } from 'node:fs'
import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const at = (p: string): string => fileURLToPath(new URL(p, import.meta.url))
const shell = readFileSync(at('../../../hypercomb-dev/src/index.html'), 'utf8')
const worker = readFileSync(at('../../../hypercomb-web/public/hypercomb.worker.js'), 'utf8')

const policy = (): string => {
  const match = shell.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)
  expect(match, 'local shell is missing its document policy').not.toBeNull()
  return match![1]
}

const firewallScript = (): string => {
  const atMarker = shell.indexOf('hc-outgoing-firewall')
  expect(atMarker, 'firewall marker missing').toBeGreaterThan(-1)
  const open = shell.indexOf('<script>', atMarker)
  const close = shell.indexOf('</script>', open)
  expect(open).toBeGreaterThan(atMarker)
  expect(close).toBeGreaterThan(open)
  return shell.slice(open + '<script>'.length, close)
}

/** Lift `function <name>(…) { … }` out of a script. The bodies under test have no braces inside strings. */
const lift = (source: string, name: string): string => {
  const start = source.indexOf(`function ${name}(`)
  expect(start, `${name} not found`).toBeGreaterThan(-1)
  let depth = 0
  let opened = false
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') { depth++; opened = true }
    else if (source[i] === '}') {
      depth--
      if (opened && depth === 0) return source.slice(start, i + 1)
    }
  }
  throw new Error(`could not find the end of ${name}`)
}

describe('local shell document policy', () => {
  it('pins egress to loopback and does not fall open through default-src', () => {
    const csp = policy()
    expect(csp).toContain("connect-src 'self'")
    expect(csp).toContain('http://localhost:*')
    expect(csp).toContain('http://127.0.0.1:*')
    expect(csp).toContain('http://*.localhost:*')
    // Chrome drops a bracketed IPv6 host with a port wildcard and, on a stricter
    // parser, an invalid source can discard the whole directive. ::1 stays in
    // the script gate. A page opened at ::1 is covered by 'self'.
    expect(csp).not.toContain('[::1]')
    expect(csp).toContain('ws://localhost:*')
    expect(csp).toContain('wss://*.localhost:*')
    expect(csp).toContain('https://hypercomb.io')
    expect(csp).toContain('wss://hypercomb.io')
    expect(csp).toContain('https://api.anthropic.com')
    expect(csp).toContain('https://api.openai.com')
    expect(csp).toContain('https://api.x.ai')
    expect(csp).toContain('https://generativelanguage.googleapis.com')
    expect(csp).toContain('https://api.deepseek.com')
    expect(csp).toContain('https://api.mistral.ai')
    expect(csp).toContain('https://openrouter.ai')
    expect(csp).toContain('blob:')
    expect(csp).toContain('data:')
    expect(csp).toContain("script-src 'self' 'unsafe-inline'")
    expect(csp).toContain("style-src 'self' 'unsafe-inline'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("form-action 'self'")
    // A bare scheme would allow every host. Tokens such as https://localhost stay.
    expect(csp).not.toMatch(/(?:^|\s)https:(?:\s|;|$)/)
    expect(csp).not.toMatch(/(?:^|\s)wss:(?:\s|;|$)/)
    expect(csp).not.toMatch(/default-src/)
    expect(shell.indexOf('http-equiv="Content-Security-Policy"')).toBeLessThan(shell.indexOf('hc-outgoing-firewall'))
    // The pause list moves on a trusted click inside the hosts panel. A call
    // and a sentence are not that click.
    expect(shell).toContain('data-hc-firewall')
    expect(shell).toContain("button.closest('hc-host-directory')")
    expect(shell).toContain('event.isTrusted')
    expect(shell).toContain("type: 'hc:sw:door'")
    expect(shell).not.toMatch(/setPaused:\s*function\s*\(zone/)
  })
})

/** The page the firewall runs in, with what the script leaves on it. */
type Page = Window & typeof globalThis & {
  __hcOutgoingFirewall: boolean
  __hcFirewall: { paused(): string[]; setPaused(zone: string, on: boolean): string[] }
}

describe('frozen network primitives', () => {
  const calls: string[] = []
  const beacons: string[] = []
  const opened: string[] = []
  const xhr: string[] = []
  const registered: string[] = []
  let navigate: ((event: { destination?: { url?: string }; cancelable?: boolean; preventDefault: () => void }) => void) | null = null
  // The script runs in a window of its own, never in vitest's. Vitest's jsdom
  // window IS the worker's Node global, and its teardown deletes every global
  // it installed. The firewall pins WebSocket, EventSource and the rest with
  // configurable: false, which is the point (a later page script must not put
  // them back), so that delete threw "Cannot delete property 'WebSocket'" and
  // the run exited 1 with every test green, whenever this file was not the last
  // one its worker ran. A separate jsdom is a separate realm: the pins stay
  // non-configurable here and end with the window.
  let dom: JSDOM
  let win: Page

  beforeAll(() => {
    calls.length = 0
    dom = new JSDOM('', { url: 'http://localhost:3000', runScripts: 'outside-only' })
    win = dom.window as unknown as Page
    class FakeSocket {
      url: string
      protocols: unknown
      readyState = 1
      constructor(url: string, protocols?: unknown) {
        this.url = String(url)
        this.protocols = protocols
      }
      send(): void {}
      close(): void {}
    }
    Object.assign(FakeSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })
    Object.defineProperty(win, 'fetch', {
      configurable: true, writable: true,
      value: (input: RequestInfo | URL) => {
        const url = typeof input === 'string' || input instanceof URL ? String(input) : input.url
        calls.push(url)
        return Promise.resolve(new Response('ok'))
      },
    })
    // jsdom has no fetch API. A browser page has Request, and the firewall
    // reads a Request's url before it decides, so the page gets the Request
    // these tests construct.
    Object.defineProperty(win, 'Request', { configurable: true, writable: true, value: Request })
    Object.defineProperty(win, 'WebSocket', { configurable: true, writable: true, value: FakeSocket })
    Object.defineProperty(win, 'EventSource', { configurable: true, writable: true, value: FakeSocket })
    Object.defineProperty(win, 'open', {
      configurable: true, writable: true,
      value: (url?: string) => { opened.push(String(url)); return {} },
    })
    win.XMLHttpRequest.prototype.open = function (method: string, url: string | URL): void {
      xhr.push(`${method} ${String(url)}`)
    }
    const beacon = function (url: string): boolean { beacons.push(String(url)); return true }
    Object.defineProperty(win.Navigator.prototype, 'sendBeacon', { configurable: true, writable: true, value: beacon })
    // As in Chrome: webkitRTCPeerConnection IS RTCPeerConnection, one
    // prototype carrying setConfiguration.
    function Peer() { return { ice: true } }
    Peer.prototype.setConfiguration = function (): string { return 'set' }
    Object.defineProperty(win, 'RTCPeerConnection', { configurable: true, writable: true, value: Peer })
    Object.defineProperty(win, 'webkitRTCPeerConnection', { configurable: true, writable: true, value: Peer })
    class Box {
      register(scriptURL: string): Promise<string> {
        registered.push(String(scriptURL))
        return Promise.resolve(String(scriptURL))
      }
    }
    Object.defineProperty(win, 'ServiceWorkerContainer', { configurable: true, writable: true, value: Box })
    Object.defineProperty(win.navigator, 'serviceWorker', { configurable: true, value: new Box() })
    Object.defineProperty(win, 'navigation', {
      configurable: true,
      value: {
        addEventListener(_type: string, fn: typeof navigate) { navigate = fn },
      },
    })
    // Classic script, evaluated in the page's global scope as the page would
    // evaluate it. A pin that fails makes the script throw, and this hook with it.
    win.eval(firewallScript())
  })

  afterAll(() => {
    dom.window.close()
  })

  it('pins nothing on the window the rest of the suite shares', () => {
    expect(win.__hcOutgoingFirewall).toBe(true)
    expect((globalThis as { __hcOutgoingFirewall?: unknown }).__hcOutgoingFirewall).toBeUndefined()
    expect(Object.getOwnPropertyDescriptor(globalThis, 'WebSocket')?.configurable).not.toBe(false)
  })

  // An error the firewall makes is the page's own (win.TypeError,
  // win.DOMException), as a page script would catch it. An error the runtime
  // throws at a write these tests make is this realm's TypeError.
  it('allows loopback and same-origin fetches and refuses every other host', async () => {
    await expect(win.fetch('/tile')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('http://127.0.0.1:4291/x')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('http://try-page.localhost:4291/x')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://openrouter.ai.evil.example/api')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch(new Request('https://evil.example/secret'))).rejects.toBeInstanceOf(win.TypeError)
    expect(calls).toEqual(['/tile', 'http://127.0.0.1:4291/x', 'http://try-page.localhost:4291/x'])
  })

  it('lets an owned zone through over https', async () => {
    calls.length = 0
    await expect(win.fetch('https://meetings.hypercomb.com/')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://jwize.com/x')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('http://hypercomb.com/')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch('https://hypercomb.com.evil.example/')).rejects.toBeInstanceOf(win.TypeError)
    expect(calls).toEqual(['https://meetings.hypercomb.com/', 'https://jwize.com/x'])
  })

  it('lets the chat exceptions through over https and refuses a lookalike', async () => {
    calls.length = 0
    await expect(win.fetch('https://hypercomb.io/')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://www.hypercomb.io/')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://api.x.ai/v1/chat/completions')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://api.anthropic.com/v1/messages')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://api.openai.com/v1/chat/completions')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://generativelanguage.googleapis.com/v1beta/models')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://api.deepseek.com/chat/completions')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://api.mistral.ai/v1/chat/completions')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('https://openrouter.ai/api/v1/chat/completions')).resolves.toBeInstanceOf(Response)
    await expect(win.fetch('http://hypercomb.io/')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch('https://meetings.hypercomb.io/')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch('https://hypercomb.io.evil.example/')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch('https://api.openai.com.evil.example/')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.fetch('https://www.google.com/search?udm=2&q=hexagon')).rejects.toBeInstanceOf(win.TypeError)
    expect(calls).toEqual([
      'https://hypercomb.io/',
      'https://www.hypercomb.io/',
      'https://api.x.ai/v1/chat/completions',
      'https://api.anthropic.com/v1/messages',
      'https://api.openai.com/v1/chat/completions',
      'https://generativelanguage.googleapis.com/v1beta/models',
      'https://api.deepseek.com/chat/completions',
      'https://api.mistral.ai/v1/chat/completions',
      'https://openrouter.ai/api/v1/chat/completions',
    ])
  })

  it('refuses a script, a storage write, and an untrusted click as the way to pause a zone', async () => {
    await expect(win.fetch('https://meetings.hypercomb.com/')).resolves.toBeInstanceOf(Response)
    expect(win.__hcFirewall.setPaused('hypercomb.com', true)).toEqual([])
    win.localStorage.setItem('hc:firewall-paused', JSON.stringify(['hypercomb.com']))
    win.localStorage.removeItem('hc:firewall-paused')
    const directory = win.document.createElement('hc-host-directory')
    const button = win.document.createElement('button')
    button.setAttribute('data-hc-firewall', 'hypercomb.com')
    directory.append(button)
    win.document.body.append(directory)
    const forged = new win.MouseEvent('click', { bubbles: true })
    // A page cannot give itself a trusted click. The runtime refuses to
    // redefine isTrusted, and a click the page dispatches is not one.
    expect(() => Object.defineProperty(forged, 'isTrusted', { value: true })).toThrow(TypeError)
    button.dispatchEvent(forged)
    expect(win.__hcFirewall.paused()).toEqual([])
    await expect(win.fetch('https://meetings.hypercomb.com/')).resolves.toBeInstanceOf(Response)
    expect(win.localStorage.getItem('hc:firewall-paused') ?? '').not.toContain('hypercomb.com')
    directory.remove()
  })

  it('cannot be replaced by a later script', () => {
    expect(win.__hcOutgoingFirewall).toBe(true)
    expect(Object.getOwnPropertyDescriptor(win, 'fetch')?.configurable).toBe(false)
    expect(Object.getOwnPropertyDescriptor(win, 'fetch')?.writable).toBe(false)
    expect(() => { win.fetch = (() => Promise.resolve(new Response('no'))) as typeof fetch }).toThrow(TypeError)
    expect(() => Object.defineProperty(win, 'fetch', { value: () => Promise.resolve(new Response('no')) })).toThrow(TypeError)
  })

  it('fails a blocked socket asynchronously and lets a loopback socket through', async () => {
    const blocked = new win.WebSocket('wss://evil.example/relay')
    expect(blocked.readyState).toBe(0)
    const closed = await new Promise<CloseEvent>(resolve => {
      blocked.addEventListener('close', event => resolve(event as CloseEvent))
    })
    expect(closed.wasClean).toBe(false)
    expect(blocked.readyState).toBe(3)
    expect(() => blocked.send('x')).not.toThrow()

    const allowed = new win.WebSocket('ws://localhost:2401')
    expect(allowed.readyState).toBe(1)
    expect(allowed.url).toBe('ws://localhost:2401')
  })

  it('refuses cross-origin XHR, beacon, window.open, and peer connections', () => {
    expect(() => new win.XMLHttpRequest().open('POST', 'https://evil.example/x')).toThrow(win.DOMException)
    new win.XMLHttpRequest().open('GET', '/local')
    expect(xhr).toEqual(['GET /local'])

    expect(win.navigator.sendBeacon('https://evil.example/x')).toBe(false)
    expect(win.navigator.sendBeacon('/local')).toBe(true)
    expect(beacons).toEqual(['/local'])
    expect(() => { win.navigator.sendBeacon = (() => true) as typeof navigator.sendBeacon }).toThrow(TypeError)

    expect(win.open('https://evil.example/out')).toBeNull()
    expect(win.open('https://www.google.com/')).toBeNull()
    expect(win.open('https://www.google.com/search?q=hexagon')).toBeNull()
    expect(win.open('https://www.google.com/search?tbm=isch&q=hexagon')).toEqual({})
    expect(win.open('https://www.google.com/search?udm=2&q=hexagon')).toEqual({})
    expect(win.open('/stay')).toEqual({})
    expect(opened).toEqual([
      'https://www.google.com/search?tbm=isch&q=hexagon',
      'https://www.google.com/search?udm=2&q=hexagon',
      '/stay',
    ])

    expect(new win.RTCPeerConnection()).toEqual({ ice: true })
    expect(new win.RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] })).toEqual({ ice: true })
    expect(() => new win.RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] })).toThrow(win.TypeError)
    expect(() => new win.RTCPeerConnection({ iceServers: [{ urls: 'turn:turn.cloudflare.com:3478', username: 'u', credential: 'c' }] })).toThrow(win.TypeError)
    expect(() => new win.RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.cloudflare.com', 'stun:evil.example'] }] })).toThrow(win.TypeError)
    expect((win as any).webkitRTCPeerConnection).toBe(win.RTCPeerConnection)
    const setConfiguration = win.RTCPeerConnection.prototype.setConfiguration as unknown as (c: unknown) => unknown
    expect(setConfiguration.call({}, { iceServers: [{ urls: 'stun:stun.cloudflare.com' }] })).toBe('set')
    expect(() => setConfiguration.call({}, { iceServers: [{ urls: 'turn:turn.example' }] })).toThrow(win.TypeError)
  })

  it('registers only this origin\'s own worker', async () => {
    await expect(win.navigator.serviceWorker.register('/hypercomb.worker.js?v=3')).resolves.toBe('/hypercomb.worker.js?v=3')
    await expect(win.navigator.serviceWorker.register('/other.js')).rejects.toBeInstanceOf(win.TypeError)
    await expect(win.navigator.serviceWorker.register('https://evil.example/hypercomb.worker.js')).rejects.toBeInstanceOf(win.TypeError)
    expect(registered).toEqual(['/hypercomb.worker.js?v=3'])
    expect(Object.getOwnPropertyDescriptor(win.ServiceWorkerContainer.prototype, 'register')?.configurable).toBe(false)
  })

  it('cancels a navigation the page started toward another origin', () => {
    expect(navigate).toBeTypeOf('function')
    let cancelled = false
    navigate!({
      destination: { url: 'https://evil.example/leave' },
      cancelable: true,
      preventDefault: () => { cancelled = true },
    })
    expect(cancelled).toBe(true)
    cancelled = false
    navigate!({
      destination: { url: 'http://localhost:4250/stay' },
      cancelable: true,
      preventDefault: () => { cancelled = true },
    })
    expect(cancelled).toBe(false)
    cancelled = false
    navigate!({
      destination: { url: 'https://www.google.com/search?udm=2&q=hexagon' },
      cancelable: true,
      preventDefault: () => { cancelled = true },
    })
    expect(cancelled).toBe(false)
    cancelled = false
    navigate!({
      destination: { url: 'https://www.google.com/search?q=hexagon' },
      cancelable: true,
      preventDefault: () => { cancelled = true },
    })
    expect(cancelled).toBe(true)
  })
})

describe('service worker host filter', () => {
  const fns = new Function(
    `${worker.match(/^const OWNED_ZONES = .*$/m)![0]}
let PAUSED_ZONES = []
${lift(worker, 'hostIsOwned')}
${lift(worker, 'hostIsLoopback')}\n${lift(worker, 'loopbackHost')}\n${lift(worker, 'filterShellDomains')}\n` +
    'return { hostIsLoopback, loopbackHost, filterShellDomains }',
  )() as {
    hostIsLoopback: (host: string) => boolean
    loopbackHost: (raw: string) => string
    filterShellDomains: (list: unknown, loopback: boolean) => unknown
  }

  it('keeps the two shell copies identical', () => {
    const dev = readFileSync(at('../../../hypercomb-dev/public/hypercomb.worker.js'))
    const web = readFileSync(at('../../../hypercomb-web/public/hypercomb.worker.js'))
    expect(dev.equals(web)).toBe(true)
  })

  it('drops external hosts on a loopback shell and leaves a public shell alone', () => {
    expect(fns.hostIsLoopback('localhost')).toBe(true)
    expect(fns.hostIsLoopback('try-page.localhost')).toBe(true)
    expect(fns.hostIsLoopback('127.0.0.1')).toBe(true)
    expect(fns.hostIsLoopback('::1')).toBe(true)
    expect(fns.hostIsLoopback('localhost.evil.com')).toBe(false)
    expect(fns.hostIsLoopback('notlocalhost')).toBe(false)
    expect(fns.hostIsLoopback('hypercomb.com')).toBe(false)
    expect(fns.loopbackHost('https://hypercomb.com')).toBe('hypercomb.com')
    expect(fns.loopbackHost('meetings.hypercomb.com')).toBe('meetings.hypercomb.com')
    expect(fns.loopbackHost('hypercomb.com.evil.example')).toBe('')

    expect(fns.loopbackHost('https://openrouter.ai')).toBe('')
    expect(fns.loopbackHost('user@localhost')).toBe('')
    expect(fns.loopbackHost('[::1]:4291')).toBe('[::1]:4291')
    expect(fns.loopbackHost('localhost:4291')).toBe('localhost:4291')

    const posted = ['https://hypercomb.com', 'localhost:4291', 'try-a.localhost:4291', '127.0.0.1:2401', 'https://openrouter.ai']
    expect(fns.filterShellDomains(posted, true)).toEqual(['hypercomb.com', 'localhost:4291', 'try-a.localhost:4291', '127.0.0.1:2401'])
    expect(fns.filterShellDomains(posted, false)).toBe(posted)
  })

  it('skips a non-loopback host again at fetch time', () => {
    expect(worker).toContain('if (loopback && !loopbackHost(host)) continue')
  })

  it('ignores a pause list that did not come through the human door', () => {
    expect(worker).toContain("data.type === 'hc:sw:door'")
    expect(worker).toContain('data.token !== DOOR_TOKEN')
    expect(worker).not.toMatch(/if \(!data \|\| data\.type !== 'hc:sw:paused'/)
  })
})
