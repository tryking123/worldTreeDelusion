import {Actor,live} from "../combat";
import {playerOf} from "../playerHero";
import {exchange,idOf,Instance,inventory,locate,notify} from "./state";

// 原图 J43372 的配对名单。PvE 不改变玩家队伍，切磋改为同场比拼木桩伤害。
export const group="H000 H00B E006 E007 N00Z U00I H00X E00D O00E N01B E00M E00O O00G H018 E00N O00I N01J N01K N01L E00X H01G E00Z N01M E00Y E010 N01P E015 H01N N01V H01Q E01L".split(" ");
type Invite={hero:Actor;item:Instance;kind:string;end:number};
const inbox:Partial<Record<PlayerID,Invite>>={};
function active(h:Actor) {
  return live(h) && h.IsRealHero() && !h.IsIllusion() && playerOf(h)>=0 && PlayerResource.GetSelectedHeroEntity(playerOf(h))===h;
}
function race(a:Actor,b:Actor,team:boolean) {
  const players=[a,b];
  if(team) for(let i=0;i<4;i++) {
    const pid=i as PlayerID;
    if(!PlayerResource.IsValidPlayerID(pid)) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor;
    if(active(h) && h.GetTeamNumber()===a.GetTeamNumber() && !players.includes(h) && inventory(h).counters.sparring!==1) players.push(h);
  }
  const units=players.map((h,i)=>{
    const p=h.GetAbsOrigin();
    const u=CreateUnitByName("npc_wtd_golem",Vector(p.x+(i%2===1?260:-260),p.y+120,p.z),true,undefined,undefined,DotaTeam.BADGUYS);
    u.SetIdleAcquire(false);u.SetAcquisitionRange(0);u.SetBaseMoveSpeed(0);
    u.SetBaseMaxHealth(10000000);u.SetMaxHealth(10000000);u.SetHealth(10000000);
    u.SetRenderColor(i%2===1?250:80,140,i%2===1?75:255);
    inventory(h).counters.sparring=1;
    notify(h,"切磋开始 · 20 秒内攻击"+(i%2===1?"红":"蓝")+"色木桩");
    return u;
  });
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_spar"),()=>{
    const score=[0,0],members=[0,0];
    for(let i=0;i<units.length;i++) {
      const t=units[i];
      members[i%2]++;
      // 有效的阵亡算击破。外部移除测试木桩不会凭空获得满分。
      if(IsValidEntity(t) && !t.IsNull()) score[i%2]+=10000000-Math.max(0,t.GetHealth());
      if(live(t)) UTIL_Remove(t);
    }
    const uneven=members[0]!==members[1];
    if(uneven) for(let i=0;i<2;i++) score[i]=Math.round(score[i]/members[i]);
    for(let i=0;i<players.length;i++) {
      const h=players[i];
      if(!IsValidEntity(h)) continue;
      const n=inventory(h).counters;
      delete n.sparring;
      if(score[i%2]>score[1-i%2]) n.wins=(n.wins ?? 0)+1;
      notify(h,(uneven?"切磋人均 · 蓝 ":"切磋 · 蓝 ")+score[0]+" ｜ 红 "+score[1]);
    }
    return undefined;
  },20);
}
export function invite(h:Actor,item:Instance,id:string,index:number):string|undefined {
  if(item.IsMuted()) return "邀请道具暂不可用";
  const t=item.GetCursorTarget() as Actor;
  if(!active(t) || t===h || h.GetTeamNumber()!==t.GetTeamNumber() || h.GetRangeToUnit(t)>1250) return "请指定附近另一名同队主英雄";
  const own=playerOf(h),other=playerOf(t),n=inventory(h).counters,m=inventory(t).counters,now=GameRules.GetGameTime();
  const pairing=id==="I0DL";
  if(pairing) {
    if(n.partner!==undefined || m.partner!==undefined) return "已有伴侣";
    if(!n.I0E1 && !m.I0E1 && group.includes(h.wtdId!)===group.includes(t.wtdId!)) return "角色不符合结缘条件，可使用 I0E1";
  } else if(n.sparring===1 || m.sparring===1) return "正在切磋中";
  const old=inbox[own];
  if(!old || old.kind!==id || old.hero!==t || old.end<now) {
    inbox[other]={hero:h,item,kind:id,end:now+30};
    notify(t,"收到"+(pairing?"结缘":"切磋")+"邀请，30 秒内用 "+id+" 回选对方接受");
    item.EndCooldown();
    notify(h,"已发出邀请，接受前请保留主栏道具");
    return;
  }
  const j=old.item.IsNull()?-1:locate(t,old.item);
  if(j<0 || idOf(old.item)!==id || old.item.IsMuted() || h.GetItemInSlot(index)!==item) return "对方的邀请道具已失效";
  delete inbox[own];delete inbox[other];
  // 两个槽位已经复验。移除操作没有产物，主线程内同步完成。
  exchange(h,[index],[]);exchange(t,[j],[]);
  if(pairing) {
    n.partner=other+1;m.partner=own+1;
    notify(h,"结缘成功");notify(t,"结缘成功");
  } else race(t,h,id==="I09Z");
}
