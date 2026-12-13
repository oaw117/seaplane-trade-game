// Tavern tales that put a "?" on your chart. Some lead to a floating crate or an uncharted landmark,
// some send you out to empty sea.
import { HARBORS, LANDMARKS, WORLD_HEIGHT, WORLD_WIDTH, isLand } from './data';
import { gossipRand } from './weather';
import type { GameState } from './state';

export const LEAD_DAYS = 6; // a rumored mark fades from the chart after this many days
const MAX_LEADS = 3;
const DIRS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'];

const dirName = (a: number) => DIRS[Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];

export function pruneLeads(s: GameState) {
  s.leads = s.leads.filter((l) => s.day - l.day < LEAD_DAYS && !(l.kind === 'landmark' && l.ref && s.landmarks.includes(l.ref)));
}

/** At most one tale per town per day. Returns the tale's text, or null if nobody has one today. */
export function tavernLead(s: GameState, harborId: string): string | null {
  pruneLeads(s);
  const day = Math.floor(s.day);
  const tag = `${harborId}:${day}`;
  const h = HARBORS.find((x) => x.id === harborId)!;
  const existing = s.leads.find((l) => l.from === tag);
  const r = (n: number) => gossipRand(day, `lead-${harborId}`, n);
  if (existing) return describe(existing, h);
  if (s.leads.length >= MAX_LEADS || r(0) > 0.55) return null;

  const uncharted = LANDMARKS.filter((l) => l.hint && !s.landmarks.includes(l.id) && !s.leads.some((x) => x.ref === l.id));
  const wantLandmark = uncharted.length > 0 && r(1) < 0.4;
  const real = r(2) < (wantLandmark ? 0.7 : 0.6);
  let x = 0, y = 0, ref: string | undefined;
  if (wantLandmark && real) {
    const l = uncharted[Math.floor(r(3) * uncharted.length)];
    const a = r(4) * Math.PI * 2, d = r(5) * 180;
    x = l.x + Math.cos(a) * d;
    y = l.y + Math.sin(a) * d;
    ref = l.id;
  } else {
    // somewhere out on open water, a fair hop from this town
    let found = false;
    for (let k = 0; k < 30 && !found; k++) {
      const a = r(10 + k) * Math.PI * 2, d = 1200 + r(50 + k) * 2400;
      x = h.x + Math.cos(a) * d;
      y = h.y + Math.sin(a) * d;
      found = x > 300 && y > 300 && x < WORLD_WIDTH - 300 && y < WORLD_HEIGHT - 300 && !isLand(x, y);
    }
    if (!found) return null;
  }
  const lead = { id: `${tag}`, x: Math.round(x), y: Math.round(y), real, kind: wantLandmark ? 'landmark' as const : 'crate' as const, ref, day: s.day, from: tag };
  s.leads.push(lead);
  return describe(lead, h);
}

function describe(l: GameState['leads'][number], h: (typeof HARBORS)[number]) {
  const dir = dirName(Math.atan2(l.y - h.y, l.x - h.x));
  const far = Math.hypot(l.x - h.x, l.y - h.y) > 2400 ? 'a long way' : 'a fair way';
  return l.kind === 'landmark'
    ? `An old sailor swears there's something nobody has charted out ${far} ${dir} of here. I've put a mark on your chart, for what it's worth.`
    : `A fisherman says a deck cargo washed overboard ${far} ${dir} of here. Could still be floating. I've marked it on your chart.`;
}
