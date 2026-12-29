import {Actor,live} from "../combat";
import {destinations} from "../items/actions";
import {inventory,notify} from "../items/state";
import {draw} from "../items/workshop";
import {playerOf} from "../playerHero";
import {drop,dropOwned} from "./loot";
import {questCancelWater} from "./quests";
import {chapter} from "./river";
import {relicHint,shopRequirement} from "./shop";
import type {EastOption} from "./types";

export {drop,dropOwned};

// 入口与传送道具共用坐标和技术条件。等级只作建议。
const routes:[string,string,string][]=[
  ["I07Z","R00C","建议 60 级 · 向西到尽头挑战地狱火，掉落两件四阶装备"],
  ["I080","R008","建议 80 级 · 西侧林道通往血浴之母，掉落两件五阶装备"],
  ["I081","R009","建议 100 级 · 沿岛东行至尽头挑战死亡骑士，掉落两件六阶装备"],
  ["I083","R00A","建议一转 50 级 · 玄武在东，青龙在西北，白虎在西，朱雀在西南"],
  ["I082","R00B","建议一转 100 级 · 北端通往魔神山巅，掉落八阶装备或魔魂符石"]
];

// 原图 J6333–6379，四兽在同一区域，无需额外传送。区域 049 的中心在燃烧岛可走区内。
type Region=[x:number,y:number,rx:number,ry:number];
export const grounds:Record<string,Region>={
  ngrk:[-8400,3872,432,320],nssp:[-8624,6320,400,304],otbr:[-7888,8576,432,128],
  nwen:[80,5376,304,256],ngh2:[160,8448,288,256],
  ninf:[-8304,5088,1104,544],nsbm:[-8320,7408,1088,528],nbld:[-1856,8592,1024,432],
  ntrd:[848,6928,176,144],nbzd:[-1584,7392,656,448],nwwd:[-2112,5664,704,608],
  hphx:[-2304,3920,608,816],nlrv:[1888,8464,992,720]
};
const camps=Object.keys(grounds).map(raw=>({
  raw,anchor:"wild_"+raw,count:["ngrk","nssp","otbr","nwen","ngh2"].includes(raw)?8:1
}));

export function wildSpawns() {return chapter()===5?camps:[];}

// J35842–35885。两次独立抽取，允许重复；符石单独判定。
const chiefs:Record<string,[number,number,string,number]>={
  ninf:[40,56,"I0DV",4],nsbm:[57,71,"I0DW",4],nbld:[72,87,"I0DX",5]
};
// J35887–36060。主掉落与材料独立判定，没掉材料时才判定对应符石。
const beasts:Record<string,[number,number,string,string]>={
  nbzd:[88,91,"I08L","I0EG"], nwwd:[92,96,"I08O","I0EI"],
  ntrd:[97,100,"I08N","I0EJ"], hphx:[101,106,"I08M","I0EH"]
};
const supplies:[string,number][]=[["I00B",1000],["I00E",500],["I00D",10],["I00C",10]];

function beside(pos:Vector,offset:number) {
  const side=GetGroundPosition(Vector(pos.x+offset,pos.y,pos.z),undefined);
  return GridNav.IsTraversable(side) && !GridNav.IsBlocked(side) && GridNav.CanFindPath(pos,side)?side:pos;
}

export function beastLoot(raw:string,pos:Vector,allied:boolean) {
  const origin=allied?pos:undefined;
  const chief=chiefs[raw];
  if(chief!==undefined) {
    const [first,last,rune,odds]=chief;
    dropOwned(draw(first,last),pos,origin);
    dropOwned(draw(first,last),beside(pos,68),origin);
    if(RandomInt(1,odds)===1) dropOwned(rune,beside(pos,-68),origin);
    return;
  }
  // J36063–71。魔神的符石与装备二选一。
  if(raw==="nlrv") {
    dropOwned(RandomInt(1,10)===1?"I0HP":draw(107,134),pos,origin);
    return;
  }
  const reward=beasts[raw];
  if(!reward) return;
  const [first,last,part,rune]=reward;
  if(RandomInt(1,3)>=2) dropOwned(draw(first,last),pos,origin);
  else {
    const [id,amount]=supplies[RandomInt(0,3)];
    drop(id,pos,amount);
  }
  if(RandomInt(1,2)===1) drop(part,beside(pos,68));
  else if(RandomInt(1,4)===1) dropOwned(rune,beside(pos,68),origin);
}

