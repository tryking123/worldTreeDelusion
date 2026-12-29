import {ascend,challengeHeart} from "../ascension";
import {storyDifficulty} from "../east/monsters";
import {experienceChapter} from "../east/river";
import {chapterXpLimit,orbXpLimit} from "../experience";
import {healingWave} from "./procExtras";
import {Actor,Combat,live} from "../combat";
import {learnSkill} from "../book";
import {award,balance,playerOf,spend} from "../playerHero";
import {actions,arrivalSpread,destinations,fiveGatesFerry,gates,inspectWeapons,lessons,potions,scrolls,titles} from "./actions";
import {addBaseStats,eatFruit,isFruit} from "./fruit";
import {gear,GearBonus} from "./gear";
import {growth,runeStage} from "./growth";
import {claimMedalGift,medalGiftMessage,medalStatus,upgradeMedal} from "./medal";
import {carriedRune} from "./passives";
import {vipLevels,vipRewards} from "./starting";
import {starfall} from "./coldStar";
import {breakLegacyInvisibility,legacy,legacySource,useLegacy} from "./legacy";
import {processItem,workshop} from "./workshop";
import {enableTitle,storyItems,useStory} from "./story";
import {buff,byName,exchange,idOf,Instance,inventory,labels,locate,notify} from "./state";

function gold(h:Actor,n:number) {award(h,n,ModifyGoldReason.UNSPECIFIED);}
function xp(h:Actor,n:number) {h.AddExperience(n,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);}

function craft(h:Actor,id:string,slot:number) {
  const slots:(string|undefined)[]=[],progress:number[]=[],source:number[]=[];
  for(let i=0;i<6;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined;
    slots[i]=idOf(item);
    progress[i]=item?.seal ?? 0;
    source[i]=item?.originTier ?? 0;
  }
  const r=processItem(id,slots,slot,{progress,source,bonus:!!inventory(h).counters.I0DH});
  if(!r || r.consume.length===0) return r?.message ?? "没有对应配方";
  const next=r.progressSlot!==undefined ? h.GetItemInSlot(r.progressSlot) as Instance:undefined;
  if(!exchange(h,r.consume,r.give,undefined,r.source)) return "请腾出足够的物品栏空间";
  if(next && r.progress!==undefined) next.seal=r.progress;
  if(r.give[0]==="I0CZ") {
    starfall(h);
    return notify(h,"黯夜寒星究极版 +11 · 输入 -sd1500 设置移速，-gd500 飞行，-gd 落地，-sd 关闭推进");
  }
  if(id==="I0A5" || id==="I09W" || id==="I08L") starfall(h);
  notify(h,r.message+(r.give.length>0?" · "+r.give.map(k=>labels[k]).join("、"):""));
}

function firecracker(h:Actor,slot:number,quickEnt?:number) {
  const b=inventory(h);
  if((b.counters.wood ?? 0)<1) return "开启需要 1 木材";
  const r=RandomInt(1,70);
  const prizes:Record<number,string>={1:"I03C",2:"I0AG",3:"I04X",61:"I0DX",62:"I0DP",63:"I0DW",64:"I0DV",
    66:"I0HV",67:"I09M",68:"I09N",69:"I09O",70:"I09P"};
  if(r===4 && RandomInt(1,2)===1) prizes[4]="I04Y";
  if(r===65 && RandomInt(1,3)===1) prizes[65]="I0BS";
  const prize=prizes[r];
  if(!exchange(h,[slot],prize!==undefined?[prize]:[],undefined,prize==="I0AG"?9:0)) return "请检查物品栏";
  b.counters.wood--;
  const rewards:[string,GearBonus][]=[["力量 +3",{str:3}],["敏捷 +3",{agi:3}],["智力 +3",{int:3}],
    ["攻击 +5",{damage:5}],["生命 +50",{hp:50}],["法力 +10",{mana:10}],["护甲 +1",{armor:1}]];
  let result=labels[prize] ?? "未中奖";
  if(!prize && r>=5 && r<=60) {
    const [label,stat]=rewards[Math.floor((r-5)/8)];
    result=label;
    if(stat.str || stat.agi || stat.int) addBaseStats(h,stat.str ?? 0,stat.agi ?? 0,stat.int ?? 0);
    else for(const k in stat) {
      const prop=k as keyof Omit<GearBonus,"procs">;
      b.permanent[prop]=(b.permanent[prop] ?? 0)+(stat[prop] ?? 0);
    }
  }
  notify(h,"爆竹 · "+result,true,0,quickEnt);
}

