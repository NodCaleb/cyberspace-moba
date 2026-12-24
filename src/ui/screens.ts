import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';

const ensureGridTile = (scene: Phaser.Scene) => {
  if (scene.textures.exists('gridtile')) return;
  const g = scene.make.graphics({}, false);
  g.lineStyle(1, PALETTE.grid, 0.9);
  g.strokeRect(0, 0, 48, 48);
  g.fillStyle(PALETTE.grid, 1);
  g.fillRect(0, 0, 2, 2);
  g.generateTexture('gridtile', 48, 48);
  g.destroy();
};

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

/** Full-screen CRT scanlines + occasional glitch bar. Sits above everything (depth 900). */
export function crtOverlay(scene: Phaser.Scene, alpha = 0.22, glitchColor: number = PALETTE.player): void {
  if (scene.textures.exists('scanline')) {
    scene.add.tileSprite(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 'scanline').setAlpha(alpha).setDepth(900);
  }
  if (!scene.textures.exists('hline')) return;
  const bar = scene.add
    .image(0, 0, 'hline')
    .setOrigin(0, 0.5)
    .setDisplaySize(VIEW.width, 10)
    .setTint(glitchColor)
    .setBlendMode('ADD')
    .setAlpha(0)
    .setDepth(901);
  scene.time.addEvent({
    delay: 2600,
    loop: true,
    callback: () => {
      if (Math.random() < 0.45) return;
      bar.setY(Phaser.Math.Between(60, VIEW.height - 60)).setDisplaySize(VIEW.width, Phaser.Math.Between(4, 16)).setAlpha(0.18);
      scene.tweens.add({ targets: bar, alpha: 0, duration: 140 });
    },
  });
}

/** Animated digital backdrop shared by menu and end screens. */
export function digitalBackdrop(scene: Phaser.Scene, accent: number = PALETTE.player): void {
  scene.cameras.main.setBackgroundColor(PALETTE.bg);
  ensureGridTile(scene);
  const grid = scene.add.tileSprite(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 'gridtile').setAlpha(0.5);
  scene.tweens.add({ targets: grid, tilePositionY: 480, duration: 20000, repeat: -1 });

  // Horizon glows.
  scene.add.image(VIEW.width / 2, 230, 'glow').setTint(accent).setBlendMode('ADD').setDisplaySize(1700, 520).setAlpha(0.14);
  scene.add.image(VIEW.width / 2, VIEW.height + 40, 'glow').setTint(PALETTE.ability).setBlendMode('ADD').setDisplaySize(2200, 520).setAlpha(0.1);

  // Network topology on both flanks: deterministic nodes + orthogonal circuit links.
  const rng = new Phaser.Math.RandomDataGenerator(['nb-menu']);
  const nodes: { x: number; y: number }[] = [];
  for (let i = 0; i < 26; i++) {
    const left = i % 2 === 0;
    nodes.push({ x: left ? rng.between(30, 500) : rng.between(1420, 1890), y: rng.between(60, VIEW.height - 60) });
  }
  const net = scene.add.graphics();
  const links: [number, number, number, number][] = [];
  nodes.forEach((a, i) => {
    let best = -1;
    let bestD = 1e9;
    nodes.forEach((b, j) => {
      if (j === i) return;
      const d = Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
      if (d < bestD && d > 40) {
        bestD = d;
        best = j;
      }
    });
    if (best >= 0 && bestD < 420) {
      const b = nodes[best];
      net.lineStyle(1, accent, 0.16);
      net.beginPath();
      net.moveTo(a.x, a.y);
      net.lineTo(b.x, a.y);
      net.lineTo(b.x, b.y);
      net.strokePath();
      links.push([a.x, a.y, b.x, b.y]);
    }
  });
  nodes.forEach((n, i) => {
    net.fillStyle(i % 5 === 0 ? PALETTE.ability : accent, 0.45);
    net.fillRect(n.x - 3, n.y - 3, 6, 6);
    net.lineStyle(1, accent, 0.25);
    net.strokeRect(n.x - 7, n.y - 7, 14, 14);
  });
  links.slice(0, 10).forEach(([x1, y1, x2, y2], i) => {
    const pkt = scene.add.image(x1, y1, 'glow').setTint(i % 3 === 0 ? PALETTE.ability : accent).setBlendMode('ADD').setScale(0.35);
    scene.tweens.chain({
      targets: pkt,
      loop: -1,
      delay: i * 300,
      tweens: [
        { x: x2, duration: Math.max(300, Math.abs(x2 - x1) * 4) },
        { y: y2, duration: Math.max(300, Math.abs(y2 - y1) * 4) },
        { alpha: 0, duration: 150 },
        { x: x1, y: y1, duration: 1 },
        { alpha: 1, duration: 300 },
      ],
    });
  });

  // Glyph rain.
  const glyphs = '01アイウエオカキ#$%<>/\\{}[]=+';
  for (let i = 0; i < 32; i++) {
    const x = Phaser.Math.Between(0, VIEW.width);
    const col = scene.add
      .text(x, Phaser.Math.Between(-VIEW.height, 0), Array.from({ length: 14 }, () => glyphs[Phaser.Math.Between(0, glyphs.length - 1)]).join('\n'), {
        fontFamily: FONT,
        fontSize: '16px',
        color: i % 5 === 0 ? CSS.ability : CSS.player,
      })
      .setAlpha(0.08 + Math.random() * 0.12);
    scene.tweens.add({
      targets: col,
      y: VIEW.height + 50,
      duration: Phaser.Math.Between(7000, 16000),
      repeat: -1,
      delay: Phaser.Math.Between(0, 6000),
    });
  }

  // Smooth radial vignette (replaces the old flat top/bottom bands).
  if (scene.textures.exists('vignette')) {
    scene.add.image(VIEW.width / 2, VIEW.height / 2, 'vignette').setDisplaySize(VIEW.width, VIEW.height);
  }
  crtOverlay(scene, 0.2, accent);
}

