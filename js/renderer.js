// Draws the world with WebGL 2. It reads the world but never changes it.
(() => {
  const clampAt = q => Math.max(0, Math.min(256, q));
  const S = Sandbox;
  // Colours used when a biome is painted by hand (0 = natural, worked out by the shader).
  const PAINTS = [null, [0.13, 0.22, 0.04], [0.06, 0.1, 0.025], [0.62, 0.4, 0.17], [0.56, 0.44, 0.255], [0.25, 0.235, 0.215], [0.84, 0.88, 0.94]];
  const BLOCK = 32;                      // the land is drawn in blocks, so hidden ones can be skipped
  const STRIDE = 12;                     // numbers per copy of a shape
  const ATTR = ['aPos', 'aNormal', 'aColor', 'aKind', 'iPlace', 'iAnim', 'iTint', 'iAdd'];
  const TINTS = { pine: [0.052, 0.088, 0.036], broad: [0.052, 0.112, 0.026], palm: [0.1, 0.165, 0.04] };

  // Which material is this part made of? Told from its colour and which way it faces (numbers: see textures.js).
  const BUILT = /^(house|home|yard|hall|school|market|tower|mill|workshop|chunk|harbour|castle|turret|ship|steamship|boat|rampart|bastion|gate|deck|well|center|banner|campfire|spring|lamp|sawmill|mine|smithy|granary|healer|tavern|shrine|library|bath|lighthouse|monument|weir)/;
  function materials(name, data) {
    const person = name.includes('|'), tree = /^(oak|spruce|palmTree)/.test(name), rock = /^boulder/.test(name); if (!person && !tree && !rock && !BUILT.test(name)) return data;
    const d = data.slice(), orc = /Orc/.test(name);
    for (let i = 0; i < d.length; i += 33) {
      const k = d[i + 9]; let m = 0;
      if (person) m = k === 1 || k === 8 ? 12 : k === 5 ? 17 : k === 0 && Math.abs(d[i + 8] - 0.51) < 0.003 || k === 0 && Math.abs(d[i + 6] - 0.045) < 0.0005 && Math.abs(d[i + 7] - 0.03) < 0.0005 ? 16 : k === 0 && d[i + 6] > d[i + 8] * 1.7 && d[i + 6] < 0.3 ? 13 : k === 0 && Math.abs(d[i + 6] - 0.5) < 0.001 && d[i + 8] < 0.12 ? 14 : 0; else if (k === 2) m = d[i + 8] >= 2 ? 18 : 15; else if (tree) m = k === 0 ? 11 : 0; else if (rock) m = 2;
      else if (k === 1) m = name === 'chunkRock' ? 2 : /^chunk/.test(name) ? 9 : /^(house|home)/.test(name) ? 7 : 12;
      else if (k === 0) {
        const c = [6, 7, 8].map(q => (d[i + q] + d[i + 11 + q] + d[i + 22 + q]) / 3), hi = Math.max(...c), lo = Math.min(...c), rich = (hi - lo) / hi, up = d[i + 4], y = Math.min(d[i + 1], d[i + 12], d[i + 23]);
        if (hi > 0.05) m = c[2] > c[0] * 1.8 && c[1] > c[0] * 1.8 && name.startsWith('school') ? 7 : c[1] > c[0] * 1.2 && name === 'houseDwarf' ? 0 : c[0] > 0.55 && c[2] < 0.15 ? 14 : c[2] > c[0] * 1.02 && hi < 0.32 && rich < 0.25 ? 14 : rich < 0.24 ? (hi > 0.46 ? 7 : 8) : up > 0.3 && up < 0.97 && y > 0.85 && (c[0] > c[1] * 1.8 || c[1] > c[0]) ? 10 : /^workshop/.test(name) && c[0] > c[1] * 2 ? 8 : hi > 0.4 ? 7 : orc && /^house/.test(name) && c[0] > 0.16 ? 13 : c[0] > c[1] && hi < 0.45 ? 9 : 0;
      }
      if (m) for (const q of [9, 20, 31]) d[i + q] += m / 100;
    }
    return d;
  }

  // Where the eyes are in this body, so a face can be drawn on it: height, half the distance, scale up and across. Zeros: no face here.
  function faceOf(d) { let y = 0, x = 0, c = 0; for (let i = 0; i < d.length; i += 11) if (Math.floor(d[i + 9]) === 0 && Math.abs(d[i + 6] - 0.55) < 0.002 && Math.abs(d[i + 8] - 0.51) < 0.002) { y += d[i + 1]; x += Math.abs(d[i]); c++; } if (!c) return [0, 0, 0, 0]; let b = 0, e = 0; for (let i = 0; i < d.length; i += 11) if (Math.floor(d[i + 9]) === 6 && d[i + 2] > 0.05) { b += d[i + 1]; e++; } y /= c; x /= c; const wide = x / 0.0325; return [y, wide, e ? S.clamp((b / e - y) / 0.0247, 0.6, 1.7) : wide, 1]; }

  class Renderer {
    constructor(canvas, world) {
      this.canvas = canvas; this.world = world;
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('This browser cannot show the 3D world (it needs WebGL 2).');
      this.quality = { ratio: 2, shadows: true, grass: true };
      this.programs = {};
      for (const name in S.SHADERS) this.programs[name] = this.compile(...S.SHADERS[name]);
      this.buildGround(); this.buildTextures(); this.buildMeshes(); this.lamps = new Float32Array(24);
      const fine = Math.min(screen.width, screen.height) > 700 ? 1024 : 512, m = S.paintMaterials(gl, fine, (a, b) => this.compile(a, b), this.quadVao); S.paintLeaves(gl, fine);
      gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.color); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.bumps);
      this.startFilm();
      this.placed = new WeakMap();       // where each person is drawn (they glide between steps)
    }

    compile(vertex, fragment) {
      const gl = this.gl, program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
      }
      ATTR.forEach((name, k) => gl.bindAttribLocation(program, k, name));
      gl.bindAttribLocation(program, 0, 'aCorner'); gl.bindAttribLocation(program, 0, 'aBlade');
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      const uniforms = {};
      for (let k = 0; k < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); k++) {
        const u = gl.getActiveUniform(program, k); uniforms[u.name] = [gl.getUniformLocation(program, u.name), u.type];
      }
      return { program, uniforms };
    }
    // Switch to a program and hand it the values it asks for.
    use(name, values, from = this.programs[name]) {
      const gl = this.gl, { program, uniforms } = from;
      gl.useProgram(program);
      for (const key in uniforms) {
        const v = values[key], [loc, type] = uniforms[key];
        if (v === undefined) continue;
        if (type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(loc, false, v);
        else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, v);
        else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
        else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
        else if (type === gl.FLOAT) gl.uniform1f(loc, v);
        else gl.uniform1i(loc, v);
      }
    }

    buildGround() {
      const gl = this.gl, n = this.world.n, size = this.world.size, corners = new Float32Array(n * n * 2), index = [];
      for (let i = 0; i < n * n; i++) { corners[i * 2] = i % n; corners[i * 2 + 1] = Math.floor(i / n); }
      this.blocks = [];
      for (let bz = 0; bz < size; bz += BLOCK) for (let bx = 0; bx < size; bx += BLOCK) {
        const start = index.length;
        for (let z = bz; z < bz + BLOCK; z++) for (let x = bx; x < bx + BLOCK; x++) { const i = z * n + x; index.push(i, i + n, i + 1, i + 1, i + n, i + n + 1); }
        this.blocks.push({ x: bx + BLOCK / 2, z: bz + BLOCK / 2, start, count: index.length - start });
      }
      const vao = (data, size2, elements) => {
        const v = gl.createVertexArray(); gl.bindVertexArray(v);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, size2, gl.FLOAT, false, 0, 0);
        if (elements) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(elements), gl.STATIC_DRAW); }
        gl.bindVertexArray(null); return v;
      };
      this.groundVao = vao(corners, 2, index);
      this.quadVao = vao([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1], 2);
