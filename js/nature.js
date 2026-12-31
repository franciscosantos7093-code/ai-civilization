// The land as a living thing: grass that is eaten and grows back, herds that follow it, hunters that work together,
// forests that take years to grow, and what fields, axes and chimneys do to all of it.
(() => {
  const S = Sandbox, G = S.CLIMATE_GRID, CELL = 8, DAY = 60, clamp = S.clamp, R = Math.random, dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), cell = (x, z) => clamp(Math.round(z / CELL), 0, G - 1) * G + clamp(Math.round(x / CELL), 0, G - 1), YOUNG = 200;

  Object.assign(S.Sim.prototype, {
    startNature() { this.grass = new Float32Array(G * G).fill(0.8); this.fert = new Float32Array(G * G).fill(1); this.smog = new Float32Array(G * G); this.cover = new Float32Array(G * G); this.sprout = new Uint8Array(this.world.n ** 2); this.natureAt = 0; this.coverFirst = null; this.kills = 0; },
    pastureAt(x, z) { return S.sampleGrid(this.grass, x, z); },
    // Once every four seconds of world time, the whole map.
    natureTick() {
      if (!this.grass) this.startNature(); if (this.time < this.natureAt) return; const dt = Math.min(8, this.time - (this.natureAt - 4)); this.natureAt = this.time + 4; const w = this.world, n = w.n, eat = new Float32Array(G * G), farms = new Float32Array(G * G), smoke = new Float32Array(G * G), wood = new Float32Array(G * G);
      for (const a of this.animals) if (this.species(a.kind).eats === 'plants') eat[cell(a.x, a.z)] += 0.35 + this.species(a.kind).size;
      for (let i = 0; i < this.obj.length; i++) { const o = this.obj[i]; if (w.trees[i]) { wood[cell(i % n, (i / n) | 0)]++; if (this.sprout[i]) { const was = this.sprout[i]; if (R() < 0.25 + this.growth(i % n, (i / n) | 0)) this.sprout[i] = Math.max(0, was - 2); if (was >> 5 !== this.sprout[i] >> 5) w.grew = true; } } else if (this.sprout[i]) this.sprout[i] = 0; if (o === S.OBJ.FARM) farms[cell(i % n, (i / n) | 0)]++; else if (o === S.OBJ.WORKSHOP) smoke[cell(i % n, (i / n) | 0)] += 1; else if (o === 17) smoke[cell(i % n, (i / n) | 0)] += 0.35; }
      const first = !this.coverFirst; if (first) this.coverFirst = wood.slice(); const blow = this.smog.slice();
      for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) {
        const i = z * G + x, grow = this.wildGrow(x * CELL, z * CELL); this.cover[i] = wood[i];
        this.grass[i] = clamp(this.grass[i] + dt * (grow * 0.011 * (1.1 - this.grass[i]) - eat[i] * 0.0052), 0.02, 1);
        // Fields use the soil up. It recovers under grass and fallow land, faster where trees hold it.
        this.fert[i] = clamp(this.fert[i] + dt * (0.00016 + Math.min(20, wood[i]) * 0.000012 - farms[i] * 0.00005), 0.45, 1.1);
        const up = x ? blow[i - 1] : 0; this.smog[i] = clamp(this.smog[i] + dt * (smoke[i] * 0.011 + (up - blow[i]) * 0.02 - blow[i] * (0.012 + wood[i] * 0.0008 + this.wetNow(x * CELL, z * CELL) * 0.03)), 0, 1);
      }
      this.landNews();
    },
    wildGrow(x, z) { const t = this.warmth(x, z); return S.smooth(1, 13, t) * (1 - S.smooth(33, 44, t)) * S.smooth(0.06, 0.34, S.sampleGrid(this.soil, x, z)); },
    // What people have done to the land around them becomes news once.
    landNews() {
      if (this.time < DAY * 5) return; const k = Math.floor(R() * this.villages.length), v = this.villages[k]; if (!v || !this.crowd(k)) return; let now = 0, was = 0; const c = cell(v.x, v.z); for (const d of [0, 1, -1, G, -G, G + 1, G - 1, 1 - G, -1 - G]) { const i = c + d; if (i >= 0 && i < G * G) { now += this.cover[i]; was += this.coverFirst[i]; } } v.forest = was ? now / was : 1; v.earth = S.sampleGrid(this.fert, v.x, v.z); v.air = S.sampleGrid(this.smog, v.x, v.z);
      const tell = (id, on, text) => { const m = v.marks ||= {}; if (on && !m[id]) { m[id] = this.day; this.say(text); } else if (!on && m[id] && this.day - m[id] > 8) delete m[id]; };
      tell('bare', this.time > DAY * 14 && was > 30 && v.forest < 0.34, `The woods around ${v.name} are nearly gone. The land is drying out.`); tell('tired', v.earth < 0.68, `The fields of ${v.name} are tired. Harvests are getting smaller.`); tell('smoke', v.air > 0.4, `Smoke hangs over ${v.name}. People cough and leaves turn grey.`);
      if (v.forest < 0.6 || v.earth < 0.75 || v.air > 0.3) for (const p of this.people) if (p.village === k && p.opin && p.opin.wild < 0.3 && p.opin.wild > -0.5 && R() < 0.1) p.opin.wild += 0.03;
    },

    // --- herds and packs ---
    herdOf(a, r) { const l = []; for (const o of this.close(a.x, a.z, r)) if (o.kind === a.kind && o !== a && o.health > 0 && dist(o, a) < r) l.push(o); return l; },
    // Grass is short, or winter is here: the oldest looks for better land and the others follow.
    trek(a, s) {
      if (a.goal && (this.time > a.goal.until || dist(a, a.goal) < 6)) a.goal = null; if (a.goal || (a.trekAt || 0) > this.time) return; a.trekAt = this.time + 9 + R() * 8;
      const here = this.pastureAt(a.x, a.z), cold = this.warmth(a.x, a.z); if (here > 0.34 && cold > 0 && a.hunger < 60) return; const herd = this.herdOf(a, 14); if (herd.some(o => o.age > a.age && o.goal)) return;
      let best = null, top = this.landScore(a.x, a.z, s) + 0.14; const turn = R() * 6.283; for (let q = 0; q < 14; q++) { const t = turn + q * 0.45, d = 22 + (q % 3) * 17, x = a.x + Math.cos(t) * d, z = a.z + Math.sin(t) * d; if (x < 4 || z < 4 || x > 252 || z > 252 || !this.canStand(x, z) || this.landAt(x, z) !== this.landAt(a.x, a.z)) continue; const v = this.landScore(x, z, s) - d * 0.003; if (v > top) { top = v; best = { x, z }; } } if (!best) return;
      const goal = { ...best, until: this.time + 45 }; a.goal = goal; a.state = 'graze'; a.wait = 0; for (const o of herd) { o.goal = { x: goal.x + (R() - 0.5) * 6, z: goal.z + (R() - 0.5) * 6, until: goal.until }; o.state = 'graze'; o.wait = R() * 2; }
      if (herd.length > 3 && a.kind !== 'Rabbit' && (this.trekSaid || 0) < this.time) { this.trekSaid = this.time + DAY * 6; this.log(`A herd of ${{ Sheep: 'sheep', Deer: 'deer' }[a.kind] || a.kind.toLowerCase() + 's'} is moving to ${cold < 2 ? 'warmer land' : 'fresh grass'}.`); }
    },
    landScore(x, z, s) { let q = this.pastureAt(x, z) + S.smooth(-4, 8, this.warmth(x, z)) * 0.35; for (const v of this.villages) if (!v.empty && Math.hypot(v.x - x, v.z - z) < 20) q -= 0.45; for (const o of this.close(x, z, 14)) if (this.species(o.kind).eats === 'meat' && this.species(o.kind).power > s.power) q -= 0.2; return q; },
  });

  const P = S.Sim.prototype, begin = P.startClimate, slow = P.slowTick, growth = P.growth, think = P.animalThink, save = P.save, load = P.load, sow = P.sow, finish = P.finish, body = P.bodyTick;
  P.startClimate = function () { begin.call(this); this.startNature(); };
  P.slowTick = function (dt) { slow.call(this, dt); this.natureTick(); };
  // Everything that grows feels tired soil and smoke. Cleared land dries out.
  P.growth = function (x, z, watered) { const g = growth.call(this, x, z, watered); return this.fert ? g * clamp(S.sampleGrid(this.fert, x, z) + 0.05, 0.5, 1.12) * (1 - S.sampleGrid(this.smog, x, z) * 0.45) : g; };
  P.sow = function (i) { sow.call(this, i); if (this.sprout) this.sprout[i] = YOUNG; };
  P.bodyTick = function (dt) { body.call(this, dt); if (this.smog) for (const p of this.people) { const s = S.sampleGrid(this.smog, p.x, p.z); if (s > 0.3) { p.health -= dt * (s - 0.3) * 0.7; if (p.health <= 0) p.cause = 'bad air'; } } };
  P.finish = function (p) { const t = p.task, i = t.goal, young = t.what === 'chop' && i !== undefined && this.sprout[i] > 90, v = this.villages[p.village], was = v.wood; finish.call(this, p); if (young && v.wood > was) v.wood = was + Math.max(1, Math.round((v.wood - was) * 0.35)); if (t.what === 'plant' && i !== undefined && this.world.trees[i]) this.sprout[i] = YOUNG; if (t.what === 'chop' && !this.world.trees[i]) this.sprout[i] = 0; };
  P.save = function () { const d = save.call(this); d.nature = { grass: this.grass.slice(), fert: this.fert.slice(), smog: this.smog.slice(), sprout: this.sprout.slice(), first: this.coverFirst && this.coverFirst.slice() }; return d; };
  P.load = function (d) { load.call(this, d); const q = d.nature; if (q) { for (const k of ['grass', 'fert', 'smog', 'sprout']) if (q[k] && q[k].length === this[k].length) this[k].set(q[k]); this.coverFirst = q.first || null; } for (const v of this.villages) this.stockUp(v); };

  // Animals think a little further than their nose.
  P.animalThink = function (a, s, meat, born) {
    if (!meat) {
      const was = a.state; think.call(this, a, s, meat, born); if (a.state === 'run' && was !== 'run') { for (const o of this.herdOf(a, 7)) if (o.state !== 'run') { o.tx = o.x + (a.tx - a.x) + (R() - 0.5) * 3; o.tz = o.z + (a.tz - a.z) + (R() - 0.5) * 3; o.state = 'run'; o.wait = 2.2; } return; }        // one sees the wolf, all of them run
      if (a.state !== 'run') this.trek(a, s); if (a.goal && a.state === 'graze' && a.wait <= 0.4) { const d = dist(a, a.goal), f = Math.min(1, 9 / d); a.tx = a.x + (a.goal.x - a.x) * f; a.tz = a.z + (a.goal.z - a.z) * f; a.state = 'walk'; a.wait = 9; } return;
    }
    a.wind = Math.min(12, (a.wind ?? 12) + (a.state === 'chase' ? -1.1 : 0.9)); if (a.wind <= 0) { a.state = 'rest'; a.wait = 7; a.wind = 1; return; } if (a.state === 'rest' && a.wind < 9) return;             // no hunter can run for ever
    const pack = s.bold && a.kind === 'Wolf' ? this.herdOf(a, 16) : []; if (a.hunger > 45 && this.time > (a.fed || 0)) {
      let prey = null, top = 0; const lead = pack.find(o => o.state === 'chase' && o.prey); if (lead) prey = this.animals.find(o => o.id === lead.prey && o.health > 0);                                                       // join the hunt of the pack
      if (!prey) for (const o of this.close(a.x, a.z, 26)) { const t = this.species(o.kind), d = dist(a, o); if (o.health <= 0 || o.kind === a.kind || t.power >= s.power * (1 + pack.length * 0.35) || d > 26) continue; const q = (27 - d) * (o.age < 1 ? 1.5 : o.age > t.life * 0.85 ? 1.4 : 1) * (o.health < 60 ? 1.4 : 1) * (0.6 + t.food * 0.05); if (q > top) { top = q; prey = o; } }
      if (prey) {
        const d = dist(a, prey), side = pack.length ? (a.id % 3 - 1) * Math.min(5, d * 0.5) : 0, t = Math.atan2(prey.z - a.z, prey.x - a.x); a.state = 'chase'; a.prey = prey.id; a.tx = prey.x + Math.cos(t + 1.57) * side; a.tz = prey.z + Math.sin(t + 1.57) * side; a.wait = 3; a.think = 0.25; if (d >= 1.2) return;
        const t2 = this.species(prey.kind), chance = clamp(0.42 + pack.filter(o => dist(o, prey) < 6).length * 0.16 + (prey.age < 1 ? 0.3 : 0) - (t2.power / s.power) * 0.25, 0.12, 0.95); if (R() < chance) { prey.health = 0; prey.cause = 'hunted'; this.kills = (this.kills || 0) + 1; const eaters = [a, ...pack.filter(o => dist(o, a) < 11)], share = t2.food * 13 / eaters.length; for (const o of eaters) { o.hunger = Math.max(0, o.hunger - share); o.state = 'graze'; o.wait = 8; o.prey = 0; o.fed = this.time + 8; } } else { if (t2.power > s.power * 0.55 && R() < 0.3) a.health -= t2.power * 0.8; a.think = 1.1; this.run(prey, a, 11); } return;
      }
    }
    if (a.state === 'chase') { a.state = 'graze'; a.wait = 1; a.prey = 0; } const starving = a.hunger; if (a.hunger > 45 && !s.bold) a.hunger = 44; think.call(this, a, s, meat, born); if (starving > 45 && a.hunger === 44) a.hunger = starving;
    // A pack keeps to itself: it follows its oldest, away from towns.
    if (a.state === 'graze' && a.wait < 0.5) { const old = pack.reduce((q, o) => o.age > q.age ? o : q, a), town = this.villages.find(v => !v.empty && Math.hypot(v.x - a.x, v.z - a.z) < 24); if (town && a.hunger < 80) { this.run(a, town, 14); a.state = 'walk'; a.wait = 8; } else if (old !== a && dist(old, a) > 6) { a.tx = old.x + (R() - 0.5) * 5; a.tz = old.z + (R() - 0.5) * 5; a.state = 'walk'; a.wait = 7; } else if (a.hunger > 34) { let scent = null, d = 110; for (const o of this.animals) { const t = this.species(o.kind); if (o.kind !== a.kind && o.health > 0 && t.power < s.power * (1 + pack.length * 0.35)) { const e = dist(o, a); if (e < d && this.landAt(o.x, o.z) === this.landAt(a.x, a.z)) { d = e; scent = o; } } } const t = scent ? Math.atan2(scent.z - a.z, scent.x - a.x) + (R() - 0.5) * 0.5 : R() * 6.283; a.tx = clamp(a.x + Math.cos(t) * 16, 4, 252); a.tz = clamp(a.z + Math.sin(t) * 16, 4, 252); a.state = 'walk'; a.wait = 14; } }
  };
})();
