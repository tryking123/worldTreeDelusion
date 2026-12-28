import {Actor,live} from "../combat";
import {balance,playerOf} from "../playerHero";
import {inventory} from "../items/state";
import {cast,Character} from "./cast";
import {findActor,pins,point,spawnActors} from "./locations";
import {installEncounters} from "./encounters";
import {defenseTrack} from "./siege";
import {city} from "./city";
import {questAct,questCancelWater,questLevel,questNear,questOptions,questTrack,questWaterAuto} from "./quests";
import {passageAct,passageHidden,passageNear,passageOptions,passageTrack} from "./passage";
import {chapter,riverTrack} from "./river";
import {serviceAct,serviceOptions,home,shortcut} from "./services";
import {buy,shopOptions} from "./shop";
import {wildAct,wildOptions} from "./wild";
import {installStratagems,record} from "./stratagems";
import {customTitle,syncTitles,titleWallet} from "./titles";
import type {EastOption,EastState} from "./types";

type Session={hero:Actor;token:number;npc:string;last:string;heading?:string;until:number;chapter:number;
  offers:Record<string,string>;message:string;next:number};
const sessions:Partial<Record<PlayerID,Session>>={};
const byId:Record<string,Character>={};
const hidden:Record<string,boolean>={};
const contacts=["zhao","tuska","shore","li","apprentice","seeds","hunter","county","imperial"];
const remote:Character={id:"remote",raw:"",name:"驿路",role:"已开放地点",line:"只移动本人。五关分站按关次收取路费。",
  portrait:"keeper_of_the_light",model:"",anchor:"",dx:0,dy:0,english:"Travel",scale:1};
let serial=0;

function session(pid:PlayerID) {
  if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS || !PlayerResource.IsValidPlayerID(pid)
    || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS || PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) return;
  const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
  if(!h || !IsValidEntity(h) || !h.wtdId || !h.IsRealHero() || h.IsIllusion() || playerOf(h)!==pid) return;
  const s=sessions[pid];
  if(s?.hero===h) return s;
  questCancelWater(pid);
  return sessions[pid]={hero:h,npc:"",last:"",until:0,token:++serial,offers:{},chapter:0,message:"",next:0} as Session;
}
function open(s:Session,id="") {
  s.npc=id;
  s.token=++serial;
  s.offers={};
  delete s.heading;
}

function inRange(h:Actor,c:Character,range:number) {
  if(!live(h)) return false;
  if(c===remote) return true;
  const u=findActor(c.id);
  if(!u || passageHidden(c.id) || u.GetTeamNumber()!==DotaTeam.GOODGUYS) return false;
  const from=h.GetAbsOrigin(),to=u.GetAbsOrigin();
  return from.__sub(to).Length2D()<=range && GridNav.CanFindPath(from,to);
}

// 位移技能能越岸。按所在摊位限制菜单和自动交付，不拦截试炼道具或强制移动英雄。
const requirements:Record<number,[string,string]>={
  2:["虎牢关","向赵云终报后，找常山北口渡夫过岸"],
  3:["五关","击败吕布后，找冰龙飞渡"],
  4:["江东","通过五关，击败第五关的秦琪"],
  5:["荆州","击败水寨的曹操"]
};
function chapterLock(c:Character) {
  const a=c.anchor;
  // 神殿侧台在虎牢关一侧，仅提供树王线索。
  const need=a==="wtd_c05_temple" || a.startsWith("wtd_c02_") || a==="wtd_shop_c02"?2:
    a.startsWith("wtd_c03_") || a==="wtd_shop_c03"?3:
    a.startsWith("wtd_c04_") || a==="wtd_shop_c04"?4:
    a.startsWith("wtd_c05_") || a==="wtd_shop_c05" || a.startsWith("wtd_trial_")?5:1;
  return chapter()<need?requirements[need]:undefined;
}

function menu(h:Actor,c:Character) {
  const lock=chapterLock(c);
  if(lock) return [{id:"locked",label:lock[0]+"尚未开放",tag:"队伍",
    detail:lock[1]+"。输入 -hc 返回当前章节",disabled:"未开放"}];
  const rows=contacts.includes(c.id)?questOptions(h,c.raw):[];
  rows.push(...passageOptions(h,c.id),...serviceOptions(h,c.id),...shopOptions(h,c.raw,c.id));
  if(c.id==="travel") rows.push(...wildOptions(h));
  return rows;
}
function version(row:EastOption) {return [row.label,row.detail,row.confirm ?? "",row.disabled ?? ""].join("/");}