const tuft = []; for (let b = 0; b < 3; b++) for (const [s, y] of [[-1, 0], [1, 0], [-1, 0.5], [1, 0], [1, 0.5], [-1, 0.5], [-1, 0.5], [1, 0.5], [0, 1]]) tuft.push(s, y, b); this.bladeVao = vao(tuft, 3);
    }

    buildTextures() {
      const gl = this.gl, n = this.world.n;
      const texture = (unit, filter, wrap) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
        return t;
      };
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      texture(0, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, n, n, 0, gl.RED, gl.FLOAT, null);
      texture(1, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texture(2, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texture(12, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, null); this.roadData = new Uint8Array(n * n);
      texture(13, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 33, 33, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); texture(14, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, n, 0, gl.RGBA, gl.FLOAT, null); this.flowData = new Float32Array(n * n * 4); this.climateData = new Uint8Array(33 * 33 * 4); this.air = { season: [0, 0], gloom: 0 };
      this.groundData = new Uint8Array(n * n * 4); this.paintData = new Uint8Array(n * n * 4); this.shade = new Float32Array(n * n).fill(1);

      // A seamless noise picture: bumps, their slopes, and fine grain.
      const T = 256, noise = new Uint8Array(T * T * 4), h = new Float32Array(T * T);
      const tiled = (x, y, cells, seed) => {
        const fx = x / T * cells, fy = y / T * cells, xi = Math.floor(fx), yi = Math.floor(fy), u = fx - xi, v = fy - yi, s = t => t * t * (3 - 2 * t), at = (a, b) => S.hash((xi + a) % cells, (yi + b) % cells, seed);
        return S.mix(S.mix(at(0, 0), at(1, 0), s(u)), S.mix(at(0, 1), at(1, 1), s(u)), s(v));
      };
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { let sum = 0, a = 0.5; for (let o = 0; o < 6; o++) { sum += a * tiled(x, y, 8 << o, 40 + o); a *= 0.5; } h[y * T + x] = sum; }
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const g = (a, b) => h[((y + b + T) % T) * T + (x + a + T) % T], i = (y * T + x) * 4;
        noise[i] = S.clamp((h[y * T + x] - 0.5) * 1.7 + 0.5, 0, 1) * 255;
        noise[i + 1] = S.clamp(0.5 + (g(-1, 0) - g(1, 0)) * 5, 0, 1) * 255; noise[i + 2] = S.clamp(0.5 + (g(0, -1) - g(0, 1)) * 5, 0, 1) * 255;
        noise[i + 3] = S.clamp((tiled(x, y, 32, 90) * 0.6 + tiled(x, y, 128, 91) * 0.4 - 0.5) * 1.5 + 0.5, 0, 1) * 255;
      }
      texture(3, gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, T, T, 0, gl.RGBA, gl.UNSIGNED_BYTE, noise); gl.generateMipmap(gl.TEXTURE_2D);

      const shadow = texture(4, gl.LINEAR, gl.CLAMP_TO_EDGE); this.shadowSize = 2048;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      this.shadowFrame = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    buildMeshes() {
      const gl = this.gl; this.meshes = {};
      this.mesh = name => {               // shapes go to the graphics chip the first time they are drawn
        if (this.meshes[name]) { this.meshes[name].used = this.frame; return this.meshes[name]; }
        if (name.includes('~')) this.forgetOld();
        const data = materials(name, S.getMesh(name)), vao = gl.createVertexArray(), buffer = gl.createBuffer(); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        [3, 3, 3, 2].reduce((at, size, k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, size, gl.FLOAT, false, 44, at * 4); return at + size; }, 0);
        for (let k = 4; k < 7; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribDivisor(k, 1); }
        return this.meshes[name] = { vao, buffer, corners: data.length / 11, face: name.includes('|') ? faceOf(data) : [0, 0, 0, 0], joints: name.includes('|') ? S.jointsOf(name.split('|')[1]) : [0, 0, 0, 0],            // only people have joints: without this check roofs turned like heads
          used: this.frame };
      };
      this.frame = 0;
      // Personal body shapes that nobody has needed for a while make room for new ones.
      this.forgetOld = () => {
        const own = Object.keys(this.meshes).filter(k => k.includes('~')); if (own.length < 140) return;
        for (const k of own) if (this.frame - this.meshes[k].used > 240) { gl.deleteVertexArray(this.meshes[k].vao); gl.deleteBuffer(this.meshes[k].buffer); delete this.meshes[k]; }
      };
      this.puffVao = gl.createVertexArray(); this.puffBuffer = gl.createBuffer(); gl.bindVertexArray(this.puffVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuffer);
      [[4, 4, 0], [6, 4, 16], [7, 1, 32]].forEach(([loc, size, at]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, at); });
      gl.bindVertexArray(null);
      this.groups = {};                  // named lists of copies: trees, things, movers
    }

    // --- keeping the graphics chip up to date -----------------------------------
    updateHeights() {
      const gl = this.gl, { heights, n } = this.world;
      gl.activeTexture(gl.TEXTURE0); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.FLOAT, heights);
      // Hollows get less light from the sky than ridges.
      const a = this.blurA ||= new Float32Array(n * n), b = this.blurB ||= new Float32Array(n * n), R = 3;
      for (let z = 0; z < n; z++) { let s = 0; const o = z * n; for (let x = -R; x <= R; x++) s += heights[o + Math.max(x, 0)]; for (let x = 0; x < n; x++) { a[o + x] = s; s += heights[o + Math.min(x + R + 1, n - 1)] - heights[o + Math.max(x - R, 0)]; } }
      for (let x = 0; x < n; x++) { let s = 0; for (let z = -R; z <= R; z++) s += a[Math.max(z, 0) * n + x]; for (let z = 0; z < n; z++) { b[z * n + x] = s / 49; s += a[Math.min(z + R + 1, n - 1) * n + x] - a[Math.max(z - R, 0) * n + x]; } }
      for (let i = 0; i < n * n; i++) this.shade[i] = S.clamp(1 + (heights[i] - b[i]) * 0.26, 0.42, 1.12);
    }
    updateGround(sim) {
      const gl = this.gl, w = this.world, n = w.n, g = this.groundData, p = this.paintData;
      for (let i = 0; i < n * n; i++) {
        const k = i * 4, c = PAINTS[w.paint[i]], burnt = sim.burn[i];
        const wood = w.trees[i] ? 255 : (w.trees[i - 1] || w.trees[i + 1] || w.trees[i - n] || w.trees[i + n]) ? 150 : 0;
        g[k] = Math.min(255, Math.max(sim.wear[i], sim.obj[i] > S.OBJ.BUSH ? 0.5 : 0) * 255);      // no grass under buildings
        g[k + 1] = wood; g[k + 2] = this.shade[i] * 226; g[k + 3] = w.river[i] ? 255 : 0;
        if (burnt > 0.05) { p[k] = 9; p[k + 1] = 8; p[k + 2] = 7; p[k + 3] = Math.min(1, burnt) * 235; }
        else if (c) { p[k] = c[0] * 255; p[k + 1] = c[1] * 255; p[k + 2] = c[2] * 255; p[k + 3] = 255; }
        else p[k] = p[k + 1] = p[k + 2] = p[k + 3] = 0;
        this.roadData[i] = sim.road[i] && burnt < 0.3 ? 255 : 0; if (sim.road[i]) g[k] = 40;       // paved streets
      }
      gl.activeTexture(gl.TEXTURE1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, g);
      gl.activeTexture(gl.TEXTURE12); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RED, gl.UNSIGNED_BYTE, this.roadData);
      gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, p);
    }
    store(name, lists) {                 // lists: [{ mesh, data, block? }]
      const gl = this.gl, group = this.groups[name] ||= { buffer: gl.createBuffer(), parts: [] };
      let total = 0; group.parts = [];
      for (const l of lists) if (l.data.length) { group.parts.push({ mesh: l.mesh, far: l.far, last: l.last, soon: l.soon, block: l.block, start: total, count: l.data.length / STRIDE }); total += l.data.length; }
      const all = new Float32Array(total); let at = 0;
      for (const l of lists) if (l.data.length) { all.set(l.data, at); at += l.data.length; }
      gl.bindBuffer(gl.ARRAY_BUFFER, group.buffer); gl.bufferData(gl.ARRAY_BUFFER, all, gl.DYNAMIC_DRAW);
    }
    taken(i) { const o = this.things; return !!o && (o.obj[i] > 0 || o.road[i] > 0 || o.wear[i] > 0.15); }
    updateTrees() {
      const w = this.world, lists = [], kinds = [null, 'pine', 'broad', 'palm'];
      this.blocks.forEach((b, block) => {
        const by = { pine: [], broad: [], palm: [] }, extra = { boulder0: [], boulder1: [], boulder2: [], fern: [] };
        const x0 = b.x - BLOCK / 2, z0 = b.z - BLOCK / 2;
        for (let z = z0; z < z0 + BLOCK; z++) for (let x = x0; x < x0 + BLOCK; x++) {
          const i = w.index(x, z), kind = kinds[w.trees[i]], odd = S.hash(x, z, 51);
          // Boulders on slopes and heights, a few along the shore, and ferns between the trees.
          if (!kind && !this.taken(i) && w.heights[i] > w.water - 0.6 && !w.river[i]) {
            const dx = w.heights[Math.min(i + 1, w.heights.length - 1)] - w.heights[i], up = w.heights[i] - w.water, rough = Math.abs(dx) > 0.55 || up > 12, chance = rough ? 0.05 : up < 1 ? 0.035 : 0.006;
            if (odd < chance) { const s = 0.35 + S.hash(x, z, 52) ** 3 * (rough ? 2 : 1.1), v = 0.8 + S.hash(x, z, 53) * 0.4, px = S.clamp(x + S.hash(x, z, 54) - 0.5, 0, w.size), pz = S.clamp(z + S.hash(x, z, 55) - 0.5, 0, w.size); extra['boulder' + Math.floor(S.hash(x, z, 56) * 3)].push(px, w.heightAt(px, pz) - 0.2 * s, pz, s, odd * 900, 0, 0, 0, v, v * 0.98, v * 0.94, 0.75 + S.hash(x, z, 57) * 0.6); }
          }
          if (kind && kind !== 'palm' && odd < 0.55 && w.heights[i] > w.water + 1) { const px = S.clamp(x + S.hash(x, z, 58) * 1.4 - 0.7, 0, w.size), pz = S.clamp(z + S.hash(x, z, 59) * 1.4 - 0.7, 0, w.size), v = 0.8 + odd; extra.fern.push(px, w.heightAt(px, pz), pz, 0.7 + odd * 0.8, odd * 40, odd * 90, 0, 0, 0.075 * v, 0.125 * v, 0.03 * v, 1); }
          if (!kind || w.heights[i] <= w.water) continue;
          const r = S.hash(x, z, 3), px = S.clamp(x + S.hash(x, z, 1) * 0.8 - 0.4, 0, w.size), pz = S.clamp(z + S.hash(x, z, 2) * 0.8 - 0.4, 0, w.size);
          const c = TINTS[kind], v = 0.7 + S.hash(x, z, 5) * 0.6, warm = S.hash(x, z, 6) ** 3 * 0.05;
          by[kind].push(px, w.heightAt(px, pz) - 0.08, pz, ((kind === 'pine' ? 0.95 : kind === 'palm' ? 0.9 : 0.72) + r * 0.6) * (this.things && this.things.sprout && this.things.sprout[i] ? 1 - this.things.sprout[i] / 200 * 0.78 : 1), r * 40, r * 90, 0, 0, c[0] * v + warm, c[1] * v, c[2] * v, 0.9 + S.hash(x, z, 8) * 0.3);
        }
        const full = { pine: ['spruce', 'spruceMid', 'pineFar'], broad: ['oak', 'oakMid', 'broadFar'], palm: ['palmTree', null, 'palm'] };
        for (const kind in by) lists.push({ mesh: full[kind][0], far: full[kind][1], last: full[kind][2], data: by[kind], block });
        for (const kind in extra) lists.push({ mesh: kind, last: kind === 'fern' ? 'nothing' : null, soon: kind === 'fern', data: extra[kind], block });
      });
      this.store('trees', lists);
    }
    updateThings(sim) {
      this.things = sim; const w = this.world, O = S.OBJ, by = {}, plants = this.blocks.map(() => ({ bush: [], berries: [], yards: {} })), across = w.size / BLOCK;
      this.chimneys = [];
      for (let i = 0; i < sim.obj.length; i++) {
        const type = sim.obj[i];
        if (!type || w.heights[i] <= w.water) continue;
        const home = type > O.BUSH && sim.villages[(sim.owner[i] || sim.nearestVillage(i % w.n, Math.floor(i / w.n)) + 1) - 1], race = home ? home.race : 'Human';
        const x = i % w.n, z = Math.floor(i / w.n), y = w.heights[i], r = S.hash(x, z, 9), spin = sim.spin[i] ? (sim.spin[i] - 1) * Math.PI / 4 || 0.0001 : 0;
        const hurt = sim.broken[i] && sim.pieced(i) ? sim.broken[i] : 0, put = (name, size, turn, extra, tint) => (by[name] ||= []).push(x, y, z, size, turn, hurt ? sim.formOf(i)[0] : r * 60, hurt || extra, hurt ? 11 : 0, ...tint, 1);
        if (type === O.BUSH) { const b = plants[Math.min(across - 1, Math.floor(z / BLOCK)) * across + Math.min(across - 1, Math.floor(x / BLOCK))]; by.bush = b.bush; by.berries = b.berries; put('bush', 0.8 + r * 0.4, r * 6, 0, [0.062, 0.115, 0.03]); if (sim.stock[i] >= 1) put('berries', 0.8 + r * 0.4, r * 6, 0, [1, 1, 1]); }
        else if (type === O.HOUSE) {
          const turn = sim.turnOf(i), v = 0.75 + S.hash(x, z, 11) * 0.35;
          const grade = sim.grade[i]; put(grade ? 'home' + grade + race : S.styleOf('house', race), race === 'Elf' && !grade ? 1.12 : 1.2, turn, 0, [v, v * 0.97, v * 0.9]);
          if (!hurt && home && !home.empty) { const b = plants[Math.min(across - 1, Math.floor(z / BLOCK)) * across + Math.min(across - 1, Math.floor(x / BLOCK))].yards, name = 'yard' + race + Math.floor(S.hash(x, z, 71) * 4); (b[name] ||= []).push(x, y, z, 1.12, turn, r * 60, 0.8, 0, 1, 1, 1, 1); }
          if (!(hurt >> 9) && grade < 2 && (race === 'Human' || race === 'Dwarf')) this.chimneys.push([x + 1.2 * (0.55 * Math.cos(turn) - 0.35 * Math.sin(turn)), y + 2.6, z + 1.2 * (-0.35 * Math.cos(turn) - 0.55 * Math.sin(turn)), r]);
        } else if (type === O.FARM) put(S.styleOf('farm', race), 1.05, spin || Math.round(r) * Math.PI / 2, 0.15 + Math.min(1, sim.stock[i] / 12) * 0.85, [1, 1, 1]);
        else if (type > O.SPRING) {                              // public buildings face the village square
          const what = S.CIVIC_NAME[type], dock = type === O.HARBOUR ? sim.waterBy(i, 6) : -1, turn = spin ? spin : dock >= 0 ? Math.atan2(dock % w.n - x, Math.floor(dock / w.n) - z) : home ? Math.atan2(home.x - x, home.z - z) : 0, c = (home ? home.color : [0.6, 0.5, 0.4]).map(q => q ** 1.8); if (dock >= 0) { const k = by['harbour' + race] ||= []; k.push(x, Math.max(y, w.water + 0.42), z, 1.1, turn, hurt ? 0.95 : 0, hurt, hurt ? 11 : 0, ...c, 1); } else put(what + race, 1.25, turn, 0, c);
          if (what === 'smithy') this.chimneys.push([x + 1.25 * (-0.62 * Math.cos(turn) - 0.72 * Math.sin(turn)), y + 2.7, z + 1.25 * (0.62 * Math.sin(turn) - 0.72 * Math.cos(turn)), r]); if (what === 'workshop') for (const s of [0, 0.5]) this.chimneys.push([x + 1.25 * (-0.72 * Math.cos(turn) - 0.62 * Math.sin(turn)), y + 4.7, z + 1.25 * (0.72 * Math.sin(turn) - 0.62 * Math.cos(turn)), r + s, 2]);
        }
        else put(type === O.WELL ? S.styleOf('well', race) : 'spring', 1, r * 6, 0, [1, 1, 1]);
      }
      // Walls join their neighbours; bridges line up with the way across.
      const line = new Map(); for (const v of sim.villages) if (v.fort && v.fort.at) v.fort.cells.forEach((i, q, all) => { const l = all.length, beside = j => Math.max(Math.abs(i % w.n - j % w.n), Math.abs(Math.floor(i / w.n) - Math.floor(j / w.n))) < 3; line.set(i, { at: v.fort.at[q], links: [...new Set([all[(q + l - 1) % l], all[(q + 1) % l]])].filter(j => j !== i && beside(j)) }); });
      // Towers stand at corners and at the ends, never close together: of all pieces nearby, only the one that turns the most gets one.
      const bend = i => { const l = line.get(i), all = v => v.links.filter(j => sim.wall[j]).map(spot); let L; if (l) L = all(l); else { L = []; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && sim.wall[i + a + b * w.n]) L.push(spot(i + a + b * w.n)); } if (L.length < 2) return 2; const [x, z] = spot(i); let low = 1; for (const p of L) for (const q of L) if (p !== q) low = Math.min(low, ((p[0] - x) * (q[0] - x) + (p[1] - z) * (q[1] - z)) / ((Math.hypot(p[0] - x, p[1] - z) * Math.hypot(q[0] - x, q[1] - z)) || 1)); return low > -0.93 ? 1 + low * 0.5 : 0; };
      const bends = new Map(), rank = i => { let q = bends.get(i); if (q === undefined) bends.set(i, q = bend(i) + S.hash(i % w.n, Math.floor(i / w.n), 31) * 0.3); return q; };
      const post = (i, reach) => { const mine = rank(i); for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const j = i + a + b * w.n; if (j !== i && a * a + b * b <= reach * reach && (sim.wall[j] === 2 && !w.river[j] ? a * a + b * b < 5 : sim.wall[j] === 1 && rank(j) > mine)) return false; } return true; };
      const smooth = (i, field = sim.bridge) => {
        // Only the pieces of the same arm count: the search stops where ways cross.
        const N = w.n, cx = i % N, cz = Math.floor(i / N), R = [1, N, -1, -N, N + 1, N - 1, -N + 1, -N - 1], many = j => { let q = 0; for (const d of R) if (field[j + d]) q++; return q > 2; }; let c = 0, mx = 0, mz = 0, xx = 0, zz = 0, xz = 0; const P = []; if (many(i)) return [cx, cz];
        const seen = new Set([i]); let edge = [i]; for (let step = 0; step <= 6 && edge.length; step++) { const next = []; for (const j of edge) { const a = j % N - cx, b = Math.floor(j / N) - cz; P.push([a, b]); mx += a; mz += b; c++; for (const d of R) if (field[j + d] && !seen.has(j + d) && !many(j + d)) { seen.add(j + d); next.push(j + d); } } edge = next; }
        mx /= c; mz /= c;
        for (const [a, b] of P) { xx += (a - mx) ** 2; zz += (b - mz) ** 2; xz += (a - mx) * (b - mz); } const t = Math.atan2(2 * xz, xx - zz) / 2, dx = Math.cos(t), dz = Math.sin(t), wide = P.reduce((q, [a, b]) => q + ((a - mx) * dz - (b - mz) * dx) ** 2, 0) / c; if (c < 3) return [cx, cz]; const keep = Math.max(0, Math.min(1, (1.6 - wide) / 1.1));                 // at a sharp bend, less
        const along = -mx * dx - mz * dz; return [cx + (mx + dx * along) * keep, cz + (mz + dz * along) * keep];
      };
      const spots = new Map(), spot = i => { const l = line.get(i); if (l) return l.at; let p = spots.get(i); if (!p) spots.set(i, p = smooth(i, sim.wall)); return p; }, stand = (name, x, y, z, size, turn, long, lean, tint, tall) => (by[name] ||= []).push(x, y, z, size, turn, long, lean, 8, ...tint, tall);
      const n = w.n, one = (name, i, turn, y, size = 1, tint = [1, 1, 1], tall = 1, lean = 0) => (by[name] ||= []).push(i % n, y, Math.floor(i / n), size, turn, 0, lean, lean ? 8 : 0, ...tint, tall), kindOf = i => { const k = sim.nearestVillage(i % n, Math.floor(i / n)); return k >= 0 ? sim.villages[k] : { race: 'Human', color: [0.6, 0.5, 0.4] }; };
      for (let i = n + 1; i < sim.wall.length - n - 1; i++) {
        if (sim.wall[i]) {
          const v = sim.owner[i] && !sim.obj[i] && sim.villages[sim.owner[i] - 1] || kindOf(i), t = sim.grade[i], R = t ? v.race : 'Orc', high = t === 2 ? 1.4 : t && v.race === 'Orc' ? 1.3 : 1, color = v.color.map(c => c ** 1.8), me = line.get(i), wet = sim.wall[i] === 2 && w.river[i];
          const links = me ? me.links.filter(j => sim.wall[j]) : [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].filter(([a, b], k) => sim.wall[i + a + b * n] && !line.has(i + a + b * n) && (k < 4 || (!sim.wall[i + a] && !sim.wall[i + b * n]))).map(([a, b]) => i + a + b * n);
          const [x, z] = spot(i), y = w.heightAt(x, z), to = links.map(j => { const [a, b] = spot(j); return { j, x: a - x, z: b - z, far: Math.hypot(a - x, b - z) || 1, y: w.heightAt(a, b) }; }), turned = to.length === 2 ? (to[0].x * to[1].x + to[0].z * to[1].z) / to[0].far / to[1].far > -0.93 : true;
          if (sim.wall[i] === 2 && !wet) { const l = to[0]; stand('gate' + R, x, y, z, 1, l ? Math.atan2(l.x, l.z) : 0, 0, 0, color, high); }
          else if (!wet && (to.length < 2 || post(i, t === 2 ? 5 : 3))) stand(t === 2 ? 'turret' + v.race : 'bastion' + R, x, y, z, 1, 0, 0, 0, t === 2 ? color : [1, 1, 1], t === 2 ? 1 : high);
          // A stretch of wall to each neighbour, exactly as long as the way there, following the slope. In a stream: bars that let the water through.
          for (const l of to) { const gate = j => sim.wall[j] === 2 && !w.river[j]; if (gate(i) || (!gate(l.j) && l.j < i)) continue; const long = gate(l.j) ? l.far - 0.45 : l.far; if (long < 0.1) continue; stand((wet || (sim.wall[l.j] === 2 && w.river[l.j]) ? 'weir' : 'rampart') + R, x, y, z, 1, Math.atan2(l.x, l.z), long, (l.y - y) / l.far / high, [1, 1, 1], high); }
        }
        // A bridge is one deck from shore to shore: every point is moved onto the line of its neighbours, and planks join one point to the next.
        if (sim.bridge[i]) {
          const from = smooth(i), sides = [1, n, -1, -n, n + 1, n - 1, -n + 1, -n - 1], links = sides.filter((d, q) => sim.bridge[i + d] && (q < 4 || !(sim.bridge[i + (d > 0 ? n : -n)] || sim.bridge[i + d - (d > 0 ? n : -n)])));
          // Where bridges cross there are no railings, and a round platform closes every bend.
          const open = i => { let c = 0; for (const d of sides) if (sim.bridge[i + d]) c++; return c > 2; }, bare = open(i);
          const plank = (x, z, y, clear) => { const dx = x - from[0], dz = z - from[1], l = Math.hypot(dx, dz); if (l > 0.05) stand(clear || bare ? 'deckOpen' : 'deck', (x + from[0]) / 2, (y + sim.floor(i)) / 2 + (i % 2) * 0.004, (z + from[1]) / 2, 1, Math.atan2(dx, dz), l + 0.04, (y - sim.floor(i)) / l, [1, 1, 1], 1); };
          const ways = links.map(d => { const p = smooth(i + d), l = Math.hypot(p[0] - from[0], p[1] - from[1]) || 1; return [(p[0] - from[0]) / l, (p[1] - from[1]) / l]; }); if (links.length > 2 || (links.length === 2 && ways[0][0] * ways[1][0] + ways[0][1] * ways[1][1] > -0.985)) stand('deckRound', from[0], sim.floor(i) - 0.006, from[1], 1, 0, 1, 0, [1, 1, 1], 1);
          for (const d of links) if (d > 0) { const to = smooth(i + d); plank(to[0], to[1], sim.floor(i + d), open(i + d)); }
          if (links.length < 2) { let best = null, low = 9; const back = links.length ? smooth(i + links[0]) : from; for (const d of sides) if (!sim.bridge[i + d] && w.heights[i + d] > w.water + 0.1) { const x = (i + d) % n, z = Math.floor((i + d) / n), turn = (x - from[0]) * (back[0] - from[0]) + (z - from[1]) * (back[1] - from[1]); if (turn < low) { low = turn; best = [x, z, w.heights[i + d]]; } } if (best) plank(best[0], best[1], Math.min(best[2], sim.floor(i) + 0.5)); else if (!links.length) stand('deck', from[0], sim.floor(i), from[1], 1, 0, 1, 0, [1, 1, 1], 1); }
        }
      }
      for (const v of sim.villages) if (!v.empty) { const x = v.x + 1.5, z = v.z + 0.9; (by.campfire ||= []).push(x, w.heightAt(x, z), z, 1, 0, 0, 0, 0, 1, 1, 1, 1); }
      for (const v of sim.villages) if (!v.empty) for (const [what, x, z, size, turn] of [['banner', v.x, v.z, 1.1, 0.4], ['center', v.x - 1.7, v.z - 1.2, 0.95, 0.5]]) (by[S.styleOf(what, v.race)] ||= []).push(x, w.heightAt(x, z), z, size, turn, 0, 0, 0, ...v.color.map(c => c ** 1.8), 1);
      for (const v of sim.villages) if (!v.empty) if (sim.has(v, 'electric')) for (let k = 0; k < 10; k++) { const a = k * 0.628 + 0.2, d = k % 2 ? 5.2 : 3.1, x = v.x + Math.cos(a) * d, z = v.z + Math.sin(a) * d, i = w.index(Math.round(x), Math.round(z)); if (sim.walkable(i) && !sim.solid(i)) (by.lamp ||= []).push(x, w.heightAt(x, z), z, 0.95, a, 0, 0, 0, 1, 1, 1, 1); }
      delete by.bush; delete by.berries;
      // Bushes are kept per block of land: hidden blocks are skipped, and far ones are drawn simply.
      this.store('things', [...Object.entries(by).map(([mesh, data]) => ({ mesh, data })), ...plants.flatMap((b, block) => [{ mesh: 'shrub', far: 'shrubMid', last: 'bushFar', data: b.bush, block }, { mesh: 'berries', last: 'nothing', soon: true, data: b.berries, block }, ...Object.entries(b.yards).map(([mesh, data]) => ({ mesh, last: 'nothing', soon: true, data, block }))])]);
    }
    // Weather and season for the graphics chip: small, so it can follow the clouds.
    updateClimate(sim, dt) {
      const gl = this.gl, d = this.climateData, w = this.world, c = this.camera ? this.camera.now.target : [128, 0, 128], y = sim.yearPart, on = sim.clime.seasons ? 1 : 0, A = this.air;
      if ((this.climateWait = (this.climateWait || 0) - dt) <= 0) {
        this.climateWait = 0.25; const byte = v => Math.round(S.clamp(v, 0, 1) * 255);
        for (let i = 0; i < 1089; i++) { d[i * 4] = byte((1 - S.smooth(0.13, 0.27, w.rainfall[i])) * S.smooth(11, 18, w.heat[i])); d[i * 4 + 1] = byte(sim.soil[i]); d[i * 4 + 2] = byte(sim.snow[i]); d[i * 4 + 3] = byte(sim.wetNow(i % 33 * 8, Math.floor(i / 33) * 8)); }
        gl.activeTexture(gl.TEXTURE13); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 33, 33, gl.RGBA, gl.UNSIGNED_BYTE, d);
        A.wet = Math.min(1, sim.wetNow(c[0], c[2]) * 1.9); A.snowing = sim.warmth(c[0], c[2]) < 1; A.white = S.sampleGrid(sim.snow, c[0], c[2]);
      }
      A.gloom += ((A.wet || 0) - A.gloom) * (1 - Math.exp(-dt * 1.5)); A.bow = Math.max(0, (A.bow || 0) + ((A.gloom > 0.08 && A.gloom < 0.45 && !A.snowing ? 1 : 0) - (A.bow || 0)) * dt * 0.35);
      A.season = [on * S.smooth(1.85, 2.5, y) * (1 - S.smooth(2.9, 3.4, y)), on * Math.max(S.smooth(2.75, 3.35, y), (1 - S.smooth(0, 0.5, y)) * 0.9)];
    }
    where(p) { return this.placed.get(p) || p; }
    updateMovers(sim, selected, dt, now, held, plan) {
      const camera = this.camera;
      const w = this.world, by = {}, marker = [], streak = [], rock = [], glide = 1 - Math.exp(-dt * 9);
      const put = (mesh, data) => (by[mesh] ||= []).push(...data), coats = {}, fur = (mesh, data) => (coats[mesh] ||= []).push(...data), furNear = this.quality.shadows ? 20 : 0;
      const c0 = camera ? camera.now.target : [0, 0, 0], near = camera ? camera.now.distance : 50, detail = this.quality.shadows ? 62 : 42;
      const follow = (o, far) => {                                 // slide smoothly towards the simulated place
        let q = this.placed.get(o);
        if (!q || Math.hypot(q.x - o.x, q.z - o.z) > far) this.placed.set(o, q = { x: o.x, z: o.z, turn: o.id });
        const dx = o.x - q.x, dz = o.z - q.z; q.moving = Math.hypot(dx, dz) > 0.05;
        const X = q.x, Z = q.z; q.x += dx * glide; q.z += dz * glide; if (q.moving && dt > 0) { const pace = Math.hypot(q.x - X, q.z - Z) / dt; q.pace = (q.pace || 0) + (pace - (q.pace || 0)) * 0.2; q.step = ((q.step || 0) + Math.min(15, q.pace * 3.6) * dt) % 6.2832; }                // legs move as fast as the ground passes under them
        // Step around walls, wells and springs instead of through them.
        const cx = Math.round(q.x), cz = Math.round(q.z);
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const type = sim.obj[(cz + b) * w.n + cx + a], r = type === S.OBJ.HOUSE ? 1.35 : type === S.OBJ.WELL ? 0.85 : type === S.OBJ.SPRING ? 0.95 : type > S.OBJ.SPRING ? 1.45 : 0; if (!r) continue; const ux = q.x - cx - a, uz = q.z - cz - b, l = Math.hypot(ux, uz); if (l < r) { q.x += l > 0.01 ? ux / l * (r - l) : r; q.z += l > 0.01 ? uz / l * (r - l) : 0; } }
        if (q.moving) { const want = Math.atan2(dx, dz); q.turn += Math.atan2(Math.sin(want - q.turn), Math.cos(want - q.turn)) * glide; }
        return q;
      };
      const SITS = { eat: 1, home: 1, visit: 1 }, HAIR = { hairShort: 0.022, hairLong: 0.014, hairBun: 0.014, beard: 0.02, beardLong: 0.034 }, HATS = ['helmet', 'straw', 'hood', 'crown'];
      const DEEDS = { gather: 16, tend: 16, plant: 16, farm: 16, care: 16, mine: 18, forge: 18, well: 18, fish: 6 }, CARRY = { trade: 1, visit: 1, gather: 1, leave: 1, settle: 1, tend: 1 }, BUSY = { weave: 6, confront: 4, teach: 4, chop: 2, tend: 2, serve: 2, saw: 2, forge: 2, mine: 2, gather: 2, plant: 2, house: 2, civic: 2, improve: 2, farm: 2, well: 2, train: 2, hunt: 2, raid: 2, talk: 4, trade: 4, study: 6, fight: 2, visit: 4, care: 2, wall: 2, sail: 0 }, GEAR = { fish: 'rod', leave: 'sack', chop: 'axe', saw: 'axe', forge: 'pick', wall: 'axe', house: 'axe', civic: 'axe', improve: 'pick', mine: 'pick', farm: 'pick', tend: 'pick', well: 'pick', gather: 'basket', trade: 'sack', hunt: 'spear', raid: 'spear', train: 'spear', march: 'spear', fight: 'spear', settle: 'sack', visit: 'basket' };
      // Ships first, so their crews can stand on deck.
      const wake = this.wakes = [], decks = new Map();
      for (const s of sim.ships) {
        const q = follow(s, 25), bob = Math.sin(now * 1.3 + s.id) * 0.035, size = s.small ? 0.95 : s.steam ? 0.95 : 0.85, v = sim.villages[s.from]; if (!q.set) { q.set = true; const e = s.points[Math.min(1, s.points.length - 1)]; q.turn = Math.atan2(e[0] - s.x, e[1] - s.z); }
        const y = w.water + 0.02 + bob; put(s.small ? 'boat' : s.steam ? 'steamship' : 'ship' + s.race, [q.x, y, q.z, size, q.turn, s.id, 0, 0, ...v.color.map(c => c ** 1.8), 1]);
        decks.set(s.id, { q, y: y + (s.small ? 0.06 : 0.18) * size, size, n: 0, small: s.small }); if (q.moving) wake.push([q.x, y, q.z, q.turn, s.steam ? 1.3 : s.small ? 0.5 : 1, s.steam]);
        if (s === selected) marker.push(q.x, y + 3.4 * size + Math.sin(now * 3) * 0.06, q.z, 0.5, now, 0, 0, 0, 1, 0.62, 0.08, 1);
      }
      sim.villages.forEach((v, k) => { const port = near < 200 && sim.crowd(k) && sim.portOf(k); if (port) { const a = Math.atan2(port.sea % w.n - port.x, Math.floor(port.sea / w.n) - port.z), x = port.x + Math.sin(a) * 3.4 + Math.cos(a) * 1.0, z = port.z + Math.cos(a) * 3.4 - Math.sin(a) * 1.0; if (w.heightAt(x, z) < w.water - 0.2) put('boat', [x, w.water + 0.02 + Math.sin(now * 1.1 + k) * 0.03, z, 0.85, a + 0.1 * Math.sin(now * 0.5 + k), k, 0, 0, ...v.color.map(c => c ** 1.8), 1]); } });
      for (const p of sim.people) {
        const q = follow(p, 12), t = p.task, still = t && !t.path.length && !q.moving, r = S.RACES[p.race], h = k => S.hash(p.id, k, 1);
        q.inside = still && t.what === 'sleep' && sim.obj[t.goal] === S.OBJ.HOUSE;
        if (q.inside && p !== selected) continue;                  // asleep in bed, out of sight
        if (p.fly) { const go = sim.between(); q.x = p.x + p.fly.x * go; q.z = p.z + p.fly.z * go; q.moving = false; }
        if (!q.moving && (p.fighting > sim.time || (still && t.what === 'fish')) && p.face !== undefined) q.turn = p.face;
        const pose = p.fly ? 9 : p.dazed ? 3 : q.moving && !p.aboard ? 1 : p.aboard ? 0 : still && t.what === 'sleep' ? 3 : still && t.what === 'attend' ? (t.other === 'wedding' ? 12 : 13) : still && DEEDS[t.what] ? DEEDS[t.what] : still && SITS[t.what] ? 7 : still && BUSY[t.what] || 0;
        const on = p.aboard && p.order && decks.get(p.order.ship); let footing = sim.floorAt(q.x, q.z);
        if (on) { const j = on.n++, side = (j % 2 ? 1 : -1) * (on.small ? 0.02 : 0.22), along = on.small ? 0.25 - j * 0.6 : 0.95 - Math.floor(j / 2) * 0.42 - (j % 2) * 0.16, a = on.q.turn; q.x = on.q.x + (Math.cos(a) * side + Math.sin(a) * along) * on.size; q.z = on.q.z + (Math.cos(a) * along - Math.sin(a) * side) * on.size; q.turn = a + (on.small ? 0 : side * 1.2); q.moving = false; footing = on.y; }
        const child = p.age < 13, high = S.RACES[p.race].size[1], size = 0.55 * (child ? (0.42 + p.age * 0.06) * high : 0.88 + Math.min(1, (p.age - 13) / 6) * 0.12) * (0.96 + h(9) * 0.08) * (1 + S.trait(p, 'height') * 0.2), tall = p.female && !child ? 0.95 : 1;
        const shape = S.shapeKey(p), look = S.lookOf(p), wear = (name, d) => put(name + '|' + shape, d);
        // Clothes: mostly natural dyes, with the village colour mixed in.
        const dye = [[0.17, 0.11, 0.06], [0.06, 0.085, 0.13], [0.085, 0.1, 0.045], [0.24, 0.215, 0.16], [0.13, 0.045, 0.035]][Math.floor(h(4) * 5)], v = sim.villages[p.village].color.map(k => k ** 2 * 0.42 + 0.015), cloth = look.cloth >= 0 ? S.PALETTE.cloth[look.cloth] : dye.map((k, j) => S.mix(k, v[j], 0.42) * (0.8 + h(5) * 0.4));
        const extra = S.packLook(look) + S.faceNow(sim, p) * 1024, walks = pose === 1, act = walks && t && CARRY[t.what] && GEAR[t.what] ? 17 : pose, beat = walks ? (((q.step || 0) + p.id - now % 3600 * 8) % 6.2832 + 6.2832) % 6.2832 : p.id * 1.7;
        const data = [q.x, (p.fly && p.fly.on !== undefined ? p.fly.on + p.fly.y + Math.max(-p.fly.y, p.fly.up * sim.between()) : footing) + (p === held ? 1.2 : 0), q.z, size, q.turn, p.fly ? p.fly.tum + p.fly.spin * sim.between() : beat, extra, act, ...cloth, tall];
        if (p === selected) marker.push(q.x, data[1] + size * (S.topOf(shape) * tall + 0.3) + Math.sin(now * 3) * 0.06, q.z, 0.4, now, 0, 0, 0, 1, 0.62, 0.08, 1);
        if (Math.hypot(q.x - c0[0], q.z - c0[2]) + near > detail) { wear('personFar', data); continue; }
        const nearby = Math.hypot(q.x - c0[0], q.z - c0[2]) + near < 20;
        p.leads = sim.villages[p.village].chief === p.id; const worn = S.outfit(p); worn.forEach((name, k) => wear(k || nearby ? name : name + 'Low', data));
        // Hair and beards made of strands, for the people closest to us.
        if (furNear && Math.hypot(q.x - c0[0], q.z - c0[2]) + near < 13) for (const name of worn) { const len = name.startsWith('hair') && worn.some(q => HATS.includes(q)) ? 0 : HAIR[name]; if (len) for (let k = 1, c = this.quality.film ? 7 : 4; k <= c; k++) fur(name + '|' + shape, [...data.slice(0, 6), 9000 + extra + k / (c + 1), pose, ...cloth, len]); }
        if (pose === 7) wear('stool', [...data.slice(0, 7), 0, ...data.slice(8)]);
        if (!child && pose !== 3) { if (t && t.what === 'study' && still) wear('book', data); else if (t && GEAR[t.what]) wear(GEAR[t.what], data); }
      }
      for (const a of sim.animals) {
        const q = follow(a, 14), s = sim.species(a.kind), grown = Math.min(1, 0.45 + a.age * 0.55), v = 0.82 + S.hash(a.id, 1, 2) * 0.36;
        if (near > 260) continue; if (a.fly) { const go = sim.between(); q.x = a.x + a.fly.x * go; q.z = a.z + a.fly.z * go; q.moving = false; }
        const data = [q.x, (a.fly && a.fly.on !== undefined ? a.fly.on + a.fly.y + Math.max(-a.fly.y, a.fly.up * sim.between()) : sim.floorAt(q.x, q.z)) + (a === held ? 1.2 : 0), q.z, s.size * grown, q.turn, a.fly ? a.fly.tum + a.fly.spin * sim.between() : a.id * 2.3, 0.2, a.fly ? 9 : q.moving ? 1 : a.state === 'graze' ? 5 : 0, s.color[0] * v, s.color[1] * v, s.color[2] * v, 1];
        put(Math.hypot(q.x - c0[0], q.z - c0[2]) + near > 30 ? s.shape + 'Far' : s.shape, data); if (furNear && Math.hypot(q.x - c0[0], q.z - c0[2]) + near < furNear) { const [len, count] = S.FUR[s.shape], c = Math.max(3, Math.round(count * (this.quality.film ? 1 : 0.6))); for (let k = 1; k <= c; k++) fur(s.shape, [...data.slice(0, 6), 9000 + k / (c + 1), data[7], ...data.slice(8, 11), len]); }
        if (s.shape === 'Deer' && !a.female && a.age > 1) put('antlers', data);
        if (a === selected) marker.push(q.x, data[1] + s.size * 1.9 + Math.sin(now * 3) * 0.06, q.z, 0.4, now, 0, 0, 0, 1, 0.62, 0.08, 1);
      }
      // Life in the water: every school is drawn as the animals it is made of.
      if (near < 150) for (const s of sim.fishes) {
        const q = follow(s, 14), f = S.FISH[s.kind], away = Math.hypot(q.x - c0[0], q.z - c0[2]) + near; if (away > 150) continue; const river = w.river[w.index(Math.round(q.x), Math.round(q.z))] && w.heightAt(q.x, q.z) > w.water, count = Math.min(Math.ceil(s.n), f.big ? 6 : away > 70 ? 6 : river ? 6 : 16), wide = f.big ? f.size * 1.1 : 0.32 + f.size * 1.9;
        for (let k = 0; k < count; k++) {
          const a = S.hash(s.id, k, 3) * 6.283, r = k ? wide * Math.sqrt(S.hash(s.id, k, 4)) * (1 + 0.25 * Math.sin(now * 0.5 + k)) * (river ? 0.55 : 1) : 0, x = q.x + Math.cos(a + now * 0.11) * r, z = q.z + Math.sin(a + now * 0.11) * r, bed = w.heightAt(x, z), deep = w.water - bed; if (!river && deep < 0.12) continue;
          const turn = q.turn + Math.sin(now * 0.7 + k * 2.1) * 0.22, size = f.size * (0.8 + S.hash(s.id, k, 5) * 0.35), leap = f.leaps && deep > 1 ? Math.max(0, Math.sin(now * 0.85 + k * 1.3 + s.id)) : 0, up = leap > 0.75 ? (leap - 0.75) * 4 : 0, breath = f.spouts ? Math.max(0, Math.sin(now * 0.22 + k * 2 + s.id)) : 0, jump = s.kind === 'Salmon' && river && s.run > sim.time ? Math.max(0, Math.sin(now * 2.2 + k * 2.4) - 0.8) * 5 : 0;
          const y = f.floats ? (river ? bed + 0.05 : w.water - 0.015 * size) + Math.sin(now * 1.7 + k) * 0.01 : river ? bed + 0.035 + jump * 0.35 : Math.max(bed + size * 0.13, w.water - f.deep * (0.6 + S.hash(s.id, k, 6) * 0.6) * (1 - breath * 0.72)) + up * size * 0.75;
          const v = 0.8 + S.hash(s.id, k, 7) * 0.4, pitch = up > 0 ? -Math.cos(now * 0.85 + k * 1.3 + s.id) * 0.95 : jump > 0 ? -0.5 : 0, lit = f.floats ? 0.62 : f.big ? 0.4 : 0.55; put(!f.big && !f.floats && away > 34 ? 'fishFar' : f.shape, [x, y, z, size, turn, now % 3600 * -8 + (now * (q.moving ? 9 : 5) + k * 1.9) % 6.2832 + (now % 3600) * 8, 1000 + pitch * 100, f.shape === 'dolphin' || f.shape === 'whale' ? 15 : f.floats || f.shape === 'turtle' ? 0 : 14, f.color[0] * v * lit, f.color[1] * v * lit, f.color[2] * v * lit, 1]);
          if (breath > 0.96 && near < 120) for (let j = 0; j < 9; j++) { const t = (now * 0.8 + j / 9) % 1; streak.push(x + Math.sin(turn) * size * 0.3 + (S.hash(j, 1, 4) - 0.5) * t * 0.6, w.water + 0.1 + t * 1.5, z + Math.cos(turn) * size * 0.3 + (S.hash(j, 2, 4) - 0.5) * t * 0.6, 0.03 + t * 0.035, 0, 0, 0, 0, 0.42, 0.5, 0.56, 2.5); }
          if (k === 0 && s === selected) marker.push(x, Math.max(y, w.water) + 0.7 + size * 0.4 + Math.sin(now * 3) * 0.06, z, 0.4, now, 0, 0, 0, 1, 0.62, 0.08, 1);
        }
      }
      if (plan && plan.race) {                                       // the preview of a building
        const v = sim.villages[sim.nearestVillage(plan.x, plan.z)], i = w.index(plan.x, plan.z), dock = plan.what === 'harbour' ? sim.waterBy(i, 6) : -1, turn = plan.spin ? (plan.spin - 1) * Math.PI / 4 : dock >= 0 ? Math.atan2(dock % w.n - plan.x, Math.floor(dock / w.n) - plan.z) : S.CIVIC[plan.what] && v ? Math.atan2(v.x - plan.x, v.z - plan.z) : Math.round(S.hash(plan.x, plan.z, 9) * 4) * Math.PI / 2 + (plan.what === 'house' ? (S.hash(plan.x, plan.z, 4) - 0.5) * 0.4 : 0); plan.turn = turn;
        if (!(plan.from === i && !plan.why)) put(S.PLAN_MESH(sim, plan, plan.race), [plan.x, Math.max(w.heights[i], w.water + (dock >= 0 ? 0.42 : 0)) + 0.12 + 0.06 * Math.sin(now * 3), plan.z, plan.what === 'well' ? 1 : plan.what === 'farm' ? 1.05 : plan.what === 'harbour' ? 1.1 : S.CIVIC[plan.what] ? 1.25 : 1.2, turn, 0, plan.what === 'farm' ? 0.6 : 0, 0, ...(S.CIVIC[plan.what] && v ? v.color.map(c => c ** 1.8) : [0.95, 0.92, 0.85]), 1]);
      }
      // Everything loose: rubble, planks, trees, boulders, glowing rocks. It shrinks away once it has lain still for a while.
      const ahead = sim.between();
      for (const b of sim.bodies) { const k = Math.min(1, b.life / 1.2), go = b.rest > 0 ? 0 : ahead; put(b.tree && near > 90 ? { spruceMid: 'pineFar', oakMid: 'broadFar', palmTree: 'palm' }[b.name] : b.name, [b.x + b.vx * go, b.y + b.vy * go - (b.tree ? 0.15 : b.heavy ? 0 : b.r * 0.4), b.z + b.vz * go, b.size * k, b.turn, b.tum + b.spin * go, 0, 10, ...b.tint, 1]); }
      const beam = (x, y, z, wide, tall, r, g, b) => streak.push(x, y, z, wide, 0, 0, 0, 0, r, g, b, tall / wide);
      for (const s of sim.strikes) {
        const y = w.heightAt(s.x, s.z), k0 = Math.floor(now * 20);
        for (let k = 0; k < 30; k++) beam(s.x + (S.hash(k, k0, 1) - 0.5) * (0.4 + k * 0.05), y + k * 1.4, s.z + (S.hash(k, k0, 2) - 0.5) * (0.4 + k * 0.05), 0.13, 1.5, 2, 2.2, 3);
      }
      for (const r of sim.rains) for (let k = 0; k < 220; k++) {
        const a = S.hash(k, 1, 5) * 6.283, d = Math.sqrt(S.hash(k, 2, 5)) * r.radius, fall = (now * 1.3 + S.hash(k, 3, 5)) % 1, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d;
        beam(x, S.mix(18, 0, fall) + Math.max(w.water, w.heightAt(x, z)), z, 0.022, 0.9, 0.2, 0.26, 0.34);
      }
      // Rain and snow fall around the place you look at.
      const g = this.air.gloom; if (g > 0.06 && near < 130) {
        const reach = S.clamp(near * 0.9, 9, 70), count = Math.round((this.quality.film ? 420 : 200) * Math.min(1, g * 1.6)), high = Math.min(26, 6 + near * 0.5), snow = this.air.snowing, size = S.clamp(near / 30, 0.5, 2.2);
        for (let k = 0; k < count; k++) {
          const cell = reach * 2, sx = S.hash(k, 1, 31) * cell, sz = S.hash(k, 2, 31) * cell, x = c0[0] - reach + ((sx - c0[0]) % cell + cell) % cell, z = c0[2] - reach + ((sz - c0[2]) % cell + cell) % cell, fall = (now * (snow ? 0.16 : 1.5) * (0.8 + S.hash(k, 3, 31) * 0.4) * 12 / high + S.hash(k, 4, 31)) % 1, y = Math.max(w.water, w.heightAt(x, z)) + high * (1 - fall);
          if (snow) { const s = Math.sin(now * 1.1 + k) * 0.5; beam(x + s, y, z + s * 0.6, 0.035 * size, 0.035 * size, 1.1, 1.15, 1.25); } else beam(x - fall * 0.8, y, z, 0.011 * size, 0.55 * size, 0.42, 0.5, 0.62);
        }
      }
      for (const m of sim.meteors) { const k = m.t / 1.6; rock.push(m.x + k * 45, w.heightAt(m.x, m.z) + k * 70, m.z - k * 22, 1.4, now * 5, 0, 0, 0, 1, 1, 1, 1); }
      // The fires and lamps nearest to what we look at throw real light at night.
      const fires = []; for (const v of sim.villages) if (!v.empty) { fires.push([v.x + 1.5, v.z + 0.9, 0.9, 1.25]); if (sim.has(v, 'electric')) for (let k = 0; k < 10; k += 2) { const a = k * 0.628 + 0.2; fires.push([v.x + Math.cos(a) * 3.1, v.z + Math.sin(a) * 3.1, 1.5, 0.95]); } }
      fires.sort((a, b) => Math.hypot(a[0] - c0[0], a[1] - c0[2]) - Math.hypot(b[0] - c0[0], b[1] - c0[2])); this.lamps.fill(0); fires.slice(0, 6).forEach(([x, z, up, s], k) => this.lamps.set([x, w.heightAt(x, z) + up, z, s * (0.92 + 0.08 * Math.sin(now * 9 + k * 5) * Math.sin(now * 13.7))], k * 4));
      this.store('movers', [...Object.entries(by).map(([mesh, data]) => ({ mesh, data })), { mesh: 'marker', data: marker }, { mesh: 'streak', data: streak }, { mesh: 'rock', data: rock }]); this.store('fur', Object.entries(coats).map(([mesh, data]) => ({ mesh, data })));
      this.updatePuffs(sim, now);
    }
    // Smoke and flames follow fixed paths over time, so nothing has to be remembered.
    updatePuffs(sim, now) {
      const w = this.world, out = [], add = (x, y, z, size, r, g, b, a, glow) => out.push(x, y, z, size, r, g, b, a, glow);
      const flame = (x, y, z, size, seed) => {
        for (let k = 0; k < 6; k++) {
          const t = (now * 0.9 + S.hash(seed, k, 1)) % 1, sway = (S.hash(seed, k, 2) - 0.5) * size;
          if (k < 4) add(x + sway * (1 - t * 0.5), y + t * size * 1.5, z + (S.hash(seed, k, 3) - 0.5) * size, size * 1.1 * (1 - t * 0.7), 1, 0.55 - t * 0.35, 0.1, 0.75 * (1 - t), 0.85);
          else add(x + sway + t * 0.8, y + size + t * size * 4, z, size * (0.7 + t * 1.6), 0.1, 0.095, 0.09, 0.4 * (1 - t), 0);
        }
      };
      const n = this.camera ? this.camera.now : { target: [0, 0, 0], distance: 50 };
      for (const [x, y, z, r, big = 1] of this.chimneys || []) if (Math.hypot(x - n.target[0], z - n.target[2]) < 120 && n.distance < 160) for (let k = 0; k < 4; k++) {
        const t = (now * 0.16 + k / 4 + r) % 1; add(x + t * t * 1.4, y + t * 2.6, z + t * 0.5, (0.25 + t * 0.9) * big, 0.55 / big, 0.55 / big, 0.57 / big, 0.28 * (1 - t) * Math.min(1, t * 8), 0);
      }
      // Fireflies over the grass on warm evenings, and pollen drifting in the sun by day.
      const T = n.target, warm = sim.warmth(T[0], T[2]) > 12 && this.air.gloom < 0.1; if (n.distance < 45 && warm && this.quality.grass) { const night = sim.hour > 19.2 || sim.hour < 4.5, day = sim.hour > 8 && sim.hour < 17, count = night ? 60 : day ? 34 : 0, reach = 13; for (let k = 0; k < count; k++) { const cell = reach * 2, wrap = (v, c) => c - reach + ((v - c) % cell + cell) % cell, x = wrap(S.hash(k, 1, 61) * cell + Math.sin(now * 0.31 + k) * 1.5 + (night ? 0 : now * 0.22), T[0]), z = wrap(S.hash(k, 2, 61) * cell + Math.cos(now * 0.27 + k * 2) * 1.5, T[2]); if (x < 1 || z < 1 || x > 255 || z > 255) continue; const i = w.index(Math.round(x), Math.round(z)), y = w.heightAt(x, z); if (y < w.water + 0.4 || sim.obj[i] > 1 || w.biomeAt(Math.round(x), Math.round(z)) > 2) continue; const up = 0.25 + S.hash(k, 3, 61) * 1.1 + Math.sin(now * 0.7 + k * 3) * 0.18; if (night) { const glow = Math.max(0, Math.sin(now * 1.6 + k * 2.4)) ** 3; if (glow > 0.03) add(x, y + up, z, 0.09, 0.75, 1, 0.25, glow * 0.9, 1); } else add(x, y + up, z, 0.035, 1, 0.95, 0.75, 0.5, 0.35); } }
      if (sim.hour < 6.5 || sim.hour > 17.5) for (const v of sim.villages) if (!v.empty) { const x = v.x + 1.5, z = v.z + 0.9; flame(x, w.heightAt(x, z) + 0.12, z, 0.5, 3); }
      for (const [x, y, z, turn, big, steam] of this.wakes || []) { for (let k = 0; k < 16; k++) { const t = (k / 16 + now * 0.35) % 1, side = k % 2 ? 1 : -1, back = -1.2 * big - t * 4.5 * big, wide = side * (0.2 + t * 0.75) * big; add(x + Math.sin(turn) * back + Math.cos(turn) * wide, y + 0.03, z + Math.cos(turn) * back - Math.sin(turn) * wide, (0.3 + t * 0.7) * big, 0.8, 0.85, 0.88, 0.42 * (1 - t), 0); } if (steam) for (let k = 0; k < 7; k++) { const t = (k / 7 + now * 0.22) % 1, back = -0.6 - t * 4; add(x + Math.sin(turn) * back, y + 1.9 + t * 1.8, z + Math.cos(turn) * back, 0.4 + t * 1.5, 0.2, 0.2, 0.21, 0.5 * (1 - t), 0); } }
      // Black holes, weightless air, volcanoes and glowing rocks.
      for (const s of sim.vortices) { const grow = Math.min(1, s.t, (6.5 - s.t) * 2 + 0.1); for (let k = 0; k < 130; k++) { const t = (S.hash(k, 1, 91) + now * 0.42) % 1, r = (2.3 + (1 - t) ** 1.6 * 10) * grow, a = k * 2.4 + now * 2.2 + t * 7, up = (S.hash(k, 2, 91) - 0.5) * (1 - t) * 3; add(s.x + Math.cos(a) * r, s.y + up, s.z + Math.sin(a) * r, 0.4 + t * 0.35, 0.7, 0.3 + t * 0.35, 1, 0.34 * t, 0.75); } for (let k = 0; k < 12; k++) add(s.x, s.y, s.z, 5.4 * grow, 0.004, 0.002, 0.008, 0.9, 0); }
      for (const s of sim.floats) for (let k = 0; k < 90; k++) { const a = S.hash(k, 1, 92) * 6.283, r = Math.sqrt(S.hash(k, 2, 92)) * s.r, t = (now * 0.13 * (0.6 + S.hash(k, 3, 92)) + S.hash(k, 4, 92)) % 1, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r; add(x, Math.max(w.water, w.heightAt(x, z)) + t * 9, z, 0.22, 0.55, 0.85, 1, 0.75 * Math.sin(t * 3.14) * Math.min(1, s.t), 0.8); }
      for (const v of sim.volcanoes) if (v.age > v.rise * 0.5) { const y = w.heightAt(v.x, v.z); for (let k = 0; k < 70; k++) { const t = (k / 70 + now * 0.075) % 1, sway = Math.sin(k * 1.7) * (0.6 + t * 5); add(v.x + sway + t * t * 9, y + 0.6 + t * 27, v.z + Math.cos(k * 2.3) * (0.6 + t * 4), 2 + t * 8, 0.13, 0.12, 0.12, 0.5 * (1 - t) * Math.min(1, v.t), 0); if (k < 18) add(v.x + sway * 0.25, y + 0.3 + (k / 18 + now * 1.4) % 1 * 4, v.z, 1.5, 1, 0.45, 0.08, 0.6, 0.85); } }
      for (const b of sim.bodies) if (b.name === 'chunkLava') for (let k = 0; k < 5; k++) add(b.x - b.vx * k * 0.035, b.y - b.vy * k * 0.035, b.z - b.vz * k * 0.035, (0.9 - k * 0.13) * b.size, 1, 0.42 - k * 0.06, 0.06, 0.6 - k * 0.1, 0.8);
      let shown = 0;
      for (const i of sim.fires.keys()) { if (shown++ > 260) break; const x = i % w.n, z = Math.floor(i / w.n); flame(x, w.heights[i] + 0.2, z, 1.3, i); }
      for (const m of sim.meteors) for (let k = 0; k < 14; k++) { const q = m.t / 1.6 + k * 0.028; add(m.x + q * 45, w.heightAt(m.x, m.z) + q * 70, m.z - q * 22, 4.5 - k * 0.22, 1, 0.5 - k * 0.025, 0.08, 0.8 - k * 0.05, 0.8); }
      for (const b of sim.blasts) { const t = 1 - b.t / b.life; for (let k = 0; k < 34; k++) { const a = S.hash(k, 1, 8) * 6.283, d = S.hash(k, 2, 8) * b.size * Math.sqrt(t) * 1.7, up = S.hash(k, 3, 8) * b.size * t * 1.6; b.kind === 'joy' || b.kind === 'rage' ? add(b.x + Math.cos(a) * d * 0.62, w.heightAt(clampAt(b.x + Math.cos(a) * d * 0.62), clampAt(b.z + Math.sin(a) * d * 0.62)) + 0.5 + S.hash(k, 3, 8) * 2.6 * t, b.z + Math.sin(a) * d * 0.62, b.kind === 'joy' ? 0.35 : 0.7, ...(b.kind === 'joy' ? [[1, 0.75, 0.2], [1, 0.4, 0.55], [0.5, 0.9, 0.5]][k % 3] : [0.9, 0.08, 0.04]), 0.75 * (1 - t), b.kind === 'joy' ? 0.7 : 0.35) : b.kind === 'splash' ? add(b.x + Math.cos(a) * d * 0.8, Math.max(w.water, w.heightAt(b.x, b.z)) + Math.max(0, S.hash(k, 3, 8) * b.size * 2.6 * 4 * t * (1 - t)), b.z + Math.sin(a) * d * 0.8, 0.35 + b.size * 0.12, 0.82, 0.9, 0.94, 0.6 * (1 - t), 0) : b.kind === 'steam' ? k < 9 && add(b.x + Math.cos(a) * d * 0.4 + t * 1.5, w.heightAt(b.x, b.z) + 0.4 + t * 5 * S.hash(k, 3, 8), b.z + Math.sin(a) * d * 0.4, 0.9 + t * 1.8, 0.75, 0.77, 0.8, 0.32 * (1 - t), 0) : b.kind === 'ring' ? add(b.x + Math.cos(k * 0.185) * b.size * 2 * t ** 0.6, w.heightAt(S.clamp(b.x + Math.cos(k * 0.185) * b.size * 2 * t ** 0.6, 0, 256), S.clamp(b.z + Math.sin(k * 0.185) * b.size * 2 * t ** 0.6, 0, 256)) + 0.5, b.z + Math.sin(k * 0.185) * b.size * 2 * t ** 0.6, 0.8 + b.size * 0.22, 0.62, 0.58, 0.5, 0.4 * (1 - t), 0) : b.kind === 'dust' ? add(b.x + Math.cos(a) * d, w.heightAt(b.x, b.z) + 0.3 + up * 0.5, b.z + Math.sin(a) * d, 0.9, 0.4, 0.33, 0.24, 0.5 * (1 - t), 0) : b.kind === 'bless' ? add(b.x + Math.cos(a + t) * d, w.heightAt(b.x, b.z) + 0.3 + up * 0.6, b.z + Math.sin(a + t) * d, 0.35, 1, 0.85, 0.35, 0.9 * (1 - t), 0.7) : add(b.x + Math.cos(a) * d, w.heightAt(b.x, b.z) + up, b.z + Math.sin(a) * d, b.size * (0.4 + t * 0.5), k % 2 ? 0.16 : 1, k % 2 ? 0.13 : 0.45, k % 2 ? 0.11 : 0.1, 0.75 * (1 - t), k % 2 ? 0 : 0.8); } }
      for (const s of sim.tornados) { const y = w.heightAt(s.x, s.z), fade = Math.min(1, s.t / 2); for (let k = 0; k < 90; k++) { const f = ((k / 90 + now * 0.25 * (0.6 + S.hash(k, 1, 6) * 0.4)) % 1), a = now * (9 - f * 4) + k * 2.4, rad = 0.5 + f * f * 6.5; add(s.x + Math.cos(a) * rad + Math.sin(now * 1.2 + f * 3) * f * 2, y + f * 17, s.z + Math.sin(a) * rad, 1.2 + f * 4, 0.24, 0.225, 0.21, 0.42 * fade, 0); } }
      for (const r of sim.rains) for (let k = 0; k < 40; k++) { const a = S.hash(k, 4, 5) * 6.283, d = Math.sqrt(S.hash(k, 5, 5)) * r.radius; add(r.x + Math.cos(a) * d, w.heightAt(r.x, r.z) + 18 + S.hash(k, 6, 5) * 2.5, r.z + Math.sin(a) * d, r.radius * 0.8, 0.3, 0.32, 0.36, 0.42 * Math.min(1, r.t / 2), 0); }
      this.puffCount = out.length / 9;
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.puffBuffer); this.gl.bufferData(this.gl.ARRAY_BUFFER, new Float32Array(out), this.gl.DYNAMIC_DRAW);
    }

    // --- drawing ------------------------------------------------------------------
    lighting(hour) {
      const angle = (hour - 6) / 12 * Math.PI, height = Math.sin(angle), mixC = (a, b, t) => a.map((v, i) => S.mix(v, b[i], t));
      const sunUp = S.smooth(-0.02, 0.2, height), day = S.smooth(-0.22, 0.25, height), dusk = S.smooth(-0.3, 0, height) * (1 - S.smooth(0.05, 0.5, height));
      let sun = height > -0.02 ? [Math.cos(angle), Math.max(height, 0.1) * 0.95, 0.5] : [-0.45, 0.8, 0.35];
      const len = Math.hypot(...sun); sun = sun.map(v => v / len);
      const moon = S.smooth(0.02, 0.25, -height);
      const dawn = S.smooth(4.2, 6.2, hour) * (1 - S.smooth(8, 11, hour));
      const g = this.air.gloom, grey = c => { const l = c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; return c.map(v => S.mix(v, l * 0.82, g * 0.85)); }, dim = c => c.map(v => v * (1 - g * 0.62));
      const L = {
        uSun: sun, uNight: 1 - day, uExposure: S.mix(S.mix(1.45, 0.72, day), 1.0, dusk * 0.5), uMist: 0.0009 + 0.016 * dawn + 0.005 * dusk + 0.002 * (1 - day),
        uSunColor: height > -0.02 ? mixC(mixC([4.1, 1.3, 0.34], [4.3, 2.55, 1.35], S.smooth(0.02, 0.24, height)), [3.75, 3.32, 2.68], S.smooth(0.18, 0.62, height)).map(v => v * sunUp) : [0.16, 0.24, 0.42].map(v => v * moon),
        uAmbient: mixC(mixC([0.05, 0.078, 0.16], [0.4, 0.53, 0.77], day), [0.44, 0.37, 0.5], dusk * 0.65),
        uSky: mixC(mixC([0.004, 0.009, 0.03], [0.07, 0.215, 0.57], day), [0.13, 0.13, 0.36], dusk * 0.65),
        uHorizon: mixC(mixC([0.018, 0.03, 0.065], [0.4, 0.56, 0.78], day), [1.05, 0.43, 0.2], dusk * 0.8),
      };
      L.uSunColor = dim(L.uSunColor); L.uSky = grey(L.uSky); L.uHorizon = grey(L.uHorizon); L.uAmbient = grey(L.uAmbient); L.uMist += g * 0.006; L.uSeason = this.air.season; L.uExposure *= 1 - 0.22 * (this.air.white || 0) * day; return L;
    }
    // The world as the sun sees it: whatever the sun cannot see is in shadow.
    shadowView(sun, camera) {
      const n = camera.now, R = S.clamp(n.distance * 0.95, 16, 200), len = Math.hypot(sun[0], sun[2]);
      const right = [sun[2] / len, 0, -sun[0] / len], up = [sun[1] * right[2], sun[2] * right[0] - sun[0] * right[2], -sun[1] * right[0]].map(v => v);
      const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], texel = 2 * R / this.shadowSize, snap = v => Math.round(v / texel) * texel;
      const c = [n.target[0] - Math.sin(n.yaw) * R * 0.35, n.target[1], n.target[2] - Math.cos(n.yaw) * R * 0.35], D = 320;
      const cr = snap(dot(right, c)), cu = snap(dot(up, c)), cs = dot(sun, c);
      return { texel, matrix: [right[0] / R, up[0] / R, -sun[0] / D, 0, right[1] / R, up[1] / R, -sun[1] / D, 0, right[2] / R, up[2] / R, -sun[2] / D, 0, -cr / R, -cu / R, cs / D, 1] };
    }
    visible(m) {                         // which blocks of land are inside the view?
      const plane = (r, s) => { const p = [0, 1, 2, 3].map(k => m[k * 4 + 3] + s * m[k * 4 + r]), l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); };
      const planes = [plane(0, 1), plane(0, -1), plane(1, 1), plane(1, -1)];
      return this.blocks.map(b => planes.every(p => p[0] * b.x + p[1] * 12 + p[2] * b.z + p[3] > -37));
    }
    // Hand the moving water and lava to the graphics chip, only the part that moves.
    updateFlow(sim, dt = 0.05) {
      const soft = 1 - Math.exp(-dt * 16), f = sim.flow, gl = this.gl, n = this.world.n, d = this.flowData; this.flowBox = f ? f.box : null; if (!f) { if (this.flowOn) { this.flowOn = false; this.flowData.fill(0); } return; } this.flowOn = true; const [x0, z0, x1, z1] = f.box; gl.activeTexture(gl.TEXTURE14); const a = Math.max(0, z0 - 3), b = Math.min(n - 1, z1 + 3);
      for (let z = a; z <= b; z++) for (let x = 0; x < n; x++) { const i = z * n + x, k = i * 4, inside = x >= x0 - 1 && x <= x1 + 1; let deep = inside && Math.abs(f.w[i]) > 0.012 ? f.w[i] : 0; if (inside && f.dam[i] > 0 && deep) { let sum = 0, c = 0; for (const j of [i + 1, i - 1, i + 257, i - 257]) if (!f.dam[j]) { sum += f.w[j]; c++; } deep = c ? Math.max(0, sum / c) : 0; } d[k] += (deep - d[k]) * soft; if (Math.abs(d[k]) < 0.004) d[k] = 0; d[k + 1] += ((inside ? f.lava[i] : 0) - d[k + 1]) * soft; if (f.lava[i] > 0.01) { d[k + 2] = 0; d[k + 3] = f.heat[i]; } else { d[k + 2] = f.vx[i]; d[k + 3] = f.vz[i]; } }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, a, n, b - a + 1, gl.RGBA, gl.FLOAT, d, a * n * 4); this.flowRows = [a, b];
    }
    drawFlow(seen) {
      const gl = this.gl, [x0, z0, x1, z1] = this.flowBox, h = BLOCK / 2 + 1; gl.bindVertexArray(this.groundVao);
      this.blocks.forEach((b, k) => { if (seen[k] && b.x + h > x0 && b.x - h < x1 && b.z + h > z0 && b.z - h < z1) gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.start * 4); });
    }
    drawGround(seen) {
      const gl = this.gl; gl.bindVertexArray(this.groundVao);
      this.blocks.forEach((b, k) => { if (seen[k]) gl.drawElements(gl.TRIANGLES, b.count, gl.UNSIGNED_INT, b.start * 4); });
    }
    drawGroup(name, seen, eye, shadow) {
      const gl = this.gl, group = this.groups[name];
      if (!group) return;
      const uniforms = this.programs[shadow ? 'thingShadow' : 'thing'].uniforms, joints = uniforms.uJoints[0];
      gl.uniform4f(uniforms.uView[0], eye[0], eye[1], eye[2], name === 'trees' && !shadow && this.camera.now.distance < 45 ? 1 : 0);
      for (const part of group.parts) {
        let mesh = part.mesh;
        if (part.block !== undefined) {
          if (!seen[part.block]) continue;
          const b = this.blocks[part.block];
          const away = Math.hypot(b.x - eye[0], eye[1] - 8, b.z - eye[2]), [near, mid] = this.quality.detail; if (part.far && (shadow || away > near)) mesh = part.far; if (part.last && away > (part.soon ? (this.quality.film ? 52 : 20) : mid)) mesh = part.last;
          if (mesh === 'nothing') continue;
        }
        if (shadow && (mesh === 'streak' || mesh === 'marker')) continue;
        const m = this.mesh(mesh); gl.uniform4fv(joints, m.joints); if (uniforms.uFace) gl.uniform4fv(uniforms.uFace[0], m.face); gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, group.buffer);
        for (let k = 0; k < 3; k++) gl.vertexAttribPointer(4 + k, 4, gl.FLOAT, false, STRIDE * 4, part.start * 4 + k * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, m.corners, part.count);
      }
    }
    draw(camera, { hour, grid, brush, time }) {
      const gl = this.gl, canvas = this.canvas, ratio = Math.min(window.devicePixelRatio || 1, this.quality.ratio);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      camera.aspect = w / h; this.camera = camera; this.frame++;
      const light = this.lighting(hour), { eye, right, up, back } = camera.basis(), matrix = camera.matrix(), sv = this.shadowView(light.uSun, camera), tan = Math.tan(camera.fov / 2);
      const near = Math.max(0.3, camera.now.distance * 0.03), q = this.quality, film = !!q.film && this.canFilm;
      const v = { ...light, uMatrix: matrix, uEye: eye, uRight: right, uUp: up, uBack: back, uLens: [tan * camera.aspect, tan], uTime: time, uWater: this.world.water, uSize: [w, h], uRange: [near, 2400],
        uFog: camera.now.distance * 1.8 + 620, uGrid: grid ? 1 : 0, uBrush: brush ? [brush.x, brush.z, brush.radius, brush.mark || 0] : [0, 0, 0, 0], uShadowMatrix: sv.matrix, uTexel: sv.texel, 'uLamps[0]': this.lamps, uSteps: q.mirror || 0, uAcross: q.grass || 100,
        uShadowOn: q.shadows ? 1 : 0, uLate: hour > 12 ? 0.86 - 0.74 * S.smooth(21.3, 24, hour) : 0.12 + 0.55 * S.smooth(4.6, 6.2, hour), uStorm: this.air.gloom, uRainbow: this.air.bow || 0, uCenter: camera.now.target, uReach: S.clamp(camera.now.distance * 0.95, 13, 38), uScale: h / tan / 2, uFilm: film ? 1 : 0,
        uHeight: 0, uGround: 1, uPaint: 2, uNoise: 3, uShadow: 4, uScene: 5, uDepth: 6, uMatColor: 8, uMatBump: 9, uLeaves: 10, uRoad: 12, uClimate: 13, uFlow: 14 };
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true);
      const seen = this.visible(matrix);

      if (this.quality.shadows) {
        // The shadow picture cannot be read while it is being drawn.
        gl.activeTexture(gl.TEXTURE4); const map = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFrame); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT);
        const inSun = this.visible(sv.matrix), s = { ...v, uMatrix: sv.matrix };
        this.use('terrainShadow', s); this.drawGround(inSun);
        this.use('thingShadow', s); this.drawGroup('trees', inSun, eye, true); this.drawGroup('things', inSun, eye, true); this.drawGroup('movers', inSun, eye, true);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, map);
      }
      const filming = film && this.beginFilm(w, h); if (film && !filming) return;              // (next picture is drawn the simple way)
      gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.use('thing', v); this.drawGroup('things', seen, eye); this.drawGroup('movers', seen, eye); this.drawGroup('fur', seen, eye); this.drawGroup('trees', seen, eye);
      if (q.grass && camera.now.distance < 85) { this.use('grass', v); gl.bindVertexArray(this.bladeVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 27, q.grass * q.grass); }
      this.use('terrain', v); this.drawGround(seen);
      if (this.flowBox) { this.use('flow', v); this.drawFlow(seen); }
      gl.depthFunc(gl.LEQUAL); this.use('sky', v); gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (filming) this.middleFilm(v, w, h);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.use('water', v); gl.bindVertexArray(this.quadVao); gl.drawArrays(gl.TRIANGLES, 0, 6);
      if (this.puffCount) { gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.use('puff', v); gl.bindVertexArray(this.puffVao); gl.drawArrays(gl.POINTS, 0, this.puffCount); gl.depthMask(true); }
      if (filming) this.endFilm(v);
      gl.bindVertexArray(null);
    }
  }
  S.Renderer = Renderer;
})();
