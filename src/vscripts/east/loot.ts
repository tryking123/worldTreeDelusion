import {Actor,live} from "../combat";
import {orbXpLimit} from "../experience";
import {Instance,inventory,key,notify} from "../items/state";
import {droppedBy,markDropped} from "../items/sale";
import {award,playerOf} from "../playerHero";

// 保护只随首次落地的实物存在，不用物品模板、购买者或永久绑定标记。
type MarkedItem=Instance & {eastLoot?:Loot;wtdSold?:boolean};
type Ground=CDOTA_Item_Physical & {eastLoot?:Loot};
type Loot={
  id:string;pos:Vector;item:MarkedItem;ground:Ground;
  owner?:PlayerID;until:number;amount?:number;claimed?:boolean;restoring?:boolean;
};
const supplies:Loot[]=[];
let installed=false;

/** J28497、55067。按人发奖和难度共用参战名单，保留暂时断线的玩家。 */
export function storyParticipant(pid:PlayerID) {
  return PlayerResource.IsValidPlayerID(pid) && PlayerResource.GetTeam(pid)===DotaTeam.GOODGUYS &&
    !PlayerResource.IsFakeClient(pid) && PlayerResource.GetConnectionState(pid)!==ConnectionState.ABANDONED;
}

/** 仅击杀赏金、任务计数和优先拾取需要击杀来源，实物掉落另查死者。 */
export function alliedKiller(e:EntityKilledEvent) {
  const id=e.entindex_attacker;
  const u=id!==undefined && id>0?EntIndexToHScript(id):undefined;
  return u && IsValidEntity(u) && u.IsBaseNPC() && u.GetTeamNumber()===DotaTeam.GOODGUYS?u:undefined;
}

export function onlineHeroes() {
  const team=DotaTeam.GOODGUYS,list:Actor[]=[];
  for(let i=1;i<=PlayerResource.GetPlayerCountForTeam(team);i++) {
    const pid=PlayerResource.GetNthPlayerIDOnTeam(team,i);
    if(pid<0 || !storyParticipant(pid) || PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid);
    if(live(h) && h.IsRealHero() && !h.IsIllusion() && h.GetTeamNumber()===team && playerOf(h)===pid) list.push(h);
  }
  return list;
}

function mark(d:Loot) {
  d.item.eastLoot=d;
  d.ground.eastLoot=d;
}

function release(d:Loot) {
  d.claimed=true;
  if(IsValidEntity(d.item)) d.item.eastLoot=undefined;
  if(IsValidEntity(d.ground)) d.ground.eastLoot=undefined;
}

function place(id:string,pos:Vector,owner?:PlayerID,amount?:number) {
  const item=CreateItem(key(id),undefined,undefined) as MarkedItem|undefined;
  if(!item) {print("[WTD-EAST] invalid loot",id);return;}
  item.dropAmount=amount;
  const ground=CreateItemOnPositionSync(pos,item);
  if(!ground) {print("[WTD-EAST] cannot place loot",id);UTIL_Remove(item);return;}
  const d:Loot={id,item,pos,ground,owner,amount,until:GameRules.GetGameTime()+(amount===undefined?10:120)};
  mark(d);
  if(amount!==undefined) supplies.push(d);
}

export function prizeDrop(id:string,h:Actor) {place(id,h.GetAbsOrigin(),playerOf(h));}

export function drop(id:string,pos:Vector,amount?:number) {
  const supply=id==="I00B" || id==="I00C" || id==="I00D" || id==="I00E";
  place(id,pos,undefined,supply?Math.max(0,Math.floor(amount ?? 1)):undefined);
}

/** J35837–40、28608、29639。每件独立抽取，按死亡点判定资格，不按散落后的物品位置。 */
export function dropOwned(id:string,pos:Vector,origin:Vector|undefined) {
  // 原图按击杀方的盟友选人。没有友方击杀者时保留实物，公开拾取。
  if(!origin) return place(id,pos);
  const near=onlineHeroes().filter(h=>h.GetAbsOrigin().__sub(origin).Length2D()<=1200);
  place(id,pos,near.length>0?playerOf(near[RandomInt(0,near.length-1)]):undefined);
}

