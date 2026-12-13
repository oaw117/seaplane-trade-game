// Static game data: the map, harbors, goods and upgrades. Tweak numbers here to rebalance.
// Map layout follows Matthew's sketch (1920x1920), scaled up by MAP_SCALE so oceans feel big.
// All names are invented placeholders, not real places.

export const MAP_SCALE = 2.5; // was 2; bumped 25% so crossings take longer
const S = (v: number) => v * MAP_SCALE;

export const WORLD_WIDTH = S(1920);
export const WORLD_HEIGHT = S(1920);

export type GoodId = 'fish' | 'crabs' | 'coconuts' | 'bananas' | 'pearls' | 'supplies' | 'rum';

export interface Good {
  id: GoodId;
  name: string;
}

export const GOODS: Good[] = [
  { id: 'fish', name: 'Fish' },
  { id: 'crabs', name: 'Crabs' },
  { id: 'coconuts', name: 'Coconuts' },
  { id: 'bananas', name: 'Bananas' },
  { id: 'pearls', name: 'Pearls' },
  { id: 'supplies', name: 'Supplies' },
  { id: 'rum', name: 'Rum' },
];

/** The big crescent island: an outer circle with an offset inner circle cut out of it. */
export const CRESCENT = {
  outer: { x: S(520), y: S(1370), r: S(442) },
  inner: { x: S(735), y: S(1322), r: S(372) },
};

/** Small islands from the sketch, as ellipses. Towns sit on some of them. */
export const ISLETS = [
  { x: S(300), y: S(85), w: S(80), h: S(85) }, // green town's island
  { x: S(944), y: S(122), w: S(22), h: S(44) },
  { x: S(1110), y: S(205), w: S(34), h: S(60) },
  { x: S(1436), y: S(433), w: S(42), h: S(32) },
  { x: S(1535), y: S(585), w: S(64), h: S(46) }, // yellow town's island
  { x: S(1523), y: S(886), w: S(76), h: S(34) },
  { x: S(1518), y: S(1006), w: S(56), h: S(36) },
  { x: S(1492), y: S(1110), w: S(40), h: S(25) },
  { x: S(1309), y: S(1303), w: S(54), h: S(26) }, // purple town's island
  { x: S(1250), y: S(1383), w: S(40), h: S(25) },
  { x: S(1066), y: S(1491), w: S(56), h: S(22) },
  { x: S(975), y: S(1553), w: S(52), h: S(20) },
];

/** Is this map point on land? (the crescent or any islet) */
export function isLand(x: number, y: number) {
  const o = CRESCENT.outer, i = CRESCENT.inner;
  if (Math.hypot(x - o.x, y - o.y) < o.r && Math.hypot(x - i.x, y - i.y) > i.r) return true;
  return ISLETS.some((e) => ((x - e.x) / (e.w / 2)) ** 2 + ((y - e.y) / (e.h / 2)) ** 2 < 1);
}

export interface HarborDef {
  id: string;
  name: string;
  blurb: string;
  x: number;
  y: number;
  color: number; // marker colour, matching the sketch
  startsKnown: boolean;
  /** Upgrade levels this town's hangar sells (empty: no hangar). Spread out so players hunt for them. */
  hangar: { tank?: number[]; hold?: number[]; aircraft?: number[] };
  hangarRumor?: string; // tavern gossip pointing to what other hangars sell
  basePrices: Record<GoodId, number>; // the town's normal price for each good
  produces: GoodId[]; // goods you can buy here; everything else can only be sold
  rumor?: string; // a hint about an undiscovered place
}

