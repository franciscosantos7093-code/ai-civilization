// Connects the buttons, mouse and touch to the world, and runs the frame loop.
(async () => {
  const S = Sandbox, $ = id => document.getElementById(id);
  const canvas = $('view'), world = new S.World(), camera = new S.Camera(world), editor = new S.Editor(world), sim = new S.Sim(world);
  let renderer, tool = S.TOOLS[0], group = 'people', speed = 1, lastSpeed = 1, selected = null, held = null, hover = null, stroke = null, current = null, paused = false;
  let heightsNew = true, landNew = true, pending = 0, uiTimer = 0, slowTimer = 0, saveTimer = 0, saving = false;

  let saidAt = 0;
  const say = text => { $('log').textContent = text; saidAt = performance.now(); };       // an answer to what you just did; news waits a moment
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function stopWith(text) { paused = true; $('stopText').textContent = text; $('stop').hidden = false; }
  $('stopGo').addEventListener('click', () => location.reload());
  const line = (parent, text, tag = 'p') => { const el = document.createElement(tag); el.textContent = text; parent.append(el); return el; };
  const setting = (key, value) => { try { if (value === undefined) return localStorage.getItem('ai-civ-' + key); localStorage.setItem('ai-civ-' + key, value); } catch { /* not remembered */ } return null; };
  try { renderer = new S.Renderer(canvas, world); }
  catch (error) { stopWith(`${error.message} Try a newer browser, or turn on hardware acceleration in its settings.`); return; }
  // Phones sometimes take the graphics chip away from a page in the background.
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); save(); stopWith('Your device took back the graphics memory. Your world is saved.'); });

  // --- worlds: saving, opening, creating ------------------------------------------
  const newId = () => 'w' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  let saveAgain = false, savingNow = null, opening = false, broken = false;
  const record = () => { drawMapLand(); const c = document.createElement('canvas'); c.width = c.height = 129; c.getContext('2d').putImageData(mapLand, 0, 0); return { id: current.id, name: current.name, updated: Date.now(), day: sim.day, people: sim.people.length, animals: sim.animals.length, picture: c.toDataURL('image/jpeg', 0.8), land: world.snapshot(), life: sim.save() }; };
  async function save() {
    if (!current || opening || broken) return;                          // never store a world that is half open or damaged
    if (saving) { saveAgain = true; return savingNow; }                // something is being saved already: save once more right after it
    saving = true; saveAgain = false; let done; savingNow = new Promise(ok => { done = ok; });
    try {
      await S.Store.put(record());
      setting('last', current.id);
    } catch (error) { console.warn('Saving failed:', error); say(error && error.name === 'QuotaExceededError' ? 'This device has no room left, so the world was not saved. Delete a world you do not need.' : 'This world could not be saved in this browser.'); }
    saving = false; if (saveAgain) await save(); done();
  }
  function entered(about) {                              // after any world was opened or made
    current = about; selected = held = null; stopFollowing(); editor.past.length = editor.future.length = 0;
    $('worldName').value = about.name; customTools(); landChanged(); showStats(); showPanels(); lookAtVillage();
  }
  async function openWorld(id) {
    // The world that is open now is only let go when the new one has really been opened. If its record is damaged, the second copy is used.
    if (saving) await savingNow; const cells = world.heights.length, was = current, keep = was && structuredClone({ land: world.snapshot(), life: sim.save() }); let why = 'it was not found'; opening = true;
    try {
      for (const second of [false, true]) {
        const d = await (second ? S.Store.backup(id) : S.Store.get(id)).catch(() => null); if (!d) continue; why = S.Store.fault(d, cells); if (why) continue;
        try { world.restore(d.land); sim.load(d.life); sim.tick(0.1); entered({ id, name: d.name }); broken = false; if (second) setTimeout(() => say(`The last save of ${d.name} was damaged, so the copy from day ${d.day} was opened.`), 50); return true; }
        catch (error) { why = 'it could not be read'; console.warn('Opening failed:', error); if (keep) { world.restore(keep.land); sim.load(structuredClone(keep.life)); entered(was); } }
      }
    } finally { opening = false; }
    say(`This world could not be opened: ${why}.${was ? ` ${was.name} is still here.` : ''}`); return false;
  }
  function makeWorld({ name, seed, shape, races, villages, animals }) {
    broken = false; world.generate(seed, shape); sim.populate({ villages, races, animals }); entered({ id: newId(), name });
  }
  function lookAtVillage() { const v = sim.villages[0]; if (v) { camera.goTo(v.x, v.z, 34); camera.openYaw(); } else camera.goTo(world.size / 2, world.size / 2, 260); }

  let sureId = null, firstVillage = -1;
  async function showWorlds(open = true) {
    $('worlds').hidden = !open; paused = open || !$('maker').hidden;
    if (!open) return;
    $('worldNote').textContent = 'Saving…'; await save();
    const list = await S.Store.list().catch(() => []); $('worldList').replaceChildren(); sureId = null;
    $('worldNote').textContent = 'Worlds are kept in this browser on this device.';
    for (const w of list) {
      const box = line($('worldList'), '', 'div'); box.className = 'world' + (current && w.id === current.id ? ' now' : '');
      const img = document.createElement('img'); img.alt = ''; if (/^data:image\//.test(w.picture)) img.src = w.picture; box.append(img);
      const side = line(box, '', 'div'); line(side, w.name, 'b'); line(side, `Day ${w.day}, ${w.people} people, ${w.animals} animals`, 'small');
      const row = line(side, '', 'div'); row.className = 'row';
      const play = line(row, current && w.id === current.id ? 'Continue' : 'Play', 'button'); play.addEventListener('click', async () => { if (current && w.id === current.id || await openWorld(w.id)) { showWorlds(false); say(`Welcome to ${w.name}.`); save(); } else $('worldNote').textContent = $('log').textContent; });
      const del = line(row, 'Delete', 'button');
      del.addEventListener('click', async () => {
        if (sureId !== w.id) { sureId = w.id; for (const b of $('worldList').querySelectorAll('.sure')) { b.textContent = 'Delete'; b.className = ''; } del.textContent = 'Delete for good?'; del.className = 'sure'; return; }
        await S.Store.remove(w.id); if (current && w.id === current.id) current = null;
        showWorlds();
      });
    }
    $('worldsClose').hidden = !current;
  }
  const form = { shape: 'continent', races: new Set(Object.keys(S.RACES)) };
  function buildCreateForm() {
    const tiny = new S.World();
    const shapes = { continent: 'Continent', islands: 'Islands', archipelago: 'Many islands', mountains: 'Mountains', lakes: 'Lake land' };
    const drawShapes = () => { for (const b of $('nShape').children) { tiny.generate(Math.floor(Number($('nSeed').value)) || 0, b.dataset.shape); b.querySelector('canvas').getContext('2d').putImageData(landPicture(tiny, 4), 0, 0); } };
    for (const id in shapes) { const b = line($('nShape'), '', 'button'); b.type = 'button'; b.dataset.shape = id; const c = document.createElement('canvas'); c.width = c.height = 65; b.append(c, shapes[id]); b.addEventListener('click', () => { form.shape = id; pressed($('nShape').children, x => x === b); }); }
    for (const race in S.RACES) { const b = line($('nRaces'), '', 'button'); b.type = 'button'; b.append(S.TOOLS.find(t => t.race === race).thumb(), S.RACES[race].plural); b.setAttribute('aria-pressed', true); b.addEventListener('click', () => { form.races.has(race) ? form.races.delete(race) : form.races.add(race); b.setAttribute('aria-pressed', form.races.has(race)); }); }
    pressed($('nShape').children, b => b.dataset.shape === form.shape);
    $('nSeed').addEventListener('change', drawShapes); $('nDice').addEventListener('click', () => { $('nSeed').value = Math.floor(Math.random() * 100000); drawShapes(); });
    $('nVillages').addEventListener('input', () => { $('nVillagesOut').textContent = $('nVillages').value; });
    $('create').addEventListener('submit', e => {
      e.preventDefault(); $('nCreate').disabled = true; $('nCreate').textContent = 'Creating…';
      setTimeout(async () => {
        const name = $('nName').value.trim() || 'New world', races = [...form.races];
        makeWorld({ name, seed: Math.floor(Number($('nSeed').value)) || 0, shape: form.shape, races: races.length ? races : ['Human'], villages: races.length ? Number($('nVillages').value) : 0, animals: Number($('nAnimals').value) });
        await save(); $('nName').value = ''; $('nSeed').value = Math.floor(Math.random() * 100000);
        $('nCreate').disabled = false; $('nCreate').textContent = 'Create world'; showWorlds(false); say(`${name} is ready.`);
      }, 40);
    });
    let drawn = false; return () => { if (!drawn) { drawn = true; setTimeout(drawShapes, 60); } };
  }

  // --- telling everyone what changed -------------------------------------------
  function landChanged(done = true) {
    heightsNew = landNew = true;
    if (!done) return;
    sim.landChanged();
    $('water').value = world.water; $('undo').disabled = !editor.past.length; $('redo').disabled = !editor.future.length;
    clearTimeout(saveTimer); saveTimer = setTimeout(save, 2500);
  }

  // --- numbers, lists and cards ----------------------------------------------------
  function showStats() {
    $('sPeople').textContent = sim.people.length; $('sAnimals').textContent = sim.animals.length;
    let homes = 0; for (const o of sim.obj) if (o === S.OBJ.HOUSE) homes++;
    $('sHomes').textContent = homes;
    $('clock').textContent = innerWidth < 560 ? `Day ${sim.day}` : `Day ${sim.day}, ${String(Math.floor(sim.hour)).padStart(2, '0')}:00`;
  }
  function showPanels() {
    if (!$('panel').hidden) {
      showPacts();
      $('history').replaceChildren(); sim.events.slice(0, 25).forEach(e => line($('history'), e));
      while ($('villages').children.length > sim.villages.length) $('villages').lastChild.remove();
      sim.villages.forEach((v, k) => {
        let b = $('villages').children[k];
        if (!b) { b = line($('villages'), '', 'button'); b.append(document.createElement('canvas')); line(b, '', 'b'); line(b, '', 'small'); b.addEventListener('click', () => { if (sim.villages[k]) goToVillage(k); if (innerWidth < 700) togglePanel(); }); }
        const c = sim.crowd(k);
        if (b.dataset.race !== v.race) { b.dataset.race = v.race; b.children[0].replaceWith(S.villageThumb(v.race, 44)); }
        b.children[1].textContent = v.name; b.children[2].textContent = c ? `${S.RANKS[v.rank]}, ${c} ${S.RACES[v.race].plural.toLowerCase()}, ${S.AGES[sim.age(v)]}` : 'Abandoned';
      });
    }
    $('drought').checked = sim.drought; $('seasons').checked = sim.clime.seasons; if (document.activeElement !== $('warm')) $('warm').value = sim.clime.warm; if (document.activeElement !== $('wet')) $('wet').value = sim.clime.wet;
    showCard();
  }
  function goToVillage(k) { const v = sim.villages[k]; stopFollowing(); camera.goTo(v.x, v.z, Math.min(camera.distance, 40)); selected = v; showCard(true); say(`This is ${v.name}.`); }
  const DOING = { wall: 'building the fortress', sail: 'on a ship', drink: 'getting water', eat: 'getting something to eat', sleep: 'sleeping', talk: 'going to talk', explore: 'wandering', home: 'heading home',
    gather: 'gathering food', chop: 'cutting wood', tend: 'looking after the fields', fish: 'fishing', weave: 'weaving cloth', confront: 'going to have it out with someone', teach: 'teaching a child', leave: 'leaving for a new home', attend: 'being with the others', saw: 'sawing boards at the sawmill', serve: 'working for a wage', forge: 'making tools at the smithy', house: 'building a house', civic: 'building something for everyone', improve: 'rebuilding a home', care: 'looking after someone who is ill', farm: 'making a farm', well: 'digging a well', study: 'studying', train: 'training', mine: 'mining', plant: 'planting a tree', hunt: 'hunting', trade: 'going to trade', raid: 'going to raid', march: 'marching to war', fight: 'fighting', settle: 'travelling to a new land', visit: 'visiting friends in another village' };
  editor.sim = sim; sim.livePhysics = true;          // things in motion are worked out for every picture
  // Where someone's feet are: the ground, a bridge, or the deck of a ship.
  const levelOf = (p, q) => p && (p.sails || p.aboard || (p.fish && sim.waterKind(q.x, q.z) !== 'river')) ? world.water + 0.12 : sim.floorAt(q.x, q.z);
  const SAYS = { wall: ['Higher, stronger!', 'One more piece.'], sail: ['The sea is wide.', 'Hold on tight!'], drink: ['I need water.', 'So thirsty.'], eat: ['Time to eat.', 'I could eat a horse.'], sleep: ['Zzz…', 'Zzz…'], talk: ['Good to see you!', 'Have you heard the news?'], explore: ['What is over there?', 'I like this place.'], home: ['Time to go home.', 'I miss home.'],
    gather: ['These look ripe.', 'Food for everyone.'], chop: ['We need wood.', 'This tree will do.'], tend: ['Good soil here.', 'It will be a fine harvest.'], fish: ['Shh. Something is biting.', 'Come on, little fish.'], weave: ['Winter is coming.', 'This will make a good coat.'], confront: ['We need to talk. Now.', 'This cannot go on.'], teach: ['Watch my hands.', 'Now you try.'], leave: ['I will not look back.', 'Everything I own is in this sack.'], attend: ['I am glad we are all here.', 'I will remember this day.'], saw: ['Straight and even.', 'Mind your fingers!'], serve: ['How can I help?', 'Pay day is soon.'], forge: ['Strike while it is hot!', 'This one will last.'], house: ['A roof for us.', 'One more beam.'], civic: ['This is for all of us.', 'Our town is growing!'], improve: ['Stone will last.', 'Higher!'], care: ['Drink this, slowly.', 'You will be well soon.'], farm: ['Good soil here.', 'This will feed us.'], well: ['Water is near.', 'Keep digging.'],
    study: ['Why does it work?', 'I see a pattern.'], train: ['Stronger every day.', 'Again!'], mine: ['Gold, I know it.', 'Listen to that rock.'], plant: ['Grow tall.', 'The forest thanks us.'], hunt: ['Quiet now…', 'I see tracks.'], trade: ['A fair price!', 'This will sell.'], raid: ['Take what you can.', 'They will not see us.'], march: ['For our village!', 'Stay together.'], fight: ['Hold the line!', 'For our home!'], settle: ['A new land!', 'Are we there yet?'], visit: ['I brought a gift.', 'It has been too long!'] };
  const inner = p => { const f = sim.feelings(p), n = Math.floor(sim.time / 9) + p.id; if (n % 3) return null; return p.sick ? 'I feel so ill…' : f.grief > 30 ? 'I miss them.' : f.anger > 35 ? 'This is not right!' : p.chill > 0.5 ? 'So cold…' : f.joy > 30 ? 'What a good day!' : p.dream && n % 2 ? `One day I will ${S.GOALS[p.dream.id].text}.` : null; };
  const thought = p => p.fear && sim.time < p.fear.until ? 'Run!' : p.task ? (p.task.what === 'attend' && p.task.other === 'funeral' && !p.task.path.length ? ['Goodbye, my friend.', 'We will not forget you.'][p.id % 2] : '') || inner(p) || talkLine(p) || SAYS[p.task.what][p.id % 2] : 'Hmm…';
  // People speak differently to someone of another people.
  function talkLine(p) { if (p.task.what !== 'talk') return null; const o = sim.people.find(q => q.id === p.task.other); return o && o.race !== p.race ? S.GREET[o.race][p.id % 2] : null; }
  function mood(p) {
    const f = sim.feelings(p), m = sim.moodOf(p), top = Object.entries({ joy: f.joy, grief: f.grief, anger: f.anger, fear: f.fear }).sort((a, b) => b[1] - a[1])[0];
    return p.fear && sim.time < p.fear.until ? 'terrified' : p.sick ? 'ill' : p.health < 45 ? 'in pain' : top[1] > 22 && top[0] !== 'joy' ? { grief: 'grieving', anger: 'angry', fear: 'afraid' }[top[0]] : m < 35 ? 'miserable' : m < 50 ? 'restless' : m > 74 || top[1] > 25 ? 'happy' : 'content';
  }
  const bar = (body, label, value) => { const row = line(body, label, 'div'); row.className = 'bar'; row.setAttribute('role', 'img'); row.setAttribute('aria-label', `${label}: ${Math.round(S.clamp(value, 0, 100))} of 100`); const b = document.createElement('span'), f = document.createElement('i'); f.style.width = S.clamp(value, 0, 100) + '%'; b.append(f); row.append(b); };
  function showCard(fresh) {
    $('card').hidden = !selected;
    if (!selected) return;
    const p = selected, body = $('cBody'), keep = $('card').scrollTop, isVillage = !!p.focus, isAnimal = !!p.kind || !!p.sails;
    $('cMindWrap').hidden = isVillage || isAnimal || !sim.people.includes(p); $('cFocusWrap').hidden = !isVillage; $('cLife').hidden = isVillage || isAnimal; $('cTech').hidden = $('cCharts').hidden = !isVillage; $('follow').hidden = isVillage; $('cBodyRow').hidden = isVillage || isAnimal || !sim.people.includes(p);
    if (document.activeElement !== $('cMind') && !isVillage && !isAnimal) $('cMind').value = p.mind;
    if (document.activeElement !== $('cFocus') && isVillage) $('cFocus').value = p.focus;
    body.replaceChildren();
    if (isVillage) {
      const k = sim.villages.indexOf(p), r = S.RACES[p.race], c = sim.crowd(k), folk = sim.people.filter(q => q.village === k), idea = p.goal && S.TECHS[p.goal], seen = sim.survey(k);
      $('cName').replaceChildren(S.icon(p.race), p.name);
      line(body, `${S.FOCUS[p.focus].about}`); line(body, `${S.RANKS[p.rank]}, ${S.AGES[sim.age(p)]}`, 'strong'); line(body, c ? `${c} ${r.plural.toLowerCase()} live here. ${r.about}` : 'No one lives here any more.');
      line(body, `Stores: ${Math.floor(p.food)} food, ${Math.floor(p.wood)} wood, ${Math.floor(p.gold)} gold`);
      if (c) {
        const gov = S.GOVS[p.gov || 'chief']; bar(body, 'Contentment', p.order ?? 60); line(body, `${gov.name}. ${gov.about} Tax ${Math.round((p.tax ?? gov.tax) * 100)}%.`);
        line(body, `Food costs ${sim.price(p, c, 'food').toFixed(1)} gold, wood ${sim.price(p, c, 'wood').toFixed(1)}.`);
        line(body, `${world.zoneAt(p.x, p.z)}, ${Math.round(sim.warmth(p.x, p.z))}°, ${sim.weatherAt(p.x, p.z).toLowerCase()}.`); const ill = folk.filter(q => q.sick).length; if (ill) line(body, `${ill} ${ill === 1 ? 'person is' : 'people are'} ill.`);
      }
      if (c && p.crisis) line(body, `Crisis since day ${p.crisis.day}: ${p.crisis.why}.`); if (c && (p.firms || []).length) line(body, `${p.firms.length} ${p.firms.length === 1 ? 'business' : 'businesses'}. A day's wage is ${(p.wage || 0).toFixed(1)} gold.`);
      bar(body, 'Strength', folk.length ? folk.reduce((s, q) => s + q.strength, 0) / folk.length : 0);
      if (idea && c) { bar(body, 'New idea', (p.ideas[p.goal] || 0) / idea.cost * 100); line(body, `Working on ${idea.name.toLowerCase()}, because ${p.why}.`); }
      const built = Object.entries(seen.civic).map(([id, n]) => n > 1 ? `${n} ${S.CIVIC[id].label}s` : S.CIVIC[id].label); line(body, `${seen.homes} ${seen.homes === 1 ? 'home' : 'homes'}${built.length ? ', ' + built.join(', ') : ''}`);
      if (c && p.culture) { const w = sim.cultureWords(p); if (w.length || (p.customs || []).length) line(body, 'Way of life', 'strong'); if (w.length) line(body, `${p.name} is ${w.join(', ')}.`); for (const q of p.customs || []) line(body, `${S.CUSTOMS[q.id].name}: ${S.CUSTOMS[q.id].about}`); if (p.party) line(body, `${p.party.name} speaks for ${p.party.size} people who see things differently${p.party.heat > 0.2 ? '. They may leave' : ''}.`); }
      if (c && p.era && p.era !== 'steady') line(body, { golden: `A golden age, since day ${p.eraAt}.`, falling: `In decline since day ${p.eraAt}. ${p.peak} people lived here once.`, rising: 'Growing fast.' }[p.era]); if (c && p.votes) line(body, `Last vote, day ${p.votes.day}: ${p.votes.list.map(([n, q]) => `${n} ${q}`).join(', ')}.`);
      if (c && (p.quarters || []).length > 1) line(body, `Quarters: ${p.quarters.map(q => `${q.name} (${q.homes} ${q.homes === 1 ? 'home' : 'homes'}${q.wealth > 9 ? ', rich' : q.wealth < 2.5 && q.folk > 2 ? ', poor' : ''})`).join(', ')}.`);
      if (c && p.forest !== undefined) line(body, `The land: ${p.forest < 0.4 ? 'hardly any woods left' : p.forest < 0.75 ? 'fewer woods than before' : 'plenty of woods'}, ${p.earth < 0.65 ? 'tired fields' : p.earth < 0.85 ? 'fields that need rest' : 'rich soil'}${p.air > 0.2 ? ', smoky air' : ''}${p.watersMost > 4 ? `, ${p.waters < p.watersMost * 0.25 ? 'waters nearly fished empty' : p.waters < p.watersMost * 0.6 ? 'fewer fish than before' : 'good fishing'}` : ''}.`);
      if (c && p.lore && p.lore.length) { line(body, 'Stories they tell', 'strong'); [...p.lore].reverse().slice(0, 4).forEach(e => line(body, `Day ${e.day}: ${e.tale}.`)); }
      if (c && p.trend) line(body, `Goods: ${Object.entries(S.GOODS).map(([g, q]) => `${Math.floor(p[g] || 0)} ${q.label}`).join(', ')}.`);
      if (c && p.plan) line(body, `The plan: mostly ${S.PLANS[p.plan.lead]}, because ${p.plan.why}.`);
      const miss = sim.missing(k); if (c && miss) line(body, `To become a ${S.RANKS[p.rank + 1].toLowerCase()}: ${miss.join(', ') || 'ready soon'}.`); $('cTech').textContent = `Discoveries (${p.tech.length} of ${Object.keys(S.TECHS).length})`;
      const port = sim.portOf(k), out = sim.ships.filter(s => s.from === k).length, lanes = Object.keys(p.lanes || {}).filter(j => sim.crowd(+j)).map(j => sim.villages[j].name); if (port) line(body, `Harbour: ${out ? `${out} ${out === 1 ? 'ship is' : 'ships are'} out` : 'no ships are out'}.${lanes.length ? ` Sea routes to ${lanes.join(', ')}.` : ''}`);
      if (c) { const all = sim.landSize.reduce((t, q) => t + q, 0); line(body, `Rules ${Math.max(1, Math.round((sim.lands[k] || 0) / all * 100))}% of all the land.`); }
      if (p.fort) { const all = p.fort.cells.filter(i => sim.wallFits(i)), up = all.filter(i => sim.wall[i]).length; bar(body, 'Fortress', all.length ? up / all.length * 100 : 0); line(body, `${S.FORTS[p.fort.tier]}${up < all.length ? `, ${up} of ${all.length} pieces standing` : ', complete'}. ${p.fort.gates.length} ${p.fort.gates.length === 1 ? 'gate' : 'gates'}.${p.fort.old && p.fort.old.length ? ' It is being moved outwards.' : ''}`); }
      line(body, 'Laws', 'strong'); if (!(p.laws || []).length) line(body, 'No laws yet. The chief decides.'); for (const l of p.laws || []) { line(body, `${S.LAWS[l.id].name}, since day ${Math.floor(l.since / 60) + 1}: ${l.why}.`); line(body, S.LAWS[l.id].does, 'small').className = 'help'; }
      const boss = sim.people.find(q => q.id === p.chief && q.village === k); if (boss) line(body, `${sim.leaderTitle(boss)}: ${boss.name}, who thinks like a ${boss.mind}`); if (p.mother !== undefined) line(body, `Colony of ${sim.villages[p.mother].name}`);
      const mix = {}; for (const q of folk) mix[q.race] = (mix[q.race] || 0) + 1; if (Object.keys(mix).length > 1) line(body, 'Living together: ' + Object.entries(mix).map(([r, n]) => `${n} ${n === 1 ? r.toLowerCase() : S.RACES[r].plural.toLowerCase()}`).join(', '));
    } else if (p.sails) {
      const v = sim.villages[p.from], o = sim.villages[p.to], alive = sim.ships.includes(p), crew = sim.crewOf(p), load = Object.entries(p.cargo).filter(([, n]) => n >= 1).map(([g, n]) => `${Math.floor(n)} ${g}`);
      $('cName').textContent = `${p.small ? 'Fishing boat' : p.steam ? 'Steamship' : 'Ship'} “${p.name}”`; line(body, `Belongs to ${v.name}.`);
      if (!alive) line(body, p.back || p.job === 'home' || p.job === 'settle' ? 'It is back in the harbour or drawn up on a beach.' : 'It is gone.');
      else {
        line(body, { trade: `Trading with ${o ? o.name : ''}.`, fish: 'Fishing.', settle: 'Carries settlers to a new land.', war: `Carries fighters to ${o ? o.name : ''}.`, home: 'Brings people home.' }[p.job]); line(body, { board: 'Waiting for the crew.', sail: p.back ? 'Sailing home.' : 'Sailing out.', work: p.job === 'fish' ? 'The nets are out.' : 'In the harbour, buying and selling.', wait: 'Waiting at the shore for the fighters.' }[p.phase]);
        line(body, load.length ? `On board: ${load.join(', ')}.` : 'No goods on board.'); if (crew.length) line(body, `Crew: ${crew.map(q => q.name).join(', ')}`);
      }
      for (const l of p.log) line(body, l);
    } else if (p.fish) {
      const f = S.FISH[p.kind], alive = sim.fishes.includes(p), n = Math.max(1, Math.round(p.n)), where = { sea: 'the sea', lake: 'a lake', river: 'a river' }[sim.waterKind(p.x, p.z)] || 'the water'; $('cName').textContent = f.n === 1 || n === 1 ? p.kind : `${f.floats ? 'Flock' : p.kind === 'Dolphin' || p.kind === 'Whale' ? 'Family' : 'School'} of ${p.kind.toLowerCase()}${f.floats || f.big ? 's' : ''}`;
      if (!alive) line(body, 'They are gone.'); else { if (f.n > 1) { line(body, `${n} of them, in ${where}.`); bar(body, 'Full strength', p.n / f.n * 100); } else line(body, `It swims in ${where}.`); line(body, f.hunts ? (p.state === 'chase' ? 'Hunting fish.' : 'Eats fish.') : p.run > sim.time ? 'Climbing the river to spawn, as salmon do in autumn.' : p.until > sim.time ? 'Fleeing!' : f.food ? 'People catch them for food. A school that is left alone grows back.' : 'Nobody hunts them here.'); if (f.hunts) bar(body, 'Fed', 100 - p.hunger); }
    } else if (isAnimal) {
      const s = sim.species(p.kind), alive = sim.animals.includes(p);
      $('cName').textContent = `${p.kind}, ${p.age < 1 ? 'young' : Math.floor(p.age) + (Math.floor(p.age) === 1 ? ' year' : ' years')}`;
      line(body, `${p.female ? 'Female' : 'Male'}. ${s.eats === 'meat' ? 'Hunts other animals.' : 'Eats plants.'}`);
      line(body, alive ? { graze: s.eats === 'meat' ? 'Resting.' : 'Grazing.', walk: 'Walking.', run: 'Running from danger!', chase: 'Chasing prey!', rest: 'Resting.' }[p.state] : 'It is dead.');
      if (alive) { bar(body, 'Fed', 100 - p.hunger); bar(body, 'Health', p.health); }
    } else {
      const name = id => sim.person(id)?.name, alive = sim.people.includes(p), r = S.RACES[p.race], who = p.race === 'Human' ? '' : p.race.toLowerCase() + ' ';
      $('cName').replaceChildren(S.icon(p.race), `${p.name}, ${Math.floor(p.age)}`);
      if (!alive) line(body, `Died of ${p.cause}.`);
      else { line(body, `“${thought(p)}”`).className = 'quote'; line(body, p.task ? `Now ${DOING[p.task.what]}, because ${p.task.reason}. Feels ${mood(p)}.` : `Feels ${mood(p)}.`); }
      const kind = p.age < 14 ? (p.female ? 'girl' : 'boy') : p.female ? 'woman' : 'man', text = `${who}${kind} of ${sim.villages[p.village].name}. ${S.MINDS[p.mind].about}`; line(body, text[0].toUpperCase() + text.slice(1)); if (alive) { const nature = Object.entries(S.CHARACTER).filter(([k]) => Math.abs(p.traits[k]) > 0.35).sort((a, b) => Math.abs(p.traits[b[0]]) - Math.abs(p.traits[a[0]])).slice(0, 3).map(([k, w]) => w[p.traits[k] > 0 ? 1 : 0]); line(body, `${sim.profession(p)}. ${nature.length ? 'Character: ' + nature.join(', ') + '. ' : ''}${p.age >= 14 ? `Has ${Math.floor(p.coins)} gold.` : ''}`); if (p.dream) line(body, `Dreams to ${S.GOALS[p.dream.id].text} (${Math.round(p.dream.part * 100)}%).`); if (p.dreams.length) line(body, `Dreams that came true: ${p.dreams.length}`); } if (p.mixed) line(body, `Has ${p.mixed.toLowerCase()} blood from one side of the family.`); if (sim.villages[p.village].chief === p.id) line(body, `Leads ${sim.villages[p.village].name}.`);
      if (alive) {
        for (const [label, value] of [['Mood', sim.moodOf(p)], ['Fed', 100 - p.hunger], ['Water', 100 - p.thirst], ['Rest', p.energy], ['Company', 100 - p.social], ['Health', p.health], ['Strength', p.strength]]) bar(body, label, value);
        if (p.aim || (p.today && p.today.list.length)) line(body, 'What they want', 'strong');
        if (p.today && p.today.list.length) line(body, `Today: ${p.today.list.map(w => (DOING[w] || w) + (p.today.done.includes(w) ? ' (done)' : '')).join(', ')}.`); if (p.aim) bar(body, `These days: ${sim.aimText(p)}`, sim.aimPart(p) * 100);
        const views = S.viewsOf(p), tried = Object.entries(p.tried || {}).filter(([k]) => S.AIMS[k]), won = tried.reduce((n, [, t]) => n + t.ok, 0), lost = tried.reduce((n, [, t]) => n + t.no, 0); if (views.length) line(body, `${p.name} ${views.join(', ')}.`); if (won + lost > 1) line(body, `Has reached ${won} of ${won + lost} goals so far.`); if (p.today && p.today.take) line(body, `“${p.today.take}”`).className = 'quote';
        if (p.rival) line(body, `Rival: ${p.rival.name}, ${{ love: 'over love', chief: 'over who should lead', craft: 'over who is better at the work', hate: 'after too many quarrels' }[p.rival.why]}.`);
        const best = Object.entries(p.skill).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(s => s[1] >= 5); if (best.length) line(body, 'Good at: ' + best.map(([k, v]) => `${k} ${Math.round(v)}`).join(', '));
        if (p.why.length) line(body, 'Last choice: ' + p.why.map(w => `${w.what} ${Math.round(w.score * 100)}`).join(', ') + ' (higher wins)');
      }
      const titles = sim.titlesOf(p).slice(0, 4).map(t => t.title); if (titles.length) line(body, `Known as: ${titles.join(', ')}`); const firm = alive && sim.ownPost(p), owns = alive && (sim.villages[p.village].firms || []).find(f => f.owner === p.id); if (owns) line(body, `Owns the ${S.CIVIC[owns.kind].label}, with ${owns.staff || 0} ${owns.staff === 1 ? 'worker' : 'workers'}.`); if (firm) line(body, `Works at the ${S.CIVIC[firm.kind].label}${firm.owner === p.id ? '' : ` of ${(sim.person(firm.owner) || { name: 'someone' }).name}`}.`);
      if (p.partner && name(p.partner)) line(body, `Partner: ${name(p.partner)}`);
      const kids = sim.people.filter(o => o.parents.includes(p.id)).map(o => o.name); if (kids.length) line(body, `Children: ${kids.join(', ')}`);
      const friends = Object.entries(p.bonds).filter(b => b[1] >= 40).map(b => name(+b[0])).filter(Boolean); line(body, `Friends: ${friends.join(', ') || 'none yet'}`);
      line(body, 'What they think of others', 'strong'); for (const r2 in S.RACES) if (r2 === p.race || (p.met || []).includes(r2)) line(body, r2 === p.race ? `Own people, the ${S.RACES[r2].plural.toLowerCase()}: ${S.feeling(sim.view(p, r2))}` : `${S.RACES[r2].plural}: ${S.feeling(sim.view(p, r2))}`); if ((p.met || []).length === 0) line(body, 'Has never met another people.');
      if (p.life.length) { line(body, 'Life story', 'strong'); [...p.life].reverse().slice(0, 12).forEach(e => line(body, `Day ${e.day}: ${e.text}`)); }
      const deep = sim.memoriesOf(p), known = alive ? sim.nameOf(p) : ''; if (known) line(body, known); if (deep.length) { line(body, 'What stays with them', 'strong'); deep.forEach(m => line(body, m)); }
      line(body, 'Recent memories', 'strong'); p.memories.forEach(m => line(body, m));
    }
    showTies(isVillage ? p : null);
    if (fresh) findControls();
    $('card').scrollTop = fresh ? 0 : keep;
  }
  // Agreements are made by the chiefs. Here you can only read them.
  const HOW = { trade: 'Trade agreement', alliance: 'Alliance', war: 'At war' };
  function pactRow(box, k, j, both) {
    const p = sim.pacts[sim.key(k, j)], r = sim.relation(k, j), o = sim.villages[j], row = line(box, '', 'div'); row.className = 'tie' + (p ? ' ' + p.kind : '');
    const t = line(row, '', 'span'); if (both) t.append(S.icon(sim.villages[k].race), sim.villages[k].name, ' and '); t.append(S.icon(o.race), o.name);
    line(row, p ? HOW[p.kind] : r >= 15 ? 'Friendly' : r > -15 ? 'No agreement' : r > -36 ? 'Tense' : 'Hostile', 'b');
    const deal = sim.treaty(k, j); if (deal) line(row, `Agreed border since day ${Math.floor(deal.since / 60) + 1}: ${deal.why}.`, 'small');
    if (p) line(row, `${p.why ? p.why[0].toUpperCase() + p.why.slice(1) + '. ' : ''}Since day ${Math.floor(p.since / 60) + 1}.`, 'small');
  }
  function showTies(v) {
    const box = $('cTies'), k = sim.villages.indexOf(v); box.hidden = !v; if (!v) { box.dataset.of = ''; return; }
    const others = sim.villages.map((o, j) => j).filter(j => j !== k && sim.crowd(j)), stamp = k + ':' + others.map(j => j + sim.pact(k, j) + (sim.treaty(k, j) ? 't' : '') + Math.round(sim.relation(k, j) / 10)).join(); if (box.dataset.of === stamp) return;
    box.dataset.of = stamp; box.replaceChildren(); line(box, 'Agreements', 'strong');
    for (const j of others.sort((a, b) => sim.relation(k, b) - sim.relation(k, a))) pactRow(box, k, j);
    const send = line(box, 'Send settlers to a new land', 'button'); send.className = 'wide2'; send.addEventListener('click', () => { say(sim.settle(k) ? sim.news : 'Not possible now: it needs at least 5 free adults and good land they can walk or sail to.'); sim.news = ''; if (!speed) setSpeed(1); });
  }
  function showPacts() {
    const box = $('pacts'), rank = { war: 0, alliance: 1, trade: 2 }, all = Object.keys(sim.pacts).map(q => q.split('-').map(Number)).filter(([a, b]) => sim.crowd(a) && sim.crowd(b)).sort((x, y) => rank[sim.pact(...x)] - rank[sim.pact(...y)]);
    box.replaceChildren(); for (const [a, b] of all) pactRow(box, a, b, true); if (!all.length) line(box, 'Nothing agreed yet. Let some days pass.').className = 'help';
  }
  // News that names a village can be tapped to go there.
  const villageIn = text => sim.villages.reduce((best, v, k) => { const at = text.indexOf(v.name); return at >= 0 && (best < 0 || at < text.indexOf(sim.villages[best].name) || v.name.length > sim.villages[best].name.length && at === text.indexOf(sim.villages[best].name)) ? k : best; }, -1);
  // The newest event stands in its own box under the clock. Tapping it opens everything that happened; tapping an event goes there.
  let shownEvent = null, newsOpen = false;
  function tellNews() {
    sim.news = ''; const latest = sim.events[0], mark = latest && latest + sim.events.length + (sim.events[1] || ''); if (mark === shownEvent) return; shownEvent = mark; $('news').hidden = !latest; if (!latest) return;
    $('newsNow').firstChild.textContent = latest; if (newsOpen) listNews();
  }
  function listNews() {
    const box = $('newsList'), top = box.scrollTop; box.replaceChildren(); for (const text of sim.events) { const goes = villageIn(text) >= 0, row = line(box, text, goes ? 'button' : 'p'); if (goes) row.addEventListener('click', () => { const k = villageIn(text); if (k >= 0) { openNews(false); goToVillage(k); } }); } box.scrollTop = top;
  }
  function openNews(open) { newsOpen = open; $('newsList').hidden = !open; $('newsNow').setAttribute('aria-expanded', open); $('news').classList.toggle('open', open); if (open) { listNews(); $('newsList').scrollTop = 0; } }
  $('newsNow').append(S.icon('down')); $('newsNow').addEventListener('click', () => openNews(!newsOpen)); addEventListener('keydown', e => { if (e.key === 'Escape' && newsOpen) openNews(false); });
  function showWeather() { const [x, , z] = camera.now.target; $('weather').firstChild.textContent = `${sim.clime.seasons ? S.SEASONS[sim.season] + ' ' : ''}${Math.round(sim.warmth(x, z))}°`; $('weather').lastChild.textContent = sim.weatherAt(x, z); $('climateNote').textContent = `Here: ${world.zoneAt(x, z).toLowerCase()}. The north is cold, the south is hot, and the far side of mountains is dry. A year has four seasons of three days.`; }

  // --- charts and story ---------------------------------------------------------------
  let storyTab = 'charts';
  for (const [id, label] of [['story', 'History'], ['people', 'People'], ['money', 'Money'], ['charts', 'Charts'], ['table', 'Table']]) { const b = line($('storyTabs'), label, 'button'); b.dataset.tab = id; b.addEventListener('click', () => { storyTab = id; drawStory(); }); }
  function drawStory() { pressed($('storyTabs').children, b => b.dataset.tab === storyTab); $('scopeWrap').hidden = !['charts', 'table'].includes(storyTab); S.showStory(sim, storyTab, $('scope').value, text => { closeStory(); if (text.id) { selected = text; camera.goTo(text.x, text.z, Math.min(camera.distance, 14)); showCard(true); return; } const k = villageIn(text); if (k >= 0) goToVillage(k); }); }
  function openStory(scope = 'world', tab = 'charts') { storyTab = tab; $('scope').replaceChildren(); line($('scope'), 'The whole world', 'option').value = 'world'; sim.villages.forEach((v, k) => { if (sim.crowd(k)) line($('scope'), v.name, 'option').value = k; }); $('scope').value = scope; paused = true; $('story').hidden = false; $('story').scrollTop = 0; drawStory(); }
  const closeStory = () => { $('story').hidden = true; paused = false; };
  $('scope').addEventListener('change', drawStory); $('storyClose').addEventListener('click', closeStory); $('storyOpen').addEventListener('click', () => { togglePanel(); openStory(); }); $('cCharts').addEventListener('click', () => openStory(sim.villages.indexOf(selected)));
  const following = () => $('follow').getAttribute('aria-pressed') === 'true';
  const stopFollowing = () => $('follow').setAttribute('aria-pressed', false);

  // Labels that float over the world: village names, and what people nearby are thinking.
  function project(m, x, y, z) { const clip = c => m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c], w = clip(3); return w <= 0 ? null : [(clip(0) / w + 1) / 2 * innerWidth, (1 - clip(1) / w) / 2 * innerHeight, w]; }
  function floatLabels(box, items) {
    while (box.children.length > items.length) box.lastChild.remove();
    items.forEach((it, k) => { const b = box.children[k] || line(box, '', 'div'); if (b.textContent !== it.text || b.dataset.icon !== (it.icon || '')) { b.replaceChildren(...(it.icon ? [S.icon(it.icon)] : []), it.text); b.dataset.icon = it.icon || ''; } b.hidden = !it.at || it.at[0] < -80 || it.at[0] > innerWidth + 80 || it.at[1] < $('top').offsetHeight + 34 || it.at[1] > innerHeight; if (!b.hidden) b.style.transform = `translate(${it.at[0].toFixed(1)}px, ${it.at[1].toFixed(1)}px) translate(-50%, -100%)`; });
  }
  // Labels keep clear of the controls and of each other. The most important come first.
  let speakers = [], walls = [], labelled = [];
  const findControls = () => { walls = ['top', 'speeds', 'weather', 'news', 'map', 'card', 'panel', 'nav', 'bottom', 'plan'].map(id => $(id)).filter(e => !e.hidden).map(e => e.getBoundingClientRect()).filter(r => r.width); };
  function roomFor(taken, at, text, icon) {
    if (!at) return false; const w = Math.min(innerWidth * 0.78, text.length * 7.9 + (icon ? 40 : 18)) / 2 + 3, box = [at[0] - w, at[1] - 27, at[0] + w, at[1] + 2], hit = (l, t, r, b) => l < box[2] && r > box[0] && t < box[3] && b > box[1];
    if (walls.some(r => hit(r.left, r.top, r.right, r.bottom)) || taken.some(t => hit(...t))) return false; taken.push(box); return true;
  }
  function showLabels() {
    const m = camera.matrix(), d = camera.now.distance;
    const taken = [], names = $('showNames').checked ? sim.villages.map((v, k) => ({ k, text: v.rank > 1 && d < 170 ? `${v.name}, ${S.RANKS[v.rank].toLowerCase()}` : v.name, icon: sim.busy(k) ? 'war' : v.race, at: d < 13 || v.empty ? null : project(m, v.x, world.heightAt(v.x, v.z) + 3.8 + d * 0.02, v.z) })) : [];
    const weight = it => (sim.villages[it.k] === selected ? 99 : 0) + (sim.villages[it.k].rank || 0) * 3 - (it.at ? Math.hypot(it.at[0] - innerWidth / 2, it.at[1] - innerHeight / 2) / 200 : 0);
    for (const it of [...names].sort((a, b) => weight(b) - weight(a))) if (!roomFor(taken, it.at, it.text, true)) it.at = null;
    if ($('showNames').checked && d < 48) for (const [k, v] of sim.villages.entries()) if ((v.quarters || []).length > 1 && Math.hypot(v.x - camera.now.target[0], v.z - camera.now.target[2]) < 34) for (const q of v.quarters) { const at = project(m, q.x, world.heightAt(q.x, q.z) + 3.4, q.z); names.push({ k, quarter: true, text: q.name, icon: v.race, at: roomFor(taken, at, q.name, true) ? at : null }); }
    labelled = names; floatLabels($('names'), names);
    const clear = it => it.text !== 'Hmm…' && roomFor(taken, it.at, it.text);
    floatLabels($('thoughts'), $('showThoughts').checked && d < 30 ? speakers.filter(p => p.health > 0).map(p => { const q = renderer.where(p), r = S.RACES[p.race]; return { text: thought(p), at: project(m, q.x, levelOf(p, q) + (p.age < 13 ? 0.8 : 1.12) * r.size[1] * (1 + S.trait(p, 'height') * 0.2 + S.trait(p, 'legs') * 0.1), q.z) }; }).filter(clear) : []);
  }
  function chooseSpeakers() { const [x, , z] = camera.now.target; speakers = sim.people.map(p => [Math.hypot(p.x - x, p.z - z), p]).filter(a => a[0] < 12).sort((a, b) => a[0] - b[0]).slice(0, 5).map(a => a[1]); }

  // The small map: land colours are redrawn rarely, the dots often.
  const map = $('map'), mapDraw = map.getContext('2d'), mapLand = mapDraw.createImageData(129, 129);
  const MAP = [null, [104, 138, 62], [58, 92, 44], [206, 170, 104], [214, 194, 142], [132, 125, 116], [238, 242, 246]];
  function landPicture(world, step, picture) {          // a flat picture of any world; step: how many points to skip
    const side = 256 / step + 1; picture ||= mapDraw.createImageData(side, side);
    for (let z = 0; z < side; z++) for (let x = 0; x < side; x++) {
      const X = x * step, Z = z * step, i = world.index(X, Z), k = (z * side + x) * 4, deep = world.water - world.heights[i];
      let c = deep > 0 ? [Math.max(20, 70 - deep * 8), Math.max(66, 136 - deep * 9), Math.max(98, 158 - deep * 7)] : world.river[i] ? [70, 140, 170] : MAP[world.biomeAt(X, Z)];
      const light = deep > 0 ? 1 : S.clamp(1 + (world.heights[i] - world.heights[world.index(Math.min(X + 2, 256), Math.min(Z + 2, 256))]) * -0.12, 0.6, 1.35);
      for (let q = 0; q < 3; q++) picture.data[k + q] = c[q] * light;
      picture.data[k + 3] = 255;
    }
    return picture;
  }
  const drawMapLand = () => landPicture(world, 2, mapLand);
  function drawMap() {
    if ($('showMap').checked === map.hidden) map.hidden = !map.hidden;
    if (map.hidden) return;
    mapDraw.putImageData(mapLand, 0, 0);
    for (const v of sim.villages) if (v.fort) { mapDraw.fillStyle = `rgb(${v.color.map(c => c * 255).join()})`; for (const i of v.fort.cells) if (sim.wall[i]) mapDraw.fillRect(i % world.n / 2 - 0.5, Math.floor(i / world.n) / 2 - 0.5, 1, 1); }
    mapDraw.fillStyle = '#fff'; for (const s of sim.ships) mapDraw.fillRect(s.x / 2 - 1, s.z / 2 - 1, 2.5, 2.5);
    mapDraw.fillStyle = '#f3e6c8'; for (const a of sim.animals) mapDraw.fillRect(a.x / 2, a.z / 2, 1, 1);
    // Each people has its own mark: human circle, elf leaf, dwarf square, orc spike.
    const people = p => { mapDraw.fillStyle = `rgb(${sim.villages[p.village].color.map(c => c * 255).join()})`; mapDraw.fillRect(p.x / 2 - 1, p.z / 2 - 1, 2, 2); };
    sim.people.forEach(people);
    sim.villages.forEach(v => { if (v.empty) return; const x = v.x / 2, z = v.z / 2; mapDraw.beginPath(); if (v.race === 'Human') mapDraw.arc(x, z, 3.6, 0, 7); else if (v.race === 'Elf') { mapDraw.moveTo(x, z - 5); mapDraw.quadraticCurveTo(x + 5, z, x, z + 5); mapDraw.quadraticCurveTo(x - 5, z, x, z - 5); } else if (v.race === 'Dwarf') mapDraw.rect(x - 3.2, z - 3.2, 6.4, 6.4); else { mapDraw.moveTo(x, z + 4.5); mapDraw.lineTo(x - 4.5, z - 3.5); mapDraw.lineTo(x + 4.5, z - 3.5); mapDraw.closePath(); } mapDraw.fillStyle = `rgb(${v.color.map(c => c * 255).join()})`; mapDraw.fill(); mapDraw.strokeStyle = '#fff'; mapDraw.lineWidth = 1; mapDraw.stroke(); });
    if (sim.fires.size) { mapDraw.fillStyle = '#ff7a1f'; for (const i of sim.fires.keys()) mapDraw.fillRect(i % world.n / 2 - 1, Math.floor(i / world.n) / 2 - 1, 2, 2); }
    const n = camera.now, x = n.target[0] / 2, z = n.target[2] / 2, r = S.clamp(n.distance * 0.22, 5, 60);
    mapDraw.strokeStyle = '#fff'; mapDraw.lineWidth = 1.5; mapDraw.beginPath();
    mapDraw.arc(x, z, r, -n.yaw - Math.PI / 2 - 0.6, -n.yaw - Math.PI / 2 + 0.6); mapDraw.lineTo(x, z); mapDraw.closePath(); mapDraw.stroke();
  }
  function mapTo(e) { const r = map.getBoundingClientRect(); stopFollowing(); camera.goTo(S.clamp((e.clientX - r.left) / r.width, 0, 1) * 256, S.clamp((e.clientY - r.top) / r.height, 0, 1) * 256); }
  map.addEventListener('pointerdown', e => { map.setPointerCapture(e.pointerId); mapTo(e); });
  map.addEventListener('pointermove', e => { if (e.buttons) mapTo(e); });


  // --- tools and panel -------------------------------------------------------------
  function pressed(list, test) { for (const b of list) b.setAttribute('aria-pressed', test(b)); }
  const buttons = new Map();
  function addTool(t, before) {
    const b = document.createElement('button'); b.dataset.tool = t.kind || t.race || t.id; b.append(t.thumb ? t.thumb() : S.icon(t.id), t.label); if (t.badge) { const i = S.icon(t.badge); i.setAttribute('class', 'badge'); b.append(i); }
    b.addEventListener('click', () => { if (t.id === 'maker') openMaker(); else setTool(t); });
    $('tools').insertBefore(b, before || null); buttons.set(t, b);
  }
  S.TOOLS.forEach(t => addTool(t));
  const firstAnimal = buttons.get(S.TOOLS.find(t => t.id === 'maker'));
  for (const kind in S.FISH) addTool(S.fishTool(kind, S.FISH[kind]), firstAnimal);
  for (const kind in S.SPECIES) addTool(S.animalTool(kind, S.SPECIES[kind]), firstAnimal);
  function customTools() {                                  // animals designed for this world
    for (const [t, b] of buttons) if (t.custom) { b.remove(); buttons.delete(t); }
    for (const kind in sim.custom) addTool({ ...S.animalTool(kind, sim.custom[kind]), custom: true }, firstAnimal);
    setGroup(group);
  }
  for (const id in S.GROUPS) { const b = line($('groups'), '', 'button'); b.dataset.group = id; b.append(S.icon(id)); line(b, S.GROUPS[id], 'span'); b.addEventListener('click', () => { setGroup(id); if ($('dock').hidden) fold(); }); }
  for (const mind in S.MINDS) for (const id of ['mind', 'cMind']) { const o = line($(id), mind, 'option'); o.value = mind; }
  for (const f in S.FOCUS) for (const id of ['focus', 'cFocus']) { const o = line($(id), f, 'option'); o.value = f; }
  for (const [id, name] of [['undo', 'undo'], ['redo', 'redo'], ['worldsOpen', 'worlds'], ['fold', 'down']]) $(id).append(S.icon(name));
  function setTool(t) {
    tool = t; hover = null; firstVillage = -1; dropPlan(true); if (held && t.id !== 'carry') held = null;
    pressed(buttons.values(), b => b === buttons.get(t));
    for (const o of $('options').children) o.hidden = !(t.opts || []).includes(o.id);
    if (t.id === 'teach' && !$('mind').value) $('mind').value = 'Trader';
    say(t.hint); layout();
  }
  function setGroup(id) {
    group = id; pressed($('groups').children, b => b.dataset.group === id);
    for (const [t, b] of buttons) b.hidden = t.group !== 'all' && t.group !== id;
    $('tools').scrollLeft = 0; setTool(S.TOOLS[0]);
  }
  function fold() { const open = $('dock').hidden; $('dock').hidden = !open; $('fold').setAttribute('aria-expanded', open); $('fold').setAttribute('aria-label', open ? 'Hide tools' : 'Show tools'); layout(); }
  $('fold').addEventListener('click', () => { if (!$('dock').hidden) setTool(S.TOOLS[0]); fold(); });
  $('tools').addEventListener('wheel', e => { if (!e.deltaX) $('tools').scrollLeft += e.deltaY; }, { passive: true });
  const tools = $('tools'), fade = () => { tools.classList.toggle('more-left', tools.scrollLeft > 4); tools.classList.toggle('more-right', tools.scrollLeft + tools.clientWidth < tools.scrollWidth - 4); };
  tools.addEventListener('scroll', fade, { passive: true });
  function layout() {
    fade();
    document.body.style.setProperty('--top', $('top').offsetHeight + 14 + 'px');
    document.body.style.setProperty('--bottom', $('bottom').offsetHeight + 16 + 'px'); findControls();
  }
  const watch = new ResizeObserver(layout); watch.observe($('top')); watch.observe($('bottom'));
  function togglePanel() { const open = $('panel').hidden; $('panel').hidden = !open; $('panelToggle').setAttribute('aria-expanded', open); showPanels(); findControls(); }
  for (const [v, name, label] of [[0, 'pause', 'Pause'], [0.25, 'slow', 'Slow motion, 4 times slower'], [1, 'play', 'Normal speed'], [3, 'fast', '3 times faster'], [10, 'faster', '10 times faster']]) { const b = line($('speeds'), '', 'button'); b.dataset.speed = v; b.setAttribute('aria-label', label); b.append(S.icon(name)); b.addEventListener('click', () => setSpeed(v)); }
  function setSpeed(v) { if (v) lastSpeed = v; speed = v; pressed($('speeds').children, b => Number(b.dataset.speed) === v); }
  $('panelToggle').addEventListener('click', togglePanel);
  $('worldsOpen').addEventListener('click', () => { showWorlds(); drawShapesOnce(); }); $('worldsOpen2').addEventListener('click', () => { togglePanel(); showWorlds(); drawShapesOnce(); }); $('worldsClose').addEventListener('click', () => showWorlds(false));
  $('worldName').addEventListener('change', () => { if (!current) return; current.name = $('worldName').value.trim() || current.name; $('worldName').value = current.name; save(); });
  $('water').addEventListener('input', () => { if (!editor.start) editor.begin(); world.water = Number($('water').value); landNew = true; });
  $('water').addEventListener('change', () => { if (!editor.start) return; editor.commit(); landChanged(); say('The sea level changed.'); });
  $('warm').addEventListener('input', () => { sim.clime.warm = Number($('warm').value); say(sim.clime.warm ? `The world is ${Math.abs(sim.clime.warm)} degrees ${sim.clime.warm > 0 ? 'warmer' : 'colder'} than usual.` : 'The usual warmth.'); });
  $('wet').addEventListener('input', () => { sim.clime.wet = Number($('wet').value); say(sim.clime.wet > 0 ? 'More rain will fall.' : sim.clime.wet < 0 ? 'Less rain will fall.' : 'The usual rain.'); });
  $('seasons').addEventListener('change', () => { sim.clime.seasons = $('seasons').checked; say(sim.clime.seasons ? 'The seasons change.' : 'The seasons stand still.'); });
  $('weather').addEventListener('click', () => { if ($('panel').hidden) togglePanel(); $('climateTitle').scrollIntoView(); });
  $('drought').addEventListener('change', () => { sim.drought = $('drought').checked; sim.log(sim.drought ? 'A drought began.' : 'The drought ended.'); showPanels(); });
  const undo = () => { if (!stroke && editor.undo()) { landChanged(); say('Undone.'); } }, redo = () => { if (!stroke && editor.redo()) { landChanged(); say('Redone.'); } };
  $('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo);
  $('closeCard').addEventListener('click', () => { selected = null; stopFollowing(); showCard(); });
  $('follow').addEventListener('click', () => { $('follow').setAttribute('aria-pressed', !following()); if (following()) camera.distance = Math.min(camera.distance, 12); });
  $('cMind').addEventListener('change', () => { if (selected && selected.mind && sim.teach(selected, $('cMind').value)) say(`${selected.name} now thinks like a ${selected.mind}.`); $('cMind').blur(); showCard(); });
  $('cLife').addEventListener('click', () => { if (selected) { S.lookAt = selected.id; openStory('world', 'people'); } });
  $('cFocus').addEventListener('change', () => { const k = sim.villages.indexOf(selected); if (k >= 0) { sim.setFocus(k, $('cFocus').value); say(`${selected.name} now follows the way of ${selected.focus}.`); } $('cFocus').blur(); showCard(); });

  // --- the animal maker --------------------------------------------------------------
  for (const s of S.SHAPES) { const o = line($('mShape'), s, 'option'); o.value = s; } $('mShape').value = 'Wolf';
  const makerColor = () => [1, 3, 5].map(k => (parseInt($('mColor').value.slice(k, k + 2), 16) / 255) ** 2.2 * 0.85);
  function drawMaker() { const c = S.thumb([[$('mShape').value, makerColor()]], 160, 0.95); $('mView').replaceChildren(c); }
  for (const id of ['mShape', 'mColor']) $(id).addEventListener('input', drawMaker);
  function openMaker(open = true) { $('maker').hidden = !open; paused = open || !$('worlds').hidden; $('mNote').textContent = ''; if (open) drawMaker(); }
  $('makerClose').addEventListener('click', () => openMaker(false));
  $('makerForm').addEventListener('submit', e => {
    e.preventDefault(); const raw = $('mName').value.trim().replace(/\s+/g, ' '), name = raw && raw[0].toUpperCase() + raw.slice(1);
    if (!name) { $('mNote').textContent = 'Give your animal a name first.'; $('mName').focus(); return; }
    if (sim.species(name) || name in {}) { $('mNote').textContent = 'That name is already taken.'; return; }
    const size = Number($('mSize').value), power = Number($('mPower').value), meat = $('mEats').value === 'meat';
    sim.custom[name] = { shape: $('mShape').value, size, speed: Number($('mSpeed').value), eats: $('mEats').value, color: makerColor(), food: Math.round(3 + size * 12), power, life: Math.round(8 + size * 10), most: meat ? 14 : 24, bold: $('mBold').checked && meat };
    openMaker(false); $('mName').value = ''; group = 'animals'; customTools(); const t = [...buttons.keys()].find(k => k.kind === name); setTool(t); buttons.get(t).scrollIntoView({ block: 'nearest', inline: 'center' }); say(`${name} is ready. Tap land to place it.`); save();
  });

  // --- graphics quality ------------------------------------------------------------
  // ratio: sharpness. film: HDR light, bounce light, fog and glow. mirror: steps for reflections. shade, mist: samples. detail: how far away trees keep all, then most, of their leaves.
  const LEVELS = [
    { ratio: 2, film: true, samples: 4, shadows: true, grass: 200, mirror: 36, shade: 18, mist: 20, focus: true, detail: [70, 260] },
    { ratio: 1.5, film: true, shadows: true, grass: 150, mirror: 26, shade: 12, mist: 12, focus: true, detail: [52, 180] },
    { ratio: 1.15, film: true, shadows: true, grass: 110, mirror: 14, shade: 7, mist: 8, focus: false, detail: [36, 110] },
    { ratio: 1.25, shadows: false, grass: 0, detail: [26, 70] }, { ratio: 0.8, shadows: false, grass: 0, detail: [16, 45] }];
  const NAMED = { ultra: 0, high: 1, medium: 2, fast: 3 }, small = matchMedia('(pointer: coarse)').matches, first = () => NAMED[$('graphics').value] ?? (small ? 2 : 1);
  let level = 0, slowFrames = 0, quick = 0, frames = 0, fell = false;
  const setLevel = k => { level = k; renderer.quality = LEVELS[k]; frames = slowFrames = quick = 0; };
  $('graphics').addEventListener('change', () => { fell = false; setLevel(first()); setting('graphics', $('graphics').value); });
  const savedLevel = setting('graphics'); if (savedLevel) $('graphics').value = savedLevel; setLevel(first());
  // On Automatic: step down when most pictures were slow, and step up once in a while when all of them were quick.
  function watchSpeed(ms) {
    if ($('graphics').value !== 'auto' || document.hidden || ms > 400) return;
    frames++; if (ms > 38) slowFrames++; else if (ms < 19) quick++;
    if (frames >= 90 && slowFrames > 55) { if (level < LEVELS.length - 1) { fell = true; setLevel(level + 1); } else frames = slowFrames = quick = 0; }
    else if (frames >= 300) { if (quick > 280 && !fell && level > 0) setLevel(level - 1); else frames = slowFrames = quick = 0; }
  }


  // --- discoveries of one village --------------------------------------------------------
  let techOf = null;
  function showTech() {
    const v = techOf, k = sim.villages.indexOf(v), list = $('tList'), open = sim.ready(v); if (k < 0) return closeTech();
    $('tName').textContent = v.name; $('tNote').textContent = `${S.AGES[sim.age(v)]}. ${v.goal ? `They are working on ${S.TECHS[v.goal].name.toLowerCase()}, because ${v.why}.` : 'They have discovered everything there is.'}`; list.replaceChildren();
    S.AGES.forEach((name, age) => {
      line(list, name, 'h2');
      for (const [id, t] of Object.entries(S.TECHS)) if (t.age === age) {
        const known = sim.has(v, id), f = v.found && v.found[id], box = line(list, '', 'div'), part = (v.ideas[id] || 0) / t.cost; box.className = 'idea' + (known ? ' known' : id === v.goal ? ' now' : open.includes(id) ? '' : ' far');
        line(box, t.name, 'b'); line(box, known ? f ? `Day ${f.day}` : 'Known' : id === v.goal ? `${Math.floor(part * 100)}%` : open.includes(id) ? part > 0.01 ? `${Math.floor(part * 100)}%` : 'Possible' : 'Not yet', 'span'); line(box, t.gives, 'p');
        line(box, known ? f ? `${f.by ? `Found by ${f.by}` : 'Learned'}, because ${f.why}.` : 'Learned long ago.' : open.includes(id) ? `Suits ${t.who.map(m => m + 's').join(', ')}.` : id === 'sailing' ? 'Only villages close to the sea can learn this.' : `Needs ${t.needs.filter(q => !sim.has(v, q)).map(q => S.TECHS[q].name.toLowerCase()).join(' and ')} first.`, 'small');
      }
    });
  }
  const closeTech = () => { $('tech').hidden = true; techOf = null; paused = false; };
  $('cTech').addEventListener('click', () => { techOf = selected; paused = true; showTech(); $('tech').hidden = false; $('tech').scrollTop = 0; }); $('tClose').addEventListener('click', closeTech);

  // --- the anatomy view ----------------------------------------------------------------
  let anatomy = null;
  const LAYERS = { edit: 'Change', body: 'Body', muscles: 'Muscles', bones: 'Bones', organs: 'Organs' };
  for (const id in LAYERS) { const b = line($('aTabs'), LAYERS[id], 'button'); b.dataset.layer = id; b.addEventListener('click', () => showLayer(id)); }
  // How each part is doing comes from the same numbers that drive the person's life.
  function condition(p) {
    const O = S.ORGAN, word = (v, good, mid, bad) => v > 60 ? good : v > 30 ? mid : bad, old = S.clamp(100 - Math.max(0, p.age / S.RACES[p.race].life - 0.6) * 130, 10, 100), scared = p.fear && sim.time < p.fear.until, calm = scared ? 20 : 100 - p.social * 0.3, moving = p.task && p.task.path.length;
    const organs = [['Brain', O.brain, Math.min(p.energy, calm), word(Math.min(p.energy, calm), 'Clear', 'Tired', scared ? 'Alarmed' : 'Exhausted')], ['Heart', O.heart, Math.min(old, p.health), `${Math.round(heartRate(p) * 60)} beats a minute`], ['Lungs', O.lungs, p.health, scared || moving ? 'Working hard' : 'Breathing calmly'],
      ['Stomach and spleen', O.stomach, 100 - p.hunger, word(100 - p.hunger, 'Full', 'Half empty', 'Almost empty')], ['Liver', O.liver, S.clamp(120 - p.hunger, 0, 100), word(120 - p.hunger, 'Storing energy', 'Using its stores', 'Running out')], ['Bowels', O.bowels, 100 - p.hunger * 0.7, 'Digesting food'],
      ['Kidneys', O.kidneys, 100 - p.thirst, word(100 - p.thirst, 'Enough water', 'Saving water', 'Very dry')], ['Bladder', O.bladder, 100 - p.thirst * 0.5, word(100 - p.thirst, 'Filling', 'Half empty', 'Empty')], ['Blood vessels', O.blood, p.health, word(p.health, 'Strong flow', 'Weak', 'Very weak')]];
    return { body: [['Health', 0, p.health, word(p.health, 'Good', 'Hurt', 'Badly hurt')], ['Strength', 0, p.strength, word(p.strength, 'Very strong', 'Average', 'Slight')], ['Energy', 0, p.energy, word(p.energy, 'Rested', 'Tired', 'Exhausted')]],
      muscles: [['Muscles', 0, p.strength, word(p.strength, 'Powerful', 'Fit', 'Slight')], ['Energy', 0, p.energy, word(p.energy, 'Rested', 'Tired', 'Sore')]], bones: [['Bones', 0, old, word(old, 'Strong', 'Worn', 'Brittle')]], organs };
  }
  const heartRate = p => (p.fear && sim.time < p.fear.until ? 150 : p.task && p.task.what === 'sleep' && !p.task.path.length ? 52 : p.task && p.task.path.length ? 98 : 70) / 60;
  const NOTES = { body: 'A grown human is about seven heads tall. Elves are taller and slimmer, dwarves shorter with short legs, and orcs broader.', muscles: 'Red is muscle. The pale ends are tendons, which tie muscle to bone.', bones: 'The breastbone, twelve pairs of ribs and the spine protect the heart and lungs.', organs: 'Tap an organ to find it. Red vessels carry blood from the heart, blue ones bring it back.' };
  function showLayer(id) {
    anatomy.layer = id === 'edit' ? 'body' : id; anatomy.pick = 0; $('anatomy').classList.toggle('editing', id === 'edit'); pressed($('aTabs').children, b => b.dataset.layer === id); $('aList').replaceChildren(); if (id === 'edit') { showEditor(); return; }
    line($('aList'), NOTES[id]).className = 'help';
    for (const [name, organ, value, text] of condition(selected)[id]) {
      const b = line($('aList'), name, organ ? 'button' : 'div'); b.classList.add('part'); line(b, text, 'small'); const bar = line(b, '', 'i'); bar.style.width = S.clamp(value, 3, 100) + '%'; if (value < 30) bar.style.background = '#d9694f'; else if (value < 60) bar.style.background = 'var(--accent)';
      if (organ) b.addEventListener('click', () => { anatomy.pick = anatomy.pick === organ ? 0 : organ; for (const o of $('aList').querySelectorAll('button')) o.setAttribute('aria-pressed', o === b && anatomy.pick > 0); });
    }
  }
  // The person as the viewer needs them.
  function portrait(p) {
    const l = S.lookOf(p), P = S.PALETTE, q = S.hash(p.id, 3, 1), key = S.shapeKey(p);
    return { shape: key, parts: S.outfit(p).map(n => `${n}|${key}`), rate: heartRate(p), size: 1 + S.trait(p, 'height') * 0.2, skin: P.skin[l.skin], hair: P.hair[l.hair], trousers: P.legs[l.legs],
      cloth: l.cloth >= 0 ? P.cloth[l.cloth] : sim.villages[p.village].color.map((c, k) => S.mix([0.3, 0.2, 0.11][k], c ** 2 * 0.42 + 0.015, 0.4 + q * 0.2)) };
  }
  // The body editor.
  const effectText = p => { const t = S.describeBody(p); return t ? `Because of this body: ${t}.` : 'A usual body for their people.'; };
  function edited(change) { S.changeBody(selected, change); anatomy.refresh(portrait(selected)); const e = $('eEffect'); if (e) e.textContent = effectText(selected); }
  function showEditor() {
    const p = selected, box = $('aList'), b = p.body || {}, child = S.isChild(p), man = !p.female && p.age >= 18, part = title => { const f = line(box, '', 'fieldset'); line(f, title, 'legend'); return f; };
    const shape = part('Shape');
    for (const [k, name, low, high] of S.TRAITS) {
      const l = line(shape, '', 'label'); l.className = 'slide'; line(l, name, 'span'); const i = document.createElement('input'); Object.assign(i, { type: 'range', min: -4, max: 4, step: 1, value: b[k] || 0, id: 'e-' + k }); const o = document.createElement('output');
      const tell = () => { const v = Number(i.value), w = v < 0 ? low : high; o.textContent = v === 0 ? 'Usual' : Math.abs(v) > 2 ? 'Very ' + w.toLowerCase() : w; }; tell(); l.append(i, o);
      i.addEventListener('input', () => { tell(); edited({ [k]: Number(i.value) }); });
    }
    const effect = line(shape, effectText(p)); effect.id = 'eEffect'; effect.className = 'help';
    const swatches = (title, key, now) => {
      const row = line(part(title), '', 'div'); row.className = 'swatches';
      S.PALETTE[key].forEach((c, k) => { const s = line(row, '', 'button'); s.title = S.COLOR_NAMES[key][k]; s.setAttribute('aria-label', `${title}: ${S.COLOR_NAMES[key][k]}`); s.style.background = `rgb(${c.map(v => Math.round(Math.min(1, v * 1.35) ** 0.4545 * 255)).join()})`; s.setAttribute('aria-pressed', now === k); s.addEventListener('click', () => { edited({ [key]: k }); pressed(row.children, x => x === s); }); });
    };
    const look = S.lookOf(p); swatches('Skin', 'skin', look.skin); swatches('Hair colour', 'hair', look.hair);
    const style = part('Style');
    for (const k in S.STYLES) {
      if (k === 'beard' && !man) continue;
      const [name, choices] = S.STYLES[k], l = line(style, name + ' ', 'label'), i = document.createElement('select'); i.id = 'e-' + k; for (const c in choices) { if (c === 'bare' && !man) continue; const o = line(i, choices[c], 'option'); o.value = c; } i.value = b[k] || ''; l.append(i); i.addEventListener('change', () => edited({ [k]: i.value }));
    }
    swatches('Clothes colour', 'cloth', look.cloth);
    const row = line(box, '', 'div'); row.className = 'row acts'; const act = (text, fn) => line(row, text, 'button').addEventListener('click', fn);
    act('Surprise me', () => { const any = n => Math.floor(Math.random() * n), c = {}; for (const [k] of S.TRAITS) c[k] = any(9) - 4; c.skin = any(S.PALETTE.skin.length); c.hair = any(S.PALETTE.hair.length); c.cloth = any(S.PALETTE.cloth.length); c.hairStyle = ['hairShort', 'hairLong', 'hairBun'][any(3)]; edited(c); showLayer('edit'); });
    act('Back to normal', () => { delete p.body; edited({}); showLayer('edit'); });
    act('Same for the whole village', () => { let c = 0; for (const o of sim.people) if (o.village === p.village && o !== p) { if (p.body) o.body = { ...p.body }; else delete o.body; c++; } note.textContent = `${c} ${c === 1 ? 'neighbour now has' : 'neighbours now have'} this body.`; });
    const note = line(box, child ? 'These changes stay as they grow up.' : 'Their future children can inherit this body.'); note.className = 'help'; note.setAttribute('role', 'status');
  }
  function openAnatomy(layer) {
    const p = selected; if (!p || !p.mind) return;
    anatomy ||= new S.Anatomy($('aView')); paused = true; $('anatomy').hidden = false; $('aName').textContent = `${p.name}, ${p.race.toLowerCase()}`;
    const child = S.isChild(p); anatomy.show(portrait(p));
    for (const b of $('aTabs').children) b.hidden = child && b.dataset.layer === 'muscles';
    showLayer(layer);
    const spin = now => { if ($('anatomy').hidden) return; anatomy.draw(now / 1000 % 3600); requestAnimationFrame(spin); }; requestAnimationFrame(spin);
  }
  const closeAnatomy = () => { $('anatomy').hidden = true; paused = false; showCard(); save(); };
  $('cAnatomy').addEventListener('click', () => openAnatomy('body')); $('cEdit').addEventListener('click', () => openAnatomy('edit')); $('aClose').addEventListener('click', closeAnatomy);

  // --- moving around -------------------------------------------------------------------
  const HOLD = { left: () => camera.orbit(-0.035, 0), right: () => camera.orbit(0.035, 0), plus: () => camera.zoom(0.965), minus: () => camera.zoom(1.036) }; let holding = null;
  for (const [id, label] of [['plus', 'Zoom in'], ['minus', 'Zoom out'], ['left', 'Turn left'], ['right', 'Turn right']]) {
    const b = line($('nav'), '', 'button'); b.setAttribute('aria-label', label); b.append(S.icon(id));
    b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); holding = id; }); for (const up of ['pointerup', 'pointercancel']) b.addEventListener(up, () => { holding = null; });
    b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); for (let k = 0; k < 6; k++) HOLD[id](); } });
  }
  const stick = $('stick'), push = { x: 0, y: 0 };
  function moveStick(e) { const r = stick.getBoundingClientRect(); let x = (e.clientX - r.left - 48) / 40, y = (e.clientY - r.top - 48) / 40; const l = Math.max(1, Math.hypot(x, y)); push.x = x / l; push.y = y / l; stick.firstElementChild.style.transform = `translate(${push.x * 28}px, ${push.y * 28}px)`; }
  stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); stopFollowing(); moveStick(e); }); stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) moveStick(e); });
  for (const up of ['pointerup', 'pointercancel']) stick.addEventListener(up, () => { push.x = push.y = 0; stick.firstElementChild.style.transform = ''; });
  const wantStick = setting('stick'); $('showStick').checked = wantStick ? wantStick === 'yes' : matchMedia('(pointer: coarse)').matches; stick.hidden = !$('showStick').checked;
  $('showStick').addEventListener('change', () => { stick.hidden = !$('showStick').checked; setting('stick', $('showStick').checked ? 'yes' : 'no'); });
  $('scroll').value = setting('scroll') || 'auto'; $('scroll').addEventListener('change', () => setting('scroll', $('scroll').value));

  for (const id of ['showThoughts', 'showNames', 'showMap', 'grid', 'daylight']) { const was = setting(id); if (was) $(id).checked = was === 'yes'; $(id).addEventListener('change', () => setting(id, $(id).checked ? 'yes' : 'no')); }

  const pointers = new Map(), glide = { x: 0, y: 0 }; let lastTap = { t: 0, x: 0, y: 0 };
  const groundAt = e => { const r = canvas.getBoundingClientRect(); return editor.pick(camera.ray((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2)); };
  const slide = (dx, dy) => { const step = 2 * camera.distance * Math.tan(camera.fov / 2) / canvas.clientHeight; stopFollowing(); camera.pan(-dx * step, dy * step / Math.max(0.35, Math.sin(camera.now.pitch))); };
  function zoomAt(factor, at) { const before = camera.distance; camera.zoom(factor); const f = 1 - camera.distance / before; if (at && !following()) { camera.target[0] = S.clamp(camera.target[0] + (at.x - camera.target[0]) * f, 0, 256); camera.target[2] = S.clamp(camera.target[2] + (at.z - camera.target[2]) * f, 0, 256); } }

  // Find the person or animal drawn closest to where you tapped.
  function creatureAt(e) {
    const m = camera.matrix(); let best = null, near = 30;
    for (const [list, high] of [[sim.people, 0.5], [sim.animals, 0.3], [sim.ships, 0.9], [camera.distance < 90 ? sim.fishes : [], 0.1]]) for (const p of list) {
      const q = renderer.where(p), at = project(m, q.x, levelOf(p, q) + high, q.z); if (!at) continue;
      const d = Math.hypot(at[0] - e.clientX, at[1] - e.clientY) + (p.kind ? 5 : p.sails ? 3 : 0); if (d < near) { best = p; near = d; }
    }
    return best;
  }
  function inspect(e) {
    const label = [...$('names').children].findIndex(b => { const r = b.getBoundingClientRect(); return !b.hidden && e.clientX > r.left - 6 && e.clientX < r.right + 6 && e.clientY > r.top - 8 && e.clientY < r.bottom + 8; });
    if (label >= 0) { goToVillage(labelled[label] ? labelled[label].k : label); return; }
    const c = camera.distance < 170 ? creatureAt(e) : null; if (c !== selected) stopFollowing();
    if (c) { selected = c; showCard(true); say(c.sails ? `This is the ${c.name}.` : c.kind ? `This is a ${c.kind.toLowerCase()}.` : `${c.name} thinks like a ${c.mind}.`); return; }
    const at = groundAt(e), k = at ? sim.villages.findIndex(v => Math.hypot(v.x - at.x, v.z - at.z) < 3.5) : -1;
    if (k >= 0) { selected = sim.villages[k]; showCard(true); say(`This is ${selected.name}.`); } else { selected = null; showCard(); say('Nothing here. Tap a person, animal, ship or village.'); }
  }
  // --- building with a preview: tap a place, look, turn it, tap elsewhere, then build ---
  let plan = null;
  for (const [id, c] of Object.entries(S.CIVIC)) if (id !== 'harbour') { const o = line($('publicKind'), c.label[0].toUpperCase() + c.label.slice(1), 'option'); o.value = id; }
  $('planTurn').append(S.icon('turn'));
  function dropPlan(quiet) { plan = null; $('plan').hidden = true; if (!quiet) say(tool.hint); }
  // A harbour jumps to the nearest good place on the shore, so you need not hit it exactly.
  function snap() { if (plan.what !== 'harbour') return; let best = null, d = 99; sim.area(plan.x, plan.z, 6, (i, e) => { if (e < d && !sim.whyNot(i % world.n, Math.floor(i / world.n), 'harbour', plan.from ?? -1)) { d = e; best = i; } }); if (best !== null) { plan.x = best % world.n; plan.z = Math.floor(best / world.n); } }
  function showPlan() {
    if (!plan) return; plan.why = sim.whyNot(plan.x, plan.z, plan.what, plan.from ?? -1); const k = sim.nearestVillage(plan.x, plan.z); plan.race = k >= 0 ? sim.villages[k].race : 'Human';
    $('plan').hidden = false; $('plan').classList.toggle('no', !!plan.why); $('planText').textContent = plan.why || (sim.steep(plan.x, plan.z, 2) > 2.2 ? `They will dig a flat step into the hill. It will belong to ${sim.villages[k].name}.` : `Good place. It will belong to ${sim.villages[k].name}.`) + (S.CIVIC[plan.what] && S.CIVIC[plan.what].does ? ' ' + S.CIVIC[plan.what].does : ''); $('planYes').disabled = !!plan.why; $('planYes').textContent = plan.from === undefined ? 'Build here' : 'Move here';
  }
  const planName = p => p.what === 'house' ? S.HOMES[p.grade || 0] : p.what === 'farm' || p.what === 'well' ? p.what[0].toUpperCase() + p.what.slice(1) : S.CIVIC[p.what].label[0].toUpperCase() + S.CIVIC[p.what].label.slice(1);
  $('planNo').addEventListener('click', () => dropPlan());
  $('planTurn').addEventListener('click', () => { if (plan) plan.spin = (Math.round((plan.turn || 0) / (Math.PI / 4)) + 8) % 8 + 1 === 8 ? 1 : (Math.round((plan.turn || 0) / (Math.PI / 4)) + 8) % 8 + 2; });
  $('planYes').addEventListener('click', () => {
    if (!plan) return; editor.begin(true); const why = sim.buildByHand(plan.x, plan.z, plan); if (why) { editor.cancel(); showPlan(); return; } editor.commit(); landChanged(); const name = planName(plan), moved = plan.from !== undefined, at = sim.villages[sim.nearestVillage(plan.x, plan.z)]; dropPlan(true); say(moved ? `${name} moved.` : name === 'Harbour' && !sim.has(at, 'sailing') ? `Harbour built. ${at.name} still has to discover ships.` : `${name} built in ${at.name}.`);
  });
  for (const id of ['homeKind', 'publicKind']) $(id).addEventListener('change', () => { if (plan && plan.from === undefined) { if (id === 'homeKind' && plan.what === 'house') plan.grade = Number($(id).value); else if (tool.id === 'public') plan.what = $(id).value; showPlan(); } });
  // Powers act once, where you tap.
  // The newer powers: what each one does, and what it answers.
  const POWERS = {
    anger: (x, z, r) => { const c = sim.stirAnger(x, z, r); return c ? `${c} ${c === 1 ? 'person is' : 'people are'} furious.` : 'Nobody is here to get angry.'; }, joy: (x, z, r) => { const c = sim.spreadJoy(x, z, r); return c ? `${c} ${c === 1 ? 'person is' : 'people are'} filled with happiness.` : 'Nobody is here to be happy.'; },
    bomb: (x, z) => { sim.addBomb(x, z); return 'Boom!'; }, boulder: (x, z) => { sim.dropBoulder(x, z); return 'A boulder is falling.'; }, gust: (x, z, r) => { sim.addGust(x, z, r); return 'A strong wind blew.'; }, float: (x, z, r) => { sim.addFloat(x, z, r); return 'Nothing weighs anything here for a while.'; },
    cloudburst: (x, z, r) => { sim.addCloudburst(x, z, r); return 'The water is running downhill.'; }, wave: (x, z) => sim.addWave(x, z) ? 'A great wave is coming.' : 'The sea is too far from here.', vortex: (x, z) => { sim.addVortex(x, z); return 'A black hole opened.'; }, volcano: (x, z) => { sim.addVolcano(x, z); return 'The ground is breaking open.'; },
  };
  function usePower(at, e) {
    const x = Math.round(at.x), z = Math.round(at.z), r = Number($('size').value), t = tool, land = 'This needs dry land.', few = c => `${c} ${c === 1 ? 'person' : 'people'}`;
    if (t.id === 'race') {
      const full = sim.people.length >= S.MAX_PEOPLE;
      if (full) say(`The world is full: ${S.MAX_PEOPLE} people is the limit.`);
      else if ($('how').value === 'village') { const v = sim.addVillage(x, z, { race: t.race, focus: $('focus').value }); if (v && $('mind').value) for (const p of sim.people) if (sim.villages[p.village] === v) p.mind = $('mind').value; say(v ? `${v.name} was founded.` : land); }
      else { const p = sim.addSettler(x, z, t.race, $('mind').value); say(p ? `${p.name} joined ${sim.villages[p.village].name}.` : sim.villages.length ? land : 'Place a village first.'); }
    } else if (t.id === 'fish') { let c = 0; const many = Number($('herd').value) > 4 ? 2 : 1; for (let k = 0; k < many * 6 && c < many; k++) if (sim.addSchool(t.kind, at.x + (k ? Math.random() * 3 - 1.5 : 0), at.z + (k ? Math.random() * 3 - 1.5 : 0))) c++; say(c ? `${t.kind} ${S.FISH[t.kind].n > 1 ? 'are' : 'is'} swimming here now.` : S.FISH[t.kind].home.includes('sea') && !sim.waterKind(at.x, at.z) ? 'They need water. Tap the sea, a lake or a river.' : `This water does not suit ${t.kind.toLowerCase()}: ${S.FISH[t.kind].big ? 'it needs deep sea' : `it lives in ${S.FISH[t.kind].home.filter(h => h !== 'shore').map(h => ({ sea: 'the sea', lake: 'lakes', river: 'rivers' })[h]).join(' and ')}`}.`);
    } else if (t.id === 'animal') { const c = sim.addHerd(t.kind, at.x, at.z, Number($('herd').value), $('herd').value === '1' ? 0.1 : 3); say(c ? `${t.kind}: ${c} added.` : sim.animals.length >= S.MAX_ANIMALS ? `The world is full: ${S.MAX_ANIMALS} animals is the limit.` : land); }
    else if (t.id === 'colony') {
      const k = sim.nearestVillage(at.x, at.z), hit = k >= 0 && sim.crowd(k) && Math.hypot(sim.villages[k].x - at.x, sim.villages[k].z - at.z) < 14 ? k : -1;
      if (firstVillage < 0) { firstVillage = hit; say(hit < 0 ? 'Tap closer to a village.' : `Now tap where the settlers of ${sim.villages[hit].name} should go.`); }
      else { say(sim.settle(firstVillage, x, z) ? sim.news : sim.noSettle || 'They cannot get there.'); sim.news = ''; firstVillage = -1; if (!speed) setSpeed(1); }
    }
    else if (t.id === 'cull') { const c = sim.removeAnimals(at.x, at.z, r); say(c ? `${c} ${c === 1 ? 'animal' : 'animals'} removed.` : 'No animals inside the ring.'); }
    else if (t.id === 'teach') { const mind = $('mind').value || 'Trader', c = sim.teachArea(at.x, at.z, r, mind); say(c ? `${few(c)} now ${c === 1 ? 'thinks' : 'think'} like a ${mind}.` : `No one here to teach.`); }
    else if (t.id === 'carry') {
      if (!held) { held = creatureAt(e); say(held ? `You are holding ${held.name || 'a ' + held.kind.toLowerCase()}. Tap where to put it.` : 'Tap closer to a person or animal.'); }
      else if (sim.canStand(at.x, at.z)) { held.x = at.x; held.z = at.z; held.task = null; if (held.kind) { held.state = 'graze'; held.tx = at.x; held.tz = at.z; held.wait = 4; } else sim.remember(held, 'A great hand carried me through the sky.'); say('Placed gently.'); held = null; } else say(land);
    }
    else if (t.id === 'bless') { const c = sim.bless(at.x, at.z, r); say(c ? `You blessed ${few(c)}.` : 'No one was close enough.'); }
    else if (t.id === 'plenty') { sim.harvest(at.x, at.z, r); say('A rich harvest.'); }
    else if (t.plan) { plan = { x, z, what: t.id === 'public' ? $('publicKind').value : t.id, grade: t.id === 'house' ? Number($('homeKind').value) : 0, spin: plan ? plan.spin : 0 }; snap(); showPlan(); }
    else if (t.id === 'move') {
      if (plan) { plan.x = x; plan.z = z; plan.wait = false; snap(); showPlan(); return; }
      const i = sim.buildingAt(x, z, 2.5); if (i < 0) { say('Tap closer to a building.'); return; } if (sim.obj[i] === S.OBJ.SPRING) { say('A spring cannot be moved.'); return; }
      const type = sim.obj[i], what = type === S.OBJ.HOUSE ? 'house' : type === S.OBJ.FARM ? 'farm' : type === S.OBJ.WELL ? 'well' : S.CIVIC_NAME[type]; plan = { x: i % world.n, z: Math.floor(i / world.n), what, grade: sim.grade[i], spin: sim.spin[i], from: i, wait: true }; $('planText').textContent = 'Now tap the new place.'; $('plan').hidden = false; $('plan').classList.remove('no'); $('planYes').disabled = true; $('planYes').textContent = 'Move here'; plan.race = sim.villages[sim.nearestVillage(x, z)].race; say(`${planName(plan)} picked up.`);
    }
    else if (t.id === 'spring') say(sim.addSpring(x, z) ? 'A spring appeared.' : 'A spring needs empty, dry land.');
    else if (t.id === 'rain') { sim.addRain(at.x, at.z, r); say('Rain is falling.'); }
    else if (t.id === 'lightning') { sim.strike(at.x, at.z); say('Lightning struck.'); }
    else if (t.id === 'fire') { sim.startFire(at.x, at.z); say(sim.fires.size ? 'The fire is burning. Rain will stop it.' : 'Nothing here can burn.'); }
    else if (t.id === 'tornado') { sim.addTornado(at.x, at.z); say('A tornado touched down.'); if (!speed) setSpeed(1); }
    else if (t.id === 'quake') { sim.addQuake(at.x, at.z, r); say('The ground shakes.'); if (!speed) setSpeed(1); }
    else if (POWERS[t.id]) { say(POWERS[t.id](at.x, at.z, r)); if (!speed) setSpeed(1); }
    else if (t.id === 'meteor') { sim.addMeteor(at.x, at.z); say('Something is falling from the sky.'); if (!speed) setSpeed(1); }
    else if (t.id === 'bush') { for (let k = 0; k < r * 2; k++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; sim.addBush(S.clamp(Math.round(x + Math.cos(a) * d), 0, 256), S.clamp(Math.round(z + Math.sin(a) * d), 0, 256)); } say('Berry bushes are growing.'); }
    sim.changed = true; showStats(); showPanels();
  }
  const brush = () => ({ radius: Number($('size').value), strength: Number($('strength').value), biome: Number($('biome').value), tree: Number($('tree').value), level: stroke ? stroke.level : 0 });
  function dab(dt) {
    if (tool.line) { const to = { x: Math.round(stroke.at.x), z: Math.round(stroke.at.z) }; stroke.laid += sim.lay(tool.id, stroke.last || to, to, stroke); stroke.last = to; if (tool.id !== 'bridge') landNew = true; return; }
    if (tool.id === 'erase') { sim.erase(stroke.at.x, stroke.at.z, brush().radius); return; }
    editor.apply(tool.id, stroke.at, brush(), dt); landChanged(false);
  }
  function startStroke(e) {
    const at = groundAt(e);
    if (!at) return;
    hover = at; stroke = { id: e.pointerId, at, level: world.heightAt(at.x, at.z), since: performance.now() };
    if (tool.line) { stroke.cells = new Set(); stroke.laid = 0; stroke.gate = tool.id === 'wall' ? sim.wall[world.index(Math.round(at.x), Math.round(at.z))] : 0; }
    editor.begin(tool.line || tool.id === 'erase');
  }
  function endStroke(cancel) {
    if (!stroke) return;
    if (!cancel) dab(0.03); const was = stroke;
    if (!cancel && tool.line) {
      const i = world.index(Math.round(was.at.x), Math.round(was.at.z));
      if (was.gate && was.cells.size <= 1) { sim.wall[i] = was.gate === 1 ? 2 : 1; sim.changed = true; say(was.gate === 1 ? 'A gate stands open here.' : 'The gate is walled up.'); }
      else if (tool.id === 'bridge') { if (was.laid) sim.straighten(was.cells); const ok = was.laid && sim.bridgeEnds(was.cells); say(!was.laid ? 'Bridges go over water.' : ok ? 'The bridge is ready. People can cross.' : 'This bridge does not reach both shores yet. Drag on from its end.'); }
      else say(was.laid ? (tool.id === 'wall' ? 'Wall built.' : 'Street paved.') : was.full ? 'Buildings stand here.' : 'This needs dry land.');
    }
    stroke = null;
    if (cancel) editor.cancel(); else editor.commit();
    landChanged();
  }

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    glide.x = glide.y = 0;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, button: e.button, turn: e.shiftKey || e.button === 2, t: performance.now() });
    if (pointers.size === 2 && stroke) endStroke(performance.now() - stroke.since < 350);     // a quick second finger means "move the view", not "paint"
    if (pointers.size > 1) for (const p of pointers.values()) p.multi = true;
    else if (e.button === 0 && tool.brush && !e.shiftKey) startStroke(e);
  });
  canvas.addEventListener('pointermove', e => {
    const p = pointers.get(e.pointerId);
    if ((tool.radius || tool.line) && pointers.size < 2) hover = groundAt(e);
    if (stroke && stroke.id === e.pointerId) stroke.at = hover || stroke.at;
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(q => q !== p);
      const was = Math.hypot(p.x - other.x, p.y - other.y), is = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (is > 10) zoomAt(was / is);
      const turn = Math.atan2(e.clientY - other.y, e.clientX - other.x) - Math.atan2(p.y - other.y, p.x - other.x);
      camera.orbit(Math.atan2(Math.sin(turn), Math.cos(turn)), 0); slide(dx * 0.5, dy * 0.5);
    } else if (p.turn) camera.orbit(-dx * 0.006, dy * 0.006);
    else if (p.button === 1) slide(dx, dy);
    else if (!stroke && !p.multi && !tool.brush && (p.moved || Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 8)) { p.moved = true; slide(dx, dy); const now = performance.now(), gap = Math.max(8, now - p.t); glide.x = S.mix(glide.x, dx / gap * 1000, 0.4); glide.y = S.mix(glide.y, dy / gap * 1000, 0.4); p.t = now; }
    p.x = e.clientX; p.y = e.clientY;
  });
  function release(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (calm.matches || performance.now() - p.t > 70) glide.x = glide.y = 0;             // the finger stopped before lifting: no gliding
    if (stroke && stroke.id === e.pointerId) endStroke(e.type === 'pointercancel');
    else if (!tool.brush && !p.turn && e.type === 'pointerup' && p.button === 0 && !p.multi && !p.moved) {
      const at = groundAt(e), now = performance.now(), twice = tool.id === 'look' && now - lastTap.t < 320 && Math.hypot(lastTap.x - e.clientX, lastTap.y - e.clientY) < 24;
      lastTap = { t: twice ? 0 : now, x: e.clientX, y: e.clientY };
      if (twice && at) { stopFollowing(); camera.goTo(at.x, at.z, Math.max(8, camera.distance * 0.45)); } else if (tool.id === 'look') inspect(e); else if (at) usePower(at, e);
    }
    if (e.pointerType === 'touch') hover = null;
  }
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => { if (!pointers.size) hover = null; });
  // A trackpad sends many small, often sideways steps; a mouse wheel sends big vertical ones.
  let padUntil = 0;
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); const now = performance.now(), mode = $('scroll').value;
    if (e.ctrlKey) { zoomAt(Math.exp(S.clamp(e.deltaY, -40, 40) * 0.012), groundAt(e)); return; }
    if (e.deltaMode === 0 && (e.deltaX !== 0 || Math.abs(e.deltaY) < 45)) padUntil = now + 500;
    if (mode === 'move' || (mode === 'auto' && now < padUntil)) { if (e.shiftKey) camera.orbit((e.deltaX || e.deltaY) * 0.004, 0); else slide(-e.deltaX, -e.deltaY); }
    else zoomAt(Math.exp(S.clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0014), groundAt(e));
  }, { passive: false });

  // Without a pointer: use the tool on whatever is in the middle of the view.
  function useMiddle() {
    const e = { clientX: innerWidth / 2, clientY: innerHeight / 2, pointerId: -1 }, at = groundAt(e); if (tool.id === 'look') inspect(e); else if (!at) return; else if (tool.brush) { startStroke(e); setTimeout(() => endStroke(false), 180); } else usePower(at, e);
  }
  // Screens that open over the world hold the keyboard until they close, and the world waits meanwhile.
  const screens = [...document.querySelectorAll('.screen')]; let cameFrom = null;
  const screenWatch = new MutationObserver(() => {
    const open = screens.filter(s => !s.hidden).pop() || null; paused = !!open; keys.clear(); push.x = push.y = 0; holding = null;
    for (const e of document.body.children) if (e.tagName !== 'SCRIPT') e.inert = !!open && e !== open;
    if (open) { if (!open.contains(document.activeElement)) { cameFrom ||= document.activeElement; const h = open.querySelector('h1'); h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    else if (cameFrom) { const back = cameFrom; cameFrom = null; if (back.isConnected && back.checkVisibility()) back.focus({ preventScroll: true }); }
  });
  for (const s of screens) screenWatch.observe(s, { attributes: true, attributeFilter: ['hidden'] });
  const keys = new Set(), ARROWS = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd', '=': '+', _: '-' };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (!$('story').hidden) closeStory(); else if (!$('tech').hidden) closeTech(); else if (!$('anatomy').hidden) closeAnatomy(); else if (!$('maker').hidden) openMaker(false); else if (!$('worlds').hidden) { if (current) showWorlds(false); } else if (plan) dropPlan(); else if (!$('panel').hidden) { togglePanel(); $('panelToggle').focus(); } else if (selected) { selected = null; showCard(); } else setTool(S.TOOLS[0]); return; }
    if (paused || /INPUT|SELECT/.test(e.target.tagName)) return;
    const k = ARROWS[e.key.toLowerCase()] || e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); (k === 'y' || e.shiftKey) ? redo() : undo(); }
    else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setSpeed(speed ? 0 : lastSpeed); }
    else if (k === 'enter' && (e.target === canvas || e.target === document.body)) { e.preventDefault(); useMiddle(); }
    else if (k === '[' || k === ']') $('size').value = Number($('size').value) + (k === ']' ? 2 : -2);
    else if (!e.ctrlKey && !e.metaKey) { if (e.key.startsWith('Arrow')) e.preventDefault(); keys.add(k); }
  });
  addEventListener('keyup', e => keys.delete(ARROWS[e.key.toLowerCase()] || e.key.toLowerCase()));
  addEventListener('blur', () => { keys.clear(); holding = null; });
  addEventListener('resize', layout);

  // --- frame loop -----------------------------------------------------------------------
  let last = performance.now(), hour = 11, redraw = [], treesWere = new Uint8Array(0), treeLook = 0;
  const treesMoved = () => { let same = !landNew && treesWere.length === world.trees.length && ++treeLook % 8 !== 0; if (same) for (let i = 0; i < treesWere.length; i++) if (treesWere[i] !== world.trees[i]) { same = false; break; } if (!same) treesWere = world.trees.slice(); return !same; };
  const REDRAW = [() => renderer.updateGround(sim), () => { if (treesMoved()) { renderer.updateTrees(); if (!stroke) drawMapLand(); } }, () => renderer.updateThings(sim)];
  // One mistake in the simulation must not freeze the game: the person it happened to starts afresh. If it keeps happening, stop and keep the last good save.
  // A mistake in the drawing or the panels alone is only noted: the world itself is whole.
  let faults = 0, faultAt = 0, living = false, noted = 0;
  function stumble(error) {
    if (!living) { if (noted++ < 4) console.error(error); return; } living = false;
    const t = performance.now(); faults = t - faultAt > 20000 ? 1 : faults + 1; faultAt = t; pending = 0; if (faults < 4) console.error(error);
    const p = sim.actor; if (p) { p.task = null; p.wait = 2; sim.actor = null; }
    if (faults >= 20) { broken = true; stopWith('Something in this world went wrong again and again, so it was stopped. Your last save is safe. Press the button to go back to it.'); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    try { picture(now); if (!sim.actor && faults && now - faultAt > 20000) faults = 0; } catch (error) { stumble(error); }
  }
  function picture(now) {
    const real = now - last, dt = S.clamp(real / 1000, 0, 0.05); last = now;
    if (paused || !current) return;
    watchSpeed(real);
    let mx = push.x, my = -push.y;
    if (keys.has('w')) my++; if (keys.has('s')) my--; if (keys.has('a')) mx--; if (keys.has('d')) mx++;
    if (mx || my) { const move = (camera.distance * 0.85 + 4) * dt; stopFollowing(); camera.pan(mx * move, my * move); }
    if (holding) HOLD[holding]();
    if (keys.has('q')) camera.orbit(-dt * 1.5, 0); if (keys.has('e')) camera.orbit(dt * 1.5, 0);
    if (keys.has('r')) camera.orbit(0, dt); if (keys.has('f')) camera.orbit(0, -dt);
    if (keys.has('+')) camera.zoom(1 - dt * 1.4); if (keys.has('-')) camera.zoom(1 + dt * 1.4);
    if (!pointers.size && Math.hypot(glide.x, glide.y) > 25) { slide(glide.x * dt, glide.y * dt); const f = Math.exp(-dt * 4.5); glide.x *= f; glide.y *= f; }

    pending = Math.min(pending + dt * speed, 1.2);
    const began = performance.now();
    sim.focus = [camera.now.target[0], camera.now.target[2], Math.min(45 + camera.now.distance * 1.3, sim.people.length > 1200 ? 62 : sim.people.length > 600 ? 95 : 999)]; living = true; if (speed) sim.physics(dt * speed);
    while (pending >= 0.1) { sim.tick(0.1); pending -= 0.1; if (performance.now() - began > 24) { pending = 0; break; } } living = false;   // slow phone: let time run slower, not the picture
    if (sim.landMoved) { sim.landMoved = false; heightsNew = true; }                   // a meteor or quake reshaped the ground
    if (stroke) dab(dt);
    if (held && !sim.people.includes(held) && !sim.animals.includes(held)) held = null;
    if (held) { held.task = null; held.state = 'graze'; held.wait = 2; }
    if (selected && following() && (sim.people.includes(selected) || sim.animals.includes(selected) || sim.fishes.includes(selected) || sim.ships.includes(selected))) { const q = renderer.where(selected); camera.target[0] = q.x; camera.target[2] = q.z; }
    camera.jolt = speed && !calm.matches ? sim.shaking * Math.min(0.5, camera.distance * 0.006) : 0; camera.update(dt);

    slowTimer += dt; uiTimer += dt;
    if (heightsNew) { renderer.updateHeights(); heightsNew = false; landNew = true; }
    // Your own changes show at once. What villagers change is redrawn piece by piece, one piece per picture, so nothing stutters.
    if (landNew && slowTimer > (stroke ? 0.12 : 0)) { for (const job of REDRAW) job(); redraw = []; sim.changed = landNew = false; slowTimer = 0; }
    else if (redraw.length) redraw.shift()();
    else if (slowTimer > (sim.changed ? 0.8 : 4)) { redraw = [...REDRAW]; sim.changed = false; slowTimer = 0; }
    if (uiTimer > 0.4) { uiTimer = 0; findControls(); tellNews(); showWeather(); showStats(); showPanels(); drawMap(); chooseSpeakers(); }
    // At 10x the sun would race across the sky, so the light holds at midday.
    if ($('daylight').checked || speed >= 10) hour += (10.5 - hour) * Math.min(1, dt * 3); else { let d = sim.hour - hour; if (d < -12) d += 24; if (d > 12) d -= 24; hour = (hour + d * Math.min(1, dt * 6) + 24) % 24; }
    renderer.updateFlow(sim, dt); renderer.updateClimate(sim, dt); if (plan && !plan.wait && uiTimer === 0) showPlan(); renderer.updateMovers(sim, selected, dt, now / 1000, held, plan);
    renderer.draw(camera, { hour, grid: $('grid').checked, time: now / 1000 % 3600, brush: plan ? { x: plan.x, z: plan.z, radius: plan.what === 'harbour' ? 2.2 : 2, mark: plan.why ? 2 : 1 } : tool.line && hover ? { ...hover, radius: 0.8 } : tool.radius && hover ? { ...hover, radius: Number($('size').value) } : null });
    showLabels();
  }

  // --- start ---------------------------------------------------------------------------
  const drawShapesOnce = buildCreateForm(); setSpeed(1); setGroup('people'); layout();
  S.app = { world, camera, editor, sim, renderer, save, select: p => { selected = p; showCard(true); } };   // lets you inspect the app from the browser console
  await S.Store.open();
  let unread = false; const list = await S.Store.list().catch(() => { unread = true; return []; }), lastId = setting('last');
  let ready = false;
  for (const w of [...list].sort((a, b) => (b.id === lastId) - (a.id === lastId))) if (await openWorld(w.id).catch(() => false)) { ready = true; break; }
  if (!ready && S.Store.oldWorld(world, sim)) { sim.spreadAnimals(1); entered({ id: newId(), name: 'My first world' }); await save(); }
  else if (!ready) { makeWorld({ name: 'First world', seed: 1234, shape: 'continent', races: Object.keys(S.RACES), villages: 5, animals: 1 }); await save(); }
  if (unread) say('Your saved worlds could not be read just now, so this is a new one. They are not deleted: close other tabs with this game and open the page again.');
  camera.update(1); camera.jump(); hour = sim.hour;
  setInterval(() => { if (!paused && !document.hidden) save(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); }); addEventListener('pagehide', () => { if (!current || opening || broken) return; S.Store.leave(record()); setting('last', current.id); }); addEventListener('pageshow', e => { if (e.persisted) S.Store.open().then(save); });
  requestAnimationFrame(frame);
})();
