// say-here.spec.ts — A LINE WITH ARGUMENTS RUNS WHERE THERE IS NO COMMAND LINE,
// and is judged there exactly as the door judges it.
//
// The gate is the real one (core's machine-admission, through line-plan.ts) and
// the reader is the real pure reader; only the census, the grant and the
// executor are handed in, so no test reads storage or needs a shell.

import { describe, expect, it } from 'vitest'
import { DEFAULT_MACHINE_GRANT, type MachineGrant } from '@hypercomb/core'
import { type PlanEntry } from './line-plan.js'
import { runLineHere, runOwnLineHere, type LineExecutor, type SayHereDeps } from './say-here.js'
import { readUtterance } from './utterance-reading.js'

const CENSUS: readonly PlanEntry[] = [
  { name: 'go', description: 'Walk the hive to a path', options: ['<path>'] },
  { name: 'create', aliases: ['new'], description: 'Make a tile here', options: ['<name>'] },
  { name: 'backup', description: 'Keep the hive on your hosts', options: ['restore', 'folder'] },
  { name: 'record', description: 'Record the meeting' },
  { name: 'images', description: 'Room pictures' },
  { name: 'lightbox', aliases: ['images'], description: 'Picture lightbox' },
  { name: 'prune', description: 'Take the orphans out', hidden: true },
  { name: 'remove', description: 'Take a tile away', machine: { reach: 'destructive', scope: 'hive' } },
  // A behaviour's OWN argument rule: one that answers, and one that cannot.
  {
    name: 'module', description: 'Work on a module',
    machine: { refuse: (args: string) => args.includes('commit') ? 'only the participant may publish a module' : undefined },
  },
  {
    name: 'into', description: 'Re-home tiles',
    machine: { refuse: () => { throw new Error('the withheld list is not here') } },
  },
]

/** What ran, in order, and exactly what each behaviour was handed. */
const executor = (over: Partial<LineExecutor> = {}): LineExecutor & { ran: [string, string][] } => {
  const ran: [string, string][] = []
  return {
    ran,
    has: name => CENSUS.some(entry => entry.name === name),
    execute: (name, args) => { ran.push([name, args]) },
    ...over,
  }
}

const deps = (
  run: LineExecutor | undefined = executor(),
  grant: MachineGrant = { ...DEFAULT_MACHINE_GRANT, granted: [] },
): SayHereDeps & { run?: LineExecutor } => ({
  plan: {
    census: CENSUS,
    read: (text: string) => readUtterance(text, CENSUS),
    grant,
    retired: name => (name === 'flatten' ? { by: 'prune' } : undefined),
  },
  run,
})

const ranOf = (run: LineExecutor | undefined): [string, string][] =>
  (run as { ran: [string, string][] }).ran

