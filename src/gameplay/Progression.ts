import { PROGRESSION } from '../config/balance';

/** XP and level tracking. Levels are 1-based. */
export class Progression {
  xp = 0;
  level = 1;

  /** Adds XP (works while the player is dead) and returns number of levels gained. */
  gain(amount: number): number {
    if (this.level >= PROGRESSION.maxLevel || !(amount > 0)) return 0;
    this.xp += Math.round(amount);
    let gained = 0;
    const cap = Math.min(PROGRESSION.maxLevel, PROGRESSION.thresholds.length);
    while (this.level < cap && this.xp >= PROGRESSION.thresholds[this.level]) {
      this.level++;
      gained++;
    }
    return gained;
  }

  /** Progress toward next level in [0,1]; 1 at max level. */
  progress(): number {
    if (this.level >= PROGRESSION.maxLevel) return 1;
    const lo = PROGRESSION.thresholds[this.level - 1];
    const hi = PROGRESSION.thresholds[this.level];
    return (this.xp - lo) / (hi - lo);
  }

  xpToNext(): number {
    if (this.level >= PROGRESSION.maxLevel) return 0;
    return PROGRESSION.thresholds[this.level] - this.xp;
  }
}
