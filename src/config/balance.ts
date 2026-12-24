// Centralized balancing values. All numbers are tunable.
export const VIEW = { width: 1920, height: 1080 } as const;

export const ARENA = {
  left: 40,
  right: 1880,
  top: 100,
  bottom: 900,
  laneY: 500,
} as const;

export const LAYOUT = {
  allyBase: { x: 150, y: ARENA.laneY },
  allyFirewall: { x: 520, y: ARENA.laneY },
  enemyFirewall: { x: 1400, y: ARENA.laneY },
  enemyBase: { x: 1770, y: ARENA.laneY },
  playerSpawn: { x: 260, y: ARENA.laneY + 90 },
  blackIceSpawn: { x: 1660, y: ARENA.laneY - 90 },
} as const;

export const PLAYER = {
  maxHp: 1000,
  maxRam: 100,
  ramRegen: 10,
  speed: 250,
  radius: 18,
  basicDamage: 35,
  basicInterval: 0.35,
  basicRange: 350,
  basicSpeed: 900,
  respawnTime: 5,
  hpRegen: 4,
  // Seconds without damage before passive hp regen starts.
  regenDelay: 4,
  // Spawn protection after respawn (seconds).
  respawnInvuln: 1.5,
  // Gateway uplink: fast regen near the allied base.
  uplink: { radius: 230, hpFracPerSec: 0.08, ramPerSec: 20 },
} as const;

export const ABILITIES = {
  dataSpike: { damage: 150, cooldown: 4, ram: 15, range: 600, speed: 1500, width: 26 },
  emp: { damage: 120, radius: 180, cooldown: 8, ram: 25, slowDuration: 2, slowFactor: 0.45 },
  // invulnTime: extra invulnerability after the dash ends; dashTime: dash travel duration.
  phase: { distance: 180, cooldown: 5, ram: 15, invulnTime: 0.25, dashTime: 0.12, minDistance: 30 },
  overload: { damage: 350, duration: 2, radius: 200, cooldown: 25, ram: 50, castRange: 650, unlockLevel: 3 },
} as const;

export const PROGRESSION = {
  maxLevel: 5,
  // Cumulative XP required to reach level index+1.
  thresholds: [0, 120, 300, 560, 900],
  perLevel: { maxHp: 120, basicDamage: 7, abilityDamageMult: 0.12, maxRam: 15 },
  rewards: { minion: 20, blackIce: 100, firewall: 150, base: 0 },
  // Fraction of XP granted when an ally (not the player) gets the kill near the player.
  shareRadius: 750,
  shareFraction: 0.6,
} as const;

export const BLACK_ICE = {
  maxHp: 1500,
  speed: 205,
  radius: 22,
  damage: 50,
  interval: 0.75,
  range: 320,
  projectileSpeed: 750,
  aggroRange: 480,
  leashRange: 700,
  retreatHpFrac: 0.28,
  recoverHpFrac: 0.85,
  recoverRegen: 90,
  respawnTime: 12,
  // Do not follow targets into an uncovered hostile tower unless their hp fraction is at or below this.
  diveHpFrac: 0.25,
  // Give up a chase after this many seconds out of range (target ignored briefly to avoid oscillation).
  chaseGiveUp: 3.5,
  // Close-range player abilities interrupt Black ICE for disruptStun seconds, at most once per disruptImmunity.
  disruptStun: 0.35,
  disruptImmunity: 2.5,
  // Retreat always ends (switches to RECOVER) after this many seconds even if home was not reached.
  retreatTimeout: 8,
  // While RECOVERing and under fire, re-engage once hp fraction reaches this.
  recoverFightFrac: 0.55,
  // RECOVER never lasts longer than this (prevents turtling forever); exits if hp is above retreatHpFrac + 0.1.
  recoverTimeout: 10,
  // Heroes siege poorly: Black ICE basic attacks deal this fraction of damage to structures.
  structureDamageMult: 0.3,
  // Black ICE basic attacks deal this fraction of damage to programs (keeps passive-player losses slow).
  programDamageMult: 0.7,
  // Telegraphed special: Ice Lance (line attack after wind-up).
  lance: { damage: 210, cooldown: 7, windup: 0.9, range: 560, width: 44 },
  // Telegraphed special: Frost Nova (circle after wind-up), stuns are avoided — slow only.
  nova: { damage: 140, cooldown: 11, windup: 1.0, radius: 170 },
} as const;

export const MINIONS = {
  waveInterval: 12,
  firstWaveDelay: 3,
  perWave: { melee: 2, ranged: 1 },
  // Each wave increases minion hp/damage by this fraction (both teams equally).
  waveScaling: 0.05,
  separation: 26,
  melee: { maxHp: 320, damage: 24, interval: 0.9, range: 44, speed: 95, radius: 13, aggro: 230 },
  ranged: { maxHp: 210, damage: 30, interval: 1.2, range: 210, speed: 95, radius: 11, aggro: 260, projectileSpeed: 600 },
} as const;

export const STRUCTURES = {
  firewall: { maxHp: 2800, damage: 110, interval: 1.0, range: 300, radius: 34, projectileSpeed: 800 },
  base: { maxHp: 4000, damage: 90, interval: 1.1, range: 280, radius: 52, projectileSpeed: 800 },
  // Overtime: after this many seconds, every structure decays to prevent stalemates.
  overtimeStart: 330,
  overtimeDecayPerSec: 0.012,
} as const;

// Difficulty scales damage at the single damage entry point (World.damage). Decay is unaffected.
export type DifficultyId = 'easy' | 'normal' | 'hard';
export const DIFFICULTY: Record<DifficultyId, { label: string; enemyDamage: number; allyDamage: number }> = {
  easy: { label: 'SCRIPT KIDDIE', enemyDamage: 0.7, allyDamage: 1.15 },
  normal: { label: 'NETRUNNER', enemyDamage: 1, allyDamage: 1 },
  hard: { label: 'BLACKOUT', enemyDamage: 1.3, allyDamage: 0.9 },
};
export const DIFFICULTY_ORDER: DifficultyId[] = ['easy', 'normal', 'hard'];
