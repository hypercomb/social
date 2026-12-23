// scripts/journal-fixtures/lib/args.ts
//
// The one small argument reader every fixture command uses:
//   --name value   --name=value   --flag

export interface Args {
  /** The value of `--name`, or the fallback. A bare `--name` reads as 'true'. */
  value(name: string, fallback?: string): string | undefined
  /** Was `--name` given at all? */
  has(name: string): boolean
  /** Arguments that are not options or their values. */
  readonly rest: readonly string[]
}

/** Options that never take a value, so `--json start` keeps `start` as an argument. */
const FLAGS = new Set(['json', 'table', 'renew', 'keep', 'verbose', 'background', 'dry-run', 'headed', 'twice', 'again', 'help'])

export function readArgs(argv: readonly string[] = process.argv.slice(2)): Args {
  const values = new Map<string, string>()
  const rest: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? ''
    if (!arg.startsWith('--')) { rest.push(arg); continue }
    const eq = arg.indexOf('=')
    if (eq > 0) { values.set(arg.slice(2, eq), arg.slice(eq + 1)); continue }
    const name = arg.slice(2)
    const next = argv[i + 1]
    if (!FLAGS.has(name) && next !== undefined && !next.startsWith('--')) { values.set(name, next); i++ }
    else values.set(name, 'true')
  }
  return {
    value: (name, fallback) => values.get(name) ?? fallback,
    has: name => values.has(name),
    rest,
  }
}

/** Run a command's main, print a thrown error as one line, and set the exit code. */
export function runMain(main: () => Promise<number | void>): void {
  main().then(
    code => { process.exitCode = typeof code === 'number' ? code : 0 },
    error => {
      console.error(String((error as Error)?.message ?? error))
      process.exitCode = 1
    },
  )
}
