import Phaser from 'phaser';
import { GOODS, HARBORS, isLand } from './data';
import { addRep } from './contracts';
import { GameState, aircraft, cargoCount, cargoMax, fuelMax, planeSpeed } from './state';
import { planeIconKey } from './planeIcons';
import { toast, updateHud } from './ui';

// Things that turn up on the open sea and that you deal with by flying: crates to scoop up,
// boats in distress to land beside, and pirates you have to outrun.

const PICKUP_RADIUS = 60;
const PIRATE_SPEED = 230; // a little faster than the old Gull, slower than a Pelican
const PIRATE_GIVE_UP = 18; // seconds before they lose interest
const PIRATE_START = 620;

interface Thing {
  kind: 'crate' | 'flare' | 'pirate';
  x: number;
  y: number;
  age: number;
  life: number;
  img?: Phaser.GameObjects.Image;
}

const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

export class Encounters {
  private things: Thing[] = [];
  private gfx: Phaser.GameObjects.Graphics;

  constructor(private scene: Phaser.Scene, private getState: () => GameState) {
    this.gfx = scene.add.graphics().setDepth(11);
  }

  get pirateActive() {
    return this.things.some((t) => t.kind === 'pirate');
  }

  /** Roll for something new near the plane, heading the way it's flying. */
  roll(heading: number) {
    const s = this.getState();
    const r = Math.random();
    if (r < 0.35) this.spawnNear('crate', heading);
    else if (r < 0.55) this.spawnNear('flare', heading);
    else if (r < 0.75 && !this.pirateActive) this.spawnPirate(heading);
    else if (r < 0.88) {
      s.fuel = Math.min(fuelMax(s), s.fuel + 6);
      toast('A strong tailwind carries you along. You saved some fuel.');
    } else {
      s.condition = Math.max(0, s.condition - 4);
      toast('A frigatebird clips your propeller. The engine sounds a little rough.');
    }
    updateHud(s);
  }

  /** A crate at a set spot (a rumor that turned out true). */
  spawnCrateAt(x: number, y: number) {
    this.things.push({ kind: 'crate', x, y, age: 0, life: 150 });
  }

  private spawnNear(kind: 'crate' | 'flare', heading: number) {
    const s = this.getState();
    // somewhere ahead and off to one side, out on open water
    for (let k = 0; k < 12; k++) {
      const a = heading + (Math.random() - 0.5) * 1.6;
      const d = 380 + Math.random() * 260;
      const x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (isLand(x, y)) continue;
      this.things.push({ kind, x, y, age: 0, life: 75 });
      toast(kind === 'crate' ? 'Crates bobbing in the water up ahead! Fly over them to scoop them up.' : 'A red distress flare up ahead! Fly to the boat to help.');
      return;
    }
  }

  private spawnPirate(heading: number) {
    const s = this.getState();
    // they come in from behind
    const a = heading + Math.PI + (Math.random() - 0.5) * 1.2;
    const img = this.scene.add.image(0, 0, planeIconKey('pelican')).setTint(0x3b3b3b).setDepth(11).setScale(0.62);
    this.things.push({ kind: 'pirate', x: s.x + Math.cos(a) * PIRATE_START, y: s.y + Math.sin(a) * PIRATE_START, age: 0, life: PIRATE_GIVE_UP, img });
    toast('SKY PIRATES on your tail! Open the throttle and run, or make for a town!');
  }

  /** Move things along, check for pickups and catches, and draw them. */
  update(dt: number, paused: boolean, docked: boolean) {
    const s = this.getState();
    const g = this.gfx.clear();
    const t = this.scene.time.now / 1000;
    for (const th of this.things) {
      if (!paused) th.age += dt;
      const d = Math.hypot(th.x - s.x, th.y - s.y);
      if (th.kind === 'pirate') {
        if (docked) {
          th.age = th.life + 1;
          toast('The pirates sheer off. They won\'t follow you into a harbor.');
          continue;
        }
        if (!paused) {
          const a = Math.atan2(s.y - th.y, s.x - th.x);
          th.x += Math.cos(a) * PIRATE_SPEED * dt;
          th.y += Math.sin(a) * PIRATE_SPEED * dt;
          th.img!.setPosition(th.x, th.y).setRotation(a + Math.PI / 2);
        }
        if (d < 45) {
          this.caught();
          th.age = th.life + 1;
        } else if (th.age > th.life || d > 1300) {
          th.age = th.life + 1;
          toast('You lost the pirates! They turn away to look for easier prey.');
        } else {
          // a red ring that tightens as they close in
          g.lineStyle(4, 0xc0392b, 0.7).strokeCircle(th.x, th.y, 40 + Math.sin(t * 8) * 4);
        }
        continue;
      }
      if (d < PICKUP_RADIUS) {
        if (th.kind === 'crate') this.collectCrate();
        else this.rescue();
        th.age = th.life + 1;
        continue;
      }
      const fade = Math.min(1, (th.life - th.age) / 8);
      if (th.kind === 'crate') this.drawCrates(g, th, t, fade);
      else this.drawFlareBoat(g, th, t, fade);
    }
    for (const th of this.things) if (th.age > th.life) th.img?.destroy();
    this.things = this.things.filter((th) => th.age <= th.life);
  }

