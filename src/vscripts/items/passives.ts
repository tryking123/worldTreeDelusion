import {Actor,Combat,live} from "../combat";
import {award,balance,playerOf} from "../playerHero";
import {gear,GearBonus,GearProc,gearSets} from "./gear";
import {Active,buff,exchange,idOf,Instance,inventory,labels,locate,notify} from "./state";
import {absorbLegacy,breakLegacyInvisibility,shareLegacy,legacyAttack,legacyDeath,legacySummonDamage} from "./legacy";
import {extraProc} from "./procExtras";
import {countContractKill} from "./story";
import {growMedal} from "./medal";
import {killIncome} from "./killIncome";
import {coldStarDeath,installColdStar,refreshColdStar,starfall} from "./coldStar";
import {growth,runeBonuses,runeGrowth,runeStage,soulLimit} from "./growth";

type Stats=GearBonus & {vision?:number;hidden?:number;undying?:number;starSpeed?:number;starHeight?:number};
type Mod=CDOTA_Modifier_Lua & {values?:Stats};
const mainSlots=["主手","副手","衣甲","头盔","鞋子","饰品"];
const groupRevive=["I0H5","I0HJ","I0HO"];
const hero=(m:Mod)=>m.GetParent() as Actor;
const stat=(m:Mod):Stats=>m.values ?? {};
function chance(p?:number) {return p!==undefined && RandomFloat(0,100)<p;}
function add(total:Stats,entry:GearBonus) {
  for(const prop in entry) {
    const k=prop as keyof Omit<GearBonus,"procs">;
    const n=entry[k];
    if(typeof n!=="number") continue;
    const before=total[k] ?? 0;
    // 原图独立来源按倍率相乘，两项 30% 合计增加 69%。
    total[k]=before+n+(k==="xpPct"?before*n/100:0);
  }
}
function same(s:Stats,t:Stats) {
  for(const k in s) if(s[k as keyof Stats]!==t[k as keyof Stats]) return false;
  return true;
}

// 达标后只在装备实际生效时原位替换。交易失败或暂放背包都不会清除实例进度。
function advance(h:Actor,item:Instance,id:string,slot:number) {
  const stage=growth[id],kills=item.kills ?? 0;
  if(!stage || kills<stage[0]) return false;
  const [needed,next]=stage,extra=kills-needed,remaining=item.GetCooldownTimeRemaining();
  const souls=item.souls ?? (soulLimit[next] && !soulLimit[id]?Math.min(extra,soulLimit[next]):undefined);
  if(!exchange(h,[slot],[next],undefined,0)) return false;
  const result=h.GetItemInSlot(slot) as Instance;
  result.souls=souls;
  if(extra>0) result.kills=extra;
  if(remaining>0) result.StartCooldown(remaining);
  notify(h,labels[id]+" 已进阶为 "+labels[next]);
  return true;
}

// 维持一枚符石生效。手动启用的优先，否则取随身背包第一枚，取出后不保留临时选择。
export function carriedRune(h:Actor) {
  const b=inventory(h);
  if(b.rune && (b.rune.IsNull() || locate(h,b.rune,9)<0)) b.rune=undefined;
  if(b.rune) return b.rune;
  for(let i=6;i<9;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined,id=idOf(item);
    if(id && gear[id]?.slot==="符石") return item;
  }
  return undefined;
}

function stillWorn(h:Actor,a:Active) {
  if(a.item.IsNull()) return false;
  if(gear[a.id]?.slot==="符石") {
    if(a.item!==carriedRune(h)) return false;
    if(locate(h,a.item,9)>=6) return true;
  }
  return locate(h,a.item)>=0 && !a.item.IsMuted();
}

