// How one person differs from others of their people: what the player can change, and what it does to their life.
(() => {
  const S = Sandbox;
  // Colours, by number, so the graphics chip can look them up. Skin 0-7 is the natural human range, 8-10 orc green.
  const between = (a, b, t) => a.map((v, k) => S.mix(v, b[k], t));
  const human = t => between([0.6, 0.35, 0.235], [0.13, 0.062, 0.035], t);
  S.PALETTE = {
    skin: [...[0, 1, 2, 3, 4, 5, 6, 7].map(k => human(k / 7)), [0.15, 0.26, 0.075], [0.12, 0.21, 0.07], [0.1, 0.17, 0.07], [0.26, 0.29, 0.33], [0.13, 0.23, 0.36], [0.4, 0.13, 0.08], [0.5, 0.36, 0.1], [0.27, 0.17, 0.36]],
    hair: [[0.018, 0.012, 0.01], [0.11, 0.05, 0.02], [0.42, 0.26, 0.085], [0.32, 0.085, 0.02], [0.42, 0.41, 0.4], [0.75, 0.73, 0.68], [0.05, 0.16, 0.4], [0.06, 0.28, 0.12], [0.3, 0.06, 0.32]],
    legs: [[0.11, 0.08, 0.055], [0.055, 0.065, 0.09], [0.15, 0.13, 0.085]],
    cloth: [[0.36, 0.05, 0.04], [0.5, 0.2, 0.04], [0.5, 0.36, 0.08], [0.09, 0.22, 0.06], [0.04, 0.2, 0.2], [0.05, 0.11, 0.33], [0.2, 0.07, 0.28], [0.45, 0.16, 0.22], [0.5, 0.46, 0.36], [0.16, 0.1, 0.06], [0.05, 0.05, 0.06]],
  };
  S.COLOR_NAMES = {
    skin: ['Very light', 'Light', 'Light tan', 'Tan', 'Light brown', 'Brown', 'Dark brown', 'Very dark', 'Light green', 'Green', 'Dark green', 'Grey', 'Blue', 'Red', 'Gold', 'Violet'],
    hair: ['Black', 'Brown', 'Blond', 'Red', 'Grey', 'White', 'Blue', 'Green', 'Purple'],
    cloth: ['Red', 'Orange', 'Yellow', 'Green', 'Teal', 'Blue', 'Purple', 'Pink', 'Cream', 'Brown', 'Black'],
  };
  // Sliders run from -4 to 4; 0 is usual for their people.
  S.TRAITS = [['height', 'Height', 'Short', 'Tall'], ['legs', 'Legs', 'Short', 'Long'], ['arms', 'Arms', 'Short', 'Long'], ['shoulders', 'Shoulders', 'Narrow', 'Broad'], ['muscle', 'Muscles', 'Thin', 'Powerful'], ['belly', 'Belly', 'Flat', 'Round'], ['head', 'Head', 'Small', 'Large']];
  S.STYLES = {
    hairStyle: ['Hair', { '': 'Their own', hairShort: 'Short', hairLong: 'Long', hairBun: 'Tied up', none: 'Bald' }],
    beard: ['Beard', { '': 'Their own', none: 'None', beard: 'Short', beardLong: 'Long' }],
    ears: ['Ears', { '': 'Their own', round: 'Round', pointed: 'Pointed' }],
    outfit: ['Clothes', { '': 'Their own', tunic: 'Tunic', dress: 'Dress', bare: 'Bare chest' }],
    hat: ['Headwear', { '': 'Their own', none: 'None', straw: 'Straw hat', helmet: 'Helmet', hood: 'Cloak' }],
  };
  const trait = (p, k) => (p.body && p.body[k] || 0) / 4;                     // -1 to 1
  S.trait = trait;
  S.isChild = p => p.age < 13;

  // The colours a person has: chosen by the player, or their own natural ones.
  S.lookOf = p => {
    const b = p.body || {}, q = S.hash(p.id, 3, 1) * 0.98, h = (q * 7.3) % 1, old = p.age > S.RACES[p.race].life * 0.82;
    return {
      skin: b.skin ?? (p.race === 'Orc' ? 8 + Math.min(2, Math.floor(q * 3)) : Math.round(q * 7)),
      hair: b.hair ?? (old ? 4 : h < 0.45 ? 0 : h < 0.75 ? 1 : h < 0.9 ? 2 : 3), legs: Math.floor((q * 3.7) % 1 * 2.999), cloth: b.cloth ?? -1,
    };
  };
  // Packed into one number for the graphics chip.
  S.packLook = l => 8 + l.skin + l.hair * 16 + l.legs * 256;

  // Their shape as a short text, such as "Elf" or "Elf~2,0,0,1,-1,0". People with the same shape share one 3D body.
  const keys = new WeakMap();
  S.shapeKey = p => {
    const base = S.isChild(p) ? 'Child' : p.race; if (!p.body) return base;
    let mods = keys.get(p.body);
    if (mods === undefined) { const m = ['legs', 'arms', 'head', 'shoulders', 'muscle', 'belly'].map(k => p.body[k] || 0); mods = m.some(v => v) ? '~' + m.join() : ''; keys.set(p.body, mods); }
    return base + mods;
  };

  // What a changed body does. Every number here is used by the simulation.
  S.bodyEffect = p => p.body ? {
    speed: 1 + trait(p, 'legs') * 0.16 + trait(p, 'height') * 0.05 - Math.max(0, trait(p, 'belly')) * 0.1,
    power: 1 + trait(p, 'muscle') * 0.35 + trait(p, 'height') * 0.12 + trait(p, 'shoulders') * 0.08,
    hunger: 1 + trait(p, 'muscle') * 0.18 + trait(p, 'height') * 0.12,
    starve: 1 - trait(p, 'belly') * 0.45,
  } : PLAIN;
  const PLAIN = { speed: 1, power: 1, hunger: 1, starve: 1 };
  S.describeBody = p => {
    const e = S.bodyEffect(p), say = (v, more, less) => Math.abs(v - 1) < 0.015 ? null : `${Math.round(Math.abs(v - 1) * 100)}% ${v > 1 ? more : less}`;
    return [say(e.speed, 'faster', 'slower'), say(e.power, 'stronger', 'weaker'), say(e.hunger, 'hungrier', 'less hungry'), e.starve < 0.985 ? 'survives hunger longer' : e.starve > 1.015 ? 'suffers more from hunger' : null].filter(Boolean).join(', ');
  };
  // A changed copy: the old one is never edited, so shapes can be remembered safely.
  S.changeBody = (p, change) => { const b = { ...(p.body || {}), ...change }; for (const k in b) if (b[k] === 0 && S.TRAITS.some(t => t[0] === k) || b[k] === '' || b[k] === null) delete b[k]; if (Object.keys(b).length) p.body = b; else delete p.body; };
  // Children take their shape from one parent, and each colour from either.
  S.inheritBody = (child, mother, father) => {
    const pick = () => (Math.random() < 0.5 ? mother : father), shape = pick().body || {}, b = {};
    for (const [k] of S.TRAITS) if (shape[k]) b[k] = shape[k];
    for (const k of ['skin', 'hair', 'ears']) { const from = pick().body; if (from && from[k] !== undefined) b[k] = from[k]; }
    if (Object.keys(b).length) child.body = b;
  };
})();
