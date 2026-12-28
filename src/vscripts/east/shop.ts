import {award,balance,spend} from "../playerHero";
import {eatFruit,fruitQuote} from "../items/fruit";
import {gear} from "../items/gear";
import {exchange,idOf,inventory,labels} from "../items/state";
import {planService} from "../items/workshop";
import {catalogue,prices} from "./shopCatalogue";
import {defend,defenseOffer} from "./city";
import type {EastOption} from "./types";

type Hero=CDOTA_BaseNPC_Hero;
const nextStock:Record<string,number>={};
const unlocked:Record<string,boolean>={};
const unlocks:Record<string,string>={
  H00M:"R00C",ninf:"R008",nsbm:"R009",nbld:"R00A",
  nwwd:"R00B",nbzd:"R00B",ntrd:"R00B",hphx:"R00B"
};
const targets:Record<string,string>={
  R00C:"王植",R008:"地狱火",R009:"血浴之母",R00A:"死亡骑士",R00B:"任一圣兽"
};
const currency:Record<string,[number,number]>={I01H:[100,0],I01I:[1000,0],I01J:[0,1],I01K:[0,10]};

/** 只由东卷登记的首领死亡回调调用。解锁归队伍，补货归每一处商人实例。 */
export function unlockShop(code:string) {
  const gate=unlocks[code];
  if(gate!==undefined) unlocked[gate]=true;
}

export function shopRequirement(gate:string):string|undefined {
  return unlocked[gate]?undefined:"需击败"+targets[gate];
}

/** 华佗可能要求两种同名白虎短剑之一，显示主副手和原物编号。 */
export function relicHint(h:Hero) {
  const id=(h as Hero & {relic?:string}).relic;
  if(!id || (inventory(h).counters.task ?? 0)>0) return;
  const item=gear[id];
  if(!item?.set) return;
  return "转职需"+labels[id]+"（"+item.slot+" "+id+"），可挑战"+item.set;
}

function bag(h:Hero) {
  const slots:(string|undefined)[]=[];
  let full=true;
  for(let i=0;i<9;i++) {
    const item=h.GetItemInSlot(i);
    if(!item) full=false;
    if(i<6) slots[i]=idOf(item);
  }
  const n=inventory(h).counters;
  return {slots,full,gold:balance(h),wood:n.wood ?? 0,seed:n.seed ?? 0};
}

function quote(h:Hero,wallet:ReturnType<typeof bag>,merchant:string,instance:string,id:string) {
  const [gold,wood,delay,gate]=prices[id];
  const key=instance+"_"+id;
  const now=GameRules.GetGameTime();
  const wait=Math.ceil((nextStock[key] ?? now)-now);
  const pay=gold>0?gold+" 金":wood>0?wood+" 木":"免费";
  const stock=wait>0?"售罄":delay>0?"库存 1":"即补";
  const name=labels[id];
  const option:EastOption={
    id:"buy_"+id,icon:id,label:name,tag:gear[id]?.slot ?? "购买",
    detail:pay+" · "+stock,
    confirm:"支付 "+pay+"，余 "+(gold>0?(wallet.gold-gold)+" 金":(wallet.wood-wood)+" 木")+"。"
  };
  if(id==="I03Q") {
    const hint=relicHint(h);
    option.detail+=hint?" · 含转职目标（1/19）":" · 四圣兽装备随机一件";
    option.confirm+="随机获得一件四圣兽装备。"+(hint?hint+"，本箱开出概率为 1/19。":"");
  }
  if(gate) option.disabled=shopRequirement(gate);
  if(wait>0) option.disabled="售罄，"+wait+" 秒后补货";
  else if(gold>wallet.gold) option.disabled=option.disabled ?? "缺 "+(gold-wallet.gold)+" 金";
  else if(wood>wallet.wood) option.disabled=option.disabled ?? "缺 "+(wood-wallet.wood)+" 木";

  const payout=currency[id];
  const defense=defenseOffer(id);
  const fruit=fruitQuote(h,id);
  const plan=merchant==="ngad" || id==="I0HZ"?planService(id,wallet.slots):undefined;
  if(defense) {
    option.disabled=option.disabled ?? defense.lock;
    option.tag="城防";
    option.detail=pay+" · "+defense.detail;
    option.confirm="立即支付 "+pay+"。"+defense.detail+"。";
  } else if(payout!==undefined) {
    option.tag="兑换";
    option.confirm="支付 "+pay+"，立即获得"+name+"。余 "+(wallet.gold-gold+payout[0])+" 金、"+(wallet.wood-wood+payout[1])+" 木。";
  } else if(fruit) {
    option.tag="食用";
    option.id+="_"+fruit.times;
    option.detail=fruit.cost+" 种子"+(fruit.times>1?" · 本次 "+fruit.times+" 颗":" · 立即食用");
    option.confirm="立即食用 "+fruit.times+" 颗，扣 "+fruit.cost+" 种子，余 "+(wallet.seed-fruit.cost)+"。";
    option.disabled=option.disabled ?? fruit.reason;
  } else if(plan) {
    option.tag="工坊";
    if(plan.consume.length===0) {
      if(id==="I08P") {
        option.detail="无强化目标 · 实扣 15 木";
        option.confirm="主栏没有可强化的物品。仍要支付 50 木并退回 35 木吗？余 "+(wallet.wood-15)+" 木。";
      } else option.disabled=option.disabled ?? (id==="I0HZ"?"主栏缺少完整套装":"主栏材料不足");
    } else {
      // 确认时重新按六槽顺序选材。换过实物则原操作失效，不能改扣其他材料。
      const inputs=plan.consume.map(slot=>{
        option.id+="_"+slot+"x"+h.GetItemInSlot(slot)!.entindex();
        return (slot+1)+"格"+labels[wallet.slots[slot]!];
      }).join("、");
      const cost=wood>0?"支付 "+pay+"，余 "+(wallet.wood-wood)+" 木。":"";
      const odds=plan.chancesIn30===undefined?"":"成功率 "+plan.chancesIn30+"/30，失败保留装备。";
      option.confirm=cost+inputs+" → "+labels[plan.give[0]]+"。"+odds;
    }
  } else if(wallet.full) option.disabled=option.disabled ?? "请腾出一个空格";
  if(option.disabled) option.confirm=undefined;
  return {option,fruit,payout,plan,gold,wood,key,delay,defense};
}

