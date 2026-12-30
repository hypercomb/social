# Invite links

**Status:** built 2026-12-29, not deployed. The AI part is off on every host
until its operator turns it on.

jwize, 2026-12-29: *"a link should unlock ai (delegated) and the ability to
post into the hosts share directory for them to vet and publish if they
like."*

One link, the same shape on every host; only the domain and the code differ:

    https://<the page>#post=<record>~<nonce>

The part after `#` is never sent to a server by a browser. It is the
invitation itself: whoever holds the link holds what it allows.

## What the link allows

| | Allowed by | Ends |
|---|---|---|
| Post to the owner's Waiting list | the pool being open (`entries:<H>`) | when the owner stops it, or after 31 days |
| Ask the host's AI in the chat | `entries-ai:<H>` in the same index, **off until the owner presses it** | with the pool, or when the owner turns it off |
| Publish anything | nothing: only the owner publishes, with their own key | |

The list is an open entry pool (`open-entry-pools.md`). Its desk document,
named in the owner's signed index, used to say the nonce in the open, so every
visitor could post. It now carries it closed (NIP-44) to the owner's own
devices, up to three, so each can read the list and show the link again. A desk
from before still reads as it did, until it ends. A client from before reads a
new desk as "takes nothing".

One link stands for one place at a time. Stopping it stops it for everyone who
has it. Giving two people limits of their own takes two places.

## The AI is a bypass

`POST /ai/chat` on the page's own host (`worker.js`, `aiChat`). Two strings go
up, `system` and `text`; one string comes back as `text/plain`. The request to
the model is built by the host, field by field: no tools, no files, no
addresses, no choice of model or length. Nothing in the question or the answer
is run, resolved or stored. The operator's API key never leaves the host. The
page takes the answer only as words for the parts it has (`heardFrom`).

Before the model is called, in this order:

1. `AI_LINKS` is `"1"`, `ANTHROPIC_API_KEY` is set, and the `AI` binding is
   there. Otherwise 503.
2. The request comes from the page's own origin, and is short enough.
3. The pool is open, its index names `entries-ai:<H>`, and its opener is one of
   the keys the host AI answers (`host-ai.md`).
4. The cost, at its largest, fits what is left today for this visitor
   (`AI_VISITOR_DAILY_TOKENS`), this link (`AI_LINK_DAILY_TOKENS`) and the whole
   host (`AI_LINKS_DAILY_TOKENS`). It is reserved with a conditional write, so
   asks sent together cannot slip under a limit. A reservation is not given
   back.
5. A safety model on the operator's Cloudflare account (`llama-guard-3-8b`)
   says a plain yes to both strings. Anything else, its silence included,
   refuses. A visitor refused three times is refused for as long as the link
   stands.

A visitor is counted by a keyed hash of their network address, another at every
link; the address itself is not kept.

**What this does not do.** The judge lowers the risk of misuse and does not end
it: the operator still answers for what goes through their account. The
`Origin` check stops other sites' pages, not a program: a program with the link
can ask, within the same limits. People who share one network share one count.

The chat's AI fills in the page and answers how this works. It has no other
job, and says so: real work is for a person's own AI tool (below). The chat
says that an AI reads what is typed before anything is typed.

## Somebody with a host of their own

In their own hive they paste the link where they would type a domain to follow
(Following, or a celebration's Family sheet). The press then reads "Follow and send my
address". The reply is `{ "waiting:host": 1, event }`: their domain and this
pool's name, signed by their key, sealed to the owner like anything else sent
(`pools/waiting-host.ts`).

jwize, 2026-12-29: *"The domain notification should happen silently. You were
the one who shared the link so when they accept you should already expect it."*

So the owner presses nothing. While their hive reads the list it asks the
domain itself: its `/publications.json` or `/.well-known/nostr.json` must name
the key that signed, or a publisher there whose key list does. If it does, it is
followed and the reply leaves the list. If it names somebody else, the reply
leaves the list and nothing is followed. If it does not answer, it is asked
again another day. A reply cannot be used on another list, since the pool's name
is inside the signature.

It is an address a stranger wrote, so only a public name is asked, eight at a
time, each once a visit, and at most 200 are ever followed this way.

**Following** is a section of its own, an icon in the bar of a journal and a
celebration (`pools/following.ts`). It lists the hosts followed, which is the
same list the host directory shows, and says which follow back: those who
answered a link, written down in the pool `community:followers`. Each can be
followed or left there, and a domain or an invite link pasted in. One that is
left stays left: a host already written down is never followed again by itself.

## One starting point

jwize, 2026-12-29: *"one connection that the link helps you with gives you all
the instructions whether you're an app developer … or you're just a consumer"*.

Every name a host serves answers `/llms.txt`, plain text, the same on each: how
to take part, how to keep a copy and become a host, and how to build (files on
the computer first, then the hive, then live). It is the pool of meaning
`host:main`: ordered members at `/<sign('host:main')>/`, each naming one step by
its signature, each step its own bytes at `/<signature>` (`main-pool.js`). The
visitor page points to it with a `<link rel="alternate">`. It grants nothing.

## Turning the AI on

The operator, once: `ANTHROPIC_API_KEY` as a secret on the worker, `AI_LINKS =
"1"`, deploy. Then the owner, per link: Waiting, "Let the link open the AI
chat". `AI_LINKS = "0"` ends it everywhere.

## Not built

- Scan, point a domain, go live: a host set up from the link, on a temporary
  address first. See `hosted-tenants.md` and `domain-claim.md`.
- One press that turns a hosted person off and on, with everyone hosted under
  them, and moving them to another host.
- Followers who never answered a link: a host is not told who follows it.
- `/llms.txt` on a host run from a machine or as static files.
- An owner's own steps beside the shared ones.
