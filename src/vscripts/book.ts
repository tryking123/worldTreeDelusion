import {playerOf} from "./playerHero";
import { kits as a } from "./kits/a";
import { kits as b } from "./kits/b";
import { kits as c } from "./kits/c";
import type { Kits, Skill } from "./kits/types";
import { abilityName, Actor, augment, Combat, live } from "./combat";
import { applyAppearance,appearanceModel } from "./skin";
import { prepareAppearance } from "./heroAppearance";
import { bindVisual,contactVisual } from "./skillVisuals";
import {bindSkillLayers,syncHealingAura} from "./skillLayers";
import { kits as inherited } from "./kits/asura";
import { extraSkills } from "./extraSkills";
import { roster,asura } from "./roster";

export const book: Kits = {...a,...b,...c,...inherited};
export const byAbility: Record<string,Skill> = {};
export const byUnit: Record<string,string> = {};
for(const [id,,base] of [...roster,asura]) {
  byUnit["npc_dota_hero_"+base] = id;
  byUnit["npc_dota_hero_wtd_"+id.toLowerCase()] = id;
  for(let i=0;i<4;i++) byAbility[abilityName(id,i)]=book[id][i];
}

// J37818、37972、38178、38395 研究的是玩家科技。记录原始档位，与当前键位和转生后的等级无关。
const playerLessons:Partial<Record<PlayerID,Record<number,boolean>>>={};

function applySkill(hero:Actor,id:string,i:number,ab:CDOTABaseAbility) {
  if(ab.GetLevel()<1) ab.SetLevel(1);
  const stats=book[id][i].stats;
  if(stats) {
    const mod=augment(hero,hero,ab,-1,stats,"passive");
    if(mod) bindSkillLayers(ab.GetAbilityName(),hero,hero,mod);
    if(hero.wtdTrace && hero.FindAllModifiersByName("modifier_wtd_effect").some(m=>m.GetAbility()===ab))
      hero.wtdTrace[ab.GetAbilityName()]="stats";
  }
}

export function learnSkill(hero:Actor,i:number,level:number) {
  const id=hero.wtdId;
  if(!id || !book[id]?.[i]) return "本英雄没有对应技能，已保留技能书";
  const ab=hero.FindAbilityByName(abilityName(id,i));
  if(!ab) return "未找到对应技能，已保留技能书";
  if(hero.wtdLessons?.[i] || ab.GetLevel()>0) return "已学会该技能，已保留技能书";
  if(hero.GetLevel()<level) return "需要 "+level+" 级，已保留技能书";
  applySkill(hero,id,i,ab);
  if(ab.GetLevel()===0) return "学习失败，已保留技能书";
  if(hero.wtdLessons) hero.wtdLessons[i]=true;
  refreshGrowth(hero);
  return undefined;
}

export function prepare(hero:Actor,id:string,requireBooks=false) {
  if(!live(hero) || hero.IsIllusion() || !book[id]) return;
  hero.wtdId=id;
  // 选将、复活、转生与修罗继承共用此处。只抬高基础视野下限，保留夜视道具的提升。
  if(hero.GetBaseDayTimeVisionRange()<2400) hero.SetDayTimeVisionRange(2400);
  if(hero.GetBaseNightTimeVisionRange()<1800) hero.SetNightTimeVisionRange(1800);
  if(requireBooks) {
    const pid=playerOf(hero);
    hero.wtdLessons=playerLessons[pid] ?? (playerLessons[pid]={});
  }
  if(!hero.wtdSpawn) hero.wtdSpawn=hero.GetAbsOrigin();
  if(!hero.HasModifier("modifier_wtd_runtime")) {
    if(!appearanceModel(id)) prepareAppearance(hero,id);
    hero.wtdState={};
    hero.AddNewModifier(hero,undefined,"modifier_wtd_runtime",{});
  }
  applyAppearance(hero,id);
  hero.SetAbilityPoints(0);
  for(let i=0;i<4;i++) {
    const name=abilityName(id,i);
    const ab=hero.FindAbilityByName(name) ?? hero.AddAbility(name);
    if(!ab) { print("[WTD] missing ability",name); continue; }
    ab.SetHidden(false);
    if(hero.wtdLessons && !hero.wtdLessons[i]) {
      if(ab.GetLevel()!==0) ab.SetLevel(0);
    } else applySkill(hero,id,i,ab);
  }
  refreshGrowth(hero);
  print("[WTD] equipped",id,hero.GetUnitName(),playerOf(hero));
}

export function refreshGrowth(h:Actor) {
  const id=h.wtdId;
  if(!id || !live(h)) return;
  const job=extraSkills[id].find(r=>r.kind==="转职");
  const a=h.FindAbilityByName(abilityName(id,3));
  if(a && job?.grants && h.wtdPerm?.job) {
    augment(h,h,a,-1,job.grants,"promotion");
  }
  // 客户端技能提示和服务端实际冷却共用阶段。0 为初始，1 为已转生，2 为已转职。
  h.FindModifierByName("modifier_wtd_runtime")?.SetStackCount(h.wtdPerm?.job?2:(h.wtdPerm?.rebirth ?? 0)>0?1:0);
  fire(h,"growth");
  h.CalculateStatBonus(true);
}

export function afterCast(c:Combat) {
  const id=c.h.wtdId;
  if(!id) return;
  const slot=book[id].findIndex(s=>s===byAbility[c.a.GetAbilityName()]);
  for(let i=0;i<4;i++) {
    const fn=book[id][i].afterCast;
    if(fn && (c.h.FindAbilityByName(abilityName(id,i))?.GetLevel() ?? 0)>0) fn(c,slot);
  }
}
export type Hook="growth"|"damage"|"summonHit"|"attackStart"|"nearbyAttack"|"absorb"|"tick"|"hit"|"hurt"|"kill"|"death"|"block";
export function fire(h:Actor,key:Hook,target?:CDOTA_BaseNPC,amount=0,type?:DamageTypes,attacker?:CDOTA_BaseNPC) {
  const id=h.wtdId;
  if(h.wtdFxReview && (key==="death" && id==="O00L" || key==="kill" && id==="H00P"))
    print("[WTD-TEST] EVENT",id,key,h.IsAlive(),h.PassivesDisabled(),target?IsValidEntity(target):false);
  if(!id || !book[id] || h.IsIllusion() || (key!=="death" && !live(h))) return 0;
  if(target && !IsValidEntity(target)) return 0;
  let blocked=0;
  for(let i=0;i<4;i++) {
    if(key==="block" && blocked>=amount) break;
    const fn=book[id][i][key];
    if(!fn) continue;
    const a=h.FindAbilityByName(abilityName(id,i));
    if(!a || a.GetLevel()===0 || (book[id][i].mode==="passive" && h.PassivesDisabled())) continue;
    const state=new Combat(h,a,target,amount-blocked);
    bindVisual(state);
    state.isPhysical=type===DamageTypes.PHYSICAL;
    state.isMagical=type===DamageTypes.MAGICAL;
    const result=fn(state,attacker ?? h);
    if(id==="O001" && i===1 && (key==="tick" || key==="death")) syncHealingAura(state);
    if(key==="absorb" && result===true) return 1;
    if(key!=="growth" && h.wtdTrace && book[id][i].mode==="passive") h.wtdTrace[a.GetAbilityName()]=key;
    if(key==="block" && typeof result==="number" && result>0) {
      blocked=Math.min(amount,blocked+result);
      contactVisual(state,h,"block");
    }
  }
  return blocked;
}
