# Dubbing a presentation: a voice and words for a sentence, from a pool

jwize, 2026-11-11: "we can watch the presentation. However, if we are a host,
we have the ability to author pools of meaning. So we can leave artifacts
behind that can be shared by the community ... the hypercomb doctrine allows us
to use this data point in our presentations and fill them through the pools."

A presentation page shows one sentence at a time and plays its voice. Both the
voice and the words of a sentence can be replaced, in place, by whoever hosts:
the page asks a pool, and plays and shows what the pool answers.

## The sentence is the address

A dub belongs to a sentence, not to a page. A sentence's name is the SHA-256
of its words with spaces folded (`sentenceKey`, spelled the same in
`scripts/bridge/living-presentation/blocks/page.cjs` and in
`hypercomb-essentials/src/dub/dub-bank.ts`). The page builder bakes that name
into every step (`key`). One take therefore answers the sentence on every page
that says it.

## The pool

`presentation:dubs` holds one current record per sentence, keyed by the
sentence's name, earlier ones kept as versions:

```json
{ "kind": "presentation:dub", "v": 1, "say": "<sentence sig>",
  "text": "the words as said now", "reworded": true,
  "voice": "<resource sig or ''>", "type": "audio/webm", "seconds": 4.2, "at": 0 }
```

- `voice` is the take's bytes as a resource (stored once, by signature). An
  empty `voice` means the page plays what it was built with.
- `reworded` means `text` replaces the page's own words. A take belongs to the
  words it was read from, so saving new words drops any take in hand.
- A whole bank is one document (`presentation:soundbank`, `soundbankOf`): one
  member per dubber, so a published index never grows with the sentences.

## How the page is filled

The page and the hive agree on a face registered as
`@diamondcoreprocessor.com/DubBank` and on three DOM events:

| | |
|---|---|
| `urlOf(key)` | the take to play for a sentence, or `''` |
| `textOf(key)` | the sentence's edited words, or `''` |
| `stateOf(key)` | what plays for a sentence (`page`, `yours`, `ai`, `bank`), its seconds, and whether it says older words than the ones shown; `null` until the bank is read. A hive without it gets the older look (a dot, the row on screen lit) and is never asked to follow |
| `want(keys)` | the sentences a page shows; read ahead of use |
| `canRecord` | whether a press may open the audio editor here |
| `edit(on)`, `editing` | the Manage switch, thrown and read |
| `hc-sentence` | the page says a sentence was pressed (bubbling); `follow` when the page moved itself (its arrows, its ticks) |
| `hc-dub-open` | the editor says which sentence it holds, `{ at }`, `-1` once closed (bubbling, from the scene) |
| `hc-dubs-changed` | the hive says the bank or the switch changed (window) |

A take outranks the baked voice for its sentence, start to end; the scene's one
voice picks up again at the next sentence's stretch. A page on its own, with no
hive, plays and shows what it was built with.

## Manage: the editor

jwize, 2026-12-02: "a manager that allows us to edit the lines on the
presentation while in the manage mode and then also dictate and record our
voice to potentially use our own audio or voiceover."

Off until asked for, and never part of a published page (jwize: "the audio
editor is not for publish use and you have to turn it off by default"):

- **Manage** is the button beside the voice under every scene, in the
  author's own hive only (a visitor, and a page opened on its own, never see
  it). It is the page's words panel and the editor in one switch: the words
  panel was always for editing only.
- `dub`, `dub on`, `dub off` throw the same switch from the command line. It is
  off again on the next load; nothing about it is stored.
- It is never on in a visitor's shell. Takes already kept play either way.

Manage on lays the scene's words over the foot of the picture, numbered a
sentence a row, and opens the editor on the sentence on screen. The button
reads **Manage**, and **Done** while it is on. Each row says in a word what
plays for it: **Your voice**, **AI voice**, **Soundbank**, or **Needs a new
voice** when the sound says words older than the row's; a row with nothing
of yours says nothing. The row the editor is on is lit. A press on any other
row holds the scene and moves the editor to it, and the page's own arrows,
ticks and arrow keys move it too.

