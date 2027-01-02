// celebration/celebration-words.ts
//
// EVERY WORD THE CELEBRATION SAYS, in English, by its key. The host's
// catalogs (hypercomb-shared/i18n/<locale>.json) carry the same keys in every
// language the app speaks; these are what is said where a catalog has no
// answer, and what the keys-parity spec holds the catalogs to.
//
// Pure: it exports and never registers.

import { I18N_IOC_KEY, get, type I18nProvider } from '@hypercomb/core'

export const CELEBRATION_WORDS = Object.freeze({
  'slash.celebration': 'Open a celebration of life on a tile: a place family and friends are invited to post to, kept by the family together',
  'view.celebration': 'Celebration of life',
  'view.celebration.description': 'A place people are invited to post memories and messages to. The family approves what is posted, and each family host keeps a copy.',
  'celebration.word.root': 'Select a tile or step into one first: a celebration lives on a tile.',
  'celebration.pool.pages.one': '{count} page',
  'celebration.pool.pages.other': '{count} pages',
  'celebration.pool.places.one': '{count} celebration',
  'celebration.pool.places.other': '{count} celebrations',

  'celebration.close': 'Back',
  'celebration.look': 'Look',
  'celebration.family': 'Family',
  'celebration.unread': 'This celebration could not be read just now.',

  'celebration.begin.title': 'Who is this celebration for?',
  'celebration.begin.name': 'Their name',
  'celebration.begin.words': 'A few words: their dates, a line about them',
  'celebration.begin.picture': 'Choose a picture',
  'celebration.begin.picture.change': 'Choose another picture',
  'celebration.begin.go': 'Begin',
  'celebration.begin.save': 'Save',
  'celebration.begin.needsName': 'Write their name first.',
  'celebration.begin.failed': 'The celebration could not be saved. Nothing was changed.',
  'celebration.begin.pictureFailed': 'That picture could not be kept.',
  'celebration.edit': 'Change the name, words or picture',

  'celebration.write.cancel': 'Not now',

  'celebration.page.share': 'Share',

  'celebration.share.failed': 'It could not be shared: {reason}',
  'celebration.share.failedPlain': 'It could not be shared just now. Nothing was changed.',
  'celebration.share.noHost': 'Name your home domain first, in the hosts window. That is where your pages are shared from.',
  'celebration.share.done': 'Shared from {host}.',

  'celebration.family.title': 'Kept by the family',
  'celebration.family.close': 'Close',
  'celebration.invite.title': 'Inviting people',
  'celebration.invite.unpublished': 'Publish this tile as a page first. The address of that page is the invitation.',
  'celebration.invite.open': 'Anyone with this link can write a page. Nothing they send is shared until you publish it.',
  'celebration.invite.copied': 'Copied.',
  'celebration.invite.until': 'Open until {date}.',
  'celebration.invite.poolTitle': 'Pages for {name}',

  'celebration.keepers.title': 'Kept by',
  'celebration.keepers.words': 'Everyone here keeps a copy. Each approves what comes through their own page, and backs up what the others approved.',
  'celebration.keepers.none': 'Nobody you follow keeps a copy yet.',
  'celebration.keepers.own': 'yours',
  'celebration.keepers.unshared': 'Yours is not shared yet, so the people who follow you cannot find it to keep a copy.',
  'celebration.keepers.share': 'Share this celebration',
  'celebration.keepers.shared': 'Yours is shared from {host}. Anyone who follows {host} can keep a copy.',
  'celebration.keepers.lacks.one': '{host} has not backed up {count} page yet.',
  'celebration.keepers.lacks.other': '{host} has not backed up {count} pages yet.',

  'celebration.follow.host': 'Follow a family member',
  'celebration.follow.hostWords': 'Type the domain they share from, or paste the invite link they gave you. You will then see what they keep, and what they approve.',
  'celebration.follow.placeholder': 'family.example',
  'celebration.follow.go': 'Follow',
  'celebration.follow.bad': 'That is not a host name.',
  'celebration.follow.done': 'You now follow {host}.',
  'celebration.reply.go': 'Follow and send my address',
  'celebration.reply.sent': 'You now follow {host}. They have been sent your address, {own}.',
  'celebration.reply.alone': 'You now follow {host}. You have no host of your own yet, so no address was sent.',
  'celebration.reply.failed': 'You now follow {host}, but your address could not be sent. The link may have closed.',
  'celebration.follow.title': 'Or keep a copy of one your family already has',
  'celebration.follow.none': 'Nobody you follow shares a celebration yet.',
  'celebration.follow.from': 'Kept by {hosts}',
  'celebration.follow.keep': 'Keep a copy here',
  'celebration.follow.failed': 'It could not be brought here whole. Nothing was changed.',
  'celebration.cover.follow': 'To keep a copy of this celebration yourself, follow {host} in your own hive.',

  'celebration.backup.title': 'Backing up',
  'celebration.backup.none': 'Everything the family has approved is on your host too.',
  'celebration.backup.some.one': '{count} page approved on another family host is not on yours yet.',
  'celebration.backup.some.other': '{count} pages approved on other family hosts are not on yours yet.',
  'celebration.backup.go': 'Back them up',
  'celebration.backup.done.one': '{count} page backed up and shared from your host.',
  'celebration.backup.done.other': '{count} pages backed up and shared from your host.',
  'celebration.backup.keptOnly.one': '{count} page backed up. It could not be shared from your host just now.',
  'celebration.backup.keptOnly.other': '{count} pages backed up. They could not be shared from your host just now.',
  'celebration.backup.failed.one': '{count} page could not be backed up: a picture it names was not served.',
  'celebration.backup.failed.other': '{count} pages could not be backed up: a picture they name was not served.',

  'celebration.look.day': 'Day',
  'celebration.look.evening': 'Evening',

  // What the journal's pages say their own way here (celebration-view.drone.ts `voice`).
  'celebration.pages.invite': 'Start with your name, then write what you would like to share about {name}.',
  'celebration.pages.start': 'This is a celebration of the life of {name}. Here is what you can do:',
  'celebration.pages.start.new': 'Add a new page',
  'celebration.pages.none': 'Nobody has shared a page yet. Yours can be the first.',
  'celebration.pages.none.closed': 'No page is shared here yet, and the family is not taking new pages just now.',

  // A network of celebrations: the same app, as a registry of the ones families keep on hosts of their own.
  'celebration.network.title': 'Celebration of life network',
  'celebration.network.words': 'A place to find the people we remember, each kept by their own family.',
  'celebration.network.start': 'Welcome. This is where families share the lives of the people they love. Who are you here for? Type their name, or choose:',
  'celebration.network.start.add': 'Add a memory or a message for someone',
  'celebration.network.start.all': 'See every celebration',
  'celebration.network.start.own': 'Add a celebration of your own',
  'celebration.network.all': 'Celebrations',
  'celebration.network.type': 'A name or a question',
  'celebration.network.ai.reads': 'An AI reads what you type here, to help answer you.',
  'celebration.network.who': 'Who is it for? Open their page, and the chat there will help you write it. Their family reads it before anyone else does.',
  'celebration.network.found': 'Open their page:',
  'celebration.network.unknown': 'Nobody by that name is here yet. Try another part of their name, or look through every celebration.',
  'celebration.network.none': 'The first celebration will be here soon.',
  'celebration.network.own': 'A celebration is kept by its own family, on a host of their own, and signed with their own key. Open a hive of your own, connect your domain, and publish the celebration at its own address. Then open Family on it and ask {host} to list it.',
  'celebration.network.own.hive': 'Open a hive of your own',
  'celebration.network.own.steps': 'Read the steps',
  'celebration.network.own.keeper': 'Publish it from its own tile, at an address of your own. It is then listed here by itself.',
  'celebration.network.off': 'Take off',
  'celebration.network.off.ask': 'Press again to take it off the network',
  'celebration.network.take': 'Let other hosts ask to be listed',
  'celebration.network.take.ask': 'For 31 days, anyone with a host and a key of their own can ask {page} to list a celebration they keep. Nothing is listed until you publish it.',
  'celebration.network.open': 'Hosts can ask {page} to list a celebration until {until}.',
  'celebration.network.stop': 'Stop taking requests',
  'celebration.network.stop.ask': 'Hosts will no longer be able to ask {page} to list a celebration. What waits here stays for 30 days.',
  'celebration.network.waiting.none': 'Nothing is waiting. Hosts that ask to be listed appear here.',
  'celebration.network.waiting.off': 'Hosts cannot ask to be listed now.',
  'celebration.network.waiting.unpublished': 'Publish this tile as a page first. Then other hosts can ask to be listed.',
  'celebration.network.ai': 'Turn the AI chat on for visitors',
  'celebration.network.ai.ask': 'Anyone who opens {page} will be able to use the AI in the chat, and {page} pays for it. There is a limit each day.',
  'celebration.network.ai.on': 'The AI chat is on for visitors.',
  'celebration.network.notTheirs': '{host} says that key is not its own, so nothing was listed.',
  'celebration.network.noAnswer': '{host} did not say whose key that is. Try again in a moment.',

  // The welcome (celebration-welcome.ts). `voices`: what people might write of somebody, one to a line, as the line of writing says it.
  'celebration.story.again': 'Welcome',
  'celebration.story.on': 'See how it works',
  'celebration.story.find': 'Find someone',
  'celebration.story.voices': 'She sang while she cooked, and never knew we were listening.\nHe taught me to drive in an empty parking lot, and did not shout once.\nShe kept every letter I ever sent her.\nHe could fix anything except his own bicycle.\nShe always saved me the corner piece.\nHe waved from the porch until we were out of sight.\nShe knew the name of every dog on the street.\nHe laughed before he got to the end of his own jokes.\nShe told me I could, so I did.',
  'celebration.story.open': 'Their story, told by the people who knew them',
  'celebration.story.open.words': 'One person writes down something they remember. The next person adds to it, and the line goes on.',
  'celebration.story.first': 'It starts with one small thing',
  'celebration.story.first.words': 'What they cooked. What they always said. You write one memory in your own words, and it is kept with their name.',
  'celebration.story.others': 'Then someone adds a part you never knew',
  'celebration.story.others.words': 'A brother, a neighbour, a friend from work. Each of them knew a different side, and here you can read them all.',
  'celebration.story.kept': 'The family keeps it',
  'celebration.story.kept.words': 'They read every page before it is shared. Each household can keep a copy of its own, so it does not rest with one person or one company.',
  'celebration.story.asked': 'One day someone will ask what they were like',
  'celebration.story.asked.words': 'Perhaps a grandchild who has not been born yet. They can read it from the people who were there.',
  'celebration.story.own': 'You can begin your own',
  'celebration.story.own.words': 'Write down where you come from, what you learned, and what you hope they will remember. Your family can carry on from there.',
  'celebration.story.own.how': 'How to begin',
  'celebration.story.who': 'Who are you here for?',
  'celebration.cover.add': 'Add what you remember',
  'celebration.cover.read': 'Read the pages',
  'celebration.cover.pages.one': '{count} page so far, from someone who knew them.',
  'celebration.cover.pages.other': '{count} pages so far, from people who knew them.',
  'celebration.cover.none': 'Nothing is written here yet. The first words can be yours.',
  'celebration.cover.touch': 'Touch the writing to read one.',

  // Asking a network to list this one, from the Family sheet.
  'celebration.join.title': 'On a network',
  'celebration.join.words': 'A network lists celebrations so people can find them. Yours stays on {host}. Your hive signs the request, and whoever keeps the network approves it.',
  'celebration.join.first': 'Publish this celebration at an address of your own first. A network can then list it.',
  'celebration.join.host': 'The network to ask',
  'celebration.join.go': 'Ask to be listed',
  'celebration.join.sent': 'Asked. {host} will list it once it is approved there.',
  'celebration.join.bad': 'That is not a host name.',
  'celebration.join.none': 'There is no celebration of life network at {host}.',
  'celebration.join.closed': '{host} is not taking requests now.',
  'celebration.join.key': 'This hive has no key to sign with yet, so nothing was sent.',
  'celebration.join.unreached': '{host} could not be reached. Nothing was sent.',

  // A page is finished along the bottom: a visitor's goes to the family, a keeper's to everyone.
  'celebration.send': 'Send it to the family',
  'celebration.send.ask': 'The family will read this, and may share it for everyone. Nobody else can read it before that. To take it back, remove it from My entries.',
  'celebration.sent': 'Sent to the family. They will read it before it is shared.',
  'celebration.sent.seen': 'The family has looked at this.',
  'celebration.share.page': 'Share this page',
  'celebration.share.pages.one': 'Share {count} page',
  'celebration.share.pages.other': 'Share {count} pages',
  'celebration.share.again': 'Share the new version',
  'celebration.share.ready': 'Only you can see this page until you share it.',
  'celebration.share.ask': 'Everyone who opens this celebration will be able to read this page.',
  'celebration.share.needs': 'One more thing before this page can be shared.',
  'celebration.share.not': 'Not shared yet',
  'celebration.shared': 'Shared. Everyone who opens this celebration can read it.',
  'celebration.shared.changed': 'You changed this after sharing it. Everyone else still reads it as it was.',
  'celebration.sign': 'Add your name',
  'celebration.link.share': 'Share the link',
  'celebration.invite.where': 'To invite people, open “{waiting}” at the foot of the pages.',
  'celebration.unshared.one': '{count} page is kept here and not shared yet.',
  'celebration.unshared.other': '{count} pages are kept here and not shared yet.',

  // What a page's parts are called. A part's word opens its line on the page, so each is short.
  'celebration.part.signature': 'From',
  'celebration.part.photograph': 'Photograph',
  'celebration.template.life.memory.part.memory': 'Memory',
  'celebration.template.life.condolence.part.message': 'Message',

  'celebration.template.life.memory.prompt.memory': 'What is a moment with {name} that you would like to remember?',
  'celebration.template.life.memory.prompt.signature': 'How would you like to sign your memory?',
  'celebration.template.life.condolence.prompt.message': 'What would you like the family to know?',
  'celebration.template.life.condolence.prompt.signature': 'How would you like to sign your message?',
} as const)

