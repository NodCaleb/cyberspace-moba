import Phaser from 'phaser';

/** Generates all procedural textures once (BootScene). */
export function generateTextures(scene: Phaser.Scene): void {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  // Soft radial glow (64x64).
  g.clear();
  for (let i = 32; i > 0; i--) {
    const a = Math.pow(1 - i / 32, 2.2) * 0.22;
    g.fillStyle(0xffffff, a);
    g.fillCircle(32, 32, i);
  }
  g.generateTexture('glow', 64, 64);

  // Small hard dot.
  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillCircle(4, 4, 4);
  g.generateTexture('dot', 8, 8);

  // Pixel shard.
  g.clear();
  g.fillStyle(0xffffff, 1);
  g.fillRect(0, 0, 6, 6);
  g.generateTexture('shard', 6, 6);

  // Horizontal streak for trails (fades towards the left).
  g.clear();
  for (let x = 0; x < 64; x++) {
    const a = Math.pow(x / 64, 1.6);
    g.fillStyle(0xffffff, a * 0.9);
    g.fillRect(x, 2, 1, 4);
    g.fillStyle(0xffffff, a * 0.35);
    g.fillRect(x, 0, 1, 8);
  }
  g.generateTexture('streak', 64, 8);

  // Bright projectile core.
  g.clear();
  g.fillStyle(0xffffff, 0.35);
  g.fillCircle(8, 8, 8);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(8, 8, 4);
  g.generateTexture('core', 16, 16);

  // Lance (data spike head).
  g.clear();
  g.fillStyle(0xffffff, 0.3);
  g.fillTriangle(0, 2, 48, 8, 0, 14);
  g.fillStyle(0xffffff, 1);
  g.fillTriangle(6, 5, 46, 8, 6, 11);
  g.generateTexture('lance', 48, 16);

  // Scanline tile (1 dark row every 4px) for CRT overlays.
  g.clear();
  g.fillStyle(0x000000, 1);
  g.fillRect(0, 0, 4, 1);
  g.fillStyle(0xffffff, 0.04);
  g.fillRect(0, 2, 4, 1);
  g.generateTexture('scanline', 4, 4);

  // Lane flow chevron (tiles horizontally).
  g.clear();
  g.lineStyle(2, 0xffffff, 1);
  g.beginPath();
  g.moveTo(8, 4);
  g.lineTo(20, 16);
  g.lineTo(8, 28);
  g.strokePath();
  g.generateTexture('chevron', 64, 32);

  // Thin horizontal glow line (scan sweep / glitch bars).
  g.clear();
  for (let y = 0; y < 16; y++) {
    const a = Math.pow(1 - Math.abs(y - 7.5) / 8, 2.5);
    g.fillStyle(0xffffff, a);
    g.fillRect(0, y, 8, 1);
  }
  g.generateTexture('hline', 8, 16);

  g.destroy();

  // Radial vignette (transparent centre → dark edges). Canvas gradient gives a smooth falloff.
  if (!scene.textures.exists('vignette')) {
    const tex = scene.textures.createCanvas('vignette', 256, 144);
    if (tex) {
      const ctx = tex.getContext();
      const grd = ctx.createRadialGradient(128, 72, 30, 128, 72, 150);
      grd.addColorStop(0, 'rgba(5,8,22,0)');
      grd.addColorStop(0.55, 'rgba(5,8,22,0.15)');
      grd.addColorStop(1, 'rgba(2,4,12,0.92)');
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, 256, 144);
      tex.refresh();
    }
  }
}
