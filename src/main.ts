import { errorLog } from './errors';
import { wipeSave } from './state';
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

// How-to-play guide: the ? button opens it, and it shows once on a brand-new game.
const guide = document.getElementById('guide')!;
document.getElementById('btn-help')!.addEventListener('click', () => guide.classList.remove('hidden'));
document.getElementById('btn-guide-close')!.addEventListener('click', () => guide.classList.add('hidden'));
if (!localStorage.getItem('seaplane-guide-seen')) {
  localStorage.setItem('seaplane-guide-seen', '1');
  guide.classList.remove('hidden');
}

// Settings: a testing money button and deleting the save.
const settings = document.getElementById('settings')!;
const confirmBox = document.getElementById('delete-confirm')!;
document.getElementById('btn-settings')!.addEventListener('click', () => {
  confirmBox.classList.add('hidden');
  settings.classList.remove('hidden');
});
document.getElementById('btn-settings-close')!.addEventListener('click', () => settings.classList.add('hidden'));
document.getElementById('btn-test-money')!.addEventListener('click', () => {
  const sea = (window as unknown as { game: Phaser.Game }).game.scene.getScene('SeaMap') as unknown as { addMoney: (n: number) => void };
  sea.addMoney(10000);
});
document.getElementById('btn-delete-save')!.addEventListener('click', () => confirmBox.classList.remove('hidden'));
document.getElementById('btn-delete-no')!.addEventListener('click', () => confirmBox.classList.add('hidden'));
document.getElementById('btn-delete-yes')!.addEventListener('click', () => {
  wipeSave();
  localStorage.removeItem('seaplane-guide-seen');
  location.reload();
});

document.getElementById('btn-error-log')!.addEventListener('click', () => {
  const pre = document.getElementById('error-log')!;
  const log = errorLog();
  pre.textContent = log.length ? log.join('\n') : 'No errors recorded.';
  pre.classList.toggle('hidden');
});
