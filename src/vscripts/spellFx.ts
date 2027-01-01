// 无本地资源时同时保留技能、物品、野怪和剧情的原有表现。
export const assets={
  flame:"lina/lina_spell_light_strike_array",nova:"crystalmaiden/maiden_crystal_nova",
  quake:"leshrac/leshrac_split_earth",water:"slardar/slardar_crush",
  holy:"omniknight/omniknight_purification",blood:"bloodseeker/bloodseeker_bloodritual_impact",
  shadow:"nevermore/nevermore_shadowraze",bolt:"zuus/zuus_lightning_bolt",
  venom:"viper/viper_nethertoxin_explosion",wave:"queenofpain/queen_scream_of_pain",
  grove:"treant/treant_overgrowth_cast",spin:"axe/axe_counterhelix",
  rage:"sven/sven_spell_gods_strength",guard:"sven/sven_spell_warcry",
  wind:"windrunner/windrunner_windrun_burst",totem:"witchdoctor/witchdoctor_ward_summon",
  departure:"antimage/antimage_blink_start",arrival:"antimage/antimage_blink_end",
  blade:"juggernaut/juggernaut_omni_slash_trail",lightning:"zuus/zuus_arc_lightning_head",
  beam:"lina/lina_spell_laguna_blade",toxin:"rubick/rubick_fade_bolt_head",
  blessing:"omniknight/omniknight_purification_cast",chain:"dazzle/dazzle_shadow_wave",
  arrow:"drow/drow_frost_arrow",shard:"crystalmaiden/maiden_base_attack",
  ember:"lina/lina_base_attack",orb:"puck/puck_illusory_orb",
  cut:"void_spirit/astral_step/void_spirit_astral_step_impact",pierce:"windrunner/windrunner_focusfire_hit",
  hammer:"tiny/tiny_toss_impact",spark:"zuus/zuus_arc_lightning_impact",
  chill:"crystalmaiden/maiden_base_attack_explosion",burn:"lina/lina_base_attack_explosion",
  splash:"tidehunter/tidehunter_gush_splash",bite:"viper/viper_poison_attack_explosion",
  biteHeal:"bloodseeker/bloodseeker_bloodbath_heal",crit:"phantom_assassin/phantom_assassin_crit_impact",
  flash:"omniknight/omniknight_purification_hit",spirit:"bane/bane_projectile_explosion",
  heal:"undying/undying_soul_rip_heal",barrier:"abaddon/abaddon_aphotic_shield_hit",
  reflect:"templar_assassin/templar_assassin_refract_hit",summon:"visage/visage_summon_familiars_grnd_burst",
  marker:"leshrac/leshrac_split_earth_aoe",meteor:"warlock/warlock_rain_of_chaos_explosion",
  coldStar:"mirana/mirana_starfall_attack",
};
export type Asset=keyof typeof assets;
type Paths=Record<string,string>;
type Motion={speed?:string;cast?:string;hit?:string};
type SummonSkin={Model:string;ModelScale:string;attack?:string;missile?:string;hit?:string};
type Bank={defaults?:Paths;skills?:Record<string,Paths>;east?:Record<string,Paths>;motion?:Record<string,Motion>;summons?:Record<string,SummonSkin>};
const names:Record<string,Asset>={};
for(const name in assets) names[assets[name as Asset]]=name as Asset;

let bank:Bank|undefined;
function load():Bank {
  if(!bank) bank=(LoadKeyValues("scripts/npc/wtd_spell_fx.txt") as Bank|undefined) ?? {};
  return bank;
}

export function precacheSpellFx(context:CScriptPrecacheContext) {
  const data=load(),seen:Record<string,boolean>={};
  function cache(paths:Paths) {
    for(const key in paths) {
      const path=paths[key];
      if(!seen[path]) {
        seen[path]=true;
        PrecacheResource("particle",path,context);
      }
    }
  }
  if(data.defaults) {
    cache(data.defaults);
    for(const key in data.skills) cache(data.skills[key]);
    for(const key in data.east) cache(data.east[key]);
  } else for(const key in assets) PrecacheResource("particle",particle(assets[key as Asset]),context);
  if(data.summons) for(const key in data.summons) {
    const skin=data.summons[key];
    PrecacheResource("model",skin.Model,context);
    for(const path of [skin.attack ?? "",skin.missile ?? "",skin.hit ?? ""]) {
      if(path!=="" && !seen[path]) {
        seen[path]=true;
        PrecacheResource("particle",path,context);
      }
    }
  }
}

export function summonSkin(name?:string) {
  return name?load().summons?.[name]:undefined;
}

export function skillArt(name?:string) {
  return name?load().skills?.[name]:undefined;
}

export function skillMotion(name?:string) {
  return name?load().motion?.[name]:undefined;
}

// 只给本地范围粒子写半径。预警、连线、飞行和原生粒子的控制点语义不同。
export function areaSize(id:ParticleID,path:string,radius:number) {
  if(path.startsWith("particles/wtd_war3/spells/area_"))
    ParticleManager.SetParticleControl(id,3,Vector(Math.max(0,Math.min(3200,radius)),0,0));
}

