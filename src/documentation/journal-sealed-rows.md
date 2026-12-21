# Rows sealed to named keys

**Status, 2026-12-11: DESIGN ONLY (W2-30 of `cigar-journal-master-plan.md`). Nothing here is built, and no code
changed with this page.** It was written against the working tree of `journal/integration` at `5892d5fe5`, and
revised once after review (round 1: where the seal state lives, padding inside the seal, how a reader confirms the
sender, what a reader's wall does on an edit, the real costs). Every fact it rests on is cited in section 15. Where
the plan and the code disagreed, I followed the code.

The plan puts the request this way: *"posting to our own public (or secured by private key or whatnot)"*. Its answer
is three reaches now (only me, a room circle, published), with sealing to named keys designed and not built (D-30).
This page is that design. It covers what a sealed row is, who it protects against and who it does not, what a host
sees, how a reader with the key opens it, how it fits the pools and the CT4 row, and what it costs.

## 1. In one paragraph

A sealed row is **the same CT4 row the stamp would publish**, together with the entry, words, cigar record and
pictures it names. All of it is padded to size buckets and encrypted with the content cipher that is already built,
salted for this tile alone. The key index that opens it is sealed under a door secret, and the door secret is
wrapped with NIP-44 to each named key and to the writer's own. The envelope is one more atom, listed in the writer's
own signed index under a new table, `journal:sealed`, on the writer's own hosts. A reader reads that table writer by
writer, for the writers they have reason to expect, on the hosts they follow. A reader whose key has a wrap opens
the row in their own hive, checks every atom against the signature it was asked for, and sees it on their own wall
marked "sealed to you by" the sender. Everyone else, the host included, sees that the writer sealed something, its
size bucket, when, and to which keys. No one else can read it or confirm a guess about its words or its cigar by
hash; the most a length tells them is a bucket, and section 4.2 says exactly when a bucket can still link (a
picture that is also public). A reader keeps whatever they open, so taking a row back governs only later versions.
The writer's seal state (the salt, the door secret, the current envelope) is kept on the writer's device only,
beside the hive's other device-local secrets, never in a pool, a layer or an upload.

## 2. What it rests on

Almost nothing here is new. The parts are built and held by specs; the journal only composes them.

| Need | Built part | Where |
|---|---|---|
| Encrypt an atom so that its signature names the ciphertext, salted so a guess cannot be confirmed, the same bytes always giving the same ciphertext under the same salt | `sealAtom(bytes, { secret })`, `openAtom` | `CORE/core/content-cipher.ts` |
| One secret opens one atom, the key index | `sealToSecret`, `openWithSecret` | `CORE/core/content-cipher.ts` |
| Walk a row's closure, seal it atom by atom with a salt, and open each atom checked against its plain signature | `collectClosure`, `sealClosure(…, { salt })`, `sealKeyIndex`, `openKeyIndex`, `openFromIndex` (key index v1; v2 is B2) | `ESS/sharing/sealed-closure.ts` |
| Wrap the door secret to named keys, the writer always among them | `sealEnvelope`, `openEnvelope`, `parseEnvelope`, `envelopeBytes` (reusing wraps is B2b) | `ESS/sharing/sealed-envelope.ts` |
| NIP-44 from the signer, passed through to an extension or done with this device's key | `nip44Encrypt`, `nip44Decrypt` | `ESS/sharing/nostr-signer.ts` |
| A list a writer leaves under their own signed index, paged past 64, read key by key from a host | `publishOfferedPool`, `readOfferedPool` with `OfferedReadIo.keysOf` / `offerersOf`, `offeredRootKey` | `ESS/pools/offered-pool.ts` |
| Keep a secret on this device only, write it through the one sanctioned raw write, and refuse a pool document that carries it | `EntryNonceStore`, `writeRaw`, `carriedBy` (the pattern the seal store copies, B1b) | `CORE/core/llm-keys.ts` |
| The row, the entry and its salt, the unsalted cigar record | CT4, CT3, CT5 | `REV/journal/entry/journal-row.ts`, `journal-document.ts`, `REV/cigar/cigar-record.ts` |
| Names for keys: NIP-05 at a host first, then a profile, then a short npub | the Names section | `DOC/sealed-audiences.md` |

**One built path is not reused, though it is the closest:** `publishSealed` / `publishPrivate` and the index's
`sealed` field. Section 11 explains why.

## 3. The shape

### 3.1 What is sealed

The plaintext is exactly what the room circle sends (W2-21): the row (`journalRowOfTile`, the row Publish would
offer, so one smoke has one row signature whatever its reach), followed by its closure. The closure is the entry
document, the words, the cigar record, a kept setting record and each picture, limited to what this device holds.
CT3, CT4 and CT5 do not change by a byte. The seal wraps them; it does not reshape them.

### 3.2 How it is sealed

```
record    = the tile's seal record on this device (section 7)     { salt, thread, door secret, current envelope };
                                                                    salt and thread drawn on the first seal
closure   = collectClosure(rowSig, getBytes)                     row → entry → words, cigar, setting, photos
sealed    = sealClosure(closure, rowSig,                         v2 (B2): per atom, CHECK the plain bytes against
              { salt, pad: true, thread })                         their signature, THEN pad, THEN seal (below)
keyIndex  = { v: 2, head: rowSig, thread,                        n = the atom's true length before padding
              atoms: { <plain sig>: { c, k, n } } }
secret    = record.door ?? newDoorSecret()                       kept across edits; new only when a reader is removed
door      = sealKeyIndex(keyIndex, secret)                       v2: the JSON padded with trailing spaces (below)
envelope  = sealEnvelope({ door, secret, publisher, members,     { seal: 1, door, from, seals: { <key>: <NIP-44> } };
              kept: <seals of record.envelope> })                  wraps already made for this secret are reused,
                                                                   only new members are encrypted (B2b)
```

**Padding happens inside `sealClosure`, after the signature check.** The built `sealClosure` refuses any atom whose
bytes do not hash to its signature (`sealed-closure.ts:72`), so a map of already-padded atoms keyed by their plain
signatures would never seal. Version 2 does this per atom, in this order:

1. Check `signBytes(plain) === sig`, and refuse the whole closure otherwise, exactly as v1 does.
2. Pad **deterministically**: append zero bytes up to a target length that depends only on the plain length. Under
   64 KB the target is the next power of two, at least 512 bytes. From 64 KB up (pictures, in practice) it is the
   Padmé length: the length with its low bits rounded up so that it keeps only about `log2(log2 n)` significant
   bits, which costs at most about 12 percent (S-3).
3. Record `n`, the plain length, in the key index.
4. `sealAtom(padded, { secret: salt })`.

Determinism is load-bearing. `sealAtom` derives its key and nonce from the plaintext and the salt, so the same
padded bytes under the same salt always seal to the same ciphertext signature. That is what lets an edit upload
only the atoms that changed (section 7). Random padding would give an unchanged atom a new ciphertext on every
seal.

**The key index is padded the same way, and still parses.** `sealKeyIndex` v2 spells the key index as JSON and
appends ASCII spaces (0x20) up to the next power of two, at least 512 bytes, before `sealToSecret`. `JSON.parse`
ignores trailing whitespace, so `openKeyIndex` needs no trimming. It does need to accept `v: 2`: today it refuses
anything but `v: 1` (`sealed-closure.ts:95`). Zero bytes would have broken the parse, which is why the key index
is padded with spaces and the atoms with zeros. `sealToSecret` is deterministic in its secret and plaintext as well,
so an unchanged key index under an unchanged secret is an unchanged door.

**The salt** is the content cipher's own `secret` option, which the cipher's header names as the cure for the
confirmation oracle. A row's ciphertext is therefore unrelated to every other copy of the same bytes, including the
writer's own other entries. **The thread** is 16 random bytes as 32 hex (never 64: a 64-hex string is a signature to
every reader that follows them), drawn once per tile. It sits inside the door, so only members see it. It names no
tile and no route; it only lets a reader recognise the next version of the same entry (section 6, step 7). The
entry document's own salt cannot do this job: the journal store draws a fresh one for every document written
(`journal-store.ts:592`), so it changes on every edit.

