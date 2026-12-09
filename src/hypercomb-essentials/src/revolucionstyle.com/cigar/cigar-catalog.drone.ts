// revolucionstyle.com/cigar/cigar-catalog.drone.ts
//
// The cigar catalog's one behaviour. The catalog itself
// (cigar-catalog.service.ts) is a dependency: it exports a class and
// registers nothing. This bee makes the one instance the hive shares and
// registers it under the key its readers already ask for, each at the moment
// of use and each content with no answer: the journal form when an entry is
// saved (journal/journal-entry.drone.ts), the journal scene's humidor seal
// when its choices are offered (decor/artifacts/seal/seals/humidor.ts), and
// whoever hears the participant's entries or the shared `cigars:record`
// rows into it (catalog-sources.ts says each source and its label).
//
// It declares no `wakesOn` and no `renders`, so it is awake from startup: a
// view that loads later always finds the catalog already here.
import { Drone } from '@hypercomb/core'
import { CigarCatalogService } from './cigar-catalog.service.js'

export class CigarCatalogDrone extends Drone {
  readonly namespace = 'revolucionstyle.com'
  override genotype = 'revolucionstyle'

  protected override listens: string[] = []
  protected override emits: string[] = []
}

// THE BEE WIRES (documentation/atomic-modules-plan.md): a dependency registers
// nothing; its owner bee registers it.
window.ioc.register('@revolucionstyle.com/CigarCatalogService', new CigarCatalogService())

// The bee registers itself like every drone: the preloader knows a bee by the
// instance its module registered.
window.ioc.register('@revolucionstyle.com/CigarCatalogDrone', new CigarCatalogDrone())
