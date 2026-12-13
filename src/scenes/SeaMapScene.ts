import Phaser from 'phaser';
import { DISCOVER_RADIUS, HARBORS, HarborDef, PLANE, WORLD_HEIGHT, WORLD_WIDTH } from '../data';
import { GameState, fuelNeeded, load, newGame, recoverPrices, resetSave, save } from '../state';
import { hideHarbor, showHarbor, toast, updateHud } from '../ui';

// Top-down sea map. Tap a harbor (or open water) to fly there.
// Everything is placeholder shapes until real art arrives.

const HARBOR_RADIUS = 55;
const TAP_SLOP = 12; // pixels a finger can move and still count as a tap rather than a drag

interface Target {
  x: number;
  y: number;
  harbor: HarborDef | null;
}

export class SeaMapScene extends Phaser.Scene {
  private s!: GameState;
  private plane!: Phaser.GameObjects.Triangle;
  private range!: Phaser.GameObjects.Arc;
  private route!: Phaser.GameObjects.Graphics;
  private harborViews = new Map<string, Phaser.GameObjects.Container>();
  private target: Target | null = null;
  private dragStart: { x: number; y: number; scrollX: number; scrollY: number } | null = null;
  private dragging = false;
  private saveTimer = 0;

  constructor() {
    super('SeaMap');
  }

