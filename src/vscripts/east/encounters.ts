import {chapterXpLimit,killExperience,towerXpLimit} from "../experience";
import {live,soulLinkXpMultiplier} from "../combat";
import {inventory} from "../items/state";
import {award,balance,playerOf} from "../playerHero";
import {awardColdStarGold} from "../items/coldStar";
import {camps} from "./camps";
import type {Camp} from "./camps";
import {eastUnit,foes} from "./cast";
import {bearLevel,monsterStats,storyXpRate,units} from "./monsters";
import {tournament} from "./arena";
import {bountyShare,inResourceRoom,rollBounty} from "./bounty";
import {nianSpawns,nianPoint,nianBorn,nianKill,nianBonus} from "./nian";
import {point} from "./locations";
import {dongExpired,passageKill,passageSpawns} from "./passage";
import {dongDefeated,templeFallen,twinDefeated} from "./stratagems";
import {alliedKiller,drop,festivalLoot,onlineHeroes,storyParticipant} from "./loot";
import {questChallenge,questKill} from "./quests";
import {arrived,chapter,experienceChapter,riverKill,riverSpawns,riverState} from "./river";
import {unlockShop} from "./shop";
import {beastLoot,wildApproach,wildPoint,wildSpawns} from "./wild";
import {grantRescue} from "./city";
import {installSiege,siegeThink,trainingRaw} from "./siege";
import {troopSpawn,troopTick,troopRemove} from "./siegeTroops";
import {installStoryBoss,storyBossSpawn,storyBossTick,storyBossRemove,storyBossBusy,takeBearKill} from "./storyBoss";
import {installWildBoss,wildBossSpawn,wildBossTick,wildBossRemove,wildBossHome} from "./wildBoss";
import {applyMonster} from "./monsterUnit";
import {campaignLoot} from "./campaignLoot";
import {zhaoSpawns,zhaoDefeated} from "./zhaoChallenge";

type Spawn={raw:string;anchor:string;count:number;sites?:Camp["sites"]};
type Group=Spawn & {slots:Slot[];serial:number};
type Slot={member?:Member;ready:number;failed?:boolean;trained?:boolean};
type Member={unit:CDOTA_BaseNPC;index:EntityIndex;group:Group;slot:Slot;home:Vector;returning?:number;
  raw:string;players:number;bonusLevels:number;leaveLevels?:number};
const regional:Spawn[]=camps.map(c=>({...c,count:c.sites.length}));
const groups:Record<string,Group>={};
const registry:Record<number,Member>={};
const defeated:Record<string,boolean>={};
let installed=false;
let players=0;

function applyStats(m:Member,first=false) {
  applyMonster(m.unit,m.raw,monsterStats(m.raw,m.players,m.bonusLevels,m.leaveLevels!==undefined,m.leaveLevels),first);
}

// 人数不取附近领经验的英雄数。保留暂时断线的席位，仅确认离开才重算存活的中立英雄。
const brothers=["H00D","H00E","E000"];
const neutralHeroes=[...brothers,"N00J","U001","N00R","O005"];
function updatePlayers() {
  let count=0;
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(storyParticipant(pid)) count++;
  }
  count=Math.max(count,1);
  if(count===players) return;
  const left=count<players;
  players=count;
  for(const id in registry) {
    const m=registry[id];
    if(!neutralHeroes.includes(m.raw) || !live(m.unit) || m.unit.GetTeamNumber()!==DotaTeam.BADGUYS) continue;
    m.players=players;m.leaveLevels=left?m.bonusLevels:undefined;
    applyStats(m);
  }
}

// J26892–26902 三营中仍然存活的首领每次升三级，最高 16 级。补位时恢复原出场等级。
function rally() {
  for(const id in registry) {
    const m=registry[id];
    if(!brothers.includes(m.raw) || m.bonusLevels>=6 || !live(m.unit) || m.unit.GetTeamNumber()!==DotaTeam.BADGUYS) continue;
    m.bonusLevels+=3;
    applyStats(m);
  }
}

/** 每个点位返回所需的在场总数。宝刀双将分别记名，第一人倒下后不再补位。 */
function regionalSpawns():Spawn[] {
  const rows=regional.slice();
  if(!defeated.nshr) rows.push({raw:"nshr",anchor:"wtd_c05_temple",count:1});
  if(questChallenge("I09D")) for(const raw of ["n00U","n00V"]) {
    if(!defeated[raw]) rows.push({raw,anchor:"wtd_c01_patrol_01",count:1});
  }
  if(questChallenge("I0D2")) rows.push({raw:"e00P",anchor:"wtd_c05_tree",count:1});
  return rows;
}

function room(anchor:string) {return anchor.startsWith("wtd_trial_room_");}

