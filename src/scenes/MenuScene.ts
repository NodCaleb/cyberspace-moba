import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT } from '../config/palette';
import { digitalBackdrop, glitchTitle, neonButton } from '../ui/screens';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    digitalBackdrop(this);
    const cx = VIEW.width / 2;
    glitchTitle(this, cx, 200, 'NEURAL BREACH', 120, CSS.player);
    this.add
      .text(cx, 290, '// UNAUTHORIZED CONNECTION ESTABLISHED //', { fontFamily: FONT, fontSize: '22px', color: CSS.ability })
      .setOrigin(0.5);

    this.add
      .text(
        cx,
        390,
        'You are a netrunner jacked into the network of a hostile megacorp.\n' +
          'Breach the FIREWALL NODE, then crash the CORPORATE MAINFRAME\n' +
          'before Black ICE and its Sentinels sever your ACCESS GATEWAY.',
        { fontFamily: FONT, fontSize: '22px', color: CSS.text, align: 'center', lineSpacing: 8 },
      )
      .setOrigin(0.5);

    neonButton(this, cx, 540, 'START BREACH  [ENTER]', () => this.start());

    const controls = [
      ['W A S D', 'Move'],
      ['MOUSE', 'Aim'],
      ['LMB (hold)', 'Packet Injection'],
      ['Q', 'Data Spike — piercing lance'],
      ['E', 'EMP Pulse — area damage + slow'],
      ['SPACE', 'Phase Shift — invulnerable dash'],
      ['R', 'System Overload — ultimate (LVL 3)'],
      ['ESC', 'Pause / resume'],
    ];
    const left = cx - 330;
    this.add.text(left, 640, 'CONTROLS', { fontFamily: FONT, fontSize: '18px', color: CSS.warning });
    controls.forEach(([k, d], i) => {
      this.add.text(left, 672 + i * 30, k, { fontFamily: FONT, fontSize: '18px', color: CSS.player, fontStyle: 'bold' });
      this.add.text(left + 170, 672 + i * 30, d, { fontFamily: FONT, fontSize: '18px', color: CSS.text });
    });
    this.add
      .text(cx, 1000, 'Your base is shielded while its firewall stands. So is theirs.  Recharge near your gateway.', {
        fontFamily: FONT,
        fontSize: '17px',
        color: CSS.warning,
      })
      .setOrigin(0.5)
      .setAlpha(0.8);

    this.input.keyboard!.once('keydown-ENTER', () => this.start());
  }

  private started = false;

  private start(): void {
    if (this.started) return;
    this.started = true;
    this.cameras.main.fadeOut(300, 5, 8, 22);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.started = false;
      this.scene.start('Game');
    });
  }
}
