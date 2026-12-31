// Every surface picture in the game is worked out here when the app starts: nothing is downloaded.
// The graphics chip paints 14 seamless materials (colour + height), then turns their heights into bumps, roughness and dark gaps.
(() => {
  const S = Sandbox;
  S.MATERIALS = ['grass', 'forest', 'rock', 'sand', 'snow', 'dirt', 'cobble', 'plaster', 'masonry', 'wood', 'tiles', 'bark', 'cloth', 'hide'];
  const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2DArray;
  in vec2 vCorner; out vec4 oColor;`;
  const PAINT = `${HEAD}
  uniform int uLayer;
  vec2 h2(vec2 p, float s) { p = fract(p * vec2(0.1031, 0.1030) + s * 0.137); p += dot(p, p.yx + 33.33); return fract((p.xx + p.yx) * p.yy * vec2(1.0, 1.713)); }
  float pn(vec2 p, float per, float s) {                              // smooth noise that repeats every per cells
    vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    #define A(o) h2(mod(i + o, per), s).x
    return mix(mix(A(vec2(0, 0)), A(vec2(1, 0)), f.x), mix(A(vec2(0, 1)), A(vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 uv, float per, int n, float s) { float a = 0.5, t = 0.0, w = 0.0; for (int k = 0; k < n; k++) { t += a * pn(uv * per, per, s + float(k)); w += a; per *= 2.0; a *= 0.5; } return t / w; }
  float ridge(vec2 uv, float per, int n, float s) { float a = 0.5, t = 0.0, w = 0.0; for (int k = 0; k < n; k++) { float v = 1.0 - abs(pn(uv * per, per, s + float(k)) * 2.0 - 1.0); t += a * v * v; w += a; per *= 2.0; a *= 0.5; } return t / w; }
  vec4 cells(vec2 uv, float per, float s) {                           // nearest, second nearest, and a number for the cell
    vec2 p = uv * per, i = floor(p), f = fract(p); vec4 r = vec4(9.0, 9.0, 0.0, 0.0);
    for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { vec2 o = vec2(a, b), q = h2(mod(i + o, per), s); float d = length(o + q * 0.86 + 0.07 - f); if (d < r.x) { r.y = r.x; r.x = d; r.zw = h2(mod(i + o, per), s + 5.0); } else r.y = min(r.y, d); }
    return r;
  }
  // Blades, leaves or needles scattered over the picture. Returns height, a number for the blade, and how far along it we are.
  vec3 strewn(vec2 uv, float per, float len, float wide, float leaf, float s) {
    vec2 p = uv * per, i = floor(p), f = fract(p); vec3 best = vec3(0.0);
    for (int b = -2; b <= 2; b++) for (int a = -2; a <= 2; a++) {
      vec2 o = vec2(a, b), c = mod(i + o, per), q = h2(c, s), r = h2(c, s + 3.0); float t = r.x * 6.2832; vec2 d = vec2(cos(t), sin(t)), v = f - o - q;
      v += vec2(-d.y, d.x) * (r.y - 0.5) * 0.5 * dot(v, d) * dot(v, d);
      float l = dot(v, d) / len, x = abs(dot(v, vec2(-d.y, d.x))), w = wide * mix(1.0 - l, sin(clamp(l, 0.0, 1.0) * 3.1416), leaf);
      if (l > 0.0 && l < 1.0 && x < w) { float h = 0.3 + r.y * 0.45 + 0.25 * l - 0.12 * x / w; if (h > best.x) best = vec3(h, fract(r.x * 7.3 + r.y), mix(l, 1.0 - x / w, leaf)); }
    }
    return best;
  }
  void main() {
    vec2 uv = vCorner * 0.5 + 0.5; vec3 c = vec3(0.5); float h = 0.5;
    if (uLayer == 0) {                                                 // grass
      vec3 a = strewn(uv, 26.0, 1.7, 0.09, 0.0, 1.0), b = strewn(uv, 40.0, 1.6, 0.1, 0.0, 9.0); vec3 g = a.x > b.x * 0.92 ? a : vec3(b.x * 0.85, b.yz);
      float dry = smoothstep(0.72, 0.95, g.y); h = g.x * 0.85 + 0.15 * fbm(uv, 8.0, 4, 3.0);
      c = mix(vec3(0.04, 0.052, 0.016), mix(mix(vec3(0.062, 0.115, 0.022), vec3(0.12, 0.18, 0.042), g.y), vec3(0.19, 0.185, 0.075), dry * 0.7), smoothstep(0.05, 0.5, g.x)) * (0.65 + 0.7 * g.z * step(0.01, g.x));
    } else if (uLayer == 1) {                                          // leaves and twigs on a forest floor
      vec3 a = strewn(uv, 13.0, 0.95, 0.27, 1.0, 2.0), b = strewn(uv, 22.0, 0.95, 0.26, 1.0, 6.0), t = strewn(uv, 7.0, 1.9, 0.035, 0.0, 12.0); vec3 g = a.x > b.x * 0.9 ? a : vec3(b.x * 0.8, b.yz); float n = fbm(uv, 6.0, 5, 4.0);
      h = g.x * 0.8 + 0.2 * n; c = mix(vec3(0.05, 0.036, 0.022), mix(mix(vec3(0.14, 0.075, 0.03), vec3(0.2, 0.135, 0.06), g.y), vec3(0.075, 0.09, 0.028), smoothstep(0.7, 0.85, g.y)), smoothstep(0.1, 0.4, g.x)) * (0.6 + 0.6 * g.z);
      if (t.x > 0.0) { h = 0.95; c = vec3(0.13, 0.095, 0.06) * (0.6 + 0.6 * t.y); } c = mix(c, vec3(0.06, 0.085, 0.02), smoothstep(0.55, 0.7, n) * 0.6);
    } else if (uLayer == 2) {                                          // rock: layers, cracks and lichen
      vec2 w = uv + (vec2(fbm(uv, 4.0, 5, 1.0), fbm(uv, 4.0, 5, 8.0)) - 0.5) * 0.3; float r = ridge(w, 3.0, 6, 2.0), n = fbm(uv, 5.0, 6, 5.0), n2 = fbm(w, 3.0, 5, 15.0), split = 1.0 - smoothstep(0.0, 0.035, abs(fbm(w, 3.0, 5, 21.0) - 0.5)), split2 = 1.0 - smoothstep(0.0, 0.02, abs(fbm(w, 6.0, 4, 26.0) - 0.47)); vec4 v = cells(w, 7.0, 3.0);
      float crack = 1.0 - max(split * 0.85, split2 * 0.5) * smoothstep(0.3, 0.6, n2 + 0.1), step2 = floor(n2 * 9.0 + n * 1.5) / 9.0; h = clamp((0.3 * r + 0.25 * n + 0.35 * step2 + 0.1 * v.z) * (0.3 + 0.7 * crack), 0.0, 1.0);
      c = mix(vec3(0.1, 0.094, 0.088), vec3(0.31, 0.285, 0.255), clamp(n * 0.9 + r * 0.45 - 0.25 + (step2 - 0.5) * 0.5, 0.0, 1.0)) * (0.4 + 0.6 * crack); c = mix(c, vec3(0.19, 0.185, 0.1), smoothstep(0.58, 0.75, fbm(uv, 9.0, 4, 30.0)) * 0.5);
    } else if (uLayer == 3) {                                          // sand with ripples
      float n = fbm(uv, 4.0, 5, 1.0), g = pn(uv * 256.0, 256.0, 2.0), rip = sin((uv.y * 11.0 + n * 1.1 + 0.25 * sin(uv.x * 6.2832)) * 6.2832) * 0.5 + 0.5; vec4 v = cells(uv, 22.0, 5.0); float shell = step(0.93, v.z) * smoothstep(0.22, 0.12, v.x);
      h = 0.3 * rip + 0.35 * n + 0.12 * g + shell * 0.3; c = mix(vec3(0.42, 0.325, 0.2), vec3(0.62, 0.51, 0.35), n * 0.6 + rip * 0.25 + g * 0.2); c = mix(c, vec3(0.7, 0.64, 0.55), shell);
    } else if (uLayer == 4) { float n = fbm(uv, 3.0, 6, 1.0), g = pn(uv * 200.0, 200.0, 4.0); h = n * 0.8 + g * 0.08; c = vec3(0.8, 0.84, 0.9) * (0.9 + 0.12 * n + 0.04 * g); }
    else if (uLayer == 5) {                                            // bare earth and pebbles
      float n = fbm(uv, 5.0, 6, 1.0); vec4 v = cells(uv, 15.0, 2.0), w = cells(uv, 34.0, 7.0); float a = step(0.62, v.z) * smoothstep(0.34, 0.24, v.x), b = step(0.55, w.z) * smoothstep(0.34, 0.22, w.x);
      h = n * 0.5 + a * (0.42 - v.x * 0.6) + b * 0.12; c = mix(vec3(0.115, 0.076, 0.043), vec3(0.235, 0.168, 0.105), n); c = mix(c, vec3(0.24, 0.215, 0.185) * (0.6 + 0.6 * v.w), a); c = mix(c, vec3(0.2, 0.17, 0.14) * (0.6 + 0.6 * w.w), b * (1.0 - a));
    } else if (uLayer == 6) {                                          // cobbled street
      vec4 v = cells(uv, 13.0, 1.0); float e = smoothstep(0.02, 0.3, v.y - v.x), n = fbm(uv, 16.0, 4, 2.0); h = pow(e, 0.55) * (0.72 + 0.2 * v.z) + n * 0.1;
      c = mix(vec3(0.07, 0.06, 0.045), mix(vec3(0.165, 0.155, 0.145), vec3(0.3, 0.275, 0.245), v.z) * (0.7 + 0.5 * n), smoothstep(0.05, 0.2, v.y - v.x));
    // From here on colours are neutral: they are multiplied with the colour of the thing itself.
    } else if (uLayer == 7) { float n = fbm(uv, 4.0, 6, 1.0), g = fbm(uv, 48.0, 3, 5.0), k = ridge(uv + (n - 0.5) * 0.1, 3.0, 3, 9.0); float crack = smoothstep(0.965, 0.99, k); h = 0.5 + 0.3 * (n - 0.5) + 0.35 * (g - 0.5) - crack * 0.3; c = vec3(0.43 + 0.16 * n + 0.05 * g) * mix(vec3(1.0), vec3(0.93, 0.88, 0.8), smoothstep(0.5, 0.75, fbm(uv, 3.0, 4, 20.0))) * (1.0 - crack * 0.5); }
    else if (uLayer == 8) {                                            // courses of cut stone
      vec2 p = uv * vec2(6.0, 12.0); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0) + (h2(vec2(row, 3.0), 1.0).x - 0.5) * 0.3; vec2 i = vec2(mod(floor(p.x), 6.0), row), f = fract(p), id = h2(i, 2.0); float n = fbm(uv, 12.0, 5, 3.0);
      vec2 e = min(f, 1.0 - f) * vec2(2.0, 1.0); float edge = smoothstep(0.03, 0.16, min(e.x, e.y) + (n - 0.5) * 0.09); h = edge * (0.6 + 0.3 * id.x) + 0.25 * (n - 0.5); c = mix(vec3(0.3, 0.28, 0.25), vec3(0.34 + 0.26 * id.y) * mix(vec3(1.0, 0.95, 0.88), vec3(0.92, 0.97, 1.04), id.x) * (0.72 + 0.55 * n), edge);
    } else if (uLayer == 9) {                                          // planks
      float x = uv.x * 8.0, i = floor(x), f = fract(x); vec2 id = h2(vec2(i, 1.0), 4.0); float n = pn(vec2(uv.x * 128.0, uv.y * 8.0), 8.0, 3.0 + i), g = fbm(vec2(uv.x * 4.0, uv.y), 8.0, 4, 6.0); float rings = sin((uv.x * 60.0 + g * 9.0 + id.x * 20.0)) * 0.5 + 0.5;
      float gap = smoothstep(0.0, 0.06, min(f, 1.0 - f)); h = gap * (0.62 + 0.15 * id.x) + 0.12 * n + 0.1 * rings; c = vec3(0.36 + 0.2 * id.y + 0.12 * n - 0.12 * rings) * vec3(1.04, 1.0, 0.94) * mix(0.35, 1.0, gap);
    } else if (uLayer == 10) {                                         // rows of rounded roof tiles
      vec2 p = uv * vec2(12.0, 12.0); float row = floor(p.y); p.x += 0.5 * mod(row, 2.0); vec2 i = vec2(mod(floor(p.x), 12.0), row), f = fract(p), id = h2(i, 2.0); float x = f.x * 2.0 - 1.0, n = fbm(uv, 14.0, 4, 3.0), lip = f.y - 0.22 * x * x;
      float t = 1.0 - f.y; h = 0.25 + 0.5 * t + 0.2 * (1.0 - x * x) + 0.08 * n; float dark = smoothstep(0.0, 0.1, lip) * smoothstep(0.0, 0.08, 1.0 - abs(x)); h *= 0.6 + 0.4 * dark; c = vec3(0.36 + 0.3 * id.x) * mix(vec3(1.0), vec3(0.8, 0.95, 0.75), smoothstep(0.55, 0.75, fbm(uv, 4.0, 4, 11.0)) * 0.6) * (0.65 + 0.5 * n) * (0.45 + 0.55 * dark);
    } else if (uLayer == 11) { vec2 w = vec2(uv.x + (fbm(uv, 4.0, 3, 2.0) - 0.5) * 0.12, uv.y); float r = 1.0 - abs(pn(vec2(w.x * 3.0, w.y) * 10.0, 10.0, 1.0) * 2.0 - 1.0), k = ridge(vec2(w.x * 3.0, w.y), 5.0, 5, 3.0), n = fbm(uv, 16.0, 4, 6.0); h = 0.25 * r + 0.55 * k + 0.2 * n; c = mix(vec3(0.24, 0.22, 0.2), vec3(0.72, 0.68, 0.62), h); }
    else if (uLayer == 12) { vec2 p = uv * 64.0, f = fract(p) * 2.0 - 1.0; float over = mod(floor(p.x) + floor(p.y), 2.0), a = over > 0.5 ? 1.0 - f.x * f.x : 1.0 - f.y * f.y, n = fbm(uv, 5.0, 4, 3.0); h = 0.35 + 0.4 * a + 0.25 * n; c = vec3(0.4 + 0.1 * a + 0.1 * n); }
    else { float n = fbm(uv, 5.0, 6, 1.0); vec4 v = cells(uv, 24.0, 3.0); float seam = smoothstep(0.0, 0.03, abs(fract(uv.x * 2.0 + 0.04 * sin(uv.y * 18.85)) - 0.5)); h = (0.5 * n + 0.25 * (v.y - v.x) + 0.2) * (0.5 + 0.5 * seam); c = vec3(0.3 + 0.35 * n + 0.06 * v.z) * vec3(1.05, 1.0, 0.92) * (0.5 + 0.5 * seam); }
    oColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(h, 0.0, 1.0));
  }`;
  const BUMPS = `${HEAD}
  uniform int uLayer; uniform float uPixel; uniform sampler2DArray uFrom;
  float at(vec2 p) { return texture(uFrom, vec3(p, float(uLayer))).a; }
  void main() {
    vec2 uv = vCorner * 0.5 + 0.5; float e = uPixel, h = at(uv), wide = 0.0;
    float strong[14] = float[14](5.0, 5.0, 9.0, 3.5, 2.2, 5.0, 7.0, 3.0, 6.0, 4.5, 6.0, 8.0, 3.5, 4.0), rough[14] = float[14](0.82, 0.88, 0.8, 0.86, 0.5, 0.92, 0.72, 0.92, 0.82, 0.72, 0.68, 0.94, 0.9, 0.78), k = strong[uLayer] / (uPixel * 512.0);
    vec2 d = vec2(at(uv - vec2(e, 0)) - at(uv + vec2(e, 0)), at(uv - vec2(0, e)) - at(uv + vec2(0, e))) * k;
    for (int a = 0; a < 12; a++) { float t = float(a) * 0.5236; wide += at(uv + vec2(cos(t), sin(t)) * (a % 2 == 0 ? 0.008 : 0.02)); } wide /= 12.0;
    vec3 n = normalize(vec3(d, 1.0)); oColor = vec4(n.xy * 0.5 + 0.5, clamp(rough[uLayer] + (0.5 - h) * 0.22, 0.05, 1.0), clamp(1.0 - (wide - h) * 1.7, 0.25, 1.0));
  }`;

  S.paintMaterials = (gl, size, compile, quad) => {
    const count = S.MATERIALS.length, levels = Math.log2(size) + 1, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const array = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, size, size, count);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(size > 512 ? 8 : 4, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t;
    };
    const vertex = `#version 300 es\n in vec2 aCorner; out vec2 vCorner; void main() { vCorner = aCorner; gl_Position = vec4(aCorner, 0.0, 1.0); }`;
    gl.activeTexture(gl.TEXTURE8); const color = array(), bumps = array(), frame = gl.createFramebuffer();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, size, size); gl.bindVertexArray(quad); gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    for (const [source, target] of [[PAINT, color], [BUMPS, bumps]]) {
      const { program, uniforms } = compile(vertex, source); gl.useProgram(program); gl.bindTexture(gl.TEXTURE_2D_ARRAY, target === color ? null : color);
      if (uniforms.uFrom) gl.uniform1i(uniforms.uFrom[0], 8); if (uniforms.uPixel) gl.uniform1f(uniforms.uPixel[0], 1 / size);
      for (let k = 0; k < count; k++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, target, 0, k); gl.uniform1i(uniforms.uLayer[0], k); gl.drawArrays(gl.TRIANGLES, 0, 6); }
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, target); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.deleteProgram(program);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(frame); gl.bindVertexArray(null);
    return { color, bumps };
  };

  // Sprays of leaves with see-through gaps, drawn once: 0 broad leaves, 1 needles, 2 palm frond, 3 shrub.
  S.paintLeaves = (gl, size) => {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d', { willReadFrequently: true }), all = new Uint8Array(size * size * 4 * 4), K = size / 256, R = (k, j) => S.hash(k, j, 77);
    const leaf = (x, y, a, l, w, v, warm) => {
      g.save(); g.translate(x, y); g.rotate(a); const m = g.createLinearGradient(0, -w, 0, w), col = f => `rgb(${Math.min(255, v * f * (1 + warm))},${Math.min(255, v * f)},${Math.min(255, v * f * 0.86)})`; m.addColorStop(0, col(1.12)); m.addColorStop(0.49, col(0.95)); m.addColorStop(0.51, col(0.72)); m.addColorStop(1, col(0.86));
      g.fillStyle = m; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -w * 1.25, l * 0.7, -w, l, 0); g.bezierCurveTo(l * 0.7, w, l * 0.25, w * 1.25, 0, 0); g.fill(); g.strokeStyle = col(1.3); g.lineWidth = K * 0.7; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore();
    };
    const twig = (x0, y0, x1, y1, w) => { g.strokeStyle = 'rgb(92,74,56)'; g.lineWidth = w * K; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 * K, y0 * K); g.quadraticCurveTo((x0 + x1) / 2 * K + 6 * K, (y0 + y1) / 2 * K, x1 * K, y1 * K); g.stroke(); };
    for (let layer = 0; layer < 4; layer++) {
      g.clearRect(0, 0, size, size);
      if (layer === 0 || layer === 3) {
        const n = layer ? 150 : 120, big = layer ? 0.78 : 1; for (let k = 0; k < 9; k++) { const a = k * 0.698; twig(128, 128, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92, 2.4); }
        for (let k = 0; k < n; k++) { const a = R(k, 1) * 6.283, d = Math.sqrt(R(k, 2)) * 96, out = a + (R(k, 3) - 0.5) * 1.9; leaf((128 + Math.cos(a) * d) * K, (128 + Math.sin(a) * d) * K, out, (22 + R(k, 4) * 11) * K * big, (7 + R(k, 5) * 3.5) * K * big, 88 + 78 * (k / n) + R(k, 6) * 22, 0.04 + R(k, 7) * 0.16); }
      } else if (layer === 1) {                                          // a spruce branch: x runs along it
        for (let s = 0; s < 22; s++) { const t = s / 22, x = 8 + t * 226, side = s % 2 ? 1 : -1, reach = (1 - t * 0.75) * 88 + 8, a = side * (0.95 - t * 0.35); const ex = x + Math.cos(a) * reach * 0.75, ey = 128 + Math.sin(a) * reach; twig(x, 128, ex, ey, 1.6);
          for (let k = 0; k < 26; k++) { const q = k / 26, px = x + (ex - x) * q + 4 * q * (1 - q), py = 128 + (ey - 128) * q, v = 82 + 70 * q + R(s * 40 + k, 1) * 34; for (const w of [-1, 1]) { const b = a + w * (0.55 + R(k, s) * 0.3), l = (9.5 - 3 * q) * K; g.strokeStyle = `rgb(${v * 0.96},${v},${v * 0.94})`; g.lineWidth = 1.7 * K; g.beginPath(); g.moveTo(px * K, py * K); g.lineTo(px * K + Math.cos(b) * l, py * K + Math.sin(b) * l); g.stroke(); } } }
        twig(2, 128, 236, 128, 4);
      } else { for (let k = 0; k < 44; k++) { const t = k / 44; for (const s of [-1, 1]) leaf((10 + t * 232) * K, 128 * K, s * (1.15 - t * 0.6), (30 + 78 * Math.sin(Math.min(1, t * 1.15 + 0.12) * 2.9)) * K, 4.6 * K, 105 + 50 * R(k, s + 3), 0.08); } twig(0, 128, 248, 128, 4); }
      // See-through spots get the average colour, so leaf edges do not turn dark in the distance.
      const d = g.getImageData(0, 0, size, size).data; let r = 0, gg = 0, b = 0, n = 1; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 200) { const t = d[i + 3] / 200; d[i] = d[i] * t + r / n * (1 - t); d[i + 1] = d[i + 1] * t + gg / n * (1 - t); d[i + 2] = d[i + 2] * t + b / n * (1 - t); }
      all.set(d, layer * size * size * 4);
    }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, size, size, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, all); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v); return t;
  };
})();
