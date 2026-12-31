// Life in the water: schools of fish in the sea, the lakes and the rivers, the hunters that follow them, and the people who live from them.
// A school is one creature here, with a number of fish in it. Fishing takes real fish out of a real school, and it needs time to grow back.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, R = Math.random, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], MOST = 110;
  // home: which waters. n: fish in a full school. schools: how many schools a world this size carries. food: what one fish feeds. big: hunts, or is a single large animal.
  const FISH = S.FISH = {
    Herring: { shape: 'fishSlim', size: 0.2, color: [0.2, 0.29, 0.36], home: ['sea'], n: 26, schools: 12, food: 0.5, speed: 1.5, deep: 0.35, grow: 0.011 },
    Cod: { shape: 'fishStout', size: 0.34, color: [0.25, 0.22, 0.13], home: ['sea'], n: 11, schools: 8, food: 1.1, speed: 1, deep: 0.7, grow: 0.008 },
    Salmon: { shape: 'fishSlim', size: 0.32, color: [0.42, 0.22, 0.17], home: ['sea', 'river'], n: 12, schools: 8, food: 1, speed: 1.7, deep: 0.3, grow: 0.009 },
    Trout: { shape: 'fishSlim', size: 0.23, color: [0.27, 0.24, 0.12], home: ['river', 'lake'], n: 8, schools: 12, food: 0.7, speed: 1, deep: 0.2, grow: 0.009 },
    Carp: { shape: 'fishStout', size: 0.33, color: [0.33, 0.25, 0.1], home: ['lake'], n: 9, schools: 6, food: 0.9, speed: 0.6, deep: 0.4, grow: 0.009 },
    Duck: { shape: 'duck', size: 0.26, color: [0.3, 0.24, 0.17], home: ['lake', 'river', 'shore'], n: 6, schools: 7, food: 1.2, speed: 0.6, deep: 0, grow: 0.007, floats: true },
    Turtle: { shape: 'turtle', size: 0.42, color: [0.17, 0.19, 0.09], home: ['sea'], n: 2, schools: 4, food: 0, speed: 0.5, deep: 0.25, grow: 0.003, big: true },
    Dolphin: { shape: 'dolphin', size: 0.8, color: [0.2, 0.24, 0.28], home: ['sea'], n: 5, schools: 3, food: 0, speed: 2.6, deep: 0.35, grow: 0.002, big: true, hunts: true, leaps: true },
    Shark: { shape: 'shark', size: 1.05, color: [0.2, 0.23, 0.25], home: ['sea'], n: 1, schools: 3, food: 0, speed: 2.2, deep: 0.28, grow: 0, big: true, hunts: true },
    Whale: { shape: 'whale', size: 2.7, color: [0.1, 0.13, 0.17], home: ['sea'], n: 2, schools: 2, food: 0, speed: 0.7, deep: 0.55, grow: 0.0006, big: true, spouts: true },
  };
  S.TRADES.fisher = { label: 'Fisher', part: 'food', split: v => v.waters > 12 ? 0.32 : v.waters > 4 ? 0.16 : 0, does: ['fish', 'gather', 'tend'], skill: 'hunting', like: T => T.calm * 0.4 + T.curious * 0.15 };
  S.JOB_SKILL.fish = 'hunting';

  Object.assign(S.Sim.prototype, {
    startWaters() { this.fishes = []; this.waterAt = 0; },
    // sea, lake, river, or nothing.
    waterKind(x, z) { x = Math.round(x); z = Math.round(z); if (x < 1 || z < 1 || x > 255 || z > 255) return ''; const i = z * 257 + x, s = this.sea && this.sea[i]; return s ? (this.seaSize[s] >= 500 ? 'sea' : 'lake') : this.world.river[i] ? 'river' : ''; },
    fits(kind, x, z) { const k = this.waterKind(x, z), f = FISH[kind]; if (!k) return false; if (f.home.includes(k)) return kind !== 'Whale' && kind !== 'Shark' && kind !== 'Dolphin' || this.world.water - this.world.heightAt(x, z) > (kind === 'Whale' ? 2.2 : 1); return k === 'sea' && f.home.includes('shore') && this.world.water - this.world.heightAt(x, z) < 1.2; },
    addSchool(kind, x, z, n) { if (this.fishes.length >= MOST || !this.fits(kind, x, z)) return null; const f = FISH[kind], s = { id: this.nextId++, kind, fish: true, x, z, turn: R() * 6.283, n: n ?? f.n * (0.5 + R() * 0.5), tx: x, tz: z, wait: 0, hunger: 20 + R() * 30, until: 0 }; this.fishes.push(s); return s; },
    // Fill the waters of a new world, or of one saved before there were fish.
    stockWaters(share = 1) {
      const cells = { sea: [], lake: [], river: [], shore: [] }; for (let z = 2; z < 255; z++) for (let x = 2; x < 255; x++) { const k = this.waterKind(x, z); if (k && (k !== 'sea' || (x + z) % 3 === 0)) { cells[k].push([x, z]); if (k === 'sea' && this.world.water - this.world.heightAt(x, z) < 1.2) cells.shore.push([x, z]); } }
      const room = { sea: clamp(cells.sea.length / 5000, 0, 1), lake: clamp(cells.lake.length / 500, 0, 1), river: clamp(cells.river.length / 260, 0, 1), shore: clamp(cells.shore.length / 700, 0, 0.6) };
      for (const kind in FISH) { const f = FISH[kind], want = Math.round(f.schools * Math.min(1, f.home.reduce((t, h) => t + room[h], 0)) * share); let c = 0; for (let t = 0; t < 200 && c < want; t++) { const h = f.home[Math.floor(R() * f.home.length)], l = cells[h]; if (!l.length) continue; const [x, z] = l[Math.floor(R() * l.length)]; if (this.addSchool(kind, x, z)) c++; } }
    },

    // Every step: swimming.
    swim(dt) {
      for (const s of this.fishes) {
        const f = FISH[s.kind], flee = this.time < s.until, pace = f.speed * (s.state === 'chase' ? 1.25 : flee ? 1.7 : 0.5), d = Math.hypot(s.tx - s.x, s.tz - s.z); if (d < 0.35 || (s.wait -= dt) <= 0) { this.nextStroke(s, f); continue; }
        const step = Math.min(d, pace * dt), nx = s.x + (s.tx - s.x) / d * step, nz = s.z + (s.tz - s.z) / d * step; if (this.fits(s.kind, nx, nz)) { s.x = nx; s.z = nz; } else { s.wait = 0; s.blocked = (s.blocked || 0) + 1; }
      }
    },
    nextStroke(s, f) {
      const n = 257, here = this.waterKind(s.x, s.z), i = Math.round(s.z) * n + Math.round(s.x), w = this.world;
      if (s.kind === 'Salmon' && this.season === 2 && here === 'sea' && R() < 0.5) { const m = this.mouths().reduce((q, c) => { const e = Math.hypot(c % n - s.x, Math.floor(c / n) - s.z); return e < q[1] ? [c, e] : q; }, [-1, 45]); if (m[0] >= 0) { s.tx = m[0] % n; s.tz = Math.floor(m[0] / n); s.wait = m[1] < 3 ? 9 : 14; if (m[1] < 2.5) { s.x = s.tx; s.z = s.tz; s.run = this.time + DAY * 2.4; } return; } }
      if (here === 'river' || (here === 'lake' && s.run > this.time)) {                 // follow the stream; salmon climb it in autumn and return to the sea
        const up = s.kind === 'Salmon' ? (s.run > this.time ? 1 : -1) : 0, list = []; for (let k = 0; k < 8; k++) { const x = Math.round(s.x) + DX[k], z = Math.round(s.z) + DZ[k]; if (!this.fits(s.kind, x, z)) continue; const rise = w.heights[z * n + x] - w.heights[i], back = Math.cos(Math.atan2(DZ[k], DX[k]) - s.turn); list.push([back * 0.7 + rise * up * 3 + R() * 1.1, x, z]); }
        if (list.length) { const [, x, z] = list.sort((a, b) => b[0] - a[0])[0]; s.turn = Math.atan2(z - s.z, x - s.x); s.tx = x + (R() - 0.5) * 0.3; s.tz = z + (R() - 0.5) * 0.3; s.wait = 4; } else s.wait = 3; return;
      }
      for (let t = 0; t < 9; t++) { const a = s.turn + (R() - 0.5) * (1 + t * 0.7), far = (f.big ? 9 : 5) * (0.5 + R()), x = s.x + Math.cos(a) * far, z = s.z + Math.sin(a) * far; if (this.fits(s.kind, x, z) && this.fits(s.kind, (x + s.x) / 2, (z + s.z) / 2)) { s.turn = a; s.tx = x; s.tz = z; s.wait = far / f.speed * 2.4; s.blocked = 0; return; } } s.turn = R() * 6.283; s.wait = 0.6;
    },
    // Where rivers reach the sea.
    mouths() { if (this.mouthList && this.mouthAt === this.seaSize) return this.mouthList; const n = 257, l = []; for (let i = n; i < n * n - n; i++) if (this.world.river[i] && [1, -1, n, -n].some(d => this.sea[i + d] && this.seaSize[this.sea[i + d]] >= 500)) l.push(i); this.mouthAt = this.seaSize; return this.mouthList = l; },

    // Every two seconds: eating, growing, dying, dividing.
    watersTick() {
      if (this.time < this.waterAt) return; this.waterAt = this.time + 2; const dt = 2, all = this.fishes, sums = {}; for (const s of all) sums[s.kind] = (sums[s.kind] || 0) + 1; const young = [];
      for (const s of all) {
        const f = FISH[s.kind], foul = this.smog ? S.sampleGrid(this.smog, s.x, s.z) : 0, warm = clamp(0.55 + this.warmth(s.x, s.z) / 40, 0.35, 1.15);
        if (!this.waterKind(s.x, s.z)) { s.n -= dt * 0.6 * f.n; if (s.n <= 0.3) s.dead = true; continue; }                                // the water is gone
        if (f.hunts) {
          s.hunger = Math.min(100, s.hunger + dt * 0.55); s.state = ''; if (s.hunger > 38) { let prey = null, d = 34; for (const o of all) { const e = near(o, s); if (!FISH[o.kind].big && !FISH[o.kind].floats && o.n > 2.5 && e < d && this.waterKind(o.x, o.z) === 'sea') { d = e; prey = o; } } if (prey) { s.state = 'chase'; s.tx = prey.x; s.tz = prey.z; s.wait = 3; if (d < 2.4) { const eat = Math.min(prey.n - 1.5, 1 + s.n * 0.5); prey.n -= eat; s.hunger = Math.max(0, s.hunger - eat * FISH[prey.kind].food * 26 / Math.max(1, s.n * 0.6)); prey.until = this.time + 4; prey.turn = Math.atan2(prey.z - s.z, prey.x - s.x); prey.wait = 0; this.kills = (this.kills || 0) + 1; } } }
          if (s.hunger >= 100) s.n -= dt * 0.02; else if (s.hunger < 55) s.n = Math.min(f.n, s.n + dt * f.grow * s.n);
        } else if (f.grow) s.n += dt * f.grow * s.n * (1 - s.n / f.n) * warm * (1 - foul) * (f.floats ? S.smooth(-6, 8, this.warmth(s.x, s.z)) + 0.2 : 1) - dt * foul * 0.02 * s.n;
        if (s.kind === 'Salmon' && s.run && this.time > s.run) { s.run = 0; s.n = Math.min(f.n, s.n * 1.5); }                                  // back from the spawning grounds
        if (s.n < 0.6) s.dead = true; else if ((s.n > f.n * 0.86 || (f.n === 1 && s.hunger < 20 && R() < 0.0006)) && sums[s.kind] < f.schools && all.length + young.length < MOST && R() < 0.02) { young.push([s, f]); }
      }
      for (const [s, f] of young) { const c = this.addSchool(s.kind, s.x, s.z, Math.max(1, s.n / 2)); if (c && f.n > 1) s.n /= 2; }
      if (all.some(s => s.dead)) this.fishes = this.fishes.filter(s => !s.dead);
      if (this.wildlife && R() < dt / 70) { const gone = Object.keys(FISH).filter(k => (sums[k] || 0) < Math.max(1, FISH[k].schools * 0.25)), k = gone[Math.floor(R() * gone.length)]; if (k) for (let t = 0; t < 40; t++) { const edge = Math.floor(R() * 4), a = 3 + R() * 250, x = edge === 0 ? 3 : edge === 1 ? 253 : a, z = edge === 2 ? 3 : edge === 3 ? 253 : a; if (this.addSchool(k, x, z)) break; } }          // the open sea around the map brings new ones
      // A whale close to the shore is something to talk about.
      if (this.time > (this.whaleAt || 0)) for (const s of this.fishes) if (s.kind === 'Whale') { const folk = this.people.filter(p => p.age > 4 && near(p, s) < 16); if (folk.length) { this.whaleAt = this.time + DAY * 5; for (const p of folk) { this.remember(p, 'I saw a whale, close to the shore!'); this.feelings(p).joy = Math.min(100, this.feelings(p).joy + 16); } this.log(`A whale came close to ${this.villages[folk[0].village].name}. Children ran to the shore.`); break; } }
    },

    // --- fishing ---
    edible(x, z, r) { const l = []; for (const s of this.fishes) if (FISH[s.kind].food && s.n > 1.4 && Math.abs(s.x - x) < r && Math.abs(s.z - z) < r) l.push(s); return l; },
    // From the bank with a rod, or from the pier.
    fishingSpot(p) {
      const v = this.villages[p.village], reach = 42 + (v.wide || 0), list = this.edible(v.x, v.z, reach); if (!list.length) return null; const n = 257, o = this.obj, w = this.world;
      return this.route(p.x, p.z, i => { if (w.river[i] || o[i] > S.OBJ.BUSH || this.wall[i]) return false; const x = i % n, z = (i / n) | 0; let c = -1; for (let k = 0; k < 4 && c < 0; k++) { const j = i + DX[k] * 1 + DZ[k] * n; if (j > 0 && j < n * n && (w.river[j] || w.heights[j] < w.water - 0.02)) c = j; } if (c < 0) return false; for (const s of list) if (Math.abs(s.x - x) < 6.5 && Math.abs(s.z - z) < 6.5) return true; return false; }, 12000);
    },
    landCatch(p) {
      const v = this.villages[p.village], list = this.edible(p.x, p.z, 9).sort((a, b) => near(a, p) - near(b, p)), s = list[0]; if (!s) { if (R() < 0.3) this.remember(p, 'I sat by the water all day and caught nothing.'); return; } const f = FISH[s.kind], net = this.has(v, 'pottery') ? 1.35 : 1, skill = this.craft(p, 'fish'); if (R() > 0.62 + skill * 0.33) return;
      const got = Math.max(1, Math.round(Math.min(s.n - 0.8, (2.2 + skill * 4 + R() * 2.4) * net))); s.n -= got; s.until = this.time + 3; s.wait = 0; v.food += got * f.food; v.caught = (v.caught || 0) + got; const many = got === 1 ? `a ${s.kind.toLowerCase()}` : `${got} ${s.kind.toLowerCase()}${s.kind === 'Duck' ? 's' : ''}`; if (got > 5 || R() < 0.25) this.remember(p, `I caught ${many}${f.floats ? '' : got > 5 ? '. What a day' : ''}.`);
    },
    // Once per council: how much is left in the waters a village can reach.
    countWaters(k) {
      const v = this.villages[k]; v.waters = this.edible(v.x, v.z, 42 + (v.wide || 0)).reduce((t, s) => t + s.n * FISH[s.kind].food, 0); v.watersMost = Math.max((v.watersMost || 0) * 0.995, v.waters); const m = v.marks ||= {}, few = v.watersMost > 14 && v.waters < v.watersMost * 0.22 && (v.caught || 0) > 40;
      if (few && !m.fish) { m.fish = this.day; this.say(`The waters near ${v.name} are nearly empty. Too much was taken from them.`); for (const p of this.people) if (p.village === k && p.opin && R() < 0.4) p.opin.wild = clamp(p.opin.wild + 0.05, -1, 1); } else if (m.fish && v.waters > v.watersMost * 0.6) { delete m.fish; this.say(`Fish have come back to the waters near ${v.name}.`); } v.caught = (v.caught || 0) * 0.93;
    },
    removeFish(x, z, r) { const n = this.fishes.length; this.fishes = this.fishes.filter(s => Math.hypot(s.x - x, s.z - z) > r); return n - this.fishes.length; },
  });

  const P = S.Sim.prototype, begin = P.startClimate, tick = P.animalTick, slow = P.slowTick, spread = P.spreadAnimals, rule = P.rule, start = P.start, finish = P.finish, daily = P.daily, save = P.save, load = P.load, think = P.animalThink, ship = P.catchFish, ground = P.fishingGround, cull = P.removeAnimals;
  P.startClimate = function () { begin.call(this); this.startWaters(); };
  P.animalTick = function (dt) { tick.call(this, dt); if (this.fishes.length && (this.stroke = !this.stroke)) this.swim(dt * 2); };
  P.slowTick = function (dt) { slow.call(this, dt); this.watersTick(); };
  P.spreadAnimals = function (amount) { spread.call(this, amount); this.fishes = []; if (amount > 0) this.stockWaters(amount > 1 ? 1 : 0.7); };
  P.removeAnimals = function (x, z, r) { return cull.call(this, x, z, r) + this.removeFish(x, z, r); };
  P.rule = function (k, here, boss) { this.countWaters(k); rule.call(this, k, here, boss); };
  P.save = function () { const d = save.call(this); d.fishes = this.fishes.map(s => ({ ...s })); return d; };
  P.load = function (d) { load.call(this, d); if (Array.isArray(d.fishes)) this.fishes = d.fishes.filter(s => s && FISH[s.kind] && Number.isFinite(s.x) && Number.isFinite(s.z) && s.n > 0); else if (this.wildlife) this.stockWaters(0.7); };
  P.start = function (p, what) {
    if (what !== 'fish') return start.call(this, p, what); const v = this.villages[p.village], g = this.law(v, 'game') && v.marks && v.marks.fish ? null : this.fishingSpot(p); if (!g) { (p.avoid ||= {}).fish = this.time + 20 + R() * 15; return false; }
    const n = 257, x = g.goal % n, z = Math.floor(g.goal / n); let face = 0; for (let k = 0; k < 4; k++) { const j = g.goal + DX[k] + DZ[k] * n; if (this.world.river[j] || this.world.heights[j] < this.world.water - 0.02) { face = Math.atan2(DX[k], DZ[k]); break; } } void x; void z;
    p.task = { what, path: g.path, goal: g.goal, left: 9 / (1 + this.craft(p, 'fish') * 0.5), other: face, reason: '', since: this.time }; p.face = face; return true;
  };
  P.finish = function (p) { if (p.task.what !== 'fish') return finish.call(this, p); if (p.today && p.today.list.includes('fish')) p.today.done.push('fish'); p.task = null; this.practise(p, 'fish'); this.landCatch(p); this.wage(p, 'gather'); };
  P.daily = function (p, options) { const v = this.villages[p.village]; if (p.age >= 10 && v.waters > 3 && v.food < this.wantFood(v, this.crowd(p.village)) * 2.2) options.push(['fish', (p.trade === 'fisher' ? 0.36 : 0.11) + Math.max(0, 1 - v.food / this.wantFood(v, this.crowd(p.village))) * 0.5, 'the fish are biting']); daily.call(this, p, options); };
  // Boats catch what is really there.
  P.fishingGround = function (port) { const s = this.fishes.filter(q => FISH[q.kind].food && q.n > 4 && near(q, port) > 5 && near(q, port) < 30 && this.sea[this.world.index(Math.round(q.x), Math.round(q.z))] === this.sea[port.sea]).sort((a, b) => b.n - a.n).slice(0, 4); for (const q of s) { const way = this.seaWay(port.sea, this.world.index(Math.round(q.x), Math.round(q.z))); if (way && way.length < 50) return way; } return ground.call(this, port); };
  P.catchFish = function (s, crew) { const v = this.villages[s.from], list = this.edible(s.x, s.z, 13); let food = 0, count = 0; for (const q of list.slice(0, 3)) { const got = Math.max(0, Math.min(q.n * 0.55, 7 + crew.length * 2.5)); q.n -= got; count += got; food += got * FISH[q.kind].food; } if (!count) { for (const p of crew) this.remember(p, 'The nets came up empty.'); return; } count = Math.round(count); v.caught = (v.caught || 0) + count; s.cargo.food = (s.cargo.food || 0) + Math.round(food); for (const p of crew) this.remember(p, `We caught ${count} fish at sea.`); }; void ship;
  // Bears stand in the river and take what swims by.
  P.animalThink = function (a, s, meat, born) { if (a.kind === 'Bear' && a.hunger > 42) { const q = this.fishes.filter(o => o.n > 1.5 && FISH[o.kind].food && !FISH[o.kind].floats && near(o, a) < 26 && this.waterKind(o.x, o.z) === 'river').sort((x, y) => near(x, a) - near(y, a))[0]; if (q) { const d = near(q, a); if (d < 2.6) { q.n -= 1; a.hunger = Math.max(0, a.hunger - 26); a.state = 'graze'; a.wait = 3; a.think = 2.5; q.until = this.time + 3; q.wait = 0; return; } a.tx = q.x; a.tz = q.z; a.state = 'chase'; a.wait = 4; a.think = 0.8; return; } } return think.call(this, a, s, meat, born); };
})();