function ground(x:number,y:number) {
  const spot=GetGroundPosition(Vector(x,y,0),undefined);
  if(GridNav.IsTraversable(spot) && !GridNav.IsBlocked(spot)) return spot;
}

export function wildPoint(raw:string,serial:number) {
  const [x,y,rx,ry]=grounds[raw];
  const center=ground(x,y);
  if(!center) return;
  if(serial===0 && camps.some(row=>row.raw===raw && row.count===1)) return center;
  for(let i=0;i<12;i++) {
    const p=ground(x+RandomInt(-rx,rx),y+RandomInt(-ry,ry));
    if(p && GridNav.CanFindPath(center,p)) return p;
  }
  return center;
}

function blocked(h:Actor) {
  return !live(h) || (h as Actor & {trial?:unknown}).trial!==undefined || inventory(h).counters.sparring===1 ||
    h.IsChanneling() || h.IsStunned() || h.IsRooted() || h.HasModifier("modifier_wtd_recast");
}

function jump(h:Actor,x:number,y:number) {
  const to=ground(x,y);
  if(!to || blocked(h)) return false;
  const pid=playerOf(h),start=h.GetAbsOrigin();
  questCancelWater(pid);
  h.Stop();
  FindClearSpaceForUnit(h,to,true);
  const end=h.GetAbsOrigin();
  if(end.__sub(to).Length2D()>370 || !GridNav.CanFindPath(end,to)) {
    FindClearSpaceForUnit(h,start,true);
    return false;
  }
  PlayerResource.SetCameraTarget(pid,h);
  GameRules.GetGameModeEntity().SetContextThink("east_camera_"+pid,()=>{
    PlayerResource.SetCameraTarget(pid,undefined);
    return undefined;
  },.25);
  return true;
}

export function wildOptions(h:Actor):EastOption[] {
  const lock=chapter()<5?"先击败曹操":blocked(h)?"当前无法离开":undefined;
  return routes.map(([id,gate,route])=>{
    const detail=id==="I083"?route+"。"+(relicHint(h) ?? "可刷转职所需的四圣兽装备"):route;
    return {
      id:"wild_"+id,tag:"野外",label:destinations[id][2],detail,disabled:lock ?? shopRequirement(gate),
      confirm:detail+"。本人免费前往，输入 -hc 回荆州。"
    };
  });
}

export function wildAct(h:Actor,action:string):string {
  const option=wildOptions(h).find(o=>o.id===action);
  if(!option) return "无此野外入口";
  if(option.disabled) return option.disabled;
  const [x,y,name]=destinations[action.slice(5)];
  return jump(h,x,y)?name+" · "+option.detail+"，输入 -hc 回荆州":"当前无法抵达，请稍后再试";
}

// 区域 034、057、058、063 的单向短传。058 的原中心在外岛，入口沿用燃烧岛可达的东岸格。
export const approaches:[number,number,string,string][]=[
  [-9376,3968,"ninf","地狱火"],[-9328,6304,"nsbm","血浴之母"],
  [-7072,8544,"nbld","死亡骑士"],[144,9152,"nlrv","魔神"]
];
export function wildApproach(h:Actor) {
  const pos=h.GetAbsOrigin();
  for(const [x,y,raw,name] of approaches) {
    if(Math.abs(pos.x-x)>256 || Math.abs(pos.y-y)>256) continue;
    const from=ground(x,y);
    if(!from || pos.__sub(from).Length2D()>256 || !GridNav.CanFindPath(pos,from)) continue;
    const [tx,ty]=grounds[raw];
    if(jump(h,tx-320,ty)) notify(h,"已抵达"+name+"领地 · 输入 -hc 回荆州");
    return;
  }
}