/** J55064、55107–17。训练房的 999 标记只排除黄巾宝箱，不排除等级超过 5 的爆竹。 */
export function festivalLoot(level:number,pos:Vector,killer?:CDOTA_BaseNPC) {
  if(level<=5 || RandomInt(1,50)!==1) return false;
  // 原脚本在死亡事件中读了拾取者。这里按击杀者或其所属玩家保护，无有效玩家则公开。
  const pid=killer?playerOf(killer):-1;
  const owner=pid>=0 && storyParticipant(pid as PlayerID)?pid as PlayerID:undefined;
  place("I09Q",pos,owner);
  return true;
}

function canClaim(h:Actor,d:Loot) {
  if(d.claimed || d.amount!==undefined) return false;
  const pid=playerOf(h),remaining=Math.ceil(d.until-GameRules.GetGameTime());
  if(d.owner!==undefined && d.owner!==pid && remaining>0) {
    notify(h,"此物品归 "+PlayerResource.GetPlayerName(d.owner)+"，"+remaining+" 秒后可自由拾取",false);
    return false;
  }
  return true;
}

/** 点金不占用包裹格。先核验实物与容器，再和拾取共用同一份归属和终态。 */
export function canTransmute(h:Actor,ground:Ground,item:MarkedItem) {
  if(!IsValidEntity(ground) || !IsValidEntity(item) || item.wtdSold || item.GetContainer()!==ground ||
    ground.GetContainedItem()!==item) return false;
  const owner=droppedBy(item);
  if(owner!==undefined && owner!==playerOf(h)) {
    notify(h,"队友放下的装备不能直接点金",false);
    return false;
  }
  const d=item.eastLoot;
  return !d || (!d.restoring && d.item===item && d.ground===ground && canClaim(h,d));
}

export function consumeForGold(h:Actor,ground:Ground,item:MarkedItem) {
  if(!canTransmute(h,ground,item)) return false;
  item.wtdSold=true;
  if(item.eastLoot) release(item.eastLoot);
  UTIL_Remove(ground);
  if(IsValidEntity(item)) UTIL_Remove(item);
  return true;
}

function allowed(h:Actor,d:Loot) {
  if(!canClaim(h,d)) return false;
  for(let i=0;i<9;i++) {
    const item=h.GetItemInSlot(i);
    if(!item || item===d.item) return true;
  }
  notify(h,"物品仍在地面，请先腾出一个物品栏或背包空格",false);
  return false;
}

/** 下令时拦截，避免无资格或满包的玩家白跑一趟。补给可直接走近领取。 */
export function canPickEastLoot(e:ExecuteOrderFilterEvent) {
  if(e.entindex_target<=0) return true;
  const target=EntIndexToHScript(e.entindex_target) as Ground|MarkedItem|undefined;
  const d=target?.eastLoot;
  if(!d) return true;
  if(d.claimed) return false;
  const h=onlineHeroes().find(u=>Object.values(e.units).includes(u.entindex()) &&
    (e.issuer_player_id_const<0 || playerOf(u)===e.issuer_player_id_const));
  if(!h) return false;
  return d.amount!==undefined || allowed(h,d);
}

// 拒绝入包时引擎可能已经摘掉容器。下一帧仅补回没有成功拾取且已离地的同一件掉落。
function restore(d:Loot) {
  if(d.restoring) return;
  d.restoring=true;
  GameRules.GetGameModeEntity().SetContextThink("wtd_loot_"+d.item.entindex(),()=>{
    d.restoring=false;
    if(d.claimed) return undefined;
    if(IsValidEntity(d.item)) {
      const ground=d.item.GetContainer() as Ground|undefined;
      if(ground && IsValidEntity(ground)) {d.ground=ground;mark(d);return undefined;}
    } else {
      const item=CreateItem(key(d.id),undefined,undefined);
      if(!item) return undefined;
      d.item=item;
      d.item.dropAmount=d.amount;
    }
    if(IsValidEntity(d.ground)) UTIL_Remove(d.ground);
    d.ground=CreateItemOnPositionSync(d.pos,d.item);
    if(IsValidEntity(d.ground)) mark(d);
    return undefined;
  },.03);
}

