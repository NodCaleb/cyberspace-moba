import Phaser from 'phaser';
import { ARENA, MINIONS, PLAYER, STRUCTURES, VIEW } from '../config/balance';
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

// Layout constants (logical 1920x1080). Minimum font is 14px so text stays legible at 1366x768 (~0.71 scale).
const TOP_H = ARENA.top - 14;
const BY = ARENA.bottom + 14;
const BH = VIEW.height - BY - 10;
const SLOT = 92;
const SLOT_GAP = 68;
const CENTER_X = 612;
const CENTER_W = 696;
const SLOT_X0 = CENTER_X + (CENTER_W - (4 * SLOT + 3 * SLOT_GAP)) / 2;

interface AbilitySlot {
  id: AbilityId;
  frame: Phaser.GameObjects.Graphics;
  cdOverlay: Phaser.GameObjects.Graphics;
  flash: Phaser.GameObjects.Graphics;
  cdText: Phaser.GameObjects.Text;
  costText: Phaser.GameObjects.Text;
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
  private frames: Phaser.GameObjects.Graphics;
  private timer: Phaser.GameObjects.Text;
  private objective: Phaser.GameObjects.Text;
  private gateVal: Phaser.GameObjects.Text;
  private frameVal: Phaser.GameObjects.Text;
  private levelText: Phaser.GameObjects.Text;
  private hpText: Phaser.GameObjects.Text;
  private ramText: Phaser.GameObjects.Text;
  private xpText: Phaser.GameObjects.Text;
  private xpNext: Phaser.GameObjects.Text;
  private statVals: Phaser.GameObjects.Text[] = [];
  private waveText: Phaser.GameObjects.Text;
  private slots: AbilitySlot[] = [];
  private notice: Phaser.GameObjects.Text;
  private noticeBand: Phaser.GameObjects.Graphics;
  private noticeTween: Phaser.Tweens.Tween | null = null;
  private failText: Phaser.GameObjects.Text;
  private deathOverlay: Phaser.GameObjects.Container;
  private deathCount: Phaser.GameObjects.Text;
  private deathTitle: Phaser.GameObjects.Text;
  private deathGhost: Phaser.GameObjects.Text;
  private deathBar: Phaser.GameObjects.Graphics;
  private t = 0;
  private flickerT = 3;

