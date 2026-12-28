import {Actor,live} from "../combat";
import {playerOf} from "../playerHero";
import {exchange,idOf,Instance,inventory,Inventory,labels,locate,notify} from "./state";
import {processItem} from "./workshop";

type Device={item:Instance;speed:number;height:number;safe?:Vector;last?:Vector};
type Bag=Inventory & {coldStar?:Device};
const hint="流星装置 · -sd1500 设推进速度，-gd500 升空，-gd 落地，-sd 关闭推进";
export const coldStarParticle="particles/units/heroes/hero_mirana/mirana_starfall_attack.vpcf";

/** 多颗寒星会同时索敌。命中与装置各自限频，同一英雄共用冷却。 */
export function starfall(h:Actor,target?:CDOTA_BaseNPC) {
  const n=inventory(h).counters,now=GameRules.GetGameTime(),key=target?"starHitAt":"starStartAt";
  if((n[key] ?? -1)>now) return;
  n[key]=now+1;
  const unit=target ?? h;
  const id=ParticleManager.CreateParticle(coldStarParticle,ParticleAttachment.ABSORIGIN_FOLLOW,unit);
  ParticleManager.SetParticleControl(id,0,unit.GetAbsOrigin());
  ParticleManager.ReleaseParticleIndex(id);
}

/** 仅在刷钱房内结算。J36447–36463 先检查发钱前余额，累计满额后的下一次才验收。 */
export function awardColdStarGold(h:Actor,before:number,gold:number) {
  const n=inventory(h).counters;
  if(n.starClaimed===1 || n.starOwed===1) return;
  if(before<50 && gold>=75 && (n.starGold ?? 0)<1) {
    n.starGold=1;
    notify(h,"无中生有 · 已开始累计刷钱房收入，目标 20000 金");
  }
  if((n.starGold ?? 0)<=0) return;
  if(n.starGold<20000) n.starGold+=gold;
  else if(before+gold>=20000) {
    n.starOwed=1;
    if(!deliver(h)) notify(h,"无中生有 · 奖励已保留，腾出一个物品格后自动领取");
  }
}

function deliver(h:Actor) {
  const n=inventory(h).counters;
  if(!exchange(h,[],["I09W"])) return false;
  delete n.starOwed;
  n.starClaimed=1;
  notify(h,"无中生有 · 获得同名装备，可与增强版黯夜寒星自动合成豪华版");
  return true;
}

/** J37676–37755。与点击合成共用原配方和一次交换，换格完成后只核对主栏实物。 */
function combine(h:Actor) {
  const slots:(string|undefined)[]=[];
  let base=0,enhance=-1,deluxe=-1,hasBC=false,hasBD=false;
  for(let i=0;i<6;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined;
    const id=idOf(item);
    if(!item || !id) continue;
    slots[i]=id;
    if(id==="I0A5") base++;
    if(id==="I0BC") hasBC=true;
    if(id==="I0BD") hasBD=true;
    if(id==="I09W") enhance=i;
    if(id==="I08L") deluxe=i;
  }
  const index=base===6?0:enhance>=0 && hasBC?enhance:hasBD?deluxe:-1;
  if(index<0) return;
  const r=processItem(slots[index]!,slots,index);
  if(!r || r.consume.length===0) return;
  const pid=playerOf(h);
  let lab:PlayerID|undefined;
  for(const slot of r.consume) {
    const item=h.GetItemInSlot(slot) as Instance|undefined;
    if(!item || idOf(item)!==slots[slot] || (item.bound!==undefined && item.bound!==pid)) return;
    if(item.labOwner!==undefined) {
      if(item.labOwner!==pid) return;
      lab=pid;
    }
  }
  if(exchange(h,r.consume,r.give,lab)) {
    starfall(h);
    notify(h,"自动合成 · "+labels[r.give[0]]);
  }
}

function device(h:Actor) {
  for(let i=0;i<6;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined;
    if(item && idOf(item)==="I0CZ" && !item.IsMuted()) return item;
  }
}

