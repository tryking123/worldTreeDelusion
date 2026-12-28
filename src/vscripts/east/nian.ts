import {live} from "../combat";
import {addBaseStats} from "../items/fruit";
import {exchange,labels,notify} from "../items/state";
import {playerOf} from "../playerHero";
import {point} from "./locations";
import {festivalLoot,storyParticipant} from "./loot";

const interval=900,lifetime=420;
// J5550–5551，按东卷地形的 1.55 倍映射。兜底点在各自区域内，与入口连通。
const regions=[
  {name:"常山",entry:"wtd_c01_entry",x1:5216,y1:-9568,x2:8288,y2:-3584,x:10109,y:-9734},
  {name:"虎牢关",entry:"wtd_c02_entry",x1:2816,y1:-2688,x2:9280,y2:7456,x:6389,y:5026}
];
type Visit={round:number;region:typeof regions[number];end:number;unit?:CDOTA_BaseNPC;closed?:boolean};
let visit:Visit|undefined;

const rewards=["I0HV","I09M","I09N","I09O","I09P"];
type Prize={pid:PlayerID;id:string;added?:boolean};
const pending:Prize[]=[];

/** 满包后可能只欠装备。属性已发放的份额不能重复叠加。 */
export function nianSnapshot(pid:PlayerID) {
  const items:Record<string,number>={};
  let pendingStats=0;
  for(const prize of pending) if(prize.pid===pid) {
    items[prize.id]=(items[prize.id] ?? 0)+1;
    if(!prize.added) pendingStats+=14;
  }
  return {items,pendingStats};
}

/** 奖品在击杀时按人抽取。重连、满包或换体只补未发的部分，不重新掷骰。 */
function deliver() {
  for(let i=pending.length-1;i>=0;i--) {
    const prize=pending[i],pid=prize.pid;
    if(!storyParticipant(pid)) {pending.splice(i,1);continue;}
    if(PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid);
    if(!h || h.IsNull() || !h.IsRealHero() || h.IsIllusion() || playerOf(h)!==pid) continue;
    const first=!prize.added;
    if(first) {
      addBaseStats(h,14,14,14);
      prize.added=true;
    }
    if(exchange(h,[],[prize.id])) {
      pending.splice(i,1);
      notify(h,"年兽奖励 · "+(first?"三围各 +14，":"")+"获得"+labels[prize.id]);
    } else if(first) notify(h,"年兽奖励 · 三围各 +14，腾出物品格后自动领取"+labels[prize.id]);
  }
}

/** J54848–54889。局内时钟决定轮次，首场在第 900 秒。击杀、超时或异常移除后本轮不补。 */
export function nianSpawns(now=GameRules.GetDOTATime(false,false)) {
  if(pending.length>0) deliver();
  const round=Math.floor(now/interval),remaining=round*interval+lifetime-now;
  if(round<1 || (visit && round<visit.round)) return [];
  if(!visit || visit.round!==round) {
    if(remaining<=0) return [];
    visit={round,region:regions[RandomInt(0,1)],end:GameRules.GetGameTime()+remaining};
  }
  const v=visit;
  if(v.closed) return [];
  if(remaining<=0 || (v.unit && (!live(v.unit) || v.unit.GetTeamNumber()!==DotaTeam.BADGUYS))) {
    v.closed=true;
    if(remaining<=0 && live(v.unit)) GameRules.SendCustomMessage("双头年兽已离开"+v.region.name+"。",0,0);
    return [];
  }
  return [{raw:"N01W",anchor:"nian_"+round,count:1}];
}

export function nianBonus() {return ((visit?.round ?? 1)-1)*15;}

export function nianPoint() {
  if(!visit || visit.closed || visit.unit) return;
  const r=visit.region,entry=point(r.entry);
  if(!entry) return;
  for(let i=0;i<=24;i++) {
    const x=i===24?r.x:Math.round(RandomFloat(r.x1,r.x2)*1.55);
    const y=i===24?r.y:Math.round(RandomFloat(r.y1,r.y2)*1.55);
    const p=GetGroundPosition(Vector(x,y,0),undefined);
    if(p.__sub(entry).Length2D()<700 || !GridNav.IsTraversable(p) || GridNav.IsBlocked(p)) continue;
    if(GridNav.CanFindPath(entry,p)) return p;
  }
}

export function nianBorn(u:CDOTA_BaseNPC) {
  const v=visit;
  if(!v || v.closed || v.unit || !live(u)) return;
  v.unit=u;
  const p=u.GetAbsOrigin(),seconds=Math.ceil(v.end-GameRules.GetGameTime());
  GameRules.SendCustomMessage("双头年兽出现在"+v.region.name+"！"+(seconds===420?"7 分钟":seconds+" 秒")+"后离开。",0,0);
  MinimapEvent(DotaTeam.GOODGUYS,u,p.x,p.y,MinimapEventType.HINT_LOCATION,15);
}

/** J55066–55117。死者所属阵营由公共战斗登记核验，本处再核对轮次和实体。 */
export function nianKill(u:CDOTA_BaseNPC,killer?:CDOTA_BaseNPC) {
  const v=visit;
  if(!v || v.closed || v.unit!==u || GameRules.GetGameTime()>=v.end) return;
  v.closed=true;
  // 爆竹与年兽的团队大奖互斥。两条路径都先关闭本轮，避免再次生成或重复结算。
  if(festivalLoot(15*v.round,u.GetAbsOrigin(),killer)) {
    GameRules.SendCustomMessage("双头年兽已被击败，本次掉落一枚爆竹。",0,0);
    return;
  }
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(storyParticipant(pid)) pending.push({pid,id:rewards[RandomInt(0,rewards.length-1)]});
  }
  GameRules.SendCustomMessage("双头年兽已被击败，全队三围各 +14，每人获得一件新年装备！",0,0);
  deliver();
}
