// The body, built from real proportions: seven heads tall, elbows at the navel, wrists at the hips, knees at a quarter.
// One master body is shaped for each people by moving its landmarks, so joints always bend in the right place.
(() => {
  const S = Sandbox, M = S.MESHES, mesh = S.buildMesh, W = [1, 1, 1], leather = [0.1, 0.055, 0.03], dark = [0.012, 0.01, 0.01];
  // Master landmarks (heights): knee .49, hip .90, elbow 1.10, shoulder 1.43, chin 1.545, top 1.80. One head = .255
  // knee, hip, shoulder, chin: heights. head, wide, deep, arm, limb: how many times bigger than the master.
  const SHAPE = S.BODY = {
    Human: { knee: 0.49, hip: 0.9, shoulder: 1.43, chin: 1.545, head: 1, wide: 1, deep: 1, arm: 1, limb: 1 },
    Elf:   { knee: 0.575, hip: 1.05, shoulder: 1.63, chin: 1.76, head: 0.98, wide: 0.88, deep: 0.88, arm: 1.13, limb: 0.86 },
    Dwarf: { knee: 0.27, hip: 0.5, shoulder: 0.985, chin: 1.06, head: 1.1, wide: 1.26, deep: 1.3, arm: 0.76, limb: 1.24 },
    Orc:   { knee: 0.5, hip: 0.92, shoulder: 1.55, chin: 1.6, head: 1.06, wide: 1.32, deep: 1.25, arm: 1.12, limb: 1.34 },
    Child: { knee: 0.3, hip: 0.56, shoulder: 0.94, chin: 1.03, head: 0.9, wide: 0.7, deep: 0.74, arm: 0.66, limb: 0.7 },
  };
  // "Elf~legs,arms,head,shoulders,muscle,belly" (each -4 to 4) becomes landmarks of its own.
  const shapes = new Map();
  S.shapeOf = key => {
    if (SHAPE[key]) return SHAPE[key]; if (shapes.has(key)) return shapes.get(key);
    const [name, mods] = key.split('~'), b = SHAPE[name]; if (!mods) return SHAPE.Human;
    const [legs, arms, head, shoulders, muscle, belly] = mods.split(',').map(v => v / 4), l = 1 + legs * 0.2, up = b.hip * (l - 1);
    const n = { knee: b.knee * l, hip: b.hip * l, shoulder: b.shoulder + up, chin: b.chin + up, head: b.head * (1 + head * 0.2), wide: b.wide * (1 + shoulders * 0.2 + Math.max(0, muscle) * 0.06), deep: b.deep * (1 + muscle * 0.1),
      arm: b.arm * (1 + arms * 0.2), limb: b.limb * (1 + muscle * 0.28), bone: b.limb * (1 + shoulders * 0.08), boneDeep: b.deep, belly, orc: name === 'Orc' };
    if (shapes.size > 400) shapes.clear(); shapes.set(key, n); return n;
  };
  S.jointsOf = key => { const b = S.shapeOf(key); return [b.knee, b.hip, b.shoulder - 0.33 * b.arm, b.shoulder]; };
  S.topOf = key => { const b = S.shapeOf(key); return b.chin + 0.255 * b.head; };
  const HEADGEAR = new Set(['hairShort', 'hairLong', 'hairBun', 'beard', 'beardLong', 'earsElf', 'orcFace', 'helmet', 'straw', 'noseBig', 'headOnly', 'crown']);
  const reshape = (data, b, name) => {
    const orc = b === SHAPE.Orc || b.orc, inner = name === 'xBones' || name === 'xBlood', soft = inner || name === 'xOrgans' ? 0 : b.belly || 0;
    if (inner && b.bone) b = { ...b, limb: b.bone, deep: b.boneDeep };      // muscles grow, bones do not
    const d = data.slice(), isHead = HEADGEAR.has(name), line = (y, ...at) => { for (let k = 0; k + 1 < at.length; k++) if (y <= at[k + 1][0] || k + 2 === at.length) return at[k][1] + (y - at[k][0]) / (at[k + 1][0] - at[k][0]) * (at[k + 1][1] - at[k][1]); };
    for (let i = 0; i < d.length; i += 11) {
      const x = d[i], y = d[i + 1], z = d[i + 2], limb = d[i + 10], s = Math.sign(x) || 1;
      if (isHead || (limb < 1 && y > 1.545)) { d[i] = x * b.head; d[i + 1] = b.chin + (y - 1.545) * b.head; d[i + 2] = z * b.head + (orc ? 0.05 : 0); }
      else if (limb > 2.5) { d[i] = s * (0.205 * b.wide + (Math.abs(x) - 0.205) * b.limb); d[i + 1] = b.shoulder - (1.43 - y) * b.arm; d[i + 2] = z * b.limb; }
      else if (limb > 0.5) { d[i] = s * (0.095 * b.wide + (Math.abs(x) - 0.095) * b.limb); d[i + 1] = y < 0.1 ? y * Math.min(1, b.limb) : line(y, [0.1, 0.1 * Math.min(1, b.limb)], [0.49, b.knee], [0.9, b.hip], [1.3, b.hip + 0.4]); d[i + 2] = z * b.limb; }
      else {
        const up = S.smooth(1.43, 1.545, y); d[i] = x * S.mix(b.wide, b.head, up); d[i + 1] = line(y, [0, 0], [0.9, b.hip], [1.43, b.shoulder], [1.545, b.chin], [1.8, b.chin + 0.255 * b.head]);
        const round = soft * Math.exp(-(((y - 1.06) / (y < 1.06 ? 0.2 : 0.13)) ** 2)); d[i] *= 1 + round * (soft > 0 ? 0.28 : 0.1);
        d[i + 2] = z * S.mix(b.deep, b.head, up) * (1 + round * (soft > 0 ? (z > 0 ? 0.95 : 0.1) : 0.16)) + (orc ? 0.05 * S.smooth(1.3, 1.545, y) : 0);
      }
    }
    return d;
  };

  // 'man|Dwarf' is made from 'man' the first time it is needed. Personal shapes are kept only for a while.
  const personal = new Map();
  S.getMesh = name => {
    if (M[name]) return M[name]; if (personal.has(name)) return personal.get(name);
    const [part, key] = name.split('|'), made = reshape(M[part], S.shapeOf(key), part);
    if (!key.includes('~')) return M[name] = made;
    if (personal.size >= 30) personal.delete(personal.keys().next().value);
    personal.set(name, made); return made;
  };

  // --- the master body ------------------------------------------------------------------
  const both = list => list.flatMap(b => b[0] ? [b, [-b[0], ...b.slice(1)]] : [b]);
  const TORSO = [[0.82, 0, 0, 0.06, 0.06], [0.86, 0, -0.004, 0.14, 0.1], [0.92, 0, -0.008, 0.166, 0.117], [0.99, 0, -0.002, 0.158, 0.106], [1.06, 0, 0.004, 0.142, 0.098], [1.14, 0, 0.004, 0.15, 0.104], [1.22, 0, 0, 0.168, 0.113], [1.3, 0, -0.002, 0.184, 0.117], [1.37, 0, -0.008, 0.19, 0.107], [1.425, 0, -0.014, 0.168, 0.09], [1.465, 0, -0.016, 0.104, 0.074], [1.5, 0, -0.012, 0.064, 0.066], [1.56, 0, 0, 0.055, 0.06]];
  const TORSO_F = TORSO.map(([y, x, z, rx, rz], k) => [y, x, z, rx * [1, 1.05, 1.06, 1, 0.88, 0.86, 0.87, 0.87, 0.85, 0.84, 0.84, 0.82, 0.84][k], rz * [1, 1.02, 1.03, 0.98, 0.9, 0.88, 0.92, 0.95, 0.9, 0.88, 0.88, 0.84, 0.84][k]]);
  const CORE = both([
    [0.078, 1.325, 0.1, 0.062, 0.042, 0.06, 0.02], [0.07, 1.263, 0.11, 0.07, 0.012, 0.05, -0.008], [0, 1.32, 0.11, 0.01, 0.07, 0.04, -0.011],                 // chest
    [0.034, 1.205, 0.11, 0.024, 0.022, 0.04, 0.009], [0.034, 1.145, 0.11, 0.024, 0.022, 0.04, 0.009], [0.034, 1.083, 0.11, 0.024, 0.024, 0.04, 0.009], [0.032, 1.0, 0.11, 0.028, 0.04, 0.04, 0.006], [0, 1.12, 0.11, 0.007, 0.12, 0.04, -0.007], [0, 1.045, 0.11, 0.009, 0.009, 0.03, -0.009],   // belly
    [0.13, 1.05, 0.05, 0.03, 0.05, 0.05, 0.009], [0.155, 1.19, 0.055, 0.02, 0.014, 0.04, 0.007], [0.16, 1.225, 0.05, 0.02, 0.013, 0.04, 0.007], [0.165, 1.26, 0.045, 0.02, 0.013, 0.04, 0.006],      // sides
    [0.15, 1.25, -0.05, 0.05, 0.08, 0.06, 0.014], [0.09, 1.34, -0.1, 0.05, 0.06, 0.04, 0.012], [0.06, 1.46, -0.05, 0.045, 0.035, 0.05, 0.014], [0, 1.2, -0.11, 0.014, 0.24, 0.05, -0.013], [0.035, 1.08, -0.1, 0.025, 0.1, 0.04, 0.008],                        // back
    [0.075, 0.93, -0.1, 0.06, 0.055, 0.06, 0.028], [0, 0.92, -0.12, 0.012, 0.05, 0.05, -0.012], [0.08, 1.448, 0.06, 0.07, 0.008, 0.05, 0.007], [0.045, 1.5, 0.04, 0.012, 0.05, 0.03, 0.006],                                    // seat, collarbone, neck
  ]);
  const BUST = both([[0.07, 1.29, 0.1, 0.05, 0.052, 0.06, 0.03]]);
  const ARM = s => [[0.845, s * 0.264, 0.018, 0.024, 0.03], [0.9, s * 0.26, 0.014, 0.027, 0.032], [0.97, s * 0.256, 0.006, 0.036, 0.039], [1.04, s * 0.251, 0, 0.044, 0.048], [1.1, s * 0.246, -0.006, 0.041, 0.045], [1.16, s * 0.241, -0.006, 0.042, 0.047], [1.25, s * 0.233, -0.004, 0.048, 0.055], [1.335, s * 0.221, -0.006, 0.052, 0.059], [1.39, s * 0.203, -0.01, 0.052, 0.056], [1.43, s * 0.177, -0.013, 0.041, 0.046], [1.452, s * 0.148, -0.015, 0.024, 0.034], [1.46, s * 0.13, -0.016, 0.004, 0.004]];
  const ARM_BUMPS = s => [[s * 0.25, 1.385, 0, 0.045, 0.055, 0.07, 0.014], [s * 0.24, 1.315, 0, 0.05, 0.012, 0.07, -0.005], [s * 0.225, 1.235, 0.05, 0.035, 0.05, 0.03, 0.013], [s * 0.235, 1.255, -0.055, 0.035, 0.06, 0.03, 0.011], [s * 0.285, 1.04, 0.015, 0.03, 0.055, 0.04, 0.007], [s * 0.225, 1.02, 0.01, 0.03, 0.05, 0.04, 0.006], [s * 0.246, 1.1, -0.05, 0.02, 0.015, 0.015, 0.006]];
  const LEG = s => [[0.075, s * 0.1, -0.006, 0.032, 0.042], [0.13, s * 0.1, -0.008, 0.031, 0.038], [0.22, s * 0.1, -0.012, 0.041, 0.047], [0.33, s * 0.101, -0.016, 0.054, 0.062], [0.41, s * 0.1, -0.01, 0.052, 0.059], [0.49, s * 0.098, 0.004, 0.051, 0.057], [0.57, s * 0.096, 0.005, 0.058, 0.066], [0.7, s * 0.094, 0.004, 0.073, 0.084], [0.82, s * 0.09, 0, 0.081, 0.094], [0.9, s * 0.086, -0.004, 0.076, 0.09], [0.96, s * 0.082, -0.006, 0.05, 0.06]];
  const LEG_BUMPS = s => [[s * 0.135, 0.68, 0.05, 0.035, 0.1, 0.05, 0.009], [s * 0.095, 0.72, 0.085, 0.03, 0.1, 0.03, 0.009], [s * 0.065, 0.575, 0.05, 0.025, 0.035, 0.035, 0.012], [s * 0.13, 0.57, 0.045, 0.022, 0.035, 0.035, 0.008], [s * 0.098, 0.492, 0.06, 0.024, 0.022, 0.02, 0.009], [s * 0.08, 0.36, -0.06, 0.028, 0.06, 0.035, 0.015], [s * 0.125, 0.37, -0.055, 0.025, 0.055, 0.035, 0.013], [s * 0.1, 0.35, -0.08, 0.006, 0.06, 0.03, -0.008], [s * 0.115, 0.68, -0.08, 0.025, 0.1, 0.03, 0.009], [s * 0.075, 0.68, -0.08, 0.025, 0.1, 0.03, 0.009], [s * 0.055, 0.08, 0, 0.015, 0.014, 0.015, 0.006], [s * 0.14, 0.075, -0.004, 0.015, 0.014, 0.015, 0.006]];
  const NECK_HEAD = f => [[1.545, 0, 0.05, 0, 0], [1.549, 0, 0.044, 0.026, 0.034], [1.568, 0, 0.03, 0.048 - f * 0.005, 0.058], [1.6, 0, 0.012, 0.065 - f * 0.006, 0.079], [1.64, 0, 0.002, 0.073 - f * 0.002, 0.092], [1.68, 0, -0.004, 0.0775, 0.099], [1.72, 0, -0.008, 0.079, 0.101], [1.757, 0, -0.01, 0.07, 0.091], [1.785, 0, -0.011, 0.047, 0.062], [1.797, 0, -0.011, 0.02, 0.028], [1.8, 0, -0.011, 0, 0]];
  const FACE = f => both([[0, 1.654, 0.1, 0.009, 0.02, 0.03, 0.009], [0, 1.632, 0.105, 0.0125, 0.011, 0.03, 0.019 - f * 0.003], [0.014, 1.627, 0.095, 0.008, 0.007, 0.02, 0.005], [0.033, 1.673, 0.09, 0.017, 0.0105, 0.03, -0.01], [0.034, 1.694, 0.09, 0.024, 0.007, 0.03, 0.006 - f * 0.003], [0.053, 1.649, 0.065, 0.02, 0.014, 0.03, 0.005], [0, 1.6, 0.09, 0.02, 0.0045, 0.03, 0.006], [0, 1.591, 0.09, 0.018, 0.005, 0.03, 0.006 + f * 0.001], [0, 1.5955, 0.1, 0.02, 0.002, 0.03, -0.004], [0, 1.563, 0.075, 0.02, 0.012, 0.03, 0.007 - f * 0.002], [0.045, 1.61, 0.06, 0.015, 0.015, 0.03, -0.003]]);

  const hand = (m, s, limb, color, kind, fine) => {                     // palm, four fingers and a thumb, a little curled
    const n = fine ? 8 : 4, x = s * 0.266;
    m.sculpt([[0.755, x, 0.026, 0.014, 0.036], [0.78, x, 0.024, 0.017, 0.041], [0.82, x, 0.02, 0.018, 0.037], [0.852, s * 0.264, 0.017, 0.021, 0.027]], fine ? 12 : 7, fine ? 6 : 3, { color, kind, limb });
    [[0.052, 0.072], [0.034, 0.088], [0.015, 0.084], [-0.004, 0.066]].forEach(([z, len], k) => { const r = 0.0098 - (k === 3 ? 0.0015 : 0); m.pipe([[x, 0.768, z], [x - s * 0.004, 0.768 - len * 0.5, z + 0.002], [x - s * 0.014, 0.768 - len * 0.86, z + 0.002], [x - s * 0.017, 0.768 - len, z + 0.002]], t => t > 0.95 ? r * 0.3 : r * (1 - t * 0.18), n, color, kind, limb); });
    m.pipe([[x, 0.825, 0.036], [x - s * 0.006, 0.79, 0.066], [x - s * 0.012, 0.757, 0.08], [x - s * 0.014, 0.746, 0.083]], t => t > 0.95 ? 0.004 : 0.0135 - t * 0.003, n, color, kind, limb);
  };
  const foot = (m, s, limb, color, kind, grow = 0, toes = false) => {
    const x = s * 0.1;
    m.tube([[x, 0.036, -0.077, 0, 0], [x, 0.038, -0.07, 0.022, 0.026], [x, 0.04, -0.045, 0.033, 0.038], [x, 0.05, 0, 0.034, 0.048], [x + s * 0.003, 0.038, 0.06, 0.04, 0.035], [x + s * 0.005, 0.024, 0.12, 0.046, 0.022], [x + s * 0.004, 0.018, toes ? 0.142 : 0.165, 0.042, 0.016], [x + s * 0.004, 0.016, toes ? 0.146 : 0.178, 0, 0]].map(r => r[3] ? [r[0], r[1], r[2], r[3] + grow, r[4] + grow] : r), 10, color, kind, limb);
    if (toes) for (let k = 0; k < 5; k++) { const tx = x + s * (-0.03 + k * 0.0165), z = 0.14 - k * 0.006; m.pipe([[tx, 0.019, z - 0.01], [tx, 0.017, z + 0.022], [tx, 0.014, z + 0.036 - k * 0.002], [tx, 0.013, z + 0.041 - k * 0.002]], t => (t > 0.95 ? 0.004 : 1) * (k ? 0.0088 : 0.0125), 8, color, kind, limb); }
  };
  const face = (m, f, fine) => {
    m.sculpt(NECK_HEAD(f), fine ? 40 : 20, fine ? 44 : 20, { bumps: FACE(f), focus: 0.62, kind: 5, color: p => { const lip = Math.exp(-((p[0] / 0.021) ** 2) - ((p[1] - 1.5955) / 0.007) ** 2) * (p[2] > 0.07 ? 1 : 0); return [1 - lip * 0.12, 1 - lip * (0.38 + f * 0.12), 1 - lip * (0.36 + f * 0.1)]; } });
    for (const s of [-1, 1]) {
      m.blob(s * 0.0325, 1.6735, 0.0725, 0.0125, 1, [0.55, 0.54, 0.51], 0, 0, 0.8, 0); m.blob(s * 0.0325, 1.6735, 0.0812, 0.0058, 1, [0.045, 0.03, 0.018], 0, 0, 1, 0);
      m.pipe([[s * 0.018, 1.674, 0.081], [s * 0.026, 1.6825, 0.0845], [s * 0.036, 1.683, 0.082], [s * 0.048, 1.674, 0.0725]], 0.0032, 4, [0.72, 0.66, 0.64], 5);                 // upper lid
      m.pipe([[s * 0.013, 1.697, 0.0935], [s * 0.028, 1.7015, 0.0915], [s * 0.044, 1.7, 0.083], [s * 0.054, 1.694, 0.073]], t => 0.0036 * (1 - t * 0.6) * (1 - f * 0.3), 4, W, 6);  // brow
      m.sculpt([[1.628, s * 0.079, -0.004, 0.003, 0.006], [1.645, s * 0.083, -0.007, 0.006, 0.013], [1.672, s * 0.086, -0.011, 0.008, 0.018], [1.688, s * 0.085, -0.012, 0.005, 0.014], [1.693, s * 0.083, -0.012, 0, 0]], 7, 6, { kind: 5, color: [0.95, 0.88, 0.87] });       // ear
    }
  };
  // Cloth hangs in folds, deeper towards the hem.
  const folds = (y, tall, deep) => Array.from({ length: 9 }, (_, k) => { const a = k * 0.785 + 0.2 + (k % 3) * 0.12; return [Math.sin(a) * 0.19, y, Math.cos(a) * 0.15, 0.028, tall, 0.03, deep * (k % 2 ? -1 : 1)]; });
  const softer = (list, k) => list.map(b => [...b.slice(0, 6), b[6] * k]);
  const shadeUp = (lo, hi) => p => { const v = 0.78 + 0.27 * S.clamp((p[1] - lo) / (hi - lo), 0, 1); return [v, v, v]; };
  const dressed = (female, { bare = false, skirt = false, low = false } = {}) => mesh(m => {
    // low: fewer triangles, for people a little further away
    if (low) { const full = m.sculpt; m.sculpt = (rings, sides, rows, o) => full(rings, Math.max(6, Math.round(sides * 0.6)), Math.max(1, Math.round(rows * 0.5)), o); }
    const T = female ? TORSO_F : TORSO, f = female ? 1 : 0;
    m.sculpt(bare ? T.slice(3) : T.slice(2, 12), 18, bare ? 24 : 16, bare ? { bumps: softer(CORE, 1.35), kind: 5, color: (p, tone) => { const v = S.clamp(1 + tone * 0.3, 0.62, 1.12); return [v, v * (0.97 + v * 0.03), v * (0.95 + v * 0.05)]; } } : { bumps: female ? [...softer(CORE, 0.3), ...BUST] : softer(CORE, 0.55), kind: 1, grow: 0.007, color: shadeUp(0.9, 1.4) });
    if (!bare) m.sculpt(T.slice(10), 10, 3, { kind: 5, color: [0.93, 0.9, 0.9] });
    const waist = T[3], hem = skirt ? [[0.34, 0, 0, 0.215, 0.2], [0.6, 0, 0, 0.198, 0.165], [0.84, 0, -0.002, 0.185, 0.136], [0.96, 0, 0, 0.16, 0.112], [1.04, 0, 0.003, T[4][3] + 0.01, T[4][4] + 0.01]] : [[0.74, 0, 0, 0.196, 0.142], [0.85, 0, -0.003, 0.186, 0.134], [0.94, 0, -0.003, 0.17, 0.122], [1.02, 0, 0.002, waist[3] - 0.004, waist[4] + 0.004]];
    if (!bare) m.sculpt(hem, 18, skirt ? 8 : 5, { kind: 1, color: p => { const v = p[1] < hem[0][0] + 0.03 ? 0.5 : 0.8; return [v, v, v]; }, bumps: folds(skirt ? 0.42 : 0.78, skirt ? 0.3 : 0.12, skirt ? 0.011 : 0.007) });
    m.sculpt([[0.985, 0, 0, waist[3] + 0.012, waist[4] + 0.012], [1.025, 0, 0.002, waist[3] + 0.004, waist[4] + 0.008]], 14, 1, { color: leather }); m.box(0, 0.985, waist[4] + 0.007, 0.042, 0.042, 0.012, [0.5, 0.36, 0.1]);
    if (bare) m.sculpt([[0.81, 0, 0, 0.05, 0.05], ...T.slice(1, 4), [1.01, 0, 0.001, T[3][3], T[3][4]]], 16, 6, { kind: 8, grow: 0.007 });
    if (bare) m.pipe([[-0.17, 1.42, 0.02], [-0.1, 1.36, 0.122], [0.02, 1.2, 0.13], [0.14, 1.04, 0.07]], 0.012, 5, leather);
    for (const [s, leg, arm] of [[-1, 1, 3], [1, 2, 4]]) {
      const girl = female ? 0.86 : 1, A = ARM(s).map(r => [r[0], r[1] * (female ? 0.93 : 1), r[2], r[3] * girl, r[4] * girl]), L = LEG(s).map(r => [r[0], r[1], r[2], r[3] * (female ? 0.94 : 1), r[4] * (female ? 0.94 : 1)]);
      m.sculpt(A, 9, 16, { bumps: softer(ARM_BUMPS(s), female ? 0.4 : 1), kind: 5, limb: arm });
      if (!bare) m.sculpt(A.slice(5), 10, 8, { bumps: softer(ARM_BUMPS(s), 0.6), kind: 1, limb: arm, grow: 0.008, color: shadeUp(1.1, 1.4) });
      if (low) m.tube([[s * 0.264, 0.69, 0.024, 0, 0], [s * 0.264, 0.7, 0.024, 0.014, 0.03], [s * 0.266, 0.79, 0.024, 0.017, 0.04], [s * 0.262, 0.855, 0.017, 0.022, 0.028]], 5, W, 5, arm); else hand(m, s * (female ? 0.94 : 1), arm, W, 5);
      m.sculpt(L.slice(3), 10, 11, { bumps: softer(LEG_BUMPS(s), 0.6), kind: 8, limb: leg, grow: 0.007 });
      m.sculpt([...L.slice(0, 3), [0.3, s * 0.101, -0.014, 0.054, 0.061], [0.325, s * 0.101, -0.014, 0.06, 0.067]], 10, 6, { color: leather, limb: leg, grow: 0.006 }); foot(m, s, leg, leather, 0, 0.005);
    }
    face(m, f);
  });
  M.man = dressed(false); M.manBare = dressed(false, { bare: true }); M.woman = dressed(true, { skirt: true }); M.womanWork = dressed(true);
  M.manRobe = dressed(false, { skirt: true }); M.manRobeLow = dressed(false, { skirt: true, low: true }); M.manLow = dressed(false, { low: true }); M.manBareLow = dressed(false, { bare: true, low: true }); M.womanLow = dressed(true, { skirt: true, low: true }); M.womanWorkLow = dressed(true, { low: true });
  M.personFar = mesh(m => {
    m.tube([[0, 0.76, 0, 0.18, 0.13], [0, 1.02, 0, 0.14, 0.1], [0, 1.38, 0, 0.19, 0.11], [0, 1.46, 0, 0.08, 0.07], [0, 1.55, 0, 0.05, 0.055]], 6, W, 1); m.blob(0, 1.67, 0, 0.086, 0, W, 5, 0, 1.4, 0); m.blob(0, 1.715, -0.022, 0.092, 0, W, 6, 0, 1, 0);
    for (const [s, leg, arm] of [[-1, 1, 3], [1, 2, 4]]) { m.tube([[s * 0.1, 0, 0, 0.045, 0.07], [s * 0.1, 0.12, 0, 0.035, 0.04], [s * 0.1, 0.35, 0, 0.056, 0.06], [s * 0.095, 0.88, 0, 0.082, 0.09]], 5, W, 8, leg); m.tube([[s * 0.266, 0.7, 0.02, 0.02, 0.03], [s * 0.25, 1.05, 0, 0.044, 0.046], [s * 0.21, 1.44, 0, 0.056, 0.056]], 4, W, 1, arm); }
  });

  // Hair, hats and tools were drawn for an earlier body: fit them to this one.
  const fit = (name, fn) => { const d = M[name]; for (let i = 0; i < d.length; i += 11) { const p = fn(d[i], d[i + 1], d[i + 2], d[i + 10]); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; } };
  for (const n of ['hairShort', 'hairLong', 'hairBun', 'beard', 'beardLong', 'earsElf', 'orcFace', 'helmet', 'straw']) fit(n, (x, y, z) => { const g = n.startsWith('beard') ? 1.1 : 1; return [x * 0.765 * g, 1.803 - (1.785 - y) * 0.8, z * 0.83 * g - 0.004 + (g > 1 ? 0.006 : 0)]; });
  for (const n of ['axe', 'pick', 'spear']) fit(n, (x, y, z) => [x + 0.012, y - 0.03, z + 0.02]);
  fit('pads', (x, y, z) => [x, y + 0.03, z]); fit('hood', (x, y, z) => [x, y * 1.035, z]); fit('basket', (x, y, z) => [x, y * 0.98, z]);
  M.noseBig = mesh(m => { m.blob(0, 1.632, 0.118, 0.021, 1, [0.98, 0.84, 0.82], 5, 0, 0.85, 0.1); });

  // Clothes and things that tell what someone does.
  M.apron = mesh(m => { const N = 12, top = 1.24, low = 0.62; for (let r = 0; r < 8; r++) for (let k = 0; k < N; k++) { const P = (i, j) => { const t = j / 8, y = S.mix(low, top, t), wide = y > 1.03 ? 0.62 : 1.05, a = (i / N - 0.5) * 2 * wide, fold = Math.sin(i * 1.9) * 0.006 * (1 - t), R = y > 1.03 ? [0.168, 0.131] : [0.214 - (y - low) * 0.1, 0.184 - (y - low) * 0.115]; return [Math.sin(a) * (R[0] + 0.012 + fold), y, Math.cos(a) * (R[1] + 0.012 + fold)]; }; const v = 0.86 + 0.14 * r / 8; m.quad(P(k, r), P(k + 1, r), P(k + 1, r + 1), P(k, r + 1), leather.map(c => c * 2.2 * v)); } for (const s of [-1, 1]) m.pipe([[s * 0.09, 1.23, 0.125], [s * 0.1, 1.38, 0.115], [s * 0.075, 1.475, 0.02], [0, 1.44, -0.1]], 0.008, 4, leather); });
  M.satchel = mesh(m => { m.pipe([[-0.13, 1.45, 0.02], [-0.04, 1.34, 0.135], [0.09, 1.14, 0.13], [0.185, 0.98, 0.03]], 0.011, 5, leather); m.pipe([[-0.13, 1.45, 0], [-0.03, 1.36, -0.125], [0.1, 1.14, -0.13], [0.185, 0.98, -0.02]], 0.011, 5, leather); m.box(0.215, 0.8, 0.01, 0.06, 0.17, 0.2, leather.map(c => c * 1.7)); m.box(0.232, 0.87, 0.01, 0.045, 0.11, 0.205, leather.map(c => c * 1.3)); m.box(0.256, 0.88, 0.01, 0.01, 0.03, 0.03, [0.5, 0.36, 0.1]); });
  M.armor = mesh(m => { m.sculpt(TORSO.slice(4, 11), 22, 14, { grow: 0.02, bumps: softer(CORE, 0.8), color: p => { const row = Math.floor(p[1] * 34), v = 0.75 + 0.5 * S.hash(row, Math.floor(Math.atan2(p[0], p[2]) * 9 + (row % 2) * 0.5), 3); return [0.2 * v, 0.21 * v, 0.23 * v]; } }); for (const s of [-1, 1]) m.blob(s * 0.215, 1.43, -0.01, 0.075, 2, [0.22, 0.23, 0.25], 0, 0, 0.7, 0); });
  M.necklace = mesh(m => { for (let k = 0; k < 15; k++) { const a = (k / 14 - 0.5) * 2.9; m.blob(Math.sin(a) * 0.082, 1.452 - Math.cos(a) * 0.05, Math.cos(a) * 0.1 - 0.0, 0.0085 + (k === 7 ? 0.009 : 0), 1, k % 2 ? [0.1, 0.3, 0.34] : [0.5, 0.36, 0.1], 0, 0, 1, 0); } });
  M.sash = mesh(m => { m.pipe([[-0.15, 1.44, 0.03], [-0.07, 1.36, 0.128], [0.04, 1.2, 0.135], [0.13, 1.06, 0.1], [0.17, 0.99, 0]], 0.022, 6, [1.5, 1.4, 1.3], 1); m.pipe([[-0.15, 1.44, 0], [-0.06, 1.34, -0.128], [0.06, 1.16, -0.125], [0.17, 0.99, 0]], 0.022, 6, [1.5, 1.4, 1.3], 1); });
  M.crown = mesh(m => { m.tube([[0, 1.752, -0.01, 0.088, 0.106], [0, 1.785, -0.01, 0.091, 0.109]], 18, [0.5, 0.36, 0.1]); for (let k = 0; k < 8; k++) { const a = k * 0.785; m.cone(Math.sin(a) * 0.09, 1.78, Math.cos(a) * 0.107 - 0.01, 0.017, 0, 0.045, 4, [0.5, 0.36, 0.1]); } m.blob(0, 1.772, 0.1, 0.011, 1, [0.5, 0.04, 0.05], 0, 0, 1, 0); });
  M.cane = mesh(m => { m.pipe([[0.285, 0.01, 0.1], [0.285, 0.5, 0.07], [0.28, 0.8, 0.045], [0.275, 0.86, 0.02], [0.27, 0.84, -0.02]], 0.011, 6, [0.13, 0.075, 0.035], 0, 0); });
  M.stool = mesh(m => { m.tube([[0, 0.4, -0.02, 0.17, 0.17], [0, 0.445, -0.02, 0.18, 0.18], [0, 0.45, -0.02, 0, 0]], 12, [0.19, 0.11, 0.055]); m.tube([[0, 0, -0.02, 0.17, 0.17], [0, 0.4, -0.02, 0.16, 0.16]], 12, [0.11, 0.065, 0.035]); });

  // Everything one person wears. The same person always looks the same.
  S.outfit = p => {
    const h = k => S.hash(p.id, k, 1), child = p.age < 13, b = p.body || {}, list = [], man = !p.female && p.age >= 18;
    const bare = man && (b.outfit ? b.outfit === 'bare' : p.race === 'Orc' ? h(10) < 0.6 : p.race !== 'Elf' && h(10) < 0.12);
    const dress = b.outfit ? b.outfit === 'dress' : p.female && h(11) < 0.6;
    list.push(bare ? 'manBare' : p.female ? (dress ? 'woman' : 'womanWork') : dress ? 'manRobe' : 'man');
    const hair = b.hairStyle || (p.female ? (h(6) < 0.6 ? 'hairLong' : 'hairBun') : p.race === 'Elf' ? 'hairLong' : 'hairShort'); if (hair !== 'none') list.push(hair);
    const beard = !man ? 'none' : b.beard || (p.race === 'Dwarf' ? 'beardLong' : p.race !== 'Elf' && h(7) < 0.5 ? 'beard' : 'none'); if (beard !== 'none') list.push(beard);
    if (b.ears ? b.ears === 'pointed' : p.race === 'Elf') list.push('earsElf'); if (p.race === 'Orc') list.push('orcFace'); if (p.race === 'Dwarf') list.push('noseBig');
    if (!child) { if (p.race === 'Orc' && h(8) < 0.6) list.push('pads'); if (p.mind === 'Warrior') list.push('shield'); }
    const usual = child ? 'none' : p.mind === 'Warrior' ? (p.race === 'Elf' ? 'none' : 'helmet') : !bare && (p.mind === 'Naturalist' || (p.race === 'Elf' && h(8) < 0.4)) ? 'hood' : p.race !== 'Orc' && p.mind === 'Planner' ? 'straw' : 'none';
    if ((b.hat || usual) !== 'none') list.push(b.hat || usual);
    if (!child && p.skill) {                                          // the work someone knows best shows in what they wear
      const best = Object.entries(p.skill).sort((x, y) => y[1] - x[1])[0], job = best && best[1] > 14 ? best[0] : '';
      if (p.leads) list.push(p.race === 'Orc' || (b.hat || usual) !== 'none' ? 'sash' : 'crown'); else if (!bare && job === 'fighting') list.push('armor'); else if (!bare && ['building', 'farming', 'mining', 'healing'].includes(job)) list.push('apron'); else if (['trade', 'hunting', 'forestry'].includes(job)) list.push('satchel'); else if (job === 'study') list.push('sash');
      if (p.female ? h(12) < 0.45 : p.race === 'Elf' && h(12) < 0.4) list.push('necklace'); if (p.age > S.RACES[p.race].life * 0.86 && p.race !== 'Orc') list.push('cane');
    }
    return list;
  };

  // --- inside the body, for the anatomy view ---------------------------------------------
  // The colour rule holds a number that says which organ a point belongs to.
  const ID = S.ORGAN = { brain: 1, heart: 2, lungs: 3, liver: 4, stomach: 5, bowels: 6, kidneys: 7, bladder: 8, bones: 9, muscles: 10, blood: 11 };
  const bone = [0.8, 0.735, 0.6], gristle = [0.6, 0.68, 0.72], arc = (n, fn) => Array.from({ length: n + 1 }, (_, k) => fn(k / n));
  M.xSkin = mesh(m => { m.sculpt(TORSO, 26, 34, { bumps: softer(CORE, 0.4) }); m.sculpt(NECK_HEAD(0), 26, 26, { bumps: FACE(0), focus: 0.5 }); for (const [s, l, a] of [[-1, 1, 3], [1, 2, 4]]) { m.sculpt(ARM(s), 16, 26, { bumps: softer(ARM_BUMPS(s), 0.5), limb: a }); m.sculpt(LEG(s), 18, 28, { bumps: softer(LEG_BUMPS(s), 0.5), limb: l }); hand(m, s, a, W, 0, true); foot(m, s, l, W, 0, 0, true); } });
  M.xMuscles = mesh(m => {
    // Red where a muscle swells, dark in the grooves, pale where it turns into tendon; fine fibres run along it.
    const meat = (ends = []) => (p, tone) => {
      let pale = 0; for (const e of ends) pale = Math.max(pale, Math.exp(-(((p[1] - e[0]) / e[1]) ** 2)));
      const fibre = 0.9 + 0.12 * Math.sin((p[0] * 1.6 + p[2]) * 420 + p[1] * 60), t = S.clamp(0.42 + tone * 0.85, 0.1, 1.2) * fibre; pale *= 0.62;
      return [S.mix(0.56, 0.62, pale) * t, S.mix(0.07, 0.44, pale) * t, S.mix(0.05, 0.34, pale) * t];
    };
    const strong = l => l.map(b => [...b.slice(0, 3), b[3] * 0.88, b[4] * 0.92, b[5], b[6] * (b[6] < 0 ? 1.7 : 1.5)]), k = { kind: ID.muscles };
    m.sculpt(TORSO, 56, 84, { ...k, bumps: strong(CORE), focus: 0.25, color: (p, tone) => { const mid = 0.3 * Math.exp(-((p[0] / 0.0055) ** 2)) * (p[2] > 0.04 && p[1] > 0.95 && p[1] < 1.4 ? 1 : 0), low = 1 - S.smooth(0.87, 0.95, p[1]), c = meat()(p, tone); return [S.mix(c[0], 0.6, Math.max(mid, low * 0.7)), S.mix(c[1], 0.5, mid) + low * 0.12, S.mix(c[2], 0.42, mid) + low * 0.1]; } });
    m.sculpt(NECK_HEAD(0), 44, 48, { ...k, bumps: FACE(0), focus: 0.55, color: (p, tone) => { const ring = Math.sin(Math.hypot((Math.abs(p[0]) - 0.033) * 1, p[1] - 1.673) * 420) * 0.5 + 0.5, skull = S.smooth(1.715, 1.745, p[1]), t = 0.75 + ring * 0.2 + tone * 0.2; return [S.mix(0.5, 0.72, skull) * t, S.mix(0.08, 0.6, skull) * t, S.mix(0.06, 0.48, skull) * t]; } });
    for (const s of [-1, 1]) { m.blob(s * 0.0325, 1.6735, 0.0745, 0.0135, 2, [0.75, 0.73, 0.68], ID.muscles, 0, 0.95, 0); m.blob(s * 0.0325, 1.6735, 0.084, 0.0062, 1, [0.05, 0.035, 0.02], ID.muscles, 0, 1, 0); }
    for (const [s, l, a] of [[-1, 1, 3], [1, 2, 4]]) { m.sculpt(ARM(s), 28, 60, { ...k, limb: a, bumps: strong(ARM_BUMPS(s)), color: meat([[0.85, 0.055], [1.1, 0.014], [1.305, 0.005]]) }); m.sculpt(LEG(s), 32, 74, { ...k, limb: l, bumps: strong(LEG_BUMPS(s)), color: meat([[0.1, 0.09], [0.49, 0.024], [0.22, 0.05]]) }); hand(m, s, a, [0.62, 0.36, 0.3], ID.muscles, true); foot(m, s, l, [0.6, 0.33, 0.27], ID.muscles, 0, true); }
  });
  M.xBones = mesh(m => {
    const B = ID.bones, long = (a, b, r, limb, n = 9) => m.pipe(arc(10, t => a.map((v, i) => v + (b[i] - v) * t)), t => r * (0.62 + 1.05 * Math.abs(t * 2 - 1) ** 4 + 0.12 * Math.abs(t * 2 - 1)), n, bone, B, limb), ball = (x, y, z, r, limb = 0, sq = 1) => m.blob(x, y, z, r, 2, bone, B, limb, sq, 0.04);
    // skull
    m.sculpt([[1.612, 0, 0.012, 0.03, 0.062], [1.64, 0, 0, 0.056, 0.084], [1.68, 0, -0.008, 0.066, 0.09], [1.72, 0, -0.012, 0.0715, 0.094], [1.757, 0, -0.012, 0.062, 0.083], [1.782, 0, -0.012, 0.04, 0.055], [1.792, 0, -0.012, 0, 0]], 32, 34, { kind: B, focus: 0.45, color: (p, tone) => { const eye = Math.hypot((Math.abs(p[0]) - 0.031) / 0.0175, (p[1] - 1.674) / 0.0155), nose = Math.hypot(p[0] / (0.012 * S.clamp((1.655 - p[1]) / 0.02, 0.15, 1)), (p[1] - 1.638) / 0.019); return p[2] > 0.03 && (eye < 1 || nose < 1) ? [0.05, 0.035, 0.025] : bone.map(v => v * (0.95 + tone * 0.1)); }, bumps: both([[0.031, 1.674, 0.08, 0.016, 0.014, 0.03, -0.016], [0.033, 1.696, 0.08, 0.024, 0.006, 0.03, 0.005], [0.052, 1.65, 0.06, 0.016, 0.009, 0.03, 0.008], [0, 1.658, 0.09, 0.008, 0.01, 0.02, 0.008]]) });
    m.pipe(arc(18, t => { const a = (t - 0.5) * 3.3, w = Math.abs(Math.sin(a)); return [Math.sin(a) * 0.052, 1.571 + w ** 5 * 0.062, Math.cos(a) * 0.052 + 0.032]; }), 0.0115, 9, bone, B);
    for (const y of [1.6015, 1.5895]) for (let k = -5; k <= 5; k++) { const a = k * 0.15; m.box(Math.sin(a) * 0.043, y - 0.0045, Math.cos(a) * 0.044 + 0.0405, 0.0058, 0.0095, 0.006, [0.86, 0.84, 0.78], B); }
    // spine: 24 vertebrae following the real S-curve
    const spine = y => -0.045 - 0.022 * Math.sin((y - 1.02) * 7.2) * S.smooth(0.95, 1.05, y) + 0.016 * S.smooth(1.42, 1.6, y);
    for (let k = 0; k < 24; k++) { const y = 0.985 + k * 0.0265, r = 0.021 - k * 0.00038, z = spine(y); m.tube([[0, y - 0.0095, z, r, r * 0.8], [0, y, z, r * 0.88, r * 0.7], [0, y + 0.0095, z, r, r * 0.8]], 9, bone, B); m.pipe([[0, y, z - 0.012], [0, y - 0.008, z - 0.036]], t => 0.0055 * (1 - t * 0.4), 5, bone, B); m.pipe([[-0.03 + k * 0.0004, y, z - 0.012], [0.03 - k * 0.0004, y, z - 0.012]], 0.0042, 5, bone, B); m.tube([[0, y + 0.0095, z, r * 0.9, r * 0.72], [0, y + 0.017, z, r * 0.9, r * 0.72]], 8, gristle, B); }
    // ribs: twelve pairs, joined to the breastbone by cartilage; the last two float
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) {
      const y0 = 1.437 - k * 0.0285, w = [0.062, 0.095, 0.115, 0.128, 0.137, 0.143, 0.146, 0.146, 0.142, 0.133, 0.118, 0.095][k], dz = [0.05, 0.068, 0.08, 0.088, 0.093, 0.096, 0.097, 0.095, 0.091, 0.085, 0.08, 0.07][k], z0 = spine(y0), end = k < 7 ? 0.93 : k < 10 ? 0.84 : k === 10 ? 0.6 : 0.42, drop = 0.055 + k * 0.004;
      const at = t => { const a = t * Math.PI; return [s * (0.02 + Math.sin(a) * w - 0.012 * t), y0 - Math.sin(t * Math.PI * 0.62) * drop, z0 * 0.4 - Math.cos(a) * dz - 0.004]; };
      m.pipe(arc(20, t => at(t * end)), 0.0058, 6, bone, B); if (k < 10) { const a = at(end), b = [s * 0.014, Math.max(1.225, 1.405 - k * 0.024), 0.097]; m.pipe(arc(5, t => [S.mix(a[0], b[0], t), S.mix(a[1], b[1], t ** 1.5), S.mix(a[2], b[2], t)]), 0.0052, 6, gristle, B); }
    }
    m.sculpt([[1.19, 0, 0.088, 0.004, 0.004], [1.225, 0, 0.095, 0.013, 0.006], [1.36, 0, 0.09, 0.016, 0.007], [1.385, 0, 0.084, 0.023, 0.008], [1.43, 0, 0.066, 0.025, 0.008], [1.435, 0, 0.064, 0, 0]], 12, 12, { color: bone, kind: B });
    // pelvis
    m.sculpt([[0.875, 0, -0.07, 0.008, 0.006], [0.92, 0, -0.082, 0.026, 0.011], [0.985, 0, -0.06, 0.042, 0.017]], 10, 6, { color: bone, kind: B });
    for (const s of [-1, 1]) {
      const wing = (u, v) => { const hump = Math.sin(Math.min(1, u * 1.12) * Math.PI) ** 0.7; return [s * (0.048 + u * 0.03 + v * (0.012 + 0.052 * Math.sin(u * Math.PI * 0.75))), 0.918 + v * (0.05 + 0.062 * hump), -0.068 + u * (0.062 + v * 0.058)]; };
      for (let u = 0; u < 12; u++) for (let v = 0; v < 5; v++) m.quad(wing(u / 12, v / 5), wing((u + 1) / 12, v / 5), wing((u + 1) / 12, (v + 1) / 5), wing(u / 12, (v + 1) / 5), bone, B);
      m.pipe(arc(12, t => wing(t, 1)), 0.008, 7, bone, B); m.pipe([[s * 0.078, 0.915, 0.0], [s * 0.05, 0.895, 0.045], [s * 0.012, 0.882, 0.06], [0, 0.88, 0.061]], 0.0105, 7, bone, B); m.pipe([[s * 0.075, 0.91, -0.02], [s * 0.058, 0.862, -0.028], [s * 0.04, 0.845, 0.0], [s * 0.014, 0.872, 0.052]], 0.0095, 7, bone, B); ball(s * 0.085, 0.915, 0, 0.026);
      // shoulder, arm, hand
      const a = s < 0 ? 3 : 4, l = s < 0 ? 1 : 2, X = s * 0.266;
      m.pipe([[s * 0.02, 1.428, 0.06], [s * 0.07, 1.436, 0.066], [s * 0.125, 1.446, 0.035], [s * 0.18, 1.452, 0.002]], 0.0078, 7, bone, B); m.pipe([[s * 0.075, 1.415, -0.1], [s * 0.13, 1.445, -0.085], [s * 0.185, 1.45, -0.02]], 0.008, 6, bone, B);
      m.flat([s * 0.06, 1.425, -0.092], [s * 0.165, 1.405, -0.06], [s * 0.085, 1.275, -0.108], bone, B); m.pipe([[s * 0.06, 1.425, -0.092], [s * 0.085, 1.275, -0.108], [s * 0.165, 1.405, -0.06], [s * 0.06, 1.425, -0.092]], 0.0055, 5, bone, B);
      ball(s * 0.193, 1.418, -0.008, 0.026, a); long([s * 0.203, 1.41, -0.008], [s * 0.244, 1.112, -0.006], 0.0145, a); long([s * 0.255, 1.092, 0.004], [s * 0.275, 0.858, 0.034], 0.0085, a, 7); long([s * 0.24, 1.108, -0.018], [s * 0.254, 0.858, 0.002], 0.0088, a, 7); ball(s * 0.241, 1.11, -0.022, 0.0135, a);
      for (let k = 0; k < 8; k++) m.blob(X + s * (k % 2 ? 0.004 : -0.004), 0.846 - Math.floor(k / 4) * 0.015, 0.003 + (k % 4) * 0.0105, 0.0078, 1, bone, B, a, 1, 0.1);
      [[0.052, 0.072], [0.034, 0.088], [0.015, 0.084], [-0.004, 0.066]].forEach(([z, len]) => { long([X, 0.826, 0.018 + (z - 0.024) * 0.6], [X, 0.776, z], 0.0045, a, 6); let y = 0.772; for (const f of [0.45, 0.3, 0.2]) { const e = y - len * f; long([X - s * (0.77 - y) * 0.12, y, z], [X - s * (0.77 - e) * 0.16, e + 0.002, z], 0.0042, a, 6); y = e; } }); long([X, 0.828, 0.036], [X - s * 0.006, 0.795, 0.062], 0.005, a, 6); long([X - s * 0.006, 0.792, 0.064], [X - s * 0.012, 0.768, 0.076], 0.0045, a, 6); long([X - s * 0.012, 0.765, 0.077], [X - s * 0.014, 0.75, 0.081], 0.004, a, 6);
      // leg, foot
      ball(s * 0.093, 0.912, 0, 0.022, l); long([s * 0.1, 0.908, 0], [s * 0.138, 0.878, -0.004], 0.015, l); m.pipe(arc(12, t => [s * S.mix(0.137, 0.098, t), S.mix(0.878, 0.515, t), Math.sin(t * 3.14) * 0.012 - 0.002]), t => 0.0135 + 0.014 * Math.max(0, t - 0.82) / 0.18, 10, bone, B, l); for (const e of [-1, 1]) ball(s * 0.098 + e * 0.018, 0.51, -0.006, 0.019, l); ball(s * 0.098, 0.512, 0.036, 0.0185, l, 1.1);
      long([s * 0.094, 0.487, 0.002], [s * 0.094, 0.088, -0.006], 0.0168, l); long([s * 0.128, 0.465, -0.014], [s * 0.128, 0.072, -0.016], 0.0078, l, 7); m.tube([[s * 0.098, 0.489, 0, 0.034, 0.024], [s * 0.098, 0.497, 0, 0.034, 0.024]], 12, gristle, B, l);
      ball(s * 0.1, 0.066, -0.004, 0.022, l, 0.8); m.tube([[s * 0.1, 0.034, -0.07, 0, 0], [s * 0.1, 0.034, -0.064, 0.018, 0.021], [s * 0.1, 0.045, -0.015, 0.017, 0.018], [s * 0.1, 0.05, 0.03, 0.022, 0.014]], 9, bone, B, l);
      for (let k = 0; k < 5; k++) { const tx = s * 0.1 + s * (-0.03 + k * 0.0165); long([s * 0.1 + (tx - s * 0.1) * 0.6, 0.046 - k * 0.003, 0.034], [tx, 0.02, 0.112 - k * 0.006], 0.0055, l, 6); long([tx, 0.019, 0.116 - k * 0.006], [tx, 0.016, 0.142 - k * 0.007], 0.0048, l, 6); long([tx, 0.015, 0.145 - k * 0.007], [tx, 0.013, 0.17 - k * 0.008], 0.0042, l, 6); }
    }
  });
  M.xOrgans = mesh(m => {
    // brain: folded surface with a groove down the middle, and the small brain behind
    m.sculpt([[1.665, 0, -0.012, 0.025, 0.04], [1.682, 0, -0.012, 0.055, 0.075], [1.715, 0, -0.013, 0.064, 0.084], [1.75, 0, -0.013, 0.055, 0.074], [1.775, 0, -0.013, 0.032, 0.045], [1.781, 0, -0.013, 0, 0]], 60, 40, { kind: ID.brain, bumps: [[0, 1.78, -0.013, 0.006, 0.03, 0.12, -0.012]], color: p => { const w = Math.sin(p[0] * 190 + Math.sin(p[1] * 160 + p[2] * 90) * 2.2) * Math.sin(p[2] * 150 + Math.sin(p[1] * 190) * 2), g = 0.62 + 0.38 * S.smooth(-0.35, 0.3, w); return [0.72 * g, 0.42 * g, 0.38 * g]; } }); m.blob(0, 1.662, -0.062, 0.028, 2, [0.6, 0.32, 0.28], ID.brain, 0, 0.75, 0.1); m.pipe([[0, 1.67, -0.03], [0, 1.6, -0.035]], 0.0095, 8, [0.74, 0.6, 0.45], ID.brain);
    // windpipe and lungs
    m.pipe(arc(26, t => [0, 1.565 - t * 0.2, 0.012 - t * 0.02]), t => 0.0098 + 0.0016 * Math.sin(t * 100), 9, [0.68, 0.6, 0.56], ID.lungs); for (const s of [-1, 1]) m.pipe([[0, 1.366, -0.008], [s * 0.028, 1.335, -0.012], [s * 0.05, 1.315, -0.01]], 0.0075, 7, [0.68, 0.6, 0.56], ID.lungs);
    for (const s of [-1, 1]) m.sculpt([[1.185, s * 0.088, -0.018, 0.03, 0.045], [1.2, s * 0.087, -0.012, 0.043, 0.066], [1.27, s * 0.08, -0.005, 0.047, 0.076], [1.34, s * 0.072, -0.008, 0.043, 0.067], [1.4, s * 0.056, -0.014, 0.03, 0.044], [1.432, s * 0.047, -0.018, 0.014, 0.02], [1.438, s * 0.047, -0.018, 0, 0]], 24, 28, { kind: ID.lungs, bumps: [[-0.045, 1.262, 0.05, 0.035, 0.035, 0.05, -0.018].map((v, i) => i === 0 ? 0.04 : v)], color: p => { const fold = Math.abs(p[1] - 1.29 - (p[2] + 0.02) * (s > 0 ? 0.6 : -0.45)) < 0.0035 ? 0.55 : 1, g = fold * (0.88 + 0.2 * S.noise(p[0] * 120 + 40, p[1] * 120 + p[2] * 80 + 40, 5)); return [0.68 * g, 0.3 * g, 0.29 * g]; } });
    // heart, a fist-sized muscle leaning to the body's left
    m.sculpt([[1.222, 0.044, 0.05, 0.003, 0.003], [1.235, 0.038, 0.048, 0.02, 0.018], [1.262, 0.025, 0.043, 0.034, 0.028], [1.29, 0.013, 0.036, 0.037, 0.03], [1.312, 0.006, 0.03, 0.029, 0.026], [1.324, 0.004, 0.026, 0.01, 0.01]], 20, 18, { kind: ID.heart, color: p => { const v = S.noise(p[0] * 200 + 9, p[1] * 90 + 9, 6) > 0.62 ? [0.72, 0.42, 0.16] : [0.52, 0.045, 0.04]; return v; } });
    m.pipe([[0.004, 1.31, 0.028], [-0.004, 1.352, 0.024], [0.006, 1.376, 0.01], [0.018, 1.365, -0.012], [0.02, 1.33, -0.026], [0.014, 1.2, -0.03]], 0.0098, 9, [0.62, 0.05, 0.04], ID.heart); m.pipe([[0.012, 1.31, 0.038], [0.018, 1.336, 0.03], [0.032, 1.342, 0.012]], 0.0085, 8, [0.1, 0.17, 0.5], ID.heart); m.pipe([[-0.022, 1.3, 0.026], [-0.024, 1.39, 0.012]], 0.0085, 8, [0.1, 0.17, 0.5], ID.heart);
    // liver, stomach, spleen
    m.sculpt([[1.105, -0.095, 0.02, 0.022, 0.03], [1.13, -0.072, 0.022, 0.057, 0.05], [1.16, -0.045, 0.022, 0.086, 0.06], [1.182, -0.052, 0.012, 0.074, 0.056], [1.197, -0.066, 0.004, 0.034, 0.034]], 22, 16, { kind: ID.liver, color: [0.3, 0.07, 0.045] }); m.blob(-0.05, 1.112, 0.055, 0.016, 2, [0.2, 0.3, 0.06], ID.liver, 0, 1.5, 0.05);
    m.pipe([[0, 1.36, -0.022], [0.004, 1.23, -0.02], [0.022, 1.19, -0.004]], 0.0068, 7, [0.66, 0.34, 0.28], ID.stomach); m.pipe([[0.04, 1.192, 0.0], [0.066, 1.178, 0.012], [0.078, 1.147, 0.028], [0.064, 1.115, 0.042], [0.03, 1.098, 0.048], [0, 1.102, 0.044], [-0.018, 1.11, 0.036]], t => [0.012, 0.031, 0.036, 0.033, 0.025, 0.016, 0.009][Math.round(t * 6)], 16, [0.7, 0.33, 0.27], ID.stomach); m.blob(0.108, 1.152, -0.03, 0.026, 2, [0.32, 0.06, 0.1], ID.stomach, 0, 1.5, 0.05);
    for (const s of [-1, 1]) { m.sculpt([[1.052, s * 0.062, -0.052, 0.003, 0.003], [1.062, s * 0.064, -0.052, 0.018, 0.015], [1.088, s * 0.062, -0.053, 0.019, 0.017], [1.112, s * 0.055, -0.054, 0.017, 0.015], [1.122, s * 0.053, -0.054, 0.003, 0.003]], 14, 12, { kind: ID.kidneys, bumps: [[s * 0.04, 1.088, -0.052, 0.012, 0.014, 0.03, -0.007]], color: [0.36, 0.055, 0.045] }); m.pipe([[s * 0.044, 1.085, -0.045], [s * 0.034, 1.0, -0.03], [s * 0.018, 0.92, 0.012]], 0.0034, 6, [0.75, 0.58, 0.2], ID.kidneys); }
    m.blob(0, 0.915, 0.03, 0.03, 2, [0.72, 0.48, 0.14], ID.bladder, 0, 0.85, 0.03);
    // bowels: the large one frames the small one
    m.pipe(arc(90, t => { const p = [[-0.092, 0.945, 0.045], [-0.102, 1.0, 0.04], [-0.1, 1.07, 0.036], [-0.07, 1.082, 0.058], [0, 1.062, 0.07], [0.07, 1.086, 0.056], [0.104, 1.075, 0.03], [0.104, 1.0, 0.032], [0.09, 0.945, 0.036], [0.05, 0.925, 0.03], [0.01, 0.93, -0.01], [0, 0.885, -0.03]], f = t * 11, k = Math.min(10, Math.floor(f)), u = f - k, q = u * u * (3 - 2 * u); return p[k].map((v, i) => S.mix(v, p[k + 1][i], i === 1 && k === 3 ? u : S.mix(u, q, 0.4))); }), t => 0.0185 * (0.88 + 0.16 * Math.abs(Math.sin(t * 72))) * (t > 0.86 ? 0.72 : 1), 11, [0.66, 0.31, 0.25], ID.bowels);
    m.pipe(arc(330, t => { const row = t * 7, k = Math.floor(row), u = row - k, side = k % 2 ? 1 - u : u, y = 1.047 - (k + S.smooth(0.8, 1, u)) * 0.0165; return [(side - 0.5) * 0.145 * (1 - (k - 3) ** 2 * 0.012), y + Math.sin(u * 28) * 0.0085, 0.06 + Math.cos(u * 28 + k) * 0.011]; }), 0.0098, 7, p => { const g = 0.9 + 0.15 * Math.sin(p[0] * 300); return [0.78 * g, 0.42 * g, 0.35 * g]; }, ID.bowels);
  });
  M.xBlood = mesh(m => {
    const red = [0.62, 0.04, 0.035], blue = [0.07, 0.14, 0.48], run = (pts, r, c, limb) => { const n = (pts.length - 1) * 5; m.pipe(arc(n, t => { const f = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), u = f - k, at = q => pts[S.clamp(q, 0, pts.length - 1)]; return [0, 1, 2].map(i => { const [a, b, d, e] = [at(k - 1)[i], at(k)[i], at(k + 1)[i], at(k + 2)[i]]; return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a))); }); }), t => r * (1 - t * 0.45), 6, c, ID.blood, limb); };
    run([[0.012, 1.24, -0.03], [0.008, 1.1, -0.03], [0.004, 1.0, -0.028]], 0.0085, red); run([[-0.018, 1.27, -0.026], [-0.014, 1.1, -0.03], [-0.012, 0.99, -0.028]], 0.0088, blue);
    for (const s of [-1, 1]) {
      const a = s < 0 ? 3 : 4, l = s < 0 ? 1 : 2;
      for (const [c, o] of [[red, 0], [blue, 0.009]]) {
        run([[s * 0.008, 1.38, 0.01], [s * (0.022 + o), 1.45, 0.014], [s * (0.03 + o), 1.55, 0.012], [s * (0.05 + o), 1.63, 0.0], [s * (0.07 + o * 0.5), 1.7, 0.01], [s * 0.066, 1.75, 0.03]], 0.0046, c); run([[s * 0.012, 1.385, 0.008], [s * 0.08, 1.425, 0.02], [s * 0.15, 1.415, 0.012], [s * 0.2, 1.38, 0.014]], 0.0052, c);
        run([[s * 0.2, 1.38, 0.014 + o], [s * (0.215 + o), 1.25, 0.022], [s * (0.238 + o), 1.1, 0.03], [s * (0.25 + o), 0.97, 0.03], [s * (0.26 + o), 0.85, 0.032], [s * 0.262, 0.79, 0.03]], 0.0046, c, a); run([[s * (0.236 + o), 1.1, 0.03], [s * (0.238 - o * 0.5), 0.98, 0.022], [s * 0.25, 0.86, 0.01], [s * 0.262, 0.79, 0.008]], 0.0035, c, a); for (let k = 0; k < 4; k++) run([[s * 0.262, 0.8, 0.022], [s * 0.262, 0.75, k * 0.018], [s * 0.256, 0.71, k * 0.018 - 0.002]], 0.002, c, a);
        run([[s * 0.004, 1.0, -0.028], [s * (0.04 + o), 0.955, 0.0], [s * (0.075 + o), 0.9, 0.035]], 0.0068, c); run([[s * (0.075 + o), 0.905, 0.035], [s * (0.082 + o), 0.74, 0.03], [s * (0.088 + o), 0.6, -0.005], [s * (0.095 + o), 0.48, -0.028], [s * (0.1 + o), 0.32, -0.028], [s * (0.108 + o), 0.12, -0.012], [s * 0.105, 0.05, 0.05], [s * 0.103, 0.03, 0.12]], 0.0062, c, l); run([[s * (0.08 + o), 0.8, 0.03], [s * (0.118 + o), 0.68, 0.03], [s * (0.13 + o), 0.55, 0.03]], 0.0034, c, l); run([[s * (0.096 + o), 0.46, -0.026], [s * (0.08 - o), 0.3, -0.02], [s * (0.078 - o * 0.5), 0.1, -0.012]], 0.0036, c, l);
      }
      run([[0.01, 1.095, -0.03], [s * 0.044, 1.09, -0.046]], 0.0044, red); run([[-0.012, 1.08, -0.03], [s * 0.044, 1.08, -0.044]], 0.0044, blue);
    }
  });
})();
