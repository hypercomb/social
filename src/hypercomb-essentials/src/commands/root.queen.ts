// commands/root.queen.ts

import { QueenBee } from '@hypercomb/core'

/** One word a root may be named by: a package name, `previous`, or a signature. */
const ROOT_WORD = /^(?:[a-z][a-z0-9-]{0,39}|[a-f0-9]{64})$/

/** The address that asks for the root screen, with an optional root to take — pure. */
export const rootAddress = (href: string, args: string): string => {
  const url = new URL(href)
  const word = args.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  url.searchParams.set('root', ROOT_WORD.test(word) ? word : '')
  return url.pathname + url.search + url.hash
}

/**
 * /root — the way back to the package root screen, from inside any package.
 *
 * jwize, 2026-12-04: "also make sure the way back is clear" · "should be a
 * command line option and url address option". The command line and the
 * address are ONE way: this word goes to `?root`, which the shell reads before
 * any package code runs (runtime root-screen.ts). So `root` opens the screen —
 * the host's built-in `mobile` and `desktop` head it, under "The way back" —
 * and `root mobile`, `root desktop`, `root previous` or `root <sig>` take that
 * root at once, exactly as `?root=<word>` does. Nothing is decided here: the
 * screen's doors decide what may be taken, and a refusal lands on the screen.
 */
export class RootQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'root'
  override description = 'Go back to the package root screen: mobile, desktop, or any root'
  override descriptionKey = 'slash.root'
  override examples = [
    { input: '/root', result: 'The page restarts onto the root screen, with mobile and desktop at the top' },
    { input: 'root mobile', result: 'Opens the host’s own mobile view: its community page, no package' },
    { input: 'root desktop', result: 'Takes the desktop package and restarts onto it' },
  ]
  // EVERYTHING AFTER `root` IS ROOT'S (jwize, 2026-12-06: "fix the root mobile
  // two-word thing"). `mobile` and `desktop` are words of their own, so a bare
  // `root mobile` read as a sentence ran two words, `root` and then `mobile`.
  // Keeping the rest of the line hands `mobile` to root as the root to take,
  // with or without the slash, exactly as `?root=mobile` does.
  override rawArgs = true

  protected execute(args: string): void {
    location.assign(rootAddress(location.href, args))
  }
}

const _root = new RootQueenBee()
window.ioc.register('@diamondcoreprocessor.com/RootQueenBee', _root)
