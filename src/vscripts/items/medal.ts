import type {Actor} from "../combat";
import {medalSound} from "../audio";
import {balance,playerOf,spend} from "../playerHero";
import {actions} from "./actions";
import {exchange,idOf,Instance,inventory} from "./state";

// 原图 J55189–55229 每人只认一枚。与装备面板同序，主栏在前，背包在后。
export function carriedMedal(h:Actor) {
  for(let i=0;i<9;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined;
    if(it && it.medal && it.bound===playerOf(h) && idOf(it)==="I0IL") return it;
  }
}

export function growMedal(h:Actor) {
  const stats=carriedMedal(h)?.medal;
  if(!stats || (stats.str ?? 0)+(stats.agi ?? 0)+(stats.int ?? 0)>=600 || RandomInt(1,5)!==1) return;
  const prop=(["str","agi","int"] as const)[RandomInt(0,2)];
  stats[prop]=(stats[prop] ?? 0)+1;
}

function price(rank:number) {return 500+1000*rank;}

// 原图 J39005–39016、39179–39190 在发勋章时另给爆竹和木材。游廊改由玩家主动领取。
export function medalGiftReady(h:Actor,it:Instance) {
  const n=inventory(h).counters;
  return n.startingGear===1 && n.medalGift!==1 && it.labOwner===undefined && it.bound===playerOf(h);
}

export const medalGiftMessage="已领取爆竹和 1 木材。使用爆竹花费 1 木材抽奖。";

export function claimMedalGift(h:Actor,it:Instance,cast=false):string|undefined {
  if(!it.medal || carriedMedal(h)!==it) return "仅首枚纪念勋章生效";
  const n=inventory(h).counters;
  if(n.medalGift===1) return "本局补给已领取，请在行囊中强化勋章或输入 -xz";
  if(!medalGiftReady(h,it)) return "请使用自己的开局纪念勋章";
  if(!cast && !it.IsCooldownReady()) return "纪念勋章正在冷却";
  if(!exchange(h,[],["I09Q"])) return "请在主栏或随身背包腾出一格后再领取";
  n.medalGift=1;
  n.wood=(n.wood ?? 0)+1;
  if(!cast) it.StartCooldown(actions.I0IL.cd!);
}

export function medalStatus(it:Instance) {
  const rank=it.ranks ?? 0;
  return "+"+rank+" 生命 +"+rank+"% · "+(rank<15?"下级 "+price(rank)+" 金":"已满级");
}

// J55250–55260。主栏原生施法由引擎管理冷却，面板和聊天指令共用物品的实际冷却。
export function upgradeMedal(h:Actor,it:Instance,cast=false):string|undefined {
  if(!it.medal || carriedMedal(h)!==it) return "仅首枚纪念勋章生效";
  if(it.bound!==playerOf(h)) return "只能强化自己的纪念勋章";
  if(!cast && !it.IsCooldownReady()) return "纪念勋章正在冷却";
  const rank=it.ranks ?? 0,cost=price(rank);
  if(rank>=15) return "纪念勋章已达到强化上限";
  if(balance(h)<cost) return "强化至 +"+(rank+1)+" 需要 "+cost+" 金币";
  spend(h,cost,ModifyGoldReason.ABILITY_COST);
  it.ranks=rank+1;
  it.medal.hpPct=it.ranks;
  medalSound(h);
  if(!cast) it.StartCooldown(actions.I0IL.cd!);
}
