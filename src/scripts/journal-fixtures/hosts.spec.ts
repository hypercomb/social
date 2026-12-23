// @vitest-environment node
// scripts/journal-fixtures/hosts.spec.ts
//
// The two fixture hosts, for real: the relay as a child process, the worker's
// own code over node:http, both on ports the system handed out, started,
// proved and stopped. Then the worker's fence on its own, with the network
// stood in for by a recorder, so nothing a case names can be reached.

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { beatFile, beating, clearRun, holderAnswers, pidExists, proveHolder, stateFile, stopFile, stopHolder, type HostsState } from './lib/holder.js'
import { proveRowAcrossHosts } from './lib/host-proof.js'
import { freePort, startFixtureHosts, type FixtureHosts } from './lib/hosts.js'
import { fixtureKeys, type FixtureKey } from './lib/keys.js'
import { memoryBucket, memoryNamespace } from './lib/memory-bindings.js'
import { nativeImport } from './lib/native-import.js'
import { loadPortTable, probePort } from './lib/ports.js'
import { specScratch, type SpecScratch } from './lib/spec-scratch.js'
import { bundleWorker, type WorkerBundle } from './lib/worker-bundle.js'
import { HOLDER_PATH, startWorker } from './lib/worker-host.js'

let own: SpecScratch
let keys: FixtureKey[]
let bundle: WorkerBundle
beforeAll(async () => {
  own = specScratch('hosts')
  keys = fixtureKeys().keys
  bundle = await bundleWorker()
}, 60_000)
afterAll(() => own.done())

describe('the two fixture hosts', () => {
  let hosts: FixtureHosts | null = null
  afterAll(async () => { await hosts?.stop().catch(() => undefined) })

  it('start on loopback, carry a row from one origin to the other, and stop clean', async () => {
    const table = loadPortTable()
    const relayPort = await freePort()
    const workerPort = await freePort()
    const dir = join(own.dir, 'run')
    hosts = await startFixtureHosts({ relayPort, workerPort, keys, dir, bundle })

    // Two origins, both this machine, named differently on purpose.
    expect(hosts.relay.origin).toBe(`http://127.0.0.1:${relayPort}`)
    expect(hosts.worker.origin).toBe(`http://localhost:${workerPort}`)
    expect(hosts.worker.addresses[0]).toBe(`127.0.0.1:${workerPort}`)
    expect(hosts.relay.exited()).toBe(false)
    // The relay child said where it really bound: loopback, not relay.js's every-interface default.
    expect(hosts.relay.tail(40)).toContain(`[journal-fixtures] bound 127.0.0.1:${relayPort}`)
    // Its files are under the spec's scratch folder and nowhere else.
    expect(hosts.relay.contentDir).toBe(join(dir, 'relay-content'))

    const proof = await proveRowAcrossHosts(hosts, keys, { label: 'hosts.spec' })
    expect(proof.checks.filter(check => !check.ok)).toEqual([])
    expect(proof.ok).toBe(true)
    const names = proof.checks.map(check => check.name)
    expect(names).toContain('the row is read back from the relay origin, and hashes to its name')
    expect(names).toContain('a key the worker does not know is refused there')
    expect(names).toContain('NOT PROVED, shown: a row posted to the relay is not carried to the worker on loopback')

    // Neither host tried to leave loopback while it worked.
    expect(hosts.relay.refused).toEqual([])
    expect(hosts.worker.refused).toEqual([])

    await hosts.stop()
    expect(hosts.relay.exited()).toBe(true)
    expect((await probePort(relayPort, table)).state).toBe('free')
    expect((await probePort(workerPort, table)).state).toBe('free')
    expect(existsSync(join(dir, 'relay.log'))).toBe(true)
    hosts = null
  }, 120_000)

  it('refuse to start on a never-used port or outside the scratch root', async () => {
    const free = await freePort()
    await expect(startFixtureHosts({ relayPort: 7777, workerPort: free, keys, dir: join(own.dir, 'never'), bundle })).rejects.toThrow(/port 7777 is never used/)
    await expect(startFixtureHosts({ relayPort: free, workerPort: 4250, keys, dir: join(own.dir, 'never'), bundle })).rejects.toThrow(/port 4250 is never used/)
    await expect(startFixtureHosts({ relayPort: free, workerPort: free + 1, keys, dir: join(process.cwd(), 'relay-here'), bundle })).rejects.toThrow(/only under the ignored scratch root/)
    await expect(startWorker({ port: 4297, publisher: keys[1]!.pubkey, bundle })).rejects.toThrow(/port 4297 is never used/)
  })
})

