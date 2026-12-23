// scripts/journal-post-harness/page-entry.ts
//
// THE PHONE POST PAGE, STANDING ALONE. The journal's post bee, unchanged, on a
// page with no shell: the shim gives it the IoC map and the visitor mark, the
// bee registers itself as it does in the hive, and the page announces the
// room's code the way the shell does (`entries:code`), taken from the page's
// own `#hc-code` script, never from the address bar. Everything the bee asks
// of a host it asks of this page's own origin, which is the stub host
// (stub-host.ts).

import './shim.js'
import { EffectBus, type PostCode } from '@hypercomb/core'
import '../../hypercomb-essentials/src/revolucionstyle.com/journal/post/journal-post.drone.js'

type Bee = { pulse(grammar: string): Promise<unknown> }

void (async () => {
  const code = JSON.parse(document.getElementById('hc-code')?.textContent ?? 'null') as PostCode | null
  const bee = window.ioc.get<Bee>('@revolucionstyle.com/JournalPostDrone')
  if (!bee || !code) throw new Error('journal-post-harness: no bee, or no code on the page')
  await bee.pulse('')
  EffectBus.emit('entries:code', code)
})()
