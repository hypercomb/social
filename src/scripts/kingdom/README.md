# Solomon’s Kingdom public game

[Explore Hexmere](https://solomons-kingdom.jwize.com/) or [open the designer](https://solomons-kingdom.jwize.com/#build).
The dedicated Cloudflare Worker serves the playable game and a single Hive pool.
It owns only the route in wrangler.toml. It does not update the parent domain’s
signed branch map, the general-purpose Hive worker or the main application.

## Publication

From src with workspace and blossom-worker dependencies installed, run
`node scripts/kingdom/deploy.cjs --test` to build in a temporary directory
and exercise two isolated Chrome profiles with the local Worker runtime.
Run without flags for a Wrangler dry run. With the authorized jwize.com
account, `node scripts/kingdom/deploy.cjs --publish` deploys the assets and
the Worker together. The SQLite Durable Object retains the current public
game data across deployments. The browser test
`node scripts/kingdom/test.cjs --live` intentionally makes two temporary
public contributions and withdraws them before exiting. Chrome must be installed.

## Player data

Saves and editor drafts are local to the browser. A fresh visitor has an
independent game signing identity kept in IndexedDB. No main Hive account
is required. Withdrawing a listing requires the original browser identity.
Withdraw public work before clearing site data.

Only a confirmed area enters the publication queue. The hosted adapter
batches offered atoms and the signed kind 30564 index for a conditional
write, with the preceding index ID signed into the request. The Worker
accepts only canonical `solomon:patch` pages and validated game stamps.
The pool address, signed indexes and content-addressed atoms are readable
with the standard Hive offered-pool reader. A withdrawal removes unreferenced
blocks for that signer and leaves an empty signed index for replay protection.
Other builders can keep copies. Discovery shows the latest 32 active builders
and the game limits its gallery to 256 distinct patches. Each browser may
manage up to 128 areas. Edits are rate limited to 30 per minute per IP.
