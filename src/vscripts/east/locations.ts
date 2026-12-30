import {cast,eastUnit,foes} from "./cast";
import {shoals} from "./camps";
import {live} from "../combat";
import {hunts} from "../items/contracts";
import type {EastPin} from "./types";

const origins:Record<string,Vector>={},missing:Record<string,boolean>={};
const actors:Record<string,CDOTA_BaseNPC>={};
export const pins:(EastPin & {id:string})[]=[];
export function findActor(id:string) {return live(actors[id])?actors[id]:undefined;}

export function point(anchor:string,dx=0,dy=0):Vector|undefined {
  if(missing[anchor]) return;
  const shore=shoals[anchor];
  if(shore && !origins[anchor]) origins[anchor]=GetGroundPosition(Vector(shore[0],shore[1],0),undefined);
  if(!origins[anchor]) {
    const ent=Entities.FindByName(undefined,anchor);
    if(!ent) {missing[anchor]=true;print("[WTD-EAST] missing",anchor);return;}
    origins[anchor]=ent.GetAbsOrigin();
  }
  const base=origins[anchor];
  for(let i=0;i<=32;i++) {
    const r=Math.ceil(i/8)*64;
    const p=GetGroundPosition(Vector(base.x+dx+Math.cos(i*Math.PI/4)*r,base.y+dy+Math.sin(i*Math.PI/4)*r,base.z),undefined);
    if(GridNav.IsTraversable(p) && !GridNav.IsBlocked(p) && (i===0 && dx===0 && dy===0 || GridNav.CanFindPath(base,p))) return p;
  }
}

export function precacheEast(context:CScriptPrecacheContext) {
  if(GetMapName()!=="wtd_east") {
    // 其他地图也可转职，工具局还能用测试品生成委托目标。
    PrecacheUnitByNameSync(eastUnit("li"),context);
    if(IsInToolsMode() || GameRules.IsCheatMode()) {
      for(const id in hunts) for(const [raw] of hunts[id].units) PrecacheUnitByNameSync(eastUnit(raw,true),context);
    }
    return;
  }
  PrecacheUnitByNameSync("npc_wtd_alchemy_rock",context);
  for(const c of cast) PrecacheUnitByNameSync(eastUnit(c.id),context);
  for(const raw in foes) PrecacheUnitByNameSync(eastUnit(raw,true),context);
}

export function spawnActors() {
  let count=0;
  for(const c of cast) {
    const p=point(c.anchor,c.dx,c.dy);
    if(!p) {print("[WTD-EAST] blocked",c.id,c.anchor);continue;}
    const u=CreateUnitByName(eastUnit(c.id),p,false,undefined,undefined,DotaTeam.GOODGUYS);
    if(!live(u)) {print("[WTD-EAST] failed",c.id);continue;}
    const angle=(c.yaw ?? 270)*Math.PI/180;
    u.SetForwardVector(Vector(Math.cos(angle),Math.sin(angle),0));
    u.SetNeverMoveToClearSpace(c.id!=="horse");
    u.AddNewModifier(u,undefined,"modifier_wtd_npc",{});
    // 原图模型的队色和物编染色已烘入材质，对话头像也取自同一模型。
    const model=u.GetModelName();
    if(model.startsWith("models/wtd_war3/units/")) {
      c.portrait="wtd_war3/units/"+model.split("/")[3];
    } else if(c.id==="county") u.SetRenderColor(160,215,255);
    else if(c.id==="imperial") u.SetRenderColor(255,160,65);
    else if(c.id==="horse") u.SetRenderColor(245,86,56);
    if(c.pin) pins.push({id:c.id,name:c.name,kind:c.pin,x:Math.round(p.x),y:Math.round(p.y)});
    actors[c.id]=u;
    count++;
  }
  print("[WTD-EAST] actors",count,cast.length,"pins",pins.length);
}
