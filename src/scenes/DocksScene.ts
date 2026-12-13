import Phaser from 'phaser';
import { HARBORS } from '../data';
import { GameState, aircraft } from '../state';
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
      if (loc === 'market' || loc === 'office') this.drawPalm(x - 25, PIER_Y, loc === 'office' ? -1 : 1);
    }
    this.drawPalm(W - 80, PIER_Y, -1);

    this.drawPlane(245, PIER_Y + 40);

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
    cam.centerOn(Math.min(0 + viewW / 2, W - viewW / 2), centerY);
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

  private theme() {
    return THEMES[this.d.harborId] ?? THEMES.halcyon;
  }

  private drawBackdrop(accent: number) {
    const t = this.theme();
    const g = this.add.graphics();
    // sky: deep at the top, warm haze at the horizon
    g.fillStyle(t.skyTop).fillRect(0, -SKY_EXTRA, W, SKY_EXTRA);
    g.fillGradientStyle(t.skyTop, t.skyTop, t.skyMid, t.skyMid, 1).fillRect(0, 0, W, PIER_Y * 0.55);
    g.fillGradientStyle(t.skyMid, t.skyMid, t.haze, t.haze, 1).fillRect(0, PIER_Y * 0.55, W, PIER_Y * 0.45 + 1);
    // sun with soft rings
    const sx = t.sunX, sy = t.sunY;
    for (let k = 5; k >= 1; k--) g.fillStyle(0xfff3d6, 0.07 * k).fillCircle(sx, sy, 60 + k * 40);
    g.fillStyle(0xfff8e7).fillCircle(sx, sy, 62);
    // clouds: shaded bottoms, bright tops
    for (const [cx, cy, sc] of t.clouds) this.cloud(g, cx, cy, sc);
    // birds
    g.lineStyle(3, 0x2c3e50, 0.55);
    for (const [bx, by] of [[700, 120], [740, 100], [780, 135], [1500, 60]]) {
      g.beginPath().arc(bx - 9, by, 9, Math.PI * 1.1, Math.PI * 1.9).strokePath();
      g.beginPath().arc(bx + 9, by, 9, Math.PI * 1.1, Math.PI * 1.9).strokePath();
    }

    // far islands, pale with distance
    g.fillStyle(t.far, 1);
    for (const [x, w, h] of t.farHills) g.fillEllipse(x, PIER_Y - 40, w, h);
    if (t.volcano) {
      g.fillStyle(t.far).fillTriangle(1250, PIER_Y - 40, 1420, PIER_Y - 270, 1600, PIER_Y - 40);
      g.fillStyle(0xbdc3c7, 0.55).fillCircle(1430, PIER_Y - 300, 30).fillCircle(1470, PIER_Y - 340, 40).fillCircle(1530, PIER_Y - 370, 50);
    }
    // sea, darker towards the viewer
    g.fillGradientStyle(t.seaFar, t.seaFar, t.seaNear, t.seaNear, 1).fillRect(0, PIER_Y - 60, W, H - PIER_Y + 60);
    // the near island: hills with jungle on top and a beach in front
    g.fillStyle(t.hill);
    for (const [x, w, h] of t.hills) g.fillEllipse(x, PIER_Y - 30, w, h);
    g.fillStyle(t.jungle);
    for (const [x, w, h] of t.hills) {
      for (let k = -3; k <= 3; k++) {
        const bx = x + (k * w) / 9;
        const top = PIER_Y - 30 - (h / 2) * Math.sqrt(Math.max(0, 1 - (2 * (bx - x) / w) ** 2));
        g.fillCircle(bx, top + 26, 34 + ((k * 7 + x) % 3) * 6);
      }
    }
    if (t.lighthouse) this.lighthouse(g, 1650, PIER_Y - 150);
    g.fillStyle(t.sand).fillRect(0, PIER_Y - 46, W, 34);
    g.fillStyle(t.sand).fillEllipse(W / 2, PIER_Y - 46, W * 1.2, 26);
    g.fillStyle(0xffffff, 0.5).fillRect(0, PIER_Y - 14, W, 3); // surf line

    // light on the water and gentle swells
    g.fillStyle(0xfff3d6, 0.45);
    for (let k = 0; k < 50; k++) g.fillRect(sx - 140 + ((k * 53) % 280), PIER_Y + 16 + ((k * 37) % 230), 18 + (k % 3) * 10, 3);
    g.lineStyle(3, 0xffffff, 0.22);
    for (let y = PIER_Y + 40; y < H; y += 46) {
      for (let x = ((y / 46) % 2) * 60; x < W; x += 130) {
        g.beginPath().arc(x, y, 22, Math.PI * 1.15, Math.PI * 1.85).strokePath();
      }
    }
    // a little sailboat out on the water
    g.fillStyle(0xfdfefe).fillTriangle(1060, PIER_Y + 70, 1060, PIER_Y + 140, 1105, PIER_Y + 140);
    g.fillStyle(0xf6ddcc).fillTriangle(1056, PIER_Y + 82, 1056, PIER_Y + 140, 1028, PIER_Y + 140);
    g.fillStyle(0x6e2c00).fillPoints([new Phaser.Math.Vector2(1010, PIER_Y + 142), new Phaser.Math.Vector2(1120, PIER_Y + 142), new Phaser.Math.Vector2(1105, PIER_Y + 156), new Phaser.Math.Vector2(1024, PIER_Y + 156)], true);

    // pier: shadow on the water, posts, deck planks, rope rail
    g.fillStyle(0x0b3954, 0.35).fillRect(330, PIER_Y + 12, W - 330, 26);
    for (let x = 340; x < W; x += 110) {
      g.fillStyle(0x4e342e).fillRect(x, PIER_Y, 18, 130);
      g.fillStyle(0x6d4c41).fillRect(x, PIER_Y, 7, 130);
      g.fillStyle(0xffffff, 0.25).fillEllipse(x + 9, PIER_Y + 128, 40, 8); // ripple
    }
    g.fillStyle(0x8d6e63).fillRect(320, PIER_Y - 14, W - 320, 26);
    g.fillStyle(0xa1887f).fillRect(320, PIER_Y - 14, W - 320, 6);
    g.lineStyle(2, 0x5d4037, 0.8);
    for (let x = 320; x < W; x += 34) g.lineBetween(x, PIER_Y - 14, x, PIER_Y + 12);
    // bunting in the town's colour, sagging between poles
    g.lineStyle(2, 0x2c3e50, 0.6);
    const poleXs = [420, 900, 1380, W - 80];
    for (const px of poleXs) g.fillStyle(0x5d4037).fillRect(px - 4, 90, 8, PIER_Y - 104);
    for (let k = 0; k < poleXs.length - 1; k++) {
      const a = poleXs[k], b = poleXs[k + 1];
      const pts: Phaser.Math.Vector2[] = [];
      for (let u = 0; u <= 1.001; u += 0.05) pts.push(new Phaser.Math.Vector2(a + (b - a) * u, 100 + Math.sin(Math.PI * u) * 40));
      g.strokePoints(pts);
      for (let u = 0.06; u < 0.96; u += 0.09) {
        const fx = a + (b - a) * u, fy = 100 + Math.sin(Math.PI * u) * 40;
        g.fillStyle(Math.round(u * 11) % 2 ? accent : 0xfdf6e3).fillTriangle(fx - 12, fy, fx + 12, fy, fx, fy + 28);
      }
    }
  }

  private cloud(g: Phaser.GameObjects.Graphics, cx: number, cy: number, sc: number) {
    g.fillStyle(0xd6dbdf, 0.9);
    g.fillEllipse(cx, cy + 14 * sc, 250 * sc, 60 * sc);
    g.fillStyle(0xffffff, 0.95);
    g.fillEllipse(cx - 70 * sc, cy, 140 * sc, 70 * sc).fillEllipse(cx + 10 * sc, cy - 25 * sc, 160 * sc, 100 * sc).fillEllipse(cx + 85 * sc, cy, 130 * sc, 66 * sc);
  }

  private lighthouse(g: Phaser.GameObjects.Graphics, x: number, base: number) {
    g.fillStyle(0xfdfefe).fillPoints([new Phaser.Math.Vector2(x - 22, base), new Phaser.Math.Vector2(x + 22, base), new Phaser.Math.Vector2(x + 13, base - 150), new Phaser.Math.Vector2(x - 13, base - 150)], true);
    g.fillStyle(0xc0392b).fillRect(x - 19, base - 50, 38, 20).fillRect(x - 16, base - 110, 32, 18);
    g.fillStyle(0x2c3e50).fillRect(x - 18, base - 170, 36, 22);
    g.fillStyle(0xf9e79f).fillRect(x - 12, base - 166, 24, 14);
    g.fillStyle(0xc0392b).fillTriangle(x - 20, base - 170, x + 20, base - 170, x, base - 196);
  }

  private drawBuilding(loc: LocationId, cx: number, st: BuildingStyle) {
    const t = this.theme();
    const g = this.add.graphics();
    const left = cx - st.w / 2;
    const floor = PIER_Y - 14;
    const top = floor - st.h;
    // shadow cast to the right
    g.fillStyle(0x000000, 0.12).fillRect(left + 12, top + 12, st.w, st.h);
    // wooden walls: base colour, plank lines, darker lower boards
    g.fillStyle(st.wall).fillRect(left, top, st.w, st.h);
    g.lineStyle(2, 0x000000, 0.12);
    for (let x = left + 16; x < left + st.w; x += 16) g.lineBetween(x, top + 4, x, floor);
    g.fillStyle(0x000000, 0.1).fillRect(left, floor - 30, st.w, 30);
    g.fillStyle(0xffffff, 0.12).fillRect(left, top, 8, st.h);
    g.lineStyle(3, 0x2c3e50, 0.55).strokeRect(left, top, st.w, st.h);

    // roofs
    const thatch = t.thatch && loc !== 'hangar' && loc !== 'fuel';
    if (st.shape === 'gable' || thatch) {
      const peak = top - (thatch ? 95 : 80);
      g.fillStyle(thatch ? 0xb9935a : st.roof).fillTriangle(left - 22, top + 6, left + st.w + 22, top + 6, cx, peak);
      if (thatch) {
        g.lineStyle(3, 0x8b6914, 0.7);
        for (let k = 0; k < 14; k++) {
          const u = k / 13;
          g.lineBetween(cx, peak + 4, left - 22 + u * (st.w + 44), top + 10);
        }
        g.fillStyle(0x9a7b4f);
        for (let x = left - 22; x < left + st.w + 22; x += 14) g.fillTriangle(x, top + 4, x + 14, top + 4, x + 7, top + 18);
      } else {
        g.fillStyle(0x000000, 0.18).fillTriangle(cx, peak, left + st.w + 22, top + 6, cx, top + 6);
        g.lineStyle(2, 0x000000, 0.2);
        for (let k = 1; k < 8; k++) {
          const u = k / 8;
          g.lineBetween(cx + (left - 22 - cx) * u, peak + (top + 6 - peak) * u, cx + (left + st.w + 22 - cx) * u, peak + (top + 6 - peak) * u);
        }
      }
    } else if (st.shape === 'flat') {
      g.fillStyle(st.roof).fillRect(left - 12, top - 20, st.w + 24, 24);
      g.fillStyle(0x000000, 0.2).fillRect(left - 12, top, st.w + 24, 4);
    } else if (st.shape === 'awning') {
      g.fillStyle(st.roof).fillRect(left - 6, top - 26, st.w + 12, 26);
      const n = 8;
      const aw = (st.w + 40) / n;
      for (let k = 0; k < n; k++) {
        g.fillStyle(k % 2 ? 0xfdfefe : st.roof);
        g.fillRect(left - 20 + k * aw, top + 6, aw, 46);
        g.fillCircle(left - 20 + k * aw + aw / 2, top + 52, aw / 2);
      }
      // produce crates out front
      for (let k = 0; k < 3; k++) {
        g.fillStyle(0x8d6e63).fillRect(left + 20 + k * 44, floor - 34, 38, 34);
        g.fillStyle([0xf4d03f, 0xe67e22, 0x27ae60][k]).fillCircle(left + 30 + k * 44, floor - 36, 8).fillCircle(left + 46 + k * 44, floor - 38, 8);
      }
    } else if (st.shape === 'arch') {
      // corrugated arch hangar
      g.fillStyle(st.roof).fillEllipse(cx, top + 4, st.w + 24, 170);
      g.lineStyle(2, 0x000000, 0.18);
      for (let x = left - 8; x < left + st.w + 10; x += 14) g.lineBetween(x, top - 70 + Math.abs(x - cx) * 0.45, x, top + 4);
      g.fillStyle(st.wall).fillRect(left, top, st.w, 14);
    }

    // doors and windows
    if (loc === 'hangar') {
      g.fillStyle(0x1b2631).fillRect(cx - 105, floor - 160, 210, 160);
      g.lineStyle(3, 0x566573);
      for (let x = cx - 105; x <= cx + 105; x += 35) g.lineBetween(x, floor - 160, x, floor);
      // a plane's nose peeking out
      g.fillStyle(0x2e86c1).fillEllipse(cx, floor - 50, 120, 40);
      g.fillStyle(0x1b2631).fillRect(cx - 6, floor - 90, 12, 80);
    } else {
      g.fillStyle(0x4e342e).fillRect(cx - 24, floor - 84, 48, 84);
      g.fillStyle(0xf5b041).fillCircle(cx + 14, floor - 42, 3);
      const winY = top + 34;
      for (const wx of [left + 18, left + st.w - 62]) {
        if (st.w < 170 && wx !== left + 18) continue;
        g.fillStyle(0xfdebd0).fillRect(wx, winY, 44, 38);
        g.lineStyle(3, 0x5d4037).strokeRect(wx, winY, 44, 38).lineBetween(wx + 22, winY, wx + 22, winY + 38);
        g.fillStyle(t.shutter).fillRect(wx - 12, winY, 10, 38).fillRect(wx + 46, winY, 10, 38);
        g.fillStyle(0xc0392b).fillRect(wx, winY + 40, 44, 8); // window box
        g.fillStyle(0xf1948a).fillCircle(wx + 10, winY + 40, 5).fillCircle(wx + 30, winY + 39, 5);
      }
    }
    if (loc === 'fuel') {
      for (const k of [0, 1]) {
        const px = left + st.w + 14 + k * 42;
        g.fillStyle(0xc0392b).fillRoundedRect(px, floor - 96, 32, 96, 6);
        g.fillStyle(0xfdfefe).fillCircle(px + 16, floor - 74, 10);
        g.fillStyle(0xf4d03f).fillRect(px + 4, floor - 108, 24, 14);
      }
      // stacked oil drums
      g.fillStyle(0x1f618d);
      for (const [dx, dy] of [[-60, 0], [-30, 0], [-45, -36]]) g.fillRoundedRect(left + dx, floor - 36 + dy, 28, 36, 4);
    }
    if (loc === 'tavern') {
      // lanterns and a barrel
      for (const lx of [left + 10, left + st.w - 10]) {
        g.lineStyle(2, 0x2c3e50).lineBetween(lx, top + 6, lx, top + 26);
        g.fillStyle(0xf5b041).fillCircle(lx, top + 34, 9);
      }
      g.fillStyle(0x6e2c00).fillRoundedRect(left + st.w + 8, floor - 46, 36, 46, 8);
      g.lineStyle(3, 0x2c3e50, 0.6).lineBetween(left + st.w + 8, floor - 32, left + st.w + 44, floor - 32).lineBetween(left + st.w + 8, floor - 14, left + st.w + 44, floor - 14);
    }
    if (loc === 'repairs') {
      g.fillStyle(0x7f8c8d).fillCircle(left + st.w - 40, top + 100, 22);
      g.fillStyle(st.wall).fillCircle(left + st.w - 40, top + 100, 10);
      g.fillStyle(0x7f8c8d);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.fillCircle(left + st.w - 40 + Math.cos(a) * 24, top + 100 + Math.sin(a) * 24, 6);
      }
    }
    if (loc === 'office') {
      g.fillStyle(0x5d4037).fillRect(cx + 70, top - 120, 6, 104);
      g.fillStyle(this.theme().flag).fillTriangle(cx + 76, top - 120, cx + 76, top - 88, cx + 126, top - 104);
    }

    // hanging signboard
    const signY = top - (st.shape === 'gable' || thatch ? 120 : 60);
    const sign = this.add
      .text(cx, signY, LOCATION_NAMES[loc], {
        fontFamily: 'Georgia, serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#4a2f1b',
        backgroundColor: '#f6e7c1',
        padding: { x: 14, y: 6 },
      })
      .setOrigin(0.5, 1);
    sign.setShadow(3, 3, 'rgba(0,0,0,0.3)', 2, false, true);

    const zone = this.add.zone(cx, (top + PIER_Y) / 2 - 40, st.w + 40, st.h + 160).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      // a drag along the docks is not a tap
      if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) <= TAP_SLOP) this.visit(loc);
    });
    zone.on('pointerover', () => sign.setScale(1.08));
    zone.on('pointerout', () => sign.setScale(1));
  }

  private drawPalm(x: number, groundY: number, lean = 1) {
    const g = this.add.graphics();
    // curved, segmented trunk
    const pts: Phaser.Math.Vector2[] = [];
    for (let u = 0; u <= 1.001; u += 0.1) pts.push(new Phaser.Math.Vector2(x + lean * 50 * u * u, groundY - 14 - 280 * u));
    for (let k = 0; k < pts.length - 1; k++) {
      g.lineStyle(18 - k, k % 2 ? 0x8d6e63 : 0x795548).lineBetween(pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y);
    }
    const top = pts[pts.length - 1];
    // fronds: arcs with leaflets
    const angles = [-2.9, -2.4, -1.9, -1.3, -0.7, -0.25, 0.25];
    for (const a of angles) {
      const len = 150;
      const droop = 0.9;
      let px = top.x, py = top.y;
      for (let k = 1; k <= 10; k++) {
        const u = k / 10;
        const ang = a + droop * u * u * (Math.cos(a) > 0 ? 1 : -1);
        const nx = top.x + Math.cos(ang) * len * u;
        const ny = top.y + Math.sin(ang) * len * u + 40 * u * u;
        g.lineStyle(5, 0x1e8449).lineBetween(px, py, nx, ny);
        g.lineStyle(4, k % 2 ? 0x27ae60 : 0x229954);
        const nl = 26 * (1 - u * 0.5);
        g.lineBetween(nx, ny, nx + Math.cos(ang + 1.2) * nl, ny + Math.sin(ang + 1.2) * nl + 8);
        g.lineBetween(nx, ny, nx + Math.cos(ang - 1.2) * nl, ny + Math.sin(ang - 1.2) * nl + 8);
        px = nx;
        py = ny;
      }
    }
    g.fillStyle(0x6e4b2a).fillCircle(top.x - 8, top.y + 10, 10).fillCircle(top.x + 8, top.y + 12, 10).fillCircle(top.x, top.y + 20, 10);
  }

  /** Your own aircraft, moored at the end of the pier and rocking gently on the swell. */
  private drawPlane(x: number, y: number) {
    const id = aircraft(this.d.s).id;
    const g = this.add.graphics();
    const V = (px: number, py: number) => new Phaser.Math.Vector2(x + px, y + py);
    const RED = 0xc0392b, RED2 = 0xe74c3c, DARKRED = 0x922b21, CREAM = 0xfdf6e3, INK = 0x2c3e50, GLASS = 0x85c1e9;
    // reflection and ripples
    g.fillStyle(0x000000, 0.2).fillEllipse(x, y + 52, id === 'gull' ? 260 : 340, 20);
    g.lineStyle(2, 0xffffff, 0.35).strokeEllipse(x, y + 52, id === 'gull' ? 300 : 380, 26);

    const prop = (px: number, py: number, h: number) => {
      g.fillStyle(0x566573, 0.5).fillEllipse(x + px, y + py, 10, h); // spinning blur
      g.fillStyle(INK).fillCircle(x + px, y + py, 5);
    };
    const radial = (px: number, py: number, w: number, h: number) => {
      g.fillStyle(INK).fillRoundedRect(x + px - w / 2, y + py - h / 2, w, h, 8);
      g.fillStyle(0x566573).fillRoundedRect(x + px - w / 2, y + py - h / 2, w * 0.3, h, 4);
      g.fillStyle(0xffffff, 0.15).fillRect(x + px - w / 2, y + py - h / 2 + 3, w, 4);
    };

    if (id === 'gull') {
      // single-engine high-wing float plane
      g.lineStyle(5, INK);
      for (const dx of [-55, 35]) g.lineBetween(x + dx, y + 28, x + dx + 12, y - 8);
      g.lineBetween(x - 55, y + 28, x - 35, y - 8);
      g.fillStyle(CREAM).fillPoints([V(-110, 30), V(100, 30), V(120, 38), V(95, 46), V(-100, 44)], true);
      g.fillStyle(0xd5dbdb).fillRect(x - 100, y + 40, 190, 5);
      g.fillStyle(RED).fillPoints([V(-150, -42), V(-100, -36), V(60, -46), V(110, -38), V(118, -20), V(100, -4), V(-80, -8), V(-150, -26)], true);
      g.fillStyle(CREAM).fillPoints([V(-130, -26), V(110, -24), V(104, -12), V(-120, -16)], true);
      g.fillStyle(DARKRED).fillRect(x - 130, y - 28, 240, 3);
      g.fillStyle(RED).fillPoints([V(-140, -40), V(-176, -100), V(-150, -102), V(-112, -40)], true);
      g.fillStyle(RED2).fillRoundedRect(x - 182, y - 36, 76, 9, 4);
      g.fillStyle(GLASS).fillPoints([V(20, -44), V(60, -46), V(76, -30), V(26, -30)], true);
      g.lineStyle(2, INK, 0.6).lineBetween(x + 44, y - 45, x + 46, y - 30);
      g.fillStyle(RED2).fillRoundedRect(x - 120, y - 68, 250, 14, 6);
      g.lineStyle(4, INK).lineBetween(x - 30, y - 54, x - 6, y - 30).lineBetween(x + 60, y - 54, x + 40, y - 34);
      radial(110, -24, 24, 40);
      prop(126, -24, 86);
    } else if (id === 'pelican') {
      // parasol-wing patrol flying boat: boat hull sits in the water, wing up on a pylon
      g.fillStyle(CREAM).fillPoints([V(-170, -30), V(110, -36), V(150, -24), V(160, -6), V(140, 22), V(-10, 30), V(-60, 14), V(-170, -10)], true);
      g.fillStyle(0x1b4f72).fillPoints([V(-60, 14), V(-10, 30), V(140, 22), V(150, 12), V(-40, 10)], true); // dark bottom
      g.fillStyle(RED).fillRect(x - 160, y - 22, 300, 6);
      // waist blister
      g.fillStyle(GLASS).fillEllipse(x - 90, y - 26, 34, 22);
      g.lineStyle(2, INK, 0.6).strokeEllipse(x - 90, y - 26, 34, 22);
      // tall fin with rudder line
      g.fillStyle(RED).fillPoints([V(-150, -28), V(-182, -120), V(-150, -124), V(-108, -32)], true);
      g.lineStyle(2, DARKRED).lineBetween(x - 166, y - 120, x - 142, y - 30);
      g.fillStyle(RED2).fillRoundedRect(x - 196, y - 48, 90, 9, 4);
      // pylon and struts up to the wing
      g.fillStyle(CREAM).fillPoints([V(-10, -34), V(40, -36), V(30, -96), V(-4, -96)], true);
      g.lineStyle(4, INK).lineBetween(x - 40, y - 30, x - 10, y - 92).lineBetween(x + 70, y - 34, x + 40, y - 92);
      // long wing edge-on with engine nacelles on top
      g.fillStyle(RED2).fillRoundedRect(x - 150, y - 108, 320, 14, 6);
      g.fillStyle(CREAM).fillRoundedRect(x - 20, y - 126, 86, 20, 9);
      radial(66, -116, 18, 24);
      prop(78, -116, 70);
      // wingtip float hanging down
      g.lineStyle(4, INK).lineBetween(x + 158, y - 96, x + 150, y + 14).lineBetween(x + 120, y - 96, x + 146, y + 10);
      g.fillStyle(CREAM).fillPoints([V(126, 12), V(172, 12), V(180, 20), V(166, 28), V(132, 26)], true);
      g.lineStyle(2, INK, 0.5).strokePoints([V(126, 12), V(172, 12), V(180, 20), V(166, 28), V(132, 26)], true);
      g.lineStyle(2, 0xffffff, 0.4).strokeEllipse(x + 152, y + 28, 70, 8);
      // cockpit and bow window
      g.fillStyle(GLASS).fillPoints([V(70, -38), V(110, -38), V(128, -26), V(76, -26)], true);
      g.fillStyle(GLASS).fillCircle(x + 146, y - 16, 6);
    } else {
      // big four-engine clipper: deep hull, sponsons, broad wing on top
      g.fillStyle(CREAM).fillPoints([V(-200, -46), V(130, -56), V(175, -40), V(190, -10), V(165, 26), V(0, 34), V(-60, 16), V(-200, -18)], true);
      g.fillStyle(0x1b4f72).fillPoints([V(-60, 16), V(0, 34), V(165, 26), V(178, 12), V(-40, 10)], true);
      g.fillStyle(RED).fillRect(x - 190, y - 34, 360, 7);
      for (let k = 0; k < 7; k++) g.fillStyle(GLASS).fillRoundedRect(x - 120 + k * 32, y - 24, 16, 12, 3);
      g.fillStyle(CREAM).fillEllipse(x + 30, y + 16, 90, 22); // sponson
      g.lineStyle(2, INK, 0.5).strokeEllipse(x + 30, y + 16, 90, 22);
      // triple tail
      g.fillStyle(RED).fillPoints([V(-180, -44), V(-210, -120), V(-184, -124), V(-140, -48)], true);
      g.fillStyle(RED2).fillRoundedRect(x - 226, y - 66, 110, 10, 4);
      g.fillStyle(DARKRED).fillRect(x - 216, y - 96, 8, 40);
      // wing with two visible engines
      g.fillStyle(RED2).fillRoundedRect(x - 130, y - 82, 320, 18, 8);
      g.fillStyle(0x000000, 0.15).fillRect(x - 128, y - 68, 316, 4);
      radial(80, -74, 26, 30);
      prop(98, -74, 80);
      radial(10, -76, 22, 24);
      prop(26, -76, 60);
      g.fillStyle(GLASS).fillPoints([V(120, -54), V(156, -50), V(172, -36), V(124, -38)], true);
    }
    // mooring line to the pier
    g.lineStyle(2, 0xd7ccc8).lineBetween(x + 100, y + 30, 330, PIER_Y - 6);
    this.tweens.add({ targets: g, y: 4, angle: 0.6, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
}

type Hill = [number, number, number];
interface Theme {
  skyTop: number; skyMid: number; haze: number; sunX: number; sunY: number;
  clouds: [number, number, number][];
  far: number; farHills: Hill[]; hill: number; jungle: number; hills: Hill[];
  sand: number; seaFar: number; seaNear: number;
  shutter: number; flag: number; thatch?: boolean; volcano?: boolean; lighthouse?: boolean;
}

const BASE = {
  skyTop: 0x3498db, skyMid: 0x85c1e9, haze: 0xfdebd0, sunX: W - 260, sunY: 150,
  clouds: [[250, 60, 1], [820, -30, 1.3], [1380, 50, 0.9], [520, -260, 1.1], [1620, -200, 1.2]] as [number, number, number][],
  far: 0x9fc5c8, farHills: [[1400, 700, 120], [200, 500, 90]] as Hill[], hill: 0x2e8b57, jungle: 0x1e7044,
  hills: [[300, 1000, 380], [1250, 1100, 300], [1850, 600, 360]] as Hill[],
  sand: 0xf5deb3, seaFar: 0x48a7c9, seaNear: 0x15577e, shutter: 0x1f618d, flag: 0xc0392b,
};

// Each town gets its own sky, hills and touches so arriving feels like somewhere new.
const THEMES: Record<string, Theme> = {
  halcyon: { ...BASE, volcano: true, flag: 0xc0392b, shutter: 0x922b21 },
  coral: { ...BASE, skyTop: 0x2e86c1, haze: 0xfadbd8, hill: 0x52a447, jungle: 0x2e7d32, hills: [[500, 1300, 260], [1600, 900, 240]], flag: 0x2471a3, shutter: 0x2471a3 },
  turtle: { ...BASE, skyTop: 0x48c9b0, skyMid: 0xa3e4d7, haze: 0xfcf3cf, sand: 0xfaf0d7, hill: 0x58a65c, jungle: 0x388e3c, hills: [[900, 1900, 150]], seaFar: 0x76d7c4, seaNear: 0x138d75, thatch: true, flag: 0x8e44ad, shutter: 0x8e44ad },
  lantern: { ...BASE, skyTop: 0xe59866, skyMid: 0xf5b7b1, haze: 0xfdebd0, sunX: 980, sunY: 420, hill: 0x4a7c59, jungle: 0x2d5a3d, hills: [[1500, 900, 200], [300, 700, 140]], seaFar: 0x5d6d7e, seaNear: 0x1b4f72, lighthouse: true, flag: 0xf1c40f, shutter: 0xb9770e },
  farreef: { ...BASE, skyTop: 0x1f618d, skyMid: 0x7fb3d5, haze: 0xd5f5e3, hill: 0x6e7f6a, jungle: 0x3e5c3a, hills: [[400, 800, 330], [1500, 1000, 200]], seaFar: 0x17a589, seaNear: 0x0e6251, thatch: true, flag: 0x27ae60, shutter: 0x196f3d },
};
