// scripts/journal-fixtures/keys.ts
//
// The three fixture keys: make them (once) and show who they are.
//
//   npx tsx scripts/journal-fixtures/keys.ts            make if missing, show the public keys
//   npx tsx scripts/journal-fixtures/keys.ts --renew    throw the old ones away and make three new
//   ... --json                                          names, roles and public keys as JSON
//
// The secrets stay in <repo>/.tmp/W0-15/keys.json (ignored) and are never printed.

import { readArgs, runMain } from './lib/args.js'
import { fixtureKeys } from './lib/keys.js'
import { shown } from './lib/paths.js'

runMain(async () => {
  const args = readArgs()
  const { keys, file, made } = fixtureKeys({ renew: args.has('renew') })
  const open = keys.map(key => ({ name: key.name, pubkey: key.pubkey, role: key.role }))
  if (args.has('json')) {
    console.log(JSON.stringify({ file: shown(file), made, keys: open }, null, 2))
    return 0
  }
  console.log(`${made ? 'Made' : 'Read'} three fixture keys ${made ? 'in' : 'from'} ${shown(file)} (secrets are not shown).`)
  for (const key of open) console.log(`  ${key.name.padEnd(5)} ${key.pubkey}  ${key.role}`)
  return 0
})
