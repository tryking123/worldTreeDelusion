import {progress} from "./ascension";
import {publishTitle} from "./playerTitle";
import {balance,playerOf} from "./playerHero";
import {abilityName,Actor,live} from "./combat";
import {gear} from "./items/gear";
import {growth,runeGrowth,runeStage,soulLimit} from "./items/growth";
import {carriedMedal,claimMedalGift,medalGiftMessage,medalGiftReady,medalStatus,upgradeMedal} from "./items/medal";
import {idOf,Instance,inventory,notify} from "./items/state";
import {canDrop} from "./items/storage";
import {canQuickUse,quickRune,quickUse,runeMode} from "./items/use";
import {killIncome} from "./items/killIncome";
import {vipLevels} from "./items/starting";
import {physicalMultiplier} from "./warStats";
import {chapterXpLimit,heroLevelCap,heroXP} from "./experience";
import {experienceChapter} from "./east/river";

type Slot={ent:number;state:string;detail:string;drop:number;medalRank?:number;medalGift?:number;quick?:number;rune?:ReturnType<typeof runeMode>};
type Data=ReturnType<typeof progress> & {hero:number;gold:number;wood:number;seed:number;fit:number;vip:number;
  stats:Record<string,number>;slots:Record<string,Slot>};
declare global {
  interface CustomGameEventDeclarations {
    wtd_panel:{action:string;from:number;to:number;source:number;target:number;x?:number;y?:number};
    wtd_panel_info:Data;
    wtd_panel_result:{message:string;reset:number};
  }
}
const slots=[0,1,2,5];
const watchers:Partial<Record<PlayerID,{last:string;until:number}>>={};
const lastAction:Partial<Record<PlayerID,number>>={};

