import {areaSize,burstPoint,eastArt} from "../spellFx";

// 地面叠层和逐目标命中沿用技能已有的时点与筛选，特效本身不再次查找目标。
export function groundLayer(u:CDOTA_BaseNPC,p:Vector,r:number,key:"stomp"|"flame2"|"flame3"|"embers") {
  const path=eastArt(u)?.[key];
  if(!path) return false;
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.WORLDORIGIN,u);
  if(id===undefined) return false;
  ParticleManager.SetParticleControl(id,0,burstPoint(GetGroundPosition(p,u),path,r));
  areaSize(id,path,r);
  ParticleManager.ReleaseParticleIndex(id);
  return true;
}

export function waveImpact(u:CDOTA_BaseNPC,target:CDOTA_BaseNPC,impale:boolean) {
  const path=eastArt(u)?.impact;
  if(!path || !IsValidEntity(target) || target.IsNull() || !target.IsAlive()) return;
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.ABSORIGIN_FOLLOW,target);
  if(id===undefined) return;
  ParticleManager.SetParticleControlEnt(id,0,target,ParticleAttachment.POINT_FOLLOW,
    impale?"attach_origin":"attach_hitloc",target.GetAbsOrigin(),true);
  ParticleManager.ReleaseParticleIndex(id);
}

// Bbsk 和 Bfzy 分别在左右手挂两份动画。修饰器提前驱散、战斗结束或死亡时同步回收。
export function handLayers(u:CDOTA_BaseNPC,mod:CDOTA_Buff|undefined,key:"flame"|"blood") {
  const art=eastArt(u);
  if(!mod || mod.IsNull() || !art?.[key] || !art.right) return false;
  for(const left of [true,false]) {
    const path=left?art[key]:art.right;
    const id=ParticleManager.CreateParticle(path,ParticleAttachment.ABSORIGIN_FOLLOW,u);
    if(id===undefined) continue;
    // 白虎的前掌与攻击投射点分离。没有手部挂点的模型沿用原有攻击挂点。
    const hand=left?"wfx_hand_left":"wfx_hand_right";
    const point=u.ScriptLookupAttachment(hand)>0?hand:left?"attach_attack2":"attach_attack1";
    ParticleManager.SetParticleControlEnt(id,0,u,ParticleAttachment.POINT_FOLLOW,point,u.GetAbsOrigin(),true);
    mod.AddParticle(id,true,false,0,false,false);
  }
  return true;
}
