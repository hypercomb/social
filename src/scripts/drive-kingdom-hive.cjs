// From src, run node scripts/drive-kingdom-hive.cjs. Two fresh browser
// contexts share only the HTTP worker. The worker's storage dies on exit.
const { chromium } = require('playwright')
const { buildSync } = require('esbuild')
const { spawn } = require('node:child_process')
const { createServer } = require('node:http')
const { once } = require('node:events')
const assert = require('node:assert/strict')
const path = require('node:path')
const root = path.resolve(__dirname, '..')
const modules = path.dirname(path.dirname(require.resolve('esbuild/package.json')))
const bundle = opts => buildSync({
  absWorkingDir: root, bundle: true, write: false, nodePaths: [modules],
  alias: { '@hypercomb/core': './hypercomb-core/src/index.ts', '@hypercomb/shared': './hypercomb-shared', '@hypercomb/runtime': './hypercomb-runtime/src' },
  ...opts,
}).outputFiles[0].text

const client = bundle({ platform: 'browser', stdin: { resolveDir: root, contents: `
  import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure'
  import { WALL, BRICK } from './hypercomb-essentials/src/games/solomon/rooms/room-format.ts'
  window.tiles = { WALL, BRICK }
  import { SignatureService } from '@hypercomb/core'
  import { hostSyncService } from './hypercomb-essentials/src/sharing/host-sync.service.ts'
  import { SolomonOverlay } from './hypercomb-essentials/src/games/solomon/shell/designer-overlay.ts'
  import { SolomonLabyrinthOverlay } from './hypercomb-essentials/src/games/solomon/shell/overlay.ts'
  import { RpgOverworldView } from './hypercomb-essentials/src/games/solomon/shell/rpg-overworld-view.ts'
  import { patchExchange } from './hypercomb-essentials/src/games/solomon/hive/patch-pool.ts'
  const sk = generateSecretKey()
  const pubkey = window.playerKey = getPublicKey(sk)
  const heap = new Map()
  const store = {
    async putResource(blob) {
      const sig = await SignatureService.sign(await blob.arrayBuffer())
      heap.set(sig, blob)
      return sig
    },
    async getResourceLocal(sig) { return heap.get(sig) },
    async getResource(sig) { return heap.get(sig) },
  }
  const services = {
    '@diamondcoreprocessor.com/NostrSigner': {
      getPublicKeyHex: async () => pubkey, knownPublicKeyHex: async () => pubkey,
      signEvent: async event => finalizeEvent(event, sk),
    },
    '@hypercomb.social/Store': store,
    '@diamondcoreprocessor.com/HostSyncService': { ...hostSyncService,
      publicHostDomain: () => location.host, publishAtoms: hostSyncService.publishAtoms },
  }
  window.ioc = { get: key => services[key], register() {}, whenReady(key, ready) { if (services[key]) ready(services[key]) } }
  for (const [name, C] of [['view', RpgOverworldView], ['room', SolomonOverlay]]) {
    const mount = C.prototype.mount
    C.prototype.mount = function(...args) { window[name] = this; return mount.apply(this, args) }
  }
  window.exchange = patchExchange()
  window.design = () => new SolomonOverlay(() => window.room.unmount()).mount()
  window.explore = () => {
    window.game = new SolomonLabyrinthOverlay(() => window.game.unmount())
    window.game.mount()
  }
` } })

