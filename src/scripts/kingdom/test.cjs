// Local by default. --live opens two disposable browser identities on the game site.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const sha = value => createHash('sha256').update(value).digest('hex')
async function run() {
  let worker, browser
  let url = 'https://solomons-kingdom.jwize.com/'
  const errors = [], players = []
  try {
    if (!process.argv.includes('--live')) {
      const { Miniflare, Response } = require(path.resolve(path.dirname(process.env.KINGDOM_WRANGLER), '../../miniflare'))
      worker = new Miniflare({
        modules: true, scriptPath: 'worker.mjs', compatibilityDate: '2026-05-01',
        durableObjects: { HIVE: { className: 'KingdomHive', useSQLite: true } },
        ratelimits: { EDITS: { namespace_id: '86324', simple: { limit: 30, period: 60 } } },
        serviceBindings: { ASSETS: req => {
          const js = new URL(req.url).pathname === '/game.js'
          return new Response(fs.readFileSync(js ? 'public/game.js' : 'public/index.html'), { headers: { 'Content-Type': js ? 'application/javascript' : 'text/html' } })
        } },
      })
      url = (await worker.ready).origin + '/'
    }
    browser = await chromium.launch({ channel: 'chrome', headless: true })
    async function player(tool) {
      const p = await browser.newPage({ viewport: { width: 1150, height: 790 } })
      p.setDefaultTimeout(12000)
      p.on('pageerror', e => { errors.push(e.message); console.log('Page error', e.message.slice(0, 240)) })
      p.on('console', m => { if (m.type() === 'error') console.log('Browser', m.text().slice(0,160)) })
      p.on('response', r => { if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname.slice(0,25)) })
      const click = name => p.getByRole('button', { name, exact: true }).click()
      const tap = async col => {
        const b = await p.locator('.sol-canvas').boundingBox()
        await p.mouse.click(b.x + (col + .5) * b.width / 20, b.y + 2.5 * b.height / 13)
      }
      const me = { p, tap, click }
      players.push(me)
      p.on('request', req => {
        if (req.method() !== 'POST' || new URL(req.url()).pathname !== '/contribute') return
        const { event, atoms } = req.postDataJSON()
        me.key = event.pubkey
        const sig = JSON.parse(event.content).roots['pool:solomon:patch']
        if (sig) me.block = JSON.parse(atoms[sig]).members[0]
      })
      await p.goto(url + '#build')
      await p.locator('.sol-tool[title^="' + tool + '"]').click()
      await tap(3)
      await click('Community')
      await click('Share area')
      await tap(3); await tap(4)
      await click('Publish area')
      await p.locator('.sol-status').filter({ hasText: 'Published on' }).waitFor()
      assert.ok(me.key && me.block)
      return me
    }
    const a = await player('Grey wall'), b = await player('Wright-stone')
    assert.notEqual(a.key, b.key)
    console.log('Verified two signed contributions at', url, a.key.slice(0,8), b.key.slice(0,8))
    async function island(me, other) {
      await me.p.goto(url + '?island')
      await me.p.locator('.sol-adventure').waitFor()
      await me.p.locator('.sol-rpg-patch[data-sig="' + other.block + '"]').first().waitFor({state:'attached'})
      await me.p.locator('.sol-rpg-secrets').click()
      await me.p.getByText(/Waystones ·/).first().waitFor()
      await me.p.keyboard.press('Escape')
    }
    await b.p.setViewportSize({ width: 390, height: 844 })
    await island(b, a)
    const quest = await b.p.locator('.sol-card').boundingBox()
    const dial = await b.p.locator('.sol-rpg-hud').boundingBox()
    assert.ok(quest.x + quest.width <= dial.x, 'quest should leave the Waystones control clear')
    const old = a.block
    await a.tap(4)
    await a.p.waitForResponse(r => r.url().endsWith('/contribute') && r.ok())
    await a.p.locator('.sol-status').filter({ hasText: 'Published on' }).waitFor()
    assert.notEqual(a.block, old)
    await b.p.locator('.sol-rpg-patch[data-sig="' + a.block + '"]').first().waitFor({state:'attached',timeout:45000})
    assert.equal(await b.p.locator('.sol-rpg-patch[data-sig="' + old + '"]').count(), 0)
    await island(a, b)
    console.log('Verified reciprocal island previews and live second stroke')
    assert.deepEqual(errors, [])
  } finally {
    for (const me of players) {
      if (!me.key) continue
      try {
        await me.p.goto(url + '?withdraw#build')
        await me.click('Community')
        await me.click('Withdraw')
        await me.click('Withdraw patch')
        await me.p.locator('.sol-status').filter({ hasText: 'Withdrawn' }).waitFor()
        const response = await me.p.request.get(url + sha('pool:solomon:patch') + '/?held')
        assert.ok(response.ok())
        assert.ok(!(await response.text()).includes(me.key))
        console.log('Verified withdrawal',me.key.slice(0,8))
      } catch (e) { console.error('Withdrawal failure',e.message.slice(0,240)); process.exitCode = 1 }
    }
    await browser?.close()
    await worker?.dispose()
  }
}
run().catch(e => { console.error(e.message.slice(0,600)); process.exitCode = 1 })
