import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, canEncodeVideo, QUALITY_VERY_HIGH } from 'mediabunny'
import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import { FAR, period, type Settings } from '../motion'
import type { Renderer, Shot } from '../render/renderer'
export type On = (p: number) => void
export type DrawAt = (t: number) => void
const even = (n: number) => Math.round(n / 2) * 2
const rest = () => new Promise<void>(r => setTimeout(r, 0))
export function fit(s: Shot, short: number): [number, number] { const k = short / Math.min(s.pw, s.ph); return [even(s.pw * k), even(s.ph * k)] }

export async function mp4(r: Renderer, s: Shot, set: Settings, draw: DrawAt, on: On): Promise<{ blob: Blob; w: number; h: number; secs: number; fps: number }> {
  const T = period(set), step = set.motion === 'Wiggle', rep = Math.max(1, Math.round(24 / set.speed)), fps = step ? set.speed * rep : 30
  const loops = Math.max(1, Math.ceil(5 / T)), per = Math.max(1, Math.round(T * fps)), n = per * loops
  for (const short of [1080, 720, 540]) {
    const [w, h] = fit(s, Math.min(short, Math.min(s.pw, s.ph)))
    if (typeof VideoEncoder !== 'undefined' && await canEncodeVideo('avc', { width: w, height: h, bitrate: 12e6 })) {
      r.size(w, h); const target = new BufferTarget(), out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), src = new CanvasSource(r.canvas, { codec: 'avc', bitrate: QUALITY_VERY_HIGH, keyFrameInterval: 1 })
      out.addVideoTrack(src, { frameRate: fps }); await out.start()
      for (let i = 0; i < n; i++) { draw(((i % per) + 0.01) / per * T); await src.add(i / fps, 1 / fps); on(i / n); if (i % 6 === 5) await rest() }
      await out.finalize(); on(1); return { blob: new Blob([target.buffer!], { type: 'video/mp4' }), w, h, secs: n / fps, fps }
    }
  }
  return recorder(r, s, T, loops, draw, on)
}
async function recorder(r: Renderer, s: Shot, T: number, loops: number, draw: DrawAt, on: On) {
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)); if (!type) throw new Error('This browser cannot write video. Save a GIF instead.')
  const [w, h] = fit(s, 720); r.size(w, h); draw(0); const rec = new MediaRecorder(r.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 12e6 }), parts: Blob[] = []; rec.ondataavailable = e => parts.push(e.data)
  const end = new Promise(res => (rec.onstop = res)); rec.start(); const t0 = performance.now(), secs = T * loops
  await new Promise<void>(res => { const f = () => { const t = (performance.now() - t0) / 1000; if (t >= secs) return res(); draw(t % T); on(t / secs); requestAnimationFrame(f) }; f() })
  rec.stop(); await end; return { blob: new Blob(parts, { type: type.split(';')[0] }), w, h, secs, fps: 30 }
}
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]
export async function gif(r: Renderer, s: Shot, set: Settings, draw: DrawAt, on: On) {
  const T = period(set), step = set.motion === 'Wiggle', n = step ? 2 * (set.lenses - 1) : Math.min(48, Math.max(12, Math.round(T * 15))), [w, h] = fit(s, step ? 600 : 420)
  r.size(w, h); const gl = r.gl, buf = new Uint8Array(w * h * 4), px = new Uint8ClampedArray(w * h * 4), enc = GIFEncoder()
  // GIF time runs in hundredths: spread the rounding so the loop keeps the exact speed
  for (let i = 0; i < n; i++) {
    draw(((i + 0.01) / n) * T); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
    for (let y = 0; y < h; y++) { const a = (h - 1 - y) * w * 4, b = y * w * 4; for (let x = 0; x < w; x++) { const t = (BAYER[(y & 7) * 8 + (x & 7)] / 63 - 0.5) * 11; px[b + x * 4] = buf[a + x * 4] + t; px[b + x * 4 + 1] = buf[a + x * 4 + 1] + t; px[b + x * 4 + 2] = buf[a + x * 4 + 2] + t; px[b + x * 4 + 3] = 255 } }
    const pal = quantize(px, 256, { format: 'rgb565' }), idx = applyPalette(px, pal, 'rgb565'), cs = Math.round(((i + 1) / n) * T * 100) - Math.round((i / n) * T * 100)
    enc.writeFrame(idx, w, h, { palette: pal, delay: Math.max(2, cs) * 10, repeat: 0 }); on((i + 1) / n); await rest()
  }
  enc.finish(); return { blob: new Blob([enc.bytes() as BlobPart], { type: 'image/gif' }), w, h, frames: n }
}
export async function photo(r: Renderer, s: Shot, draw: () => void) {
  const k = Math.min(1, r.maxTex / Math.max(s.pw, s.ph)), w = Math.round(s.pw * k), h = Math.round(s.ph * k); r.size(w, h); draw()
  const blob = await new Promise<Blob | null>(res => r.canvas.toBlob(res, 'image/jpeg', 0.95)); if (!blob) throw new Error('Not enough memory for a full-size photo'); return { blob, w, h }
}
/** Gaussian splat (.ply): one flat splat per photo sample, plus the painted background behind it. */
export async function splat(s: Shot, rgba: Uint8ClampedArray, on: On) {
  const { w, h, padPx: pad, fw } = s, st = Math.max(1, Math.sqrt((w * h) / 420000)), pts: number[] = [], C0 = 0.28209479, asp = s.pw / s.ph, gw = Math.floor(w / st), gh = Math.floor(h / st)
  const add = (u: number, v: number, d: number, r: number, g: number, b: number, k: number) => { const Z = 1 / (FAR + (1 - FAR) * d), sc = Math.log((Z / gh) * k); pts.push((u - 0.5) * asp * Z, (v - 0.5) * Z, Z, (r / 255 - 0.5) / C0, (g / 255 - 0.5) / C0, (b / 255 - 0.5) / C0, 4.6, sc, sc, sc - 1.1, 1, 0, 0, 0) }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const X = Math.min(w - 1, ((x + 0.5) * st) | 0), Y = Math.min(h - 1, ((y + 0.5) * st) | 0), i = Y * w + X; add((X + 0.5) / w, (Y + 0.5) / h, s.front[i], rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], 0.62) }
  on(0.4); await rest(); const fh = s.fh, s2 = st * 1.5
  for (let y = 0; y < fh / s2 - 1; y++) for (let x = 0; x < fw / s2 - 1; x++) { const X = ((x + 0.5) * s2) | 0, Y = ((y + 0.5) * s2) | 0, i = Y * fw + X; if (!s.fill[i * 4 + 3]) continue; add((X - pad + 0.5) / w, (Y - pad + 0.5) / h, Math.max(0, s.back[i] - 0.004), s.fill[i * 4], s.fill[i * 4 + 1], s.fill[i * 4 + 2], 0.95) }
  on(0.7); await rest(); const n = pts.length / 14, names = ['x', 'y', 'z', 'nx', 'ny', 'nz', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3']
  const head = new TextEncoder().encode(`ply\nformat binary_little_endian 1.0\nelement vertex ${n}\n${names.map(p => 'property float ' + p).join('\n')}\nend_header\n`), f = new Float32Array(n * 17)
  for (let i = 0, a = 0, b = 0; i < n; i++, a += 14, b += 17) { f[b] = pts[a]; f[b + 1] = pts[a + 1]; f[b + 2] = pts[a + 2]; for (let k = 0; k < 11; k++) f[b + 6 + k] = pts[a + 3 + k] }
  on(1); return { blob: new Blob([head, f], { type: 'application/octet-stream' }), n }
}
