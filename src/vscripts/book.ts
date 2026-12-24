import { kits as a } from "./kits/a";
import { kits as b } from "./kits/b";
import { kits as c } from "./kits/c";
import type { Kits, Skill } from "./kits/types";
import { abilityName, Actor, augment, Combat, live } from "./combat";
import { roster } from "./roster";

export const book: Kits = {...a,...b,...c};
export const byAbility: Record<string,Skill> = {};
export const byUnit: Record<string,string> = {};
for(const [id,,base] of roster) {
  byUnit["npc_dota_hero_"+base] = id;
  byUnit["npc_dota_hero_wtd_"+id.toLowerCase()] = id;
  for(let i=0;i<4;i++) byAbility[abilityName(id,i)]=book[id][i];
}

export function prepare(hero:Actor,id:string) {
  if(!live(hero) || hero.IsIllusion() || !book[id]) return;
  hero.wtdId=id;
  if(!hero.HasModifier("modifier_wtd_runtime")) {
    hero.wtdState={};
    hero.AddNewModifier(hero,undefined,"modifier_wtd_runtime",{});
  }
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
  print("[WTD] equipped",id,hero.GetUnitName(),hero.GetPlayerOwnerID());
}

export type Hook="tick"|"hit"|"hurt"|"kill"|"death"|"block";
export function fire(h:Actor,key:Hook,target?:CDOTA_BaseNPC,amount=0,type?:DamageTypes) {
  const id=h.wtdId;
  if(!id || !book[id] || h.IsIllusion() || (key!=="death" && !live(h))) return 0;
  if(target && !IsValidEntity(target)) return 0;
  let blocked=0;
  for(let i=0;i<4;i++) {
    const fn=book[id][i][key];
    if(!fn) continue;
    const a=h.FindAbilityByName(abilityName(id,i));
    if(!a || a.GetLevel()===0 || (book[id][i].mode==="passive" && h.PassivesDisabled())) continue;
    const state=new Combat(h,a,target,amount-blocked);
    state.isPhysical=type===DamageTypes.PHYSICAL;
    state.isMagical=type===DamageTypes.MAGICAL;
    const result=fn(state);
    if(h.wtdTrace && book[id][i].mode==="passive") h.wtdTrace[a.GetAbilityName()]=key;
    if(key==="block" && typeof result==="number") blocked=Math.min(amount,blocked+Math.max(0,result));
  }
  return blocked;
}