  constructor(scene: Phaser.Scene, world: World, spawner: WaveSpawner) {
    this.scene = scene;
    this.world = world;
    this.spawner = spawner;
    const txt = (x: number, y: number, s: string, size = 16, color: string = CSS.text) =>
      scene.add.text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color });

    // ---------- Static panels ----------
    const panels = scene.add.graphics();
    this.frames = scene.add.graphics();
    // Top bar with subtle gradient and a centre timer housing.
    panels.fillGradientStyle(PALETTE.bg, PALETTE.bg, PALETTE.bg2, PALETTE.bg2, 0.97, 0.97, 0.92, 0.92);
    panels.fillRect(0, 0, VIEW.width, TOP_H);
    this.frames.lineStyle(1, PALETTE.player, 0.45);
    this.frames.lineBetween(0, TOP_H, VIEW.width, TOP_H);
    this.frames.lineStyle(3, PALETTE.player, 0.9);
    this.frames.lineBetween(VIEW.width / 2 - 160, TOP_H, VIEW.width / 2 + 160, TOP_H);
    const cx = VIEW.width / 2;
    const housing = [
      new Phaser.Math.Vector2(cx - 130, 0),
      new Phaser.Math.Vector2(cx + 130, 0),
      new Phaser.Math.Vector2(cx + 110, 54),
      new Phaser.Math.Vector2(cx - 110, 54),
    ];
    panels.fillStyle(PALETTE.bg2, 1);
    panels.fillPoints(housing, true);
    this.frames.lineStyle(1.5, PALETTE.player, 0.7);
    this.frames.strokePoints(housing, true);

    // Bottom panels (chamfered).
    const drawPanel = (x: number, w: number, color: number) => {
      const c = 14;
      const y = BY;
      const h = BH;
      const pts = [
        new Phaser.Math.Vector2(x + c, y),
        new Phaser.Math.Vector2(x + w, y),
        new Phaser.Math.Vector2(x + w, y + h - c),
        new Phaser.Math.Vector2(x + w - c, y + h),
        new Phaser.Math.Vector2(x, y + h),
        new Phaser.Math.Vector2(x, y + c),
      ];
      panels.fillStyle(PALETTE.bg, 0.94);
      panels.fillPoints(pts, true);
      this.frames.lineStyle(6, color, 0.07);
      this.frames.strokePoints(pts, true);
      this.frames.lineStyle(1, color, 0.5);
      this.frames.strokePoints(pts, true);
      this.frames.lineStyle(3, color, 1);
      this.frames.lineBetween(x + c, y, x + c + 44, y);
      this.frames.lineBetween(x, y + c, x + c, y);
      this.frames.lineBetween(x + w - c - 44, y + h, x + w - c, y + h);
      this.frames.lineBetween(x + w - c, y + h, x + w, y + h - c);
    };
    drawPanel(24, 560, PALETTE.player);
    drawPanel(CENTER_X, CENTER_W, PALETTE.ability);
    drawPanel(1336, 560, PALETTE.player);

    // CRT scanlines over HUD bands only (keeps the arena crisp).
    if (scene.textures.exists('scanline')) {
      scene.add.tileSprite(VIEW.width / 2, TOP_H / 2, VIEW.width, TOP_H, 'scanline').setAlpha(0.12);
      scene.add.tileSprite(VIEW.width / 2, BY + BH / 2, VIEW.width, BH + 4, 'scanline').setAlpha(0.12);
    }

    this.bars = scene.add.graphics();

    // ---------- Top: structures, timer, objective ----------
    txt(40, 10, 'ACCESS GATEWAY', 18, CSS.ally).setFontStyle('bold');
    this.gateVal = txt(600, 11, '', 16, CSS.text).setOrigin(1, 0);
    txt(VIEW.width - 40, 10, 'CORPORATE MAINFRAME', 18, CSS.enemy).setOrigin(1, 0).setFontStyle('bold');
    this.frameVal = txt(VIEW.width - 600, 11, '', 16, CSS.text);
    txt(40, 60, 'FIREWALL', 14, CSS.ally).setAlpha(0.85);
    txt(VIEW.width - 40, 60, 'FIREWALL', 14, CSS.enemy).setOrigin(1, 0).setAlpha(0.85);
    this.timer = txt(cx, 4, '0:00', 38, CSS.text).setOrigin(0.5, 0).setFontStyle('bold');
    this.timer.setShadow(0, 0, CSS.player, 10, false, true);
    this.objective = txt(cx, 60, '', 17, CSS.warning).setOrigin(0.5, 0);

    // ---------- Bottom-left: player ----------
    const badge = scene.add.graphics();
    const hexPts = Array.from({ length: 6 }, (_, i) => {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      return new Phaser.Math.Vector2(86 + Math.cos(a) * 46, BY + 62 + Math.sin(a) * 46);
    });
    badge.fillStyle(PALETTE.player, 0.1);
    badge.fillPoints(hexPts, true);
    badge.lineStyle(6, PALETTE.player, 0.12);
    badge.strokePoints(hexPts, true);
    badge.lineStyle(2, PALETTE.player, 1);
    badge.strokePoints(hexPts, true);
    txt(86, BY + 30, 'LVL', 14, CSS.player).setOrigin(0.5);
    this.levelText = txt(86, BY + 68, '1', 40, CSS.text).setOrigin(0.5).setFontStyle('bold');
    this.levelText.setShadow(0, 0, CSS.player, 10, false, true);

    txt(150, BY + 14, 'INTEGRITY', 16, CSS.player).setFontStyle('bold');
    this.hpText = txt(568, BY + 14, '', 16).setOrigin(1, 0);
    txt(150, BY + 64, 'RAM', 16, CSS.ability).setFontStyle('bold');
    this.ramText = txt(568, BY + 64, '', 16).setOrigin(1, 0);
    this.xpText = txt(40, BY + 112, '', 15, CSS.ability);
    this.xpNext = txt(568, BY + 112, '', 15, CSS.text).setOrigin(1, 0).setAlpha(0.8);

    // ---------- Bottom-center: abilities ----------
    const ids: { id: AbilityId; key: string; name: string }[] = [
      { id: 'dataSpike', key: 'Q', name: 'DATA SPIKE' },
      { id: 'emp', key: 'E', name: 'EMP PULSE' },
      { id: 'phase', key: 'SPACE', name: 'PHASE SHIFT' },
      { id: 'overload', key: 'R', name: 'OVERLOAD' },
    ];
    ids.forEach((a, i) => {
      const x = SLOT_X0 + i * (SLOT + SLOT_GAP);
      const y = BY + 22;
      const color = ICON_COLORS[a.id];
      const frame = scene.add.graphics();
      this.drawIcon(frame, a.id, x, y, color);
      const cdOverlay = scene.add.graphics();
      const flash = scene.add.graphics().setBlendMode('ADD').setAlpha(0);
      flash.fillStyle(color, 0.5);
      flash.fillRect(x, y, SLOT, SLOT);
      flash.lineStyle(3, 0xffffff, 1);
      flash.strokeRect(x - 3, y - 3, SLOT + 6, SLOT + 6);
      const cdText = txt(x + SLOT / 2, y + SLOT / 2, '', 32, '#FFFFFF').setOrigin(0.5).setFontStyle('bold').setStroke(CSS.bg, 5);
      txt(x + SLOT / 2, y + SLOT + 8, a.name, 15, CSS.text).setOrigin(0.5, 0);
      const keyBg = scene.add.graphics();
      const kw = a.key.length > 1 ? 64 : 30;
      keyBg.fillStyle(PALETTE.bg, 1);
      keyBg.fillRect(x - 6, y - 12, kw, 24);
      keyBg.lineStyle(1.5, color, 1);
      keyBg.strokeRect(x - 6, y - 12, kw, 24);
      txt(x - 6 + kw / 2, y, a.key, 15, CSS.text).setOrigin(0.5).setFontStyle('bold');
      const costText = txt(x + SLOT - 4, y + SLOT - 3, '', 14, CSS.text).setOrigin(1, 1).setFontStyle('bold');
      const lock = txt(x + SLOT / 2, y + SLOT / 2, 'LVL 3', 18, CSS.warning).setOrigin(0.5).setVisible(false).setFontStyle('bold');
      this.slots.push({ id: a.id, frame, cdOverlay, flash, cdText, costText, lock, x, y, lastReady: true });
    });

    // ---------- Bottom-right: session stats ----------
    const stats: [string, string][] = [
      ['ELIMINATIONS', CSS.blackIce],
      ['DEATHS', CSS.enemy],
      ['PROGRAMS', CSS.ally],
    ];
    stats.forEach(([label, col], i) => {
      const x = 1364 + i * 176;
      txt(x, BY + 16, label, 15, col).setFontStyle('bold');
      this.statVals.push(txt(x, BY + 40, '0', 44, CSS.text).setFontStyle('bold'));
      if (i > 0) this.frames.lineStyle(1, PALETTE.player, 0.2).lineBetween(x - 14, BY + 18, x - 14, BY + 92);
    });
    txt(1364 + 352, BY + 92, 'DESTROYED', 14, CSS.text).setAlpha(0.6);
    this.waveText = txt(1364, BY + 114, '', 16, CSS.warning);

    // ---------- Notices ----------
    this.noticeBand = scene.add.graphics().setAlpha(0);
    this.notice = txt(cx, 150, '', 30, CSS.text).setOrigin(0.5).setFontStyle('bold').setAlpha(0).setStroke(CSS.bg, 6);
    this.failText = txt(cx, BY - 34, '', 18, CSS.warning).setOrigin(0.5).setAlpha(0).setStroke(CSS.bg, 5);

    // ---------- Death overlay ----------
    const shade = scene.add.rectangle(cx, VIEW.height / 2, VIEW.width, VIEW.height, 0x1a0010, 0.5);
    const vig = scene.textures.exists('vignette')
      ? scene.add.image(cx, VIEW.height / 2, 'vignette').setDisplaySize(VIEW.width, VIEW.height).setTint(PALETTE.enemy).setAlpha(0.9)
      : scene.add.rectangle(0, 0, 1, 1, 0, 0);
    const scan = scene.textures.exists('scanline')
      ? scene.add.tileSprite(cx, VIEW.height / 2, VIEW.width, VIEW.height, 'scanline').setAlpha(0.35)
      : scene.add.rectangle(0, 0, 1, 1, 0, 0);
    const band = scene.add.graphics();
    band.fillStyle(PALETTE.bg, 0.85);
    band.fillRect(0, VIEW.height / 2 - 110, VIEW.width, 220);
    band.lineStyle(2, PALETTE.enemy, 0.9);
    band.lineBetween(0, VIEW.height / 2 - 110, VIEW.width, VIEW.height / 2 - 110);
    band.lineBetween(0, VIEW.height / 2 + 110, VIEW.width, VIEW.height / 2 + 110);
    this.deathGhost = txt(cx, VIEW.height / 2 - 44, 'CONNECTION TERMINATED', 64, CSS.player).setOrigin(0.5).setFontStyle('bold').setAlpha(0.45).setBlendMode('ADD');
    this.deathTitle = txt(cx, VIEW.height / 2 - 44, 'CONNECTION TERMINATED', 64, CSS.enemy).setOrigin(0.5).setFontStyle('bold');
    this.deathTitle.setShadow(0, 0, CSS.enemy, 18, false, true);
    this.deathCount = txt(cx, VIEW.height / 2 + 30, '', 26, CSS.text).setOrigin(0.5);
    this.deathBar = scene.add.graphics();
    this.deathOverlay = scene.add
      .container(0, 0, [shade, vig, scan, band, this.deathGhost, this.deathTitle, this.deathCount, this.deathBar])
      .setVisible(false)
      .setDepth(50);

    // ---------- Bus ----------
    const bus = world.bus;
    bus.on(Ev.NOTIFY, (n: NotifyEvent) => this.notify(n.text, n.color, n.duration));
    bus.on(Ev.ABILITY_FAILED, (reason: string) => this.fail(reason));
    bus.on(Ev.ABILITY_CAST, (id: AbilityId) => this.pulseSlot(id, 0.9));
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
    const S = SLOT;
    g.clear();
    g.fillStyle(PALETTE.bg2, 1);
    g.fillRect(x, y, S, S);
    g.fillStyle(color, 0.08);
    g.fillRect(x, y + S / 2, S, S / 2);
    g.lineStyle(8, color, 0.12);
    g.strokeRect(x, y, S, S);
    g.lineStyle(2, color, 1);
    g.strokeRect(x, y, S, S);
    const cx = x + S / 2;
    const cy = y + S / 2 - 2;
    g.lineStyle(3, color, 1);
    if (id === 'dataSpike') {
      g.fillStyle(color, 0.8);
      g.fillTriangle(cx - 22, cy + 18, cx + 26, cy - 22, cx - 12, cy + 26);
      g.lineBetween(cx - 28, cy + 28, cx + 26, cy - 22);
    } else if (id === 'emp') {
      g.strokeCircle(cx, cy, 8);
      g.strokeCircle(cx, cy, 19);
      g.lineStyle(2, color, 0.5);
      g.strokeCircle(cx, cy, 29);
    } else if (id === 'phase') {
      for (let i = 0; i < 3; i++) {
        g.lineStyle(3, color, 0.4 + i * 0.3);
        g.strokeTriangle(cx - 22 + i * 13, cy - 16, cx - 4 + i * 13, cy, cx - 22 + i * 13, cy + 16);
      }
    } else {
      g.strokeCircle(cx, cy, 24);
      g.lineBetween(cx - 6, cy - 22, cx + 5, cy - 2);
      g.lineBetween(cx + 5, cy - 2, cx - 5, cy + 2);
      g.lineBetween(cx - 5, cy + 2, cx + 6, cy + 22);
    }
  }

  private pulseSlot(id: AbilityId, from: number): void {
    const s = this.slots.find((x) => x.id === id);
    if (!s) return;
    this.scene.tweens.killTweensOf(s.flash);
    s.flash.setAlpha(from);
    this.scene.tweens.add({ targets: s.flash, alpha: 0, duration: 320, ease: 'Cubic.easeOut' });
  }

  notify(text: string, color: string = CSS.text, duration = 2): void {
    this.noticeTween?.stop();
    this.scene.tweens.killTweensOf(this.noticeBand);
    this.notice.setText(text).setColor(color).setAlpha(1).setScale(1.15);
    const w = Math.min(VIEW.width - 200, this.notice.width + 160);
    const col = Phaser.Display.Color.HexStringToColor(color).color;
    const b = this.noticeBand;
    b.clear();
    b.fillStyle(PALETTE.bg, 0.75);
    b.fillRect(VIEW.width / 2 - w / 2, 126, w, 48);
    b.lineStyle(2, col, 0.9);
    b.lineBetween(VIEW.width / 2 - w / 2, 126, VIEW.width / 2 - w / 2 + 40, 126);
    b.lineBetween(VIEW.width / 2 + w / 2 - 40, 174, VIEW.width / 2 + w / 2, 174);
    b.lineStyle(1, col, 0.35);
    b.strokeRect(VIEW.width / 2 - w / 2, 126, w, 48);
    b.setAlpha(1);
    this.noticeTween = this.scene.tweens.add({
      targets: this.notice,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.noticeTween = this.scene.tweens.add({ targets: [this.notice, this.noticeBand], alpha: 0, delay: duration * 1000, duration: 400 });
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
    const dt = this.scene.game.loop.delta / 1000;
    this.t += dt;
    g.clear();

    // Subtle frame flicker (rare, short) — never touches text so readability is unaffected.
    this.flickerT -= dt;
    if (this.flickerT <= 0) {
      this.flickerT = 2.5 + Math.random() * 4;
      this.frames.setAlpha(0.5);
    } else if (this.frames.alpha < 1) {
      this.frames.setAlpha(Math.min(1, this.frames.alpha + dt * 6));
    }

    const bar = (x: number, y: number, wd: number, h: number, frac: number, color: number, rtl = false, shield = false, segs = 0) => {
      g.fillStyle(0x000000, 0.6);
      g.fillRect(x, y, wd, h);
      g.fillStyle(color, 0.16);
      g.fillRect(x, y, wd, h);
      const fw = wd * Phaser.Math.Clamp(frac, 0, 1);
      const fx = rtl ? x + wd - fw : x;
      g.fillStyle(color, 1);
      g.fillRect(fx, y, fw, h);
      if (h >= 10 && fw > 0) {
        g.fillStyle(0xffffff, 0.25);
        g.fillRect(fx, y, fw, Math.max(2, h * 0.25));
      }
      if (segs > 0) {
        g.lineStyle(1, 0x000000, 0.55);
        for (let i = 1; i < segs; i++) g.lineBetween(x + (wd * i) / segs, y, x + (wd * i) / segs, y + h);
      }
      if (shield) {
        g.lineStyle(2, PALETTE.warning, 0.6 + Math.sin(this.t * 5) * 0.35);
        g.strokeRect(x - 3, y - 3, wd + 6, h + 6);
      } else {
        g.lineStyle(1, color, 0.6);
        g.strokeRect(x - 2, y - 2, wd + 4, h + 4);
      }
    };

    // Top structure bars.
    const ab = w.allyBase;
    const eb = w.enemyBase;
    const abS = ab.isProtected();
    const ebS = eb.isProtected();
    bar(40, 36, 560, 18, ab.hp / ab.maxHp, PALETTE.ally, false, abS, 20);
    bar(VIEW.width - 600, 36, 560, 18, eb.hp / eb.maxHp, PALETTE.enemy, true, ebS, 20);
    this.gateVal.setText(`${abS ? '◈ SHIELDED   ' : ''}${Math.ceil(ab.hp)}`).setColor(abS ? CSS.warning : CSS.text);
    this.frameVal.setText(`${Math.ceil(eb.hp)}${ebS ? '   SHIELDED ◈' : ''}`).setColor(ebS ? CSS.warning : CSS.text);
    bar(130, 64, 200, 8, w.allyFirewall.hp / w.allyFirewall.maxHp, PALETTE.ally);
    bar(VIEW.width - 330, 64, 200, 8, w.enemyFirewall.hp / w.enemyFirewall.maxHp, PALETTE.enemy, true);

    const overtime = w.time >= STRUCTURES.overtimeStart;
    this.timer.setText(fmtTime(w.time)).setColor(overtime ? CSS.warning : CSS.text);
    this.objective.setText(
      overtime
        ? '◆ OVERTIME — STRUCTURES DECAYING ◆'
        : w.enemyFirewall.alive
          ? '◆ OBJECTIVE: BREACH THE ENEMY FIREWALL NODE ◆'
          : '◆ OBJECTIVE: DESTROY THE CORPORATE MAINFRAME ◆',
    );

    // Player panel.
    const hpFrac = p.hp / p.maxHp;
    bar(150, BY + 38, 418, 18, hpFrac, hpFrac < 0.3 ? PALETTE.enemy : PALETTE.player, false, false, 10);
    bar(150, BY + 88, 418, 12, p.ram / p.maxRam, PALETTE.ability, false, false, 10);
    bar(40, BY + 136, 528, 6, p.progression.progress(), PALETTE.ability);
    this.levelText.setText(String(p.level));
    this.hpText.setText(`${Math.ceil(p.hp)} / ${p.maxHp}`).setColor(hpFrac < 0.3 ? CSS.enemy : CSS.text);
    this.ramText.setText(`${Math.floor(p.ram)} / ${p.maxRam}`);
    if (p.level >= 5) {
      this.xpText.setText('EXTRACTED DATA  ▸ MAX LEVEL');
      this.xpNext.setText('');
    } else {
      this.xpText.setText(`EXTRACTED DATA  ${p.progression.xp}`);
      this.xpNext.setText(`+${p.progression.xpToNext()} TO LVL ${p.level + 1}`);
    }

    // Abilities.
    for (const st of p.abilities.states()) {
      const s = this.slots.find((x) => x.id === st.id);
      if (!s) continue;
      const o = s.cdOverlay;
      o.clear();
      const affordable = st.affordable;
      const ready = !st.locked && st.remaining <= 0 && affordable;
      if (st.locked) {
        o.fillStyle(0x000000, 0.78);
        o.fillRect(s.x, s.y, SLOT, SLOT);
      } else if (st.remaining > 0) {
        const frac = st.remaining / st.cooldown;
        o.fillStyle(0x000000, 0.72);
        o.fillRect(s.x, s.y + SLOT * (1 - frac), SLOT, SLOT * frac);
        o.lineStyle(2, ICON_COLORS[s.id], 0.9);
        o.lineBetween(s.x, s.y + SLOT * (1 - frac), s.x + SLOT, s.y + SLOT * (1 - frac));
      } else if (!affordable) {
        o.fillStyle(0x2a0a40, 0.72);
        o.fillRect(s.x, s.y, SLOT, SLOT);
      }
      if (ready && !s.lastReady) this.pulseSlot(s.id, 0.7);
      s.lastReady = ready;
      s.cdText.setText(!st.locked && st.remaining > 0 ? st.remaining.toFixed(st.remaining < 1 ? 1 : 0) : '');
      s.lock.setVisible(st.locked);
      s.frame.setAlpha(ready ? 1 : 0.5);
      // RAM cost chip: purple when affordable, red when not.
      o.fillStyle(affordable ? PALETTE.ability : PALETTE.enemy, 0.95);
      o.fillRect(s.x + SLOT - 34, s.y + SLOT - 20, 34, 20);
      s.costText.setText(String(st.ramCost)).setColor(affordable ? CSS.text : '#FFFFFF');
    }

    const stats = [w.stats.blackIceKills, w.stats.playerDeaths, w.stats.programsDestroyed];
    for (let i = 0; i < 3; i++) this.statVals[i].setText(String(stats[i]));
    const tn = this.spawner.timeToNext();
    this.waveText.setText(`WAVE ${this.spawner.wave}   ▸ NEXT IN ${Math.ceil(tn)}s`);
    bar(1364, BY + 140, 504, 4, 1 - tn / MINIONS.waveInterval, PALETTE.warning);

    // Death overlay.
    const dead = !p.alive && !w.ended;
    this.deathOverlay.setVisible(dead);
    if (dead) {
      const left = Math.max(0, p.respawnIn);
      this.deathCount.setText(`RE-ESTABLISHING UPLINK IN ${left.toFixed(1)}s`);
      const glitch = Math.random() < 0.12;
      this.deathGhost.setPosition(VIEW.width / 2 + (glitch ? Phaser.Math.Between(-14, 14) : 3), VIEW.height / 2 - 44 + (glitch ? Phaser.Math.Between(-4, 4) : 0));
      this.deathTitle.setAlpha(glitch ? 0.75 : 1);
      const db = this.deathBar;
      db.clear();
      const bw = 520;
      const bx = VIEW.width / 2 - bw / 2;
      const y = VIEW.height / 2 + 66;
      db.fillStyle(PALETTE.enemy, 0.2);
      db.fillRect(bx, y, bw, 8);
      db.fillStyle(PALETTE.player, 1);
      db.fillRect(bx, y, bw * (1 - left / PLAYER.respawnTime), 8);
      db.lineStyle(1, PALETTE.enemy, 0.8);
      db.strokeRect(bx - 2, y - 2, bw + 4, 12);
    }
  }
}