/** Chamfered neon panel with corner accents. */
export function neonPanel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number = PALETTE.player,
  title?: string,
  g: Phaser.GameObjects.Graphics = scene.add.graphics(),
  fillAlpha = 0.88,
): Phaser.GameObjects.Graphics {
  const c = 14;
  const pts = [
    new Phaser.Math.Vector2(x + c, y),
    new Phaser.Math.Vector2(x + w, y),
    new Phaser.Math.Vector2(x + w, y + h - c),
    new Phaser.Math.Vector2(x + w - c, y + h),
    new Phaser.Math.Vector2(x, y + h),
    new Phaser.Math.Vector2(x, y + c),
  ];
  g.fillStyle(PALETTE.bg2, fillAlpha);
  g.fillPoints(pts, true);
  g.lineStyle(6, color, 0.08);
  g.strokePoints(pts, true);
  g.lineStyle(1, color, 0.55);
  g.strokePoints(pts, true);
  g.lineStyle(3, color, 1);
  g.lineBetween(x + c, y, x + c + 40, y);
  g.lineBetween(x, y + c, x + c, y);
  g.lineBetween(x + w - 40 - c, y + h, x + w - c, y + h);
  g.lineBetween(x + w - c, y + h, x + w, y + h - c);
  if (title) {
    g.fillStyle(color, 0.9);
    g.fillRect(x + 22, y + 22, 4, 20);
    scene.add.text(x + 36, y + 20, title, { fontFamily: FONT, fontSize: '20px', color: hex(color), fontStyle: 'bold' });
  }
  return g;
}

