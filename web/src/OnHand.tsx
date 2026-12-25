import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Mark } from '../../shared/art.ts'
import { draw, type Glyph, type Style } from '../../shared/design.ts'
import { Fit, handed } from '../../shared/fit.ts'
import { add, mul, type P } from '../../shared/geom.ts'
import type { Ink } from '../../shared/paint.ts'
import { readSkin } from '../../shared/skin.ts'
import { Dialog } from './Dialog.tsx'
import { jointsIn, Steady, tracker } from './tracker.ts'

/** Lays the marks on a picture. Lines of the same thickness are drawn in one go, to keep up with a camera. */
export function layOn(x: CanvasRenderingContext2D, marks: Mark[], unit: number, ink: Ink) {
  const groups = new Map<number, Path2D>(), solid = new Path2D()
  for (const m of marks) {
    if (m.k === 'line') {
      const w = Math.round((m.w / unit) * 2) / 2
      let g = groups.get(w)
      if (!g) groups.set(w, (g = new Path2D()))
      m.p.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])))
    } else if (m.k === 'dot') (solid.moveTo(m.c[0] + m.r, m.c[1]), solid.arc(m.c[0], m.c[1], m.r, 0, 7))
    else for (const c of m.p) (c.forEach((p, i) => (i ? solid.lineTo(p[0], p[1]) : solid.moveTo(p[0], p[1]))), solid.closePath())
  }
  const go = (colour: string, alpha: number, mode: GlobalCompositeOperation, grow = 0, dx = 0, dy = 0) => {
    x.save()
    x.translate(dx * unit, dy * unit)
    x.globalCompositeOperation = mode
    x.globalAlpha = alpha
    x.lineCap = x.lineJoin = 'round'
    x.fillStyle = x.strokeStyle = colour
    x.fill(solid)
    for (const [w, p] of groups) (x.lineWidth = (w + grow) * unit), x.stroke(p)
    x.restore()
  }
  if (ink === 'stain') {
    go('#c9714a', 0.35, 'multiply', 3)
    go('#8a2f16', 0.94, 'multiply')
  } else {
    go('#1e0e04', 0.35, 'multiply', 1, 1.4, 2)
    go('#2f2413', 0.96, 'source-over')
    if (unit > 0.45) {
      x.save()
      x.translate(-0.7 * unit, -0.9 * unit)
      x.strokeStyle = 'rgba(214,196,140,.42)'
      x.lineWidth = 0.9 * unit
      for (const [w, p] of groups) if (w > 3.4) x.stroke(p)
      x.restore()
    }
  }
}

interface Props { recipe: { seed: string; style: Style; level: 0 | 1 | 2 }; letters: Glyph[]; onClose: () => void }