describe('runLineHere', () => {
  it('runs a word with its arguments, and hands them over exactly as said', async () => {
    const run = executor()
    const outcome = await runLineHere('/backup restore jwize.com', deps(run))
    expect(outcome).toEqual({
      kind: 'ran',
      actions: [{ command: 'backup', args: 'restore jwize.com', ok: true }],
    })
    expect(ranOf(run)).toEqual([['backup', 'restore jwize.com']])
  })

  it('keeps the case of the arguments — the behaviour reads them, not the door', async () => {
    const run = executor()
    await runLineHere('/create Monday Standup', deps(run))
    expect(ranOf(run)).toEqual([['create', 'Monday Standup']])
  })

  it('runs the behaviour an alias names', async () => {
    const run = executor()
    await runLineHere('/new apple', deps(run))
    expect(ranOf(run)).toEqual([['create', 'apple']])
  })

  it('runs every word a sentence names, in word order', async () => {
    const run = executor()
    const outcome = await runLineHere('go /intro and record', deps(run))
    expect(outcome.kind).toBe('ran')
    expect(ranOf(run)).toEqual([['go', 'intro'], ['record', '']])
  })

  it('waits for each word before the next one starts', async () => {
    const order: string[] = []
    const run = executor({
      execute: async (name: string) => {
        order.push(`${name} start`)
        await Promise.resolve()
        order.push(`${name} end`)
      },
    })
    await runLineHere('go /intro and record', deps(run))
    expect(order).toEqual(['go start', 'go end', 'record start', 'record end'])
  })

  it('refuses a destructive word, in the gate\'s own words, and runs nothing', async () => {
    const run = executor()
    const outcome = await runLineHere('/remove drafts', deps(run))
    expect(outcome.kind).toBe('refused')
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/destructive/)
    expect(ranOf(run)).toEqual([])
  })

  it('refuses a concealed word, as the door does for a caller that is not typing it', async () => {
    const run = executor()
    const outcome = await runLineHere('/prune', deps(run))
    expect(outcome.kind).toBe('refused')
    expect(ranOf(run)).toEqual([])
  })

  it('refuses a retired word and says what does it now', async () => {
    const run = executor()
    const outcome = await runLineHere('/flatten drafts', deps(run))
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/retired/)
    expect(ranOf(run)).toEqual([])
  })

  it('runs nothing at all while the hive grants a machine nothing', async () => {
    const run = executor()
    const outcome = await runLineHere('/go /intro', deps(run, { reach: 'none', scope: 'local', granted: [] }))
    expect(outcome.kind).toBe('refused')
    expect(ranOf(run)).toEqual([])
  })

  it('a word two behaviours claim runs nothing and names the claimants', async () => {
    const run = executor()
    const outcome = await runLineHere('record images', deps(run))
    expect(outcome).toEqual({ kind: 'ambiguous', word: 'images', candidates: ['images', 'lightbox'] })
    expect(ranOf(run)).toEqual([])
  })

  it('refuses a sentence that names no behaviour, and says how to make a tile', async () => {
    const run = executor()
    const outcome = await runLineHere('please make it nicer', deps(run))
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/create <name>/)
    expect(ranOf(run)).toEqual([])
  })

  it('refuses the line\'s own structural grammar rather than pretending it ran', async () => {
    const run = executor()
    for (const line of ['[drafts, notes]/shelf', '~drafts', 'kitchen:tidy']) {
      const outcome = await runLineHere(line, deps(run))
      expect(outcome.kind, line).toBe('refused')
      expect(outcome.kind === 'refused' && outcome.reason, line).toMatch(/only the command line runs/)
    }
    expect(ranOf(run)).toEqual([])
  })

  it('says a word is not claimed rather than minting a tile from the line', async () => {
    // The command line hands an unclaimed `/word args` to the create-goto
    // convenience, which lays a tile named after the line. There is no such
    // convenience here, and inventing one would make a tile nobody asked for.
    const run = executor({ has: () => false })
    const outcome = await runLineHere('/wobble sideways', deps(run))
    expect(outcome).toEqual({
      kind: 'ran',
      actions: [{ command: 'wobble', args: 'sideways', ok: false, error: 'no behaviour claims that name' }],
    })
    expect(ranOf(run)).toEqual([])
  })

  it('reports a behaviour that threw, with what it threw', async () => {
    const run = executor({ execute: () => { throw new Error('no host is on') } })
    const outcome = await runLineHere('/backup', deps(run))
    expect(outcome).toEqual({
      kind: 'ran',
      actions: [{ command: 'backup', args: '', ok: false, error: 'no host is on' }],
    })
  })

  it('applies the behaviour\'s own argument rule to exactly what it will be handed', async () => {
    const run = executor()
    const refused = await runLineHere('/module commit', deps(run))
    expect(refused.kind === 'refused' && refused.reason).toBe('only the participant may publish a module')
    expect(ranOf(run)).toEqual([])
    await runLineHere('/module list', deps(run))
    expect(ranOf(run)).toEqual([['module', 'list']])
  })

  // THE ONE DIRECTION THAT MATTERS. A rule that cannot be evaluated used to be
  // read as "nothing against these arguments", which is the admit value — so a
  // line the door effectively refuses (a throw there unwinds out of the listener
  // and the behaviour is never executed) would have RUN here. It fails closed
  // now, in line-plan.ts, for every reader of a plan.
  it('refuses when a behaviour\'s own rule cannot be read, rather than running the line', async () => {
    const run = executor()
    const outcome = await runLineHere('/into shelf = alpha', deps(run))
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/could not judge those arguments/)
    expect(ranOf(run)).toEqual([])
  })

  it('reports a registry whose own has() throws, so the row stops instead of walking on', async () => {
    const run = executor({ has: () => { throw new Error('the registry is wedged') } })
    const outcome = await runLineHere('/go /intro', deps(run))
    expect(outcome).toEqual({
      kind: 'ran',
      actions: [{ command: 'go', args: '/intro', ok: false, error: 'the registry is wedged' }],
    })
    expect(ranOf(run)).toEqual([])
  })

  it('refuses when nothing is registered to run the word', async () => {
    const outcome = await runLineHere('/go /intro', { plan: deps().plan })
    expect(outcome).toEqual({ kind: 'refused', reason: 'no behaviour executor is registered' })
  })

  it('never throws, and runs nothing, when the reader itself blows up', async () => {
    const run = executor()
    const outcome = await runLineHere('record the meeting', {
      plan: {
        census: CENSUS,
        read: () => { throw new Error('the reader is broken') },
        grant: { ...DEFAULT_MACHINE_GRANT, granted: [] },
      },
      run,
    })
    // The plan swallows a broken reader (`safeRead`), so a sentence it cannot
    // read names nothing: refused, with the way to make a tile, and nothing ran.
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/create <name>/)
    expect(ranOf(run)).toEqual([])
  })
})

