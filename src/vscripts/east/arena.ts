import {Actor,live} from "../combat";
import {heroLevelCap,heroXP} from "../experience";
import {playerOf} from "../playerHero";
import {exchange,idOf,Instance,inventory,locate,notify} from "../items/state";
import {arenaBoundary,arenaTeam,insideArena} from "./arenaRules";
import {point} from "./locations";
import {prizeDrop} from "./loot";

type Phase="invite"|"waiting"|"join"|"ready"|"notice"|"fight"|"result"|"hide";
type View={token:number;phase:Phase;title:string;detail:string;remaining:number;score:string};
declare global {
  interface CustomGameEventDeclarations {
    wtd_pk_action:{token:number;action:string};
    wtd_pk_state:View;
  }
}
type Member={h:Actor;pid:PlayerID;side:number;lives:number;damage:number;spawn:Vector;origin:Vector;
  hp:number;mana:number;returnAt:number;lost?:number;quit?:boolean;out?:number};
type Invitation={from:Actor;to:Actor;item:Instance;team:boolean;until:number;token:number;
  choices?:Partial<Record<PlayerID,number>>};
type Match={token:number;round:number;team:boolean;members:Member[];start:number;until:number};
type Tournament={round:number;start:number};
const armor="modifier_wtd_champion",fighter="modifier_wtd_arena",down="modifier_wtd_arena_down";
const protection="modifier_wtd_arena_guard",freeze="modifier_wtd_arena_pause";
const teams=[DotaTeam.CUSTOM_1,DotaTeam.CUSTOM_2,DotaTeam.CUSTOM_3,DotaTeam.CUSTOM_4];
const extra=[0,2500,5000,20000,60000];
const seen:Record<number,boolean>={},pending:Tournament[]=[];
const minPlayers=2;
let serial=0,request:Invitation|undefined,match:Match|undefined;
let installed=false,refreshAt=0;
const summons:CDOTA_BaseNPC[]=[];
function now() {return GameRules.GetGameTime();}
function valid(h:CDOTA_BaseNPC) {return IsValidEntity(h) && !h.IsNull();}
function online(pid:PlayerID) {
  return pid>=0 && PlayerResource.IsValidPlayerID(pid) && (PlayerResource.GetConnectionState(pid)===ConnectionState.CONNECTED ||
    IsInToolsMode() && PlayerResource.IsFakeClient(pid));
}
function available(h:Actor|undefined):h is Actor {
  if(!live(h) || !h.wtdId || !h.IsRealHero() || h.IsIllusion() || h.GetTeamNumber()!==DotaTeam.GOODGUYS) return false;
  const pid=playerOf(h);
  return online(pid) && PlayerResource.GetSelectedHeroEntity(pid)===h &&
    (h as Actor & {trial?:unknown}).trial===undefined && inventory(h).counters.sparring!==1;
}
function roster() {
  const all:Actor[]=[];
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(online(pid) && PlayerResource.GetTeam(pid)===DotaTeam.GOODGUYS) {
      const h=PlayerResource.GetSelectedHeroEntity(pid);
      if(available(h)) all.push(h);
    }
  }
  return all;
}
function name(pid:PlayerID,limit=24) {
  const s=PlayerResource.GetPlayerName(pid).split("<").join("").split(">").join("");
  // Lua 字符串按字节切片，不能截断玩家名中的中文或表情。
  let end=Math.min(limit,s.length);
  while(end>0 && end<s.length && (s.charCodeAt(end)&192)===128) end--;
  return s.slice(0,end);
}
function label(round:number,team=false) {return round>0?"第"+round+"届比武大会":team?"红蓝团队竞技":"个人决斗";}
function send(pid:PlayerID,token:number,phase:Phase,title="",detail="",until=0,score="") {
  const p=PlayerResource.GetPlayer(pid);
  if(p) CustomGameEventManager.Send_ServerToPlayer(p,"wtd_pk_state",
    {token,phase,title,detail,score,remaining:Math.max(0,Math.ceil(until-now()))});
}
function message(pid:PlayerID,token:number,title:string,detail:string) {
  send(pid,token,"result",title,detail,now()+6);
  GameRules.GetGameModeEntity().SetContextThink("wtd_pk_clear_"+pid,()=>{
    if(serial===token) send(pid,token,"hide");
    return undefined;
  },6);
}
function camera(m:Member) {
  PlayerResource.SetCameraTarget(m.pid,m.h);
  GameRules.GetGameModeEntity().SetContextThink("wtd_pk_camera_"+m.pid,()=>{
    PlayerResource.SetCameraTarget(m.pid,undefined);return undefined;
  },.2);
}
function reset(m:Member,guard:number) {
  const h=m.h;
  h.Interrupt();h.Stop();
  ProjectileManager.ProjectileDodge(h);
  h.Purge(false,true,false,true,true);
  h.RemoveModifierByName(down);
  if(guard>0) h.AddNewModifier(h,undefined,protection,{duration:guard});
  FindClearSpaceForUnit(h,m.spawn,true);
  h.SetHealth(h.GetMaxHealth());h.SetMana(h.GetMaxMana());
  m.returnAt=0;camera(m);
}
function restore(m:Member) {
  const h=m.h;
  if(!valid(h)) return;
  delete inventory(h).counters.sparring;
  h.Interrupt();h.Stop();
  ProjectileManager.ProjectileDodge(h);
  h.Purge(false,true,false,true,true);
  h.RemoveModifierByName(down);h.RemoveModifierByName(protection);
  h.RemoveModifierByName(fighter);
  h.SetTeam(DotaTeam.GOODGUYS);
  for(const guard of inventory(h).guards ?? []) if(live(guard.unit)) {
    pauseSoldier(guard.unit,false);guard.unit.Stop();guard.unit.SetTeam(DotaTeam.GOODGUYS);
    FindClearSpaceForUnit(guard.unit,m.origin,true);
  }
  h.SetControllableByPlayer(m.pid,true);
  h.CalculateStatBonus(true);
  if(!live(h)) return;
  FindClearSpaceForUnit(h,m.origin,true);
  h.SetHealth(Math.max(1,Math.min(m.hp,h.GetMaxHealth())));
  h.SetMana(Math.min(m.mana,h.GetMaxMana()));
  camera(m);
}
function prize(m:Member,round:number,won:boolean) {
  const h=m.h,n=inventory(h).counters;
  if(won) n.wins=(n.wins ?? 0)+1;
  if(round===0) return;
  if(won) n.champions=(n.champions ?? 0)+1;
  if(round===1) {
    n.seed=(n.seed ?? 0)+(won?20:15);
    if(won) n.championArmor=1;
    if(won && !h.HasModifier(armor)) h.AddNewModifier(h,undefined,armor,{});
  }
  if(round===2) {
    const target=Math.min(heroLevelCap,h.GetLevel()+(won?5:4));
    if(target>h.GetLevel()) h.AddExperience(heroXP[target]-h.GetCurrentXP(),ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
  }
  if(round===3) n.wood=(n.wood ?? 0)+(won?70:50);
  const item=round===2?"I056":round===3?"I07U":round===4?"I0AP":undefined;
  if(won && item && !exchange(h,[],[item])) prizeDrop(item,h);
}
function finish(game:Match,winner?:number) {
  if(match!==game) return;
  match=undefined;
  for(const u of summons) if(valid(u) && arenaTeam(u.GetTeamNumber())) UTIL_Remove(u);
  summons.length=0;
  const title=label(game.round,game.team);
  const victor=game.members.find(m=>m.side===winner);
  const text=winner===undefined?"平局":game.team?(winner===0?"红队胜出":"蓝队胜出"):name(victor!.pid)+" 获胜";
  for(const m of game.members) {
    restore(m);
    if(!m.quit && live(m.h)) prize(m,game.round,winner===m.side);
    message(m.pid,game.token,title+"结束",text+"　个人伤害 "+Math.floor(m.damage));
  }
  GameRules.SendCustomMessage(title+"结束 · "+text,0,0);
  print("[WTD-PK] end",game.token,title,winner ?? -1);
}
function start(heroes:Actor[],sides:number[],round:number,team:boolean,token:number) {
  const members:Member[]=[];
  for(let i=0;i<heroes.length;i++) {
    const h=heroes[i],side=sides[i];
    const index=team?members.filter(m=>m.side===side).length:i;
    const dx=team?(side===0?-2586:2566):(i%2===0?-1:1)*(round>0?1550:1100);
    const dy=team?[638,-682,0][index]:heroes.length>2?(index<2?650:-720):420;
    const spawn=point("wtd_hub",dx,dy);
    if(!spawn || !insideArena(spawn) || !available(h)) return false;
    members.push({h,pid:playerOf(h),side,lives:round>0?1:3,damage:0,spawn,origin:h.GetAbsOrigin(),
      hp:h.GetHealth(),mana:h.GetMana(),returnAt:0});
  }
  const at=now()+(round>0?5:0);
  match={token,round,team,members,start:at,until:at+(round>0?100:180)};
  for(const m of members) {
    const h=m.h;
    inventory(h).counters.sparring=1;
    h.SetTeam(teams[m.side]);h.SetControllableByPlayer(m.pid,true);
    for(const guard of inventory(h).guards ?? []) if(live(guard.unit)) {
      guard.unit.SetTeam(h.GetTeamNumber());
      FindClearSpaceForUnit(guard.unit,m.spawn,true);
    }
    const buff=h.AddNewModifier(h,undefined,fighter,{});
    buff?.SetStackCount(extra[round]);
    h.CalculateStatBonus(true);
    reset(m,round>0?5:0);
  }
  refreshAt=0;
  print("[WTD-PK] start",token,label(round,team),members.length);
  return true;
}
function member(h:CDOTA_BaseNPC) {return match?.members.find(m=>m.h===h);}
function knocked(m:Member,quit=false) {
  if(m.out!==undefined || !quit && m.returnAt>0) return;
  if(quit) m.quit=true;
  m.lives=quit?0:m.lives-1;
  if(m.lives===0) m.out=now();
  else m.returnAt=now()+2;
  if(live(m.h)) {
    if(m.out!==undefined) for(const guard of inventory(m.h).guards ?? []) if(live(guard.unit)) pauseSoldier(guard.unit,true);
    m.h.Interrupt();m.h.Stop();
    m.h.AddNewModifier(m.h,undefined,down,{});
  }
  refreshAt=0;
}
function updateMatch(game:Match,t:number) {
  for(const u of summons) if(live(u) && arenaTeam(u.GetTeamNumber())) {
    const owner=game.members.find(m=>m.pid===playerOf(u));
    if(owner && owner.out!==undefined) UTIL_Remove(u);
    else if(owner && !insideArena(u.GetAbsOrigin())) FindClearSpaceForUnit(u,owner.spawn,true);
  }
  const remaining:Member[]=[];
  for(const m of game.members) {
    if(m.out!==undefined) continue;
    if(!live(m.h) || PlayerResource.GetSelectedHeroEntity(m.pid)!==m.h) {knocked(m,true);continue;}
    if(!online(m.pid)) {
      m.lost=m.lost ?? t;
      if(t-m.lost>=10 || PlayerResource.GetConnectionState(m.pid)===ConnectionState.ABANDONED) {knocked(m,true);continue;}
    } else if(m.lost!==undefined) {
      delete m.lost;m.h.SetControllableByPlayer(m.pid,true);camera(m);
    }
    remaining.push(m);
    if(m.returnAt>0) {if(t>=m.returnAt) reset(m,3);continue;}
    if(!insideArena(m.h.GetAbsOrigin())) {m.h.Stop();FindClearSpaceForUnit(m.h,m.spawn,true);}
  }
  if(remaining.length===0 || remaining.every(m=>m.side===remaining[0].side)) {
    finish(game,remaining[0]?.side);return;
  }
  if(t>=game.until) {
    const damage=[0,0,0,0],lives=[0,0,0,0];
    for(const m of game.members) {damage[m.side]+=m.damage;lives[m.side]+=m.lives;}
    const sides=teams.map((_,i)=>i).filter(i=>lives[i]>0);
    sides.sort((a,b)=>lives[b]===lives[a]?damage[b]-damage[a]:lives[b]-lives[a]);
    const [a,b]=sides;
    finish(game,lives[a]===lives[b] && damage[a]===damage[b]?undefined:a);return;
  }
  if(t<refreshAt) return;
  refreshAt=t+1;
  const score=game.members.map(m=>(game.team?(m.side===0?"红":"蓝"):"")+name(m.pid,12)+" "+
    (game.round>0?Math.floor(m.damage):m.lives+"命")).join("   ");
  const center=point("wtd_hub");
  if(center) for(const team of [DotaTeam.GOODGUYS,...teams]) AddFOWViewer(team,center,3650,1.2,false);
  for(const m of game.members) {
    const state=m.lives===0?"已淘汰":m.returnAt>0?Math.ceil(m.returnAt-t)+" 秒后复活":t<game.start?"开战倒计时 "+Math.ceil(game.start-t):
      (game.team?(m.side===0?"红队 · ":"蓝队 · "):"")+(game.round>0?"一命混战 · 超时按伤害决胜":"剩余 "+m.lives+" 命 · 击败对手获胜");
    send(m.pid,game.token,m.lives===0?"ready":"fight",label(game.round,game.team),state,game.until,score);
  }
}

function displayInvite(r:Invitation) {
  const title=label(0,r.team);
  if(!r.choices) {
    send(playerOf(r.from),r.token,"waiting",title,"等待 "+name(playerOf(r.to))+" 应战",r.until);
    send(playerOf(r.to),r.token,"invite",title,name(playerOf(r.from))+" 邀请你到比武场对战，每人三条命",r.until);
    return;
  }
  const red:string[]=[],blue:string[]=[];
  const all=roster();
  for(const h of all) {
    const pid=playerOf(h),choice=r.choices[pid];
    if(choice===0 || choice===1) (choice===0?red:blue).push(name(pid,12));
  }
  for(const h of all) {
    const pid=playerOf(h),side=r.choices[pid];
    if(side===-1) continue;
    send(pid,r.token,side===undefined?"join":"ready",title,side===undefined?"选择队伍，超时默认不参加":
      "已加入"+(side===0?"红队":"蓝队")+"，等待开战",r.until,"红 "+red.join("、")+"　蓝 "+blue.join("、"));
  }
}
function closeInvite(r:Invitation,reason="") {
  if(request!==r) return;
  request=undefined;
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(!online(pid)) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid);
    if(reason!=="" && (h===r.from || h===r.to || (r.choices?.[pid] ?? -1)>=0)) message(pid,r.token,label(0,r.team),reason);
    else send(pid,r.token,"hide");
  }
}
function ready(r:Invitation) {
  if(!available(r.from) || !available(r.to) || !IsValidEntity(r.item) || r.item.IsNull() ||
     locate(r.from,r.item)<0 || r.item.IsMuted() || idOf(r.item)!==(r.team?"I09Z":"I09Y")) return false;
  return true;
}
function launch(r:Invitation) {
  if(!ready(r)) {closeInvite(r,"英雄或邀请函已不可用");return;}
  const heroes=[r.from,r.to],sides=[0,1];
  if(r.choices) for(const h of roster()) {
    const side=r.choices[playerOf(h)];
    if(!heroes.includes(h) && (side===0 || side===1)) {heroes.push(h);sides.push(side);}
  }
  const slot=locate(r.from,r.item);
  if(!start(heroes,sides,0,r.team,r.token)) {closeInvite(r,"比武场落点暂不可用");return;}
  closeInvite(r);
  // 入场成功后仅消耗发起人的一封邀请函。接受、入队均免费。
  exchange(r.from,[slot],[]);
}
export function arenaInvite(h:Actor,t:Actor,item:Instance,team:boolean) {
  if(!installed || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return "请在东卷进行切磋";
  if(!available(h) || !available(t) || h===t || h.GetRangeToUnit(t)>1250) return "请指定附近另一名可参战的队友";
  if(match || request || pending.length>0) return "比武场正有比赛或邀请，请稍后再试";
  request={from:h,to:t,item,team,until:now()+30,token:++serial};
  item.EndCooldown();displayInvite(request);
  notify(h,"已发出邀请，开战前请保留主栏邀请函");
}
function action(pid:PlayerID,token:number,act:string) {
  const h=PlayerResource.GetSelectedHeroEntity(pid);
  if(!online(pid) || !live(h) || playerOf(h)!==pid) return;
  if(match && token===match.token && act==="forfeit") {
    const m=member(h);
    if(m) knocked(m,true);
    return;
  }
  const r=request;
  if(!r || r.token!==token || now()>=r.until || !available(h)) return;
  if(r.choices) {
    if(r.choices[pid]!==undefined || !["red","blue","skip"].includes(act)) return;
    r.choices[pid]=act==="red"?0:act==="blue"?1:-1;
    if(act==="skip") send(pid,token,"hide");
    displayInvite(r);return;
  }
  if(h===r.from && act==="cancel") {closeInvite(r,"邀请已取消");return;}
  if(h!==r.to) return;
  if(act==="decline") {closeInvite(r,"对方拒绝了邀请");return;}
  if(act!=="accept") return;
  if(!ready(r)) {closeInvite(r,"英雄或邀请函已不可用");return;}
  if(!r.team) {launch(r);return;}
  r.choices={[playerOf(r.from)]:0,[playerOf(r.to)]:1};
  r.until=now()+10;displayInvite(r);
}

// J28709、30740、31416、31529。每个剧情事件只触发一次，同一场地顺序开赛。
export function tournament(round:number) {
  if(!installed || seen[round]) return;
  seen[round]=true;
  let count=0;
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(online(pid) && PlayerResource.GetTeam(pid)===DotaTeam.GOODGUYS) count++;
  }
  if(count<minPlayers) return;
  if(request) closeInvite(request,"剧情比武即将开始，邀请函已保留");
  pending.push({round,start:0});
}
export function tournamentPending(round:number) {
  return match?.round===round || pending.some(p=>p.round===round);
}
export function siegeBreak() {return match?.round===3;}
function tick() {
  if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
  const t=now();
  if(match) {updateMatch(match,t);return .05;}
  if(request) {
    const r=request;
    if(!ready(r)) closeInvite(r,"英雄或邀请函已不可用");
    else if(t>=r.until) {
      if(r.choices) launch(r);else closeInvite(r,"邀请已过期");
    } else if(t>=refreshAt) {refreshAt=t+1;displayInvite(r);}
  } else if(pending.length>0) {
    const row=pending[0],round=row.round;
    if(row.start===0) {
      row.start=t+30;serial++;refreshAt=0;
      GameRules.SendCustomMessage(label(round)+" · 30 秒后进入比武场，个人混战，额外生命 "+extra[round],0,0);
    }
    if(t>=row.start) {
      pending.shift();
      const all=roster();
      for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) if(online(i as PlayerID)) send(i as PlayerID,serial,"hide");
      if(all.length<minPlayers || !start(all,all.map((_,i)=>i),round,false,serial))
        GameRules.SendCustomMessage(label(round)+" · 参赛人数不足或场地不可用，跳过本届",0,0);
    } else if(t>=refreshAt) {
      refreshAt=t+1;
      for(const h of roster()) send(playerOf(h),serial,"notice",label(round),"即将传送 · 一命混战 · 额外生命 "+extra[round],row.start);
    }
  }
  return .2;
}

