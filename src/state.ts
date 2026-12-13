// The player's saved progress, plus the rules for trading and fuel.
import {
  WORKSHOPS,
  NEED_BONUS,
  TOWN_NEEDS,
  PLANE,
  REPAIR_PRICE,
  BUY_MARKUP,
  FUEL_PRICE,
  GOODS,
  GoodId,
  HARBORS,
  HOLDS,
  AIRCRAFT,
  TANKS,
  PRICE_RECOVERY,
  PRICE_STEP,
  START_MONEY,
} from './data';

const SAVE_KEY = 'seaplane-trade-save-v2';

export interface GameState {
  money: number;
  fuel: number;
  cargo: Record<GoodId, number>;
  x: number;
  y: number;
  dockedAt: string | null;
  known: string[];
  prices: Record<string, Record<GoodId, number>>;
  tankLevel: number;
  holdLevel: number;
  aircraftLevel: number;
  revealed: [number, number][]; // points where the fog has been cleared
  condition: number; // plane condition 0-100; worn planes burn more fuel
  landmarks: string[]; // discovered landmark ids
  day: number; // in-game calendar; flying passes time
  rep: Record<string, number>; // reputation 0-100 per town
  contracts: import('./contracts').Contract[];
  offers: Record<string, { day: number; list: import('./contracts').Contract[] }>;
  growth: Record<string, { stage: number; delivered: number }>;
  growthNews?: string; // set when a town just grew, so the UI can celebrate
  storms: { x: number; y: number; r: number; dx: number; dy: number }[];
  workshops: Record<string, { stored: number; lastDay: number }>;
  activeQuest: string | null;
  doneQuests: string[];
}

export const fuelMax = (s: GameState) => TANKS[s.tankLevel].value;
export const cargoMax = (s: GameState) => HOLDS[s.holdLevel].value;
export const aircraft = (s: GameState) => AIRCRAFT[s.aircraftLevel];

function emptyCargo(): Record<GoodId, number> {
  return { fish: 0, copra: 0, pearls: 0, supplies: 0 };
}

export function newGame(): GameState {
  const start = HARBORS[0];
  const prices: GameState['prices'] = {};
  for (const h of HARBORS) prices[h.id] = { ...h.basePrices };
  return {
    money: START_MONEY,
    fuel: TANKS[0].value,
    cargo: emptyCargo(),
    x: start.x,
    y: start.y,
    dockedAt: start.id,
    known: HARBORS.filter((h) => h.startsKnown).map((h) => h.id),
    prices,
    tankLevel: 0,
    holdLevel: 0,
    aircraftLevel: 0,
    revealed: [],
    condition: 100,
    landmarks: [],
    day: 1,
    rep: {},
    contracts: [],
    offers: {},
    growth: {},
    storms: [],
    workshops: {},
    activeQuest: null,
    doneQuests: [],
  };
}

export function load(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { ...newGame(), ...(JSON.parse(raw) as Partial<GameState>) }; // fill in fields added since the save was made
  } catch {
    // corrupted save: start fresh
  }
  return newGame();
}

export function save(s: GameState) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
}

export function resetSave() {
  localStorage.removeItem(SAVE_KEY);
}

export function cargoCount(s: GameState) {
  return GOODS.reduce((n, g) => n + s.cargo[g.id], 0) + s.contracts.reduce((n, c) => n + c.units, 0);
}

export function townGrowth(s: GameState, harborId: string) {
  return s.growth[harborId] ?? { stage: 0, delivered: 0 };
}

/** The good this town needs right now and how many crates it takes to grow, or null if fully grown. */
export function townNeed(s: GameState, harborId: string) {
  const g = townGrowth(s, harborId);
  const need = TOWN_NEEDS[harborId]?.[g.stage];
  return need ? { good: need[0], target: need[1], delivered: g.delivered } : null;
}

export function sellPrice(s: GameState, harborId: string, good: GoodId) {
  const needed = townNeed(s, harborId)?.good === good ? NEED_BONUS : 1;
  return Math.max(1, Math.round(s.prices[harborId][good] * needed * (1 + (s.rep[harborId] ?? 0) / 1000)));
}

export function buyPrice(s: GameState, harborId: string, good: GoodId) {
  return Math.max(1, Math.round(s.prices[harborId][good] * BUY_MARKUP * (1 - (s.rep[harborId] ?? 0) / 1000)));
}

export function buy(s: GameState, harborId: string, good: GoodId): string | null {
  const cost = buyPrice(s, harborId, good);
  if (cargoCount(s) >= cargoMax(s)) return 'The hold is full.';
  if (s.money < cost) return 'Not enough money.';
  s.money -= cost;
  s.cargo[good] += 1;
  s.prices[harborId][good] *= 1 + PRICE_STEP; // buying up stock makes it pricier
  return null;
}

