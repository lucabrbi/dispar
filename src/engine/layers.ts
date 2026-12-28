// Split one photo into what the lens saw (front) and what sat behind it (back),
// then paint the back: find every pixel an object was hiding and grow real background texture into it.
import type { F32, U8 } from './depth'

export const PAD = 0.07            // extra canvas painted around the frame, as a fraction of width
export const REACH = 0.105         // widest reveal we ever need, as a fraction of width, for a full-range depth step

export interface Layers {
  w: number; h: number; pad: number; pw: number; ph: number
  back: F32            // disparity behind the front layer, padded
  from: Uint16Array    // where each painted pixel was copied from: photo x + 1, y + 1 (0 = nowhere)
  fill: Uint8Array     // RGBA, alpha = 255 where painted, padded
  hidden: number       // painted pixels inside the frame
  edge: number         // pixels on a depth step
}

export function buildLayers(D: F32, rgb: U8, w: number, h: number, halo = 4, tau = 0.045): Layers {
  const n = w * h, lo = new Float32Array(n).fill(9), dist = new Float32Array(n).fill(1e9), lim = new Float32Array(n)
  // 1. seeds: near pixel of every depth step
  let q: number[] = [], edge = 0
  const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, d = D[i]; let m = d
    for (let k = 0; k < 12; k++) { const X = x + N8[k][0], Y = y + N8[k][1]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const v = D[Y * w + X]; if (v < m) m = v }
    if (d - m > tau) { lo[i] = m; dist[i] = 0; lim[i] = (d - m) * REACH * w + 5; q.push(i); edge++ }
  }
  // 2. walk inwards over the occluding object, carrying the background depth with us
  let next: number[] = []
  const dirs = [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1], cost = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414]
  let guard = 0
  while (q.length && guard++ < 400) {
    next = []
    for (const i of q) {
      const x = i % w, dd = dist[i], l = lo[i], L = lim[i]
      for (let k = 0; k < 8; k++) {
        const j = i + dirs[k]; if (j < 0 || j >= n) continue
        const dx = (j % w) - x; if (dx > 1 || dx < -1) continue
        const nd = dd + cost[k]; if (nd >= dist[j] - 0.01 || nd > L) continue
        if (D[j] - l < tau * 0.6) continue
        dist[j] = nd; lo[j] = l; lim[j] = Math.max(L, (D[j] - l) * REACH * w * 0.6); next.push(j)
      }
    }
    q = next
  }
  // 3. padded canvas
  const pad = Math.round(w * PAD), pw = w + pad * 2, ph = h + pad * 2, pn = pw * ph
  const back = new Float32Array(pn), mask = new Uint8Array(pn), fill = new Uint8Array(pn * 4)
  let hidden = 0
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const p = y * pw + x, sx = x - pad, sy = y - pad, inside = sx >= 0 && sy >= 0 && sx < w && sy < h
    const cx = sx < 0 ? 0 : sx >= w ? w - 1 : sx, cy = sy < 0 ? 0 : sy >= h ? h - 1 : sy, i = cy * w + cx
    const occ = dist[i] < 1e8
    back[p] = occ ? lo[i] : D[i]
    if (inside) { const k = i * 4, o = p * 4; fill[o] = rgb[k]; fill[o + 1] = rgb[k + 1]; fill[o + 2] = rgb[k + 2]; if (occ) { mask[p] = 1; hidden++ } }
    else mask[p] = 2
  }
  // 4. widen by the halo: pixels right next to an object carry its colour
  for (let it = 0; it < halo; it++) {
    const add: number[] = []
    for (let y = 1; y < ph - 1; y++) for (let x = 1; x < pw - 1; x++) { const p = y * pw + x; if (!mask[p] && (mask[p - 1] === 1 || mask[p + 1] === 1 || mask[p - pw] === 1 || mask[p + pw] === 1)) add.push(p) }
    for (const p of add) mask[p] = 1
  }
  smoothBack(back, mask, pw, ph)
  const nn = paint(fill, back, mask, pw, ph), from = new Uint16Array(pn * 2)
  for (let i = 1; i < pn - 1; i++) { const s = nn[i]; if (s < 0 || (nn[i - 1] !== s - 1 && nn[i + 1] !== s + 1)) continue; const x = (s % pw) - pad, y = ((s / pw) | 0) - pad; if (x >= 0 && y >= 0 && x < w && y < h) { from[i * 2] = x + 1; from[i * 2 + 1] = y + 1 } }
  return { w, h, pad, pw, ph, back, from, fill, hidden, edge }
}

