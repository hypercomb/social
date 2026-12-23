# journal-post-harness

The proof harness for the journal's phone post page (W1-09:
`hypercomb-essentials/src/revolucionstyle.com/journal/post/`). Two proofs, both
on loopback only, nothing installed, nothing written outside `<repo>/.tmp/W1-09/`.

## Builder stills at 375x812 against a stub host

```bash
# from src/
npx tsx scripts/journal-post-harness/stills.ts
```

- `bundle-post.ts` bundles `page-entry.ts` (the post bee, unchanged, on a page
  with no shell) for the browser, and `room-seed.ts` for Node. Both take
  `@hypercomb/core` from this checkout's source.
- `stub-host.ts` serves the page on `127.0.0.1:4274`, which is seat W1-09's dev
  port in `scripts/journal-fixtures/ports.json`. It serves the opening record and
  the journal's form, answers the listing with `200` and `X-Entries-State: open`,
  and answers a PUT of a real member of the pool with `201`. Two posts from
  other phones are already in the room.
- `stills.ts` opens the stub in a fresh Playwright Chromium (no profile; any
  request off loopback is refused and reported) and walks the page like a phone:
  empty, parts added, near the cap, over the cap, posted, then the room read back.
  Stills and `stills.json` go to `<repo>/.tmp/W1-09/stills/`.

These are page screenshots of DOM, not judged stills: the page is not a stage.

## Integration against the real worker

```bash
# from src/
npx vitest run scripts/journal-post-harness/post-worker.integration.spec.ts
```

This runs `hypercomb-relay/blossom-worker/worker.js` through the journal
fixtures (`scripts/journal-fixtures/lib/worker-host.ts`), using their
`@noble/curves` adapter, on a port the system gives it. A leader opens the
journal for posts with the hive's own flow. The page posts a smoke in words, a
second phone posts the same cigar spelled another way, and the page reads the
room back. The leader then closes the room, and the host's refusal is shown in
the page's own words.

## Typecheck

```bash
npx tsc -p scripts/journal-post-harness/tsconfig.json --noEmit
```
