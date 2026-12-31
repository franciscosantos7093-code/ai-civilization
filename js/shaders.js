// Small programs that run on the graphics chip. They decide the colour of every pixel.
(() => {
  const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp sampler2DShadow;`;

  // Reading the height map.
  const HEIGHT = `
  uniform sampler2D uHeight;
  float H(ivec2 c) { return texelFetch(uHeight, clamp(c, ivec2(0), ivec2(256)), 0).r; }
  float heightAt(vec2 p) {
    vec2 f = floor(p), t = p - f; ivec2 c = ivec2(f);
    float b = H(c + ivec2(1, 0)), d = H(c + ivec2(0, 1));                 // the same two triangles the land is drawn with
    if (t.x + t.y <= 1.0) { float a = H(c); return a + (b - a) * t.x + (d - a) * t.y; }
    float e = H(c + ivec2(1, 1)); return e + (d - e) * (1.0 - t.x) + (b - e) * (1.0 - t.y);
  }`;

  // Sun, sky, shadows, materials, haze and final colour: shared by everything.
  const LIGHT = `
  const float PI = 3.14159265;
  uniform vec3 uSun, uSunColor, uAmbient, uSky, uHorizon, uEye;
  uniform vec4 uBrush;                          // x, z, radius
  uniform vec4 uLamps[6];                       // fires and street lamps close by: place and strength
  uniform float uTime, uWater, uNight, uFog, uShadowOn, uTexel, uFilm, uExposure;
  uniform mat4 uShadowMatrix;
  uniform sampler2DShadow uShadow;
  uniform sampler2D uNoise;
  uniform sampler2DArray uMatColor, uMatBump;   // the materials from textures.js
  uniform sampler2D uClimate; uniform vec2 uSeason;   // per place: desert, wet soil, snow, rain cloud. Season: autumn colours, bare winter
  vec4 climateAt(vec2 p) { return texture(uClimate, (p / 8.0 + 0.5) / 33.0); }
  float dither() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
  vec3 skyColor(vec3 d) {
    float s = max(dot(d, uSun), 0.0), y = clamp(d.y, 0.0, 1.0);
    vec3 c = mix(uHorizon, uSky, pow(y, 0.42));
    c += uHorizon * vec3(0.5, 0.42, 0.34) * exp(-y * 9.0) * pow(s, 3.0);                    // the glow along the horizon under the sun
    return c + uSunColor * (pow(s, 7.0) * 0.045 + pow(s, 90.0) * 0.16);
  }
  float clouds(vec2 p) {
    float a = texture(uNoise, p * 0.0011 + uTime * 0.0006).r, b = texture(uNoise, p * 0.0043 - uTime * 0.0009).r;
    return smoothstep(0.5, 0.72, a * 0.7 + b * 0.3);
  }
  float sunlight(vec3 p, vec3 n) {
    float light = (1.0 - 0.45 * clouds(p.xz + p.y)) * (1.0 - 0.72 * climateAt(p.xz).a);
    if (uShadowOn < 0.5) return light;
    vec3 q = (uShadowMatrix * vec4(p + n * uTexel * 1.6, 1.0)).xyz * 0.5 + 0.5;
    vec2 e = abs(q.xy - 0.5) * 2.0;
    float edge = smoothstep(0.85, 1.0, max(e.x, e.y));
    if (edge >= 1.0) return light;
    float s = 0.0; q.z -= 0.0004;
    if (uFilm > 0.5) {                                                    // a soft edge from nine scattered looks
      float a = dither() * 6.2832, wide = max(1.3, 0.035 / uTexel) / 2048.0; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a));
      for (int k = 0; k < 9; k++) { float f = float(k); s += texture(uShadow, q + vec3(m * vec2(cos(f * 2.4), sin(f * 2.4)) * sqrt((f + 0.5) / 9.0) * wide, 0.0)); }
      s /= 9.0;
    } else { float t = 0.8 / 2048.0; s = 0.25 * (texture(uShadow, q + vec3(-t, -t, 0.0)) + texture(uShadow, q + vec3(t, -t, 0.0)) + texture(uShadow, q + vec3(-t, t, 0.0)) + texture(uShadow, q + vec3(t, t, 0.0))); }
    return light * mix(s, 1.0, edge);
  }
  struct Surface { vec3 color; vec3 n; float rough; float ao; float metal; float through; };
  // Physically based light: rough or smooth, metal or not, and the energy that comes in never grows.
  vec3 lit(Surface s, vec3 p, vec3 ground) {
    vec3 v = normalize(uEye - p), n = s.n; float nv = max(dot(n, v), 0.04), nl = dot(n, uSun), sun = nl > 0.0 || s.through > 0.0 ? sunlight(p, ground) : 0.0;
    vec3 f0 = mix(vec3(0.04), s.color, s.metal), body = s.color * (1.0 - s.metal);
    // Light from the whole sky above, and light thrown back by sunlit ground below.
    vec3 bounce = (uAmbient * 0.42 + uSunColor * max(uSun.y, 0.0) * 0.1) * vec3(0.95, 0.88, 0.62), sky = mix(bounce, uAmbient, n.y * 0.5 + 0.5);
    vec3 c = body * sky * s.ao;
    // The mirror part of the sky, wider and weaker on rough things.
    vec3 r = reflect(-v, n); vec4 e = s.rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a4 = min(e.x * e.x, exp2(-9.28 * nv)) * e.x + e.y; vec2 ab = vec2(-1.04, 1.04) * a4 + e.zw;
    c += mix(bounce * 0.8, mix(skyColor(vec3(r.x, abs(r.y), r.z)), uAmbient, s.rough * s.rough), smoothstep(-0.25, 0.25, r.y)) * (f0 * ab.x + ab.y) * s.ao * s.ao;
    if (nl > 0.0) {
      vec3 h = normalize(v + uSun); float a = max(s.rough * s.rough, 0.004), a2 = a * a, nh = max(dot(n, h), 0.0), d = nh * nh * (a2 - 1.0) + 1.0, k = a * 0.5;
      float spec = min(a2 / (PI * d * d) * 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)), 24.0); vec3 F = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0);
      c += (body + F * spec) * uSunColor * nl * sun * mix(s.ao, 1.0, 0.6);
    }
    if (s.through > 0.0) c += s.color * s.color * vec3(3.0, 3.6, 1.0) * uSunColor * s.through * (0.25 + pow(max(dot(-v, uSun), 0.0), 3.0)) * sun * max(0.25 - nl * 0.5, 0.0);
    if (uNight > 0.02) for (int k = 0; k < 6; k++) { vec3 d = uLamps[k].xyz - p; float q = dot(d, d), w = uLamps[k].w; if (w > 0.0 && q < w * w * 160.0) c += body * vec3(1.0, 0.5, 0.18) * uNight * w * max(dot(n, d * inversesqrt(q)) * 0.75 + 0.25, 0.0) * 3.4 / (1.0 + q * 0.5) * (1.0 - q / (w * w * 160.0)); }
    return c;
  }
  vec3 finish(vec3 c, vec3 p) {
    vec3 d = p - uEye; float far = length(d);
    vec3 haze = skyColor(normalize(vec3(d.x, max(d.y, 0.0), d.z)));
    vec3 lost = exp(-pow(far / uFog, 1.6) * vec3(0.8, 1.0, 1.3));                           // blue light is lost first, so far hills turn blue
    c = c * lost + haze * (1.0 - lost);
    if (uFilm > 0.5) return c;                                            // film.js does the rest
    c *= uExposure; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14);
    return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  }
  float ring(vec2 p) {
    if (uBrush.z <= 0.0) return 0.0;
    float d = abs(distance(p, uBrush.xy) - uBrush.z), w = max(0.1, distance(uEye, vec3(p.x, uWater, p.y)) * 0.0035);
    return 1.0 - smoothstep(w * 0.6, w, d);
  }`;
  // The picture behind the water, for reflections and for seeing the bottom.
  const BEHIND = `
  uniform sampler2D uScene, uDepth; uniform vec2 uSize, uRange; uniform mat4 uMatrix;
  float far2(float z) { return 2.0 * uRange.x * uRange.y / (uRange.y + uRange.x - (z * 2.0 - 1.0) * (uRange.y - uRange.x)); }`;

  // The colour lists from looks.js, written in the chip's own language.
  const list = (name, colors, size) => { const c = [...colors, ...Array(size).fill([0.5, 0.5, 0.5])].slice(0, size); return `const vec3 ${name}[${size}] = vec3[${size}](${c.map(v => `vec3(${v.map(x => x.toFixed(4)).join()})`).join()});\n`; };
  const COLORS = list('SKIN', Sandbox.PALETTE.skin, 16) + list('HAIR', Sandbox.PALETTE.hair, 16) + list('LEGS', Sandbox.PALETTE.legs, 4);

  const SHADERS = {
    sky: [`${HEAD}
      in vec2 aCorner; out vec2 vCorner;
      void main() { vCorner = aCorner; gl_Position = vec4(aCorner, 0.99999, 1.0); }`,
    `${HEAD}${LIGHT}
      in vec2 vCorner; out vec4 oColor;
      uniform vec3 uRight, uUp, uBack; uniform vec2 uLens; uniform float uRainbow;
      void main() {
        vec3 d = normalize(uRight * vCorner.x * uLens.x + uUp * vCorner.y * uLens.y - uBack);
        vec3 c = skyColor(d);
        c += uSunColor * smoothstep(0.99955, 0.99975, dot(d, uSun)) * mix(9.0, 2.2, uNight);
        if (d.y > 0.008) {
          vec2 g = d.xz / (d.y + 0.05);
          vec3 cell = floor(d * 190.0); float star = fract(sin(dot(cell, vec3(12.9, 78.2, 37.7))) * 43758.5);
          c += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.7), fract(star * 91.0)) * step(0.9972, star) * uNight * (0.35 + fract(star * 733.0)) * smoothstep(0.0, 0.3, d.y);
          // Heaped clouds: how much cloud lies between each spot and the sun decides how bright it is.
          vec2 p = uEye.xz + g * 260.0; float fine = texture(uNoise, p * 0.013 + uTime * 0.001).r, k = smoothstep(0.5, 0.74, texture(uNoise, p * 0.0011 + uTime * 0.0006).r * 0.68 + texture(uNoise, p * 0.0043 - uTime * 0.0009).r * 0.22 + fine * 0.16);
          float thick = clouds(p + uSun.xz * 55.0) + clouds(p + uSun.xz * 130.0); vec3 light = uSunColor * (0.62 * exp(-thick * 0.9) + 0.07) + uAmbient * (0.75 - 0.3 * k), rim = uSunColor * pow(max(dot(d, uSun), 0.0), 10.0) * (1.0 - k) * 0.7;
          c = mix(c, light + rim, k * smoothstep(0.008, 0.14, d.y) * 0.94);
          float high = smoothstep(0.5, 0.8, texture(uNoise, vec2(g.x * 0.09 + g.y * 0.03, g.y * 0.35) + uTime * 0.0004).r); c = mix(c, uSunColor * 0.42 + uAmbient * 0.5, high * 0.28 * (1.0 - k) * smoothstep(0.05, 0.3, d.y));
        }
        if (uRainbow > 0.01 && uNight < 0.3 && uSun.y < 0.75) { float a = acos(clamp(dot(d, -uSun), -1.0, 1.0)) * 57.2958, t = (a - 40.2) / 2.4, u = (52.6 - a) / 3.0; vec3 hue = clamp(vec3(1.5 - abs(t * 4.0 - 3.6), 1.4 - abs(t * 4.0 - 2.2), 1.3 - abs(t * 4.0 - 0.8)), 0.0, 1.0) * step(0.0, t) * step(t, 1.15), two = clamp(vec3(1.5 - abs(u * 4.0 - 3.6), 1.4 - abs(u * 4.0 - 2.2), 1.3 - abs(u * 4.0 - 0.8)), 0.0, 1.0) * step(0.0, u) * step(u, 1.15); c += (hue * 0.34 + two * 0.09 + 0.035 * step(a, 40.5)) * uRainbow * (uSunColor * 0.22) * smoothstep(-0.02, 0.1, d.y); }
        if (uNight > 0.3) c += vec3(0.35, 0.45, 0.7) * uNight * 0.05 * pow(max(dot(d, uSun), 0.0), 24.0);
        oColor = vec4(finish(c, uEye + d), 1.0);
      }`],

    terrain: [`${HEAD}${HEIGHT}
      in vec2 aCorner; uniform mat4 uMatrix; out vec3 vPos, vNormal;
      void main() {
        ivec2 c = ivec2(aCorner);
        vPos = vec3(aCorner.x, H(c), aCorner.y);
        vNormal = vec3(H(c - ivec2(1, 0)) - H(c + ivec2(1, 0)), 2.0, H(c - ivec2(0, 1)) - H(c + ivec2(0, 1)));
        gl_Position = uMatrix * vec4(vPos, 1.0);
      }`,
    `${HEAD}${LIGHT}
      in vec3 vPos, vNormal; out vec4 oColor;
      uniform sampler2D uGround, uPaint, uRoad; uniform float uGrid;
      struct Ground { vec3 c; float h; vec2 n; float r; float ao; };
      // One material, looked at in two sizes so its repeats cannot be seen.
      Ground read(int k, vec2 uv, vec2 dx, vec2 dy, float close) {
        vec4 a = textureGrad(uMatColor, vec3(uv, k), dx, dy), b = textureGrad(uMatBump, vec3(uv, k), dx, dy);
        vec2 w = vec2(uv.x * 0.8 - uv.y * 0.6, uv.x * 0.6 + uv.y * 0.8) * 0.21; vec4 a2 = textureGrad(uMatColor, vec3(w, k), dx * 0.21, dy * 0.21);
        a.rgb *= a.rgb; a2.rgb *= a2.rgb; Ground g; g.c = mix(a2.rgb, a.rgb * (0.55 + 0.45 * a2.rgb / max(textureLod(uMatColor, vec3(0.5, 0.5, k), 9.0).rgb * textureLod(uMatColor, vec3(0.5, 0.5, k), 9.0).rgb, 0.01)), close);
        g.h = mix(0.5, a.a, close) * 0.7 + a2.a * 0.3; g.n = (b.rg * 2.0 - 1.0) * close; g.r = b.b; g.ao = mix(1.0, b.a, close); return g;
      }
      void main() {
        vec2 xz = vPos.xz, uv = (xz + 0.5) / 257.0;
        vec4 g = texture(uGround, uv), paint = texture(uPaint, uv);       // g: worn path, forest, shade, river
        vec3 base = normalize(vNormal), side = abs(base);
        float steep = smoothstep(0.62, 0.45, base.y); vec2 wall = side.x > side.z ? vPos.zy : vPos.xy;
        vec4 big = texture(uNoise, xz * 0.0131), mid = mix(texture(uNoise, xz * 0.083), texture(uNoise, wall * 0.083), steep), fine = mix(texture(uNoise, xz * 0.47), texture(uNoise, wall * 0.47), steep);
        float dist = distance(uEye, vPos), close = 1.0 - smoothstep(45.0, 210.0, dist), above = vPos.y - uWater, slope = 1.0 - base.y;

        // How much of each material belongs here. 0 grass 1 forest 2 rock 3 sand 4 snow 5 earth 6 street
        float w[7]; float rocky = max(smoothstep(0.2, 0.36, slope + (mid.r - 0.5) * 0.24), smoothstep(12.0, 18.0, above + (big.r - 0.5) * 14.0)), beach = 1.0 - smoothstep(0.55, 1.2, above + (mid.r - 0.5) * 1.3), white = smoothstep(18.0, 22.0, above + (mid.r - 0.5) * 9.0) * (1.0 - smoothstep(0.34, 0.55, slope));
        float worn = smoothstep(0.16, 0.6, g.r + (fine.r - 0.5) * 0.35) * (1.0 - beach * 0.6), road = smoothstep(0.35, 0.6, texture(uRoad, uv).r + (fine.r - 0.5) * 0.16);
        vec4 cl = climateAt(xz); float cover = smoothstep(0.12, 0.6, cl.b + (mid.r - 0.5) * 0.4) * smoothstep(0.7, 0.35, slope) * (1.0 - worn * 0.6); white = max(white, cover * step(0.25, above));      // snow that fell and stayed
        float left = 1.0; w[6] = road * (1.0 - cover * 0.8); left -= road; w[4] = white * left; left -= w[4]; w[2] = rocky * left; left -= w[2]; w[5] = worn * left; left -= w[5]; w[3] = beach * left; left -= w[3];
        float bare = smoothstep(0.1, 0.24, slope + (mid.a - 0.5) * 0.14) * 0.55; w[5] += left * bare; left -= left * bare; { float arid = smoothstep(0.35, 0.65, cl.r + (big.a - 0.5) * 0.35 + (mid.r - 0.5) * 0.2); w[3] += left * arid; left -= left * arid; float parched = (1.0 - smoothstep(0.03, 0.2, cl.g)) * 0.5 * smoothstep(0.35, 0.6, mid.a); w[5] += left * parched; left -= left * parched; } w[1] = left * clamp(g.g * 1.15 + smoothstep(0.62, 0.8, big.a) * 0.3, 0.0, 1.0); w[0] = left - w[1];

        // The higher material wins where two meet: sand lies between stones, grass grows over the edge of a path.
        Ground m = Ground(vec3(0.0), 0.0, vec2(0.0), 0.0, 0.0), q[7]; float top = 0.0; vec3 n2 = vec3(0.0); vec2 dx = dFdx(xz), dy = dFdy(xz); vec3 px = dFdx(vPos), py = dFdy(vPos);
        const float SIZE[7] = float[7](0.55, 0.42, 0.13, 0.3, 0.2, 0.34, 0.5);
        for (int k = 0; k < 7; k++) { if (w[k] < 0.02) continue;
          if (k == 2) {                                                    // rock is seen from three sides, so cliffs are not smeared
            vec3 f = pow(side, vec3(5.0)); f /= f.x + f.y + f.z; Ground r = Ground(vec3(0.0), 0.0, vec2(0.0), 0.0, 0.0); vec3 rn = vec3(0.0); float s = SIZE[2];
            if (f.y > 0.05) { Ground t = read(2, xz * s, dx * s, dy * s, close); r.c += t.c * f.y; r.h += t.h * f.y; r.r += t.r * f.y; r.ao += t.ao * f.y; rn += vec3(t.n.x, 0.0, t.n.y) * f.y; }
            if (f.x > 0.05) { Ground t = read(2, vPos.zy * s, px.zy * s, py.zy * s, close); r.c += t.c * f.x; r.h += t.h * f.x; r.r += t.r * f.x; r.ao += t.ao * f.x; rn += vec3(0.0, t.n.y, t.n.x) * f.x; }
            if (f.z > 0.05) { Ground t = read(2, vPos.xy * s, px.xy * s, py.xy * s, close); r.c += t.c * f.z; r.h += t.h * f.z; r.r += t.r * f.z; r.ao += t.ao * f.z; rn += vec3(t.n.x, t.n.y, 0.0) * f.z; }
            float band = sin(vPos.y * 2.3 + big.r * 12.0 + mid.r * 3.0) * 0.5 + 0.5; r.c *= mix(vec3(0.72, 0.7, 0.7), vec3(1.12, 1.03, 0.92), band * 0.6 + mid.r * 0.4); q[2] = r; n2 = rn * 2.3;
          } else q[k] = read(k, xz * SIZE[k], dx * SIZE[k], dy * SIZE[k], close);
          top = max(top, w[k] * 1.4 + q[k].h);
        }
        float sum = 0.0; vec3 bump = vec3(0.0);
        for (int k = 0; k < 7; k++) { if (w[k] < 0.02) continue; float f = max(w[k] * 1.4 + q[k].h - top + 0.22, 0.0) * smoothstep(0.02, 0.12, w[k]); sum += f; m.c += q[k].c * f; m.r += q[k].r * f; m.ao += q[k].ao * f; m.h += q[k].h * f; bump += (k == 2 ? n2 : vec3(q[k].n.x, 0.0, q[k].n.y)) * f; }
        sum = max(sum, 0.001); vec3 c = m.c / sum; bump /= sum; float rough = m.r / sum, cavity = m.ao / sum;
        // Broad changes of colour across the land: lush hollows, dry rises.
        float green = (w[0] + w[1] * 0.5); c *= mix(vec3(1.0), mix(vec3(0.8, 1.0, 0.8), vec3(1.4, 1.24, 0.95), smoothstep(0.3, 0.75, big.r * 0.6 + mid.a * 0.4)), green) * (0.82 + 0.36 * mid.r);
        c *= mix(vec3(1.0), mix(vec3(1.0), vec3(2.1, 1.5, 0.95), (1.0 - smoothstep(0.08, 0.34, cl.g)) * 0.75), green); c *= mix(vec3(1.0), vec3(1.35, 1.08, 0.8), green * max(uSeason.x * 0.6, uSeason.y * 0.5));      // dry and autumn grass turns to straw
        if (paint.a > 0.01) { float f = smoothstep(0.3, 0.7, paint.a + (mid.r - 0.5) * 0.4) * (1.0 - road); c = mix(c, paint.rgb / paint.a * (0.45 + 1.1 * dot(c, vec3(0.4, 0.5, 0.1)) / (0.3 + dot(c, vec3(0.4, 0.5, 0.1))) * 1.6 + 0.35 * mid.r), f); }
        c *= mix(vec3(1.0), vec3(0.74, 0.6, 0.46), smoothstep(0.3, 0.6, cl.r) * w[3] * step(1.0, above)); c *= 1.0 - 0.34 * w[4];      // golden desert sand; snow that keeps its shape in the sun
        float damp = max(cl.a * (1.0 - white) * 0.75, max(smoothstep(0.08, 0.35, g.a), (1.0 - smoothstep(0.05, 0.5, above)) * step(-0.5, above))); c *= 1.0 - 0.5 * damp; rough = mix(rough, 0.32, damp * 0.8);

        // Meadows: drifts of flowers and clover, seen from above as tints; and pale stems where grass runs to seed.
        float pool = 0.0; if (uFilm > 0.5) { float bloom = smoothstep(0.62, 0.78, texture(uNoise, xz * 0.031 + 0.4).r) * smoothstep(0.5, 0.75, fine.g) * w[0] * (1.0 - max(uSeason.x, uSeason.y)) * smoothstep(0.1, 0.3, cl.g); c = mix(c, mix(vec3(0.34, 0.28, 0.06), vec3(0.3, 0.2, 0.32), step(0.5, texture(uNoise, xz * 0.009).g)), bloom * 0.4);
        // Rain gathers in the hollows of paths and streets.
        pool = smoothstep(0.1, 0.4, cl.a) * (w[5] + w[6] * 0.8 + w[3] * 0.1) * smoothstep(0.06, 0.02, slope) * smoothstep(0.53, 0.6, texture(uNoise, xz * 0.19 + 0.2).r + (0.5 - q[5].h) * 0.1) * step(0.2, above); }

        // Middle-sized lumps keep the land from looking like smooth plastic from further away.
        vec3 lump = (vec3(mid.g - 0.5, 0.0, mid.b - 0.5) + vec3(fine.g - 0.5, 0.0, fine.b - 0.5) * 0.6 * close) * mix(0.55, 2.0, rocky) * (1.0 - white * 0.7);
        vec3 n = normalize(base + (lump + bump * 1.15) * (1.0 - pool)); if (pool > 0.01) { n = normalize(n + vec3(texture(uNoise, xz * 0.8 + uTime * 0.05).g - 0.5, 0.0, texture(uNoise, xz * 0.8 - uTime * 0.05).b - 0.5) * 0.12 * pool); c *= 1.0 - 0.6 * pool; rough = mix(rough, 0.05, pool); cavity = mix(cavity, 1.0, pool); }
        if (above < 0.1) { vec2 u = xz * 0.21; float s1 = texture(uNoise, u + uTime * 0.021).r, s2 = texture(uNoise, u * 1.37 - uTime * 0.017).r; c *= 1.0 + 1.5 * pow(max(1.0 - abs(s1 - s2) * 1.6, 0.0), 9.0) * smoothstep(0.0, 0.6, -above) * exp(above * 0.35) * close; }    // light dancing on the sea bed
        c = lit(Surface(c, n, clamp(rough, 0.2, 1.0), g.b * cavity, 0.0, 0.0), vPos, base);

        float wet = smoothstep(0.4, 0.55, g.a + (fine.r - 0.5) * 0.12) * step(0.0, above);
        if (wet > 0.0) {                                                    // a stream running downhill
          vec2 down = base.xz / (length(base.xz) + 0.03);
          // Two short, overlapping movements, so the pattern flows for ever without being torn apart.
          float p1 = fract(uTime * 0.35), p2 = fract(uTime * 0.35 + 0.5), swap = abs(p1 * 2.0 - 1.0);
          vec4 f1 = mix(texture(uNoise, xz * 0.17 - down * p1 * 0.24), texture(uNoise, xz * 0.17 + 0.37 - down * p2 * 0.24), swap);
          vec4 f2 = mix(texture(uNoise, xz * 0.34 - down * p1 * 0.44), texture(uNoise, xz * 0.34 + 0.61 - down * p2 * 0.44), swap);
          vec3 wn = normalize(vec3((f1.g + f2.g - 1.0) * 0.2, 1.0, (f1.b + f2.b - 1.0) * 0.2)), v = normalize(uEye - vPos), r = reflect(-v, wn);
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(wn, v), 0.0), 5.0), s = sunlight(vPos, base);
          vec3 w2 = mix(c * vec3(0.16, 0.36, 0.34) + vec3(0.006, 0.03, 0.032) * (uAmbient + uSunColor * 0.45 * s), skyColor(vec3(r.x, abs(r.y), r.z)) * 0.8, fres);
          w2 += uSunColor * pow(max(dot(r, uSun), 0.0), 350.0) * 5.0 * s;
          w2 += (uAmbient + uSunColor * 0.5 * s) * smoothstep(0.72, 1.0, f2.r * 0.55 + f1.r * 0.25 + min(slope, 0.4) * 1.3) * 0.6;
          c = mix(c, w2, wet);
        }
        if (above < 0.0 && uFilm < 0.5) c *= mix(vec3(1.0), vec3(0.45, 0.75, 0.8), clamp(-above * 0.5, 0.0, 1.0));
        if (uGrid > 0.5) { vec2 k = abs(fract(xz / 8.0 + 0.5) - 0.5) * 8.0; if (min(k.x, k.y) < 0.09) c *= 0.5; }
        c = mix(c, uBrush.w > 1.5 ? vec3(1.9, 0.2, 0.12) : uBrush.w > 0.5 ? vec3(0.3, 1.7, 0.35) : vec3(1.6, 1.1, 0.25), ring(xz));
        oColor = vec4(finish(c, vPos), 1.0);
      }`],

    water: [`${HEAD}
      in vec2 aCorner; uniform mat4 uMatrix; uniform float uWater; out vec3 vPos;
      void main() { vPos = vec3(128.0 + aCorner.x * 1900.0, uWater, 128.0 + aCorner.y * 1900.0); gl_Position = uMatrix * vec4(vPos, 1.0); }`,
    `${HEAD}${HEIGHT}${LIGHT}${BEHIND}
      in vec3 vPos; out vec4 oColor; uniform float uSteps, uStorm;
      // Swell: long waves from the west, each a little different. Returns slope (xy) and height (z).
      vec3 swell(vec2 p, float strong) { vec3 o = vec3(0.0); vec2 d = vec2(0.94, 0.34); float k = 0.42, a = 0.075 * strong; for (int i = 0; i < 5; i++) { if (i > 2 && uFilm < 0.5) break; float w = sqrt(9.8 * k) * 0.62, f = dot(p, d) * k - uTime * w + float(i) * 1.7, s = sin(f), c = cos(f), peak = 1.0 + 0.55 * s; o.xy -= d * (k * a * c * peak * 1.5); o.z += a * s * peak; float t = 0.62 + float(i) * 0.43; d = vec2(d.x * cos(t) - d.y * sin(t), d.x * sin(t) + d.y * cos(t)); if (d.x < 0.0) d = -d; k *= 1.63; a *= 0.6; } return o; }
      // Rings of rain on the water.
      vec2 rings(vec2 p) { vec2 o = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 g = p * (1.7 + float(i) * 0.9) + float(i) * 7.3, c = floor(g); vec2 r = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)))) * 43758.5); vec2 d = fract(g) - 0.25 - r * 0.5; float l = length(d), t = fract(uTime * 1.1 + r.x * 9.0), w = l - t * 0.42; o += d / max(l, 0.02) * sin(w * 55.0) * exp(-w * w * 700.0) * (1.0 - t); } return o; }
      void main() {
        vec2 p = vPos.xz, at = gl_FragCoord.xy / uSize; float behind = 0.0;
        if (uFilm > 0.5) { behind = texture(uDepth, at).r; if (behind < gl_FragCoord.z) discard; }
float depth = 12.0, inside = smoothstep(0.0, 30.0, min(min(p.x, p.y), min(256.0 - p.x, 256.0 - p.y))); if (inside > 0.0) { float real = uWater - heightAt(p); inside = max(inside, 1.0 - smoothstep(0.5, 2.5, real)); depth = mix(12.0, real, inside); }      // the sea bed fades into the deep before the map ends
        float far = distance(uEye, vPos), calm = 1.0 / (1.0 + far * 0.0045), shore = smoothstep(0.0, 2.5, depth);
        // Swell, waves and ripples, each running its own way.
        vec2 warp = (texture(uNoise, p * 0.006).gb - 0.5) * 3.0; vec4 a = texture(uNoise, (p + warp) * 0.023 + uTime * vec2(0.010, 0.006)), b = texture(uNoise, p * 0.071 - uTime * vec2(0.012, 0.02)), c = texture(uNoise, p * 0.21 + uTime * vec2(-0.022, 0.033)), e = texture(uNoise, p * 0.63 + uTime * vec2(0.05, -0.04));
        vec2 slope = ((a.gb - 0.5) * 0.75 + (b.gb - 0.5) * 0.7 + (c.gb - 0.5) * 0.55 * calm + (e.gb - 0.5) * 0.35 * calm * calm) * (0.32 + 0.3 * shore) * (0.4 + 0.6 * calm);
        float wetness = climateAt(p).a, wind = 0.55 + 0.45 * smoothstep(0.35, 0.65, texture(uNoise, p * 0.0037 + uTime * vec2(0.004, 0.001)).r) + uStorm * 1.1; vec3 sw = swell(p + warp * 0.4, wind) * smoothstep(0.15, 2.4, depth) * (0.25 + 0.75 * calm); slope = slope * mix(0.75, 1.25, smoothstep(0.6, 1.2, wind)) + sw.xy; if (wetness > 0.06 && far < 70.0) slope += rings(p) * min(wetness * 2.5, 1.0) * 0.5 * (1.0 - far / 70.0);
        vec3 n = normalize(vec3(slope.x, 1.0, slope.y)), v = normalize(uEye - vPos), r = reflect(-v, n); r.y = abs(r.y) + 0.01; r = normalize(r);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0), s = sunlight(vPos, vec3(0.0, 1.0, 0.0)); fres = min(fres, 0.86);
        vec3 light = uAmbient * 0.8 + uSunColor * 0.4 * s * max(uSun.y, 0.12), deep = vec3(0.004, 0.042, 0.075), body; float alpha = 1.0;
        vec3 mirror = skyColor(r); mirror = mix(mirror, uSunColor * 0.3 + uAmbient * 0.6, clouds(p + r.xz / max(r.y, 0.1) * 260.0) * 0.5 * smoothstep(0.02, 0.2, r.y));
        if (uFilm > 0.5) {
          // Look through the surface: bent by the waves, and red light is swallowed first.
          vec2 bent = at + n.xz * 0.055 * min(depth, 1.5) / (1.0 + far * 0.02); float z = texture(uDepth, bent).r; if (z < gl_FragCoord.z) { bent = at; z = behind; }
          float path = z > 0.99999 ? 90.0 : min(max(far2(z) - far2(gl_FragCoord.z), 0.0), depth * 3.5 + 0.05);
          vec3 through = exp(-path * vec3(0.62, 0.15, 0.115)) * inside; body = texture(uScene, bent).rgb * through + (deep + vec3(0.012, 0.085, 0.085) * exp(-depth * 0.22)) * light * (1.0 - through) * 1.6;
          // Look along the mirrored ray for something in the picture.
          if (uSteps > 0.5 && far < 380.0) {
            float stride = max(0.35, far * 0.022), t = stride * (0.4 + dither()), last = 0.0; vec4 found = vec4(0.0);
            for (int k = 0; k < 40; k++) { if (float(k) >= uSteps) break; vec4 q = uMatrix * vec4(vPos + r * t, 1.0); vec3 u = q.xyz / q.w * 0.5 + 0.5; if (q.w < 0.0 || u.x < 0.0 || u.x > 1.0 || u.y > 1.0 || u.y < 0.0) break; float zs = texture(uDepth, u.xy).r;
              if (zs < u.z && zs < 0.99999) { float gap = q.w - far2(zs); if (gap < stride * 3.0 + t * 0.12) {
                float lo = last, hi = t; for (int j = 0; j < 5; j++) { float m = (lo + hi) * 0.5; vec4 q2 = uMatrix * vec4(vPos + r * m, 1.0); vec3 u2 = q2.xyz / q2.w * 0.5 + 0.5; if (texture(uDepth, u2.xy).r < u2.z) { hi = m; u = u2; } else lo = m; }
                vec2 edge = smoothstep(vec2(0.0), vec2(0.09), u.xy) * smoothstep(vec2(0.0), vec2(0.09), 1.0 - u.xy); found = vec4(min(texture(uScene, u.xy).rgb, vec3(6.0)), edge.x * edge.y); break; } }
              last = t; t += stride; stride *= 1.16; }
            mirror = mix(mirror, found.rgb, found.a);
          }
        } else { body = mix(vec3(0.03, 0.2, 0.2), vec3(0.005, 0.05, 0.1), 1.0 - exp(-max(depth, 0.0) * 0.38)) * light * 1.7; alpha = clamp(1.0 - exp(-max(depth, 0.0) * 0.75) + fres * 0.6 + 0.12, 0.0, 1.0); }
        body += vec3(0.01, 0.11, 0.09) * light * smoothstep(0.0, 0.12, sw.z) * (0.35 + 1.3 * pow(max(dot(-v, uSun), 0.0), 2.0)) * shore;                  // light shines through the crests
        vec3 color = mix(body, mirror, fres);
        float spread = mix(900.0, 160.0, smoothstep(20.0, 300.0, far)); color += uSunColor * pow(max(dot(r, uSun), 0.0), spread) * spread * 0.012 * s;
        // Foam rolls up the beach and breaks into lace.
        float wave = sin(depth * 4.2 - uTime * 1.2 + a.r * 9.0) * 0.5 + 0.5, lace = smoothstep(0.42, 0.62, c.r * 0.5 + e.r * 0.3 + b.r * 0.2);
        float foam = (1.0 - smoothstep(0.02, 0.22 + wave * 0.5, depth)) * mix(lace, 1.0, 0.25) + smoothstep(0.86, 1.0, wave) * (1.0 - smoothstep(0.3, 1.5, depth)) * lace * 0.8;
        float torn = smoothstep(0.44, 0.7, texture(uNoise, p * vec2(0.23, 0.5) - uTime * vec2(0.03, 0.01)).r * 0.6 + c.r * 0.4), cap = smoothstep(0.1, 0.19, sw.z + (b.r - 0.5) * 0.07) * smoothstep(0.85, 1.5, wind) * torn * smoothstep(1.2, 3.5, depth) * calm; foam = max(foam, cap * 0.8);                                        // whitecaps when the wind is up
        float roll = fract(depth * 0.55 + uTime * 0.09 + a.r * 0.8), surf = smoothstep(0.0, 0.05, roll) * exp(-roll * 9.0) * smoothstep(2.1, 0.7, depth) * smoothstep(0.1, 0.35, depth); foam = max(foam, surf * mix(0.35, 1.0, lace) * (0.6 + 0.4 * wind));       // breakers coming in
        color = mix(color, (uAmbient * 0.9 + uSunColor * 0.55 * s * max(uSun.y, 0.2)) * 0.8, clamp(foam, 0.0, 1.0) * 0.85); alpha = max(alpha, foam);
        float k = ring(p); color = mix(color, vec3(1.6, 1.1, 0.25), k); if (uFilm > 0.5) alpha = smoothstep(0.0, 0.05, depth + foam * 0.05);
        oColor = vec4(finish(color, vPos), max(alpha, k));
      }`],

    // Everything placed on the land: many copies of one shape, each with its own place and colour.
    thing: [`${HEAD}
      in vec3 aPos, aNormal, aColor; in vec2 aKind;
      in vec4 iPlace, iAnim, iTint;                                  // place + size; turn, phase, extra, pose; colour + stretch
      uniform mat4 uMatrix; uniform float uTime, uNight; ${COLORS}
      uniform vec4 uView; uniform vec3 uCenter;                      // where the camera is; w: 1 while drawing trees
      uniform sampler2D uNoise; uniform vec4 uJoints, uFace;    // knee, hip, elbow, shoulder; and where the eyes are
      out vec3 vPos, vNormal, vColor, vObj, vObjN; out float vGlow, vLeaf, vFur; out vec2 vUv, vTurn; flat out int vMat; flat out vec4 vPiece; flat out vec4 vFace; flat out vec3 vSkin; out vec3 vPart;
      void swing(inout vec3 p, inout vec3 n, float pivot, float a) {
        float s = sin(a), c = cos(a); p.y -= pivot;
        p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c); p.y += pivot;
      }
      void main() {
        vec3 p = aPos, n = aNormal; vPart = aPos; vPiece = iAnim.w == 11.0 ? vec4(iAnim.z, iAnim.y, 0.0, 0.0) : vec4(0.0); float kind = floor(aKind.x + 0.001), limb = aKind.y, pose = iAnim.w, beat = sin(uTime * 8.0 + iAnim.y);
        vMat = int((aKind.x - kind) * 100.0 + 0.5); vObj = p * iPlace.w; vObjN = n; if (iAnim.z >= 9000.0 && pose != 11.0) vObj = p; vUv = vec2(0.0);
        bool carry = pose == 17.0, person = uJoints.w > 0.0; if (carry) pose = 1.0; float feels = person && pose != 11.0 ? floor((iAnim.z >= 9000.0 ? iAnim.z - 9000.0 : iAnim.z) / 1024.0) : 0.0, low = feels == 2.0 || feels == 5.0 || feels == 7.0 ? 1.0 : 0.0, gait = feels == 1.0 ? 1.18 : feels == 3.0 ? 1.12 : low > 0.5 ? 0.74 : 1.0;
        if (person && uFace.w > 0.5 && kind == 6.0 && limb < 0.5) {             // eyebrows speak first
          float t = clamp((abs(p.x) / uFace.y - 0.013) / 0.041, 0.0, 1.0); p.y += uFace.z * (feels == 1.0 ? 0.0035 : feels == 2.0 ? mix(0.0075, -0.003, t) : feels == 3.0 ? mix(-0.0085, 0.003, t) : feels == 4.0 ? mix(0.011, 0.006, t) : feels == 5.0 ? mix(0.002, -0.003, t) : 0.0);
        }
        if (limb > 0.5 && kind != 9.0) {
          bool leg = limb < 2.5; float side = (limb == 1.0 || limb == 4.0) ? 1.0 : -1.0;
          if (limb >= 60.0) {                                         // a tail swings from its root
            float root = limb - 60.0, far = clamp(length(vec2(p.y - root, p.z + 0.6)), 0.0, 0.8), sway = sin(uTime * (pose == 1.0 ? 5.0 : 1.7) + iAnim.y) * 0.5 + 0.3 * sin(uTime * 0.63 + iAnim.y * 2.0); p.x += sway * far * far * 0.75;
          } else if (limb >= 50.0) {                                         // windmill sails: 50 + height of the axle
            float s = sin(uTime * 0.9), c = cos(uTime * 0.9), y = p.y - (limb - 50.0); p.xy = vec2(p.x * c - y * s, p.x * s + y * c + limb - 50.0); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c);
          } else if (limb >= 10.0) {                                         // animals: 10 and 20 are legs, 30 the head
            float part = floor(limb / 10.0), pivot = limb - part * 10.0;
            if (part < 2.5) {                                        // four legs, each a quarter step behind the last, bending at knee and hock
              if (pose == 1.0) { bool front = p.z > 0.0; float root = front ? 0.36 : -0.4, step4 = uTime * 8.0 + iAnim.y + (p.x > 0.0 ? 0.0 : 3.1416) + (front ? 1.3 : 0.0), lift = max(0.0, cos(step4)); p.z -= root;
                float knee = pivot * 0.42; if (p.y < pivot * 0.5) { float bend = lift * (front ? 1.15 : 0.75) * smoothstep(pivot * 0.5, pivot * 0.38, p.y), off = front ? 0.0 : -pivot * 0.09; p.z -= off; swing(p, n, knee, bend); p.z += off; }
                swing(p, n, pivot, -sin(step4) * 0.42 * smoothstep(pivot * 1.1, pivot * 0.8, p.y)); p.z += root; }
            } else { float w = part > 3.5 ? smoothstep(0.24, 0.6, p.z) : 1.0, a = pose == 5.0 ? (pivot > 0.85 ? 1.22 : 0.95) + 0.05 * sin(uTime * 2.6 + iAnim.y) : pose == 1.0 ? 0.06 * sin(uTime * 8.0 + iAnim.y) : 0.07 * sin(uTime * 0.9 + iAnim.y) * sin(uTime * 0.37 + iAnim.y);
              p.z -= 0.42; swing(p, n, pivot, a * w); p.z += 0.42; if (pose == 0.0 && part < 3.5) { float t = sin(uTime * 0.31 + iAnim.y * 1.7), look = smoothstep(0.35, 0.8, abs(t)) * sign(t) * 0.6 * smoothstep(0.42, 0.7, p.z); p.x += (p.z - 0.5) * look * 0.5; } }
          } else if (leg) {
            if (pose == 1.0) { if (p.y < uJoints.x + 0.012) swing(p, n, uJoints.x, max(0.0, -cos(uTime * 8.0 + iAnim.y) * side) * 0.95); swing(p, n, uJoints.y, beat * side * 0.62 * gait); }
            else if (pose == 16.0 || pose == 18.0) { if (p.y < uJoints.x + 0.012) swing(p, n, uJoints.x, pose == 16.0 ? 0.45 : 0.18); swing(p, n, uJoints.y, pose == 16.0 ? -0.28 - side * 0.2 : side * 0.22); }
            else if (pose == 9.0) { if (p.y < uJoints.x + 0.012) swing(p, n, uJoints.x, 0.7 + side * 0.4); swing(p, n, uJoints.y, sin(uTime * 8.0) * side * 0.7); }
            else if (pose == 7.0) { if (p.y < uJoints.x + 0.012) swing(p, n, uJoints.x, 1.35); swing(p, n, uJoints.y, -1.4 - side * 0.06); p.x *= 1.12; }
          } else {
            bool right = limb > 3.5; float bend = pose == 1.0 ? (carry ? -1.25 : -0.55 - (feels == 3.0 ? 0.4 : 0.0)) : pose == 16.0 ? -0.35 - 0.25 * beat : pose == 18.0 ? -0.55 - 0.35 * beat : pose == 2.0 ? -0.5 : pose == 4.0 && right ? -1.3 - beat * 0.15 : pose == 6.0 ? -1.45 : pose == 7.0 ? -0.95 : pose == 12.0 ? -0.35 - 0.3 * abs(beat) : pose == 13.0 ? -1.35 : -0.16;
            if (p.y < uJoints.z + 0.012) swing(p, n, uJoints.z, bend);
            swing(p, n, uJoints.w, pose == 1.0 ? -beat * side * 0.55 * gait * (carry ? 0.25 : 1.0) - (carry ? 0.12 : 0.0) : pose == 16.0 ? -1.25 + 0.3 * sin(uTime * 3.4 + iAnim.y + side) : pose == 18.0 ? -1.45 + 1.05 * sin(uTime * 5.0 + iAnim.y) : pose == 2.0 ? -1.3 + beat * 0.65 : pose == 4.0 && right ? -0.55 + 0.25 * sin(uTime * 3.1 + iAnim.y) : pose == 6.0 ? -0.35 : pose == 12.0 ? -2.55 + 0.4 * sin(uTime * 5.0 + iAnim.y + side) : pose == 13.0 ? -0.22 : pose == 9.0 ? -2.1 + sin(uTime * 9.0 + side) * 0.7 : pose == 7.0 ? -0.55 + 0.05 * sin(uTime * 1.3 + iAnim.y) : 0.04 * sin(uTime * 1.6 + iAnim.y));
          }
        }
        if (uJoints.w > 0.0 && limb < 9.0 && kind != 9.0 && (limb < 0.5 || limb > 2.5)) {                 // the upper body turns against the hips; the head looks around
          float up = smoothstep(uJoints.y, uJoints.w, p.y), a = pose == 1.0 ? beat * 0.13 * up : 0.0, head = smoothstep(uJoints.w + 0.03, uJoints.w + 0.16, p.y) * (limb < 0.5 ? 1.0 : 0.0);
          a += head * (pose == 1.0 ? -beat * 0.13 : pose == 3.0 ? 0.0 : sin(uTime * 0.43 + iAnim.y * 3.0) * smoothstep(0.1, 0.8, abs(sin(uTime * 0.17 + iAnim.y))) * 0.5);
          float s1 = sin(a), c1 = cos(a); p.xz = vec2(p.x * c1 + p.z * s1, p.z * c1 - p.x * s1); n.xz = vec2(n.x * c1 + n.z * s1, n.z * c1 - n.x * s1);
          float lean = pose == 16.0 ? 0.95 + 0.12 * sin(uTime * 1.7 + iAnim.y) : pose == 18.0 ? 0.24 - 0.2 * sin(uTime * 5.0 + iAnim.y) : low > 0.5 && (pose < 1.5 || pose == 4.0) ? (feels == 7.0 ? 0.24 : 0.13) : feels == 3.0 && pose == 1.0 ? 0.1 : 0.0;
          if (lean != 0.0) { float w0 = limb > 2.5 ? 1.0 : smoothstep(uJoints.y - 0.02, uJoints.y + 0.22, p.y); swing(p, n, uJoints.y, lean * w0); if (low > 0.5 && pose < 1.5 && limb < 0.5) p.z += head * 0.02; }
          if (pose == 1.0) p.z += up * 0.045; if (pose == 13.0) { p.z += up * 0.03 + head * 0.05; p.y -= head * 0.03; }              // head bowed
          if (pose == 12.0) { p.x += up * 0.05 * sin(uTime * 3.2 + iAnim.y); }
        }
        if (pose == 7.0) p.y -= uJoints.y - uJoints.x - 0.03;
        if (pose == 1.0) p.y += abs(cos(uTime * 8.0 + iAnim.y)) * 0.035 * gait;
        if (pose == 16.0) p.y -= 0.035;
        if (pose == 14.0 || pose == 15.0) {                             // swimming: a wave runs down the body, sideways for fish, up and down for whales
          float back = clamp(0.35 - p.z, 0.0, 1.0), wave = sin(uTime * 8.0 + iAnim.y + p.z * 5.5) * back * back * 0.2; if (pose == 14.0) p.x += wave; else p.y += wave * 0.75; swing(p, n, 0.0, (iAnim.z - 1000.0) * 0.01);
        }
        if (uJoints.w > 0.0 && pose == 0.0 && limb < 0.5 && kind != 3.0 && kind != 7.0) p.y += 0.006 * sin(uTime * 1.6 + iAnim.y) * step(0.9, p.y) * step(p.y, 2.2);
        if (pose == 3.0) { swing(p, n, 0.0, 1.5708); p.y += 0.16; }
        bool coat = iAnim.z >= 9000.0 && pose != 11.0; vFur = -1.0;
        if (coat) {                                                    // one thin layer of fur or hair: extra = 9000 + layer, stretch = how long it is
          vFur = fract(iAnim.z) * 1.02; bool hair = kind == 6.0; if (kind != 1.0 && !hair) vFur = -2.0; float len = iTint.w * vFur * (limb >= 10.0 && limb < 30.0 ? 0.35 : limb >= 30.0 && limb < 40.0 ? 0.45 : 1.0); p += n * len; p += vec3(0.0, hair ? -0.9 : -0.35, hair ? -0.1 : -0.75) * len * vFur * 0.8;
        }
        if (pose == 8.0) { if (iAnim.y > 0.0) p.z *= iAnim.y; p.y += p.z * iAnim.z; }                       // walls lean with the slope they stand on
        else if (pose > 8.5 && pose < 10.5) swing(p, n, pose == 9.0 ? (uJoints.w > 0.0 ? uJoints.y * 0.8 : 0.4) : 0.0, iAnim.y);      // thrown through the air, tumbling
        if (kind == 4.0) p.y *= iAnim.z;
        if (!coat) p.y *= iTint.w;
        if (kind == 9.0) { vUv = aColor.xy; float gust = texture(uNoise, iPlace.xz * 0.011 - uTime * 0.035).r; p.xz += (sin(uTime * 1.3 + iAnim.y) * 0.012 + (gust - 0.35) * 0.07) * p.y; p += n * sin(uTime * 3.1 + dot(p, vec3(9.0, 7.0, 8.0)) + iAnim.y) * 0.012 * (0.4 + gust * 1.6); }
        if (kind == 3.0) p.xz += sin(uTime * 1.4 + iAnim.y + p.y) * 0.022 * p.y;
        float s = sin(iAnim.x), c = cos(iAnim.x); vTurn = vec2(s, c);
        p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
        int look = pose == 11.0 ? 0 : max(0, (coat ? int(iAnim.z) - 9000 : int(iAnim.z + 0.5)) - 8);                     // skin, hair and trouser colours, packed by looks.js
        vPos = iPlace.xyz + p * iPlace.w; vNormal = n; vGlow = 0.0; vLeaf = kind == 3.0 ? 1.0 : 0.0; vColor = aColor;
        vFace = vec4(uFace.w > 0.5 && person ? uFace.xyz : vec3(0.0), feels + (pose == 4.0 ? 10.0 : pose == 3.0 ? 20.0 : 0.0) + fract(iTint.r * 37.0 + iTint.g * 91.0) * 0.99); vSkin = SKIN[look % 16];
        if (kind == 1.0 || kind == 3.0) vColor = aColor * iTint.rgb;
        else if (kind == 9.0) { vColor = iTint.rgb * aColor.z * 2.1; vLeaf = 2.0 + limb; }
        else if (kind == 2.0) { if (aColor.z >= 2.0) { vColor = aColor; vGlow = floor(fract(sin(dot(floor(iPlace.xz), vec2(12.9898, 78.233))) * 43758.5453) * 60.0) / 64.0; } else { vColor = mix(aColor, vec3(1.0, 0.55, 0.16), uNight); vGlow = uNight; } }
        else if (kind == 5.0) vColor = aColor * SKIN[look % 16];
        else if (kind == 6.0) vColor = aColor * HAIR[look / 16 % 16];
        else if (kind == 8.0) vColor = aColor * LEGS[look / 256 % 4];
        else if (kind == 7.0) { vColor = iTint.rgb; vGlow = 1.0; }
        if (coat) vLeaf = min(0.45, iTint.w * 8.0);
        gl_Position = vFur < -1.5 ? vec4(2.0, 2.0, 2.0, 1.0) : uMatrix * vec4(vPos, 1.0);
        if (uView.w > 0.5) {                                         // trees that would hide what we look at step aside
          vec2 path = uView.xz - uCenter.xz, off = iPlace.xz - uCenter.xz; float t = clamp(dot(off, path) / max(dot(path, path), 0.01), 0.0, 1.15);
          if (t > 0.04 && distance(off, path * t) < 1.5 + t * 1.6 && iPlace.y + iPlace.w * 2.7 > mix(uCenter.y + 0.3, uView.y, t) - 0.4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }
      }`,
    `${HEAD}${LIGHT}
      in vec3 vPos, vNormal, vColor, vObj, vObjN; in float vGlow, vLeaf, vFur; in vec2 vUv, vTurn; flat in int vMat; out vec4 oColor;
      uniform sampler2DArray uLeaves;
      flat in vec4 vPiece; flat in vec4 vFace; flat in vec3 vSkin; in vec3 vPart;
      uniform float uLate;
      // A window: frame, bars, shutters, curtains, and at night a light that somebody has or has not put out yet.
      vec3 pane(inout Surface s, float house) {
        vec2 q = vColor.xy; int style = int(vColor.z) - 2; float own = floor(fract(vColor.z) * 64.0 + 0.5) * 0.111 + floor(house * 64.0 + 0.5) * 0.214, r1 = fract(sin(own * 91.7) * 4375.5), r2 = fract(sin(own * 37.1) * 9137.3); vec2 lo = style == 0 ? vec2(0.27, 0.07) : vec2(0.17, 0.1), hi = style == 0 ? vec2(0.73, 0.95) : vec2(0.83, 0.92); vec2 t = (q - lo) / (hi - lo); vec3 wood = vec3(0.13, 0.072, 0.034), none = vec3(0.0); s.rough = 0.75;
        if (style == 1) { float arch = 1.0 - pow(abs(t.x - 0.5) * 2.0, 1.7) * 0.5, outer = 1.06 - pow(abs(q.x - 0.5) * 2.0, 1.7) * 0.55; if (q.y > outer) discard; if (t.y > arch || t.x < 0.0 || t.x > 1.0 || t.y < 0.0) { s.color = vec3(0.6, 0.45, 0.16); s.metal = 0.7; s.rough = 0.35; return none; } }
        else if (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) {
          if (style == 0) { vec2 b = min(q - vec2(lo.x - 0.055, 0.0), vec2(hi.x + 0.055, 1.0) - q); if (b.x > 0.0) { s.color = wood * (q.y < 0.07 ? 1.5 : 1.0); return none; }
            vec3 paint = house < 0.28 ? vec3(0.06, 0.13, 0.075) : house < 0.52 ? vec3(0.07, 0.12, 0.2) : house < 0.76 ? vec3(0.24, 0.06, 0.04) : vec3(0.2, 0.12, 0.05); float e = q.x < 0.5 ? q.x / (lo.x - 0.055) : (1.0 - q.x) / (1.0 - hi.x - 0.055); if (q.y < 0.05 || q.y > 0.97 || e < 0.04) discard; float rim = step(0.13, e) * step(e, 0.87) * step(0.11, q.y) * step(q.y, 0.9); s.color = paint * mix(1.25, 0.62 + 0.5 * step(0.35, fract(q.y * 11.0)), rim); s.ao *= mix(1.0, 0.85, rim); return none; }
          s.color = style == 2 ? vec3(0.55, 0.39, 0.11) : vec3(0.42, 0.38, 0.3) * (0.7 + 0.5 * fract(sin(floor(q.x * 5.0) * 7.0 + floor(q.y * 6.0) * 13.0 + own) * 437.0)); if (style == 2) { s.metal = 0.8; s.rough = 0.35; } return none;
        }
        vec2 bar = abs(t - vec2(0.5, 0.56)); if (style != 3 && (bar.x < (style == 0 ? 0.05 : 0.035) || bar.y < 0.035)) { s.color = style == 0 ? wood * 1.2 : vec3(0.4, 0.3, 0.12); return none; } if (style == 3 && abs(fract(t.x * 3.0) - 0.5) < 0.16) { s.color = vec3(0.05, 0.045, 0.04); return none; }
        float deep = smoothstep(0.0, 0.14, min(min(t.x, 1.0 - t.x), 1.0 - t.y)), cloth = r2 > 0.45 && style != 3 ? smoothstep(0.02, 0.0, min(t.x, 1.0 - t.x) - 0.1 - 0.17 * r1 * (0.4 + t.y)) : 0.0; vec3 stuff = mix(vec3(0.5, 0.46, 0.38), r1 > 0.5 ? vec3(0.4, 0.12, 0.09) : vec3(0.18, 0.25, 0.34), step(0.7, r2)) * (0.75 + 0.35 * sin(t.x * 60.0));
        s.color = mix(vec3(0.018, 0.026, 0.032), stuff * 0.4, cloth); s.rough = 0.08; s.ao = 0.55 + 0.45 * deep; s.n = normalize(s.n + vec3(r1 - 0.5, r2 - 0.5, 0.0) * 0.03);
        float lamp = step(fract(sin(own * 53.3) * 7919.7), uLate); vec3 warm = mix(vec3(1.0, 0.44, 0.13), vec3(1.0, 0.68, 0.34), r1); float centre = exp(-dot(t - vec2(0.3 + 0.4 * r2, 0.35), t - vec2(0.3 + 0.4 * r2, 0.35)) * 2.6); return warm * lamp * uNight * (0.55 + 1.25 * centre) * (1.0 - cloth * 0.55) * (0.45 + 0.55 * deep) * mix(1.7, 2.3, uFilm);
      }
      // Mouth, cheeks and eyelids are painted onto the head, so they stay sharp however close you come. vFace.w: feeling, +10 while talking, +20 asleep.
      void expression(inout vec3 color, inout float rough, bool eye) {
        float state = floor(vFace.w), own = fract(vFace.w); bool asleep = state > 19.5, talks = !asleep && state > 9.5; float feels = mod(state, 10.0); vec2 f = vec2(vPart.x / vFace.y, (vPart.y - vFace.x) / vFace.z);
        if (eye) { float blink = fract(uTime * (0.19 + own * 0.09) + own * 7.0); if (asleep || blink < 0.022 || (feels == 5.0 && f.y > 0.0) || (feels == 1.0 && f.y < -0.006)) { color = vSkin * 0.86; rough = 0.5; } return; }
        if (vPart.z < 0.035 || f.y < -0.13 || f.y > 0.05) return; float x = abs(f.x), wide = feels == 1.0 ? 0.0285 : feels == 3.0 ? 0.021 : feels == 4.0 ? 0.015 : 0.0235, u = clamp(x / wide, 0.0, 1.2), curl = feels == 1.0 ? 0.0105 : feels == 2.0 ? -0.0085 : feels == 3.0 ? -0.004 : feels == 5.0 ? -0.0035 : 0.002;
        float open = talks ? 0.006 * abs(sin(uTime * 9.0 + own * 9.0)) * (0.5 + 0.5 * sin(uTime * 2.3 + own * 5.0)) + 0.0008 : feels == 4.0 ? 0.0058 : feels == 1.0 ? 0.0030 : 0.0; float y = f.y + 0.0785 - curl * (u * u - 0.35), gap = open * sqrt(max(0.0, 1.0 - u * u)), edge = fwidth(f.y) + 0.0004, inside = (1.0 - smoothstep(gap, gap + edge + 0.0012, abs(y))) * (1.0 - smoothstep(wide * 0.93, wide * 1.04, x));
        float lips = (1.0 - smoothstep(0.0035 + gap, 0.0085 + gap, abs(y))) * (1.0 - smoothstep(wide * 0.8, wide * 1.05, x)); color = mix(color, color * vec3(1.02, 0.68, 0.66), lips * 0.55); color = mix(color, open > 0.002 && y > gap * 0.35 && feels == 1.0 ? vec3(0.6, 0.57, 0.5) : vec3(0.055, 0.016, 0.014), inside * 0.92);
        float cheek = exp(-pow((x - 0.043) / 0.017, 2.0) - pow((f.y + 0.045) / 0.017, 2.0)); color = mix(color, color * vec3(1.18, 0.74, 0.7), cheek * (feels == 1.0 ? 0.55 : feels == 3.0 ? 0.8 : feels == 5.0 ? 0.0 : 0.18));
        if (feels == 1.0) color *= 1.0 - 0.22 * exp(-pow((x - 0.036 - max(0.0, -f.y - 0.05) * 0.25) / 0.0022, 2.0)) * smoothstep(-0.085, -0.07, f.y) * smoothstep(-0.045, -0.058, f.y);      // laughter lines
        if (feels == 3.0) color *= 1.0 - 0.35 * exp(-pow((x - 0.0055) / 0.0016, 2.0)) * smoothstep(0.012, 0.018, f.y) * smoothstep(0.036, 0.03, f.y);                               // frown
        if (feels == 2.0) { float drop = fract(uTime * 0.22 + own); color = mix(color, vec3(0.75, 0.82, 0.9), 0.75 * exp(-pow((f.x - 0.034) / 0.0024, 2.0) - pow((f.y + 0.012 + drop * 0.075) / 0.005, 2.0))); rough = mix(rough, 0.15, exp(-pow((f.x - 0.034) / 0.003, 2.0)) * step(f.y, -0.01)); }
        if (feels == 5.0) color *= 1.0 - 0.3 * exp(-pow((x - 0.0325) / 0.013, 2.0) - pow((f.y + 0.017) / 0.006, 2.0));                                                             // rings under the eyes
        if (feels == 7.0) color *= 1.0 - 0.12 * smoothstep(0.55, 0.95, sin(f.y * 520.0 + sin(f.x * 90.0) * 1.2)) * smoothstep(0.018, 0.03, f.y);
      }
      // A damaged building: leave out the pieces that are gone, along a ragged edge.
      void missing() { if (vPiece.x < 0.5) return; vec3 q = vPart + (vec3(texture(uNoise, vPart.zy * 0.9).r, texture(uNoise, vPart.xz * 0.9 + 0.3).r, texture(uNoise, vPart.xy * 0.9 + 0.6).r) - 0.45) * 0.5; if (vPart.y < 0.04) return; int c = (q.x < -0.4 ? 0 : q.x > 0.4 ? 2 : 1) + (q.z < -0.4 ? 0 : q.z > 0.4 ? 6 : 3) + (q.y > vPiece.y ? 9 : 0); if ((int(vPiece.x + 0.5) >> c & 1) == 1) discard; }
      void main() {
        missing(); vec3 n = normalize(vNormal); if (vPiece.x > 0.5 && !gl_FrontFacing) n = -n; vec3 base = n; float dist = distance(uEye, vPos);
        Surface s = Surface(vColor, n, 0.85, 0.95, 0.0, 0.0); vec3 shine = vec3(0.0);
        if (vFur > -0.5) {                                       // strands: each tiny cell of skin grows one hair, some longer than others
          float longer = smoothstep(0.1, 0.4, vLeaf), far = smoothstep(2.0, 9.0, dist); vec3 q = vObj * vec3(230.0, 170.0, 150.0) / (1.0 + longer * 0.7), cell = floor(q); float own = fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453), wide = length(fract(q) - 0.5);
          if (own * 1.06 < vFur || wide > mix(0.88 - vFur * 0.4, 0.9, far)) discard;
          float lock = texture(uNoise, vObj.xy * 0.9 + vObj.z * 0.7).r, tuft = texture(uNoise, vObj.zy * 3.1 + vObj.x * 2.0).r; s.color = vColor * mix(mix(0.8, 0.58, longer), 1.13, vFur) * mix(0.88 + 0.24 * own, 1.0, far * 0.7) * (0.82 + 0.2 * lock + 0.16 * tuft * longer); s.rough = 0.55; s.ao = mix(mix(0.85, 0.55, longer), 1.0, vFur); s.through = 0.06 * vFur; s.n = normalize(n + (vec3(own, fract(own * 7.3), fract(own * 13.7)) - 0.5) * 0.3 * (1.0 - far * 0.8) + (vec3(tuft, lock, tuft) - 0.45) * 0.5 * longer);
        } else if (vLeaf > 1.5) {                                       // a spray of leaves, cut out of its picture
          vec4 t = texture(uLeaves, vec3(vUv, floor(vLeaf - 1.5))); if (t.a < mix(0.45, 0.2, smoothstep(15.0, 90.0, dist))) discard;
          vec4 cl = climateAt(vPos.xz); bool broad = vLeaf < 2.5; float own = texture(uNoise, vPos.xz * 0.021).r, cool = smoothstep(0.65, 0.35, cl.r);
          if (broad && t.a < mix(0.0, 1.35, uSeason.y * cool) * (0.55 + texture(uNoise, vUv * 1.3 + vPos.xz * 0.11).a)) discard;                      // bare in winter
          s.color = mix(vColor, vec3(1.0) * dot(vColor, vec3(0.5)) * mix(vec3(2.6, 1.45, 0.25), vec3(2.7, 0.6, 0.16), smoothstep(0.35, 0.65, own)), broad ? uSeason.x * cool * smoothstep(0.2, 0.5, own + 0.15) : 0.0) * t.rgb * t.rgb * 2.2; s.rough = 0.62; s.through = 0.42; s.ao = clamp(0.35 + dot(vColor, vec3(1.0)) / max(dot(vColor, vec3(1.0)) + 0.08, 0.1) * 0.6, 0.0, 1.0); s.n = normalize(n + (t.rgb - 0.45) * 0.5);
        } else if (vLeaf > 0.5) {                                // a crown far away: bright tips, dark gaps
          vec4 a = texture(uNoise, vPos.xy * 0.42 + vPos.z * 0.31), b = texture(uNoise, vPos.zy * 1.1 + vPos.x * 0.7);
          float close = 1.0 - smoothstep(60.0, 340.0, dist);
          s.n = normalize(n + vec3(a.g - 0.5, (b.g - 0.5) * 0.8, a.b - 0.5) * 2.4 * close); s.color = vColor * mix(0.8, 0.28 + 1.2 * smoothstep(0.25, 0.75, a.r * 0.45 + b.r * 0.55), close); s.through = 0.25;
        } else if (vMat > 0 && vMat != 14 && vMat != 15 && vMat != 18) {
          // The material is wrapped around the thing from the side it faces.
          vec3 o = vObjN, k = abs(o); vec2 uv; vec3 tu, tv; int m = vMat; float size = m == 12 ? 5.0 : m == 8 ? 0.62 : m == 10 ? 0.6 : m == 9 ? 0.7 : m == 7 ? 0.45 : m == 11 ? 0.9 : m == 2 ? 0.5 : 0.6;
          if (m == 10 || (k.y < 0.72 || (k.y < 0.9 && m == 8))) { if (k.x > k.z) { uv = vec2(vObj.z * sign(o.x), vObj.y); tu = vec3(0.0, 0.0, sign(o.x)); } else { uv = vec2(vObj.x, vObj.y); tu = vec3(1.0, 0.0, 0.0); } tv = vec3(0.0, 1.0, 0.0); if (m == 10) uv.y *= 1.35; }
          else { uv = vObj.xz; tu = vec3(1.0, 0.0, 0.0); tv = vec3(0.0, 0.0, 1.0); }
          if (m == 2) uv += vPos.xz * 0.37;
          vec4 a = texture(uMatColor, vec3(uv * size, m)), b = texture(uMatBump, vec3(uv * size, m)); a.rgb *= a.rgb; float near = 1.0 - smoothstep(30.0, 130.0, dist);
          vec3 bump = (tu * (b.r * 2.0 - 1.0) + tv * (b.g * 2.0 - 1.0)) * near; bump.xz = vec2(bump.x * vTurn.y + bump.z * vTurn.x, bump.z * vTurn.y - bump.x * vTurn.x);
          s.n = normalize(n + bump); s.color = m == 2 ? a.rgb * vColor : vColor * a.rgb * 2.05; s.rough = b.b; s.ao = mix(1.0, b.a, near) * 0.97;
          if (m != 12) { float streak = texture(uNoise, vec2(uv.x * 0.31, uv.y * 0.05) + 0.3).r, low = smoothstep(0.55, 0.0, vObj.y) * step(k.y, 0.7); s.color *= mix(1.0, 0.72, smoothstep(0.45, 0.75, streak) * 0.55) * (1.0 - 0.3 * low); }       // rain streaks, and dirt near the ground
        } else {
          float grain = texture(uNoise, vPos.xz * 0.6 + vPos.y * 0.7).a;
          if (vMat == 14) { s.metal = 1.0; s.rough = 0.34 + 0.2 * grain; s.color = min(vColor * 1.5, vec3(0.95)); }
          else if (vMat == 15) { s.rough = 0.07; s.color = vColor * 0.5; s.n = normalize(n + (vec3(texture(uNoise, vPos.xy * 0.35).gb, 0.5) - 0.5) * 0.05); }
          else if (vMat == 16) { s.rough = 0.12; }
          else if (vMat == 18) shine = pane(s, vGlow);
          else if (vMat == 17) {                                      // skin: pores, a little red in thin places, a soft shine
            vec4 pore = texture(uNoise, vObj.xy * 5.0 + vObj.z * 3.0), blot = texture(uNoise, vObj.xy * 0.9 + vObj.z); float close = 1.0 - smoothstep(4.0, 16.0, dist);
            s.color = vColor * (0.9 + 0.2 * blot.r) * mix(vec3(1.0), vec3(1.06, 0.95, 0.93), blot.a); s.rough = 0.44 + 0.16 * pore.r; s.through = 0.13; s.n = normalize(n + vec3(pore.g - 0.5, pore.b - 0.5, pore.a - 0.5) * 0.24 * close); s.ao = 0.97 - 0.12 * pore.r * close;
          }
          else { s.color = vColor * (0.74 + 0.52 * grain); s.rough = 0.82; }
        }
        if (vLeaf > 0.5 || (vMat > 0 && vMat < 14 && vMat != 12)) { float snow = climateAt(vPos.xz).b * smoothstep(0.15, 0.6, base.y + (texture(uNoise, vPos.xz * 0.9).r - 0.5) * 0.5); s.color = mix(s.color, vec3(0.56, 0.61, 0.69), snow * 0.86); s.rough = mix(s.rough, 0.6, snow); s.through *= 1.0 - snow; }
        else if (vMat == 0) s.rough = mix(s.rough, 0.45, climateAt(vPos.xz).a);
        if (vFace.x > 0.0 && dist < 26.0 && (vMat == 17 || vMat == 16)) expression(s.color, s.rough, vMat == 16);
        if (vPiece.x > 0.5 && !gl_FrontFacing) { s.color *= 0.5; s.ao *= 0.6; }                     // the inside of a broken house
        vec3 c = lit(s, vPos, base) + shine;
        oColor = vec4(finish(mix(c, vColor * mix(2.2, 2.7, uFilm), vMat == 18 ? 0.0 : vGlow), vPos), 1.0);
      }`],

    // Grass blades close to the camera. The chip works out where each one stands.
    grass: [`${HEAD}${HEIGHT}
      in vec3 aBlade; uniform mat4 uMatrix; uniform vec3 uCenter; uniform float uTime, uWater, uReach, uAcross;      // aBlade: side, height, which blade of the tuft
      uniform sampler2D uGround, uPaint, uRoad; uniform sampler2D uNoise, uClimate; uniform vec2 uSeason;
      out vec3 vPos, vColor, vNormal; out float vTip;
      void main() {
        int W = int(uAcross); float gap = uReach * 2.0 / uAcross;
        vec2 cell = floor(uCenter.xz / gap) + vec2(gl_InstanceID % W, gl_InstanceID / W) - floor(uAcross * 0.5);
        vec2 r = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
        vec2 p = (cell + r) * gap, uv = (p + 0.5) / 257.0;
        float h = heightAt(p), above = h - uWater; vec4 g = textureLod(uGround, uv, 0.0);
        float steep = abs(heightAt(p + vec2(0.7, 0.0)) - h) + abs(heightAt(p + vec2(0.0, 0.7)) - h);
        vec4 big = textureLod(uNoise, p * 0.0131, 0.0), mid = textureLod(uNoise, p * 0.083, 0.0);
        float size = smoothstep(1.1, 1.9, above) * (1.0 - smoothstep(11.0, 14.0, above)) * (1.0 - smoothstep(0.35, 0.6, steep))
          * (1.0 - smoothstep(0.12, 0.35, max(g.r, g.a))) * step(textureLod(uPaint, uv, 0.0).a, 0.3) * step(textureLod(uRoad, uv, 0.0).r, 0.2) * (1.0 - smoothstep(0.65, 1.0, distance(p, uCenter.xz) / uReach));
        size *= (0.5 + 0.7 * r.x) * mix(0.5, 1.25, smoothstep(0.35, 0.65, mid.r)) * smoothstep(0.2, 0.5, big.a + r.y * 0.4) * (1.0 - g.g * 0.45);
        vec4 cl = textureLod(uClimate, (p / 8.0 + 0.5) / 33.0, 0.0); size *= (1.0 - smoothstep(0.35, 0.6, cl.r + (big.a - 0.5) * 0.35)) * (1.0 - 0.85 * smoothstep(0.15, 0.6, cl.b)) * mix(0.55, 1.0, smoothstep(0.04, 0.3, cl.g));
        float id = aBlade.z + r.y * 9.0, a = r.x * 6.283 + aBlade.z * 2.1; vec2 lean = vec2(cos(a), sin(a)), side = vec2(-lean.y, lean.x); float y = aBlade.y, bend = 0.1 + 0.16 * fract(id * 1.7), tall = 0.24 + 0.14 * fract(id * 3.3);
        float gust = textureLod(uNoise, p * 0.017 - uTime * vec2(0.05, 0.03), 0.0).r, sway = (gust - 0.3) * (0.34 + cl.a * 0.5) + sin(uTime * 2.3 + p.x * 1.1 + p.y * 0.7 + id) * 0.03;
        vec3 q = vec3(p.x, h - 0.02, p.y); q.xz += lean * (0.05 * aBlade.z - 0.04) * size + side * aBlade.x * 0.02 * (1.0 - y * y) * (0.7 + size) + (lean * bend + vec2(0.8, 0.6) * sway) * y * y * size; q.y += tall * y * size * (1.0 - y * y * bend * 0.8);
        vPos = q; vTip = y; vNormal = normalize(vec3(lean.x * 0.35 + side.x * aBlade.x * 0.5, 1.0, lean.y * 0.35 + side.y * aBlade.x * 0.5));
        vec3 fresh = mix(vec3(0.07, 0.135, 0.024), vec3(0.13, 0.205, 0.042), fract(id * 5.1)), dry = vec3(0.21, 0.205, 0.08);
        vColor = mix(fresh, dry, smoothstep(0.55, 1.0, big.r * 0.55 + mid.a * 0.3 + fract(id * 2.3) * 0.3)) * mix(0.4, 0.98, y);
        vColor = mix(vColor, dry * mix(0.4, 1.0, y), clamp((1.0 - smoothstep(0.08, 0.34, cl.g)) * 0.85 + max(uSeason.x, uSeason.y) * 0.45, 0.0, 0.9));
        float drift = smoothstep(0.55, 0.72, textureLod(uNoise, p * 0.031 + 0.4, 0.0).r) * (1.0 - max(uSeason.x, uSeason.y)); if (r.y > 0.99 - drift * 0.13 && aBlade.z < 0.5 && y > 0.45) vColor = r.x > 0.6 ? vec3(0.75, 0.62, 0.1) : r.x > 0.3 ? vec3(0.72, 0.7, 0.66) : vec3(0.42, 0.24, 0.55);
        gl_Position = size < 0.08 ? vec4(2.0, 2.0, 2.0, 1.0) : uMatrix * vec4(q, 1.0);
      }`,
    `${HEAD}${LIGHT}
      in vec3 vPos, vColor, vNormal; in float vTip; out vec4 oColor;
      void main() { oColor = vec4(finish(lit(Surface(vColor, normalize(vNormal), 0.6, mix(0.45, 1.0, vTip), 0.0, 0.4 * vTip), vPos, vec3(0.0, 1.0, 0.0)), vPos), 1.0); }`],

    // Water that has left the sea or a cloud, and lava. Drawn over the land, as high as it stands there.
    flow: [`${HEAD}${HEIGHT}
      in vec2 aCorner; uniform mat4 uMatrix; uniform float uWater; uniform sampler2D uFlow; out vec3 vPos, vNormal; out vec4 vFlow; out float vSea;
      vec4 F(ivec2 c) { return texelFetch(uFlow, clamp(c, ivec2(0), ivec2(256)), 0); }
      float top(ivec2 c) { float h = H(c); vec4 f = F(c); return max(h + f.g, uWater) + f.r; }
      void main() {
        ivec2 c = ivec2(aCorner); vFlow = F(c); vSea = max(0.0, uWater - H(c)); float y = top(c), wet = vFlow.r + vFlow.g;
        if (wet < 0.015 && H(c) > uWater) { float low = y; for (int k = 0; k < 4; k++) { ivec2 q = c + ivec2(k == 0 ? 1 : k == 1 ? -1 : 0, k == 2 ? 1 : k == 3 ? -1 : 0); vec4 f = F(q); if (f.r + f.g > 0.03) low = min(low, top(q)); } y = min(y - 0.06, low); }     // the edge tucks into the ground
        vPos = vec3(aCorner.x, y, aCorner.y); vNormal = normalize(vec3(top(c - ivec2(1, 0)) - top(c + ivec2(1, 0)), 2.0, top(c - ivec2(0, 1)) - top(c + ivec2(0, 1)))); gl_Position = uMatrix * vec4(vPos, 1.0);
      }`,
    `${HEAD}${LIGHT}
      in vec3 vPos, vNormal; in vec4 vFlow; in float vSea; out vec4 oColor;
      void main() {
        vec2 p = vPos.xz; float a = fract(uTime * 0.4), b = fract(uTime * 0.4 + 0.5), swap = abs(a * 2.0 - 1.0); vec2 v = clamp(vFlow.ba, -4.0, 4.0) * 0.12;
        if (vFlow.g > 0.02) {                                         // lava: dark crust that drifts and cracks over a glowing stream
          vec2 creep = vNormal.xz * 0.05; vec4 n = mix(texture(uNoise, p * 0.11 - creep * a * 3.0), texture(uNoise, p * 0.11 + 0.37 - creep * b * 3.0), swap), m = texture(uNoise, p * 0.43 - creep * uTime);
          float hot = clamp(vFlow.a, 0.0, 1.0), crack = smoothstep(0.5, 0.2, abs(n.r - 0.5) * 2.4 + m.r * 0.35 + (1.0 - hot) * 0.55); vec3 rock = lit(Surface(vec3(0.035, 0.028, 0.026) * (0.6 + m.r), normalize(vNormal + vec3(n.g - 0.5, 0.0, n.b - 0.5) * 1.6), 0.75, 0.9, 0.0, 0.0), vPos, vNormal);
          vec3 glow = mix(vec3(0.9, 0.06, 0.005), vec3(3.2, 1.05, 0.12), crack * hot) * crack * (0.5 + 1.3 * hot); oColor = vec4(finish(rock + glow * mix(1.0, 2.2, uFilm), vPos), 1.0); return;
        }
        float deep = vFlow.r, still = step(length(vFlow.ba), 0.02); float sea = smoothstep(0.1, 1.2, vSea); if (abs(deep) < mix(0.02 + 0.07 * dither(), 0.22 + 0.5 * dither(), sea)) discard;
        vec4 f1 = mix(texture(uNoise, p * 0.19 - v * a), texture(uNoise, p * 0.19 + 0.37 - v * b), swap), f2 = mix(texture(uNoise, p * 0.47 - v * a * 1.7), texture(uNoise, p * 0.47 + 0.61 - v * b * 1.7), swap);
        vec3 n = normalize(vNormal + vec3(f1.g + f2.g - 1.0, 0.0, f1.b + f2.b - 1.0) * 0.32), e = normalize(uEye - vPos), r = reflect(-e, n); float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, e), 0.0), 5.0), sun = sunlight(vPos, vNormal), pace = length(vFlow.ba);
        vec3 mud = mix(vec3(0.1, 0.12, 0.085), vec3(0.012, 0.07, 0.075), smoothstep(0.15, 1.6, deep)), c; mud = mix(mud, mix(vec3(0.045, 0.24, 0.23), vec3(0.008, 0.075, 0.1), smoothstep(0.6, 5.0, vSea)), sea); c = mud * (uAmbient * 1.1 + uSunColor * 0.6 * sun); c = mix(c, skyColor(vec3(r.x, abs(r.y), r.z)) * 0.85, fres); c += uSunColor * pow(max(dot(r, uSun), 0.0), 220.0) * 4.0 * sun;
        float foam = smoothstep(0.84, 1.25, f2.r * 0.62 + f1.r * 0.38 + min(pace, 6.0) * 0.035 * smoothstep(0.35, 1.5, abs(deep)) + clamp(0.97 - vNormal.y, 0.0, 0.35) * 1.5); c = mix(c, vec3(0.62, 0.7, 0.7) * (uAmbient + uSunColor * 0.5 * sun), clamp(foam, 0.0, 0.7)); oColor = vec4(finish(c, vPos), 1.0);
      }`],

    // Smoke, fire, sparks and rain clouds.
    puff: [`${HEAD}
      in vec4 iPlace, iTint; in float iAdd; uniform mat4 uMatrix; uniform float uScale; out vec4 vTint; out float vAdd;
      void main() { gl_Position = uMatrix * vec4(iPlace.xyz, 1.0); gl_PointSize = min(iPlace.w * uScale / gl_Position.w, 220.0); vTint = iTint; vAdd = iAdd; }`,
    `${HEAD}${BEHIND}
      in vec4 vTint; in float vAdd; out vec4 oColor; uniform float uFilm, uNight, uExposure; uniform vec3 uAmbient, uSunColor;
      void main() {
        float a = vTint.a * smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)); vec3 c = vTint.rgb;
        if (uFilm > 0.5) { float z = texture(uDepth, gl_FragCoord.xy / uSize).r; if (z < gl_FragCoord.z) discard; a *= smoothstep(0.0, 0.7, far2(z) - far2(gl_FragCoord.z)); c = c * c * mix((uAmbient + uSunColor * 0.32), vec3(4.5), vAdd); }     // fades softly into walls and ground
        oColor = vec4(c * a, a * (1.0 - vAdd));
      }`],
  };
  const NOTHING = `${HEAD}\n void main() {}`;
  SHADERS.terrainShadow = [SHADERS.terrain[0], NOTHING];
  SHADERS.thingShadow = [SHADERS.thing[0], `${HEAD}
    in float vLeaf; in vec2 vUv; uniform sampler2DArray uLeaves; uniform sampler2D uNoise;
      flat in vec4 vPiece; in vec3 vPart;
      // A damaged building: leave out the pieces that are gone, along a ragged edge.
      void missing() { if (vPiece.x < 0.5) return; vec3 q = vPart + (vec3(texture(uNoise, vPart.zy * 0.9).r, texture(uNoise, vPart.xz * 0.9 + 0.3).r, texture(uNoise, vPart.xy * 0.9 + 0.6).r) - 0.45) * 0.5; if (vPart.y < 0.04) return; int c = (q.x < -0.4 ? 0 : q.x > 0.4 ? 2 : 1) + (q.z < -0.4 ? 0 : q.z > 0.4 ? 6 : 3) + (q.y > vPiece.y ? 9 : 0); if ((int(vPiece.x + 0.5) >> c & 1) == 1) discard; }
    void main() { missing(); if (vLeaf > 1.5 && texture(uLeaves, vec3(vUv, floor(vLeaf - 1.5))).a < 0.4) discard; }`];
  Sandbox.SHADERS = SHADERS;
})();
