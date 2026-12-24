import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';
import type { MatchResult } from '../core/types';
import { digitalBackdrop, glitchTitle, neonButton, neonPanel } from '../ui/screens';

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
    const r = this.result;
    const accent = r.victory ? PALETTE.player : PALETTE.enemy;
    const color = r.victory ? CSS.player : CSS.enemy;
    digitalBackdrop(this, accent);
    const cx = VIEW.width / 2;

    this.add
      .text(cx, 110, r.victory ? '// SESSION RESULT: INTRUSION COMPLETE //' : '// SESSION RESULT: TRACE DETECTED //', {
        fontFamily: FONT,
        fontSize: '22px',
        color: r.victory ? CSS.ally : CSS.warning,
      })
      .setOrigin(0.5)
      .setAlpha(0.85);
    glitchTitle(this, cx, 220, r.victory ? 'ACCESS GRANTED' : 'CONNECTION LOST', 116, color);
    this.add
      .text(cx, 318, r.victory ? 'Corporate network compromised.' : 'Counter-intrusion successful.', {
        fontFamily: FONT,
        fontSize: '32px',
        color: CSS.text,
      })
      .setOrigin(0.5);

    // Success flourish: expanding rings + shard burst behind the title (victory only).
    if (r.victory) {
      for (let i = 0; i < 3; i++) {
        const ring = this.add.graphics().setBlendMode('ADD');
        const st = { r: 40, a: 0.9 };
        this.tweens.add({
          targets: st,
          r: 700,
          a: 0,
          duration: 1800,
          delay: i * 600,
          repeat: -1,
          repeatDelay: 600,
          ease: 'Cubic.easeOut',
          onUpdate: () => {
            ring.clear();
            ring.lineStyle(3, PALETTE.player, st.a * 0.6);
            ring.strokeCircle(cx, 220, st.r);
          },
        });
      }
      const burst = this.add.particles(cx, 220, 'shard', {
        speed: { min: 120, max: 420 },
        lifespan: 1400,
        scale: { start: 1.6, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        tint: [PALETTE.player, PALETTE.ally, PALETTE.ability],
        blendMode: 'ADD',
        emitting: false,
      });
      burst.explode(60);
    }

    const rows: [string, string][] = [
      ['MATCH DURATION', `${Math.floor(r.duration / 60)}:${String(Math.floor(r.duration % 60)).padStart(2, '0')}`],
      ['ENEMY PROGRAMS DESTROYED', String(r.programsDestroyed)],
      ['BLACK ICE ELIMINATIONS', String(r.blackIceKills)],
      ['PLAYER DEATHS', String(r.playerDeaths)],
      ['FINAL LEVEL', String(r.finalLevel)],
    ];
    const px = cx - 400;
    const py = 380;
    const pw = 800;
    const ph = 340;
    neonPanel(this, px, py, pw, ph, accent, 'SESSION LOG');
    const sep = this.add.graphics();
    rows.forEach(([k, v], i) => {
      const y = py + 74 + i * 52;
      if (i > 0) {
        sep.lineStyle(1, accent, 0.18);
        sep.lineBetween(px + 34, y - 12, px + pw - 34, y - 12);
      }
      const a = this.add.text(px + 40, y, k, { fontFamily: FONT, fontSize: '24px', color: CSS.text }).setAlpha(0);
      const b = this.add
        .text(px + pw - 40, y - 2, v, { fontFamily: FONT, fontSize: '28px', color, fontStyle: 'bold' })
        .setOrigin(1, 0)
        .setAlpha(0);
      this.tweens.add({ targets: [a, b], alpha: 1, delay: 300 + i * 150, duration: 250 });
      this.tweens.add({ targets: b, scale: { from: 1.4, to: 1 }, delay: 300 + i * 150, duration: 250, ease: 'Back.easeOut' });
    });

    neonButton(this, cx, 800, 'RESTART BREACH', () => this.go('Game'), 520, accent, true);
    this.add.text(cx, 856, 'PRESS ENTER', { fontFamily: FONT, fontSize: '18px', color: CSS.text }).setOrigin(0.5).setAlpha(0.7);
    neonButton(this, cx, 940, 'MAIN MENU', () => this.go('Menu'), 360, PALETTE.ability);
    this.input.keyboard!.once('keydown-ENTER', () => this.go('Game'));
    this.cameras.main.fadeIn(400, 5, 8, 22);
  }

  private go(key: string): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(key);
  }
}
