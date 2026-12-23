// scripts/journal-fixtures/lib/stand-in-page.js
//
// NOT A HIVE. Plain browser JavaScript for the stand-in shell
// (lib/stand-in-shell.ts): a page that answers the handful of calls the
// seeding makes (lib/in-page.js) from a little tree kept in this page's own
// localStorage, so the seeding's machinery (the browser, the fence, the step
// loop, the reload) can be run without a dev shell.
//
// It imitates the SHAPE of the shell's services and four command words. It
// says nothing about how the real shell behaves; that is proved on a real dev
// shell, later. The one settings token below is replaced by the server.
//
// Two things it imitates on purpose, so the seeding is held to them:
//
//   THE BUS REPLAYS. `emit` keeps the last payload and hands it to every later
//   subscriber, as core's EffectBus does; `emitTransient` does not. After each
//   line its command line is mounted again (unsubscribed and subscribed), as a
//   real one is when a surface is mounted again. A line sent with `emit` is
//   then handed to it a second time; the stand-in says so (`ran a line twice`)
//   and does not run it again.
//
//   THE JOURNAL MAY SLEEP (`journal` setting):
//     awake         today: the view (its traits, its mark) and the word are there from the start
//     asleep        after the carve (plan 5.1): the word is only listed by the loader and wakes
//                   when said; the view is known only once the loader wakes it or it is entered
//     asleep-enter  the same, with a loader that offers no `wakeView`: only entering wakes it
//     absent        no journal at all: no page slot, no word, no view

