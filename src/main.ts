import Phaser from 'phaser';
import { VIEW } from './config/balance';
import { PALETTE } from './config/palette';
import { BootScene } from './scenes/BootScene';
import { EndScene } from './scenes/EndScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { MenuScene } from './scenes/MenuScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW.width,
  height: VIEW.height,
  backgroundColor: PALETTE.bg,
  antialias: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  fps: { target: 60 },
  scene: [BootScene, MenuScene, GameScene, HudScene, EndScene],
});

// Exposed for automated QA (read-only inspection of the running game).
(window as unknown as { __NB__: Phaser.Game }).__NB__ = game;
