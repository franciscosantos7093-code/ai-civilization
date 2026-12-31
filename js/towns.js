// How a town takes shape: quarters with a character of their own, families who live near each other, planned and grown streets,
// elections, golden ages and decline, and what nature does with places that people left.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, n = 257, R = Math.random, far = (i, x, z) => Math.hypot(i % n - x, Math.floor(i / n) - z);
  const QUARTER = [['harbour', 'Harbour Quarter', 'harbour'], ['castle', 'Castle Hill', 'castle'], ['market', 'Market Quarter', 'market'], ['smithy', 'Smiths’ Quarter', 'work'], ['sawmill', 'Timber Yard', 'work'], ['mine', 'Miners’ Row', 'work'], ['workshop', 'Works Quarter', 'work'], ['school', 'Scholars’ Quarter', 'study'], ['library', 'Scholars’ Quarter', 'study'], ['shrine', 'Shrine Quarter', 'quiet'], ['tavern', 'Tavern Lane', 'market'], ['mill', 'Mill End', 'farm'], ['granary', 'Mill End', 'farm'], ['yard', 'Guards’ Quarter', 'castle'], ['tower', 'Guards’ Quarter', 'castle']];
  const LIKES = { scholar: 'study', healer: 'quiet', merchant: 'market', miner: 'work', builder: 'work', weaver: 'market', woodcutter: 'work', soldier: 'castle', farmer: 'farm', hunter: 'farm' };
  // Which way a village leans on each law, by its values.
  const LEAN = { ration: { share: 0.2 }, forest: { wild: 0.45 }, game: { wild: 0.35 }, militia: { war: 0.5 }, closed: { open: -0.55, war: 0.1 }, trade: { open: 0.3, share: -0.15 }, school: { old: -0.3, share: 0.15 }, healers: { share: 0.4 }, judges: { old: 0.15 }, equal: { open: 0.45 } };
  for (const id in LEAN) { const want = S.LAWS[id].want; S.LAWS[id].want = (s, v, c) => { const w = want(s, v, c), u = v.culture; let by = 0; if (u) for (const q in LEAN[id]) by += u[q] * LEAN[id][q]; return [w[0] > 0 || by > 0.1 ? w[0] + by : w[0], by > 0.12 && by > w[0] ? 'it is what most people here believe in' : w[1]]; }; }

  Object.assign(S.Sim.prototype, {
    quarters(k, here) {
      const v = this.villages[k], s = this.survey(k); if (s.homes < 6) { v.quarters = []; return; } const spots = [{ name: 'Old Town', kind: 'old', x: v.x, z: v.z }];
      for (const [id, name, kind] of QUARTER) { const i = s.posts[id]; if (i === undefined || spots.length >= 6) continue; const x = i % n, z = Math.floor(i / n); if (spots.some(q => q.name === name || Math.hypot(q.x - x, q.z - z) < 6.5)) continue; spots.push({ name, kind, x, z }); }
      for (const q of spots) q.homes = q.folk = q.coins = 0; const at = new Map(); for (const h of s.list) { let best = spots[0], d = 1e9; for (const q of spots) { const e = far(h, q.x, q.z) + (q.kind === 'old' ? 2 : 0); if (e < d) { d = e; best = q; } } best.homes++; best.sx = (best.sx || 0) + h % n; best.sz = (best.sz || 0) + Math.floor(h / n); at.set(h, best); }
      for (const p of this.people) if (p.village === k && p.home !== null) { const q = at.get(p.home); if (q) { q.folk++; q.coins += p.coins; } } v.quarters = spots.filter(q => q.homes > 1 || q.kind === 'old').map(q => ({ name: q.name, kind: q.kind, x: q.homes ? Math.round((q.x + q.sx / q.homes) / 2) : q.x, z: q.homes ? Math.round((q.z + q.sz / q.homes) / 2) : q.z, homes: q.homes, folk: q.folk, wealth: q.folk ? q.coins / q.folk : 0 })); void here;
    },
    // Which free home suits somebody: near family, near work, and the better the more they can pay.
    homeFor(p, list, full) {
      const v = this.villages[p.village], kin = [...p.parents, ...(p.kids || [])].map(id => this.byId(id)).filter(o => o && o.village === p.village && o.home !== null).slice(0, 3), mine = (v.quarters || []).find(q => q.kind === LIKES[p.trade]); let best, top = -1e9;
      for (const h of list) { if ((full.get(h) || 0) >= S.ROOM[this.grade[h]]) continue; let s = this.grade[h] * clamp(p.coins / 8, 0, 2) - far(h, v.x, v.z) * 0.02 + S.hash(h, p.id, 3) * 0.3; for (const o of kin) s -= far(h, o.home % n, Math.floor(o.home / n)) * 0.06; if (mine) s -= far(h, mine.x, mine.z) * 0.05; if (s > top) { top = s; best = h; } } return best;
    },
    // Once in a while a family moves to a better street, or a grown child leaves a crowded house.
    moveHouse(k) {
      const v = this.villages[k], s = this.survey(k); if (s.list.length < 5) return; const full = new Map(), folk = this.people.filter(p => p.village === k && p.home !== null); for (const p of folk) full.set(p.home, (full.get(p.home) || 0) + 1);
      const p = folk.filter(q => q.age >= 18 && !q.order).sort(() => R() - 0.5).find(q => q.coins > 10 || (full.get(q.home) > S.ROOM[this.grade[q.home]])); if (!p) return; const house = [p, ...folk.filter(q => q.id === p.partner || (q.age < 16 && q.parents.includes(p.id)))], free = s.list.filter(h => h !== p.home && (full.get(h) || 0) + house.length <= S.ROOM[this.grade[h]] && this.grade[h] >= this.grade[p.home]), to = this.homeFor(p, free, full); if (to === undefined || (this.grade[to] === this.grade[p.home] && full.get(p.home) <= S.ROOM[this.grade[p.home]])) return;
      for (const q of house) q.home = to; const q = (v.quarters || []).slice().sort((a, b) => far(to, a.x, a.z) - far(to, b.x, b.z))[0]; if (this.grade[to] > 0) this.remember(p, `We moved to a better home${q ? ` in ${q.name}` : ''}.`);
    },
    // A new house: young families build near their parents, craftsmen near their work. Practical peoples lay out straight streets.
    planned(v) { return this.has(v, 'masonry') && (v.race === 'Dwarf' || (v.culture ? v.culture.old < -0.05 && v.culture.wild < 0.12 : false)) && v.race !== 'Elf'; },
    onGrid(v, i) { const a = Math.abs(i % n - v.x), b = Math.abs(Math.floor(i / n) - v.z); return a % 5 === 2 && b % 5 === 2; },

    // --- elections ---
    elect(k, folk, boss) {
      const v = this.villages[k]; if (v.gov !== 'council' || this.time < (v.voteAt ??= this.time + DAY * 6) || this.busy(k)) return; v.voteAt = this.time + DAY * 9; const grown = folk.filter(p => p.age >= 16 && p.opin), list = [boss, ...grown.filter(p => p !== boss && p.age >= 20 && !p.order).sort((a, b) => this.leaderScore(v, b) + (b.dream && b.dream.id === 'lead' ? 30 : 0) - this.leaderScore(v, a) - (a.dream && a.dream.id === 'lead' ? 30 : 0)).slice(0, 2)]; if (list.length < 2 || grown.length < 7) return;
      const votes = new Map(list.map(c => [c, 0])); for (const p of grown) { let pick = null, top = -1e9; for (const c of list) { const s = (c === p ? 60 : 0) + this.agrees(p, c.opin) * 40 + (p.bonds[c.id] || 0) * 0.4 + this.regard(p, c.id) * 0.4 + c.traits.kind * 6 + (c === boss ? ((v.order ?? 60) - 62) * 0.35 : 0) + R() * 10; if (s > top) { top = s; pick = c; } } votes.set(pick, votes.get(pick) + 1); }
      const [win, second] = [...votes].sort((a, b) => b[1] - a[1]), w = win[0]; this.say(`${v.name} voted: ${w.name} ${w === boss ? 'stays' : 'is the new'} ${this.leaderTitle(w).toLowerCase()}, with ${win[1]} of ${grown.length} votes.`); v.votes = { day: this.day, list: [...votes].map(([c, q]) => [c.name, q]) }; v.order = clamp((v.order ?? 60) + win[1] / grown.length * 10, 0, 100);
      if (w !== boss) { v.chief = w.id; this.remember(w, `The people of ${v.name} chose me as ${this.leaderTitle(w).toLowerCase()}.`); this.remember(boss, `The people of ${v.name} no longer wanted me to lead.`); if (boss.traits.calm < 0.2) this.setRival(boss, w, 'chief'); } else if (second && second[0].traits.calm < 0) this.setRival(second[0], w, 'chief');
    },
    // --- rise and fall ---
    fortunes(k, here) {
      const v = this.villages[k]; v.peak = Math.max(v.peak || 0, here); const past = v.past ||= []; if (!past.length || this.time - past[past.length - 1][0] > DAY * 2) { past.push([this.time, here]); if (past.length > 12) past.shift(); } const then = (past.find(p => this.time - p[0] < DAY * 12) || past[0])[1], bright = v.rank >= 2 && (v.order ?? 60) > 78 && v.mood > 64 && v.food > here * 2 && !v.crisis && !this.busy(k), was = v.era;
      v.bright = bright ? Math.min(16, (v.bright || 0) + 1) : Math.max(0, (v.bright || 0) - 2); const era = v.bright >= (was === 'golden' ? 3 : 9) ? 'golden' : here < v.peak * 0.6 && here < then ? 'falling' : here > then * 1.15 ? 'rising' : 'steady';
      if (era !== was) { v.era = era; v.eraAt = this.day; if (era === 'golden' && !(this.time < v.goldAt)) { v.goldAt = this.time + DAY * 25; this.say(`A golden age has begun in ${v.name}. Its people are well fed, free and full of ideas.`); this.tellLore(k, `${v.name} had its golden age`); } else if (was === 'golden') this.log(`The golden age of ${v.name} is over.`); else if (era === 'falling' && v.peak > 14) this.say(`${v.name} is in decline: ${here} people live where there were ${v.peak}.`); }
      if (era === 'golden' && v.goal) this.addIdea(k, v.goal, 1.5, null);
      // Too many empty homes: the outermost one is taken down and its wood used again.
      const s = this.survey(k); if (s.room > here + 14 && s.homes > 4 && R() < 0.35) { const lived = new Set(this.people.map(p => p.home)), h = s.list.filter(i => !lived.has(i)).sort((a, b) => far(b, v.x, v.z) - far(a, v.x, v.z))[0]; if (h !== undefined) { this.obj[h] = 0; this.broken[h] = 0; v.wood += 4; this.surveys.delete(k); this.changed = true; } }
    },
    // Where nobody lives, roofs fall in, walls crack, and trees come back.
    ruins(dt) {
      if (this.time < (this.ruinAt || 0)) return; this.ruinAt = this.time + 9; void dt;
      this.villages.forEach((v, k) => {
        if (this.crowd(k) || v.joined || this.armies.some(a => a.to === k)) return; if (!v.fell) { v.fell = this.day; if ((v.peak || 0) > 5 && this.time > DAY) this.say(`${v.name} has fallen silent. ${v.peak} people lived there once.`); }
        const list = []; this.area(v.x, v.z, 26 + (v.wide || 0), i => { if (this.owner[i] === k + 1 && this.obj[i] > S.OBJ.BUSH && this.obj[i] !== S.OBJ.SPRING) list.push(i); else if (this.road[i] && R() < 0.02) this.road[i] = 0; else if (this.wall[i] && R() < 0.004) this.wall[i] = 0; }); if (!list.length) return;
        for (let q = 0; q < 2; q++) { const i = list[Math.floor(R() * list.length)]; if (!this.obj[i]) continue; if (!this.pieced(i)) { this.obj[i] = 0; this.stock[i] = 0; continue; } const roof = this.broken[i] >>> 9 !== 511, c = roof ? 9 + Math.floor(R() * 9) : Math.floor(R() * 9); this.broken[i] |= 1 << c; if (this.broken[i] === 0x3ffff) { this.obj[i] = 0; this.broken[i] = 0; this.owner[i] = 0; if (this.freeLand(i) || !this.world.trees[i]) this.sow(i); } this.changed = true; }
      });
    },
  });

  const P = S.Sim.prototype, rule = P.rule, plot = P.plotFor, slow = P.slowTick, assign = P.assignTrades;
  P.rule = function (k, here, boss) { rule.call(this, k, here, boss); const folk = this.people.filter(p => p.village === k); if (!folk.length) return; this.quarters(k, here); this.moveHouse(k); this.elect(k, folk, boss); this.fortunes(k, here); };
  P.slowTick = function (dt) { slow.call(this, dt); this.ruins(dt); };
  P.plotFor = function (p, what) {
    const i = plot.call(this, p, what); if (what !== 'house' || i < 0) return i; const v = this.villages[p.village], plan = this.plots.get(p.village + 'house'); if (!plan) return i;
    const kin = p.parents.map(id => this.byId(id)).filter(o => o && o.village === p.village && o.home !== null), work = (v.quarters || []).find(q => q.kind === LIKES[p.trade]), grid = this.planned(v), taken = this.sitesInUse(p); let best = i, top = -1e9;
    plan.list.forEach((c, q) => { if (!this.buildable(c) || taken.some(t => far(t, c % n, Math.floor(c / n)) < 3.8)) return; let s = -q * 0.12; for (const o of kin) s -= far(c, o.home % n, Math.floor(o.home / n)) * 0.12; if (work) s -= far(c, work.x, work.z) * 0.06; if (grid && this.onGrid(v, c)) s += 3; if (s > top) { top = s; best = c; } }); return best;
  };
  void assign;
})();
