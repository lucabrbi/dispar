import { autoPivot, normalise, resizeF, snapEdges, type F32 } from './depth'
import { buildLayers } from './layers'
import { loadNet, type Net } from './model'
import { meshes } from './scene'

let net: Promise<Net> | null = null, base = '/', force: string | undefined, size: number | undefined, fine = 0
const post = (m: any, t: Transferable[] = []) => (self as any).postMessage(m, t)
function warm() {
  net ??= loadNet(base, (loaded, total) => post({ t: 'load', loaded, total }), force, size).then(async n => {
    // compile everything now, on a blank frame, so the first real photo is quick
    const w = 48, h = 64, z = new Uint8ClampedArray(w * h * 4).fill(127); const r = await n.run(z, w, h); if (fine) { post({ t: 'tune', on: true }); await n.tune(fine); post({ t: 'tune', on: false }) }
    post({ t: 'ready', backend: n.backend, label: n.label, ms: r.ms }); return n
  }).catch(e => { net = null; post({ t: 'fail', message: String(e?.message || e) }); throw e })
  return net
}
const tick = () => new Promise(r => setTimeout(r, 0))

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data
  if (m.t === 'init') { base = m.base; force = m.force; size = m.size; fine = m.fine; return }
  if (m.t === 'warm') { warm().catch(() => {}); return }
  if (m.t !== 'develop') return
  const { id, w, h } = m, rgb = new Uint8ClampedArray(m.rgba), T: Record<string, number> = {}
  try {
    let D: F32, soft: Uint8Array, touched = 0, t = performance.now()
    {
      const n = await warm(); t = performance.now()
      const r = await n.run(rgb, w, h); T.depth = r.ms; T.size = n.short
      const nd = normalise(r.d); post({ t: 'raw', id, d: nd.slice(), w: r.w, h: r.h, ms: r.ms, label: n.label })
      t = performance.now()
      const up = resizeF(nd, r.w, r.h, w, h), sn = snapEdges(up, rgb, w, h, Math.max(3, Math.min(8, Math.round((w / r.w) * 3))))
      D = sn.depth; soft = sn.soft; touched = sn.touched; T.snap = performance.now() - t
    }
    post({ t: 'snapped', id, edge: touched, ms: T.snap || 0 }); await tick()
    t = performance.now(); const L = buildLayers(D, rgb, w, h); T.paint = performance.now() - t
    const pivot = autoPivot(D, w, h), M = meshes(D, L, soft)
    post({ t: 'done', id, w, h, front: D, layers: L, mesh: M, pivot, times: T }, [D.buffer, L.from.buffer, L.back.buffer, L.fill.buffer, M.front.v.buffer, M.front.idx.buffer, M.back.v.buffer, M.back.idx.buffer, M.mini.buffer] as any)
  } catch (e: any) { post({ t: 'error', id, message: String(e?.message || e) }) }
}
