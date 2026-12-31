// Animals: they graze or hunt, keep to their herd, run from danger, have young and grow old.
(() => {
  const S = Sandbox, MAX = 320, YEAR = 120;
  // shape: which body. eats: plants or meat. life in years. bold animals attack people when starving.
  const SPECIES = S.SPECIES = {
    Rabbit: { shape: 'Rabbit', size: 0.26, speed: 3.4, eats: 'plants', color: [0.36, 0.27, 0.18], food: 2, power: 2, life: 6, most: 36 },
    Sheep:  { shape: 'Sheep', size: 0.44, speed: 2.2, eats: 'plants', color: [0.72, 0.68, 0.6], food: 7, power: 6, life: 11, most: 24 },
    Cow:    { shape: 'Cow', size: 0.66, speed: 2, eats: 'plants', color: [0.3, 0.16, 0.09], food: 14, power: 16, life: 16, most: 16 },
    Deer:   { shape: 'Deer', size: 0.62, speed: 4.2, eats: 'plants', color: [0.36, 0.2, 0.1], food: 9, power: 9, life: 13, most: 30 },
    Horse:  { shape: 'Horse', size: 0.76, speed: 5, eats: 'plants', color: [0.2, 0.105, 0.055], food: 12, power: 18, life: 22, most: 16 },
    Boar:   { shape: 'Boar', size: 0.42, speed: 3, eats: 'plants', color: [0.13, 0.09, 0.065], food: 8, power: 20, life: 13, most: 16 },
    Fox:    { shape: 'Wolf', size: 0.32, speed: 4, eats: 'meat', color: [0.5, 0.17, 0.05], food: 3, power: 9, life: 9, most: 12 },
    Wolf:   { shape: 'Wolf', size: 0.52, speed: 4.4, eats: 'meat', color: [0.24, 0.235, 0.23], food: 5, power: 32, life: 13, most: 14, bold: true },
    Bear:   { shape: 'Bear', size: 0.8, speed: 3, eats: 'meat', color: [0.13, 0.075, 0.04], food: 16, power: 65, life: 24, most: 8, bold: true },
  };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  Object.assign(S.Sim.prototype, {
    species(kind) { return SPECIES[kind] || this.custom[kind]; },
    allSpecies() { return [...Object.keys(SPECIES), ...Object.keys(this.custom)]; },
    addAnimal(kind, x, z, age) {
      const s = this.species(kind), w = this.world, i = w.index(Math.round(S.clamp(x, 0, w.size)), Math.round(S.clamp(z, 0, w.size)));
      if (!s || !this.walkable(i) || this.animals.length >= MAX) return null;
      const a = { id: this.nextId++, kind, x, z, age: age ?? s.life * (0.25 + Math.random() * 0.4), female: Math.random() < 0.5, hunger: 20 + Math.random() * 30, health: 100, state: 'graze', tx: x, tz: z, wait: Math.random() * 3, think: Math.random(), next: this.time + 20 + Math.random() * 60 };
      this.animals.push(a); return a;
    },
    addHerd(kind, x, z, count, spread = 3) { let c = 0; for (let k = 0; k < count * 3 && c < count; k++) if (this.addAnimal(kind, x + (Math.random() - 0.5) * spread * 2, z + (Math.random() - 0.5) * spread * 2)) c++; return c; },
    // Herds for a new world. amount: 0 none, 1 some, 2 many.
    spreadAnimals(amount) {
      this.wildlife = amount > 0;
      const w = this.world, herds = [['Rabbit', 4, 5], ['Deer', 4, 5], ['Sheep', 3, 6], ['Cow', 2, 5], ['Horse', 2, 5], ['Boar', 2, 4], ['Fox', 2, 2], ['Wolf', 1, 4], ['Bear', 2, 2]];
      for (const [kind, count, size] of herds) for (let h = 0; h < count * amount; h++) for (let t = 0; t < 60; t++) {
        const x = 8 + Math.random() * 240, z = 8 + Math.random() * 240, i = w.index(Math.round(x), Math.round(z));
        if (!this.walkable(i) || w.biomeAt(Math.round(x), Math.round(z)) > 2 || (SPECIES[kind].bold && this.villages.some(v => Math.hypot(v.x - x, v.z - z) < 32))) continue;
        this.addHerd(kind, x, z, size); break;
      }
    },
    canStand(x, z) { const w = this.world; return x > 1 && z > 1 && x < w.size - 1 && z < w.size - 1 && this.walkable(w.index(Math.round(x), Math.round(z))) && !this.solid(w.index(Math.round(x), Math.round(z))); },

    // Animals and people sorted into squares of 16 steps, so everyone looks only at those close by.
    sortCreatures() {
      const g = this.squares = Array.from({ length: 289 }, () => []), h = this.folkSquares = Array.from({ length: 289 }, () => []), at = o => (S.clamp(o.z, 0, 256) >> 4) * 17 + (S.clamp(o.x, 0, 256) >> 4);
      for (const a of this.animals) g[at(a)].push(a); for (const p of this.people) h[at(p)].push(p);
    },
close(x, z, r, people) { const g = people ? this.folkSquares : this.squares, out = [], x1 = Math.min(16, (x + r) >> 4), z1 = Math.min(16, (z + r) >> 4); for (let b = Math.max(0, (z - r) >> 4); b <= z1; b++) for (let a = Math.max(0, (x - r) >> 4); a <= x1; a++) { const l = g[b * 17 + a]; for (let q = 0; q < l.length; q++) out.push(l[q]); } return out; },

    animalTick(dt) {
      const w = this.world, born = []; if (!this.squares || this.time - this.sortedAt >= 0.5 || this.time < this.sortedAt) { this.sortCreatures(); this.sortedAt = this.time; }
      // Kinds that died out find their way back from beyond the map: grazers when there is grass, hunters when there is prey.
      if (this.wildlife && Math.random() < dt / 24) {
        const gone = Object.keys(SPECIES).filter(k => !this.animals.some(a => a.kind === k) && (SPECIES[k].eats === 'plants' || this.animals.length > 60) && !(this.goneAt && this.time < this.goneAt[k] + 240)), kind = gone[Math.floor(Math.random() * gone.length)], x = 20 + Math.random() * 216, z = 20 + Math.random() * 216;
        if (kind && this.canStand(x, z) && this.growth(x, z) > 0.4 && !this.people.some(p => Math.hypot(p.x - x, p.z - z) < 25)) { this.addHerd(kind, x, z, SPECIES[kind].eats === 'meat' ? 3 : 5); this.log(`${{ Wolf: 'Wolves', Fox: 'Foxes', Sheep: 'Sheep', Deer: 'Deer' }[kind] || kind + 's'} wandered in.`); }
      }
      if (!this.countAt || this.time - this.countAt > 1) { this.countAt = this.time; this.counts = {}; for (const a of this.animals) this.counts[a.kind] = (this.counts[a.kind] || 0) + 1; }
      for (const a of this.animals) {
        if (a.fly) continue; if (a.dazed) { if (this.time < a.dazed) continue; a.dazed = 0; }
        const s = this.species(a.kind), meat = s.eats === 'meat';
        a.age += dt / YEAR; a.hunger = Math.min(100, a.hunger + dt * (meat ? 0.27 : 0.6));
        if (a.hunger >= 100) { a.health -= dt * 2; a.cause = 'hunger'; } else a.health = Math.min(100, a.health + dt);
        if (a.age > s.life && Math.random() < dt / YEAR) a.health = 0;
        const cell = w.index(Math.round(a.x), Math.round(a.z));
        if (w.heights[cell] < w.water - 0.6) a.health = 0;
        if (this.fires.size && this.fires.has(cell)) a.health -= dt * 25;
        if (a.health <= 0) continue;

        if ((a.think -= dt) <= 0) { a.think = 0.6 + Math.random() * 0.5; this.animalThink(a, s, meat, born); }
        if (a.state === 'graze' || a.state === 'rest') {
          if (a.state === 'graze' && !meat && !this.drought) { if (a.grassAt === undefined || this.time > a.grassAt) { a.grassAt = this.time + 4; a.grass = 0.1 + this.growth(a.x, a.z) * 0.35 + (this.grass ? this.pastureAt(a.x, a.z) : 0.7) * 0.85; } a.hunger = Math.max(0, a.hunger - dt * 4 * a.grass); }      // poor grazing in winter and in dry lands
          if ((a.wait -= dt) <= 0) {                                    // wander, usually towards the herd
            const mate = this.animals[Math.floor(Math.random() * this.animals.length)], join = mate.kind === a.kind && dist(mate, a) < 40 && dist(mate, a) > 4;
            a.tx = (join ? mate.x : a.x) + (Math.random() - 0.5) * 9; a.tz = (join ? mate.z : a.z) + (Math.random() - 0.5) * 9; a.state = 'walk'; a.wait = 6;
          }
          continue;
        }
        const speed = s.speed * (a.state === 'walk' ? 0.32 : 1) * (a.age < 1 ? 0.8 : 1), d = Math.hypot(a.tx - a.x, a.tz - a.z);
        if (d < 0.3 || (a.wait -= dt) <= 0) { a.state = 'graze'; a.wait = 3 + Math.random() * 7; continue; }
        const nx = a.x + (a.tx - a.x) / d * Math.min(d, speed * dt), nz = a.z + (a.tz - a.z) / d * Math.min(d, speed * dt);
        if (this.canStand(nx, nz) && Math.abs(w.heightAt(nx, nz) - w.heightAt(a.x, a.z)) < 0.6 + speed * dt * 2) { a.x = nx; a.z = nz; }
        else { const turn = Math.random() * 6.283; a.tx = a.x + Math.cos(turn) * 5; a.tz = a.z + Math.sin(turn) * 5; a.wait = Math.min(a.wait, 3); }
      }
      if (this.animals.some(a => a.health <= 0)) this.animals = this.animals.filter(a => a.health > 0);
      for (const [mother, x, z] of born) this.addAnimal(mother.kind, x, z, 0);
    },
    run(a, from, far) { const t = Math.atan2(a.z - from.z, a.x - from.x) + (Math.random() - 0.5) * 0.7; a.tx = a.x + Math.cos(t) * far; a.tz = a.z + Math.sin(t) * far; a.state = 'run'; a.wait = 2.5; },
    animalThink(a, s, meat, born) {
      // Danger first: meat eaters stronger than me, or a hunter close by.
      if (s.power < 60) for (const o of this.close(a.x, a.z, 9)) if (o.health > 0 && o.kind !== a.kind && Math.abs(o.x - a.x) < 9 && dist(o, a) < (o.state === 'chase' ? 9 : 4.5)) { const t = this.species(o.kind); if (t.eats === 'meat' && t.power > s.power) { this.run(a, o, 9); return; } }
      if (this.fires.size) for (const i of this.fires.keys()) { const f = { x: i % w0(this), z: Math.floor(i / w0(this)) }; if (dist(a, f) < 5) { this.run(a, f, 9); return; } }
      if (meat && a.hunger > 45) {
        let prey = null, best = 26;
        for (const o of this.close(a.x, a.z, 26)) { const t = this.species(o.kind), d = dist(a, o); if (o.health > 0 && o.kind !== a.kind && t.power < s.power && d < best) { best = d; prey = o; } }
        if (!prey && s.bold && a.hunger > 72) for (const p of this.close(a.x, a.z, 16, true)) { const d = dist(a, p); if (d < best && d < 16) { best = d; prey = p; } }
        if (prey) {
          a.state = 'chase'; a.tx = prey.x; a.tz = prey.z; a.wait = 3; a.think = 0.25;
          if (best < 1.1) {
            if (prey.kind) { if (Math.random() < 0.6) { prey.health = 0; a.hunger = Math.max(0, a.hunger - this.species(prey.kind).food * 12); a.state = 'graze'; a.wait = 6; } }
            else {
              const strong = this.might(prey) * (0.5 + Math.random());
              if (strong > s.power * 0.8) { a.health -= 40; this.run(a, prey, 12); a.hunger = 50; this.remember(prey, `I fought off a ${a.kind.toLowerCase()}.`); prey.strength = Math.min(100, prey.strength + 3); }
              else { prey.health -= s.power * 0.7; prey.cause = `a ${a.kind.toLowerCase()}`; a.hunger -= 25; a.think = 2; prey.task = null; prey.fear = { x: a.x, z: a.z, until: this.time + 4 }; this.remember(prey, `A ${a.kind.toLowerCase()} attacked me.`); }
            }
          }
          return;
        }
      }
      // Young ones, if fed, grown up, and there is room for more of this kind.
      if (a.female && a.age > 1 && a.hunger < 55 && this.time > a.next && (this.counts[a.kind] || 0) < s.most && this.close(a.x, a.z, 14).some(o => o.kind === a.kind && !o.female && o.age > 1 && dist(o, a) < 14)) {
        a.next = this.time + (meat ? 150 : 75) + Math.random() * 60; born.push([a, a.x + 0.4, a.z + 0.4]);
      }
    },
    animalNear(x, z, radius, test = () => true) { let best = null, d = radius; for (const a of this.animals) { const e = Math.hypot(a.x - x, a.z - z); if (e < d && test(a)) { d = e; best = a; } } return best; },
    finishHunt(p, id) {
      const a = this.animals.find(o => o.id === id);
      if (!a || dist(a, p) > 8) return;
      const s = this.species(a.kind), v = this.villages[p.village];
      if (Math.random() < 0.45 + this.might(p) / 160 - s.power / 220 + this.craft(p, 'hunt') * 0.25) { a.health = 0; v.food += s.food; p.strength = Math.min(100, p.strength + 2); this.remember(p, `I hunted a ${a.kind.toLowerCase()} for ${v.name}.`); }
      else if (s.power > 15) { p.health -= s.power * 0.4; p.cause = `a ${a.kind.toLowerCase()}`; this.remember(p, `A ${a.kind.toLowerCase()} got the better of me.`); }
      if (a.health > 0) this.run(a, p, 12);
    },
    removeAnimals(x, z, radius) { const n = this.animals.length; this.animals = this.animals.filter(a => Math.hypot(a.x - x, a.z - z) > radius); return n - this.animals.length; },
  });
  const w0 = sim => sim.world.n;
  S.MAX_ANIMALS = MAX;
})();