async function run() {
  const worker = bundle({ platform: 'node', format: 'cjs', entryPoints: ['scripts/local-content-host.mjs'] })
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  const origin = 'http://localhost:' + port
  const host = spawn(process.execPath, ['-', String(port)], { stdio: ['pipe', 'pipe', 'inherit'] })
  host.stdin.end(worker)
  let browser
  try {
    await Promise.race([once(host.stdout, 'data'), once(host, 'exit').then(() => { throw Error('worker exited') })])
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    const errors = []
    async function player(primary) {
      const p = await browser.newPage({ viewport: { width: 1150, height: 790 } })
      p.setDefaultTimeout(8000)
      p.on('pageerror', e => errors.push(e.message))
      await p.route(origin + '/game', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }))
      await p.goto(origin + '/game')
      await p.addScriptTag({ content: client })
      const pubkey = await p.evaluate(() => window.playerKey)
      assert.match(pubkey, /^[0-9a-f]{64}$/)
      if (primary) {
        const res = await fetch(origin + '/__bind', { method: 'POST', body: JSON.stringify({ zone: 'localhost', pubkey }) })
        assert.ok(res.ok)
      }
      const click = name => p.getByRole('button', { name, exact: true }).click()
      const tap = async col => {
        const b = await p.locator('.sol-canvas').boundingBox()
        await p.mouse.click(b.x + (col + .5) * b.width / 20, b.y + 2.5 * b.height / 13)
      }
      return { p, pubkey, click, tap }
    }
    const a = await player(true), b = await player(false)
    assert.notEqual(a.pubkey, b.pubkey)
    async function publish({ p, tap, click }, tool) {
      await p.evaluate(() => window.design())
      await p.locator('.sol-tool[title^="' + tool + '"]').click()
      await tap(3)
      await click('Community')
      await click('Share area')
      await tap(3); await tap(4)
      await click('Publish area')
      await p.waitForFunction(() => /Published|Changes queued/.test(window.exchange.status))
      return p.evaluate(() => window.exchange.status)
    }
    const [listed, guest] = await Promise.all([publish(a, 'Grey wall'), publish(b, 'Wright-stone')])
    assert.match(listed, /^Published/)
    assert.match(guest, /Check publishing access/)
    assert.deepEqual(await a.p.evaluate(async () => (await window.exchange.browse()).map(p => p.pubkey)), [a.pubkey])
    console.log('Upload-only guest correctly reported as unlisted')
    // The operator approves player B. The next stroke publishes the area.
    const approval = await fetch(origin + '/__bind', { method: 'POST', body: JSON.stringify({ zone: 'localhost', pubkey: b.pubkey }) })
    assert.ok(approval.ok)
    await b.tap(4)
    await b.p.waitForFunction(() => window.exchange.status.startsWith('Published'))
    for (const [me, other] of [[a,b], [b,a]]) {
      const offers = await me.p.evaluate(async () => (await window.exchange.browse()).map(o => o.pubkey))
      assert.ok(offers.includes(other.pubkey))
      assert.equal(offers.length, 2)
    }
    console.log('Two signed player indexes discovered in both directions')
    async function visit(me, other) {
      const { p } = me
      await p.locator('.sol-close').click()
      await p.evaluate(() => window.explore())
      await p.waitForSelector('.sol-rpg-patch', { state: 'attached' })
      await p.evaluate(() => {
        window.view.model.land('grove-plot')
        window.view.interact('grove-plot')
      })
      const exhibit = p.locator('.sol-rpg-exhibit')
      await exhibit.waitFor()
      if (!(await exhibit.innerText()).includes(other.pubkey.slice(0, 8))) await me.click('Next patch')
      assert.ok((await exhibit.innerText()).includes(other.pubkey.slice(0, 8)))
    }
    async function enter(me, material, count) {
      await me.click('Enter trial')
      const tiles = await me.p.evaluate(({ material, count }) => {
        const engine = window.room.engine
        return Array.from({ length: count }, (_, i) => engine.tileAt(i + 1, 3) === window.tiles[material])
      }, { material, count })
      assert.ok(tiles.every(Boolean), 'other player’s actual blocks in the loft')
      await me.p.keyboard.press('Escape')
    }
    await visit(b, a)
    await enter(b, 'WALL', 1)
    const old = await b.p.evaluate(async key => (await window.exchange.browse()).find(o => o.pubkey === key).sig, a.pubkey)
    await a.tap(4)
    await a.p.waitForFunction(async old => !(await window.exchange.browse()).some(o => o.sig === old), old)
    await b.p.waitForFunction(old => {
      const marks = [...document.querySelectorAll('.sol-rpg-patch')]
      return marks.length === 4 && marks.every(m => m.dataset.sig !== old)
    }, old, { timeout: 45000 })
    await b.p.evaluate(() => window.view.interact('grove-plot'))
    if (!(await b.p.locator('.sol-rpg-exhibit').innerText()).includes(a.pubkey.slice(0, 8))) await b.click('Next patch')
    await enter(b, 'WALL', 2)
    await visit(a, b)
    await enter(a, 'BRICK', 2)
    console.log('Two islands and both lofts verified, including a second block added during play')
    await b.p.evaluate(() => window.view.interact('grove-plot'))
    await a.p.evaluate(() => { window.game.unmount(); window.design() })
    await a.click('Community')
    await a.click('Withdraw')
    await a.click('Withdraw patch')
    await a.p.waitForFunction(() => window.exchange.status.startsWith('Withdrawn'))
    await b.p.waitForFunction(key => {
      const card = document.querySelector('.sol-rpg-exhibit')
      return card?.innerText.includes(key.slice(0, 8)) && card.querySelector('button')?.hidden
    }, b.pubkey, { timeout: 45000 })
    assert.deepEqual(await b.p.evaluate(async () => (await window.exchange.browse()).map(p => p.pubkey)), [b.pubkey])
    console.log('Withdrawal reached the open plot, preserving the other player’s work')
    assert.deepEqual(errors, [])
  } finally {
    host.kill()
    await browser?.close()
  }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
