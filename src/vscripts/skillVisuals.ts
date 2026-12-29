import type {Combat} from "./combat";
import {castSound,igniteSound,spellContact} from "./audio";
import type {Boost,P,Skill,U} from "./kits/types";

import {assets,faceShot,particle,skillArt} from "./spellFx";
import type {Asset} from "./spellFx";

// 每行顺序固定为 Q、W、E、R。第一项选命中材质，第二项选起手动作，
// 第三项只用于固定长度的直线技。无起手动作的招式等真实命中或技能自己的 fx 通知。
type Tone="fire"|"ice"|"earth"|"water"|"light"|"blood"|"dark"|"storm"|"poison"|"sound"|"wood"|"edge"|"wind";
type Shape="burst"|"attack"|"shield"|"haste"|"blink"|"dash"|"link"|"ray"|"sweep"|"ward"|"summon"|"gather"|"volley"|"fall"|"frost"|"comet";
type Cue=[tone:Tone,shape?:Shape,length?:number];
const cues:Record<string,[Cue,Cue,Cue,Cue]>={
  H000:[["poison"],["wind"],["light","haste"],["ice","volley"]],
  H007:[["ice","fall"],["fire","link"],["dark","link"],["light","gather"]],
  O004:[["earth","burst"],["blood"],["blood"],["blood","burst"]],
  H00B:[["storm","attack"],["storm","shield"],["light","burst"],["light","ward"]],
  H006:[["earth","shield"],["edge"],["light","link"],["fire","attack"]],
  H00C:[["earth","dash"],["wind"],["earth"],["edge","dash"]],
  O000:[["edge","burst"],["edge","dash"],["edge"],["edge"]],
  O001:[["light","link"],["light","haste"],["blood"],["light","link"]],
  U000:[["poison","burst"],["dark","burst"],["blood","burst"],["poison","ward"]],
  E006:[["dark","summon"],["poison","burst"],["blood","attack"],["dark"]],
  E007:[["poison","link"],["edge"],["wind"],["blood"]],
  E008:[["dark","summon"],["fire"],["edge"],["dark","summon"]],
  H00P:[["fire","attack"],["storm"],["dark"],["edge","summon"]],
  O009:[["fire","sweep",720],["wind","haste"],["blood"],["light"]],
  N00Z:[["blood","attack"],["dark"],["wind"],["storm"]],
  E009:[["storm","link"],["water","gather"],["light","shield"],["dark","blink"]],
  U007:[["dark","ray",750],["fire"],["dark"],["fire","attack"]],
  O00A:[["storm","gather"],["poison","ward"],["poison","link"],["poison"]],
  H00U:[["earth","burst"],["storm","burst"],["ice","burst"],["light","burst"]],
  N010:[["blood"],["blood","attack"],["blood","burst"],["blood","shield"]],
  U00J:[["blood"],["edge"],["poison","attack"],["blood","burst"]],
  U00I:[["fire"],["dark"],["light"],["light"]],
  E00A:[["wind","haste"],["wind","shield"],["wind"],["blood"]],
  N014:[["dark","summon"],["fire","summon"],["light"],["dark"]],
  E00C:[["wind"],["wind","haste"],["blood"],["edge"]],
  H00X:[["ice","fall"],["ice"],["ice"],["ice","summon"]],
  H00Y:[["earth","dash"],["light"],["earth"],["edge"]],
  N015:[["poison"],["poison","attack"],["blood"],["poison","shield"]],
  U006:[["earth"],["blood","attack"],["blood"],["blood"]],
  E00D:[["edge","shield"],["storm"],["sound","summon"],["sound","burst"]],
  E00G:[["light","link"],["light","shield"],["dark","burst"],["poison"]],
  O00C:[["water","burst"],["water"],["dark"],["water","burst"]],
  N016:[["light"],["light"],["light"],["storm"]],
  N011:[["fire"],["edge","gather"],["fire"],["fire"]],
  N017:[["wind"],["light"],["wood"],["light"]],
  N01B:[["earth"],["edge"],["blood"],["fire","attack"]],
  E00H:[["wind","haste"],["edge"],["edge"],["blood","link"]],
  U00L:[["blood","dash"],["edge"],["blood"],["blood","attack"]],
  H013:[["storm","link"],["earth"],["edge"],["blood"]],
  H015:[["poison","summon"],["light","ray"],["light"],["blood","attack"]],
  O00E:[["blood"],["edge","summon"],["earth"],["fire","ray",720]],
  E00Z:[["earth","blink"],["edge","attack"],["light"],["edge","haste"]],
  O00F:[["wood","link"],["blood"],["blood"],["fire","gather"]],
  N01C:[["earth"],["blood"],["edge"],["fire"]],
  E00O:[["storm","gather"],["storm"],["storm","link"],["storm","blink"]],
  N01D:[["poison","link"],["fire","gather"],["poison","summon"],["poison","ward"]],
  O00H:[["earth","dash"],["edge"],["earth"],["light","shield"]],
  O00G:[["light","burst"],["dark","burst"],["dark"],["blood"]],
  E00N:[["ice","burst"],["ice"],["sound","burst"],["blood"]],
  H016:[["storm","link"],["blood"],["earth"],["blood"]],
  E00X:[["light","gather"],["light","ray",940],["light","blink"],["dark","gather"]],
  H01G:[["wind"],["wind","blink"],["light","shield"],["blood","link"]],
  N01O:[["earth","dash"],["blood"],["earth"],["earth","attack"]],
  E010:[["edge","dash"],["earth"],["light"],["fire","attack"]],
  H01H:[["edge","dash"],["edge","ray",970],["wind","haste"],["light","attack"]],
  N01P:[["dark","ray",940],["dark"],["edge","blink"],["dark","attack"]],
  E015:[["poison","burst"],["edge"],["earth"],["blood","attack"]],
  H01K:[["storm","link"],["storm","shield"],["storm","burst"],["dark","attack"]],
  O00K:[["dark","gather"],["wind","blink"],["dark"],["dark","summon"]],
  H01N:[["light","haste"],["wind","blink"],["wind"],["light","ray"]],
  N01V:[["edge","dash"],["ice","blink"],["blood"],["blood"]],
  H01T:[["storm","dash"],["earth","haste"],["edge"],["fire"]],
  N01X:[["water","link"],["edge","dash"],["edge"],["storm"]],
  O00M:[["wind","burst"],["light"],["wind"],["dark"]],
  H01J:[["edge","dash"],["dark"],["wood"],["earth","summon"]],
  H01M:[["dark","burst"],["storm","blink"],["edge"],["light","attack"]],
  O00L:[["blood"],["blood","attack"],["storm"],["fire","haste"]],
  E01K:[["light","ray"],["dark","summon"],["dark","haste"],["dark","shield"]],
  H01Q:[["water","burst"],["ice","frost"],["ice","shield"],["ice","summon"]],
  E01L:[["blood"],["edge","haste"],["blood"],["edge","attack"]],
  E01M:[["dark","dash"],["dark","blink"],["dark","haste"],["light","attack"]],
  O00I:[["light"],["edge"],["earth"],["light","shield"]],
  N01I:[["edge","ray",950],["storm"],["blood"],["fire","shield"]],
  H014:[["fire","ray",900],["fire","burst"],["dark","link"],["fire","attack"]],
  N01J:[["storm","burst"],["storm"],["edge","dash"],["dark","attack"]],
  N01K:[["fire","burst"],["fire","ray",650],["fire","dash"],["fire"]],
  O00J:[["dark","ray",850],["light","burst"],["edge"],["dark","attack"]],
  N01L:[["edge","dash"],["edge","shield"],["edge","link"],["edge","dash"]],
  E00Y:[["dark","burst"],["dark"],["light"],["dark","ray",900]],
  N01M:[["sound","burst"],["sound","ray",700],["light","link"],["light","burst"]],
  N01S:[["light","link"],["dark","link"],["ice"],["ice"]],
  E00M:[["edge"],["edge"],["light"],["blood","attack"]],
  H01E:[["wood","burst"],["earth","comet"],["earth","blink"],["fire","attack"]],
};

