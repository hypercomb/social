// sharing/features.queen.ts
//
// `features` — which features exist only for participants.
//
//   features                          list them
//   features participant <name…>      readers of your sites never load these
//   features everyone <name…>         give them back to every reader
//   features publish <host>           send the set, signed, to the host you
//                                     name — there is no default host
//
// The set is the `features:participant` pool (participant-features.ts); the
// publish folds it into one snapshot and names it in your signed index.

import { EffectBus, I18N_IOC_KEY, QueenBee, get, type I18nProvider } from '@hypercomb/core'
import { zoneDoor } from './zone-door.js'
import {
  addParticipantFeature,
  listParticipantFeatures,
  publishParticipantFeatures,
  removeParticipantFeature,
} from './participant-features.js'

const say = (type: string, message: string): void => {
  EffectBus.emit('toast:show', { type, title: 'features', message, duration: 6000 })
}

export class FeaturesQueenBee extends QueenBee {
  readonly namespace = 'diamondcoreprocessor.com'
  readonly command = 'features'
  override description = 'Which features exist only for participants — readers of your published sites never load them'
  override examples = [
    { input: 'features', result: 'Lists the participant-only features' },
    { input: 'features participant assistant editor', result: 'Readers of your sites never load the assistant or the editor' },
    { input: 'features everyone editor', result: 'Gives the editor back to every reader' },
    { input: 'features publish yourdomain.com', result: 'Sends the set, signed, to yourdomain.com' },
  ]

  // `publish` was itself a behaviour word (now `share`) — the whole line is this word's.
  override rawArgs = true

  protected async execute(args: string): Promise<void> {
    const [verb = '', ...rest] = args.trim().split(/\s+/).filter(Boolean)
    if (verb === 'participant') {
      const added = (await Promise.all(rest.map(addParticipantFeature))).filter(Boolean)
      say(added.length ? 'success' : 'warning', added.length
        ? `Participant-only: ${added.join(', ')}. Run "features publish" to tell your readers.`
        : 'Name a feature by its layer name, e.g. "features participant assistant".')
      return
    }
    if (verb === 'everyone') {
      const given = rest.filter(Boolean)
      for (const name of given) await removeParticipantFeature(name)
      say('success', `Back for every reader: ${given.join(', ') || 'nothing named'}. Run "features publish" to tell them.`)
      return
    }
    if (verb === 'publish') {
      // Only to a host the participant names (jwize 2026-10-11: no default host).
      await this.#publish(zoneDoor(rest[0] ?? ''))
      return
    }
    const names = await listParticipantFeatures()
    say('info', names.length ? `Participant-only: ${names.join(', ')}` : 'No feature is participant-only yet.')
  }

  async #publish(host: string): Promise<void> {
    if (!host) {
      const said = get<I18nProvider>(I18N_IOC_KEY)?.t?.('features.publish.nohost')
      say('warning', said && said !== 'features.publish.nohost' ? said : 'No host is named, so the set was not sent — say features publish <host>.')
      return
    }
    const result = await publishParticipantFeatures(host)
    if (!result.ok) { say('error', `The set could not be published to ${host}: ${result.reason}`); return }
    say('success', `Published to ${host}: readers of your sites skip ${result.names.length ? result.names.join(', ') : 'nothing'}.`)
  }
}

const _features = new FeaturesQueenBee()
window.ioc.register('@diamondcoreprocessor.com/FeaturesQueenBee', _features)