// WHO HOLDS THE HOSTS (lib/holder.ts). Every process here is the spec's own child, on a port the
// system handed out: a stand-in for "anything else that now has the pid a stale state names".
describe('the holder of a seat, proved and never guessed', () => {
  const children: ChildProcess[] = []
  afterEach(() => { for (const child of children.splice(0)) if (child.exitCode === null) child.kill() })

  /** A plain process that is nothing of the fixture's: what a reused pid would belong to. */
  const bystander = (): ChildProcess => {
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore', windowsHide: true })
    children.push(child)
    return child
  }

  /**
   * A fake holder: answers HOLDER_PATH with its own pid and the nonce, and beats. `ignore` keeps
   * beating through a stop; `wedge` stops beating once the stop file is there, and stays.
   */
  const fakeHolder = async (dir: string, port: number, nonce: string, mode: 'ignore' | 'wedge'): Promise<ChildProcess> => {
    const code = `
      const http = require('node:http'), fs = require('node:fs'), path = require('node:path')
      const [port, dir, nonce, mode, holderPath] = process.argv.slice(1)
      http.createServer((req, res) => {
        if (req.url !== holderPath) { res.writeHead(404); res.end(); return }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ fixture: 'journal-fixtures', seat: 'spec', ordinal: 0, pid: process.pid, nonce }))
      }).listen(Number(port), '127.0.0.1')
      const beat = setInterval(() => {
        if (mode === 'wedge' && fs.existsSync(path.join(dir, 'stop'))) { clearInterval(beat); return }
        fs.writeFileSync(path.join(dir, 'beat'), process.pid + ' ' + nonce + ' ' + Date.now())
      }, 100)`
    const child = spawn(process.execPath, ['-e', code, String(port), dir, nonce, mode, HOLDER_PATH], { stdio: 'ignore', windowsHide: true })
    children.push(child)
    const state = stateOf(child.pid ?? 0, port, nonce)
    for (let tries = 0; tries < 100 && !(await holderAnswers(state, port)); tries++) await new Promise(resolve => setTimeout(resolve, 100))
    return child
  }

  const stateOf = (pid: number, port: number, nonce: string): HostsState => ({
    seat: 'spec', ordinal: 0, pid, nonce, started: new Date().toISOString(),
    relay: { origin: '', zone: '', port: 0, pid: 0, writers: [] },
    worker: { origin: `http://localhost:${port}`, zone: '', port, addresses: [], publisher: '', friends: [], curves: '' },
  })
  const runDirOf = (name: string): string => { const dir = join(own.dir, 'holder', name); mkdirSync(dir, { recursive: true }); return dir }
  const writeState = (dir: string, state: HostsState): void => { writeFileSync(stateFile(dir), JSON.stringify(state)) }

  it('is answered by its worker at a fixture-only path, and only when the worker was given one', async () => {
    const nonce = 'a'.repeat(32)
    const identity = { fixture: 'journal-fixtures', seat: 'spec', ordinal: 0, pid: process.pid, nonce }
    const worker = await startWorker({ port: 0, publisher: keys[1]!.pubkey, bundle, holder: () => identity })
    const plain = await startWorker({ port: 0, publisher: keys[1]!.pubkey, bundle })
    try {
      const said = await fetch(`http://127.0.0.1:${worker.port}${HOLDER_PATH}`)
      expect(await said.json()).toEqual(identity)
      expect(await holderAnswers(stateOf(process.pid, worker.port, nonce), worker.port)).toBe(true)
      // Another nonce, another pid, or a port the state does not name: not this holder.
      expect(await holderAnswers(stateOf(process.pid, worker.port, 'b'.repeat(32)), worker.port)).toBe(false)
      expect(await holderAnswers(stateOf(process.pid + 1, worker.port, nonce), worker.port)).toBe(false)
      expect(await holderAnswers(stateOf(process.pid, worker.port, nonce), plain.port)).toBe(false)
      // A worker with no holder leaves the path to worker.js, which knows nothing of it.
      const other = await fetch(`http://127.0.0.1:${plain.port}${HOLDER_PATH}`)
      expect(await other.text()).not.toContain(nonce)
    } finally {
      await worker.stop()
      await plain.stop()
    }
  }, 60_000)

  it('never kills the process a stale state names: the state is removed and that is all', async () => {
    const dir = runDirOf('stale')
    const other = bystander()
    const port = await freePort()
    // The holder died hard; its pid now belongs to something else, and its beat stopped long ago.
    const state = stateOf(other.pid ?? 0, port, 'c'.repeat(32))
    writeState(dir, state)
    writeFileSync(beatFile(dir), `${state.pid} ${state.nonce} ${Date.now() - 60_000}`)
    expect(pidExists(state.pid)).toBe(true)
    expect(beating(dir, state)).toBe(false)
    expect(await proveHolder(dir, state, port)).toBe(false)

    const outcome = await stopHolder(dir, state, { port, gentleMs: 1000, hardMs: 1000 })
    expect(outcome.killed).toBe(false)
    expect(outcome.said.join(' ')).toMatch(/stale .* no process was killed/)
    expect(existsSync(stateFile(dir))).toBe(false)
    expect(existsSync(beatFile(dir))).toBe(false)
    expect(existsSync(stopFile(dir))).toBe(false)
    // The bystander lives on.
    await new Promise(resolve => setTimeout(resolve, 300))
    expect(other.exitCode).toBe(null)
    expect(pidExists(other.pid ?? 0)).toBe(true)
  }, 30_000)

  it('ends a proved holder that does not stop when asked, and nothing else', async () => {
    const dir = runDirOf('ignore')
    const port = await freePort()
    const nonce = 'd'.repeat(32)
    const holder = await fakeHolder(dir, port, nonce, 'ignore')
    const other = bystander()
    const state = stateOf(holder.pid ?? 0, port, nonce)
    writeState(dir, state)
    expect(await proveHolder(dir, state, port)).toBe(true)

    const outcome = await stopHolder(dir, state, { port, gentleMs: 1000, hardMs: 5000 })
    expect(outcome.killed).toBe(true)
    expect(outcome.stopped).toBe(true)
    expect(pidExists(state.pid)).toBe(false)
    expect(existsSync(stateFile(dir))).toBe(false)
    expect(other.exitCode).toBe(null)
  }, 30_000)

  it('leaves alone a proved holder that stops beating, rather than kill a pid it can no longer prove', async () => {
    const dir = runDirOf('wedge')
    const port = await freePort()
    const nonce = 'e'.repeat(32)
    const holder = await fakeHolder(dir, port, nonce, 'wedge')
    const state = stateOf(holder.pid ?? 0, port, nonce)
    writeState(dir, state)

    // Long enough for its last beat to go stale (BEAT_STALE_MS) while it is waited for.
    const outcome = await stopHolder(dir, state, { port, gentleMs: 7000, hardMs: 1000 })
    expect(outcome.killed).toBe(false)
    expect(outcome.stopped).toBe(false)
    expect(outcome.said.join(' ')).toMatch(/still there; nothing was killed/)
    expect(holder.exitCode).toBe(null)
    expect(pidExists(state.pid)).toBe(true)
    clearRun(dir)
  }, 30_000)
})

