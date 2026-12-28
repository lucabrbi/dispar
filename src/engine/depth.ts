// Depth clean-up: upsample the raw disparity map, then snap its soft edges on to the photo's real edges.
export type F32 = Float32Array
export type U8 = Uint8ClampedArray | Uint8Array

export function resizeF(src: F32, sw: number, sh: number, w: number, h: number): F32 {
  const out = new Float32Array(w * h), fx = sw / w, fy = sh / h
  for (let y = 0; y < h; y++) {
    let sy = (y + 0.5) * fy - 0.5; sy = sy < 0 ? 0 : sy > sh - 1 ? sh - 1 : sy
    const y0 = sy | 0, y1 = y0 + 1 < sh ? y0 + 1 : y0, ty = sy - y0
    for (let x = 0; x < w; x++) {
      let sx = (x + 0.5) * fx - 0.5; sx = sx < 0 ? 0 : sx > sw - 1 ? sw - 1 : sx
      const x0 = sx | 0, x1 = x0 + 1 < sw ? x0 + 1 : x0, tx = sx - x0
      const a = src[y0 * sw + x0], b = src[y0 * sw + x1], c = src[y1 * sw + x0], d = src[y1 * sw + x1]
      out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty
    }
  }
  return out
}

/** Stretch to 0..1 (1 = nearest) ignoring a sliver of outliers. */
export function normalise(d: F32, lo = 0.004, hi = 0.998): F32 {
  let mn = Infinity, mx = -Infinity
  for (let i = 0; i < d.length; i++) { const v = d[i]; if (v < mn) mn = v; if (v > mx) mx = v }
  const bins = new Uint32Array(1024), k = 1023 / Math.max(1e-9, mx - mn)
  for (let i = 0; i < d.length; i++) bins[((d[i] - mn) * k) | 0]++
  let c = 0, a = 0, b = 1023
  for (let i = 0; i < 1024; i++) { c += bins[i]; if (c >= d.length * lo) { a = i; break } }
  c = 0
  for (let i = 1023; i >= 0; i--) { c += bins[i]; if (c >= d.length * (1 - hi)) { b = i; break } }
  const l = mn + a / k, r = 1 / Math.max(1e-9, (b - a) / k), out = new Float32Array(d.length)
  for (let i = 0; i < d.length; i++) { const v = (d[i] - l) * r; out[i] = v < 0 ? 0 : v > 1 ? 1 : v }
  return out
}

/** Sliding min and max in constant time per pixel (van Herk). */
export function minmax(d: F32, w: number, h: number, r: number): [F32, F32] {
  const K = 2 * r + 1, N = Math.max(w, h) + 2 * r + K, a = new Float32Array(N), f = new Float32Array(N), g = new Float32Array(N)
  const line = (n: number, max: boolean) => { // a[0..n+2r) is the padded line; result in f
    const L = n + 2 * r
    if (max) { for (let i = 0; i < L; i++) g[i] = i % K ? Math.max(g[i - 1], a[i]) : a[i]; for (let i = L - 1; i >= 0; i--) f[i] = i === L - 1 || i % K === K - 1 ? a[i] : Math.max(f[i + 1], a[i]); for (let i = 0; i < n; i++) f[i] = Math.max(f[i], g[i + 2 * r]) }
    else { for (let i = 0; i < L; i++) g[i] = i % K ? Math.min(g[i - 1], a[i]) : a[i]; for (let i = L - 1; i >= 0; i--) f[i] = i === L - 1 || i % K === K - 1 ? a[i] : Math.min(f[i + 1], a[i]); for (let i = 0; i < n; i++) f[i] = Math.min(f[i], g[i + 2 * r]) }
  }
  const pass = (max: boolean) => { const o = new Float32Array(w * h)
    for (let y = 0; y < h; y++) { const q = y * w; for (let i = 0; i < w + 2 * r; i++) a[i] = d[q + Math.max(0, Math.min(w - 1, i - r))]; line(w, max); for (let x = 0; x < w; x++) o[q + x] = f[x] }
    for (let x = 0; x < w; x++) { for (let i = 0; i < h + 2 * r; i++) a[i] = o[Math.max(0, Math.min(h - 1, i - r)) * w + x]; line(h, max); for (let y = 0; y < h; y++) o[y * w + x] = f[y] }
    return o }
  return [pass(false), pass(true)]
}
/**
 * Edge snap. Around every depth step, build a small colour model of the near side and the far side
 * from pixels whose depth is certain, then give each uncertain pixel to whichever side it matches.
 */