### 3.3 Where it goes

```
upload    sealed atoms, then the door, then the envelope           parts before the head that names them (T1)
list      journal:sealed on the writer's own root domain           publishOfferedPool('journal:sealed', envelopes)
index     pool:journal:sealed → the list's newest page              one key in the writer's signed index
```

There is one envelope per tile. Sealing the same tile again replaces that tile's envelope in the list and keeps the
others. The list is a set of envelope signatures with no names or routes, so it says nothing about which tile an
envelope belongs to. The writer's device knows which envelope is the tile's from the tile's seal record (section
7), which is state with its own home, never a cache. The list itself is read back from the writer's own signed index
(the offered pool's `current`), and one member is swapped.

## 4. Threat model

### 4.1 Who it protects against

| Who | What they can do | What they cannot do |
|---|---|---|
| **A stranger** who reads the writer's host (anyone, since `GET /<sig>` is an open read) | See that the writer has sealed rows, how many, when the list changed, each envelope's audience keys (section 5), and each atom's size bucket | Read any atom. Confirm a guess about the cigar, the words or the entry by hash: everything is salted. Link two sealed entries of the same cigar by ciphertext: each tile has its own salt. Tell which cigar record was sealed by its size: every record falls in one bucket. (A picture that is also public is the exception, in 4.2) |
| **The host operator** | All of the above, plus who uploaded each blob (the worker stamps `owner` on every object), upload times and addresses, and which addresses fetched which door and atoms (only someone who opened fetches past the envelope). It can withhold bytes or the index | Read, forge or swap anything. The index is signed, the list and envelope are checked against their signatures, the door and atoms are AES-GCM authenticated, and every plain atom is checked against its plain signature |
| **Another publisher** who copies a writer's envelope signature into their own list (no bytes needed: the member is fetched from the same host) | Nothing a reader will believe, and nothing that hides the writer's own listing | Take credit for it, or suppress it. A reader reads each expected writer's own list on its own and accepts an envelope only from the list of the key that is its `from` (section 6, steps 1 and 2). The offered pool's union credits a member to one key per host, ledger keys first, so a reader that took the union's credit and then refused a mismatch would let anyone ranked above the writer hide the row; reading per key closes that |
| **A reader who is later removed** | Keep and pass on everything they already opened | Open a version sealed after their removal. It has a new door secret, and changed atoms have keys they were never given |

### 4.2 What it does not protect against (this is inherent, not a gap)

- **A named reader passing it on.** Whoever opens a row can copy the words, or hand over the door secret. There is
  no rights management and there never will be (the content cipher says this of every seal).
- **A named reader re-sealing your row as theirs.** A member holds the door secret and every atom key. They can
  make an envelope of their own (`from` = them) over the same door, or a new key index over the same atoms, list
  it, and seal it to others, who then see the card as sent by them. The CT4 row names no author, so nothing in the
  plaintext contradicts it. Binding the author (the writer's signature over the head inside the key index) would
  not stop it: the member can make a new key index and sign it themselves, exactly as anyone can re-offer a
  published row as their own. So the card says **"sealed to you by"** the sender, never "written by". This is S-11.
- **Proof of authorship.** A reader who hands over the door secret lets anyone verify the whole chain: your signed
  index, the list, the envelope, the door, the key index, the atoms. So a sealed row is **not deniable**: a reader
  can prove you sent it. The card says so (section 10).
- **Lengths, for a picture that is also public.** Padding turns a length into a bucket; it does not erase it. A
  picture that is also posted in the open (a cover on a published row, a photo the guesser already holds) seals
  into exactly the bucket its plain size predicts, so its sealed size is consistent with the guess. One bucket
  matches many pictures, but several such pictures in one row, taken together, can link a sealed row to a public
  one. A row with no picture shared elsewhere is not linked this way, and small atoms (row, entry, words, cigar
  record, setting) all fall in buckets every row shares. The reach card says so.
- **A stolen key.** NIP-44 has no forward secrecy. Whoever takes a named reader's key later opens every row ever
  sealed to it. Whoever takes the writer's key opens every row the writer sealed, because the writer is always a
  member. Whoever takes the writer's device also takes its seal records (section 7): salts and door secrets, which
  open no more than the writer's key already does.
- **Removing something already read.** The host deletes nothing (H4), and readers keep what they opened.
- **The audience being seen** under the default. Section 5 shows exactly what is visible, and section 12 gives the
  shape that hides it and what that costs.
- **Traffic analysis.** A host that logs fetches can tell which addresses opened which envelopes, by who fetched the
  door. Reading every door in the list hides this cheaply. It is an option, not the default (S-10).

### 4.3 Why the padding

The salt closes the hash oracle but not the length oracle. AES-GCM ciphertext is exactly plaintext plus 33 bytes
(`SEAL_OVERHEAD_BYTES`). Canonical cigar records differ in length, and the catalog is short, so a stranger holding
the catalog could narrow which cigar you sealed from its size alone. Padding small atoms, and the key index, to a
power of two with a 512-byte floor removes that: every cigar record, every row and nearly every entry document fall
in the same one or two buckets. Pictures are padded too, to the Padmé length, because an unpadded picture is
exactly its plain size plus 33 bytes, and a published copy of the same picture would link the two rows by length
alone. Padmé costs at most about 12 percent of a picture's bytes and leaves the coarse bucket described in 4.2.
That residue is stated, not hidden.

## 5. What a host sees

| Item | What it shows | To whom |
|---|---|---|
| The writer's signed index | The key `pool:journal:sealed` and the signature of the list's newest page. The index's time shows when it last changed | Anyone |
| The list pages | Envelope signatures, newest first, and how many (at most 64 per page, 8 pages, so 512 per writer per host) | Anyone |
| Each envelope (labelled, the default) | `from` (the writer), the `door` signature, and **one key per member: the writer and each named reader**. The number of members | Anyone |
| The door | A ciphertext of the padded key index. Its size bucket hints at how many atoms there are (roughly the number of pictures plus four) | Anyone |
| Each sealed atom | A ciphertext in a size bucket: a power of two for small atoms, a Padmé length for a picture. The salted flag in the header | Anyone holding the signature (it is named only inside the door) |
| Worker metadata | The uploader's key on every object (`owner`), sizes, upload times, uploader addresses, and fetch logs | The operator |
| What it never sees | The row, the entry, the words, the cigar, the pictures, the route, the tile's name, the thread, the door secret, any atom key, any plain signature | No one without a wrap |

It cannot see the route because the list names no tile. Plain signatures exist only inside the door, so a published
copy of the same row cannot be matched to a sealed one by signature; by size, see 4.2.

**A host-wide read cap, and why the reader does not use the plain union.** `readOfferedPool` takes at most
`OFFERED_HOST_MAX_MEMBERS` = 512 members from one host **in total, across every key it reads there**, ledger keys
first. On a host where many people seal, a reader who gathered the whole table would silently miss envelopes,
including ones sealed to them, with no error. Section 6 therefore reads per expected writer, which gives each writer
the full 512 of their own list.

## 6. How a reader with the key opens it

1. **Gather, writer by writer.** For each host the reader follows (the same set the wall reads), take the keys the
   reader has reason to expect, in this order, at most `OFFERED_KEYS_MAX` (32) per host: keys the reader has opened
   a sealed row from before, keys the reader has sealed to, the circle's writers, the wall's writers, then the
   host's ledger keys. For each key, call `readOfferedPool(host, 'journal:sealed', { io })` with an `io` whose
   `keysOf` answers that one key and whose `offerersOf` answers none, so the read reaches exactly that key's own
   signed index and pages, and every member it returns is credited to that key without ambiguity. The member bound,
   the 256 KB member cap and the deadlines are the offered pool's own. A writer the reader does not expect is not
   found; the scale path (a per-reader address, or a notification) is future work under S-6.
2. **Check the sender.** Parse each envelope with `parseEnvelope`. Accept it only when `from` equals the key whose
   own list was just read. An envelope found in someone else's list is ignored there; it neither hides nor replaces
   the writer's own listing, which is read separately.
3. **Find their own wrap.** Look for `seals[<my key>]`, for each key this hive holds (an extension key and a device
   key are both tried). With the labelled envelope this is a lookup, not a decrypt, so no record of "not mine" is
   kept: the next read looks again, at the cost of fetching the envelope once more (about 1 KB). Envelopes sealed to
   the reader are kept as ordinary resources under their signature; the rest are not kept. If measuring B4 shows
   the refetch matters, the only allowed cache is a derived record minted in the optimize phase, keyed by both the
   envelope signature and the reader key, and never load-bearing.
4. **Unwrap.** Call `nip44Decrypt(from, seal)` through the signer. That is one call, and with an extension perhaps
   one prompt, per envelope sealed to them, ever (an opened envelope's door secret is not asked for again while its
   atoms are kept).
5. **Open the door.** Fetch the door, check its signature, `openKeyIndex`, and refuse anything that is not a key
   index (v1 or v2).
6. **Open the atoms.** `openFromIndex` for the head (the row) and each atom it names. Each ciphertext is checked
   against `c`, opened with `k`, **trimmed to `n`** (refused when `n` is larger than what opened, or when a v2 entry
   lacks it), and checked against the plain signature it was asked by. Then the journal's own strict readers run:
   `parseJournalRow`, `parseJournalDocument`, `parseCigarRecord`. A refusal anywhere means no card, never a mended
   one.
7. **Show it, and keep it current.** The row becomes a wall card (`WallCard`) with a `sealed` field (the sender,
   the host, the envelope signature, the thread). It is shown on the reader's own wall, marked "sealed to you by"
   the sender, and grouped by cigar like any card. The opened atoms are kept in the reader's own store under their
   plain signatures, as the sealed adopter keeps them, so the card opens offline. Ciphertext is never kept, and
   plaintext is never written under a ciphertext's signature. **The reader's rule:**
   - **One card per sender and thread.** An edit makes a new row signature and a new envelope with the same thread,
     so the new version replaces the old card in place; it never stands beside it. A key index v1 (no thread) is
     its own card.
   - **A card shows only while its envelope is in the sender's current list.** When a host's read of the sender's
     list went through (every page read, nothing failed) and no such host names the envelope any more, the card
     leaves the wall: the writer took it back, or replaced it. A host that did not answer changes nothing, so a
     network failure never removes a card. The kept atoms may stay in the reader's store (they could be kept
     anyway, section 4.2); only the card goes.

A reader with no signer, or no wrap, sees nothing: no card and no "locked" placeholder. A row that is not yours
should not leave a hole on your wall.

**The reader never re-offers it.** An opened row is on no tile of the reader's, so no pool contribution can name it.
It is not counted in any public join ("others who smoked this"), any need-list or any pheromone deposit. The match
engine may use it, because the match engine's results stay local.

## 7. Changing, taking back, removing someone

N is the number of members, the writer included. "List and index" is: the list re-paged with one member swapped
(the page holding it and every newer page; one page while the list fits in 64) and one signed index write (one
`stamp`, so one signature, perhaps one extension prompt).

| Act | What happens | What it costs |
|---|---|---|
| **Seal a new entry** | Section 3 in full: a new seal record (salt, thread), a new door secret, the envelope added to the list | All of the row's atoms once; N `nip44Encrypt`; the door and the envelope; list and index |
| **Edit the entry** | A new entry document, so a new row signature and a new key index. It is sealed with **the same salt and the same door secret**, so every wrap of the old envelope is reused | Only the changed atoms: unchanged atoms seal to the same ciphertext (section 3.2), and the host answers `exists` for them at no cost on the meter (D-14). **No** `nip44Encrypt`; a new door and a new envelope; list and index |
| **Add a reader** | A new envelope over **the same door**: the same secret, the old wraps reused, one wrap added | One `nip44Encrypt`; one envelope (about 0.25 KB more per wrap); list and index |
| **Remove a reader** | A new door secret, a new door and a new envelope without them | N−1 `nip44Encrypt` (everyone left, the writer included); the door and the envelope; list and index. No atom is uploaded again: the removed reader could open them already and learns nothing new from them, and atoms changed later are under keys they never receive |
| **Take it back** | The tile's envelope leaves the list, and the seal record forgets it. Its bytes stay on the host (H4), unnamed. "Remove from my hosts" can delete the bytes this key alone uploaded | No `nip44Encrypt`; list and index |

Without the wrap reuse of B2b, the built `sealEnvelope` encrypts to every member on every call
(`sealed-envelope.ts:52-56`), so an edit or an added reader would cost N encryptions, and with an extension perhaps
N prompts. Wraps are reused only from the envelope the tile's own seal record names, which was made with the same
secret by construction; never from an envelope read off a host.

**The seal record, and where it lives.** Per sealed tile, this device keeps
`{ salt, thread, door secret, current envelope signature }`, keyed by the entry tile's molecule address
(`sign(name)`; an entry's name is never changed once given, `entry-name.ts`). The salt and the door secret are
secrets, so the record lives where the hive's other device-local secrets live: a fourth store in
`CORE/core/llm-keys.ts`, beside `EntryNonceStore`, written through that file's one `writeRaw` (so the frozen
storage-write count does not rise), and with a `carriedBy` that the pool write path asks, so a document that
carries a held salt or door secret is refused before the atom exists (B1b). It is never in the layer: a layer is
published with its tile, and a salt published there would reopen the oracle.

Places considered and refused:

- **The SecretStore** (`hypercomb-shared/core/secret-store.ts`). It holds one value, the room secret, and every
  `set` replaces it, writes the mesh zone and fires `change`, which tears down and resyncs the swarm. It cannot hold
  per-tile salts, and writing one there would clobber the room secret. (The first draft of this page named it; that
  was wrong.) It is also in shared, which essentials may never import.
- **A pool record through `putPoolDoc`.** A pool is copied off the device by the folder backup, and the doctrine is
  that a secret is never stored in a pool or anything that can travel (`becoming-a-host.md`, jwize 2026-10-07; the
  same reason `open-entry-pools.md` moved its nonce out of a pool). The envelope signature alone is not secret, but
  splitting the record would only make two homes to keep in step.
- **The salt sealed to the writer's own key, kept with the tile.** It would travel with the tile's layer when the
  tile is published (section 8's precondition), every seal would cost a `nip44Decrypt` (perhaps a prompt), and a
  device key differs per device, so it would not help another device either.

**The trade-offs of device-local.** A browser clear, or a lost record, loses nothing that matters for safety: the
next seal of that tile draws a new salt and thread, so all its atoms are uploaded once more, and the reader's
rule (one card while the envelope is listed) still shows one card, because the new envelope replaces the old one in
the list. To find the old envelope without the record, the device uses the list it reads back plus the row: it opens
its own envelopes newest first (one `nip44Decrypt` each) only when the writer asks to change that tile, and stops at
the one whose row names an entry signature from the tile's own history. That is never done in the background. A
second device that signs with the **same** key (an extension) does the same. A second device with a **different**
key (a device key) cannot change a seal made elsewhere; sealing to every device on a key list is S-8.

## 8. How it fits the pools and the CT4 row

- **CT4 is unchanged.** The sealed head is the CT4 row byte for byte, and its 2 KB bound and strict reader still
  hold. A sealed row and the published row of the same entry are one row signature inside the seal and unrelated
  outside it.
- **One new table: `journal:sealed`, kind `set`, which replicates.** Its members are envelope signatures, never
  rows. It is seeded like D-20's tables, as data in the two core seed files (a Core steward package). The meaning is
  public by design: the table says only that a sealed row exists, never what it says.
- **It never mixes with `journal:entry`.** The wall's public read takes `journal:entry` and never `journal:sealed`;
  sealed cards come only from section 6. An envelope given to `parseJournalRow` is refused, because it does not say
  `"journal:entry": 1`, so the CT4 strictness already keeps it out. A spec must prove both (section 13).
- **No `journal:derived` record.** The first draft kept the writer's envelope-to-tile map and each reader's "not
  mine" in `journal:derived`. Both are gone. The writer's map is state that re-seal and take-back depend on, so it
  is the seal record (section 7), not a cache; and the reader's check is a free lookup in a labelled envelope
  (section 6, step 3). `journal:derived` stays what D-20 and W3-06 define: recomputable caches, minted only in the
  optimize phase, keyed by every input they derive from, never load-bearing.
- **Publish is untouched.** `journal:sealed` is not a pool contribution. Publish (`publishLitPools`) neither sends
  it nor clears it, and only the seal press writes it. A sealed entry tile is not lit, so Publish never offers its
  plain row.
- **Choices.** Offering a typed answer to the shared lists (W2-20) is its own act. A sealed entry offers nothing by
  being sealed, exactly as an only-me entry offers nothing.
- **The room circle.** Its address keeps the listing from strangers, while its members can read one another's rows.
  A seal keeps the row from everyone but the named keys, though strangers see that it exists. The two can be
  combined (section 11, "sealed within a circle"), but they are not combined by default.
- **Phones.** A phone poster has no key with storage, so it cannot seal. The words-only variant has no sealed form
  in this design.

**A precondition, from the code and not tested.** A branch publish seals the whole subtree
(`history.sealSubtree`, `ESS/sharing/publish-branch.ts:599`), and its walk reaches every descendant (the comment at
771-772). If the `cigar-journal` tile is published as a branch (a door), then every entry tile under it is carried in
plain bytes, its layer naming its plain entry document. In that case a seal hides nothing, and neither does "only
me". The seal press must refuse a tile inside a published branch and say why, or the journal's branch publish must
leave entry tiles out. I read this in the code and did not prove it with a test. It is in the integrator notes,
because it bears on D-19 as much as on this page.

## 9. What it costs

These are estimates from the formats, to be **measured** when it is built.

| | Per sealed row, no pictures | Note |
|---|---|---|
| Atoms uploaded, first seal | 6 or 7: row, entry, words, cigar record, setting if kept, door, envelope | Plus one per picture. An edit uploads the changed atoms (at least the row and the entry), the door and the envelope |
| Bytes uploaded, first seal | About 6 to 8 KB: four or five padded small atoms of 512 B to 2 KB each, a door of about 2 KB, an envelope of about 0.4 KB plus 0.25 KB per member | Plus each picture's Padmé length plus 33 B, at most about 12 percent over its size |
| List and index | Every act in section 7 rewrites the list (one page while it fits 64; more when the swapped member is on an older page) and makes one signed index write | The index is replaced whole on every write. Its 64 KB cap is shared with everything else in it, and `pool:journal:sealed` adds about 100 B |
| Writer's signer | First seal: N `nip44Encrypt`. Edit: none. Add a reader: one. Remove a reader: N−1. Take back: none. Every act: one index signature | With an extension, possibly one prompt each. The format allows at most 64 members (`ENVELOPE_MEMBERS_MAX`). Without B2b, an edit and an add would each cost N |
| Writer's compute | HKDF and AES-GCM per atom, and SHA-256 over each picture | Milliseconds for words, and about one hash pass for a picture |
| Writer's device | One seal record per sealed tile, under 300 B, in device storage | Lost on a browser clear; the cost of losing it is one re-upload of that tile's atoms (section 7) |
| Host meter (D-14) | Every sealed byte is paid for once | Salted bytes never dedupe with anyone's, so a row that is both published and sealed is paid for twice |
| Reader, per expected writer per host | One index, up to 8 list pages, and each envelope fetched on each read (about 1 KB with three members); envelopes sealed to the reader are kept | At most 32 expected writers per host. Each writer's read has the offered pool's own 512-member budget, so one popular writer never crowds out another. A writer outside the expected set is not found (S-6) |
| Reader's signer | One `nip44Decrypt` per envelope sealed to them, once | Label-free (section 12): up to one per wrap per new envelope |
| Reader, to open | One door and the row's atoms, each checked twice (ciphertext, then plain signature) | Then kept locally |

**What it costs to build:** about two medium packages and six small ones (section 13), with no worker or relay
change. To bytes, the host sees ordinary atoms, and to the index, an ordinary `pool:` key.

## 10. The reach card

This is the fourth reach beside the stamp, after only me, a room circle and published. Its words are written when
it is built, in all 14 locales, under `journal.reach.sealed.*`. Its look follows the art direction's fourth rule:
handled objects, never a form.

- **The people are cards in a fan**, not a list of checkboxes. They are drawn from the keys the writer has met: the
  circle's writers, the wall's writers, and the publishers of hosts they follow. Each card is named the way
  `sealed-audiences.md` names a key: NIP-05 at its host first, then a profile name marked unverified, then a short
  npub. To seal to someone, drag the folded sheet onto their card, or lift the card onto the sheet. Chosen cards
  tuck behind the sheet. "Someone else" is a blank card turned over to write `name@host` or an npub on: typing
  stays behind that gesture.
- **The wax seal presses.** Pressing it is the deliberate act (D-19). Nothing seals by itself.
- **The card says plainly**, before the press: *only they can read it; the host sees that you sealed something,
  to whom, and about how big; a picture you also share in the open can be matched by its size; anyone you seal it
  to can show others that you sent it, or send it on as theirs; what they have opened they keep, and taking it back
  stops only later changes.*
- **On the reader's wall** the card reads "sealed to you by" the sender, never "written by".
- **Keyboard and touch:** arrows move through the fan, Space adds or removes a card, Enter on the seal presses it,
  Escape steps back. Every target is at least `TOUCH_MIN_REM`. With reduced motion, chosen cards appear in place.

## 11. Roads considered and not taken

- **`private <key>` and the index's `sealed` field** (`publishSealed`, `sealed-publish.ts`; `sealed` in
  `hive-pointer.ts`). These seal a whole **branch**, and the reader adopts it as an egg that hatches into a tile.
  A sealed row is a card on a wall, not a tile in someone's hive. `sealed` is keyed by lineage, which ties it to a
  route, and its visitor rule ("the first version your key opens, otherwise the public one") is a door's rule, not
  a wall's. `publishSealed` also seals without a salt (`sealed-publish.ts:49`), which leaves the cigar record's
  oracle open (sealed-audiences decision 3 accepts that for branches, and names salting as the cure for one that
  needs it). The journal uses the same parts underneath, with a salt and a list instead of a lineage key.
- **A group signature or a key list.** A group signature is a public hash, and a key list makes every listed key
  an equal publisher. Neither hides a row (plan 9.3, W2-21).
- **The room secret alone.** That is the circle, a reach of its own. It cannot name a person, and every holder of
  the secret reads every row.
- **A private address per pair** (a list at a place only writer and reader can compute from their shared
  NIP-44 key). It would hide the audience without the cost of trying wraps, but NIP-07 does not hand out the
  conversation key, and NIP-44 encryption is randomised, so there is no deterministic secret to derive the place
  from. Not possible with an extension.
- **One sealed bundle atom per row.** This means fewer uploads, but it puts the entry, words and record inline,
  against the rule that signatures are references, and it gives up the closure tools that are already built.
- **Random keys per atom, or random padding.** Either gives an unchanged atom a new ciphertext on every seal. The
  salt with deterministic padding does the same job with the existing cipher call, and it is what lets an edit
  upload only what changed.
- **Gathering the whole `journal:sealed` table per host.** The offered pool's host-wide 512-member cap and its
  one-key credit would hide rows silently and let a higher-ranked key suppress a writer's envelope (sections 5 and
  4.1). Reading per expected writer avoids both.
