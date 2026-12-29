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
type Bank={defaults?:Paths;skills?:Record<string,Paths>;east?:Record<string,Paths>};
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
}

export function skillArt(name?:string) {
  return name?load().skills?.[name]:undefined;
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
  const start=unit.GetAbsOrigin(),time=GameRules.GetGameTime();
  const id=ParticleManager.CreateParticle(path,ParticleAttachment.WORLDORIGIN,unit);
  ParticleManager.SetParticleControl(id,0,Vector(start.x,start.y,start.z+75));
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_east_flight"),()=>{
    const t=Math.min(1,(GameRules.GetGameTime()-time)/Math.max(.03,duration));
    if(t===1 || !IsValidEntity(unit) || !unit.IsAlive() ||
       (target && (!IsValidEntity(target) || !target.IsAlive()))) {
      ParticleManager.DestroyParticle(id,true);
      ParticleManager.ReleaseParticleIndex(id);
      return undefined;
    }
    const p=target?target.GetAbsOrigin():end;
    faceShot(id,p.x-start.x,p.y-start.y,p.z-start.z+80*(1-2*t));
    ParticleManager.SetParticleControl(id,0,Vector(start.x+(p.x-start.x)*t,start.y+(p.y-start.y)*t,
      start.z+(p.z-start.z)*t+75+80*t*(1-t)));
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
