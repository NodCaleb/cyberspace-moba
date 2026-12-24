import Phaser from 'phaser';
import { ARENA, LAYOUT, VIEW } from '../config/balance';
import { PALETTE } from '../config/palette';

interface Pulse {
  g: Phaser.GameObjects.Image;
  path: Phaser.Curves.Path;
  t: number;
  speed: number;
}

/** Static + lightly animated arena backdrop. Purely visual; everything lives at depth ≤ 4 (below entities). */
export class Arena {
  private pulses: Pulse[] = [];
  private grid: Phaser.GameObjects.TileSprite;
  private laneFlow: Phaser.GameObjects.TileSprite | null = null;
  private sweep: Phaser.GameObjects.Image | null = null;
  private leds: Phaser.GameObjects.Graphics;
  private ledSlots: { x: number; y: number; c: number }[] = [];
  private ledTimer = 0;
  private t = 0;
  private tmp = new Phaser.Math.Vector2();
  private rng = new Phaser.Math.RandomDataGenerator(['nb-leds']);

  constructor(scene: Phaser.Scene) {
    scene.cameras.main.setBackgroundColor(PALETTE.bg);
    const W = ARENA.right - ARENA.left;
    const H = ARENA.bottom - ARENA.top;

    if (!scene.textures.exists('gridtile')) {
      const g = scene.make.graphics({}, false);
      g.lineStyle(1, PALETTE.grid, 0.9);
      g.strokeRect(0, 0, 48, 48);
      g.fillStyle(PALETTE.grid, 1);
      g.fillRect(0, 0, 2, 2);
      g.generateTexture('gridtile', 48, 48);
      g.destroy();
    }
    this.grid = scene.add.tileSprite(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 'gridtile').setAlpha(0.5).setDepth(0);

    // Static layer is baked into a texture once; a live Graphics would be re-tessellated every frame.
    const g = scene.make.graphics({}, false);
    // Arena floor panel.
    g.fillStyle(PALETTE.bg2, 0.55);
    g.fillRect(ARENA.left, ARENA.top, W, H);

    // Team territory tint (soft gradient-ish bands).
    for (let i = 0; i < 4; i++) {
      const w = 420 - i * 90;
      g.fillStyle(PALETTE.ally, 0.012 + i * 0.006);
      g.fillRect(ARENA.left, ARENA.top, w, H);
      g.fillStyle(PALETTE.enemy, 0.012 + i * 0.006);
      g.fillRect(ARENA.right - w, ARENA.top, w, H);
    }

    // Circuit traces (deterministic pseudo-random), kept in the upper/lower bands away from the lane.
    const rng = new Phaser.Math.RandomDataGenerator(['neural-breach']);
    const paths: Phaser.Curves.Path[] = [];
    for (let i = 0; i < 24; i++) {
      const top = i % 2 === 0;
      let x = rng.between(ARENA.left + 80, ARENA.right - 80);
      let y = top ? ARENA.top + rng.between(40, 140) : ARENA.bottom - rng.between(40, 140);
      const path = new Phaser.Curves.Path(x, y);
      const steps = rng.between(3, 6);
      for (let s = 0; s < steps; s++) {
        if (s % 2 === 0) x += rng.between(-160, 160);
        else y += (top ? 1 : -1) * rng.between(-30, 70);
        x = Phaser.Math.Clamp(x, ARENA.left + 30, ARENA.right - 30);
        y = Phaser.Math.Clamp(y, ARENA.top + 30, ARENA.bottom - 30);
        path.lineTo(x, y);
      }
      paths.push(path);
      g.lineStyle(5, PALETTE.player, 0.04);
      path.draw(g);
      g.lineStyle(1.5, i % 3 === 0 ? PALETTE.ability : PALETTE.player, 0.2);
      path.draw(g);
      // Via pads at both ends.
      const s0 = path.getStartPoint();
      g.lineStyle(1, PALETTE.player, 0.35);
      g.strokeCircle(s0.x, s0.y, 4);
      g.fillStyle(PALETTE.player, 0.45);
      g.fillCircle(x, y, 3);
    }

    // Data conduits along the top and bottom edges (double bus lines with junction nodes).
    const conduit = (y: number) => {
      g.lineStyle(8, PALETTE.player, 0.03);
      g.lineBetween(ARENA.left + 60, y, ARENA.right - 60, y);
      g.lineStyle(1, PALETTE.player, 0.28);
      g.lineBetween(ARENA.left + 60, y - 4, ARENA.right - 60, y - 4);
      g.lineBetween(ARENA.left + 60, y + 4, ARENA.right - 60, y + 4);
      for (let x = ARENA.left + 140; x < ARENA.right - 100; x += 230) {
        this.hexNode(g, x, y, 11, x % 3 === 0 ? PALETTE.ability : PALETTE.player);
      }
      const p = new Phaser.Curves.Path(ARENA.left + 60, y).lineTo(ARENA.right - 60, y);
      paths.push(p);
      return p;
    };
    const topBus = conduit(ARENA.top + 18);
    const botBus = conduit(ARENA.bottom - 18);

    // Main lane: data highway.
    const ly = ARENA.laneY;
    g.fillStyle(PALETTE.player, 0.03);
    g.fillRect(ARENA.left, ly - 70, W, 140);
    g.fillStyle(PALETTE.player, 0.025);
    g.fillRect(ARENA.left, ly - 40, W, 80);
    g.lineStyle(6, PALETTE.player, 0.05);
    g.lineBetween(ARENA.left, ly - 70, ARENA.right, ly - 70);
    g.lineBetween(ARENA.left, ly + 70, ARENA.right, ly + 70);
    g.lineStyle(1.5, PALETTE.player, 0.3);
    g.lineBetween(ARENA.left, ly - 70, ARENA.right, ly - 70);
    g.lineBetween(ARENA.left, ly + 70, ARENA.right, ly + 70);
    // Lane edge ticks.
    g.lineStyle(1, PALETTE.player, 0.25);
    for (let x = ARENA.left + 20; x < ARENA.right; x += 60) {
      g.lineBetween(x, ly - 70, x, ly - 62);
      g.lineBetween(x, ly + 62, x, ly + 70);
    }
    // Midline marker.
    const mx = (ARENA.left + ARENA.right) / 2;
    g.lineStyle(1, PALETTE.text, 0.15);
    g.lineBetween(mx, ly - 70, mx, ly + 70);
    this.hexNode(g, mx, ly - 70, 7, PALETTE.text);
    this.hexNode(g, mx, ly + 70, 7, PALETTE.text);

    // Lane flow chevrons (animated).
    if (scene.textures.exists('chevron')) {
      this.laneFlow = scene.add
        .tileSprite(mx, ly, W - 260, 32, 'chevron')
        .setTint(PALETTE.player)
        .setAlpha(0.07)
        .setBlendMode('ADD')
        .setDepth(2);
    }
    const lanePath = new Phaser.Curves.Path(LAYOUT.allyBase.x, ly).lineTo(LAYOUT.enemyBase.x, ly);

    // Base platforms.
    this.platform(g, LAYOUT.allyBase.x, LAYOUT.allyBase.y, 92, PALETTE.ally);
    this.platform(g, LAYOUT.enemyBase.x, LAYOUT.enemyBase.y, 92, PALETTE.enemy);
    this.platform(g, LAYOUT.allyFirewall.x, LAYOUT.allyFirewall.y, 60, PALETTE.ally);
    this.platform(g, LAYOUT.enemyFirewall.x, LAYOUT.enemyFirewall.y, 60, PALETTE.enemy);

    // Server rack clusters in the four corners + edge margins.
    this.leds = scene.add.graphics().setDepth(3);
    this.rackColumn(g, ARENA.left + 26, ARENA.top + 48, 3, PALETTE.ally);
    this.rackColumn(g, ARENA.left + 26, ARENA.bottom - 48 - 3 * 58, 3, PALETTE.ally);
    this.rackColumn(g, ARENA.right - 26 - 34, ARENA.top + 48, 3, PALETTE.enemy);
    this.rackColumn(g, ARENA.right - 26 - 34, ARENA.bottom - 48 - 3 * 58, 3, PALETTE.enemy);

    // Boundary: glow + crisp line + corner brackets + side ticks.
    g.lineStyle(10, PALETTE.player, 0.05);
    g.strokeRect(ARENA.left, ARENA.top, W, H);
    g.lineStyle(2, PALETTE.player, 0.6);
    g.strokeRect(ARENA.left, ARENA.top, W, H);
    g.lineStyle(1, PALETTE.player, 0.25);
    g.strokeRect(ARENA.left - 6, ARENA.top - 6, W + 12, H + 12);
    const c = 44;
    g.lineStyle(4, PALETTE.player, 1);
    for (const [cx, cy, sx, sy] of [
      [ARENA.left, ARENA.top, 1, 1],
      [ARENA.right, ARENA.top, -1, 1],
      [ARENA.left, ARENA.bottom, 1, -1],
      [ARENA.right, ARENA.bottom, -1, -1],
    ]) {
      g.lineBetween(cx, cy, cx + c * sx, cy);
      g.lineBetween(cx, cy, cx, cy + c * sy);
    }
    g.lineStyle(2, PALETTE.player, 0.5);
    for (let y = ARENA.top + 80; y < ARENA.bottom - 60; y += 80) {
      g.lineBetween(ARENA.left - 6, y, ARENA.left + 4, y);
      g.lineBetween(ARENA.right - 4, y, ARENA.right + 6, y);
    }

    if (scene.textures.exists('arena-static')) scene.textures.remove('arena-static');
    g.generateTexture('arena-static', VIEW.width, VIEW.height);
    g.destroy();
    scene.add.image(0, 0, 'arena-static').setOrigin(0).setDepth(1);

    // Slow vertical scan sweep across the arena.
    if (scene.textures.exists('hline')) {
      this.sweep = scene.add
        .image(ARENA.left, (ARENA.top + ARENA.bottom) / 2, 'hline')
        .setDisplaySize(H, 60)
        .setRotation(Math.PI / 2)
        .setTint(PALETTE.player)
        .setBlendMode('ADD')
        .setAlpha(0.05)
        .setDepth(2);
    }

    // Data pulses travelling along traces, buses and the lane.
    const pulsePaths = [...paths.slice(0, 14), topBus, botBus, topBus, botBus, lanePath, lanePath];
    pulsePaths.forEach((path, i) => {
      const img = scene.add
        .image(0, 0, 'glow')
        .setTint(i % 4 === 0 ? PALETTE.ability : PALETTE.player)
        .setBlendMode('ADD')
        .setScale(path === lanePath ? 0.45 : 0.3)
        .setAlpha(path === lanePath ? 0.5 : 0.9)
        .setDepth(2);
      this.pulses.push({ g: img, path, t: Math.random(), speed: path === lanePath ? 0.05 : 0.06 + Math.random() * 0.1 });
    });
  }

