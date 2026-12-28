// One ruler for every setting. Drag anywhere on it, tap a mark, or use the arrow keys.
export interface Param { name: string; min: number; max: number; step: number; def: number; get(): number; set(v: number): void }
const GAP = 9
export class Dial {
  p!: Param; private x = 0; private raf = 0; private v = 0
  constructor(public el: HTMLElement, private onChange: () => void) {
    el.innerHTML = '<svg><path class="t"/><path class="T"/></svg><i></i>'; el.tabIndex = 0; el.setAttribute('role', 'slider')
    let d: { x: number; v: number; id: number; moved: boolean; t: number; lx: number; s: number } | null = null
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId) } catch { /* synthetic */ } cancelAnimationFrame(this.raf); d = { x: e.clientX, v: this.v, id: e.pointerId, moved: false, t: e.timeStamp, lx: e.clientX, s: 0 } })
    el.addEventListener('pointermove', e => { if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 3) d.moved = true; const dt = Math.max(1, e.timeStamp - d.t); d.s = d.s * 0.6 + ((e.clientX - d.lx) / dt) * 0.4; d.lx = e.clientX; d.t = e.timeStamp; if (d.moved) this.to(d.v - (dx / GAP) * this.p.step) })
    const up = (e: PointerEvent) => { if (!d || e.pointerId !== d.id) return; const q = d; d = null; if (e.type === 'pointercancel') return this.glide(this.v)
      if (!q.moved) { const b = el.getBoundingClientRect(); return this.glide(this.v + Math.round((e.clientX - b.left - b.width / 2) / GAP) * this.p.step) }
      this.glide(this.v - (e.timeStamp - q.t < 60 ? (q.s * 90) / GAP : 0) * this.p.step) }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    el.addEventListener('touchstart', e => e.preventDefault(), { passive: false })
    el.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (k) { e.preventDefault(); this.to(this.v + k * this.p.step) } })
    new ResizeObserver(() => this.draw()).observe(el)
  }
  use(p: Param) { cancelAnimationFrame(this.raf); this.p = p; this.v = p.get(); this.el.setAttribute('aria-label', p.name); this.el.setAttribute('aria-valuemin', String(p.min)); this.el.setAttribute('aria-valuemax', String(p.max)); this.draw() }
  private clamp(v: number) { return Math.max(this.p.min, Math.min(this.p.max, v)) }
  private to(v: number) { this.v = this.clamp(v); this.p.set(Math.round(this.v / this.p.step) * this.p.step); this.draw(); this.onChange() }
  private glide(v: number) { const end = this.clamp(Math.round(v / this.p.step) * this.p.step), f = () => { const q = end - this.v; if (Math.abs(q) < this.p.step * 0.02) return this.to(end); this.to(this.v + q * 0.24); this.raf = requestAnimationFrame(f) }; f() }
  private draw() {
    const W = this.el.clientWidth, H = this.el.clientHeight; if (!W || !this.p) return; const { min, max, step, def } = this.p, n = Math.round((max - min) / step), c = W / 2 - ((this.v - min) / step) * GAP; let a = '', b = ''
    for (let i = Math.max(0, Math.floor(-c / GAP)); i <= n; i++) { const x = c + i * GAP; if (x > W) break; const v = min + i * step, big = i % 5 === 0; if (big) b += `M${x.toFixed(1)} ${H - 12}v-15`; else a += `M${x.toFixed(1)} ${H - 12}v-9`; if (Math.abs(v - def) < step / 2) b += `M${(x - 2).toFixed(1)} ${H - 5}h4` }
    this.el.querySelector('.t')!.setAttribute('d', a); this.el.querySelector('.T')!.setAttribute('d', b); this.el.setAttribute('aria-valuenow', String(this.p.get()))
  }
}