- **Binding the author inside the key index.** One more signer call per seal, and it stops nothing a member can do
  (4.2).
- **The seal state in the SecretStore, in a pool, or with the tile.** Section 7.
- **NIP-59 gift wrap.** sealed-audiences turned it down for its signer cost. Section 12 keeps only its idea, that
  no label says who an envelope is for.

## 12. The label-free shape (for W2-31, and as an option here)

`journal-reserve-request.md` waits on this page: *"If W2-30 (sealed rows) settles a label-free shape for rows, the
request takes that one."* Here it is:

```
{ "seal": 2, "door": "<64-hex signature of the sealed key index>",
  "wraps": ["<NIP-44 of the door secret, sender → one member>", …] }      1 to 8 wraps, sorted as strings
```

- **No `from`.** The sender is known from context: for a row, the key whose own list was read (section 6, step 1);
  for a reserve request, the member's own one-use key. The reader decrypts with that key and nothing else.
- **No labels.** A wrap does not say whom it is for. The reader tries each wrap in turn and stops at the first that
  opens to a 64-hex secret. Sorting the wraps (by their random-looking text) hides which one is the writer's own.
- **At most 8 wraps**, so trying them is bounded. The mail reader stops at 3 (`MAX_WRAPS`, `ESS/mail/envelope.ts:74`)
  for the same reason. Eight means the writer plus seven readers. Padding to a fixed count with dummy wraps would
  also hide the audience size, at the cost of always trying 8.
