import { glyphs, split } from '../server/glyphs.ts'
for (const n of ['Nishaad', 'निशाद', 'श्रीकृष्ण', 'નિશાદ', 'ਸਿਮਰਨ', 'தமிழ்', 'অনন্যা', 'عائشہ', 'ಕಾವ್ಯ', 'శ్రావణి', 'മീര', 'José', 'Zoë', '王', 'A1']) console.log(n, split(n), glyphs(n)?.map((g) => `${g.text}:${g.shape.length}/${g.wide.toFixed(2)}`).join(' ') ?? 'no font')
