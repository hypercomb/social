// scripts/journal-fixtures/seed-hive.ts
//
// Fill a FRESH browser profile's hive, on a running dev shell, with the
// fixture journal (fixture.ts): the journal tile, a child for each trait its
// view asks for, and a few entries.
//
//   npx tsx scripts/journal-fixtures/seed-hive.ts --dry-run                      the plan, no browser, nothing touched
//   npx tsx scripts/journal-fixtures/seed-hive.ts --origin http://localhost:4251 seed a fresh profile there
//   npx tsx scripts/journal-fixtures/seed-hive.ts --seat W1-07                   the same, at that seat's dev port
//   ... --twice      seed a fresh profile, seed it again (nothing may be said), then seed a
//                    second fresh profile, and compare the three readings
//   ... --profile <name>   name the profile folder (it must not exist yet)
//   ... --again            carry the plan out on a profile that exists (with --profile)
//   ... --as ben           the fixture participant the hive is (default ana: the relay's
//                          writer and a friend of the worker); --as none leaves the hive to
//                          make a key of its own, as a stranger's would
//   ... --headed           show the browser
//   ... --json             the report as JSON
//
// It starts no dev shell: one must be running at the origin. Start it the
// repo's way, on your seat's port (see README.md), and stop it yourself.
//
// The browser is Playwright's own Chromium with a profile folder of its own
// under <repo>/.tmp/W0-15/profiles/. It can reach the one origin given and
// nothing else (not even the paths that origin's server forwards onward:
// /anthropic, /claude-bridge-health), and the seeding refuses the never-used
// ports outright: 4250 is jwize's own hive.

import { writeFileSync } from 'node:fs'
import { readArgs, runMain } from './lib/args.js'
import { fixtureHive } from './fixture.js'
import { FIXTURE_KEY_NAMES, fixtureKeys, keyNamed } from './lib/keys.js'
import { scratch, scratchFile, shown } from './lib/paths.js'
import { loadPortTable, portsOfSeat, probePort } from './lib/ports.js'
import { describePlan, seedOrigin, seedPlan } from './lib/seed-plan.js'

const stamp = (): string => new Date().toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')

