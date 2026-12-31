// Climate: warm and cold lands, wet and dry ones, seasons, and weather that travels over the map.
// Everything lives on a coarse grid (one point every 8 steps), so it costs almost nothing.
(() => {
  const S = Sandbox, G = 33, CELL = 8, DAY = 60, SEASON = 3;            // a season lasts three days, so a climate year is twelve
  S.SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter']; S.CLIMATE_GRID = G;

  // --- the lasting climate of a place: from north to south, height, and the wind from the west ---
  S.World.prototype.findClimate = function () {
    const heat = this.heat = new Float32Array(G * G), rain = this.rainfall = new Float32Array(G * G);
    for (let z = 0; z < G; z++) {
      let damp = 0.85;                                                      // wind arrives from the sea full of water
      for (let x = 0; x < G; x++) {
        const px = Math.min(256, x * CELL), pz = Math.min(256, z * CELL), h = this.heights[this.index(px, pz)] - this.water, back = x ? this.heights[this.index(px - CELL, pz)] - this.water : -5;
        heat[z * G + x] = S.mix(3, 27, z / (G - 1)) + (S.fractal(px / 60, pz / 60, 311) - 0.5) * 7 - Math.max(0, h) * 0.5;
        const rise = Math.max(0, h) - Math.max(0, back), fall = damp * S.clamp(0.56 + rise * 0.1, 0.14, 0.95);      // air that climbs a mountain rains out: the far side stays dry
        rain[z * G + x] = S.clamp(fall * 1.15 + (S.fractal(px / 46, pz / 46, 713) - 0.5) * 0.7, 0.03, 1);
        damp = S.clamp(damp + (h < 0 ? 0.09 : -0.014 - Math.max(0, rise) * 0.045), 0.2, 1);
      }
    }
    for (let k = 0; k < 2; k++) { const old = rain.slice(); for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) { let s = 0, c = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = (z + b) * G + x + a; if (x + a >= 0 && x + a < G && z + b >= 0 && z + b < G) { s += old[i]; c++; } } rain[z * G + x] = s / c; } }
  };
  const sample = S.sampleGrid = (g, x, z) => {
    const u = S.clamp(x / CELL, 0, G - 1.001), v = S.clamp(z / CELL, 0, G - 1.001), a = u | 0, b = v | 0, s = u - a, t = v - b, i = b * G + a;
    return (g[i] * (1 - s) + g[i + 1] * s) * (1 - t) + (g[i + G] * (1 - s) + g[i + G + 1] * s) * t;
  };
  // The name of the land here, from its usual warmth and rain.
  S.World.prototype.zoneAt = function (x, z) {
    const t = sample(this.heat, x, z), r = sample(this.rainfall, x, z);
    return t < 4 ? 'Tundra' : r < 0.19 ? (t > 15 ? 'Desert' : 'Cold steppe') : r < 0.33 && t > 12 ? 'Dry grassland' : t < 10 ? 'Northern forest' : t > 20 && r > 0.55 ? 'Rainforest' : t > 18 ? 'Warm woodland' : 'Mild forest';
  };

  const near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  const clock = (name, get) => Object.defineProperty(S.Sim.prototype, name, { get });
  clock('yearPart', function () { return (this.time / DAY / SEASON) % 4; });              // 0 to 4: spring, summer, autumn, winter
  clock('season', function () { return Math.floor(this.yearPart); });
  clock('year', function () { return Math.floor(this.time / DAY / SEASON / 4) + 1; });
  Object.assign(S.Sim.prototype, {
    startClimate() { this.world.findClimate(); this.soil = Float32Array.from(this.world.rainfall); this.snow = new Float32Array(G * G); this.fronts = []; this.spell = null; this.spellAt = this.time + DAY * 5; this.frontAt = 0; this.climateAt = this.time; this.clime = { warm: 0, wet: 0, seasons: true }; },
    // Degrees at a place, right now.
    warmth(x, z) {
      const base = sample(this.world.heat, x, z), swing = this.clime.seasons ? Math.sin((this.yearPart - 0.5) / 4 * 6.2832) * S.mix(10, 4, z / 256) : 0, night = Math.cos((this.hour - 14) / 24 * 6.2832) * 3 - 1.5;
      return base + this.clime.warm + swing + night + (this.spell ? { heat: 7, cold: -8, dry: 2, wet: -2 }[this.spell.kind] : 0) - this.wetNow(x, z) * 3;
    },
    // How hard it rains or snows at a place, 0 to 1.
    wetNow(x, z) { let w = 0; for (const f of this.fronts) { const d = near(f, x, z); if (d < f.r) w += f.power * (1 - (d / f.r) ** 2) * S.clamp(0.25 + sample(this.world.rainfall, x, z) * 1.1, 0, 1); } return Math.min(1, w); },
    soilAt(x, z) { return sample(this.soil, x, z); },
    // How well plants grow here now: 0 not at all, 1 as well as they can. Watered fields suffer less from drought.
    growth(x, z, watered) {
      const t = this.warmth(x, z), rain = S.smooth(0.06, 0.34, sample(this.soil, x, z)), water = watered ? Math.max(rain, 0.35) : rain;
      return S.smooth(1, 13, t) * (1 - S.smooth(33, 44, t)) * water;
    },
    weatherAt(x, z) {
      const w = this.wetNow(x, z), t = this.warmth(x, z); const storm = this.fronts.some(f => f.storm && near(f, x, z) < f.r * 0.8);
      return w > 0.12 ? (t < 1 ? 'Snow' : storm ? 'Storm' : 'Rain') : t > 31 ? 'Hot' : t < -4 ? 'Frost' : this.fronts.some(f => near(f, x, z) < f.r * 1.35) ? 'Cloudy' : 'Clear';
    },

    climateTick() {                                                          // twice a second of world time
      const dt = this.time - this.climateAt; if (dt < 0.5) return; this.climateAt = this.time;
      const w = this.world, season = this.season, dry = this.drought || (this.spell && this.spell.kind === 'dry');
      if (this.clime.seasons && this.lastSeason !== undefined && this.lastSeason !== season) { this.log(`${S.SEASONS[season]} has come.`); this.changed = true; } this.lastSeason = season;
      // Long spells of unusual weather, now and then.
      if (this.spell && this.time > this.spell.until) { this.log({ dry: 'Rain returned: the dry spell is over.', wet: 'The long rains ended.', cold: 'The great cold is over.', heat: 'The heat wave is over.' }[this.spell.kind]); this.spell = null; }
      if (!this.spell && this.time > this.spellAt) {
        const kind = season === 3 ? 'cold' : season === 1 ? (Math.random() < 0.6 ? 'dry' : 'heat') : Math.random() < 0.5 ? 'dry' : 'wet';
        this.spell = { kind, until: this.time + DAY * (1.5 + Math.random() * 2) }; this.spellAt = this.time + DAY * (9 + Math.random() * 14); this.say({ dry: 'No rain is coming: a dry spell has begun.', wet: 'It will not stop raining.', cold: 'A great cold has come over the land.', heat: 'A heat wave has begun.' }[kind]);
      }
      // Clouds come in from the west.
      if (this.time > this.frontAt) {
        this.frontAt = this.time + (14 + Math.random() * 22) / (1 + this.clime.wet * 0.6) * (this.spell && this.spell.kind === 'wet' ? 0.45 : 1);
        if (!dry && this.fronts.length < 6) this.fronts.push({ x: -30, z: Math.random() * 256, r: 30 + Math.random() * 34, vx: 3.4 + Math.random() * 2.6, vz: (Math.random() - 0.5) * 2.4, power: 0.45 + Math.random() * 0.55, storm: season === 1 ? Math.random() < 0.4 : Math.random() < 0.12 });
      }
      for (const f of this.fronts) {
        f.x += f.vx * dt; f.z += f.vz * dt;
        if (f.storm && f.x > 0 && f.x < 256 && Math.random() < dt * 0.02) {                   // lightning, mostly on high ground
          let best = null, top = -99; for (let k = 0; k < 5; k++) { const x = Math.round(f.x + (Math.random() - 0.5) * f.r), z = Math.round(f.z + (Math.random() - 0.5) * f.r); if (x < 1 || z < 1 || x > 255 || z > 255) continue; const h = w.heights[w.index(x, z)] + (w.trees[w.index(x, z)] ? 3 : 0) - (this.villages.some(v => near(v, x, z) < 16) ? 30 : 0); if (h > top) { top = h; best = [x, z]; } }
          if (best && top > w.water + 0.5) this.strike(...best, true);
        }
      }
      this.fronts = this.fronts.filter(f => f.x < 256 + f.r && f.z > -f.r - 20 && f.z < 276 + f.r);
      const drySoak = dry ? 0.0045 : 0;
      for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) {
        const i = z * G + x, px = x * CELL, pz = z * CELL, wet = this.wetNow(px, pz), t = this.warmth(px, pz), rest = w.rainfall[i] * (1 + this.clime.wet * 0.45) * (this.coverFirst && this.coverFirst[i] > 4 ? S.clamp(0.72 + 0.28 * this.cover[i] / this.coverFirst[i], 0.72, 1.12) : 1);
        this.soil[i] = S.clamp(this.soil[i] + dt * ((t < 1 ? 0 : wet * 0.02) + (rest - this.soil[i]) * (dry ? 0 : 0.006) - drySoak * (0.6 + Math.max(0, t) / 25)), 0, 1.1);
        this.snow[i] = S.clamp(this.snow[i] + dt * (t < 0.5 ? wet * 0.05 + 0.002 * (0.5 - t) : -0.012 * t), 0, 1);
      }
      // Rain puts out fires.
      if (this.fires.size) for (const i of [...this.fires.keys()]) if (Math.random() < this.wetNow(i % w.n, Math.floor(i / w.n)) * dt * 0.35) this.fires.delete(i);
    },

    // Bushes seed themselves, forests spread or die back. A few random spots are looked at each time.
    wildGrowth(dt) {
      const w = this.world, n = w.n;
      for (let k = 0; k < Math.round(60 * dt); k++) {
        const x = 2 + Math.floor(Math.random() * 252), z = 2 + Math.floor(Math.random() * 252), i = z * n + x, soil = sample(this.soil, x, z);
        if (w.trees[i]) {
          if (soil < 0.045 && Math.random() < 0.1) { w.trees[i] = 0; this.wild = true; }                         // dried out
          else if (soil > 0.25 && Math.random() < 0.05 && this.growth(x, z) > 0.4) { const a = i + Math.round((Math.random() - 0.5) * 5) + Math.round((Math.random() - 0.5) * 5) * n; if (a > 0 && a < n * n && this.freeLand(a)) { w.trees[a] = w.trees[i]; if (this.sprout) this.sprout[a] = 200; this.wild = true; } }
        } else if (this.bushCount < 1500 && Math.random() < 0.05 && this.growth(x, z) > 0.45 && this.freeLand(i) && w.biomeAt(x, z) <= 2) { this.obj[i] = S.OBJ.BUSH; this.stock[i] = 1; this.bushCount++; this.wild = true; }
      }
      if (this.wild && Math.random() < dt * 0.12) { this.wild = false; this.changed = true; }                  // the picture follows now and then, not at every seed
    },
    // A seed in the ground.
    sow(i) { const w = this.world; w.trees[i] = w.treeFor(i % w.n, Math.floor(i / w.n), 1); this.wild = true; },
    freeLand(i) { const w = this.world, x = i % w.n, z = Math.floor(i / w.n); return x > 1 && z > 1 && x < 255 && z < 255 && this.walkable(i) && w.heights[i] < w.water + 15 && !this.obj[i] && !this.wall[i] && !w.trees[i] && !w.river[i] && !this.road[i] && this.wear[i] < 0.1 && w.slopeAt(x, z) < 0.9 && !this.villages.some(v => near(v, x, z) < 12); },
  });
})();
