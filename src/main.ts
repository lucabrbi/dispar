import { Camera } from './camera'
import { Renderer, type Shot } from './render/renderer'
import { LIMIT, MOTIONS, cropFor, cropLoop, period, pose, rimOf, type Rim, type Motion, type Pose, type Settings } from './motion'
import { Circuit, ctx2d, relief, type Mini } from './ui/draw'
import { Dial, type Param } from './ui/dial'
import type { Mp4 } from './types'

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T, body = document.body
const vf = $('#vf'), video = $<HTMLVideoElement>('#video'), glc = $<HTMLCanvasElement>('#gl'), dev = $<HTMLCanvasElement>('#dev'), sheet = $<HTMLDialogElement>('#sheet'), status = $('#status')
const set: Settings = { motion: 'Wiggle', lenses: 4, gap: 0.021, speed: 12, blur: 0, flash: 0 }
let mode: 'cam' | 'dev' | 'view' = 'cam', flash = false, busy = false, shot: Shot | null = null, rgba: Uint8ClampedArray | null = null, mini: Mini | null = null, id = 0
let pivot = { u: 0.5, v: 0.5, d: 0.5 }, aimAt = { ...pivot }
const free = { x: 0, y: 0 }, want = { x: 0, y: 0 }; let t0 = performance.now(), dirty = true, last = '', exporting = false, hand = 0, cur: Pose = pose(set, 0, 0.5, free)
const cam = new Camera(video), wait = (ms: number) => new Promise(q => setTimeout(q, ms))
let r: Renderer | null = null; try { r = new Renderer(glc) } catch (e: any) { toast(e.message) }
glc.addEventListener('webglcontextlost', e => e.preventDefault()); glc.addEventListener('webglcontextrestored', () => { r?.restore(); dirty = true })
const W = new Worker(new URL('./engine/develop.worker.ts', import.meta.url), { type: 'module' }); W.postMessage({ t: 'init', base: new URL('/', location.href).href, force: new URLSearchParams(location.search).get('engine') || undefined, size: Number(new URLSearchParams(location.search).get('size')) || undefined, fine: tuneSize() })
/** Finer depth where it fits. If the page died while trying it last time, stay on the standard size. */
function tuneSize() { try { if (localStorage.getItem('dispar-fine') === 'trying') localStorage.setItem('dispar-fine', 'no'); if (localStorage.getItem('dispar-fine') === 'no') return 0 } catch { /* private mode */ } return matchMedia('(pointer:coarse)').matches ? 644 : 770 }
const net = { loaded: 0, total: 0, ready: false, label: '' }

let tt = 0; function toast(m: string) { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = window.setTimeout(() => e.classList.remove('on'), 4200) }
const portrait = () => innerHeight > innerWidth || innerWidth >= 960, setAspect = (a: number) => vf.style.setProperty('--a', String(a))
function go(m: typeof mode) { mode = m; body.dataset.mode = m; dirty = true; last = ''; if (m === 'cam') { setAspect(portrait() ? 0.75 : 4 / 3); say() } if (m === 'view') { circuit.go(true); dial.use(params[pi]); labels() } }
/** Only speaks while there is something to wait for. */
function say() { status.textContent = mode === 'dev' ? (net.ready ? (mini ? 'Building the scene' : 'Reading depth') : net.total ? `First-time download ${Math.round((net.loaded / net.total) * 100)}%` : 'Starting') : mode === 'cam' && !net.ready && net.total && net.loaded < net.total ? `First-time download ${Math.round((net.loaded / net.total) * 100)}%` : '' }