export function snapEdges(D: F32, rgb: U8, w: number, h: number, r: number, tau = 0.04, passes = 2): { depth: F32; touched: number; soft: Uint8Array } {
  let cur = D, touched = 0
  for (let p = 0; p < passes; p++) {
    const rr = p === 0 ? r : Math.max(2, r - 2), R = rr + 4, [lo, hi] = minmax(cur, w, h, rr), out = new Float32Array(cur)
    const step = R > 6 ? 2 : 1, s2 = 1 / (2 * (R * 0.6) * (R * 0.6))
    if (p === 0) touched = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = lo[i], b = hi[i], rng = b - a
      if (rng < tau) continue
      if (p === 0) touched++
      let wn = 1e-6, wf = 1e-6, nr = 0, ng = 0, nb = 0, fr = 0, fg = 0, fb = 0, dn = 0, df = 0, n2 = 0, f2 = 0
      const y0 = Math.max(0, y - R), y1 = Math.min(h - 1, y + R), x0 = Math.max(0, x - R), x1 = Math.min(w - 1, x + R)
      for (let yy = y0; yy <= y1; yy += step) for (let xx = x0; xx <= x1; xx += step) {
        const j = yy * w + xx, v = cur[j], t = (v - a) / rng
        if (t > 0.28 && t < 0.72) continue
        const k = j * 4, cr = rgb[k], cg = rgb[k + 1], cb = rgb[k + 2]
        const q = Math.exp(-((xx - x) * (xx - x) + (yy - y) * (yy - y)) * s2)
        if (t >= 0.72) { wn += q; nr += cr * q; ng += cg * q; nb += cb * q; n2 += (cr * cr + cg * cg + cb * cb) * q; dn += v * q }
        else { wf += q; fr += cr * q; fg += cg * q; fb += cb * q; f2 += (cr * cr + cg * cg + cb * cb) * q; df += v * q }
      }
      if (wn < 0.02 || wf < 0.02) continue
      nr /= wn; ng /= wn; nb /= wn; fr /= wf; fg /= wf; fb /= wf; dn /= wn; df /= wf
      const vn = Math.max(0, n2 / wn - (nr * nr + ng * ng + nb * nb)) + 90, vf = Math.max(0, f2 / wf - (fr * fr + fg * fg + fb * fb)) + 90
      const k = i * 4, cr = rgb[k], cg = rgb[k + 1], cb = rgb[k + 2]
      const en = ((cr - nr) ** 2 + (cg - ng) ** 2 + (cb - nb) ** 2) / vn, ef = ((cr - fr) ** 2 + (cg - fg) ** 2 + (cb - fb) ** 2) / vf
      // trust colour only as far as the two sides actually differ in colour
      const sep = (nr - fr) ** 2 + (ng - fg) ** 2 + (nb - fb) ** 2, trust = sep / (sep + vn + vf)
      const t = (cur[i] - a) / rng
      let s = (t - 0.5) * (p === 0 ? 5 : 7) + Math.max(-4, Math.min(4, (ef - en) * 1.1)) * trust * 1.5
      s = 1 / (1 + Math.exp(-s * 3.2))
      out[i] = df + (dn - df) * s
    }
    cur = median3(out, lo, hi, w, h, tau)
  }
  cur = claim(claim(cur, rgb, w, h, 3, tau), rgb, w, h, 3, tau)
  for (let i = 0; i < 2; i++) cur = settle(cur, rgb, w, h, i ? 3 : 4, tau)
  const soft = join(cur, rgb, w, h, 5); return { depth: cur, touched, soft }
}

