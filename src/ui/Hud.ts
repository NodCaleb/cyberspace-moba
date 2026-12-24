import Phaser from 'phaser';
import { ARENA, VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';
import { Ev, type NotifyEvent } from '../core/events';
import type { AbilityId } from '../core/types';
import type { World } from '../core/World';
import type { WaveSpawner } from '../gameplay/WaveSpawner';

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const ICON_COLORS: Record<AbilityId, number> = {
  dataSpike: PALETTE.player,
  emp: PALETTE.ability,
  phase: PALETTE.ally,
  overload: PALETTE.warning,
};

interface AbilitySlot {
  id: AbilityId;
  frame: Phaser.GameObjects.Graphics;
  cdOverlay: Phaser.GameObjects.Graphics;
  cdText: Phaser.GameObjects.Text;
  lock: Phaser.GameObjects.Text;
  x: number;
  y: number;
  lastReady: boolean;
}

/** In-game HUD. Reads world state each frame and reacts to bus events. */
export class Hud {
  private scene: Phaser.Scene;
  private world: World;
  private spawner: WaveSpawner;
  private bars: Phaser.GameObjects.Graphics;
  private timer: Phaser.GameObjects.Text;
  private objective: Phaser.GameObjects.Text;
  private gateText: Phaser.GameObjects.Text;
  private frameText: Phaser.GameObjects.Text;
  private levelText: Phaser.GameObjects.Text;
  private hpText: Phaser.GameObjects.Text;
  private ramText: Phaser.GameObjects.Text;
  private xpText: Phaser.GameObjects.Text;
  private statsText: Phaser.GameObjects.Text;
  private waveText: Phaser.GameObjects.Text;
  private slots: AbilitySlot[] = [];
  private notice: Phaser.GameObjects.Text;
  private noticeTween: Phaser.Tweens.Tween | null = null;
  private deathOverlay: Phaser.GameObjects.Container;
  private deathCount: Phaser.GameObjects.Text;
  private failText: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, world: World, spawner: WaveSpawner) {
    this.scene = scene;
    this.world = world;
    this.spawner = spawner;
    const txt = (x: number, y: number, s: string, size = 16, color: string = CSS.text) =>
      scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color });

    const panels = scene.add.graphics();
    // Top bar.
    panels.fillStyle(PALETTE.bg, 0.88);
    panels.fillRect(0, 0, VIEW.width, ARENA.top - 12);
    panels.lineStyle(1, PALETTE.player, 0.4);
    panels.lineBetween(0, ARENA.top - 12, VIEW.width, ARENA.top - 12);
    // Bottom panels.
    const by = ARENA.bottom + 16;
    const drawPanel = (x: number, w: number) => {
      panels.fillStyle(PALETTE.bg, 0.9);
      panels.fillRect(x, by, w, VIEW.height - by - 12);
      panels.lineStyle(1, PALETTE.player, 0.5);
      panels.strokeRect(x, by, w, VIEW.height - by - 12);
      panels.lineStyle(3, PALETTE.player, 1);
      panels.lineBetween(x, by, x + 30, by);
      panels.lineBetween(x + w - 30, VIEW.height - 12, x + w, VIEW.height - 12);
    };
    drawPanel(40, 520);
    drawPanel(620, 680);
    drawPanel(1360, 520);

    this.bars = scene.add.graphics();
    this.gateText = txt(40, 14, 'ACCESS GATEWAY', 15, CSS.ally);
    this.frameText = txt(VIEW.width - 40, 14, 'CORPORATE MAINFRAME', 15, CSS.enemy).setOrigin(1, 0);
    this.timer = txt(VIEW.width / 2, 10, '0:00', 34, CSS.text).setOrigin(0.5, 0).setFontStyle('bold');
    this.objective = txt(VIEW.width / 2, 54, '', 14, CSS.warning).setOrigin(0.5, 0);

    this.levelText = txt(60, by + 14, 'LVL 1', 26, CSS.player).setFontStyle('bold');
    this.hpText = txt(170, by + 20, '', 14);
    this.ramText = txt(170, by + 66, '', 14);
    this.xpText = txt(60, by + 120, '', 13, CSS.ability);

    this.statsText = txt(1385, by + 18, '', 18, CSS.text).setLineSpacing(10);
    this.waveText = txt(1855, by + 18, '', 14, CSS.warning).setOrigin(1, 0).setAlign('right');

    const ids: { id: AbilityId; key: string; name: string }[] = [
      { id: 'dataSpike', key: 'Q', name: 'DATA SPIKE' },
      { id: 'emp', key: 'E', name: 'EMP PULSE' },
      { id: 'phase', key: 'SPC', name: 'PHASE SHIFT' },
      { id: 'overload', key: 'R', name: 'OVERLOAD' },
    ];
    ids.forEach((a, i) => {
      const x = 660 + i * 160 + 40;
      const y = by + 22;
      const color = ICON_COLORS[a.id];
      const frame = scene.add.graphics();
      this.drawIcon(frame, a.id, x, y, color);
      const cdOverlay = scene.add.graphics();
      const cdText = txt(x + 40, y + 40, '', 26, '#FFFFFF').setOrigin(0.5).setFontStyle('bold');
      txt(x + 40, y + 92, a.name, 12, CSS.text).setOrigin(0.5, 0);
      const keyBg = scene.add.graphics();
      keyBg.fillStyle(PALETTE.bg, 1);
      keyBg.fillRect(x - 8, y - 8, 36, 20);
      keyBg.lineStyle(1, color, 1);
      keyBg.strokeRect(x - 8, y - 8, 36, 20);
      txt(x + 10, y + 2, a.key, 12, CSS.text).setOrigin(0.5);
      const lock = txt(x + 40, y + 40, 'LVL 3', 14, CSS.warning).setOrigin(0.5).setVisible(false);
      this.slots.push({ id: a.id, frame, cdOverlay, cdText, lock, x, y, lastReady: true });
    });

    this.notice = txt(VIEW.width / 2, 150, '', 28, CSS.text).setOrigin(0.5).setFontStyle('bold').setAlpha(0).setStroke(CSS.bg, 5);
    this.failText = txt(VIEW.width / 2, by - 30, '', 16, CSS.warning).setOrigin(0.5).setAlpha(0).setStroke(CSS.bg, 4);

    // Death overlay.
    const shade = scene.add.rectangle(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 0x1a0010, 0.45);
    const title = txt(VIEW.width / 2, VIEW.height / 2 - 40, 'CONNECTION TERMINATED', 56, CSS.enemy).setOrigin(0.5).setFontStyle('bold').setStroke(CSS.bg, 6);
    this.deathCount = txt(VIEW.width / 2, VIEW.height / 2 + 30, '', 24, CSS.text).setOrigin(0.5);
    this.deathOverlay = scene.add.container(0, 0, [shade, title, this.deathCount]).setVisible(false).setDepth(50);

    const bus = world.bus;
    bus.on(Ev.NOTIFY, (n: NotifyEvent) => this.notify(n.text, n.color, n.duration));
    bus.on(Ev.ABILITY_FAILED, (reason: string) => this.fail(reason));
    bus.on(Ev.LEVEL_UP, (lvl: number) => this.notify(`LEVEL ${lvl} — SUBROUTINES UPGRADED`, CSS.player, 2));
    bus.on(Ev.STRUCTURE_DESTROYED, (e: { team: string; kind: string }) => {
      if (e.kind === 'firewall') {
        this.notify(e.team === 'enemy' ? 'ENEMY FIREWALL BREACHED — MAINFRAME EXPOSED' : 'ALLIED FIREWALL DOWN — GATEWAY EXPOSED', e.team === 'enemy' ? CSS.player : CSS.enemy, 3);
      }
    });
    bus.on(Ev.WAVE_SPAWNED, (n: number) => {
      if (n === 1) this.notify('PROGRAM WAVES DEPLOYED', CSS.ally, 2);
    });
  }

  private drawIcon(g: Phaser.GameObjects.Graphics, id: AbilityId, x: number, y: number, color: number): void {
    g.clear();
    g.fillStyle(PALETTE.bg2, 1);
    g.fillRect(x, y, 80, 80);
    g.lineStyle(2, color, 1);
    g.strokeRect(x, y, 80, 80);
    g.lineStyle(6, color, 0.15);
    g.strokeRect(x, y, 80, 80);
    const cx = x + 40;
    const cy = y + 40;
    g.lineStyle(3, color, 1);
    if (id === 'dataSpike') {
      g.fillStyle(color, 0.8);
      g.fillTriangle(cx - 22, cy + 18, cx + 24, cy - 20, cx - 12, cy + 26);
      g.lineBetween(cx - 26, cy + 26, cx + 24, cy - 20);
    } else if (id === 'emp') {
      g.strokeCircle(cx, cy, 8);
      g.strokeCircle(cx, cy, 18);
      g.lineStyle(2, color, 0.5);
      g.strokeCircle(cx, cy, 27);
    } else if (id === 'phase') {
      for (let i = 0; i < 3; i++) {
        g.lineStyle(3, color, 0.4 + i * 0.3);
        g.strokeTriangle(cx - 20 + i * 12, cy - 14, cx - 4 + i * 12, cy, cx - 20 + i * 12, cy + 14);
      }
    } else {
      g.strokeCircle(cx, cy, 22);
      g.lineBetween(cx - 6, cy - 20, cx + 4, cy - 2);
      g.lineBetween(cx + 4, cy - 2, cx - 4, cy + 2);
      g.lineBetween(cx - 4, cy + 2, cx + 6, cy + 20);
    }
  }

  notify(text: string, color: string = CSS.text, duration = 2): void {
    this.noticeTween?.stop();
    this.notice.setText(text).setColor(color).setAlpha(1).setScale(1.15);
    this.noticeTween = this.scene.tweens.add({
      targets: this.notice,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.noticeTween = this.scene.tweens.add({ targets: this.notice, alpha: 0, delay: duration * 1000, duration: 400 });
      },
    });
  }

  private fail(reason: string): void {
    this.failText.setText(reason).setAlpha(1);
    this.scene.tweens.killTweensOf(this.failText);
    this.scene.tweens.add({ targets: this.failText, alpha: 0, delay: 700, duration: 300 });
  }

  update(): void {
    const w = this.world;
    const p = w.player;
    const g = this.bars;
    g.clear();

    // Top structure bars.
    const bar = (x: number, y: number, wd: number, h: number, frac: number, color: number, rtl = false, shield = false) => {
      g.fillStyle(0x000000, 0.6);
      g.fillRect(x, y, wd, h);
      g.fillStyle(color, 0.2);
      g.fillRect(x, y, wd, h);
      const fw = wd * Phaser.Math.Clamp(frac, 0, 1);
      g.fillStyle(color, 1);
      g.fillRect(rtl ? x + wd - fw : x, y, fw, h);
      g.lineStyle(1, shield ? PALETTE.warning : color, shield ? 1 : 0.6);
      g.strokeRect(x - 2, y - 2, wd + 4, h + 4);
    };
    const ab = w.allyBase;
    const eb = w.enemyBase;
    bar(40, 40, 560, 18, ab.hp / ab.maxHp, PALETTE.ally, false, ab.isProtected());
    bar(VIEW.width - 600, 40, 560, 18, eb.hp / eb.maxHp, PALETTE.enemy, true, eb.isProtected());
    this.gateText.setText(`ACCESS GATEWAY  ${Math.ceil(ab.hp)}${ab.isProtected() ? '  [SHIELDED]' : ''}`);
    this.frameText.setText(`${eb.isProtected() ? '[SHIELDED]  ' : ''}${Math.ceil(eb.hp)}  CORPORATE MAINFRAME`);
    // Firewall pips.
    bar(40, 66, 200, 6, w.allyFirewall.hp / w.allyFirewall.maxHp, PALETTE.ally);
    bar(VIEW.width - 240, 66, 200, 6, w.enemyFirewall.hp / w.enemyFirewall.maxHp, PALETTE.enemy, true);

    this.timer.setText(fmtTime(w.time));
    this.objective.setText(
      w.enemyFirewall.alive ? 'OBJECTIVE: BREACH THE ENEMY FIREWALL NODE' : 'OBJECTIVE: DESTROY THE CORPORATE MAINFRAME',
    );

    // Player panel.
    const by = ARENA.bottom + 16;
    bar(170, by + 42, 370, 16, p.hp / p.maxHp, PALETTE.player);
    bar(170, by + 88, 370, 12, p.ram / p.maxRam, PALETTE.ability);
    bar(60, by + 142, 480, 6, p.progression.progress(), PALETTE.ability);
    this.levelText.setText(`LVL ${p.level}`);
    this.hpText.setText(`INTEGRITY ${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.ramText.setText(`RAM ${Math.floor(p.ram)} / ${p.maxRam}`);
    this.xpText.setText(p.level >= 5 ? 'EXTRACTED DATA: MAX LEVEL' : `EXTRACTED DATA ${p.progression.xp}  (+${p.progression.xpToNext()} TO NEXT)`);

    // Abilities.
    for (const st of p.abilities.states()) {
      const s = this.slots.find((x) => x.id === st.id)!;
      s.cdOverlay.clear();
      const ready = !st.locked && st.remaining <= 0 && st.affordable;
      if (st.locked) {
        s.cdOverlay.fillStyle(0x000000, 0.75);
        s.cdOverlay.fillRect(s.x, s.y, 80, 80);
      } else if (st.remaining > 0) {
        const frac = st.remaining / st.cooldown;
        s.cdOverlay.fillStyle(0x000000, 0.7);
        s.cdOverlay.fillRect(s.x, s.y + 80 * (1 - frac), 80, 80 * frac);
      } else if (!st.affordable) {
        s.cdOverlay.fillStyle(0x2a0a40, 0.7);
        s.cdOverlay.fillRect(s.x, s.y, 80, 80);
      }
      if (ready && !s.lastReady) {
        s.cdOverlay.lineStyle(4, 0xffffff, 1);
        s.cdOverlay.strokeRect(s.x - 2, s.y - 2, 84, 84);
      }
      s.lastReady = ready;
      s.cdText.setText(!st.locked && st.remaining > 0 ? st.remaining.toFixed(st.remaining < 1 ? 1 : 0) : '');
      s.lock.setVisible(st.locked);
      s.frame.setAlpha(ready ? 1 : 0.55);
      // RAM cost indicator.
      s.cdOverlay.fillStyle(st.affordable ? PALETTE.ability : PALETTE.enemy, 1);
      s.cdOverlay.fillRect(s.x + 60, s.y + 70, 20, 10);
    }

    this.statsText.setText(
      `ELIMINATIONS   ${w.stats.blackIceKills}\nDEATHS         ${w.stats.playerDeaths}\nPROGRAMS       ${w.stats.programsDestroyed}`,
    );
    this.waveText.setText(`WAVE ${this.spawner.wave}\nNEXT IN ${Math.ceil(this.spawner.timeToNext())}s`);

    this.deathOverlay.setVisible(!p.alive && !w.ended);
    if (!p.alive) this.deathCount.setText(`RECONNECTING IN ${Math.max(0, p.respawnIn).toFixed(1)}s`);
  }
}
