// commands/utterance/say-here.ts
//
// A LINE RUNS WHERE IT IS SAID, when there is no command line to say it to.
//
// Every machine door in the tree says its line through `REMOTE_SUBMIT`, and
// that effect has exactly ONE listener in the repository: the Angular command
// line (hypercomb-shared/ui/command-line/command-line.component.ts). On a page
// with no Angular — the minimal host that serves the front doors — nothing
// hears it, and the emitter already says so in words:
// `{kind:'refused', reason:'the command line is not here'}`.
//
// MEASURED 2026-12-03 on jwize.com, with the `desktop` package installed. A
// BARE word bound to a key RUNS there: the keyboard desk hands it straight to
// `SlashBehaviourDrone.execute(word, '')`, which needs no shell at all. A line
// WITH ARGUMENTS does not. It cannot be a bare word, so the desk keeps it as a
// lineup (keyboard-desk/lineup/lineup.ts), and a lineup says each of its steps
// through the door nobody answers. The executor was never the missing piece —
// the door was.
//
// THIS IS THE PORT THE CONFIRM DIALOG ALREADY MADE, one layer up
// (documentation/debugger-chat.md, "The port, in order", step 1: every act
// that waits on a yes waited for ever on a page with no Angular, so the dialog
// became an element). It is NOT step 12: the command line is still Angular's,
// and nothing here draws anything or reads a keystroke. This is the execution
// half alone — given a line, run it, and answer in the same
// `RemoteSubmitOutcome` the door answers in.
//
// IT JUDGES THE LINE EXACTLY AS THE DOOR JUDGES IT, by planning it with
// line-plan.ts, which asks core's `machine-admission` with the door's own
// caller ('operator') and the participant's own grant. Nothing is judged here,
// and that is the point: a stand-in that were more permissive than the door it
// stands in for would make the Angular-free page the way round the gate, so
// `/grant none` would mean one thing at hypercomb.com and another at a front
// door. The retired word, the destructive reach and the concealed word are
// refused here in the door's own words.
//
// WHAT IT CANNOT DO, AND SAYS SO. The line's own structural grammar — a
// selection `[a, b]`, a path, a sigil, a mark, a view — is the command line's
// own pipeline, which is not here. Such a line is REFUSED, so a caller is told
// that nothing ran, rather than handed the `unknown` the door answers when it
// hands the line on. For the same reason a word no behaviour claims is reported
// as not claimed: the door would pass it to the create-goto convenience, which
// mints a tile from the line, and minting a tile nobody asked for because a
// word was missing is worse than saying the word was missing.
//
// IN ESSENTIALS, NOT IN THE RUNTIME, unlike the confirm dialog. The dialog is
// the HOST'S because a shell is deployed before the packages it serves, and a
// yes with nobody to answer it strands the participant. This reads the census
// and runs the executor a PACKAGE registers: with no package there are no
// behaviours, so a host's own copy would have nothing to run.
//
// Pure but for the live lookups: every door hands its own deps in, and
// say-here.spec.ts hands in fixed ones.

import {
  currentMachineGrant,
  type RemoteSubmitAction,
  type RemoteSubmitOutcome,
} from '@hypercomb/core'
import { planLine, type LinePlan, type PlanDeps, type PlanEntry, type PlanStep } from './line-plan.js'
import type { UtteranceReading } from './utterance-reading.js'

const SLASH_KEY = '@diamondcoreprocessor.com/SlashBehaviourDrone'
const READER_KEY = '@diamondcoreprocessor.com/UtteranceReader'

type Ioc = { get?: (key: string) => unknown }
const ioc = (): Ioc | undefined => (window as { ioc?: Ioc }).ioc

/** The behaviour registry, as much of it as running a line needs. */
export type LineExecutor = {
  execute?(name: string, args: string): Promise<unknown> | unknown
  has?(name: string): boolean
}

