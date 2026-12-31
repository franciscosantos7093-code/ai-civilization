// Money and government: wages, prices, taxes, upkeep and feasts; who rules, how content the people are, and what happens when they are not.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const PAID = { gather: 0.6, chop: 0.6, mine: 1.1, house: 1.6, farm: 1.2, well: 1.4, civic: 3, improve: 1.6, hunt: 1, plant: 0.6, study: 0.5, care: 0.8, saw: 0.8, forge: 1, serve: 0.2 };
  // tax: the usual share. order: how much people like being ruled this way.
  S.GOVS = {
    chief: { name: 'Chiefdom', title: ['Chief', 'Chief'], tax: 0.1, order: 4, about: 'The most respected person decides.' },
    kingdom: { name: 'Kingdom', title: ['King', 'Queen'], tax: 0.2, order: 0, about: 'Rule passes from parent to child, and taxes are high.' },
    council: { name: 'Elected council', title: ['Speaker', 'Speaker'], tax: 0.13, order: 7, about: 'The people choose who speaks for them.' },
    merchants: { name: 'Merchant republic', title: ['First merchant', 'First merchant'], tax: 0.07, order: 2, about: 'The richest lead, and taxes are low.' },
    scholars: { name: 'Council of scholars', title: ['First scholar', 'First scholar'], tax: 0.14, order: 4, about: 'Those who know most decide.' },
    elders: { name: 'Circle of elders', title: ['Elder', 'Elder'], tax: 0.08, order: 6, about: 'The oldest are listened to.' },
  };
  const BY_FOCUS = { Strength: 'kingdom', Growth: 'kingdom', Economy: 'merchants', Knowledge: 'scholars', Nature: 'elders', Community: 'council', Balanced: 'council' };

  Object.assign(S.Sim.prototype, {
    leaderTitle(p) { return S.GOVS[this.villages[p.village].gov || 'chief'].title[p.female ? 1 : 0]; },
    // How a government picks its leader. Higher is better.
    leaderScore(v, p) {
      const friends = Object.values(p.bonds).filter(b => b >= 40).length, common = this.standing(p) * 0.35 + friends * 8 + p.strength * (v.focus === 'Strength' ? 0.8 : 0.25) + Math.min(p.age, 60) * 0.4 + (p.mind === 'Planner' || p.mind === 'Caretaker' ? 8 : 0) + (p.dream && p.dream.id === 'lead' ? 10 : 0);
      return { kingdom: common + ((v.heirs || []).includes(p.id) ? 200 - p.age : 0), council: friends * 14 + (p.traits ? p.traits.kind * 10 : 0) + common * 0.4, merchants: p.coins * 3 + p.skill.trade, scholars: p.skill.study * 1.5 + common * 0.3, elders: p.age / S.RACES[p.race].life * 100 }[v.gov] ?? common;
    },
    // How much food a village wants in its stores: more before winter comes.
    wantFood(v, here) { const cold = this.clime.seasons ? [0, 1.5, 4.5, 2][this.season] * S.smooth(24, 8, S.sampleGrid(this.world.heat, v.x, v.z)) : 0; return here * (4 + cold) + 6; },

    wage(p, what) { const pay = PAID[what], v = this.villages[p.village]; if (!pay || p.age < 14 || v.gold < 6) return; const sum = pay * (0.7 + this.craft(p, what)) * clamp((v.wage ?? 0.7) / 0.7, 0.6, 2) * (p.firm !== undefined ? 0.35 : 1); v.gold -= sum; p.coins += sum; },
    // Food from the stores costs something for those who can pay. No one who has nothing is turned away.
    payMeal(p, host) { const k = this.villages.indexOf(host), cost = this.price(host, this.crowd(k), 'food') * 0.45; if (p.coins >= cost) { p.coins -= cost; host.gold += cost; } },

    // Once per council.
    rule(k, here, boss) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k), grown = folk.filter(p => p.age >= 16), s = this.survey(k), war = this.busy(k), avg = f => folk.reduce((t, p) => t + f(p), 0) / here;
      v.gov ||= 'chief'; v.order ??= 60;
      if (v.gov === 'chief' && v.rank >= 2) { v.gov = BY_FOCUS[v.focus]; this.say(`${v.name} is now ruled as ${/^[aeiou]/i.test(S.GOVS[v.gov].name) ? 'an' : 'a'} ${S.GOVS[v.gov].name.toLowerCase()}.`); }
      const gov = S.GOVS[v.gov]; v.heirs = this.people.filter(p => p.parents.includes(boss.id)).map(p => p.id);
      // Taxes rise in war and need, and fall when the chest is full.
      v.tax = clamp(gov.tax + (war ? 0.08 : 0) + (v.gold < 10 ? 0.06 : v.gold > 120 ? -0.06 : 0) - (boss.traits.kind || 0) * 0.03, 0, 0.4); for (const p of grown) { const t = p.coins * v.tax + Math.max(0, p.coins - 18) * 0.12;       // the rich pay more
        p.coins -= t; v.gold += t; }
      // Public buildings and arms have to be kept up. This is where gold leaves the world.
      const parts = Object.entries(s.civic).reduce((a, [id, b]) => a + b * (S.CIVIC[id].type >= 14 ? 0.4 : 1), 0), cost = parts * 0.7 + s.homes * 0.05 + (war ? grown.length * 0.25 : 0) + v.gold * 0.015; v.poor = v.gold < cost; v.gold = Math.max(0, v.gold - cost); if (!this.has(v, 'pottery') && !s.civic.granary) v.food *= 0.985;
      if (v.gold > 70 + here * 2 && v.food > this.wantFood(v, here) * 0.9 && this.time > (v.feastAt || 0) && !war) { v.feastAt = this.time + DAY * 6; v.gold -= 20 + here * 1.5; v.food -= Math.min(v.food * 0.3, here * 0.8); for (const p of folk) { p.hunger = Math.max(0, p.hunger - 40); this.remember(p, `There was a great feast in ${v.name}.`); } this.blasts.push({ x: v.x, z: v.z, t: 2, life: 2, size: 5, kind: 'bless' }); this.log(`${v.name} held a great feast.`); }
      // Are the people content?
      v.mood = avg(p => this.moodOf(p)); const sick = folk.filter(p => p.sick).length / here, aim = 52 - this.hardship(v) + this.lawMood(v) - (v.crimes || 0) * 2 + (v.mood - 58) * 1.1 + gov.order - v.tax * 45 + (this.has(v, 'law') ? 8 : 0) + (s.civic.hall ? 5 : 0) + (s.civic.tavern ? 4 : 0) + (s.civic.shrine ? 3 : 0) + (s.civic.monument ? 4 : 0) - (war ? 6 : 0) - sick * 25 - (v.poor && parts ? 8 : 0) - (v.food < here * 0.6 ? 14 : 0); v.order = clamp(v.order + clamp(aim - v.order, -9, 7), 0, 100);
      if (v.order < 24 && here > 7 && Math.random() < 0.35) this.uprising(k, folk, boss);
      if (v.food < here * 0.5 && avg(p => p.hunger) > 48) this.flight(k, folk, here);
      this.outbreak(k, here); for (const p of folk) this.dreaming(p);
    },
    uprising(k, folk, boss) {
      const v = this.villages[k], was = v.gov, list = Object.keys(S.GOVS).filter(g => g !== was && (g !== 'chief' || v.rank < 2)), why = v.food < folk.length ? 'the people were hungry' : v.crisis ? 'the crisis had ruined too many' : (v.gini || 0) > 0.62 ? 'a few owned nearly everything' : v.tax > 0.2 ? 'taxes were too high' : this.busy(k) ? 'they were tired of war' : 'too many were unhappy';
      if (v.rank >= 2) v.gov = list[Math.floor(Math.random() * list.length)]; boss.wasChief = true; const next = folk.filter(p => p.age >= 18 && p !== boss).sort((a, b) => this.leaderScore(v, b) - this.leaderScore(v, a))[0]; if (next) { v.chief = next.id; this.remember(next, `The people of ${v.name} chose me as their leader after the uprising.`); }
      v.order = 55; v.gold *= 0.6; this.remember(boss, `An uprising in ${v.name} ended my rule.`); for (const p of folk) if (p !== boss && p.age > 10) this.remember(p, `There was an uprising in ${v.name}: ${why}.`);
      this.blasts.push({ x: v.x, z: v.z, t: 1.5, life: 1.5, size: 5, kind: 'dust' }); this.say(`Uprising in ${v.name}: ${why}. ${v.gov !== was ? `It is now ${/^[AEIOU]/.test(S.GOVS[v.gov].name) ? 'an' : 'a'} ${S.GOVS[v.gov].name.toLowerCase()}` : next ? `${next.name} leads now` : 'No one leads now'}.`);
    },
    // Hunger drives families to where there is food.
    flight(k, folk, here) {
      const v = this.villages[k]; if (this.time > (v.famineAt || 0)) { v.famineAt = this.time + DAY * 6; this.say(`Famine in ${v.name}: the stores are empty.`); } if (here < 5) return;
      let best = -1, top = 0; this.villages.forEach((o, j) => { const there = this.crowd(j); if (j === k || !there || this.atWar(k, j) || this.relation(k, j) < 0) return; const s = o.food / there - near(v, o) * 0.03; if (o.food > there * 3 && s > top) { top = s; best = j; } }); if (best < 0 || !this.reachable(k, best)) return;
      const p = folk.filter(q => q.age >= 16 && !q.order && q.id !== v.chief).sort((a, b) => b.hunger - a.hunger)[0]; if (!p) return; const family = folk.filter(q => q === p || q.id === p.partner || (q.age < 16 && (q.parents.includes(p.id) || q.parents.includes(p.partner)))).slice(0, 5);
      for (const q of family) { q.village = best; q.home = null; q.task = null; this.remember(q, `Hunger drove us from ${v.name} to ${this.villages[best].name}.`); } this.log(`${p.name}${family.length > 1 ? ' and family' : ''} left ${v.name} for ${this.villages[best].name}, looking for food.`);
    },
  });
})();
