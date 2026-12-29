import {live,particle} from "../combat";
import {eastArt} from "../spellFx";
import {enemySpell} from "../audio";
import type {Effect} from "../combat";
import type {Boost} from "../kits/types";
import {monsterStats} from "./monsters";
import type {Enemy} from "./monsterUnit";

export type Unit=Enemy & {wtdStoryBoss?:Boss};
export type Boss={
  u:Unit; raw:string; defense:boolean; ready:Record<string,number>;
  busy:number; bears:Unit[]; channel?:Effect; markers:ParticleID[];
  staffMarks?:Map<Unit,{expires:number;arrived:boolean}>;
};
type Step=(this:void,i:number)=>boolean|void;
type Done=(this:void)=>void;

export function valid(s:Boss) {
  const u=s.u;
  return live(u) && u.wtdStoryBoss===s && u.GetTeamNumber()===DotaTeam.BADGUYS &&
    (s.defense || u.GetAcquisitionRange()>0);
}
export function stats(s:Boss) {
  return s.u.wtdMonsterStats ?? monsterStats(s.raw,1);
}
export function ready(s:Boss) {
  const u=s.u;
  return valid(s) && !u.IsStunned() && !u.IsSilenced() && !u.IsHexed() && !u.IsInvulnerable();
}
export function pay(s:Boss,id:string,mana:number,cd:number,target?:Unit,reset=false) {
  const now=GameRules.GetGameTime();
  if(!ready(s) || (!reset && (s.ready[id] ?? 0)>now) || s.u.GetMana()<mana) return false;
  s.ready[id]=now+cd;
  if(mana>0) s.u.SetMana(s.u.GetMana()-mana);
  enemySpell(s.u,id,target);
  return true;
}
export function hostile(s:Boss,t:Unit|undefined,physical=false):t is Unit {
  return live(t) && !t.IsInvulnerable() && !t.IsBuilding() && t.GetTeamNumber()!==s.u.GetTeamNumber() &&
    !t.HasModifier("modifier_wtd_fort") && (physical || !t.IsMagicImmune());
}
export function targets(s:Boss,p:Vector,r:number,team=UnitTargetTeam.ENEMY,flags=UnitTargetFlags.NONE):Unit[] {
  // haro 在本作是可交互的 NPC。开战后按原图建筑处理，不能被牵引、击退或当成死灵术目标。
  return FindUnitsInRadius(s.u.GetTeamNumber(),p,undefined,r,team,UnitTargetType.HEROES_AND_CREEPS,
    flags,FindOrder.CLOSEST,false).filter(v=>!v.HasModifier("modifier_wtd_fort") && !v.IsBuilding());
}
export function distance(a:Unit,b:Unit) {
  return a.GetAbsOrigin().__sub(b.GetAbsOrigin()).Length2D();
}
export function direction(u:Unit,p:Vector) {
  const d=p.__sub(u.GetAbsOrigin());
  return d.Length2D()>1?Vector(d.x,d.y,0).Normalized():u.GetForwardVector();
}
export function hit(s:Boss,t:Unit,damage:number,physical=false) {
  if(!valid(s) || damage<=0 || !live(t)) return;
  // A03O 火箭的目标表含 structure，其他范围技仍排除城池。
  const arrow=(s.raw==="nskf" || s.raw==="ncim") && t.HasModifier("modifier_wtd_fort") &&
    t.GetTeamNumber()!==s.u.GetTeamNumber() && !t.IsInvulnerable() && !t.IsMagicImmune();
  if(!arrow && !hostile(s,t,physical)) return;
  ApplyDamage({attacker:s.u,victim:t,damage,damage_type:physical?DamageTypes.PHYSICAL:DamageTypes.MAGICAL});
}
export function effect(s:Boss,t:Unit,seconds:number,values:Boost,key:string) {
  if(!live(t) || !valid(s) || (t.GetTeamNumber()!==s.u.GetTeamNumber() && t.IsMagicImmune())) return;
  const m=t.AddNewModifier(s.u,undefined,"modifier_wtd_effect",{duration:seconds}) as Effect|undefined;
  if(!m) return;
  m.key=key;
  m.values=values;
  m.SendBuffRefreshToClients();
  return m;
}
export function stun(s:Boss,t:Unit,seconds:number) {
  if(valid(s) && hostile(s,t)) t.AddNewModifier(s.u,undefined,"modifier_stunned",{duration:seconds});
}
export function sequence(s:Boss,seconds:number,count:number,step:Step) {
  let i=0;
  s.u.SetContextThink(DoUniqueString("wtd_story"),()=>{
    if(!valid(s) || step(++i)===false || i>=count) return undefined;
    return seconds;
  },seconds);
}
export function later(s:Boss,seconds:number,fn:Done) {
  sequence(s,seconds,1,fn);
}

