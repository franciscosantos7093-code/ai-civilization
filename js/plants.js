// Trees and shrubs made of bark, branches and see-through sprays of leaves (kind 9: the colour holds the place on the leaf picture, limb the picture).
(() => {
  const S = Sandbox, M = S.MESHES, R = (k, j) => S.hash(k, j, 21), bark = [0.16, 0.115, 0.08], pale = [0.22, 0.18, 0.13];
  const later = (name, build) => Object.defineProperty(M, name, { configurable: true, enumerable: true, get() { const v = S.buildMesh(build); Object.defineProperty(M, name, { value: v, enumerable: true }); return v; } });
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
  // A flat spray. u and v are its two half-axes, heart is the middle of the crown (light falls on the crown as a whole).
  const card = (m, c, u, v, layer, heart, lit) => {
    const at = (a, b) => [0, 1, 2].map(i => c[i] + u[i] * a + v[i] * b), p = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], t = [[0, 0], [1, 0], [1, 1], [0, 1]], n = p.map(q => unit([q[0] - heart[0], (q[1] - heart[1]) * 0.8 + 0.25, q[2] - heart[2]]));
    for (const f of [[0, 1, 2], [0, 2, 3]]) for (const k of f) m.out.push(...p[k], ...n[k], t[k][0], t[k][1], lit(p[k]), 9, layer);
  };
  const crown = (m, count, heart, rx, ry, size, layer, seed) => {
    for (let k = 0; k < count; k++) {
      const y = 1 - 2 * (k + 0.5) / count, r = Math.sqrt(1 - y * y), a = k * 2.39996 + seed, d = 0.62 + 0.38 * R(k, seed), lump = 0.82 + 0.3 * S.noise(Math.cos(a) * r * 1.6 + 7, y * 1.6 + Math.sin(a) * r + 7, seed + 3), n = [Math.cos(a) * r, y, Math.sin(a) * r], c = [heart[0] + n[0] * rx * d * lump, heart[1] + n[1] * ry * d * lump, heart[2] + n[2] * rx * d * lump];
      const tilt = unit([n[0] + (R(k, 5) - 0.5) * 1.5, n[1] + (R(k, 6) - 0.5) * 1.5 + 0.2, n[2] + (R(k, 7) - 0.5) * 1.5]), u0 = unit(cross(tilt, Math.abs(tilt[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v0 = cross(tilt, u0), s = size * (0.75 + R(k, 8) * 0.5), q = R(k, 9) * 6.283, C = Math.cos(q) * s, D = Math.sin(q) * s;
      card(m, c, u0.map((w, i) => w * C + v0[i] * D), v0.map((w, i) => w * C - u0[i] * D), layer, heart, p => S.clamp(0.28 + 0.72 * Math.hypot((p[0] - heart[0]) / rx, (p[1] - heart[1]) / ry, (p[2] - heart[2]) / rx) * (0.72 + 0.28 * S.clamp((p[1] - heart[1]) / ry * 0.5 + 0.5, 0, 1)), 0.25, 1.1));
    }
  };
  const trunk = (m, sides, forks) => {
    m.pipe([[0, -0.3, 0], [0.01, 0, 0], [0.03, 0.55, 0.02], [-0.02, 1.05, 0.03], [0.02, 1.75, 0]], t => 0.15 * (1 - t * 0.72) + (t < 0.2 ? 0.05 : 0), sides, bark);
    for (let k = 0; k < forks; k++) { const a = k * 2.4 + 0.5, y = 0.72 + k * 0.13; m.pipe([[0, y, 0], [Math.cos(a) * 0.24, y + 0.25, Math.sin(a) * 0.24], [Math.cos(a) * 0.58, y + 0.5 + (k % 3) * 0.12, Math.sin(a) * 0.58]], t => 0.055 * (1 - t * 0.7), 5, bark); }
  };
  // A broad crown is a heap of smaller crowns, one at the end of each big branch.
  const LOBES = [[0, 2.05, 0, 0.55, 0.42], [0.55, 1.62, 0.12, 0.5, 0.36], [-0.3, 1.72, 0.52, 0.5, 0.38], [-0.52, 1.5, -0.2, 0.48, 0.34], [0.2, 1.66, -0.55, 0.52, 0.38], [0.36, 1.25, 0.52, 0.38, 0.26], [-0.42, 1.18, -0.56, 0.36, 0.25], [0.1, 1.6, 0.05, 0.55, 0.45]];
  const heap = (m, per, size) => LOBES.forEach(([x, y, z, rx, ry], k) => crown(m, Math.round(per * rx / 0.5), [x, y, z], rx, ry, size, 0, k + 1));
  later('oak', m => { trunk(m, 9, 6); heap(m, 19, 0.25); }); later('oakMid', m => { trunk(m, 5, 0); heap(m, 6, 0.4); });
  const spruce = (m, tiers, per, sides) => {
    m.cone(0, -0.3, 0, 0.1, 0.012, 2.95, sides, [0.1, 0.075, 0.055]);
    for (let k = 0; k < tiers; k++) for (let j = 0; j < per; j++) {
      const t = k / (tiers - 1), a = (j + (k % 2) * 0.5 + R(k, j) * 0.35) / per * 6.283 + k * 0.4, y = 0.42 + t ** 0.92 * 2.2 + R(j, k) * 0.05, len = (0.86 * (1 - t) ** 0.85 + 0.1) * (0.85 + R(k + 9, j) * 0.3), drop = 0.32 - t * 0.55, d = unit([Math.cos(a), -drop, Math.sin(a)]), side = unit(cross([0, 1, 0], d)), up = cross(d, side), roll = (R(j, k + 5) - 0.5) * 0.9, w = len * 0.4 + 0.05;
      card(m, [d[0] * len / 2, y + d[1] * len / 2, d[2] * len / 2], d.map(v => v * len / 2), side.map((v, i) => (v * Math.cos(roll) + up[i] * Math.sin(roll)) * w), 1, [0, y - 0.35, 0], p => S.clamp(0.35 + Math.hypot(p[0], p[2]) / len * 0.75, 0.3, 1.1));
    }
    for (const a of [0, 1.57]) card(m, [0, 2.72, 0], [0, 0.26, 0], [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], 1, [0, 2.4, 0], () => 1);
  };
  later('spruce', m => spruce(m, 15, 8, 7)); later('spruceMid', m => spruce(m, 8, 5, 4));
  later('palmTree', m => {
    m.pipe([[0, -0.3, 0], [0.02, 0.5, 0], [0.09, 1.15, 0.02], [0.2, 1.9, 0.03]], t => 0.095 - 0.035 * t + (Math.floor(t * 30) % 2) * 0.006, 8, pale); for (let k = 0; k < 4; k++) m.blob(0.2 + Math.cos(k * 1.7) * 0.09, 1.82, 0.03 + Math.sin(k * 1.7) * 0.09, 0.06, 0, [0.13, 0.08, 0.035], 0, 0, 1.1, 0);
    for (let k = 0; k < 13; k++) { const a = k * 2.4, c = Math.cos(a), s = Math.sin(a), rise = 0.5 - (k % 3) * 0.32; let p = [0.2, 1.9, 0.03], dy = rise; for (let j = 0; j < 3; j++) { const L = 0.38, q = [p[0] + c * L, p[1] + dy * L, p[2] + s * L]; const w = 0.24, u0 = j / 3, u1 = (j + 1) / 3, P = (b, z) => [b[0] - s * w * z, b[1] - Math.abs(z) * 0.07, b[2] + c * w * z];
      for (const z of [-1, 1]) { const v = [P(p, 0), P(q, 0), P(q, z), P(p, z)], tv = 0.5 + z * 0.5, T = [[u0, 0.5], [u1, 0.5], [u1, tv], [u0, tv]], n = unit([-c * dy - s * z * 0.5, 1, -s * dy + c * z * 0.5]); for (const f of [[0, 1, 2], [0, 2, 3]]) for (const i of f) m.out.push(...v[i], ...n, T[i][0], T[i][1], 0.75 + j * 0.12, 9, 2); } p = q; dy -= 0.62; } }
  });
  later('shrub', m => { crown(m, 26, [0, 0.24, 0], 0.4, 0.3, 0.2, 3, 5); }); later('shrubMid', m => crown(m, 9, [0, 0.22, 0], 0.36, 0.26, 0.28, 3, 5));
  // Boulders, and a fern for damp woods.
  for (let j = 0; j < 3; j++) later('boulder' + j, m => { m.blob(0, 0.12, 0, 0.5, 2, [1, 1, 1], 0, 0, 0.62 + j * 0.12, 0.3); if (j < 2) m.blob(0.46 - j * 0.9, 0.02, 0.24, 0.2, 1, [1, 1, 1], 0, 0, 0.7, 0.5); });
  later('fern', m => { for (let k = 0; k < 9; k++) { const a = k * 0.698 + R(k, 1) * 0.4, d = [Math.cos(a) * 0.2, 0.11 + R(k, 2) * 0.07, Math.sin(a) * 0.2]; card(m, d, d, [-Math.sin(a) * 0.1, 0.02, Math.cos(a) * 0.1], 2, [0, -0.3, 0], () => 0.9); } });
})();
