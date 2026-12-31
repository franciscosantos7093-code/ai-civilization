# AI Civilization: living world

## Run it
Unzip, keep the folders as they are, and double-click `index.html`. Nothing to install.
You need a browser with WebGL 2 (any recent Chrome, Edge, Firefox or Safari).

## Where each file belongs
- `index.html`     the screen: bars, menu, worlds screen and buttons
- `css/style.css`  colours and layout
- `js/math.js`     random terrain noise and camera maths
- `js/world.js`    the land: heights, erosion, rivers, biomes, trees, water
- `js/peoples.js`  peoples, ways of thinking and ways of life (easy to change!)
- `js/looks.js`    what can be changed about one person's body, and what it does to their life
- `js/sim.js`      daily life: needs, decisions, building, families, fire, rain
- `js/society.js`  trade, raids, study, relations, tornadoes and earthquakes
- `js/politics.js` what peoples think of each other, chiefs, agreements, wars, colonies, mixed families
- `js/climate.js`  warm and cold lands, seasons, clouds, rain, snow, dry spells, and how plants grow in them
- `js/minds.js`    character, skills, professions, feelings, dreams, life stories, illness
- `js/economy.js`  wages, prices, taxes, upkeep, feasts, governments, uprisings, famine
- `js/history.js`  great events and numbers over time
- `js/story.js`    the charts and story screen
- `js/progress.js` discoveries, ages, public buildings, and growing from camp to great city (easy to change!)
- `js/ships.js`    harbours, fishing, sea trade, settlers and armies at sea, storms, rescues
- `js/laws.js`     laws, theft and judges, borders and border treaties (laws are easy to add!)
- `js/physics.js`  gravity, flying debris, thrown people, rolling boulders, water, lava, and every power built on them
- `js/fort.js`     the fortress of each village: where it runs, who builds it, how it grows, sieges
- `js/builder.js`  checks for the Build tools, streets, walls, gates and bridges
- `js/animals.js`  the animals and how they behave
- `js/camera.js`   the camera
- `js/shaders.js`  programs for the graphics chip: physically based light, land, water, sky, grass
- `js/textures.js` paints every material when the app starts (grass, rock, sand, stone, tiles…)
- `js/plants.js`   trees and shrubs made of see-through sprays of leaves, boulders and ferns
- `js/film.js`     what happens after drawing: corner shade, bounced light, mist, glow, depth of field, film colours
- `js/meshes.js`   3D shapes: trees, plants, buildings
- `js/bodies.js`   3D shapes: people, their gear, homes and animals, and the button pictures
- `js/beasts.js`   3D shapes: animals with joints, hooves, paws and fur
- `js/human.js`    the body: proportions, muscles, bones, organs, clothes, and each people's build
- `js/villages.js` each people's flag, square, well, fields and emblem
- `js/cities.js`   stone and tall homes, and public buildings, in each people's style
- `js/yards.js`    what stands beside homes: barrels, firewood, washing, flower beds, one set per people
- `js/boats.js`    ships, harbours, walls, gates and bridges
- `js/anatomy.js`  the anatomy view
- `js/renderer.js` sends the world to the graphics chip and draws it
- `js/editor.js`   land brushes, undo and redo
- `js/tools.js`    the list of tools and their icons
- `js/store.js`    saves your worlds in the browser
- `js/main.js`     connects input to the rest

## How people decide
Each person scores every possible action from their needs, their way of thinking and their
village's way of life, then does the best one possible. This is "utility AI": no paid AI
service and no internet. To invent a new way of thinking, copy a line in `js/peoples.js`.

## How villages move forward
Each village works on one discovery at a time. It picks by what it needs most and by how its people
think, and goes faster when both fit. All discoveries and their costs are in `js/progress.js`.

## How the systems hang together
Weather changes the soil, soil changes harvests, harvests change stores and prices. Empty stores bring hunger,
hunger brings illness, bad moods, families moving away and, in the end, uprisings that change the government.
Each person scores what they could do now (utility AI); character, skills, feelings and a goal in life bend the scores.

Seasons last three days each, while people age one year every two days. That is on purpose: with one real scale
you would either never see a winter or never see children grow up.

## Powers
Powers only push: gravity, slopes, weight and speed decide what happens next. Buildings break into planks, stones and roof pieces. Water and lava are worked out on every point of the land and run downhill. Lava cools into new rock. People and animals that are thrown can be hurt when they land.

