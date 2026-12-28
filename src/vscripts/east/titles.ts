import type {Actor} from "../combat";
import {titles} from "../items/actions";
import {inventory,labels} from "../items/state";
import {enableTitle} from "../items/story";
import {playerOf} from "../playerHero";
import {passageProgress} from "./passage";
import {questStage} from "./quests";
import {riverState} from "./river";
import {city} from "./city";
import type {EastOption} from "./types";

// J57606–57680、57753–57796。价格为原图物品生命值，获得加成与显示称号是两个操作。
const prices:Record<string,number>={
  I0DD:15,I0DF:20,I0DE:30,I0DG:35,I0DH:40,I0DI:50,I0DK:35,I0E1:100,I0HQ:100,I0DM:500
};
const descriptions:Record<string,string>={
  I0DE:"本人的信使移速 +200，没有时创建一只",I0DG:"伤害水寨箭塔时追加 400 伤害",
  I0E1:"解除结缘与美人计的角色限制",I0DM:"变异果实上限 +50。输入 -CH1常山客 改名"
};
const colors=[
  [255,64,64],[60,120,255],[30,226,204],[171,93,237],[255,230,48],[255,149,48],[51,206,61],[239,140,189],
  [170,170,170],[112,191,236],[53,168,141],[181,126,76],[206,70,70],[105,118,255],[71,227,220],[235,235,235]
];
type Display={text:string;color:number;hero?:Actor};
const displays:Partial<Record<PlayerID,Display>>={};

/** 已兑换的加成与头顶当前显示分开记录。 */
export function titleSnapshot(h:Actor) {
  const current=displays[playerOf(h)],n=inventory(h).counters,owned:Record<string,boolean>={};
  for(const id in prices) if(n[id]===1) owned[id]=true;
  return {owned,text:current?.text ?? "",color:current?.color ?? 5};
}

function show(h:Actor,text:string,color=5) {
  const rgb=colors[color-1];
  h.SetCustomHealthLabel(text,rgb[0],rgb[1],rgb[2]);
  displays[playerOf(h)]={text,color,hero:h};
}

// 原平台按通关各记 1 点（J27398、28488、30239、31091）。本局按每幕 100 结算，
// 送水累计最多 100。按已达进度补差，死亡、掉线、转生不重算，独立于调试用 storyPoints。
export function syncTitles(h:Actor,alive:boolean) {
  const d=displays[playerOf(h)];
  if(d && d.hero!==h && alive) show(h,d.text,d.color);
  if(d && !alive) d.hero=undefined;
  const n=inventory(h).counters,p=passageProgress(),count=n.deliveries ?? 0;
  const water=count>=7?100:count>0?10+count*5:0;
  const total=water+(questStage()>=3?100:0)+(p.luDead?100:0)+(p.gates>=5?100:0)+(riverState().cao?100:0)+
    (city.stage==="saved" && GameRules.GetGameTime()>=city.finish?100:0);
  const delta=total-(n.titleEarned ?? 0);
  if(delta<=0) return "";
  n.titleEarned=total;
  n.titlePoints=(n.titlePoints ?? 0)+delta;
  return "本局剧情点 +"+delta+"，共 "+n.titlePoints+" 点 · 可到取水岸旁换称号";
}

export function titleWallet(h:Actor) {
  return "本局剧情点 "+(inventory(h).counters.titlePoints ?? 0)+" · "+(displays[playerOf(h)]?.text || "未显示称号");
}

export function titleOptions(h:Actor) {
  const n=inventory(h).counters,points=n.titlePoints ?? 0,current=displays[playerOf(h)]?.text;
  const rows:EastOption[]=[];
  if(current) rows.push({id:"title_clear",tag:"外观",label:"隐藏称号",detail:"仅隐藏头顶文字，所有加成保留"});
  for(const id of ["I0DD","I0DF","I0DE","I0DG","I0DK","I0DH","I0DI","I0E1","I0HQ","I0DM"]) {
    const cost=prices[id],name=labels[id],effect=descriptions[id] ?? titles[id];
    if(n[id]===1) {
      if(id==="I0DM") rows.push({id:"title_custom",tag:"已获",label:"自定义称号",detail:effect});
      else rows.push({id:"title_wear_"+id,tag:"已获",label:"显示"+name,detail:effect,icon:id,
        disabled:current===name?"显示中":undefined});
    } else rows.push({id:"title_buy_"+id,tag:"兑换",label:name+" · "+cost+" 点",detail:effect,icon:id,
      disabled:points<cost?"差 "+(cost-points)+" 点":undefined,
      confirm:"扣除 "+cost+" 本局剧情点，兑换"+name+"。"+effect+"。剩余 "+(points-cost)+" 点。"});
  }
  return rows;
}

export function titleAct(h:Actor,action:string) {
  const n=inventory(h).counters;
  if(action==="title_clear") {show(h,"");return "已隐藏称号，本局加成保留";}
  if(action==="title_custom" && n.I0DM===1) return "输入 -CH1常山客，数字 1 到 16 选择颜色，内容最多 24 字节";
  const id=action.slice(-4),cost=prices[id];
  if(!cost) return "称号不存在";
  if(action==="title_wear_"+id && id!=="I0DM" && n[id]===1) {
    show(h,labels[id]);
    return "已显示 "+labels[id]+"，所有已获加成保留";
  }
  if(action!=="title_buy_"+id || n[id]===1) return "称号状态已变化";
  if((n.titlePoints ?? 0)<cost) return "本局剧情点不足";
  const reason=enableTitle(h,id);
  if(reason) return reason;
  n.titlePoints-=cost;
  return "已获得 "+labels[id]+" · "+(id==="I0DM"?"输入 -CH1常山客 自定义":"加成已生效，再点一次显示");
}

// J57694–57727，颜色与文本仅用于头顶标签，不修改平台昵称，也不接受富文本标记。
export function customTitle(h:Actor,command:string) {
  if(inventory(h).counters.I0DM!==1) return "请先到称号使者处兑换自定义称号";
  const arg=command.trim().slice(3),digits=arg.length>1 && "0123456789".includes(arg[1])?2:1;
  const color=Number(arg.slice(0,digits)),name=arg.slice(digits).trim();
  if(!(color>=1 && color<=16) || !name) return "示例 -CH1常山客，颜色编号 1 到 16";
  if(name.length>24 || name.includes("作者")) return "内容最多 24 字节，不能使用作者名义";
  for(let i=0;i<name.length;i++) {
    const n=name.charCodeAt(i);
    if(n<32 || n===127 || "<>&|%[]#".includes(name[i])) return "称号含有不支持的字符";
  }
  show(h,"["+name+"]",color);
  return "已显示 ["+name+"]";
}
