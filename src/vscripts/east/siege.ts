import {live} from "../combat";
import {city,advanceCity,beginDefense,endDefense} from "./city";
import {eastUnit} from "./cast";
import {point} from "./locations";
import {monsterStats,units} from "./monsters";
import {applyMonster} from "./monsterUnit";
import {riverState} from "./river";
import {siegeBatches,siegeInterval,siegeLoot,siegeTick,siegeWaves} from "./siegeData";
import {drop,dropOwned} from "./wild";
import {festivalLoot} from "./loot";
import {lootSpot,siegeGrowth} from "./campaignLoot";
import {storyBossBusy,storyBossRemove,storyBossSpawn,storyBossTick} from "./storyBoss";
import {installTroops,troopSpawn,troopTick,troopRemove} from "./siegeTroops";
import {installCommanders,commandSpawn,commandTick,commandRemove} from "./siegeBoss";

type Order={raw:string;lane:string;levels:number;retry?:number};
type Soldier=Order & {unit:CDOTA_BaseNPC;index:EntityIndex;step:number;dest:Vector;last:Vector;stuck:number;next:number};
type Reward=(raw:string,levels:number,pos:Vector,killer:CDOTA_BaseNPC)=>void;
const army:Record<number,Soldier>={},queue:Order[]=[];
const lanes=["l","m","r"];
let cycle=0,batch=0,active=0,orders=0,settled=false;
let pay:Reward;

/** J36520。独立首领预告时原波数临时回退 1，越过物编末项后仍保留最后一档。 */
export function trainingRaw() {
  const row=siegeWaves[cycle-1],next=siegeWaves[cycle];
  let wave=cycle>0?row.wave+1:6;
  if(next?.boss && city.clock-cycle*siegeInterval>=90) wave--;
  return siegeWaves.find(w=>!w.boss && w.wave===Math.min(41,wave))!.raw;
}

function missionName(index:number) {
  const w=siegeWaves[index];
  return (w.boss?"首领 · ":"第 "+w.wave+" 波 · ")+(w.heroName ?? w.name);
}
export function defenseTrack() {
  const now=GameRules.GetGameTime();
  if(city.stage==="waiting") return "";
  if(city.stage==="saved") return "荆州守成 · 卢瑟儿已败，东卷主线完成";
  if(city.stage==="fallen") return "荆州失守 · "+Math.max(0,Math.ceil(city.finish-now))+" 秒后结束";
  const u=city.fort;
  const hp=live(u)?Math.ceil(u.GetHealth())+"/"+u.GetMaxHealth():"失守";
  const guard=Math.ceil(Math.max(city.shield,city.recover)-now);
  const delay=Math.ceil(city.halt-now);
  const wait=Math.max(0,Math.ceil((cycle+1)*siegeInterval-city.clock));
  const head="城防 "+city.level+" 级　"+hp+(guard>0?"　无敌 "+guard+" 秒":"");
  const current=cycle>0?missionName(cycle-1)+"　场上 "+active:"吴军集结";
  const next=delay>0?"暂停出兵 "+delay+" 秒":cycle<siegeWaves.length?missionName(cycle)+"　"+wait+" 秒":"击败卢瑟儿本体";
  return head+"\n"+current+"\n"+next;
}

function release(s:Soldier,remove=false) {
  if(army[s.index]!==s) return;
  delete army[s.index];active--;
  storyBossRemove(s.raw,s.unit);
  troopRemove(s.raw,s.unit);
  commandRemove(s.unit);
  if(remove && live(s.unit) && s.unit.GetTeamNumber()===DotaTeam.BADGUYS) UTIL_Remove(s.unit);
}
function cleanup() {
  for(const id in army) release(army[id],true);
  queue.length=0;
}

function queueOrders() {
  // J31911–32079。150 秒计时与清场无关，六次首领出场各占一个完整周期。
  if(cycle<siegeWaves.length && city.clock>=(cycle+1)*siegeInterval) {
    cycle++;batch=0;orders=0;
    GameRules.SendCustomMessage("荆州 · "+missionName(cycle-1)+(siegeWaves[cycle-1].boss?"，中路来袭！":"，三路进攻！"),0,0);
    print("[WTD-SIEGE] cycle",cycle,siegeWaves[cycle-1].raw,"active",active);
  }
  if(cycle===0) return;
  const wave=siegeWaves[cycle-1],age=city.clock-cycle*siegeInterval;
  const limit=wave.boss?1:siegeBatches;
  while(batch<limit && age>=batch*siegeTick) {
    if(wave.boss) queue.push({raw:wave.raw,lane:"m",levels:0});
    else for(const lane of lanes) queue.push({raw:wave.raw,lane,levels:0});
    batch++;
  }
  if(batch===limit && wave.extra && age>=limit*siegeTick) {
    queue.push({raw:wave.extra,lane:"m",levels:35-units[wave.extra].level});
    batch++;
  }
}

function issue(s:Soldier,now:number) {
  const u=s.unit;
  if(s.step===2 && live(city.fort)) u.MoveToTargetToAttack(city.fort);
  else u.MoveToPositionAggressive(s.dest);
  s.next=now+2;
}