function ground(h:Actor) {
  const p=GetGroundPosition(h.GetAbsOrigin(),h);
  if(GridNav.IsTraversable(p) && !GridNav.IsBlocked(p)) return p;
}

/** 短距离可越障，落脚必须与上一处安全格连通。驿站、回城等瞬时传送另立安全格。 */
function flight(h:Actor,d:Device,landing=false) {
  const p=h.GetAbsOrigin(),to=ground(h);
  if(to && (!d.safe || (d.last && p.__sub(d.last).Length2D()>600) || GridNav.CanFindPath(d.safe,to))) {
    d.safe=to;
  } else if(d.safe && (landing || to || p.__sub(d.safe).Length2D()>320)) {
    h.Stop();
    FindClearSpaceForUnit(h,d.safe,true);
  }
  d.last=h.GetAbsOrigin();
}

function suspended(h:Actor) {
  return (h as Actor & {trial?:unknown}).trial!==undefined || inventory(h).counters.sparring===1 ||
    h.HasModifier("modifier_wtd_recast");
}

export function refreshColdStar(h:Actor) {
  const b=inventory(h) as Bag;
  if(b.counters.starOwed===1) deliver(h);
  combine(h);
  const d=b.coldStar;
  if(!d) return;
  if(d.item.IsNull() || locate(h,d.item)<0 || d.item.IsMuted() || suspended(h)) {
    if(d.height>0) flight(h,d,true);
    delete b.coldStar;
    return;
  }
  if(d.height>0) flight(h,d);
  return d;
}

export function coldStarDeath(h:Actor) {
  delete (inventory(h) as Bag).coldStar;
  // J46813–46816 每次死亡只移除一颗普通版，强化版和背包物品不计。
  for(let i=0;i<6;i++) {
    const it=h.GetItemInSlot(i);
    if(it && idOf(it)==="I0A5") {h.RemoveItem(it);return;}
  }
}

/** J42105–42204。飞行与推进可独立关闭。游廊允许持有究极版时直接设置高度。 */
export function coldStarCommand(h:Actor,input:string) {
  const text=input.trim().toLowerCase(),cmd=text.slice(0,3);
  if(cmd!=="-sd" && cmd!=="-gd") return;
  const item=device(h);
  if(!item) return notify(h,"请先把黯夜寒星究极版 +11 放进主栏，等待装备生效",false);
  if(suspended(h)) return notify(h,"试炼或切磋中无法使用流星装置",false);
  const digits=text.slice(3).trim();
  for(let i=0;i<digits.length;i++) if(digits[i]<"0" || digits[i]>"9") return notify(h,hint,false);
  const value=digits.length===0?0:Number(digits);
  if(!Number.isFinite(value) || value>2147483647) return notify(h,"请输入有效的整数",false);
  const b=inventory(h) as Bag;
  const d:Device=b.coldStar?.item===item?b.coldStar:{item,speed:0,height:0};
  const start=cmd==="-sd"?d.speed===0:d.height===0;
  if(cmd==="-sd") {
    d.speed=value===0?0:Math.max(1000,value);
  } else if(value===0) {
    if(d.height>0) flight(h,d,true);
    d.height=0;
  } else {
    if(d.height===0) {
      d.safe=ground(h);
      if(!d.safe) return notify(h,"请在可通行的地面启动流星装置",false);
      d.last=h.GetAbsOrigin();
    }
    d.height=Math.max(300,Math.min(1000,value));
    if(d.speed===0) d.speed=2000;
  }
  b.coldStar=d.speed>0 || d.height>0?d:undefined;
  if(start && value>0) starfall(h);
  notify(h,"流星装置 · "+(d.speed>0?"推进 "+d.speed+"（-sd 关闭）":"推进已关闭")+" · "+
    (d.height>0?"飞行高度 "+d.height+"（-gd 落地）":"已落地"));
}

export function installColdStar() {
  ListenToGameEvent("player_chat",e=>{
    const h=PlayerResource.GetSelectedHeroEntity(e.playerid) as Actor|undefined;
    if(live(h) && h.IsRealHero() && !h.IsIllusion() && playerOf(h)===e.playerid) coldStarCommand(h,e.text);
  },undefined);
}