function handle(s:Session,npc:string,action:string,token:number) {
  const h=s.hero,c=byId[npc];
  if(action==="sync") {s.last="";return;}
  if(action==="close") {if(s.npc===npc && s.token===token) open(s);return;}
  if(!live(h) || !c) return;
  if(action==="open") {
    if(c===remote || !inRange(h,c,1500)) {s.message="请先靠近，或从同一侧的道路过来";return;}
    if(inRange(h,c,256)) open(s,npc);
    else {
      if(h.IsChanneling() || h.IsStunned() || h.IsRooted()) {s.message="暂时无法移动";return;}
      open(s);
      questCancelWater(playerOf(h));
      h.MoveToPosition(findActor(npc)!.GetAbsOrigin());
      // 取水岸和称号使者隔着高坎，需绕东北坡上行。
      s.heading=npc;s.until=GameRules.GetGameTime()+(npc==="titleBank"?25:12);
    }
    return;
  }
  if(npc!==s.npc || token!==s.token || !inRange(h,c,256)) return;
  // 同帧双击只消费一次。队友先交任务时，只让已变动的选项失效。
  const previous=s.offers[action];
  open(s,npc);
  const option=menu(h,c).find(o=>o.id===action);
  if(!option || previous===undefined || version(option)!==previous || option.disabled) {
    s.message=option?.disabled ?? "条件已变化，请重新选择";
    return;
  }
  s.message=action.startsWith("quest_")?questAct(h,c.raw,action):
    action.startsWith("buy_")?buy(h,c.raw,npc,action):
    action.startsWith("pass_")?passageAct(h,npc,action):
    action.startsWith("wild_")?wildAct(h,action):serviceAct(h,npc,action);
  if(action.startsWith("go_") || action.startsWith("wild_")) open(s);
}

function update(pid:PlayerID,s:Session) {
  const h=s.hero,player=PlayerResource.GetPlayer(pid);
  if(!player || !IsValidEntity(h) || PlayerResource.GetSelectedHeroEntity(pid)!==h) return;
  const alive=live(h),near:EastState["near"]=[],pos=h.GetAbsOrigin();
  const n=inventory(h).counters;
  if(s.chapter!==chapter()) {
    const p=point(home());
    if(p) {h.wtdSpawn=p;h.SetRespawnPosition(p);s.chapter=chapter();n.chapter=s.chapter;}
  }
  if(!alive) questCancelWater(pid);
  if(s.heading && (GameRules.GetGameTime()>s.until || !alive)) delete s.heading;
  if(alive) for(const c of cast) {
    const u=findActor(c.id);
    if(!u || passageHidden(c.id)) continue;
    const distance=pos.__sub(u.GetAbsOrigin()).Length2D();
    if(distance>1500) continue;
    const radius=c.id==="guard"?800:c.id==="horse"?275:c.id==="lu"?550:256;
    if(distance<=radius && inRange(h,c,radius)) {
      if(distance<=256 && s.heading===c.id) {h.Stop();open(s,c.id);}
      if(!chapterLock(c)) {
        const msg=contacts.includes(c.id)?questNear(h,c.raw):passageNear(h,c.id);
        if(msg.length>0) s.message=msg;
        if(passageHidden(c.id)) continue;
      }
    }
    const mark=c.pin==="board" || c.pin==="story"?"!":distance<=256?"…":"";
    near.push({id:c.id,name:c.name,role:c.role,mark,entity:u.entindex(),range:Math.ceil(distance)});
  }
  const earned=syncTitles(h,alive);
  if(earned.length>0) s.message=s.message.length>0?s.message+" · "+earned:earned;
  if(s.npc!=="" && !inRange(h,byId[s.npc],256)) open(s);
  const c=byId[s.npc],options=c!==undefined?menu(h,c):[],tasks=questTrack(h);
  const river=city.stage==="waiting"?riverTrack():defenseTrack(),passage=passageTrack();
  const track=river.length>0?river:passage.length>0?passage:tasks.track;
  const wallet=s.npc==="titleBank" || s.npc==="titles"?titleWallet(h):
    c!==undefined?balance(h)+" 金    "+(n.wood ?? 0)+" 木    "+(n.seed ?? 0)+" 种子":"";
  const stamp=[s.token,track,tasks.personal,wallet,
    near.map(a=>a.id+":"+a.mark+":"+(a.range<=256?0:1)).join(","),
    options.map(o=>o.id+version(o)).join("|")].join(";");
  if(s.last===stamp && s.message==="") return;
  s.offers={};
  for(const o of options) if(!o.disabled) s.offers[o.id]=version(o);
  const fort=city.stage==="defending" && live(city.fort)?city.fort:undefined;
  const data:EastState={near,track,personal:tasks.personal,wallet,npc:s.npc,token:s.token,
    cityHP:fort?.GetHealth() ?? 0,cityMax:fort?.GetMaxHealth() ?? 0,
    message:s.message,name:c?.name ?? "",role:c?.role ?? "",portrait:c?.portrait ?? "",line:c?.line ?? "",options};
  if(s.last==="") data.pins=pins;
  CustomGameEventManager.Send_ServerToPlayer(player,"wtd_east_state",data);
  s.last=stamp;
  s.message="";
}