// 仅勋章和符石的被动可以在随身背包生效，仓库不参与。
function refresh(m:Mod,h:Actor) {
  const b=inventory(h),now=GameRules.GetGameTime(),stats:Stats={};
  const star=refreshColdStar(h);
  if(star && star.speed>0) stats.starSpeed=star.speed;
  if(star && star.height>0) stats.starHeight=star.height;
  const occupied:Record<string,boolean>={},counts:Record<string,number>={},worn:Active[]=[];
  if(b.pet && (b.pet.IsNull() || locate(h,b.pet,9)<0)) b.pet=undefined;
  const rune=carriedRune(h);
  for(let i=0;i<9;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined,id=idOf(item);
    if(!item || !id) continue;
    if(id==="I0IL") {
      if(item.medal && item.bound===playerOf(h) && !occupied[id]) {
        occupied[id]=true;
        add(stats,item.medal);
        worn.push({item,id,bonus:gear[id]});
      }
      continue;
    }
    const g=gear[id];
    if(!g || (g.slot==="宠物" && item!==b.pet) || (g.slot==="符石" && item!==rune)) continue;
    if(i>=6?g.slot!=="符石":item.IsMuted()) continue;
    const fit=b.counters.tryOn===1 && item.labOwner===playerOf(h);
    if(!fit && ((g.requireStr ?? 0)>h.GetBaseStrength() || (g.requireAgi ?? 0)>h.GetBaseAgility() ||
        (g.requireInt ?? 0)>h.GetBaseIntellect())) continue;
    if(g.slot==="双手" ? occupied["主手"] || occupied["副手"] : occupied[g.slot]) continue;
    // 新阶段可能提高基础属性要求，替换成功后重新检查同一格。
    if(growth[id] && advance(h,item,id,i)) {i--;continue;}
    if(g.slot==="双手") occupied["主手"]=occupied["副手"]=true;
    else if(mainSlots.includes(g.slot)) occupied[g.slot]=true;
    if(g.set) counts[g.set]=(counts[g.set] ?? 0)+1;
    const bonus=runeBonuses[runeStage(id,item.kills)] ?? g;
    add(stats,bonus);
    if(id==="tels") stats.vision=800;
    if(id==="clsd" && !GameRules.IsDaytime() && !h.IsMoving() && !h.IsAttacking()) stats.hidden=1;
    if(["I0GA","I0GB","I0GC","I0GD"].includes(id)) {
      const amount=h.GetHealthPercent()>=50?100:-50;
      add(stats,{baseDamagePct:amount,armorPct:amount});
    }
    worn.push({item,id,bonus});
  }
  for(const name in counts) {
    const tiers=gearSets[name];
    if(!tiers) continue;
    for(let i=counts[name];i>=1;i--) {
      const tier=tiers[i];
      if(!tier) continue;
      add(stats,tier);
      const source=worn.find(a=>gear[a.id].set===name);
      if(source) worn.push({item:source.item,id:"set_"+name,bonus:tier});
      break;
    }
  }
  b.active=worn;
  add(stats,b.permanent);
  for(const k in b.timed) {
    if(b.timed[k].end<=now) {delete b.timed[k];continue;}
    add(stats,b.timed[k].bonus);
    if(k==="undying") stats.undying=1;
  }
  b.xpPotions=b.xpPotions.filter(p=>p.end>now);
  if(h.wtdId==="E010" && h.wtdState) {
    h.wtdState.lancerW=stats.lancerW ?? 0;
    h.wtdState.lancerE=stats.lancerE ?? 0;
  }
  const all=h.GetStrength()+h.GetAgility()+h.GetIntellect(false);
  const per=(stats.allPerLevel ?? 0)*h.GetLevel();
  add(stats,{str:per,agi:per,int:per,armor:(stats.armorPerStr ?? 0)*h.GetStrength(),
    mana:(stats.manaPerInt ?? 0)*h.GetIntellect(false),hp:(stats.hpPerLevel ?? 0)*h.GetLevel()+(stats.hpPerRebirth ?? 0)*(b.counters.rebirth ?? 0),
    damage:(stats.damagePerStat ?? 0)*all+(stats.damagePerMana ?? 0)*h.GetMaxMana()+(stats.damagePerHp ?? 0)*h.GetMaxHealth()});
  // 引擎对基础护甲百分比取最低值，超过 100% 不会增加。按基础护甲折成独立加减值，
  // 同时换装时补入本次敏捷差值，避免百分比反复乘到自身或其他装备的固定护甲。
  if(stats.armorPct) {
    const agiDelta=(stats.agi ?? 0)-(b.bonuses.agi ?? 0);
    const base=h.GetPhysicalArmorBaseValue()+agiDelta*GameRules.GetGameModeEntity().GetCustomAttributeDerivedStatValue(AttributeDerivedStats.AGILITY_ARMOR);
    stats.armor=(stats.armor ?? 0)+base*stats.armorPct/100;
  }
  if(!same(stats,b.bonuses) || !same(b.bonuses,stats) || !m.values) {
    m.values=b.bonuses=stats;
    m.SendBuffRefreshToClients();
    h.CalculateStatBonus(true);
  }
}

