export interface Mini { d: Float32Array; w: number; h: number }
export function ctx2d(c: HTMLCanvasElement): [CanvasRenderingContext2D, number, number] { const w0 = c.clientWidth, h0 = c.clientHeight, k = Math.min(2, devicePixelRatio || 1), w = Math.round(w0 * k), h = Math.round(h0 * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w0, h0); return [x, w0, h0] }
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t), BONE = [240, 226, 204], MID = [255, 104, 66], RED = [214, 22, 12]
const tone = (t: number, a: number) => { const c = t < 0.5 ? mix(RED, MID, t * 2) : mix(MID, BONE, t * 2 - 1); return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})` }
/** The photo's measured surface as lines laid over it, revealed near to far. Every line is real depth. */
export function relief(x: CanvasRenderingContext2D, W: number, H: number, m: Mini, front: number, lift: number, fade: number) {
  const rows = Math.round(H / 9), cols = m.w * 2, at = (u: number, v: number) => { const X = Math.max(0, Math.min(m.w - 1.001, u * m.w - 0.5)), Y = Math.max(0, Math.min(m.h - 1.001, v * m.h - 0.5)), i = X | 0, j = Y | 0, a = X - i, b = Y - j, q = j * m.w + i, r = Math.min(m.h - 1, j + 1) * m.w + i; return (m.d[q] * (1 - a) + m.d[q + 1] * a) * (1 - b) + (m.d[r] * (1 - a) + m.d[r + 1] * a) * b }
  x.lineWidth = 1
  for (let r = 0; r <= rows; r++) { const v = r / rows; let px = 0, py = 0
    for (let c = 0; c <= cols; c++) { const u = c / cols, d = at(u, v), X = u * W, Y = v * H - d * lift, k = Math.min(1, Math.max(0, (d - front) * 7)); if (c && k > 0.02) { x.strokeStyle = tone(d, k * fade * (0.3 + 0.6 * d)); x.beginPath(); x.moveTo(px, py); x.lineTo(X, Y); x.stroke() } px = X; py = Y } }
}
const NS = 'http://www.w3.org/2000/svg'
/** A hairline that kinks around the selected word. */
export class Circuit {
  svg = document.createElementNS(NS, 'svg'); p = document.createElementNS(NS, 'path'); a: number[] = []; b = [0, 0]; raf = 0
  constructor(public row: HTMLElement) { this.svg.append(this.p); row.prepend(this.svg); new ResizeObserver(() => this.go(true)).observe(row) }
  go(jump = false) { const e = this.row.querySelector<HTMLElement>('[aria-checked=true]'); if (!e || !this.row.offsetWidth) return; this.b = [e.offsetLeft, e.offsetLeft + e.offsetWidth]; if (jump || !this.a.length) this.a = [...this.b]; cancelAnimationFrame(this.raf); this.tick() }
  tick = () => { let m = 0; this.a = this.b.map((v, i) => { const q = (v - this.a[i]) * 0.26; m += Math.abs(q); return this.a[i] + q }); const [l, r] = this.a, W = this.row.offsetWidth, y = this.row.offsetHeight - 1, n = y - 6; this.p.setAttribute('d', `M-40 ${y}H${l - 8}l6 -6H${r + 2}l6 6H${W + 40}`); void n; if (m > 0.2) this.raf = requestAnimationFrame(this.tick) }
}
