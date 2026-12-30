// messages/message-document.ts
//
// WHAT A PRIVATE MESSAGE IS, as bytes (documentation/messages.md). Six small
// documents, each an atom named by its own signature, and how the private ones
// are sealed and opened.
//
//   card          PUBLIC. "I take messages": a name, and the keys of the
//                 devices that may open what is written to me.
//   conversation  PRIVATE. Who is in it, when it began, and the one secret
//                 everything in it is sealed with. Its signature is its id.
//                 Who is in it never changes: adding somebody begins another.
//   invite        a conversation, sealed so that only its people's devices
//                 open it. It names nobody it is for.
//   message       PRIVATE. Who said it, when, and the words.
//   sealed        one message, closed with its conversation's secret.
//   list          up to 64 of the two above, and the list before it.
//   box           what one person has left for others: their invites, and one
//                 list for each conversation, under a name only that
//                 conversation's people can work out.
//
// A PERSON WRITES ONLY ON THEIR OWN HOST (T9). Their signed index names their
// box; the people they write to follow that host and read it there. So the
// host and everyone passing by see that somebody left something, how many
// times, and about how much, and never who it was for or what it says.
//
// WHO WROTE A MESSAGE is not taken from the message alone. It says so, and the
// list that names it hangs from that person's own signed index: a reader takes
// it only where the two agree (message-post.ts). Somebody else in the
// conversation holds its secret, and still cannot write in another's name.
//
// Sealing is NIP-44 (nostr-tools): to a device by the key pair, inside a
// conversation by its secret. It pads what it closes and refuses what was
// changed. It is loaded when first used, never at boot.
//
// Pure: no network, no storage, no IoC. Nothing registers here.

import { SignatureService } from '@hypercomb/core'

/** The pool a card is offered in: whoever offers one takes messages. */
export const MESSAGE_CARD_MEANING = 'message:card'
/** The pool this device keeps its place in: which boxes it read, and what was seen. */
export const MESSAGE_KEPT_MEANING = 'message:kept'
/** The key of a person's signed index that names their box. */
export const MESSAGE_BOX_ROOT = 'message:box'

export const MESSAGE_LIMITS = Object.freeze({
  /** Characters in a name, and in a group's title. */
  name: 60,
  /** Devices one person's messages are sealed to. */
  devices: 8,
  /** People in one conversation, the one who began it among them. */
  people: 16,
  /** Characters in one message. */
  words: 8_000,
  /** What one list names. */
  members: 64,
  /** Conversations one person writes in. */
  lists: 512,
  /** Bytes of any one of these documents. */
  bytes: 64 * 1024,
})

const SIG = /^[a-f0-9]{64}$/
const LOCATOR = /^[a-f0-9]{32}$/
/** A host as a person's document may name one: a domain, or this machine with its port. */
const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d{1,5})?$/

const encoder = new TextEncoder()

export const bytesOfDoc = (doc: unknown): Uint8Array => encoder.encode(JSON.stringify(doc))
export const signatureOfBytes = (bytes: Uint8Array): Promise<string> =>
  SignatureService.sign(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer)

const hex = (bytes: Uint8Array): string => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const unhex = (text: string): Uint8Array => Uint8Array.from(text.match(/../g) ?? [], pair => parseInt(pair, 16))

type Doc = Record<string, unknown>

