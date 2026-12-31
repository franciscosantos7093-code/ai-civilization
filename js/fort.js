// Every village guards its land with a fortress. Its people build the walls piece by piece, repair them,
// move them outwards when the village needs room, and rebuild them in stone and then higher, with towers.
(() => {
  const S = Sandbox, DAY = 60, near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  S.APART = 3.9;                                             // how far two buildings stand from each other, middle to middle
  S.FORTS = ['Wooden palisade', 'Stone walls', 'High walls with towers'];
  // The village looks in 40 directions. In every direction it picks how far out the wall should stand.
  const RAYS = 56, TURN = Math.PI * 2 / RAYS, FAR = 27;
  Object.assign(S.Sim.prototype, {
    // How far the wall is from the middle of the village, in the direction of this point.
    wallAt(f, x, z) { const t = (Math.atan2(z, x) / TURN + RAYS) % RAYS, a = Math.floor(t); return f.rad[a] + (f.rad[(a + 1) % RAYS] - f.rad[a]) * (t - a); },
    insideFort(v, i, by = 0) { const f = v.fort; if (!f || !f.rad) return true; const n = this.world.n, x = i % n - v.x, z = Math.floor(i / n) - v.z; return Math.hypot(x, z) < this.wallAt(f, x, z) - by; },
    // Too steep to climb: such a place needs no wall.
    cliff(i) { const h = this.world.heights, n = this.world.n; return Math.max(Math.abs(h[i + 1] - h[i - 1]), Math.abs(h[i + n] - h[i - n])) > 2.6; },
    // Can a piece of wall stand here? The sea, cliffs and buildings close the line by themselves.
    wallFits(i) { const w = this.world; return w.heights[i] > w.water + 0.15 && !this.cliff(i) && !this.bridge[i] && (this.obj[i] <= S.OBJ.BUSH || this.obj[i] === S.OBJ.FARM) && !this.wallHits([i]) && !this.atPier(i); },
    // Boathouses and piers stay open: the wall stops beside them, so ships can be loaded and nothing runs through the planks.
    atPier(i) {
      const n = this.world.n; if (!this.ports.piers) { const near = this.ports.piers = new Set(); for (let h = 0; h < n * n; h++) if (this.obj[h] === S.OBJ.HARBOUR) { const x = h % n, z = Math.floor(h / n), sea = this.waterBy(h, 6), a = sea < 0 ? 0 : Math.atan2(sea % n - x, Math.floor(sea / n) - z); for (let q = -0.5; q < 6; q += 0.5) this.area(x + Math.sin(a) * q, z + Math.cos(a) * q, 1.95, j => { near.add(j); }); } }
      return this.ports.piers.has(i);
    },
    // How many buildings a wall along these points would touch. Fields may be moved, homes may not.
    wallHits(cells) { const n = this.world.n; let hits = 0; for (const i of cells) for (let b = -2; b <= 2 && i; b++) for (let a = -2; a <= 2; a++) { const o = this.obj[i + a + b * n]; if (o > S.OBJ.BUSH && o !== S.OBJ.FARM && o !== S.OBJ.SPRING && o !== S.OBJ.WELL && o !== S.OBJ.HARBOUR) hits++; } return hits; },
    fortTier(v) { return (this.has(v, 'steel') || (this.has(v, 'towers') && v.rank >= 2)) ? 2 : this.has(v, 'masonry') ? 1 : 0; },
    // How far the houses of a village reach. A city that has outgrown its first circle looks further, counts everything, and walls all of it in.
    measure(k) {
      const v = this.villages[k], n = this.world.n; let far = 0; for (let i = 0; i < n * n; i++) if (this.owner[i] === k + 1 && this.pieced(i) && S.CIVIC_NAME[this.obj[i]] !== 'mine') { const d = Math.hypot(i % n - v.x, Math.floor(i / n) - v.z); if (d > far && d < 62) far = d; }
      const wide = Math.max(0, Math.min(40, Math.ceil(far - 22))); if (wide !== (v.wide || 0)) { v.wide = wide; this.surveys.delete(k); }
    },
    // Decide where the wall should run. Called once per council; only draws a new line when the village has outgrown the old one.
    planFort(k, here) {
      this.measure(k); this.untangle(k); const v = this.villages[k], w = this.world, n = w.n, old = v.fort; if (here < 5 || this.time < DAY * 0.6) return;
      const homes = []; this.area(v.x, v.z, 24 + (v.wide || 0), i => { const o = this.obj[i]; if (o <= S.OBJ.BUSH || o === S.OBJ.FARM || o === S.OBJ.HARBOUR || o === S.OBJ.SPRING || o === S.OBJ.WELL || S.CIVIC_NAME[o] === 'mine' || this.owner[i] !== k + 1) return; homes.push([i % n - v.x, Math.floor(i / n) - v.z]); });
      if (old && old.rad) {
        const tight = homes.filter(([x, z]) => Math.hypot(x, z) > this.wallAt(old, x, z) - 2.4).length, clash = this.wallHits(old.cells);
        if ((!tight && !clash) || (this.time - old.since < DAY * (clash ? 1.5 : 4))) { this.finishFort(k); return; }
      }
      // How far out the wall must stand at least, and how far it may go before it stands on a neighbour's land.
      const need = [], room = []; for (let a = 0; a < RAYS; a++) {
        const cx = Math.cos(a * TURN), cz = Math.sin(a * TURN); let q = 8, m = FAR + (v.wide || 0); for (const [x, z] of homes) { const along = x * cx + z * cz, side = Math.abs(x * cz - z * cx); if (along > 0 && side < 4) q = Math.max(q, along + Math.sqrt(16 - side * side)); }
        this.villages.forEach((o, j) => { if (j === k || !this.crowd(j)) return; const x = o.x - v.x, z = o.z - v.z, far = Math.hypot(x, z), c = (x * cx + z * cz) / far; if (far < 60 && c > 0.2) m = Math.min(m, Math.max(8, (far / 2 - 2) / c)); }); need.push(q); room.push(m);
      }
      // What a piece of wall costs at every place: buildings are forbidden, cliffs, water and height are bad, fields a little.
      const price = new Map(), home = w.heightAt(v.x, v.z), cost = (x, z) => {
        const gx = Math.round(x + v.x), gz = Math.round(z + v.z); if (gx < 3 || gz < 3 || gx > n - 4 || gz > n - 4) return 9; const i = gz * n + gx; let c = price.get(i); if (c !== undefined) return c; const h = w.heights[i];
        c = 0.25 + (this.wallHits([i]) ? 40 : 0) + (h <= w.water + 0.15 ? 1.1 : this.cliff(i) ? 2.6 : 0) + (w.river[i] ? 1.5 : 0) + Math.max(0, Math.abs(h - home) - 2) * 0.45 + this.steep(gx, gz, 1) * 0.35 + (this.atPier(i) ? 3 : 0) + (this.obj[i] === S.OBJ.FARM ? 1 : 0) + (this.owner[i] && this.owner[i] !== k + 1 && this.obj[i] > S.OBJ.BUSH ? 5 : 0) + (this.wall[i] && this.owner[i] !== k + 1 ? 4 : 0) - (this.wall[i] && this.owner[i] === k + 1 ? 0.2 : 0); price.set(i, c); return c; };
      // The cheapest closed line through all directions: every choice looks at what it means for the whole ring.
      const SPAN = 9, at = (a, s) => Math.min(FAR + 2 + (v.wide || 0), need[a] + s), piece = (a, s, t) => { const b = (a + 1) % RAYS, r = at(a, s), q = at(b, t); let c = Math.abs(r - q) * 0.75 + (r - q) ** 2 * 0.3 + (Math.abs(r - q) > 3.5 ? (Math.abs(r - q) - 3.5) * 2 : 0) + (r > room[a] ? (r - room[a]) * 1.5 : 0) + Math.max(0, s - 2) * 0.12 + (s < 1 ? 0.5 : 0); for (const g of [0, 0.2, 0.4, 0.6, 0.8]) { const e = r + (q - r) * g, d = (a + g) * TURN; c += cost(Math.cos(d) * e, Math.sin(d) * e) * Math.max(0.6, e * TURN / 5); } return c; };
      const table = need.map((q, a) => Array.from({ length: SPAN * SPAN }, (_, c) => piece(a, Math.floor(c / SPAN), c % SPAN))); let low = 1e9, best = null;
      for (let first = 0; first < SPAN; first++) { let sum = Array(SPAN).fill(1e9), from = []; sum[first] = 0; for (let a = 0; a < RAYS; a++) { const next = Array(SPAN).fill(1e9), way = Array(SPAN).fill(0); for (let s = 0; s < SPAN; s++) if (sum[s] < 1e8) for (let t = 0; t < SPAN; t++) { const c = sum[s] + table[a][s * SPAN + t]; if (c < next[t]) { next[t] = c; way[t] = s; } } sum = next; from.push(way); } if (sum[first] < low) { low = sum[first]; best = []; let s = first; for (let a = RAYS - 1; a >= 0; a--) { s = from[a][s]; best[a] = s; } } }
      if (!best) return; let points = best.map((s, a) => [Math.cos(a * TURN) * at(a, s), Math.sin(a * TURN) * at(a, s)]);
      // Fewer corners: leave a point out when the straight line passes close to it and touches nothing.
      const clear = (p, q) => { const m = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])); for (let g = 0; g <= m; g++) { const c = cost(p[0] + (q[0] - p[0]) * g / m, p[1] + (q[1] - p[1]) * g / m); if (c > 3) return false; } return true; }, line = []; let p = 0; line.push(points[0]);
      while (p < RAYS) { let q = p + 1; for (let r = p + 2; r <= Math.min(RAYS, p + 9); r++) { const A = points[p], B = points[r % RAYS], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let ok = clear(A, B); for (let m = p + 1; ok && m < r; m++) { const P = points[m]; if (Math.abs((P[0] - A[0]) * (B[1] - A[1]) - (P[1] - A[1]) * (B[0] - A[0])) / l > 1.7) ok = false; } if (!ok) break; q = r; } if (q < RAYS) line.push(points[q]); p = q; }
      // Lay the stones along the line. Each keeps its exact place, so the wall is straight in any direction.
      const cells = [], spots = [], seen = new Set(); line.forEach((A, q) => { const B = line[(q + 1) % line.length], m = Math.max(1, Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1])))); for (let g = 0; g < m; g++) { const x = v.x + A[0] + (B[0] - A[0]) * g / m, z = v.z + A[1] + (B[1] - A[1]) * g / m, i = Math.round(z) * n + Math.round(x); if (seen.has(i) || x < 2 || z < 2 || x > n - 3 || z > n - 3) continue; seen.add(i); cells.push(i); spots.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]); } });
      // Leave out short bits that would stand alone between the sea, a cliff or a harbour.
      const fits = cells.map(i => this.wallFits(i)), gone = new Set(), len = cells.length, start = fits.indexOf(false); if (start >= 0) for (let q = 0, run = []; q <= len; q++) { const c = (start + q) % len; if (q < len && fits[c]) run.push(c); else { if (run.length < 6) run.forEach(r => gone.add(r)); run = []; } }
      const keep = cells.map((_, q) => q).filter(q => fits[q] && !gone.has(q)), rad = []; for (let a = 0; a < RAYS; a++) rad.push(Math.round(at(a, best[a]) * 100) / 100);
      const set = new Set(keep.map(q => cells[q])), before = old ? [...old.cells, ...(old.old || [])] : []; v.fort = { rad, cells: keep.map(q => cells[q]), at: keep.map(q => spots[q]), gates: [], old: [...new Set(before)].filter(i => !set.has(i) && this.wall[i]), since: this.time, tier: old ? old.tier : this.fortTier(v), first: !old, done: false }; this.changed = true; this.setGates(k); this.finishFort(k);
      if (old && old.rad) this.log(`${v.name} needs more room: its fortress is being moved outwards.`); else if (!old) this.log(`${v.name} began to build a fortress.`);
    },
    // Gates go where the ways out cross the wall: to every side, to water, to the harbour, to fields and to neighbours.
    setGates(k) {
      const v = this.villages[k], f = v.fort, n = this.world.n, w = this.world, ring = new Set(f.cells), saved = new Map(), port = this.portOf(k), gates = new Set();
      for (const i of f.old) { saved.set(i, this.wall[i]); this.wall[i] = 0; } for (const i of f.cells) { saved.set(i, this.wall[i]); this.wall[i] = w.river[i] ? 2 : 1; }
      const open = goal => { if (this.route(v.x, v.z, goal, 66000)) return; for (const i of f.cells) if (this.wall[i] && !gates.has(i)) this.wall[i] = 0; const g = this.route(v.x, v.z, goal, 66000); for (const i of f.cells) if (!gates.has(i)) this.wall[i] = w.river[i] ? 2 : 1; if (!g) return;
        const path = [w.index(v.x, v.z), ...g.path]; for (let q = 1; q < path.length; q++) { const a = path[q - 1], b = path[q]; for (const c of ring.has(b) ? [b] : [Math.floor(a / n) * n + b % n, Math.floor(b / n) * n + a % n]) if (ring.has(c) && this.wall[c] === 1) { gates.add(c); this.wall[c] = 2; break; } } };
      const spot = (x, z) => i => near({ x, z }, i % n, Math.floor(i / n)) < 3;
      // A gate on every side where there is land outside.
      for (const a of [0, RAYS / 4, RAYS / 2, RAYS * 0.75]) { const cx = Math.cos(a * TURN), cz = Math.sin(a * TURN), r = f.rad[a]; let best = -1, low = 6; f.cells.forEach(i => { const e = Math.hypot(i % n - v.x - cx * r, Math.floor(i / n) - v.z - cz * r) + this.steep(i % n, Math.floor(i / n), 1) * 2; if (e < low && !w.river[i]) { low = e; best = i; } }); if (best >= 0) { let land = 0; this.area(S.clamp(v.x + cx * (r + 5), 2, 254), S.clamp(v.z + cz * (r + 5), 2, 254), 2, i => { if (this.walkable(i) && !this.cliff(i)) land++; }); if (land > 6) { gates.add(best); this.wall[best] = 2; } } }
      open(i => this.drinkable(i)); if (port) open(spot(port.x, port.z)); this.area(v.x, v.z, 24 + (v.wide || 0), i => { if (this.obj[i] === S.OBJ.FARM && this.owner[i] === k + 1) open(j => j === i); }); this.villages.forEach((o, j) => { if (j !== k && this.crowd(j) && near(v, o.x, o.z) < 90 && this.landAt(o.x, o.z) === this.landAt(v.x, v.z)) open(spot(o.x, o.z)); });
      for (const i of f.cells) if (this.road[i]) gates.add(i); for (const [i, was] of saved) this.wall[i] = was; f.gates = [...gates]; for (const i of f.cells) if (this.wall[i]) this.wall[i] = gates.has(i) || w.river[i] ? 2 : 1;
    },
    // The land of a village is gone: under water, or now a cliff. Whoever is left starts again on dry ground close by.
    drowned(k) {
      const v = this.villages[k], w = this.world, n = w.n, at = w.index(v.x, v.z), dry = w.heights[at] > w.water + 0.3 && !this.cliff(at), here = this.crowd(k); if (dry && (here || v.empty)) { if (here) v.empty = false; return; }
      const clear = () => { this.villages.forEach((o, j) => { if (j !== k) return; for (const i of o.fort ? [...o.fort.cells, ...(o.fort.old || [])] : []) this.wall[i] = this.grade[i] = 0; }); for (let i = 0; i < n * n; i++) if (this.wall[i] && this.owner[i] === k + 1) this.wall[i] = this.grade[i] = 0; v.fort = null; this.changed = true; };
      if (!here) { if (!v.empty) { v.empty = true; clear(); } return; }
      let sx = 0, sz = 0; const folk = this.people.filter(p => p.village === k && !p.aboard); if (!folk.length) return; for (const p of folk) { sx += p.x / folk.length; sz += p.z / folk.length; } const p = folk.sort((a, b) => near(a, sx, sz) - near(b, sx, sz))[0];
      const g = this.route(p.x, p.z, i => this.buildable(i) && this.steep(i % n, Math.floor(i / n), 4) < 3.5 && !this.villages.some((o, j) => j !== k && this.crowd(j) && near(o, i % n, Math.floor(i / n)) < 22), 30000) || this.route(p.x, p.z, i => this.buildable(i), 30000); if (!g) return;
      clear(); v.x = g.goal % n; v.z = Math.floor(g.goal / n); this.levelVillage(v); this.landChanged(); this.surveys.clear(); if (this.harbourChanged) this.harbourChanged(); for (const q of folk) { q.task = null; this.remember(q, `The land of ${v.name} was lost, so we started again.`); } this.say(`${v.name} lost its land. Its people started again close by.`);
    },
    // Two buildings too close to each other: one of them is taken down and built again where there is room. One per council.
    untangle(k) {
      const v = this.villages[k], n = this.world.n, list = []; this.area(v.x, v.z, 25 + (v.wide || 0), i => { if (this.owner[i] === k + 1 && this.pieced(i) && this.obj[i] !== S.OBJ.HARBOUR) list.push(i); });
      for (const i of list) for (const j of list) { if (i === j || this.obj[i] !== S.OBJ.HOUSE || Math.hypot(i % n - j % n, Math.floor(i / n) - Math.floor(j / n)) >= S.APART - 0.35) continue; const far = c => near(v, c % n, Math.floor(c / n)), g = this.route(v.x, v.z, c => far(c) >= 6.5 && far(c) < 21 + (v.wide || 0) && this.buildable(c) && this.insideFort(v, c, 3.4), 3000) || this.route(v.x, v.z, c => far(c) >= 6.5 && far(c) < 21 + (v.wide || 0) && this.buildable(c), 3000); if (!g) return;
        const grade = this.grade[i], to = g.goal; this.obj[i] = this.grade[i] = this.spin[i] = this.stock[i] = this.broken[i] = 0; this.build(to, S.OBJ.HOUSE, k); this.grade[to] = grade; for (const p of this.people) if (p.home === i) { p.home = to; if (p.task && p.task.goal === i) p.task = null; } this.surveys.clear(); return; }
    },
    // The next place where wall is missing, or still made the old way. -1: all done.
    missingWall(v) { const f = v.fort; if (!f) return -1; for (const i of f.cells) if (!this.wall[i] && this.wallFits(i)) return i; return -1; },
    nextWall(v) { const m = this.missingWall(v); if (m >= 0) return m; const f = v.fort, t = this.fortTier(v); if (!f) return -1; for (const i of f.cells) if (this.wall[i] && this.grade[i] < t && this.wallFits(i)) return i; return -1; },
    // Someone works on the wall: a few pieces, side by side.
    layWall(p, start) {
      const v = this.villages[p.village], f = v.fort; if (!f) return; const at = f.cells.indexOf(start); if (at < 0) return; const missing = this.missingWall(v) >= 0, t = missing ? Math.min(this.fortTier(v), f.tier) : this.fortTier(v), gates = new Set(f.gates); let left = Math.round((5 + (v.rank || 0) * 3) * S.RACES[p.race].build * (1 + this.craft(p, 'house') * 0.6)), done = 0;
      for (let q = 0; q < f.cells.length && left > 0; q++) { const i = f.cells[(at + q) % f.cells.length]; if (!this.wallFits(i) || (missing ? this.wall[i] : this.grade[i] >= t && this.wall[i])) continue; const wood = [0.55, 0.5, 0.6][t], gold = [0, 0.08, 0.2][t]; if (v.wood < wood || v.gold < gold) break; v.wood -= wood; v.gold -= gold;
        for (const q of this.close ? this.close(i % 257, Math.floor(i / 257), 1, true) : []) if (Math.round(q.x) === i % 257 && Math.round(q.z) === Math.floor(i / 257) && q !== p) { let to = -1, d = 9; this.area(q.x, q.z, 2.5, (j, e) => { if (e < d && j !== i && this.walkable(j) && !this.solid(j) && this.insideFort(v, j)) { d = e; to = j; } }); if (to >= 0) { q.x = to % 257; q.z = Math.floor(to / 257); q.task = null; } }       // nobody is walled in
        this.obj[i] = 0; this.stock[i] = 0; this.world.trees[i] = 0; this.wall[i] = gates.has(i) || this.road[i] || this.world.river[i] ? 2 : 1; this.area(i % 257, Math.floor(i / 257), 1.5, j => { this.world.trees[j] = 0; }); this.grade[i] = t; this.owner[i] = p.village + 1; left--; done++; }
      if (!done) return; this.changed = true; this.finishFort(p.village); if (Math.random() < 0.12) this.remember(p, `I worked on the walls of ${v.name}.`);
    },
    // Once the new line stands, the old one inside it is taken down and its wood used again.
    finishFort(k) {
      const v = this.villages[k], f = v.fort; if (!f) return;
      for (const i of [...f.cells, ...(f.old || [])]) if (this.wall[i] && (this.wallHits([i]) || this.atPier(i))) { this.wall[i] = this.grade[i] = 0; this.changed = true; }       // someone built right against it
      // Where the new line stands, the old one is taken down right away, so there are never two walls side by side.
      if (f.old && f.old.length && f.rad) { const n = this.world.n, part = i => Math.floor((Math.atan2(Math.floor(i / n) - v.z, i % n - v.x) / TURN + RAYS) % RAYS / 2), open = new Set(), any = new Set(); for (const i of f.cells) { any.add(part(i)); if (!this.wall[i] && this.wallFits(i)) open.add(part(i)); } const stay = []; let back = 0; for (const i of f.old) { if (open.has(part(i))) stay.push(i); else if (this.wall[i]) { this.wall[i] = this.grade[i] = 0; back++; } } if (back) { v.wood += back * 0.3; this.changed = true; } if (!stay.length) this.log(`The fortress of ${v.name} has grown.`); f.old = stay; }
      if (this.missingWall(v) >= 0) { f.done = false; return; }
      if (f.first) { f.first = false; this.say(`${v.name} finished its fortress.`); }
      f.done = true; const t = this.fortTier(v); if (t > f.tier && this.nextWall(v) < 0) { f.tier = t; this.say(`${v.name} now has ${S.FORTS[t].toLowerCase()}.`); this.tell(k, `Our fortress has ${S.FORTS[t].toLowerCase()} now.`); }
    },
    fortHolds(k) { const f = this.villages[k].fort; if (!f || !f.cells.length) return 0; let up = 0, all = 0, t = 0; for (const i of f.cells) if (this.wallFits(i)) { all++; if (this.wall[i]) { up++; t += this.grade[i]; } } return all && up / all > 0.8 ? 1 + t / up * 0.6 : 0; },
    // An army stands before the wall and breaks it. The defenders shoot from above.
    siege(a, band, dt) {
      const v = this.villages[a.from], o = this.villages[a.to], strong = this.fortHolds(a.to), might = band.reduce((t, p) => t + this.might(p), 0), guards = this.people.filter(p => p.village === a.to && p.age >= 14 && p.health > 40 && near(p, o.x, o.z) < 26).length;
      a.force = (a.force || 0) + might * dt / 60; if (Math.random() < dt * Math.min(1.2, guards * 0.09) * (1 + (this.survey(a.to).civic.tower || 0) * 0.4 + (this.survey(a.to).civic.castle || 0) * 0.5)) { const hit = band[Math.floor(Math.random() * band.length)]; hit.health -= 7 + Math.random() * 9; hit.cause = 'battle'; hit.fighting = this.time + 1; this.blasts.push({ x: hit.x, z: hit.z, t: 0.4, life: 0.4, size: 0.35, kind: 'dust' }); }
      if (a.force < 34 * strong) return; const p = band.sort((x, y) => near(x, o.x, o.z) - near(y, o.x, o.z))[0], n = this.world.n; let best = -1, d = 99; for (const i of o.fort.cells) { const e = this.wall[i] ? near(p, i % n, Math.floor(i / n)) : 99; if (e < d) { d = e; best = i; } }
      if (best >= 0) { const x = best % n, z = Math.floor(best / n); this.area(x, z, 2.3, i => { if (this.wall[i]) this.wall[i] = this.grade[i] = 0; }); this.blasts.push({ x, z, t: 1.5, life: 1.5, size: 3, kind: 'dust' }); this.changed = true; }
      a.phase = 'fight'; this.say(`${v.name} broke through the walls of ${o.name}.`);
    },
  });
})();
