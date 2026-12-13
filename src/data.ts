// Static game data: the map, harbors and goods. Tweak numbers here to rebalance.

export const WORLD_WIDTH = 2000;
export const WORLD_HEIGHT = 1400;

export type GoodId = 'fish' | 'wine' | 'parts' | 'citrus';

export interface Good {
  id: GoodId;
  name: string;
  color: number; // placeholder crate colour
}

export const GOODS: Good[] = [
  { id: 'fish', name: 'Fish', color: 0x7fb3d5 },
  { id: 'wine', name: 'Wine', color: 0x8e44ad },
  { id: 'parts', name: 'Spare parts', color: 0x95a5a6 },
  { id: 'citrus', name: 'Citrus', color: 0xf39c12 },
];

export interface HarborDef {
  id: string;
  name: string;
  blurb: string;
  x: number;
  y: number;
  startsKnown: boolean;
  basePrices: Record<GoodId, number>;
  rumor?: string; // a hint about an undiscovered place
}

export const HARBORS: HarborDef[] = [
  {
    id: 'alma',
    name: 'Port Alma',
    blurb: 'A busy port city with a seaplane ramp and a crowded fish market.',
    x: 420,
    y: 950,
    startsKnown: true,
    basePrices: { fish: 12, wine: 30, parts: 20, citrus: 18 },
    rumor: 'Dock workers say a rich seaside resort lies far to the southeast.',
  },
  {
    id: 'verde',
    name: 'Isola Verde',
    blurb: 'A green farming island covered in vineyards and lemon groves.',
    x: 900,
    y: 560,
    startsKnown: true,
    basePrices: { fish: 14, wine: 18, parts: 34, citrus: 10 },
    rumor: 'A fisherman mentions a lonely lighthouse out to the northeast.',
  },
  {
    id: 'faro',
    name: 'Capo Faro',
    blurb: 'A remote lighthouse rock. The keeper pays well for anything from the mainland.',
    x: 1560,
    y: 260,
    startsKnown: false,
    basePrices: { fish: 8, wine: 45, parts: 40, citrus: 26 },
  },
  {
    id: 'rosa',
    name: 'Santa Rosa',
    blurb: 'A glamorous resort town where hotel kitchens always want fresh fish.',
    x: 1650,
    y: 1120,
    startsKnown: false,
    basePrices: { fish: 26, wine: 40, parts: 28, citrus: 22 },
  },
];

export const PLANE = {
  name: 'Old Gull (small seaplane)',
  speed: 160, // world units per second
  fuelMax: 100,
  fuelPerUnit: 1 / 22, // fuel burned per world unit flown
  cargoMax: 4,
};

export const START_MONEY = 100;
export const FUEL_PRICE = 1; // money per unit of fuel
export const BUY_MARKUP = 1.15; // harbors sell to you for more than they buy
export const PRICE_STEP = 0.07; // each crate traded moves the local price by 7%
export const PRICE_RECOVERY = 0.3; // on each landing, prices close 30% of the gap back to normal
export const DISCOVER_RADIUS = 260; // fly this close to an unknown harbor to find it
