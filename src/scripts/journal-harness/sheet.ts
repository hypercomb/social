// scripts/journal-harness/sheet.ts
//
// THE CONTACT SHEET OF TWO RUNS: before and after, side by side.
//
//   npx tsx scripts/journal-harness/sheet.ts before after
//
// Reads the two runs' reports and stills from `/.tmp/journal-harness/<label>/`
// and writes one sheet a fixture, with a page that lists them, to
// `/.tmp/journal-harness/sheets/before-vs-after/`. Any number of runs can be
// named; each is a column, in the order given. Starts no browser.
//
// Run from the monorepo root (src/).

import { writeComparison } from './report.js'

function main(): void {
  const labels = process.argv.slice(2).filter(arg => !arg.startsWith('--'))
  if (!labels.length) throw new Error('journal-harness: name the runs to set side by side, as in: sheet.ts before after')
  const { dir, sheets } = writeComparison(labels)
  for (const sheet of sheets) console.log(`sheet: ${sheet}`)
  console.log(`page:  ${dir.replace(/\\/g, '/')}/index.html`)
}

try { main() } catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
