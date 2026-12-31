// Borders, and the laws that chiefs pass. A village rules the land around it; the bigger it is, the wider its borders.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  // want: how much a village and its chief wish for this law, 0 to 1, with the reason. does: what changes, in plain words.
  // Where each law acts is marked with this.law(v, 'id') in the other files.
  S.LAWS = {
    ration: { name: 'Food rationing', does: 'Meals are smaller, so the stores last longer. People grumble.', order: -5, want: (s, v, c) => [v.food < c.here * 1.6 ? 0.8 : v.food < c.here * 2.4 ? 0.35 : 0, 'the stores were nearly empty'] },
    forest: { name: 'Protected forest', does: 'Whoever cuts a tree plants a new one, so wood comes in more slowly.', order: 1, want: (s, v, c) => [(c.trees < 20 ? 0.75 : c.trees < 60 ? 0.42 : 0) + (v.focus === 'Nature' ? 0.3 : 0), c.trees < 60 ? 'few trees were left near the village' : 'nature is dear to them'] },
    game: { name: 'Hunting season', does: 'Nobody hunts while wild animals are few.', order: 0, want: (s, v, c) => [c.game < 60 ? 0.65 : c.game < 110 ? 0.3 : 0, 'wild animals had become rare'] },
    militia: { name: 'Everyone trains', does: 'Adults train with weapons much more often.', order: -3, want: (s, v, c) => [c.foes * 0.35 + (c.war ? 0.4 : 0) + c.boss.traits.brave * 0.15, c.war ? 'they were at war' : 'their neighbours frightened them'] },
    closed: { name: 'Closed borders', does: 'No visitors. Strangers who take something are fined, and raiders are met by guards.', order: 1, want: (s, v, c) => [c.trespass * 0.16 + c.foes * 0.2 - c.friends * 0.15 - c.boss.traits.curious * 0.2, c.trespass ? 'strangers kept taking what was theirs' : 'they trusted nobody around them'] },
    trade: { name: 'Free trade', does: 'Merchants carry more, and strangers are welcome.', order: 2, want: (s, v, c) => [c.friends * 0.16 + (v.focus === 'Economy' ? 0.35 : 0) + (v.gov === 'merchants' ? 0.4 : 0) - (c.war ? 0.4 : 0), 'trade made everyone richer'] },
    school: { name: 'School for all', does: 'Children learn twice as fast. The village pays for it.', order: 3, want: (s, v, c) => [c.school ? (v.gold > 25 ? 0.45 : 0.1) + (v.focus === 'Knowledge' ? 0.3 : 0) + (v.gov === 'scholars' ? 0.3 : 0) : 0, 'every child should learn to read'] },
    healers: { name: 'Care for the sick', does: 'People look after the ill much more often.', order: 3, want: (s, v, c) => [c.sick * 4 + c.boss.traits.kind * 0.25, 'too many people were ill'] },
    judges: { name: 'Judges', does: 'Thieves are caught more often and work off what they took.', order: 4, want: (s, v, c) => [c.crimes * 0.22 + (v.gov === 'council' ? 0.15 : 0), 'there had been too many thefts'] },
    equal: { name: 'All peoples are equal', does: 'Feelings about other peoples slowly improve.', order: 2, want: (s, v, c) => [(c.mixed ? 0.45 : 0) + c.boss.traits.kind * 0.25 + c.friends * 0.05, 'many peoples live together here'] },
  };
  const CLASH = { closed: 'trade', trade: 'closed' };

  Object.assign(S.Sim.prototype, {
    law(v, id) { return !!v.laws && v.laws.some(l => l.id === id); },
    lawRoom(v) { return 1 + (v.rank >= 2 ? 1 : 0) + (v.rank >= 3 ? 1 : 0) + (this.has(v, 'writing') ? 1 : 0) + (this.has(v, 'law') ? 2 : 0); },
    // Once per council the chief looks at how things stand, passes the law that seems most needed, or ends one that is not.
    legislate(k, here, boss) {
      const v = this.villages[k]; v.laws ||= []; v.crimes = Math.max(0, (v.crimes || 0) - 0.4); v.trespass = Math.max(0, (v.trespass || 0) - 0.35); if (here < 5 || this.time < DAY * 2.5) return;
      const folk = this.people.filter(p => p.village === k), s = this.survey(k), others = this.villages.map((o, j) => j).filter(j => j !== k && this.crowd(j) && near(v, this.villages[j].x, this.villages[j].z) < 150); let trees = 0; this.area(v.x, v.z, 24, i => { if (this.world.trees[i]) trees++; });
      const c = { here, boss, trees, game: this.animals.length, war: this.busy(k), foes: Math.min(2, others.filter(j => this.relation(k, j) < -25).length), friends: Math.min(4, others.filter(j => ['trade', 'alliance'].includes(this.pact(k, j))).length), trespass: v.trespass, crimes: v.crimes, sick: folk.filter(p => p.sick).length / here, school: !!s.civic.school, mixed: folk.some(p => p.race !== v.race || p.mixed) };
      const wish = Object.fromEntries(Object.entries(S.LAWS).map(([id, l]) => [id, l.want(this, v, c)]));
      const old = v.laws.find(l => wish[l.id][0] < 0.14 && this.time - l.since > DAY * 1.5); if (old) { v.laws.splice(v.laws.indexOf(old), 1); this.log(`${v.name} ended the law “${S.LAWS[old.id].name}”.`); this.surveys.delete(k); return; }
      const best = Object.entries(wish).filter(([id, w]) => w[0] > 0.33 && !this.law(v, id) && !(CLASH[id] && this.law(v, CLASH[id]))).sort((a, b) => b[1][0] - a[1][0])[0]; if (!best || Math.random() > 0.55) return;
      if (v.laws.length >= this.lawRoom(v)) { const weak = v.laws.slice().sort((a, b) => wish[a.id][0] - wish[b.id][0])[0]; if (wish[weak.id][0] > best[1][0] - 0.25) return; v.laws.splice(v.laws.indexOf(weak), 1); }
      v.laws.push({ id: best[0], since: this.time, why: best[1][1], by: boss.name }); this.say(`${v.name} passed a law, “${S.LAWS[best[0]].name}”: ${best[1][1]}.`); this.tell(k, `${boss.name} passed a law: ${S.LAWS[best[0]].name.toLowerCase()}.`);
    },
    lawMood(v) { return (v.laws || []).reduce((t, l) => t + S.LAWS[l.id].order, 0); },
    // Laws that work every day, and theft: hungry or bitter people with nothing to lose take from others.
    lawDay(k) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k);
      if (this.law(v, 'school')) { v.gold = Math.max(0, v.gold - 1); for (const p of folk) if (p.age >= 5 && p.age < 16) for (const q in p.skill) p.skill[q] = Math.min(40, p.skill[q] + 1.2); }
      if (this.law(v, 'equal')) for (const p of folk) for (const r of p.met || []) this.learn(p, r, 1.2);
      const need = p => (p.hunger > 62 ? 0.35 : 0) + (p.coins < 1 ? 0.12 : 0) + ((v.order ?? 60) < 35 ? 0.2 : 0) + (this.moodOf(p) < 35 ? 0.15 : 0) - (p.traits.kind || 0) * 0.3 - (this.law(v, 'judges') ? 0.12 : 0);
      const thief = folk.filter(p => p.age >= 13 && !p.order && p.id !== v.chief && need(p) > 0.4).sort((a, b) => need(b) - need(a))[0]; if (!thief || Math.random() > need(thief) * 0.7) return;
      const victim = folk.filter(p => p !== thief && p.id !== thief.partner && !p.parents.includes(thief.id) && (p.coins > 3 || p.food >= 1)).sort((a, b) => b.coins - a.coins)[0]; if (!victim) return;
      const bread = thief.hunger > 62 && victim.food >= 1, take = bread ? 1 : Math.min(victim.coins * 0.5, 6), what = bread ? 'food' : `${Math.max(1, Math.round(take))} gold`; if (bread) { victim.food--; thief.food++; } else { victim.coins -= take; thief.coins += take; }
      v.crimes = Math.min(5, (v.crimes || 0) + 1); this.remember(victim, `Someone stole ${what} from me.`); this.hurtAt(victim, -12); this.remember(thief, `I stole ${what} from ${victim.name}${bread ? ' because I was hungry' : ''}.`);
      if (Math.random() < 0.3 + (this.law(v, 'judges') ? 0.4 : 0) + (this.survey(k).civic.tower ? 0.1 : 0)) {
        this.recall(victim, 'stole', -55, thief); victim.bonds[thief.id] = Math.max(-60, (victim.bonds[thief.id] || 0) - 40);
        if (this.law(v, 'judges')) { const fine = Math.min(thief.coins, take + 2); thief.coins -= fine; victim.coins += fine; v.wood += 3; this.log(`Judges in ${v.name} made ${thief.name} pay back ${victim.name} for a theft.`); this.remember(thief, 'The judges made me pay back what I stole.'); }
        else { thief.health -= 12; thief.cause = 'a beating'; if (thief.health <= 5) thief.health = 6; this.log(`${thief.name} was caught stealing from ${victim.name} in ${v.name}.`); this.remember(thief, `${victim.name} caught me and beat me.`); this.recall(thief, 'beat', -50, victim); }
      }
    },

    // --- borders ---
    // Every point on land belongs to the village whose reach covers it best. Reach grows with rank and people, and moves with wars.
    drawBorders() {
      const w = this.world, n = w.n, realm = this.realm ||= new Uint8Array(n * n), best = this.pull ||= new Float32Array(n * n); realm.fill(0); best.fill(1); this.touching = new Map();
      this.villages.forEach((v, k) => {
        const here = this.crowd(k); if (!here || k > 254) return; const R = v.reach = clamp(11 + (v.rank || 0) * 4.5 + Math.sqrt(here) * 1.3 + (v.won || 0) * 2.5, 9, 48), home = this.landAt(v.x, v.z);
        this.area(v.x, v.z, R, (i, d) => { if (this.land[i] !== home && !w.river[i]) return; const pull = d / R + (S.noise(i % n * 0.13 + 7, Math.floor(i / n) * 0.13 + 7, 23) - 0.5) * 0.22; if (pull < best[i]) { best[i] = pull; realm[i] = k + 1; } });
      });
      for (let i = 0; i < n * n - n - 1; i++) { const a = realm[i]; if (!a) continue; for (const j of [i + 1, i + n]) { const b = realm[j]; if (b && b !== a) { const key = this.key(a - 1, b - 1); this.touching.set(key, (this.touching.get(key) || 0) + 1); } } }
      this.lands = {}; for (let i = 0; i < n * n; i++) if (realm[i]) { this.lands[realm[i] - 1] = (this.lands[realm[i] - 1] || 0) + 1; }
    },
    ruler(i) { return this.realm && i >= 0 ? this.realm[i] - 1 : -1; },
    neighbours(a, b) { return !!this.touching && this.touching.has(this.key(a, b)); },
    treaty(a, b) { return (this.treaties || {})[this.key(a, b)]; },
    // Someone took wood, berries, gold or game on another village's land.
    trespass(p, i, what) {
      const k = this.ruler(i); if (k < 0 || k === p.village || this.atWar(k, p.village) || !this.crowd(k)) return; if (this.pact(k, p.village) === 'alliance' || (this.pact(k, p.village) === 'trade' && !this.law(this.villages[k], 'closed'))) return;
      const o = this.villages[k], v = this.villages[p.village]; o.trespass = Math.min(5, (o.trespass || 0) + 0.5); this.relate(k, p.village, this.treaty(k, p.village) ? -1 : -2);
      if (this.law(o, 'closed') && Math.random() < 0.6) { const fine = Math.min(4, p.coins); p.coins -= fine; o.gold += fine; this.relate(k, p.village, -1); this.remember(p, `Guards of ${o.name} caught me ${what} on their land${fine >= 1 ? ` and took ${Math.round(fine)} gold` : ''}.`); if (Math.random() < 0.3) this.log(`Guards of ${o.name} caught ${p.name} of ${v.name} ${what} on their land.`); }
      if (Math.random() < 0.3) o.quarrel = v.quarrel = 'where the border lies';
    },
    // Two chiefs whose lands touch can settle where the border lies. Both must want peace more than land.
    settleBorder(k, j, boss) {
      const v = this.villages[k], o = this.villages[j], other = this.chief(j); if (!other || this.treaty(k, j) || !this.neighbours(k, j)) return false; const r = this.relation(k, j);
      const will = 0.08 + r * 0.004 + ((boss.traits.kind || 0) + (other.traits.kind || 0)) * 0.05 + (this.has(v, 'writing') && this.has(o, 'writing') ? 0.1 : 0); if (r < -5 || Math.random() > will) return false;
      const why = v.quarrel === 'where the border lies' ? 'they were tired of arguing about it' : (boss.traits.kind || 0) + (other.traits.kind || 0) > 0.3 ? 'both chiefs prefer peace to land' : 'clear borders make good neighbours'; (this.treaties ||= {})[this.key(k, j)] = { since: this.time, why }; if (v.quarrel === 'where the border lies') v.quarrel = o.quarrel = ''; this.relate(k, j, 12); this.say(`${v.name} and ${o.name} agreed on their border: ${why}.`); return true;
    },
  });
})();
