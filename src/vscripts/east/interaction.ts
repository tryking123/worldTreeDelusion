import {Actor,live} from "../combat";
import {syncModelFx} from "../modelFx";
import {balance,playerOf} from "../playerHero";
import {inventory} from "../items/state";
import {cast,Character} from "./cast";
import {findActor,spawnActors} from "./locations";
import {eastAtlas} from "./atlas";
import {installEncounters} from "./encounters";
import {defenseTrack} from "./siege";
import {city} from "./city";
import {eastCleared,installEastSave} from "./save";
import {storyParticipant} from "./loot";
import {heroName,playScene,tickStory} from "./story";
import {northOpen,questAct,questCancelWater,questLevel,questNear,questOptions,questStage,questTrack,questWaterAuto} from "./quests";
import {passageAct,passageHidden,passageNear,passageOptions,passageProgress,passageTrack} from "./passage";
import {chapter,enterHulao,jiangdongReach,riverHidden,riverTrack} from "./river";
import {crossRiver,riverBank,serviceAct,serviceOptions,shortcut} from "./services";
import {bindHome,installEastRespawns,markDead,respawnTrack} from "./respawn";
import {buy,shopOptions} from "./shop";
import {wildAct,wildOptions} from "./wild";
import {installStratagems,record} from "./stratagems";
import {alchemyProgress,installAlchemy} from "./alchemy";
import {customTitle,syncTitles,titleWallet} from "./titles";
import {installZhao,zhaoFighting,zhaoRecord} from "./zhaoChallenge";
import type {EastOption,EastState} from "./types";

type Session={hero:Actor;token:number;npc:string;last:string;atlas?:string;heading?:string;until:number;chapter:number;
  offers:Record<string,string>;message:string;next:number;bank?:string};
const sessions:Partial<Record<PlayerID,Session>>={};
const byId:Record<string,Character>={};
const hidden:Record<string,boolean>={};
const contacts=["zhao","tuska","shore","li","apprentice","seeds","hunter","county","imperial"];
const remote:Character={id:"remote",raw:"",name:"驿路",role:"已开放地点",line:"只移动本人。五关分站按关次收取路费。",
  portrait:"",model:"",anchor:"",dx:0,dy:0,english:"Travel",scale:1};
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

function offStage(id:string) {
  return passageHidden(id) || riverHidden(id) || (id==="zhao" && zhaoFighting());
}

function inRange(h:Actor,c:Character,range:number) {
  if(!live(h) || inventory(h).counters.sparring===1) return false;
  if(c===remote) return true;
  const u=findActor(c.id);
  if(!u || offStage(c.id) || u.GetTeamNumber()!==DotaTeam.GOODGUYS) return false;
  const from=h.GetAbsOrigin(),to=u.GetAbsOrigin();
  return from.__sub(to).Length2D()<=range && GridNav.CanFindPath(from,to);
}