function contents(h:Actor) {
  const b=inventory(h),n=b.counters;
  // War3 白字含升级和永久成长。Dota 会把装备带来的主属性攻击、敏捷护甲也算入基础值。
  // 遗忘者每级 -10 敏捷，引擎实际总值最低为 0，溢出的负数不能显示成装备加成。
  const str=h.GetBaseStrength(),agi=Math.max(0,h.GetBaseAgility()),int=h.GetBaseIntellect(),primary=h.GetPrimaryAttribute();
  const basePrimary=primary===Attributes.STRENGTH?str:primary===Attributes.AGILITY?agi:int;
  const bonusPrimary=h.GetPrimaryStatValue()-basePrimary;
  const baseAttackMin=Math.round(h.GetBaseDamageMin()-bonusPrimary);
  const baseAttackMax=Math.round(h.GetBaseDamageMax()-bonusPrimary);
  const perAgi=GameRules.GetGameModeEntity().GetCustomAttributeDerivedStatValue(AttributeDerivedStats.AGILITY_ARMOR);
  const baseArmor=h.GetPhysicalArmorBaseValue()-(h.GetAgility()-agi)*perAgi;
  const armor=h.GetPhysicalArmorValue(false);
  const level=h.GetLevel();
  const hundredths=(n:number)=>Math.round(n*100)/100;
  const stats={
    xp:h.GetCurrentXP(),xpStart:heroXP[level],xpNext:heroXP[Math.min(level+1,heroLevelCap)],
    xpLimit:chapterXpLimit(experienceChapter()),levelCap:heroLevelCap,
    baseStr:hundredths(str),baseAgi:hundredths(agi),baseInt:hundredths(int),
    baseAttackMin,baseAttackMax,baseAttack:Math.round((baseAttackMin+baseAttackMax)/2),
    baseArmor:hundredths(baseArmor),baseSpeed:Math.floor(h.GetBaseMoveSpeed()),
    str:hundredths(h.GetStrength()),agi:hundredths(h.GetAgility()),int:hundredths(h.GetIntellect(false)),
    attack:Math.round(h.GetAverageTrueAttackDamage(undefined)),armor:hundredths(armor),
    armorReduction:hundredths((1-physicalMultiplier(armor))*100),
    speed:Math.floor(h.GetMoveSpeedModifier(h.GetBaseMoveSpeed(),false)),
    rate:hundredths(h.GetAttacksPerSecond(false)),range:h.Script_GetAttackRange()
  };
  const data:Data={...progress(h),hero:h.entindex(),gold:balance(h),wood:n.wood ?? 0,seed:n.seed ?? 0,
    vip:n.pack===1 && n.hideVip!==1?1:0,fit:n.tryOn ?? 0,stats,slots:{}};
  let stamp=[data.hero,data.gold,data.wood,data.seed,data.vip,data.fit,data.rebirth,data.job,data.task,data.difficulty].join("/");
  for(const key in stats) stamp+="/"+stats[key as keyof typeof stats];
  for(let i=0;i<9;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined,id=idOf(it);
    if(!it || !id) continue;
    const g=gear[id],worn=b.active.some(v=>v.item===it);
    let state="可使用";
    const hints:string[]=[];
    if(id==="I0IL" && it.bound!==playerOf(h)) state="他人勋章";
    else if(id==="I0IL" || (i>=6 && g?.slot==="符石")) state=!live(h)?"等待复活":worn?"生效中":"部位冲突";
    else if(i>=6) state="背包";
    else if(!live(h)) state="等待复活";
    else if(it.IsMuted()) state="暂时失效";
    else if(g!==undefined) {
      if(worn) state="生效中";
      else if(g.slot==="符石" || g.slot==="宠物") state="待启用";
      else if((it.labOwner!==playerOf(h) || data.fit!==1) && ((g.requireStr ?? 0)>h.GetBaseStrength() ||
          (g.requireAgi ?? 0)>h.GetBaseAgility() || (g.requireInt ?? 0)>h.GetBaseIntellect())) state="属性不足";
      else state="部位冲突";
      if(g.set) hints.push(g.set+" · 已装备 "+b.active.filter(a=>gear[a.id]?.set===g.set).length+" 件");
    } else if(it.IsPassive()) state="持有";
    const rune=g?.slot==="符石" && worn?runeMode(id,it):undefined;
    if(g?.slot==="符石") hints.push(!worn?"手动启用优先，否则随身背包首枚生效":rune==="passive"?"仅被动":"可在「改键」绑定符石技能");
    if(killIncome[id]) {
      const earned=killIncome[id].map(([k])=>(n["income_"+k+"_"+id] ?? 0)+({gold:" 金",wood:" 木",seed:" 种子"})[k]);
      hints.push("本局该物品额外获得 "+earned.join("、"));
      if(i>=6 && g?.slot!=="符石") hints.push("移到主栏才有击杀收益");
    }
    if(g?.killAllEvery) hints.push("三围成长 "+(n.soulKills ?? 0)+"/"+g.killAllEvery);
    if(growth[id]) hints.push("击杀 "+(it.kills ?? 0)+"/"+growth[id][0]);
    const stage=runeStage(id,it.kills);
    if(stage>0) hints.push(stage===3?"三阶 · 已满阶":(stage===2?"二阶":"一阶")+" · 击杀 "+(it.kills ?? 0)+"/"+runeGrowth[id][stage-1]);
    if(soulLimit[id]!==undefined) hints.push("灵魂 "+(it.souls ?? 0)+"/"+soulLimit[id]);
    if(it.seal!==undefined) hints.push("解封 "+it.seal+"/11");
    const gift=!!it.medal && worn && medalGiftReady(h,it);
    if(id==="I0BH") {
      const next=vipLevels[n.gift ?? 0];
      hints.push(it.bound!==playerOf(h)?"他人礼包":next===undefined?"已全部领取":
        "VIP 礼包 · "+next+" 级奖励"+(level>=next?"可领取":"未解锁"));
    }
    if(it.medal) hints.push((gift?"补给可领 · ":"")+medalStatus(it)+" · 力 "+it.medal.str+" 敏 "+it.medal.agi+" 智 "+it.medal.int);
    if(it.labOwner!==undefined) hints.push("测试品");
    const ent=it.entindex(),detail=hints.join("   ");
    const drop=canDrop(it)?1:0;
    data.slots[String(i)]={ent,state,detail,rune,drop};
    if(i>=6 && canQuickUse(id)) data.slots[String(i)].quick=1;
    if(it.medal && worn) data.slots[String(i)].medalRank=it.ranks ?? 0;
    if(gift) data.slots[String(i)].medalGift=1;
    stamp+="|"+i+","+ent+","+state+","+detail+","+(rune ?? "")+","+drop;
  }
  return {data,stamp};
}

