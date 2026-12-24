import Phaser from 'phaser';
import { ARENA, LAYOUT, VIEW } from '../config/balance';
import { PALETTE } from '../config/palette';

/** Static + lightly animated arena backdrop. Purely visual. */
export class Arena {
  private pulses: { g: Phaser.GameObjects.Image; path: Phaser.Curves.Path; t: number; speed: number }[] = [];
  private grid: Phaser.GameObjects.TileSprite;

  constructor(scene: Phaser.Scene) {
    scene.cameras.main.setBackgroundColor(PALETTE.bg);

    // Animated grid tile.
    if (!scene.textures.exists('gridtile')) {
      const g = scene.make.graphics({}, false);
      g.lineStyle(1, PALETTE.grid, 0.9);
      g.strokeRect(0, 0, 48, 48);
      g.fillStyle(PALETTE.grid, 1);
      g.fillRect(0, 0, 2, 2);
      g.generateTexture('gridtile', 48, 48);
      g.destroy();
    }
    this.grid = scene.add.tileSprite(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 'gridtile').setAlpha(0.55).setDepth(0);

    const g = scene.add.graphics().setDepth(1);
    // Arena floor panel.
    g.fillStyle(PALETTE.bg2, 0.55);
    g.fillRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);

    // Circuit traces (deterministic pseudo-random).
    const rng = new Phaser.Math.RandomDataGenerator(['neural-breach']);
    const paths: Phaser.Curves.Path[] = [];
    for (let i = 0; i < 26; i++) {
      const top = i % 2 === 0;
      let x = rng.between(ARENA.left + 40, ARENA.right - 40);
      let y = top ? ARENA.top + rng.between(10, 120) : ARENA.bottom - rng.between(10, 120);
      const path = new Phaser.Curves.Path(x, y);
      const steps = rng.between(3, 6);
      for (let s = 0; s < steps; s++) {
        if (s % 2 === 0) x += rng.between(-160, 160);
        else y += (top ? 1 : -1) * rng.between(-40, 70);
        x = Phaser.Math.Clamp(x, ARENA.left + 10, ARENA.right - 10);
        y = Phaser.Math.Clamp(y, ARENA.top + 8, ARENA.bottom - 8);
        path.lineTo(x, y);
      }
      paths.push(path);
      g.lineStyle(4, PALETTE.player, 0.05);
      path.draw(g);
      g.lineStyle(1.5, i % 3 === 0 ? PALETTE.ability : PALETTE.player, 0.22);
      path.draw(g);
      g.fillStyle(PALETTE.player, 0.4);
      g.fillCircle(x, y, 3);
    }

    // Main lane: data highway.
    const ly = ARENA.laneY;
    g.fillStyle(PALETTE.player, 0.035);
    g.fillRect(ARENA.left, ly - 70, ARENA.right - ARENA.left, 140);
    g.lineStyle(2, PALETTE.player, 0.25);
    g.lineBetween(ARENA.left, ly - 70, ARENA.right, ly - 70);
    g.lineBetween(ARENA.left, ly + 70, ARENA.right, ly + 70);
    g.lineStyle(1, PALETTE.player, 0.12);
    for (let x = ARENA.left; x < ARENA.right; x += 40) g.lineBetween(x, ly, x + 20, ly);
    const lanePath = new Phaser.Curves.Path(LAYOUT.allyBase.x, ly).lineTo(LAYOUT.enemyBase.x, ly);
    paths.push(lanePath, lanePath, lanePath);

    // Team territory tint.
    g.fillStyle(PALETTE.ally, 0.03);
    g.fillRect(ARENA.left, ARENA.top, 420, ARENA.bottom - ARENA.top);
    g.fillStyle(PALETTE.enemy, 0.03);
    g.fillRect(ARENA.right - 420, ARENA.top, 420, ARENA.bottom - ARENA.top);

    // Boundary with corner brackets.
    g.lineStyle(6, PALETTE.player, 0.08);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    g.lineStyle(2, PALETTE.player, 0.55);
    g.strokeRect(ARENA.left, ARENA.top, ARENA.right - ARENA.left, ARENA.bottom - ARENA.top);
    const c = 36;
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

    // Data pulses travelling along traces.
    for (let i = 0; i < 18; i++) {
      const path = paths[i % paths.length];
      const img = scene.add
        .image(0, 0, 'glow')
        .setTint(i % 4 === 0 ? PALETTE.ability : PALETTE.player)
        .setBlendMode('ADD')
        .setScale(0.3)
        .setDepth(2);
      this.pulses.push({ g: img, path, t: Math.random(), speed: 0.08 + Math.random() * 0.12 });
    }
  }

  update(dt: number): void {
    this.grid.tilePositionX += dt * 6;
    this.grid.tilePositionY += dt * 3;
    for (const p of this.pulses) {
      p.t = (p.t + p.speed * dt) % 1;
      const pt = p.path.getPoint(p.t);
      if (pt) p.g.setPosition(pt.x, pt.y);
    }
  }
}
