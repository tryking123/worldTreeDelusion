import {sameBattle} from "./east/arenaRules";
import {playerOf} from "./playerHero";
import {pierceArmor} from "./armor";
import {contactVisual,moveVisual,pulseVisual,statusVisual,summonVisual} from "./skillVisuals";
import {groundParticle,particle} from "./spellFx";
export {particle};
import type { Boost, Ctx, P, U } from "./kits/types";

export const visuals = {
  fire: "lina/lina_spell_light_strike_array",
  ice: "crystalmaiden/maiden_crystal_nova",
  light: "omniknight/omniknight_purification",
  dark: "nevermore/nevermore_shadowraze",
  blood: "bloodseeker/bloodseeker_bloodritual_impact",
  storm: "zuus/zuus_lightning_bolt",
  heal: "omniknight/omniknight_purification",
  earth: "leshrac/leshrac_split_earth",
};
export const summons = ["wolf","snake","spirit","dragon","golem","ward","treant","spider"];
type Hero = CDOTA_BaseNPC_Hero;
type Kind = "physical" | "magic" | "pure";
type Callback = (this: void) => void;
export type Actor = Hero & {
  wtdId?: string;
  wtdLessons?: Record<number,boolean>;
  wtdPerm?: Record<string,number>;
  wtdProcs?: Record<string,number>;
  wtdDamageLock?: boolean;
  wtdRoll?:number;
  wtdSpawn?:Vector;
  wtdLife?: number;
  wtdSoulLinkXpUntil?: number;
  wtdState?: Record<string,number>;
  wtdTrace?: Record<string,string>;
  wtdFxReview?: boolean;
  wtdFxSummons?: CDOTA_BaseNPC[];
};
export function retainedState(h:Actor) {
  const old=h.wtdState ?? {},result:Record<string,number>={};
  for(const key of ["souls","revival","kills","devotion","trophies","food","coffin","lastLife","angelGuard","reprieve"]) {
    if(old[key]!==undefined) result[key]=old[key];
  }
  return result;
}
export type Effect = CDOTA_Modifier_Lua & {
  values?: Boost;
  key?: string;
  barrier?: number;
  onEnd?: Callback;
};

export function live(u: U | undefined): u is U {
  return u !== undefined && IsValidEntity(u) && !u.IsNull() && u.IsAlive();
}

/** 灵魂锁链仅加成打怪经验。重复链接共用到期时间，倍率只取一次。 */
export function soulLinkXpMultiplier(hero: Hero): number {
  return live(hero) && ((hero as Actor).wtdSoulLinkXpUntil ?? 0) > GameRules.GetGameTime() ? 1.35 : 1;
}

function attach(u: U, caster: U, ability: CDOTABaseAbility, seconds: number, key: string) {
  for (const other of u.FindAllModifiersByName("modifier_wtd_effect") as Effect[]) {
    if (other.key === key && (key==="sharedSight" || key==="sharedDark" ||
        (other.GetCaster() === caster && other.GetAbility() === ability))) {
      other.SetDuration(seconds, true);
      return other;
    }
  }
  const effect = u.AddNewModifier(caster, ability, "modifier_wtd_effect", {duration:seconds}) as Effect | undefined;
  if (effect) effect.key = key;
  return effect;
}

// 同一施法者、技能、状态名刷新持续时间。不同玩家的状态独立结束。
export function augment(u: U, caster: U, a: CDOTABaseAbility, seconds: number, stats: Boost, key: string) {
  if (!live(u)) return;
  const effect = attach(u,caster,a,seconds,key);
  if (!effect) return;
  if(key==="sharedSight" && effect.values) return;
  effect.values = stats;
  effect.SendBuffRefreshToClients();
  if ((stats.health!==undefined || stats.str!==undefined || stats.agi!==undefined || stats.int!==undefined || stats.mana!==undefined) && u.IsRealHero()) (u as Hero).CalculateStatBonus(true);
  return effect;
}