export type SayHereDeps = {
  /** How the line is read and judged — the door's own reading. */
  readonly plan: PlanDeps
  /** What runs the words. Absent → nothing runs, and the line is refused. */
  readonly run?: LineExecutor
}

/** THE LIVE CENSUS, READER AND GRANT, as the door reads them. One copy: the run
 *  preview reads the same wiring, because a second copy of "what is live" drifts
 *  the way a second copy of an admission rule drifts. */
export const liveLineDeps = (): PlanDeps => {
  const slash = ioc()?.get?.(SLASH_KEY) as
    { entries?(): readonly PlanEntry[]; retired?(name: string): PlanEntry['retired'] } | undefined
  const reader = ioc()?.get?.(READER_KEY) as { read?(text: string): UtteranceReading | null } | undefined
  return {
    census: slash?.entries?.() ?? [],
    read: text => reader?.read?.(text) ?? null,
    grant: currentMachineGrant(),
    retired: name => slash?.retired?.(name),
  }
}

export const liveSayHereDeps = (): SayHereDeps => ({
  plan: liveLineDeps(),
  run: ioc()?.get?.(SLASH_KEY) as LineExecutor | undefined,
})

const STRUCTURE_REFUSAL =
  'that line speaks the structural grammar (a selection, a path, a sigil, a mark or a view), which only the command line runs — nothing ran'

/** One step, run as the command line runs a reading's action: the census asked
 *  again first, then awaited, so the answer comes when the behaviour has
 *  finished rather than when it was handed on. */
const runStep = async (step: PlanStep, run: LineExecutor): Promise<RemoteSubmitAction> => {
  // RE-DERIVE THE CENSUS PER STEP, the discipline the command line keeps
  // (`#executeReading`): a behaviour can stop being claimable between the
  // reading and the running, and `execute` falls off its loop and returns
  // `undefined` for an unclaimed name — silent, and indistinguishable from a
  // void success. Ask first rather than report a success that never happened.
  if (run.has && !run.has(step.command)) {
    return { command: step.command, args: step.args, ok: false, error: 'no behaviour claims that name' }
  }
  try {
    await run.execute?.(step.command, step.args)
    return { command: step.command, args: step.args, ok: true }
  } catch (error) {
    console.warn('[say-here] behaviour failed:', step.command, error)
    return {
      command: step.command, args: step.args, ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

/**
 * SAY ONE LINE WITH NO COMMAND LINE TO SAY IT TO. Answers the door's own
 * outcome, and never throws: a line it cannot run is refused with the reason,
 * because a caller can act on a refusal and cannot act on a rejection.
 */
export const runLineHere = async (
  text: string,
  deps: SayHereDeps = liveSayHereDeps(),
): Promise<RemoteSubmitOutcome> => {
  let plan: LinePlan
  try { plan = planLine(text, deps.plan) }
  catch (error) { return { kind: 'unknown', reason: error instanceof Error ? error.message : String(error) } }

  // The gate's own reason, in the door's own words — including the inert line
  // the door refuses so no tile is minted from a sentence.
  if (plan.refused) return { kind: 'refused', reason: plan.refused }
  // NOTHING RUNS ON AN AMBIGUITY, and the claimants go back so a caller can
  // choose and say it again. A dropdown is a person's affordance.
  if (plan.ambiguous) return { kind: 'ambiguous', word: plan.ambiguous.word, candidates: plan.ambiguous.candidates }
  if (plan.kind === 'structure') return { kind: 'refused', reason: STRUCTURE_REFUSAL }
  if (!plan.steps.length) return { kind: 'refused', reason: 'that line names no behaviour, so nothing ran' }

  const run = deps.run
  if (!run?.execute) return { kind: 'refused', reason: 'no behaviour executor is registered' }

  // In word order, each awaited: a caller saying lines in order needs the next
  // one to start where the last one left the hive.
  const actions: RemoteSubmitAction[] = []
  for (const step of plan.steps) actions.push(await runStep(step, run))
  return { kind: 'ran', actions }
}
