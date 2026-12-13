import Phaser from 'phaser';

// Top-down map icons for each aircraft, drawn with shapes and baked into textures.
// Every icon points nose-up; the map rotates it to face the direction of travel.

const HULL = 0xfdfefe;
let TRIM = 0xc0392b;
let WING = 0xe74c3c;
const DARK = 0x2c3e50;
const GLASS = 0x85c1e9;

export const planeIconKey = (aircraftId: string) => `plane-${aircraftId}`;

/** Bake your own plane's icons in your paint scheme, under their own texture keys. */
export function bakePlayerIcons(scene: Phaser.Scene, paint: { body: number; wing: number }) {
  const keep = [TRIM, WING];
  TRIM = paint.body;
  WING = paint.wing;
  for (const [id, w, h, fn] of [['gull', 130, 120, drawGull], ['pelican', 236, 160, drawPelican], ['clipper', 240, 190, drawClipper]] as const) {
    const key = playerIconKey(id);
    if (scene.textures.exists(key)) scene.textures.remove(key);
    bake(scene, id, w, h, fn, key);
  }
  [TRIM, WING] = keep;
}

export const playerIconKey = (aircraftId: string) => `plane-me-${aircraftId}`;

export function createPlaneIcons(scene: Phaser.Scene) {
  if (scene.textures.exists(planeIconKey('gull'))) return;
  bake(scene, 'gull', 130, 120, drawGull);
  bake(scene, 'pelican', 236, 160, drawPelican);
  bake(scene, 'clipper', 240, 190, drawClipper);
}

function bake(scene: Phaser.Scene, id: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics, cx: number, cy: number) => void, key = planeIconKey(id)) {
  const g = scene.make.graphics({}, false);
  // soft shadow on the water, offset down-right
  g.fillStyle(0x000000, 0.18);
  g.fillEllipse(w / 2 + 8, h / 2 + 10, w * 0.8, h * 0.35);
  draw(g, w / 2, h / 2);
  // sunlight from the top-left: a soft sheen across everything
  g.fillStyle(0xffffff, 0.12).fillEllipse(w / 2 - w * 0.12, h / 2 - h * 0.12, w * 0.55, h * 0.3);
  g.generateTexture(key, w + 12, h + 12);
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

/** Twin-engine parasol flying boat (in the spirit of the classic patrol boats):
 * a very long, slender wing held high on a pylon, two engines close in on the wing,
 * floats at the very wingtips, a narrow boat hull, waist blisters and one tall fin. */
function drawPelican(g: Phaser.GameObjects.Graphics, cx: number, cy: number) {
  // narrow boat hull, longer behind the wing than in front
  g.fillStyle(HULL).fillEllipse(cx, cy + 8, 22, 136);
  g.lineStyle(2, DARK, 0.6).strokeEllipse(cx, cy + 8, 22, 136);
  g.fillStyle(TRIM).fillRect(cx - 2, cy - 48, 4, 110);
  // round observation blisters on each side of the waist
  g.fillStyle(GLASS).lineStyle(1.5, DARK, 0.6);
  g.fillCircle(cx - 11, cy + 26, 6).strokeCircle(cx - 11, cy + 26, 6);
  g.fillCircle(cx + 11, cy + 26, 6).strokeCircle(cx + 11, cy + 26, 6);
  // tailplane and the single tall fin
  g.fillStyle(WING).fillRoundedRect(cx - 30, cy + 62, 60, 11, 4);
  g.lineStyle(2, DARK, 0.6).strokeRoundedRect(cx - 30, cy + 62, 60, 11, 4);
  g.fillStyle(DARK).fillRoundedRect(cx - 3, cy + 52, 6, 26, 2);
  // the long straight parasol wing, tapering slightly at the tips
  g.fillStyle(WING);
  g.fillRoundedRect(cx - 112, cy - 24, 224, 20, 6);
  g.lineStyle(2, DARK, 0.6).strokeRoundedRect(cx - 112, cy - 24, 224, 20, 6);
  // pylon fairing joining wing to hull
  g.fillStyle(HULL).fillRoundedRect(cx - 6, cy - 22, 12, 22, 3);
  // wingtip floats (they fold up to make the tips in flight)
  g.fillStyle(HULL).lineStyle(1.5, DARK, 0.6);
  g.fillEllipse(cx - 104, cy - 12, 10, 22).strokeEllipse(cx - 104, cy - 12, 10, 22);
  g.fillEllipse(cx + 104, cy - 12, 10, 22).strokeEllipse(cx + 104, cy - 12, 10, 22);
  // two engines tucked close to the hull, propellers ahead of the leading edge
  for (const dx of [-26, 26]) {
    g.fillStyle(DARK).fillEllipse(cx + dx, cy - 22, 14, 34);
    g.fillStyle(0x566573).fillCircle(cx + dx, cy - 38, 4);
    g.fillStyle(DARK).fillRect(cx + dx - 17, cy - 42, 34, 3);
  }
  // cockpit glazing in the nose
  g.fillStyle(GLASS).fillEllipse(cx, cy - 50, 12, 14);
  g.fillStyle(0xaed6f1).fillCircle(cx, cy - 58, 4);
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
