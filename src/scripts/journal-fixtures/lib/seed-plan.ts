// scripts/journal-fixtures/lib/seed-plan.ts
//
// THE SEEDING, AS A PLAN: which origin may be seeded, and the steps that turn
// the fixture (fixture.ts) into a hive. Pure: no browser, no network, no
// storage. seed-hive.ts carries the plan out; its dry run prints it.
//
// A step is something a participant does:
//
//   say     a line at the command line, Enter. The seeding's only way to make
//           a tile, walk, or mark a tile as a journal.
//   words   words kept on a tile's page. A participant writes them on the
//           scroll inside the scene, which is a press in a WebGL canvas; the
//           seeding makes the same two calls the scene makes when the pen is
//           put down (lib/in-page.js `writeWords`). That is the one step that
//           is not a line, and it is said so wherever the plan is shown.
//
// Every step states what must be true before it is counted done, and a step
// whose end state is already there is skipped, so seeding a seeded hive says
// nothing and changes nothing.

import { createHash } from 'node:crypto'
import { entryTileName, pageWords, type FixtureHive } from '../fixture.js'
import { loadPortTable, type PortTable } from './ports.js'

// ── the origin ──────────────────────────────────────────────────────────────

export interface SeedOrigin {
  /** `http://localhost:4251` */
  readonly origin: string
  readonly host: string
  readonly port: number
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * The one origin a seeding may touch, or a thrown sentence saying why not.
 * It must be a plain http origin on this machine, with its port written out,
 * and never one of the never-used ports: 4250 is jwize's own hive.
 */
export function seedOrigin(text: string, table: PortTable = loadPortTable()): SeedOrigin {
  let url: URL
  try { url = new URL(String(text).trim()) } catch { throw new Error(`"${text}" is not an origin; give one such as http://localhost:4251`) }
  if (url.protocol !== 'http:') throw new Error(`${url.origin}: a dev shell is seeded over http on this machine, not ${url.protocol}//`)
  if (!LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) throw new Error(`${url.origin}: only a dev shell on this machine is seeded (localhost, 127.0.0.1 or [::1]); never another host`)
  if (!url.port) throw new Error(`${url.origin}: write the port out, such as http://localhost:4251`)
  if (url.username || url.password) throw new Error(`${url.origin}: an origin carries no name or password`)
  if ((url.pathname && url.pathname !== '/') || url.search || url.hash) throw new Error(`${text}: give the origin alone, with no path`)
  const port = Number(url.port)
  const never = table.never.find(entry => entry.port === port)
  if (never) throw new Error(`port ${port} is never seeded: ${never.why}`)
  return { origin: `http://${url.hostname.toLowerCase()}:${port}`, host: url.hostname.toLowerCase(), port }
}

// ── the steps ───────────────────────────────────────────────────────────────

export type SeedStep =
  | { readonly kind: 'say'; readonly line: string; readonly at: readonly string[]; readonly why: string; readonly done: Done }
  | { readonly kind: 'words'; readonly home: readonly string[]; readonly text: string; readonly why: string; readonly done: Done }

/** What must be true for a step to be done. */
export type Done =
  | { readonly is: 'standing'; readonly at: readonly string[] }
  | { readonly is: 'child'; readonly of: readonly string[]; readonly name: string }
  /** The tile wears the view's mark (`mark` unless the hive's own descriptor names another). */
  | { readonly is: 'opens'; readonly at: readonly string[]; readonly view: string; readonly mark: string }
  | { readonly is: 'page'; readonly at: readonly string[]; readonly text: string }

const route = (segments: readonly string[]): string => `/${segments.join('/')}`

/**
 * Every step of the seeding, in order. The steps up to and including the mark
 * (`markStep`) are the same whatever traits the hive declares: the seeding
 * carries them out first, and only then asks the hive what its journal view
 * declares, because a view that sleeps until it is entered (plan 5.1) is not
 * known before.
 */
export function seedPlan(hive: FixtureHive): SeedStep[] {
  const home = [hive.journal]
  const steps: SeedStep[] = []
  const say = (line: string, at: readonly string[], why: string, done: Done): void => { steps.push({ kind: 'say', line, at, why, done }) }

  say('/go /', [], 'start at the root of the hive', { is: 'standing', at: [] })
  say(`/create ${hive.journal}`, [], 'make the journal tile', { is: 'child', of: [], name: hive.journal })
  say(`/go ${route(home)}`, [], 'walk into it', { is: 'standing', at: home })
  say(`/${hive.view} here`, home, 'make it open as the journal scene', { is: 'opens', at: home, view: hive.view, mark: hive.mark })
  for (const trait of hive.traits) {
    say(`/create ${trait}`, home, `a child that fills the trait "${trait}"`, { is: 'child', of: home, name: trait })
  }
  if (hive.traits.includes(hive.pageTrait)) {
    const at = [...home, hive.pageTrait]
    steps.push({ kind: 'words', home: at, text: pageWords(hive.page), why: `the journal's own words, on its ${hive.pageTrait}`, done: { is: 'page', at, text: pageWords(hive.page) } })
  } else {
    // No child holds the page: the words go on the journal tile itself, as the scene keeps them then.
    steps.push({ kind: 'words', home, text: pageWords(hive.page), why: "the journal's own words, on the journal tile", done: { is: 'page', at: home, text: pageWords(hive.page) } })
  }
  for (const entry of hive.entries) {
    const name = entryTileName(entry)
    const at = [...home, name]
    say(`/create ${name}`, home, `an entry: ${entry.cigar}, ${entry.date}`, { is: 'child', of: home, name })
    steps.push({ kind: 'words', home: at, text: pageWords(entry), why: "that entry's words, on its own page", done: { is: 'page', at, text: pageWords(entry) } })
  }
  say('/go /', home, 'leave the hive standing at its root', { is: 'standing', at: [] })
  return steps
}

/** Where the mark is in a plan: every step before it, and the mark itself, needs no trait list. */
export function markStep(steps: readonly SeedStep[]): number {
  const at = steps.findIndex(step => step.done.is === 'opens')
  if (at < 0) throw new Error('a seeding plan always marks the journal tile')
  return at
}

/** A plan, as lines a person can read. */
export function describePlan(steps: readonly SeedStep[]): string[] {
  const width = String(steps.length).length
  return steps.map((step, index) => {
    const n = String(index + 1).padStart(width)
    if (step.kind === 'say') return `${n}. at ${route(step.at).padEnd(16)} say   ${step.line.padEnd(48)} ${step.why}`
    const first = step.text.split('\n')[0] ?? ''
    return `${n}. on ${route(step.home)}\n${' '.repeat(width + 2)}words ${JSON.stringify(first)} and ${step.text.split('\n').length - 1} more line(s), by the scene's own keep  (${step.why})`
  })
}

// ── what a seeded hive is ───────────────────────────────────────────────────

/** What the seeding reads back from a hive (lib/in-page.js `tree`). */
export interface SeededTree {
  readonly at: readonly string[]
  readonly exists: boolean
  readonly view: { readonly declared: readonly string[]; readonly has: readonly string[]; readonly opens: boolean }
  readonly resolves: readonly { readonly word: string; readonly rung: string }[]
  readonly ownPage: { readonly hasPage: boolean; readonly text: string }
  readonly children: readonly { readonly name: string; readonly hasPage: boolean; readonly text: string }[]
}

const sha = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex')

/**
 * One line that names a seeded journal: its tile, whether it opens as the
 * scene, how each trait resolves, and every child with the hash of its words.
 * Children are sorted by name, so the order tiles were laid in does not count.
 * Two profiles seeded from one fixture have one fingerprint.
 */
export function fingerprint(tree: SeededTree): string {
  return sha(JSON.stringify({
    at: tree.at,
    opens: tree.view.opens,
    resolves: [...tree.resolves].map(one => `${one.word}=${one.rung}`).sort(),
    ownPage: tree.ownPage.hasPage ? sha(tree.ownPage.text) : null,
    children: [...tree.children].map(child => ({ name: child.name, page: child.hasPage ? sha(child.text) : null }))
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0)),
  }))
}