export default function OnHand({ recipe, letters, onClose }: Props) {
  const [mode, setMode] = useState<'choose' | 'camera' | 'still'>('choose')
  const [say, setSay] = useState('')
  const [ink, setInk] = useState<Ink>('stain')
  const [width, setWidth] = useState(1)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [saved, setSaved] = useState('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const still = useRef<{ picture: HTMLCanvasElement; joints: P[] | null } | null>(null)
  const live = useRef({ ink, width })
  live.current = { ink, width }

  // a left and a right version, so letters read the right way round on either hand
  const fits = useMemo(() => {
    const make = (thumbLeft: boolean) => new Fit(draw({ ...recipe, thumbLeft }, letters).marks, thumbLeft)
    const made: { l?: Fit; r?: Fit } = {}
    return (j: P[]) => (handed(j) > 0 ? (made.r ??= make(false)) : (made.l ??= make(true)))
  }, [recipe.seed, recipe.style, recipe.level, letters])

  // what was measured on this hand, followed slowly while the camera runs
  const size = useRef({ fingers: 1, wrist: 148, shift: [0, 0] as P })
  const work = useRef<{ small: HTMLCanvasElement; layer: HTMLCanvasElement } | null>(null)

  const show = useCallback((picture: CanvasImageSource, w: number, h: number, joints: P[] | null, moving = false) => {
    const c = canvas.current
    if (!c) return
    if (c.width !== w || c.height !== h) (c.width = w), (c.height = h)
    const x = c.getContext('2d')!
    x.drawImage(picture, 0, 0, w, h)
    if (!joints) return
    const { small, layer } = (work.current ??= { small: document.createElement('canvas'), layer: document.createElement('canvas') })
    const k = 240 / Math.max(w, h)
    small.width = Math.round(w * k)
    small.height = Math.round(h * k)
    const s = small.getContext('2d', { willReadFrequently: true })!
    s.drawImage(c, 0, 0, small.width, small.height)
    const img = s.getImageData(0, 0, small.width, small.height)
    const skin = readSkin(img.data, small.width, small.height, joints.map((p): P => [p[0] * k, p[1] * k]))
    const old = size.current, follow = moving ? 0.12 : 1
    const go = (from: number, to: number) => from + (to - from) * follow
    size.current = {
      fingers: go(old.fingers, skin?.fingers ?? 1), wrist: go(old.wrist, skin?.wristHalf ?? 148),
      shift: skin?.wrist ? [go(old.shift[0], skin.wrist[0] / k), go(old.shift[1], skin.wrist[1] / k)] : moving ? old.shift : [0, 0],
    }
    const now = size.current
    const placed = joints.map((p, i) => (i === 0 ? add(p, now.shift) : i === 1 ? add(p, mul(now.shift, 0.4)) : p))
    const { marks, unit } = fits(joints).on(placed, live.current.width * now.fingers, now.wrist)
    if (layer.width !== w || layer.height !== h) (layer.width = w), (layer.height = h)
    const y = layer.getContext('2d')!
    y.globalCompositeOperation = 'copy'
    y.drawImage(c, 0, 0)
    y.globalCompositeOperation = 'source-over'
    layOn(y, marks, unit, live.current.ink)
    if (skin) {
      for (let i = 0; i < skin.alpha.length; i++) img.data[i * 4 + 3] = skin.alpha[i]
      s.putImageData(img, 0, 0)
      y.globalCompositeOperation = 'destination-in'
      y.imageSmoothingQuality = 'high'
      y.drawImage(small, 0, 0, w, h)
    }
    x.drawImage(layer, 0, 0)
  }, [fits])

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
  }, [])
  useEffect(() => stop, [stop])

  const startCamera = async (side: 'environment' | 'user') => {
    stop()
    setMode('camera')
    setSaved('')
    setFacing(side)
    setSay('Starting the camera…')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: side, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
      stream.current = s
      const v = document.createElement('video')
      v.playsInline = v.muted = true
      v.srcObject = s
      await v.play()
      setSay('Getting ready to find your hand. The first time takes a few seconds.')
      await tracker()
      const steady = new Steady()
      let seen = 0
      const frame = document.createElement('canvas')
      const loop = async (now: number) => {
        if (stream.current !== s || !canvas.current) return
        const k = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight))
        const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k)
        if (frame.width !== w || frame.height !== h) (frame.width = w), (frame.height = h)
        // the hand is looked for and drawn on in one and the same picture, so the pattern cannot trail behind
        frame.getContext('2d')!.drawImage(v, 0, 0, w, h)
        const raw = await jointsIn(frame, w, h, now)
        if (stream.current !== s) return
        const joints = raw ? steady.next(raw, now, Math.max(w, h)) : (steady.lose(), null)
        show(frame, w, h, joints, true)
        still.current = { picture: frame, joints }
        if (!!joints !== seen > 0) setSay(joints ? '' : 'Hold one hand flat in front of the camera, fingers a little apart.')
        seen = joints ? 1 : 0
        requestAnimationFrame(loop)
      }
      setSay('Hold one hand flat in front of the camera, fingers a little apart.')
      requestAnimationFrame(loop)
    } catch (e) {
      stop()
      setMode('choose')
      setSay((e as Error).name === 'NotAllowedError' ? 'The camera is blocked for this page. You can choose a photo instead.' : 'The camera could not be used here. You can choose a photo instead.')
    }
  }

  const freeze = () => {
    if (!still.current) return
    stop()
    setMode('still')
    setSay(still.current.joints ? '' : 'There is no hand in this picture.')
  }

  const openPhoto = async (file: File | undefined) => {
    if (!file) return
    stop()
    setMode('still')
    setSaved('')
    setSay('Finding your hand. The first time takes a few seconds.')
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
      const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
      const picture = document.createElement('canvas')
      picture.width = Math.round(bmp.width * k)
      picture.height = Math.round(bmp.height * k)
      picture.getContext('2d')!.drawImage(bmp, 0, 0, picture.width, picture.height)
      show(picture, picture.width, picture.height, null)
      const joints = await jointsIn(picture, picture.width, picture.height)
      still.current = { picture, joints }
      show(picture, picture.width, picture.height, joints)
      setSay(joints ? '' : 'No hand was found in this photo. Try one with the whole hand open and flat, on a plain background.')
    } catch {
      setMode('choose')
      setSay('That file could not be opened as a photo.')
    }
  }

  // redraw a still picture when a setting changes
  useEffect(() => {
    const s = still.current
    if (mode === 'still' && s?.picture && s.joints) show(s.picture, s.picture.width, s.picture.height, s.joints)
  }, [ink, width, mode, show])

  const save = () => canvas.current?.toBlob(async (blob) => {
    if (!blob) return
    const file = new File([blob], 'my-mehndi.jpg', { type: 'image/jpeg' })
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {})
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = file.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    setSaved('Saved.')
  }, 'image/jpeg', 0.93)

  const pick = (words: string, look: string) => (
    <label className={look}>{words}<input type="file" accept="image/*" className="hidden" onChange={(e) => (void openPhoto(e.target.files?.[0]), (e.target.value = ''))} /></label>
  )

  return (
    <Dialog title="On your own hand" onClose={onClose} wide>
      {mode === 'choose' ? (
        <>
          <p>Hold your hand up to the camera and the pattern follows it. Or use a photo of an open hand, palm or back.</p>
          <div className="go">
            <button type="button" className="button" onClick={() => startCamera('environment')}>Use the camera</button>
            {pick('Choose a photo', 'plain')}
          </div>
          {say && <p className="note bad" role="alert">{say}</p>}
          <p className="note">Your picture never leaves this device.</p>
        </>
      ) : (
        <>
          <div className={`photo ${mode === 'camera' && facing === 'user' ? 'mirror' : ''}`}><canvas ref={canvas} aria-label="Your hand with the mehndi on it" role="img" /></div>
          <p className="note" role="status">{say || (mode === 'camera' ? 'Turn your hand, bring it closer. Keep it when you like it.' : '\u00a0')}</p>
          <div className="row tight">
            <label className="slide">Finger width <input type="range" min="0.75" max="1.35" step="0.01" value={width} onChange={(e) => setWidth(+e.target.value)} /></label>
            <label className="tick"><input type="checkbox" checked={ink === 'paste'} onChange={(e) => setInk(e.target.checked ? 'paste' : 'stain')} /> Still wet</label>
          </div>
          <div className="go">
            {mode === 'camera' ? (
              <>
                <button type="button" className="button" onClick={freeze}>Keep this one</button>
                <button type="button" className="plain" onClick={() => startCamera(facing === 'user' ? 'environment' : 'user')}>Other camera</button>
              </>
            ) : (
              <>
                <button type="button" className="button" onClick={save}>{saved || 'Save the picture'}</button>
                <button type="button" className="plain" onClick={() => startCamera(facing)}>Use the camera</button>
              </>
            )}
            {pick('Choose a photo', 'plain')}
          </div>
        </>
      )}
    </Dialog>
  )
}
