import {Actor} from "../combat";
import {ascend,challengeHeart,progress} from "../ascension";
import {balance,playerOf,spend} from "../playerHero";
import {exchange,idOf,inventory,labels,stored} from "../items/state";
import {shoals} from "./camps";
import {feint,markRetreat} from "./stratagems";
import {point} from "./locations";
import {questCancelWater,questStage} from "./quests";
import {passageProgress} from "./passage";
import {arrived,chapter,riverState,rooms} from "./river";
import {titleAct,titleOptions} from "./titles";
import {challengeZhao,zhaoOffer} from "./zhaoChallenge";
import type {EastOption} from "./types";

type Route={label:string;anchor:string;gold:number;lock?:string};
const cityCooldown:Partial<Record<PlayerID,number>>={};
const chapterNames=["常山大牢","虎牢关","五关东岸","江东起岸","荆州入口"];
const signs:Record<string,string>={
  scout:"图斯卡在西岸渡口，取水岸在西北。沿北路到县榜，往东西岔路清营。",
  rich:"顺手牵羊需要有效的村民事件。此地没有可供计数的村民。",
  doctor4:"拆完水寨九处塔阵，船坞西边的栈桥就能通往前线。",
  temple:"想找树王，先去荆州木头房累计击败一百名树人，再到皇榜揭榜。",
  donkey:"城西由南向北依次是稀有、罕见、极品三家装备店。金币和木材可在主城互换。"
};
export function home() {return "wtd_c0"+chapter()+"_entry";}

// 所有选项在执行前从当前进度重新生成。客户端只能传回选项编号。
function routes(h:Actor,id:string) {
  const list:Route[]=[],p=passageProgress(),r=riverState();
  const add=(label:string,anchor:string,gold=0,lock?:string)=>{list.push({label,anchor,gold,lock});};
  const gate=(ready:boolean,reason:string)=>ready?undefined:reason;
  if(id==="ferry") add("北渡虎牢关","wtd_c02_entry",0,gate(questStage()>=3,"向赵云终报后开放"));
  if(id==="south") add("返回常山北口","wtd_c01_exit");
  if(id==="dragon") add("飞渡五关","wtd_c03_entry",0,gate(p.luDead,"先击败吕布"));
  if(id==="phoenix") add("返回北岸","wtd_c02_exit");
  if(id==="scout" || id==="hunter" || id==="gatekeeper" || id==="travel" || id==="city")
    add("中央驿站","wtd_hub");
  if(id==="post" || id==="travel") for(let i=0;i<chapter();i++) add(chapterNames[i],"wtd_c0"+(i+1)+"_entry");
  if(id==="post" || id==="gatekeeper" || id==="remote") {
    for(let i=2;i<=5;i++) if(p.gates>=i-1) add("第"+i+"关","wtd_c03_gate_0"+i,i*10);
  }
  const landing=gate(r.landed,"请先在船坞雇船登陆");
  if(id==="dock") add("雇船登陆 · 本人","wtd_c04_switch",r.landed?0:100,gate(p.gates===5,"须通过五关"));
  if(id==="bridge" || id==="dock") add("栈桥直达前线","wtd_c04_exit",0,gate(r.towers===27,"须拆除 27 座塔"));
  if(id==="dock") for(const anchor in shoals) add("海妖浅滩 "+anchor.slice(-2),anchor,0,landing);
  if(id==="beach" || id==="eastBank" || id==="pier") {
    if(id!=="eastBank") add("西岸塔阵","wtd_c04_tower_01",0,gate(r.opened,"须击破军营开关"));
    if(id!=="pier") add("东岸塔阵","wtd_c04_exit",0,gate(r.opened,"须击破军营开关"));
    add("返回江东船坞","wtd_shop_c04",0,landing);
  }
  if(id==="pier") add("进驻荆州","wtd_c05_entry",0,gate(r.cao,"须击败曹操"));
  if(id==="post" || id==="city" || id==="travel") add("华佗与心魔场","wtd_trial_mind_entry",0,gate(r.cao,"荆州开放后可用"));
  if(id==="mind" || id==="doctor") add("返回中央驿站","wtd_hub");
  if(id==="city" || id==="travel" || id==="remote" || id==="post") {
    const remaining=Math.ceil((cityCooldown[playerOf(h)] ?? 0)-GameRules.GetGameTime());
    if(r.cao) {
      add("主城集结点","wtd_c05_exit",0,gate(remaining<=0,"冷却 "+remaining+" 秒"));
      for(const [name,,anchor] of rooms) add(name,anchor);
    }
  }
  if(id==="remote") add("返回"+chapterNames[chapter()-1],home());
  return list;
}

