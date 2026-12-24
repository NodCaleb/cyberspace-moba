import type { Entity } from '../entities/Entity';
import type { MatchResult, Team } from './types';

/** Event names emitted on World.bus (one bus per match; cleared on shutdown). */
export const Ev = {
  /** (p: DamageEvent) */
  DAMAGE: 'damage',
  /** (p: DeathEvent) */
  DEATH: 'death',
  /** (level: number) */
  LEVEL_UP: 'level-up',
  /** (amount: number) */
  XP_GAINED: 'xp-gained',
  /** (respawnSeconds: number) */
  PLAYER_DIED: 'player-died',
  PLAYER_RESPAWNED: 'player-respawned',
  /** (respawnSeconds: number) */
  BLACKICE_DIED: 'blackice-died',
  BLACKICE_RESPAWNED: 'blackice-respawned',
  /** (entity: Entity) */
  STRUCTURE_DESTROYED: 'structure-destroyed',
  /** (id: AbilityId) */
  ABILITY_CAST: 'ability-cast',
  /** (reason: string) */
  ABILITY_FAILED: 'ability-failed',
  /** (waveNumber: number) */
  WAVE_SPAWNED: 'wave-spawned',
  /** (p: NotifyEvent) */
  NOTIFY: 'notify',
  /** (result: MatchResult) */
  MATCH_END: 'match-end',
  /** (paused: boolean) */
  PAUSE_CHANGED: 'pause-changed',
} as const;

export interface DamageEvent {
  target: Entity;
  amount: number;
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  sourceTeam: Team;
  byPlayer: boolean;
  big: boolean;
}

export interface DeathEvent {
  entity: Entity;
  killer: Entity | null;
  byPlayer: boolean;
}

export interface NotifyEvent {
  text: string;
  color?: string;
  duration?: number;
}

export type { MatchResult };
