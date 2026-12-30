import {Actor,live} from "../combat";
import {award,playerOf} from "../playerHero";
import {medalStatus} from "./medal";
import {refreshCarried} from "./passives";
import {canDrop,markDropped,salePrice,saleWood} from "./sale";
import {idOf,Instance,inventory,labels,locate} from "./state";
export {canDrop};

const first=9,limit=45;
type Request={action:string;from:number;to:number;source:number;target:number;hero?:number;
  token?:number;count?:number;gold?:number;wood?:number};
type Cell={ent:number;id:string;detail:string;count:number;price:number;wood:number;drop:number};
type View={hero:number;action:string;token:number;slots:Record<string,Cell>;carried:Record<string,Cell>;used:number;message:string};
type StoredItem=Instance & {storageEnd?:number};
declare global {
  interface CustomGameEventDeclarations {
    wtd_storage:Request;
    wtd_storage_info:View;
  }
}

function shelf(h:Actor) {
  const b=inventory(h);
  return b.storage ?? (b.storage={});
}
function peek(h:Actor,slot:number):StoredItem|undefined {
  if(slot<first) return h.GetItemInSlot(slot) as Instance|undefined;
  const items=shelf(h),it=items[slot];
  if(it && (!IsValidEntity(it) || it.IsNull())) {delete items[slot];return;}
  return it;
}
function free(h:Actor,start:number,end:number) {
  for(let i=start;i<end;i++) if(!peek(h,i)) return i;
  return -1;
}
function owned(it:Instance,pid:PlayerID) {
  return idOf(it)!==undefined && (it.bound===undefined || it.bound===pid) &&
    (it.labOwner===undefined || it.labOwner===pid);
}
function numberIn(x:number,low:number) {
  return typeof x==="number" && x>=low && x<limit && Math.floor(x)===x;
}
function busy(it:Instance) {return it.IsInAbilityPhase() || it.IsChanneling();}

function putAway(h:Actor,it:StoredItem) {
  it.storageEnd=GameRules.GetGameTime()+it.GetCooldownTimeRemaining();
  h.TakeItem(it);
  if(locate(h,it,first)<0) return true;
  delete it.storageEnd;
  return false;
}

// 仓库保存原实体，按引擎实际落格结算。换位和回收都失败时也只能保留一份引用。
function equip(h:Actor,it:StoredItem,slot:number) {
  h.AddItem(it);
  let i=locate(h,it,9);
  if(i<0) {
    const ground=it.GetContainer();
    if(ground) UTIL_Remove(ground);
    return -1;
  }
  if(i!==slot) h.SwapItems(i,slot);
  if(h.GetItemInSlot(slot)===it) i=slot;
  else {
    h.TakeItem(it);
    i=locate(h,it,9);
    if(i<0) return -1;
  }
  const remaining=(it.storageEnd ?? 0)-GameRules.GetGameTime();
  if(remaining>it.GetCooldownTimeRemaining()+.05) it.StartCooldown(remaining);
  delete it.storageEnd;
  return i;
}

function move(h:Actor,e:Request):string {
  if(!numberIn(e.from,0) || !numberIn(e.to,-3) || e.from===e.to) return "位置无效";
  const source=peek(h,e.from),pid=playerOf(h);
  if(!source || source.entindex()!==e.source || !owned(source,pid)) return "原物品已变动";
  let to=e.to;
  if(to<0) {
    if((e.from<first)!==(to===-1)) return "请重新选择目标格";
    to=to===-1?free(h,first,limit):to===-2?free(h,0,6):free(h,6,first);
    if(to<0) return (e.to===-1?"仓库":e.to===-2?"主栏":"随身背包")+"已满";
  }
  const name=labels[idOf(source)!];
  const target=peek(h,to);
  if((target?.entindex() ?? -1)!==e.target || (target && !owned(target,pid))) return "目标格已变动";
  if(busy(source) || (target && busy(target))) return "正在使用该物品";
  if(e.from<first && to<first) {
    h.SwapItems(e.from,to);
    if(h.GetItemInSlot(to)!==source) return "当前无法换位";
    refreshCarried(h);
    return "已调整行囊位置";
  }
  const items=shelf(h);
  if(e.from>=first && to>=first) {
    items[e.from]=target;
    items[to]=source;
    return "已调整仓库位置";
  }

  const slot=e.from<first?e.from:to,store=e.from<first?to:e.from;
  const outgoing=e.from<first?source:target,incoming=e.from<first?target:source;
  if(incoming && (incoming.GetContainer() || locate(h,incoming,9)>=0)) return "请重新打开仓库";
  if(outgoing && !putAway(h,outgoing)) return "暂时无法存入";
  const actual=incoming?equip(h,incoming,slot):slot;
  if(actual<0) {
    const restored=outgoing?equip(h,outgoing,slot):slot;
    if(outgoing && restored<0) {
      const backup=free(h,first,limit);
      if(backup>=first) items[backup]=outgoing;
      else CreateItemOnPositionSync(h.GetAbsOrigin(),outgoing);
      refreshCarried(h);
      return backup>=first?"换位失败，原物品已存入其他空格":"换位失败，原物品已放在脚下";
    }
    if(restored!==slot) {
      refreshCarried(h);
      return "取出失败，原物品已退回行囊第 "+(restored+1)+" 格";
    }
    return "取出失败，物品仍在仓库";
  }
  items[store]=outgoing;
  refreshCarried(h);
  if(actual!==slot) return (outgoing?"已交换":"已取出")+"，物品已放入行囊第 "+(actual+1)+" 格";
  return (outgoing && incoming?"已交换":outgoing?"已存入":"已取出")+" · "+name;
}

