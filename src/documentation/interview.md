# The interview: one chat for every app

> **status: decided 2026-12-24 (jwize); built for the cigar journal and the
> business card.** The shared part is `hypercomb-essentials/src/interview/`.

*jwize, 2026-12-23:* "chat can help us find people and create groups and
anything we need … and all should have this simple access to interview data
inputs for apps including both these."

*jwize, 2026-12-24:* "remember the app should always offer the [five] common
things it can do in the chat including list all options which show up (one per
line) as clickable starting points. And of course just like any other AI chat
you can just use the chat to do everything".

## What a person meets

1. **Five common things, then "List all options".** The chat opens on them,
   and comes back to them when something is finished. An app marks the
   everyday things it can do as `common`; the first five of those that apply
   right now are the five.
2. **"List all options" lists every one**, one to a line, under a short
   heading for each kind.
3. **Every line may be typed instead.** Pressing is a shortcut for saying it.
   A line's own words press it, whatever else is asked. "No" presses only a
   line that says it is the way back or past, never one by its place, and
   "yes" only the one thing that was asked for.
4. **One question at a time**, with its answers offered a line each where
   there are any. A question may be passed over, and is not asked again.
5. **Something else** leaves whatever is being asked.
6. **Nothing that cannot be taken back happens on a guess.** Removing,
   calling, writing to somebody and changing a setting wait for a press, or
   for a typed yes to that very question. What can be taken back is done, and
   says Undo. Where two people have the name that was said, it asks which.
7. **One press is one press.** The second tap of a double tap, a key held
   down, and a key struck twice at once are all meant for the line that was
   there, never for the one that came in its place. A key held on a line
   that has stood a while still presses it, once. A keyboard that pressed a
   line is on the first of the lines that follow; a mouse or a finger leaves
   no keyboard there, so Enter afterwards presses nothing, until a key is
   struck in the chat again.

Choices are lines, never capsules (D-53).

## The parts

| File | What it is |
|---|---|
| `interview-options.ts` | Pure. The options (`commonOptions`, `optionSaid`), what is asked of a model (`interviewTold`) and what its answer may be (`interviewHeard`) |
| `interview-chat.ts` | The chat itself: what was said, the lines, the box. Plain DOM; it knows no app, keeps nothing and sends nothing. `interviewCss` makes its styles from the app's own colours and type |
| `interview.ts` | Asking for one thing after another until nothing is open |
| `interview-read.ts` | Asking the model that is connected in this hive, through the hive's own router |

An app gives it four things: its options, its questions, what a press does,
and its look. The two that use it:

- **the cigar journal**, `revolucionstyle.com/decor/scene/pages/`, which
  imports it (D-54 in [cigar-journal-master-plan.md](cigar-journal-master-plan.md));
- **the business card**, `scripts/business-card/`, which carries it inside its
  own page, because a card's page asks nobody for a script
  ([business-card.md](business-card.md)).

## A model may help, and is never needed

Everything works with no model at all: words are matched against the options
and against what is on the device. That comes first. Where a model is connected
in the hive (for example OpenRouter), it reads what is left: words the app
could not place, and an answer long enough to hold more than was asked for.

**What it is sent:** the words just typed, the options and what they are for,
the names of all the fields it may fill, and the question when that question
names nobody. The journal sends the words of the entry on the page as well,
which are what it is asked to add to. **What it is not sent:** the people,
cards or groups that are kept, or the conversation. The names in an answer are
looked up on the device.

**What it may answer:** one of the options it was given, and values for the
fields it was given. Anything else is dropped (`interviewHeard`). The app asks
what comes next in its own words, so the lines under a question are that
question's answers. It never acts. What it took for a wish is shown as a line,
"Put Ada in Makers", and a press does it; only what just shows or asks
something happens at once. An address is used only where the person typed it.

The person may go on to something else while it reads: another entry begun or
opened, the pen put down, a different question asked, or this one answered by a
press. Its answer is let go, and what was typed stays in the chat. Turning to
the options is not going on: what was told is still written.

It answers in text and is read as text. There are no tool calls. The key stays
with the hive's router; an app never sees it. Outside your own hive, on a
card's door for example, there is no router and so no model.

Over the box it says who reads: "OpenRouter reads what you type here", with
Stop beside it. The journal says "OpenRouter reads what you type here and the
entry on the page." Stop is remembered; on the card page it holds from that
press until the page is closed, also where the browser cannot keep the choice.
Under "List all options" the line "Let AI read what I type" lets it read again.
Where nobody can be named, nothing is read.

Who reads is named as people know them, never by a model's id: a model added
through OpenRouter is read by OpenRouter, a server on this computer is "The
model on this computer", and the same server pointed at another machine is not
(`InterviewReader.of`). A subscription served from this computer goes on to
its vendor, so it is named by its own name and never as this computer's
(`llmRouter.providerAccountOf`). Words are read only by whoever the note named
while they were typed, in both apps: where a model comes up, or the hive's
choice of reader moves, while the chat sits as it was, the message typed under
the old note is read by nobody and taken as typed, the note changes, and the
next one is read. The journal asks who reads before it matches what was typed,
so Stop is known as soon as somebody could read; the words wait in the box
meanwhile, and what is typed on after them stays there.

Stopping is known in everyday words too ("stop reading what I type", "turn off
the AI"), and those words are never sent to be read. Said again once it has
stopped, "Stop" is still known and is kept nowhere. Where a model itself takes
a sentence for a wish to stop, the line is shown and a press stops it.

A line on offer, typed in its own words, is pressed and is not sent. The model
is told the question that was last asked, and a name already on the page is
never replaced by what a model heard.

## Adding it to another app

1. Write the options (`InterviewOption`): a `name`, the `label` that is
   pressed, the other `ways` it may be typed, and what it `means`, told to a
   model where the label is not enough. Put them in the order people need them,
   and mark the everyday ones `common`: the chat opens on the first five.
2. Make an `InterviewChat` in the app's own element, with `interviewCss` under
   that element's selector and the app's own colours.
3. On what is typed, try the lines on offer first (`offered`), then the open
   question, then `optionSaid`, then what the app knows (names, addresses),
   then the model, then say it was not understood and offer the five. Mark the
   line that a plain "no" means with `no`, and the one a "yes" means `main`.
4. Decide for each option whether it can be taken back. If not, it asks.
