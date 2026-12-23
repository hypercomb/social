// scripts/journal-fixtures/lib/seed-run.ts
//
// ONE SEEDING: Playwright's own Chromium, a profile folder under the scratch
// root, the dev shell at one origin, and the plan (lib/seed-plan.ts) carried
// out one step at a time, each waited for until the hive shows it.
//
// What this never does:
//   - use any browser but Playwright's, or any profile outside the scratch root
//   - reach any origin but the one it was given, or the paths that origin's own
//     server forwards onward (lib/fence-proxy.ts)
//   - write to the hive's storage itself: tiles are made by lines said at the
//     command line; words are kept through the store and the committer, as
//     the journal scene keeps them

import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, type BrowserContext, type Page } from 'playwright'
import { fixtureHive, type FixtureHive } from '../fixture.js'
import { DEV_SHELL_FORWARDED_PATHS, startFenceProxy, type FenceProxy } from './fence-proxy.js'
import { FIXTURES, isScratch } from './paths.js'
import { fingerprint, markStep, seedPlan, treeProblems, type Done, type SeedOrigin, type SeededTree, type SeedStep } from './seed-plan.js'

export interface SeedOptions {
  readonly origin: SeedOrigin
  /** The browser profile folder. Must be inside the scratch root. Made if it is not there. */
  readonly profileDir: string
  /** Show the browser. Default: headless. */
  readonly headed?: boolean
  /** A fixture key's secret to be this hive's own key, set before the shell first runs. Never printed. */
  readonly hiveKeySecret?: string
  /** How long the shell may take to come up, in ms. A first `ng serve` build is slow. */
  readonly bootTimeoutMs?: number
  /** How long one step may take to show, in ms. */
  readonly stepTimeoutMs?: number
  readonly log?: (line: string) => void
}

export interface StepOutcome {
  readonly step: string
  /** `said` or `kept`: a change, made now. `walked`: a walk taken. `already`: its end state was
   *  there. `not needed`: a walk with nothing left to do beyond it. `looked`: the view entered and
   *  left, to wake what sleeps until it is entered; nothing in the hive changes. */
  readonly outcome: 'said' | 'kept' | 'walked' | 'already' | 'not needed' | 'looked'
  readonly ms: number
  /** What the hive said back, when it said anything. */
  readonly heard: readonly string[]
}

export interface SeedResult {
  readonly ok: boolean
  readonly origin: string
  readonly profileDir: string
  /** The traits the hive's own journal view declared (the fixture's fallback list when it said none). */
  readonly traits: readonly string[]
  readonly traitsFrom: 'the hive' | 'the fixture'
  /** How the view came to declare them: it was awake, the loader woke it, or it was entered. */
  readonly viewWas: ViewWake
  readonly steps: readonly StepOutcome[]
  /** Changes made in this run: tiles made, the journal marked, words kept. Zero on a hive that
   *  was already seeded. */
  readonly acts: number
  /** Walks taken in this run. Zero too on a hive that was already seeded. */
  readonly walks: number
  readonly problems: readonly string[]
  readonly fingerprint: string
  /** The same reading after the page was loaded again: what the profile really holds. */
  readonly fingerprintAfterReload: string
  readonly notes: readonly string[]
  /** What the browser asked for beyond the one origin, each refused on this machine. */
  readonly refused: readonly { readonly target: string; readonly how: string; readonly times: number }[]
  readonly passed: { readonly requests: number; readonly tunnels: number }
}

const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms))
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((part, at) => part === b[at])
const route = (segments: readonly string[]): string => `/${segments.join('/')}`

/** The in-page helper, as text (lib/in-page.js). */
const inPageSource = (): string => readFileSync(join(FIXTURES, 'lib', 'in-page.js'), 'utf8')

/** Call the in-page helper. Arguments and the answer are plain data. */
async function ask<T>(page: Page, method: string, ...args: unknown[]): Promise<T> {
  const expression = `(async () => {
    const api = window.__journalFixture
    if (!api) throw new Error('the fixture helper is not in the page')
    return await api[${JSON.stringify(method)}](...${JSON.stringify(args)})
  })()`
  return await page.evaluate(expression) as T
}