const ground:Record<Tone,Asset>={
  fire:"flame",ice:"nova",earth:"quake",water:"water",light:"holy",blood:"blood",dark:"shadow",
  storm:"bolt",poison:"venom",sound:"wave",wood:"grove",edge:"spin",wind:"wind"
};
const impact:Record<Tone,Asset>={
  fire:"burn",ice:"chill",earth:"hammer",water:"splash",light:"flash",blood:"crit",dark:"spirit",
  storm:"spark",poison:"bite",sound:"spark",wood:"bite",edge:"cut",wind:"pierce"
};
type Frame=Combat & {cue?:Cue;visualName?:string;opened?:boolean;previous?:P;pulseAt?:number;batch?:number;slash?:number};
const lookup:Record<string,Cue>={};
for(const hero in cues) for(let i=0;i<4;i++) {
  lookup["wtd_"+hero.toLowerCase()+"_"+"qwer"[i]]=cues[hero][i];
}

// 只有英雄技能的主动和事件入口登记。物品的持续效果即使借用英雄技能句柄也不触发。
export function bindVisual(c:Frame):void {
  const name=c.a.GetAbilityName();
  c.cue=lookup[name];
  c.visualName=name;
}

type Event="hit"|"heal"|"block"|"shield";
const interval={hit:.14,heal:.75,block:.3,shield:.12,pulse:.17,status:.55};
const deadlines=new WeakMap<U,Partial<Record<keyof typeof interval,number>>>();
// 使用实际触发时间，持续技能的 c.now 固定在施法帧。多目标同一帧只点亮首个命中点。
function admit(c:Frame,event:keyof typeof interval):boolean {
  let times=deadlines.get(c.h);
  if(!times) {times={};deadlines.set(c.h,times);}
  const now=GameRules.GetGameTime();
  if((times[event] ?? -1000)>now) return false;
  times[event]=now+interval[event];
  return true;
}

