import {Actor,live} from "../combat";
import {arenaInvite} from "../east/arena";
import {playerOf} from "../playerHero";
import {exchange,idOf,Instance,inventory,locate,notify} from "./state";

// 原图 J43372 的结缘配对名单。只有结缘需要双方持有道具并回选。
export const group="H000 H00B E006 E007 N00Z U00I H00X E00D O00E N01B E00M E00O O00G H018 E00N O00I N01J N01K N01L E00X H01G E00Z N01M E00Y E010 N01P E015 H01N N01V H01Q E01L".split(" ");
type Invite={hero:Actor;item:Instance;end:number};
const inbox:Partial<Record<PlayerID,Invite>>={};
function active(h:Actor) {
  return live(h) && h.IsRealHero() && !h.IsIllusion() && playerOf(h)>=0 && PlayerResource.GetSelectedHeroEntity(playerOf(h))===h;
}
export function invite(h:Actor,item:Instance,id:string,index:number):string|undefined {
  if(item.IsMuted()) return "邀请道具暂不可用";
  const t=item.GetCursorTarget() as Actor;
  if(!active(t) || t===h || h.GetTeamNumber()!==t.GetTeamNumber() || h.GetRangeToUnit(t)>1250) return "请指定附近另一名同队主英雄";
  if(id!=="I0DL") return arenaInvite(h,t,item,id==="I09Z");
  const own=playerOf(h),other=playerOf(t),n=inventory(h).counters,m=inventory(t).counters,now=GameRules.GetGameTime();
  if(n.partner!==undefined || m.partner!==undefined) return "已有伴侣";
  if(!n.I0E1 && !m.I0E1 && group.includes(h.wtdId!)===group.includes(t.wtdId!)) return "角色不符合结缘条件，可使用 I0E1";
  const old=inbox[own];
  if(!old || old.hero!==t || old.end<now) {
    inbox[other]={hero:h,item,end:now+30};
    notify(t,"收到结缘邀请，30 秒内用 "+id+" 回选对方接受");
    item.EndCooldown();
    notify(h,"已发出邀请，接受前请保留主栏道具");
    return;
  }
  const j=old.item.IsNull()?-1:locate(t,old.item);
  if(j<0 || idOf(old.item)!==id || old.item.IsMuted() || h.GetItemInSlot(index)!==item) return "对方的邀请道具已失效";
  delete inbox[own];delete inbox[other];
  // 两个槽位已经复验。移除操作没有产物，主线程内同步完成。
  exchange(h,[index],[]);exchange(t,[j],[]);
  n.partner=other+1;m.partner=own+1;
  notify(h,"结缘成功");notify(t,"结缘成功");
}