/** Everything a seeded tree is missing against the fixture, as sentences. An empty list is a whole hive. */
export function treeProblems(tree: SeededTree, hive: FixtureHive): string[] {
  const problems: string[] = []
  if (!tree.exists) return [`there is no tile at ${route(tree.at)}`]
  if (!tree.view.opens) problems.push(`${route(tree.at)} does not wear the ${hive.view} mark, so it does not open as the ${hive.view} scene`)
  const names = new Set(tree.children.map(child => child.name))
  // A view that declares nothing (asleep after every wake, or gone) leaves no trait to resolve:
  // that is said once, not once per trait.
  const declaring = tree.view.declared.length > 0
  if (!declaring) problems.push(`the hive's ${hive.view} view declares no traits, so no trait can resolve by its child`)
  // The hive's trait service answers only for a tile it GIVES traits to: one that opens as the view
  // by a `view:default` mark (`/opens`), or one a trait was opened on (commands/trait-read.ts
  // `traitsAt`, `declaredAt`). The journal's own mark (`/journal here`, what the seeding writes, as
  // the plan says) is not read there, so today such a tile has no traits of its own and resolves
  // none; the scene reads the view's declared words itself (journal-scene.drone.ts `#words`). Then
  // a trait is held by the child of its name, which is checked above, and nothing more is asked.
  const resolving = tree.view.has.length > 0 || tree.resolves.length > 0
  for (const trait of hive.traits) {
    if (!names.has(trait)) { problems.push(`no child "${trait}"`); continue }
    if (!declaring || !resolving) continue
    const rung = tree.resolves.find(one => one.word === trait)?.rung
    if (rung !== 'child') problems.push(`the trait "${trait}" resolves as ${rung ?? 'nothing'}, not by its child`)
  }
  const pageOf = (name: string): { hasPage: boolean; text: string } | undefined => tree.children.find(child => child.name === name)
  const pageHome = hive.traits.includes(hive.pageTrait) ? pageOf(hive.pageTrait) : tree.ownPage
  if (pageHome?.text !== pageWords(hive.page)) problems.push("the journal's own words are not on its page")
  for (const entry of hive.entries) {
    const name = entryTileName(entry)
    const held = pageOf(name)
    if (!held) problems.push(`no entry tile "${name}"`)
    else if (held.text !== pageWords(entry)) problems.push(`the entry "${name}" does not hold its words`)
  }
  return problems
}