// 同对主副武器共用一次概率判定，避免同一击重复结算。
function probability(h:Actor,a:Active,p:GearProc) {
  if(!p.pair) return p.chance ?? 100;
  let rate=0,first:Active|undefined;
  for(const worn of inventory(h).active) {
    const match=worn.bonus.procs?.find(v=>v.pair===p.pair && v.on===p.on);
    if(!match || worn.item.IsNull()) continue;
    if(!first) first=worn;
    rate+=match.chance ?? 100;
  }
  return first===a?rate:0;
}
function trigger(h:Actor,a:Active,on:GearProc["on"],target?:CDOTA_BaseNPC,amountApplied=0) {
  const list=a.bonus.procs;
  if(!list || a.item.IsNull()) return;
  const now=GameRules.GetGameTime();
  let i=0;
  for(const base of list) {
    i++;
    const p=base.heroProc && base.hero===h.wtdId?base.heroProc:base;
    if(p.on!==on || amountApplied<(p.minDamage ?? 0) || !chance(probability(h,a,p))) continue;
    const times=a.item.nextProc ?? (a.item.nextProc={});
    const index=a.id.startsWith("set_")?i+100:i;
    if((times[index] ?? 0)>now) continue;
    times[index]=now+(p.interval ?? 0);
    const c=new Combat(h,a.item),t=live(target)?target:undefined;
    if(extraProc(c,p,t)) continue;
    const center=!p.centerSelf && (on==="attack" || on==="damage") && t?t.GetAbsOrigin():c.o;
    const enemies:CDOTA_BaseNPC[]=[];
    if(p.chain && t) {
      enemies.push(t);
      while(enemies.length<p.chain) {
        const last=enemies[enemies.length-1];
        const next=c.enemies(last.GetAbsOrigin(),p.radius ?? 700).find(unit=>!enemies.includes(unit));
        if(!next) break;
        enemies.push(next);
      }
    } else if(p.line && t) {
      for(const u of c.line(c.o,c.toward(c.o,t.GetAbsOrigin(),p.line),p.radius ?? 100)) enemies.push(u);
    } else if(p.radius) {
      for(const u of c.enemies(center,p.radius)) enemies.push(u);
    } else if(t) enemies.push(t);
    if(p.restore) c.heal(h,amountApplied*p.restore/100);
    if(p.healHp) c.heal(h,h.GetMaxHealth()*p.healHp/100);
    if(p.healMana) c.heal(h,h.GetMaxMana()*p.healMana/100);
    if(p.bonusMana) buff(h,"mana_"+a.id,p.duration ?? 5,{mana:p.bonusMana});
    for(const u of enemies) {
      const amount=(p.damage ?? 0)+amountApplied*(p.dealt ?? 0)/100+((p.str ?? 0)*h.GetStrength()+(p.agi ?? 0)*h.GetAgility()+(p.int ?? 0)*h.GetIntellect(false)+
        (p.mana ?? 0)*h.GetMaxMana()+(p.hp ?? 0)*h.GetMaxHealth()+(p.currentHp ?? 0)*u.GetHealth()+(p.targetHp ?? 0)*u.GetMaxHealth()+
        (p.attack ?? 0)*c.ad+(p.gold ?? 0)*balance(h))/100;
      if(!live(u) || u.GetTeamNumber()===h.GetTeamNumber()) continue;
      if(p.disarm) c.buff(u,p.disarm,{disarm:true},"fear");
      if(p.slow) c.buff(u,p.duration ?? 3,{move:-p.slow,speed:-p.slow},"slow");
      if(p.knockback && !u.IsBoss() && !u.IsAncient()) c.move(u,c.toward(u.GetAbsOrigin(),c.o,-p.knockback));
      if(p.purge) u.Purge(true,false,false,false,false);
      if(p.stun) c.buff(u,p.stun,{stun:true},"itemStun");
      if(p.armorBreak) c.buff(u,p.duration ?? 5,{armor:-p.armorBreak},"shatter");
      if(p.poison) {
        const dmg=p.poison*(1+(inventory(h).bonuses.poisonAmp ?? 0)/100);
        c.repeat(p.duration ?? 3,1,()=>{if(live(u)) c.hit(u,dmg);});
      }
      const poison=["I02T","I02U","I02X","I09K"].includes(a.id);
      const dealt=c.hit(u,poison?amount*(1+(inventory(h).bonuses.poisonAmp ?? 0)/100):amount,p.on==="damage" && p.dealt?"pure":p.physical?"physical":"magic");
      if(p.heal) c.heal(h,dealt*p.heal/100);
      if(p.single) {starfall(h,u);break;}
    }
  }
}

const companions:Record<string,[string,number,number]>={
  I0HY:["dragon",4,.05],I0I0:["spirit",0,.25],I0I1:["spirit",5,.21],I0I2:["golem",1,.5],
  I0I3:["golem",4,.03],I0I4:["wolf",2,.5],I0I5:["dragon",0,.27],I0I6:["dragon",3,.55],
  I0I7:["golem",2,.55],I0I8:["spirit",5,.23],I0I9:["spider",1,.6],I0IA:["spirit",5,.24],
  I0IB:["treant",3,.6],I0IC:["spirit",0,.3],I0ID:["snake",1,.65],I0IE:["spirit",4,.04],
  I0IF:["spirit",2,.65],I0IG:["spirit",3,.65],I0IH:["golem",2,.7],I0II:["spider",5,.25],
  I0IJ:["wolf",1,.7],I0IK:["dragon",0,.35],I0AG:["dragon",0,.8],I0B5:["dragon",0,.8],
  I0EO:["spirit",0,.8],I0FM:["dragon",0,.8],I0FX:["dragon",0,.8]
};
function clearInactiveCompanions(h:Actor) {
  const b=inventory(h);
  const all=b.guards ?? (b.guards=[]);
  for(let i=all.length-1;i>=0;i--) {
    const q=all[i];
    if(!live(h) || !b.active.some(v=>v.item===q.item)) {
      if(q.unit===b.familiar) b.familiar=undefined;
      if(live(q.unit)) UTIL_Remove(q.unit);
      all.splice(i,1);
    }
  }
  return all;
}

/** 存取成功后立即重算，避免下个定时刷新前仍能触发护盾或复活。不会额外触发宠物攻击。 */
export function refreshCarried(h:Actor) {
  if(!live(h)) return;
  const m=h.FindModifierByName("modifier_wtd_inventory") as Mod|undefined;
  if(!m || m.IsNull()) return;
  refresh(m,h);
  clearInactiveCompanions(h);
}

function companion(h:Actor) {
  const b=inventory(h),all=clearInactiveCompanions(h);
  b.familiar=undefined;
  if(!live(h)) return;
  for(const a of b.active) {
    if(!companions[a.id]) continue;
    let q=all.find(v=>v.item===a.item);
    if(!q) {
      q={item:a.item,revive:0};
      all.push(q);
    }
    follow(h,a,q,all.indexOf(q));
    if(a.item===b.pet) b.familiar=q.unit;
  }
}

