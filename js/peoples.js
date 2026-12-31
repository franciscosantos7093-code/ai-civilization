// The peoples of the world, how they think, and what their villages care about.
// Change a number here and behaviour changes: no other file has to know.
(() => {
  const S = Sandbox;
  // size: [width, height]. life: age when old age begins. The rest multiply how well they do something.
  S.RACES = {
    Human: { plural: 'Humans', about: 'Adaptable and quick to learn.', size: [1, 1], speed: 1, life: 65, power: 1, build: 1, chop: 1, learn: 1.25, mine: 1,
      minds: ['Planner', 'Builder', 'Caretaker', 'Explorer', 'Trader', 'Scholar', 'Dreamer'], focus: 'Balanced',
      villages: ['Oakford', 'Riverside', 'Greenmere', 'Sunvale', 'Ashby', 'Marlow', 'Fernwick', 'Brackley'],
      female: ['Ana', 'Bea', 'Clara', 'Dina', 'Eva', 'Iris', 'Lia', 'Mara', 'Nina', 'Rosa', 'Sara', 'Vera', 'Yara', 'Zita', 'Noor', 'Alda'],
      male: ['Abel', 'Bruno', 'Caio', 'Davi', 'Elias', 'Hugo', 'Ivo', 'Joel', 'Leo', 'Nuno', 'Otto', 'Rui', 'Tiago', 'Vasco', 'Yuri', 'Dario'] },
    Elf: { plural: 'Elves', about: 'Tall, light-footed and long-lived. They let forests grow.', size: [1, 1.13], speed: 1.25, life: 210, power: 0.95, build: 0.8, chop: 0.8, learn: 1.2, mine: 0.6,
      minds: ['Naturalist', 'Scholar', 'Dreamer', 'Naturalist', 'Explorer', 'Caretaker', 'Warrior'], focus: 'Nature',
      villages: ['Silverleaf', 'Moonglade', 'Starwater', 'Willowmere', 'Dawnwood', 'Fernlight'],
      female: ['Aelina', 'Sylwen', 'Miriel', 'Ilyana', 'Faelith', 'Nerisse', 'Elowen', 'Vaelia', 'Thessa', 'Lunara'], male: ['Aerion', 'Faelar', 'Ilmar', 'Theren', 'Caelis', 'Varyn', 'Oriel', 'Sylvar', 'Naeris', 'Elandor'] },
    Dwarf: { plural: 'Dwarves', about: 'Short, strong and stubborn. Fine builders and miners.', size: [1, 0.76], speed: 0.85, life: 120, power: 1.4, build: 1.6, chop: 1.2, learn: 0.9, mine: 2.2,
      minds: ['Builder', 'Trader', 'Warrior', 'Planner', 'Builder', 'Trader', 'Caretaker'], focus: 'Economy',
      villages: ['Ironhall', 'Deepforge', 'Stonebeard', 'Copperhold', 'Granite Gate', 'Emberdeep'],
      female: ['Brunna', 'Dagna', 'Hilda', 'Kettra', 'Magni', 'Orla', 'Thora', 'Runa', 'Gerda', 'Vigga'], male: ['Bofrin', 'Dolgar', 'Harbek', 'Korin', 'Morgrim', 'Rurik', 'Thordin', 'Ulfgar', 'Brokk', 'Storn'] },
    Orc: { plural: 'Orcs', about: 'Big, fierce and restless. They live short, hard lives.', size: [1, 1.05], speed: 1.08, life: 52, power: 1.7, build: 0.85, chop: 1.4, learn: 0.7, mine: 1.1,
      minds: ['Warrior', 'Explorer', 'Warrior', 'Planner', 'Builder', 'Caretaker', 'Warrior'], focus: 'Strength',
      villages: ['Skullrock', 'Redfang', 'Bonecamp', 'Ashmaw', 'Grimtusk', 'Warhollow'],
      female: ['Azka', 'Borga', 'Draga', 'Ghorza', 'Murza', 'Ragna', 'Shura', 'Urka', 'Varka', 'Yazga'], male: ['Brug', 'Drog', 'Garsh', 'Krull', 'Mogar', 'Rokk', 'Skarn', 'Thrak', 'Urzog', 'Zug'] },
  };

  // Ways of thinking: the same situation gets a different score in a different head.
  const base = { care: 1, stock: 1, build: 1, social: 1, explore: 0.4, trade: 0.5, mine: 0.4, train: 0.35, hunt: 0.6, study: 0.35, nature: 0.3, raid: 0.15, noise: 0.05 };
  const minds = {
    Planner:    { about: 'Thinks ahead and fills the village stores.', care: 1.25, stock: 1.7, build: 1.1, social: 0.8, explore: 0.3, noise: 0.03 },
    Builder:    { about: 'Wants to make things that last.', build: 1.9, social: 0.7, mine: 0.7 },
    Caretaker:  { about: 'Puts people first and makes friends easily.', stock: 1.3, build: 0.8, social: 1.9, explore: 0.3, raid: 0 },
    Explorer:   { about: 'Curious and restless. Wanders far.', care: 0.9, stock: 0.7, build: 0.7, explore: 2.2, hunt: 1, trade: 0.8, noise: 0.1 },
    Dreamer:    { about: 'Acts on impulse. Hard to predict.', care: 0.75, stock: 0.5, build: 0.6, social: 1.2, explore: 1.3, nature: 0.8, noise: 0.35 },
    Trader:     { about: 'Thinks in prices. Buys, sells and mines for gold.', stock: 1.2, trade: 2.4, mine: 1.9, social: 1.1, raid: 0.05 },
    Warrior:    { about: 'Respects strength. Trains, hunts and picks fights.', build: 0.7, stock: 0.8, train: 2.4, hunt: 2, raid: 1.6, social: 0.8 },
    Scholar:    { about: 'Wants to understand things and teaches others.', study: 2.6, build: 0.8, social: 1.1, raid: 0 },
    Naturalist: { about: 'Lives with the forest and plants more than is cut.', nature: 2.6, explore: 0.9, hunt: 0.2, build: 0.7, mine: 0.1, raid: 0 },
  };
  S.MINDS = {};
  for (const k in minds) S.MINDS[k] = { ...base, ...minds[k] };

  // A village's way of life multiplies the scores of everyone who lives there.
  S.FOCUS = {
    Balanced:  { about: 'A little of everything.' },
    Economy:   { about: 'Gold first: mining and trade.', trade: 2.2, mine: 2.2, stock: 1.2, raid: 0.2 },
    Strength:  { about: 'Training, hunting and raids on rivals.', train: 2.3, hunt: 1.7, raid: 2.6, study: 0.5 },
    Knowledge: { about: 'Study first: discoveries come faster.', study: 2.8, raid: 0.2 },
    Nature:    { about: 'Plants forests and rarely hunts.', nature: 2.8, hunt: 0.4, mine: 0.3, explore: 1.3, raid: 0.2 },
    Community: { about: 'Friendship, families and full stores.', social: 1.9, stock: 1.3, raid: 0 },
    Growth:    { about: 'More homes and farms, as fast as possible.', build: 1.9, stock: 1.4 },
  };
})();
