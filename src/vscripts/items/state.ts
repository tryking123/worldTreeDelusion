import {names} from "./names";
import type {GearBonus} from "./gear";
import {sourceOf} from "./workshop";
import type {Actor} from "../combat";
import {playerOf} from "../playerHero";

export type Instance = CDOTA_Item & {
  labOwner?:PlayerID;
  bound?:PlayerID;
  dropAmount?:number;
  seal?:number;
  originTier?:number;
  medal?:GearBonus;
  ranks?:number;
  kills?:number;
  souls?:number;
  nextProc?:Record<number,number>;
};
export interface Active {
  item:Instance;
  id:string;
  bonus:GearBonus;
}
export type Inventory = {
  storage?:Partial<Record<number,Instance>>;
  pet?:Instance;
  rune?:Instance;
  bonuses:GearBonus;
  active:Active[];
  timed:Record<string,{end:number,bonus:GearBonus}>;
  permanent:GearBonus;
  xpPotions:{end:number,multiplier:number}[];
  counters:Record<string,number>;
  reviveHere?:Vector;
  nextRune?:number;
  audit?:{result?:boolean;message?:string};
  familiar?:CDOTA_BaseNPC;
  guards?:{item:Instance;unit?:CDOTA_BaseNPC;revive:number}[];
};
type Holder = Actor & {wtdBag?:Inventory};
export function inventory(hero:Holder):Inventory {
  return hero.wtdBag ?? (hero.wtdBag={active:[],bonuses:{},permanent:{},timed:{},xpPotions:[],counters:{}});
}

export const byName:Record<string,string>={};
export const labels:Record<string,string>={};
const charges:Record<string,number>={};
export function key(id:string) {return "item_wtd_"+id.toLowerCase();}
for(const [id,name,count] of names) {
  byName[key(id)]=id;
  labels[id]=name;
  if(count) charges[id]=count;
}
export function idOf(item:Instance|undefined) {
  return item && !item.IsNull() ? byName[item.GetAbilityName()] : undefined;
}
// 大背包只用于存放。领取唯一凭证时查重，不把它并入装备、施法、交付和合成的槽位。
export function stored(h:Actor,id:string,accept?:(this:void,item:Instance)=>boolean):boolean {
  const storage=inventory(h).storage;
  if(storage) for(let slot=9;slot<45;slot++) {
    const item=storage[slot];
    if(item && idOf(item)===id && (!accept || accept(item))) return true;
  }
  return false;
}
export function notify(hero:Actor,message:string,ok=true,seq=0,quickEnt?:number) {
  const audit=inventory(hero).audit;
  if(audit) {audit.result=ok;audit.message=message;return;}
  const p=PlayerResource.GetPlayer(playerOf(hero));
  if(p) CustomGameEventManager.Send_ServerToPlayer(p,"wtd_item_result",{seq,ok:ok?1:0,message,quickEnt});
  if(IsInToolsMode()) print("[WTD-ITEM]",playerOf(hero),seq,ok?"OK":"NO",message);
}
export function locate(h:Actor,item:Instance,limit=6) {
  for(let i=0;i<limit;i++) if(h.GetItemInSlot(i)===item) return i;
  return -1;
}

// 所有产物先创建好，再暂时取出已核对的材料。交付失败时回滚，同一槽位只接受一次。
export function exchange(h:Actor,indices:number[],give:string[],lab?:PlayerID,tier?:number,preferBackpack=false) {
  const taken:Instance[]=[], created:Instance[]=[];
  let free=0;
  for(let i=0;i<9;i++) if(!h.GetItemInSlot(i)) free++;
  for(const i of indices) {
    const a=h.GetItemInSlot(i) as Instance|undefined;
    if(i<0 || i>8 || !a || !idOf(a) || taken.includes(a)) return false;
    taken.push(a);
  }
  if(give.length>free+taken.length) return false;
  if(taken.length>0 && taken.every(a=>a.labOwner===playerOf(h))) lab=playerOf(h);
  for(const id of give) {
    const a=(labels[id] && CreateItem(key(id),undefined,h)) as Instance|undefined;
    if(!a) {for(const it of created) UTIL_Remove(it);return false;}
    a.labOwner=lab;
    // 独立创建的自定义英雄可能没有原生购买者，勋章沿用服务器登记的玩家归属。
    if(id==="I0IL" || id==="I0BH" || id==="I08B" || id==="I00G" || id==="I00H") a.bound=playerOf(h);
    const direct=taken.length===0 && lab!==undefined;
    a.originTier=created.length===0 && tier!==undefined ? tier : direct?sourceOf(id):0;
    if(charges[id]) a.SetCurrentCharges(charges[id]);
    if(id==="I0IL") a.medal={str:RandomInt(5,20),agi:RandomInt(5,20),int:RandomInt(5,20)};
    created.push(a);
  }
  for(const a of taken) h.TakeItem(a);
  for(const a of created) {
    h.AddItem(a);
    if(locate(h,a,9)<0) {
      for(const it of created) if(!it.IsNull()) {
        if(locate(h,it,9)>=0) h.TakeItem(it);
        const drop=it.GetContainer();
        if(drop) UTIL_Remove(drop);
        UTIL_Remove(it);
      }
      for(let i=0;i<taken.length;i++) {
        h.AddItem(taken[i]);
        const now=locate(h,taken[i],9);
        if(now>=0 && now!==indices[i]) h.SwapItems(now,indices[i]);
      }
      return false;
    }
  }
  if(preferBackpack) {
    let dest=6;
    for(const item of created) {
      const slot=locate(h,item,9);
      if(slot<0 || slot>=6) continue;
      while(dest<9 && h.GetItemInSlot(dest)) dest++;
      if(dest>=9) break;
      h.SwapItems(slot,dest++);
    }
  }
  // 单件替换时保持原有快捷键和同部位优先级，哪怕前面有空格。
  if(taken.length===1 && created.length===1) {
    const slot=locate(h,created[0],9);
    if(slot!==indices[0]) h.SwapItems(slot,indices[0]);
  }
  for(const a of taken) UTIL_Remove(a);
  return true;
}

export function buff(h:Actor,name:string,duration:number,bonus:GearBonus) {
  const b=inventory(h);
  b.timed[name]={bonus,end:GameRules.GetGameTime()+duration};
}
