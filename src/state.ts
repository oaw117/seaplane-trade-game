// The player's saved progress, plus the rules for trading and fuel.
import {
  SHIP,
  CREW,
  PILOT_CRATES,
  PILOT_FEE,
  PILOT_WAGE,
  MAX_PILOTS,
  WORKSHOPS,
  MAP_SCALE,
  MAP_PAD,
  CREW_ENABLED,
  ENGINES,
  OPTICS,
  PAINTS,
  PAINT_COST,
  STARTER_QUEST,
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

const SAVE_KEY = 'seaplane-trade-save-v3';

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
  storms: { x: number; y: number; r: number; dx: number; dy: number; age?: number; life?: number }[];
  workshops: Record<string, { stored: number; lastDay: number }>;
  crew: string[];
  pilots: { from: string; to: string; good: GoodId; earned: number }[];
  lastSettledDay: number;
  ships: { from: string; to: string; good: GoodId; earned: number; startDay: number; name: string }[];
  paid: Record<string, number>; // total paid for the goods now in the hold, per good
  seen: Record<string, Record<string, { p: number; day: number; rumor: boolean }>>; // last prices you know per town
  rumBoost?: string; // "harborId:day" when you bought the tavern a round
  activeQuest: string | null;
  doneQuests: string[];
  chains: Record<string, number>; // quest chain progress: step index, or steps.length when finished
  unlockedPaints: string[]; // unique paint jobs won from quest chains
  specials: string[]; // one-of-a-kind upgrades won from quest chains
  leads: { id: string; x: number; y: number; real: boolean; kind: 'crate' | 'landmark'; ref?: string; day: number; from: string }[]; // rumored marks on the chart
  foundDay: Record<string, number>; // when each missing ship was found; the wreck drifts off a few days later
  starterDone: boolean;
  mapScale: number;
  mapPad: number;
  engineLevel: number;
  opticsLevel: number;
  paint: string;
  stormIntel: { x: number; y: number; r: number; day: number; rumor: boolean }[];
  plumeIntel: Record<string, { a: number; day: number; rumor: boolean }>;
}

export const fuelMax = (s: GameState) => TANKS[s.tankLevel].value;
export const cargoMax = (s: GameState) => HOLDS[s.holdLevel].value + (s.crew?.includes('quartermaster') ? 2 : 0);
export const aircraft = (s: GameState) => AIRCRAFT[s.aircraftLevel];

/** Cruising speed after engine work (capped by what the airframe can take). */
export function planeSpeed(s: GameState) {
  return aircraft(s).value * ENGINES[Math.min(s.engineLevel, aircraft(s).maxEngine)].value * (s.specials?.includes('raceprop') ? 1.1 : 1);
}

/** Multiplier on how far you see through the fog. */
export function sightBonus(s: GameState) {
  return OPTICS[Math.min(s.opticsLevel, aircraft(s).maxOptics)].value;
}

export function paintOf(s: GameState) {
  return PAINTS.find((p) => p.id === s.paint) ?? PAINTS[0];
}

/** Engine or optics upgrade: no slot needed, but each airframe has a ceiling. */
export function buyGear(s: GameState, kind: 'engine' | 'optics'): string | null {
  const list = kind === 'engine' ? ENGINES : OPTICS;
  const level = kind === 'engine' ? s.engineLevel : s.opticsLevel;
  const cap = kind === 'engine' ? aircraft(s).maxEngine : aircraft(s).maxOptics;
  if (level >= cap) return `The ${aircraft(s).name} can't take anything better. A bigger aircraft can.`;
  const next = list[level + 1];
  if (s.money < next.cost) return `You need $${next.cost}.`;
  s.money -= next.cost;
  if (kind === 'engine') s.engineLevel += 1;
  else s.opticsLevel += 1;
  return null;
}

export function buyPaint(s: GameState, id: string): string | null {
  if (s.paint === id) return 'She already wears those colours.';
  const def = PAINTS.find((p) => p.id === id);
  if (def?.unique && !s.unlockedPaints.includes(id)) return 'That paint job has to be earned.';
  if (s.money < PAINT_COST) return `You need $${PAINT_COST}.`;
  s.money -= PAINT_COST;
  s.paint = id;
  return null;
}