export const HARBORS: HarborDef[] = [
  {
    id: 'halcyon',
    name: 'Port Halcyon',
    blurb: 'The busiest port on Crescent Island, with a seaplane hangar and a crowded market.',
    x: S(310), // on land, on the inner shore
    y: S(1415),
    color: 0xe74c3c,
    startsKnown: true,
    hangar: { tank: [1, 2] },
    hangarRumor: 'If you want more cargo space or a bigger plane, the hangar in Coral Bay is the place.',
    basePrices: { fish: 13, crabs: 20, coconuts: 11, bananas: 13, pearls: 95, supplies: 11, rum: 15 },
    produces: ['supplies', 'rum'],
    rumor: 'A trader swears there are pearl divers on an atoll far to the northeast.',
  },
  {
    id: 'coral',
    name: 'Coral Bay',
    blurb: 'A fishing town at the tip of Crescent Island. Boats come in loaded every morning.',
    x: S(650), // on the southern arm of the crescent
    y: S(1720),
    color: 0x3498db,
    startsKnown: true,
    hangar: { hold: [1, 2, 3], aircraft: [1] },
    hangarRumor: 'Port Halcyon fits long-range fuel tanks. Nobody on the Crescent sells anything bigger.',
    basePrices: { fish: 6, crabs: 10, coconuts: 12, bananas: 14, pearls: 100, supplies: 22, rum: 32 },
    produces: ['fish', 'crabs'],
    rumor: 'Fishermen talk of a coconut island at the end of the reef chain to the east.',
  },
  {
    id: 'turtle',
    name: 'Turtle Cay',
    blurb: 'A sleepy coconut island where turtles nest on the beach. Coconuts and bananas are cheap here.',
    x: S(1325),
    y: S(1290),
    color: 0x9b59b6,
    startsKnown: false,
    hangar: {},
    hangarRumor: 'Pilots say the hangar out on Lantern Atoll can fit a tank big enough to cross any ocean.',
    basePrices: { fish: 12, crabs: 11, coconuts: 5, bananas: 5, pearls: 85, supplies: 30, rum: 36 },
    produces: ['coconuts', 'bananas', 'crabs'],
    rumor: 'The old pilots say someone lives on a lonely island in the far northwest. Nobody has the range to get there.',
  },
  {
    id: 'lantern',
    name: 'Lantern Atoll',
    blurb: 'A ring of reef around a lagoon, famous for its pearl divers and lantern-lit nights.',
    x: S(1545),
    y: S(578),
    color: 0xf1c40f,
    startsKnown: false,
    hangar: { tank: [3], aircraft: [2] },
    hangarRumor: 'With our transoceanic tank, even the lonely northwest island is in reach.',
    basePrices: { fish: 8, crabs: 22, coconuts: 12, bananas: 16, pearls: 50, supplies: 38, rum: 40 },
    produces: ['pearls', 'fish'],
    rumor: 'From here the lonely northwest island is a long way west over open sea.',
  },
  {
    id: 'farreef',
    name: 'Far Reef',
    blurb: 'A remote settlement at the edge of the charts. They pay a fortune for anything from outside.',
    x: S(325),
    y: S(115),
    color: 0x27ae60,
    startsKnown: false,
    hangar: {},
    basePrices: { fish: 22, crabs: 14, coconuts: 20, bananas: 22, pearls: 90, supplies: 60, rum: 65 },
    produces: ['pearls', 'crabs'],
  },
];

/** Towns hug the shoreline: slide each one along to sit just inside the beach nearest open water. */
for (const h of HARBORS) {
  let best = { a: 0, d: 9999 };
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    for (let dd = 0; dd < 600; dd += 4) {
      if (!isLand(h.x + Math.cos(a) * dd, h.y + Math.sin(a) * dd)) {
        if (dd < best.d) best = { a, d: dd };
        break;
      }
    }
  }
  const inland = 34;
  if (best.d > inland) {
    h.x = Math.round(h.x + Math.cos(best.a) * (best.d - inland));
    h.y = Math.round(h.y + Math.sin(best.a) * (best.d - inland));
  }
}


export const PLANE = {
  name: 'Old Gull',
  speed: 200, // world units per second
  fuelPerUnit: 1 / 27.5, // fuel burned per world unit flown (scaled with the map so the same tanks reach the same towns)
  wearPerUnit: 1 / 650, // condition lost per world unit flown (a gentle wear in normal flight)
};

export interface Upgrade {
  name: string;
  value: number;
  cost: number;
}

