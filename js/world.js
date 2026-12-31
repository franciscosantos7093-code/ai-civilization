// The land is only data: grids of numbers. It knows nothing about drawing.
(() => {
  const S = Sandbox;
  const SIZE = 256;                 // cells per side
  const N = SIZE + 1;               // points per side
  const LOW = -10, HIGH = 42;

  class World {
    constructor() {
      this.size = SIZE; this.n = N;
      this.heights = new Float32Array(N * N);
      this.paint = new Uint8Array(N * N);   // 0 = natural
      this.trees = new Uint8Array(N * N);   // 0 none, 1 pine, 2 broadleaf, 3 palm
      this.river = new Uint8Array(N * N);   // 1 = a stream runs here
      this.water = 0;
    }
    index(x, z) { return z * N + x; }

    // Height anywhere on the map, on the same two triangles per cell that are drawn.
    heightAt(x, z) {
      x = S.clamp(x, 0, SIZE - 0.001); z = S.clamp(z, 0, SIZE - 0.001);
      const xi = Math.floor(x), zi = Math.floor(z), u = x - xi, v = z - zi, h = this.heights, i = zi * N + xi;
      return u + v <= 1
        ? h[i] + (h[i + 1] - h[i]) * u + (h[i + N] - h[i]) * v
        : h[i + N + 1] + (h[i + N] - h[i + N + 1]) * (1 - u) + (h[i + 1] - h[i + N + 1]) * (1 - v);
    }
    slopeAt(x, z) {
      const h = (a, b) => this.heights[this.index(S.clamp(a, 0, SIZE), S.clamp(b, 0, SIZE))];
      return Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2;
    }
    biomeAt(x, z) {
      const i = this.index(x, z);
      if (this.paint[i]) return this.paint[i];
      const above = this.heights[i] - this.water;
      if (above < 0.8) return 4;                                   // sand
      if (above > 21) return 6;                                    // snow
      if (this.slopeAt(x, z) > 1.1 || above > 16) return 5;       // rock
      if (this.heat && S.sampleGrid(this.rainfall, x, z) < 0.19 && S.sampleGrid(this.heat, x, z) > 15) return 3;      // desert
      return this.trees[i] ? 2 : 1;                                // forest floor or grass
    }
    treeFor(x, z, seed) {
      const above = this.heights[this.index(x, z)] - this.water;
      const heat = this.heat ? S.sampleGrid(this.heat, x, z) : 14; if (heat < 9) return 1; if (heat > 22 && S.hash(x, z, seed + 9) < 0.35) return 3;
      return above < 1.4 ? 3 : above > 8 || S.fractal(x / 40, z / 40, seed + 77) > 0.54 ? 1 : 2;
    }

    generate(seed, shape) {
      this.paint.fill(0); this.trees.fill(0); this.river.fill(0); this.water = 0;
      const f = S.fractal, H = this.heights;
      for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
        const nx = x / SIZE * 2 - 1, nz = z / SIZE * 2 - 1;
        const wx = x + (f(x / 50, z / 50, seed + 11) - 0.5) * 46, wz = z + (f(x / 50, z / 50, seed + 23) - 0.5) * 46;
        const middle = Math.max(0, 1 - nx * nx - nz * nz), wild = (f(x / 34, z / 34, seed + 61) - 0.5) * 0.62 + (f(x / 11, z / 11, seed + 62) - 0.5) * 0.12;
        const rim = S.smooth(0.02, 0.3, 1 - (nx ** 4 + nz ** 4) ** 0.25 + Math.min(0, wild)) * S.smooth(0.01, 0.07, 1 - Math.max(Math.abs(nx), Math.abs(nz)));     // ragged, rounded outer coast
        const base = f(wx / 64, wz / 64, seed) - 0.5, detail = f(x / 18, z / 18, seed + 5) - 0.5;
        const ridge = 1 - Math.abs(f(wx / 58, wz / 58, seed + 99) * 2 - 1);
        let h;
        if (shape === 'archipelago') {                              // nine or so islands with sea lanes between them
          let d1 = 999, d2 = 999, own = 0; for (let c = 0; c < 9; c++) { const cx = 46 + (c % 3) * 82 + (S.hash(c, 1, seed) - 0.5) * 34, cz = 46 + Math.floor(c / 3) * 82 + (S.hash(c, 2, seed) - 0.5) * 34, d = Math.hypot(x + (wx - x) * 0.7 - cx, z + (wz - z) * 0.7 - cz) * (0.85 + S.hash(c, 3, seed) * 0.4); if (d < d1) { d2 = d1; d1 = d; own = c; } else if (d < d2) d2 = d; }
          const shore = Math.min((d2 - d1) / 2 - 7, 40 - d1) + wild * 9, top = 0.4 + S.hash(own, 4, seed); h = shore < 0 ? shore * 0.7 : Math.min(shore * 0.42, 3.4 + detail * 5) + ridge ** 7 * 17 * top * S.smooth(5, 18, shore);
        } else if (shape === 'islands') h = (f(wx / 38, wz / 38, seed) - 0.53) * 44 + ridge ** 8 * 9 * middle + detail * 4;
        else if (shape === 'mountains') h = base * 26 + middle * 10 - 2 + ridge ** 4 * 34 * middle + detail * 5;
        else if (shape === 'lakes') h = base * 34 + 2.6 + middle * 3 + detail * 3;
        else h = base * 27 + middle * 9 - 2.6 + ridge ** 9 * 30 * middle * S.smooth(0.42, 0.62, f(x / 90, z / 90, seed + 31)) + detail * 2.6;
        H[z * N + x] = S.clamp(S.mix(-9, h, rim), LOW, HIGH);
      }
      this.erode(seed);
      this.addRivers();
      this.settleSlopes(); this.findClimate();
      for (let z = 2; z < SIZE - 1; z++) for (let x = 2; x < SIZE - 1; x++) {
        const i = z * N + x, above = H[i];
        if (above < 0.7 || above > 17 || this.river[i] || this.slopeAt(x, z) > 0.85) continue;
        // Forests need rain; cold and dry lands are open.
        const rain = S.sampleGrid(this.rainfall, x, z), heat = S.sampleGrid(this.heat, x, z), wood = f(x / 22, z / 22, seed + 500), lush = S.smooth(0.16, 0.5, rain) * S.smooth(-1, 6, heat), chance = above < 1.4 ? (heat > 13 ? 0.035 : 0) : wood > 0.68 - lush * 0.22 ? 0.42 * lush + 0.02 : 0.015 * lush + (rain < 0.33 && heat > 14 ? 0.004 : 0);
        if (S.hash(x, z, seed) < chance) this.trees[i] = this.treeFor(x, z, seed);
      }
    }

    // Rain drops roll downhill, picking up soil and dropping it: this carves valleys.
    erode(seed) {
      const H = this.heights;
      for (let k = 0; k < 42000; k++) {
        let x = 2 + S.hash(k, 1, seed) * (SIZE - 4), z = 2 + S.hash(k, 2, seed) * (SIZE - 4), dx = 0, dz = 0, soil = 0, speed = 1, wet = 1;
        for (let step = 0; step < 32; step++) {
          const xi = x | 0, zi = z | 0, i = zi * N + xi, u = x - xi, v = z - zi;
          const a = H[i], b = H[i + 1], c = H[i + N], d = H[i + N + 1];
          const here = a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
          if (here < -1) break;
          dx = dx * 0.25 - ((b - a) * (1 - v) + (d - c) * v) * 0.75; dz = dz * 0.25 - ((c - a) * (1 - u) + (d - b) * u) * 0.75;
          const len = Math.hypot(dx, dz);
          if (len < 1e-4) break;
          dx /= len; dz /= len; x += dx; z += dz;
          if (x < 2 || z < 2 || x > SIZE - 2 || z > SIZE - 2) break;
          const drop = here - this.heightAt(x, z);
          const room = Math.max(drop, 0.02) * speed * wet * 3;
          const move = drop < 0 ? -Math.min(-drop, soil) : soil > room ? -(soil - room) * 0.3 : Math.min((room - soil) * 0.22, drop * 0.5);
          soil += move;
          H[i] -= move * (1 - u) * (1 - v); H[i + 1] -= move * u * (1 - v); H[i + N] -= move * (1 - u) * v; H[i + N + 1] -= move * u * v;
          speed = Math.sqrt(Math.max(0.05, speed * speed + drop)); wet *= 0.96;
        }
      }
      const old = H.slice();
      for (let z = 1; z < SIZE; z++) for (let x = 1; x < SIZE; x++) {
        const i = z * N + x;
        H[i] = old[i] * 0.6 + (old[i - 1] + old[i + 1] + old[i - N] + old[i + N]) * 0.1;
      }
    }

    // Loose rock slides down until no slope is impossibly steep: no needle peaks, no knife-thin canyons.
    settleSlopes() {
      const H = this.heights, LIMIT = 1.45;
      for (let pass = 0; pass < 26; pass++) for (let z = 1; z < SIZE; z++) for (let x = 1; x < SIZE; x++) {
        const i = z * N + x;
        for (const j of [i + 1, i + N]) {
          const d = H[i] - H[j]; if (Math.abs(d) <= LIMIT) continue;
          const move = (Math.abs(d) - LIMIT) * 0.25 * Math.sign(d);
          if (this.river[i] || this.river[j]) { if (d > 0 && !this.river[i]) H[i] -= move * 2; else if (d < 0 && !this.river[j]) H[j] += move * 2; }   // never bury a stream
          else { H[i] -= move; H[j] += move; }
        }
      }
    }

    // Make a flat pad for a building, blending into the land around it. keep(i) protects other pads.
    level(x, z, flat, soft, keep = () => false) {
      const H = this.heights; let sum = 0, count = 0;
      const each = fn => { for (let b = Math.max(0, z - Math.ceil(soft)); b <= Math.min(SIZE, z + Math.ceil(soft)); b++) for (let a = Math.max(0, x - Math.ceil(soft)); a <= Math.min(SIZE, x + Math.ceil(soft)); a++) { const d = Math.hypot(a - x, b - z); if (d <= soft) fn(b * N + a, d); } };
      each((i, d) => { if (d <= flat) { sum += H[i]; count++; } });
      const top = Math.max(this.water + 0.75, sum / count);
      each((i, d) => { if (!keep(i) && !this.river[i] && (d <= flat || H[i] > this.water)) H[i] = S.mix(top, H[i], S.smooth(flat, soft, d)); });
    }

    // Find where rain water would collect on its way to the sea, and mark the biggest streams.
    addRivers() {
      const H = this.heights, count = N * N, parent = new Int32Array(count).fill(-2), order = [], heap = [];
      const level = new Float32Array(count);
      const push = i => { heap.push(i); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (level[heap[p]] <= level[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
      const pop = () => {
        const top = heap[0], end = heap.pop();
        if (heap.length) {
          heap[0] = end;
          for (let p = 0; ;) { let c = 2 * p + 1; if (c >= heap.length) break; if (c + 1 < heap.length && level[heap[c + 1]] < level[heap[c]]) c++; if (level[heap[p]] <= level[heap[c]]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; }
        }
        return top;
      };
      for (let k = 0; k < N; k++) for (const i of [k, k + N * (N - 1), k * N, k * N + N - 1]) if (parent[i] === -2) { parent[i] = -1; level[i] = H[i]; push(i); }
      while (heap.length) {
        const i = pop(), x = i % N, z = (i / N) | 0; order.push(i);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const nx = x + a, nz = z + b, j = nz * N + nx;
          if (nx < 0 || nz < 0 || nx >= N || nz >= N || parent[j] !== -2) continue;
          parent[j] = i; level[j] = Math.max(H[j], level[i]); push(j);
        }
      }
      const flow = new Float32Array(count).fill(1);
      for (let k = order.length - 1; k >= 0; k--) {
        const i = order[k], p = parent[i];
        if (p < 0) continue;
        flow[p] += flow[i];
        if (flow[i] < 520 || H[i] <= 0) continue;
        const bed = Math.max(0.15, Math.min(H[p], H[i] - 0.01));
        if (H[p] > 0) H[p] = bed;
        const wide = flow[i] > 1800 ? 1.5 : 1;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const j = i + a + b * N;
          if (H[j] <= 0) continue;
          if (Math.hypot(a, b) <= (flow[i] < 800 ? 0.5 : wide)) { this.river[j] = 1; H[j] = Math.max(0.12, Math.min(H[j], H[i] + 0.12)); }
          else H[j] = Math.min(H[j], H[i] + 0.8);
        }
      }
    }

    snapshot() { return { heights: this.heights.slice(), paint: this.paint.slice(), trees: this.trees.slice(), river: this.river.slice(), water: this.water }; }
    restore(s) { for (const k of ['heights', 'paint', 'trees', 'river']) this[k].set(s[k]); this.water = s.water; }
  }
  S.World = World;
  S.LOW = LOW; S.HIGH = HIGH;
  S.BIOMES = ['Natural', 'Grassland', 'Forest floor', 'Desert', 'Beach sand', 'Rock', 'Snow'];
})();