function respawn(g:Group) {
  if(room(g.anchor)) return 1;
  if(g.anchor.startsWith("wild_")) return 5;
  if(g.anchor.startsWith("wtd_c03_")) return 10;
  return foes[g.raw].boss?45:15;
}

function spawnPoint(g:Group,index:number) {
  const {raw,anchor,sites}=g;
  if(raw==="N01W") return nianPoint();
  if(sites) return point(anchor,sites[index][0],sites[index][1]);
  if(anchor.startsWith("wild_")) return wildPoint(raw,g.serial);
  let dx=0,dy=0;
  if(raw==="n00U" || raw==="n00V") {dx=raw==="n00U"?-103:103;dy=348;}
  if(g.count>1) {
    // 关兵与资源怪在各自场地内换位。塔阵、舰队的实例仍保留归属点。
    const angle=g.serial*2.4;
    const radius=raw==="hTower"?145:110+(g.serial%4)*62;
    const p=point(anchor,dx+Math.cos(angle)*radius,dy+Math.sin(angle)*radius);
    if(p) return p;
  }
  return point(anchor,dx,dy);
}

function spawn(g:Group,index:number,slot:Slot) {
  const p=spawnPoint(g,index);
  // J36520 练功房补位时按当前攻城波次取下一档。
  const raw=slot.trained?trainingRaw():g.raw;
  if(!p || !foes[raw]) return false;
  const u=CreateUnitByName(eastUnit(raw,true),p,true,undefined,undefined,DotaTeam.BADGUYS);
  if(!live(u)) return false;
  const member={unit:u,index:u.entindex(),group:g,slot,home:p,raw,players,bonusLevels:raw==="N01W"?nianBonus():0};
  applyStats(member,true);
  if(raw==="N01W") nianBorn(u);
  if(raw==="n002") {
    const pos=u.GetAbsOrigin();
    MinimapEvent(DotaTeam.GOODGUYS,u,pos.x,pos.y,MinimapEventType.HINT_LOCATION,4);
    GameRules.SendCustomMessage("美人计 · 赤兔已归还！请符合条件的队员在 4 秒内抢先击杀董卓。",0,0);
  }
  if(g.raw==="hTower" || g.raw==="hSwitch" || raw==="nshr") u.SetMoveCapability(UnitMoveCapability.NONE);
  if(g.raw==="hSwitch" || g.raw==="n002" || raw==="nshr") {
    u.SetAttackCapability(UnitAttackCapability.NO_ATTACK);
    u.SetIdleAcquire(false);
    u.SetAcquisitionRange(0);
  } else {
    u.SetIdleAcquire(true);
    u.SetAcquisitionRange(units[raw].acquire);
  }
  registry[member.index]=member;
  slot.member=member;
  storyBossSpawn(raw,u,false);
  wildBossSpawn(raw,u);
  if(slot.trained) troopSpawn(raw,u);
  g.serial++;
  return true;
}

function unregister(m:Member,killer?:CDOTA_BaseNPC) {
  if(registry[m.index]===m) delete registry[m.index];
  if(m.slot.member===m) m.slot.member=undefined;
  storyBossRemove(m.raw,m.unit);
  wildBossRemove(m.raw,m.unit,killer);
  if(m.slot.trained) troopRemove(m.raw,m.unit);
}

function remove(m:Member) {
  unregister(m);
  if(live(m.unit) && m.unit.GetTeamNumber()===DotaTeam.BADGUYS) UTIL_Remove(m.unit);
}

/** 只有出生位进入冷却。被招降、被移除的单位不贡献击杀，也不再受营地控制。 */
function vacate(m:Member,now:number,killer?:CDOTA_BaseNPC) {
  unregister(m,killer);
  m.slot.ready=now+respawn(m.group);
}

function leash(m:Member,now:number) {
  const u=m.unit,g=m.group;
  if(!live(u) || u.GetTeamNumber()!==DotaTeam.BADGUYS) {vacate(m,now);return;}
  if(g.raw==="hTower" || g.raw==="hSwitch" || m.raw==="nshr") return;
  if(m.raw==="N01W") m.home=wildBossHome(u) ?? m.home;
  const distance=u.GetAbsOrigin().__sub(m.home).Length2D();
  const limit=room(g.anchor)?650:(m.raw==="ntrd" || m.raw==="nbzd")?3200:1250;
  if(m.returning===undefined) {
    if(distance<=limit) {
      storyBossTick(m.raw,u,now);
      wildBossTick(m.raw,u,now);
      if(m.slot.trained) troopTick(m.raw,u,now);
      if(!live(u) || distance<180 || u.IsAttacking() || live(u.GetAggroTarget()) || storyBossBusy(u)) return;
    }
    // 回营时先清仇恨，避免移回原点后又立刻追击同一名越界玩家。
    m.returning=now;
    u.SetIdleAcquire(false);
    u.SetAcquisitionRange(0);
    u.Stop();
    u.MoveToPosition(m.home);
  }
  if(distance<=100 || distance>limit*1.5 || now-m.returning>=6) {
    u.Stop();
    if(distance>100) FindClearSpaceForUnit(u,m.home,true);
    u.SetAcquisitionRange(units[m.raw].acquire);
    u.SetIdleAcquire(true);
    m.returning=undefined;
  } else if(!u.IsMoving()) u.MoveToPosition(m.home);
}