function follow(h:Actor,a:Active,q:{unit?:CDOTA_BaseNPC;revive:number},offset:number) {
  const b=inventory(h);
  const [model,attr,scale]=companions[a.id];
  const str=h.GetStrength(),agi=h.GetAgility(),int=h.GetIntellect(false);
  const ad=Math.max(1,Math.floor([str+agi+int,str,agi,int,h.GetMaxHealth(),h.GetMaxMana()][attr]*scale));
  const c=new Combat(h,a.item);
  if(!live(q.unit)) {
    if(q.revive>c.now) return;
    q.unit=c.summon(c.toward(c.o,c.o,120,offset*60),3600,ad,Math.max(300,h.GetMaxHealth()*.4),model);
  }
  const u=q.unit;
  u.SetBaseDamageMin(ad);u.SetBaseDamageMax(ad);
  q.revive=c.now+6;
  if(a.item===b.pet && (b.counters.petShot ?? 0)<=c.now) {
    const target=c.enemies(u.GetAbsOrigin(),666)[0];
    if(live(target)) {
      b.counters.petShot=c.now+6;
      c.fx(target.GetAbsOrigin(),95,"storm");
      // J43749–43778 以主英雄属性算伤害，击杀者仍为宠物。
      c.hit(target,target.GetHealth()*.1,"pure",u);
      c.hit(target,ad*(playerOf(target)>=0?7:15),"magic",u);
    }
  }
  if(c.dist(u.GetAbsOrigin(),c.o)>1300) FindClearSpaceForUnit(u,c.o,true);
  else if(!u.IsAttacking() && c.dist(u.GetAbsOrigin(),c.o)>480) u.MoveToPositionAggressive(c.o);
}

function pulse(h:Actor) {
  const b=inventory(h),s=b.bonuses;
  companion(h);
  if(!live(h)) return;
  for(const a of b.active) {
    if(a.id==="gemt") {
      const enemies=FindUnitsInRadius(h.GetTeamNumber(),h.GetAbsOrigin(),undefined,1100,UnitTargetTeam.ENEMY,
        UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.MAGIC_IMMUNE_ENEMIES,FindOrder.ANY,false);
      for(const t of enemies) t.AddNewModifier(h,a.item,"modifier_truesight",{duration:0.7});
    }
    if(a.id==="schl") {
      for(const friend of FindUnitsInRadius(h.GetTeamNumber(),h.GetAbsOrigin(),undefined,500,UnitTargetTeam.FRIENDLY,
        UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.NONE,FindOrder.ANY,false)) {
        if(!friend.IsAncient()) friend.Heal(friend.GetMaxHealth()*.02*(b.counters.auraDelta ?? .4),a.item);
      }
    }
    const book=a.id==="I0HB" && h.GetLevel()>=30?"I003":(a.id==="I0HI" || a.id==="I0HS") && h.GetLevel()>=60?"I000":undefined;
    if(book && !b.counters[book] && exchange(h,[],[book],a.item.labOwner)) b.counters[book]=1;
  }
  if(s.enemyAuraArmor && b.active.length>0) {
    const c=new Combat(h,b.active[0].item);
    for(const t of c.enemies(c.o,900)) c.buff(t,.65,{armor:s.enemyAuraArmor},"corrosionAura");
  }
  if(s.auraArmor || s.auraDamage || s.auraSpeed || s.auraRegen || s.auraDamagePct || s.auraAttackSpeed || s.auraManaRegen || s.auraLifesteal) {
    for(const t of FindUnitsInRadius(h.GetTeamNumber(),h.GetAbsOrigin(),undefined,900,UnitTargetTeam.FRIENDLY,UnitTargetType.HERO,
      UnitTargetFlags.NONE,FindOrder.ANY,false)) if(t.IsRealHero() && !t.IsIllusion()) {
      let pct=s.auraDamagePct ?? 0,leech=s.auraLifesteal ?? 0;
      for(const a of b.active) {
        if(a.id==="afac" && !t.IsRangedAttacker()) pct-=a.bonus.auraDamagePct ?? 0;
        if((a.id==="sbch" || a.id==="I03H") && t.IsRangedAttacker()) leech-=a.bonus.auraLifesteal ?? 0;
      }
      buff(t as Actor,"aura"+h.entindex(),0.65,{armor:s.auraArmor,damage:s.auraDamage,speedPct:s.auraSpeed,regen:s.auraRegen,
        baseDamagePct:pct,attackSpeed:s.auraAttackSpeed,manaRegen:s.auraManaRegen,lifesteal:leech});
    }
  }
}