/** 从第一格依次填入空位，不换走已有物品。整批只刷新一次，防止装备生效时改动下一件材料。 */
function transferAll(h:Actor,deposit:boolean) {
  const items=shelf(h),pid=playerOf(h);
  const start=deposit?0:first,end=deposit?first:limit;
  let moved=0,left=0;
  for(let i=start;i<end;i++) {
    const it=peek(h,i);
    if(!it) continue;
    const dest=deposit?free(h,first,limit):free(h,0,first);
    if(dest<0 || !owned(it,pid) || busy(it)) {left++;continue;}
    if(deposit) {
      if(!putAway(h,it)) {left++;continue;}
      items[dest]=it;
    } else {
      if(it.GetContainer() || locate(h,it,first)>=0 || equip(h,it,dest)<0) {left++;continue;}
      delete items[i];
    }
    moved++;
  }
  if(moved>0) refreshCarried(h);
  if(moved===0 && left===0) return deposit?"行囊是空的":"仓库是空的";
  const full=deposit?free(h,first,limit)<0:free(h,0,first)<0;
  const reason=full?(deposit?"仓库已满":"行囊已满"):"暂时无法移动";
  return (deposit?"已存入":"已取出")+" "+moved+" 件"+(left>0?"，"+reason+"，"+left+" 件留在原处":"");
}

function drop(h:Actor,e:Request) {
  if(!numberIn(e.from,0) || e.from>=first) return "请先取到行囊再丢弃";
  const it=peek(h,e.from),pid=playerOf(h);
  if(!it || it.entindex()!==e.source || !owned(it,pid)) return "原物品已变动";
  if(!canDrop(it)) return "绑定物品、测试品或不可丢弃的物品无法放到地面";
  if(busy(it)) return "正在使用该物品";
  const name=labels[idOf(it)!];
  // 由引擎直接移出原实体。物品的充能、成长、强化和冷却均随本体保留。
  h.DropItemAtPositionImmediate(it,h.GetAbsOrigin());
  if(locate(h,it,first)>=0) return "当前无法丢弃";
  markDropped(it,pid);
  refreshCarried(h);
  return "已放在脚下 · "+name;
}

/** 先核对本次选中的全部实物和回收价，成功移出后只给当前主英雄结算一次。 */
function sell(h:Actor,e:Request) {
  const all=e.action==="sell_all",pid=playerOf(h);
  if(!all && !numberIn(e.from,0)) return "位置无效";
  const entries:{slot:number;item:Instance}[]=[];
  let gold=0,wood=0;
  for(let i=all?first:e.from;i<(all?limit:e.from+1);i++) {
    const it=peek(h,i);
    if(!all && it?.entindex()!==e.source) return "原物品已变动";
    if(!it || !owned(it,pid)) continue;
    const g=salePrice(it),w=saleWood(it);
    if(g<=0 && w<=0) continue;
    if(busy(it)) return "有装备正在使用，请稍后再试";
    if(it.GetContainer() || (i>=first && locate(h,it,first)>=0)) return "装备位置已变化，请重新打开仓库";
    entries.push({slot:i,item:it});
    gold+=g;wood+=w;
  }
  if(entries.length===0) return all?"仓库没有可出售的装备":"该物品无法出售";
  if((all || e.count!==undefined) && e.count!==entries.length ||
     (all || e.gold!==undefined) && e.gold!==gold || (all || e.wood!==undefined) && e.wood!==wood)
    return "装备或回收价已变化，请重新确认";
  const items=shelf(h);
  for(const {slot,item} of entries) {
    if(slot<first) {
      // 随身栏只支持逐件出售。整批出售始终只清理仓库中的可售装备。
      h.TakeItem(item);
      if(locate(h,item,first)>=0) return "装备暂时无法移除，未出售";
    } else delete items[slot];
    UTIL_Remove(item);
  }
  if(!all && e.from<first) refreshCarried(h);
  if(gold>0) award(h,gold,ModifyGoldReason.UNSPECIFIED);
  const counters=inventory(h).counters;
  if(wood>0) counters.wood=(counters.wood ?? 0)+wood;
  const value=(gold>0?gold+" 金":"")+(gold>0 && wood>0?"、":"")+(wood>0?wood+" 木":"");
  return "已出售 "+entries.length+" 件装备，获得 "+value;
}

