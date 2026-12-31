// Physics: things that fly, fall, bounce and roll; people thrown through the air; water and lava that run downhill.
// Most powers only push. What happens next follows from gravity, slopes, weight and speed.
(() => {
  const type14 = o => o >= 14 && o <= 17, EDGE = [-1.1, -0.4, 0.4, 1.1], bits = m => { let c = 0; for (; m; m &= m - 1) c++; return c; };       // the 3 by 3 parts of a building
  const S = Sandbox, G = 15, WATER_G = 58, STEP = 1 / 60, FLOW = 0.05, MOST = 320, N = 257, HOUSE = 2, FARM = 3;
  const clamp = S.clamp, rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, flat = (a, x, z) => Math.hypot(a.x - x, a.z - z);
  const WOOD = [0.2, 0.12, 0.06], PALE = [0.5, 0.45, 0.36], STONE = [0.32, 0.31, 0.29], TILE = [0.34, 0.12, 0.07], ROCK = [0.75, 0.73, 0.7];

  Object.assign(S.Sim.prototype, {
    startPhysics() { this.bodies = []; this.vortices = []; this.floats = []; this.springs = []; this.volcanoes = []; this.quakes = []; this.flow = null; this.flowDebt = this.stepDebt = 0; this.landDirty = 0; },
    // Called for every picture (or once per tick when nobody is watching).
    physics(dt) {
      this.airborne = this.tornados.length > 0; if (!this.airborne) for (const l of [this.people, this.animals]) for (let q = 0; q < l.length && !this.airborne; q++) if (l[q].fly) this.airborne = true;                 // nobody in the air: no need to ask everyone again
      this.stepDebt = Math.min(this.stepDebt + dt, 0.5); while (this.stepDebt >= STEP) { this.stepDebt -= STEP; this.pushStep(STEP); }
      if (this.springs.length || this.volcanoes.length || this.flow) { this.flowDebt = Math.min(this.flowDebt + dt, 0.2); while (this.flowDebt >= FLOW) { this.flowDebt -= FLOW; this.erupt(FLOW); this.flowStep(FLOW); } }
      if (this.quakes.length) this.quakeStep(dt);
      if (this.landDirty && (this.landDirty -= dt) <= 0) { this.landDirty = 0; this.landChanged(); this.landMoved = true; }
    },

    // How far things have moved since the last step, for a smooth picture.
    between() { return this.livePhysics ? this.stepDebt : 0; },
    // The top of a building or wall at a place (as a height in the world), or -99 when the way is free.
    topAt(x, z) {
      const cx = Math.round(x), cz = Math.round(z), H = this.world.heights; let top = -99;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = (cz + b) * N + cx + a, o = this.obj[i]; if (o === HOUSE || o > S.OBJ.SPRING) { if (Math.abs(x - cx - a) < 1.7 && Math.abs(z - cz - b) < 1.7) { const [p, q] = this.inside(i, x, z); if (Math.abs(p) < 1.05 && Math.abs(q) < 1) { const c = (p < -0.4 ? 0 : p > 0.4 ? 2 : 1) + (q < -0.4 ? 0 : q > 0.4 ? 6 : 3), f = this.formOf(i); top = Math.max(top, !(this.broken[i] >> (c + 9) & 1) ? H[i] + f[1] * f[2] * 0.92 : c !== 4 && !(this.broken[i] >> c & 1) ? H[i] + f[0] * f[2] : -99); } } } else if (this.wall[i] === 1 && Math.hypot(x - cx - a, z - cz - b) < 0.55) top = Math.max(top, H[i] + [1, 1, 1.4][this.grade[i]]); }
      return top;
    },
    weight(q) { return q.kind ? clamp((this.species(q.kind).size / 0.55) ** 1.6, 0.4, 2.2) : 1; },

    // --- forces that act on everything near them -------------------------------------
    // Adds the pull of tornadoes, black holes and weightless air to a speed. y counts from the ground.
    tug(q, v, high, dt, light = 1) {
      for (const s of this.tornados) { const dx = q.x - s.x, dz = q.z - s.z, d = Math.hypot(dx, dz) || 0.1, reach = 3 + high * 0.35; if (d > reach + 4 || high > 19) continue; const f = Math.min(1, (reach + 4 - d) / 4) * light, inn = high < 13 ? -16 : 22; v.x += (-dz / d * 26 + dx / d * inn) * f * dt; v.z += (dx / d * 26 + dz / d * inn) * f * dt; v.y += (high < 13 ? 27 : 4) * f * dt; v.x -= v.x * 0.9 * dt; v.z -= v.z * 0.9 * dt; }
      for (const s of this.vortices) { const dx = s.x - q.x, dy = s.y - (this.world.heightAt(clamp(q.x, 0, 256), clamp(q.z, 0, 256)) + high), dz = s.z - q.z, d = Math.hypot(dx, dy, dz) || 0.1; if (d > s.r) continue; const f = Math.min(95, 520 / (d + 1.5)) * light, side = 0.55; v.x += (dx / d * f - dz / d * f * side) * dt; v.y += (dy / d * f + G) * dt; v.z += (dz / d * f + dx / d * f * side) * dt; const c = d < 3 ? 3 : 0.7; v.x -= v.x * c * dt; v.y -= v.y * c * dt; v.z -= v.z * c * dt; }
      for (const s of this.floats) if (flat(q, s.x, s.z) < s.r) { v.y += (G + (5.5 - high) * 1.3) * dt; v.y -= v.y * 1.6 * dt; v.x += Math.sin(high * 2 + q.z) * 0.6 * dt; }
    },
    inForce(x, z) { return this.tornados.some(s => flat(s, x, z) < 3.4) || this.vortices.some(s => flat(s, x, z) < s.r * 0.8) || this.floats.some(s => flat(s, x, z) < s.r); },

    // --- people and animals in the air ------------------------------------------------
    fling(q, vx, vy, vz, cause) {
      if (q.aboard) return; if (!q.fly) { q.fly = { y: 0, x: 0, z: 0, up: 0, tum: 0, spin: 2 + Math.random() * 5 }; q.task = null; q.path = null; if (q.memories) this.hurtAt(q, -60); if (q.memories && q.age > 3 && Math.random() < 0.5) this.remember(q, 'I was thrown through the air. I was afraid.'); }
      const m = this.weight(q); q.fly.x += vx / m; q.fly.z += vz / m; q.fly.up = Math.min(26, q.fly.up + vy / Math.sqrt(m)); if (cause) q.cause = cause; q.dazed = 0;
    },
    flyStep(q, dt) {
      const w = this.world, f = q.fly, v = { x: f.x, y: f.up - G * dt, z: f.z }, floor = f.on ?? this.floorAt(q.x, q.z), air = Math.exp(-Math.hypot(v.x, v.y, v.z) * 0.012 * dt); v.x *= air; v.y *= air; v.z *= air; this.tug(q, v, f.y, dt); const y = floor + f.y + v.y * dt, x = clamp(q.x + v.x * dt, 1.5, 254.5), z = clamp(q.z + v.z * dt, 1.5, 254.5);
      const seaAt = (a, b) => w.heightAt(a, b) < w.water && !this.bridge[w.index(Math.round(a), Math.round(b))] ? w.water - 0.5 : -99, land = (a, b) => Math.max(this.floorAt(a, b), seaAt(a, b)), roof = this.topAt(x, z), inside = this.topAt(q.x, q.z) > y + 0.4; let hitSide = land(x, z) - y > 0.9 || (!inside && roof - y > 0.4);
      if (hitSide) { const into = Math.hypot(v.x, v.z); if (into > 7) { q.health -= (into - 7) * 4; q.cause ||= 'a hard landing'; } v.x *= -0.3; v.z *= -0.3; f.spin *= -0.6; } else { q.x = x; q.z = z; }                   // against a cliff, a wall or a house: bounce off
      f.x = v.x; f.z = v.z; f.up = v.y; f.tum += f.spin * dt; const top = this.topAt(q.x, q.z), ground = !hitSide && !inside && top > y - 0.4 && top <= y + 0.4 ? top : land(q.x, q.z); f.on = ground; f.y = Math.max(0, y - ground);
      if (f.y > 0 || v.y > 0) return; const hit = -v.y, wet = ground < w.water;
      if (wet) { this.blasts.push({ x: q.x, z: q.z, t: 0.8, life: 0.8, size: 0.9, kind: 'splash' }); q.fly = null; q.dazed = 0; return; }
      if (hit > 8) q.health -= (hit - 8) * 7; if (hit > 4 && this.blasts.length < 60) this.blasts.push({ x: q.x, z: q.z, t: 0.5, life: 0.5, size: 0.6, kind: 'dust' });
      const onRoof = ground === top; if (onRoof && Math.hypot(f.x, f.z) < 1.5) { const a = Math.random() * 6.3; f.x += Math.cos(a) * 2; f.z += Math.sin(a) * 2; }        // nobody stays on a roof: they slide off
      if (hit > 5 || Math.hypot(f.x, f.z) > 2.2 || onRoof) { f.up = hit * 0.18; f.x *= 0.6; f.z *= 0.6; f.spin *= 0.45; f.y = 0.01; } else { q.fly = null; q.dazed = this.time + 1.2 + Math.random(); }
    },

    // --- loose things ------------------------------------------------------------------
    // name: the shape. light: 1 is wood or leaves, small numbers are stone.
    throwBody(name, x, y, z, vx, vy, vz, o = {}) { if (this.bodies.length >= MOST) { const k = this.bodies.findIndex(b => !b.heavy); this.bodies.splice(Math.max(0, k), 1); } const b = { name, x, y, z, vx, vy, vz, turn: Math.random() * 6.3, tum: Math.random() * 6.3, spin: rnd(7), size: 1, r: 0.15, tint: WOOD, light: 1, life: 9 + Math.random() * 6, rest: 0, ...o }; this.bodies.push(b); return b; },
    bodyStep(b, dt) {
      const w = this.world, inside = b.x > 1 && b.z > 1 && b.x < 255 && b.z < 255; if (!inside) { b.life = 0; return; } const ground = w.heightAt(b.x, b.z), v = { x: b.vx, y: b.vy, z: b.vz };
      const afloat = b.y < w.water && ground < w.water; if (afloat) { if (!b.wet) { b.wet = true; if (b.size > 0.6 || Math.random() < 0.4) this.blasts.push({ x: b.x, z: b.z, t: 0.9, life: 0.9, size: b.heavy ? 3 : 0.8, kind: 'splash' }); if (b.heavy) this.splash(b.x, b.z, 3, 1.6); } v.y += (b.light > 0.6 ? G * 1.6 : 0) * dt; const c = b.light > 0.6 ? 2.5 : 4; v.x -= v.x * c * dt; v.y -= v.y * c * dt; v.z -= v.z * c * dt; }
      { const air = Math.exp(-Math.hypot(v.x, v.y, v.z) * (b.tree ? 0.02 : b.light > 0.6 ? 0.03 : 0.004) * dt); v.x *= air; v.y *= air; v.z *= air; }
      const fall = Math.max(0, -v.y); v.y -= G * dt; this.tug(b, v, Math.max(0, b.y - ground), dt, b.heavy ? 0.35 : 1); const flood = this.flow && this.flow.at(b.x, b.z); if (flood && flood.deep > 0.25 && b.y < ground + flood.deep + 0.3) { const k = Math.min(1, dt * 3 * (b.heavy ? 0.2 : 1)); v.x += (flood.x - v.x) * k; v.z += (flood.z - v.z) * k; if (b.light > 0.6) v.y += G * 1.3 * dt; b.life = Math.max(b.life, 3); }
      // Houses and walls are solid: hit the side and bounce back, or come down on top.
      const nx1 = b.x + v.x * dt, nz1 = b.z + v.z * dt, ny1 = b.y + v.y * dt; let roof = -99;
      if (!b.heavy) { roof = this.topAt(nx1, nz1); if (roof > ny1 - b.r + 0.35 && this.topAt(b.x, b.z) <= b.y - b.r + 0.35) { const alongX = this.topAt(nx1, b.z) > ny1 - b.r + 0.35; if (alongX) v.x *= -0.35; if (!alongX || this.topAt(b.x, nz1) > ny1 - b.r + 0.35) v.z *= -0.35; b.spin *= -0.7; roof = -99; } else if (roof > ny1 - b.r + 0.35) roof = -99; }
      b.x += v.x * dt; b.y += v.y * dt; b.z += v.z * dt; const soil = w.heightAt(clamp(b.x, 0, 256), clamp(b.z, 0, 256)), g = Math.max(soil, roof) + b.r;
      if (b.y <= g && roof > soil) { if (v.y < 0) v.y *= -0.25; b.y = g; const rub = Math.exp(-dt * 1.5); v.x = v.x * rub + Math.sign(v.x || rnd()) * dt * 3; v.z = v.z * rub + Math.sign(v.z || rnd()) * dt * 3; b.spin *= rub; }     // slides off the roof
      else if (b.y <= g) {                                                   // on the ground: bounce away from the slope, then slide or roll
        const nx = w.heightAt(Math.max(0, b.x - 0.5), b.z) - w.heightAt(Math.min(256, b.x + 0.5), b.z), nz = w.heightAt(b.x, Math.max(0, b.z - 0.5)) - w.heightAt(b.x, Math.min(256, b.z + 0.5)), l = Math.hypot(nx, 1, nz), into = (v.x * nx + v.y + v.z * nz) / l;
        if (into < 0) { const e = into < -2.5 ? (b.heavy ? 1.22 : 1.38) : 1; v.x -= nx / l * into * e; v.y -= into / l * e; v.z -= nz / l * into * e; if (b.heavy && into < -5) { this.shaking = Math.max(this.shaking, Math.min(1.2, -into * 0.05)); this.blasts.push({ x: b.x, z: b.z, t: 0.7, life: 0.7, size: b.r * 1.6, kind: 'dust' }); } }
        const rub = Math.exp(-dt * (b.heavy ? 0.12 : b.name === 'chunkRock' ? 1.2 : 3.2)); v.x *= rub; v.z *= rub; b.y = g; b.spin = (b.heavy || b.name === 'chunkRock' ? Math.hypot(v.x, v.z) / Math.max(0.2, b.r) : b.spin * rub);
        // Long things come to lie flat along the ground, never on their ends.
        if (!b.heavy && b.name !== 'chunkRock' && b.name !== 'chunkLava') { const c = Math.cos(b.turn), s = Math.sin(b.turn), slope = Math.atan(-(nx * s + nz * c)), want = b.tree ? Math.PI / 2 : 0, half = b.tree ? Math.PI * 2 : Math.PI, off = b.tum - want + slope; let d = off - Math.round(off / half) * half; if (b.tree && Math.abs(d) > Math.PI / 2) d -= Math.sign(d) * Math.PI; b.tum -= d * Math.min(1, dt * 7); b.spin *= Math.exp(-dt * 9); }
        if (Math.hypot(v.x, v.y, v.z) < (b.heavy ? 0.7 : 0.5)) { b.rest += dt; b.spin = 0; } else b.rest = 0; if (b.hot && Math.random() < 0.5) { this.ignite(w.index(Math.round(b.x), Math.round(b.z))); b.hot = false; }
      }
      const pace = Math.hypot(v.x, v.z); if (pace > 0.6) { const want = Math.atan2(v.x, v.z), d = Math.atan2(Math.sin(want - b.turn), Math.cos(want - b.turn)); b.turn += d * (b.heavy || b.name === 'chunkRock' ? Math.min(1, dt * 14) : Math.min(1, dt * 1.5)); } b.vx = v.x; b.vy = v.y; b.vz = v.z; b.tum += b.spin * dt; b.life -= dt * (b.rest > 0.4 ? 1.6 : 0.6);
      if (b.heavy) this.crush(b, Math.max(pace, fall)); else if (b.size > 0.95 && !b.tree && !b.spent && Math.hypot(v.x, v.y, v.z) > 9) { const c = Math.round(b.z) * N + Math.round(b.x); for (const j of [c, c + 1, c - 1, c + N, c - N]) if (this.pieced(j) && b.y < w.heights[j] + 5) { const m = this.touched(j, b.x, b.y, b.z, 0.35); if (m) { this.breakPieces(j, m, v.x * 0.4, 2, v.z * 0.4, 'flying debris'); b.spent = true; b.vx *= 0.4; b.vz *= 0.4; break; } } }
      if (!b.heavy && b.r > 0.12 && Math.hypot(v.x, v.y, v.z) > 9 && Math.random() < dt * 14) for (const q of this.near(b.x, b.z, 0.9)) if (!q.fly && b.y < this.world.heightAt(q.x, q.z) + 1.2) { q.health -= 14 * (1.6 - b.light); q.cause = 'flying debris'; this.fling(q, v.x * 0.35, 2.5, v.z * 0.35); }
    },
    // Loose things cannot be in the same place: they knock each other aside, and rubble piles up.
    pushApart() {
      const grid = new Map(), key = (x, y, z) => (Math.floor(x) * 257 + Math.floor(z)) * 64 + clamp(Math.floor(y), 0, 63); for (const b of this.bodies) { if (b.tree) continue; const k = key(b.x, b.y, b.z), l = grid.get(k); if (l) l.push(b); else grid.set(k, [b]); }
      for (const l of grid.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && j < i + 6; j++) { const a = l[i], b = l[j]; if (a.rest > 0.6 && b.rest > 0.6) continue; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz) || 0.01, min = (a.r * a.size + b.r * b.size) * 0.9; if (d >= min) continue; const ma = (a.heavy ? 40 : 1.4 - a.light) + 0.2, mb = (b.heavy ? 40 : 1.4 - b.light) + 0.2, push = (min - d) / d * 0.5, sa = mb / (ma + mb), sb = ma / (ma + mb); a.x -= dx * push * sa; a.y -= dy * push * sa; a.z -= dz * push * sa; b.x += dx * push * sb; b.y += dy * push * sb; b.z += dz * push * sb; const close = ((b.vx - a.vx) * dx + (b.vy - a.vy) * dy + (b.vz - a.vz) * dz) / d; if (close < 0) { const p = close * 1.25; a.vx += dx / d * p * sa; a.vy += dy / d * p * sa; a.vz += dz / d * p * sa; b.vx -= dx / d * p * sb; b.vy -= dy / d * p * sb; b.vz -= dz / d * p * sb; if (p < -1) a.rest = b.rest = 0; } }
    },
    near(x, z, r) { const out = []; for (const l of [this.people, this.animals]) for (const q of l) if (Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && flat(q, x, z) < r) out.push(q); return out; },
    // A rolling boulder runs over whatever is in its way, and loses speed doing it.
    crush(b, pace) {
      const w = this.world; if (b.y > w.heightAt(b.x, b.z) + b.r + 1.5) return;
      if (pace > 1.5) for (const q of this.near(b.x, b.z, b.r + 0.35)) if (!q.fly) { q.health -= pace * 9; q.cause = 'a rolling boulder'; this.fling(q, b.vx * 0.8 + rnd(2), 2 + pace * 0.35, b.vz * 0.8 + rnd(2)); }
      this.area(b.x, b.z, b.r + 1, i => {
        if (w.trees[i] && pace > 1) { this.topple(i, b.vx * 0.5, 1.5, b.vz * 0.5); b.vx *= 0.94; b.vz *= 0.94; }
        const o = this.obj[i]; if (o > 1 && o !== S.OBJ.SPRING && !this.pieced(i) && pace > 1 && Math.hypot(b.x - i % N, b.z - Math.floor(i / N)) < b.r + 0.6) this.breakBuilding(i, 0, 1, 0, 'a rolling boulder');
        if (this.wall[i]) {
          if (pace > (this.grade[i] ? 4 : 0)) { this.breakWall(i, b.vx, b.vz); const k = this.grade[i] ? 0.7 : 0.9; b.vx *= k; b.vz *= k; return; }
          const x = b.x - i % N, z = b.z - Math.floor(i / N), d = Math.hypot(x, z) || 0.01, min = b.r + 0.25; if (d < min) { b.x += x / d * (min - d) * 0.3; b.z += z / d * (min - d) * 0.3; const into = (b.vx * x + b.vz * z) / d; if (into < 0) { b.vx -= x / d * into * 1.3; b.vz -= z / d * into * 1.3; } }
        }
      });
      // A house gives way only where the boulder really touches it.
      this.area(b.x, b.z, b.r + 2, i => {
        if (!this.pieced(i)) return; const hit = this.touched(i, b.x, b.y, b.z, b.r * 0.95); if (!hit) return; const strong = this.grade[i] || this.obj[i] > S.OBJ.SPRING;
        if (pace > (strong ? 3.5 : 0)) { const n = this.breakPieces(i, hit, b.vx * 0.6, 2.5, b.vz * 0.6, 'a rolling boulder'), k = (strong ? 0.93 : 0.97) ** Math.min(n, 6); b.vx *= k; b.vz *= k; return; }
        const x = b.x - i % N, z = b.z - Math.floor(i / N), d = Math.hypot(x, z) || 0.01; b.x += x / d * 0.04; b.z += z / d * 0.04; const into = (b.vx * x + b.vz * z) / d; if (into < 0) { b.vx -= x / d * into * 1.3; b.vz -= z / d * into * 1.3; }
      });
    },
    pushStep(dt) {
      if (this.airborne) for (const l of [this.people, this.animals]) for (const q of l) if (q.fly) this.flyStep(q, dt); else if (this.tornados.length && !q.aboard && this.tornados.some(s => { const d = flat(q, s.x, s.z); if (d > 7.5 || d < 3) return false; const k = (7.5 - d) * 0.55 * dt / this.weight(q), x = q.x + ((s.x - q.x) / d - (q.z - s.z) / d * 0.7) * k, z = q.z + ((s.z - q.z) / d + (q.x - s.x) / d * 0.7) * k; if (this.canStand(x, z)) { q.x = x; q.z = z; } return true; })) continue; else if ((this.vortices.length || this.floats.length) && !q.aboard && this.inForce(q.x, q.z)) this.fling(q, 0, 0.8, 0, this.vortices.length ? 'a black hole' : 'a long fall');
      for (const s of this.vortices) { s.t -= dt; if (Math.random() < dt * 9) { const a = Math.random() * 6.3, r = Math.random() * 6, i = this.world.index(clamp(Math.round(s.x + Math.cos(a) * r), 2, 254), clamp(Math.round(s.z + Math.sin(a) * r), 2, 254)); if (this.world.trees[i]) this.topple(i, 0, 6, 0); else if (this.wall[i]) this.breakWall(i, 0, 0, 7); else if (this.walkable(i)) this.throwBody('chunkRock', s.x + Math.cos(a) * r, this.world.heights[i] + 0.4, s.z + Math.sin(a) * r, 0, 5, 0, { size: 0.5 + Math.random() * 0.6, tint: ROCK, light: 0.3, r: 0.2 }); } if ((s.next = (s.next ?? 1) - dt) <= 0) { s.next = 0.3; const near = []; this.area(s.x, s.z, 8.5, i => { if ((this.obj[i] > 1 && this.obj[i] !== S.OBJ.SPRING) || this.wall[i]) near.push(i); }); const i = near[Math.floor(Math.random() * near.length)]; if (i !== undefined) this.obj[i] > 1 ? this.breakSome(i, 7, 0, 9, 0, 'a black hole', true) : this.breakWall(i, 0, 0, 9); }
        if (s.t <= 0) this.blast(s.x, s.z, 17, 15, { y: s.y, soft: true, cause: 'a black hole' }); }
      this.vortices = this.vortices.filter(s => s.t > 0); for (const s of this.floats) s.t -= dt; this.floats = this.floats.filter(s => s.t > 0);
      for (const b of this.bodies) if (b.rest < 0.6 || this.vortices.length || this.floats.length || this.tornados.length || (this.flow && this.flow.at(b.x, b.z))) this.bodyStep(b, dt); else b.life -= dt * 0.9;
      if ((this.beat = (this.beat || 0) + 1) % 2 === 0) this.pushApart(); if (this.bodies.some(b => b.life <= 0)) this.bodies = this.bodies.filter(b => b.life > 0);
    },

    // --- breaking things ----------------------------------------------------------------
    topple(i, vx, vy, vz) { const w = this.world, kind = w.trees[i], x = i % N, z = Math.floor(i / N); if (!kind) return; w.trees[i] = 0; this.fires.delete(i); this.changed = true; const v = 0.8 + Math.random() * 0.4; this.throwBody(['', 'spruceMid', 'oakMid', 'palmTree'][kind], x, w.heights[i] + 0.3, z, vx + rnd(), vy, vz + rnd(), { size: 0.85, r: 0.25, spin: 1 + Math.random() * 1.6, tum: 0.2, tint: [[], [0.052, 0.088, 0.036], [0.052, 0.112, 0.026], [0.1, 0.165, 0.04]][kind].map(c => c * v), tree: true }); },
    // --- a building is made of 18 pieces: 3 by 3 parts of wall below, and 3 by 3 parts of roof above -----------
    // broken[i] keeps one bit for every piece that is gone. The picture leaves those pieces out.
    turnOf(i) {
      const w = this.world, x = i % N, z = Math.floor(i / N), type = this.obj[i], r = S.hash(x, z, 9); if (this.spin[i]) return (this.spin[i] - 1) * Math.PI / 4 || 0.0001; if (type === HOUSE) return Math.round(r * 4) * Math.PI / 2 + (S.hash(x, z, 4) - 0.5) * 0.4;
      const dock = type === S.OBJ.HARBOUR ? this.waterBy(i, 6) : -1; if (dock >= 0) return Math.atan2(dock % N - x, Math.floor(dock / N) - z); const home = this.villages[(this.owner[i] || this.nearestVillage(x, z) + 1) - 1]; void w; return home ? Math.atan2(home.x - x, home.z - z) : 0;
    },
    // Where the roof begins, how high it goes, and the size of the building.
    formOf(i) { const o = this.obj[i], id = S.CIVIC_NAME[o]; if (o === HOUSE) return [[0.95, 2.0, 1.2], [1.2, 2.5, 1.2], [1.8, 4.2, 1.2]][this.grade[i]]; return id === 'market' ? [1, 1.9, 1.25] : id === 'school' ? [1.1, 2.1, 1.25] : id === 'harbour' ? [0.95, 1.7, 1.1] : type14(o) ? [0.8, 1.6, 1.15] : id === 'lighthouse' ? [1.3, 4.2, 1.2] : id === 'monument' ? [0.6, 2.8, 1.2] : o >= 18 ? [1.05, 2.2, 1.2] : [1.4, 3.7, 1.25]; },
    pieced(i) { const o = this.obj[i]; return o === HOUSE || o > S.OBJ.SPRING; },
    // From a place in the world to a place inside the building.
    inside(i, x, z) { const t = this.turnOf(i), c = Math.cos(t), s = Math.sin(t), k = this.formOf(i)[2], a = x - i % N, b = z - Math.floor(i / N); return [(a * c - b * s) / k, (a * s + b * c) / k]; },
    // Which standing pieces does a ball touch?
    touched(i, x, y, z, r) {
      const [split, top, k] = this.formOf(i), [a, b] = this.inside(i, x, z), h = (y - this.world.heights[i]) / k, R = r / k, gap = (q, lo, hi) => q < lo ? lo - q : q > hi ? q - hi : 0; let mask = 0;
      for (let p = 0; p < 18; p++) { if (this.broken[i] >> p & 1) continue; const px = p % 3, pz = Math.floor(p / 3) % 3, up = p > 8; if (Math.hypot(gap(a, EDGE[px], EDGE[px + 1]), gap(b, EDGE[pz], EDGE[pz + 1]), gap(h, up ? split : 0, up ? top : split)) < R) mask |= 1 << p; }
      return mask;
    },
    // Break these pieces, and whatever then has nothing left to stand on. Returns how many went.
    breakPieces(i, mask, vx, vy, vz, cause) {
      mask &= ~this.broken[i]; if (!mask) return 0; let gone = this.broken[i] | mask; const low = p => p >= 0 && !(gone >> p & 1), sides = c => [c % 3 ? c - 1 : -1, c % 3 < 2 ? c + 1 : -1, c > 2 ? c - 3 : -1, c < 6 ? c + 3 : -1];
      for (let again = true; again;) { again = false; for (let c = 0; c < 9; c++) { if (gone >> (c + 9) & 1) continue; const held = c === 4 ? sides(4).filter(q => low(q + 9)).length > 1 : low(c) || sides(c).filter(q => q !== 4 && low(q)).length > 1; if (!held) { gone |= 1 << (c + 9); again = true; } } }
      let walls = 0; for (let c = 0; c < 9; c++) if (c !== 4 && low(c)) walls++; if (walls < 3) { this.breakBuilding(i, vx, vy, vz, cause); return 18; }
      const [split, top, k] = this.formOf(i), t = this.turnOf(i), cs = Math.cos(t), sn = Math.sin(t), stone = this.grade[i] > 0 || this.obj[i] > S.OBJ.SPRING, y = this.world.heights[i]; let n = 0;
      for (let p = 0; p < 18; p++) { if (!(gone >> p & 1) || this.broken[i] >> p & 1) continue; n++; if (p === 4) continue; const up = p > 8, a = (p % 3 - 1) * 0.75, b = (Math.floor(p / 3) % 3 - 1) * 0.75, x = i % N + (a * cs + b * sn) * k, z = Math.floor(i / N) + (b * cs - a * sn) * k, h = y + (up ? split + (top - split) * 0.4 : split * 0.5) * k;
        for (let q = 0; q < 2 + (Math.random() < 0.5 ? 1 : 0); q++) { const roof = up && q < 2, hard = !roof && stone; this.throwBody(roof ? 'chunkSlab' : hard ? 'chunkRock' : 'chunkBeam', x + rnd(0.3), h + rnd(0.25), z + rnd(0.3), vx * (0.4 + Math.random() * 0.7) + rnd(1.4), vy * (0.3 + Math.random() * 0.7) + 0.4, vz * (0.4 + Math.random() * 0.7) + rnd(1.4), { size: 0.6 + Math.random() * 0.5, tint: roof ? TILE : hard ? STONE : q % 2 ? WOOD : PALE, light: hard ? 0.4 : 0.9 }); }
        for (const q of this.near(x, z, 0.8)) if (!q.fly) { q.health -= 12; q.cause = cause; this.fling(q, vx * 0.3 + rnd(1.5), 2, vz * 0.3 + rnd(1.5)); } }
      this.broken[i] = gone; this.surveys.clear(); this.changed = true; this.blasts.push({ x: i % N, z: Math.floor(i / N), t: 0.8, life: 0.8, size: 1.3, kind: 'dust' }); return n;
    },
    // A few pieces, wherever. high: from the roof first.
    breakSome(i, count, vx, vy, vz, cause, high = false) { if (!this.pieced(i)) { this.breakBuilding(i, vx, vy, vz, cause); return; } const left = []; for (let p = 0; p < 18; p++) if (!(this.broken[i] >> p & 1) && p !== 4) left.push([p, Math.random() + (high && p > 8 ? 2 : 0)]); left.sort((a, b) => b[1] - a[1]); this.breakPieces(i, left.slice(0, count).reduce((m, q) => m | 1 << q[0], 0), vx, vy, vz, cause); },
    breakBuilding(i, vx, vy, vz, cause = 'a falling house') {
      const type = this.obj[i], w = this.world, x = i % N, z = Math.floor(i / N), y = w.heights[i], stone = this.grade[i] > 0 || type > S.OBJ.SPRING, whole = this.pieced(i) ? 1 - bits(this.broken[i]) / 18 : 1, count = Math.ceil((type === HOUSE ? 13 : type === FARM ? 6 : type > S.OBJ.SPRING ? 20 : 7) * Math.max(0.3, whole)); if (!type || type === S.OBJ.BUSH) return;
      if (type === HOUSE || type > S.OBJ.SPRING) this.log(`${type === HOUSE ? 'A house' : `A ${S.CIVIC[S.CIVIC_NAME[type]].label}`} was destroyed.`); this.obj[i] = this.stock[i] = this.spin[i] = this.grade[i] = this.broken[i] = 0; this.fires.delete(i); this.surveys.clear(); this.changed = true; if (type === S.OBJ.HARBOUR) this.harbourChanged();
      for (let k = 0; k < count; k++) { const roof = k % 4 === 0 && type !== FARM, hard = stone && k % 3 !== 1, high = type === FARM ? 0.3 : 0.4 + Math.random() * (stone ? 2.4 : 1.4); this.throwBody(roof ? 'chunkSlab' : hard ? 'chunkRock' : 'chunkBeam', x + rnd(0.9), y + high, z + rnd(0.9), vx * (0.4 + Math.random() * 0.8) + rnd(2.2), vy * (0.3 + Math.random() * 0.9) + 0.6, vz * (0.4 + Math.random() * 0.8) + rnd(2.2), { size: 0.7 + Math.random() * 0.6, tint: roof ? TILE : hard ? STONE : k % 2 ? WOOD : PALE, light: hard ? 0.4 : 0.9 }); }
      this.blasts.push({ x, z, t: 1.1, life: 1.1, size: 2, kind: 'dust' }); for (const q of this.near(x, z, 1.7)) if (!q.fly) { q.health -= 20; q.cause = cause; this.fling(q, vx * 0.4 + rnd(2), Math.max(2, vy * 0.6), vz * 0.4 + rnd(2)); }
    },
    breakWall(i, vx, vz, vy = 3) { const stone = this.grade[i] > 0, x = i % N, z = Math.floor(i / N); this.wall[i] = this.grade[i] = 0; this.changed = true; for (let k = 0; k < 3; k++) this.throwBody(stone ? 'chunkRock' : 'chunkBeam', x + rnd(0.3), this.world.heights[i] + 0.4 + k * 0.35, z + rnd(0.3), vx * 0.6 + rnd(1.5), vy * Math.random() + 1, vz * 0.6 + rnd(1.5), { tint: stone ? STONE : WOOD, light: stone ? 0.4 : 0.9, size: 0.9 }); },
    // Everything near is pushed away, the closest most. soft: nothing breaks. y: height of the centre above the ground.
    blast(x, z, power, reach, { soft = false, cause = 'an explosion', hot = 0 } = {}) {
      const w = this.world, away = (a, f) => { const d = flat(a, x, z) || 0.2; return [(a.x - x) / d * f, (a.z - z) / d * f]; };
      for (const q of this.near(x, z, reach)) { const f = power * (1 - flat(q, x, z) / reach) ** 1.3, [a, b] = away(q, f); if (f < 0.8) continue; if (!soft) q.health -= f * 1.6; this.fling(q, a, 1.5 + f * 0.65, b, cause); }
      for (const b of this.bodies) { const d = Math.hypot(b.x - x, b.z - z); if (d > reach) continue; const f = power * (1 - d / reach) * (b.heavy ? 0.35 : 1.1), [vx, vz] = away(b, f); b.vx += vx; b.vz += vz; b.vy += f * 0.7; b.rest = 0; }
      if (!soft || power > 11) this.area(x, z, reach, i => { if (!this.pieced(i)) return; const hold = Math.max(this.grade[i] || this.obj[i] > S.OBJ.SPRING ? 9 : 5.5, soft ? 11 : 0); if (power <= hold) return; const far = reach * (1 - (hold / power) ** (1 / 1.4)), [a, b] = away({ x: i % N, z: Math.floor(i / N) }, Math.min(12, power * 0.6)); this.breakPieces(i, this.touched(i, x, w.heightAt(x, z) + 0.8, z, far), a, power * 0.35, b, cause); });
      this.area(x, z, reach * 0.75, (i, d) => { const f = power * (1 - d / reach) ** 1.4, [a, b] = away({ x: i % N, z: Math.floor(i / N) }, f); if (w.trees[i] && f > 4.5 && (f > 9 || Math.random() < 0.6)) this.topple(i, a * 0.7, f * 0.35, b * 0.7); if (soft && f < 11) return; if (this.wall[i] && f > (this.grade[i] ? 8 : 5)) this.breakWall(i, a, b); if (this.obj[i] > 1 && this.obj[i] !== S.OBJ.SPRING && !this.pieced(i) && f > 5.5) this.breakBuilding(i, a, f * 0.6, b, cause); if (hot && f > 5 && Math.random() < hot) this.ignite(i); });
      this.splash(x, z, reach * 0.4, power * 0.12, true); this.shaking = Math.max(this.shaking, Math.min(1.5, power * 0.07)); this.blasts.push({ x, z, t: 0.9, life: 0.9, size: reach * 0.55, kind: 'ring' });
    },

    // --- water and lava --------------------------------------------------------------------
    // Water is kept as height above the usual level, on every point. Pipes between neighbours carry it from high to low.
    startFlow() { if (this.flow) return this.flow; const c = N * N, f = this.flow = { w: new Float32Array(c), lava: new Float32Array(c), heat: new Float32Array(c), fx: new Float32Array(c), fz: new Float32Array(c), dam: new Float32Array(c), damAt: -9, force: 0, vx: new Float32Array(c), vz: new Float32Array(c), box: [256, 256, 0, 0], quiet: 0, at: (x, z) => { const i = Math.round(z) * N + Math.round(x); return f.w[i] > 0.02 ? { deep: f.w[i], x: f.vx[i], z: f.vz[i] } : null; } }; return f; },
    wake(x, z, r) { const b = this.startFlow().box; b[0] = Math.max(1, Math.min(b[0], Math.floor(x - r))); b[1] = Math.max(1, Math.min(b[1], Math.floor(z - r))); b[2] = Math.min(255, Math.max(b[2], Math.ceil(x + r))); b[3] = Math.min(255, Math.max(b[3], Math.ceil(z + r))); this.flow.quiet = 0; },
    // Push up a dome of sea water. It spreads as a wave by itself.
    splash(x, z, r, high, ring) { const w = this.world, s = w.index(clamp(Math.round(x), 0, 256), clamp(Math.round(z), 0, 256)); if (w.heights[s] > w.water - 0.4 || high < 0.15) return; this.wake(x, z, r + 2); this.area(x, z, r, (i, d) => { if (w.heights[i] < w.water) this.flow.w[i] = Math.min(9, this.flow.w[i] + high * Math.cos(d / r * 1.57) * (ring ? 0.7 : 1)); }); this.blasts.push({ x, z, t: 1.4, life: 1.4, size: r, kind: 'splash' }); },
    flowStep(dt) {
      const f = this.flow, W = this.world, H = W.heights, sea = W.water; for (const s of this.springs) { s.t -= dt; this.wake(s.x, s.z, s.r + 2); this.area(s.x, s.z, s.r, i => { if (f.w[i] < 1.8) f.w[i] += s.rate * dt * (1 - f.w[i] / 1.8); }); } this.springs = this.springs.filter(s => s.t > 0); if (!f) return;
      const { w, lava, heat, fx, fz, vx, vz, box } = f, [x0, z0, x1, z1] = box, k = dt * WATER_G, edge = i => Math.abs(w[i]) > 0.012 || lava[i] > 0.01; let any = false, a = 256, b = 256, c = 0, d = 0, moved = false;
      // Walls and houses hold the water back until it is high enough to run over them or strong enough to break them.
      const dam = f.dam; f.clock = (f.clock || 0) + dt; if (f.clock - f.damAt > 0.25) { f.damAt = f.clock; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) dam[z * N + x] = 0; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, o = this.obj[i]; if (this.wall[i] === 1) dam[i] = Math.max(dam[i], [1, 1, 1.4][this.grade[i]]); if (o === HOUSE || (o > S.OBJ.SPRING && o !== S.OBJ.HARBOUR && o < 14)) for (const j of [i, i + 1, i - 1, i + N, i - N]) if (H[j] > sea + 0.2) dam[j] = Math.max(dam[j], 2.4); } }
      const base = i => (H[i] + lava[i] > sea ? H[i] + lava[i] : sea) + dam[i];
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, e = base(i) + w[i]; let q = (fx[i] + (e - base(i + 1) - w[i + 1]) * k) * 0.992; fx[i] = q; q = (fz[i] + (e - base(i + N) - w[i + N]) * k) * 0.992; fz[i] = q; }
      // Nothing can give away more water than it has.
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, out = Math.max(0, fx[i]) + Math.max(0, fz[i]) + Math.max(0, -fx[i - 1]) + Math.max(0, -fz[i - N]); if (out <= 0) continue; const have = Math.max(0, w[i] + (H[i] < sea ? sea - H[i] : 0)), s = have / (out * dt); if (s < 1) { if (fx[i] > 0) fx[i] *= s; if (fz[i] > 0) fz[i] *= s; if (fx[i - 1] < 0) fx[i - 1] *= s; if (fz[i - N] < 0) fz[i - N] *= s; } }
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const i = z * N + x, inn = fx[i - 1] - fx[i] + fz[i - N] - fz[i]; if (inn || w[i]) { w[i] += inn * dt; const deep = Math.max(0.25, w[i] + (H[i] < sea ? sea - H[i] : 0)); vx[i] = clamp((fx[i - 1] + fx[i]) / 2 / deep, -9, 9); vz[i] = clamp((fz[i - N] + fz[i]) / 2 / deep, -9, 9); if (w[i] > 3) w[i] -= (w[i] - 3) * dt * (H[i] >= sea ? 1.6 : 0.5);                       // no mountains of water
          if (H[i] >= sea) { w[i] -= dt * 0.035 * (0.4 + w[i] * 0.3); if (w[i] < 0.012) w[i] = 0; } else { w[i] *= 1 - dt * 0.14; if (w[i] < 0.02 && w[i] > -0.02) w[i] *= 0.9; } if (x < 4 || z < 4 || x > 252 || z > 252) w[i] *= 0.8; }
        if (edge(i)) { any = true; if (x < a) a = x; if (z < b) b = z; if (x > c) c = x; if (z > d) d = z; }
      }
      // Lava creeps. It must be piled up before it moves, it burns what it touches, and it cools into new rock.
      if (f.hasLava) { f.hasLava = false; f.tick = (f.tick || 0) + 1; if (f.tick % 2) { for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (lava[i] < 0.02) continue; f.hasLava = true; for (const j of f.tick % 4 === 1 ? [i + 1, i + N, i - 1, i - N] : [i - N, i - 1, i + N, i + 1]) { const drop = H[i] + lava[i] - H[j] - lava[j], go = Math.min(lava[i] - 0.12, (drop - 0.1) * 0.24) * clamp(heat[i], 0.15, 1); if (go > 0.004) { if (lava[j] < 0.02) this.lavaTouch(j); heat[j] = (heat[j] * lava[j] + heat[i] * go) / (lava[j] + go); lava[i] -= go; lava[j] += go; } }
        const wet = H[i] < sea || w[i] > 0.05; heat[i] -= dt * 2 * (wet ? 0.9 : 0.03 + 0.03 / (lava[i] + 0.3)); if (wet && Math.random() < 0.05 && this.blasts.length < 60) this.blasts.push({ x, z, t: 1.6, life: 1.6, size: 1.4, kind: 'steam' }); if (heat[i] <= 0) { H[i] = Math.min(S.HIGH, H[i] + lava[i]); lava[i] = heat[i] = 0; W.paint[i] = 5; this.burn[i] = 0.55; moved = true; } } } else f.hasLava = true; }
      if (moved && !this.landDirty) this.landDirty = 1.6;
      if (any) { box[0] = Math.max(1, a - 2); box[1] = Math.max(1, b - 2); box[2] = Math.min(255, c + 2); box[3] = Math.min(255, d + 2); } f.quiet = any ? 0 : f.quiet + dt; if (f.quiet > 1 && !this.springs.length && !this.volcanoes.length) { this.flow = null; return; }
      f.beat = (f.beat || 0) + 1; if (f.beat % 3 === 0) this.floodHits(dt * 3); f.force *= 1 - dt * 1.5;
    },
    // Deep, fast water carries people off and tears down what is not strong enough.
    floodHits(dt) {
      const f = this.flow, w = this.world, [x0, z0, x1, z1] = f.box; for (const l of [this.people, this.animals]) for (const q of l) { if (q.fly || q.aboard || q.x < x0 || q.x > x1 || q.z < z0 || q.z > z1) continue; const i = Math.round(q.z) * N + Math.round(q.x); if (f.lava[i] > 0.08) { q.health -= dt * 90; q.cause = 'lava'; if (!q.fear) q.fear = { x: q.x + rnd(), z: q.z + rnd(), until: this.time + 3 }; continue; } const deep = f.w[i]; if (deep < 0.3 || (w.heights[i] < w.water && deep < 0.8)) continue; const pace = Math.hypot(f.vx[i], f.vz[i]), x = clamp(q.x + f.vx[i] * dt * 0.8, 2, 254), z = clamp(q.z + f.vz[i] * dt * 0.8, 2, 254); q.x = x; q.z = z; q.task = null; q.path = null; q.dazed = this.time + 0.4; if (pace > 1.5) { q.health -= dt * pace * 1.5; q.cause = 'a flood'; } if (q.memories && Math.random() < dt * 0.25) this.remember(q, 'The water carried me away. I was afraid.'); }
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, deep = f.w[i]; if (deep < 0.12 || w.heights[i] < w.water) continue; if (this.fires.size) this.fires.delete(i); const force = deep * Math.hypot(f.vx[i], f.vz[i]); f.force = Math.max(f.force, force); if (force < 0.5) continue; if (this.obj[i] === FARM) { this.stock[i] = 0; if (force > 1.9 && Math.random() < dt * 2) this.breakBuilding(i, f.vx[i], 1.5, f.vz[i], 'a flood'); } else if (this.obj[i] === 1 && Math.random() < dt) { this.obj[i] = 0; this.changed = true; } if (w.trees[i] && force > 4 && Math.random() < dt * 0.8) this.topple(i, f.vx[i], 1, f.vz[i]); }
      // Weight and speed of the water against each wall and house. What gives way is carried off with the stream.
      for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, o = this.obj[i], house = o === HOUSE || o === S.OBJ.WELL || o > S.OBJ.SPRING; if (!house && !this.wall[i]) continue; const r = house ? 2 : 1; let press = 0, at = i; if (!house) { for (const s of [1, N]) { const e = Math.abs(f.w[i + s] - f.w[i - s]) + Math.max(f.w[i + s] * Math.hypot(f.vx[i + s], f.vz[i + s]), f.w[i - s] * Math.hypot(f.vx[i - s], f.vz[i - s])) * 0.6; if (e > press) { press = e; at = f.w[i + s] > f.w[i - s] ? i + s : i - s; } } } else for (const j of [i + r, i - r, i + r * N, i - r * N, i]) if (j > 0 && j < N * N && f.w[j] > 0.15) { const e = f.w[j] * (0.7 + Math.hypot(f.vx[j], f.vz[j]) * 0.6); if (e > press) { press = e; at = j; } } if (!press) continue; const holds = house ? (this.grade[i] || o > S.OBJ.SPRING ? 4.2 : 1.5) : [1.3, 2.6, 4][this.grade[i]]; if (press > holds && Math.random() < dt * 5 * (press / holds - 0.8)) { const vx = f.vx[at], vz = f.vz[at]; house ? this.pieced(i) ? this.breakPieces(i, this.touched(i, i % N + (at % N - i % N) * 0.6, w.heights[i] + 0.3, Math.floor(i / N) + (Math.floor(at / N) - Math.floor(i / N)) * 0.6, 0.7), vx, 1.2, vz, 'a flood') || this.breakSome(i, 1, vx, 1.2, vz, 'a flood') : this.breakBuilding(i, vx, 1.2, vz, 'a flood') : this.breakWall(i, vx, vz, 1); f.damAt = -9; } }
    },
    lavaTouch(i) { const w = this.world; if (w.trees[i]) { w.trees[i] = 0; this.burn[i] = 1; this.changed = true; } if (this.obj[i] > 1 && this.obj[i] !== S.OBJ.SPRING) this.breakBuilding(i, 0, 2, 0, 'lava'); else if (this.obj[i]) { this.obj[i] = 0; this.changed = true; } if (this.wall[i]) this.breakWall(i, 0, 0, 1); this.road[i] = 0; for (const j of [i + 2, i - 2, i + 2 * N, i - 2 * N]) if (j > 0 && j < N * N && Math.random() < 0.35) this.ignite(j); },

    // --- the powers ---------------------------------------------------------------------------
    // The hill grows out of the ground first; then it throws glowing rocks and lava runs down its sides.
    addVolcano(x, z) { x = clamp(x, 16, 240); z = clamp(z, 16, 240); this.volcanoes.push({ x, z, age: 0, rise: 3.2, t: 15, grown: 0 }); this.wake(x, z, 6); this.scare(x, z, 45, 'The ground opened and a mountain of fire rose. I was afraid.'); this.log('A volcano broke out.'); },
    erupt(dt) {
      const w = this.world; for (const v of this.volcanoes) {
        v.age += dt; this.shaking = Math.max(this.shaking, v.age < v.rise ? 0.8 : 0.25);
        if (v.age < v.rise) { const part = dt / v.rise; this.area(v.x, v.z, 14, (i, d) => { const cone = 11.5 * Math.max(0, 1 - d / 14) ** 1.25 - 3.6 * Math.exp(-((d / 2.1) ** 2)); w.heights[i] = clamp(w.heights[i] + cone * part * (0.85 + S.hash(i, 3, 7) * 0.3), S.LOW, S.HIGH); if (d < 9 && Math.random() < part * 2.5) { if (w.trees[i]) this.topple(i, rnd(3), 5, rnd(3)); if (this.obj[i] > 1 && this.obj[i] !== S.OBJ.SPRING) this.breakBuilding(i, (i % N - v.x) * 0.6, 5, (Math.floor(i / N) - v.z) * 0.6, 'a volcano'); else this.obj[i] = 0; if (this.wall[i]) this.breakWall(i, rnd(3), rnd(3)); w.paint[i] = 5; w.river[i] = 0; this.road[i] = 0; } }); v.grown += dt; if (v.grown > 0.12) { v.grown = 0; this.landMoved = true; } if (Math.random() < dt * 5) { const a = Math.random() * 6.3; for (const q of this.near(v.x, v.z, 8)) this.fling(q, Math.cos(a) * 3, 5, Math.sin(a) * 3, 'a volcano'); } if (v.age + dt >= v.rise) this.landDirty = 0.01; continue; }
        v.t -= dt; const f = this.startFlow(); this.wake(v.x, v.z, 5); f.hasLava = true; this.area(v.x, v.z, 2, i => { f.lava[i] += dt * 0.8; f.heat[i] = 1; });
        if (Math.random() < dt * 5.5) { const a = Math.random() * 6.3, p = 4 + Math.random() * 8; this.throwBody('chunkLava', v.x, w.heightAt(v.x, v.z) + 1, v.z, Math.cos(a) * p, 11 + Math.random() * 9, Math.sin(a) * p, { size: 0.7 + Math.random() * 1.3, r: 0.25, light: 0.2, hot: true, tint: [1, 1, 1] }); }
        if (Math.random() < dt * 0.6) this.scare(v.x, v.z, 24, 'I ran from a volcano.');
      } this.volcanoes = this.volcanoes.filter(v => v.t > 0);
    },
    // A wave from the sea towards a place. Returns false when the sea is too far away.
    addWave(x, z) {
      const w = this.world; let sea = -1, d = 70; for (let i = 0; i < N * N; i++) if (this.openSea(i)) { const e = Math.hypot(i % N - x, Math.floor(i / N) - z); if (e < d) { d = e; sea = i; } } if (sea < 0) return false;
      let sx = sea % N, sz = Math.floor(sea / N), dx = sx - x, dz = sz - z, l = Math.hypot(dx, dz); if (l < 2) { dx = sx - 128; dz = sz - 128; l = Math.hypot(dx, dz) || 1; let b = -1; for (let a = 0; a < 16; a++) { const px = sx + Math.cos(a * 0.393) * 14, pz = sz + Math.sin(a * 0.393) * 14; if (px > 6 && pz > 6 && px < 250 && pz < 250) { const deep = w.water - w.heightAt(px, pz); if (deep > b) { b = deep; dx = px - sx; dz = pz - sz; l = 14; } } } } dx /= l; dz /= l;
      for (let k = 0; k < 14; k++) { const nx = sx + dx, nz = sz + dz; if (nx < 7 || nz < 7 || nx > 249 || nz > 249 || w.heightAt(nx, nz) > w.water - 0.5) break; sx = nx; sz = nz; }
      this.wake(sx, sz, 24); const f = this.flow; this.area(sx, sz, 23, i => { if (w.heights[i] > w.water) return; const a = i % N - sx, b = Math.floor(i / N) - sz, along = a * dx + b * dz, side = a * -dz + b * dx, h = 8.5 * Math.exp(-((along / 4.2) ** 2) - (side / 12) ** 2); if (f.w[i] > 3) return; f.w[i] += h; f.fx[i] -= dx * h * 9; f.fz[i] -= dz * h * 9; });
      this.scare(sx - dx * 22, sz - dz * 22, 30, 'I saw a wall of water coming. I was afraid.'); this.log('A great wave rose from the sea.'); return true;
    },
    addCloudburst(x, z, r) {
      // Tapping the same place again makes it rain longer, not deeper.
      const same = this.springs.find(s => Math.hypot(s.x - x, s.z - z) < Math.max(s.r, r * 0.7)); if (same) { same.t = 8; return; } if (this.springs.length > 5) this.springs.shift();
      this.springs.push({ x, z, r: Math.max(2, r * 0.7), t: 8, rate: 0.6 }); this.wake(x, z, r); this.rains.push({ x, z, radius: r, t: 9 }); this.log('A cloud burst.'); },
    dropBoulder(x, z) { const y = this.world.heightAt(x, z); this.throwBody('boulderRound', x, Math.max(y, this.world.water) + 15, z, rnd(0.6), 0, rnd(0.6), { size: 2.4, r: 1.15, heavy: true, light: 0.1, life: 26, tint: [1, 1, 1], spin: 1 }); this.log('A boulder fell from the sky.'); },
    addBomb(x, z) { const w = this.world; this.area(x, z, 4.2, (i, d) => { w.heights[i] = clamp(w.heights[i] - (1 - (d / 4.2) ** 2) * 1.5, S.LOW, S.HIGH); w.river[i] = 0; this.burn[i] = 1.1 * (1 - d / 5); }); for (let k = 0; k < 26; k++) { const a = Math.random() * 6.3, p = 3 + Math.random() * 7; this.throwBody('chunkRock', x + Math.cos(a), w.heightAt(x, z) + 0.6, z + Math.sin(a), Math.cos(a) * p, 5 + Math.random() * 9, Math.sin(a) * p, { size: 0.4 + Math.random() * 0.7, tint: [0.22, 0.17, 0.12], light: 0.4 }); } this.blast(x, z, 19, 13, { hot: 0.25 }); this.blasts.push({ x, z, t: 1.6, life: 1.6, size: 5 }); this.scare(x, z, 34, 'There was a terrible bang. I was afraid.'); this.landDirty = 0.01; this.log('Something exploded.'); },
    addGust(x, z, r) { for (const i of [...this.fires.keys()]) if (Math.hypot(i % N - x, Math.floor(i / N) - z) < r * 0.6) this.fires.delete(i); this.blast(x, z, 9, Math.max(5, r * 1.6), { soft: true, cause: 'a long fall' }); for (const f of this.fronts) if (flat(f, x, z) < f.r + r) { f.vx += Math.sign(f.x - x) * 2; f.vz += Math.sign(f.z - z) * 2; } this.log('A gust of wind blew.'); },
    addVortex(x, z) { this.vortices.push({ x, z, y: Math.max(this.world.heightAt(x, z), this.world.water) + 8, r: 17, t: 6.5 }); this.scare(x, z, 34, 'A hole opened in the sky. I was afraid.'); this.log('A black hole opened.'); },
    addFloat(x, z, r) { this.floats.push({ x, z, r: Math.max(4, r), t: 9 }); this.log('Things lost their weight.'); },
    // An earthquake runs outwards as a ring. The ground changes, houses fall and rocks come loose where it passes.
    addQuake(x, z, r) { this.quakes.push({ x, z, big: r * 2, at: 0, seed: Math.floor(this.time) + 1 }); this.scare(x, z, r * 2, 'The ground shook under my feet.'); this.shaking = 2.4; this.log('An earthquake struck.'); },
    quakeStep(dt) {
      const w = this.world; for (const q of this.quakes) {
        const from = q.at; q.at += dt * 15; this.shaking = Math.max(this.shaking, 1.2); if (Math.random() < dt * 12) { const a = Math.random() * 6.3; this.blasts.push({ x: clamp(q.x + Math.cos(a) * q.at, 1, 255), z: clamp(q.z + Math.sin(a) * q.at, 1, 255), t: 0.9, life: 0.9, size: 1.6, kind: 'dust' }); }
        this.area(q.x, q.z, Math.min(q.big, q.at), (i, d) => { if (d < from) return; const f = (1 - d / q.big) ** 1.2, x = i % N, z = Math.floor(i / N); w.heights[i] = clamp(w.heights[i] + (S.fractal(x / 5, z / 5, q.seed) - 0.5) * 2.6 * f, S.LOW, S.HIGH); if (this.wall[i] && Math.random() < f * 0.6) this.breakWall(i, rnd(2), rnd(2)); if (this.obj[i] > 1 && this.obj[i] !== S.OBJ.SPRING && Math.random() < f * (this.grade[i] ? 0.55 : 0.8)) this.breakSome(i, 1 + Math.floor(f * 11 * Math.random() * (this.grade[i] ? 0.8 : 1.2)), rnd(1.5), 1.5, rnd(1.5), 'an earthquake', true); if (w.trees[i] && Math.random() < f * 0.16) this.topple(i, rnd(1.5), 0.8, rnd(1.5)); if (w.heights[i] > w.water + 5 && w.slopeAt(x, z) > 0.8 && Math.random() < f * 0.07) this.throwBody('chunkRock', x, w.heights[i] + 0.8, z, rnd(2), 2.5, rnd(2), { size: 1 + Math.random() * 1.6, r: 0.4, tint: ROCK, light: 0.2, life: 16 }); });
        for (const l of [this.people, this.animals]) for (const p of l) { const d = flat(p, q.x, q.z); if (d >= from && d < q.at && d < q.big && !p.fly) this.fling(p, rnd(1.4), 2.6 + 3 * (1 - d / q.big), rnd(1.4), 'an earthquake'); }
        if (q.at >= q.big) this.landDirty = 0.01;
      } if (Math.random() < 0.3) this.landMoved = true; this.quakes = this.quakes.filter(q => q.at < q.big);
    },
  });
})();