// ---------- camera
async function openCam() {
  go('cam'); W.postMessage({ t: 'warm' }); if (cam.on) return
  try { await cam.start(); body.classList.remove('blocked'); video.classList.toggle('mir', cam.facing === 'user'); flashLabel() }
  catch (e: any) { body.classList.add('blocked'); $('#why').textContent = e?.name === 'NotFoundError' ? 'No camera was found. The shutter lets you choose a photo instead.' : 'Allow the camera for this site to see live view. Until then, the shutter opens your phone’s own camera.' }
}
const flashLabel = () => { const b = $('#flash'); b.textContent = flash ? 'Flash on' : 'Flash off'; b.setAttribute('aria-pressed', String(flash)) }
async function shutter() {
  if (mode !== 'cam' || busy) return
  if (!cam.on) return $<HTMLInputElement>('#snap').click()
  busy = true; let white: HTMLElement | null = null
  try {
    if (flash && cam.torch) { await cam.lamp(true); await wait(420) }
    else if (flash && cam.facing === 'user') { white = document.createElement('div'); white.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:9'; body.append(white); await wait(380) }
    const c = await cam.shoot(portrait()); if (flash && cam.torch) cam.lamp(false)
    set.flash = flash && !cam.torch && cam.facing !== 'user' ? 0.45 : 0; navigator.vibrate?.(12); develop(c); cam.stop()
  } catch (e) { toast('That shot failed. Try again.'); console.error(e) } finally { white?.remove(); busy = false }
}
async function fromFile(f?: File | null) {
  if (!f) return
  try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 3072 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); set.flash = 0; develop(c); cam.stop() }
  catch { toast('This browser cannot open that photo. Try a JPEG or PNG.') }
}

// ---------- develop
interface Job { c: HTMLCanvasElement; t: number; raw: number; id: number }
let job: Job | null = null
function develop(c: HTMLCanvasElement) {
  if (!r) return
  const k = 1024 / Math.max(c.width, c.height), w = Math.max(64, Math.round(c.width * k)), h = Math.max(64, Math.round(c.height * k)), s = document.createElement('canvas'); s.width = w; s.height = h; const x = s.getContext('2d', { willReadFrequently: true })!; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h); rgba = x.getImageData(0, 0, w, h).data
  mini = null; job = { c, t: performance.now(), raw: 0, id: ++id }; setAspect(c.width / c.height); go('dev'); say(); const copy = rgba.slice(); W.postMessage({ t: 'develop', id, w, h, rgba: copy.buffer }, [copy.buffer])
}
W.onerror = e => { toast('The depth engine stopped. Reload the page and try again.'); console.error(e.message); if (mode === 'dev') openCam() }
W.onmessage = async ev => {
  const m = ev.data
  if (m.t === 'load') { net.loaded = m.loaded; net.total = m.total; return say() }
  if (m.t === 'ready') { net.ready = true; net.label = m.label; return say() }
  if (m.t === 'tune') { try { m.on ? localStorage.setItem('dispar-fine', 'trying') : localStorage.removeItem('dispar-fine') } catch { /* private mode */ } return }
  if (m.t === 'fail') { toast('The download failed. Check your connection and try again.'); return }
  if (!job || m.id !== job.id) return
  if (m.t === 'raw') { mini = shrink(m.d, m.w, m.h); job.raw = performance.now(); say() }
  else if (m.t === 'error') { console.error(m.message); toast('That photo could not be developed. Try again.'); job = null; openCam() }
  else if (m.t === 'done') {
    const L = m.layers, j = job
    shot = { w: m.w, h: m.h, photo: j.c, pw: j.c.width, ph: j.c.height, front: m.front, from: L.from, fill: L.fill, back: L.back, padPx: L.pad, fw: L.pw, fh: L.ph, mesh: m.mesh }
    try { r!.load(shot) } catch (e) { console.error(e); toast('Not enough graphics memory for that photo.'); job = null; return openCam() }
    rim = rimOf(m.front, m.w, m.h); zoom = 0; pivot = { ...m.pivot }; aimAt = { ...m.pivot }; free.x = free.y = want.x = want.y = hand = 0; await wait(Math.max(0, 900 - (performance.now() - j.raw))); if (job !== j) return
    job = null; t0 = performance.now(); (window as any).__times = { ...m.times, total: performance.now() - j.t, engine: net.label }; go('view')
  }
}
function shrink(d: Float32Array, w: number, h: number): Mini { const mw = 72, mh = Math.round((72 * h) / w), o = new Float32Array(mw * mh); for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) o[y * mw + x] = d[(((y + 0.5) / mh * h) | 0) * w + (((x + 0.5) / mw * w) | 0)]; return { d: o, w: mw, h: mh } }

