// Peoples among each other: what they think of one another, chiefs, agreements, wars, colonies and mixed families.
(() => {
  const S = Sandbox, DAY = 60;
  const near = (p, x, z) => Math.hypot(p.x - x, p.z - z), pick = l => l[Math.floor(Math.random() * l.length)], many = r => S.RACES[r].plural.toLowerCase();
  // How each people feels about the others before anything has happened (-100 to 100). Experience changes it.
  const FIRST = { 'Elf+Human': 15, 'Dwarf+Human': 20, 'Human+Orc': -18, 'Dwarf+Elf': -12, 'Elf+Orc': -28, 'Dwarf+Orc': -20 };
  const PAIRS = {}; for (const k in FIRST) { const [a, b] = k.split('+'); (PAIRS[a] ||= {})[b] = (PAIRS[b] ||= {})[a] = FIRST[k]; }
  S.firstFeeling = (a, b) => a === b ? 35 : PAIRS[a] && PAIRS[a][b] || 0;
  // What strikes someone when they first meet another people.
  const MEET = {
    Human: 'They are neither tall nor short, and they ask about everything.', Elf: 'So tall, with pointed ears, and they speak of trees like friends.',
    Dwarf: 'They barely reach my chest, yet they could carry a house.', Orc: 'Green skin, tusks, and a voice like thunder.',
  };
  S.GREET = { Human: ['You humans never sit still!', 'What do humans dream of?'], Elf: ['Is it true elves live 200 years?', 'You elves walk so quietly.'], Dwarf: ['Show me your forge, dwarf!', 'How deep do dwarves dig?'], Orc: ['Do those tusks hurt?', 'I did not expect a friendly orc.'] };
  // Children of two peoples carry something of both.
  const TRACE = { Human: {}, Elf: { height: 1, legs: 1, ears: 'pointed' }, Dwarf: { height: -1, legs: -2, shoulders: 2 }, Orc: { muscle: 2, shoulders: 1, skin: 8 } };
  S.feeling = v => v >= 50 ? 'loves them' : v >= 15 ? 'trusts them' : v > -15 ? 'is unsure of them' : v > -50 ? 'is wary of them' : 'hates them';
  S.PACTS = { none: 'No agreement', trade: 'Trade deal', alliance: 'Alliance', war: 'War' };

  Object.assign(S.Sim.prototype, {
    // --- what one person thinks of a people ---
    view(p, race) { return p.views && p.views[race] !== undefined ? p.views[race] : S.firstFeeling(p.race, race) * 0.6; },
    learn(p, race, change) { if (p.race === race && change < 0) change *= 0.4; (p.views ||= {})[race] = S.clamp(this.view(p, race) + change, -100, 100); },
    meet(p, o) {
      if (p.race === o.race || (p.met ||= []).includes(o.race)) return;
      p.met.push(o.race); this.remember(p, `I met ${o.race === 'Elf' || o.race === 'Orc' ? 'an' : 'a'} ${o.race.toLowerCase()} for the first time: ${o.name}. ${MEET[o.race]}`);
    },

    // --- agreements between two villages: none, trade, alliance or war ---
    key(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; },
    pact(a, b) { const p = this.pacts[this.key(a, b)]; return p ? p.kind : 'none'; },
    atWar(a, b) { return a !== b && this.pact(a, b) === 'war'; },
    say(text) { this.log(text); this.record(text); this.news = text; },
    tell(k, text) { for (const p of this.people) if (p.village === k && p.age >= 6) this.remember(p, text); },
    agree(a, b, kind, why) {
      if (a === b || this.pact(a, b) === kind) return false;
      const A = this.villages[a], B = this.villages[b], old = this.pact(a, b);
      if (kind === 'none') delete this.pacts[this.key(a, b)]; else this.pacts[this.key(a, b)] = { kind, since: this.time, why: why || '' };
      if (old === 'war') { this.armies = this.armies.filter(r => { if (!((r.from === a && r.to === b) || (r.from === b && r.to === a))) return true; this.disband(r); return false; }); this.truce[this.key(a, b)] = this.time + DAY * 9; }
      if (kind === 'war') { delete this.treaties[this.key(a, b)]; A.rel[b] = B.rel[a] = Math.min(-60, this.relation(a, b)); this.say(`${A.name} declared war on ${B.name}${why ? `: ${why}` : ''}.`); this.tell(a, `We are at war with ${B.name}.`); this.tell(b, `${A.name} declared war on us.`); this.musterAt[a] = this.time; }
      else if (kind === 'alliance') { A.rel[b] = B.rel[a] = Math.max(60, this.relation(a, b)); this.say(`${A.name} and ${B.name} formed an alliance${why ? `: ${why}` : ''}.`); this.tell(a, `${B.name} is our ally now.`); this.tell(b, `${A.name} is our ally now.`); }
      else if (kind === 'trade') { A.rel[b] = B.rel[a] = Math.max(20, this.relation(a, b)); this.say(`${A.name} and ${B.name} signed a trade agreement${why ? `: ${why}` : ''}.`); }
      else if (old === 'war') { A.rel[b] = B.rel[a] = Math.max(-15, this.relation(a, b)); this.say(`${A.name} and ${B.name} made peace${why ? `: ${why}` : ''}.`); this.tell(a, `The war with ${B.name} is over.`); this.tell(b, `The war with ${A.name} is over.`); }
      else this.say(`${A.name} and ${B.name} ended their agreement${why ? `: ${why}` : ''}.`);
      return true;
    },

    // Why two chiefs agree, read from how things really stand between their villages.
    reasonToTrade(a, b) {
      const need = k => { const v = this.villages[k], here = this.crowd(k); return [['food', this.price(v, here, 'food')], ['wood', this.price(v, here, 'wood')], ['gold', 14 / (v.gold + 6)]].sort((x, y) => y[1] - x[1])[0][0]; }, x = need(a), y = need(b), A = this.villages[a].name, B = this.villages[b].name;
      return x === y ? `both need ${x}` : `${A} needs ${x} and ${B} needs ${y}`;
    },
    reasonToAlly(a, b) {
      const foe = this.villages.findIndex((v, k) => k !== a && k !== b && this.crowd(k) && this.relation(a, k) < -15 && this.relation(b, k) < -15); if (foe >= 0) return `both fear ${this.villages[foe].name}`;
      const A = this.villages[a], B = this.villages[b]; if (A.race !== B.race && this.people.some(p => (p.village === a || p.village === b) && (p.race === A.race ? p.mixed === B.race : p.race === B.race && p.mixed === A.race))) return `families of ${many(A.race)} and ${many(B.race)} brought them together`;
      return A.race === B.race ? `${many(A.race)} stand together` : 'years of fair trade built trust';
    },

    // --- chiefs ---
    chief(k) {
      const v = this.villages[k], now = this.people.find(p => p.id === v.chief && p.village === k); if (now) return now;
      let best = null, top = -1;
      for (const p of this.people) if (p.village === k && p.age >= 18) { const s = this.leaderScore(v, p); if (s > top) { top = s; best = p; } }
      if (best) { const first = v.chief === undefined; v.chief = best.id; this.remember(best, `The people of ${v.name} chose me as ${this.leaderTitle(best).toLowerCase()}.`); if (!first) this.log(`${best.name} is the new ${this.leaderTitle(best).toLowerCase()} of ${v.name}.`); }
      return best;
    },
    fighters(k) { return this.people.filter(p => p.village === k && p.age >= 18 && p.age < S.RACES[p.race].life + 5 && p.health > 60 && !p.order); },

    // Twice a day each village holds a council, and its chief decides.
    councils() {
      let held = false; this.villages.forEach((v, k) => {
        if (held || this.time < (v.council || 0)) return; held = true;                 // one council at a time, so big worlds do not stutter
        v.council = this.time + 24 + Math.random() * 14;
        const here = this.crowd(k); if (!here) return; this.leaveRuins(k, here); const boss = this.chief(k); if (!boss) return; this.rule(k, here, boss); this.grow(k, here); this.legislate(k, here, boss); this.lawDay(k); this.shipping(k, here); this.planFort(k, here); this.rethink(k, here, boss); this.assignTrades(k, here); this.trading(k, here, boss);
        const bold = (S.MINDS[boss.mind].raid * ((S.FOCUS[v.focus] || {}).raid ?? 1)), kind = (S.MINDS[boss.mind].social + S.MINDS[boss.mind].trade) * 0.4, wars = Object.values(this.pacts).filter(p => p.kind === 'war').length;
        this.villages.forEach((o, j) => {
          if (j === k) return; const there = this.crowd(j), key = this.key(k, j), far = near(v, o.x, o.z); if (!there) { delete this.pacts[key]; return; }
          if (far > 170 && !(v.lanes && v.lanes[j])) return; if (this.neighbourly(k, j, boss)) return; if (this.settleBorder(k, j, boss)) return; const r = this.relation(k, j), pact = this.pact(k, j), gut = this.view(boss, o.race);
          // Without news, feelings slowly drift back to what the two peoples usually think of each other.
          this.villages[k].rel[j] = o.rel[k] = S.clamp(r + S.clamp(S.firstFeeling(v.race, o.race) + (v.mother === j || o.mother === k ? 40 : 0) + (far < 48 ? 30 : 0) - r, -1, 1), -100, 100);
          if (pact === 'war') { const tired = (this.time - this.pacts[key].since) / DAY; if (tired > 0.7 && this.odds(k, j) < 0.3 && this.relation(k, j) > -90 && Math.random() < 0.25 && !this.armies.some(a => this.key(a.from, a.to) === key)) { this.agree(k, j, 'none', `${v.name} saw it could not win`); return; } if (tired > 3 && Math.random() < tired * 0.05 && !this.armies.some(a => this.key(a.from, a.to) === key)) this.agree(k, j, 'none', 'both sides were tired of fighting'); return; }
          // Neighbours without an agreement quarrel now and then; it is worse between peoples who already distrust each other.
          const touch = this.neighbours(k, j) && !this.treaty(k, j);
          if (pact === 'none' && k < j && far < 110 && r < 12 && Math.random() < (0.08 + bold * 0.05 + (touch ? 0.08 : 0)) * (this.has(v, 'law') ? 0.5 : 1) * (this.treaty(k, j) ? 0.4 : 1)) { const cause = touch && Math.random() < 0.6 ? 'where the border lies' : pick(['hunting grounds', 'a stolen sheep', 'the best trees', 'a broken promise', 'an insult to the chief']); v.quarrel = o.quarrel = cause; this.relate(k, j, -12 + gut * 0.06); this.log(`${v.name} and ${o.name} quarrelled over ${cause}.`); return; }
          if (r < -36 && pact === 'none' && this.time > DAY * 4 && wars < 2 && !this.busy(k) && !this.busy(j) && this.time > (this.truce[key] || 0) && this.fighters(k).length >= 5 && this.warMakesSense(k, j, bold) && Math.random() < 0.12 + bold * 0.16) {
            if (!this.canReach(k, j)) { this.truce[key] = this.time + DAY * 20; return; }
             this.agree(k, j, 'war', gut < -35 ? `chief ${boss.name} never trusted ${many(o.race)}` : v.quarrel ? `it began with ${v.quarrel}` : 'too many raids'); return; }
          if (pact === 'none' && r >= 18 && Math.random() < 0.18 + kind * 0.2 + gut * 0.002) this.agree(k, j, 'trade', this.reasonToTrade(k, j));
          else if (pact === 'none' && r >= 5 && gut < -8 && Math.random() < 0.08) this.log(`Chief ${boss.name} of ${v.name} refused a trade agreement with ${o.name}: ${S.feeling(gut) === 'is unsure of them' ? 'not sure about' : 'does not trust'} ${many(o.race)}.`);
          else if (pact === 'trade' && r >= 52 && Math.random() < 0.15 + kind * 0.15) this.agree(k, j, 'alliance', this.reasonToAlly(k, j));
          else if ((pact === 'trade' && r < -5) || (pact === 'alliance' && r < 25)) this.agree(k, j, 'none', 'they stopped trusting each other');
          if (this.pact(k, j) === 'alliance' && o.food < there * 1.5 && v.food > here * 4 + 10) { const gift = Math.min(12, Math.floor(v.food / 4)); v.food -= gift; o.food += gift; this.relate(k, j, 6); this.log(`${v.name} sent ${gift} food to help ${o.name}.`); }
        });
        const enemies = this.villages.map((o, j) => j).filter(j => this.atWar(k, j) && this.crowd(j));
        if (enemies.length && !this.armies.some(a => a.from === k) && this.time > (this.musterAt[k] || 0) && enemies.some(j => this.odds(k, j) > 0.48)) this.muster(k, enemies.sort((a, b) => this.odds(k, b) - this.odds(k, a))[0]);
        if (here >= (v.focus === 'Growth' ? 13 : 17) + [0, 0, 8, 18, 30][v.rank] && v.food > 40 && v.wood > 22 && !enemies.length && this.time > (v.nextColony || 0) && this.villages.filter((o, j) => this.crowd(j)).length < 26 && this.people.length < 1700) { v.nextColony = this.time + (this.settle(k) ? DAY * 7 : DAY * 2); }
      });
    },

    busy(k) { return this.villages.some((o, j) => this.atWar(k, j)); },
    reachable(k, j) { const v = this.villages[k], o = this.villages[j], a = this.landAt(v.x, v.z), b = this.landAt(o.x, o.z); if (a && b && a !== b) return false; return !!this.route(v.x, v.z, i => Math.hypot(i % this.world.n - o.x, Math.floor(i / this.world.n) - o.z) < 3, 66000); },
    // Villages with an agreement visit each other. That is how friendships, and families, begin between peoples.
    hostFor(p) { const l = this.villages.map((o, j) => j).filter(j => j !== p.village && ['trade', 'alliance'].includes(this.pact(p.village, j)) && !(this.law(this.villages[j], 'closed') && this.pact(p.village, j) !== 'alliance') && this.crowd(j) && near(p, this.villages[j].x, this.villages[j].z) < 120); return l.length ? pick(l) : -1; },
    finishVisit(p, k) {
      p.nextVisit = this.time + 70; const fits = o => !p.partner && !o.partner && o.female !== p.female && o.age >= 18 && p.age >= 18 && Math.abs(o.age / S.RACES[o.race].life - p.age / S.RACES[p.race].life) < 0.25;
      const hosts = this.people.filter(o => o.village === k && !o.order && near(o, p.x, p.z) < 14 && o.age >= 14); if (!hosts.length) return;
      this.shareIdeas(p, k); if (!p.seen.includes(k)) p.seen.push(k); const o = hosts.sort((a, b) => (p.bonds[b.id] || 0) + (fits(b) ? 30 : 0) - (p.bonds[a.id] || 0) - (fits(a) ? 30 : 0))[0]; this.remember(p, `I visited ${this.villages[k].name} and spent the day with ${o.name}.`);
      const x = p.x, z = p.z; p.x = o.x; p.z = o.z; for (let t = 0; t < 3; t++) this.talk(p, o); p.x = x; p.z = z;       // a visit is a long talk
    },
    // The last people of a dying village look for a new home.
    leaveRuins(k, here) {
      const v = this.villages[k]; if (here > 2 || this.time < DAY * 5 || this.busy(k)) return; let best = -1, top = -1e9;
      this.villages.forEach((o, j) => { if (j === k || this.crowd(j) < 3 || this.atWar(k, j)) return; const s = this.relation(k, j) - near(v, o.x, o.z) * 0.6; if (s > top && this.reachable(k, j)) { top = s; best = j; } });
      if (best < 0) return; for (const p of this.people) if (p.village === k) { p.village = best; this.moved = (this.moved || 0) + 1; p.home = null; p.task = null; this.remember(p, `${v.name} was empty, so I moved to ${this.villages[best].name}.`); } this.log(`The last people of ${v.name} moved to ${this.villages[best].name}.`);
    },

    // --- war ---
    muster(from, to) {
      const v = this.villages[from], o = this.villages[to], ready = this.fighters(from).sort((a, b) => this.might(b) * (S.MINDS[b.mind].train + 1) - this.might(a) * (S.MINDS[a.mind].train + 1)), band = ready.slice(0, Math.max(3, Math.ceil(ready.length * 0.6)));
      this.musterAt[from] = this.time + 45;
      if (ready.length < 3) return false;
      const way = this.route(v.x, v.z, i => Math.hypot(i % this.world.n - o.x, Math.floor(i / this.world.n) - o.z) < 3, 66000);
      const army = { id: this.nextId++, from, to, way: way && way.path, phase: 'gather', start: this.time, size: band.length, quiet: 0 };
      if (!way && this.shipArmy(army, band)) { this.armies.push(army); for (const p of band) this.remember(p, `I went on board to fight ${o.name}.`); this.say(`${band.length} fighters of ${v.name} sail for ${o.name}.`); return true; }
      if (!way) { if (this.pact(from, to) === 'war') this.agree(from, to, 'none', 'there was no way to reach each other'); return false; }
      this.armies.push(army); for (const p of band) { p.thirst = Math.min(p.thirst, 25); p.order = { kind: 'war', army: army.id }; p.task = null; this.remember(p, `I marched to war against ${o.name}.`); }
      this.say(`${band.length} fighters of ${v.name} march on ${o.name}.`); return true;
    },
    disband(army) { for (const p of this.people) if (p.order && p.order.army === army.id) { if (p.aboard) { const s = this.ships.find(q => q.id === p.order.ship); p.order.army = 0; p.order.then = null; if (s) this.turnBack(s); } else { p.order = null; p.task = null; p.path = null; } } },
    armiesTick(dt) {
      for (const a of [...this.armies]) {
        const band = this.people.filter(p => p.order && p.order.army === a.id), v = this.villages[a.from], o = this.villages[a.to];
        if (!band.length || band.length < a.size * 0.4) { this.disband(a); this.armies.splice(this.armies.indexOf(a), 1); if (a.phase === 'embark') { this.musterAt[a.from] = this.time + 80; continue; } this.say(`${o.name} beat back the fighters of ${v.name}.`); this.tell(a.to, `We defended ${o.name} against ${v.name}.`); this.musterAt[a.from] = this.time + 80; if (Math.random() < 0.45) this.agree(a.from, a.to, 'none', `${v.name} gave up`); continue; }
        if (a.phase === 'gather') { if (band.filter(p => near(p, v.x, v.z) < 6).length >= band.length * 0.75 || this.time - a.start > 22) { a.phase = 'march'; for (const p of band) p.path = null; } }
        else if (a.phase === 'embark') { if (!this.ships.some(s => s.tags.army === a.id && s.phase !== 'wait')) { a.phase = 'march'; a.start = this.time; } }
        else if (a.phase === 'siege') { if (!this.fortHolds(a.to)) a.phase = 'fight'; else this.siege(a, band, dt); }
        else if (a.phase === 'march') { if (band.some(p => near(p, o.x, o.z) < 30 && this.insideFort(o, this.world.index(Math.round(p.x), Math.round(p.z)), -3)) && this.fortHolds(a.to)) { a.phase = 'siege'; a.force = 0; this.say(`${v.name} lays siege to the fortress of ${o.name}.`); this.tell(a.to, `${v.name} stands before our walls.`); }
          else if (band.some(p => near(p, o.x, o.z) < 11)) { a.phase = 'fight'; this.say(`The battle of ${o.name} has begun.`); } else if (this.time - a.start > 150) { this.disband(a); this.armies.splice(this.armies.indexOf(a), 1); } }
        else {
          const resist = this.people.some(p => p.age >= 14 && p.health > 30 && this.atWar(p.village, a.from) && near(p, o.x, o.z) < 16);
          a.quiet = resist ? 0 : a.quiet + dt; if (a.quiet > 5) this.victory(a, band);
        }
      }
    },
    victory(a, band) {
      const v = this.villages[a.from], o = this.villages[a.to], left = this.people.filter(p => p.village === a.to), food = Math.floor(o.food * 0.6), gold = Math.floor(o.gold * 0.6);
      v.won = Math.min(4, (v.won || 0) + 1); o.won = Math.max(-2, (o.won || 0) - 1); this.bordersAt = 0; o.food -= food; v.food += food; o.gold -= gold; v.gold += gold; this.blasts.push({ x: o.x, z: o.z, t: 2, life: 2, size: 6, kind: 'dust' });
      for (const p of band) { p.strength = Math.min(100, p.strength + 6); this.remember(p, `We won the battle of ${o.name}.`); }
      if (left.length <= 3) { for (const p of left) { p.village = a.from; p.home = null; p.task = null; this.remember(p, `${o.name} fell. I live in ${v.name} now.`); } this.say(`${v.name} conquered ${o.name} and took in its last people.`); }
      else this.say(`${v.name} won the battle of ${o.name} and took ${food} food and ${gold} gold.`);
      this.armies.splice(this.armies.indexOf(a), 1); this.disband(a); this.agree(a.from, a.to, 'none', `${v.name} won`);
    },
    // Walk straight towards a point, around small obstacles. Returns the distance left.
    stepTo(p, x, z, dt, pace = 1) {
      const w = this.world, d = near(p, x, z), move = Math.min(d, dt * 3.4 * S.RACES[p.race].speed * S.bodyEffect(p).speed * pace), base = Math.atan2(z - p.z, x - p.x);
      if (d > 0.05) for (const turn of [0, 0.6, -0.6, 1.3, -1.3]) { const nx = p.x + Math.cos(base + turn) * move, nz = p.z + Math.sin(base + turn) * move; if (this.canStand(nx, nz) && Math.abs(w.heightAt(nx, nz) - w.heightAt(p.x, p.z)) < 0.4 + move * 2) { p.x = nx; p.z = nz; break; } }
      return d;
    },
    // The shared road starts at the village square: whoever is elsewhere walks there first. Null: no way on foot.
    joinRoad(p, v, way) {
      if (near(p, v.x, v.z) < 2) return way.slice(); const start = way.length ? way[0] : this.world.index(v.x, v.z), g = this.route(p.x, p.z, i => i === start, 66000);
      return g ? [...g.path, ...way.slice(1)] : null;
    },
    alongPath(p, dt) {
      const n = this.world.n; let move = dt * 3.4 * S.RACES[p.race].speed * S.bodyEffect(p).speed;
      // Pushed off the road, by a fight for instance: find a dry way back to it instead of cutting across water.
      if (p.path.length && near(p, p.path[0] % n, Math.floor(p.path[0] / n)) > 1.8) {
        const road = new Map(p.path.map((c, i) => [c, i])), g = this.route(p.x, p.z, i => road.has(i), 66000); if (!g) { p.path = []; p.order = null; return false; }
        p.path = [...g.path, ...p.path.slice(road.get(g.goal) + 1)];
      }
      while (p.path.length && move > 0) { const c = p.path[0], x = c % n, z = Math.floor(c / n), d = near(p, x, z); if (!this.walkable(c)) return false; if (d <= move) { p.x = x; p.z = z; move -= d; p.path.shift(); } else { p.x += (x - p.x) / d * move; p.z += (z - p.z) / d * move; move = 0; } }
      return true;
    },
    foeOf(p, reach) { let best = null, d = reach; for (const o of this.people) if (o.village !== p.village && !o.aboard && Math.abs(o.x - p.x) < d && o.age >= 14 && o.health > 22 && this.atWar(p.village, o.village) && (o.order || o.fighting > this.time || near(o, this.villages[o.village].x, this.villages[o.village].z) < 18)) { const e = near(o, p.x, p.z); if (e < d) { d = e; best = o; } } return best; },
    fight(p, foe, dt) {
      p.task = { what: 'fight', path: [], left: 9, other: foe.id, reason: `we are at war with ${this.villages[foe.village].name}` }; p.fighting = this.time + 2;
      // Everyone takes a place of their own around the opponent.
      const spot = near(p, foe.x + Math.cos(p.id * 2.4) * 0.8, foe.z + Math.sin(p.id * 2.4) * 0.8); if (spot > 0.25) this.stepTo(p, foe.x + Math.cos(p.id * 2.4) * 0.8, foe.z + Math.sin(p.id * 2.4) * 0.8, dt, spot > 3 ? 1.15 : 0.5);
      if (near(p, foe.x, foe.z) > 1.35) return;
      p.face = Math.atan2(foe.x - p.x, foe.z - p.z);
      if (Math.random() < dt * 1.3) {
        const own = this.villages[p.village], guard = near(p, own.x, own.z) < 18 ? this.survey(p.village).civic.tower || 0 : 0, hit = this.might(p) * (0.12 + Math.random() * 0.3) * (1 + guard * 0.2); foe.health -= hit; foe.cause = 'battle'; foe.fighting = this.time + 3; this.blasts.push({ x: foe.x, z: foe.z, t: 0.4, life: 0.4, size: 0.35, kind: 'dust' });
        if (foe.health <= 0 && Math.random() < 0.62) { foe.health = 10; foe.fighting = 0; foe.task = null; if (foe.order) foe.order = null; foe.fear = { x: p.x, z: p.z, until: this.time + 7 }; this.remember(foe, `${p.name} of ${this.villages[p.village].name} defeated me, but let me live.`); this.learn(foe, p.race, -8); return; }
        if (foe.health <= 0) { this.recall(p, 'danger', -20, null, { x: p.x, z: p.z }); this.remember(p, `I defeated ${foe.name} of ${this.villages[foe.village].name} in battle.`); p.strength = Math.min(100, p.strength + 3); for (const q of this.people) if (q.village === foe.village && ((q.bonds[foe.id] || 0) >= 40 || q.partner === foe.id)) this.learn(q, p.race, -25); }
      }
    },
    // Orders come before daily life. Returns true when the person is busy with one.
    obey(p, dt) {
      const o = p.order;
      if (!o) {                                             // defenders: fight if able, otherwise get the children away
        if (!this.armies.length || !this.armies.some(a => a.phase === 'fight' && near(p, this.villages[a.to].x, this.villages[a.to].z) < 30)) { if (p.task && p.task.what === 'fight') p.task = null; return false; }
        const foe = this.foeOf(p, 12); if (!foe) { if (p.task && p.task.what === 'fight') p.task = null; return false; }
        if (p.age >= 16 && p.health > 30 && p.age < S.RACES[p.race].life) { this.fight(p, foe, dt); return true; }
        p.task = null; p.fear = { x: foe.x, z: foe.z, until: this.time + 3 }; return false;
      }
      if (o.kind === 'sail') return this.sailing(p, o, dt);
      if (o.kind === 'settle') return this.travel(p, o, dt);
      const a = this.armies.find(q => q.id === o.army); if (!a) { p.order = null; p.task = null; return false; }
      if (p.health < 30) { p.order = null; p.task = null; p.fear = { x: p.x, z: p.z, until: 0 }; this.remember(p, 'I was wounded and left the battle.'); return false; }
      p.hunger = Math.min(p.hunger, 80); p.thirst = Math.min(p.thirst, 75);      // fighters carry food and water
      const from = this.villages[a.from], to = this.villages[a.to], foe = this.foeOf(p, a.phase === 'fight' ? 14 : 5); if (foe) { this.fight(p, foe, dt); return true; }
      p.task = { what: 'march', path: [0], left: 9, reason: `we are at war with ${to.name}` };
      if (a.phase === 'siege') { p.face = Math.atan2(to.x - p.x, to.z - p.z); p.fighting = this.time + 0.5; if (!this.insideFort(to, this.world.index(Math.round(p.x), Math.round(p.z)), -3)) { if (p.path) this.alongPath(p, dt); } else p.task = { what: 'fight', path: [], left: 9, reason: 'the walls must fall' }; return true; }
      if (a.phase === 'gather') { if (!p.path) { const g = this.route(p.x, p.z, i => Math.hypot(i % this.world.n - from.x, Math.floor(i / this.world.n) - from.z) < 3.5, 60000); p.path = g ? g.path : []; } this.alongPath(p, dt); }
      else if (a.phase === 'march' || a.phase === 'embark') { if (!p.path && a.phase === 'embark') return true; if (!p.path) { p.path = this.joinRoad(p, from, a.way); p.lag = Math.random() * 3; if (!p.path) { p.order = null; p.task = null; return false; } } if ((p.lag -= dt) <= 0) this.alongPath(p, dt); }
      else this.stepTo(p, to.x + Math.sin(p.id) * 3, to.z + Math.cos(p.id) * 3, dt);
      return true;
    },

    // --- colonies ---
    // A good place for a new village: flat, roomy, with water, and not too close to others.
    findSite(k, x0, z0) {
      const v = this.villages[k], w = this.world; this.route(v.x, v.z, () => false, 66000); const round = this.round; let best = null, top = -1e9;
      for (let t = 0; t < 700; t++) {
        const a = Math.random() * 6.283, r = 26 + Math.random() * 60, x = Math.round(x0 ?? v.x + Math.cos(a) * r), z = Math.round(z0 ?? v.z + Math.sin(a) * r); if (x < 6 || z < 6 || x > 250 || z > 250) continue;
        const i = w.index(x, z); if (this.mark[i] !== round || !this.buildable(i)) { if (x0 !== undefined) break; continue; }
        const gap = Math.min(...this.villages.map((o, j) => this.crowd(j) ? near(o, x, z) : 99)); if (gap < 34 && x0 === undefined) continue;
        let water = 0; for (let b = -9; b <= 9; b += 3) for (let c = -9; c <= 9; c += 3) if (this.fresh[w.index(S.clamp(x + b, 0, 256), S.clamp(z + c, 0, 256))]) water = 1;
        const s = gap * 0.3 - near(v, x, z) * 0.25 - this.steep(x, z, 6) * 4 + water * 16; if (s > top) { top = s; best = { x, z }; } if (x0 !== undefined) break;
      }
      return best;
    },
    // The player points at a place. The settlers look for the best spot around it, and for a way: on foot, by ship, or on a raft. why: what makes it impossible.
    pointedSite(k, x, z) {
      const v = this.villages[k], w = this.world, n = w.n, free = this.people.filter(p => p.village === k && p.age >= 16 && p.age < S.RACES[p.race].life * 0.7 && !p.order && p.health > 40 && p.id !== v.chief).length;
      if (free < 2) return { why: `Only ${free === 1 ? 'one adult' : 'nobody'} of ${v.name} is free and healthy enough to go. It takes two, and the chief stays.` };
      this.route(v.x, v.z, () => false, 66000); const round = this.round, spots = []; let dry = 0, tight = null;
      this.area(x, z, 12, (i, d) => { const a = i % n, b = Math.floor(i / n); if (a < 6 || b < 6 || a > 250 || b > 250 || w.heights[i] < w.water + 0.6 || w.river[i] || this.wall[i] || this.bridge[i] || this.obj[i] > S.OBJ.BUSH) return; dry++; const close = this.villages.find((o, j) => this.crowd(j) && near(o, a, b) < 16); if (close) { tight = close; return; } const hill = this.steep(a, b, 2); if (hill > 8) return; spots.push({ i, x: a, z: b, foot: this.mark[i] === round, s: d + hill * 1.2 }); });
      if (!dry) return { why: 'That is open water. Tap on land.' }; if (!spots.length) return { why: tight ? `That is too close to ${tight.name}. A new village needs land of its own.` : 'That is all cliffs. People need a little ground to stand on.' };
      spots.sort((a, b) => a.s - b.s); const foot = spots.find(q => q.foot); if (foot && foot.s < spots[0].s + 8) return { onFoot: foot };
      const port = this.portFor(k); if (port) for (const q of spots.filter((_, j) => j % 4 === 0).slice(0, 8)) { const land = this.landing(q.x, q.z, this.sea[port.sea], 9000), way = land && this.seaWay(port.sea, land.sea); if (way) return { bySea: { x: q.x, z: q.z, land, way } }; }
      return foot ? { onFoot: foot } : { why: `There is no way from ${v.name} to that place, neither on foot nor over the sea.` };
    },
    // The harbour, or for want of one the nearest shore, where a raft can be put to water.
    portFor(k) { const port = this.portOf(k); if (port) return port; const v = this.villages[k], n = this.world.n, g = this.route(v.x, v.z, i => this.waterBy(i, 4.5) >= 0, 20000); return g ? { i: g.goal, x: g.goal % n, z: Math.floor(g.goal / n), sea: this.waterBy(g.goal, 4.5), raft: true } : null; },
    settle(k, x, z) {
      const v = this.villages[k]; let onFoot, bySea; if (x === undefined) { onFoot = this.findSite(k); bySea = !onFoot || Math.random() < 0.5 ? this.findSeaSite(k) : null; }
      else { const plan = this.pointedSite(k, x, z); if (plan.why) { this.noSettle = plan.why; return null; } onFoot = plan.onFoot; bySea = plan.bySea; } const site = bySea || onFoot; if (!site) return null;
      const all = this.people.filter(p => p.village === k && p.age >= 16 && p.age < S.RACES[p.race].life * 0.7 && !p.order && p.health > (x === undefined ? 60 : 40) && p.id !== v.chief), team = [];
      for (const p of all.sort((a, b) => S.MINDS[b.mind].explore - S.MINDS[a.mind].explore)) { if (team.length >= Math.min(6, this.crowd(k) * 0.4)) break; if (team.includes(p)) continue; team.push(p); const q = all.find(o => o.id === p.partner); if (q && !team.includes(q)) team.push(q); }
      if (team.length < 2 || (x === undefined && team.length < 4)) return null;
      const way = bySea ? { path: site.land.way } : this.route(v.x, v.z, i => i === this.world.index(site.x, site.z), 66000); if (!way) return null;
      const trip = this.nextId++, food = Math.min(24, Math.floor(v.food * 0.5)), wood = Math.min(16, Math.floor(v.wood * 0.5)); v.food -= food; v.wood -= wood;
      this.trips.push({ id: trip, from: k, x: site.x, z: site.z, food, wood, way: way.path, start: bySea ? Infinity : this.time });
      const kids = this.people.filter(p => p.village === k && p.age < 16 && !p.order && p.parents.some(id => team.some(t => t.id === id))).slice(0, 3);
      for (const p of [...team, ...kids]) { if (!bySea) p.order = { kind: 'settle', trip }; p.task = null; p.path = null; this.remember(p, `I left ${v.name} to found a new village.`); }
      if (bySea) this.shipSettlers(k, site, [...team, ...kids], trip);
      this.say(`${team.length + kids.length} settlers ${bySea ? 'sailed from' : 'left'} ${v.name} to found a colony${bySea ? ' across the sea' : ''}.`); return site;
    },
    travel(p, o, dt) {
      const t = this.trips.find(q => q.id === o.trip); if (!t) { p.order = null; p.task = null; return false; }
      p.hunger = Math.min(p.hunger, 75); p.thirst = Math.min(p.thirst, 70); p.task = { what: 'settle', path: [0], left: 9, reason: 'a new land is waiting' };
      if (!p.path) { p.path = this.joinRoad(p, this.villages[t.from], t.way); if (!p.path) { p.order = null; p.task = null; return false; } }
      this.alongPath(p, dt); if (near(p, t.x, t.z) < 2.5) o.there = true; return true;
    },
    tripsTick() {
      for (const t of [...this.trips]) {
        const team = this.people.filter(p => p.order && p.order.trip === t.id), there = team.filter(p => p.order.there);
        if (!team.length || (!there.length && this.time - t.start > 200)) { for (const p of team) { p.order = null; p.task = null; } this.trips.splice(this.trips.indexOf(t), 1); continue; }
        if (there.length < Math.max(1, team.length * 0.6)) continue;
        const old = this.villages[t.from], v = this.addVillage(t.x, t.z, { race: old.race, size: 0, focus: old.focus, colony: t.from }); this.trips.splice(this.trips.indexOf(t), 1);
        for (const p of team) { p.order = null; p.task = null; p.path = null; if (v) { p.village = this.villages.length - 1; p.home = null; this.remember(p, `We founded ${v.name}. This is home now.`); } }
        if (!v) { old.food += t.food; old.wood += t.wood; continue; }
        const k = this.villages.length - 1; v.food = t.food; v.wood = t.wood; v.gold = 4; v.knowledge = old.knowledge * 0.6; v.tech = [...old.tech]; v.mother = t.from; v.nextColony = this.time + DAY * 8; v.rel[t.from] = old.rel[k] = 70; this.pacts[this.key(k, t.from)] = { kind: 'alliance', since: this.time, why: `${v.name} is a colony of ${old.name}` };
        if (!this.route(t.x, t.z, j => this.drinkable(j), 700)) this.addSpring(t.x + 3, t.z + 3);
        this.say(`${v.name} was founded as a colony of ${old.name}.`);
      }
    },

    // --- families across villages and peoples ---
    // A couple from two villages moves in together, where there is more food.
    joinHomes(a, b) {
      if (a.village === b.village) return; const food = p => this.villages[p.village].food / (this.crowd(p.village) + 1), mover = food(a) < food(b) ? a : b, stay = mover === a ? b : a, was = mover.village;
      mover.village = stay.village; mover.home = stay.home; mover.task = null; this.remember(mover, `I moved to ${this.villages[stay.village].name} to live with ${stay.name}.`); this.relate(was, stay.village, 10);
    },
    heritage(child, mother, father) {
      if (mother.race === father.race && !mother.mixed && !father.mixed) return;
      const other = child.race === mother.race ? (father.race !== child.race ? father.race : father.mixed || mother.mixed) : mother.race; if (!other || other === child.race) return;
      child.mixed = other; const mine = TRACE[child.race], trace = TRACE[other], b = {}; for (const k of ['height', 'legs', 'shoulders', 'muscle']) { const v = S.clamp((child.body && child.body[k] || 0) + (trace[k] || 0) - (mine[k] || 0), -4, 4); if (v) b[k] = v; }
      if (trace.ears) b.ears = trace.ears; else if (child.race === 'Elf') b.ears = Math.random() < 0.5 ? 'pointed' : 'round'; if (trace.skin !== undefined) b.skin = trace.skin; child.body = { ...(child.body || {}), ...b };
      child.views = { [child.race]: 40, [other]: 40 }; child.met = [other]; this.relate(mother.village, father.village, 4);
    },
    politicsTick(dt) { this.councils(); if (this.armies.length) this.armiesTick(dt); if (this.trips.length) this.tripsTick(); if (this.ships.length || this.time > this.rescueAt) this.shipsTick(dt); if (this.time > this.bordersAt) { this.bordersAt = this.time + 15; this.drawBorders(); } },
  });
})();