function emptyCargo(): Record<GoodId, number> {
  return Object.fromEntries(GOODS.map((g) => [g.id, 0])) as Record<GoodId, number>;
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
    crew: [],
    pilots: [],
    lastSettledDay: 1,
    ships: [],
    paid: {},
    seen: {},
    activeQuest: null,
    doneQuests: [],
    chains: {},
    unlockedPaints: [],
    specials: [],
    leads: [],
    foundDay: {},
    starterDone: false,
    mapScale: MAP_SCALE,
    mapPad: MAP_PAD,
    engineLevel: 0,
    opticsLevel: 0,
    paint: 'red',
    stormIntel: [],
    plumeIntel: {},
  };
}

export function load(): GameState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s: GameState = { ...newGame(), ...(JSON.parse(raw) as Partial<GameState>) }; // fill in fields added since the save was made
      if (!CREW_ENABLED) s.crew = []; // crew is switched off for now
      const parsed = JSON.parse(raw) as Partial<GameState>;
      const old = parsed.mapScale ?? 2;
      const oldPad = parsed.mapPad ?? 0;
      if (old !== MAP_SCALE || oldPad !== MAP_PAD) {
        const k = MAP_SCALE / old;
        const f = (v: number) => (v - oldPad) * k + MAP_PAD;
        s.x = f(s.x);
        s.y = f(s.y);
        s.revealed = s.revealed.map(([x, y]) => [Math.round(f(x)), Math.round(f(y))] as [number, number]);
        s.storms = s.storms.map((st) => ({ ...st, x: f(st.x), y: f(st.y) }));
        s.stormIntel = s.stormIntel.map((m) => ({ ...m, x: f(m.x), y: f(m.y) }));
        s.mapScale = MAP_SCALE;
        s.mapPad = MAP_PAD;
      }
      return s;
    }
  } catch {
    // corrupted save: start fresh
  }
  return newGame();
}

let wiped = false;

export function save(s: GameState) {
  if (wiped) return; // the save was just deleted: don't write it back
  localStorage.setItem(SAVE_KEY, JSON.stringify(s));
}

export function resetSave() {
  localStorage.removeItem(SAVE_KEY);
}

/** Delete the save for good, before a page reload. */
export function wipeSave() {
  wiped = true;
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
  if (!HARBORS.find((h) => h.id === harborId)!.produces.includes(good)) return 'Nobody sells that here.';
  if (cargoCount(s) >= cargoMax(s)) return 'The hold is full.';
  if (s.money < cost) return 'Not enough money.';
  s.money -= cost;
  s.cargo[good] += 1;
  s.paid[good] = (s.paid[good] ?? 0) + cost;
  s.prices[harborId][good] *= 1 + PRICE_STEP; // buying up stock makes it pricier
  return null;
}

