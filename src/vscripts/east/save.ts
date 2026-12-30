import {Actor,live} from "../combat";
import {inventory} from "../items/state";
import {playerOf} from "../playerHero";
import {tournamentPending} from "./arena";
import {city} from "./city";
import {storyParticipant} from "./loot";
import {storyDifficulty} from "./monsters";
import {sceneDone} from "./story";
import {eastSnapshot} from "./saveData";

declare global {
  interface CustomGameEventDeclarations {
    wtd_east_save:{request:number};
    wtd_east_part:{request:number;index:number;count:number;text:string};
  }
}

// 胜利后第三秒发最后一笔剧情点。诸葛亮的对白结束才启动第四届比武，等待结算后再生成存档。
export function eastCleared() {
  return city.stage==="saved" && GameRules.GetGameTime()>=city.finish && sceneDone("epilogue") && !tournamentPending(4);
}

// 在服务端编码，保留空对象、布尔值和小数。快照中的槽位都有明确键名，不依赖 Lua 数组长度。
function quoted(value:string) {
  const [s]=string.gsub(value,'[%z\x01-\x1f"\\]',(ch:string)=>string.format("\\u%04x",ch.charCodeAt(0)));
  return '"'+s+'"';
}
function json(value:unknown):string {
  if(typeof value==="string") return quoted(value);
  if(typeof value==="boolean" || (typeof value==="number" && Number.isFinite(value))) return String(value);
  if(typeof value!=="object" || !value) throw "invalid save field";
  const fields:string[]=[];
  for(const k of Object.keys(value).sort()) fields.push(quoted(k)+":"+json((value as Record<string,unknown>)[k]));
  return "{"+fields.join(",")+"}";
}

function parts(h:Actor,pid:PlayerID) {
  const text=json({
    format:"wtd.east",version:1,map:"wtd_east",accountId:PlayerResource.GetSteamAccountID(pid),
    heroId:h.wtdId,level:h.GetLevel(),difficulty:storyDifficulty()+1,
    elapsed:Math.floor(Math.max(0,GameRules.GetDOTATime(false,false))),player:eastSnapshot(h)
  });
  if(text.length>65536) throw "oversized save";
  const chunks:string[]=[];
  for(let start=0;start<text.length;) {
    // Lua 长度按字节计，切片不能落在中文或表情的 UTF-8 字符中间。
    let end=Math.min(text.length,start+1400);
    while(end>start && end<text.length && (text.charCodeAt(end)&192)===128) end--;
    if(end===start) throw "invalid save text";
    chunks.push(text.slice(start,end));
    start=end;
  }
  return chunks;
}

export function installEastSave() {
  const last:Partial<Record<PlayerID,number>>={};
  CustomGameEventManager.RegisterListener("wtd_east_save",(source,e)=>{
    const pid=e.PlayerID,request=e.request,player=PlayerResource.GetPlayer(pid);
    if(!player || player.entindex()!==source || !storyParticipant(pid) ||
      PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED || typeof request!=="number" ||
      !Number.isInteger(request) || request<=0) return;
    const fail=(text:string)=>CustomGameEventManager.Send_ServerToPlayer(player,"wtd_east_part",{request,index:0,count:0,text});
    if((last[pid] ?? -1)>Time()) return fail("生成过于频繁，请稍等一秒再试。");
    last[pid]=Time()+1;
    if(GameRules.State_Get()!==GameState.GAME_IN_PROGRESS || !eastCleared()) return fail("请等东卷守城和最后一届比武结算。");
    const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
    if(!live(h) || !h.wtdId || !h.IsRealHero() || h.IsIllusion() || playerOf(h)!==pid ||
       h.GetTeamNumber()!==DotaTeam.GOODGUYS || (h as Actor & {trial?:unknown}).trial!==undefined ||
       inventory(h).counters.sparring===1) return fail("请在复活、试炼或比武结束后再保存。");
    // 每次点击都取本人的当前状态。重试和取消不发奖、不消耗物品。
    try {
      const data=parts(h,pid);
      for(let i=0;i<data.length;i++) CustomGameEventManager.Send_ServerToPlayer(player,"wtd_east_part",
        {request,index:i,count:data.length,text:data[i]});
    } catch(err) {
      print("[WTD-SAVE] snapshot failed",pid,tostring(err));
      fail("生成存档码失败，请稍后重试。");
    }
  });
}
