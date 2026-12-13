// Delivery contracts, the in-game calendar and town reputation.
import { HARBORS } from './data';
import { GameState, cargoCount, cargoMax } from './state';

export interface Contract {
  id: string;
  from: string;
  to: string;
  kind: 'mail' | 'passengers' | 'medicine' | 'machinery';
  units: number; // hold space used
  pay: number;
  deadline: number; // day number
}

export const CONTRACT_LABEL: Record<Contract['kind'], string> = {
  mail: 'sacks of mail',
  passengers: 'passengers',
  medicine: 'crates of medicine',
  machinery: 'crates of machinery',
};

export const DAYS_PER_UNIT = 1 / 2600; // one day per 2000 map units flown (longer days)
const PAY_PER_UNIT_DISTANCE = 0.022; // dollars per crate per map unit
const KINDS: Contract['kind'][] = ['mail', 'passengers', 'medicine', 'machinery'];

export function harborDist(a: string, b: string) {
  const ha = HARBORS.find((h) => h.id === a)!;
  const hb = HARBORS.find((h) => h.id === b)!;
  return Math.hypot(ha.x - hb.x, ha.y - hb.y);
}

export const rep = (s: GameState, harborId: string) => s.rep[harborId] ?? 0;

/** Reputation 0-100 with a town gives up to 10% better prices there. */
export const repPriceFactor = (s: GameState, harborId: string) => rep(s, harborId) / 1000;

export function repTitle(r: number) {
  if (r >= 80) return 'Trusted friend';
  if (r >= 50) return 'Regular';
  if (r >= 20) return 'Known face';
  return 'Stranger';
}

export function addRep(s: GameState, harborId: string, amount: number) {
  s.rep[harborId] = Math.max(0, Math.min(100, rep(s, harborId) + amount));
}

/** Offers at a town refresh each new day. Better reputation brings bigger, better-paid jobs. */
export function offersAt(s: GameState, harborId: string): Contract[] {
  const day = Math.floor(s.day);
  const cached = s.offers[harborId];
  if (cached && cached.day === day) return cached.list;
  const dests = HARBORS.filter((h) => h.id !== harborId && s.known.includes(h.id));
  const list: Contract[] = [];
  const stage = s.growth[harborId]?.stage ?? 0;
  const count = dests.length === 0 ? 0 : 2 + (rep(s, harborId) >= 50 ? 1 : 0) + (stage >= 2 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const to = dests[Math.floor(Math.random() * dests.length)].id;
    const kind = KINDS[Math.floor(Math.random() * KINDS.length)];
    const units = 1 + Math.floor(Math.random() * (2 + rep(s, harborId) / 25));
    const dist = harborDist(harborId, to);
    const bonus = 1 + rep(s, harborId) / 200;
    list.push({
      id: `${harborId}-${day}-${i}-${Math.floor(Math.random() * 1e6)}`,
      from: harborId,
      to,
      kind,
      units,
      pay: Math.round(dist * PAY_PER_UNIT_DISTANCE * units * bonus * (kind === 'medicine' ? 1.4 : 1)),
      deadline: day + Math.ceil(dist * DAYS_PER_UNIT * (kind === 'medicine' ? 1.3 : 2)) + 1,
    });
  }
  s.offers[harborId] = { day, list };
  return list;
}

export const contractUnits = (s: GameState) => s.contracts.reduce((n, c) => n + c.units, 0);

export function acceptContract(s: GameState, c: Contract): string | null {
  if (cargoCount(s) + c.units > cargoMax(s)) return 'Not enough room in the hold.';
  s.contracts.push(c);
  const o = s.offers[c.from];
  if (o) o.list = o.list.filter((x) => x.id !== c.id);
  return null;
}

/** On landing: hand over anything bound for this town. Returns messages to show. */
export function deliverContracts(s: GameState, harborId: string): string[] {
  const msgs: string[] = [];
  const name = HARBORS.find((h) => h.id === harborId)!.name;
  for (const c of s.contracts.filter((x) => x.to === harborId)) {
    if (s.day <= c.deadline + 0.999) {
      s.money += c.pay;
      addRep(s, harborId, 6);
      addRep(s, c.from, 3);
      msgs.push(`Delivered ${c.units} ${CONTRACT_LABEL[c.kind]} to ${name} on time: $${c.pay}.`);
    } else {
      const pay = Math.round(c.pay / 3);
      s.money += pay;
      addRep(s, harborId, -4);
      addRep(s, c.from, -6);
      msgs.push(`Delivered late to ${name}. They paid only $${pay}, and word gets around.`);
    }
  }
  s.contracts = s.contracts.filter((x) => x.to !== harborId);
  return msgs;
}