export function sell(s: GameState, harborId: string, good: GoodId): string | null {
  if (s.cargo[good] <= 0) return 'You have none to sell.';
  if (HARBORS.find((h) => h.id === harborId)!.produces.includes(good)) return 'They make that here, so nobody will buy it.';
  s.money += sellPrice(s, harborId, good);
  s.paid[good] = Math.max(0, (s.paid[good] ?? 0) - avgPaid(s, good));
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

/** Towns that know you give a discount on fuel and repairs: up to 30% off for a trusted friend. */
export function serviceDiscount(s: GameState) {
  const r = s.dockedAt ? s.rep[s.dockedAt] ?? 0 : 0;
  return Math.min(0.3, Math.max(0, r) * 0.003);
}

export function fuelPrice(s: GameState) {
  return FUEL_PRICE * (1 - serviceDiscount(s));
}

export function repairPrice(s: GameState) {
  return REPAIR_PRICE * (1 - serviceDiscount(s));
}

export function refuelCost(s: GameState) {
  return Math.ceil((fuelMax(s) - s.fuel) * fuelPrice(s));
}

export function refuel(s: GameState): string | null {
  const missing = fuelMax(s) - s.fuel;
  if (missing < 0.5) return 'The tank is already full.';
  const affordable = Math.min(missing, s.money / fuelPrice(s));
  if (affordable < 1) return 'Not enough money for fuel.';
  s.fuel += affordable;
  s.money -= Math.ceil(affordable * fuelPrice(s));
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

/** Fuel to fly a distance. A worn plane burns up to 20% more. */
export function fuelNeeded(s: GameState, distance: number) {
  return distance * PLANE.fuelPerUnit * (1 + (100 - s.condition) / 500);
}

export function wear(s: GameState, distance: number) {
  const mechanic = s.crew.includes('mechanic') ? 0.5 : 1;
  s.condition = Math.max(0, s.condition - distance * PLANE.wearPerUnit * mechanic);
}

export function repairCost(s: GameState) {
  return Math.ceil((100 - s.condition) * repairPrice(s));
}

export function repair(s: GameState): string | null {
  const missing = 100 - s.condition;
  if (missing < 0.5) return 'The plane is in perfect shape.';
  const affordable = Math.min(missing, s.money / repairPrice(s));
  if (affordable < 1) return 'Not enough money for repairs.';
  s.condition += affordable;
  s.money = Math.max(0, s.money - Math.ceil(affordable * repairPrice(s)));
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

/** Upgrade slots used and available on the current airframe. */
export function slotsUsed(s: GameState) {
  return s.tankLevel + s.holdLevel;
}

export function slotsFree(s: GameState) {
  return aircraft(s).slots - slotsUsed(s);
}

/** Pull out the top tank or hold upgrade for half its price back, freeing a slot. */
export function removeUpgrade(s: GameState, kind: 'tank' | 'hold'): string | null {
  const level = kind === 'tank' ? s.tankLevel : s.holdLevel;
  if (level <= 0) return 'Nothing to take out.';
  const list = kind === 'tank' ? TANKS : HOLDS;
  if (kind === 'hold' && cargoCount(s) > list[level - 1].value + (s.crew.includes('quartermaster') ? 2 : 0)) return 'Unload some cargo first.';
  s.money += Math.floor(list[level].cost / 2);
  if (kind === 'tank') {
    s.tankLevel -= 1;
    s.fuel = Math.min(s.fuel, fuelMax(s));
  } else s.holdLevel -= 1;
  return null;
}

export function buyUpgrade(s: GameState, kind: UpgradeKind, harborLevels: number[]): string | null {
  const up = nextUpgrade(s, kind);
  if (kind !== 'aircraft' && slotsFree(s) <= 0) return `The ${aircraft(s).name} has no room left. Take something out first.`;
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
  if (!def || def.questOnly || s.workshops[harborId]) return 'Nothing for sale here.';
  if (s.money < def.cost) return `You need $${def.cost}.`;
  s.money -= def.cost;
  s.workshops[harborId] = { stored: 0, lastDay: Math.floor(s.day) };
  return null;
}

/** Hand in the starter job's crates and receive the town's production share. */
export function completeStarter(s: GameState): string | null {
  const q = STARTER_QUEST;
  if (s.starterDone) return 'Already done.';
  if (s.dockedAt !== q.town) return 'Bring them to the harbor master.';
  if (s.cargo[q.good] < q.count) return `You need ${q.count} crates of ${q.good}.`;
  s.cargo[q.good] -= q.count;
  s.starterDone = true;
  s.workshops[q.town] = { stored: 1, lastDay: Math.floor(s.day) };
  return null;
}

export function collectWorkshop(s: GameState, harborId: string): string | null {
  const w = workshopAt(s, harborId);
  if (!w || w.state.stored <= 0) return 'Nothing to collect yet.';
  const room = cargoMax(s) - cargoCount(s);
  if (room <= 0) return 'The hold is full.';
  const n = Math.min(room, Math.floor(w.state.stored));
  if (n <= 0) return 'Nothing to collect yet.';
  w.state.stored -= n;
  s.cargo[w.good] += n;
  return null;
}

export function hireCrew(s: GameState, id: string): string | null {
  const c = CREW[id];
  if (s.crew.includes(id)) return 'Already on your crew.';
  if (s.money < c.fee) return `You need $${c.fee}.`;
  s.money -= c.fee;
  s.crew.push(id);
  return null;
}

export function dismissCrew(s: GameState, id: string) {
  s.crew = s.crew.filter((x) => x !== id);
}

export function hirePilot(s: GameState, from: string, to: string, good: GoodId): string | null {
  if (s.pilots.length >= MAX_PILOTS) return 'You cannot manage more pilots.';
  if (s.money < PILOT_FEE) return `You need $${PILOT_FEE}.`;
  s.money -= PILOT_FEE;
  s.pilots.push({ from, to, good, earned: 0 });
  return null;
}

export const dailyWages = (s: GameState) =>
  s.crew.reduce((n, id) => n + CREW[id].wage, 0) + s.pilots.length * PILOT_WAGE + s.ships.length * SHIP.wage;

const SHIP_NAMES = ['Mary Lou', 'Southern Cross', 'Lucky Star', 'Coral Queen', 'Trade Wind', 'Old Faithful'];

export function buyShip(s: GameState, from: string, to: string, good: GoodId): string | null {
  if (s.ships.length >= SHIP.maxShips) return 'Your fleet is as big as you can manage.';
  if (s.money < SHIP.cost) return `You need $${SHIP.cost}.`;
  s.money -= SHIP.cost;
  const name = SHIP_NAMES[s.ships.length % SHIP_NAMES.length];
  s.ships.push({ from, to, good, earned: 0, startDay: s.day, name });
  return null;
}

/** Where a ship is right now (0 = at its home port, 1 = at the far end). */
export function shipProgress(s: GameState, ship: GameState['ships'][number]) {
  const t = (((s.day - ship.startDay) % SHIP.daysPerRoundTrip) + SHIP.daysPerRoundTrip) % SHIP.daysPerRoundTrip;
  const half = SHIP.daysPerRoundTrip / 2;
  return t < half ? t / half : 2 - t / half;
}

/** Settle wages and pilot profits for the days that have passed. Returns a summary or null. */
export function settleDays(s: GameState): string | null {
  const today = Math.floor(s.day);
  const days = today - s.lastSettledDay;
  if (days <= 0) return null;
  s.lastSettledDay = today;
  let income = 0;
  for (const p of s.pilots) {
    // a round trip takes a hired pilot about three days
    const profit = ((s.prices[p.to][p.good] - s.prices[p.from][p.good] * BUY_MARKUP) * PILOT_CRATES * days) / 3;
    p.earned += Math.round(profit);
    income += profit;
  }
  for (const sh of s.ships) {
    const profit = ((s.prices[sh.to][sh.good] - s.prices[sh.from][sh.good] * BUY_MARKUP) * SHIP.crates * days) / SHIP.daysPerRoundTrip;
    sh.earned += Math.round(profit);
    income += profit;
  }
  const wages = dailyWages(s) * days;
  s.money += income - wages;
  if (s.money < 0) {
    s.money = 0;
    s.crew = [];
    s.pilots = [];
    s.ships = [];
    return 'You could not pay wages. Your crew, pilots and ship crews have left.';
  }
  if (wages === 0 && income === 0) return null;
  return `${days} day${days > 1 ? 's' : ''} passed: your pilots and ships earned $${Math.round(income)}, wages cost $${wages}.`;
}

/** Average price paid per crate of a good in the hold (free goods count as $0). */
export function avgPaid(s: GameState, good: GoodId) {
  return s.cargo[good] > 0 ? (s.paid[good] ?? 0) / s.cargo[good] : 0;
}

/** Remember a town's prices, from a visit (exact) or a rumor. */
export function notePrice(s: GameState, harborId: string, good: GoodId, rumor: boolean, price?: number) {
  s.seen[harborId] = s.seen[harborId] ?? {};
  s.seen[harborId][good] = { p: price ?? sellPrice(s, harborId, good), day: Math.floor(s.day), rumor };
}

export function noteAllPrices(s: GameState, harborId: string, rumor: boolean) {
  for (const g of GOODS) notePrice(s, harborId, g.id, rumor);
}
