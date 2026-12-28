/** 服务端战斗接口。点和位移均使用世界坐标，ad 为当前平均攻击，sp 为法力上限。 */
export type U = CDOTA_BaseNPC;
export type P = Vector;
export interface Boost {
  str?: number; agi?: number; int?: number; mana?: number; manaRegenPct?: number; cannotMiss?: boolean;
  attack?: number; speed?: number; move?: number; armor?: number; range?: number;
  regen?: number; manaRegen?: number; health?: number; evasion?: number; miss?: number;
  outgoing?: number; incoming?: number; magicResist?: number; spellAmp?: number;
  stun?: boolean; root?: boolean; silence?: boolean; mute?: boolean; disarm?: boolean; invisible?: boolean;
  immune?: boolean; invulnerable?: boolean; flying?: boolean; taunt?: boolean;
}
export interface Ctx {
  job:boolean; rebirth:number; perm:Record<string,number>;
  mark(kind:"job"|"combo"|"rebirth", index?:number):void;
  cooldown(slot:number,seconds:number):void;
  h: CDOTA_BaseNPC_Hero; t: U; p: P; o: P; a: CDOTABaseAbility;
  ad: number; sp: number; now: number; amount: number; dt: number;
  isPhysical?: boolean; isMagical?: boolean;
  s: Record<string, number>; // 同一英雄实体的四招共享。未设置的字段务必用 ?? 0。
  enemies(center: P, radius: number): U[];
  allies(center: P, radius: number): U[];
  line(start: P, end: P, width: number): U[];
  pos(u: U): P;
  dist(x: P, y: P): number;
  toward(x: P, y: P, distance: number, degrees?: number): P;
  move(u: U, p: P): void;
  pierce():void;
  hit(u: U, damage: number, kind?: 'physical' | 'magic' | 'pure'): number;
  aoe(p: P, radius: number, damage: number, kind?: 'physical' | 'magic' | 'pure'): void;
  heal(u: U, amount: number): void;
  buff(u: U, duration: number, stats: Boost, key?: string): void;
  shield(u: U, duration: number, amount: number, onEnd?: (this:void)=>void): void;
  later(seconds: number, fn: (this:void)=>void): void;
  repeat(count: number, interval: number, fn: (this:void,i:number)=>void): void;
  chance(percent: number): boolean;
  alive(u: U): boolean;
  summon(p: P, duration: number, attack: number, hp: number, model?: 'wolf'|'snake'|'spirit'|'dragon'|'golem'|'ward'|'treant'|'spider'): U;
  clone(p: P, duration: number, attackPct: number, incomingPct?:number): U;
  ready(slot: number): void;
  fx(p: P, radius: number, kind?: 'fire'|'ice'|'light'|'dark'|'blood'|'storm'|'heal'|'earth'): void;
}
type Act = (this:void, c:Ctx)=>void;
export interface Skill {
  mode: 'self'|'point'|'enemy'|'ally'|'both'|'passive'|'auto';
  desc: string;
  cd?: number; jobCd?: number; rebirthCd?: number; mana?: number; range?: number; radius?: number; icon?: string;
  growth?:Act; damage?:Act; attackStart?:Act;
  afterCast?:(this:void,c:Ctx,slot:number)=>void;
  nearbyAttack?:(this:void,c:Ctx,attacker:U)=>void;
  summonHit?:(this:void,c:Ctx,pet:U)=>void;
  absorb?:(this:void,c:Ctx)=>boolean;
  cast?: Act; hit?: Act; hurt?: Act; death?: Act; kill?: Act; tick?: Act;
  block?: (this:void, c:Ctx)=>number;
  stats?: Boost;
}
export type Kits = Record<string, [Skill, Skill, Skill, Skill]>;
