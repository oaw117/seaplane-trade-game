import Phaser from 'phaser';
import { HARBORS } from '../data';
import { GameState } from '../state';
import { LOCATION_NAMES, LocationId, closeLocation, openLocation, toast } from '../ui';

// Side view of a town's docks. Tap a building to visit it. Placeholder shapes until real art arrives.

export interface DocksData {
  s: GameState;
  harborId: string;
  onChange: () => void;
  onLeave: () => void;
  onChart: () => void;
  onReset: () => void;
}

const W = 1900; // scene width; wider than most screens, so you drag sideways
const H = 900;
const PIER_Y = 640;
const TAP_SLOP = 12;
const SKY_EXTRA = 900; // sky drawn above the scene for tall portrait screens
let hintShown = false;

interface BuildingStyle {
  w: number;
  h: number;
  wall: number;
  roof: number;
  shape: 'gable' | 'flat' | 'awning' | 'arch';
}

const STYLES: Record<LocationId, BuildingStyle> = {
  fuel: { w: 150, h: 150, wall: 0xd35400, roof: 0x873600, shape: 'flat' },
  repairs: { w: 230, h: 210, wall: 0x7f8c8d, roof: 0x4d5656, shape: 'gable' },
  market: { w: 260, h: 170, wall: 0xf5cba7, roof: 0xc0392b, shape: 'awning' },
  tavern: { w: 230, h: 240, wall: 0xa04000, roof: 0x5d4037, shape: 'gable' },
  office: { w: 210, h: 270, wall: 0xfdfefe, roof: 0x2471a3, shape: 'flat' },
  hangar: { w: 300, h: 250, wall: 0xaab7b8, roof: 0x566573, shape: 'arch' },
};

export class DocksScene extends Phaser.Scene {
  private d!: DocksData;
  private dragStart: { x: number; scrollX: number } | null = null;
  private dragging = false;
  private downAt = { x: 0, y: 0 };

  constructor() {
    super('Docks');
  }

  init(data: DocksData) {
    this.d = data;
  }