function travel(h:Actor,route:Route,recall=false) {
  const pid=playerOf(h);
  if(route.lock) return route.lock;
  if((h as Actor & {trial?:unknown}).trial!==undefined || inventory(h).counters.sparring===1 || h.IsChanneling() ||
    (h.IsStunned() && !(recall && h.HasModifier(feint))) || h.IsRooted() || h.HasModifier("modifier_wtd_recast")) return "当前无法离开";
  if(balance(h)<route.gold) return "金币不足";
  const to=point(route.anchor);
  if(!to) return "落点不可用，未扣款";
  const original=h.GetAbsOrigin();
  const escape=recall && h.GetHealth()>0 && h.GetHealth()*50<=h.GetMaxHealth();
  questCancelWater(pid);
  h.Stop();
  FindClearSpaceForUnit(h,to,true);
  if(h.GetAbsOrigin().__sub(to).Length2D()>370 || !GridNav.CanFindPath(h.GetAbsOrigin(),to)) {
    FindClearSpaceForUnit(h,original,true);
    return "落点拥挤，未扣款";
  }
  if(route.gold>0) spend(h,route.gold,ModifyGoldReason.ABILITY_COST);
  if(route.anchor==="wtd_c05_exit") cityCooldown[pid]=GameRules.GetGameTime()+10;
  arrived(route.anchor);
  if(recall) h.RemoveModifierByName(feint);
  PlayerResource.SetCameraTarget(pid,h);
  GameRules.GetGameModeEntity().SetContextThink("east_camera_"+pid,()=>{
    PlayerResource.SetCameraTarget(pid,undefined);return undefined;
  },.25);
  const earned=escape?markRetreat():"";
  return earned.length>0?earned:route.label+(shoals[route.anchor]?" · 输入 -hc 返回"+chapterNames[chapter()-1]:" · 已抵达");
}

export function shortcut(h:Actor,text:string) {
  const anchor=text==="-hc"?home():text==="-hc2" || text==="-tp 1"?"wtd_c05_exit":rooms[Number(text.slice(4))-2]?.[2];
  const route=routes(h,"remote").find(v=>v.anchor===anchor);
  return route?travel(h,route,text==="-hc"):"该目的地尚未开放";
}

function findSlot(h:Actor,item:string) {
  for(let i=0;i<9;i++) if(idOf(h.GetItemInSlot(i))===item) return i;
  return -1;
}
function writ(h:Actor,id:string) {
  const g=progress(h);
  if(id==="asura") return {item:"I09L",detail:"零转，基础力量 100、智力 50。继承修罗后保留经验与物品。",
    lock:g.rebirth>0 || h.wtdId==="U006"?"仅可在转生前继承一次":h.GetBaseStrength()<100 || h.GetBaseIntellect()<50?"基础属性不足":undefined};
  if(id==="doctor") return {item:"I0BK",detail:g.task,lock:g.job===1?"已转职":
    g.rebirth<3 || h.GetLevel()<111?"三转 111 级":undefined};
  if(id==="city") return {item:"I08C",detail:g.next+"。使用时扣款。",lock:g.rebirth>=6?"已完成六转":undefined};
}

export function serviceOptions(h:Actor,id:string):EastOption[] {
  if(id==="titleBank" || id==="titles") return titleOptions(h);
  const result:EastOption[]=[];
  if(id==="zhao") result.push(zhaoOffer(h));
  if(signs[id]) result.push({id:"hint",tag:"见闻",label:"听取线索",detail:signs[id]});
  if(id==="mind") result.push({id:"heart",label:"挑战心魔",detail:progress(h).next,tag:"个人",
    disabled:h.GetLevel()<100?"需要 100 级":undefined,confirm:"现在开始本人的心魔挑战？"});
  const w=writ(h,id);
  if(w) {
    const slot=findSlot(h,w.item),packed=slot<0 && stored(h,w.item);
    result.push({id:"writ_"+slot,label:(slot<0 && !packed?"领取":"使用")+labels[w.item],icon:w.item,tag:"个人",detail:w.detail,
      disabled:w.lock ?? (packed?"请从大背包移到主栏":slot>=6?"请先移到主栏":undefined),
      confirm:slot<0?"领取到本人行囊，使用时复核条件。":w.detail+" 确认使用？"});
  }
  for(const r of routes(h,id)) result.push({id:"go_"+r.anchor+"_"+r.gold,label:r.label,tag:"通行",
    detail:r.gold>0?r.gold+" 金 · 余额 "+balance(h):shoals[r.anchor]?"可选狩猎 · 免费 · 输入 -hc 返回"+chapterNames[chapter()-1]:"本人通行 · 免费",
    disabled:r.lock ?? (balance(h)<r.gold?"金币不足":undefined),
    confirm:r.gold>0?"支付 "+r.gold+" 金前往"+r.label+"，余 "+(balance(h)-r.gold)+" 金。":undefined});
  return result;
}
export function serviceAct(h:Actor,id:string,action:string) {
  if(id==="titleBank" || id==="titles") return titleAct(h,action);
  if(id==="zhao" && action==="zhao_challenge") return challengeZhao(h);
  if(action==="hint") return signs[id];
  if(action==="heart") return challengeHeart(h) ?? "心魔挑战已受理";
  if(action.startsWith("writ_")) {
    const w=writ(h,id);
    if(!w || w.lock) return w?.lock ?? "条件已变化";
    const slot=findSlot(h,w.item);
    if(slot<0 && stored(h,w.item)) return "请从大背包移到主栏";
    if(action!=="writ_"+slot || slot>=6) return "请核对主栏中的凭证";
    if(slot<0) return exchange(h,[],[w.item])?"已领取"+labels[w.item]+"，使用时才会生效":"请腾出一格";
    return ascend(h,slot,w.item) ?? "已受理，请查看任务状态";
  }
  const route=routes(h,id).find(r=>"go_"+r.anchor+"_"+r.gold===action);
  return route?travel(h,route):"通路已变化";
}