- **What it costs:** with this device's key, a failed try is a local ECDH and HMAC, well under a millisecond. With
  an extension, each try may be a prompt. That is why sealed-audiences decided on 2026-10-02 that "membership is
  visible" (decision 1), and why the labelled envelope stays this page's default. Under this shape the reader's
  step 3 is no longer free, so a "not mine" result is worth caching; that cache is a derived record minted in the
  optimize phase and keyed by the envelope signature and the reader key together.
- **What it changes:** a new envelope version in `ESS/sharing/sealed-envelope.ts` (`seal: 2`), parsed alongside
  `seal: 1`. Wrap reuse (B2b) works the same way: the wraps of the record's own envelope are reused. Nothing else in
  the chain changes.

## 13. What building it needs, in order

| # | Package | Owns | Size | Proof |
|---|---|---|---|---|
| B0 | **The precondition of section 8**: refuse a seal (and say so) for a tile inside a published branch, or keep entry tiles out of the journal's branch publish. First, a spec that shows whether it happens | The scene steward and whoever owns `publish-branch.ts` | S | A spec on a fixture hive |
| B1 | Seed `journal:sealed` (set) in `CORE/core/pool-registry.ts` and `pool-kinds.ts`, as data, the way D-20 did | Core steward | S | The address test vector, and an older core still opening the address |
| B1b | The seal store: a fourth store in `CORE/core/llm-keys.ts` beside `EntryNonceStore`, one record per tile molecule `{ salt, thread, door, envelope }`, written through `writeRaw` (the frozen count stays 1), empty at a sandbox door, with `carriedBy` wired into the pool write path as the other three are | Core steward | S | Round trip; a pool document carrying a held salt or door secret is refused; `doctrine.storage-writes.json` unchanged |
| B2 | Key index v2 in `ESS/sharing/sealed-closure.ts`: `sealClosure` takes `{ salt, pad, thread }` and checks each plain atom against its signature, **then** pads it with zero bytes (power of two with a 512 B floor under 64 KB, Padmé from 64 KB), records `n`, then seals; `sealKeyIndex` pads the JSON with trailing spaces to a power of two (512 B floor); `openKeyIndex` accepts v1 and v2 (`thread` optional, `n` required in v2); `openFromIndex` trims to `n` before the hash check. v1 still opens | Whoever owns `sealed-closure.ts` | S | Below |
| B2b | Wrap reuse in `ESS/sharing/sealed-envelope.ts`: `sealEnvelope` takes `kept` seals and encrypts only members without one; kept seals for members no longer listed are dropped | Whoever owns `sealed-envelope.ts` | S | Adding one member makes exactly one `encrypt` call; removing one makes the caller pass no `kept` |
| B3 | `REV/journal/sealed/`: seal, edit, add or remove a reader, take back; the seal record through B1b; the author's own list through `publishOfferedPool` | Journal | M | Unit specs with injected deps (below) |
| B4 | The reader: per-writer gather, the sender check, open, cards marked "sealed to you by", one card per sender and thread, a card only while listed, nothing offered | Journal (wall) | M | Unit specs |
| B5 | The fourth reach on the stamp's card, with words in 14 locales | The stamp's owner (W2-02) | M | Visual proof and judges |
| B6 | Loopback proof on fixture hosts, as W2-21's hosts spec does | Journal | S | Below |
| (B7) | The label-free envelope, only if jwize chooses it (S-1) | `sealed-envelope.ts` owner | S | A stranger with 8 wraps opens nothing |
| (B8) | Sealed within a circle: the envelope as a room member's head, so strangers do not see that it exists | Journal (circle) | S | The circle's hosts spec |

