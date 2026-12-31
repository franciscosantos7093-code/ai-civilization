// How villages think ahead. Four parts:
//  1. The chief imagines the next ten days for many different plans and picks the best one.
//  2. The people share out the work: whoever starts a job looks at what is needed and who is already doing it.
//  3. Everyone learns: a village measures what each job really brings, and a person returns to what goes well for them.
//  4. War, friendship and union are weighed: how strong is the other side, who threatens us, what would we gain?
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  // Kinds of work, and the jobs that belong to them.
  const GROUP = { gather: 'food', tend: 'food', fish: 'food', hunt: 'food', farm: 'food', chop: 'wood', saw: 'wood', plant: 'wood', mine: 'gold', weave: 'gold', trade: 'gold', forge: 'gold', serve: 'gold', study: 'study', house: 'build', civic: 'build', improve: 'build', well: 'build', wall: 'build', train: 'guard' };
  const KINDS = ['food', 'wood', 'gold', 'study', 'build', 'guard'];
  S.PLANS = { food: 'filling the stores', wood: 'bringing in wood', gold: 'earning gold', study: 'new discoveries', build: 'building', guard: 'being ready to fight' };
  const START = { balanced: [3, 2, 1.5, 2, 2, 1], food: [6, 1.5, 1, 1, 1.5, 0.6], build: [2, 3.5, 1, 1, 4, 0.5], study: [2.5, 1.2, 1.5, 5, 1.2, 0.5], gold: [2.5, 1.5, 4, 1.5, 1.5, 0.6], guard: [2.5, 1.5, 1.2, 0.8, 2, 4] };
  const even = a => { const t = a.reduce((x, y) => x + y, 0); return a.map(x => x / t); };
  // What one person brings in per second of work, before the village has learned better.
  const GUESS = { food: 0.45, wood: 0.6, gold: 0.28, study: 0.14, build: 0.1, guard: 0.1 };

  Object.assign(S.Sim.prototype, {
    // --- 1. planning -----------------------------------------------------------------
    // Imagine ten days with this way of sharing the work. Returns how good things would be then.
    imagine(now, share, r, care) {
      let { P, A, F, W, G, R, I, D } = now, hungry = 0; const labour = 15;
      for (let day = 0; day < 10; day++) {
        const h = A * labour; F += h * share[0] * r.food * now.summer + now.fields; W += h * share[1] * r.wood; G += h * share[2] * r.gold - now.cost; I += h * share[3] * r.study * now.learn; D += h * share[5] * r.guard;
        const work = h * share[4] / 9, homes = Math.min(work, W / 10); W -= homes * 10; R += homes * 3 * (R < P + 6 ? 1 : 0.15); D += homes * 0.4;
        F -= P * 0.95; if (F < 0) { hungry -= F; P *= 1 - Math.min(0.12, -F / P * 0.2); F = 0; } else if (F > P && R > P - 1) P += P * 0.05 * Math.min(1, F / (P * 3)); A = P * now.adults;
      }
      return (P - now.P) * 5 * care.people + Math.sqrt(Math.max(0, I)) * 1.6 * care.ideas + Math.min(R, P + 4) * 0.8 + Math.sqrt(Math.max(0, Math.min(G, 160))) * 0.9 * care.gold + Math.sqrt(Math.min(W, 120)) * 0.6 + Math.min(F, P * now.store) * 0.35 + Math.sqrt(Math.max(0, D)) * (0.25 + now.threat * 4) * care.guard - hungry * 0.7;
    },
    rethink(k, here, boss) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k), grown = folk.filter(p => p.age >= 14 && !p.order).length || 1, s = this.survey(k), r = {}; for (const g of KINDS) r[g] = (v.rates && v.rates[g]) || GUESS[g];
      const foe = this.menace(k), cold = this.clime && this.clime.seasons ? [1, 1.1, 0.85, 0.5][this.season] : 1, now = { P: here, A: grown, adults: grown / here, F: v.food, W: v.wood, G: v.gold, R: s.room, I: 0, D: 0, fields: s.farms * 0.8 * cold, summer: cold, store: this.wantFood(v, here) / here, cost: Object.keys(s.civic).length * 0.8, learn: v.goal ? 3 : 1, threat: (foe ? foe.odds : 0) + (this.busy(k) ? 0.7 : 0) };
      const T = boss.traits || {}, care = { people: 1 + (v.focus === 'Growth' ? 0.4 : 0) + (T.kind || 0) * 0.2, ideas: 1 + (v.focus === 'Knowledge' ? 0.6 : 0) + (T.curious || 0) * 0.3, gold: 1 + (v.focus === 'Economy' ? 0.7 : 0), guard: 1 + (v.focus === 'Strength' ? 0.7 : 0) + (T.brave || 0) * 0.2 };
      let best = null, top = -1e9; const look = share => { const q = this.imagine(now, share, r, care); if (q > top) { top = q; best = share; } };
      for (const id in START) look(even(START[id])); if (v.plan && v.plan.share) look(v.plan.share);
      for (let t = 0; t < 70; t++) { const b = best.map(x => Math.max(0.02, x + (Math.random() - 0.5) * 0.24 * (1 - t / 90))); look(even(b)); }        // small changes to the best plan so far, kept when they help
      const usual = even(START.balanced), lead = KINDS.map((g, i) => [g, best[i] - usual[i] * 0.8]).sort((a, b) => b[1] - a[1])[0][0];
      const why = { food: v.food < this.wantFood(v, here) * 0.7 ? 'the stores are too empty' : 'more food lets the village grow', wood: 'wood is needed before anything can be built', gold: 'gold pays for the buildings', study: v.goal ? `${S.TECHS[v.goal].name.toLowerCase()} would change their lives` : 'knowledge lasts', build: s.room < here + 2 ? 'families need homes' : 'the town should grow', guard: foe ? `${this.villages[foe.j].name} could attack` : 'strength keeps the peace' }[lead];
      v.plan = { share: best.map(x => Math.round(x * 1000) / 1000), lead, why, at: this.time };
    },

    // --- 2. sharing the work -----------------------------------------------------------
    crewsOf(k) {
      const old = (this.crews ||= new Map()).get(k); if (old && this.time - old.at < 1 && this.time >= old.at) return old; const c = { at: this.time, free: 0, raising: false }; for (const g of KINDS) c[g] = 0;
      for (const p of this.people) if (p.village === k && p.age >= 14 && !p.order) { const g = p.task && GROUP[p.task.what]; if (p.task && p.task.what === 'civic') c.raising = true; if (g) c[g]++; if (g || !p.task || ['talk', 'explore'].includes(p.task.what)) c.free++; } this.crews.set(k, c); return c;
    },
    // Looks over the choices one more time before a person decides.
    reason(p, options) {
      const v = this.villages[p.village], plan = v.plan && v.plan.share, c = plan && p.age >= 14 ? this.crewsOf(p.village) : null, late = this.hour > 15.5 || this.hour < 5, food = v.food >= 2 || p.food >= 1;
      for (const o of options) {
        const what = o[0], g = GROUP[what];
        // Look ahead: eat and drink before it hurts, and do not start a long walk in the evening.
        if (what === 'drink' && p.thirst > 45) o[1] += (p.thirst - 45) * 0.007; else if (what === 'eat' && p.hunger > 42 && food) o[1] += (p.hunger - 42) * 0.0085; if (o[1] <= 0) continue;
        if (late && (what === 'trade' || what === 'visit' || what === 'hunt' || what === 'raid')) o[1] *= 0.25; if ((p.thirst > 60 || p.hunger > 65) && (what === 'trade' || what === 'visit' || what === 'raid')) o[1] *= 0.2;
        if (what === 'talk' && p.age >= 18) { const wants = this.wantsChild(p); o[1] *= wants ? 1.7 : p.partner || p.age > 45 ? 0.55 : 0.95; if (wants) o[2] = 'we want a child'; }
        if (what === 'raid') { const t = this.targetFor(p); if (t && this.guardOf(t.k) > this.might(p) * 0.9) o[1] *= 0.08; }
        if (p.avoid && p.avoid[what] > this.time && !g && what !== 'drink' && what !== 'eat' && what !== 'sleep' && what !== 'care') o[1] *= 0.1; if (!c || !g) continue; const want = plan[KINDS.indexOf(g)] * Math.max(1, c.free), lack = want - c[g]; o[1] *= clamp(1 + lack / Math.max(1.2, want) * 0.9, 0.22, 1.9); if (lack > 0.5) o[1] += Math.min(0.3, 0.07 * lack);
        // Go back to what works, and leave alone for a while what just failed.
        const know = p.lesson && p.lesson[what]; if (know) o[1] *= clamp(know, 0.65, 1.45); if (p.avoid && p.avoid[what] > this.time) o[1] *= 0.15;
      }
    },
    wantsChild(p) { if (!p.partner || p.age > S.RACES[p.race].life * 0.7) return false; const o = this.byId(p.partner); if (!o || o.order || p.order) return false; const m = p.female ? p : o, v = this.villages[m.village]; return this.time > m.nextChild && (m.kids || []).length < this.familyWish(m) && v.food >= 6 && (m.home !== null || (m === p ? o : p).home !== null) && m.hunger < 70 && m.age < S.RACES[m.race].life * 0.7; },
    byId(id) { if (!this.idMap || this.idMap.at !== this.time) { this.idMap = new Map(this.people.map(p => [p.id, p])); this.idMap.at = this.time; } return this.idMap.get(id); },

    // --- 3. learning --------------------------------------------------------------------
    // What did this job bring, and how long did it take? before: the stores when the job was done but not yet counted.
    learnFrom(p, t, before) {
      const v = this.villages[p.village], g = GROUP[t.what]; if (!g || !t.since) return; const spent = Math.max(2, this.time - t.since), got = { food: v.food - before.food, wood: v.wood - before.wood + (t.what === 'plant' ? 3 : 0), gold: v.gold - before.gold, study: v.knowledge - before.knowledge }[g];
      if (got === undefined || t.what === 'serve' || t.what === 'tend' || t.what === 'weave') return; const rate = Math.max(0, got) / spent, r = v.rates ||= {}; r[g] = r[g] === undefined ? (GUESS[g] + rate) / 2 : r[g] + (rate - r[g]) * 0.04; r[g] = Math.max(GUESS[g] * 0.25, r[g]);
      const l = p.lesson ||= {}; l[t.what] = (l[t.what] || 1) + (clamp(rate / r[g], 0, 2.2) - (l[t.what] || 1)) * 0.2;
    },

    // --- 4. neighbours --------------------------------------------------------------------
    guardOf(k) { const c = (this.guards ||= new Map()).get(k); if (c && this.time - c.at < 5 && this.time >= c.at) return c.sum; const sum = this.people.filter(q => q.village === k && q.age >= 14 && q.health > 40 && !q.order).map(q => this.might(q)).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0) * 0.85 * (1 + this.fortHolds(k) * 0.25); this.guards.set(k, { at: this.time, sum }); return sum; },
    // The chance, 0 to 1, that the fighters of a would win against b and its walls.
    odds(a, b) {
      const band = this.fighters(a).map(p => this.might(p)).sort((x, y) => y - x), sent = band.slice(0, Math.max(3, Math.ceil(band.length * 0.6))).reduce((x, y) => x + y, 0) * (1 + Math.max(0, sentBonus(band.length)));
      const o = this.villages[b], home = this.people.filter(p => p.village === b && p.age >= 16 && p.health > 40 && p.age < S.RACES[p.race].life).reduce((t, p) => t + this.might(p), 0) * 0.85, helpers = this.villages.reduce((t, w, j) => t + (j !== a && j !== b && this.pact(b, j) === 'alliance' && this.crowd(j) ? 1 : 0), 0);
      const hold = home * (1 + this.fortHolds(b) * 0.4) * (1 + (this.survey(b).civic.tower || 0) * 0.2) * (1 + helpers * 0.15) * (1 + Math.min(0.3, near(this.villages[a], o) * 0.002)); return sent ** 1.6 / (sent ** 1.6 + hold ** 1.6 + 0.01);
    },
    // Who could really hurt us? A neighbour that dislikes us and would win.
    menace(k) { let top = null; this.villages.forEach((o, j) => { if (j === k || !this.crowd(j) || near(o, this.villages[k]) > 150) return; const r = this.relation(k, j); if (r > -12 && !this.atWar(k, j)) return; const odds = this.odds(j, k); if (odds > 0.35 && (!top || odds > top.odds)) top = { j, odds }; }); return top; },
    // Before going to war: can we win, and is it worth it?
    warMakesSense(k, j, bold) { const v = this.villages[k], o = this.villages[j], here = this.crowd(k); return this.odds(k, j) > 0.56 - bold * 0.03 && v.food > here * 2 && !this.menace(k) && (o.food + o.gold > here * 1.5 || this.relation(k, j) < -55); },

    // Neighbours who live close and like each other become one. The larger place keeps its name and leads.
    couldUnite(a, b) { const v = this.villages[a], o = this.villages[b], far = near(v, o); if (far > 38 || !this.crowd(a) || !this.crowd(b) || this.busy(a) || this.busy(b) || this.time < DAY * 3 || this.landAt(v.x, v.z) !== this.landAt(o.x, o.z)) return false; if (this.armies.some(r => [r.from, r.to].includes(a) || [r.from, r.to].includes(b))) return false; const r = this.relation(a, b); return v.race === o.race ? r >= 28 : r >= 55 && this.pact(a, b) === 'alliance'; },
    unite(a, b, why) {
      if (this.crowd(b) > this.crowd(a)) [a, b] = [b, a]; const v = this.villages[a], o = this.villages[b], far = near(v, o), was = o.name, boss = this.chief(b);
      this.say(`${v.name} and ${was} united into one kingdom${why ? `: ${why}` : ''}. It is called ${v.name}.`); this.tell(a, `${was} and ${v.name} are one now.`); this.tell(b, `${was} and ${v.name} are one now.`);
      for (const p of this.people) if (p.village === b) { p.village = a; if (p.task && !p.aboard) p.task = null; } for (let i = 0; i < this.owner.length; i++) if (this.owner[i] === b + 1) this.owner[i] = a + 1;
      for (const g of ['food', 'wood', 'gold']) { v[g] += o[g]; o[g] = 0; } v.knowledge = Math.max(v.knowledge, o.knowledge); v.tech = [...new Set([...v.tech, ...o.tech])]; for (const id of v.tech) delete v.ideas[id]; if (this.has(v, v.goal)) v.goal = null; v.order = Math.min(100, (v.order ?? 60) + 8); v.firms = [...(v.firms || []), ...(o.firms || [])]; o.firms = [];
      this.villages.forEach((w, j) => { if (j === a || j === b) return; const mix = this.relation(a, j) * 0.65 + this.relation(b, j) * 0.35; v.rel[j] = w.rel[a] = mix; if (this.pact(a, j) === 'none' && ['trade', 'alliance'].includes(this.pact(b, j))) this.pacts[this.key(a, j)] = { ...this.pacts[this.key(b, j)] }; delete this.pacts[this.key(b, j)]; delete this.treaties[this.key(b, j)]; if (w.mother === b) w.mother = a; }); delete this.pacts[this.key(a, b)]; delete this.treaties[this.key(a, b)];
      for (const s of this.ships) { if (s.from === b) s.from = a; if (s.to === b) s.to = a; } for (const t of this.trips) if (t.from === b) t.from = a;
      v.wide = Math.max(v.wide || 0, Math.min(26, Math.ceil(far + (o.wide || 0) - 11))); if (o.fort && v.fort) { v.fort.old = [...new Set([...(v.fort.old || []), ...o.fort.cells, ...(o.fort.old || [])])].filter(i => this.wall[i]); v.fort.since = -99; } else if (o.fort) v.fort = { cells: o.fort.cells, at: o.fort.at, old: o.fort.old, gates: [], since: -99, tier: o.fort.tier }; if (v.fort) v.fort.rad = null; o.fort = null; o.empty = o.joined = true; o.laws = []; void boss;
      this.moved = (this.moved || 0) + 1; this.surveys.clear(); this.harbourChanged(); this.bordersAt = 0; this.changed = true; this.blasts.push({ x: v.x, z: v.z, t: 2, life: 2, size: 10, kind: 'bless' }, { x: o.x, z: o.z, t: 2, life: 2, size: 10, kind: 'bless' });
    },
    // Once per council, for every close neighbour.
    neighbourly(k, j, boss) {
      const v = this.villages[k], o = this.villages[j], far = near(v, o), foe = this.menace(k), same = v.race === o.race; if (this.atWar(k, j)) return false;
      if (far < 48) this.relate(k, j, (same ? 3.5 : 1.6) * (1.2 - far / 60) + (boss.traits.kind || 0) * 0.6);                              // who meets every day grows closer
      if (foe && foe.j !== j && (this.relation(j, foe.j) < 0 || this.pact(k, j) !== 'none')) this.relate(k, j, 2.5);                          // a shared danger brings friends together
      if (this.couldUnite(k, j) && Math.random() < (same ? 0.5 : 0.25)) { this.unite(k, j, foe ? `together they need not fear ${this.villages[foe.j].name}` : same ? 'they lived side by side and were of one people' : 'years of friendship had made them one'); return true; }
      if (far < 48 && this.pact(k, j) !== 'alliance' && this.relation(k, j) >= (same ? 15 : 28) && Math.random() < 0.45) { this.agree(k, j, 'alliance', foe && foe.j !== j ? `both fear ${this.villages[foe.j].name}` : 'they live side by side'); return true; }
      if (foe && this.pact(k, j) === 'trade' && this.relation(k, j) >= 30 && Math.random() < 0.4) { this.agree(k, j, 'alliance', `they are stronger together against ${this.villages[foe.j].name}`); return true; }
      return false;
    },

    // What a discovery is worth, with everything it opens later on.
    worthOf(v, id, needs, depth = 0) { if (depth > 4) return 0; let sum = 0; for (const next in S.TECHS) { const t = S.TECHS[next]; if (this.has(v, next) || !t.needs.includes(id)) continue; sum += (0.18 + needs[t.want] * 0.5) / (depth + 1.6) + this.worthOf(v, next, needs, depth + 1) * 0.35; } return sum; },

    // --- working posts --------------------------------------------------------------------
    postOf(k, id) { const c = this.survey(k).posts[id]; return c === undefined ? -1 : c; },
    // Stand somewhere around a post, everyone at a place of their own.
    toPost(p, i, r0 = 1.5, r1 = 2.7) { const n = this.world.n, x = i % n, z = Math.floor(i / n), a = p.id * 2.4, fits = c => { const d = Math.hypot(c % n - x, Math.floor(c / n) - z); return d >= r0 && d <= r1 && !this.solid(c) && !this.obj[c]; }, mine = c => fits(c) && Math.cos(Math.atan2(Math.floor(c / n) - z, c % n - x) - a) > 0.6; return this.route(p.x, p.z, mine, 6000) || this.route(p.x, p.z, fits, 6000); },
    // Rock close to the village, where a mine can be dug. -1: none.
    quarry(k) { const v = this.villages[k], w = this.world, n = w.n; if (v.rockAt && this.time < v.rockAt.until && (v.rockAt.i < 0 || this.buildable(v.rockAt.i))) return v.rockAt.i; let best = -1, d = 24 + (v.wide || 0); this.area(v.x, v.z, d, (i, e) => { if (e < d && e > 6 && w.biomeAt(i % n, Math.floor(i / n)) === 5 && this.buildable(i)) { d = e; best = i; } }); if (best >= 0 && !this.route(v.x, v.z, i => i === best, 6000)) best = -1; v.rockAt = { i: best, until: this.time + DAY * 2 }; return best; },

    // --- the player's hand on people's hearts ---
    stirAnger(x, z, r) {
      const folk = this.people.filter(p => Math.hypot(p.x - x, p.z - z) < r), towns = new Set(folk.map(p => p.village)); for (const p of folk) { const f = this.feelings(p); f.anger = 100; f.joy *= 0.2; p.moodAt = 0; p.task = null; this.remember(p, 'A sudden rage came over me.'); let mate = null, d = 6; for (const o of folk) if (o !== p) { const e = near(o, p); if (e < d) { d = e; mate = o; } } if (mate) { p.bonds[mate.id] = clamp((p.bonds[mate.id] || 0) - 30, -100, 100); p.brawl = { with: mate.id, until: this.time + 6 + Math.random() * 5 }; } }
      for (const k of towns) { const v = this.villages[k]; v.order = Math.max(0, (v.order ?? 60) - 14); this.villages.forEach((o, j) => { if (j !== k && this.crowd(j) && near(v, o) < 150) this.relate(k, j, towns.has(j) ? -30 : -14); }); } this.blasts.push({ x, z, t: 2.4, life: 2.4, size: r, kind: 'rage' }); this.log(folk.length ? `Rage came over ${folk.length} ${folk.length === 1 ? 'person' : 'people'}.` : 'Rage was in the air.'); return folk.length;
    },
    spreadJoy(x, z, r) {
      const folk = this.people.filter(p => Math.hypot(p.x - x, p.z - z) < r), towns = new Set(folk.map(p => p.village)); for (const p of folk) { const f = this.feelings(p); f.joy = 100; f.anger = f.grief = f.fear = 0; p.fear = p.brawl = null; p.moodAt = 0; p.social = 80; this.remember(p, 'I was filled with happiness, and nobody knows why.'); for (const o of folk) if (o !== p && near(o, p) < 7) p.bonds[o.id] = clamp((p.bonds[o.id] || 0) + 14, -100, 100); }
      for (const k of towns) { const v = this.villages[k]; v.order = Math.min(100, (v.order ?? 60) + 18); this.villages.forEach((o, j) => { if (j !== k && this.crowd(j) && near(v, o) < 150) this.relate(k, j, towns.has(j) ? 25 : 10); }); } this.blasts.push({ x, z, t: 2.4, life: 2.4, size: r, kind: 'joy' }); this.log(folk.length ? `Happiness filled ${folk.length} ${folk.length === 1 ? 'person' : 'people'}.` : 'The air felt warm.'); return folk.length;
    },
    // Two people in a rage chase each other and hit. It hurts, but it seldom kills.
    brawling(p, dt) {
      const b = p.brawl; if (!b) return false; const o = this.byId(b.with); if (this.time > b.until || !o || o.aboard || p.health < 35 || near(o, p) > 14) { p.brawl = null; p.task = null; return false; }
      p.task = { what: 'fight', path: [], left: 9, other: o.id, reason: 'I am furious' }; p.fighting = this.time + 1; if (near(o, p) > 1.2) { this.stepTo(p, o.x, o.z, dt, 1.1); return true; } p.face = Math.atan2(o.x - p.x, o.z - p.z); if (Math.random() < dt * 0.9) { o.health = Math.max(12, o.health - 4 - Math.random() * 6); this.blasts.push({ x: o.x, z: o.z, t: 0.4, life: 0.4, size: 0.35, kind: 'dust' }); if (!o.brawl && o.age >= 10) o.brawl = { with: p.id, until: this.time + 4 }; } return true;
    },
  });
  const sentBonus = n => Math.min(0.2, n * 0.01);

  // Learning happens whenever a job ends, and failing teaches too.
  const finish = S.Sim.prototype.finish, start = S.Sim.prototype.start;
  S.Sim.prototype.finish = function (p) { const t = p.task, v = this.villages[p.village], was = { food: v.food, wood: v.wood, gold: v.gold, knowledge: v.knowledge }; finish.call(this, p); this.learnFrom(p, t, was); if (t.other !== undefined && S.FIRMS) this.sold(p, t); };
  S.Sim.prototype.start = function (p, what) { const ok = start.call(this, p, what); if (ok) p.task.since = this.time; else (p.avoid ||= {})[what] = this.time + 8 + Math.random() * 8; return ok; };
})();
