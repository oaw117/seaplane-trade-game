import Phaser from 'phaser';

// Setup check: a placeholder sea with two harbors. Tap a harbor and the seaplane flies there.
// The real prototype (fuel, goods, prices, exploration) is built on top of this.
interface Harbor {
  name: string;
  x: number; // 0..1 of screen width
  y: number; // 0..1 of screen height
}

const HARBORS: Harbor[] = [
  { name: 'Port Alma', x: 0.25, y: 0.6 },
  { name: 'Isola Verde', x: 0.72, y: 0.35 },
];

export class SeaMapScene extends Phaser.Scene {
  private plane!: Phaser.GameObjects.Triangle;

  constructor() {
    super('SeaMap');
  }

  create() {
    const { width, height } = this.scale;

    this.add.text(16, 16, 'Seaplane trade game: setup check\nTap a harbor to fly there', {
      fontFamily: 'Georgia, serif',
      fontSize: '18px',
      color: '#fdf6e3',
    });

    for (const h of HARBORS) {
      const hx = h.x * width;
      const hy = h.y * height;
      const island = this.add.circle(hx, hy, 36, 0xe9d8a6).setInteractive({ useHandCursor: true });
      this.add.text(hx, hy + 46, h.name, { fontFamily: 'Georgia, serif', fontSize: '16px', color: '#fdf6e3' }).setOrigin(0.5, 0);
      island.on('pointerdown', () => this.flyTo(hx, hy));
    }

    const start = HARBORS[0];
    this.plane = this.add.triangle(start.x * width, start.y * height, 0, 20, 10, 0, 20, 20, 0xc0392b);
  }

  private flyTo(x: number, y: number) {
    const distance = Phaser.Math.Distance.Between(this.plane.x, this.plane.y, x, y);
    this.plane.rotation = Phaser.Math.Angle.Between(this.plane.x, this.plane.y, x, y) + Math.PI / 2;
    this.tweens.killTweensOf(this.plane);
    this.tweens.add({ targets: this.plane, x, y, duration: distance * 6, ease: 'Sine.easeInOut' });
  }
}
