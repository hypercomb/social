// revolucionstyle.com/decor/kit/parts/band/band.ts
//
// THE BAND, AS A PLAIN PART: the one seam through which an artifact or a
// page takes the band (documentation/journal-traits-and-units.md, section
// 3.4; W3-R07). The cigar paints its house bands here, the band book and the
// humidor's cigars their maker's bands, and the flat page, the wall and a
// published door draw the same bands on a page. Nothing that takes the band
// here takes another artifact: these are pictures and page parts, never the
// band trait itself (band-decor.ts, brought only by its word, `band`).
//
//   band-house.ts   the house's two bands, painted once round (D-7)
//   band-maker.ts   the maker's band, flat or wrapped, its print and its
//                   gilt; whose print a maker lies in
//   band-page.ts    both, as a page draws them

export {
  HOUSE_BAND_PICTURE, HOUSE_BAND_WIDTH, HOUSE_BAND_WORD, HOUSE_BAND_WORD_MOST, HOUSE_NAME,
  bandWordAt, paintHiveBand, paintSecondBand,
  type BandWordSetting,
} from './band-house.js'
export {
  BAND_PRINTS, MAKER_BAND, MAKER_BAND_PAINT, MAKER_BAND_SHAPE,
  bandInks, bandPrint, isBandPrint, makerBandArrays, makerInitials, nameFit, paintMakerBand, paintMakerBandBack,
  paintMakerBandGilt, paintMakerBandWrapped, paintMakerBandWrappedGilt, twoLines,
  type BandInks, type BandPrint, type WrappedBandOptions,
} from './band-maker.js'
export {
  BAND_NAME, BAND_ROOT, houseBandsArt, makerBandElement, makerBandStyle,
  type HouseBandsPlace, type MakerBandPage,
} from './band-page.js'