// 固定点被障碍覆盖时只在近处找落脚格。随机点优先在原传送区内抽取。
function destination(id:string,h:Actor) {
  const [x,y]=destinations[id],spread=arrivalSpread[id];
  // 木头房等传送区边缘有孤立的可走格，随机落点必须与传送区中心连通。
  const center=spread!==undefined?GetGroundPosition(Vector(x,y,0),h):undefined;
  for(let i=0;i<17;i++) {
    const radius=i<=8?64:128;
    const dx=spread!==undefined?(i===16?0:RandomInt(-spread[0],spread[0])):i===0?0:Math.cos(i*Math.PI/4)*radius;
    const dy=spread!==undefined?(i===16?0:RandomInt(-spread[1],spread[1])):i===0?0:Math.sin(i*Math.PI/4)*radius;
    const p=GetGroundPosition(Vector(x+dx,y+dy,0),h);
    if(!GridNav.IsBlocked(p) && GridNav.IsTraversable(p) && (!center || i===16 || GridNav.CanFindPath(center,p))) return p;
  }
}

function consume(id:string,c:Combat,item:Instance):string|undefined {
  const h=c.h,b=inventory(h),n=b.counters;
  if(legacy[id]) return useLegacy(id,c,b);
  if(titles[id]) return enableTitle(h,id);
  if(destinations[id]) {
    if(GetMapName()!=="wtd_east") return "此传送点仅存在于东卷";
    if(id==="I01M" && c.dist(c.o,Vector(fiveGatesFerry.x,fiveGatesFerry.y,0))>400) return "请靠近五关渡口再渡海";
    const p=destination(id,h);
    if(!p) return "落点不可通行";
    if(id==="I08A" && h.GetLevel()<100) return "心魔挑战需要100级";
    FindClearSpaceForUnit(h,p,true);
    if(id==="I08A") {
      const err=challengeHeart(h);
      if(err) {FindClearSpaceForUnit(h,c.o,true);return err;}
    }
    h.Stop();
    PlayerResource.SetCameraTarget(playerOf(h),h);
    h.SetContextThink("wtd_arrive",()=>{PlayerResource.SetCameraTarget(playerOf(h),undefined);return undefined;},0.3);
  } else if(scrolls[id]) {
    if((b.nextRune ?? 0)>c.now) return "神符冷却中，剩余 "+Math.ceil(b.nextRune!-c.now)+" 秒";
    b.nextRune=c.now+180;
    buff(h,"shrine",180,scrolls[id][1]);
  } else if(potions[id]!==undefined) {
    if(potions[id]>0 && h.GetLevel()>potions[id]) return "已超过药水适用等级";
    b.xpPotions.push({end:c.now+180,multiplier:id==="I09X"?2.5:2});
  } else if(lessons[id]!==undefined) {
    const i=lessons[id];
    return learnSkill(h,i,gates[i]);
  } else if(isFruit(id)) return eatFruit(h,id);
  else if(id==="I01G" || id==="I0DA" || id==="I0D0") {
    // 果实已合并科技和负值攻击书的净效果，直接使用攻击书时只结算物编本身。
    h.SetBaseDamageMax(h.GetBaseDamageMax()+(id==="I0DA"?-200:id==="I0D0"?100:-2));
  } else if(id==="I00B" || id==="I00C" || id==="I00D" || id==="I00E") {
    const amount=Math.max(0,Math.floor(item.dropAmount ?? 1));
    for(const u of c.allies(c.o,1200) as Actor[]) {
      const resources=inventory(u).counters;
      if(id==="I00B") gold(u,amount);
      if(id==="I00C") resources.wood=(resources.wood ?? 0)+amount;
      if(id==="I00D") resources.seed=(resources.seed ?? 0)+amount;
      if(id==="I00E" && u.GetCurrentXP()<orbXpLimit) xp(u,amount);
    }
  } else if(id==="I01H" || id==="I01I" || id==="I0BJ") {
    const qty=id==="I01H"?1:id==="I01I"?10:100;
    if((n.wood ?? 0)<qty) return "需要 "+qty+" 木材";
    n.wood-=qty;gold(h,100*qty);
  } else if(id==="I01J" || id==="I01K") {
    const qty=id==="I01J"?1:10;
    if(balance(h)<qty*110) return "需要 "+qty*110+" 金币";
    spend(h,qty*110,ModifyGoldReason.ABILITY_COST);n.wood=(n.wood ?? 0)+qty;
  } else if(id==="I095") {
    if(h.GetCurrentXP()<chapterXpLimit(experienceChapter())) xp(h,1100+100*storyDifficulty());
    else gold(h,1000);
  }
  else if(id==="I09R") h.SetHealth(h.GetMaxHealth());
  else if(id==="I0IN") b.permanent.hp=(b.permanent.hp ?? 0)+250;
  else if(id==="I00H") {
    if(item.labOwner!==playerOf(h)) return "请携满瓶靠近西岸的图斯卡，自动交付";
    const shop=Entities.FindByName(undefined,"wtd_shop_c01");
    if(!shop || c.dist(c.o,shop.GetAbsOrigin())>320) return "请在常山整备点试用测试瓶";
    gold(h,n.I0DD===1?45:35);xp(h,20);
  } else return "此道具需要对应剧情";
}