function attack(h:Actor,e:ModifierAttackEvent) {
  const t=e.target,b=inventory(h);
  if(!live(t) || t.GetTeamNumber()===h.GetTeamNumber()) return;
  breakLegacyInvisibility(h);
  if(t.IsBuilding()) {
    if(b.counters.I0DG===1) ApplyDamage({victim:t,attacker:h,damage_type:DamageTypes.PHYSICAL,damage:200});
    return;
  }
  for(const a of b.active) {
    if(!live(t)) break;
    if(!stillWorn(h,a)) continue;
    const c=new Combat(h,a.item,t),s=a.bonus,id=a.id;
    if(legacyAttack(id,c,b)) continue;
    if(s.armorBreak) c.buff(t,5,{armor:-s.armorBreak},"pierce");
    if(s.bash && chance(s.bash)) {c.buff(t,s.bashTime ?? 0.1,{stun:true},"bash");c.hit(t,s.bashDamage ?? 0,"physical");}
    if(s.slow) c.buff(t,3,{move:-s.slow,speed:-s.slow},"chill");
    if(s.execute && chance(s.execute) && t.IsCreep() && !t.IsAncient() && !t.IsBoss()) t.Kill(a.item,h);
    if(s.cleave || s.arrows) {
      let left=(s.arrows ?? 1)-1;
      for(const secondary of c.enemies(t.GetAbsOrigin(),s.arrows?600:320)) if(secondary!==t) {
        if(left>0) {c.hit(secondary,c.ad,"physical");left--;}
        else if(s.cleave) c.hit(secondary,c.ad*s.cleave/100,"physical");
      }
    }
    if(id==="I0EB" && chance(30)) c.hit(t,(b.counters.wood ?? 0)*8,"physical");
    if(id==="I03E" && chance(20)) {
      const stacks=(b.timed.shadow?.bonus.str ?? 0)+30;
      buff(h,"shadow",12,{str:stacks>=300?0:stacks});
      if(stacks>=300) c.aoe(c.o,400,h.GetStrength()*5);
    }
    if(t.IsRealHero() && !t.IsIllusion()) {
      const v=t as Actor;
      if(id==="I0F2" || id==="I0F6" || id==="I0HN" || (id==="I0H5" && chance(20))) {
        const tag="siphon"+id+h.entindex(),duration=id==="I0F2"?60:id==="I0H5"?8:10;
        const stack=id==="I0F2"?Math.min(10,Math.floor((b.timed[tag]?.bonus.agi ?? 0)/Math.max(1,v.GetBaseAgility()*.05))+1):1;
        const str=id==="I0F2"?0:v.GetBaseStrength()*(id==="I0H5"?.08:.01),agi=id==="I0H5"?0:v.GetBaseAgility()*(id==="I0F2"?stack*.05:.01);
        const int=duration===10?v.GetBaseIntellect()*.01:0;
        buff(h,tag,duration,{str,agi,int,attackSpeed:id==="I0H5"?50:0});
        buff(v,tag,duration,{str:-str,agi:-agi,int:-int});
      }
      if(id==="I0FB" && chance(10)) buff(h,id,10,{agi:v.GetAgility()*.2});
    }
    trigger(h,a,"attack",t,e.damage);
  }
}

// 玩家归属只用于勋章及原脚本查主英雄的符石。武器奖励、熟练度和灵魂仍要求英雄亲杀。
function ownedKill(h:Actor,attacker:CDOTA_BaseNPC|undefined) {
  if(!attacker || !IsValidEntity(attacker) || attacker.IsNull() || attacker.GetTeamNumber()!==h.GetTeamNumber()) return false;
  const pid=playerOf(h);
  return pid>=0 && PlayerResource.GetSelectedHeroEntity(pid)===h &&
    (attacker.GetOwnerEntity()===h || playerOf(attacker)===pid);
}

function killed(h:Actor,direct:boolean) {
  const b=inventory(h),n=b.counters;
  growMedal(h);
  for(const a of b.active) {
    const {item,id}=a;
    if(!direct && gear[id]?.slot!=="符石") continue;
    if(!stillWorn(h,a) || (gear[id]?.slot==="宠物" && b.pet!==item)) continue;
    for(const [kind,odds,amount] of killIncome[id] ?? []) {
      if(odds>1 && RandomInt(1,odds)!==1) continue;
      if(kind==="gold") award(h,amount,ModifyGoldReason.ABILITY_GOLD);
      else n[kind]=(n[kind] ?? 0)+amount;
      const key="income_"+kind+"_"+id;
      n[key]=(n[key] ?? 0)+amount;
    }
    const stage=runeStage(id,item.kills),s=runeBonuses[stage] ?? a.bonus;
    if(chance(s.killAll)) {
      h.ModifyStrength(1);h.ModifyAgility(1);h.ModifyIntellect(1);
    }
    if(!direct) continue;
    if(stage===1 || stage===2) {
      item.kills=(item.kills ?? 0)+1;
      if(item.kills===runeGrowth[id][stage-1])
        notify(h,labels[id]+(stage===1?" 已升至二阶":" 已升至三阶，闪烁和经验加成已转为终阶被动"));
    } else if(growth[id]!==undefined || s.killAllEvery!==undefined) {
      item.kills=(item.kills ?? 0)+1;
    }
    if(soulLimit[id]!==undefined) item.souls=Math.min(soulLimit[id],(item.souls ?? 0)+1);
    if(s.killHeal && chance(s.killHealChance ?? 100)) h.Heal(h.GetMaxHealth()*s.killHeal/100,item);
    if(chance(s.killStr)) h.ModifyStrength(1);
    if(chance(s.killAgi)) h.ModifyAgility(1);
    // J50633–50639 的累计击杀记在英雄上，和武器换阶时重置的熟练度分开。
    if(s.killAllEvery) {
      n.soulKills=((n.soulKills ?? 0)+1)%s.killAllEvery;
      if(n.soulKills===0) {h.ModifyStrength(1);h.ModifyAgility(1);h.ModifyIntellect(1);}
    }
    if(chance(s.killRandom)) {
      const i=RandomInt(1,3);
      if(i===1) h.ModifyStrength(1);else if(i===2) h.ModifyAgility(1);else h.ModifyIntellect(1);
    }
  }
}

