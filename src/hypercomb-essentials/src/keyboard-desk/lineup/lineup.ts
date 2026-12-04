// keyboard-desk/lineup/lineup.ts
//
// TRAIT `lineup` — automatons in a row. A sentence is the program, so a script is
// sentences in order: each step is said through the door machines use, and the
// next starts when that one has finished, where it left the hive. A lineup is its
// own resource, named by its signature. That makes it shareable, and it makes a
// lineup inside a lineup safe: a signature cannot contain itself.

import {
  EffectBus,
  REMOTE_SUBMIT,
  type RemoteSubmitOutcome,
  type RemoteSubmitRequest,
} from '@hypercomb/core'
import { runLineHere } from '../../commands/utterance/say-here.js'
import { lineupOf, wordCmd, wordOf, type LineupPart, type Step } from '../parts.js'

/** Long enough for a behaviour that opens something; a line that never answers
 *  must not hold the rest of the row for ever. */
const STEP_DEADLINE_MS = 30_000
const BARE_WORD = /^\/([a-z0-9][a-z0-9-]*)$/i

type ResourceStore = {
  putResource?: (blob: Blob) => Promise<string>
  getResource?: (signature: string) => Promise<Blob | null>
}

const store = (): ResourceStore | undefined =>
  (window as { ioc?: { get?: (k: string) => unknown } }).ioc?.get?.('@hypercomb.social/Store') as ResourceStore | undefined

/** A word is said with its slash, which is exact: no reading, no ambiguity. */
export const stepOf = (behaviourId: string): Step => {
  const word = wordOf(behaviourId)
  return word ? { say: `/${word}` } : { cmd: behaviourId }
}

export const commandOf = (steps: readonly Step[]): string | null => {
  const only = steps.length === 1 ? steps[0] : undefined
  if (!only) return null
  if ('cmd' in only) return only.cmd
  const bare = BARE_WORD.exec(only.say)
  return bare ? wordCmd(bare[1]!) : null
}

export const stepsOfScript = (text: string): readonly Step[] =>
  text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(say => ({ say }))

const isStep = (value: unknown): value is Step => {
  const step = (value ?? {}) as { say?: unknown; cmd?: unknown }
  return typeof step.say === 'string' || typeof step.cmd === 'string'
}

export const parseSteps = (text: string): readonly Step[] | null => {
  try {
    const record = JSON.parse(text) as { kind?: unknown; steps?: unknown }
    return record.kind === 'lineup' && Array.isArray(record.steps) ? record.steps.filter(isStep) : null
  } catch { return null }
}

export const keepLineup = async (steps: readonly Step[]): Promise<string | null> => {
  const bytes = JSON.stringify({ kind: 'lineup', steps })
  return await store()?.putResource?.(new Blob([bytes], { type: 'application/json' })) ?? null
}

export const readLineup = async (sig: string): Promise<readonly Step[] | null> => {
  const blob = await store()?.getResource?.(sig)
  return blob ? parseSteps(await blob.text()) : null
}

/** One line said, answered when its behaviour has finished.
 *
 *  WITH NO COMMAND LINE THE LINE STILL RUNS. This used to refuse with "the
 *  command line is not here", and on a page with no Angular that is every line
 *  a lineup says — so a bare word bound to a key ran (the desk hands those
 *  straight to the executor) and the same word with an argument did not. The
 *  stand-in is `runLineHere` (commands/utterance/say-here.ts), which judges the
 *  line exactly as the door judges it.
 *
 *  `here` is a SEAM for the spec; nothing else passes it. */
export const sayLine = (
  text: string,
  here: (line: string) => Promise<RemoteSubmitOutcome> = runLineHere,
): Promise<RemoteSubmitOutcome> => new Promise(answer => {
  const deadline = window.setTimeout(() => answer({ kind: 'unknown', reason: 'no answer in time' }), STEP_DEADLINE_MS)
  const settle = (outcome: RemoteSubmitOutcome): void => { window.clearTimeout(deadline); answer(outcome) }
  let heard = false
  EffectBus.emitTransient<RemoteSubmitRequest>(REMOTE_SUBMIT, { text, accept: () => { heard = true }, complete: settle })
  // NOBODY HEARD IT, SO IT RUNS HERE — and it cannot run twice: `accept` is
  // called synchronously by the listener, so `heard` is already exact when
  // `emitTransient` returns, and where a command line answered this branch is
  // never taken. No listener count, no registration order, no second executor.
  if (!heard) {
    void here(text).then(settle, (error: unknown) => settle({
      kind: 'unknown',
      reason: error instanceof Error ? error.message : String(error),
    }))
  }
})

export const fireCommand = (cmd: string): void => {
  EffectBus.emitTransient('keymap:invoke', { cmd, binding: null, event: null })
}

export interface RunPorts {
  say(text: string): Promise<RemoteSubmitOutcome>
  fire(cmd: string): void
  read(sig: string): Promise<readonly Step[] | null>
}

const refusal = (outcome: RemoteSubmitOutcome): string | null => {
  switch (outcome.kind) {
    case 'ran': {
      const failed = outcome.actions.find(action => !action.ok)
      // `||`, not `??`: an empty message IS no message, and the fallback that
      // names the command exists for exactly that. With `??` a step that failed
      // with `error: ''` answered '', which is falsy at the call site, so the
      // row walked on as though it had succeeded. Reachable on a page with no
      // Angular only since the line began running there at all — before, that
      // host could never answer 'ran'.
      return failed ? failed.error || failed.command : null
    }
    case 'ambiguous': return `"${outcome.word}" could be ${outcome.candidates.join(' or ')}`
    case 'refused': return outcome.reason
    // Not a failure: the line went down a path that cannot report back.
    case 'unknown': return null
  }
}

/** Every step in order. Null when the row finished, else where it stopped. */
export const runSteps = async (
  steps: readonly Step[],
  ports: RunPorts,
): Promise<{ step: string; reason: string } | null> => {
  for (const step of steps) {
    if ('say' in step) {
      const reason = refusal(await ports.say(step.say))
      if (reason) return { step: step.say, reason }
      continue
    }
    const sig = lineupOf(step.cmd)
    if (!sig) { ports.fire(step.cmd); continue }
    const inner = await ports.read(sig)
    if (!inner) return { step: step.cmd, reason: 'that lineup is not here' }
    const stopped = await runSteps(inner, ports)
    if (stopped) return stopped
  }
  return null
}

export const lineupPart: LineupPart = {
  stepOf,
  commandOf,
  stepsOfScript,
  keep: keepLineup,
  read: readLineup,
}
