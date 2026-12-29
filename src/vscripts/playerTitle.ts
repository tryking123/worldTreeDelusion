import type {Actor} from "./combat";
import {inventory} from "./items/state";
import {playerOf} from "./playerHero";

// 固定称号按原图物编文字色。自定义沿用本项目 -CH 的 16 个色号。
const fixed:Record<string,string>={
  I0DD:"#0080ff",I0DF:"#0080ff",I0DE:"#ffff00",I0DG:"#ffff00",I0DK:"#ffff00",
  I0DH:"#00ff00",I0DI:"#ff00ff",I0E1:"#8000ff",I0HQ:"#ff8040"
};
const palette=["#ff4040","#3c78ff","#1ee2cc","#ab5ded","#ffe630","#ff9530","#33ce3d","#ef8cbd",
  "#aaaaaa","#70bfec","#35a88d","#b57e4c","#ce4646","#6976ff","#47e3dc","#ebebeb"];
type Worn={text:string;color:number;item?:string};
type Badge={vip:number;text:string;rgb:string;split:number};
const worn:Partial<Record<PlayerID,Worn>>={};

declare global {
  interface CustomNetTableDeclarations {wtd_titles:Record<string,Badge>}
}
export function wornTitle(h:Actor) {return worn[playerOf(h)];}

// 只发布外观。由客户端跟随该玩家的当前主英雄，死亡、转生和重连不改变称号归属。
export function publishTitle(h:Actor) {
  const pid=playerOf(h);
  if(pid<0 || PlayerResource.GetSelectedHeroEntity(pid)!==h) return;
  const title=worn[pid],n=inventory(h).counters;
  const rgb=title?.item?fixed[title.item]:palette[(title?.color ?? 5)-1];
  CustomNetTables.SetTableValue("wtd_titles",String(pid),{
    vip:n.pack===1 && n.hideVip!==1?1:0,text:title?.text ?? "",rgb:rgb ?? "#ffe630",
    split:title?.item==="I0HQ"?1:0
  });
}

export function wearTitle(h:Actor,text:string,color=5,item?:string) {
  const pid=playerOf(h);
  if(pid<0 || PlayerResource.GetSelectedHeroEntity(pid)!==h) return;
  if(text==="") delete worn[pid];
  else worn[pid]={text,color,item};
  publishTitle(h);
}