/** Relax the carried depth inside the painted zone so the hidden surface is continuous. */
function smoothBack(b: F32, m: Uint8Array, w: number, h: number) {
  const idx: number[] = []
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (m[y * w + x]) idx.push(y * w + x)
  for (let it = 0; it < 14; it++) for (const i of idx) {
    // only average with neighbours at background level, never with the object in front
    const c = b[i]; let s = c, k = 1
    for (const j of [i - 1, i + 1, i - w, i + w]) { const v = b[j]; if (v < c + 0.05) { s += v; k++ } }
    b[i] = s / k
  }
}

// g = guide: the plain background colour expected at each hidden pixel, so stray details are never cloned in
interface Level { w: number; h: number; c: F32; d: F32; m: Uint8Array; g?: F32 }
function half(l: Level): Level {
  const w = (l.w + 1) >> 1, h = (l.h + 1) >> 1, c = new Float32Array(w * h * 3), d = new Float32Array(w * h), m = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, k = 0, z = 0, kz = 0
    for (let a = 0; a < 2; a++) for (let e = 0; e < 2; e++) {
      const X = Math.min(l.w - 1, x * 2 + e), Y = Math.min(l.h - 1, y * 2 + a), i = Y * l.w + X
      z += l.d[i]; kz++
      if (!l.m[i]) { r += l.c[i * 3]; g += l.c[i * 3 + 1]; b += l.c[i * 3 + 2]; k++ }
    }
    const o = y * w + x; d[o] = z / kz
    if (k >= 2) { c[o * 3] = r / k; c[o * 3 + 1] = g / k; c[o * 3 + 2] = b / k } else m[o] = 1
  }
  return { w, h, c, d, m }
}

let seed = 1
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

/** Multi-scale patch matching, restricted to source pixels at or behind the depth being painted. */
function paint(fill: Uint8Array, depth: F32, mask: Uint8Array, w: number, h: number): Int32Array {
  seed = 12345
  const c0 = new Float32Array(w * h * 3)
  for (let i = 0; i < w * h; i++) { c0[i * 3] = fill[i * 4]; c0[i * 3 + 1] = fill[i * 4 + 1]; c0[i * 3 + 2] = fill[i * 4 + 2] }
  const pyr: Level[] = [{ w, h, c: c0, d: depth, m: mask }]
  while (Math.min(pyr[pyr.length - 1].w, pyr[pyr.length - 1].h) > 28 && pyr.length < 6) pyr.push(half(pyr[pyr.length - 1]))
  let nn: Int32Array | null = null, prev: Level | null = null
  for (let L = pyr.length - 1; L >= 0; L--) {
    const l = pyr[L], n = l.w * l.h, T: number[] = []
    for (let i = 0; i < n; i++) if (l.m[i]) T.push(i)
    const f = new Int32Array(n).fill(-1)
    if (!prev) { diffuse(l, T); l.g = l.c.slice() }
    else { l.g = new Float32Array(l.c.length); for (const i of T) { const x = i % l.w, y = (i / l.w) | 0; guide(prev, (x - 0.5) / 2, (y - 0.5) / 2, l.g, i) } }
    if (prev) for (const i of T) {
      const x = i % l.w, y = (i / l.w) | 0, px = Math.min(prev.w - 1, x >> 1), py = Math.min(prev.h - 1, y >> 1), pi = py * prev.w + px
      let s = nn![pi]
      if (s >= 0) { const sx = Math.min(l.w - 1, (s % prev.w) * 2 + (x & 1)), sy = Math.min(l.h - 1, ((s / prev.w) | 0) * 2 + (y & 1)); s = sy * l.w + sx; if (l.m[s]) s = -1 }
      f[i] = s
      if (s >= 0) { l.c[i * 3] = l.c[s * 3]; l.c[i * 3 + 1] = l.c[s * 3 + 1]; l.c[i * 3 + 2] = l.c[s * 3 + 2] }
      else { l.c[i * 3] = prev.c[pi * 3]; l.c[i * 3 + 1] = prev.c[pi * 3 + 1]; l.c[i * 3 + 2] = prev.c[pi * 3 + 2] }
    }
    const its = L === 0 ? 1 : L === 1 ? 2 : 4
    for (let it = 0; it < its; it++) { match(l, T, f, it, L === 0 ? 2 : 5); vote(l, T, f) }
    nn = f; prev = l
  }
  // seam feather: blend the first two painted pixels with what surrounds them
  const c = pyr[0].c
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (!mask[i]) continue
    if (mask[i - 1] && mask[i + 1] && mask[i - w] && mask[i + w]) continue
    for (let k = 0; k < 3; k++) c[i * 3 + k] = c[i * 3 + k] * 0.5 + (c[(i - 1) * 3 + k] + c[(i + 1) * 3 + k] + c[(i - w) * 3 + k] + c[(i + w) * 3 + k]) * 0.125
  }
  for (let i = 0; i < w * h; i++) { fill[i * 4 + 3] = mask[i] ? 255 : 0; if (mask[i]) for (let k = 0; k < 3; k++) fill[i * 4 + k] = c[i * 3 + k] + 0.5 }
  return nn!
}