/** Ask until the answer is good. A page that is reloading is asked again, never failed. */
async function until<T>(read: () => Promise<T>, good: (value: T) => boolean, ms: number): Promise<{ ok: boolean; last: T | undefined }> {
  const deadline = Date.now() + ms
  let last: T | undefined
  for (;;) {
    try {
      last = await read()
      if (good(last)) return { ok: true, last }
    } catch { /* the page is between loads */ }
    if (Date.now() >= deadline) return { ok: false, last }
    await sleep(150)
  }
}

async function isDone(page: Page, done: Done): Promise<boolean> {
  if (done.is === 'standing') return same(await ask<string[]>(page, 'standing'), done.at)
  if (done.is === 'child') return (await ask<string[]>(page, 'children', done.of)).includes(done.name)
  if (done.is === 'opens') return (await ask<{ opens: boolean }>(page, 'opensAs', done.at, done.view, done.mark)).opens
  const held = await ask<{ has: boolean; text: string }>(page, 'page', done.at)
  return held.has && held.text === done.text
}

type Ready = Record<'ioc' | 'bus' | 'commandLine' | 'lineage' | 'store' | 'history' | 'committer' | 'traits' | 'decorations' | 'pageSlot' | 'journalWord', boolean>

/** What the journal brings to a shell, as against what the shell itself brings. Only what is awake
 *  from the start: the page slot (the journal's registry bee) and its word, awake or asleep. The
 *  view and the queen may sleep until they are wanted (plan 5.1) and are not waited for. */
const JOURNAL_PARTS: readonly (keyof Ready)[] = ['pageSlot', 'journalWord']

async function waitForShell(page: Page, view: string, ms: number, thrown: readonly string[] = []): Promise<void> {
  const up = await until(() => ask<Ready>(page, 'ready', view), ready => Object.values(ready).every(Boolean), ms)
  if (up.ok) return
  const missing = up.last ? Object.entries(up.last).filter(([, there]) => !there).map(([name]) => name) : ['everything: the page never ran the fixture helper']
  const journal = missing.length > 0 && missing.every(name => (JOURNAL_PARTS as readonly string[]).includes(name))
  throw new Error(journal
    ? `the shell came up without what the journal brings (missing: ${missing.join(', ')}; the page slot, the word "${view}" awake or asleep): this shell does not load revolucionstyle.com's journal`
    : `the shell did not come up in ${Math.round(ms / 1000)} s; still missing: ${missing.join(', ')}${thrown.length ? `. The page threw: ${thrown[0]}` : ''}`)
}

/** How the journal view came to declare its traits. */
export type ViewWake = 'awake' | 'woken by the loader' | 'entered' | 'still asleep'

const heardFrom = async (page: Page): Promise<string[]> => await ask<string[]>(page, 'heard').catch(() => [] as string[])

/** Say a line, or fail naming it. */
async function sayLine(page: Page, line: string): Promise<void> {
  if (!(await ask<boolean>(page, 'say', line))) throw new Error(`no command line took "${line}"`)
}

/**
 * What the hive's journal view declares, waking the view first when it sleeps (plan 5.1: the
 * scene's drone sleeps until its view is entered, and registers the view when it loads).
 *
 *   1. Awake: the hive declares the traits now. Nothing is done.
 *   2. The loader's own wake (`wakeView`, what entering the view calls): code is loaded, no line
 *      is said, the surface stays where it is.
 *   3. As a participant would: `/<view>` to enter the view, then `/<view> off` to leave it. Each
 *      line is an outcome `looked`; neither changes the hive.
 *
 * Empty when the view still declares nothing; the caller then plans from the fixture's own list.
 */
