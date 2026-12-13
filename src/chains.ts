// Multi-step quest chains. Each one ends with a paint job and a special upgrade you can't buy anywhere.
import { GoodId, HARBORS, LANDMARKS } from './data';
import type { GameState } from './state';

export type ChainStep =
  | { kind: 'visit'; landmark: string; text: string; done: string }
  | { kind: 'deliver'; town: string; good: GoodId; count: number; text: string; done: string }
  | { kind: 'report'; town: string; text: string; done: string };

export interface Special {
  id: string;
  name: string;
  perk: string;
}

export interface ChainDef {
  id: string;
  name: string;
  offeredAt: string;
  pitch: string;
  steps: ChainStep[];
  reward: { paint: string; special: string; money: number };
}

export const SPECIALS: Record<string, Special> = {
  raceprop: { name: "The Ace's racing propeller", id: 'raceprop', perk: '+10% speed on any aircraft, on top of engine work.' },
  stormglass: { name: "The diver's storm glass", id: 'stormglass', perk: 'Storms and volcanic ash do half as much damage.' },
};

export const VISIT_RADIUS = 320; // how close you must fly to a landmark for a visit step

export const CHAINS: ChainDef[] = [
  {
    id: 'ace',
    name: "The Old Ace's Logbook",
    offeredAt: 'halcyon',
    pitch: '"Found this logbook in a crate of junk. Belonged to some racing pilot from the old days. Says he hid something out at the Western Light. Fancy a look?"',
    steps: [
      { kind: 'visit', landmark: 'westlight', text: 'Fly over the Western Light, on the west coast of Crescent Island, and look for the cache in the logbook.', done: 'Tucked behind the lighthouse door: a tin box with a photo and a Coral Bay address.' },
      { kind: 'deliver', town: 'coral', good: 'rum', count: 3, text: 'The address is in Coral Bay. The logbook says the old ace never refused a drink. Bring 3 crates of rum to the Coral Bay harbor master.', done: 'The old ace laughs and pours a glass. "My racing prop? I left it in a shack on Mount Ember, north of the island."' },
      { kind: 'visit', landmark: 'ember', text: 'Fly past Mount Ember, the volcano north of Crescent Island, and find the shack. Mind the ash.', done: 'You spot the shack on the slope and pick up a long wooden crate. The propeller is inside, wrapped in oilcloth.' },
      { kind: 'report', town: 'turtle', text: 'The old ace says only his mechanic at Turtle Cay can balance the prop. Take it to the Turtle Cay harbor master.', done: 'The mechanic fits the prop and paints your plane in the old racing colours, as the ace asked.' },
    ],
    reward: { paint: 'ace', special: 'raceprop', money: 200 },
  },
  {
    id: 'diver',
    name: "The Pearl Diver's Chart",
    offeredAt: 'turtle',
    pitch: '"My father dove for pearls on a reef nobody else could find. His chart is torn in half. Bring me pearls to prove you know the trade, and I\'ll show you the half I have."',
    steps: [
      { kind: 'deliver', town: 'turtle', good: 'pearls', count: 2, text: 'Bring 2 pearls to the Turtle Cay harbor master to earn the diver\'s trust.', done: 'She rolls out half a chart. "It starts at Ghost Reef, far south of the Reef Chain."' },
      { kind: 'visit', landmark: 'ghostreef', text: 'Fly low over Ghost Reef, far south of the Reef Chain.', done: 'An old marker buoy is still there. The chart line runs east, toward the smoke.' },
      { kind: 'visit', landmark: 'smoking', text: 'Follow the line east to Smoking Isle, southeast of Turtle Cay.', done: 'In the lee of the volcano, a sheltered lagoon full of oyster beds. The other half of the chart was nailed to a post.' },
      { kind: 'deliver', town: 'farreef', good: 'crabs', count: 2, text: 'The full chart is signed by a trader at Far Reef, the far northwest town. Bring 2 crates of crabs as a gift to the Far Reef harbor master.', done: 'The old trader weeps over the chart, then gives you her late husband\'s storm glass and a coat of pearl-white paint.' },
    ],
    reward: { paint: 'abalone', special: 'stormglass', money: 400 },
  },
];

export const chainStep = (s: GameState, id: string) => s.chains[id] ?? -1; // -1 = not started

export function activeChains(s: GameState) {
  return CHAINS.filter((c) => chainStep(s, c.id) >= 0 && chainStep(s, c.id) < c.steps.length);
}

export function startChain(s: GameState, id: string) {
  if (chainStep(s, id) < 0) s.chains[id] = 0;
}

/** Move a chain on one step; on the last step, hand over the rewards. Returns a message to show. */
export function advanceChain(s: GameState, c: ChainDef): string {
  const step = c.steps[chainStep(s, c.id)];
  s.chains[c.id] = chainStep(s, c.id) + 1;
  if (s.chains[c.id] >= c.steps.length) {
    if (!s.unlockedPaints.includes(c.reward.paint)) s.unlockedPaints.push(c.reward.paint);
    if (!s.specials.includes(c.reward.special)) s.specials.push(c.reward.special);
    s.paint = c.reward.paint;
    s.money += c.reward.money;
    const sp = SPECIALS[c.reward.special];
    return `${step.done} ${c.name} complete! You get ${sp.name.replace(/^The /, 'the ')} (${sp.perk.replace(/\.$/, '').replace(/^S/, 's')}), a unique paint job and $${c.reward.money}.`;
  }
  return step.done;
}

/** Hand in goods or report at this town, if a chain step asks for it. */
export function handInChain(s: GameState, c: ChainDef): string | null {
  const step = c.steps[chainStep(s, c.id)];
  if (!step || step.kind === 'visit' || step.town !== s.dockedAt) return 'Not here.';
  if (step.kind === 'deliver') {
    if (s.cargo[step.good] < step.count) return `You need ${step.count} crates of ${step.good}.`;
    s.cargo[step.good] -= step.count;
  }
  return null;
}

/** Called while flying: tick off any visit steps you're close enough to. */
export function checkChainVisits(s: GameState, x: number, y: number): string[] {
  const msgs: string[] = [];
  for (const c of activeChains(s)) {
    const step = c.steps[chainStep(s, c.id)];
    if (step.kind !== 'visit') continue;
    const l = LANDMARKS.find((m) => m.id === step.landmark)!;
    if (Math.hypot(x - l.x, y - l.y) < VISIT_RADIUS) msgs.push(advanceChain(s, c));
  }
  return msgs;
}

export function townName(id: string) {
  return HARBORS.find((h) => h.id === id)?.name ?? id;
}

export function hasSpecial(s: GameState, id: string) {
  return s.specials.includes(id);
}
