// Building by hand: checks a place and says what is wrong with it, lays streets, walls and bridges, moves things.
(() => {
  const S = Sandbox, near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  // What the Build tools can place. mesh: which shape the preview shows, for the people who own the land.
  S.HOMES = ['Wooden house', 'Stone house', 'Tall house'];
  S.PLAN_MESH = (sim, plan, race) => plan.what === 'house' ? (plan.grade ? 'home' + plan.grade + race : S.styleOf('house', race)) : plan.what === 'farm' || plan.what === 'well' ? S.styleOf(plan.what, race) : plan.what + race;
  Object.assign(S.Sim.prototype, {
    // Why something cannot stand here, in plain words. An empty answer means it can.
    whyNot(x, z, what, except = -1) {
      const w = this.world, n = w.n, i = z * n + x; if (x < 4 || z < 4 || x > n - 5 || z > n - 5) return 'Too close to the edge of the world.';
      const k = this.nearestVillage(x, z); if (k < 0) return 'Place a village first: every building belongs to one.';
      if (w.heights[i] <= w.water + (what === 'harbour' ? 0.15 : 0.6)) return what === 'harbour' ? 'Put it on the shore, not in the water.' : 'Too wet here.';
      if (what === 'harbour') { if (w.heights[i] - w.water > 3) return 'Too high above the water.'; if (this.waterBy(i, 4.5) < 0) return 'A harbour needs the open sea or a big lake beside it.'; }
      if (w.river[i]) return 'A river runs here.'; if (this.wall[i]) return 'A wall stands here.'; if (this.bridge[i]) return 'A bridge is here.';
      if (what !== 'harbour' && this.steep(x, z, 2) > (what === 'farm' ? 6 : 11)) return what === 'farm' ? 'Too steep for a field.' : 'This is a cliff. Nothing can stand on it.';       // on a hillside a flat step is dug first if (this.villages.some((v, j) => this.crowd(j) && near(v, x, z) < 3)) return 'Keep the village square open.';
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const j = i + a + b * n; if (j !== except && this.obj[j] > S.OBJ.BUSH) return 'Too close to another building.'; if (what !== 'harbour' && Math.abs(a) < 2 && Math.abs(b) < 2 && w.river[j]) return 'A river runs too close.'; }
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const j = i + a + b * n; if (what !== 'farm' && j !== except && x > 3 && z > 3 && a * a + b * b < S.APART * S.APART && this.pieced(j)) return 'Too close to another building.'; }
      if (near(this.villages[k], x, z) > 60) return `Too far from ${this.villages[k].name}, the nearest village.`; return '';
    },
    buildByHand(x, z, plan) {
      const why = this.whyNot(x, z, plan.what, plan.from ?? -1); if (why) return why; const i = this.world.index(x, z), k = this.nearestVillage(x, z), O = S.OBJ; let stock = -1;
      if (plan.from !== undefined) { stock = this.stock[plan.from]; for (const p of this.people) if (p.home === plan.from) p.home = i; this.obj[plan.from] = this.spin[plan.from] = this.stock[plan.from] = 0; }
      this.build(i, O[plan.what.toUpperCase()], k); this.grade[i] = plan.what === 'house' ? plan.grade || 0 : 0; this.spin[i] = plan.spin || 0; if (stock >= 0) this.stock[i] = stock; this.surveys.clear(); this.harbourChanged(); return '';
    },
    // The building closest to a point.
    buildingAt(x, z, reach = 2) { let best = -1, d = reach + 0.01; this.area(x, z, reach, (i, e) => { if (this.obj[i] > S.OBJ.BUSH && e < d) { d = e; best = i; } }); return best; },
    // Streets, walls and bridges are drawn point by point along the way your finger goes.
    lay(what, a, b, stroke) {
      const w = this.world, n = w.n, steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z), 1); let done = 0;
      for (let q = 0; q <= steps; q++) {
        const x = Math.round(a.x + (b.x - a.x) * q / steps), z = Math.round(a.z + (b.z - a.z) * q / steps), i = z * n + x; if (x < 2 || z < 2 || x > n - 3 || z > n - 3 || stroke.cells.has(i)) continue; const wet = w.heights[i] <= w.water + 0.1;
        if (what === 'bridge') { if (!wet || this.bridge[i]) continue; this.bridge[i] = 1; }
        else {
          if (wet && !this.bridge[i]) { stroke.wet = true; continue; } if (this.obj[i] > S.OBJ.BUSH) { stroke.full = true; continue; }
          if (what === 'street') { if (w.river[i]) continue; this.road[i] = 1; if (this.wall[i]) this.wall[i] = 2; } else { if (this.villages.some(v => near(v, x, z) < 2.5)) continue; this.wall[i] = this.road[i] || w.river[i] || stroke.cells.size % 14 === 7 ? 2 : 1; this.grade[i] = 1; }
          w.trees[i] = 0; if (this.obj[i]) this.obj[i] = 0;
        }
        stroke.cells.add(i); done++; this.changed = true;
      }
      return done;
    },
    // A finger draws a shaky line. Make it a straight bridge, one plank wide, with as few bends as the drawing really needs.
    straighten(cells) {
      const w = this.world, n = w.n, path = [...cells]; if (path.length < 3) return; const at = i => [i % n, Math.floor(i / n)], P = path.map(at), keep = new Set([0, P.length - 1]);
      const split = (a, b) => { const [x, z] = P[a], dx = P[b][0] - x, dz = P[b][1] - z, l = Math.hypot(dx, dz) || 1; let far = 3.2, best = -1; for (let q = a + 1; q < b; q++) { const d = Math.abs((P[q][0] - x) * dz - (P[q][1] - z) * dx) / l; if (d > far) { far = d; best = q; } } if (best > 0) { keep.add(best); split(a, best); split(best, b); } }; split(0, P.length - 1);
      const line = [], K = [...keep].sort((a, b) => a - b); for (let q = 1; q < K.length; q++) { const [a, b] = P[K[q - 1]], [c, d] = P[K[q]], m = Math.max(Math.abs(c - a), Math.abs(d - b), 1); for (let g = 0; g <= m; g++) line.push(Math.round(b + (d - b) * g / m) * n + Math.round(a + (c - a) * g / m)); }
      for (const i of cells) this.bridge[i] = 0; cells.clear(); for (const i of line) if (w.heights[i] <= w.water + 0.1) { this.bridge[i] = 1; cells.add(i); } this.tidyBridges(); for (const i of [...cells]) if (!this.bridge[i]) cells.delete(i); this.changed = true;
    },
    // Bridges from older saves were drawn as thick, shaky lines. Each one that has no real branches is drawn again as a clean line.
    neatBridges() {
      const n = this.world.n, B = this.bridge, ring = [1, n + 1, n, n - 1, -1, -n - 1, -n, -n + 1], done = new Set(), walk = s => { const from = new Map([[s, -1]]), q = [s]; for (let k = 0; k < q.length; k++) for (const d of ring) { const j = q[k] + d; if (B[j] && !from.has(j)) { from.set(j, q[k]); q.push(j); } } return { q, from }; };
      for (let i = 0; i < n * n; i++) { if (!B[i] || done.has(i)) continue; const all = walk(i).q; for (const j of all) done.add(j); if (all.length < 4 || !all.some(j => ring.filter(d => B[j + d]).length > 2)) continue;
        const a = all[all.length - 1], w = walk(a), b = w.q[w.q.length - 1], path = []; for (let j = b; j >= 0; j = w.from.get(j)) path.push(j); if (all.some(j => !path.some(p => Math.hypot(p % n - j % n, Math.floor(p / n) - Math.floor(j / n)) < 3.5))) continue;
        for (const j of all) B[j] = 0; this.straighten(new Set(path)); for (const j of path) done.add(j); for (let j = 0; j < n * n; j++) if (B[j]) done.has(j) || done.add(j); }
    },
    // Take away planks that lead nowhere new, so every bridge is a clean line. The way across always stays.
    tidyBridges() {
      const w = this.world, n = w.n, B = this.bridge, ring = [1, n + 1, n, n - 1, -1, -n - 1, -n, -n + 1], land = i => w.heights[i] > w.water + 0.1; let gone = 0;
      for (let round = 0; round < 12; round++) { let cut = 0; for (let i = n + 1; i < n * n - n - 1; i++) { if (!B[i]) continue; const on = ring.map(d => B[i + d] || land(i + d) ? 1 : 0), sum = on.reduce((a, b) => a + b, 0); if (sum < 2 || sum > 6 || ring.filter(d => B[i + d]).length < 2) continue; let groups = 0; for (let q = 0; q < 8; q++) if (on[q] && !on[(q + 7) % 8] && !(q % 2 === 1 && on[(q + 6) % 8] && false)) groups++;
        if (groups === 2) { for (let q = 0; q < 8; q += 2) if (on[q] && !on[q + 1] && on[(q + 2) % 8]) { groups--; } } if (groups === 1) { B[i] = 0; cut++; } } gone += cut; if (!cut) break; }
      if (gone) this.changed = true; return gone;
    },
    // Does a bridge lead from land to land?
    bridgeEnds(cells) { const w = this.world, n = w.n, ends = new Set(); this.findCoasts(); for (const i of cells) for (const d of [1, -1, n, -n, n + 1, n - 1, -n + 1, -n - 1]) if (!this.bridge[i + d] && w.heights[i + d] > w.water + 0.1) ends.add(i + d); let far = 0; const l = [...ends]; for (const a of l) for (const b of l) far = Math.max(far, Math.hypot(a % n - b % n, Math.floor(a / n) - Math.floor(b / n))); return far > 2.5; },
  });
})();
