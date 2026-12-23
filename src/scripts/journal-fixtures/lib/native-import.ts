// scripts/journal-fixtures/lib/native-import.ts
//
// Node's own `import()`, whatever runs this file. tsx and vitest each rewrite
// a written `import()` to their own loader, and vitest runs modules where a
// plain `new Function` has no import at all. The worker's bundle is plain
// JavaScript that must be loaded as it is, a fresh instance each time, so it
// is imported through the main context's default loader, asked for by name.

import { Script, constants } from 'node:vm'

export const nativeImport = new Script('(specifier) => import(specifier)', {
  filename: 'journal-fixtures-native-import.js',
  importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
}).runInThisContext() as (specifier: string) => Promise<unknown>