function snapshot(h:Actor,message:string,action="") {
  const view:View={hero:h.entindex(),action,token:0,slots:{},carried:{},used:0,message};
  let stamp=String(view.hero);
  for(let i=0;i<limit;i++) {
    const it=peek(h,i),id=idOf(it);
    if(!it || !id) continue;
    const hints:string[]=[];
    if(it.medal) hints.push(medalStatus(it)+" · 力 "+it.medal.str+" 敏 "+it.medal.agi+" 智 "+it.medal.int);
    if(it.kills!==undefined) hints.push("击杀 "+it.kills);
    if(it.souls!==undefined) hints.push("灵魂 "+it.souls);
    if(it.seal!==undefined) hints.push("解封 "+it.seal+"/11");
    if(it.labOwner!==undefined) hints.push("测试品");
    const ent=it.entindex(),count=it.GetCurrentCharges(),detail=hints.join(" · ");
    const price=salePrice(it),wood=saleWood(it),drop=i<first && canDrop(it)?1:0;
    const dest=i<first?view.carried:view.slots;
    dest[String(i)]={ent,id,detail,count,price,wood,drop};
    if(i>=first) view.used++;
    stamp+="|"+[i,ent,id,count,price,wood,drop,detail].join(",");
  }
  return {view,stamp};
}

export function installStorage() {
  const watching:Partial<Record<PlayerID,{stamp:string;token:number}>>={},next:Partial<Record<PlayerID,number>>={};
  let serial=0;
  function act(h:Actor,pid:PlayerID,e:Request) {
    if((next[pid] ?? 0)>Time()) return "请稍后再试";
    next[pid]=Time()+.08;
    if(e.hero!==undefined && e.hero!==h.entindex()) return "英雄已变更，请重新选择物品";
    if(inventory(h).counters.sparring===1) return "比武期间不能存取、丢弃或出售物品";
    if(!live(h) || GameRules.IsGamePaused() || h.IsChanneling() || h.IsStunned() || h.HasModifier("modifier_wtd_recast"))
      return "当前无法操作物品";
    if(e.action==="move") return move(h,e);
    if(e.action==="drop") return drop(h,e);
    // 批量操作和出售必须仍对应打开时看见的整份库存。同一格换了实物，也不能沿用旧确认。
    const prior=watching[pid];
    if(!prior || prior.token!==e.token || prior.stamp!==snapshot(h,"").stamp) return "物品已变化，请重新确认";
    if(e.action==="sell" || e.action==="sell_all") return sell(h,e);
    return transferAll(h,e.action==="deposit_all");
  }
  function update(pid:PlayerID,request?:Request) {
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS ||
      PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) {delete watching[pid];return;}
    const p=PlayerResource.GetPlayer(pid),h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
    if(!p || !h || h.IsNull() || !h.wtdId || playerOf(h)!==pid || !h.IsRealHero() || h.IsIllusion()) return;
    const message=request && request.action!=="open"?act(h,pid,request):"";
    const prior=watching[pid];
    const {stamp,view}=snapshot(h,message,request?.action);
    view.token=prior?.stamp===stamp?prior.token:++serial;
    if(request || prior?.stamp!==stamp) CustomGameEventManager.Send_ServerToPlayer(p,"wtd_storage_info",view);
    // 行囊直接丢地也需要回执，但不应因此长期订阅仓库同步。
    if(prior || request?.action==="open") watching[pid]={stamp,token:view.token};
  }
  CustomGameEventManager.RegisterListener("wtd_storage",(sender,e)=>{
    const pid=e.PlayerID;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS || !PlayerResource.IsValidPlayerID(pid) ||
      PlayerResource.GetPlayer(pid)?.entindex()!==sender) return;
    if(e.action==="close") {delete watching[pid];return;}
    if(e.action==="open" || e.action==="drop" || (watching[pid] &&
       ["move","sell","sell_all","deposit_all","withdraw_all"].includes(e.action))) update(pid,e);
  });
  GameRules.GetGameModeEntity().SetContextThink("wtd_storage_sync",()=>{
    if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
    for(const pid in watching) update(Number(pid) as PlayerID);
    return .5;
  },.5);
}
