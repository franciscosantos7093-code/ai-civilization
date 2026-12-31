// The camera's film: what happens to the picture after the world is drawn and before you see it.
// The world is drawn with real light values (HDR). Then: soft shade in corners and light bouncing off things nearby, water with
// reflections, fog with sunbeams, glow around bright things, depth of field, and film-like colours.
(() => {
  const S = Sandbox;
  const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
  in vec2 vCorner; out vec4 oColor;
  uniform vec2 uSize, uRange, uLens; uniform sampler2D uScene, uDepth;
  float far2(float z) { return 2.0 * uRange.x * uRange.y / (uRange.y + uRange.x - (z * 2.0 - 1.0) * (uRange.y - uRange.x)); }
  float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }`;
  const FULL = `#version 300 es
  in vec2 aCorner; out vec2 vCorner; void main() { vCorner = aCorner; gl_Position = vec4(aCorner, 0.0, 1.0); }`;
  const FILM = {
    // Ambient occlusion (a) and one bounce of light from what the picture shows nearby (rgb).
    corners: `${HEAD}
      uniform float uCount, uSpread;
      vec3 place(vec2 at) { float d = far2(textureLod(uDepth, at, 0.0).r); return vec3((at * 2.0 - 1.0) * uLens * d, -d); }
      void main() {
        vec2 at = vCorner * 0.5 + 0.5, e = 1.0 / uSize; vec3 p = place(at); if (-p.z > uRange.y * 0.5) { oColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 l = p - place(at - vec2(e.x, 0)), r = place(at + vec2(e.x, 0)) - p, d = p - place(at - vec2(0, e.y)), u = place(at + vec2(0, e.y)) - p, n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float reach = uSpread, px = min(reach / (uLens.y * -p.z) * 0.5, 0.16), turn = dither() * 6.2832, shade = 0.0; vec3 bounce = vec3(0.0);
        for (int k = 0; k < 20; k++) { if (float(k) >= uCount) break; float f = (float(k) + 0.5) / uCount, a = turn + float(k) * 2.39996; vec2 q = at + vec2(cos(a) * uLens.y / uLens.x, sin(a)) * sqrt(f) * px; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
          vec3 v = place(q) - p; float dd = dot(v, v), c = max(dot(v, n) * inversesqrt(dd + 1e-5) - 0.08, 0.0) * max(1.0 - dd / (reach * reach), 0.0); shade += c; bounce += min(textureLod(uScene, q, 0.0).rgb, vec3(3.0)) * c; }
        oColor = vec4(bounce / uCount * 1.7, clamp(1.0 - shade / uCount * 2.6, 0.0, 1.0));
      }`,
    // Join them with the picture, looking only at neighbours that lie equally far away.
    join: `${HEAD}
      uniform sampler2D uSoft;
      void main() {
        vec2 at = vCorner * 0.5 + 0.5; vec4 c = texture(uScene, at); float z = texture(uDepth, at).r, d = far2(z); vec4 s = vec4(0.0); float w = 0.0; vec2 e = 2.0 / uSize;
        for (int b = -1; b <= 2; b++) for (int a = -1; a <= 2; a++) { vec2 q = at + (vec2(a, b) - 0.5) * e; float g = exp(-abs(far2(textureLod(uDepth, q, 0.0).r) - d) / (0.02 * d + 0.03) * 2.0) + 1e-4; s += textureLod(uSoft, q, 0.0) * g; w += g; }
        s /= w; if (z > 0.99999) s = vec4(0.0, 0.0, 0.0, 1.0); float light = dot(c.rgb, vec3(0.3, 0.6, 0.1)), keep = smoothstep(uRange.y * 0.2, 0.0, d);
        oColor = vec4(c.rgb * mix(1.0, mix(s.a, 1.0, smoothstep(1.2, 4.0, light)), 0.9 * keep) + s.rgb * c.rgb / (light + 0.12) * 0.55 * keep, 1.0);
      }`,
    // Mist that fills valleys, lit by the sun and cut by shadows: that is what makes sunbeams visible.
    mist: `${HEAD}
      uniform vec3 uEye, uRight, uUp, uBack, uSun, uSunColor, uAmbient, uHorizon; uniform mat4 uShadowMatrix; uniform sampler2DShadow uShadow; uniform sampler2D uNoise; uniform float uMist, uWater, uTime, uCount, uShadowOn;
      void main() {
        vec2 at = vCorner * 0.5 + 0.5; vec3 ray = uRight * vCorner.x * uLens.x + uUp * vCorner.y * uLens.y - uBack; float z = texture(uDepth, at).r, end = z > 0.99999 ? 700.0 : min(far2(z), 700.0), top = uWater + 26.0, start = 0.0;
        if (uEye.y > top) { if (ray.y > -0.001) { oColor = vec4(0.0, 0.0, 0.0, 1.0); return; } start = (top - uEye.y) / ray.y; } else if (ray.y > 0.001) end = min(end, (top - uEye.y) / ray.y);
        if (ray.y < -0.001) end = min(end, (uWater - uEye.y) / ray.y);                        // the sea is not in the depth picture
        if (start >= end) { oColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        float len = length(ray), s = dot(ray / len, uSun), phase = 0.35 + 0.9 * pow(max(s, 0.0), 5.0) + 0.25 * max(s, 0.0), T = 1.0, step2 = (end - start) / uCount, t = start + step2 * dither(); vec3 sum = vec3(0.0);
        for (int k = 0; k < 24; k++) { if (float(k) >= uCount) break; vec3 p = uEye + ray * t; float up = max(p.y - uWater, 0.0), n = textureLod(uNoise, p.xz * 0.004 + uTime * vec2(0.0011, 0.0007) + up * 0.004, 0.0).r;
          float thick = uMist * exp(-up * 0.17) * (1.0 - up / 26.0 * step(up, 26.0)) * smoothstep(0.22, 0.7, n), seen = 1.0; if (uShadowOn > 0.5) { vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz * 0.5 + 0.5; if (abs(q.x - 0.5) < 0.49 && abs(q.y - 0.5) < 0.49 && q.z < 1.0) seen = textureLod(uShadow, q, 0.0); }
          float a = 1.0 - exp(-thick * step2 * len); sum += T * a * (uSunColor * phase * seen * 0.42 + uAmbient * 0.75); T *= 1.0 - a; t += step2; }
        oColor = vec4(sum, T);
      }`,
    // Bright things only, then smaller and smaller, then added back up: glow.
    bright: `${HEAD}
      void main() { vec2 at = vCorner * 0.5 + 0.5, e = 1.0 / uSize; vec3 c = vec3(0.0); float w = 0.0; for (int b = -1; b <= 1; b += 2) for (int a = -1; a <= 1; a += 2) { vec3 q = min(texture(uScene, at + vec2(a, b) * e).rgb, vec3(40.0)); float g = 1.0 / (1.0 + max(q.r, max(q.g, q.b))); c += q * g; w += g; } c /= w; float l = max(c.r, max(c.g, c.b)); oColor = vec4(c * max(l - 1.15, 0.0) / max(l, 0.001) + c * 0.012, 1.0); }`,
    smaller: `${HEAD}
      void main() { vec2 at = vCorner * 0.5 + 0.5, e = 1.0 / uSize; vec3 c = texture(uScene, at).rgb * 4.0; c += texture(uScene, at + e).rgb + texture(uScene, at - e).rgb + texture(uScene, at + vec2(e.x, -e.y)).rgb + texture(uScene, at - vec2(e.x, -e.y)).rgb; oColor = vec4(c / 8.0, 1.0); }`,
    larger: `${HEAD}
      void main() { vec2 at = vCorner * 0.5 + 0.5, e = 0.75 / uSize; vec3 c = vec3(0.0); for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) c += texture(uScene, at + vec2(a, b) * e * 1.4).rgb * (a == 0 ? 2.0 : 1.0) * (b == 0 ? 2.0 : 1.0); oColor = vec4(c / 16.0, 1.0); }`,
    // Everything together, developed like film.
    develop: `${HEAD}
      uniform vec3 uEye, uRight, uUp, uBack; uniform float uWater; uniform sampler2D uSoft, uGlow; uniform float uExposure, uFocus, uBlur, uNight, uTime;
      vec3 film(vec3 c) { c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c; }
      float blur(float z) { float d = far2(z), s = (uUp.y * vCorner.y * uLens.y + uRight.y * vCorner.x * uLens.x - uBack.y); if (s < -0.001) d = min(d, (uWater - uEye.y) / s); return clamp(abs(d - uFocus) / d - 0.3, 0.0, 1.0) * uBlur; }
      void main() {
        vec2 at = vCorner * 0.5 + 0.5, e = 1.0 / uSize; vec3 c = texture(uScene, at).rgb;
        if (uBlur > 0.4) { float z = texture(uDepth, at).r, own = blur(z), w = 1.0, a0 = dither() * 6.2832; if (own > 0.6) for (int k = 0; k < 18; k++) { float f = sqrt((float(k) + 0.5) / 18.0) * own, a = a0 + float(k) * 2.39996; vec2 q = at + vec2(cos(a), sin(a)) * f * e; float there = blur(textureLod(uDepth, q, 0.0).r), g = smoothstep(f * 0.6 - 1.0, f, there); c += min(textureLod(uScene, q, 0.0).rgb, vec3(12.0)) * g; w += g; } c /= w; }
        vec4 m = vec4(0.0); for (int b = 0; b < 2; b++) for (int a = 0; a < 2; a++) m += texture(uSoft, at + (vec2(a, b) - 0.5) * e * 3.0) * 0.25; c = c * m.a + m.rgb;
        c += texture(uGlow, at).rgb * mix(0.16, 0.3, uNight); vec2 o = vCorner; c *= 1.0 - 0.2 * smoothstep(0.5, 2.0, dot(o, o));
        c = clamp(film(c * uExposure * 1.55), 0.0, 1.0); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.07); c = pow(max(c, 0.0), vec3(1.0 / 2.2)); c += (dither() - 0.5) / 128.0;
        oColor = vec4(c, dot(c, vec3(0.299, 0.587, 0.114)));
      }`,
    // Smooths jagged edges.
    edges: `${HEAD}
      void main() {
        vec2 at = vCorner * 0.5 + 0.5, e = 1.0 / uSize; vec4 m = texture(uScene, at); float a = texture(uScene, at + vec2(-e.x, -e.y)).a, b = texture(uScene, at + vec2(e.x, -e.y)).a, c = texture(uScene, at + vec2(-e.x, e.y)).a, d = texture(uScene, at + e).a, lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d)));
        if (hi - lo < max(0.04, hi * 0.11)) { oColor = vec4(m.rgb, 1.0); return; }
        vec2 g = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); g = clamp(g / (min(abs(g.x), abs(g.y)) + max((a + b + c + d) * 0.03, 0.008)), -8.0, 8.0) * e;
        vec3 p = 0.5 * (texture(uScene, at - g / 6.0).rgb + texture(uScene, at + g / 6.0).rgb), q = p * 0.5 + 0.25 * (texture(uScene, at - g * 0.5).rgb + texture(uScene, at + g * 0.5).rgb); float l = dot(q, vec3(0.299, 0.587, 0.114)); oColor = vec4(l < lo || l > hi ? p : q, 1.0);
      }`,
  };

  Object.assign(S.Renderer.prototype, {
    // Can this device draw real light values? If not, the simple way of drawing is used.
    startFilm() {
      const gl = this.gl; this.canFilm = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); this.films = {}; this.sizeKey = '';
      if (!this.canFilm) return;
      try { for (const k in FILM) this.films[k] = this.compile(FULL, FILM[k]); } catch (e) { console.warn('Film effects are off:', e.message); this.canFilm = false; }
    },
    filmSize(w, h, samples) {
      const gl = this.gl, key = [w, h, samples].join(); if (this.sizeKey === key) return; this.sizeKey = key;
      for (const t of this.filmStuff || []) { if (t.tex) gl.deleteTexture(t.tex); if (t.frame) gl.deleteFramebuffer(t.frame); if (t.buffer) gl.deleteRenderbuffer(t.buffer); } this.filmStuff = [];
      const keep = o => { this.filmStuff.push(o); return o; }, picture = (a, b, format, type, inner, filter = gl.LINEAR) => {
        const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, inner, a, b, 0, format, type, null);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return tex;
      };
      const target = (a, b, small) => { a = Math.max(1, Math.round(a)); b = Math.max(1, Math.round(b)); const tex = small ? picture(a, b, gl.RGBA, gl.UNSIGNED_BYTE, gl.RGBA8) : picture(a, b, gl.RGBA, gl.HALF_FLOAT, gl.RGBA16F), frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return keep({ tex, frame, w: a, h: b }); };
      this.scene = target(w, h); this.depth = keep({ tex: picture(w, h, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.DEPTH_COMPONENT24, gl.NEAREST) });
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth.tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.canFilm = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return; }
      this.sharp = null;
      if (samples > 1) {                                                  // several looks per pixel, for clean edges
        const frame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, frame); samples = Math.min(samples, gl.getParameter(gl.MAX_SAMPLES));
        for (const [format, point] of [[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const buffer = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, buffer); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, buffer); keep({ buffer }); }
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.sharp = keep({ frame }); else gl.deleteFramebuffer(frame);
      }
      this.joined = target(w, h); this.soft = target(w / 2, h / 2); this.fog = target(w / 2, h / 2); this.last = target(w, h, true); this.glow = []; for (let k = 1; k < 7 && Math.min(w, h) >> k > 6; k++) this.glow.push(target(w / 2 ** k, h / 2 ** k));
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    },
    look(unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); },
    pass(name, to, v, source) {
      const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.frame : null); gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height); if (source) { this.look(5, source.tex); v = { ...v, uSize: [source.w, source.h] }; }
      this.use(name, { ...v, uScene: 5, uDepth: 6, uSoft: 7, uGlow: 11 }, this.films[name]); gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    beginFilm(w, h) { const gl = this.gl; for (const k of [5, 6, 7, 11]) this.look(k, null); this.filmSize(w, h, this.quality.samples || 1); if (!this.canFilm) return false; for (const k of [5, 6, 7, 11]) this.look(k, null); gl.bindFramebuffer(gl.FRAMEBUFFER, (this.sharp || this.scene).frame); return true; },
    // After the solid world: resolve it, add shade and bounced light, and leave a picture for water and smoke to be drawn on.
    middleFilm(v, w, h) {
      const gl = this.gl, q = this.quality;
      if (this.sharp) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.sharp.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.frame); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); }
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false); gl.bindVertexArray(this.quadVao); this.look(6, this.depth.tex);
      this.pass('corners', this.soft, { ...v, uCount: q.shade, uSpread: S.clamp(this.camera.now.distance * 0.035, 0.7, 5) }, this.scene); this.look(7, this.soft.tex); this.pass('join', this.joined, v, this.scene);
      this.look(5, this.scene.tex); gl.enable(gl.BLEND);
    },
    endFilm(v) {
      const gl = this.gl, q = this.quality, all = this.glow; gl.disable(gl.BLEND); gl.bindVertexArray(this.quadVao); this.look(7, null);
      this.pass('mist', this.fog, { ...v, uCount: q.mist }, this.scene); this.look(7, this.fog.tex);
      this.pass('bright', all[0], v, this.joined); for (let k = 1; k < all.length; k++) this.pass('smaller', all[k], v, all[k - 1]);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let k = all.length - 1; k > 0; k--) this.pass('larger', all[k - 1], v, all[k]); gl.disable(gl.BLEND); this.look(11, all[0].tex);
      const near = this.camera.now.distance, focus = { ...v, uFocus: near, uBlur: q.focus ? S.smooth(26, 9, near) * v.uSize[1] * 0.0085 : 0 };
      if (this.sharp) this.pass('develop', null, focus, this.joined); else { this.pass('develop', this.last, focus, this.joined); this.pass('edges', null, v, this.last); }
      for (const k of [5, 6, 7, 11]) this.look(k, null); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
    },
  });
})();
