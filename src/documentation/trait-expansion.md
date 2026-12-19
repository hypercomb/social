# Trait expansion — one mechanism for data, behaviour, and the technologies they bring

**Status: decided in conversation, 2026-12-09 (jwize). Nothing here is built.**
This page is the mechanism under
[traits.md](traits.md) and the shape the behaviour syntax in
[everything-is-a-beehavior.md](everything-is-a-beehavior.md) would be written
against. It settles what a trait may expand to, who owns templating, how a
technology arrives, and what resolves a name to a signature.

## Where it came from

jwize, 2026-12-09, in one pass, from the hosts desk outward:

> "every run of hypercomb is just a signature install. It should be the minimum
> hosts package manner and start up otherwise."

> "It's just a signature install like everything else. If it's not it's some
> sort of hack."

> "there's no restriction to the technologies you can use. It's just that
> they're side loaded if they're needed."

> "So the traits can expand to data but they can also expand to other
> behaviors. Isn't that enough since the behaviors can fill in the template."

> "So really the behavior defines the templating which could be custom."

> "Basically if we can give a namespace or a signature I think we could just
> embed everything."

## The rule

**A trait is a declared capability. What satisfies it is a complete, signed
part.** Whether that part is data or a behaviour does not change the
machinery: the root names the signature that satisfies the trait, composition
validates the whole set, and the result seals into a signature of its own.

That is the entire model. A template slot is a trait. A namespace is a trait —
"something that provides this" — resolved by the root. A technology is reached
through the trait of whatever needs it. There is no second mechanism for
templates, no third for dependencies.

It expands to any depth. A behaviour that satisfies a trait may declare traits
of its own, and layers already compose recursively. No new machinery is needed
for that, because the gate already validates the composed set rather than each
part alone: `applySelection` re-runs every gate an install passes over the
composition — complete, runnable by this shell's core, and the sideways check,
no picked module importing a namespace the selection does not carry, refused by
name.

## One mechanism, two admission bars

The mechanism is uniform. The bar is not, and conflating them is the one way
this model opens a hole.

- **A data trait** needs the bytes checked against the signature. That is all
  it needs, because data cannot execute.
- **A behaviour trait** needs three more things: the sideways check, runnable
  by this shell's core, and the brood acceptance — nothing goes live that the
  participant has not accepted, and foreign code never runs as you.

**So the trait declares which kind it admits.** This is the guard, and it is a
declaration rather than a second mechanism. Without it the gate must infer the
kind from whatever turned up, which is a path where a slot meant for content
admits a behaviour and runs it with no acceptance step — the inline-code-in-input
hole ([inline-code-in-input-audit.md](inline-code-in-input-audit.md)) in other
clothes. With it, a data trait handed a behaviour is refused by name, the same
way a missing namespace is.

This is also why the two are not in tension in the first place: **a template
can be filled because filling data cannot execute; code cannot be filled
because filling code would execute.** Content is data, behaviour is signed
modules, and both are reached as traits.

## Behaviour owns its templating

Templating is not a system concern. Whatever satisfies a trait brings its own:
one behaviour draws with HTML templates, another with tagged literals, another
with Pixi draw calls, another with a syntax nobody has written yet. The system
knows traits and signatures and nothing else about how a surface is produced.

Two consequences, both wanted:

- **A trait contract declares what is provided, never how it is drawn.** The
  moment a trait leaks template shape it has chosen a templating for its
  satisfiers, and a framework has entered by the back door.
- **A templating syntax is itself a behaviour satisfying a trait**, so it ships
  as a package, is reviewed in the sandbox like anything else
  ([module-sandbox.md](module-sandbox.md)), and is adopted by being followed.
  Several can coexist. Nothing has to be right about the syntax up front, and
  no syntax is privileged by living in the shell.

**The boundary that stays:** custom templating means how a behaviour draws its
own surface, never how it reads the data. Views share the grid engine — the
same data source, drawn differently, never a private walk. Without that line,
"custom templating" becomes "custom data access", and every behaviour walks the
hypergraph its own way. Each behaviour therefore gets its own surface
container, so two differing templatings cannot trample each other; the
`::ng-deep` and style-budget workarounds in the current code are what the
absence of that container looks like.