function above(p:P,height=75):P {return Vector(p.x,p.y,p.z+height);}
function attach(id:ParticleID,cp:number,u:U,point="attach_hitloc") {
  ParticleManager.SetParticleControlEnt(id,cp,u,ParticleAttachment.POINT_FOLLOW,point,u.GetAbsOrigin(),true);
}
function close(id:ParticleID) {
  ParticleManager.DestroyParticle(id,false);
  ParticleManager.ReleaseParticleIndex(id);
}
// 实机轮测只统计实际创建的粒子。飘到队友或敌人身上的效果仍属于本次施法者。
function create(c:Frame,name:Asset,follow?:U,override?:string) {
  const id=ParticleManager.CreateParticle(override ?? particle(assets[name]),follow?ParticleAttachment.ABSORIGIN_FOLLOW:ParticleAttachment.WORLDORIGIN,follow ?? c.h);
  const trace=c.h.wtdProcs;
  if(trace && id!==undefined) trace.particles=(trace.particles ?? 0)+1;
  return id;
}
function flash(c:Frame,u:U,name:Asset,override?:string) {
  const id=create(c,name,u,override);
  attach(id,0,u);
  if(name==="crit") {attach(id,1,u);attach(id,3,u);}
  if(name==="flash") {attach(id,1,u);ParticleManager.SetParticleControl(id,3,Vector(100,0,0));}
  if(name==="guard") attach(id,2,u,"attach_head");
  ParticleManager.ReleaseParticleIndex(id);
}
function burst(c:Frame,p:P,radius:number,name:Asset,override?:string) {
  const at=GetGroundPosition(p,c.h);
  const size=Math.max(55,Math.min(560,radius));
  const area=name==="marker"?undefined:override ?? skillArt(c.visualName)?.area;
  const id=create(c,name,undefined,area);
  if(name==="bolt" && !area) {
    ParticleManager.SetParticleControl(id,0,above(at,780));
    ParticleManager.SetParticleControl(id,1,at);
    ParticleManager.SetParticleControl(id,2,at);
  } else {
    ParticleManager.SetParticleControl(id,0,at);
    if(name==="quake" || name==="marker") ParticleManager.SetParticleControl(id,1,Vector(size,0,0));
    else if(name==="nova") {
      ParticleManager.SetParticleControl(id,1,Vector(size,1,1));
      ParticleManager.SetParticleControl(id,2,at);
    } else if(name==="flame" || name==="holy" || name==="blood" || name==="shadow" || name==="water" || name==="grove") {
      ParticleManager.SetParticleControl(id,1,Vector(size,1,1));
    }
  }
  if(name==="marker") {
    // 持续型地面预警由游戏模式负责回收，死亡不会取消清理。
    GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_marker"),()=>{close(id);return undefined;},.36);
  } else ParticleManager.ReleaseParticleIndex(id);
}

