import { FAR, type Pose } from '../motion'
import type { Mesh } from '../engine/scene'
import * as S from './shaders'
export interface Shot { w: number; h: number; photo: ImageBitmap | HTMLCanvasElement; pw: number; ph: number; front: Float32Array; from: Uint16Array; fill: Uint8Array; back: Float32Array; padPx: number; fw: number; fh: number; mesh: { front: Mesh; back: Mesh; mini: Float32Array; mw: number; mh: number } }
export interface Frame { pose: Pose; pivot: { u: number; v: number; d: number }; flash: number; zoom: number }
type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation> }
type Target = { fb: WebGLFramebuffer; t: WebGLTexture[]; w: number; h: number; z?: WebGLRenderbuffer }
export class Renderer {
  gl: WebGL2RenderingContext; private P: Record<string, Prog> = {}; private tex: Record<string, WebGLTexture> = {}; private vao: { v: WebGLVertexArrayObject; n: number; b: WebGLBuffer[] }[] = []
  private A?: Target; private F?: Target; private shot?: Shot; private half: boolean; private empty: WebGLVertexArrayObject; maxTex: number
  constructor(public canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl; this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear')
    this.maxTex = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)); this.empty = gl.createVertexArray()!; this.build()
  }
  private build() { const m = (v: string, f: string) => this.prog(v, f); this.P = { mesh: m(S.meshV, S.meshF), lens: m(S.quadV, S.lensF), refine: m(S.quadV, S.refineF) } }
  private prog(v: string, f: string): Prog {
    const gl = this.gl, p = gl.createProgram()!
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const sh = gl.createShader(t)!; gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getShaderInfoLog(sh)); gl.attachShader(p, sh) }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('link: ' + gl.getProgramInfoLog(p))
    const u: Prog['u'] = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name] = gl.getUniformLocation(p, a.name)! }
    return { p, u }
  }
  private texture(old: WebGLTexture | undefined, mip = false) { const gl = this.gl; if (old) gl.deleteTexture(old); const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t }
  load(s: Shot) {
    const gl = this.gl; this.shot = s; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    this.tex.photo = this.texture(this.tex.photo, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s.photo); gl.generateMipmap(gl.TEXTURE_2D)
    this.tex.depth = this.texture(this.tex.depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, s.w, s.h, 0, gl.RED, gl.FLOAT, s.front)
    this.tex.fill = this.texture(this.tex.fill); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, s.fw, s.fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.fill)
    this.tex.from = this.texture(this.tex.from); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16UI, s.fw, s.fh, 0, gl.RG_INTEGER, gl.UNSIGNED_SHORT, s.from)
    for (const v of this.vao) { gl.deleteVertexArray(v.v); v.b.forEach(b => gl.deleteBuffer(b)) }
    this.vao = [s.mesh.back, s.mesh.front].map(m => { const v = gl.createVertexArray()!, a = gl.createBuffer()!, i = gl.createBuffer()!; gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, a); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); gl.bindVertexArray(null); return { v, n: m.idx.length, b: [a, i] } })
    this.refine(s)
  }
  private refine(s: Shot) {
    const gl = this.gl, k = Math.min(1, 2048 / Math.max(s.pw, s.ph)), w = Math.max(s.w, Math.round(s.pw * k)), h = Math.max(s.h, Math.round(s.ph * k)), p = this.P.refine
    this.F = this.target(this.F, w, h, 1); gl.useProgram(p.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); this.to(this.F, w, h)
    this.bind(p, 'uPhoto', 0, this.tex.photo); this.bind(p, 'uDepth', 1, this.tex.depth); gl.uniform2f(p.u.uLow, s.w, s.h); gl.uniform1f(p.u.uLod, Math.max(0, Math.log2(s.pw / s.w))); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  restore() { this.tex = {}; this.vao = []; this.A = this.F = undefined; this.empty = this.gl.createVertexArray()!; this.gl.getExtension('EXT_color_buffer_float'); this.gl.getExtension('EXT_color_buffer_half_float'); this.build(); if (this.shot) this.load(this.shot) }
  private target(o: Target | undefined, w: number, h: number, n: number, z = false): Target {
    if (o && o.w === w && o.h === h) return o
    const gl = this.gl; if (o) { gl.deleteFramebuffer(o.fb); o.t.forEach(t => gl.deleteTexture(t)); if (o.z) gl.deleteRenderbuffer(o.z) }
    const fb = gl.createFramebuffer()!, t: WebGLTexture[] = []; for (let i = 0; i < n; i++) { t.push(this.texture(undefined)); if (this.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); let rb: WebGLRenderbuffer | undefined
    if (z) { rb = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb) }
    return { fb, t, w, h, z: rb }
  }
  private bind(P: Prog, name: string, unit: number, t: WebGLTexture) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[name], unit) }
  private to(t: Target | null, w: number, h: number) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w, h) }
  size(w: number, h: number) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h } }
  draw(f: Frame) {
    const gl = this.gl, s = this.shot; if (!s || gl.isContextLost()) return
    const W = this.canvas.width, H = this.canvas.height, asp = s.pw / s.ph, k = asp / (1 - FAR), P = this.P
    this.A = this.target(this.A, W, H, 2, true)
    const cam = (p: Prog, bias: number) => { gl.uniform3f(p.u.uC, f.pose.x * k, f.pose.y * k, f.pose.z); gl.uniform3f(p.u.uPiv, f.pivot.u, f.pivot.v, f.pivot.d); gl.uniform1f(p.u.uAsp, asp); gl.uniform1f(p.u.uFar, FAR); gl.uniform1f(p.u.uBias, bias); gl.uniform1f(p.u.uZoom, f.zoom) }
    this.to(this.A, W, H); gl.clearColor(0, 0, 0, 1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    { const p = P.mesh; gl.useProgram(p.p); this.bind(p, 'uPhoto', 0, this.tex.photo); this.bind(p, 'uDepth', 1, this.F!.t[0]); this.bind(p, 'uFill', 2, this.tex.fill); this.bind(p, 'uFrom', 3, this.tex.from); gl.uniform2f(p.u.uLow, s.w, s.h); gl.uniform1f(p.u.uLod, Math.max(0, Math.log2(s.pw / s.w))); gl.uniform3f(p.u.uPad, s.padPx / s.w, s.padPx / s.h, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      this.vao.forEach((v, i) => { gl.uniform1i(p.u.uBack, i ? 0 : 1); cam(p, i ? 0 : 0.004); gl.bindVertexArray(v.v); gl.drawElements(gl.TRIANGLES, v.n, gl.UNSIGNED_INT, 0) }) }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty)
    const p = P.lens; gl.useProgram(p.p); this.to(null, W, H); this.bind(p, 'uCol', 0, this.A.t[0]); this.bind(p, 'uDep', 1, this.A.t[1])
    gl.uniform2f(p.u.uRes, W, H); gl.uniform1f(p.u.uBlur, f.pose.blur); gl.uniform1f(p.u.uFocus, f.pose.focus); gl.uniform1f(p.u.uFlash, f.flash); gl.uniform1f(p.u.uFar, FAR); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}
