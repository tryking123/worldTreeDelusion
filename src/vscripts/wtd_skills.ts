import {sameBattle} from "./east/arenaRules";
import {castVisual} from "./skillVisuals";
import {syncCastLayer} from "./skillLayers";
import {skillArt} from "./spellFx";
import {deathSound,launchSound,strikeSound} from "./audio";
import { afterCast, byAbility, byUnit, fire } from "./book";
import {heroStats} from "./heroStats";
import {warStats} from "./warStats";
import { Actor, Combat, Effect, live, retainedState } from "./combat";
import type {Boost} from "./kits/types";

// 每次 Valve 加载脚本都把能力类放入本次脚本环境。共用的技能表由 require 缓存。
const env=getfenv();
function onCast(this:CDOTABaseAbility) {
  if(!IsServer()) return;
  const actor=this.GetCaster() as Actor;
  const skill=byAbility[this.GetAbilityName()];
  if(!skill?.cast || this.GetLevel()<1 || !live(actor) || actor.IsIllusion()) return;
  const targeted=skill.mode==="enemy" || skill.mode==="ally" || skill.mode==="both";
  const t=targeted?this.GetCursorTarget():actor;
  if(!live(t) || !sameBattle(actor,t) || (targeted && skill.mode==="enemy" && t.GetTeamNumber()===actor.GetTeamNumber()) ||
    (skill.mode==="ally" && t.GetTeamNumber()!==actor.GetTeamNumber())) {
    this.EndCooldown(); this.RefundManaCost(); return;
  }
  const c=new Combat(actor,this,t,0,skill.mode==="point"?this.GetCursorPosition():t.GetAbsOrigin());
  castVisual(c,skill);
  if(targeted && t.GetTeamNumber()!==actor.GetTeamNumber() && t.TriggerSpellAbsorb(this)) return;
  const cast=skill.cast;
  cast(c);
  syncCastLayer(c);
  afterCast(c);
  if(actor.wtdTrace) actor.wtdTrace[this.GetAbilityName()]="cast";
  if(IsInToolsMode()) print("[WTD] cast",this.GetAbilityName(),t.GetUnitName());
}
function radius(this:CDOTABaseAbility) { return byAbility[this.GetAbilityName()]?.radius ?? 0; }
function cooldown(this:CDOTABaseAbility) {
  const name=this.GetAbilityName(),s=byAbility[name];
  // 客户端预览技能时，施法者及自动施法接口可能还未就绪。
  const stage=this.GetCaster()?.FindModifierByName?.("modifier_wtd_runtime")?.GetStackCount() ?? 0;
  if(name==="wtd_h000_q") {
    const fire=this.GetAutoCastState?.() ?? false;
    return stage===2?(fire?6:7):(fire?17:16);
  }
  if(stage===2 && s.jobCd!==undefined) return s.jobCd;
  if(stage>=1 && s.rebirthCd!==undefined) return s.rebirthCd;
  return s.cd ?? 8;
}
for (const name in byAbility) {
  const skill=byAbility[name];
  env[name]={OnSpellStart:onCast,GetAOERadius:radius};
  if(skill.jobCd!==undefined || skill.rebirthCd!==undefined || name==="wtd_h000_q") env[name].GetCooldown=cooldown;
}

env.modifier_wtd_recast={
  IsHidden() {return true;},IsPurgable() {return false;},
};
// 仅给开启了当前窗口的技能免除二次施法消耗。首段仍由引擎检查并扣除 KV 法力。
for(const name of ["wtd_e007_q","wtd_h01q_w","wtd_n01l_w","wtd_o00f_r","wtd_h007_r","wtd_h006_r","wtd_e006_r"]) {
  env[name].GetManaCost=function(this:CDOTABaseAbility) {
    const recast=this.GetCaster()?.FindModifierByName?.("modifier_wtd_recast");
    return recast?.GetAbility()===this?0:(byAbility[this.GetAbilityName()].mana ?? 35);
  };
}

// 毒箭和火箭共用一个按钮，原生技能栏和状态图标都从生成的技能配置取图。
function skillTexture(ability:CDOTABaseAbility) {
  const name=ability.GetAbilityName();
  const kv=GetAbilityKeyValuesByName(name) as {AbilityTextureName?:string;WtdAutoCastTexture?:string};
  if(kv?.WtdAutoCastTexture && ability.GetAutoCastState?.()) return kv.WtdAutoCastTexture;
  return kv?.AbilityTextureName ?? byAbility[name].icon;
}
env.wtd_h000_q.GetAbilityTextureName=function(this:CDOTABaseAbility) {return skillTexture(this);};