## Technologies side-load

A technology is a dependency reached by signature when a trait's satisfier
needs it, and never otherwise. **Pixi is this already, in production:** every
Pixi import lives in essentials, never the shell, and
`hypercomb-shim/host/check-pure.mjs` refuses to package a `pixi.js` directory
into the harness at all — *"belongs to a package, not the harness"*. That is
not a special case built for Pixi. It is the general mechanism with one
instance running.

So a framework, if a package wants one, side-loads exactly like Pixi: only the
package that draws with it carries the bytes, nothing else learns it exists,
and a package that drops it takes nothing with it. There is no shell-level
framework decision to make, which is why "use what we like" is a sound position
and not a loose one.

One property comes free and is easy to miss: **the address is the content
hash**, so two packages side-loading the same technology resolve to the same
signature and share the bytes. Two packages on one version cost one copy; two
on different versions get both, correctly, without negotiation. An import map
has to work to fake that.

## The root is the resolution table

A signature import is immutable, which is the whole reason the alias
indirection exists today: embed `/<sig>` at every import site and updating one
shared dependency rewrites every importer, each importer's bytes change, its
signature changes, and the change cascades upward.

Hence **namespace or signature**, not signature alone:

- **Signature** where it should be pinned and sealed — vendor code, and
  anything a rescue must reach without asking anyone.
- **Namespace** where it should be swappable, resolved by the root.

The root is already that table: each pick's namespace dependencies come from
its own root, a namespace under two picks belongs to the deeper, and the trunk
supplies the rest ([packages-window.md](packages-window.md)). Making it the
resolution table outright is what retires the import map — which
`hypercomb-shim/src/import-map.ts` already says of itself:

> SHORT-LIVED BY DESIGN … Phase 4 of `everything-is-a-beehavior.md` retires the
> import map outright — once bee bundles import their dependencies by `/<sig>`
> URL rather than by alias, this whole file, the `index.html` localStorage
> replay and the one-time reload all delete together.

The table moving inside the signed package is the part that matters beyond
deleting three moving parts: today the map lives in browser storage, where a
compromised build can rewrite it. Signed and composed, it cannot be.

## What this does not mean

- **Not runtime assembly.** Composition happens once, at activation, and seals.
  Nothing runs with a slot unfilled: the set either resolves whole and is
  written, or it is refused. Were it otherwise, there would be no stable root
  for the sandbox to review, no way to verify what ran, and "foreign code never
  runs as you" would fail open instead of closed.
- **Not numbered holes or a parts shelf.** Placeholders are traits. A trait is
  a capability a complete part satisfies; a hole is a gap waiting for a value.
- **Not a private walk.** See the boundary above.

## Where the code stands today

| Piece | Today |
|---|---|
| Traits as marks, resolved by rungs | Built — `core/trait.ts` (`resolveTrait`), `trait-silhouette.ts` |
| Composition validated as a set | Built — `acquire.ts` (`applySelection`, the sideways check) |
| Technologies side-loaded by signature | Built, one instance — Pixi in essentials; `check-pure.mjs` keeps it out of the harness |
| Trait declares the kind it admits | **Not built.** The guard this page adds |
| Root as the resolution table | Partly — the root lists namespace bundles; imports still resolve by alias |
| Import map retired | **Not built** — Phase 4; `import-map.ts` is marked short-lived |
| Behaviour syntax written against this | **Not built** — the shape it would target |

## Open decisions (jwize's)

1. **How a trait says its kind.** A field on the `trait:want` record, or two
   distinct mark meanings. A field keeps one mechanism; two meanings make a
   mis-admission impossible to express rather than merely refused.
2. **Whether a behaviour trait may be satisfied across hives** without a
   separate acceptance, or always lands held in the brood first.
3. **What the surface container is** per behaviour — shadow root, Pixi
   container, or a declared surface trait — given that a behaviour brings its
   own renderer.
4. **Whether the resolution table is the root layer itself** or a named slot on
   it, which decides whether swapping one entry is a new root signature.