// 位移技能能越岸。按所在摊位限制菜单和自动交付，不拦截试炼道具或强制移动英雄。
const requirements:Record<number,[string,string]>={
  2:["虎牢关","向赵云终报后从常山北口过河，北上走进虎牢关南门"],
  3:["五关","击败吕布后，找冰龙飞渡"],
  4:["江东","击败第五关的秦琪，到船坞南侧找华佗"],
  5:["荆州","击败水寨的曹操"]
};
function chapterLock(c:Character) {
  const a=c.anchor;
  // 北岸返程不要求进城。五关商人和守兵位于第三章开场触发点之前。
  if(c.id==="south" || ((a.startsWith("wtd_c03_") || a==="wtd_shop_c03") && passageProgress().luDead)) return;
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
  const alive=live(h),near:EastState["near"]=[];
  let pos=h.GetAbsOrigin();
  const n=inventory(h).counters;
  if(alive && n.sparring!==1 && (h as Actor & {trial?:unknown}).trial===undefined) {
    // 只响应进入区域的那一刻。多人挤占落点或英雄受控时，离开再进入可重试。
    const bank=riverBank(pos);
    if(bank && (bank==="south" || northOpen())) {
      if(s.bank!==bank) {
        open(s);
        s.message=crossRiver(h,bank);
        pos=h.GetAbsOrigin();
      }
      s.bank=riverBank(pos);
    } else delete s.bank;
    if(enterHulao(pos)) s.message="已进入虎牢关，队伍回城和复活点改为城内";
    jiangdongReach(h);
  } else delete s.bank;
  if(s.chapter!==chapter() && bindHome(h)) s.chapter=chapter();
  if(!alive) {markDead(pid,h);questCancelWater(pid);}
  if(s.heading && (GameRules.GetGameTime()>s.until || !alive || offStage(s.heading))) {
    if(alive && GameRules.GetGameTime()>s.until) s.message="尚未走到交谈范围，请靠近后再点名牌。";
    delete s.heading;
  }
  if(alive && n.sparring!==1) for(const c of cast) {
    const u=findActor(c.id);
    if(!u || offStage(c.id)) continue;
    const distance=pos.__sub(u.GetAbsOrigin()).Length2D();
    if(distance>1500 || !GridNav.CanFindPath(pos,u.GetAbsOrigin())) continue;
    const radius=c.id==="guard"?800:c.id==="horse"?275:c.id==="lu"?500:256;
    if(distance<=radius && u.GetTeamNumber()===DotaTeam.GOODGUYS) {
      if(distance<=256 && s.heading===c.id) {h.Stop();open(s,c.id);}
      if(!chapterLock(c)) {
        const msg=contacts.includes(c.id)?questNear(h,c.raw):passageNear(h,c.id);
        if(msg.length>0) s.message=msg;
        if(offStage(c.id)) continue;
      }
    }
    const mark=c.pin==="board" || c.pin==="story"?"!":distance<=256?"…":"";
    near.push({id:c.id,name:c.name,role:c.role,mark,entity:u.entindex(),range:Math.ceil(distance)});
  }
  const earned=syncTitles(h);
  if(earned.length>0) s.message=s.message.length>0?s.message+" · "+earned:earned;
  if(s.npc!=="" && !inRange(h,byId[s.npc],256)) open(s);
  const c=byId[s.npc],options=c!==undefined?menu(h,c):[],tasks=questTrack(h);
  const river=city.stage==="waiting"?riverTrack(pos):defenseTrack(),passage=passageTrack();
  const track=!alive?respawnTrack(h):river.length>0?river:passage.length>0?passage:tasks.track;
  const wallet=s.npc==="titleBank" || s.npc==="titles"?titleWallet(h):
    c!==undefined?balance(h)+" 金    "+(n.wood ?? 0)+" 木    "+(n.seed ?? 0)+" 种子":"";
  const atlas=eastAtlas();
  const saveReady=eastCleared() && storyParticipant(pid)?1:0;
  const stamp=[s.token,track,tasks.personal,wallet,atlas.version,saveReady,
    near.map(a=>a.id+":"+a.mark+":"+(a.range<=256?0:1)).join(","),
    options.map(o=>o.id+version(o)).join("|")].join(";");
  if(s.last===stamp && s.message==="") return;
  s.offers={};
  for(const o of options) if(!o.disabled) s.offers[o.id]=version(o);
  const fort=city.stage==="defending" && live(city.fort)?city.fort:undefined;
  const line=s.npc==="zhao" && questStage()>=3?
    "常山之围已解。若你已到百级，可以向我的心魔挑战。"+zhaoRecord()+"。":c?.line ?? "";
  const data:EastState={saveReady,near,track,personal:tasks.personal,wallet,npc:s.npc,token:s.token,
    cityHP:fort?.GetHealth() ?? 0,cityMax:fort?.GetMaxHealth() ?? 0,
    message:s.message,name:c?.name ?? "",role:c?.role ?? "",portrait:c?.portrait ?? "",line,options};
  if(s.last==="" || s.atlas!==atlas.version) {data.pins=atlas.entries;s.atlas=atlas.version;}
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
  installEastRespawns();
  installEastSave();
  installStratagems();
  installZhao();
  let started=false,opening=false;
  mode.SetContextThink("wtd_east",()=>{
    if(GameRules.State_Get()>=GameState.POST_GAME) return undefined;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return .25;
    if(!started) {
      started=true;
      spawnActors();
      installAlchemy();
      remote.portrait=byId.post.portrait;
      installEncounters();
    }
    for(const c of cast) {
      const hide=offStage(c.id);
      if(hide===(hidden[c.id] ?? false)) continue;
      hidden[c.id]=hide;
      const u=findActor(c.id);
      if(hide) u?.AddNoDraw();else u?.RemoveNoDraw();
      if(u) syncModelFx(u,hide);
    }
    for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
      const pid=i as PlayerID,s=session(pid);
      if(s) {
        if(!opening) {
          opening=true;
          playScene("opening",()=>{
            GameRules.SendCustomMessage("第一章 · 黄巾之乱　剿灭黄巾士兵和精英，取得赵云的信任。",0,0);
          },heroName(s.hero));
        }
        update(pid,s);
      }
      else if(sessions[pid]) {questCancelWater(pid);delete sessions[pid];}
    }
    tickStory();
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
    else if(text==="-36") {
      const n=inventory(s.hero).counters;
      s.message=alchemyProgress()+"\n"+record()+"　指桑骂槐"+(city.rescued?"已救城":city.rescue?"已完成":"待完成")+"　"+zhaoRecord()+
        "\n个人 · 空城计"+(n.emptyCity===1?"已完成":"待完成")+
        "　远交近攻"+(n.A0VC===1?"已完成":"待完成")+"　调虎离山"+(n.A0K6===1?"已完成":"待完成");
    }
    else if(text==="hg") {open(s);s.message=shortcut(s.hero,"-hc");}
    else if(text==="-tp") open(s,"remote");
    else if(["-hc","-hc2","-tp 1","-tp 2","-tp 3","-tp 4","-tp 5"].includes(text)) {
      open(s);s.message=shortcut(s.hero,text);
    } else return;
    update(e.playerid,s);
  },undefined);
}