  private hexNode(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r));
    }
    g.fillStyle(PALETTE.bg, 1);
    g.fillPoints(pts, true);
    g.lineStyle(1.5, color, 0.6);
    g.strokePoints(pts, true);
    g.fillStyle(color, 0.7);
    g.fillCircle(x, y, 2);
  }

  /** Hexagonal docking platform beneath structures. */
  private platform(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
    const poly = (rr: number) => {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
      }
      return pts;
    };
    g.fillStyle(color, 0.05);
    g.fillPoints(poly(r), true);
    g.lineStyle(1, color, 0.35);
    g.strokePoints(poly(r), true);
    g.lineStyle(1, color, 0.15);
    g.strokePoints(poly(r + 10), true);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.lineBetween(x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10));
    }
  }

  /** Stack of server racks; LED slots are registered for blinking. */
  private rackColumn(g: Phaser.GameObjects.Graphics, x: number, y: number, n: number, color: number): void {
    for (let i = 0; i < n; i++) {
      const ry = y + i * 58;
      g.fillStyle(PALETTE.bg, 0.95);
      g.fillRect(x, ry, 34, 50);
      g.lineStyle(1, color, 0.45);
      g.strokeRect(x, ry, 34, 50);
      g.lineStyle(1, color, 0.15);
      for (let u = 1; u < 5; u++) g.lineBetween(x + 3, ry + u * 10, x + 31, ry + u * 10);
      for (let u = 0; u < 5; u++) this.ledSlots.push({ x: x + 25, y: ry + 4 + u * 10, c: u % 3 === 0 ? PALETTE.warning : color });
    }
  }

  update(dt: number): void {
    this.t += dt;
    this.grid.tilePositionX += dt * 6;
    this.grid.tilePositionY += dt * 3;
    this.grid.setAlpha(0.46 + Math.sin(this.t * 0.8) * 0.05);
    if (this.laneFlow) this.laneFlow.tilePositionX -= dt * 40;
    if (this.sweep) {
      const span = ARENA.right - ARENA.left + 400;
      this.sweep.x = ARENA.left - 200 + ((this.t * 110) % span);
    }
    for (const p of this.pulses) {
      p.t = (p.t + p.speed * dt) % 1;
      const pt = p.path.getPoint(p.t, this.tmp);
      if (pt) p.g.setPosition(pt.x, pt.y);
    }
    // Rack LEDs: redraw a handful of rects 5x per second.
    this.ledTimer -= dt;
    if (this.ledTimer <= 0) {
      this.ledTimer = 0.2;
      const l = this.leds;
      l.clear();
      for (const s of this.ledSlots) {
        const on = this.rng.frac() < 0.6;
        l.fillStyle(s.c, on ? 0.9 : 0.15);
        l.fillRect(s.x, s.y, 5, 3);
        l.fillStyle(s.c, on ? 0.5 : 0.1);
        l.fillRect(s.x - 18, s.y, 12, 3);
      }
    }
  }
}
