import {Combat, live} from "../combat";
import type {GearProc} from "./gear";

/** 以实际触发器的四次治疗为上限。优先传给附近受伤的友军，每个单位只接受一次。 */
export function healingWave(c:Combat,start:CDOTA_BaseNPC,percent=50,count=4,radius=800) {
  const visited:CDOTA_BaseNPC[]=[];
  const first=c.h.GetMaxMana()*percent/100;
  let target:CDOTA_BaseNPC|undefined=start;
  while(target && live(target) && target.GetTeamNumber()===c.h.GetTeamNumber() && visited.length<count) {
    const point=target.GetAbsOrigin();
    c.heal(target,first*(10-visited.length)/10);
    c.fx(point,80,"heal");
    visited.push(target);
    if(visited.length>=count) break;
    target=FindUnitsInRadius(c.h.GetTeamNumber(),point,undefined,radius,UnitTargetTeam.FRIENDLY,
      UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.NONE,FindOrder.CLOSEST,false)
      .find(u=>live(u) && !u.IsIllusion() && !visited.includes(u) && u.GetHealth()<u.GetMaxHealth());
  }
}

/** 同一个减益刷新时长，不叠加。仅削减基础攻击，技能伤害和额外攻击不变。 */
export const weakenModifier={
  IsDebuff(){return true;},
  IsPurgable(){return true;},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE];},
  GetModifierBaseDamageOutgoing_Percentage(this:CDOTA_Modifier_Lua){return -this.GetStackCount();},
};

function power(c:Combat,p:GearProc) {
  return ((p.str ?? 0)*c.h.GetStrength()+(p.agi ?? 0)*c.h.GetAgility()+
    (p.int ?? 0)*c.h.GetIntellect(false)+(p.mana ?? 0)*c.h.GetMaxMana())/100;
}

/** 箭从持有者身后射出。每批箭共用一次位置查询，按投影计算首个碰撞点。 */
function volley(c:Combat,p:GearProc,aim:Vector) {
  const reach=1000,speed=800,step=speed*.2;
  const dir=c.toward(c.o,aim,1),dx=dir.x-c.o.x,dy=dir.y-c.o.y;
  const arrows:{side:number;front:number;end:number}[]=[];
  const waves=Math.round((p.duration ?? 3)/.2);
  c.repeat(waves+Math.ceil(2*reach/step)-1,.2,tick=>{
    if(tick<=waves) {
      for(let i=0;i<(p.rain ?? 0);i++) {
        const side=RandomFloat(-reach,reach);
        const end=Math.sqrt(Math.max(0,reach*reach-side*side));
        arrows.push({side,front:-end,end});
      }
    }
    const nearby=c.enemies(c.o,reach+40).map(unit=>{
      const loc=unit.GetAbsOrigin(),x=loc.x-c.o.x,y=loc.y-c.o.y;
      return {unit,side:y*dx-x*dy,front:x*dx+y*dy};
    });
    const damage=power(c,p),radius=p.radius ?? 200;
    let shown=0;
    for(let i=arrows.length-1;i>=0;i--) {
      const arrow=arrows[i],end=Math.min(arrow.front+step,arrow.end);
      let hit:number|undefined;
      for(const enemy of nearby) {
        const side=enemy.side-arrow.side;
        if(Math.abs(side)>40 || enemy.front<arrow.front-40 || enemy.front>end+40) continue;
        const span=Math.sqrt(1600-side*side);
        if(enemy.front+span<arrow.front || enemy.front-span>end || !live(enemy.unit)) continue;
        const front=Math.max(arrow.front,enemy.front-span);
        if(hit===undefined || front<hit) hit=front;
      }
      if(hit!==undefined) {
        const point=Vector(c.o.x+dx*hit-dy*arrow.side,c.o.y+dy*hit+dx*arrow.side,c.o.z);
        c.aoe(point,radius,damage);
        if(shown++<2) c.fx(point,radius,"blood");
      }
      arrow.front=end;
      if(hit!==undefined || end>=arrow.end) arrows.splice(i,1);
    }
  });
}

/** 返回 true 时已处理本段全部命中，调用方跳过通用伤害和治疗。 */
export function extraProc(c:Combat,p:GearProc,target?:CDOTA_BaseNPC) {
  if(p.weaken && live(target) && target.GetTeamNumber()!==c.h.GetTeamNumber() && !target.IsMagicImmune()) {
    target.AddNewModifier(c.h,c.a,"modifier_wtd_weaken",{duration:p.duration ?? 3})?.SetStackCount(p.weaken);
  }
  if(p.healChain) {
    healingWave(c,c.h,p.healMana,p.healChain,p.radius);
    return true;
  }
  if(!p.rain && !p.beams && !p.startRadius) return false;
  const aim=live(target)?target.GetAbsOrigin():c.o;
  if(p.rain) {
    volley(c,p,aim);
  } else if(p.beams) {
    const seen:CDOTA_BaseNPC[]=[];
    const damage=power(c,p),radius=p.radius ?? 150;
    for(let i=0;i<p.beams;i++) {
      const center=c.toward(c.o,aim,100+i*220);
      c.fx(center,radius,"light");
      for(const unit of c.enemies(center,radius)) {
        if(seen.includes(unit)) continue;
        seen.push(unit);
        c.hit(unit,damage);
      }
    }
  } else if(p.startRadius && p.line && p.radius) {
    const end=c.toward(c.o,aim,p.line),damage=power(c,p);
    for(const unit of c.line(c.o,end,p.radius)) {
      const loc=unit.GetAbsOrigin(),x=loc.x-c.o.x,y=loc.y-c.o.y;
      const fraction=Math.min(1,Math.max(0,(x*(end.x-c.o.x)+y*(end.y-c.o.y))/(p.line*p.line)));
      if(c.dist(loc,c.toward(c.o,aim,fraction*p.line))<=p.startRadius+(p.radius-p.startRadius)*fraction)
        c.hit(unit,damage);
    }
  }
  return true;
}
