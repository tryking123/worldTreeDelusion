import {levelTable} from "../ascension";
import {live} from "../combat";
import {inventory} from "../items/state";
import {award,balance,playerOf} from "../playerHero";
import {awardColdStarGold} from "../items/coldStar";
import {camps} from "./camps";
import type {Camp} from "./camps";
import {eastUnit,foes} from "./cast";
import {monsterStats,STORY_XP,units} from "./monsters";
import {nianSpawns,nianPoint,nianBorn,nianKill,nianBonus} from "./nian";
import {point} from "./locations";
import {dongExpired,passageKill,passageSpawns} from "./passage";
import {dongDefeated,templeFallen,twinDefeated} from "./stratagems";
import {drop,festivalLoot} from "./loot";
import {questChallenge,questKill} from "./quests";
import {arrived,chapter,riverKill,riverSpawns,riverState} from "./river";
import {unlockShop} from "./shop";
import {beastLoot,wildApproach,wildPoint,wildSpawns} from "./wild";
import {grantRescue} from "./city";
import {installSiege,siegeThink,trainingRaw} from "./siege";
import {troopSpawn,troopTick,troopRemove} from "./siegeTroops";
import {installStoryBoss,storyBossSpawn,storyBossTick,storyBossRemove,storyBossBusy} from "./storyBoss";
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
const xpLimit=[2362,10762,26975,49517,148523];
const trainingLimit=levelTable()[111];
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
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS ||
      PlayerResource.IsFakeClient(pid) || PlayerResource.GetConnectionState(pid)===ConnectionState.ABANDONED) continue;
    count++;
  }
  count=Math.max(count,1);
  if(count===players) return;
  const left=count<players;
  players=count;
  for(const id in registry) {
    const m=registry[id];
    if((!neutralHeroes.includes(m.raw) && m.raw!=="hTower") || !live(m.unit) || m.unit.GetTeamNumber()!==DotaTeam.BADGUYS) continue;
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
  if(raw==="n00U" || raw==="n00V") {dx=raw==="n00U"?-160:160;dy=540;}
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

function onlineHeroes() {
  const heroes:CDOTA_BaseNPC_Hero[]=[];
  const team=DotaTeam.GOODGUYS;
  for(let i=1;i<=PlayerResource.GetPlayerCountForTeam(team);i++) {
    const pid=PlayerResource.GetNthPlayerIDOnTeam(team,i);
    if(pid<0 || !PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid);
    if(live(h) && h.IsRealHero() && !h.IsIllusion() && h.GetTeamNumber()===team && playerOf(h)===pid) heroes.push(h);
  }
  return heroes;
}

/** 本批单位 KV 无原生赏金经验。手算含药水和装备的最终值，避开物品的原生击杀加成过滤器。 */
function reward(raw:string,anchor:string,levels:number,pos:Vector,attacker:CDOTA_BaseNPC) {
  if(raw==="hSwitch") return;
  const heroes=onlineHeroes(),pid=playerOf(attacker);
  const owner=attacker.GetOwnerEntity();
  const killer=heroes.find(h=>playerOf(h)===pid || h===owner);
  if(room(anchor) && (raw==="e004" || raw==="efon" || raw==="e005")) {
    const center=point(anchor) ?? pos;
    for(const h of heroes) {
      const inside=h.GetAbsOrigin().__sub(center).Length2D()<=950;
      if(h!==killer && !inside) continue;
      const b=inventory(h),n=b.counters;
      if(raw==="e004") {
        const before=balance(h),gold=Math.floor(50*(1+(b.bonuses.goldPct ?? 0)/100));
        award(h,gold,ModifyGoldReason.UNSPECIFIED);
        if(inside) awardColdStarGold(h,before,gold);
      }
      if(raw==="efon") n.wood=(n.wood ?? 0)+1;
      if(raw==="e005") n.seed=(n.seed ?? 0)+2;
    }
    return;
  }
  const players=heroes.filter(h=>h.GetAbsOrigin().__sub(pos).Length2D()<=1200);
  const m=players.length,L=raw==="hTower"?30:units[raw].level+levels;
  if(m===0 || L<=1) return;
  const share=(1+.25*(m-1))/m,base=Math.floor(L*RandomFloat(.75,1.25));
  const section=chapter(),now=GameRules.GetGameTime();
  const training=section===5 && anchor==="wtd_trial_room_01";
  let lastGold=0;
  for(const h of players) {
    const b=inventory(h);
    lastGold=Math.floor(base*share*(1+(b.bonuses.goldPct ?? 0)/100));
    if(lastGold>0) award(h,lastGold,ModifyGoldReason.UNSPECIFIED);
    if(h.GetCurrentXP()>=(training?trainingLimit:xpLimit[section-1])) continue;
    let factor=STORY_XP*(section===5?2:1)*(1+(b.bonuses.xpPct ?? 0)/100);
    for(const potion of b.xpPotions) if(potion.end>now) factor*=potion.multiplier;
    const xp=Math.floor((L+10)/(h.GetLevel()+10)*factor*L*2*share);
    if(xp>0) h.AddExperience(xp,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
  }
  // 原图 J38730 按组内末人的金币数给组外击杀者补金，不补经验。
  if(killer && !players.includes(killer) && lastGold>0) award(killer,lastGold,ModifyGoldReason.UNSPECIFIED);
}

function killed(this:void,e:EntityKilledEvent) {
  const m=registry[e.entindex_killed];
  if(!m || m.slot.member!==m || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
  const u=m.unit;
  if(!IsValidEntity(u) || u.IsNull() || u!==EntIndexToHScript(e.entindex_killed) || u.IsAlive()) return;
  const source=e.entindex_attacker!==undefined && e.entindex_attacker>0?EntIndexToHScript(e.entindex_attacker):undefined;
  const killer=source && IsValidEntity(source) && source.IsBaseNPC()?source:undefined;
  vacate(m,GameRules.GetGameTime(),killer);
  const g=m.group;
  if(m.raw==="n002") {
    dongDefeated(dongExpired()?undefined:killer);
    passageKill(m.raw,u.GetAbsOrigin());
    return;
  }
  if(u.GetTeamNumber()!==DotaTeam.BADGUYS || u.IsIllusion() || !killer || killer.GetTeamNumber()!==DotaTeam.GOODGUYS) return;
  const pos=u.GetAbsOrigin(),raw=m.raw;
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
  else festivalLoot(units[raw].level+m.bonusLevels,pos,killer);
  if(g.anchor==="wtd_trial_room_01") m.slot.trained=true;
  if(brothers.includes(raw)) rally();
  if(raw==="n00U" || raw==="n00V") {
    defeated[raw]=true;
    if(defeated.n00U && defeated.n00V) twinDefeated();
  }
  if(raw==="e00P" && questChallenge("I0D2")) grantRescue();
  reward(raw,g.anchor,m.bonusLevels,pos,killer);
  questKill(raw,pos);
  passageKill(raw,pos);
  riverKill(raw,pos,g.anchor);
  unlockShop(raw);
  if(!room(g.anchor)) campaignLoot(raw,units[raw].level+m.bonusLevels,pos);
  beastLoot(raw,pos);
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
