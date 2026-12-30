import type {Actor} from "../combat";
import {tournament,tournamentPending} from "./arena";
import {drop} from "./loot";
import {city} from "./city";
import type {Camp} from "./camps";
import {passageProgress} from "./passage";
import {northOpen,questStage} from "./quests";
import {heroName,playScene,sceneDone,scenePending} from "./story";
import {chainFleet,closeFleetChallenge} from "./stratagems";

let hulao=false,landed=false,opened=false,towers=0,ships=0,xiahou=false,cao=false,entered=false;
let doctorUntil=0;
const fallen:Record<string,number>={};
// J4999–5025。保留原九个 Hammer 名称，其余按原图创建顺序补齐。WPM 将三条岸线分开。
export type Shore = "西岸" | "东岸" | "侧岛";
const towerAnchors:string[]=[];
export const towerShore:Record<string,Shore>={};
for(let i=1;i<=27;i++) {
  const key="wtd_c04_tower_"+(i<10?"0":"")+i;
  towerAnchors.push(key);
  towerShore[key]=i>=13 && i<=15?"侧岛":[2,5,18,19,20,21,27].includes(i)?"东岸":"西岸";
}
export function towersLeft(shore:Shore) {
  let left=0;
  for(const key of towerAnchors) if(towerShore[key]===shore && !fallen[key]) left++;
  return left;
}
export const rooms=[
  ["练功房","nban","wtd_trial_room_01"],["刷钱房","e004","wtd_trial_room_02"],
  ["木头房","efon","wtd_trial_room_04"],["种子房","e005","wtd_trial_room_03"]
];

// J30781–88、30891–96。击败曹操后还需等第二届比武结束或跳过，才会开放荆州。
function jingzhouOpen() {
  return cao && sceneDone("caoDone") && !tournamentPending(2);
}
export function chapter() {
  if(jingzhouOpen()) return 5;
  if(scenePending("jiangdong") || sceneDone("jiangdong")) return 4;
  if(scenePending("gate") || sceneDone("gate")) return 3;
  return hulao?2:1;
}
// J5403–04、27850–87。过河只移动本人。首位英雄走进南门后，全队才改用城内的复活点和经验上限。
export function enterHulao(pos:Vector) {
  if(hulao || !northOpen() || pos.x<5952 || pos.x>6592 || pos.y<3840 || pos.y>4096) return false;
  hulao=true;
  playScene("hulao",()=>{
    GameRules.SendCustomMessage("第二章 · 虎牢关危机　到城西找董卓的谋士李儒。",0,0);
  });
  return true;
}
/** 进驻荆州后提高经验上限并翻倍。东卷通关对白、最后一届比武结束后采用下一档。 */
export function experienceChapter() {
  if(city.stage==="saved" && sceneDone("epilogue") && !tournamentPending(4)) return 6;
  return cao && !entered?4:chapter();
}

export function riverHidden(id:string) {
  if(id==="doctor4") return GameRules.GetGameTime()>=doctorUntil;
  if(id==="bridge") return towers<27;
  if(id==="sideBank") return !opened;
  if(id==="donkey") return !entered;
  return false;
}

