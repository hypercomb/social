// scripts/business-card/card-reader.entry.ts
//
// THE READER THE PAGE CARRIES. In the hive the page asks the hive's own
// CardReader (commands/card.queen.ts). On its own, at a domain whose owner
// turned the page's version on, it reads held addresses itself, with this: the
// same functions, bundled into the page when the page is built, so the reader
// is part of the bytes that were reviewed.

import { cardAtHead, type CardAtHead } from '../../hypercomb-essentials/src/commands/card-read.js'
import { heldAddressReader } from '../../hypercomb-essentials/src/sharing/held-address-reader.js'
import { readAddressHead, readFromHost } from '../../hypercomb-essentials/src/sharing/published-address.js'

const reader = heldAddressReader<CardAtHead>({
  readHead: address => readAddressHead(address),
  readCard: (head, host) => {
    const bytes = (sig: string): Promise<Uint8Array | null> => readFromHost(host, sig)
    return cardAtHead(head, { layer: bytes, resource: bytes })
  },
})

export const head = reader.head
export const card = reader.card
/** A card's theme or picture, by its signature, from the card's own host. */
export const bytes = (host: string, sig: string): Promise<Uint8Array | null> => readFromHost(host, sig)
