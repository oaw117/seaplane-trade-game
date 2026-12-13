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