**The specs B2 must carry:**

- A padded key index round-trips through `sealKeyIndex` and `openKeyIndex`, and a v1 door made by today's code
  still opens.
- An unchanged atom re-sealed after padding, under the same salt, has the same ciphertext signature.
- An atom whose plain bytes do not hash to its signature is refused before anything is padded or sealed.
- A wrong `n` (larger than what opened, or one that trims to bytes of another signature) is refused; a v2 entry
  without `n` is refused.
- Two cigar records of different lengths seal to the same size bucket; two pictures inside one Padmé bucket seal to
  the same size.

**The specs B3, B4 and B6 must carry:**

- A stranger's key opens nothing, and nothing it does triggers a decrypt.
- The fixture host's stored bytes contain neither the words, the cigar's brand, any plain signature of the closure,
  nor the thread.
- The same row sealed by two tiles, and two entries of the same cigar, share no ciphertext signature.
- A removed reader opens the old version and not the new one.
- An edit uploads only the changed atoms, the host answers `exists` for the rest, and it makes no `nip44Encrypt`.
- An envelope whose `from` is not the key whose list was read is refused.
- **A ledger key that lists a guest writer's envelope does not hide it**: the reader still opens it from the
  writer's own list, credited to the writer.
- On a host whose lists hold more than 512 envelopes in total, an envelope sealed to the reader by an expected
  writer is still found.