export class Combat implements Ctx {
  readonly o: P;
  readonly p: P;
  readonly now = GameRules.GetGameTime();
  readonly s: Record<string, number>;
  readonly ad: number;
  readonly sp: number;
  readonly dt = 0.25;
  readonly perm:Record<string,number>;
  readonly job:boolean;
  readonly rebirth:number;
  mark(kind:"job"|"combo"|"rebirth",index=1) {
    const trace=this.h.wtdProcs;
    if(!trace) return;
    const key=kind+index;
    trace[key]=(trace[key] ?? 0)+1;
  }
  cooldown(slot:number,seconds:number) {
    if(!this.h.wtdId) return;
    const a=this.h.FindAbilityByName(abilityName(this.h.wtdId,slot));
    if(!a) return;
    a.EndCooldown();
    if(seconds>0) a.StartCooldown(seconds);
  }
  isPhysical?: boolean;
  isMagical?: boolean;

  constructor(readonly h: Actor, readonly a: CDOTABaseAbility, readonly t: U = h,
              readonly amount = 0, point?: P) {
    this.perm=h.wtdPerm ?? (h.wtdPerm={});
    this.job=this.perm.job===1;
    this.rebirth=this.perm.rebirth ?? 0;
    this.o = h.GetAbsOrigin();
    this.p = point ?? t.GetAbsOrigin();
    this.s = h.wtdState ?? (h.wtdState = {});
    this.ad = Math.max(1, h.GetAverageTrueAttackDamage(undefined));
    // 原图 SP 取法力上限，施法本身扣蓝不降低本次效果。
    this.sp = h.GetMaxMana();
  }
  pos(u: U) { return IsValidEntity(u) ? u.GetAbsOrigin() : this.p; }
  alive(u: U) { return live(u); }
  dist(x:P, y:P) { return Math.sqrt((x.x-y.x)**2 + (x.y-y.y)**2); }
  toward(x:P, y:P, distance:number, degrees=0) {
    const d = this.dist(x,y);
    const f = this.h.GetForwardVector();
    const dx=d>0.1 ? (y.x-x.x)/d : f.x, dy=d>0.1 ? (y.y-x.y)/d : f.y;
    const a = degrees*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    return Vector(x.x + distance*(dx*c-dy*s), x.y + distance*(dx*s+dy*c), x.z);
  }
  move(u:U,p:P) {
    if (!live(u)) return;
    // 只在合法地块落脚。保留突进跨越障碍的能力，深水与地图外不可停留。
    const origin=u.GetAbsOrigin(), total=Math.min(this.dist(origin,p),2400);
    for (let d=total;d>1;d-=32) {
      const end=GetGroundPosition(this.toward(origin,p,d),u);
      if (GridNav.IsTraversable(end) && !GridNav.IsBlocked(end)) {
        FindClearSpaceForUnit(u,end,true);
        if(u===this.h) moveVisual(this,origin,u.GetAbsOrigin());
        return;
      }
    }
  }
  enemies(center:P, radius:number) {
    return FindUnitsInRadius(this.h.GetTeamNumber(),center,undefined,radius,UnitTargetTeam.ENEMY,
      UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.NONE,FindOrder.CLOSEST,false).filter(u=>sameBattle(this.h,u));
  }
  allies(center:P, radius:number) {
    return FindUnitsInRadius(this.h.GetTeamNumber(),center,undefined,radius,UnitTargetTeam.FRIENDLY,
      UnitTargetType.HERO,UnitTargetFlags.NONE,FindOrder.CLOSEST,false).filter(u=>u.IsRealHero() && !u.IsIllusion());
  }
  line(start:P,end:P,width:number) {
    return FindUnitsInLine(this.h.GetTeamNumber(),start,end,undefined,width,UnitTargetTeam.ENEMY,
      UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.NONE).filter(u=>sameBattle(this.h,u));
  }
  pierce() {
    if(live(this.t) && !this.t.IsBuilding() && this.h.GetTeamNumber()!==this.t.GetTeamNumber())
      pierceArmor(this.h,this.t,this.a);
  }
  hit(u:U, damage:number, kind:Kind="magic",attacker:U=this.h) {
    if (damage<=0 || !live(u) || !IsValidEntity(attacker) || u.IsInvulnerable() ||
        !sameBattle(attacker,u) || attacker.GetTeamNumber()===u.GetTeamNumber() || (kind==="magic" && u.IsMagicImmune())) return 0;
    const dealt=ApplyDamage({attacker,victim:u,ability:this.a,damage,
      damage_type:kind==="physical" ? DamageTypes.PHYSICAL : kind==="pure" ? DamageTypes.PURE : DamageTypes.MAGICAL});
    if(dealt>0) contactVisual(this,u,"hit");
    return dealt;
  }
  aoe(p:P,radius:number,damage:number,kind:Kind="magic") {
    for (const u of this.enemies(p,radius)) this.hit(u,damage,kind);
  }
  heal(u:U,amount:number) {
    if (live(u) && amount>0 && this.h.GetTeamNumber()===u.GetTeamNumber()) {
      const hp=u.GetHealth();
      u.Heal(amount,this.a);
      if(u.GetHealth()>hp) contactVisual(this,u,"heal");
    }
  }
  buff(u:U,duration:number,stats:Boost,key="buff") {
    const effect=augment(u,this.h,this.a,duration,stats,key);
    if(effect && live(u)) statusVisual(this,u,stats,effect);
  }
  shield(u:U,duration:number,amount:number,onEnd?:Callback) {
    if (!live(u)) return;
    const e=attach(u,this.h,this.a,duration,"barrier");
    if (!e) return;
    if(amount>0) contactVisual(this,u,"shield");
    e.barrier=amount;
    e.onEnd=onEnd;
    e.SetStackCount(Math.ceil(amount));
  }
  chance(percent:number) { return (this.h.wtdRoll ?? RandomFloat(0,100))<percent; }
  later(seconds:number,fn:Callback) { this.repeat(1,seconds,fn); }
  repeat(count:number, interval:number, fn:(this:void,i:number)=>void) {
    if(count<=0) return;
    const actor = this.h, generation=actor.wtdLife;
    let i=0;
    actor.SetContextThink(DoUniqueString("wtd"),()=>{
      if (!live(actor) || generation!==actor.wtdLife || !IsValidEntity(this.a)) return undefined;
      fn(++i);
      return i<count ? interval : undefined;
    },interval);
  }
  summon(p:P,duration:number,attack:number,hp:number,model:typeof summons[number]="wolf") {
    const u=CreateUnitByName("npc_wtd_"+model,p,true,this.h,this.h,this.h.GetTeamNumber());
    (u as U & {wtdSummon?:boolean}).wtdSummon=true;
    u.SetBaseMaxHealth(Math.ceil(hp)); u.SetMaxHealth(Math.ceil(hp)); u.SetHealth(Math.ceil(hp));
    u.SetBaseDamageMin(Math.floor(attack)); u.SetBaseDamageMax(Math.floor(attack));
    const owner=playerOf(this.h);
    if(owner>=0) u.SetControllableByPlayer(owner,true);
    u.AddNewModifier(this.h,this.a,"modifier_kill",{duration});
    if(model!=="ward") u.MoveToPositionAggressive(p);
    summonVisual(this,u);
    return u;
  }
  clone(p:P,duration:number,attackPct:number,incomingPct=200) {
    const settings={duration,outgoing_damage:attackPct-100,incoming_damage:incomingPct-100,bounty_base:0,bounty_growth:0};
    const [copy]=CreateIllusions(this.h,this.h,settings,1,64,false,true);
    if (!copy) return this.summon(p,duration,this.ad*attackPct/100,this.h.GetHealth(),"spirit");
    (copy as U & {wtdSummon?:boolean}).wtdSummon=true;
    FindClearSpaceForUnit(copy,p,true);
    copy.AddNewModifier(this.h,this.a,"modifier_kill",{duration});
    summonVisual(this,copy);
    return copy;
  }
  ready(slot:number) {
    if(this.h.wtdId) this.h.FindAbilityByName(abilityName(this.h.wtdId,slot))?.EndCooldown();
  }
  fx(p:P,radius:number,kind:keyof typeof visuals="light") {
    if(this.h.wtdProcs) this.h.wtdProcs.fx=(this.h.wtdProcs.fx ?? 0)+1;
    if(pulseVisual(this,p,radius,kind)) return;
    const loc=GetGroundPosition(p,this.h);
    const effect=groundParticle(visuals[kind],this.h,radius,loc,false);
    ParticleManager.SetParticleControl(effect,1,kind==="storm"?Vector(p.x,p.y,loc.z+700):Vector(radius,1,radius));
    ParticleManager.SetParticleControl(effect,2,loc);
    ParticleManager.ReleaseParticleIndex(effect);
  }
}

export function abilityName(id:string,i:number) {
  return "wtd_"+id.toLowerCase()+"_"+["q","w","e","r"][i];
}
