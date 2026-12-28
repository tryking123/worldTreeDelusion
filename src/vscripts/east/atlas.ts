import {findActor,pins,point} from "./locations";
import {passageHidden,passageProgress} from "./passage";
import {questChallenge,questStage} from "./quests";
import {chapter,riverSpawns,riverState} from "./river";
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
  const key=[section,stage,p.gates,p.luDead,passageHidden("horse"),r.landed,r.opened,r.towers,r.ships,
    nian?.x ?? 0,nian?.y ?? 0,horse?Math.round(horse.x/500):0,horse?Math.round(horse.y/500):0,tree,challenge].join("/");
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
    if(pin.id==="horse" && passageHidden("horse") || pin.id==="lu" && p.luDead) continue;
    if(pin.id==="horse" && horse) add(pin.name,horse.x,horse.y,pin.kind);
    else add(pin.id==="zhao" && challenge?"赵云心魔":pin.name,pin.x,pin.y,pin.kind);
  }
  if(stage===2) {
    mark("张梁 · 岸边","wtd_c01_tower");
    mark("张宝","wtd_c01_camp_02");
    mark("张角","wtd_c01_camp_03");
  }
  if(section===2 && !p.luDead) mark("董卓 · 后山亭","wtd_c02_mirror");
  if(section===3 && p.gates>0) mark("第"+(p.gates+1)+"关","wtd_c03_gate_0"+(p.gates+1));
  if(section===4 && r.landed) {
    if(!r.opened) mark("军营开关","wtd_c04_switch");
    else {
      const east=point("wtd_c04_exit");
      for(const row of riverSpawns()) {
        if(row.count<=0) continue;
        const offset=row.sites?.[0];
        const pos=point(row.anchor,offset?.[0],offset?.[1]);
        if(!pos) continue;
        if(row.raw==="hTower") {
          const shore=east && GridNav.CanFindPath(east,pos)?"东岸":"西岸";
          add(shore+"塔阵 "+row.anchor.slice(-1),pos.x,pos.y);
        } else if(row.raw==="hbsh") add(offset?"近岸哨船":"舰队 "+row.anchor.slice(-1),pos.x,pos.y);
        else if(row.raw==="U008") add("曹操",pos.x,pos.y);
        else if(row.raw==="H00V") add("夏侯恩",pos.x,pos.y);
      }
      const west=findActor("eastBank")?.GetAbsOrigin();
      if(west) add("西岸接应使",west.x,west.y,"travel");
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
  if(nian) add("年兽出没地",nian.x,nian.y);
  return {version,entries};
}
