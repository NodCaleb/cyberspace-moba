import Phaser from 'phaser';
import { FONT, PALETTE } from '../config/palette';
import type { ProjectileStyle } from '../entities/Projectile';

export interface ProjectileVisual {
  update(x: number, y: number, angle: number): void;
  destroy(): void;
}

export interface Telegraph {
  destroy(): void;
}

const MAX_NUMBERS = 50;

/** Tiny free-list pool for frequently spawned display objects (avoids per-hit allocation). */
class Pool<T extends Phaser.GameObjects.GameObject & { setActive(v: boolean): T; setVisible(v: boolean): T }> {
  private free: T[] = [];
  constructor(private make: () => T) {}
  get(): T {
    const o = this.free.pop() ?? this.make();
    return o.setActive(true).setVisible(true);
  }
  release(o: T): void {
    if (!o.scene) return; // destroyed with the scene
    o.setActive(false).setVisible(false);
    this.free.push(o);
  }
}

/** Shared visual effects for one match. All objects are scene-owned and cleaned on shutdown. */
export class Effects {
  private scene: Phaser.Scene;
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter;
  private shards: Phaser.GameObjects.Particles.ParticleEmitter;
  private numbers = 0;
  private glows: Pool<Phaser.GameObjects.Image>;
  private texts: Pool<Phaser.GameObjects.Text>;
  private glitchG: Phaser.GameObjects.Graphics;
  private glitchT = 0;
  private glitchX = 0;
  private glitchY = 0;
  private glitchSize = 0;
  private glitchColor = 0xffffff;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.glows = new Pool(() => scene.add.image(0, 0, 'glow').setBlendMode('ADD'));
    this.texts = new Pool(() =>
      scene.add
        .text(0, 0, '', { fontFamily: FONT, fontSize: '15px', fontStyle: 'bold', color: '#ffffff', stroke: '#050816', strokeThickness: 4 })
        .setOrigin(0.5)
        .setDepth(70),
    );
    this.glitchG = scene.add.graphics().setDepth(61).setBlendMode('ADD');
    this.sparks = scene.add.particles(0, 0, 'dot', {
      speed: { min: 60, max: 260 },
      lifespan: { min: 180, max: 420 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 1, end: 0 },
      blendMode: 'ADD',
      emitting: false,
    });
    this.sparks.setDepth(60);
    this.shards = scene.add.particles(0, 0, 'shard', {
      speed: { min: 40, max: 220 },
      lifespan: { min: 400, max: 900 },
      scale: { start: 1.3, end: 0.2 },
      alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 360 },
      blendMode: 'ADD',
      emitting: false,
    });
    this.shards.setDepth(59);
  }

  update(dt: number): void {
    // Digital glitch slices after a destruction (single Graphics, redrawn only while active).
    if (this.glitchT <= 0) return;
    this.glitchT -= dt;
    const g = this.glitchG;
    g.clear();
    if (this.glitchT <= 0) return;
    const s = this.glitchSize;
    for (let i = 0; i < 5; i++) {
      const w = s * (0.6 + Math.random() * 1.6);
      const h = 2 + Math.random() * 4;
      g.fillStyle(i % 2 ? this.glitchColor : 0xffffff, 0.25 + Math.random() * 0.45);
      g.fillRect(this.glitchX - w / 2 + (Math.random() - 0.5) * s, this.glitchY + (Math.random() - 0.5) * s * 1.6, w, h);
    }
  }

  /** Brief horizontal glitch slices around a point (visual only). */
  glitch(x: number, y: number, size: number, color: number, duration = 0.25): void {
    this.glitchX = x;
    this.glitchY = y;
    this.glitchSize = size;
    this.glitchColor = color;
    this.glitchT = duration;
  }

  private pulseGlow(x: number, y: number, color: number, from: number, to: number, duration: number, depth = 58, alpha = 1): void {
    const glow = this.glows.get().setPosition(x, y).setTint(color).setScale(from).setAlpha(alpha).setDepth(depth);
    this.scene.tweens.add({ targets: glow, scale: to, alpha: 0, duration, onComplete: () => this.glows.release(glow) });
  }

  impact(x: number, y: number, color: number, scale = 1): void {
    this.sparks.setParticleTint(color);
    this.sparks.explode(Math.round(6 * scale), x, y);
    this.pulseGlow(x, y, color, 0.6 * scale, 1.2 * scale, 200);
  }

  /** Digital fragmentation on destruction. */
  fragment(x: number, y: number, color: number, size: number): void {
    this.shards.setParticleTint(color);
    this.shards.explode(Math.min(40, 10 + Math.round(size)), x, y);
    this.sparks.setParticleTint(0xffffff);
    this.sparks.explode(8, x, y);
    this.ring(x, y, size * 2.4, color, 350);
    this.pulseGlow(x, y, color, size / 20, size / 8, 320, 58, 0.9);
    this.glitch(x, y, Math.max(24, size * 1.5), color, size > 30 ? 0.4 : 0.22);
  }

  ring(x: number, y: number, radius: number, color: number, duration = 400, width = 3): void {
    const g = this.scene.add.graphics().setDepth(57).setBlendMode('ADD');
    const state = { r: radius * 0.2, a: 1 };
    this.scene.tweens.add({
      targets: state,
      r: radius,
      a: 0,
      duration,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        g.clear();
        g.lineStyle(width * 2.5, color, state.a * 0.25);
        g.strokeCircle(x, y, state.r);
        g.lineStyle(width, color, state.a);
        g.strokeCircle(x, y, state.r);
      },
      onComplete: () => g.destroy(),
    });
  }

  shieldHit(x: number, y: number, radius: number, fromX: number, fromY: number): void {
    const a = Phaser.Math.Angle.Between(x, y, fromX, fromY);
    const g = this.scene.add.graphics().setDepth(57).setBlendMode('ADD');
    g.lineStyle(4, PALETTE.warning, 0.9);
    g.beginPath();
    g.arc(x, y, radius + 14, a - 0.6, a + 0.6);
    g.strokePath();
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
  }

  shake(intensity = 0.006, duration = 150): void {
    this.scene.cameras.main.shake(duration, intensity);
  }

  flash(color = 0xffffff, duration = 120): void {
    const c = Phaser.Display.Color.IntegerToColor(color);
    this.scene.cameras.main.flash(duration, c.red, c.green, c.blue);
  }

  damageNumber(x: number, y: number, amount: number, color: string, big: boolean, fromX: number, fromY: number): void {
    if (this.numbers >= MAX_NUMBERS) return;
    this.numbers++;
    const dir = Phaser.Math.Angle.Between(fromX, fromY, x, y);
    const t = this.texts
      .get()
      .setText(String(amount))
      .setPosition(x + Phaser.Math.Between(-8, 8), y - 18)
      .setFontSize(big ? 24 : 16)
      .setColor(color)
      .setAlpha(1)
      .setScale(big ? 1.5 : 1);
    if (big) this.scene.tweens.add({ targets: t, scale: 1.15, duration: 140, ease: 'Back.easeOut' });
    this.scene.tweens.add({
      targets: t,
      x: t.x + Math.cos(dir) * 26,
      y: t.y - 34 + Math.sin(dir) * 10,
      alpha: 0,
      duration: big ? 900 : 650,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.texts.release(t);
        this.numbers--;
      },
    });
  }

  /** Directional damage feedback: arc + chevron on the side the hit came from. */
  hitDirection(x: number, y: number, fromX: number, fromY: number, radius: number, color: number): void {
    const a = Phaser.Math.Angle.Between(x, y, fromX, fromY);
    const g = this.scene.add.graphics({ x, y }).setDepth(56).setBlendMode('ADD').setRotation(a);
    const r = radius + 8;
    g.lineStyle(6, color, 0.25);
    g.beginPath();
    g.arc(0, 0, r, -0.5, 0.5);
    g.strokePath();
    g.lineStyle(2.5, color, 1);
    g.beginPath();
    g.arc(0, 0, r, -0.45, 0.45);
    g.strokePath();
    g.fillStyle(color, 1);
    g.fillTriangle(r + 4, -6, r + 14, 0, r + 4, 6);
    this.scene.tweens.add({ targets: g, alpha: 0, scale: 1.12, duration: 260, onComplete: () => g.destroy() });
  }

  projectileVisual(style: ProjectileStyle, color: number, x: number, y: number, angle: number): ProjectileVisual {
    const scene = this.scene;
    const isSpike = style === 'spike';
    const tail = scene.add
      .image(x, y, 'streak')
      .setOrigin(1, 0.5)
      .setTint(color)
      .setBlendMode('ADD')
      .setDepth(50)
      .setScale(isSpike ? 2.6 : style === 'packet' ? 1.1 : 0.8, isSpike ? 2.2 : 1);
    const head = scene.add
      .image(x, y, isSpike ? 'lance' : 'core')
      .setTint(isSpike ? 0xffffff : color)
      .setBlendMode('ADD')
      .setDepth(51)
      .setScale(isSpike ? 1.4 : style.startsWith('tower') ? 1.3 : 1);
    const glow = scene.add
      .image(x, y, 'glow')
      .setTint(color)
      .setBlendMode('ADD')
      .setDepth(49)
      .setScale(isSpike ? 1.4 : 0.6);
    return {
      update(nx, ny, a) {
        tail.setPosition(nx, ny).setRotation(a);
        head.setPosition(nx, ny).setRotation(a);
        glow.setPosition(nx, ny);
      },
      destroy() {
        tail.destroy();
        head.destroy();
        glow.destroy();
      },
    };
  }

  telegraphLine(x: number, y: number, angle: number, length: number, width: number, color: number, duration: number): Telegraph {
    const g = this.scene.add.graphics().setDepth(30);
    const state = { p: 0 };
    const draw = () => {
      g.clear();
      g.save();
      g.translateCanvas(x, y);
      g.rotateCanvas(angle);
      g.fillStyle(color, 0.12);
      g.fillRect(0, -width / 2, length, width);
      g.fillStyle(color, 0.35);
      g.fillRect(0, -width / 2, length * state.p, width);
      g.lineStyle(2, color, 0.9);
      g.strokeRect(0, -width / 2, length, width);
      g.restore();
    };
    draw();
    const tw = this.scene.tweens.add({ targets: state, p: 1, duration: duration * 1000, onUpdate: draw });
    return {
      destroy() {
        tw.stop();
        g.destroy();
      },
    };
  }

  telegraphCircle(x: number, y: number, radius: number, color: number, duration: number): Telegraph {
    const g = this.scene.add.graphics().setDepth(30);
    const state = { p: 0 };
    const draw = () => {
      g.clear();
      g.fillStyle(color, 0.1);
      g.fillCircle(x, y, radius);
      g.fillStyle(color, 0.3);
      g.fillCircle(x, y, radius * state.p);
      g.lineStyle(2, color, 0.9);
      g.strokeCircle(x, y, radius);
    };
    draw();
    const tw = this.scene.tweens.add({ targets: state, p: 1, duration: duration * 1000, onUpdate: draw });
    return {
      destroy() {
        tw.stop();
        g.destroy();
      },
    };
  }

  trailDot(x: number, y: number, color: number, scale = 1): void {
    const img = this.glows.get().setPosition(x, y).setTint(color).setScale(0.35 * scale).setAlpha(0.6).setDepth(18);
    this.scene.tweens.add({ targets: img, alpha: 0, scale: 0.1, duration: 300, onComplete: () => this.glows.release(img) });
  }

  afterimage(x: number, y: number, rotation: number, color: number): void {
    const g = this.scene.add.graphics({ x, y }).setDepth(19).setBlendMode('ADD').setRotation(rotation);
    g.lineStyle(2, color, 0.8);
    g.strokeTriangle(20, 0, -14, -13, -14, 13);
    this.scene.tweens.add({ targets: g, alpha: 0, scale: 1.3, duration: 320, onComplete: () => g.destroy() });
  }

  lightning(x1: number, y1: number, x2: number, y2: number, color: number): void {
    const g = this.scene.add.graphics().setDepth(55).setBlendMode('ADD');
    const segs = 7;
    const pts: { x: number; y: number }[] = [{ x: x1, y: y1 }];
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      pts.push({ x: x1 + (x2 - x1) * t + Phaser.Math.Between(-14, 14), y: y1 + (y2 - y1) * t + Phaser.Math.Between(-14, 14) });
    }
    pts.push({ x: x2, y: y2 });
    g.lineStyle(5, color, 0.3);
    g.strokePoints(pts);
    g.lineStyle(2, 0xffffff, 0.95);
    g.strokePoints(pts);
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 160, onComplete: () => g.destroy() });
  }

  levelUp(x: number, y: number, level: number): void {
    this.ring(x, y, 110, PALETTE.player, 700, 4);
    this.ring(x, y, 70, PALETTE.ability, 500, 3);
    this.sparks.setParticleTint(PALETTE.player);
    this.sparks.explode(24, x, y);
    const t = this.scene.add
      .text(x, y - 40, `LEVEL ${level}`, {
        fontFamily: FONT,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#00F5FF',
        stroke: '#050816',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(75);
    this.scene.tweens.add({ targets: t, y: y - 90, alpha: 0, duration: 1400, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  /** Visual for System Overload: pulsing storm area for `duration` seconds. */
  stormZone(x: number, y: number, radius: number, duration: number): { pulse(): void } {
    const scene = this.scene;
    const g = scene.add.graphics().setDepth(31).setBlendMode('ADD');
    const draw = (a: number) => {
      g.clear();
      g.fillStyle(PALETTE.ability, 0.12 * a);
      g.fillCircle(x, y, radius);
      g.lineStyle(3, PALETTE.ability, 0.9 * a);
      g.strokeCircle(x, y, radius);
      g.lineStyle(1, 0xffffff, 0.4 * a);
      g.strokeCircle(x, y, radius * 0.6);
      for (let i = 0; i < 10; i++) {
        g.fillStyle(i % 2 ? PALETTE.player : PALETTE.ability, 0.8 * a);
        const rr = Math.random() * radius;
        const aa = Math.random() * Math.PI * 2;
        g.fillRect(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr, 6, 6);
      }
    };
    draw(1);
    scene.time.delayedCall(duration * 1000, () => {
      scene.tweens.add({ targets: g, alpha: 0, duration: 250, onComplete: () => g.destroy() });
    });
    return {
      pulse: () => {
        if (!g.active) return;
        draw(1);
        this.ring(x, y, radius, PALETTE.ability, 260, 2);
      },
    };
  }

  dispose(): void {
    // Scene shutdown destroys display objects and tweens.
  }
}
