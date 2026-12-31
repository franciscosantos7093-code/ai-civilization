// Keeps your worlds in this browser (IndexedDB can hold many; if it is blocked, worlds last until you close the page).
(() => {
  const S = Sandbox, memory = new Map(); let db = null;
  const OLD = '~old', KEEP = 5 * 60000, saved = new Map();                             // a second copy of each world, never more than one
  // Every order is closed at once (commit), so the browser can finish it even when the page is being left. Without this, Safari keeps the worlds locked and the next page waits for ever.
  const order = (mode, act) => { const t = db.transaction('worlds', mode), r = act(t.objectStore('worlds')); if (t.commit) try { t.commit(); } catch { /* it closes by itself */ } return [t, r]; };
  const ask = (mode, act) => new Promise((ok, no) => { const [t, r] = order(mode, act); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); if (mode === 'readonly') setTimeout(() => no(new Error('slow')), 15000); });
  S.Store = {
    async open() {
      try {
        db = await new Promise((ok, no) => { const r = indexedDB.open('ai-civ', 1); r.onupgradeneeded = () => r.result.createObjectStore('worlds', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error); setTimeout(() => no(new Error('slow')), 4000); });
      } catch { db = null; }
      return !!db;
    },
    // Reads one world at a time and keeps only what the list shows, so many big worlds do not fill the memory of a phone.
    async list() {
      const light = ({ land, life, ...about }) => about, all = [];
      if (db) for (const id of await ask('readonly', s => s.getAllKeys())) { if (String(id).endsWith(OLD)) continue; const w = await ask('readonly', s => s.get(id)); if (w) all.push(light(w)); } else for (const w of memory.values()) if (!String(w.id).endsWith(OLD)) all.push(light(w));
      return all.sort((a, b) => b.updated - a.updated);
    },
    // Is this a whole world? Says what is wrong, or nothing when it is fine.
    fault(d, cells) {
      if (!d || !d.land || !d.life) return 'it is empty'; const L = d.land, s = d.life, list = a => Array.isArray(a), number = Number.isFinite;
      for (const k of ['heights', 'paint', 'trees', 'river']) if (!L[k] || L[k].length !== cells) return `the land (${k}) is not complete`;
      for (let i = 0; i < cells; i += 7) if (!number(L.heights[i])) return 'the land has holes'; if (!number(L.water)) return 'the sea level is missing';
      if (!s.obj || s.obj.length !== cells) return 'the buildings are not complete'; if (!list(s.people) || !list(s.villages) || !list(s.events)) return 'the people are missing'; for (const k of ['animals', 'graves', 'chronicle', 'fronts']) if (s[k] !== undefined && s[k] !== null && !list(s[k])) return `the list of ${k} is damaged`;
      if (!number(s.time) || !number(s.nextId)) return 'the clock is damaged'; if (s.villages.some(v => !v || !number(v.x) || !number(v.z))) return 'a village is damaged'; if (s.people.some(p => !p || typeof p.name !== 'string' || !list(p.memories) || !s.villages[p.village])) return 'a person is damaged'; return '';
    },
    async backup(id) { return this.get(id + OLD); },
    async get(id) { return db ? ask('readonly', s => s.get(id)) : memory.get(id); },
    // Every few minutes the version before this one is kept as a second copy, if it was whole.
    async put(world) {
      const due = Date.now() - (saved.get(world.id) || 0) > KEEP, before = due ? await this.get(world.id).catch(() => null) : null;
      if (before && !this.fault(before, before.land && before.land.heights ? before.land.heights.length : 0)) { const copy = { ...before, id: world.id + OLD }; try { if (db) await ask('readwrite', s => s.put(copy)); else memory.set(copy.id, copy); saved.set(world.id, Date.now()); } catch { /* no room for a second copy: the world itself matters more */ } }
      if (db) await ask('readwrite', s => s.put(world)); else memory.set(world.id, world);
    },
    // The page is being left: hand the world over in one go and let go of the store. (It is opened again if the page comes back.)
    leave(world) { if (!db) return; try { order('readwrite', s => s.put(world)); } catch { /* the last save stands */ } db.close(); db = null; },
    async remove(id) { for (const k of [id, id + OLD]) if (db) await ask('readwrite', s => s.delete(k)); else memory.delete(k); saved.delete(id); },

    // Worlds made before there was a list: one big map, or the first small one.
    oldWorld(world, sim) {
      try {
        const d = JSON.parse(localStorage.getItem('ai-civ-world-v3'));
        if (d && d.h.length === world.heights.length) { world.restore({ heights: d.h, paint: d.p, trees: d.t, river: d.r, water: d.w }); sim.load(d.sim); return true; }
      } catch { /* look for an even older one */ }
      try {
        const d = JSON.parse(localStorage.getItem('ai-civ-world-v2')), OLD = 129, SHIFT = 64, n = world.n;
        if (!d || d.h.length !== OLD * OLD) return false;
        const move = i => ((i / OLD | 0) + SHIFT) * n + i % OLD + SHIFT, wide = list => { const out = new Array(n * n).fill(0); list.forEach((v, i) => { out[move(i)] = v; }); return out; };
        world.restore({ heights: world.heights, paint: wide(d.p), trees: wide(d.t), river: new Uint8Array(n * n), water: d.w });
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
          const a = S.clamp(x - SHIFT, 0, OLD - 1), b = S.clamp(z - SHIFT, 0, OLD - 1), away = Math.hypot(x - SHIFT - a, z - SHIFT - b);
          world.heights[z * n + x] = S.mix(d.h[b * OLD + a], -9, S.smooth(0, 24, away));
        }
        const s = d.sim;
        sim.load({ ...s, obj: wide(s.obj), stock: wide(s.stock), villages: s.villages.map(v => ({ ...v, x: v.x + SHIFT, z: v.z + SHIFT })), people: s.people.map(p => ({ ...p, x: p.x + SHIFT, z: p.z + SHIFT, home: p.home === null ? null : move(p.home) })) });
        return true;
      } catch { return false; }
    },
  };
})();
