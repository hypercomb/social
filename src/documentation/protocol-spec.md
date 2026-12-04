# Hypercomb Protocol Specification v1

## 1. Overview

Hypercomb is a decentralized, content-addressed hive. Identity is anchored in **domain + signature**: a domain (operator host) names *who*, a SHA-256 signature names *what* (the content-addressed, merkle-versioned artifacts — see §11 and `dna.md`). On top of that durable, content-addressed layer rides a **visual, ephemeral presence** surface — cursor, selection, who-is-here — exchanged over Nostr relays. Users do not log in.

Two zones, two ownerships:

- **Durable, local-by-default.** Everything you author is content-addressed and versioned in OPFS — history marker chains plus the layer/resource/bee/dependency pools and the `hypercomb.io` tree (§12). This is the source of truth, and it persists with no network involved.
- **Ephemeral / opt-in network.** Presence, cursor, shelf, selection, and viewport are participant-local and never enter the signed layer (so they can't skew the lineage signature). Relays are stateless forwarders; nothing crosses the network unless you publish.

This document specifies the wire protocol, message formats, addressing, storage model, signing, and lifecycle.

---

## 2. Transport Layer

### 2.1 Relay Connection

Clients connect to Nostr relays over WebSocket (`wss://`).

```
Client ──── wss:// ────► Relay (stateless)
```

- Relays follow the Nostr relay protocol (NIP-01).
- Relays store nothing long-term. They forward frames and serve recent events per standard Nostr behavior.
- The client maintains a configurable relay list. **Default: EVERY origin seeds the shared meeting point** — `wss://hypercomb.com` since 2026-10-11 (the open, always-online point; it was `wss://jwize.com` from 2026-06-10), and since 2026-10-12 loopback dev origins too (the meeting point is part of a room's identity — `swarm-room-identity.md`). A deployed origin must never dial loopback (nothing listens on a visitor's machine, and a public origin touching localhost trips Chrome's Local Network Access prompt). The local dev relay `ws://localhost:7777` is dialled only when chosen (a relay list, a meeting point, a server named to `/use-live-relay`); it is a known dev/prod port-collision hazard.
- `localStorage['hc:nostrmesh:use-live-relay'] = '1'` forces the live relay on any origin; `'0'` opts the page out (it then idles rather than dialing loopback).
- Configuration key: `localStorage['hc:nostrmesh:relays']` (JSON array of `wss://` URLs) overrides the seed entirely.

### 2.2 Connection Management

| Parameter       | Value                                      |
|-----------------|--------------------------------------------|
| Backoff base    | 250ms                                      |
| Backoff cap     | 15,000ms                                   |
| Backoff formula | `min(15000, 250 * 2^(attempts-1)) + jitter`|
| Jitter range    | 0-250ms                                    |
| Max attempts    | 10 (then cap holds)                        |
| Loopback relays | Blocked unless `localStorage['hc:nostrmesh:allow-loopback'] === '1'` |

On WebSocket open, all active subscriptions are replayed to the relay. On close, backoff schedule applies and reconnection is automatic.

### 2.3 Deduplication

Events are deduplicated by Nostr event `id` using an LRU ring buffer.

| Parameter  | Value |
|------------|-------|
| LRU capacity | 2048 |

Duplicate event IDs across relays are dropped silently.

---

## 3. Event Format

All messages use the standard Nostr event envelope.

### 3.1 Nostr Event Structure

```typescript
{
  id:         string       // hex, computed by nostr-tools
  pubkey:     string       // hex, 32-byte public key
  created_at: number       // unix seconds
  kind:       number       // event kind
  tags:       string[][]   // array of tag arrays
  content:    string       // payload (JSON or CSV)
  sig:        string       // hex, Schnorr signature
}
```

### 3.2 Hypercomb Event Kind

| Kind  | Purpose                                                        |
|-------|----------------------------------------------------------------|
| 29010 | **Legacy** cell-exchange (the §6/§7/§8 location-keyed presence path). Still live, but the swarm path below supersedes it for visual sharing. |
| 30200 | Swarm layer (parameterized-replaceable) — the visual-share path's tile/subtree state |
| 30201 | Swarm resource — image bytes as base64 `content`, d-tag = resource sig, capped at 256 KB (`MAX_RESOURCE_BYTES`) |
| 30202 | Swarm hide — peer-published hidden-cell markers |
| 30205 | Swarm subscribe-consent — request/grant for byte sharing |
| 20400 | Content-broker fetch **request** (layer-only) — see §21.4 |
| 30401 | Content-broker fetch **response** (parameterized-replaceable, base64 bytes) |
| 20402 | Content-broker fetch **cancel** |

Configuration key: `localStorage['hc:nostrmesh:kinds']` (JSON array of integers, or `null` for any kind). Hard-coding `[29010]` silently drops the swarm kinds (30200/30201/30202), so the default accepts the full set.

### 3.3 Required Tags

Every hypercomb event MUST include an `x` tag containing the signature (address) of the target location:

```json
["x", "<64-char-hex-signature>"]
```

### 3.4 Optional Tags

| Tag         | Format                        | Purpose                          |
|-------------|-------------------------------|----------------------------------|
| `publisher` | `["publisher", "<client-id>"]`| Self-identification for filtering own events |
| `mode`      | `["mode", "snapshot"\|"delta"]` | Snapshot = full cell list; Delta = single addition |
| `source`    | `["source", "<origin>"]`      | Origin context for the publish   |

---

## 4. Addressing (Signature Derivation)

A signature addresses a specific location in the hierarchy. It is computed deterministically from the lineage path.

### 4.1 Computation

```
key   = "{domain}/{segment_0}/{segment_1}/.../{segment_n}/cell"
bytes = UTF-8(key)
sig   = lowercase(hex(SHA-256(bytes)))
```

- `domain`: The active domain. Default: `hypercomb.io`.
- `segments`: The current OPFS explorer path segments, in order.
- If no segments exist: `key = "{domain}/cell"`.

### 4.2 Example

```
Path:       /chemistry/organic
Domain:     hypercomb.io
Key:        "hypercomb.io/chemistry/organic/cell"
Signature:  SHA-256("hypercomb.io/chemistry/organic/cell") → 64-char hex
```

The resulting signature is used as the `x` tag value in all subscribe/publish operations for that location.

### 4.3 Properties

- Deterministic: same path always produces the same signature.
- No server lookup required. Any client at the same path computes the same address.
- No identity or URL information embedded.

---

## 5. Wire Protocol Messages

Standard Nostr relay protocol. Client-to-relay and relay-to-client frames are JSON arrays.

### 5.1 Client → Relay

**Subscribe:**
```json
["REQ", "<sub-id>", {"#x": ["<signature>"], "kinds": [29010]}]
```

**Publish:**
```json
["EVENT", <signed-nostr-event>]
```

**Unsubscribe:**
```json
["CLOSE", "<sub-id>"]
```

### 5.2 Relay → Client

**Event delivery:**
```json
["EVENT", "<sub-id>", <nostr-event>]
```

**End of stored events:**
```json
["EOSE", "<sub-id>"]
```

**Relay notice:**
```json
["NOTICE", "<message>"]
```

### 5.3 Subscription Multiplexing

One network subscription exists per signature. Multiple consumers share a single bucket. When the last consumer unsubscribes, the `CLOSE` is sent.

Subscription IDs are generated as: `hc-{timestamp_hex}-{random_hex}`.

---

## 6. Payload Formats

The `content` field of a Nostr event carries the cell payload. Three formats are supported.

### 6.1 CSV String (Preferred)

```
"alpha,beta,gamma"
```

Cells are comma-separated. Leading/trailing whitespace per cell is trimmed. Quoted cells (`"name"` or `'name'`) are unquoted.

### 6.2 JSON Object

```json
{"cells": ["alpha", "beta"], "publisherId": "<id>", "mode": "snapshot", "publishedAtMs": 1234567890}
```

Required field: `cells` (string array).
Optional fields: `publisherId`, `mode`, `publishedAtMs`, `cell` (single string).

### 6.3 JSON Array

```json
["alpha", "beta", "gamma"]
```

Direct string array.

### 6.4 Parsing Order

1. If content does not start with `{`, `[`, or `"`: parse as CSV.
2. Attempt `JSON.parse`. If result is string: parse as CSV. If array: iterate. If object: read `.cells` and `.cell`.
3. Fallback: regex extract `cells:[...]` from malformed JSON, then CSV split.
4. If content looks structured but unparseable: discard (do not produce junk tiles).

---

## 7. Publish Protocol

### 7.1 Local Fanout

Every publish is delivered locally first, before network send. This ensures the publishing client sees its own data immediately even if the relay is unavailable.

### 7.2 Snapshot (Initial)

On first encounter with a signature, the client publishes a full snapshot of local cells:

```json
{
  "cells": ["alpha", "beta", "gamma"],
  "publisherId": "<uuid>",
  "mode": "snapshot",
  "publishedAtMs": <unix-ms>
}
```

Tags: `["x", "<sig>"], ["publisher", "<uuid>"], ["mode", "snapshot"]`

### 7.3 Delta (Subsequent)

When new cells appear locally after the initial snapshot, each new cell is published individually:

```
content: "new-cell-name"
```

Tags: `["x", "<sig>"], ["publisher", "<uuid>"], ["mode", "delta"]`

### 7.4 Self-Filtering

Clients filter out their own events by comparing the `publisher` tag against their local `publisherId`. This prevents echo loops.

Publisher ID is a persistent `crypto.randomUUID()` stored at `localStorage['hc:show-honeycomb:publisher-id']`.

---

## 8. Subscribe Protocol

### 8.1 Flow

```
1. Client computes signature from lineage path.
2. Client sends REQ with filter: {"#x": [sig], "kinds": [29010]}.
3. Relay sends matching stored EVENTs.
4. Relay sends EOSE.
5. Relay sends new EVENTs as they arrive.
6. Client caches events with TTL.
7. On lineage change: CLOSE old subscription, open new one.
```

### 8.2 Ready Semantics

`awaitReadyForSig(sig, timeoutMs)` resolves when:
- First matching event arrives, OR
- Relay sends EOSE, OR
- Timeout elapses (default: 900ms, configurable up to 1000ms on signature change).

---

## 9. Cache and Expiry

The mesh maintains a per-signature in-memory cache.

### 9.1 TTL Rules

Rules are evaluated first-match. Each rule can match on:
- `sigPrefix`: signature starts with this string.
- `kind`: event kind equals this value.

Default rule: 120,000ms TTL.

### 9.2 Cache Limits

| Parameter     | Default |
|---------------|---------|
| TTL           | 120s    |
| Per-sig cap   | 128     |
| Eviction      | Oldest by `created_at` first |

### 9.3 Pruning

Expired items are pruned:
- On every drone heartbeat cycle.
- Before every `getNonExpired()` query.

---

## 10. Signing

### 10.1 Priority Order

1. **NIP-07** (`window.nostr.signEvent`) — browser extension.
2. **IOC NostrSigner** — registered signer from `window.ioc.get('NostrSigner')`.
3. **Secret key sources** (in order):
   - `localStorage['hc:nostr:secret-key']` (64-char hex) — this device's key
   - otherwise a fresh random key is minted and persisted there
   - at a sandbox door (`try-<change>.<zone>`) there is no source: the signer signs nothing

### 10.2 Signing Mechanics

- Library: `nostr-tools` (`finalizeEvent`, `getPublicKey`).
- Key format: 32-byte Schnorr private key (hex-encoded).
- Output: Populated `id`, `pubkey`, `sig` fields on the event.

### 10.3 Unsigned Behavior

If no signer is available:
- Local fanout still occurs (the event is delivered to local consumers).
- Network send is skipped. A `sendSkippedNoSigner` counter is incremented.

---

## 11. Content Addressing (SHA-256) — the DNA anchor

This is the canonical anchor for content addressing across the hive. All content is addressed by its SHA-256 hash; the signature **is** the address.

```typescript
signature = lowercase(hex(SHA-256(bytes)))
```

- 64-character hex string.
- Implementation: Web Crypto API (`crypto.subtle.digest('SHA-256', arrayBuffer)`).

### 11.1 The five DNA kinds

The content-addressed, merkle-versioned artifacts that compose the hive are collectively the **DNA** ("Distributed Network Artifacts" — see `dna.md`). They are DNA because the signature is the address, they are immutable, and they compose upward (parent = f(child sigs)) so mutations cascade to root. The genetic-ladder vocabulary is documentation-only: DNA rides the existing `kind` discriminant — there is no `dna` field, no `DnaService`, no new OPFS folder; the only universal primitive is the signature.

Signatures address all five kinds:

| Kind | What it is | Also: |
|------|-----------|-------|
| `layer` | a node in the cell tree (`{ name, cells, bees, dependencies }`); `cells[]` is the array of child layer sigs (a sparse Merkle tree) | location signatures name a *position* (§4), which resolves to a layer |
| `bee` | a compiled drone bundle (esbuild output) | the unit of behavior (§13) |
| `dependency` | a namespace/package bundle shared across bees | resolved via the import map |
| `resource` | an authored content blob — image, note, byte array | self-heals on render (§21) |
| `content` | a packaged tree — a `rootLayerSig` and its closure | the installable/shareable unit |

### 11.2 Canonicalization (read before you reason about a sig)

The build signs **raw bytes**, never sorted-key canonical JSON:

- **Bees / dependencies** — the **raw compiled esbuild bytes** are hashed directly (`SignatureService.sign(toArrayBuffer(bytes))`).
- **Layers** — `signJson(layer)` hashes `JSON.stringify(layer)` with keys in **insertion order** (no sorting). The object is built as `{ name, cells, bees, dependencies }` and stringified in that order.
- `PayloadCanonical.compute` (core) is `structuredClone` + `JSON.stringify` — again **no key sorting** — and is *not* the module-artifact signing path; it computes a `BeePayloadV1` signature for the env-agnostic facade.

> **Do not sort keys.** There is no sorted-key canonical JSON anywhere in the signing path. A reader who re-serializes with sorted keys computes a *different* signature, breaks deduplication, and misses every cache hit. To reproduce a sig, hash the exact bytes the build emitted.

---

## 12. Local Storage Model (OPFS)

The Origin Private File System is the persistent local store. No server storage exists.

> **Landed 2026-07-04 — see [history-sigbag-as-root.md](history-sigbag-as-root.md) and [sign-meaning-pool-migration-plan.md](sign-meaning-pool-migration-plan.md).** The **shipping layout** is the flat model: content bytes are sig-named files at the OPFS root (one `<sig>` file per artifact), lineage **sigbags** (`<lineageSig>/` with `0000`, `0001`, … markers, max marker = current root + entrance + attestation) sit at the root, and record pools live at **`sign(meaning)`** addresses (bees, dependencies, manifests, optimization, clipboard, threads, computation). The legacy typed dirs (`__layers__/`, `__bees__/`, `__dependencies__/`, `__resources__/`, `__optimization__/`, `__history__/`, `__hive__/`) are **read-fallback drain sources only** — opened without `create`, never written; self-cleaning boot absorbs (record pools) and the delayed content relocation (manual force-run: `/consolidate-content`) migrate and remove them. The wire protocol, signing, and lineage sections of this spec hold under both layouts while legacy data drains.

### 12.1 Cells are layer content, not directories

A cell is **not** a directory and its name is **not** a path segment. A cell is content inside a signature-addressed **layer**: the layer's bytes hold the cell's fields — name, the sigs of its child layers, notes, and so on. The cell hierarchy is expressed by a layer referencing its child layers **by signature** (a sparse Merkle tree, see the Merkle Layer Model), never by nested folders.

Consequences:
- A cell's **identity is its signature**, not a name. There is no rename op — the atomic unit is immutable; you delete + create, never rename.
- Navigation position (lineage, §12.2) **computes a signature** that addresses the layer for that location. The signature — not a directory traversal — resolves the content.
- Reading a cell = `get(sig)` from the flat content bucket → parse the layer → resolve its children's sigs the same way. No directory walking, no per-type pool probing.

### 12.3 Lineage

Lineage is the client's current position in the cell hierarchy, expressed as an ordered path of segments:

```
segments: ["chemistry", "organic"]
label:    "/chemistry/organic"
```

Lineage drives:
- The browser URL path (via `Navigation.goRaw()`).
- The signature computation for mesh subscribe/publish (§4).
- The layer-signature lookup that resolves content (a root `<sig>` file; legacy typed dirs only as read fallback while they drain) — *not* a cell-directory traversal (§12.2).
- The visual render of the honeycomb grid.

### 12.4 Synchronization Event

The `synchronize` event is a plain DOM `Event` (not a `CustomEvent`) dispatched solely by the processor (`hypercomb.act()`) in its `finally` block after all bees have pulsed. It carries no detail payload — no source tagging, no revision data, no path segments. Its sole purpose is to coalesce visual updates into a single render pass.

```typescript
window.dispatchEvent(new Event('synchronize'))
```

All UI and rendering systems listen for this event to refresh. Because the processor is the sole dispatcher, no additional coordination or payload is needed — the event is a pure "render now" signal.

---

## 13. Drone Lifecycle

Drones are the unit of behavior. The mesh, renderer, and all I/O are implemented as drones.

### 13.1 Lifecycle

```
pulse(grammar)
  └─► sense(grammar) → boolean
       └─► if true: heartbeat(grammar)
```

- `sense()`: Does this drone respond to the current context? Default: `true`.
- `heartbeat()`: Execute behavior. This is where mesh queries, publishes, and renders happen.
- `pulse()`: Framework entrypoint. Called by the processor (`hypercomb.act()`). Chains sense and heartbeat.

### 13.2 Effects Declaration

Each drone declares its side effects:

| Effect       | Meaning                        |
|--------------|--------------------------------|
| `filesystem` | Reads/writes OPFS              |
| `render`     | Modifies visual output         |
| `history`    | Modifies browser history       |
| `network`    | Opens connections / sends data |
| `memory`     | Modifies in-memory state       |
| `external`   | Interacts with external systems|

### 13.3 Registration

Drones self-register in the global IOC container:

```typescript
window.ioc.register('@diamondcoreprocessor.com/NostrMeshDrone', meshDrone)
window.ioc.register('@diamondcoreprocessor.com/ShowCellDrone', new ShowCellDrone())
```

Lookup is by name: `window.ioc.get<T>('NostrMeshDrone')`.

---

## 14. Cell Exchange Sequence

Complete flow for two clients at the same lineage path.

```
Client A                          Relay                         Client B
   │                                │                              │
   ├─ compute sig from lineage ─────┤                              │
   ├─ REQ [sub-a, {#x:[sig]}] ────►│                              │
   │                                │◄── REQ [sub-b, {#x:[sig]}] ─┤
   │                                │                              ├─ compute sig from lineage
   │                                │                              │
   ├─ EVENT {cells, publisher:A} ──►│──► EVENT [sub-b, evt] ──────►│
   │                                │                              ├─ filter: publisher != B
   │                                │                              ├─ cache event
   │                                │                              ├─ union cells
   │                                │                              │
   │◄── EVENT [sub-a, evt] ────────│◄── EVENT {cells, pub:B} ─────┤
   ├─ filter: publisher != A        │                              │
   ├─ cache event                   │                              │
   ├─ union cells                   │                              │
   │                                │                              │
   ├─ render honeycomb grid         │              render honeycomb─┤
   │  (local + remote cells)        │              (local + remote) │
```

---

## 15. Byte Protocol (Navigation)

Movement between hexagonal cells is encoded in a single byte.

### 15.1 Layout

```
Bit:  7 6   5 4   3   2 1 0
      m m   p p   d   n n n
```

| Field | Bits | Range | Meaning                                            |
|-------|------|-------|----------------------------------------------------|
| `nnn` | 0-2  | 0-5   | Neighbor index within hex ring. 6-7 invalid: drop. |
| `d`   | 3    | 0-1   | 0 = backward (retracing). 1 = forward (exploring). |
| `pp`  | 4-5  | 0-3   | 00 neutral, 01 beacon, 10 avoid, 11 priority.      |
| `mm`  | 6-7  | 0-3   | 00 end, 01 continue, 10 branch, 11 reserved.       |

### 15.2 Encoding

```typescript
byte = ((mm & 0b11) << 6) | ((pp & 0b11) << 4) | ((d & 0b1) << 3) | (nnn & 0b111)
```

### 15.3 Decoding

```typescript
mm  = (byte >> 6) & 0b11
pp  = (byte >> 4) & 0b11
d   = (byte >> 3) & 0b1
nnn = byte & 0b111
```

### 15.4 Error Handling

- `nnn` 6 or 7: drop the step.
- `mm` = 11 (reserved): treat as continue.
- Repeated identical steps with dt near 0: debounce.

---

## 16. Trail Capsule (formerly "DNA") — Optional Persistence

> **Note:** "DNA" has been reassigned to mean the merkle-versioned **Distributed Network Artifacts** (layers, dependencies, bees, resources, content — see `dna.md`). The navigation-path capsule described here is now the **trail capsule** (bee-metaphor synonym: *waggle capsule*). Status: design / not yet implemented. See `trail-capsule.md`.

A trail capsule captures a navigation path for voluntary publication. Live behavior is unaffected by its existence.

### 16.1 Binary Format

```
+------------------------------+
| MAGIC (2B): "HC"             |
| VERSION (1B): 0x01           |
| FLAGS (1B): bitfield         |
+------------------------------+
| POLICY (1B)                  |
| START_HASH (32B)             |
| SALT (16B)                   |
+------------------------------+
| INSTR_LEN (4B, LE)           |
| INSTR_BYTES (N * 1B)         |
+------------------------------+
| COMMITMENT (32B)             |
+------------------------------+
| [OPTIONAL] ATTESTATION       |
| [OPTIONAL] ANCHOR            |
+------------------------------+
```

| Field         | Size     | Description                                       |
|---------------|----------|---------------------------------------------------|
| MAGIC         | 2 bytes  | ASCII `"HC"`                                       |
| VERSION       | 1 byte   | `0x01`                                             |
| FLAGS         | 1 byte   | bit 0: anchored, bit 1: attested, bit 2: encrypted (reserved) |
| POLICY        | 1 byte   | 0 = creator, 1 = creator+cohort, 2 = community    |
| START_HASH    | 32 bytes | SHA-256 of start cell                              |
| SALT          | 16 bytes | Random, mitigates rainbow tables on START_HASH     |
| INSTR_LEN     | 4 bytes  | Little-endian, number of instruction bytes         |
| INSTR_BYTES   | N bytes  | 1-byte navigation instructions (section 15)        |
| COMMITMENT    | 32 bytes | SHA-256(header \|\| instr \|\| length)             |
| ATTESTATION   | variable | Signatures over COMMITMENT (policy-dependent)      |
| ANCHOR        | variable | `{chain, txid}` proving on-chain commitment        |

### 16.2 Verification

1. Parse capsule.
2. Recompute COMMITMENT. Compare.
3. If attested: verify signatures against known keys.
4. If anchored: confirm commitment on chain.
5. Resolve START_HASH to a local entry point.
6. Re-execute INSTR_BYTES in a new session.

---

## 17. Session Security

### 17.1 Session Nonce

- Fresh nonce created when a driver starts hosting.
- Distributed only to linked bees.
- Rotates on new joins and at short intervals.
- Old nonces are immediately invalid. Prevents replay.

### 17.2 Transport Encryption

- AEAD: XChaCha20-Poly1305.
- Key derivation: HKDF-SHA256 from session nonce.
- No URLs or IDs in encrypted payloads.

### 17.3 Human Gates

- **Tempo guard**: Step timing + natural jitter analysis. No profiling.
- **Micro-gesture**: Rare, tiny human-presence proof (pointer nudge). Triggered on suspected automation.

---

## 18. Bootstrap Sequence

Client initialization order:

```
1. ensureSwControl()     Register service worker.
2. Store.initialize()    Open OPFS root handles.
3. ensureInstall()       Download layers/drones/deps if needed.
4. attachImportMap()     Build and inject <script type="importmap"> from OPFS.
5. bootstrapApplication  Start Angular.
6. BootstrapHistory.run  Walk URL segments against OPFS tree.
                         Rebuild browser history stack.
                         Pulse drones per segment.
7. Lineage follows URL   Explorer path syncs to URL.
8. ShowCellDrone heartbeat  Compute sig, subscribe mesh, render.
```

---

## 19. IOC Container

Global singleton registry. No dependency injection framework required.

```typescript
window.ioc.register<T>(signature: string, value: T, name?: string): void
window.ioc.get<T>(key: string): T | undefined
window.ioc.has(key: string): boolean
window.ioc.list(): readonly string[]
```

Lookup resolves by exact signature first, then by name alias.

---

## 20. Configuration Reference

| Key                              | Type          | Default                      | Description                        |
|----------------------------------|---------------|------------------------------|------------------------------------|
| `hc:nostrmesh:relays`            | JSON string[] | unset → `["wss://hypercomb.com"]` on every origin (loopback too, since 2026-10-12) | Nostr relay endpoints (override wins) |
| `hc:nostrmesh:use-live-relay`    | `"0"\|"1"`    | (unset → the live relay) | `"1"` forces `wss://hypercomb.com` on any origin; `"0"` opts the page out (idles, no loopback) |
| `hc:nostrmesh:kinds`             | JSON int[]    | `[29010]`                    | Accepted event kinds               |
| `hc:nostrmesh:debug`             | `"0"\|"1"`    | `"0"`                        | Debug logging                      |
| `hc:nostrmesh:allow-loopback`    | `"0"\|"1"`    | `"0"`                        | Allow localhost relay connections   |
| `hc:mesh-public`                 | `"true"\|other` | (unset)                    | Master privacy switch. Mesh networking is OFF unless this is `"true"`. |
| `hc:nostr:secret-key`            | hex string    | (none)                       | Nostr private key (32 bytes hex)   |
| `hc:show-honeycomb:publisher-id` | UUID string   | auto-generated               | Persistent client identity for self-filter |
| `hc:nostrmesh:self-domain`       | string        | `""`                         | Operator's own domain (e.g., `wss://jwize.com` or `jwize.com`). When set, the content broker advertises this domain in every response so requesters accumulate it into their HTTP-direct address graph. Empty for non-host clients. |
| `hc:community:domains`           | JSON string[] | `[]`                         | Operator's trusted-community domain list. Drives HTTP-direct fetch ordering: community-trusted domains are tried before mesh-learned ones, even when not witnessed for a given sig. See Section 21. |

---

## 21. Content Broker Protocol

The content broker is the on-demand fetch primitive for sig-addressed content (layers, resources, dependencies). It rides alongside the cell-exchange protocol (Section 14) on the same Nostr relays but uses distinct event kinds and is layered for a different purpose: cell-exchange is location-keyed and pushes presence; the broker is signature-keyed and pulls bytes.

### 21.1 Two transports, one API

The broker exposes a single public method, `fetchBySig(sig, type, timeoutMs?)`. Internally it composes two transports in fallback order:

1. **HTTP-direct** (preferred, all types) — fetch from the operator's own HTTP content endpoint and from learned/community domains. First verified-bytes wins.
2. **Nostr mesh broker** (layer-only fallback) — broadcast a sig request on the Nostr relay; any peer with the bytes can respond.

Per the doctrine in `memory: project_public_navigation_lineage_filter.md`:

> Mesh transports LAYER SIGS ONLY — layers are tiny directories; resources / deps / bees / blobs travel via direct HTTPS fetches to the domains the mesh told you about.

Resources and dependencies have NO mesh **broker** fallback. If HTTP-direct can't find them, the call returns `null` and the caller retries on next access (by which point new domains may have been learned via subsequent layer fetches).

> **Caveat — the broker is byte-clean, the swarm is not.** The *content-broker* mesh (kinds 20400/30401/20402) carries **layer sigs only**; resource and dependency bytes never ride it. But that is not the only mesh traffic: the separate **swarm-preview** path (§3.2) still relays image bytes inline — kind **30201** carries up to 256 KB of base64 image data on the relay so a peer can preview a shared tile before adopting it. So "no bytes on the mesh" is the broker's invariant, not the whole network's. The durable, verified transport for resource bytes remains HTTP-direct (§21.2).

### 21.2 HTTP-direct: candidate URLs

The operator's HTTP host serves every content-addressed blob at a bare-sig URL, regardless of type (§21.10):

```
https://<domain>/<sig>
```

These are static fetches with no auth. Each candidate's bytes are SHA-256 verified against the requested sig before being returned — bad bytes are dropped and the next candidate is tried. The fetcher already knows the type from the referring context, so it does not need a typed path.

> **Legacy-URL fallback:** fetchers try the flat `/<sig>` URL first, then fall back to the legacy typed URL shape (`/__layers__/<sig>.json`, `/__resources__/<sig>`, `/__dependencies__/<sig>.js`) — live Azure/CDN content stays old-layout until the next deploy, and old clients keep working because old content remains. New builds emit only flat sig-named files; the typed URLs exist purely to read already-deployed legacy content.

### 21.3 HTTP-direct: candidate ordering (binary in-community trust)

Domains are tried in tiered order:

| Tier  | Source                | Always tried? | Notes |
|-------|-----------------------|---------------|-------|
| 0     | Self-domain           | when set      | `localStorage['hc:nostrmesh:self-domain']` — operator's own machine |
| 1     | Community-trusted     | always        | `localStorage['hc:community:domains']` (JSON array). Tried even without mesh witness for the sig — endorsement carries weight on its own |
| 2     | Mesh-learned          | only if witnessed | Domains observed in prior response `domain` tags for this sig |

Within a tier, insertion order. This bounds the time wasted on adversarial mesh advertisements: a malicious peer flooding fake `domain` tags can only push their host into Tier 2, never ahead of community-trusted hosts. SHA-256 verification of returned bytes remains the absolute backstop.

Future refinements (graph-distance, overlap-count, explicit-endorsement) layer on top by re-ranking inside the community tier without changing the binary in/out gate.

### 21.4 Mesh broker: wire shape (layer-only)

| Kind  | Purpose                                                                 | Tags |
|-------|-------------------------------------------------------------------------|------|
| 20400 | Fetch request                                                           | `[["x", "<ask channel>"], ["d", "<sig>"], ["t", "layer"]]` |
| 30401 | Fetch response (parameterized-replaceable)                              | `[["d", "<sig>"], ["t", "layer"], ["expiration", "<unix-secs>"], ["domain", "<host>"]?]` |
| 20402 | Fetch cancel (cooperative cancellable broadcast)                        | `[["d", "<sig>"], ["expiration", "<unix-secs>"]]` |

- **Request** content is empty; sig + type travel as tags. Asked on the ROOM's ask channel, `sign("broker:fetch\0" + room + "\0" + secret)` — derived like the lifecycle and presence channels, so only the room's members can name it (2026-10-07). An ask names what the room is looking at (a visuals ask names its composed location), so the old well-known word `broker:fetch` was a directory of every room's addresses for anyone on the relay. A tab that is not joined to a room asks nothing over the mesh; its bytes come from hosts. Cancels (20402) travel the same channel.
- **Drain of the word.** Builds before the room channel ask and listen on `broker:fetch`. A joined tab still listens there (and answers), and once it has heard an older build ask there in the last 10 minutes it also asks there, adding `["asked", "room"]` — a current holder skips a copy so marked, having heard it on the room channel. A relay with the address gate (§21.4a) delivers the word only between connections that beaconed the same lifecycle zone and replays nothing on it.
- **Response** content is base64 of the bytes. Responder MAY include zero or more `["domain", "<host>"]` tags advertising themselves and other hosts they know serve this sig — receivers accumulate these into the address graph for future HTTP-direct queries.
- **Cancel** is published by the asker once a sig has been resolved with verified bytes. Other peers preparing a response for the same sig abort before committing bandwidth. Two things make this converge rather than merely hope to (both 2026-09-19): a participant's relay filter MUST admit kind 20402 alongside 20400/30401 — the swarm's `configureKinds` omitted it, so every cancel was dropped and N holders published N copies; and holders **stand down in tiers** before committing: each ranks itself among the participants it has seen on the channel by mixing `(sig, pubkey)` into an ordering key; rank 0 answers at once, rank 1 after one cancel round trip (350 ms), everyone else after two. The first copy is never delayed, the worst wait (700 ms) sits inside the asker's 2 s mesh window, and only when both lowest-ranked participants are non-holders does the crowd publish together. A quiet swarm (nobody else seen) waits nothing. Measured with `scripts/drive-swarm-scale.cjs` (one browser process per participant).
- **Type tag**: the responder serves `t=layer` and `t=resource` (resources re-opened 2026-08-20 — a live peer's pictures must paint for the zone with them). `t=dependency` is silently dropped — code stays HTTP-direct only.
- **Chunked responses** (2026-09-20): one event carries at most 192 KB of raw bytes (base64 inflates by 4/3 and the event must fit the relay's 512 KB `max_message_length`). Larger bytes, up to 8 MB, travel as an ordered run: chunk *i* of *n* carries `["c", "i/n"]` and its own d-tag `<sig>#i` — each chunk keeps its own replaceable relay slot while the `x` tag (the channel the asker subscribes on) stays the bare sig. The asker assembles a run per responder, keeps its clock alive while chunks arrive (60 s hard bound), and sha256-gates the concatenation exactly like a single-event response. Runs from different responders never mix; a cancel that lands mid-run stops the rest of it. Tile pictures should not need this: the stored small picture is the canonical 346×400 WebP (`hex-capture` `TILE_PICTURE_SIDE`), tens of KB, at every writer — editor, drop, link, substrate, assistant. Chunking is for what predates that and for other resources.

### 21.4a The relay's address gate: only signatures are queried

Every REQ filter names its addresses — `#x` values that are 64-hex signatures, or exact event `ids` — or the relay answers `CLOSED` with a `restricted:` reason, replays nothing and routes nothing. A filter of kinds only, authors only, tags other than `#x`, or `{}` is a scan, and a scan of a meeting point is every room's directory. Malformed filters (a non-array `kinds`, non-string tag values, a negative `limit`, more than 10 filters or 256 addresses) answer `CLOSED invalid:`. Replay reads an index from each address to the events held there, so a read costs the matches at its address, never the store. Two words are decided individually: `hc:live` (the liveness probe) answers `EOSE` and is never stored or routed; `broker:fetch` (§21.4, drain) is delivered only between connections that share a beaconed zone. NIP-11 says `limitation.addressed_reads: true`. A client does not retry a `restricted:` or `invalid:` CLOSED — the answer stands.

### 21.5 Response primitive: `{ bytes, domains }`

Every broker response carries both:
- **bytes** — synchronous payload; the requester verifies via SHA-256 and persists to local store
- **domains** — zero or more `domain` tags accumulated into the receiver's address graph

Both halves serve different timescales. `bytes` is for now (verify + hatch the egg); `domains` is for later (accumulate addresses for future direct queries). A host that responds with `bytes` AND advertises itself via a `domain` tag teaches the requester to bypass the mesh next time and go HTTP-direct.

Silent-when-stale: hosts only respond if they have the bytes cached and the request hasn't been cancelled. The act of responding IS the freshness gate.

### 21.6 Content verification

The requester computes SHA-256 of the response bytes and compares to the requested sig:

```
expected = sig
actual   = lowercase(hex(SHA-256(bytes)))
accept   = (actual === expected)
```

Mismatched bytes are discarded silently and the broker keeps waiting (until timeout) for a valid responder. Combined with parameterized-replaceable response storage at the relay, the broker guarantees:

- No fetch ever returns bytes that don't match the requested sig
- No "winner takes all" failure mode — slow honest responders still get a chance
- Cache amplification across the swarm: every verified response becomes the responder's new local copy, so they can serve future requesters for the same sig

### 21.7 Operator domain as HTTP content host

The operator's relay binary (`hypercomb-relay/relay.js`) serves HTTP content alongside the WebSocket relay. Both share the same hostname:

```
https://<domain>/<sig>                 ← any content-addressed blob (§21.9 universal handler, §21.10)
https://<domain>/<sign(domain)>/000x   ← DESIGN TARGET: the domain's root markers (max = current root)
https://<domain>/<lineageSig>/000x     ← DESIGN TARGET: per-lineage sigbag markers
wss://<domain>/                        ← WebSocket relay endpoint
```

The root markers live in a **disconnected reference signature pool**: a scope folder named `sign(utf8(domain))`, holding only sigbag markers (`{ layer: <sig>, ... }` reference records). *Disconnected* — it is not referenced from any tree; *deterministic* — anyone computes the scope from the domain string alone, so there is nothing to discover; *uniform* — the address is identical on the domain's own host and on every mirror. Pool-of-meaning applied to the wire: the folder is the signature of "this domain's roots."

> **Status: the sigbag marker routes are a DESIGN TARGET, not the current build.** The shipped relay HTTP host serves the flat `/<sig>` heap and a `manifest.json` (keyed by `rootLayerSig`) for discovery; serving the sigbags (see [history-sigbag-as-root.md](history-sigbag-as-root.md)) has not yet replaced the manifest. There is no separate discovery index and no named meta routes: every folder is signature-named, and marker names (zero-padded decimal) plus sig names (64-hex) are the entire URL vocabulary. Treat the marker routes as the agreed destination, with `manifest.json` as the live mechanism in the meantime.

Build output (`hypercomb-essentials/dist/`) is copied to `hypercomb-relay/content/` by `hypercomb-essentials/scripts/copy-content.ts` on every build, so the operator's own machine is always serving the latest content their build produced. See `memory: project_domain_as_identity.md` for the full "host is a verb" doctrine.

> **Legacy-URL fallback:** the relay HTTP host serves the flat bare-sig form first-class and keeps answering the legacy typed paths (`/__layers__/<sig>.json`, etc.) plus `manifest.json` only so already-deployed old-layout content and old clients keep resolving — new builds publish flat sig files only. The retirement of `manifest.json` in favor of sigbag-max discovery (§21.9) remains the open target.

### 21.8 Daisy-chain federation (structural property)

The URL shape in Section 21.7 is **identical at every host**, and the signature universe is global. The combination produces a structural federation property: **adoption IS mirroring**.

When `jwize.com` adopts `sigX` from `alice.dev`:

1. HTTPS-GET `https://alice.dev/<sigX>` (flat sig endpoint, §21.10)
2. SHA-256 verify the bytes against `sigX`
3. Write to `jwize.com`'s local pool

From that moment, any peer asking `jwize.com` for `sigX` receives byte-identical content to what `alice.dev` would have served. The daisy chain forms with no integration code, no auth handshake, no registry entry — just the URL shape and the sig universe.

```
       sigX                             sigX                             sigX
alice.dev ────────── HTTPS-GET ──────── jwize.com ──── HTTPS-GET ──── carol.io
       │                                  │                              │
       └─ original capture                └─ adopted from alice           └─ adopted from jwize
                                            mirrors at /<sigX>
                                            serves to her community
```

Implications encoded in this protocol:

- **`hc:community:domains` is dual-purpose** — the same list names (a) hosts the broker trusts for HTTP-direct queries (Section 21.3 binary in-community gate), and (b) hosts the operator can choose to adopt content *from* (turning HTTP-direct query candidates into mirror sources).

- **Network resilience is automatic** — if `alice.dev` goes offline, every host that adopted any of her sigs continues to serve them. The community is a redundancy graph, not hub-and-spoke. The only way a sig becomes globally unavailable is if no operator anywhere has adopted it.

- **The DAG is the protocol** — operators form a directed "I feed from these hosts" graph. There is no central registry of edges; the graph is emergent from each operator's adoption choices. Walking the chain backward from any sig finds who adopted it; walking forward finds who they fed.

- **Overlap is the join** — where two hosts adopt the same sig, they structurally overlap on that sig. The overlap doubles capacity for that content (two parallel HTTPS sources) and connects the two operators' communities through the shared sig.

- **Federation is byte-copy, no protocol** — adding a feed source is just adoption. There is no separate "federate with alice.dev" handshake. The mechanism doesn't distinguish "I authored this" from "I adopted this from alice.dev" — both are "`jwize.com` has these bytes at this URL."

Provenance (who originally captured, who adopted from whom, who endorsed whom) is a separate concern, layered on top via the witness graph and community membership. The content itself is universally addressable; trust is per-operator.

#### 21.8.1 Subscription and co-hosting (upstream propagation)

§21.8 covers *downstream* flow — one-shot adoption, content pulled toward whoever wants it. The complementary direction is *upstream*: a subscriber tracks a producer continuously, so the producer's updates propagate up automatically.

**Subscription is the cross-domain form of lineage-pull.** Within one domain, changing a cell re-signs every ancestor to root (§21.11.2). Across domains it's the same mechanic: a parent domain authors an aggregate layer that references a child domain's root **by sig**, exactly like any child reference. When the child produces a new root, that child-sig changed, so the parent's aggregate must re-point and re-cascade. Subscription is the trigger that carries the child's new root up.

**Mechanism — reuses every primitive already defined:**

```
child.com commits → new root R → backed up + receipted (§21.11)
       ▼
child.com ANNOUNCES "latest root = R" on the mesh         (a layer sig + domain — §21.4 layer-only)
       ▼
parent.com (subscribed to child.com) receives R into a PULL QUEUE
       ▼
parent drains: GET each cascade sig + closure-minus-what-parent-has   (HTTP-direct, §21.11.2)
       ▼
parent verifies child's attestation signature (identity) + each sig (integrity)
       ▼
queue empty → parent now CO-HOSTS child.com up to R
       ▼
parent (if it has parents) announces ITS new root → propagates up
```

**The pull queue is the mirror image of the §21.11 push queue** — same primitive, opposite direction:

| | Push queue (§21.11) | Pull queue (subscription) |
|---|---|---|
| Direction | authoring → your own host | subscribed child → parent |
| Fed by | your commit's cascade sigs | child's announced cascade sigs |
| Drains by | `PUT` each layer | `GET` each + closure delta |
| Per-item confirm | receipt = host serves it | verify = sig matches + stored |
| Loop closes when | queue empty → "backed up" | queue empty → "caught up", now co-hosting |

So the queue is the universal sync unit; **direction is the only difference between backing up your own work (push) and mirroring someone you follow (pull).**

**Subscription = co-hosting.** Once the parent has drained the pull queue, `parent.com/<sig>` and `child.com/<sig>` return byte-identical content. The parent is now a full replica. This produces **replication-follows-interest**: every subscriber is a new origin, so popular content accumulates replicas organically (every aggregator that subscribes becomes a mirror) while niche content is hosted by exactly whoever cares. The subscription graph IS the replication topology — no central replication policy.

**Hosting ≠ attesting.** Co-hosting spreads *bytes*, not *identity*:

| | What it is | Who can do it | Spreads how |
|---|---|---|---|
| **Hosting** | serving bytes at `your.com/<sig>` | anyone | permissionless, replicable |
| **Attesting** | authoring + signing a root | only the domain's key | identity-bound, cryptographic |

A reader pulling alice's content *from jwize.com* still verifies alice's attestation signature — so jwize is a **replica, not an impersonator**. You can't fake being alice by hosting her bytes; you can only relay them, and the signature is checked regardless of relay. Hosting stays cheap and spreadable (resilience); identity stays a signature (trust).

**Disconnected root pools are the multi-tenancy.** A subscriber grows sibling root pools at its content root — each a signature-named scope (`sign(domain)`), disconnected from the host's own tree:

```
jwize.com/
  <sig> files              ← flat content bucket (own + co-hosted bytes, deduped by sig)
  <sign(jwize.com)>/000x   ← own root markers (disconnected reference pool)
  <sign(alice.dev)>/000x   ← alice's root markers, mirrored via subscription (co-hosted)
  <sign(bob.io)>/000x      ← bob's, likewise
```

A reader who knows a domain computes `sign(alice.dev)` and probes `jwize.com/<sign(alice.dev)>/000x` to get alice's current root as jwize mirrors it — no index file, no named folder; the pool's presence IS the advertisement, and the marker content still verifies against alice's key (hosting ≠ attesting, above).

**Other properties:**
- **Deliberate redundancy** — §21.8's resilience was incidental (someone happened to adopt); subscription makes it intentional (a parent commits to mirroring a child, guaranteeing survival if the child goes offline).
- **Address-graph density** — each co-host is another domain that serves the sig, another fallback in the `{ bytes, domains }` cascade (§21.5). Interest → co-hosts → resolution redundancy.
- **Cycle-safe** — mirroring a child's content is *pool growth*, not a root change; it doesn't re-sign the parent's own authored roots. So A↔B mutual subscription converges and goes quiet; only deliberately authoring an aggregate layer creates a new root.
- **Cost is bounded** — opt-in (you chose to subscribe), content-addressed (a sig shared across subscriptions stored once), GC-able (stop subscribing → unreferenced sigs collectable). Serving-what-you-mirror is the default; private backup-only mirroring is an access-control layer on top.

### 21.9 Host filesystem layout

> **Superseded — see [history-sigbag-as-root.md](history-sigbag-as-root.md).** The typed-pool layout (`__layers__/`, `__bees__/`, `__dependencies__/`, `__resources__/`, `__roots__/<domain>/`) and the typed-path read endpoints are the legacy model. The agreed model is a **single flat content bucket** (one `<sig>` file per artifact, no type subdirs) plus **sigbag markers** at the root and at each lineage (`0000`, `0001`, … where the max marker IS the current root + attestation in one).
>
> Three retirements: `__roots__/<domain>/<sig>` collapses into the root-level sigbag (the max marker is the root + attestation; no separate pool). `__history__/<lineage>/<NNNN>` collapses into per-lineage sigbags (same shape, one level down). `manifest.json` is retired — discovery is the sigbag listing. The HTTP routes survive but reduce to `GET /<sig>` over the flat bucket and `GET /<sigbag-id>/000x` for marker reads.
>
> The §21.10 flat-`/<sig>` URL surface, the §21.5 `{ bytes, domains }` response primitive, the §21.6 sha256 content verification, and §21.11/§21.12 push semantics all remain valid in the unified model.

### 21.10 Flat sig URLs and immutable caching

The read endpoint for any content-addressed blob is a **bare signature** — no type prefix, no extension:

```
https://<domain>/<sig>
```

This drops *both* the extension (`.json`/`.js` — build-tooling residue) *and* the type prefix (`__layers__/` etc. — retired everywhere: internal storage is flat sig files plus `sign(meaning)` pools, never typed dirs, §21.9/§12). The URL commits to nothing but the sig. Content-Type comes from the host's in-memory index (§21.9); the consumer also knows the type from the referring context (a sig in a layer's `bees[]` is a bee), so neither side needs the URL to carry it.

**Why bare-sig URLs are the right address:**

- **The address IS the identity.** Sig is the universal name; prefix and extension were both redundant metadata.
- **Format-agnostic.** If a blob's representation evolves (JSON → CBOR → MessagePack), the URL never moves — the bytes change, so the sig changes, but the *scheme* of the address is stable.
- **ESM still loads.** `import('https://host/<sig>')` evaluates as a module when the host returns `Content-Type: application/javascript` (which it does for bee/dep sigs, resolved by pool). The loader doesn't require a `.js` in the URL.

**Immutable caching — the built-in CDN.** A sig is the SHA-256 of the content, so `<domain>/<sig>` is an **immutable URL by construction**: the bytes there can never change. Serve it with:

```
Cache-Control: public, max-age=31536000, immutable
```

and every cache layer holds it forever with zero invalidation logic — browser cache, service worker (cache-first, no staleness risk), reverse proxy, and the CDN edge. This is the same content-hashed-asset trick the modern web already uses (`app.a3f4b2.js`), applied *universally* because every blob already is its hash.

**This is what makes home-hosting scale.** The weakness of running `jwize.com` off a home machine via Cloudflare Tunnel is residential upload bandwidth. But with immutable `/<sig>` URLs, **Cloudflare's edge caches every blob after the first fetch** — the home machine serves each unique sig once, globally; the edge serves the millions of repeat reads. The home box becomes an origin-of-last-resort, not a bottleneck. The grid doctrine (everyone hosts their own domain) only works at scale *because* the URLs are immutable. It is load-bearing, not cosmetic.

**The only mutable surface** is the *next marker's existence*. Marker files themselves are append-only — once `000x` is written its content never changes, so markers are immutable-cacheable like everything else. The single revalidating request in the whole protocol is the probe for `000(x+1)`: a 404 that eventually becomes a 200. Perfect split: one uncacheable existence check pointing at otherwise-forever-cacheable content. There is no `manifest.json` (retired in favor of sigbag-max discovery) and no named meta routes; markers (`000x`) are the sole non-sig paths.

### 21.11 Host sync — continuous backup, cascade queue, receipts

hypercomb.io is the **authoring** surface; the operator's host is the **backup + serve** surface. Sync is one-way push (browser → host), continuous, and acknowledged by receipts that close the loop back to the authoring surface.

#### 21.11.1 Save / branch / restore model

- **Root (HEAD)** — the live state. Advances on *every* change. Continuously backed up to the host. The latest is always pushed; you never depend on a manual save to avoid loss.
- **Branch** — a *named freeze* of the root at a moment. `save as branch v1` (from DCP or the host domain) appends a **tagged marker** — `{ layer: <currentRootSig>, tags: ["v1"] }` — to the root pool (§21.7). Immediately after: root == v1. Keep working: root advances, v1 stays frozen; changes accumulate. A consumer resolves tag T to the highest-indexed marker carrying T (default view = max marker = HEAD); re-tagging is appending a newer marker with the same tag — pointing anywhere, including an older layer — so promote/rollback/channel switching are ordinary appends with the audit trail built in. Tags ride the signed marker bytes, so they are attested by the domain key like the root advance itself, and they never touch layer content (the layer's sig is unchanged — metadata stays sidecar).
- **Restore** — moving HEAD back to a branch's root. Realized as a **"Make HEAD"** append (see the linear-history model): new ops are appended that bring the live state to equal the branch's root. History stays linear and append-only — restoring is a forward entry, never a truncation or fork.

A "branch" here is a **name on a merkle root**, not a fork in the op-history. The history remains one linear chain; only the *labels* branch. This is consistent with the linear-append-only history model.

**Restore guard.** Restoring moves the active line back. Changes since the last save aren't erased — they remain in the layer pool and the linear history — but if the current root wasn't *named*, it becomes orphaned: retained yet unreachable by label, findable only by scrubbing the timeline. So before restore: either **save current as a new branch** (keep it reachable by name) or **explicitly discard**. "Lost" means lost-from-the-active-line, never physically deleted — the append-only invariant holds.

#### 21.11.2 The sync unit is a cascade chain, not one layer

Layers reference their children by signature, so changing one cell re-signs that cell's layer, which changes its parent's bytes (the parent holds the child's sig), which re-signs the parent — up to the root (lineage-pull). **One user action re-signs every ancestor on the path to root:**

```
edit cell C at depth 4  →  new sigs for [L_C, L_3, L_2, L_1, ROOT]   (5 layers from 1 action)
```

One commit marker per action (the commit is atomic), but the commit yields a *chain* of new layer sigs. All are real intermediate state; all must reach the host.

**The push set = the new root's transitive closure minus what the host already holds.** The discriminator is not "layer vs resource" — it is "does the host already have this sig?":

| Kind | Pushed? | Why |
|---|---|---|
| Cascade layers | **always** | every ancestor re-signs → new sigs by construction → host can't have them yet |
| Newly-authored resource (pasted image, new blob) | **yes** | new bytes → new sig → not yet on host |
| Resource merely *referenced*, not added | **no** | sig already exists on host; content-addressing dedups it |
| Dependencies (bee/namespace bundles) | **no** | package-level, immutable, shipped at install |

So the rule is **push what the host lacks**, and "cascade-layers-plus-any-new-resources" falls out of it automatically. Dedup makes re-use free: reference the same image in ten tiles → push it once; the other nine references resolve to a sig the host already serves. How "new vs already-there" is known: the receipt-maintained known-on-host set. Any sig in the new root's closure not in that set is enqueued (layer or resource); anything already receipted is skipped.

**Channel distinction.** This is the sync/push side — HTTP PUT to *your own* host. It is separate from the mesh, which carries layer sigs only (§21.4); resources travel HTTP-direct on the *pull* side. Pushing a new resource to your host over HTTP does not touch the mesh, so there is no conflict with layer-only-mesh. Backup ≠ broadcast.

#### 21.11.3 Durable local queue + receipts

```
commit → cascade yields [L_C, L_3, L_2, L_1, ROOT]
       ▼
enqueue all sigs to a DURABLE local queue (OPFS-backed; survives offline + restart)
       ▼
drain (bottom-up): PUT each layer to the host
       ▼
RECEIPT per layer = confirmed read-back (host serves the sig, HEAD 200) — NOT "PUT returned 200"
       ▼
clear a queue entry only on its receipt; retry until received
```

**Receipt = confirmed read-back, never a bare PUT 200.** A `PUT` returning success does not mean the bytes are serving — proven by the deploy-pipeline silent-drop (blobs that 404'd after a "successful" upload). The queue entry stays open until the host actually serves the layer. Nothing is fire-and-forget.

**Two granularities:**

- **Per-layer receipts** — the queue's internal completeness tracking.
- **Root receipt** — the user-facing answer to "you got my latest update?" Because a branch attestation is gated on all cascade ancestors being present, a confirmed root sig *implies* the whole chain landed. The root receipt is the single "backed up" signal.

#### 21.11.4 The loop closes at hypercomb.io

The receipt must reach the authoring surface — an open loop is the silent-drop failure mode. The HostSync drone receives the confirmed read-back and `emitEffect('sync:state', { root, status })`; UI components `onEffect` it. EffectBus last-value replay means a panel mounting later still sees the current state.

Two distinct confidence levels surface:

- **Saved locally** — OPFS commit, instant, always true.
- **Backed up** — host receipt confirms it *serves* the latest root.

```
queue draining, root not yet confirmed   → "syncing…"
root receipt received                      → "backed up to <domain>"
queue stuck (offline / no receipt)         → "pending — not yet backed up"
```

#### 21.11.5 Branch-attestation gate

`save as branch` may only attest a root once its *entire closure* is receipted — all cascade layers **and** any newly-authored resources the root transitively references (queue drained for that root). Otherwise the attestation would point at a root whose ancestors or resources aren't fully present on the host. Empty queue is the green light.

The same drain gate governs **announcing to subscribers** (§21.8.1): once the root receipt closes the loop, the operator announces "latest root = R" on the mesh so subscribed parents feed their pull queues. Never announce a root whose closure your own host can't yet serve — backup → receipt → announce, in that order. The push queue (this section) and the subscriber's pull queue (§21.8.1) are the same primitive pointed in opposite directions; the announce is the handoff between them.

#### 21.11.6 Reconciliation on reconnect

"You got my latest update?" is also asked proactively on reconnect/startup:

```
hypercomb.io → host: "latest root you hold for <domain>?"
  host behind  → drain the queue (push the gap)
  host equal   → fully synced
  host ahead   → another device pushed → pull (sync's read side)
```

The same handshake, on a timer/reconnect rather than per-commit. This is what makes multi-device safe: each authoring instance reconciles its latest root against the host, and the receipt is the shared truth.

#### 21.11.7 Offline accumulation policy

Ten rapid offline changes produce ten cascades; early intermediate roots are superseded by reconnect time. Two policies:

- **Push them all** (default) — every committed state recoverable; honors time-travel + append-only; more receipts.
- **Coalesce** (opt-in) — push only layers reachable from states you keep; fewer pushes, loses fine-grained scrub points between offline edits.

Default is push-them-all, matching the durable-pool posture. Coalescing is opt-in compaction, same stance as GC (§21.9).

### 21.12 Write contract and authorization

> **Status: DESIGN TARGET, not current build.** The `PUT /<sig>` content path and the marker-append path described here specify the agreed write contract. The running build enforces sig-addressed hash-verified PUTs behind an authorized-writer set, but not yet the marker-append rules (which depend on the domain↔key binding, §21.13, itself a design target).

§21.1–21.11 specify reading, resolving, and the *flow* of pushing. This section pins how content is actually accepted **onto** a host. There are two write paths, with different trust:

```
PUT /<sig>                    → store a content blob (layer/bee/dep/resource)
PUT /<scope>/000x             → append a sigbag marker (root advance for that scope)
```

**Content PUT is self-verifying.** On `PUT /<sig>`, the host computes `sha256(body)` and **rejects unless it equals the URL sig.** You cannot forge a sig without breaking SHA-256, so the bytes authenticate themselves — the host never has to trust the *content* of a PUT, only check the hash. Idempotent by construction: the same sig is the same bytes, so a re-PUT is a no-op (or an identical overwrite). This is why mirroring/adoption is safe — a host storing bytes pulled from anywhere can verify them locally before serving.

**Marker append is identity-verified.** Markers are positional (`000x`), not sig-named, so the hash cannot authenticate them — the *writer* must. On `PUT /<scope>/000x` the host (a) rejects unless `x` is exactly max+1 for that scope (append-only, no gaps, no overwrite), and (b) verifies the marker content's `signature` field against the scope's domain key(s) per §21.13. A marker advancing `alice.dev`'s root is rejected unless signed by a key alice.dev has published. This is what enforces **hosting ≠ attesting**: anyone can store alice's *bytes*, but only alice's key can advance alice's *root*.

**Who may write (storage authorization).** Storing bytes consumes the host's disk, so the *inbound* write path is gated by an **authorized-writer set** — pubkeys the operator permits to PUT, configured on the host:

- **Browser → own host** (the §21.11 backup): the operator's own device keys are authorized writers. Each PUT is signed by (or the session authenticated as) an authorized writer. This is the only path that needs inbound write-auth.
- **Host → own pool** (co-hosting via subscription, §21.8.1): the host *initiated* the pull, so it writes to its own pool with no inbound auth — there is no untrusted writer, just the host fetching what it chose to mirror.

So content-integrity is permissionless (the hash proves the bytes) while disk-write is permissioned (the authorized-writer set proves the *writer*). The two are orthogonal: a bad actor can neither forge bytes (SHA-256) nor fill your disk (writer auth) nor impersonate a domain (§21.13).

**The write isn't done until it serves.** Per §21.11.3, the receipt is confirmed read-back, not a PUT 200. So the write contract is *accepted, stored, and serving* — a host that returns 200 but can't subsequently serve the sig has not fulfilled the write. (This is the deploy silent-drop lesson made part of the contract.)

### 21.13 Domain ↔ key binding (the trust root)

> **Status: DESIGN TARGET, not current build.** The key-in-the-bag publication and the marker-verification flow below are the agreed trust-root design. The running build does not yet verify marker signatures against a domain-published key set; the mesh today is **plaintext JSON** (the `x`-tag sig is visible in the clear — there is no AEAD on the wire yet). Read this section as the destination for identity verification, not a description of shipped confidentiality or signature-checking.

Marker verification (§21.8.1, §21.12) reduces to one question: *given a marker advancing `alice.dev`'s root, signed by key K, how does a verifier know K is legitimately alice.dev's?* The answer uses the web's existing two-factor identity — **a signature proves you hold the key; DNS + TLS proves you control the domain** — and binds them by having the domain publish its keys **inside its own sigbag**, read over its own TLS. There is no named key endpoint; key material is content like everything else:

- The domain's root pool (`sign(domain)`, §21.7) opens with marker `0000` carrying the domain's authorized key(s) (directly, or as a sig pointing to a key record in the flat bucket).
- Rotation is a later marker that updates the authorized set — append-only, so the rotation history is itself auditable.
- A verifier learns the key set by reading `https://alice.dev/<sign(alice.dev)>/000x` — served over TLS *for alice.dev*, so the CA + DNS system vouches that "alice.dev asserts these are its keys" (trust-on-first-use from the domain itself; thereafter mirrors' copies verify against it).

No separate PKI is introduced — the binding rides on the same TLS that already authenticates the domain. Verification of a marker (from any host, including mirrors) is then:

1. Read the marker's scope domain (alice.dev) and `signature` (by K).
2. Read alice.dev's current authorized key set from her own bag over TLS (cached; refreshed when a key-bearing marker appears).
3. Confirm K is in the authorized set at that point in the chain.
4. Verify the marker signature with K.

Two independent attestations now agree: DNS+TLS says alice.dev endorses K, and K signed the root advance. Only when both hold is the marker trusted.

**Properties:**

- **Key rotation** — alice.dev appends a key-bearing marker. *Old* markers signed by a retired key stay valid (append-only, position-immutable); *new* markers use the new key. Validity windows are possible, but the minimal form is just "current authorized keys as of the latest key-bearing marker."
- **Survives key loss** — because the binding is anchored in *domain control* (DNS/registrar), a lost signing key is recoverable: you still control alice.dev, so you append a new key marker. This is exactly why domain-as-identity is more durable than pubkey-as-identity — the key can rotate under a stable name.
- **No mutable route needed** — markers are immutable once written; the only revalidating request remains the next-marker probe (§21.10). The key set changes only when a new marker appears, so key freshness rides the same probe that update detection already performs.
- **Composes with community trust** — `hc:community:domains` (§21.3) names the domains a verifier trusts; this binding resolves each trusted *domain* to the *keys* whose root advances it will accept. The trust graph is domain-keyed; the key binding is the domain→key lookup underneath it.

With this, the two verification primitives that the whole protocol rests on are both pinned: **content is verified by hash** (SHA-256, §21.6/§21.12) and **identity is verified by domain-published key over TLS** (§21.13). Everything else — resolution, federation, subscription, co-hosting, sync — is consequence.

### 21.14 Branch-closure hosting — the completeness standard

**The standard: a domain that serves a branch's merkle root serves the root's entire transitive closure.** Every sig reachable from the root through layer ref slots — child layers (`cells`), resources (`properties`, `notes`, `decorations`, `qa`, any future slot), bees, dependencies — resolves at the same host, at the same flat `/<sig>` address (§21.10), deduplicated by "does the host already hold it."

This collapses resolution from a per-sig search problem to a one-host walk. Knowing a branch's root **and** one domain that serves it is sufficient to materialize the whole branch: fetch the root, parse refs, fetch refs from the same host, recurse. Per-sig host discovery (the broker's tier cascade — self-domain, community, mesh-learned, fallback, §21.3) remains as the **fallback**, not the default. In practice this eliminates nearly all of the time spent finding content; the cascade handles the residue (host drift, partial outage, a non-conforming host).

The invariant cannot be *proven* from outside — it is a hosting **contract**, enforced mechanically where the bytes originate and assumed optimistically where they are consumed:

**Publisher side (enforcement):**
1. **Closure staging** — when a layer enters the host-sync queue, every sig it references is staged with it (children recurse). A layer's receipt proves *that sig* serves, never its refs, so the closure walk runs even for receipted layers.
2. **Receipt = confirmed read-back** (§21.11.3) — a sig counts as hosted only when the host *serves* it.
3. **Receipt re-verification** — receipts are caches of the host's holdings, and holdings drift; a receipt about to suppress a push is re-checked (HEAD, once per session) and revoked on the host's own 404. The closure self-heals.
4. **Announce gate** (generalizes §21.11.5) — a root is advertised, attested, or handed off (adopt links, mesh announcements) only after its closure is fully receipted. Never name a root your host can't yet serve in full.

**Mirror side (propagation):** adoption and subscription mirror *closures*, not roots — adopting a branch pulls and re-serves everything reachable from it. The daisy-chain (§21.12, domain-as-identity) therefore preserves the invariant: every conforming mirror is itself a complete host for the branch.

**Consumer side (assumption):** a resolver MAY treat the root's known host as the source for the entire closure — and SHOULD seed its address graph accordingly: each verified layer fetched from host H attributes H to every ref the layer carries, so the subtree's fetches go straight to H without rediscovery. A miss inside a presumed-complete closure is the *signal* of non-conformance: fall back to the tier cascade, and treat the sig as an egg if no endpoint answers. sha256 gates every byte regardless of which host supplied it (§21.6) — the standard optimizes *time*, never *trust*.

One sentence captures it: **the root sig is the address of everything beneath it, and the root's host is where everything beneath it lives.**