/** Aircraft you can own. value = cruising speed. Each has its own top-down map icon (see planeIcons.ts). */
/** slots: how many tank and hold upgrades the airframe can carry in total, so range and cargo compete. */
export const AIRCRAFT: (Upgrade & { id: string; blurb: string; slots: number; maxEngine: number; maxOptics: number })[] = [
  { id: 'gull', name: 'Old Gull', value: 200, cost: 0, slots: 2, maxEngine: 1, maxOptics: 1, blurb: 'A single-engine float plane. Slow, but she always comes home. Room for 2 upgrades.' },
  { id: 'pelican', name: 'Pelican', value: 260, cost: 1200, slots: 4, maxEngine: 2, maxOptics: 2, blurb: 'A twin-engine patrol flying boat with a proper hull. Much quicker over open water. Room for 4 upgrades.' },
  { id: 'clipper', name: 'Sky Clipper', value: 330, cost: 3500, slots: 5, maxEngine: 3, maxOptics: 3, blurb: 'A great four-engine flying boat, the queen of the ocean routes. Room for 5 upgrades.' },
];

/** Fuel tank sizes. Range = fuel / PLANE.fuelPerUnit (about 22 map units per unit of fuel). */
export const TANKS: Upgrade[] = [
  { name: 'Stock tank', value: 50, cost: 0 }, // ~1100 range: the two starting cities
  { name: 'Long-range tank', value: 75, cost: 250 }, // ~1650: Turtle Cay, then on to Lantern Atoll
  { name: 'Ferry tank', value: 100, cost: 800 }, // ~2200: direct long routes
  { name: 'Transoceanic tank', value: 135, cost: 2000 }, // ~2970: Far Reef
];

/** Engine work: a speed multiplier. Doesn't use upgrade slots, but each airframe has a ceiling. */
export const ENGINES: Upgrade[] = [
  { name: 'Stock engine', value: 1, cost: 0 },
  { name: 'Tuned engine', value: 1.1, cost: 300 },
  { name: 'Supercharger', value: 1.2, cost: 900 },
  { name: 'Racing propellers', value: 1.3, cost: 2000 },
];

/** Spotting gear: how far the fog clears around you. Also capped by airframe, not slots. */
export const OPTICS: Upgrade[] = [
  { name: 'Naked eye', value: 1, cost: 0 },
  { name: 'Binoculars', value: 1.2, cost: 150 },
  { name: "Spotter's seat", value: 1.4, cost: 500 },
  { name: 'Observation blister', value: 1.6, cost: 1200 },
];

/** Paint schemes for your plane: main colour, wing colour, trim. */
export const PAINTS: { id: string; name: string; body: number; wing: number; trim: number }[] = [
  { id: 'red', name: 'Harbor red', body: 0xc0392b, wing: 0xe74c3c, trim: 0x922b21 },
  { id: 'blue', name: 'Royal blue', body: 0x1f4e9c, wing: 0x2e86c1, trim: 0x15306b },
  { id: 'green', name: 'Racing green', body: 0x1e6b3a, wing: 0x27ae60, trim: 0x124526 },
  { id: 'yellow', name: 'Sunshine yellow', body: 0xd4a017, wing: 0xf4d03f, trim: 0x9a7209 },
  { id: 'silver', name: 'Polished silver', body: 0x95a5a6, wing: 0xbdc3c7, trim: 0x5d6d7e },
  { id: 'black', name: 'Black and gold', body: 0x1c2833, wing: 0xc9a227, trim: 0x0b0f14 },
];
export const PAINT_COST = 60;

export const HOLDS: Upgrade[] = [
  { name: 'Small hold', value: 4, cost: 0 },
  { name: 'Extra racks', value: 6, cost: 200 },
  { name: 'Cargo pod', value: 9, cost: 600 },
  { name: 'Freight hull', value: 12, cost: 1500 },
];

export const START_MONEY = 100;
export const FUEL_PRICE = 0.25; // dollars per unit of fuel
export const REPAIR_PRICE = 0.6; // dollars per point of condition
export const BUY_MARKUP = 1; // one price per good: you buy and sell at the same price (trading moves it)
export const PRICE_STEP = 0.07; // each crate traded moves the local price by 7%
export const PRICE_RECOVERY = 0.3; // on each landing, prices close 30% of the gap back to normal
export const REVEAL_RADIUS = 420; // fog clears this far around the plane
export const DISCOVER_RADIUS = 420; // fly this close to an unknown town to chart it
export const START_REVEAL_RADIUS = 380; // fog cleared around the starting cities
export const TOW_FEE = 60; // what a fishing boat charges to tow you home if you run dry at sea

/** Discoverable landmarks: they fill out the chart and are the reference points in quest hints. */
export type LandmarkKind = 'lighthouse' | 'volcano' | 'reef' | 'rocks' | 'region';

