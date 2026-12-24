import Phaser from 'phaser';
import { DIFFICULTY, DIFFICULTY_ORDER, VIEW, type DifficultyId } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';
import { digitalBackdrop, glitchTitle, neonButton, neonPanel } from '../ui/screens';

export class MenuScene extends Phaser.Scene {
  private started = false;

  constructor() {
    super('Menu');
  }

  create(): void {
    this.started = false;
    digitalBackdrop(this);
    const cx = VIEW.width / 2;

    glitchTitle(this, cx, 180, 'NEURAL BREACH', 132, CSS.player);
    const sub = this.add
      .text(cx, 278, '// UNAUTHORIZED CONNECTION ESTABLISHED //', { fontFamily: FONT, fontSize: '24px', color: CSS.ability })
      .setOrigin(0.5);
    this.tweens.add({ targets: sub, alpha: { from: 1, to: 0.65 }, duration: 120, yoyo: true, repeat: -1, repeatDelay: 2800 });

    this.add
      .text(
        cx,
        370,
        'You are a netrunner jacked into a hostile megacorp network.\n' +
          'Breach the FIREWALL NODE, crash the CORPORATE MAINFRAME —\n' +
          'before Black ICE and its Sentinels sever your ACCESS GATEWAY.',
        { fontFamily: FONT, fontSize: '24px', color: CSS.text, align: 'center', lineSpacing: 10 },
      )
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.bg, 6, false, true);

    neonButton(this, cx, 520, 'START BREACH', () => this.start(), 520, PALETTE.player, true);
    this.add
      .text(cx, 578, 'PRESS ENTER OR CLICK', { fontFamily: FONT, fontSize: '18px', color: CSS.text })
      .setOrigin(0.5)
      .setAlpha(0.7);

    this.difficultySelector(cx, 622);

    // Controls panel (left).
    const top = 676;
    const ph = 350;
    const lx = cx - 700;
    neonPanel(this, lx, top, 680, ph, PALETTE.player, 'CONTROLS');
    const controls: [string, string][] = [
      ['W A S D', 'Move'],
      ['MOUSE', 'Aim'],
      ['LMB  hold', 'Packet Injection — basic attack'],
      ['Q', 'Data Spike — piercing lance'],
      ['E', 'EMP Pulse — area damage + slow'],
      ['SPACE', 'Phase Shift — invulnerable dash'],
      ['R', 'System Overload — ultimate (LVL 3)'],
      ['ESC', 'Pause / resume'],
    ];
    const keys = this.add.graphics();
    controls.forEach(([k, d], i) => {
      const y = top + 66 + i * 35;
      const kw = 132;
      keys.fillStyle(PALETTE.player, 0.1);
      keys.fillRect(lx + 34, y - 2, kw, 28);
      keys.lineStyle(1, PALETTE.player, 0.6);
      keys.strokeRect(lx + 34, y - 2, kw, 28);
      this.add.text(lx + 34 + kw / 2, y + 12, k, { fontFamily: FONT, fontSize: '18px', color: CSS.player, fontStyle: 'bold' }).setOrigin(0.5);
      this.add.text(lx + 188, y + 1, d, { fontFamily: FONT, fontSize: '20px', color: CSS.text });
    });

    // Objective panel (right).
    const rx = cx + 20;
    neonPanel(this, rx, top, 680, ph, PALETTE.warning, 'OBJECTIVE');
    const steps: [string, string, string][] = [
      ['01', 'Push the lane with your allied Daemons.', CSS.ally],
      ['02', 'Breach the enemy FIREWALL NODE.\nThe mainframe is shielded while it stands.', CSS.warning],
      ['03', 'Crash the CORPORATE MAINFRAME.', CSS.enemy],
      ['04', 'Defend your ACCESS GATEWAY. Recharge near it.', CSS.player],
    ];
    let sy = top + 66;
    for (const [n, s, col] of steps) {
      this.add.text(rx + 34, sy, n, { fontFamily: FONT, fontSize: '22px', color: col, fontStyle: 'bold' });
      const t = this.add.text(rx + 84, sy + 1, s, { fontFamily: FONT, fontSize: '20px', color: CSS.text, lineSpacing: 4 });
      sy += t.height + 22;
    }
    this.add
      .text(rx + 34, top + ph - 44, '⚠  BLACK ICE hunts intruders. Watch for amber telegraphs.', {
        fontFamily: FONT,
        fontSize: '18px',
        color: CSS.blackIce,
      })
      .setAlpha(0.95);

    this.add
      .text(cx, VIEW.height - 34, 'NEURAL BREACH // single-player intrusion sim', { fontFamily: FONT, fontSize: '16px', color: CSS.text })
      .setOrigin(0.5)
      .setAlpha(0.45);

    this.input.keyboard!.once('keydown-ENTER', () => this.start());
    this.cameras.main.fadeIn(300, 5, 8, 22);
  }

  private difficultySelector(cx: number, y: number): void {
    const colors: Record<DifficultyId, number> = { easy: PALETTE.ally, normal: PALETTE.player, hard: PALETTE.blackIce };
    const w = 250;
    const gap = 16;
    this.add
      .text(cx - (w * 3 + gap * 2) / 2 - 24, y, 'THREAT LEVEL', { fontFamily: FONT, fontSize: '18px', color: CSS.warning })
      .setOrigin(1, 0.5);
    const chips = DIFFICULTY_ORDER.map((id, i) => {
      const x = cx + (i - 1) * (w + gap);
      const bg = this.add.rectangle(x, y, w, 40, PALETTE.bg2, 0.9).setInteractive({ useHandCursor: true });
      const label = this.add.text(x, y, DIFFICULTY[id].label, { fontFamily: FONT, fontSize: '18px', color: CSS.text }).setOrigin(0.5);
      bg.on('pointerdown', () => select(id));
      return { id, bg, label };
    });
    const select = (id: DifficultyId) => {
      this.registry.set('difficulty', id);
      for (const c of chips) {
        const on = c.id === id;
        c.bg.setStrokeStyle(on ? 2 : 1, colors[c.id], on ? 1 : 0.35).setFillStyle(on ? colors[c.id] : PALETTE.bg2, on ? 0.18 : 0.9);
        c.label.setAlpha(on ? 1 : 0.55).setFontStyle(on ? 'bold' : 'normal');
      }
    };
    select((this.registry.get('difficulty') as DifficultyId) ?? 'normal');
    const step = (d: number) => {
      const cur = DIFFICULTY_ORDER.indexOf((this.registry.get('difficulty') as DifficultyId) ?? 'normal');
      select(DIFFICULTY_ORDER[Phaser.Math.Clamp(cur + d, 0, DIFFICULTY_ORDER.length - 1)]);
    };
    this.input.keyboard!.on('keydown-LEFT', () => step(-1));
    this.input.keyboard!.on('keydown-RIGHT', () => step(1));
  }

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.cameras.main.flash(120, 0, 245, 255);
    this.cameras.main.fadeOut(320, 5, 8, 22);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.started = false;
      this.scene.start('Game');
    });
  }
}