// 位移和斩击用世界坐标保留残影。跟随型连线只在目标仍有效时绑定双方骨骼。
function ray(c:Frame,name:Asset,from:P,to:P,target?:U) {
  if(c.dist(from,to)<18) return;
  const art=skillArt(c.visualName);
  if(art?.missile && name!=="blade" && c.cue?.[1]!=="dash") {
    launch(c,from,to,art.missile);
    return;
  }
  const id=create(c,name,undefined,art?.ray);
  if(name==="blade") {
    ParticleManager.SetParticleControl(id,0,above(from,60));
    ParticleManager.SetParticleControl(id,1,above(to,60));
  } else {
    attach(id,0,c.h,name==="blessing"?"attach_hitloc":"attach_attack1");
    if(target && c.alive(target)) attach(id,1,target);
    else ParticleManager.SetParticleControl(id,1,above(to));
  }
  ParticleManager.ReleaseParticleIndex(id);
}

// 短弹道仅移动粒子的 CP0，不创建可碰撞的投射物，也不额外结算伤害。
// 三箭共享一个计时器。用绝对游戏时间插值，帧率下降时不会积累位移误差。
function flight(c:Frame,name:Asset,start:P,ends:P[],duration:number,arc:number,override?:string) {
  const actor=c.h,life=actor.wtdLife,startTime=GameRules.GetGameTime();
  const art=skillArt(c.visualName);
  const shots=ends.map((end,i)=>{
    const path=override ?? (ends.length===3 && i!==1 ? (i===0?art?.left:art?.right) : art?.missile);
    const id=create(c,name,undefined,path);
    ParticleManager.SetParticleControl(id,0,start);
    faceShot(id,end.x-start.x,end.y-start.y,end.z-start.z+4*arc);
    return {id,end};
  });
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_flight"),()=>{
    const t=Math.min(1,(GameRules.GetGameTime()-startTime)/duration);
    const cancel=!c.alive(actor) || actor.wtdLife!==life || !IsValidEntity(c.a);
    for(const {id,end} of shots) {
      if(!cancel) {
        const x=end.x-start.x,y=end.y-start.y,z=end.z-start.z;
        const p=Vector(start.x+x*t,start.y+y*t,start.z+z*t+4*arc*t*(1-t));
        const vz=z+4*arc*(1-2*t),length=Math.max(1,Math.sqrt(x*x+y*y+vz*vz));
        faceShot(id,x,y,vz);
        if(typeof ParticleManager.SetParticleControlTransformForward==="function")
          ParticleManager.SetParticleControlTransformForward(id,0,p,Vector(x/length,y/length,vz/length));
        else ParticleManager.SetParticleControl(id,0,p);
      }
      if(cancel || t===1) close(id);
    }
    return cancel || t===1?undefined:.033;
  },0);
}

function launch(c:Frame,from:P,to:P,path:string) {
  const distance=c.dist(from,to);
  if(distance>=18) flight(c,"orb",above(from),[above(to)],Math.min(.45,Math.max(.1,distance/2250)),0,path);
}