export interface LandmarkDef {
  id: string;
  name: string;
  kind: LandmarkKind;
  x: number;
  y: number;
  island?: { w: number; h: number }; // land drawn under it, if it stands on its own island
  hint?: string; // survey board clue for finding it
}

export const LANDMARKS: LandmarkDef[] = [
  { id: 'crescent', name: 'Crescent Island', kind: 'region', x: S(330), y: S(1080), hint: 'Fly over the middle of Crescent Island to chart it properly.' },
  { id: 'westlight', name: 'Western Light', kind: 'lighthouse', x: S(100), y: S(1370), hint: 'A lighthouse stands on the western coast of Crescent Island.' },
  { id: 'pointlight', name: 'Halcyon Point Light', kind: 'lighthouse', x: S(672), y: S(962), hint: 'A light marks the northern tip of Crescent Island.' },
  { id: 'reefchain', name: 'The Reef Chain', kind: 'region', x: S(1110), y: S(1440), hint: 'A string of small islands runs northeast from Coral Bay.' },
  { id: 'ghostreef', name: 'Ghost Reef', kind: 'reef', x: S(1300), y: S(1800), hint: 'Shallow water lies far south of the Reef Chain.' },
  { id: 'sharktooth', name: 'Shark Tooth Reef', kind: 'reef', x: S(1100), y: S(900), hint: 'A dangerous reef sits in open water northeast of Crescent Island.' },
  { id: 'smoking', name: 'Smoking Isle', kind: 'volcano', x: S(1700), y: S(1650), island: { w: S(110), h: S(80) }, hint: 'Sailors see smoke on the horizon southeast of Turtle Cay.' },
  { id: 'stepping', name: 'The Stepping Stones', kind: 'region', x: S(1640), y: S(1000), hint: 'Small islands lead north from Turtle Cay toward the pearl atoll.' },
  { id: 'lookout', name: 'Lookout Rock Light', kind: 'lighthouse', x: S(1436), y: S(433), hint: 'A lighthouse guards the water just northwest of Lantern Atoll.' },
  { id: 'ember', name: 'Mount Ember', kind: 'volcano', x: S(700), y: S(600), island: { w: S(150), h: S(120) }, hint: 'A volcano rises north of Crescent Island, halfway to the top of the chart.' },
  { id: 'northrocks', name: 'The North Rocks', kind: 'rocks', x: S(1030), y: S(260), hint: 'Two rocks break the surface along the northern edge of the chart.' },
];

export interface QuestDef {
  id: string;
  ship: string; // the missing vessel
  offeredAt: string; // harbor id where the notice is posted
  hints: string[]; // landmark, compass and heading clues only
  x: number; // where the ship actually is
  y: number;
  reward: number;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'marykay',
    ship: 'the fishing boat Marikit',
    offeredAt: 'halcyon',
    hints: ['Somewhere along the western coast of Crescent Island.', 'Her skipper liked to fish within sight of the Western Light, a little to the north of it.'],
    x: S(50),
    y: S(1240),
    reward: 80,
  },
  {
    id: 'albatross',
    ship: 'the schooner Albatross',
    offeredAt: 'coral',
    hints: ['Last seen leaving Coral Bay heading due east.', 'Fishermen saw wreckage drifting south of the Reef Chain, toward Ghost Reef.'],
    x: S(1175),
    y: S(1665),
    reward: 120,
  },
  {
    id: 'turtle',
    ship: 'the cargo ketch Dawn Hope',
    offeredAt: 'turtle',
    hints: ['Last seen sailing northwest from Turtle Cay.', 'Her captain meant to give Shark Tooth Reef a wide berth. Look just south of it.'],
    x: S(1075),
    y: S(1040),
    reward: 200,
  },
  {
    id: 'sparrow',
    ship: 'the mail plane Sea Sparrow',
    offeredAt: 'lantern',
    hints: ['Last seen heading due south from Lantern Atoll.', 'Search before you reach the Stepping Stones.'],
    x: S(1560),
    y: S(760),
    reward: 300,
  },
  {
    id: 'kestrel',
    ship: 'the flying boat Kestrel',
    offeredAt: 'lantern',
    hints: ['Last radio call: flying due west from the North Rocks, low on fuel.', 'The pilot reported the smoke of Mount Ember off the left wing, well short of the far northwest island.'],
    x: S(640),
    y: S(150),
    reward: 600,
  },
];

