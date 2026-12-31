// The buildings of towns and cities: stone and tall homes, and public buildings, each in the style of its people.
(() => {
  const S = Sandbox, M = S.MESHES, W = [1, 1, 1], wood = [0.17, 0.095, 0.045], stone = [0.3, 0.29, 0.27], iron = [0.2, 0.21, 0.23], gold = [0.6, 0.42, 0.1], bone = [0.62, 0.59, 0.48], dark = [0.03, 0.02, 0.014], glass = [0.05, 0.08, 0.1];
  const RACES = ['Human', 'Elf', 'Dwarf', 'Orc'];
  const blocks = (c, s = 4) => p => { const v = 0.78 + 0.4 * S.hash(Math.floor(p[0] * s + 40), Math.floor(p[1] * s + 40), Math.floor(p[2] * s + 40)); return c.map(q => q * v); };
  // Windows all around a wall, floor by floor.
  const windows = (m, x, y, z, w, d, floors, high, size = 0.17, lean = 0, style = 0) => { const wide = size * (style === 0 ? 2.05 : 1.7), tall = high * 0.56;
    for (let f = 0; f < floors; f++) {
      const yy = y + (f + 0.42) * high, s = 1 - lean * (f + 0.6) / floors, hw = w / 2 * s, hd = d / 2 * s, across = Math.max(1, Math.round(w / 0.5)), deep = Math.max(1, Math.round(d / 0.55));
      for (const q of [-1, 1]) {
        for (let k = 0; k < across; k++) if (f || q < 0 || k !== Math.floor(across / 2)) S.pane(m, x + ((k + 0.5) / across - 0.5) * w * 0.94 * s, yy - high * 0.06, z + q * (hd + 0.022 + lean * 0.12), q > 0 ? 0 : Math.PI, wide, tall, style);
        for (let k = 0; k < deep; k++) S.pane(m, x + q * (hw + 0.022 + lean * 0.12), yy - high * 0.06, z + ((k + 0.5) / deep - 0.5) * d * 0.94 * s, q * Math.PI / 2, wide, tall, style);
      }
    }
  };
  const gable = (m, x, y, z, w, d, h, c) => {                      // ridge from left to right
    const L = w / 2 + 0.1, e = d / 2 + 0.12;
    for (let k = 0; k < 3; k++) { const a = k / 3, b = (k + 1) / 3, t = c.map(v => v * (0.82 + k * 0.14)), o = k ? a - 0.09 : a, y0 = y - 0.08 + h * o + 0.04, y1 = y - 0.08 + h * Math.min(1, b), i = e * (1 - o), j = e * Math.max(0, 1 - b);
      m.quad([x - L, y0, z + i], [x + L, y0, z + i], [x + L, y1, z + j], [x - L, y1, z + j], t); m.quad([x + L, y0, z - i], [x - L, y0, z - i], [x - L, y1, z - j], [x + L, y1, z - j], t); }
    for (const s of [1, -1]) m.flat([x + s * w / 2, y, z + s * d / 2], [x + s * w / 2, y, z - s * d / 2], [x + s * w / 2, y + h * 0.93, z], [0.6, 0.53, 0.42]);
    // A ridge of round tiles, boards along the slopes, beams in the gable and a small window under the roof.
    m.box(x, y + h - 0.11, z, 2 * L + 0.03, 0.075, 0.12, c.map(v => v * 0.62)); for (const s of [1, -1]) { for (const q of [1, -1]) m.quad([x + s * (L + 0.006), y - 0.12, z + q * e], [x + s * (L + 0.006), y - 0.02, z + q * (e + 0.02)], [x + s * (L + 0.006), y + h - 0.02, z], [x + s * (L + 0.006), y + h - 0.13, z], wood); m.box(x + s * w / 2, y + h * 0.42, z, 0.05, 0.05, d * 0.56, wood); m.box(x + s * w / 2, y, z, 0.05, h * 0.85, 0.05, wood); if (d > 1) for (const q of [-1, 1]) S.pane(m, x + s * (w / 2 + 0.012), y + 0.05, z + q * d * 0.17, s * Math.PI / 2, 0.2, h * 0.33); }
  };
  const door = (m, x, z, c = [0.13, 0.065, 0.03]) => { m.box(x, 0, z, 0.36, 0.62, 0.07, c); for (const s of [-1, 1]) m.box(x + s * 0.205, 0, z, 0.06, 0.66, 0.1, wood); m.box(x, 0.62, z, 0.5, 0.07, 0.12, wood); m.box(x + 0.12, 0.28, z + 0.04, 0.03, 0.05, 0.03, gold); for (let k = 1; k < 4; k++) m.box(x - 0.18 + k * 0.09, 0.02, z + 0.037, 0.012, 0.58, 0.004, c.map(v => v * 0.5)); m.box(x, -0.3, z + 0.13, 0.5, 0.36, 0.22, stone); };
  const flag = (m, x, y, z) => { m.cone(x, y, z, 0.03, 0.02, 0.85, 5, wood); for (const s of [1, -1]) { const p = [[x + 0.02, y + 0.8, z], [x + 0.02, y + 0.42, z], [x + 0.55, y + 0.6, z]]; s > 0 ? m.flat(p[0], p[1], p[2], W, 1) : m.flat(p[0], p[2], p[1], W, 1); } };
  // One volume with walls, windows and the roof its people like. top: 'roof', 'flat' or 'spire'.
  const mass = {
    Human(m, x, z, w, d, h, floors, top = 'roof') {
      const f = h / floors; m.box(x, -1.4, z, w + 0.08, 1.4 + f, d + 0.08, blocks(stone));
      m.box(x, f, z, w, h - f, d, [0.72, 0.65, 0.52]); for (let k = 1; k <= floors; k++) m.box(x, k * f - 0.05, z, w + 0.1, 0.08, d + 0.1, wood);
      for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(x + a * w / 2, f, z + b * d / 2, 0.09, h - f, 0.09, wood);
      windows(m, x, 0, z, w + 0.09, d + 0.09, floors, f);
      // Slanting braces between the posts of the upper floors.
      for (let k = 1; k < floors; k++) for (const q of [-1, 1]) for (const s of [-1, 1]) { const y0 = k * f + 0.03, y1 = (k + 1) * f - 0.05, Z = z + q * (d / 2 + 0.008), X = x + q * (w / 2 + 0.008), a = 0.07; m.quad([x + s * (w / 2 - 0.05), y0, Z], [x + s * (w / 2 - 0.05 - a), y0, Z], [x + s * (w / 2 - 0.27 - a), y1, Z], [x + s * (w / 2 - 0.27), y1, Z], wood); m.quad([X, y0, z + s * (d / 2 - 0.05)], [X, y0, z + s * (d / 2 - 0.05 - a)], [X, y1, z + s * (d / 2 - 0.24 - a)], [X, y1, z + s * (d / 2 - 0.24)], wood); }
      if (top === 'roof') gable(m, x, h, z, w, d, Math.min(0.95, d * 0.62), [0.28, 0.09, 0.05]);
      else if (top === 'spire') m.cone(x, h - 0.02, z, w * 0.78, 0, w * 1.5, 4, [0.1, 0.13, 0.17]);
      else battlement(m, x, h, z, w, d, stone);
    },
    Elf(m, x, z, w, d, h, floors, top = 'roof') {
      const r = Math.min(w, d) / 2, sx = w / 2, sz = d / 2, pale = p => { const v = 0.86 + 0.14 * Math.sin(p[1] * 7); return [0.6 * v, 0.57 * v, 0.47 * v]; }; void r;
      m.tube([[x, -1.2, z, sx * 1.06, sz * 1.06], [x, 0.1, z, sx * 1.04, sz * 1.04], [x, h * 0.5, z, sx * 0.93, sz * 0.93], [x, h, z, sx * 0.98, sz * 0.98]], 14, pale);
      for (let f = 1; f <= floors; f++) m.tube([[x, f * h / floors - 0.05, z, sx * 1.06, sz * 1.06], [x, f * h / floors, z, sx * 1.06, sz * 1.06]], 14, gold);
      for (let f = 0; f < floors; f++) for (let k = 0; k < 7; k++) { const a = k / 7 * 6.283 + f * 0.45 + (f ? 0 : 0.45); S.pane(m, x + Math.sin(a) * (sx * 1.0 + 0.012), (f + 0.24) * h / floors, z + Math.cos(a) * (sz * 1.0 + 0.012), Math.atan2(Math.sin(a) * sz, Math.cos(a) * sx), 0.25, Math.min(0.5, h / floors * 0.62), 1); }
      if (top === 'flat') { m.tube([[x, h, z, sx * 1.12, sz * 1.12], [x, h + 0.12, z, sx * 1.12, sz * 1.12], [x, h + 0.12, z, 0, 0]], 14, [0.55, 0.52, 0.43]); return; }
      const t = top === 'spire' ? 1.7 : 1, green = p => { const v = 0.8 + (p[1] - h) * 0.3; return [0.04 * v, 0.13 * v, 0.1 * v]; };
      m.tube([[x, h - 0.08, z, sx * 1.35, sz * 1.35], [x, h + 0.14 * t, z, sx * 0.98, sz * 0.98], [x, h + 0.5 * t, z, sx * 0.56, sz * 0.56], [x, h + 0.95 * t, z, sx * 0.24, sz * 0.24], [x, h + 1.5 * t, z, 0.02, 0.02], [x, h + 1.55 * t, z, 0, 0]], 14, green); m.blob(x, h + 1.5 * t, z, 0.055, 0, gold);
    },
    Dwarf(m, x, z, w, d, h, floors, top = 'roof') {                       // sharp blocks, bands of gold, a gem at every corner
      const wall = p => { const row = Math.floor(p[1] * 3.2 + 40), v = 0.82 + 0.34 * S.hash(Math.floor(p[0] * 1.8 + row % 2 * 0.5 + 40), row, Math.floor(p[2] * 1.8 + 40)); return [0.2 * v, 0.205 * v, 0.23 * v]; }, edge = [0.14, 0.145, 0.17], slate = [0.075, 0.095, 0.13], f = h / floors;
      m.box(x, -1.4, z, w * 1.07, 1.42, d * 1.07, edge); m.box(x, 0, z, w, h, d, wall); for (let k = 1; k <= floors; k++) m.box(x, k * f - 0.07, z, w + 0.1, 0.075, d + 0.1, gold);
      for (const a of [-1, 1]) for (const b of [-1, 1]) { m.box(x + a * w * 0.5, -0.5, z + b * d * 0.5, 0.17, 0.5 + h, 0.17, edge); S.gem(m, x + a * w * 0.5, h + 0.14, z + b * d * 0.5, 0.11, Math.round(x * 7 + a + b * 2 + floors + 9)); }
      windows(m, x, 0, z, w, d, floors, f, 0.15, 0, 2); for (let k = 0; k < floors; k++) S.gem(m, x, (k + 1) * f - 0.03, z + d / 2 + 0.06, 0.085, k + floors);
      if (top === 'roof') { const steps = 3; for (let k = 0; k < steps; k++) { const s = 1.12 - k * 0.33; m.box(x, h + k * 0.2, z, w * s, 0.21, d * s, slate.map(q => q * (0.9 + k * 0.25)), 0, 0, 0.86); m.box(x, h + k * 0.2, z, w * s + 0.03, 0.035, d * s + 0.03, gold); } S.gem(m, x, h + 0.82, z, Math.min(0.3, w * 0.16), floors); }
      else if (top === 'spire') { m.cone(x, h, z, w * 0.62, w * 0.36, 0.34, 8, slate); m.cone(x, h + 0.34, z, w * 0.4, w * 0.3, 0.1, 8, gold); S.gem(m, x, h + 0.82, z, w * 0.52, 1); }
      else { battlement(m, x, h, z, w, d, edge); S.gem(m, x, h + 0.4, z, Math.min(0.26, w * 0.2), 2); }
    },
    Orc(m, x, z, w, d, h, floors, top = 'roof') {
      const wall = blocks([0.15, 0.115, 0.09], 3), lean = 0.2; m.box(x, -1.4, z, w * 1.05, 1.4, d * 1.05, [0.13, 0.12, 0.11]); m.box(x, 0, z, w, h, d, wall, 0, 0, 1 - lean);
      for (let f = 1; f < floors; f++) { const s = 1 - lean * f / floors; m.box(x, f * h / floors - 0.04, z, w * s + 0.12, 0.08, d * s + 0.12, wood); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) m.pipe([[x + a * w * 0.52, -0.3, z + b * d * 0.52], [x + a * w * 0.5, h * 0.6, z + b * d * 0.5], [x + a * w * 0.56, h * 0.9, z + b * d * 0.56], [x + a * w * 0.45, h + 0.22, z + b * d * 0.45]], t => 0.07 * (1 - t * 0.85), 5, bone);
      windows(m, x, 0, z, w, d, floors, h / floors, 0.14, lean, 3); const tw = w * (1 - lean), td = d * (1 - lean);
      if (top === 'flat') { for (let k = 0; k < 10; k++) { const a = k * 0.628; m.cone(x + Math.cos(a) * tw * 0.52, h - 0.15, z + Math.sin(a) * td * 0.52, 0.06, 0, 0.6, 5, wood); } m.box(x, h - 0.06, z, tw, 0.08, td, dark); return; }
      m.cone(x, h - 0.03, z, Math.max(tw, td) * 0.76, 0.05, (top === 'spire' ? 1.3 : 0.75), 6, p => { const v = 0.6 + 0.8 * S.noise(p[0] * 4 + 9, p[2] * 4 + 9, 3); return [0.24 * v, 0.075 * v, 0.04 * v]; });
      for (let k = 0; k < 3; k++) { const a = k * 2.1; m.cone(x + Math.cos(a) * 0.08, h + (top === 'spire' ? 1.1 : 0.55), z + Math.sin(a) * 0.08, 0.03, 0, 0.5, 4, bone); }
    },
  };
  function battlement(m, x, y, z, w, d, c) { m.box(x, y - 0.02, z, w + 0.16, 0.14, d + 0.16, c); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) m.box(x + a * (w / 2), y + 0.1, z + b * (d / 2), w * 0.24, 0.2, d * 0.24, c); }
  const crate = (m, x, z, s, c) => m.box(x, -0.05, z, s, s, s, c);

  // An open roof on four posts, in the colours of each people.
  function shelter(m, r, x, z, w, d, h) {
    const roof = { Human: [0.28, 0.09, 0.05], Elf: [0.07, 0.16, 0.09], Dwarf: [0.14, 0.155, 0.17], Orc: [0.22, 0.12, 0.06] }[r]; for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(x + a * w * 0.46, -0.6, z + b * d * 0.44, 0.09, h + 0.6, 0.09, wood);
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) { const a = k / 3, b = (k + 1) / 3, e = d / 2 + 0.14, L = w / 2 + 0.1, y = q => h + 0.42 * q, c = roof.map(q => q * (0.8 + k * 0.15)), o = k ? a - 0.09 : a, P = [[x - L, y(o) + 0.035, z + s * e * (1 - o)], [x + L, y(o) + 0.035, z + s * e * (1 - o)], [x + L, y(b), z + s * e * (1 - b)], [x - L, y(b), z + s * e * (1 - b)]]; s > 0 ? m.quad(...P, c) : m.quad(P[1], P[0], P[3], P[2], c); }
  }
  const BUILD = {
    home1: (m, r) => { mass[r](m, 0, 0, 1.7, 1.4, 1.65, 2); if (r === 'Human' || r === 'Dwarf') { m.box(0.5, 1.5, -0.3, 0.26, 1.0, 0.26, stone); m.box(0.5, 2.46, -0.3, 0.34, 0.07, 0.34, [0.2, 0.19, 0.18]); for (const s of [-1, 1]) m.cone(0.5 + s * 0.06, 2.52, -0.3, 0.05, 0.04, 0.16, 7, [0.34, 0.14, 0.08]); }
      if (r === 'Human') for (const s of [-0.42]) { m.box(s, 1.72, 0.42, 0.42, 0.4, 0.42, [0.72, 0.65, 0.52]); S.pane(m, s, 1.78, 0.637, 0, 0.36, 0.3); for (const q of [-1, 1]) m.quad([s + q * 0.29, 2.04, 0.72], [s, 2.32, 0.72], [s, 2.32, 0.05], [s + q * 0.29, 2.04, 0.05], [0.28, 0.09, 0.05]); m.flat([s - 0.21, 2.1, 0.632], [s + 0.21, 2.1, 0.632], [s, 2.29, 0.632], [0.6, 0.53, 0.42]); }
      door(m, 0, r === 'Elf' ? 0.7 : 0.74); },
    home2: (m, r) => { mass[r](m, -0.2, -0.1, 1.35, 1.35, 3.5, 5); mass[r](m, 0.62, 0.3, 0.8, 0.95, 1.9, 3, r === 'Elf' ? 'spire' : 'flat'); door(m, -0.2, 0.62); },
    hall: (m, r) => { mass[r](m, 0, -0.25, 2.1, 1.2, 1.6, 2); mass[r](m, 0, 0.35, 0.78, 0.78, 2.7, 3, 'spire'); door(m, 0, 0.77, [0.2, 0.1, 0.04]); S.emblem(m, r, 0, 2.2, 0.77 * (r === 'Orc' ? 0.93 : 1), 1.3, gold); for (const s of [-1, 1]) { m.box(s * 0.78, -0.2, 0.62, 0.16, 0.5, 0.16, stone); m.box(s * 0.78, 0.3, 0.62, 0.2, 0.2, 0.2, [0.9, 0.6, 0.25], 2); } flag(m, 0.85, 1.5, -0.25); },
    school: (m, r) => {
      mass[r](m, 0, -0.2, 2.1, 1.15, 1.05, 1, 'flat'); for (let k = 0; k < 6; k++) m.cone(-0.9 + k * 0.36, -0.3, 0.72, 0.075, 0.06, 1.3, 8, [0.6, 0.57, 0.5]); m.box(0, -0.6, 0.66, 2.15, 0.56, 0.6, [0.42, 0.4, 0.36]); m.box(0, 1.0, 0.62, 2.1, 0.12, 0.42, [0.52, 0.49, 0.43]);
      m.tube([[0, 1.1, -0.2, 0.52, 0.52], [0, 1.45, -0.2, 0.5, 0.5], [0, 1.47, -0.2, 0.56, 0.56], [0, 1.75, -0.2, 0.44, 0.44], [0, 1.95, -0.2, 0.2, 0.2], [0, 2.0, -0.2, 0, 0]], 14, [0.12, 0.27, 0.27]); m.pipe([[0, 1.72, -0.1], [0.28, 2.1, 0.3]], 0.09, 8, gold);
    },
    market: (m, r) => {
      m.box(0, -1.2, 0, 2.3, 1.24, 2.1, [0.3, 0.28, 0.25]); for (const x of [-1, 0, 1]) for (const z of [-0.85, 0.85]) m.box(x, 0, z, 0.1, 1.15, 0.1, r === 'Human' || r === 'Orc' ? wood : [0.5, 0.48, 0.42]);
      for (let k = 0; k < 6; k++) { const a = -1.14 + k * 0.38, b = a + 0.38, c = k % 2 ? [0.72, 0.68, 0.58] : W, q = k % 2 ? 0 : 1; for (const s of [1, -1]) { s > 0 ? m.quad([a, 1.1, 1.1], [b, 1.1, 1.1], [b, 1.62, 0], [a, 1.62, 0], c, q) : m.quad([b, 1.1, -1.1], [a, 1.1, -1.1], [a, 1.62, 0], [b, 1.62, 0], c, q); } }
      for (const s of [1, -1]) m.flat([s * 1.14, 1.1, s * 1.1], [s * 1.14, 1.1, -s * 1.1], [s * 1.14, 1.62, 0], [0.5, 0.47, 0.4]);
      for (const [x, z] of [[-0.55, 0.5], [0.55, 0.5], [-0.55, -0.4], [0.55, -0.4]]) { m.box(x, 0, z, 0.8, 0.42, 0.42, [0.26, 0.15, 0.075]); for (let k = 0; k < 6; k++) m.blob(x - 0.3 + (k % 3) * 0.3, 0.48, z - 0.08 + Math.floor(k / 3) * 0.17, 0.085, 0, [[0.6, 0.07, 0.03], [0.62, 0.42, 0.07], [0.2, 0.36, 0.07], [0.4, 0.2, 0.42]][(k + Math.round(x * 2 + z * 4) + 8) % 4], 0, 0, 1, 0.1); }
      S.emblem(m, r, 0, 1.75, 0, 1, gold); m.cone(0, 1.5, 0, 0.03, 0.03, 0.3, 5, wood);
    },
    tower: (m, r) => { mass[r](m, 0, 0, 1.0, 1.0, 3.3, 4, 'flat'); door(m, 0, 0.52); flag(m, 0, 3.3, 0); m.box(0.25, 3.42, 0.2, 0.2, 0.24, 0.2, [0.9, 0.45, 0.1], 2); },
    mill: (m, r) => {
      const c = { Human: [0.66, 0.6, 0.48], Elf: [0.58, 0.55, 0.45], Dwarf: [0.28, 0.275, 0.27], Orc: [0.17, 0.125, 0.09] }[r], cap = { Human: [0.28, 0.09, 0.05], Elf: [0.04, 0.13, 0.1], Dwarf: [0.13, 0.17, 0.16], Orc: [0.24, 0.075, 0.04] }[r];
      m.cone(0, -1.2, 0, 0.95, 0.86, 1.3, 10, stone); m.cone(0, 0.1, 0, 0.82, 0.52, 2.1, 10, c); m.tube([[0, 2.12, 0, 0.64, 0.64], [0, 2.3, 0, 0.58, 0.58], [0, 2.75, 0, 0.18, 0.18], [0, 2.85, 0, 0, 0]], 10, cap);
      for (let k = 0; k < 4; k++) m.box(Math.sin(k * 1.57 + 0.5) * 0.7, 0.9 + (k % 2) * 0.55, Math.cos(k * 1.57 + 0.5) * 0.68, 0.17, 0.26, 0.17, glass, 2); door(m, 0, 0.82); m.tube([[0, 2.3, 0.3, 0.06, 0.06], [0, 2.3, 0.85, 0.06, 0.06], [0, 2.3, 0.9, 0, 0]], 6, wood);
      const limb = 52.3, at = (a, r1, off) => [Math.cos(a) * r1 - Math.sin(a) * off, 2.3 + Math.sin(a) * r1 + Math.cos(a) * off, 0.84];                    // the sails turn: see shaders.js
      for (let k = 0; k < 4; k++) { const a = k * 1.5708; for (const s of [1, -1]) { const q = [at(a, 0.25, 0.02), at(a, 1.4, 0.02), at(a, 1.4, 0.36), at(a, 0.25, 0.3)]; s > 0 ? m.quad(q[0], q[1], q[2], q[3], [0.74, 0.7, 0.58], 0, limb) : m.quad(q[3], q[2], q[1], q[0], [0.6, 0.56, 0.46], 0, limb); const e = [at(a, 0, -0.03), at(a, 1.45, -0.03), at(a, 1.45, 0.03), at(a, 0, 0.03)].map(p => [p[0], p[1], 0.86 + s * 0.012]); s > 0 ? m.quad(e[0], e[1], e[2], e[3], wood, 0, limb) : m.quad(e[3], e[2], e[1], e[0], wood, 0, limb); } }
    },
    workshop: (m, r) => {
      mass[r](m, 0.1, -0.1, 2.0, 1.45, 1.35, 1, 'flat'); m.box(0.1, 1.3, -0.1, 1.9, 0.12, 1.35, [0.12, 0.12, 0.13]);
      for (let k = 0; k < 3; k++) { const x = -0.62 + k * 0.62; m.quad([x - 0.3, 1.4, 0.55], [x + 0.3, 1.4, 0.55], [x + 0.3, 1.8, 0.55], [x - 0.3, 1.4, 0.55], [0.2, 0.2, 0.21]); m.quad([x + 0.3, 1.8, 0.55], [x + 0.3, 1.8, -0.75], [x - 0.3, 1.4, -0.75], [x - 0.3, 1.4, 0.55], [0.16, 0.17, 0.18]); m.quad([x + 0.3, 1.4, 0.55], [x + 0.3, 1.4, -0.75], [x + 0.3, 1.8, -0.75], [x + 0.3, 1.8, 0.55], glass, 2); }
      m.cone(-0.72, -0.5, -0.62, 0.27, 0.17, 4.2, 10, blocks([0.3, 0.12, 0.07], 5)); m.cone(-0.72, 3.62, -0.62, 0.22, 0.22, 0.12, 10, stone); door(m, 0.1, 0.66, [0.1, 0.1, 0.11]);
      for (let k = 0; k < 8; k++) { const a = k * 0.785; m.box(0.75 + Math.cos(a) * 0.27, 0.62 + Math.sin(a) * 0.27, 0.66, 0.11, 0.11, 0.06, iron); } m.tube([[0.75, 0.67, 0.62, 0.24, 0.24], [0.75, 0.67, 0.69, 0.24, 0.24], [0.75, 0.67, 0.7, 0, 0]], 10, iron); crate(m, -0.75, 0.78, 0.3, [0.3, 0.18, 0.08]); crate(m, -0.45, 0.85, 0.24, [0.25, 0.15, 0.07]);
    },
    // Working posts: open yards, so you can see the people at work.
    sawmill: (m, r) => {
      shelter(m, r, -0.45, -0.35, 1.25, 1.1, 1.05); for (let k = 0; k < 3; k++) for (let q = 0; q < 3 - k; q++) m.tube([[0.52 + q * 0.21 + k * 0.1, 0.1 + k * 0.18, -0.95, 0.1, 0.1], [0.52 + q * 0.21 + k * 0.1, 0.1 + k * 0.18, 0.15, 0.1, 0.1], [0.52 + q * 0.21 + k * 0.1, 0.1 + k * 0.18, 0.16, 0, 0]], 8, [0.2, 0.115, 0.055]);
      m.box(-0.45, 0.34, -0.3, 0.95, 0.07, 0.42, wood); for (const x of [-0.85, -0.05]) for (const z of [-0.45, -0.15]) m.box(x, 0, z, 0.07, 0.36, 0.07, wood); for (let k = 0; k < 12; k++) { const a = k * 0.5236; m.box(-0.45 + Math.cos(a) * 0.23, 0.42 + Math.sin(a) * 0.23, -0.3, 0.1, 0.1, 0.025, iron); } m.tube([[-0.45, 0.47, -0.32, 0.22, 0.22], [-0.45, 0.47, -0.28, 0.22, 0.22], [-0.45, 0.47, -0.279, 0, 0]], 14, [0.34, 0.35, 0.37]);
      for (let k = 0; k < 5; k++) m.box(-0.5, 0.02 + k * 0.07, 0.72, 0.95, 0.05, 0.3, [0.42 + (k % 2) * 0.06, 0.29, 0.16]); m.cone(0.55, 0, 0.75, 0.3, 0.02, 0.2, 9, [0.5, 0.37, 0.2]); S.emblem(m, r, -0.45, 1.35, 0.24, 0.6, gold);
    },
    mine: (m, r) => {
      m.blob(0, 0.35, -0.55, 0.85, 2, [0.17, 0.165, 0.16], 0, 0, 0.85, 0.25); m.blob(-0.7, 0.1, -0.35, 0.45, 1, [0.2, 0.19, 0.18], 0, 0, 0.9, 0.3); m.blob(0.72, 0.12, -0.4, 0.42, 1, [0.15, 0.145, 0.14], 0, 0, 0.9, 0.3);
      m.box(0, 0, 0.16, 0.62, 0.82, 0.3, dark); for (const x of [-0.36, 0.36]) m.box(x, 0, 0.32, 0.11, 0.9, 0.11, wood); m.box(0, 0.88, 0.32, 0.92, 0.12, 0.14, wood); m.box(0.46, 0.55, 0.36, 0.1, 0.15, 0.1, [0.95, 0.65, 0.25], 2);
      for (const x of [-0.15, 0.15]) m.box(x, 0.02, 0.72, 0.03, 0.035, 0.85, iron); for (let k = 0; k < 5; k++) m.box(0, 0, 0.36 + k * 0.18, 0.44, 0.025, 0.06, wood); m.box(0, 0.12, 0.85, 0.36, 0.22, 0.4, iron); for (const x of [-0.17, 0.17]) for (const z of [0.73, 0.97]) m.box(x, 0.04, z, 0.04, 0.1, 0.1, dark); for (let k = 0; k < 5; k++) m.blob(-0.1 + (k % 3) * 0.1, 0.36, 0.76 + Math.floor(k / 3) * 0.14, 0.075, 0, k % 2 ? gold : [0.24, 0.23, 0.22]);
      for (let k = 0; k < 6; k++) m.blob(0.75 + S.hash(k, 1, 4) * 0.25, 0.06, 0.3 + k * 0.11, 0.1, 0, k % 3 ? [0.22, 0.21, 0.2] : gold, 0, 0, 0.8, 0.2); S.emblem(m, r, 0, 1.05, 0.4, 0.55, gold);
    },
    yard: (m, r) => {
      m.box(0, -1.2, 0, 2.1, 1.215, 2.0, [0.3, 0.24, 0.16]); for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) m.box(s * 1.03, 0, -0.9 + k * 0.6, 0.07, 0.42, 0.07, wood); m.box(s * 1.03, 0.28, 0, 0.045, 0.05, 1.85, wood); } for (let k = 0; k < 4; k++) m.box(-0.9 + k * 0.6, 0, -0.98, 0.07, 0.42, 0.07, wood); m.box(0, 0.28, -0.98, 1.85, 0.05, 0.045, wood);
      for (const [x, z] of [[-0.55, -0.4], [0.15, -0.55]]) { m.cone(x, 0, z, 0.05, 0.045, 1.0, 6, wood); m.box(x, 0.68, z, 0.6, 0.06, 0.06, wood); m.tube([[x, 0.38, z, 0.15, 0.12], [x, 0.6, z, 0.18, 0.14], [x, 0.84, z, 0.12, 0.1], [x, 0.86, z, 0, 0]], 8, [0.5, 0.38, 0.17]); m.blob(x, 0.98, z, 0.12, 1, [0.52, 0.4, 0.19]); }
      m.tube([[0.75, 0.62, 0.42, 0.34, 0.34], [0.75, 0.62, 0.5, 0.34, 0.34], [0.75, 0.62, 0.501, 0, 0]], 14, [0.6, 0.55, 0.42]); m.tube([[0.75, 0.62, 0.5, 0.2, 0.2], [0.75, 0.62, 0.51, 0.2, 0.2], [0.75, 0.62, 0.511, 0, 0]], 12, [0.5, 0.08, 0.05]); for (const s of [-1, 1]) m.box(0.75 + s * 0.24, 0, 0.4, 0.05, 0.75, 0.05, wood);
      m.box(-0.75, 0, 0.6, 0.5, 0.5, 0.08, wood); for (let k = 0; k < 4; k++) { m.cone(-0.93 + k * 0.12, 0.05, 0.68, 0.014, 0.014, 1.0, 5, wood); m.cone(-0.93 + k * 0.12, 1.05, 0.68, 0.03, 0, 0.14, 4, iron); } m.cone(-1.0, 0, -0.98, 0.03, 0.025, 1.75, 5, wood); flag(m, -1.0, 1.0, -0.98); S.emblem(m, r, 0, 0.7, -0.96, 0.5, gold);
    },
    smithy: (m, r) => {
      shelter(m, r, -0.1, -0.35, 1.8, 1.15, 1.15); m.box(-0.62, 0, -0.55, 0.62, 0.55, 0.6, blocks([0.24, 0.225, 0.21], 5)); m.box(-0.62, 0.55, -0.55, 0.42, 0.05, 0.4, [1.0, 0.42, 0.08], 2); m.cone(-0.62, 0.55, -0.72, 0.26, 0.15, 1.55, 8, blocks([0.26, 0.15, 0.1], 5));
      m.box(0.2, 0, -0.2, 0.2, 0.34, 0.2, wood); m.box(0.2, 0.34, -0.2, 0.44, 0.07, 0.17, iron); m.box(0.2, 0.41, -0.2, 0.34, 0.06, 0.13, iron); m.cone(0.48, 0.38, -0.2, 0.07, 0, 0.12, 6, iron); m.tube([[0.72, 0, 0.1, 0.17, 0.17], [0.72, 0.32, 0.1, 0.19, 0.19], [0.72, 0.31, 0.1, 0, 0]], 10, wood); for (let k = 0; k < 3; k++) m.box(-0.2 + k * 0.17, 0.62, -0.88, 0.05, 0.42, 0.03, iron); m.box(0, 1.0, -0.9, 0.8, 0.05, 0.05, wood); crate(m, 0.85, -0.7, 0.32, [0.26, 0.16, 0.07]); S.emblem(m, r, -0.1, 1.45, 0.3, 0.6, gold);
    },
    granary: (m, r) => {
      const c = { Human: [0.6, 0.5, 0.34], Elf: [0.55, 0.52, 0.42], Dwarf: [0.2, 0.205, 0.23], Orc: [0.2, 0.14, 0.09] }[r], roof = { Human: [0.3, 0.1, 0.05], Elf: [0.06, 0.16, 0.1], Dwarf: [0.14, 0.17, 0.17], Orc: [0.25, 0.09, 0.05] }[r];
      for (const [x, z, h] of [[-0.42, -0.2, 1.5], [0.48, -0.3, 1.25]]) { m.cone(x, -1.2, z, 0.52, 0.5, 1.4, 12, stone); m.cone(x, 0.2, z, 0.47, 0.45, h, 12, c); for (let k = 0; k < 3; k++) m.tube([[x, 0.35 + k * 0.42, z, 0.485, 0.485], [x, 0.4 + k * 0.42, z, 0.485, 0.485]], 12, wood); m.cone(x, 0.18 + h, z, 0.6, 0.02, 0.62, 12, roof); }
      m.box(-0.42, 0.2, 0.28, 0.3, 0.5, 0.06, [0.13, 0.065, 0.03]); for (let k = 0; k < 5; k++) { const x = 0.15 + (k % 3) * 0.25, z = 0.55 + Math.floor(k / 3) * 0.25; m.tube([[x, 0, z, 0.1, 0.1], [x, 0.16, z, 0.13, 0.12], [x, 0.3, z, 0.07, 0.07], [x, 0.34, z, 0.03, 0.03]], 8, [0.5, 0.4, 0.24]); } S.emblem(m, r, -0.42, 1.2, 0.3, 0.6, gold);
    },
    healer: (m, r) => {
      mass[r](m, 0, -0.2, 1.6, 1.2, 1.15, 1); door(m, 0, 0.42); for (const x of [-0.62, 0.62]) { m.box(x, -0.3, 0.75, 0.62, 0.42, 0.34, wood); for (let k = 0; k < 7; k++) m.blob(x - 0.22 + (k % 4) * 0.15, 0.17 + (k % 2) * 0.05, 0.68 + Math.floor(k / 4) * 0.14, 0.085, 0, k % 3 ? [0.08, 0.2, 0.05] : [0.5, 0.25, 0.55]); }
      m.box(0, 0.86, 0.45, 0.34, 0.34, 0.04, [0.85, 0.82, 0.74]); m.box(0, 0.98, 0.48, 0.24, 0.08, 0.03, [0.1, 0.42, 0.16]); m.box(0, 0.9, 0.48, 0.08, 0.24, 0.031, [0.1, 0.42, 0.16]);
    },
    tavern: (m, r) => {
      mass[r](m, -0.1, -0.3, 1.8, 1.15, 1.7, 2); door(m, -0.1, 0.31); m.box(0.95, 0, 0.35, 0.06, 1.5, 0.06, wood); m.box(0.8, 1.36, 0.35, 0.36, 0.05, 0.05, wood); m.box(0.74, 1.02, 0.35, 0.05, 0.3, 0.34, [0.45, 0.3, 0.12]); m.box(0.77, 1.08, 0.35, 0.04, 0.15, 0.13, gold);
      for (const x of [-0.7, 0.45]) { m.box(x, 0.28, 0.72, 0.55, 0.045, 0.32, wood); m.box(x, 0, 0.72, 0.08, 0.29, 0.08, wood); for (const s of [-1, 1]) m.box(x, 0.14, 0.72 + s * 0.27, 0.5, 0.04, 0.1, wood); for (const s of [-1, 1]) m.cone(x + s * 0.13, 0.325, 0.72, 0.035, 0.035, 0.09, 7, [0.55, 0.4, 0.16]); } m.tube([[-1.05, 0, 0.5, 0.14, 0.14], [-1.05, 0.2, 0.5, 0.18, 0.18], [-1.05, 0.4, 0.5, 0.14, 0.14], [-1.05, 0.4, 0.5, 0, 0]], 10, wood);
    },
    shrine: (m, r) => {
      for (let k = 0; k < 3; k++) m.box(0, -1.2 + k * 0.12, 0, 2.1 - k * 0.24, 1.3, 1.9 - k * 0.24, [0.46 + k * 0.03, 0.44 + k * 0.03, 0.39 + k * 0.03]); for (let k = 0; k < 8; k++) { const a = k * 0.7854 + 0.39; m.cone(Math.cos(a) * 0.62, 0.34, Math.sin(a) * 0.62, 0.075, 0.062, 1.15, 8, [0.62, 0.59, 0.52]); }
      m.tube([[0, 1.46, 0, 0.8, 0.8], [0, 1.58, 0, 0.8, 0.8], [0, 1.58, 0, 0.62, 0.62], [0, 1.85, 0, 0.5, 0.5], [0, 2.02, 0, 0.24, 0.24], [0, 2.07, 0, 0, 0]], 16, { Human: [0.5, 0.36, 0.1], Elf: [0.07, 0.2, 0.13], Dwarf: [0.2, 0.22, 0.24], Orc: [0.3, 0.1, 0.05] }[r]); m.cone(0, 0.34, 0, 0.2, 0.15, 0.4, 10, stone); m.blob(0, 0.86, 0, 0.13, 1, [1, 0.6, 0.2], 2, 0, 1.3, 0.1); S.emblem(m, r, 0, 2.05, 0, 0.9, gold);
    },
    library: (m, r) => {
      mass[r](m, 0, -0.2, 2.0, 1.3, 1.7, 2); door(m, 0, 0.47, [0.2, 0.1, 0.04]); for (const x of [-0.75, 0.75]) { m.cone(x, -0.3, 0.62, 0.1, 0.08, 1.75, 9, [0.6, 0.57, 0.5]); m.box(x, 1.45, 0.62, 0.26, 0.09, 0.26, [0.55, 0.52, 0.45]); } m.box(0, 1.54, 0.6, 1.85, 0.13, 0.32, [0.55, 0.52, 0.45]);
      m.box(-0.1, 1.12, 0.66, 0.22, 0.28, 0.03, [0.8, 0.77, 0.68], 0, 0); m.box(0.13, 1.12, 0.66, 0.22, 0.28, 0.03, [0.8, 0.77, 0.68]); m.box(0.015, 1.1, 0.65, 0.5, 0.32, 0.02, [0.35, 0.06, 0.05]);
    },
    bath: (m, r) => {
      m.box(0, -1.2, 0, 2.2, 1.32, 1.9, [0.42, 0.41, 0.38]); mass[r](m, -0.55, -0.35, 0.95, 1.0, 1.1, 1, r === 'Elf' ? 'roof' : 'flat'); m.box(0.42, 0.12, 0.12, 1.15, 0.16, 1.35, [0.55, 0.53, 0.48]); m.box(0.42, 0.285, 0.12, 0.93, 0.012, 1.13, [0.06, 0.32, 0.36]);
      for (const [x, z] of [[-0.12, -0.52], [0.96, -0.52], [-0.12, 0.76], [0.96, 0.76]]) m.cone(x, 0.12, z, 0.07, 0.055, 0.95, 8, [0.62, 0.59, 0.52]); for (const z of [-0.52, 0.76]) m.box(0.42, 1.07, z, 1.25, 0.08, 0.13, wood); for (const s of [-0.12, 0.42, 0.96]) m.box(s, 1.14, 0.12, 0.07, 0.06, 1.42, wood); door(m, -0.55, 0.17);
    },
    lighthouse: (m, r) => {
      m.cone(0, -1.4, 0, 0.8, 0.68, 1.6, 12, stone); const w = [0.72, 0.68, 0.6], c = { Human: [0.5, 0.09, 0.05], Elf: [0.08, 0.28, 0.2], Dwarf: [0.2, 0.22, 0.26], Orc: [0.34, 0.12, 0.05] }[r]; for (let k = 0; k < 6; k++) { const a = 0.58 - k * 0.045; m.cone(0, 0.2 + k * 0.5, 0, a, a - 0.045, 0.5, 14, k % 2 ? c : w); }
      m.tube([[0, 3.2, 0, 0.46, 0.46], [0, 3.28, 0, 0.46, 0.46], [0, 3.28, 0, 0, 0]], 14, iron); m.cone(0, 3.28, 0, 0.2, 0.2, 0.45, 10, [1, 0.8, 0.4], 2); for (let k = 0; k < 6; k++) { const a = k * 1.047; m.box(Math.cos(a) * 0.3, 3.28, Math.sin(a) * 0.3, 0.035, 0.48, 0.035, iron); m.box(Math.cos(a) * 0.42, 3.28, Math.sin(a) * 0.42, 0.025, 0.2, 0.025, iron); } m.cone(0, 3.74, 0, 0.42, 0.02, 0.4, 12, c); door(m, 0, 0.6); for (let k = 0; k < 3; k++) m.box(0, 1.2 + k * 0.7, 0.5 - k * 0.055, 0.14, 0.22, 0.05, glass, 2);
    },
    monument: (m, r) => {
      const c = [0.5, 0.48, 0.42]; for (let k = 0; k < 3; k++) m.box(0, -1.2 + k * 0.14, 0, 1.9 - k * 0.36, 1.32, 1.9 - k * 0.36, c.map(q => q * (0.9 + k * 0.08))); m.box(0, 0.4, 0, 0.62, 0.62, 0.62, c); m.box(0, 1.02, 0, 0.74, 0.08, 0.74, gold);
      if (r === 'Orc') { for (let k = 0; k < 6; k++) { const a = k * 1.047; m.pipe([[Math.cos(a) * 0.3, 1.1, Math.sin(a) * 0.3], [Math.cos(a) * 0.5, 1.7, Math.sin(a) * 0.5], [Math.cos(a) * 0.12, 2.5, Math.sin(a) * 0.12]], t => 0.09 * (1 - t * 0.8), 6, bone); } m.blob(0, 1.5, 0, 0.26, 1, [1, 0.45, 0.12], 2, 0, 1.3, 0.2); }
      else if (r === 'Elf') { m.pipe([[0, 1.1, 0], [0.22, 1.5, 0.1], [-0.18, 2.0, -0.08], [0, 2.6, 0]], t => 0.13 * (1 - t * 0.6), 8, gold); for (let k = 0; k < 9; k++) { const a = k * 0.7; m.blob(Math.cos(a) * 0.28, 1.9 + k * 0.09, Math.sin(a) * 0.28, 0.13, 0, [0.1, 0.34, 0.16]); } }
      else { const g = r === 'Dwarf' ? [0.24, 0.25, 0.27] : gold; m.cone(0, 1.1, 0, 0.17, 0.24, 0.62, 9, g); m.tube([[0, 1.7, 0, 0.27, 0.17], [0, 2.02, 0, 0.3, 0.18], [0, 2.18, 0, 0.1, 0.1], [0, 2.2, 0, 0, 0]], 10, g); m.blob(0, 2.33, 0, 0.14, 1, g, 0, 0, 1.1, 0.03); m.pipe([[0.28, 2.05, 0], [0.42, 2.3, 0.1], [0.44, 2.65, 0.12]], 0.06, 7, g); m.pipe([[-0.28, 2.05, 0], [-0.4, 1.75, 0.1], [-0.3, 1.55, 0.25]], 0.06, 7, g); m.cone(0.44, 2.35, 0.12, 0.022, 0.022, 0.75, 5, iron); }
      for (const x of [-0.75, 0.75]) for (const z of [-0.75, 0.75]) { m.cone(x, 0.12, z, 0.1, 0.12, 0.22, 8, stone); m.blob(x, 0.42, z, 0.14, 0, [0.09, 0.22, 0.05]); } S.emblem(m, r, 0, 0.75, 0.33, 0.6, gold);
    },
  };
  // Built the first time each one is needed.
  const later = (name, build) => Object.defineProperty(M, name, { configurable: true, enumerable: true, get() { const v = S.buildMesh(build); Object.defineProperty(M, name, { value: v, enumerable: true }); return v; } });
  const JEWELS = { mill: [[0, 2.98, 0, 0.22, 0], [0, 1.9, 0.62, 0.12, 1]], school: [[0, 2.12, -0.2, 0.2, 3]], market: [[-1.05, 1.24, 1.0, 0.13, 0], [1.05, 1.24, 1.0, 0.13, 1], [0, 1.8, 0, 0.18, 2]], granary: [[-0.42, 2.42, -0.2, 0.17, 4], [0.48, 2.17, -0.3, 0.17, 2]], shrine: [[0, 2.2, 0, 0.3, 3], [0, 1.0, 0, 0.26, 1]], lighthouse: [[0, 4.3, 0, 0.24, 1], [0, 3.52, 0, 0.3, 0]], monument: [[0, 2.6, 0, 0.22, 0], [0.33, 0.72, 0, 0.13, 1], [-0.33, 0.72, 0, 0.13, 2]], sawmill: [[-0.45, 1.62, -0.35, 0.13, 4]], smithy: [[-0.1, 1.75, -0.35, 0.14, 0]], mine: [[-0.36, 1.0, 0.36, 0.1, 1], [0.36, 1.0, 0.36, 0.1, 0], [0.85, 0.2, 0.6, 0.17, 2], [0.7, 0.16, 0.85, 0.13, 3], [-0.75, 0.55, -0.1, 0.2, 1]], yard: [[-1.0, 1.85, -0.98, 0.1, 0]], bath: [[-0.12, 1.2, 0.76, 0.1, 1], [0.96, 1.2, 0.76, 0.1, 1]] };
  for (const what in BUILD) for (const race of RACES) later(what + race, m => { BUILD[what](m, race); if (race === 'Dwarf') for (const g of JEWELS[what] || []) S.gem(m, ...g); });
  later('lamp', m => { m.cone(0, -0.2, 0, 0.07, 0.05, 0.3, 8, iron); m.cone(0, 0, 0, 0.028, 0.022, 1.35, 6, iron); m.box(0, 1.35, 0, 0.15, 0.2, 0.15, [0.75, 0.7, 0.55], 2); m.cone(0, 1.55, 0, 0.14, 0, 0.12, 4, iron); });
})();