export type CelebrationWord = keyof typeof CELEBRATION_WORDS

/** Words that count: the key's `.one` or `.other`, by `count`. */
type Counted = { [K in CelebrationWord]: K extends `${infer Stem}.other` ? Stem : never }[CelebrationWord]

const fill = (text: string, params?: Record<string, string | number>): string =>
  params ? text.replace(/\{(\w+)\}/g, (hole, name: string) => name in params ? String(params[name]) : hole) : text

/** What a key says in the reader's language, else in English. Never throws. */
export function say(key: CelebrationWord, params?: Record<string, string | number>): string {
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(key, params) } catch { said = undefined }
  return fill(said && said !== key ? said : CELEBRATION_WORDS[key], params)
}

/** Words that count, in the reader's language (the provider picks the plural), else English's two. */
export function sayCount(stem: Counted, count: number, params: Record<string, string | number> = {}): string {
  const all = { ...params, count }
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(stem, all) } catch { said = undefined }
  if (said && said !== stem) return fill(said, all)
  return fill(CELEBRATION_WORDS[`${stem}.${count === 1 ? 'one' : 'other'}` as CelebrationWord], all)
}

/** A key that may not be one of ours (a built-in template's words): its saying, else the fallback given. */
export function sayOr(key: string | null, fallback: string, params?: Record<string, string | number>): string {
  if (!key) return fill(fallback, params)
  let said: string | undefined
  try { said = get<I18nProvider>(I18N_IOC_KEY)?.t(key, params) } catch { said = undefined }
  return fill(said && said !== key ? said : (CELEBRATION_WORDS as Record<string, string>)[key] ?? fallback, params)
}

