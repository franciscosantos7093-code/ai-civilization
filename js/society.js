// What villages do beyond survival: trade, mining, study, training and raids.
(() => {
  const S = Sandbox;
  const near = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  Object.assign(S.Sim.prototype, {
    relation(a, b) { return this.villages[a].rel[b] || 0; },
    relate(a, b, change) {
      if (a === b) return;
      const was = this.relation(a, b), now = S.clamp(was + change, -100, 100), A = this.villages[a], B = this.villages[b];
      A.rel[b] = B.rel[a] = now;
      if (was < 50 && now >= 50) this.log(`${A.name} and ${B.name} trust each other.`);
      if (was > -40 && now <= -40) this.log(`${A.name} and ${B.name} have become bitter rivals.`);
    },
    price(v, here, good) { const have = v[good], want = good === 'food' ? here * 3 + 6 : 24; return S.clamp(want / (have + 4), 0.4, 3) * Math.sqrt(v.level ?? 1); },
    // How many live in a village. Counted once for every moment, because it is asked very often.
    crowd(k) { let c = this.counted; if (!c || c.at !== this.time || c.of !== this.people || c.n !== this.people.length || c.moved !== this.moved) { c = this.counted = { at: this.time, of: this.people, n: this.people.length, moved: this.moved, sum: [] }; for (const p of this.people) c.sum[p.village] = (c.sum[p.village] || 0) + 1; } return c.sum[k] || 0; },

    // Choose another village and a good worth carrying: sell where it is scarce, or buy what we lack.
    dealFor(p) {
      const v = this.villages[p.village], here = this.crowd(p.village); let best = null;
      this.villages.forEach((o, k) => {
        if (k === p.village || this.relation(p.village, k) <= -40 || this.atWar(p.village, k) || this.landAt(o.x, o.z) !== this.landAt(v.x, v.z)) return;
        const there = this.crowd(k), far = near(v, o.x, o.z);
        if (!there || far > 130) return;
        for (const good of v.trend && o.trend ? ['food', 'wood', 'cloth', 'tools', 'ore', 'fibre'] : ['food', 'wood']) {
          const less = S.GOODS[good], keep = good === 'food' ? here * 2 + 6 : less ? less.want * here * 0.5 + 1 : 14, spare = good === 'food' ? there * 2 + 6 : less ? less.want * there * 0.5 + 1 : 14, gap = this.price(o, there, good) - this.price(v, here, good);
          let deal = null;
          if (gap > 0.25 && v[good] > keep && o.gold >= 1) deal = { kind: 'sell', worth: gap };
          else if (gap < -0.25 && o[good] > spare && v.gold >= 1) deal = { kind: 'buy', worth: -gap };
          if (deal && (!best || deal.worth - far * 0.008 > best.score)) best = { ...deal, good, to: k, score: deal.worth - far * 0.008 + (this.pact(p.village, k) === 'none' ? 0 : 0.5) + (this.routeOpen(p.village, k) ? 0.35 : 0) };
        }
      });
      return best;
    },
    finishTrade(p, deal) {
      const v = this.villages[p.village], o = this.villages[deal.to], [from, to] = deal.kind === 'sell' ? [v, o] : [o, v];
      const friends = this.pact(p.village, deal.to); if (friends === 'war') return;
      p.nextTrade = this.time + (friends === 'none' ? 25 : 12); for (const q of this.people) if (q.village === deal.to && near(q, p.x, p.z) < 7) { this.meet(q, p); this.meet(p, q); this.learn(q, p.race, 2); this.learn(p, q.race, 1.5); }
      const each = (this.price(v, this.crowd(p.village), deal.good) + this.price(o, this.crowd(deal.to), deal.good)) / 2;
      const amount = Math.floor(Math.min((friends === 'none' ? 8 : 14) + (this.has(v, 'wheel') ? 6 : 0) + (this.law(v, 'trade') ? 6 : 0) + (this.routeOpen(p.village, deal.to) ? 6 : 0) + this.craft(p, 'trade') * 8, from[deal.good] - (S.GOODS[deal.good] ? 0.5 : 4), to.gold / each));
      if (amount < 1) return;
      const cost = Math.max(1, Math.round(amount * each));
      from[deal.good] -= amount; to[deal.good] += amount; from.gold += cost; to.gold = Math.max(0, to.gold - cost);
      this.relate(p.village, deal.to, 5); this.shareIdeas(p, deal.to); if (!p.seen.includes(deal.to)) p.seen.push(deal.to); p.coins += Math.min(4, cost * 0.14); this.traded(p.village, deal.to, deal.good, cost, p);
      this.remember(p, `I ${deal.kind === 'sell' ? 'sold' : 'bought'} ${amount} ${S.GOODS[deal.good] ? S.GOODS[deal.good].label : deal.good} ${deal.kind === 'sell' ? 'to' : 'from'} ${o.name} for ${cost} gold.`);
      if (Math.random() < 0.25) this.log(`${v.name} ${deal.kind === 'sell' ? 'sold' : 'bought'} ${amount} ${S.GOODS[deal.good] ? S.GOODS[deal.good].label : deal.good} ${deal.kind === 'sell' ? 'to' : 'from'} ${o.name}.`);
    },

    // Who would we raid? The village we like least, if we are hungry or angry enough.
    targetFor(p) {
      let best = null;
      this.villages.forEach((o, k) => {
        if (k === p.village || o.food < 6 || near(p, o.x, o.z) > 120 || !this.crowd(k)) return;
        if (this.pact(p.village, k) !== 'none') return;           // no raids on partners; wars are fought by armies
        const r = this.relation(p.village, k) + this.view(p, o.race) * 0.3;
        if (r < 12 && (!best || r < best.r)) best = { k, r };
      });
      return best;
    },
    might(p) { const v = this.villages[p.village], arms = this.has(v, 'steel') ? 1.5 : this.has(v, 'iron') ? 1.3 : this.has(v, 'weapons') ? 1.15 : 1; return arms * (12 + p.strength) * S.RACES[p.race].power * S.bodyEffect(p).power * (p.health / 100) * (p.age > S.RACES[p.race].life ? 0.6 : 1); },
    finishRaid(p, k) {
      const v = this.villages[p.village], o = this.villages[k];
      p.nextRaid = this.time + 240;
      const guards = this.people.filter(q => q.village === k && q.age >= 14 && near(q, p.x, p.z) < 12).sort((a, b) => this.might(b) - this.might(a)).slice(0, 2);
      const attack = this.might(p) * (0.5 + Math.random()), defend = guards.reduce((s, g) => s + this.might(g), 0) * 0.85 * (this.law(o, 'closed') ? 1.25 : 1) * (1 + this.fortHolds(k) * 0.25) * (1 + (this.survey(k).civic.tower || 0) * 0.35) * (0.5 + Math.random());
      this.relate(p.village, k, -10); this.blasts.push({ x: p.x, z: p.z, t: 1, life: 1, size: 1.2, kind: 'dust' });
      if (attack > defend) {
        const loot = Math.floor(Math.min(12, o.food / 2)), gold = Math.floor(Math.min(6, o.gold / 3));
        o.food -= loot; v.food += loot; o.gold -= gold; v.gold += gold; p.strength = Math.min(100, p.strength + 4);
        for (const g of guards) { g.health -= 22; g.cause = 'a fight'; this.remember(g, `${p.name} of ${v.name} raided us.`); this.recall(g, 'fought', -50, p); this.meet(g, p); this.learn(g, p.race, -14); }
        this.remember(p, `I raided ${o.name} and brought back ${loot} food.`); this.log(`${p.name} of ${v.name} raided ${o.name} and took ${loot} food.`);
      } else {
        p.health -= 42; p.cause = 'a fight'; for (const g of guards) this.remember(g, `I drove off ${p.name} of ${v.name}.`);
        this.remember(p, `${o.name} beat me back.`); this.log(`${o.name} drove off a raid by ${v.name}.`);
      }
    },

    // --- the player's hand ---
    teach(p, mind) { if (p.mind === mind) return false; p.mind = mind; p.task = null; this.remember(p, `I began to think like a ${mind}.`); return true; },
    teachArea(x, z, radius, mind) { let c = 0; for (const p of this.people) if (near(p, x, z) < radius && this.teach(p, mind)) c++; this.blasts.push({ x, z, t: 2, life: 2, size: radius, kind: 'bless' }); return c; },
    setFocus(k, focus) { const v = this.villages[k]; if (v.focus === focus) return; v.focus = focus; for (const p of this.people) if (p.village === k) this.remember(p, `${v.name} chose a new way of life: ${focus}.`); this.log(`${v.name} now follows the way of ${focus}.`); },
    peace(x, z, radius) {
      const c = this.villages.map((v, k) => k).filter(k => near(this.villages[k], x, z) < radius + 6 || this.people.some(p => p.village === k && near(p, x, z) < radius));
      for (const a of c) this.villages.forEach((v, b) => { if (a !== b && this.atWar(a, b)) this.agree(a, b, 'none', 'a great voice asked for it');
        if (a !== b && this.relation(a, b) < 20) this.villages[a].rel[b] = v.rel[a] = 20; });
      if (c.length) { this.blasts.push({ x, z, t: 2, life: 2, size: radius, kind: 'bless' }); this.log(`${this.villages[c[0]].name} made peace with everyone.`); }
      return c.length;
    },
    nearestVillage(x, z) { let best = -1, d = 1e9; this.villages.forEach((v, k) => { const e = near(v, x, z) + (v.empty ? 5000 : 0); if (e < d) { d = e; best = k; } }); return best; },
    addTornado(x, z) { this.tornados.push({ x, z, a: Math.random() * 6.283, t: 14 }); this.log('A tornado touched down.'); },
    storming(dt) {
      const w = this.world;
      for (const s of this.tornados) {
        s.t -= dt; s.a += (Math.random() - 0.5) * dt * 3; s.x = S.clamp(s.x + Math.cos(s.a) * dt * 4.5, 2, 254); s.z = S.clamp(s.z + Math.sin(s.a) * dt * 4.5, 2, 254);
        this.area(s.x, s.z, 2.8, i => {
          if (Math.random() > dt * 2.5) return; const a = (Math.floor(i / w.n) - s.z) * -2, b = (i % w.n - s.x) * 2;
          if (w.trees[i]) this.topple(i, a, 7, b); else if (this.wall[i] && Math.random() < 0.6) this.breakWall(i, a, b, 6); else if (this.obj[i] > S.OBJ.BUSH && this.obj[i] !== S.OBJ.SPRING && Math.random() < (this.grade[i] ? 0.6 : 1)) this.breakSome(i, 2, a, 7, b, 'a tornado', true); else if (Math.random() < 0.15 && this.walkable(i)) this.throwBody('chunkRock', i % w.n, w.heights[i] + 0.4, Math.floor(i / w.n), a, 5, b, { size: 0.4 + Math.random() * 0.4, tint: [0.3, 0.25, 0.18], light: 0.6 });
        });
        for (const q of this.near(s.x, s.z, 3.3)) if (!q.fly) this.fling(q, 0, 5, 0, 'a tornado');
        if (Math.random() < dt * 2) this.scare(s.x, s.z, 12, 'I ran from a tornado.');
      }
      this.tornados = this.tornados.filter(s => s.t > 0);
    },
    harvest(x, z, radius) {
      this.area(x, z, radius, i => { if (this.obj[i] === S.OBJ.BUSH) this.stock[i] = 6; else if (this.obj[i] === S.OBJ.FARM) this.stock[i] = 12; });
      for (const v of this.villages) if (near(v, x, z) < radius + 4) { v.food += 40; v.wood += 20; }
      this.blasts.push({ x, z, t: 2, life: 2, size: radius, kind: 'bless' }); this.changed = true;
    },
  });
})();