type Mod=CDOTA_Modifier_Lua;
function owner(m:Mod) { return m.GetParent() as Actor; }
env.modifier_wtd_runtime={
  IsHidden() { return true; },
  IsPurgable() { return false; },
  RemoveOnDeath() { return false; },
  AllowIllusionDuplicate() { return false; },
  OnCreated(this:Mod) { if(IsServer()) this.StartIntervalThink(0.25); },
  OnIntervalThink(this:Mod) {
    const h=owner(this);
    if(h.GetAbilityPoints()>0) h.SetAbilityPoints(0);
    fire(h,"tick");
  },
  DeclareFunctions() {
    return [ModifierFunction.PROJECTILE_NAME,ModifierFunction.ON_ATTACK,ModifierFunction.ON_ATTACK_LANDED, ModifierFunction.ON_TAKEDAMAGE,
      ModifierFunction.ON_ATTACK_START,ModifierFunction.ABSORB_SPELL,ModifierFunction.CAST_RANGE_BONUS_STACKING,
      ModifierFunction.ON_DEATH,ModifierFunction.TOTAL_CONSTANT_BLOCK,ModifierFunction.HEALTH_BONUS,
      ModifierFunction.BASE_HP_REGEN_PER_STR_BONUS_PERCENTAGE,ModifierFunction.BASE_MP_REGEN_PER_INT_BONUS_PERCENTAGE,
      ModifierFunction.BASE_MRES_PER_INT_BONUS_PERCENTAGE,ModifierFunction.HEALTH_REGEN_CONSTANT,ModifierFunction.MANA_REGEN_CONSTANT];
  },
  // 发射时按强化窗口选择，失效时交还 KV。死亡清除 wtdState 后不会残留上次的箭。
  GetModifierProjectileName(this:Mod) {
    if(!IsServer()) return;
    const h=owner(this),s=h.wtdState;
    if(h.wtdId==="N01S" && !h.PassivesDisabled() && (h.FindAbilityByName("wtd_n01s_r")?.GetLevel() ?? 0)>0)
      return skillArt("wtd_n01s_r")?.attack;
    if(!s) return;
    const now=GameRules.GetGameTime();
    if(h.wtdId==="H000" && (s.enchant ?? 0)>now) return skillArt(s.fire===1?"wtd_h000_q_fire":"wtd_h000_q")?.attack;
    if(h.wtdId==="N015" && (s.bile ?? 0)>now) return skillArt("wtd_n015_w")?.attack;
    if(h.wtdId==="H01N" && (s.light ?? 0)>now) return skillArt("wtd_h01n_q")?.attack;
  },
  // 创建时的 1 点占位生命不计入英雄上限。
  GetModifierHealthBonus(){return -1;},
  // 引擎的每点力量回血、智力回蓝与魔抗仍会使用内置值。去掉这些派生项后按原图总属性重算。
  GetModifierBaseHpRegenPerStrBonusPercentage(){return -100;},
  GetModifierBaseManaRegenPerIntBonusPercentage(){return -100;},
  GetModifierBaseMagicResistPerIntBonusPercentage(){return -100;},
  GetModifierConstantHealthRegen(this:Mod) {
    const h=owner(this),s=heroStats[byUnit[h.GetUnitName()]];
    const active=s && (s.regenType==="always" || (s.regenType==="day" && GameRules.IsDaytime()) ||
      (s.regenType==="night" && !GameRules.IsDaytime()));
    return h.GetStrength()*warStats.healthRegen-(s && !active?s.regenHP:0);
  },
  GetModifierConstantManaRegen(this:Mod){return owner(this).GetIntellect(false)*warStats.manaRegen;},
  OnAttackStart(this:Mod,e:ModifierAttackEvent) {
    if(IsServer() && e.attacker===owner(this) && live(e.target) && !e.target.IsBuilding() && e.target.GetTeamNumber()!==e.attacker.GetTeamNumber()) fire(owner(this),"attackStart",e.target);
  },
  GetAbsorbSpell(this:Mod,e:ModifierAbilityEvent) {
    if(!IsServer() || !e.ability) return 0;
    const h=owner(this),u=e.ability.GetCaster();
    if(!live(u) || h.GetTeamNumber()===u.GetTeamNumber()) return 0;
    return fire(h,"absorb",u);
  },
  GetModifierCastRangeBonusStacking(this:Mod,e:ModifierAbilityEvent) {
    return this.GetStackCount()===2 && e?.ability?.GetAbilityName()==="wtd_h01t_q"?500:0;
  },
  OnAttack(this:Mod,e:ModifierAttackEvent) {
    if(IsServer() && live(e.attacker) && live(e.target) && e.attacker.GetTeamNumber()!==e.target.GetTeamNumber())
      launchSound(e.attacker);
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(IsServer() && live(e.attacker) && e.target && e.attacker.GetTeamNumber()!==e.target.GetTeamNumber())
      strikeSound(e.attacker,e.target);
    if(!IsServer() || !live(e.target) || !live(e.attacker) || e.target.GetTeamNumber()===e.attacker.GetTeamNumber() || e.target.IsBuilding()) return;
    const h=owner(this);
    if(e.attacker===h) fire(h,"hit",e.target,e.damage,e.damage_type);
    else if((e.attacker as Actor & {wtdSummon?:boolean}).wtdSummon && e.attacker.GetOwner()===h)
      fire(h,"summonHit",e.target,e.damage,e.damage_type,e.attacker);
    if(h.wtdId==="N017" && live(e.target) && h.GetRangeToUnit(e.target)<=1000)
      fire(h,"nearbyAttack",e.target,e.damage,e.damage_type,e.attacker);
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer()) return;
    const h=owner(this);
    if(e.attacker===h && !h.wtdDamageLock && e.damage>0 && live(e.unit) && e.unit.GetTeamNumber()!==h.GetTeamNumber()) {
      h.wtdDamageLock=true;
      fire(h,"damage",e.unit,e.damage,e.damage_type);
      h.wtdDamageLock=false;
    }
    if(e.unit!==h || e.inflictor || e.damage<=0 || !live(e.attacker) || e.attacker.GetTeamNumber()===e.unit.GetTeamNumber()) return;
    fire(owner(this),"hurt",e.attacker,e.damage,e.damage_type);
  },
  OnDeath(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer()) return;
    deathSound(e.unit);
    const h=owner(this);
    if(e.unit===h) {
      h.wtdLife=(h.wtdLife ?? 0)+1;
      fire(h,"death",e.attacker);
      h.wtdState=retainedState(h);
    } else if(e.attacker===h && e.unit.GetTeamNumber()!==h.GetTeamNumber()) fire(h,"kill",e.unit);
  },
  GetModifierTotal_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.damage<=0 || !live(e.attacker) || e.attacker.GetTeamNumber()===owner(this).GetTeamNumber()) return 0;
    return fire(owner(this),"block",e.attacker,e.damage,e.damage_type);
  },
};