// 分身生成后读取实际落点，避免将所有镜像弹道堆在施法者脚下。
export function summonVisual(c:Frame,unit:U) {
  if(c.cue?.[1]!=="summon") return;
  const art=skillArt(c.visualName);
  if(!art?.missile || !c.alive(unit)) return;
  const p=c.pos(unit);
  if(c.dist(c.o,p)>=18) launch(c,c.o,p,art.missile);
  if(art.hit!==undefined) c.later(.1,()=>{if(c.alive(unit)) flash(c,unit,"flash",art.hit);});
}

function falling(c:Frame,fire:boolean,duration:number,angle:number) {
  const p=GetGroundPosition(c.p,c.h);
  const start=c.toward(p,c.o,fire?265:125,angle);
  flight(c,fire?"ember":"shard",above(start,fire?620:435),[above(p,15)],duration,20);
}

export function castVisual(c:Frame,skill:Skill):void {
  bindVisual(c);
  if(!c.cue || !c.alive(c.h)) return;
  const [tone,shape,length]=c.cue,name=c.visualName;
  const art=skillArt(name);
  if(!shape) {
    castSound(c);
    if(art?.cast && name!=="wtd_h000_q") flash(c,c.h,"flash",art.cast);
    return;
  }
  const r=skill.radius ?? 180;
  // 二段释放保留第一段的施法位置。没有通过手动消耗条件时不预演成功。
  if(name==="wtd_h007_r" && ((c.s.lightEnd ?? 0)!==0 || c.h.GetMana()<120)) return;
  if(name==="wtd_h006_r" && ((c.s.nextAbsolute ?? -1000)>c.now || c.h.GetMana()<80)) return;
  if(name==="wtd_u006_w" && c.s.blood===1) return;
  if(name==="wtd_o00f_r" && (c.s.chantUntil ?? -1000)>-1000) return;
  if(name==="wtd_e00z_q" && (c.s.returnAt ?? -1000)>-1000) return;
  if(name==="wtd_e007_q" && (c.s.dartEnd ?? -1000)>c.now) {
    if((c.s.dart ?? -1000)>c.now && c.s.dartId===c.t.entindex()) ray(c,"blade",c.o,c.p);
    return;
  }
  c.opened=true;
  castSound(c);
  if(art?.cast && shape!=="attack" && shape!=="shield" && shape!=="haste" && shape!=="volley") {
    flash(c,c.h,"flash",art.cast);
  }
  switch(shape) {
    case "burst":
      if(art?.missile) {
        if(name==="wtd_h01q_q") {
          for(const deg of [0,90,180,270]) launch(c,c.toward(c.p,c.p,r,deg),c.p,art.missile);
        } else launch(c,c.o,c.p,art.missile);
      }
      burst(c,c.p,r,ground[tone]);
      break;
    case "attack":flash(c,c.h,"rage",art?.cast);break;
    case "shield":flash(c,c.h,"guard",art?.cast);break;
    case "haste":flash(c,c.h,"wind",art?.cast);break;
    case "ward":burst(c,c.p,110,"totem");break;
    case "summon":burst(c,c.p,155,"summon");break;
    case "blink":
      burst(c,c.o,100,"departure");
      // Combat.move 会沿路径回退到可通行格，下一帧读取实际落点。
      c.later(0,()=>burst(c,c.pos(c.h),120,"arrival"));
      break;
    case "dash":
      c.previous=c.o;
      if(name==="wtd_o000_w" || name==="wtd_n01l_r") break;
      if(art?.missile) launch(c,c.o,c.p,art.missile);
      else ray(c,"blade",c.o,c.p);
      if(name!=="wtd_n01l_q") c.previous=c.p;
      break;
    case "link":
      if(c.t===c.h) flash(c,c.h,"flash");
      else ray(c,c.t.GetTeamNumber()===c.h.GetTeamNumber()?"blessing":
        tone==="storm"?"lightning":tone==="poison" || tone==="wood"?"toxin":"chain",c.o,c.p,c.t);
      break;
    case "ray": {
      const end=length?c.toward(c.o,c.p,length):c.p;
      if(art?.missile) launch(c,c.o,end,art.missile);
      else ray(c,tone==="edge"?"blade":tone==="dark"?"toxin":tone==="sound"?"chain":"beam",c.o,end);
      break;
    }
    case "sweep":
      for(const angle of [-30,30]) ray(c,"beam",c.o,c.toward(c.o,c.p,length ?? 720,angle));
      burst(c,c.toward(c.o,c.p,440),225,"flame");
      break;
    case "gather":
      if(skill.mode==="point") burst(c,c.p,r,"marker");
      else flash(c,c.h,impact[tone]);
      break;
    case "volley":
      flash(c,c.h,"wind",art?.cast);
      c.later(.6,()=>{
        if(c.h.IsStunned() || c.h.IsSilenced()) return;
        const origin=c.pos(c.h);
        flight(c,"arrow",above(origin),[-15,0,15].map(deg=>above(c.toward(origin,c.p,1000,deg))),.5,22);
      });
      break;
    case "frost":
      if(art?.recast && (c.s.linkUntil ?? 0)>c.now) {
        launch(c,c.o,Vector(c.s.iceX,c.s.iceY,c.s.iceZ),art.recast);
      } else flight(c,"orb",above(c.o),[above(c.toward(c.o,c.p,1200))],.78,25);
      break;
    case "fall":
      if(name==="wtd_h007_q") {
        falling(c,false,.3,0);
        c.later(.4,()=>falling(c,false,.3,115));
        c.later(.8,()=>falling(c,false,.3,235));
      } else falling(c,false,.45,0);
      break;
    case "comet":
      falling(c,true,.5,-30);
      c.later(1.95,()=>falling(c,true,.55,45));
      break;
  }
}