export function shopOptions(hero:Hero,merchant:string,instance:string):EastOption[] {
  const ids=catalogue[merchant];
  if(!ids) return [];
  const wallet=bag(hero);
  return ids.map(id=>quote(hero,wallet,merchant,instance,id).option);
}

/** 上层复核对话、距离与一次性请求，此处只接受本商人当下仍可用的原货单。 */
export function buy(hero:Hero,merchant:string,instance:string,action:string):string {
  const id=action.slice(4,8);
  if(!catalogue[merchant]?.includes(id)) return "该商人没有此项服务";
  const q=quote(hero,bag(hero),merchant,instance,id);
  if(action!==q.option.id) return "材料或数量已变化，请重新确认";
  if(q.option.disabled) return q.option.disabled;
  const n=inventory(hero).counters;
  const name=labels[id];
  let wood=q.wood,message="已购买 "+name;
  if(q.defense) {
    const result=defend(hero,id);
    if(!result) return "守城已结束，未扣费";
    message=result;
  } else if(q.fruit) {
    const reason=eatFruit(hero,id);
    if(reason) return reason;
    message="已食用 "+name+"，消耗 "+q.fruit.cost+" 种子";
  } else if(q.payout!==undefined) {
    if(q.payout[0]>0) award(hero,q.payout[0],ModifyGoldReason.UNSPECIFIED);
    if(q.payout[1]>0) n.wood=(n.wood ?? 0)+q.payout[1];
    message="已兑换 "+name;
  } else if(q.plan) {
    const plan=q.plan;
    if(plan.consume.length===0) {
      if(id!=="I08P") return plan.message;
      wood-=35;
      message="无强化目标，退回 35 木，实扣 15 木";
    } else if(plan.chancesIn30!==undefined && RandomInt(1,30)>plan.chancesIn30) {
      message="强化失败，保留原装备，消耗 50 木";
    } else {
      if(!exchange(hero,plan.consume,plan.give)) return "加工未完成，未扣材料和费用";
      message=plan.message+" 获得"+labels[plan.give[0]];
    }
  } else if(!exchange(hero,[],[id])) return "发货未完成，请检查物品栏，未扣款";
  // 发货、扣费、占用库存均在同一个服务端回调内完成，失败时不扣款、不占库存。
  if(q.gold>0) spend(hero,q.gold,ModifyGoldReason.ABILITY_COST);
  if(wood>0) n.wood-=wood;
  if(q.delay>0) nextStock[q.key]=GameRules.GetGameTime()+q.delay;
  return message;
}