function maintain(g:Group,now:number) {
  // 阶段目标减少时先丢弃已空的兵位，不能把尚在作战的另一艘船当成被击沉的船。
  for(let i=g.slots.length-1;i>=0 && g.slots.length>g.count;i--) {
    if(!g.slots[i].member) g.slots.splice(i,1);
  }
  while(g.slots.length>g.count) {
    const m=g.slots.pop()?.member;
    if(m) remove(m);
  }
  while(g.slots.length<g.count) g.slots.push({ready:0});
  for(let i=0;i<g.slots.length;i++) {
    const slot=g.slots[i];
    if(slot.member) {leash(slot.member,now);continue;}
    if(slot.ready>now) continue;
    if(spawn(g,i,slot)) slot.failed=false;
    else {
      if(!slot.failed) print("[WTD-EAST] spawn failed",g.raw,g.anchor,i+1);
      slot.failed=true;
      slot.ready=now+2;
    }
  }
}

function refresh() {
  updatePlayers();
  if(dongExpired()) {
    const dong=groups.wtd_c02_mirror_n002?.slots[0]?.member?.unit;
    const lu=groups.wtd_c02_arena_O005?.slots[0]?.member?.unit;
    if(live(dong)) {
      if(live(lu)) {lu.FaceTowards(dong.GetAbsOrigin());lu.StartGesture(GameActivity.DOTA_ATTACK);}
      dong.Kill(undefined,live(lu)?lu:undefined);
    } else {
      dongDefeated();
      passageKill("n002",Vector(0,0,0));
    }
  }
  for(const key in groups) groups[key].count=0;
  if(chapter()===5) {
    // 复活或位移直接落到主城时也要触发守城，避免绕过渡口后只开练功房。
    const waiting=!riverState().entered;
    const entry=waiting?point("wtd_c05_entry"):undefined,fort=waiting?point("wtd_c05_city"):undefined;
    for(const h of onlineHeroes()) {
      const p=h.GetAbsOrigin();
      if((entry && p.__sub(entry).Length2D()<=380) || (fort && p.__sub(fort).Length2D()<=900)) arrived("wtd_c05_entry");
      wildApproach(h);
    }
  }
  for(const row of regionalSpawns().concat(passageSpawns(),riverSpawns(),wildSpawns(),nianSpawns(),zhaoSpawns())) {
    if(row.count<=0) continue;
    const key=row.anchor+"_"+row.raw;
    const g=groups[key] ?? (groups[key]={...row,count:0,slots:[],serial:0});
    g.count+=row.count;
  }
  const now=GameRules.GetGameTime();
  siegeThink(now,players);
  for(const key in groups) {
    const g=groups[key];
    maintain(g,now);
    if(g.count===0) delete groups[key];
  }
}

