import Phaser from 'phaser';
import {
  isLand,
  AIRCRAFT,
  CRESCENT,
  DISCOVER_RADIUS,
  FIND_RADIUS,
  WRECK_DAYS,
  HARBORS,
  HarborDef,
  ISLETS,
  LANDMARKS,
  LandmarkDef,
  PLANE,
  QUESTS,
  GOODS,
  REVEAL_RADIUS,
  START_REVEAL_RADIUS,
  TOW_FEE,
  WIND_STRENGTH,
  ASH_WEAR_FACTOR,
  PLUME_LENGTH,
  STORM_COUNT,
  STORM_DRIFT,
  STORM_SPEED_FACTOR,
  STORM_WEAR_FACTOR,
  TOWN_BOUNTY,
  LANDMARK_BOUNTY,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data';
import { logError } from '../errors';
import { Encounters } from '../encounters';
import { checkChainVisits, hasSpecial } from '../chains';
import { pruneLeads } from '../leads';
import { planeSpeed, fuelMax, sightBonus, paintOf, noteAllPrices, avgPaid, shipProgress, settleDays, GameState, aircraft, fuelNeeded, wear, load, newGame, recoverPrices, resetSave, save } from '../state';
import { toast, updateHud } from '../ui';
import { DocksData } from './DocksScene';
import { windAngleAt } from '../weather';
import { EVENT_CHECK_EVERY, EVENT_CHANCE } from '../events';
import { DAYS_PER_UNIT, deliverContracts } from '../contracts';
import { createPlaneIcons, planeIconKey, bakePlayerIcons, playerIconKey } from '../planeIcons';
import { seaRoute, alongRoute } from '../navigation';

// Top-down sea chart under fog. Tap a town (or open water) to fly there; the fog clears as you fly.
// Everything is placeholder shapes until real art arrives.

const SEA = 0x1d6fa3;
const LAND = 0xe9d8a6;
const LAND_EDGE = 0xa9915a;
const HARBOR_TAP_RADIUS = 70; // tap right on the town's houses to land; anywhere else is open water
const TAP_SLOP = 12;
// typical prices, used to judge which goods a town pays well for
const GOODS_BASE: Record<string, number> = { fish: 10, crabs: 16, coconuts: 9, bananas: 10, pearls: 80, supplies: 20, rum: 28 };
const FLY_ZOOM = 1; // the normal flying view is close in; open the chart to see the whole sea // pixels a finger can move and still count as a tap rather than a drag
const FOG_RES = 8; // fog texture is 1/8 of world size, which also gives it soft edges
const REVEAL_STEP = 140; // record a revealed point every this many units flown

interface Target {
  x: number;
  y: number;
  harbor: HarborDef | null;
}

/** Other pilots fly the same aircraft you can buy, kitted out for range, and only hop between towns they can reach. */
const NPC_RANGE: Record<string, number> = { gull: 2600, pelican: 3575, clipper: 4875 };
type Traffic = { kind: 'ship' | 'plane'; x: number; y: number; tx: number; ty: number; speed: number; color: number; ac?: string; img?: Phaser.GameObjects.Image; path?: { x: number; y: number }[] };

/** How far you can see weather from the cockpit, in map units. */
const SIGHT = 900;

export class SeaMapScene extends Phaser.Scene {
  private s!: GameState;
  private plane!: Phaser.GameObjects.Image;
  private range!: Phaser.GameObjects.Arc;
  private route!: Phaser.GameObjects.Graphics;
  private fog!: Phaser.GameObjects.RenderTexture;
  private brush!: Phaser.GameObjects.Image;
  private harborLabels = new Map<string, Phaser.GameObjects.Text>();
  private landmarkLabels = new Map<string, Phaser.GameObjects.Text>();
  private wrecks!: Phaser.GameObjects.Container;
  private target: Target | null = null;
  private pendingRisky: { x: number; y: number } | null = null;
  private dragStart: { x: number; y: number; scrollX: number; scrollY: number } | null = null;
  private dragging = false;
  private saveTimer = 0;
  private chartNotes: Phaser.GameObjects.Text[] = [];
  private chartOpen = false;
  private bingoWarned = false;
  private bingoStop = false;
  private leadGfx!: Phaser.GameObjects.Graphics;
  private leadTexts: Phaser.GameObjects.Text[] = [];
  private bingoGfx!: Phaser.GameObjects.Graphics;
  private marker!: Phaser.GameObjects.Graphics;
  private eventOpen = false;
  private sinceEvent = 0;
  private stormGfx!: Phaser.GameObjects.Graphics;
  private inStorm = false;
  private shipGfx!: Phaser.GameObjects.Graphics;
  private plumeGfx!: Phaser.GameObjects.Graphics;
  private inAsh = false;
  private nearEdge = false;
  private traffic: Traffic[] = [];
  private trafficGfx!: Phaser.GameObjects.Graphics;
  private lastWindDay = -1;
  private lastFrame = performance.now();
  private encounters!: Encounters;
  private redrawTimer = 0;
  private windText = '';
  private dockPoints = new Map<string, { x: number; y: number }>();
  private intelMarks: Phaser.GameObjects.Text[] = [];
  private intelTimer = 0;

  constructor() {
    super('SeaMap');
  }

  create() {
    this.s = load();

    this.drawSea();
    this.drawLand();
    for (const l of LANDMARKS) this.drawLandmark(l);
    for (const h of HARBORS) this.drawHarbor(h);
    this.wrecks = this.add.container(0, 0);
    for (const id of this.s.doneQuests) this.drawWreck(id);
    this.clearOldWrecks();

    this.route = this.add.graphics().setDepth(11);
    this.range = this.add.circle(0, 0, 10).setStrokeStyle(6, 0xfdf6e3, 0.35).setDepth(11);
    createPlaneIcons(this);
    bakePlayerIcons(this, paintOf(this.s));
    this.bingoGfx = this.add.graphics().setDepth(13);
    this.leadGfx = this.add.graphics().setDepth(14);
    this.drawLeads();
    this.plane = this.add.image(this.s.x, this.s.y, playerIconKey(aircraft(this.s).id)).setDepth(12).setScale(0.7);

    this.createFog();
    this.stormGfx = this.add.graphics().setDepth(11);
    this.shipGfx = this.add.graphics().setDepth(9);
    this.plumeGfx = this.add.graphics().setDepth(11);
    this.drawPlumes();
    this.drawShips();
    this.trafficGfx = this.add.graphics().setDepth(9);
    this.encounters = new Encounters(this, () => this.s);
    for (let i = 0; i < 2; i++) this.traffic.push(this.newTraffic('ship', true));
    this.traffic.push(this.newTraffic('plane', true));
    this.lastWindDay = Math.floor(this.s.day);
    while (this.s.storms.length < STORM_COUNT) this.s.storms.push(this.newStorm());
    this.drawStorms();
    this.discoverLandmarksNear(this.s.x, this.s.y, REVEAL_RADIUS, false);
    for (const h of HARBORS.filter((x) => x.startsKnown)) this.discoverLandmarksNear(h.x, h.y, START_REVEAL_RADIUS, false);
    this.refreshHarbors();

    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.fitCamera();
    this.scale.on('resize', () => this.fitCamera());
    this.setupInput();

    document.getElementById('btn-chart')!.onclick = () => this.toggleChart(!this.chartOpen);
    this.events.on('wake', (_sys: unknown, data?: { chart?: boolean }) => {
      if (data?.chart) this.toggleChart(true);
    });
    updateHud(this.s);
    this.updateRange();
    this.range.setVisible(false);
    this.updateHeadingReadout();
    if (this.s.dockedAt) {
      const dp = this.dockPoint(HARBORS.find((x) => x.id === this.s.dockedAt)!);
      this.s.x = dp.x;
      this.s.y = dp.y;
      this.plane.setPosition(dp.x, dp.y);
      noteAllPrices(this.s, this.s.dockedAt, false);
      this.time.delayedCall(0, () => this.openHarbor(this.s.dockedAt!, false));
    }
    save(this.s);
  }

  update() {
    // Phaser caps each frame's delta, so on a slow device the plane would crawl. Use the real clock instead.
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.selfHeal();
    // scenery problems must never stop the plane from flying
    if (!this.eventOpen) {
      try {
        this.ambient(dt);
      } catch (e) {
        logError(e);
      }
    }
    if (this.bingoStop && !this.target) this.drawBingoMarker(this.nearestKnownHarbor(this.s.x, this.s.y));
    if (!this.target || this.chartOpen || this.eventOpen) return;
    const dist = Phaser.Math.Distance.Between(this.s.x, this.s.y, this.target.x, this.target.y);
    const storm = this.stormAt(this.s.x, this.s.y);
    if (storm && !this.inStorm) toast('Into the storm! Rough air slows you down and batters the plane.');
    this.inStorm = !!storm;
    const wind = this.windFactor(Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y));
    const speed = planeSpeed(this.s) * (storm ? STORM_SPEED_FACTOR : 1) * wind;
    const step = Math.min(dist, speed * dt);

    if (step > 0) {
      const a = Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y);
      this.s.x += Math.cos(a) * step;
      this.s.y += Math.sin(a) * step;
      // the engine burns fuel by time, so a headwind costs more fuel per mile and a tailwind less
      this.s.fuel = Math.max(0, this.s.fuel - fuelNeeded(this.s, step) / wind);
      const ash = this.inPlume(this.s.x, this.s.y);
      if (ash && !this.inAsh) toast('Volcanic ash! It grinds at the engine. Get out of the plume.');
      this.inAsh = ash;
      const glass = hasSpecial(this.s, 'stormglass') ? 0.5 : 1;
      wear(this.s, step * (storm ? STORM_WEAR_FACTOR * glass : 1) * (ash ? ASH_WEAR_FACTOR * glass : 1));
      const days = step * DAYS_PER_UNIT;
      this.s.day += days;
      this.moveStorms(days);
      this.drawPlumes();
      this.drawShips();
      this.maybeEvent(step);
      this.plane.setPosition(this.s.x, this.s.y);
      this.drawRoute();
      this.revealAroundPlane();
      this.checkBingo();
      this.checkEdge();
      this.checkWindShift();
      this.checkDiscoveries();
      this.discoverLandmarksNear(this.s.x, this.s.y, this.revealRadius(), true);
      this.checkMissingShip();
      this.checkChains();
      this.checkLeads();
      updateHud(this.s);
    }

    this.saveTimer += dt;
    if (this.saveTimer > 2) {
      this.saveTimer = 0;
      save(this.s);
    }

    if (this.s.fuel <= 0 && this.target && !this.target.harbor) {
      this.target = { x: this.s.x, y: this.s.y, harbor: null };
    } else if (this.s.fuel <= 0 && this.target?.harbor) {
      this.target = { x: this.s.x, y: this.s.y, harbor: null };
    }
    if (dist - step < 0.5 || (this.target && this.target.x === this.s.x && this.target.y === this.s.y)) this.arrive();
  }

  // ---- input and travel ----

  private setupInput() {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragStart = { x: p.x, y: p.y, scrollX: this.cameras.main.scrollX, scrollY: this.cameras.main.scrollY };
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.chartOpen && !p.isDown && !(p as unknown as { wasTouch: boolean }).wasTouch) {
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        this.showChartNoteNear(w.x, w.y, false);
      }
      if (!this.dragStart || !p.isDown) return;
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > TAP_SLOP) this.dragging = true;
      if (this.dragging && this.chartOpen) {
        const cam = this.cameras.main;
        cam.scrollX = this.dragStart.scrollX - dx / cam.zoom;
        cam.scrollY = this.dragStart.scrollY - dy / cam.zoom;
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragStart && !this.dragging) {
        const wp = this.cameras.main.getWorldPoint(p.x, p.y);
        this.onTap(wp.x, wp.y);
      }
      this.dragStart = null;
    });
    // mouse wheel zoom on PC
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      if (this.chartOpen) cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.08, 1));
    });
  }

  private onTap(wx: number, wy: number) {
    if (this.chartOpen) {
      this.showChartNoteNear(wx, wy, true);
      return;
    }

    const harbor = HARBORS.find(
      (h) => {
        if (!this.s.known.includes(h.id)) return false;
        if (Phaser.Math.Distance.Between(wx, wy, h.x, h.y) < HARBOR_TAP_RADIUS) return true;
        // tapping a town's pier lands there too, unless you're already tied up at it
        const dp = this.dockPoint(h);
        const atPier = Phaser.Math.Distance.Between(this.s.x, this.s.y, dp.x, dp.y) < 30;
        return !atPier && Phaser.Math.Distance.Between(wx, wy, dp.x, dp.y) < HARBOR_TAP_RADIUS;
      },
    );
    if (harbor && harbor.id === this.s.dockedAt && !this.target) {
      this.openHarbor(harbor.id);
      return;
    }
    if (this.s.fuel < 0.5) {
      toast(this.s.dockedAt ? 'Your tank is empty! Tap the town and fill up at the fuel dock before you fly.' : 'Your tank is empty and you can\'t fly. Wait for a tow.');
      if (!this.s.dockedAt) this.towHome();
      return;
    }

    // fly to the tapped point (or the town) and stop there
    const tx = harbor ? this.dockPoint(harbor).x : wx;
    const ty = harbor ? this.dockPoint(harbor).y : wy;
    const need = this.legFuel(this.s.x, this.s.y, tx, ty);
    if (harbor && need > this.s.fuel) toast(`Bingo fuel! You won't reach ${harbor.name} on what's in the tank.`);
    else if (!harbor && need + this.fuelToNearestHarbor(tx, ty) > this.s.fuel)
      toast("Bingo fuel! From there you won't have enough to reach a town.");
    this.target = { x: tx, y: ty, harbor: harbor ?? null };
    this.s.dockedAt = null;
    this.plane.rotation = Phaser.Math.Angle.Between(this.s.x, this.s.y, tx, ty) + Math.PI / 2;
    this.updateHeadingReadout();
    this.drawRoute();
  }

  private checkBingo() {
    const home = this.nearestKnownHarbor(this.s.x, this.s.y);
    const needHome = this.fuelToNearestHarbor(this.s.x, this.s.y);
    const bingo = this.s.fuel <= needHome * 1.1 + 1;
    document.body.classList.toggle('bingo', bingo);
    if (!bingo) {
      this.bingoWarned = false; // refuelled: warn again next time
      this.bingoStop = false;
    } else if (!this.bingoWarned && this.target?.harbor?.id !== home.id) {
      // stop the plane once, so the pilot makes a deliberate choice, and point at the nearest town
      this.bingoWarned = true;
      this.bingoStop = true;
      this.target = null;
      this.drawRoute();
      this.updateHeadingReadout();
      toast(`BINGO FUEL! You've stopped to think. The arrow points to ${home.name}, the nearest town you know. Tap it to head there.`);
    }
    if (this.target?.harbor?.id === home.id || this.s.dockedAt) this.bingoStop = false;
    this.drawBingoMarker(home);
  }

  /** While at bingo fuel: an arrow from the plane toward the nearest known town, and a pulsing ring on it. */
  private drawBingoMarker(home: HarborDef) {
    const g = this.bingoGfx;
    g.clear();
    if (!this.bingoStop) return;
    const dp = this.dockPoint(home);
    const a = Phaser.Math.Angle.Between(this.s.x, this.s.y, dp.x, dp.y);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
    const r0 = 70, r1 = 150;
    const ax = (d: number, off = 0) => this.s.x + Math.cos(a + off) * d;
    const ay = (d: number, off = 0) => this.s.y + Math.sin(a + off) * d;
    g.lineStyle(8, 0xe74c3c, 0.85).lineBetween(ax(r0), ay(r0), ax(r1 - 20), ay(r1 - 20));
    g.fillStyle(0xe74c3c, 0.95).fillTriangle(ax(r1 + 18), ay(r1 + 18), ax(r1 - 26, 0.22), ay(r1 - 26, 0.22), ax(r1 - 26, -0.22), ay(r1 - 26, -0.22));
    g.lineStyle(4, 0xfdf6e3, 0.9).strokeTriangle(ax(r1 + 18), ay(r1 + 18), ax(r1 - 26, 0.22), ay(r1 - 26, 0.22), ax(r1 - 26, -0.22), ay(r1 - 26, -0.22));
    g.lineStyle(6, 0xe74c3c, 0.4 + 0.5 * pulse).strokeCircle(dp.x, dp.y, 60 + 30 * pulse);
    g.lineStyle(3, 0xfdf6e3, 0.6).strokeCircle(dp.x, dp.y, 50);
  }

  private updateHeadingReadout() {
    const el = document.getElementById('heading')!;
    if (!this.target) {
      el.textContent = this.s.dockedAt ? 'Docked' : 'Landed on the water';
      return;
    }
    const deg = (Phaser.Math.RadToDeg(Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y)) + 90 + 360) % 360;
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dest = this.target.harbor ? ` to ${this.target.harbor.name}` : '';
    const w = this.windFactor(Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y));
    const windNote = w > 1.1 ? ', tailwind' : w < 0.9 ? ', headwind' : '';
    el.textContent = `Heading ${names[Math.round(deg / 45) % 8]} (${Math.round(deg)}°)${dest}${windNote}`;
  }

  private arrive() {
    const t = this.target!;
    this.target = null;
    this.route.clear();
    if (t.harbor) {
      this.dock(t.harbor.id);
    } else if (this.s.fuel <= 0.01) {
      this.towHome();
    }
    this.updateHeadingReadout();
    this.updateRange();
    updateHud(this.s);
    save(this.s);
  }

  private dock(id: string) {
    this.s.dockedAt = id;
    recoverPrices(this.s);
    noteAllPrices(this.s, id, false);
    for (const m of deliverContracts(this.s, id)) toast(m);
    const settled = settleDays(this.s);
    if (settled) toast(settled);
    updateHud(this.s);
    this.openHarbor(id);
  }

  /** Centre on the plane; while docked, shift the view so the plane sits above the harbor panel. */
  private centerView(smooth = false) {
    const cam = this.cameras.main;
    const offset = this.s.dockedAt ? (cam.height / cam.zoom) * 0.22 : 0;
    if (smooth) cam.pan(this.s.x, this.s.y + offset, 600, 'Sine.easeInOut');
    else cam.centerOn(this.s.x, this.s.y + offset);
  }

  private towHome() {
    const nearest = this.nearestKnownHarbor(this.s.x, this.s.y);
    const fee = Math.min(TOW_FEE, Math.floor(this.s.money));
    this.s.money -= fee;
    this.s.day += 2; // a slow tow
    // the boat crew make you dump half the cargo to lighten the tow, and the tow line scrapes the hull
    let dumped = 0;
    for (const g of Object.keys(this.s.cargo) as (keyof GameState['cargo'])[]) {
      const lose = Math.ceil(this.s.cargo[g] / 2);
      this.s.cargo[g] -= lose;
      dumped += lose;
    }
    this.s.condition = Math.max(0, this.s.condition - 10);
    this.bingoStop = false;
    this.s.x = this.dockPoint(nearest).x;
    this.s.y = this.dockPoint(nearest).y;
    this.plane.setPosition(this.s.x, this.s.y);
    toast(`Out of fuel! A fishing boat tows you to ${nearest.name}. It took 2 days and cost $${fee}${dumped ? `, and you had to dump ${dumped} crates overboard` : ''}. The tow line scraped the hull too.`);
    this.dock(nearest.id);
  }

  /** Where a seaplane ties up at a town: on the water at the end of its pier. */
  private dockPoint(h: { id: string; x: number; y: number }) {
    return this.dockPoints.get(h.id) ?? { x: h.x, y: h.y };
  }

  /** Undo any stuck state that would stop taps from flying the plane. */
  private selfHeal() {
    // an event flag left on with no event on screen
    if (this.eventOpen && document.getElementById('event')?.classList.contains('hidden')) this.eventOpen = false;
    // chart flag on but the chart isn't showing
    if (this.chartOpen && !document.body.classList.contains('chart-open')) this.chartOpen = false;
    // a broken position (not a number) puts you back at the nearest pier
    if (!Number.isFinite(this.s.x) || !Number.isFinite(this.s.y)) {
      const h = HARBORS.find((x) => x.id === (this.s.dockedAt ?? 'halcyon')) ?? HARBORS[0];
      const dp = this.dockPoint(h);
      this.s.x = dp.x;
      this.s.y = dp.y;
      this.target = null;
      logError(new Error('position was not a number; reset to the pier'));
    }
    if (this.target && (!Number.isFinite(this.target.x) || !Number.isFinite(this.target.y))) this.target = null;
    if (!Number.isFinite(this.s.fuel)) this.s.fuel = fuelMax(this.s);
  }

  /** Testing helper from the settings menu. */
  addMoney(n: number) {
    this.s.money += n;
    updateHud(this.s);
    save(this.s);
    toast(`Added $${n} for testing.`);
  }

  private nearestKnownHarbor(x: number, y: number) {
    return HARBORS.filter((h) => this.s.known.includes(h.id)).reduce((best, h) =>
      Phaser.Math.Distance.Between(x, y, h.x, h.y) < Phaser.Math.Distance.Between(x, y, best.x, best.y) ? h : best,
    );
  }

  private fuelToNearestHarbor(x: number, y: number) {
    const h = this.nearestKnownHarbor(x, y);
    return this.legFuel(x, y, h.x, h.y);
  }

  private checkDiscoveries() {
    for (const h of HARBORS) {
      if (this.s.known.includes(h.id)) continue;
      if (Phaser.Math.Distance.Between(this.s.x, this.s.y, h.x, h.y) < DISCOVER_RADIUS) {
        this.s.known.push(h.id);
        this.refreshHarbors();
        this.s.money += TOWN_BOUNTY;
        toast(`Discovered ${h.name}! The Survey Office pays $${TOWN_BOUNTY}.`);
        save(this.s);
      }
    }
  }

  private maybeEvent(step: number) {
    this.sinceEvent += step;
    if (this.sinceEvent < EVENT_CHECK_EVERY || !this.target || this.target.harbor && Phaser.Math.Distance.Between(this.s.x, this.s.y, this.target.x, this.target.y) < 300) return;
    this.sinceEvent = 0;
    if (Math.random() > EVENT_CHANCE) return;
    // things now turn up on the sea itself: crates to scoop, flares to answer, pirates to outrun
    this.encounters.roll(Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y));
  }

  /** On the chart, list what you know of each town's prices and what your hold would fetch there. */
  private popupFor: string | null = null;

  /** On the chart, prices stay hidden until you hover over or tap a town. */
  private drawChartNotes() {
    this.clearChartNotes();
  }

  /** A tidy price table for one town, built from what you've seen or heard. */
  private priceTableHtml(h: HarborDef) {
    const today = Math.floor(this.s.day);
    const seen = this.s.seen[h.id] ?? {};
    const age = (v: { day: number; rumor: boolean }) => {
      const d = today - v.day;
      const when = d <= 0 ? 'today' : `${d}d ago`;
      return v.rumor ? `rumor · ${when}` : when;
    };
    const row = (g: (typeof GOODS)[number], kind: string) => {
      const v = seen[g.id];
      const n = this.s.cargo[g.id];
      const price = v ? `$${v.p}${v.rumor ? '?' : ''}` : '—';
      return `<tr class="${v?.rumor ? 'rumor' : ''}"><td>${g.name}${n > 0 && kind === 'Buys' ? ` <small>(you have ${n})</small>` : ''}</td><td>${kind}</td><td class="num">${price}</td><td class="age">${v ? age(v) : 'unknown'}</td></tr>`;
    };
    const sells = GOODS.filter((g) => h.produces.includes(g.id));
    const buys = GOODS.filter((g) => !h.produces.includes(g.id));
    let value = 0;
    for (const g of buys) if (this.s.cargo[g.id] > 0 && seen[g.id]) value += this.s.cargo[g.id] * seen[g.id].p;
    return `<h3>${h.name}</h3><table><thead><tr><th>Good</th><th></th><th class="num">Price</th><th class="age">Info</th></tr></thead><tbody>${sells.map((g) => row(g, 'Sells')).join('')}${buys.map((g) => row(g, 'Buys')).join('')}</tbody></table>${value > 0 ? `<p>Your hold would fetch about <b>$${value}</b> here.</p>` : ''}<p class="muted">? = heard as a rumor, may be wrong.</p>`;
  }

  /** Show the price table for the town nearest a chart point, if one is close. */
  private showChartNoteNear(wx: number, wy: number, toggle: boolean) {
    const cam = this.cameras.main;
    const r = Math.max(220, 40 / cam.zoom);
    const h = HARBORS.find((x) => this.s.known.includes(x.id) && Phaser.Math.Distance.Between(wx, wy, x.x, x.y) < r);
    const el = document.getElementById('chart-popup')!;
    if (!h) {
      if (toggle) this.hidePopup();
      else if (this.popupFor && !el.matches(':hover')) this.hidePopup();
      return;
    }
    if (toggle && this.popupFor === h.id) return this.hidePopup();
    if (this.popupFor === h.id) return;
    this.popupFor = h.id;
    el.innerHTML = this.priceTableHtml(h);
    el.classList.remove('hidden');
    const sx = (h.x - cam.worldView.x) * cam.zoom;
    const sy = (h.y - cam.worldView.y) * cam.zoom;
    const w = el.offsetWidth, ht = el.offsetHeight;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, sx - w / 2));
    const top = sy + 30 + ht < window.innerHeight - 60 ? sy + 30 : Math.max(50, sy - 30 - ht);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  private hidePopup() {
    this.popupFor = null;
    document.getElementById('chart-popup')?.classList.add('hidden');
  }

  private clearChartNotes() {
    for (const t of this.chartNotes) t.destroy();
    this.chartNotes = [];
    this.hidePopup();
  }

  /** Your cargo ships, steaming along their routes (under the fog, like everything else). */
  private drawShips() {
    const g = this.shipGfx.clear();
    for (const sh of this.s.ships) {
      const a = HARBORS.find((h) => h.id === sh.from)!;
      const b = HARBORS.find((h) => h.id === sh.to)!;
      const t = shipProgress(this.s, sh);
      const pa = this.dockPoint(a), pb = this.dockPoint(b);
      const route = seaRoute(pa.x, pa.y, pb.x, pb.y);
      const { x, y } = alongRoute(route, t);
      g.lineStyle(3, 0xfdf6e3, 0.25).strokePoints(route.map((p) => new Phaser.Math.Vector2(p.x, p.y)));
      g.fillStyle(0x2c3e50).fillEllipse(x, y, 60, 22);
      g.fillStyle(0xfdfefe).fillRect(x - 12, y - 8, 22, 12);
      g.fillStyle(0xc0392b).fillRect(x + 2, y - 18, 7, 12);
    }
  }

  // ---- wind and volcanic ash ----

  /** Wind direction (radians, the way it blows toward). It swings slowly from day to day. */
  private windAngle() {
    return windAngleAt(this.s.day);
  }

  private volcanoes() {
    return LANDMARKS.filter((l) => l.kind === 'volcano');
  }

  /** Speed multiplier for flying on a heading: up to 30% faster with a tailwind, 30% slower into a headwind. */
  private windFactor(heading: number) {
    return 1 + WIND_STRENGTH * Math.cos(heading - this.windAngle());
  }

  /** Fuel for a straight leg, allowing for today's wind. */
  private legFuel(x1: number, y1: number, x2: number, y2: number) {
    const d = Phaser.Math.Distance.Between(x1, y1, x2, y2);
    if (d < 1) return 0;
    return fuelNeeded(this.s, d) / this.windFactor(Phaser.Math.Angle.Between(x1, y1, x2, y2));
  }

  /** Is this point inside a volcano's ash plume? */
  private inPlume(x: number, y: number) {
    const a = this.windAngle();
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    for (const v of this.volcanoes()) {
      const vx = x - v.x;
      const vy = y - (v.y - 70);
      const along = vx * dx + vy * dy;
      if (along < 0 || along > PLUME_LENGTH) continue;
      const across = Math.abs(vx * -dy + vy * dx);
      if (across < 40 + along * 0.35) return true;
    }
    return false;
  }

  /** Grey ash plumes streaming downwind from each volcano. */
  private drawPlumes() {
    const g = this.plumeGfx.clear();
    const now = this.windAngle();
    for (const v of this.volcanoes()) {
      let a = now;
      let alpha = 1;
      if (this.chartOpen) {
        // the chart only knows what you've seen or heard
        const intel = this.s.plumeIntel[v.id];
        if (!intel || !this.s.landmarks.includes(v.id)) continue;
        a = intel.a;
        alpha = intel.rumor || intel.day < Math.floor(this.s.day) ? 0.5 : 0.9;
      } else {
        const d = Phaser.Math.Distance.Between(this.s.x, this.s.y, v.x, v.y);
        if (d > SIGHT + PLUME_LENGTH) continue;
        alpha = Phaser.Math.Clamp((SIGHT + PLUME_LENGTH - d) / 400, 0, 1);
        if (d < SIGHT) this.s.plumeIntel[v.id] = { a, day: Math.floor(this.s.day), rumor: false };
      }
      for (let i = 0; i < 14; i++) {
        const along = (i / 13) * PLUME_LENGTH;
        const r = 40 + along * 0.35;
        const wobble = Math.sin(i * 1.7) * r * 0.2;
        const x = v.x + Math.cos(a) * along - Math.sin(a) * wobble;
        const y = v.y - 70 + Math.sin(a) * along + Math.cos(a) * wobble;
        g.fillStyle(i % 2 ? 0x7f8c8d : 0x5d6d7e, (0.32 - i * 0.015) * alpha).fillCircle(x, y, r);
      }
    }
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const toDeg = (Phaser.Math.RadToDeg(now) + 90 + 360) % 360;
    const fromName = names[Math.round(((toDeg + 180) % 360) / 45) % 8];
    const el = document.getElementById('wind');
    const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
    const text = `Wind from the ${fromName} ${arrows[Math.round(toDeg / 45) % 8]}`;
    if (el && text !== this.windText) el.textContent = this.windText = text;
  }

  // ---- weather ----

  private newStorm(fresh = false) {
    const a = Math.random() * Math.PI * 2;
    const life = 2 + Math.random() * 4; // days from first squall to blowing out
    return {
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 220 + Math.random() * 220,
      dx: Math.cos(a),
      dy: Math.sin(a),
      life,
      age: fresh ? 0 : Math.random() * life,
    };
  }

  /** How big a storm is right now: it builds up, peaks, then fades away. */
  private stormSize(st: { r: number; age?: number; life?: number }) {
    if (st.age === undefined || !st.life) return st.r;
    const k = Math.sin(Math.PI * Phaser.Math.Clamp(st.age / st.life, 0, 1));
    return st.r * Math.max(0, Math.min(1, k * 1.3));
  }

  private stormAt(x: number, y: number) {
    return this.s.storms.find((st) => Phaser.Math.Distance.Between(x, y, st.x, st.y) < this.stormSize(st) * 0.9);
  }

  /** Storms drift across the sea as days pass and blow themselves out at the edges. */
  private moveStorms(days: number) {
    this.s.storms = this.s.storms.map((st) => {
      const x = st.x + st.dx * STORM_DRIFT * days;
      const y = st.y + st.dy * STORM_DRIFT * days;
      const age = (st.age ?? 0) + days;
      const out = x < -st.r || y < -st.r || x > WORLD_WIDTH + st.r || y > WORLD_HEIGHT + st.r;
      const spent = st.life !== undefined && age > st.life;
      return out || spent ? this.newStorm(true) : { ...st, x, y, age };
    });
    this.drawStorms();
  }

  private drawStorms() {
    const g = this.stormGfx.clear();
    const t = this.time.now / 1000;
    if (this.chartOpen) {
      for (const m of this.s.stormIntel) {
        const old = m.rumor || m.day < Math.floor(this.s.day);
        g.fillStyle(0x566573, old ? 0.22 : 0.4).fillCircle(m.x, m.y, m.r);
        g.lineStyle(6, 0x34495e, 0.5).strokeCircle(m.x, m.y, m.r);
      }
      return;
    }
    for (const st of this.s.storms) {
      const r = this.stormSize(st);
      if (r < 20) continue;
      const d = Phaser.Math.Distance.Between(this.s.x, this.s.y, st.x, st.y) - r;
      if (d > SIGHT) continue;
      g.setAlpha(1);
      const pulse = 1 + Math.sin(t * 0.8 + st.x) * 0.03;
      g.fillStyle(0x566573, 0.42).fillCircle(st.x, st.y, r * pulse);
      for (let k = 0; k < 3; k++) {
        const a = t * 0.15 + k * 2.1;
        g.fillStyle(0x34495e, 0.3).fillCircle(st.x + Math.cos(a) * r * 0.3, st.y + Math.sin(a) * r * 0.3, r * 0.5);
      }
      g.lineStyle(4, 0xd6eaf8, 0.5);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.3;
        const d = r * (0.35 + ((i * 37) % 10) / 20);
        const fall = ((t * 60 + i * 13) % 30);
        const rx = st.x + Math.cos(a) * d;
        const ry = st.y + Math.sin(a) * d + fall;
        g.lineBetween(rx, ry, rx - 12, ry + 30);
      }
      // lightning now and then in a mature storm
      if (r > st.r * 0.8 && Math.sin(t * 3.3 + st.y) > 0.985) {
        g.lineStyle(5, 0xfdf6e3, 0.9);
        const lx = st.x + Math.sin(st.x) * r * 0.3;
        const ly = st.y - r * 0.3;
        g.lineBetween(lx, ly, lx + 20, ly + 50).lineBetween(lx + 20, ly + 50, lx - 5, ly + 70).lineBetween(lx - 5, ly + 70, lx + 15, ly + 120);
      }
    }
  }

  // ---- ambient life: weather animation and other traffic ----

  private ambient(dt: number) {
    // a little weather keeps moving even while you sit on the water
    if (!this.chartOpen) {
      for (const st of this.s.storms) {
        st.x += st.dx * 6 * dt;
        st.y += st.dy * 6 * dt;
      }
    }
    if (!this.chartOpen) {
      this.redrawTimer += dt;
      if (this.redrawTimer > 0.1) {
        this.redrawTimer = 0;
        this.drawStorms();
        this.drawPlumes();
      }
      this.intelTimer += dt;
      if (this.intelTimer > 0.5) {
        this.intelTimer = 0;
        this.noteVisibleStorms();
      }
    }
    this.moveTraffic(dt);
    this.encounters.update(dt, this.chartOpen, !!this.s.dockedAt);
  }

  /** Storms you can see go on your chart as they are now. */
  private noteVisibleStorms() {
    for (const st of this.s.storms) {
      const r = this.stormSize(st);
      if (r < 20) continue;
      if (Phaser.Math.Distance.Between(this.s.x, this.s.y, st.x, st.y) - r > SIGHT) continue;
      this.s.stormIntel = this.s.stormIntel.filter((m) => Phaser.Math.Distance.Between(m.x, m.y, st.x, st.y) > st.r + m.r * 0.5);
      this.s.stormIntel.push({ x: st.x, y: st.y, r, day: Math.floor(this.s.day), rumor: false });
    }
    // whatever you can see that isn't there any more is wiped off
    this.s.stormIntel = this.s.stormIntel.filter((m) => {
      const inView = Phaser.Math.Distance.Between(this.s.x, this.s.y, m.x, m.y) < SIGHT * 0.7;
      return !inView || this.s.storms.some((st) => Phaser.Math.Distance.Between(m.x, m.y, st.x, st.y) < st.r + 50);
    });
    if (this.s.stormIntel.length > 12) this.s.stormIntel = this.s.stormIntel.slice(-12);
  }

  /** On the chart, mark weather you only know about second-hand or from days ago with a question mark. */
  private drawIntelMarks() {
    this.clearIntelMarks();
    const today = Math.floor(this.s.day);
    const mark = (x: number, y: number, label: string) => {
      this.intelMarks.push(
        this.add.text(x, y, label, { fontFamily: 'Georgia, serif', fontSize: '90px', color: '#fdf6e3', align: 'center' })
          .setOrigin(0.5).setDepth(13).setShadow(4, 4, '#0b3d5c', 8),
      );
    };
    for (const m of this.s.stormIntel) {
      const age = today - m.day;
      mark(m.x, m.y, m.rumor ? 'Storm?\n(rumor)' : age === 0 ? 'Storm\n(seen today)' : `Storm?\n(${age}d ago)`);
    }
    for (const v of this.volcanoes()) {
      const i = this.s.plumeIntel[v.id];
      if (!i || !this.s.landmarks.includes(v.id)) continue;
      if (i.rumor || i.day < today) mark(v.x + Math.cos(i.a) * 450, v.y - 70 + Math.sin(i.a) * 450, 'Ash?');
    }
  }

  private clearIntelMarks() {
    for (const t of this.intelMarks) t.destroy();
    this.intelMarks = [];
  }

  private trafficPoints() {
    return [...HARBORS.map((h) => ({ x: h.x, y: h.y })), ...LANDMARKS.map((l) => ({ x: l.x, y: l.y }))];
  }

  private newTraffic(kind: 'ship' | 'plane', anywhere = false, prev?: Traffic): Traffic {
    if (kind === 'plane') return this.newPlaneTraffic(anywhere, prev);
    // ships ply between town piers, steering round any land in the way
    const pts = HARBORS.map((h) => this.dockPoint(h));
    const from = prev ? pts.reduce((b, p) => (Phaser.Math.Distance.Between(p.x, p.y, prev.x, prev.y) < Phaser.Math.Distance.Between(b.x, b.y, prev.x, prev.y) ? p : b), pts[0]) : Phaser.Utils.Array.GetRandom(pts);
    let to = Phaser.Utils.Array.GetRandom(pts);
    while (to === from) to = Phaser.Utils.Array.GetRandom(pts);
    const route = seaRoute(from.x, from.y, to.x, to.y).slice();
    // a ship already at sea when you arrive starts somewhere along its leg
    const k = anywhere ? Math.floor(Math.random() * (route.length - 1)) : 0;
    const a0 = route[k], a1 = route[k + 1] ?? to;
    const u = anywhere ? Math.random() : 0;
    const start = { x: a0.x + (a1.x - a0.x) * u, y: a0.y + (a1.y - a0.y) * u };
    route.splice(0, k + 1);
    const next = route.shift() ?? to;
    const colors = [0x8e5a3c, 0x2c3e50, 0x7b241c, 0xf0e6d2];
    return {
      kind,
      path: route,
      x: start.x,
      y: start.y,
      tx: next.x,
      ty: next.y,
      speed: kind === 'ship' ? 25 + Math.random() * 15 : 110 + Math.random() * 60,
      color: Phaser.Utils.Array.GetRandom(colors),
    };
  }

  /** A plane hops from town to town, but only on legs its model can fly. */
  private newPlaneTraffic(anywhere: boolean, prev?: Traffic): Traffic {
    const ac = prev?.ac ?? Phaser.Utils.Array.GetRandom(['gull', 'gull', 'pelican', 'pelican', 'clipper']);
    const range = NPC_RANGE[ac];
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
    let from = prev ? HARBORS.reduce((best, h) => (dist(h, prev) < dist(best, prev) ? h : best), HARBORS[0]) : Phaser.Utils.Array.GetRandom(HARBORS);
    let legs = HARBORS.filter((h) => h !== from && dist(h, from) <= range);
    if (legs.length === 0) {
      from = HARBORS[0];
      legs = HARBORS.filter((h) => h !== from && dist(h, from) <= range);
    }
    const to = Phaser.Utils.Array.GetRandom(legs);
    const k = anywhere ? Math.random() : 0;
    const img = prev?.img ?? this.add.image(0, 0, planeIconKey(ac)).setDepth(9).setScale(0.5).setAlpha(0.95);
    return {
      kind: 'plane',
      ac,
      img,
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
      tx: to.x,
      ty: to.y,
      speed: (AIRCRAFT.find((a) => a.id === ac)?.value ?? 200) * 0.6,
      color: 0,
    };
  }

  private moveTraffic(dt: number) {
    const g = this.trafficGfx.clear();
    const move = !this.chartOpen;
    this.traffic = this.traffic.map((v) => {
      const d = Phaser.Math.Distance.Between(v.x, v.y, v.tx, v.ty);
      if (d < 20) {
        const nxt = v.path?.shift();
        if (nxt) {
          v.tx = nxt.x;
          v.ty = nxt.y;
        } else return this.newTraffic(v.kind, false, v);
      }
      const a = Phaser.Math.Angle.Between(v.x, v.y, v.tx, v.ty);
      if (move) {
        v.x += Math.cos(a) * v.speed * dt;
        v.y += Math.sin(a) * v.speed * dt;
      }
      if (v.img) v.img.setPosition(v.x, v.y).setRotation(a + Math.PI / 2);
      else this.drawTraffic(g, v, a);
      return v;
    });
  }

  private drawTraffic(g: Phaser.GameObjects.Graphics, v: { kind: 'ship' | 'plane'; x: number; y: number; color: number }, a: number) {
    const c = Math.cos(a), sn = Math.sin(a);
    const P = (fx: number, sy: number) => new Phaser.Math.Vector2(v.x + c * fx - sn * sy, v.y + sn * fx + c * sy);
    if (v.kind === 'ship') {
      // wake, then hull pointed at the bow, then a funnel or sail
      g.lineStyle(3, 0xffffff, 0.35);
      const w1 = P(-30, 0), w2 = P(-70, -12), w3 = P(-70, 12);
      g.lineBetween(w1.x, w1.y, w2.x, w2.y).lineBetween(w1.x, w1.y, w3.x, w3.y);
      g.fillStyle(v.color, 1).fillPoints([P(30, 0), P(14, -9), P(-26, -9), P(-26, 9), P(14, 9)], true);
      g.fillStyle(0xfdf6e3, 1).fillPoints([P(8, -5), P(-14, -5), P(-14, 5), P(8, 5)], true);
      const f = P(-4, 0);
      g.fillStyle(0x1b2631, 1).fillCircle(f.x, f.y, 4);
    } else {
      // little shadow offset on the water, then a tiny float plane
      const sh = { x: v.x + 18, y: v.y + 22 };
      g.fillStyle(0x000000, 0.15).fillEllipse(sh.x, sh.y, 40, 16);
      g.fillStyle(v.color, 1).fillPoints([P(22, -3), P(22, 3), P(-20, 2), P(-20, -2)], true);
      g.fillPoints([P(6, -34), P(14, -34), P(14, 34), P(6, 34)], true);
      g.fillPoints([P(-14, -11), P(-18, -11), P(-18, 11), P(-14, 11)], true);
    }
  }

  /** Warn once when the plane strays out toward the empty ocean at the map edge. */
  private checkEdge() {
    const m = 320;
    const near = this.s.x < m || this.s.y < m || this.s.x > WORLD_WIDTH - m || this.s.y > WORLD_HEIGHT - m;
    if (near && !this.nearEdge) toast('Open ocean ahead! There is nothing out there but water for a thousand miles. Turn back before your fuel runs dry.');
    this.nearEdge = near;
  }

  /** The wind changes day to day; tell the pilot when it swings round. */
  private checkWindShift() {
    const day = Math.floor(this.s.day);
    if (day === this.lastWindDay) return;
    this.lastWindDay = day;
    this.clearOldWrecks();
    pruneLeads(this.s);
    this.drawLeads();
    const el = document.getElementById('wind');
    toast(`A new day, and the weather turns. ${el?.textContent ?? ''}.`);
  }

  private discoverLandmarksNear(x: number, y: number, radius: number, announce: boolean) {
    for (const l of LANDMARKS) {
      if (this.s.landmarks.includes(l.id)) continue;
      if (Phaser.Math.Distance.Between(x, y, l.x, l.y) < radius) {
        this.s.landmarks.push(l.id);
        if (announce) {
          this.s.money += LANDMARK_BOUNTY;
          toast(`Charted ${l.name}. Survey bounty: $${LANDMARK_BOUNTY}.`);
        }
      }
    }
    for (const l of LANDMARKS) this.landmarkLabels.get(l.id)!.setVisible(this.s.landmarks.includes(l.id));
  }

  private checkChains() {
    for (const msg of checkChainVisits(this.s, this.s.x, this.s.y)) {
      toast(msg);
      save(this.s);
    }
  }

  /** Rumored marks: fly close to find out if there was anything there. */
  private checkLeads() {
    for (const l of [...this.s.leads]) {
      if (Phaser.Math.Distance.Between(this.s.x, this.s.y, l.x, l.y) > 240) continue;
      this.s.leads = this.s.leads.filter((x) => x !== l);
      if (!l.real) toast('Nothing here but open water. That rumor was a tall tale.');
      else if (l.kind === 'crate') {
        this.encounters.spawnCrateAt(l.x, l.y);
        toast('The rumor was true! A floating crate bobs in the swell. Fly over it to scoop it up.');
      } else toast('The rumor was true! Something stands out on the horizon.'); // landmark discovery handles the rest
      this.drawLeads();
      save(this.s);
    }
  }

  private drawLeads() {
    this.leadGfx.clear();
    for (const t of this.leadTexts) t.destroy();
    this.leadTexts = [];
    for (const l of this.s.leads) {
      this.leadGfx.lineStyle(10, 0xf4d03f, 0.8).strokeCircle(l.x, l.y, 150);
      this.leadGfx.lineStyle(5, 0xf4d03f, 0.5).strokeCircle(l.x, l.y, 230);
      this.leadTexts.push(this.add.text(l.x, l.y, '?', { fontFamily: 'Georgia, serif', fontSize: '170px', color: '#f4d03f', stroke: '#3a2617', strokeThickness: 14 }).setOrigin(0.5).setDepth(14));
    }
  }

  private checkMissingShip() {
    const q = QUESTS.find((x) => x.id === this.s.activeQuest);
    if (!q) return;
    if (Phaser.Math.Distance.Between(this.s.x, this.s.y, q.x, q.y) < FIND_RADIUS) {
      this.s.activeQuest = null;
      this.s.doneQuests.push(q.id);
      this.s.foundDay[q.id] = this.s.day;
      this.s.money += q.reward;
      this.drawWreck(q.id);
      toast(`You found ${q.ship}! The crew is safe. Reward: $${q.reward}.`);
      save(this.s);
    }
  }

  /** Fade to the side view of the town's docks; the sea map sleeps until you take off. */
  private openHarbor(id: string, fade = true) {
    const data: DocksData = {
      s: this.s,
      harborId: id,
      onChange: () => {
        updateHud(this.s);
        save(this.s);
      },
      onLeave: () => {
        this.scene.stop('Docks');
        this.scene.wake();
        document.body.classList.remove('in-docks');
        bakePlayerIcons(this, paintOf(this.s)); // in case of a new paint job
        this.plane.setTexture(playerIconKey(aircraft(this.s).id)); // in case a new aircraft was bought
        this.updateRange();
        this.drawLeads(); // the tavern may have told you about somewhere new
        this.range.setVisible(false);
        this.updateHeadingReadout();
        this.cameras.main.resetFX();
        this.cameras.main.fadeIn(300);
        toast(this.s.fuel < 0.5 ? 'Your tank is empty! Tap the town and fill up at the fuel dock first.' : 'Tap a town or open water to fly there.');
      },
      onChart: () => {
        this.scene.stop('Docks');
        document.body.classList.remove('in-docks');
        this.scene.wake(undefined, { chart: true });
        this.cameras.main.resetFX();
      },
      onWait: () => {
        this.s.day = Math.floor(this.s.day) + 1;
        this.moveStorms(1);
        this.drawPlumes();
        recoverPrices(this.s);
        noteAllPrices(this.s, id, false);
        const settled = settleDays(this.s);
        if (settled) toast(settled);
        updateHud(this.s);
        save(this.s);
      },
      onReset: () => {
        this.scene.stop('Docks');
        document.body.classList.remove('in-docks');
        resetSave();
        this.s = newGame();
        save(this.s);
        this.scene.wake();
        this.scene.restart();
      },
    };
    const go = () => {
      document.body.classList.add('in-docks');
      this.scene.launch('Docks', data);
      this.scene.sleep();
    };
    if (fade) {
      this.cameras.main.fadeOut(350);
      this.cameras.main.once('camerafadeoutcomplete', go);
    } else go();
  }

  // ---- fog of war ----

  private createFog() {
    // soft round brush used to erase the fog
    const size = 128;
    const tex = this.textures.createCanvas('fogBrush', size, size)!;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
    this.brush = this.make.image({ key: 'fogBrush', add: false });

    this.fog = this.add
      .renderTexture(0, 0, WORLD_WIDTH / FOG_RES, WORLD_HEIGHT / FOG_RES)
      .setOrigin(0, 0)
      .setScale(FOG_RES)
      .setDepth(10);
    this.fog.fill(0x0d2a3d, 1);

    // starting cities are always visible
    for (const h of HARBORS.filter((x) => x.startsKnown)) this.eraseFog(h.x, h.y, START_REVEAL_RADIUS);
    for (const [x, y] of this.s.revealed) this.eraseFog(x, y, this.revealRadius());
    this.eraseFog(this.s.x, this.s.y, REVEAL_RADIUS);
    this.fog.render(); // Phaser 4 batches texture drawing until render() is called
  }

  private eraseFog(x: number, y: number, radius: number) {
    const scale = (radius * 2) / FOG_RES / this.brush.width;
    this.brush.setScale(scale);
    this.fog.erase(this.brush, x / FOG_RES, y / FOG_RES);
  }

  private revealRadius() {
    return REVEAL_RADIUS * (this.s.crew.includes('navigator') ? 1.6 : 1) * sightBonus(this.s);
  }

  private revealAroundPlane() {
    this.eraseFog(this.s.x, this.s.y, this.revealRadius());
    const last = this.s.revealed[this.s.revealed.length - 1];
    if (!last || Phaser.Math.Distance.Between(last[0], last[1], this.s.x, this.s.y) > REVEAL_STEP) {
      this.s.revealed.push([Math.round(this.s.x), Math.round(this.s.y)]);
    }
    this.fog.render();
  }

  // ---- drawing ----

  private drawSea() {
    const g = this.add.graphics();
    g.fillStyle(SEA).fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    const rnd = new Phaser.Math.RandomDataGenerator(['sea']);
    // soft patches of lighter and darker water so the ocean isn't flat
    for (let i = 0; i < 70; i++) {
      g.fillStyle(rnd.frac() < 0.5 ? 0x2980b9 : 0x1a5f8f, 0.25);
      g.fillEllipse(rnd.between(380, WORLD_WIDTH - 380), rnd.between(220, WORLD_HEIGHT - 220), rnd.between(300, 700), rnd.between(160, 380));
    }
    // soft mottled texture over the whole sea, tiled
    if (!this.textures.exists('seaNoise')) {
      const N = 512;
      const tex = this.textures.createCanvas('seaNoise', N, N)!;
      const ctx = tex.getContext();
      ctx.filter = 'blur(14px)';
      const nr = new Phaser.Math.RandomDataGenerator(['noise']);
      for (let i = 0; i < 260; i++) {
        const x = nr.frac() * N, y = nr.frac() * N, r = 20 + nr.frac() * 70;
        ctx.fillStyle = nr.frac() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,20,50,0.09)';
        for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { ctx.beginPath(); ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.filter = 'none';
      // faint ripple streaks
      for (let i = 0; i < 90; i++) {
        const x = nr.frac() * N, y = nr.frac() * N, l = 10 + nr.frac() * 26;
        ctx.strokeStyle = 'rgba(214,234,248,0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + l / 2, y - 4, x + l, y); ctx.stroke();
      }
      tex.refresh();
    }
    this.add.tileSprite(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 'seaNoise').setOrigin(0, 0).setTileScale(2.2).setAlpha(0.8);
    // short wave crests in two sizes
    for (let i = 0; i < 700; i++) {
      const x = rnd.between(40, WORLD_WIDTH - 40);
      const y = rnd.between(40, WORLD_HEIGHT - 40);
      const r = rnd.between(14, 30);
      g.lineStyle(r > 22 ? 4 : 3, 0xd6eaf8, r > 22 ? 0.3 : 0.2);
      g.beginPath();
      g.arc(x, y, r, Math.PI * 1.3, Math.PI * 1.7);
      g.strokePath();
    }
  }

  /** Lagoon, sand and jungle layers for an island outline. */
  private paintIsland(g: Phaser.GameObjects.Graphics, pts: Phaser.Math.Vector2[]) {
    g.lineStyle(190, 0x48c9b0, 0.1).strokePoints(pts, true); // reef edge
    g.lineStyle(150, 0x48c9b0, 0.16).strokePoints(pts, true); // outer shallows
    g.lineStyle(80, 0x76d7c4, 0.35).strokePoints(pts, true); // lagoon
    // coral heads scattered through the shallows
    const rnd = new Phaser.Math.RandomDataGenerator([`${pts[0].x},${pts[0].y}`]);
    for (let k = 0; k < pts.length; k += 2) {
      const p = pts[k], q = pts[(k + 1) % pts.length];
      const nx = -(q.y - p.y), ny = q.x - p.x;
      const l = Math.hypot(nx, ny) || 1;
      const off = 45 + rnd.frac() * 40;
      for (const side of [1, -1]) {
        const cx = p.x + (nx / l) * off * side, cy = p.y + (ny / l) * off * side;
        if (rnd.frac() < 0.5) g.fillStyle(rnd.pick([0x1abc9c, 0x16a085, 0xe8a87c]), 0.45).fillCircle(cx, cy, 4 + rnd.frac() * 7);
      }
    }
    // white surf line just off the beach
    g.lineStyle(4, 0xffffff, 0.55).strokePoints(pts.map((p, k) => {
      const q = pts[(k + 1) % pts.length];
      const nx = -(q.y - p.y), ny = q.x - p.x, l = Math.hypot(nx, ny) || 1;
      return new Phaser.Math.Vector2(p.x - (nx / l) * 22, p.y - (ny / l) * 22);
    }), true);
    g.lineStyle(26, 0xfdebd0, 1).strokePoints(pts, true); // surf and beach
    g.lineStyle(10, 0xe6c99a, 0.9).strokePoints(pts, true); // wet sand
    g.fillStyle(0xf5deb3).fillPoints(pts, true);
    g.lineStyle(2, 0xb7955f, 0.6).strokePoints(pts, true); // tide line
  }

  private ellipsePoints(x: number, y: number, w: number, h: number, n = 40) {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push(new Phaser.Math.Vector2(x + (Math.cos(a) * w) / 2, y + (Math.sin(a) * h) / 2));
    }
    return pts;
  }

  /** Clumps of jungle and palms scattered over land, keeping clear of the beach. */
  private paintJungle(g: Phaser.GameObjects.Graphics, inside: (x: number, y: number) => boolean, box: { x: number; y: number; w: number; h: number }, count: number, seed: string) {
    const rnd = new Phaser.Math.RandomDataGenerator([seed]);
    const greens = [0x1e8449, 0x239b56, 0x28b463, 0x186a3b, 0x2e8b57];
    // grass and scrub inland, so only the coast is sand: soft-edged stamps, no hard circles
    if (!this.textures.exists('softBlob')) {
      const tex = this.textures.createCanvas('softBlob', 128, 128)!;
      const ctx = tex.getContext();
      const grd = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.55, 'rgba(255,255,255,0.7)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 128, 128);
      tex.refresh();
    }
    for (let i = 0; i < count * 0.7; i++) {
      const x = box.x + rnd.frac() * box.w, y = box.y + rnd.frac() * box.h;
      if (!inside(x, y)) continue;
      this.add.image(x, y, 'softBlob').setTint(rnd.pick([0x7aa356, 0x6b9a4b, 0x88b062, 0x5f8d43])).setAlpha(0.55).setScale(rnd.between(14, 26) / 10);
    }
    for (let i = 0; i < count * 0.12; i++) {
      const x = box.x + rnd.frac() * box.w, y = box.y + rnd.frac() * box.h;
      if (!inside(x, y)) continue;
      this.add.image(x, y, 'softBlob').setTint(0xc9a66b).setAlpha(0.35).setScale(rnd.between(5, 10) / 10, rnd.between(3, 5) / 10); // bare earth
    }
    g = this.add.graphics(); // trees go on top of the grass
    for (let i = 0; i < count; i++) {
      const x = box.x + rnd.frac() * box.w;
      const y = box.y + rnd.frac() * box.h;
      if (!inside(x, y)) continue;
      const r = rnd.between(18, 46);
      g.fillStyle(0x0b3d2e, 0.3).fillCircle(x + r * 0.3, y + r * 0.35, r * 1.02); // shadow on the ground
      const col = greens[i % greens.length];
      // a tree crown built from a few lumpy lobes, shaded from the upper left sun
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i;
        g.fillStyle(col, 1).fillCircle(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.42, r * 0.62);
      }
      g.fillStyle(col, 1).fillCircle(x, y, r * 0.7);
      g.fillStyle(0x0e4d2a, 0.35).fillCircle(x + r * 0.22, y + r * 0.25, r * 0.7); // shaded side
      g.fillStyle(0x7bdc94, 0.35).fillCircle(x - r * 0.28, y - r * 0.3, r * 0.42); // sunlit side
      g.fillStyle(0xd5f5e3, 0.25).fillCircle(x - r * 0.38, y - r * 0.4, r * 0.16); // glint
      if (i % 7 === 0) {
        // a palm crown seen from above
        g.lineStyle(4, 0x1e8449, 0.95);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + i;
          g.lineBetween(x + r + 10, y, x + r + 10 + Math.cos(a) * 20, y + Math.sin(a) * 20);
        }
        g.fillStyle(0x6e4b2a).fillCircle(x + r + 10, y, 3);
      }
      if (i % 11 === 0) g.fillStyle(0x95a5a6, 0.9).fillEllipse(x - r - 8, y + 6, 14, 9).fillStyle(0xbdc3c7).fillEllipse(x - r - 10, y + 4, 8, 5); // a rock
    }
  }

  private drawLand() {
    const g = this.add.graphics();

    // Crescent: the outer circle's arc that lies outside the inner circle, then the inner circle's
    // arc that lies inside the outer one, joined at the two points where the circles cross.
    const { outer: o, inner: n } = CRESCENT;
    const d = Phaser.Math.Distance.Between(o.x, o.y, n.x, n.y);
    const phi = Math.atan2(n.y - o.y, n.x - o.x); // direction from outer centre to inner centre
    const a = (o.r * o.r - n.r * n.r + d * d) / (2 * d);
    const h = Math.sqrt(o.r * o.r - a * a);
    const alpha = Math.atan2(h, a); // crossing points seen from outer centre: phi +/- alpha
    const beta = Math.atan2(h, a - d); // crossing points seen from inner centre: phi +/- beta
    const pts: Phaser.Math.Vector2[] = [];
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const t = phi + alpha + ((2 * Math.PI - 2 * alpha) * i) / steps;
      pts.push(new Phaser.Math.Vector2(o.x + Math.cos(t) * o.r, o.y + Math.sin(t) * o.r));
    }
    for (let i = 0; i <= steps; i++) {
      const t = phi - beta - ((2 * Math.PI - 2 * beta) * i) / steps;
      pts.push(new Phaser.Math.Vector2(n.x + Math.cos(t) * n.r, n.y + Math.sin(t) * n.r));
    }
    this.paintIsland(g, pts);
    const inCrescent = (x: number, y: number) =>
      Phaser.Math.Distance.Between(x, y, o.x, o.y) < o.r - 60 && Phaser.Math.Distance.Between(x, y, n.x, n.y) > n.r + 60;
    this.paintJungle(g, inCrescent, { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 }, 900, 'crescent');

    for (const i of ISLETS) {
      this.paintIsland(g, this.ellipsePoints(i.x, i.y, i.w, i.h));
      if (i.w > 70 || i.h > 70) {
        g.fillStyle(0x239b56).fillEllipse(i.x, i.y, i.w * 0.55, i.h * 0.55);
      } else {
        g.fillStyle(0x239b56).fillCircle(i.x, i.y, Math.min(i.w, i.h) * 0.22);
      }
    }
  }

  private drawLandmark(l: LandmarkDef) {
    const g = this.add.graphics();
    if (l.island) {
      this.paintIsland(g, this.ellipsePoints(l.x, l.y, l.island.w, l.island.h));
      g.fillStyle(0x239b56).fillEllipse(l.x, l.y + 10, l.island.w * 0.7, l.island.h * 0.5);
    }
    switch (l.kind) {
      case 'lighthouse': {
        const O = 0x2b2118;
        g.fillStyle(0x000000, 0.25).fillEllipse(l.x + 16, l.y + 4, 46, 14); // shadow
        g.fillStyle(0x95a5a6).fillEllipse(l.x, l.y + 2, 40, 14).lineStyle(2, O).strokeEllipse(l.x, l.y + 2, 40, 14); // rock base
        const tower = [new Phaser.Math.Vector2(l.x - 13, l.y), new Phaser.Math.Vector2(l.x - 8, l.y - 56), new Phaser.Math.Vector2(l.x + 8, l.y - 56), new Phaser.Math.Vector2(l.x + 13, l.y)];
        g.fillStyle(0xfdfefe).fillPoints(tower, true);
        g.fillStyle(0xc0392b).fillRect(l.x - 11, l.y - 22, 22, 9).fillRect(l.x - 9, l.y - 44, 18, 8);
        g.fillStyle(0x000000, 0.18).fillRect(l.x + 2, l.y - 56, 10, 56); // shaded side
        g.lineStyle(2, O).strokePoints(tower, true);
        g.fillStyle(0x2c3e50).fillRect(l.x - 11, l.y - 60, 22, 5);
        g.fillStyle(0xf9e79f).fillRect(l.x - 7, l.y - 70, 14, 10).lineStyle(2, O).strokeRect(l.x - 7, l.y - 70, 14, 10);
        g.fillStyle(0xc0392b).fillTriangle(l.x - 10, l.y - 70, l.x + 10, l.y - 70, l.x, l.y - 82).lineStyle(2, O).strokeTriangle(l.x - 10, l.y - 70, l.x + 10, l.y - 70, l.x, l.y - 82);
        g.fillStyle(0xf9e79f, 0.22).fillCircle(l.x, l.y - 65, 42);
        g.fillStyle(0xf9e79f, 0.3).fillCircle(l.x, l.y - 65, 22);
        break;
      }
      case 'volcano':
        {
          const O = 0x2b2118;
          const V = (x: number, y: number) => new Phaser.Math.Vector2(l.x + x, l.y + y);
          const cone = [V(-72, 24), V(-30, -40), V(-14, -62), V(14, -62), V(30, -40), V(72, 24)];
          g.fillStyle(0x000000, 0.25).fillEllipse(l.x + 20, l.y + 26, 150, 26);
          g.fillStyle(0x8d6e63).fillPoints(cone, true);
          g.fillStyle(0x5d4037, 0.6).fillPoints([V(0, -62), V(14, -62), V(30, -40), V(72, 24), V(10, 24)], true); // shaded flank
          g.fillStyle(0xbcaaa4, 0.5).fillPoints([V(-14, -62), V(-6, -62), V(-40, 24), V(-72, 24), V(-30, -40)], true); // sunlit flank
          g.lineStyle(2, 0x4e342e, 0.6);
          for (const dx of [-40, -18, 6, 30]) g.lineBetween(l.x + dx * 0.3, l.y - 58, l.x + dx, l.y + 20); // gullies
          g.fillStyle(0xd35400).fillPoints([V(-12, -62), V(-4, -40), V(2, -50), V(8, -30), V(12, -62)], true); // lava
          g.fillStyle(0xf5b041, 0.8).fillEllipse(l.x, l.y - 62, 26, 7); // glowing crater
          g.lineStyle(2.5, O).strokePoints(cone, true);
        }
        g.fillStyle(0xbdc3c7, 0.7).fillCircle(l.x + 8, l.y - 96, 20).fillCircle(l.x + 26, l.y - 128, 26).fillCircle(l.x + 50, l.y - 166, 32);
        break;
      case 'reef': {
        const rnd = new Phaser.Math.RandomDataGenerator([l.id]);
        g.fillStyle(0x48c9b0, 0.55);
        for (let i = 0; i < 9; i++) g.fillEllipse(l.x + rnd.between(-110, 110), l.y + rnd.between(-60, 60), rnd.between(40, 90), rnd.between(20, 40));
        g.fillStyle(0xfdf6e3, 0.6);
        for (let i = 0; i < 14; i++) g.fillCircle(l.x + rnd.between(-120, 120), l.y + rnd.between(-60, 60), 5);
        break;
      }
      case 'rocks':
      case 'region':
        break;
    }
    const italic = { fontFamily: 'Georgia, serif', fontStyle: 'italic', fontSize: l.kind === 'region' ? '52px' : '38px', color: '#fdf6e3' };
    const yOff = l.kind === 'region' ? 0 : l.island ? l.island.h / 2 + 8 : 30;
    const label = this.add.text(l.x, l.y + yOff, l.name, italic).setOrigin(0.5, 0).setAlpha(0.85).setShadow(3, 3, '#0b3d5c', 6);
    this.landmarkLabels.set(l.id, label);
  }

  private drawWreck(questId: string) {
    const q = QUESTS.find((x) => x.id === questId);
    const found = this.s.foundDay[questId];
    if (!q || found === undefined || this.s.day - found >= WRECK_DAYS) return;
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillEllipse(q.x + 6, q.y + 8, 84, 30);
    g.fillStyle(0x48c9b0, 0.35).fillEllipse(q.x, q.y + 4, 110, 44); // stirred-up shallows
    const hullPts = [[-40, -6], [30, -12], [44, 0], [30, 12], [-40, 8]].map(([x, y]) => new Phaser.Math.Vector2(q.x + x * Math.cos(0.4) - y * Math.sin(0.4), q.y + x * Math.sin(0.4) + y * Math.cos(0.4)));
    g.fillStyle(0x8d5a3b).fillPoints(hullPts, true).lineStyle(3, 0x2b2118).strokePoints(hullPts, true);
    g.fillStyle(0xe67e22).fillCircle(q.x - 6, q.y - 2, 5);
    g.lineStyle(5, 0x5d4037).lineBetween(q.x - 4, q.y - 2, q.x + 18, q.y - 30);
    g.fillStyle(0xf6efdc, 0.9).fillTriangle(q.x + 18, q.y - 30, q.x + 30, q.y - 12, q.x + 8, q.y - 14); // torn sail
    g.lineStyle(2, 0xffffff, 0.6).strokeEllipse(q.x, q.y + 4, 100, 36);
    const c = this.add.container(0, 0, [g]).setName(questId);
    this.wrecks.add(c);
  }

  /** Found ships are towed home a few days after you find them. */
  private clearOldWrecks() {
    for (const c of [...this.wrecks.list] as Phaser.GameObjects.Container[]) {
      const found = this.s.foundDay[c.name];
      if (found === undefined || this.s.day - found >= WRECK_DAYS) {
        this.tweens.add({ targets: c, alpha: 0, duration: 1500, onComplete: () => c.destroy() });
      }
    }
  }

  private drawHarbor(h: HarborDef) {
    const g = this.add.graphics();
    // find the nearest open water: the pier points that way, houses sit inland
    let best = { a: 0, d: 9999 };
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      for (let d = 0; d < 400; d += 6) {
        if (!isLand(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d)) {
          if (d < best.d) best = { a, d };
          break;
        }
      }
    }
    const ux = Math.cos(best.a), uy = Math.sin(best.a);
    const shore = { x: h.x + ux * best.d, y: h.y + uy * best.d };
    // pier: from a few units inland out over the water, with a boat moored alongside
    const p0 = { x: shore.x - ux * 8, y: shore.y - uy * 8 };
    const p1 = { x: shore.x + ux * 80, y: shore.y + uy * 80 };
    g.lineStyle(18, 0x000000, 0.2).lineBetween(p0.x + 5, p0.y + 6, p1.x + 5, p1.y + 6); // shadow on the water
    g.lineStyle(16, 0x3a2617).lineBetween(p0.x, p0.y, p1.x, p1.y);
    g.lineStyle(12, 0x9b7250).lineBetween(p0.x, p0.y, p1.x, p1.y);
    g.lineStyle(20, 0x3a2617).lineBetween(p1.x - uy * 19, p1.y + ux * 19, p1.x + uy * 19, p1.y - ux * 19);
    g.lineStyle(15, 0x9b7250).lineBetween(p1.x - uy * 18, p1.y + ux * 18, p1.x + uy * 18, p1.y - ux * 18);
    g.lineStyle(1.5, 0x5d3d26, 0.8); // planks across the pier
    for (let k = 0; k < 90; k += 6) {
      const q = { x: p0.x + ux * k, y: p0.y + uy * k };
      g.lineBetween(q.x - uy * 6, q.y + ux * 6, q.x + uy * 6, q.y - ux * 6);
    }
    g.fillStyle(0x4a2f1b);
    for (let k = 1; k <= 4; k++) {
      const q = { x: shore.x + ux * k * 18, y: shore.y + uy * k * 18 };
      g.fillCircle(q.x - uy * 7, q.y + ux * 7, 2.5).fillCircle(q.x + uy * 7, q.y - ux * 7, 2.5);
    }
    const boat = { x: shore.x + ux * 50 + uy * 16, y: shore.y + uy * 50 - ux * 16 };
    // seaplanes tie up just past the end of the pier, on the water
    this.dockPoints.set(h.id, { x: shore.x + ux * 110, y: shore.y + uy * 110 });
    {
      // a small dinghy moored alongside, pointing along the pier
      const a = Math.atan2(uy, ux);
      const pts = [[-14, -6], [10, -6], [18, 0], [10, 6], [-14, 6]].map(([px, py]) => new Phaser.Math.Vector2(boat.x + px * Math.cos(a) - py * Math.sin(a), boat.y + px * Math.sin(a) + py * Math.cos(a)));
      g.fillStyle(0x000000, 0.2).fillEllipse(boat.x + 3, boat.y + 4, 34, 14);
      g.fillStyle(0xfdf6e3).fillPoints(pts, true).lineStyle(2, 0x2b2118).strokePoints(pts, true);
      g.fillStyle(0x6e4b2a).fillCircle(boat.x, boat.y, 3);
    }
    // houses: only on land squares near the town, the closest to the shore first
    const spots: { x: number; y: number; d: number }[] = [];
    for (let dx = -70; dx <= 70; dx += 26) {
      for (let dy = -60; dy <= 60; dy += 24) {
        const x = h.x - ux * 20 + dx, y = h.y - uy * 20 + dy;
        const ok = [[0, 0], [12, 0], [-12, 0], [0, 10], [0, -10]].every(([ox, oy]) => isLand(x + ox, y + oy));
        if (ok) spots.push({ x, y, d: Math.hypot(x - h.x, y - h.y) });
      }
    }
    spots.sort((a, b) => a.d - b.d);
    const O = 0x2b2118;
    const walls = [0xfdfefe, 0xf6e7c8, 0xe8d8b8, 0xfdf2e0];
    const roofs = [0xc0392b, 0xd35400, 0xa04000, 0xb03a2e];
    spots.slice(0, 7).forEach((sp, i) => {
      const x = sp.x - 11, y = sp.y - 6, w = 22, hh = 15;
      g.fillStyle(0x000000, 0.25).fillEllipse(x + w / 2 + 6, y + hh + 2, w + 14, 9); // shadow
      g.fillStyle(walls[i % 4]).fillRect(x, y, w, hh);
      g.fillStyle(0x000000, 0.15).fillRect(x + w * 0.6, y, w * 0.4, hh); // shaded side
      g.fillStyle(0x5a3b25).fillRect(x + 4, y + 6, 5, 9); // door
      g.fillStyle(0xf9e79f).fillRect(x + 13, y + 5, 5, 4); // lit window
      g.lineStyle(1.5, O).strokeRect(x, y, w, hh);
      const roof = roofs[i % 4];
      g.fillStyle(roof).fillTriangle(x - 4, y + 1, x + w + 4, y + 1, x + w / 2, y - 13);
      g.fillStyle(0x000000, 0.22).fillTriangle(x + w / 2, y - 13, x + w + 4, y + 1, x + w / 2, y + 1); // far roof slope
      g.lineStyle(1.5, O).strokeTriangle(x - 4, y + 1, x + w + 4, y + 1, x + w / 2, y - 13);
    });
    // flagpole in the town's colour so it matches the chart
    const f = spots[spots.length > 1 ? 1 : 0] ?? { x: h.x, y: h.y };
    g.fillStyle(0x2c3e50).fillRect(f.x - 2, f.y - 50, 3, 40);
    g.fillStyle(h.color).fillTriangle(f.x + 1, f.y - 50, f.x + 1, f.y - 32, f.x + 28, f.y - 41);
    const label = this.add
      .text(h.x, h.y + 34, h.name, { fontFamily: 'Georgia, serif', fontSize: '44px', color: '#fdf6e3' })
      .setOrigin(0.5, 0)
      .setShadow(3, 3, '#0b3d5c', 6);
    this.harborLabels.set(h.id, label);
  }

  private refreshHarbors() {
    for (const h of HARBORS) this.harborLabels.get(h.id)!.setVisible(this.s.known.includes(h.id));
  }

  private updateRange() {
    const r = this.s.fuel / fuelNeeded(this.s, 1);
    this.range.setPosition(this.s.x, this.s.y).setRadius(r);
  }

  private drawRoute() {
    this.route.clear();
    if (!this.target) return;
    // a ring and cross where you'll stop
    if (!this.target.harbor) {
      this.route.lineStyle(5, 0xfdf6e3, 0.9).strokeCircle(this.target.x, this.target.y, 26);
      this.route.lineBetween(this.target.x - 14, this.target.y - 14, this.target.x + 14, this.target.y + 14);
      this.route.lineBetween(this.target.x - 14, this.target.y + 14, this.target.x + 14, this.target.y - 14);
    }
    this.route.lineStyle(6, 0xfdf6e3, 0.6);
    this.route.lineBetween(this.s.x, this.s.y, this.target.x, this.target.y);
  }

  private minZoom() {
    const { width, height } = this.scale;
    return Math.max(width / WORLD_WIDTH, height / WORLD_HEIGHT); // never show past the edge of the world
  }

  private fitCamera() {
    const cam = this.cameras.main;
    if (this.chartOpen) {
      const { width, height } = this.scale;
      cam.removeBounds();
      cam.setZoom(Math.min(width / WORLD_WIDTH, (height - 90) / WORLD_HEIGHT)); // whole chart on screen
      cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
    } else {
      cam.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      cam.setZoom(FLY_ZOOM);
      cam.startFollow(this.plane, true, 0.12, 0.12);
    }
  }

  /** The big chart: zoomed right out, flight paused, drag to look around. */
  private toggleChart(open: boolean) {
    if (!open && this.s.dockedAt && !this.target) {
      // looked at the chart from the docks: go back there
      this.chartOpen = false;
      document.body.classList.remove('chart-open');
      this.clearChartNotes();
      this.clearIntelMarks();
      this.drawStorms();
      this.drawPlumes();
      this.plane.setScale(0.7);
      this.range.setVisible(false);
      for (const t of this.harborLabels.values()) t.setScale(1);
      for (const t of this.landmarkLabels.values()) t.setScale(1);
      this.fitCamera();
      this.openHarbor(this.s.dockedAt, false);
      return;
    }
    this.chartOpen = open;
    if (open) this.drawChartNotes();
    else this.clearChartNotes();
    this.drawStorms();
    this.drawPlumes();
    if (open) this.drawIntelMarks();
    else this.clearIntelMarks();
    document.body.classList.toggle('chart-open', open);
    const cam = this.cameras.main;
    if (open) cam.stopFollow();
    this.plane.setScale(open ? 2.2 : 0.7);
    this.range.setVisible(open);
    this.updateRange();
    for (const t of this.harborLabels.values()) t.setScale(open ? 1.8 : 1);
    for (const t of this.landmarkLabels.values()) t.setScale(open ? 1.6 : 1);
    this.fitCamera();
  }
}