function guide(p: Level, x: number, y: number, o: F32, i: number) {
  x = Math.max(0, Math.min(p.w - 1, x)); y = Math.max(0, Math.min(p.h - 1, y)); const x0 = x | 0, y0 = y | 0, x1 = Math.min(p.w - 1, x0 + 1), y1 = Math.min(p.h - 1, y0 + 1), tx = x - x0, ty = y - y0
  for (let k = 0; k < 3; k++) { const at = (X: number, Y: number) => { const j = Y * p.w + X; return p.m[j] ? p.g![j * 3 + k] : p.c[j * 3 + k] }; o[i * 3 + k] = (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty }
}
function diffuse(l: Level, T: number[]) {
  // coarsest level: grow colours in from the edge, one ring at a time, then relax
  const done = new Uint8Array(l.m.length); for (let i = 0; i < done.length; i++) done[i] = l.m[i] ? 0 : 1
  let left = T.slice()
  for (let g = 0; g < 200 && left.length; g++) {
    const keep: number[] = [], fin: number[] = []
    for (const i of left) {
      const x = i % l.w, y = (i / l.w) | 0; let r = 0, gg = 0, b = 0, k = 0
      for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) {
        const X = x + e, Y = y + a; if (X < 0 || Y < 0 || X >= l.w || Y >= l.h) continue
        const j = Y * l.w + X; if (!done[j]) continue
        const wt = Math.exp(-Math.max(0, l.d[j] - l.d[i]) * 30); r += l.c[j * 3] * wt; gg += l.c[j * 3 + 1] * wt; b += l.c[j * 3 + 2] * wt; k += wt
      }
      if (k > 1e-3) { l.c[i * 3] = r / k; l.c[i * 3 + 1] = gg / k; l.c[i * 3 + 2] = b / k; fin.push(i) } else if (g > 60) { fin.push(i) } else keep.push(i)
    }
    for (const i of fin) done[i] = 1
    left = keep
  }
}