function blink(id:string,c:Combat) {
  const distance=c.dist(c.o,c.p);
  if(distance<100) return "闪烁距离至少 100";
  const p=c.toward(c.o,c.p,Math.min(distance,actions[id].range!));
  c.move(c.h,p);
  const end=c.h.GetAbsOrigin();
  if(c.dist(c.o,end)<1) return "闪烁落点不可通行";
  if(["I0EN","I0FN","I0FY"].includes(id)) {
    c.heal(c.h,c.h.GetMaxHealth()/5);
    c.h.GiveMana(c.h.GetMaxMana()/5);
  } else if(!["I0EO","I0FM","I0FX","I0GE","I0GF","I0HC"].includes(id)) {
    for(const u of c.enemies(end,400)) c.buff(u,2,{stun:true},"blink");
    if(id==="I0HI" || id==="I0HS") c.h.GiveMana(c.h.GetMaxMana()*0.3);
  }
}

// 这些倍率按施放瞬间的面板取值。同组效果要等上轮属性从面板撤销后才能重新取值。
function boost(h:Actor,group:string,seconds:number,bonus:GearBonus) {
  if(inventory(h).timed[group]) return "同类强化仍在生效，请等待效果结束";
  buff(h,group,seconds,bonus);
}

function special(id:string,c:Combat,it:Instance):string|undefined {
  const h=c.h,b=inventory(h),all=h.GetStrength()+h.GetAgility()+h.GetIntellect(false);
  if(legacy[id]) return useLegacy(id,c,b);
  if(id==="I00W") c.summon(c.o,70,c.ad*0.75,h.GetMaxHealth()/2,"spirit");
  else if(id==="I02M") c.t.AddNewModifier(h,it,"modifier_eul_cyclone",{duration:2.5});
  else if(id==="I02S") for(const t of c.enemies(c.p,500)) c.buff(t,4,{silence:true},"staff");
  else if(id==="I035") healingWave(c,c.t);
  else if(id==="I039") h.GiveMana(200);
  else if(id==="I04D") {
    buff(h,"berserk",10,{attackSpeed:150});
    c.repeat(10,1,()=>h.SetHealth(Math.max(1,h.GetHealth()-200)));
  } else if(id==="I04X" || id==="I05I") {
    c.clone(c.o,10,40);c.clone(c.o,10,40);
  } else if(id==="I0A0") c.repeat(3,0.1,i=>{
    const p=c.toward(c.o,c.p,300*i-200);
    c.fx(p,300,"light");
    c.aoe(p,300,all*5);
  });
  else if(id==="I0A1") c.aoe(c.p,450,all*5);
  else if(["I0BC","I0BD","I0BE","I0CZ"].includes(id)) {
    const t=c.t as Actor;
    c.buff(t,6,{immune:true},"shell");
    if(id!=="I0BC" && t.IsRealHero() && !t.IsIllusion()) buff(t,"shell",6,{str:222,agi:222,int:222});
    if(id==="I0BE" || id==="I0CZ") c.later(1,()=>{
      if(!live(t)) return;
      const total=t.IsRealHero()?t.GetStrength()+t.GetAgility()+t.GetIntellect(false):0;
      c.fx(c.p,550,"storm");
      c.aoe(c.p,550,total*4);
    });
  } else if(["I0CY","I0D1","I0FV","I0DY","I0FW","I0EF"].includes(id)) {
    if(id!=="I0EF") c.buff(c.t,5,{silence:true,mute:true},"judgment");
    if(id!=="I0CY") c.buff(c.t,2,{stun:true,armor:id==="I0DY" || id==="I0FW"?-1000:0},"freeze");
  } else if(id==="I0DN") c.buff(h,1.5,{invulnerable:true},"holyArmor");
  else if(id==="I0DR") c.later(0.15,()=>c.hit(c.t,h.GetMaxMana()*3));
  else if(id==="I0DU") {
    for(const u of c.enemies(c.o,300)) {c.hit(u,h.GetStrength()*5);c.buff(u,3,{move:-40,speed:-40},"quake");}
  } else if(id==="I0F2") return boost(h,"dragon",7,{damage:c.ad});
  else if(["I0F5","I0F6","I0HM","I0HN"].includes(id)) return boost(h,"moon",8,{str:h.GetStrength(),agi:h.GetAgility(),int:h.GetIntellect(false)});
  else if(["I0G0","I0G1","I0G2","I0G3"].includes(id)) buff(h,"frozen",7,{});
  else if(["I0GA","I0GB","I0GC","I0GD"].includes(id)) return boost(h,"sun",10,{damage:c.ad*2,armor:h.GetPhysicalArmorValue(false)*2,evasion:30});
  else if(["I0H1","I0H2","I0H3","I0H4"].includes(id)) return boost(h,"undying",7,{str:h.GetStrength()});
  else if(actions[id]?.mode==="point") return blink(id,c);
  else {
    if(it.souls===undefined || it.souls<=0) return "此武器尚未积攒击杀";
    const multiplier=id==="I0GH" || id==="I0H8"?0.15:id==="I0GI" || id==="I0H9"?0.5:1;
    const count=it.souls;
    it.souls=0;
    c.later(0.15,()=>{
      if(actions[id].mode==="enemy") c.hit(c.t,all*count);
      else c.aoe(c.o,600,all*count*multiplier);
    });
  }
}