// 只列原图烘焙后仍正对镜头的地面精灵。取各帧可见下缘超出中心的最大距离，
// 按默认镜头的俯角折算为半径比例。横铺的地刺、践踏等由 VPCF 自行处理。
const lowerEdge:Record<string,number>={
  area_avatarcaster:.09,area_volcanodeath:.29,area_polymorphtarget:.22,area_feralspiritdone:.22,
  area_boltimpact:.22,area_ucanceldeath:.22,area_nagadeath:.22,area_raiseskeleton:.34,
  area_faeriedragon_invis:.22,area_infernalbirth:.38,area_flamestrike1:.35,area_flamestrike2:.35,
  area_flamestrike:.29,area_ailbspecialart:.31,area_monsoonbolttarget:.15,area_divineshieldtarget:.21,
  area_antimagicshell:.48,area_mirrorimagecaster:.17,area_doomtarget:.23,area_healtarget:.13,
  area_reincarnationtarget:.12,area_aifbspecialart:.24
};
// 命中动画的尺寸固定，不随法术作用半径放大。
const fixedLift:Record<string,number>={
  hit_lightningslong:18,hit_neutralbuildingexplosi:56,death_frostwyrmmissile:66,
  death_stormboltmissile:66,death_annihilationmissile:65
};
export function burstPoint(at:Vector,path:string|undefined,size:number) {
  const prefix="particles/wtd_war3/spells/";
  if(!path?.startsWith(prefix)) return at;
  // 烘焙文件名以八位资源编号和 .vpcf 结尾。
  const key=path.slice(prefix.length,-"_00000000.vpcf".length);
  const factor=lowerEdge[key];
  const lift=factor!==undefined?12+Math.min(3200,size)*factor:fixedLift[key] ?? 0;
  return lift>0?Vector(at.x,at.y-lift*.57735,at.z+lift):at;
}

export function groundParticle(name:string,unit:CDOTA_BaseNPC,radius:number,at:Vector,east=true) {
  const path=particle(name,east?unit:undefined,radius);
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.WORLDORIGIN,unit);
  if(id!==undefined) {
    areaSize(id,path,radius);
    ParticleManager.SetParticleControl(id,0,burstPoint(at,path,radius));
  }
  return id;
}

export function shotPoint(u:CDOTA_BaseNPC,point:string) {
  const slot=u.ScriptLookupAttachment?.(point);
  if(slot && slot>0) return u.GetAttachmentOrigin(slot);
  const p=u.GetAbsOrigin();
  return Vector(p.x,p.y,p.z+75);
}

export function eastArt(unit:CDOTA_BaseNPC) {
  return load().east?.[unit.GetUnitName()];
}

// 60 度俯视投影，落冰/陨石的垂直速度也参与朝向。引擎原生普攻从 CP0 读取方向。
export function faceShot(id:ParticleID,x:number,y:number,z:number) {
  if(load().defaults) ParticleManager.SetParticleControl(id,1,Vector(Math.atan2(.8660254*y+.5*z,x)*180/Math.PI,0,0));
}

// 怪物有自己的命中调度。此处只更新显示位置，跟踪目标失效时销毁，绝不触发伤害。
export function eastFlight(unit:CDOTA_BaseNPC,end:Vector,duration:number,target?:CDOTA_BaseNPC) {
  const path=eastArt(unit)?.missile;
  if(!path) return false;
  const start=shotPoint(unit,"attach_attack1"),time=GameRules.GetGameTime();
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.WORLDORIGIN,unit);
  ParticleManager.SetParticleControl(id,0,start);
  faceShot(id,end.x-start.x,end.y-start.y,end.z+75-start.z+80);
  let previous=start,progress=0;
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_east_flight"),()=>{
    const t=Math.min(1,(GameRules.GetGameTime()-time)/Math.max(.03,duration));
    const cancel=!IsValidEntity(unit) || !unit.IsAlive() || (target && (!IsValidEntity(target) || !target.IsAlive()));
    if(!cancel) {
      const p=target?shotPoint(target,"attach_hitloc"):Vector(end.x,end.y,end.z+75);
      const f=(t-progress)/(1-progress);
      const next=Vector(previous.x+(p.x-previous.x)*f,previous.y+(p.y-previous.y)*f,
        previous.z+(p.z-previous.z)*f+80*(t-progress)*(1-t));
      if(t>progress) faceShot(id,next.x-previous.x,next.y-previous.y,next.z-previous.z);
      ParticleManager.SetParticleControl(id,0,next);
      previous=next;progress=t;
    }
    if(t===1 || cancel) {
      ParticleManager.DestroyParticle(id,!!cancel);
      ParticleManager.ReleaseParticleIndex(id);
      return undefined;
    }
    return .033;
  },0);
  return true;
}

// 预警圈需要显式回收，不能被单点爆发覆盖。独立雷击命中模型从落点播放。
export function particle(name:string,unit?:CDOTA_BaseNPC,radius?:number) {
  const data=load(),key=names[name];
  if(data.defaults && key) {
    if(unit && key!=="marker") {
      const row=eastArt(unit);
      const specific=row?.[key+"_"+radius] ?? row?.[key];
      if(specific) return specific;
    }
    return data.defaults[key];
  }
  return "particles/units/heroes/hero_"+name+".vpcf";
}