## Good to know
- Keyboard: Tab to the view, arrow keys to move, Enter uses the chosen tool on the dot in the middle, Escape closes things.
- Up to 1,000 people and 320 animals, each simulated individually.
- Worlds are kept in the browser on one device. Clearing browser data removes them.
- Undo covers land, trees, rivers, sea level, and everything made or removed with the Build tools. It does not bring back people or animals.
- Ships that are at sea when a world is saved start again from home, with their crew and goods safe.
- Graphics levels (Menu): Ultra, High, Medium, Fast. Automatic picks one and changes it if the picture gets slow.
- The graphics are approximations made for a browser. This is not Unreal Engine: no Nanite, no Lumen, no scanned models.

## Ships, laws and borders
Villages near the sea can discover ships and build a harbour. Ships then fish, trade, carry settlers to new islands and take armies across. Storms can sink them. The world shape "Many islands" makes the sea matter most.
Chiefs pass and end laws on their own, from what the village needs and who the chief is. Each law changes something real; its effect is written on the village card.
## Fortresses
Every village guards its land with a fortress that its people build piece by piece. It begins as a wooden palisade, becomes stone with masonry, and gets high walls with towers later. When the village needs room, a wider wall is built first and then the old one is taken down. Armies must break through before they can fight inside. Big villages add a castle.
Taking wood, food or gold on another village's land makes trouble. Neighbours can agree on their border.

## Not built yet
- Villages do not build bridges themselves; only you do.
- Ships do not fight each other at sea.
- Animals and people have no recorded movements from real life; their walking is calculated.

## Newer parts
- `js/brain.js`: how villages plan ten days ahead, share out work, learn, weigh wars, and unite. Also the Anger and Happiness powers.
- `js/fort.js`: plans the wall around all houses. The sea and cliffs close the line, and streams get bars instead of wall.
- `js/physics.js`: buildings are made of 18 pieces that break one by one.
- Working posts (sawmill, mine, smithy, training yard): shapes in `js/cities.js`, rules in `js/progress.js`.
- `js/lives.js`: the record of every life, living or dead: deeds, family, how events change a character, and the life story in words.
- `js/market.js`: private businesses, wages, general prices, the gap between rich and poor, and crises.
- `js/memory.js`: what people remember, with whom, where and how strongly. Memories fade at night, change friendships, places to avoid, and who becomes chief. People pass on what they know about others, and skills.
- `js/routine.js`: personal hours for sleep and work, steady trades (farmer, hunter, woodcutter, miner, merchant, scholar, builder, soldier, healer), and weddings and funerals with guests.

## How big worlds stay quick
Villages plan building plots once for everybody. Thinking is spread over time, and people far from the camera take three small steps as one. Every person is still simulated individually; nobody is replaced by a statistic.

- `js/will.js`: what a person wants today, in the coming days (projects that can succeed or fail) and in life; five views they hold; how they take the same news differently; rivals, reconciliation, partings; teaching children; moving away; what shows in a face.
- `js/culture.js`: the values of a village, its customs and stories, disputes over a crown, and towns that split.
- `js/goods.js`: ore, tools, hides and flax, cloth; prices that follow stock and use; what people buy for themselves; trades that people leave or join for the pay; trade routes and their roads.
- `js/towns.js`: quarters, who lives where, planned streets, elections, golden ages and decline, ruins that nature takes back.
- `js/nature.js`: grass, tired soil, smoke, young trees that grow up, herds that move on, packs that hunt together.
- `js/waters.js`, `js/fishes.js`: ten kinds of water animals, fishing from the shore and from boats, overfishing and recovery, the salmon run, bears at the river.

## Safety of your worlds

- A world is checked before it is opened. If it is damaged, the second copy (`<id>~old`, renewed at most every five minutes) is used. If that fails too, the world that was open stays open.
- A mistake in the simulation resets the one person it happened to. After 20 in a short time the world stops, and the damaged state is never saved.

## Browsers it was tested in
- Chrome, Firefox 153 and WebKitGTK 2.52 (Safari's engine on Linux), on a computer with software drawing, at computer and phone window sizes.
- Not tested: a real phone, or Safari itself on a Mac or iPhone.
- Saving when the page closes uses one closed order (`Store.leave`). Without it, WebKit kept the worlds locked and the next page opened empty.