// 瞬发、延迟落点各自按本次施法限频。被动由多次攻击创建，仍共享角色预算。
function allowPulse(c:Frame,now:number,radius:number,kind:string):boolean {
  const name=c.visualName;
  // 收刀、引爆和提前释放可能与上一击落在同一帧。
  if((name==="wtd_n01l_r" && radius>=350) || (name==="wtd_h007_r" && radius>=650) ||
     (name==="wtd_o00f_r" && radius>=570) || (name==="wtd_h01e_q" && kind==="fire")) return true;
  const limit=name==="wtd_e009_r"?2:name==="wtd_h00x_w" || name==="wtd_h00p_r" || name==="wtd_o00f_e"?3:1;
  if(!c.opened && limit===1 && name!=="wtd_n01l_w") return admit(c,"pulse");
  const gap=name==="wtd_h007_r"?.48:name==="wtd_h01e_q"?.9:
    name==="wtd_h01q_w" || name==="wtd_h00p_q" || name==="wtd_n01l_r" || name==="wtd_n01l_w"?.1:.17;
  if(c.pulseAt===undefined || now-c.pulseAt>=gap) {
    c.pulseAt=now;
    c.batch=1;
    return true;
  }
  if(now===c.pulseAt && (c.batch ?? 1)<limit) {
    c.batch=(c.batch ?? 1)+1;
    return true;
  }
  return false;
}