function inOrder(h:Actor) {
  const id=h.wtdId;
  if(!id) return;
  const actual:string[]=[],expected:string[]=[];
  for(let i=0;i<4;i++) expected.push(abilityName(id,i));
  for(const slot of slots) {
    const skill=h.GetAbilityByIndex(slot);
    if(!skill || !expected.includes(skill.GetAbilityName()) || skill.IsInAbilityPhase()) return;
    actual.push(skill.GetAbilityName());
  }
  return {expected,actual};
}

// 调换真实的技能栏位。沿用当前玩家的 Dota 快捷键，不重建技能或重置冷却。
export function arrange(h:Actor,from:number,to:number,reset=false) {
  if(!live(h) || h.IsChanneling()) return false;
  const order=inOrder(h);
  if(!order) return false;
  const {actual,expected}=order;
  if(!reset) {
    if(from===to || !actual[from] || !actual[to]) return false;
    h.SwapAbilities(actual[from],actual[to],true,true);
    return h.GetAbilityByIndex(slots[from])?.GetAbilityName()===actual[to];
  }
  for(let i=0;i<4;i++) {
    const current=h.GetAbilityByIndex(slots[i])!;
    if(current.GetAbilityName()!==expected[i]) h.SwapAbilities(current.GetAbilityName(),expected[i],true,true);
  }
  return slots.every((slot,i)=>h.GetAbilityByIndex(slot)?.GetAbilityName()===expected[i]);
}

function enhance(h:Actor,it?:Instance) {
  if(!live(h) || GameRules.IsGamePaused()) return "请在英雄存活且游戏进行时强化";
  if(!it) return "请在主栏或背包中携带纪念勋章";
  return upgradeMedal(h,it);
}

