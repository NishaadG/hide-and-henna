import { describe, expect, it } from 'vitest'
import { glyphs } from '../server/glyphs.ts'
import { split } from '../shared/split.ts'
import { draw, STYLES } from '../shared/design.ts'
import { Fit, handed } from '../shared/fit.ts'
import { dist, inside, type P } from '../shared/geom.ts'
import { JOINTS, OUTLINE } from '../shared/hand.ts'
import { readSkin } from '../shared/skin.ts'

const name = glyphs('Aanya')!

describe('letters', () => {
  it('counts letters the way people do', () => {
    expect(split('निशाद')).toEqual(['नि', 'शा', 'द'])
    expect(split('Mary-Ann O')).toHaveLength(8)
  })
  it('knows ten scripts and says so when it does not know one', () => {
    for (const n of ['Zoë', 'निशाद', 'નિશા', 'ਸਿਮਰਨ', 'தமிழ்', 'অনন্যা', 'عائشہ', 'ಕಾವ್ಯ', 'శ్రావణి', 'മീര']) expect(glyphs(n), n).not.toBeNull()
    expect(glyphs('王')).toBeNull()
  })
})

describe('designs', () => {
  it('are the same every time for the same recipe', () => {
    for (const style of STYLES) {
      const r = { seed: 's1', style, level: 1, thumbLeft: false } as const
      expect(draw(r, name)).toEqual(draw(r, name))
    }
  })
  it('hide every letter once, apart from each other, for 90 hands', { timeout: 90000 }, () => {
    for (const style of STYLES)
      for (let i = 0; i < 30; i++) {
        const long = glyphs(i % 2 ? 'Priyadarshini' : 'दीपिका')!
        const d = draw({ seed: `n${i}`, style, level: (i % 3) as 0 | 1 | 2, thumbLeft: i % 4 === 0 }, long)
        expect(d.spots.map((s) => s.letter)).toEqual(long.map((_, k) => k))
        for (const a of d.spots) for (const b of d.spots) if (a !== b) expect(dist(a.c, b.c)).toBeGreaterThan(Math.max(a.r, b.r))
        for (let k = 0; k < long.length; k++) expect(d.marks.some((m) => m.letter === k)).toBe(true)
      }
  })
  it('leave everything else alone when a letter is added', () => {
    for (const style of STYLES) {
      const r = { seed: 's9', style, level: 1, thumbLeft: false } as const
      const a = draw(r, glyphs('Kab')!), b = draw(r, glyphs('Kabi')!)
      expect(b.spots.slice(0, 3)).toEqual(a.spots)
      const before = new Set(a.marks.map((m) => JSON.stringify(m)))
      const changed = b.marks.filter((m) => !before.has(JSON.stringify(m)))
      expect(changed.length).toBeLessThan(b.marks.length * 0.1)
    }
  })
  it('never flips the letters on a left hand', () => {
    const one = glyphs('F')!
    const xs = (thumbLeft: boolean) => {
      const m = draw({ seed: 'q', style: 'bel', level: 0, thumbLeft }, one).marks.find((k) => k.letter === 0)!
      return m.k === 'fill' ? m.p[0] : []
    }
    const area = (p: P[]) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * a[1], 0)
    expect(Math.sign(area(xs(true)))).toBe(Math.sign(area(xs(false))))
  })
})

describe('fitting', () => {
  const d = draw({ seed: 'f', style: 'mandala', level: 1, thumbLeft: false }, name)
  const pts = (ms: typeof d.marks) => ms.flatMap((m) => (m.k === 'line' ? m.p : m.k === 'dot' ? [m.c] : m.p.flat()))
  it('leaves the standard hand unchanged', () => {
    const { marks } = new Fit(d.marks, false).on(JOINTS)
    const a = pts(d.marks), b = pts(marks)
    expect(Math.max(...a.map((p, i) => dist(p, b[i])))).toBeLessThan(0.05)
  })
  it('follows a turned, shrunk and moved hand exactly', () => {
    const c = Math.cos(0.7) * 0.4, s = Math.sin(0.7) * 0.4
    const move = (p: P): P => [p[0] * c - p[1] * s + 900, p[0] * s + p[1] * c + 40]
    const a = pts(d.marks).map(move), b = pts(new Fit(d.marks, false).on(JOINTS.map(move)).marks)
    expect(Math.max(...a.map((p, i) => dist(p, b[i])))).toBeLessThan(0.1)
  })
  it('puts a mirrored design on a mirrored hand', () => {
    const left = draw({ seed: 'f', style: 'mandala', level: 1, thumbLeft: true }, name)
    const joints = JOINTS.map(([x, y]) => [1000 - x, y] as P)
    expect([handed(JOINTS), handed(joints)]).toEqual([1, -1])
    const a = pts(left.marks), b = pts(new Fit(left.marks, true).on(joints).marks)
    expect(Math.max(...a.map((p, i) => dist(p, b[i])))).toBeLessThan(0.1)
  })
})

describe('reading the skin', () => {
  // a plain picture of the standard hand, a third of its size: skin inside the outline, table outside
  const W = 340, H = 500, k = 1 / 3
  const picture = (skin: number[], table: number[]) => {
    const px = new Uint8ClampedArray(W * H * 4)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px.set([...(inside(OUTLINE, [x / k, y / k]) ? skin : table), 255], (y * W + x) * 4)
    return px
  }
  const joints = (dx = 0) => JOINTS.map((p, i): P => [(p[0] + (i === 0 ? dx : 0)) * k, p[1] * k])
  for (const [name, skin] of [['light', [236, 196, 160]], ['brown', [196, 136, 92]], ['dark', [104, 66, 44]]] as const)
    it(`finds the edges of a ${name} hand on a grey table`, () => {
      const s = readSkin(picture([...skin], [185, 185, 180]), W, H, joints(-60))!
      const at = (x: number, y: number) => s.alpha[Math.round(y * k) * W + Math.round(x * k)]
      expect(at(500, 1000)).toBe(255)
      expect(at(130, 1300)).toBe(0)
      expect(s.wrist![0] / k).toBeGreaterThan(40) // pulled back from 60 units off
      expect(s.wrist![0] / k).toBeLessThan(80)
      expect(s.fingers!).toBeGreaterThan(0.85)
      expect(s.fingers!).toBeLessThan(1.15)
    })
  it('keeps the whole pattern when the table has the colour of the skin', () => {
    const s = readSkin(picture([196, 136, 92], [196, 136, 92]), W, H, joints())!
    expect(s.alpha.every((a) => a === 255)).toBe(true)
    expect([s.wrist, s.wristHalf, s.fingers]).toEqual([null, null, null])
  })
})
