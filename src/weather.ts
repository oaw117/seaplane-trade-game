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
export function weatherRumors(s: GameState): string[] {
  const out: string[] = [];
  out.push(`The wind is out of the ${windFromName(s.day)} today. Tomorrow it should come from the ${windFromName(s.day + 1)}.`);
  const ashTo = compassName(windAngleAt(s.day));
  out.push(`Any volcano ash will be blowing ${ashTo}. Stay upwind of it or it'll chew up your engine.`);
  const near = [...s.storms].sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y)).slice(0, 2);
  for (const st of near) out.push(`A fisherman saw a storm ${describePlace(s, st.x, st.y)}, drifting ${compassName(Math.atan2(st.dy, st.dx))}.`);
  return out;
}
