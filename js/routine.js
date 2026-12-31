// The shape of a day, steady work, and the days people share: weddings and farewells.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp;
  // does: the jobs that belong to a trade. part: the kind of work in the plan of the village. mind: who is drawn to it.
  S.TRADES = {
    farmer: { label: 'Farmer', part: 'food', does: ['tend', 'gather', 'farm'], skill: 'farming', like: T => T.diligent * 0.3 + T.calm * 0.2 }, hunter: { label: 'Hunter', part: 'food', does: ['hunt', 'gather'], skill: 'hunting', like: T => T.brave * 0.4 }, woodcutter: { label: 'Woodcutter', part: 'wood', does: ['chop', 'saw', 'plant'], skill: 'forestry', like: T => T.diligent * 0.3 },
    miner: { label: 'Miner', part: 'gold', does: ['mine', 'forge'], skill: 'mining', like: T => T.diligent * 0.3 + T.brave * 0.1 }, merchant: { label: 'Merchant', part: 'gold', does: ['trade', 'serve'], skill: 'trade', like: T => T.curious * 0.3 }, scholar: { label: 'Scholar', part: 'study', does: ['study'], skill: 'study', like: T => T.curious * 0.5 },
    builder: { label: 'Builder', part: 'build', does: ['house', 'civic', 'improve', 'well', 'wall', 'farm', 'chop'], skill: 'building', like: T => T.diligent * 0.4 }, soldier: { label: 'Soldier', part: 'guard', does: ['train', 'wall', 'hunt'], skill: 'fighting', like: T => T.brave * 0.6 - T.kind * 0.2 }, healer: { label: 'Healer', part: '', does: ['care', 'study'], skill: 'healing', like: T => T.kind * 0.6 },
  };
  const WORK = new Set([...Object.values(S.TRADES).flatMap(t => t.does), 'weave', 'fish']), PARTS = ['food', 'wood', 'gold', 'study', 'build', 'guard'];
  Object.assign(S.Sim.prototype, {
    // Early birds and night owls: everybody has hours of their own.
    wakes(p) { return 5.9 - (p.traits.diligent || 0) * 0.5 + (S.hash(p.id, 6, 12) - 0.5) * 0.9; },
    beds(p) { return (p.age < 10 ? 19.8 : 21.6) + (p.traits.curious || 0) * 0.5 + (S.hash(p.id, 7, 12) - 0.5) * 0.8; },
    onWatch(p) { return p.trade === 'soldier' && S.hash(p.id, this.day, 3) < 0.3; },                    // some soldiers stay awake, not the same ones every night
    // The hour of the day changes what people feel like doing.
    daily(p, options) {
      const h = this.hour, bed = h >= this.beds(p) || h < this.wakes(p), up = bed && this.onWatch(p), v = this.villages[p.village], here = this.crowd(p.village), scarce = v.food < here * 1.2, work = h > this.wakes(p) + 0.7 && h < 17.4, noon = h > 11.8 && h < 13.3, mine = p.age >= 14 && S.TRADES[p.trade], old = p.age > S.RACES[p.race].life * 0.85;
      for (const o of options) {
        const what = o[0]; if (o[1] <= 0) continue;
        if (what === 'drink' && p.thirst > (bed ? 45 : 70)) o[1] += p.thirst > 70 ? 2 : 0.8;                                  // nobody lies down thirsty
        if (what === 'eat' && p.hunger > (bed ? 44 : 80) && p.thirst < 70) o[1] += p.hunger > 80 ? 1.2 : 0.5;
        if (what === 'sleep') { if (p.thirst > 70 || (p.hunger > 85 && v.food >= 2)) { o[1] *= 0.2; continue; } if (bed && !up) { o[1] += 0.8; o[2] = 'it is night'; } else if (p.energy > 18 && !p.sick && !(old && noon)) o[1] *= 0.15; continue; }
        if (what === 'eat' && noon && p.hunger > 22 && (v.food >= 2 || p.food >= 1)) { o[1] += 0.3; o[2] = 'it is time to eat'; continue; }
        if (what === 'care') { if (p.trade === 'healer') { o[1] *= 1.6; o[2] = 'I am a healer'; } continue; }                // the ill need help at any hour
        if (p.avoid && p.avoid[what] > this.time && what !== 'sleep' && what !== 'eat' && what !== 'drink') { o[1] *= 0.3; continue; }                 // it did not work a moment ago, whatever the trade
        if (WORK.has(what)) {
          if (bed && !(up && what === 'train')) o[1] *= 0.2; else if (!work && !(scarce && mine && mine.part === 'food')) o[1] *= 0.5; if (old) o[1] *= 0.75;
          if (mine && !bed) { if (mine.does.includes(what)) { o[1] = o[1] * 1.5 + (work ? 0.14 : 0.03) * (what === mine.does[0] ? 1 : 0.6); if (Math.random() < 0.3) o[2] = `I am a ${mine.label.toLowerCase()}`; } else o[1] *= 0.55; }
        } else if (!bed && !work && !noon) { if (what === 'talk') o[1] = o[1] * 1.5 + 0.12; else if (what === 'home') o[1] += 0.14; }
        else if (bed && what !== 'drink' && what !== 'eat') o[1] *= 0.35;
      }
      if (p.age >= 6 && !bed) { const m = this.invited(p); if (m) options.push(['attend', 1.15, m.kind === 'wedding' ? `it is the wedding of ${m.names}` : `we say goodbye to ${m.names}`]); }
    },
    // Sleep until the morning, not just for a moment.
    nightLength(p) { const h = this.hour, wake = this.wakes(p), left = (wake - h + 24) % 24; return h >= this.beds(p) - 1 || h < wake ? clamp(left * DAY / 24, 6, 27) : 9; },

    // --- trades: once per council the village sees which hands are missing ---
    assignTrades(k, here) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k && p.age >= 14 && !p.order), share = v.plan && v.plan.share; if (!share || folk.length < 3) return;
      const part = Object.fromEntries(PARTS.map((q, i) => [q, share[i]])); part.food = Math.max(part.food, this.has(v, 'plough') ? 0.24 : 0.32); part.study = Math.min(part.study, 0.24); const all = PARTS.reduce((t, q) => t + part[q], 0), want = {}, have = {};
      const split = { farmer: 0.75, hunter: 0.25, woodcutter: 1, miner: 0.55, merchant: 0.45, scholar: 1, builder: 1, soldier: 1 }; for (const t in S.TRADES) { have[t] = 0; want[t] = t === 'healer' ? (here > 11 ? here / 22 : 0) : part[S.TRADES[t].part] / all * folk.length * (split[t] ?? (typeof S.TRADES[t].split === 'function' ? S.TRADES[t].split(v) : S.TRADES[t].split)); } for (const p of folk) if (S.TRADES[p.trade]) have[p.trade]++;
      const fits = (p, t) => { const T = S.TRADES[t]; return p.skill[T.skill] / 60 + T.like(p.traits) + (p.dream && p.dream.id === 'master' && p.skill[T.skill] > 45 ? 0.4 : 0) + S.hash(p.id, t.length, 9) * 0.25 + (v.earn && v.earn[t] ? clamp(v.earn[t] - 0.5, -0.3, 0.5) * 0.5 : 0); };
      let moves = 2 + Math.floor(folk.length / 14); for (const p of [...folk].sort((a, b) => (S.TRADES[a.trade] ? 1 : 0) - (S.TRADES[b.trade] ? 1 : 0))) {
        const fresh = !S.TRADES[p.trade]; if (!fresh && (moves <= 0 || this.time - (p.tradeAt || 0) < DAY * 5 || have[p.trade] <= want[p.trade] + 1 || p.skill[S.TRADES[p.trade].skill] > 78)) continue;
        let best = null, top = -9; for (const t in S.TRADES) { const lack = want[t] - have[t]; if (lack <= 0.2) continue; const s = fits(p, t) + Math.min(1.6, lack * 0.45); if (s > top) { top = s; best = t; } } if (!best) { if (!fresh) continue; best = 'farmer'; } if (best === p.trade) continue;
        if (!fresh) { have[p.trade]--; moves--; } have[best]++; p.trade = best; p.tradeAt = this.time; if (!fresh || p.bornDay) this.remember(p, `I work as a ${S.TRADES[best].label.toLowerCase()} now.`);
      }
    },

    // --- days people share ---
    invited(p) { for (const m of this.meets || []) if (this.time >= m.from && this.time < m.until - 2 && m.ids.includes(p.id) && !m.came.includes(p.id)) return m; return null; },
    callTogether(kind, names, k, ids, about) {
      const v = this.villages[k]; if (ids.length < 3) return; const h = this.hour, from = this.time + (h > 17.5 ? 32.5 - h : h < 8 ? 8 - h : 0.5) * DAY / 24, shrine = this.survey(k).posts.shrine, n = this.world.n, x = shrine === undefined ? v.x : shrine % n, z = shrine === undefined ? v.z : Math.floor(shrine / n);
      (this.meets ||= []).push({ kind, names, about, x, z, from, until: from + 15, ids: ids.slice(0, 18), came: [] }); if (this.meets.length > 20) this.meets.shift();
    },
    closeTo(p, q, k) { return this.people.filter(o => o.village === k && !o.aboard && o.age >= 6 && (o.id === p.id || (q && o.id === q.id) || o.parents.includes(p.id) || p.parents.includes(o.id) || (q && (o.parents.includes(q.id) || q.parents.includes(o.id))) || (o.bonds[p.id] || 0) >= 22 || (q && (o.bonds[q.id] || 0) >= 22))).map(o => o.id); },
    wedding(p, o) { this.recall(p, 'love', 80, o); this.recall(o, 'love', 80, p); this.callTogether('wedding', `${p.name} and ${o.name}`, p.village, this.closeTo(p, o, p.village), p); },
    farewell(d) { if (d.age < 6) return; const k = d.village, mourners = this.people.filter(p => p.village === k && !p.aboard && p.age >= 6 && (p.partner === d.id || p.parents.includes(d.id) || d.parents.includes(p.id) || (p.bonds[d.id] || 0) >= 25)); for (const p of mourners) this.recall(p, 'lost', p.partner === d.id || p.parents.includes(d.id) || d.parents.includes(p.id) ? 85 : 45, d); this.callTogether('funeral', d.name, k, mourners.map(p => p.id), d); },
    attended(p) {
      const m = (this.meets || []).find(q => q.ids.includes(p.id) && !q.came.includes(p.id) && this.time >= q.from && this.time < q.until + 6); if (!m) return; m.came.push(p.id); p.social = Math.max(0, p.social - 60); const f = this.feelings(p);
      if (m.kind === 'wedding') { this.remember(p, m.names.includes(p.name) ? 'We were married, and everyone danced.' : `I danced at the wedding of ${m.names}.`); f.joy = Math.min(100, f.joy + 28); this.recall(p, 'feast', 20, m.about.id === p.id ? null : m.about); if (m.came.length === 3) this.log(`${m.names} were married in ${this.villages[p.village].name}, and their friends danced.`); }
      else { this.remember(p, `I said goodbye to ${m.names}.`); f.grief *= 0.55; if (m.came.length === 3) this.log(`Friends and family said goodbye to ${m.names} in ${this.villages[p.village].name}.`); }
      for (const id of m.came) if (id !== p.id) p.bonds[id] = clamp((p.bonds[id] || 0) + 4, -100, 100);                                      // shared days bring people closer
    },
  });
  // A steady trade is what people are called by.
  const profession = S.Sim.prototype.profession;
  S.Sim.prototype.profession = function (p) { const t = S.TRADES[p.trade]; if (p.age < 14 || !t || this.villages[p.village].chief === p.id) return profession.call(this, p); return p.skill[t.skill] >= 70 ? `Master ${t.label.toLowerCase()}` : t.label; };
})();
