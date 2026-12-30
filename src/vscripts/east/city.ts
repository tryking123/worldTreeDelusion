import {live} from "../combat";
import {inventory} from "../items/state";
import {findActor} from "./locations";

// 主城只在第五章进入战斗。城防、指桑骂槐和出兵时间按队伍持有，空城计按玩家持有。
type Stage="waiting"|"defending"|"fallen"|"saved";
export const city={
  stage:"waiting" as Stage,fort:undefined as CDOTA_BaseNPC|undefined,level:0,
  shield:0,rescue:false,rescued:false,recover:0,warning:0,
  clock:0,last:0,halt:0,finish:0
};
export function beginDefense(now:number) {
  if(city.stage!=="waiting") return;
  const u=findActor("city");
  if(!u) return;
  city.fort=u;city.stage="defending";city.last=now;
  u.SetBaseMaxHealth(10000);u.SetMaxHealth(10000);u.SetHealth(10000);
  u.SetPhysicalArmorBaseValue(10);u.SetBaseHealthRegen(0);
  u.SetDayTimeVisionRange(900);u.SetNightTimeVisionRange(600);
  u.RemoveModifierByName("modifier_wtd_npc");
  u.AddNewModifier(u,undefined,"modifier_wtd_fort",{});
  GameRules.SendCustomMessage("第五章 · 势守荆州　经验增长率翻倍，守到第 41 波并击败卢瑟儿本体！150 秒后吴军分三路进攻，点击主城可升级城防。",0,0);
}

export function grantRescue() {
  if(city.rescue || city.rescued || city.stage==="saved" || city.stage==="fallen") return;
  city.rescue=true;
  GameRules.SendCustomMessage("三十六计 · 指桑骂槐　荆州首次失守时无敌 15 秒，随后恢复至半血。",0,0);
}

function recoverFort(u:CDOTA_BaseNPC) {
  if(city.stage!=="defending" || city.recover<=0 || !live(u)) return;
  u.SetHealth(Math.round(u.GetMaxHealth()*.5));
  city.recover=0;
  u.RemoveModifierByName("modifier_invulnerable");
}

export function strikeFort(u:CDOTA_BaseNPC) {
  if(city.stage!=="defending" || u!==city.fort) return;
  const now=GameRules.GetGameTime();
  if(city.rescue && u.GetHealth()<=1) {
    city.rescue=false;city.rescued=true;city.recover=now+15;
    // 先回血再解除无敌，避免伤害在半秒轮询的间隙打穿 1 血主城。
    u.AddNewModifier(u,undefined,"modifier_invulnerable",{});
    u.SetContextThink("wtd_fort_recover",()=>{
      const remaining=city.recover-GameRules.GetGameTime();
      if(remaining>0) return remaining;
      recoverFort(u);
      return undefined;
    },15);
    GameRules.SendCustomMessage("指桑骂槐触发 · 主城暂时无敌，15 秒后恢复至半血。",0,0);
  } else if(u.GetHealthPercent()<=35 && now>=city.warning) {
    city.warning=now+5;
    GameRules.SendCustomMessage("荆州告急 · 主城剩余 "+Math.ceil(u.GetHealthPercent())+"% 生命，输入 -hc2 回援！",0,0);
  }
}

export function endDefense(won:boolean) {
  if(city.stage!=="defending") return;
  const u=city.fort;
  won=won && live(u);
  city.stage=won?"saved":"fallen";
  city.finish=GameRules.GetGameTime()+(won?3:60);
  if(won && live(u)) {
    u.RemoveModifierByName("modifier_wtd_fort");
    u.AddNewModifier(u,undefined,"modifier_wtd_npc",{});
  }
  GameRules.SendCustomMessage(won?"第五章完成 · 卢瑟儿已败，荆州守住了！可继续在东卷整备。":"荆州失守 · 任务失败，60 秒后结束对局。",0,0);
  print("[WTD-SIEGE]",city.stage,city.clock,city.level);
}

export function advanceCity(now:number) {
  if(city.stage!=="defending") return;
  const u=city.fort;
  if(!live(u)) {endDefense(false);return;}
  if(city.recover>0 && now>=city.recover) recoverFort(u);
  // 两只出兵计时器一起暂停。城防技能、场上部队和掉落过期仍按局内时间运行。
  city.clock+=Math.max(0,now-Math.max(city.last,city.halt));
  city.last=now;
}

const choices:Record<string,string>={
  I084:"城防 +1　生命 +500、护甲 +3、每秒回复 +5，你的生命上限 +100",
  I089:"停止后续出兵 180 秒，场上的敌军仍会进攻",
  I096:"主城无敌 30 秒，首次使用获得空城计，个人法力上限 +100"
};
export function defenseOffer(id:string) {
  if(!choices[id]) return;
  const now=GameRules.GetGameTime();
  let lock:string|undefined;
  if(city.stage!=="defending" || !live(city.fort)) lock="仅限守城期间";
  else if(id==="I084" && city.level>=30) lock="主城已满级";
  else if(id==="I089" && city.halt>now) lock="后续出兵已暂停";
  else if(id==="I089" && GameRules.GetDOTATime(false,false)<100) lock="开局 100 秒后可用";
  else if(id==="I096" && (city.shield>now || city.recover>0)) lock="主城正在保护中";
  return {lock,detail:(id==="I084"?city.level+"/30 级 · ":"")+choices[id]};
}

/** 购买即结算，和 NPC 一次性购买凭据共用同一回调，不需要空背包格。 */
export function defend(h:CDOTA_BaseNPC_Hero,id:string) {
  const u=city.fort,b=inventory(h),now=GameRules.GetGameTime();
  if(!live(u) || city.stage!=="defending" || !choices[id]) return;
  if(id==="I084") {
    city.level++;
    const hp=u.GetHealth(),max=10000+500*city.level;
    u.SetBaseMaxHealth(max);u.SetMaxHealth(max);u.SetHealth(Math.min(max,hp+500));
    u.SetPhysicalArmorBaseValue(10+3*city.level);u.SetBaseHealthRegen(5*city.level);
    b.permanent.hp=(b.permanent.hp ?? 0)+100;
  } else if(id==="I096") {
    city.shield=now+30;
    u.AddNewModifier(u,undefined,"modifier_invulnerable",{duration:30});
    if(b.counters.emptyCity!==1) {
      b.counters.emptyCity=1;b.permanent.mana=(b.permanent.mana ?? 0)+100;
      GameRules.SendCustomMessage("三十六计 · 空城计　守城者法力上限 +100。",0,0);
    }
  } else {
    advanceCity(now);
    city.halt=now+180;
  }
  const text=id==="I084"?"荆州城防升至 "+city.level+" 级，升级者生命上限 +100":
    id==="I096"?"主城无敌 30 秒":"暂停出兵 180 秒，已到场敌军仍会进攻";
  GameRules.SendCustomMessage(text,0,0);
  return text;
}
