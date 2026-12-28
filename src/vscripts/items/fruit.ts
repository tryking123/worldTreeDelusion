import {fruits} from "./actions";
import {inventory} from "./state";

type Hero=CDOTA_BaseNPC_Hero;
type Quote={cost:number;times:number;reason?:string};
const mutations=["I014","I015","I016","I0D7","I0D8","I0D9"];

export function isFruit(id:string) {
  return fruits[id]!==undefined || mutations.includes(id) || id==="I017" || id==="I0D6";
}

export function addBaseStats(h:Hero,s:number,a:number,i:number) {
  h.ModifyStrength(s);h.ModifyAgility(a);h.ModifyIntellect(i);
  h.CalculateStatBonus(true);
}

/** 柜台预览和背包食用共用上限与实际批量，不在预览时抽点数。 */
export function fruitQuote(h:Hero,id:string):Quote|undefined {
  const n=inventory(h).counters;
  if(fruits[id]) {
    const [s,a,i]=fruits[id],cost=Math.max(s,a,i);
    const low=h.GetBaseStrength()+s<1 || h.GetBaseAgility()+a<1 || h.GetBaseIntellect()+i<1;
    return {cost,times:1,reason:(n.seed ?? 0)<cost?"需要 "+cost+" 种子":low?"基础属性不足":undefined};
  }
  if(mutations.includes(id)) {
    const limit=n.I0DM===1?200:150;
    const times=Math.min(id.startsWith("I0D")?limit:1,limit-(n.mutant ?? 0),Math.floor((n.seed ?? 0)/10));
    if(times<=0) return {cost:10,times:0,reason:(n.mutant ?? 0)>=limit?"变异果实已达上限":"需要 10 种子"};
    return {cost:times*10,times};
  }
  if(id==="I017" || id==="I0D6") {
    const times=id==="I0D6"?100:1,cost=times*3;
    const full=(n.attackFruit ?? 0)+times>100;
    return {times,cost,reason:full?(times===100?"已吃过攻击果实，无法整批使用":"攻击果实已达 100 颗上限"):
      (n.seed ?? 0)<cost?"需要 "+cost+" 种子":undefined};
  }
}

export function eatFruit(h:Hero,id:string):string|undefined {
  const q=fruitQuote(h,id);
  if(!q) return "无法食用该物品";
  if(q.reason) return q.reason;
  const n=inventory(h).counters;
  n.seed-=q.cost;
  if(fruits[id]) {
    const [s,a,i]=fruits[id];
    addBaseStats(h,s,a,i);
  } else if(mutations.includes(id)) {
    const amount=RandomInt(1,3)*q.times;
    addBaseStats(h,id==="I014"||id==="I0D7"?amount:0,id==="I015"||id==="I0D8"?amount:0,id==="I016"||id==="I0D9"?amount:0);
    n.mutant=(n.mutant ?? 0)+q.times;
  } else {
    n.attackFruit=(n.attackFruit ?? 0)+q.times;
    h.SetBaseDamageMax(h.GetBaseDamageMax()+2*q.times);
  }
}
