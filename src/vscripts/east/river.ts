import {tournamentPending} from "./arena";
import {drop} from "./loot";
import {city} from "./city";
import type {Camp} from "./camps";
import {passageProgress} from "./passage";
import {questStage} from "./quests";
import {chainFleet,closeFleetChallenge} from "./stratagems";

let crossed=false,flown=false,landed=false,opened=false,towers=0,ships=0,xiahou=false,cao=false,entered=false;
const fallen:Record<string,number>={};
export const rooms=[
  ["练功房","nban","wtd_trial_room_01"],["刷钱房","e004","wtd_trial_room_02"],
  ["木头房","efon","wtd_trial_room_04"],["种子房","e005","wtd_trial_room_03"]
];

export function chapter() {
  return cao?5:passageProgress().gates>=5?4:flown?3:crossed?2:1;
}
/** 击败曹操开放通道，实际进驻荆州后才提高经验上限并翻倍。东卷守城成功后衔接原图比武后的经验档。 */
export function experienceChapter() {
  if(city.stage==="saved" && !tournamentPending(4)) return 6;
  return cao && !entered?4:chapter();
}
export function arrived(destination:string) {
  if(destination==="wtd_c02_entry" && questStage()>=3) crossed=true;
  if(destination==="wtd_c03_entry" && passageProgress().luDead) flown=true;
  if(destination==="wtd_c04_switch" && chapter()===4) landed=true;
  if(cao && destination.startsWith("wtd_c05_")) entered=true;
}
export function riverState() {return {landed,opened,towers,ships,cao,entered};}
export function riverTrack() {
  if(cao) return "荆州 · 找水寨船夫进驻，或输入 -hc2 到主城。抵达后开始守城。";
  if(chapter()<4) return "";
  if(!landed) return "江东 · 向西北前往船坞，雇船登陆";
  if(!opened) return "江东 · 击破登陆处的军营开关";
  if(towers<27) return "江东 · 拆除九处塔阵 "+towers+"/27，展开舆图看剩余塔阵，找接应使或水寨船夫换岸";
  return ships<40?"水寨 · 击沉战舰 "+ships+"/40，可从船坞直达前线":"水寨 · 北上击败曹操，打开荆州通路";
}
export function riverSpawns() {
  const rows:{raw:string;anchor:string;count:number;sites?:Camp["sites"]}[]=[];
  // J30652、31105。舰队覆灭只检查夏侯恩是否在场，两把剑分别在各自阵亡时掉落。
  if(towers===27 && !xiahou) rows.push({raw:"H00V",anchor:"wtd_c04_xiahou",count:1});
  if(cao) {
    for(const [,raw,anchor] of rooms) rows.push({raw,anchor,count:10});
  } else if(landed && !opened) rows.push({raw:"hSwitch",anchor:"wtd_c04_switch",count:1});
  else if(opened && towers<27) {
    for(let i=1;i<=9;i++) {
      const anchor="wtd_c04_tower_0"+i;
      rows.push({raw:"hTower",anchor,count:3-(fallen[anchor] ?? 0)});
    }
  } else if(towers===27) {
    // 水寨两岸相隔至少 704。舰队一分一艘守夏侯恩西北的近岸，近战也能交战。
    const shore="wtd_c04_xiahou";
    if(!fallen[shore]) rows.push({raw:"hbsh",anchor:shore,count:1,sites:[[-1021,453]]});
    for(let i=1;i<=4;i++) {
      const anchor="wtd_c04_fleet_0"+i;
      rows.push({raw:"hbsh",anchor,count:(i===1?9:10)-(fallen[anchor] ?? 0)});
    }
    if(ships===40) rows.push({raw:"U008",anchor:"wtd_c04_admiral",count:1});
  }
  return rows;
}
export function riverKill(raw:string,position:Vector,anchor:string) {
  if(raw==="hSwitch" && landed) opened=true;
  if(raw==="hTower" || raw==="hbsh") {
    fallen[anchor]=(fallen[anchor] ?? 0)+1;
    if(raw==="hTower") towers++;
    else if(++ships===40) {closeFleetChallenge();chainFleet(!xiahou);}
  }
  if(raw==="H00V" && !xiahou || raw==="U008" && !cao) {
    if(raw==="H00V") {xiahou=true;closeFleetChallenge();} else cao=true;
    // J31104–14。先记录各自的阵亡，0.1 秒后在死亡点各掉一把剑。
    GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_river_sword"),()=>{
      drop(raw==="H00V"?"I0A1":"I0A0",position);
      return undefined;
    },.1);
  }
}
