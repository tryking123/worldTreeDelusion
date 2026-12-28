import {Actor,live} from "../combat";
import {playerOf} from "../playerHero";
import {medalStatus} from "./medal";
import {refreshCarried} from "./passives";
import {idOf,Instance,inventory,labels,locate} from "./state";

const first=9,limit=45;
type Request={action:string;from:number;to:number;source:number;target:number};
type Cell={ent:number;id:string;detail:string;count:number};
type View={slots:Record<string,Cell>;used:number;message:string};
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
  if(!live(h) || GameRules.IsGamePaused() || h.IsChanneling() || h.IsStunned() || h.HasModifier("modifier_wtd_recast"))
    return "当前无法移动物品";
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
  if(source.IsInAbilityPhase() || source.IsChanneling() || target?.IsInAbilityPhase() || target?.IsChanneling()) return "正在使用该物品";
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
  if(outgoing) {
    outgoing.storageEnd=GameRules.GetGameTime()+outgoing.GetCooldownTimeRemaining();
    h.TakeItem(outgoing);
    if(locate(h,outgoing,9)>=0) {delete outgoing.storageEnd;return "暂时无法存入";}
  }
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

function snapshot(h:Actor,message:string) {
  const view:View={slots:{},used:0,message};
  let stamp="";
  for(let i=first;i<limit;i++) {
    const it=peek(h,i),id=idOf(it);
    if(!it || !id) continue;
    const hints:string[]=[];
    if(it.medal) hints.push(medalStatus(it)+" · 力 "+it.medal.str+" 敏 "+it.medal.agi+" 智 "+it.medal.int);
    if(it.kills!==undefined) hints.push("击杀 "+it.kills);
    if(it.souls!==undefined) hints.push("灵魂 "+it.souls);
    if(it.seal!==undefined) hints.push("解封 "+it.seal+"/11");
    if(it.labOwner!==undefined) hints.push("测试品");
    const ent=it.entindex(),count=it.GetCurrentCharges();
    view.slots[String(i)]={ent,id,detail:hints.join(" · "),count};
    view.used++;stamp+="|"+i+","+ent+","+count;
  }
  return {view,stamp};
}

export function installStorage() {
  const watching:Partial<Record<PlayerID,string>>={},next:Partial<Record<PlayerID,number>>={};
  function update(pid:PlayerID,request?:Request) {
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS ||
      PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) {delete watching[pid];return;}
    const p=PlayerResource.GetPlayer(pid),h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
    if(!p || !h || h.IsNull() || !h.wtdId || playerOf(h)!==pid || !h.IsRealHero() || h.IsIllusion()) return;
    let message="";
    if(request?.action==="move") {
      if((next[pid] ?? 0)>Time()) message="请稍后再试";
      else {next[pid]=Time()+.08;message=move(h,request);}
    }
    const {stamp,view}=snapshot(h,message);
    if(request || watching[pid]!==stamp) CustomGameEventManager.Send_ServerToPlayer(p,"wtd_storage_info",view);
    watching[pid]=stamp;
  }
  CustomGameEventManager.RegisterListener("wtd_storage",(sender,e)=>{
    const pid=e.PlayerID;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS || !PlayerResource.IsValidPlayerID(pid) ||
      PlayerResource.GetPlayer(pid)?.entindex()!==sender) return;
    if(e.action==="close") {delete watching[pid];return;}
    if(e.action==="open" || (e.action==="move" && watching[pid]!==undefined)) update(pid,e);
  });
  GameRules.GetGameModeEntity().SetContextThink("wtd_storage_sync",()=>{
    if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
    for(const pid in watching) update(Number(pid) as PlayerID);
    return .5;
  },.5);
}
