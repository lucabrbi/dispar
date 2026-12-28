// Depth network on ONNX Runtime Web. WebGPU when the device has it, multi-threaded CPU when it doesn't.
import type { F32, U8 } from './depth'
export type Backend = 'webgpu' | 'wasm'
export interface Net { backend: Backend; label: string; short: number; tune(fine: number): Promise<void>; run(rgb: U8, w: number, h: number): Promise<{ d: F32; w: number; h: number; ms: number }> }
type Prog = (loaded: number, total: number) => void

const FILES = { h: ['d2s-h.onnx', 19126267], f: ['d2s-f.onnx', 27404416], i: ['d2s-i.onnx', 27258801] } as const
const CACHE = 'dispar-net-1'

async function pull(url: string, size: number, on: Prog): Promise<Uint8Array> {
  let cache: Cache | null = null
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); if (b.length === size) { on(size, size); return b } } } catch { /* private mode */ }
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error('depth file ' + r.status)
  const out = new Uint8Array(size), rd = r.body.getReader(); let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; if (n + value.length > size) throw new Error('depth file size'); out.set(value, n); n += value.length; on(n, size) }
  if (n !== size) throw new Error('depth file cut short')
  try { await cache?.put(url, new Response(out, { headers: { 'Content-Length': String(size) } })) } catch { /* quota */ }
  return out
}

export async function loadNet(base: string, on: Prog, force?: string, size?: number): Promise<Net> {
  const gpu = (self.navigator as any).gpu
  let adapter: any = null
  if (gpu && force !== 'wasm') { try { adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' }) } catch { adapter = null } }
  if (adapter) {
    try { return await open(base, on, 'webgpu', adapter.features.has('shader-f16') && force !== 'f32' ? 'h' : 'f', size) }
    catch (e) { console.warn('GPU path unavailable, using CPU', e) }
  }
  return open(base, on, 'wasm', force === 'q4' ? 'f' : 'i', size)
}

async function open(base: string, on: Prog, backend: Backend, file: keyof typeof FILES, want?: number): Promise<Net> {
  const ort: any = backend === 'webgpu' ? await import('onnxruntime-web/webgpu') : await import('onnxruntime-web/wasm')
  ort.env.wasm.wasmPaths = base + 'ort/'
  ort.env.logLevel = 'error'
  const iso = (self as any).crossOriginIsolated
  // Safari can crash while compiling the engine across several threads, so it gets one.
  const ua = self.navigator.userAgent, safari = /AppleWebKit/.test(ua) && !/Chrome|Chromium|Edg|Android/.test(ua)
  ort.env.wasm.numThreads = backend === 'webgpu' || safari ? 1 : iso ? Math.min(6, Math.max(1, (self.navigator.hardwareConcurrency || 2) - 1)) : 1
  const [name, size] = FILES[file], buf = await pull(base + 'model/' + name, size, on)
  const ses = await ort.InferenceSession.create(buf, { executionProviders: [backend], graphOptimizationLevel: 'all', enableMemPattern: false })
  let short = want || (backend === 'webgpu' ? 518 : 392)
  const net: Net = {
    backend, short, async tune(fine) { // most devices can afford a finer reading of the same photo; go back if this one cannot
      if (backend !== 'webgpu' || want || !fine) return; const was = short, z = new Uint8ClampedArray(48 * 64 * 4).fill(127)
      try { const a = await net.run(z, 48, 64); if (a.ms > 700) return; short = fine; await net.run(z, 48, 64); const b = await net.run(z, 48, 64); if (b.ms > 1700) short = was } catch { short = was } finally { net.short = short }
    }, label: backend === 'webgpu' ? 'GPU' : 'CPU×' + ort.env.wasm.numThreads,
    async run(rgb, w, h) {
      const t0 = performance.now(), [iw, ih] = dims(w, h, short), x = toTensor(rgb, w, h, iw, ih)
      const o = await ses.run({ [ses.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, ih, iw]) }), t = o[ses.outputNames[0]]
      const data = (t.location && t.location !== 'cpu' ? await t.getData() : t.data) as F32, dd = t.dims, oh = dd[dd.length - 2], ow = dd[dd.length - 1]
      const d = new Float32Array(data); t.dispose?.()
      return { d, w: ow, h: oh, ms: performance.now() - t0 }
    },
  }
  return net
}

export function dims(w: number, h: number, short: number): [number, number] {
  const k = short / Math.min(w, h), f = (v: number) => Math.max(14, Math.min(1036, Math.round((v * k) / 14) * 14)); return [f(w), f(h)]
}

const M = [0.485, 0.456, 0.406], SD = [0.229, 0.224, 0.225]
export function toTensor(rgb: U8, w: number, h: number, iw: number, ih: number): F32 {
  // area-weighted resize: box filter over the footprint of each output pixel
  const out = new Float32Array(iw * ih * 3), fx = w / iw, fy = h / ih, n = iw * ih
  for (let y = 0; y < ih; y++) {
    const ya = y * fy, y0 = ya | 0, y1 = Math.min(h, Math.max(y0 + 1, Math.ceil(ya + fy)))
    for (let x = 0; x < iw; x++) {
      const xa = x * fx, x0 = xa | 0, x1 = Math.min(w, Math.max(x0 + 1, Math.ceil(xa + fx)))
      let r = 0, g = 0, b = 0, k = 0
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const p = (j * w + i) * 4; r += rgb[p]; g += rgb[p + 1]; b += rgb[p + 2]; k++ }
      const o = y * iw + x; k *= 255
      out[o] = (r / k - M[0]) / SD[0]; out[o + n] = (g / k - M[1]) / SD[1]; out[o + 2 * n] = (b / k - M[2]) / SD[2]
    }
  }
  return out
}
