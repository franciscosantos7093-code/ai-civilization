// How villages move forward: discoveries, better buildings, and growing from a camp into a great city.
// A village works on one idea at a time. It picks what it needs most and what its people like to think about,
// and it goes faster when both are true. To add a discovery, copy a line in TECHS and use has(v, 'id') where it matters.
(() => {
  const S = Sandbox, DAY = 60;
  S.AGES = ['Stone Age', 'Bronze Age', 'Iron Age', 'Age of Learning', 'Age of Machines'];
  S.RANKS = ['Camp', 'Village', 'Town', 'City', 'Great city'];
  // needs: what must be known first. who: the ways of thinking that suit it. jobs: daily work that also teaches it.
  // want: which need of the village it answers (see needsOf). opens: this discovery begins a new age.
  S.TECHS = {
    sailing:    { age: 0, name: 'Ships', cost: 20, needs: [], who: ['Explorer', 'Trader'], jobs: ['explore', 'trade', 'visit', 'gather'], want: 'sea', gives: 'A harbour can be built. Ships fish, trade, and carry people over the sea.' },
    plough:     { age: 0, name: 'The plough', cost: 16, needs: [], who: ['Planner', 'Builder'], jobs: ['gather', 'farm'], want: 'food', gives: 'Farms give a third more food.' },
    pottery:    { age: 0, name: 'Pottery', cost: 14, needs: [], who: ['Caretaker', 'Planner', 'Trader'], jobs: ['gather', 'eat'], want: 'food', gives: 'Food keeps well, so a meal fills people more.' },
    herbs:      { age: 0, name: 'Healing herbs', cost: 16, needs: [], who: ['Naturalist', 'Caretaker'], jobs: ['plant', 'talk'], want: 'health', gives: 'People heal twice as fast.' },
    weapons:    { age: 0, name: 'Better weapons', cost: 16, needs: [], who: ['Warrior', 'Explorer'], jobs: ['train', 'hunt', 'raid'], want: 'safety', gives: 'Fighters and hunters are stronger.' },
    bronze:     { age: 0, name: 'Bronze', cost: 34, needs: ['pottery'], opens: 1, who: ['Builder', 'Trader', 'Warrior'], jobs: ['mine', 'chop', 'house'], want: 'wood', gives: 'Bronze tools save wood on every building.' },
    wheel:      { age: 1, name: 'Wheel and cart', cost: 40, needs: ['bronze'], who: ['Trader', 'Explorer'], jobs: ['trade', 'visit'], want: 'gold', gives: 'Traders carry more.' },
    writing:    { age: 1, name: 'Writing', cost: 44, needs: ['bronze'], who: ['Scholar', 'Planner'], jobs: ['study', 'talk'], want: 'ideas', gives: 'Study teaches more, and schools can be built.' },
    masonry:    { age: 1, name: 'Masonry', cost: 44, needs: ['bronze'], who: ['Builder', 'Planner'], jobs: ['house', 'well', 'mine'], want: 'homes', gives: 'Stone houses for four that cannot burn, and a town hall.' },
    irrigation: { age: 1, name: 'Irrigation', cost: 46, needs: ['bronze', 'plough'], who: ['Planner', 'Naturalist'], jobs: ['farm', 'gather'], want: 'food', gives: 'Fields near a river or lake survive a drought.' },
    roads:      { age: 1, name: 'Paved streets', cost: 50, needs: ['masonry'], who: ['Explorer', 'Builder', 'Trader'], jobs: ['trade', 'explore'], want: 'homes', gives: 'Streets are paved, and people walk faster on them.' },
    iron:       { age: 1, name: 'Iron', cost: 80, needs: ['masonry', 'weapons'], opens: 2, who: ['Warrior', 'Builder', 'Trader'], jobs: ['mine', 'train'], want: 'safety', gives: 'Mines give more, and iron arms are stronger.' },
    money:      { age: 2, name: 'Coins', cost: 85, needs: ['iron', 'wheel'], who: ['Trader', 'Planner'], jobs: ['trade', 'mine'], want: 'gold', gives: 'A market can be built. It earns gold every day.' },
    mill:       { age: 2, name: 'Windmills', cost: 90, needs: ['iron', 'wheel'], who: ['Builder', 'Planner'], jobs: ['gather', 'farm'], want: 'food', gives: 'A mill gets more food out of every harvest.' },
    towers:     { age: 2, name: 'Watchtowers', cost: 85, needs: ['iron'], who: ['Warrior', 'Planner'], jobs: ['train', 'house'], want: 'safety', gives: 'Towers help to defend the village.' },
    law:        { age: 2, name: 'Written laws', cost: 90, needs: ['iron', 'writing'], who: ['Caretaker', 'Planner', 'Scholar'], jobs: ['talk', 'study'], want: 'peace', gives: 'People argue less, and quarrels with neighbours are rarer.' },
    forestry:   { age: 2, name: 'Forest keeping', cost: 80, needs: ['iron', 'herbs'], who: ['Naturalist', 'Planner'], jobs: ['plant', 'chop'], want: 'wood', gives: 'A new tree is planted for most trees cut.' },
    printing:   { age: 2, name: 'Printing', cost: 150, needs: ['iron', 'writing'], opens: 3, who: ['Scholar', 'Trader', 'Dreamer'], jobs: ['study', 'talk'], want: 'ideas', gives: 'Ideas from other villages arrive twice as fast.' },
    medicine:   { age: 3, name: 'Medicine', cost: 230, needs: ['printing', 'herbs'], who: ['Scholar', 'Caretaker', 'Naturalist'], jobs: ['study', 'talk'], want: 'health', gives: 'People heal faster still and live longer.' },
    water:      { age: 3, name: 'Waterworks', cost: 220, needs: ['printing', 'irrigation'], who: ['Builder', 'Caretaker'], jobs: ['well', 'drink'], want: 'water', gives: 'Clean water at home: people get thirsty more slowly.' },
    science:    { age: 3, name: 'Science', cost: 250, needs: ['printing'], who: ['Scholar', 'Dreamer', 'Explorer'], jobs: ['study', 'explore'], want: 'ideas', gives: 'Study teaches half as much again.' },
    steel:      { age: 3, name: 'Steel', cost: 250, needs: ['printing'], who: ['Builder', 'Warrior', 'Trader'], jobs: ['mine', 'improve'], want: 'homes', gives: 'Tall homes for six people, and the strongest arms.' },
    steam:      { age: 3, name: 'Steam engines', cost: 420, needs: ['science', 'steel'], opens: 4, who: ['Builder', 'Scholar', 'Trader'], jobs: ['mine', 'study', 'civic'], want: 'wood', gives: 'Workshops that make goods every day.' },
    machines:   { age: 4, name: 'Farm machines', cost: 400, needs: ['steam'], who: ['Planner', 'Builder'], jobs: ['gather', 'farm'], want: 'food', gives: 'Farms give another third more food.' },
    electric:   { age: 4, name: 'Electric light', cost: 460, needs: ['steam'], who: ['Dreamer', 'Scholar', 'Builder'], jobs: ['study', 'improve'], want: 'ideas', gives: 'Street lamps. People tire more slowly and study at night.' },
  };
  // Which discoveries suit a way of life.
  const SUITS = { Economy: ['gold', 'wood', 'sea'], Strength: ['safety'], Knowledge: ['ideas', 'health'], Nature: ['food', 'health', 'water'], Community: ['peace', 'health', 'homes'], Growth: ['homes', 'food', 'sea'], Balanced: [] };
  const WHY = { food: 'food was running short', wood: 'wood was running short', homes: 'too many people had no good home', safety: 'the village did not feel safe', health: 'too many people were hurt or ill', water: 'the people were thirsty', gold: 'the village was poor', ideas: 'there was so much left to understand', peace: 'there was too much quarrelling', sea: 'the sea lay at their door' };

  // Public buildings, in the order a peaceful village wants them. people: how many must live there first.
  S.CIVIC = {
    harbour:  { type: 12, label: 'harbour', tech: 'sailing', people: 7, wood: 18, gold: 0 },
    hall:     { type: 6, label: 'town hall', tech: 'masonry', people: 11, wood: 24, gold: 8 },
    school:   { type: 7, label: 'school', tech: 'writing', people: 10, wood: 20, gold: 6 },
    mill:     { type: 8, label: 'windmill', tech: 'mill', people: 8, wood: 22, gold: 6 },
    market:   { type: 9, label: 'market', tech: 'money', people: 12, wood: 22, gold: 10 },
    castle:   { type: 13, label: 'castle', tech: 'masonry', people: 16, wood: 40, gold: 14 },
    tower:    { type: 10, label: 'watchtower', tech: 'towers', people: 8, wood: 20, gold: 8 },
    workshop: { type: 11, label: 'workshop', tech: 'steam', people: 14, wood: 30, gold: 20 },
    sawmill:  { type: 14, label: 'sawmill', tech: 'bronze', people: 7, wood: 14, gold: 0 },
    mine:     { type: 15, label: 'mine', tech: 'bronze', people: 8, wood: 16, gold: 0 },
    yard:     { type: 16, label: 'training yard', tech: 'weapons', people: 9, wood: 10, gold: 0 },
    smithy:   { type: 17, label: 'smithy', tech: 'masonry', people: 10, wood: 18, gold: 4 },
    granary:  { type: 18, label: 'granary', tech: 'plough', people: 10, wood: 16, gold: 0, does: 'Food keeps, and harvests are a tenth bigger.' },
    healer:   { type: 19, label: 'healer', tech: 'herbs', people: 12, wood: 16, gold: 4, does: 'The ill suffer less and get well.' },
    tavern:   { type: 20, label: 'tavern', tech: 'pottery', people: 14, wood: 18, gold: 4, does: 'People meet here and are happier.' },
    shrine:   { type: 21, label: 'shrine', tech: 'masonry', people: 16, wood: 16, gold: 8, does: 'Comforts those who grieve and keeps the peace.' },
    library:  { type: 22, label: 'library', tech: 'printing', people: 16, wood: 22, gold: 12, does: 'Discoveries come a third faster.' },
    bath:     { type: 23, label: 'bath house', tech: 'irrigation', people: 18, wood: 18, gold: 8, does: 'Clean people: fevers break out half as often.' },
    lighthouse: { type: 24, label: 'lighthouse', tech: 'towers', people: 12, wood: 20, gold: 8, does: 'Ships of the village find home in a storm.' },
    monument: { type: 25, label: 'monument', tech: 'iron', people: 22, wood: 14, gold: 24, does: 'Makes people proud and draws newcomers.' },
  };
  S.CIVIC_NAME = Object.fromEntries(Object.entries(S.CIVIC).map(([id, c]) => [c.type, id]));
  S.ROOM = [3, 4, 6];                                        // people per wooden, stone and tall home
  // What it takes to be called a town, a city and a great city.
  S.GROW = [null, { people: 1, homes: 2 }, { people: 14, homes: 5, techs: 6, builds: ['hall'] }, { people: 24, homes: 9, techs: 13, builds: ['hall', 'school', 'market'] }, { people: 36, homes: 13, techs: 20, builds: ['hall', 'school', 'market', 'workshop'] }];

  Object.assign(S.Sim.prototype, {
    has(v, id) { return v.tech.includes(id); },
    age(v) { let a = 0; for (const id of v.tech) a = Math.max(a, S.TECHS[id].opens || 0); return a; },
    ready(v) { return Object.keys(S.TECHS).filter(id => !this.has(v, id) && (id !== 'sailing' || this.coast(this.villages.indexOf(v)) >= 0) && S.TECHS[id].needs.every(q => this.has(v, q))); },

    // How badly a village needs things, 0 to 1.
    needsOf(k) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k), here = folk.length || 1, s = this.survey(k), c = x => S.clamp(x, 0, 1), avg = f => folk.reduce((t, p) => t + f(p), 0) / here;
      const foes = this.villages.filter((o, j) => j !== k && this.crowd(j) && (this.atWar(k, j) || this.relation(k, j) < -25)).length;
      return { food: c(1 - v.food / (here * 3 + 6) + avg(p => p.hunger > 70 ? 0.6 : 0)), wood: c(1 - v.wood / 26) * 0.8, homes: c((here + 2 - s.room) / here * 2), safety: c(foes * 0.35 + (this.busy(k) ? 0.4 : 0)), health: c(avg(p => p.health < 75 ? 2 : 0)),
        water: c((this.drought ? 0.5 : 0) + avg(p => p.thirst > 60 ? 1 : 0)), gold: c(1 - v.gold / 30) * 0.7, sea: c(0.35 + (this.landSize[this.landAt(v.x, v.z)] < 6000 ? 0.3 : 0) + (1 - v.food / (here * 3 + 6)) * 0.3), ideas: 0.25, peace: c(avg(p => Object.values(p.bonds).some(b => b < -20) ? 0.7 : 0) + (v.quarrel ? 0.15 : 0)) };
    },
    // Choose what to work on. The answer changes when the village's needs or people change.
    chooseIdea(k) {
      const v = this.villages[k], folk = this.people.filter(p => p.village === k && p.age >= 14), open = this.ready(v); if (!open.length || !folk.length) { v.goal = null; return; } const needs = this.needsOf(k); v.needs = needs;
      let best = null, top = -1;
      for (const id of open) {
        const t = S.TECHS[id], minds = folk.filter(p => t.who.includes(p.mind)), fit = minds.length / folk.length, near = this.villages.findIndex((o, j) => j !== k && this.has(o, id) && ['trade', 'alliance'].includes(this.pact(k, j)));
        const suits = SUITS[v.focus].includes(t.want) ? 0.5 : 0, s = needs[t.want] * 1.5 + fit * 1.1 + suits + (near >= 0 ? 0.25 : 0) + (v.ideas[id] || 0) / t.cost * 0.5 + (id === v.goal ? 0.2 : 0) + (t.opens ? 0.25 : 0) + this.worthOf(v, id, needs) * 0.55 - t.cost * 0.0012;
        if (s > top) {
          top = s; const parts = [[needs[t.want] * 1.5, WHY[t.want]], [fit * 1.1, minds.length > 1 ? `many here think like ${minds.sort((a, b) => minds.filter(p => p.mind === b.mind).length - minds.filter(p => p.mind === a.mind).length)[0].mind}s` : ''], [suits, `it suits the way of ${v.focus}`], [near >= 0 ? 0.25 : 0, near >= 0 ? `they saw it in ${this.villages[near].name}` : '']];
          best = { id, why: parts.filter(p => p[1]).sort((a, b) => b[0] - a[0])[0][1], fit };
        }
      }
      v.goal = best.id; v.why = best.why;
    },
    // Someone worked on something. If it helps the current idea, it brings the village closer to it.
    think(p, job) {
      const k = p.village, v = this.villages[k]; if (v.tech.length >= Object.keys(S.TECHS).length || (v.doneAt || 0) > this.time) return; if (!v.goal || this.has(v, v.goal)) this.chooseIdea(k); if (!v.goal) { v.doneAt = this.time + 30; return; }
      const t = S.TECHS[v.goal], study = job === 'study'; if (!study && !t.jobs.includes(job)) return;
      const need = (v.needs || {})[t.want] || 0, fits = t.who.includes(p.mind);
      let gain = (study ? 1.5 * (p.mind === 'Scholar' ? 1.4 : 1) * (this.has(v, 'writing') ? 1.4 : 1) * (this.has(v, 'science') ? 1.5 : 1) * (this.survey(k).civic.school ? 1.5 : 1) * (this.survey(k).civic.library ? 1.33 : 1) : 0.4) * S.RACES[p.race].learn * (fits ? 1.7 : 1) * (1 + need);
      if (p.mind === 'Dreamer' && Math.random() < 0.04) { gain += t.cost * 0.12; this.remember(p, `I had a sudden idea about ${t.name.toLowerCase()}.`); }
      v.knowledge += gain; this.addIdea(k, v.goal, gain, p);
    },
    addIdea(k, id, gain, p) { const v = this.villages[k]; v.ideas[id] = (v.ideas[id] || 0) + gain; if (v.ideas[id] >= S.TECHS[id].cost) this.discover(k, id, p); },
    discover(k, id, p) {
      const v = this.villages[k], t = S.TECHS[id], was = this.age(v); if (this.has(v, id)) return;
      v.tech.push(id); delete v.ideas[id]; (v.found ||= {})[id] = { day: this.day, why: id === v.goal ? v.why : 'other villages showed them', by: p ? p.name : '' };
      this.log(`${v.name} discovered ${t.name.toLowerCase()}${v.found[id].why ? `: ${v.found[id].why}` : ''}.`); this.tell(k, `We discovered ${t.name.toLowerCase()}.`); if (p) this.remember(p, `I helped to discover ${t.name.toLowerCase()}.`);
      if (this.age(v) > was) { this.say(`${v.name} entered the ${S.AGES[this.age(v)]}.`); this.blasts.push({ x: v.x, z: v.z, t: 2, life: 2, size: 7, kind: 'bless' }); }
      if (id === 'roads') this.pave(k); this.changed = true; this.chooseIdea(k);
    },
    // Traders and visitors bring home what they saw.
    shareIdeas(p, other) {
      for (const [a, b] of [[p.village, other], [other, p.village]]) {
        const v = this.villages[a], o = this.villages[b], open = this.ready(v).filter(id => this.has(o, id)); if (!open.length) continue;
        const id = open.includes(v.goal) ? v.goal : open[Math.floor(Math.random() * open.length)], t = S.TECHS[id];
        if (Math.random() < 0.3 && a === p.village) this.remember(p, `In ${o.name} I saw ${t.name.toLowerCase()} at work.`); this.addIdea(a, id, t.cost * (this.has(v, 'printing') ? 0.2 : 0.1), a === p.village ? p : null);
      }
    },

    // --- buildings ---
    nextCivic(k, here) { const s = this.survey(k); if (s.next === undefined || s.nextWar !== this.busy(k)) { s.next = this.pickCivic(k, here); s.nextWar = this.busy(k); } return s.next; },
    pickCivic(k, here) {
      const v = this.villages[k], have = this.survey(k).civic, war = this.busy(k), list = Object.entries(S.CIVIC).filter(([id, c]) => this.has(v, c.tech) && here >= c.people && (id !== 'harbour' || this.coast(k) >= 0) && (id !== 'mine' || this.quarry(k) >= 0) && (id !== 'lighthouse' || this.portOf(k)) && (have[id] || 0) < (id === 'mill' ? Math.ceil(here / 16) : id === 'tower' ? (war || v.rank >= 3 ? 2 : 1) : id === 'workshop' ? Math.ceil(here / 26) : 1));
      if (!list.length) return null;
      const first = war ? 'tower' : (v.needs || {}).food > 0.5 ? 'mill' : ''; return (list.find(q => q[0] === first) || list[0])[0];
    },
    // Whoever is short of gold can pay with more wood instead. Returns the real price, or null if it cannot be paid.
    bill(v, c) { const lack = Math.max(0, c.gold - Math.floor(v.gold)), wood = Math.ceil(c.wood * (this.has(v, 'bronze') ? 0.7 : 1)) + lack * 2; return v.wood >= wood ? { wood, gold: c.gold - lack } : null; },
    // How many homes the village is working towards: a roof for everyone, and enough to call itself more.
    wantHomes(v, here, s) { const next = S.GROW[v.rank + 1]; return s.room < here + 3 || (next && next.homes && here >= next.people * 0.7 && s.homes < next.homes); },
    // The grade a home could have with what the village knows.
    bestGrade(v) { return this.has(v, 'steel') ? 2 : this.has(v, 'masonry') ? 1 : 0; },
    improveCost(v, grade) { return grade === 1 ? { wood: 8, gold: 3 } : { wood: 12, gold: 9 }; },
    pave(k, only) {
      const v = this.villages[k], w = this.world, n = w.n, ends = [];
      if (only !== undefined) ends.push(only); else this.area(v.x, v.z, 22 + (v.wide || 0), i => { if (this.owner[i] === k + 1 && this.obj[i] > S.OBJ.BUSH && this.obj[i] !== S.OBJ.FARM) ends.push(i); });
      this.area(v.x, v.z, 2.6, i => { if (this.walkable(i) && !w.river[i]) this.road[i] = 1; });
      for (const e of ends) { const g = this.route(v.x, v.z, i => i === e, 5000); if (g) for (const i of g.path) if (i !== e && !w.river[i] && this.obj[i] !== S.OBJ.FARM) { this.road[i] = 1; w.trees[i] = 0; if (this.obj[i] === S.OBJ.BUSH) this.obj[i] = 0; } }
      void n; this.changed = true;
    },

    // --- once per council: homes for the homeless, income, newcomers, and what the place may call itself ---
    grow(k, here) {
      const v = this.villages[k], s = this.survey(k); this.chooseIdea(k);
      const full = new Map(); for (const p of this.people) if (p.home !== null) { if (this.obj[p.home] !== S.OBJ.HOUSE) p.home = null; else full.set(p.home, (full.get(p.home) || 0) + 1); }
      for (const p of this.people) if (p.village === k && p.home === null) { const mate = p.partner && this.people.find(o => o.id === p.partner), i = mate && mate.village === k && mate.home !== null ? mate.home : this.homeFor(p, s.list, full); if (i === undefined) break; p.home = i; full.set(i, (full.get(i) || 0) + 1); }
      if (s.civic.market) v.gold += 2 + Math.floor(here / 6); if (s.civic.workshop) { v.wood += 7 * s.civic.workshop; v.gold += 5 * s.civic.workshop; }
      // A lively town draws young people from its friends.
      if (v.rank >= 2 && s.room > here + 1 && v.food > here * 2 && !this.busy(k) && Math.random() < 0.3 + v.rank * 0.1 + (s.civic.monument ? 0.3 : 0)) {
        const from = this.villages.map((o, j) => j).filter(j => j !== k && (this.villages[j].rank || 0) < v.rank && this.relation(k, j) > 15 && this.crowd(j) > 8 && near(v, this.villages[j]) < 130);
        const j = from[Math.floor(Math.random() * from.length)], p = j !== undefined && this.people.find(q => q.village === j && !q.partner && !q.order && q.age >= 16 && q.age < S.RACES[q.race].life * 0.5 && q.id !== this.villages[j].chief);
        if (p && this.reachable(j, k)) { p.village = k; p.home = null; p.task = null; this.remember(p, `I left ${this.villages[j].name} for a new life in ${v.name}.`); this.log(`${p.name} moved from ${this.villages[j].name} to the ${S.RANKS[v.rank].toLowerCase()} of ${v.name}.`); }
      }
      let rank = 0; const meets = (g, ease) => here >= g.people * ease && (!g.homes || s.homes >= g.homes) && (!g.techs || v.tech.length >= g.techs) && (g.builds || []).every(b => s.civic[b]);
      for (let r = 1; r < S.GROW.length; r++) if (meets(S.GROW[r], r <= v.rank ? 0.7 : 1)) rank = r; else break;
      if (rank !== v.rank) {
        const up = rank > v.rank, name = S.RANKS[rank].toLowerCase(); v.rank = rank;
        if (up && rank > 1) { this.say(`${v.name} has grown into a ${name}.`); this.tell(k, `${v.name} is a ${name} now.`); this.blasts.push({ x: v.x, z: v.z, t: 2, life: 2, size: 10, kind: 'bless' }); } else if (!up) this.log(`${v.name} is only a ${name} now.`);
        this.changed = true;
      }
    },
    // What is still missing for the next step, in plain words.
    missing(k) {
      const v = this.villages[k], g = S.GROW[v.rank + 1], here = this.crowd(k), s = this.survey(k), out = []; if (!g) return null;
      if (here < g.people) out.push(`${g.people - here} more ${g.people - here === 1 ? 'person' : 'people'}`); if (g.homes && s.homes < g.homes) out.push(`${g.homes - s.homes} more homes`); if (g.techs && v.tech.length < g.techs) out.push(`${g.techs - v.tech.length} more discoveries`);
      for (const b of g.builds || []) if (!s.civic[b]) out.push(`a ${S.CIVIC[b].label}`); return out;
    },
    // Worlds saved before discoveries existed keep what they had learned.
    learnOld(v) { v.tech = []; v.ideas = {}; v.rank ??= 1; const k = v.knowledge || 0; if (k >= 60) v.tech.push('plough', 'pottery'); if (k >= 220) v.tech.push('bronze', 'weapons', 'masonry'); if (k >= 520) v.tech.push('herbs', 'writing', 'iron'); },
  });
  const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
})();
