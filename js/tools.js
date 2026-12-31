// The list of tools. To add one, describe it here and handle its id in editor.js (brushes) or main.js (taps).
(() => {
  const icon = {
    look: 'M9 11V5a1.5 1.5 0 0 1 3 0v5m0-1a1.5 1.5 0 0 1 3 0v2m0-1a1.5 1.5 0 0 1 3 0v5a6 6 0 0 1-6 6c-3 0-4.500-1.500-6-4l-2-3.500a1.500 1.500 0 0 1 2.500-1.500L9 14',
    teach: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.800.600 1 1.300 1 2.100h5c0-.800.200-1.500 1-2.100A6 6 0 0 0 12 3z',
    carry: 'M12 3v11M8 7l4-4 4 4M5 14v4a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-4',
    war: 'M4 4l11 11M4 4v3l9 9M4 4h3l9 9M13 18l5-5M16 16l4 4M20 4l-6 6M20 4v3l-4 4M20 4h-3l-4 4M9 13l-2 2M6 13l5 5M8 16l-4 4', pact: 'M3 8l4-2 5 3 5-3 4 2v7l-3 1-5 4-4-3-3-1-3-1zM12 9l-3 3 2 2 3-2 4 4', colony: 'M5 21V4M5 4h9l-2 3 2 3H5M14 21h6M17 21v-6M14 18l3-3 3 3',
    maker: 'M12 5v14M5 12h14',
    cull: 'M5 5l14 14M19 5L5 19',
    island: 'M2 18c2 1.500 4 1.500 6 0s4-1.500 6 0 4 1.500 8 0M5 15c1-5 4-7 7-7s6 2 7 7',
    tornado: 'M4 5h16M6 9h12M8 13h8M10 17h5M12 21h1',
    quake: 'M2 13h4l2-6 4 12 3-9 2 3h5',
    plenty: 'M12 21V9M12 9c0-3-2-5-5-5 0 3 2 5 5 5zM12 13c0-3 2-5 5-5 0 3-2 5-5 5zM12 18c0-3-2-5-5-5 0 3 2 5 5 5z',
    bless: 'M12 20s-8-5-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15 12 20 12 20z',
    erase: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v5M14 11v5',
    bush: 'M12 21a5 5 0 1 0-4-8 5 5 0 1 0 8 0 5 5 0 0 1-4 8zM12 8c0-3 2-5 5-5 0 3-2 5-5 5z',
    plant: 'M12 21v-5M12 3l5 7h-3l4 6H6l4-6H7z',
    clear: 'M5 19L16 8M14 4l6 6M4 20l3-1-2-2zM15 9l-3-3',
    river: 'M8 3c5 4-4 6 0 10s1 5 0 8M15 3c5 4-4 6 0 10s1 5 0 8',
    spring: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z',
    rain: 'M7 14a4 4 0 0 1 0-8 5 5 0 0 1 9.500 0A4 4 0 0 1 17 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3',
    raise: 'M3 20c4 0 5-7 9-7s5 7 9 7M12 10V3M9 6l3-3 3 3',
    lower: 'M3 12c4 0 5 8 9 8s5-8 9-8M12 3v8M9 8l3 3 3-3',
    mountain: 'M2 20L9 6l4 7 2-3 7 10zM7 10l2 2 2-2',
    smooth: 'M3 9c3-4 6-4 9 0s6 4 9 0M3 16h18',
    rough: 'M3 17l3-7 3 5 3-9 3 8 3-5 3 8',
    flatten: 'M3 18h18M6 14h12M12 3v7M9 7l3 3 3-3',
    paint: 'M5 4h12v5H5zM17 6h3v6h-9v3M9.500 15h3v6h-3z',
    lightning: 'M13 2L5 13h6l-1 9 9-12h-6z',
    fire: 'M12 21a6.500 6.500 0 0 0 6.500-6.500C18.500 9 13 8 13 3c-4 2-7.500 7-7.500 11.500A6.500 6.500 0 0 0 12 21zM12 21a3 3 0 0 0 3-3c0-2-3-4-3-4s-3 2-3 4a3 3 0 0 0 3 3z',
    meteor: 'M9 11a5 5 0 1 0 .01 0M13 12l8-9M10 9l6-6M15 15l6-5M8 16h.01',
    Human: 'M12 8a4 4 0 1 0 .01 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', Elf: 'M4 21c1-5 4-9 9-12M6 16C3 9 9 3 20 3c1 10-5 17-14 13z', Dwarf: 'M5 4h12l3 3-3 3H5zM11 10v11', Orc: 'M5 9a7 6 0 0 1 14 0v4l-3 3H8l-3-3zM8 16v5l2-4M16 16v5l-2-4M9 11h.01M15 11h.01',
    worlds: 'M12 3a9 9 0 1 0 .01 0M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    pause: 'M9 5v14M15 5v14', slow: 'M4 6v12M10 6l9 6-9 6zM7 6v12', play: 'M8 5l10 7-10 7z', fast: 'M4 6l7 6-7 6zM13 6l7 6-7 6z', faster: 'M2 7l6 5-6 5zM9 7l6 5-6 5zM16 7l6 5-6 5z',
    plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', left: 'M4 12a8 8 0 1 1 3 6.200M4 6v6h6', right: 'M20 12a8 8 0 1 0-3 6.200M20 6v6h-6', down: 'M6 9l6 6 6-6',
    people: 'M9 4a3 3 0 1 0 .01 0M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 4v2',
    animals: 'M12 12c-3 0-5 3-5 5.500S9 20 12 20s5 0 5-2.500-2-5.500-5-5.500zM6 9.500v1M10 5.500v1.500M14 5.500v1.500M18 9.500v1',
    nature: 'M12 21v-6M12 3l5 7h-3l4 5H6l4-5H7z', land: 'M2 20L9 7l4 7 2-3 7 9z', build: 'M4 21V11l8-7 8 7v10zM10 21v-6h4v6', powers: 'M13 2L5 13h6l-1 9 9-12h-6z',
    street: 'M8 21L10 3M16 21L14 3M12 6v2M12 11v2M12 16v3', bridge: 'M2 9h20M4 9v9M20 9v9M4 16c3-6 13-6 16 0', move: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3', turn: 'M20 12a8 8 0 1 1-3-6.200M20 4v5h-5',
    anger: 'M12 3a9 9 0 1 0 .01 0M7 9l3.500 1.800M17 9l-3.500 1.800M8.500 16.500c1.800-2.200 5.200-2.200 7 0', joy: 'M12 3a9 9 0 1 0 .01 0M8.500 9.500v1M15.500 9.500v1M7.500 14c2 3.200 7 3.200 9 0',
    bomb: 'M12 2l1.800 5.200L18.500 4l-1.800 5.200 5.300.800-4.600 2.800 3.600 4.200-5.300-.600L15 21.500l-3-4.500-3.600 4.500-.200-5.300-5.200 1 3.200-4.400L2 10l5.300-.800L5.500 4l4.700 3.200z', boulder: 'M8.500 3.500l5-.500 4 3 .500 5-3 4-5 .500-4.500-3L5 7.500zM9 7l3 1.500 1 3M2 16l20 6M3 6l-1.500-1.500M4 11l-2-1', gust: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.500 2.500 0 1 1-2.500 2.500', float: 'M12 20V8M8 12l4-4 4 4M5 5h.01M19 5h.01M12 3h.01M6 18h.01M18 18h.01', cloudburst: 'M7 11a4 4 0 0 1 0-8 5 5 0 0 1 9.500 0A4 4 0 0 1 17 11zM9 13v2M15 13v2M3 18c2 1.500 4 1.500 6 0s4-1.500 6 0 4 1.500 6 0', wave: 'M2 18c4 0 5-3 6-7 1-5 6-7 9-5 2 1 2 4 0 4-3 0-4 2-3 4s4 4 8 4M2 21h20', vortex: 'M12 12m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 7a5 5 0 0 1 5 5c0 5-6 8-10 5M12 17a5 5 0 0 1-5-5c0-5 6-8 10-5', volcano: 'M2 20l6-10h8l6 10zM8 10l2 3 2-2 2 2 2-3M12 7V3M8 6L6 3M16 6l2-3',
    undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3', redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 0 0 0 10h3',
  };
  // brush: drag to use. radius: shows a ring. opts: which settings appear. thumb: a small 3D picture instead of an icon.
  const S = Sandbox, cloth = { Human: [0.35, 0.12, 0.08], Elf: [0.1, 0.24, 0.12], Dwarf: [0.12, 0.17, 0.34], Orc: [0.25, 0.14, 0.07] };
  const face = race => () => S.thumb([[(race === 'Orc' ? 'manBare|' : 'man|') + race, cloth[race], race === 'Orc' ? 2.2 : race === 'Elf' ? 0.3 : 0.2], ...{ Human: ['hairShort', 'beard'], Elf: ['hairLong', 'earsElf'], Dwarf: ['hairShort', 'beardLong', 'noseBig', 'helmet'], Orc: ['hairShort', 'orcFace', 'pads'] }[race].map(n => [n + '|' + race, cloth[race], race === 'Orc' ? 2.2 : race === 'Elf' ? 0.3 : 0.2])], 40, -0.5, race === 'Dwarf' ? 0.46 : 0.62);
  const shape = (...parts) => () => S.thumb(parts, 40, 0.7);
  const TOOLS = [
    { id: 'look', group: 'all', label: 'Look', hint: 'Tap a person, animal, ship or village. Drag to move.' },
    ...Object.keys(S.RACES).map(race => ({ id: 'race', race, group: 'people', label: S.RACES[race].plural, badge: race, thumb: face(race), opts: ['oHow', 'oMind', 'oFocus'], hint: `Tap land to place ${S.RACES[race].plural.toLowerCase()}. ${S.RACES[race].about}` })),
    { id: 'teach', group: 'people', label: 'Teach', radius: true, opts: ['oMind', 'oSize'], hint: 'Choose a way of thinking, then tap the people who should have it.' },
    { id: 'carry', group: 'people', label: 'Carry', hint: 'Tap a person or animal to lift it, then tap where to put it.' },
    { id: 'bless', group: 'people', label: 'Bless', radius: true, opts: ['oSize'], hint: 'Tap people to heal, feed and rest them.' },
    { id: 'colony', group: 'people', label: 'Colony', hint: 'Tap a village, then the place its settlers should go. With a harbour they can cross the sea.' },
    { id: 'maker', group: 'animals', label: 'New kind', hint: 'Design your own animal.' },
    { id: 'cull', group: 'animals', label: 'Remove', radius: true, opts: ['oSize'], hint: 'Tap to remove the animals inside the ring.' },
    { id: 'plant', group: 'nature', label: 'Trees', thumb: shape(['broad', [0.1, 0.2, 0.04]]), brush: true, radius: true, opts: ['oSize', 'oStrength', 'oTree'], hint: 'Drag to plant a forest.' },
    { id: 'bush', group: 'nature', label: 'Berries', thumb: shape(['bush', [0.07, 0.15, 0.04]], ['berries']), radius: true, opts: ['oSize'], hint: 'Tap to grow berry bushes. People eat them.' },
    { id: 'river', group: 'nature', label: 'River', brush: true, radius: true, opts: ['oSize'], hint: 'Drag from high land to the sea. River water is safe to drink.' },
    { id: 'spring', group: 'nature', label: 'Spring', hint: 'Tap land to add drinking water.' },
    { id: 'rain', group: 'nature', label: 'Rain', radius: true, opts: ['oSize'], hint: 'Tap to bring rain. It feeds plants and puts out fire.' },
    { id: 'plenty', group: 'nature', label: 'Harvest', radius: true, opts: ['oSize'], hint: 'Tap to ripen fields and bushes and fill village stores.' },
    { id: 'clear', group: 'nature', label: 'Clear', brush: true, radius: true, opts: ['oSize'], hint: 'Drag to remove trees and rivers.' },
    { id: 'raise', group: 'land', label: 'Raise', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Drag to raise land.' },
    { id: 'lower', group: 'land', label: 'Lower', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Drag to lower land. Go below the sea to make a lake.' },
    { id: 'island', group: 'land', label: 'Island', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Hold on the sea to lift an island out of it.' },
    { id: 'mountain', group: 'land', label: 'Mountain', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Hold or drag to push up rocky peaks.' },
    { id: 'smooth', group: 'land', label: 'Smooth', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Drag to soften the land.' },
    { id: 'flatten', group: 'land', label: 'Flatten', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Drag to level land to the height you started on.' },
    { id: 'rough', group: 'land', label: 'Roughen', brush: true, radius: true, opts: ['oSize', 'oStrength'], hint: 'Drag to add bumps.' },
    { id: 'paint', group: 'land', label: 'Paint', brush: true, radius: true, opts: ['oSize', 'oBiome'], hint: 'Drag to change the ground.' },
    { id: 'house', plan: true, group: 'build', label: 'House', thumb: shape(['house', [0.8, 0.77, 0.7]]), opts: ['oHome'], hint: 'Tap a place to try the house there. Then turn it, move it or build it.' },
    { id: 'farm', plan: true, group: 'build', label: 'Farm', thumb: shape(['farm']), hint: 'Tap a place to try the field there.' },
    { id: 'well', plan: true, group: 'build', label: 'Well', thumb: shape(['well']), hint: 'Tap a place to try the well there.' },
    { id: 'public', plan: true, group: 'build', label: 'Public', thumb: shape(['hallHuman', [0.35, 0.12, 0.08]]), opts: ['oPublic'], hint: 'Choose a public building, then tap a place to try it there.' },
    { id: 'harbour', plan: true, group: 'build', label: 'Harbour', thumb: shape(['harbourHuman', [0.35, 0.12, 0.08]]), hint: 'Tap the shore. Ships need a harbour, and villagers must know how to build ships.' },
    { id: 'street', group: 'build', label: 'Street', line: true, brush: true, hint: 'Drag to pave a street. People walk faster on it. Through a wall it makes a gate.' },
    { id: 'wall', group: 'build', label: 'Wall', line: true, brush: true, thumb: shape(['bastionHuman'], ['rampartHuman']), hint: 'Drag to build a wall. Gates come by themselves. Tap a wall to open or close a gate there.' },
    { id: 'bridge', group: 'build', label: 'Bridge', line: true, brush: true, hint: 'Drag over water from shore to shore. People can walk across.' },
    { id: 'move', group: 'build', label: 'Move', hint: 'Tap a building, then tap its new place.' },
    { id: 'erase', group: 'build', label: 'Remove', brush: true, radius: true, opts: ['oSize'], hint: 'Drag over buildings, streets, walls and bridges to remove them.' },
    { id: 'lightning', group: 'powers', label: 'Lightning', hint: 'Tap to strike. It splits trees and throws people back.' },
    { id: 'fire', group: 'powers', label: 'Fire', hint: 'Tap to start a fire. It climbs hills and runs before the west wind.' },
    { id: 'joy', group: 'powers', label: 'Happiness', radius: true, opts: ['oSize'], hint: 'Tap people. They become happy, make friends, and their village gets along with others.' },
    { id: 'anger', group: 'powers', label: 'Anger', radius: true, opts: ['oSize'], hint: 'Tap people. They become furious, fight each other, and quarrel with other villages.' },
    { id: 'bomb', group: 'powers', label: 'Explosion', hint: 'Tap to blow things up. The blast throws everything outwards.' },
    { id: 'boulder', group: 'powers', label: 'Boulder', hint: 'Tap a hillside. The boulder rolls down and crushes what is in its way.' },
    { id: 'gust', group: 'powers', label: 'Gust', radius: true, opts: ['oSize'], hint: 'Tap to blow people, animals and loose things away. It blows out fires.' },
    { id: 'float', group: 'powers', label: 'Float', radius: true, opts: ['oSize'], hint: 'Tap to take away weight for a while. Then everything falls.' },
    { id: 'cloudburst', group: 'powers', label: 'Flood', radius: true, opts: ['oSize'], hint: 'Tap high ground. The water runs downhill and carries things along.' },
    { id: 'wave', group: 'powers', label: 'Wave', hint: 'Tap a coast. A great wave rolls in from the sea.' },
    { id: 'tornado', group: 'powers', label: 'Tornado', hint: 'Tap to release a tornado. It lifts whatever it meets.' },
    { id: 'vortex', group: 'powers', label: 'Black hole', hint: 'Tap to open a black hole. It pulls everything in, then throws it out.' },
    { id: 'quake', group: 'powers', label: 'Quake', radius: true, opts: ['oSize'], hint: 'Tap to shake the ground. The shock runs outwards and buildings collapse.' },
    { id: 'volcano', group: 'powers', label: 'Volcano', hint: 'Tap to raise a volcano. Lava runs downhill and cools into new rock.' },
    { id: 'meteor', group: 'powers', label: 'Meteor', hint: 'Tap to drop a meteor. In the sea it makes a wave.' },
  ];
  S.TOOLS = TOOLS;
  S.fishTool = (kind, f) => ({ id: 'fish', kind, group: 'animals', label: kind, thumb: () => S.thumb([[f.shape, f.color]], 40, 1.35), opts: ['oHerd'], hint: `Tap ${f.home.includes('sea') ? (f.home.includes('river') ? 'the sea or a river' : f.big ? 'the deep sea' : 'the sea') : f.home.includes('river') ? 'a river or a lake' : 'a lake'} to add ${kind.toLowerCase()}.` });
  S.animalTool = (kind, s) => ({ id: 'animal', kind, group: 'animals', label: kind, thumb: () => S.thumb([[s.shape, s.color], ...(s.shape === 'Deer' ? [['antlers']] : [])], 40, 0.95), opts: ['oHerd'], hint: `Tap land to add ${kind.toLowerCase()}. ${s.eats === 'meat' ? 'Eats other animals.' : 'Eats plants.'}` });
  S.GROUPS = { people: 'People', animals: 'Animals', nature: 'Nature', land: 'Land', build: 'Build', powers: 'Powers' };
  Sandbox.icon = name => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', icon[name]); svg.append(path); return svg;
  };
  // A small picture of a village: its home, flag and square together.
  Sandbox.villageThumb = (race, size = 40) => S.thumb([[S.styleOf('house', race), [0.8, 0.77, 0.7]], [S.styleOf('banner', race), cloth[race]]], size, 0.6);
})();
