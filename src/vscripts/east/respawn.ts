import {Actor,live} from "../combat";
import {inventory} from "../items/state";
import {playerOf} from "../playerHero";
import {point} from "./locations";
import {followArrival,home,homeName} from "./services";

/** J5897、27856、29736、30357、30785、30893。普通阵亡与回城共享全队当前剧情点。 */
export function bindHome(h:Actor) {
  const p=point(home());
  if(p) {
    h.wtdSpawn=p;
    // 重生道具和永恒古盾触发时，避免英雄先短暂出现在剧情入口。
    const perm=h.wtdPerm;
    const here=perm?.returnFromShield===1 ? Vector(perm.shieldX,perm.shieldY,perm.shieldZ) : inventory(h).reviveHere;
    h.SetRespawnPosition(here ?? p);
  }
  return p;
}

export function respawnTrack(h:Actor) {
  const here=inventory(h).reviveHere || h.wtdPerm?.returnFromShield===1;
  return "阵亡 · "+Math.max(0,Math.ceil(h.GetTimeUntilRespawn()))+" 秒后在"+(here?"原地":homeName())+"复活";
}

const waiting:Partial<Record<PlayerID,Actor>>={};
export function markDead(pid:PlayerID,h:Actor) {
  if(waiting[pid]===h || inventory(h).counters.sparring===1) return;
  waiting[pid]=h;
  bindHome(h);
}

/** J39412–15 在倒计时结束时读取复活点。只接管同一主英雄的真实死亡，保留开局出生位、转生换将和比武复归。 */
export function installEastRespawns() {
  ListenToGameEvent("entity_killed",e=>{
    const h=EntIndexToHScript(e.entindex_killed) as Actor|undefined;
    if(!h || !IsValidEntity(h) || !h.wtdId || !h.IsRealHero() || h.IsIllusion()) return;
    const pid=playerOf(h);
    if(pid>=0 && PlayerResource.GetSelectedHeroEntity(pid)===h) markDead(pid,h);
  },undefined);
  ListenToGameEvent("npc_spawned",e=>{
    const h=EntIndexToHScript(e.entindex) as Actor|undefined;
    if(!h || !IsValidEntity(h) || !h.wtdId) return;
    const pid=playerOf(h);
    if(pid<0 || waiting[pid]!==h) return;
    delete waiting[pid];
    const bag=inventory(h),here=bag.reviveHere,shield=h.wtdPerm?.returnFromShield===1;
    delete bag.reviveHere;
    if(bag.counters.sparring===1) return;
    // npc_spawned 回调期间引擎仍会放置英雄。下一帧再校正，避免被天辉开局点覆盖。
    GameRules.GetGameModeEntity().SetContextThink("east_respawn_"+pid,()=>{
      if(!live(h) || PlayerResource.GetSelectedHeroEntity(pid)!==h || bag.counters.sparring===1) return undefined;
      const checkpoint=bindHome(h);
      // 转职盾牌守卫由自己的技能恢复位置和特效。
      const target=here ?? checkpoint;
      if(!shield && target) FindClearSpaceForUnit(h,target,true);
      if(PlayerResource.GetConnectionState(pid)===ConnectionState.CONNECTED) followArrival(pid,h);
      return undefined;
    },.03);
  },undefined);
}
