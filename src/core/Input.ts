import Phaser from 'phaser';

type KeyName = 'W' | 'A' | 'S' | 'D' | 'Q' | 'E' | 'R' | 'SPACE' | 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

/** Polled player input for one GameScene. Movement and aim are independent. */
export class PlayerInput {
  private scene: Phaser.Scene;
  private keys: Record<KeyName, Phaser.Input.Keyboard.Key>;
  private pressed = new Set<string>();
  enabled = true;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const kb = scene.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,Q,E,R,SPACE,UP,DOWN,LEFT,RIGHT', true, false) as Record<KeyName, Phaser.Input.Keyboard.Key>;
    kb.on('keydown', this.onKeyDown, this);
    scene.input.mouse?.disableContextMenu();
  }

  private onKeyDown(ev: KeyboardEvent): void {
    // Auto-repeat would re-trigger casts / spam "RECOMPILING" while a key is held.
    if (ev.repeat) return;
    this.pressed.add(ev.code);
  }

  /** Normalized movement vector. */
  move(): Phaser.Math.Vector2 {
    const k = this.keys;
    const v = new Phaser.Math.Vector2(
      (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0),
      (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0),
    );
    if (v.lengthSq() > 0) v.normalize();
    return v;
  }

  aim(): { x: number; y: number } {
    const p = this.scene.input.activePointer;
    return { x: p.worldX, y: p.worldY };
  }

  firing(): boolean {
    return this.enabled && this.scene.input.activePointer.leftButtonDown();
  }

  /** True once per physical key press (KeyboardEvent.code, e.g. 'KeyQ', 'Space'). */
  consume(code: string): boolean {
    if (!this.enabled) return false;
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  /** Drop buffered presses (call each frame after processing). */
  flush(): void {
    this.pressed.clear();
  }

  destroy(): void {
    this.scene.input.keyboard?.off('keydown', this.onKeyDown, this);
  }
}
