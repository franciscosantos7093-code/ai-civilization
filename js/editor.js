// Changes the land: brushes, picking a spot, and undo/redo.
(() => {
  const S = Sandbox, LAYERS = ['heights', 'paint', 'trees', 'river'], BUILT = ['obj', 'owner', 'grade', 'road', 'wall', 'bridge', 'spin', 'broken'];

  class Editor {
    constructor(world) { this.world = world; this.past = []; this.future = []; this.start = null; }

    // Undo keeps only the points a stroke changed, so villages that grew since are left alone.
    // With built = true it also keeps what stood there, so buildings, streets, walls and bridges can be undone too.
    begin(built) { this.start = this.world.snapshot(); if (built && this.sim) this.start.built = BUILT.map(k => this.sim[k].slice()); this.visited = new Set(); }
    commit() {
      const a = this.start, w = this.world; this.start = null;
      if (!a) return;
      const step = { water: [a.water, w.water], cells: {} }; let any = a.water !== w.water;
      for (const k of LAYERS) {
        const at = []; for (let i = 0; i < a[k].length; i++) if (a[k][i] !== w[k][i]) at.push(i);
        if (at.length) { any = true; step.cells[k] = { at, was: at.map(i => a[k][i]), now: at.map(i => w[k][i]) }; }
      }
      if (a.built) BUILT.forEach((k, q) => { const now = this.sim[k], at = []; for (let i = 0; i < now.length; i++) if (a.built[q][i] !== now[i]) at.push(i); if (at.length) { any = true; (step.built ||= {})[k] = { at, was: at.map(i => a.built[q][i]), now: at.map(i => now[i]) }; } });
      if (any) this.push(step);
    }
    push(step) { this.past.push(step); if (this.past.length > 40) this.past.shift(); this.future.length = 0; }
    cancel() { if (this.start) { this.world.restore(this.start); if (this.start.built) BUILT.forEach((k, q) => this.sim[k].set(this.start.built[q])); } this.start = null; }
    undo() { return this.move(this.past, this.future, 'was', 0); }
    redo() { return this.move(this.future, this.past, 'now', 1); }
    move(from, to, side, k) {
      const step = from.pop();
      if (!step) return null;
      to.push(step);
      if (step.whole) return step.whole[k];          // a whole world was replaced: the caller restores it
      if (step.water[0] !== step.water[1]) this.world.water = step.water[k];
      for (const name in step.cells) { const c = step.cells[name]; c.at.forEach((i, j) => { this.world[name][i] = c[side][j]; }); }
      if (step.built) { for (const name in step.built) { const c = step.built[name]; c.at.forEach((i, j) => { this.sim[name][i] = c[side][j]; }); } this.sim.surveys.clear(); this.sim.changed = true; for (const p of this.sim.people) if (p.home !== null && this.sim.obj[p.home] !== S.OBJ.HOUSE) p.home = null; }
      return step;
    }

    // Where does a line from the camera hit the ground (or the water)?
    pick({ origin: o, dir: d }) {
      const w = this.world, floor = t => Math.max(w.water, w.heightAt(o[0] + d[0] * t, o[2] + d[2] * t));
      let before = 0;
      for (let t = 0; t < 1100; t += 0.6) {
        const x = o[0] + d[0] * t, z = o[2] + d[2] * t;
        if (x >= 0 && z >= 0 && x <= w.size && z <= w.size && o[1] + d[1] * t <= floor(t)) {
          let lo = before, hi = t;                   // narrow down the exact point
          for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (o[1] + d[1] * mid <= floor(mid)) hi = mid; else lo = mid; }
          return { x: S.clamp(o[0] + d[0] * hi, 0, w.size), z: S.clamp(o[2] + d[2] * hi, 0, w.size) };
        }
        before = t;
      }
      return null;
    }

    // Apply one brush dab. dt is the time in seconds since the last dab.
    apply(tool, at, { radius, strength, biome, tree, level }, dt) {
      const w = this.world, h = w.heights, source = tool === 'smooth' ? h.slice() : h;
      if (tool === 'river') radius = Math.max(1.3, radius * 0.22);
      for (let z = Math.max(0, Math.floor(at.z - radius)); z <= Math.min(w.size, Math.ceil(at.z + radius)); z++)
        for (let x = Math.max(0, Math.floor(at.x - radius)); x <= Math.min(w.size, Math.ceil(at.x + radius)); x++) {
          const dist = Math.hypot(x - at.x, z - at.z);
          if (dist > radius) continue;
          const i = w.index(x, z), fall = (1 - (dist / radius) ** 2) ** 1.5, amount = strength * dt * fall;
          const shore = S.smooth(0, 9, Math.min(x, z, w.size - x, w.size - z));     // the outer edge always stays sea
          if (tool === 'raise') h[i] += amount * 2.4 * shore;
          else if (tool === 'lower') h[i] -= amount * 2.4;
          else if (tool === 'mountain') { const ridge = 1 - Math.abs(S.fractal(x / 13, z / 13, 41) * 2 - 1); h[i] += amount * fall * shore * (1 + ridge ** 4 * 9); }
          else if (tool === 'rough') h[i] += (S.fractal(x / 5, z / 5, 73) - 0.5) * amount * 5 * shore;
          else if (tool === 'flatten') h[i] += (level - h[i]) * Math.min(1, amount * 1.3) * shore;
          else if (tool === 'island') { const top = w.water + 1.2 + 3.4 * fall + (S.fractal(x / 9, z / 9, 57) - 0.5) * 5 * fall; if (h[i] < top) h[i] += (top - h[i]) * Math.min(1, amount * 0.9) * shore; }
          else if (tool === 'smooth') {
            const get = (a, b) => source[w.index(S.clamp(a, 0, w.size), S.clamp(b, 0, w.size))];
            h[i] += ((get(x - 1, z) + get(x + 1, z) + get(x, z - 1) + get(x, z + 1)) / 4 - h[i]) * Math.min(1, amount * 2.5);
          }
          else if (tool === 'paint') w.paint[i] = biome;
          else if (tool === 'plant') { if (h[i] > w.water + 0.4 && !w.river[i] && Math.random() < amount * 0.3) w.trees[i] = tree || w.treeFor(x, z, 1); }
          else if (tool === 'clear') { w.trees[i] = 0; w.river[i] = 0; }
          else if (tool === 'river' && h[i] > w.water && !this.visited.has(i)) { this.visited.add(i); w.river[i] = 1; w.trees[i] = 0; h[i] = Math.max(w.water + 0.12, h[i] - 0.45); }
          h[i] = S.clamp(h[i], S.LOW, S.HIGH);
        }
    }
  }
  S.Editor = Editor;
})();
