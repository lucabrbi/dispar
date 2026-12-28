// Meshes for the renderer, built off the main thread.
import type { Layers } from './layers'
import type { F32 } from './depth'
export const CELL = 3
export interface Mesh { v: F32; idx: Uint32Array }      // v = u, v, disparity
export function gridMesh(w: number, h: number, at: (x: number, y: number) => number, ox: number, oy: number, pw: number, ph: number): Mesh {
  const gw = Math.ceil(pw / CELL) + 1, gh = Math.ceil(ph / CELL) + 1, v = new Float32Array(gw * gh * 3), idx = new Uint32Array((gw - 1) * (gh - 1) * 6)
  for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const px = Math.min(pw, x * CELL), py = Math.min(ph, y * CELL); v[i++] = (px - ox) / w; v[i++] = (py - oy) / h; v[i++] = at(Math.min(pw - 1, px), Math.min(ph - 1, py)) }
  for (let y = 0, i = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) { const a = y * gw + x, b = a + 1, c = a + gw, d = c + 1; idx[i++] = a; idx[i++] = c; idx[i++] = b; idx[i++] = b; idx[i++] = c; idx[i++] = d }
  return { v, idx }
}
export function meshes(D: F32, L: Layers, soft: Uint8Array): { front: Mesh; back: Mesh; mini: F32; mw: number; mh: number } {
  const { w, h, pad, pw, ph } = L, R = CELL + 2
  // Front: at a step the grid takes the nearer depth a little past the outline; the pixel shader then cuts the true outline.
  const front = gridMesh(w, h, (x, y) => { const d = D[y * w + x]; let m = d; if (soft[y * w + x]) return d
    for (let a = -R; a <= R; a += 2) for (let b = -R; b <= R; b += 2) { const X = x + b, Y = y + a; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = D[Y * w + X]; if (q > m) m = q }
    return m - d > 0.03 ? m : d }, 0, 0, w, h)
  const back = gridMesh(w, h, (x, y) => L.back[y * pw + x], pad, pad, pw, ph)
  const mw = 48, mh = Math.round((48 * h) / w), mini = new Float32Array(mw * mh)
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { let s = 0, k = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { s += D[Math.min(h - 1, (((y + a / 4) * h) / mh) | 0) * w + Math.min(w - 1, (((x + b / 4) * w) / mw) | 0)]; k++ } mini[y * mw + x] = s / k }
  return { front, back, mini, mw, mh }
}
