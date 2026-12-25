const cut = new Intl.Segmenter('hi', { granularity: 'grapheme' })

/** Splits a name into the letters a person would count: ni-shaa-d is three in Hindi, not five. */
export function split(name: string): string[] {
  return [...cut.segment(name.normalize('NFC'))].map((s) => s.segment).filter((s) => /[\p{L}\p{N}]/u.test(s))
}
