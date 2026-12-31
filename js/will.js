// What a person wants, at three distances: today, the coming days, and a whole life (the dream in minds.js).
// Also what they think is right, how they take the same news differently, whom they cannot stand, and what they learn from trying.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), R = Math.random;
  // Questions people disagree about. -1 to 1. [what it means to be against, for]
  S.VIEWS = { war: ['hates war', 'believes in strength'], open: ['wary of strangers', 'welcomes strangers'], share: ['keeps what they earn', 'thinks wealth should be shared'], old: ['wants new ways', 'holds to the old ways'], wild: ['thinks the land is there to be used', 'wants to protect nature'] };
  const FROM = { war: T => T.brave * 0.5 - T.kind * 0.45 - T.calm * 0.2, open: T => T.curious * 0.45 + T.kind * 0.4, share: T => T.kind * 0.6 - T.diligent * 0.2, old: T => T.calm * 0.25 - T.curious * 0.6, wild: T => T.kind * 0.25 + T.calm * 0.3 - T.diligent * 0.2 };
  // What an experience does to someone's views: [pattern, view, how much].
  // What each people is raised to believe, before life adds its own.
  S.ROOTS = { Human: { open: 0.12, share: -0.08, wild: -0.1, war: 0, old: -0.05 }, Elf: { wild: 0.38, old: 0.3, war: -0.18, open: 0, share: 0.12 }, Dwarf: { share: -0.25, old: 0.25, open: -0.15, wild: -0.25, war: 0.05 }, Orc: { war: 0.42, open: -0.15, wild: -0.05, share: 0.15, old: 0.1 } };
  const TEACHES = [
    [/^My (partner|child|friend) .*fell in battle/, 'war', -0.16], [/We won the battle/, 'war', 0.07], [/defeated me/, 'war', -0.07], [/raided us|declared war on us/, 'war', 0.05], [/raided us/, 'open', -0.08], [/The war with .* is over/, 'war', -0.04], [/^I visited|^I (sold|bought)/, 'open', 0.012], [/looked after me/, 'share', 0.05], [/stole .* from me/, 'share', -0.05], [/^I lost my work|went bankrupt/, 'share', 0.08],
    [/^I opened my own business/, 'share', -0.07], [/We discovered/, 'old', -0.003], [/great feast|festival/, 'old', 0.02], [/hunger drove|Hunger drove/, 'wild', -0.05], [/burning rock|carried me away/, 'wild', 0.05], [/for the first time: /, 'open', 0.03],
  ];
  // The same news, taken differently. Returns [feeling, how much, thought] or nothing.
  const TAKES = [
    [/We are at war with|declared war on us/, (p, T, O) => O.war > 0.25 ? ['joy', 12, 'At last we show them who we are.'] : T.brave < -0.2 ? ['fear', 26, 'I am afraid of what is coming.'] : O.war < -0.2 ? ['grief', 16, 'Nobody asked us whether we want this war.'] : ['anger', 8, 'Let us get it over with.']],
    [/The war with .* is over|is our ally now/, (p, T, O) => O.war > 0.35 ? ['anger', 9, 'We gave in too soon.'] : ['joy', 8 + Math.max(0, -O.war) * 12, 'Peace. I can breathe again.']],
    [/passed a law: (everyone trains|closed borders)/, (p, T, O) => (O.war - O.open) > 0.25 ? ['joy', 6, 'A law that keeps us safe.'] : (O.war - O.open) < -0.25 ? ['anger', 13, 'This law is not who we are.'] : null],
    [/passed a law: (free trade|all peoples are equal)/, (p, T, O) => O.open > 0.2 ? ['joy', 8, 'A good law. The world is bigger than us.'] : O.open < -0.25 ? ['anger', 12, 'Soon we will be strangers in our own home.'] : null],
    [/passed a law: (food rationing|care for the sick|school for all)/, (p, T, O) => O.share > 0.15 ? ['joy', 7, 'We look after each other.'] : O.share < -0.3 ? ['anger', 11, 'Why should I pay for others?'] : null],
    [/passed a law: (protected forest|hunting season)/, (p, T, O) => O.wild > 0.15 ? ['joy', 8, 'The forest was here before us.'] : O.wild < -0.25 ? ['anger', 10, 'Trees do not feed my family.'] : null],
    [/^We discovered/, (p, T, O) => O.old > 0.35 ? ['fear', 7, 'The old ways were good enough.'] : T.curious > 0.3 ? ['joy', 9, 'What else is there to find out?'] : null],
    [/raided us/, (p, T) => T.brave > 0.15 ? ['anger', 16, 'They will pay for this.'] : ['fear', 18, 'I no longer feel safe here.']],
    [/stole .* from me/, (p, T) => T.calm < -0.1 ? ['anger', 18, 'I will find out who it was.'] : T.kind > 0.3 ? ['grief', 6, 'They must have needed it more than I did.'] : null],
    [/There was an uprising/, (p, T, O) => p.traits.calm > 0.3 ? ['fear', 12, 'I only want quiet days.'] : ['joy', 5, 'It was high time.']],
    [/is a (town|city|great city) now/, (p, T, O) => O.old > 0.3 ? ['grief', 6, 'I miss the days when we knew everyone.'] : ['joy', 7, 'Look at what we have built.']],
  ];

  // Projects for the coming days. want: how much, 0 means no. step: the action that helps now. done / lost: how it ends.
  const best = p => S.TRADES[p.trade] && S.TRADES[p.trade].does[0], grownKid = (s, p) => (p.kids || []).map(id => s.byId(id)).find(c => c && c.age >= 4 && c.age < 17 && c.village === p.village);
  const single = (s, p, o) => o && !o.partner && !p.partner && o.age >= 18 && o.female !== p.female && Math.abs(o.age / S.RACES[o.race].life - p.age / S.RACES[p.race].life) < 0.3 && !p.parents.some(q => o.parents.includes(q)) && !p.parents.includes(o.id) && !o.parents.includes(p.id);
  const enemy = (s, p) => { let id = 0, low = -34; for (const k in p.bonds) { const b = p.bonds[k] + s.regard(p, +k) * 0.35; if (b < low) { const o = s.byId(+k); if (o && o.village === p.village && o.age >= 14) { low = b; id = o.id; } } } return id; };
  S.AIMS = {
    home: { days: 3, say: () => 'have a roof of my own', want: (s, p) => p.home === null ? 1.3 : 0, done: (s, p) => p.home !== null, step: (s, p) => s.villages[p.village].wood < 10 ? 'chop' : 'house' },
    court: { days: 5, say: (s, p, a) => `win the heart of ${a.name}`, want: (s, p) => p.partner || p.age > S.RACES[p.race].life * 0.6 ? 0 : 0.9 + Math.max(0, p.traits.kind) * 0.3, begin(s, p) { let o = null, top = 8; for (const k in p.bonds) if (p.bonds[k] > top) { const q = s.byId(+k); if (q && q.village === p.village && single(s, p, q)) { top = p.bonds[k]; o = q; } } return o && { who: o.id, name: o.name }; }, done: (s, p, a) => p.partner === a.who, lost: (s, p, a) => { const o = s.byId(a.who); return !o || (o.partner && o.partner !== p.id); }, step: () => 'talk',
      fail(s, p, a) { const o = s.byId(a.who), r = o && s.byId(o.partner); if (!r || r === p) return; s.remember(p, `${a.name} chose ${r.name}, not me.`); const f = s.feelings(p); f.grief = Math.min(100, f.grief + 24); if (p.traits.calm < 0.3) s.setRival(p, r, 'love'); } },
    learn: { days: 5, say: (s, p, a) => `get better at ${a.name}`, want: (s, p) => S.TRADES[p.trade] ? 0.55 + p.traits.diligent * 0.35 + (p.rival ? 0.3 : 0) : 0, begin(s, p) { const k = S.TRADES[p.trade].skill; return p.skill[k] > 88 ? null : { name: k, goal: p.skill[k] + 9 + 8 * (1 - p.skill[k] / 100) }; }, done: (s, p, a) => p.skill[a.name] >= a.goal, step: (s, p) => best(p) },
    save: { days: 6, say: (s, p, a) => `save ${a.goal} gold`, want: (s, p) => p.age < 18 ? 0 : 0.45 + (p.mind === 'Trader' ? 0.5 : 0) - (p.opin ? p.opin.share * 0.3 : 0), begin: (s, p) => ({ goal: Math.ceil(p.coins + 2 + p.coins * 0.25) }), done: (s, p, a) => p.coins >= a.goal, step: (s, p) => p.firm !== undefined ? 'serve' : s.villages[p.village].gold > 6 ? best(p) : 'mine' },
    revenge: { days: 3, say: (s, p, a) => `settle things with ${a.name}`, want: (s, p) => enemy(s, p) ? 0.5 - p.traits.kind * 0.6 - p.traits.calm * 0.5 : 0, begin(s, p) { const o = s.byId(enemy(s, p)); return o && { who: o.id, name: o.name }; }, done: (s, p, a) => a.met, lost: (s, p, a) => { const o = s.byId(a.who); return !o || o.village !== p.village; }, step: () => 'confront' },
    mend: { days: 3, say: (s, p, a) => `make peace with ${a.name}`, want: (s, p) => enemy(s, p) ? 0.35 + p.traits.kind * 0.7 + p.traits.calm * 0.3 : 0, begin(s, p) { const o = s.byId(enemy(s, p)); return o && { who: o.id, name: o.name }; }, done: (s, p, a) => a.met && p.bonds[a.who] > -8, lost: (s, p, a) => { const o = s.byId(a.who); return !o || o.village !== p.village || (a.tries || 0) > 2; }, step: () => 'confront' },
    teach: { days: 5, say: (s, p, a) => `teach ${a.name} what I know`, want: (s, p) => grownKid(s, p) ? 0.6 + p.traits.kind * 0.4 : 0, begin(s, p) { const c = grownKid(s, p); return { who: c.id, name: c.name, n: 0 }; }, done: (s, p, a) => a.n >= 3, lost: (s, p, a) => { const c = s.byId(a.who); return !c || c.village !== p.village; }, step: () => 'teach' },
    rise: { days: 6, say: () => 'win people over to my side', want: (s, p) => p.age >= 22 && (p.dream && p.dream.id === 'lead') && s.villages[p.village].chief !== p.id ? 1 : 0, begin: (s, p) => ({ from: s.standing(p) }), done: (s, p, a) => s.villages[p.village].chief === p.id || s.standing(p) > a.from + 45, step: (s, p) => p.id % 2 ? 'talk' : 'care' },
    feed: { days: 2, say: (s, p) => `see that nobody in ${s.villages[p.village].name} goes hungry`, want: (s, p) => { const v = s.villages[p.village], here = s.crowd(p.village); return v.food < here * 1.5 ? 0.7 + (p.traits.kind + p.traits.diligent) * 0.35 : 0; }, done: (s, p) => s.villages[p.village].food > s.crowd(p.village) * 3, step: (s, p) => p.id % 3 ? 'gather' : 'tend' },
    guard: { days: 4, say: (s, p) => `be ready to defend ${s.villages[p.village].name}`, want: (s, p) => s.busy(p.village) && p.age >= 16 ? 0.5 + p.traits.brave * 0.6 + (p.opin ? p.opin.war * 0.4 : 0) : 0, begin: (s, p) => ({ goal: Math.min(100, p.strength + 9) }), done: (s, p, a) => p.strength >= a.goal, step: () => 'train' },
    leave: { days: 3, say: (s, p, a) => `start again in ${a.name}`, want: (s, p) => p.age >= 18 && p.id !== s.villages[p.village].chief && !(p.kids || []).some(id => { const c = s.byId(id); return c && c.age < 14; }) ? clamp((40 - (p.mood ?? 60)) / 28, 0, 0.8) + s.outOfPlace(p) * 0.9 - 0.55 + p.traits.brave * 0.1 : 0,
      begin(s, p) { let to = -1, top = 0.15; s.villages.forEach((o, j) => { if (j === p.village || !s.crowd(j) || s.atWar(j, p.village) || near(o, p) > 120 || s.landAt(o.x, o.z) !== s.landAt(p.x, p.z)) return; const q = s.agrees(p, o.culture) - s.agrees(p, s.villages[p.village].culture) + ((o.mood || 55) - (s.villages[p.village].mood || 55)) / 60 + s.view(p, o.race) / 300 - near(o, p) / 300; if (q > top) { top = q; to = j; } }); return to < 0 ? null : { to, name: s.villages[to].name }; }, done: (s, p, a) => p.village === a.to, lost: (s, p, a) => !s.crowd(a.to) || s.atWar(a.to, p.village), step: () => 'leave' },
  };
  const ENDS = { court: ['I won the heart of', 'joy', 0], learn: ['I am better now at', 'joy', 8], save: ['', 'joy', 8], teach: ['I taught my child', 'joy', 14] };

  Object.assign(S.Sim.prototype, {
    // Views come from character, from the parents, and from the place where one grows up.
    opinions(p, mother, father) { const o = p.opin = {}; let k = 40; const c = this.villages[p.village] && this.villages[p.village].culture; for (const q in S.VIEWS) { const own = FROM[q](p.traits) + (S.hash(p.id, k++, 88) * 2 - 1) * 0.45, home = mother && mother.opin && father && father.opin ? (mother.opin[q] + father.opin[q]) / 2 : null; o[q] = clamp(home === null ? own * 0.8 + (S.ROOTS[p.race] || {})[q] * 0.8 + (c ? c[q] * 0.3 : 0) : home * 0.45 + own * 0.45 + (c ? c[q] * 0.25 : 0), -1, 1); } return o; },
    // -1 to 1: how far somebody's views fit another person's, or a village's.
    agrees(p, c) { if (!p.opin || !c) return 0; let far = 0; for (const q in p.opin) far += Math.abs(p.opin[q] - (c[q] || 0)); return clamp(1 - far / 2.2, -1, 1); },
    outOfPlace(p) { const c = this.villages[p.village].culture; return c ? clamp(-this.agrees(p, c), 0, 1) : 0; },
    setRival(p, o, why) { if (!o || p === o || p.partner === o.id) return; p.rival = { id: o.id, name: o.name, why, since: this.day }; p.bonds[o.id] = Math.min(p.bonds[o.id] || 0, 0) - 14; this.recall(p, 'quarrel', -22, o); this.remember(p, { love: `${o.name} is my rival in love.`, chief: `${o.name} got the place that should have been mine.`, craft: `I want to be better than ${o.name}.`, hate: `${o.name} and I are enemies now.` }[why]); },

    // --- projects for the coming days ---
    chooseAim(p) {
      if (p.age < 14 || p.order) return; let id = null, top = 0.3, data = null; for (const k in S.AIMS) {
        const A = S.AIMS[k]; let w = A.want(this, p); if (w <= 0) continue; const t = p.tried && p.tried[k]; if (t) w *= clamp((t.ok + 2) / (t.no + 2), 0.35, 1.5) * (this.time - t.at < DAY * 2 ? 0.45 : 1);             // what went wrong before is tried less gladly
        w += R() * 0.35; if (w <= top) continue; const d = A.begin ? A.begin(this, p) : {}; if (!d) continue; top = w; id = k; data = d; }
      if (id) p.aim = { id, ...data, since: this.time, until: this.time + DAY * S.AIMS[id].days };
    },
    checkAim(p) {
      const a = p.aim; if (!a) { if (!(p.aimAt > this.time)) { p.aimAt = this.time + 10 + R() * 10; this.chooseAim(p); } return; } const A = S.AIMS[a.id]; if (!A) { p.aim = null; return; }
      const ok = A.done(this, p, a), no = !ok && (this.time > a.until || (A.lost && A.lost(this, p, a))); if (!ok && !no) return;
      const t = (p.tried ||= {})[a.id] ||= { ok: 0, no: 0, at: 0 }; t.at = this.time; p.aim = null; p.aimAt = this.time + 6 + R() * 14;
      if (ok) { t.ok++; const f = this.feelings(p); f.joy = Math.min(100, f.joy + 12); p.traits.brave = clamp(p.traits.brave + 0.008, -1, 1); const e = ENDS[a.id]; if (a.id !== 'home' && a.id !== 'revenge' && a.id !== 'mend' && a.id !== 'leave' && (!e || R() < 0.6)) this.remember(p, `I set out to ${A.say(this, p, a)}, and I did it.`); }
      else { t.no++; if (A.fail) A.fail(this, p, a); else if (R() < 0.7) this.remember(p, `I tried to ${A.say(this, p, a)}, but it came to nothing.`); if (t.no >= 3 && t.ok === 0 && t.no % 3 === 0) p.traits.diligent = clamp(p.traits.diligent + (p.traits.calm > 0 ? 0.04 : -0.05), -1, 1); }       // some people grow stubborn, others give up
    },
    aimText(p) { return p.aim && S.AIMS[p.aim.id] ? S.AIMS[p.aim.id].say(this, p, p.aim) : ''; },
    aimPart(p) { const a = p.aim; if (!a) return 0; if (a.id === 'learn') return clamp(1 - (a.goal - p.skill[a.name]) / 14, 0, 1); if (a.id === 'save') return clamp(p.coins / a.goal, 0, 1); if (a.id === 'teach') return a.n / 3; if (a.id === 'court') return clamp((p.bonds[a.who] || 0) / 55, 0, 1); return clamp((this.time - a.since) / (a.until - a.since), 0, 0.95); },
    // In the morning: what do I want to get done today?
    planDay(p) {
      const list = [], put = w => { if (w && !list.includes(w)) list.push(w); }; if (p.aim) put(S.AIMS[p.aim.id].step(this, p)); if (p.age >= 14) put(best(p)); const goal = p.dream && S.GOALS[p.dream.id]; if (goal) put(goal.step(this, p)); put(p.social > 45 || p.traits.kind > 0.4 ? 'talk' : p.age < 14 ? 'explore' : p.traits.curious > 0.3 ? 'study' : null);
      p.today = { day: this.day, list: list.slice(0, 3), done: [] };
    },
    aims(p, options) {
      if (!p.opin) this.opinions(p); this.checkAim(p); if (!p.today || p.today.day !== this.day) this.planDay(p); const h = this.hour, awake = h > this.wakes(p) && h < this.beds(p); if (!awake || p.age < 6) return; const calmNow = p.hunger < 60 && p.thirst < 60 && p.energy > 22;
      const a = p.aim, step = a && S.AIMS[a.id].step(this, p); if (calmNow && step) { const o = options.find(q => q[0] === step), say = `I want to ${this.aimText(p)}`; if (o) { if (o[1] > 0) { o[1] = o[1] * 1.3 + 0.12; o[2] = say; } } else if (!(p.avoid && p.avoid[step] > this.time)) options.push([step, this.villages[p.village].food < this.crowd(p.village) ? 0.45 : 0.68, say]); }
      for (const o of options) { if (o[1] <= 0) continue; if (p.today.list.includes(o[0]) && !p.today.done.includes(o[0])) o[1] = o[1] * 1.12 + 0.05; if (p.today.done.filter(d => d === o[0]).length > 2) o[1] *= 0.85; }
    },

    // How well two people get on this time: their views, their moods, what they remember, and a little luck.
    affinity(p, o) { const T = p.traits, U = o.traits, same = this.agrees(p, o.opin); return clamp(0.68 + same * 0.2 + (T.kind + U.kind) * 0.07 + (T.calm + U.calm) * 0.05 - ((p.mood ?? 60) < 35 ? 0.12 : 0) - ((o.mood ?? 60) < 35 ? 0.12 : 0) + this.regard(p, o.id) * 0.0016 + this.regard(o, p.id) * 0.0016 + (p.partner === o.id ? 0.1 : 0) - (p.rival && p.rival.id === o.id ? 0.25 : 0) + (p.mind === 'Caretaker' || o.mind === 'Caretaker' ? 0.06 : 0), 0.12, 0.97); },
    // Friends grow alike in their views, enemies drift apart.
    persuade(p, o) { if (!p.opin || !o.opin) return; const b = p.bonds[o.id] || 0, trust = clamp(b / 100, -0.4, 1) * 0.011 * (1 - p.traits.calm * 0.2) * (o.age > p.age ? 1.2 : 0.8); for (const q in p.opin) { const gap = o.opin[q] - p.opin[q]; p.opin[q] = clamp(p.opin[q] + gap * (Math.abs(gap) < 0.45 ? trust : b < 30 ? -0.006 : trust * 0.3), -1, 1); } },          // somebody who is too far away convinces nobody
    // What a person is like deep down. Every night their views settle a little towards it, whatever the others say.
    leaning(p, q) { return clamp(FROM[q](p.traits) * 1.1 + (S.ROOTS[p.race] || {})[q] * 0.6 + (S.hash(p.id, 40 + Object.keys(S.VIEWS).indexOf(q), 88) * 2 - 1) * 0.55, -1, 1); },
    // Once a night: love cools or holds, and old quarrels harden into rivalry.
    ties(p) {
      if (p.opin) for (const q in p.opin) p.opin[q] += (this.leaning(p, q) - p.opin[q]) * 0.035;
      if (p.partner) { const o = this.byId(p.partner); if (o && p.bonds[o.id] !== undefined) p.bonds[o.id] += (30 + this.agrees(p, o.opin) * 60 + p.traits.kind * 12 - p.bonds[o.id]) * 0.07; const b = p.bonds[p.partner] || 0; if (o && b < 4 && (o.bonds[p.id] || 0) < 18 && this.agrees(p, o.opin) < 0.15 && R() < 0.22) { p.partner = o.partner = null; this.remember(p, `${o.name} and I went our own ways.`); this.remember(o, `${p.name} and I went our own ways.`); for (const q of [p, o]) { const f = this.feelings(q); f.grief = Math.min(100, f.grief + 32); q.life.push({ day: this.day, text: `${(q === p ? o : p).name} and I went our own ways.` }); } o.home = null; this.log(`${p.name} and ${o.name} of ${this.villages[p.village].name} parted.`); } }
      if (p.rival && (!this.byId(p.rival.id) || (p.bonds[p.rival.id] || 0) > 15)) { const gone = !this.byId(p.rival.id); if (gone) this.remember(p, p.traits.kind > 0 ? `${p.rival.name} is dead. I wish we had made peace.` : `${p.rival.name} is dead, and I feel nothing.`); p.rival = null; }
      if (!p.rival && p.age >= 16) for (const k in p.bonds) if (p.bonds[k] < -52 && R() < 0.3) { const o = this.byId(+k); if (o && o.village === p.village) { this.setRival(p, o, 'hate'); break; } }
      if (!p.rival && p.traits.diligent > 0.35 && S.TRADES[p.trade] && R() < 0.05) { const k = S.TRADES[p.trade].skill, o = this.people.find(q => q !== p && q.village === p.village && q.trade === p.trade && q.skill[k] > p.skill[k] && q.skill[k] < p.skill[k] + 18 && (p.bonds[q.id] || 0) < 25); if (o) this.setRival(p, o, 'craft'); }
    },
  });

  // Actions that only exist because of a project.
  const reach = (s, p, o) => o && s.route(p.x, p.z, i => Math.abs(i % 257 - o.x) < 1.6 && Math.abs(Math.floor(i / 257) - o.z) < 1.6, 9000);
  const GO = {
    confront(p) { const o = p.aim && this.byId(p.aim.who); if (!o || o.order || o.village !== p.village) return null; const g = reach(this, p, o); return g && { ...g, time: 3, other: o.id }; },
    teach(p) { const c = p.aim && this.byId(p.aim.who); if (!c || c.order) return null; const g = reach(this, p, c); return g && { ...g, time: 6, other: c.id }; },
    leave(p) { const a = p.aim, o = a && this.villages[a.to]; if (!o) return null; const g = this.route(p.x, p.z, i => Math.hypot(i % 257 - o.x, Math.floor(i / 257) - o.z) < 3, 50000); return g && { ...g, time: 2, other: a.to }; },
  };
  const END = {
    confront(p, t) {
      const o = this.byId(t.other), a = p.aim; if (!o || near(o, p) > 7 || !a) return; a.met = true;
      if (a.id === 'mend') { a.tries = (a.tries || 0) + 1; if (R() < 0.42 + o.traits.kind * 0.3 + o.traits.calm * 0.12 + this.agrees(p, o.opin) * 0.15) { p.bonds[o.id] = Math.max(6, p.bonds[o.id] || 0); o.bonds[p.id] = Math.max(6, o.bonds[p.id] || 0); for (const [x, y] of [[p, o], [o, p]]) { x.mem = (x.mem || []).filter(m => !(m.who === y.id && m.w < 0)); this.recall(x, 'gave', 22, y); if (x.rival && x.rival.id === y.id) x.rival = null; } this.remember(p, `${o.name} and I made our peace.`); this.remember(o, `${p.name} came to me, and we made our peace.`); this.log(`${p.name} and ${o.name} of ${this.villages[p.village].name} made their peace.`); } else { a.met = false; this.remember(p, `${o.name} would not hear me.`); } return; }
      const hot = -p.traits.calm + (this.feelings(p).anger / 100) + (this.law(this.villages[p.village], 'judges') ? -0.5 : 0); this.recall(o, 'beat', hot > 0.35 ? -40 : -18, p);
      if (hot > 0.35 && p.age >= 16 && o.age >= 16) { p.brawl = { with: o.id, until: this.time + 7 }; o.brawl = { with: p.id, until: this.time + 6 }; this.remember(p, `I went for ${o.name}. It had to come to this.`); this.remember(o, `${p.name} came at me with bare fists.`); this.log(`${p.name} and ${o.name} fought in the streets of ${this.villages[p.village].name}.`); }
      else { o.bonds[p.id] = clamp((o.bonds[p.id] || 0) - 16, -100, 100); this.remember(p, `I told ${o.name} to their face what I think of them.`); this.remember(o, `${p.name} shamed me in front of everyone.`); }
      const f = this.feelings(p); f.anger *= 0.4;
    },
    teach(p, t) {
      const c = this.byId(t.other); if (!c || near(c, p) > 7) return; if (p.aim && p.aim.id === 'teach') p.aim.n++; let k = 'farming'; for (const q in p.skill) if (p.skill[q] > p.skill[k]) k = q; c.skill[k] = Math.max(c.skill[k], Math.min(55, c.skill[k] + 3 + p.skill[k] * 0.05)); p.bonds[c.id] = clamp((p.bonds[c.id] || 0) + 8, -100, 100); c.bonds[p.id] = clamp((c.bonds[p.id] || 0) + 8, -100, 100); this.recall(c, 'taught', 34, p); for (const q in p.opin || {}) if (c.opin) c.opin[q] = clamp(c.opin[q] + (p.opin[q] - c.opin[q]) * 0.08, -1, 1);
      // Stories go down the family: old grudges and old kindness reach those who were not there.
      const tale = (p.mem || []).filter(m => m.who && m.who !== c.id && Math.abs(m.w) > 28 && m.k !== 'love' && m.k !== 'taught').sort((a, b) => Math.abs(b.w) - Math.abs(a.w))[0], town = this.villages[p.village].lore; if (tale && R() < 0.6) { this.recall(c, tale.k, tale.w * 0.5, { id: tale.who, name: tale.name }, null, 1); this.remember(c, `${p.name} told me what ${tale.name} once did.`); } else if (town && town.length && R() < 0.5) this.remember(c, `${p.name} told me the story of how ${town[Math.floor(R() * town.length)].tale}.`); else this.remember(c, `${p.name} taught me about ${k}.`);
    },
    leave(p, t) {
      const to = t.other, o = this.villages[to]; if (near(p, o) > 8 || !this.crowd(to)) return; const from = this.villages[p.village], mate = p.partner && this.byId(p.partner), both = mate && mate.village === p.village && !mate.order && mate.id !== from.chief ? [p, mate] : [p]; if (mate && both.length < 2) return;
      for (const q of both) { q.village = to; q.home = null; q.firm = undefined; q.trade = undefined; this.remember(q, `I left ${from.name} to start again in ${o.name}.`); q.life.push({ day: this.day, text: `I left ${from.name} to start again in ${o.name}.` }); } this.moved = (this.moved || 0) + 1; this.log(`${p.name}${both.length > 1 ? ` and ${mate.name}` : ''} left ${from.name} for ${o.name}: ${this.agrees(p, o.culture) > this.agrees(p, from.culture) + 0.1 ? 'people there think as they do' : 'they hoped for a better life'}.`);
    },
  };
  const P = S.Sim.prototype, start = P.start, finish = P.finish, daily = P.daily, react = P.react, give = P.giveMind, talk = P.talk, night = P.sleepOnIt;
  P.start = function (p, what) { const go = GO[what]; if (!go) return start.call(this, p, what); const g = go.call(this, p); if (!g) { (p.avoid ||= {})[what] = this.time + 9 + R() * 8; return false; } p.task = { what, path: g.path, goal: g.goal, left: g.time, other: g.other, reason: '', since: this.time }; return true; };
  P.finish = function (p) { const t = p.task; if (p.today && p.today.list.includes(t.what)) p.today.done.push(t.what); if (END[t.what]) { p.task = null; END[t.what].call(this, p, t); return; } finish.call(this, p); };
  P.daily = function (p, options) { daily.call(this, p, options); this.aims(p, options); };
  P.giveMind = function (p, mother, father) { give.call(this, p, mother, father); this.opinions(p, mother, father); };
  P.sleepOnIt = function (p) { night.call(this, p); this.ties(p); };
  P.talk = function (p, o) { talk.call(this, p, o); if (o && p.opin) { this.persuade(p, o); this.persuade(o, p); } };
  P.react = function (p, text) {
    react.call(this, p, text); if (!p.traits) return; if (!p.opin) this.opinions(p);
    for (const [pattern, q, by] of TEACHES) if (pattern.test(text)) p.opin[q] = clamp(p.opin[q] + by, -1, 1);
    if (p.age >= 10) for (const [pattern, take] of TAKES) if (pattern.test(text)) { const t = take(p, p.traits, p.opin); if (t && p.feel) { const f = this.feelings(p); f[t[0]] = Math.min(100, f[t[0]] + t[1]); p.moodAt = 0; if (p.today) p.today.take = t[2]; } break; }
  };
  // What shows in a face: 0 calm, 1 joy, 2 grief, 3 anger, 4 fear, 5 tired or ill, 7 old age.
  S.faceNow = (sim, p) => { const t = sim.time; if (p.faceAt > t && p.faceAt < t + 2) return p.look1; const f = p.feel || {}, m = p.mood ?? 60, wed = p.task && p.task.what === 'attend'; p.faceAt = t + 1; return p.look1 = p.fear && t < p.fear.until ? 4 : p.fighting > t || p.brawl || f.anger > 34 ? 3 : f.fear > 38 ? 4 : wed ? (p.task.other === 'wedding' ? 1 : 2) : f.grief > 30 || m < 30 ? 2 : p.sick || p.energy < 16 || p.health < 40 ? 5 : f.joy > 34 || m > 79 ? 1 : p.age > S.RACES[p.race].life * 0.84 ? 7 : 0; };
  // How a person sees things, in words.
  S.viewsOf = p => Object.entries(p.opin || {}).filter(([, v]) => Math.abs(v) > 0.3).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3).map(([k, v]) => S.VIEWS[k][v > 0 ? 1 : 0]);
})();
