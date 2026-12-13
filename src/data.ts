// Static game data: the map, harbors, goods and upgrades. Tweak numbers here to rebalance.
// Map layout follows Matthew's sketch (1920x1920), scaled up by MAP_SCALE so oceans feel big.
// All names are invented placeholders, not real places.

export const MAP_SCALE = 2;
const S = (v: number) => v * MAP_SCALE;

export const WORLD_WIDTH = S(1920);
export const WORLD_HEIGHT = S(1920);

export type GoodId = 'fish' | 'copra' | 'pearls' | 'supplies';

export interface Good {
  id: GoodId;
  name: string;
}

export const GOODS: Good[] = [
  { id: 'fish', name: 'Fish' },
  { id: 'copra', name: 'Copra' },
  { id: 'pearls', name: 'Pearls' },
  { id: 'supplies', name: 'Supplies' },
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

export interface HarborDef {
  id: string;
  name: string;
  blurb: string;
  x: number;
  y: number;
  color: number; // marker colour, matching the sketch
  startsKnown: boolean;
  hangar: boolean; // can buy plane upgrades here
  basePrices: Record<GoodId, number>;
  rumor?: string; // a hint about an undiscovered place
}

export const HARBORS: HarborDef[] = [
  {
    id: 'halcyon',
    name: 'Port Halcyon',
    blurb: 'The busiest port on Crescent Island, with a seaplane hangar and a crowded market.',
    x: S(380),
    y: S(1415),
    color: 0xe74c3c,
    startsKnown: true,
    hangar: true,
    basePrices: { fish: 11, copra: 14, pearls: 85, supplies: 14 },
    rumor: 'A trader swears there are pearl divers on an atoll far to the northeast.',
  },
  {
    id: 'coral',
    name: 'Coral Bay',
    blurb: 'A fishing town at the tip of Crescent Island. Boats come in loaded every morning.',
    x: S(812),
    y: S(1640),
    color: 0x3498db,
    startsKnown: true,
    hangar: true,
    basePrices: { fish: 6, copra: 16, pearls: 95, supplies: 24 },
    rumor: 'Fishermen talk of a coconut island at the end of the reef chain to the east.',
  },
  {
    id: 'turtle',
    name: 'Turtle Cay',
    blurb: 'A sleepy coconut island where turtles nest on the beach. Copra is cheap here.',
    x: S(1325),
    y: S(1290),
    color: 0x9b59b6,
    startsKnown: false,
    hangar: false,
    basePrices: { fish: 9, copra: 7, pearls: 75, supplies: 34 },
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
    hangar: false,
    basePrices: { fish: 14, copra: 12, pearls: 45, supplies: 42 },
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
    hangar: false,
    basePrices: { fish: 22, copra: 24, pearls: 140, supplies: 65 },
  },
];

export const PLANE = {
  name: 'Old Gull',
  speed: 200, // world units per second
  fuelPerUnit: 1 / 22, // fuel burned per world unit flown
};

export interface Upgrade {
  name: string;
  value: number;
  cost: number;
}

/** Fuel tank sizes. Range = fuel / PLANE.fuelPerUnit (about 22 map units per unit of fuel). */
export const TANKS: Upgrade[] = [
  { name: 'Stock tank', value: 50, cost: 0 }, // ~1100 range: the two starting cities
  { name: 'Long-range tank', value: 75, cost: 250 }, // ~1650: Turtle Cay, then on to Lantern Atoll
  { name: 'Ferry tank', value: 100, cost: 800 }, // ~2200: direct long routes
  { name: 'Transoceanic tank', value: 135, cost: 2000 }, // ~2970: Far Reef
];

export const HOLDS: Upgrade[] = [
  { name: 'Small hold', value: 4, cost: 0 },
  { name: 'Extra racks', value: 6, cost: 200 },
  { name: 'Cargo pod', value: 9, cost: 600 },
  { name: 'Freight hull', value: 12, cost: 1500 },
];

export const START_MONEY = 100;
export const FUEL_PRICE = 0.25; // dollars per unit of fuel
export const BUY_MARKUP = 1.15; // harbors sell to you for more than they buy
export const PRICE_STEP = 0.07; // each crate traded moves the local price by 7%
export const PRICE_RECOVERY = 0.3; // on each landing, prices close 30% of the gap back to normal
export const REVEAL_RADIUS = 420; // fog clears this far around the plane
export const DISCOVER_RADIUS = 420; // fly this close to an unknown town to chart it
export const START_REVEAL_RADIUS = 380; // fog cleared around the starting cities
export const TOW_FEE = 60; // what a fishing boat charges to tow you home if you run dry at sea
