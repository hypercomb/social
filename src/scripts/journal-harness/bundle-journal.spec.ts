// @vitest-environment node
//
// scripts/journal-harness/bundle-journal.spec.ts
//
// The scene stands alone, on both Pixis: each build bundles, the no-eval
// build is the no-eval Pixi with its tables and the other is not, neither
// names another host, and the journal's own source is reached through one
// file of the harness and no other. Bundles in memory; writes nothing.

import { beforeAll, describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  PRE_SCRIPT, STARTUP_BARREL, THIRD_PARTIES, bundleJournal, bundlePre, pageHtml, pageOf, scriptOf, startupModules,
  type JournalBundle,
} from './bundle-journal.js'
import { HARNESS } from './paths.js'

let evalBuild: JournalBundle
let noEvalBuild: JournalBundle
let pre: string

beforeAll(async () => {
  evalBuild = await bundleJournal('eval')
  noEvalBuild = await bundleJournal('noeval')
  pre = await bundlePre()
}, 180_000)

const fromNoEvalPixi = (bundle: JournalBundle): string[] => bundle.inputs.filter(path => path.includes('pixi.js/lib/unsafe-eval/'))

describe('the journal scene, standing alone', () => {
  it('bundles on both Pixis to one classic script', () => {
    for (const bundle of [evalBuild, noEvalBuild]) {
      expect(bundle.text.length, bundle.build).toBeGreaterThan(1_000_000)
      expect(bundle.text.startsWith('"use strict";\n(() => {'), bundle.build).toBe(true)
      // Nothing left for a loader to resolve at run time.
      expect(/^\s*(import|export)\s/m.test(bundle.text), bundle.build).toBe(false)
    }
  })

  it('carries the real scene, not a copy of it', () => {
    for (const bundle of [evalBuild, noEvalBuild]) {
      const has = (part: string): boolean => bundle.inputs.some(path => path.includes(part))
      expect(has('hypercomb-essentials/src/revolucionstyle.com/decor/scene/journal-scene.drone.ts'), bundle.build).toBe(true)
      expect(has('hypercomb-essentials/src/revolucionstyle.com/decor/scene/word/journal-word.drone.ts'), bundle.build).toBe(true)
      expect(has('hypercomb-essentials/src/revolucionstyle.com/decor/kit/registry.drone.ts'), bundle.build).toBe(true)
      expect(has('hypercomb-essentials/src/revolucionstyle.com/decor/stage/decor-stage.ts'), bundle.build).toBe(true)
      expect(has('hypercomb-runtime/src/ioc.web.ts'), bundle.build).toBe(true)
      expect(has('scripts/journal-harness/stand-ins.ts'), bundle.build).toBe(true)
      expect(has('@pixi/3d'), bundle.build).toBe(true)
    }
  })

  it('starts the journal\'s bees the hive starts, read from the generated startup barrel', () => {
    const listed = startupModules(readFileSync(STARTUP_BARREL, 'utf8'), 'revolucionstyle.com/decor/')
    // The barrel is read: the registry's bee and the journal's word are in it.
    expect(listed).toContain('./revolucionstyle.com/decor/kit/registry.drone')
    expect(listed).toContain('./revolucionstyle.com/decor/scene/word/journal-word.drone')
    expect(listed.some(path => path.startsWith('./revolucionstyle.com/decor/artifacts/'))).toBe(true)
    for (const bundle of [evalBuild, noEvalBuild]) {
      for (const path of listed) {
        const file = `hypercomb-essentials/src/${path.slice(2)}.ts`
        expect(bundle.inputs, `${bundle.build}: ${file}`).toContain(file)
      }
    }
  })

  it('takes core from this checkout\'s source, never from a built copy', () => {
    for (const bundle of [evalBuild, noEvalBuild]) {
      expect(bundle.inputs.some(path => path.startsWith('hypercomb-core/src/')), bundle.build).toBe(true)
      expect(bundle.inputs.filter(path => /@hypercomb[\\/]core|hypercomb-core\/dist\//.test(path)), bundle.build).toEqual([])
    }
  })

  it('builds the no-eval bundle on the no-eval Pixi, with the two tables the bridge looks for', () => {
    const inputs = fromNoEvalPixi(noEvalBuild)
    expect(inputs.some(path => path.endsWith('lib/unsafe-eval/uniforms/uniformSyncFunctions.mjs'))).toBe(true)
    expect(inputs.some(path => path.endsWith('lib/unsafe-eval/ubo/uboSyncFunctions.mjs'))).toBe(true)
    // Exported from the one Pixi module under the names the bridge reads.
    expect(noEvalBuild.text).toMatch(/__noEvalUniformParserFunctions:\s*\(\)\s*=>\s*uniformParserFunctions/)
    expect(noEvalBuild.text).toMatch(/__noEvalUboParserFunctions:\s*\(\)\s*=>\s*uboParserFunctions/)
    expect(noEvalBuild.inputs.some(path => path.includes('presentation/tiles/pixi3d-no-eval.ts'))).toBe(true)
  })

  it('builds the eval bundle on plain Pixi, with none of the no-eval build in it', () => {
    // The bridge's own source is in both (it names the tables it looks for);
    // the tables themselves, and the polyfill that fills them, are not.
    expect(fromNoEvalPixi(evalBuild)).toEqual([])
    expect(evalBuild.text).not.toMatch(/__noEvalUniformParserFunctions:\s*\(\)\s*=>/)
    expect(evalBuild.text).not.toMatch(/__noEvalUboParserFunctions:\s*\(\)\s*=>/)
  })

  it('has one Pixi in each build', () => {
    for (const bundle of [evalBuild, noEvalBuild]) {
      // Pixi's own entry module is in the bundle once: a second copy would
      // show as a second path ending the same way.
      const entries = bundle.inputs.filter(path => /pixi\.js\/lib\/index\.m?js$/.test(path))
      expect(entries.length, bundle.build).toBe(1)
    }
  })

  it('tells each page which build it is', () => {
    expect(evalBuild.text).not.toContain('JOURNAL_HARNESS_BUILD')
    expect(noEvalBuild.text).not.toContain('JOURNAL_HARNESS_BUILD')
    expect(evalBuild.build).toBe('eval')
    expect(noEvalBuild.build).toBe('noeval')
  })

  it('names no other host', () => {
    expect(THIRD_PARTIES).toEqual(['gstatic.com', 'jsdelivr.net'])
    for (const text of [evalBuild.text, noEvalBuild.text, pre]) {
      for (const host of THIRD_PARTIES) expect(text.includes(host), host).toBe(false)
    }
  })

  it('keeps the script that runs ahead of the scene small and free of Pixi', () => {
    expect(pre.length).toBeLessThan(20_000)
    expect(pre).toContain('EXT_color_buffer_float')
    expect(pre).not.toContain('pixi')
  })
})

describe('the startup barrel, cut to one folder', () => {
  const barrel = [
    '// auto-generated',
    "import './a/one.drone'",
    "import './journal/b.drone'",
    "import './journal/a/c.drone'",
    "import './journalist/d.drone'",
    "  import './journal/indented.drone'",
    "export * from './journal/not-an-import'",
    '',
  ].join('\n')

  it('keeps the lines under the folder, in the barrel\'s order, as the barrel writes them', () => {
    expect(startupModules(barrel, 'journal/')).toEqual(['./journal/b.drone', './journal/a/c.drone'])
    expect(startupModules(barrel, './journal/')).toEqual(['./journal/b.drone', './journal/a/c.drone'])
  })

  it('finds nothing for a folder the barrel does not start', () => {
    expect(startupModules(barrel, 'elsewhere/')).toEqual([])
  })
})

describe('the pages', () => {
  it('are named for their build', () => {
    expect([pageOf('eval'), pageOf('noeval')]).toEqual(['eval.html', 'noeval.html'])
    expect([scriptOf('eval'), scriptOf('noeval')]).toEqual(['journal.eval.js', 'journal.noeval.js'])
    expect(PRE_SCRIPT).toBe('pre.js')
  })

  it('run the float colour buffer script ahead of the scene, and no inline script', () => {
    for (const build of ['eval', 'noeval'] as const) {
      const html = pageHtml(build)
      const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
      expect(scripts.map(match => match[1]!.trim())).toEqual(['src="pre.js"', `src="journal.${build}.js"`])
      // The no-eval page's policy refuses a script written into the page.
      for (const match of scripts) expect(match[2]).toBe('')
      expect(html).not.toMatch(/\son[a-z]+=/)
      expect(html).not.toMatch(/https?:\/\//)
    }
  })
})

describe('the carve moves files: one file of the harness reaches the journal', () => {
  const specifiers = (code: string): string[] => [
    ...[...code.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map(match => match[1]!),
    ...[...code.matchAll(/\bimport\s+['"]([^'"]+)['"]/g)].map(match => match[1]!),
    ...[...code.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)].map(match => match[1]!),
  ]
  const files = readdirSync(HARNESS).filter(name => name.endsWith('.ts'))
  const reaching = (pattern: RegExp): string[] =>
    files.filter(name => specifiers(readFileSync(resolve(HARNESS, name), 'utf8')).some(specifier => pattern.test(specifier))).sort()

  it('imports journal source only from scene-entry.ts', () => {
    expect(reaching(/revolucionstyle\.com/)).toEqual(['scene-entry.ts'])
  })

  it('imports essentials and the runtime only from scene-entry.ts', () => {
    expect(reaching(/hypercomb-(essentials|runtime|shared|web|dev)\b/)).toEqual(['scene-entry.ts'])
  })

  it('names Pixi only in scene-entry.ts and in the module the bundler writes for the no-eval build', () => {
    // bundle-journal.ts holds the text of that module; it imports no Pixi itself.
    expect(reaching(/^(pixi\.js|@pixi\/)/)).toEqual(['bundle-journal.ts', 'scene-entry.ts'])
  })
})