/** 拦截技能主动发出的阶段通知。未登记的物品与地图效果沿用 Combat.fx。 */
export function pulseVisual(c:Frame,p:P,radius:number,kind:string):boolean {
  if(!c.cue) return false;
  const name=c.visualName;
  if(name==="wtd_h006_q" && kind==="earth") spellContact(c,c.h,p);
  if(name==="wtd_h01e_q" && kind==="fire") igniteSound(c,p);
  if(name==="wtd_h000_r" || name==="wtd_o009_q" || name==="wtd_h01h_w" && c.opened) return true;
  const [tone,shape]=c.cue;
  const now=GameRules.GetGameTime(),elapsed=now-c.now;
  // 回响和冷却重置会紧跟起手动作，同帧也要给施法者独立反馈。
  if ((name?.startsWith("wtd_h007_") && kind==="storm") ||
      (name?.startsWith("wtd_h00u_") && kind==="heal") ||
      (name?.startsWith("wtd_e009_") && kind==="light" && radius===175)) {
    if (c.alive(c.h) && admit(c,"status")) flash(c,c.h,"flash");
    return true;
  }
  // 起手已覆盖的同帧通知才去重。突进、闪现、射线仍需展示落点范围。
  if(c.opened && elapsed===0 && shape!=="dash" && shape!=="blink" && shape!=="ray" && c.dist(p,c.p)<80) return true;
  if(!IsValidEntity(c.h) || !allowPulse(c,now,radius,kind)) return true;
  const art=skillArt(name);
  if(name==="wtd_h007_r" && radius>=650 && art?.missile) {
    for(const angle of [0,90,180,270]) launch(c,p,c.toward(p,p,radius,angle),art.missile);
  }
  if(name==="wtd_h01e_q" && kind==="earth" && art?.tree1) {
    burst(c,p,radius,"grove",elapsed<1.5?art.tree1:art.tree2);
    return true;
  }
  if(name==="wtd_e00x_q" && art?.missile && elapsed>.2) launch(c,c.pos(c.h),p,art.missile);
  if(name==="wtd_n00z_w" && art?.missile) launch(c,p,c.pos(c.t),art.missile);
  if(name==="wtd_n00z_r" && art?.missile) launch(c,c.pos(c.h),p,art.missile);
  if((name==="wtd_h007_r" && radius<650) || (name==="wtd_o00f_r" && radius<570)) {
    if(elapsed>.4) flash(c,c.h,impact[tone]);
    return true;
  }
  if(name==="wtd_h000_q") {
    const art=skillArt(c.s.fire===1?name+"_fire":name);
    burst(c,p,radius,kind==="fire"?"burn":kind==="ice"?"chill":"bite",radius===160?art?.cast:art?.hit);
  }
  else if(name==="wtd_n01l_r" && radius<170 && skillArt(name)?.slash0) {
    c.slash=((c.slash ?? -1)+1)%4;
    burst(c,p,radius,"cut",skillArt(name)?.["slash"+c.slash]);
  }
  else if(name==="wtd_h00p_w" && radius===400) {
    // 奔雷剑按一次触发限频，五束雷共用本次命中的施法中心。
    for(let i=0;i<5;i++) ray(c,"lightning",p,c.toward(p,p,400,i*72));
  }
  else if(name==="wtd_h00p_w") flash(c,c.h,"spark");
  else if(name==="wtd_o004_w" || name==="wtd_h006_w" || name==="wtd_e006_r" || name==="wtd_o00c_e" ||
          name==="wtd_n01c_r" || name==="wtd_n01v_r" || name==="wtd_o00i_q") {
    burst(c,p,radius,kind==="heal"?"holy":kind==="storm"?"wind":ground[kind as Tone] ?? ground[tone]);
  }
  else if(name==="wtd_h01e_w") burst(c,p,radius,"meteor");
  else if(name==="wtd_e00x_r") ray(c,"beam",c.o,c.toward(c.o,c.p,1100));
  else if(name==="wtd_e009_w") ray(c,"chain",c.o,c.toward(c.o,c.p,800));
  else if(name==="wtd_h01h_w" && !c.opened) ray(c,"blade",c.o,c.toward(c.o,c.p,970));
  else if(name==="wtd_h01e_q" && kind==="fire") {
    const fire=skillArt(name+"_fire");
    if(fire?.missile) launch(c,c.pos(c.h),p,fire.missile);
    burst(c,p,radius,"flame",fire?.hit);
  }
  else if(kind==="heal") burst(c,p,radius,"holy");
  else if(shape==="dash" && radius<170) {
    const start=c.previous ?? c.o;
    if(c.dist(start,p)<18) burst(c,p,radius,impact[tone]);
    else ray(c,"blade",start,p);
    c.previous=p;
  } else if(tone==="storm" && radius<180) ray(c,"lightning",c.pos(c.h),p);
  else burst(c,p,radius,radius<160?impact[tone]:ground[tone]);
  return true;
}

