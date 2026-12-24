import { PROGRESSION } from '../config/balance';

/** XP and level tracking. Levels are 1-based. */
export class Progression {
  xp = 0;
  level = 1;

  /** Adds XP and returns number of levels gained. */
  gain(amount: number): number {
    if (this.level >= PROGRESSION.maxLevel) return 0;
    this.xp += amount;
    let gained = 0;
    while (this.level < PROGRESSION.maxLevel && this.xp >= PROGRESSION.thresholds[this.level]) {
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
