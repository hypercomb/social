// scripts/journal-fixtures/check-ports.ts
//
// Is the port table sound, and are its ports free right now?
//
//   npx tsx scripts/journal-fixtures/check-ports.ts               every seat
//   npx tsx scripts/journal-fixtures/check-ports.ts --seat W0-15  one seat (an id or an ordinal)
//   npx tsx scripts/journal-fixtures/check-ports.ts --table       the table only, nothing is probed
//   ... --json                                                    the answer as JSON
//
// Exit 0: the table is sound and every port asked about is free.
// Exit 1: the table is unsound, or a port is busy. Each is named.
//
// The never-used ports (4250, 7777, 4297 and whatever else ports.json lists
// under `never`) are listed and never touched.
//
// The table is sound only when no seat sits on a port one of the repo's own
// package.json scripts binds (hypercomb-web start:4260, the shim's 4270, the
// docs' 4290, ...), unless it is that seat's own dev shell or ports.json keeps
// the port for that seat under `scriptPorts`.

import { readArgs, runMain } from './lib/args.js'
import { PORT_ROLES, allSeats, checkSeat, loadPortTable, portsOfSeat, scriptPortProblems, tableProblems, type SeatCheck } from './lib/ports.js'

runMain(async () => {
  const args = readArgs()
  const table = loadPortTable()
  const problems = [...tableProblems(table), ...scriptPortProblems(table)]
  const tableOnly = args.has('table')
  const asked = args.value('seat')
  const seats = tableOnly ? [] : asked ? [portsOfSeat(asked, table)] : allSeats(table)

  const checks: SeatCheck[] = []
  // Eight at a time: quick, and no port is probed twice.
  for (let at = 0; at < seats.length; at += 8) {
    checks.push(...await Promise.all(seats.slice(at, at + 8).map(seat => checkSeat(seat, table))))
  }
  const busy = checks.flatMap(check => PORT_ROLES
    .filter(role => check.states[role].state !== 'free')
    .map(role => ({ seat: check.seat.seat, ordinal: check.seat.ordinal, role, ...check.states[role] })))

  if (args.has('json')) {
    console.log(JSON.stringify({ sound: problems.length === 0, problems, never: table.never, scriptPorts: table.scriptPorts ?? [], holes: table.holes, checked: checks.length, busy,
      seats: checks.map(check => ({ ...check.seat, free: PORT_ROLES.every(role => check.states[role].state === 'free') })) }, null, 2))
    return problems.length || busy.length ? 1 : 0
  }

  const ordinals = Object.values(table.seats)
  const highest = Math.max(...ordinals)
  console.log(`ports.json: ${ordinals.length} seats, ordinals 1 to ${highest}` + (table.holes.length ? `, holes at ${table.holes.join(', ')}` : ''))
  for (const role of PORT_ROLES) console.log(`  ${role.padEnd(6)} ${table.bases[role] + 1} to ${table.bases[role] + highest}`)
  for (const entry of table.never) console.log(`  never  ${entry.port}  (${entry.why}); not probed`)
  for (const kept of table.scriptPorts ?? []) console.log(`  kept   ${kept.port}  by ${kept.seat}, though ${kept.script} binds it: ${kept.why}`)
  if (problems.length) {
    console.log(`\nThe table is NOT sound:`)
    for (const problem of problems) console.log(`  - ${problem}`)
  } else console.log("The table is sound: one ordinal per seat, no port twice, no seat on a never-used port, none on a port the repo's scripts bind but the one kept.")

  if (tableOnly) return problems.length ? 1 : 0

  if (asked) {
    const check = checks[0]!
    console.log(`\nSeat ${check.seat.seat} (ordinal ${check.seat.ordinal}):`)
    for (const role of PORT_ROLES) {
      const state = check.states[role]
      console.log(`  ${role.padEnd(6)} ${String(check.seat[role]).padEnd(5)} ${state.state}${state.state === 'free' ? '' : `: ${state.why}`}`)
    }
    for (const kept of (table.scriptPorts ?? []).filter(one => one.seat === check.seat.seat)) {
      console.log(`  CAUTION ${kept.port} is also bound by ${kept.script}: never run that beside this seat.`)
    }
  } else {
    console.log(`\nProbed ${checks.length * PORT_ROLES.length} ports on loopback (127.0.0.1 and ::1).`)
    if (!busy.length) console.log('Every port in the table is free.')
    else {
      console.log(`${busy.length} port(s) are NOT free:`)
      for (const hit of busy) console.log(`  - ${hit.port} (${hit.role} of ${hit.seat}, ordinal ${hit.ordinal}): ${'why' in hit ? hit.why : ''}`)
    }
  }
  return problems.length || busy.length ? 1 : 0
})