  create() {
    const h = HARBORS.find((x) => x.id === this.d.harborId)!;

    this.drawBackdrop(h.color);

    const order: LocationId[] = ['fuel', 'repairs', 'market', 'tavern', 'office'];
    if (Object.values(h.hangar).some((levels) => levels && levels.length > 0)) order.push('hangar');
    let x = 470;
    for (const loc of order) {
      const st = STYLES[loc];
      this.drawBuilding(loc, x + st.w / 2, st);
      x += st.w + 50;
      if (loc === 'market') this.drawPalm(x - 25, PIER_Y);
    }
    this.drawPalm(W - 80, PIER_Y);

    this.drawPlane(220, PIER_Y + 40);

    const cam = this.cameras.main;
    cam.setBounds(0, -SKY_EXTRA, W, H + SKY_EXTRA);
    this.fit();
    if (this.scale.width < this.scale.height && !hintShown) {
      hintShown = true;
      toast('Drag sideways to look along the docks. Tap a building to go in.');
    }
    this.scale.on('resize', this.fit, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fit, this));
    cam.fadeIn(350);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.dragStart = { x: p.x, scrollX: cam.scrollX };
      this.downAt = { x: p.x, y: p.y };
      this.dragging = false;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.dragStart || !p.isDown) return;
      const dx = p.x - this.dragStart.x;
      if (!this.dragging && Math.abs(dx) > TAP_SLOP) this.dragging = true;
      if (this.dragging) cam.scrollX = this.dragStart.scrollX - dx / cam.zoom;
    });
    this.input.on('pointerup', () => {
      this.dragStart = null;
    });

    const bar = document.getElementById('docks-bar')!;
    document.getElementById('docks-name')!.textContent = h.name;
    document.getElementById('docks-blurb')!.textContent = h.blurb;
    (document.getElementById('btn-takeoff') as HTMLButtonElement).onclick = () => this.leave();
    (document.getElementById('btn-docks-chart') as HTMLButtonElement).onclick = () => {
      closeLocation();
      bar.classList.add('hidden');
      this.d.onChart();
    };
    bar.classList.remove('hidden');
  }

  private fit() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    // Landscape: fit the height. Portrait: show about 760 units of dock width and extra sky above.
    cam.setZoom(Math.max(width / W, Math.min(height / H, width / 760)));
    const viewW = width / cam.zoom;
    const viewH = height / cam.zoom;
    // put the pier about 70% of the way down the screen, never showing below the bottom of the scene
    const centerY = Math.min(H - viewH / 2, PIER_Y - viewH * 0.7 + viewH / 2);
    cam.centerOn(Math.min(300 + viewW / 2, W - viewW / 2), centerY);
  }

  private leave() {
    closeLocation();
    document.getElementById('docks-bar')!.classList.add('hidden');
    this.cameras.main.fadeOut(300);
    this.cameras.main.once('camerafadeoutcomplete', () => this.d.onLeave());
  }

  private visit(loc: LocationId) {
    if (this.dragging) return;
    openLocation(loc, {
      s: this.d.s,
      harborId: this.d.harborId,
      onChange: this.d.onChange,
      onReset: () => {
        closeLocation();
        document.getElementById('docks-bar')!.classList.add('hidden');
        this.d.onReset();
      },
    });
  }

  // ---- drawing ----

  private drawBackdrop(accent: number) {
    const g = this.add.graphics();
    g.fillStyle(0x5dade2).fillRect(0, -SKY_EXTRA, W, SKY_EXTRA);
    g.fillGradientStyle(0x5dade2, 0x5dade2, 0xfad7a0, 0xfad7a0, 1).fillRect(0, 0, W, PIER_Y);
    g.fillStyle(0xfdebd0, 0.35).fillCircle(W - 260, 150, 110); // sun glow
    g.fillStyle(0xfdebd0).fillCircle(W - 260, 150, 70); // sun
    // puffy clouds
    for (const [cx, cy, sc] of [[250, 60, 1], [800, -40, 1.3], [1350, 40, 0.9], [500, -260, 1.1], [1600, -200, 1.2]]) {
      g.fillStyle(0xffffff, 0.9);
      g.fillEllipse(cx, cy, 220 * sc, 70 * sc).fillEllipse(cx - 60 * sc, cy + 10 * sc, 140 * sc, 60 * sc).fillEllipse(cx + 50 * sc, cy - 20 * sc, 150 * sc, 80 * sc);
    }
    // far-off sailboat on the horizon
    g.fillStyle(0xfdfefe).fillTriangle(1000, PIER_Y - 60, 1000, PIER_Y - 10, 1035, PIER_Y - 10);
    g.fillStyle(0x5d4037).fillRect(985, PIER_Y - 10, 60, 8);
    // distant green hills
    g.fillStyle(0x45b39d);
    g.fillEllipse(300, PIER_Y - 20, 900, 360).fillEllipse(1200, PIER_Y - 10, 1200, 300).fillEllipse(1800, PIER_Y - 30, 700, 380);
    g.fillStyle(0x1d6fa3).fillRect(0, PIER_Y, W, H - PIER_Y); // sea
    // sunlight sparkling on the water
    g.fillStyle(0xfdebd0, 0.5);
    for (let i = 0; i < 40; i++) g.fillRect(W - 360 + ((i * 53) % 220), PIER_Y + 20 + ((i * 37) % 220), 26, 3);
    g.lineStyle(4, 0x5dade2, 0.6);
    for (let x = 20; x < W; x += 90) {
      g.beginPath();
      g.arc(x, PIER_Y + 140 + ((x / 90) % 2) * 40, 18, Math.PI * 1.15, Math.PI * 1.85);
      g.strokePath();
    }
    // pier: planks and posts, from the seaplane mooring to the far end
    g.fillStyle(0x6e4b2a);
    for (let x = 340; x < W; x += 110) g.fillRect(x, PIER_Y, 16, 120);
    g.fillStyle(0x9c6b3c).fillRect(320, PIER_Y - 12, W - 320, 24);
    g.lineStyle(2, 0x6e4b2a);
    for (let x = 320; x < W; x += 30) g.lineBetween(x, PIER_Y - 12, x, PIER_Y + 12);
    // bunting in the town's colour
    g.lineStyle(2, 0x2c3e50, 0.6).lineBetween(400, 110, W - 100, 110);
    g.fillStyle(accent);
    for (let x = 420; x < W - 100; x += 60) g.fillTriangle(x, 110, x + 30, 110, x + 15, 140);
  }

  private drawBuilding(loc: LocationId, cx: number, st: BuildingStyle) {
    const g = this.add.graphics();
    const left = cx - st.w / 2;
    const top = PIER_Y - 12 - st.h;
    g.fillStyle(st.wall).fillRect(left, top, st.w, st.h);
    g.lineStyle(3, 0x2c3e50, 0.5).strokeRect(left, top, st.w, st.h);
    g.fillStyle(st.roof);
    switch (st.shape) {
      case 'gable':
        g.fillTriangle(left - 16, top, left + st.w + 16, top, cx, top - 80);
        break;
      case 'flat':
        g.fillRect(left - 10, top - 18, st.w + 20, 22);
        break;
      case 'awning':
        for (let i = 0; i < 6; i++) {
          g.fillStyle(i % 2 ? 0xfdfefe : st.roof);
          g.fillRect(left - 10 + (i * (st.w + 20)) / 6, top - 10, (st.w + 20) / 6, 50);
        }
        break;
      case 'arch':
        g.fillEllipse(cx, top, st.w + 20, 160);
        g.fillStyle(st.wall).fillRect(left, top, st.w, 10);
        break;
    }
    // door and window
    g.fillStyle(0x4a2f1b).fillRect(cx - 22, PIER_Y - 12 - 80, 44, 80);
    if (loc === 'hangar') g.fillStyle(0x34495e).fillRect(cx - 100, PIER_Y - 12 - 150, 200, 150);
    else g.fillStyle(0xfcf3cf).fillRect(left + 18, top + 30, 40, 34);
    if (loc === 'fuel') {
      g.fillStyle(0xc0392b).fillRect(left + st.w + 10, PIER_Y - 92, 30, 80);
      g.fillStyle(0xfdfefe).fillCircle(left + st.w + 25, PIER_Y - 70, 9);
    }

    const sign = this.add
      .text(cx, top - (st.shape === 'gable' ? 110 : 60), LOCATION_NAMES[loc], {
        fontFamily: 'Georgia, serif',
        fontSize: '30px',
        color: '#2c3e50',
        backgroundColor: '#fdf6e3',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5, 1);

    const zone = this.add.zone(cx, (top + PIER_Y) / 2 - 40, st.w + 40, st.h + 160).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      // a drag along the docks is not a tap
      if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) <= TAP_SLOP) this.visit(loc);
    });
    zone.on('pointerover', () => sign.setScale(1.08));
    zone.on('pointerout', () => sign.setScale(1));
  }

  private drawPalm(x: number, groundY: number) {
    const g = this.add.graphics();
    g.lineStyle(14, 0x7e5109).beginPath().moveTo(x, groundY - 12);
    g.lineTo(x + 20, groundY - 150).lineTo(x + 10, groundY - 260).strokePath();
    g.fillStyle(0x229954);
    for (const [dx, dy] of [[-90, -10], [90, 0], [-60, 40], [70, 45], [0, -40]]) {
      g.fillEllipse(x + 10 + dx / 2, groundY - 260 + dy / 2, 130, 34);
    }
  }

  private drawPlane(x: number, y: number) {
    const g = this.add.graphics();
    g.fillStyle(0xfdfefe).fillEllipse(x, y + 30, 160, 26); // float
    g.lineStyle(5, 0x2c3e50).lineBetween(x - 40, y + 18, x - 30, y - 10).lineBetween(x + 40, y + 18, x + 30, y - 10);
    g.fillStyle(0xc0392b).fillEllipse(x, y - 20, 220, 50); // fuselage
    g.fillTriangle(x - 110, y - 20, x - 140, y - 70, x - 80, y - 25); // tail
    g.fillStyle(0xe74c3c).fillRect(x - 130, y - 60, 260, 14); // wing
    g.fillStyle(0x85c1e9).fillEllipse(x + 50, y - 30, 40, 20); // cockpit
    g.fillStyle(0x2c3e50).fillRect(x + 108, y - 45, 8, 50); // propeller
  }
}
