import {modelFxFor,FxGroup,FxModel} from "./modelFx";

type Fx=CDOTA_Modifier_Lua & {
  handles:Partial<Record<string,ParticleID>>;
  model?:FxModel;
  interval?:number;
  sampledAt?:number;
  sequence?:number;
  cycle?:number;
  deathAt?:number;
  attackAt?:number;
  castAt?:number;
  casting?:CDOTABaseAbility;
};
const sequences:Record<string,number>={idle0:0,walk1:1,attack2:2,cast3:3,death4:4,idle5:0,1:1,2:2,3:3,4:4};

function schedule(m:Fx,seconds:number) {
  if(m.interval===seconds) return;
  m.interval=seconds;
  m.StartIntervalThink(seconds);
}
function stop(m:Fx,name:string,immediate:boolean) {
  const id=m.handles[name];
  if(id===undefined) return;
  ParticleManager.DestroyParticle(id,immediate);
  ParticleManager.ReleaseParticleIndex(id);
  delete m.handles[name];
}
function clear(m:Fx) {
  for(const name in m.handles) stop(m,name,true);
  m.sampledAt=undefined;m.sequence=undefined;m.cycle=undefined;
  m.attackAt=undefined;m.castAt=undefined;m.casting=undefined;
}
function show(m:Fx,u:CDOTA_BaseNPC,g:FxGroup) {
  if(m.handles[g.name]!==undefined) return;
  const id=ParticleManager.CreateParticle(g.path,ParticleAttachment.ABSORIGIN_FOLLOW,u);
  if(id===undefined) return;
  m.handles[g.name]=id;
  const origin=u.GetAbsOrigin();
  for(let i=g.first;i<g.first+g.count;i++) {
    ParticleManager.SetParticleControlEnt(id,i,u,ParticleAttachment.POINT_FOLLOW,"wfx"+i,origin,true);
  }
}
function updateGroup(m:Fx,u:CDOTA_BaseNPC,g:FxGroup,action:number,ms:number,previous:number) {
  const {windows}=g.tracks[action];
  // 原图船只碎片有 11 ms 的发射窗。两次采样完整跨过窗口时也触发一次。
  for(let i=0;i<windows.length;i+=2) {
    if(ms<windows[i]) break;
    if(ms<windows[i+1] || previous<windows[i]) {
      // 相邻两个爆点之间的空隙也可能小于一帧，需重新启动发射器。
      if(i>0 && previous<windows[i]) stop(m,g.name,g.light);
      show(m,u,g);
      return;
    }
  }
  stop(m,g.name,g.light);
}

// 主序列以模型当前帧为准。攻击、施法有时只播放上身手势，不会切换主序列。
function refresh(m:Fx,deathEvent=false) {
  const u=m.GetParent();
  if(!IsValidEntity(u) || u.IsNull() || IsMarkedForDeletion(u)) {
    clear(m);schedule(m,-1);return;
  }
  const now=GameRules.GetGameTime()*1000;
  const dead=deathEvent || !u.IsAlive();
  if(dead && m.deathAt===undefined) {
    m.deathAt=now;
    m.attackAt=undefined;m.castAt=undefined;m.casting=undefined;
  } else if(!dead && m.deathAt!==undefined) {
    clear(m);m.deathAt=undefined;
  }
  const model=modelFxFor(u.GetModelName());
  if(model!==m.model) {
    clear(m);m.model=model;
  }
  if(!model || u.IsHexed() || u.IsOutOfGame() || u.IsInvisible() || u.GetRenderAlpha()===0) {
    clear(m);schedule(m,.2);return;
  }
  const deathMs=now-(m.deathAt ?? now);
  const elapsed=now-(m.sampledAt ?? now);
  if(dead && (model.deathEnd===0 || deathMs-elapsed>=model.deathEnd)) {
    for(const g of model.groups) stop(m,g.name,g.light);
    schedule(m,-1);return;
  }
  const sequence=dead?4:model.changes?(sequences[u.GetSequence()] ?? 0):0;
  const cycle=dead || (sequence!==4 && !model.sample[sequence])?0:Math.min(.999999,Math.max(0,u.GetCycle()));
  if(sequence===2) m.attackAt=undefined;
  if(sequence===3) m.castAt=undefined;
  const priorCycle=sequence===m.sequence && m.cycle!==undefined && m.cycle<=cycle?m.cycle:cycle;
  let fast=sequence===4 || model.sample[sequence];
  for(const g of model.groups) {
    let action=sequence;
    let ms=dead?deathMs:cycle*g.tracks[action].duration;
    if(action<2 && g.gesture) {
      const cast=m.castAt,attack=m.attackAt;
      if(cast!==undefined && now-cast<g.tracks[3].duration && g.tracks[3].windows.length>0) {
        action=3;ms=now-cast;fast=true;
      } else if(attack!==undefined && now-attack<g.tracks[2].duration && g.tracks[2].windows.length>0) {
        action=2;ms=now-attack;fast=true;
      }
    }
    const previous=dead || action!==sequence?Math.max(0,ms-elapsed):priorCycle*g.tracks[action].duration;
    updateGroup(m,u,g,action,ms,previous);
  }
  m.sampledAt=now;m.sequence=sequence;m.cycle=cycle;
  // 常驻组只做低频外观检查，局部时间窗和手势期间才逐帧采样。
  schedule(m,fast?.03:model.changes?.1:.25);
}

function ability(m:Fx,e:ModifierAbilityEvent,start:boolean) {
  if(!IsServer() || !m.model?.cast || e.unit!==m.GetParent() || !e.ability || e.ability.IsNull() || e.ability.IsItem()) return;
  // 有施法前摇时沿用起手时间。瞬发技能只有 Executed，也要从第一帧开始。
  if(!start && m.casting===e.ability) {m.casting=undefined;return;}
  m.casting=start?e.ability:undefined;
  m.castAt=GameRules.GetGameTime()*1000;m.attackAt=undefined;
  refresh(m);
}

const env=getfenv();
env.modifier_wtd_model_fx={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  RemoveOnDeath(){return false;},
  AllowIllusionDuplicate(){return false;},
  GetAttributes(){return ModifierAttribute.PERMANENT | ModifierAttribute.IGNORE_INVULNERABLE;},
  DeclareFunctions() {
    return [ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ABILITY_START,ModifierFunction.ON_ABILITY_EXECUTED,
      ModifierFunction.ON_DEATH,ModifierFunction.ON_RESPAWN];
  },
  OnCreated(this:Fx) {
    if(!IsServer()) return;
    this.handles={};refresh(this);
  },
  OnRefresh(this:Fx) {if(IsServer()) refresh(this);},
  OnIntervalThink(this:Fx) {if(IsServer()) refresh(this);},
  OnDestroy(this:Fx) {if(IsServer() && this.handles) clear(this);},
  OnAttackStart(this:Fx,e:ModifierAttackEvent) {
    if(!IsServer() || !this.model?.attack || e.attacker!==this.GetParent()) return;
    this.attackAt=GameRules.GetGameTime()*1000;this.castAt=undefined;this.casting=undefined;
    refresh(this);
  },
  OnAbilityStart(this:Fx,e:ModifierAbilityEvent) {ability(this,e,true);},
  OnAbilityExecuted(this:Fx,e:ModifierAbilityEvent) {ability(this,e,false);},
  OnDeath(this:Fx,e:ModifierInstanceEvent) {
    if(IsServer() && e.unit===this.GetParent()) refresh(this,true);
  },
  OnRespawn(this:Fx,e:ModifierUnitEvent) {
    if(IsServer() && e.unit===this.GetParent()) refresh(this);
  }
};
