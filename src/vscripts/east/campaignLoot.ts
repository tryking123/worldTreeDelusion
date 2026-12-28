import {addBaseStats} from "../items/fruit";
import {notify} from "../items/state";
import {draw} from "../items/workshop";
import {playerOf} from "../playerHero";
import {point} from "./locations";
import {drop,dropOwned} from "./loot";

const camp=["H00D","H00E","E000"];
const hulao=["N00J","U001","O005"];
const gates=["E002","N009","H00K","H00L","H00M","U003"];

// J5398–99、26925–27。三营首领若死在隔岸望台，九格送到岸边，符石仍按死亡点结算。
// 东卷地标取自接收区域中心 (8240,-4192)，与出生点共用可走格校验。
function campCenter(pos:Vector) {
  const scale=1.55;
  if(pos.x>=Math.round(8384*scale) && pos.x<=Math.round(8832*scale) &&
     pos.y>=Math.round(-4064*scale) && pos.y<=Math.round(-3680*scale)) return point("wtd_c01_tower") ?? pos;
  return pos;
}

// J26938–46、28578–86、29609–17 八个方向相隔 45 度，第九格在中心。
// 额外符石让开中间一格。水岸或悬崖处不把物品抛到无法步行拾取的位置。
export function lootSpot(origin:Vector,index:number) {
  if(index===9) return origin;
  const radius=index===10?110:index%2===0?55:77.77,theta=index*Math.PI/4;
  const p=GetGroundPosition(origin.__add(Vector(radius*Math.cos(theta),radius*Math.sin(theta),0)),undefined);
  return GridNav.IsTraversable(p) && !GridNav.IsBlocked(p) && GridNav.CanFindPath(origin,p)?p:origin;
}

/** 只处理已去重的野外与关卡击杀。主线固定装备另由对应任务结算。 */
export function campaignLoot(raw:string,level:number,pos:Vector,allied:boolean) {
  if(raw==="nban" || raw==="nbrg") {
    // J26995–27005 排除练功房。士兵、精英每次死亡各自判定，独立于任务是否已经交付。
    if(RandomInt(1,30)===1) drop("I00F",pos);
    return;
  }
  const group=camp.includes(raw)?"camp":gates.includes(raw)?"gates":hulao.includes(raw)?"hulao":undefined;
  if(!group) return;
  // J26931、28566、29602。每次击杀独立延迟一次，允许同帧击杀多名守将。
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_campaign_loot"),()=>{
    bossLoot(raw,level,pos,group,allied);
    return undefined;
  },.1);
}

function bossLoot(raw:string,level:number,pos:Vector,group:"camp"|"gates"|"hulao",allied:boolean) {
  // J26918–23 的人数和难度只参与存活首领的属性计算，不增加掉落格数或命中率。
  const early=group==="camp",gate=group==="gates",center=early?campCenter(pos):pos;
  for(let i=1;i<=9;i++) {
    const p=lootSpot(center,i),roll=RandomInt(1,9);
    // J26883–26977 三营没有 1200 范围归属保护，按实际出战等级给钱和经验。
    if(early) {
      if(roll<=5) drop("I00B",p,Math.floor(level/2));
      else if(roll<=8) drop("I00E",p,level);
      else drop(RandomInt(1,10)===1?"I0A5":draw(1,6),p);
      continue;
    }
    // J28554–28644、29589–29668 只对装备抽取首领死亡点附近的归属英雄。
    if(roll<=3) drop("I00B",p,gate?level:Math.floor(level/2));
    else if(roll<=5) drop("I00E",p,level);
    else if(roll<=7) drop("I00D",p,gate?2:1);
    else if(roll===8) drop("I00C",p,1);
    else {
      const prize=gate?draw(21,39):raw==="N00J"?draw(7,15):RandomInt(1,9)<=5?draw(16,20):draw(135,138);
      dropOwned(prize,p,allied?pos:undefined);
    }
  }
  let rune:string|undefined;
  if(raw==="E002") rune="I0DT";
  else if(raw==="H00L") rune="I0DU";
  else if(RandomInt(1,4)===1) {
    if(gate) rune=RandomInt(1,2)===1?"I0DU":"I0DT";
    else if(raw==="H00E") rune="I0DQ";
    else if(raw==="E000") rune="I0DR";
    else if(raw==="N00J") rune="I0DS";
    else if(raw==="U001") rune=RandomInt(1,2)===1?"I0DO":"I0DN";
  }
  if(rune) drop(rune,lootSpot(pos,10));
}

/** J32873–32902 只处理荆州攻城队伍的非幻象死亡，归属击杀方玩家当前的主英雄。 */
export function siegeGrowth(killer:CDOTA_BaseNPC) {
  let pid=playerOf(killer);
  if(pid<0) {
    const owner=killer.GetOwnerEntity();
    if(owner && IsValidEntity(owner) && owner.IsBaseNPC()) pid=playerOf(owner);
  }
  if(pid<0 || !PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS) return;
  const h=PlayerResource.GetSelectedHeroEntity(pid);
  if(!h || !IsValidEntity(h) || h.IsNull() || !h.IsRealHero() || h.IsIllusion() ||
     h.GetTeamNumber()!==DotaTeam.GOODGUYS || playerOf(h)!==pid || RandomInt(1,10)!==1) return;
  const stat=RandomInt(1,3)===1?0:RandomInt(1,2)===1?1:2;
  addBaseStats(h,stat===0?1:0,stat===1?1:0,stat===2?1:0);
  notify(h,"荆州守城 · 基础"+["力量","敏捷","智力"][stat]+" +1");
}
