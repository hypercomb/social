import test from 'node:test'
import assert from 'node:assert/strict'
import { schnorr } from '@noble/curves/secp256k1'
import worker from './worker.js'
import { decodeTransferPack, encodeTransferPack, gunzipBytes, gzipBytes } from '../../hypercomb-runtime/src/transfer-pack.ts'

const sha256Hex = async (text) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))))
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
const sk = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 1 : 0)
const pubkey = hex(schnorr.getPublicKey(sk))
const head = 'a'.repeat(64)
// Named routes are retired: every host answer is at a signature.
const PUBLICATIONS = await sha256Hex('host:publications')
const TRIALS = await sha256Hex('host:trials')
const INDEXES = await sha256Hex('hive:indexes')

async function signedIndex(roots, createdAt = 1_800_000_000, doors, offerings, extra = {}) {
  const explicitDoors = doors === null ? null : {
    ...Object.fromEntries(Object.keys(roots).map(lineage => [lineage,
      ['pluginthematrix.com', 'hypercomb.com', 'other.example']])),
    ...doors,
  }
  const event = {
    pubkey,
    created_at: createdAt,
    kind: 30564,
    tags: [],
    content: JSON.stringify({ roots, ...(explicitDoors ? { doors: explicitDoors } : {}),
      ...(offerings ? { offerings } : {}), ...extra }),
  }
  const serial = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])
  event.id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serial))))
  event.sig = hex(schnorr.sign(event.id, sk))
  return event
}

const ONE_ZONE = {
  'pluginthematrix.com': {
    title: 'Plugin the Matrix',
    lineage: 'pluginthematrix',
    publishers: [{ pubkey, label: 'Jaime', primary: true }],
  },
  'revolucion.pluginthematrix.com': {
    title: 'Revolución',
    lineage: 'revolucion',
    publishers: [{ pubkey, label: 'Curator', primary: true }],
  },
}

// Two wildcard zones, a nested-lineage binding, and two doors that resolve but
// are NOT deployed — the shapes `hosts` has to get right.
const TWO_ZONES = {
  ...ONE_ZONE,
  'meetup.pluginthematrix.com': {
    title: 'Meetup',
    lineage: 'revolucion/meetup',
    publishers: [{ pubkey, label: 'Jaime', primary: true }],
  },
  'hypercomb.com': {
    title: 'Hypercomb',
    lineage: 'hypercomb',
    routed: false,                       // apex route commented out
    publishers: [{ pubkey, label: 'Jaime', primary: true }],
  },
  'anchor.example': {                    // a zone anchor: no apex, no wildcard yet
    title: 'Anchor',
    lineage: 'anchor.example',
    routed: false,
    wildcard: false,
    publishers: [{ pubkey, label: 'Jaime', primary: true }],
  },
}

/** The page paths a request log shows — without the install pointer's own
 *  read of the bundled package pool, which every served page makes. */
const pages = (requests) => requests.filter((path) => !path.startsWith('/content/'))

async function fixture(event, bindings = ONE_ZONE) {
  event ??= await signedIndex({ pluginthematrix: head, revolucion: head })
  const assetRequests = []
  const held = new Map()
  let currentEvent = event
  return {
    assetRequests,
    env: {
      SITE_BINDINGS: JSON.stringify(bindings),
      HIVES: { get: async (key) => key === pubkey ? JSON.stringify(currentEvent) : null,
        put: async (key, raw) => { if (key === pubkey) currentEvent = JSON.parse(raw) } },
      CONTENT: contentBag(held),
      ASSETS: {
        fetch: async (request) => {
          const { pathname } = new URL(request.url)
          assetRequests.push(pathname)
          // The store types what it holds: a mark is a picture, the rest the page.
          const type = /\.svg$/.test(pathname) ? 'image/svg+xml' : /\.(png|ico)$/.test(pathname) ? 'image/png' : 'text/html'
          return new Response('visitor engine', { headers: { 'content-type': type } })
        },
      },
    },
  }
}

function contentBag(held = new Map()) {
  // Custom metadata rides beside the bytes, as R2 keeps it (a room member's
  // `member: '1'` is what makes an address a room pool).
  const meta = new Map()
  // As R2 does: every write is a new version, stamped with its upload time.
  const written = new Map()
  const bag = {
    held,
    written,
    // As R2 may when a listing carries metadata: a page of fewer than `limit`.
    // A spec sets this to see that a count goes on past the first page.
    listCap: Infinity,
    head: async key => held.has(key) ? { size: held.get(key).byteLength, customMetadata: meta.get(key), ...written.get(key) } : null,
    get: async key => held.has(key) ? {
      size: held.get(key).byteLength,
      body: held.get(key),
      customMetadata: meta.get(key),
      arrayBuffer: async () => held.get(key).slice().buffer,
    } : null,
    put: async (key, body, options) => {
      if (options?.onlyIf?.get?.('If-None-Match') === '*' && held.has(key)) return null
      const bytes = new Uint8Array(await new Response(body).arrayBuffer())
      // As R2 does: a put that names its digest is refused when the bytes differ.
      if (options?.sha256 && hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))) !== options.sha256) {
        throw new Error('put: the bytes do not match their sha256')
      }
      held.set(key, bytes)
      written.set(key, { version: crypto.randomUUID(), uploaded: new Date() })
      if (options?.customMetadata) meta.set(key, options.customMetadata)
      else meta.delete(key)
      return { key }
    },
    // Each object's etag is a digest of its bytes, as R2's is: a record
    // rewritten by hand is a new etag, the same bytes are the same one.
    // A page is `limit` keys in key order, as R2 lists them, and a page that
    // leaves keys behind is `truncated` with a cursor: the last key it gave, so
    // a walk that deletes as it goes still continues where it stopped. Each
    // object carries the upload time its write was stamped with.
    list: async ({ prefix, limit = 1000, cursor }) => {
      const keys = [...held.keys()].filter(key => key.startsWith(prefix) && (cursor === undefined || key > cursor)).sort()
      const page = keys.slice(0, Math.min(limit, bag.listCap))
      const truncated = page.length < keys.length
      return {
        objects: await Promise.all(page.map(async key =>
          ({ key, customMetadata: meta.get(key), etag: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', held.get(key)))), uploaded: written.get(key)?.uploaded }))),
        truncated,
        ...(truncated ? { cursor: page.at(-1) } : {}),
      }
    },
    delete: async key => { held.delete(key) },
  }
  return bag
}

/** A door's meta, read the one way there is: the newest marker of the bag at
 *  sign(<host>) (worker.js locationMeta). No named route describes a site. */
async function doorMeta(url, env) {
  const { origin, hostname } = new URL(url)
  const bag = `${origin}/${await sha256Hex(hostname)}/`
  const listing = await worker.fetch(new Request(bag), env)
  if (listing.status !== 200) return { status: listing.status, record: null }
  const newest = (await listing.text()).trim().split('\n').at(-1)
  const marker = await worker.fetch(new Request(bag + newest), env)
  return { status: marker.status, marker, record: marker.status === 200 ? await marker.json() : null }
}

test('a door describes itself in its own bag, sign(<host>), and nowhere else', async () => {
  const { env } = await fixture()
  const { status, marker, record } = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(status, 200)
  assert.equal(marker.headers.get('cache-control'), 'public, max-age=31536000, immutable')
  assert.deepEqual(record, {
    layer: head,
    pubkey,
    lineage: 'revolucion',
    title: 'Revolución',
    publishedAt: 1_800_000_000,
  })
  // The retired named route describes nothing: the path falls to the page.
  const named = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/site.json'), env)
  assert.equal(String(named.headers.get('content-type') ?? '').includes('application/json'), false)
})

test('a marker from before doors carried their meta gains a successor with the same head', async () => {
  const { env } = await fixture()
  const bag = await sha256Hex('revolucion.pluginthematrix.com')
  await env.CONTENT.put(`${bag}/00000000`, JSON.stringify({ layer: head }))
  const { record } = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(record.layer, head)
  assert.equal(record.title, 'Revolución')
  // Nothing is rewritten: the old marker is exactly as it was.
  assert.deepEqual(JSON.parse(new TextDecoder().decode(env.CONTENT.held.get(`${bag}/00000000`))), { layer: head })
})

test('a signed index that changes nothing about a door appends nothing to its bag', async () => {
  const { env } = await fixture()
  await doorMeta('https://revolucion.pluginthematrix.com/', env)
  const bag = await sha256Hex('revolucion.pluginthematrix.com')
  const count = () => [...env.CONTENT.held.keys()].filter(key => key.startsWith(bag + '/')).length
  assert.equal(count(), 1)
  const later = await signedIndex({ pluginthematrix: head, revolucion: head, unrelated: 'b'.repeat(64) }, 1_800_000_100)
  const indexUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const put = await worker.fetch(new Request(indexUrl, { method: 'PUT',
    headers: { authorization: await nip98(indexUrl, 'PUT') }, body: JSON.stringify(later) }), env)
  assert.equal(put.status, 200)
  assert.equal(count(), 1)
  // A change the door does carry — its arrival plan — is one new marker.
  const planned = await signedIndex({ pluginthematrix: head, revolucion: head, 'plan:revolucion': 'c'.repeat(64) }, 1_800_000_200)
  assert.equal((await worker.fetch(new Request(indexUrl, { method: 'PUT',
    headers: { authorization: await nip98(indexUrl, 'PUT') }, body: JSON.stringify(planned) }), env)).status, 200)
  assert.equal(count(), 2)
  const { record } = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(record.plan, 'c'.repeat(64))
  assert.equal(record.publishedAt, 1_800_000_200)
})

// The landing picture is retired (0ec3c2d15): an index signed while it
// existed still names one, and the door must serve neither the field nor a
// painted cover.
test('a signed landing field is inert — the door omits it and the visitor page is untouched', async () => {
  const landing = 'f'.repeat(64) + '/landing.webp'
  const event = await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_000, undefined, undefined,
    { landing: { revolucion: landing } })
  const { env } = await fixture(event)
  const site = (await doorMeta('https://revolucion.pluginthematrix.com/', env)).record
  assert.equal('landing' in site, false)
  const shell = '<!doctype html><html><head><title>x</title></head><body><app-root><div class="site-loading" role="status"></div></app-root></body></html>'
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  // The page carries its door's record and nothing else of the index.
  const door = /<script id="hc-door" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(door, 'the page carries its door')
  assert.equal('landing' in JSON.parse(door[1]), false)
  // The signed index rides verbatim (its landing field inert inside the publisher's own signed bytes).
  const signed = /<script id="hc-index" type="application\/json">[^<]*<\/script>/.exec(html)
  const card = html.match(/<meta (property="og:|name="twitter:)[^>]*>/g) ?? []
  const rest = card.reduce((page, tag) => page.replace(tag, ''), html.replace(door[0], '').replace(signed?.[0] ?? '', ''))
  assert.equal(rest, shell.replace('<title>x</title>', `<title>${site.title}</title>`))
})

test('a page names its site — the title and share card are in the served HTML, not set by script', async () => {
  const bindings = { ...ONE_ZONE, 'revolucion.pluginthematrix.com': { ...ONE_ZONE['revolucion.pluginthematrix.com'], title: 'Revolución & "Co" $&' } }
  const { env } = await fixture(undefined, bindings)
  const shell = '<!doctype html><html><head><title>Hypercomb</title></head><body></body></html>'
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/about'), env)).text()
  const name = 'Revolución &amp; &quot;Co&quot; $&amp;'
  assert.match(html, new RegExp(`<title>${name.replace(/\$/g, '\\$')}</title>`))
  assert(html.includes(`<meta property="og:title" content="${name}">`))
  assert(html.includes(`<meta name="twitter:title" content="${name}">`))
  assert(html.includes('<meta property="og:url" content="https://revolucion.pluginthematrix.com/about">'))
  assert(!html.includes('Published website'))
})

test('a page carries its door record, escaped so no value can close the script', async () => {
  const bindings = { ...ONE_ZONE, 'revolucion.pluginthematrix.com': { ...ONE_ZONE['revolucion.pluginthematrix.com'], title: 'a</script><b>' } }
  const { env } = await fixture(undefined, bindings)
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  const door = /<script id="hc-door" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(door, 'the record is not able to break out of its element')
  const record = JSON.parse(door[1])
  assert.equal(record.title, 'a</script><b>')
  assert.equal(record.layer, head)
  assert.equal(record.pubkey, pubkey)
})

test('a page carries the head of its package pool, and its bundled assets reuse the gate', async () => {
  const { env } = await fixture()
  const pool = await sha256Hex('host:packages')
  const pkg = 'e'.repeat(64)
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async (request) => {
    const path = new URL(request.url).pathname
    if (path === `/content/${pool}/`) return new Response('00000000\n', { headers: { 'content-type': 'text/plain' } })
    if (path === `/content/${pool}/00000000`) return new Response(`${pkg}\nessentials`, { headers: { 'content-type': 'text/plain', 'last-modified': 'Fri, 25 Sep 2026 12:00:00 GMT' } })
    return new Response(shell, { headers: { 'content-type': 'text/html' } })
  }
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  const install = /<script id="hc-install" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(install, 'the page carries its install pointer')
  assert.deepEqual(JSON.parse(install[1]), { pool, marker: '00000000', text: `${pkg}\nessentials`, at: 'Fri, 25 Sep 2026 12:00:00 GMT' })
  // The assets the page then pulls reuse the page's gate: no index read.
  const reads = []
  const get = env.HIVES.get
  env.HIVES.get = async (key) => { reads.push(key); return get(key) }
  const heldGet = env.CONTENT.get
  env.CONTENT.get = async (key) => { if (key.startsWith(INDEXES)) reads.push(key); return heldGet(key) }
  // (a swapped reader is a different store, so this first read refreshes once…)
  await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/00000000`), env)
  reads.length = 0
  // …and every asset after it reuses that answer.
  await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/`), env)
  await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/00000000`), env)
  assert.deepEqual(reads, [])
})

test('a door labels its package pool listing and its markers as text, never a page', async () => {
  const { env } = await fixture()
  const pool = await sha256Hex('host:packages')
  const pkg = 'e'.repeat(64)
  // The asset store types the listing as its directory page (seen live on a
  // card door, 2026-11-25), and the marker with no type at all.
  env.ASSETS.fetch = async (request) => {
    const path = new URL(request.url).pathname
    if (path === `/content/${pool}/`) return new Response('00000000\n', { headers: { 'content-type': 'text/html' } })
    if (path === `/content/${pool}/00000000`) return new Response(`${pkg}\nessentials`)
    return new Response('<!doctype html><html><head><title>x</title></head><body></body></html>', { headers: { 'content-type': 'text/html' } })
  }
  const listing = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(listing.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(await listing.text(), '00000000\n')
  const marker = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/00000000`), env)
  assert.equal(marker.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(await marker.text(), `${pkg}\nessentials`)
  // Another pool under /content/ keeps the type the store gave it.
  const other = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${'b'.repeat(64)}/`), env)
  assert.notEqual(other.headers.get('content-type'), 'text/plain; charset=utf-8')
})

test('every name reads one instance head, and a file missing from the asset copy comes from the shared bin', async () => {
  const { env } = await fixture()
  const pkg = 'ab'.repeat(32)
  const next = 'ef'.repeat(32)
  const derivation = 'cd'.repeat(32)
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async (request) => {
    const path = new URL(request.url).pathname
    if (path.startsWith('/content/')) return new Response('missing', { status: 404 })
    return new Response(shell, { headers: { 'content-type': 'text/html' } })
  }
  // No head yet: the path is not the page.
  const missing = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/head'), env)
  assert.equal(missing.status, 404)
  assert.doesNotMatch(await missing.text(), /doctype/i)

  await env.CONTENT.put('head', new TextEncoder().encode(`${pkg.toUpperCase()}\n${derivation}\n`))
  const first = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/head'), env)
  const second = await worker.fetch(new Request('https://pluginthematrix.com/head'), env)
  const headText = `${pkg}\n${derivation}\n`
  assert.equal(first.status, 200)
  assert.equal(first.headers.get('cache-control'), 'no-store')
  assert.equal(first.headers.get('content-type'), 'text/plain; charset=utf-8')
  assert.equal(await first.text(), headText)
  assert.equal(await second.text(), headText)

  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  const install = /<script id="hc-install" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(install, 'the page boots the package the head names')
  assert.equal(JSON.parse(install[1]).text.split('\n')[0], pkg)

  // Two different files in the one bin. Updating the head does not touch them.
  const indexPool = await sha256Hex('install:index')
  const older = '{"package":"older"}'
  const newer = '{"package":"newer"}'
  await env.CONTENT.put(`${indexPool}/${pkg}`, new TextEncoder().encode(older))
  await env.CONTENT.put(`${indexPool}/${next}`, new TextEncoder().encode(newer))
  const olderFile = await worker.fetch(new Request(`https://pluginthematrix.com/content/${indexPool}/${pkg}`), env)
  const newerFile = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${indexPool}/${next}`), env)
  assert.equal(olderFile.status, 200)
  assert.equal(olderFile.headers.get('content-type'), 'application/json; charset=utf-8')
  assert.equal(await olderFile.text(), older)
  assert.equal(await newerFile.text(), newer)

  await env.CONTENT.put('head', new TextEncoder().encode(`${next}\n`))
  const moved = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/head'), env)
  assert.equal(await moved.text(), `${next}\n`)
  assert.equal(await (await worker.fetch(new Request(`https://pluginthematrix.com/content/${indexPool}/${pkg}`), env)).text(), older)
})

test('a name that publishes its own package boots that package, not the shared head', async () => {
  const own = 'ee'.repeat(32)
  const shared = 'ab'.repeat(32)
  const { env } = await fixture(await signedIndex({ revolucion: head, 'install:revolucion': own }))
  await env.CONTENT.put('head', new TextEncoder().encode(`${shared}\n`))
  env.ASSETS.fetch = async () => new Response('<!doctype html><html><head><title>x</title></head><body></body></html>', { headers: { 'content-type': 'text/html' } })
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  const install = /<script id="hc-install" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(install, 'the page still carries an install pointer')
  assert.equal(JSON.parse(install[1]).text.split('\n')[0], own)
  assert.notEqual(JSON.parse(install[1]).text.split('\n')[0], shared)
})

test('a name served minified boots the minified copy, only while it was derived from the package install names', async () => {
  // jwize 2026-11-13: "the application that runs in the consumers root domain is optimized but they have access to the code files".
  const own = 'ee'.repeat(32)
  const fresh = 'f1'.repeat(32)
  const stale = 'f2'.repeat(32)
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  const booted = async (minified) => {
    const { env } = await fixture(await signedIndex({ revolucion: head, 'install:revolucion': own, 'minified:revolucion': minified }))
    await env.CONTENT.put(fresh, new TextEncoder().encode(JSON.stringify({ cells: [], derivedFrom: own, derivation: 'd0'.repeat(32) })))
    await env.CONTENT.put(stale, new TextEncoder().encode(JSON.stringify({ cells: [], derivedFrom: 'aa'.repeat(32), derivation: 'd0'.repeat(32) })))
    env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
    const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
    const install = /<script id="hc-install" type="application\/json">([^<]*)<\/script>/.exec(html)
    assert(install, 'the page carries an install pointer')
    return JSON.parse(install[1]).text.split('\n')[0]
  }
  assert.equal(await booted(fresh), fresh)
  // A copy of an older package, or one this host does not hold, is not run: the readable package is.
  assert.equal(await booted(stale), own)
  assert.equal(await booted('f3'.repeat(32)), own)
})

test('the install index goes out as JSON, so the edge compresses it', async () => {
  const { env } = await fixture()
  const pool = await sha256Hex('install:index')
  // Not host:packages: its listing and markers are text (the package pool test).
  const other = await sha256Hex('install:other')
  // Bytes, not a string: the asset server sends this file with no type at all.
  env.ASSETS.fetch = async () => new Response(new TextEncoder().encode('{"package":"x"}'))
  const index = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/${'e'.repeat(64)}`), env)
  assert.equal(index.headers.get('content-type'), 'application/json; charset=utf-8')
  assert.equal(await index.text(), '{"package":"x"}')
  // Only the index's own pool is named JSON; another typeless asset is left alone.
  const elsewhere = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${other}/00000000`), env)
  assert.equal(elsewhere.headers.get('content-type'), null)
})

test('an index is held at the edge a few seconds, and a write drops the copy', async () => {
  const held = new Map()
  const edge = {
    match: async (request) => (held.has(request.url) ? new Response(held.get(request.url)) : undefined),
    put: async (request, response) => { held.set(request.url, await response.text()) },
    delete: async (request) => held.delete(request.url),
  }
  const before = globalThis.caches
  globalThis.caches = { default: edge }
  try {
    const { env } = await fixture()
    const url = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
    const first = await (await worker.fetch(new Request(url), env)).json()
    assert.equal(held.size, 1, 'the first read leaves a copy at the edge')
    // The pool is not asked again while the copy is fresh.
    const get = env.CONTENT.get
    env.CONTENT.get = async (key) => { assert(!key.startsWith(INDEXES), 'served from the edge'); return get(key) }
    assert.deepEqual(await (await worker.fetch(new Request(url), env)).json(), first)
    env.CONTENT.get = get
    // A write drops the copy, so the next read is the new index.
    const later = await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_070)
    const put = await worker.fetch(new Request(url, { method: 'PUT',
      headers: { authorization: await nip98(url, 'PUT') }, body: JSON.stringify(later) }), env)
    assert.equal(put.status, 200)
    assert.equal((await (await worker.fetch(new Request(url), env)).json()).created_at, 1_800_000_070)
  } finally {
    if (before === undefined) delete globalThis.caches
    else globalThis.caches = before
  }
})

test('a page carries its publisher\'s signed index, byte-identical once parsed', async () => {
  const { env } = await fixture()
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
  const html = await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text()
  const carried = /<script id="hc-index" type="application\/json">([^<]*)<\/script>/.exec(html)
  assert(carried, 'the page carries the signed index')
  const served = await (await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${INDEXES}/${pubkey}`), env)).json()
  assert.deepEqual(JSON.parse(carried[1]), served)
})

test('a stale marker from before door records moves forward to the signed head', async () => {
  const later = 'c'.repeat(64)
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: later }))
  const bag = await sha256Hex('revolucion.pluginthematrix.com')
  // Seeded by an older worker, then passed by an index write that never advanced it.
  await env.CONTENT.put(`${bag}/00000000`, JSON.stringify({ layer: head }))
  const { status, record } = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(status, 200)
  assert.equal(record.layer, later)
  assert.deepEqual(JSON.parse(new TextDecoder().decode(env.CONTENT.held.get(`${bag}/00000000`))), { layer: head }, 'nothing rewritten')
})

test('a marker that carries meta stays the authority: a disagreement closes the door', async () => {
  const later = 'c'.repeat(64)
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: later }))
  const bag = await sha256Hex('revolucion.pluginthematrix.com')
  await env.CONTENT.put(`${bag}/00000000`, JSON.stringify({ layer: head, pubkey, lineage: 'revolucion', title: 'Revolución', publishedAt: 1 }))
  assert.equal((await doorMeta('https://revolucion.pluginthematrix.com/', env)).status, 404)
})

test('the door carries the arrival plan the publisher signed beside the root', async () => {
  const plan = 'c'.repeat(64)
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'plan:revolucion': plan, 'plan:other': 'd'.repeat(64) }))
  const descriptor = (await doorMeta('https://revolucion.pluginthematrix.com/', env)).record
  assert.equal(descriptor.plan, plan)
  // Not a signature — no plan; the whole package loads, as always.
  const { env: garbled } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'plan:revolucion': 'not-a-sig' }))
  const plain = (await doorMeta('https://revolucion.pluginthematrix.com/', garbled)).record
  assert.equal('plan' in plain, false)
})

test('the ledger reports a branch promoted only while the promotion is for its head', async () => {
  const promotion = 'f'.repeat(64)
  const record = (forHead, plan = 'c'.repeat(64)) => new TextEncoder().encode(
    JSON.stringify({ v: 1, kind: 'promote', head: forHead, arrival: plan, derivation: null }))
  const ledgerOf = async (env) => {
    const response = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
    return (await response.json()).sites.find((s) => s.lineage === 'revolucion').publishers[0]
  }
  // Named in the index, and the record promotes this head.
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'promoted:revolucion': promotion }))
  env.CONTENT.held.set(promotion, record(head))
  assert.equal((await ledgerOf(env)).promoted, true)
  // The branch was published again: the old promotion promotes nothing.
  const { env: stale } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'promoted:revolucion': promotion }))
  stale.CONTENT.held.set(promotion, record('b'.repeat(64)))
  assert.equal((await ledgerOf(stale)).promoted, false)
  // Named but not on the host, or not named at all.
  const { env: missing } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'promoted:revolucion': promotion }))
  assert.equal((await ledgerOf(missing)).promoted, false)
  const { env: plain } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head }))
  assert.equal((await ledgerOf(plain)).promoted, false)
})

test('the door carries the publisher\'s participant-only features, signed under their key', async () => {
  const quiet = 'e'.repeat(64)
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head, 'pool:features:participant': quiet }))
  const descriptor = (await doorMeta('https://revolucion.pluginthematrix.com/', env)).record
  assert.equal(descriptor.quiet, quiet)
  const { env: none } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head }))
  const plain = (await doorMeta('https://revolucion.pluginthematrix.com/', none)).record
  assert.equal('quiet' in plain, false)
})

test('publications.json exposes the verified Core host registry', async () => {
  const { env } = await fixture()
  const response = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
  const registry = await response.json()
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(registry.sites.map(({ host, lineage }) => ({ host, lineage })), [
    { host: 'pluginthematrix.com', lineage: 'pluginthematrix' },
    { host: 'revolucion.pluginthematrix.com', lineage: 'revolucion' },
  ])
  assert.deepEqual(registry.sites[1].publishers[0], {
    pubkey,
    label: 'Curator',
    primary: true,
    head,
    publishedAt: 1_800_000_000,
    promoted: false,
  })
})

test('the ledger answers from the edge and rebuilds behind a stale answer', async () => {
  const held = new Map()
  const edge = {
    match: async (key) => held.get(key.url)?.clone(),
    put: async (key, response) => { held.set(key.url, response) },
  }
  const before = globalThis.caches
  globalThis.caches = { default: edge }
  try {
    const { env } = await fixture()
    const waits = []
    const ctx = { waitUntil: (work) => waits.push(work) }
    const ask = async () => {
      const answer = await worker.fetch(new Request('https://pluginthematrix.com/publications.json'), env, ctx)
      await Promise.all(waits.splice(0))
      return answer
    }
    const first = await ask()
    assert.equal(first.status, 200)
    assert.equal(first.headers.get('Cache-Control'), 'no-store')
    const kept = held.get('https://pluginthematrix.com/publications.json')
    assert.ok(kept, 'the edge keeps the ledger')
    assert.match(kept.headers.get('Cache-Control'), /s-maxage/)

    const stamp = kept.headers.get('X-Ledger-At')
    const second = await ask()
    assert.equal(second.headers.get('Cache-Control'), 'no-store')
    assert.equal(second.headers.get('X-Ledger-At'), null)
    assert.equal(held.get('https://pluginthematrix.com/publications.json').headers.get('X-Ledger-At'), stamp, 'a fresh copy is not rebuilt')

    const stale = new Response(await kept.clone().text(), kept)
    stale.headers.set('X-Ledger-At', '1')
    held.set('https://pluginthematrix.com/publications.json', stale)
    assert.deepEqual(await (await ask()).json(), await first.clone().json())
    assert.notEqual(held.get('https://pluginthematrix.com/publications.json').headers.get('X-Ledger-At'), '1', 'a stale copy is rebuilt behind the answer')
  } finally {
    globalThis.caches = before
  }
})

test('publications.json lists the names publishing brought to life', async () => {
  // The index carries more than the operator bound: two new top-level
  // creations (live at <label>.<zone> by the wildcard rule), one nested
  // lineage (needs its own custom domain — never implicit), and a root that
  // would collide with the write/relay face.
  const event = await signedIndex({
    pluginthematrix: head,
    revolucion: head,
    dylan: head,
    susan: head,
    'games/arkanoid': head,
    content: head,
  })
  const { env } = await fixture(event)
  const response = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
  const registry = await response.json()
  assert.deepEqual(registry.sites.map(({ host, lineage }) => ({ host, lineage })), [
    { host: 'pluginthematrix.com', lineage: 'pluginthematrix' },
    { host: 'revolucion.pluginthematrix.com', lineage: 'revolucion' },
    { host: 'dylan.pluginthematrix.com', lineage: 'dylan' },
    { host: 'susan.pluginthematrix.com', lineage: 'susan' },
  ])
  // A derived plate carries the same verified publication as a bound one.
  const dylan = registry.sites.find((s) => s.lineage === 'dylan')
  assert.equal(dylan.url, 'https://dylan.pluginthematrix.com/')
  assert.deepEqual(dylan.publishers, [{
    pubkey, label: 'Jaime', primary: true, head, publishedAt: 1_800_000_000, promoted: false,
  }])
  // And the address it advertises is one the router actually serves.
  const descriptor = await doorMeta('https://dylan.pluginthematrix.com/', env)
  assert.equal(descriptor.status, 200)
  assert.equal(descriptor.record.lineage, 'dylan')
})

test('an unpublished name keeps its plate off the directory', async () => {
  const { env } = await fixture(await signedIndex({ pluginthematrix: head }))
  const response = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
  const registry = await response.json()
  // revolucion stays listed — it is BOUND, and the ledger reports it as
  // approved-but-unpublished (head null). Nothing else is invented.
  assert.deepEqual(registry.sites.map((s) => s.host), [
    'pluginthematrix.com',
    'revolucion.pluginthematrix.com',
  ])
  assert.equal(registry.sites[1].publishers[0].head, null)
})

test('a creation reports every door it answers on, primary first', async () => {
  const event = await signedIndex({ pluginthematrix: head, revolucion: head, dylan: head })
  const { env } = await fixture(event, TWO_ZONES)
  const registry = await (await worker.fetch(
    new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()

  // An implicit name lives on every wildcard zone that carries it. The first
  // zone stays the primary, so `host` is what it has always been.
  const dylan = registry.sites.find((s) => s.lineage === 'dylan')
  assert.equal(dylan.host, 'dylan.pluginthematrix.com')
  assert.deepEqual(dylan.hosts, [
    { host: 'dylan.pluginthematrix.com', url: 'https://dylan.pluginthematrix.com/', primary: true, implicit: true },
    { host: 'dylan.hypercomb.com', url: 'https://dylan.hypercomb.com/', primary: false, implicit: true },
  ])

  // A hand-bound door leads, and the wildcard adds the other zone's.
  const revolucion = registry.sites.find((s) => s.lineage === 'revolucion')
  assert.deepEqual(revolucion.hosts.map((h) => h.host), [
    'revolucion.pluginthematrix.com',
    'revolucion.hypercomb.com',
  ])
  assert.deepEqual(revolucion.hosts.map((h) => h.implicit), [false, true])

  // At most one door per zone: the apex already IS the creation's address, so
  // `pluginthematrix.pluginthematrix.com` is noise and never appears.
  const apex = registry.sites.find((s) => s.lineage === 'pluginthematrix')
  assert.deepEqual(apex.hosts.map((h) => h.host), ['pluginthematrix.com', 'pluginthematrix.hypercomb.com'])

  // Every advertised door is one the router actually serves.
  for (const site of registry.sites) {
    for (const door of site.hosts) {
      const descriptor = await doorMeta(`https://${door.host}/`, env)
      assert.equal(descriptor.status, 200, `${door.host} was advertised and does not answer`)
      assert.equal(descriptor.record.lineage, site.lineage)
    }
  }
})

test('a nested lineage reports exactly its bound host', async () => {
  const event = await signedIndex({ pluginthematrix: head, 'revolucion/meetup': head })
  const { env } = await fixture(event, TWO_ZONES)
  const registry = await (await worker.fetch(
    new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()

  // The host name is the location, leaf first — `meetup.revolucion` is
  // `revolucion/meetup`.
  const meetup = registry.sites.find((s) => s.lineage === 'revolucion/meetup')
  assert.deepEqual(meetup.hosts.map((h) => h.host), ['meetup.pluginthematrix.com', 'meetup.revolucion.hypercomb.com'])
})

test('a route that is not deployed is not a door', async () => {
  const event = await signedIndex({ pluginthematrix: head, hypercomb: head, 'anchor.example': head })
  const { env } = await fixture(event, TWO_ZONES)
  const registry = await (await worker.fetch(
    new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()

  // `hypercomb.com`'s apex route is commented out, so the apex is not advertised
  // even though the lineage is published and the host resolves. The zone's
  // WILDCARD is deployed, so the creation is still reachable through it.
  const hypercomb = registry.sites.find((s) => s.lineage === 'hypercomb')
  assert.deepEqual(hypercomb.hosts.map((h) => h.host), [
    'hypercomb.pluginthematrix.com',
    'hypercomb.hypercomb.com',
  ])

  // A zone anchor with neither route deployed contributes a ZONE, never a door:
  // no apex plate of its own, and no `<name>.anchor.example` on anybody else's.
  const anchored = registry.sites.find((s) => s.lineage === 'anchor.example')
  assert.deepEqual(anchored.hosts, [])
  const everyDoor = registry.sites.flatMap((s) => s.hosts.map((h) => h.host))
  assert.ok(!everyDoor.some((h) => h.endsWith('anchor.example')), everyDoor.join(' '))
})

test('a lineage that is not a hostname is never given a door', async () => {
  // `install:essentials` is a perfectly good creation and not a DNS label. It
  // used to earn a plate at `install:essentials.pluginthematrix.com`.
  const event = await signedIndex({ pluginthematrix: head, 'install:essentials': head })
  const { env } = await fixture(event, TWO_ZONES)
  const registry = await (await worker.fetch(
    new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()
  assert.ok(!registry.sites.some((s) => s.lineage === 'install:essentials'),
    registry.sites.map((s) => s.host).join(' '))
})

test('forged hive indexes never become website roots', async () => {
  const event = await signedIndex({ revolucion: head })
  event.content = JSON.stringify({ roots: { revolucion: 'b'.repeat(64) } })
  const { env } = await fixture(event)
  const response = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(response.status, 404)
})

test('application paths receive the shared visitor engine', async () => {
  const { env, assetRequests } = await fixture()
  const journal = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/journal'), env)
  const revisions = await worker.fetch(new Request('https://pluginthematrix.com/revisions'), env)
  assert.equal(await journal.text(), 'visitor engine')
  assert.equal(await revisions.text(), 'visitor engine')
  assert.deepEqual(pages(assetRequests), ['/journal', '/revisions'])
  assert.match(journal.headers.get('content-security-policy'), /connect-src 'self'/)
  assert.equal(journal.headers.get('referrer-policy'), 'no-referrer')
})

test('bare domain is a Core creation, not a server-authored landing page', async () => {
  const { env, assetRequests } = await fixture()
  const descriptor = await doorMeta('https://pluginthematrix.com/', env)
  const entrance = await worker.fetch(new Request('https://pluginthematrix.com/'), env)
  assert.equal(descriptor.record.lineage, 'pluginthematrix')
  assert.equal(await entrance.text(), 'visitor engine')
  assert.deepEqual(pages(assetRequests), ['/'])
})

test('published Core hosts reject every mutation before relay routing', async () => {
  const { env, assetRequests } = await fixture()
  // A site under the zone — explicit or implicit — stays read-only. (The zone
  // root itself is the write face now; see the root-write tests below.)
  const upload = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/upload', { method: 'PUT' }), env)
  const hive = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${INDEXES}/${pubkey}`, { method: 'PUT' }), env)
  const options = await worker.fetch(new Request('https://pluginthematrix.pluginthematrix.com/', { method: 'OPTIONS' }), env)
  assert.equal(upload.status, 405)
  assert.equal(hive.status, 405)
  // the refusal is readable: CORS rides on it, and it says why
  assert.equal(hive.headers.get('access-control-allow-origin'), '*')
  assert.match(hive.headers.get('x-reason') ?? '', /read-only/)
  // a preflight is not a write: it is answered, so the browser can deliver the refusal above
  assert.equal(options.status, 204)
  assert.match(options.headers.get('access-control-allow-methods') ?? '', /PUT/)
  assert.deepEqual(assetRequests, [])
})

test('ordinary content hosts retain their existing landing', async () => {
  const { env } = await fixture()
  const response = await worker.fetch(new Request('https://content.pluginthematrix.com/'), env)
  assert.match(await response.text(), /public content endpoint/)
})

// ── the mark ────────────────────────────────────────────────────────────────
// Every door under a bound zone is Hypercomb, whether or not a creation has
// landed on it yet. The browser asks for these paths unprompted and paints
// its blank globe on a 404, so the shell's icons answer everywhere.

test('an unpublished name still wears the mark', async () => {
  const { env, assetRequests } = await fixture()
  const icon = await worker.fetch(new Request('https://ghost.pluginthematrix.com/favicon.svg'), env)
  const page = await worker.fetch(new Request('https://ghost.pluginthematrix.com/'), env)
  assert.equal(icon.status, 200)
  assert.equal(icon.headers.get('cache-control'), 'public, max-age=3600')
  assert.deepEqual(assetRequests, ['/favicon.svg'])
  // the name itself is still honestly unpublished
  assert.equal(page.status, 404)
  assert.match(await page.text(), /rel="icon" href="\/favicon\.svg"/)
})

test('the relay face and published sites answer the mark too', async () => {
  const { env, assetRequests } = await fixture()
  const relay = await worker.fetch(new Request('https://content.pluginthematrix.com/favicon.ico'), env)
  const site = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/apple-touch-icon.png'), env)
  assert.equal(relay.status, 200)
  assert.equal(site.status, 200)
  assert.deepEqual(assetRequests, ['/favicon.ico', '/apple-touch-icon.png'])
})

test('the mark list is closed — it is not a directory of shell assets', async () => {
  const { env, assetRequests } = await fixture()
  const smuggled = await worker.fetch(new Request('https://content.pluginthematrix.com/env.js'), env)
  assert.equal(smuggled.status, 404)
  assert.deepEqual(assetRequests, [])
})

test('a site may declare its own icon, and only a same-origin one', async () => {
  const own = { ...ONE_ZONE }
  own['revolucion.pluginthematrix.com'] = {
    ...ONE_ZONE['revolucion.pluginthematrix.com'],
    icon: `/${'c'.repeat(64)}/mark.svg`,
  }
  own['pluginthematrix.com'] = {
    ...ONE_ZONE['pluginthematrix.com'],
    icon: 'https://cdn.example.com/mark.png',
  }
  const { env } = await fixture(undefined, own)
  const declared = (await doorMeta('https://revolucion.pluginthematrix.com/', env)).record
  const offOrigin = (await doorMeta('https://pluginthematrix.com/', env)).record
  assert.equal(declared.icon, `/${'c'.repeat(64)}/mark.svg`)
  // Refused, not passed through: the visitor keeps the Hypercomb mark rather
  // than fetching an icon from a third party on every page load.
  assert.equal('icon' in offOrigin, false)
})

test('a pool address on a site door answers the directory branch, never the SPA fallback', async () => {
  const pool = await sha256Hex('host:packages')
  const { env, assetRequests } = await fixture()
  // nothing under the prefix: an empty listing — 200, so a door that publishes
  // nothing prints no 404 in every follower's console — text, no-store,
  // cross-origin readable
  const empty = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pool}/`), env)
  assert.equal(empty.status, 200)
  assert.equal(await empty.text(), '')
  assert.match(empty.headers.get('content-type'), /text\/plain/)
  assert.equal(empty.headers.get('cache-control'), 'no-store')
  assert.equal(empty.headers.get('access-control-allow-origin'), '*')
  assert.deepEqual(assetRequests, [])

  // members under the prefix: their names, one per line, sorted, no-store
  env.CONTENT = {
    list: async ({ prefix }) => ({
      objects: [`${prefix}00000001`, `${prefix}00000000`, `${prefix}nested/deeper`].map(key => ({ key })),
      truncated: false,
    }),
  }
  const listing = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(listing.headers.get('cache-control'), 'no-store')
  assert.equal(await listing.text(), '00000000\n00000001\n')
  assert.deepEqual(assetRequests, [])

  // A pool that is not public is never listed — even with members under it,
  // it answers exactly as an empty address does.
  const privatePool = 'd'.repeat(64)
  const hidden = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${privatePool}/`), env)
  assert.equal(hidden.status, 404)
  assert.equal(await hidden.text(), 'no pool at this address' + String.fromCharCode(10))

  // Asked with `?held`, the same answer is a quiet 204 — nothing printed in a
  // browser's console — and a listed pool answers as it did without the flag.
  const quiet = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${privatePool}/?held`), env)
  assert.equal(quiet.status, 204)
  assert.equal(quiet.headers.get('cache-control'), 'no-store')
  assert.equal(quiet.headers.get('access-control-allow-origin'), '*')
  assert.equal(await quiet.text(), '')
  const flagged = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pool}/?held`), env)
  assert.equal(flagged.status, 200)
  assert.equal(await flagged.text(), '00000000\n00000001\n')
})

test('the offerings pool projects only open, signed creations on this domain', async () => {
  const event = await signedIndex({
    pluginthematrix: head, revolucion: head, susan: head,
    'install:essentials': head,
  }, 1_800_000_000, { revolucion: ['pluginthematrix.com'], susan: ['other.example'] })
  const bindings = {
    ...ONE_ZONE,
    'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], frontDoor: true },
    'other.example': { title: 'Other', lineage: 'other', frontDoor: true, publishers: [{ pubkey, primary: true }] },
  }
  const { env } = await fixture(event, bindings)
  const retained = env.CONTENT.held
  const pool = await sha256Hex('host:offerings')
  const listing = await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(listing.headers.get('cache-control'), 'no-store')
  const names = (await listing.text()).trim().split('\n')
  assert.equal(names.length, 1)
  const member = await worker.fetch(new Request(`https://pluginthematrix.com/content/${pool}/${names[0]}`), env)
  const bytes = await member.text()
  assert.equal(member.status, 200)
  assert.equal(await sha256Hex(bytes), names[0])
  // The publisher's index moved into its pool member on first read; no location bag was minted.
  assert.deepEqual([...retained.keys()].filter((key) => !key.startsWith(`${INDEXES}/`)), [], 'pool discovery does not fetch or mint every location bag')
  assert(retained.has(`${INDEXES}/${pubkey}`), 'an index only KV held moves into its pool member when read')
  assert.equal((await doorMeta('https://revolucion.pluginthematrix.com/', env)).status, 200)
  assert(retained.has(`${await sha256Hex('revolucion.pluginthematrix.com')}/00000000`),
    'visiting a legacy signed route seeds its location bag once')
  const offer = JSON.parse(bytes)
  assert.deepEqual({ title: offer.title, route: offer.route, lineage: offer.lineage, pubkey: offer.pubkey, location: offer.location }, {
    title: ONE_ZONE['revolucion.pluginthematrix.com'].title, route: 'https://revolucion.pluginthematrix.com/', lineage: 'revolucion', pubkey,
    location: await sha256Hex('revolucion.pluginthematrix.com'),
  })
  assert.equal('head' in offer, false, 'the pool member names a location, not one revision')

  const atDoor = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pool}/`), env)
  assert.equal(await atDoor.text(), `${names[0]}\n`)
  // The card at host.<zone> lists what its zone offers — it is the card's
  // home once the apex opens on a creation.
  const atCard = await worker.fetch(new Request(`https://host.pluginthematrix.com/${pool}/`), env)
  assert.equal(atCard.status, 200)
  assert.equal(await atCard.text(), `${names[0]}\n`)
  const other = await worker.fetch(new Request(`https://other.example/${pool}/`), env)
  assert.equal(other.status, 200)
  const otherNames = (await other.text()).trim().split('\n')
  const otherOffers = await Promise.all(otherNames.map(async name =>
    (await worker.fetch(new Request(`https://other.example/${pool}/${name}`), env)).json()))
  assert(otherOffers.some(row => row.route === 'https://susan.other.example/'))
  assert(!otherOffers.some(row => row.lineage === 'revolucion'))

  const indexUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const revise = await signedIndex({ pluginthematrix: head, revolucion: 'b'.repeat(64), susan: head },
    1_800_000_001, { revolucion: ['pluginthematrix.com'], susan: ['other.example'] })
  const published = await worker.fetch(new Request(indexUrl, { method: 'PUT',
    headers: { authorization: await nip98(indexUrl, 'PUT') }, body: JSON.stringify(revise) }), env)
  assert.equal(published.status, 200)
  const revised = await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/`), env)
  assert.equal(await revised.text(), `${names[0]}\n`, 'a new head keeps the same hashed location member')
  const location = await sha256Hex('revolucion.pluginthematrix.com')
  const history = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${location}/`), env)
  assert.equal(await history.text(), '00000000\n00000001\n')
  const marker = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${location}/00000001`), env)
  assert.equal((await marker.json()).layer, 'b'.repeat(64))
  const older = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${location}/00000000`), env)
  assert.equal((await older.json()).layer, head, 'a known older marker remains readable')

  const withdraw = await signedIndex({ pluginthematrix: head }, 1_800_000_002)
  assert.equal((await worker.fetch(new Request(indexUrl, { method: 'PUT',
    headers: { authorization: await nip98(indexUrl, 'PUT') }, body: JSON.stringify(withdraw) }), env)).status, 200)
  const withdrawn = await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/`), env)
  assert.equal(withdrawn.status, 404)
  assert.equal((await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${location}/`), env)).status, 404,
    'withdrawing the signed door hides its location listing')
  // If an immutable member was deliberately retained in the ordinary pool,
  // its known name still resolves. The worker does not store a copy on read.
  retained.set(`${pool}/${names[0]}`, new TextEncoder().encode(bytes))
  const historical = await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/${names[0]}`), env)
  assert.equal(historical.status, 200)
  assert.equal(await historical.text(), bytes)
})

test('a signed public creation projects one location and keeps its revisions there', async () => {
  const { env } = await fixture()
  const meaning = 'themes:text'
  const key = 'editorial'
  const host = 'pluginthematrix.com'
  const location = await sha256Hex(`${meaning}:${key}`)
  const putRevision = async label => {
    const layer = JSON.stringify({ name: 'text-theme', label, read: 'readable', code: 'monospace' })
    const layerSig = await sha256Hex(layer)
    const meta = JSON.stringify({ meta: 1, layer: layerSig, relation: meaning })
    const metaSig = await sha256Hex(meta)
    await env.CONTENT.put(layerSig, layer)
    await env.CONTENT.put(metaSig, meta)
    return metaSig
  }
  const indexUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const publish = async (headSig, stamp, offerings) => worker.fetch(new Request(indexUrl, {
    method: 'PUT', headers: { authorization: await nip98(indexUrl, 'PUT') },
    body: JSON.stringify(await signedIndex({ pluginthematrix: head, revolucion: head }, stamp, undefined, offerings)),
  }), env)
  const first = await putRevision('Editorial')
  const declared = { [location]: { meaning, key, head: first, title: 'Editorial', host } }
  assert.equal((await publish(first, 1_800_000_001, declared)).status, 200)

  const pool = await sha256Hex('host:offerings')
  const listing = await worker.fetch(new Request(`https://${host}/${pool}/`), env)
  assert.equal(listing.status, 200)
  const memberNames = (await listing.text()).trim().split('\n')
  const members = await Promise.all(memberNames.map(async name => {
    const response = await worker.fetch(new Request(`https://${host}/content/${pool}/${name}`), env)
    const bytes = await response.text()
    assert.equal(await sha256Hex(bytes), name)
    return JSON.parse(bytes)
  }))
  assert.deepEqual(members.filter(row => row.kind === 'host:creation'), [
    { kind: 'host:creation', meaning, key, location, pubkey, title: 'Editorial', host },
  ])
  assert.equal((await worker.fetch(new Request(`https://${host}/${await sha256Hex(meaning)}/`), env)).status, 404,
    'sharing one theme does not enumerate the private typed pool')
  const bag = `https://${host}/content/${location}/`
  assert.equal(await (await worker.fetch(new Request(bag), env)).text(), '00000000\n')
  assert.deepEqual(await (await worker.fetch(new Request(`${bag}00000000`), env)).json(), { layer: first })

  const second = await putRevision('Editorial revised')
  declared[location].head = second
  assert.equal((await publish(second, 1_800_000_002, declared)).status, 200)
  assert.equal(await (await worker.fetch(new Request(bag), env)).text(), '00000000\n00000001\n')
  assert.deepEqual(await (await worker.fetch(new Request(`${bag}00000001`), env)).json(), { layer: second })
  assert.deepEqual(await (await worker.fetch(new Request(`${bag}00000000`), env)).json(), { layer: first })

  assert.equal((await publish(second, 1_800_000_003, {})).status, 200)
  const after = await worker.fetch(new Request(`https://${host}/${pool}/`), env)
  const remaining = await Promise.all((await after.text()).trim().split('\n').map(async name =>
    (await worker.fetch(new Request(`https://${host}/${pool}/${name}`), env)).json()))
  assert(!remaining.some(row => row.kind === 'host:creation'))
  assert.equal((await worker.fetch(new Request(bag), env)).status, 404)
  const retainedName = memberNames[members.findIndex(row => row.kind === 'host:creation')]
  assert.equal((await worker.fetch(new Request(`https://${host}/${pool}/${retainedName}`), env)).status, 200,
    'the signed-derived member remains readable by its hash after withdrawal')
  assert.equal((await worker.fetch(new Request(`https://${host}/${first}`), env)).status, 200,
    'known signed bytes remain servable after the public switch is off')
})

test('a card template is offered by its theme and picture, and only once both are held', async () => {
  const { env } = await fixture()
  const meaning = 'themes:card'
  const host = 'pluginthematrix.com'
  const indexUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const publish = async (stamp, offerings) => worker.fetch(new Request(indexUrl, {
    method: 'PUT', headers: { authorization: await nip98(indexUrl, 'PUT') },
    body: JSON.stringify(await signedIndex({ pluginthematrix: head, revolucion: head }, stamp, undefined, offerings)),
  }), env)
  const leafOf = async (key, label, { holdTheme = true, picture } = {}) => {
    const theme = JSON.stringify({ label, concept: 'contour' })
    const themeSig = await sha256Hex(theme)
    if (holdTheme) await env.CONTENT.put(themeSig, theme)
    const layer = JSON.stringify({ name: 'card-theme', label, theme: themeSig, ...(picture ? { picture } : {}) })
    const layerSig = await sha256Hex(layer)
    const meta = JSON.stringify({ meta: 1, layer: layerSig, relation: meaning })
    const metaSig = await sha256Hex(meta)
    await env.CONTENT.put(layerSig, layer)
    await env.CONTENT.put(metaSig, meta)
    return { location: await sha256Hex(`${meaning}:${key}`), metaSig }
  }
  const pool = await sha256Hex('host:offerings')
  const offered = async () => {
    const names = (await (await worker.fetch(new Request(`https://${host}/${pool}/`), env)).text()).trim().split('\n').filter(Boolean)
    const rows = await Promise.all(names.map(async n => (await worker.fetch(new Request(`https://${host}/${pool}/${n}`), env)).json()))
    return rows.filter(r => r.kind === 'host:creation' && r.meaning === meaning)
  }

  const held = await leafOf('a/template/contour', 'Contour')
  const missing = await leafOf('a/template/photo', 'Photo', { holdTheme: false })
  const lostPicture = await leafOf('a/template/monogram', 'Monogram', { picture: 'e'.repeat(64) })
  const declared = {
    [held.location]: { meaning, key: 'a/template/contour', head: held.metaSig, title: 'Contour', host },
    [missing.location]: { meaning, key: 'a/template/photo', head: missing.metaSig, title: 'Photo', host },
    [lostPicture.location]: { meaning, key: 'a/template/monogram', head: lostPicture.metaSig, title: 'Monogram', host },
  }
  await publish(1_800_000_101, declared)
  assert.deepEqual((await offered()).map(r => r.title), ['Contour'],
    'only the template whose theme (and picture, when it names one) is held is listed')
  const bag = `https://${host}/content/${held.location}/`
  assert.deepEqual(await (await worker.fetch(new Request(`${bag}00000000`), env)).json(), { layer: held.metaSig })
})

test('a public creation waits for staged bytes and rejects a false location', async () => {
  const { env } = await fixture()
  const meaning = 'themes:text'
  const key = 'quiet'
  const location = await sha256Hex(`${meaning}:${key}`)
  const layer = JSON.stringify({ name: 'text-theme', label: 'Quiet', read: 'readable', code: 'monospace' })
  const layerSig = await sha256Hex(layer)
  const meta = JSON.stringify({ meta: 1, layer: layerSig, relation: meaning })
  const metaSig = await sha256Hex(meta)
  const offer = { meaning, key, head: metaSig, title: 'Quiet', host: 'pluginthematrix.com' }
  const url = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const request = async (offerings, stamp) => worker.fetch(new Request(url, {
    method: 'PUT', headers: { authorization: await nip98(url, 'PUT') },
    body: JSON.stringify(await signedIndex({ pluginthematrix: head }, stamp, undefined, offerings)),
  }), env)
  assert.equal((await request({ ['a'.repeat(64)]: offer }, 1_800_000_001)).status, 400)
  assert.equal((await request({ [location]: offer }, 1_800_000_001)).status, 503)
  assert.equal((await worker.fetch(new Request(`https://pluginthematrix.com/content/${location}/`), env)).status, 404)
  await env.CONTENT.put(metaSig, meta)
  assert.equal((await request({ [location]: offer }, 1_800_000_001)).status, 503,
    'the meta envelope alone does not stage its typed layer')
  await env.CONTENT.put(layerSig, layer)
  assert.equal((await request({ [location]: offer }, 1_800_000_001)).status, 200,
    'retrying the same signed index repairs an interrupted location append')
  assert.equal(await (await worker.fetch(new Request(`https://pluginthematrix.com/content/${location}/`), env)).text(), '00000000\n')
})

test('an unknown creation meaning stays off the public projection', async () => {
  const { env } = await fixture()
  const meaning = 'beehaviors:code'
  const key = 'unresolved'
  const location = await sha256Hex(`${meaning}:${key}`)
  const layer = JSON.stringify({ name: 'beehavior', dependency: 'a'.repeat(64) })
  const layerSig = await sha256Hex(layer)
  const meta = JSON.stringify({ meta: 1, layer: layerSig, relation: meaning })
  const metaSig = await sha256Hex(meta)
  await env.CONTENT.put(layerSig, layer)
  await env.CONTENT.put(metaSig, meta)
  const url = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const event = await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_001, undefined,
    { [location]: { meaning, key, head: metaSig, title: 'Unresolved', host: 'pluginthematrix.com' } })
  assert.equal((await worker.fetch(new Request(url, { method: 'PUT',
    headers: { authorization: await nip98(url, 'PUT') }, body: JSON.stringify(event) }), env)).status, 200)
  const pool = await sha256Hex('host:offerings')
  const listing = await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/`), env)
  const members = await Promise.all((await listing.text()).trim().split('\n').map(async name =>
    (await worker.fetch(new Request(`https://pluginthematrix.com/${pool}/${name}`), env)).json()))
  assert(!members.some(row => row.kind === 'host:creation'))
  assert(![...env.CONTENT.held.keys()].some(name => name.endsWith(`/${location}/00000000`)))
})

test('equal meaning and key on two hosts keep separate location histories', async () => {
  const firstIndex = await signedIndex({ pluginthematrix: head, revolucion: head })
  const secondIndex = await indexBy(assessorKey, {}, 1_800_000_100)
  const { env } = await fixture(firstIndex, {
    ...ONE_ZONE,
    'other.example': { title: 'Other', lineage: 'other', frontDoor: true,
      publishers: [{ pubkey: assessor, primary: true }] },
  })
  env.HIVES = kvMap(new Map([[pubkey, JSON.stringify(firstIndex)], [assessor, JSON.stringify(secondIndex)]]))
  const meaning = 'themes:text'
  const key = 'shared-name'
  const location = await sha256Hex(`${meaning}:${key}`)
  const putHead = async label => {
    const layer = JSON.stringify({ name: 'text-theme', label, read: 'readable', code: 'monospace' })
    const layerSig = await sha256Hex(layer)
    const meta = JSON.stringify({ meta: 1, layer: layerSig, relation: meaning })
    const metaSig = await sha256Hex(meta)
    await env.CONTENT.put(layerSig, layer)
    await env.CONTENT.put(metaSig, meta)
    return metaSig
  }
  const firstHead = await putHead('First host')
  const secondHead = await putHead('Second host')
  const firstUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const secondUrl = `https://content.pluginthematrix.com/${INDEXES}/${assessor}`
  const firstOffer = { [location]: { meaning, key, head: firstHead, title: 'First host', host: 'pluginthematrix.com' } }
  const secondOffer = { [location]: { meaning, key, head: secondHead, title: 'Second host', host: 'other.example' } }
  assert.equal((await worker.fetch(new Request(firstUrl, { method: 'PUT',
    headers: { authorization: await nip98(firstUrl, 'PUT') },
    body: JSON.stringify(await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_001, undefined, firstOffer)) }), env)).status, 200)
  assert.equal((await worker.fetch(new Request(secondUrl, { method: 'PUT',
    headers: { authorization: await nip98(secondUrl, 'PUT', assessorKey) },
    body: JSON.stringify(await indexBy(assessorKey, {}, 1_800_000_101, undefined, secondOffer)) }), env)).status, 200)
  for (const [host, expected] of [['pluginthematrix.com', firstHead], ['other.example', secondHead]]) {
    const bag = `https://${host}/content/${location}/`
    assert.equal(await (await worker.fetch(new Request(bag), env)).text(), '00000000\n')
    assert.equal((await (await worker.fetch(new Request(`${bag}00000000`), env)).json()).layer, expected)
  }
})

test('a changed index read cannot advance or overwrite an existing location bag', async () => {
  const { env } = await fixture()
  const route = 'https://revolucion.pluginthematrix.com'
  const location = await sha256Hex('revolucion.pluginthematrix.com')
  assert.equal((await doorMeta(`${route}/`, env)).status, 200)
  const key = `${location}/00000000`
  const original = env.CONTENT.held.get(key).slice()
  // The index changes where it is held — its pool member — without passing
  // through a PUT (another isolate, another host).
  env.CONTENT.held.set(`${INDEXES}/${pubkey}`, new TextEncoder().encode(
    JSON.stringify(await signedIndex({ pluginthematrix: head, revolucion: 'b'.repeat(64) }, 1_800_000_001))))
  assert.equal((await doorMeta(`${route}/`, env)).status, 404)
  assert.equal((await worker.fetch(new Request(`${route}/content/${location}/`), env)).status, 404)
  assert.deepEqual([...env.CONTENT.held.keys()].filter(name => name.startsWith(`${location}/`)), [key])
  assert.deepEqual(env.CONTENT.held.get(key), original)
})

test('a stale signed index cannot roll a route location backward', async () => {
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_010))
  const route = 'https://revolucion.pluginthematrix.com'
  const location = await sha256Hex('revolucion.pluginthematrix.com')
  assert.equal((await doorMeta(`${route}/`, env)).status, 200)
  const url = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const stale = await signedIndex({ pluginthematrix: head, revolucion: 'b'.repeat(64) }, 1_800_000_009)
  const result = await worker.fetch(new Request(url, { method: 'PUT',
    headers: { authorization: await nip98(url, 'PUT') }, body: JSON.stringify(stale) }), env)
  assert.equal(result.status, 409)
  assert.equal((await doorMeta(`${route}/`, env)).status, 200)
  assert.deepEqual([...env.CONTENT.held.keys()].filter(name => name.startsWith(`${location}/`)), [`${location}/00000000`])
})

test('a known private bag cannot be enumerated through the route location endpoint', async () => {
  const { env } = await fixture()
  const privateAddress = await sha256Hex('private:notes')
  await env.CONTENT.put(`${privateAddress}/00000000`, JSON.stringify({ layer: head }))
  const route = 'https://revolucion.pluginthematrix.com'
  const listing = await worker.fetch(new Request(`${route}/${privateAddress}/`), env)
  assert.equal(listing.status, 404)
  const marker = await worker.fetch(new Request(`${route}/content/${privateAddress}/00000000`), env)
  assert.notEqual(await marker.text(), JSON.stringify({ layer: head }),
    'the generic asset route cannot read a private R2 bag member')
})

test('a site door is readable cross-origin — its manifest carries the open CORS header', async () => {
  const { env } = await fixture()
  const res = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/content/manifest.json'), env)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('access-control-allow-origin'), '*')
})

// ── open is a signed mark ────────────────────────────────────────────────────

const page = (url, extra = {}) =>
  new Request(url, { headers: { 'sec-fetch-dest': 'document', accept: 'text/html,*/*', ...extra } })

test('a door the signed index names serves the engine — no hold, no cookie', async () => {
  const { env, assetRequests } = await fixture()
  env.VISITOR_HOLD = '1' // retired: the var no longer closes anything
  const res = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)
  assert.equal(res.headers.get('x-reason'), null)
  assert.equal(await res.text(), 'visitor engine')
  assert.deepEqual(pages(assetRequests), ['/'])
})

test('a named door whose lineage is not in the signed index is hidden — page, files and descriptor', async () => {
  const { env, assetRequests } = await fixture(await signedIndex({ pluginthematrix: head }))
  const res = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)
  assert.equal(res.status, 404)
  assert.match(await res.text(), /nothing published at revolucion.pluginthematrix.com/)
  const manifest = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/content/manifest.json'), env)
  assert.equal(manifest.status, 404)
  const descriptor = await doorMeta('https://revolucion.pluginthematrix.com/', env)
  assert.equal(descriptor.status, 404)
  assert.deepEqual(assetRequests, [])
})

test('an index whose signature fails opens nothing', async () => {
  const forged = await signedIndex({ pluginthematrix: head, revolucion: head })
  forged.sig = '0'.repeat(128)
  const { env, assetRequests } = await fixture(forged)
  const res = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)
  assert.equal(res.status, 404)
  assert.deepEqual(assetRequests, [])
})

test('an entry signed before doors opens as it did before doors — everywhere', async () => {
  const index = await signedIndex({ pluginthematrix: head, revolucion: head, 'games/arkanoid': head, dylan: head, susan: head,
    favorites: head, 'behaviors/guidance': head, 'revolucion/meetup': head, 'hypercomb/architecture/replication-by-signature': head },
    1_800_000_000, null)
  const { env } = await fixture(index, TWO_ZONES)
  for (const host of ['revolucion.pluginthematrix.com', 'dylan.pluginthematrix.com', 'susan.pluginthematrix.com',
    'pluginthematrix.com', 'favorites.pluginthematrix.com', 'meetup.pluginthematrix.com', 'dylan.hypercomb.com']) {
    const door = await doorMeta(`https://${host}/`, env)
    assert.equal(door.status, 200, host)
  }
  // The ledger lists them too, and nothing was written into the index.
  const ledger = await (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()
  assert(ledger.sites.some((s) => s.lineage === 'dylan' && s.publishers[0].head === head))
  assert.equal(JSON.parse((await env.HIVES.get(pubkey))).content.includes('doors'), false)
})

test('an entry with doors is still obeyed exactly beside one without', async () => {
  const index = await signedIndex({ pluginthematrix: head, susan: head, dylan: head }, 1_800_000_000, { susan: ['hypercomb.com'] })
  const content = JSON.parse(index.content)
  delete content.doors.dylan
  delete content.doors.pluginthematrix
  const reSigned = await signedIndex(content.roots, 1_800_000_000, null, undefined, { doors: content.doors })
  const { env } = await fixture(reSigned, TWO_ZONES)
  assert.equal((await doorMeta('https://susan.hypercomb.com/', env)).status, 200)
  assert.equal((await doorMeta('https://susan.pluginthematrix.com/', env)).status, 404, 'off its doors')
  assert.equal((await doorMeta('https://dylan.pluginthematrix.com/', env)).status, 200, 'no doors entry: opens')
})

test('the drain routes answer the same bytes as the signature addresses', async () => {
  const { env } = await fixture()
  const same = async (named, address) => {
    const a = await (await worker.fetch(new Request(named), env)).text()
    const b = await (await worker.fetch(new Request(address), env)).text()
    assert.equal(a, b, named)
  }
  await same('https://pluginthematrix.com/publications.json', `https://pluginthematrix.com/${PUBLICATIONS}`)
  await same('https://pluginthematrix.com/trials.json', `https://pluginthematrix.com/${TRIALS}`)
  await same(`https://content.pluginthematrix.com/hive/${pubkey}`, `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`)
  // An old install still publishes through /hive/<pubkey>, into the same pool member.
  const later = await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_050)
  const url = `https://content.pluginthematrix.com/hive/${pubkey}`
  const put = await worker.fetch(new Request(url, { method: 'PUT',
    headers: { authorization: await nip98(url, 'PUT') }, body: JSON.stringify(later) }), env)
  assert.equal(put.status, 200)
  const held = await (await worker.fetch(new Request(`https://content.pluginthematrix.com/${INDEXES}/${pubkey}`), env)).json()
  assert.equal(held.created_at, 1_800_000_050)
})

test('signed doors switch a branch per domain — on where listed, hidden elsewhere', async () => {
  const index = await signedIndex({ pluginthematrix: head, susan: head }, undefined, { susan: ['hypercomb.com'] })
  const { env, assetRequests } = await fixture(index, TWO_ZONES)
  const on = await worker.fetch(page('https://susan.hypercomb.com/'), env)
  assert.equal(await on.text(), 'visitor engine')
  const off = await worker.fetch(page('https://susan.pluginthematrix.com/'), env)
  assert.equal(off.status, 404)
  const descriptor = await doorMeta('https://susan.pluginthematrix.com/', env)
  assert.equal(descriptor.status, 404)
  // The fixture explicitly opens the apex while susan has one chosen domain.
  const legacy = await worker.fetch(page('https://pluginthematrix.com/'), env)
  assert.equal(await legacy.text(), 'visitor engine')
  assert.deepEqual(pages(assetRequests), ['/', '/'])
  // the ledger lists susan only where it opens
  const ledger = await (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()
  const susan = ledger.sites.find((site) => site.lineage === 'susan')
  assert.deepEqual(susan.hosts.map((door) => door.host), ['susan.hypercomb.com'])
})

test('a front-door apex is the shim host card; the ledger and the heap stay on the worker', async () => {
  const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true } }
  const { env, assetRequests } = await fixture(undefined, bindings)
  env.HOST_DOOR_ORIGIN = 'https://door.example/'
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response('host card', { headers: { 'content-type': 'text/html' } }) }
  try {
    const card = await worker.fetch(page('https://pluginthematrix.com/?x=1'), env)
    assert.equal(await card.text(), 'host card')
    assert.deepEqual(asked, ['https://door.example/?x=1'])
    const ledger = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
    assert.ok(Array.isArray((await ledger.json()).sites))
    assert.deepEqual(asked, ['https://door.example/?x=1'])
    assert.deepEqual(assetRequests, [])
  } finally { globalThis.fetch = realFetch }
})

test('the host card names its host in the served HTML — the staged welcome, else the host itself', async () => {
  const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true } }
  const { env } = await fixture(undefined, bindings)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  const shell = '<!doctype html><html><head><title>Hypercomb</title></head><body></body></html>'
  const realFetch = globalThis.fetch
  let welcome = null
  globalThis.fetch = async (url) => String(url).endsWith('/welcome.json')
    ? (welcome ? new Response(JSON.stringify(welcome), { headers: { 'content-type': 'application/json' } }) : new Response('nope', { status: 404 }))
    : new Response(shell, { headers: { 'content-type': 'text/html' } })
  try {
    let html = await (await worker.fetch(page('https://pluginthematrix.com/'), env)).text()
    assert.match(html, /<title>pluginthematrix\.com<\/title>/)
    assert(html.includes('<meta property="og:title" content="pluginthematrix.com">'))
    assert(html.includes('<meta property="og:description" content="Discover creations'))
    welcome = { title: 'Plugin the Matrix', tagline: 'Hives & "creations"' }
    html = await (await worker.fetch(page('https://pluginthematrix.com/'), env)).text()
    assert.match(html, /<title>Plugin the Matrix<\/title>/)
    assert(html.includes('<meta name="description" content="Hives &amp; &quot;creations&quot;">'))
    assert(!html.includes('(shim)'))
  } finally { globalThis.fetch = realFetch }
})

test('a front door names itself from the card its publisher signs into welcome:<zone> — a pool, not the shared origin\'s file', async () => {
  const cardBytes = new TextEncoder().encode(JSON.stringify({ title: 'Plugin the Matrix', tagline: 'Creations worth carrying', links: [{ label: 'Tour', href: '/tour/' }] }))
  const cardSig = await sha256Hex(cardBytes)
  const event = await signedIndex({ pluginthematrix: head, 'welcome:pluginthematrix.com': cardSig })
  const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true } }
  const { env } = await fixture(event, bindings)
  env.CONTENT.held.set(cardSig, cardBytes)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    asked.push(String(url))
    return String(url).endsWith('/welcome.json')
      ? new Response(JSON.stringify({ title: 'Shared file' }), { headers: { 'content-type': 'application/json' } })
      : new Response('<!doctype html><html><head><title>Hypercomb</title></head><body></body></html>', { headers: { 'content-type': 'text/html' } })
  }
  try {
    const html = await (await worker.fetch(page('https://pluginthematrix.com/'), env)).text()
    assert.match(html, /<title>Plugin the Matrix<\/title>/)
    assert(html.includes('<meta property="og:description" content="Creations worth carrying">'))
    const data = /<script id="hc-welcome" type="application\/json">([^<]*)<\/script>/.exec(html)
    assert(data, 'the page carries its card for the shim')
    assert.deepEqual(JSON.parse(data[1]), { title: 'Plugin the Matrix', tagline: 'Creations worth carrying', links: [{ label: 'Tour', href: '/tour/' }] })
    // A signed card outranks the shared origin's file, which is not even asked.
    assert(!asked.some((u) => u.endsWith('/welcome.json')))
  } finally { globalThis.fetch = realFetch }
})

test('a front door carries its zone\'s room — a sealed swarm link only, never another shape — even on a card with no title', async () => {
  const link = `https://swarm.hypercomb.com/#swarm=${'a'.repeat(64)}@hypercomb.com~${'K'.repeat(43)}`
  const serve = async (card, staged = null) => {
    const cardBytes = new TextEncoder().encode(JSON.stringify(card))
    const cardSig = await sha256Hex(cardBytes)
    const event = await signedIndex({ pluginthematrix: head, 'welcome:pluginthematrix.com': cardSig })
    const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true } }
    const { env } = await fixture(event, bindings)
    env.CONTENT.held.set(cardSig, cardBytes)
    env.HOST_DOOR_ORIGIN = 'https://door.example'
    const realFetch = globalThis.fetch
    globalThis.fetch = async (url) => String(url).endsWith('/welcome.json')
      ? (staged ? new Response(JSON.stringify(staged), { headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 404 }))
      : new Response('<!doctype html><html><head><title>Hypercomb</title></head><body></body></html>', { headers: { 'content-type': 'text/html' } })
    try {
      const html = await (await worker.fetch(page('https://pluginthematrix.com/'), env)).text()
      const data = /<script id="hc-welcome" type="application\/json">([^<]*)<\/script>/.exec(html)
      return data ? JSON.parse(data[1]) : null
    } finally { globalThis.fetch = realFetch }
  }
  assert.deepEqual(await serve({ title: 'Plugin the Matrix', tagline: 't', links: [], swarm: link }),
    { title: 'Plugin the Matrix', tagline: 't', links: [], swarm: link })
  // Only its room: still the zone's card.
  assert.deepEqual(await serve({ title: '', tagline: '', links: [], swarm: link }), { title: '', tagline: '', links: [], swarm: link })
  // …and a card that only carries a room keeps the staged name around it, never hides it.
  assert.deepEqual(await serve({ title: '', tagline: '', links: [], swarm: link }, { title: 'Staged Name', tagline: 'Staged line' }),
    { title: 'Staged Name', tagline: 'Staged line', links: [], swarm: link })
  // A link in the clear, or anything else in that field, is not carried.
  assert.deepEqual(await serve({ title: 'P', tagline: '', links: [], swarm: 'https://swarm.hypercomb.com/#meet=lecture/rose' }), { title: 'P', tagline: '', links: [] })
  assert.deepEqual(await serve({ title: 'P', tagline: '', links: [], swarm: 'javascript:alert(1)' }), { title: 'P', tagline: '', links: [] })
})

test('the room is the first publisher\'s to give: a co-publisher never puts one on a page its primary shows none on', async () => {
  const link = (c) => `https://swarm.hypercomb.com/#swarm=${c.repeat(64)}@hypercomb.com~${'K'.repeat(43)}`
  const sk2 = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 2 : 0)
  const pubkey2 = hex(schnorr.getPublicKey(sk2))
  const signAs = async (key, pub, roots) => {
    const event = { pubkey: pub, created_at: 1_800_000_000, kind: 30564, tags: [],
      content: JSON.stringify({ roots, doors: Object.fromEntries(Object.keys(roots).map(k => [k, ['pluginthematrix.com']])) }) }
    event.id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(
      JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])))))
    event.sig = hex(schnorr.sign(event.id, key))
    return event
  }
  const serve = async (primaryCard, otherCard, fail = '') => {
    const held = new Map()
    const roots = async (card) => {
      if (!card) return { pluginthematrix: head }
      const bytes = new TextEncoder().encode(JSON.stringify(card))
      const sig = await sha256Hex(JSON.stringify(card))
      held.set(sig, bytes)
      return { pluginthematrix: head, 'welcome:pluginthematrix.com': sig }
    }
    const primaryRoots = await roots(primaryCard)
    const events = {
      [pubkey]: await signAs(sk, pubkey, primaryRoots),
      [pubkey2]: await signAs(sk2, pubkey2, await roots(otherCard)),
    }
    const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true,
      publishers: [{ pubkey: pubkey2, label: 'Guest', primary: false }, { pubkey, label: 'Jaime', primary: true }] } }
    const { env } = await fixture(events[pubkey], bindings)
    for (const [k, v] of held) env.CONTENT.held.set(k, v)
    env.HIVES.get = async (key) => events[key] ? JSON.stringify(events[key]) : null
    // The store throws on the primary's index, or on the card it names.
    const throwing = fail === 'index' ? (key) => key.endsWith(`/${pubkey}`)
      : fail === 'card' ? (key) => key === primaryRoots['welcome:pluginthematrix.com'] : () => false
    const realGet = env.CONTENT.get
    env.CONTENT.get = async (key) => { if (throwing(key)) throw new Error('store down'); return realGet(key) }
    // …or the primary's held index does not verify.
    if (fail === 'forged') env.HIVES.get = async (key) => key === pubkey ? JSON.stringify({ ...events[pubkey], sig: '0'.repeat(128) }) : events[key] ? JSON.stringify(events[key]) : null
    env.HOST_DOOR_ORIGIN = 'https://door.example'
    const realFetch = globalThis.fetch
    globalThis.fetch = async (url) => String(url).endsWith('/welcome.json')
      ? new Response('{}', { status: 404 })
      : new Response('<!doctype html><html><head><title>Hypercomb</title></head><body></body></html>', { headers: { 'content-type': 'text/html' } })
    try {
      const html = await (await worker.fetch(page('https://pluginthematrix.com/'), env)).text()
      const data = /<script id="hc-welcome" type="application\/json">([^<]*)<\/script>/.exec(html)
      return data ? JSON.parse(data[1]) : null
    } finally { globalThis.fetch = realFetch }
  }
  // The primary took its room off (an empty card): the co-publisher's room is not shown, only its name falls through.
  assert.deepEqual(await serve({ title: '', tagline: '', links: [] }, { title: 'Guest', tagline: '', links: [], swarm: link('b') }),
    { title: 'Guest', tagline: '', links: [] })
  assert.equal(await serve({ title: '', tagline: '', links: [] }, { title: '', tagline: '', links: [], swarm: link('b') }), null)
  assert.deepEqual(await serve({ title: 'Mine', tagline: '', links: [] }, { title: 'Guest', tagline: '', links: [], swarm: link('b') }),
    { title: 'Mine', tagline: '', links: [] })
  // The primary's room wins over the co-publisher's.
  assert.deepEqual(await serve({ title: 'Mine', tagline: '', links: [], swarm: link('a') }, { title: '', tagline: '', links: [], swarm: link('b') }),
    { title: 'Mine', tagline: '', links: [], swarm: link('a') })
  // A primary that signs no card leaves the room to the next publisher who does.
  assert.deepEqual(await serve(null, { title: 'Guest', tagline: '', links: [], swarm: link('b') }),
    { title: 'Guest', tagline: '', links: [], swarm: link('b') })
  // A primary card that could not be read is not no card: no room is shown, only the name falls through.
  for (const fail of ['index', 'card', 'forged']) {
    assert.deepEqual(await serve({ title: 'Mine', tagline: '', links: [], swarm: link('a') }, { title: 'Guest', tagline: '', links: [], swarm: link('b') }, fail),
      { title: 'Guest', tagline: '', links: [] }, fail)
  }
  // A room-only primary card keeps the co-publisher's name beside it.
  assert.deepEqual(await serve({ title: '', tagline: '', links: [], swarm: link('a') }, { title: 'Guest', tagline: 'g', links: [], swarm: link('b') }),
    { title: 'Guest', tagline: 'g', links: [], swarm: link('a') })
})

test('a byte mirror serves the host door while retaining its signed read and write routes', async () => {
  const { env } = await fixture()
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  env.HOST_DOOR_HOSTS = 'pluginthematrix.io'
  const bytes = new TextEncoder().encode('mirror bytes')
  const sig = await sha256Hex('mirror bytes')
  env.CONTENT.held.set(sig, bytes)
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async url => { asked.push(String(url)); return new Response('pure host') }
  try {
    assert.equal(await (await worker.fetch(page('https://pluginthematrix.io/hosts'), env)).text(), 'pure host')
    assert.equal(await (await worker.fetch(new Request('https://pluginthematrix.io/pin'), env)).text(), 'pure host')
    assert.equal(await (await worker.fetch(new Request(`https://pluginthematrix.io/${sig}`), env)).text(), 'mirror bytes')
    const deniedWrite = await worker.fetch(new Request(`https://pluginthematrix.io/${sig}`, {
      method: 'PUT', body: 'different bytes',
    }), env)
    assert.equal(deniedWrite.status, 401)
    assert.deepEqual(asked, ['https://door.example/hosts', 'https://door.example/pin'])
  } finally { globalThis.fetch = realFetch }
})

// ── secure delete: the host forgets only what its owner alone claims ───────

async function nip98(url, method, key = sk) {
  const event = { pubkey: hex(schnorr.getPublicKey(key)), created_at: Math.floor(Date.now() / 1000), kind: 27235, tags: [['u', url], ['method', method]], content: '' }
  const serial = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])
  event.id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serial))))
  event.sig = hex(schnorr.sign(event.id, key))
  return 'Nostr ' + btoa(JSON.stringify(event))
}

function heap(objects) {
  return {
    objects,
    head: async (k) => objects.has(k) ? { size: 1, httpMetadata: {}, customMetadata: objects.get(k) } : null,
    get: async (k) => objects.has(k) ? { body: 'x' } : null,
    put: async (k, _b, o) => { objects.set(k, o?.customMetadata ?? {}) },
    delete: async (k) => { objects.delete(k) },
  }
}

test('forget deletes only what the caller alone claims, and never an open head', async () => {
  const other = 'b'.repeat(64)
  const [mine, shared, unclaimed, theirs, open] = ['1', '2', '3', '4', '5'].map((c) => c.repeat(64))
  const objects = new Map([
    [mine, { owner: pubkey }],
    [shared, { owner: pubkey, shared: '1' }],
    [unclaimed, {}],
    [theirs, { owner: other }],
    [open, { owner: pubkey }],
  ])
  const { env } = await fixture(await signedIndex({ revolucion: open }))
  env.CONTENT = heap(objects)
  const url = 'https://content.pluginthematrix.com/forget'
  const res = await worker.fetch(new Request(url, {
    method: 'POST', headers: { authorization: await nip98(url, 'POST'), 'content-type': 'application/json' },
    body: JSON.stringify({ sigs: [mine, shared, unclaimed, theirs, open, 'f'.repeat(64)] }),
  }), env)
  assert.equal(res.status, 200)
  const out = await res.json()
  assert.deepEqual(out.removed, [mine])
  assert.deepEqual(out.kept, { [shared]: 'shared', [unclaimed]: 'unclaimed', [theirs]: 'not-yours', [open]: 'still-open', ['f'.repeat(64)]: 'not-held' })
  assert.equal(objects.has(mine), false)
  assert.equal(objects.has(shared) && objects.has(unclaimed) && objects.has(theirs) && objects.has(open), true)

  const anonymous = await worker.fetch(new Request(url, { method: 'POST', body: JSON.stringify({ sigs: [shared] }) }), env)
  assert.equal(anonymous.status, 401)
})

test('under /content/ a miss is an honest 404, never the SPA page — the pool walk stops at the gap', async () => {
  const pool = 'e'.repeat(64)
  const { env, assetRequests } = await fixture()
  const shipped = new Set([`/content/${pool}/`, `/content/${pool}/00000000`])
  env.ASSETS.fetch = async (request) => {
    const pathname = new URL(request.url).pathname
    assetRequests.push(pathname)
    if (!shipped.has(pathname)) return new Response('not found', { status: 404 })
    return new Response('00000000\n', { headers: { 'content-type': 'text/plain' } })
  }
  const listing = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), '00000000\n')
  const marker = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/00000000`), env)
  assert.equal(marker.status, 200)
  const gap = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${pool}/00000001`), env)
  assert.equal(gap.status, 404)
  assert.match(gap.headers.get('content-type'), /text\/plain/)
  // the page itself still falls back to the shell, asked at `/`
  const deep = await worker.fetch(page('https://revolucion.pluginthematrix.com/some/route'), env)
  assert.equal(deep.status, 404)
  assert.deepEqual(assetRequests.slice(-2), ['/some/route', '/'])
})

// ── Plan A: the allowlist as content (documentation/signed-site-bindings.md) ──
//
// An operator's signed index names a zone's binding artifact; the artifact's
// bytes must hash to that name; only then does it replace the var's entries for
// that zone. Everything short of that leaves SITE_BINDINGS in charge.

const { readFileSync } = await import('node:fs')
const VECTOR = JSON.parse(readFileSync(new URL('./site-bindings.vector.json', import.meta.url), 'utf8'))
const utf8 = (s) => new TextEncoder().encode(s)
const sha256 = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(s))))

function contentStore(objects) {
  const bag = contentBag()
  return {
    ...bag,
    get: async (key) => {
      const marker = await bag.get(key)
      if (marker) return marker
      const text = objects[key]
      if (text === undefined) return null
      const bytes = utf8(text)
      return { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
    },
  }
}

async function operated({ roots, objects, bindings = {}, operators, extra }) {
  const event = await signedIndex(roots, undefined, undefined, undefined, extra)
  const hiveReads = []
  return {
    hiveReads,
    env: {
      SITE_BINDINGS: JSON.stringify(bindings),
      SITE_OPERATORS: JSON.stringify(operators ?? { [VECTOR.zone]: pubkey }),
      HIVES: { get: async (key) => { hiveReads.push(key); return key === pubkey ? JSON.stringify(event) : null } },
      CONTENT: contentStore(objects),
      ASSETS: { fetch: async () => new Response('visitor engine', { headers: { 'content-type': 'text/html' } }) },
    },
  }
}

const publicationsText = async (env) =>
  (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).text()
const sitesOf = async (env) => JSON.parse(await publicationsText(env)).sites

const BOUND_ROOTS = { pluginthematrix: head, revolucion: head, ['binding:' + VECTOR.zone]: VECTOR.recordSig }

test('the binding vector names the test operator and hashes to its own name', async () => {
  assert.equal(VECTOR.operatorPubkey, pubkey)
  assert.equal(await sha256(VECTOR.record), VECTOR.recordSig)
  for (const [meaning, address] of Object.entries(VECTOR.poolAddresses)) assert.equal(await sha256(meaning), address)
})

test("an operator's signed record answers publications.json byte for byte as the var did", async () => {
  const fromVar = await fixture(await signedIndex(BOUND_ROOTS), VECTOR.siteBindings)
  const fromPool = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record } })
  assert.equal(await publicationsText(fromPool.env), await publicationsText(fromVar.env))
})

test('the record is found in the community:hosts pool at the address core derives', async () => {
  const pooled = VECTOR.poolAddresses['community:hosts'] + '/' + VECTOR.recordSig
  const { env } = await operated({ roots: BOUND_ROOTS, objects: { [pooled]: VECTOR.record } })
  const sites = await sitesOf(env)
  assert.deepEqual(sites.map((s) => s.host + '|' + s.title), ['pluginthematrix.com|Plugin the Matrix', 'revolucion.pluginthematrix.com|Revolución'])
})

test('forged bytes, an unnamed record, or a stranger as operator leave the var in charge', async () => {
  // The var binds only the apex, so revolucion can appear only as an IMPLICIT
  // plate — titled by its label — unless a record was believed.
  const apexOnly = { [VECTOR.zone]: VECTOR.siteBindings[VECTOR.zone] }
  const titleOfRevolucion = async (env) => (await sitesOf(env)).find((s) => s.lineage === 'revolucion')?.title

  const forged = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record.replace('Curator', 'Mallory') }, bindings: apexOnly })
  assert.equal(await titleOfRevolucion(forged.env), 'revolucion')

  const unnamed = await operated({ roots: { pluginthematrix: head, revolucion: head }, objects: { [VECTOR.recordSig]: VECTOR.record }, bindings: apexOnly })
  assert.equal(await titleOfRevolucion(unnamed.env), 'revolucion')

  const stranger = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record }, bindings: apexOnly, operators: { [VECTOR.zone]: 'b'.repeat(64) } })
  assert.equal(await titleOfRevolucion(stranger.env), 'revolucion')

  const believed = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record }, bindings: apexOnly })
  assert.equal(await titleOfRevolucion(believed.env), 'Revolución')
})

test('a record speaks for its own zone only, and a publisher it drops is gone on the next read', async () => {
  const record = JSON.parse(VECTOR.record)
  record.payload.sites.push({ ...record.payload.sites[0], host: 'hypercomb.com', lineage: 'hypercomb', title: 'Hypercomb' })
  record.payload.sites[1] = { ...record.payload.sites[1], publishers: [] }
  const text = JSON.stringify(record)
  const sig = await sha256(text)
  const { env } = await operated({ roots: { pluginthematrix: head, revolucion: head, ['binding:' + VECTOR.zone]: sig }, objects: { [sig]: text } })
  const sites = await sitesOf(env)
  assert.equal(sites.some((s) => s.host === 'hypercomb.com'), false)
  assert.deepEqual(sites.find((s) => s.lineage === 'revolucion').publishers, [])
})

test('the floor pool listing never reads an index, even on an operated zone', async () => {
  const { env, hiveReads } = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record } })
  const response = await worker.fetch(new Request('https://pluginthematrix.com/' + await sha256('host:packages') + '/'), env)
  assert.equal(response.status, 200)
  assert.deepEqual(hiveReads, [])
})

test('an undeclared pool is not listed, and repeated probes do not re-read the index', async () => {
  const { env, hiveReads } = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record } })
  const probe = () => worker.fetch(new Request('https://pluginthematrix.com/' + 'c'.repeat(64) + '/'), env)
  assert.equal((await probe()).status, 404)
  const reads = hiveReads.length
  assert.ok(reads <= 1)
  assert.equal((await probe()).status, 404)
  assert.equal(hiveReads.length, reads)
})

test("a pool is listed only while an operator's signed index declares it", async () => {
  const windows = await sha256('hypercomb:windows')
  const member = 'd'.repeat(64)
  const objects = { [VECTOR.recordSig]: VECTOR.record }
  const listingOf = async (env, sig) => {
    await env.CONTENT.put(windows + '/' + member, '{}')
    return worker.fetch(new Request('https://pluginthematrix.com/' + sig + '/'), env)
  }

  const declared = await operated({ roots: BOUND_ROOTS, objects, extra: { listed: ['hypercomb:windows', 'bare', 42] } })
  const listed = await listingOf(declared.env, windows)
  assert.equal(listed.status, 200)
  assert.equal(await listed.text(), member + '\n')
  // A bare word is never declarable: it would address a molecule pool.
  assert.equal((await listingOf(declared.env, await sha256('bare'))).status, 404)

  const silent = await operated({ roots: BOUND_ROOTS, objects })
  assert.equal((await listingOf(silent.env, windows)).status, 404)

  const stranger = await operated({ roots: BOUND_ROOTS, objects, extra: { listed: ['hypercomb:windows'] }, operators: { [VECTOR.zone]: 'b'.repeat(64) } })
  assert.equal((await listingOf(stranger.env, windows)).status, 404)
})

// ── the sandbox door (documentation/module-sandbox.md) ────────────────────
// `try-<change>.<zone>` is a full hive whose own origin names the package the
// approved publisher stamped as `install:try-<change>`; a door with no stamp
// is "nothing here"; everything that is not the package goes to the shell.
const sandboxEnv = async (roots, shellRequests = []) => ({
  SITE_BINDINGS: JSON.stringify({ 'hypercomb.com': { title: 'Hypercomb', lineage: 'hypercomb', publishers: [{ pubkey, label: 'Jaime', primary: true }] } }),
  HIVES: { get: async (key) => key === pubkey ? JSON.stringify(await signedIndex(roots)) : null },
  CONTENT: contentBag(),
  SANDBOX_SHELL_ORIGIN: 'https://shell.example',
  // A try- door (the debugger) is served the framework-free shim, never the web shell.
  DEBUGGER_SHELL_ORIGIN: 'https://debugger.example',
  __shellRequests: shellRequests,
})
const hostPackagesPool = async () => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('host:packages'))))

/** What a sandbox door is, read the one way there is: the newest marker of
 *  its own bag, sign(<try-host>). */
async function sandboxDoor(env, host = 'try-fresh-rooms.hypercomb.com') {
  const bag = await sha256Hex(host)
  const listing = await worker.fetch(new Request(`https://${host}/${bag}/`), env)
  if (listing.status !== 200) return null
  const newest = (await listing.text()).trim().split('\n').at(-1)
  return (await worker.fetch(new Request(`https://${host}/${bag}/${newest}`), env)).json()
}

/** Who assessed the door's root: the members of sign('assess:<root>'). */
async function doorAssessments(env, root, host = 'try-fresh-rooms.hypercomb.com') {
  const pool = await sha256Hex(`assess:${root}`)
  const listing = await worker.fetch(new Request(`https://${host}/${pool}/`), env)
  const keys = (await listing.text()).split('\n').filter(Boolean)
  return Promise.all(keys.map(async (key) => (await worker.fetch(new Request(`https://${host}/${pool}/${key}`), env)).json()))
}

test('a try- door names the stamped sandbox root as its one package', async () => {
  const root = 'b'.repeat(64)
  const env = await sandboxEnv({ 'install:try-fresh-rooms': root, 'install:essentials': head })
  const pool = await hostPackagesPool()
  const listing = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), '00000000\n')
  const member = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${pool}/00000000`), env)
  assert.equal(await member.text(), `${root}\ntry-fresh-rooms`)
  const site = await sandboxDoor(env)
  assert.equal(site.sandbox, true)
  assert.equal(site.layer, root)
  assert.equal(site.pubkey, pubkey)
  assert.equal(site.channel, 'install:try-fresh-rooms')
})

test('a try- door with no stamp is nothing here, and the live channel never opens one', async () => {
  const env = await sandboxEnv({ 'install:essentials': head, 'try-fresh-rooms': head })
  const response = await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/'), env)
  assert.equal(response.status, 404)
})

// jwize, 2026-11-11: "anything built in the debugger (subdomains) should not
// load angular. This will be our process to phase out angular."
test('a try- door hands every other path to the framework-free shim, never the web shell', async () => {
  const env = await sandboxEnv({ 'install:try-fresh-rooms': 'b'.repeat(64) })
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => { seen.push(String(url)); return new Response('<!doctype html><script src="main-TQO2BYYC.js" type="module"></script>', { headers: { 'content-type': 'text/html' } }) }
  try {
    const response = await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/main.js?v=1'), env)
    assert.equal(response.status, 200)
    // The shim's files are its own, at their own paths: nothing is moved under /shell/.
    const page = await (await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/'), env)).text()
    assert.match(page, /src="main-TQO2BYYC\.js"/)
    assert.doesNotMatch(page, /\/shell\/|data-hypercomb-mode/)
    await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/shell/x.js'), env)
    assert.deepEqual(seen, ['https://debugger.example/main.js?v=1', 'https://debugger.example/', 'https://debugger.example/shell/x.js'])
    // With no origin of its own, the debugger's page is the front door's shim.
    seen.length = 0
    await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/pin'), { ...env, DEBUGGER_SHELL_ORIGIN: '', HOST_DOOR_ORIGIN: 'https://door.example/' })
    assert.deepEqual(seen, ['https://door.example/pin'])
    // With neither, it says so. It never falls back to the web shell.
    seen.length = 0
    const unconfigured = await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/'), { ...env, DEBUGGER_SHELL_ORIGIN: '' })
    assert.equal(unconfigured.status, 503)
    assert.equal((await unconfigured.text()).trim(), 'the debugger shell is not configured')
    assert.deepEqual(seen, [])
  } finally { globalThis.fetch = original }
})

// ── management on a site door (jwize, 2026-11-12) ─────────────────────────
// "just have a keyboard shortcut or some url trigger to set up the key and then
// once set up the root serves correctly" / "'@hypercomb' could do that ... to
// reflect management". The site is the site for everyone; `/@hypercomb` marks
// the browser that asked, and from then on its pages are the framework-free shim.
const withShim = async (run) => {
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    seen.push(String(url))
    const path = new URL(String(url)).pathname
    return path === '/pin' || /^\/[0-9a-f]{64}$/.test(path)
      ? new Response('bootstrap bytes', { headers: { 'content-type': 'text/javascript' } })
      : new Response('<!doctype html><title>shim</title>', { headers: { 'content-type': 'text/html' } })
  }
  try { return await run(seen) } finally { globalThis.fetch = original }
}
const marked = (url, init = {}) => new Request(url, { ...init, headers: { cookie: 'other=1; __Host-hc-manage=1', ...(init.headers ?? {}) } })
const typed = (url) => new Request(url, { headers: { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'none' } })

test('a site door serves its website to a visitor, and /@hypercomb marks the browser and serves the shim', async () => {
  const { env, assetRequests } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async (seen) => {
    // A visitor: the website, and the shim is never asked.
    const site = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/'), env)
    assert.equal(await site.text(), 'visitor engine')
    assert.equal(site.headers.get('set-cookie'), null)
    assert.deepEqual(seen, [])
    // The trigger: the shim's management page, and the mark set, first-party and unreadable by script.
    const trigger = await worker.fetch(typed('https://revolucion.pluginthematrix.com/@hypercomb'), env)
    assert.equal(trigger.status, 200)
    const page = await trigger.text()
    assert.match(page, /<title>shim<\/title>/)
    // The page carries what it manages: the site, its publisher and the head they published.
    const record = JSON.parse(/<script id="hc-manage" type="application\/json">([^<]*)<\/script>/.exec(page)[1])
    assert.equal(record.lineage, 'revolucion')
    assert.equal(record.publisher, pubkey)
    assert.equal(record.head, head)
    assert.deepEqual(seen, ['https://debugger.example/@hypercomb'])
    const cookie = trigger.headers.get('set-cookie') ?? ''
    assert.match(cookie, /^__Host-hc-manage=1;/)
    assert.match(cookie, /HttpOnly/)
    assert.match(cookie, /Secure/)
    assert.match(cookie, /SameSite=Lax/)
    // Signing stays the owner's: the management page is not pinned off.
    assert.equal(pages(assetRequests).length, 1)
  })
})

test('a marked browser gets the shim at the root and for the shim\'s own files, its bootstrap included', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async (seen) => {
    const root = await worker.fetch(marked('https://revolucion.pluginthematrix.com/'), env)
    assert.match(await root.text(), /<title>shim<\/title>/)
    assert.doesNotMatch(await (await worker.fetch(marked('https://revolucion.pluginthematrix.com/@hypercomb'), env)).text(), /Object\.defineProperty\(window,"nostr"/)
    await worker.fetch(marked('https://revolucion.pluginthematrix.com/main.js'), env)
    await worker.fetch(marked('https://revolucion.pluginthematrix.com/pin'), env)
    // The pinned bootstrap is a bare signature the heap does not hold: it comes from the shim's deployment.
    const pin = 'c'.repeat(64)
    const bootstrap = await worker.fetch(marked(`https://revolucion.pluginthematrix.com/${pin}`), env)
    assert.equal(await bootstrap.text(), 'bootstrap bytes')
    assert.deepEqual(seen, [
      'https://debugger.example/', 'https://debugger.example/@hypercomb', 'https://debugger.example/main.js',
      'https://debugger.example/pin', `https://debugger.example/${pin}`,
    ])
    // An already-marked browser is not marked again.
    assert.equal((await worker.fetch(marked('https://revolucion.pluginthematrix.com/@hypercomb'), env)).headers.get('set-cookie'), null)
  })
})

test('the leave route takes the mark and the shim\'s service worker away', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async (seen) => {
    const leave = await worker.fetch(marked('https://revolucion.pluginthematrix.com/@hypercomb/leave'), env)
    assert.equal(leave.status, 200)
    assert.match(leave.headers.get('set-cookie') ?? '', /^__Host-hc-manage=;.*Max-Age=0/)
    const page = await leave.text()
    assert.match(page, /serviceWorker\.getRegistrations/)
    assert.match(page, /location\.replace\("\/"\)/)
    assert.match(leave.headers.get('content-security-policy') ?? '', /default-src 'none'/)
    assert.deepEqual(seen, [])
  })
})

test('management never opens on a zone root, nor answers /content/ files differently', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async (seen) => {
    // The apex is the zone root: its pages are its own, marked or not.
    const apex = await worker.fetch(marked('https://pluginthematrix.com/'), env)
    assert.equal(await apex.text(), 'visitor engine')
    const trigger = await worker.fetch(typed('https://pluginthematrix.com/@hypercomb'), env)
    assert.equal(trigger.headers.get('set-cookie'), null)
    // A /content/ file on a managed site door is the same file for everyone.
    await worker.fetch(marked('https://revolucion.pluginthematrix.com/content/file.json'), env)
    assert.deepEqual(seen, [])
  })
})

test('only a visit the owner made marks the browser: never a link from elsewhere, an image, or a zone-wide cookie', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async () => {
    const asked = (headers) => worker.fetch(new Request('https://revolucion.pluginthematrix.com/@hypercomb', { headers }), env)
    // A link from another site, an image from a sibling, a script's fetch: the page at most, never the mark.
    assert.equal((await asked({ 'sec-fetch-dest': 'document', 'sec-fetch-site': 'cross-site' })).headers.get('set-cookie'), null)
    assert.equal((await asked({ 'sec-fetch-dest': 'image', 'sec-fetch-site': 'same-site' })).headers.get('set-cookie'), null)
    assert.equal((await asked({ 'sec-fetch-dest': 'empty', 'sec-fetch-site': 'same-origin' })).headers.get('set-cookie'), null)
    assert.equal((await asked({})).headers.get('set-cookie'), null)
    // What such a visit gets is one link back to the trigger — never the
    // management page, whose own files are the website's for an unmarked browser.
    const stray = await asked({ 'sec-fetch-dest': 'document', 'sec-fetch-site': 'cross-site' })
    const strayPage = await stray.text()
    assert.match(strayPage, /<a class="go" href="\/@hypercomb">/)
    assert.doesNotMatch(strayPage, /hc-manage/)
    assert.match(stray.headers.get('content-security-policy') ?? '', /frame-ancestors 'none'/)
    // Followed from this same site, or with the trailing slash: marked.
    assert.match((await asked({ 'sec-fetch-dest': 'document', 'sec-fetch-site': 'same-origin' })).headers.get('set-cookie') ?? '', /^__Host-hc-manage=1;/)
    assert.match((await worker.fetch(typed('https://revolucion.pluginthematrix.com/@hypercomb/'), env)).headers.get('set-cookie') ?? '', /^__Host-hc-manage=1;/)
    // A plain hc-manage cookie (one a sibling could lay zone-wide) counts for nothing.
    const plain = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/', { headers: { cookie: 'hc-manage=1' } }), env)
    assert.equal(await plain.text(), 'visitor engine')
  })
})

// WHERE THE MANAGED PAGE PUBLISHES (manageRecord.writes; jwize 2026-11-13: "we
// are upgrading something that we replicated"). The site door stays read-only;
// the record names the zone root whose store this deployment writes.
const managedRecordAt = async (env, url) => {
  const page = await (await worker.fetch(typed(url), env)).text()
  const found = /<script id="hc-manage" type="application\/json">([^<]*)<\/script>/.exec(page)
  return found ? JSON.parse(found[1]) : null
}

test('a managed site door names its own zone root as the place its publish writes', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async () => {
    const record = await managedRecordAt(env, 'https://revolucion.pluginthematrix.com/@hypercomb')
    assert.equal(record.writes, 'pluginthematrix.com')
    // A marked browser's write at the site door is refused as every write there is: the door stays read-only.
    const put = await worker.fetch(marked(`https://revolucion.pluginthematrix.com/${INDEXES}/${pubkey}`, { method: 'PUT', body: '{}' }), env)
    assert.equal(put.status, 405)
    assert.match(put.headers.get('x-reason') ?? '', /read-only/)
    const atom = await worker.fetch(marked(`https://revolucion.pluginthematrix.com/${'e'.repeat(64)}`, { method: 'PUT', body: 'x' }), env)
    assert.equal(atom.status, 405)
  })
})

test('a site under a zone whose apex this deployment is not routed for writes at a zone root that is', async () => {
  // jwize.com's apex is his relay; *.jwize.com reads this deployment's store,
  // whose write face is pluginthematrix.com (wrangler.pluginthematrix.toml).
  const bindings = { ...ONE_ZONE, 'jwize.example': { title: 'jwize', lineage: 'jwize.example', routed: false,
    publishers: [{ pubkey, label: 'Jaime', primary: true }] } }
  const event = await signedIndex({ pluginthematrix: head, revolucion: head, 'business-card': head },
    undefined, { 'business-card': ['jwize.example'] })
  const { env } = await fixture(event, bindings)
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async () => {
    const record = await managedRecordAt(env, 'https://business-card.jwize.example/@hypercomb')
    assert.equal(record.lineage, 'business-card')
    assert.equal(record.head, head)
    assert.equal(record.writes, 'pluginthematrix.com')
    // An apex routed here for its writes (ORIGIN_HOSTS) is its sites' own write face.
    const origin = await managedRecordAt({ ...env, ORIGIN_HOSTS: 'jwize.example' }, 'https://business-card.jwize.example/@hypercomb')
    assert.equal(origin.writes, 'jwize.example')
  })
})

test('management opens only on a site published here, never on a made-up name under the zone', async () => {
  const { env } = await fixture()
  env.DEBUGGER_SHELL_ORIGIN = 'https://debugger.example'
  await withShim(async (seen) => {
    const made = await worker.fetch(typed('https://account-recovery.pluginthematrix.com/@hypercomb'), env)
    assert.equal(made.headers.get('set-cookie'), null)
    assert.notEqual(made.status, 200)
    assert.deepEqual(seen, [])
  })
})

// ── the swarm door (documentation/swarm-pools.md, step four) ──────────────
// swarm.<zone> is the host's one room door: the participant shell, pinned to
// the package the zone's publisher signed as `install:swarm` — never the live
// channel. It is served as a sandbox door is, but it is no sandbox: it writes.

test('swarm.<zone> names the package signed as install:swarm, and only that', async () => {
  const root = 'd'.repeat(64)
  const env = await sandboxEnv({ 'install:swarm': root, 'install:essentials': head })
  const pool = await hostPackagesPool()
  const listing = await worker.fetch(new Request(`https://swarm.hypercomb.com/content/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), '00000000\n')
  const member = await worker.fetch(new Request(`https://swarm.hypercomb.com/content/${pool}/00000000`), env)
  assert.equal(await member.text(), `${root}\nswarm`)
})

test('a host that signed no install:swarm has no swarm door — the live channel never opens one', async () => {
  const env = await sandboxEnv({ 'install:essentials': head })
  const response = await worker.fetch(new Request('https://swarm.hypercomb.com/'), env)
  assert.equal(response.status, 404)
})

test('the swarm door hands every other path to the participant shell', async () => {
  const env = await sandboxEnv({ 'install:swarm': 'd'.repeat(64) })
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => { seen.push(String(url)); return new Response('<!doctype html>shell', { headers: { 'content-type': 'text/html' } }) }
  try {
    const response = await worker.fetch(new Request('https://swarm.hypercomb.com/'), env)
    assert.equal(response.status, 200)
    assert.equal(await response.text(), '<!doctype html>shell')
    assert.deepEqual(seen, ['https://shell.example/'])
  } finally { globalThis.fetch = original }
})

test('a door asks for its shell bundles under /shell/, and /shell/<file> is the shell origin\'s file', async () => {
  const env = await sandboxEnv({ 'install:swarm': 'd'.repeat(64) })
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => {
    seen.push(String(url))
    return String(url).endsWith('/')
      ? new Response('<script src="polyfills-AB12.js" type="module"></script><link rel="modulepreload" href="chunk-ZZ9.js"><script src="main-TQO2BYYC.js" type="module"></script><link rel="stylesheet" href="styles-Q1.css"><script src="env.js"></script>', { headers: { 'content-type': 'text/html' } })
      : new Response('js', { headers: { 'content-type': 'text/javascript' } })
  }
  try {
    const page = await (await worker.fetch(new Request('https://swarm.hypercomb.com/'), env)).text()
    assert.match(page, /src="\/shell\/polyfills-AB12\.js"/)
    assert.match(page, /href="\/shell\/chunk-ZZ9\.js"/)
    assert.match(page, /src="\/shell\/main-TQO2BYYC\.js"/)
    assert.match(page, /href="\/shell\/styles-Q1\.css"/)
    assert.match(page, /src="env\.js"/)
    const script = await worker.fetch(new Request('https://swarm.hypercomb.com/shell/main-TQO2BYYC.js'), env)
    assert.equal(script.status, 200)
    assert.deepEqual(seen, ['https://shell.example/', 'https://shell.example/main-TQO2BYYC.js'])
  } finally { globalThis.fetch = original }
})

test('a door runs the core its shell came with — the import map and the core preloads go under /shell/ too', async () => {
  // The asset store's /hypercomb-core.runtime.js and /core/* are the visitor
  // build's, as old as the last worker deploy; a newer shell against them died
  // ("does not provide an export named 'addressSegment'", 2026-10-24).
  const env = await sandboxEnv({ 'install:swarm': 'd'.repeat(64) })
  const seen = []
  const original = globalThis.fetch
  const page = [
    `<script>var CORE = { '@hypercomb/core': '/hypercomb-core.runtime.js' };</script>`,
    '<link rel="modulepreload" href="chunk-ZZ9.js"><link rel="modulepreload" href="/hypercomb-core.runtime.js"><link rel="modulepreload" href="/core/dist/index.js">',
    '<script src="main-TQO2BYYC.js" type="module"></script><script src="env.js"></script>',
  ].join('')
  globalThis.fetch = async (url) => {
    seen.push(String(url))
    return String(url).endsWith('/')
      ? new Response(page, { headers: { 'content-type': 'text/html' } })
      : new Response('export {}', { headers: { 'content-type': 'text/javascript' } })
  }
  try {
    const html = await (await worker.fetch(new Request('https://swarm.hypercomb.com/'), env)).text()
    assert.match(html, /'@hypercomb\/core': '\/shell\/hypercomb-core\.runtime\.js'/)
    assert.match(html, /href="\/shell\/hypercomb-core\.runtime\.js"/)
    assert.match(html, /href="\/shell\/core\/dist\/index\.js"/)
    assert.match(html, /href="\/shell\/chunk-ZZ9\.js"/)
    assert.match(html, /src="env\.js"/, 'files that are not the shell\'s bundles or its core stay as they were')
    assert.doesNotMatch(html, /["']\/hypercomb-core\.runtime\.js["']|["']\/core\/dist\//, 'no core reference is left on the asset path')
    // The runtime's own `./core/dist/index.js` lands here, and is the shell origin's.
    const core = await worker.fetch(new Request('https://swarm.hypercomb.com/shell/core/dist/index.js'), env)
    assert.equal(core.status, 200)
    // The core changes under its name: revalidated every load, never held for hours.
    assert.equal(core.headers.get('cache-control'), 'no-cache')
    const bundle = await worker.fetch(new Request('https://swarm.hypercomb.com/shell/main-TQO2BYYC.js'), env)
    assert.notEqual(bundle.headers.get('cache-control'), 'no-cache', 'a hashed bundle keeps its cache rules')
    assert.deepEqual(seen, ['https://shell.example/', 'https://shell.example/core/dist/index.js', 'https://shell.example/main-TQO2BYYC.js'])
  } finally { globalThis.fetch = original }
})

test('the door answers its one package at the flat pool address too — where a shell asks first', async () => {
  const root = 'd'.repeat(64)
  const env = await sandboxEnv({ 'install:swarm': root })
  const pool = await hostPackagesPool()
  const listing = await worker.fetch(new Request(`https://swarm.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), '00000000\n')
  const member = await worker.fetch(new Request(`https://swarm.hypercomb.com/${pool}/00000000`), env)
  assert.equal(await member.text(), `${root}\nswarm`)
})

test('a write from the swarm door is not refused as a sandbox write', async () => {
  const env = await sandboxEnv({ 'install:swarm': 'd'.repeat(64) })
  const bytes = new TextEncoder().encode('a room note')
  const sig = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
  const response = await worker.fetch(new Request(`https://hypercomb.com/${sig}`, { method: 'PUT', body: bytes, headers: { origin: 'https://swarm.hypercomb.com' } }), env)
  assert.notEqual(await response.clone().text().then(t => /sandbox/i.test(t)), true)
})

// ── the messages door (documentation/messages.md, "Its own address") ──────
// messages.<zone> is served as the swarm door is, pinned to `install:messages`.

test('messages.<zone> names the package signed as install:messages, at both addresses, and only that', async () => {
  const root = 'e'.repeat(64)
  const env = await sandboxEnv({ 'install:messages': root, 'install:swarm': 'd'.repeat(64), 'install:essentials': head })
  const pool = await hostPackagesPool()
  for (const at of [`/content/${pool}/`, `/${pool}/`]) {
    const listing = await worker.fetch(new Request(`https://messages.hypercomb.com${at}`), env)
    assert.equal(await listing.text(), '00000000\n')
    const member = await worker.fetch(new Request(`https://messages.hypercomb.com${at}00000000`), env)
    assert.equal(await member.text(), `${root}\nmessages`)
  }
})

test('a host that signed no install:messages has no messages door', async () => {
  const env = await sandboxEnv({ 'install:essentials': head, 'install:swarm': 'd'.repeat(64) })
  const response = await worker.fetch(new Request('https://messages.hypercomb.com/'), env)
  assert.equal(response.status, 404)
})

test('the messages door opens in its own shell where one is named, and the swarm door keeps the other', async () => {
  const env = { ...await sandboxEnv({ 'install:messages': 'e'.repeat(64), 'install:swarm': 'd'.repeat(64) }), MESSAGES_SHELL_ORIGIN: 'https://messages-shell.example' }
  const seen = []
  const original = globalThis.fetch
  globalThis.fetch = async (url) => { seen.push(String(url)); return new Response('<!doctype html>shell', { headers: { 'content-type': 'text/html' } }) }
  try {
    for (const host of ['messages', 'swarm']) assert.equal((await worker.fetch(new Request(`https://${host}.hypercomb.com/`), env)).status, 200)
    delete env.MESSAGES_SHELL_ORIGIN
    await worker.fetch(new Request('https://messages.hypercomb.com/'), env)
    assert.deepEqual(seen, ['https://messages-shell.example/', 'https://shell.example/', 'https://shell.example/'])
  } finally { globalThis.fetch = original }
})

// THE TRANSFER PACK (hypercomb-runtime transfer-pack.ts): `module commit`
// stamps `pack:try-<change>` beside the sandbox, and the door answers the
// transfer:packs member for the root it serves — for that root only.
const transferPacksPool = async () => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('transfer:packs'))))

test('a try- door answers its root\'s transfer pack from the publisher\'s pack key', async () => {
  const [root, pack] = ['b'.repeat(64), 'c'.repeat(64)]
  const env = await sandboxEnv({ 'install:try-fresh-rooms': root, 'pack:try-fresh-rooms': pack })
  const packs = await transferPacksPool()
  const pointer = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${packs}/${root}`), env)
  assert.equal(pointer.status, 200)
  assert.equal(await pointer.text(), pack)
  assert.equal(pointer.headers.get('cache-control'), 'no-store')
  // Another root is not this door's package, so it has no pack here.
  const other = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${packs}/${'d'.repeat(64)}`), env)
  assert.equal(other.status, 404)
})

test('the messages door answers the transfer pack this host noted for its root, for that root only, and only while it holds it', async () => {
  const [root, pack] = [await sha256('messages root'), await sha256('messages pack')]
  const env = await sandboxEnv({ 'install:messages': root })
  const packs = await sha256('transfer:packs')
  const ask = (of) => worker.fetch(new Request(`https://messages.hypercomb.com/content/${packs}/${of}`), env)
  assert.equal((await ask(root)).status, 404, 'no note, no pack')
  await env.CONTENT.put(`${packs}/${root}`, new TextEncoder().encode(pack))
  assert.equal((await ask(root)).status, 404, 'a note naming bytes this host lacks names nothing')
  await env.CONTENT.put(pack, new TextEncoder().encode('messages pack'))
  const answer = await ask(root)
  assert.equal(answer.status, 200)
  assert.equal(await answer.text(), pack)
  assert.equal(answer.headers.get('cache-control'), 'no-store')
  const other = await sha256('another root')
  await env.CONTENT.put(`${packs}/${other}`, new TextEncoder().encode(pack))
  assert.equal((await ask(other)).status, 404, 'another root is not this door\'s')
})

test('a try- door with no pack key says so, and the visitor installs file by file', async () => {
  const root = 'b'.repeat(64)
  const env = await sandboxEnv({ 'install:try-fresh-rooms': root })
  const packs = await transferPacksPool()
  const pointer = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${packs}/${root}`), env)
  assert.equal(pointer.status, 404)
  assert.equal(await pointer.text(), 'no pack\n')
  // Every read route answers a flagged miss the same way (quietMiss): 204, no
  // body, and what the 404 said in X-Reason.
  const quiet = await worker.fetch(new Request(`https://try-fresh-rooms.hypercomb.com/content/${packs}/${root}?held`), env)
  assert.equal(quiet.status, 204)
  assert.equal(quiet.headers.get('x-reason'), 'no pack')
  assert.equal(await quiet.text(), '')
})

test('a try- door names the published change and the host AI review beside the sandbox', async () => {
  const [root, change, review] = ['b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64)]
  const env = await sandboxEnv({ 'install:try-fresh-rooms': root, 'change:try-fresh-rooms': change, 'review:try-fresh-rooms': review })
  const site = await sandboxDoor(env)
  assert.equal(site.change, change)
  assert.equal(site.review, review)
})

// PROMOTED: `try-<change>.<zone>` becomes `<change>.<zone>` (jwize 2026-09-24).
// `module promote <change>` stamps the trial's root as `install:<change>`, and
// the published site answers its package pool and pack from that key.
test('a promoted site runs the package its try- door ran', async () => {
  const [root, pack] = ['b'.repeat(64), 'c'.repeat(64)]
  const { env, assetRequests } = await fixture(await signedIndex({ 'fresh-rooms': head, 'install:fresh-rooms': root, 'pack:fresh-rooms': pack }))
  const pool = await hostPackagesPool()
  const member = await worker.fetch(new Request(`https://fresh-rooms.pluginthematrix.com/content/${pool}/00000000`), env)
  assert.equal(member.status, 200)
  assert.equal(await member.text(), `${root}\nfresh-rooms`)
  const packs = await transferPacksPool()
  assert.equal(await (await worker.fetch(new Request(`https://fresh-rooms.pluginthematrix.com/content/${packs}/${root}`), env)).text(), pack)
  assert.deepEqual(assetRequests, [])
})

test('a site with no promoted package runs the engine\'s own, and an unpublished one opens nothing', async () => {
  const pool = await hostPackagesPool()
  const plain = await fixture(await signedIndex({ 'fresh-rooms': head }))
  await worker.fetch(new Request(`https://fresh-rooms.pluginthematrix.com/content/${pool}/00000000`), plain.env)
  assert.deepEqual(plain.assetRequests, [`/content/${pool}/00000000`])
  // A package alone is not a site: its hive must be published there.
  const bare = await fixture(await signedIndex({ 'install:fresh-rooms': 'b'.repeat(64) }))
  const response = await worker.fetch(new Request(`https://fresh-rooms.pluginthematrix.com/content/${pool}/00000000`), bare.env)
  assert.equal(response.status, 404)
})

// ── public assessments: anyone assesses a sandbox under their own key ─────
const assessorKey = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 2 : 0)
const assessor = hex(schnorr.getPublicKey(assessorKey))
async function indexBy(key, roots, createdAt = 1_800_000_100, doors, offerings) {
  const event = { pubkey: hex(schnorr.getPublicKey(key)), created_at: createdAt, kind: 30564, tags: [],
    content: JSON.stringify({ roots, ...(doors ? { doors } : {}), ...(offerings ? { offerings } : {}) }) }
  const serial = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])
  event.id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serial))))
  event.sig = hex(schnorr.sign(event.id, key))
  return event
}
const kvMap = (values = new Map()) => ({ values, get: async (k) => values.get(k) ?? null, put: async (k, v) => { values.set(k, String(v)) } })

test('one route location follows its selected publisher even if another key is listed first', async () => {
  const otherIndex = await indexBy(assessorKey, { revolucion: 'b'.repeat(64) }, 1_800_000_001,
    { revolucion: ['pluginthematrix.com'] })
  const bindings = { ...ONE_ZONE,
    'revolucion.pluginthematrix.com': { ...ONE_ZONE['revolucion.pluginthematrix.com'],
      publishers: [{ pubkey: assessor, label: 'Other' }, { pubkey, label: 'Jaime', primary: true }] } }
  const { env } = await fixture(undefined, bindings)
  const originalGet = env.HIVES.get
  env.HIVES.get = async key => key === assessor ? JSON.stringify(otherIndex) : originalGet(key)
  const route = 'https://revolucion.pluginthematrix.com'
  const site = await doorMeta(`${route}/`, env)
  assert.equal(site.record.layer, head)
  assert.equal(site.record.pubkey, pubkey, 'the selected publisher, not the first listed')
  const location = await sha256Hex('revolucion.pluginthematrix.com')
  const marker = await worker.fetch(new Request(`${route}/content/${location}/00000000`), env)
  assert.equal((await marker.json()).layer, head)
})

test('writing an index that names assess:<root> lists its signer as an assessor of that root', async () => {
  const root = 'e'.repeat(64)
  const HIVES = kvMap()
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES, CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`assess:${root}`]: 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  // A member of the root's pool, named by the assessor's key — never a KV list.
  assert(CONTENT.held.has(`${await sha256Hex(`assess:${root}`)}/${assessor}`))
  assert.equal(HIVES.values.get(`assessors:${root}`), undefined)
  // A SHARED CHANGE IS READ FROM THE ROOT, NOT FROM A DOOR: the pool is named
  // among the assessment pools, so its own address lists its assessors there.
  const pool = await sha256Hex(`assess:${root}`)
  assert(CONTENT.held.has(`${await sha256Hex('assess:pools')}/${pool}`))
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}
`)
  const stranger = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('assess:' + 'b'.repeat(64))}/`), env)
  assert.equal(stranger.status, 404)
})

test('writing an index that names safety:<subject> lists its signer in that subject\'s claim pool, and says nothing of the claim', async () => {
  const subject = 'c'.repeat(64)
  const claim = 'f'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`safety:${subject}`]: claim, 'safety:not-a-sig': 'e'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`safety:${subject}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the subject\'s pool, named by the claimer\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('safety:pools')}/${pool}`), 'and the pool is named among the safety pools')
  assert(!CONTENT.held.has(`${await sha256Hex('safety:pools')}/${await sha256Hex('safety:not-a-sig')}`), 'a key that names no signature opens no pool')
  // Asked at its address, the pool lists who claimed: keys only. The claim is
  // read from the claimer's own index, never from what this host lists.
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  const text = await listing.text()
  assert.equal(text, `${assessor}\n`)
  assert(!text.includes(claim), 'membership only: the listing carries no claim')
  const stranger = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('safety:' + 'b'.repeat(64))}/`), env)
  assert.equal(stranger.status, 404)
  const quiet = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('safety:' + 'b'.repeat(64))}/?held`), env)
  assert.equal(quiet.status, 204)
})

test('writing an index that names attest:<record> lists its signer in that derivation\'s attestation pool, at its own address', async () => {
  const record = 'a'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`attest:${record}`]: 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`attest:${record}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the record\'s pool, named by the attester\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('attest:pools')}/${pool}`), 'and the pool is named among the attestation pools')
  // Asked at its address, the pool lists its attesters; an address that is no pool still answers 404.
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  const stranger = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('attest:' + 'b'.repeat(64))}/`), env)
  assert.equal(stranger.status, 404)
})

test('writing an index that names pictures:<sign(name)> lists its publisher in that name\'s picture pool, and the name pool stays closed', async () => {
  const name = 'a'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`pictures:${name}`]: 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`pictures:${name}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the name\'s picture pool, named by the publisher\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('pictures:pools')}/${pool}`), 'and the pool is named among the picture pools')
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  // The name's own pool (the molecule) is never listed.
  const molecule = await worker.fetch(new Request(`https://content.hypercomb.com/${name}/`), env)
  assert.equal(molecule.status, 404)
})

test('writing an index that names details:<item> lists its speaker in that item\'s details pool', async () => {
  const item = 'b'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`details:${item}`]: 'f'.repeat(64), 'details:not-a-sig': 'e'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`details:${item}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the item\'s details pool, named by the speaker\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('details:pools')}/${pool}`), 'and the pool is named among the details pools')
  assert(!CONTENT.held.has(`${await sha256Hex('details:pools')}/${await sha256Hex('details:not-a-sig')}`), 'a key that names no item opens no pool')
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  // An item nobody spoke about is no pool here, and says so quietly when asked with the flag.
  const quiet = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex(`details:${'c'.repeat(64)}`)}/?held`), env)
  assert.equal(quiet.status, 204)
})

test('writing an index that names page:<base> lists its contributor in that page\'s contribution pool', async () => {
  const base = 'a'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`page:${base}`]: 'f'.repeat(64), 'page:not-a-sig': 'e'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`page:${base}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the page\'s contribution pool, named by the contributor\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('page:pools')}/${pool}`), 'and the pool is named among the page pools')
  assert(!CONTENT.held.has(`${await sha256Hex('page:pools')}/${await sha256Hex('page:not-a-sig')}`), 'a key that names no page signature opens no pool')
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  // A page nobody contributed to is no pool here.
  const untouched = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('page:' + 'b'.repeat(64))}/`), env)
  assert.equal(untouched.status, 404)
})

test('writing an index that names list:<sign(name)> lists its offerer in that need\'s list pool, and the name pool stays closed', async () => {
  const name = 'a'.repeat(64)
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { [`list:${name}`]: 'f'.repeat(64), 'list:not-a-sig': 'e'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex(`list:${name}`)
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'a member of the need\'s list pool, named by the offerer\'s key')
  assert(CONTENT.held.has(`${await sha256Hex('list:pools')}/${pool}`), 'and the pool is named among the list pools')
  assert(!CONTENT.held.has(`${await sha256Hex('list:pools')}/${await sha256Hex('list:not-a-sig')}`), 'a key that names no molecule address opens no pool')
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  // The name's own pool (the molecule) is never listed.
  const molecule = await worker.fetch(new Request(`https://content.hypercomb.com/${name}/`), env)
  assert.equal(molecule.status, 404)
  // A need nobody offered for is no pool here; asked with ?held it is a quiet 204.
  const untouched = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('list:' + 'b'.repeat(64))}/?held`), env)
  assert.equal(untouched.status, 204)
})

test('a guest who stamps pool:<meaning> is listed at sign(pool:<meaning>), and leaves it when the index drops the key', async () => {
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT, HOST_FRIENDS: assessor }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const write = async (roots, at) => {
    const body = JSON.stringify(await indexBy(assessorKey, roots, at))
    const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
    assert(response.ok, `index written (${response.status})`)
  }
  await write({ 'pool:recipe:entry': 'f'.repeat(64), 'pool:Not A Meaning': 'e'.repeat(64), 'pool:nocolon': 'e'.repeat(64) }, 1_800_000_100)
  const pool = await sha256Hex('pool:recipe:entry')
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'the guest is a member, named by their key')
  assert(CONTENT.held.has(`${await sha256Hex('pool:pools')}/${pool}`), 'and the address is named among the offered pools')
  assert(!CONTENT.held.has(`${await sha256Hex('pool:pools')}/${await sha256Hex('pool:nocolon')}`), 'a word with no family opens no listing')
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/?held`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${assessor}\n`)
  // A pool nobody offered here is a quiet 204.
  const untouched = await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('pool:recipe:template')}/?held`), env)
  assert.equal(untouched.status, 204)
  // A key whose held document is not a list for that meaning (a feature list) is no offered pool.
  const features = JSON.stringify({ features: ['assistant'] })
  const featuresSig = await sha256Hex(features)
  CONTENT.held.set(featuresSig, new TextEncoder().encode(features))
  const list = JSON.stringify({ meaning: 'recipe:template', members: [] })
  const listSig = await sha256Hex(list)
  CONTENT.held.set(listSig, new TextEncoder().encode(list))
  await write({ 'pool:recipe:entry': 'f'.repeat(64), 'pool:features:participant': featuresSig, 'pool:recipe:template': listSig }, 1_800_000_150)
  assert(!CONTENT.held.has(`${await sha256Hex('pool:features:participant')}/${assessor}`), 'a feature list is not listed')
  assert(CONTENT.held.has(`${await sha256Hex('pool:recipe:template')}/${assessor}`), 'a held list for its meaning is')
  assert(CONTENT.held.has(`${pool}/${assessor}`), 'and a list not held yet still is')
  // Withdrawn: the key leaves the listing, and the listing stays an (empty) answer.
  await write({}, 1_800_000_200)
  assert(!CONTENT.held.has(`${pool}/${assessor}`), 'the withdrawn key leaves')
  const empty = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/?held`), env)
  assert.equal(empty.status, 200)
  assert.equal(await empty.text(), '')
})

test('a key the host does not keep (an open grant) stamping pool:<meaning> is not listed', async () => {
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { 'pool:recipe:entry': 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const pool = await sha256Hex('pool:recipe:entry')
  assert(!CONTENT.held.has(`${pool}/${assessor}`))
  const listing = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/?held`), env)
  assert.equal(listing.status, 204)
})

test('a try- door lists every signed assessment of its root, and the host AI verdict', async () => {
  const [root, reviewSig, goodRecord] = ['b'.repeat(64), 'd'.repeat(64), 'c'.repeat(64)]
  const HIVES = kvMap(new Map([
    [pubkey, JSON.stringify(await signedIndex({ 'install:try-fresh-rooms': root, 'review:try-fresh-rooms': reviewSig, 'jev:try-fresh-rooms': 'e'.repeat(64) }))],
    [assessor, JSON.stringify(await indexBy(assessorKey, { [`assess:${root}`]: goodRecord }))],
    [`assessors:${root}`, JSON.stringify([assessor, 'not-a-key'])],
  ]))
  const records = new Map([
    [goodRecord, { kind: 'module-assessment', root, verdict: 'refuse', note: 'a'.repeat(64) }],
    [reviewSig, { kind: 'module-review', verdict: 'accept' }],
    ['e'.repeat(64), { kind: 'jev-reading', verdict: 'follows' }],
  ])
  const CONTENT = contentBag()
  const bytesOf = (record) => new TextEncoder().encode(JSON.stringify(record))
  for (const [sig, record] of records) CONTENT.held.set(sig, bytesOf(record))
  const env = {
    SITE_BINDINGS: JSON.stringify({ 'hypercomb.com': { title: 'Hypercomb', lineage: 'hypercomb', publishers: [{ pubkey, label: 'Jaime', primary: true }] } }),
    HIVES,
    CONTENT,
    SANDBOX_SHELL_ORIGIN: 'https://shell.example',
  }
  // The door names the review and Jev's reading by signature; a reader reads
  // their verdicts from those records.
  const site = await sandboxDoor(env)
  assert.deepEqual([site.review, site.jev], [reviewSig, 'e'.repeat(64)])
  // The KV list from before assessors were a pool still drains in, read only.
  assert.deepEqual((await doorAssessments(env, root)).map((a) => [a.pubkey, a.record, a.verdict]), [[assessor, goodRecord, 'refuse']])
  // A record that assesses another root is not an assessment of this one.
  CONTENT.held.set(goodRecord, bytesOf({ kind: 'module-assessment', root: 'a'.repeat(64), verdict: 'accept' }))
  assert.deepEqual(await doorAssessments(env, root), [])
})

// ── the community's translations: who translated, who is missing what ────
test('writing an index that names agent:harness puts the record it points at into that pool, by signature', async () => {
  const HIVES = kvMap()
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES, CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const record = 'b'.repeat(64)
  const body = JSON.stringify(await indexBy(assessorKey, { 'agent:harness': record, 'agent:other': 'c'.repeat(64), 'i18n:ja': 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  const member = async (meaning, name) => CONTENT.held.has(`${await sha256Hex(meaning)}/${name}`)
  assert.equal(await member('agent:harness', record), true)
  assert.equal(await member('agent:harness', assessor), false)
  assert.equal(await member('agent:other', 'c'.repeat(64)), false)
})

test('writing an index that names welcome:<zone> puts that card into the zone\'s pool, by signature', async () => {
  const HIVES = kvMap()
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES, CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const card = 'd'.repeat(64)
  const body = JSON.stringify(await indexBy(assessorKey, { 'welcome:pluginthematrix.com': card, 'welcome:Not A Zone': 'e'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  assert.equal(CONTENT.held.has(`${await sha256Hex('welcome:pluginthematrix.com')}/${card}`), true)
  assert.equal(CONTENT.held.has(`${await sha256Hex('welcome:Not A Zone')}/${'e'.repeat(64)}`), false)
})

test('writing an index that names i18n:<locale> lists its signer as a translator, and i18n-missing:<locale> as missing', async () => {
  const HIVES = kvMap()
  const CONTENT = contentBag()
  const env = { SITE_BINDINGS: '{}', HIVES, CONTENT }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { 'i18n:ja': 'f'.repeat(64), 'i18n-missing:de': 'a'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env)
  assert.equal(response.status, 201)
  // Members of the locales' pools, named by the key — never KV lists.
  const member = async (meaning, name) => CONTENT.held.has(`${await sha256Hex(meaning)}/${name}`)
  assert.equal(await member('i18n:ja', assessor), true)
  assert.equal(await member('i18n-missing:de', assessor), true)
  assert.equal(await member('i18n:locales', 'ja'), true)
  assert.equal(await member('i18n:locales', 'de'), true)
  assert.equal(HIVES.values.size, 0)
  // The index itself is the member of sign('hive:indexes') named by the key.
  assert.equal(await member('hive:indexes', assessor), true)
})

test('an index write answers once the index is held: its notes run after the answer and still land', async () => {
  // Measured with jwize's 126-root index: the notes took 170 storage calls one
  // after another, past the hive's eight seconds, so a write that landed was
  // reported "host unreachable" and the hang-up cut the notes off.
  const CONTENT = contentBag()
  const translators = await sha256Hex('i18n:ja')
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const slowNotes = new Proxy(CONTENT, {
    get(target, prop) {
      const value = target[prop]
      if (prop !== 'put') return typeof value === 'function' ? value.bind(target) : value
      return async (key, ...rest) => {
        if (String(key).startsWith(`${translators}/`)) await gate
        return value.call(target, key, ...rest)
      }
    },
  })
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT: slowNotes }
  const handedOff = []
  const ctx = { waitUntil: (work) => { handedOff.push(work) }, passThroughOnException() {} }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { 'i18n:ja': 'f'.repeat(64) }))
  const response = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', assessorKey) }, body }), env, ctx)
  assert.equal(response.status, 201)
  const member = () => CONTENT.held.has(`${translators}/${assessor}`)
  assert.equal(member(), false, 'answered while the note still waits')
  assert.ok(handedOff.length >= 1, 'the notes were handed to waitUntil')
  release()
  await Promise.all(handedOff)
  assert.equal(member(), true, 'the note landed after the answer')
})

test('a locale is listed from every verified index, at the pool\'s own address, with the older KV lists drained in', async () => {
  const [catalog, missingRecord, stale] = ['c'.repeat(64), 'd'.repeat(64), 'e'.repeat(64)]
  const HIVES = kvMap(new Map([
    [pubkey, JSON.stringify(await signedIndex({ 'i18n:ja': catalog }))],
    [assessor, JSON.stringify(await indexBy(assessorKey, { 'i18n-missing:ja': missingRecord, 'i18n:ja': stale }))],
    ['translators:ja', JSON.stringify([pubkey, assessor, 'not-a-key'])],
    ['missing:ja', JSON.stringify([assessor])],
    ['i18n:locales', JSON.stringify(['ja'])],
  ]))
  const records = new Map([
    [catalog, { kind: 'i18n-catalog', locale: 'ja', namespace: 'app', keys: { 'module.jevfollows': 'すべての規則に従う' }, at: 5 }],
    [missingRecord, { kind: 'i18n-missing', locale: 'ja', keys: ['module.jevread', 7, 'module.focuson'], at: 6 }],
    [stale, { kind: 'i18n-catalog', locale: 'de', keys: { x: 'y' } }],   // names ja in the index, but is a de catalog: not listed
  ])
  const env = {
    SITE_BINDINGS: JSON.stringify({ 'hypercomb.com': { title: 'Hypercomb', lineage: 'hypercomb', publishers: [{ pubkey, label: 'Jaime', primary: true }] } }),
    HIVES,
    CONTENT: { get: async (k) => records.has(k) ? { arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(records.get(k))).buffer } : null, head: async () => null, list: async () => ({ objects: [], truncated: false }) },
  }
  const listed = await (await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('i18n:ja')}`), env)).json()
  assert.deepEqual(listed.meaning, 'i18n:ja')
  assert.deepEqual(listed.members, [catalog])
  assert.deepEqual(listed.translators.map((t) => [t.pubkey, t.label, t.catalog]), [[pubkey, 'Jaime', catalog]])
  assert.deepEqual(listed.missing.map((m) => [m.pubkey, m.record, m.keys]), [[assessor, missingRecord, ['module.jevread', 'module.focuson']]])
  // The pool's own derived address answers the same index — what a published-pool probe fetches.
  const atAddress = await (await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256('i18n:ja')}`), env)).json()
  assert.deepEqual(atAddress.members, [catalog])
  // A locale this host never heard of has no answer at its address; the drain
  // route answers the same bytes as the address while installs still call it.
  assert.equal((await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex('i18n:fr')}`), env)).status, 404)
  const named = await (await worker.fetch(new Request('https://content.hypercomb.com/i18n/ja.json'), env)).json()
  assert.deepEqual(named, atAddress)
})

// ── the trials on a zone: every open try- door, from what the door serves ─
test('a zone lists every open trial from what its door serves, newest first', async () => {
  const [older, newer, changeOld, changeNew, review] = ['b'.repeat(64), 'c'.repeat(64), 'd'.repeat(64), 'e'.repeat(64), 'f'.repeat(64)]
  const HIVES = kvMap(new Map([
    [pubkey, JSON.stringify(await signedIndex({
      'install:try-old-rooms': older, 'change:try-old-rooms': changeOld,
      'install:try-new-rooms': newer, 'change:try-new-rooms': changeNew, 'review:try-new-rooms': review, 'jev:try-new-rooms': 'a'.repeat(63) + '1',
      'install:essentials': head, 'try-not-a-channel': head,
    }))],
    // A second approved publisher: its own trial is listed, and the trial the
    // first publisher also names is the first publisher's — as its door serves.
    [assessor, JSON.stringify(await indexBy(assessorKey, { 'install:try-new-rooms': 'a'.repeat(64), 'install:try-theirs': 'a'.repeat(64) }))],
  ]))
  const records = new Map([
    [changeOld, { kind: 'module-change', changes: [{ section: 'src/a.ts' }], off: ['games/pong'], at: 1000 }],
    [changeNew, { kind: 'module-change', changes: [{ section: 'src/b.ts' }, { section: 7 }], off: [], at: 2000, taken: [{ path: 'commands', root: older }, { path: 7, root: older }, { path: 'x', root: 'short' }] }],
    [review, { kind: 'module-review', verdict: 'refuse' }],
    ['a'.repeat(63) + '1', { kind: 'jev-reading', verdict: 'breaks' }],
  ])
  const zone = (extra = {}) => JSON.stringify({ 'hypercomb.com': { title: 'Hypercomb', lineage: 'hypercomb', publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }], ...extra } })
  const env = {
    SITE_BINDINGS: zone({ frontDoor: true }),
    HOST_DOOR_ORIGIN: 'https://door.example',
    HIVES,
    CONTENT: { get: async (k) => records.has(k) ? { arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(records.get(k))).buffer } : null, head: async () => null, list: async () => ({ objects: [], truncated: false }) },
    SANDBOX_SHELL_ORIGIN: 'https://shell.example',
  }
  // The front door answers the listing itself; it never goes to the host card.
  const listing = await (await worker.fetch(new Request(`https://hypercomb.com/${TRIALS}`), env)).json()
  assert.equal(listing.zone, 'hypercomb.com')
  assert.deepEqual(listing.trials.map((t) => [t.name, t.pubkey, t.package]), [
    ['try-new-rooms', pubkey, newer], ['try-old-rooms', pubkey, older], ['try-theirs', assessor, 'a'.repeat(64)],
  ])
  const [fresh, old, theirs] = listing.trials
  assert.equal(fresh.door, 'https://try-new-rooms.hypercomb.com')
  assert.deepEqual([fresh.at, fresh.sections, fresh.review, fresh.reviewVerdict], [2000, ['src/b.ts'], review, 'refuse'])
  assert.deepEqual([fresh.jev, fresh.jevVerdict, old.jevVerdict], ['a'.repeat(63) + '1', 'breaks', undefined])
  // What a trial took from other builds travels with the listing: adoption is public.
  assert.deepEqual([fresh.taken, old.taken, theirs.taken], [[{ path: 'commands', root: older }], [], []])
  assert.deepEqual([old.sections, old.off, old.reviewVerdict], [['src/a.ts'], ['games/pong'], undefined])
  assert.deepEqual([theirs.at, theirs.publisher, theirs.sections], [null, 'Other', []])
  // Any door on the zone answers the same listing.
  const fromDoor = await (await worker.fetch(new Request(`https://try-old-rooms.hypercomb.com/${TRIALS}`), env)).json()
  assert.deepEqual(fromDoor.trials.map((t) => t.name), ['try-new-rooms', 'try-old-rooms', 'try-theirs'])
  // A zone whose * route is not up lists nothing: none of its doors can be dialled.
  const offZone = await (await worker.fetch(new Request(`https://hypercomb.com/${TRIALS}`), { ...env, SITE_BINDINGS: zone({ wildcard: false }) })).json()
  assert.deepEqual(offZone.trials, [])
})

// ── door safety: the door's page wears its own policy, and a door writes nothing
const doorShell = async (url, env) => {
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response('<!doctype html>shell', { headers: { 'content-type': 'text/html', 'set-cookie': 'shell=1', 'content-encoding': 'gzip' } })
  try { return await worker.fetch(new Request(url), env) } finally { globalThis.fetch = original }
}
const connectSrc = (response) => response.headers.get('content-security-policy').split(';')
  .map((directive) => directive.trim().split(/\s+/)).find(([name]) => name === 'connect-src').slice(1)
const REFUSED = 'a sandbox door writes nothing — do this from your own hive\n'

test('a door wears its own policy: never framed, no bare http or ws, no cookie', async () => {
  const env = await sandboxEnv({ 'install:try-fresh-rooms': 'b'.repeat(64) })
  const response = await doorShell('https://try-fresh-rooms.hypercomb.com/', env)
  assert.equal(response.status, 200)
  assert.equal(await response.text(), '<script>try{Object.defineProperty(window,"nostr",{value:void 0,writable:false,configurable:false})}catch(e){}</script><!doctype html>shell')
  const csp = response.headers.get('content-security-policy')
  for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'none'"]) assert.ok(csp.includes(directive), directive)
  // Scripts are left alone: the shell injects an import map and loads blob: bees.
  assert.doesNotMatch(csp, /default-src|script-src/)
  // Exactly these — no ws:, no bare http:, no origin on this machine.
  assert.deepEqual(connectSrc(response), ["'self'", 'https:', 'wss:', 'blob:', 'data:'])
  assert.equal(response.headers.get('cross-origin-opener-policy'), 'same-origin')
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  assert.match(response.headers.get('permissions-policy'), /camera=\(\), microphone=\(\)/)
  // No data: worker (an opaque origin); the shell's own and blob: workers only.
  assert.ok(csp.includes("worker-src 'self' blob:"))
  assert.equal(response.headers.get('set-cookie'), null)
  assert.equal(response.headers.get('content-encoding'), null)
  // An unconfigured shell still answers under the door's policy.
  const unconfigured = await worker.fetch(new Request('https://try-fresh-rooms.hypercomb.com/'), { ...env, DEBUGGER_SHELL_ORIGIN: '' })
  assert.equal(unconfigured.status, 503)
  assert.match(unconfigured.headers.get('content-security-policy'), /frame-ancestors 'none'/)
})

test('a door on a loopback zone reaches exactly its own two http faces', async () => {
  const env = await sandboxEnv({ 'install:try-fresh-rooms': 'b'.repeat(64) })
  env.SITE_BINDINGS = JSON.stringify({ localhost: { title: 'local', lineage: 'localhost', publishers: [{ pubkey, label: 'Jaime', primary: true }] } })
  const response = await doorShell('http://try-fresh-rooms.localhost:4291/', env)
  assert.equal(response.status, 200)
  assert.deepEqual(connectSrc(response), ["'self'", 'blob:', 'data:', 'http://localhost:4291', 'http://content.localhost:4291'])
})

test('a door writes nothing at our hosts — refused before any route, while home and Node still write', async () => {
  // The signed index: a real NIP-98 PUT that succeeds from anywhere but a door.
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const body = JSON.stringify(await indexBy(assessorKey, { 'try-fresh-rooms': head }))
  const putHive = async (origin) => {
    const env = { SITE_BINDINGS: '{}', HIVES: kvMap(), CONTENT: contentBag() }
    const headers = { authorization: await nip98(url, 'PUT', assessorKey), ...(origin ? { origin } : {}) }
    const response = await worker.fetch(new Request(url, { method: 'PUT', headers, body }), env)
    return { status: response.status, text: await response.text(), written: env.CONTENT.held.has(`${INDEXES}/${assessor}`) }
  }
  // A door on any zone, the loopback harness's included — and an OPAQUE
  // origin, which is what a sandboxed frame or data: worker a door opens sends.
  for (const door of ['https://try-x.hypercomb.com', 'https://try-x.pluginthematrix.com', 'http://try-x.localhost:4291', 'null']) {
    assert.deepEqual(await putHive(door), { status: 403, text: REFUSED, written: false }, door)
  }
  for (const home of ['https://hypercomb.com', undefined]) {
    const { status, written } = await putHive(home)
    assert.deepEqual({ status, written }, { status: 201, written: true }, String(home))
  }

  // The flat heap's PUT /<sig>: the same gate, the same answer.
  const bytes = 'bytes a door would plant'
  const sig = await sha256Hex(bytes)
  const sigUrl = `https://content.hypercomb.com/${sig}`
  const putSig = async (origin) => {
    const objects = new Map()
    // The uploader is one of the host's people (HOST_FRIENDS): only the door refuses it.
    const env = { SITE_BINDINGS: '{}', HOST_FRIENDS: pubkey, CONTENT: heap(objects), GRANTS: kvMap() }
    const headers = { authorization: await nip98(sigUrl, 'PUT'), ...(origin ? { origin } : {}) }
    const response = await worker.fetch(new Request(sigUrl, { method: 'PUT', headers, body: bytes }), env)
    return { status: response.status, held: objects.has(sig) }
  }
  assert.deepEqual(await putSig('https://try-x.hypercomb.com'), { status: 403, held: false })
  assert.deepEqual(await putSig('https://hypercomb.com'), { status: 201, held: true })
  assert.deepEqual(await putSig(undefined), { status: 201, held: true })
})

test('a door runs no worker from the heap — its package cannot start one outside the door policy', async () => {
  const bytes = 'self.onmessage = () => new WebSocket("ws://localhost:2401")'
  const sig = await sha256Hex(bytes)
  const objects = new Map([[sig, {}]])
  const env = { SITE_BINDINGS: '{}', CONTENT: heap(objects) }
  const ask = (host, dest) => worker.fetch(new Request(`https://${host}/${sig}`, { headers: { 'sec-fetch-dest': dest } }), env)
  for (const dest of ['serviceworker', 'worker', 'sharedworker']) {
    assert.equal((await ask('try-x.hypercomb.com', dest)).status, 403, dest)
  }
  // The same bytes still load as a module at a door, and as a worker anywhere else.
  assert.notEqual((await ask('try-x.hypercomb.com', 'script')).status, 403)
  assert.notEqual((await ask('content.hypercomb.com', 'worker')).status, 403)
})

test('text goes out gzipped to a client that takes it; binary, ranges and other clients get the bytes as stored', async () => {
  const { gunzipSync } = await import('node:zlib')
  const sigOf = async (bytes) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
  const page = new TextEncoder().encode('<!doctype html><title>card</title>' + '<p>the card, its scene and its words</p>'.repeat(200))
  const picture = new Uint8Array(4096).map((_, i) => (i * 37) & 0xff)
  picture.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])   // a PNG's header: binary from its first bytes
  const sigs = { page: await sigOf(page), picture: await sigOf(picture) }
  const held = new Map([[sigs.page, page], [sigs.picture, picture]])
  const store = {
    head: async (k) => held.has(k) ? { size: held.get(k).length, httpMetadata: {} } : null,
    get: async (k, o) => {
      const bytes = held.get(k)
      if (!bytes) return null
      const part = o?.range ? bytes.slice(0, 10) : bytes
      return { size: bytes.length, httpMetadata: {}, body: new Response(part).body, arrayBuffer: async () => part.buffer.slice(0), ...(o?.range ? { range: { offset: 0, length: 10 } } : {}) }
    },
  }
  const env = { SITE_BINDINGS: '{}', CONTENT: store }
  const read = (sig, headers = {}) => worker.fetch(new Request(`https://content.hypercomb.com/${sig}`, { headers }), env)

  const gz = await read(sigs.page, { 'accept-encoding': 'gzip, deflate, br' })
  assert.equal(gz.status, 200)
  assert.equal(gz.headers.get('content-encoding'), 'gzip')
  assert.equal(gz.headers.get('content-length'), null)
  assert.match(gz.headers.get('vary'), /Accept-Encoding/)
  assert.equal(gz.headers.get('etag'), `W/"${sigs.page}.gz"`, 'the runtime-encoded answer wears its own weak tag')
  // The runtime encodes: the header asks for gzip and the body is handed over
  // as stored. A body gzipped by hand lost its encodeBody flag when re-wrapped
  // and left gzipped twice — bytes that no longer hashed to their signature.
  const handed = new Uint8Array(await gz.arrayBuffer())
  assert.notEqual(handed[0], 0x1f, 'never gzipped by hand')
  assert.equal(await sigOf(handed), sigs.page, 'the runtime is handed the very bytes the sig names')
  assert.equal(typeof gunzipSync, 'function')

  const raw = await read(sigs.page)
  assert.equal(raw.headers.get('content-encoding'), null, 'a client that does not take gzip gets the bytes as stored')
  assert.equal(raw.headers.get('content-length'), String(page.length))

  const png = await read(sigs.picture, { 'accept-encoding': 'gzip' })
  assert.equal(png.headers.get('content-encoding'), null, 'binary is left as it is')
  assert.equal((await png.arrayBuffer()).byteLength, picture.length)

  const ranged = await read(sigs.page, { 'accept-encoding': 'gzip', range: 'bytes=0-9' })
  assert.equal(ranged.status, 206)
  assert.equal(ranged.headers.get('content-encoding'), null, 'a range read stays exact')

  const revalidated = await read(sigs.page, { 'accept-encoding': 'gzip', 'if-none-match': `W/"${sigs.page}.gz"` })
  assert.equal(revalidated.status, 304, 'the weak tag of the gzipped answer still revalidates')
  assert.equal(revalidated.headers.get('etag'), `W/"${sigs.page}.gz"`)
  assert.equal((await read(sigs.page, { 'if-none-match': `"${sigs.page}"` })).status, 304, 'and so does the strong tag of the stored bytes')
  // A copy cached in the hand-gzipped era (bare W/"<sig>") may not hash to its
  // sig: it is never confirmed, it gets the bytes again.
  const stale = await read(sigs.page, { 'accept-encoding': 'gzip', 'if-none-match': `W/"${sigs.page}"` })
  assert.equal(stale.status, 200, 'the old weak tag is answered with the bytes, never a 304')

  // A MODULE IMPORT IS ENCODED ONCE. The module path re-types the answer by
  // re-wrapping it (asScript); it must still hand the runtime the stored bytes
  // with one gzip header, never a body that is gzip already.
  const asModule = await read(sigs.page, { 'accept-encoding': 'gzip', 'sec-fetch-dest': 'script' })
  assert.equal(asModule.status, 200)
  assert.match(asModule.headers.get('content-type'), /^text\/javascript/)
  assert.equal(asModule.headers.get('content-encoding'), 'gzip')
  const moduleBytes = new Uint8Array(await asModule.arrayBuffer())
  assert.notEqual(moduleBytes[0], 0x1f, 'the module body is not gzipped by hand')
  assert.equal(await sigOf(moduleBytes), sigs.page)
})

test('a door is told only the reads it may make, and its reads still answer', async () => {
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(new Map([[assessor, JSON.stringify(await indexBy(assessorKey, { 'try-fresh-rooms': head }))]])) }
  const url = `https://content.hypercomb.com/${INDEXES}/${assessor}`
  const preflight = (origin) => worker.fetch(new Request(url, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'PUT' } }), env)
  const fromDoor = await preflight('https://try-x.hypercomb.com')
  assert.equal(fromDoor.status, 204)
  assert.equal(fromDoor.headers.get('access-control-allow-methods'), 'GET, HEAD, OPTIONS')
  assert.match((await preflight('https://hypercomb.com')).headers.get('access-control-allow-methods'), /PUT/)
  const read = await worker.fetch(new Request(url, { headers: { origin: 'https://try-x.hypercomb.com' } }), env)
  assert.equal(read.status, 200)
  assert.equal((await read.json()).pubkey, assessor)
})

// ── the host AI answers the people this host admitted ─────────────────────
// WHOSE WORD COUNTS: with AI_WRITERS empty, a key minted a moment ago is not
// admitted just by signing — the zone's bound publishers are.
test('the host AI answers its bound publishers, and a stranger\'s key is refused', async () => {
  const grants = new Map()
  const env = {
    SITE_BINDINGS: JSON.stringify(ONE_ZONE),
    ANTHROPIC_API_KEY: 'test',
    CONTENT: { get: async () => null, head: async () => null },
    GRANTS: { get: async (key) => grants.get(key) ?? null, put: async (key, value) => { grants.set(key, value) } },
  }
  const url = 'https://content.pluginthematrix.com/ai/ask'
  const ask = async (key) => worker.fetch(new Request(url, {
    method: 'POST', headers: { authorization: await nip98(url, 'POST', key), 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'what is here?', stream: false }),
  }), env)
  const upstream = []
  const original = globalThis.fetch
  globalThis.fetch = async (target) => { upstream.push(String(target)); return new Response(JSON.stringify({ content: [{ type: 'text', text: 'tiles' }] }), { headers: { 'content-type': 'application/json' } }) }
  try {
    const stranger = await ask(assessorKey)
    assert.equal(stranger.status, 429)
    assert.match(await stranger.text(), /own publishers only/)
    assert.deepEqual(upstream, [])
    const own = await ask(sk)
    assert.notEqual(own.status, 429)
    assert.deepEqual(upstream, ['https://api.anthropic.com/v1/messages'])
  } finally { globalThis.fetch = original }
})

// ── the guest list is a pool of meaning ───────────────────────────────────
// Each key's grant is the member of sign('host:grants') named by the key; the
// old KV namespace is only read, and a row it alone holds moves into the pool.
const textHeap = (objects = new Map()) => ({
  objects,
  get: async (k) => objects.has(k) ? { text: async () => objects.get(k), arrayBuffer: async () => new TextEncoder().encode(objects.get(k)).buffer } : null,
  head: async (k) => objects.has(k) ? { size: objects.get(k).length, httpMetadata: {} } : null,
  put: async (k, body, o) => {
    if (o?.onlyIf && objects.has(k)) return null
    objects.set(k, typeof body === 'string' ? body : new TextDecoder().decode(body))
    return {}
  },
})

test('an upload records its grant in the host:grants pool, never in KV', async () => {
  const GRANTS_POOL = await sha256Hex('host:grants')
  const kv = kvMap()
  const content = textHeap()
  const env = { SITE_BINDINGS: '{}', HOST_FRIENDS: pubkey, CONTENT: content, GRANTS: kv }
  const bytes = 'a friend\'s upload'
  const url = `https://content.hypercomb.com/${await sha256Hex(bytes)}`
  const res = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT') }, body: bytes }), env)
  assert.equal(res.status, 201)
  const row = JSON.parse(content.objects.get(`${GRANTS_POOL}/${pubkey}`))
  assert.equal(row.usedBytes, bytes.length)
  assert.equal(kv.values.size, 0)
  // The member is not a public read: the flat path answers by signature only.
  const probe = await worker.fetch(new Request(`https://content.hypercomb.com/${GRANTS_POOL}/${pubkey}`), env)
  assert.notEqual(await probe.text(), content.objects.get(`${GRANTS_POOL}/${pubkey}`))
})

test('a grant only KV holds is read, and carried into the pool', async () => {
  const GRANTS_POOL = await sha256Hex('host:grants')
  const expiresAt = Math.floor(Date.now() / 1000) + 3600
  const kv = kvMap(new Map([[pubkey, JSON.stringify({ quotaBytes: 500, usedBytes: 120, expiresAt })]]))
  const content = textHeap()
  const env = { SITE_BINDINGS: '{}', CONTENT: content, GRANTS: kv }
  const url = 'https://content.hypercomb.com/grant'
  const res = await worker.fetch(new Request(url, { headers: { authorization: await nip98(url, 'GET') } }), env)
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { state: 'active', quotaBytes: 500, usedBytes: 120, expiresAt })
  assert.deepEqual(JSON.parse(content.objects.get(`${GRANTS_POOL}/${pubkey}`)), { quotaBytes: 500, usedBytes: 120, expiresAt })
})

test('the AI meter keeps one row per key, in the host:ai-meters pool', async () => {
  const METERS = await sha256Hex('host:ai-meters')
  const content = textHeap()
  const kv = kvMap()
  const env = { SITE_BINDINGS: JSON.stringify(ONE_ZONE), ANTHROPIC_API_KEY: 'test', CONTENT: content, GRANTS: kv }
  const url = 'https://content.pluginthematrix.com/ai/ask'
  const ask = async () => worker.fetch(new Request(url, {
    method: 'POST', headers: { authorization: await nip98(url, 'POST'), 'content-type': 'application/json' },
    body: JSON.stringify({ question: 'what is here?', stream: false }),
  }), env)
  const original = globalThis.fetch
  globalThis.fetch = async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'tiles' }] }), { headers: { 'content-type': 'application/json' } })
  try {
    assert.equal((await ask()).status, 200)
    const first = JSON.parse(content.objects.get(`${METERS}/${pubkey}`))
    assert.equal(first.day, new Date().toISOString().slice(0, 10).replace(/-/g, ''))
    assert.ok(first.used > 0)
    assert.equal((await ask()).status, 200)
    assert.equal(JSON.parse(content.objects.get(`${METERS}/${pubkey}`)).used, first.used * 2)
    assert.equal(kv.values.size, 0)
  } finally { globalThis.fetch = original }
})

// ── the landing pack ──────────────────────────────────────────────────────
// A door serves its head's first view as ONE transfer pack at
// /<sign('content:packs')>/<head>: small members a short walk below the head,
// built once and kept; pictures stay loose; only the door's own head is built.
test('a door packs its head\'s landing view, keeps it, and builds nothing else', async () => {
  const { decodeTransferPack, gunzipBytes } = await import('../../hypercomb-runtime/src/transfer-pack.ts')
  const host = 'landing.pluginthematrix.com'
  const enc = (text) => new TextEncoder().encode(text)
  const child = enc('{"name":"child","cells":[]}')
  const childSig = await sha256Hex('{"name":"child","cells":[]}')
  const picture = new Uint8Array(40_000).fill(7)
  const pictureSig = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', picture)))
  const headText = JSON.stringify({ name: 'home', cells: [childSig], image: pictureSig })
  const headSig = await sha256Hex(headText)
  const held = new Map([[headSig, enc(headText)], [childSig, child], [pictureSig, picture]])
  const bag = await sha256Hex(host)
  held.set(`${bag}/00000001`, enc(JSON.stringify({ layer: headSig })))
  const CONTENT = contentBag(held)
  const env = { SITE_BINDINGS: '{}', CONTENT }
  const PACKS = await sha256Hex('content:packs')
  const ask = (sig) => worker.fetch(new Request(`https://${host}/${PACKS}/${sig}`), env)

  const res = await ask(headSig)
  assert.equal(res.status, 200)
  const members = new Map(decodeTransferPack(await gunzipBytes(new Uint8Array(await res.arrayBuffer()))))
  assert.deepEqual([...members.keys()].sort(), [headSig, childSig].sort())
  assert.equal(new TextDecoder().decode(members.get(childSig)), '{"name":"child","cells":[]}')
  assert.ok(held.has(`${PACKS}/${headSig}`), 'the pack is kept')

  // Kept: served again with the heap gone.
  held.delete(childSig)
  assert.equal((await ask(headSig)).status, 200)
  // Only the door's own head is ever built.
  assert.equal((await ask(childSig)).status, 404)
  assert.ok(!held.has(`${PACKS}/${childSig}`))
})

test('head only: a landing pack stamped for this standing is served without heading its members', async () => {
  const host = 'stamped.pluginthematrix.com'
  const enc = (text) => new TextEncoder().encode(text)
  const childText = '{"name":"child","cells":[]}'
  const child = enc(childText)
  const childSig = await sha256Hex(childText)
  const headText = JSON.stringify({ name: 'home', cells: [childSig] })
  const headSig = await sha256Hex(headText)
  const held = new Map([[headSig, enc(headText)], [childSig, child]])
  const bag = await sha256Hex(host)
  held.set(`${bag}/00000001`, enc(JSON.stringify({ layer: headSig })))
  const CONTENT = contentBag(held)
  let childHeads = 0
  const realHead = CONTENT.head.bind(CONTENT)
  CONTENT.head = async (key) => {
    if (key === childSig) childHeads++
    return realHead(key)
  }
  const env = { SITE_BINDINGS: '{}', CONTENT, HEAD_ONLY: '1' }
  const PACKS = await sha256Hex('content:packs')
  const ask = () => worker.fetch(new Request(`https://${host}/${PACKS}/${headSig}`), env)
  const namesOf = async (res) => decodeTransferPack(await gunzipBytes(new Uint8Array(await res.arrayBuffer()))).map(([sig]) => sig)

  const first = await ask()
  assert.equal(first.status, 200)
  assert.deepEqual((await namesOf(first)).sort(), [headSig, childSig].sort())
  const stored = await realHead(`${PACKS}/${headSig}`)
  assert.equal(stored?.customMetadata?.epoch, 'none', 'built before any withdrawal, the epoch is none')

  childHeads = 0
  const second = await ask()
  assert.equal(second.status, 200)
  assert.equal(childHeads, 0, 'a stamped pack does not head its members')
  assert.deepEqual((await namesOf(second)).sort(), [headSig, childSig].sort())

  // A withdrawal moves the epoch. The stored pack is filtered again, and the
  // filtered answer is what the request after that one serves.
  await CONTENT.put(childSig, child, { customMetadata: { withdrawn: '1', at: '1' } })
  await CONTENT.put(`${await sha256Hex('content:packs:standing')}/00000000`, enc(crypto.randomUUID()))
  childHeads = 0
  const third = await ask()
  assert.equal(third.status, 200)
  assert.ok(childHeads > 0, 'a moved epoch filters again')
  assert.deepEqual(await namesOf(third), [headSig])
  childHeads = 0
  const fourth = await ask()
  assert.equal(fourth.status, 200)
  assert.equal(childHeads, 0, 'the filtered answer is stamped')
  assert.deepEqual(await namesOf(fourth), [headSig])
})

// ── claiming a domain (documentation/domain-claim.md) ─────────────────────
// `domain claim <name>`: the worker makes the zone, the participant moves the
// nameservers, the first active reading wires the domain to the forwarder,
// and an active claim is a binding exactly as an operator would write it.
const CLAIMS = await sha256Hex('host:claims')
const DOMAIN = 'inspiredbyhumans.org'
const NAMESERVERS = ['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com']
const DAY = 86_400
const keyOf = (n) => Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? n : 0)
const pubOf = (key) => hex(schnorr.getPublicKey(key))
const enc = (text) => new TextEncoder().encode(text)
const ago = (secs) => Math.floor(Date.now() / 1000) - secs

/** The Cloudflare API, as much of it as a claim uses — zones, their DNS
 *  records, their worker routes — held in memory, and the public resolver
 *  (DoH) that says where a domain is delegated. Every API call is logged. */
function fakeCloudflare({ zones = [] } = {}) {
  const cf = { zones: new Map(), records: [], routes: [], calls: [], created: [], deleted: [], lookups: [], elsewhere: [],
    dns: [], delegated: new Set(), dnsDown: false, fail: null, next: 1, domains: [] }
  const id = () => (cf.next++).toString(16).padStart(32, '0')
  for (const name of zones) cf.zones.set(id(), { name, status: 'active', name_servers: ['x.ns.cloudflare.com'] })
  const ok = (result) => Response.json({ success: true, errors: [], result })
  const no = (status, code) => Response.json({ success: false, errors: [{ code, message: 'secret upstream detail' }], result: null }, { status })
  cf.zoneOf = (name) => [...cf.zones].find(([, zone]) => zone.name === name)?.[0]
  cf.activate = (name) => { cf.zones.get(cf.zoneOf(name)).status = 'active' }
  cf.fetch = async (input, init = {}) => {
    const url = new URL(String(input))
    const method = String(init.method || 'GET').toUpperCase()
    if (url.origin === 'https://cloudflare-dns.com') {
      const name = url.searchParams.get('name')
      assert.equal(url.searchParams.get('type'), 'NS')
      cf.dns.push(name)
      if (cf.dnsDown) return new Response('resolver down', { status: 502 })
      const servers = cf.delegated.has(name) ? NAMESERVERS : ['ns1.registrar.example']
      return Response.json({ Status: 0, Answer: servers.map((ns) => ({ name: `${name}.`, type: 2, data: `${ns}.` })) })
    }
    if (url.origin !== 'https://api.cloudflare.com') {
      cf.elsewhere.push(url.href)
      return new Response('host card', { headers: { 'content-type': 'text/html' } })
    }
    assert.ok(url.pathname.startsWith('/client/v4/'))
    const path = url.pathname.slice('/client/v4'.length)
    cf.calls.push(`${method} ${path}`)
    if (new Headers(init.headers).get('authorization') !== 'Bearer cf-token') return no(403, 10000)
    if (cf.fail && cf.fail(method, path)) return no(500, 9999)
    const body = init.body ? JSON.parse(init.body) : null
    // Workers custom domains: the exact names a deep place is attached by.
    if (path === '/accounts/acct/workers/domains') {
      if (method === 'GET') return ok(cf.domains.filter((d) => d.zone_id === url.searchParams.get('zone_id')))
      cf.domains.push(body)
      return ok(body)
    }
    const [, zid, kind, sub, rid] = path.split('/').filter(Boolean)
    if (!zid) {
      if (method === 'GET') {
        cf.lookups.push(Object.fromEntries(url.searchParams))
        return ok([...cf.zones].filter(([, z]) => z.name === url.searchParams.get('name')).map(([id, z]) => ({ id, ...z })))
      }
      if (cf.zoneOf(body.name)) return no(400, 1061)
      cf.created.push(body)
      const zone = { name: body.name, status: 'pending', name_servers: NAMESERVERS }
      const zoneId = id()
      cf.zones.set(zoneId, zone)
      return ok({ id: zoneId, ...zone })
    }
    if (!cf.zones.has(zid)) return no(404, 1001)
    if (!kind) {
      if (method === 'DELETE') { cf.zones.delete(zid); cf.deleted.push(zid); return ok({ id: zid }) }
      return ok({ id: zid, ...cf.zones.get(zid) })
    }
    if (kind === 'activation_check') return ok({ id: zid })
    if (kind === 'dns_records') {
      if (method === 'GET') return ok(cf.records.filter((r) => r.zone === zid && r.name === url.searchParams.get('name')))
      if (method === 'POST') { cf.records.push({ id: id(), zone: zid, ...body }); return ok(cf.records.at(-1)) }
      const record = cf.records.find((r) => r.id === sub)
      Object.assign(record, body)
      return ok(record)
    }
    if (kind === 'workers' && sub === 'routes') {
      if (method === 'GET') return ok(cf.routes.filter((r) => r.zone === zid).map(({ zone, ...r }) => r))
      if (method === 'POST') { cf.routes.push({ id: id(), zone: zid, ...body }); return ok(cf.routes.at(-1)) }
      Object.assign(cf.routes.find((r) => r.id === rid), body)
      return ok({ id: rid })
    }
    return no(404, 7000)
  }
  return cf
}

const claimEnv = (extra = {}) => ({
  SITE_BINDINGS: JSON.stringify(ONE_ZONE),
  CF_ACCOUNT_ID: 'acct', CLAIM_API_TOKEN: 'cf-token', CLAIM_SCRIPT: 'hypercomb-hosts', CLAIM_OPEN: '1',
  CONTENT: contentBag(),
  ...extra,
})
const CLAIM_URL = 'https://content.pluginthematrix.com/claim'
/** NIP-98 as the hive signs it: the method, the URL and — for a body — the
 *  body's sha256 in a `payload` tag. */
async function signedAuth(url, method, key = sk, body) {
  const tags = [['u', url], ['method', method], ...(typeof body === 'string' ? [['payload', await sha256Hex(body)]] : [])]
  const event = { pubkey: pubOf(key), created_at: Math.floor(Date.now() / 1000), kind: 27235, tags, content: '' }
  event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
  event.sig = hex(schnorr.sign(event.id, key))
  return 'Nostr ' + btoa(JSON.stringify(event))
}
/** A claim. `signed` is the body the signature names (null: no payload tag). */
async function claim(env, domain, key = sk, { method = 'POST', body, signed, ctx } = {}) {
  const sent = body ?? JSON.stringify({ domain })
  return worker.fetch(new Request(CLAIM_URL, { method: 'POST',
    headers: { authorization: await signedAuth(CLAIM_URL, method, key, signed === undefined ? sent : signed), 'content-type': 'application/json' },
    body: sent }), env, ctx)
}
/** An operator's decision on a request, or anyone's attempt at one. */
async function decide(env, domain, approve, key = sk) {
  const url = 'https://content.pluginthematrix.com/claim/decide'
  const body = JSON.stringify({ domain, approve })
  return worker.fetch(new Request(url, { method: 'POST',
    headers: { authorization: await signedAuth(url, 'POST', key, body), 'content-type': 'application/json' }, body }), env)
}
async function requests(env, key = sk) {
  const url = 'https://content.pluginthematrix.com/claim/requests'
  return worker.fetch(new Request(url, { headers: { authorization: await signedAuth(url, 'GET', key) } }), env)
}
/** A claim's public reading — signed (NIP-98, GET) when a key is given. */
async function lookAt(env, domain, key) {
  const url = `https://content.pluginthematrix.com/claim/${domain}`
  return worker.fetch(new Request(url, key ? { headers: { authorization: await signedAuth(url, 'GET', key) } } : {}), env)
}
const statusOf = async (response) => (await response.json()).status
async function onCloudflare(cf, run) {
  const original = globalThis.fetch
  globalThis.fetch = cf.fetch
  try { return await run() } finally { globalThis.fetch = original }
}
/** Run as if `ms` had passed: every isolate-held view has gone stale. */
async function later(ms, run) {
  const real = Date.now
  Date.now = () => real() + ms
  try { return await run() } finally { Date.now = real }
}
const claimAt = async (domain) => `${CLAIMS}/${await sha256Hex(domain)}`
const claimRecordOf = async (env, domain) => {
  const bytes = env.CONTENT.held.get(await claimAt(domain))
  return bytes ? JSON.parse(new TextDecoder().decode(bytes)) : null
}
/** A record as the operator (or an older run) left it in the pool. */
const keepClaim = async (env, record) => env.CONTENT.held.set(await claimAt(record.domain), enc(JSON.stringify({
  v: 1, zoneId: '0'.repeat(32), nameservers: NAMESERVERS, status: 'active', claimedAt: 1, activatedAt: 2, ...record })))
/** A record's fields set by hand — its clocks moved back, or an operator's edit. */
const rewind = async (env, domain, fields) => env.CONTENT.held.set(await claimAt(domain),
  enc(JSON.stringify({ ...await claimRecordOf(env, domain), ...fields })))
const holdIndex = (env, event) => env.CONTENT.held.set(`${INDEXES}/${event.pubkey}`, enc(JSON.stringify(event)))
const publicationsAt = async (env, host) => (await worker.fetch(new Request(`https://${host}/${PUBLICATIONS}`), env)).text()

test('a claim makes the zone, keeps the record in host:claims, and answers the two nameservers', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    const first = await claim(env, 'InspiredByHumans.org')
    assert.equal(first.status, 200)
    assert.deepEqual(await first.json(), { domain: DOMAIN, status: 'pending', nameservers: NAMESERVERS })
    // The same key asking again is the claim as it stands: no second zone.
    const again = await claim(env, DOMAIN)
    assert.equal(again.status, 200)
    assert.deepEqual(await again.json(), { domain: DOMAIN, status: 'pending', nameservers: NAMESERVERS })
  })
  assert.deepEqual(cf.created, [{ name: DOMAIN, account: { id: 'acct' }, type: 'full', jump_start: true }])
  assert.deepEqual(cf.lookups, [{ name: DOMAIN, 'account.id': 'acct' }])
  const record = await claimRecordOf(env, DOMAIN)
  assert.deepEqual({ ...record, claimedAt: 0 }, { v: 1, domain: DOMAIN, pubkey, zoneId: cf.zoneOf(DOMAIN),
    nameservers: NAMESERVERS, status: 'pending', claimedAt: 0 })
  assert.ok(Math.abs(record.claimedAt - Date.now() / 1000) < 60)
})

test('a claim names a domain, strictly, before any call or write', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  const bad = ['org', 'https://inspiredbyhumans.org', 'inspiredbyhumans.org:443', 'inspiredbyhumans.org/x',
    'inspiredbyhumans.org.', '-x.org', 'x_y.org', 'x..org', ' x.org', 'x .org', '10.0.0.1',
    `${'a'.repeat(64)}.org`, `${'a.'.repeat(126)}org`, 'x.o', 'x.org\n', 42, null]
  await onCloudflare(cf, async () => {
    for (const domain of bad) assert.equal((await claim(env, domain)).status, 400, String(domain))
    assert.equal((await claim(env, DOMAIN, sk, { body: 'not json' })).status, 400)
    for (const path of ['org', 'x_y.org', '%2Fx.org', '%E0%A4%A']) assert.equal((await lookAt(env, path)).status, 400, path)
  })
  assert.deepEqual(cf.calls, [])
  assert.equal(env.CONTENT.held.size, 0)
})

test('a claim\'s signature covers its body: a header lifted from one claim never names another domain', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    // Signed for one body, sent with another.
    const lifted = await claim(env, 'attacker-choice.com', sk, { signed: JSON.stringify({ domain: DOMAIN }) })
    assert.equal(lifted.status, 401)
    assert.match(await lifted.text(), /payload/)
    // No payload tag at all: refused the same way.
    assert.equal((await claim(env, DOMAIN, sk, { signed: null })).status, 401)
  })
  assert.deepEqual(cf.calls, [])
  assert.equal(env.CONTENT.held.size, 0)
})

test('a domain served here is refused — equal to, under, or holding a bound zone or an operated one', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({
    SITE_BINDINGS: JSON.stringify({ ...ONE_ZONE, 'shop.held.org': { title: 'Shop', lineage: 'shop', publishers: [{ pubkey, primary: true }] } }),
    SITE_OPERATORS: JSON.stringify({ 'operated.org': pubkey }),
  })
  await onCloudflare(cf, async () => {
    for (const domain of ['pluginthematrix.com', 'blog.pluginthematrix.com', 'revolucion.pluginthematrix.com', 'held.org', 'operated.org', 'www.operated.org']) {
      const refused = await claim(env, domain)
      assert.equal(refused.status, 409, domain)
      assert.match(await refused.text(), /already served here/)
    }
  })
  assert.deepEqual(cf.calls, [])
})

test('a claim on a domain the operator came to serve by hand never activates, and asks Cloudflare nothing', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    // Afterwards the operator binds the domain by hand, and its owner moves the nameservers.
    const served = { ...env, SITE_BINDINGS: JSON.stringify({ ...ONE_ZONE,
      [DOMAIN]: { title: 'By hand', lineage: 'ibh', publishers: [{ pubkey, primary: true }] } }) }
    cf.activate(DOMAIN)
    const from = cf.calls.length
    const read = await lookAt(served, DOMAIN)
    assert.equal(read.status, 409)
    assert.match(await read.text(), /already served here/)
    assert.deepEqual(cf.calls.slice(from), [])
  })
  assert.equal((await claimRecordOf(env, DOMAIN)).status, 'pending')
  assert.deepEqual([cf.routes, cf.records], [[], []])
})

test('a zone whose routes another worker holds is never wired, and a claim never takes its route', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    // The operator ran `connect` on the claim's zone: its route goes to the main worker.
    cf.routes.push({ id: 'by-hand', zone: cf.zoneOf(DOMAIN), pattern: `*.${DOMAIN}/*`, script: 'pluginthematrix-core' })
    cf.activate(DOMAIN)
    const from = cf.calls.length
    const read = await lookAt(env, DOMAIN)
    assert.equal(read.status, 409)
    assert.match(await read.text(), /routes belong to another worker/)
    const z = cf.zoneOf(DOMAIN)
    assert.deepEqual(cf.calls.slice(from), [`GET /zones/${z}`, `GET /zones/${z}/workers/routes`])
  })
  assert.deepEqual(cf.routes.map(({ pattern, script }) => ({ pattern, script })), [{ pattern: `*.${DOMAIN}/*`, script: 'pluginthematrix-core' }])
  assert.deepEqual(cf.records, [])
  assert.equal((await claimRecordOf(env, DOMAIN)).status, 'pending')
})

test('a zone the account already holds is never adopted by a claim', async () => {
  const cf = fakeCloudflare({ zones: ['taken.org'] })
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    const refused = await claim(env, 'taken.org')
    assert.equal(refused.status, 409)
    assert.match(await refused.text(), /ask this host's operator/)
  })
  assert.deepEqual(cf.created, [])
  assert.equal(await claimRecordOf(env, 'taken.org'), null)
})

test('without the token or the account the host takes no claims, and an unsigned claim is refused', async () => {
  const cf = fakeCloudflare()
  await onCloudflare(cf, async () => {
    assert.equal((await claim(claimEnv({ CLAIM_API_TOKEN: undefined }), DOMAIN)).status, 503)
    assert.equal((await claim(claimEnv({ CF_ACCOUNT_ID: undefined }), DOMAIN)).status, 503)
    const env = claimEnv()
    const unsigned = await worker.fetch(new Request(CLAIM_URL, { method: 'POST', body: JSON.stringify({ domain: DOMAIN }) }), env)
    assert.equal(unsigned.status, 401)
    assert.equal((await claim(env, DOMAIN, sk, { method: 'PUT' })).status, 401)
    // A claim is taken on the write face, never on a published site.
    const onSite = 'https://revolucion.pluginthematrix.com/claim'
    assert.equal((await worker.fetch(new Request(onSite, { method: 'POST',
      headers: { authorization: await nip98(onSite, 'POST') }, body: JSON.stringify({ domain: DOMAIN }) }), env)).status, 405)
  })
  assert.deepEqual(cf.calls, [])
})

test('a Cloudflare refusal is a short 502 — never the token, never the upstream body', async () => {
  const cf = fakeCloudflare()
  cf.fail = (method, path) => method === 'POST' && path === '/zones'
  const env = claimEnv()
  const refused = await onCloudflare(cf, () => claim(env, DOMAIN))
  assert.equal(refused.status, 502)
  const said = await refused.text() + refused.headers.get('x-reason')
  assert.match(said, /create the zone \(500, code 9999\)/)
  assert.doesNotMatch(said, /cf-token|secret upstream detail/)
  assert.equal(await claimRecordOf(env, DOMAIN), null)
})

test('a zone whose record cannot be written is taken back, and the act outlives a dropped connection', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  const put = env.CONTENT.put
  env.CONTENT.put = async (key, ...rest) => {
    if (key.startsWith(`${CLAIMS}/`)) throw new Error('R2 put failed')
    return put(key, ...rest)
  }
  const kept = []
  const answer = await onCloudflare(cf, () => claim(env, DOMAIN, sk, { ctx: { waitUntil: (promise) => kept.push(promise) } }))
  assert.equal(answer.status, 502)
  assert.match(await answer.text(), /could not be recorded/)
  assert.equal(cf.created.length, 1)
  assert.equal(cf.deleted.length, 1)
  assert.equal(cf.zoneOf(DOMAIN), undefined)
  assert.equal(kept.length, 1)
})

test('an active claim is refused to every other key', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    cf.activate(DOMAIN)
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    const other = await claim(env, DOMAIN, keyOf(3))
    assert.equal(other.status, 409)
    assert.match(await other.text(), /claimed/)
    assert.deepEqual(await (await claim(env, DOMAIN)).json(), { domain: DOMAIN, status: 'active', nameservers: NAMESERVERS })
  })
  assert.equal((await claimRecordOf(env, DOMAIN)).pubkey, pubkey)
})

test('a second key on a pending claim contests it, and nobody is bound until the operator decides', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ HOST_DOOR_ORIGIN: 'https://door.example' })
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    const contest = await claim(env, DOMAIN, keyOf(3))
    assert.equal(contest.status, 200)
    assert.deepEqual(await contest.json(), { domain: DOMAIN, status: 'contested', nameservers: NAMESERVERS })
    // Each side asking again reads the claim as it stands.
    assert.equal(await statusOf(await claim(env, DOMAIN)), 'contested')
    assert.equal(await statusOf(await claim(env, DOMAIN, keyOf(3))), 'contested')
    // The nameservers moving binds nobody and wires nothing.
    cf.activate(DOMAIN)
    const before = cf.calls.length
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'contested')
    assert.equal(cf.calls.length, before)
    const apex = await worker.fetch(new Request(`https://${DOMAIN}/`), env)
    assert.match(await apex.text(), /public content endpoint/)
    assert.deepEqual(cf.elsewhere, [])
  })
  const record = await claimRecordOf(env, DOMAIN)
  assert.equal(record.pubkey, pubkey)
  assert.deepEqual(record.contested, [pubOf(keyOf(3))])
})

test('a contest records a handful of keys, never a growing list', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    for (let n = 3; n < 43; n++) assert.equal(await statusOf(await claim(env, DOMAIN, keyOf(n))), 'contested')
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'contested')
  })
  assert.equal((await claimRecordOf(env, DOMAIN)).contested.length, 8)
  assert.ok(env.CONTENT.held.get(await claimAt(DOMAIN)).byteLength < 2_048)
})

test('a contest lapses too: its keys are free again, and a domain nobody delegated can be taken', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    await claim(env, DOMAIN, keyOf(3))
    // While it is fresh — counted from the contest, not the claim — both sides wait on it.
    await rewind(env, DOMAIN, { claimedAt: ago(20 * DAY), contestedAt: ago(DAY) })
    assert.equal((await claim(env, 'other.org')).status, 409)
    assert.equal((await claim(env, 'other.org', keyOf(3))).status, 409)
    await rewind(env, DOMAIN, { contestedAt: ago(8 * DAY) })
    assert.equal((await claim(env, 'other.org')).status, 200)
    assert.equal((await claim(env, 'another.org', keyOf(3))).status, 200)
    // Nobody moved the nameservers: a third key takes the domain and its zone.
    assert.equal(await statusOf(await claim(env, DOMAIN, keyOf(4))), 'pending')
  })
  const record = await claimRecordOf(env, DOMAIN)
  assert.deepEqual([record.pubkey, record.contested, record.zoneId], [pubOf(keyOf(4)), undefined, cf.zoneOf(DOMAIN)])
})

test('a contested domain whose nameservers moved stays the operator\'s to decide, however old', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    await claim(env, DOMAIN, keyOf(3))
    await rewind(env, DOMAIN, { claimedAt: ago(400 * DAY), contestedAt: ago(400 * DAY) })
    cf.activate(DOMAIN)
    const third = await claim(env, DOMAIN, keyOf(4))
    assert.equal(third.status, 409)
    assert.match(await third.text(), /contested/)
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'contested')
    // A lapsed contest bars neither side from claiming elsewhere.
    assert.equal((await claim(env, 'other.org', keyOf(3))).status, 200)
  })
  assert.deepEqual(cf.routes, [])
  assert.deepEqual((await claimRecordOf(env, DOMAIN)).contested, [pubOf(keyOf(3))])
})

test('a pending claim lapses after seven days, and the next key takes it with its zone', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    await rewind(env, DOMAIN, { claimedAt: ago(8 * DAY) })
    const taken = await claim(env, DOMAIN, keyOf(3))
    assert.equal(taken.status, 200)
    assert.deepEqual(await taken.json(), { domain: DOMAIN, status: 'pending', nameservers: NAMESERVERS })
  })
  const record = await claimRecordOf(env, DOMAIN)
  assert.equal(record.pubkey, pubOf(keyOf(3)))
  assert.equal(record.zoneId, cf.zoneOf(DOMAIN))
  assert.equal(record.contested, undefined)
  assert.equal(cf.created.length, 1)
  // The public DNS was asked first, and showed the domain delegated elsewhere.
  assert.deepEqual(cf.dns, [DOMAIN])
})

test('a lapsed claim whose holder already moved the nameservers is never taken', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    await rewind(env, DOMAIN, { claimedAt: ago(7 * DAY + 60) })
    // The registrar change landed; Cloudflare has not looked, so the zone still reads pending.
    cf.delegated.add(DOMAIN)
    const taken = await claim(env, DOMAIN, keyOf(3))
    assert.equal(taken.status, 409)
    assert.match(await taken.text(), /already points at this host/)
    // A resolver that does not answer hands nothing over either.
    cf.delegated.delete(DOMAIN)
    cf.dnsDown = true
    assert.equal((await claim(env, DOMAIN, keyOf(3))).status, 502)
  })
  const record = await claimRecordOf(env, DOMAIN)
  assert.deepEqual([record.pubkey, record.status], [pubkey, 'pending'])
})

test('a lapsed claim whose nameservers moved stays its holder\'s', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    await rewind(env, DOMAIN, { claimedAt: 1 })
    cf.activate(DOMAIN)
    assert.equal((await claim(env, DOMAIN, keyOf(3))).status, 409)
  })
  const record = await claimRecordOf(env, DOMAIN)
  assert.deepEqual([record.pubkey, record.status], [pubkey, 'active'])
  assert.equal(cf.routes.length, 2)
})

test('one pending claim per key, and a cap on the claims waiting', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ CLAIM_PENDING_MAX: '2' })
  await onCloudflare(cf, async () => {
    assert.equal((await claim(env, 'first.org')).status, 200)
    const second = await claim(env, 'second.org')
    assert.equal(second.status, 409)
    assert.match(await second.text(), /already has a claim pending/)
    assert.equal((await claim(env, 'other.org', keyOf(3))).status, 200)
    const capped = await claim(env, 'third.org', keyOf(4))
    assert.equal(capped.status, 429)
    // A settled claim frees its key, and its place under the cap.
    cf.activate('first.org')
    assert.equal(await statusOf(await lookAt(env, 'first.org')), 'active')
    assert.equal((await claim(env, 'second.org')).status, 200)
  })
  assert.deepEqual(cf.created.map((zone) => zone.name), ['first.org', 'other.org', 'second.org'])
})

test('every claim still waiting counts against the cap — a contest frees no room', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ CLAIM_PENDING_MAX: '1' })
  await onCloudflare(cf, async () => {
    assert.equal((await claim(env, 'spam0.com', keyOf(10))).status, 200)
    assert.equal(await statusOf(await claim(env, 'spam0.com', keyOf(11))), 'contested')
    assert.equal((await claim(env, 'spam1.com', keyOf(12))).status, 429)
    assert.equal((await claim(env, 'spam1.com', keyOf(13))).status, 429)
  })
  assert.deepEqual(cf.created.map((zone) => zone.name), ['spam0.com'])
})

test('a lapsed claim that never went live makes room under the cap, its zone deleted with it', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ CLAIM_PENDING_MAX: '1' })
  await onCloudflare(cf, async () => {
    await claim(env, 'abandoned.org', keyOf(10))
    const zone = cf.zoneOf('abandoned.org')
    await rewind(env, 'abandoned.org', { claimedAt: ago(8 * DAY) })
    assert.equal((await claim(env, DOMAIN, keyOf(11))).status, 200)
    assert.deepEqual(cf.deleted, [zone])
    assert.deepEqual(cf.dns, ['abandoned.org'])
  })
  assert.equal(await claimRecordOf(env, 'abandoned.org'), null)
  assert.equal((await claimRecordOf(env, DOMAIN)).status, 'pending')
  assert.deepEqual(cf.created.map((zone) => zone.name), ['abandoned.org', DOMAIN])
})

test('a lapsed claim whose domain points here, or whose zone went live, is never pruned', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ CLAIM_PENDING_MAX: '2' })
  await onCloudflare(cf, async () => {
    await claim(env, 'slow.org', keyOf(10))
    await claim(env, 'live.org', keyOf(11))
    await rewind(env, 'slow.org', { claimedAt: ago(8 * DAY) })
    await rewind(env, 'live.org', { claimedAt: ago(9 * DAY) })
    cf.delegated.add('slow.org')
    cf.activate('live.org')
    assert.equal((await claim(env, DOMAIN, keyOf(12))).status, 429)
    // Each was looked at once: another claim inside five minutes asks Cloudflare nothing.
    const calls = cf.calls.length
    assert.equal((await claim(env, 'other.org', keyOf(13))).status, 429)
    assert.equal(cf.calls.length, calls)
  })
  assert.deepEqual(cf.deleted, [])
  assert.equal((await claimRecordOf(env, 'slow.org')).pubkey, pubOf(keyOf(10)))
  assert.equal((await claimRecordOf(env, 'live.org')).pubkey, pubOf(keyOf(11)))
})

test('reading a claim never says who claimed it', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    const read = await lookAt(env, DOMAIN)
    assert.equal(read.status, 200)
    assert.equal(read.headers.get('cache-control'), 'no-store')
    const body = await read.text()
    assert.deepEqual(Object.keys(JSON.parse(body)), ['domain', 'status', 'nameservers'])
    assert.ok(!body.includes(pubkey) && !body.includes(cf.zoneOf(DOMAIN)))
    assert.equal((await lookAt(env, 'nobody.org')).status, 404)
  })
})

test('a reader who signs is told whether the claim is theirs — and still never whose it is', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    assert.deepEqual(await (await lookAt(env, DOMAIN, sk)).json(), { domain: DOMAIN, status: 'pending', nameservers: NAMESERVERS, mine: true })
    const theirs = await (await lookAt(env, DOMAIN, keyOf(3))).text()
    assert.deepEqual(JSON.parse(theirs), { domain: DOMAIN, status: 'pending', nameservers: NAMESERVERS, mine: false })
    assert.ok(!theirs.includes(pubkey))
    // A signature for another method, or none that verifies, is refused — never read as anonymous.
    const url = `https://content.pluginthematrix.com/claim/${DOMAIN}`
    assert.equal((await worker.fetch(new Request(url, { headers: { authorization: await signedAuth(url, 'POST') } }), env)).status, 401)
    assert.equal((await worker.fetch(new Request(url, { headers: { authorization: 'Nostr bm9wZQ==' } }), env)).status, 401)
  })
})

test('a public reading asks Cloudflare once per look, however many read it', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    const z = cf.zoneOf(DOMAIN)
    const from = cf.calls.length
    for (let i = 0; i < 20; i++) assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'pending')
    assert.deepEqual(cf.calls.slice(from), [`GET /zones/${z}`, `PUT /zones/${z}/activation_check`])
    // Five minutes on, one more look — and no second activation check inside the hour.
    await rewind(env, DOMAIN, { lookedAt: ago(301) })
    for (let i = 0; i < 20; i++) await lookAt(env, DOMAIN)
    assert.deepEqual(cf.calls.slice(from + 2), [`GET /zones/${z}`])
    // Active: twenty readings inside the hour ask nothing at all.
    cf.activate(DOMAIN)
    await rewind(env, DOMAIN, { lookedAt: ago(301) })
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    const wired = cf.calls.length
    for (let i = 0; i < 20; i++) assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    assert.equal(cf.calls.length, wired)

    // A failing API is asked once per look too; between looks the record answers.
    await claim(env, 'failing.org', keyOf(5))
    const failing = cf.zoneOf('failing.org')
    cf.fail = (method, path) => path === `/zones/${failing}`
    const before = cf.calls.length
    assert.equal((await lookAt(env, 'failing.org')).status, 502)
    for (let i = 0; i < 19; i++) assert.equal(await statusOf(await lookAt(env, 'failing.org')), 'pending')
    assert.deepEqual(cf.calls.slice(before), [`GET /zones/${failing}`])
  })
})

test('the first active reading wires the domain; a later look puts back what went missing, and never takes a route', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  const shape = () => cf.routes.map(({ pattern, script }) => ({ pattern, script }))
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN)
    const z = cf.zoneOf(DOMAIN)
    // jump_start kept the apex's own record (unproxied) and its mail.
    cf.records.push({ id: 'apex-a', zone: z, type: 'A', name: DOMAIN, content: '192.0.2.10', proxied: false },
      { id: 'apex-mx', zone: z, type: 'MX', name: DOMAIN, content: `mail.${DOMAIN}` })
    // Pending: Cloudflare is asked to check at most once an hour, whatever the looks.
    const checks = () => cf.calls.filter((call) => call.endsWith('/activation_check')).length
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'pending')
    await rewind(env, DOMAIN, { lookedAt: ago(301) })
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'pending')
    assert.equal(checks(), 1)
    await rewind(env, DOMAIN, { lookedAt: ago(301), checkedAt: ago(7200) })
    await lookAt(env, DOMAIN)
    assert.equal(checks(), 2)
    assert.equal(cf.routes.length, 0)

    cf.activate(DOMAIN)
    await rewind(env, DOMAIN, { lookedAt: ago(301) })
    const from = cf.calls.length
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    assert.deepEqual(cf.calls.slice(from), [
      `GET /zones/${z}`,
      `GET /zones/${z}/workers/routes`,
      `GET /zones/${z}/dns_records`, `PATCH /zones/${z}/dns_records/apex-a`,
      `GET /zones/${z}/dns_records`, `POST /zones/${z}/dns_records`,
      `POST /zones/${z}/workers/routes`, `POST /zones/${z}/workers/routes`,
    ])
    assert.equal(cf.records.find((r) => r.id === 'apex-a').proxied, true)
    assert.deepEqual(cf.records.filter((r) => r.type === 'AAAA').map(({ name, content, proxied }) => ({ name, content, proxied })),
      [{ name: `*.${DOMAIN}`, content: '100::', proxied: true }])
    assert.deepEqual(shape(), [{ pattern: `${DOMAIN}/*`, script: 'hypercomb-hosts' }, { pattern: `*.${DOMAIN}/*`, script: 'hypercomb-hosts' }])
    assert.equal(typeof (await claimRecordOf(env, DOMAIN)).activatedAt, 'number')

    // Inside the hour a reading asks nothing.
    const quiet = cf.calls.length
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    assert.equal(cf.calls.length, quiet)

    // An hour on, everything lost comes back: a route, the `*` record, the apex's proxy.
    cf.routes.splice(1, 1)
    cf.records.splice(cf.records.findIndex((r) => r.name === `*.${DOMAIN}`), 1)
    cf.records.find((r) => r.id === 'apex-a').proxied = false
    await rewind(env, DOMAIN, { lookedAt: ago(3601) })
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    assert.deepEqual(shape(), [{ pattern: `${DOMAIN}/*`, script: 'hypercomb-hosts' }, { pattern: `*.${DOMAIN}/*`, script: 'hypercomb-hosts' }])
    assert.equal(cf.records.find((r) => r.id === 'apex-a').proxied, true)
    assert.deepEqual(cf.records.filter((r) => r.type === 'AAAA').map(({ name, proxied }) => [name, proxied]), [[`*.${DOMAIN}`, true]])
    assert.equal(cf.records.length, 3)

    // A route another script holds is never taken: the look stops there.
    cf.routes[0].script = 'someone-else'
    cf.routes.splice(1, 1)
    await rewind(env, DOMAIN, { lookedAt: ago(3601) })
    const held = cf.calls.length
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    assert.deepEqual(cf.calls.slice(held), [`GET /zones/${z}/workers/routes`])
    assert.deepEqual(shape(), [{ pattern: `${DOMAIN}/*`, script: 'someone-else' }])
  })
})

test('a claimed apex is its claimant\'s front door, and every name under it is a site only the claimant publishes', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({ HOST_DOOR_ORIGIN: 'https://door.example' })
  const claimant = assessor
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN, assessorKey)
    cf.activate(DOMAIN)
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    // Both keys sign `blog` open on the domain; only the claimant's is its publisher.
    holdIndex(env, await indexBy(assessorKey, { blog: head }, 1_800_000_100, { blog: [DOMAIN] }))
    holdIndex(env, await signedIndex({ blog: 'b'.repeat(64) }, 1_800_000_200, { blog: [DOMAIN] }))

    await worker.fetch(page(`https://${DOMAIN}/`), env)
    const missing = 'c'.repeat(64)
    await worker.fetch(new Request(`https://${DOMAIN}/${missing}`), env)
    // The apex is the shim host card — its page, and its own bytes the heap lacks.
    assert.deepEqual(cf.elsewhere, ['https://door.example/', `https://door.example/${missing}`])

    const { record } = await doorMeta(`https://blog.${DOMAIN}/`, env)
    assert.deepEqual({ layer: record.layer, pubkey: record.pubkey, lineage: record.lineage }, { layer: head, pubkey: claimant, lineage: 'blog' })

    // The domain's own directory lists it ...
    const sites = JSON.parse(await publicationsAt(env, DOMAIN)).sites
    const blog = sites.find((site) => site.host === `blog.${DOMAIN}`)
    assert.deepEqual(blog.publishers.map((p) => [p.pubkey, p.head]), [[claimant, head]])
    // ... and, once root paths are on, at its root path on the claimed apex first.
    const rooted = JSON.parse(await publicationsAt({ ...env, ROOT_PATHS: '1' }, DOMAIN)).sites.find((site) => site.lineage === 'blog')
    assert.deepEqual(rooted.hosts.map((door) => door.url), [`https://${DOMAIN}/blog`, `https://blog.${DOMAIN}/`])
    // ... and the operator's never does: a claim is not the operator's to advertise.
    const operators = await publicationsAt(env, 'pluginthematrix.com')
    assert.ok(JSON.parse(operators).sites.length)
    assert.ok(!operators.includes(DOMAIN) && !operators.includes(claimant))
    // content.<domain> is the write face, never a site.
    assert.match(await (await worker.fetch(new Request(`https://content.${DOMAIN}/`), env)).text(), /public content endpoint/)
  })
})

test('the operator moves a claim to a new key by editing its pubkey; a deleted record fails closed', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv()
  const lost = keyOf(7)
  await onCloudflare(cf, async () => {
    await claim(env, DOMAIN, lost)
    cf.activate(DOMAIN)
    assert.equal(await statusOf(await lookAt(env, DOMAIN)), 'active')
    // The participant lost that key. The operator edits the record — never deletes it.
    await rewind(env, DOMAIN, { pubkey: assessor })
    assert.equal(await statusOf(await claim(env, DOMAIN, assessorKey)), 'active')
    assert.equal((await claim(env, DOMAIN, lost)).status, 409)
    holdIndex(env, await indexBy(assessorKey, { blog: head }, 1_800_000_100, { blog: [DOMAIN] }))
    const { record } = await later(120_000, () => doorMeta(`https://blog.${DOMAIN}/`, env))
    assert.equal(record.pubkey, assessor)

    // Deleted instead, the record leaves its zone behind: the domain is refused, never handed out.
    env.CONTENT.held.delete(await claimAt(DOMAIN))
    const again = await claim(env, DOMAIN, keyOf(8))
    assert.equal(again.status, 409)
    assert.match(await again.text(), /ask this host's operator/)
  })
  assert.equal(cf.created.length, 1)
})

test('the var and the operators always win over a claim', async () => {
  const cf = fakeCloudflare()
  const env = claimEnv({
    HOST_DOOR_ORIGIN: 'https://door.example',
    SITE_BINDINGS: JSON.stringify({ ...ONE_ZONE, [DOMAIN]: { title: 'Bound by hand', lineage: 'ibh', publishers: [{ pubkey, label: 'Jaime', primary: true }] } }),
  })
  // Records an older rule, or a hand, left behind: the var binds both names.
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor })
  await keepClaim(env, { domain: 'shop.pluginthematrix.com', pubkey: assessor })
  holdIndex(env, await indexBy(assessorKey, { blog: 'b'.repeat(64) }, 1_800_000_100, { blog: [DOMAIN] }))
  holdIndex(env, await signedIndex({ blog: head }, 1_800_000_200, { blog: [DOMAIN] }))
  await onCloudflare(cf, async () => {
    const bound = (await sitesOf(env)).find((site) => site.host === DOMAIN)
    assert.deepEqual([bound.title, bound.publishers.map((p) => p.pubkey)], ['Bound by hand', [pubkey]])
    assert.equal((await doorMeta(`https://blog.${DOMAIN}/`, env)).record.pubkey, pubkey)
    // A claim inside a bound zone is no front door there: the zone's rule answers.
    const shop = await worker.fetch(page('https://shop.pluginthematrix.com/'), env)
    assert.equal(shop.status, 404)
    assert.match(await shop.text(), /nothing published at shop/)
    assert.deepEqual(cf.elsewhere, [])
  })
})

test('a routed request never fails for want of the claims, and a refresh fetches only the records that changed', async () => {
  const env = claimEnv()
  for (const domain of ['a-claim.org', 'b-claim.org', 'c-claim.org']) await keepClaim(env, { domain, pubkey: assessor })
  const write = () => worker.fetch(new Request('https://revolucion.pluginthematrix.com/x', { method: 'PUT' }), env)
  // The bucket's listing fails: the site still answers as a site.
  const list = env.CONTENT.list
  env.CONTENT.list = async () => { throw new Error('R2 list failed') }
  assert.equal((await write()).status, 405)
  env.CONTENT.list = list
  const reads = []
  const get = env.CONTENT.get
  env.CONTENT.get = async (key) => { if (key.startsWith(`${CLAIMS}/`)) reads.push(key); return get(key) }
  await later(61_000, write)
  assert.equal(reads.length, 3)
  // A minute on, nothing changed: one listing, no record fetched again.
  await later(122_000, write)
  assert.equal(reads.length, 3)
  await rewind(env, 'b-claim.org', { activatedAt: 3 })
  await later(183_000, write)
  assert.deepEqual(reads.slice(3), [await claimAt('b-claim.org')])
})

test('a claimant may publish on the claimed domain, but the host AI stays the operator\'s to give', async () => {
  const env = claimEnv({ ANTHROPIC_API_KEY: 'test' })
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor })
  const url = 'https://content.pluginthematrix.com/ai/ask'
  const upstream = []
  const original = globalThis.fetch
  globalThis.fetch = async (target) => { upstream.push(String(target)); return Response.json({ content: [] }) }
  try {
    const asked = await worker.fetch(new Request(url, { method: 'POST',
      headers: { authorization: await nip98(url, 'POST', assessorKey), 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'what is here?', stream: false }) }), env)
    assert.equal(asked.status, 429)
    assert.deepEqual(upstream, [])
  } finally { globalThis.fetch = original }
})

test('the claims pool is never listed, even when declared, and its members are never served', async () => {
  const windows = await sha256('hypercomb:windows')
  const { env } = await operated({ roots: BOUND_ROOTS, objects: { [VECTOR.recordSig]: VECTOR.record },
    extra: { listed: ['host:claims', 'hypercomb:windows'] } })
  env.CF_ACCOUNT_ID = 'acct'
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor })
  await env.CONTENT.put(`${windows}/${'d'.repeat(64)}`, '{}')
  const at = (path) => worker.fetch(new Request(`https://content.pluginthematrix.com${path}`), env)
  // The declaration is honored for an ordinary pool, and refused for this one.
  assert.equal((await at(`/${windows}/`)).status, 200)
  const listing = await at(`/${CLAIMS}/`)
  assert.equal(listing.status, 404)
  assert.match(await listing.text(), /no pool at this address/)
  const member = await sha256Hex(DOMAIN)
  for (const path of [`/${CLAIMS}/${member}`, `/content/${CLAIMS}/${member}`, `/@resource/${CLAIMS}/${member}`, `/content/${CLAIMS}/`]) {
    const read = await at(path)
    assert.notEqual(read.status, 200, path)
    assert.ok(!(await read.text()).includes(assessor), path)
  }
})

test('the forwarder hands every request on unchanged, and its config declares no routes', async () => {
  const { default: forwarder } = await import('./hosts-forwarder.js')
  const seen = []
  const request = new Request(`https://blog.${DOMAIN}/x?y=1`, { method: 'POST', body: 'z' })
  const answer = await forwarder.fetch(request, { HOST: { fetch: async (r) => { seen.push(r); return new Response('main worker') } } })
  assert.equal(seen[0], request)
  assert.equal(await answer.text(), 'main worker')
  // Declaring one route there would delete every claimed domain on its next deploy.
  const config = (name) => readFileSync(new URL(name, import.meta.url), 'utf8').split('\n').filter((line) => !line.trim().startsWith('#')).join('\n')
  const hosts = config('./wrangler.hosts.toml')
  assert.doesNotMatch(hosts, /^\s*routes?\s*=/m)
  assert.doesNotMatch(hosts, /\[\[routes\]\]/)
  const main = /^name\s*=\s*"([^"]+)"/m.exec(config('./wrangler.pluginthematrix.toml'))[1]
  assert.match(hosts, new RegExp(`\\[\\[services\\]\\]\\s*binding\\s*=\\s*"HOST"\\s*service\\s*=\\s*"${main}"`))
  assert.match(config('./wrangler.pluginthematrix.toml'), /^CLAIM_SCRIPT\s*=\s*"hypercomb-hosts"/m)
  assert.match(hosts, /^name\s*=\s*"hypercomb-hosts"/m)
})

// ── a claimant hosts its domain here, while the host keeps it ──────────────
// The shared hives a claimed domain serves live in this bucket, replicated up
// from the claimant's own hive — for a claimant this host keeps (decision d,
// jwize 2026-10-11): one of its people stands on the claim allowance, and a
// claim alone admits nobody.
test('an active claim lifts a claimant the host keeps past the people allowance; an unlisted claimant gets nothing from it', async () => {
  const keptKey = keyOf(21)
  const loneKey = keyOf(22)
  const env = claimEnv({ CONTENT: ledgerBag(), HOST_FRIENDS: pubOf(keptKey), PEOPLE_QUOTA_BYTES: '16', CLAIM_QUOTA_BYTES: '4096' })
  await keepClaim(env, { domain: DOMAIN, pubkey: pubOf(keptKey) })
  await keepClaim(env, { domain: 'lone-claimant.org', pubkey: pubOf(loneKey) })
  const upload = async (bytes, key, domain = DOMAIN) => {
    const url = `https://content.${domain}/${await sha256Hex(bytes)}`
    const res = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', key) }, body: bytes }), env)
    return { status: res.status, text: await res.text() }
  }
  // Past the 16-byte people allowance: only the claim allowance takes it.
  assert.equal((await upload('a hive the kept claimant shares', keptKey)).status, 201)
  assert.equal((await grantAt(env, `content.${DOMAIN}`, keptKey)).quotaBytes, 4096)
  // A claimant the host does not list: refused, with nothing minted.
  const lone = await upload('a hive an unlisted claimant shares', loneKey, 'lone-claimant.org')
  assert.equal(lone.status, 403)
  assert.match(lone.text, /own people only/)
  assert.equal(env.CONTENT.held.has(`${await sha256Hex('host:grants')}/${pubOf(loneKey)}`), false, 'no grant was minted')
  assert.deepEqual(await grantAt(env, 'content.lone-claimant.org', loneKey), { state: 'none', quotaBytes: 0, usedBytes: 0, expiresAt: null, autoGrant: false })
  // Contested, a claim binds nobody and lifts nobody: a kept key that never
  // uploaded under it stands on the people allowance alone.
  const laterKey = keyOf(23)
  const contestedEnv = claimEnv({ CONTENT: ledgerBag(), HOST_FRIENDS: pubOf(laterKey), PEOPLE_QUOTA_BYTES: '16', CLAIM_QUOTA_BYTES: '4096' })
  await keepClaim(contestedEnv, { domain: DOMAIN, pubkey: pubOf(laterKey), contested: [pubOf(laterKey), pubOf(loneKey)] })
  const url = `https://content.${DOMAIN}/${await sha256Hex('after the contest, past sixteen bytes')}`
  const contested = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', laterKey) }, body: 'after the contest, past sixteen bytes' }), contestedEnv)
  assert.equal(contested.status, 403)
  assert.match(await contested.text(), /quota used up/)
})

// ── NIP-05: who a key is, at its host (documentation/sealed-audiences.md, Names)
// `/.well-known/nostr.json` from the keys the host already serves — each
// binding's publishers under their label, the primary as `_`. Always 200 JSON
// with CORS `*`, never the page, the host card, a redirect or a 404.
const NOSTR_JSON = '/.well-known/nostr.json'
const nostrJsonAt = (env, host, { query = '', method = 'GET', headers } = {}) =>
  worker.fetch(new Request(`https://${host}${NOSTR_JSON}${query}`, { method, headers }), env)
async function namesAt(env, host, options) {
  const res = await nostrJsonAt(env, host, options)
  assert.equal(res.status, 200, host)
  assert.equal(res.headers.get('content-type'), 'application/json', host)
  assert.equal(res.headers.get('access-control-allow-origin'), '*', host)
  assert.equal(res.headers.get('cache-control'), 'public, max-age=60', host)
  const doc = await res.json()
  assert.deepEqual(Object.keys(doc), ['names'], host)
  return doc.names
}

test('a bound apex answers its publishers by name, the primary as _ — the JSON, never the page', async () => {
  const { env, assetRequests } = await fixture()
  // Even asked as a browser navigation would ask it.
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { headers: { 'sec-fetch-dest': 'document', accept: 'text/html,*/*' } }),
    { _: pubkey, jaime: pubkey })
  // Another binding answers its own publishers' names.
  assert.deepEqual(await namesAt(env, 'revolucion.pluginthematrix.com'), { _: pubkey, curator: pubkey })
  // An implicit name under a zone answers the zone's.
  assert.deepEqual(await namesAt(env, 'blog.pluginthematrix.com'), { _: pubkey, jaime: pubkey })
  assert.deepEqual(assetRequests, [])
})

test('a front-door apex answers its names from the worker, never through the host card', async () => {
  const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true } }
  const { env, assetRequests } = await fixture(undefined, bindings)
  env.HOST_DOOR_ORIGIN = 'https://door.example/'
  env.HOST_DOOR_HOSTS = 'pluginthematrix.io'
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response('host card', { headers: { 'content-type': 'text/html' } }) }
  try {
    assert.deepEqual(await namesAt(env, 'pluginthematrix.com'), { _: pubkey, jaime: pubkey })
    // A byte mirror binds nobody: it vouches for nobody, and still asks no card.
    assert.deepEqual(await namesAt(env, 'pluginthematrix.io'), {})
    assert.deepEqual(asked, [])
    assert.deepEqual(assetRequests, [])
  } finally { globalThis.fetch = realFetch }
})

test('a claimed domain answers only its claimant, as _; a contested claim vouches for nobody', async () => {
  const env = claimEnv()
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor })
  // A claim carries no label, so the claimant is the domain and nothing more.
  assert.deepEqual(await namesAt(env, DOMAIN), { _: assessor })
  assert.deepEqual(await namesAt(env, `blog.${DOMAIN}`), { _: assessor })
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor, contested: [assessor, pubkey] })
  await later(61_000, async () => {
    assert.deepEqual(await namesAt(env, DOMAIN), {})
    assert.deepEqual(await namesAt(env, `blog.${DOMAIN}`), {})
  })
})

test('the relay face and an unbound host vouch for nobody', async () => {
  const { env } = await fixture()
  assert.deepEqual(await namesAt(env, 'content.pluginthematrix.com'), {})
  assert.deepEqual(await namesAt(env, 'unbound.example'), {})
  // A name the wildcard cannot bring to life is no site either (any depth of
  // valid labels is a location now; a bad label anywhere is not).
  assert.deepEqual(await namesAt(env, 'a.b_c.pluginthematrix.com'), {})
})

test('a label two keys share on one host names neither; one key may hold several labels', async () => {
  const { env } = await fixture(undefined, {
    'shared.example': {
      title: 'Shared', lineage: 'shared',
      publishers: [
        { pubkey, label: 'Jaime', primary: true },
        { pubkey: assessor, label: 'jaime' },
        { pubkey, label: 'jwize' },
        { pubkey: assessor, label: 'Assessor' },
        { pubkey: assessor, label: 'not a name' },
      ],
    },
  })
  assert.deepEqual(await namesAt(env, 'shared.example'), { _: pubkey, jwize: pubkey, assessor })
})

test('a lookalike spelling is never a name: not as a label, not as ?name=', async () => {
  const { env } = await fixture(undefined, {
    'kate.example': {
      title: 'Kate', lineage: 'kate',
      publishers: [{ pubkey, label: 'Kate', primary: true }, { pubkey: assessor, label: 'Kelvin' }],
    },
  })
  // U+212A KELVIN SIGN lowercases to ASCII `k`; the label written with it names nobody.
  assert.deepEqual(await namesAt(env, 'kate.example'), { _: pubkey, kate: pubkey })
  assert.deepEqual(await namesAt(env, 'kate.example', { query: '?name=Kate' }), { Kate: pubkey })
  assert.deepEqual(await namesAt(env, 'kate.example', { query: `?name=${encodeURIComponent('Kate')}` }), {})
  assert.deepEqual(await namesAt(env, 'kate.example', { query: `?name=${encodeURIComponent('﻿kate')}` }), {})
})

test('?name= answers one entry keyed exactly as asked, and an unknown name is an empty 200', async () => {
  const { env } = await fixture()
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=jaime' }), { jaime: pubkey })
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=Jaime' }), { Jaime: pubkey })
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=_' }), { _: pubkey })
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=curator' }), {})
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=nobody' }), {})
  assert.deepEqual(await namesAt(env, 'pluginthematrix.com', { query: '?name=' }), { _: pubkey, jaime: pubkey })
})

test('HEAD answers the same headers with no body', async () => {
  const { env } = await fixture()
  const res = await nostrJsonAt(env, 'pluginthematrix.com', { method: 'HEAD' })
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('content-type'), 'application/json')
  assert.equal(res.headers.get('access-control-allow-origin'), '*')
  assert.equal(res.body, null)
  assert.equal(await res.text(), '')
})

// ── the zone root (jwize 2026-10-03: publish to the root domain) ────────────
// Every write the hive makes lands at the zone root; content.<zone> keeps
// accepting for installs that have not updated; a site under a zone never
// writes. A published place is reached at its own address, else its root
// path, else (top-level, legacy) its label.

const FRONT_DOOR_ZONE = {
  ...ONE_ZONE,
  'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], lineage: 'pluginthematrix.com', frontDoor: true },
}

async function putIndexAt(env, host, event, key = sk) {
  const url = `https://${host}/${INDEXES}/${event.pubkey}`
  return worker.fetch(new Request(url, { method: 'PUT',
    headers: { authorization: await nip98(url, 'PUT', key) }, body: JSON.stringify(event) }), env)
}

/** A signed index by `key` with any content fields. */
async function indexWith(key, content, createdAt = 1_800_000_100) {
  const event = { pubkey: pubOf(key), created_at: createdAt, kind: 30564, tags: [], content: JSON.stringify(content) }
  event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
  event.sig = hex(schnorr.sign(event.id, key))
  return event
}

/** The visitor page as the build ships it: a document base and a head. */
const VISITOR_HTML = '<!doctype html><html><head><base href="/" /><title>v</title></head><body>visitor</body></html>'
function visitorAssets(env, asked) {
  env.ASSETS = {
    fetch: async (request) => {
      const { pathname } = new URL(request.url)
      asked.push(pathname)
      if (pathname === '/main.js') return new Response('export {}', { headers: { 'content-type': 'text/javascript' } })
      if (pathname === '/' || pathname === '/index.html') return new Response(VISITOR_HTML, { headers: { 'content-type': 'text/html' } })
      return new Response('missing', { status: 404 })
    },
  }
}
const carriedDoor = (html) => JSON.parse(html.match(/<script id="hc-door" type="application\/json">(.*?)<\/script>/)[1])
const pageAt = async (url, env) => (await worker.fetch(page(url), env)).text()

test('the zone root takes every write: a bound apex, a front-door apex, a claimed apex and an operated one', async () => {
  // A bound apex that is not a front door.
  const plain = await fixture()
  assert.equal((await putIndexAt(plain.env, 'pluginthematrix.com', await signedIndex({ revolucion: head }, 1_800_000_001))).status, 200)
  // A front-door apex: the index, the /hive/<pubkey> drain, forget and grant all reach the worker.
  const door = await fixture(undefined, FRONT_DOOR_ZONE)
  door.env.HOST_DOOR_ORIGIN = 'https://door.example'
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response('host card') }
  try {
    assert.equal((await putIndexAt(door.env, 'pluginthematrix.com', await signedIndex({ revolucion: head }, 1_800_000_002))).status, 200)
    const drainUrl = `https://pluginthematrix.com/hive/${pubkey}`
    const drained = await worker.fetch(new Request(drainUrl, { method: 'PUT',
      headers: { authorization: await nip98(drainUrl, 'PUT') }, body: JSON.stringify(await signedIndex({ revolucion: head }, 1_800_000_003)) }), door.env)
    assert.equal(drained.status, 200)
    assert.equal((await worker.fetch(new Request('https://pluginthematrix.com/forget', { method: 'POST' }), door.env)).status, 401)
    assert.notEqual(await (await worker.fetch(new Request('https://pluginthematrix.com/grant'), door.env)).text(), 'host card')
    assert.equal((await worker.fetch(new Request('https://pluginthematrix.com/', { method: 'OPTIONS' }), door.env)).status, 204)
    assert.deepEqual(asked, [], 'no write ever went to the host card')
  } finally { globalThis.fetch = realFetch }
  // A claimed apex: its claimant writes there.
  const env = claimEnv()
  await keepClaim(env, { domain: DOMAIN, pubkey: assessor })
  const claimed = await putIndexAt(env, DOMAIN, await indexBy(assessorKey, { blog: head }, 1_800_000_100, { blog: [DOMAIN] }), assessorKey)
  assert.equal(claimed.status, 201)
  // An operator-record apex is a zone root even before its record verifies.
  const operatedEnv = { ...plain.env, SITE_OPERATORS: JSON.stringify({ 'operated.example': pubkey }) }
  assert.equal((await putIndexAt(operatedEnv, 'operated.example', await signedIndex({ revolucion: head }, 1_800_000_004))).status, 200)
})

test('a site under the zone never writes, and content.<zone> still does', async () => {
  const { env } = await fixture()
  for (const host of ['revolucion.pluginthematrix.com', 'pluginthematrix.pluginthematrix.com', 'try-rooms.pluginthematrix.com']) {
    const refused = await putIndexAt(env, host, await signedIndex({ revolucion: head }, 1_800_000_001))
    assert.equal(refused.status, 405, host)
    assert.equal((await worker.fetch(new Request(`https://${host}/forget`, { method: 'POST' }), env)).status, 405, host)
  }
  // The legacy write face keeps accepting, forever, for installs not yet updated.
  assert.equal((await putIndexAt(env, 'content.pluginthematrix.com', await signedIndex({ revolucion: head }, 1_800_000_005))).status, 200)
})

test('a root path serves its published place, nested too, exactly as its own door would', async () => {
  const rituals = 'b'.repeat(64)
  const event = await signedIndex({ pluginthematrix: head, 'honey-garden': head, 'honey-garden/rituals': rituals, elsewhere: head },
    1_800_000_000, { elsewhere: ['other.example'] })
  const { env } = await fixture(event, FRONT_DOOR_ZONE)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  visitorAssets(env, [])
  const card = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { card.push(String(url)); return new Response('host card', { headers: { 'content-type': 'text/html' } }) }
  try {
    // Until ROOT_PATHS is switched on, a path is the card's, as it always was,
    // and the ledger keeps the label door.
    assert.equal(await pageAt('https://pluginthematrix.com/honey-garden/rituals', env), 'host card')
    const before = (await (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()).sites
    assert.equal(before.find((site) => site.lineage === 'honey-garden').url, 'https://honey-garden.pluginthematrix.com/')
    card.length = 0
    env.ROOT_PATHS = '1'
    const nested = await worker.fetch(page('https://pluginthematrix.com/honey-garden/rituals'), env)
    assert.equal(nested.status, 200)
    const html = await nested.text()
    assert.match(html, /<base href="\/honey-garden\/rituals\/" \/>/)
    const door = carriedDoor(html)
    assert.deepEqual([door.lineage, door.layer, door.pubkey], ['honey-garden/rituals', rituals, pubkey])
    assert.ok(env.CONTENT.held.has(`${await sha256Hex('pluginthematrix.com/honey-garden/rituals')}/00000000`),
      'the place keeps its revisions at sign(<zone>/<lineage>)')
    // The engine's files are asked under the prefix and served without it.
    const script = await worker.fetch(new Request('https://pluginthematrix.com/honey-garden/rituals/main.js'), env)
    assert.equal(await script.text(), 'export {}')
    // A route inside the place is the place's page; the parent is its own place.
    assert.equal(carriedDoor(await pageAt('https://pluginthematrix.com/honey-garden/rituals/deeper', env)).lineage, 'honey-garden/rituals')
    assert.equal(carriedDoor(await pageAt('https://pluginthematrix.com/honey-garden', env)).lineage, 'honey-garden')
    assert.deepEqual(card, [], 'a place never reaches the host card')
    // A lineage whose doors leave this zone out, `/`, and anything else: the card.
    for (const path of ['/elsewhere', '/', '/nothing-here', '/main.js']) {
      assert.equal(await pageAt(`https://pluginthematrix.com${path}`, env), 'host card', path)
    }
    assert.deepEqual(card, ['https://door.example/elsewhere', 'https://door.example/', 'https://door.example/nothing-here', 'https://door.example/main.js'])
    // The ledger lists each place at its root path.
    const sites = (await (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()).sites
    const place = sites.find((site) => site.lineage === 'honey-garden/rituals')
    assert.equal(place.url, 'https://pluginthematrix.com/honey-garden/rituals')
    assert.equal(place.host, 'pluginthematrix.com')
    assert.deepEqual(place.publishers.map((p) => p.head), [rituals])
    // A top-level place leads with its root path; its label door still answers beside it.
    const top = sites.find((site) => site.lineage === 'honey-garden')
    assert.deepEqual(top.hosts.map((d) => d.url), ['https://pluginthematrix.com/honey-garden', 'https://honey-garden.pluginthematrix.com/'])
    assert.equal(carriedDoor(await pageAt('https://honey-garden.pluginthematrix.com/', env)).lineage, 'honey-garden')
    assert.ok(!sites.some((site) => site.url === 'https://pluginthematrix.com/elsewhere'))
  } finally { globalThis.fetch = realFetch }
})

test('a root path never shadows the front door\'s own files, and a site apex keeps its routes', async () => {
  const event = await signedIndex({ pluginthematrix: head, pin: head, core: head, rooms: head })
  const { env } = await fixture(event, FRONT_DOOR_ZONE)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  env.ROOT_PATHS = '1'
  visitorAssets(env, [])
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('host card')
  try {
    for (const path of ['/pin', '/core/x.js']) assert.equal(await pageAt(`https://pluginthematrix.com${path}`, env), 'host card', path)
    assert.match(await pageAt('https://pluginthematrix.com/rooms', env), /hc-door/)
  } finally { globalThis.fetch = realFetch }
  // A bound apex that is a site, not a front door, answers its own routes as before.
  const plain = await fixture(event)
  assert.equal(await pageAt('https://pluginthematrix.com/rooms', plain.env), 'visitor engine')
})

test('an own address names its lineage; the operator binding wins; two publishers naming one host bind nobody', async () => {
  const bindings = {
    ...ONE_ZONE,
    'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] },
  }
  const rituals = 'b'.repeat(64)
  const event = await signedIndex({ revolucion: head, rituals: 'c'.repeat(64), 'honey-garden/rituals': rituals, quiet: head }, 1_800_000_000, {}, undefined, {
    addresses: {
      'rituals.pluginthematrix.com': 'honey-garden/rituals',
      'revolucion.pluginthematrix.com': 'rituals',
      'content.pluginthematrix.com': 'rituals',
      'shared.pluginthematrix.com': 'quiet',
    },
  })
  const { env } = await fixture(event, bindings)
  holdIndex(env, await indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] } }))
  // The address outranks the label rule: rituals.<zone> is honey-garden/rituals, not `rituals`.
  const addressed = await doorMeta('https://rituals.pluginthematrix.com/', env)
  assert.deepEqual([addressed.record.lineage, addressed.record.layer], ['honey-garden/rituals', rituals])
  // An operator binding for exactly the host wins.
  assert.equal((await doorMeta('https://revolucion.pluginthematrix.com/', env)).record.lineage, 'revolucion')
  // content.<zone> keeps its meaning.
  assert.match(await (await worker.fetch(new Request('https://content.pluginthematrix.com/'), env)).text(), /public content endpoint/)
  // One publisher's address binds; the ledger lists the place there.
  assert.equal((await doorMeta('https://shared.pluginthematrix.com/', env)).record.lineage, 'quiet')
  const sites = JSON.parse(await publicationsAt(env, 'pluginthematrix.com')).sites
  const place = sites.find((site) => site.lineage === 'honey-garden/rituals')
  assert.equal(place.url, 'https://rituals.pluginthematrix.com/')
  assert.equal(place.hosts[0].host, 'rituals.pluginthematrix.com')

  // A second publisher of the zone names the same host: contested — the label rule answers again.
  const contested = await fixture(event, bindings)
  holdIndex(contested.env, await indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] },
    addresses: { 'shared.pluginthematrix.com': 'mine' } }))
  const shared = await worker.fetch(page('https://shared.pluginthematrix.com/'), contested.env)
  assert.equal(shared.status, 404, 'contested binds nobody, and nothing named `shared` is published')
  assert.equal((await doorMeta('https://rituals.pluginthematrix.com/', contested.env)).record.lineage, 'honey-garden/rituals')
})

test('a signed index carries its addresses only in the bounded shape', async () => {
  const { env } = await fixture()
  const addressed = (addresses, at) => signedIndex({ revolucion: head }, at, undefined, undefined, { addresses })
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await addressed({ 'Shop.pluginthematrix.com': 'revolucion' }, 1_800_000_001))).status, 400)
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await addressed({ 'shop.pluginthematrix.com': '' }, 1_800_000_002))).status, 400)
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await addressed(['shop'], 1_800_000_003))).status, 400)
  const many = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`n${i}.pluginthematrix.com`, 'revolucion']))
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await addressed(many, 1_800_000_004))).status, 400)
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await addressed({ 'shop.pluginthematrix.com': 'revolucion' }, 1_800_000_005))).status, 200)
  // Writing the index advanced the address's own bag, as for any door.
  const bag = await sha256Hex('shop.pluginthematrix.com')
  assert.ok(env.CONTENT.held.has(`${bag}/00000000`))
  assert.equal((await doorMeta('https://shop.pluginthematrix.com/', env)).record.lineage, 'revolucion')
})

test('a front door opens on the creation its publisher signs at the apex, and the card moves to host.<zone>', async () => {
  const welcome = 'b'.repeat(64)
  const event = await signedIndex({ 'pointblanksolutions-ca': welcome, camelflage: head }, 1_800_000_000, {}, undefined, {
    addresses: { 'pluginthematrix.com': 'pointblanksolutions-ca' },
  })
  const { env } = await fixture(event, FRONT_DOOR_ZONE)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  visitorAssets(env, [])
  const card = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { card.push(String(url)); return new Response('host card', { headers: { 'content-type': 'text/html' } }) }
  try {
    // The apex is the creation's door: the visitor engine, carrying its door,
    // with every engine file its own.
    const door = carriedDoor(await pageAt('https://pluginthematrix.com/', env))
    assert.deepEqual([door.lineage, door.layer, door.pubkey], ['pointblanksolutions-ca', welcome, pubkey])
    assert.equal(carriedDoor(await pageAt('https://pluginthematrix.com/work/anything', env)).lineage, 'pointblanksolutions-ca')
    assert.equal(await (await worker.fetch(new Request('https://pluginthematrix.com/main.js'), env)).text(), 'export {}')
    assert.equal((await doorMeta('https://pluginthematrix.com/', env)).record.lineage, 'pointblanksolutions-ca')
    assert.deepEqual(card, [], 'an opened apex never reaches the card')
    // The card answers at host.<zone>, files and all …
    assert.equal(await pageAt('https://host.pluginthematrix.com/', env), 'host card')
    assert.equal(await pageAt('https://host.pluginthematrix.com/main.js', env), 'host card')
    // … the apex hands it the card's own routes …
    for (const path of ['/hosts', '/@hypercomb']) {
      const moved = await worker.fetch(page(`https://pluginthematrix.com${path}`), env)
      assert.equal(moved.status, 302, path)
      assert.equal(moved.headers.get('location'), `https://host.pluginthematrix.com${path}`)
    }
    // … and a project keeps its own label door beside it.
    assert.equal(carriedDoor(await pageAt('https://camelflage.pluginthematrix.com/', env)).lineage, 'camelflage')
    // The host door writes nothing; the apex still takes every write.
    const next = await signedIndex({ 'pointblanksolutions-ca': welcome, camelflage: head }, 1_800_000_001, {}, undefined, {
      addresses: { 'pluginthematrix.com': 'pointblanksolutions-ca' },
    })
    assert.equal((await putIndexAt(env, 'host.pluginthematrix.com', next)).status, 405)
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', next)).status, 200)
    // The ledger lists the creation at the apex.
    const sites = JSON.parse(await publicationsAt(env, 'pluginthematrix.com')).sites
    assert.equal(sites.find((site) => site.lineage === 'pointblanksolutions-ca').url, 'https://pluginthematrix.com/')
    // host.<zone> is never a site or an own address, whatever an index names.
    assert.ok(!sites.some((site) => site.hosts.some((d) => d.host === 'host.pluginthematrix.com')))
  } finally { globalThis.fetch = realFetch }
})

test('a front door with no apex address keeps the card at the apex, and at host.<zone> too', async () => {
  const event = await signedIndex({ host: head, camelflage: head }, 1_800_000_000, {}, undefined, {
    addresses: { 'host.pluginthematrix.com': 'camelflage' },
  })
  const { env } = await fixture(event, FRONT_DOOR_ZONE)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  visitorAssets(env, [])
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('host card', { headers: { 'content-type': 'text/html' } })
  try {
    assert.equal(await pageAt('https://pluginthematrix.com/', env), 'host card')
    assert.equal(await pageAt('https://host.pluginthematrix.com/', env), 'host card', 'a lineage named host and an address there both lose to the card')
    assert.equal((await worker.fetch(page('https://pluginthematrix.com/hosts'), env)).status, 200, 'the card keeps its own routes at the apex')
  } finally { globalThis.fetch = realFetch }
  // On a zone that is not a front door, host.<zone> is an ordinary name.
  const plain = await fixture(event)
  visitorAssets(plain.env, [])
  assert.equal(carriedDoor(await pageAt('https://host.pluginthematrix.com/', plain.env)).lineage, 'camelflage')
})

// ── the always-online meeting point (meet-worker) ────────────────────────────

/** The MEET service binding, recording what reaches the meeting point. */
function meetBinding() {
  const asked = []
  return {
    asked,
    fetch: async (request) => {
      asked.push({ url: request.url, method: request.method, protocol: request.headers.get('sec-websocket-protocol') })
      return new Response('from the meeting point', { status: 200 })
    },
  }
}

test('a WebSocket dial at the meeting host goes to the meeting point, its access code untouched', async () => {
  const { env } = await fixture()
  const MEET = meetBinding()
  const meetEnv = { ...env, MEET, MEET_HOSTS: 'pluginthematrix.com' }
  const dial = (url, headers = {}) => worker.fetch(new Request(url, {
    headers: { upgrade: 'websocket', connection: 'Upgrade', 'sec-websocket-protocol': 'hc-access.the-code-of-the-day', ...headers },
  }), meetEnv)

  assert.equal(await (await dial('https://pluginthematrix.com/')).text(), 'from the meeting point')
  assert.equal(await (await dial('https://pluginthematrix.com/io', { upgrade: 'WebSocket' })).text(), 'from the meeting point',
    'any path at the meeting host: wss://pluginthematrix.com/io is the same meeting point')
  assert.deepEqual(MEET.asked.map((a) => a.protocol), ['hc-access.the-code-of-the-day', 'hc-access.the-code-of-the-day'])

  // The operator's recycle and the NIP-11 answer are the meeting point's too.
  await worker.fetch(new Request('https://pluginthematrix.com/.well-known/hc-meet/code', { method: 'POST', body: '{}' }), meetEnv)
  await worker.fetch(new Request('https://pluginthematrix.com/', { headers: { accept: 'application/nostr+json' } }), meetEnv)
  assert.deepEqual(MEET.asked.slice(2).map((a) => [a.method, new URL(a.url).pathname]), [['POST', '/.well-known/hc-meet/code'], ['GET', '/']])

  // Nothing else is: the page at the apex, a site under the zone, a dial
  // anywhere else, and a door's write.
  const page = await worker.fetch(new Request('https://pluginthematrix.com/'), meetEnv)
  assert.notEqual(await page.text(), 'from the meeting point')
  const site = await dial('https://revolucion.pluginthematrix.com/')
  assert.notEqual(await site.text(), 'from the meeting point')
  const door = await worker.fetch(new Request('https://pluginthematrix.com/.well-known/hc-meet/code', {
    method: 'POST', headers: { origin: 'https://try-fresh-rooms.pluginthematrix.com' }, body: '{}',
  }), meetEnv)
  assert.equal(door.status, 403, 'doors write nothing — not even to the meeting point')
  assert.equal(MEET.asked.length, 4)
})

test('with no meeting point bound, a dial at the apex is answered as it always was', async () => {
  const { env } = await fixture()
  const unbound = await worker.fetch(new Request('https://pluginthematrix.com/', { headers: { upgrade: 'websocket' } }), { ...env, MEET_HOSTS: 'pluginthematrix.com' })
  assert.notEqual(await unbound.text(), 'from the meeting point')
  const MEET = meetBinding()
  await worker.fetch(new Request('https://pluginthematrix.com/', { headers: { upgrade: 'websocket' } }), { ...env, MEET })
  assert.equal(MEET.asked.length, 0, 'a binding with no MEET_HOSTS names no meeting host')
})

test('the question before the upload: `GET /<sig>?takes` says yes or the upload\'s refusal, in a 200', async () => {
  const env = { SITE_BINDINGS: '{}', HOST_FRIENDS: pubkey, CONTENT: contentBag() }
  const sig = await sha256Hex('an atom nobody has sent yet')
  const ask = `https://pluginthematrix.com/${sig}?takes&held`
  const friend = await worker.fetch(new Request(ask, { headers: { authorization: await nip98(ask, 'GET') } }), env)
  assert.equal(friend.status, 200)
  assert.equal(friend.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await friend.json(), { takes: true })

  // No token: what the upload would be told — 401 and its reason — as an answer.
  const nobody = await worker.fetch(new Request(ask), env)
  assert.equal(nobody.status, 200)
  const refused = await nobody.json()
  assert.equal(refused.takes, false)
  assert.equal(refused.status, 401)
  assert.ok(refused.reason)

  // Asking stored nothing: the atom is still not held.
  assert.equal(env.CONTENT.held.has(sig), false)
})

test('a PUT of an atom the host already holds is a receipt too: `stored <sig>`', async () => {
  const env = { SITE_BINDINGS: '{}', HOST_FRIENDS: pubkey, CONTENT: contentBag() }
  const bytes = 'an atom two participants share'
  const sig = await sha256Hex(bytes)
  const url = `https://pluginthematrix.com/${sig}`
  const put = async () => worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT') }, body: bytes }), env)
  const first = await put()
  assert.equal(first.status, 201)
  assert.equal((await first.text()).trim(), `stored ${sig}`)
  // The swarm's drain takes exactly this body as the receipt and skips the
  // read-back GET (host-sync: said === `stored <sig>`); the bytes hashed to
  // the signature either way.
  const again = await put()
  assert.equal(again.status, 200)
  assert.equal((await again.text()).trim(), `stored ${sig}`)
})

test('an explicit domain opens only what is signed open on it; an entry signed before doors stays shut there', async () => {
  // dylan was signed before doors existed (no doors entry); camelflage names the domain.
  const event = await signedIndex({ dylan: head, camelflage: head }, 1_800_000_000, null, undefined, {
    doors: { camelflage: ['pluginthematrix.com'] },
  })
  const explicit = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'], explicitDoors: true } }
  const { env } = await fixture(event, explicit)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  visitorAssets(env, [])
  const shut = await worker.fetch(page('https://dylan.pluginthematrix.com/'), env)
  assert.equal(shut.status, 404, 'a doorless entry never opens on an explicit domain')
  assert.equal(carriedDoor(await pageAt('https://camelflage.pluginthematrix.com/', env)).lineage, 'camelflage')
  const sites = JSON.parse(await publicationsAt(env, 'pluginthematrix.com')).sites
  const onZone = (lineage) => sites.some((s) => s.lineage === lineage && s.hosts.some((d) => d.host.endsWith('pluginthematrix.com')))
  assert.ok(onZone('camelflage'))
  assert.ok(!onZone('dylan'), 'the directory never lists what the domain keeps shut')
  // The same index on an ordinary domain: the doorless entry opens as it always did.
  const plain = await fixture(event, FRONT_DOOR_ZONE)
  plain.env.HOST_DOOR_ORIGIN = 'https://door.example'
  visitorAssets(plain.env, [])
  assert.equal(carriedDoor(await pageAt('https://dylan.pluginthematrix.com/', plain.env)).lineage, 'dylan')
})

// ── the app address (the participant's signed turn-on) ─────────────────────
// The Hyperdex lives at its own address, `business-card.<zone>`: a site host
// under the zone whose site's primary publisher signs `entrances[<host>]` with
// a page H. Every device gets H at `/`, every other page path is a 404, and no
// other code ever runs on that origin. The zone's root stays a plain front
// door, and machine paths never change.

const CARD_PAGE = '<!doctype html><html><head><title>card</title>'
  + '<script type="text/plain" id="three-src">three()\r\n</script>'
  + '<script>\r\nwindow.kept = localStorage.getItem("bc.cards")\r\n</script></head>'
  + '<body><script type="module">import(URL.createObjectURL(new Blob([document.getElementById("three-src").textContent])))</script></body></html>'
// What the browser hashes: each script's text, CRLF read as LF.
const CARD_SCRIPTS = ['three()\n', '\nwindow.kept = localStorage.getItem("bc.cards")\n',
  'import(URL.createObjectURL(new Blob([document.getElementById("three-src").textContent])))']
const scriptHash = async (body) => `'sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(body)))))}'`
const ALL_POWERS = ['keep', 'camera', 'read']
const APEX = 'https://pluginthematrix.com'
const CARD_HOST = 'business-card.pluginthematrix.com'
const CARD = `https://${CARD_HOST}`
const CARD_LAST = `entrance-last:${CARD_HOST}`
const NO_DEVICES = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
const phone = (url, extra = {}) => page(url, { 'sec-ch-ua-mobile': '?1', ...extra })
const desk = (url, extra = {}) => page(url, { 'sec-ch-ua-mobile': '?0', ...extra })
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  androidPhone: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  androidTablet: 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
}
// Every device the old phone/other split told apart: they all get the card now.
const DEVICES = [
  ['the mobile hint ?1', (url) => phone(url)],
  ['the mobile hint ?0', (url) => desk(url)],
  ['an iPhone', (url) => page(url, { 'user-agent': UA.iphone })],
  ['an Android phone', (url) => page(url, { 'user-agent': UA.androidPhone })],
  ['an Android tablet', (url) => page(url, { 'user-agent': UA.androidTablet })],
  ['a desktop', (url) => page(url, { 'user-agent': UA.desktop })],
  ['no hint and no agent', (url) => page(url)],
]
const bodyHash = async (response) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', await response.arrayBuffer())))
// The two ways the app address is reached, and the lineage each opens.
const VIAS = [['an implicit label', 'label', 'business-card'], ['an own address', 'address', 'jaime-weise']]

/** The app address `business-card.<zone>` — by its label, so the lineage
 *  `business-card`, or (`via: 'address'`) as the own address the index names
 *  for `jaime-weise` — whose publisher signs `entrance` for `host` (none when
 *  null). The page's bytes are held under H unless `held` says otherwise. */
async function entranceEnv(entrance, { pageHtml = CARD_PAGE, held = utf8(pageHtml), bindings = FRONT_DOOR_ZONE,
  via = 'label', host = CARD_HOST, roots = via === 'address' ? { 'jaime-weise': 'b'.repeat(64), camelflage: head }
    : { 'business-card': 'b'.repeat(64), camelflage: head }, extra = {} } = {}) {
  const H = await sha256(pageHtml)
  const event = await signedIndex(roots, 1_800_000_000, {}, undefined, {
    ...(via === 'address' ? { addresses: { [CARD_HOST]: 'jaime-weise' } } : {}),
    ...(entrance ? { entrances: { [host]: { page: H, ...entrance } } } : {}),
    ...extra,
  })
  const { env } = await fixture(event, bindings)
  rememberingKv(env)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  const asked = []
  visitorAssets(env, asked)
  if (held) env.CONTENT.held.set(H, held)
  return { env, H, asked, roots }
}

/** The fixture's HIVES with a real key-value store beside the index it
 *  drains: every read and write of any other key is counted. A new object, as
 *  a fresh isolate would see the store. */
function rememberingKv(env, kv = new Map()) {
  const { get, put } = env.HIVES
  const reads = []
  const writes = []
  env.HIVES = {
    kv, reads, writes,
    get: async (key) => { if (key !== pubkey) reads.push(key); return kv.has(key) ? kv.get(key) : get(key) },
    put: async (key, value) => { if (key !== pubkey) { writes.push(key); kv.set(key, String(value)) } return put(key, value) },
  }
  return env.HIVES
}

/** The store as it is when only the index it drains can be read. */
function kvDown(env) {
  const { get, put } = env.HIVES
  const tried = []
  env.HIVES = { tried, put, get: async (key) => { if (key !== pubkey) { tried.push(key); throw new Error('KV down') } return get(key) } }
  return tried
}

/** Runs `run` with the host card stubbed, and proves nothing reached it. */
async function withoutCard(run) {
  const card = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { card.push(String(url)); return new Response('host card', { headers: { 'content-type': 'text/html' } }) }
  try { await run() } finally { globalThis.fetch = realFetch }
  assert.deepEqual(card, [], 'an app address never reaches the host card')
}

/** Runs `run` with the host card stubbed to answer. */
async function withCard(run) {
  const realFetch = globalThis.fetch
  globalThis.fetch = async () => new Response('host card', { headers: { 'content-type': 'text/html' } })
  try { await run() } finally { globalThis.fetch = realFetch }
}

test('an app address with no entrance, or an entrance with no page, is the site it always was', async () => {
  for (const [why, via, lineage] of VIAS) {
    for (const entrance of [null, { page: undefined, powers: ALL_POWERS }]) {
      const { env } = await entranceEnv(entrance, { via })
      await withoutCard(async () => {
        for (const [device, request] of DEVICES) {
          const res = await worker.fetch(request(`${CARD}/`), env)
          assert.equal(res.status, 200, `${why} ${device}`)
          assert.equal(res.headers.get('vary'), null)
          assert.equal(res.headers.get('permissions-policy'), NO_DEVICES)
          assert.equal(carriedDoor(await res.text()).lineage, lineage, `${why} ${device}`)
        }
        assert.equal(carriedDoor(await pageAt(`${CARD}/work/anything`, env)).lineage, lineage)
      })
      assert.deepEqual(env.HIVES.writes, [], why)
    }
  }
})

test('a malformed entrances is refused on write, an unknown field is ignored, and a bad entry already held is ignored on read', async () => {
  const { env, H } = await entranceEnv(null)
  const zone = 'pluginthematrix.com'
  const signedWith = (entrances, at) => signedIndex({ 'business-card': 'b'.repeat(64) }, at, {}, undefined, { entrances })
  const from = { pubkey, lineage: 'jaime-weise' }
  const refused = [
    ['a list', [{ page: H }]],
    ['an uppercase host', { 'Business-Card.PluginTheMatrix.com': { page: H } }],
    ['a host of one label', { 'business-card': { page: H } }],
    ['a host label that is not a DNS label', { [`-card.${zone}`]: { page: H } }],
    ['a page that is not a signature', { [CARD_HOST]: { page: H.toUpperCase() } }],
    ['powers that are not a list', { [CARD_HOST]: { page: H, powers: 'keep camera read' } }],
    ['a power named twice', { [CARD_HOST]: { page: H, powers: ['keep', 'keep', 'camera', 'read'] } }],
    ['a power that is not a name', { [CARD_HOST]: { page: H, powers: ['Keep', 'camera', 'read'] } }],
    ['too many powers', { [CARD_HOST]: { page: H, powers: Array.from({ length: 9 }, (_, i) => `p${i}`) } }],
    ['a from with no key', { [CARD_HOST]: { page: H, from: { lineage: 'jaime-weise' } } }],
    ['a from with an empty lineage', { [CARD_HOST]: { page: H, from: { ...from, lineage: '' } } }],
    ['a from with an untrimmed lineage', { [CARD_HOST]: { page: H, from: { ...from, lineage: ' jaime-weise' } } }],
    ['a from with a lineage too long', { [CARD_HOST]: { page: H, from: { ...from, lineage: 'x'.repeat(513) } } }],
    ['a from stamped before zero', { [CARD_HOST]: { page: H, from: { ...from, at: -1 } } }],
    ['a from stamped in part seconds', { [CARD_HOST]: { page: H, from: { ...from, at: 1_800_000_000.5 } } }],
    ['a from stamped as text', { [CARD_HOST]: { page: H, from: { ...from, at: '1800000000' } } }],
    ['a from stamped past a safe integer', { [CARD_HOST]: { page: H, from: { ...from, at: 2 ** 53 } } }],
    ['a from head that is not a signature', { [CARD_HOST]: { page: H, from: { ...from, head: 'b'.repeat(63) } } }],
    ['too many hosts', Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`h${i}.${zone}`, { page: H }]))],
  ]
  let at = 1_800_000_001
  for (const [why, entrances] of refused) {
    assert.equal((await putIndexAt(env, zone, await signedWith(entrances, at++))).status, 400, why)
  }
  // The whole shape, `at` and `head` included — and a field this version does
  // not know (a leftover `other` too) is ignored, never a refusal.
  const whole = { [CARD_HOST]: { page: H, powers: ALL_POWERS, other: 'home.other.example', note: { any: 1 },
    from: { pubkey, lineage: 'jaime-weise', at: 1_800_000_000, head: 'c'.repeat(64) } } }
  assert.equal((await putIndexAt(env, zone, await signedWith(whole, at++))).status, 200)
  await withoutCard(async () => {
    const res = await worker.fetch(desk(`${CARD}/`), env)
    assert.equal(await bodyHash(res), H, 'the entry an unknown field rode in on is the card')
    assert.match(res.headers.get('content-security-policy'), /^script-src /, 'with its powers on')
  })

  // An index held from before the check: its bad entry is read as absent.
  for (const bad of [{ page: 'not-a-signature' }, { powers: ['keep', 'keep', 'camera', 'read'] },
    { from: { pubkey, lineage: 'jaime-weise', at: -1 } }, { from: { pubkey, lineage: 'jaime-weise', head: 'nope' } }]) {
    const held = await entranceEnv({ powers: ALL_POWERS, ...bad })
    await withoutCard(async () => {
      const res = await worker.fetch(phone(`${CARD}/`), held.env)
      assert.equal(res.status, 200, JSON.stringify(bad))
      assert.equal(carriedDoor(await res.text()).lineage, 'business-card', JSON.stringify(bad))
    })
  }
  // A held entry with a field this version does not know still counts.
  const other = await entranceEnv({ powers: ALL_POWERS, other: 'home.other.example' })
  await withoutCard(async () => {
    assert.equal(await bodyHash(await worker.fetch(desk(`${CARD}/`), other.env)), other.H)
  })
  // Only the first sixteen valid entries are read: a bad one does not count against them.
  const fill = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`h${i}.pluginthematrix.com`, { page: H }]))
  for (const [why, before, counts] of [['sixteen valid before it', fill(16), false],
    ['a bad one and fifteen valid before it', { 'Bad.pluginthematrix.com': { page: H }, ...fill(15) }, true]]) {
    const many = await entranceEnv(null, { extra: { entrances: { ...before, [CARD_HOST]: { page: H, powers: ALL_POWERS } } } })
    await withoutCard(async () => {
      const res = await worker.fetch(phone(`${CARD}/`), many.env)
      assert.equal(await bodyHash(res.clone()) === many.H, counts, why)
    })
  }
})

test('an entrance counts only from the publisher who holds the address — never by an apex key', async () => {
  const both = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'],
    publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] } }
  const H2 = await sha256('their own card')
  const theirs = (claims, signs = true) => indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] },
    ...(claims ? { addresses: { [CARD_HOST]: 'mine' } } : {}),
    ...(signs ? { entrances: { [CARD_HOST]: { page: H2, powers: ALL_POWERS } } } : {}) })
  const isCard = async (env, H, why) => {
    const res = await worker.fetch(desk(`${CARD}/`), env)
    assert.equal(res.status, 200, why)
    assert.equal(await bodyHash(res.clone()), H, why)
    assert.match(res.headers.get('content-security-policy'), /^script-src /, why)
  }

  // AN OWN-ADDRESS WINNER: the other key's single claim binds the address to
  // its place, and its entrance is the one that counts.
  const won = await entranceEnv(null, { bindings: both })
  holdIndex(won.env, await theirs(true))
  won.env.CONTENT.held.set(H2, utf8('their own card'))
  await withoutCard(() => isCard(won.env, H2, 'the address winner\'s entrance'))

  // AN IMPLICIT LABEL is the zone's: its primary's entrance counts …
  const label = await entranceEnv({ powers: ALL_POWERS }, { bindings: both })
  holdIndex(label.env, await theirs(false))
  label.env.CONTENT.held.set(H2, utf8('their own card'))
  await withoutCard(() => isCard(label.env, label.H, 'the primary\'s entrance at a label'))
  // … and another key's, beside no address of its own, turns nothing on.
  const unheld = await entranceEnv(null, { bindings: both })
  holdIndex(unheld.env, await theirs(false))
  unheld.env.CONTENT.held.set(H2, utf8('their own card'))
  await withoutCard(async () => {
    assert.equal(carriedDoor(await pageAt(`${CARD}/`, unheld.env)).lineage, 'business-card')
  })

  // A CONTESTED ADDRESS binds nobody: the label answers, and so the label's
  // publisher's entrance is the one used — never the contender's.
  const contested = await entranceEnv({ powers: ALL_POWERS }, { bindings: both, via: 'address',
    roots: { 'jaime-weise': 'b'.repeat(64), 'business-card': 'b'.repeat(64) } })
  holdIndex(contested.env, await theirs(true))
  contested.env.CONTENT.held.set(H2, utf8('their own card'))
  await withoutCard(() => isCard(contested.env, contested.H, 'the label publisher\'s entrance on a contested address'))

  // AN APEX KEY IS NEVER HONOURED: the root is a front door — the creation it
  // opens on, or the host card — and never reads what an apex once served.
  const opened = await entranceEnv({ powers: ALL_POWERS }, { host: 'pluginthematrix.com',
    roots: { 'pointblanksolutions-ca': 'b'.repeat(64), 'business-card': 'b'.repeat(64) },
    extra: { addresses: { 'pluginthematrix.com': 'pointblanksolutions-ca' } } })
  await withoutCard(async () => {
    for (const [device, request] of DEVICES) {
      const res = await worker.fetch(request(`${APEX}/`), opened.env)
      assert.equal(carriedDoor(await res.text()).lineage, 'pointblanksolutions-ca', device)
    }
  })
  const plain = await entranceEnv({ powers: ALL_POWERS }, { host: 'pluginthematrix.com' })
  await withCard(async () => {
    for (const [device, request] of DEVICES) assert.equal(await (await worker.fetch(request(`${APEX}/`), plain.env)).text(), 'host card', device)
  })
  // A bound apex that is a site, not a front door, is a root all the same.
  const site = await entranceEnv({ powers: ALL_POWERS }, { host: 'pluginthematrix.com', bindings: ONE_ZONE,
    roots: { pluginthematrix: head, 'business-card': 'b'.repeat(64) } })
  await withoutCard(async () => {
    for (const [device, request] of DEVICES) {
      assert.equal(carriedDoor(await (await worker.fetch(request(`${APEX}/`), site.env)).text()).lineage, 'pluginthematrix', device)
    }
  })
  for (const { env } of [opened, plain, site]) {
    assert.ok(!env.HIVES.reads.some((key) => key.startsWith('entrance-last:')), 'the root never asks what it served')
    assert.deepEqual(env.HIVES.writes, [])
  }
})

test('every device gets the page H at `/`; every other page path is a 404, and ?entrance= is nothing', async () => {
  for (const [why, via] of VIAS) {
    const { env, H, asked } = await entranceEnv({ powers: ALL_POWERS }, { via })
    await withoutCard(async () => {
      for (const path of ['/', '/?entrance=other', '/?entrance=phone', '/?x=1']) {
        for (const [device, request] of DEVICES) {
          const res = await worker.fetch(request(`${CARD}${path}`), env)
          assert.equal(res.status, 200, `${why} ${device} ${path}`)
          assert.equal(await bodyHash(res), H, `${why} ${device} ${path}`)
        }
      }
      // Every other page path — and every /content/ file but a module — is not here.
      for (const path of ['/index.html', '/main.js', '/work/anything?entrance=phone', '/hosts', '/@hypercomb',
        '/content/', '/content/page.html', '/content/main.js']) {
        for (const [device, request] of [DEVICES[0], DEVICES[5]]) {
          const res = await worker.fetch(request(`${CARD}${path}`), env)
          assert.deepEqual([res.status, res.headers.get('location'), res.headers.get('content-type')],
            [404, null, 'text/plain; charset=utf-8'], `${why} ${device} ${path}`)
          assert.equal(await res.text(), 'not here\n')
        }
      }
      // HEAD answers the same headers with no body.
      const bare = await worker.fetch(new Request(`${CARD}/`, { method: 'HEAD' }), env)
      assert.equal(bare.status, 200)
      assert.equal(bare.headers.get('content-type'), 'text/html; charset=utf-8')
      assert.equal(await bare.text(), '')
    })
    assert.deepEqual(asked, [], `${why}: the visitor shell never answers on this origin`)
    assert.deepEqual(env.HIVES.writes, [CARD_LAST], `${why}: remembered once`)
    assert.equal(env.HIVES.kv.get(CARD_LAST), `${H} ${pubkey}`, `${why}: the page and the key that signed it`)
  }
})

test('powers on: the exact policy — the page\'s own script hashes and blob:, never self or unsafe-inline', async () => {
  const { env } = await entranceEnv({ powers: ALL_POWERS })
  const hashes = await Promise.all(CARD_SCRIPTS.map(scriptHash))
  await withoutCard(async () => {
    const policy = (await worker.fetch(phone(`${CARD}/`), env)).headers.get('content-security-policy')
    assert.equal(policy, `script-src ${hashes.join(' ')} blob:; connect-src 'self' https:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`)
    assert.ok(!policy.split(';')[0].includes("'self'"), 'no script from this origin\'s heap')
    assert.ok(!policy.includes("'unsafe-inline'"))
  })
})

test('powers short of all three serve the same page in a sandbox — no storage, no camera, no reads', async () => {
  const hashes = await Promise.all(CARD_SCRIPTS.map(scriptHash))
  for (const powers of [['keep', 'camera'], [], undefined, [...ALL_POWERS, 'share']]) {
    const { env, H } = await entranceEnv({ powers })
    await withoutCard(async () => {
      const res = await worker.fetch(desk(`${CARD}/`), env)
      assert.equal(res.status, 200)
      assert.equal(await bodyHash(res), H)
      assert.equal(res.headers.get('content-security-policy'),
        `sandbox allow-scripts; script-src ${hashes.join(' ')} blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        JSON.stringify(powers))
      assert.equal(res.headers.get('permissions-policy'), NO_DEVICES)
    })
  }
})

test('an entrance with its powers off writes nothing to the store', async () => {
  for (const powers of [['keep'], [], undefined]) {
    const { env, H } = await entranceEnv({ powers })
    await withoutCard(async () => {
      for (let n = 0; n < 3; n++) assert.equal(await bodyHash(await worker.fetch(phone(`${CARD}/`), env)), H)
    })
    assert.deepEqual(env.HIVES.writes, [], JSON.stringify(powers))
    assert.deepEqual(env.HIVES.reads, [CARD_LAST], `${JSON.stringify(powers)}: read once a minute`)
  }
})

test('a page that is missing, fails its hash, or fails the script check gets a page that runs nothing', async () => {
  const cases = [
    ['bytes not held', { held: null }],
    ['bytes that fail their hash', { held: utf8(CARD_PAGE + ' ') }],
    ['an external script', { pageHtml: '<!doctype html><script src="/x.js"></script><script>ok()</script>' }],
    ['an external module', { pageHtml: '<!doctype html><script type="module" src="https://cdn.example/x.js"></script>' }],
    ['a comment opener in a script', { pageHtml: '<!doctype html><script>var a = "<!--"</script>' }],
    ['a script opener in a script', { pageHtml: '<!doctype html><script>document.write("<script>x()</" + "script>")</script>' }],
    ['a script never closed', { pageHtml: '<!doctype html><script>x()' }],
  ]
  for (const [why, options] of cases) {
    const { env, asked } = await entranceEnv({ powers: ALL_POWERS }, options)
    await withoutCard(async () => {
      const res = await worker.fetch(phone(`${CARD}/`), env)
      assert.equal(res.status, 503, why)
      assert.match(res.headers.get('content-security-policy'), /^sandbox; default-src 'none'/, why)
      assert.equal(res.headers.get('permissions-policy'), NO_DEVICES, why)
      assert.equal(res.headers.get('cache-control'), 'no-store, private, no-transform', why)
      assert.doesNotMatch(await res.text(), /<script/i, why)
    })
    assert.deepEqual(asked, [], `${why}: never the visitor shell`)
    assert.deepEqual(env.HIVES.writes, [], `${why}: nothing served, nothing remembered`)
  }
})

test('every entrance answer is kept by no cache — no-store, no Vary, no ETag — and the camera is the page\'s own', async () => {
  const { env, H } = await entranceEnv({ powers: ALL_POWERS })
  await withoutCard(async () => {
    const answers = [
      await worker.fetch(phone(`${CARD}/`), env),
      await worker.fetch(desk(`${CARD}/`), env),
      await worker.fetch(page(`${CARD}/`, { 'user-agent': UA.desktop }), env),
      await worker.fetch(phone(`${CARD}/`, { 'if-none-match': `"${H}"` }), env), // a validator changes nothing
    ]
    assert.deepEqual(answers.map((r) => r.status), [200, 200, 200, 200])
    for (const res of answers) {
      assert.equal(res.headers.get('cache-control'), 'no-store, private, no-transform')
      assert.equal(res.headers.get('vary'), null, 'one answer for every device')
      assert.equal(res.headers.get('etag'), null)
    }
    const [card] = answers
    assert.equal(card.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
    assert.equal(card.headers.get('content-type'), 'text/html; charset=utf-8')
    assert.equal(card.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(card.headers.get('cross-origin-opener-policy'), 'same-origin')
    assert.equal(card.headers.get('referrer-policy'), 'no-referrer')
  })
})

test('the apex is a plain front door beside a working app card door', async () => {
  const { env, H } = await entranceEnv({ powers: ALL_POWERS })
  await withCard(async () => {
    // The root and the host door are the host card, never the card page.
    for (const url of [`${APEX}/`, `${APEX}/hosts`, 'https://host.pluginthematrix.com/']) {
      const res = await worker.fetch(desk(url), env)
      assert.equal(res.status, 200, url)
      assert.equal(await res.text(), 'host card', url)
    }
    // The app address beside it is the card, powers on.
    const card = await worker.fetch(desk(`${CARD}/`), env)
    assert.equal(await bodyHash(card.clone()), H)
    assert.equal(card.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
    // … and a project keeps its own label door.
    assert.equal(carriedDoor(await pageAt('https://camelflage.pluginthematrix.com/', env)).lineage, 'camelflage')
    // The root still takes every write.
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await signedIndex({ 'business-card': 'b'.repeat(64) }, 1_800_000_001, {}, undefined,
      { entrances: { [CARD_HOST]: { page: H, powers: ALL_POWERS } } }))).status, 200)
  })
  assert.deepEqual(env.HIVES.reads.filter((key) => key.startsWith('entrance-last:')), [CARD_LAST, 'entrance-last:camelflage.pluginthematrix.com'],
    'only the site hosts ask what they served, never the root or the host door')
  assert.deepEqual(env.HIVES.writes, [CARD_LAST])
})

test('try-, host. and content. names ignore an entrance signed for them', async () => {
  const H = await sha256(CARD_PAGE)
  const names = ['try-abc.pluginthematrix.com', 'host.pluginthematrix.com', 'content.pluginthematrix.com']
  const event = await signedIndex({ 'try-abc': head, host: head, 'business-card': 'b'.repeat(64) }, 1_800_000_000, {}, undefined, {
    entrances: Object.fromEntries(names.map((name) => [name, { page: H, powers: ALL_POWERS }])),
  })
  const { env } = await fixture(event, FRONT_DOOR_ZONE)
  env.HOST_DOOR_ORIGIN = 'https://door.example'
  rememberingKv(env)
  visitorAssets(env, [])
  env.CONTENT.held.set(H, utf8(CARD_PAGE))
  await withCard(async () => {
    for (const name of names) {
      for (const path of ['/', '/index.html']) {
        const res = await worker.fetch(desk(`https://${name}${path}`), env)
        assert.notEqual(await bodyHash(res), H, `${name}${path}`)
      }
    }
    assert.equal(await pageAt('https://host.pluginthematrix.com/', env), 'host card')
    assert.match(await pageAt('https://content.pluginthematrix.com/', env), /public content endpoint/)
  })
  assert.deepEqual(env.HIVES.reads.filter((key) => key.startsWith('entrance-last:')), [])
  assert.deepEqual(env.HIVES.writes, [])
})

test('an explicit binding under a zone uses its own primary publisher\'s entrance', async () => {
  const H = await sha256(CARD_PAGE)
  const SHOP = 'https://revolucion.pluginthematrix.com'
  const bindings = { ...FRONT_DOOR_ZONE, 'revolucion.pluginthematrix.com': { ...ONE_ZONE['revolucion.pluginthematrix.com'],
    publishers: [{ pubkey: assessor, label: 'Curator', primary: true }, { pubkey, label: 'Jaime' }] } }
  // The zone's primary — not this binding's — signs an entrance for the shop.
  const event = await signedIndex({ revolucion: head }, 1_800_000_000, {}, undefined, {
    entrances: { 'revolucion.pluginthematrix.com': { page: H, powers: ALL_POWERS } } })
  const { env } = await fixture(event, bindings)
  rememberingKv(env)
  visitorAssets(env, [])
  env.CONTENT.held.set(H, utf8(CARD_PAGE))
  const curator = (entrances) => indexWith(assessorKey, { roots: { revolucion: head }, doors: { revolucion: ['pluginthematrix.com'] },
    ...(entrances ? { entrances } : {}) }, 1_800_000_100)
  holdIndex(env, await curator(null))
  await withoutCard(async () => {
    assert.equal(carriedDoor(await pageAt(`${SHOP}/`, env)).lineage, 'revolucion', 'another key\'s entrance turns nothing on')
  })
  // Its own primary signs it: the card, powers on.
  holdIndex(env, await curator({ 'revolucion.pluginthematrix.com': { page: H, powers: ALL_POWERS } }))
  await withoutCard(async () => {
    const res = await worker.fetch(desk(`${SHOP}/`), env)
    assert.equal(await bodyHash(res.clone()), H)
    assert.match(res.headers.get('content-security-policy'), /^script-src /)
  })
  assert.equal(env.HIVES.kv.get('entrance-last:revolucion.pluginthematrix.com'), `${H} ${assessor}`)
})

test('the visitor engine is asked without validators, so the asset store\'s 304 never skips its headers', async () => {
  const { env } = await fixture()
  const seen = []
  env.ASSETS = {
    fetch: async (request) => {
      seen.push([request.headers.get('if-none-match'), request.headers.get('if-modified-since')])
      return request.headers.has('if-none-match') ? new Response(null, { status: 304 })
        : new Response('visitor engine', { headers: { 'content-type': 'text/html' } })
    },
  }
  const res = await worker.fetch(page('https://revolucion.pluginthematrix.com/',
    { 'if-none-match': '"x"', 'if-modified-since': 'Wed, 01 Jan 2025 00:00:00 GMT' }), env)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('permissions-policy'), NO_DEVICES)
  assert.ok(seen.length > 0 && seen.every(([etag, since]) => etag === null && since === null))
})

test('machine paths answer the same on a card door, for every device — its own sign(<host>) bag too', async () => {
  for (const [why, via] of VIAS) {
    const envs = []
    for (const entrance of [null, { powers: ALL_POWERS }]) {
      const { env, H } = await entranceEnv(entrance, { via })
      env.ASSETS = {
        fetch: async (request) => {
          const { pathname } = new URL(request.url)
          if (pathname === '/favicon.ico') return new Response('mark', { headers: { 'content-type': 'image/x-icon' } })
          return new Response('missing', { status: 404 })
        },
      }
      envs.push({ env, H })
    }
    const H = envs[0].H
    const bag = await sha256Hex(CARD_HOST)
    // The signed index is the one thing that differs: its status and type are compared.
    const indexPaths = new Set([`/${INDEXES}/${pubkey}`, `/hive/${pubkey}`])
    const paths = [`/${H}`, `/content/${H}`, ...indexPaths, '/favicon.ico', `/${bag}/`, `/content/${bag}/`,
      '/.well-known/nostr.json', `/${PUBLICATIONS}`]
    await withoutCard(async () => {
      for (const path of paths) {
        for (const [device, request] of [DEVICES[0], DEVICES[1], DEVICES[5]]) {
          const answers = []
          for (const { env } of envs) {
            const res = await worker.fetch(request(`${CARD}${path}`), env)
            const body = await res.text()
            answers.push([res.status, res.headers.get('location'), res.headers.get('content-type'), indexPaths.has(path) ? null : body])
          }
          assert.deepEqual(answers[1], answers[0], `${why} ${path} ${device}`)
        }
      }
      // The address's own bag is served on the card door: its newest marker
      // names the place the address opens.
      const { env } = envs[1]
      const listing = await worker.fetch(desk(`${CARD}/${bag}/`), env)
      assert.equal(listing.status, 200, why)
      const newest = (await listing.text()).trim().split('\n').at(-1)
      const marker = await worker.fetch(desk(`${CARD}/${bag}/${newest}`), env)
      assert.equal(marker.status, 200, why)
      assert.equal((await marker.json()).lineage, VIAS.find(([, v]) => v === via)[2], why)
    })
  }
})

test('a WebSocket upgrade on a front door with a relay goes to the relay unchanged, and nothing else does', async () => {
  const RELAYED = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'], relay: 'relay.pluginthematrix.io' } }
  const upgrade = (url) => new Request(url, { headers: { upgrade: 'websocket', connection: 'Upgrade',
    'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', 'sec-websocket-version': '13' } })
  // Node cannot build a 101; the worker hands back whatever the relay answered.
  const switched = { status: 101 }
  const sent = []
  const toRelay = () => sent.filter((r) => r.url.startsWith('https://relay.'))
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const request = input instanceof Request ? input : new Request(input)
    sent.push(request)
    return request.url.startsWith('https://relay.') ? switched : new Response('host card', { headers: { 'content-type': 'text/html' } })
  }
  try {
    const { env } = await fixture(undefined, RELAYED)
    env.HOST_DOOR_ORIGIN = 'https://door.example'
    // An upgrade at the apex is forwarded with the same path, query and headers.
    assert.equal(await worker.fetch(upgrade(`${APEX}/?relay=1`), env), switched)
    assert.equal(await worker.fetch(upgrade(`${APEX}/some/path?x=1`), env), switched)
    assert.deepEqual(sent.map((r) => r.url), ['https://relay.pluginthematrix.io/?relay=1', 'https://relay.pluginthematrix.io/some/path?x=1'])
    assert.equal(sent[1].method, 'GET')
    assert.equal(sent[1].headers.get('upgrade'), 'websocket')
    assert.equal(sent[1].headers.get('sec-websocket-key'), 'dGhlIHNhbXBsZSBub25jZQ==')
    // A request that is not an upgrade is answered here, as before.
    sent.length = 0
    assert.equal(await (await worker.fetch(page(`${APEX}/`), env)).text(), 'host card')
    assert.equal((await worker.fetch(new Request(`${APEX}/${INDEXES}/${pubkey}`), env)).status, 200)
    // An upgrade on a name under the zone is not the front door's.
    await worker.fetch(upgrade('https://revolucion.pluginthematrix.com/'), env)
    assert.deepEqual(toRelay(), [], 'only an upgrade at the apex reaches the relay')
    // No relay in the binding: no passthrough — the apex answers as it always did.
    const plain = await fixture(undefined, FRONT_DOOR_ZONE)
    plain.env.HOST_DOOR_ORIGIN = 'https://door.example'
    assert.equal(await (await worker.fetch(upgrade(`${APEX}/`), plain.env)).text(), 'host card')
    // A relay on a binding that is not a front door is never used.
    const site = await fixture(undefined, { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], relay: 'relay.pluginthematrix.io' } })
    assert.equal(await (await worker.fetch(upgrade(`${APEX}/`), site.env)).text(), 'visitor engine')
    assert.deepEqual(toRelay(), [])
  } finally { globalThis.fetch = realFetch }
})

// ── the farm: read-through for bare signatures ──────────────────────────────
// A zone's binding names other hosts that hold the same heap. A bare signature
// this bucket lacks is read from them in order, believed only when it hashes
// to its name, and kept here. Only the hostnames count, and never the zone
// itself.

const FARMED = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'],
  farm: ['pluginthematrix.com', 'relay.pluginthematrix.io', 'https://not-a-host.example/', 'second.example'] } }

/** Runs `run` with the farm stubbed: `answer(url)` replies to each read (a
 *  404 when it gives nothing), and every URL asked is recorded. */
async function withFarm(answer, run) {
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input) => {
    const url = String(input instanceof Request ? input.url : input)
    asked.push(url)
    return answer(url) ?? new Response('missing', { status: 404 })
  }
  try { await run(asked) } finally { globalThis.fetch = realFetch }
}

test('a bare signature this bucket lacks is read from the farm in order, verified, served and kept', async () => {
  const text = 'a picture only the machine holds'
  const sig = await sha256(text)
  const { env } = await fixture(undefined, FARMED)
  await withFarm((url) => url === `https://second.example/${sig}` ? new Response(text) : null, async (asked) => {
    const res = await worker.fetch(new Request(`${APEX}/${sig}`), env)
    assert.equal(res.status, 200)
    assert.equal(await res.text(), text)
    assert.deepEqual(asked, [`https://relay.pluginthematrix.io/${sig}`, `https://second.example/${sig}`])
    assert.deepEqual(env.CONTENT.held.get(sig), utf8(text))
    // The next read is local.
    asked.length = 0
    assert.equal(await (await worker.fetch(new Request(`${APEX}/${sig}`), env)).text(), text)
    assert.deepEqual(asked, [])
  })
  // A module a door of the zone imports from /content/ reads through the same way.
  const module = 'export const kept = 1'
  const moduleSig = await sha256(module)
  const door = await fixture(undefined, FARMED)
  visitorAssets(door.env, [])
  await withFarm((url) => url === `https://relay.pluginthematrix.io/${moduleSig}` ? new Response(module) : null, async () => {
    const res = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/content/${moduleSig}`), door.env)
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-type'), 'text/javascript; charset=utf-8')
    assert.equal(await res.text(), module)
    assert.ok(door.env.CONTENT.held.has(moduleSig))
  })
})

test('bytes from the farm that do not hash to the name are the same 404, and nothing is kept', async () => {
  const sig = await sha256('the real bytes')
  const { env } = await fixture(undefined, FARMED)
  await withFarm((url) => {
    if (url.startsWith('https://relay.')) throw new TypeError('fetch failed')
    // A host that answers a miss with its page, as hypercomb.com does.
    return new Response('<!doctype html><title>spa</title>', { headers: { 'content-type': 'text/html' } })
  }, async (asked) => {
    const res = await worker.fetch(new Request(`${APEX}/${sig}`), env)
    assert.equal(res.status, 404)
    assert.equal(await res.text(), 'sig not held\n')
    assert.deepEqual(asked, [`https://relay.pluginthematrix.io/${sig}`, `https://second.example/${sig}`])
    assert.ok(!env.CONTENT.held.has(sig))
  })
})

test('with no farm in the binding, a miss is the 404 it always was, and nothing is asked', async () => {
  const sig = await sha256('held only on the farm')
  const { env } = await fixture()
  await withFarm(() => new Response('held only on the farm'), async (asked) => {
    const res = await worker.fetch(new Request(`${APEX}/${sig}`), env)
    assert.equal(res.status, 404)
    assert.equal(await res.text(), 'sig not held\n')
    assert.deepEqual(asked, [])
  })
})

test('only a bare signature is read through — never a named file, an alias, a pool, an index or a listing', async () => {
  const sig = await sha256('held only on the farm')
  const { env } = await fixture(undefined, FARMED)
  await withFarm(() => new Response('held only on the farm'), async (asked) => {
    for (const path of [`/${sig}/picture.png`, `/@resource/${sig}`, `/${sig}/`, `/${sig}/00000000`, `/${sig}/${'d'.repeat(64)}`,
      `/content/${sig}/`, `/content/${sig}/00000000`, `/${INDEXES}/${'c'.repeat(64)}`, `/hive/${'c'.repeat(64)}`]) {
      await worker.fetch(new Request(`${APEX}${path}`), env)
    }
    assert.deepEqual(asked, [])
    assert.ok(!env.CONTENT.held.has(sig))
  })
})

// The Workers runtime's FixedLengthStream, as far as a put needs it: the bytes
// pass through, and a stream of any other length errors.
globalThis.FixedLengthStream ??= class FixedLengthStream extends TransformStream {
  constructor(length) {
    let seen = 0
    super({
      transform(chunk, controller) {
        seen += chunk.byteLength
        if (seen > length) controller.error(new TypeError('longer than its declared length'))
        else controller.enqueue(chunk)
      },
      flush(controller) { if (seen !== length) controller.error(new TypeError('shorter than its declared length')) },
    })
  }
}

const sized = (body) => new Response(body, { headers: { 'content-length': String(utf8(body).byteLength) } })

test('a farm reply that declares its length streams into the bucket, which refuses bytes that are not the name', async () => {
  const text = 'a bundle the machine holds'
  const sig = await sha256(text)
  const { env } = await fixture(undefined, FARMED)
  await withFarm((url) => url.startsWith('https://relay.') ? sized('a different bundle') : sized(text), async (asked) => {
    const res = await worker.fetch(new Request(`${APEX}/${sig}`), env)
    assert.equal(res.status, 200)
    assert.equal(await res.text(), text)
    assert.deepEqual(asked, [`https://relay.pluginthematrix.io/${sig}`, `https://second.example/${sig}`])
    assert.deepEqual(env.CONTENT.held.get(sig), utf8(text))
  })
  // A length past the cap is never read at all.
  const huge = await sha256('too big to take')
  let pulled = 0
  const endless = () => new ReadableStream({ pull: (controller) => {
    if (++pulled > 8) controller.close()
    else controller.enqueue(utf8('x'))
  } }, { highWaterMark: 0 })
  await withFarm(() => new Response(endless(), { headers: { 'content-length': String(26_214_401) } }), async () => {
    assert.equal((await worker.fetch(new Request(`${APEX}/${huge}`), env)).status, 404)
    assert.ok(!env.CONTENT.held.has(huge))
    assert.equal(pulled, 0)
  })
})

test('misses of one signature at once each read the farm — no request joins another\'s read — one deadline covers each walk, and a miss is kept a minute', async () => {
  const sig = await sha256('asked by two at once')
  const { env } = await fixture(undefined, FARMED)
  const signals = []
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const realFetch = globalThis.fetch
  const asked = []
  globalThis.fetch = async (input, init) => {
    asked.push(String(input))
    signals.push(init?.signal)
    await gate
    return new Response('missing', { status: 404 })
  }
  try {
    const both = Promise.all([worker.fetch(new Request(`${APEX}/${sig}`), env), worker.fetch(new Request(`${APEX}/${sig}`), env)])
    await new Promise((resolve) => setTimeout(resolve, 20))
    release()
    assert.deepEqual((await both).map((r) => r.status), [404, 404])
    // A read in flight dies with the request that started it, so each request
    // walks the farm itself.
    assert.deepEqual(asked, [`https://relay.pluginthematrix.io/${sig}`, `https://relay.pluginthematrix.io/${sig}`,
      `https://second.example/${sig}`, `https://second.example/${sig}`], 'a read each')
    assert.ok(signals[0] instanceof AbortSignal && signals[0] !== signals[1], 'a deadline each')
    assert.ok(signals[0] === signals[2] && signals[1] === signals[3], 'one deadline for each whole walk')
    // Every host missed: the next read asks nobody.
    asked.length = 0
    assert.equal((await worker.fetch(new Request(`${APEX}/${sig}`), env)).status, 404)
    assert.deepEqual(asked, [])
  } finally { globalThis.fetch = realFetch }
})

// ── a card-door origin stays one ────────────────────────────────────────────
// Once an app address has served its card with its powers on, nothing else
// ever runs there: a gone entrance — or another key that wins the address —
// keeps the last page sealed, and an index that cannot be read runs nothing.
// Releasing the address is the operator's act.

const RUNNABLE_RE = /^\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml)\b/i
const cardPolicy = (csp) => /^(?:sandbox allow-scripts; )?script-src (?:'sha256-[^']+' )*blob:; connect-src 'self'/.test(csp || '')
const scriptFree = (csp) => /(?:^|;)\s*sandbox(?![^;]*allow-scripts)/.test(csp || '')

/** An app address that has served its card once, as `entranceEnv` builds it. */
async function servedCard(entrance = { powers: ALL_POWERS }, options) {
  const made = await entranceEnv(entrance, options)
  await withoutCard(async () => {
    assert.equal(await bodyHash(await worker.fetch(phone(`${CARD}/`), made.env)), made.H)
  })
  assert.equal(made.env.HIVES.kv.get(CARD_LAST), `${made.H} ${pubkey}`, 'the address remembers the page it served, and whose it was')
  return made
}

/** The zone's primary signs a newer index, through the zone root. */
async function resign(env, roots, extra, createdAt) {
  const res = await putIndexAt(env, 'pluginthematrix.com', await signedIndex(roots, createdAt, {}, undefined, extra))
  assert.equal(res.status, 200)
}

const sandboxedCard = async (res, H, why) => {
  assert.equal(res.status, 200, why)
  assert.equal(await bodyHash(res), H, why)
  assert.match(res.headers.get('content-security-policy'), /^sandbox allow-scripts; script-src /, why)
  assert.equal(res.headers.get('permissions-policy'), NO_DEVICES, why)
  assert.equal(res.headers.get('cache-control'), 'no-store, private, no-transform', why)
}

test('nothing but the card runs on a card-door origin — every path, every device, powers on or off', async () => {
  const unheld = 'f'.repeat(64)
  const pool = 'e'.repeat(64)
  const shapes = [
    ['powers on, at a label', async () => entranceEnv({ powers: ALL_POWERS })],
    ['powers on, at an own address', async () => entranceEnv({ powers: ALL_POWERS }, { via: 'address' })],
    ['powers off', async () => entranceEnv({ powers: ['keep'] })],
    ['a forgotten entrance', async () => {
      const made = await servedCard()
      await resign(made.env, made.roots, {}, 1_800_000_010)
      return made
    }],
    ['an unpublished address', async () => {
      const made = await servedCard(undefined, { via: 'address' })
      await resign(made.env, { camelflage: head }, {}, 1_800_000_010)
      return made
    }],
  ]
  const paths = ['/', '/index.html', '/main.js', '/x/y', '/hosts', '/@hypercomb', '/trials.json', '/publications.json',
    `/${TRIALS}`, `/${PUBLICATIONS}`, `/@resource/${unheld}`, `/${unheld}`, `/${unheld}/x`, `/${unheld}/chrome.css`,
    `/${unheld}/page.html`, `/content/${unheld}`, '/content/page.html', `/content/${pool}/`, '/content/', '/favicon.ico',
    '/favicon.svg', `/${INDEXES}/${pubkey}`, `/${await sha256Hex(CARD_HOST)}/`, '/.well-known/nostr.json',
    '/grant', '/claim/x', '/nothing.html', '/?entrance=other']
  for (const [shape, make] of shapes) {
    const { env, H } = await make()
    env.ROOT_PATHS = '1'
    env.ASSETS = {
      fetch: async (request) => {
        const { pathname } = new URL(request.url)
        if (pathname === '/favicon.ico') return new Response('mark', { headers: { 'content-type': 'image/x-icon' } })
        if (pathname === '/favicon.svg') return new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'content-type': 'image/svg+xml' } })
        if (pathname === '/content/page.html' || pathname === '/' || pathname === '/index.html') {
          return new Response(VISITOR_HTML, { headers: { 'content-type': 'text/html' } })
        }
        return new Response('missing', { status: 404 })
      },
    }
    await withoutCard(async () => {
      for (const path of paths) {
        for (const [name, device] of DEVICES) {
          const res = await worker.fetch(device(`${CARD}${path}`), env)
          const type = res.headers.get('content-type')
          const body = new Uint8Array(await res.arrayBuffer())
          if (!body.byteLength || (type && !RUNNABLE_RE.test(type))) continue
          const csp = res.headers.get('content-security-policy')
          const isCard = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', body))) === H && cardPolicy(csp)
          assert.ok(isCard || scriptFree(csp), `${shape} ${name} ${path}: ${res.status} ${type} ${csp}`)
        }
      }
      // The marks still answer as pictures, sandboxed should one be opened as a page.
      const mark = await worker.fetch(phone(`${CARD}/favicon.svg`), env)
      assert.deepEqual([mark.status, mark.headers.get('content-type'), mark.headers.get('content-security-policy')],
        [200, 'image/svg+xml', 'sandbox'], shape)
    })
  }
})

test('a gone entrance keeps the last page, sealed — withdrawn, contested, unpublished or doors edited — until the operator releases it', async () => {
  const both = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'],
    publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] } }
  const roots = { 'jaime-weise': 'b'.repeat(64), camelflage: head }
  const address = { addresses: { [CARD_HOST]: 'jaime-weise' } }
  const gone = [
    ['a withdrawn entrance', (env) => resign(env, roots, address, 1_800_000_010)],
    ['an unpublished lineage', (env) => resign(env, { camelflage: head }, address, 1_800_000_010)],
    ['a withdrawn address', (env) => resign(env, roots, {}, 1_800_000_010)],
    ['doors that leave the zone out', (env, H) => resign(env, roots, { ...address, doors: { 'jaime-weise': ['other.example'] },
      entrances: { [CARD_HOST]: { page: H, powers: ALL_POWERS } } }, 1_800_000_010)],
    // A CONTESTED ADDRESS binds nobody, so the label answers: its publisher
    // still signs the entrance, but no place named `business-card` is open.
    ['a contested address', async (env) => {
      const theirs = await indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] },
        addresses: { [CARD_HOST]: 'mine' } })
      assert.equal((await putIndexAt(env, 'pluginthematrix.com', theirs, assessorKey)).status, 201)
    }],
  ]
  for (const [why, go] of gone) {
    const { env, H } = await servedCard(undefined, { bindings: both, via: 'address' })
    await go(env, H)
    await withoutCard(async () => {
      for (const [device, request] of DEVICES) await sandboxedCard(await worker.fetch(request(`${CARD}/`), env), H, `${why} ${device}`)
      const moved = await worker.fetch(phone(`${CARD}/work/anything`), env)
      assert.deepEqual([moved.status, moved.headers.get('location')], [404, null], why)
    })
    assert.deepEqual(env.HIVES.writes, [CARD_LAST], `${why}: written once, when it changed`)
    // RELEASING THE ADDRESS IS THE OPERATOR'S ACT: the key deleted, the address is a site again.
    env.HIVES.kv.delete(CARD_LAST)
    rememberingKv(env, env.HIVES.kv)
    await withoutCard(async () => {
      const released = await worker.fetch(phone(`${CARD}/`), env)
      assert.notEqual(await bodyHash(released), H, `${why}: released`)
    })
  }
})

test('another key that wins a remembered address gets the remembered page, sealed — never its own', async () => {
  const both = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'],
    publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] } }
  const { env, H } = await servedCard(undefined, { bindings: both, via: 'address' })
  // Jaime gives the address up; the other key takes it, and turns its own page on there.
  const H2 = await sha256('their own card')
  env.CONTENT.held.set(H2, utf8('their own card'))
  await resign(env, { camelflage: head }, {}, 1_800_000_010)
  const theirs = await indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] },
    addresses: { [CARD_HOST]: 'mine' }, entrances: { [CARD_HOST]: { page: H2, powers: ALL_POWERS } } })
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', theirs, assessorKey)).status, 201)
  await withoutCard(async () => {
    for (const [device, request] of DEVICES) await sandboxedCard(await worker.fetch(request(`${CARD}/`), env), H, device)
  })
  assert.deepEqual(env.HIVES.writes, [CARD_LAST], 'the remembered page and key stand')
  assert.equal(env.HIVES.kv.get(CARD_LAST), `${H} ${pubkey}`)
  // The same key that served it turns a newer page on: that is an update, not a takeover.
  const update = await servedCard()
  const H3 = await sha256('a newer card')
  update.env.CONTENT.held.set(H3, utf8('a newer card'))
  await resign(update.env, update.roots, { entrances: { [CARD_HOST]: { page: H3, powers: ALL_POWERS } } }, 1_800_000_010)
  await withoutCard(async () => {
    const res = await worker.fetch(desk(`${CARD}/`), update.env)
    assert.equal(await bodyHash(res.clone()), H3)
    assert.match(res.headers.get('content-security-policy'), /^script-src /)
  })
  assert.equal(update.env.HIVES.kv.get(CARD_LAST), `${H3} ${pubkey}`)
  // A remembered value that does not parse is no value at all.
  for (const bad of [H, `${H} ${pubkey} more`, `${H} not-a-key`, 'garbage']) {
    const fresh = await entranceEnv(null)
    fresh.env.HIVES.kv.set(CARD_LAST, bad)
    await withoutCard(async () => {
      assert.equal(carriedDoor(await pageAt(`${CARD}/`, fresh.env)).lineage, 'business-card', bad)
    })
  }
})

test('powers run only on a kept memory: a write that fails serves the page sealed, and nothing opens later', async () => {
  const { env, H, roots } = await entranceEnv({ powers: ALL_POWERS })
  // The store refuses the write, as it does once the day's writes are spent.
  const { put } = env.HIVES
  let refused = 0
  env.HIVES.put = async (key, value) => {
    if (key.startsWith('entrance-last:')) { refused++; throw new Error('KV put() limit exceeded for the day.') }
    return put(key, value)
  }
  await withoutCard(async () => {
    for (const [device, request] of DEVICES) await sandboxedCard(await worker.fetch(request(`${CARD}/`), env), H, `unkept ${device}`)
  })
  assert.equal(refused, DEVICES.length, 'each serve asks the store again')
  assert.equal(env.HIVES.kv.has(CARD_LAST), false)
  // No powered page ever ran, so nothing was kept there: a withdrawn entrance
  // leaves the site it always was.
  await resign(env, roots, {}, 1_800_000_010)
  await withoutCard(async () => {
    assert.equal(carriedDoor(await pageAt(`${CARD}/`, env)).lineage, 'business-card')
  })
  // The store takes writes again: the memory is kept first, then the powers run.
  env.HIVES.put = put
  await resign(env, roots, { entrances: { [CARD_HOST]: { page: H, powers: ALL_POWERS } } }, 1_800_000_020)
  await withoutCard(async () => {
    const res = await worker.fetch(desk(`${CARD}/`), env)
    assert.equal(await bodyHash(res.clone()), H)
    assert.match(res.headers.get('content-security-policy'), /^script-src /)
    assert.equal(res.headers.get('permissions-policy'), 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
  })
  assert.equal(env.HIVES.kv.get(CARD_LAST), `${H} ${pubkey}`)
  // No store to keep it in at all: sealed.
  const bare = await entranceEnv({ powers: ALL_POWERS })
  delete bare.env.HIVES.put
  await withoutCard(async () => {
    await sandboxedCard(await worker.fetch(desk(`${CARD}/`), bare.env), bare.H, 'no store')
  })
})

test('a null this isolate held from before never lets another key write over an address\'s memory', async () => {
  const both = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'],
    publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] } }
  const { env, H } = await entranceEnv(null, { bindings: both, via: 'address' })
  // This isolate asks once, while nothing has been served there …
  await withoutCard(async () => {
    assert.equal(carriedDoor(await pageAt(`${CARD}/`, env)).lineage, 'jaime-weise')
  })
  // … then, at another location, Jaime's card is served and remembered.
  env.HIVES.kv.set(CARD_LAST, `${H} ${pubkey}`)
  // Jaime gives the address up; the other key takes it and turns its own page on.
  const H2 = await sha256('their own card')
  env.CONTENT.held.set(H2, utf8('their own card'))
  await resign(env, { camelflage: head }, {}, 1_800_000_010)
  const theirs = await indexWith(assessorKey, { roots: { mine: head }, doors: { mine: ['pluginthematrix.com'] },
    addresses: { [CARD_HOST]: 'mine' }, entrances: { [CARD_HOST]: { page: H2, powers: ALL_POWERS } } })
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', theirs, assessorKey)).status, 201)
  // Before any power runs the store itself is asked: Jaime's page, sealed.
  await withoutCard(async () => {
    for (const [device, request] of DEVICES) await sandboxedCard(await worker.fetch(request(`${CARD}/`), env), H, device)
  })
  assert.equal(env.HIVES.kv.get(CARD_LAST), `${H} ${pubkey}`, 'never written over')
  assert.deepEqual(env.HIVES.writes, [])
})

test('an address rebound as a front door or a zone of its own keeps what it served, sealed, until the operator releases it', async () => {
  const card = { title: 'Card', lineage: 'business-card', publishers: [{ pubkey, label: 'Jaime', primary: true }] }
  const rebinds = [
    ['a front door under the zone', { SITE_BINDINGS: JSON.stringify({ ...FRONT_DOOR_ZONE, [CARD_HOST]: { ...card, frontDoor: true } }) }],
    ['an operated zone of its own', { SITE_OPERATORS: JSON.stringify({ [CARD_HOST]: pubkey }) }],
    ['a zone record that leaves the apex out', { SITE_BINDINGS: JSON.stringify({ [CARD_HOST]: card }),
      SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubkey }) }],
  ]
  for (const [why, changes] of rebinds) {
    const { env, H } = await servedCard()
    const rebound = { ...env, ...changes }
    rememberingKv(rebound, env.HIVES.kv)
    await withCard(async () => {
      for (const [device, request] of DEVICES) await sandboxedCard(await worker.fetch(request(`${CARD}/`), rebound), H, `${why} ${device}`)
      for (const path of ['/work/anything', '/index.html', '/hosts']) {
        assert.equal((await worker.fetch(desk(`${CARD}${path}`), rebound)).status, 404, `${why} ${path}`)
      }
    })
    assert.ok(rebound.HIVES.reads.includes(CARD_LAST), `${why}: its memory is read`)
    assert.ok(!rebound.HIVES.reads.includes('entrance-last:pluginthematrix.com'), `${why}: the root is never asked`)
    // The store is down: nothing runs.
    const blind = { ...rebound }
    kvDown(blind)
    await withCard(async () => {
      const res = await worker.fetch(desk(`${CARD}/`), blind)
      assert.equal(res.status, 503, `${why}: KV down`)
      assert.doesNotMatch(await res.text(), /<script/i)
    })
    // RELEASING THE ADDRESS IS THE OPERATOR'S ACT.
    env.HIVES.kv.delete(CARD_LAST)
    rememberingKv(rebound, env.HIVES.kv)
    await withCard(async () => {
      assert.notEqual(await bodyHash(await worker.fetch(desk(`${CARD}/`), rebound)), H, `${why}: released`)
    })
  }
})

test('an index read that fails runs nothing on an address that served its card, and the failure is never kept', async () => {
  for (const [why, via] of VIAS) {
    const { env, H } = await servedCard(undefined, { via })
    const intact = env.CONTENT
    let failures = 0
    env.CONTENT = { ...intact, get: async (key) => {
      if (key.startsWith(INDEXES)) { failures++; throw new Error('the bucket is down') }
      return intact.get(key)
    } }
    await withoutCard(async () => {
      for (const request of [phone(`${CARD}/`), desk(`${CARD}/`), phone(`${CARD}/work/anything`)]) {
        const res = await worker.fetch(request, env)
        assert.equal(res.status, 503, why)
        assert.match(res.headers.get('content-security-policy'), /^sandbox; default-src 'none'/)
        assert.equal(res.headers.get('cache-control'), 'no-store, private, no-transform')
        assert.doesNotMatch(await res.text(), /<script/i)
      }
      assert.ok(failures >= 3, 'each request asks again: an unreadable answer is never held')
      // Machine paths still answer, and a miss there is the heap's.
      assert.equal(await bodyHash(await worker.fetch(phone(`${CARD}/${H}`), env)), H)
      assert.equal((await worker.fetch(phone(`${CARD}/@resource/${'f'.repeat(64)}`), env)).status, 404)
    })
    // Readable again: the powered card is back.
    env.CONTENT = intact
    rememberingKv(env, env.HIVES.kv)
    await withoutCard(async () => {
      const res = await worker.fetch(phone(`${CARD}/`), env)
      assert.equal(await bodyHash(res), H)
      assert.match(res.headers.get('content-security-policy'), /^script-src /)
    })
  }
  // Another publisher of the zone cannot be read: it may hold the address, so
  // whose address this is is unknown, and nothing runs.
  const both = { ...FRONT_DOOR_ZONE, 'pluginthematrix.com': { ...FRONT_DOOR_ZONE['pluginthematrix.com'],
    publishers: [{ pubkey, label: 'Jaime', primary: true }, { pubkey: assessor, label: 'Other' }] } }
  const shared = await servedCard(undefined, { bindings: both, via: 'address' })
  const whole = shared.env.CONTENT
  shared.env.CONTENT = { ...whole, get: async (key) => {
    if (key === `${INDEXES}/${assessor}`) throw new Error('the bucket is down')
    return whole.get(key)
  } }
  await withoutCard(async () => {
    assert.equal((await worker.fetch(phone(`${CARD}/`), shared.env)).status, 503)
  })
  // The store that remembers the page cannot be read: nothing runs either.
  const blind = await servedCard()
  await resign(blind.env, blind.roots, {}, 1_800_000_010)
  kvDown(blind.env)
  await withoutCard(async () => {
    assert.equal((await worker.fetch(phone(`${CARD}/`), blind.env)).status, 503)
  })
})

test('the root never asks what it served, and stays the front door when the store is down', async () => {
  const failing = (env) => {
    const intact = env.CONTENT
    const seen = { failures: 0 }
    env.CONTENT = { ...intact, get: async (key) => {
      if (key.startsWith(INDEXES)) { seen.failures++; throw new Error('the bucket is down') }
      return intact.get(key)
    } }
    return seen
  }
  // A root that opens on a creation (signing an entrance for itself, which is
  // never honoured), and one that opens on nothing.
  const opened = async () => entranceEnv({ powers: ALL_POWERS }, { host: 'pluginthematrix.com',
    roots: { 'pointblanksolutions-ca': 'b'.repeat(64) }, extra: { addresses: { 'pluginthematrix.com': 'pointblanksolutions-ca' } } })
  const plain = async () => {
    const { env } = await fixture(undefined, FRONT_DOOR_ZONE)
    env.HOST_DOOR_ORIGIN = 'https://door.example'
    rememberingKv(env)
    return { env }
  }
  await withCard(async () => {
    for (const [why, make, answer] of [['a root opened on a creation', opened, 'pointblanksolutions-ca'], ['a plain root', plain, 'host card']]) {
      const read = async (env, path = '/') => {
        const body = await pageAt(`${APEX}${path}`, env)
        return body === 'host card' ? body : carriedDoor(body).lineage
      }
      // Readable: the front door, and the store is never asked.
      const { env } = await make()
      for (const [device, request] of DEVICES) {
        const res = await worker.fetch(request(`${APEX}/`), env)
        const body = await res.text()
        assert.equal(body === 'host card' ? body : carriedDoor(body).lineage, answer, `${why} ${device}`)
      }
      assert.deepEqual(env.HIVES.reads, [], `${why}: no entrance-last read`)
      // The store is down: the same front door, and it was never asked.
      const tried = kvDown(env)
      assert.equal(await read(env), answer, `${why}: KV down`)
      assert.deepEqual(tried, [], `${why}: KV down`)
      // The index cannot be read either: the host card, as a front door always was.
      const down = await make()
      const seen = failing(down.env)
      for (const request of [phone(`${APEX}/`), desk(`${APEX}/`)]) {
        const res = await worker.fetch(request, down.env)
        assert.equal(res.status, 200, `${why}: unread`)
        assert.equal(await res.text(), 'host card', `${why}: unread`)
      }
      assert.ok(seen.failures >= 2, 'each request asks again: an unreadable answer is never held')
      assert.equal(await pageAt(`${APEX}/@resource/${'f'.repeat(64)}`, down.env), 'host card', 'a miss there is the card\'s, as before')
      assert.deepEqual(down.env.HIVES.reads, [])
      assert.deepEqual(down.env.HIVES.writes, [])
    }
  })
})

test('a site host reads the store once a minute, writes nothing, and runs nothing while the store is down', async () => {
  for (const [why, via, lineage] of VIAS) {
    const { env } = await entranceEnv(null, { via })
    await withoutCard(async () => {
      for (let n = 0; n < 4; n++) assert.equal(carriedDoor(await pageAt(`${CARD}/`, env)).lineage, lineage, why)
    })
    assert.deepEqual(env.HIVES.reads, [CARD_LAST], why)
    assert.deepEqual(env.HIVES.writes, [], why)
    // The store is down: whether this address ever served a card is unknown,
    // so its pages run nothing — the accepted cost.
    const down = await entranceEnv(null, { via })
    kvDown(down.env)
    await withoutCard(async () => {
      for (const path of ['/', '/work/anything']) {
        const res = await worker.fetch(desk(`${CARD}${path}`), down.env)
        assert.equal(res.status, 503, `${why} ${path}`)
        assert.match(res.headers.get('content-security-policy'), /^sandbox; default-src 'none'/)
        assert.doesNotMatch(await res.text(), /<script/i)
      }
    })
  }
  // A plain site under a zone pays the same read, and nothing more.
  const { env } = await fixture()
  const kv = rememberingKv(env)
  for (let n = 0; n < 3; n++) assert.equal(await pageAt('https://revolucion.pluginthematrix.com/', env), 'visitor engine')
  assert.deepEqual(kv.reads, ['entrance-last:revolucion.pluginthematrix.com'])
  assert.deepEqual(kv.writes, [])
})

// ── an origin host (jwize 2026-10-07: "route the apex through the worker") ──
// hypercomb.com keeps its own site on its own origin (Azure, behind the zone's
// A record) and the worker becomes its write face: every write, the heap and
// the signed index, the machine JSON — and nothing else. Every other read goes
// to the origin exactly as it arrived.

const ORIGIN_ZONE = {
  ...ONE_ZONE,
  'hypercomb.com': {
    title: 'Hypercomb',
    lineage: 'hypercomb',
    publishers: [{ pubkey, label: 'Jaime', primary: true }],
    routed: false,
  },
}

async function originFixture(event) {
  const fixed = await fixture(event, ORIGIN_ZONE)
  fixed.env.ORIGIN_HOSTS = 'hypercomb.com'
  fixed.env.HOST_DOOR_ORIGIN = 'https://door.example'
  fixed.env.GRANTS = kvMap()
  return fixed
}

/** Run with every outbound fetch answered by `answer`, recording what was asked. */
async function withUpstream(answer, run) {
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url ?? input)
    asked.push({ url, method: input?.method ?? init?.method ?? 'GET', input })
    return answer(url)
  }
  try { return await run(asked) } finally { globalThis.fetch = realFetch }
}

const originPage = (url) => new Response(`origin ${new URL(url).pathname}`, { headers: { 'content-type': 'text/html' } })

test('an origin host keeps its pages: every read the worker does not own goes to the origin unchanged', async () => {
  const { env, assetRequests } = await originFixture()
  const packages = await sha256Hex('host:packages')
  const sig = 'e'.repeat(64)
  const paths = ['/', '/index.html', '/hosts', '/pin', '/tour/', '/tour', '/downloads/',
    '/downloads/downloads/smart-autolinker.zip', '/downloads/assets/og.png', '/og.png', '/welcome.json',
    '/main.js', '/theme.css', '/fonts/inter.woff2', '/content/manifest.json', `/content/${sig}`,
    // The package pool is the origin's: the flat listing a fresh install asks
    // first, and the /content/ one it then finds the package in.
    `/${packages}/`, `/content/${packages}/`, `/content/${packages}/00000000`,
    '/a/deep/link?x=1']
  await withUpstream(originPage, async (asked) => {
    for (const path of paths) {
      for (const method of ['GET', 'HEAD']) {
        const request = new Request(`https://hypercomb.com${path}`, { method, headers: { accept: 'text/html' } })
        const res = await worker.fetch(request, env)
        assert.equal(res.status, 200, `${method} ${path}`)
        if (method === 'GET') assert.equal(await res.text(), `origin ${new URL(`https://hypercomb.com${path}`).pathname}`, path)
        assert.equal(asked.at(-1).input, request, `${method} ${path} goes to the origin as it arrived`)
      }
    }
    assert.deepEqual(asked.map(({ method, url }) => `${method} ${url}`),
      paths.flatMap((path) => [`GET https://hypercomb.com${path}`, `HEAD https://hypercomb.com${path}`]))
  })
  assert.deepEqual(assetRequests, [], 'the visitor engine is never the apex page')
})

test('an origin host is the zone root: writes, the index and the preflight stay on the worker', async () => {
  const { env } = await originFixture()
  const bytes = 'sixteen bytes!!!'
  const sig = await sha256Hex(bytes)
  const url = `https://hypercomb.com/${sig}`
  await withUpstream(originPage, async (asked) => {
    const preflight = await worker.fetch(new Request(url, { method: 'OPTIONS',
      headers: { origin: 'https://hypercomb.io', 'access-control-request-method': 'PUT' } }), env)
    assert.equal(preflight.status, 204)
    assert.match(preflight.headers.get('access-control-allow-methods'), /\bPUT\b/)
    assert.equal(preflight.headers.get('access-control-allow-origin'), '*')
    // A blob: unsigned is refused, signed is held and read back from the heap.
    const unsigned = await worker.fetch(new Request(url, { method: 'PUT', body: bytes }), env)
    assert.equal(unsigned.status, 401)
    assert.ok(!env.CONTENT.held.has(sig))
    const signed = await worker.fetch(new Request(url, { method: 'PUT',
      headers: { authorization: await nip98(url, 'PUT') }, body: bytes }), env)
    assert.equal(signed.status, 201)
    assert.equal(await (await worker.fetch(new Request(url), env)).text(), bytes)
    assert.equal((await worker.fetch(new Request(url, { method: 'HEAD' }), env)).status, 200)
    // The signed index, at its address and at the drain route, written and read back.
    const unsignedIndex = await worker.fetch(new Request(`https://hypercomb.com/${INDEXES}/${pubkey}`, { method: 'PUT',
      body: JSON.stringify(await signedIndex({ revolucion: head }, 1_800_000_001)) }), env)
    assert.equal(unsignedIndex.status, 401)
    assert.equal((await putIndexAt(env, 'hypercomb.com', await signedIndex({ revolucion: head }, 1_800_000_002))).status, 200)
    for (const path of [`/${INDEXES}/${pubkey}`, `/hive/${pubkey}`]) {
      const read = await worker.fetch(new Request(`https://hypercomb.com${path}`), env)
      assert.equal(read.status, 200, path)
      assert.equal((await read.json()).created_at, 1_800_000_002, path)
    }
    // The rest of the write face, and the machine JSON nobody else serves.
    assert.equal((await worker.fetch(new Request('https://hypercomb.com/forget', { method: 'POST' }), env)).status, 401)
    assert.equal((await worker.fetch(new Request('https://hypercomb.com/grant'), env)).status, 401)
    assert.equal((await worker.fetch(new Request('https://hypercomb.com/upload', { method: 'HEAD' }), env)).status, 400)
    assert.equal((await worker.fetch(new Request('https://hypercomb.com/upload', { method: 'PUT', body: bytes }), env)).status, 401)
    const names = await worker.fetch(new Request('https://hypercomb.com/.well-known/nostr.json'), env)
    const vouched = (await names.json()).names
    assert.deepEqual([vouched._, vouched.jaime], [pubkey, pubkey])
    for (const path of ['/publications.json', `/${PUBLICATIONS}`]) {
      const ledger = await worker.fetch(new Request(`https://hypercomb.com${path}`), env)
      assert.equal(ledger.status, 200, path)
      assert.ok(Array.isArray((await ledger.json()).sites), path)
    }
    assert.deepEqual(asked, [], 'no write and no machine read ever went to the origin')
  })
})

test('an origin host serves the heap first and hands only a bare miss to the origin, never its page', async () => {
  const { env } = await originFixture()
  const bytes = 'held in the heap'
  const held = await sha256Hex(bytes)
  env.CONTENT.held.set(held, new TextEncoder().encode(bytes))
  const pinned = 'b'.repeat(64)   // the card's own bootstrap file, on the origin alone
  const missing = 'c'.repeat(64)  // on neither — the origin's SPA answers its page
  const upstream = (url) => url.endsWith(`/${pinned}`)
    ? new Response('card bootstrap', { headers: { 'content-type': 'application/octet-stream' } })
    : originPage(url)
  await withUpstream(upstream, async (asked) => {
    assert.equal(await (await worker.fetch(new Request(`https://hypercomb.com/${held}`), env)).text(), bytes)
    assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${held}`, { method: 'HEAD' }), env)).status, 200)
    assert.deepEqual(asked, [], 'a held signature is the heap\'s')
    const bootstrap = await worker.fetch(new Request(`https://hypercomb.com/${pinned}`), env)
    assert.equal(bootstrap.status, 200)
    assert.equal(await bootstrap.text(), 'card bootstrap')
    assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${pinned}`, { method: 'HEAD' }), env)).status, 200)
    for (const method of ['GET', 'HEAD']) {
      const miss = await worker.fetch(new Request(`https://hypercomb.com/${missing}`, { method }), env)
      assert.equal(miss.status, 404, `${method}: the origin's page is not the bytes`)
    }
    // A named file and the read alias are the heap's alone.
    for (const path of [`/${missing}/picture.png`, `/@resource/${missing}`]) {
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com${path}`), env)).status, 404, path)
    }
    assert.deepEqual(asked.map(({ method, url }) => `${method} ${url}`), [
      `GET https://hypercomb.com/${pinned}`, `HEAD https://hypercomb.com/${pinned}`,
      `GET https://hypercomb.com/${missing}`, `HEAD https://hypercomb.com/${missing}`,
    ])
  })
})

// THE PROBE (2026-11-09): `?held` asks "do you hold this?" — a miss answers
// 204 with no body instead of a 404 the browser prints as a red error; a hit
// answers exactly as without it; without the flag nothing changes.
test('a held probe answers a miss with 204 and a hit as before, on an origin host and on a plain one', async () => {
  const { env } = await originFixture()
  const bytes = 'held for the probe'
  const held = await sha256Hex(bytes)
  env.CONTENT.held.set(held, new TextEncoder().encode(bytes))
  const missing = 'd'.repeat(64)
  await withUpstream(originPage, async () => {
    for (const method of ['GET', 'HEAD']) {
      const miss = await worker.fetch(new Request(`https://hypercomb.com/${missing}?held`, { method }), env)
      assert.equal(miss.status, 204, `${method}: a miss is a quiet answer`)
      assert.equal(miss.headers.get('cache-control'), 'no-store')
      assert.equal(miss.headers.get('access-control-allow-origin'), '*')
      assert.equal(miss.headers.get('x-reason'), 'not held')
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${missing}`, { method }), env)).status, 404, `${method}: unflagged stays 404`)
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${held}?held`, { method }), env)).status, 200, `${method}: a hit is a hit`)
    }
    assert.equal(await (await worker.fetch(new Request(`https://hypercomb.com/${held}?held`), env)).text(), bytes)
  })
  const plain = await fixture()
  const quiet = await worker.fetch(new Request(`https://content.pluginthematrix.com/${missing}?held`, { method: 'HEAD' }), plain.env)
  assert.equal(quiet.status, 204)
  assert.equal((await worker.fetch(new Request(`https://content.pluginthematrix.com/${missing}`, { method: 'HEAD' }), plain.env)).status, 404)
})

test('a held probe of a signed index a key never put here answers 204, and an index that is here answers as before', async () => {
  const env = { SITE_BINDINGS: '{}', HIVES: kvMap(new Map([[assessor, JSON.stringify(await indexBy(assessorKey, { 'try-fresh-rooms': head }))]])) }
  const nobody = 'e'.repeat(64)
  const quiet = await worker.fetch(new Request(`https://content.hypercomb.com/${INDEXES}/${nobody}?held`), env)
  assert.equal(quiet.status, 204)
  assert.equal(quiet.headers.get('access-control-allow-origin'), '*')
  assert.equal((await worker.fetch(new Request(`https://content.hypercomb.com/${INDEXES}/${nobody}`), env)).status, 404)
  const held = await worker.fetch(new Request(`https://content.hypercomb.com/${INDEXES}/${assessor}?held`), env)
  assert.equal(held.status, 200)
  assert.equal((await held.json()).pubkey, assessor)
})

// A POOL AT ITS ADDRESS (2026-11-13). The origin's site answers a path it does
// not hold with its page, so every `/<pool>/` at the zone root read as "does
// not answer" — though the keys were in this heap, written by the index writes
// this same host takes. The worker now answers a pool here as on any door; the
// package pool alone stays the origin's (the test above), and the origin's
// page is never a listing.
test('an origin host answers a pool at its address from the heap, leaves an unlisted one to the origin, and never answers with its page', async () => {
  const { env } = await originFixture()
  const one = new TextEncoder().encode('1')
  const name = 'a'.repeat(64)
  const list = await sha256Hex(`list:${name}`)
  const pictures = await sha256Hex(`pictures:${name}`)
  // What an index write that names list:<name> and pictures:<name> leaves here.
  env.CONTENT.held.set(`${list}/${assessor}`, one)
  env.CONTENT.held.set(`${await sha256Hex('list:pools')}/${list}`, one)
  env.CONTENT.held.set(`${pictures}/${assessor}`, one)
  env.CONTENT.held.set(`${await sha256Hex('pictures:pools')}/${pictures}`, one)
  const nobody = await sha256Hex(`list:${'b'.repeat(64)}`)
  const theirs = 'c'.repeat(64)   // a listing the origin serves itself
  const upstream = (url) => new URL(url).pathname === `/${theirs}/`
    ? new Response('00000000\n', { headers: { 'content-type': 'text/plain' } })
    : originPage(url)
  await withUpstream(upstream, async (asked) => {
    for (const pool of [list, pictures]) {
      for (const query of ['', '?held']) {
        const listing = await worker.fetch(new Request(`https://hypercomb.com/${pool}/${query}`), env)
        assert.equal(listing.status, 200, `${pool}${query}`)
        assert.match(listing.headers.get('content-type'), /^text\/plain/)
        assert.equal(listing.headers.get('cache-control'), 'no-store')
        assert.equal(listing.headers.get('access-control-allow-origin'), '*')
        assert.equal(await listing.text(), `${assessor}\n`)
      }
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${pool}/`, { method: 'HEAD' }), env)).status, 200)
    }
    // A floor pool with nothing in it is an empty listing, as on every door.
    const floor = await worker.fetch(new Request(`https://hypercomb.com/${await sha256Hex('community:hosts')}/`), env)
    assert.equal(floor.status, 200)
    assert.equal(await floor.text(), '')
    assert.deepEqual(asked, [], 'a pool the worker lists never reaches the origin')

    // No pool here: the origin is asked, and its page is not a listing.
    const quiet = await worker.fetch(new Request(`https://hypercomb.com/${nobody}/?held`), env)
    assert.equal(quiet.status, 204)
    assert.equal(quiet.headers.get('x-reason'), 'no pool at this address')
    const loud = await worker.fetch(new Request(`https://hypercomb.com/${nobody}/`), env)
    assert.equal(loud.status, 404)
    assert.doesNotMatch(await loud.text(), /origin/)
    // The name's own pool (the molecule) is never listed here either.
    assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${name}/`), env)).status, 404)

    // A listing the origin holds itself is still the origin's.
    const own = await worker.fetch(new Request(`https://hypercomb.com/${theirs}/`), env)
    assert.equal(own.status, 200)
    assert.equal(await own.text(), '00000000\n')
    assert.deepEqual(asked.map(({ url }) => new URL(url).pathname), [`/${nobody}/`, `/${nobody}/`, `/${name}/`, `/${theirs}/`])
  })
})

// THE OFFERING POOL AT THE ZONE ROOT (jwize 2026-11-13: "hypercomb.com has no
// community items yet. I need to show the published items when I reference").
// The offering pool is a projection of signed doors, never stored keys, so the
// heap's listing of its address is empty — and the zone root, the one host a
// hive asks when it references the domain, said it published nothing while
// every door under it listed itself.
test('an origin host lists what is published under it at the offering pool, as every door does', async () => {
  const { env } = await originFixture()
  const pool = await sha256Hex('host:offerings')
  await withUpstream(originPage, async (asked) => {
    const listing = await worker.fetch(new Request(`https://hypercomb.com/${pool}/`), env)
    assert.equal(listing.status, 200)
    assert.match(listing.headers.get('content-type'), /^text\/plain/)
    assert.equal(listing.headers.get('cache-control'), 'no-store')
    assert.equal(listing.headers.get('access-control-allow-origin'), '*')
    const names = (await listing.text()).trim().split('\n')
    const offers = await Promise.all(names.map(async (name) => {
      const member = await worker.fetch(new Request(`https://hypercomb.com/${pool}/${name}`), env)
      assert.equal(member.status, 200, name)
      const bytes = await member.text()
      assert.equal(await sha256Hex(bytes), name, 'a member is named by its own bytes')
      return JSON.parse(bytes)
    }))
    assert.deepEqual(offers.map((offer) => `${offer.lineage} ${offer.route}`).sort(), [
      'pluginthematrix https://pluginthematrix.hypercomb.com/',
      'revolucion https://revolucion.hypercomb.com/',
    ])
    for (const offer of offers) {
      assert.equal(offer.kind, 'host:offering')
      assert.equal(offer.pubkey, pubkey)
      assert.equal(offer.location, await sha256Hex(new URL(offer.route).hostname))
    }
    // The same members a door under the zone lists for itself.
    const atDoor = await worker.fetch(new Request(`https://revolucion.hypercomb.com/${pool}/`), env)
    assert.equal(atDoor.status, 200)
    assert.ok(names.includes((await atDoor.text()).trim()))
    assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${pool}/`, { method: 'HEAD' }), env)).status, 200)
    assert.deepEqual(asked, [], 'the offering pool never reaches the origin')
  })
})

test('an origin host that opens nothing has no offering pool, and its page is never one', async () => {
  // Signed before doors existed: on a domain that opens only explicit doors, nothing is open.
  const { env } = await originFixture(await signedIndex({ pluginthematrix: head, revolucion: head }, 1_800_000_000, null))
  env.SITE_BINDINGS = JSON.stringify({ ...ORIGIN_ZONE, 'hypercomb.com': { ...ORIGIN_ZONE['hypercomb.com'], explicitDoors: true } })
  const pool = await sha256Hex('host:offerings')
  await withUpstream(originPage, async (asked) => {
    const listing = await worker.fetch(new Request(`https://hypercomb.com/${pool}/`), env)
    assert.equal(listing.status, 404)
    assert.doesNotMatch(await listing.text(), /origin/)
    assert.deepEqual(asked, [], 'an empty offering pool is the worker\'s answer too')
  })
})

// A DOOR THAT IS ITS PUBLISHER'S OWN ADDRESS opens on the branch the publisher
// signed there, at any depth — never on the lineage its label would spell. The
// offer used to name the label's lineage, whose head is another branch's, so a
// reader checking the door's marker against the signed index dropped the row:
// hyperdex.hypercomb.com and meetups.hypercomb.com were offered by nobody.
test('a door at its publisher\'s own address is offered as the branch it opens on', async () => {
  const nested = 'b'.repeat(64)
  const event = await signedIndex({ hypercomb: head, meetups: head, 'work/meetups': nested, agenda: head },
    1_800_000_000, undefined, undefined, { addresses: { 'meetups.hypercomb.com': 'work/meetups' } })
  const { env } = await originFixture(event)
  const pool = await sha256Hex('host:offerings')
  const offersAt = async (host) => {
    const listing = await worker.fetch(new Request(`https://${host}/${pool}/`), env)
    assert.equal(listing.status, 200, host)
    return Promise.all((await listing.text()).trim().split('\n').map(async (name) =>
      (await worker.fetch(new Request(`https://${host}/${pool}/${name}`), env)).json()))
  }
  await withUpstream(originPage, async (asked) => {
    const atRoot = await offersAt('hypercomb.com')
    assert.deepEqual(atRoot.map((offer) => `${offer.lineage} ${offer.route}`).sort(), [
      'agenda https://agenda.hypercomb.com/',
      'work/meetups https://meetups.hypercomb.com/',
    ])
    const meetups = atRoot.find((offer) => offer.route === 'https://meetups.hypercomb.com/')
    assert.equal(meetups.title, 'meetups')
    assert.equal(meetups.location, await sha256Hex('meetups.hypercomb.com'))
    // The door says the same of itself, and what it says is what it serves.
    assert.deepEqual(await offersAt('meetups.hypercomb.com'), [meetups])
    assert.equal((await doorMeta('https://meetups.hypercomb.com/', env)).status, 200)
    const location = await sha256Hex('meetups.hypercomb.com')
    const markers = (await (await worker.fetch(new Request(`https://meetups.hypercomb.com/content/${location}/`), env)).text()).trim().split('\n')
    const marker = await (await worker.fetch(new Request(`https://meetups.hypercomb.com/content/${location}/${markers.at(-1)}`), env)).json()
    assert.equal(marker.layer, nested, 'the door\'s newest marker is the head the offer\'s lineage signs')
    assert.deepEqual(asked, [])
  })
})

test('ORIGIN_HOSTS changes nothing on any other host, and only the deploy var makes an origin host', async () => {
  const packages = await sha256Hex('host:packages')
  const hosts = ['https://pluginthematrix.com', 'https://revolucion.pluginthematrix.com', 'https://susan.pluginthematrix.com',
    'https://content.pluginthematrix.com', 'https://susan.hypercomb.com', 'https://host.hypercomb.com', 'https://content.hypercomb.com']
  const paths = ['/', '/tour/', '/welcome.json', `/${'e'.repeat(64)}`, `/${packages}/`, '/content/manifest.json', '/.well-known/nostr.json']
  const frontDoorZone = { ...FRONT_DOOR_ZONE, 'hypercomb.com': ORIGIN_ZONE['hypercomb.com'] }
  for (const bindings of [ORIGIN_ZONE, frontDoorZone]) {
    const answers = async (originHosts) => {
      const { env, assetRequests } = await fixture(undefined, bindings)
      env.HOST_DOOR_ORIGIN = 'https://door.example'
      env.GRANTS = kvMap()
      if (originHosts) env.ORIGIN_HOSTS = originHosts
      return withUpstream((url) => new Response(`upstream ${url}`, { headers: { 'content-type': 'text/plain' } }), async (asked) => {
        const out = []
        for (const host of hosts) {
          for (const path of paths) {
            const res = await worker.fetch(page(host + path), env)
            out.push(`${res.status} GET ${host}${path} ${await res.text()}`)
          }
          const put = await worker.fetch(new Request(`${host}/${'e'.repeat(64)}`, { method: 'PUT', body: 'x' }), env)
          out.push(`${put.status} PUT ${host}`)
          const preflight = await worker.fetch(new Request(`${host}/${'e'.repeat(64)}`, { method: 'OPTIONS' }), env)
          out.push(`${preflight.status} OPTIONS ${host} ${preflight.headers.get('access-control-allow-methods')}`)
        }
        return { out, asked: asked.map(({ method, url }) => `${method} ${url}`), assets: [...assetRequests] }
      })
    }
    const before = await answers('')
    const after = await answers('hypercomb.com')
    assert.deepEqual(after, before)
    assert.ok(!after.asked.some((url) => url.includes('//hypercomb.com')), 'no other host ever passes through')
  }
  // Without the var hypercomb.com is the bound apex it was: no page of its own
  // here, and no origin is asked — whatever its binding claims.
  for (const binding of [ORIGIN_ZONE['hypercomb.com'], { ...ORIGIN_ZONE['hypercomb.com'], origin: true, originHosts: 'hypercomb.com' }]) {
    const { env } = await fixture(undefined, { ...ORIGIN_ZONE, 'hypercomb.com': binding })
    await withUpstream(originPage, async (asked) => {
      for (const path of ['/', '/tour/', `/${'c'.repeat(64)}`]) {
        assert.equal((await worker.fetch(page(`https://hypercomb.com${path}`), env)).status, 404, path)
      }
      assert.deepEqual(asked, [])
    })
  }
})

// ── an origin host's package comes from the heap (jwize 2026-10-11) ─────────
// "make each publish leave hypercomb.com current". A publish stamps the signed
// index here at once; its package used to reach the origin only when someone
// redeployed it. Now /content/<sig> is the heap's first, and a host whose
// binding names the channel it installs derives its packages pool from the
// publisher's signed index — only once the heap holds that root. Whatever the
// heap cannot answer goes to the origin exactly as before.

const INSTALLING_ZONE = {
  ...ORIGIN_ZONE,
  'hypercomb.com': { ...ORIGIN_ZONE['hypercomb.com'], installs: 'essentials', farm: ['jwize.com'] },
}

async function installingFixture(event, bindings = INSTALLING_ZONE) {
  const fixed = await fixture(event, bindings)
  fixed.env.ORIGIN_HOSTS = 'hypercomb.com'
  return fixed
}

test('an origin host answers /content/<sig> from the heap, else from its origin — never its farm', async () => {
  const { env } = await installingFixture(await signedIndex({}))
  const held = 'a module the heap holds'
  const heldSig = await sha256(held)
  env.CONTENT.held.set(heldSig, utf8(held))
  const staged = 'd'.repeat(64)                      // on the origin's staged copy only
  const farmed = 'a bee only the publisher machine holds'
  const farmedSig = await sha256(farmed)
  const upstream = (url) => {
    if (url === `https://hypercomb.com/content/${staged}`) return new Response('staged bytes', { headers: { 'content-type': 'application/octet-stream' } })
    if (url === `https://jwize.com/${farmedSig}`) return sized(farmed)
    return originPage(url)
  }
  await withUpstream(upstream, async (asked) => {
    const res = await worker.fetch(new Request(`https://hypercomb.com/content/${heldSig}`), env)
    assert.equal(res.status, 200)
    assert.equal(await res.text(), held)
    assert.equal(res.headers.get('etag'), `"${heldSig}"`)
    const script = await worker.fetch(new Request(`https://hypercomb.com/content/${heldSig}`, { headers: { 'sec-fetch-dest': 'script' } }), env)
    assert.equal(script.headers.get('content-type'), 'text/javascript; charset=utf-8')
    assert.equal((await worker.fetch(new Request(`https://hypercomb.com/content/${heldSig}`, { method: 'HEAD' }), env)).status, 200)
    assert.deepEqual(asked, [], 'a held signature never asks the origin')

    // Only the origin's staged copy has it: the origin answers, and nothing is kept.
    const fromOrigin = await worker.fetch(new Request(`https://hypercomb.com/content/${staged}`), env)
    assert.equal(await fromOrigin.text(), 'staged bytes')
    assert.ok(!env.CONTENT.held.has(staged))

    // Only the farm has it: /content/ still answers as the origin did. Only a
    // bare read fills the heap, so a package root lands only when the
    // replication pulls it — never because a client asked for it here.
    asked.length = 0
    const miss = await worker.fetch(new Request(`https://hypercomb.com/content/${farmedSig}`), env)
    assert.equal(await miss.text(), `origin /content/${farmedSig}`)
    assert.deepEqual(asked.map(({ url }) => url), [`https://hypercomb.com/content/${farmedSig}`])
    assert.ok(!env.CONTENT.held.has(farmedSig))
  })
})

/** A package as the publish ships it: a root layer naming a child layer and
 *  a bee; the child naming a bee and a dependency. */
async function packageFixture(tag) {
  const files = {}
  const put = async (text) => { const sig = await sha256(text); files[sig] = text; return sig }
  const bee = await put(`export const bee = '${tag} root bee'`)
  const childBee = await put(`export const bee = '${tag} child bee'`)
  const dependency = await put(`// @scope/${tag}\nexport default 1`)
  const child = await put(JSON.stringify({ name: `${tag}-child`, cells: [], bees: [childBee], dependencies: [dependency] }))
  const root = await put(JSON.stringify({ name: tag, cells: [{ sig: child }], bees: [`${bee}.js`], dependencies: [] }))
  return { root, child, bee, childBee, dependency, files }
}

/** The publisher's machine as a farm: its files by bare signature, and its
 *  own `host:packages` pool naming `head` (if any). */
const farmMachine = async (files, head = null) => {
  const pool = await sha256Hex('host:packages')
  return (url) => {
    const { hostname, pathname } = new URL(url)
    if (hostname !== 'jwize.com') return originPage(url)
    if (pathname === `/${pool}/`) return new Response(head ? '00000000\n' : '', { headers: { 'content-type': 'text/plain' } })
    if (pathname === `/${pool}/00000000` && head) return new Response(`${head}\nessentials`, { headers: { 'content-type': 'text/plain' } })
    const text = files[pathname.slice(1)]
    return text === undefined ? new Response('not here', { status: 404 }) : sized(text)
  }
}

test('an origin host that installs a channel answers its packages pool from the signed index — only once the heap holds the WHOLE package', async () => {
  const pool = await sha256Hex('host:packages')
  const pkg = await packageFixture('whole')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  const at = (path, method = 'GET') => worker.fetch(new Request(`https://hypercomb.com${path}`, { method }), env)
  const originAnswers = async (why) => {
    for (const path of [`/content/${pool}/`, `/content/${pool}/00000000`]) assert.equal(await (await at(path)).text(), `origin ${path}`, why)
  }
  await withUpstream(originPage, async (asked) => {
    await originAnswers('nothing held')
    // The root alone is not a package: complete or absent.
    env.CONTENT.held.set(pkg.root, utf8(pkg.files[pkg.root]))
    await originAnswers('only the root held')
    for (const sig of [pkg.child, pkg.bee, pkg.dependency]) env.CONTENT.held.set(sig, utf8(pkg.files[sig]))
    await originAnswers('one bee still missing')

    // Every file is here: the pool names the root.
    env.CONTENT.held.set(pkg.childBee, utf8(pkg.files[pkg.childBee]))
    asked.length = 0
    const listing = await at(`/content/${pool}/`)
    assert.equal(listing.status, 200)
    assert.equal(await listing.text(), '00000000\n')
    assert.equal(listing.headers.get('cache-control'), 'no-store')
    const member = await at(`/content/${pool}/00000000`)
    assert.equal(await member.text(), `${pkg.root}\nessentials`)
    assert.equal(member.headers.get('cache-control'), 'no-store', 'the member moves with the index — never cached')
    assert.equal((await at(`/content/${pool}/00000000`, 'HEAD')).status, 200)
    assert.equal((await at(`/content/${pool}/00000001`)).status, 404)
    assert.deepEqual(asked, [], 'the pool is the heap\'s now')
    // The flat listing stays the origin's: the walk settles on /content/.
    assert.equal(await (await at(`/${pool}/`)).text(), `origin /${pool}/`)
  })
})

// ── a front door offers named packages (jwize 2026-12-23) ───────────────────
// "save a revision and then use that revision signature … to start my host's
// package on jwize.com". The host card opens the newest package its domain
// offers as `desktop`; the domain offers what its publisher signed.

const OFFERING_DOOR = {
  ...ONE_ZONE,
  'jwize.com': { title: 'jwize', lineage: 'jwize.com', publishers: [{ pubkey, label: 'Jaime', primary: true }],
    frontDoor: true, farm: ['relay.example'], packages: ['desktop', 'essentials'] },
}

async function offeringFixture(event, bindings = OFFERING_DOOR) {
  const fixed = await fixture(event, bindings)
  fixed.env.HOST_DOOR_ORIGIN = 'https://door.example'
  const hold = (pkg) => { for (const [sig, text] of Object.entries(pkg.files)) fixed.env.CONTENT.held.set(sig, utf8(text)) }
  const at = (path, method = 'GET', host = 'jwize.com') => worker.fetch(new Request(`https://${host}${path}`, { method }), fixed.env)
  return { ...fixed, hold, at }
}

test('a front door offers the packages its publisher signed under the names its binding lists, at both addresses', async () => {
  const pool = await sha256Hex('host:packages')
  const [slim, whole] = [await packageFixture('slim'), await packageFixture('everything')]
  const { hold, at } = await offeringFixture(await signedIndex({ 'install:desktop': slim.root, 'install:essentials': whole.root, 'install:swarm': slim.root }))
  hold(slim); hold(whole)
  await withUpstream(originPage, async (asked) => {
    for (const base of ['', '/content']) {
      const listing = await at(`${base}/${pool}/?held`)
      assert.equal(listing.status, 200)
      assert.equal(await listing.text(), '00000000\n00000001\n', 'only the names the binding lists')
      assert.equal(listing.headers.get('cache-control'), 'no-store')
      assert.equal(listing.headers.get('access-control-allow-origin'), '*')
      const desktop = await at(`${base}/${pool}/00000000`)
      assert.equal(await desktop.text(), `${slim.root}\ndesktop`)
      assert.equal(desktop.headers.get('cache-control'), 'no-store', 'a member moves with the index')
      assert.equal(await (await at(`${base}/${pool}/00000001`)).text(), `${whole.root}\nessentials`, 'the last name is the head')
      assert.equal((await at(`${base}/${pool}/00000002`)).status, 404)
      const probe = await at(`${base}/${pool}/00000000`, 'HEAD')
      assert.deepEqual([probe.status, await probe.text()], [200, ''])
    }
    assert.deepEqual(asked, [], 'answered here, never by the card\'s origin')
    assert.notEqual((await at(`/${pool}/00000000`, 'PUT')).status, 200, 'the pool is derived: nobody writes it')
  })
})

test('every package file a front door offers is at /content/<sig> too: the heap, then the farm, then the card\'s own', async () => {
  const slim = await packageFixture('slim')
  const { env, hold, at } = await offeringFixture(await signedIndex({ 'install:desktop': slim.root }))
  hold(slim)
  visitorAssets(env, [])
  const farmed = 'export const farmed = 1'
  const [farmedSig, ownSig, nowhere] = [await sha256(farmed), await sha256('the card\'s own'), await sha256('nowhere')]
  await withUpstream((url) => String(url) === `https://relay.example/${farmedSig}` ? new Response(farmed)
    : String(url) === `https://door.example/content/${ownSig}` ? new Response('the card\'s own')
      : new Response('missing', { status: 404 }), async (asked) => {
    for (const [sig, text] of Object.entries(slim.files)) {
      const [nested, flat] = [await at(`/content/${sig}`), await at(`/${sig}`)]
      assert.deepEqual([nested.status, await nested.text()], [200, text])
      assert.equal(await flat.text(), text, 'both spellings are the same bytes')
      assert.equal(nested.headers.get('content-type'), 'text/javascript; charset=utf-8', 'a module a browser will run')
      assert.equal(nested.headers.get('access-control-allow-origin'), '*')
    }
    assert.equal((await at(`/content/${slim.root}`, 'HEAD')).status, 200)
    assert.deepEqual(asked, [], 'held here, nobody else is asked')
    assert.equal(await (await at(`/content/${farmedSig}`)).text(), farmed)
    assert.ok(env.CONTENT.held.has(farmedSig), 'and kept')
    assert.equal(await (await at(`/content/${ownSig}`)).text(), 'the card\'s own')
    assert.equal((await at(`/content/${nowhere}`)).status, 404)
  })
})

test('serving another package as desktop is what changes the domain: the stamp moves it, nothing else', async () => {
  const pool = await sha256Hex('host:packages')
  const [before, after] = [await packageFixture('before'), await packageFixture('after')]
  const { env, hold, at } = await offeringFixture(await signedIndex({ 'install:desktop': before.root }, 1_800_000_000))
  hold(before); hold(after)
  assert.equal(await (await at(`/${pool}/00000000`)).text(), `${before.root}\ndesktop`)
  // The publisher's own write, as the desk's Serve makes it.
  const url = `https://jwize.com/hive/${pubkey}`
  const body = JSON.stringify(await signedIndex({ 'install:desktop': after.root }, 1_800_000_001))
  const write = (headers) => worker.fetch(new Request(url, { method: 'PUT', headers, body }), env)
  assert.equal((await write({})).status, 401)
  assert.equal(await (await at(`/${pool}/00000000`)).text(), `${before.root}\ndesktop`, 'unsigned, it moves nothing')
  assert.equal((await write({ authorization: await nip98(url, 'PUT') })).status, 200)
  assert.equal(await (await at(`/${pool}/00000000`)).text(), `${after.root}\ndesktop`)
})

test('a package a front door does not hold whole is left out, and no other member moves; with none held the door answers as before', async () => {
  const pool = await sha256Hex('host:packages')
  const [slim, whole] = [await packageFixture('partial'), await packageFixture('complete')]
  const index = await signedIndex({ 'install:desktop': slim.root, 'install:essentials': whole.root })
  const { env, hold, at } = await offeringFixture(index)
  const plain = await offeringFixture(index, { ...OFFERING_DOOR, 'jwize.com': { ...OFFERING_DOOR['jwize.com'], packages: undefined } })
  await withUpstream((url) => new Response('the card', { status: 404 }), async () => {
    // One file short of whole: this door is exactly the door without the field.
    hold(slim); env.CONTENT.held.delete(slim.childBee)
    for (const base of ['', '/content']) {
      const [here, there] = [await at(`${base}/${pool}/`), await plain.at(`${base}/${pool}/`)]
      assert.deepEqual([here.status, await here.text()], [there.status, await there.text()], base)
      assert.equal((await at(`${base}/${pool}/00000000`)).status, 404)
    }
    hold(whole)
    assert.equal(await (await at(`/${pool}/`)).text(), '00000001\n')
    assert.equal(await (await at(`/${pool}/00000001`)).text(), `${whole.root}\nessentials`)
    assert.equal((await at(`/${pool}/00000000`)).status, 404, 'never named while a file is missing')
  })
})

test('only a front door that lists them offers packages, and offering them leaves its farm a whole mirror', async () => {
  const pool = await sha256Hex('host:packages')
  const pkg = await packageFixture('elsewhere')
  const roots = { 'install:desktop': pkg.root, 'install:essentials': pkg.root }
  const offers = async (binding, host = 'jwize.com', opens) => {
    const fixed = await offeringFixture(await signedIndex(roots, 1_800_000_000, undefined, undefined, opens), { ...OFFERING_DOOR, 'jwize.com': { ...OFFERING_DOOR['jwize.com'], ...binding } })
    fixed.hold(pkg)
    return (await (await fixed.at(`/${pool}/`, 'GET', host)).text()).includes('0000000')
  }
  await withUpstream(originPage, async () => {
    assert.equal(await offers({}), true)
    assert.equal(await offers({ frontDoor: false }), false, 'a website is its creation')
    assert.equal(await offers({ packages: ['Not A Name', '../x', ''] }), false)
    assert.equal(await offers({}, 'pluginthematrix.com'), false, 'the same key on another domain changes nothing there')
  })
  // The farm still gives what is no part of any package (farmMayCopy).
  const backup = 'a tile the publisher backed up'
  const sig = await sha256(backup)
  const { at } = await offeringFixture(await signedIndex(roots))
  await withUpstream((url) => url === `https://relay.example/${sig}` ? sized(backup) : new Response('no', { status: 404 }), async () => {
    assert.equal(await (await at(`/${sig}`)).text(), backup)
  })
})

// A cold isolate used to re-walk the whole package (~72 serial storage round
// trips, 12–15 s measured live) before answering the pool. A walk once earned
// is kept as a member of the host's private pool, under the forget generation
// it began in, and trusted for VERDICT_TRUST_MS.
test('a package found whole is kept: a cold isolate answers from the verdict, and /forget retires it before it deletes', async () => {
  const pool = await sha256Hex('host:packages')
  const verdicts = await sha256Hex('host:whole-packages')
  const pkg = await packageFixture('kept')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  for (const [sig, text] of Object.entries(pkg.files)) await env.CONTENT.put(sig, utf8(text), { customMetadata: { owner: pubkey } })
  const member = (store, ctx) => worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), { ...env, CONTENT: store }, ctx)
  await withUpstream(originPage, async () => {
    assert.equal(await (await member(env.CONTENT)).text(), `${pkg.root}\nessentials`, 'whole: the pool names the root')
    assert(env.CONTENT.held.has(`${verdicts}/${pkg.root}`), 'the verdict is kept')

    // A cold isolate (a fresh store object, the same bytes): no layer is read again.
    const cold = { ...env.CONTENT }
    const reads = []
    cold.get = async (key) => { reads.push(key); return env.CONTENT.get(key) }
    assert.equal(await (await member(cold)).text(), `${pkg.root}\nessentials`)
    assert.deepEqual(reads.filter((key) => key === pkg.root || key === pkg.child), [], 'answered from the verdict, no walk')

    // The verdict is the host's own: no listing names it.
    const listed = await worker.fetch(new Request(`https://hypercomb.com/${verdicts}/`), env)
    assert(!(await listed.text()).includes(pkg.root), 'never listed')

    // /forget moves the generation BEFORE it deletes: even a verdict the sweep
    // missed counts for nothing, and a cold read walks again.
    const deleteOrder = []
    const del = env.CONTENT.delete
    const put = env.CONTENT.put
    const forgotten = await sha256Hex('host:forgotten')
    env.CONTENT.put = async (key, body, options) => { if (key.startsWith(`${forgotten}/`)) deleteOrder.push('generation'); return put(key, body, options) }
    env.CONTENT.delete = async (key) => { if (key === pkg.dependency) deleteOrder.push('delete'); return del(key) }
    const url = 'https://hypercomb.com/forget'
    const forgot = await worker.fetch(new Request(url, { method: 'POST',
      headers: { authorization: await nip98(url, 'POST'), 'content-type': 'application/json' },
      body: JSON.stringify({ sigs: [pkg.dependency] }) }), env)
    env.CONTENT.put = put
    env.CONTENT.delete = del
    assert.deepEqual((await forgot.json()).removed, [pkg.dependency])
    assert.deepEqual(deleteOrder, ['generation', 'delete', 'generation'], 'the generation moves before and after the deletes')
    assert.equal(await (await member({ ...env.CONTENT })).text(), `origin /content/${pool}/00000000`, 'the walk finds the package broken')
    assert.equal(await (await member(env.CONTENT)).text(), `origin /content/${pool}/00000000`, 'and this isolate forgot its memo too')
  })
})

test('a verdict counts only in its own generation and its trust window — a walk that straddled a forget is never believed', async () => {
  const pool = await sha256Hex('host:packages')
  const verdicts = await sha256Hex('host:whole-packages')
  const pkg = await packageFixture('aged')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  for (const [sig, text] of Object.entries(pkg.files)) await env.CONTENT.put(sig, utf8(text))
  const key = `${verdicts}/${pkg.root}`
  const member = (store, ctx) => worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), { ...env, CONTENT: store }, ctx)
  const walked = (store) => {
    const reads = []
    const get = store.get
    store.get = async (k) => { reads.push(k); return get(k) }
    return reads
  }
  await withUpstream(originPage, async () => {
    // A verdict written under another generation (a walk that began before a
    // forget moved it) is ignored: the cold read walks.
    await env.CONTENT.put(key, new Uint8Array(0), { customMetadata: { generation: 'an-older-generation' } })
    const straddled = { ...env.CONTENT }
    const straddledReads = walked(straddled)
    assert.equal(await (await member(straddled)).text(), `${pkg.root}\nessentials`)
    assert(straddledReads.includes(pkg.root), 'walked, not believed')
    assert.equal(env.CONTENT.head && (await env.CONTENT.head(key)).customMetadata.generation, 'none', 're-earned under the current generation')

    // Past its trust window, with a request that can wait past its answer: the
    // verdict still answers, and the walk runs behind it.
    env.CONTENT.written.set(key, { ...env.CONTENT.written.get(key), uploaded: new Date(Date.now() - 7 * 3600_000) })
    const aged = { ...env.CONTENT }
    const agedReads = walked(aged)
    // Hold the walk's child layer open: the answer must not wait for it.
    let releaseWalk
    const walkHeld = new Promise((resolve) => { releaseWalk = resolve })
    const agedGet = aged.get
    aged.get = async (k) => { if (k === pkg.child) await walkHeld; return agedGet(k) }
    const waited = []
    assert.equal(await (await member(aged, { waitUntil: (work) => waited.push(work) })).text(), `${pkg.root}\nessentials`,
      'answered while the re-walk was still held open')
    assert.equal(waited.length, 1, 'the re-walk was handed to waitUntil')
    releaseWalk()
    await Promise.all(waited)
    assert(agedReads.includes(pkg.child), 'and it walked behind the answer')
    assert(Date.now() - (await env.CONTENT.head(key)).uploaded.getTime() < 60_000, 'the verdict is fresh again')

    // Past its trust window with nothing to wait on: the walk runs now.
    env.CONTENT.written.set(key, { ...env.CONTENT.written.get(key), uploaded: new Date(Date.now() - 7 * 3600_000) })
    const inline = { ...env.CONTENT }
    const inlineReads = walked(inline)
    assert.equal(await (await member(inline)).text(), `${pkg.root}\nessentials`)
    assert(inlineReads.includes(pkg.root), 'walked before answering')
  })
})

test('a walk that began between a forget\'s two generation moves is never believed, though it headed a leaf before its delete', async () => {
  const pool = await sha256Hex('host:packages')
  const forgotten = await sha256Hex('host:forgotten')
  const pkg = await packageFixture('straddle')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  for (const [sig, text] of Object.entries(pkg.files)) await env.CONTENT.put(sig, utf8(text), { customMetadata: { owner: pubkey } })
  const member = (store, ctx) => worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), { ...env, CONTENT: store }, ctx)
  await withUpstream(originPage, async () => {
    assert.equal(await (await member(env.CONTENT)).text(), `${pkg.root}\nessentials`)
    // The forget's delete of the dependency is held until a cold read, begun
    // after the first move, has headed it; that read's verdict lands after
    // the forget has answered (and swept).
    let releaseDelete, firstMove
    const deleteHeld = new Promise((resolve) => { releaseDelete = resolve })
    const moved = new Promise((resolve) => { firstMove = resolve })
    const { put, delete: del } = env.CONTENT
    env.CONTENT.put = async (key, body, options) => { const out = await put(key, body, options); if (key.startsWith(`${forgotten}/`)) firstMove(); return out }
    env.CONTENT.delete = async (key) => { if (key === pkg.dependency) await deleteHeld; return del(key) }
    const url = 'https://hypercomb.com/forget'
    const forgetting = worker.fetch(new Request(url, { method: 'POST',
      headers: { authorization: await nip98(url, 'POST'), 'content-type': 'application/json' },
      body: JSON.stringify({ sigs: [pkg.dependency] }) }), env)
    await moved
    const straddling = { ...env.CONTENT, put, delete: del }
    straddling.head = async (key) => {
      const object = await env.CONTENT.head(key)
      if (key === pkg.dependency) { releaseDelete(); await forgetting }
      return object
    }
    const reading = member(straddling)
    assert.deepEqual((await (await forgetting).json()).removed, [pkg.dependency])
    await reading
    env.CONTENT.put = put
    env.CONTENT.delete = del
    assert.equal(await (await member({ ...env.CONTENT })).text(), `origin /content/${pool}/00000000`,
      'its verdict carries a retired generation: a later cold read walks and finds the package broken')
  })
})

test('a verdict past its trust whose re-walk finds the package broken is withdrawn, and past twice its trust the reader waits for the walk', async () => {
  const pool = await sha256Hex('host:packages')
  const verdicts = await sha256Hex('host:whole-packages')
  const pkg = await packageFixture('broken')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  for (const [sig, text] of Object.entries(pkg.files)) await env.CONTENT.put(sig, utf8(text))
  const key = `${verdicts}/${pkg.root}`
  const member = (store, ctx) => worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), { ...env, CONTENT: store }, ctx)
  const age = (hours) => env.CONTENT.written.set(key, { ...env.CONTENT.written.get(key), uploaded: new Date(Date.now() - hours * 3600_000) })
  await withUpstream(originPage, async () => {
    assert.equal(await (await member({ ...env.CONTENT })).text(), `${pkg.root}\nessentials`)

    // Past twice its trust, even a request that could wait walks first.
    age(13)
    const waited = []
    const reads = []
    const late = { ...env.CONTENT }
    late.get = async (k) => { reads.push(k); return env.CONTENT.get(k) }
    assert.equal(await (await member(late, { waitUntil: (work) => waited.push(work) })).text(), `${pkg.root}\nessentials`)
    assert.equal(waited.length, 0, 'nothing deferred')
    assert(reads.includes(pkg.child), 'walked before answering')

    // A dependency deleted around the worker (no forget, no generation move),
    // and the verdict past its trust: answered this once, withdrawn behind it.
    env.CONTENT.held.delete(pkg.dependency)
    age(7)
    const behind = []
    assert.equal(await (await member({ ...env.CONTENT }, { waitUntil: (work) => behind.push(work) })).text(), `${pkg.root}\nessentials`)
    assert.equal(behind.length, 1)
    await Promise.all(behind)
    assert(!env.CONTENT.held.has(key), 'the re-walk withdrew the verdict')
    assert.equal(await (await member({ ...env.CONTENT })).text(), `origin /content/${pool}/00000000`, 'and the next read walks')
  })
})

test('forget checks each claim again right before its delete, and deletes nothing when its generation cannot move', async () => {
  const [mine, later] = ['6', '7'].map((c) => c.repeat(64))
  const objects = new Map([[mine, { owner: pubkey }], [later, { owner: pubkey }]])
  const { env } = await fixture(await signedIndex({ revolucion: 'c'.repeat(64) }))
  env.CONTENT = heap(objects)
  // Another publisher uploads `mine`'s bytes while the first pass heads `later`.
  const head = env.CONTENT.head
  env.CONTENT.head = async (k) => {
    if (k === later && !objects.get(mine).shared) objects.set(mine, { owner: pubkey, shared: '1' })
    return head(k)
  }
  const url = 'https://content.pluginthematrix.com/forget'
  const forget = async () => worker.fetch(new Request(url, {
    method: 'POST', headers: { authorization: await nip98(url, 'POST'), 'content-type': 'application/json' },
    body: JSON.stringify({ sigs: [mine, later] }),
  }), env)
  const out = await (await forget()).json()
  assert.deepEqual(out.removed, [later])
  assert.deepEqual(out.kept, { [mine]: 'shared' })
  assert(objects.has(mine), 'the bytes another publisher was told are held stay held')

  const forgotten = await sha256Hex('host:forgotten')
  objects.set(later, { owner: pubkey })
  objects.set(mine, { owner: pubkey })
  const put = env.CONTENT.put
  env.CONTENT.put = async (k, b, o) => { if (k.startsWith(`${forgotten}/`)) throw new Error('storage down'); return put(k, b, o) }
  const refused = await forget()
  assert.equal(refused.status, 503)
  assert(objects.has(mine) && objects.has(later), 'nothing deleted')
})

test('a door page reads its publisher\'s index from storage once, and its edge fill waits for nobody', async () => {
  // An edge whose fill is held open: the page answers anyway, the fill is the
  // request's own waitUntil, and the card check and the gate share one read.
  let release
  const filling = new Promise((resolve) => { release = resolve })
  const held = new Map()
  const edge = {
    match: async (request) => (held.has(request.url) ? new Response(held.get(request.url)) : undefined),
    put: async (request, response) => { await filling; held.set(request.url, await response.text()) },
    delete: async () => true,
  }
  const before = globalThis.caches
  globalThis.caches = { default: edge }
  try {
    const { env } = await fixture()
    const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
    env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html' } })
    const reads = []
    const get = env.CONTENT.get
    env.CONTENT.get = async (key) => { if (key.startsWith(INDEXES)) reads.push(key); return get(key) }
    const waited = []
    const res = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env, { waitUntil: (work) => waited.push(work) })
    assert.equal(res.status, 200)
    assert.match(await res.text(), /id="hc-index"/, 'the page carries the index the gate verified')
    assert.equal(reads.length, 1, 'one storage read of the index per page')
    assert.equal(held.size, 0, 'answered while the fill was still held')
    assert(waited.length >= 1, 'the fill went to this request\'s waitUntil')
    release()
    await Promise.all(waited)
    assert.equal(held.size, 1, 'and it landed after the answer')
  } finally {
    if (before === undefined) delete globalThis.caches
    else globalThis.caches = before
  }
})

test('a door reads its bundled install pointer once per deploy, keeping only an answer', async () => {
  const { env } = await fixture()
  const pool = await sha256Hex('host:packages')
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  const listings = []
  let shipped = false
  env.ASSETS.fetch = async (request) => {
    const path = new URL(request.url).pathname
    if (path === `/content/${pool}/`) {
      listings.push(path)
      return shipped ? new Response('00000000\n', { headers: { 'content-type': 'text/plain' } }) : new Response('not found', { status: 404 })
    }
    if (path === `/content/${pool}/00000000`) return new Response(`${'e'.repeat(64)}\nessentials`, { headers: { 'content-type': 'text/plain' } })
    return new Response(shell, { headers: { 'content-type': 'text/html' } })
  }
  // A miss is not kept: the next page asks again.
  assert.doesNotMatch(await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text(), /id="hc-install"/)
  shipped = true
  for (let i = 0; i < 2; i++) assert.match(await (await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)).text(), /id="hc-install"/)
  assert.equal(listings.length, 2, 'asked on the miss, then once for the answer it keeps')
})

test('anyone pulling the signed root through the farm before its files cannot move the pool (the flip, reproduced)', async () => {
  const pool = await sha256Hex('host:packages')
  const pkg = await packageFixture('flip')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  await withUpstream(await farmMachine(pkg.files), async () => {
    // An unauthenticated bare GET of the root: the farm gives it, the heap keeps it…
    const root = await worker.fetch(new Request(`https://hypercomb.com/${pkg.root}`), env)
    assert.equal(root.status, 200)
    assert.equal(root.headers.get('x-read-through'), 'farm')
    assert.ok(env.CONTENT.held.has(pkg.root))
    // …and the pool is still the origin's, because the package is not whole.
    const member = await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)
    assert.equal(await member.text(), `origin /content/${pool}/00000000`)
    // The rest pulled: now it moves.
    for (const sig of [pkg.child, pkg.bee, pkg.childBee, pkg.dependency]) {
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200)
    }
    const moved = await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)
    assert.equal(await moved.text(), `${pkg.root}\nessentials`)
  })
})

test('an origin host\'s pool is the origin\'s unless the deployed binding installs a channel the signed index names', async () => {
  const pool = await sha256Hex('host:packages')
  const rootBytes = 'a root held in the heap'
  const root = await sha256(rootBytes)
  const forged = await signedIndex({ 'install:essentials': root })
  forged.content = JSON.stringify({ roots: { 'install:essentials': 'e'.repeat(64) } })
  const cases = [
    ['no channel in the binding', await signedIndex({ 'install:essentials': root }), ORIGIN_ZONE],
    ['a channel the index does not name', await signedIndex({ 'install:other': root }), INSTALLING_ZONE],
    ['an index that does not verify', forged, INSTALLING_ZONE],
    ['a channel that is not a name', await signedIndex({ 'install:essentials': root }),
      { ...INSTALLING_ZONE, 'hypercomb.com': { ...INSTALLING_ZONE['hypercomb.com'], installs: 'Not A Name!' } }],
  ]
  for (const [why, event, bindings] of cases) {
    const { env } = await installingFixture(event, bindings)
    env.CONTENT.held.set(root, utf8(rootBytes))
    await withUpstream(originPage, async () => {
      for (const path of [`/content/${pool}/`, `/content/${pool}/00000000`]) {
        assert.equal(await (await worker.fetch(new Request(`https://hypercomb.com${path}`), env)).text(), `origin ${path}`, why)
      }
    })
  }
  // A signed operator record never sets it: the channel is read from the var as deployed.
  const record = JSON.stringify({ kind: 'visual:binding:artifact', meaning: 'binding:hypercomb.com', payload: { sites: [{
    host: 'hypercomb.com', lineage: 'hypercomb', publishers: [{ label: 'Jaime', primary: true, pubkey }],
    title: 'Hypercomb', installs: 'essentials', farm: ['jwize.com'] }], zone: 'hypercomb.com' } })
  const recordSig = await sha256(record)
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': root, 'binding:hypercomb.com': recordSig }), ORIGIN_ZONE)
  env.CONTENT.held.set(root, utf8(rootBytes))
  env.CONTENT.held.set(recordSig, utf8(record))
  env.SITE_OPERATORS = JSON.stringify({ 'hypercomb.com': pubkey })
  await withUpstream(originPage, async () => {
    assert.equal(await (await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)).text(), `origin /content/${pool}/00000000`)
  })
})

test('a bare signature at an origin host is read through its farm, kept, and says it was', async () => {
  const pkg = await packageFixture('bare')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
  await withUpstream(await farmMachine(pkg.files), async (asked) => {
    const first = await worker.fetch(new Request(`https://hypercomb.com/${pkg.bee}`), env)
    assert.equal(first.status, 200)
    assert.equal(await first.text(), pkg.files[pkg.bee])
    assert.equal(first.headers.get('x-read-through'), 'farm')
    assert.ok(asked.some(({ url }) => url === `https://jwize.com/${pkg.bee}`))
    asked.length = 0
    const again = await worker.fetch(new Request(`https://hypercomb.com/${pkg.bee}`), env)
    assert.equal(await again.text(), pkg.files[pkg.bee])
    assert.equal(again.headers.get('x-read-through'), null, 'a held signature was copied by nobody')
    assert.deepEqual(asked, [])
  })
})

test('a farm on a binding that installs a channel gives package files only — never whatever else the publisher machine serves', async () => {
  const pkg = await packageFixture('scoped')
  const upload = 'a swarm participant\'s upload on the publisher machine'
  const uploadSig = await sha256(upload)
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
  await withUpstream(await farmMachine({ ...pkg.files, [uploadSig]: upload }), async (asked) => {
    for (const host of ['hypercomb.com', 'anything.hypercomb.com']) {
      const res = await worker.fetch(new Request(`https://${host}/${uploadSig}`), env)
      assert.notEqual(res.status, 200, host)
      assert.ok(!env.CONTENT.held.has(uploadSig), `${host} kept nothing`)
    }
    assert.ok(!asked.some(({ url }) => url === `https://jwize.com/${uploadSig}`), 'the upload itself is never fetched')
    // A file of the signed package is still taken, from either name.
    assert.equal((await worker.fetch(new Request(`https://anything.hypercomb.com/${pkg.dependency}`), env)).status, 200)
    assert.ok(env.CONTENT.held.has(pkg.dependency))
  })
})

test('a farm also gives the packages the swarm and messages doors run', async () => {
  const [pkg, room, talk] = [await packageFixture('essentials-pkg'), await packageFixture('swarm-pkg'), await packageFixture('messages-pkg')]
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root, 'install:swarm': room.root, 'install:messages': talk.root }))
  await withUpstream(await farmMachine({ ...pkg.files, ...room.files, ...talk.files }), async () => {
    for (const sig of [room.root, room.dependency, talk.root, talk.dependency]) {
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200, sig)
      assert.ok(env.CONTENT.held.has(sig), `kept ${sig}`)
    }
  })
})

test('a farm also gives the package the publisher names install:debugger, the managed door one, and still nothing else', async () => {
  const pkg = await packageFixture('essentials-pkg')
  const debug = await packageFixture('debugger-pkg')
  const upload = 'another upload on the publisher machine'
  const uploadSig = await sha256(upload)
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root, 'install:debugger': debug.root }))
  await withUpstream(await farmMachine({ ...pkg.files, ...debug.files, [uploadSig]: upload }), async () => {
    for (const sig of [debug.root, debug.dependency]) {
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200, sig)
      assert.ok(env.CONTENT.held.has(sig), `kept ${sig}`)
    }
    assert.notEqual((await worker.fetch(new Request(`https://hypercomb.com/${uploadSig}`), env)).status, 200)
    assert.ok(!env.CONTENT.held.has(uploadSig), 'kept nothing else')
  })
})

/** A package whose layers name, in `typescript`, the atoms that hold their
 *  folders' source as written. `slot` is what the child layer carries there
 *  in place of its own atom's signature. */
async function sourcedPackageFixture(tag, slot) {
  const files = {}
  const put = async (text) => { const sig = await sha256(text); files[sig] = text; return sig }
  const source = await put(`// @hypercomb/typescript/${tag}\n// src/${tag}/a.ts\nexport const a: number = 1\n`)
  const rootSource = await put(`// @hypercomb/typescript/src\n// src/${tag}.ts\nexport const root: string = '${tag}'\n`)
  const bee = await put(`export const bee = '${tag} sourced bee'`)
  const dependency = await put(`// @scope/${tag}-sourced\nexport default 1`)
  const child = await put(JSON.stringify({ name: `${tag}-child`, cells: [], bees: [bee], dependencies: [dependency],
    typescript: slot === undefined ? source : slot }))
  const root = await put(JSON.stringify({ name: tag, cells: [{ sig: child }], bees: [], dependencies: [], typescript: rootSource }))
  return { root, child, bee, dependency, source, rootSource, files }
}

test('a farm that gives package files also gives the source atoms the package\'s layers name in `typescript` — and still nothing else', async () => {
  const pkg = await sourcedPackageFixture('sourced')
  const upload = 'an upload on the publisher machine that no layer names'
  const uploadSig = await sha256(upload)
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
  await withUpstream(await farmMachine({ ...pkg.files, [uploadSig]: upload }), async (asked) => {
    // The root layer's atom and a deeper layer's are both the package's.
    for (const sig of [pkg.rootSource, pkg.source]) {
      const res = await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)
      assert.equal(res.status, 200)
      assert.equal(await res.text(), pkg.files[sig])
      assert.equal(res.headers.get('x-read-through'), 'farm')
      assert.deepEqual(env.CONTENT.held.get(sig), utf8(pkg.files[sig]), 'kept under its name')
    }
    const refused = await worker.fetch(new Request(`https://hypercomb.com/${uploadSig}`), env)
    assert.notEqual(refused.status, 200)
    assert.ok(!env.CONTENT.held.has(uploadSig))
    assert.ok(!asked.some(({ url }) => url === `https://jwize.com/${uploadSig}`), 'the upload itself is never fetched')
  })
})

test('a `typescript` slot that is not a signature names nothing: the layer is still a package layer, and nothing more is given', async () => {
  const upload = 'an upload a malformed slot points at'
  const uploadSig = await sha256(upload)
  const slots = ['not a signature', uploadSig.slice(1), `${uploadSig}0`, { sig: uploadSig }, [uploadSig], 7, null]
  for (const [at, slot] of slots.entries()) {
    const why = `slot ${JSON.stringify(slot)}`
    const pkg = await sourcedPackageFixture(`malformed-${at}`, slot)
    const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
    await withUpstream(await farmMachine({ ...pkg.files, [uploadSig]: upload }), async (asked) => {
      // The atom no layer names any more, and what the slot points at, stay refused.
      for (const sig of [uploadSig, pkg.source]) {
        assert.notEqual((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200, why)
        assert.ok(!env.CONTENT.held.has(sig), why)
        assert.ok(!asked.some(({ url }) => url === `https://jwize.com/${sig}`), why)
      }
      // The layer still walks: its own files, and the root's well-formed slot, are given.
      for (const sig of [pkg.dependency, pkg.bee, pkg.rootSource]) {
        assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200, why)
      }
    })
  }
})

test('a package is whole without its TypeScript: the pool names the root while the source atoms are absent, and the walk never asks for them', async () => {
  const pool = await sha256Hex('host:packages')
  const verdicts = await sha256Hex('host:whole-packages')
  const pkg = await sourcedPackageFixture('unsourced')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }, 1_800_000_000))
  for (const sig of [pkg.root, pkg.child, pkg.bee, pkg.dependency]) env.CONTENT.held.set(sig, utf8(pkg.files[sig]))
  const read = []
  for (const way of ['head', 'get']) {
    const real = env.CONTENT[way]
    env.CONTENT[way] = async (key) => { read.push(key); return real(key) }
  }
  await withUpstream(originPage, async (asked) => {
    const member = await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)
    assert.equal(await member.text(), `${pkg.root}\nessentials`)
    assert.ok(env.CONTENT.held.has(`${verdicts}/${pkg.root}`), 'the verdict is kept')
    assert.deepEqual(asked, [])
    assert.ok(read.includes(pkg.dependency), 'a leaf is headed')
    for (const sig of [pkg.source, pkg.rootSource]) assert.ok(!read.includes(sig), 'a source atom is not')
  })
})

/** A farm reply sent by hand, for a read whose clock the test holds. Its
 *  headers answer at once, declaring `length` when one is given; its body
 *  carries only what `send` gives it, ends on `close`, breaks on `reset`, and
 *  dies with the read's deadline as a fetched body does. A `silent` host
 *  never answers at all. */
function handReply({ length, silent = false } = {}) {
  let wasAsked
  const reply = { signal: null, asked: new Promise((resolve) => { wasAsked = resolve }) }
  reply.answer = (init) => {
    reply.signal = init.signal
    wasAsked()
    if (silent) return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
    const body = new ReadableStream({ start(controller) {
      reply.send = (bytes) => controller.enqueue(bytes)
      reply.close = () => controller.close()
      reply.reset = () => controller.error(new TypeError('connection reset'))
      init.signal.addEventListener('abort', () => controller.error(init.signal.reason))
    } })
    return new Response(body, length === undefined ? undefined : { headers: { 'content-length': String(length) } })
  }
  return reply
}

/** Run with the farm stood in for and the read's clock held, for as long as
 *  `run` lasts. A URL the test has put in `replies` gets its hand reply, any
 *  other what `rest` answers, and every URL asked is recorded. Only
 *  `setTimeout` is stood in for, so the walk before a read keeps real time;
 *  `pass(ms)` moves the clock. */
async function withHeldFarm(t, rest, run) {
  const asked = []
  const replies = {}
  const realFetch = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input?.url ?? input)
    asked.push(url)
    return replies[url] ? replies[url].answer(init) : rest(url)
  }
  t.mock.timers.enable({ apis: ['setTimeout'] })
  try {
    return await run({ replies, asked, pass: (ms) => t.mock.timers.tick(ms) })
  } finally {
    t.mock.timers.reset()
    globalThis.fetch = realFetch
  }
}

/** Settles once the worker has asked the farm for `reply`. A worker that
 *  answers without asking fails the test here: waiting on `asked` alone would
 *  hang the whole file, with the clock held and nothing to end the wait. */
const farmAsked = (reply, response) => Promise.race([reply.asked,
  response.then((res) => { throw new Error(`the farm was never asked: ${res.status}`) })])

/** Lets what was just sent travel through the read, up to its next wait. */
const travelled = () => new Promise((resolve) => setImmediate(resolve))

test('a farm stream that declares its length has time for its size while its bytes keep coming; a reply that declares none is still cut at the one deadline', async (t) => {
  // Three seconds' worth at the floor: 300,000 bytes is past two units of 131,072.
  const big = `// @hypercomb/typescript/sized\n// src/sized/a.ts\n${'x'.repeat(300_000)}`
  const bigSig = await sha256(big)
  const pkg = await sourcedPackageFixture('sized', bigSig)
  pkg.files[bigSig] = big
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
  await withHeldFarm(t, await farmMachine(pkg.files), async ({ replies, pass }) => {
    /** Ask for `sig` at a farm whose reply is sent by hand. */
    const read = async (sig, declared) => {
      const bytes = utf8(pkg.files[sig])
      const reply = replies[`https://jwize.com/${sig}`] = handReply(declared ? { length: bytes.byteLength } : {})
      const response = worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)
      await farmAsked(reply, response)
      return { reply, response, bytes }
    }
    /** One byte now, then one more after each of `gaps`: a slow stream that
     *  is still arriving. Answers how many bytes it sent. */
    const trickle = async ({ reply, bytes }, gaps) => {
      reply.send(bytes.subarray(0, 1))
      await travelled()
      for (const [at, gap] of gaps.entries()) {
        pass(gap)
        reply.send(bytes.subarray(at + 1, at + 2))
        await travelled()
      }
      return gaps.length + 1
    }

    // Under 131,072 bytes: one second more than the ten every read has.
    const kept = await read(pkg.rootSource, true)
    const sent = await trickle(kept, [5_000])
    pass(5_500)
    assert.equal(kept.reply.signal.aborted, false, 'past ten seconds a stream that is arriving is still read')
    kept.reply.send(kept.bytes.subarray(sent))
    kept.reply.close()
    const res = await kept.response
    assert.equal(res.status, 200)
    assert.equal(await res.text(), pkg.files[pkg.rootSource])
    assert.deepEqual(env.CONTENT.held.get(pkg.rootSource), utf8(pkg.files[pkg.rootSource]))

    // A file of that size never finished: its eleven seconds end it.
    const small = await read(pkg.bee, true)
    await trickle(small, [5_000])
    pass(5_999)
    assert.equal(small.reply.signal.aborted, false)
    pass(1)
    assert.equal(small.reply.signal.aborted, true, 'ten seconds and one for a file under the floor')
    assert.notEqual((await small.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.bee))

    // A longer file has longer: thirteen seconds for 300,000 bytes, not eleven.
    const sized = await read(bigSig, true)
    await trickle(sized, [5_000, 5_000])
    pass(2_999)
    assert.equal(sized.reply.signal.aborted, false, 'a second for each 131,072 bytes, begun or whole')
    pass(1)
    assert.equal(sized.reply.signal.aborted, true, 'and no longer than that, however steadily it arrives')
    assert.notEqual((await sized.response).status, 200)
    assert.ok(!env.CONTENT.held.has(bigSig))

    // No declared length: the one deadline, and bytes arriving buy nothing.
    const undeclared = await read(pkg.dependency, false)
    await trickle(undeclared, [5_000])
    pass(4_999)
    assert.equal(undeclared.reply.signal.aborted, false)
    pass(1)
    assert.equal(undeclared.reply.signal.aborted, true, 'no declared length, no more than ten seconds')
    assert.notEqual((await undeclared.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.dependency))
  })
})

test('a declared length is only a claim: a farm stream that stops arriving is ended ten seconds after its last byte, whatever size it said', async (t) => {
  const big = `// @hypercomb/typescript/stopped\n// src/stopped/a.ts\n${'y'.repeat(300_000)}`
  const bigSig = await sha256(big)
  const pkg = await sourcedPackageFixture('stopped', bigSig)
  pkg.files[bigSig] = big
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }))
  await withHeldFarm(t, await farmMachine(pkg.files), async ({ replies, pass }) => {
    /** Ask for `sig` at a farm that declares `length` and sends by hand. */
    const read = async (sig, length) => {
      const reply = replies[`https://jwize.com/${sig}`] = handReply({ length })
      const response = worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)
      await farmAsked(reply, response)
      return { reply, response }
    }

    // The most a host may claim, 210 seconds' worth, and then not one byte.
    const silent = await read(pkg.dependency, 26_214_400)
    await travelled()
    pass(9_999)
    assert.equal(silent.reply.signal.aborted, false)
    pass(1)
    assert.equal(silent.reply.signal.aborted, true, 'headers and then nothing is a stalled read, as before')
    assert.notEqual((await silent.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.dependency))

    // An ordinary bee that stops after its first byte ends at ten seconds too, not eleven.
    const bee = await read(pkg.bee, utf8(pkg.files[pkg.bee]).byteLength)
    bee.reply.send(utf8(pkg.files[pkg.bee]).subarray(0, 1))
    await travelled()
    pass(9_999)
    assert.equal(bee.reply.signal.aborted, false)
    pass(1)
    assert.equal(bee.reply.signal.aborted, true)
    assert.notEqual((await bee.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.bee))

    // Each byte starts the ten seconds again: stopped at two seconds, ended
    // at twelve, a second before the thirteen its size would have had.
    const stopped = await read(bigSig, utf8(big).byteLength)
    stopped.reply.send(utf8(big).subarray(0, 1))
    await travelled()
    pass(2_000)
    stopped.reply.send(utf8(big).subarray(1, 2))
    await travelled()
    pass(9_999)
    assert.equal(stopped.reply.signal.aborted, false, 'ten seconds from the last byte, not from the first')
    pass(1)
    assert.equal(stopped.reply.signal.aborted, true)
    assert.notEqual((await stopped.response).status, 200)
    assert.ok(!env.CONTENT.held.has(bigSig))
  })
})

test('the time a farm stream was given ends with that stream: the next farm host has only what is left of the walk\'s ten seconds', async (t) => {
  // A package with no `typescript` slot, on a farm of two hosts.
  const pkg = await packageFixture('two-hosts')
  const twoHosts = { ...INSTALLING_ZONE, 'hypercomb.com': { ...INSTALLING_ZONE['hypercomb.com'], farm: ['jwize.com', 'second.example'] } }
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': pkg.root }), twoHosts)
  await withHeldFarm(t, await farmMachine(pkg.files), async ({ replies, asked, pass }) => {
    /** Ask for `sig`: the first host declares `length`, the second never answers. */
    const read = async (sig, length) => {
      const first = replies[`https://jwize.com/${sig}`] = handReply({ length })
      const second = replies[`https://second.example/${sig}`] = handReply({ silent: true })
      const response = worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)
      await farmAsked(first, response)
      return { first, second, response }
    }

    // A miss hidden behind a 200 page that declares its length: the bucket
    // refuses the bytes at once, and the next host has the walk's ten seconds.
    const page = utf8('<html>this machine has no such file</html>')
    const hidden = await read(pkg.childBee, page.byteLength)
    hidden.first.send(page)
    hidden.first.close()
    await farmAsked(hidden.second, hidden.response)
    pass(9_999)
    assert.equal(hidden.second.signal.aborted, false)
    pass(1)
    assert.equal(hidden.second.signal.aborted, true, 'ten seconds for the walk, not eleven')
    assert.notEqual((await hidden.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.childBee))

    // The largest length a host may declare, broken off four seconds in: the
    // next host has the six seconds the walk has left, not 210.
    const broken = await read(pkg.dependency, 26_214_400)
    broken.first.send(utf8('x'))
    await travelled()
    pass(4_000)
    broken.first.reset()
    await farmAsked(broken.second, broken.response)
    pass(5_999)
    assert.equal(broken.second.signal.aborted, false)
    pass(1)
    assert.equal(broken.second.signal.aborted, true, 'what was left of the first ten seconds')
    assert.notEqual((await broken.response).status, 200)
    assert.ok(!env.CONTENT.held.has(pkg.dependency))

    // A stream that outlives the walk's ten seconds and then breaks leaves
    // the walk nothing: no later host is asked at all.
    const outlived = await read(pkg.bee, 26_214_400)
    for (const gap of [0, 4_000, 4_000, 4_000]) {
      pass(gap)
      outlived.first.send(utf8('x'))
      await travelled()
    }
    assert.equal(outlived.first.signal.aborted, false, 'twelve seconds in, the stream is still read')
    outlived.first.reset()
    // A walk that went on would wait on a host that never answers: fail, never hang.
    const ended = await Promise.race([outlived.response,
      outlived.second.asked.then(() => { throw new Error('the walk went on to the next host') })])
    assert.notEqual(ended.status, 200)
    assert.ok(!asked.includes(`https://second.example/${pkg.bee}`), 'the walk was over when the stream broke')
    assert.ok(!env.CONTENT.held.has(pkg.bee))
  })
})

test('on a heap mirror too: after one farm host\'s declared stream fails, a reply that declares no length is cut at the walk\'s ten seconds', async (t) => {
  const { env } = await fixture(undefined, FARMED)
  await withHeldFarm(t, () => new Response('missing', { status: 404 }), async ({ replies, pass }) => {
    for (const [at, length] of [33, 26_214_400].entries()) {
      const sig = await sha256(`a file asked of two mirrors ${at}`)
      // The first host declares `length` and sends less; the second declares none and stalls.
      const first = replies[`https://relay.pluginthematrix.io/${sig}`] = handReply({ length })
      const second = replies[`https://second.example/${sig}`] = handReply()
      const response = worker.fetch(new Request(`${APEX}/${sig}`), env)
      await farmAsked(first, response)
      first.send(utf8('short'))
      first.close()
      await farmAsked(second, response)
      second.send(utf8('s'))
      await travelled()
      pass(9_999)
      assert.equal(second.signal.aborted, false, `declared ${length}`)
      pass(1)
      assert.equal(second.signal.aborted, true, `declared ${length}: the one deadline, not the first host's size`)
      assert.equal((await response).status, 404)
      assert.ok(!env.CONTENT.held.has(sig))
    }
  })
})

test('before the stamp, the package the farm last published may be pulled — and the pool moves the moment the index names it', async () => {
  const pool = await sha256Hex('host:packages')
  const older = await packageFixture('older')
  const next = await packageFixture('next')
  const { env } = await installingFixture(await signedIndex({ 'install:essentials': older.root }, 1_800_000_000))
  for (const [sig, text] of Object.entries(older.files)) env.CONTENT.held.set(sig, utf8(text))
  await withUpstream(await farmMachine({ ...older.files, ...next.files }, next.root), async () => {
    // The publish's pull, files first and the root last — nothing names `next` yet.
    for (const sig of [next.childBee, next.dependency, next.child, next.bee, next.root]) {
      assert.equal((await worker.fetch(new Request(`https://hypercomb.com/${sig}`), env)).status, 200, sig)
    }
    const before = await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)
    assert.equal(await before.text(), `${older.root}\nessentials`, 'the pool keeps the signed, whole package')
    // The stamp: the pool names the new root at once, its files all here.
    env.CONTENT.held.set(`${await sha256Hex('hive:indexes')}/${pubkey}`,
      utf8(JSON.stringify(await signedIndex({ 'install:essentials': next.root }, 1_800_000_100))))
    const after = await worker.fetch(new Request(`https://hypercomb.com/content/${pool}/00000000`), env)
    assert.equal(await after.text(), `${next.root}\nessentials`)
    const served = await worker.fetch(new Request(`https://hypercomb.com/content/${next.root}`), env)
    assert.equal(await served.text(), next.files[next.root])
  })
})

test('the deployed config derives hypercomb.com\'s package from the followed publisher\'s channel, its misses read from the publisher\'s machine', () => {
  const raw = readFileSync(new URL('./wrangler.pluginthematrix.toml', import.meta.url), 'utf8')
  const bindings = JSON.parse(/^SITE_BINDINGS\s*=\s*'(.*)'\s*$/m.exec(raw)[1])
  const publisher = JSON.parse(readFileSync(new URL('../../hypercomb-essentials/src/sharing/install-publisher.json', import.meta.url), 'utf8'))
  const apex = bindings['hypercomb.com']
  assert.equal(apex.installs, publisher.channel)
  assert.equal(apex.publishers.find((p) => p.primary).pubkey, publisher.pubkey, 'the pool follows the key every install follows')
  // the machine's own name: jwize.com's apex is a front door on this worker
  // now, so reading it would come back here instead of reaching the machine
  assert.deepEqual(apex.farm, ['relay.pluginthematrix.io'])
  assert.deepEqual(bindings['jwize.com'].farm, ['relay.pluginthematrix.io'])
  assert.equal(bindings['jwize.com'].relay, 'relay.pluginthematrix.io')
})

// ── the shipped default meets at hypercomb.com (jwize 2026-10-11) ───────────
// "yes, open default on hypercomb.com": every install dials wss://hypercomb.com.
// On that ORIGIN_HOSTS apex only the upgrade, the NIP-11 answer and the
// meeting point's own path are the meeting point's; the card page, the tour
// and every other read stay the origin's, and the writes stay this worker's.

test('at hypercomb.com a dial and its NIP-11 go to the meeting point, the card page stays the origin\'s, writes stay here', async () => {
  const { env } = await originFixture()
  // The open default has a script of its own (hypercomb-meet-open); the coded
  // point's script must never hear a byte of it.
  const MEET = meetBinding()
  const CODED = meetBinding()
  Object.assign(env, { MEET_OPEN: MEET, MEET_OPEN_HOSTS: 'hypercomb.com', MEET: CODED, MEET_HOSTS: 'pluginthematrix.com' })
  const bytes = 'an upload at the default'
  const sig = await sha256Hex(bytes)
  await withUpstream(originPage, async (asked) => {
    // The shipped default dials with no code; an old meeting link's code rides along untouched.
    for (const [path, headers] of [['/', {}], ['/io', {}], ['/', { 'sec-websocket-protocol': 'hc-access.a-code-from-a-link' }]]) {
      const res = await worker.fetch(new Request(`https://hypercomb.com${path}`, { headers: { upgrade: 'websocket', connection: 'Upgrade', ...headers } }), env)
      assert.equal(await res.text(), 'from the meeting point', path)
    }
    assert.deepEqual(MEET.asked.map((a) => [new URL(a.url).host, a.protocol]),
      [['hypercomb.com', null], ['hypercomb.com', null], ['hypercomb.com', 'hc-access.a-code-from-a-link']])
    const info = await worker.fetch(new Request('https://hypercomb.com/', { headers: { accept: 'application/nostr+json' } }), env)
    assert.equal(await info.text(), 'from the meeting point', 'NIP-11 is the meeting point\'s')
    assert.equal(MEET.asked.length, 4)

    // Browsers — and anything that is not a NIP-11 ask — get the card page, from the origin, as it arrived.
    for (const [method, path, accept] of [['GET', '/', 'text/html,application/xhtml+xml,*/*;q=0.8'], ['HEAD', '/', 'text/html'],
      ['GET', '/', 'application/json'], ['GET', '/', '*/*'], ['GET', '/tour/', 'text/html'], ['GET', '/io', 'application/nostr+json']]) {
      const request = new Request(`https://hypercomb.com${path}`, { method, headers: { accept } })
      const res = await worker.fetch(request, env)
      assert.equal(res.status, 200, `${method} ${path} ${accept}`)
      if (method === 'GET') assert.equal(await res.text(), `origin ${path}`, `${path} ${accept}`)
      assert.equal(asked.at(-1).input, request, `${method} ${path} (${accept}) goes to the origin unchanged`)
    }
    assert.equal(MEET.asked.length, 4, 'no page read reached the meeting point')

    // NO DEFAULT HOST (jwize 2026-10-11: "we can't give hosting away for
    // free"): the meeting point keeps nobody's bytes. A stranger's signed PUT
    // at the default is refused, with AUTO_GRANT left unset as with "0"…
    const url = `https://hypercomb.com/${sig}`
    const putBy = async (key) => worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', key) }, body: bytes }), env)
    const stranger = await putBy(assessorKey)
    assert.equal(stranger.status, 403)
    assert.match(await stranger.text(), /own people only/)
    assert.ok(!env.CONTENT.held.has(sig), 'a stranger stores nothing at the default')
    // …while the host's own people write as before: its bound publisher…
    const put = await putBy(sk)
    assert.equal(put.status, 201)
    assert.ok(env.CONTENT.held.has(sig))
    // …and a friend the operator shares it with (HOST_FRIENDS).
    const friendBytes = 'a friend\'s upload at the default'
    const friendUrl = `https://hypercomb.com/${await sha256Hex(friendBytes)}`
    const friendPut = await worker.fetch(new Request(friendUrl, { method: 'PUT', headers: { authorization: await nip98(friendUrl, 'PUT', assessorKey) }, body: friendBytes }),
      { ...env, HOST_FRIENDS: assessor })
    assert.equal(friendPut.status, 201)
    assert.equal(MEET.asked.length, 4, 'bytes never go to the meeting point')
    assert.ok(!asked.some((a) => a.method === 'PUT'), 'nor to the origin')
    assert.equal(CODED.asked.length, 0, 'nothing at the open default reached the coded script')
  })
})

test('open and coded meeting hosts go to their own scripts, and an open host never falls to the coded one', async () => {
  const { env } = await fixture()
  const OPEN = meetBinding()
  const CODED = meetBinding()
  const dial = (host, bindings) => worker.fetch(new Request(`https://${host}/`, { headers: { upgrade: 'websocket', connection: 'Upgrade' } }), { ...env, ...bindings })
  const both = { MEET_OPEN: OPEN, MEET: CODED, MEET_OPEN_HOSTS: 'hypercomb.com', MEET_HOSTS: 'pluginthematrix.com' }
  assert.equal(await (await dial('hypercomb.com', both)).text(), 'from the meeting point')
  assert.equal(await (await dial('pluginthematrix.com', both)).text(), 'from the meeting point')
  assert.deepEqual(OPEN.asked.map((a) => new URL(a.url).host), ['hypercomb.com'])
  assert.deepEqual(CODED.asked.map((a) => new URL(a.url).host), ['pluginthematrix.com'])
  // A host named in both lists is open — never the coded script's.
  await dial('hypercomb.com', { ...both, MEET_HOSTS: 'pluginthematrix.com,hypercomb.com' })
  assert.equal(OPEN.asked.length, 2)
  assert.equal(CODED.asked.length, 1)
  // With its binding missing, an open host is no meeting host at all.
  const unbound = await dial('hypercomb.com', { MEET: CODED, MEET_OPEN_HOSTS: 'hypercomb.com', MEET_HOSTS: 'pluginthematrix.com,hypercomb.com' })
  assert.notEqual(await unbound.text(), 'from the meeting point')
  assert.equal(CODED.asked.length, 1, 'the coded script never hears an open host')
})

test('the deployed config forwards hypercomb.com\'s dials and keeps its pages on the origin', () => {
  const config = readFileSync(new URL('./wrangler.pluginthematrix.toml', import.meta.url), 'utf8')
    .split('\n').filter((line) => !line.trim().startsWith('#')).join('\n')
  const list = (name) => (new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, 'm').exec(config)?.[1] ?? '').split(/[\s,]+/).filter(Boolean)
  assert.deepEqual(list('MEET_OPEN_HOSTS'), ['hypercomb.com'], 'the shipped default is open, in its own script')
  assert.deepEqual(list('MEET_HOSTS'), ['pluginthematrix.com'], 'the coded point keeps its door')
  // Each binding names its own script (commented until the script exists).
  const raw = readFileSync(new URL('./wrangler.pluginthematrix.toml', import.meta.url), 'utf8')
  assert.match(raw, /binding = "MEET_OPEN"\s*\n#?\s*service = "hypercomb-meet-open"/)
  assert.match(raw, /binding = "MEET"\s*\n#?\s*service = "hypercomb-meet"\s*$/m)
  assert.ok(list('ORIGIN_HOSTS').includes('hypercomb.com'), 'the card page at / stays the origin\'s')
  assert.match(config, /\{\s*pattern\s*=\s*"hypercomb\.com\/\*"\s*,\s*zone_name\s*=\s*"hypercomb\.com"\s*\}/, 'the apex reaches this worker by its zone route')
})

// ── the host keeps bytes for its own people (jwize 2026-10-11) ──────────────
// "we can't give hosting away for free": AUTO_GRANT is off unless the
// deployment says "1", and a host keeps bytes for its people — its zones'
// operators, its bound publishers and HOST_FRIENDS — at PEOPLE_QUOTA_BYTES at
// least. A grant a key already holds keeps working until its own expiry and
// is never re-minted. Nothing is deleted.

/** A heap whose ledger rows read back, as R2's do (contentBag's objects have
 *  no text(), so a row it holds is never read). */
function ledgerBag(held = new Map()) {
  const bag = contentBag(held)
  const get = bag.get
  bag.get = async (key) => {
    const object = await get(key)
    return object && { ...object, text: async () => new TextDecoder().decode(held.get(key)) }
  }
  return bag
}

/** GET /grant at `host`, NIP-98 signed by `key`: the JSON it answers. */
async function grantAt(env, host, key = sk) {
  const url = `https://${host}/grant`
  const res = await worker.fetch(new Request(url, { headers: { authorization: await nip98(url, 'GET', key) } }), env)
  assert.equal(res.status, 200)
  return res.json()
}

/** A signed PUT /<sig> of `bytes` at `host` by `key`. */
async function putBytes(env, host, bytes, key = sk) {
  const url = `https://${host}/${await sha256Hex(bytes)}`
  const res = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', key) }, body: bytes }), env)
  return { status: res.status, text: (await res.text()).trim() }
}

/** HEAD /upload — the BUD-06 preflight, BUD-02 signed by `key`. */
async function preflight(env, host, bytes, key = sk) {
  const sig = await sha256Hex(bytes)
  const at = Math.floor(Date.now() / 1000)
  const event = { pubkey: pubOf(key), created_at: at, kind: 24242, tags: [['t', 'upload'], ['x', sig], ['expiration', String(at + 60)]], content: '' }
  event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
  event.sig = hex(schnorr.sign(event.id, key))
  const res = await worker.fetch(new Request(`https://${host}/upload`, { method: 'HEAD',
    headers: { authorization: 'Nostr ' + btoa(JSON.stringify(event)), 'x-sha-256': sig, 'x-content-length': String(bytes.length) } }), env)
  return res.status
}

const grantsMember = async (key) => `${await sha256Hex('host:grants')}/${key}`
async function ledgerRow(env, key) {
  const raw = env.CONTENT.held.get(await grantsMember(key))
  return raw ? JSON.parse(new TextDecoder().decode(raw)) : null
}
async function holdRow(env, key, row) {
  env.CONTENT.held.set(await grantsMember(key), enc(JSON.stringify(row)))
}

const peopleEnv = (extra = {}) => ({ SITE_BINDINGS: JSON.stringify(ONE_ZONE), CONTENT: ledgerBag(), ...extra })
const WRITE_FACE = 'content.pluginthematrix.com'
const GIB = 1_073_741_824
const nowSeconds = () => Math.floor(Date.now() / 1000)

test('with AUTO_GRANT unset or "0" a stranger stores nothing and is minted nothing; only "1" brings the guest list back', async () => {
  const strangerKey = keyOf(31)
  const stranger = pubOf(strangerKey)
  const bytes = 'a stranger asks to be kept'
  for (const autoGrant of [undefined, '0', '', ' 0 ', 'true']) {
    const env = peopleEnv(autoGrant === undefined ? {} : { AUTO_GRANT: autoGrant })
    const refused = await putBytes(env, WRITE_FACE, bytes, strangerKey)
    assert.equal(refused.status, 403, String(autoGrant))
    assert.match(refused.text, /own people only/)
    assert.equal(await ledgerRow(env, stranger), null, 'no grant minted')
    assert.equal(env.CONTENT.held.has(await sha256Hex(bytes)), false, 'no byte stored')
    assert.equal(await preflight(env, WRITE_FACE, bytes, strangerKey), 403, 'the preflight says so before a byte is sent')
    assert.deepEqual(await grantAt(env, WRITE_FACE, strangerKey), { state: 'none', quotaBytes: 0, usedBytes: 0, expiresAt: null, autoGrant: false })
  }
  const open = peopleEnv({ AUTO_GRANT: '1', DEFAULT_QUOTA_BYTES: '4096' })
  assert.equal(await preflight(open, WRITE_FACE, bytes, strangerKey), 200)
  assert.equal((await putBytes(open, WRITE_FACE, bytes, strangerKey)).status, 201)
  assert.equal((await ledgerRow(open, stranger)).quotaBytes, 4096)
})

test('a bound publisher and a zone operator are kept with AUTO_GRANT "0": the people allowance, per window', async () => {
  const env = peopleEnv({ AUTO_GRANT: '0' })
  const before = nowSeconds()
  const bytes = 'a bound publisher shares a tile'
  assert.deepEqual(await putBytes(env, WRITE_FACE, bytes), { status: 201, text: `stored ${await sha256Hex(bytes)}` })
  const row = await ledgerRow(env, pubkey)
  assert.equal(row.quotaBytes, GIB)
  assert.equal(row.usedBytes, bytes.length)
  assert.ok(row.expiresAt >= before + 90 * 86_400)
  // Inside its window a held row is lifted, never lowered, its use carried
  // and its window kept as it is.
  const window = before + 3_600
  await holdRow(env, pubkey, { quotaBytes: 2 * GIB, usedBytes: 500, expiresAt: window })
  const inside = 'kept inside the window'
  assert.equal((await putBytes(env, WRITE_FACE, inside)).status, 201)
  assert.deepEqual(await ledgerRow(env, pubkey), { quotaBytes: 2 * GIB, usedBytes: 500 + inside.length, expiresAt: window })
  // A LAPSED window refills, as the guest list did — never a lifetime cap on
  // the host's own people: an expired, nearly full row uploads again.
  await holdRow(env, pubkey, { quotaBytes: 100 * 1_048_576, usedBytes: GIB - 10, expiresAt: before - 10 })
  const again = 'kept past an expired window'
  assert.equal((await putBytes(env, WRITE_FACE, again)).status, 201)
  const lifted = await ledgerRow(env, pubkey)
  assert.equal(lifted.quotaBytes, GIB)
  assert.equal(lifted.usedBytes, again.length)
  assert.ok(lifted.expiresAt >= before + 90 * 86_400)
  // A zone's operator is one of the host's people, its record verified or not.
  const operatorKey = keyOf(32)
  const operated = peopleEnv({ SITE_OPERATORS: JSON.stringify({ 'operated.example': pubOf(operatorKey) }) })
  assert.equal((await putBytes(operated, WRITE_FACE, 'an operator keeps its zone', operatorKey)).status, 201)
  // The people allowance is a ceiling too.
  const over = await putBytes(peopleEnv({ PEOPLE_QUOTA_BYTES: '8' }), WRITE_FACE, 'more than eight bytes')
  assert.equal(over.status, 403)
  assert.match(over.text, /quota used up/)
})

test('HOST_FRIENDS: each listed key is kept, in any case; anything that is not a key is ignored', async () => {
  const friendKey = keyOf(33)
  const env = peopleEnv({ HOST_FRIENDS: ` ${pubOf(friendKey).toUpperCase()} ,not-a-key,, ${'z'.repeat(64)}, ${'0'.repeat(63)}` })
  assert.equal((await putBytes(env, WRITE_FACE, 'a friend shares the host', friendKey)).status, 201)
  assert.equal((await ledgerRow(env, pubOf(friendKey))).quotaBytes, GIB)
  assert.equal((await grantAt(env, WRITE_FACE, friendKey)).state, 'active')
  const notListed = await putBytes(env, WRITE_FACE, 'a friend of a friend', keyOf(34))
  assert.equal(notListed.status, 403)
  assert.match(notListed.text, /own people only/)
})

test('a grant a stranger already holds keeps working until its own expiry, and is never re-minted', async () => {
  const strangerKey = keyOf(35)
  const stranger = pubOf(strangerKey)
  const env = peopleEnv()
  const expiresAt = nowSeconds() + 3_600
  await holdRow(env, stranger, { quotaBytes: 100, usedBytes: 10, expiresAt })
  const inside = 'still inside my window'
  assert.equal((await putBytes(env, WRITE_FACE, inside, strangerKey)).status, 201)
  const used = { quotaBytes: 100, usedBytes: 10 + inside.length, expiresAt }
  assert.deepEqual(await ledgerRow(env, stranger), used, 'counted, never extended')
  assert.deepEqual(await grantAt(env, WRITE_FACE, strangerKey), { state: 'active', ...used })
  // Past its own expiry the door is shut, and nothing is minted in its place.
  const expired = await later(3_601_000, () => putBytes(env, WRITE_FACE, 'after my window closed', strangerKey))
  assert.equal(expired.status, 403)
  assert.match(expired.text, /expired/)
  assert.deepEqual(await ledgerRow(env, stranger), used, 'the row is as it was: not re-minted, not deleted')
  assert.equal(env.CONTENT.held.has(await sha256Hex('after my window closed')), false)
  assert.ok(env.CONTENT.held.has(await sha256Hex(inside)), 'what it stored stays')
  assert.deepEqual(await later(3_601_000, () => grantAt(env, WRITE_FACE, strangerKey)),
    { state: 'expired', quotaBytes: 0, usedBytes: 0, expiresAt: null, autoGrant: false })
  // A row that had already lapsed is refused the same way.
  const lapsedKey = keyOf(36)
  const lapsed = { quotaBytes: 100, usedBytes: 0, expiresAt: nowSeconds() - 1 }
  await holdRow(env, pubOf(lapsedKey), lapsed)
  const refused = await putBytes(env, WRITE_FACE, 'a lapsed guest comes back', lapsedKey)
  assert.equal(refused.status, 403)
  assert.match(refused.text, /expired/)
  assert.deepEqual(await ledgerRow(env, pubOf(lapsedKey)), lapsed)
})

test('a raised row ends with its listing: an unlisted claimant or a dropped friend holding 1 GiB stands at the guest ceiling', async () => {
  const formerKey = keyOf(37)
  const former = pubOf(formerKey)
  const env = peopleEnv({ DEFAULT_QUOTA_BYTES: '8' })
  // A claim-era (or friend-era) row: 1 GiB, unused, weeks left in its window.
  const expiresAt = nowSeconds() + 80 * 86_400
  await holdRow(env, former, { quotaBytes: GIB, usedBytes: 0, expiresAt })
  const refused = await putBytes(env, WRITE_FACE, 'five thousand bytes, say', formerKey)
  assert.equal(refused.status, 403)
  assert.match(refused.text, /quota used up/)
  assert.deepEqual(await grantAt(env, WRITE_FACE, formerKey), { state: 'active', quotaBytes: 8, usedBytes: 0, expiresAt })
  assert.deepEqual(await ledgerRow(env, former), { quotaBytes: GIB, usedBytes: 0, expiresAt }, 'nothing written, nothing deleted')
  // Inside the guest ceiling it still stores, until its own expiry.
  assert.equal((await putBytes(env, WRITE_FACE, 'tiny', formerKey)).status, 201)
  // Listed again, the people allowance is back.
  const relisted = peopleEnv({ DEFAULT_QUOTA_BYTES: '8', HOST_FRIENDS: former, CONTENT: env.CONTENT })
  assert.equal((await putBytes(relisted, WRITE_FACE, 'five thousand bytes, say', formerKey)).status, 201)
})

test('GET /grant says what an upload would be told, and reading mints nothing', async () => {
  const env = peopleEnv({ PEOPLE_QUOTA_BYTES: '2048' })
  const before = nowSeconds()
  const fresh = await grantAt(env, WRITE_FACE)
  assert.equal(fresh.state, 'active')
  assert.equal(fresh.quotaBytes, 2048)
  assert.equal(fresh.usedBytes, 0)
  assert.ok(fresh.expiresAt >= before + 90 * 86_400)
  assert.equal(await ledgerRow(env, pubkey), null, 'reading writes no row')
  const bytes = 'twenty-one bytes long'
  await putBytes(env, WRITE_FACE, bytes)
  assert.equal((await grantAt(env, WRITE_FACE)).usedBytes, bytes.length)
  // At the zone root too, and a blank allowance var is the default, never zero.
  assert.equal((await grantAt(peopleEnv({ PEOPLE_QUOTA_BYTES: '' }), 'pluginthematrix.com')).quotaBytes, GIB)
})

// CLOSED (jwize, 2026-11-14 — ends 2026-10-12's "leave it open until it is
// adopted"): no stranger's key is minted a grant on either script, and both
// keep the same friends, since they share one bucket and one ledger.
test('both byte hosts are closed: AUTO_GRANT "0", the same friends on both, 1 GiB for the host people', () => {
  const friends = new Set()
  for (const file of ['./wrangler.pluginthematrix.toml', './wrangler.toml']) {
    const config = readFileSync(new URL(file, import.meta.url), 'utf8').split('\n').filter((line) => !line.trim().startsWith('#')).join('\n')
    const value = (name) => new RegExp(`^${name}\\s*=\\s*"([^"]*)"`, 'm').exec(config)?.[1]
    assert.equal(value('AUTO_GRANT'), '0', file)
    const listed = String(value('HOST_FRIENDS') ?? '').split(',').filter(Boolean)
    assert.ok(listed.length > 0 && listed.every((key) => /^[0-9a-f]{64}$/.test(key)), file)
    friends.add(listed.sort().join(','))
    assert.equal(value('PEOPLE_QUOTA_BYTES'), '1073741824', file)
  }
  assert.equal(friends.size, 1, 'both scripts list the same friends')
})

// ── swarm room pools (documentation/swarm-pools.md) ──────────────────────────

/** A room member: kind 30567, signed by `key`, tagged with its pool. */
async function roomMember(pool, head, key = sk) {
  const event = { pubkey: pubOf(key), created_at: nowSeconds(), kind: 30567, tags: [['pool', pool], ['head', head]], content: '' }
  event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
  event.sig = hex(schnorr.sign(event.id, key))
  return JSON.stringify(event)
}

async function putMember(env, pool, body, key = sk, name) {
  const url = `https://${WRITE_FACE}/${pool}/${name ?? await sha256Hex(body)}`
  const res = await worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', key) }, body }), env)
  return { status: res.status, text: (await res.text()).trim() }
}

test('a room is a pool: an admitted key writes its signed member, anyone holding the address lists and reads it', async () => {
  const env = peopleEnv({ AUTO_GRANT: '1', DEFAULT_QUOTA_BYTES: '4096' })
  const pool = await sha256Hex('swarm:lecture\0a-secret\0hypercomb.com')
  const member = await roomMember(pool, 'c'.repeat(64))
  const name = await sha256Hex(member)
  assert.deepEqual(await putMember(env, pool, member), { status: 201, text: `member ${name}` })
  assert.equal((await putMember(env, pool, member)).status, 200, 'the same member again is already held')

  const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/`), env)
  assert.equal(listing.status, 200)
  assert.equal(await listing.text(), `${name}\n`)
  const read = await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/${name}`), env)
  assert.equal(read.status, 200)
  assert.equal(await read.text(), member)

  // An address nobody wrote to is not a pool at all.
  const unknown = await worker.fetch(new Request(`https://${WRITE_FACE}/${'d'.repeat(64)}/`), env)
  assert.equal(unknown.status, 404)
})

test('a room member is refused unless it is the caller\'s own claim on this pool, from a key the host keeps', async () => {
  const pool = await sha256Hex('swarm:lecture\0a-secret\0hypercomb.com')
  const open = () => peopleEnv({ AUTO_GRANT: '1', DEFAULT_QUOTA_BYTES: '4096' })
  const head = 'c'.repeat(64)

  const otherPool = await roomMember(await sha256Hex('swarm:elsewhere'), head)
  assert.equal((await putMember(open(), pool, otherPool)).status, 400, 'tagged with another pool')

  const theirs = await roomMember(pool, head, keyOf(7))
  assert.equal((await putMember(open(), pool, theirs)).status, 403, 'signed by another key than the caller')

  const mine = await roomMember(pool, head)
  assert.equal((await putMember(open(), pool, mine, sk, 'e'.repeat(64))).status, 400, 'bytes that do not hash to their name')

  const closed = peopleEnv({ AUTO_GRANT: '0' })
  const strangerKey = keyOf(31)
  const stranger = await roomMember(pool, head, strangerKey)
  const refused = await putMember(closed, pool, stranger, strangerKey)
  assert.equal(refused.status, 403, 'a key this host does not keep')
  assert.match(refused.text, /own people only/)

  const packages = await sha256Hex('host:packages')
  assert.equal((await putMember(open(), packages, await roomMember(packages, head))).status, 403, 'never into a pool the host lists')

  // Nor into a pool only the host writes, while it is still empty and
  // unlisted: a member there would list as a room, and be read as a plan.
  const plans = await sha256Hex('host:plans')
  const plantedEnv = open()
  const planted = await putMember(plantedEnv, plans, await roomMember(plans, head))
  assert.equal(planted.status, 403, 'never into the plans pool')
  assert.match(planted.text, /belongs to the host/)
  assert.equal((await worker.fetch(new Request(`https://${WRITE_FACE}/${plans}/`), plantedEnv)).status, 404, 'and the address is still no pool')

  const env = open()
  const bag = await sha256Hex('a door bag')
  env.CONTENT.held.set(`${bag}/00000001`, enc('a marker'))
  assert.equal((await putMember(env, bag, await roomMember(bag, head))).status, 403, 'never into an address holding anything but members')
})

// A deep link into a site is answered at its own path. The asset store holds
// no file at `/2026-10-14` and answers a 307 to `/` (not a 404); passing that
// through dropped the route, and every shared link to a page opened the site's
// front page instead (minutes.hypercomb.com, 2026-10-15).
test('a deep link into a site serves the shell at that path — a redirect from the asset store is a miss, not an answer', async () => {
  const { env, assetRequests } = await fixture()
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async (request) => {
    const path = new URL(request.url).pathname
    assetRequests.push(path)
    // The store serves the shell at `/` and redirects everything it does not
    // hold — `/index.html` included — to `/`.
    if (path === '/') return new Response(shell, { headers: { 'content-type': 'text/html' } })
    return new Response(null, { status: 307, headers: { Location: '/' } })
  }
  const response = await worker.fetch(page('https://revolucion.pluginthematrix.com/2026-10-14'), env)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('location'), null)
  const html = await response.text()
  assert(html.includes('<meta property="og:url" content="https://revolucion.pluginthematrix.com/2026-10-14">'))
  assert(pages(assetRequests).includes('/'), 'the shell was fetched for the asked path')
})

// The edge is a third party too: with Web Analytics on a zone, Cloudflare
// appends its beacon (static.cloudflareinsights.com) to every HTML answer it
// proxies. `no-transform` is the directive it documents as leaving a response
// alone, so every page leaves with it — and nothing else does.
test('every page leaves with no-transform — the edge may not rewrite it into a third-party request', async () => {
  const { env } = await fixture(await signedIndex({ pluginthematrix: head, revolucion: head }))
  const shell = '<!doctype html><html><head><title>x</title></head><body></body></html>'
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=0, must-revalidate' } })
  // The visitor document.
  const document = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), env)
  assert.equal(document.status, 200)
  assert.match(document.headers.get('content-type'), /^text\/html/)
  assert.equal(document.headers.get('cache-control'), 'no-store, no-transform')
  // The page a door does not hold.
  const { env: one } = await fixture(await signedIndex({ pluginthematrix: head }))
  const missing = await worker.fetch(page('https://revolucion.pluginthematrix.com/'), one)
  assert.equal(missing.status, 404)
  assert.match(missing.headers.get('content-type'), /^text\/html/)
  assert.equal(missing.headers.get('cache-control'), 'no-store, no-transform')
  // A page already carrying it is left as it is.
  env.ASSETS.fetch = async () => new Response(shell, { headers: { 'content-type': 'text/html', 'cache-control': 'no-transform' } })
  const carried = await worker.fetch(new Request('https://revolucion.pluginthematrix.com/x.html'), env)
  assert.equal((carried.headers.get('cache-control').match(/no-transform/g) || []).length, 1, 'said once')
  // Machine answers are not pages: untouched.
  const registry = await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)
  assert.match(registry.headers.get('content-type'), /json/)
  assert.equal(registry.headers.get('cache-control'), 'no-store')
})

// ── the calendar (documentation/calendar-events.md) ──────────────────────────

const EVENTS_POOL = await sha256Hex('calendar:events')
const eventRecordText = (date, host = 'meetups.pluginthematrix.com') =>
  JSON.stringify({ v: 1, kind: 'event', title: 'Hypercomb Meetup', date, where: 'Yaletown, Vancouver', series: 'meetups', host, at: 1 })

/** An operator's zone whose signed index lists calendar:events, holding `held`. */
async function calendarEnv(held = new Map(), extraRoots = {}) {
  const index = await signedIndex(extraRoots, 1_800_000_000, undefined, undefined, { listed: ['calendar:events'] })
  return {
    SITE_BINDINGS: JSON.stringify(ONE_ZONE),
    SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubkey }),
    HIVES: kvMap(new Map([[pubkey, JSON.stringify(index)]])),
    CONTENT: contentBag(held),
  }
}

/** The organizer's index naming its meetings and opening their lists. */
async function organizerPuts(env, roots, at = 1_800_000_200) {
  const url = `https://content.hypercomb.com/${INDEXES}/${pubkey}`
  const body = JSON.stringify(await signedIndex(roots, at, undefined, undefined, { listed: ['calendar:events'] }))
  return worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT') }, body }), env)
}

/** A visitor's rsvp: kind 30568, signed by `key`, tagged for its pool and event. */
async function rsvpClaim(pool, event, key, { name = 'Jaime', going = 'yes' } = {}) {
  const evt = { pubkey: pubOf(key), created_at: nowSeconds(), kind: 30568, tags: [['pool', pool], ['event', event], ['name', name], ['going', going]], content: '' }
  evt.id = await sha256Hex(JSON.stringify([0, evt.pubkey, evt.created_at, evt.kind, evt.tags, evt.content]))
  evt.sig = hex(schnorr.sign(evt.id, key))
  return JSON.stringify(evt)
}

/** PUT /<pool>/<member> with NO authorization — the stranger's write. */
async function putRsvp(env, pool, body, name) {
  const res = await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/${name ?? await sha256Hex(body)}`, { method: 'PUT', body }), env)
  return { status: res.status, text: (await res.text()).trim() }
}

test('an index naming event:<sig> puts the meeting in the calendar pool, and rsvp:<sig> opens its list at its own address', async () => {
  const record = eventRecordText('2026-10-24')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  const response = await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })
  assert.equal(response.status, 200)
  assert(env.CONTENT.held.has(`${EVENTS_POOL}/${sig}`), 'the meeting is a member of calendar:events, named by its record')
  const rsvpPool = await sha256Hex(`rsvp:${sig}`)
  assert(env.CONTENT.held.has(`${await sha256Hex('rsvp:pools')}/${rsvpPool}`), 'and its rsvp pool is named among the rsvp pools')

  // The calendar is listed where its operator lists it; the rsvp pool is listed at its address, empty.
  const calendar = await worker.fetch(new Request(`https://${WRITE_FACE}/${EVENTS_POOL}/`), env)
  assert.equal(calendar.status, 200)
  assert.equal(await calendar.text(), `${sig}\n`)
  const list = await worker.fetch(new Request(`https://${WRITE_FACE}/${rsvpPool}/`), env)
  assert.equal(list.status, 200)
  assert.equal(await list.text(), '')
  // An rsvp pool nobody opened is no pool at all.
  const unopened = await worker.fetch(new Request(`https://${WRITE_FACE}/${await sha256Hex('rsvp:' + 'b'.repeat(64))}/`), env)
  assert.equal(unopened.status, 404)
})

/** A meeting record with other fields, for the replacement and same-day cases. */
const eventRecordWith = (date, fields = {}) =>
  JSON.stringify({ v: 1, kind: 'event', title: 'Hypercomb Meetup', date, where: 'Yaletown, Vancouver', series: 'meetups', host: 'meetups.pluginthematrix.com', ...fields, at: fields.at ?? 1 })

test('a meeting that names the one it replaces takes its place on the calendar — the old record leaves, and an index still naming it never lists it again', async () => {
  const wrong = eventRecordWith('2026-10-31', { time: '09:15', ends: '11:00', at: 1 })
  const wrongSig = await sha256Hex(wrong)
  const right = eventRecordWith('2026-10-31', { time: '09:30', ends: '10:45', replaces: wrongSig, at: 2 })
  const rightSig = await sha256Hex(right)
  const env = await calendarEnv(new Map([[wrongSig, enc(wrong)], [rightSig, enc(right)]]))

  // The wrong one was listed first, as it was.
  assert.equal((await organizerPuts(env, { [`event:${wrongSig}`]: wrongSig, [`rsvp:${wrongSig}`]: wrongSig })).status, 200)
  assert(env.CONTENT.held.has(`${EVENTS_POOL}/${wrongSig}`))

  // The index names BOTH (the old key still stands there): only the newer is on the calendar.
  assert.equal((await organizerPuts(env, {
    [`event:${wrongSig}`]: wrongSig, [`event:${rightSig}`]: rightSig, [`rsvp:${rightSig}`]: rightSig,
  }, 1_800_000_201)).status, 200)
  assert(!env.CONTENT.held.has(`${EVENTS_POOL}/${wrongSig}`), 'the replaced meeting left the calendar')
  assert(env.CONTENT.held.has(`${EVENTS_POOL}/${rightSig}`), 'the replacement is on it')
  const calendar = await worker.fetch(new Request(`https://${WRITE_FACE}/${EVENTS_POOL}/`), env)
  assert.equal(await calendar.text(), `${rightSig}\n`)

  // A later index write — any publish — does not list the old one again.
  assert.equal((await organizerPuts(env, { [`event:${wrongSig}`]: wrongSig, [`event:${rightSig}`]: rightSig }, 1_800_000_202)).status, 200)
  assert(!env.CONTENT.held.has(`${EVENTS_POOL}/${wrongSig}`), 'still not listed')
  // The record itself is untouched: nothing is deleted from the heap, only unlisted.
  assert(env.CONTENT.held.has(wrongSig), 'the old record is still held by its signature')
})

test('two different meetings on one day both stay — only an explicit replacement removes a record', async () => {
  const meetup = eventRecordWith('2026-10-31', { time: '09:30', ends: '10:45', at: 1 })
  const focus = eventRecordWith('2026-10-31', { title: 'Focus group', time: '11:00', ends: '12:00', at: 2 })
  const meetupSig = await sha256Hex(meetup)
  const focusSig = await sha256Hex(focus)
  const env = await calendarEnv(new Map([[meetupSig, enc(meetup)], [focusSig, enc(focus)]]))
  assert.equal((await organizerPuts(env, {
    [`event:${meetupSig}`]: meetupSig, [`event:${focusSig}`]: focusSig, [`rsvp:${meetupSig}`]: meetupSig, [`rsvp:${focusSig}`]: focusSig,
  })).status, 200)
  assert(env.CONTENT.held.has(`${EVENTS_POOL}/${meetupSig}`) && env.CONTENT.held.has(`${EVENTS_POOL}/${focusSig}`))
  // Each has its own list, so each week and each meeting starts empty.
  assert(env.CONTENT.held.has(`${await sha256Hex('rsvp:pools')}/${await sha256Hex(`rsvp:${meetupSig}`)}`))
  assert(env.CONTENT.held.has(`${await sha256Hex('rsvp:pools')}/${await sha256Hex(`rsvp:${focusSig}`)}`))
})

test('a record that names itself, or names nothing it could replace, removes nothing', async () => {
  const self = eventRecordWith('2026-10-31', { at: 1 })
  const selfSig = await sha256Hex(self)
  const odd = eventRecordWith('2026-11-07', { replaces: 'not-a-signature', at: 2 })
  const oddSig = await sha256Hex(odd)
  const other = eventRecordWith('2026-11-14', { at: 3 })
  const otherSig = await sha256Hex(other)
  const selfNamed = eventRecordWith('2026-11-21', { replaces: otherSig, at: 4 })
  const env = await calendarEnv(new Map([[selfSig, enc(self)], [oddSig, enc(odd)], [otherSig, enc(other)]]))
  assert.equal((await organizerPuts(env, { [`event:${selfSig}`]: selfSig, [`event:${oddSig}`]: oddSig, [`event:${otherSig}`]: otherSig })).status, 200)
  for (const sig of [selfSig, oddSig, otherSig]) assert(env.CONTENT.held.has(`${EVENTS_POOL}/${sig}`), 'all three stay listed')
  assert.equal(await sha256Hex(selfNamed) === otherSig, false)
})

test('a stranger joins a meeting with their own signed claim, no grant asked; the claim is read back and the list names it', async () => {
  const record = eventRecordText('2026-10-24')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 200)
  const pool = await sha256Hex(`rsvp:${sig}`)
  const stranger = keyOf(31)
  const claim = await rsvpClaim(pool, sig, stranger)
  const name = await sha256Hex(claim)
  assert.deepEqual(await putRsvp(env, pool, claim), { status: 201, text: `member ${name}` })
  assert.equal((await putRsvp(env, pool, claim)).status, 200, 'the same claim again is already held')
  const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/`), env)
  assert.equal(await listing.text(), `${name}\n`)
  const read = await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/${name}`), env)
  assert.equal(read.status, 200)
  assert.equal(await read.text(), claim)
  // A second person, and a change of mind, are further members: readers take each key's newest.
  const other = await rsvpClaim(pool, sig, keyOf(32), { name: 'Pavlos' })
  assert.equal((await putRsvp(env, pool, other)).status, 201)
  const changed = await rsvpClaim(pool, sig, stranger, { going: 'no' })
  assert.equal((await putRsvp(env, pool, changed)).status, 201)
  assert.equal((await (await worker.fetch(new Request(`https://${WRITE_FACE}/${pool}/`), env)).text()).trim().split('\n').length, 3)
})

test('an rsvp is refused unless it is a signed claim on this pool\'s event with a name and an answer — and only into a list someone opened', async () => {
  const record = eventRecordText('2026-10-24')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 200)
  const pool = await sha256Hex(`rsvp:${sig}`)
  const key = keyOf(31)

  assert.equal((await putRsvp(env, pool, await rsvpClaim(pool, 'c'.repeat(64), key))).status, 400, 'another event than the pool is for')
  assert.equal((await putRsvp(env, pool, await rsvpClaim(await sha256Hex('rsvp:' + 'c'.repeat(64)), sig, key))).status, 400, 'tagged with another pool')
  assert.equal((await putRsvp(env, pool, await rsvpClaim(pool, sig, key, { name: '' }))).status, 400, 'no name')
  assert.equal((await putRsvp(env, pool, await rsvpClaim(pool, sig, key, { name: 'x'.repeat(49) }))).status, 400, 'a name too long')
  assert.equal((await putRsvp(env, pool, await rsvpClaim(pool, sig, key, { going: 'maybe' }))).status, 400, 'an answer that is not yes or no')
  const good = await rsvpClaim(pool, sig, key)
  assert.equal((await putRsvp(env, pool, good, 'e'.repeat(64))).status, 400, 'bytes that do not hash to their name')
  const forged = JSON.stringify({ ...JSON.parse(good), sig: 'f'.repeat(128) })
  assert.equal((await putRsvp(env, pool, forged)).status, 401, 'a signature that does not verify')
  assert.equal((await putRsvp(env, pool, 'x'.repeat(2049))).status, 413, 'more than a claim')
  // A list nobody opened is a room, and a room takes only an admitted key's word.
  const closed = await sha256Hex('rsvp:' + 'd'.repeat(64))
  assert.equal((await putRsvp(env, closed, await rsvpClaim(closed, 'd'.repeat(64), key))).status, 401)
  // The good claim still lands.
  assert.equal((await putRsvp(env, pool, good)).status, 201)
})

test('the calendar picks up what the community lists: a peer\'s events join this pool when they hash to their names and are events', async () => {
  const mine = eventRecordText('2026-10-24')
  const mineSig = await sha256Hex(mine)
  const theirs = eventRecordText('2026-10-25', 'peer.example')
  const theirsSig = await sha256Hex(theirs)
  const forgedSig = 'a'.repeat(64)
  const notAnEvent = JSON.stringify({ kind: 'something-else' })
  const notAnEventSig = await sha256Hex(notAnEvent)
  const hostRecord = JSON.stringify({ kind: 'visual:host:artifact', meaning: 'host:peer.example', payload: { zone: 'peer.example' } })
  const env = await calendarEnv(new Map([
    [mineSig, enc(mine)],
    [`${await sha256Hex('community:hosts')}/${await sha256Hex(hostRecord)}`, enc(hostRecord)],
  ]))
  assert.equal((await organizerPuts(env, { [`event:${mineSig}`]: mineSig })).status, 200)

  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const { hostname, pathname } = new URL(String(url))
    asked.push(`${hostname}${pathname}`)
    if (hostname !== 'peer.example') return new Response('', { status: 404 })
    if (pathname === `/${EVENTS_POOL}/`) return new Response([theirsSig, forgedSig, notAnEventSig].join('\n') + '\n')
    if (pathname === `/${theirsSig}`) return new Response(theirs)
    if (pathname === `/${forgedSig}`) return new Response('not the bytes this name promises')
    if (pathname === `/${notAnEventSig}`) return new Response(notAnEvent)
    return new Response('', { status: 404 })
  }
  try {
    const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${EVENTS_POOL}/`), env)
    assert.equal(listing.status, 200)
    assert.deepEqual((await listing.text()).trim().split('\n').sort(), [mineSig, theirsSig].sort())
    assert(env.CONTENT.held.has(theirsSig), 'the peer\'s record is kept in this heap, by its signature')
    assert(!env.CONTENT.held.has(forgedSig) && !env.CONTENT.held.has(notAnEventSig), 'bytes that lie about their name, or are not an event, are not picked up')
    assert(asked.includes(`peer.example/${EVENTS_POOL}/`), 'the peer was asked the same derived address')
    const read = await worker.fetch(new Request(`https://${WRITE_FACE}/${theirsSig}`), env)
    assert.equal(read.status, 200)
    assert.equal(await read.text(), theirs)
    // Once a minute: a second listing asks nobody again.
    asked.length = 0
    await worker.fetch(new Request(`https://${WRITE_FACE}/${EVENTS_POOL}/`), env)
    assert.equal(asked.length, 0)
  } finally {
    globalThis.fetch = realFetch
  }
})

// A published page writes only to its own origin, and a site door under a zone
// is read-only — so a reader joining from meetups.<zone> was refused before the
// claim was ever looked at (jwize, 2026-10-22: "right now the register doesn't
// work"). The site door takes exactly this one write and nothing else.
test('a site door takes a reader\'s claim into an opened list, and still refuses every other write', async () => {
  const record = eventRecordText('2026-10-24', 'revolucion.pluginthematrix.com')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 200)
  const pool = await sha256Hex(`rsvp:${sig}`)
  const claim = await rsvpClaim(pool, sig, keyOf(31))
  const name = await sha256Hex(claim)
  const door = 'https://revolucion.pluginthematrix.com'

  const joined = await worker.fetch(new Request(`${door}/${pool}/${name}`, { method: 'PUT', body: claim }), env)
  assert.equal(joined.status, 201, await joined.clone().text())
  const listed = await worker.fetch(new Request(`${door}/${pool}/`), env)
  assert.equal(await listed.text(), `${name}\n`)

  const closed = await sha256Hex('rsvp:' + 'd'.repeat(64))
  const elsewhere = await worker.fetch(new Request(`${door}/${closed}/${name}`, { method: 'PUT', body: claim }), env)
  assert.equal(elsewhere.status, 405, 'a list nobody opened is not a write a site door takes')
  const atom = await worker.fetch(new Request(`${door}/${name}`, { method: 'PUT', body: claim }), env)
  assert.equal(atom.status, 405, 'nor is an atom')
  const upload = await worker.fetch(new Request(`${door}/upload`, { method: 'PUT', body: claim }), env)
  assert.equal(upload.status, 405, 'nor an upload')
})

// ── head only: what a head move leaves behind is withdrawn ───────────────────
//
// documentation/hosted-tenants.md "Head only". A publisher's new index no
// longer reaching an old layer, or the picture only that layer used, withdraws
// it: a read answers as a miss, to everyone but the owner's signed read. Bytes
// another key also put here, and anything still reached, stay served.

const other = hex(schnorr.getPublicKey(Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 2 : 0)))
const [layerA, layerB, pictureA, pictureB, kept, theirs] = ['1', '2', '3', '4', '5', '6'].map((c) => c.repeat(64))

// A withdrawal is served for its grace window (ten minutes) before it hides:
// a test moves this clock past it. Every fixture starts it at now.
const GRACE = 10 * 60_000
let clockShift = 0
const realNow = Date.now
Date.now = () => realNow() + clockShift
const pass = (ms = GRACE + 1000) => { clockShift += ms }

async function headMoveFixture(flag) {
  clockShift = 0
  const { env } = await fixture(await signedIndex({ revolucion: layerA }, 1_800_000_000))
  if (flag) env.HEAD_ONLY = '1'
  const put = (sig, value, owner = pubkey) => env.CONTENT.put(sig, new TextEncoder().encode(value), { customMetadata: { owner } })
  // A is the old page: its own picture, a picture B keeps, and bytes another key put here.
  await put(layerA, JSON.stringify({ name: 'page', picture: pictureA, also: kept, from: theirs }))
  await put(layerB, JSON.stringify({ name: 'page', picture: pictureB, also: kept }))
  await put(pictureA, 'old picture')
  await put(pictureB, 'new picture')
  await put(kept, 'kept picture')
  await put(theirs, 'their picture', other)
  const indexUrl = `https://content.pluginthematrix.com/${INDEXES}/${pubkey}`
  const publish = async (roots, at) => worker.fetch(new Request(indexUrl, { method: 'PUT',
    headers: { authorization: await nip98(indexUrl, 'PUT') }, body: JSON.stringify(await signedIndex(roots, at)) }), env)
  const read = async (sig, signed = false) => {
    const url = `https://content.pluginthematrix.com/${sig}`
    return (await worker.fetch(new Request(url, signed ? { headers: { authorization: await nip98(url, 'GET') } } : {}), env)).status
  }
  return { env, publish, read }
}

test('head only: a new head withdraws what only the old head reached, and only the publisher\'s own bytes', async () => {
  const { publish, read } = await headMoveFixture(true)
  assert.equal(await read(layerA), 200)
  assert.equal((await publish({ revolucion: layerB }, 1_800_000_100)).status, 200)
  pass()
  assert.equal(await read(layerA), 404, 'the old layer answers as a miss')
  assert.equal(await read(pictureA), 404, 'the picture only it used, too')
  assert.equal(await read(layerB), 200)
  assert.equal(await read(pictureB), 200)
  assert.equal(await read(kept), 200, 'still reached by the new head')
  assert.equal(await read(theirs), 200, 'another key\'s bytes are never withdrawn')
  assert.equal(await read(layerA, true), 200, 'the owner\'s signed read still gets it')
})

test('head only: the old revisions of an install channel are never withdrawn', async () => {
  const { publish, read } = await headMoveFixture(true)
  assert.equal((await publish({ 'install:essentials': layerA }, 1_800_000_050)).status, 200)
  assert.equal((await publish({ 'install:essentials': layerB }, 1_800_000_100)).status, 200)
  pass()
  assert.equal(await read(layerA), 200, 'the old package root stays servable')
  assert.equal(await read(pictureA), 200, 'and everything it reached')
  assert.equal(await read(layerB), 200)
})

test('head only: a host friend reads the archive with its own signed read; a stranger does not', async () => {
  const { env, publish } = await headMoveFixture(true)
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  const otherKey = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 2 : 0)
  const url = `https://content.pluginthematrix.com/${layerA}`
  const signedBy = async () => (await worker.fetch(new Request(url, { headers: { authorization: await nip98(url, 'GET', otherKey) } }), env)).status
  assert.equal(await signedBy(), 404, 'a key the host does not share with is a stranger')
  env.HOST_FRIENDS = other
  assert.equal(await signedBy(), 200, 'a host friend reads the withdrawn version')
})

test('head only: going back to an old head serves it again', async () => {
  const { publish, read } = await headMoveFixture(true)
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  assert.equal(await read(pictureA), 404)
  await publish({ revolucion: layerA }, 1_800_000_200)
  assert.equal(await read(layerA), 200)
  assert.equal(await read(pictureA), 200)
  pass()
  assert.equal(await read(pictureB), 404, 'and what only the newer head reached is withdrawn in turn')
})

test('head only: re-uploading withdrawn bytes serves them again', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  assert.equal(await read(pictureA), 404)
  // The fixture's names are made up; a real upload is checked against its hash.
  const bytes = new TextEncoder().encode('old picture')
  const sig = await sha256Hex('old picture')
  await env.CONTENT.put(sig, bytes, { customMetadata: { owner: pubkey, withdrawn: '1' } })
  const putUrl = `https://content.pluginthematrix.com/${sig}`
  const put = await worker.fetch(new Request(putUrl, { method: 'PUT', headers: { authorization: await nip98(putUrl, 'PUT') }, body: bytes }), env)
  assert.equal(put.status < 300, true, `re-upload answered ${put.status}`)
  assert.equal(await read(sig), 200)
})

test('head only is off unless HEAD_ONLY is "1": a head move withdraws nothing', async () => {
  const { publish, read } = await headMoveFixture(false)
  await publish({ revolucion: layerB }, 1_800_000_100)
  assert.equal(await read(layerA), 200)
  assert.equal(await read(pictureA), 200)
})

test('head only: bytes this key put here that another key\'s page uses are marked shared, and never withdrawn', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  env.SITE_OPERATORS = JSON.stringify({ 'pluginthematrix.com': pubkey })
  // The other key's page uses pictureA, which this key uploaded.
  const otherSk = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 2 : 0)
  const layerC = '7'.repeat(64)
  await env.CONTENT.put(layerC, new TextEncoder().encode(JSON.stringify({ picture: pictureA })), { customMetadata: { owner: other } })
  const event = { pubkey: other, created_at: 1_800_000_000, kind: 30564, tags: [], content: JSON.stringify({ roots: { theirs: layerC } }) }
  const serial = JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content])
  event.id = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serial))))
  event.sig = hex(schnorr.sign(event.id, otherSk))
  await env.CONTENT.put(`${INDEXES}/${other}`, new TextEncoder().encode(JSON.stringify(event)))
  // This key's index is still only in the KV drain source; the walk finds it there.
  env.HIVES.list = async () => ({ keys: [{ name: pubkey }], list_complete: true })

  const walkUrl = 'https://content.pluginthematrix.com/reach'
  const walk = async (body, key) => worker.fetch(new Request(walkUrl, { method: 'POST',
    headers: { authorization: await nip98(walkUrl, 'POST', key), 'content-type': 'application/json' }, body: JSON.stringify(body) }), env)
  assert.equal((await walk({}, otherSk)).status, 403, 'only an operator walks')
  const walked = []
  for (let after = '', i = 0; i < 4; i++) {
    const out = await (await walk({ after })).json()
    if (out.walked) walked.push(out.walked)
    if (!out.next) break
    after = out.next
  }
  assert.deepEqual(walked.sort(), [other, pubkey].sort(), 'every held index, one per call')
  assert.equal((await env.CONTENT.head(pictureA)).customMetadata.shared, '1')

  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  assert.equal(await read(pictureA), 200, 'shared bytes stay served when this key moves on')
  assert.equal(await read(layerA), 404, 'what only this key used is still withdrawn')
})

test('head only: a landing pack for a withdrawn head is withdrawn with it', async () => {
  const { env, publish } = await headMoveFixture(true)
  const packs = await sha256Hex('content:packs')
  await env.CONTENT.put(`${packs}/${layerA}`, new TextEncoder().encode('pack'))
  const url = `https://revolucion.pluginthematrix.com/${packs}/${layerA}`
  assert.equal((await worker.fetch(new Request(url), env)).status, 200)
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  assert.equal((await worker.fetch(new Request(url), env)).status, 404)
})

// ── head only, sharpened (hosted-tenants.md §4, §4b) ─────────────────────────
//
// The reach rule is the Rust host's (no `prev`, no `seal`); a current head
// that is not held withdraws nothing; a branch whose head carries the
// `publish:history` mark keeps its old versions served; a withdrawal is served
// for ten minutes first; and no other door — the upload preflight, a landing
// pack, a route bag — tells a withdrawn object apart from a miss.

/** Bytes held under their real signature, as this key's. */
async function holdReal(env, value, owner = pubkey) {
  const sig = await sha256Hex(value)
  await env.CONTENT.put(sig, utf8(value), { customMetadata: { owner } })
  return sig
}
/** A layer whose root carries the public-history mark (publish-history.ts). */
async function publicLayer(env, fields = {}) {
  const mark = await holdReal(env, JSON.stringify({ kind: 'publish:history', appliesTo: ['revolucion'], payload: { public: true }, mark: 'persistent' }))
  return holdReal(env, JSON.stringify({ name: 'page', picture: pictureB, decorations: [mark], ...fields }))
}

test('head only: a stage list\'s prev is history, not reach — the old head is withdrawn', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  const memberA = await holdReal(env, 'member one')
  const memberB = await holdReal(env, 'member two')
  const stageA = await holdReal(env, JSON.stringify({ succession: 1, signer: pubkey, prev: null, members: [memberA], at: 1 }))
  const stageB = await holdReal(env, JSON.stringify({ succession: 1, signer: pubkey, prev: stageA, members: [memberB], at: 2 }))
  await publish({ revolucion: stageA }, 1_800_000_050)
  await publish({ revolucion: stageB }, 1_800_000_100)
  pass()
  assert.equal(await read(stageA), 404, 'reached only through prev: withdrawn')
  assert.equal(await read(memberA), 404)
  assert.equal(await read(stageB), 200)
  assert.equal(await read(memberB), 200)
})

test('head only: a move to a head this host does not hold withdraws nothing', async () => {
  const { publish, read } = await headMoveFixture(true)
  assert.equal((await publish({ revolucion: '9'.repeat(64) }, 1_800_000_100)).status, 200)
  pass()
  assert.equal(await read(layerA), 200, 'what the new head reaches cannot be known, so nothing is left behind')
  assert.equal(await read(pictureA), 200)
})

test('head only: a branch whose head carries the public-history mark keeps its old versions served', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  const marked = await publicLayer(env)
  await publish({ revolucion: marked }, 1_800_000_100)
  pass()
  assert.equal(await read(layerA), 200, 'the old version of this branch is served')
  assert.equal(await read(pictureA), 200)
  const res = await worker.fetch(new Request(`https://content.pluginthematrix.com/${layerA}`), env)
  assert.equal(res.headers.get('cache-control'), 'private, max-age=60', 'never cached as immutable')
  assert.equal((await env.CONTENT.head(layerA)).customMetadata.root, 'revolucion', 'the withdrawal names its branch')

  // Clearing the mark is a move too: the history hides again.
  await publish({ revolucion: layerB }, 1_800_000_200)
  pass()
  assert.equal(await read(layerA), 404)
})

test('head only: the mark read through an envelope ({meta:1, layer}) counts the same', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  const envelope = await holdReal(env, JSON.stringify({ meta: 1, layer: await publicLayer(env) }))
  await publish({ revolucion: envelope }, 1_800_000_100)
  pass()
  assert.equal(await read(layerA), 200)
})

test('head only: the mark on another branch never opens this branch\'s history', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  const marked = await publicLayer(env, { name: 'other page' })
  await publish({ revolucion: layerA, notes: marked }, 1_800_000_050)
  await publish({ revolucion: layerB, notes: marked }, 1_800_000_100)
  pass()
  assert.equal(await read(layerA), 404, 'revolucion carries no mark')
  assert.equal(await read(pictureA), 404)
})

test('head only: a host that sets PUBLIC_HISTORY "0" ignores the mark', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  env.PUBLIC_HISTORY = '0'
  await publish({ revolucion: await publicLayer(env) }, 1_800_000_100)
  pass()
  assert.equal(await read(layerA), 404)
})

test('head only: a withdrawal is served for its grace window, then hides', async () => {
  const { env, publish, read } = await headMoveFixture(true)
  await publish({ revolucion: layerB }, 1_800_000_100)
  assert.equal(await read(layerA), 200, 'a visitor mid-walk finishes')
  const res = await worker.fetch(new Request(`https://content.pluginthematrix.com/${pictureA}`), env)
  assert.equal(res.headers.get('cache-control'), 'private, max-age=60', 'a grace read is never cached as immutable')
  const current = await worker.fetch(new Request(`https://content.pluginthematrix.com/${pictureB}`), env)
  assert.equal(current.headers.get('cache-control'), 'public, max-age=31536000, immutable', 'the head\'s content is as it was')
  pass(GRACE - 60_000)
  assert.equal(await read(layerA), 200, 'still inside ten minutes')
  pass(120_000)
  assert.equal(await read(layerA), 404, 'and gone after them')
})

test('head only: the upload preflight answers a withdrawn object as it answers a miss', async () => {
  const { env, publish } = await headMoveFixture(true)
  const preflightOf = async (sig) => {
    const at = Math.floor(Date.now() / 1000)
    const event = { pubkey, created_at: at, kind: 24242, tags: [['t', 'upload'], ['x', sig], ['expiration', String(at + 60)]], content: '' }
    event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
    event.sig = hex(schnorr.sign(event.id, sk))
    const res = await worker.fetch(new Request('https://content.pluginthematrix.com/upload', { method: 'HEAD',
      headers: { authorization: 'Nostr ' + btoa(JSON.stringify(event)), 'x-sha-256': sig, 'x-content-length': '11' } }), env)
    return [res.status, res.headers.get('x-reason')]
  }
  const held = await preflightOf(layerA)
  assert.match(String(held[1]), /already held/)
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  assert.deepEqual(await preflightOf(layerA), await preflightOf('9'.repeat(64)), 'no oracle')
})

test('head only: a kept landing pack leaves out the members a move withdrew', async () => {
  const { env, publish } = await headMoveFixture(true)
  const packs = await sha256Hex('content:packs')
  const bytesOf = (sig) => env.CONTENT.held.get(sig)
  // Built while A was current, kept under B's name (a pack names its head).
  await env.CONTENT.put(`${packs}/${layerB}`, await gzipBytes(encodeTransferPack([[layerB, bytesOf(layerB)], [layerA, bytesOf(layerA)], [pictureA, bytesOf(pictureA)]])))
  await publish({ revolucion: layerB }, 1_800_000_100)
  pass()
  const res = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${packs}/${layerB}`), env)
  assert.equal(res.status, 200)
  const members = decodeTransferPack(await gunzipBytes(new Uint8Array(await res.arrayBuffer()))).map(([sig]) => sig)
  assert.deepEqual(members, [layerB], 'only what is still served')
})

test('head only: a route bag lists and serves its newest marker alone', async () => {
  const { env, publish } = await headMoveFixture(true)
  const door = 'https://revolucion.pluginthematrix.com'
  const bag = `${door}/${await sha256Hex('revolucion.pluginthematrix.com')}/`
  assert.equal((await worker.fetch(new Request(bag), env)).status, 200)
  await publish({ revolucion: layerB }, 1_800_000_100)
  const names = (await (await worker.fetch(new Request(bag), env)).text()).trim().split('\n')
  assert.deepEqual(names, ['00000001'])
  assert.equal((await worker.fetch(new Request(bag + '00000000'), env)).status, 404, 'an old marker is not served')
  assert.equal((await worker.fetch(new Request(bag + '00000001'), env)).status, 200)
  delete env.HEAD_ONLY
  assert.deepEqual((await (await worker.fetch(new Request(bag), env)).text()).trim().split('\n'), ['00000000', '00000001'])
})

// jwize, 2026-10-22: "they should be able to send their visuals to the tile
// with some data if they are hosted and share their presence." A hosted
// attendee's claim names their host and their profile; the door picks the
// profile and its picture up from that host. A check-in says `going: here`.
async function signedBy(key, kind, tags, content = '') {
  const evt = { pubkey: pubOf(key), created_at: nowSeconds(), kind, tags, content }
  evt.id = await sha256Hex(JSON.stringify([0, evt.pubkey, evt.created_at, evt.kind, evt.tags, evt.content]))
  evt.sig = hex(schnorr.sign(evt.id, key))
  return JSON.stringify(evt)
}

test('a hosted attendee\'s claim brings their profile and picture to the door, from their own host', async () => {
  const record = eventRecordText('2026-10-24', 'revolucion.pluginthematrix.com')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 200)
  const pool = await sha256Hex(`rsvp:${sig}`)
  const ada = keyOf(41)
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3, 4])
  const pictureSig = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', picture)))
  const profile = await signedBy(ada, 0, [], JSON.stringify({ name: 'Ada', about: 'builds hives', picture: `https://peer.example/${pictureSig}` }))
  const profileSig = await sha256Hex(profile)
  const stranger = await signedBy(keyOf(42), 0, [], JSON.stringify({ name: 'Not Ada' }))
  const strangerSig = await sha256Hex(stranger)

  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const { hostname, pathname } = new URL(String(url))
    if (hostname !== 'peer.example') return new Response('', { status: 404 })
    if (pathname === `/${profileSig}`) return new Response(profile)
    if (pathname === `/${strangerSig}`) return new Response(stranger)
    if (pathname === `/${pictureSig}`) return new Response(picture)
    return new Response('', { status: 404 })
  }
  try {
    const claim = await signedBy(ada, 30568, [['pool', pool], ['event', sig], ['name', 'Ada'], ['going', 'here'], ['host', 'peer.example'], ['profile', profileSig]])
    const res = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pool}/${await sha256Hex(claim)}`, { method: 'PUT', body: claim }), env)
    assert.equal(res.status, 201, await res.clone().text())
    assert(env.CONTENT.held.has(profileSig), 'the profile is kept by its signature')
    assert(env.CONTENT.held.has(pictureSig), 'and so is its picture')
    const shown = await worker.fetch(new Request(`https://revolucion.pluginthematrix.com/${pictureSig}`), env)
    assert.equal(shown.status, 200)
    assert.deepEqual(new Uint8Array(await shown.arrayBuffer()), picture, 'served from this door, byte for byte')

    // A claim naming a profile another key signed: the claim stands, the profile is not kept.
    const borrowed = await signedBy(keyOf(43), 30568, [['pool', pool], ['event', sig], ['name', 'Bo'], ['going', 'yes'], ['host', 'peer.example'], ['profile', strangerSig]])
    assert.equal((await putRsvp(env, pool, borrowed)).status, 201)
    assert(!env.CONTENT.held.has(strangerSig), 'a profile is believed only from the key that signed the claim')
  } finally {
    globalThis.fetch = realFetch
  }
})

test('an rsvp naming a host or a profile is refused unless both are what they say', async () => {
  const record = eventRecordText('2026-10-24')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await organizerPuts(env, { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 200)
  const pool = await sha256Hex(`rsvp:${sig}`)
  const key = keyOf(44)
  const base = [['pool', pool], ['event', sig], ['name', 'Cy'], ['going', 'yes']]
  assert.equal((await putRsvp(env, pool, await signedBy(key, 30568, [...base, ['host', 'localhost']]))).status, 400, 'a host that is not a public hostname')
  assert.equal((await putRsvp(env, pool, await signedBy(key, 30568, [...base, ['host', '10.0.0.1']]))).status, 400, 'nor a bare address')
  assert.equal((await putRsvp(env, pool, await signedBy(key, 30568, [...base, ['profile', 'a'.repeat(64)]]))).status, 400, 'a profile with no host to hold it')
  assert.equal((await putRsvp(env, pool, await signedBy(key, 30568, [...base, ['host', 'peer.example'], ['profile', 'nope']]))).status, 400, 'a profile not named by signature')
  assert.equal((await putRsvp(env, pool, await signedBy(key, 30568, [['pool', pool], ['event', sig], ['name', 'Cy'], ['going', 'here']]))).status, 201, 'a check-in')
})

// ── the host network for meetings (documentation/calendar-events.md) ─────────
// jwize, 2026-10-22: "we create a host network for meetings" — doors follow
// each other by their people's signed word; a meeting the network lists opens
// its list on every door; every door aggregates the claims the others hold.
const hostArtifact = (zone) => JSON.stringify({ kind: 'visual:host:artifact', meaning: `host:${zone}`, payload: { zone } })
const COMMUNITY = await sha256Hex('community:hosts')

async function indexPutBy(env, key, roots, createdAt) {
  const who = pubOf(key)
  const url = `https://content.hypercomb.com/${INDEXES}/${who}`
  // The operator's own index keeps listing the calendar, as the live one does.
  const body = JSON.stringify(key === sk
    ? await signedIndex(roots, createdAt ?? 1_800_000_300, undefined, undefined, { listed: ['calendar:events'] })
    : await indexBy(key, roots, createdAt))
  return worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', key) }, body }), env)
}

test('a host\'s own people make its doors follow another host; a stranger cannot, and a follow withdrawn is gone', async () => {
  const env = await calendarEnv()
  const artifact = await sha256Hex(hostArtifact('peer.example'))
  assert.equal((await indexPutBy(env, sk, { 'follow:peer.example': artifact }, 1_800_000_300)).status, 200)
  assert(env.CONTENT.held.has(`${COMMUNITY}/${artifact}`), 'the follow is a member of community:hosts')
  const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${COMMUNITY}/`), env)
  assert.equal(await listing.text(), `${artifact}\n`, 'listed at its address for every reader')

  const strangerKey = keyOf(51)
  const theirs = await sha256Hex(hostArtifact('stranger.example'))
  assert.equal((await indexPutBy(env, strangerKey, { 'follow:stranger.example': theirs })).status, 201)
  assert(!env.CONTENT.held.has(`${COMMUNITY}/${theirs}`), 'a stranger\'s word does not make this door follow anyone')
  const wrong = await sha256Hex(hostArtifact('other.example'))
  assert.equal((await indexPutBy(env, sk, { 'follow:peer.example': artifact, 'follow:third.example': wrong }, 1_800_000_400)).status, 200)
  assert(!env.CONTENT.held.has(`${COMMUNITY}/${wrong}`), 'a follow whose value is not that zone\'s artifact is ignored')

  // A second host person follows the same zone: one member, both counted —
  // the first one's unfollow never severs the zone for everyone (audit
  // 2026-10-23); only the last one out removes it.
  const bobKey = keyOf(53)
  env.HOST_FRIENDS = pubOf(bobKey)
  assert.equal((await indexPutBy(env, bobKey, { 'follow:peer.example': artifact }, 1_800_000_450)).status, 201)
  assert.equal((await indexPutBy(env, sk, {}, 1_800_000_500)).status, 200)
  assert(env.CONTENT.held.has(`${COMMUNITY}/${artifact}`), 'Alice unfollowed, Bob still follows: the member stays')
  assert.equal((await indexPutBy(env, bobKey, {}, 1_800_000_550)).status, 200)
  assert(!env.CONTENT.held.has(`${COMMUNITY}/${artifact}`), 'the last one out removes the member')
})

test('a late pass for an index already replaced stops: it never puts back a follow the newer index withdrew', async () => {
  // The answer no longer waits for the notes, so the key's next index can land
  // while the last one's notes still run (review of the waitUntil change).
  const env = await calendarEnv()
  const translators = await sha256Hex('i18n:ja')
  let release
  const gate = new Promise((resolve) => { release = resolve })
  const bag = env.CONTENT
  env.CONTENT = new Proxy(bag, {
    get(target, prop) {
      const value = target[prop]
      if (prop !== 'put') return typeof value === 'function' ? value.bind(target) : value
      return async (key, ...rest) => {
        if (String(key).startsWith(`${translators}/`)) await gate
        return value.call(target, key, ...rest)
      }
    },
  })
  const artifact = await sha256Hex(hostArtifact('peer.example'))
  const url = `https://content.hypercomb.com/${INDEXES}/${pubkey}`
  const put = async (roots, at, handedOff) => {
    const body = JSON.stringify(await signedIndex(roots, at, undefined, undefined, { listed: ['calendar:events'] }))
    const ctx = { waitUntil: (work) => { handedOff.push(work) }, passThroughOnException() {} }
    return worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', sk) }, body }), env, ctx)
  }
  const first = []
  assert.equal((await put({ 'i18n:ja': 'f'.repeat(64), 'follow:peer.example': artifact }, 1_800_000_300, first)).status, 200)
  // The first index's notes wait at their first pass; the next index lands and is noted in full.
  const second = []
  assert.equal((await put({}, 1_800_000_400, second)).status, 200)
  await Promise.all(second)
  release()
  await Promise.all(first)
  assert(!bag.held.has(`${COMMUNITY}/${artifact}`), 'the withdrawn follow is not put back by the older index\'s late pass')
})

test('only a host\'s own people put meetings and lists on its doors', async () => {
  const record = eventRecordText('2026-10-24')
  const sig = await sha256Hex(record)
  const env = await calendarEnv(new Map([[sig, enc(record)]]))
  assert.equal((await indexPutBy(env, keyOf(52), { [`event:${sig}`]: sig, [`rsvp:${sig}`]: sig })).status, 201)
  assert(!env.CONTENT.held.has(`${EVENTS_POOL}/${sig}`), 'a stranger\'s meeting is not on this calendar')
  assert(!env.CONTENT.held.has(`${await sha256Hex('rsvp:pools')}/${await sha256Hex(`rsvp:${sig}`)}`), 'nor is its list open here')
})

test('a meeting the network lists opens its list on this door, and the list aggregates the claims every door holds', async () => {
  const theirMeeting = eventRecordText('2026-10-31', 'meetups.peer.example')
  const meetingSig = await sha256Hex(theirMeeting)
  const pool = await sha256Hex(`rsvp:${meetingSig}`)
  const atPeer = await rsvpClaim(pool, meetingSig, keyOf(61), { name: 'Peer Person' })
  const atPeerName = await sha256Hex(atPeer)
  const forged = JSON.stringify({ ...JSON.parse(await rsvpClaim(pool, meetingSig, keyOf(62), { name: 'Forger' })), sig: 'f'.repeat(128) })
  const forgedName = await sha256Hex(forged)
  // A record the followed door merely PICKED UP from elsewhere: shown here,
  // never opened — a stranger's host cannot open writable pools transitively
  // (audit 2026-10-23).
  const foreignEvent = eventRecordText('2026-11-07', 'elsewhere.example')
  const foreignSig = await sha256Hex(foreignEvent)

  const env = await calendarEnv()
  assert.equal((await indexPutBy(env, sk, { 'follow:peer.example': await sha256Hex(hostArtifact('peer.example')) }, 1_800_000_600)).status, 200)

  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const { hostname, pathname } = new URL(String(url))
    if (hostname === 'peer.example' || hostname === 'meetups.peer.example') {
      if (pathname === `/${EVENTS_POOL}/`) return new Response(`${meetingSig}\n${foreignSig}\n`)
      if (pathname === `/${meetingSig}`) return new Response(theirMeeting)
      if (pathname === `/${foreignSig}`) return new Response(foreignEvent)
      if (pathname === `/${pool}/`) return new Response(`${atPeerName}\n${forgedName}\n`)
      if (pathname === `/${pool}/${atPeerName}`) return new Response(atPeer)
      if (pathname === `/${pool}/${forgedName}`) return new Response(forged)
    }
    return new Response('', { status: 404 })
  }
  try {
    const calendar = await worker.fetch(new Request(`https://${WRITE_FACE}/${EVENTS_POOL}/`), env)
    assert.deepEqual((await calendar.text()).trim().split('\n').sort(), [foreignSig, meetingSig].sort(), 'the followed door\'s meetings, its own and what it carries')
    const rsvpPools = await sha256Hex('rsvp:pools')
    assert(env.CONTENT.held.has(`${rsvpPools}/${pool}`), 'the followed zone\'s own meeting opens its list on this door')
    assert(!env.CONTENT.held.has(`${rsvpPools}/${await sha256Hex(`rsvp:${foreignSig}`)}`), 'a carried record from elsewhere is shown, never opened')

    // A reader joins on this door; the list then holds theirs and the peer door's, never the forgery.
    const local = await rsvpClaim(pool, meetingSig, keyOf(63), { name: 'Local Reader' })
    const door = 'https://revolucion.pluginthematrix.com'
    assert.equal((await worker.fetch(new Request(`${door}/${pool}/${await sha256Hex(local)}`, { method: 'PUT', body: local }), env)).status, 201)
    const list = await worker.fetch(new Request(`${door}/${pool}/`), env)
    assert.deepEqual((await list.text()).trim().split('\n').sort(), [atPeerName, await sha256Hex(local)].sort())
    assert(!env.CONTENT.held.has(`${pool}/${forgedName}`), 'a claim that does not verify is not picked up')
  } finally {
    globalThis.fetch = realFetch
  }
})

// ── plans and tenants: the paid on-ramp ──────────────────────────────────────
//
// documentation/hosted-tenants.md. A plan is a resource the host offers; a
// tenant is a key on a plan, paid through a date. Standing is derived from
// that date: active, grace (writes go on), lapsed (writes stop, reads go on).

const tenantSk = Uint8Array.from({ length: 32 }, (_, i) => i === 31 ? 3 : 0)
const tenantKey = hex(schnorr.getPublicKey(tenantSk))
const STARTER = { name: 'Starter', bytes: 40, sites: 1, rooms: 1, people: 10, price: { amount: 900, currency: 'usd', period: 'month' } }

async function hostWithPlans() {
  const content = textHeap()
  content.get = async (k) => content.objects.has(k) ? {
    size: content.objects.get(k).length,
    body: content.objects.get(k),
    text: async () => content.objects.get(k),
    arrayBuffer: async () => new TextEncoder().encode(content.objects.get(k)).buffer,
  } : null
  content.delete = async (k) => { content.objects.delete(k) }
  content.list = async ({ prefix }) => ({ objects: [...content.objects.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key, etag: '' })), truncated: false })
  const env = { SITE_BINDINGS: '{}', SITE_OPERATORS: JSON.stringify({ 'hypercomb.com': pubkey }), AUTO_GRANT: '0', CONTENT: content, GRANTS: kvMap() }
  const call = async (path, method, body, key = sk) => {
    const url = `https://content.hypercomb.com${path}`
    return worker.fetch(new Request(url, { method, headers: { authorization: await nip98(url, method, key), 'content-type': 'application/json' }, body }), env)
  }
  const upload = async (text) => {
    const url = `https://content.hypercomb.com/${await sha256Hex(text)}`
    return worker.fetch(new Request(url, { method: 'PUT', headers: { authorization: await nip98(url, 'PUT', tenantSk) }, body: text }), env)
  }
  return { env, content, call, upload }
}

test('plans: the operator offers a plan, anyone reads the offer, only the operator changes it', async () => {
  const { call, env } = await hostWithPlans()
  assert.equal((await call('/plans', 'POST', JSON.stringify(STARTER), tenantSk)).status, 403)
  assert.equal((await call('/plans', 'POST', JSON.stringify({ name: 'Nope', bytes: -1 }))).status, 400)
  const offered = await call('/plans', 'POST', JSON.stringify(STARTER))
  assert.equal(offered.status, 201)
  const { sig } = await offered.json()
  assert.match(sig, /^[0-9a-f]{64}$/)
  assert.equal((await call('/plans', 'POST', JSON.stringify(STARTER))).status, 200, 'the same terms are the same plan')
  const listed = await (await worker.fetch(new Request('https://content.hypercomb.com/plans'), env)).json()
  assert.deepEqual(listed.plans, [{ sig, ...STARTER }])
  // The plan's bytes answer at their signature, like any resource.
  const bytes = await worker.fetch(new Request(`https://content.hypercomb.com/${sig}`), env)
  assert.equal(bytes.status, 200)
  assert.deepEqual(JSON.parse(await bytes.text()), STARTER)
  assert.equal((await call(`/plans/${sig}`, 'DELETE', null, tenantSk)).status, 403)
  assert.equal((await call(`/plans/${sig}`, 'DELETE')).status, 200)
  assert.deepEqual((await (await worker.fetch(new Request('https://content.hypercomb.com/plans'), env)).json()).plans, [])
  assert.equal((await worker.fetch(new Request(`https://content.hypercomb.com/${sig}`), env)).status, 200, 'withdrawn from offer, the terms stay')
})

test('tenants: a key on a plan writes up to the plan bytes, on a host that keeps nothing for strangers', async () => {
  const { call, upload } = await hostWithPlans()
  const { sig } = await (await call('/plans', 'POST', JSON.stringify(STARTER))).json()
  const now = Math.floor(Date.now() / 1000)
  assert.equal((await upload('before any plan')).status, 403, 'a stranger is refused')
  assert.equal((await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: 'f'.repeat(64), until: now + 86_400 }))).status, 400)
  assert.equal((await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now + 86_400 }), tenantSk)).status, 403)
  const set = await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now + 86_400, sites: ['maria.hypercomb.com'], customer: 'cus_123' }))
  assert.equal(set.status, 201)
  assert.equal((await set.json()).standing, 'active')
  const own = await (await call('/tenant', 'GET', null, tenantSk)).json()
  assert.equal(own.standing, 'active')
  assert.equal(own.plan.name, 'Starter')
  assert.deepEqual(own.sites, ['maria.hypercomb.com'])
  assert.equal(own.customer, 'cus_123')
  assert.equal((await (await call('/tenant', 'GET')).json()).standing, 'none', 'another key reads only its own standing')
  assert.equal((await upload('twenty bytes of hive')).status, 201)
  assert.equal((await upload('twenty more of them.')).status, 201)
  const over = await upload('one byte over')
  assert.equal(over.status, 403, 'the plan bytes are the allowance')
  assert.match(await over.text(), /quota used up/)
  const grant = await (await call('/grant', 'GET', null, tenantSk)).json()
  assert.equal(grant.quotaBytes, 40)
  assert.equal(grant.usedBytes, 40)
})

test('tenants: standing follows the paid-through date — grace keeps writing, lapsed stops it, reads go on', async () => {
  const { call, env, upload } = await hostWithPlans()
  const { sig } = await (await call('/plans', 'POST', JSON.stringify(STARTER))).json()
  const now = Math.floor(Date.now() / 1000)
  const day = 86_400
  const standing = async () => (await (await call('/tenant', 'GET', null, tenantSk)).json()).standing

  await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now - 3 * day }))
  assert.equal(await standing(), 'grace')
  const page = 'a tenant page'
  assert.equal((await upload(page)).status, 201, 'in grace, full service')

  await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now - 20 * day }))
  assert.equal(await standing(), 'lapsed')
  const refused = await upload('another page')
  assert.equal(refused.status, 403)
  assert.match(await refused.text(), /lapsed/)
  assert.equal((await worker.fetch(new Request(`https://content.hypercomb.com/${await sha256Hex(page)}`), env)).status, 200, 'what was published still reads')

  await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now - 50 * day }))
  assert.equal(await standing(), 'dark')

  // Renewed: active again, and the row keeps its first day.
  const renewed = await (await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: now + 30 * day }))).json()
  assert.equal(renewed.standing, 'active')
  assert.equal(typeof renewed.since, 'number')
  const own = await (await call('/tenant', 'GET', null, tenantSk)).json()
  assert.equal(own.graceUntil, now + 30 * day + 14 * day)
  assert.equal(own.readUntil, now + 30 * day + 44 * day)
})

test('tenants: the record is private — the pool is not listed and the member is not an open read', async () => {
  const { call, env, content } = await hostWithPlans()
  const { sig } = await (await call('/plans', 'POST', JSON.stringify(STARTER))).json()
  await call(`/tenants/${tenantKey}`, 'PUT', JSON.stringify({ plan: sig, until: 2_000_000_000 }))
  const pool = await sha256Hex('host:tenants')
  assert.equal(content.objects.has(`${pool}/${tenantKey}`), true)
  assert.notEqual((await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/`), env)).status, 200)
  const member = await worker.fetch(new Request(`https://content.hypercomb.com/${pool}/${tenantKey}`), env)
  assert.notEqual(await member.text(), content.objects.get(`${pool}/${tenantKey}`))
})

// ── the operator approves ───────────────────────────────────────────────────
const stranger = '7'.repeat(64)
const reviewed = () => claimEnv({ CLAIM_OPEN: '', SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubOf(sk) }) })

test('a claim is a request until an operator approves, and calls nothing', async () => {
  const env = reviewed()
  const cf = fakeCloudflare()
  await onCloudflare(cf, async () => {
    const asked = await claim(env, 'example.org', stranger)
    assert.equal(asked.status, 200)
    assert.deepEqual(await asked.json(), { domain: 'example.org', status: 'requested', nameservers: [] })
    assert.equal(cf.calls.length, 0, 'a request costs the account nothing')
    assert.equal(await statusOf(await lookAt(env, 'example.org')), 'requested')
    assert.equal(cf.calls.length, 0)
  })
})

test('only an operator reads or decides a request', async () => {
  const env = reviewed()
  const cf = fakeCloudflare()
  await onCloudflare(cf, async () => {
    await claim(env, 'example.org', stranger)
    assert.equal((await requests(env, stranger)).status, 403)
    assert.equal((await decide(env, 'example.org', true, stranger)).status, 403)
    assert.equal(cf.calls.length, 0)
    const listed = await (await requests(env)).json()
    assert.deepEqual(listed.requests.map((r) => [r.domain, r.pubkey]), [['example.org', pubOf(stranger)]])
  })
})

test('a yes makes the zone under the requester, and a no forgets the request', async () => {
  const env = reviewed()
  const cf = fakeCloudflare()
  await onCloudflare(cf, async () => {
    await claim(env, 'example.org', stranger)
    const yes = await decide(env, 'example.org', true)
    assert.equal(await statusOf(yes), 'pending')
    assert.equal((await claimRecordOf(env, 'example.org')).pubkey, pubOf(stranger))
    assert.equal((await decide(env, 'example.org', true)).status, 409, 'a yes is said once')

    await claim(env, 'example.net', '8'.repeat(64))
    assert.equal((await (await decide(env, 'example.net', false)).json()).status, 'refused')
    assert.equal(await claimRecordOf(env, 'example.net'), null)
  })
})

test('a request holds its name against another key until it lapses', async () => {
  const env = reviewed()
  const cf = fakeCloudflare()
  await onCloudflare(cf, async () => {
    await claim(env, 'example.org', stranger)
    assert.equal((await claim(env, 'example.org', '8'.repeat(64))).status, 409)
    await later(8 * 86_400_000, async () => {
      assert.equal(await statusOf(await claim(env, 'example.org', '8'.repeat(64))), 'requested')
    })
  })
})

// A READ IN FLIGHT BELONGS TO ITS REQUEST (2026-11-02). When a request ends
// first — the reader hung up, a waitUntil hit its limit — its storage reads
// never settle. A door page that joined such a read, or waited behind sixteen
// of them for a slot, hung with it: every *.hypercomb.com door `canceled` at
// ~12 s wall and ~10 ms CPU until the isolate was recycled.
const stalled = (env, hosts) => (async () => {
  const dead = new Set(await Promise.all(hosts.map(async (host) => `${await sha256Hex(host)}/`)))
  const content = env.CONTENT
  return { ...env, CONTENT: { ...content, list: (options) => dead.has(options.prefix) ? new Promise(() => {}) : content.list(options) } }
})()

async function answersWithin(promise, ms = 2_000) {
  let timer
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('the door hung')), ms) })])
  } finally { clearTimeout(timer) }
}

test('a door read whose request ended holds no later request for the same door', async () => {
  const { env } = await fixture()
  const url = 'https://revolucion.pluginthematrix.com/'
  worker.fetch(new Request(url), await stalled(env, ['revolucion.pluginthematrix.com']))
  await new Promise((resolve) => setTimeout(resolve, 20))
  const page = await answersWithin(worker.fetch(new Request(url), env))
  assert.equal(page.status, 200)
})

test('sixteen door reads that never settle leave every other door answering', async () => {
  const labels = Array.from({ length: 17 }, (_, i) => `stall${i}`)
  const { env } = await fixture(await signedIndex(Object.fromEntries(labels.map((label) => [label, head]))))
  const hosts = labels.map((label) => `${label}.pluginthematrix.com`)
  const dead = await stalled(env, hosts.slice(0, 16))
  for (const host of hosts.slice(0, 16)) worker.fetch(new Request(`https://${host}/`), dead)
  await new Promise((resolve) => setTimeout(resolve, 20))
  const page = await answersWithin(worker.fetch(new Request(`https://${hosts[16]}/`), env))
  assert.equal(page.status, 200)
})

// ── a deep name gets its address by itself (jwize 2026-11-18) ────────────────
//
// `knowledge.hyperdex.<zone>` is the lineage `hyperdex/knowledge`, and the
// zone's `*` certificate reaches one label only. An accepted index attaches
// each nested lineage's exact name as a custom domain on the forwarder.

const DEEP = 'knowledge.hyperdex.pluginthematrix.com'
const deepIndex = (at = 1_800_000_500, roots = { hyperdex: head, 'hyperdex/knowledge': head }) => signedIndex(roots, at)

test('publishing a nested lineage attaches its exact name to the forwarder, once', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const env = claimEnv()
  const zoneId = cf.zoneOf('pluginthematrix.com')
  await onCloudflare(cf, async () => {
    const event = await deepIndex()
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', event)).status, 201)
    // A top-level lineage is under the wildcard already: only the deep name is attached.
    assert.deepEqual(cf.domains, [{ hostname: DEEP, service: 'hypercomb-hosts', environment: 'production', zone_id: zoneId }])
    // The same index again, and a later one, attach nothing a second time.
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', event)).status, 200)
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex(1_800_000_600))).status, 200)
    assert.equal(cf.domains.length, 1)
    // One level further down is the next exact name.
    const deeper = await deepIndex(1_800_000_700, { hyperdex: head, 'hyperdex/knowledge': head, 'hyperdex/knowledge/part': head })
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', deeper)).status, 200)
    assert.deepEqual(cf.domains.map((d) => d.hostname), [DEEP, `part.${DEEP}`])
  })
})

test('a deep name is never attached without the token, and a publish with only top-level places asks nothing', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  await onCloudflare(cf, async () => {
    assert.equal((await putIndexAt(claimEnv({ CLAIM_API_TOKEN: '' }), 'pluginthematrix.com', await deepIndex())).status, 201)
    assert.equal((await putIndexAt(claimEnv(), 'pluginthematrix.com', await deepIndex(1_800_000_500, { hyperdex: head }))).status, 201)
  })
  assert.deepEqual(cf.calls, [])
})

test('a deep name already attached is left as it is, and a list that cannot be read attaches nothing', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const zoneId = cf.zoneOf('pluginthematrix.com')
  const elsewhere = { hostname: DEEP, service: 'another-script', environment: 'production', zone_id: zoneId }
  cf.domains.push(elsewhere)
  await onCloudflare(cf, async () => {
    assert.equal((await putIndexAt(claimEnv(), 'pluginthematrix.com', await deepIndex())).status, 201)
    assert.deepEqual(cf.domains, [elsewhere])
    cf.domains.length = 0
    cf.fail = (method, path) => method === 'GET' && path.endsWith('/workers/domains')
    assert.equal((await putIndexAt(claimEnv(), 'pluginthematrix.com', await deepIndex())).status, 201)
    assert.deepEqual(cf.domains, [])
  })
})

// A hive gives the write eight seconds; a big index takes longer to note, and a
// caller that hangs up cancels the handler. The naming is handed off the moment
// the index is held, so bookkeeping that never finishes cannot stop it.
test('a deep name is asked for as soon as the index is held, before the bookkeeping that follows', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const bag = contentBag()
  let held = false
  const stalled = new Proxy(bag, {
    get(target, prop) {
      const value = target[prop]
      if (typeof value !== 'function') return value
      return (...args) => {
        if (held) return new Promise(() => {})
        const answer = value.apply(target, args)
        if (prop === 'put' && String(args[0]).startsWith(`${INDEXES}/`)) held = true
        return answer
      }
    },
  })
  const env = claimEnv({ CONTENT: stalled })
  const handedOff = []
  const ctx = { waitUntil: (promise) => { handedOff.push(promise) }, passThroughOnException() {} }
  await onCloudflare(cf, async () => {
    const event = await deepIndex()
    const url = `https://pluginthematrix.com/${INDEXES}/${event.pubkey}`
    const request = new Request(url, { method: 'PUT',
      headers: { authorization: await nip98(url, 'PUT', sk) }, body: JSON.stringify(event) })
    worker.fetch(request, env, ctx)
    for (let i = 0; i < 50 && !handedOff.length; i++) await new Promise((resolve) => setTimeout(resolve, 5))
    assert.ok(held, 'the index was held')
    // The naming is handed off FIRST; the bookkeeping (stalled here) is handed
    // off after it, so the answer never waits on it either.
    assert.ok(handedOff.length >= 1, 'the naming was handed off while the bookkeeping still stalls')
    await handedOff[0]
    assert.deepEqual(cf.domains.map((d) => d.hostname), [DEEP])
  })
})

// A door writes its bag on its first visit. Every accepted index must advance
// it, or the head that visit saw stays the authority and a disagreeing bag
// closes the door for good.
test('every accepted index advances the door of a deep name, so a bag written earlier never closes it', async () => {
  const env = claimEnv({ CLAIM_API_TOKEN: '' })
  const bag = await sha256Hex(DEEP)
  const older = 'b'.repeat(64)
  await env.CONTENT.put(`${bag}/00000000`, JSON.stringify({ layer: older, pubkey: pubOf(sk), lineage: 'hyperdex/knowledge', title: 'knowledge' }))
  assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex())).status, 201)
  const markers = [...env.CONTENT.held.keys()].filter((key) => key.startsWith(`${bag}/`)).sort()
  assert.deepEqual(markers, [`${bag}/00000000`, `${bag}/00000001`])
  assert.equal(JSON.parse(new TextDecoder().decode(env.CONTENT.held.get(markers[1]))).layer, head)
  const page = await worker.fetch(new Request(`https://${DEEP}/`), env)
  assert.doesNotMatch(await page.text(), /nothing published/)
})

// One after another, a large index across several zones ran past the eight
// seconds a hive gives the write, and the doors last in line missed that
// publish. They advance side by side, and outlive a caller that hangs up.
test('the doors of an index advance side by side, handed past a hang-up', async () => {
  const bag = contentBag()
  let inFlight = 0
  let widest = 0
  const list = bag.list.bind(bag)
  bag.list = async (options) => {
    inFlight++
    widest = Math.max(widest, inFlight)
    await new Promise((resolve) => setTimeout(resolve, 5))
    try { return await list(options) } finally { inFlight-- }
  }
  const env = claimEnv({ CLAIM_API_TOKEN: '', CONTENT: bag })
  const roots = { hyperdex: head, 'hyperdex/knowledge': head, 'hyperdex/knowledge/part': head, alpha: head, beta: head, gamma: head }
  const event = await deepIndex(1_800_000_500, roots)
  const url = `https://pluginthematrix.com/${INDEXES}/${event.pubkey}`
  const handedOff = []
  const ctx = { waitUntil: (promise) => { handedOff.push(promise) }, passThroughOnException() {} }
  const response = await worker.fetch(new Request(url, { method: 'PUT',
    headers: { authorization: await nip98(url, 'PUT', sk) }, body: JSON.stringify(event) }), env, ctx)
  assert.equal(response.status, 201)
  assert.ok(widest > 1, `doors advanced one at a time (widest ${widest})`)
  const answers = await Promise.all(handedOff)
  assert.ok(answers.includes(true), 'the door advance was handed to waitUntil')
  for (const host of [DEEP, `part.${DEEP}`, 'alpha.pluginthematrix.com']) {
    const door = await sha256Hex(host)
    const markers = [...bag.held.keys()].filter((key) => key.startsWith(`${door}/`)).sort()
    assert.equal(JSON.parse(new TextDecoder().decode(bag.held.get(markers.at(-1)))).layer, head, host)
  }
})

test('the empty page under a deep name says the route to publish', async () => {
  const page = await (await worker.fetch(new Request(`https://${DEEP}/`), { SITE_BINDINGS: JSON.stringify(ONE_ZONE), CONTENT: contentBag() })).text()
  assert.match(page, /nothing published at knowledge\.hyperdex\.pluginthematrix\.com/)
  assert.match(page, /Publishing a hive named “hyperdex\/knowledge”/)
})

// ── open entry pools (documentation/open-entry-pools.md) ─────────────────────
//
// One of the host's people opens a pool by `entries:<H>` in their own signed
// index, and anyone holding the address A posts a small signed member there.
// The shared vector (entry-pool.vector.json, written by
// scripts/entry-pool-vector.mjs) pins A, H and one signed member for the hive,
// the page and this host, so every test here runs at the vector's own clock.

const ENTRY_VECTOR = JSON.parse(readFileSync(new URL('./entry-pool.vector.json', import.meta.url), 'utf8'))
const seedKey = async (seed) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(seed)))
const LEADER = await seedKey(ENTRY_VECTOR.keys.leader.seed)
const POSTER = await seedKey(ENTRY_VECTOR.keys.poster.seed)
const LEADER_KEY = ENTRY_VECTOR.names.P
const ENTRY_A = ENTRY_VECTOR.names.A
const ENTRY_H = ENTRY_VECTOR.names.H
const ENTRY_UNTIL = ENTRY_VECTOR.names.until
const ENTRY_NOW = ENTRY_VECTOR.member.event.created_at
const RSVP_POOLS = await sha256Hex('rsvp:pools')
const entryName = (address, by, until) => sha256Hex(`entries:pool\0${address}\0${by}\0${until}`)

/** Run with the clock frozen at `seconds`. */
async function atClock(seconds, run) {
  const real = Date.now
  Date.now = () => seconds * 1000
  try { return await run() } finally { Date.now = real }
}

/** A host whose people are its bound publisher (the spec's own key) and the
 *  vector's leader, listed as a friend. */
const entryEnv = (extra = {}) => ({ SITE_BINDINGS: JSON.stringify(ONE_ZONE), HOST_FRIENDS: LEADER_KEY, CONTENT: ledgerBag(), ...extra })

/** A signed index naming `roots`, held as putHive holds it: under `as`, which
 *  is the signer's own key unless a spec says otherwise. */
async function holdEntryIndex(env, roots, key = LEADER, as) {
  const event = { pubkey: pubOf(key), created_at: ENTRY_NOW - 60, kind: 30564, tags: [], content: JSON.stringify({ roots }) }
  event.id = await sha256Hex(JSON.stringify([0, event.pubkey, event.created_at, event.kind, event.tags, event.content]))
  event.sig = hex(schnorr.sign(event.id, key))
  await env.CONTENT.put(`${INDEXES}/${as ?? event.pubkey}`, JSON.stringify(event))
}

/** One member in the fixed spelling: the seven keys in order, signed by `key`. */
async function entryMember(pool, { key = POSTER, page = 'e'.repeat(64), name = 'Ana', title = 'Sunday soup', content = '{"recipe":1}', at = ENTRY_NOW, kind = 30573, tags } = {}) {
  const pubkey = pubOf(key)
  tags ??= [['pool', pool], ['page', page], ['name', name], ['title', title]]
  const id = await sha256Hex(JSON.stringify([0, pubkey, at, kind, tags, content]))
  return JSON.stringify({ id, pubkey, created_at: at, kind, tags, content, sig: hex(schnorr.sign(id, key)) })
}

/** PUT /<A>/<member>?by=&until= with no authorization: a poster's write. */
async function postEntry(env, address, body, { by = LEADER_KEY, until = ENTRY_UNTIL, name, host = WRITE_FACE, ctx } = {}) {
  const query = by === null ? '' : `?by=${by}&until=${until}`
  const url = `https://${host}/${address}/${name ?? await sha256Hex(body)}${query}`
  const res = await worker.fetch(new Request(url, { method: 'PUT', body }), env, ctx)
  return { status: res.status, text: (await res.text()).trim(), reason: res.headers.get('x-reason'), cors: res.headers.get('access-control-allow-origin') }
}

/** GET /<A>/?by=&until=: the listing and the three headers of the host's own. */
async function listEntries(env, address = ENTRY_A, { by = LEADER_KEY, until = ENTRY_UNTIL, host = WRITE_FACE, method = 'GET', ctx } = {}) {
  const res = await worker.fetch(new Request(`https://${host}/${address}/?by=${by}&until=${until}`, { method }), env, ctx)
  const body = await res.text()
  return {
    status: res.status, body, names: body.split('\n').filter(Boolean),
    state: res.headers.get('x-entries-state'), hidden: res.headers.get('x-entries-hidden'), time: res.headers.get('x-host-time'),
    reason: res.headers.get('x-reason'), expose: res.headers.get('access-control-expose-headers'),
  }
}

/** `count` members written straight into the store, marked with `pool`, each
 *  stamped with the upload time `uploaded(i)` gives when a spec names one. */
async function seedEntries(env, address, pool, count, { owner = pubOf(keyOf(90)), tag = 'seeded', uploaded } = {}) {
  const names = []
  for (let i = 0; i < count; i++) {
    const name = await sha256Hex(`${tag} ${pool} ${i}`)
    await env.CONTENT.put(`${address}/${name}`, `${tag} ${i}`, { customMetadata: { owner, member: '1', entry: pool } })
    if (uploaded) env.CONTENT.written.get(`${address}/${name}`).uploaded = uploaded(i)
    names.push(name)
  }
  return names
}

const entryKeys = (env, address) => [...env.CONTENT.held.keys()].filter((key) => key.startsWith(`${address}/`))

test('an open entry pool takes the shared vector\'s member under its name, marked with its pool, and serves it back', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const { member } = ENTRY_VECTOR
    // The host's H is the vector's: the member is tagged with it and is taken.
    const taken = await postEntry(env, ENTRY_A, member.body)
    assert.equal(taken.status, 201, taken.text)
    assert.equal(taken.text, `member ${member.name}`)
    assert.equal(await sha256Hex(member.body), member.name)
    // 12. Marked as an entry member of this H, beside the room mark the
    // member read serves, with its owner.
    assert.deepEqual((await env.CONTENT.head(`${ENTRY_A}/${member.name}`)).customMetadata,
      { owner: ENTRY_VECTOR.keys.poster.pubkey, member: '1', entry: ENTRY_H })
    // Read beside its pool's opener and end, as the hive asks (entryMemberUrl).
    for (const host of [WRITE_FACE, 'revolucion.pluginthematrix.com']) {
      const read = await worker.fetch(new Request(`https://${host}/${ENTRY_A}/${member.name}?by=${LEADER_KEY}&until=${ENTRY_UNTIL}`), env)
      assert.equal(read.status, 200, host)
      assert.equal(await read.text(), member.body, host)
    }
    const listing = await listEntries(env)
    assert.deepEqual({ status: listing.status, names: listing.names, state: listing.state, time: listing.time, hidden: listing.hidden },
      { status: 200, names: [member.name], state: 'open', time: String(ENTRY_NOW), hidden: null })
  })
})

test('each of the vector\'s thirteen other spellings of the same signed event is refused, and nothing of them is kept', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    assert.equal(ENTRY_VECTOR.refused.length, 13)
    for (const spelling of ENTRY_VECTOR.refused) {
      assert.equal(await sha256Hex(spelling.body), spelling.name, spelling.why)
      const refused = await postEntry(env, ENTRY_A, spelling.body, { name: spelling.name })
      assert.equal(refused.status, 400, `${spelling.why}: ${refused.text}`)
      assert.equal(env.CONTENT.held.has(`${ENTRY_A}/${spelling.name}`), false, spelling.why)
    }
    // The pool was open all along: the one spelling is taken.
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201)
    assert.deepEqual(entryKeys(env, ENTRY_A), [`${ENTRY_A}/${ENTRY_VECTOR.member.name}`])
  })
})

test('1. a post is taken only while a host person\'s verified index names the pool, before its end and at most 31 days ahead', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    // No index names it: no pool, decided before the body is read.
    const nothing = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H))
    assert.deepEqual([nothing.status, nothing.text], [404, 'no pool is open at this address'])
    assert.equal((await postEntry(env, ENTRY_A, 'x'.repeat(5_000))).status, 404, 'the path decides before the body is held')
    // An index under P whose signer is not P is not P's word.
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O }, keyOf(70), LEADER_KEY)
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H))).status, 404, 'an index another key signed opens nothing')
    // The end in the path, as P's index names each.
    const longest = ENTRY_NOW + 31 * DAY
    const tooLong = longest + 1
    const ended = ENTRY_NOW
    const H = {}
    for (const until of [ENTRY_UNTIL, longest, tooLong, ended]) H[until] = await entryName(ENTRY_A, LEADER_KEY, until)
    await holdEntryIndex(env, Object.fromEntries(Object.values(H).map((name) => [`entries:${name}`, ENTRY_VECTOR.names.O])))
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(H[ENTRY_UNTIL]))).status, 201)
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(H[longest], { page: 'f'.repeat(64) }), { until: longest })).status, 201, '31 days ahead is open')
    const far = await postEntry(env, ENTRY_A, await entryMember(H[tooLong]), { until: tooLong })
    assert.equal(far.status, 404, 'more than 31 days ahead is no pool')
    assert.equal((await listEntries(env, ENTRY_A, { until: tooLong })).state, null)
    const past = await postEntry(env, ENTRY_A, await entryMember(H[ended]), { until: ended })
    assert.deepEqual([past.status, past.text], [403, 'this one is closed'], 'at its end it is closed')
    assert.equal((await listEntries(env, ENTRY_A, { until: ended })).state, 'closed')
    // The path's own spelling of by and until, and nothing else.
    for (const until of [`0${ENTRY_UNTIL}`, `${ENTRY_UNTIL}.0`, '1.7957376e9', `-${ENTRY_UNTIL}`, '']) {
      assert.equal((await postEntry(env, ENTRY_A, await entryMember(H[ENTRY_UNTIL]), { until })).status, 404, `until ${until}`)
    }
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(H[ENTRY_UNTIL]), { by: LEADER_KEY.toUpperCase() })).status, 404)
  })
})

test('a key that is not one of the host\'s people cannot open a pool, and a dropped one\'s pool reads closed, hidden list and all', async () => {
  await atClock(ENTRY_NOW, async () => {
    const stranger = keyOf(71)
    const env = entryEnv()
    const theirs = await entryName(ENTRY_A, pubOf(stranger), ENTRY_UNTIL)
    await holdEntryIndex(env, { [`entries:${theirs}`]: ENTRY_VECTOR.names.O }, stranger)
    const refused = await postEntry(env, ENTRY_A, await entryMember(theirs), { by: pubOf(stranger) })
    assert.deepEqual([refused.status, refused.text], [403, 'this one is closed'])
    assert.equal((await listEntries(env, ENTRY_A, { by: pubOf(stranger) })).state, 'closed', 'never open')

    // The leader opens while a friend, posts, hides a list; then the operator drops them.
    const hidden = 'b'.repeat(64)
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O, [`entries-hidden:${ENTRY_H}`]: hidden })
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201)
    const dropped = { ...env, HOST_FRIENDS: '' }
    const listing = await listEntries(dropped)
    assert.deepEqual([listing.status, listing.state, listing.hidden, listing.names], [200, 'closed', hidden, [ENTRY_VECTOR.member.name]])
    const after = await postEntry(dropped, ENTRY_A, await entryMember(ENTRY_H, { page: 'f'.repeat(64) }))
    assert.deepEqual([after.status, after.text], [403, 'this one is closed'])
  })
})

test('closed wins: an index naming entries-closed:<H>, beside entries:<H> or alone, takes no post and keeps what was posted listed', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201)
    for (const roots of [
      { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O, [`entries-closed:${ENTRY_H}`]: ENTRY_VECTOR.names.O },
      { [`entries-closed:${ENTRY_H}`]: ENTRY_VECTOR.names.O },
    ]) {
      await holdEntryIndex(env, roots)
      const posted = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: 'f'.repeat(64) }))
      assert.deepEqual([posted.status, posted.text], [403, 'this one is closed'], Object.keys(roots).join(' '))
      const listing = await listEntries(env)
      assert.deepEqual([listing.status, listing.state, listing.names], [200, 'closed', [ENTRY_VECTOR.member.name]])
    }
  })
})

test('2. the address is free for it: never a listed, private or host-written pool, an opened sign-up list, or an address holding anything else', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    const room = await sha256Hex('swarm:lecture\0a-secret\0hypercomb.com')
    await env.CONTENT.put(`${room}/${await sha256Hex('a room claim')}`, 'a room claim', { customMetadata: { owner: pubkey, member: '1' } })
    const atoms = 'c'.repeat(64)
    await env.CONTENT.put(`${atoms}/landing.webp`, 'a picture')
    const signup = await sha256Hex(`rsvp:${'d'.repeat(64)}`)
    await env.CONTENT.put(`${RSVP_POOLS}/${signup}`, '{}')
    const taken = {
      'a listed pool': [await sha256Hex('community:hosts'), 'this address belongs to another pool'],
      'a private pool': [await sha256Hex('host:claims'), 'this address belongs to another pool'],
      'a pool the host writes': [await sha256Hex('host:plans'), 'this address belongs to another pool'],
      'an opened sign-up list': [signup, 'this address belongs to another pool'],
      'a room': [room, 'this address is not an entry pool'],
      'an address holding other bytes': [atoms, 'this address is not an entry pool'],
    }
    const names = {}
    for (const [why, [address]] of Object.entries(taken)) names[why] = await entryName(address, LEADER_KEY, ENTRY_UNTIL)
    await holdEntryIndex(env, Object.fromEntries(Object.values(names).map((name) => [`entries:${name}`, ENTRY_VECTOR.names.O])))
    for (const [why, [address, said]] of Object.entries(taken)) {
      const refused = await postEntry(env, address, await entryMember(names[why]))
      assert.deepEqual([refused.status, refused.text], [403, said], why)
    }
    // A free address that already holds entry members takes more.
    const free = await sha256Hex('a free address')
    const freeName = await entryName(free, LEADER_KEY, ENTRY_UNTIL)
    await holdEntryIndex(env, { [`entries:${freeName}`]: ENTRY_VECTOR.names.O })
    assert.equal((await postEntry(env, free, await entryMember(freeName))).status, 201)
    assert.equal((await postEntry(env, free, await entryMember(freeName, { page: 'f'.repeat(64) }))).status, 201)
  })
})

test('3, 4, 5. the body is capped at 4096 bytes before it is held, hashes to its name, and one already held is answered as held whatever its stamp says now', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const bare = (await entryMember(ENTRY_H, { content: '' })).length
    const sized = (bytes, key) => entryMember(ENTRY_H, { content: 'x'.repeat(bytes - bare), key })
    const whole = await sized(4_096, keyOf(72))
    assert.equal(new TextEncoder().encode(whole).byteLength, 4_096)
    assert.equal((await postEntry(env, ENTRY_A, whole)).status, 201, 'exactly 4096 bytes is taken')
    const over = await sized(4_097, keyOf(73))
    const refused = await postEntry(env, ENTRY_A, over)
    assert.deepEqual([refused.status, refused.text], [413, 'an entry is at most 4096 bytes'])
    assert.equal(env.CONTENT.held.has(`${ENTRY_A}/${await sha256Hex(over)}`), false)

    const member = await entryMember(ENTRY_H)
    const misnamed = await postEntry(env, ENTRY_A, member, { name: 'e'.repeat(64) })
    assert.deepEqual([misnamed.status, misnamed.text], [400, 'member bytes do not hash to their name'])
    assert.equal(env.CONTENT.held.has(`${ENTRY_A}/${'e'.repeat(64)}`), false)

    assert.equal((await postEntry(env, ENTRY_A, member)).status, 201)
  })
  // Later, its stamp now far from the clock and the pool still open: held.
  await atClock(ENTRY_NOW + 1_800, async () => {
    const env2 = entryEnv()
    await holdEntryIndex(env2, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const member = await entryMember(ENTRY_H)
    await env2.CONTENT.put(`${ENTRY_A}/${await sha256Hex(member)}`, member, { customMetadata: { owner: pubOf(POSTER), member: '1', entry: ENTRY_H } })
    const again = await postEntry(env2, ENTRY_A, member)
    assert.deepEqual([again.status, again.text], [200, `member ${await sha256Hex(member)}`])
    assert.equal(entryKeys(env2, ENTRY_A).length, 1)
  })
})

test('6. a member is the seven fields in the fixed spelling, kind 30573, with one each of pool, page, name and title, at most one gone, and no other tag', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const page = 'e'.repeat(64)
    const base = [['pool', ENTRY_H], ['page', page], ['name', 'Ana'], ['title', 'Sunday soup']]
    const refusedTags = {
      'no title': base.slice(0, 3),
      'no page': [base[0], base[2], base[3]],
      'two names': [...base, ['name', 'Bea']],
      'another tag': [...base, ['e', 'c'.repeat(64)]],
      'gone that is not 1': [...base, ['gone', '0']],
      'gone twice': [...base, ['gone', '1'], ['gone', '1']],
      'a tag of three strings': [base[0], base[1], ['name', 'Ana', 'extra'], base[3]],
      'a tag that is not text': [base[0], base[1], base[2], ['title', 7]],
    }
    let n = 100
    for (const [why, tags] of Object.entries(refusedTags)) {
      const refused = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { tags, key: keyOf(n++) }))
      assert.equal(refused.status, 400, `${why}: ${refused.text}`)
    }
    const kind = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { kind: 30568 }))
    assert.deepEqual([kind.status, kind.text], [400, 'wrong event kind (expected entry 30573)'])
    const fraction = await postEntry(env, ENTRY_A, (await entryMember(ENTRY_H, { at: ENTRY_NOW + 0.5 })))
    assert.equal(fraction.status, 400, 'a stamp is a whole number')
    // A take-back carries gone 1 and is taken.
    const gone = await entryMember(ENTRY_H, { tags: [...base, ['gone', '1']], key: keyOf(n++) })
    assert.equal((await postEntry(env, ENTRY_A, gone)).status, 201)
    assert.equal(entryKeys(env, ENTRY_A).length, 1, 'only the take-back was kept')
  })
})

test('a malformed body is refused in words with the answer\'s usual headers, and a store that fails is answered, never thrown', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    for (const body of ['{"kind":30573}', '{"kind":30573,"tags":"pool"}', 'null', '[]', '"entry"', '', '{']) {
      const refused = await postEntry(env, ENTRY_A, body)
      assert.equal(refused.status, 400, body)
      assert.ok(refused.text.length > 0 && refused.reason, `${body}: worded`)
      assert.equal(refused.cors, '*', `${body}: with the usual headers`)
    }
    const notText = Uint8Array.of(0xff, 0xfe, 0x7b, 0x7d)
    assert.equal((await postEntry(env, ENTRY_A, notText, { name: hex(new Uint8Array(await crypto.subtle.digest('SHA-256', notText))) })).status, 400)
    // Every way out of the rule is an answer, even a store that throws.
    const failing = { ...env, CONTENT: { ...env.CONTENT, head: async () => { throw new Error('store down') } } }
    const failed = await postEntry(failing, ENTRY_A, ENTRY_VECTOR.member.body)
    assert.deepEqual([failed.status, failed.text, failed.cors], [500, 'this host could not take the entry', '*'])
  })
})

test('7, 8. a member is tagged with this pool\'s H, never the address, and stamped within ten minutes of the host\'s clock either way', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    for (const pool of [ENTRY_A, await entryName(ENTRY_A, LEADER_KEY, ENTRY_UNTIL + 1), await entryName(ENTRY_A, pubkey, ENTRY_UNTIL)]) {
      const refused = await postEntry(env, ENTRY_A, await entryMember(pool))
      assert.deepEqual([refused.status, refused.text], [400, 'entry is not tagged with this pool'])
    }
    let n = 110
    for (const at of [ENTRY_NOW - 601, ENTRY_NOW + 601]) {
      const refused = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { at, key: keyOf(n++) }))
      assert.deepEqual([refused.status, refused.text], [409, 'entry stamp is more than ten minutes from this host\'s clock'], String(at - ENTRY_NOW))
    }
    for (const at of [ENTRY_NOW - 600, ENTRY_NOW + 600]) {
      assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { at, key: keyOf(n++) }))).status, 201, String(at - ENTRY_NOW))
    }
  })
})

test('9, 10. name and title keep the reader\'s one-line rule, page is 64 lowercase hex, and the signature is valid for its key', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    let n = 120
    const post = async (fields) => postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { key: keyOf(n++), ...fields }))
    const refused = {
      'an empty name': { name: '' },
      'a blank name': { name: '   ' },
      'a name of 49': { name: 'x'.repeat(49) },
      'a name over two lines': { name: 'Ana\nBea' },
      'a name with a carriage return': { name: 'Ana\r' },
      'a name with a bell': { name: 'Ana\u0007' },
      'a name with a direction override': { name: 'Ana\u202e' },
      'a name with a direction isolate': { name: '\u2066Ana' },
      'a blank title': { title: ' ' },
      'a title of 121': { title: 't'.repeat(121) },
      'a title with a line break': { title: 'Sunday\nsoup' },
      'a page in capitals': { page: 'E'.repeat(64) },
      'a short page': { page: 'e'.repeat(63) },
    }
    for (const [why, fields] of Object.entries(refused)) assert.equal((await post(fields)).status, 400, why)
    for (const [why, fields] of Object.entries({
      'a name of 48': { name: 'x'.repeat(48) },
      'a title of 120': { title: 't'.repeat(120) },
      'a tab, which the reader allows': { name: 'Ana\tB' },
      'letters of any script': { name: 'アナ', title: 'スープ' },
    })) assert.equal((await post(fields)).status, 201, why)
    const member = JSON.parse(await entryMember(ENTRY_H, { key: keyOf(n++) }))
    const forged = JSON.stringify({ ...member, sig: hex(schnorr.sign(member.id, keyOf(n++))) })
    const bad = await postEntry(env, ENTRY_A, forged)
    assert.deepEqual([bad.status, bad.text], [401, 'invalid entry signature'])
  })
})

test('11. a pool takes fewer than 256 members and a key fewer than 8, counting only this pool\'s members, past every page of the listing', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    // A listing that answers a few a page is walked to its end.
    env.CONTENT.listCap = 7
    await seedEntries(env, ENTRY_A, ENTRY_H, 7, { owner: pubOf(POSTER), tag: 'mine' })
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H))).status, 201, 'the eighth of a key')
    const ninth = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: 'f'.repeat(64) }))
    assert.deepEqual([ninth.status, ninth.text], [429, 'this key has posted its 8 here'])
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { key: keyOf(130) }))).status, 201, 'another key is its own count')
    // Members of another pool at this address are not this pool's. Pages
    // that still fit the host's page cap for one request (ENTRY_LIST_PAGES).
    env.CONTENT.listCap = 200
    await seedEntries(env, ENTRY_A, await entryName(ENTRY_A, pubkey, ENTRY_UNTIL), 300, { tag: 'theirs' })
    await seedEntries(env, ENTRY_A, ENTRY_H, 256 - 10, { tag: 'others' })
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { key: keyOf(131) }))).status, 201, 'the 256th')
    const full = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { key: keyOf(132) }))
    assert.deepEqual([full.status, full.text], [507, 'this one is full'])
  })
})

test('a second opener at the same address neither spends this pool\'s count nor shows in its listing', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    const second = await entryName(ENTRY_A, pubkey, ENTRY_UNTIL)
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    await holdEntryIndex(env, { [`entries:${second}`]: ENTRY_VECTOR.names.O }, sk)
    // The spec's own key is a bound publisher, one of the host's people.
    const theirs = await entryMember(second, { key: keyOf(140) })
    assert.equal((await postEntry(env, ENTRY_A, theirs, { by: pubkey })).status, 201)
    await seedEntries(env, ENTRY_A, second, 300, { tag: 'second' })
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201, 'the leader\'s pool is not full')
    assert.deepEqual((await listEntries(env)).names, [ENTRY_VECTOR.member.name])
    const listed = await listEntries(env, ENTRY_A, { by: pubkey })
    assert.equal(listed.names.length, 256)
    assert.ok(!listed.names.includes(ENTRY_VECTOR.member.name))
  })
})

test('the listing is the first 256 members of this pool by the store\'s upload time, ties by name, with the host\'s three headers exposed to pages', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    const hidden = 'b'.repeat(64)
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    // Open and holding nothing yet: an empty 200, which is how an opening is proved.
    const empty = await listEntries(env)
    assert.deepEqual([empty.status, empty.body, empty.state, empty.time, empty.hidden], [200, '', 'open', String(ENTRY_NOW), null])
    for (const header of ['X-Entries-State', 'X-Entries-Hidden', 'X-Host-Time', 'X-Reason']) {
      assert.ok(empty.expose.split(/,\s*/).includes(header), header)
    }
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O, [`entries-hidden:${ENTRY_H}`]: hidden })
    // Written in reverse of their names' order, two of them in one instant.
    const at = (i) => new Date((ENTRY_NOW - 10_000 + (i === 1 ? 298 : 300 - i)) * 1000)
    const names = await seedEntries(env, ENTRY_A, ENTRY_H, 300, { uploaded: at })
    await seedEntries(env, ENTRY_A, await entryName(ENTRY_A, pubkey, ENTRY_UNTIL), 20, { tag: 'earlier', uploaded: () => new Date(0) })
    env.CONTENT.listCap = 100
    const order = names.map((name, i) => ({ name, at: at(i).getTime() }))
      .sort((a, b) => a.at - b.at || (a.name < b.name ? -1 : 1)).map((member) => member.name)
    const listing = await listEntries(env)
    assert.equal(listing.hidden, hidden)
    assert.equal(listing.names.length, 256)
    assert.deepEqual(listing.names, order.slice(0, 256))
    assert.notDeepEqual(listing.names, [...listing.names].sort(), 'not in name order')
    const headOnly = await listEntries(env, ENTRY_A, { method: 'HEAD' })
    assert.deepEqual([headOnly.status, headOnly.body, headOnly.state], [200, '', 'open'])
    // At the site's own door, as the page asks it.
    assert.deepEqual((await listEntries(env, ENTRY_A, { host: 'revolucion.pluginthematrix.com' })).names, order.slice(0, 256))
    // Without by, or for a pool this host does not know, the listing is what it was.
    const plain = await worker.fetch(new Request(`https://${WRITE_FACE}/${ENTRY_A}/`), env)
    assert.equal(plain.headers.get('x-entries-state'), null)
    const unknown = await listEntries(env, 'd'.repeat(64))
    assert.deepEqual([unknown.status, unknown.state], [404, null])
  })
})

test('a pool 30 days past its end answers that it has expired and drops its own members, a bounded number a request', async () => {
  const env = entryEnv()
  const other = await entryName(ENTRY_A, pubkey, ENTRY_UNTIL)
  await atClock(ENTRY_NOW, async () => {
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201)
  })
  await seedEntries(env, ENTRY_A, ENTRY_H, 299)
  await seedEntries(env, ENTRY_A, other, 5, { tag: 'another pool' })
  const ours = () => entryKeys(env, ENTRY_A).length
  assert.equal(ours(), 305)
  // Thirty days after its end it is still readable: closed, not expired.
  await atClock(ENTRY_UNTIL + 30 * DAY, async () => {
    const kept = await listEntries(env)
    assert.deepEqual([kept.state, kept.names.length], ['closed', 256])
  })
  await atClock(ENTRY_UNTIL + 30 * DAY + 1, async () => {
    const first = await listEntries(env)
    assert.deepEqual([first.status, first.state, first.reason, first.body], [200, 'expired', 'this one has expired', ''])
    assert.equal(ours(), 305 - 256, 'one request drops a bounded number')
    // A post is answered the same, and drops the rest; another pool's members stay.
    const posted = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { at: ENTRY_UNTIL + 30 * DAY + 1 }))
    assert.deepEqual([posted.status, posted.text], [410, 'this one has expired'])
    assert.equal(ours(), 5)
    const left = await env.CONTENT.list({ prefix: `${ENTRY_A}/`, include: ['customMetadata'] })
    assert.ok(left.objects.every((object) => object.customMetadata.entry === other))
    // The leader's hive may drop the pool's keys first and still ask: the path proves the pool.
    await holdEntryIndex(env, {})
    await seedEntries(env, ENTRY_A, ENTRY_H, 3, { tag: 'late' })
    const pending = []
    const asked = await listEntries(env, ENTRY_A, { ctx: { waitUntil: (work) => pending.push(work) } })
    assert.equal(asked.state, 'expired')
    assert.ok(pending.length >= 1, 'the drop is the request\'s own work, after the answer')
    await Promise.all(pending)
    assert.equal(ours(), 5)
  })
})

test('one address is never both kinds: a room member is refused in an entry pool, an entry member in a room', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv({ AUTO_GRANT: '1', DEFAULT_QUOTA_BYTES: '65536' })
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)).status, 201)
    const claim = await roomMember(ENTRY_A, 'c'.repeat(64))
    assert.deepEqual(await putMember(env, ENTRY_A, claim), { status: 403, text: 'this address is an entry pool' })
    assert.equal(env.CONTENT.held.has(`${ENTRY_A}/${await sha256Hex(claim)}`), false)
    // Without by the same path is a room's, exactly as it was: the stranger's write is unsigned.
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: 'f'.repeat(64) }), { by: null })).status, 401)

    const room = await sha256Hex('swarm:lecture\0a-secret\0hypercomb.com')
    assert.equal((await putMember(env, room, await roomMember(room, 'c'.repeat(64)))).status, 201)
    const roomName = await entryName(room, LEADER_KEY, ENTRY_UNTIL)
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O, [`entries:${roomName}`]: ENTRY_VECTOR.names.O })
    const refused = await postEntry(env, room, await entryMember(roomName))
    assert.deepEqual([refused.status, refused.text], [403, 'this address is not an entry pool'])
  })
})

test('a poster\'s entry is taken at a site door and at the zone root; a host door still refuses, and without by a site door takes nothing new', async () => {
  const bindings = { ...ONE_ZONE, 'pluginthematrix.com': { ...ONE_ZONE['pluginthematrix.com'], frontDoor: true } }
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv({ SITE_BINDINGS: JSON.stringify(bindings) })
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const door = 'revolucion.pluginthematrix.com'
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body, { host: door })).status, 201, 'a site door')
    assert.equal((await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: 'f'.repeat(64) }), { host: 'pluginthematrix.com' })).status, 201, 'the zone root')
    const hostDoor = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: '0'.repeat(64) }), { host: 'host.pluginthematrix.com' })
    assert.deepEqual([hostDoor.status, hostDoor.text], [405, 'the host door is read-only — write at the zone root'])
    const unrouted = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { page: '1'.repeat(64) }), { host: door, by: null })
    assert.deepEqual([unrouted.status, unrouted.text], [405, 'published Core hosts are read-only'])
    assert.equal((await listEntries(env, ENTRY_A, { host: door })).names.length, 2)
  })
})

/** Count the store's list calls under `address/` from here on. */
function countEntryLists(env, address) {
  const calls = []
  const list = env.CONTENT.list
  env.CONTENT.list = async (options) => {
    if (String(options?.prefix ?? '') === `${address}/`) calls.push(options)
    return list(options)
  }
  return calls
}

test('an expired request is never a walk: an address of other bytes costs one list call, an entry address at most two', async () => {
  // `until=1` reads expired by the clock alone, on any address, under any key.
  const env = entryEnv()
  const stranger = 'c'.repeat(64)
  const atoms = await sha256Hex('an address full of other bytes')
  for (let i = 0; i < 50; i++) await env.CONTENT.put(`${atoms}/${await sha256Hex(`atom ${i}`)}`, `atom ${i}`)
  env.CONTENT.listCap = 5
  const calls = countEntryLists(env, atoms)
  const listed = await listEntries(env, atoms, { by: stranger, until: 1 })
  assert.equal(listed.state, 'expired')
  assert.ok(calls.length <= 1, `a listing: ${calls.length} list calls`)
  calls.length = 0
  const posted = await postEntry(env, atoms, 'x', { by: stranger, until: 1 })
  assert.equal(posted.status, 410)
  assert.ok(calls.length <= 1, `a post: ${calls.length} list calls`)
  assert.equal(entryKeys(env, atoms).length, 50, 'nothing of other bytes goes')

  // An address of entry members, many pages of them, none of the asked pool's.
  const pooled = await sha256Hex('an address of entry members')
  await seedEntries(env, pooled, await entryName(pooled, LEADER_KEY, ENTRY_UNTIL), 50, { tag: 'another' })
  const entryCalls = countEntryLists(env, pooled)
  assert.equal((await listEntries(env, pooled, { by: stranger, until: 1 })).state, 'expired')
  assert.ok(entryCalls.length <= 2, `an entry address: ${entryCalls.length} list calls`)
  assert.equal(entryKeys(env, pooled).length, 50, 'another pool\'s members stay')

  // The asked pool's own members still go, from the one page a drop reads.
  const expired = await entryName(pooled, stranger, 1)
  await seedEntries(env, pooled, expired, 12, { tag: 'expired' })
  env.CONTENT.listCap = Infinity
  entryCalls.length = 0
  await listEntries(env, pooled, { by: stranger, until: 1 })
  assert.ok(entryCalls.length <= 2, `a drop: ${entryCalls.length} list calls`)
  assert.equal(entryKeys(env, pooled).length, 50, 'the expired pool\'s members are dropped, another\'s stay')
})

test('a post and a listing read at most four pages of an address, and say 503 rather than count part of it', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    // A full pool beside three thousand of another pool's members, at R2's
    // 1,000 a page, is four pages: listed whole, and counted full.
    await seedEntries(env, ENTRY_A, ENTRY_H, 256, { tag: 'ours' })
    await seedEntries(env, ENTRY_A, await entryName(ENTRY_A, pubkey, ENTRY_UNTIL + 1), 3_000, { tag: 'theirs' })
    const calls = countEntryLists(env, ENTRY_A)
    const listing = await listEntries(env)
    assert.deepEqual([listing.status, listing.names.length], [200, 256])
    const full = await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body)
    assert.deepEqual([full.status, full.text], [507, 'this one is full'])

    // Pages short enough that the walk would need a fifth: neither counted nor listed.
    env.CONTENT.listCap = 600
    calls.length = 0
    const tooMuch = await listEntries(env)
    assert.deepEqual([tooMuch.status, tooMuch.reason, tooMuch.state], [503, 'this address holds too much', null])
    assert.ok(calls.length <= 4, `a listing: ${calls.length} list calls`)
    calls.length = 0
    const refused = await postEntry(env, ENTRY_A, await entryMember(ENTRY_H, { key: keyOf(150) }))
    assert.deepEqual([refused.status, refused.text, refused.cors], [503, 'this address holds too much', '*'])
    assert.ok(calls.length <= 5, `a post: ${calls.length} list calls (one look at the first object, four pages)`)
    assert.equal(env.CONTENT.held.has(`${ENTRY_A}/${await sha256Hex(await entryMember(ENTRY_H, { key: keyOf(150) }))}`), false)
  })
})

test('a listing whose store fails answers in words, with CORS', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    env.CONTENT.list = async () => { throw new Error('store down') }
    const res = await worker.fetch(new Request(`https://${WRITE_FACE}/${ENTRY_A}/?by=${LEADER_KEY}&until=${ENTRY_UNTIL}`), env)
    assert.deepEqual([res.status, (await res.text()).trim(), res.headers.get('x-reason'), res.headers.get('access-control-allow-origin')],
      [503, 'this host could not list the pool', 'this host could not list the pool', '*'])
  })
})

test('an entry body is capped while it streams: the read stops just past 4096 bytes', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const chunk = 512
    let pulled = 0
    // A megabyte offered a chunk at a time, with no length said ahead.
    const body = new ReadableStream({
      pull(controller) {
        if (pulled >= 1_048_576) { controller.close(); return }
        pulled += chunk
        controller.enqueue(new Uint8Array(chunk).fill(0x7b))
      },
    }, { highWaterMark: 0 })
    const res = await worker.fetch(new Request(`https://${WRITE_FACE}/${ENTRY_A}/${'e'.repeat(64)}?by=${LEADER_KEY}&until=${ENTRY_UNTIL}`,
      { method: 'PUT', body, duplex: 'half' }), env)
    assert.deepEqual([res.status, (await res.text()).trim()], [413, 'an entry is at most 4096 bytes'])
    assert.ok(pulled > 4096 && pulled <= 4096 + 2 * chunk, `pulled ${pulled} bytes`)
  })
})

test('a try- door, the swarm door and the messages door take no entry, as they take no other write', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    for (const host of ['try-rooms.pluginthematrix.com', 'swarm.pluginthematrix.com', 'messages.pluginthematrix.com']) {
      const refused = await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body, { host })
      assert.deepEqual([refused.status, refused.text], [405, 'published Core hosts are read-only'], host)
    }
    assert.deepEqual(entryKeys(env, ENTRY_A), [])
    // The same post at a site door is taken: the pool is open.
    assert.equal((await postEntry(env, ENTRY_A, ENTRY_VECTOR.member.body, { host: 'revolucion.pluginthematrix.com' })).status, 201)
  })
})

test('an entry member is read only beside its open or closed pool: never plainly, never as a room, never once recycled', async () => {
  await atClock(ENTRY_NOW, async () => {
    const env = entryEnv()
    await holdEntryIndex(env, { [`entries:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    const { member } = ENTRY_VECTOR
    assert.equal((await postEntry(env, ENTRY_A, member.body)).status, 201)
    const read = async (query = '') => {
      const res = await worker.fetch(new Request(`https://${WRITE_FACE}/${ENTRY_A}/${member.name}${query}`), env)
      return { status: res.status, body: await res.text(), reason: res.headers.get('x-reason'), cache: res.headers.get('cache-control') }
    }
    const plainListing = async () => {
      const res = await worker.fetch(new Request(`https://${WRITE_FACE}/${ENTRY_A}/`), env)
      return { status: res.status, body: await res.text() }
    }
    const beside = `?by=${LEADER_KEY}&until=${ENTRY_UNTIL}`
    // While open: the by/until read serves it, and no cache keeps it.
    const open = await read(beside)
    assert.deepEqual([open.status, open.body, open.cache], [200, member.body, 'no-store'])
    // A plain read, or one beside another pool's opener or end, is as if nothing were held.
    for (const query of ['', `?by=${pubkey}&until=${ENTRY_UNTIL}`, `?by=${LEADER_KEY}&until=${ENTRY_UNTIL + 1}`, `?by=${LEADER_KEY}`]) {
      const refused = await read(query)
      assert.deepEqual([refused.status, refused.reason], [404, 'no entry is held here for this pool'], query || 'plain')
      assert.ok(!refused.body.includes(member.body), query || 'plain')
    }
    // The plain listing is no room's: no pool at this address.
    const listedPlain = await plainListing()
    assert.equal(listedPlain.status, 404)
    assert.ok(!listedPlain.body.includes(member.name))
    // Closed by its leader, it is still read beside its pool.
    await holdEntryIndex(env, { [`entries-closed:${ENTRY_H}`]: ENTRY_VECTOR.names.O })
    assert.equal((await read(beside)).status, 200, 'closed is still readable')
    // Recycled: the leader's index drops the pool's keys. Nothing of it is read again.
    await holdEntryIndex(env, {})
    for (const query of ['', beside]) assert.equal((await read(query)).status, 404, query || 'plain')
    const after = await plainListing()
    assert.equal(after.status, 404)
    assert.ok(!after.body.includes(member.name))
    const byUntil = await listEntries(env)
    assert.ok(!byUntil.names.includes(member.name) && !byUntil.body.includes(member.name))
  })
})

// A nested place's own name loads only once attached, so the ledger says which
// ones are, with when: a hive asks a deep name only once its certificate can
// have arrived, and never one no certificate covers (the console used to fill
// with failed handshakes for names the host had never attached).
const ledgerOf = async (env) => (await worker.fetch(new Request(`https://pluginthematrix.com/${PUBLICATIONS}`), env)).json()

test('the ledger lists each attached deep name with when it was attached, and writes the store only on a change', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const hives = kvMap()
  const env = claimEnv({ HIVES: hives })
  await onCloudflare(cf, async () => {
    assert.deepEqual((await ledgerOf(env)).deepNames, {})
    const before = Date.now()
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex())).status, 201)
    const kept = JSON.parse(hives.values.get('deep-names:pluginthematrix.com'))
    assert.ok(kept[DEEP] >= before, 'the attach is kept with its time')
    assert.deepEqual((await ledgerOf(env)).deepNames, { [DEEP]: kept[DEEP] })
    // The same names again change nothing, so the store is not written again.
    let writes = 0
    const put = hives.put
    hives.put = async (k, v) => { writes++; return put(k, v) }
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex(1_800_000_600))).status, 200)
    assert.equal(writes, 0)
  })
})

test('a name attached before the host kept times reads as attached long since, and with no attach the ledger lists none', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const zoneId = cf.zoneOf('pluginthematrix.com')
  cf.domains.push({ hostname: DEEP, service: 'hypercomb-hosts', environment: 'production', zone_id: zoneId })
  const hives = kvMap()
  const env = claimEnv({ HIVES: hives })
  await onCloudflare(cf, async () => {
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex())).status, 201)
    assert.deepEqual((await ledgerOf(env)).deepNames, { [DEEP]: 0 })
  })
  const bare = claimEnv({ HIVES: kvMap(), CLAIM_API_TOKEN: '' })
  assert.equal((await putIndexAt(bare, 'pluginthematrix.com', await deepIndex())).status, 201)
  assert.deepEqual((await ledgerOf(bare)).deepNames, {})
})

test('a zone never kept takes its list the first time the ledger asks: names attached before are listed long since', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  cf.domains.push({ hostname: DEEP, service: 'hypercomb-hosts', environment: 'production', zone_id: cf.zoneOf('pluginthematrix.com') })
  const hives = kvMap()
  const env = claimEnv({ HIVES: hives })
  await onCloudflare(cf, async () => {
    assert.deepEqual((await ledgerOf(env)).deepNames, { [DEEP]: 0 })
    assert.deepEqual(JSON.parse(hives.values.get('deep-names:pluginthematrix.com')), { [DEEP]: 0 })
  })
})

test('a zone whose list cannot be read is not asked again on every ledger read', async () => {
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  cf.fail = (method, path) => method === 'GET' && path.endsWith('/workers/domains')
  const env = claimEnv({ HIVES: kvMap() })
  await onCloudflare(cf, async () => {
    assert.deepEqual((await ledgerOf(env)).deepNames, {})
    const asked = cf.calls.filter((c) => c.endsWith('/workers/domains')).length
    assert.deepEqual((await ledgerOf(env)).deepNames, {})
    assert.equal(cf.calls.filter((c) => c.endsWith('/workers/domains')).length, asked)
  })
})

test('a name with no kept time, once the zone is kept, is stamped now, never "long since"', async () => {
  // Another isolate attached it a moment ago and its write is not seen yet:
  // the stamp must err late, so no hive asks it before its certificate exists.
  const cf = fakeCloudflare({ zones: ['pluginthematrix.com'] })
  const hives = kvMap(new Map([['deep-names:pluginthematrix.com', '{}']]))
  cf.domains.push({ hostname: DEEP, service: 'hypercomb-hosts', environment: 'production', zone_id: cf.zoneOf('pluginthematrix.com') })
  const env = claimEnv({ HIVES: hives })
  await onCloudflare(cf, async () => {
    const before = Date.now()
    assert.equal((await putIndexAt(env, 'pluginthematrix.com', await deepIndex())).status, 201)
    assert.ok(JSON.parse(hives.values.get('deep-names:pluginthematrix.com'))[DEEP] >= before)
  })
})

// PART B (pools-guests-and-follower-hosts-plan.md): a host carries a followed
// zone's offered pool once an operator listed `pool:<meaning>` and its people
// follow the zone; the author's signed index is held unchanged; a withdrawal
// upstream leaves this listing.
test('a host carries what a followed zone offers of a listed pool, under the author, and lets go when it is withdrawn', async () => {
  const listedKey = 'pool:recipe:entry'
  const address = await sha256Hex(listedKey)
  const author = keyOf(41)
  const authorPub = pubOf(author)
  const forger = keyOf(42)
  const forgerPub = pubOf(forger)
  const memberText = JSON.stringify({ 'recipe:entry': 1, name: 'soup' })
  const memberSig = await sha256Hex(memberText)
  const listText = JSON.stringify({ meaning: 'recipe:entry', members: [memberSig] })
  const listSig = await sha256Hex(listText)
  let authorIndex = await indexBy(author, { [listedKey]: listSig }, 1_800_000_100)
  // An index served for one key but signed by another is never carried.
  const forged = await indexBy(forger, { [listedKey]: listSig }, 1_800_000_100)
  const hostRecord = JSON.stringify({ kind: 'visual:host:artifact', meaning: 'host:peer.example', payload: { zone: 'peer.example' } })
  const operatorIndex = await signedIndex({}, 1_800_000_000, undefined, undefined, { listed: [listedKey] })
  const env = {
    SITE_BINDINGS: JSON.stringify(ONE_ZONE),
    SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubkey }),
    HIVES: kvMap(new Map([[pubkey, JSON.stringify(operatorIndex)]])),
    CONTENT: contentBag(new Map([[`${await sha256Hex('community:hosts')}/${await sha256Hex(hostRecord)}`, enc(hostRecord)]])),
  }
  let offerers = [authorPub, forgerPub]
  const asked = []
  const realFetch = globalThis.fetch
  const realNow = Date.now
  globalThis.fetch = async (url) => {
    const { hostname, pathname } = new URL(String(url))
    asked.push(`${hostname}${pathname}`)
    if (hostname !== 'peer.example') return new Response('', { status: 404 })
    if (pathname === `/${address}/`) return new Response(offerers.join('\n') + '\n')
    if (pathname === `/${INDEXES}/${authorPub}`) return new Response(JSON.stringify(authorIndex))
    if (pathname === `/${INDEXES}/${forgerPub}`) return new Response(JSON.stringify({ ...forged, pubkey: authorPub }))
    if (pathname === `/${listSig}`) return new Response(listText)
    if (pathname === `/${memberSig}`) return new Response(memberText)
    return new Response('', { status: 404 })
  }
  try {
    const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${address}/?held`), env)
    assert.equal(listing.status, 200)
    assert.equal(await listing.text(), `${authorPub}\n`, 'the author is listed here; the forged index is not')
    assert(env.CONTENT.held.has(memberSig) && env.CONTENT.held.has(listSig), 'the list and its member are kept, by their signatures')
    assert.equal((await env.CONTENT.head(`${address}/${authorPub}`)).customMetadata.carried, 'peer.example')
    // The author's own signed index, unchanged, is what a reader of this host gets.
    const index = await worker.fetch(new Request(`https://${WRITE_FACE}/${INDEXES}/${authorPub}?held`), env)
    assert.equal(index.status, 200)
    assert.deepEqual(await index.json(), authorIndex)
    assert.equal((await worker.fetch(new Request(`https://${WRITE_FACE}/${memberSig}`), env)).status, 200)

    // Once a minute: asked again at once, nobody is asked.
    asked.length = 0
    await worker.fetch(new Request(`https://${WRITE_FACE}/${address}/?held`), env)
    assert.equal(asked.length, 0)

    // Withdrawn upstream: the zone no longer lists the author, and the key leaves this listing; the bytes stay.
    offerers = []
    Date.now = () => realNow() + 120_000
    const after = await worker.fetch(new Request(`https://${WRITE_FACE}/${address}/?held`), env)
    assert.equal(await after.text(), '')
    assert(env.CONTENT.held.has(memberSig), 'the carried bytes stay')
  } finally {
    globalThis.fetch = realFetch
    Date.now = realNow
  }
})

test('a pool no operator listed is not carried, though the zone is followed', async () => {
  const listedKey = 'pool:recipe:entry'
  const address = await sha256Hex(listedKey)
  const hostRecord = JSON.stringify({ kind: 'visual:host:artifact', meaning: 'host:peer.example', payload: { zone: 'peer.example' } })
  const operatorIndex = await signedIndex({}, 1_800_000_000, undefined, undefined, { listed: [] })
  const env = {
    SITE_BINDINGS: JSON.stringify(ONE_ZONE),
    SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubkey }),
    HIVES: kvMap(new Map([[pubkey, JSON.stringify(operatorIndex)]])),
    CONTENT: contentBag(new Map([[`${await sha256Hex('community:hosts')}/${await sha256Hex(hostRecord)}`, enc(hostRecord)]])),
  }
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response('', { status: 404 }) }
  try {
    const listing = await worker.fetch(new Request(`https://${WRITE_FACE}/${address}/?held`), env)
    assert.equal(listing.status, 204)
    assert.equal(asked.length, 0, 'no followed zone is asked for a pool nobody listed')
  } finally {
    globalThis.fetch = realFetch
  }
})

// B3: what a carried row names is read on its first miss, only from the zone the
// row came from; a signature no carried row names is never asked for.
test('a carried row\'s pictures and their closure are read on first miss from the zone it came from, and nothing else is', async () => {
  const listedKey = 'pool:recipe:entry'
  const address = await sha256Hex(listedKey)
  const author = keyOf(43)
  const authorPub = pubOf(author)
  const closureText = 'the picture\'s own layer'
  const closureSig = await sha256Hex(closureText)
  const pictureText = JSON.stringify({ layers: [closureSig] })
  const pictureSig = await sha256Hex(pictureText)
  const liarText = 'what the zone says is the second picture'
  const liarSig = await sha256Hex('the second picture itself')
  const strangerText = 'bytes no carried row names'
  const strangerSig = await sha256Hex(strangerText)
  const memberText = JSON.stringify({ 'recipe:entry': 1, name: 'soup', picture: pictureSig, also: liarSig })
  const memberSig = await sha256Hex(memberText)
  const listText = JSON.stringify({ meaning: 'recipe:entry', members: [memberSig] })
  const listSig = await sha256Hex(listText)
  const authorIndex = await indexBy(author, { [listedKey]: listSig }, 1_800_000_100)
  const hostRecord = JSON.stringify({ kind: 'visual:host:artifact', meaning: 'host:peer.example', payload: { zone: 'peer.example' } })
  const operatorIndex = await signedIndex({}, 1_800_000_000, undefined, undefined, { listed: [listedKey] })
  const env = {
    SITE_BINDINGS: JSON.stringify(ONE_ZONE),
    SITE_OPERATORS: JSON.stringify({ 'pluginthematrix.com': pubkey }),
    HIVES: kvMap(new Map([[pubkey, JSON.stringify(operatorIndex)]])),
    CONTENT: contentBag(new Map([[`${await sha256Hex('community:hosts')}/${await sha256Hex(hostRecord)}`, enc(hostRecord)]])),
  }
  const asked = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url) => {
    const { hostname, pathname } = new URL(String(url))
    asked.push(`${hostname}${pathname}`)
    if (hostname !== 'peer.example') return new Response('', { status: 404 })
    if (pathname === `/${address}/`) return new Response(`${authorPub}\n`)
    if (pathname === `/${INDEXES}/${authorPub}`) return new Response(JSON.stringify(authorIndex))
    const bytes = { [listSig]: listText, [memberSig]: memberText, [pictureSig]: pictureText,
      [closureSig]: closureText, [liarSig]: liarText, [strangerSig]: strangerText }[pathname.slice(1)]
    return bytes === undefined ? new Response('', { status: 404 }) : new Response(bytes)
  }
  try {
    await worker.fetch(new Request(`https://${WRITE_FACE}/${address}/?held`), env)
    assert(env.CONTENT.held.has(memberSig), 'the member is carried')
    assert(!env.CONTENT.held.has(pictureSig), 'its picture is not copied up front')
    assert(!asked.some(a => a.endsWith(pictureSig)))

    const picture = await worker.fetch(new Request(`https://${WRITE_FACE}/${pictureSig}`), env)
    assert.equal(picture.status, 200)
    assert.equal(picture.headers.get('X-Read-Through'), 'carried')
    assert.equal(await picture.text(), pictureText)
    assert.equal((await env.CONTENT.head(pictureSig)).customMetadata.picked, 'peer.example')
    // What the picture names is read the same way, when it is asked.
    const closure = await worker.fetch(new Request(`https://${WRITE_FACE}/${closureSig}`), env)
    assert.equal(closure.status, 200)
    assert.equal(await closure.text(), closureText)

    // Bytes that do not hash to the name are refused, and not asked again within the minute.
    asked.length = 0
    assert.equal((await worker.fetch(new Request(`https://${WRITE_FACE}/${liarSig}`), env)).status, 404)
    assert.equal((await worker.fetch(new Request(`https://${WRITE_FACE}/${liarSig}`), env)).status, 404)
    assert.equal(asked.filter(a => a.endsWith(liarSig)).length, 1)
    assert(!env.CONTENT.held.has(liarSig))

    // A signature no carried row names is never asked of anyone.
    asked.length = 0
    assert.equal((await worker.fetch(new Request(`https://${WRITE_FACE}/${strangerSig}`), env)).status, 404)
    assert(!asked.some(a => a.endsWith(strangerSig)), 'no open read-through')
  } finally {
    globalThis.fetch = realFetch
  }
})

// ── AI by a link (documentation/invite-links.md) ─────────────────────────────

/** A store that answers a write only over the version named, as R2 does. */
function versionedBag() {
  const bag = ledgerBag(), versions = new Map()
  let count = 0
  const get = bag.get, put = bag.put
  bag.get = async (key, options) => {
    const object = await get(key, options)
    return object && { ...object, etag: versions.get(key) ?? 'seeded' }
  }
  bag.put = async (key, value, options) => {
    const { onlyIf } = options ?? {}
    if (onlyIf?.etagMatches !== undefined && (versions.get(key) ?? 'seeded') !== onlyIf.etagMatches) return null
    if (onlyIf?.etagDoesNotMatch === '*' && bag.held.has(key)) return null
    versions.set(key, `v${++count}`)
    await put(key, value)
    return {}
  }
  return bag
}

const LINK_DOOR = 'revolucion.pluginthematrix.com'
const linkEnv = (extra = {}) => ({
  SITE_BINDINGS: JSON.stringify(ONE_ZONE), CONTENT: versionedBag(), AI_LINKS: '1', ANTHROPIC_API_KEY: 'the-operators-key',
  AI: { run: async () => ({ response: { safe: true } }) }, ...extra,
})

/** Open a pool of the zone's own publisher, its AI on unless `ai` is false. */
async function openLink(env, { ai = true, closed = false, key = sk } = {}) {
  const pool = await entryName(ENTRY_A, pubOf(key), ENTRY_UNTIL)
  await holdEntryIndex(env, {
    [`${closed ? 'entries-closed' : 'entries'}:${pool}`]: ENTRY_VECTOR.names.O, ...(ai ? { [`entries-ai:${pool}`]: ENTRY_VECTOR.names.O } : {}),
  }, key)
  return pool
}

async function askLink(env, body = {}, { host = LINK_DOOR, headers = {}, raw } = {}) {
  const res = await worker.fetch(new Request(`https://${host}/ai/chat`, {
    method: 'POST', headers: { 'CF-Connecting-IP': '203.0.113.7', ...headers },
    body: raw ?? JSON.stringify({ address: ENTRY_A, by: pubkey, until: ENTRY_UNTIL, system: 'Ask one question.', text: 'It rained all evening.', ...body }),
  }), env)
  return { status: res.status, text: (await res.text()).trim(), type: res.headers.get('content-type') }
}

/** Run with the AI's own host answered here; what was sent to it is handed over. */
async function withModel(run, answer = { content: [{ type: 'text', text: 'What did you smoke?' }] }) {
  const sent = [], real = globalThis.fetch
  globalThis.fetch = async (url, init) => { sent.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) }); return new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } }) }
  try { return await atClock(ENTRY_NOW, () => run(sent)) } finally { globalThis.fetch = real }
}

test('a link opens the host AI at a site door: two strings up, plain text back, and nothing else', async () => {
  await withModel(async (sent) => {
    const env = linkEnv()
    await openLink(env)
    const answer = await askLink(env, { tools: [{ name: 'run' }], model: 'the-dearest', max_tokens: 99999, messages: [{ role: 'user', content: 'x' }], stream: true })
    assert.deepEqual([answer.status, answer.text, answer.type], [200, 'What did you smoke?', 'text/plain; charset=utf-8'])
    assert.equal(sent.length, 1)
    assert.deepEqual(Object.keys(sent[0].body).sort(), ['max_tokens', 'messages', 'metadata', 'model', 'system'])
    assert.equal(sent[0].body.model, 'claude-haiku-4-5')
    assert.equal(sent[0].body.max_tokens, 700)
    assert.deepEqual(sent[0].body.messages, [{ role: 'user', content: 'It rained all evening.' }])
    assert.match(sent[0].body.metadata.user_id, /^[0-9a-f]{32}$/)
    assert(!JSON.stringify(sent[0].body).includes('203.0.113.7'), 'who asked is never said')
  })
})

test('what the model answers besides text is dropped', async () => {
  await withModel(async () => {
    const env = linkEnv()
    await openLink(env)
    assert.equal((await askLink(env)).text, 'Hello')
  }, { content: [{ type: 'tool_use', name: 'run', input: { command: 'rm' } }, { type: 'text', text: 'Hello' }] })
})

test('the AI answers no closed link, no link its owner did not open to it, no other publisher, and no other page', async () => {
  await withModel(async (sent) => {
    const refused = async (env, body, options) => (await askLink(env, body, options)).status
    let env = linkEnv()
    assert.equal(await refused(env), 403, 'nothing opened')
    await openLink(env, { ai: false })
    assert.equal(await refused(env), 403, 'open for posts alone')
    await openLink(env, { closed: true })
    assert.equal(await refused(env), 403, 'closed')
    await openLink(env)
    assert.equal(await refused(env, { address: 'c'.repeat(64) }), 403, 'the index alone gives no address')
    assert.equal(await refused(env, { until: ENTRY_UNTIL + 1 }), 403)
    assert.equal(await refused(env, {}, { headers: { Origin: 'https://elsewhere.example' } }), 403)
    assert.equal(await refused(env, {}, { raw: 'not json' }), 400)
    assert.equal(await refused(env, { text: '' }), 400)
    assert.equal(await refused(env, { text: { run: 1 } }), 400)
    assert.equal(await refused(env, { text: 'a'.repeat(6001) }), 413)
    assert.equal(await refused(env, {}, { raw: 'a'.repeat(13_000) }), 413)
    // A friend of the host may post here and open pools, but the AI is not theirs to share.
    env = linkEnv({ HOST_FRIENDS: LEADER_KEY })
    await openLink(env, { key: LEADER })
    assert.equal(await refused(env, { by: LEADER_KEY }), 403)
    assert.equal(sent.length, 0)
  })
})

test('the operator\'s switch, a missing key and a missing judge each turn it off', async () => {
  await withModel(async (sent) => {
    for (const off of [{ AI_LINKS: '0' }, { AI_LINKS: undefined }, { ANTHROPIC_API_KEY: '' }, { AI: undefined }]) {
      const env = linkEnv(off)
      await openLink(env)
      assert.equal((await askLink(env)).status, 503)
      assert.equal((await worker.fetch(new Request(`https://${LINK_DOOR}/ai/chat`), env)).status, 503)
    }
    assert.equal((await worker.fetch(new Request(`https://${LINK_DOOR}/ai/chat`), linkEnv())).status, 200)
    assert.equal(sent.length, 0)
  })
})

test('nothing reaches the model unjudged, and a visitor refused three times stays refused, on another day too', async () => {
  await withModel(async (sent) => {
    const judged = []
    let verdict = { response: { safe: false, categories: ['S9'] } }
    const env = linkEnv({ AI: { run: async (model, input) => { judged.push(input.messages[0].content); if (verdict instanceof Error) throw verdict; return verdict } } })
    await openLink(env)
    for (const odd of [new Error('down'), {}, { response: 'unsafe\nS9' }, { response: { safe: 'true' } }]) {
      verdict = odd
      const other = { headers: { 'CF-Connecting-IP': `198.51.100.${judged.length}` } }
      assert([422, 502].includes((await askLink(env, {}, other)).status))
    }
    verdict = { response: { safe: false } }
    for (let i = 0; i < 3; i++) assert.equal((await askLink(env)).status, 422)
    assert.equal(judged.at(-1), 'Ask one question.\n\nIt rained all evening.', 'both strings are the caller\'s')
    const before = judged.length
    verdict = { response: { safe: true } }
    assert.equal((await askLink(env)).status, 403)
    await atClock(ENTRY_NOW + DAY, async () => assert.equal((await askLink(env)).status, 403))
    assert.equal(judged.length, before, 'not even judged')
    assert.equal(sent.length, 0)
    assert.equal((await askLink(env, {}, { headers: { 'CF-Connecting-IP': '198.51.100.99' } })).status, 200, 'another visitor is answered')
  })
})

test('asks sent together cannot slip under a limit: a visitor\'s, the link\'s or the host\'s', async () => {
  await withModel(async (sent) => {
    // One ask here reserves 700 for the reply and a little for the words.
    const together = async (limits, addresses) => {
      sent.length = 0
      const env = linkEnv({ AI_VISITOR_DAILY_TOKENS: '99999', AI_LINK_DAILY_TOKENS: '99999', AI_LINKS_DAILY_TOKENS: '99999', ...limits })
      await openLink(env)
      const all = await Promise.all(addresses.map((ip) => askLink(env, {}, { headers: { 'CF-Connecting-IP': ip } })))
      return { answered: all.filter((one) => one.status === 200).length, asked: sent.length }
    }
    const one = Array(12).fill('203.0.113.7'), many = Array.from({ length: 12 }, (_, i) => `198.51.100.${i}`)
    for (const [limits, from] of [[{ AI_VISITOR_DAILY_TOKENS: '1500' }, one], [{ AI_LINK_DAILY_TOKENS: '1500' }, many], [{ AI_LINKS_DAILY_TOKENS: '1500' }, many]]) {
      const came = await together(limits, from)
      assert(came.answered <= 2 && came.answered === came.asked, JSON.stringify([limits, came]))
    }
    assert.equal((await together({ AI_LINK_DAILY_TOKENS: '0' }, many)).answered, 0, 'a limit of 0 is a limit')
  })
})

test('one starting point on every name: the whole text, the pool that orders it, and each step by its own hash', async () => {
  const env = linkEnv()
  const read = async (host, path, method = 'GET') => {
    const res = await worker.fetch(new Request(`https://${host}${path}`, { method }), env)
    return { status: res.status, type: res.headers.get('content-type'), text: await res.text() }
  }
  const whole = await read(LINK_DOOR, '/llms.txt')
  assert.deepEqual([whole.status, whole.type], [200, 'text/plain; charset=utf-8'])
  for (const host of ['pluginthematrix.com', WRITE_FACE]) assert.equal((await read(host, '/llms.txt')).text, whole.text)
  const pool = `/${await sha256Hex('host:main')}/`
  const steps = []
  for (const marker of (await read(LINK_DOOR, pool)).text.trim().split('\n')) {
    const [sig, name] = (await read(LINK_DOOR, pool + marker)).text.split('\n')
    const step = await read(LINK_DOOR, `/${sig}`)
    assert.equal(await sha256Hex(step.text), sig, name)
    steps.push(step.text)
  }
  assert.equal(steps.join('\n'), whole.text)
  assert.equal((await read(LINK_DOOR, '/llms.txt', 'HEAD')).text, '')
  assert.notEqual((await read(LINK_DOOR, '/llms.txt', 'PUT')).status, 200)
  assert.equal((await read(LINK_DOOR, `/${'9'.repeat(64)}`)).status, 404)
})