// 共用全图的订单过滤器，保留手动操作中止送水、寻路的行为。
export function eastOrder(pid:PlayerID) {
  if(pid>=0 && sessions[pid]) {questCancelWater(pid);delete sessions[pid]!.heading;}
}

export function installEast() {
  const mode=GameRules.GetGameModeEntity();
  for(const c of cast) byId[c.id]=c;
  byId.remote=remote;
  LinkLuaModifier("modifier_wtd_npc","east/npc",LuaModifierMotionType.NONE);
  installStratagems();
  let started=false;
  mode.SetContextThink("wtd_east",()=>{
    if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return .25;
    if(!started) {started=true;spawnActors();installEncounters();}
    for(const c of cast) {
      const hide=passageHidden(c.id);
      if(hide===(hidden[c.id] ?? false)) continue;
      hidden[c.id]=hide;
      const u=findActor(c.id);
      if(hide) u?.AddNoDraw();else u?.RemoveNoDraw();
    }
    for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
      const pid=i as PlayerID,s=session(pid);
      if(s) update(pid,s);
      else if(sessions[pid]) {questCancelWater(pid);delete sessions[pid];}
    }
    return .2;
  },.25);
  CustomGameEventManager.RegisterListener("wtd_east_act",(source,e)=>{
    const pid=e.PlayerID,s=session(pid);
    if(!started || !s || PlayerResource.GetPlayer(pid)?.entindex()!==source || typeof e.action!=="string" ||
      e.action.length>160 || typeof e.npc!=="string" || e.npc.length>40 || typeof e.token!=="number") return;
    if(e.action!=="close" && s.next>Time()) return;
    s.next=Time()+.06;
    handle(s,e.npc,e.action,e.token);
    update(pid,s);
  });
  ListenToGameEvent("player_reconnected",e=>{delete sessions[e.PlayerID];questCancelWater(e.PlayerID);},undefined);
  ListenToGameEvent("dota_player_gained_level",e=>{
    const h=PlayerResource.GetSelectedHeroEntity(e.player_id);
    if(h && h.entindex()===e.hero_entindex) questLevel(h);
  },undefined);
  ListenToGameEvent("player_chat",e=>{
    const text=e.text.trim().toLowerCase(),s=session(e.playerid);
    if(!s || !live(s.hero)) return;
    if(text==="zdss") s.message=questWaterAuto(s.hero);
    else if(text.startsWith("-ch")) s.message=customTitle(s.hero,e.text);
    else if(text==="-36") s.message=record()+"　指桑骂槐"+(city.rescued?"已救城":city.rescue?"已完成":"待完成")+
      "　空城计"+(inventory(s.hero).counters.emptyCity===1?"已完成":"待完成");
    else if(text==="hg") {open(s);s.message=shortcut(s.hero,"-hc");}
    else if(text==="-tp") open(s,"remote");
    else if(["-hc","-hc2","-tp 1","-tp 2","-tp 3","-tp 4","-tp 5"].includes(text)) {
      open(s);s.message=shortcut(s.hero,text);
    } else return;
    update(e.playerid,s);
  },undefined);
}
