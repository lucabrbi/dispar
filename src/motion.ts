import { REACH } from './engine/layers'
export const MOTIONS = ['Wiggle', 'Glide', 'Orbit', 'Vertigo', 'Focus', 'Reframe'] as const
export type Motion = (typeof MOTIONS)[number]
export const FAR = 0.18 // inverse depth of the farthest point when the nearest is 1
export interface Settings { motion: Motion; lenses: number; gap: number; speed: number; blur: number; flash: number }
export interface Pose { x: number; y: number; z: number; focus: number; blur: number; lens: number }
export const LIMIT = REACH * 0.66 // half-width of travel the painted background covers
/** Distance between neighbouring lenses as a fraction of frame width, capped by what has been painted. */
export const stepOf = (s: Settings) => Math.min(s.gap, (2 * LIMIT) / (s.lenses - 1))
export const pingPong = (n: number, i: number) => { const p = 2 * (n - 1), k = ((i % p) + p) % p; return k < n ? k : p - k }
export function period(s: Settings): number {
  switch (s.motion) {
    case 'Wiggle': return (2 * (s.lenses - 1)) / s.speed
    case 'Glide': return 24 / s.speed
    case 'Orbit': return 30 / s.speed
    case 'Vertigo': return 40 / s.speed
    case 'Focus': return 42 / s.speed
    default: return 36 / s.speed
  }
}
/** Lens position at time t. x and y are fractions of frame width at full depth range; z is dolly distance. */
export function pose(s: Settings, t: number, pivot: number, free: { x: number; y: number }, loopFree = false): Pose {
  const T = period(s), a = (t / T) * Math.PI * 2, amp = Math.min(LIMIT, s.gap * 1.9), p: Pose = { x: 0, y: 0, z: 0, focus: pivot, blur: s.blur, lens: -1 }
  if (s.motion === 'Wiggle') { const i = pingPong(s.lenses, Math.floor(t * s.speed + 1e-6)); p.lens = i; p.x = (i - (s.lenses - 1) / 2) * stepOf(s) }
  else if (s.motion === 'Glide') p.x = Math.sin(a) * amp
  else if (s.motion === 'Orbit') { p.x = Math.cos(a) * amp; p.y = Math.sin(a) * amp * 0.72 }
  else if (s.motion === 'Vertigo') { const e = (1 - Math.cos(a)) / 2; p.z = -e * e * (3 - 2 * e) * s.gap * 48 }
  else if (s.motion === 'Focus') { const e = (1 - Math.cos(a)) / 2, k = e * e * (3 - 2 * e); p.focus = 0.95 - k * 0.93; p.blur = Math.max(0.35, s.blur); p.x = Math.sin(a) * amp * 0.25 }
  else { const k = loopFree ? (1 - Math.cos(a)) / 2 : 1; p.x = free.x * k; p.y = free.y * k }
  return p
}

/** How far to crop in so the photo's own border never swings into the frame. */
export interface Rim { u: number; v: number; d: number }
export function rimOf(D: Float32Array, w: number, h: number): Rim[] {
  const o: Rim[] = [], N = 48, m = 3
  for (let i = 0; i <= N; i++) { const x = Math.min(w - 1, Math.round((i / N) * (w - 1))), y = Math.min(h - 1, Math.round((i / N) * (h - 1))); o.push({ u: i / N, v: 0, d: D[m * w + x] }, { u: i / N, v: 1, d: D[(h - 1 - m) * w + x] }, { u: 0, v: i / N, d: D[y * w + m] }, { u: 1, v: i / N, d: D[y * w + w - 1 - m] }) }
  return o
}
export function cropFor(rim: Rim[], poses: Pose[], pv: { u: number; v: number; d: number }, asp: number): number {
  let need = 1; const K = asp / (1 - FAR), iz = (d: number) => FAR + (1 - FAR) * d
  for (const c of poses) { const Cx = c.x * K, Cy = c.y * K, Zp = 1 / iz(pv.d), f = (Zp - c.z) / Zp, ox = (pv.u - 0.5) * asp, oy = pv.v - 0.5
    const q = (p: number, C: number, Z: number) => ((p * Z - C) / Math.max(0.05, Z - c.z)) * f + C / Zp, sx = ox - q(ox, Cx, Zp), sy = oy - q(oy, Cy, Zp)
    for (const r of rim) { const Z = 1 / iz(r.d); if (r.u === 0 || r.u === 1) { const X = Math.abs(((q((r.u - 0.5) * asp, Cx, Z) + sx) / asp) * 2), out = (q((r.u - 0.5) * asp, Cx, Z) + sx) * (r.u - 0.5) > 0; if (out && X < 1) need = Math.max(need, 1 / X) } else { const y = q(r.v - 0.5, Cy, Z) + sy, Y = Math.abs(y * 2); if (y * (r.v - 0.5) > 0 && Y < 1) need = Math.max(need, 1 / Y) } }
  }
  return Math.min(1.4, need > 1 ? need + 0.004 : 1)
}
export function cropLoop(rim: Rim[], s: Settings, pv: { u: number; v: number; d: number }, asp: number): number {
  const T = period(s), n = 16, ps: Pose[] = []; for (let i = 0; i < n; i++) ps.push(pose(s, (i / n) * T, pv.d, { x: 0, y: 0 })); return cropFor(rim, ps, pv, asp)
}