// 除按档领取的 VIP 礼包外，只开放无需选目标的即时消耗品。符石有独立的施法校验。
export function canQuickUse(id:string) {
  if(id==="I0BH") return true;
  const a=actions[id] ?? legacy[id];
  return a!==undefined && !a.keep && a.mode===undefined && (a.castPoint ?? 0)===0 &&
    gear[id]===undefined && workshop[id]===undefined && storyItems[id]===undefined &&
    !["I00G","I00H","I00I","I08A","I08C","I0BK","I09L"].includes(id);
}

function canUseCarried(h:Actor) {
  return live(h) && !GameRules.IsGamePaused() && !h.IsStunned() && !h.IsMuted() &&
    !h.IsChanneling() && !h.HasModifier("modifier_wtd_recast");
}

function ownedBy(h:Actor,item:Instance) {
  return item.GetCaster()===h && (item.bound===undefined || item.bound===playerOf(h)) &&
    (item.labOwner===undefined || item.labOwner===playerOf(h));
}

export function quickUse(h:Actor,index:number,ent:number,count:number) {
  const reject=(message:string)=>notify(h,message,false,0,ent);
  if(![6,7,8].includes(index) || !canUseCarried(h)) return reject("当前无法快捷使用");
  const item=h.GetItemInSlot(index) as Instance|undefined,id=idOf(item);
  if(!item || !id || item.entindex()!==ent || item.GetCurrentCharges()!==count || !canQuickUse(id) ||
    !ownedBy(h,item)) return reject("请重新选择随身消耗品");
  if(!item.IsCooldownReady() || item.IsInAbilityPhase()) return reject("物品正在冷却");
  useItem(item,{slot:index});
}

