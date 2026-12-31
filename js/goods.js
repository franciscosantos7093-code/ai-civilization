// More than food and wood: ore becomes tools, hides and flax become cloth, and people decide for themselves what to buy.
// Prices follow what is really made and used. Trades that pay well draw people in, and roads grow where goods travel.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), R = Math.random;
  // want: how much one person would like to see in the stores. base: the price when there is just enough.
  S.GOODS = { ore: { label: 'ore', want: 0.35, base: 0.9 }, fibre: { label: 'hides and flax', want: 0.4, base: 0.6 }, tools: { label: 'tools', want: 0.5, base: 1.6 }, cloth: { label: 'cloth', want: 0.5, base: 1.5 } };
  const ALL = ['food', 'wood', 'ore', 'fibre', 'tools', 'cloth'], OUT = { farmer: 'food', hunter: 'fibre', woodcutter: 'wood', miner: 'ore', weaver: 'cloth', builder: 'tools' };
  S.TRADES.weaver = { label: 'Weaver', part: 'gold', split: 0.35, does: ['weave', 'serve', 'tend'], skill: 'building', like: T => T.calm * 0.3 + T.diligent * 0.2 };
  S.JOB_SKILL.weave = 'building';

  Object.assign(S.Sim.prototype, {
    stockUp(v) { for (const g in S.GOODS) v[g] = Number.isFinite(v[g]) ? v[g] : 0; v.trend ||= Object.fromEntries(ALL.map(g => [g, 1])); v.earn ||= {}; v.routes ||= {}; return v; },
    // Once per council: what ran short gets dearer, what piles up gets cheaper.
    feelPrices(k, here) { const v = this.stockUp(this.villages[k]), was = v.held; for (const g of ALL) { const want = g === 'food' ? this.wantFood(v, here) : g === 'wood' ? 24 : S.GOODS[g].want * here + 2, moved = was ? v[g] - was[g] : 0, push = clamp((want - v[g]) / want, -1, 1) * 0.05 - clamp(moved / want, -1, 1) * 0.05; v.trend[g] = clamp(v.trend[g] * (1 + push) + (1 - v.trend[g]) * 0.05, 0.5, 2.2); } v.held = Object.fromEntries(ALL.map(g => [g, v[g]])); },
    // What people do with their own money: warm clothes, a good tool, or keep it. No two purses are alike.
    shop(k, here) {
      const v = this.villages[k], cost = { cloth: this.price(v, here, 'cloth'), tools: this.price(v, here, 'tools') }, cold = clamp((14 - this.warmth(v.x, v.z)) / 20, 0, 1); let sold = 0; const makers = { cloth: [], tools: [] };
      for (const p of this.people) if (p.village === k) {
        p.clothes = Math.max(0, (p.clothes ?? 30) - 1.6); if (p.age < 14) { const mum = p.parents.map(id => this.byId(id)).find(q => q && q.coins > cost.cloth); if (mum && p.clothes < 25 && v.cloth >= 1) { mum.coins -= cost.cloth; v.gold += cost.cloth; v.cloth--; p.clothes = 90; sold++; } continue; }
        if (p.trade === 'weaver') makers.cloth.push(p); else if (p.trade === 'builder' || p.trade === 'miner') makers.tools.push(p);
        const thrift = clamp(0.55 - p.traits.diligent * 0.12 + (p.aim && p.aim.id === 'save' ? -0.3 : 0) + (p.opin ? -p.opin.old * 0.05 : 0), 0.12, 0.8), purse = p.coins * thrift, wish = [['cloth', (55 - p.clothes) / 55 + cold * 0.6], ['tools', S.TRADES[p.trade] && S.TRADES[p.trade].part !== 'study' ? (6 - (p.tool || 0)) / 8 + p.traits.diligent * 0.2 : 0]].filter(w => w[1] > 0.15 && v[w[0]] >= 1).sort((a, b) => b[1] / cost[b[0]] - a[1] / cost[a[0]])[0];
        if (!wish || cost[wish[0]] > purse) continue; const g = wish[0]; p.coins -= cost[g]; v[g]--; sold++; const m = makers[g][Math.floor(R() * makers[g].length)]; if (m && m !== p) { m.coins += cost[g] * 0.5; v.gold += cost[g] * 0.5; } else v.gold += cost[g]; if (g === 'cloth') p.clothes = 100; else p.tool = 14;
      }
      v.sales = sold;
    },
    // What each trade earns here. People who are not tied to theirs move to where the money is.
    careers(k) {
      const v = this.villages[k], list = Object.entries(v.earn).filter(([t]) => S.TRADES[t]); if (list.length < 3) return; const mean = list.reduce((t, [, e]) => t + e, 0) / list.length, top = list.sort((a, b) => b[1] - a[1])[0]; if (top[1] < mean * 1.5) return;
      const p = this.people.find(q => q.village === k && q.age >= 16 && q.age < 45 && !q.order && q.trade && q.trade !== top[0] && (v.earn[q.trade] || 0) < mean * 0.7 && q.coins < 6 && q.skill[S.TRADES[q.trade].skill] < 55 && this.time - (q.tradeAt || 0) > DAY * 6 && !(q.opin && q.opin.old > 0.4)); if (!p || R() > 0.4 + p.traits.brave * 0.2) return;
      const was = S.TRADES[p.trade].label.toLowerCase(), now = S.TRADES[top[0]].label.toLowerCase(); p.trade = top[0]; p.tradeAt = this.time; this.remember(p, `A ${was} earns too little here, so I became a ${now}.`);
    },
    // --- trade routes ---
    traded(a, b, good, gold, by) {
      const [x, y] = [this.stockUp(this.villages[a]), this.stockUp(this.villages[b])]; for (const [v, j] of [[x, b], [y, a]]) { const r = v.routes[j] ||= { n: 0, gold: 0, goods: {}, since: this.day }; r.n = Math.min(40, r.n + 1); r.gold += gold; r.goods[good] = (r.goods[good] || 0) + 1; r.at = this.time; }
      const r = x.routes[b]; if (r.n >= 5 && !r.open) { r.open = y.routes[a].open = true; const top = Object.entries(r.goods).sort((p, q) => q[1] - p[1])[0][0]; this.say(`A trade route has grown between ${x.name} and ${y.name}. It carries mostly ${S.GOODS[top] ? S.GOODS[top].label : top}.`); this.relate(a, b, 8); this.layTrail(a, b); } void by;
    },
    layTrail(a, b) { const v = this.villages[a], o = this.villages[b], n = this.world.n, g = this.route(v.x, v.z, i => Math.hypot(i % n - o.x, Math.floor(i / n) - o.z) < 3, 66000); if (!g) return; const paved = this.has(v, 'roads') && this.has(o, 'roads'); for (const i of g.path) { if (this.world.river[i] || this.obj[i] > S.OBJ.BUSH || this.wall[i]) continue; this.wear[i] = 1; this.world.trees[i] = 0; if (paved) this.road[i] = 1; } v.routes[b].paved = o.routes[a].paved = paved; this.changed = true; },
    routeOpen(a, b) { const r = this.villages[a].routes; return !!(r && r[b] && r[b].open); },
    keepRoutes(k) { const v = this.villages[k]; for (const j in v.routes) { const r = v.routes[j], o = this.villages[j]; if (!r.open) { if (this.time - r.at > DAY * 12) delete v.routes[j]; continue; } if (!this.crowd(+j) || this.atWar(k, +j) || this.time - r.at > DAY * 9) { delete v.routes[j]; if (o.routes) delete o.routes[k]; if (this.crowd(+j)) this.say(`The trade route between ${v.name} and ${o.name} is empty now.`); } else if (k < +j && (this.tidyAt || 0) < this.time) { this.tidyAt = this.time + DAY; this.layTrail(k, +j); } } },
  });

  const P = S.Sim.prototype, price = P.price, rule = P.rule, wage = P.wage, start = P.start, finish = P.finish, daily = P.daily, hunt = P.finishHunt;
  P.price = function (v, here, good) { const g = S.GOODS[good], t = v.trend ? v.trend[good] || 1 : 1; if (!g) return clamp(price.call(this, v, here, good) * t, 0.3, 6); return clamp(g.base * (g.want * here + 2) / ((v[good] || 0) + 2), g.base * 0.35, g.base * 3) * t * Math.sqrt(v.level ?? 1); };
  P.rule = function (k, here, boss) { this.feelPrices(k, here); this.shop(k, here); this.careers(k); this.keepRoutes(k); rule.call(this, k, here, boss); };
  // Work is paid by what it brings: a scarce good means a better day for those who make it.
  P.wage = function (p, what) { const was = p.coins, v = this.villages[p.village]; wage.call(this, p, what); const got = p.coins - was; if (got > 0 && v.trend && OUT[p.trade]) { const more = Math.min(v.gold, got * clamp((v.trend[OUT[p.trade]] || 1) - 1, -0.4, 0.8)); p.coins += more; v.gold -= more; } if (S.TRADES[p.trade] && v.earn) v.earn[p.trade] = (v.earn[p.trade] || 0.5) * 0.97 + Math.max(0, p.coins - was) * 0.03; };
  P.start = function (p, what) {
    const v = this.villages[p.village]; if (what === 'weave') { if ((v.fibre || 0) < 2) return false; const g = p.home !== null && this.pieced(p.home) ? this.toPost(p, p.home, 1.4, 2.6) : this.toPost(p, this.world.index(v.x, v.z), 1.6, 4); if (!g) return false; p.task = { what, path: g.path, goal: g.goal, left: 9 / (1 + this.craft(p, what) * 0.6), reason: '', since: this.time }; return true; }
    if (!start.call(this, p, what)) return false; if (p.tool > 0 && S.JOB_SKILL[what]) { p.task.left *= 0.86; p.tool--; } return true;                                        // a tool of one's own
  };
  P.finish = function (p) {
    const t = p.task, v = this.villages[p.village], good = 1 + this.craft(p, t.what) * 0.5; if (t.what === 'weave') { p.task = null; this.practise(p, 'weave'); if (v.fibre >= 2) { v.fibre -= 2; v.cloth = (v.cloth || 0) + 2 * good; const pay = Math.min(v.gold * 0.2, 1.1 * good * (v.trend ? v.trend.cloth : 1)); v.gold -= pay; p.coins += pay; if (v.earn) v.earn.weaver = (v.earn.weaver || 0.5) * 0.97 + pay * 0.03; } return; }
    if (t.what === 'forge' && v.ore < 1 && v.ore !== undefined) { v.tools = (v.tools || 0) - 1.6 * good; } else if (t.what === 'forge' && v.ore >= 1) { v.ore--; v.tools = (v.tools || 0) + good; }              // without ore a smith can only mend
    finish.call(this, p); if (v.tools < 0) v.tools = 0; if (t.what === 'mine') v.ore = Math.min(80, (v.ore || 0) + (t.other !== undefined ? 2 : 0.8) * good); else if (t.what === 'gather' && this.obj[t.goal] === S.OBJ.FARM) v.fibre = Math.min(80, (v.fibre || 0) + 0.8); else if (t.what === 'tend') v.fibre = Math.min(80, (v.fibre || 0) + 0.35);
  };
  P.finishHunt = function (p, id) { const v = this.villages[p.village], was = v.food; hunt.call(this, p, id); if (v.food > was) v.fibre = Math.min(80, (v.fibre || 0) + (v.food - was) * 0.35); };
  P.daily = function (p, options) { const v = this.villages[p.village]; if (p.age >= 14 && v.fibre >= 3) options.push(['weave', (v.cloth || 0) < this.crowd(p.village) * 0.8 ? (p.trade === 'weaver' ? 0.42 : 0.14) : 0, 'people need something to wear']); daily.call(this, p, options); };
})();
