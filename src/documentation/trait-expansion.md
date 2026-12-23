# Trait expansion: data, behaviour, and the technologies they bring

**Status: principle from conversation, 2026-12-09 (jwize). Brought up to date
2026-12-23** against what was built and proposed since. Each section says which
of the two it is; the table near the end is the short form.

This page answers one question: what may a trait expand to, who draws it, and
who names what fills it. It sits on [traits.md](traits.md), which owns the
trait itself and its rungs. Where the two ever disagree, traits.md is right.

## Where it came from

jwize, 2026-12-09:

> "every run of hypercomb is just a signature install."

> "there's no restriction to the technologies you can use. It's just that
> they're side loaded if they're needed."

> "So the traits can expand to data but they can also expand to other
> behaviors. Isn't that enough since the behaviors can fill in the template."

> "So really the behavior defines the templating which could be custom."

> "we should be able to replace traits by swapping the tile code."

## The rule

**A trait is a word a creation leaves open. What fills it is a complete, signed
part, data or behaviour.** The word is the same either way. What differs is
what must be true before the part is used.

**A trait is not owed.** Most traits already have a working version, the
creation's own. A filler replaces it, and nothing replaces it by itself. A
trait declared `needs` has no own version, and until something fills it the
tile shows its silhouette. So an open trait is an ordinary state, not a failed
install.

What *is* all or nothing is a **package**: a selection of packages composes
whole or is refused (`applySelection`). The first version of this page ran the
two together.

## Who names the filler

Three records name signatures, and they answer different questions.

| Record | Answers | State |
|---|---|---|
| **The tile** | What fills this word here: a `trait:fill` mark, or a child named the word. Where the filler is code, the filling tile's settings carry the module's signature | Built; the module signature in the cigar journal only |
| **The configuration** | Which package fills each slot of a program, on this install | Proposed 2026-12-11, [configuration-not-adoption.md](configuration-not-adoption.md) |
| **The package root** | Which modules and namespace bundles the package carries | Built |

So a trait is replaced by swapping the signature its tile names. No code edit
and no package rebuild. A new version is a new signature.

## What each kind must pass

**Data** is checked against its signature and read as data. It is never
evaluated or mounted as markup, so it needs no publisher you follow. The
configuration design adds a typed shape to read it through, and drops any field
the shape does not name.

**Code** runs only by a route your hive already grants:

| Route | Where it runs |
|---|---|
| Yours, or signed by a publisher you follow, and accepted | in the hive |
| It meets your own safety requirements | sealed in a frame, never as you (proposed for configured parts) |
| Neither | nowhere: the version already there stands |

**It fails closed, to a version that works.** The journal does this today
(`decor/kit/trait-code/trait-code.ts`): the signature must be in your own bees
pool and not held in the brood, the bytes must hash to it, and the module must
carry the artifact mark and offer the right word in the right role. Anything
else, and the shipped artifact stands with a quiet notice.

**The kind is read from the part, never from a label.** A part whose closure
holds no bee and no dependency is data. The most a place will take belongs to
that place's contract (`carries: data` or `carries: code`, proposed), so a
place meant for content refuses a behaviour by name. It does not go on the
tile's `trait:want` record: a trait stays one word.

## Behaviour owns its templating

Whatever fills a trait brings its own way of drawing: HTML templates, tagged
literals, Pixi draw calls, a syntax nobody has written yet. The place it opens
in says what it provides and what is wanted back, never how it is drawn.

**The boundary that stays:** a behaviour chooses how it draws its own surface,
never how it reads the hive. Views share the grid engine, the same data source
drawn differently, never a private walk.

## Technologies

A technology arrives by signature when something needs it. Pixi is the running
example: it lives with the packages and `hypercomb-shim/host/check-pure.mjs`
refuses it in the harness.

**A part does not import it.** The first version of this page had each part
side-load its own. What was built is better: the place that opens a part
**lends** it the libraries. The journal's artifacts import no renderer and no
other artifact; the scene hands them Pixi. A part then depends on two things
only, the contract of the place it fills and core, so any combination of parts
composes and deleting one breaks no other. A part that needs something its
place does not lend carries it in its own closure.

## Names and signatures

An import by signature is immutable, so changing a shared module changes every
importer above it. That is why essentials' own bees still import by name, and
why an import map exists. Phase 4 of
[everything-is-a-beehavior.md](everything-is-a-beehavior.md) retires the map:
the build writes the signature into each import, and nothing is resolved from
browser storage any more. **Not built.** Parts do not wait for it, because they
import nothing but core.

## What this does not mean

- **Not a second mechanism for templates.** A trait is the placeholder.
- **Not numbered holes or a parts shelf.** A trait is a word.
- **Not a parent.** The filler stands alone and can fill other creations.
- **Not inline code.** A tile, a configuration and a data part hold signatures
  and values, never code.

## Where it stands

| Piece | State |
|---|---|
| Traits, own versions, needed traits, the fill, child, own and this-hive rungs | Built (`core/trait.ts`) |
| A trait's code swapped by the tile's signature, failing closed | Built for the cigar journal (`decor/kit/trait-code`); not general |
| Libraries lent to a part by the place it opens in | Built for the cigar journal |
| Packages composed and checked as a set | Built (`applySelection`) |
| Contracts, slots, `carries`, one configuration signature | Proposed, nothing built |
| Followed hosts as a rung for fillers | Not built |
| Import map retired | Not built (Phase 4) |

## What became of the four open questions

1. *How a trait says its kind.* Answered by the configuration proposal: the
   place's contract says the most it will take, and the part's closure says
   what it is.
2. *Whether a behaviour may fill a trait across hives without acceptance.* No.
   An unknown signature runs nothing and the working version stands.
3. *What the surface container is.* Still open in general. The journal's answer
   is that the scene lends one.
4. *Whether the resolution table is the root layer.* Replaced by question 1 of
   the configuration proposal: whether an instance names its configuration or a
   root minted from it.

**For jwize:** accept or change the configuration proposal, and say whether the
journal's swap-by-signature should become general. The second needs no new
theory, only its kit moved out of the journal.