/** How a visitor's page is finished: it goes to the family. By the journal's own keys. */
const SENDING: Readonly<Record<string, CelebrationWord>> = {
  'journal.pages.send': 'celebration.send', 'journal.pages.send.this': 'celebration.send', 'journal.pages.send.ask': 'celebration.send.ask',
  'journal.pages.sent.waiting': 'celebration.sent', 'journal.pages.sent.seen': 'celebration.sent.seen',
}
/** How a keeper's is: everyone may read it. */
const SHARING: Readonly<Record<string, CelebrationWord>> = {
  'journal.pages.send': 'celebration.share.page', 'journal.pages.send.this': 'celebration.share.page',
  'journal.pages.send.again': 'celebration.share.again', 'journal.pages.send.ready': 'celebration.share.ready',
  'journal.pages.send.ask': 'celebration.share.ask', 'journal.pages.send.yes': 'celebration.page.share',
  'journal.pages.send.closed': 'celebration.share.noHost', 'journal.pages.send.unreached': 'celebration.share.failedPlain',
  'journal.pages.chat.needs': 'celebration.share.needs', 'journal.pages.sent.not.short': 'celebration.share.not',
  'journal.pages.sent.waiting': 'celebration.shared', 'journal.pages.sent.changed': 'celebration.shared.changed',
}

