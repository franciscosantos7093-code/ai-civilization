// What people remember, and what it does to them.
// A memory knows what happened, with whom, where, when, and how strongly it is felt (-100 bad ... 100 good).
// Strong memories last, weak ones fade at night, and people tell each other about others: that is how somebody gets a name.
(() => {
  const S = Sandbox, clamp = S.clamp, MOST = 24, NIGHT = 0.94;
  // How each kind of memory is put into words, and how well it lasts (1: like any other).
  const KIND = {
    friend: { say: m => `${m.name} became a friend`, last: 1 }, quarrel: { say: m => `${m.name} and I argued`, last: 0.7 }, cared: { say: m => `${m.name} looked after me when I was ill`, last: 1.6 }, taught: { say: m => `${m.name} taught me a craft`, last: 1.8 }, love: { say: m => `${m.name} shares my life`, last: 3 }, lost: { say: m => `I miss ${m.name}`, last: 2.6 },
    stole: { say: m => `${m.name} stole from me`, last: 1.5 }, beat: { say: m => `${m.name} beat me`, last: 1.6 }, fought: { say: m => `${m.name} fought against us`, last: 1.3 }, gave: { say: m => `${m.name} was good to me`, last: 1.2 }, feast: { say: m => `I celebrated with ${m.name}`, last: 1 }, danger: { say: () => 'I was hurt at a place I now avoid', last: 0.9 },
  };
  const TOLD = { stole: 'stole', beat: 'is violent', fought: 'is an enemy', cared: 'nurses the ill', taught: 'is a good teacher', gave: 'is generous', quarrel: 'is quarrelsome' };
  Object.assign(S.Sim.prototype, {
    // Something worth keeping. The same thing with the same person makes the old memory stronger instead of a second one.
    recall(p, k, w, who = null, at = null, heard = 0) {
      if (!p || p.kind || !KIND[k]) return null; const mem = p.mem ||= [], id = who ? who.id : 0, old = mem.find(m => m.k === k && m.who === id && (k !== 'danger' || Math.hypot(m.x - at.x, m.z - at.z) < 7));
      if (old) { old.w = clamp(old.w + w * 0.5, -100, 100); old.n++; old.day = this.day; old.heard = Math.min(old.heard, heard); return old; }
      const m = { k, who: id, name: who ? who.name : '', w: clamp(w, -100, 100), n: 1, day: this.day, heard }; if (at) { m.x = Math.round(at.x); m.z = Math.round(at.z); } mem.push(m); if (mem.length > MOST) { mem.sort((a, b) => Math.abs(b.w) - Math.abs(a.w)); mem.length = MOST; } return m;
    },
    // All that p remembers about this person, together.
    regard(p, id) { let sum = 0; for (const m of p.mem || []) if (m.who === id) sum += m.w; return clamp(sum, -100, 100); },
    // Would p rather not go there?
    shuns(p, i) { if (!p.mem || i === undefined) return false; const n = this.world.n, x = i % n, z = Math.floor(i / n); for (const m of p.mem) if (m.k === 'danger' && m.w < -18 && Math.hypot(m.x - x, m.z - z) < 7) return true; return false; },
    hurtAt(p, w = -45) { if (p.mind) this.recall(p, 'danger', w, null, { x: p.x, z: p.z }); },
    // Sleep sorts memories: weak ones go, kind people forgive sooner, and friends who never meet drift apart.
    sleepOnIt(p) {
      const T = p.traits || {}; if (p.mem) { for (const m of p.mem) m.w *= NIGHT ** ((m.w < 0 ? 1 + Math.max(0, T.kind || 0) * 1.2 + Math.max(0, T.calm || 0) * 0.6 : 1) / KIND[m.k].last); p.mem = p.mem.filter(m => Math.abs(m.w) > 6); }
      const near = new Set([p.partner, ...p.parents, ...(p.kids || [])]), all = Object.keys(p.bonds); for (const id of all) { if (near.has(+id)) continue; const b = p.bonds[id] *= 0.975; if (Math.abs(b) < 5) delete p.bonds[id]; }
      if (all.length > 45) { const keep = Object.entries(p.bonds).sort((a, b) => (near.has(+b[0]) ? 200 : 0) + Math.abs(b[1]) - (near.has(+a[0]) ? 200 : 0) - Math.abs(a[1])).slice(0, 45); p.bonds = Object.fromEntries(keep); }
    },
    // While two people talk: news about others, and lessons from those who know more.
    exchange(a, b) {
      const trust = clamp(0.35 + (a.bonds[b.id] || 0) / 130, 0.1, 1), tale = (b.mem || []).filter(m => m.who && m.who !== a.id && TOLD[m.k] && m.heard < 2 && Math.abs(m.w) > 22).sort((x, y) => Math.abs(y.w) - Math.abs(x.w))[0];
      if (tale && Math.random() < 0.5) { const w = tale.w * 0.45 * trust, had = (a.mem || []).some(m => m.k === tale.k && m.who === tale.who); this.recall(a, tale.k, w, { id: tale.who, name: tale.name }, null, tale.heard + 1); if (this.byId(tale.who)) a.bonds[tale.who] = clamp((a.bonds[tale.who] || 0) + w * 0.4, -100, 100); if (!had && Math.abs(w) > 9) this.remember(a, `${b.name} told me that ${tale.name} ${TOLD[tale.k]}.`); }
      if (a.age >= 8 && b.skill && a.skill) { let best = null, gap = 28; for (const k in b.skill) if (b.skill[k] >= 60 && b.skill[k] - a.skill[k] > gap) { gap = b.skill[k] - a.skill[k]; best = k; } if (best && Math.random() < 0.35) { a.skill[best] += 2 + (a.traits.curious || 0); const first = !(a.mem || []).some(m => m.k === 'taught' && m.who === b.id); this.recall(a, 'taught', 28, b); if (first) this.remember(a, `${b.name} taught me about ${best}.`); } }
    },
    // The strongest memories, in words.
    memoriesOf(p, most = 6) { return (p.mem || []).filter(m => m.k !== 'love' || !p.mem.some(o => o.k === 'lost' && o.who === m.who)).sort((a, b) => Math.abs(b.w) - Math.abs(a.w)).slice(0, most).map(m => `${m.heard ? 'I heard: ' : ''}${KIND[m.k].say(m).replace(m.heard ? / me\b| from me\b/ : /$^/, '')}${m.n > 1 ? `, ${m.n} times` : ''} (day ${m.day})`); },
    // The sum of what the village remembers about somebody: it counts when a leader is chosen.
    standing(p) {
      let c = this.fame; if (!c || c.at !== this.time || c.k !== p.village) { c = this.fame = { at: this.time, k: p.village, sum: new Map() }; for (const o of this.people) if (o.village === p.village) for (const m of o.mem || []) if (TOLD[m.k]) c.sum.set(m.who, (c.sum.get(m.who) || 0) + m.w); }
      return clamp(c.sum.get(p.id) || 0, -200, 200);
    },
    // What others say about somebody, from everyone who has first-hand or second-hand knowledge.
    nameOf(p) { let sum = 0, c = 0; for (const o of this.people) for (const m of o.mem || []) if (m.who === p.id && TOLD[m.k]) { sum += m.w; c++; } return c < 3 ? '' : sum / c > 12 ? `Well spoken of by ${c} people.` : sum / c < -12 ? `${c} people speak badly of ${p.female ? 'her' : 'him'}.` : `People do not agree about ${p.female ? 'her' : 'him'}.`; },
  });
  // The short list on screen: a third memory of the same sort pushes out the oldest of that sort, not something different.
  const sort = t => t.replace(/^Day \d+: /, '').replace(/\d+/g, '#').replace(/\b[A-Z][a-z]+\b/g, '#');
  S.Sim.prototype.remember = function (p, text) {
    const s = sort(text), same = []; for (let q = 0; q < p.memories.length; q++) if (sort(p.memories[q]) === s) same.push(q); if (same.length >= 2) p.memories.splice(same[same.length - 1], 1); p.memories.unshift(`Day ${this.day}: ${text}`); if (p.memories.length > 12) p.memories.length = 12; this.react(p, text);
  };
})();