(() => {
  const SETTINGS = __STAND_IN__
  const KEY = 'stand-in:hive'
  const QUEEN = '@revolucionstyle.com/JournalQueenBee'
  const mode = SETTINGS.journal
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
  const state = read() ?? { tiles: { '': { name: '', children: [] } }, marks: {}, words: {} }
  const keep = () => localStorage.setItem(KEY, JSON.stringify(state))

  let standing = []
  let viewMode = 'hexagons'
  // Is the view known to the hive: its descriptor registered, its traits declared?
  let viewKnown = mode === 'awake'
  // Is the word asleep (listed by the loader), awake (a queen in IoC), or not there?
  let word = mode === 'awake' ? 'awake' : mode === 'absent' ? 'none' : 'asleep'

  const pathOf = segments => [...segments].join('/')
  const hex = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
  const paths = new Map()
  const layerSig = async path => { const sig = await hex(`stand-in layer ${path}`); paths.set(sig, path); return sig }
  const layerAt = async path => {
    const tile = state.tiles[path]
    if (!tile) return null
    const children = []
    for (const name of tile.children) children.push(await layerSig(path ? `${path}/${name}` : name))
    return { name: tile.name, children, ...(tile.page ? { page: [tile.page] } : {}) }
  }
  const markedAncestor = segments => {
    for (let depth = segments.length; depth >= 0; depth--) {
      const path = pathOf(segments.slice(0, depth))
      if (state.marks[path] === SETTINGS.kind) return path
    }
    return null
  }
  const declared = () => viewKnown ? SETTINGS.traits.map(one => ({ word: one })) : []

  // ── the bus, as core's: last-value replay on `emit`, none on `emitTransient` ──
  const handlers = new Map()
  const last = new Map()
  const bus = {
    on: (name, handler) => {
      const set = handlers.get(name) ?? new Set()
      handlers.set(name, set)
      set.add(handler)
      if (last.has(name)) handler(last.get(name))
      return () => { set.delete(handler) }
    },
    emit: (name, payload) => { last.set(name, payload); for (const handler of [...(handlers.get(name) ?? [])]) handler(payload) },
    emitTransient: (name, payload) => { for (const handler of [...(handlers.get(name) ?? [])]) handler(payload) },
    listens: name => (handlers.get(name)?.size ?? 0) > 0,
  }
  const toast = message => bus.emit('toast:show', { message })

  const enter = () => { viewMode = SETTINGS.view; viewKnown = true }
  const wakeWord = () => { if (word === 'asleep') word = 'awake' }

  // ── the command line: four words, as lines. A commit takes a moment, as a real one does. ──
  const seen = new WeakSet()
  let unsubscribe = () => undefined
  const run = line => {
    const here = pathOf(standing)
    if (line.startsWith('/go ')) {
      const to = line.slice(4).split('/').filter(Boolean)
      if (state.tiles[pathOf(to)]) standing = to
      else toast(`no tile at /${to.join('/')}`)
    } else if (line.startsWith('/create ')) {
      const name = line.slice(8).trim()
      const path = here ? `${here}/${name}` : name
      if (!state.tiles[path]) {
        state.tiles[path] = { name, children: [] }
        state.tiles[here].children.push(name)
        keep()
      }
    } else if (word !== 'none' && (line === `/${SETTINGS.view}` || line.startsWith(`/${SETTINGS.view} `))) {
      // Saying the word wakes a queen that sleeps until it (slash-behaviour.behavior.ts #wakeQueen).
      wakeWord()
      const verb = line.slice(SETTINGS.view.length + 1).trim()
      if (verb === 'here') {
        state.marks[here] = SETTINGS.kind
        keep()
        toast('This tile opens as a journal scene now')
      } else if (verb === 'off') viewMode = 'hexagons'
      else if (verb === '') { if (viewMode === SETTINGS.view) viewMode = 'hexagons'; else enter() }
      else toast(`the stand-in's ${SETTINGS.view} word knows no "${verb}"`)
    } else toast(`the stand-in knows no "${line}"`)
  }
  const commandLine = payload => {
    if (seen.has(payload)) { toast(`the stand-in ran a line twice: ${String(payload?.text ?? '')}`); return }
    seen.add(payload)
    setTimeout(() => {
      run(String(payload?.text ?? '').trim())
      // Mounted again after every line: a line left on the bus would come back to it now.
      unsubscribe()
      unsubscribe = bus.on('command:submit', commandLine)
    }, 25)
  }

  const services = {
    '@hypercomb.social/CommandLine': { mounted: true },
    '@hypercomb.social/Lineage': { explorerSegments: () => [...standing] },
    '@hypercomb.social/ViewMode': { get mode() { return viewMode } },
    '@hypercomb.social/Store': {
      putResource: async blob => { const text = await blob.text(); const sig = await hex(text); state.words[sig] = text; keep(); return sig },
      getResource: async sig => sig in state.words ? new Blob([state.words[sig]], { type: 'text/plain' }) : null,
    },
    '@diamondcoreprocessor.com/HistoryService': {
      sign: async lineage => pathOf(lineage.explorerSegments()),
      currentLayerAt: async path => layerAt(path),
      getLayerBySig: async sig => paths.has(sig) ? layerAt(paths.get(sig)) : null,
    },
    '@diamondcoreprocessor.com/LayerCommitter': {
      update: async (segments, patch) => {
        const tile = state.tiles[pathOf(segments)]
        if (!tile) throw new Error('no such tile')
        if (Array.isArray(patch.page)) tile.page = patch.page[0]
        keep()
      },
    },
    '@diamondcoreprocessor.com/DecorationService': {
      list: async ({ kind, segments }) => state.marks[pathOf(segments)] === kind ? [{ sig: 'stand-in', record: { kind } }] : [],
    },
    '@diamondcoreprocessor.com/VisualBeeRegistry': {
      get: view => viewKnown && view === SETTINGS.view ? { view, decorationKind: SETTINGS.kind, traits: [...SETTINGS.traits] } : undefined,
    },
    '@hypercomb/Traits': {
      declaredByView: view => view === SETTINGS.view ? declared() : [],
      traitsAt: async segments => markedAncestor(segments) !== null ? declared() : [],
      resolveAt: async segments => {
        if (markedAncestor(segments) === null) return []
        const tile = state.tiles[pathOf(segments)]
        return declared().map(({ word: one }) => ({ word: one, rung: tile?.children.includes(one) ? 'child' : 'default' }))
      },
    },
    '@hypercomb.social/ScriptPreloader': {
      sleepingWords: () => word === 'asleep' ? [{ command: SETTINGS.view, description: 'the journal', className: 'JournalQueenBee' }] : [],
      ...(mode === 'asleep-enter' ? {} : { wakeView: async view => { if (view === SETTINGS.view && mode !== 'absent') viewKnown = true } }),
    },
  }
  if (mode !== 'absent') services['@diamondcoreprocessor.com/LayerSlotRegistry'] = { get: name => name === 'page' ? { slot: 'page', triggers: [] } : undefined }
  const lookUp = key => key === QUEEN ? (word === 'awake' ? { command: SETTINGS.view } : undefined) : services[key]

  // The services and the command line arrive a little after the page, as a shell's do.
  setTimeout(() => {
    globalThis.__hypercombEffectBus = bus
    unsubscribe = bus.on('command:submit', commandLine)
    window.ioc = { get: lookUp, list: () => [...Object.keys(services), ...(word === 'awake' ? [QUEEN] : [])] }
  }, 200)

  // What a real page also does: ask for things that are not its own origin. Each must be refused
  // by the seeding's fence. Both targets are in this machine's own loopback range.
  for (const url of SETTINGS.strays) {
    if (url.startsWith('ws')) { try { new WebSocket(url).onerror = () => undefined } catch { /* refused */ } }
    else fetch(url).catch(() => undefined)
  }
})()