export function runeMode(id:string,item:Instance) {
  const a=actions[id];
  if(gear[id]?.slot!=="符石" || !a?.keep || runeStage(id,item.kills)===3) return "passive";
  return a.mode ?? "self";
}

// 快捷键只施放当前生效的一枚。自动生效的背包符石不写入手动选择，也不移动物品。
export function quickRune(h:Actor,index:number,ent:number,aim:number,x?:number,y?:number) {
  const reject=(message:string)=>notify(h,message,false,0,ent);
  if(!canUseCarried(h) || h.IsHexed() || h.IsOutOfGame() || h.IsCommandRestricted() ||
      h.GetCurrentActiveAbility()?.IsInAbilityPhase()) return reject("当前无法施放符石技能");
  if(typeof index!=="number" || index<0 || index>=9 || Math.floor(index)!==index) return reject("符石位置无效");
  const item=h.GetItemInSlot(index) as Instance|undefined,id=idOf(item);
  if(!item || !id || item.entindex()!==ent || !ownedBy(h,item) || item!==carriedRune(h) ||
      (index<6 && item.IsMuted()) || !inventory(h).active.some(a=>a.item===item)) return reject("生效的符石已变化");
  const mode=runeMode(id,item);
  if(mode==="passive") return reject("当前符石没有主动技能");
  if(!item.IsCooldownReady() || item.IsInAbilityPhase()) return reject("符石技能冷却中");
  if(mode==="point") {
    if(h.IsRooted()) return reject("缠绕时无法闪烁");
    if(typeof x!=="number" || typeof y!=="number" || !(Math.abs(x)<=32768 && Math.abs(y)<=32768))
      return reject("请将鼠标指向战场");
    return useItem(item,{slot:index,point:Vector(x,y,h.GetAbsOrigin().z)});
  }
  if(mode==="enemy") {
    const range=actions[id].range!;
    const target=FindUnitsInRadius(h.GetTeamNumber(),h.GetAbsOrigin(),undefined,range,UnitTargetTeam.ENEMY,
      UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.FOW_VISIBLE+UnitTargetFlags.NO_INVIS,FindOrder.ANY,false)
      .find(u=>u.entindex()===aim);
    if(!target) return reject("请指向 "+range+" 范围内可见的敌人");
    return useItem(item,{slot:index,target});
  }
  if(mode==="self") return useItem(item,{slot:index});
}

export function cast(this:Instance) {
  useItem(this);
}

