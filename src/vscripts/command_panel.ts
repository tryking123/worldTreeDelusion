import {progress} from "./ascension";
import {playerOf} from "./playerHero";
import {abilityName,Actor,live} from "./combat";
import {gear} from "./items/gear";
import {growth,runeGrowth,runeStage,soulLimit} from "./items/growth";
import {idOf,Instance,inventory} from "./items/state";

type Slot={ent:number;state:string;detail:string};
type Data=ReturnType<typeof progress> & {wood:number;seed:number;fit:number;slots:Record<string,Slot>};
declare global {
  interface CustomGameEventDeclarations {
    wtd_panel:{action:string;from:number;to:number;source:number;target:number};
    wtd_panel_info:Data;
    wtd_panel_result:{message:string;reset:number};
  }
}
const slots=[0,1,2,5];
const watchers:Partial<Record<PlayerID,{last:string;until:number}>>={};
const lastAction:Partial<Record<PlayerID,number>>={};

function contents(h:Actor) {
  const b=inventory(h),n=b.counters;
  const data:Data={...progress(h),wood:n.wood ?? 0,seed:n.seed ?? 0,fit:n.tryOn ?? 0,slots:{}};
  let stamp=data.wood+"/"+data.seed+"/"+data.fit+"/"+data.rebirth+"/"+data.job+"/"+data.task;
  for(let i=0;i<9;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined,id=idOf(it);
    if(!it || !id) continue;
    const g=gear[id],worn=b.active.some(v=>v.item===it);
    let state="可使用";
    const hints:string[]=[];
    if(i>=6) state="背包";
    else if(!live(h)) state="等待复活";
    else if(it.IsMuted()) state="暂时失效";
    else if(g!==undefined) {
      if(worn) state="生效中";
      else if(g.slot==="符石" || g.slot==="宠物") state="待启用";
      else if((it.labOwner!==playerOf(h) || data.fit!==1) && ((g.requireStr ?? 0)>h.GetBaseStrength() ||
          (g.requireAgi ?? 0)>h.GetBaseAgility() || (g.requireInt ?? 0)>h.GetBaseIntellect())) state="属性不足";
      else state="部位冲突";
      if(g.set) hints.push(g.set+" · 已装备 "+b.active.filter(a=>gear[a.id]?.set===g.set).length+" 件");
    } else if(it.IsPassive()) state="持有";
    if(growth[id]) hints.push("击杀 "+(it.kills ?? 0)+"/"+growth[id][0]);
    const stage=runeStage(id,it.kills);
    if(stage>0) hints.push(stage===3?"三阶 · 已满阶":(stage===2?"二阶":"一阶")+" · 击杀 "+(it.kills ?? 0)+"/"+runeGrowth[id][stage-1]);
    if(soulLimit[id]!==undefined) hints.push("灵魂 "+(it.souls ?? 0)+"/"+soulLimit[id]);
    if(it.seal!==undefined) hints.push("解封 "+it.seal+"/11");
    if(it.medal) hints.push("强化 +"+(it.ranks ?? 0)+"  力 "+it.medal.str+"  敏 "+it.medal.agi+"  智 "+it.medal.int);
    if(it.labOwner!==undefined) hints.push("测试品");
    const ent=it.entindex(),detail=hints.join("   ");
    data.slots[String(i)]={ent,state,detail};
    stamp+="|"+i+","+ent+","+state+","+detail;
  }
  return {data,stamp};
}

function inOrder(h:Actor) {
  const id=h.wtdId;
  if(!id) return;
  const actual:string[]=[],expected:string[]=[];
  for(let i=0;i<4;i++) expected.push(abilityName(id,i));
  for(const slot of slots) {
    const skill=h.GetAbilityByIndex(slot);
    if(!skill || !expected.includes(skill.GetAbilityName()) || skill.IsInAbilityPhase()) return;
    actual.push(skill.GetAbilityName());
  }
  return {expected,actual};
}

// 调换真实的技能栏位。沿用当前玩家的 Dota 快捷键，不重建技能或重置冷却。
export function arrange(h:Actor,from:number,to:number,reset=false) {
  if(!live(h) || h.IsChanneling()) return false;
  const order=inOrder(h);
  if(!order) return false;
  const {actual,expected}=order;
  if(!reset) {
    if(from===to || !actual[from] || !actual[to]) return false;
    h.SwapAbilities(actual[from],actual[to],true,true);
    return h.GetAbilityByIndex(slots[from])?.GetAbilityName()===actual[to];
  }
  for(let i=0;i<4;i++) {
    const current=h.GetAbilityByIndex(slots[i])!;
    if(current.GetAbilityName()!==expected[i]) h.SwapAbilities(current.GetAbilityName(),expected[i],true,true);
  }
  return slots.every((slot,i)=>h.GetAbilityByIndex(slot)?.GetAbilityName()===expected[i]);
}

export function installPanel() {
  const env=getfenv() as {wtdCommandListener?:CustomGameEventListenerID};
  if(env.wtdCommandListener!==undefined) CustomGameEventManager.UnregisterListener(env.wtdCommandListener);
  env.wtdCommandListener=CustomGameEventManager.RegisterListener("wtd_panel",(source,e)=>{
    const id=e.PlayerID;
    if(!PlayerResource.IsValidPlayerID(id) || PlayerResource.GetTeam(id)!==DotaTeam.GOODGUYS) return;
    const p=PlayerResource.GetPlayer(id);
    if(!p || p.entindex()!==source || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    const h=PlayerResource.GetSelectedHeroEntity(id) as Actor|undefined;
    if(!h || h.IsNull() || playerOf(h)!==id || !h.IsRealHero() || h.IsIllusion() || !h.wtdId) return;
    if(e.action==="close") {delete watchers[id];return;}
    if(e.action==="open") {
      const current=watchers[id];
      if(current && current.until>Time()+29.7) return;
      watchers[id]={last:"",until:Time()+30};
      return;
    }
    if((lastAction[id] ?? 0)>Time()) return;
    lastAction[id]=Time()+.06;
    if(e.action!=="swap" && e.action!=="reset") return;
    const valid=(i:number)=>typeof i==="number" && Math.floor(i)===i && i>=0 && i<4;
    if(e.action==="swap" && (!valid(e.from) || !valid(e.to) || h.GetAbilityByIndex(slots[e.from])?.entindex()!==e.source ||
        h.GetAbilityByIndex(slots[e.to])?.entindex()!==e.target)) return;
    const ok=arrange(h,e.from,e.to,e.action==="reset");
    const message=ok?(e.action==="reset"?"已恢复默认技能顺序":"技能位置已交换，冷却保留"):"请等英雄复活或施法结束后再试";
    CustomGameEventManager.Send_ServerToPlayer(p,"wtd_panel_result",{message,reset:ok && e.action==="reset"?1:0});
    if(IsInToolsMode()) print("[WTD-PANEL]",e.action,id,ok,message);
  });
  GameRules.GetGameModeEntity().SetContextThink("wtd_panel_sync",()=>{
    for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
      const pid=i as PlayerID,watch=watchers[pid];
      if(!watch) continue;
      const h=PlayerResource.GetSelectedHeroEntity(pid),p=PlayerResource.GetPlayer(pid);
      if(!p || !h || h.IsNull() || Time()>watch.until) {delete watchers[pid];continue;}
      const {data,stamp}=contents(h);
      if(stamp===watch.last) continue;
      watch.last=stamp;
      CustomGameEventManager.Send_ServerToPlayer(p,"wtd_panel_info",data);
    }
    return .25;
  },.5);
}
