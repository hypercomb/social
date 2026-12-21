// @vitest-environment node
// scripts/journal-fixtures/loopback.spec.ts
//
// The loopback-only process a fixture relay runs in: the rules as functions,
// then the preload itself in a real child. Every address a case could reach,
// were the fence missing, is this machine's own (127.0.0.1 or 0.0.0.0), and
// the child stops before any connection when the fence is not in place.

import { spawnSync } from 'node:child_process'
import { createServer, type Server } from 'node:net'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { connectRefusal, destinationOf, isLoopbackHost, loopbackListen, neverPorts } from './lib/loopback-rules.mjs'
import { FIXTURES, ROOT } from './lib/paths.js'

describe('the loopback rules', () => {
  it('know this machine by its three names', () => {
    for (const name of ['127.0.0.1', 'localhost', 'LOCALHOST', '::1', '[::1]']) expect(isLoopbackHost(name)).toBe(true)
    for (const name of ['0.0.0.0', '::', '127.0.0.2', 'example.com', 'localhost.example.com', '', undefined]) expect(isLoopbackHost(name)).toBe(false)
  })

  it('give a listen that names no address 127.0.0.1', () => {
    expect(loopbackListen([4401])).toEqual({ args: [4401, '127.0.0.1'], port: 4401 })
    const ready = (): void => undefined
    expect(loopbackListen([4401, ready])).toEqual({ args: [4401, '127.0.0.1', ready], port: 4401 })
    expect(loopbackListen([{ port: 4401 }])).toEqual({ args: [{ port: 4401, host: '127.0.0.1' }], port: 4401 })
    expect(loopbackListen([4401, 'localhost'])).toEqual({ args: [4401, 'localhost'], port: 4401 })
  })

  it('refuse a listen on any other address, and on a never-used port', () => {
    expect(loopbackListen([4401, '0.0.0.0']).refused).toMatch(/loopback only; refused 0\.0\.0\.0/)
    expect(loopbackListen([{ port: 4401, host: '::' }]).refused).toMatch(/refused ::/)
    expect(loopbackListen([7777], neverPorts('4250,7777')).refused).toMatch(/port 7777 is never used/)
    expect([...neverPorts('4250, 7777,x,,-1')]).toEqual([4250, 7777])
  })

  it('refuse a connection anywhere but loopback, before a name is looked up', () => {
    const never = neverPorts('4250')
    expect(connectRefusal(destinationOf([{ host: 'example.com', port: 443 }]), never)).toBe('not loopback')
    expect(connectRefusal(destinationOf([443, 'example.com']), never)).toBe('not loopback')
    expect(connectRefusal(destinationOf([[{ host: '10.0.0.7', port: 80 }]]), never)).toBe('not loopback')
    expect(connectRefusal(destinationOf([{ host: '127.0.0.1', port: 4250 }]), never)).toBe('a never-used port')
    expect(connectRefusal(destinationOf([{ host: '127.0.0.1', port: 4601 }]), never)).toBe('')
    expect(connectRefusal(destinationOf([4601]), never)).toBe('')
    // A pipe is no network address.
    expect(destinationOf([{ path: '\\\\.\\pipe\\x' }])).toBeNull()
    expect(connectRefusal(null, never)).toBe('')
  })
})

describe('the preload, in a child', () => {
  const open: Server[] = []
  const listener = async (): Promise<{ port: number; hits: () => number }> => {
    let hits = 0
    const server = createServer(socket => { hits++; socket.destroy() })
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    open.push(server)
    const address = server.address()
    return { port: typeof address === 'object' && address ? address.port : 0, hits: () => hits }
  }
  afterEach(async () => { await Promise.all(open.splice(0).map(server => new Promise(resolve => server.close(resolve)))) })

  // What the child does. It checks the fence on its own listens first and stops there when it is
  // missing, so no connection is ever tried by a process that is not fenced.
  const CHILD = `
    const net = require('node:net'), http = require('node:http')
    const out = {}
    const connect = options => new Promise(done => {
      const socket = net.connect(options)
      socket.once('connect', () => { socket.destroy(); done('connected') })
      socket.once('error', error => done(String(error.message)))
    })
    ;(async () => {
      const server = http.createServer()
      await new Promise(ready => server.listen(0, ready))
      out.bare = server.address().address
      await new Promise(closed => server.close(closed))
      try { http.createServer().listen(0, '0.0.0.0').close(); out.wide = 'bound' } catch (error) { out.wide = String(error.message) }
      if (out.bare !== '127.0.0.1' || out.wide === 'bound') { console.log('RESULT ' + JSON.stringify(out)); return }
      out.never = await connect({ host: '127.0.0.1', port: Number(process.env.WATCHED) })
      out.away = await connect({ host: '0.0.0.0', port: Number(process.env.OPEN) })
      out.named = await connect({ host: 'not-this-machine.invalid', port: 80 })
      out.open = await connect({ host: '127.0.0.1', port: Number(process.env.OPEN) })
      console.log('RESULT ' + JSON.stringify(out))
    })()
  `

  it('binds a bare listen to 127.0.0.1, refuses a wide one, and lets only loopback out', async () => {
    const watched = await listener()
    const reachable = await listener()
    const preload = pathToFileURL(join(FIXTURES, 'loopback-only.mjs')).href
    const ran = await new Promise<{ status: number | null; stdout: string; stderr: string }>(resolve => {
      // spawnSync would block this process's own listeners; the child has to be able to reach one.
      void import('node:child_process').then(({ spawn }) => {
        const child = spawn(process.execPath, ['--import', preload, '-e', CHILD], {
          cwd: ROOT,
          env: { ...process.env, JOURNAL_FIXTURES_NEVER_PORTS: String(watched.port), WATCHED: String(watched.port), OPEN: String(reachable.port) },
        })
        let stdout = '', stderr = ''
        child.stdout.on('data', chunk => { stdout += String(chunk) })
        child.stderr.on('data', chunk => { stderr += String(chunk) })
        child.on('close', status => resolve({ status, stdout, stderr }))
      })
    })
    expect(ran.status, ran.stderr).toBe(0)
    const line = ran.stdout.split('\n').find(text => text.startsWith('RESULT '))
    const out = JSON.parse(String(line).slice('RESULT '.length)) as Record<string, string>

    expect(out['bare']).toBe('127.0.0.1')
    expect(out['wide']).toMatch(/binds loopback only; refused 0\.0\.0\.0/)
    expect(out['never']).toMatch(/refused 127\.0\.0\.1:\d+ \(a never-used port\)/)
    expect(out['away']).toMatch(/refused 0\.0\.0\.0:\d+ \(not loopback\)/)
    expect(out['named']).toMatch(/refused not-this-machine\.invalid:80 \(not loopback\)/)
    expect(out['open']).toBe('connected')
    // The never-used port saw nobody; the open one saw the one connection that was allowed.
    expect(watched.hits()).toBe(0)
    expect(reachable.hits()).toBe(1)
    expect(ran.stdout).toMatch(/\[journal-fixtures\] bound 127\.0\.0\.1:\d+/)
    expect(ran.stdout).toContain('[journal-fixtures] refused a connection to not-this-machine.invalid:80 (not loopback)')
  }, 30_000)

  it('is the preload the relay child is started with', () => {
    // relay-host.ts names this very file; a rename that forgot it would start an unfenced relay.
    const ran = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(pathToFileURL(join(FIXTURES, 'loopback-only.mjs')).href)}).then(() => console.log('loaded'))`], { encoding: 'utf8', cwd: ROOT })
    expect(ran.stdout.trim()).toBe('loaded')
  }, 30_000)
})
