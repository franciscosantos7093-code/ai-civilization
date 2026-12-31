// What the world remembers: great events, kept for good, and numbers over time for the charts.
(() => {
  const S = Sandbox, HALF = 30, MOST = 300;
  S.CHARTS = { people: ['People', ''], food: ['Food in the stores', ''], price: ['Price of food', ' gold'], mood: ['How people feel', ' of 100'], gold: ['Gold in the chests', ''], warmth: ['Warmth', '°C'], animals: ['Animals', ''], trees: ['Trees', ''], level: ['Prices in general', '%'], wage: ['Daily wage', ' gold'], gap: ['Gap between rich and poor', ' of 100'], hired: ['Hired by a business', '% of adults'], graves: ['Deaths so far', ''], fish: ['Fish in the waters', ''], grass: ['Grass for the herds', '%'], soil: ['How rich the fields are', '%'] };
  Object.assign(S.Sim.prototype, {
    startHistory() { this.stats = { t: [], world: {}, village: {} }; this.chronicle = []; this.statAt = 0; },
    // Great events. Anything said out loud (say) goes in; daily news (log) does not.
    record(text) { this.chronicle.push({ day: this.day, year: this.year, season: this.season, text }); if (this.chronicle.length > 400) this.chronicle.splice(0, 40); },
    statTick() {
      if (this.time < this.statAt) return; this.statAt = this.time + HALF; const T = this.stats, i = T.t.length, put = (box, k, v) => { (box[k] ||= new Array(i).fill(null))[i] = Math.round(v * 100) / 100; };
      T.t.push(Math.round(this.time)); const sum = [0, 0, 0, 0]; let price = 0, live = 0, food = 0, gold = 0;
      this.villages.forEach((v, k) => { const here = this.crowd(k), box = T.village[k] ||= {}; if (!here) { for (const q of ['people', 'food', 'price', 'mood', 'gold', 'warmth']) put(box, q, 0); return; } const c = this.price(v, here, 'food'); price += c; live++; food += v.food; gold += v.gold; put(box, 'people', here); put(box, 'food', v.food); put(box, 'price', c); put(box, 'mood', v.mood ?? 60); put(box, 'gold', v.gold); put(box, 'warmth', this.warmth(v.x, v.z)); if (v.earth) put(box, 'soil', v.earth * 100); put(box, 'level', (v.level ?? 1) * 100); put(box, 'wage', v.wage ?? 0.7); put(box, 'gap', (v.gini || 0) * 100); put(box, 'hired', (v.hired || 0) * 100); sum[0] += (v.level ?? 1) * 100; sum[1] += v.wage ?? 0.7; sum[2] += (v.gini || 0) * 100; sum[3] += (v.hired || 0) * 100; });
      const W = T.world; put(W, 'people', this.people.length); put(W, 'animals', this.animals.length); put(W, 'food', food); put(W, 'gold', gold); put(W, 'price', live ? price / live : 0); put(W, 'mood', this.people.length ? this.people.reduce((s, p) => s + this.moodOf(p), 0) / this.people.length : 0); put(W, 'warmth', this.warmth(128, 128)); ['level', 'wage', 'gap', 'hired'].forEach((q, j) => put(W, q, live ? sum[j] / live : 0)); put(W, 'graves', this.graves.length); if (this.fishes) put(W, 'fish', this.fishes.reduce((t, s) => t + s.n, 0)); if (this.grass) { put(W, 'grass', this.grass.reduce((t, g) => t + g, 0) / this.grass.length * 100); } let trees = 0; for (const t of this.world.trees) if (t) trees++; put(W, 'trees', trees);
      if (T.t.length > MOST) { const thin = a => a.filter((v, k) => k % 2 === 0 || k > MOST * 0.6); T.t = thin(T.t); for (const b of [T.world, ...Object.values(T.village)]) for (const k in b) b[k] = thin(b[k]); }      // older half: every second value
    },
  });
})();
