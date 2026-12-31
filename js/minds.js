// The inner life of one person: character, skills, feelings, a goal in life, and the story of what happened to them.
// decide() in sim.js scores what could be done now; everything here bends those scores, so two people in the same spot act differently.
(() => {
  const S = Sandbox, DAY = 60, clamp = S.clamp, near = (p, x, z) => Math.hypot(p.x - x, p.z - z);

  // Character runs from -1 to 1. Children take after their parents.
  S.CHARACTER = { brave: ['timid', 'brave'], kind: ['cold', 'kind'], curious: ['set in their ways', 'curious'], diligent: ['easy-going', 'hard-working'], calm: ['hot-tempered', 'calm'] };
  const BENT = {
    brave: { hunt: 0.5, raid: 0.7, train: 0.4, explore: 0.3 }, kind: { talk: 0.3, care: 0.9, visit: 0.3, raid: -0.8 }, curious: { study: 0.6, explore: 0.6, visit: 0.4, trade: 0.2 },
    diligent: { gather: 0.35, chop: 0.35, farm: 0.35, wall: 0.3, house: 0.3, mine: 0.35, civic: 0.3, improve: 0.3, well: 0.3, explore: -0.35, talk: -0.15 }, calm: { raid: -0.4, study: 0.2 },
  };
  // Doing a job teaches it. The best skill becomes a person's profession.
  S.SKILLS = { farming: 'Farmer', forestry: 'Forester', building: 'Builder', mining: 'Miner', hunting: 'Hunter', trade: 'Merchant', study: 'Scholar', fighting: 'Soldier', healing: 'Healer' };
  const JOB = S.JOB_SKILL = { gather: 'farming', farm: 'farming', plant: 'forestry', chop: 'forestry', house: 'building', wall: 'building', civic: 'building', improve: 'building', well: 'building', saw: 'building', forge: 'mining', serve: 'trade', tend: 'farming', fish: 'hunting', mine: 'mining', hunt: 'hunting', trade: 'trade', study: 'study', train: 'fighting', raid: 'fighting', care: 'healing' };
  const WORK = new Set(['gather', 'chop', 'farm', 'house', 'wall', 'mine', 'civic', 'improve', 'well', 'plant', 'study', 'saw', 'forge', 'tend']);

  // What happened, and how it feels: [pattern, feeling, how much, belongs in the life story].
  const FELT = [
    [/became my friend/, 'joy', 14], [/became partners/, 'joy', 40, 1], [/^My (partner|child) .* (died|fell)/, 'grief', 75, 1], [/^My friend .* (died|fell)/, 'grief', 30], [/ was born\./, 'joy', 40, 1], [/argued with/, 'anger', 16], [/raided us|declared war on us/, 'anger', 26], [/stole .* from me/, 'anger', 24], [/caught me/, 'fear', 14], [/thrown through the air|carried me away/, 'fear', 45, 1], [/A ship brought me home/, 'joy', 12], [/^I sailed to/, 'joy', 8, 0], [/^I left .* to found/, 'joy', 6, 1],
    [/afraid|ran from|attacked me|shook under|burning rock/, 'fear', 40], [/We won the battle|in battle\.$/, 'joy', 18, 1], [/defeated me/, 'fear', 30, 1], [/chose me as/, 'joy', 40, 1], [/is over\./, 'joy', 16], [/We discovered/, 'joy', 5], [/I helped to discover/, 'joy', 22, 1],
    [/feast/, 'joy', 30], [/got well/, 'joy', 15], [/fell ill/, 'fear', 14, 1], [/moved to|new life in|We founded|left .* to found|hunger drove/, 'joy', 6, 1], [/for the first time/, 'joy', 6, 1], [/I built the/, 'joy', 18, 1], [/had a sudden idea/, 'joy', 14], [/^I was born|We settled|I arrived/, 'joy', 0, 1], [/uprising/, 'anger', 12, 1], [/^My dream/, 'joy', 55, 1],
  ];
  const FADE = { joy: DAY * 1.2, grief: DAY * 3, anger: DAY * 0.9, fear: DAY * 0.35 };

  // Goals in life. fits: how much this person wants it. done: progress 0 to 1. step: which action brings them closer now.
  S.GOALS = {
    family: { text: 'have a family with two children', fits: p => 1 + p.traits.kind * 0.5, done: (s, p) => ((p.partner ? 1 : 0) + Math.min(2, s.kidsOf(p))) / 3, step: (s, p) => p.partner ? (p.home === null ? 'house' : s.villages[p.village].food < 8 ? 'gather' : 'talk') : p.id % 2 ? 'visit' : 'talk' },
    master: { text: 'become a master of a craft', fits: p => 0.8 + p.traits.diligent * 0.6, done: (s, p) => Math.max(...Object.values(p.skill)) / 70, step: (s, p) => { const k = Object.entries(p.skill).sort((a, b) => b[1] - a[1])[0][0]; return { farming: 'gather', forestry: 'chop', building: 'house', mining: 'mine', hunting: 'hunt', trade: 'trade', study: 'study', fighting: 'train', healing: 'care' }[k]; } },
    wealth: { text: 'save forty gold', fits: p => (p.mind === 'Trader' ? 1.5 : 0.5) - p.traits.kind * 0.3, done: (s, p) => p.coins / 40, step: (s, p) => p.mind === 'Trader' ? 'trade' : 'mine' },
    travel: { text: 'see four other villages', fits: p => (p.mind === 'Explorer' ? 1.4 : 0.4) + p.traits.curious * 0.7, done: (s, p) => (p.seen || []).length / 4, step: (s, p) => p.id % 2 ? 'visit' : 'trade' },
    lead: { text: 'lead the village', fits: p => 0.3 + p.traits.brave * 0.5 + (p.mind === 'Planner' ? 0.5 : 0), done: (s, p) => s.villages[p.village].chief === p.id ? 1 : Math.min(0.9, Object.values(p.bonds).filter(b => b >= 40).length / 8), step: () => 'talk' },
    friends: { text: 'have five close friends', fits: p => 0.6 + p.traits.kind * 0.7, done: (s, p) => Object.values(p.bonds).filter(b => b >= 40).length / 5, step: () => 'talk' },
    strong: { text: 'become the strongest around', fits: p => (p.mind === 'Warrior' ? 1.4 : 0.1) + p.traits.brave * 0.6, done: (s, p) => p.strength / 90, step: () => 'train' },
  };

  Object.assign(S.Sim.prototype, {
    giveMind(p, mother, father) {
      const r = k => S.hash(p.id, k, 88) * 2 - 1; p.traits = {}; p.skill = {}; let i = 0;
      for (const t in S.CHARACTER) { i++; p.traits[t] = clamp(mother && father && mother.traits && father.traits ? (mother.traits[t] + father.traits[t]) / 2 * 0.7 + r(i) * 0.6 : r(i), -1, 1); }
      const own = S.MINDS[p.mind], first = { study: own.study, trade: own.trade, fighting: own.train, building: own.build, farming: own.stock, mining: own.mine, forestry: own.nature, hunting: own.hunt, healing: p.mind === 'Caretaker' ? 2 : 0.6 };
      for (const k in S.SKILLS) p.skill[k] = p.age >= 14 ? clamp(((first[k] ?? 1) - 0.7) * 14 + r(20 + ++i) * 6 + Math.min(20, (p.age - 14) * 0.35), 0, 40) : 0;
      p.feel = { at: this.time, joy: 0, grief: 0, anger: 0, fear: 0 }; p.life = []; p.coins = p.age >= 18 ? 2 : 0; p.seen = []; p.dreams = [];
    },
    feelings(p) {                                                            // let old feelings fade up to now
      const f = p.feel, dt = this.time - f.at; if (dt > 0.05) { const calm = this.survey(p.village).civic.shrine ? 1.6 : 1; for (const k in FADE) f[k] *= Math.exp(-dt / FADE[k] * (k === 'joy' ? 1 : calm)); f.at = this.time; } return f;
    },
    react(p, text) {
      if (!p.feel) return; for (const [pattern, k, amount, story] of FELT) if (pattern.test(text)) {
        const f = this.feelings(p); f[k] = Math.min(100, f[k] + amount * (k === 'joy' ? 1 : 1 - p.traits.calm * 0.35)); if (k === 'joy' && amount > 25) f.grief *= 0.7; p.moodAt = 0;
        if (story) { p.life.push({ day: this.day, text }); if (p.life.length > 40) p.life.splice(1, 1); } return;
      }
    },
    // How life feels altogether, 0 to 100.
    moodOf(p) {
      if (p.moodAt && this.time - p.moodAt < 2 && this.time >= p.moodAt) return p.mood; const f = this.feelings(p), need = v => Math.max(0, v - 55) * 0.55;
      p.moodAt = this.time; return p.mood = clamp(60 + p.traits.calm * 6 + f.joy * 0.4 - f.grief * 0.45 - f.anger * 0.22 - f.fear * 0.25 - need(p.hunger) - need(p.thirst) * 0.6 - need(100 - p.energy) * 0.5 - need(p.social) * 0.4 - (p.sick ? 16 : 0) - (100 - p.health) * 0.2 + (p.home !== null ? 5 : -7) + Math.min(6, p.coins * 0.2), 0, 100);
    },
    // Bend the scores of what could be done now.
    sway(p, options) {
      const f = this.feelings(p), T = p.traits, low = this.moodOf(p) < 38, goal = p.dream && S.GOALS[p.dream.id], step = goal && p.age >= 16 && goal.step(this, p);
      for (const o of options) {
        const what = o[0]; if (o[1] <= 0) continue; let m = 1; for (const t in BENT) { const b = BENT[t][what]; if (b) m += T[t] * b; } m = clamp(m, 0.35, 2);
        const k = JOB[what]; if (k) m *= 0.85 + p.skill[k] / 100 * 0.75;                                      // people like what they are good at
        if (WORK.has(what)) m *= (1 - Math.min(0.5, f.grief * 0.006)) * (low ? 0.8 : 1); else if (what === 'talk') m *= 1 + f.grief * 0.01 - f.anger * 0.004; else if (what === 'raid' || what === 'train') m *= 1 + f.anger * 0.012; else if (what === 'explore' || what === 'hunt') m *= 1 - f.fear * 0.006;
        if (p.sick) m *= what === 'sleep' ? 1.8 : JOB[what] ? 0.35 : 1;
        o[1] *= m; if (what === step) { o[1] = o[1] * 1.5 + 0.03; if (Math.random() < 0.5) o[2] = `I want to ${goal.text}`; }
      }
    },
    // After a job: practice makes better.
    practise(p, what) { const k = JOB[what]; if (!k || !p.skill) return; const was = p.skill[k]; p.skill[k] = Math.min(100, was + 2.4 * (1 - was / 104) * (1 + p.traits.diligent * 0.25)); if (was < 70 && p.skill[k] >= 70) { this.remember(p, `I am a master ${S.SKILLS[k].toLowerCase()} now.`); p.life.push({ day: this.day, text: `I am a master ${S.SKILLS[k].toLowerCase()} now.` }); this.log(`${p.name} of ${this.villages[p.village].name} became a master ${S.SKILLS[k].toLowerCase()}.`); } },
    craft(p, what) { const k = JOB[what]; return k && p.skill ? p.skill[k] / 100 : 0; },
    profession(p) { if (p.age < 14) return 'Child'; if (this.villages[p.village].chief === p.id) return this.leaderTitle(p); let best = 'farming'; for (const k in p.skill) if (p.skill[k] > p.skill[best]) best = k; return p.skill[best] < 12 ? 'Settler' : (p.skill[best] >= 70 ? 'Master ' + S.SKILLS[best].toLowerCase() : S.SKILLS[best]); },
    kidsOf(p) { let c = 0; for (const o of this.people) if (o.parents.includes(p.id)) c++; return c; },
    // Now and then: has a dream come true? What next?
    dreaming(p) {
      if (p.age < 16) return; const g = p.dream && S.GOALS[p.dream.id];
      if (g) { p.dream.part = clamp(g.done(this, p), 0, 1); if (p.dream.part < 1) return; p.dreams.push(p.dream.id); this.remember(p, `My dream came true: to ${g.text}.`); p.dream = null; }
      let best = null, top = 0; for (const id in S.GOALS) { if (p.dreams.includes(id)) continue; const q = S.GOALS[id]; if (q.done(this, p) >= 1) { p.dreams.push(id); continue; } const s = q.fits(p) + S.hash(p.id, id.length, 5) * 0.7; if (s > top) { top = s; best = id; } }
      if (best) p.dream = { id: best, since: this.day, part: clamp(S.GOALS[best].done(this, p), 0, 1) };
    },

    // --- illness: starts where many live close together, hungry, cold or without clean water ---
    fallIll(p) { if (p.sick || this.time < (p.immune || 0)) return false; p.sick = { until: this.time + DAY * (0.9 + Math.random() * 0.7) }; this.remember(p, 'I fell ill.'); return true; },
    // Once per second of world time, for everyone: weather on the body, and illness.
    bodyTick(dt) {
      for (const p of this.people) {
        const v = this.villages[p.village], inside = p.task && p.task.what === 'sleep' && !p.task.path.length && p.home !== null, t = this.warmth(p.x, p.z); p.chill = inside ? 0 : clamp((3 - t) / 12, 0, 1) * (1.12 - Math.min(100, p.clothes ?? 30) * 0.006); p.heat = clamp((t - 29) / 10, 0, 1);
        if (p.chill > 0.45 && p.home === null) { p.health -= dt * p.chill * 1.6; if (p.health <= 0) p.cause = 'the cold'; }
        if (!p.sick) continue;
        const weak = p.age < 5 || p.age > S.RACES[p.race].life * 0.85 ? 1.35 : 1; p.health -= dt * 1.3 * weak * (this.survey(p.village).civic.healer ? 0.6 : 1) * (this.has(v, 'medicine') ? 0.45 : this.has(v, 'herbs') ? 0.72 : 1) * (p.hunger > 65 ? 1.35 : 1); p.energy = Math.max(0, p.energy - dt * 0.6);
        if (p.health <= 0) { p.cause = 'fever'; continue; }
        if (this.time > p.sick.until) { p.sick = null; p.immune = this.time + DAY * 14; this.remember(p, 'I got well again.'); continue; }
        if (Math.random() < dt * 0.1 && this.squares) for (const o of this.close(p.x, p.z, 2.2, true)) if (o !== p && o.health > 0 && near(o, p.x, p.z) < 2.2 && Math.random() < (this.has(this.villages[o.village], 'water') ? 0.12 : 0.26)) this.fallIll(o);
      }
    },
    outbreak(k, here) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k), hungry = folk.filter(p => p.hunger > 70).length / here, cold = clamp((4 - this.warmth(v.x, v.z)) / 12, 0, 1), s = this.survey(k), sick = folk.filter(p => p.sick).length;
      if (sick || Math.random() > 0.018 * Math.min(3, here / 12) * (1 + hungry * 4 + cold * 1.2 + (s.wells ? 0 : 0.6) + (s.room < here ? 0.8 : 0)) * (this.has(v, 'water') ? 0.45 : 1) * (s.civic.bath ? 0.5 : 1)) return;
      const p = folk[Math.floor(Math.random() * folk.length)]; if (this.fallIll(p) && here > 7) this.say(`A fever broke out in ${v.name}.`);
    },
    startCare(p) { let best = null, d = 22; if (!this.ill || this.ill.at !== Math.floor(this.time * 2)) { this.ill = this.people.filter(o => o.sick); this.ill.at = Math.floor(this.time * 2); } for (const o of this.ill) if (o.sick && o !== p && o.village === p.village) { const e = near(o, p.x, p.z); if (e < d) { d = e; best = o; } } return best; },
    finishCare(p, id) { const o = this.byId(id); if (!o || !o.sick || near(o, p.x, p.z) > 5) return; o.sick.until -= 16 + p.skill.healing * 0.5; o.health = Math.min(100, o.health + 12 + p.skill.healing * 0.2); o.bonds[p.id] = clamp((o.bonds[p.id] || 0) + 16, -100, 100); p.bonds[o.id] = clamp((p.bonds[o.id] || 0) + 8, -100, 100); this.remember(o, `${p.name} looked after me when I was ill.`); this.recall(o, 'cared', 45, p); this.remember(p, `I looked after ${o.name}.`); },
  });
})();
