import type { HandLandmarker } from '@mediapipe/tasks-vision'
import type { P } from '../../shared/geom.ts'

let ready: Promise<HandLandmarker> | undefined
let mode: 'IMAGE' | 'VIDEO' = 'IMAGE'

/** Computers without a graphics card only pretend to have one, and are quicker without the pretending. */
function realGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) return false
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  return !/swiftshader|llvmpipe|software|basic render/i.test(name)
}

/** Finds the 21 joints of a hand. Everything runs in this browser, from files on our own address. */
export function tracker() {
  return (ready ??= (async () => {
    const { HandLandmarker } = await import('@mediapipe/tasks-vision')
    const packed = await fetch('/tracker/vision_wasm_internal.bin')
    if (!packed.ok || !packed.body) throw new Error('the hand finder could not be loaded')
    const wasm = await new Response(packed.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': 'application/wasm' } }).blob()
    const files = { wasmLoaderPath: '/tracker/vision_wasm_internal.js', wasmBinaryPath: URL.createObjectURL(wasm) }
    const make = (delegate: 'GPU' | 'CPU') =>
      HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/tracker/hand_landmarker.task', delegate }, runningMode: 'IMAGE', numHands: 1, minHandDetectionConfidence: 0.4, minTrackingConfidence: 0.5 })
    return realGraphics() ? make('GPU').catch(() => make('CPU')) : make('CPU')
  })().catch((e) => ((ready = undefined), Promise.reject(e))))
}

export async function jointsIn(source: HTMLCanvasElement | HTMLVideoElement, w: number, h: number, time?: number): Promise<P[] | null> {
  const t = await tracker()
  const want = time === undefined ? 'IMAGE' : 'VIDEO'
  if (want !== mode) (await t.setOptions({ runningMode: want }), (mode = want))
  const found = time === undefined ? t.detect(source) : t.detectForVideo(source, time)
  const hand = found.landmarks[0]
  return hand ? hand.map((q): P => [q.x * w, q.y * h]) : null
}

/** Steadies the joints: still hands stay still, quick moves are followed at once. */
export class Steady {
  private last: P[] | null = null
  private speed: number[] = []
  private t = 0
  next(j: P[], now: number, size: number): P[] {
    if (!this.last || now - this.t > 400) return (this.t = now), (this.speed = j.map(() => 0)), (this.last = j)
    const dt = Math.max(1, now - this.t) / 1000
    this.t = now
    return (this.last = j.map((p, i) => {
      const q = this.last![i]
      const v = Math.hypot(p[0] - q[0], p[1] - q[1]) / size / dt
      this.speed[i] += (v - this.speed[i]) * 0.4
      const cut = 1.4 + 26 * this.speed[i]
      const a = 1 / (1 + 1 / (2 * Math.PI * cut * dt))
      return [q[0] + (p[0] - q[0]) * a, q[1] + (p[1] - q[1]) * a]
    }))
  }
  lose() { this.last = null }
}
