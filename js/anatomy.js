// The anatomy view: turn a person around and look at their body, muscles, bones and organs.
(() => {
  const S = Sandbox;
  const VERT = `#version 300 es
  in vec3 aPos, aNormal, aColor; in vec2 aKind; uniform mat4 uMatrix; uniform vec2 uTurn; uniform float uTime, uPick, uRate, uTall, uSize; out vec3 vN, vC, vP; out float vHit;
  void main() {
    vec3 p = aPos, n = aNormal; float id = floor(aKind.x + 0.5);
    float beat = pow(max(0.0, sin(uTime * 6.283 * uRate)), 6.0); if (id == 2.0) p += n * beat * 0.0045; if (id == 3.0) p += n * (0.5 + 0.5 * sin(uTime * 1.5)) * 0.004;
    p *= uSize; p.y -= uTall; vec2 c = vec2(cos(uTurn.x), sin(uTurn.x)); p.xz = vec2(p.x * c.x + p.z * c.y, p.z * c.x - p.x * c.y); n.xz = vec2(n.x * c.x + n.z * c.y, n.z * c.x - n.x * c.y);
    vP = p; vN = n; vC = aColor; vHit = uPick > 0.5 && id == uPick ? 1.0 : 0.0; gl_Position = uMatrix * vec4(p, 1.0);
  }`;
  const FRAG = `#version 300 es
  precision highp float; in vec3 vN, vC, vP; in float vHit; uniform float uGhost, uPick, uTime; uniform vec3 uEye; out vec4 oColor;
  void main() {
    vec3 n = normalize(vN), v = normalize(uEye - vP); if (dot(n, v) < 0.0) n = -n;
    if (uGhost > 0.5) { float rim = pow(1.0 - abs(dot(n, v)), 2.2); oColor = vec4(vec3(0.36, 0.62, 0.82) * (0.5 + rim), 0.07 + rim * 0.6); return; }
    float key = max(dot(n, normalize(vec3(-0.45, 0.6, 0.75))), 0.0), fill = max(dot(n, normalize(vec3(0.8, 0.1, 0.35))), 0.0), spec = pow(max(dot(n, normalize(vec3(-0.45, 0.6, 0.75) + v)), 0.0), 34.0);
    vec3 c = vC * (vec3(0.15, 0.17, 0.215) + vec3(0.86, 0.8, 0.7) * key + vec3(0.12, 0.15, 0.22) * fill) + spec * 0.06;
    if (uPick > 0.5) c = vHit > 0.5 ? c * 1.25 + vec3(0.3, 0.2, 0.03) * (0.6 + 0.4 * sin(uTime * 5.0)) : c * 0.42;
    c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); oColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(0.4545)), 1.0);
  }`;
  // Game shapes carry colour rules; here they become plain colours.
  const paint = (name, { cloth = [0.3, 0.2, 0.12], skin, hair, trousers }) => {
    const d = S.getMesh(name).slice();
    for (let i = 0; i < d.length; i += 11) { const k = d[i + 9], t = k === 1 ? cloth : k === 5 ? skin : k === 6 ? hair : k === 8 ? trousers : null; if (t) for (let q = 0; q < 3; q++) d[i + 6 + q] *= t[q]; d[i + 9] = 0; }
    return d;
  };
  class Anatomy {
    constructor(canvas) {
      this.canvas = canvas; this.cache = new Map(); this.turn = 0.35; this.tilt = 0.04; this.zoom = 1; this.pick = 0; this.layer = 'body'; this.look = 0;
      const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false }); if (!gl) return;
      const p = this.program = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
      ['aPos', 'aNormal', 'aColor', 'aKind'].forEach((n, k) => gl.bindAttribLocation(p, k, n)); gl.linkProgram(p);
      this.u = n => gl.getUniformLocation(p, n);
      const points = new Map(); let gap = 0;
      canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); points.set(e.pointerId, [e.clientX, e.clientY]); gap = 0; });
      canvas.addEventListener('pointermove', e => {
        const a = points.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; points.set(e.pointerId, [e.clientX, e.clientY]);
        if (points.size === 2) { const [q, r] = [...points.values()], d = Math.hypot(q[0] - r[0], q[1] - r[1]); if (gap) this.setZoom(this.zoom * d / gap); gap = d; this.look += dy * 0.001 / this.zoom; return; }
        this.turn += dx * 0.011; this.look = S.clamp(this.look + dy * 0.0021 / this.zoom, -0.85, 0.85);
      });
      for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { points.delete(e.pointerId); gap = 0; });
      canvas.addEventListener('wheel', e => { e.preventDefault(); this.setZoom(this.zoom * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    }
    setZoom(z) { this.zoom = S.clamp(z, 1, 5); }
    buffer(key, make) {
      if (this.cache.has(key)) return this.cache.get(key);
      const gl = this.gl, data = make(), vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      [3, 3, 3, 2].reduce((at, n, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, 44, at * 4); return at + n; }, 0);
      const b = { vao, buf, count: data.length / 11 }; this.cache.set(key, b); return b;
    }
    refresh(who) { this.clear(); this.who = who; }         // same view, changed person
    clear() { for (const [k, b] of this.cache) if (k.startsWith('body:') || k.includes('~')) { this.gl.deleteBuffer(b.buf); this.gl.deleteVertexArray(b.vao); this.cache.delete(k); } }
    show(who) {                              // who: { shape, parts: [mesh names], colours, rate }
      this.clear();
      this.who = who; this.zoom = 1; this.look = 0; this.pick = 0;
    }
    draw(time) {
      const gl = this.gl, c = this.canvas, who = this.who; if (!gl || !who || !c.clientWidth) return;
      const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const size = who.size || 1, tall = Math.max(S.topOf(who.shape) * size, S.topOf(who.shape.split('~')[0])), fov = 0.5, far = Math.max(tall * 0.56, tall * 0.34 * h / w) / Math.tan(fov / 2) / this.zoom + 0.25;
      const ey = Math.sin(this.tilt) * far, ez = Math.cos(this.tilt) * far, view = [1, 0, 0, 0, 0, Math.cos(this.tilt), Math.sin(this.tilt), 0, 0, -Math.sin(this.tilt), Math.cos(this.tilt), 0, 0, 0, -far, 1];
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.useProgram(this.program);
      gl.uniformMatrix4fv(this.u('uMatrix'), false, S.multiply(S.perspective(fov, w / h, 0.05, 30), view)); gl.uniform2f(this.u('uTurn'), this.turn, 0); gl.uniform3f(this.u('uEye'), 0, ey, ez);
      gl.uniform1f(this.u('uTime'), time); gl.uniform1f(this.u('uPick'), this.pick); gl.uniform1f(this.u('uRate'), who.rate); gl.uniform1f(this.u('uSize'), size); gl.uniform1f(this.u('uTall'), tall * 0.5 + this.look * tall * 0.5); gl.uniform1f(this.u('uGhost'), 0);
      const draw = m => { gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES, 0, m.count); }, part = n => draw(this.buffer(`${n}|${who.shape}`, () => S.getMesh(`${n}|${who.shape}`)));
      if (this.layer === 'body') for (const n of who.parts) draw(this.buffer('body:' + n, () => paint(n, who)));
      else if (this.layer === 'muscles') part('xMuscles');
      else {
        if (this.layer === 'bones') part('xBones'); else { part('xOrgans'); part('xBlood'); }
        gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.uniform1f(this.u('uGhost'), 1); part('xSkin'); gl.depthMask(true);
      }
    }
  }
  S.Anatomy = Anatomy;
})();
