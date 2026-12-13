import Phaser from 'phaser';
import { HARBORS } from '../data';
import { windAngleAt, windFromName } from '../weather';
import { backdropSvg, buildingSvg, palmSvg, svgUri } from '../docksArt';
import { GameState, aircraft, paintOf } from '../state';
import { LOCATION_NAMES, LocationId, closeLocation, openLocation, toast } from '../ui';

// Side view of a town's docks. Tap a building to visit it. Placeholder shapes until real art arrives.

export interface DocksData {
  s: GameState;
  harborId: string;
  onChange: () => void;
  onLeave: () => void;
  onChart: () => void;
  onReset: () => void;
  onWait: () => void;
}

const W = 2260; // scene width; wider than most screens, so you drag sideways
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
  private townRight = W;
  private arrows: HTMLElement[] = [];

  constructor() {
    super('Docks');
  }

  init(data: DocksData) {
    this.d = data;
    this.leaving = false;
  }

  create() {
    const h = HARBORS.find((x) => x.id === this.d.harborId)!;
    const t = this.theme();
    // queue the town's SVG artwork the first time we visit, then build the scene
    const queue = (key: string, svg: { svg: string; width: number; height: number }) => {
      if (!this.textures.exists(key)) this.load.svg(key, svgUri(svg.svg), { width: svg.width, height: svg.height });
    };
    queue(`dk-bg-${h.id}`, { svg: backdropSvg(t, W, H, PIER_Y, SKY_EXTRA, h.color), width: W, height: H + SKY_EXTRA });
    for (const loc of Object.keys(STYLES) as LocationId[]) {
      const st = STYLES[loc];
      queue(`dk-${h.id}-${loc}`, buildingSvg(loc, st.w, st.h, st.wall, st.roof, st.shape, t));
    }
    for (const lean of [1, -1]) queue(`dk-palm-${lean}`, palmSvg(lean));
    this.cameras.main.setBackgroundColor(t.skyTop);
    this.load.once('complete', () => this.build(h));
    this.load.start();
  }

  private build(h: (typeof HARBORS)[number]) {
    this.add.image(0, -SKY_EXTRA, `dk-bg-${h.id}`).setOrigin(0, 0);

    const order: LocationId[] = ['fuel', 'repairs', 'market', 'tavern', 'office'];
    if (Object.values(h.hangar).some((levels) => levels && levels.length > 0)) order.push('hangar');
    let x = 470;
    const gaps: number[] = [];
    for (const loc of order) {
      const st = STYLES[loc];
      this.drawBuilding(loc, x + st.w / 2, st);
      x += st.w + 50;
      gaps.push(x - 25);
      if (loc === 'market' || loc === 'office') this.drawPalm(x - 25, PIER_Y, loc === 'office' ? -1 : 1);
    }
    this.drawPalm(Math.min(W - 80, x + 40), PIER_Y, -1);
    this.townRight = Math.min(W, x + 160);
    this.drawPierProps(gaps);

    this.drawVisitorBoat();
    this.drawPlane(245, PIER_Y + 40);

    const cam = this.cameras.main;
    cam.setBounds(0, -SKY_EXTRA, this.townRight, H + SKY_EXTRA);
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
      for (const a of this.arrows) a.remove();
      this.arrows = [];
      this.d.onChart();
    };
    bar.classList.remove('hidden');
    this.makeArrows();
    this.showWind();
  }

  private windsock?: Phaser.GameObjects.Graphics;

  /** Wind readout on the dock bar plus a windsock on the pier. */
  private showWind() {
    const s = this.d.s;
    const a = windAngleAt(s.day);
    const deg = (Phaser.Math.RadToDeg(a) + 90 + 360) % 360;
    const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
    const el = document.getElementById('docks-wind');
    if (el) el.textContent = `Day ${Math.floor(s.day)} · Wind from the ${windFromName(s.day)} ${arrows[Math.round(deg / 45) % 8]}`;
    // windsock: a pole with a striped sock streaming downwind (sideways part of the wind only, as seen from the side)
    const g = (this.windsock ??= this.add.graphics());
    g.clear();
    const px = 400, top = PIER_Y - 230;
    g.fillStyle(0x3a2617).fillRect(px - 4, top, 8, 216);
    const dir = Math.cos(a) >= 0 ? 1 : -1;
    const len = 30 + Math.abs(Math.cos(a)) * 60;
    for (let k = 0; k < 4; k++) {
      const x0 = px + dir * (k * len) / 4, x1 = px + dir * ((k + 1) * len) / 4;
      const h0 = 18 - k * 3, h1 = 18 - (k + 1) * 3;
      g.fillStyle(k % 2 ? 0xfdfefe : 0xe67e22);
      g.fillPoints([new Phaser.Math.Vector2(x0, top + 6 - h0 / 2 + k * 3), new Phaser.Math.Vector2(x1, top + 6 - h1 / 2 + (k + 1) * 3), new Phaser.Math.Vector2(x1, top + 6 + h1 / 2 + (k + 1) * 3), new Phaser.Math.Vector2(x0, top + 6 + h0 / 2 + k * 3)], true);
    }
    g.lineStyle(2, 0x3a2617).strokeCircle(px, top + 6, 9);
  }

  /** Arrows at the screen edges show there's more town to see, and scroll when tapped. */
  private makeArrows() {
    const cam = this.cameras.main;
    for (const dir of [-1, 1]) {
      const el = document.createElement('button');
      el.className = `docks-arrow ${dir < 0 ? 'left' : 'right'}`;
      el.textContent = dir < 0 ? '‹' : '›';
      el.setAttribute('aria-label', dir < 0 ? 'Look left along the docks' : 'Look right along the docks');
      el.onclick = () => {
        const target = cam.scrollX + dir * (this.scale.width / cam.zoom) * 0.6;
        this.tweens.add({ targets: cam, scrollX: target, duration: 350, ease: 'Sine.easeOut' });
      };
      document.body.append(el);
      this.arrows.push(el);
    }
    const remove = () => {
      for (const a of this.arrows) a.remove();
      this.arrows = [];
    };
    this.events.once('shutdown', remove);
    this.events.once('sleep', remove);
  }

  update() {
    if (this.arrows.length < 2) return;
    const cam = this.cameras.main;
    const view = cam.worldView;
    this.arrows[0].classList.toggle('hidden', view.x <= 4);
    this.arrows[1].classList.toggle('hidden', view.right >= this.townRight - 4);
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
    cam.centerOn(Math.min(0 + viewW / 2, this.townRight - viewW / 2), centerY);
  }

  private leaving = false;

  private leave() {
    if (this.leaving) return; // a double tap on Take off shouldn't leave twice
    this.leaving = true;
    for (const a of this.arrows) a.remove();
    this.arrows = [];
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
      onWait: () => {
        this.d.onWait();
        this.showWind();
      },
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

  private drawBuilding(loc: LocationId, cx: number, st: BuildingStyle) {
    const floor = PIER_Y - 14;
    const top = floor - st.h;
    this.add.image(cx, floor + 2, `dk-${this.d.harborId}-${loc}`).setOrigin(0.5, 1);
    const thatch = this.theme().thatch && loc !== 'hangar' && loc !== 'fuel';

    // hanging signboard
    const signY = top - (st.shape === 'gable' || thatch ? 128 : st.shape === 'arch' ? 90 : 60);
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
    const frame = this.add.graphics();
    const b = sign.getBounds();
    frame.lineStyle(3, 0x3a2617).strokeRoundedRect(b.x - 2, b.y - 2, b.width + 4, b.height + 4, 4);
    frame.lineStyle(2, 0x3a2617).lineBetween(b.x + 18, b.bottom + 2, b.x + 18, Math.max(b.bottom + 2, top - 8)).lineBetween(b.right - 18, b.bottom + 2, b.right - 18, Math.max(b.bottom + 2, top - 8));

    const zone = this.add.zone(cx, (top + PIER_Y) / 2 - 40, st.w + 40, st.h + 160).setInteractive({ useHandCursor: true });
    zone.on('pointerup', (p: Phaser.Input.Pointer) => {
      // a drag along the docks is not a tap
      if (Math.hypot(p.x - this.downAt.x, p.y - this.downAt.y) <= TAP_SLOP) this.visit(loc);
    });
    zone.on('pointerover', () => sign.setScale(1.08));
    zone.on('pointerout', () => sign.setScale(1));
  }

  /** Little things that make a pier feel used: rope rail, lamps, crates, barrels and a gull or two. */
  private drawPierProps(gaps: number[]) {
    const g = this.add.graphics();
    const O = 0x3a2617;
    const deck = PIER_Y - 14;
    // rope railing along the front of the pier
    for (let x = 340; x < this.townRight - 20; x += 110) {
      g.fillStyle(0x5d4037).fillRect(x + 4, deck - 2, 10, 30).lineStyle(2, O).strokeRect(x + 4, deck - 2, 10, 30);
      if (x + 110 < this.townRight - 20) {
        const pts: Phaser.Math.Vector2[] = [];
        for (let u = 0; u <= 1.001; u += 0.1) pts.push(new Phaser.Math.Vector2(x + 9 + u * 110, deck + 4 + Math.sin(Math.PI * u) * 10));
        g.lineStyle(3, 0xd7ccc8).strokePoints(pts);
        g.lineStyle(1, O, 0.5).strokePoints(pts);
      }
    }
    gaps.forEach((gx, k) => {
      if (k % 2 === 0) {
        // lamp post
        g.fillStyle(0x2c3e50).fillRect(gx - 3, deck - 150, 6, 150);
        g.fillStyle(0xf9e79f, 0.25).fillCircle(gx, deck - 160, 22);
        g.fillStyle(0xf5b041).fillRoundedRect(gx - 9, deck - 172, 18, 22, 4).lineStyle(2, O).strokeRoundedRect(gx - 9, deck - 172, 18, 22, 4);
        g.fillStyle(0x2c3e50).fillTriangle(gx - 12, deck - 172, gx + 12, deck - 172, gx, deck - 184);
      } else {
        // crates and a barrel
        g.fillStyle(0xa1785a).fillRect(gx - 22, deck - 34, 30, 30).lineStyle(2, O).strokeRect(gx - 22, deck - 34, 30, 30);
        g.lineStyle(1.5, O, 0.6).lineBetween(gx - 22, deck - 34, gx + 8, deck - 4).lineBetween(gx + 8, deck - 34, gx - 22, deck - 4);
        g.fillStyle(0xbf9270).fillRect(gx - 14, deck - 58, 24, 24).lineStyle(2, O).strokeRect(gx - 14, deck - 58, 24, 24);
        g.fillStyle(0x7b3f1d).fillRoundedRect(gx + 10, deck - 36, 22, 32, 6).lineStyle(2, O).strokeRoundedRect(gx + 10, deck - 36, 22, 32, 6);
        g.lineStyle(2, O, 0.6).lineBetween(gx + 10, deck - 26, gx + 32, deck - 26).lineBetween(gx + 10, deck - 14, gx + 32, deck - 14);
      }
    });
    // a gull resting on a post
    for (const px of [560, 1110]) {
      if (px > this.townRight) continue;
      g.fillStyle(0xfdfefe).fillEllipse(px + 9, deck - 10, 22, 12).lineStyle(1.5, O).strokeEllipse(px + 9, deck - 10, 22, 12);
      g.fillStyle(0xfdfefe).fillCircle(px + 18, deck - 18, 6).lineStyle(1.5, O).strokeCircle(px + 18, deck - 18, 6);
      g.fillStyle(0xf39c12).fillTriangle(px + 23, deck - 19, px + 31, deck - 17, px + 23, deck - 15);
      g.fillStyle(0x7f8c8d).fillEllipse(px + 5, deck - 12, 12, 6);
    }
  }

  private drawPalm(x: number, groundY: number, lean = 1) {
    const tex = this.textures.get(`dk-palm-${lean}`).getSourceImage() as HTMLImageElement;
    const baseX = 180 - lean * 30;
    this.add.image(x, groundY - 10, `dk-palm-${lean}`).setOrigin(baseX / tex.width, 1);
  }

  /** The sea in front of a boat or plane, from its waterline down, with a ripple along the top. */
  private waterOver(cx: number, waterline: number, width: number) {
    const t = this.theme();
    const sea = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(t.seaFar), Phaser.Display.Color.ValueToColor(t.seaNear), 100, 30);
    const col = Phaser.Display.Color.GetColor(sea.r, sea.g, sea.b);
    const g = this.add.graphics();
    const pts: Phaser.Math.Vector2[] = [];
    for (let x = -width / 2; x <= width / 2; x += 10) pts.push(new Phaser.Math.Vector2(cx + x, waterline + Math.sin(x / 18) * 3));
    const body = [...pts, new Phaser.Math.Vector2(cx + width / 2, waterline + 60), new Phaser.Math.Vector2(cx - width / 2, waterline + 60)];
    g.fillStyle(col, 0.82).fillPoints(body, true);
    // fade the bottom edge into the sea
    g.fillStyle(col, 0.4).fillRect(cx - width / 2, waterline + 60, width, 16);
    g.lineStyle(3, 0xffffff, 0.75).strokePoints(pts);
    g.lineStyle(2, 0xffffff, 0.35);
    for (let k = 0; k < 6; k++) {
      const x = cx - width / 2 + 20 + k * (width / 6);
      g.lineBetween(x, waterline + 14 + (k % 2) * 10, x + 26, waterline + 14 + (k % 2) * 10);
    }
    this.tweens.add({ targets: g, x: 6, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  /** A visiting vessel anchored out in the bay. It's a different one each time you land. */
  private drawVisitorBoat() {
    const kinds = ['schooner', 'steamer', 'trawler', 'outrigger', 'ketch'] as const;
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const x = 1150, wl = PIER_Y + 128; // waterline
    const g = this.add.graphics();
    const O = 0x3a2617;
    const V = (px: number, py: number) => new Phaser.Math.Vector2(x + px, wl + py);
    const hull = (len: number, h: number, col: number, stripe: number) => {
      g.fillStyle(col).fillPoints([V(-len / 2 - 14, -h), V(len / 2 + 26, -h - 8), V(len / 2, 12), V(-len / 2 + 8, 12)], true);
      g.lineStyle(3, O).strokePoints([V(-len / 2 - 14, -h), V(len / 2 + 26, -h - 8), V(len / 2, 12), V(-len / 2 + 8, 12)], true);
      g.fillStyle(stripe).fillPoints([V(-len / 2 - 10, -h + 6), V(len / 2 + 22, -h - 2), V(len / 2 + 19, -h + 6), V(-len / 2 - 8, -h + 12)], true);
    };
    const sail = (mx: number, top: number, w: number, col = 0xfaf3e0) => {
      g.fillStyle(col).fillPoints([V(mx + 4, top), V(mx + 4, -34), V(mx + w, -34)], true);
      g.lineStyle(2.5, O).strokePoints([V(mx + 4, top), V(mx + 4, -34), V(mx + w, -34)], true);
      g.lineStyle(1.5, O, 0.3).lineBetween(x + mx + 4, wl + top + 40, x + mx + w * 0.6, wl - 34);
    };
    const mast = (mx: number, top: number) => {
      g.fillStyle(0x6d4c41).fillRect(x + mx - 3, wl + top, 6, -top - 30);
      g.lineStyle(2, O).strokeRect(x + mx - 3, wl + top, 6, -top - 30);
    };
    let width = 300;
    if (kind === 'schooner') {
      hull(240, 30, 0x1b2631, 0xc9a227);
      mast(-40, -200); mast(50, -230);
      sail(-40, -190, 80); sail(50, -220, 95);
      g.fillStyle(0xfaf3e0).fillPoints([V(52, -220), V(150, -40), V(52, -40)], true);
      g.lineStyle(2, O).lineBetween(x + 50, wl - 228, x + 160, wl - 40);
      g.fillStyle(0xc0392b).fillTriangle(x + 50, wl - 232, x + 50, wl - 220, x + 72, wl - 226);
    } else if (kind === 'steamer') {
      hull(280, 40, 0x2c3e50, 0xc0392b);
      g.fillStyle(0xfdfefe).fillRect(x - 70, wl - 84, 150, 40);
      g.lineStyle(3, O).strokeRect(x - 70, wl - 84, 150, 40);
      for (let k = 0; k < 6; k++) g.fillStyle(0x85c1e9).fillCircle(x - 54 + k * 24, wl - 64, 6);
      g.fillStyle(0xf0e6d2).fillRect(x - 20, wl - 120, 70, 36).lineStyle(3, O).strokeRect(x - 20, wl - 120, 70, 36);
      g.fillStyle(0xd35400).fillRect(x + 10, wl - 180, 28, 60).lineStyle(3, O).strokeRect(x + 10, wl - 180, 28, 60);
      g.fillStyle(0x1b2631).fillRect(x + 10, wl - 180, 28, 12);
      for (let k = 0; k < 4; k++) g.fillStyle(0xbdc3c7, 0.5 - k * 0.1).fillCircle(x + 20 - k * 22, wl - 196 - k * 16, 12 + k * 6);
      mast(-110, -150);
      width = 340;
    } else if (kind === 'trawler') {
      hull(200, 34, 0xf0e6d2, 0x1f618d);
      g.fillStyle(0xfdfefe).fillRect(x + 20, wl - 90, 60, 50).lineStyle(3, O).strokeRect(x + 20, wl - 90, 60, 50);
      g.fillStyle(0x85c1e9).fillRect(x + 30, wl - 80, 18, 14).fillRect(x + 54, wl - 80, 18, 14);
      g.fillStyle(0xc0392b).fillRect(x + 16, wl - 98, 68, 10).lineStyle(2, O).strokeRect(x + 16, wl - 98, 68, 10);
      mast(-30, -170);
      g.lineStyle(3, O).lineBetween(x - 30, wl - 160, x - 110, wl - 40).lineBetween(x - 30, wl - 160, x + 60, wl - 100);
      // nets hanging from the boom
      g.lineStyle(1.5, 0x5d6d7e, 0.8);
      for (let k = 0; k < 8; k++) g.lineBetween(x - 100 + k * 8, wl - 50 - k * 12, x - 100 + k * 8, wl - 30);
      for (let k = 0; k < 5; k++) g.lineBetween(x - 104, wl - 40 - k * 14, x - 40, wl - 120 - k * 6);
      g.fillStyle(0xe67e22).fillCircle(x - 70, wl - 34, 7).fillCircle(x - 56, wl - 30, 7);
      width = 260;
    } else if (kind === 'outrigger') {
      // long canoe with an outrigger float and a crab-claw sail
      g.fillStyle(0x8d5a3b).fillPoints([V(-120, -18), V(120, -24), V(100, 6), V(-104, 6)], true);
      g.lineStyle(3, O).strokePoints([V(-120, -18), V(120, -24), V(100, 6), V(-104, 6)], true);
      g.fillStyle(0xc9a227).fillRect(x - 110, wl - 20, 220, 4);
      g.fillStyle(0xa1785a).fillEllipse(x + 10, wl + 4, 160, 14);
      g.lineStyle(3, O).lineBetween(x - 50, wl - 20, x - 40, wl + 2).lineBetween(x + 60, wl - 22, x + 50, wl + 2);
      g.fillStyle(0xe59866).fillPoints([V(-10, -20), V(-90, -170), V(-30, -180), V(70, -70)], true);
      g.lineStyle(3, O).strokePoints([V(-10, -20), V(-90, -170), V(-30, -180), V(70, -70)], true);
      g.lineStyle(2, O).lineBetween(x - 10, wl - 20, x - 60, wl - 175);
      g.lineStyle(1.5, O, 0.4).lineBetween(x - 30, wl - 60, x - 60, wl - 160).lineBetween(x + 10, wl - 50, x - 20, wl - 150);
      width = 280;
    } else {
      // ketch: two masts, tan sails
      hull(220, 30, 0x7b3f1d, 0xf0e6d2);
      mast(20, -210); mast(-70, -150);
      sail(20, -200, 90, 0xd7b98e); sail(-70, -140, 60, 0xd7b98e);
      g.fillStyle(0xd7b98e).fillPoints([V(22, -205), V(130, -40), V(22, -40)], true);
      g.lineStyle(2, O).lineBetween(x + 20, wl - 208, x + 140, wl - 36);
    }
    // anchor chain
    g.lineStyle(2, 0x5d6d7e, 0.8).lineBetween(x + width / 2 - 40, wl - 20, x + width / 2 - 10, wl + 20);
    g.y = 0;
    this.tweens.add({ targets: g, y: 5, duration: 2400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.waterOver(x, wl, width + 80);
  }

  /** Your own aircraft, moored at the end of the pier and rocking gently on the swell. */
  private drawPlane(x: number, y: number) {
    const id = aircraft(this.d.s).id;
    const g = this.add.graphics();
    const V = (px: number, py: number) => new Phaser.Math.Vector2(x + px, y + py);
    const pt = paintOf(this.d.s);
    const RED = pt.body, RED2 = pt.wing, DARKRED = pt.trim, CREAM = 0xfdf6e3, INK = 0x2c3e50, GLASS = 0x85c1e9;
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
    // sit her down in the water: the hull (or floats) sink in, and she bobs on the swell
    g.y = 10;
    this.tweens.add({ targets: g, y: 16, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const waterline = y + (id === 'gull' ? 40 : 18);
    this.waterOver(x, waterline, id === 'gull' ? 250 : 400);
    // a wavering reflection under the hull
    const r = this.add.graphics();
    r.fillStyle(RED, 0.18).fillEllipse(x - 20, waterline + 34, id === 'gull' ? 220 : 320, 14);
    r.fillStyle(0xffffff, 0.12).fillEllipse(x - 10, waterline + 50, id === 'gull' ? 180 : 260, 8);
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
