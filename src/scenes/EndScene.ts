import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';
import type { MatchResult } from '../core/types';
import { digitalBackdrop, glitchTitle, neonButton } from '../ui/screens';

export class EndScene extends Phaser.Scene {
  private result!: MatchResult;
  private leaving = false;

  constructor() {
    super('End');
  }

  init(data: MatchResult): void {
    this.result = data;
    this.leaving = false;
  }

  create(): void {
    digitalBackdrop(this);
    const r = this.result;
    const cx = VIEW.width / 2;
    const color = r.victory ? CSS.player : CSS.enemy;
    glitchTitle(this, cx, 220, r.victory ? 'ACCESS GRANTED' : 'CONNECTION LOST', 110, color);
    this.add
      .text(cx, 320, r.victory ? 'Corporate network compromised.' : 'Counter-intrusion successful.', {
        fontFamily: FONT,
        fontSize: '30px',
        color: CSS.text,
      })
      .setOrigin(0.5);

    const rows: [string, string][] = [
      ['MATCH DURATION', `${Math.floor(r.duration / 60)}:${String(Math.floor(r.duration % 60)).padStart(2, '0')}`],
      ['ENEMY PROGRAMS DESTROYED', String(r.programsDestroyed)],
      ['BLACK ICE ELIMINATIONS', String(r.blackIceKills)],
      ['PLAYER DEATHS', String(r.playerDeaths)],
      ['FINAL LEVEL', String(r.finalLevel)],
    ];
    const panel = this.add.graphics();
    panel.fillStyle(PALETTE.bg2, 0.9);
    panel.fillRect(cx - 360, 400, 720, 300);
    panel.lineStyle(2, r.victory ? PALETTE.player : PALETTE.enemy, 0.8);
    panel.strokeRect(cx - 360, 400, 720, 300);
    rows.forEach(([k, v], i) => {
      const y = 440 + i * 52;
      const a = this.add.text(cx - 320, y, k, { fontFamily: FONT, fontSize: '24px', color: CSS.text }).setAlpha(0);
      const b = this.add.text(cx + 320, y, v, { fontFamily: FONT, fontSize: '26px', color, fontStyle: 'bold' }).setOrigin(1, 0).setAlpha(0);
      this.tweens.add({ targets: [a, b], alpha: 1, delay: 300 + i * 150, duration: 300 });
    });

    neonButton(this, cx, 790, 'RESTART BREACH  [ENTER]', () => this.go('Game'), 480, r.victory ? PALETTE.player : PALETTE.enemy);
    neonButton(this, cx, 890, 'MAIN MENU', () => this.go('Menu'), 480, PALETTE.ability);
    this.input.keyboard!.once('keydown-ENTER', () => this.go('Game'));
  }

  private go(key: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(key);
  }
}
