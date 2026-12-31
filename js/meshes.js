// The shapes of trees, houses, people and so on, built from simple parts.
// Each corner has: position, direction it faces, colour, colour rule, limb.
// Colour rules: 0 plain, 1 own tint, 2 window, 3 leaves, 4 crops, 5 skin, 6 hair, 7 glowing.
(() => {
  const S = Sandbox;
  const make = () => {
    const out = [];
    const tri = (pts, normals, color, kind = 0, limb = 0) => pts.forEach((p, k) => {
      const c = typeof color === 'function' ? color(p) : color; out.push(...p, ...normals[k], ...c, kind, limb);
    });
    const flat = (a, b, c, color, kind, limb) => {
      const u = b.map((v, i) => v - a[i]), v = c.map((w, i) => w - a[i]);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
      const m = n.map(k => k / l); tri([a, b, c], [m, m, m], color, kind, limb);
    };
    const quad = (a, b, c, d, color, kind, limb) => { flat(a, b, c, color, kind, limb); flat(a, c, d, color, kind, limb); };
    const box = (x, y, z, w, h, d, color, kind, limb, top = 1) => {
      const a = w / 2, b = d / 2, t = top, p = (i, j, k) => [x + i * a * (j ? t : 1), y + j * h, z + k * b * (j ? t : 1)];
      quad(p(-1,1,-1), p(-1,1,1), p(1,1,1), p(1,1,-1), color, kind, limb);
      quad(p(-1,0,1), p(1,0,1), p(1,1,1), p(-1,1,1), color, kind, limb); quad(p(1,0,-1), p(-1,0,-1), p(-1,1,-1), p(1,1,-1), color, kind, limb);
      quad(p(1,0,1), p(1,0,-1), p(1,1,-1), p(1,1,1), color, kind, limb); quad(p(-1,0,-1), p(-1,0,1), p(-1,1,1), p(-1,1,-1), color, kind, limb);
    };
    // A cone or tapered cylinder with smooth sides.
    const cone = (x, y, z, r0, r1, h, sides, color, kind, limb) => {
      for (let k = 0; k < sides; k++) {
        const at = (j, r, yy) => { const a = j / sides * Math.PI * 2; return [x + Math.cos(a) * r, yy, z + Math.sin(a) * r]; };
        const nn = j => { const a = j / sides * Math.PI * 2, s = (r0 - r1) / h, l = Math.hypot(1, s); return [Math.cos(a) / l, s / l, Math.sin(a) / l]; };
        const a = at(k, r0, y), b = at(k + 1, r0, y), c = at(k + 1, r1, y + h), d = at(k, r1, y + h);
        tri([b, a, d], [nn(k + 1), nn(k), nn(k)], color, kind, limb);
        if (r1 > 0) { tri([b, d, c], [nn(k + 1), nn(k), nn(k + 1)], color, kind, limb); flat([x, y + h, z], c, d, color, kind, limb); }
      }
    };
    // A lumpy ball.
    const blob = (x, y, z, r, detail, color, kind, limb, squash = 1, lump = 0.16) => {
      const t = (1 + Math.sqrt(5)) / 2;
      const v = [[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]];
      let faces = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(f => f.map(i => v[i]));
      const unit = p => { const l = Math.hypot(...p); return p.map(q => q / l); };
      for (let k = 0; k < detail; k++) faces = faces.flatMap(([a, b, c]) => {
        const m = (p, q) => unit(unit(p).map((w, i) => w + unit(q)[i])), ab = m(a, b), bc = m(b, c), ca = m(c, a);
        return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
      });
      for (const f of faces) {
        const n = f.map(unit), p = n.map(q => { const l = 1 + (S.noise(q[0] * 2 + x * 5 + 9, q[1] * 2 + q[2] * 3 + 9, 5) - 0.5) * 2 * lump; return [x + q[0] * r * l, y + q[1] * r * l * squash, z + q[2] * r * l]; });
        tri(p, n, color, kind, limb);
      }
    };
    // A smooth tube through a list of rings: [x, y, z, half-width, half-depth]. Good for bodies and limbs.
    const tube = (rings, sides, color, kind, limb) => {
      const row = rings.map((r, k) => {
        const a = rings[Math.max(k - 1, 0)], b = rings[Math.min(k + 1, rings.length - 1)];
        let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = d.map(v => v / l);
        let u = [1 - d[0] * d[0], -d[0] * d[1], -d[0] * d[2]]; if (Math.hypot(...u) < 0.15) u = [-d[1] * d[0] || 0, 1 - d[1] * d[1], -d[1] * d[2]];      // running sideways: measure from up instead
        const ul = Math.hypot(...u) || 1; u = u.map(v => v / ul);
        const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], out2 = [];
        const lean = ((a[3] + a[4]) - (b[3] + b[4])) / 2 / l;                // tilt the light on tapering parts
        for (let j = 0; j <= sides; j++) {
          const t = j / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = [0, 1, 2].map(q => r[q] + u[q] * c * r[3] + v[q] * s * r[4]);
          const n = [0, 1, 2].map(q => u[q] * c / Math.max(r[3], 0.02) + v[q] * s / Math.max(r[4], 0.02)), nl = Math.hypot(...n), m = n.map((q, w) => q / nl + d[w] * lean), ml = Math.hypot(...m);
          out2.push([p, m.map(q => q / ml)]);
        }
        return out2;
      });
      for (let k = 0; k + 1 < row.length; k++) for (let j = 0; j < sides; j++) {
        const [a, b, c, d] = [row[k][j], row[k][j + 1], row[k + 1][j + 1], row[k + 1][j]];
        if (rings[k][3] > 0) tri([a[0], b[0], c[0]], [a[1], b[1], c[1]], color, kind, limb);
        if (rings[k + 1][3] > 0) tri([a[0], c[0], d[0]], [a[1], c[1], d[1]], color, kind, limb);
      }
    };
    // A body part shaped like clay: rings [y, x, z, half-width, half-depth] from bottom to top, plus muscles pushed out
    // (or grooves pushed in): [x, y, z, reach x, reach y, reach z, amount]. focus puts more detail at the front.
    const sculpt = (rings, sides, rows, { bumps = [], color = [1, 1, 1], kind = 0, limb = 0, focus = 0, grow = 0 } = {}) => {
      const grid = [], top = rings.length - 1;
      for (let r = 0; r <= rows; r++) {
        const f = r / rows * top, k = Math.min(top - 1, Math.floor(f)), t = f - k, at = q => rings[S.clamp(q, 0, top)];
        const v = [0, 1, 2, 3, 4].map(c => { const a = at(k - 1)[c], b = at(k)[c], d = at(k + 1)[c], e = at(k + 2)[c]; return c === 0 ? b + (d - b) * t : b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); });
        const row = [];
        for (let j = 0; j <= sides; j++) {
          const a = j / sides * Math.PI * 2 - Math.PI, g = a - focus * Math.sin(a), s = Math.sin(g), c = Math.cos(g), rx = Math.max(0, v[3]), rz = Math.max(0, v[4]);
          const p = [v[1] + s * (rx + (rx > 0.004 ? grow : 0)), v[0], v[2] + c * (rz + (rz > 0.004 ? grow : 0))]; let push = 0, tone = 0;
          for (const b of bumps) { const w = Math.exp(-(((p[0] - b[0]) / b[3]) ** 2) - ((p[1] - b[1]) / b[4]) ** 2 - ((p[2] - b[2]) / b[5]) ** 2); push += w * b[6]; tone += w * Math.sign(b[6]) * (b[6] < 0 ? 1 : 0.6); }
          const l = Math.hypot(s / Math.max(rx, 0.01), c / Math.max(rz, 0.01)); p[0] += s / Math.max(rx, 0.01) / l * push; p[2] += c / Math.max(rz, 0.01) / l * push; p.tone = tone; row.push(p);
        }
        grid.push(row);
      }
      const normal = (r, j) => {
        const a = grid[Math.min(r + 1, rows)][j], b = grid[Math.max(r - 1, 0)][j], c = grid[r][(j + 1) % sides], d = grid[r][(j + sides - 1) % sides];
        const u = a.map((q, i) => q - b[i]), v = c.map((q, i) => q - d[i]), n = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]], l = Math.hypot(...n);
        return l > 1e-9 ? n.map(q => q / l) : [0, r > rows / 2 ? 1 : -1, 0];
      };
      const N = grid.map((row, r) => row.map((p, j) => normal(r, j % sides)));
      const paint = typeof color === 'function' ? color : () => color;
      const corner = (r, j) => { const p = grid[r][j], n = N[r][j]; out.push(p[0], p[1], p[2], n[0], n[1], n[2], ...paint(p, p.tone), kind, limb); };
      for (let r = 0; r < rows; r++) for (let j = 0; j < sides; j++) for (const [a, b] of [[r, j], [r, j + 1], [r + 1, j + 1], [r, j], [r + 1, j + 1], [r + 1, j]]) corner(a, b);
    };
    // A bendy tube through any path of points: ribs, vessels, bowels. r is a thickness or a function of 0..1.
    const pipe = (pts, r, sides, color, kind, limb) => {
      const len = Math.sqrt, dirs = pts.map((p, k) => { const a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)], d = b.map((v, i) => v - a[i]), l = len(d[0] ** 2 + d[1] ** 2 + d[2] ** 2) || 1; return d.map(v => v / l); });
      let u = Math.abs(dirs[0][1]) < 0.8 ? [0, 1, 0] : [1, 0, 0]; const rows = [];
      pts.forEach((p, k) => {
        const d = dirs[k], q = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = u.map((v, i) => v - d[i] * q); const l = Math.hypot(...u) || 1; u = u.map(v => v / l);
        const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], R = typeof r === 'function' ? r(k / (pts.length - 1)) : r, row = [];
        for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2, n = u.map((w, i) => w * Math.cos(a) + v[i] * Math.sin(a)); row.push([p.map((w, i) => w + n[i] * R), n]); }
        rows.push(row);
      });
      for (let k = 0; k + 1 < rows.length; k++) for (let j = 0; j < sides; j++) { const [a, b, c, d] = [rows[k][j], rows[k][j + 1], rows[k + 1][j + 1], rows[k + 1][j]]; tri([a[0], b[0], c[0]], [a[1], b[1], c[1]], color, kind, limb); tri([a[0], c[0], d[0]], [a[1], c[1], d[1]], color, kind, limb); }
    };
    return { out, tri, flat, quad, box, cone, blob, tube, sculpt, pipe };
  };
  const mesh = build => { const m = make(); build(m); return new Float32Array(m.out); };
  const bark = [0.13, 0.08, 0.045], wood = [0.17, 0.095, 0.045], stone = [0.3, 0.29, 0.27];
  const leaf = (lo, hi) => p => { const t = S.clamp((p[1] - lo) / (hi - lo), 0, 1); return [0.45 + t * 0.6, 0.45 + t * 0.6, 0.45 + t * 0.6]; };   // darker inside and below

  S.buildMesh = mesh;
  // A window, painted by the graphics chip (see 'pane' in shaders.js): two triangles that carry their own picture coordinates. a: which way it looks. style: 0 human, 1 elf, 2 dwarf, 3 orc.
  let panes = 0;
  S.pane = (m, x, y, z, a, w, h, style = 0) => { const c = Math.cos(a), s = Math.sin(a), own = 2 + style + Math.round(((panes++ * 0.618) % 1) * 56) / 64, at = (u, v) => m.out.push(x + c * (u - 0.5) * w, y + v * h, z - s * (u - 0.5) * w, s, 0, c, u, v, own, 2, 0); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at(u, v); };
  // A cut gem: six sharp faces up, six down. It glows a little at night. which: ruby, sapphire, emerald, amethyst, topaz.
  S.GEMS = [[0.62, 0.02, 0.05], [0.03, 0.12, 0.7], [0.02, 0.45, 0.16], [0.34, 0.05, 0.6], [0.75, 0.4, 0.03]];
  S.gem = (m, x, y, z, size, which = 0) => { const c = S.GEMS[((which % 5) + 5) % 5], P = [0, 1, 2, 3, 4, 5].map(k => [x + Math.cos(k * 1.047 + 0.3) * size * 0.55, y, z + Math.sin(k * 1.047 + 0.3) * size * 0.55]); for (let k = 0; k < 6; k++) { const a = P[k], b = P[(k + 1) % 6], v = 0.75 + (k * 37 % 7) * 0.12, q = c.map(e => e * v), p = c.map(e => e * v * 0.7); m.flat(b, a, [x, y + size, z], q, 2); m.flat(a, b, [x, y - size * 0.8, z], p, 2); } };
  S.MESHES = {
    pine: mesh(m => {
      m.cone(0, 0, 0, 0.11, 0.05, 1.2, 5, bark);
      for (let k = 0; k < 4; k++) m.cone(0, 0.42 + k * 0.48, 0, 0.72 - k * 0.15, k === 3 ? 0 : 0.14, 0.72, 8, leaf(0.3 + k * 0.42, 1.3 + k * 0.42), 3);
    }),
    pineFar: mesh(m => m.cone(0, 0.3, 0, 0.62, 0, 2.2, 5, leaf(0, 2.3), 3)),
    broad: mesh(m => {
      m.cone(0, 0, 0, 0.13, 0.08, 1.0, 5, bark);
      m.blob(0, 1.5, 0, 0.6, 1, leaf(0.8, 2.3), 3, 0, 0.95, 0.4);
      for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4, y = 1.15 + (k % 3) * 0.22; m.blob(Math.cos(a) * 0.46, y, Math.sin(a) * 0.46, 0.36 + (k % 2) * 0.07, 0, leaf(0.7, 2), 3, 0, 0.85, 0.35); }
      m.blob(0.1, 2.0, -0.05, 0.34, 0, leaf(0.8, 2.2), 3, 0, 0.9, 0.3);
    }),
    broadFar: mesh(m => m.blob(0, 1.25, 0, 0.85, 0, leaf(0.3, 2), 3, 0, 1, 0.2)),
    palm: mesh(m => {
      m.cone(0, 0, 0, 0.09, 0.06, 1.0, 5, [0.24, 0.17, 0.1]); m.cone(0.05, 0.95, 0, 0.07, 0.05, 0.9, 5, [0.24, 0.17, 0.1]);
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * 6.283, c = Math.cos(a), s = Math.sin(a), at = (r, y, w) => [0.05 + c * r - s * w, 1.85 + y, s * r + c * w];
        m.quad(at(0, 0, -0.05), at(0, 0, 0.05), at(0.55, 0.16, 0.14), at(0.55, 0.16, -0.14), [1, 1, 1], 3); m.flat(at(0.55, 0.16, -0.14), at(0.55, 0.16, 0.14), at(1.05, -0.3, 0), [0.85, 0.85, 0.85], 3);
      }
    }),
    bush: mesh(m => { m.blob(0, 0.26, 0, 0.36, 1, leaf(-0.1, 0.6), 3, 0, 0.85, 0.25); m.blob(0.28, 0.18, 0.12, 0.22, 0, leaf(-0.1, 0.5), 3, 0, 0.9, 0.2); }),
    bushFar: mesh(m => m.blob(0, 0.22, 0, 0.36, 0, leaf(-0.1, 0.6), 3, 0, 0.85, 0.2)),
    berries: mesh(m => { for (let k = 0; k < 9; k++) { const a = k * 2.4, y = 0.2 + (k % 4) * 0.1; m.blob(Math.cos(a) * 0.34, y, Math.sin(a) * 0.34, 0.045, 0, [0.4, 0.015, 0.035], 0, 0, 1, 0); } }),
    house: mesh(m => {
      m.box(0, -1.5, 0, 1.96, 1.65, 1.56, stone);
      m.box(0, 0.15, 0, 1.8, 0.95, 1.4, [0.78, 0.68, 0.52], 1);
      for (const x of [-0.88, 0, 0.88]) for (const z of [-0.7, 0.7]) if (x || z < 0) m.box(x, 0.15, z, 0.1, 0.95, 0.08, wood);
      for (const z of [-0.71, 0.71]) m.box(0, 1.02, z, 1.84, 0.1, 0.07, wood);
      const roof = [0.27, 0.095, 0.05], y = 1.06, top = 1.95, e = 0.95, L = 1.12;
      for (const s of [1, -1]) {
        for (let k = 0; k < 4; k++) {                        // overlapping rows of tiles
          const a = k / 4, b = (k + 1) / 4 + 0.03, z0 = s * e * (1 - a), z1 = s * e * (1 - b), y0 = S.mix(y - 0.12, top, a) + 0.05, y1 = S.mix(y - 0.12, top, b), c = roof.map(v => v * (0.85 + k * 0.1));
          s > 0 ? m.quad([-L, y0, z0], [L, y0, z0], [L, y1, z1], [-L, y1, z1], c) : m.quad([L, y0, z0], [-L, y0, z0], [-L, y1, z1], [L, y1, z1], c);
        }
        m.flat([s * 0.9, 1.08, s * 0.7], [s * 0.9, 1.08, -s * 0.7], [s * 0.9, 1.85, 0], [0.78, 0.68, 0.52], 1);
      }
      m.box(0, 0.12, 0.72, 0.36, 0.72, 0.05, [0.09, 0.045, 0.02]);
      for (const x of [-0.5, 0.5]) { S.pane(m, x, 0.44, 0.722, 0, 0.5, 0.42); }
      for (const x of [-0.5, 0.5]) S.pane(m, x, 0.44, -0.722, Math.PI, 0.5, 0.42); m.box(0, 1.9, 0, 2.3, 0.07, 0.11, [0.15, 0.06, 0.035]); for (const s of [-1, 1]) for (const q of [-1, 1]) m.quad([s * 1.125, 0.93, q * 0.97], [s * 1.125, 1.02, q * 0.99], [s * 1.125, 1.98, 0], [s * 1.125, 1.87, 0], wood);
      for (const s of [-1, 1]) { m.box(s * 0.21, 0.12, 0.735, 0.05, 0.76, 0.05, wood); for (const q of [-1, 1]) m.quad([s * 0.84, 0.2, q * 0.708], [s * 0.78, 0.2, q * 0.708], [s * 0.3, 0.98, q * 0.708], [s * 0.36, 0.98, q * 0.708], wood); } m.box(0, 0.84, 0.735, 0.48, 0.06, 0.06, wood); m.box(0.11, 0.42, 0.752, 0.03, 0.05, 0.02, [0.5, 0.36, 0.1]); m.box(0, -0.3, 0.86, 0.46, 0.4, 0.24, stone);
      S.pane(m, 0.907, 0.44, 0, Math.PI / 2, 0.5, 0.42); S.pane(m, -0.907, 0.44, 0, -Math.PI / 2, 0.5, 0.42); for (const s of [-1, 1]) S.pane(m, s * 0.907, 1.16, 0, s * Math.PI / 2, 0.3, 0.28);
      m.box(0.55, 1.2, -0.35, 0.28, 0.95, 0.28, stone);
    }),
    farm: mesh(m => {
      m.box(0, -1.6, 0, 2.3, 1.66, 2.3, [0.12, 0.07, 0.04]);
      for (let k = 0; k < 330; k++) {                      // wheat: a thin stalk, a leaf and a heavy ear that leans over
        const row = k % 11, x = (row - 5) * 0.205 + (S.hash(k, 1, 6) - 0.5) * 0.09, z = (Math.floor(k / 11) / 29 - 0.5) * 2.1 + (S.hash(k, 2, 6) - 0.5) * 0.07, a = S.hash(k, 3, 6) * 6.283, c = Math.cos(a), d = Math.sin(a), h = 0.5 + S.hash(k, 4, 6) * 0.16, t = 0.8 + S.hash(k, 5, 6) * 0.4, lx = c * 0.09, lz = d * 0.09;
        m.flat([x - d * 0.012, 0.04, z + c * 0.012], [x + d * 0.012, 0.04, z - c * 0.012], [x + lx * 0.5, h, z + lz * 0.5], [0.34 * t, 0.29 * t, 0.09 * t], 4); m.flat([x, 0.12, z], [x + d * 0.02, 0.2, z - c * 0.02], [x - lx * 1.6, 0.36, z - lz * 1.6], [0.26 * t, 0.27 * t, 0.07 * t], 4);
        m.quad([x + lx * 0.4, h - 0.03, z + lz * 0.4], [x + lx * 0.8 - d * 0.026, h + 0.08, z + lz * 0.8 + c * 0.026], [x + lx * 1.9, h + 0.17, z + lz * 1.9], [x + lx * 0.8 + d * 0.026, h + 0.08, z + lz * 0.8 - c * 0.026], [0.6 * t, 0.43 * t, 0.13 * t], 4);
      }
      for (const s of [-1, 1]) { m.box(0, 0.2, s * 1.2, 2.4, 0.05, 0.04, wood); m.box(s * 1.2, 0.2, 0, 0.04, 0.05, 2.4, wood); for (const t of [-1, 0, 1]) { m.box(t * 1.2, -0.3, s * 1.2, 0.07, 0.68, 0.07, wood); m.box(s * 1.2, -0.3, t * 1.2, 0.07, 0.68, 0.07, wood); } }
    }),
    well: mesh(m => {
      m.cone(0, -1, 0, 0.55, 0.52, 1.45, 10, stone); m.cone(0, 0.44, 0, 0.4, 0.4, 0.02, 10, [0.02, 0.08, 0.1]);
      for (const s of [-1, 1]) { m.box(s * 0.5, 0.3, 0, 0.08, 1.0, 0.08, wood); m.quad([-0.7, 1.2, s * 0.45], [0.7, 1.2, s * 0.45], [0.7, 1.6, 0], [-0.7, 1.6, 0], [0.26, 0.14, 0.06]); }
      m.box(0, 1.0, 0, 1.0, 0.06, 0.06, wood); m.box(0, 0.6, 0, 0.18, 0.18, 0.18, wood);
    }),
    spring: mesh(m => {
      m.cone(0, -0.2, 0, 0.62, 0.62, 0.27, 12, [0.04, 0.22, 0.26]);
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; m.blob(Math.cos(a) * 0.68, 0.03, Math.sin(a) * 0.68, 0.17 + (k % 3) * 0.05, 0, stone, 0, 0, 0.8, 0.3); }
    }),
    banner: mesh(m => {
      m.cone(0, -0.3, 0, 0.05, 0.035, 3.0, 5, wood); m.quad([0.03, 2.55, 0], [0.95, 2.45, 0.08], [0.95, 1.9, 0.08], [0.03, 1.85, 0], [1, 1, 1], 1);
    }),
    campfire: mesh(m => {
      for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; m.blob(Math.cos(a) * 0.38, 0.02, Math.sin(a) * 0.38, 0.1 + (k % 3) * 0.015, 0, stone, 0, 0, 0.8, 0.2); }
      m.cone(0, -0.1, 0, 0.32, 0.3, 0.12, 9, [0.03, 0.025, 0.02]); for (let k = 0; k < 3; k++) { const a = k * 2.1, c = Math.cos(a) * 0.24, s = Math.sin(a) * 0.24; m.tube([[-c, 0.05, -s, 0.045, 0.045], [c * 0.3, 0.16, s * 0.3, 0.04, 0.04]], 5, bark); }
    }),
    person: mesh(m => {
      const boots = [0.07, 0.04, 0.025], cloth = [0.1, 0.075, 0.055];
      for (const [s, limb] of [[-1, 1], [1, 2]]) { m.cone(s * 0.1, 0.1, 0, 0.075, 0.1, 0.72, 6, cloth, 0, limb); m.box(s * 0.1, 0, 0.04, 0.14, 0.13, 0.27, boots, 0, limb); }
      m.cone(0, 0.68, 0, 0.23, 0.15, 0.4, 8, [0.85, 0.85, 0.85], 1); m.cone(0, 1.02, 0, 0.155, 0.2, 0.36, 8, [1, 1, 1], 1); m.cone(0, 0.98, 0, 0.17, 0.17, 0.06, 8, boots);
      for (const [s, limb] of [[-1, 3], [1, 4]]) { m.cone(s * 0.245, 0.9, 0, 0.05, 0.075, 0.47, 6, [0.9, 0.9, 0.9], 1, limb); m.blob(s * 0.245, 0.86, 0, 0.06, 0, [1, 1, 1], 5, limb, 1, 0); }
      m.cone(0, 1.36, 0, 0.06, 0.06, 0.1, 6, [1, 1, 1], 5); m.blob(0, 1.57, 0, 0.145, 1, [1, 1, 1], 5, 0, 1.12, 0);
      m.blob(0, 1.62, -0.03, 0.158, 1, [1, 1, 1], 6, 0, 1, 0.08);
      for (const s of [-1, 1]) m.box(s * 0.05, 1.56, 0.135, 0.025, 0.03, 0.02, [0.01, 0.01, 0.01]);
    }),
    streak: mesh(m => m.box(0, 0, 0, 1, 1, 1, [1, 1, 1], 7)),
    marker: mesh(m => { m.cone(0, 0.5, 0, 0.26, 0, 0.0001, 4, [1, 1, 1], 7); m.cone(0, 0, 0, 0.001, 0.26, 0.5, 4, [1, 1, 1], 7); }),
    rock: mesh(m => m.blob(0, 0, 0, 1, 1, [0.09, 0.07, 0.06], 0, 0, 1, 0.4)),
  };
})();