export function arenaOrder(e:ExecuteOrderFilterEvent) {
  if(!match) return true;
  for(const key in e.units) {
    const id=e.units[key];
    if(!arenaBoundary(id,e.entindex_target)) return false;
    const m=match.members.find(v=>valid(v.h) && v.h.entindex()===id);
    if(m && (m.returnAt>0 || m.lives===0 || e.order_type===UnitOrder.PICKUP_ITEM || e.order_type===UnitOrder.DROP_ITEM ||
      e.order_type===UnitOrder.GIVE_ITEM)) return false;
  }
  return true;
}
export function installArena() {
  if(installed) return;
  installed=true;
  for(const key of [fighter,down,protection,freeze,armor,"modifier_wtd_champion_armor"])
    LinkLuaModifier(key,"east/arenaModifiers",LuaModifierMotionType.NONE);
  const mode=GameRules.GetGameModeEntity();
  mode.SetContextThink("wtd_arena",tick,.25);
  mode.SetModifierGainedFilter(function(e) {
    return !match || arenaBoundary(e.entindex_caster_const,e.entindex_parent_const);
  },mode);
  mode.SetHealingFilter(function(e) {return !match || arenaBoundary(e.entindex_healer_const,e.entindex_target_const);},mode);
  CustomGameEventManager.RegisterListener("wtd_pk_action",(source,e)=>{
    if(PlayerResource.GetPlayer(e.PlayerID)?.entindex()===source && typeof e.token==="number" && typeof e.action==="string")
      action(e.PlayerID,e.token,e.action);
  });
  ListenToGameEvent("player_chat",e=>{
    const cmd=e.text.trim().toLowerCase();
    if(!cmd.startsWith("-pk ")) return;
    const key=cmd.slice(4),mapped=key==="y"?"accept":key==="n"?"decline":key;
    action(e.playerid,request?.token ?? match?.token ?? -1,mapped);
  },undefined);
  ListenToGameEvent("npc_spawned",e=>{
    if(!match) return;
    const u=EntIndexToHScript(e.entindex);
    if(u && u.IsBaseNPC() && arenaTeam(u.GetTeamNumber()) && !member(u)) summons.push(u);
  },undefined);
}
export function pauseSoldier(u:CDOTA_BaseNPC,hold:boolean) {
  if(hold && !u.HasModifier(freeze)) u.AddNewModifier(u,undefined,freeze,{});
  if(!hold && u.HasModifier(freeze)) u.RemoveModifierByName(freeze);
}
export function arenaDamage(e:ModifierInstanceEvent) {
  if(!IsServer() || !match || e.damage<=0 || now()<match.start) return;
  const m=member(e.unit);
  if(!m || m.lives<=0 || m.returnAt>0) return;
  if(e.attacker && valid(e.attacker) && e.attacker.GetTeamNumber()!==e.unit.GetTeamNumber()) {
    const source=member(e.attacker) ?? match.members.find(v=>v.pid===playerOf(e.attacker));
    if(source) source.damage+=Math.min(e.damage,e.unit.GetMaxHealth());
  }
  // 拦在 1 生命，不触发 PvE 阵亡、击杀成长、掉落及英雄赏金。
  if(e.unit.GetHealth()<=1) knocked(m);
}