/** Neon button; returns the hit area. `focused` marks the primary (Enter) action with chevrons. */
export function neonButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  cb: () => void,
  w = 440,
  color: number = PALETTE.player,
  focused = false,
): Phaser.GameObjects.Rectangle {
  const h = 72;
  const colHex = hex(color);
  const glow = scene.add.image(x, y, 'glow').setTint(color).setBlendMode('ADD').setDisplaySize(w * 1.5, h * 3).setAlpha(0.15);
  const frame = scene.add.graphics();
  const drawFrame = (hover: boolean) => {
    frame.clear();
    const c = 16;
    const pts = [
      new Phaser.Math.Vector2(x - w / 2 + c, y - h / 2),
      new Phaser.Math.Vector2(x + w / 2, y - h / 2),
      new Phaser.Math.Vector2(x + w / 2, y + h / 2 - c),
      new Phaser.Math.Vector2(x + w / 2 - c, y + h / 2),
      new Phaser.Math.Vector2(x - w / 2, y + h / 2),
      new Phaser.Math.Vector2(x - w / 2, y - h / 2 + c),
    ];
    frame.fillStyle(PALETTE.bg2, 0.95);
    frame.fillPoints(pts, true);
    if (hover) {
      frame.fillStyle(color, 0.2);
      frame.fillPoints(pts, true);
    }
    frame.lineStyle(10, color, hover ? 0.3 : 0.12);
    frame.strokePoints(pts, true);
    frame.lineStyle(2, color, 1);
    frame.strokePoints(pts, true);
  };
  drawFrame(focused);
  const bg = scene.add.rectangle(x, y, w, h, 0x000000, 0).setInteractive({ useHandCursor: true });
  const t = scene.add
    .text(x, y, label, { fontFamily: FONT, fontSize: '30px', color: focused ? colHex : CSS.text, fontStyle: 'bold' })
    .setOrigin(0.5);
  if (focused) {
    t.setShadow(0, 0, colHex, 12, false, true);
    for (const s of [-1, 1]) {
      const a = scene.add.text(x + s * (w / 2 + 34), y, s < 0 ? '▶' : '◀', { fontFamily: FONT, fontSize: '26px', color: colHex }).setOrigin(0.5);
      scene.tweens.add({ targets: a, x: a.x + s * 10, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
  scene.tweens.add({ targets: glow, alpha: { from: focused ? 0.2 : 0.06, to: focused ? 0.45 : 0.18 }, duration: 900, yoyo: true, repeat: -1 });
  bg.on('pointerover', () => {
    drawFrame(true);
    t.setScale(1.04);
  });
  bg.on('pointerout', () => {
    drawFrame(focused);
    t.setScale(1);
  });
  bg.on('pointerdown', () => {
    t.setScale(0.97);
    cb();
  });
  return bg;
}

/** Glitch-in title text with chromatic split. */
export function glitchTitle(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color: string): Phaser.GameObjects.Text {
  const style = { fontFamily: FONT, fontSize: `${size}px`, fontStyle: 'bold' };
  const shadowA = scene.add.text(x, y, text, { ...style, color: CSS.blackIce }).setOrigin(0.5).setAlpha(0.5).setBlendMode('ADD');
  const shadowB = scene.add.text(x, y, text, { ...style, color: CSS.player }).setOrigin(0.5).setAlpha(0.5).setBlendMode('ADD');
  const main = scene.add.text(x, y, text, { ...style, color }).setOrigin(0.5);
  main.setShadow(0, 0, color, 28, true, true);
  main.setAlpha(0);
  scene.tweens.add({ targets: main, alpha: 1, duration: 500, ease: 'Stepped', easeParams: [5] });
  scene.time.addEvent({
    delay: 90,
    loop: true,
    callback: () => {
      const glitch = Math.random() < 0.1;
      shadowA.setPosition(x + (glitch ? Phaser.Math.Between(-12, 12) : -3), y + (glitch ? Phaser.Math.Between(-4, 4) : 0));
      shadowB.setPosition(x + (glitch ? Phaser.Math.Between(-12, 12) : 3), y);
      main.setX(glitch && Math.random() < 0.5 ? x + Phaser.Math.Between(-4, 4) : x);
    },
  });
  return main;
}