export function sell(s: GameState, harborId: string, good: GoodId): string | null {
  if (s.cargo[good] <= 0) return 'You have none to sell.';
  s.money += sellPrice(s, harborId, good);
  s.cargo[good] -= 1;
  const need = townNeed(s, harborId);
  if (need && need.good === good) {
    const g = townGrowth(s, harborId);
    g.delivered += 1;
    if (g.delivered >= need.target) {
      g.stage += 1;
      g.delivered = 0;
      s.rep[harborId] = Math.min(100, (s.rep[harborId] ?? 0) + 10);
      s.growthNews = harborId;
    }
    s.growth[harborId] = g;
  }
  s.prices[harborId][good] *= 1 - PRICE_STEP; // demand is being met, so the price drops
  return null;
}

export function refuelCost(s: GameState) {
  return Math.ceil((fuelMax(s) - s.fuel) * FUEL_PRICE);
}

export function refuel(s: GameState): string | null {
  const missing = fuelMax(s) - s.fuel;
  if (missing < 0.5) return 'The tank is already full.';
  const affordable = Math.min(missing, s.money / FUEL_PRICE);
  if (affordable < 1) return 'Not enough money for fuel.';
  s.fuel += affordable;
  s.money -= Math.ceil(affordable * FUEL_PRICE);
  if (s.money < 0) s.money = 0;
  return null;
}

/** Called on every landing: markets drift back towards their normal prices. */
export function recoverPrices(s: GameState) {
  for (const h of HARBORS) {
    for (const g of GOODS) {
      const p = s.prices[h.id][g.id];
      s.prices[h.id][g.id] = p + (h.basePrices[g.id] - p) * PRICE_RECOVERY;
    }
  }
}

/** Fuel to fly a distance. A worn plane burns up to 50% more. */
export function fuelNeeded(s: GameState, distance: number) {
  return distance * PLANE.fuelPerUnit * (1 + (100 - s.condition) / 200);
}

export function wear(s: GameState, distance: number) {
  s.condition = Math.max(0, s.condition - distance * PLANE.wearPerUnit);
}

export function repairCost(s: GameState) {
  return Math.ceil((100 - s.condition) * REPAIR_PRICE);
}

export function repair(s: GameState): string | null {
  const missing = 100 - s.condition;
  if (missing < 0.5) return 'The plane is in perfect shape.';
  const affordable = Math.min(missing, s.money / REPAIR_PRICE);
  if (affordable < 1) return 'Not enough money for repairs.';
  s.condition += affordable;
  s.money = Math.max(0, s.money - Math.ceil(affordable * REPAIR_PRICE));
  return null;
}

export type UpgradeKind = 'tank' | 'hold' | 'aircraft';

export function currentLevel(s: GameState, kind: UpgradeKind) {
  return kind === 'tank' ? s.tankLevel : kind === 'hold' ? s.holdLevel : s.aircraftLevel;
}

export function nextUpgrade(s: GameState, kind: UpgradeKind) {
  const list = kind === 'tank' ? TANKS : kind === 'hold' ? HOLDS : AIRCRAFT;
  const level = kind === 'tank' ? s.tankLevel : kind === 'hold' ? s.holdLevel : s.aircraftLevel;
  return list[level + 1] ?? null;
}

export function buyUpgrade(s: GameState, kind: UpgradeKind, harborLevels: number[]): string | null {
  const up = nextUpgrade(s, kind);
  if (!harborLevels.includes(currentLevel(s, kind) + 1)) return 'Not sold here.';
  if (!up) return 'Already the best available.';
  if (s.money < up.cost) return `You need $${up.cost}.`;
  s.money -= up.cost;
  if (kind === 'tank') s.tankLevel += 1;
  else if (kind === 'hold') s.holdLevel += 1;
  else {
    s.aircraftLevel += 1;
    s.condition = 100; // a new aircraft arrives in perfect shape
  }
  return null;
}

/** Bring a workshop's storage up to date with the calendar and return it, or null if you don't own one here. */
export function workshopAt(s: GameState, harborId: string) {
  const w = s.workshops[harborId];
  const def = WORKSHOPS[harborId];
  if (!w || !def) return null;
  const today = Math.floor(s.day);
  if (today > w.lastDay) {
    w.stored = Math.min(def.cap, w.stored + (today - w.lastDay) * def.perDay);
    w.lastDay = today;
  }
  return { ...def, state: w };
}

export function buyWorkshop(s: GameState, harborId: string): string | null {
  const def = WORKSHOPS[harborId];
  if (!def || s.workshops[harborId]) return 'Nothing for sale here.';
  if (s.money < def.cost) return `You need $${def.cost}.`;
  s.money -= def.cost;
  s.workshops[harborId] = { stored: 0, lastDay: Math.floor(s.day) };
  return null;
}

export function collectWorkshop(s: GameState, harborId: string): string | null {
  const w = workshopAt(s, harborId);
  if (!w || w.state.stored <= 0) return 'Nothing to collect yet.';
  const room = cargoMax(s) - cargoCount(s);
  if (room <= 0) return 'The hold is full.';
  const n = Math.min(room, w.state.stored);
  w.state.stored -= n;
  s.cargo[w.good] += n;
  return null;
}