// The participant's own line where no Angular command line is (commands/
// line-here): read as the keyboard's Enter reads it, never judged by a grant.
describe('runOwnLineHere', () => {
  it('runs a bare word, as the command line runs it in command stance', async () => {
    const run = executor()
    const outcome = await runOwnLineHere('record', deps(run))
    expect(outcome).toEqual({ kind: 'ran', actions: [{ command: 'record', args: '', ok: true }] })
    expect(ranOf(run)).toEqual([['record', '']])
  })

  it('runs a slashed word with its arguments exactly as typed', async () => {
    const run = executor()
    await runOwnLineHere('/backup restore jwize.com', deps(run))
    expect(ranOf(run)).toEqual([['backup', 'restore jwize.com']])
  })

  it('runs every word a typed sentence names, in word order', async () => {
    const run = executor()
    await runOwnLineHere('go /intro and record', deps(run))
    expect(ranOf(run)).toEqual([['go', 'intro'], ['record', '']])
  })

  it("is the participant's keyboard: a grant of nothing does not stop it", async () => {
    const run = executor()
    const outcome = await runOwnLineHere('record', deps(run, { reach: 'none', scope: 'none', granted: [] } as unknown as MachineGrant))
    expect(outcome.kind).toBe('ran')
    expect(ranOf(run)).toEqual([['record', '']])
  })

  it('asks before a destructive word, and runs it on a yes', async () => {
    const run = executor()
    const asked: string[] = []
    const outcome = await runOwnLineHere('/remove apple', deps(run), async step => { asked.push(step.command); return true })
    expect(asked).toEqual(['remove'])
    expect(outcome.kind).toBe('ran')
    expect(ranOf(run)).toEqual([['remove', 'apple']])
  })

  it('runs nothing destructive on a no, or with nobody to ask', async () => {
    const run = executor()
    expect(await runOwnLineHere('/remove apple', deps(run), async () => false)).toEqual({ kind: 'declined', command: 'remove' })
    expect(await runOwnLineHere('/remove apple', deps(run))).toEqual({ kind: 'declined', command: 'remove' })
    expect(ranOf(run)).toEqual([])
  })

  it('a word two behaviours claim runs nothing and names the claimants', async () => {
    const run = executor()
    const outcome = await runOwnLineHere('images', deps(run))
    expect(outcome.kind).toBe('ambiguous')
    expect(ranOf(run)).toEqual([])
  })

  it('refuses a line that names no behaviour, and mints no tile', async () => {
    const run = executor()
    const outcome = await runOwnLineHere('banana bread', deps(run))
    expect(outcome.kind).toBe('refused')
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/create <name>/)
    expect(outcome.kind === 'refused' && outcome.reason).not.toMatch(/type >/)
    expect(ranOf(run)).toEqual([])
  })

  it('refuses a slashed word no behaviour answers to', async () => {
    const run = executor()
    const outcome = await runOwnLineHere('/banana', deps(run))
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(/banana/)
    expect(ranOf(run)).toEqual([])
  })

  it('never throws when the reader itself blows up', async () => {
    const run = executor()
    const broken = { ...deps(run), plan: { ...deps(run).plan, read: () => { throw new Error('boom') } } }
    const outcome = await runOwnLineHere('record', broken)
    expect(['refused', 'unknown']).toContain(outcome.kind)
    expect(ranOf(run)).toEqual([])
  })
})
