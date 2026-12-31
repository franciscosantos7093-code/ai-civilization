// The living part of the world: people, villages, food, water and time.
// It never draws anything, so it can be tested on its own.
(() => {
  const S = Sandbox;
  const DAY = 60;               // simulated seconds in one day
  const DAYS_PER_YEAR = 2;      // compressed, so you can watch generations
  const MAX_PEOPLE = S.MAX_PEOPLE = 2000;       // every one of them is simulated individually
  const STEP_X = [1, -1, 0, 0, 1, 1, -1, -1], STEP_Z = [0, 0, 1, -1, 1, -1, 1, -1];
  const NONE = 0, BUSH = 1, HOUSE = 2, FARM = 3, WELL = 4, SPRING = 5;

  const { MINDS, FOCUS, RACES } = S;    // see peoples.js
  const COLORS = [[0.9,0.25,0.2],[0.2,0.45,0.95],[0.95,0.75,0.1],[0.65,0.25,0.8],[0.95,0.5,0.1],[0.1,0.75,0.75],[0.95,0.95,0.92],[0.15,0.55,0.2],[0.9,0.4,0.6],[0.25,0.22,0.25]];
  const pick = list => list[Math.floor(Math.random() * list.length)];

  // Everyone has the same fields in the same order from the first day. A browser reads such objects several times faster
  // than ones that grow a new field now and then, and with a thousand people that was the largest cost of all.
  const FIELDS = 'id name female race age mind village strength x z hunger thirst energy social health food home task partner parents bonds memories why nextChild nextTrade nextRaid traits skill feel life coins seen dreams deeds moodAt mood dream trade tradeAt chill heat lesson nextVisit avoid cause changed views mem order path aboard wet lag firm sick immune met loves kids bornDay bornAt fear fly dazed brawl fighting face tryAt stuck body mixed wasChief leads captive aim tried opin today rival clothes tool culture aimAt split faceAt look1 fished'.split(' ');
  const Person = new Function('d', FIELDS.map(f => `this.${f} = d.${f};`).join(' '));
  S.person = d => { const p = new Person(d); for (const k in d) if (!(k in p)) p[k] = d[k]; return p; };

  class Sim {
    constructor(world) {
      this.world = world;
      const cells = world.n * world.n;
      this.obj = new Uint8Array(cells);       // what stands on each point
      this.stock = new Float32Array(cells);   // berries or crops ready to pick
      this.fresh = new Uint8Array(cells);     // 1 = drinkable water
      this.owner = new Uint8Array(cells);     // which village built it (0 = nobody, otherwise number + 1)
      this.wear = new Float32Array(cells);    // footpaths worn into the grass
      this.burn = new Float32Array(cells);    // scorched ground
      this.road = new Uint8Array(cells);      // paved streets
      this.grade = new Uint8Array(cells);     // homes: 0 wood, 1 stone, 2 tall
      this.wall = new Uint8Array(cells);      // 1 wall, 2 gate
      this.bridge = new Uint8Array(cells);    // 1 = people can walk over the water here
      this.broken = new Uint32Array(cells);  // which of the 18 pieces of a building are gone
      this.spin = new Uint8Array(cells);      // which way a building was turned by hand: 0 on its own, otherwise 1 to 8
      this.from = new Int32Array(cells); this.mark = new Int32Array(cells); this.round = 0; this.queue = new Int32Array(cells);
      this.clear();
    }
    clear() {
      this.obj.fill(0); this.stock.fill(0); this.wear.fill(0); this.burn.fill(0); this.owner.fill(0); this.road.fill(0); this.grade.fill(0); this.wall.fill(0); this.bridge.fill(0); this.spin.fill(0); this.broken.fill(0); this.startPhysics(); this.ships = []; this.treaties = {}; this.realm = null; this.touching = null; this.bordersAt = 0; this.rescueAt = 0; this.lands = {};
      this.surveys = new Map(); this.pacts = {}; this.truce = {}; this.musterAt = {}; this.armies = []; this.trips = []; this.news = ''; this.animals = []; this.custom = {}; this.tornados = []; this.shaking = 0; this.countAt = 0;
      this.fires = new Map(); this.rains = []; this.meteors = []; this.blasts = [];
      this.people = []; this.villages = []; this.events = []; if (this.startLives) this.startLives(); this.plots = new Map(); this.meets = []; this.fields = null; this.strikes = [];
      this.time = DAY * 0.3; this.nextId = 1; this.drought = false; this.changed = true;
      this.findFreshWater(); this.startClimate(); this.startHistory(); this.squares = null; this.slowAt = this.time;
    }
    get hour() { return (this.time % DAY) / DAY * 24; }
    get day() { return Math.floor(this.time / DAY) + 1; }
    log(text) { this.events.unshift(`Day ${this.day}: ${text}`); this.events.length = Math.min(this.events.length, 200); }
    remember(p, text) { p.memories.unshift(`Day ${this.day}: ${text}`); p.memories.length = Math.min(p.memories.length, 12); this.react(p, text); }

    // Sea water (touching the map edge) is salty. Water enclosed by land is a fresh lake.
    findFreshWater() {
      this.byWater = new Map();
      const w = this.world, n = w.n, sea = new Uint8Array(n * n), queue = [];
      const visit = i => { if (!sea[i] && w.heights[i] <= w.water) { sea[i] = 1; queue.push(i); } };
      for (let k = 0; k < n; k++) { visit(k); visit(k + n * (n - 1)); visit(k * n); visit(k * n + n - 1); }
      for (let q = 0; q < queue.length; q++) this.around(queue[q], visit);
      for (let i = 0; i < n * n; i++) this.fresh[i] = (w.heights[i] <= w.water ? !sea[i] : w.river[i]) ? 1 : 0;
      this.findCoasts();
    }
    around(i, fn) {
      const n = this.world.n, x = i % n;
      if (x > 0) fn(i - 1); if (x < n - 1) fn(i + 1); if (i >= n) fn(i - n); if (i < n * (n - 1)) fn(i + n);
    }
    walkable(i) { const w = this.world; return w.heights[i] > w.water + 0.1 || this.bridge[i] > 0; }
    // The height people stand on: the ground, or the deck of a bridge.
    floor(i) { const w = this.world; return this.bridge[i] ? Math.max(w.heights[i], w.water + 0.85) : w.heights[i]; }
    floorAt(x, z) { const w = this.world, h = w.heightAt(x, z), i = w.index(S.clamp(Math.round(x), 0, w.size), S.clamp(Math.round(z), 0, w.size)); return this.bridge[i] ? Math.max(h, w.water + 0.85) : h; }

    // Call after the land was edited: things under water are lost, and water may have changed.
    landChanged() {
      const w = this.world;
      for (let i = 0; i < this.obj.length; i++) { if (this.obj[i]) { if (w.heights[i] <= w.water) this.obj[i] = NONE; else w.trees[i] = 0; } if (this.wall[i]) { if (w.heights[i] <= w.water) this.wall[i] = 0; else w.trees[i] = 0; } if (this.bridge[i] && w.heights[i] > w.water + 0.9) this.bridge[i] = 0; }
      this.fields = null; this.findFreshWater(); w.findClimate(); this.changed = true;       // a new mountain changes where rain falls
    }

    // Search outward, over walkable ground, for the nearest point that passes the test.
    route(x, z, test, limit = 14000) {
      const w = this.world, n = w.n, h = w.heights, { from, mark, queue, bridge, wall, obj } = this, deck = w.water + 0.85, dry = w.water + 0.1, round = ++this.round;
      const start = w.index(Math.round(x), Math.round(z));
      queue[0] = start; mark[start] = round; from[start] = -1;
      for (let q = 0, end = 1; q < end && q < limit; q++) {
        const i = queue[q];
        if (test(i)) {
          const path = [];
          for (let k = i; k !== start; k = from[k]) path.push(k);
          return { path: path.reverse(), goal: i };
        }
        const cx = i % n, cz = (i / n) | 0, here = bridge[i] ? Math.max(h[i], deck) : h[i];
        for (let k = 0; k < 8; k++) {
          const nx = cx + STEP_X[k], nz = cz + STEP_Z[k];
          if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue;
          const j = nz * n + nx;
          if (mark[j] === round || !(h[j] > dry || bridge[j] > 0) || (k > 3 && wall[cz * n + nx] === 1 && wall[nz * n + cx] === 1)) continue; const o = obj[j], shut = wall[j] === 1;
          if (Math.abs((bridge[j] ? Math.max(h[j], deck) : h[j]) - here) < 2.2 && (!(shut || o === HOUSE || o >= WELL) || (!shut && test(j)))) { mark[j] = round; from[j] = i; queue[end++] = j; }
        }
      }
      return null;
    }
    // The way to one known place. Looks towards it first, so it visits a fraction of the ground route() would; the way is just as short.
    routeTo(x, z, goal, limit = 14000) {
      const w = this.world, n = w.n, h = w.heights, { from, mark, bridge, wall, obj } = this, deck = w.water + 0.85, dry = w.water + 0.1, start = w.index(Math.round(x), Math.round(z)), gx = goal % n, gz = (goal / n) | 0; if (start === goal) return { path: [], goal }; if (!(h[goal] > dry || bridge[goal] > 0) || wall[goal] === 1) return null;
      if (this.land && this.land[start] && this.land[goal] && this.land[start] !== this.land[goal] && !this.landDirty) return null; const round = ++this.round, cost = this.steps ||= new Int32Array(n * n), far = i => Math.max(Math.abs(i % n - gx), Math.abs(((i / n) | 0) - gz)), rows = []; let f = far(start), seen = 0; rows[f] = [start]; mark[start] = round; from[start] = -1; cost[start] = 0;
      for (; f < rows.length && seen < limit; f++) { const row = rows[f]; if (!row) continue; while (row.length && seen < limit) {
        const i = row.pop(), g = cost[i]; if (g + far(i) < f) continue; seen++; if (i === goal) { const path = []; for (let k = i; k !== start; k = from[k]) path.push(k); return { path: path.reverse(), goal }; }
        const cx = i % n, cz = (i / n) | 0, here = bridge[i] ? Math.max(h[i], deck) : h[i];
        for (let k = 0; k < 8; k++) { const nx = cx + STEP_X[k], nz = cz + STEP_Z[k]; if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue; const j = nz * n + nx; if ((mark[j] === round && cost[j] <= g + 1) || !(h[j] > dry || bridge[j] > 0) || wall[j] === 1 || (k > 3 && wall[cz * n + nx] === 1 && wall[nz * n + cx] === 1)) continue; const o = obj[j]; if ((o === HOUSE || o >= WELL) && j !== goal) continue;
          if (Math.abs((bridge[j] ? Math.max(h[j], deck) : h[j]) - here) >= 2.2) continue; mark[j] = round; cost[j] = g + 1; from[j] = i; const e = g + 1 + far(j); (rows[e] ||= []).push(j); } } }
      return null;
    }
    // One map of arrows for everybody: from any place, which way is the nearest water, or the nearest meal? Drawn again every few seconds.
    arrows(kind, source, every, spread) {
      const all = this.fields ||= {}, w = this.world, n = w.n, old = all[kind]; if (old && this.time >= old.at && this.time < old.at + (old.stale ? Math.min(4, every) : every)) return old.next; const next = old ? old.next : new Int32Array(n * n), h = w.heights, { bridge, wall, obj, queue } = this, deck = w.water + 0.85, dry = w.water + 0.1; next.fill(-1); let end = 0;
      for (let i = 0; i < n * n; i++) if (source(i) && (h[i] > dry || bridge[i] > 0)) { next[i] = i; queue[end++] = i; }
      if (spread) for (const v of this.villages) if (v.food >= 1) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const i = (v.z + b) * n + v.x + a; if (next[i] < 0 && a * a + b * b < 9 && (h[i] > dry || bridge[i] > 0) && wall[i] !== 1) { next[i] = i; queue[end++] = i; } }
      for (let q = 0; q < end; q++) { const i = queue[q], cx = i % n, cz = (i / n) | 0, here = bridge[i] ? Math.max(h[i], deck) : h[i]; for (let k = 0; k < 8; k++) { const nx = cx + STEP_X[k], nz = cz + STEP_Z[k]; if (nx < 0 || nz < 0 || nx >= n || nz >= n) continue; const j = nz * n + nx; if (next[j] >= 0 || !(h[j] > dry || bridge[j] > 0) || wall[j] === 1 || (k > 3 && wall[cz * n + nx] === 1 && wall[nz * n + cx] === 1)) continue; if (Math.abs((bridge[j] ? Math.max(h[j], deck) : h[j]) - here) >= 2.2) continue; next[j] = i; const o = obj[j]; if (!(o === HOUSE || o >= WELL)) queue[end++] = j; } }       // out of a house is fine, through one is not
      all[kind] = { next, at: this.time, stale: false }; return next;
    }
    follow(p, next) { const n = this.world.n; let i = this.world.index(Math.round(p.x), Math.round(p.z)), c = 0; if (next[i] < 0) return null; const path = []; while (next[i] !== i && c++ < 900) { i = next[i]; path.push(i); } return c < 900 ? { path, goal: i } : null; }
    drinkable(i) {
      if (this.solid(i)) return false;                       // drink beside it, not in it
      if (this.fresh[i]) return true;
      let yes = false; this.around(i, j => { if (this.fresh[j] || this.obj[j] === WELL || this.obj[j] === SPRING) yes = true; }); return yes;
    }
    // Difference between the highest and lowest point around a place.
    steep(x, z, r) { const w = this.world; let lo = 99, hi = -99; for (let b = Math.max(0, z - r); b <= Math.min(w.size, z + r); b++) for (let a = Math.max(0, x - r); a <= Math.min(w.size, x + r); a++) { const h = w.heights[w.index(a, b)]; lo = Math.min(lo, h); hi = Math.max(hi, h); } return hi - lo; }
    // Flatten the ground under everything that was built.
    levelFor(i, type) {
      const w = this.world, n = w.n, size = type === S.OBJ.HARBOUR ? [0.9, 1.9] : type === FARM ? [1.9, 3.6] : type === HOUSE || type > SPRING ? [1.6, 3.4] : [1.1, 2.6];
      w.level(i % n, Math.floor(i / n), ...size, j => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = j + a + b * n; if (k !== i && this.obj[k] > BUSH) return true; } return false; });
      this.landMoved = true;
    }
    levelVillage(v) { this.world.level(v.x, v.z, 2.4, 5.5, i => this.obj[i] > BUSH); this.landMoved = true; }
    solid(i) { const o = this.obj[i]; return o === HOUSE || o >= WELL || this.wall[i] === 1; }
    buildable(i) {
      const n = this.world.n, x = i % n, z = Math.floor(i / n);
      if (x < 2 || z < 2 || x > n - 3 || z > n - 3 || this.world.heights[i] < this.world.water + 0.7 || this.world.river[i] || this.road[i] || this.wall[i] || this.bridge[i] || this.steep(x, z, 2) > 2.2) return false;
      if (this.villages.some(v => Math.hypot(v.x - x, v.z - z) < 3)) return false;      // keep the village square open
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const o = this.obj[i + a + b * n]; if (this.world.river[i + a + b * n] || this.wall[i + a + b * n]) return false; if (o > BUSH || (o && Math.abs(a) < 2 && Math.abs(b) < 2)) return false; }
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const j = i + a + b * n; if (a * a + b * b < S.APART * S.APART && x > 3 && z > 3 && x < n - 4 && z < n - 4 && this.pieced(j)) return false; }
      return true;
    }

    // --- creating things ----------------------------------------------------
    addBush(x, z) {
      const i = this.world.index(x, z);
      if (!this.walkable(i) || this.obj[i] || this.world.river[i]) return;
      this.obj[i] = BUSH; this.stock[i] = 6; this.world.trees[i] = 0; this.changed = true;
    }
    addSpring(x, z) {
      const i = this.world.index(x, z);
      if (!this.walkable(i) || this.obj[i] > BUSH) return false;
      this.obj[i] = SPRING; this.world.trees[i] = 0; this.levelFor(i, SPRING); this.changed = true; return true;
    }
    // A name nobody in the village has yet, if there is one left.
    newName(list, village) { const used = new Set(); for (const o of this.people) if (o.village === village) used.add(o.name); const free = list.filter(n => !used.has(n)); return pick(free.length ? free : list); }
    addPerson(x, z, village, age, mind, race) {
      if (this.people.length >= MAX_PEOPLE) return null;
      race ||= this.villages[village].race;
      const female = Math.random() < 0.5, r = RACES[race];
      const p = S.person({ id: this.nextId++, name: this.newName(female ? r.female : r.male, village), female, race, age, mind: mind || pick(r.minds), village, strength: Math.round(12 * r.power + Math.random() * 14),
        x, z, hunger: 20 + Math.random() * 20, thirst: 20 + Math.random() * 20, energy: 80, social: 30, health: 100,
        food: 2, home: null, task: null, partner: null, parents: [], bonds: {}, memories: [], why: [], nextChild: this.time + DAY * 3, nextTrade: this.time + 20, nextRaid: this.time + DAY * 2, chill: 0, heat: 0, moodAt: 0, mood: 60, wet: 0, dazed: 0, fighting: 0, tryAt: 0, stuck: 0, aboard: false, nextVisit: 0 });
      this.giveMind(p); this.people.push(p);
      return p;
    }
    addVillage(x, z, { race = 'Human', size = 7, focus, colony } = {}) {
      const w = this.world;
      if (!this.walkable(w.index(Math.round(x), Math.round(z))) || this.people.length >= MAX_PEOPLE || this.villages.length > 60) return null;
      const k = this.villages.length, r = RACES[race], same = this.villages.filter(v => v.race === race).length, round = Math.floor(same / r.villages.length);
      const v = { name: r.villages[same % r.villages.length] + (round ? ' ' + (round + 1) : ''), color: COLORS[k % COLORS.length], race, focus: focus || r.focus,
        x: Math.round(x), z: Math.round(z), food: 20, wood: 14, gold: 12, knowledge: 0, tech: [], ideas: {}, rank: 0, rel: {} };
      for (let j = 0; j < k; j++) v.rel[j] = this.villages[j].rel[k] = S.firstFeeling(race, this.villages[j].race);
      this.villages.push(v); this.levelVillage(v); this.area(v.x, v.z, 3, i => { this.world.trees[i] = 0; if (this.obj[i] === BUSH) this.obj[i] = NONE; });
      for (let j = 0; j < size; j++) {
        const p = this.addPerson(v.x + (j % 3 - 1) * 0.8, v.z + (Math.floor(j / 3) - 1) * 0.8, k, 18 + Math.floor(Math.random() * 20), r.minds[j % r.minds.length]);
        if (p) this.remember(p, `We settled at ${v.name}.`);
      }
      if (colony === undefined) this.log(`${v.name} was founded by ${r.plural.toLowerCase()}.`);
      return v;
    }
    // Berries, villages and animals for a brand-new world.
    populate({ villages = 5, races = ['Human', 'Elf', 'Dwarf', 'Orc'], animals = 1 } = {}) {
      this.clear();
      const w = this.world, spot = () => [3 + Math.floor(Math.random() * (w.size - 6)), 3 + Math.floor(Math.random() * (w.size - 6))];
      for (let k = 0; k < 4200; k++) { const [x, z] = spot(); const i = w.index(x, z); if (this.walkable(i) && w.biomeAt(x, z) <= 2) this.addBush(x, z); }
      const lands = this.landSize.filter(n => n >= 1100).length; let made = 0; const apart = villages > 6 ? 30 : 42;
      for (let k = 0; k < 16000 && made < villages; k++) {
        const [x, z] = spot(), i = w.index(x, z);
        if (!this.buildable(i) || this.steep(x, z, 6) > (k < 4000 ? 3.5 : k < 8000 ? 6 : 10) || w.heights[i] - w.water > 9 || this.villages.some(v => Math.hypot(v.x - x, v.z - z) < apart)) continue;
        if (made < lands && k < 9000 && this.villages.some(v => this.landAt(v.x, v.z) === this.land[i])) continue;       // first one village on every island
        let room = 0; this.route(x, z, () => ++room >= 900, 1000);
        if (room < 900) continue;   // the village needs room to walk
        this.addVillage(x, z, { race: races[made % races.length] }); made++;
        if (!this.route(x, z, j => this.drinkable(j), 500)) this.addSpring(x + 3, z + 3);
      }
      this.spreadAnimals(animals);
    }
    build(i, type, village) {
      const n = this.world.n;
      this.obj[i] = type; this.owner[i] = village + 1; this.levelFor(i, type); this.stock[i] = type === FARM ? 2 : 0; this.road[i] = this.grade[i] = this.spin[i] = this.wall[i] = this.broken[i] = 0; this.changed = true; if (type === S.OBJ.HARBOUR) this.harbourChanged();
      this.area(i % n, Math.floor(i / n), 2.3, j => { this.world.trees[j] = 0; if (this.obj[j] === BUSH) this.obj[j] = NONE; });
      const v = this.villages[village]; if (v && type !== FARM && this.has(v, 'roads')) this.pave(village, i);
    }

    // --- powers -----------------------------------------------------------------
    // Run something for every point within a distance.
    area(x, z, radius, fn) {
      const w = this.world;
      for (let b = Math.max(0, Math.ceil(z - radius)); b <= Math.min(w.size, z + radius); b++)
        for (let a = Math.max(0, Math.ceil(x - radius)); a <= Math.min(w.size, x + radius); a++) { const d = Math.hypot(a - x, b - z); if (d <= radius) fn(w.index(a, b), d); }
    }
    scare(x, z, radius, text) {
      for (const p of this.people) if (Math.hypot(p.x - x, p.z - z) < radius) {
        if (!p.fear || this.time > p.fear.until) this.remember(p, text);
        p.task = null; p.fear = { x, z, until: this.time + 6 };
      }
    }
    strike(x, z, quiet) {
      this.strikes.push({ x, z, t: 0.45 });
      for (const p of this.people) if (Math.hypot(p.x - x, p.z - z) < 1.6) { p.health = 0; p.cause = 'lightning'; }
      for (const a of this.animals) if (Math.hypot(a.x - x, a.z - z) < 1.6) a.health = 0;
      this.scare(x, z, 14, 'Lightning struck close to me. I was afraid.');
      this.area(x, z, 1.5, i => { if (this.world.trees[i]) { for (let k = 0; k < 7; k++) this.throwBody('chunkBeam', i % this.world.n, this.world.heights[i] + 0.5 + k * 0.2, Math.floor(i / this.world.n), (Math.random() - 0.5) * 9, 3 + Math.random() * 6, (Math.random() - 0.5) * 9, { size: 0.5 + Math.random() * 0.5, hot: k < 2 }); } this.ignite(i); });
      if (!quiet) this.blast(x, z, 7, 5.5, { cause: 'lightning' }); if (!quiet) { this.changed = true; this.log('Lightning struck.'); }
    }
    canBurn(i) { return this.walkable(i) && (this.world.trees[i] > 0 || this.obj[i] === BUSH || (this.obj[i] === HOUSE && !this.grade[i]) || this.obj[i] === FARM); }
    ignite(i, always) { if (!this.fires.has(i) && (this.canBurn(i) || (always && this.walkable(i) && !this.world.river[i]))) this.fires.set(i, 5 + Math.random() * 3); }
    startFire(x, z) { this.area(x, z, 1.5, i => this.ignite(i, true)); this.log('A fire was started.'); }
    burning(dt) {
      const n = this.world.n;
      for (const [i, left] of [...this.fires]) {
        if (this.canBurn(i)) for (let k = 0; k < 8; k++) if (Math.random() < dt * (this.drought ? 0.16 : 0.075) * 2.6) { const j = i + STEP_X[k] + STEP_Z[k] * n; if (j < 0 || j >= this.obj.length || !this.canBurn(j)) continue; const lean = S.clamp(1 + (this.world.heights[j] - this.world.heights[i]) * 0.45 + STEP_X[k] * 0.4, 0.2, 2.6); if (Math.random() < lean / 2.6) this.ignite(j); }
        if (Math.random() < dt) for (const p of this.people) {
          const d = Math.hypot(p.x - i % n, p.z - Math.floor(i / n));
          if (d < 5 && (!p.fear || this.time > p.fear.until)) { this.remember(p, 'I ran from a fire.'); p.task = null; p.fear = { x: i % n, z: Math.floor(i / n), until: this.time + 4 }; }
          if (d < 1.2) { p.health -= 18; p.cause = 'fire'; }
        }
        if (left - dt > 0) this.fires.set(i, left - dt);
        else {
          this.fires.delete(i); this.world.trees[i] = 0; this.burn[i] = 1; this.changed = true;
          if (this.obj[i] === HOUSE) this.log('A house burned down.');
          if (this.obj[i] >= BUSH && this.obj[i] <= FARM) { this.obj[i] = NONE; this.stock[i] = 0; }
        }
      }
    }
    addRain(x, z, radius) { this.rains.push({ x, z, radius, t: 12 }); this.log('Rain fell.'); }
    raining(dt) {
      for (const r of this.rains) {
        r.t -= dt;
        this.area(r.x, r.z, r.radius, i => {
          if (this.fires.has(i) && Math.random() < dt * 0.9) this.fires.delete(i);
          if (this.obj[i] === BUSH) this.stock[i] = Math.min(6, this.stock[i] + dt * 0.45);
          else if (this.obj[i] === FARM) this.stock[i] = Math.min(12, this.stock[i] + dt * 0.8);
          this.burn[i] = Math.max(0, this.burn[i] - dt * 0.08);
        });
        for (const p of this.people) if (Math.hypot(p.x - r.x, p.z - r.z) < r.radius) p.thirst = Math.max(0, p.thirst - dt * 6);
      }
      this.rains = this.rains.filter(r => r.t > 0); this.changed = true;
    }
    addMeteor(x, z) { this.meteors.push({ x, z, t: 1.6 }); }
    impact(m) {
      const w = this.world, R = 8; if (w.heightAt(m.x, m.z) < w.water - 1) { this.splash(m.x, m.z, 9, 6.5); this.blast(m.x, m.z, 9, 12, { cause: 'a meteor' }); this.scare(m.x, m.z, 40, 'A burning rock fell into the sea.'); this.log('A meteor fell into the sea.'); return; }
      this.blast(m.x, m.z, 24, 24, { cause: 'a meteor', hot: 0.3 }); for (let k = 0; k < 46; k++) { const a = Math.random() * 6.283, v = 4 + Math.random() * 10; this.throwBody('chunkRock', m.x + Math.cos(a) * 3, w.heightAt(m.x, m.z) + 1, m.z + Math.sin(a) * 3, Math.cos(a) * v, 8 + Math.random() * 12, Math.sin(a) * v, { size: 0.5 + Math.random() * 1.3, r: 0.25, tint: [0.3, 0.24, 0.18], light: 0.3, hot: k % 5 === 0 }); }
      this.area(m.x, m.z, R * 1.5, (i, d) => {
        const bowl = d < R ? -(1 - (d / R) ** 2) * 4.5 : 0, lip = Math.exp(-(((d - R) / 1.8) ** 2)) * 1.1;
        w.heights[i] = S.clamp(w.heights[i] + bowl + lip, S.LOW, S.HIGH);
        if (d < R + 1) { w.trees[i] = 0; w.river[i] = 0; this.obj[i] = NONE; this.stock[i] = 0; this.burn[i] = 1.3; this.fires.delete(i); }
        else if (Math.random() < 0.35) this.ignite(i);
      });
      for (const p of this.people) if (Math.hypot(p.x - m.x, p.z - m.z) < R * 0.5) { p.health = 0; p.cause = 'a meteor'; }
      for (const a of this.animals) if (Math.hypot(a.x - m.x, a.z - m.z) < R * 0.5) a.health = 0;
      this.scare(m.x, m.z, 40, 'A burning rock fell from the sky.');
      this.blasts.push({ x: m.x, z: m.z, t: 2.2, life: 2.2, size: 9 });
      this.landChanged(); this.landMoved = true; this.log('A meteor hit the ground.');
    }
    bless(x, z, radius) {
      let c = 0;
      for (const p of this.people) if (Math.hypot(p.x - x, p.z - z) < radius) { p.health = 100; p.hunger = p.thirst = 0; p.energy = 100; this.remember(p, 'I suddenly felt full of life.'); c++; }
      this.blasts.push({ x, z, t: 2, life: 2, size: radius, kind: 'bless' });
      return c;
    }
    erase(x, z, radius) { let cut = false; this.area(x, z, radius, i => { if (this.obj[i] || this.wall[i] || this.bridge[i] || this.road[i]) { if (this.bridge[i]) cut = true; this.obj[i] = this.wall[i] = this.bridge[i] = this.road[i] = this.spin[i] = NONE; this.stock[i] = 0; this.changed = true; } }); if (cut) this.findCoasts(); }
    // One new person joins the nearest village.
    addSettler(x, z, race, mind) {
      const k = this.nearestVillage(x, z);
      if (k < 0 || !this.walkable(this.world.index(x, z))) return null;
      const p = this.addPerson(x, z, k, 18 + Math.floor(Math.random() * 12), MINDS[mind] ? mind : undefined, race);
      if (p) this.remember(p, `I arrived and joined ${this.villages[k].name}.`);
      return p;
    }

    // --- deciding -------------------------------------------------------------
    decide(p) {
      const v = this.villages[p.village], own = MINDS[p.mind], way = FOCUS[v.focus] || {}, night = this.hour < 6 || this.hour > 20;
      const m = k => own[k] * (way[k] || 1);                    // my own mind, times my village's way of life
      const need = n => (n / 100) ** 2 * own.care;
      const adult = p.age >= 14, fit = adult && p.age < RACES[p.race].life + 5, here = this.crowd(p.village);
      const seen = this.survey(p.village), { farms, wells, plain } = seen, civic = adult ? this.nextCivic(p.village, here) : null, grand = civic && S.CIVIC[civic], better = plain && this.improveCost(v, this.bestGrade(v));
      const cheap = this.has(v, 'bronze') ? 0.7 : 1, short = Math.max(0, 1 - v.food / this.wantFood(v, here)), day = night ? (this.has(v, 'electric') ? 0.8 : 0.4) : 1;
      const options = [
        ['drink', need(p.thirst) * 2.4, 'I am thirsty'],
        ['eat', need(p.hunger) * 2.2, 'I am hungry'],
        ['sleep', (1 - p.energy / 100) ** 2 * 2 + (night ? 0.45 : 0), night ? 'it is night' : 'I am tired'],
        ['talk', (p.social / 100) * 0.45 * m('social'), 'I want company'],
        ['home', Math.hypot(p.x - v.x, p.z - v.z) > 38 ? (night ? 0.8 : 0.3) / Math.max(0.6, own.explore) : 0, 'I miss home'],
        ['explore', 0.1 * m('explore'), adult ? 'I am curious' : 'I want to play'],
      ];
      if (adult) options.push(
        ['gather', short * 0.7 * m('stock'), `${v.name} is short of food`],
        ['chop', Math.max(0, 1 - v.wood / (grand || better ? 52 : 30)) * 0.45 * m('build'), `${v.name} needs wood`],
        ['house', v.wood >= 10 * cheap && this.wantHomes(v, here, seen) ? 0.55 * m('build') : 0, 'people need a home'],
        ['farm', v.wood >= 6 * cheap && farms < Math.ceil(here / 3) ? 0.45 * m('build') : 0, 'farms give steady food'],
        ['well', v.wood >= 12 * cheap && wells < Math.ceil(here / 12) ? 0.5 * m('build') : 0, 'water should be close'],
        ['wall', v.fort && v.wood >= 4 && this.nextWall(v) >= 0 ? (this.busy(p.village) ? 0.7 : this.missingWall(v) >= 0 ? 0.5 : 0.36) * m('build') * (seen.homes ? 1 : 0.5) : 0, 'our fortress keeps everyone safe'],
        ['tend', p.trade === 'farmer' && farms ? 0.2 : 0, 'the fields need me'],
        ['civic', grand && this.bill(v, grand) && !this.crewsOf(p.village).raising ? 0.6 * m('build') : 0, grand ? `${v.name} should have a ${grand.label}` : ''],
        ['improve', seen.hurt && v.wood >= 3 ? 0.62 * m('build') : better && this.bill(v, better) ? 0.42 * m('build') : 0, seen.hurt ? 'a broken building needs repair' : 'our homes could be better'],
        ['saw', this.postOf(p.village, 'sawmill') >= 0 && (v.logs || 0) >= 4 ? 0.34 * m('build') : 0, 'the logs must become boards'],
        ['serve', p.firm !== undefined && !night && this.ownPost(p) && S.FIRMS[S.CIVIC_NAME[this.obj[p.firm]]].job === 'serve' ? 0.42 : 0, 'they pay me for it'],
        ['forge', this.postOf(p.village, 'smithy') >= 0 && v.wood >= 12 && (v.tools || 0) < here * 1.5 ? 0.3 * m('build') : 0, 'good tools make every job quicker'],
        ['study', 0.13 * m('study') * day, 'I want to understand the world'],
        ['train', 0.13 * (this.law(v, 'militia') ? 2 : 1) * m('train') * day * (1.2 - p.strength / 100), 'I want to be stronger'],
        ['mine', v.gold < 90 + v.rank * 40 ? (v.gold < 12 ? 0.2 : 0.12) * m('mine') * day : 0, `${v.name} wants gold`],
        ['plant', 0.1 * m('nature') * day, 'the forest should grow'],
        ['care', this.startCare(p) ? (this.law(v, 'healers') ? 0.8 : 0.4) * own.care : 0, 'someone is ill']);
      if (fit && !night) options.push(
        ['hunt', v.food < this.wantFood(v, here) + here * 3 && !(this.law(v, 'game') && this.animals.length < 130) ? (0.05 + short * 0.4) * m('hunt') : 0, 'meat feeds the village'],
        ['visit', this.time > (p.nextVisit || 0) ? 0.13 * m('social') * (p.partner ? 0.6 : 1.4) : 0, 'our friends are expecting me'],
        ['trade', this.time > p.nextTrade ? 0.17 * m('trade') : 0, 'there is a good deal to make'],
        ['raid', this.time > p.nextRaid && p.health > 80 ? (0.03 + short * 0.18) * m('raid') : 0, 'the strong take what they need']);
      if (p.firm !== undefined) { const f = this.ownPost(p); if (f) for (const o of options) if (o[0] === S.FIRMS[f.kind].job && o[1] > 0) { o[1] = o[1] * 1.5 + 0.12; o[2] = 'they pay me for it'; } }
      this.sway(p, options); this.reason(p, options); this.daily(p, options);
      for (const o of options) if (o[1] > 0) o[1] += Math.random() * own.noise * (1 - p.traits.calm * 0.3);
      options.sort((a, b) => b[1] - a[1]);
      p.why = options.slice(0, 3).map(o => ({ what: o[0], score: o[1], reason: o[2] }));
      for (const [what, score, reason] of options.slice(0, 6)) if (score > 0 && this.start(p, what)) { p.task.reason = reason; return; }
      this.start(p, 'explore');
      // Cut off by water or walls: look around for a while before trying everything again.
      if (p.task) { p.task.reason = 'nothing else was possible'; p.stuck = 0; } else { p.stuck = Math.min(6, (p.stuck || 0) + 1); p.tryAt = this.time + p.stuck * 0.8; }
    }
    survey(k) {
      const old = this.surveys.get(k), v = this.villages[k];
      if (old && this.time - old.at < 2 && this.time >= old.at) return old;
      // One look around the village counts everything that stands there.
      const now = { at: this.time, homes: 0, farms: 0, wells: 0, room: 0, plain: 0, hurt: 0, list: [], civic: {}, posts: {}, works: [] }, best = this.bestGrade(v);
      this.area(v.x, v.z, 25 + (v.wide || 0), i => {
        const o = this.obj[i]; if (o <= BUSH || (this.owner[i] && this.owner[i] !== k + 1)) return;
        if (this.broken[i]) now.hurt++; if (o === HOUSE) { now.homes++; now.room += S.ROOM[this.grade[i]]; now.list.push(i); if (this.grade[i] < best) now.plain++; } else if (o === FARM) now.farms++; else if (o <= SPRING) now.wells++; else { const id = S.CIVIC_NAME[o]; now.civic[id] = (now.civic[id] || 0) + 1; now.works.push([id, i]); if (now.posts[id] === undefined || Math.random() < 0.5) now.posts[id] = i; }
      });
      this.surveys.set(k, now); return now;
    }
    // Turn a choice into a walk plus a job. Returns false if it cannot be done.
    start(p, what) {
      const v = this.villages[p.village], w = this.world;
      let go = null, time = 2, extra;
      const food = i => (this.obj[i] === BUSH || this.obj[i] === FARM) && this.stock[i] >= 1;
      // Most people stay on their own land. A few do not care whose tree it is.
      const greedy = Math.random() < 0.12 + Math.max(0, -p.traits.kind) * 0.25, ours = i => { const r = this.ruler(i); return greedy || r < 0 || r === p.village || !this.crowd(r) || this.pact(r, p.village) === 'alliance'; };
      const toVillage = () => this.route(p.x, p.z, i => Math.hypot(i % w.n - v.x, Math.floor(i / w.n) - v.z) < 3, 60000);
      const mine = what === 'serve' || what === 'saw' || what === 'forge' || what === 'mine' ? this.ownPost(p) : null, hired = mine && S.FIRMS[mine.kind].job === what ? mine.at : -1;
      if (what === 'drink') { go = this.follow(p, this.arrows('drink', i => this.drinkable(i), 12)); if (go && go.path.length > 170) go = null; }
      else if (what === 'serve') { if (hired < 0) return false; go = this.toPost(p, hired, 1.4, 3); extra = hired; time = 9; }
      else if (what === 'eat') {
        // From my pocket, or whatever is nearest: a bush, a field, our stores, or a friendly village.
        const hosts = this.villages.filter((o, k) => o.food >= 1 && (k === p.village || (Math.abs(o.x - p.x) < 90 && Math.abs(o.z - p.z) < 90 && this.relation(p.village, k) > -40))), tables = new Set(); for (const o of hosts) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (a * a + b * b < 9) tables.add((o.z + b) * w.n + o.x + a);
        go = p.food >= 1 ? { path: [] } : null; if (!go) { const g = this.follow(p, this.arrows('eat', food, 8, true)); go = g && (food(g.goal) || tables.has(g.goal)) ? g : this.route(p.x, p.z, i => food(i) || tables.has(i), 60000); }
      }
      else if (what === 'home') go = toVillage(), time = 1;
      else if (what === 'attend') { const m = this.invited(p); if (!m) return false; go = this.toPost(p, this.world.index(m.x, m.z), 1.4, 4.2); time = S.clamp(m.until - this.time - 2, 3, 10); extra = m.kind; }
      else if (what === 'tend') { go = this.route(p.x, p.z, i => this.obj[i] === FARM && this.owner[i] === p.village + 1 && S.hash(i, p.id, this.day) < 0.45, 9000); time = 7; }
      else if (what === 'gather') go = this.route(p.x, p.z, i => food(i) && ours(i)), time = 4;
      else if (what === 'chop') go = this.route(p.x, p.z, i => w.trees[i] > 0 && ours(i)), time = 5;
      else if (what === 'saw' || what === 'forge') { const c = hired >= 0 ? hired : this.postOf(p.village, what === 'saw' ? 'sawmill' : 'smithy'); if (c < 0) return false; go = this.toPost(p, c); extra = c; time = 9; }
      else if ((what === 'mine' && this.postOf(p.village, 'mine') >= 0) || (what === 'train' && this.postOf(p.village, 'yard') >= 0) || (what === 'study' && this.postOf(p.village, 'school') >= 0)) { const c = hired >= 0 ? hired : this.postOf(p.village, { mine: 'mine', train: 'yard', study: 'school' }[what]); go = this.toPost(p, c, 1.5, what === 'study' ? 3.4 : 2.7); extra = c; time = what === 'mine' ? 8 : 9; }
      else if (what === 'study' || what === 'train') { const ring = what === 'study' ? 2.2 : 3.6; go = this.route(p.x, p.z, i => { const d = Math.hypot(i % w.n - v.x, Math.floor(i / w.n) - v.z); return d < ring + 1 && d > ring - 1 && this.obj[i] === NONE; }); time = 9; }
      else if (what === 'wall') { const i = this.nextWall(v); if (i < 0) return false; const x = i % w.n, z = Math.floor(i / w.n); go = this.route(p.x, p.z, j => j !== i && Math.hypot(j % w.n - x, Math.floor(j / w.n) - z) < 2.3 && !this.solid(j), 40000); extra = i; time = 5; }
      else if (what === 'mine') go = this.route(p.x, p.z, i => w.biomeAt(i % w.n, Math.floor(i / w.n)) === 5 && Math.hypot(i % w.n - v.x, Math.floor(i / w.n) - v.z) < 40, 6000), time = 8;
      else if (what === 'plant') { const a = Math.random() * 6.283, r = 7 + Math.random() * 9, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r; go = this.route(S.clamp(x, 2, w.size - 2), S.clamp(z, 2, w.size - 2), i => this.walkable(i) && !w.trees[i] && !this.obj[i] && !w.river[i] && w.biomeAt(i % w.n, Math.floor(i / w.n)) <= 2, 60); if (go) go = this.route(p.x, p.z, i => i === go.goal, 6000); time = 4; }
      else if (what === 'hunt') {
        const a = this.animalNear(p.x, p.z, 45, o => { const s = this.species(o.kind); return s.power < this.might(p) * 1.3 && Math.hypot(o.x - v.x, o.z - v.z) < 55; });
        if (!a) return false;
        extra = a.id; go = this.route(p.x, p.z, i => Math.hypot(i % w.n - a.x, Math.floor(i / w.n) - a.z) < 1.5, 7000); time = 1.5;
      } else if (what === 'trade') {
        extra = this.dealFor(p); if (!extra) { p.nextTrade = this.time + 8; return false; }
        const o = this.villages[extra.to]; go = this.route(p.x, p.z, i => Math.hypot(i % w.n - o.x, Math.floor(i / w.n) - o.z) < 2.5, 40000); time = 3; if (!go) p.nextTrade = this.time + 60;
      } else if (what === 'visit') {
        extra = this.hostFor(p); if (extra < 0) { p.nextVisit = this.time + 20; return false; }
        const o = this.villages[extra]; go = this.route(p.x, p.z, i => Math.hypot(i % w.n - o.x, Math.floor(i / w.n) - o.z) < 3, 40000); time = 6; if (!go) p.nextVisit = this.time + 90;
      } else if (what === 'raid') {
        const o = this.targetFor(p); if (!o) return false;
        extra = o.k; const t = this.villages[o.k]; go = this.route(p.x, p.z, i => Math.hypot(i % w.n - t.x, Math.floor(i / w.n) - t.z) < 2.5, 40000); time = 2; if (!go) p.nextRaid = this.time + 90;
      }
      else if (what === 'care') { const o = this.startCare(p); if (!o) return false; extra = o.id; const at = w.index(Math.round(o.x), Math.round(o.z)); go = this.route(p.x, p.z, i => i === at || (Math.abs(i % w.n - o.x) < 1.6 && Math.abs(Math.floor(i / w.n) - o.z) < 1.6), 5000); time = 6; }
      else if (what === 'sleep') { go = p.home !== null && this.obj[p.home] === HOUSE ? this.routeTo(p.x, p.z, p.home) : this.route(p.x, p.z, i => { if (this.obj[i] || w.river[i]) return false; for (let k = 0; k < 8; k++) if (this.solid(i + STEP_X[k] + STEP_Z[k] * w.n)) return false; return true; }, 400) || { path: [], goal: w.index(Math.round(p.x), Math.round(p.z)) }; time = this.nightLength(p); }
      else if (what === 'improve') { const top = this.bestGrade(v), hurt = this.survey(p.village).hurt && v.wood >= 3; go = this.route(p.x, p.z, i => (hurt ? this.broken[i] && this.pieced(i) : this.obj[i] === HOUSE && this.grade[i] < top) && this.owner[i] === p.village + 1, 9000); time = 10 / RACES[p.race].build; }
      else if (what === 'house' || what === 'farm' || what === 'well' || what === 'civic') {
        // The middle is kept for public buildings, homes stand around it, and fields lie outside.
        const from = what === 'farm' ? 9 : what === 'house' ? 6.5 : 0, far = i => Math.hypot(i % w.n - v.x, Math.floor(i / w.n) - v.z);
        // The village keeps a list of good plots. Each builder takes one that nobody else is working on.
        const site = this.plotFor(p, what); go = site >= 0 ? { goal: site } : null; void from; void far;
        if (what === 'civic' && this.nextCivic(p.village, this.crowd(p.village)) === 'harbour') { const c = this.coast(p.village); go = c >= 0 ? { goal: c } : null; }
        if (what === 'civic' && this.nextCivic(p.village, this.crowd(p.village)) === 'mine') { const c = this.quarry(p.village); go = c >= 0 ? { goal: c } : null; }
        if (go && this.people.some(o => o !== p && o.task && o.task.site === go.goal)) return false;             // one builder for each site
        if (go) go = this.routeTo(p.x, p.z, go.goal); time = what === 'civic' ? 14 : 8; if (what === 'civic') extra = this.nextCivic(p.village, this.crowd(p.village));
      } else if (what === 'talk') {
        const others = []; for (const o of this.squares ? this.close(p.x, p.z, 25, true) : this.people) if (o !== p && o.health > 0 && Math.abs(o.x - p.x) < 25 && Math.hypot(o.x - p.x, o.z - p.z) < 25 && !o.order && (o.village === p.village || !this.atWar(p.village, o.village))) others.push(o);
        if (!others.length) return false;
        const single = o => !p.partner && !o.partner && p.age >= 18 && o.age >= 18 && o.female !== p.female && !p.parents.includes(o.id) && !o.parents.includes(p.id) && !p.parents.some(q => o.parents.includes(q)) && Math.abs(o.age / RACES[o.race].life - p.age / RACES[p.race].life) < 0.3, child = this.wantsChild(p), like = o => (p.bonds[o.id] || 0) + this.view(p, o.race) * 0.3 + (single(o) ? 45 : 0) + (child && o.id === p.partner ? 300 : 0) + this.regard(p, o.id) * 0.5 + (p.aim && p.aim.id === 'court' && p.aim.who === o.id ? 90 : 0) - (p.rival && p.rival.id === o.id ? 60 : 0); const best = [null, null, null], top = [-1e9, -1e9, -1e9];                    // the three they would most like to see, without sorting everybody
        for (const o of others) { const s = like(o); if (s > top[0]) { top[2] = top[1]; best[2] = best[1]; top[1] = top[0]; best[1] = best[0]; top[0] = s; best[0] = o; } else if (s > top[1]) { top[2] = top[1]; best[2] = best[1]; top[1] = s; best[1] = o; } else if (s > top[2]) { top[2] = s; best[2] = o; } }
        const o = best[child && best[0].id === p.partner ? 0 : Math.floor(Math.random() * Math.min(3, others.length))];
        { const at = w.index(Math.round(o.x), Math.round(o.z)); go = this.solid(at) ? this.route(p.x, p.z, i => i === at, 3000) : this.routeTo(p.x, p.z, at); } extra = o.id; time = 3;
      } else {
        const reach = p.mind === 'Explorer' ? 30 : 9;
        const tx = S.clamp(Math.round(p.x + (Math.random() - 0.5) * reach * 2), 0, w.size), tz = S.clamp(Math.round(p.z + (Math.random() - 0.5) * reach * 2), 0, w.size);
        go = this.solid(w.index(tx, tz)) ? null : this.routeTo(p.x, p.z, w.index(tx, tz), 4000); time = 1;
      }
      if (!go || ((what === 'explore' || what === 'gather' || what === 'chop' || what === 'plant' || what === 'hunt' || what === 'mine') && this.shuns(p, go.goal) && Math.random() < 0.85)) return false;      // bad memories keep people away
      if (what === 'house' || what === 'farm' || what === 'well' || what === 'civic') time /= RACES[p.race].build;
      time /= 1 + this.craft(p, what) * 0.6; if ((v.tools || 0) >= 1 && S.JOB_SKILL[what] && what !== 'study' && what !== 'trade') { time *= 0.75; v.tools -= 0.05; }
      p.task = { what, path: go.path, goal: go.goal, left: time, other: extra, reason: '' }; if (what === 'house' || what === 'farm' || what === 'well' || what === 'civic') p.task.site = go.goal;
      return true;
    }

    // Children trot, grown people stride, and the old take their time.
    gait(p) { const a = p.age / RACES[p.race].life; return p.age < 14 ? 2.3 + p.age * 0.06 : a > 0.75 ? Math.max(1.9, 3.4 - (a - 0.75) * 5) : 3.4; }
    // The plots somebody is walking to or working on right now.
    sitesInUse(p) { const l = []; for (const o of this.people) if (o !== p && o.task && o.task.site !== undefined) l.push(o.task.site); return l; }
    // Plots for new buildings, worked out once for everybody and used until something changes.
    plotFor(p, what) {
      const v = this.villages[p.village], w = this.world, n = w.n, kind = what === 'well' ? 'civic' : what, all = (this.plots ||= new Map()), key = p.village + kind; let plan = all.get(key);
      const sites = this.sitesInUse(p), busy = i => { for (const c of sites) if (Math.hypot(c % n - i % n, Math.floor(c / n) - Math.floor(i / n)) < 3.8) return true; return false; }, pickOne = () => { for (const i of plan.list) if (this.buildable(i) && !busy(i)) return i; return -1; };
      if (plan && this.time < plan.until && this.time >= plan.at) { const i = pickOne(); if (i >= 0) return i; if (this.time < plan.at + (plan.list.length ? 32 : 55)) return -1; }
      const from = kind === 'farm' ? 9 : kind === 'house' ? 6.5 : 0, far = i => Math.hypot(i % n - v.x, Math.floor(i / n) - v.z), list = [], good = i => { if (!this.buildable(i) || list.some(j => Math.hypot(i % n - j % n, Math.floor(i / n) - Math.floor(j / n)) < 3.9)) return false; list.push(i); return list.length >= 14; };
      if (kind !== 'farm' && v.fort) this.route(v.x, v.z, i => far(i) >= from && this.insideFort(v, i, 3.4) && good(i), 2600 + (v.wide || 0) * 200);
      if (list.length < 3) this.route(v.x, v.z, i => { const d = far(i); if (d < from || d > 21 + (v.wide || 0)) return false; const r = this.ruler(i); return (r < 0 || r === p.village) && good(i); }, 3200);
      if (!list.length) this.route(v.x, v.z, good, 9000); plan = { list, at: this.time, until: this.time + (list.length ? 40 : 60) }; all.set(key, plan); return pickOne();
    }

    finish(p) {
      const t = p.task, v = this.villages[p.village], i = t.goal;
      p.task = null; this.think(p, t.what); this.practise(p, t.what); this.wage(p, t.what); const good = 1 + this.craft(p, t.what) * 0.5; const meal = this.has(v, 'pottery') ? 75 : 55;
      if (t.what === 'drink' && i !== undefined && this.drinkable(i)) p.thirst = 0;
      else if (t.what === 'eat') {
        if (p.food >= 1) { p.food--; p.hunger = Math.max(0, p.hunger - meal); }
        else if (i !== undefined && this.stock[i] >= 1) { this.stock[i]--; p.hunger = Math.max(0, p.hunger - meal); this.changed = true; }
        else { const host = this.villages[this.nearestVillage(p.x, p.z)]; if (host.food >= 1 && Math.hypot(host.x - p.x, host.z - p.z) < 6) { const small = this.law(host, 'ration') && p.age >= 14; host.food -= small ? 0.55 : 1; this.payMeal(p, host); p.hunger = Math.max(0, p.hunger - meal * (small ? 0.75 : 1)); } }
      } else if (t.what === 'gather' && this.stock[i] >= 1) {
        let got = Math.min(5, Math.floor(this.stock[i])); this.stock[i] -= got; this.changed = true; this.trespass(p, i, 'picking food');
        if (this.obj[i] === FARM) got = Math.round(got * (this.has(v, 'plough') ? 1.35 : 1) * (this.has(v, 'machines') ? 1.35 : 1) * (this.survey(p.village).civic.mill ? 1.25 : 1) * (this.survey(p.village).civic.granary ? 1.1 : 1) * good);
        const keep = Math.min(got, Math.max(0, (p.mind === 'Dreamer' ? 4 : 2) - p.food));
        p.food += keep; v.food += got - keep;
      } else if (t.what === 'chop' && this.world.trees[i]) { if (!(this.law(v, 'forest') && Math.random() < 0.9) && (!this.has(v, 'forestry') || Math.random() < 0.3)) this.world.trees[i] = 0; this.trespass(p, i, 'cutting trees'); if (this.postOf(p.village, 'sawmill') >= 0) v.logs = Math.min(60, (v.logs || 0) + 5); v.wood += Math.round((this.law(v, 'forest') ? 6 : 8) * RACES[p.race].chop * good); this.changed = true; }
      else if (t.what === 'saw') { if ((v.logs || 0) >= 4) { v.logs -= 4; v.wood += Math.round(7 * good); } }
      else if (t.what === 'forge') { if (v.wood >= 2) { v.wood -= 2; v.tools = (v.tools || 0) + 3 * good; v.gold += 2; } }
      else if (t.what === 'train') p.strength = Math.min(100, p.strength + (t.other !== undefined ? 4.5 : 3) * RACES[p.race].power);
      else if (t.what === 'wall') this.layWall(p, t.other);
      else if (t.what === 'mine') { this.trespass(p, i, 'digging for gold'); v.gold += Math.round(3 * RACES[p.race].mine * (this.has(v, 'iron') ? 1.5 : 1) * (t.other !== undefined ? 1.5 : 1) * good); }
      else if (t.what === 'care') this.finishCare(p, t.other);
      else if (t.what === 'plant') { if (this.walkable(i) && !this.obj[i]) { this.world.trees[i] = this.world.treeFor(i % this.world.n, Math.floor(i / this.world.n), 1); this.changed = true; } }
      else if (t.what === 'hunt') this.finishHunt(p, t.other);
      else if (t.what === 'trade') this.finishTrade(p, t.other);
      else if (t.what === 'raid') this.finishRaid(p, t.other);
      else if (t.what === 'visit') this.finishVisit(p, t.other);
      else if (t.what === 'improve' && i !== undefined && this.broken[i] && this.pieced(i)) {       // put a few pieces back, the walls before the roof
        if (v.wood < 2) return; v.wood -= 2; let done = 0; for (let q = 0; q < 18 && done < 6; q++) if (this.broken[i] >> q & 1) { this.broken[i] &= ~(1 << q); done++; } this.surveys.delete(p.village); this.changed = true; if (!this.broken[i]) this.remember(p, `I repaired a building in ${v.name}.`);
      } else if (t.what === 'improve') {
        const to = this.bestGrade(v), c = this.bill(v, this.improveCost(v, to)); if (!c || i === undefined || this.obj[i] !== HOUSE || this.grade[i] >= to) return;
        v.wood -= c.wood; v.gold -= c.gold; this.grade[i] = to; this.surveys.delete(p.village); this.changed = true; this.remember(p, `I rebuilt a home in ${v.name} ${to === 2 ? 'with many floors' : 'in stone'}.`);
      } else if (t.what === 'civic' && t.other && (t.other === 'harbour' ? i !== undefined && this.harbourFits(i) : this.buildable(i))) {
        const c = S.CIVIC[t.other], cost = this.bill(v, c); if (!cost || this.nextCivic(p.village, this.crowd(p.village)) !== t.other) return;
        v.wood -= cost.wood; v.gold -= cost.gold; this.build(i, c.type, p.village); this.surveys.delete(p.village); this.remember(p, `I built the ${c.label} of ${v.name}.`); this.say(`${v.name} built a ${c.label}.`);
      } else if ((t.what === 'house' || t.what === 'farm' || t.what === 'well') && this.buildable(i)) {
        const [type, full] = { house: [HOUSE, 10], farm: [FARM, 6], well: [WELL, 12] }[t.what], cost = Math.ceil(full * (this.has(v, 'bronze') ? 0.7 : 1));
        if (v.wood < cost) return;
        v.wood -= cost; this.build(i, type, p.village); this.surveys.delete(p.village);
        this.remember(p, `I built a ${t.what} in ${v.name}.`);
        this.log(`${p.name} built a ${t.what} in ${v.name}.`);
        if (type === HOUSE) p.home = i;
      } else if (t.what === 'talk') this.talk(p, this.byId(t.other));
      else if (t.what === 'attend') this.attended(p);
      else if (t.what === 'sleep') this.sleepOnIt(p);
      else if (t.what === 'tend' && i !== undefined && this.obj[i] === FARM) { this.stock[i] = Math.min(12, this.stock[i] + 3); v.food += 0.5 * good; this.changed = true; }
      else if (t.what === 'explore' && p.mind === 'Explorer' && Math.random() < 0.15) this.remember(p, 'I walked somewhere new.');
    }
    talk(p, o) {
      if (!o || Math.hypot(o.x - p.x, o.z - p.z) > 6) return;
      p.social = 0; o.social = Math.max(0, o.social - 50);
      if (p.village !== o.village) this.relate(p.village, o.village, 1);
      this.meet(p, o); this.meet(o, p); this.exchange(p, o); this.exchange(o, p);
      const mutual = (this.view(p, o.race) + this.view(o, p.race)) / 2, close = ((p.bonds[o.id] || 0) + (o.bonds[p.id] || 0)) / 2, change = Math.random() < S.clamp(this.affinity(p, o) + mutual * 0.003 + (this.has(this.villages[p.village], 'law') ? 0.08 : 0), 0.12, 0.97) ? 15 * (1 - Math.max(0, close) / 170) : -10 - Math.max(0, close) * 0.05;
      this.learn(p, o.race, change * 0.25); this.learn(o, p.race, change * 0.25);
      for (const [a, b] of [[p, o], [o, p]]) {
        const before = a.bonds[b.id] || 0, after = S.clamp(before + change, -100, 100);
        a.bonds[b.id] = after;
        if (before < 40 && after >= 40) { this.remember(a, `${b.name} became my friend.`); this.recall(a, 'friend', 30, b); } if (change < 0 && after < 0) this.recall(a, 'quarrel', -14, b);
        if (before > -20 && after <= -20) this.remember(a, `I argued with ${b.name} and do not trust them.`);
      }
      // Partners and children: two adults who care for each other, with food and a roof.
      const family = p.parents.includes(o.id) || o.parents.includes(p.id) || p.parents.some(k => o.parents.includes(k));
      const adults = p.age >= 18 && o.age >= 18 && p.female !== o.female && !family;
      if (adults && !p.partner && !o.partner && p.bonds[o.id] >= 55) {
        p.partner = o.id; o.partner = p.id; (p.loves ||= []).push(o.id); (o.loves ||= []).push(p.id);
        this.remember(p, `${o.name} and I became partners.`); this.remember(o, `${p.name} and I became partners.`);
        if (p.race !== o.race) { this.learn(p, o.race, 25); this.learn(o, p.race, 25); this.log(`${p.name}, ${p.race === 'Elf' || p.race === 'Orc' ? 'an' : 'a'} ${p.race.toLowerCase()}, and ${o.name}, ${o.race === 'Elf' || o.race === 'Orc' ? 'an' : 'a'} ${o.race.toLowerCase()}, became partners.`); }
        this.joinHomes(p, o); this.wedding(p, o);
      }
      const mother = p.female ? p : o, father = p.female ? o : p;
      if (p.partner === o.id && mother.age < RACES[mother.race].life * 0.7 && this.time > mother.nextChild && mother.hunger < 70 && (mother.kids || []).length < this.familyWish(mother) &&
          this.villages[mother.village].food >= 6 && (mother.home !== null || father.home !== null)) {
        const child = this.addPerson(mother.x, mother.z, mother.village, 0, Math.random() < 0.7 ? pick([p, o]).mind : undefined, pick([p, o]).race);
        if (!child) return;
        child.home = mother.home ?? father.home; child.food = 0; child.parents = [mother.id, father.id]; this.joinFamily(child, mother, father); child.strength = 4; S.inheritBody(child, mother, father); this.giveMind(child, mother, father); this.heritage(child, mother, father); { const v = this.villages[mother.village]; mother.nextChild = this.time + DAY * 2.9 * (this.moodOf(mother) < 40 ? 1.6 : 1) * (v.rank >= 2 ? 0.55 : 0.85) * (this.has(v, 'medicine') ? 0.8 : 1); }   // life is easier in a town
        this.remember(child, `I was born to ${mother.name} and ${father.name}.`);
        this.remember(mother, `${child.name} was born.`); this.remember(father, `${child.name} was born.`);
        this.log(`${child.name} was born in ${this.villages[mother.village].name}.`);
      }
    }

    // --- one step of time ------------------------------------------------------
    tick(dt) {
      this.time += dt;
      if (this.fires.size) this.burning(dt);
      if (this.rains.length) this.raining(dt);
      for (const m of this.meteors) if ((m.t -= dt) <= 0) this.impact(m);
      this.meteors = this.meteors.filter(m => m.t > 0);
      if (this.tornados.length) this.storming(dt);
      if (!this.livePhysics) this.physics(dt);
      this.shaking = Math.max(0, this.shaking - dt);
      this.animalTick(dt);
      this.politicsTick(dt);
      for (const b of this.blasts) b.t -= dt;
      this.blasts = this.blasts.filter(b => b.t > 0);
      const w = this.world, years = dt / (DAY * DAYS_PER_YEAR), N = this.people.length, dt0 = dt, years0 = years, far = this.focus && N > 220, coarse = N > 1200 ? 4 : 3; this.beats = (this.beats || 0) + 1; let thinking = 0; this.turn = N ? ((this.turn || 0) + 7) % N : 0;       // the first to think is somebody else each time
      for (let q = 0; q < N; q++) {
        const p = this.people[(q + this.turn) % N]; if (!p) continue; let step = 1; this.actor = p;
        // Big worlds: people far from what you look at take three small steps as one. Every one of them still lives, thinks and learns in full.
        if (far && !p.order && !p.brawl && !p.fly && !p.dazed && !p.wet && !(p.fear && this.time < p.fear.until) && Math.abs(p.x - this.focus[0]) + Math.abs(p.z - this.focus[1]) > this.focus[2]) { if ((p.id + this.beats) % coarse) continue; step = coarse; } const dt = dt0 * step, years = years0 * step;
        const v = this.villages[p.village]; p.age += years;
        const asleep = p.task && p.task.what === 'sleep' && !p.task.path.length;
        p.hunger = Math.min(100, p.hunger + dt * (asleep ? 0.36 : p.order ? 0.45 : 1.0) * S.bodyEffect(p).hunger * (1 + (p.chill || 0) * 0.35));
        p.thirst = Math.min(100, p.thirst + dt * (asleep ? 0.6 : p.order ? 0.5 : 1.4) * (this.has(v, 'water') ? 0.55 : 1) * (1 + (p.heat || 0) * 0.5));
        p.energy = S.clamp(p.energy + dt * (asleep ? (p.home !== null ? 7 : 4.5) : this.has(v, 'electric') ? -0.8 : -1.1), 0, 100);
        p.social = Math.min(100, p.social + dt * 1.2);
        if (p.hunger >= 100) { p.health -= dt * 2 * S.bodyEffect(p).starve; p.cause = 'hunger'; }
        else if (p.thirst >= 100) { p.health -= dt * 2.5; p.cause = 'thirst'; }
        else if (p.health > 0 && !p.sick) p.health = Math.min(100, p.health + dt * (this.has(v, 'medicine') ? 3 : this.has(v, 'herbs') ? 2 : 1));
        const old = RACES[p.race].life * (this.has(v, 'medicine') ? 1.15 : 1);
        if (p.age < 16 && p.strength < 16) p.strength += years * 1.2;
        if (p.age > old && Math.random() < years * (p.age - old) * 0.015) { p.health = 0; p.cause = 'old age'; }
        const i = w.index(Math.round(p.x), Math.round(p.z));
        if (p.health <= 0 || p.fly) continue; if (p.dazed) { if (this.time < p.dazed) continue; p.dazed = 0; }
        if (w.heights[i] <= w.water - 0.6 && !p.aboard && !this.bridge[i]) {                        // in deep water: swim for the nearest shore
          p.wet = (p.wet || 0) + dt; if (p.wet > 8) { p.health = 0; p.cause = 'drowning'; continue; }
          let shore = -1, best = 99; this.area(p.x, p.z, 7, (c, d) => { if (d < best && this.walkable(c) && !this.solid(c)) { best = d; shore = c; } });
          if (shore >= 0) { const sx = shore % w.n - p.x, sz = Math.floor(shore / w.n) - p.z, l = Math.hypot(sx, sz) || 1, m = Math.min(l, dt * 1.6); p.x += sx / l * m; p.z += sz / l * m; p.task = null; p.path = null; continue; }
        } else if (p.wet) p.wet = 0;

        if (p.brawl && !p.order && this.brawling(p, dt)) continue;
        if (this.obey(p, dt)) continue;
        if (p.fear && this.time < p.fear.until) {
          const a = Math.atan2(p.z - p.fear.z, p.x - p.fear.x);
          for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) { const fx = p.x + Math.cos(a + turn) * dt * 4, fz = p.z + Math.sin(a + turn) * dt * 4; if (this.canStand(fx, fz)) { p.x = fx; p.z = fz; break; } }
          continue;
        }
        // An urgent need interrupts whatever they were doing.
        if (p.task && ((p.thirst > 80 && p.task.what !== 'drink') || (p.hunger > 85 && p.task.what !== 'eat' && p.task.what !== 'drink' && p.thirst < 80))) p.task = null;
        if (!p.task) { if (p.tryAt > this.time) continue; const urgent = p.hunger > 75 || p.thirst > 70; if (!urgent && thinking >= 16) continue; thinking++; this.decide(p); }
        const t = p.task;
        if (!t) continue;
        let move = dt * this.gait(p) * RACES[p.race].speed * S.bodyEffect(p).speed * (this.road[i] ? 1.35 : 1);
        while (t.path.length && move > 0) {
          const next = t.path[0], nx = next % w.n, nz = Math.floor(next / w.n), d = Math.hypot(nx - p.x, nz - p.z);
          // Something was built across the way since they set off: stop and find another way.
          const here = Math.round(p.z) * w.n + Math.round(p.x), slant = next % w.n !== here % w.n && Math.floor(next / w.n) !== Math.floor(here / w.n) && this.wall[Math.floor(here / w.n) * w.n + next % w.n] === 1 && this.wall[Math.floor(next / w.n) * w.n + here % w.n] === 1;
          if (!this.walkable(next) || (next !== here && this.solid(next) && next !== t.goal) || slant) { p.task = null; if (this.fields) for (const f in this.fields) this.fields[f].stale = true; break; }
          if (d <= move) { p.x = nx; p.z = nz; move -= d; t.path.shift(); }
          else { this.wear[next] = Math.min(1, this.wear[next] + dt * 0.05); p.x += (nx - p.x) / d * move; p.z += (nz - p.z) / d * move; move = 0; }
        }
        if (p.task && !t.path.length && (t.left -= dt) <= 0) this.finish(p);
      }

      this.actor = null; const dead = this.people.filter(p => p.health <= 0);
      if (dead.length) {
        this.people = this.people.filter(p => p.health > 0);
        for (const d of dead) {
          this.bury(d); this.farewell(d);
          this.log(`${d.name} ${d.cause === 'battle' ? 'fell in battle' : `died of ${d.cause}`}, aged ${Math.floor(d.age)}.`);
          for (const p of this.people) {
            const mine = p.partner === d.id ? 'partner' : d.parents.includes(p.id) ? 'child' : (p.bonds[d.id] || 0) >= 40 ? 'friend' : '';
            if (p.partner === d.id) p.partner = null;
            if (mine) this.remember(p, `My ${mine} ${d.name} ${d.cause === 'battle' ? 'fell in battle' : `died of ${d.cause}`}.`);
            delete p.bonds[d.id];
          }
        }
      }
      this.climateTick();
      if (this.time - this.slowAt >= 1) { this.slowTick(this.time - this.slowAt); this.slowAt = this.time; }
      for (const s of this.strikes) s.t -= dt;
      this.strikes = this.strikes.filter(s => s.t > 0);
    }

    // Once per second of world time: plants grow with the weather, paths fade, burnt ground recovers.
    slowTick(dt) {
      const w = this.world, n = w.n, { obj, stock, wear, burn } = this; let bushes = 0;
      for (let i = 0; i < obj.length; i++) {
        const o = obj[i];
        if (o === BUSH || o === FARM) {
          if (o === BUSH) bushes++; const full = o === BUSH ? 6 : 12, g = this.growth(i % n, (i / n) | 0, o === FARM && this.fed(i));
          stock[i] = g > 0.04 ? Math.min(full, stock[i] + dt * g * (o === BUSH ? 0.05 : 0.215)) : Math.max(0, stock[i] - dt * 0.02);       // frost and drought spoil what is left outside
        }
        if (wear[i] > 0) wear[i] = Math.max(0, wear[i] - dt * 0.0011);
        if (burn[i] > 0) burn[i] = Math.max(0, burn[i] - dt * 0.006);
      }
      this.bushCount = bushes; this.wildGrowth(dt); this.bodyTick(dt); this.villages.forEach((v, k) => this.drowned(k)); this.statTick();
    }
    // Is this field watered by its village? It needs irrigation, and a river or lake close by.
    fed(i) {
      const v = this.villages[this.owner[i] - 1]; if (!v || !this.has(v, 'irrigation')) return false; let near = this.byWater.get(i);
      if (near === undefined) { near = false; const n = this.world.n; this.area(i % n, (i / n) | 0, 9, k => { if (this.fresh[k]) near = true; }); this.byWater.set(i, near); } return near;
    }
    save() {
      return structuredClone({ people: this.people.map(p => ({ ...p, task: null, fly: null, dazed: 0, chill: 0, heat: 0, moodAt: 0, fear: null, order: null, path: null, fighting: 0, brawl: null, avoid: null, aboard: false, ...(p.aboard ? { x: this.villages[p.village].x, z: this.villages[p.village].z } : {}) })), villages: this.villages.map((v, k) => { const back = this.ships.filter(s => s.from === k && !(s.phase === 'wait')); return back.length ? { ...v, food: v.food + back.reduce((t, s) => t + (s.cargo.food || 0), 0), wood: v.wood + back.reduce((t, s) => t + (s.cargo.wood || 0), 0), gold: v.gold + back.reduce((t, s) => t + (s.cargo.gold || 0), 0) } : v; }), treaties: this.treaties, wall: this.wall, bridge: this.bridge, spin: this.spin, broken: this.broken, pacts: this.pacts, truce: this.truce, events: this.events, wildlife: this.wildlife, animals: this.animals.map(a => ({ ...a, fly: null, dazed: 0 })), custom: this.custom,
        time: this.time, nextId: this.nextId, drought: this.drought, obj: this.obj, owner: this.owner, wear: this.wear, burn: this.burn, stock: this.stock, road: this.road, grade: this.grade, soil: this.soil, snow: this.snow, fronts: this.fronts, spell: this.spell, spellAt: this.spellAt, clime: this.clime, stats: this.stats, chronicle: this.chronicle, graves: this.graves, statAt: this.statAt, levelled: true });
    }
    load(d) {
      this.clear();
      for (const k of ['obj', 'owner', 'wear', 'burn', 'stock', 'road', 'grade', 'wall', 'bridge', 'spin', 'broken']) if (d[k]) this[k].set(d[k]);
      Object.assign(this, { people: d.people, villages: d.villages, events: d.events, time: d.time, nextId: Math.max(d.nextId, 1 + d.people.reduce((m, p) => Math.max(m, p.id || 0), 0)), drought: d.drought, wildlife: d.wildlife ?? (d.animals || []).length > 0, animals: d.animals || [], custom: d.custom || {}, pacts: d.pacts || {}, truce: d.truce || {}, treaties: d.treaties || {} });
      if (!d.pacts) this.villages.forEach((v, a) => this.villages.forEach((o, b) => { if (a < b) { v.rel ||= {}; o.rel ||= {}; v.rel[b] = o.rel[a] = S.clamp((v.rel[b] || 0) * 0.6 + S.firstFeeling(v.race || 'Human', o.race || 'Human'), -100, 100); } }));
      this.people = this.people.filter(p => Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.health)).map(S.person); this.animals = this.animals.filter(a => a && Number.isFinite(a.x) && Number.isFinite(a.z));      // someone without a place cannot be drawn or moved
      // Worlds saved by older versions: fill in what did not exist yet.
      for (const v of this.villages) { v.race ||= 'Human'; v.focus ||= 'Balanced'; v.gold ??= 12; v.knowledge ??= 0; v.rel ||= {}; if (!v.tech) this.learnOld(v); }
      for (const p of this.people) { p.race ||= 'Human'; p.strength ??= 20; p.parents ||= []; p.nextTrade ??= 0; p.nextRaid ??= this.time + DAY; if (!MINDS[p.mind]) p.mind = 'Planner'; if (!p.traits) { this.giveMind(p); for (const m of [...p.memories].reverse()) { const [, day, text] = m.match(/^Day (\d+): (.*)$/) || []; if (text && /born|partners|chose me|won the battle|settled|moved to|founded/.test(text)) p.life.push({ day: +day, text }); } } }
      // Worlds made before buildings were levelled into the ground: do it once now.
      this.graves = d.graves || []; this.graveMap = new Map(this.graves.map(g => [g.id, g]));
      if (this.neatBridges) { this.neatBridges(); this.tidyBridges(); }
      if (!d.levelled) { for (const v of this.villages) this.levelVillage(v); for (let i = 0; i < this.obj.length; i++) if (this.obj[i] > BUSH) this.levelFor(i, this.obj[i]); }
      this.findFreshWater(); this.startClimate(); this.slowAt = this.time;
      for (const k of ['soil', 'snow']) if (d[k]) this[k].set(d[k]); if (d.clime) Object.assign(this, { stats: d.stats || this.stats, chronicle: d.chronicle || [], statAt: d.statAt || 0, fronts: d.fronts || [], spell: d.spell || null, spellAt: d.spellAt, clime: d.clime });
    }
  }
  S.Sim = Sim;
  S.OBJ = { BUSH, HOUSE, FARM, WELL, SPRING, HALL: 6, SCHOOL: 7, MILL: 8, MARKET: 9, TOWER: 10, WORKSHOP: 11, HARBOUR: 12, CASTLE: 13 };
})();
