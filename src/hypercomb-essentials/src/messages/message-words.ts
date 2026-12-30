// messages/message-words.ts
//
// EVERY WORD PRIVATE MESSAGES SAY, in English, by its key. The host's catalogs
// (hypercomb-shared/i18n/<locale>.json) carry the same keys in every language
// the app speaks; these are what is said where a catalog has no answer, and
// what the keys-parity spec holds the catalogs to.
//
// Pure: it exports and never registers.

import { I18N_IOC_KEY, get, type I18nProvider } from '@hypercomb/core'

export const MESSAGE_WORDS = Object.freeze({
  'slash.messages': 'Open your private messages: written from your own host, read only by the people they are for',
  'view.messages': 'Private messages',
  'view.messages.description': 'Write to the people you follow. What you write is sealed and left on your own host, and only they can open it.',

  'messages.tab.chat': 'Chat',
  'messages.tab.messages': 'Messages',
  'messages.close': 'Back',
  'messages.send': 'Send',
  'messages.type': 'Type what you want',
  'messages.not.now': 'Not now',
  'messages.closed': 'Private messages open in your own hive, not on a published page.',

  // Before anything can be written.
  'messages.lacks.host': 'Name your home domain first, in the hosts window. Your messages are kept there, and people read them there.',
  'messages.lacks.address': 'This device is new here. In your own hive, type keys allow {address}, then open the link it gives you on this device. If you have no hive yet, you need a host of your own first.',
  'messages.lacks.again': 'Look again',
  'messages.lacks.device': 'Your messages are not sealed to this device yet. Let it in to read and write here.',
  'messages.lacks.device.go': 'Let this device in',
  'messages.start': 'What name should people see?',
  'messages.start.name': 'Your name',
  'messages.start.words': 'Anyone who opens {host} can see that name, and that you take messages. Nobody but the people you write to can read what you write.',
  'messages.start.go': 'Take messages',
  'messages.start.as': 'Take messages as {name}',
  'messages.start.done': 'You take messages now, as {name}.',

  // The chat.
  'messages.chat.hello': 'What would you like to do?',
  'messages.chat.more': 'List all options',
  'messages.chat.lost': 'I did not understand that. Here is what I can do:',
  'messages.option.write': 'Write to someone',
  'messages.option.write.ways': 'write to|message|tell|send to|write',
  'messages.option.news': 'Read what is new',
  'messages.option.news.ways': 'new|any news|what is new|unread|new messages',
  'messages.option.open': 'Open a conversation',
  'messages.option.open.ways': 'open|conversations|show',
  'messages.option.group': 'Start a group',
  'messages.option.group.ways': 'group|new group',
  'messages.option.follow': 'Add someone by their domain',
  'messages.option.follow.ways': 'add|follow|add someone',
  'messages.option.people': 'Who can I write to?',
  'messages.option.people.ways': 'people|contacts|who',
  'messages.option.name': 'Change my name',
  'messages.option.name.ways': 'my name|name',
  'messages.option.stop': 'Stop taking messages',
  'messages.option.private': 'Who can read this?',
  'messages.option.private.ways': 'privacy|is this private',
  'messages.option.reads': 'Let AI read what I type here',
  'messages.option.reads.stop': 'Stop AI reading what I type',

  'messages.who': 'Who is it for?',
  'messages.who.which': 'Which {name}?',
  'messages.who.none': 'Nobody you follow takes messages yet. Add someone by their domain, and ask them to take messages.',
  'messages.what': 'What would you like to say to {name}?',
  'messages.confirm': 'To {name}:',
  'messages.confirm.change': 'Change the words',
  'messages.sent': 'Sent to {name}.',
  'messages.again': 'Try again',
  'messages.answer': 'Answer {name}',
  'messages.news.none': 'Nothing new.',
  'messages.news.from': '{name} wrote:',
  'messages.open.which': 'Which one?',
  'messages.open.none': 'There are no conversations yet.',
  'messages.group.who': 'Who is in it? Choose everyone, then go on.',
  'messages.group.done': 'That is everyone',
  'messages.group.title': 'What is the group called?',
  'messages.group.first': 'Write the first message to {name}. The group begins when you send it.',
  'messages.follow.ask': 'What is their domain?',
  'messages.follow.placeholder': 'friend.example',
  'messages.follow.go': 'Follow',
  'messages.follow.bad': 'That is not a domain.',
  'messages.follow.done': 'You follow {host} now. {names} can be written to.',
  'messages.follow.quiet': 'You follow {host} now. Nobody there takes messages yet.',
  'messages.stop.ask': 'People will no longer find you to write to. What was already written stays where it is.',
  'messages.stop.done': 'You take no more messages.',
  'messages.private': 'Only the people in a conversation can open it, on the devices they use. What you write is sealed here and left on {host}, and they read it there. A host can see that you left something, how many times, and roughly how much. It cannot see who it is for or what it says. Nothing is copied to a server in between.',
  'messages.reads.note': '{who} reads what you type here when I do not understand it. It is never given your conversations.',
  'messages.reads.stop': 'Stop',
  'messages.reads.local': 'The model on this computer',
  'messages.reads.elsewhere': 'The model on your server',

  // The conversations.
  'messages.none': 'No messages yet',
  'messages.person.on': 'somebody on {host}',
  'messages.you': 'You',
  'messages.new.one': '{count} new message',
  'messages.new.other': '{count} new messages',
  'messages.earlier': 'Earlier messages',
  'messages.write': 'Write a message',
  'messages.waiting': '{name} can read this once they follow {host}.',
  'messages.unfollowed': 'You do not follow {host}, so what they write is not shown.',
  'messages.unfollowed.go': 'Follow {host}',

  // What went wrong.
  'messages.sending': 'Sending',
  'messages.failed.off': 'Take messages first, so people can answer you.',
  'messages.failed.long': 'That is too long for one message.',
  'messages.failed.nobody': 'That person takes no messages just now.',
  'messages.failed.many': 'A group is at most 16 people.',
  'messages.failed.unread': 'Your host could not be read just now, so nothing was sent.',
  'messages.failed.refused': 'It was not sent: {reason}',
  'messages.failed.plain': 'It was not sent. Your host refused it.',
} as const)

export type MessageWord = keyof typeof MESSAGE_WORDS
type Counted = { [K in MessageWord]: K extends `${infer Stem}.other` ? Stem : never }[MessageWord]

const fill = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (hole, name: string) => name in params ? String(params[name]) : hole) : text

/** What a key says in the reader's language, else in English. Never throws. */
export function say(key: MessageWord, params?: Record<string, string | number>): string {
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(key, params) } catch { said = undefined }
  return fill(said && said !== key ? said : MESSAGE_WORDS[key], params)
}

/** Words that count, in the reader's language (the provider picks the plural), else English's two. */
export function sayCount(stem: Counted, count: number): string {
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(stem, { count }) } catch { said = undefined }
  return fill(said && said !== stem ? said : MESSAGE_WORDS[`${stem}.${count === 1 ? 'one' : 'other'}` as MessageWord], { count })
}

/** The other ways an option may be typed, in the reader's language and in English. */
export const sayWays = (key: MessageWord): string[] => [...new Set([...say(key).split('|'), ...MESSAGE_WORDS[key].split('|')])]
