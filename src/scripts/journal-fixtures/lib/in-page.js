// scripts/journal-fixtures/lib/in-page.js
//
// PLAIN BROWSER JAVASCRIPT. Node never loads this file: seed-hive.ts reads it
// as text and Playwright puts it into the page before the shell's own code, so
// it is there again after a reload. It is kept out of TypeScript on purpose: a
// function handed to the page through a transpiler arrives wrapped in helpers
// the page does not have.
//
// It gives the seeding one small object, `window.__journalFixture`, that only
// READS the hive through the services the shell registers, with three acts:
//
//   say(text)             hand a line to the command line as the shell's own doors
//                         do (`command:submit` sent with `emitTransient`, as the
//                         phone's Add sheet and the changes queen send it): a line
//                         is a command, so it is never left on the bus to be
//                         replayed to a command line that mounts later
//   writeWords(home, t)   keep words on a tile's page, by the journal scene's own
//                         two calls (journal-scene.drone.ts `#keepNow`): the words
//                         as a resource, its signature in the tile's `page` slot
//   wakeView(view)        load the bees that sleep until a view is entered (plan
//                         5.1), by the loader's own call (script-preloader.ts
//                         `wakeView`, what entering the view calls); loads code,
//                         changes nothing the participant holds
//
// Nothing here touches storage directly, dispatches `synchronize`, or names a
// pool. Every answer is plain data.
//
// THE JOURNAL MAY SLEEP. Today the scene's drone loads at boot and registers the
// view (with its traits) and the `journal` word. The carve (plan W0-10) makes the
// drone sleep until its view is entered, and a queen may sleep until her word is
// said. So the journal is asked for only what is awake from the start: the page
// slot (the awake registry bee holds it) and the word `journal`, awake or asleep.
// Whether a tile is a journal is read from its own mark, never from the view's
// descriptor; the view's traits are asked for once the view has been woken.