// ---------- controls: pick a motion, then one dial for everything
const motions = $('#motions'); for (const m of MOTIONS) { const b = document.createElement('button'); b.textContent = m; b.dataset.v = m; b.setAttribute('role', 'radio'); b.onclick = () => { set.motion = m; t0 = performance.now(); dirty = true; hand = 0; want.x = want.y = 0; syncMotion(); if (m === 'Reframe') { tiltOn(); toast('Drag the photo or tilt your phone') } }; motions.append(b) }
const circuit = new Circuit(motions), syncMotion = () => { motions.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === set.motion))); circuit.go() }; syncMotion()
const params: Param[] = [
  { name: 'Depth', min: 0, max: 100, step: 2, def: 50, get: () => Math.round((set.gap / 0.042) * 100), set: v => (set.gap = (v / 100) * 0.042) },
  { name: 'Speed', min: 4, max: 24, step: 1, def: 12, get: () => set.speed, set: v => { const k = ((performance.now() - t0) / 1000 / period(set)) % 1; set.speed = v; t0 = performance.now() - k * period(set) * 1000 } },
  { name: 'Blur', min: 0, max: 100, step: 2, def: 0, get: () => Math.round(set.blur * 100), set: v => (set.blur = v / 100) },
]
let pi = 0; const host = $('#params'), dial = new Dial($('#dial'), () => { dirty = true; labels() }), labels = () => host.querySelectorAll('button').forEach((b, i) => { b.querySelector('b')!.textContent = String(params[i].get()); b.setAttribute('aria-checked', String(i === pi)) })
params.forEach((p, i) => { const b = document.createElement('button'); b.setAttribute('role', 'radio'); b.dataset.p = p.name; b.innerHTML = '<b></b>' + p.name; b.onclick = () => { pi = i; dial.use(p); labels() }; host.append(b) }); dial.use(params[0]); labels()

// ---------- touch the photo: tap to hold something still, drag to move the camera by hand
let drag: { x: number; y: number; ox: number; oy: number; id: number; moved: boolean } | null = null
const aim = (x: number, y: number) => { const m = Math.hypot(x, y), k = m > LIMIT ? LIMIT / m : 1; want.x = x * k; want.y = y * k }
vf.addEventListener('pointerdown', e => { if (mode !== 'view' || drag) return; try { vf.setPointerCapture(e.pointerId) } catch { /* synthetic */ } drag = { x: e.clientX, y: e.clientY, ox: 0, oy: 0, id: e.pointerId, moved: false } })
vf.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.moved && Math.hypot(dx, dy) > 8) { drag.moved = true; hand = 1; const s = set.motion === 'Reframe' ? want : cur; drag.ox = s.x; drag.oy = s.y; if (set.motion !== 'Reframe') { free.x = cur.x; free.y = cur.y } } if (drag.moved) { base = null; aim(drag.ox - (dx / vf.clientWidth) * 0.28, drag.oy - (dy / vf.clientWidth) * 0.28) } })
const end = (e: PointerEvent) => { const d = drag; if (!d || e.pointerId !== d.id) return; drag = null; if (d.moved) { hand = 0; return } if (e.type === 'pointerup') hold(e) }
vf.addEventListener('pointerup', end); vf.addEventListener('pointercancel', end)
function hold(e: PointerEvent) {
  if (!shot || mode !== 'view') return; const b = vf.getBoundingClientRect(), X = (e.clientX - b.left) / b.width, Y = (e.clientY - b.top) / b.height, U = (X - 0.5) / (zoom || 1) + 0.5, V = (Y - 0.5) / (zoom || 1) + 0.5, s = shot; let u = U, v = V; const at = () => s.front[Math.min(s.h - 1, Math.max(0, (v * s.h) | 0)) * s.w + Math.min(s.w - 1, Math.max(0, (u * s.w) | 0))]
  for (let i = 0; i < 4; i++) { const z = at(); u = U + cur.x * (z - pivot.d); v = V + cur.y * (z - pivot.d) * (s.pw / s.ph) } aimAt = { u: U, v: V, d: at() }
  const m = $('#still'); m.style.left = X * 100 + '%'; m.style.top = Y * 100 + '%'; m.classList.remove('on'); void m.offsetWidth; m.classList.add('on')
}
let base: { b: number; g: number } | null = null, tilt = false
async function tiltOn() { if (tilt) return; const D: any = window.DeviceOrientationEvent; if (!D) return; try { if (D.requestPermission && (await D.requestPermission()) !== 'granted') return } catch { return } tilt = true
  addEventListener('deviceorientation', (e: any) => { if (set.motion !== 'Reframe' || mode !== 'view' || drag || e.beta == null || e.gamma == null) return; if (!base) base = { b: e.beta + want.y * 240, g: e.gamma - want.x * 240 }; aim((e.gamma - base.g) / 240, -(e.beta - base.b) / 240) }) }