describe("the worker's bundle", () => {
  it('is kept under the hash of its bytes, in the scratch root', () => {
    expect(bundle.file.startsWith(join(own.dir, 'bundle'))).toBe(true)
    expect(bundle.file).toMatch(/worker-[0-9a-f]{16}\.mjs$/)
    expect(readdirSync(join(own.dir, 'bundle')).filter(name => name.includes('.part-'))).toEqual([])
    expect(['worker-install', 'shared-install', 'adapter']).toContain(bundle.curves)
  })

  it('routes every fetch of the worker through a fence that passes loopback only', async () => {
    const module = await nativeImport(`${pathToFileURL(bundle.file).href}?spec=${Date.now()}`) as {
      __setJournalFixtureFence(fence: { self: number[]; refused: { url: string; why: string }[] }): void
      __journalFixtureFencedFetch(input: string | URL, init?: RequestInit): Promise<Response>
    }
    const refused: { url: string; why: string }[] = []
    module.__setJournalFixtureFence({ self: [4601], refused })

    // The network, stood in for: a fetch that passes the fence lands here and goes no further.
    const sent: string[] = []
    const network = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => { sent.push(String(input)); return new Response('stood in') })
    try {
      await expect(module.__journalFixtureFencedFetch('https://relay.example.com/abc')).rejects.toThrow(/reaches loopback only; refused https:\/\/relay\.example\.com \(not loopback\)/)
      await expect(module.__journalFixtureFencedFetch(new URL('http://192.168.1.20:8080/x'))).rejects.toThrow(/not loopback/)
      await expect(module.__journalFixtureFencedFetch('http://localhost:4250/')).rejects.toThrow(/a never-used port/)
      await expect(module.__journalFixtureFencedFetch('http://127.0.0.1:7777/x')).rejects.toThrow(/a never-used port/)
      await expect(module.__journalFixtureFencedFetch('http://localhost:4601/self')).rejects.toThrow(/the fixture worker itself/)
      await expect(module.__journalFixtureFencedFetch('not a url')).rejects.toThrow(/no URL/)
      expect(sent).toEqual([])

      const passed = await module.__journalFixtureFencedFetch('http://127.0.0.1:4401/held')
      expect(await passed.text()).toBe('stood in')
      expect(sent).toEqual(['http://127.0.0.1:4401/held'])
      expect(refused.map(one => one.why)).toEqual(['not loopback', 'not loopback', 'a never-used port', 'a never-used port', 'the fixture worker itself'])
    } finally { network.mockRestore() }
  })
})

