import {Actor,live} from "../combat";
import {canDrop,droppedBy,markDropped,salePrice,saleWood} from "../items/sale";
import {idOf,Instance,inventory,labels,locate,notify} from "../items/state";
import {award,playerOf} from "../playerHero";
import {canTransmute,consumeForGold,onlineHeroes} from "./loot";

// J4932–36、54570–90，LTrc_0046 至 0050。编号只对应这五个可破坏物，普通树木和野怪不计入。
const sites=[
  [7936,-6976,125],[6976,-8960,326],[7168,-9344,47],[8384,-8960,10],[7680,-7104,327]
];
const rocks:CDOTA_BaseNPC[]=[];
const walking:Partial<Record<PlayerID,CDOTA_Item_Physical>>={};
let broken=0;
export function remainingRocks() {return rocks.filter(u=>live(u));}
export function brokenRocks() {return broken;}
export function alchemyProgress() {
  return broken===sites.length?"树上开花已完成 · A 地面装备点金":"树上开花 · 常山岩石堆 "+broken+"/"+sites.length+"，舆图可定位";
}

export function installAlchemy() {
  LinkLuaModifier("modifier_wtd_rock","east/npc",LuaModifierMotionType.NONE);
  for(const [x,y,yaw] of sites) {
    // 岩石保留原图平面坐标。地形阻挡是解谜的一部分，英雄可以位移到岩石旁。
    const p=GetGroundPosition(Vector(x,y,0),undefined);
    const u=CreateUnitByName("npc_wtd_alchemy_rock",p,false,undefined,undefined,DotaTeam.BADGUYS);
    if(!live(u)) {print("[WTD-EAST] missing rock",x,y);continue;}
    u.SetNeverMoveToClearSpace(true);
    u.SetIdleAcquire(false);
    const angle=yaw*Math.PI/180;
    u.SetForwardVector(Vector(Math.cos(angle),Math.sin(angle),0));
    u.AddNewModifier(u,undefined,"modifier_wtd_rock",{});
    rocks.push(u);
  }
  ListenToGameEvent("entity_killed",e=>{
    if(broken===sites.length) return;
    const u=EntIndexToHScript(e.entindex_killed) as CDOTA_BaseNPC|undefined;
    if(!u || !IsValidEntity(u) || u.IsAlive()) return;
    const index=rocks.indexOf(u);
    if(index<0) return;
    rocks.splice(index,1);
    broken++;
    if(broken===sites.length) {
      GameRules.SendCustomMessage("三十六计 · 树上开花已完成！全队获得点金术。按 A 攻击地面装备可按回收价出售。",0,0);
    } else for(const h of onlineHeroes()) notify(h,alchemyProgress());
  },undefined);
}

function inRange(h:Actor,p:Vector) {
  return h.GetAbsOrigin().__sub(p).Length2D()<=Math.max(250,h.Script_GetAttackRange()) &&
    IsLocationVisible(h.GetTeamNumber(),p);
}

/** J42389–42436。只结算明确攻击的地面物品，重验同一件实物并先移除再入账。 */
function sell(h:Actor,ground:CDOTA_Item_Physical,it:Instance) {
  if(!live(h) || !IsValidEntity(ground) || !IsValidEntity(it) || !inRange(h,ground.GetAbsOrigin()) ||
    h.IsDisarmed() || h.IsStunned() || inventory(h).counters.sparring===1) return;
  const gold=salePrice(it),wood=saleWood(it),name=labels[idOf(it) ?? ""];
  if(gold+wood===0 || !consumeForGold(h,ground,it)) return;
  if(gold>0) {
    award(h,gold,ModifyGoldReason.UNSPECIFIED);
    SendOverheadEventMessage(undefined,OverheadAlert.GOLD,h,gold,undefined);
  }
  if(wood>0) {
    const n=inventory(h).counters;
    n.wood=(n.wood ?? 0)+wood;
  }
  notify(h,"树上开花 · "+name+(gold>0?" +"+gold+" 金":"")+(wood>0?" +"+wood+" 木":""));
}

function orderHero(e:ExecuteOrderFilterEvent) {
  const issuer=e.issuer_player_id_const;
  return onlineHeroes().find(u=>(issuer<0 || issuer===playerOf(u)) && Object.values(e.units).includes(u.entindex()));
}

