// revolucionstyle.com/decor/scene/journal-scene.drone.spec.ts
//
// THE THIN SCENE (carve step 3, W0-10c). Held here:
//
//   - the scene's bee imports the seam files and nothing else of the hive's
//     code (CT11): a later package changes a part of the scene by rewriting
//     its seam, never the bee;
//   - each seam exports one small, typed surface;
//   - the bee SLEEPS until the view is entered, by the build's own judge
//     (scripts/passive-queen.ts, over the same sources scripts/prepare.ts
//     reads), and nothing else in the package names its key or imports it;
//   - the generated startup barrel (side-effects.ts) lists the registry's
//     bee, each artifact's small bee, the journal's word and the bee that
//     wires it, and none of the scene's or the artifacts' code; the sleeping
//     table lists the scene, woken by the journal view;
//   - the word's bee brings nothing of the scene, the stage or an artifact;
//   - each directory of the scene has at most one file that registers, and
//     it is that directory's drone (plan 5.2): the scene's bee in scene/,
//     the word's bee in scene/word/.
//
// What the scene does is held by the characterisation specs (../characterisation),
// and what the scene wiring (W1-27) added, here at the end: the room is the
// daylight desk in jwize's composition; until the registry offers anything
// the scene waits, framed, and says quietly why; what cannot be shown shows
// the frame's designed card instead of leaving; a context lost for good goes
// back to the hexagons; and an answer the page already gives comes up chosen.
// And from W2-17: how the entry stands is told before its stage is made.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import ts from 'typescript'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bootToday, type Journal } from '../characterisation/today.test.js'
import { FakeI18n, World, settle } from '../characterisation/world.test.js'
import { en as CHROME } from './chrome/words/words.json'
import { en as SCENE } from './words/words.json'

// The desk itself is pinned here, not the pages over it (D-49).
vi.mock('./seams/pages.js', async load => (await import('../characterisation/desk-seen.test.js')).deskSeen(load))

const here = dirname(fileURLToPath(import.meta.url))
const DECOR = join(here, '..')
const ESSENTIALS_SRC = join(here, '..', '..', '..')
const rel = (path: string): string => relative(ESSENTIALS_SRC, path).replace(/\\/g, '/')

/** The seam files CT11 names, in its table's order. */
const SEAMS = [
  'draft', 'resolve', 'lifecycle', 'chrome', 'layout', 'choices', 'entry',
  'writing', 'reach', 'setting', 'traits', 'narrow', 'post-press', 'pages',
]

const parsed = (path: string): ts.SourceFile =>
  ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.ES2022, true)

/** Every module a file imports: static imports, re-exports and, unless told
 *  not to, `import()`. */
function importsOf(path: string, lazy = true): string[] {
  const out: string[] = []
  const visit = (node: ts.Node): void => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      out.push(node.moduleSpecifier.text)
    }
    if (lazy && ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [first] = node.arguments
      out.push(first && ts.isStringLiteral(first) ? first.text : '<computed>')
    }
    ts.forEachChild(node, visit)
  }
  visit(parsed(path))
  return out
}

/** The source files of the package as scripts/prepare.ts reads them for its
 *  sleeping lane: no spec, no test, no generated barrel. */
function packageSources(): Map<string, string> {
  const generated = new Set(['essentials-keys.ts', 'side-effects.ts', 'preload-effects.ts', 'sleeping-effects.ts', 'index.ts'])
  const out = new Map<string, string>()
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) { if (entry.name !== 'node_modules' && entry.name !== 'dist') walk(path); continue }
      const name = entry.name
      if (!name.endsWith('.ts') || name.endsWith('.d.ts') || generated.has(name)) continue
      if (/\.(spec|test)\.ts$/.test(name) || name.endsWith('selftest.ts')) continue
      out.set(rel(path), readFileSync(path, 'utf8'))
    }
  }
  walk(ESSENTIALS_SRC)
  return out
}

describe('the scene\'s bee', () => {
  const drone = join(here, 'journal-scene.drone.ts')

  it('imports the seam files and nothing else of the hive\'s code', () => {
    const imported = importsOf(drone)
    expect(imported.filter(path => path !== '@hypercomb/core').sort())
      .toEqual(SEAMS.map(seam => `./seams/${seam}.js`).sort())
    // The platform's base class, and nothing brought later by `import()`.
    expect(imported.filter(path => path === '@hypercomb/core')).toHaveLength(1)
  })

  it('declares the journal as the view it renders', () => {
    const source = readFileSync(drone, 'utf8')
    expect(/readonly\s+renders\s*(?::[^=]+)?=\s*\[\s*'journal'\s*\]/.test(source)).toBe(true)
  })

  it('sleeps until the view is entered, by the build\'s own judge', async () => {
    const classifier = pathToFileURL(join(ESSENTIALS_SRC, '..', 'scripts', 'passive-queen.ts')).href
    type Verdict = { sleeps?: boolean; passive?: boolean; renders?: string[]; why?: string }
    type Judge = (file: string, source: string, others: ReadonlyMap<string, string>) => Verdict
    // Loaded at run time: the build's own classifier lives outside this package's rootDir.
    const { passiveQueen, viewSleeper } =
      await import(/* @vite-ignore */ classifier) as { passiveQueen: Judge; viewSleeper: Judge }
    const others = packageSources()
    const file = rel(drone)
    const source = others.get(file)
    expect(source, 'the package sources were read without the scene').toBeDefined()
    expect(passiveQueen(file, source!, others)).toMatchObject({ passive: false })
    expect(viewSleeper(file, source!, others)).toEqual({ sleeps: true, renders: ['journal'] })
  }, 60_000)   // the classifier is loaded inside the test, slow on a busy machine
})