/** Depth edges often stop short of the real hairline. Let the nearer thing claim bordering pixels that share its colours. */
function claim(cur: F32, rgb: U8, w: number, h: number, g: number, tau: number): F32 {
  const [lo, hi] = minmax(cur, w, h, g), out = new Float32Array(cur), R = g + 6
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = lo[i], b = hi[i]; if (b - a < tau || cur[i] > (a + b) / 2) continue
    const mid = (a + b) / 2, m = [0, 0, 0, 0, 0, 0]; let kn = 0, kf = 0, n2 = 0, f2 = 0
    for (let Y = Math.max(0, y - R); Y <= Math.min(h - 1, y + R); Y += 2) for (let X = Math.max(0, x - R); X <= Math.min(w - 1, x + R); X += 2) {
      const j = Y * w + X, q = j * 4, r = rgb[q], e = rgb[q + 1], u = rgb[q + 2], s = r * r + e * e + u * u, near = cur[j] > mid
      if (near) { kn++; n2 += s; m[0] += r; m[1] += e; m[2] += u } else if ((X - x) ** 2 + (Y - y) ** 2 > g * g) { kf++; f2 += s; m[3] += r; m[4] += e; m[5] += u }
    }
    if (kn < 4 || kf < 4) continue
    const q = i * 4; let dn = 0, df = 0, vn = n2 / kn, vf = f2 / kf
    for (let k = 0; k < 3; k++) { const p = m[k] / kn, t = m[k + 3] / kf, c = rgb[q + k]; vn -= p * p; vf -= t * t; dn += (c - p) ** 2; df += (c - t) ** 2 }
    if (dn / (vn + 160) < (df / (vf + 160)) * 0.9) out[i] = b
  }
  return out
}

/** Smooth the outline itself: near a step each pixel joins the side that most of its like-coloured neighbours are on. */
function settle(cur: F32, rgb: U8, w: number, h: number, r: number, tau: number): F32 {
  const [lo, hi] = minmax(cur, w, h, r), out = new Float32Array(cur), W = 2 * r + 1, SP = new Float32Array(W * W), SC = new Float32Array(1024)
  for (let a = 0; a < W; a++) for (let b = 0; b < W; b++) SP[a * W + b] = Math.exp(-((a - r) ** 2 + (b - r) ** 2) / (r * r)); for (let i = 0; i < 1024; i++) SC[i] = Math.exp(-(i * 16) / 2600)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = lo[i], b = hi[i]; if (b - a < tau) continue
    const mid = (a + b) / 2, k = i * 4, R = rgb[k], G = rgb[k + 1], B = rgb[k + 2]; let wn = 1e-6, wf = 1e-6, dn = 0, df = 0
    for (let Y = Math.max(0, y - r); Y <= Math.min(h - 1, y + r); Y++) for (let X = Math.max(0, x - r); X <= Math.min(w - 1, x + r); X++) {
      const j = Y * w + X, q = j * 4, c = (rgb[q] - R) ** 2 + (rgb[q + 1] - G) ** 2 + (rgb[q + 2] - B) ** 2, k2 = c < 16384 ? SP[(Y - y + r) * W + X - x + r] * SC[(c / 16) | 0] + 0.02 : 0.02
      if (cur[j] > mid) { wn += k2; dn += cur[j] * k2 } else { wf += k2; df += cur[j] * k2 }
    }
    if (wn < 0.01 || wf < 0.01) continue
    const s = 1 / (1 + Math.exp(-(wn / (wn + wf) - 0.5) * 16)); out[i] = df / wf + (dn / wn - df / wf) * s
  }
  return out
}

/**
 * Steps with no visible outline (a finger meeting its palm, hair over hair) should bend, not tear.
 * Finds them by comparing the colours on each side, turns the step into a short slope and marks it.
 */
