// A MACHINE HOST CARRIES WHAT ITS WRITERS FOLLOW (pools-guests-and-follower-hosts-plan.md,
// B1 + B2, the relay half): only while a writer signed `follow:<zone>` AND a writer
// listed `pool:<meaning>`. The zone here is a plain http server standing in for a
// followed host; `--allow-private-sources` is what lets the relay read a local one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const word = text => sha(Buffer.from(text, 'utf8'))
const freePort = () => new Promise(resolve => {
  const server = createServer()
  server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => resolve(port)) })
})

function auth(secret, url, method, body) {
  const tags = [['u', url], ['method', method]]
  if (body) tags.push(['payload', sha(body)])
  const event = finalizeEvent({ kind: 27235, created_at: Math.floor(Date.now() / 1000), tags, content: '' }, secret)
  return `Nostr ${Buffer.from(JSON.stringify(event)).toString('base64')}`
}

async function waitFor(base) {
  for (let tries = 0; tries < 100; tries++) {
    try { if ((await fetch(base)).ok) return } catch {}
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.fail(`relay did not start at ${base}`)
}

const INDEXES = word('hive:indexes')
const LISTED = 'pool:recipe:entry'
const OFFERED = word(LISTED)
const index = (secret, content, createdAt = Math.floor(Date.now() / 1000)) =>
  finalizeEvent({ kind: 30564, created_at: createdAt, tags: [], content: JSON.stringify(content) }, secret)

/** A followed host: serves what `served` holds, counts every ask. */
async function zoneServer() {
  const served = new Map()
  const asked = []
  const server = createServer((req, res) => {
    const path = req.url.split('?')[0]
    asked.push(path)
    const body = served.get(path)
    if (body === undefined) { res.writeHead(req.url.includes('held') ? 204 : 404); res.end(); return }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream' })
    res.end(body)
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { served, asked, zone: `127.0.0.1:${server.address().port}`, close: () => new Promise(resolve => server.close(resolve)) }
}

/** An author on the zone offering `members` (each an atom) in recipe:entry. */
function offer(zone, secret, members, createdAt) {
  for (const bytes of members) zone.served.set(`/${sha(bytes)}`, bytes)
  const list = Buffer.from(JSON.stringify({ meaning: 'recipe:entry', members: members.map(sha) }))
  zone.served.set(`/${sha(list)}`, list)
  const evt = index(secret, { roots: { [LISTED]: sha(list) } }, createdAt)
  zone.served.set(`/${INDEXES}/${getPublicKey(secret)}`, Buffer.from(JSON.stringify(evt)))
  return evt
}

test('a followed zone\'s offered pool is carried only while followed and listed; a liar is refused; a withdrawal leaves; the author\'s own index wins', { timeout: 60_000 }, async () => {
  const zone = await zoneServer()
  const port = await freePort()
  const dir = mkdtempSync(join(tmpdir(), 'hypercomb-relay-carry-'))
  const operator = generateSecretKey()
  const author = generateSecretKey()
  const liar = generateSecretKey()
  const authorKey = getPublicKey(author)
  const child = spawn(process.execPath, ['relay.js', '--port', String(port), '--memory', '--content-dir', dir, '--writers', getPublicKey(operator), '--allow-private-sources'], { cwd: import.meta.dirname, stdio: 'ignore' })
  const base = `http://127.0.0.1:${port}`
  const putIndex = async (secret, evt) => {
    const url = `${base}/${INDEXES}/${getPublicKey(secret)}`
    const body = Buffer.from(JSON.stringify(evt))
    return (await fetch(url, { method: 'PUT', body, headers: { Authorization: auth(secret, url, 'PUT', body), 'Content-Type': 'application/json' } })).status
  }
  const listing = async () => (await (await fetch(`${base}/${OFFERED}/?held`)).text()).split('\n').filter(Boolean)
  const now = Math.floor(Date.now() / 1000)
  const row = Buffer.from(JSON.stringify({ 'recipe:entry': 1, name: 'soup', recipe: 'a'.repeat(64) }))
  try {
    await waitFor(base)
    const authorIndex = offer(zone, author, [row], now - 100)
    // The liar's listed member does not hash to its name.
    const lie = Buffer.from('not what it says')
    const liarList = Buffer.from(JSON.stringify({ meaning: 'recipe:entry', members: ['e'.repeat(64)] }))
    zone.served.set(`/${'e'.repeat(64)}`, lie)
    zone.served.set(`/${sha(liarList)}`, liarList)
    zone.served.set(`/${INDEXES}/${getPublicKey(liar)}`, Buffer.from(JSON.stringify(index(generateSecretKey(), { roots: { [LISTED]: sha(liarList) } }))))
    zone.served.set(`/${OFFERED}/`, Buffer.from(`${authorKey}\n${getPublicKey(liar)}\n`))

    // Listed but not followed: nothing is asked of anyone.
    assert.equal(await putIndex(operator, index(operator, { roots: {}, listed: [LISTED] }, now - 50)), 200)
    assert.deepEqual(await listing(), [])
    assert.equal(zone.asked.length, 0, 'an unfollowed zone is never asked')

    // Followed and listed: the author's row, list and index are carried.
    assert.equal(await putIndex(operator, index(operator, { roots: { [`follow:${zone.zone}`]: 'f'.repeat(64) }, listed: [LISTED] }, now - 40)), 200)
    assert.deepEqual(await listing(), [authorKey], 'the author is carried; the liar is not')
    assert.equal(readFileSync(join(dir, sha(row)), 'utf8'), row.toString('utf8'), 'the row is held here')
    assert.ok(!existsSync(join(dir, 'e'.repeat(64))), 'bytes that do not hash to their name are not kept')
    const held = await (await fetch(`${base}/${INDEXES}/${authorKey}`)).json()
    assert.equal(held.id, authorIndex.id, 'the author\'s index is held unchanged')
    assert.equal((await fetch(`${base}/${sha(row)}`)).status, 200)
    assert.equal(readFileSync(join(dir, INDEXES, `${authorKey}.picked`), 'utf8'), zone.zone, 'marked carried, on disk beside it')
    assert.equal((await fetch(`${base}/${INDEXES}/${authorKey}.picked`)).status, 404, 'the mark is never served')

    // Within the minute the zone is not asked again.
    const asks = zone.asked.length
    await listing()
    assert.equal(zone.asked.length, asks, 'one pickup a minute per pool')

    // The author's own index here wins over a carried one, and is never overwritten.
    const own = index(author, { roots: {} }, now - 10)
    assert.equal(await putIndex(author, own), 200)
    assert.equal((await (await fetch(`${base}/${INDEXES}/${authorKey}`)).json()).id, own.id)
    assert.ok(!existsSync(join(dir, INDEXES, `${authorKey}.picked`)), 'its own write forgets the carried mark')
  } finally {
    child.kill()
    await zone.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a key the zone stops listing leaves once that zone answered in full; the bytes stay', { timeout: 120_000 }, async () => {
  const zone = await zoneServer()
  const port = await freePort()
  const dir = mkdtempSync(join(tmpdir(), 'hypercomb-relay-carry-'))
  const operator = generateSecretKey()
  const author = generateSecretKey()
  const authorKey = getPublicKey(author)
  const row = Buffer.from(JSON.stringify({ 'recipe:entry': 1, name: 'bread', recipe: 'b'.repeat(64) }))
  // A half-second minute, so later pickups run within the test.
  const child = spawn(process.execPath, ['relay.js', '--port', String(port), '--memory', '--content-dir', dir, '--writers', getPublicKey(operator), '--allow-private-sources'], { cwd: import.meta.dirname, stdio: 'ignore', env: { ...process.env, HYPERCOMB_CARRY_TTL_MS: '500' } })
  const base = `http://127.0.0.1:${port}`
  const listing = async () => (await (await fetch(`${base}/${OFFERED}/?held`)).text()).split('\n').filter(Boolean)
  try {
    await waitFor(base)
    offer(zone, author, [row], Math.floor(Date.now() / 1000) - 100)
    zone.served.set(`/${OFFERED}/`, Buffer.from(`${authorKey}\n`))
    const url = `${base}/${INDEXES}/${getPublicKey(operator)}`
    const body = Buffer.from(JSON.stringify(index(operator, { roots: { [`follow:${zone.zone}`]: 'f'.repeat(64) }, listed: [LISTED] })))
    assert.equal((await fetch(url, { method: 'PUT', body, headers: { Authorization: auth(operator, url, 'PUT', body), 'Content-Type': 'application/json' } })).status, 200)
    assert.deepEqual(await listing(), [authorKey])

    // The zone is down: not an answer, so the key stays.
    await zone.close()
    await new Promise(resolve => setTimeout(resolve, 700))
    assert.deepEqual(await listing(), [authorKey], 'a zone that did not answer is not believed')

    // The zone answers in full without the key: it leaves; its row stays.
    const again = createServer((req, res) => { res.writeHead(req.url.includes('held') ? 204 : 404); res.end() })
    const zonePort = Number(zone.zone.split(':')[1])
    await new Promise(resolve => again.listen(zonePort, '127.0.0.1', resolve))
    try {
      await new Promise(resolve => setTimeout(resolve, 700))
      assert.deepEqual(await listing(), [], 'withdrawn upstream')
      assert.ok(existsSync(join(dir, sha(row))), 'bytes stay')
    } finally { await new Promise(resolve => again.close(resolve)) }
  } finally {
    child.kill()
    rmSync(dir, { recursive: true, force: true })
  }
})