- **An edit leaves one card, not two**, and the new version replaces the old in place; **take-back removes the
  card** once a host's read of the list went through, and a host that fails to answer removes nothing.
- No seal record ever reaches a pool document, a layer or an upload (the `carriedBy` refusal is exercised), and a
  lost seal record costs one full re-upload and still leaves one card on the reader's wall.
- An envelope is never read as a `journal:entry` row, and the wall's public read never reads `journal:sealed`.
- An opened row is never named by the reader's offer contribution and never counted in a public join.

## 14. Decisions taken by default, for jwize to overturn

| Id | Decision | Default |
|---|---|---|
| S-1 | Is the audience visible? | **Yes**, by the labelled envelope that is already built, following the sealed-audiences decision of 2026-10-02. The label-free shape is specified (section 12) for W2-31 and as an option here |
| S-2 | The seal state (salt, thread, door secret, current envelope) | Per tile, on the writer's device only, in a core store beside `EntryNonceStore` (`llm-keys.ts`), refused from every pool write by `carriedBy`; never in a pool, a layer or an upload. A lost record means one re-upload of that tile's atoms |
| S-3 | Padding | On, for every atom and the key index, deterministic: zero bytes to a power of two with a 512 B floor under 64 KB, Padmé from 64 KB (at most about 12 percent); the key index with trailing spaces. A picture also shared in the open can still be matched by bucket (4.2) |
| S-4 | Grain | One envelope per tile, so the audience is chosen per entry. The writer is always a member |
| S-5 | What a reader may do with it | Read it on their own wall. It is never offered, never kept as their own tile, never counted in public joins, never given a public pheromone |
| S-6 | Where it lives and how a reader learns of it | `journal:sealed` on the writer's own hosts, read per expected writer (at most 32 per host) from followed hosts. No notification is sent. A writer the reader does not expect is not found; a per-reader address or a notification is the future scale path |
| S-7 | Phones | No sealed form for a phone post |
| S-8 | A reader's other devices, and the writer's | Not reached in the first build. Sealing to every device on a key list (as `private-keep.ts` does for the writer's own) comes later. A writer's device with a different key cannot change a seal made elsewhere |
| S-9 | How many readers | The format's bound: 63 besides the writer. The card shows the count, and warns that an extension may ask once per person on the first seal |
| S-10 | Hiding who opened | Off. Reading every door in the list to blur fetch logs is an option |
| S-11 | Binding the author | None. The card says who sent it, never who wrote it; a named reader can re-seal it as theirs (4.2) |
| S-12 | Edits and the door secret | An edit keeps the door secret and reuses every wrap; only removing a reader draws a new secret |

## 15. Facts this page rests on

- `CORE/core/content-cipher.ts`: the salt and the oracle (lines 30-36); `sealAtom`, key and nonce derived from the
  plaintext and the salt (105-125); `SEAL_OVERHEAD_BYTES`, header 17 plus tag 16 (172); the door, no revocation,
  secret by fragment (174-197); `sealToSecret`, deterministic in secret and plaintext (239); `openWithSecret` (263).
- `ESS/sharing/sealed-closure.ts`: `KeyIndex` v1 (21-29); `collectClosure` (38); `sealClosure` with `salt`, and the
  refusal of an atom whose bytes do not hash to its signature (61-79, the check at 72); `openKeyIndex` JSON-parses
  the opened door and refuses anything but `v: 1` (89-105, the check at 95); `openFromIndex` checks the ciphertext
  and then the plain signature (110-122).
- `ESS/sharing/sealed-envelope.ts`: `ENVELOPE_MEMBERS_MAX = 64` (20); the publisher is always a member (49);
  `nip44.encrypt` for every member on every call (52-56); `openEnvelope` (61); `parseEnvelope` (69);
  `envelopeBytes` (87).
- `ESS/sharing/sealed-publish.ts`: `publishSealed` calls `sealClosure` without a salt (49).
- `ESS/sharing/hive-pointer.ts`: the `sealed` field per branch (61-63).
- `ESS/sharing/private-keep.ts`: the colon root for one's own private tiles, and sealing to one's key-list devices
  (header, 33).
- `ESS/sharing/hive-backup.ts`: atoms sealed convergently, so a second backup uploads only what changed (header
  21-25); "a secret never enters a pool, a layer, an event or an upload" (20).
- `ESS/sharing/nostr-signer.ts`: `nip44Encrypt` (106) and `nip44Decrypt` (120); the device key lives only in this
  device's storage (171-204).
- `ESS/mail/envelope.ts`: `MAX_WRAPS = 3` (74); `unwrapKey` (106).
- `ESS/pools/offered-pool.ts`: `OFFERED_MAX_MEMBERS = 64` (57); `OFFERED_PAGES_MAX = 8` (59);
  `OFFERED_HOST_MAX_MEMBERS = 512`, a total per host per read (63); `LIST_MAX_BYTES` 64 KB (68); `MEMBER_MAX_BYTES`
  256 KB (69); `OFFERED_KEYS_MAX = 32` (75); `offeredRootKey` (99); `OfferedPublishDeps.stamp` and `current`
  (189-201); `OfferedReadIo.keysOf` and `offerersOf` (358-362); `readOfferedPool` credits each member to one key
  per host, ledger keys before guests, and stops at the host total (460-535); `readOfferedPools` unions hosts, one
  row per signature (543).
- `CORE/core/llm-keys.ts`: device-local secrets, three stores through one `writeRaw` (header 49-60, 104);
  `EntryNonceStore` keeps a capability "never in a pool" and is asked through `carriedBy` (465-476, 510-570).
  `ROOT/hypercomb-runtime/src/store.ts`: the pool write path asks `carriedBy` (515, 523); `putPoolDoc` (472).
  `ROOT/doctrine.storage-writes.json`: `llm-keys.ts` holds one `localStorage.setItem` (97).
- `ROOT/hypercomb-shared/core/secret-store.ts`: one value, the room secret (24, 29-31); `set` replaces it, writes the
  mesh zone and fires `change`, which resyncs the swarm (40-51).
- `DOC/becoming-a-host.md`: a secret is never stored in a pool or anywhere public (112-119).
  `DOC/open-entry-pools.md`: the nonce moved out of a pool because the folder backup copies pools (516).
- `REV/journal/entry/journal-document.ts`: the salt (31-39); `JOURNAL_LIMITS`: 32 KB document, 24 photos, 20,000
  units of text (93-116). `REV/journal/entry/journal-store.ts`: a fresh salt for every document written (126, 592).
  `REV/journal/entry/entry-name.ts`: an entry's name is never changed once given (header). `REV/journal/entry/
  journal-row.ts`: the 2 KB row and its strict reader. `REV/cigar/cigar-record.ts`: 2 KB, no salt (88-90).
- `REV/journal/circle/journal-circle.ts`: what a holder of a signature can still do (header, 45-52); one row
  signature whatever the reach (W2-21's report).
- `ESS/pools/room-entries.ts`: the address holds the secret (13-15); a 2 KB entry (53); `shareRoomEntry` (385);
  `readRoomEntries` (489). `ESS/sharing/room-pool.ts`: kind 30567 (20); `memberTemplate` (44).
- `ROOT/hypercomb-relay/blossom-worker/worker.js`: `GET /<sig>` is an open read (16); `storeBlob` stamps `owner`
  and does not meter bytes it already holds (5966-5995); `POST /forget` (5997); the 64 KB index cap (6848).
- `ESS/sharing/publish-branch.ts`: `history.sealSubtree` (599); "the walk reaches every descendant" (771-772).
- `CORE/core/pool-kinds.ts`: `index` is wipe-safe and not replicated, `document` is not wipe-safe and not replicated
  (66-67); `journal:derived` is `index` (162); `journal:entry` is `set` (208).
- `DOC/sealed-audiences.md`: decisions 1 to 3 of 2026-10-02, the Names section, and what was not adopted.
- `DOC/cigar-journal-master-plan.md`: CT3, CT4, CT5, section 10, D-14, D-19, D-20, D-30 and W3-06.
- `DOC/journal-reserve-request.md`, section 6: the open hook this page's section 12 answers.