The editor sits **centered above the viewer, never over it** (jwize: "this is
in the way of the presentation ... when a host is editing it should be
centered above the viewer"): a compact strip pinned to the top centre of the
window, over the page's menus, and not a dialog. It is pinned and not placed
in the page because the page is a fixed grid that fills the window: anything
added to it lands in a new row under the scene and squeezes the picture.

Make it obvious (jwize, 2026-12-08: "make it incredibly user friendly and
obvious how to use when you're in manage mode"). The strip reads top to
bottom the way the work goes:

- **Where you are**: ‹ Sentence 3 of 9 ›, and **Done**, the one way out (the
  strip's Done and the page's Done are the same switch).
- **The words**, with **Edit words** beside them (a press on the words edits
  them too).
- **What plays**: *Now plays* Your recording · 4.2 s, with **Play**; or *New
  take* · not kept yet, while a take is in hand. A sound older than the words
  says so: *says the earlier words*.
- **One filled button**, the next thing to do: **Record** (Add a recording
  where the browser cannot record), **Stop** while recording, **Keep and
  next** with a take in hand (Keep this take on the last sentence), **Next
  sentence** once the sentence has a fresh voice of yours, **Done** on the
  last. Everything else is a plain word beside it, and only what can be done
  now is shown; nothing is ever greyed out.

The words:

- **Record** takes the microphone. A cursor walks the words at reading pace,
  karaoke style; a press on a word, or the arrow keys, moves the cursor. The
  take plays back once by itself when it stops. Nothing listens to a take:
  the browser's speech recognition may send what it hears to its maker, so it
  runs only while **Dictate** is on.
- **Add a recording** takes an audio file of your own as the take in hand.
- **Voice it with AI** says the words through the audio API in your voice
  (below).
- **Keep and next**, **Record again**, **Throw away**, **Use the page's
  voice** (**Remove this take** where the page was built with no voice for
  the sentence).
- **Use as my voice sample** keeps a take of yours (recorded or added, at
  least 10 s) as the voice **Voice it with AI** copies.
- **Edit words** swaps the line for a text box, its words selected;
  **Dictate** writes what you say into it, over the selection; **Save the
  words** (Ctrl+Enter) shows the new words on the page at once. **Use the
  page's words** puts the words the page was built with back. **Cancel** puts
  the text box away while nothing in it is new; new words go only with
  **Throw away**.
- **Voice N changed sentences with AI** shows when sentences of this scene
  you reworded have no sound of their new words: one press voices each and
  keeps it, and **Stop** ends it after the sentence it is on.

Nothing is thrown away by accident. With a take not kept, or new words not
saved, **Done**, another sentence, the page's arrows, or `dub off` ask first:
*This take is not kept yet.* with **Keep this take**, **Throw away** and
**Cancel**. Cancel (or Escape) takes the question away and stays where you
were; the page comes back to the sentence the editor holds, and a page that
comes back by itself withdraws the move it asked for. A recording or an AI
voice under way finishes first, then asks (Done a second time leaves at once,
and the voice is let go; a voice is waited for two minutes at most); a save
under way finishes, then the way out it answered, or one asked for meanwhile,
goes. Done once asked for stays Done: a press on a sentence while it is
asking does not turn it into a move.

Keys, inside the strip: **Space** records, stops, or plays the take in hand
(it never keeps); **Escape** goes back one step at a time (the question, the
sound playing, dictation, the recording, a run of AI voices, the text box;
one AI voice under way is finished, not left) and at rest is Done;
**‹ ›** and the arrow keys step sentences at rest. Escape in the editor or the
words list never leaves the page.

## Voice it: the audio API

jwize, 2026-12-02: "use our audio API and be able to update the sounds to our
new text changes as well or add our own recordings."

`dub-voice.ts` asks OpenRouter's speech endpoint
(`/api/v1/audio/speech`) for the words, through Seed Audio
(`bytedance-seed/seed-audio-1-0`), which clones from up to three clips of a
voice. It is the call `scripts/presentation/voxtral.cjs --model seed` makes
from the build machine, made here from the browser:

- **Whose key.** The participant's own OpenRouter key, the one the chat uses.
  The call goes only on a press, with no referrer and no cookie. The key is
  read in `dub-voice.ts`, which writes nothing (a credential is never read in a
  file that persists).
- **Whose voice.** Your voice sample (the pool's `sample` document, a resource
  signature), else your three longest takes that you recorded or added. A take
  the audio API made is never cloned from. Each clip is decoded in the browser
  and sent as mono 16-bit WAV at 24 kHz, at most 30 seconds.
- **What is said.** The words with the page's reading rules applied
  (`pronunciations.json` rules that carry a `say`; every scene carries them as
  `data-say-rules` and hands them over with the sentence), and pause markers
  dropped. The caption keeps the real spelling.
- **What comes back** is a take in hand: it plays at once, and is kept only on
  **Keep and next** or **Keep this take**. A kept one says who made it (`made:
  "openrouter:<model>"`).

A record also says which words its take says (`read`). New words saved over a
take leave `read` behind, and that is how a sentence whose sound is older than
its words is found (`unvoiced` in `dub-bank.ts`). A take kept before `read`
existed is taken to say the words beside it.

## A bank travels like a catalog

A host authors a pool; the community fills it (jwize: "publish to our host
pools our own dub so that people in the community can provide their own").

| word | does |
|---|---|
| `dub offer @host` | Puts your bank on the named host under your key: the bank document, every take it names, and `presentation:dubs` stamped in your signed index. A write always names its host. |
| `dub sync [@host]` | Reads the banks carried by the host named, the page's own host, the public hosts and your community hosts. Each bank is believed only when its bytes hash to the name the host listed. |
| `dub banks` | Lists the banks you have and which one plays. |
| `dub use <name>` | Plays a bank by its name, its host or its signature. `default` goes back to the page's own host; `none` plays only your own takes. |

The host lists every stamped bank at `<origin>/<sign('presentation:dubs')>`
(the worker's shared-record pools), once its operator lists the meaning:
`hosts list presentation:dubs`. A domain you learn can also offer banks through
the published-pool probe; placing the offer brings them in.

## Which bank fills a sentence

1. **Your own record** for the sentence: a take, edited words, or your choice
   of the original voice.
2. else **the bank you chose**, where it has the sentence.
3. else **the default**: a bank offered by the host the page is served from,
   newest first. Another host's bank is never the default; it plays only when
   chosen. This is what makes a host's own dub the presentation's soundbank
   for a visitor.
4. else what the page was built with.

A take from a bank is fetched by its own signature from the host that offered
the bank, and refused when the bytes are not it. What you remember between
sessions sits in the same pool: the sentences that are yours (`index`), the
banks offered (`banks`), and your choice (`choice`).

## What was run

A real built page (`protocol/accessible`) with the real dub bee, bank and
recorder bundled beside it, an in-memory store standing in for the hive, and a
synthetic microphone (2026-11-11): words hidden and editor off by default; a
press with the editor off only moves; `dub on` shows the words and marks them;
the editor opens at the top with the picture untouched; record, stop, hear,
keep; the take is stored and the page's player loads it in place of the baked
voice; edit the words, restore the page's words, put the take down; `dub off`.
The browser pane runs no animation frames, so the cursor was checked with a
timer standing in for them.

Manage, dictation and the audio API (2026-12-02), on the same page and the
same kind of harness, with a scripted speech recognizer and OpenRouter's
endpoint answering with a tone: Manage shows in the author's hive, off by
default; pressed, it shows the words and opens the editor on sentence 1 of 9.
Edit the words selects them, Dictate writes the spoken words over them, and
saving shows them in the caption and the list at once and offers Voice 1
changed sentence. Voice it with no sample says what is missing and asks
nothing. Record, stop: the heard words are offered; Use as my voice sample,
Use what I said, Keep this take keep the take with those words (`read` set).
On sentence 2, Voice it sent one request: Seed Audio, the key as a bearer, no
referrer, no cookie, and the recorded sample decoded to a 24 kHz WAV clip; the
voiced take played and was kept with `made`. Rewording sentence 3 and Voice 1
changed sentence voiced and kept it. Add a recording kept a 3.5 s file as
sentence 4's take. Manage off closed the editor and put the words away. No
console errors.

Manage made obvious (2026-12-08), on the same page and harness: Manage reads
as a word and turns to Done; pressed, it numbers the rows, lights sentence 1
and opens the strip at Sentence 1 of 9 with Record filled. Record, then
Space: the take played back and Keep and next was filled; Done held the take
and asked; Escape stayed with the take in hand; the page's Done asked again;
Enter kept it, Manage went off, and row 1 read Your voice. Rewording it made
its sound say the earlier words and the row Needs a new voice; Voice 1
changed sentence with AI voiced it and the row read AI voice, with Next
sentence filled. Next sentence, the page's own arrow, and a row press each
moved the strip and the page together; Escape in the list turned Manage off.
A page built before this change (icon button, no tags) opened the same strip
and moved with it. No console errors. Use what I said, from the 2026-12-02
run, is gone: nothing listens to a take now.

## Not verified, and not done

- Not run inside the hive itself, with a real microphone, real speech
  recognition (Edge and Chrome send it to their own speech services), a real
  OpenRouter call, or against a real host (offer, sync, a bank from a host).
- The planted pages must be rebuilt and replanted to carry the Manage button
  and the reading rules; until then `dub on` opens the same editor on the old
  pages, and a host must deploy the worker change and list the meaning.
- A take is kept as recorded or as the endpoint returned it: not trimmed or
  mastered to the page's loudness the way `scripts/presentation/recorder.cjs`
  remasters a take on the build machine.
- A visitor only hears a host's bank if the dub bee is among the bees their
  shell loads; that has not been checked.
- There is no window for choosing a bank yet: it is the `dub` words.
