import {Actor,live} from "../combat";
import {playerOf} from "../playerHero";
import {trainingKit} from "../ascension";
import {clearScenarios} from "./story";
import {refreshCarried} from "./passives";
import {practice} from "../trials";
import {exchange,Instance,inventory,labels,notify} from "./state";

declare global {
  interface CustomGameEventDeclarations {
    wtd_item_request:{action:string,id:string,count:number,seq:number};
    wtd_item_result:{ok:number,message:string,seq:number,quickEnt?:number};
  }
}

// 命令行自动化试验仅在本地工具中运行，与房间的发放权限分开。
export function labEnabled() { return IsInToolsMode() && !IsDedicatedServer(); }
const requests:Partial<Record<PlayerID,{recent:number[],time:number}>>={};

// 测试品绑定发放对象。只认连接所属主英雄，不接受客户端指定实体、脚本名或目标玩家。
export function installLab() {
  ListenToGameEvent("game_rules_state_change",()=>{
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    CustomNetTables.SetTableValue("wtd_selection","items",{id:"",deadline:0,enabled:GameRules.IsCheatMode()?1:0});
  },undefined);
  CustomGameEventManager.RegisterListener("wtd_item_request",(source,e)=>{
    if(!GameRules.IsCheatMode() || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    const pid=e.PlayerID;
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS) return;
    const p=PlayerResource.GetPlayer(pid);
    if(!p || p.entindex()!==source || typeof e.seq!=="number" || e.seq<=0 || e.seq!==Math.floor(e.seq)) return;
    const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
    if(!h || h.IsNull() || playerOf(h)!==pid || !h.IsRealHero() || h.IsIllusion() || !h.wtdId || !h.IsAlive()) {
      CustomGameEventManager.Send_ServerToPlayer(p,"wtd_item_result",{seq:e.seq,ok:0,message:"请等待主英雄进入战场或复活"});
      return;
    }
    const now=Time();
    const r=requests[pid] ?? (requests[pid]={time:0,recent:[]});
    if(r.recent.includes(e.seq)) return;
    if(now<r.time) {notify(h,"操作过快，请稍后再试",false,e.seq);return;}
    r.time=now+0.12;
    r.recent.push(e.seq);
    if(r.recent.length>32) r.recent.shift();
    if(["challenge","rebirth","career","maxjob"].includes(e.action)) {
      const reason=trainingKit(h,e.action);
      notify(h,reason ?? (e.action==="maxjob"?"已开启本局六转与专属被动":e.action==="challenge"?"已提升等级，使用挑战心魔进入试炼":
        e.action==="career"?"已发放转职物品，再次领取可补齐华佗所需装备":"已补齐本次转生条件，在主栏使用转生"),!reason,e.seq);
    } else if(e.action==="dummy") {
      practice(pid);
      notify(h,"已切换训练木桩",true,e.seq);
    } else if(e.action==="fit") {
      const b=inventory(h);
      b.counters.tryOn=b.counters.tryOn===1?0:1;
      notify(h,b.counters.tryOn===1?"已开启试穿，仅测试品忽略基础属性要求":"已关闭试穿，恢复基础属性要求",true,e.seq);
    } else if(e.action==="supplies") {
      const c=inventory(h).counters;
      c.storyPoints=(c.storyPoints ?? 0)+500;c.rebirthPoints=(c.rebirthPoints ?? 0)+500;
      c.wood=(c.wood ?? 0)+100;
      c.seed=(c.seed ?? 0)+1500;
      notify(h,"测试补给 · 木材 "+c.wood+"，种子 "+c.seed+"，本局模拟点数各 +500",true,e.seq);
    } else if(e.action==="clear") {
      const remove:number[]=[];
      for(let i=0;i<9;i++) if((h.GetItemInSlot(i) as Instance|undefined)?.labOwner===pid) remove.push(i);
      const ok=exchange(h,remove,[]);
      let count=remove.length;
      if(ok) {
        const storage=inventory(h).storage;
        if(storage) for(let slot=9;slot<45;slot++) {
          const item=storage[slot];
          if(!item) continue;
          if(item.IsNull()) {delete storage[slot];continue;}
          if(item.labOwner!==pid) continue;
          delete storage[slot];
          UTIL_Remove(item);
          count++;
        }
        clearScenarios(h);
        refreshCarried(h);
      }
      notify(h,ok?"已回收 "+count+" 件测试品，已用道具效果保留":"物品已变动，请重试",ok,e.seq);
    } else if(e.action==="give" && typeof e.id==="string" && labels[e.id] && typeof e.count==="number"
      && e.count>=1 && e.count<=6 && e.count===Math.floor(e.count)) {
      const ids:string[]=[];
      for(let i=0;i<e.count;i++) ids.push(e.id);
      const ok=exchange(h,[],ids,pid);
      notify(h,ok?"收到 "+labels[e.id]+" × "+ids.length:"需要 "+ids.length+" 个空格，请检查主栏和背包",ok,e.seq);
    } else notify(h,"物品或操作无效",false,e.seq);
  });
}