(() => {
  if (window.__journalFixture) return

  const KEYS = {
    commandLine: '@hypercomb.social/CommandLine',
    lineage: '@hypercomb.social/Lineage',
    store: '@hypercomb.social/Store',
    history: '@diamondcoreprocessor.com/HistoryService',
    committer: '@diamondcoreprocessor.com/LayerCommitter',
    slots: '@diamondcoreprocessor.com/LayerSlotRegistry',
    decorations: '@diamondcoreprocessor.com/DecorationService',
    visuals: '@diamondcoreprocessor.com/VisualBeeRegistry',
    preloader: '@hypercomb.social/ScriptPreloader',
    viewMode: '@hypercomb.social/ViewMode',
    traits: '@hypercomb/Traits',
    queen: '@revolucionstyle.com/JournalQueenBee',
  }
  const SIG = /^[0-9a-f]{64}$/
  // core/level-roster.ts CHILD_SLOTS: a layer's child signatures live under one of these.
  const CHILD_SLOTS = ['cells', 'layers', 'children']
  // journal-scene.drone.ts PAGE_SLOT: the signature of a tile's words.
  const PAGE_SLOT = 'page'

  const service = key => { try { return window.ioc?.get?.(key) } catch { return undefined } }
  const clean = segments => [...(segments ?? [])].map(part => String(part ?? '').trim()).filter(Boolean)

  // ── what the hive says ──────────────────────────────────────────────────

  const heard = []
  let wired = false
  const wire = () => {
    const bus = globalThis.__hypercombEffectBus
    if (!bus) return false
    if (wired) return true
    wired = true
    let fresh = false
    const keep = text => { if (fresh && text) heard.push(String(text)) }
    bus.on('toast:show', toast => keep(toast?.message ?? toast?.title))
    bus.on('activity:log', entry => keep(entry?.message))
    // The bus replays its last value to a new listener; that is old news.
    setTimeout(() => { heard.length = 0; fresh = true }, 0)
    return true
  }

  // ── reading ─────────────────────────────────────────────────────────────

  /** Does the command line know this word, awake (a queen in IoC) or asleep (the loader lists
   *  it, and wakes her when the word is said: slash-behaviour.behavior.ts `#wakeQueen`)? */
  const knowsWord = word => {
    const wanted = String(word ?? '').trim().toLowerCase()
    if (!wanted) return false
    if (wanted === 'journal' && service(KEYS.queen)) return true
    try {
      if ([...(service(KEYS.preloader)?.sleepingWords?.() ?? [])].some(entry => String(entry?.command ?? '').toLowerCase() === wanted)) return true
    } catch { /* no loader */ }
    try {
      for (const key of window.ioc?.list?.() ?? []) {
        const bee = service(key)
        if (bee && typeof bee.command === 'string' && typeof bee.invoke === 'function' && bee.command.toLowerCase() === wanted) return true
      }
    } catch { /* no list */ }
    return false
  }

  /** Which of the things the seeding needs are there yet. Only what is awake from the start is
   *  asked for: the shell's own services, the page slot, and the word that marks a tile as a
   *  journal. The scene's drone, the view it registers and the queen herself may all sleep until
   *  they are wanted (plan 5.1), so none of them is waited for here. */
  const ready = view => {
    const bus = wire()
    return {
      ioc: !!window.ioc?.get,
      bus,
      commandLine: service(KEYS.commandLine)?.mounted === true,
      lineage: typeof service(KEYS.lineage)?.explorerSegments === 'function',
      store: typeof service(KEYS.store)?.putResource === 'function',
      history: typeof service(KEYS.history)?.currentLayerAt === 'function',
      committer: typeof service(KEYS.committer)?.update === 'function',
      traits: typeof service(KEYS.traits)?.traitsAt === 'function',
      // Where a tile's marks are read: the decorations in its own layer.
      decorations: typeof service(KEYS.decorations)?.list === 'function',
      // The layer slot the words are kept in: a slot nobody registered is not kept on a layer.
      pageSlot: !!service(KEYS.slots)?.get?.(PAGE_SLOT),
      // The word that marks a tile as the view, awake or asleep.
      journalWord: knowsWord(view),
    }
  }

  /** The words of the traits a view declares, as the hive knows the view now ([] while it sleeps). */
  const declared = view => {
    try { return [...(service(KEYS.traits)?.declaredByView?.(String(view)) ?? [])].map(spec => String(spec.word)) } catch { return [] }
  }

  /** The view the surface shows now. */
  const viewMode = () => String(service(KEYS.viewMode)?.mode ?? '')

  /** Wake what sleeps until the view is entered, by the loader's own call. Answers whether the
   *  loader offered the call; what it woke shows in `declared`. */
  const wakeView = async view => {
    const preloader = service(KEYS.preloader)
    if (typeof preloader?.wakeView !== 'function') return false
    await preloader.wakeView(String(view))
    return true
  }

  /** Where the participant stands. */
  const standing = () => clean(service(KEYS.lineage)?.explorerSegments?.())

  const layerAt = async segments => {
    const history = service(KEYS.history)
    if (!history) return null
    const at = clean(segments)
    return await history.currentLayerAt(await history.sign({ explorerSegments: () => at }))
  }

  const childSigs = async layer => {
    const store = service(KEYS.store)
    for (const slot of CHILD_SLOTS) {
      const value = layer?.[slot]
      if (Array.isArray(value) && value.length) return value.map(String).filter(sig => SIG.test(sig))
      if (typeof value === 'string' && SIG.test(value)) {
        try {
          const blob = await store?.getResource?.(value)
          const parsed = blob ? JSON.parse(await blob.text()) : []
          return Array.isArray(parsed) ? parsed.map(String).filter(sig => SIG.test(sig)) : []
        } catch { return [] }
      }
    }
    return []
  }

  /** Is there a tile at this place? The root always is a place. */
  const exists = async segments => clean(segments).length === 0 || !!(await layerAt(segments))

  /** The names of a tile's children, in its own order, one per name. A child signature is a
   *  LAYER signature: it is read as a layer, never as a resource. */
  const children = async segments => {
    const history = service(KEYS.history)
    const layer = await layerAt(segments)
    if (!layer || !history?.getLayerBySig) return []
    const names = []
    for (const sig of await childSigs(layer)) {
      const child = await history.getLayerBySig(sig)
      const name = String(child?.name ?? '').trim()
      if (name && !names.includes(name)) names.push(name)
    }
    return names
  }

  /** The words a tile's page holds, and whether it has a page at all (the scene's `#pageAt`). */
  const page = async segments => {
    const store = service(KEYS.store)
    const layer = await layerAt(segments)
    const held = layer?.[PAGE_SLOT]
    const sig = Array.isArray(held) ? held[0] : held
    if (typeof sig !== 'string' || !sig || !store?.getResource) return { has: false, text: '' }
    const words = await store.getResource(sig)
    return { has: true, text: words ? (await words.text()).replace(/\s+$/, '') : '' }
  }

  /** The mark that makes a tile open as the view: the kind the view's descriptor names when the
   *  hive knows the view yet, else the one the fixture was given (what `/journal here` writes). */
  const markOf = (view, fallback) => {
    try {
      const kind = service(KEYS.visuals)?.get?.(String(view))?.decorationKind
      if (typeof kind === 'string' && kind) return kind
    } catch { /* no registry */ }
    return String(fallback ?? '')
  }

  /** Does the tile wear the mark, in its own layer? Read from the layer (decoration-manifest.ts
   *  `listDecorations`), so it holds whether or not the view is awake. */
  const marked = async (segments, kind) => {
    const decorations = service(KEYS.decorations)
    if (!kind || typeof decorations?.list !== 'function') return false
    try { return (await decorations.list({ kind, segments: clean(segments) }) ?? []).length > 0 } catch { return false }
  }

  /** Whether a tile opens as the view: it wears the view's mark. With it, the traits the view
   *  declares and the traits the tile has (both empty while the view sleeps). */
  const opensAs = async (segments, view, fallbackMark) => {
    const traits = service(KEYS.traits)
    const mark = markOf(view, fallbackMark)
    let has = []
    try { has = traits ? [...(await traits.traitsAt(clean(segments)) ?? [])].map(spec => String(spec.word)) : [] } catch { has = [] }
    return { declared: declared(view), has, mark, opens: await marked(segments, mark) }
  }

  /** How each trait of a tile resolves: `child` when a child tile of that name fills it. */
  const resolve = async segments => {
    const traits = service(KEYS.traits)
    if (!traits) return []
    return [...(await traits.resolveAt(clean(segments)) ?? [])].map(one => ({ word: String(one.word), rung: String(one.rung) }))
  }

  /** A tile and everything one level under it that the fixture cares about. */
  const tree = async (segments, view, fallbackMark) => {
    const at = clean(segments)
    const names = await children(at)
    const rows = []
    for (const name of names) {
      const words = await page([...at, name])
      rows.push({ name, hasPage: words.has, text: words.text })
    }
    const own = await page(at)
    const shown = await opensAs(at, view, fallbackMark)
    return {
      at,
      exists: await exists(at),
      view: { declared: shown.declared, has: shown.has, opens: shown.opens },
      resolves: await resolve(at),
      ownPage: { hasPage: own.has, text: own.text },
      children: rows,
    }
  }

  // ── the acts ────────────────────────────────────────────────────────────

  /** Say a line as the participant. A line is a COMMAND: it goes out with `emitTransient`, as the
   *  shell's own senders send it (add-sheet.drone.ts, changes.queen.ts), never with `emit`, which
   *  keeps the payload and replays it to whatever subscribes next: a command line mounted again
   *  later would run the line a second time, unasked (doctrine.spec.ts, "a command is never sent
   *  on the last-value-replay channel"). Answers whether a command line was there to take it. */
  const say = text => {
    const bus = globalThis.__hypercombEffectBus
    if (!bus || !wire() || typeof bus.emitTransient !== 'function') return false
    if (typeof bus.listens === 'function' && !bus.listens('command:submit')) return false
    heard.length = 0
    bus.emitTransient('command:submit', { text: String(text) })
    return true
  }

  /** Keep words on a tile's page, as the journal scene keeps them. Only the page slot is named. */
  const writeWords = async (home, text) => {
    const store = service(KEYS.store)
    const committer = service(KEYS.committer)
    const at = clean(home)
    const label = at.at(-1)
    if (!store?.putResource || !committer?.update || !label) return { ok: false, why: 'the store, the committer or the tile is missing' }
    if (!(await layerAt(at))) return { ok: false, why: `there is no tile at /${at.join('/')}` }
    const sig = await store.putResource(new Blob([String(text)], { type: 'text/plain' }))
    await committer.update([...at], { name: label, [PAGE_SLOT]: [sig] }, new Set())
    return { ok: true, sig }
  }

  window.__journalFixture = {
    ready, standing, exists, children, page, declared, viewMode, opensAs, resolve, tree, say, writeWords, wakeView,
    heard: () => heard.splice(0),
  }
})()
