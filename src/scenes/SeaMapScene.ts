import Phaser from 'phaser';
import {
  CRESCENT,
  DISCOVER_RADIUS,
  FIND_RADIUS,
  HARBORS,
  HarborDef,
  ISLETS,
  LANDMARKS,
  LandmarkDef,
  PLANE,
  QUESTS,
  REVEAL_RADIUS,
  START_REVEAL_RADIUS,
  TOW_FEE,
  STORM_COUNT,
  STORM_DRIFT,
  STORM_SPEED_FACTOR,
  STORM_WEAR_FACTOR,
  TOWN_BOUNTY,
  LANDMARK_BOUNTY,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../data';
import { shipProgress, settleDays, GameState, aircraft, fuelNeeded, wear, load, newGame, recoverPrices, resetSave, save } from '../state';
import { toast, updateHud } from '../ui';
import { DocksData } from './DocksScene';
import { EVENT_CHECK_EVERY, rollEvent, showEvent } from '../events';
import { DAYS_PER_UNIT, deliverContracts } from '../contracts';
import { createPlaneIcons, planeIconKey } from '../planeIcons';

// Top-down sea chart under fog. Tap a town (or open water) to fly there; the fog clears as you fly.
// Everything is placeholder shapes until real art arrives.

const SEA = 0x1d6fa3;
const LAND = 0xe9d8a6;
const LAND_EDGE = 0xa9915a;
const HARBOR_TAP_RADIUS = 110;
const TAP_SLOP = 12;
const FLY_ZOOM = 1; // the normal flying view is close in; open the chart to see the whole sea // pixels a finger can move and still count as a tap rather than a drag
const FOG_RES = 8; // fog texture is 1/8 of world size, which also gives it soft edges
const REVEAL_STEP = 140; // record a revealed point every this many units flown

interface Target {
  x: number;
  y: number;
  harbor: HarborDef | null;
}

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
  private chartOpen = false;
  private eventOpen = false;
  private sinceEvent = 0;
  private stormGfx!: Phaser.GameObjects.Graphics;
  private inStorm = false;
  private shipGfx!: Phaser.GameObjects.Graphics;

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

    this.route = this.add.graphics().setDepth(11);
    this.range = this.add.circle(0, 0, 10).setStrokeStyle(6, 0xfdf6e3, 0.35).setDepth(11);
    createPlaneIcons(this);
    this.plane = this.add.image(this.s.x, this.s.y, planeIconKey(aircraft(this.s).id)).setDepth(12).setScale(0.7);

    this.createFog();
    this.stormGfx = this.add.graphics().setDepth(11);
    this.shipGfx = this.add.graphics().setDepth(9);
    this.drawShips();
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
    updateHud(this.s);
    this.updateRange();
    this.range.setVisible(false);
    this.updateHeadingReadout();
    if (this.s.dockedAt) this.time.delayedCall(0, () => this.openHarbor(this.s.dockedAt!, false));
    save(this.s);
  }

  update(_time: number, deltaMs: number) {
    if (!this.target || this.chartOpen || this.eventOpen) return;
    const dt = deltaMs / 1000;
    const dist = Phaser.Math.Distance.Between(this.s.x, this.s.y, this.target.x, this.target.y);
    const storm = this.stormAt(this.s.x, this.s.y);
    if (storm && !this.inStorm) toast('Into the storm! Rough air slows you down and batters the plane.');
    this.inStorm = !!storm;
    const speed = aircraft(this.s).value * (storm ? STORM_SPEED_FACTOR : 1);
    const step = Math.min(dist, speed * dt);

    if (step > 0) {
      const a = Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y);
      this.s.x += Math.cos(a) * step;
      this.s.y += Math.sin(a) * step;
      this.s.fuel = Math.max(0, this.s.fuel - fuelNeeded(this.s, step));
      wear(this.s, step * (storm ? STORM_WEAR_FACTOR : 1));
      const days = step * DAYS_PER_UNIT;
      this.s.day += days;
      this.moveStorms(days);
      this.drawShips();
      this.maybeEvent(step);
      this.plane.setPosition(this.s.x, this.s.y);
      this.drawRoute();
      this.revealAroundPlane();
      this.checkDiscoveries();
      this.discoverLandmarksNear(this.s.x, this.s.y, this.revealRadius(), true);
      this.checkMissingShip();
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
      if (this.dragStart && !this.dragging) this.onTap(p.worldX, p.worldY);
      this.dragStart = null;
    });
    // mouse wheel zoom on PC
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      if (this.chartOpen) cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), 0.08, 1));
    });
  }

  private onTap(wx: number, wy: number) {
    if (this.chartOpen) return;

    const harbor = HARBORS.find(
      (h) => this.s.known.includes(h.id) && Phaser.Math.Distance.Between(wx, wy, h.x, h.y) < HARBOR_TAP_RADIUS,
    );
    if (harbor && harbor.id === this.s.dockedAt && !this.target) {
      this.openHarbor(harbor.id);
      return;
    }
    if (this.s.fuel <= 0) return;

    let tx = harbor ? harbor.x : wx;
    let ty = harbor ? harbor.y : wy;
    if (!harbor) {
      // Open water: set a heading and keep flying that way to the edge of the chart.
      const a = Phaser.Math.Angle.Between(this.s.x, this.s.y, wx, wy);
      const far = WORLD_WIDTH * 2;
      tx = Phaser.Math.Clamp(this.s.x + Math.cos(a) * far, 0, WORLD_WIDTH);
      ty = Phaser.Math.Clamp(this.s.y + Math.sin(a) * far, 0, WORLD_HEIGHT);
      // clamp along the line, not per axis, so the heading stays true
      const tMax = Math.min(
        Math.cos(a) > 0 ? (WORLD_WIDTH - this.s.x) / Math.cos(a) : Math.cos(a) < 0 ? -this.s.x / Math.cos(a) : Infinity,
        Math.sin(a) > 0 ? (WORLD_HEIGHT - this.s.y) / Math.sin(a) : Math.sin(a) < 0 ? -this.s.y / Math.sin(a) : Infinity,
      );
      tx = this.s.x + Math.cos(a) * tMax;
      ty = this.s.y + Math.sin(a) * tMax;
    }

    this.target = { x: tx, y: ty, harbor: harbor ?? null };
    this.s.dockedAt = null;
    this.plane.rotation = Phaser.Math.Angle.Between(this.s.x, this.s.y, tx, ty) + Math.PI / 2;
    this.updateHeadingReadout();
    this.drawRoute();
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
    el.textContent = `Heading ${names[Math.round(deg / 45) % 8]} (${Math.round(deg)}°)${dest}`;
  }

  private arrive() {
    const t = this.target!;
    this.target = null;
    this.route.clear();
    if (t.harbor) {
      this.dock(t.harbor.id);
    } else if (this.s.fuel <= 0.01) {
      this.towHome();
    } else {
      toast('You set down on the water at the edge of the chart.');
    }
    this.updateHeadingReadout();
    this.updateRange();
    updateHud(this.s);
    save(this.s);
  }

  private dock(id: string) {
    this.s.dockedAt = id;
    recoverPrices(this.s);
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
    this.s.day += 1; // a slow tow
    this.s.x = nearest.x;
    this.s.y = nearest.y;
    this.plane.setPosition(nearest.x, nearest.y);
    toast(`Out of fuel! A fishing boat tows you to ${nearest.name} for $${fee}.`);
    this.dock(nearest.id);
  }

  private nearestKnownHarbor(x: number, y: number) {
    return HARBORS.filter((h) => this.s.known.includes(h.id)).reduce((best, h) =>
      Phaser.Math.Distance.Between(x, y, h.x, h.y) < Phaser.Math.Distance.Between(x, y, best.x, best.y) ? h : best,
    );
  }

  private fuelToNearestHarbor(x: number, y: number) {
    const h = this.nearestKnownHarbor(x, y);
    return fuelNeeded(this.s, Phaser.Math.Distance.Between(x, y, h.x, h.y));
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
    const ev = rollEvent(this.s);
    if (!ev) return;
    this.eventOpen = true;
    showEvent(ev, this.s, (outcome) => {
      this.eventOpen = false;
      toast(outcome);
      updateHud(this.s);
      save(this.s);
    });
  }

  /** Your cargo ships, steaming along their routes (under the fog, like everything else). */
  private drawShips() {
    const g = this.shipGfx.clear();
    for (const sh of this.s.ships) {
      const a = HARBORS.find((h) => h.id === sh.from)!;
      const b = HARBORS.find((h) => h.id === sh.to)!;
      const t = shipProgress(this.s, sh);
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      g.lineStyle(3, 0xfdf6e3, 0.25).lineBetween(a.x, a.y, b.x, b.y);
      g.fillStyle(0x2c3e50).fillEllipse(x, y, 60, 22);
      g.fillStyle(0xfdfefe).fillRect(x - 12, y - 8, 22, 12);
      g.fillStyle(0xc0392b).fillRect(x + 2, y - 18, 7, 12);
    }
  }

  // ---- weather ----

  private newStorm() {
    const a = Math.random() * Math.PI * 2;
    return {
      x: Math.random() * WORLD_WIDTH,
      y: Math.random() * WORLD_HEIGHT,
      r: 220 + Math.random() * 220,
      dx: Math.cos(a),
      dy: Math.sin(a),
    };
  }

  private stormAt(x: number, y: number) {
    return this.s.storms.find((st) => Phaser.Math.Distance.Between(x, y, st.x, st.y) < st.r);
  }

  /** Storms drift across the sea as days pass and blow themselves out at the edges. */
  private moveStorms(days: number) {
    this.s.storms = this.s.storms.map((st) => {
      const x = st.x + st.dx * STORM_DRIFT * days;
      const y = st.y + st.dy * STORM_DRIFT * days;
      const out = x < -st.r || y < -st.r || x > WORLD_WIDTH + st.r || y > WORLD_HEIGHT + st.r;
      return out ? this.newStorm() : { ...st, x, y };
    });
    this.drawStorms();
  }

  private drawStorms() {
    const g = this.stormGfx.clear();
    const t = this.time.now / 1000;
    for (const st of this.s.storms) {
      g.fillStyle(0x566573, 0.42).fillCircle(st.x, st.y, st.r);
      g.fillStyle(0x34495e, 0.35).fillCircle(st.x + st.r * 0.2, st.y - st.r * 0.15, st.r * 0.6);
      g.lineStyle(4, 0xd6eaf8, 0.5);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + t * 0.2;
        const rx = st.x + Math.cos(a) * st.r * 0.6;
        const ry = st.y + Math.sin(a) * st.r * 0.6;
        g.lineBetween(rx, ry, rx - 14, ry + 34);
      }
    }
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

  private checkMissingShip() {
    const q = QUESTS.find((x) => x.id === this.s.activeQuest);
    if (!q) return;
    if (Phaser.Math.Distance.Between(this.s.x, this.s.y, q.x, q.y) < FIND_RADIUS) {
      this.s.activeQuest = null;
      this.s.doneQuests.push(q.id);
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
        this.plane.setTexture(planeIconKey(aircraft(this.s).id)); // in case a new aircraft was bought
        this.updateRange();
        this.range.setVisible(false);
        this.updateHeadingReadout();
        this.cameras.main.resetFX();
        this.cameras.main.fadeIn(300);
        toast('Tap a town or open water to fly there.');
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
    return REVEAL_RADIUS * (this.s.crew.includes('navigator') ? 1.6 : 1);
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
    // scattered wave marks so movement and dragging are visible
    const rnd = new Phaser.Math.RandomDataGenerator(['sea']);
    g.lineStyle(5, 0x5dade2, 0.5);
    for (let i = 0; i < 420; i++) {
      const x = rnd.between(0, WORLD_WIDTH);
      const y = rnd.between(0, WORLD_HEIGHT);
      g.beginPath();
      g.arc(x, y, 22, Math.PI * 1.15, Math.PI * 1.85);
      g.strokePath();
    }
  }

  private drawLand() {
    const g = this.add.graphics();
    g.fillStyle(LAND).lineStyle(8, LAND_EDGE);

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
    g.fillPoints(pts, true).strokePoints(pts, true);

    for (const i of ISLETS) {
      g.fillEllipse(i.x, i.y, i.w, i.h);
      g.strokeEllipse(i.x, i.y, i.w, i.h);
    }
  }

  private drawLandmark(l: LandmarkDef) {
    const g = this.add.graphics();
    if (l.island) {
      g.fillStyle(LAND).lineStyle(8, LAND_EDGE);
      g.fillEllipse(l.x, l.y, l.island.w, l.island.h).strokeEllipse(l.x, l.y, l.island.w, l.island.h);
    }
    switch (l.kind) {
      case 'lighthouse':
        g.fillStyle(0xfdfefe).fillRect(l.x - 10, l.y - 50, 20, 50);
        g.fillStyle(0xc0392b).fillRect(l.x - 10, l.y - 36, 20, 10).fillTriangle(l.x - 14, l.y - 50, l.x + 14, l.y - 50, l.x, l.y - 68);
        g.fillStyle(0xf9e79f, 0.5).fillCircle(l.x, l.y - 46, 26);
        break;
      case 'volcano':
        g.fillStyle(0x8d6e63).fillTriangle(l.x - 60, l.y + 20, l.x + 60, l.y + 20, l.x, l.y - 70);
        g.fillStyle(0xd35400).fillTriangle(l.x - 12, l.y - 52, l.x + 12, l.y - 52, l.x, l.y - 70);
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
    if (!q) return;
    const hull = this.add.ellipse(q.x, q.y, 70, 26, 0xe67e22).setStrokeStyle(4, 0x2c3e50).setRotation(0.4);
    const mast = this.add.rectangle(q.x, q.y - 22, 5, 40, 0x2c3e50).setRotation(0.4);
    this.wrecks.add([hull, mast]);
  }

  private drawHarbor(h: HarborDef) {
    this.add.star(h.x, h.y, 5, 18, 40, h.color).setStrokeStyle(4, 0x2c3e50);
    const label = this.add
      .text(h.x, h.y + 46, h.name, { fontFamily: 'Georgia, serif', fontSize: '44px', color: '#fdf6e3' })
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
    this.chartOpen = open;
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