/** The object some bytes hold, where it is one of ours: marked as `kind`, first version. */
function docOf(bytes: Uint8Array | string, kind: string): Doc | null {
  try {
    if (bytes.length > MESSAGE_LIMITS.bytes) return null
    const doc: unknown = JSON.parse(typeof bytes === 'string' ? bytes : new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return doc && typeof doc === 'object' && !Array.isArray(doc) && (doc as Doc)[kind] === 1 ? doc as Doc : null
  } catch { return null }
}

/** What cannot be seen, and what turns the words after it around: none of it belongs in a name or a message. */
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

/** A name on one line, cut to what is kept. */
export const cleanName = (raw: unknown): string => typeof raw === 'string'
  ? Array.from(raw.replace(/\s+/g, ' ').replace(HIDDEN, '').trim()).slice(0, MESSAGE_LIMITS.name).join('').trim() : ''

/** A message's words as they are kept: lines stay, what cannot be seen goes. */
export const cleanWords = (raw: unknown): string => typeof raw === 'string'
  ? raw.replace(/\r\n?/g, '\n').replace(HIDDEN, '').trim() : ''

/** Whether words fit in one message. */
export const wordsFit = (words: string): boolean => words.length <= MESSAGE_LIMITS.words

const sigs = (raw: unknown, most: number): string[] | null =>
  Array.isArray(raw) && raw.length <= most && raw.every(one => typeof one === 'string' && SIG.test(one)) ? [...new Set(raw as string[])] : null
const time = (raw: unknown): raw is number => typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0

// ── the card ────────────────────────────────────────────────────────────────

export interface MessageCard {
  readonly name: string
  /** The keys of the devices that may open what is written to this person. */
  readonly sealTo: readonly string[]
}

export const cardBytes = (card: MessageCard): Uint8Array =>
  bytesOfDoc({ 'message:card': 1, name: cleanName(card.name), sealTo: [...new Set(card.sealTo)].slice(0, MESSAGE_LIMITS.devices) })

export function cardOf(bytes: Uint8Array): MessageCard | null {
  const doc = docOf(bytes, 'message:card')
  const name = cleanName(doc?.['name']), sealTo = sigs(doc?.['sealTo'], MESSAGE_LIMITS.devices)
  return name && sealTo?.length ? { name, sealTo } : null
}

// ── the conversation ────────────────────────────────────────────────────────

/** Somebody in a conversation: the key they publish under, and the host they do it from. */
export interface MessagePerson {
  readonly key: string
  readonly host: string
}

export interface Conversation {
  /** Its signature: the same on every device that holds it. */
  readonly id: string
  /** What everything in it is sealed with. Only ever kept inside a sealed invite. */
  readonly secret: string
  readonly began: number
  /** What a group is called; none for two people. */
  readonly title: string
  readonly people: readonly MessagePerson[]
}

const conversationText = (one: Omit<Conversation, 'id'>): string => JSON.stringify({
  'message:conversation': 1, secret: one.secret, began: one.began, ...(one.title ? { title: one.title } : {}),
  people: one.people.map(({ key, host }) => ({ key, host })),
})

async function conversationOf(text: string): Promise<Conversation | null> {
  const doc = docOf(text, 'message:conversation')
  if (!doc || !SIG.test(String(doc['secret'])) || !time(doc['began']) || !Array.isArray(doc['people'])) return null
  const people: MessagePerson[] = []
  for (const raw of doc['people'] as unknown[]) {
    const one = raw as Partial<MessagePerson> | null
    if (typeof one?.key !== 'string' || !SIG.test(one.key) || typeof one.host !== 'string' || !HOST.test(one.host)) return null
    people.push({ key: one.key, host: one.host })
  }
  if (people.length < 2 || people.length > MESSAGE_LIMITS.people || new Set(people.map(one => one.key)).size !== people.length) return null
  const read = { secret: String(doc['secret']), began: doc['began'], title: cleanName(doc['title']), people }
  // One spelling, one signature: another text for the same conversation is not this one.
  return conversationText(read) === text ? { ...read, id: await signatureOfBytes(encoder.encode(text)) } : null
}

/** Begin one: a secret of its own, drawn here. */
export async function newConversation(people: readonly MessagePerson[], began: number, title = ''): Promise<Conversation | null> {
  return conversationOf(conversationText({ secret: hex(crypto.getRandomValues(new Uint8Array(32))), began, title: cleanName(title), people }))
}

/** Where, in one author's box, their list for this conversation is. Nobody without the secret can tell what it is a name of. */
export const listLocator = async (conversation: Pick<Conversation, 'secret'>, author: string): Promise<string> =>
  (await signatureOfBytes(encoder.encode(['message:list', conversation.secret, author].join('\u0000')))).slice(0, 32)

// ── the invite ──────────────────────────────────────────────────────────────

/** Opens what a peer sealed to this device; null where it does not open. */
export type OpenSealed = (peer: string, payload: string) => Promise<string | null>

export interface MessageInvite {
  readonly conversation: Conversation
  /** The devices this invite was sealed to: a device it leaves out is sent another. */
  readonly covers: readonly string[]
}

/** The most devices one invite is sealed to. */
const INVITE_DEVICES = MESSAGE_LIMITS.people * MESSAGE_LIMITS.devices

/** A conversation, sealed to these devices with a key drawn for this and thrown away. */
export async function inviteBytes(conversation: Conversation, devices: readonly string[]): Promise<Uint8Array> {
  const [{ generateSecretKey, getPublicKey }, nip44] = await Promise.all([import('nostr-tools/pure'), import('nostr-tools/nip44')])
  const covers = [...new Set(devices)].slice(0, INVITE_DEVICES)
  const once = generateSecretKey()
  const to = covers.map(device => nip44.encrypt(conversation.secret, nip44.getConversationKey(once, device)))
  const body = nip44.encrypt(JSON.stringify({ conversation: conversationText(conversation), covers }), unhex(conversation.secret))
  // Sorted: the order they were sealed in would say who stands beside whom.
  return bytesOfDoc({ 'message:invite': 1, by: getPublicKey(once), to: to.sort(), body })
}

/** The conversation an invite holds, where this device is one it was sealed to. */
export async function openInvite(bytes: Uint8Array, open: OpenSealed): Promise<MessageInvite | null> {
  const doc = docOf(bytes, 'message:invite')
  const by = String(doc?.['by'] ?? ''), to = doc?.['to'], body = doc?.['body']
  if (!SIG.test(by) || !Array.isArray(to) || to.length > INVITE_DEVICES || typeof body !== 'string') return null
  for (const sealed of to as unknown[]) {
    const secret = typeof sealed === 'string' ? await open(by, sealed) : null
    if (!secret || !SIG.test(secret)) continue
    try {
      const nip44 = await import('nostr-tools/nip44')
      const inside = JSON.parse(nip44.decrypt(body, unhex(secret))) as { conversation?: unknown; covers?: unknown } | null
      const conversation = typeof inside?.conversation === 'string' ? await conversationOf(inside.conversation) : null
      const covers = sigs(inside?.covers, INVITE_DEVICES)
      return conversation?.secret === secret && covers ? { conversation, covers } : null
    } catch { return null }
  }
  return null
}

// ── a message ───────────────────────────────────────────────────────────────

export interface Message {
  /** The key it was written under. */
  readonly by: string
  readonly at: number
  readonly words: string
}

/** One message closed with its conversation's secret. Sealed twice it is two different atoms: nothing says they are the same. */
export async function sealMessage(conversation: Conversation, message: Message): Promise<Uint8Array> {
  const nip44 = await import('nostr-tools/nip44')
  const text = JSON.stringify({ message: 1, of: conversation.id, by: message.by, at: message.at, words: message.words })
  return bytesOfDoc({ 'message:sealed': 1, body: nip44.encrypt(text, unhex(conversation.secret)) })
}

/** The message some bytes hold, where they were sealed in this conversation and it says it is in it. */
export async function openMessage(bytes: Uint8Array, conversation: Conversation): Promise<Message | null> {
  const body = docOf(bytes, 'message:sealed')?.['body']
  if (typeof body !== 'string') return null
  try {
    const nip44 = await import('nostr-tools/nip44')
    const doc = docOf(nip44.decrypt(body, unhex(conversation.secret)), 'message')
    const by = String(doc?.['by'] ?? ''), at = doc?.['at'], words = cleanWords(doc?.['words'])
    if (doc?.['of'] !== conversation.id || !conversation.people.some(one => one.key === by) || !time(at) || !words || !wordsFit(words)) return null
    return { by, at, words }
  } catch { return null }
}

// ── the list and the box ────────────────────────────────────────────────────

export interface MessageList {
  readonly members: readonly string[]
  /** The list before this one, which is full and never changes again. */
  readonly before: string | null
}

export const listBytes = (list: MessageList): Uint8Array =>
  bytesOfDoc({ 'message:list': 1, members: list.members, before: list.before })

export function listOf(bytes: Uint8Array): MessageList | null {
  const doc = docOf(bytes, 'message:list')
  const members = sigs(doc?.['members'], MESSAGE_LIMITS.members), before = doc?.['before']
  if (!members || !(before === null || (typeof before === 'string' && SIG.test(before)))) return null
  return { members, before }
}

/** A list with one more on it: the same list grown, or a new one after it where it is full. */
export function grown(list: MessageList | null, head: string | null, sig: string): MessageList {
  if (!list) return { members: [sig], before: null }
  if (list.members.includes(sig)) return list
  return list.members.length < MESSAGE_LIMITS.members
    ? { members: [...list.members, sig], before: list.before }
    : { members: [sig], before: head }
}

export interface MessageBox {
  /** The newest list of invites. */
  readonly invites: string | null
  /** The newest list of messages for each conversation, by its locator. */
  readonly lists: Readonly<Record<string, string>>
}

export const EMPTY_BOX: MessageBox = Object.freeze({ invites: null, lists: Object.freeze({}) })

export const boxBytes = (box: MessageBox): Uint8Array => bytesOfDoc({
  'message:box': 1, invites: box.invites,
  // By name, so what was written in last cannot be read off the order.
  lists: Object.fromEntries(Object.entries(box.lists).sort(([one], [other]) => one < other ? -1 : 1)),
})

export function boxOf(bytes: Uint8Array): MessageBox | null {
  const doc = docOf(bytes, 'message:box')
  const invites = doc?.['invites'], lists = doc?.['lists']
  if (!(invites === null || (typeof invites === 'string' && SIG.test(invites)))) return null
  if (!lists || typeof lists !== 'object' || Array.isArray(lists)) return null
  const held = Object.entries(lists as Doc)
  if (held.length > MESSAGE_LIMITS.lists || !held.every(([at, sig]) => LOCATOR.test(at) && typeof sig === 'string' && SIG.test(sig))) return null
  return { invites, lists: Object.fromEntries(held) as Record<string, string> }
}

// ── what this device keeps ──────────────────────────────────────────────────

/** What was read of one person: the heads of their lists. More than one only where neither holds the other. */
export interface KeptAuthor {
  readonly invites: readonly string[]
  readonly lists: Readonly<Record<string, readonly string[]>>
}

/** This device's place. Signatures and times only: never a word of a message, a secret, or who anybody is. */
export interface MessageKept {
  /** By the key they publish under. */
  readonly authors: Readonly<Record<string, KeptAuthor>>
  /** When what was seen last in a thread was written. */
  readonly seen: Readonly<Record<string, number>>
  /** The participant lets their model read what they type to the chat. */
  readonly reads: boolean
}

export const NOTHING_KEPT: MessageKept = Object.freeze({ authors: Object.freeze({}), seen: Object.freeze({}), reads: false })

export const keptBytes = (kept: MessageKept): Uint8Array => bytesOfDoc({ 'message:kept': 1, ...kept })

/** What was kept; null where it does not read. What is not as it should be in it is left out, and the rest stands. */
export function keptOf(bytes: Uint8Array): MessageKept | null {
  try {
    const doc: unknown = JSON.parse(new TextDecoder().decode(bytes))
    if (!doc || typeof doc !== 'object' || (doc as Doc)['message:kept'] !== 1) return null
    const { authors, seen, reads } = doc as Partial<MessageKept>
    const heads = (raw: unknown): string[] => sigs(raw, MESSAGE_LIMITS.members) ?? []
    return {
      authors: Object.fromEntries(Object.entries(authors ?? {}).filter(([key]) => SIG.test(key)).map(([key, one]) => [key, {
        invites: heads(one?.invites),
        lists: Object.fromEntries(Object.entries(one?.lists ?? {}).filter(([at]) => LOCATOR.test(at)).map(([at, held]) => [at, heads(held)])),
      }])),
      seen: Object.fromEntries(Object.entries(seen ?? {}).filter(([, at]) => time(at))),
      reads: reads === true,
    }
  } catch { return null }
}