async function wakeViewTraits(page: Page, view: string, stepMs: number, log?: (line: string) => void): Promise<{ declared: string[]; was: ViewWake; looked: StepOutcome[] }> {
  const looked: StepOutcome[] = []
  const declaredNow = (): Promise<string[]> => ask<string[]>(page, 'declared', view)
  const declares = (words: string[]): boolean => words.length > 0
  const now = await declaredNow()
  if (declares(now)) return { declared: now, was: 'awake', looked }

  const quick = Math.min(stepMs, 10_000)
  if (await ask<boolean>(page, 'wakeView', view).catch(() => false)) {
    const woke = await until(declaredNow, declares, quick)
    if (woke.ok && woke.last) return { declared: woke.last, was: 'woken by the loader', looked }
  }

  const look = async (line: string, settled: () => Promise<boolean>): Promise<void> => {
    const started = Date.now()
    await sayLine(page, line)
    await until(settled, Boolean, quick)
    const heard = await heardFrom(page)
    looked.push({ step: line, outcome: 'looked', ms: Date.now() - started, heard })
    log?.(`  ${'looked'.padEnd(10)} ${line}${heard.length ? `   <- ${heard.join(' | ')}` : ''}`)
  }
  if ((await ask<string>(page, 'viewMode')) !== view) {
    await look(`/${view}`, async () => declares(await declaredNow()) && (await ask<string>(page, 'viewMode')) === view)
  }
  const after = await until(declaredNow, declares, quick)
  if ((await ask<string>(page, 'viewMode')) === view) {
    await look(`/${view} off`, async () => (await ask<string>(page, 'viewMode')) !== view)
  }
  return { declared: after.last ?? [], was: after.ok ? 'entered' : 'still asleep', looked }
}

/**
 * Carry the plan out, from step `from` up to (not including) step `to`. A step whose end state is
 * already there is skipped. A walk is taken only when something on the other side of it still has
 * to be done (looking ahead through the whole plan), so a hive that is already seeded is read and
 * nothing at all is said to it.
 */
async function carryOut(page: Page, steps: readonly SeedStep[], options: SeedOptions, notes: string[], from = 0, to = steps.length): Promise<StepOutcome[]> {
  const outcomes: StepOutcome[] = []
  const stepMs = options.stepTimeoutMs ?? 30_000
  const note = (step: string, outcome: StepOutcome['outcome'], started: number, heard: readonly string[] = []): void => {
    outcomes.push({ step, outcome, ms: Date.now() - started, heard })
    options.log?.(`  ${outcome.padEnd(10)} ${step}${heard.length ? `   <- ${heard.join(' | ')}` : ''}`)
  }
  const heardNow = (): Promise<string[]> => heardFrom(page)
  const walk = async (to: readonly string[], why: string): Promise<void> => {
    const line = `/go ${route(to)}`
    await sayLine(page, line)
    const there = await until(() => ask<string[]>(page, 'standing'), at => same(at, to), stepMs)
    if (!there.ok) throw new Error(`could not walk to ${route(to)} (${why}); the hive said: ${(await heardNow()).join(' | ') || 'nothing'}`)
  }

  for (let index = from; index < to; index++) {
    const step = steps[index]!
    const label = step.kind === 'say' ? step.line : `words on ${route(step.home)}`
    const started = Date.now()
    if (await isDone(page, step.done)) { note(label, 'already', started); continue }

    if (step.kind === 'say' && step.done.is === 'standing') {
      // A walk. The last one puts the participant back where the plan leaves them; any other is
      // worth taking only if a step before the next walk still has something to do.
      let needed = index === steps.length - 1
      for (let ahead = index + 1; !needed && ahead < steps.length; ahead++) {
        const next = steps[ahead]!
        if (next.kind === 'say' && next.done.is === 'standing') break
        needed = !(await isDone(page, next.done))
      }
      if (!needed) { note(label, 'not needed', started); continue }
      await walk(step.done.at, step.why)
      note(label, 'walked', started, await heardNow())
    } else if (step.kind === 'say') {
      // A line that makes or marks acts on the tile the participant stands on.
      if (!same(await ask<string[]>(page, 'standing'), step.at)) {
        notes.push(`walked to ${route(step.at)} before "${step.line}"`)
        await walk(step.at, `for "${step.line}"`)
      }
      await sayLine(page, step.line)
      const shown = await until(() => isDone(page, step.done), Boolean, stepMs)
      const heard = await heardNow()
      if (!shown.ok) throw new Error(`"${step.line}" was said at ${route(step.at)} and the hive never showed it (${step.why}). The hive said: ${heard.join(' | ') || 'nothing'}`)
      note(label, 'said', started, heard)
    } else {
      const kept = await ask<{ ok: boolean; why?: string }>(page, 'writeWords', step.home, step.text)
      if (!kept.ok) throw new Error(`the words for ${route(step.home)} were not kept: ${kept.why ?? 'no reason given'}`)
      const shown = await until(() => isDone(page, step.done), Boolean, stepMs)
      if (!shown.ok) throw new Error(`the words for ${route(step.home)} were kept and the page does not read them back`)
      note(label, 'kept', started)
    }
    // One act at a time, as a participant: let the commit settle before the next line.
    await sleep(120)
  }
  return outcomes
}