// ---------- frame loop
let rim: Rim[] = [], zoom = 0
const frame = (p: Pose, z = zoom) => r!.draw({ pose: p, pivot, flash: set.flash, zoom: z || 1 })
const cropNow = (p: Pose, s = set) => { const a = shot!.pw / shot!.ph; return s.motion === 'Reframe' || (hand && !exporting) ? cropFor(rim, [p], pivot, a) : cropLoop(rim, s, pivot, a) }
function viewSize(): [number, number] { const w = vf.clientWidth, h = vf.clientHeight, d = Math.min(devicePixelRatio || 1, 3), k = d * Math.min(1, 1500 / Math.max(1, h * d)); return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))] }
let slow = 0
function loop(now: number) {
  requestAnimationFrame(loop)
  if (mode === 'dev' && job) return devFrame(now, job)
  if (mode !== 'view' || !shot || !r || exporting || document.hidden) return
  free.x += (want.x - free.x) * 0.18; free.y += (want.y - free.y) * 0.18
  for (const k of ['u', 'v', 'd'] as const) { const q = aimAt[k] - pivot[k]; if (Math.abs(q) > 1e-4) { pivot[k] += q * 0.2; dirty = true } }
  cur = pose(set, (now - t0) / 1000, pivot.d, free); if (hand && set.motion !== 'Reframe') cur = { ...cur, x: free.x, y: free.y, z: 0, lens: -1 }
  const wz = cropNow(cur), oz = zoom; zoom = !zoom || set.motion === 'Reframe' ? wz : Math.abs(wz - zoom) < 5e-4 ? wz : zoom + (wz - zoom) * 0.2; if (oz !== zoom) dirty = true
  const key = `${cur.x.toFixed(5)},${cur.y.toFixed(5)},${cur.z.toFixed(3)},${cur.focus.toFixed(3)}`
  if (key !== last || dirty) { const [w, h] = viewSize(), a = performance.now(); r.size(w, h); frame(cur); slow = performance.now() - a; last = key; dirty = false }
}
function devFrame(now: number, j: Job) {
  const [x, w, h] = ctx2d(dev), e = j.raw ? Math.min(1, (now - j.raw) / 900) : 0, dim = Math.min(1, (now - j.t) / 260) * 0.62 * (1 - Math.max(0, e - 0.72) / 0.28)
  x.drawImage(j.c, 0, 0, w, h); x.fillStyle = `rgba(4,5,7,${dim})`; x.fillRect(0, 0, w, h)
  if (mini) relief(x, w, h, mini, 1 - Math.min(1, e * 1.5) * 1.1, 16 * Math.sin(Math.min(1, e) * Math.PI), 1 - Math.max(0, e - 0.72) / 0.28)
}