/** What the pages say, their own way here, where one is finished: by the journal's key. Undefined, the journal's own is said; '', nothing is. */
export function finishWord(key: string, visitor: boolean): string | undefined {
  // A keeper's pictures are shared with the page: there is nothing to warn of.
  if (!visitor && key === 'journal.pages.send.pictures') return ''
  const word = (visitor ? SENDING : SHARING)[key]
  return word && say(word)
}

/** What the pages say on a network's front, by the journal's key. */
const NETWORK: Readonly<Record<string, CelebrationWord>> = {
  'journal.pages.start': 'celebration.network.start', 'journal.pages.all': 'celebration.network.all', 'journal.pages.all.none': 'celebration.network.none',
  'journal.pages.chat.type': 'celebration.network.type', 'journal.pages.chat.ai': 'celebration.network.ai.reads',
  'journal.pages.waiting.take': 'celebration.network.take', 'journal.pages.waiting.take.ask': 'celebration.network.take.ask', 'journal.pages.waiting.open': 'celebration.network.open',
  'journal.pages.waiting.stop': 'celebration.network.stop', 'journal.pages.waiting.stop.ask': 'celebration.network.stop.ask',
  'journal.pages.waiting.none': 'celebration.network.waiting.none', 'journal.pages.waiting.off': 'celebration.network.waiting.off',
  'journal.pages.waiting.unpublished': 'celebration.network.waiting.unpublished', 'journal.pages.waiting.invite': 'celebration.link.share',
  'journal.pages.waiting.ai.off': 'celebration.network.ai', 'journal.pages.waiting.ai.ask': 'celebration.network.ai.ask', 'journal.pages.waiting.ai.on': 'celebration.network.ai.on',
}

/** A network's own word for a key of the journal's; undefined, the journal's own is said. */
export function networkWord(key: string, params?: Record<string, string | number>): string | undefined {
  const word = NETWORK[key]
  return word && say(word, params)
}
