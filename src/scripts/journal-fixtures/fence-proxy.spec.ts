// @vitest-environment node
// scripts/journal-fixtures/fence-proxy.spec.ts
//
// The seeding browser's only way out: one origin passes, everything else is
// answered 403 on this machine. Both "hosts" here are servers of this spec's
// own on ports the system handed out. The fence only ever connects to the one
// origin it was given, so a name that is not this machine is never looked up.

import { readFileSync } from 'node:fs'
import { createServer, request, type IncomingMessage, type Server } from 'node:http'
import { connect, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { DEV_SHELL_FORWARDED_PATHS, refusedPath, startFenceProxy, type FenceProxy } from './lib/fence-proxy.js'
import { ROOT } from './lib/paths.js'
import { probePort, loadPortTable } from './lib/ports.js'

const open: Server[] = []
let fence: FenceProxy | null = null

const site = async (name: string): Promise<{ port: number; seen: string[] }> => {
  const seen: string[] = []
  const server = createServer((req, res) => { seen.push(`${req.method} ${req.url}`); res.writeHead(200, { 'content-type': 'text/plain' }); res.end(`${name} says ${req.url}`) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  open.push(server)
  return { port: (server.address() as AddressInfo).port, seen }
}

/** A request as a browser sends it to a proxy: the whole URL on the request line. */
const through = (proxyPort: number, url: string): Promise<{ status: number; body: string }> => new Promise((resolve, reject) => {
  const req = request({ host: '127.0.0.1', port: proxyPort, method: 'GET', path: url, headers: { host: new URL(url).host } }, (res: IncomingMessage) => {
    let body = ''
    res.on('data', chunk => { body += String(chunk) })
    res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
  })
  req.on('error', reject)
  req.end()
})

/** A tunnel as a browser asks for one (a WebSocket, anything over TLS), then one plain request down it. */
const tunnel = (proxyPort: number, target: string): Promise<{ status: number; body: string }> => new Promise((resolve, reject) => {
  const socket = connect({ host: '127.0.0.1', port: proxyPort }, () => socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`))
  let text = ''
  let asked = false
  socket.on('data', chunk => {
    text += String(chunk)
    const status = Number(/^HTTP\/1\.1 (\d+)/.exec(text)?.[1] ?? 0)
    if (status !== 200) { if (text.includes('\r\n\r\n')) { socket.destroy(); resolve({ status, body: '' }) } return }
    if (!asked) { asked = true; text = ''; socket.write(`GET /down-the-tunnel HTTP/1.1\r\nHost: ${target}\r\nConnection: close\r\n\r\n`); return }
  })
  socket.on('close', () => resolve({ status: 200, body: text.split('\r\n\r\n').slice(1).join('\r\n\r\n') }))
  socket.on('error', reject)
})

afterEach(async () => {
  await fence?.stop()
  fence = null
  await Promise.all(open.splice(0).map(server => new Promise(resolve => { server.close(resolve); server.closeAllConnections() })))
})

describe('the seeding fence', () => {
  it('passes the one origin it was given', async () => {
    const shell = await site('the shell')
    fence = await startFenceProxy({ host: '127.0.0.1', port: shell.port })
    expect(fence.server).toBe(`http://127.0.0.1:${fence.port}`)
    const answer = await through(fence.port, `http://127.0.0.1:${shell.port}/index.html?x=1`)
    expect(answer).toEqual({ status: 200, body: 'the shell says /index.html?x=1' })
    expect(shell.seen).toEqual(['GET /index.html?x=1'])
    expect(fence.passed.requests).toBe(1)
    expect(fence.refused).toEqual([])
  })

  it('refuses every other origin on this machine and writes it down', async () => {
    const shell = await site('the shell')
    const other = await site('another server')
    fence = await startFenceProxy({ host: '127.0.0.1', port: shell.port })

    const samePortOtherName = await through(fence.port, `http://localhost:${shell.port}/`)
    const otherPort = await through(fence.port, `http://127.0.0.1:${other.port}/secret`)
    const again = await through(fence.port, `http://127.0.0.1:${other.port}/secret-2`)
    const elsewhere = await through(fence.port, 'http://not-this-machine.invalid/font.woff2')
    for (const answer of [samePortOtherName, otherPort, again, elsewhere]) expect(answer.status).toBe(403)
    expect(otherPort.body).toContain(`the seeding reaches 127.0.0.1:${shell.port} only`)

    expect(other.seen).toEqual([])
    expect(shell.seen).toEqual([])
    expect(fence.passed.requests).toBe(0)
    expect(fence.refused).toEqual([
      { target: `http://localhost:${shell.port}`, how: 'request', times: 1 },
      { target: `http://127.0.0.1:${other.port}`, how: 'request', times: 2 },
      { target: 'http://not-this-machine.invalid', how: 'request', times: 1 },
    ])
  })

  it('tunnels to the one origin and to nothing else', async () => {
    const shell = await site('the shell')
    const other = await site('another server')
    fence = await startFenceProxy({ host: 'localhost', port: shell.port })

    const down = await tunnel(fence.port, `localhost:${shell.port}`)
    expect(down.status).toBe(200)
    expect(down.body).toContain('the shell says /down-the-tunnel')
    expect(fence.passed.tunnels).toBe(1)

    expect((await tunnel(fence.port, `localhost:${other.port}`)).status).toBe(403)
    expect((await tunnel(fence.port, 'not-this-machine.invalid:443')).status).toBe(403)
    expect((await tunnel(fence.port, 'localhost:4250')).status).toBe(403)
    expect(other.seen).toEqual([])
    expect(fence.refused.map(one => `${one.how} ${one.target}`)).toEqual([
      `tunnel localhost:${other.port}`, 'tunnel not-this-machine.invalid:443', 'tunnel localhost:4250',
    ])
  })

  it("refuses the paths the shell's own server forwards onward, on the one origin itself", async () => {
    const shell = await site('the shell')
    fence = await startFenceProxy({ host: '127.0.0.1', port: shell.port }, { refusePaths: DEV_SHELL_FORWARDED_PATHS })
    const base = `http://127.0.0.1:${shell.port}`
    for (const path of ['/anthropic/v1/messages', '/claude-bridge-health', '/claude-bridge-health-2411', '/anthropic?x=1']) {
      const answer = await through(fence.port, `${base}${path}`)
      expect(answer.status, path).toBe(403)
      expect(answer.body).toContain('is forwarded by the shell past this machine')
    }
    // A path that only starts with the same letters is the shell's own, and passes.
    expect((await through(fence.port, `${base}/anthropically-named-tile`)).status).toBe(200)
    expect((await through(fence.port, `${base}/`)).status).toBe(200)
    expect(shell.seen).toEqual(['GET /anthropically-named-tile', 'GET /'])
    expect(fence.refused.map(one => one.target).sort()).toEqual([`${base}/anthropic`, `${base}/claude-bridge-health`].sort())
  })

  it("covers every path the dev shell's proxy config forwards (hypercomb-dev/proxy.conf.cjs)", () => {
    // Read as text, never run. Every literal path key there is forwarded somewhere that is not
    // the shell's own page (`^/`, the catch-all that serves the hive, is not a literal path).
    const config = readFileSync(join(ROOT, 'hypercomb-dev', 'proxy.conf.cjs'), 'utf8')
    const forwarded = [...config.matchAll(/^\s*'(\/[^']*)'\s*:\s*\{/gm)].map(match => match[1] ?? '')
    expect(forwarded.length).toBeGreaterThan(0)
    for (const path of forwarded) expect(refusedPath(path, DEV_SHELL_FORWARDED_PATHS), path).not.toBe('')
  })

  it('gives its port back when it stops', async () => {
    const shell = await site('the shell')
    fence = await startFenceProxy({ host: '127.0.0.1', port: shell.port })
    const port = fence.port
    await fence.stop()
    fence = null
    expect((await probePort(port, loadPortTable())).state).toBe('free')
  })
})
