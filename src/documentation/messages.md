# Private messages

> jwize, 2026-12-29: "Based on our atomic design and our new AI chat an app interface let's introduce a new messaging app private messaging app that we can send between our own servers."

You write on your own host, and the people it is for read it there. Nothing is sent into anybody else's host, no server stands in between, and what is written is sealed before it leaves the device. The word is `messages`.

Code: `hypercomb-essentials/src/messages/`. The chat it is talked to through is the shared one: [interview.md](interview.md).

## What it is made of

Every piece is an atom named by its own signature (I1). No piece holds another inside it; each names what it needs.

| Atom | Sealed | Holds |
|---|---|---|
| Card | No, it is public | A name, and the keys of the devices that may open what is written to this person |
| Conversation | Inside an invite only | Who is in it, when it began, a title, and the one secret everything in it is sealed with. Its signature is its id |
| Invite | To each person's devices | One conversation. It names nobody it is for |
| Message | With the conversation's secret | Who said it, when, and the words |
| List | No, and it names only sealed atoms | Up to 64 messages, and the list before it |
| Box | No, and it names only the above | What one person has left for others: their invites, and one list for each conversation, under a name only that conversation's people can work out |

Two roots in a person's signed index on their own host name all of it: `pool:message:card` (they take messages) and `message:box` (what they have written).

**Who is in it is the thread.** The combination of domains is what a thread is: the same ones are always in the same thread, whoever began it and whatever it was called. Conversations begun apart by the same people are shown as one, and everyone writes in the first. A group keeps the first title it was given. A person stands for their domain and is told by their key, so two people who share a domain are never taken for each other, and somebody who publishes from several domains is one person. Somebody who starts over with a new key is somebody new: their old thread is not handed to a key nobody vouched for.

Who is in a conversation never changes. Adding somebody begins another conversation, so nobody is let in to what was said before them.

## How a message travels

1. **Written.** The words are sealed, the atoms are put on the writer's own host, and then the writer's signed index is moved once, only if nobody moved it since it was read. Until that write nothing was sent. After it everything was.
2. **Read.** While the app is open it asks the hosts this participant follows: what each person has left there, every ten seconds, and who takes messages there, every minute. What this device's key opens is for them.
3. **Kept.** What was read is kept in the reader's hive as it came, sealed. A host that is away, or goes back to an older index, takes nothing away. An opened word is never written down.

**Who said it** is whose signed index named it. The message says so too, and where the two differ it is dropped. Somebody else in the conversation holds its secret and still cannot write in another's name.

**Only followed hosts are asked** (T5). A conversation may name somebody on a host the reader does not follow: that host is named, with a way to follow it, and is not asked until then.

**A new device** is let in by its owner taking messages on it, and then by the next message each person writes: an invite says which devices it was sealed to, and the writer sends one to those it left out.

## The app

Two words at the top, Chat and Messages.

**Chat** opens on five things: write to someone, read what is new, open a conversation, start a group, add someone by their domain. The rest are listed when asked for, and every line can be typed instead. "tell Ana I am running late" shows who it is for and what it says, and is sent when Send is pressed or yes is said.

**Messages** is the conversations, one of them open, and a line to write on. On a phone it is one thing at a time, and a finger drawn across goes to the conversation beside it. What finishes something is one row at the very bottom.

A name is anybody's to choose, so the host is always shown beside it. Where the host itself does not name a person as one who publishes there, it says "somebody on" that host. A host names whoever has published a place on it, so its own owner is "somebody" until they have.

**AI is off until it is let in**, and then only for the chat. It is asked about words typed there that nothing else understood, and is told what the app can do. It is given no name, no host, no conversation, and no words typed as a message. The line over the box says who reads, with Stop beside it. What it takes for a message still waits for the press.

A tile may be marked to open messages. The mark is all it holds: whoever opens it sees their own. A published page opens none.

## Its own address

`messages.<your domain>` is the app at an address of its own: the page opens in messages, and may be put on a phone's home screen. The messages stay on each person's host; the address only brings the app.

- **What it serves.** The whole app shell, running the package the domain's publisher signed as `install:messages`, as `swarm.<domain>` does for rooms ([swarm-pools.md](swarm-pools.md)). A domain that signed none answers "nothing published". It is no published page: a published page keeps no key, and this keeps one.
- **How a host opens it.** Publish a revision under the name `messages` (`npm run publish:revision -- messages`). The public host copies the package before it is announced, and keeps it as one file for a first visit (`npm run pack:revision -- --sig <root>` does that part again). A device that already opened the address is told over the app that an update is ready, and its button takes exactly the root the address names (`upgrade-indicator.component.ts`). *Update all* in Packages takes the same root there, never the `essentials` one. Hives following `essentials` are told nothing.
- **A new address is a new device.** In your own hive, `keys allow messages.<your domain>` gives a link, good for ten minutes. Opened on the device, it asks once, and the device is let in with a key of its own. The invite also names the host, so nothing else has to be named there. Whom you follow does not come along: add them again there.
- **The name is the host's.** No creation can take `messages` as its address on any domain, whether the door is open or not.
- **The shell.** The shell has to know the name is a package door (core `packageDoorOf`). The worker takes it from `MESSAGES_SHELL_ORIGIN`, else from the swarm door's `SANDBOX_SHELL_ORIGIN`.

## What a host can see

The people in a conversation can read it. The hosts, and anybody else asking them, can see:

- that this person takes messages, under which name, and the keys of their devices
- how many invites and how many lists they have left, how many messages each list names, when they arrived, and roughly how long each is
- how many devices an invite was sealed to
- which addresses ask for them, as any host sees of any reader

They cannot see who a message is for, which lists belong together, what a group is called, or what is said.

## What it does not do

- **It is not forward secret.** One secret seals a whole conversation, sealed in turn to device keys. Whoever gets a device's key can open every invite sealed to it, and with it what was said before.
- **Nothing is taken back.** Hosts keep atoms, and so do the people who read them.
- **Both people have to follow each other's hosts.** Writing to somebody does not make them follow you. The conversation says so until they answer.
- **Nothing tells of a new message while the app is closed.** Asking in the background would tell every host when this participant is about.
- **Words only.** No pictures or files yet.
- **A group is at most 16 people, and a message 8,000 characters.**
- **A worker host stops tidying a very large index.** It walks at most 2,000 atoms from an index before it withdraws what is no longer named. Someone with more than that behind their index has nothing withdrawn there, which keeps too much and never loses anything.

## Proof

- `message-document.spec.ts`: the formats, and what each refuses.
- `message-post.hosts.integration.spec.ts`: three people over two real hosts (`hypercomb-relay/relay.js` and the worker), with everything one writer's index leads to on her host read through for the words, the other person's key and their host; a forged author; two tabs writing at once; both hosts away.
- `message-app.spec.ts`: the chat and the conversations.
- `hypercomb-shared/i18n/messages-keys-parity.spec.ts`: the same words in all fourteen languages.