// 原生拖放可能要先走路。下一条订单（包括队友点金）开始时再核验是否真的落地，
// 未落地就取消、换人、存入仓库时都不写归属。Shift 排队可以连续放下多件。
const dropping:{h:Actor;pid:PlayerID;it:Instance}[]=[];
function settleDrops(e:ExecuteOrderFilterEvent) {
  for(let i=dropping.length-1;i>=0;i--) {
    const {h,pid,it}=dropping[i];
    if(IsValidEntity(it)) {
      const g=it.GetContainer();
      if(g && IsValidEntity(g) && g.GetContainedItem()===it) {
        if(droppedBy(it)===undefined) markDropped(it,pid);
      } else if(live(h) && locate(h,it,9)>=0 &&
        (e.queue===1 || e.issuer_player_id_const!==pid || !Object.values(e.units).includes(h.entindex()))) continue;
    }
    dropping.splice(i,1);
  }
}
function nativeDrop(e:ExecuteOrderFilterEvent) {
  const h=orderHero(e);
  if(!h || inventory(h).counters.sparring===1) return false;
  const index=e.entindex_ability>0?e.entindex_ability:e.entindex_target;
  const it=index>0?EntIndexToHScript(index) as Instance|undefined:undefined;
  if(!it || !IsValidEntity(it) || locate(h,it,9)<0) return false;
  if(!idOf(it)) return true;
  if(!canDrop(it) || it.IsInAbilityPhase() || it.IsChanneling()) {
    notify(h,"绑定物品、测试品或正在使用的物品无法放到地面",false);
    return false;
  }
  if(!dropping.some(d=>d.it===it)) dropping.push({h,pid:playerOf(h),it});
  return true;
}

export function alchemyOrder(e:ExecuteOrderFilterEvent) {
  const issuer=e.issuer_player_id_const;
  if(dropping.length>0) settleDrops(e);
  if(issuer>=0 && walking[issuer] && e.queue!==1) delete walking[issuer];
  if(e.order_type===UnitOrder.DROP_ITEM || e.order_type===UnitOrder.DROP_ITEM_AT_FOUNTAIN) return nativeDrop(e);
  if(e.order_type!==UnitOrder.ATTACK_TARGET || e.entindex_target<=0) return true;
  const target=EntIndexToHScript(e.entindex_target);
  if(!target || !IsValidEntity(target) || target.GetClassname()!=="dota_item_drop") return true;
  const ground=target as CDOTA_Item_Physical,it=ground.GetContainedItem() as Instance|undefined;
  if(!it || !IsValidEntity(it) || !idOf(it)) return true;
  const h=orderHero(e);
  if(!h || inventory(h).counters.sparring===1) return false;
  if(broken<sites.length) {notify(h,alchemyProgress(),false);return false;}
  if(!canTransmute(h,ground,it)) return false;
  if(salePrice(it)+saleWood(it)===0) {notify(h,"仅可点金有回收价的非绑定装备",false);return false;}
  const pid=playerOf(h),p=ground.GetAbsOrigin();
  if(inRange(h,p)) {sell(h,ground,it);return false;}
  if(!GridNav.CanFindPath(h.GetAbsOrigin(),p)) {notify(h,"无法走近这件装备",false);return false;}
  // 远处点 A 保留走近的行为，走近期间改令、掉线、换将或已被拾取就放弃。
  walking[pid]=ground;
  const limit=GameRules.GetGameTime()+15,life=h.wtdLife;
  let started=false;
  GameRules.GetGameModeEntity().SetContextThink("wtd_alchemy_"+pid,()=>{
    if(walking[pid]!==ground) return undefined;
    if(live(h) && life===h.wtdLife && PlayerResource.GetSelectedHeroEntity(pid)===h &&
      PlayerResource.GetConnectionState(pid)===ConnectionState.CONNECTED && GameRules.GetGameTime()<limit &&
      IsValidEntity(ground) && IsValidEntity(it) && it.GetContainer()===ground && inventory(h).counters.sparring!==1) {
      if(!inRange(h,ground.GetAbsOrigin())) {
        if(!started) {
          started=true;
          // 部分客户端会把服务端的走近命令送回订单过滤器。
          h.MoveToPosition(p);
          walking[pid]=ground;
        }
        return .1;
      }
      h.Stop();
      sell(h,ground,it);
    }
    delete walking[pid];
    return undefined;
  },.03);
  return false;
}