/** 调用方只在实际造成正伤害、治疗、格挡或成功授盾后通知。 */
export function contactVisual(c:Frame,u:U,kind:Event):void {
  if(!c.cue || !IsValidEntity(u) || u.IsNull()) return;
  spellContact(c,u);
  if(kind==="heal" && u===c.h && c.t===c.h && !c.opened) return;
  if(!admit(c,kind)) return;
  const tone=c.cue[0];
  const fire=c.visualName==="wtd_h000_q" && c.s.fire===1;
  const hit=skillArt(fire?"wtd_h000_q_fire":c.visualName)?.hit;
  if(kind==="block") flash(c,u,"reflect");
  else if(kind==="shield") flash(c,u,"barrier");
  else if(kind==="heal") flash(c,u,tone==="blood"?"biteHeal":"heal",hit);
  else {
    const name=c.visualName;
    if(name==="wtd_e008_w" || name==="wtd_e00h_w") {
      const missile=skillArt(name)?.missile;
      if(missile) launch(c,c.pos(c.h),c.pos(u),missile);
    }
    flash(c,u,fire?"burn":impact[tone],hit);
  }
}

// 只监听有明确触发点的被动。每个施法者独立记录进入光环的英雄及满层状态，
// 不在英雄的技能计数表里写入任何特效数据。
const auraSeen=new WeakMap<U,WeakMap<U,number>>();
const thresholds=new WeakMap<U,Record<string,number>>();
function reached(c:Frame,value:number,limit:number) {
  const name=c.visualName!;
  let seen=thresholds.get(c.h);
  if(!seen) {seen={};thresholds.set(c.h,seen);}
  const previous=seen[name] ?? 0;
  seen[name]=value;
  return previous<limit && value>=limit;
}

export function statusVisual(c:Frame,u:U,stats:Boost):void {
  if(!c.cue) return;
  let effect:Asset;
  switch(c.visualName) {
    case "wtd_o00f_w":
      // 没有教徒时技能退款。仅在实际获得生命恢复时显示吸收。
      if((stats.regen ?? 0)>0 && c.alive(u)) burst(c,c.pos(u),180,"blood");
      return;
    case "wtd_n017_q": {
      // 三种守护光环同时更新时仅展示一次入场效果。
      let seen=auraSeen.get(c.h);
      if(!seen) {seen=new WeakMap<U,number>();auraSeen.set(c.h,seen);}
      const previous=seen.get(u) ?? -1000;
      seen.set(u,c.now);
      if(c.now-previous>.65 && c.alive(u)) flash(c,u,"wind");
      return;
    }
    case "wtd_e008_e":
    case "wtd_u007_e":
    case "wtd_o00e_e":
    case "wtd_n011_r":
    case "wtd_n01s_r":
      if(!stats.stun && !stats.root) return;
      effect=c.visualName==="wtd_n01s_r"?"chill":"spark";
      break;
    case "wtd_o00g_e":
    case "wtd_n01p_w":
      effect="spirit";
      break;
    case "wtd_e00c_r":
      if(stats.armor===undefined || !reached(c,-stats.armor,18)) return;
      effect="cut";
      break;
    case "wtd_u00j_q":
    case "wtd_u00j_w":
    case "wtd_n015_q":
    case "wtd_u006_r": {
      const limit=c.visualName==="wtd_u006_r"?440:c.visualName==="wtd_u00j_q"?50*(c.rebirth+1):
        c.visualName==="wtd_n015_q"?40*(c.rebirth+1):50;
      const value=c.visualName==="wtd_u00j_w"?stats.speed:stats.str;
      if(!reached(c,value ?? 0,limit)) return;
      effect="rage";
      break;
    }
    case "wtd_h01m_e":
    case "wtd_h01e_e": {
      const limit=c.visualName==="wtd_h01m_e"?80:50;
      if(!reached(c,stats.attack ?? 0,limit)) return;
      effect="rage";
      break;
    }
    default:return;
  }
  if(c.alive(u) && admit(c,"status")) flash(c,u,effect);
}