// J5413–14、5494–95。行走、位移或复活到触发区都可推进。传送成功由 arrived 处理，避免挤出窄区漏触发。
export function jiangdongReach(h:Actor) {
  if(entered || passageProgress().gates<5) return;
  const p=h.GetAbsOrigin();
  if(!sceneDone("jiangdong")) {
    if(!scenePending("jiangdong") && p.x>=-9312 && p.x<=-8768 && p.y>=-4992 && p.y<=-4448) {
      // J30355–94。只有首次进区的英雄与华佗对话，华佗在南岸停留六秒。
      doctorUntil=GameRules.GetGameTime()+6;
      playScene("jiangdong",()=>{
        GameRules.SendCustomMessage("第四章 · 决战江东　潜入军营，摧毁曹操的战舰。",0,0);
      },heroName(h));
    }
    return;
  }
  if(!landed && p.x>=832 && p.x<=2272 && p.y>=-2880 && p.y<=-2016) arrived("wtd_c04_switch");
  if((p.x>=-3104 && p.x<=-2336 && p.y>=-1856 && p.y<=-992) ||
     (p.x>=-4416 && p.x<=-4192 && p.y>=416 && p.y<=640)) arrived("wtd_c05_entry");
}
export function arrived(destination:string) {
  if(destination==="wtd_c04_switch" && !landed && sceneDone("jiangdong")) {
    landed=true;
    playScene("shield");
  }
  if((destination==="wtd_c05_entry" || destination==="wtd_c05_exit") && jingzhouOpen()) entered=true;
}
export function riverState() {return {landed,opened,towers,ships,cao:jingzhouOpen(),entered};}
// 击败夏侯恩不会改变舰数。曹操战败到比武结算之间章节也不变，舆图需单独刷新。
export function riverOfficerDeaths() {return (xiahou?1:0)+(cao?1:0);}
export function riverTrack(pos:Vector) {
  if(!hulao && questStage()===3) {
    if(!northOpen()) return "听赵云说完，前往常山北口过河";
    // 可以从城门两侧绕行。按原图保留南门触发区，引导绕行的英雄回到门口。
    if(pos.x>0 && pos.y>4096) return "还没经过虎牢关南门，展开舆图定位南门，回门口会合";
    if(pos.x>0 && pos.y>=-2752) return "沿路向北走进虎牢关南门，展开舆图可定位";
    return "常山北口过河，沿路向北走进虎牢关南门";
  }
  if(cao && !jingzhouOpen()) return scenePending("caoDone")?"江东 · 听华佗解释曹操身上的魔法":"第二届比武大会结束后进驻荆州";
  if(cao) return "荆州 · 找水寨船夫进驻，或输入 -hc2 到主城。抵达后开始守城。";
  if(passageProgress().gates===5 && chapter()===3) return "五关已破 · 前往江东船坞南侧找华佗";
  if(chapter()<4) return "";
  if(scenePending("jiangdong")) return "江东 · 听华佗带来的消息";
  if(!landed) return "江东 · 前往北面的地精船坞，雇船登陆";
  if(!opened) return "江东 · 找登陆接应使潜入西岸军营，击破防护罩开关";
  if(towers<27) return "江东 · 已拆箭塔 "+towers+"/27，西岸剩 "+towersLeft("西岸")+"、东岸剩 "+towersLeft("东岸")+"、侧岛剩 "+towersLeft("侧岛")+"。找接应使或水寨船夫换岸";
  return ships<40?"水寨 · 击沉战舰 "+ships+"/40，可从船坞直达前线":"水寨 · 北上击败曹操，打开荆州通路";
}
export function riverSpawns() {
  const rows:{raw:string;anchor:string;count:number;sites?:Camp["sites"]}[]=[];
  // J30652、31105。舰队覆灭只检查夏侯恩是否在场，两把剑分别在各自阵亡时掉落。
  if(towers===27 && !xiahou) rows.push({raw:"H00V",anchor:"wtd_c04_xiahou",count:1});
  if(cao) {
    if(jingzhouOpen()) for(const [,raw,anchor] of rooms) rows.push({raw,anchor,count:10});
  } else if(sceneDone("shield") && !opened) rows.push({raw:"hSwitch",anchor:"wtd_c04_lever",count:1});
  else if(opened && towers<27) {
    for(const anchor of towerAnchors) if(!fallen[anchor]) rows.push({raw:"hTower",anchor,count:1});
  } else if(towers===27) {
    // 舰队一分一艘守夏侯恩西北的近岸，近战也能交战。
    const shore="wtd_c04_xiahou";
    if(!fallen[shore]) rows.push({raw:"hbsh",anchor:shore,count:1,sites:[[-608,320]]});
    for(let i=1;i<=4;i++) {
      const anchor="wtd_c04_fleet_0"+i;
      rows.push({raw:"hbsh",anchor,count:(i===1?9:10)-(fallen[anchor] ?? 0)});
    }
    if(ships===40) rows.push({raw:"U008",anchor:"wtd_c04_admiral",count:1});
  }
  return rows;
}
export function riverKill(raw:string,position:Vector,anchor:string) {
  if(raw==="hSwitch" && sceneDone("shield")) opened=true;
  if(raw==="hTower" && opened && towerShore[anchor] && !fallen[anchor]) {
    fallen[anchor]=1;
    towers++;
  }
  if(raw==="hbsh") {
    fallen[anchor]=(fallen[anchor] ?? 0)+1;
    if(++ships===40) {closeFleetChallenge();chainFleet(!xiahou);}
  }
  if(raw==="H00V" && !xiahou || raw==="U008" && !cao) {
    if(raw==="H00V") {xiahou=true;closeFleetChallenge();}
    else {
      cao=true;
      playScene("caoDone",()=>tournament(2));
    }
    // J31104–14。先记录各自的阵亡，0.1 秒后在死亡点各掉一把剑。
    GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_river_sword"),()=>{
      drop(raw==="H00V"?"I0A1":"I0A0",position);
      return undefined;
    },.1);
  }
}
