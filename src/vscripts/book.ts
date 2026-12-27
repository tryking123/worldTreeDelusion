import {playerOf} from "./playerHero";
import { kits as a } from "./kits/a";
import { kits as b } from "./kits/b";
import { kits as c } from "./kits/c";
import type { Kits, Skill } from "./kits/types";
import { abilityName, Actor, augment, Combat, live } from "./combat";
import { applyAppearance } from "./skin";
import { prepareAppearance } from "./heroAppearance";
import { bindVisual,contactVisual } from "./skillVisuals";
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

export function prepare(hero:Actor,id:string) {
  if(!live(hero) || hero.IsIllusion() || !book[id]) return;
  hero.wtdId=id;
  if(!hero.wtdSpawn) hero.wtdSpawn=hero.GetAbsOrigin();
  if(!hero.HasModifier("modifier_wtd_runtime")) {
    prepareAppearance(hero,id);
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
    if(ab.GetLevel()<1) ab.SetLevel(1);
    const stats=book[id][i].stats;
    if(stats) {
      augment(hero,hero,ab,-1,stats,"passive");
      if(hero.wtdTrace && hero.FindAllModifiersByName("modifier_wtd_effect").some(m=>m.GetAbility()===ab))
        hero.wtdTrace[name]="stats";
    }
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
  for(const s of book[id]) {
    const fn=s.afterCast;
    if(fn) fn(c,slot);
  }
}
export type Hook="growth"|"damage"|"summonHit"|"attackStart"|"nearbyAttack"|"absorb"|"tick"|"hit"|"hurt"|"kill"|"death"|"block";
export function fire(h:Actor,key:Hook,target?:CDOTA_BaseNPC,amount=0,type?:DamageTypes,attacker?:CDOTA_BaseNPC) {
  const id=h.wtdId;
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
    if(key==="absorb" && result===true) return 1;
    if(key!=="growth" && h.wtdTrace && book[id][i].mode==="passive") h.wtdTrace[a.GetAbilityName()]=key;
    if(key==="block" && typeof result==="number" && result>0) {
      blocked=Math.min(amount,blocked+result);
      contactVisual(state,h,"block");
    }
  }
  return blocked;
}