  private collectCrate() {
    const s = this.getState();
    const room = cargoMax(s) - cargoCount(s);
    if (room <= 0) {
      toast('Your hold is full, so you have to leave the crates to the fish.');
      return;
    }
    const good = pick(GOODS);
    const n = Math.min(room, 1 + Math.floor(Math.random() * 3));
    s.cargo[good.id] += n;
    toast(`You scoop up ${n} crate${n > 1 ? 's' : ''} of ${good.name.toLowerCase()}!`);
    updateHud(s);
  }

  private rescue() {
    const s = this.getState();
    const town = HARBORS.filter((h) => s.known.includes(h.id)).reduce((a, b) => (Math.hypot(s.x - a.x, s.y - a.y) < Math.hypot(s.x - b.x, s.y - b.y) ? a : b));
    const reward = 50 + Math.floor(Math.random() * 80);
    s.money += reward;
    s.day += 0.1;
    addRep(s, town.id, 8);
    toast(`You land beside the boat and get their engine going. They wire $${reward} from ${town.name}, and the whole town hears about it.`);
    updateHud(s);
  }

  private caught() {
    const s = this.getState();
    let taken = 0;
    for (const g of GOODS) {
      const n = Math.ceil(s.cargo[g.id] / 2);
      s.cargo[g.id] -= n;
      taken += n;
    }
    const lost = taken > 0 ? 0 : Math.floor(s.money * 0.15);
    s.money -= lost;
    s.condition = Math.max(0, s.condition - 8);
    toast(taken > 0 ? `The pirates catch you! They shoot up your wing and take ${taken} crates.` : `The pirates catch you! Your hold is empty, so they take $${lost} instead.`);
    updateHud(s);
  }

  private drawCrates(g: Phaser.GameObjects.Graphics, th: Thing, t: number, fade: number) {
    const bob = Math.sin(t * 2 + th.x) * 3;
    g.lineStyle(3, 0xffffff, 0.5 * fade).strokeCircle(th.x, th.y + 4, 26 + Math.sin(t * 2) * 3);
    g.lineStyle(2, 0xffffff, 0.3 * fade).strokeCircle(th.x, th.y + 4, 38 + Math.sin(t * 2 + 1) * 3);
    for (const [dx, dy, r] of [[-10, -4, 0.2], [10, 6, -0.3], [2, -14, 0.5]] as const) {
      const x = th.x + dx, y = th.y + dy + bob;
      const c = Math.cos(r), sn = Math.sin(r);
      const P = (a: number, b: number) => new Phaser.Math.Vector2(x + a * c - b * sn, y + a * sn + b * c);
      g.fillStyle(0xa1785a, fade).fillPoints([P(-9, -9), P(9, -9), P(9, 9), P(-9, 9)], true);
      g.lineStyle(2, 0x3a2617, fade).strokePoints([P(-9, -9), P(9, -9), P(9, 9), P(-9, 9)], true);
      g.lineStyle(1.5, 0x3a2617, 0.6 * fade).lineBetween(P(-9, -9).x, P(-9, -9).y, P(9, 9).x, P(9, 9).y);
    }
  }

  private drawFlareBoat(g: Phaser.GameObjects.Graphics, th: Thing, t: number, fade: number) {
    const bob = Math.sin(t * 1.5 + th.y) * 2;
    g.lineStyle(2, 0xffffff, 0.4 * fade).strokeEllipse(th.x, th.y + 6, 70, 26);
    g.fillStyle(0xf0e6d2, fade).fillEllipse(th.x, th.y + bob, 54, 20);
    g.lineStyle(2, 0x3a2617, fade).strokeEllipse(th.x, th.y + bob, 54, 20);
    g.fillStyle(0x7b3f1d, fade).fillRect(th.x - 6, th.y - 6 + bob, 12, 10);
    // the flare climbs, bursts and drifts down again on a loop
    const cycle = (t * 0.6 + th.x * 0.01) % 1;
    const fy = th.y - 20 - cycle * 160;
    g.fillStyle(0xff5e3a, fade * (1 - cycle * 0.5)).fillCircle(th.x + cycle * 20, fy, 6 + cycle * 4);
    g.fillStyle(0xffd27a, fade * 0.6 * (1 - cycle)).fillCircle(th.x + cycle * 20, fy, 14 + cycle * 10);
    g.lineStyle(2, 0xbdc3c7, 0.4 * fade).lineBetween(th.x, th.y - 10, th.x + cycle * 20, fy);
  }
}

/** For the HUD: describe how a chase is going. Exported for tests. */
export function canOutrun(s: GameState) {
  return planeSpeed(s) > PIRATE_SPEED || aircraft(s).id !== 'gull';
}
