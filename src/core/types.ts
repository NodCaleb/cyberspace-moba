import type { Entity } from '../entities/Entity';

export type Team = 'ally' | 'enemy';

export type EntityKind =
  | 'player'
  | 'blackice'
  | 'minion-melee'
  | 'minion-ranged'
  | 'firewall'
  | 'base';

export type DamageKind = 'basic' | 'ability' | 'minion' | 'structure' | 'hero' | 'decay';

export interface DamageSource {
  team: Team;
  source: Entity | null;
  kind: DamageKind;
  /** Origin point of the hit, used for directional feedback. */
  x: number;
  y: number;
  /** True when the player dealt the damage (XP attribution). */
  byPlayer?: boolean;
}

export interface Vec2 {
  x: number;
  y: number;
}

export type AbilityId = 'dataSpike' | 'emp' | 'phase' | 'overload';

export interface AbilityState {
  id: AbilityId;
  key: string;
  name: string;
  cooldown: number;
  remaining: number;
  ramCost: number;
  locked: boolean;
  affordable: boolean;
}

export interface MatchStats {
  duration: number;
  programsDestroyed: number;
  blackIceKills: number;
  playerDeaths: number;
  finalLevel: number;
}

export interface MatchResult extends MatchStats {
  victory: boolean;
}

export const otherTeam = (t: Team): Team => (t === 'ally' ? 'enemy' : 'ally');