function join(d: F32, rgb: U8, w: number, h: number, r: number): Uint8Array {
  const n = w * h, [lo, hi] = minmax(d, w, h, r), raw = new Float32Array(n), any = new Float32Array(n), soft = new Uint8Array(n)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, g = hi[i] - lo[i]; if (g < 0.03) continue
    any[i] = 1; if (g < 0.075) { raw[i] = 1; continue } if (g > 0.45) continue
    const mid = (hi[i] + lo[i]) / 2; let a = 0, b = 0, a2 = 0, b2 = 0; const m = [0, 0, 0, 0, 0, 0]
    for (let Y = Math.max(0, y - r - 1); Y <= Math.min(h - 1, y + r + 1); Y += 2) for (let X = Math.max(0, x - r - 1); X <= Math.min(w - 1, x + r + 1); X += 2) {
      const j = Y * w + X, q = j * 4, R = rgb[q], G = rgb[q + 1], B = rgb[q + 2], e = R * R + G * G + B * B
      if (d[j] > mid) { a++; a2 += e; m[0] += R; m[1] += G; m[2] += B } else { b++; b2 += e; m[3] += R; m[4] += G; m[5] += B }
    }
    if (a < 3 || b < 3) continue
    let sep = 0, va = a2 / a, vb = b2 / b; for (let k = 0; k < 3; k++) { const p = m[k] / a, q = m[k + 3] / b; sep += (p - q) ** 2; va -= p * p; vb -= q * q }
    if (sep < 500 + 0.7 * (va + vb)) raw[i] = 1
  }
  const R = blur(raw, w, h, 6), A = blur(any, w, h, 6); for (let i = 0; i < n; i++) if (any[i] && R[i] > A[i] * 0.55) soft[i] = 1
  const s = blur(blur(d, w, h, 4), w, h, 3); for (let i = 0; i < n; i++) if (soft[i]) d[i] = s[i]
  return soft
}
function blur(s: F32, w: number, h: number, r: number): F32 {
  const t = new Float32Array(s.length), o = new Float32Array(s.length), k = 1 / (2 * r + 1)
  for (let y = 0; y < h; y++) { const q = y * w; let a = s[q] * r; for (let x = 0; x <= r; x++) a += s[q + Math.min(w - 1, x)]; for (let x = 0; x < w; x++) { t[q + x] = a * k; a += s[q + Math.min(w - 1, x + r + 1)] - s[q + Math.max(0, x - r)] } }
  for (let x = 0; x < w; x++) { let a = t[x] * r; for (let y = 0; y <= r; y++) a += t[Math.min(h - 1, y) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = a * k; a += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x] } }
  return o
}

function median3(d: F32, lo: F32, hi: F32, w: number, h: number, tau: number): F32 {
  const o = new Float32Array(d), v = new Float32Array(9)
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; if (hi[i] - lo[i] < tau) continue
    let k = 0
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const q = d[i + a * w + b]; let j = k++; while (j > 0 && v[j - 1] > q) { v[j] = v[j - 1]; j-- } v[j] = q
    }
    o[i] = v[4]
  }
  return o
}

/** Where should the picture hinge? The strongest central, nearer-than-average depth cluster. */
export function autoPivot(d: F32, w: number, h: number): { u: number; v: number; d: number } {
  const B = 40, hist = new Float32Array(B)
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    const u = x / w - 0.5, v = y / h - 0.47, z = d[y * w + x]
    hist[Math.min(B - 1, (z * B) | 0)] += Math.exp(-(u * u + v * v) / 0.045) * (0.12 + z)
  }
  let best = 0, bi = 0
  for (let i = 0; i < B; i++) { const s = hist[i] + 0.7 * ((hist[i - 1] || 0) + (hist[i + 1] || 0)); if (s > best) { best = s; bi = i } }
  const pd = (bi + 0.5) / B
  let bu = 0.5, bv = 0.5, bd = 9
  for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
    if (Math.abs(d[y * w + x] - pd) > 0.03) continue
    const q = (x / w - 0.5) ** 2 + (y / h - 0.45) ** 2; if (q < bd) { bd = q; bu = x / w; bv = y / h }
  }
  return { u: bu, v: bv, d: pd }
}
