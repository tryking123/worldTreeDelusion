import {findActor,pins,point} from "./locations";
import {brokenRocks,remainingRocks} from "./alchemy";
import {passageHidden,passageProgress} from "./passage";
import {questChallenge,questStage} from "./quests";
import {chapter,riverHidden,riverOfficerDeaths,riverSpawns,riverState,towerShore} from "./river";
import {approaches,grounds} from "./wild";
import {nianCamp} from "./wildBoss";
import {zhaoFighting} from "./zhaoChallenge";
import type {EastPin} from "./types";

let version="",entries:EastPin[]=[];

// 全队共享的地图信息。只在阶段、目标或阵地变化时更新，隐藏敌人的实时位置。
export function eastAtlas() {
  const section=chapter(),stage=questStage(),r=riverState(),p=passageProgress();
  const horse=section===2 && !passageHidden("horse")?findActor("horse")?.GetAbsOrigin():undefined;
  const nian=nianCamp(),tree=questChallenge("I0D2"),challenge=zhaoFighting();
  const key=[section,stage,p.gates,p.luDead,passageHidden("horse"),r.landed,r.opened,r.towers,r.ships,riverOfficerDeaths(),
    nian?.x ?? 0,nian?.y ?? 0,horse?Math.round(horse.x/500):0,horse?Math.round(horse.y/500):0,tree,challenge,brokenRocks()].join("/");
  if(version===key) return {version,entries};
  version=key;
  entries=[];
  const add=(name:string,x:number,y:number,kind="place")=>{
    entries.push({name,kind,x:Math.round(x),y:Math.round(y)});
  };
  const mark=(name:string,anchor:string)=>{
    const p=point(anchor);
    if(p) add(name,p.x,p.y);
  };

  for(const pin of pins) {
    if(riverHidden(pin.id) || (pin.id!=="hua" && passageHidden(pin.id))) continue;
    if(pin.id==="horse" && horse) add(pin.name,horse.x,horse.y,pin.kind);
    else add(pin.id==="zhao" && challenge?"赵云心魔":pin.name,pin.x,pin.y,pin.kind);
  }
  if(stage===2) {
    mark("张梁 · 岸边","wtd_c01_tower");
    mark("张宝","wtd_c01_camp_02");
    mark("张角","wtd_c01_camp_03");
  }
  if(stage===3 && section===1) mark("虎牢关南门","wtd_c02_gate");
  if(stage===4) mark("豺狼林","wtd_c02_commission_01");
  if(stage===6) mark("白骨坡","wtd_c02_commission_02");
  if(stage===8) mark("蜥蜴领主","wtd_c02_commission_03");
  if(section===2 && !p.luDead) mark("后山亭","wtd_c02_mirror");
  if(p.luDead && section<=3) {
    const shop=findActor("apprentice3")?.GetAbsOrigin();
    if(shop) add("五关药铺",shop.x,shop.y,"shop");
  }
  if(section===3) {
    if(p.gates<5) mark("第"+(p.gates+1)+"关","wtd_c03_gate_0"+(p.gates+1));
    else mark("江东 · 华佗","wtd_c04_entry");
  }
  if(section===4 && r.landed) {
    if(!r.opened) {
      mark("军营开关","wtd_c04_lever");
      const pilot=findActor("beach")?.GetAbsOrigin();
      if(pilot) add("登陆接应使",pilot.x,pilot.y,"travel");
    }
    else {
      for(const row of riverSpawns()) {
        if(row.count<=0) continue;
        const offset=row.sites?.[0];
        const pos=point(row.anchor,offset?.[0],offset?.[1]);
        if(!pos) continue;
        if(row.raw==="hTower") {
          add(towerShore[row.anchor]+"箭塔 "+row.anchor.slice(-2),pos.x,pos.y);
        } else if(row.raw==="hbsh") add(offset?"近岸哨船":"舰队 "+row.anchor.slice(-1),pos.x,pos.y);
        else if(row.raw==="U008") add("曹操",pos.x,pos.y);
        else if(row.raw==="H00V") add("夏侯恩",pos.x,pos.y);
      }
      const west=findActor("eastBank")?.GetAbsOrigin();
      if(west) add("西岸接应使",west.x,west.y,"travel");
      const side=findActor("sideBank")?.GetAbsOrigin();
      if(side) add("侧岛接应使",side.x,side.y,"travel");
    }
  }
  if(section===5) {
    for(const [x,y,,name] of approaches) add(name+"入口",x,y,"travel");
    for(const [raw,name] of [["nbzd","青龙"],["nwwd","白虎"],["ntrd","玄武"],["hphx","朱雀"]]) {
      const [x,y]=grounds[raw];
      add(name,x,y);
    }
  }
  if(tree) mark("树王坡","wtd_c05_tree");
  for(const u of remainingRocks()) {
    const p=u.GetAbsOrigin();
    add("树上开花 · 岩石堆",p.x,p.y);
  }
  if(nian) add("年兽出没地",nian.x,nian.y);
  return {version,entries};
}