function death(h:Actor,m:Mod) {
  const b=inventory(h);
  coldStarDeath(h);
  if(m.values && (m.values.starSpeed!==undefined || m.values.starHeight!==undefined)) {
    delete m.values.starSpeed;
    delete m.values.starHeight;
    m.SendBuffRefreshToClients();
  }
  for(const q of b.guards ?? []) if(live(q.unit)) UTIL_Remove(q.unit);
  b.guards=[];b.familiar=undefined;
  b.timed={};
  let delay=Math.max(1,h.GetTimeUntilRespawn()-(b.bonuses.respawnReduction ?? 0)-(b.counters.I0DI===1?3:0));
  let revive=false;
  for(const a of b.active) {
    if(a.item.IsNull()) continue;
    if(!revive && a.id==="ankh") {
      h.RemoveItem(a.item);
      delay=7;revive=true;b.counters.ankh=1;
    } else if(groupRevive.includes(a.id) && !revive && (b.counters.reviveAt ?? 0)<=GameRules.GetGameTime()) {
      b.counters.reviveAt=GameRules.GetGameTime()+150;delay=4;revive=true;
    }
  }
  // 十字章和重生符石只覆盖本次阵亡。普通减时效果仍使用全队剧情复活点。
  if(revive) b.reviveHere=h.GetAbsOrigin();
  else delete b.reviveHere;
  if(revive || b.bonuses.respawnReduction || b.counters.I0DI) h.SetTimeUntilRespawn(delay);
}

function damage(h:Actor,e:ModifierInstanceEvent) {
  if(e.damage<=0 || (e.damage_flags & (DamageFlag.REFLECTION|DamageFlag.HPLOSS))!==0) return;
  const b=inventory(h);
  if(e.unit===h) {
    shareLegacy(h,e.damage,e.damage_flags);
    if(!live(e.attacker) || !live(h) || e.attacker===h) return;
    if(b.bonuses.reflect && !e.inflictor)
      ApplyDamage({attacker:h,victim:e.attacker,damage:e.damage*b.bonuses.reflect/100,damage_type:DamageTypes.PHYSICAL,damage_flags:DamageFlag.REFLECTION});
    if(b.counters.inHurt===1) return;
    b.counters.inHurt=1;
    for(const a of b.active) {
      if(a.item.IsNull()) continue;
      if(a.id==="I03D" && chance(7)) buff(h,"frostArmor",6,{armor:15});
      trigger(h,a,"hurt",e.attacker,e.damage);
    }
    delete b.counters.inHurt;
  } else if(e.attacker===h && live(h) && !e.unit.IsBuilding() && e.unit.GetTeamNumber()!==h.GetTeamNumber()) {
    // 水寨箭塔是脚本怪，J31150–61 实际在每次有效伤害后追加 400。反射标记防止重复触发。
    if(b.counters.I0DG===1 && e.damage>=1 && e.unit.GetUnitName()==="npc_wtd_east_foe_htower" && live(e.unit))
      ApplyDamage({victim:e.unit,attacker:h,damage_type:DamageTypes.PURE,damage:400,damage_flags:DamageFlag.REFLECTION});
    const pct=e.inflictor?b.bonuses.spellLifesteal:b.bonuses.lifesteal;
    if(pct) h.Heal(e.damage*pct/100,undefined);
    if(!e.inflictor?.IsItem() && b.counters.inDamage!==1) {
      b.counters.inDamage=1;
      for(const a of b.active) trigger(h,a,"damage",e.unit,e.damage);
      delete b.counters.inDamage;
    }
    if(b.timed.frozen && live(e.unit)) e.unit.AddNewModifier(h,undefined,"modifier_stunned",{duration:.1});
  }
}

export function installBonuses() {
  installColdStar();
  const mode=GameRules.GetGameModeEntity();
  mode.SetModifyGoldFilter(function(e) {
    // 击杀和分摊由东卷统一发放。装备固定收益、任务、补给、交易及扣款照常结算。
    const reason=e.reason_const;
    const nativeKill=reason>=ModifyGoldReason.HERO_KILL && reason<=ModifyGoldReason.ROSHAN_KILL;
    return e.gold<=0 || (!nativeKill && reason!==ModifyGoldReason.SHARED_GOLD);
  },mode);
}

