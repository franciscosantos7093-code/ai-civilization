// Everyone's life, kept for good: what they did, how it changed them, who their family was. The dead stay in the records.
(() => {
  const S = Sandbox, clamp = S.clamp, KEEP = 1200;
  // Things people are remembered for: [what they said about it, id, title, how famous it makes them].
  S.DEEDS = {
    leader: ['Leader', /chose me as/, 12], founder: ['Founder', /^We founded|^We settled at/, 7], discovery: ['Discoverer', /I helped to discover/, 5], master: ['Master of a craft', /I am a master/, 6], builder: ['Builder of great works', /^I built the/, 4], victor: ['Victor in war', /We won the battle/, 6], warrior: ['Feared fighter', /^I defeated/, 3],
    healer: ['Healer of many', /^I looked after/, 1.2], sailor: ['Sailor', /^I sailed to/, 1.5], dreamer: ['Lived a dream', /^My dream came true/, 5], owner: ['Business owner', /^I opened|^I took over/, 4], mender: ['Rebuilder', /^I repaired/, 1], traveller: ['Traveller', /^I visited/, 0.8], rebel: ['Ousted ruler', /ended my rule/, 4], raider: ['Raider', /^I raided/, 2], survivor: ['Survivor of a disaster', /thrown through the air|carried me away|burning rock/, 2],
  };
  // What living through something does to a character.
  const SHAPES = [
    [/We won the battle|^I defeated/, 'brave', 0.07], [/defeated me|afraid|ran from|thrown through/, 'brave', -0.045], [/carried me away|burning rock/, 'brave', 0.03], [/^I looked after|looked after me|ship brought me home/, 'kind', 0.05], [/was born\./, 'kind', 0.04], [/stole .* from me|caught me and beat|raided us/, 'kind', -0.06], [/argued with/, 'kind', -0.012], [/^I sailed|^I visited|for the first time|I saw .* at work|somewhere new/, 'curious', 0.025],
    [/I am a master|^I built|^I opened|^I repaired/, 'diligent', 0.05], [/went bankrupt|ended my rule/, 'diligent', -0.08], [/^My (partner|child) .*(died|fell)/, 'calm', -0.09], [/got well|My dream came true|feast/, 'calm', 0.035], [/sudden rage/, 'calm', -0.05], [/filled with happiness/, 'calm', 0.05], [/uprising/, 'calm', -0.03],
  ];
  const NOW = { brave: ['more fearful', 'braver'], kind: ['harder', 'kinder'], curious: ['more set in my ways', 'more curious'], diligent: ['more easy-going', 'more hard-working'], calm: ['more short-tempered', 'calmer'] };
  // Of two opposite changes only the later one still holds.
  const lastWords = grown => { const now = new Map(); for (const e of grown) { const q = e.text.replace(/.*made me (.*)\./, '$1'), t = Object.keys(NOW).find(k => NOW[k].includes(q)); now.delete(t); now.set(t, q); } return [...now.values()]; };
  const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1], times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;

  Object.assign(S.Sim.prototype, {
    startLives() { this.graves = []; this.graveMap = new Map(); },
    // Living or dead: whoever this number belongs to.
    person(id) { return this.byId(id) || this.graveMap.get(id) || null; },
    // Called for every memory: is it something to be remembered for, and does it change who they are?
    imprint(p, text) {
      for (const id in S.DEEDS) if (S.DEEDS[id][1].test(text)) { const d = (p.deeds ||= {})[id] ||= { n: 0, day: this.day, text }; d.n++; break; }
      if (!p.traits || p.age < 5) return; for (const [pattern, trait, by] of SHAPES) if (pattern.test(text)) {
        const young = p.age < 25 ? 1.5 : 1, was = p.traits[trait], now = p.traits[trait] = clamp(was + by * young, -1, 1), k = Math.round(was * 2.5), j = Math.round(now * 2.5);
        if (k !== j && (p.changed ||= {})[trait] !== j) { p.changed[trait] = j; const word = NOW[trait][j > k ? 1 : 0]; p.life.push({ day: this.day, text: `What I lived through made me ${word}.` }); }
      }
    },
    fameOf(x) { let f = 0; for (const id in x.deeds || {}) if (S.DEEDS[id]) f += S.DEEDS[id][2] * Math.min(8, x.deeds[id].n) ** 0.6; return f + (x.kids || []).length * 0.4; },
    titlesOf(x) { return Object.entries(x.deeds || {}).filter(([id]) => S.DEEDS[id]).sort((a, b) => S.DEEDS[b[0]][2] * b[1].n ** 0.6 - S.DEEDS[a[0]][2] * a[1].n ** 0.6).map(([id, d]) => ({ id, title: S.DEEDS[id][0], n: d.n, day: d.day })); },
    // How many children a mother would like, three to eight.
    familyWish(m) { return Math.max(1, Math.round(3.4 + S.hash(m.id, 4, 71) * 3.4 + (m.traits.kind || 0) * 0.7 + (this.villages[m.village].focus === 'Growth' ? 1 : 0))); },
    // A child joins the family of both parents.
    joinFamily(child, mother, father) { child.bornDay = this.day; child.bornAt = this.villages[child.village].name; for (const p of [mother, father]) (p.kids ||= []).push(child.id); },
    // Someone has died: write their page in the records.
    bury(p) {
      if (this.graveMap.has(p.id)) return; const g = { id: p.id, name: p.name, race: p.race, female: p.female, mixed: p.mixed, village: this.villages[p.village].name, bornDay: p.bornDay, bornAt: p.bornAt, died: this.day, age: Math.floor(p.age), cause: p.cause || 'old age', parents: p.parents, loves: p.loves || (p.partner ? [p.partner] : []), kids: p.kids || this.people.filter(o => o.parents.includes(p.id)).map(o => o.id), job: this.profession(p), traits: p.traits, deeds: p.deeds || {}, dreams: p.dreams, coins: Math.floor(p.coins || 0), life: this.keyMoments(p, 16), dead: true };
      this.graves.push(g); this.graveMap.set(g.id, g); if (this.graves.length > KEEP) this.forget();
    },
    // When the records are full, the least known people without living family go first.
    forget() { const tied = new Set(); for (const p of this.people) for (const id of p.parents) { tied.add(id); const g = this.graveMap.get(id); if (g) g.parents.forEach(q => tied.add(q)); } const loose = this.graves.filter(g => !tied.has(g.id)).sort((a, b) => this.fameOf(a) - this.fameOf(b)).slice(0, Math.floor(KEEP / 10)); const out = new Set(loose.map(g => g.id)); if (!out.size) out.add(this.graves[0].id); this.graves = this.graves.filter(g => !out.has(g.id)); for (const id of out) this.graveMap.delete(id); },
    // The moments that mattered, in order, without repeating the same kind too often.
    keyMoments(p, most) { const kinds = {}, all = p.life || []; const keep = all.map((e, k) => { const kind = e.text.replace(/[A-Z][a-z]+|\d+/g, '').slice(0, 18); kinds[kind] = (kinds[kind] || 0) + 1; return { e, k, s: (k === 0 ? 9 : 0) + 3 / kinds[kind] + (/partner|born|chose|founded|dream|master|opened|died|fell/.test(e.text) ? 2 : 0) }; }); return keep.sort((a, b) => b.s - a.s).slice(0, most).sort((a, b) => a.k - b.k).map(q => q.e); },
    family(x) {
      const get = ids => [...new Set(ids)].map(id => this.person(id)).filter(q => q && q.id !== x.id), kidsOf = q => q.kids && q.kids.length ? q.kids : this.people.filter(o => o.parents.includes(q.id)).map(o => o.id), parents = get(x.parents || []);
      const kids = get(kidsOf(x)); return { grandparents: get(parents.flatMap(q => q.parents || [])), parents, siblings: get(parents.flatMap(kidsOf)), partners: get([...(x.loves || []), ...(x.partner ? [x.partner] : [])]), children: kids, grandchildren: get(kids.flatMap(kidsOf)) };
    },
    // The story of a life, told from what really happened.
    biography(x) {
      const dead = !!x.dead, he = x.female ? 'She' : 'He', his = x.female ? 'Her' : 'His', was = dead ? 'was' : 'is', had = dead ? 'had' : 'has', f = this.family(x), names = l => list(l.map(q => q.name)), out = [], town = dead ? x.village : this.villages[x.village].name, T = x.traits || {}, nature = Object.entries(S.CHARACTER).filter(([k]) => Math.abs(T[k]) > 0.3).sort((a, b) => Math.abs(T[b[0]]) - Math.abs(T[a[0]])).slice(0, 3).map(([k, w]) => w[T[k] > 0 ? 1 : 0]);
      out.push(x.bornDay ? `${x.name} was born on day ${x.bornDay} in ${x.bornAt}${f.parents.length ? `, the child of ${names(f.parents)}` : ''}${f.siblings.length ? `, and grew up with ${f.siblings.length > 3 ? `${f.siblings.length} brothers and sisters` : names(f.siblings)}` : ''}.` : `Nobody wrote down where ${x.name} was born. ${he} was already grown when the records of ${town} began.`);
      const job = dead ? x.job : this.profession(x); out.push(`${he} ${was} ${nature.length ? list(nature) : 'neither one thing nor another'}${job && job !== 'Child' ? `, and ${dead ? 'lived' : 'lives'} as ${/^[aeiou]/i.test(job) ? 'an' : 'a'} ${job.toLowerCase()}` : ''}${town ? ` in ${town}` : ''}.`);
      const grown = (x.life || []).filter(e => /What I lived through made me/.test(e.text)); if (grown.length) out.push(`Life changed ${x.female ? 'her' : 'him'}: ${list(lastWords(grown).map(q => q.replace('my ways', x.female ? 'her ways' : 'his ways')).slice(-3))}.`);
      if (f.partners.length) out.push(`${he} shared ${his.toLowerCase()} life with ${names(f.partners)}.${f.children.length ? ` ${his} ${f.children.length === 1 ? 'child is' : `${f.children.length} children are`} ${names(f.children.slice(0, 6))}.` : ''}${f.grandchildren.length ? ` There ${f.grandchildren.length === 1 ? 'is one grandchild' : `are ${f.grandchildren.length} grandchildren`}.` : ''}`);
      const d = x.deeds || {}, say = []; if (d.leader) say.push(`led the people${d.leader.n > 1 ? ' more than once' : ''}, first on day ${d.leader.day}`); if (d.founder) say.push('helped to found a village'); if (d.discovery) say.push(`had a part in ${d.discovery.n === 1 ? 'a discovery' : `${d.discovery.n} discoveries`}`); if (d.master) say.push('became a master of a craft'); if (d.builder) say.push(`built ${d.builder.n === 1 ? 'a public building' : `${d.builder.n} public buildings`}`); if (d.owner) say.push('ran a business'); if (d.victor) say.push(`won ${d.victor.n === 1 ? 'a battle' : `${d.victor.n} battles`}`); if (d.warrior) say.push(`beat an enemy in combat ${times(d.warrior.n)}`); if (d.healer) say.push(`nursed the sick ${times(d.healer.n)}`); if (d.sailor) say.push(`crossed the sea ${times(d.sailor.n)}`); if (d.raider) say.push(`went raiding ${times(d.raider.n)}`); if (d.survivor) say.push('lived through a disaster');
      if (say.length) out.push(`${he} ${list(say.slice(0, 7))}.`); if ((x.dreams || []).length) out.push(`${his} dream came true: to ${list(x.dreams.filter(q => S.GOALS[q]).slice(0, 3).map(q => S.GOALS[q].text))}.`); else if (!dead && x.dream) out.push(`${his} dream is to ${S.GOALS[x.dream.id].text}.`);
      if (dead) out.push(`${x.name} ${x.cause === 'battle' ? 'fell in battle' : `died of ${x.cause}`} on day ${x.died}, ${x.age} years old${f.children.length ? `, and is remembered by ${f.children.some(q => !q.dead) ? names(f.children.filter(q => !q.dead).slice(0, 4)) : 'a family that is gone'}` : ''}.`); void had; return out;
    },
    // Search and sort everyone who ever lived here.
    everyone({ find = '', show = 'famous', village = '' } = {}) { const q = find.trim().toLowerCase(), all = show === 'dead' ? this.graves : show === 'living' ? this.people : [...this.people, ...this.graves]; return all.filter(x => (!q || x.name.toLowerCase().includes(q)) && (!village || (x.dead ? x.village : this.villages[x.village].name) === village)).map(x => ({ x, fame: this.fameOf(x) })).sort((a, b) => show === 'dead' ? b.x.died - a.x.died : b.fame - a.fame); },
  });
  const react = S.Sim.prototype.react; S.Sim.prototype.react = function (p, text) { this.imprint(p, text); react.call(this, p, text); };

  // --- the screen "People" ------------------------------------------------------------------------
  const add = (parent, tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; parent.append(e); return e; };
  const view = { find: '', show: 'famous', id: 0 };
  S.showPeople = function (box, sim, go, id) {
    if (id !== undefined) view.id = id; box.replaceChildren(); const x = view.id && sim.person(view.id); if (x) return page(box, sim, x, go);
    const row = add(box, 'div', '', 'finder'), find = add(row, 'input'); find.type = 'search'; find.placeholder = 'Find a name'; find.value = view.find; find.setAttribute('aria-label', 'Find a name');
    const pick = add(row, 'select'); pick.setAttribute('aria-label', 'Who to show'); for (const [v, t] of [['famous', 'Best known'], ['living', 'Living'], ['dead', 'Those who died']]) { const o = add(pick, 'option', t); o.value = v; } pick.value = view.show;
    const out = add(box, 'div', '', 'folk'), fill = () => {
      out.replaceChildren(); const all = sim.everyone(view); add(out, 'p', `${all.length} ${all.length === 1 ? 'person' : 'people'}${all.length > 60 ? ', the first 60 are shown' : ''}.`, 'help');
      for (const { x } of all.slice(0, 60)) { const b = add(out, 'button', '', 'soul'), t = sim.titlesOf(x)[0]; b.append(S.icon(x.race)); add(b, 'b', x.name); add(b, 'span', `${t ? t.title : x.dead ? x.job : sim.profession(x)}, ${x.dead ? x.village : sim.villages[x.village].name}`); add(b, 'small', x.dead ? `${x.age} years, died day ${x.died}` : `${Math.floor(x.age)} years old`); b.addEventListener('click', () => { view.id = x.id; S.showPeople(box, sim, go); }); }
    };
    find.addEventListener('input', () => { view.find = find.value; fill(); }); pick.addEventListener('change', () => { view.show = pick.value; fill(); }); fill();
  };
  function page(box, sim, x, go) {
    const top = add(box, 'div', '', 'finder'), back = add(top, 'button', 'All people'); back.addEventListener('click', () => { view.id = 0; S.showPeople(box, sim, go); }); if (!x.dead) add(top, 'button', `Go to ${x.name}`).addEventListener('click', () => go(x));
    const h = add(box, 'h2', '', 'soulname'); h.append(S.icon(x.race), x.name); const titles = sim.titlesOf(x); if (titles.length) { const r = add(box, 'div', '', 'medals'); for (const t of titles.slice(0, 8)) add(r, 'span', t.title + (t.n > 1 ? ` ×${t.n}` : '')); }
    for (const t of sim.biography(x)) add(box, 'p', t, 'bio');
    const f = sim.family(x), tree = add(box, 'div', '', 'tree'); add(box, 'h3', 'Family'); box.append(tree); let any = false;
    for (const [k, label] of [['grandparents', 'Grandparents'], ['parents', 'Parents'], ['siblings', 'Brothers and sisters'], ['partners', 'Partner'], ['children', 'Children'], ['grandchildren', 'Grandchildren']]) { if (!f[k].length) continue; any = true; const r = add(tree, 'div', '', 'kin'); add(r, 'small', label); const l = add(r, 'div'); for (const q of f[k].slice(0, 14)) { const b = add(l, 'button', q.name + (q.dead ? ' †' : '')); b.setAttribute('aria-label', `${q.name}${q.dead ? ', dead' : ''}. Open their life.`); b.addEventListener('click', () => { view.id = q.id; S.showPeople(box, sim, go); box.closest('.screen').scrollTop = 0; }); } } if (!any) add(tree, 'p', 'No family is known.', 'help');
    const life = x.life || []; if (life.length) { add(box, 'h3', 'In their own words'); for (const e of [...life].reverse()) { const r = add(box, 'div', '', 'event'); add(r, 'small', `Day ${e.day}`); add(r, 'span', e.text); } }
  }
})();
