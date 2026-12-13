import Phaser from 'phaser';

// Top-down map icons for each aircraft, drawn with shapes and baked into textures.
// Every icon points nose-up; the map rotates it to face the direction of travel.

const HULL = 0xfdfefe;
const TRIM = 0xc0392b;
const WING = 0xe74c3c;
const DARK = 0x2c3e50;
const GLASS = 0x85c1e9;

export const planeIconKey = (aircraftId: string) => `plane-${aircraftId}`;

export function createPlaneIcons(scene: Phaser.Scene) {
  if (scene.textures.exists(planeIconKey('gull'))) return;
  bake(scene, 'gull', 130, 120, drawGull);
  bake(scene, 'pelican', 180, 150, drawPelican);
  bake(scene, 'clipper', 240, 190, drawClipper);
}

function bake(scene: Phaser.Scene, id: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void) {
  const g = scene.make.graphics({}, false);
  // soft shadow on the water, offset down-right
  g.fillStyle(0x000000, 0.18);
  g.fillEllipse(w / 2 + 8, h / 2 + 10, w * 0.8, h * 0.35);
  draw(g, w / 2, h / 2);
  g.generateTexture(planeIconKey(id), w + 12, h + 12);
  g.destroy();
}

/** Single-engine float plane: slim fuselage, straight wing, two floats underneath. */
function drawGull(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  // floats show either side of the fuselage
  g.fillStyle(HULL).lineStyle(2, DARK, 0.6);
  for (const dx of [-22, 22]) {
    g.fillEllipse(cx + dx, cy + 4, 12, 70);
    g.strokeEllipse(cx + dx, cy + 4, 12, 70);
  }
  // wing
  g.fillStyle(WING).fillRoundedRect(cx - 62, cy - 22, 124, 22, 8);
  g.lineStyle(2, DARK, 0.6).strokeRoundedRect(cx - 62, cy - 22, 124, 22, 8);
  // fuselage
  g.fillStyle(TRIM).fillEllipse(cx, cy, 20, 100);
  // tailplane and fin
  g.fillStyle(WING).fillRoundedRect(cx - 22, cy + 38, 44, 10, 4);
  g.fillStyle(DARK).fillRect(cx - 2, cy + 34, 4, 16);
  // cockpit and propeller
  g.fillStyle(GLASS).fillEllipse(cx, cy - 18, 10, 16);
  g.fillStyle(DARK).fillRect(cx - 18, cy - 52, 36, 4);
}

/** Twin-engine flying boat: boat hull, high wing with two engines and wingtip floats. */
function drawPelican(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  // hull
  g.fillStyle(HULL).fillEllipse(cx, cy + 4, 32, 130);
  g.lineStyle(2, DARK, 0.6).strokeEllipse(cx, cy + 4, 32, 130);
  g.fillStyle(TRIM).fillRect(cx - 3, cy - 50, 6, 100);
  // wing
  g.fillStyle(WING).fillRoundedRect(cx - 86, cy - 26, 172, 26, 10);
  g.lineStyle(2, DARK, 0.6).strokeRoundedRect(cx - 86, cy - 26, 172, 26, 10);
  // wingtip floats
  g.fillStyle(HULL).fillEllipse(cx - 76, cy - 8, 8, 24).fillEllipse(cx + 76, cy - 8, 8, 24);
  // engines with propellers
  for (const dx of [-36, 36]) {
    g.fillStyle(DARK).fillEllipse(cx + dx, cy - 26, 14, 34);
    g.fillRect(cx + dx - 16, cy - 46, 32, 4);
  }
  // tail: twin fins on a tailplane
  g.fillStyle(WING).fillRoundedRect(cx - 34, cy + 50, 68, 12, 4);
  g.fillStyle(DARK).fillRect(cx - 34, cy + 46, 5, 20).fillRect(cx + 29, cy + 46, 5, 20);
  // cockpit
  g.fillStyle(GLASS).fillEllipse(cx, cy - 46, 16, 14);
}

/** Four-engine flying boat: long deep hull, broad wing, four engines, sponsons. */
function drawClipper(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  // sponsons (stub floats) low on the hull
  g.fillStyle(HULL).lineStyle(2, DARK, 0.6);
  g.fillRoundedRect(cx - 44, cy + 2, 88, 18, 8).strokeRoundedRect(cx - 44, cy + 2, 88, 18, 8);
  // hull
  g.fillStyle(HULL).fillEllipse(cx, cy + 6, 44, 170);
  g.strokeEllipse(cx, cy + 6, 44, 170);
  g.fillStyle(TRIM).fillRect(cx - 4, cy - 66, 8, 140);
  // wing
  g.fillStyle(WING).fillRoundedRect(cx - 116, cy - 34, 232, 32, 12);
  g.lineStyle(2, DARK, 0.6).strokeRoundedRect(cx - 116, cy - 34, 232, 32, 12);
  // four engines
  for (const dx of [-84, -42, 42, 84]) {
    g.fillStyle(DARK).fillEllipse(cx + dx, cy - 34, 16, 40);
    g.fillRect(cx + dx - 17, cy - 58, 34, 4);
  }
  // tail: tailplane with three fins
  g.fillStyle(WING).fillRoundedRect(cx - 46, cy + 70, 92, 14, 5);
  g.fillStyle(DARK).fillRect(cx - 46, cy + 66, 5, 22).fillRect(cx + 41, cy + 66, 5, 22).fillRect(cx - 2, cy + 64, 4, 24);
  // flight deck windows
  g.fillStyle(GLASS).fillEllipse(cx, cy - 62, 22, 16);
}