/** 普通营地、练功房和攻城波共用结算，箭塔单独按 30 级和 J30509 的门槛发放。 */
function reward(raw:string,anchor:string,levels:number,pos:Vector,attacker:CDOTA_BaseNPC) {
  if(raw==="hSwitch") return;
  const heroes=onlineHeroes(),pid=playerOf(attacker);
  const owner=attacker.GetOwnerEntity();
  const killer=heroes.find(h=>playerOf(h)===pid || h===owner);
  if(room(anchor) && (raw==="e004" || raw==="efon" || raw==="e005")) {
    for(const h of heroes) {
      const p=h.GetAbsOrigin(),inside=inResourceRoom(raw,p.x,p.y);
      if(h!==killer && !inside) continue;
      const b=inventory(h),n=b.counters;
      if(raw==="e004") {
        // J36446、36483。房内英雄与房外击杀者各领一份，不按房内人数平分。
        const before=balance(h),gold=bountyShare(50,1,b.bonuses.goldPct);
        award(h,gold,ModifyGoldReason.UNSPECIFIED);
        if(inside) awardColdStarGold(h,before,gold);
      }
      if(raw==="efon") n.wood=(n.wood ?? 0)+1;
      if(raw==="e005") n.seed=(n.seed ?? 0)+2;
    }
    return;
  }
  const players=heroes.filter(h=>h.GetAbsOrigin().__sub(pos).Length2D()<=1200);
  const m=players.length,L=raw==="hTower"?30:raw==="ngz4"?bearLevel:units[raw].level+levels;
  if(m===0 || L<=1) return;
  const base=rollBounty(L,RandomFloat(.75,1.25));
  const section=experienceChapter(),now=GameRules.GetGameTime();
  const limit=raw==="hTower"?towerXpLimit:chapterXpLimit(section);
  let lastGold=0;
  for(const h of players) {
    const b=inventory(h);
    lastGold=bountyShare(base,m,b.bonuses.goldPct);
    if(lastGold>0) award(h,lastGold,ModifyGoldReason.UNSPECIFIED);
    // 原图在发放前检查门槛，跨过门槛的最后一笔仍然全额给出。
    if(h.GetCurrentXP()>=limit) continue;
    let factor=storyXpRate()*(section>=5?2:1)*(1+(b.bonuses.xpPct ?? 0)/100);
    if(b.counters.centuryXp===1) factor*=1.2;
    factor*=soulLinkXpMultiplier(h);
    for(const potion of b.xpPotions) if(potion.end>now) factor*=potion.multiplier;
    const xp=killExperience(L,h.GetLevel(),m,factor);
    if(xp>0) h.AddExperience(xp,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
  }
  // J38730 按组内末人的金币数给组外击杀者补金。J30540 箭塔仅发给范围内英雄。
  if(raw!=="hTower" && killer && !players.includes(killer) && lastGold>0) award(killer,lastGold,ModifyGoldReason.UNSPECIFIED);
}

function killed(this:void,e:EntityKilledEvent) {
  if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
  const u=EntIndexToHScript(e.entindex_killed);
  if(!u || !IsValidEntity(u) || u.IsNull() || !u.IsBaseNPC() || u.IsAlive()) return;
  const m=registry[e.entindex_killed];
  if(m!==undefined && (m.slot.member!==m || u!==m.unit)) return;
  if(m===undefined && !takeBearKill(u)) return;
  // J26995、28554、29589、35824、55064 以死者为准。延迟伤害来源已消失时仍应掉落。
  const killer=alliedKiller(e);
  if(!m) {
    // 华雄战熊没有营地出生位，消耗召唤记录后只发本次击杀奖励，不触发剧情或补位。
    const pos=u.GetAbsOrigin();
    festivalLoot(bearLevel,pos,killer);
    if(killer) reward("ngz4","summon",0,pos,killer);
    return;
  }
  vacate(m,GameRules.GetGameTime(),killer);
  if(u.GetTeamNumber()!==DotaTeam.BADGUYS || u.IsIllusion()) return;
  const g=m.group;
  if(m.raw==="n002") {
    dongDefeated(dongExpired()?undefined:killer);
    passageKill(m.raw,u.GetAbsOrigin());
    return;
  }
  const pos=u.GetAbsOrigin(),raw=m.raw,level=units[raw].level+m.bonusLevels;
  // J5129–33 仅 nshr_0009 绑定一次性的 Unit000009_DropItems。
  if(raw==="nshr") {
    defeated.nshr=true;
    drop("I00X",pos);
    templeFallen(true);
    return;
  }
  if(raw==="U001" && g.anchor==="wtd_c05_temple") templeFallen(false);
  if(raw==="H00G") zhaoDefeated(pos);
  if(raw==="N01W") nianKill(u,killer);
  else festivalLoot(level,pos,killer);
  if(g.anchor==="wtd_trial_room_01") m.slot.trained=true;
  if(brothers.includes(raw)) rally();
  if(raw==="n00U" || raw==="n00V") {
    defeated[raw]=true;
    if(defeated.n00U && defeated.n00V) twinDefeated();
  }
  if(raw==="e00P" && questChallenge("I0D2")) grantRescue();
  if(killer) reward(raw,g.anchor,m.bonusLevels,pos,killer);
  questKill(raw,pos,!!killer);
  passageKill(raw,pos);
  riverKill(raw,pos,g.anchor);
  if(raw==="O005" || raw==="U008") tournament(raw==="O005"?1:2);
  unlockShop(raw);
  if(!room(g.anchor)) campaignLoot(raw,level,pos,!!killer);
  beastLoot(raw,pos,!!killer);
}

export function installEncounters() {
  if(installed || GetMapName()!=="wtd_east") return;
  installed=true;
  installStoryBoss();installWildBoss();
  installSiege((raw,levels,pos,killer)=>reward(raw,"siege",levels,pos,killer));
  ListenToGameEvent("entity_killed",killed,undefined);
  GameRules.GetGameModeEntity().SetContextThink("wtd_east_encounters",()=>{
    if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
    if(GameRules.State_Get()===GameState.GAME_IN_PROGRESS) refresh();
    return .5;
  },0);
}
