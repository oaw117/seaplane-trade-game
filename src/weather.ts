// Wind and weather helpers shared by the map and the tavern gossip.
import { HARBORS, LANDMARKS } from './data';
import { GameState } from './state';

const NAMES = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

/** Wind direction (radians, the way it blows toward) on a given day. It swings slowly. */
export function windAngleAt(day: number) {
  return Math.PI * 0.25 + Math.sin(day * 0.9) * 1.6 + Math.sin(day * 0.37 + 1) * 1.2;
}

/** Compass name for a direction in map radians (0 = east, y down). */
export function compassName(rad: number) {
  const deg = ((rad * 180) / Math.PI + 90 + 360) % 360;
  return NAMES[Math.round(deg / 45) % 8];
}

export function windFromName(day: number) {
  return compassName(windAngleAt(day) + Math.PI);
}

/** Where a point is, described from the nearest named place. */
function describePlace(s: GameState, x: number, y: number) {
  const places = [
    ...HARBORS.filter((h) => s.known.includes(h.id)).map((h) => ({ name: h.name, x: h.x, y: h.y })),
    ...LANDMARKS.filter((l) => s.landmarks.includes(l.id)).map((l) => ({ name: l.name, x: l.x, y: l.y })),
  ];
  if (places.length === 0) return 'out at sea';
  const p = places.reduce((a, b) => (Math.hypot(x - a.x, y - a.y) < Math.hypot(x - b.x, y - b.y) ? a : b));
  const d = Math.hypot(x - p.x, y - p.y);
  if (d < 300) return `right over ${p.name}`;
  return `${d > 1200 ? 'far ' : ''}${compassName(Math.atan2(y - p.y, x - p.x))} of ${p.name}`;
}

/** A few lines of tavern talk about the weather. */
/** Repeatable "random" number for a given day, town and topic, so the tavern tells the same story all day. */
export function gossipRand(day: number, where: string, n: number) {
  let h = Math.floor(day) * 374761 + n * 668265;
  for (const c of where) h = (h * 31 + c.charCodeAt(0)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tavern weather talk. About one tale in four is plain wrong. Whatever you hear goes on your chart marked with a "?". */
export function weatherRumors(s: GameState): string[] {
  const out: string[] = [];
  const where = s.dockedAt ?? 'sea';
  const r = (n: number) => gossipRand(s.day, where, n);
  const tomorrow = r(1) < 0.25 ? windAngleAt(s.day + 1) + Math.PI * (0.5 + r(2)) : windAngleAt(s.day + 1);
  const fromName = (a: number) => compassName(a + Math.PI);
  out.push(`The wind is out of the ${windFromName(s.day)} today. Tomorrow it should come from the ${fromName(tomorrow)}.`);
  const ashA = r(3) < 0.2 ? windAngleAt(s.day) + Math.PI * (0.6 + r(4) * 0.8) : windAngleAt(s.day);
  out.push(`Any volcano ash will be blowing ${compassName(ashA)}. Stay upwind of it or it'll chew up your engine.`);
  for (const v of ['smoking', 'ember']) {
    const old = s.plumeIntel[v];
    if (!old || old.rumor || old.day < Math.floor(s.day)) s.plumeIntel[v] = { a: ashA, day: Math.floor(s.day), rumor: true };
  }
  const near = [...s.storms].sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, 2);
  near.forEach((st, k) => {
    let x = st.x, y = st.y;
    if (r(10 + k) < 0.3) {
      // the fisherman's memory is not what it was
      const a = r(20 + k) * Math.PI * 2;
      x += Math.cos(a) * (500 + r(30 + k) * 700);
      y += Math.sin(a) * (500 + r(30 + k) * 700);
    }
    out.push(`A fisherman saw a storm ${describePlace(s, x, y)}, drifting ${compassName(Math.atan2(st.dy, st.dx))}.`);
    s.stormIntel = s.stormIntel.filter((m) => Math.hypot(m.x - x, m.y - y) > 300);
    s.stormIntel.push({ x, y, r: st.r, day: Math.floor(s.day), rumor: true });
  });
  return out;
}
