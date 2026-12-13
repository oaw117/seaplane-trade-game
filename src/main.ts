import Phaser from 'phaser';
import { SeaMapScene } from './scenes/SeaMapScene';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1d6fa3',
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  scene: [SeaMapScene],
});

// Friendly "please don't look" screen. Once dismissed on a device, it stays hidden there.
const SHY_KEY = 'seaplane-shy-dismissed';
const shy = document.getElementById('shy')!;
if (localStorage.getItem(SHY_KEY)) shy.remove();
document.getElementById('btn-shy')?.addEventListener('click', () => {
  localStorage.setItem(SHY_KEY, '1');
  shy.remove();
});