function useItem(item:Instance,quick?:{slot:number;target?:CDOTA_BaseNPC;point?:Vector}) {
  if(!IsServer()) return;
  const h=item.GetCaster() as Actor,id=byName[item.GetAbilityName()];
  if(!id || !live(h) || !h.IsRealHero() || h.IsIllusion() || PlayerResource.GetSelectedHeroEntity(playerOf(h))!==h) return;
  const index=quick?.slot ?? locate(h,item),b=inventory(h),g=gear[id],action=actions[id] ?? legacy[id];
  const quickEnt=quick?item.entindex():undefined;
  const deny=(message:string)=>{item.EndCooldown();notify(h,message,false,0,quickEnt);};
  if(index<0) return deny("请放入主物品栏");
  // 开局勋章重复按键不扣金币，强化走行囊按钮或 -xz。测试品只保留原强化行为。
  if(id==="I0IL") {
    const opening=item.labOwner===undefined;
    const reason=opening?claimMedalGift(h,item,true):upgradeMedal(h,item,true);
    if(reason) deny(reason);
    else notify(h,opening?medalGiftMessage:"纪念勋章 "+medalStatus(item));
    return;
  }
  if(inspectWeapons.includes(id)) {
    const [needed,next]=growth[id];
    notify(h,labels[id]+" · 熟练度 "+(item.kills ?? 0)+"/"+needed+" · 下一阶 "+labels[next]);
    return;
  }
  if(id==="I09Q") {
    const reason=firecracker(h,index,quickEnt);
    if(reason) deny(reason);
    else if(quick) breakLegacyInvisibility(h);
    return;
  }
  if(b.counters.sparring===1 && (destinations[id] || storyItems[id])) return deny("比武期间不能传送或使用任务道具");
  if(id==="I08C" || id==="I0BK" || id==="I09L") {
    const reason=ascend(h,index,id);
    if(reason) deny(reason);
    return;
  }
  if(storyItems[id]) {
    const reason=useStory(h,item,id,index);
    if(reason) deny(reason);
    return;
  }
  if(workshop[id]) {
    const reason=craft(h,id,index);
    if(reason) deny(reason);
    return;
  }
  if(!quick && (g?.slot==="宠物" || g?.slot==="符石")) {
    const slot=g.slot==="宠物"?"pet":"rune";
    const hasAction=action!==undefined && runeStage(id,item.kills)!==3;
    if(b[slot]!==item || !hasAction) {
      b[slot]=b[slot]===item?undefined:item;
      item.EndCooldown();
      notify(h,(b[slot]?"已启用 ":"已收回 ")+labels[id]+(hasAction?"，再次使用才会施放技能":""));
      return;
    }
  }
  if(id==="I0BH") {
    if(!ownedBy(h,item)) return deny("请领取自己的 VIP 礼包");
    const i=b.counters.gift ?? 0;
    if(i>=vipLevels.length) return deny("本局已全部领取");
    if(h.GetLevel()<vipLevels[i]) return deny("下次领取需要 "+vipLevels[i]+" 级");
    const prize=vipRewards[i],last=i===vipRewards.length-1;
    if(!exchange(h,last?[index]:[],[prize],item.labOwner)) return deny("请腾出一个空格");
    b.counters.gift=i+1;
    if(quick && !last) item.StartCooldown(actions.I0BH.cd!);
    notify(h,"VIP 礼包 · 已领取 "+labels[prize]+(last?"":"，下次 "+vipLevels[i+1]+" 级"),true,0,quickEnt);
    return;
  }
  if(id==="I00G" || id==="I00I") {
    if(item.labOwner!==playerOf(h))
      return deny(id==="I00G"?"携空瓶靠近常山取水岸，自动装水":"请向常山西岸的图斯卡领取空瓶");
    const well=Entities.FindByName(undefined,"wtd_c01_well");
    if(id==="I00G" && (!well || well.GetAbsOrigin().__sub(h.GetAbsOrigin()).Length2D()>320)) return deny("请前往取水岸");
    const prize=id==="I00G"?"I00H":"I00G";
    if(!exchange(h,[index],[prize])) return deny("物品栏已变动");
    notify(h,"收到 "+labels[prize]);return;
  }
  if(g && !b.active.some(a=>a.item===item)) return deny("同部位仅首件生效，请检查基础属性要求");
  const target=action?.mode && action.mode!=="point"?(quick?quick.target:item.GetCursorTarget()):h;
  if(!live(target) || (action?.mode!=="both" && (target.GetTeamNumber()===h.GetTeamNumber())!==(action?.mode!=="enemy"))) return deny("无效目标");
  // 末次使用会销毁物品。持续效果、定时伤害和召唤物使用英雄常驻技能作为来源。
  const source=legacy[id] && !action.keep ? legacySource(h) ?? item : item;
  const c=new Combat(h,source,target,0,action?.mode==="point"?(quick?quick.point:item.GetCursorPosition()):target.GetAbsOrigin());
  // 主动符石首次只切换装备，不消耗法力。失败返还本次施法消耗。
  const mana=actions[id]?.mana ?? 0;
  if(h.GetMana()<mana) return deny("法力不足，需要 "+mana+" 点法力");
  const cd=action?.cd ?? 0;
  if(quick && cd>0) item.StartCooldown(cd);
  if(mana>0) h.SpendMana(mana,item);
  const reason=action?.keep?special(id,c,item):consume(id,c,item);
  if(reason) {
    if(mana>0) h.GiveMana(mana);
    return deny(reason);
  }
  // 随身格不触发引擎的 OnAbilityExecuted，成功使用时同步主栏的破隐规则。
  if(quickEnt!==undefined && id!=="pinv" && id!=="pgin") breakLegacyInvisibility(h);
  c.fx(quick?.point?h.GetAbsOrigin():c.p,135,action?.mode==="enemy"?"storm":"heal");
  if(!action?.keep) {
    const left=item.GetCurrentCharges();
    if(left>1) item.SetCurrentCharges(left-1);
    else h.RemoveItem(item);
  }
  notify(h,"已使用 "+labels[id],true,0,quickEnt);
}