describe('the seams', () => {
  for (const seam of SEAMS) {
    it(`${seam}.ts exports one typed surface`, () => {
      const source = parsed(join(here, 'seams', `${seam}.ts`))
      const values: string[] = []
      for (const statement of source.statements) {
        const exported = ts.canHaveModifiers(statement)
          && ts.getModifiers(statement)?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword)
        if (!exported) continue
        if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) values.push(statement.name?.text ?? '<anonymous>')
        if (ts.isVariableStatement(statement)) {
          for (const declaration of statement.declarationList.declarations) {
            // Typed by an interface the seam states, so a rewrite keeps the surface.
            expect(declaration.type, `${seam}: ${declaration.name.getText()} has no stated type`).toBeDefined()
            values.push(declaration.name.getText())
          }
        }
      }
      const surface = `scene${seam.split('-').map(part => part[0]!.toUpperCase() + part.slice(1)).join('')}`
      expect(values).toEqual([surface])
    })
  }
})

describe('the barrels the generator writes', () => {
  const startup = readFileSync(join(ESSENTIALS_SRC, 'side-effects.ts'), 'utf8')
  const sleeping = readFileSync(join(ESSENTIALS_SRC, 'sleeping-effects.ts'), 'utf8')
  const decor = (path: string): string => `./revolucionstyle.com/decor/${path}`

  it('start the registry\'s bee, each artifact\'s and each setting\'s small bee and the journal\'s word, and nothing else of the journal\'s decor', () => {
    const named = [...startup.matchAll(/^import '(\.\/revolucionstyle\.com\/decor\/[^']+)'/gm)].map(match => match[1])
    // Every artifact and every setting directory with a bee, read from the
    // tree: a new one is started by its own bee once the generator lists
    // it, with no list here to edit.
    const bees = (folder: 'artifacts' | 'settings' | 'kit/parts'): string[] => readdirSync(join(DECOR, folder), { withFileTypes: true })
      .filter(entry => entry.isDirectory() && existsSync(join(DECOR, folder, entry.name, `${entry.name}.drone.ts`)))
      .map(entry => `${folder}/${entry.name}/${entry.name}.drone`)
    const artifacts = bees('artifacts')
    const settings = bees('settings')
    // A part of the kit that stands on a tile of its own (the band, the card,
    // the tag, the wax: W3-R03..R07, D-38) offers its word by its own bee too.
    const parts = bees('kit/parts')
    // The reading saw the artifacts the carve made, and the room the journal
    // opens in (W1-19), which adds itself to the registry from its own bee.
    expect(artifacts).toEqual(expect.arrayContaining(['cigar', 'scroll', 'seal'].map(word => `artifacts/${word}/${word}.drone`)))
    expect(settings).toContain('settings/daylight-desk/daylight-desk.drone')
    expect(named.sort()).toEqual([
      ...artifacts,
      ...settings,
      ...parts,
      'kit/registry.drone',
      // The word, and the bee that wires it and the view the hive lists.
      'scene/word/journal-word.drone',
      'scene/journal.queen',
    ].map(decor).sort())
    // Never the scene, an artifact's code, a seam, the stage, or a setting's
    // code beside its bee.
    expect(startup).not.toMatch(/decor\/scene\/journal-scene\.drone/)
    expect(startup).not.toMatch(/decor\/(?:scene\/(?:seams|writing)|stage)\//)
    expect(startup).not.toMatch(/decor\/settings\/[^']*\/(?![^'/]+\.drone')[^'/]+'/)
    expect(startup).not.toMatch(/-decor'|\/seals\//)
  })

  it('wake the scene when the journal view is entered', () => {
    expect(sleeping).toContain(`{ renders: ["journal"], load: () => import('${decor('scene/journal-scene.drone')}') },`)
    expect(sleeping.match(/revolucionstyle\.com\/decor\//g)).toHaveLength(1)
  })
})

describe('the word\'s bee', () => {
  /** Every file of the package a file reaches by its imports, itself
   *  included: at startup (`lazy` false, static imports only), or ever. */
  function reached(from: string, lazy: boolean): string[] {
    const seen = new Set<string>()
    const visit = (path: string): void => {
      if (seen.has(path)) return
      seen.add(path)
      for (const specifier of importsOf(path, lazy)) {
        if (!specifier.startsWith('.')) continue
        const next = join(dirname(path), specifier.replace(/\.js$/, '.ts'))
        if (existsSync(next)) visit(next)
      }
    }
    visit(from)
    return [...seen].map(path => relative(DECOR, path).replace(/\\/g, '/'))
  }
  const word = join(here, 'word', 'journal-word.drone.ts')

  it('brings the queen at startup and nothing of the scene, the stage or any artifact', () => {
    const files = reached(word, false)
    expect(files).toContain('scene/journal.queen.ts')
    expect(files).toContain('scene/seams/traits.ts')
    const inside = files.filter(path => !path.startsWith('..'))
    expect(inside.filter(path => /^(?:stage|artifacts|settings|scene\/writing)\//.test(path))).toEqual([])
    expect(inside.filter(path => path.startsWith('scene/seams/') && path !== 'scene/seams/traits.ts')).toEqual([])
    expect(inside).not.toContain('scene/journal-scene.drone.ts')
  })

  // `journal new` is answered by the queen (W1-27): the making is brought by
  // `import()` when a new smoke is first asked for, never at startup, and it
  // brings the entry seam and nothing else of the scene, the stage, an
  // artifact or a setting.
  it('brings the entry\'s making only when a new smoke is asked for, and nothing else of the scene', () => {
    const atStartup = new Set(reached(word, false))
    const ever = reached(word, true).filter(path => !path.startsWith('..'))
    const later = ever.filter(path => !atStartup.has(path))
    expect(later).toContain('scene/seams/entry.ts')
    expect(ever.filter(path => /^(?:stage|artifacts|settings|scene\/writing)\//.test(path))).toEqual([])
    expect(ever.filter(path => path.startsWith('scene/seams/') && !['scene/seams/traits.ts', 'scene/seams/entry.ts'].includes(path))).toEqual([])
    expect(ever).not.toContain('scene/journal-scene.drone.ts')
  })
})

describe('one bee registers in each directory of the scene', () => {
  /** A registration at module scope: `ioc.register(`, or a `whenReady` that
   *  registers or adds once its registry is there. Comments are not code. */
  const registers = (path: string): boolean => {
    const code = readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
    return /\bioc\s*\??\.\s*register\s*(?:<[^>]*>)?\s*\(|\bwhenReady\s*(?:<[^>]*>)?\s*\([\s\S]{0,400}?\.(?:register|add)\s*\(/.test(code)
  }

  /** Each directory of the scene, with the source files in it that register. */
  function registering(): Map<string, string[]> {
    const out = new Map<string, string[]>()
    const walk = (dir: string): void => {
      const found: string[] = []
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name)
        if (entry.isDirectory()) { walk(path); continue }
        if (!entry.name.endsWith('.ts') || /\.(spec|test|d)\.ts$/.test(entry.name) || entry.name === 'index.ts') continue
        if (registers(path)) found.push(entry.name)
      }
      out.set(relative(DECOR, dir).replace(/\\/g, '/'), found)
    }
    walk(here)
    return out
  }

  it('is the scene\'s bee in scene/ and the word\'s bee in scene/word/, and no other file registers', () => {
    const found = registering()
    // The reading saw the directories it judges.
    expect([...found.keys()]).toEqual(expect.arrayContaining(['scene', 'scene/seams', 'scene/word', 'scene/writing']))
    expect(Object.fromEntries([...found].filter(([, files]) => files.length))).toEqual({
      'scene': ['journal-scene.drone.ts'],
      'scene/word': ['journal-word.drone.ts'],
    })
  })
})

// ── the scene, as it is opened (W1-27) ──────────────────────────────────

describe('the scene, as it is opened (W1-27)', () => {
  const JOURNAL = ['cigar-journal']
  const TRAITS = ['cigar', 'scroll', 'humidor', 'flavour', 'strength', 'wrapper', 'vitola', 'burn', 'draw', 'pairing']
  const ICON = 'local_fire_department'
  /** What the hive's mode registry hears as the view comes up and goes down. */
  const ACTIVE = 'enter view:active journal'
  const INACTIVE = 'exit view:active journal'

  let world: World
  let journal: Journal | undefined
  afterEach(() => { journal?.close(); journal = undefined })

  /** A journal with a scroll child, its page holding these words (if any). */
  async function boot(words?: string): Promise<Journal> {
    world = new World()
    if (words === undefined) world.hive.tile([...JOURNAL, 'scroll'])
    else world.hive.page([...JOURNAL, 'scroll'], words)
    journal = await bootToday(world)
    return journal
  }

  /** Ask for the journal on its tile, as the queen's word does, and wait
   *  until the surface is up: with a stage, or with a card on it. */
  async function ask(): Promise<void> {
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => {
      if (!world.host || (!world.stages.length && !card())) throw new Error('the scene is still opening')
    }, { timeout: 5000, interval: 2 })
    await settle()
  }

  /** The card the frame shows over the surface, when one is up. */
  const card = (): HTMLElement | null =>
    world.host?.querySelector<HTMLElement>('.hc-journal-scene-state:not([data-state="loading"])') ?? null
  const buttons = (): string[] =>
    [...(card()?.querySelectorAll('button') ?? [])].map(button => button.textContent ?? '')
  const press = (label: string): void => {
    const found = [...(card()?.querySelectorAll('button') ?? [])].find(button => button.textContent === label)
    if (!found) throw new Error(`no "${label}" on the card, only ${buttons().join(', ')}`)
    found.click()
  }
  const logged = (): unknown[] => journal!.emitted.filter(one => one.effect === 'activity:log').map(one => one.payload)

  it('opens in the daylight desk, in jwize\'s composition: what is set out at its place, the rest on the shelf', async () => {
    await boot()
    await ask()
    const { DecorStage } = await import('../stage/decor-stage.js')
    const made = vi.mocked(DecorStage.create).mock.calls
    expect(made).toHaveLength(1)
    const setting = made[0]![0].setting as { name?: string; anchors: Record<string, unknown> }
    expect(setting.name).toBe('daylight-desk')
    // Every role has its place in the composition (W3-R10), and the shelf.
    expect(Object.keys(setting.anchors).sort()).toEqual(['beside-header', 'frame', 'header', 'press', 'prop', 'seal', 'shelf', 'stack', 'surface', 'tool'])
    expect(card()).toBeNull()
    expect(world.view.mode).toBe('journal')
  })

  it('until the registry offers anything, waits framed, and after a moment says quietly why; it opens by itself when the parts arrive', async () => {
    await boot()
    const { sceneTraits } = await import('./seams/traits.js')
    const traits = vi.spyOn(sceneTraits, 'of').mockReturnValue([])
    // The scene hears the registry offering nothing, as a registry whose
    // artifacts' bees have not arrived yet offers nothing.
    const registry = journal!.registry as unknown as EventTarget
    registry.dispatchEvent(new Event('change'))
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { expect(world.host).not.toBeNull() }, { timeout: 5000, interval: 2 })
    expect(world.stages).toEqual([])
    expect(world.view.mode).toBe('journal')
    expect(world.host!.querySelector('.hc-journal-scene-state')?.getAttribute('data-state')).toBe('loading')
    // The waiting frame is the view, up: the hive is put away behind it.
    expect(world.modes.log).toEqual([ACTIVE])
    // Quiet: nothing said for a bee that is only a moment late.
    expect(logged()).toEqual([])
    await vi.waitFor(() => { expect(logged()).toHaveLength(1) }, { timeout: 5000, interval: 20 })
    expect(logged()).toEqual([{ message: SCENE['journal.scene.waiting'], icon: ICON }])

    // The parts arrive: the registry says so, and the scene opens.
    traits.mockRestore()
    registry.dispatchEvent(new Event('change'))
    await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    await settle()
    expect(world.host!.querySelector('.hc-journal-scene-state')).toBeNull()
    expect(world.view.mode).toBe('journal')
    // Waiting gave way to the scene with the view up throughout: never down
    // and up again (that would drop and re-push the phone's Back entry).
    expect(world.modes.log).toEqual([ACTIVE])
  })

  it('a tile that asks for nothing the registry knows shows the empty card: try again, or the way back', async () => {
    await boot()
    const { sceneResolve } = await import('./seams/resolve.js')
    const words = vi.spyOn(sceneResolve, 'words').mockResolvedValue([])
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('empty')
    expect(buttons()).toEqual([CHROME['journal.chrome.retry'], CHROME['journal.chrome.back']])
    expect(world.view.mode).toBe('journal')
    expect(world.stages).toEqual([])
    expect(world.modes.log).toEqual([ACTIVE])

    // Tried again once the tile asks for something, the scene is made.
    words.mockRestore()
    press(CHROME['journal.chrome.retry'])
    await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
    await settle()
    expect(card()).toBeNull()
    expect(world.modes.log).toEqual([ACTIVE])
  })

  // The card stands until the participant leaves it, so it is the view, up:
  // the hive's stage and chrome are put away behind it, the phone's Back has
  // its trap (navigation/view-back.ts) and the back gesture finds the journal.
  for (const will of ['webgl', 'renderer'] as const) {
    it(`the card is the view, up (${will}): the hive is put away behind it until Back leaves it`, async () => {
      await boot()
      world.stageWill = will
      await ask()
      expect(card()?.getAttribute('data-state')).toBe('error')
      expect(world.modes.log).toEqual([ACTIVE])
      press(CHROME['journal.chrome.back'])
      await settle()
      expect(world.view.mode).toBe('hexagons')
      expect(world.host).toBeNull()
      expect(world.modes.log).toEqual([ACTIVE, INACTIVE])
    })
  }

  // RE-PINNED 2026-12-20 (jwize: "when you're in the journal you're in the
  // journal"): the back gesture never drops to the hive's own tiles; the
  // card's own way back (above) is the act that leaves.
  it('the back gesture stays on the card; the card\'s own way back is the way out', async () => {
    await boot()
    world.stageWill = 'renderer'
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('error')
    expect(world.back.entries.map(entry => entry.owner)).toContain('journal')
    world.back.press('journal')
    await settle()
    expect(world.view.mode).toBe('journal')
    expect(card()?.getAttribute('data-state')).toBe('error')
    expect(world.modes.log).toEqual([ACTIVE])
  })

  for (const will of ['renderer', 'throw'] as const) {
    it(`a scene that cannot be drawn (${will}) shows the error card, and trying again draws it`, async () => {
      await boot()
      world.stageWill = will
      await ask()
      expect(card()?.getAttribute('data-state')).toBe('error')
      expect(card()?.getAttribute('role')).toBe('alert')
      expect(buttons()).toEqual([CHROME['journal.chrome.retry'], CHROME['journal.chrome.page'], CHROME['journal.chrome.back']])
      expect(world.view.mode).toBe('journal')
      expect(logged()).toEqual([])

      world.stageWill = 'stand'
      press(CHROME['journal.chrome.retry'])
      await vi.waitFor(() => { expect(world.stages).toHaveLength(1) }, { timeout: 5000, interval: 2 })
      await settle()
      expect(card()).toBeNull()
      expect(world.view.mode).toBe('journal')
    })
  }

  it('nothing that came up shows the error card; every stage made is let go', async () => {
    await boot()
    TRAITS.forEach(word => world.refuse.add(word))
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('error')
    for (const stage of world.stages) expect(stage.disposed).toBe(true)
  })

  it('no WebGL: the card offers the entry as a page, first, and the way back, which goes back to the hexagons', async () => {
    await boot()
    world.stageWill = 'webgl'
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('error')
    expect(buttons()).toEqual([CHROME['journal.chrome.page'], CHROME['journal.chrome.back']])
    // The page is the one that mends it here: the primary.
    expect(card()?.querySelector('button')?.className).toMatch(/-primary$/)
    // Asked for, the page is said as `journal page` on the entry, for the flat journal's bee.
    const { EffectBus } = await import('@hypercomb/core')
    const asked: unknown[] = []
    const stop = EffectBus.on('journal:page', payload => { asked.push(payload) })
    asked.length = 0
    press(CHROME['journal.chrome.page'])
    stop()
    expect(asked).toEqual([{ word: 'page', segments: JOURNAL, rest: '', at: expect.any(Number) }])
    press(CHROME['journal.chrome.back'])
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.host).toBeNull()
  })

  it('a context lost for good goes back to the hexagons and says so', async () => {
    await boot()
    await ask()
    const stage = world.stage as unknown as { onLost?: () => void }
    expect(typeof stage.onLost).toBe('function')
    const { sceneChrome } = await import('./seams/chrome.js')
    expect(world.modes.log).toEqual([ACTIVE])
    stage.onLost!()
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.host).toBeNull()
    expect(world.modes.log).toEqual([ACTIVE, INACTIVE])
    expect(logged()).toContainEqual({ message: sceneChrome.empty('renderer'), icon: ICON })
  })

  // The stamp keeps the last standing record on the bus and reads it the
  // moment it is made: the record for the entry the scene opens on must be
  // told before the stage (and with it the stamp) is made (W2-17).
  it('tells how the entry stands before it makes the stage, however slowly that is read', async () => {
    await boot()
    const { scenePostPress } = await import('./seams/post-press.js')
    const { EffectBus } = await import('@hypercomb/core')
    // Whether the tile is lit is read slowly; the artifacts are brought at once.
    scenePostPress.using({ lit: () => new Promise<boolean>(resolve => setTimeout(() => resolve(false), 150)) })
    const told = vi.fn()
    const stop = EffectBus.on('journal:stamp:news', told)
    try {
      await ask()
      const { DecorStage } = await import('../stage/decor-stage.js')
      const made = vi.mocked(DecorStage.create).mock.invocationCallOrder
      expect(made).toHaveLength(1)
      const standing = told.mock.calls.findIndex(([news]) => (news as { entry?: unknown }).entry === JOURNAL.join('/'))
      expect(standing, 'no standing was told for the entry').toBeGreaterThanOrEqual(0)
      expect(told.mock.invocationCallOrder[standing]).toBeLessThan(made[0]!)
    } finally {
      stop()
      scenePostPress.using(null)
    }
  })

  it('an answer the page already gives comes up chosen when the seal offers its decisions', async () => {
    await boot('Padron 1964\nStrength: Medium')
    await ask()
    world.stage.press('strength', 'use')
    await settle()
    const chosen = world.choices.filter(button => button.getAttribute('aria-selected') === 'true').map(button => button.textContent)
    expect(chosen).toEqual(['Medium'])
  })
})

// W3-R20: what the scene lends every artifact (`DecorStageSetup.lend`), the
// depth a press steps into (the artifact's own tile), the pen set down by its
// second press, and a decision on the page told to the entry in progress.
describe('the scene, lent to its artifacts and stepped into (W3-R20)', () => {
  const JOURNAL = ['cigar-journal']

  let world: World
  let journal: Journal | undefined
  afterEach(() => { journal?.close(); journal = undefined })

  type Lent = {
    level?: number
    enter?: () => boolean
    back?: () => void
    draft?: { read(word: string): readonly unknown[]; set(word: string, values: readonly unknown[]): void }
    keep?: (props: Record<string, unknown>) => void
    resource?: (sig: string) => Promise<Blob | null>
  }
  type Setup = { lend?: (word: string) => Lent | undefined; bring?: (word: string) => Promise<{ name: string } | null | undefined> }

  /** A journal with a scroll child, and artifacts of these words added to
   *  the registry: one that states a depth of its own, one tool with no page. */
  async function boot(words?: string, extra: readonly { name: string; role?: string; depth?: string }[] = []): Promise<Journal> {
    world = new World()
    if (words === undefined) world.hive.tile([...JOURNAL, 'scroll'])
    else world.hive.page([...JOURNAL, 'scroll'], words)
    journal = await bootToday(world)
    // The hive's own walk, as the scene's lifecycle and depth both use it.
    world.ioc.register('@hypercomb.social/Navigation', { goRaw: (to: readonly string[]) => world.lineage.walk(to) })
    for (const one of extra) {
      ;(journal.registry as unknown as { add(artifact: unknown): void }).add({
        ...one, label: one.name, make: () => { throw new Error('the stand-in stage makes nothing') },
      })
    }
    return journal
  }

  async function ask(): Promise<void> {
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
  }

  /** What the stage was handed when it was made, the last time. */
  async function setup(): Promise<Setup> {
    const { DecorStage } = await import('../stage/decor-stage.js')
    const made = vi.mocked(DecorStage.create).mock.calls
    return made.at(-1)![0] as unknown as Setup
  }

  it('lends every artifact the level, the way in, and one entry in progress; a seat is brought its guest', async () => {
    await boot()
    await ask()
    const handed = await setup()
    expect(typeof handed.lend).toBe('function')
    expect(typeof handed.bring).toBe('function')
    const cigar = handed.lend!('cigar')!
    const scroll = handed.lend!('scroll')!
    expect(cigar.level).toBe(0)
    // The scroll states no depth: its press is its own. (The cigar's depth
    // is its picker, the humidor, since W3-R20: its press steps in.)
    expect(scroll.enter!()).toBe(false)
    expect(typeof cigar.back).toBe('function')
    expect(typeof cigar.keep).toBe('function')
    expect(await cigar.resource!('not a signature')).toBeNull()
    // One entry in progress for the room: what one artifact sets, another reads.
    expect(scroll.draft).toBe(cigar.draft)
    cigar.draft!.set('vitola', ['robusto'])
    expect(scroll.draft!.read('vitola')).toEqual(['robusto'])
    const guest = await handed.bring!('cigar')
    expect(guest?.name).toBe('cigar')
  })

  it('a press that steps in walks into the artifact\'s own tile: it is shown alone, one level in, the entry stood on the room; back steps out', async () => {
    await boot(undefined, [{ name: 'loupe', role: 'prop', depth: 'loupe' }])
    const { EffectBus } = await import('@hypercomb/core')
    const told = vi.fn()
    const stop = EffectBus.on('journal:stamp:news', told)
    try {
      await ask()
      const room = (await setup()).lend!('loupe')!
      expect(room.enter!()).toBe(true)
      await vi.waitFor(() => { if (world.stages.length < 2) throw new Error('not stepped in yet') }, { timeout: 5000, interval: 2 })
      await settle()
      expect(world.lineage.explorerSegments()).toEqual([...JOURNAL, 'loupe'])
      expect(world.stage.asked).toEqual(['loupe'])
      const deep = (await setup()).lend!('loupe')!
      expect(deep.level).toBe(1)
      // Already shown at its depth: no further in.
      expect(deep.enter!()).toBe(false)
      // However deep it is pressed, the entry is the room's.
      const entries = told.mock.calls.map(([news]) => (news as { entry?: unknown }).entry)
      expect(entries.at(-1)).toBe(JOURNAL.join('/'))
      // Back is one level, and the journal stays up.
      deep.back!()
      await vi.waitFor(() => { if (world.stages.length < 3) throw new Error('not stepped back yet') }, { timeout: 5000, interval: 2 })
      expect(world.lineage.explorerSegments()).toEqual(JOURNAL)
      expect(world.view.mode).toBe('journal')
      expect((await setup()).lend!('loupe')!.level).toBe(0)
    } finally {
      stop()
    }
  })

  it('the pen\'s second press sets the pen down and shuts the box; so does a press that put it down as it began', async () => {
    await boot(undefined, [{ name: 'quill', role: 'tool' }])
    await ask()
    const stage = world.stage as unknown as { role?: (name: string) => string | undefined; carried?: (name: string, on: boolean) => void; press(name: string, ask: string): void }
    stage.role = name => (name === 'quill' ? 'tool' : undefined)
    const carried = vi.fn()
    stage.carried = carried

    stage.press('quill', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    stage.press('quill', 'write')
    await settle()
    expect(world.box).toBeNull()
    expect(carried).toHaveBeenCalledWith('quill', false)

    // The press lands on the surface first: the box loses its focus to it and
    // closes, then the pen asks again. It is set down, not taken up again.
    stage.press('quill', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    carried.mockClear()
    world.pointerDown(world.host!.querySelector('canvas')!)
    world.box!.blur()
    await settle()
    expect(world.box).toBeNull()
    stage.press('quill', 'write')
    await settle()
    expect(world.box).toBeNull()
    expect(carried).toHaveBeenCalledWith('quill', false)
  })

  it('a pen taken up over a box the sheet opened is a first press: the box stays open, the pen is not set down', async () => {
    await boot(undefined, [{ name: 'quill', role: 'tool' }])
    await ask()
    const stage = world.stage as unknown as { role?: (name: string) => string | undefined; carried?: (name: string, on: boolean) => void; press(name: string, ask: string): void }
    stage.role = name => (name === 'quill' ? 'tool' : undefined)
    const carried = vi.fn()
    stage.carried = carried

    // The sheet is pressed: the box opens on it, with no tool.
    stage.press('scroll', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    // The pen is pressed once, to take it up (its first press asks to write).
    world.pointerDown(world.host!.querySelector('canvas')!)
    stage.press('quill', 'write')
    await settle()
    expect(world.box).not.toBeNull()
    expect(carried).not.toHaveBeenCalledWith('quill', false)
  })

  it('a depth that shows another artifact brings it where it stands: in the room, where its own tile is', async () => {
    await boot(undefined, [{ name: 'loupe', role: 'prop', depth: 'lens' }, { name: 'lens', role: 'prop' }])
    await ask()
    const { sceneResolve } = await import('./seams/resolve.js')
    const bring = vi.spyOn(sceneResolve, 'bring')
    try {
      expect((await setup()).lend!('loupe')!.enter!()).toBe(true)
      await vi.waitFor(() => { if (world.stages.length < 2) throw new Error('not stepped in yet') }, { timeout: 5000, interval: 2 })
      await settle()
      expect(world.lineage.explorerSegments()).toEqual([...JOURNAL, 'loupe'])
      expect(world.stage.asked).toEqual(['lens'])
      // The lens is brought (and so hosted, its tile's code and settings read)
      // where its own trait tile is a child: the room, not the loupe's tile.
      expect(bring.mock.calls.at(-1)!.slice(1)).toEqual([['lens'], JOURNAL])
      // A seat's guest stands where it stands too.
      await (await setup()).bring!('lens')
      expect(bring.mock.calls.at(-1)!.slice(1)).toEqual([['lens'], JOURNAL])
      await (await setup()).bring!('loupe')
      expect(bring.mock.calls.at(-1)!.slice(1)).toEqual([['loupe'], [...JOURNAL, 'loupe']])
    } finally {
      bring.mockRestore()
    }
  })

  it('a decision set down on the page is told to the entry in progress, so what reads it follows at once', async () => {
    await boot('Padron 1964\nStrength: Medium')
    await ask()
    world.stage.press('strength', 'use')
    await settle()
    world.choice('Full').click()
    await settle()
    const draft = (await setup()).lend!('cigar')!.draft!
    expect(draft.read('strength').map(value => String(value).toLowerCase())).toEqual(['full'])
  })
})

// W3-12 F18: the room writes every line's opener in the hive's language, as
// the flat page does, and finds a line by every way its part is said.
describe('the room writes in the hive\'s language (W3-12 F18)', () => {
  const JOURNAL = ['cigar-journal']
  const GERMAN = { 'journal.seal.strength.part': 'Stärke' }

  let world: World
  let journal: Journal | undefined
  afterEach(() => { journal?.close(); journal = undefined })

  async function open(words: string): Promise<void> {
    world = new World()
    world.hive.page([...JOURNAL, 'scroll'], words)
    journal = await bootToday(world, keys => world.ioc.register(keys.i18nKey, new FakeI18n(GERMAN)))
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
  }
  const sheet = (): string => world.stage.said.get('scroll')?.words ?? ''

  it('a German room writes "Stärke:", never "Strength:"', async () => {
    await open('Padron 1964')
    world.stage.press('strength', 'use')
    await settle()
    world.choice('Full').click()
    await settle()
    expect(sheet()).toMatch(/^Stärke: Full$/m)
    expect(sheet()).not.toMatch(/Strength:/)
  })

  it('a line already opened in English is joined and shown chosen, never written twice', async () => {
    await open('Padron 1964\nStrength: Medium')
    world.stage.press('strength', 'use')
    await settle()
    const chosen = world.choices.filter(button => button.getAttribute('aria-selected') === 'true').map(button => button.textContent)
    expect(chosen).toEqual(['Medium'])
    world.choice('Full').click()
    await settle()
    expect(sheet().split('\n').filter(line => /^(Stärke|Strength):/.test(line))).toEqual(['Strength: Medium, Full'])
  })

  // W3-12F: the language changed since the line was written. A French hive
  // still knows "Stärke:" as the strength's line (its word in every language
  // the journal carries): it is shown chosen and joined, never doubled.
  it('a line written in a language the hive no longer speaks is joined and shown chosen, never written twice', async () => {
    world = new World()
    world.hive.page([...JOURNAL, 'scroll'], 'Padron 1964\nStärke: Medium')
    const french = { t: (key: string): string => ({ 'journal.seal.strength.part': 'Force' } as Record<string, string>)[key] ?? key, registerTranslations: (): void => undefined }
    journal = await bootToday(world, keys => world.ioc.register(keys.i18nKey, french))
    await import('../../journal/words/journal-words.drone.js')
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
    world.stage.press('strength', 'use')
    await settle()
    const chosen = world.choices.filter(button => button.getAttribute('aria-selected') === 'true').map(button => button.textContent)
    expect(chosen).toEqual(['Medium'])
    world.choice('Full').click()
    await settle()
    expect(sheet().split('\n').filter(line => /^(Stärke|Force|Strength):/.test(line))).toEqual(['Stärke: Medium, Full'])
  })
})

describe('the room under the journal\'s wall (W3-12 F2, owed 3)', () => {
  const JOURNAL = ['cigar-journal']
  let journal: Journal | undefined
  afterEach(() => { journal?.close(); journal = undefined })

  it('stands hidden and inert while the wall is up over it, and comes back when the wall goes', async () => {
    const world = new World()
    world.hive.page([...JOURNAL, 'scroll'], 'Padron 1964')
    journal = await bootToday(world)
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
    const frame = document.getElementById('hc-journal-scene-host')!
    expect(frame.inert).toBe(false)
    const { EffectBus } = await import('@hypercomb/core')
    EffectBus.emit<boolean>('journal-wall:covers', true)
    expect(frame.inert).toBe(true)
    expect(frame.style.visibility).toBe('hidden')
    EffectBus.emit<boolean>('journal-wall:covers', false)
    expect(frame.inert).toBe(false)
    expect(frame.style.visibility).toBe('')
  })

  // W3-12F: a frame being made when the wall's word comes is covered as it is
  // adopted, and a room made while the wall is up (the word replayed) too.
  it('a room made while the wall is up stands covered from the start, and comes back when the wall goes', async () => {
    const world = new World()
    world.hive.page([...JOURNAL, 'scroll'], 'Padron 1964')
    journal = await bootToday(world)
    const { EffectBus } = await import('@hypercomb/core')
    const { JOURNAL_WALL_COVERS } = await import('./sub-words.js')
    expect(JOURNAL_WALL_COVERS).toBe('journal-wall:covers')
    EffectBus.emit<boolean>(JOURNAL_WALL_COVERS, true)
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
    const frame = document.getElementById('hc-journal-scene-host')!
    expect(frame.inert).toBe(true)
    expect(frame.style.visibility).toBe('hidden')
    EffectBus.emit<boolean>(JOURNAL_WALL_COVERS, false)
    expect(frame.inert).toBe(false)
    expect(frame.style.visibility).toBe('')
  })
})

// W3-16 round 1, the blank scroll: a change that finds this very scene already
// shown leaves it standing, and the page read for it is still handed its words.
describe('a change that changes nothing while the page is being read (W3-16)', () => {
  const JOURNAL = ['cigar-journal']
  let journal: Journal | undefined
  afterEach(() => { journal?.close(); journal = undefined })

  it('the sheet is handed its words, and the scene is not made again', async () => {
    const world = new World()
    world.hive.page([...JOURNAL, 'scroll'], 'Padron 1964')
    const make = world.makeStage.bind(world)
    let nudged = false
    world.makeStage = (host, artifacts) => {
      const made = make(host, artifacts)
      if (made.ok) {
        const page = made.stage.page.bind(made.stage)
        // The first time the scene asks the new stage where a page is, a word
        // comes that changes nothing it shows (as a bee loading late says).
        made.stage.page = (name: string) => {
          if (!nudged) { nudged = true; journal?.emit('decorations:changed', { segments: JOURNAL }) }
          return page(name)
        }
      }
      return made
    }
    journal = await bootToday(world)
    world.lineage.stand(JOURNAL)
    world.view.setMode('journal')
    await vi.waitFor(() => { if (!world.stages.length) throw new Error('the scene is still opening') }, { timeout: 5000, interval: 2 })
    await settle()
    await vi.waitFor(() => { if (!world.stage.said.has('scroll')) throw new Error('the sheet was handed nothing') }, { timeout: 2000, interval: 5 })
    expect(nudged).toBe(true)
    expect(world.stages).toHaveLength(1)
    expect(world.stage.said.get('scroll')?.words).toBe('Padron 1964')
  })
})