// 预警保持到读条结束。被打断、撤场或死亡时可主动移除。
export function clearMarkers(s:Boss) {
  for(const id of s.markers) {
    ParticleManager.DestroyParticle(id,false);
    ParticleManager.ReleaseParticleIndex(id);
  }
  s.markers=[];
}
type Shape="marker"|"ice"|"thunder"|"quake"|"fire"|"dark"|"guard";
const art:Record<Shape,string>={
  marker:"leshrac/leshrac_split_earth_aoe",ice:"crystalmaiden/maiden_crystal_nova",
  thunder:"zuus/zuus_lightning_bolt",quake:"leshrac/leshrac_split_earth",
  fire:"lina/lina_spell_light_strike_array",dark:"nevermore/nevermore_shadowraze",
  guard:"omniknight/omniknight_purification",
};
export function burst(s:Boss,p:Vector,r:number,name:Shape) {
  const id=ParticleManager.CreateParticle(particle(art[name],s.u,r),ParticleAttachment.WORLDORIGIN,s.u);
  if(id===undefined) return;
  const at=GetGroundPosition(p,s.u);
  if(name==="thunder" && !eastArt(s.u)?.bolt) {
    ParticleManager.SetParticleControl(id,0,at.__add(Vector(0,0,780)));
    ParticleManager.SetParticleControl(id,1,at);
    ParticleManager.SetParticleControl(id,2,at);
  } else {
    ParticleManager.SetParticleControl(id,0,at);
    ParticleManager.SetParticleControl(id,1,name==="marker" || name==="quake"?Vector(r,0,0):Vector(r,1,1));
    if(name==="ice") ParticleManager.SetParticleControl(id,2,at);
  }
  if(name==="marker") s.markers.push(id);
  else ParticleManager.ReleaseParticleIndex(id);
}
export function arc(s:Boss,t:Unit,beam=false) {
  const path=beam?"lina/lina_spell_laguna_blade":"zuus/zuus_arc_lightning_head";
  const id=ParticleManager.CreateParticle(particle(path),ParticleAttachment.WORLDORIGIN,s.u);
  if(id===undefined) return;
  ParticleManager.SetParticleControlEnt(id,0,s.u,ParticleAttachment.POINT_FOLLOW,"attach_attack1",s.u.GetAbsOrigin(),true);
  ParticleManager.SetParticleControlEnt(id,1,t,ParticleAttachment.POINT_FOLLOW,"attach_hitloc",t.GetAbsOrigin(),true);
  ParticleManager.ReleaseParticleIndex(id);
}

export function finish(s:Boss) {
  if(s.channel && !s.channel.IsNull()) s.channel.Destroy();
  s.channel=undefined;
  s.busy=0;
  clearMarkers(s);
}

// 读条本身不施加眩晕，便于区分自身停手与外部控制。计时器挂游戏模式以便撤场后清理。
export function channel(s:Boss,duration:number,interval:number,step:Step) {
  const start=GameRules.GetGameTime();
  const hold=effect(s,s.u,duration+.2,{root:true,disarm:true},"storyChannel");
  if(!hold) {clearMarkers(s);return;}
  s.channel=hold;
  s.busy=start+duration+.2;
  let tick=0;
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_story_channel"),()=>{
    if(s.channel!==hold) return undefined;
    if(!ready(s) || hold.IsNull()) {finish(s);return undefined;}
    const elapsed=GameRules.GetGameTime()-start;
    if(elapsed+.001>=(tick+1)*interval && step(++tick)===false) {finish(s);return undefined;}
    if(elapsed+.001>=duration) {finish(s);return undefined;}
    return .05;
  },.05);
}
export function lift(s:Boss,t:Unit,height:number,seconds:number) {
  const m=t.AddNewModifier(s.u,undefined,"modifier_wtd_story_lift",{duration:seconds});
  if(m!==undefined) m.SetStackCount(height);
}

// 原图冲锋、跃击、牵引和击退共用地面路径。逐步检查，遇到岸线或跨区地形就停止。
export function slide(s:Boss,t:Unit,end:Vector,duration:number,height:number,done?:Done) {
  const origin=t.GetAbsOrigin(),delta=end.__sub(origin),start=GameRules.GetGameTime();
  const owner=t.GetTeamNumber();
  let last=origin,blocked=false;
  if(height>0) lift(s,t,height,duration);
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_story_slide"),()=>{
    if(!live(t) || t.GetTeamNumber()!==owner) return undefined;
    const here=t.GetAbsOrigin();
    // 回城、复活或外部强制位移不允许被旧计时器拖回。
    if(here.__sub(last).Length2D()>128) return undefined;
    if(!valid(s)) {FindClearSpaceForUnit(t,here,true);return undefined;}
    const fraction=Math.min(1,(GameRules.GetGameTime()-start)/duration);
    if(!blocked) {
      const next=GetGroundPosition(origin.__add(delta.__mul(fraction)),t);
      if(!GridNav.IsTraversable(next) || GridNav.IsBlocked(next) || !GridNav.CanFindPath(last,next)) blocked=true;
      else {t.SetAbsOrigin(next);last=next;}
    }
    if(fraction<1) return .03;
    FindClearSpaceForUnit(t,t.GetAbsOrigin(),true);
    if(done) done();
    return undefined;
  },.03);
}
