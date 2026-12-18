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
import { World, settle } from '../characterisation/world.test.js'
import { en as CHROME } from './chrome/words/words.json'
import { en as SCENE } from './words/words.json'

const here = dirname(fileURLToPath(import.meta.url))
const DECOR = join(here, '..')
const ESSENTIALS_SRC = join(here, '..', '..', '..')
const rel = (path: string): string => relative(ESSENTIALS_SRC, path).replace(/\\/g, '/')

/** The seam files CT11 names, in its table's order. */
const SEAMS = [
  'draft', 'resolve', 'lifecycle', 'chrome', 'layout', 'choices', 'entry',
  'writing', 'reach', 'setting', 'traits', 'narrow', 'post-press',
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
    const bees = (folder: 'artifacts' | 'settings'): string[] => readdirSync(join(DECOR, folder), { withFileTypes: true })
      .filter(entry => entry.isDirectory() && existsSync(join(DECOR, folder, entry.name, `${entry.name}.drone.ts`)))
      .map(entry => `${folder}/${entry.name}/${entry.name}.drone`)
    const artifacts = bees('artifacts')
    const settings = bees('settings')
    // The reading saw the artifacts the carve made, and the room the journal
    // opens in (W1-19), which adds itself to the registry from its own bee.
    expect(artifacts).toEqual(expect.arrayContaining(['cigar', 'scroll', 'seal'].map(word => `artifacts/${word}/${word}.drone`)))
    expect(settings).toContain('settings/daylight-desk/daylight-desk.drone')
    expect(named.sort()).toEqual([
      ...artifacts,
      ...settings,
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
    expect(Object.keys(setting.anchors).sort()).toEqual(['beside-header', 'header', 'shelf', 'surface', 'tool'])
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

  it('the back gesture leaves the card too, as the card\'s own way back does', async () => {
    await boot()
    world.stageWill = 'renderer'
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('error')
    expect(world.back.entries.map(entry => entry.owner)).toContain('journal')
    world.back.press('journal')
    await settle()
    expect(world.view.mode).toBe('hexagons')
    expect(world.host).toBeNull()
    expect(world.modes.log).toEqual([ACTIVE, INACTIVE])
  })

  for (const will of ['renderer', 'throw'] as const) {
    it(`a scene that cannot be drawn (${will}) shows the error card, and trying again draws it`, async () => {
      await boot()
      world.stageWill = will
      await ask()
      expect(card()?.getAttribute('data-state')).toBe('error')
      expect(card()?.getAttribute('role')).toBe('alert')
      expect(buttons()).toEqual([CHROME['journal.chrome.retry'], CHROME['journal.chrome.back']])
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

  it('no WebGL: the card offers only the way back, which goes back to the hexagons', async () => {
    await boot()
    world.stageWill = 'webgl'
    await ask()
    expect(card()?.getAttribute('data-state')).toBe('error')
    expect(buttons()).toEqual([CHROME['journal.chrome.back']])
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