/** The first-boot card, if the shell shows it: answered as a participant who wants an empty hive
 *  and a first tile. Making a tile retires it anyway; nothing fails when it is not there. */
async function answerFirstBootCard(page: Page, notes: string[]): Promise<void> {
  try {
    const button = page.locator('hc-example-hives-offer .offer-card .first-actions button').nth(1)
    await button.waitFor({ state: 'visible', timeout: 4000 })
    await button.click({ timeout: 4000 })
    notes.push('the first-boot card was shown; "add a tile" was pressed on it')
  } catch { /* no card: a hive that is not empty, or a shell without it */ }
}

export async function seedHive(options: SeedOptions, fixture: (declared: readonly string[]) => FixtureHive = fixtureHive): Promise<SeedResult> {
  if (!isScratch(options.profileDir)) throw new Error(`a seeding profile lives only under the ignored scratch root; ${options.profileDir} is not there`)
  if (options.hiveKeySecret !== undefined && !/^[0-9a-f]{64}$/.test(options.hiveKeySecret)) throw new Error('the hive key must be 64 hex characters')
  mkdirSync(options.profileDir, { recursive: true })
  const notes: string[] = []
  const log = options.log
  let fence: FenceProxy | null = null
  let context: BrowserContext | null = null
  try {
    // The one origin, minus the paths its own server forwards onward (fence-proxy.ts).
    fence = await startFenceProxy({ host: options.origin.host, port: options.origin.port }, { refusePaths: DEV_SHELL_FORWARDED_PATHS })
    context = await chromium.launchPersistentContext(options.profileDir, {
      // Playwright's own Chromium, never an installed browser: no `executablePath`, and the
      // `chromium` channel is Playwright's download, run in its new headless mode.
      channel: 'chromium',
      headless: !options.headed,
      viewport: { width: 1440, height: 900 },
      // Everything goes to the fence, loopback included (Playwright adds `<-loopback>`), and the
      // fence passes the one origin.
      proxy: { server: fence.server },
      args: [
        // No name is ever looked up by the browser itself: all it may find is the fence, at
        // 127.0.0.1. (The rule reads addresses as names too, so that one is let through by name.)
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
        // No peer connection may go round the proxy.
        '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        // The browser's own errands (updates, sign-in, hints, metrics) are switched off where a
        // switch exists. Whatever it still asks for is refused by the fence and reported.
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-sync',
        '--disable-domain-reliability',
        '--disable-client-side-phishing-detection',
        '--disable-default-apps',
        '--disable-breakpad',
        '--metrics-recording-only',
        '--no-pings',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-features=OptimizationHints,OptimizationGuideModelDownloading,MediaRouter,DialMediaRouteProvider,Translate,AutofillServerCommunication,CertificateTransparencyComponentUpdater,InterestFeedContentSuggestions',
        // A headless machine still draws the hive: the GPU where there is one, software WebGL
        // (SwiftShader) where there is not. SwiftShader is NOT forced: under it the hive's own
        // surface loses its context and Chrome then refuses WebGL to the page, so the journal
        // scene (a second context) cannot be opened on a seeded profile ("needs WebGL").
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    })
    await context.addInitScript({ content: inPageSource() })
    if (options.hiveKeySecret) {
      // Before the shell first runs, and only when the profile has no key yet: the hive is then
      // that fixture participant from its first moment. The secret stays in the profile folder.
      await context.addInitScript({ content: `try { if (!localStorage.getItem('hc:nostr:secret-key')) localStorage.setItem('hc:nostr:secret-key', ${JSON.stringify(options.hiveKeySecret)}) } catch {}` })
      notes.push('the hive was given a fixture key as its own before its first run')
    }
    const page = context.pages()[0] ?? await context.newPage()
    const failures: string[] = []
    page.on('pageerror', error => { if (failures.length < 20) failures.push(String(error.message).split('\n')[0] ?? '') })

    log?.(`opening ${options.origin.origin}`)
    await page.goto(`${options.origin.origin}/`, { waitUntil: 'domcontentloaded', timeout: 120_000 })
    // Fail closed: a page that loaded without one request through the fence went round it.
    if (fence.passed.requests === 0) throw new Error('the browser loaded the shell without going through the fence; nothing was seeded')
    const view = fixtureHive().view
    const stepMs = options.stepTimeoutMs ?? 30_000
    await waitForShell(page, view, options.bootTimeoutMs ?? 240_000, failures)
    await answerFirstBootCard(page, notes)
    const atStart = await ask<string[]>(page, 'children', [])
    if (atStart.length) notes.push(`the root already held: ${atStart.join(', ')}`)

    // FIRST, UP TO THE MARK: the journal tile made, walked into and marked. These steps need no
    // trait list, and saying `/journal here` wakes the queen when she sleeps until her word.
    const opening = seedPlan(fixture([]))
    const mark = markStep(opening)
    const outcomes = await carryOut(page, opening, options, notes, 0, mark + 1)

    // THEN WHAT THE VIEW DECLARES: asked only now, waking the view when it sleeps until entered.
    const woke = await wakeViewTraits(page, view, stepMs, log)
    outcomes.push(...woke.looked)
    if (woke.was === 'woken by the loader') notes.push(`the ${view} view slept until entered; the loader woke it, and no line was said for it`)
    if (woke.was === 'entered') notes.push(`the ${view} view slept until entered; it was entered and left again to wake it`)
    const hive = fixture(woke.declared)
    if (!woke.declared.length) notes.push(`the hive declared no traits for the ${view} view, even after it was woken; the fixture list was used`)

    // THE REST, from the hive's own list.
    const steps = seedPlan(hive)
    outcomes.push(...await carryOut(page, steps, options, notes, markStep(steps) + 1))

    const read = async (): Promise<SeededTree> => await ask<SeededTree>(page, 'tree', [hive.journal], hive.view, hive.mark)
    const tree = await read()
    const problems = treeProblems(tree, hive)
    const print = fingerprint(tree)
    if (!tree.view.has.length && !tree.resolves.length && tree.view.declared.length) {
      notes.push(`the hive gives ${route(tree.at)} no traits of its own (it wears the ${hive.view} mark, not an \`opens\` default), so it resolves none; each trait is held by the child of its name`)
    }

    // What the profile really holds: load the page again and read the same thing. A view that
    // sleeps until entered sleeps again after a load, so it is woken again before the reading.
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 120_000 })
    await waitForShell(page, view, options.bootTimeoutMs ?? 240_000, failures)
    outcomes.push(...(await wakeViewTraits(page, view, stepMs, log)).looked)
    const again = await until(read, value => fingerprint(value) === print, 30_000)
    const printAfter = again.last ? fingerprint(again.last) : ''
    if (printAfter !== print) problems.push('after the page was loaded again the hive read differently: something was not kept in the profile')
    if (failures.length) notes.push(`the page threw ${failures.length} error(s); the first: ${failures[0]}`)

    return {
      ok: problems.length === 0,
      origin: options.origin.origin,
      profileDir: options.profileDir,
      traits: hive.traits,
      traitsFrom: woke.declared.length ? 'the hive' : 'the fixture',
      viewWas: woke.was,
      steps: outcomes,
      acts: outcomes.filter(one => one.outcome === 'said' || one.outcome === 'kept').length,
      walks: outcomes.filter(one => one.outcome === 'walked').length,
      problems,
      fingerprint: print,
      fingerprintAfterReload: printAfter,
      notes,
      refused: fence.refused,
      passed: { ...fence.passed },
    }
  } finally {
    await context?.close().catch(() => undefined)
    await fence?.stop().catch(() => undefined)
  }
}

/** Is a profile folder there already, with anything in it? */
export const profileExists = (dir: string): boolean => existsSync(join(dir, 'Default')) || existsSync(join(dir, 'Local State'))
