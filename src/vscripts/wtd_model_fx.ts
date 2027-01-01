import {modelFxFor,FxGroup,FxModel,ModelModifier} from "./modelFx";

type Fx=ModelModifier & {
  handles:Partial<Record<string,ParticleID>>;
  model?:FxModel;
  interval?:number;
  sampledAt?:number;
  sequence?:number;
  cycle?:number;
  deathAt?:number;
  gesture?:{action:2|3;start:number;duration:number;record?:number;manual:boolean};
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
  m.gesture=undefined;m.casting=undefined;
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
  for(let i=windows.length-2;i>=0;i-=2) {
    if(ms<windows[i]) continue;
    if(ms<windows[i+1] || previous<windows[i]) {
      // 相邻两个爆点之间的空隙也可能小于一帧，需重新启动发射器。
      if(i>0 && previous<windows[i]) stop(m,g.name,g.light);
      show(m,u,g);
      return;
    }
    break;
  }
  stop(m,g.name,g.light);
}

function startGesture(m:Fx,action:2|3,manual=false,record?:number) {
  const u=m.GetParent();
  const seconds=u.SequenceDuration(action===2?"attack2":"cast3");
  // 导入动画可重采样为不同帧率。以实际序列时长折算到原图的时间窗，手动手势不受攻速影响。
  const base=seconds>0?seconds*1000:m.model!.groups[0].tracks[action].duration;
  const duration=action===2 && !manual?base/Math.max(.1,u.GetAttackSpeed(false)):base;
  m.gesture={action,start:GameRules.GetGameTime()*1000,duration,record,manual};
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
    m.gesture=undefined;m.casting=undefined;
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
  let sequence=dead?4:model.changes?(sequences[u.GetSequence()] ?? 0):0;
  let cycle=dead || (sequence!==4 && !model.sample[sequence])?0:Math.min(.999999,Math.max(0,u.GetCycle()));
  const gesture=m.gesture;
  if(gesture) {
    const progress=(now-gesture.start)/gesture.duration;
    if(sequence===gesture.action || sequence===4 || progress>=1) {
      m.gesture=undefined;
    } else if(sequence<2 || gesture.manual) {
      sequence=gesture.action;
      cycle=progress;
    }
  }
  // 同一帧的 ForceRefresh 可能直接跳到指定姿势，不能补播已经跳过的动作。
  const priorCycle=elapsed>0 && sequence===m.sequence && m.cycle!==undefined && m.cycle<=cycle?m.cycle:cycle;
  for(const g of model.groups) {
    const duration=g.tracks[sequence].duration;
    updateGroup(m,u,g,sequence,dead?deathMs:cycle*duration,dead?deathMs-elapsed:priorCycle*duration);
  }
  m.sampledAt=now;m.sequence=sequence;m.cycle=cycle;
  // 走停切换要在下一帧换组，常驻组继续低频检查。
  const fast=model.walk || sequence===4 || model.sample[sequence] || m.gesture!==undefined;
  schedule(m,fast?.03:model.changes?.1:.25);
}

function ability(m:Fx,e:ModifierAbilityEvent,start:boolean) {
  if(!IsServer() || !m.model?.cast || e.unit!==m.GetParent() || !e.ability || e.ability.IsNull() || e.ability.IsItem()) return;
  // 有施法前摇时沿用起手时间。瞬发技能只有 Executed，也要从第一帧开始。
  if(!start && m.casting===e.ability) {m.casting=undefined;return;}
  m.casting=start?e.ability:undefined;
  startGesture(m,3);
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
    return [ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ATTACK_CANCELLED,ModifierFunction.ON_ABILITY_START,ModifierFunction.ON_ABILITY_EXECUTED,
      ModifierFunction.ON_DEATH,ModifierFunction.ON_RESPAWN];
  },
  OnCreated(this:Fx) {
    if(!IsServer()) return;
    this.handles={};refresh(this);
  },
  OnRefresh(this:Fx) {
    if(!IsServer()) return;
    if(this.manual!==undefined) {
      startGesture(this,this.manual,true);
      this.manual=undefined;this.casting=undefined;
    }
    refresh(this);
  },
  OnIntervalThink(this:Fx) {if(IsServer()) refresh(this);},
  OnDestroy(this:Fx) {if(IsServer() && this.handles) clear(this);},
  OnAttackStart(this:Fx,e:ModifierAttackEvent) {
    if(!IsServer() || !this.model?.attack || e.attacker!==this.GetParent()) return;
    if(this.gesture?.manual && this.gesture.start===GameRules.GetGameTime()*1000) return;
    this.casting=undefined;
    startGesture(this,2,false,e.record);
    refresh(this);
  },
  OnAttackCancelled(this:Fx,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==this.GetParent() || this.gesture?.action!==2 ||
      this.gesture.manual || this.gesture.record!==e.record) return;
    this.gesture=undefined;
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
