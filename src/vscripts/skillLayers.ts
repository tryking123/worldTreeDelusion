import type {Actor,Combat,Effect} from "./combat";
import type {U} from "./kits/types";
import {skillArt} from "./spellFx";

type LayerEffect=Effect & {skillLayersBound?:boolean};
const teamAura=new WeakMap<U,LayerEffect>();

function create(name:string,caster:U,target:U,path:string,stage:string) {
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.ABSORIGIN_FOLLOW,target);
  if(id===undefined) return;
  if((caster as Actor).wtdFxReview) print("[WTD-SLOT]",name,stage,path,id,GameRules.GetGameTime());
  const trace=(caster as Actor).wtdProcs;
  if(trace) trace.particles=(trace.particles ?? 0)+1;
  return id;
}

// 同一修饰器刷新持续时间时复用原有粒子，附加攻速、必中和无敌结束后的魔免不延长主特效。
export function bindSkillLayers(name:string|undefined,caster:U,target:U,mod:LayerEffect) {
  if(!name || mod.skillLayersBound || name==="wtd_o001_w" || name==="wtd_o004_r" || name==="wtd_n010_w") return;
  const key=name==="wtd_e01l_q"?"painStrike":name==="wtd_h01k_w"?"phase":name==="wtd_h000_w" || name==="wtd_n01p_w"?"passive":"buff";
  if(mod.key!==key) return;
  if(key==="painStrike" && !mod.values?.cannotMiss) return;
  const art=skillArt(name);
  if(!art?.status || mod.IsNull()) return;
  if((name==="wtd_h01k_w" || name==="wtd_n01o_r") && !mod.values?.invulnerable) return;
  if(name==="wtd_n01m_e" && !mod.values?.immune) return;
  // 同一队友同时受到守护者的多个光环时，只显示一份 GeneralAuraTarget。
  const ally=caster!==target && name!=="wtd_n01m_e";
  if(ally) {
    if(!art.allyAura) return;
    const previous=teamAura.get(target);
    if(previous && !previous.IsNull()) return;
  }
  const bind=(path:string,stage:string)=>{
    const id=create(name,caster,target,path,stage);
    if(id===undefined) return;
    // 进行曲挂在实际受益者头顶，心剑诀只有持续层挂头顶。
    if((name==="wtd_h01h_r" || name==="wtd_n01m_e") && stage==="status")
      ParticleManager.SetParticleControlEnt(id,0,target,ParticleAttachment.POINT_FOLLOW,
        name==="wtd_n01m_e"?"attach_healthbar":"attach_head",target.GetAbsOrigin(),true);
    // J25501、25530 四重痛楚就绪时挂右手。最后一层消耗后由 painStrike 到期回收。
    if(name==="wtd_e01l_q") {
      const point=(target.ScriptLookupAttachment?.("wfx_hand_right") ?? 0)>0?"wfx_hand_right":"attach_attack1";
      ParticleManager.SetParticleControlEnt(id,0,target,ParticleAttachment.POINT_FOLLOW,point,target.GetAbsOrigin(),true);
    }
    mod.AddParticle(id,true,false,0,false,false);
    mod.skillLayersBound=true;
    if(ally) teamAura.set(target,mod);
  };
  if(art.statusIntro!==undefined) bind(art.statusIntro,"statusIntro");
  if(ally) bind(art.allyAura,"allyAura");
  else bind(art.status,"status");
}

// 没有修饰器的开关、变身和计时增益由原技能的状态控制。不同玩家及同一人的不同技能独立清理。
const active=new WeakMap<CDOTABaseAbility,{id:ParticleID;path:string;state:Combat["s"]}>();
function stop(a:CDOTABaseAbility,id:ParticleID) {
  active.delete(a);
  ParticleManager.DestroyParticle(id,true);
  ParticleManager.ReleaseParticleIndex(id);
}

function follow(c:Combat,stage:"status"|"ghost"|"human",until?:"double"|"bloodBlade"|"heavy") {
  const h=c.h,a=c.a,name=a.GetAbilityName();
  const path=skillArt(name)?.[stage];
  const previous=active.get(a);
  if(previous) {
    if(previous.path===path && previous.state===c.s) return;
    stop(a,previous.id);
  }
  if(!path || !c.alive(h)) return;
  const id=create(name,h,h,path,stage);
  if(id===undefined) return;
  if(name==="wtd_n010_w")
    ParticleManager.SetParticleControlEnt(id,0,h,ParticleAttachment.POINT_FOLLOW,"attach_healthbar",h.GetAbsOrigin(),true);
  if(until==="heavy") {
    const point=(h.ScriptLookupAttachment?.("wfx_weapon_left") ?? 0)>0?"wfx_weapon_left":
      (h.ScriptLookupAttachment?.("wfx_hand_left") ?? 0)>0?"wfx_hand_left":"attach_attack1";
    ParticleManager.SetParticleControlEnt(id,0,h,ParticleAttachment.POINT_FOLLOW,point,h.GetAbsOrigin(),true);
  }
  const owner={id,path,state:c.s},life=h.wtdLife;
  active.set(a,owner);
  // 用游戏模式计时器保证直接移除单位也能释放。旧回调不能销毁刚切换的新形态。
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_skill_layer"),()=>{
    if(active.get(a)!==owner) return undefined;
    if(c.alive(h) && h.wtdLife===life && h.wtdState===c.s && IsValidEntity(a) && a.GetLevel()>0) {
      if(until==="heavy") {
        if(c.s.heavy>0) return .25;
      } else if(until) {
        const remaining=(c.s[until] ?? 0)-GameRules.GetGameTime();
        if(remaining>0) return Math.min(.25,remaining);
      } else if(stage==="status"?c.s.aura===1:(stage==="ghost")===(c.s.ghost===1)) return .25;
    }
    stop(a,id);
    return undefined;
  },.25);
}

// J14242–14246、14289 不屈蓄满时给左侧武器附加 A0NX，消耗后立即移除。
export function syncHeavy(c:Combat) {
  if(c.s.heavy>0) follow(c,"status","heavy");
  else {
    const layer=active.get(c.a);
    if(layer) stop(c.a,layer.id);
  }
}

export function syncHealingAura(c:Combat) {
  if(c.s.aura===1 && c.alive(c.h)) follow(c,"status");
  else {
    const previous=active.get(c.a);
    if(previous) stop(c.a,previous.id);
  }
}

export function syncCastLayer(c:Combat) {
  switch(c.a.GetAbilityName()) {
    case "wtd_o001_w": syncHealingAura(c); break;
    case "wtd_o004_r": if(c.s.bloodBlade>c.now) follow(c,"status","bloodBlade"); break;
    case "wtd_n010_w": if(c.s.double>c.now) follow(c,"status","double"); break;
    case "wtd_n01v_r": follow(c,c.s.ghost===1?"ghost":"human"); break;
  }
}