function deploy(order:Order,players:number,now:number) {
  const spawn=point("wtd_c05_lane_"+order.lane),dest=point("wtd_c05_turn_"+order.lane);
  if(!spawn || !dest) return false;
  const raw=order.raw;
  const u=CreateUnitByName(eastUnit(raw,true),spawn,true,undefined,undefined,DotaTeam.BADGUYS);
  if(!live(u)) return false;
  applyMonster(u,raw,monsterStats(raw,players,order.levels));
  u.SetIdleAcquire(true);u.SetAcquisitionRange(units[raw].acquire);
  const s:Soldier={...order,unit:u,index:u.entindex(),last:spawn,step:0,dest,stuck:now,next:0};
  army[s.index]=s;active++;
  storyBossSpawn(raw,u,true);
  troopSpawn(raw,u);
  commandSpawn(raw,u);
  issue(s,now);
  return true;
}

function march(s:Soldier,now:number,regroup:boolean) {
  const u=s.unit;
  if(!live(u) || u.GetTeamNumber()!==DotaTeam.BADGUYS) {
    // 非死亡移除或招降不能推进终局，重建必要目标。
    if(s.raw==="E003") queue.push({raw:s.raw,lane:"m",levels:0,retry:now+2});
    release(s);return;
  }
  storyBossTick(s.raw,u,now);
  troopTick(s.raw,u,now);
  commandTick(u,now);
  if(!live(u) || u.IsStunned() || u.IsRooted() || u.IsChanneling() || storyBossBusy(u)) return;
  const pos=u.GetAbsOrigin();
  if(s.step<2 && (pos.__sub(s.dest).Length2D()<=240 || pos.y<s.dest.y-160)) {
    const dest=s.step===0?point("wtd_c05_join"):city.fort?.GetAbsOrigin();
    if(dest) {s.step++;s.dest=dest;s.next=0;}
  }
  if(u.IsAttacking() && live(u.GetAttackTarget())) {s.stuck=now;return;}
  if(pos.__sub(s.last).Length2D()>=72) {s.stuck=now;s.last=pos;}
  // 只在脱战且确实卡住时重新寻路，不穿越玩家的阻挡直接传到城里。
  if(now-s.stuck>=5 && !live(u.GetAggroTarget())) {
    FindClearSpaceForUnit(u,pos,true);s.stuck=now;s.next=0;
  }
  if(s.next===0 || regroup || (s.next<=now && (!u.IsMoving() || u.IsIdle()))) issue(s,now);
}

function killed(this:void,e:EntityKilledEvent) {
  if(city.stage!=="defending" || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
  const victim=EntIndexToHScript(e.entindex_killed);
  if(victim && victim===city.fort && !victim.IsAlive()) {endDefense(false);cleanup();return;}
  const s=army[e.entindex_killed];
  if(!s || victim!==s.unit || !IsValidEntity(s.unit) || s.unit.IsNull() || s.unit.IsAlive()) return;
  const u=s.unit,raw=s.raw,pos=u.GetAbsOrigin();
  release(s);
  if(u.IsIllusion() || u.GetTeamNumber()!==DotaTeam.BADGUYS) {
    if(raw==="E003") queue.push({raw,lane:"m",levels:0,retry:GameRules.GetGameTime()+2});
    return;
  }
  const killer=e.entindex_attacker!==undefined && e.entindex_attacker>0?EntIndexToHScript(e.entindex_attacker):undefined;
  festivalLoot(units[raw].level+s.levels,pos,killer && IsValidEntity(killer) && killer.IsBaseNPC()?killer:undefined);
  if(killer && IsValidEntity(killer) && killer.IsBaseNPC() && killer.GetTeamNumber()===DotaTeam.GOODGUYS) {
    pay(raw,s.levels,pos,killer);
    siegeGrowth(killer);
  }
  const loot=siegeLoot(raw);
  for(let i=0;i<loot.length;i++) {
    const v=loot[i];
    // 第 6 波骷髅法王与虎牢同一条掉落规则，九格内的装备受保护，额外符石公用。
    const p=raw==="U001"?lootSpot(pos,i+1):pos.__add(Vector((i%4-1.5)*60,(1.5-Math.floor(i/4))*60,0));
    if(raw==="U001" && i<9 && v.amount===undefined) dropOwned(v.id,p,pos);
    else drop(v.id,p,v.amount);
  }
  if(loot.length>0) print("[WTD-SIEGE] loot",raw,loot.length,active);
  if(raw==="E003") {endDefense(true);cleanup();}
}

export function siegeThink(now:number,players:number) {
  if(city.stage==="waiting" && riverState().entered) beginDefense(now);
  advanceCity(now);
  if(city.stage!=="defending") {
    if(active>0 || queue.length>0) cleanup();
    if(city.stage==="fallen" && !settled && now>=city.finish) {
      settled=true;GameRules.SetGameWinner(DotaTeam.BADGUYS);
    }
    return;
  }
  queueOrders();
  for(let i=queue.length-1;i>=0;i--) {
    const o=queue[i];
    if((o.retry ?? 0)>now) continue;
    if(deploy(o,players,now)) queue.splice(i,1);
    else {
      if(o.retry===undefined) print("[WTD-SIEGE] spawn failed",o.lane,o.raw);
      o.retry=now+2;
    }
  }
  const age=city.clock-cycle*siegeInterval,regroup=orders<2 && age>=45*(orders+1);
  if(regroup) orders++;
  for(const id in army) march(army[id],now,regroup);
}

export function installSiege(reward:Reward) {
  pay=reward;
  LinkLuaModifier("modifier_wtd_fort","east/npc",LuaModifierMotionType.NONE);
  installTroops();installCommanders();
  ListenToGameEvent("entity_killed",killed,undefined);
}
