import type {Actor} from "../combat";
import type {GearBonus} from "../items/gear";
import {idOf,Instance,inventory,Inventory} from "../items/state";
import {balance,playerOf} from "../playerHero";
import {city} from "./city";
import {nianSnapshot} from "./nian";
import {passageProgress} from "./passage";
import {questSnapshot} from "./quests";
import {riverState} from "./river";
import {shopRequirement} from "./shop";
import {stratagemSnapshot} from "./stratagems";
import {brokenRocks} from "./alchemy";
import {titleSnapshot} from "./titles";
import {zhaoCompleted} from "./zhaoChallenge";

type Survivor=Actor & {heart?:number;relic?:string};
type Held=Instance & {storageEnd?:number};
const round=(n:number)=>Math.round(n*100)/100;

// 存档只带持久的数值。装备合计、临时增益、实体引用和本局时钟均不进入属性来源。
function bonuses(source:GearBonus) {
  const saved:Record<string,number>={};
  for(const key in source) {
    const value=source[key as keyof GearBonus];
    if(typeof value==="number") saved[key]=value;
  }
  return saved;
}

function select(source:Record<string,number>,keys:string[]) {
  const saved:Record<string,number>={};
  for(const key of keys) if(source[key]!==undefined) saved[key]=source[key];
  return saved;
}

function itemData(it:Held,id:string,bag:Inventory,now:number) {
  const cooldown=round(Math.max(0,it.GetCooldownTimeRemaining(),(it.storageEnd ?? 0)-now));
  return {
    id,charges:it.GetCurrentCharges(),cooldown:cooldown>0?cooldown:undefined,
    bound:it.bound!==undefined?true:undefined,test:it.labOwner!==undefined?true:undefined,
    pet:bag.pet===it?true:undefined,rune:bag.rune===it?true:undefined,
    medal:it.medal?bonuses(it.medal):undefined,ranks:it.ranks,kills:it.kills,souls:it.souls,
    seal:it.seal,originTier:it.originTier,dropAmount:it.dropAmount
  };
}

// 按原格位记录同名实物。宠物和手动指定的符石均标记在对应格，避免复制一件物品。
function carried(h:Actor,b:Inventory,pid:PlayerID,now:number) {
  const items:Record<string,ReturnType<typeof itemData>>={};
  for(let i=0;i<45;i++) {
    const it=i<9?h.GetItemInSlot(i) as Held|undefined:b.storage?.[i];
    if(!it || !IsValidEntity(it) || it.IsNull()) continue;
    if((it.bound!==undefined && it.bound!==pid) || (it.labOwner!==undefined && it.labOwner!==pid)) continue;
    const id=idOf(it);
    if(id) items["slot"+i]=itemData(it,id,b,now);
  }
  return items;
}

// 玩家可交换技能位置。书本解锁按原档位，当前施法栏按引擎的实际槽位。
function learned(h:Actor) {
  const skills:Record<string,{name:string;level:number;autoCast:boolean;cooldown:number}>={};
  for(const slot of [0,1,2,5]) {
    const a=h.GetAbilityByIndex(slot);
    if(a && !a.IsNull()) skills["slot"+slot]={
      name:a.GetAbilityName(),level:a.GetLevel(),autoCast:a.GetAutoCastState(),
      cooldown:round(Math.max(0,a.GetCooldownTimeRemaining()))
    };
  }
  return skills;
}

function attributes(h:Actor) {
  // 与属性面板一致，扣掉装备等附加的主属性攻击、敏捷护甲。原始负敏捷保留供重建。
  const str=h.GetBaseStrength(),agi=h.GetBaseAgility(),int=h.GetBaseIntellect(),primary=h.GetPrimaryAttribute();
  const basePrimary=primary===Attributes.STRENGTH?str:primary===Attributes.AGILITY?Math.max(0,agi):int;
  const bonusPrimary=h.GetPrimaryStatValue()-basePrimary;
  const perAgi=GameRules.GetGameModeEntity().GetCustomAttributeDerivedStatValue(AttributeDerivedStats.AGILITY_ARMOR);
  return {
    id:h.wtdId!,level:h.GetLevel(),xp:h.GetCurrentXP(),alive:h.IsAlive(),
    hp:h.GetHealth(),maxHp:h.GetMaxHealth(),mp:round(h.GetMana()),maxMp:round(h.GetMaxMana()),
    baseStr:round(str),baseAgi:round(agi),baseInt:round(int),
    baseAttackMin:Math.round(h.GetBaseDamageMin()-bonusPrimary),
    baseAttackMax:Math.round(h.GetBaseDamageMax()-bonusPrimary),
    baseArmor:round(h.GetPhysicalArmorBaseValue()-(h.GetAgility()-Math.max(0,agi))*perAgi),
    baseSpeed:round(h.GetBaseMoveSpeed())
  };
}

/** 东卷结算时即时复制玩家数据。只产生字符串键和值对象，不持有对局中的可变表。 */
export function eastSnapshot(h:Survivor) {
  const pid=playerOf(h),b=inventory(h),n=b.counters,perm=h.wtdPerm ?? {},now=GameRules.GetGameTime();
  const counters=select(n,[
    "startingGear","medalGift","vip","pack","gift","deliveries","eastRebirth","eastLevel","titleEarned","mutant","attackFruit",
    "starGold","starClaimed","starOwed","I000","I003","soulKills","centuryXp","wins","champions",
    "championArmor","emptyCity","A0U4","A0VC","A0K6"
  ]);
  for(const key in n) if(key.startsWith("income_") || key.startsWith("doneI")) counters[key]=n[key];
  const lessons:Record<string,boolean>={};
  for(let i=0;i<4;i++) lessons["qwer"[i]]=h.wtdLessons?.[i]===true;
  const shops:Record<string,boolean>={};
  for(const gate of ["R00C","R008","R009","R00A","R00B"]) shops[gate]=shopRequirement(gate)===undefined;
  return {
    hero:attributes(h),resources:{gold:balance(h),wood:n.wood ?? 0,seed:n.seed ?? 0,titlePoints:n.titlePoints ?? 0},
    growth:{
      rebirth:perm.rebirth ?? 0,job:perm.job===1,task:n.task ?? 0,relic:h.relic,heart:h.heart===1,
      learned:lessons,perks:select(perm,["revival","spearAwakened","stormKills","trophies","avatarRegen"]),
      stacks:select(h.wtdState ?? {},["souls","revival","kills","devotion","trophies","food"])
    },
    permanent:bonuses(b.permanent),counters,deaths:PlayerResource.GetDeaths(pid),bonded:!!n.partner,
    skills:learned(h),items:carried(h,b,pid,now),titles:titleSnapshot(h),
    quests:questSnapshot(pid),nian:nianSnapshot(pid),
    campaign:{passage:passageProgress(),river:riverState(),fortLevel:city.level,shops,
      stratagems:{...stratagemSnapshot(),rocks:brokenRocks(),zhao:zhaoCompleted(),rescue:city.rescue,rescued:city.rescued}}
  };
}
