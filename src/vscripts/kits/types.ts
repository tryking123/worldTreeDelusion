/** 服务端战斗接口。点和位移均使用世界坐标，系数以基础 100 点战力为标尺。 */
export type U = CDOTA_BaseNPC;
export type P = Vector;
export interface Boost {
  attack?: number; speed?: number; move?: number; armor?: number; range?: number;
  regen?: number; manaRegen?: number; health?: number; evasion?: number; miss?: number;
  outgoing?: number; incoming?: number; magicResist?: number; spellAmp?: number;
  stun?: boolean; root?: boolean; silence?: boolean; disarm?: boolean; invisible?: boolean;
  immune?: boolean; invulnerable?: boolean; flying?: boolean; taunt?: boolean;
}
export interface Ctx {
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
  clone(p: P, duration: number, attackPct: number): U;
  ready(slot: number): void;
  fx(p: P, radius: number, kind?: 'fire'|'ice'|'light'|'dark'|'blood'|'storm'|'heal'|'earth'): void;
}
type Act = (this:void, c:Ctx)=>void;
export interface Skill {
  mode: 'self'|'point'|'enemy'|'ally'|'both'|'passive'|'auto';
  desc: string;
  cd?: number; mana?: number; range?: number; radius?: number; icon?: string;
  cast?: Act; hit?: Act; hurt?: Act; death?: Act; kill?: Act; tick?: Act;
  block?: (this:void, c:Ctx)=>number;
  stats?: Boost;
}
export type Kits = Record<string, [Skill, Skill, Skill, Skill]>;