const PR = 2 // 5x5 patches
function cost(l: Level, i: number, s: number, best: number): number {
  const { w, h, c, d } = l, x = i % w, y = (i / w) | 0, sx = s % w, sy = (s / w) | 0
  const dz = d[s] - d[i]; let e = dz > 0 ? dz * dz * 9e5 : dz * dz * 1.2e5
  const far = (sx - x) * (sx - x) + (sy - y) * (sy - y); e += far / (w * w) * 2e5; { const g = l.g!, a = i * 3, b = s * 3, r = c[b] - g[a], q = c[b + 1] - g[a + 1], u = c[b + 2] - g[a + 2]; e += (r * r + q * q + u * u) * 22 }
  for (let a = -PR; a <= PR; a++) {
    const Y = y + a, SY = sy + a; if (Y < 0 || Y >= h) continue
    for (let b = -PR; b <= PR; b++) {
      const X = x + b, SX = sx + b; if (X < 0 || X >= w) continue
      const p = (Y * w + X) * 3, q = (SY * w + SX) * 3, r = c[p] - c[q], g = c[p + 1] - c[q + 1], u = c[p + 2] - c[q + 2]
      // known neighbours count for more than guesses
      e += (r * r + g * g + u * u) * (l.m[Y * w + X] ? 1 : 3)
    }
    if (e >= best) return e
  }
  return e
}
function okSrc(l: Level, s: number): boolean {
  const x = s % l.w, y = (s / l.w) | 0
  if (x < PR || y < PR || x >= l.w - PR || y >= l.h - PR || l.m[s]) return false
  // a clean patch: its corners must be real photo too
  return !(l.m[s - PR * l.w - PR] || l.m[s - PR * l.w + PR] || l.m[s + PR * l.w - PR] || l.m[s + PR * l.w + PR])
}
function match(l: Level, T: number[], f: Int32Array, it: number, tries: number) {
  const { w, h } = l, n = w * h, rev = it & 1, R0 = Math.max(w, h) / 2
  for (let q = 0; q < T.length; q++) {
    const i = T[rev ? T.length - 1 - q : q], x = i % w, y = (i / w) | 0
    let s = f[i], best = s >= 0 && okSrc(l, s) ? cost(l, i, s, Infinity) : Infinity
    if (best === Infinity) s = -1
    const tryS = (t: number) => { if (t < 0 || t >= n || t === s || !okSrc(l, t)) return; const e = cost(l, i, t, best); if (e < best) { best = e; s = t } }
    const o = rev ? 1 : -1
    if (x + o >= 0 && x + o < w) { const t = l.m[i + o] ? f[i + o] : i + o; if (t >= 0) tryS(t - o) }
    if (y + o >= 0 && y + o < h) { const t = l.m[i + o * w] ? f[i + o * w] : i + o * w; if (t >= 0) tryS(t - o * w) }
    let R = s < 0 ? Math.max(w, h) : tries < 4 ? 6 : R0
    const need = s < 0 ? 40 : tries
    for (let k = 0; k < need && (R >= 1 || s < 0); k++) {
      const cx = s < 0 ? x : s % w, cy = s < 0 ? y : (s / w) | 0
      const X = (cx + (rnd() * 2 - 1) * R) | 0, Y = (cy + (rnd() * 2 - 1) * R) | 0
      if (X >= 0 && Y >= 0 && X < w && Y < h) tryS(Y * w + X)
      if (s >= 0) R *= 0.5
    }
    f[i] = s
  }
}
function vote(l: Level, T: number[], f: Int32Array) {
  const { w, h, c, m } = l, out = new Float32Array(T.length * 3)
  for (let q = 0; q < T.length; q++) {
    const i = T[q], x = i % w, y = (i / w) | 0; let r = 0, g = 0, b = 0, k = 0
    for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) {
      const X = x + e, Y = y + a; if (X < 0 || Y < 0 || X >= w || Y >= h) continue
      const j = Y * w + X, s = m[j] ? f[j] : -1; if (s < 0) continue
      const t = s - a * w - e; if (t < 0 || t >= m.length || m[t]) continue
      const wt = a === 0 && e === 0 ? 4 : 1; r += c[t * 3] * wt; g += c[t * 3 + 1] * wt; b += c[t * 3 + 2] * wt; k += wt
    }
    if (k) { out[q * 3] = r / k; out[q * 3 + 1] = g / k; out[q * 3 + 2] = b / k } else { out[q * 3] = c[i * 3]; out[q * 3 + 1] = c[i * 3 + 1]; out[q * 3 + 2] = c[i * 3 + 2] }
  }
  for (let q = 0; q < T.length; q++) { const i = T[q]; c[i * 3] = out[q * 3]; c[i * 3 + 1] = out[q * 3 + 1]; c[i * 3 + 2] = out[q * 3 + 2] }
}
