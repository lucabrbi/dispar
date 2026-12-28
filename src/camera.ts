export class Camera {
  stream: MediaStream | null = null; facing: 'environment' | 'user' = 'environment'; torch = false
  constructor(public video: HTMLVideoElement) {}
  get on() { return !!this.stream?.getVideoTracks().some(t => t.readyState === 'live') }
  async start(): Promise<void> {
    this.stop(); if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera api')
    const want = (f: any): MediaStreamConstraints => ({ audio: false, video: { facingMode: f, width: { ideal: 2880 }, height: { ideal: 2160 }, frameRate: { ideal: 30 } } })
    try { this.stream = await navigator.mediaDevices.getUserMedia(want({ ideal: this.facing })) } catch (e: any) { if (e.name === 'NotAllowedError' || e.name === 'NotFoundError') throw e; this.stream = await navigator.mediaDevices.getUserMedia({ video: true }) }
    this.video.srcObject = this.stream; const t = this.stream.getVideoTracks()[0]; const f = t.getSettings().facingMode; if (f === 'user' || f === 'environment') this.facing = f; else if (matchMedia('(pointer:fine)').matches) this.facing = 'user'
    await this.video.play().catch(() => {}); if (!this.video.videoWidth) await new Promise(r => this.video.addEventListener('loadedmetadata', r, { once: true }))
    await new Promise(r => setTimeout(r, 60)); this.torch = !!(t.getCapabilities as any)?.call(t)?.torch
  }
  stop() { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.video.srcObject = null }
  async flip() { this.facing = this.facing === 'user' ? 'environment' : 'user'; await this.start() }
  async lamp(on: boolean) { try { await this.stream!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on } as any] }); return true } catch { return false } }
  /** Fire a short burst, keep the sharpest frame, cropped to exactly what the viewfinder shows. */
  async shoot(portrait: boolean): Promise<HTMLCanvasElement> {
    const v = this.video, IC = (window as any).ImageCapture
    if (IC && this.facing === 'environment') try {
      const b: Blob = await Promise.race([new IC(this.stream!.getVideoTracks()[0]).takePhoto(), new Promise<never>((_, x) => setTimeout(() => x(new Error('slow')), 2500))]), im = await createImageBitmap(b, { imageOrientation: 'from-image' })
      if (im.width > im.height === v.videoWidth > v.videoHeight && im.width > v.videoWidth) return this.crop(im, im.width, im.height, portrait)
    } catch { /* fall through to video frames */ }
    let best: HTMLCanvasElement | null = null, top = -1
    for (let i = 0; i < 3; i++) { if (i) await this.nextFrame(); const c = this.crop(v, v.videoWidth, v.videoHeight, portrait), q = sharpness(c); if (q > top) { if (best) best.width = 0; best = c; top = q } else c.width = 0 }
    return best!
  }
  private nextFrame() { const v: any = this.video; return new Promise<void>(r => { const t = setTimeout(r, 90); v.requestVideoFrameCallback?.(() => { clearTimeout(t); r() }) }) }
  private crop(src: CanvasImageSource, sw: number, sh: number, portrait: boolean) {
    const A = portrait ? 3 / 4 : 4 / 3; let cw = sw, ch = sh; if (sw / sh > A) cw = Math.round(sh * A); else ch = Math.round(sw / A)
    const k = Math.min(1, 3072 / Math.max(cw, ch)), c = document.createElement('canvas'); c.width = Math.round(cw * k); c.height = Math.round(ch * k); const x = c.getContext('2d')!; if (this.facing === 'user') { x.translate(c.width, 0); x.scale(-1, 1) }
    x.imageSmoothingQuality = 'high'; x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, c.width, c.height); return c
  }
}
function sharpness(c: HTMLCanvasElement) {
  const n = Math.min(320, c.width, c.height), t = document.createElement('canvas'); t.width = t.height = n; const x = t.getContext('2d', { willReadFrequently: true })!; x.drawImage(c, (c.width - n) / 2, (c.height - n) / 2, n, n, 0, 0, n, n)
  const d = x.getImageData(0, 0, n, n).data; let s = 0; for (let y = 1; y < n - 1; y += 2) for (let i = 1; i < n - 1; i++) { const p = (y * n + i) * 4 + 1, l = 4 * d[p] - d[p - 4] - d[p + 4] - d[p - n * 4] - d[p + n * 4]; s += l * l } return s
}