// ---------- save
const FMT = [['mp4', 'Video'], ['gif', 'GIF'], ['photo', 'Photo'], ['splat', '3D']] as const, fm = $('#fmts'); let chosen = 'mp4'
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
for (const [k, n] of FMT) { const b = document.createElement('button'); b.textContent = n; b.dataset.f = k; b.setAttribute('role', 'radio'); b.onclick = () => run(k); fm.append(b) }
let result: { file: File; url: string } | null = null
const drop = () => { if (result) { const u = result.url; setTimeout(() => URL.revokeObjectURL(u), 20000) } result = null }
function closeSheet() { if (exporting) return; sheet.close(); drop() }
const download = () => { const a = document.createElement('a'); a.href = result!.url; a.download = result!.file.name; a.click() }
async function run(f: string) {
  if (!shot || !r || exporting) return; exporting = true; chosen = f; sheet.classList.add('busy'); fm.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.f === f)))
  const el = $('#job'); el.innerHTML = '<div class="n">0%</div><div class="bar"><i></i></div>'; const n = el.querySelector('.n')!, bar = el.querySelector<HTMLElement>('.bar i')!, on = (p: number) => { n.textContent = Math.round(p * 100) + '%'; bar.style.width = p * 100 + '%' }
  try {
    const S = await import('./export/save'), ss = { ...set }, path = { ...want }, still = pose({ ...ss, motion: 'Reframe' }, 0, pivot.d, ss.motion === 'Reframe' ? path : { x: 0, y: 0 }), crop = ss.motion === 'Reframe' ? 0 : cropNow(still, ss), drawAt = (t: number) => { const p = pose(ss, t, pivot.d, path, true); frame(p, crop || cropNow(p, ss)) }; let blob: Blob, ext: string, info: string
    if (f === 'mp4') { const o: Mp4 = await S.mp4(r, shot, ss, drawAt, on); blob = o.blob; ext = blob.type.includes('webm') ? 'webm' : 'mp4'; info = `${o.w} × ${o.h}, ${o.secs.toFixed(1)} seconds` }
    else if (f === 'gif') { const o = await S.gif(r, shot, ss, drawAt, on); blob = o.blob; ext = 'gif'; info = `${o.w} × ${o.h}, loops forever` }
    else if (f === 'photo') { const o = await S.photo(r, shot, () => frame(still, cropFor(rim, [still], pivot, shot!.pw / shot!.ph))); blob = o.blob; ext = 'jpg'; info = `${o.w} × ${o.h}, from this angle` }
    else { const o = await S.splat(shot, rgba!, on); blob = o.blob; ext = 'ply'; info = `Gaussian splat for 3D viewers, ${o.n.toLocaleString('en-GB')} points` }
    const d = new Date(), z = (v: number) => String(v).padStart(2, '0'), name = `dispar-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.${ext}`, file = new File([blob], name, { type: ext === 'ply' ? 'application/octet-stream' : blob.type }); drop(); result = { file, url: URL.createObjectURL(blob) }; (window as any).__last = file
    const share = !!navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches, word = ext === 'ply' ? 'Save to Files' : ios ? (ext === 'mp4' ? 'Save Video' : 'Save Image') : ''
    el.innerHTML = `<div class="n">${blob.size > 1e6 ? (blob.size / 1e6).toFixed(1) + ' MB' : Math.round(blob.size / 1e3) + ' KB'}</div><p>${info}${share && word ? `. Tap below, then ${word}.` : ''}</p><button class="go">${share ? 'Save or share' : 'Download'}</button>`
    el.querySelector<HTMLElement>('.go')!.onclick = () => share ? navigator.share({ files: [file] }).catch((e: any) => { if (e.name !== 'AbortError') download() }) : download()
  } catch (e: any) { console.error(e); el.innerHTML = '<p></p>'; el.firstElementChild!.textContent = e?.message || 'Saving failed. Try another format.' } finally { exporting = false; sheet.classList.remove('busy'); dirty = true; last = '' }
}

// ---------- wiring
$('#shutter').onclick = shutter; $('#back').onclick = () => { job = null; openCam() }; $('#retry').onclick = openCam
$('#flip').onclick = async () => { if (busy || !cam.on) return; busy = true; try { await cam.flip(); video.classList.toggle('mir', cam.facing === 'user'); flashLabel() } catch { toast('No other camera found.'); await openCam() } finally { busy = false } }
$('#flash').onclick = () => { flash = !flash; flashLabel() }
$('#open').onclick = () => $<HTMLInputElement>('#pick').click(); for (const i of ['#pick', '#snap']) $<HTMLInputElement>(i).onchange = e => { const t = e.target as HTMLInputElement; fromFile(t.files?.[0]); t.value = '' }
$('#save').onclick = () => { sheet.showModal(); run(chosen) }; $('#close').onclick = closeSheet; sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet() }); sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet() })
addEventListener('dragover', e => e.preventDefault()); addEventListener('drop', (e: any) => { e.preventDefault(); fromFile(e.dataTransfer?.files[0]) }); document.addEventListener('gesturestart', e => e.preventDefault())
addEventListener('keydown', (e: any) => { if (e.code === 'Space' && !sheet.open && e.target.tagName !== 'BUTTON') { e.preventDefault(); shutter() } })
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'cam') cam.stop() } else { dirty = true; if (mode === 'cam') openCam() } }); addEventListener('resize', () => { dirty = true; if (mode === 'cam') setAspect(portrait() ? 0.75 : 4 / 3) })
document.fonts?.addEventListener('loadingdone', () => circuit.go(true))
Object.assign(window as any, { __set: set, __want: want, __state: () => ({ mode, pivot, aimAt, cur, zoom, slow, net }) })
addEventListener('pagehide', () => { try { if (localStorage.getItem('dispar-fine') === 'trying') localStorage.removeItem('dispar-fine') } catch { /* private mode */ } })
requestAnimationFrame(loop); openCam()
export type { Motion }
