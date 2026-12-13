import Phaser from 'phaser';
import { SeaMapScene } from './scenes/SeaMapScene';
import { DocksScene } from './scenes/DocksScene';

(window as unknown as { game: Phaser.Game }).game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0d2a3d',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [SeaMapScene, DocksScene],
});

// Friendly "please don't look" screen. Once dismissed on a device, it stays hidden there.
const SHY_KEY = 'seaplane-shy-dismissed';
const shy = document.getElementById('shy')!;
if (localStorage.getItem(SHY_KEY)) shy.remove();
document.getElementById('btn-shy')?.addEventListener('click', () => {
  localStorage.setItem(SHY_KEY, '1');
  shy.remove();
});