describe('the in-memory bindings', () => {
  it('answer as a bucket does: put, head, get, range, a put that must be new, list, delete', async () => {
    const bucket = memoryBucket()
    const bytes = new TextEncoder().encode('0123456789')
    expect(await bucket.head('a')).toBeNull()
    const put = await bucket.put('a', bytes, { httpMetadata: { contentType: 'text/plain' }, customMetadata: { carried: 'zone' } })
    expect(put?.size).toBe(10)
    expect((await bucket.head('a'))?.customMetadata).toEqual({ carried: 'zone' })
    const got = await bucket.get('a')
    expect(await got?.text()).toBe('0123456789')
    expect(await new Response(got?.body).text()).toBe('0123456789')
    expect(await (await bucket.get('a', { range: new Headers({ range: 'bytes=2-4' }) }))?.text()).toBe('234')
    expect(await (await bucket.get('a', { range: { suffix: 3 } }))?.text()).toBe('789')
    await expect(bucket.get('a', { range: new Headers({ range: 'bytes=50-' }) })).rejects.toThrow(/unsatisfiable/)

    expect(await bucket.put('a', 'other', { onlyIf: new Headers({ 'If-None-Match': '*' }) })).toBeNull()
    expect(await (await bucket.get('a'))?.text()).toBe('0123456789')
    await expect(bucket.put('b', 'bytes', { sha256: '00' })).rejects.toThrow(/do not match their sha256/)

    for (const key of ['p/1', 'p/2', 'p/3', 'q/1']) await bucket.put(key, key)
    const first = await bucket.list({ prefix: 'p/', limit: 2 })
    expect(first.objects.map(one => one.key)).toEqual(['p/1', 'p/2'])
    expect(first.truncated).toBe(true)
    const rest = await bucket.list({ prefix: 'p/', limit: 2, cursor: first.cursor })
    expect(rest.objects.map(one => one.key)).toEqual(['p/3'])
    expect(rest.truncated).toBe(false)
    await bucket.delete(['p/1', 'p/2'])
    await bucket.delete('a')
    expect([...bucket.objects.keys()].sort()).toEqual(['p/3', 'q/1'])
  })

  it('answer as a namespace does', async () => {
    const kv = memoryNamespace()
    expect(await kv.get('k')).toBeNull()
    await kv.put('grant:a', '{"n":1}')
    await kv.put('other', 'x')
    expect(await kv.get('grant:a')).toBe('{"n":1}')
    expect(await kv.get('grant:a', 'json')).toEqual({ n: 1 })
    expect(await kv.get('grant:a', { type: 'json' })).toEqual({ n: 1 })
    expect((await kv.list({ prefix: 'grant:' })).keys).toEqual([{ name: 'grant:a' }])
    await kv.delete('grant:a')
    expect(await kv.get('grant:a')).toBeNull()
  })
})