// 多实例状态分开保存，客户端只接收数值和状态，不传执行函数。
env.modifier_wtd_effect={
  GetAttributes() { return ModifierAttribute.MULTIPLE; },
  IsHidden(this:Effect) { return this.key==="passive" || this.GetDuration()<0; },
  IsPurgable(this:Effect) { return this.GetDuration()>=0 && this.GetCaster()!==this.GetParent(); },
  IsDebuff(this:Effect) { return this.GetCaster()?.GetTeamNumber()!==this.GetParent().GetTeamNumber(); },
  GetTexture(this:Effect) {
    const ability=this.GetAbility();
    const skill=ability && byAbility[ability.GetAbilityName()];
    if(!skill || !ability) return "omniknight_purification";
    return skillTexture(ability);
  },
  OnCreated(this:Effect) { if(IsServer()) this.SetHasCustomTransmitterData(true); },
  AddCustomTransmitterData(this:Effect) { return this.values ?? {}; },
  HandleCustomTransmitterData(this:Effect,data:Boost) { this.values=data; },
  DeclareFunctions() {
    return [
      ModifierFunction.STATS_STRENGTH_BONUS,ModifierFunction.STATS_AGILITY_BONUS,
      ModifierFunction.STATS_INTELLECT_BONUS,ModifierFunction.MANA_BONUS,ModifierFunction.MANA_REGEN_TOTAL_PERCENTAGE,
      ModifierFunction.PREATTACK_BONUS_DAMAGE,ModifierFunction.ATTACKSPEED_BONUS_CONSTANT,
      ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.PHYSICAL_ARMOR_BONUS,
      ModifierFunction.ATTACK_RANGE_BONUS,ModifierFunction.HEALTH_REGEN_CONSTANT,
      ModifierFunction.MANA_REGEN_CONSTANT,ModifierFunction.HEALTH_BONUS,
      ModifierFunction.EVASION_CONSTANT,ModifierFunction.MISS_PERCENTAGE,
      ModifierFunction.TOTALDAMAGEOUTGOING_PERCENTAGE,ModifierFunction.INCOMING_DAMAGE_PERCENTAGE,
      ModifierFunction.MAGICAL_RESISTANCE_BONUS,ModifierFunction.SPELL_AMPLIFY_PERCENTAGE,
      ModifierFunction.TOTAL_CONSTANT_BLOCK,ModifierFunction.INVISIBILITY_LEVEL,
    ];
  },
  GetModifierBonusStats_Strength(this:Effect) {return this.values?.str ?? 0;},
  GetModifierBonusStats_Agility(this:Effect) {return this.values?.agi ?? 0;},
  GetModifierBonusStats_Intellect(this:Effect) {return this.values?.int ?? 0;},
  GetModifierManaBonus(this:Effect) {return this.values?.mana ?? 0;},
  GetModifierTotalPercentageManaRegen(this:Effect) {return this.values?.manaRegenPct ?? 0;},
  GetModifierPreAttack_BonusDamage(this:Effect) {return this.values?.attack ?? 0;},
  GetModifierAttackSpeedBonus_Constant(this:Effect) {return this.values?.speed ?? 0;},
  GetModifierMoveSpeedBonus_Percentage(this:Effect) {return this.values?.move ?? 0;},
  GetModifierPhysicalArmorBonus(this:Effect) {return this.values?.armor ?? 0;},
  GetModifierAttackRangeBonus(this:Effect) {return this.values?.range ?? 0;},
  GetModifierConstantHealthRegen(this:Effect) {return this.values?.regen ?? 0;},
  GetModifierConstantManaRegen(this:Effect) {return this.values?.manaRegen ?? 0;},
  GetModifierHealthBonus(this:Effect) {return this.values?.health ?? 0;},
  GetModifierEvasion_Constant(this:Effect) {return this.values?.evasion ?? 0;},
  GetModifierMiss_Percentage(this:Effect) {return this.values?.miss ?? 0;},
  GetModifierTotalDamageOutgoing_Percentage(this:Effect) {return this.values?.outgoing ?? 0;},
  GetModifierIncomingDamage_Percentage(this:Effect,e:ModifierInstanceEvent) {
    return (this.values?.incoming ?? 0)+(this.key==="moon" && e?.attacker===this.GetCaster()?100:0);
  },
  GetModifierMagicalResistanceBonus(this:Effect) {return this.values?.magicResist ?? 0;},
  GetModifierSpellAmplify_Percentage(this:Effect) {return this.values?.spellAmp ?? 0;},
  GetModifierInvisibilityLevel(this:Effect) {return this.values?.invisible ? 1:0;},
  GetModifierTotal_ConstantBlock(this:Effect,e:ModifierAttackEvent) {
    if(!IsServer() || !this.barrier || e.damage<=0) return 0;
    const taken=Math.min(this.barrier,e.damage);
    this.barrier-=taken;
    this.SetStackCount(Math.ceil(this.barrier));
    if(this.barrier<=0) this.Destroy();
    return taken;
  },
  OnDestroy(this:Effect) {
    if(IsServer() && live(this.GetParent()) && live(this.GetCaster())) {
      const end=this.onEnd;
      if(end) end();
    }
  },
  CheckState(this:Effect) {
    const s:Boost=this.values ?? {};
    return {[ModifierState.CANNOT_MISS]:s.cannotMiss,[ModifierState.STUNNED]:s.stun,[ModifierState.ROOTED]:s.root,
      [ModifierState.SILENCED]:s.silence,[ModifierState.MUTED]:s.mute,[ModifierState.DISARMED]:s.disarm,
      [ModifierState.INVISIBLE]:s.invisible,[ModifierState.MAGIC_IMMUNE]:s.immune,
      [ModifierState.INVULNERABLE]:s.invulnerable,[ModifierState.FLYING_FOR_PATHING_PURPOSES_ONLY]:s.flying,
      [ModifierState.TAUNTED]:s.taunt};
  },
};