  create() {
    this.s = load();

    this.drawSea();
    for (const h of HARBORS) this.harborViews.set(h.id, this.drawHarbor(h));
    this.refreshHarbors();

    this.route = this.add.graphics();
    this.range = this.add.circle(0, 0, 10).setStrokeStyle(4, 0xfdf6e3, 0.35).setFillStyle();
    this.plane = this.add.triangle(this.s.x, this.s.y, 0, 44, 22, 0, 44, 44, 0xc0392b).setStrokeStyle(3, 0xfdf6e3);

    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.fitCamera();
    this.scale.on('resize', () => this.fitCamera());

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragStart = { x: p.x, y: p.y, scrollX: this.cameras.main.scrollX, scrollY: this.cameras.main.scrollY };
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.dragStart || !p.isDown) return;
      const dx = p.x - this.dragStart.x;
      const dy = p.y - this.dragStart.y;
      if (!this.dragging && Math.hypot(dx, dy) > TAP_SLOP) this.dragging = true;
      if (this.dragging) {
        const cam = this.cameras.main;
        cam.scrollX = this.dragStart.scrollX - dx / cam.zoom;
        cam.scrollY = this.dragStart.scrollY - dy / cam.zoom;
      }
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.dragStart && !this.dragging) this.onTap(p.worldX, p.worldY);
      this.dragStart = null;
    });

    updateHud(this.s);
    this.updateRange();
    if (this.s.dockedAt) this.openHarbor(this.s.dockedAt);
  }

  update(_time: number, deltaMs: number) {
    if (!this.target) return;
    const dt = deltaMs / 1000;
    const dist = Phaser.Math.Distance.Between(this.s.x, this.s.y, this.target.x, this.target.y);
    const step = Math.min(dist, PLANE.speed * dt);

    if (step > 0) {
      const a = Phaser.Math.Angle.Between(this.s.x, this.s.y, this.target.x, this.target.y);
      this.s.x += Math.cos(a) * step;
      this.s.y += Math.sin(a) * step;
      this.s.fuel = Math.max(0, this.s.fuel - fuelNeeded(step));
      this.plane.setPosition(this.s.x, this.s.y);
      this.drawRoute();
      this.checkDiscoveries();
      updateHud(this.s);
    }

    this.saveTimer += dt;
    if (this.saveTimer > 2) {
      this.saveTimer = 0;
      save(this.s);
    }

    if (dist - step < 0.5) this.arrive();
  }

  // ---- input and travel ----

  private onTap(wx: number, wy: number) {
    if (this.target) return; // already flying

    const harbor = HARBORS.find(
      (h) => this.s.known.includes(h.id) && Phaser.Math.Distance.Between(wx, wy, h.x, h.y) < HARBOR_RADIUS * 1.6,
    );
    if (harbor && harbor.id === this.s.dockedAt) {
      this.openHarbor(harbor.id);
      return;
    }

    const tx = harbor ? harbor.x : wx;
    const ty = harbor ? harbor.y : wy;
    const need = fuelNeeded(Phaser.Math.Distance.Between(this.s.x, this.s.y, tx, ty));
    // Over open water, keep enough fuel to reach a harbor afterwards so you can never get stranded.
    const reserve = harbor ? 0 : this.fuelToNearestHarbor(tx, ty);
    if (need + reserve > this.s.fuel) {
      toast(harbor ? `Not enough fuel to reach ${harbor.name}.` : 'Too far: you would not have fuel to get back to a harbor.');
      return;
    }

    this.target = { x: tx, y: ty, harbor: harbor ?? null };
    this.s.dockedAt = null;
    hideHarbor();
    this.plane.rotation = Phaser.Math.Angle.Between(this.s.x, this.s.y, tx, ty) + Math.PI / 2;
    this.range.setVisible(false);
    this.cameras.main.startFollow(this.plane, true, 0.08, 0.08);
    this.drawRoute();
  }

  private arrive() {
    const t = this.target!;
    this.target = null;
    this.cameras.main.stopFollow();
    this.route.clear();
    if (t.harbor) {
      this.s.dockedAt = t.harbor.id;
      recoverPrices(this.s);
      this.openHarbor(t.harbor.id);
    }
    this.updateRange();
    save(this.s);
  }

  private fuelToNearestHarbor(x: number, y: number) {
    const dists = HARBORS.filter((h) => this.s.known.includes(h.id)).map((h) =>
      Phaser.Math.Distance.Between(x, y, h.x, h.y),
    );
    return fuelNeeded(Math.min(...dists));
  }

  private checkDiscoveries() {
    for (const h of HARBORS) {
      if (this.s.known.includes(h.id)) continue;
      if (Phaser.Math.Distance.Between(this.s.x, this.s.y, h.x, h.y) < DISCOVER_RADIUS) {
        this.s.known.push(h.id);
        this.refreshHarbors();
        toast(`Discovered ${h.name}!`);
        save(this.s);
      }
    }
  }

  private openHarbor(id: string) {
    showHarbor(this.s, id, {
      onChange: () => {
        updateHud(this.s);
        this.updateRange();
        save(this.s);
      },
      onDepart: () => {
        hideHarbor();
        toast('Tap a harbor or open water to fly there.');
      },
      onReset: () => {
        resetSave();
        this.s = newGame();
        save(this.s);
        this.scene.restart();
      },
    });
  }

  // ---- drawing ----

  private drawSea() {
    const g = this.add.graphics();
    g.fillStyle(0x1d6fa3).fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    // scattered wave marks so movement and dragging are visible
    const rnd = new Phaser.Math.RandomDataGenerator(['sea']);
    g.lineStyle(3, 0x5dade2, 0.5);
    for (let i = 0; i < 140; i++) {
      const x = rnd.between(0, WORLD_WIDTH);
      const y = rnd.between(0, WORLD_HEIGHT);
      g.beginPath();
      g.arc(x, y, 14, Math.PI * 1.15, Math.PI * 1.85);
      g.strokePath();
    }
  }

  private drawHarbor(h: HarborDef) {
    const island = this.add.circle(0, 0, HARBOR_RADIUS, 0xe9d8a6).setStrokeStyle(4, 0xa9915a);
    const dock = this.add.rectangle(HARBOR_RADIUS - 6, 10, 40, 10, 0x6e4b2a);
    const label = this.add
      .text(0, HARBOR_RADIUS + 10, h.name, { fontFamily: 'Georgia, serif', fontSize: '38px', color: '#fdf6e3' })
      .setOrigin(0.5, 0)
      .setShadow(2, 2, '#0b3d5c', 4);
    return this.add.container(h.x, h.y, [island, dock, label]);
  }

  private refreshHarbors() {
    for (const h of HARBORS) this.harborViews.get(h.id)!.setVisible(this.s.known.includes(h.id));
  }

  private updateRange() {
    const r = this.s.fuel / PLANE.fuelPerUnit;
    this.range.setPosition(this.s.x, this.s.y).setRadius(r).setVisible(!this.target);
  }

  private drawRoute() {
    this.route.clear();
    if (!this.target) return;
    this.route.lineStyle(4, 0xfdf6e3, 0.6);
    this.route.lineBetween(this.s.x, this.s.y, this.target.x, this.target.y);
  }

  private fitCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    const fit = Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT);
    cam.setZoom(Math.max(fit, 0.4)); // on small portrait screens, zoom in a little and let the player drag
    cam.centerOn(this.s.x, this.s.y);
  }
}
