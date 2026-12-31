// Ships: harbours, fishing, sea trade, settlers and armies that cross the water, storms and rescues.
// A ship first waits at the shore for its crew ('board'), sails its way, does its job, and mostly comes back.
(() => {
  const S = Sandbox, DEEP = 0.35, OPEN = 500;                       // OPEN: a sea needs at least this many points to sail on
  const near = (p, x, z) => Math.hypot(p.x - x, p.z - z), DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1];
  const NAMES = { Human: ['Merry Gull', 'Good Hope', 'Red Rose', 'North Wind', 'Old Anna', 'Morning Bell', 'Brave Heart', 'Silver Fish'], Elf: ['Starwater', 'White Swan', 'Moonleaf', 'Evening Song', 'Silver Wave', 'Dawnfeather'], Dwarf: ['Iron Barrel', 'Stone Goat', 'Deep Anvil', 'Copper Pot', 'Steady Hammer', 'Grey Badger'], Orc: ['Wave Biter', 'Black Tusk', 'Bone Drum', 'Storm Fang', 'Red Maw', 'Sea Boar'] };

  Object.assign(S.Sim.prototype, {
    // --- the shape of the coast ---
    // Give every piece of land and every sea a number, so "is it across the water?" is a quick question.
    findCoasts() {
      const w = this.world, n = w.n, count = n * n, land = this.land ||= new Int32Array(count), sea = this.sea ||= new Int32Array(count), q = this.queue; land.fill(0); sea.fill(0);
      this.landSize = [0]; this.seaSize = [0]; this.lanes = new Map(); this.ports = new Map(); this.coasts = new Map();
      for (const [mark, size, fits, step] of [[land, this.landSize, i => this.walkable(i), (a, b) => Math.abs(this.floor(a) - this.floor(b)) < 2.2], [sea, this.seaSize, i => w.heights[i] < w.water - DEEP, () => true]]) for (let s = 0; s < count; s++) {
        if (mark[s] || !fits(s)) continue; const id = size.length; let end = 1; q[0] = s; mark[s] = id;
        for (let k = 0; k < end; k++) { const i = q[k], x = i % n, z = (i / n) | 0; for (let d = 0; d < 8; d++) { const a = x + DX[d], b = z + DZ[d]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const j = b * n + a; if (!mark[j] && fits(j) && step(i, j)) { mark[j] = id; q[end++] = j; } } }
        size.push(end);
      }
    },
    landAt(x, z) { const w = this.world; return this.land[w.index(S.clamp(Math.round(x), 0, w.size), S.clamp(Math.round(z), 0, w.size))]; },
    openSea(i) { return this.sea[i] > 0 && this.seaSize[this.sea[i]] >= OPEN; },
    // The nearest water a ship can float on, next to a point on the shore.
    waterBy(i, reach = 5, only = 0) { const n = this.world.n; let best = -1, d = 99; this.area(i % n, Math.floor(i / n), reach, (j, e) => { if (e < d && this.openSea(j) && (!only || this.sea[j] === only)) { d = e; best = j; } }); return best; },
    // Could a harbour stand here?
    harbourFits(i) {
      const w = this.world, n = w.n, x = i % n, z = Math.floor(i / n), h = w.heights[i] - w.water; if (x < 4 || z < 4 || x > n - 5 || z > n - 5 || h < 0.15 || h > 3 || w.river[i] || this.road[i] || this.wall[i]) return false;
      if (this.villages.some(v => near(v, x, z) < 4.5)) return false;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (this.obj[i + a + b * n] > S.OBJ.BUSH) return false;
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (a * a + b * b < S.APART * S.APART && this.pieced(i + a + b * n)) return false;
      return this.waterBy(i, 4.5) >= 0;
    },
    // Where a village would build its harbour, or -1 when the sea is too far away.
    coast(k) {
      if (this.coasts.has(k)) return this.coasts.get(k); const v = this.villages[k], n = this.world.n;
      const g = this.route(v.x, v.z, i => near(v, i % n, Math.floor(i / n)) < 24 && this.harbourFits(i), 5000), at = g ? g.goal : -1; this.coasts.set(k, at); return at;
    },
    // The harbour of a village: the shore point and the water beside it.
    portOf(k) {
      if (this.ports.has(k)) return this.ports.get(k); const v = this.villages[k], n = this.world.n; let port = null;
      this.area(v.x, v.z, 25 + (v.wide || 0), i => { if (port || this.obj[i] !== S.OBJ.HARBOUR || this.owner[i] !== k + 1) return; const sea = this.waterBy(i, 6); if (sea >= 0) port = { i, x: i % n, z: Math.floor(i / n), sea }; });
      this.ports.set(k, port); return port;
    },
    harbourChanged() { if (this.ports) { this.ports.clear(); this.ports.piers = null; this.lanes.clear(); this.coasts.clear(); } },

    // --- the way over the water ---
    clearWater(a, b) { const n = this.world.n, ax = a % n, az = Math.floor(a / n), bx = b % n, bz = Math.floor(b / n), l = Math.ceil(Math.hypot(bx - ax, bz - az) * 2); for (let k = 0; k <= l; k++) { const x = ax + (bx - ax) * k / l, z = az + (bz - az) * k / l; if (!this.sea[Math.round(z) * n + Math.round(x)]) return false; } return true; },
    seaWay(a, b) {
      if (!this.sea[a] || this.sea[a] !== this.sea[b]) return null; const n = this.world.n, { from, mark, queue } = this, round = ++this.round; let found = false; queue[0] = a; mark[a] = round; from[a] = -1;
      for (let k = 0, end = 1; k < end && !found; k++) { const i = queue[k], x = i % n, z = (i / n) | 0; if (i === b) { found = true; break; } for (let d = 0; d < 8; d++) { const c = x + DX[d], e = z + DZ[d]; if (c < 0 || e < 0 || c >= n || e >= n) continue; const j = e * n + c; if (mark[j] !== round && this.sea[j]) { mark[j] = round; from[j] = i; queue[end++] = j; } } }
      if (!found) return null; const cells = []; for (let i = b; i !== -1; i = from[i]) cells.push(i); cells.reverse();
      const way = [cells[0]]; for (let k = 0; k < cells.length - 1;) { let j = Math.min(cells.length - 1, k + 60); while (j > k + 1 && !this.clearWater(cells[k], cells[j])) j -= j - k > 12 ? 4 : 1; way.push(cells[j]); k = j; }    // sail straight wherever the water is open
      const points = way.map(i => [i % n, Math.floor(i / n)]); let length = 0; for (let k = 1; k < points.length; k++) length += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
      return { points, length };
    },
    // The sea lane between two harbours. Worked out once, then remembered.
    lane(a, b) {
      const p = this.portOf(a), q = this.portOf(b); if (!p || !q) return null; const key = this.key(a, b);
      if (!this.lanes.has(key)) this.lanes.set(key, a < b ? this.seaWay(p.sea, q.sea) : this.seaWay(q.sea, p.sea)); const l = this.lanes.get(key); return l && { points: a < b ? l.points : [...l.points].reverse(), length: l.length };
    },
    // A place to go ashore near a target, and the path on foot from there.
    landing(x, z, sea, limit = 60000) {
      const n = this.world.n, g = this.route(x, z, i => this.waterBy(i, 3, sea) >= 0 && !this.solid(i), limit); if (!g) return null;
      const target = this.world.index(Math.round(x), Math.round(z)); return { i: g.goal, x: g.goal % n, z: Math.floor(g.goal / n), sea: this.waterBy(g.goal, 3, sea), way: [...g.path.slice(0, -1).reverse(), target] };
    },
    canReach(k, j) { if (this.reachable(k, j)) return true; const p = this.portOf(k), o = this.villages[j]; return !!p && !!this.landing(o.x, o.z, this.sea[p.sea]); },

    // --- setting out ---
    launch({ job, from, start, end, way, crew, cargo = {}, to = -1, tags = {}, then = null, path = null, small = false }) {
      const n = this.world.n, v = this.villages[from], names = NAMES[v.race], taken = this.ships.filter(s => s.from === from).map(s => s.name), free = names.filter(q => !taken.includes(q));
      const ship = { id: this.nextId++, sails: true, job, from, to, race: v.race, name: (free.length ? free : names)[Math.floor(Math.random() * (free.length || names.length))], steam: this.has(v, 'steam') && !small, small, phase: 'board', since: this.time, start, end, points: way.points, at: 0, x: start.sea % n, z: Math.floor(start.sea / n), size: crew.length, cargo, path, tags, back: false, log: [] };
      for (const p of crew) { const meal = Math.min(1, v.food); if (p.hunger > 25 && meal >= 1) { v.food -= meal; p.hunger = 15; } p.thirst = Math.min(p.thirst, 20); p.order = { kind: 'sail', ship: ship.id, ...tags, then }; p.task = null; p.path = null; p.aboard = false; }
      for (const g in cargo) if (g !== 'gold') { cargo[g] = Math.min(cargo[g], Math.floor(v[g])); v[g] -= cargo[g]; }
      this.ships.push(ship); return ship;
    },
    crewOf(s) { return this.people.filter(p => p.order && p.order.ship === s.id); },
    // What a person of the crew does. Returns true while the ship needs them.
    sailing(p, o, dt) {
      const s = this.ships.find(q => q.id === o.ship); if (!s) { p.order = null; p.aboard = false; p.task = null; return false; }
      p.hunger = Math.min(p.hunger, 78); p.thirst = Math.min(p.thirst, 72); p.wet = 0;               // there is food and water on board
      if (p.aboard) { p.x = s.x; p.z = s.z; p.task = { what: 'sail', path: [], left: 9, reason: WHY_SAIL[s.job](this, s) }; return true; }
      p.task = { what: 'sail', path: [0], left: 9, reason: WHY_SAIL[s.job](this, s) };
      if (near(p, s.start.x, s.start.z) < 1.6) { p.task.path = []; return true; }
      if (!p.path) { const g = this.route(p.x, p.z, i => i === s.start.i || near(s.start, i % this.world.n, Math.floor(i / this.world.n)) < 1.5, 66000); if (!g) { p.order = null; p.task = null; return false; } p.path = g.path; }
      if (!p.path.length) { p.path = null; return true; } return this.alongPath(p, dt);
    },

    shipsTick(dt) {
      if (this.time > (this.rescueAt || 0)) { this.rescueAt = this.time + 12; this.rescue(); }
      for (const s of [...this.ships]) {
        const crew = this.crewOf(s), v = this.villages[s.from], drop = () => { this.ships.splice(this.ships.indexOf(s), 1); };
        if (s.phase === 'wait') { if (!this.armies.some(a => a.id === s.tags.army)) this.pickUp(s, drop); continue; }
        if (!crew.length) { if (s.phase === 'board') for (const g in s.cargo) v[g] += s.cargo[g]; drop(); continue; }
        if (s.phase === 'board') {
          const here = crew.filter(p => near(p, s.start.x, s.start.z) < 2.4); if (here.length < crew.length && this.time - s.since < 80) continue;
          for (const p of crew) if (!here.includes(p)) { p.order = null; p.task = null; p.path = null; }
          if (here.length < (s.job === 'settle' || s.job === 'war' ? 2 : 1)) { for (const p of here) { p.order = null; p.task = null; p.path = null; } continue; }
          for (const p of here) { p.aboard = true; p.path = null; } s.phase = 'sail'; continue;
        }
        if (s.phase === 'sail') { this.sailOn(s, crew, dt, drop); continue; }
        if (s.phase === 'work' && this.time > s.until) { if (s.job === 'fish') this.catchFish(s, crew); s.phase = 'sail'; s.back = true; s.points = [...s.points].reverse(); s.at = 0; }
      }
    },
    sailOn(s, crew, dt, drop) {
      let move = dt * (s.steam ? 8.5 : s.small ? 4.2 : 5.6) * (0.9 + crew.length * 0.02);
      while (move > 0 && s.at < s.points.length) { const [x, z] = s.points[s.at], d = near(s, x, z); if (d <= move) { s.x = x; s.z = z; move -= d; s.at++; } else { s.x += (x - s.x) / d * move; s.z += (z - s.z) / d * move; move = 0; } }
      // A storm at sea is dangerous. Steamships and boats close to shore mostly get through.
      if (!s.small && this.fronts.some(f => f.storm && near(f, s.x, s.z) < f.r * 0.8) && Math.random() < dt * (s.steam ? 0.0004 : 0.0018) * (this.survey(s.from).civic.lighthouse ? 0.3 : 1)) {
        for (const p of crew) { p.health = 0; p.cause = 'a shipwreck'; p.aboard = false; } this.blasts.push({ x: s.x, z: s.z, t: 2, life: 2, size: 4, kind: 'dust' }); drop();
        this.say(`A storm sank the ${s.name} of ${this.villages[s.from].name} with ${crew.length} ${crew.length === 1 ? 'person' : 'people'} on board.`); return;
      }
      if (s.at < s.points.length) return;
      if (s.back || s.job === 'home') { this.comeHome(s, crew); drop(); return; }
      if (s.job === 'trade' || s.job === 'fish') { s.phase = 'work'; s.until = this.time + (s.job === 'fish' ? 11 : 7); if (s.job === 'trade') this.seaDeal(s, crew); return; }
      this.goAshore(s, crew, s.end); if (s.job === 'war') { s.phase = 'wait'; const a = this.armies.find(q => q.id === s.tags.army); if (a) a.start = this.time; } else { const t = this.trips.find(q => q.id === s.tags.trip); if (t) t.start = this.time; drop(); }
    },
    goAshore(s, crew, place) { for (const p of crew) { p.aboard = false; p.x = place.x; p.z = place.z; p.task = null; p.order = p.order.then || null; p.path = p.order && s.path ? s.path.slice() : null; p.lag = Math.random() * 2; } },
    comeHome(s, crew) {
      const v = this.villages[s.from]; for (const g in s.cargo) v[g] += s.cargo[g]; const home = s.job === 'home' ? s.end : s.start;
      for (const p of crew) p.order.then = null; this.goAshore(s, crew, home); for (const p of crew) this.practise(p, 'trade');
      if (s.job === 'home') for (const p of crew) this.remember(p, `A ship brought me home to ${v.name}.`);
    },
    // Peace while they were still at sea: the ship turns round.
    turnBack(s) { if (s.back) return; const done = s.points.slice(0, s.at).reverse(); s.points = done.length ? done : [[s.x, s.z]]; s.at = 0; s.back = true; },
    // The ships of an army wait at the shore. When the fighting is over they take home whoever is left.
    pickUp(s, drop) {
      const v = this.villages[s.from], home = this.landAt(v.x, v.z), left = this.people.filter(p => p.village === s.from && !p.order && near(p, s.end.x, s.end.z) < 110 && this.landAt(p.x, p.z) !== home); drop(); if (!left.length) return;
      this.launch({ job: 'home', from: s.from, start: s.end, end: s.start, way: { points: [...s.points].reverse() }, crew: left });
    },
    // Anyone cut off from home by water is fetched, or settles down where friends live.
    rescue() {
      const groups = new Map(); for (const p of this.people) { if (p.order) continue; const v = this.villages[p.village], at = this.landAt(p.x, p.z), home = this.landAt(v.x, v.z); if (at && home && at !== home) { const l = groups.get(p.village) || []; l.push(p); groups.set(p.village, l); } }
      for (const [k, list] of groups) {
        const p = list[0], port = this.portOf(k), at = this.landAt(p.x, p.z);
        if (port && !this.ships.some(s => s.from === k && s.job === 'home')) { const g = this.landing(p.x, p.z, this.sea[port.sea]), way = g && this.seaWay(g.sea, port.sea); if (way) { this.launch({ job: 'home', from: k, start: g, end: port, way, crew: list.filter(q => near(q, p.x, p.z) < 45 && this.landAt(q.x, q.z) === at).slice(0, 10) }); continue; } }
        if (port) continue; let best = -1, d = 1e9; this.villages.forEach((o, j) => { if (j !== k && this.crowd(j) && !this.atWar(k, j) && this.relation(k, j) > -30 && this.landAt(o.x, o.z) === at && near(o, p.x, p.z) < d) { d = near(o, p.x, p.z); best = j; } });
        if (best >= 0) for (const q of list) if (this.landAt(q.x, q.z) === at) { q.village = best; q.home = null; q.task = null; this.remember(q, `The sea lay between me and home, so I stayed in ${this.villages[best].name}.`); }
      }
    },

    // --- what a harbour is for. Asked once per council ---
    shipping(k, here) {
      const v = this.villages[k], port = this.portOf(k); if (!port || !this.has(v, 'sailing') || this.hour < 5 || this.hour > 19) return;
      v.shoal ??= 40; v.shoal = Math.min(60, v.shoal + 7); const out = this.ships.filter(s => s.from === k && (s.job === 'trade' || s.job === 'fish')); if (out.length > (v.rank >= 4 ? 2 : v.rank >= 2 ? 1 : 0)) return;
      const free = this.people.filter(p => p.village === k && p.age >= 15 && p.age < S.RACES[p.race].life && !p.order && !p.sick && p.health > 60 && p.hunger < 65 && p.thirst < 65 && p.energy > 25 && p.id !== v.chief && this.landAt(p.x, p.z) === this.landAt(port.x, port.z)); if (free.length < 5) return;
      free.sort((a, b) => (b.skill.trade || 0) + S.MINDS[b.mind].explore * 25 - (a.skill.trade || 0) - S.MINDS[a.mind].explore * 25);
      const hungry = v.food < this.wantFood(v, here) * 1.2, deal = this.busy(k) ? null : this.seaPartner(k, here);
      if (deal && !(hungry && v.shoal > 25 && Math.random() < 0.6)) {
        const s = this.launch({ job: 'trade', from: k, to: deal.to, start: port, end: this.portOf(deal.to), way: deal.lane, crew: free.slice(0, 3), cargo: deal.sell ? { [deal.sell]: deal.amount } : {} }); s.sell = deal.sell; return;
      }
      if (hungry && v.shoal > 14) { const way = this.fishingGround(port); if (way) this.launch({ job: 'fish', from: k, start: port, end: port, way, crew: free.slice(0, 2), small: true }); }
    },
    fishingGround(port) { const n = this.world.n; for (let t = 0; t < 30; t++) { const a = Math.random() * 6.283, r = 9 + Math.random() * 14, x = Math.round(port.x + Math.cos(a) * r), z = Math.round(port.z + Math.sin(a) * r), i = z * n + x; if (x < 3 || z < 3 || x > 253 || z > 253 || this.sea[i] !== this.sea[port.sea]) continue; const way = this.seaWay(port.sea, i); if (way && way.length < 45) return way; } return null; },
    catchFish(s, crew) {
      const v = this.villages[s.from], got = Math.round(Math.min(v.shoal ?? 40, 9 + crew.length * 3) * (0.7 + Math.random() * 0.5) * (0.6 + (v.shoal ?? 40) / 100)); v.shoal = Math.max(0, (v.shoal ?? 40) - got); s.cargo.food = (s.cargo.food || 0) + got;
      for (const p of crew) this.remember(p, `We caught ${got} fish at sea.`);
    },
    seaPartner(k, here) {
      const v = this.villages[k]; let best = null;
      this.villages.forEach((o, j) => {
        if (j === k || this.atWar(k, j) || this.relation(k, j) <= -40 || !this.law(o, 'trade') && this.law(o, 'closed') && this.pact(k, j) === 'none') return; const there = this.crowd(j), lane = there && this.portOf(j) && this.lane(k, j); if (!lane) return;
        let sell = '', amount = 0, top = 0.15; for (const g of ['food', 'wood']) { const keep = g === 'food' ? here * 2.5 + 8 : 16, gap = this.price(o, there, g) - this.price(v, here, g); if (v[g] > keep + 6 && gap > top) { top = gap; sell = g; amount = Math.min(this.has(v, 'steam') ? 45 : 26, Math.floor(v[g] - keep)); } }
        const need = ['food', 'wood'].some(g => this.price(v, here, g) - this.price(o, there, g) > 0.3 && o[g] > there * 2 + 12) && v.gold > 6, first = !(v.lanes || {})[j];
        const score = (sell ? top : 0) + (need ? 0.4 : 0) + (first ? 0.5 : 0) + (this.pact(k, j) === 'none' ? 0 : 0.3) - lane.length * 0.002; if (score > 0.25 && (!best || score > best.score)) best = { to: j, lane, sell, amount, score };
      });
      return best;
    },
    // Two crews on the quay: sell what we brought, then buy what is short at home.
    seaDeal(s, crew) {
      const v = this.villages[s.from], o = this.villages[s.to], here = this.crowd(s.from), there = this.crowd(s.to), parts = []; if (!there || this.atWar(s.from, s.to)) { s.log.push('The harbour was closed to us.'); return; }
      const g = s.sell; let gold = 0;
      if (g && s.cargo[g]) { const each = (this.price(v, here, g) + this.price(o, there, g)) / 2, n = Math.floor(Math.min(s.cargo[g], o.gold / each)); if (n > 0) { gold = Math.max(1, Math.round(n * each)); s.cargo[g] -= n; o[g] += n; o.gold = Math.max(0, o.gold - gold); parts.push(`sold ${n} ${g}`); } }
      const room = this.has(v, 'steam') ? 45 : 26, purse = gold + Math.max(0, Math.floor(v.gold * 0.5));
      for (const b of ['food', 'wood']) { if (b === g) continue; const spare = o[b] - (b === 'food' ? there * 2 + 6 : 14), each = (this.price(v, here, b) + this.price(o, there, b)) / 2; if (spare < 3 || this.price(v, here, b) < this.price(o, there, b)) continue; const n = Math.floor(Math.min(room, spare, purse / each)); if (n < 2) continue; const cost = Math.round(n * each); o[b] -= n; o.gold += cost; gold -= cost; s.cargo[b] = (s.cargo[b] || 0) + n; parts.push(`bought ${n} ${b}`); break; }
      if (gold < 0) { v.gold = Math.max(0, v.gold + gold); gold = 0; } s.cargo.gold = gold;
      this.relate(s.from, s.to, 7); this.shareIdeas(crew[0], s.to); for (const p of crew) { if (!p.seen.includes(s.to)) p.seen.push(s.to); p.coins += Math.min(4, Math.abs(gold) * 0.1); this.learn(p, o.race, 2); const host = this.people.find(q => q.village === s.to && q.race !== p.race && !q.order); if (host) { this.meet(p, host); this.meet(host, p); this.learn(host, p.race, 2); } this.remember(p, `I sailed to ${o.name} on the ${s.name}${parts.length ? ` and we ${parts.join(' and ')}` : ''}.`); }
      const lanes = v.lanes ||= {}, first = !lanes[s.to]; lanes[s.to] = (lanes[s.to] || 0) + 1; (o.lanes ||= {})[s.from] = (o.lanes[s.from] || 0) + 1; s.log.push(parts.length ? `In ${o.name} they ${parts.join(' and ')}.` : `${o.name} had nothing to trade.`);
      if (first && lanes[s.to] === 1 && o.lanes[s.from] === 1) this.say(`The ${s.name} from ${v.name} reached ${o.name}: a new trade route over the sea.`); else if (parts.length && Math.random() < 0.3) this.log(`The ${s.name} of ${v.name} ${parts.join(' and ')} in ${o.name}.`);
    },

    // --- across the sea to settle or to fight ---
    findSeaSite(k, x0, z0) {
      const v = this.villages[k], w = this.world, port = this.portOf(k); if (!port) return null; const home = this.landAt(v.x, v.z), sites = [];
      for (let t = 0; t < (x0 === undefined ? 900 : 1); t++) {
        const x = Math.round(x0 ?? 8 + Math.random() * 240), z = Math.round(z0 ?? 8 + Math.random() * 240), i = w.index(x, z); if (!this.buildable(i)) continue; const land = this.land[i]; if (x0 === undefined && (land === home || this.landSize[land] < 420)) continue;
        const gap = Math.min(...this.villages.map((o, j) => this.crowd(j) ? near(o, x, z) : 99)); if (x0 === undefined && gap < 26) continue; let water = 0; for (let b = -9; b <= 9; b += 3) for (let c = -9; c <= 9; c += 3) if (this.fresh[w.index(S.clamp(x + b, 0, 256), S.clamp(z + c, 0, 256))]) water = 1;
        sites.push({ x, z, s: gap * 0.12 - near(v, x, z) * 0.06 - this.steep(x, z, 6) * 3 + water * 14 + this.growth(x, z) * 10 });
      }
      for (const site of sites.sort((a, b) => b.s - a.s).slice(0, 4)) { const land = this.landing(site.x, site.z, this.sea[port.sea], 9000), way = land && this.seaWay(port.sea, land.sea); if (way) return { x: site.x, z: site.z, land, way }; }
      return null;
    },
    shipSettlers(k, site, team, trip) {
      const port = this.portFor(k); this.launch({ job: 'settle', from: k, start: port, end: site.land, way: site.way, crew: team, tags: { trip }, then: { kind: 'settle', trip }, path: site.land.way });
    },
    shipArmy(army, band) {
      const k = army.from, o = this.villages[army.to], port = this.portOf(k), land = port && this.landing(o.x, o.z, this.sea[port.sea]), way = land && this.seaWay(port.sea, land.sea); if (!way) return false;
      for (let b = 0; b < band.length; b += 9) this.launch({ job: 'war', from: k, to: army.to, start: port, end: land, way, crew: band.slice(b, b + 9), tags: { army: army.id }, then: { kind: 'war', army: army.id }, path: land.way });
      army.way = land.way; army.phase = 'embark'; return true;
    },
  });
  const WHY_SAIL = { trade: (s, q) => `there are goods to trade in ${s.villages[q.to].name}`, fish: () => 'the sea is full of fish', settle: () => 'a new land is waiting', war: (s, q) => `we are at war with ${s.villages[q.to].name}`, home: () => 'the ship takes us home' };
})();