export const FIND_RADIUS = 220; // fly this close to a missing ship to spot it

export const TOWN_BOUNTY = 150; // survey office pays this for charting a new town
export const LANDMARK_BOUNTY = 40; // and this for a landmark

/** What each town needs to grow, one entry per growth stage: [good, crates needed]. */
export const TOWN_NEEDS: Record<string, [GoodId, number][]> = {
  halcyon: [['fish', 15], ['bananas', 20], ['pearls', 12]],
  coral: [['supplies', 15], ['bananas', 20], ['rum', 20]],
  turtle: [['supplies', 10], ['rum', 15], ['fish', 25]],
  lantern: [['supplies', 12], ['bananas', 20], ['rum', 25]],
  farreef: [['supplies', 10], ['rum', 15], ['bananas', 25]],
};
export const TOWN_SIZES = ['Village', 'Town', 'Busy port', 'Island capital'];
export const NEED_BONUS = 1.25; // a town pays this much more for what it needs

export const STORM_COUNT = 4;
export const STORM_SPEED_FACTOR = 0.55; // planes crawl through storms
export const STORM_WEAR_FACTOR = 4; // and take a beating
export const STORM_DRIFT = 300; // map units a storm drifts per day

/** Workshops you can buy. They produce goods every day into storage at that town. */
/** Production shares: own a slice of a town's local output and it trickles into storage for you.
 * Deliberately small, a top-up for your trading rather than a replacement for buying.
 * The Halcyon share is never sold: it is the reward for the harbor master's starter job. */
export const WORKSHOPS: Record<string, { name: string; good: GoodId; perDay: number; cost: number; cap: number; questOnly?: boolean }> = {
  halcyon: { name: 'Share in the rum distillery', good: 'rum', perDay: 0.5, cost: 0, cap: 4, questOnly: true },
  coral: { name: 'Share in a fishing boat', good: 'fish', perDay: 1, cost: 600, cap: 5 },
  turtle: { name: 'Share in the banana plantation', good: 'bananas', perDay: 1, cost: 700, cap: 5 },
  lantern: { name: 'Share in the pearl beds', good: 'pearls', perDay: 0.25, cost: 1800, cap: 2 },
  farreef: { name: 'Share in a crab boat', good: 'crabs', perDay: 1, cost: 1000, cap: 5 },
};

/** The harbor master's first job at the starting town. */
export const STARTER_QUEST = { town: 'halcyon', good: 'fish' as GoodId, count: 3, from: 'Coral Bay' };

/** Crew is switched off for now. Set this to true to bring the tavern crew back. */
export const CREW_ENABLED = false;

/** Crew you can hire at the tavern. Each costs a signing fee and a daily wage. */
export const CREW: Record<string, { name: string; role: string; perk: string; fee: number; wage: number }> = {
  mechanic: { name: 'Rosa', role: 'Mechanic', perk: 'Halves wear on the plane.', fee: 250, wage: 6 },
  navigator: { name: 'Teo', role: 'Navigator', perk: 'Clears the fog much further around you.', fee: 300, wage: 7 },
  quartermaster: { name: 'Big Ned', role: 'Quartermaster', perk: 'Packs the hold tighter: +2 crates.', fee: 350, wage: 8 },
};

/** Hired pilots fly your old aircraft on a fixed trade route and send home the profit. */
export const PILOT_FEE = 500;
export const PILOT_WAGE = 20; // per day
export const PILOT_CRATES = 3; // per round trip
export const MAX_PILOTS = 3;

/** Cargo ships: slow but carry a lot. Bought at a shipyard and run on a fixed route. */
export const SHIP = { name: 'coastal steamer', cost: 1500, wage: 20, crates: 20, daysPerRoundTrip: 4, maxShips: 3 };
export const SHIPYARDS = ['halcyon', 'coral'];

export const PLUME_LENGTH = 900; // how far volcanic ash streams downwind
export const ASH_WEAR_FACTOR = 8; // ash wrecks engines fast

export const WIND_STRENGTH = 0.3; // tailwinds speed you up (and save fuel) by up to 30%, headwinds slow you
