// Private business: who owns the mills and taverns, who works there, what they earn, and what happens when it goes wrong.
// Money goes round: villages and customers pay firms, firms pay wages, owners keep the profit, and everyone pays taxes.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp;
  // job: the work done there. buyer: who pays, the village (for goods it uses) or its people (for services). worth: gold per piece of work.
  S.FIRMS = {
    sawmill: { job: 'saw', buyer: 'village', worth: 1.5, price: 6 }, mine: { job: 'mine', buyer: 'village', worth: 1.7, price: 8 }, smithy: { job: 'forge', buyer: 'village', worth: 1.9, price: 8 },
    mill: { job: 'serve', buyer: 'people', worth: 1.3, price: 7 }, market: { job: 'serve', buyer: 'people', worth: 1.7, price: 10 }, tavern: { job: 'serve', buyer: 'people', worth: 1.5, price: 7 }, healer: { job: 'serve', buyer: 'people', worth: 1.4, price: 7 }, bath: { job: 'serve', buyer: 'people', worth: 1.2, price: 7 }, workshop: { job: 'serve', buyer: 'village', worth: 2.4, price: 14 },
  };
  Object.assign(S.Sim.prototype, {
    firmAt(k, cell) { return (this.villages[k].firms || []).find(f => f.at === cell); },
    // How prices as a whole stand: more gold in people's hands makes everything dearer.
    level(v) { return v.level ?? 1; },
    // Work at the place that hired me.
    ownPost(p) { return p.firm !== undefined && this.pieced(p.firm) ? this.firmAt(p.village, p.firm) : null; },
    // A piece of work was done at a post: the firm has something to sell.
    sold(p, t) { const cell = t.other, f = typeof cell === 'number' && this.firmAt(p.village, cell); if (f) f.made = (f.made || 0) + 1; },
    // Once per council.
    trading(k, here, boss) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k), grown = folk.filter(p => p.age >= 16), s = this.survey(k), firms = v.firms ||= [], hard = v.crisis && this.time < v.crisis.until; if (here < 5) { v.firms = []; return; }
      // Prices in general follow the money people hold.
      const money = grown.reduce((t, p) => t + p.coins, 0) + firms.reduce((t, f) => t + Math.max(0, f.cash), 0), was = this.level(v); v.level = clamp(was + (clamp(Math.sqrt(money / Math.max(1, grown.length) / 5), 0.6, 2.8) - was) * 0.22, 0.6, 2.8); v.wage = clamp(v.wage ?? 0.7, 0.25, 4);
      // Owners who died or left hand over to family; without family the village sells it again.
      for (const f of [...firms]) {
        if (!this.pieced(f.at) || S.CIVIC_NAME[this.obj[f.at]] !== f.kind) { this.closeFirm(k, f, `the ${S.CIVIC[f.kind].label} was destroyed`); continue; } const o = this.byId(f.owner); if (o && o.village === k) continue;
        const old = this.person(f.owner), heir = old && grown.find(p => (p.parents.includes(old.id) || p.id === old.partner || (old.loves || []).includes(p.id)) && p.id !== old.id); if (heir) { f.owner = heir.id; this.remember(heir, `I took over the ${S.CIVIC[f.kind].label} of ${old.name}.`); } else { v.gold += Math.max(0, f.cash); firms.splice(firms.indexOf(f), 1); }
      }
      // Somebody with savings buys a post and becomes its owner.
      if (this.age(v) >= 1 && !hard) { const free = (s.works || []).filter(([id, i]) => S.FIRMS[id] && !firms.some(f => f.at === i)); if (free.length) { const [id, i] = free[Math.floor(Math.random() * free.length)], cost = S.FIRMS[id].price * Math.sqrt(this.level(v)), buyer = grown.filter(p => p.coins >= cost && !p.order && !firms.some(f => f.owner === p.id)).sort((a, b) => b.coins * (b.mind === 'Trader' ? 1.6 : 1) * (1 + b.traits.diligent * 0.2) - a.coins * (a.mind === 'Trader' ? 1.6 : 1) * (1 + a.traits.diligent * 0.2))[0];
        if (buyer) { buyer.coins -= cost; buyer.firm = i; v.gold += cost * 0.6; firms.push({ at: i, kind: id, owner: buyer.id, cash: cost * 0.4, since: this.day, made: 0, owed: 0, earned: 0 }); this.remember(buyer, `I opened my own business: the ${S.CIVIC[id].label} of ${v.name}.`); buyer.life.push({ day: this.day, text: `I opened my own business: the ${S.CIVIC[id].label} of ${v.name}.` }); this.log(`${buyer.name} opened a business in ${v.name}: the ${S.CIVIC[id].label}.`); } } }
      // Sales, wages, profit.
      const purse = grown.filter(p => p.coins > 1).sort(() => Math.random() - 0.5); let turn = 0, idle = grown.filter(p => p.firm === undefined && !p.order && p.id !== v.chief && !firms.some(f => f.owner === p.id)), open = 0; for (const p of grown) if (p.firm !== undefined && !firms.some(f => f.at === p.firm)) p.firm = undefined;
      for (const f of firms) {
        const F = S.FIRMS[f.kind], staff = grown.filter(p => p.firm === f.at), size = 2 + Math.floor(here / 30), each = F.worth * this.level(v) * (hard ? 0.7 : 1); const done = Math.min(f.made, staff.length * 4 + 2), usual = Math.min(1, done / Math.max(1, staff.length * 1.6)); let due = (done + staff.length * 0.5) * each, got = 0; f.made = 0;
        if (F.buyer === 'village') { got = Math.min(due, v.gold * 0.3); v.gold -= got; } else { const fee = 0.4 * this.level(v); for (let q = 0; q < purse.length && got < due; q++) { const c = purse[turn++ % purse.length]; if (c.coins > fee + 0.3 && c.id !== f.owner) { const pay = Math.min(fee, due - got); c.coins -= pay; got += pay; } } }
        // Wages follow the work that was done, and nobody can be paid more than half on credit.
        const wage = Math.min(v.wage * (0.35 + usual * 0.65), (got * 0.75 + Math.max(0, f.cash) * 0.4) / Math.max(1, staff.length) + v.wage * 0.15), pay = wage * staff.length; f.cash += got - pay - 0.3 * this.level(v); for (const p of staff) p.coins += wage; f.income = Math.round(got * 10) / 10; f.staff = staff.length; const boss2 = this.byId(f.owner);
        if (f.cash > 5) { const share = (f.cash - 5) * 0.6; f.cash -= share; f.earned = (f.earned || 0) + share; if (boss2) boss2.coins += share * 0.55; for (const p of staff) p.coins += share * 0.45 / Math.max(1, staff.length);       // a good season is shared with those who did the work
          } if (f.cash < -1.5) f.owed++; else f.owed = Math.max(0, f.owed - 1);
        if (f.owed > 1 && staff.length > 1) { const out = staff.find(p => p.id !== f.owner) || staff[0]; out.firm = undefined; this.remember(out, `I lost my work at the ${S.CIVIC[f.kind].label}.`); } else if (f.owed < 1 && staff.length < size) { open += size - staff.length; const p = idle.sort((a, b) => a.coins - b.coins || b.skill.building - a.skill.building)[0]; if (p) { p.firm = f.at; idle = idle.filter(q => q !== p); if (Math.random() < 0.5) this.remember(p, `I found work at the ${S.CIVIC[f.kind].label}${boss2 && boss2 !== p ? ` of ${boss2.name}` : ''}.`); } }
        if (f.owed >= 5) { this.closeFirm(k, f, 'it could not pay its debts'); v.failed = (v.failed || 0) + 1; }
      }
      // Wages rise when hands are few, and fall when many look for work.
      v.wage = clamp(v.wage * (open > idle.length * 0.5 ? 1.07 : 0.99) * (hard ? 0.95 : 1), 0.45 * this.level(v), 1.8 * this.level(v)); v.hired = grown.length ? grown.filter(p => p.firm !== undefined).length / grown.length : 0;
      v.gini = gini(grown.map(p => p.coins)); v.failed = Math.max(0, (v.failed || 0) - 0.12); if (hard === false && v.crisis) { this.say(`${v.name} has recovered from its crisis.`); v.crisis = null; }
      // Things can go wrong all at once.
      const bread = this.price(v, here, 'food'), why = v.failed >= 1.8 ? 'too many businesses had failed' : bread > 2.6 * Math.sqrt(this.level(v)) && here > 9 ? 'bread cost more than people could pay' : this.level(v) > was * 1.18 && this.level(v) > 1.8 ? 'prices rose faster than wages' : v.poor && v.gold < 1 && firms.length > 2 ? 'the chest of the village was empty' : '';
      if (why && !v.crisis && this.time > (v.calmUntil || 0) && this.time > DAY * 8) { v.crisis = { until: this.time + DAY * (2 + Math.random() * 1.5), why, day: this.day }; v.calmUntil = this.time + DAY * 12; v.failed = 0; this.say(`Economic crisis in ${v.name}: ${why}.`); this.tell(k, `Hard times came to ${v.name}: ${why}.`); }
      // A kind or elected ruler helps those who have nothing.
      if ((v.crisis || v.gini > 0.55) && v.gold > 18 && ((boss.traits.kind || 0) > 0.1 || v.gov === 'council')) { const poor = grown.filter(p => p.coins < 1).slice(0, 12); if (poor.length > 1) { const give = Math.min(1.2, v.gold * 0.25 / poor.length); for (const p of poor) { p.coins += give; v.gold -= give; } if (Math.random() < 0.3) this.log(`${boss.name} of ${v.name} shared gold with the poor.`); } }
    },
    closeFirm(k, f, why) { const v = this.villages[k], o = this.byId(f.owner); v.firms.splice(v.firms.indexOf(f), 1); for (const p of this.people) if (p.village === k && p.firm === f.at) { p.firm = undefined; this.remember(p, `I lost my work: ${why}.`); } if (o) { this.remember(o, `My ${S.CIVIC[f.kind].label} went bankrupt: ${why}.`); o.life.push({ day: this.day, text: `My ${S.CIVIC[f.kind].label} had to close: ${why}.` }); } this.log(`The ${S.CIVIC[f.kind].label} of ${o ? o.name : 'its owner'} in ${v.name} closed: ${why}.`); },
    // How much hardship weighs on the mood of a village: the gap between rich and poor, and crises.
    hardship(v) { return clamp(((v.gini || 0) - 0.5) * 34, 0, 12) + (v.crisis ? 11 : 0); },
  });
  // 0: everyone has the same. 1: one person has it all.
  function gini(list) { const a = list.map(x => Math.max(0, x)).sort((x, y) => x - y), n = a.length, sum = a.reduce((x, y) => x + y, 0); if (n < 4 || sum < 1) return 0; let t = 0; a.forEach((x, i) => { t += (2 * (i + 1) - n - 1) * x; }); return t / (n * sum); }

  const add = (parent, tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; parent.append(e); return e; };
  // The screen "Money": every village side by side, and every business.
  S.showMoney = function (box, sim, go) {
    const live = sim.villages.map((v, k) => k).filter(k => sim.crowd(k)).sort((a, b) => sim.crowd(b) - sim.crowd(a)); if (!live.length) { add(box, 'p', 'Nobody lives here yet.', 'help'); return; }
    const hard = live.filter(k => sim.villages[k].crisis); for (const k of hard) add(box, 'p', `Crisis in ${sim.villages[k].name} since day ${sim.villages[k].crisis.day}: ${sim.villages[k].crisis.why}.`, 'alert');
    const wrap = add(box, 'div', '', 'scroller'), t = add(wrap, 'table'), h = add(add(t, 'thead'), 'tr'), b = add(t, 'tbody'); for (const c of ['Village', 'People', 'Gold', 'Food price', 'Prices', 'Wage', 'Hired', 'Rich and poor', 'Tax']) add(h, 'th', c);
    for (const k of live) { const v = sim.villages[k], r = add(b, 'tr'), n = add(add(r, 'td'), 'button', v.name, 'link'); n.addEventListener('click', () => go(v.name)); for (const c of [sim.crowd(k), Math.round(v.gold), sim.price(v, sim.crowd(k), 'food').toFixed(1), `${Math.round(sim.level(v) * 100)}%`, (v.wage || 0).toFixed(1), `${Math.round((v.hired || 0) * 100)}%`, (v.gini || 0) < 0.3 ? 'equal' : v.gini < 0.45 ? 'some gap' : v.gini < 0.6 ? 'wide gap' : 'a few own most', `${Math.round((v.tax || 0) * 100)}%`]) add(r, 'td', String(c)); }
    add(box, 'p', 'Prices: 100% is normal. More gold in people’s hands makes everything dearer. Hired: adults who work for somebody else’s business.', 'help');
    if (live.some(k => sim.villages[k].trend)) {
      add(box, 'h3', 'Goods and prices'); const w2 = add(box, 'div', '', 'scroller'), t2 = add(w2, 'table'), h2 = add(add(t2, 'thead'), 'tr'), b2 = add(t2, 'tbody'), all2 = ['food', 'wood', ...Object.keys(S.GOODS)]; add(h2, 'th', 'Village'); for (const g of all2) add(h2, 'th', S.GOODS[g] ? S.GOODS[g].label : g);
      for (const k of live) { const v = sim.villages[k], r = add(b2, 'tr'); add(r, 'td', v.name); for (const g of all2) { const q = v.trend ? v.trend[g] : 1; add(r, 'td', `${Math.floor(v[g] || 0)} at ${sim.price(v, sim.crowd(k), g).toFixed(1)}${q > 1.15 ? ' ↑' : q < 0.87 ? ' ↓' : ''}`); } }
      add(box, 'p', 'How much is in store, and what one piece costs in gold. ↑ scarce and getting dearer, ↓ more than people need. Ore becomes tools in a smithy, hides and flax become cloth.', 'help');
      add(box, 'h3', 'Trade routes'); let any = 0; for (const k of live) for (const [j, q] of Object.entries(sim.villages[k].routes || {})) if (q.open && k < +j && sim.villages[j]) { any++; const top = Object.entries(q.goods).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([g]) => S.GOODS[g] ? S.GOODS[g].label : g), r = add(box, 'button', '', 'event'); add(r, 'small', `Since day ${q.since}`); add(r, 'span', `${sim.villages[k].name} and ${sim.villages[j].name}: mostly ${top.join(' and ')}, ${Math.round(q.gold)} gold so far${q.paved ? ', on a paved road' : ''}.`); r.addEventListener('click', () => go(sim.villages[k].name)); } if (!any) add(box, 'p', 'None yet. A route opens when merchants travel between two places often enough.', 'help');
    }
    add(box, 'h3', 'Businesses'); const all = live.flatMap(k => (sim.villages[k].firms || []).map(f => ({ f, k }))).sort((a, b) => (b.f.earned || 0) - (a.f.earned || 0)); if (!all.length) add(box, 'p', 'None yet. They begin when a village enters the Bronze Age and somebody has saved enough gold.', 'help');
    for (const { f, k } of all.slice(0, 40)) { const o = sim.person(f.owner), r = add(box, 'button', '', 'event'); add(r, 'small', sim.villages[k].name); add(r, 'span', `${S.CIVIC[f.kind].label[0].toUpperCase() + S.CIVIC[f.kind].label.slice(1)} of ${o ? o.name : 'nobody'}: ${f.staff || 0} ${f.staff === 1 ? 'worker' : 'workers'}, has earned ${Math.round(f.earned || 0)} gold${f.owed ? ', in debt' : ''}.`); r.addEventListener('click', () => o && !o.dead ? go(o) : go(sim.villages[k].name)); }
  };
})();