runMain(async () => {
  const args = readArgs()
  const table = loadPortTable()
  const seat = portsOfSeat(args.value('seat', 'W0-15')!, table)
  // Refused before anything else is done, the dry run included.
  const origin = seedOrigin(args.value('origin', `http://localhost:${seat.dev}`)!, table)
  const json = args.has('json')
  const say = (line: string): void => { if (!json) console.log(line) }
  // Which fixture participant the hive is: a name of the three, or none.
  const as = String(args.value('as', 'ana')).trim().toLowerCase()
  if (as !== 'none' && !(FIXTURE_KEY_NAMES as readonly string[]).includes(as)) {
    throw new Error(`--as takes one of ${FIXTURE_KEY_NAMES.join(', ')} or none; got "${as}"`)
  }

  if (args.has('dry-run')) {
    const hive = fixtureHive()
    const steps = seedPlan(hive)
    if (json) { console.log(JSON.stringify({ dryRun: true, origin: origin.origin, as, hive, steps }, null, 2)); return 0 }
    say(`DRY RUN: no browser is started and nothing is touched.`)
    say(`Would seed a fresh profile at ${origin.origin} with the fixture journal:`)
    say(`  the hive is ${as === 'none' ? 'a participant of its own making (no fixture key)' : `the fixture participant ${as}, by its key, set before the shell first runs`}`)
    say(`  the journal tile /${hive.journal}, ${hive.traits.length} trait children, ${hive.entries.length} entries`)
    say(`  traits: ${hive.traits.join(', ')}   (today's list; a running hive is asked for its own once the tile is marked,`)
    say(`          waking the view first if it sleeps until entered: the loader's own wake, else /${hive.view} and /${hive.view} off)`)
    say('')
    for (const line of describePlan(steps)) say(line)
    say('')
    say(`${steps.filter(step => step.kind === 'say').length} lines said at the command line, ${steps.filter(step => step.kind === 'words').length} pages of words kept.`)
    say('A step whose end state is already there is skipped, so a second run on the same profile says nothing.')
    return 0
  }

  // Something has to be listening there. This is a probe of the seat's own port, nothing more.
  const state = await probePort(origin.port, table)
  if (state.state !== 'busy') {
    throw new Error(`nothing is listening on ${origin.origin}. Start a dev shell there first (README.md, "The dev shell"); this command never starts one.`)
  }

  // Loaded here, never for the dry run: the plan needs no browser.
  const { profileExists, seedHive } = await import('./lib/seed-run.js')
  const hiveKey = as === 'none' ? undefined : keyNamed(fixtureKeys().keys, as)
  const hiveKeySecret = hiveKey?.secret
  const log = json ? undefined : say
  const profileOf = (name: string): string => scratch('profiles', name)
  // The public key only: a secret is never printed or reported.
  const report: Record<string, unknown> = { origin: origin.origin, at: new Date().toISOString(), as, pubkey: hiveKey?.pubkey ?? null }
  say(`the hive is ${hiveKey ? `the fixture participant ${as} (${hiveKey.pubkey})` : 'a participant of its own making'}`)
  let ok = true

  const one = async (label: string, name: string, mustBeFresh: boolean) => {
    const dir = profileOf(name)
    if (mustBeFresh && profileExists(dir)) throw new Error(`the profile ${shown(dir)} exists already. Name another, or say --again to carry the plan out on it.`)
    say(`${label}: profile ${shown(dir)}`)
    const result = await seedHive({ origin, profileDir: dir, headed: args.has('headed'), hiveKeySecret, log })
    const looked = result.steps.filter(step => step.outcome === 'looked').length
    say(`  ${result.ok ? 'ok' : 'NOT OK'}: ${result.acts} change(s) made, ${result.walks} walk(s) taken, ${result.steps.length - result.acts - result.walks - looked} step(s) already there${looked ? `, ${looked} line(s) said to enter and leave the view (no change)` : ''}; traits from ${result.traitsFrom} (the view was ${result.viewWas}); fingerprint ${result.fingerprint.slice(0, 16)} (after a reload ${result.fingerprintAfterReload.slice(0, 16)})`)
    for (const problem of result.problems) say(`  PROBLEM ${problem}`)
    for (const note of result.notes) say(`  note ${note}`)
    say(`  the browser asked for ${result.refused.length} other origin(s), each refused on this machine${result.refused.length ? `: ${result.refused.map(one => one.target).join(', ')}` : ''}`)
    ok &&= result.ok
    return result
  }

  if (args.has('twice')) {
    const base = args.value('profile') ?? `seed-${seat.ordinal}-${stamp()}`
    const first = await one('first seeding, a fresh profile', `${base}-a`, true)
    const again = await one('the same profile again', `${base}-a`, false)
    const second = await one('second seeding, another fresh profile', `${base}-b`, true)
    const quiet = again.acts === 0 && again.walks === 0
    const sameAgain = again.fingerprint === first.fingerprint
    const sameSecond = second.fingerprint === first.fingerprint
    say(`twice: seeding the seeded profile again ${quiet ? 'said nothing' : `made ${again.acts} change(s) and took ${again.walks} walk(s): NOT clean`} and read ${sameAgain ? 'the same' : 'DIFFERENTLY'}; the second fresh profile read ${sameSecond ? 'the same' : 'DIFFERENTLY'}.`)
    ok &&= quiet && sameAgain && sameSecond
    Object.assign(report, { first, again, second, twice: { quiet, sameAgain, sameSecond } })
  } else {
    const named = args.value('profile')
    const name = named ?? `seed-${seat.ordinal}-${stamp()}`
    const result = await one(args.has('again') ? 'carrying the plan out on an existing profile' : 'seeding a fresh profile', name, !args.has('again'))
    Object.assign(report, { result })
  }

  report['ok'] = ok
  const file = scratchFile('reports', `seed-hive-${seat.ordinal}.json`)
  writeFileSync(file, JSON.stringify(report, null, 2) + '\n')
  if (json) console.log(JSON.stringify(report, null, 2))
  else say(`${ok ? 'SEEDED' : 'NOT SEEDED CLEANLY'}. Report: ${shown(file)}`)
  return ok ? 0 : 1
})