export function installPanel() {
  const env=getfenv() as {wtdCommandListener?:CustomGameEventListenerID;wtdMedalListener?:EventListenerID};
  if(env.wtdMedalListener!==undefined) StopListeningToGameEvent(env.wtdMedalListener);
  env.wtdMedalListener=ListenToGameEvent("player_chat",e=>{
    const cmd=e.text.trim().toLowerCase();
    if((cmd!=="-xz" && cmd!=="-vip") || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    const h=PlayerResource.GetSelectedHeroEntity(e.playerid) as Actor|undefined;
    if(!h || h.IsNull() || playerOf(h)!==e.playerid || !h.IsRealHero() || h.IsIllusion() || !h.wtdId) return;
    if(cmd==="-vip") {
      const n=inventory(h).counters;
      if(n.pack!==1) return;
      n.hideVip=n.hideVip===1?0:1;
      publishTitle(h);
      notify(h,n.hideVip===1?"已隐藏 VIP 标记，权益保留":"已显示 VIP 标记");
      return;
    }
    const it=carriedMedal(h),reason=enhance(h,it);
    notify(h,reason ?? "纪念勋章 "+medalStatus(it!),!reason);
  },undefined);
  if(env.wtdCommandListener!==undefined) CustomGameEventManager.UnregisterListener(env.wtdCommandListener);
  env.wtdCommandListener=CustomGameEventManager.RegisterListener("wtd_panel",(source,e)=>{
    const id=e.PlayerID;
    if(!PlayerResource.IsValidPlayerID(id) || PlayerResource.GetTeam(id)!==DotaTeam.GOODGUYS) return;
    const p=PlayerResource.GetPlayer(id);
    if(!p || p.entindex()!==source || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    const h=PlayerResource.GetSelectedHeroEntity(id) as Actor|undefined;
    if(!h || h.IsNull() || playerOf(h)!==id || !h.IsRealHero() || h.IsIllusion() || !h.wtdId) return;
    if(e.action==="close") {delete watchers[id];return;}
    if(e.action==="open") {
      const current=watchers[id];
      if(current && current.until>Time()+29.7) return;
      watchers[id]={last:"",until:Time()+30};
      return;
    }
    if((lastAction[id] ?? 0)>Time()) {
      if(e.action==="quick" || e.action==="rune") notify(h,"请稍后再试",false,0,e.source);
      return;
    }
    lastAction[id]=Time()+.06;
    if(e.action==="quick" || e.action==="rune") {
      if(e.target!==h.entindex()) notify(h,"英雄已变更，请重新选择物品",false,0,e.source);
      else if(e.action==="rune") quickRune(h,e.from,e.source,e.to,e.x,e.y);
      else quickUse(h,e.from,e.source,e.to);
      return;
    }
    if(e.action==="medal" || e.action==="medalGift") {
      // 领取和强化使用不同的请求，过期的领取请求不能转为扣费强化。
      if(typeof e.from!=="number" || e.from<0 || e.from>=9 || Math.floor(e.from)!==e.from || e.target!==h.entindex()) return;
      const it=h.GetItemInSlot(e.from) as Instance|undefined;
      const claim=e.action==="medalGift";
      let message:string;
      if(!it || idOf(it)!=="I0IL" || it.entindex()!==e.source || (it.ranks ?? 0)!==e.to ||
          claim!==medalGiftReady(h,it)) message="勋章状态已变化，请重新确认";
      else if(!live(h) || GameRules.IsGamePaused() || it.IsInAbilityPhase() || (e.from<6 && it.IsMuted()))
        message="当前无法使用勋章";
      else if(claim) message=claimMedalGift(h,it) ?? medalGiftMessage;
      else message=enhance(h,it) ?? "纪念勋章 "+medalStatus(it);
      CustomGameEventManager.Send_ServerToPlayer(p,"wtd_panel_result",{message,reset:0});
      return;
    }
    if(e.action!=="swap" && e.action!=="reset") return;
    const valid=(i:number)=>typeof i==="number" && Math.floor(i)===i && i>=0 && i<4;
    if(e.action==="swap" && (!valid(e.from) || !valid(e.to) || h.GetAbilityByIndex(slots[e.from])?.entindex()!==e.source ||
        h.GetAbilityByIndex(slots[e.to])?.entindex()!==e.target)) return;
    const ok=arrange(h,e.from,e.to,e.action==="reset");
    const message=ok?(e.action==="reset"?"已恢复默认技能顺序":"技能位置已交换，冷却保留"):"请等英雄复活或施法结束后再试";
    CustomGameEventManager.Send_ServerToPlayer(p,"wtd_panel_result",{message,reset:ok && e.action==="reset"?1:0});
    if(IsInToolsMode()) print("[WTD-PANEL]",e.action,id,ok,message);
  });
  GameRules.GetGameModeEntity().SetContextThink("wtd_panel_sync",()=>{
    for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
      const pid=i as PlayerID,watch=watchers[pid];
      if(!watch) continue;
      const h=PlayerResource.GetSelectedHeroEntity(pid),p=PlayerResource.GetPlayer(pid);
      if(!p || !h || h.IsNull() || Time()>watch.until) {delete watchers[pid];continue;}
      const {data,stamp}=contents(h);
      if(stamp===watch.last) continue;
      watch.last=stamp;
      CustomGameEventManager.Send_ServerToPlayer(p,"wtd_panel_info",data);
    }
    return .25;
  },.5);
}