// J39557–39612。资源以拾取者为中心分给范围内每位英雄，不计作击杀赏金。
function share(d:Loot,picker:Actor,team:Actor[]) {
  const n=d.amount!;
  const center=picker.GetAbsOrigin();
  for(const h of team) {
    if(h.GetAbsOrigin().__sub(center).Length2D()>1200) continue;
    const c=inventory(h).counters;
    if(d.id==="I00B") {
      award(h,n,ModifyGoldReason.UNSPECIFIED);
      SendOverheadEventMessage(undefined,OverheadAlert.GOLD,h,n,undefined);
    } else if(d.id==="I00C") c.wood=(c.wood ?? 0)+n;
    else if(d.id==="I00D") c.seed=(c.seed ?? 0)+n;
    else if(d.id==="I00E" && h.GetCurrentXP()<orbXpLimit) {
      h.AddExperience(n,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
      SendOverheadEventMessage(undefined,OverheadAlert.XP,h,n,undefined);
    }
  }
}

function nearby(h:Actor,d:Loot) {
  const p=h.GetAbsOrigin();
  return p.__sub(d.pos).Length2D()<=150 && GridNav.CanFindPath(p,d.pos);
}

function collectSupplies() {
  if(supplies.length===0 || GameRules.IsGamePaused()) return .15;
  const team=onlineHeroes(),now=GameRules.GetGameTime();
  for(let i=supplies.length-1;i>=0;i--) {
    const d=supplies[i];
    if(!d.claimed) {
      if(d.restoring) continue;
      if(!IsValidEntity(d.item) || !IsValidEntity(d.ground) || d.item.GetContainer()!==d.ground) {
        // 只处理首次落地的实物。已离地或被其他系统移走时，不能回收玩家持有的物品。
        release(d);
        supplies.splice(i,1);
        continue;
      }
      if(now<d.until) {
        const picker=team.find(h=>nearby(h,d));
        if(!picker) continue;
        d.claimed=true;
        share(d,picker,team);
      }
    }
    release(d);
    if(IsValidEntity(d.ground)) UTIL_Remove(d.ground);
    if(IsValidEntity(d.item)) UTIL_Remove(d.item);
    supplies.splice(i,1);
  }
  return .15;
}

export function installEastLoot() {
  if(installed) return;
  installed=true;
  const mode=GameRules.GetGameModeEntity();
  mode.SetContextThink("wtd_east_supplies",collectSupplies,.15);
  mode.SetItemAddedToInventoryFilter(function(e) {
    const item=EntIndexToHScript(e.item_entindex_const) as MarkedItem|undefined;
    if(item?.wtdSold) return false;
    if(item && droppedBy(item)!==undefined) markDropped(item,undefined);
    const d=item?.eastLoot;
    if(!d) return true;
    if(d.claimed) return false;
    const team=onlineHeroes(),h=team.find(u=>u.entindex()===e.inventory_parent_entindex_const);
    if(h && d.amount!==undefined && nearby(h,d) && GameRules.GetGameTime()<d.until) {
      // 入包过滤期间不能删除实体。先标记已领取，下次轮询只清理，不再分配。
      d.claimed=true;
      share(d,h,team);
      return false;
    }
    if(!h || !allowed(h,d)) {restore(d);return false;}
    // J42825–44。通过入包检查即结束首次保护，之后转移、存取、再丢出不重新上锁。
    release(d);
    return true;
  },mode);
}
