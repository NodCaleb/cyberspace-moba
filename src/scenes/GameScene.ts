import Phaser from 'phaser';
import { ABILITIES, DIFFICULTY, LAYOUT, type DifficultyId } from '../config/balance';
import { CSS, PALETTE } from '../config/palette';
import { Ev, type DamageEvent } from '../core/events';
import { PlayerInput } from '../core/Input';
import type { MatchResult } from '../core/types';
import { World } from '../core/World';
import { BlackIce } from '../entities/BlackIce';
import { Player } from '../entities/Player';
import { Structure } from '../entities/Structure';
import { WaveSpawner } from '../gameplay/WaveSpawner';
import { Arena } from '../world/Arena';

/** Owns the match lifecycle. Restarting = scene.start('Game') which fully rebuilds state. */
export class GameScene extends Phaser.Scene {
  world!: World;
  spawner!: WaveSpawner;
  private arena!: Arena;
  private pinput!: PlayerInput;
  private aimGfx!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Game');
  }

  create(): void {
    this.world = new World(this);
    this.world.difficulty = DIFFICULTY[(this.registry.get('difficulty') as DifficultyId) ?? 'normal'] ?? DIFFICULTY.normal;
    const w = this.world;
    this.arena = new Arena(this);
    this.pinput = new PlayerInput(this);

    w.allyBase = w.add(new Structure(w, LAYOUT.allyBase.x, LAYOUT.allyBase.y, 'ally', 'base'));
    w.enemyBase = w.add(new Structure(w, LAYOUT.enemyBase.x, LAYOUT.enemyBase.y, 'enemy', 'base'));
    w.allyFirewall = w.add(new Structure(w, LAYOUT.allyFirewall.x, LAYOUT.allyFirewall.y, 'ally', 'firewall'));
    w.enemyFirewall = w.add(new Structure(w, LAYOUT.enemyFirewall.x, LAYOUT.enemyFirewall.y, 'enemy', 'firewall'));
    (w.allyBase as Structure).guardian = w.allyFirewall;
    (w.enemyBase as Structure).guardian = w.enemyFirewall;

    w.player = w.add(new Player(w, this.pinput));
    w.add(new BlackIce(w));
    this.spawner = new WaveSpawner(w);
    this.aimGfx = this.add.graphics().setDepth(8);

    w.bus.on(Ev.DAMAGE, (e: DamageEvent) => {
      const toPlayer = e.target.kind === 'player';
      const color = toPlayer ? CSS.enemy : e.byPlayer ? (e.big ? CSS.player : CSS.text) : e.sourceTeam === 'ally' ? '#7FBFB0' : '#FF8FA8';
      if (e.byPlayer || toPlayer || e.target.isHero || e.target.isStructure) {
        w.fx.damageNumber(e.x, e.y, e.amount, color, e.big, e.fromX, e.fromY);
      }
    });
    w.bus.on(Ev.MATCH_END, (r: MatchResult) => {
      w.fx.shake(0.02, 700);
      w.fx.flash(r.victory ? PALETTE.player : PALETTE.enemy, 500);
      this.time.delayedCall(1600, () => {
        this.scene.stop('Hud');
        this.scene.start('End', r);
      });
    });

    this.scene.launch('Hud');
    if (new URLSearchParams(window.location.search).has('qa')) {
      (window as unknown as { __NB_QA__: object }).__NB_QA__ = {
        win: () => w.qaFinish(true),
        lose: () => w.qaFinish(false),
        killPlayer: () => w.damage(w.player, 99999, { team: 'enemy', source: null, kind: 'hero', x: w.player.x + 50, y: w.player.y }),
        xp: (n: number) => w.player.gainXp(n),
      };
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.cameras.main.fadeIn(400, 5, 8, 22);
  }

  private cleanup(): void {
    delete (window as unknown as { __NB_QA__?: object }).__NB_QA__;
    this.pinput.destroy();
    this.world.dispose();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    this.world.update(dt);
    if (!this.world.ended) this.spawner.update();
    this.arena.update(dt);
    this.drawAim();
  }

  /** World-space targeting indicators. */
  private drawAim(): void {
    const g = this.aimGfx;
    g.clear();
    const p = this.world.player;
    if (!p.alive || this.world.ended) return;
    const aim = this.pinput.aim();
    const a = Phaser.Math.Angle.Between(p.x, p.y, aim.x, aim.y);
    g.lineStyle(1, PALETTE.player, 0.18);
    g.lineBetween(p.x, p.y, p.x + Math.cos(a) * 350, p.y + Math.sin(a) * 350);
    g.lineStyle(1.5, PALETTE.player, 0.7);
    g.strokeCircle(aim.x, aim.y, 10);
    g.lineBetween(aim.x - 16, aim.y, aim.x - 6, aim.y);
    g.lineBetween(aim.x + 6, aim.y, aim.x + 16, aim.y);
    g.lineBetween(aim.x, aim.y - 16, aim.x, aim.y - 6);
    g.lineBetween(aim.x, aim.y + 6, aim.x, aim.y + 16);
    const ult = p.abilities.states().find((s) => s.id === 'overload');
    if (ult && !ult.locked && ult.remaining <= 0) {
      const d = Math.min(Phaser.Math.Distance.Between(p.x, p.y, aim.x, aim.y), ABILITIES.overload.castRange);
      g.lineStyle(1, PALETTE.warning, 0.35);
      g.strokeCircle(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, ABILITIES.overload.radius);
    }
  }
}