export const inventoryModifier={
  IsHidden(){return true;},IsPurgable(){return false;},RemoveOnDeath(){return false;},AllowIllusionDuplicate(){return false;},
  OnCreated(this:Mod) {
    if(!IsServer()) return;
    this.SetHasCustomTransmitterData(true);
    this.StartIntervalThink(.1);
  },
  AddCustomTransmitterData(this:Mod){return stat(this);},
  HandleCustomTransmitterData(this:Mod,s:Stats){this.values=s;},
  OnIntervalThink(this:Mod) {
    const h=hero(this);
    if(!live(h)) return;
    const b=inventory(h),now=GameRules.GetGameTime();
    if(b.counters.ankh===1) {h.SetHealth(Math.min(500,h.GetMaxHealth()));delete b.counters.ankh;}
    refresh(this,h);
    if((b.counters.pulse ?? 0)<=now) {
      b.counters.auraDelta=Math.min(.55,now-(b.counters.lastPulse ?? (now-.4)));
      b.counters.lastPulse=now;b.counters.pulse=now+.4;pulse(h);
    }
    for(const a of b.active) trigger(h,a,"tick");
  },
  DeclareFunctions(){
    return [ModifierFunction.STATS_STRENGTH_BONUS,ModifierFunction.STATS_AGILITY_BONUS,ModifierFunction.STATS_INTELLECT_BONUS,
      ModifierFunction.PREATTACK_BONUS_DAMAGE,ModifierFunction.PHYSICAL_ARMOR_BONUS,
      ModifierFunction.ATTACKSPEED_BONUS_CONSTANT,ModifierFunction.MOVESPEED_BONUS_CONSTANT,ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,
      ModifierFunction.MOVESPEED_ABSOLUTE,ModifierFunction.MOVESPEED_MAX_OVERRIDE,ModifierFunction.IGNORE_MOVESPEED_LIMIT,ModifierFunction.VISUAL_Z_DELTA,
      ModifierFunction.HEALTH_BONUS,ModifierFunction.MANA_BONUS,ModifierFunction.HEALTH_REGEN_CONSTANT,ModifierFunction.MANA_REGEN_CONSTANT,
      ModifierFunction.MANA_REGEN_TOTAL_PERCENTAGE,ModifierFunction.HEALTH_REGEN_PERCENTAGE,ModifierFunction.EXTRA_HEALTH_PERCENTAGE,
      ModifierFunction.EXTRA_MANA_PERCENTAGE,ModifierFunction.EVASION_CONSTANT,ModifierFunction.MAGICAL_RESISTANCE_BONUS,
      ModifierFunction.SPELL_AMPLIFY_PERCENTAGE,ModifierFunction.ATTACK_RANGE_BONUS,ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE,
      ModifierFunction.TOTALDAMAGEOUTGOING_PERCENTAGE,ModifierFunction.INCOMING_DAMAGE_PERCENTAGE,ModifierFunction.HEAL_AMPLIFY_PERCENTAGE_SOURCE,
      ModifierFunction.PREATTACK_CRITICALSTRIKE,ModifierFunction.PHYSICAL_CONSTANT_BLOCK,ModifierFunction.TOTAL_CONSTANT_BLOCK,
      ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ATTACK_LANDED,
      ModifierFunction.ON_DEATH,ModifierFunction.ON_TAKEDAMAGE,ModifierFunction.ON_ABILITY_EXECUTED,
      ModifierFunction.MIN_HEALTH,ModifierFunction.ABSORB_SPELL,ModifierFunction.BONUS_NIGHT_VISION,ModifierFunction.INVISIBILITY_LEVEL];
  },
  GetModifierBonusStats_Strength(this:Mod){return stat(this).str ?? 0;},
  GetModifierBonusStats_Agility(this:Mod){return stat(this).agi ?? 0;},
  GetModifierBonusStats_Intellect(this:Mod){return stat(this).int ?? 0;},
  GetModifierPreAttack_BonusDamage(this:Mod){return stat(this).damage ?? 0;},
  GetModifierPhysicalArmorBonus(this:Mod){return stat(this).armor ?? 0;},
  GetModifierAttackSpeedBonus_Constant(this:Mod){return stat(this).attackSpeed ?? 0;},
  GetModifierMoveSpeedBonus_Constant(this:Mod){return stat(this).speed ?? 0;},
  GetModifierMoveSpeedBonus_Percentage(this:Mod){return stat(this).speedPct ?? 0;},
  GetModifierMoveSpeed_Absolute(this:Mod){return stat(this).starSpeed;},
  GetModifierMoveSpeed_MaxOverride(this:Mod){return stat(this).starSpeed;},
  // 解除英雄的原生移速上限。只有主动设置推进速度时才使用固定值，平时仍受加速和减速影响。
  GetModifierIgnoreMovespeedLimit(){return 1;},
  GetVisualZDelta(this:Mod){return stat(this).starHeight ?? 0;},
  GetModifierHealthBonus(this:Mod){return stat(this).hp ?? 0;},
  GetModifierManaBonus(this:Mod){return stat(this).mana ?? 0;},
  GetModifierConstantHealthRegen(this:Mod){return stat(this).regen ?? 0;},
  GetModifierConstantManaRegen(this:Mod){return stat(this).manaRegen ?? 0;},
  GetModifierTotalPercentageManaRegen(this:Mod){return stat(this).manaRegenPct ?? 0;},
  GetModifierHealthRegenPercentage(this:Mod){return stat(this).regenPct ?? 0;},
  GetModifierExtraHealthPercentage(this:Mod){return stat(this).hpPct ?? 0;},
  GetModifierExtraManaPercentage(this:Mod){return stat(this).manaPct ?? 0;},
  GetModifierEvasion_Constant(this:Mod){return stat(this).evasion ?? 0;},
  GetModifierMagicalResistanceBonus(this:Mod){return stat(this).resist ?? 0;},
  GetModifierSpellAmplify_Percentage(this:Mod){return stat(this).spellAmp ?? 0;},
  GetModifierAttackRangeBonus(this:Mod){return stat(this).range ?? 0;},
  GetModifierBaseDamageOutgoing_Percentage(this:Mod){return stat(this).baseDamagePct ?? 0;},
  GetModifierTotalDamageOutgoing_Percentage(this:Mod,e:ModifierAttackEvent){
    const s=stat(this);
    return (s.outgoing ?? 0)+(s.bossDamage && e.target && (e.target.IsBoss() || e.target.IsAncient())?s.bossDamage:0);
  },
  GetModifierIncomingDamage_Percentage(this:Mod,e:ModifierAttackEvent){
    const s=stat(this);
    return -(s.reduction ?? 0)-(s.rangedReduction && e.attacker?.IsRangedAttacker() && !e.inflictor?s.rangedReduction:0);
  },
  GetModifierHealAmplify_PercentageSource(this:Mod){return stat(this).healAmp ?? 0;},
  GetBonusNightVision(this:Mod){return stat(this).vision ?? 0;},
  GetMinHealth(this:Mod){return stat(this).undying ?? 0;},
  GetModifierInvisibilityLevel(this:Mod){return stat(this).hidden ?? 0;},
  CheckState(this:Mod){
    const s=stat(this);
    return {[ModifierState.INVISIBLE]:s.hidden?true:undefined,
      [ModifierState.FLYING_FOR_PATHING_PURPOSES_ONLY]:s.starHeight!==undefined?true:undefined};
  },
  GetModifierPreAttack_CriticalStrike(this:Mod){
    if(!IsServer()) return;
    let pct=0;
    for(const a of inventory(hero(this)).active) {
      if(chance(a.bonus.crit)) pct=Math.max(pct,a.bonus.critDamage ?? 200);
      if(a.id==="I0F1" && chance(15)) pct=Math.max(pct,350);
    }
    return pct>0?pct:undefined;
  },
  GetModifierPhysical_ConstantBlock(this:Mod,e:ModifierAttackEvent){
    if(!IsServer() || e.inflictor) return 0;
    let out=0;
    for(const a of inventory(hero(this)).active) if(a.bonus.block && chance(a.bonus.blockChance ?? 100)) out+=a.bonus.block;
    return out;
  },
  GetModifierTotal_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.damage<=0 || (e.damage_flags & DamageFlag.HPLOSS)!==0) return 0;
    const h=hero(this),b=inventory(h);
    for(const a of b.active) {
      if(!a.bonus.lethalGuard || a.item.IsNull()) continue;
      if(a.id==="I0FZ" && chance(100/7)) return e.damage;
      const now=GameRules.GetGameTime();
      if(e.damage<h.GetHealth() || (b.counters.guard ?? 0)>now) continue;
      b.counters.guard=now+35;
      new Combat(h,a.item).buff(h,a.bonus.lethalGuard,{invulnerable:true},"itemGuard");
      return e.damage;
    }
    return 0;
  },
  GetAbsorbSpell(this:Mod,e:ModifierAbilityEvent) {
    const h=hero(this);
    if(!IsServer() || !e.ability || e.ability.GetCaster()?.GetTeamNumber()===h.GetTeamNumber()) return 0;
    if(absorbLegacy(h)) return 1;
    for(const a of inventory(h).active) if(a.id==="spsh" && !a.item.IsNull() && a.item.IsCooldownReady()) {
      a.item.StartCooldown(40);return 1;
    }
    return 0;
  },
  OnAttackStart(this:Mod,e:ModifierAttackEvent){
    if(!IsServer() || e.attacker!==hero(this) || !live(e.target) || e.target.IsBuilding() || e.target.GetTeamNumber()===e.attacker.GetTeamNumber()) return;
    const h=hero(this);
    // J51808、53134 七彩光神戒和行云流水分别判定，同一目标只挂一次无视防御。
    for(const a of inventory(h).active) {
      if(!a.bonus.ignoreArmor || !stillWorn(h,a) || !chance(a.bonus.ignoreArmor)) continue;
      new Combat(h,a.item,e.target).pierce();
      break;
    }
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent){if(IsServer() && e.attacker===hero(this)) attack(hero(this),e);},
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent){
    if(!IsServer()) return;
    const h=hero(this);
    legacySummonDamage(h,e);
    if(e.attacker===h || e.unit===h) damage(h,e);
  },
  OnDeath(this:Mod,e:ModifierInstanceEvent){
    if(!IsServer()) return;
    const h=hero(this);
    if(inventory(h).counters.sparring===1) return;
    countContractKill(h,e.unit,e.attacker);
    if(e.attacker===h && e.unit!==h && e.unit.GetTeamNumber()!==h.GetTeamNumber()) legacyDeath(h,e.unit,e.inflictor);
    if(e.unit===h) death(h,this);
    else if(!e.unit.IsIllusion() && h.GetTeamNumber()!==e.unit.GetTeamNumber() &&
        (e.attacker===h || ownedKill(h,e.attacker))) killed(h,e.attacker===h);
  },
  OnAbilityExecuted(this:Mod,e:ModifierAbilityEvent){
    if(!IsServer() || e.unit!==hero(this) || !e.ability) return;
    const h=hero(this);
    if(!["item_wtd_pinv","item_wtd_pgin"].includes(e.ability.GetAbilityName())) breakLegacyInvisibility(h);
    if(!e.ability.IsItem()) for(const a of inventory(h).active) trigger(h,a,"spell",e.target);
  }
};
