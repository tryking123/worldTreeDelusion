import { byAbility, fire } from "./book";
import { Actor, Combat, Effect, live } from "./combat";
import type {Boost} from "./kits/types";

// 每次 Valve 加载脚本都把能力类放入本次脚本环境。共用的技能表由 require 缓存。
const env=getfenv();
function onCast(this:CDOTABaseAbility) {
  if(!IsServer()) return;
  const actor=this.GetCaster() as Actor;
  const skill=byAbility[this.GetAbilityName()];
  if(!skill?.cast || !live(actor) || actor.IsIllusion()) return;
  const targeted=skill.mode==="enemy" || skill.mode==="ally" || skill.mode==="both";
  const t=targeted?this.GetCursorTarget():actor;
  if(!live(t) || (targeted && skill.mode==="enemy" && t.GetTeamNumber()===actor.GetTeamNumber()) ||
    (skill.mode==="ally" && t.GetTeamNumber()!==actor.GetTeamNumber())) {
    this.EndCooldown(); this.RefundManaCost(); return;
  }
  const c=new Combat(actor,this,t,0,skill.mode==="point"?this.GetCursorPosition():t.GetAbsOrigin());
  const friendly=skill.mode==="ally" || (skill.mode==="both" && t.GetTeamNumber()===actor.GetTeamNumber());
  const icon=skill.icon ?? "";
  const effect=friendly ? "heal" : icon.includes("fire") || icon.includes("lina") ? "fire"
    : icon.includes("ice") || icon.includes("frost") ? "ice" : icon.includes("shadow") ? "dark"
    : skill.mode==="point" ? "earth" : skill.mode==="enemy" ? "blood" : "light";
  c.fx(c.p,Math.min(500,skill.radius ?? 145),effect);
  skill.cast(c);
  if(actor.wtdTrace) actor.wtdTrace[this.GetAbilityName()]="cast";
  if(IsInToolsMode()) print("[WTD] cast",this.GetAbilityName(),t.GetUnitName());
}
function radius(this:CDOTABaseAbility) { return byAbility[this.GetAbilityName()]?.radius ?? 0; }
for (const name in byAbility) env[name]={OnSpellStart:onCast,GetAOERadius:radius};

type Mod=CDOTA_Modifier_Lua;
function owner(m:Mod) { return m.GetParent() as Actor; }
env.modifier_wtd_runtime={
  IsHidden() { return true; },
  IsPurgable() { return false; },
  RemoveOnDeath() { return false; },
  AllowIllusionDuplicate() { return false; },
  OnCreated(this:Mod) { if(IsServer()) this.StartIntervalThink(0.25); },
  OnIntervalThink(this:Mod) { fire(owner(this),"tick"); },
  DeclareFunctions() {
    return [ModifierFunction.ON_ATTACK_LANDED, ModifierFunction.ON_TAKEDAMAGE,
      ModifierFunction.ON_DEATH,ModifierFunction.TOTAL_CONSTANT_BLOCK];
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==owner(this) || !live(e.target) || e.target.GetTeamNumber()===e.attacker.GetTeamNumber() || e.target.IsBuilding()) return;
    fire(owner(this),"hit",e.target,e.damage,e.damage_type);
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.unit!==owner(this) || e.inflictor || !live(e.attacker) || e.attacker===e.unit) return;
    fire(owner(this),"hurt",e.attacker,e.damage,e.damage_type);
  },
  OnDeath(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer()) return;
    const h=owner(this);
    if(e.unit===h) {
      h.wtdLife=(h.wtdLife ?? 0)+1;
      fire(h,"death",e.attacker);
      const old=h.wtdState ?? {};
      h.wtdState={};
      for(const key of ["souls","revival","kills","devotion","trophies","food","coffin","lastLife","angelGuard","reprieve"]) {
        if(old[key]!==undefined) h.wtdState[key]=old[key];
      }
    } else if(e.attacker===h && e.unit.GetTeamNumber()!==h.GetTeamNumber()) fire(h,"kill",e.unit);
  },
  GetModifierTotal_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || !e.attacker || e.attacker===owner(this)) return 0;
    return fire(owner(this),"block",e.attacker,e.damage,e.damage_type);
  },
};

// 多实例状态分开保存，客户端只接收数值和状态，不传执行函数。
env.modifier_wtd_effect={
  GetAttributes() { return ModifierAttribute.MULTIPLE; },
  IsHidden(this:Effect) { return this.key==="passive" || this.GetDuration()<0; },
  IsPurgable(this:Effect) { return this.GetDuration()>=0 && this.GetCaster()!==this.GetParent(); },
  IsDebuff(this:Effect) { return this.GetCaster()?.GetTeamNumber()!==this.GetParent().GetTeamNumber(); },
  GetTexture(this:Effect) { return byAbility[this.GetAbility()?.GetAbilityName() ?? ""]?.icon ?? "omniknight_purification"; },
  OnCreated(this:Effect) { if(IsServer()) this.SetHasCustomTransmitterData(true); },
  AddCustomTransmitterData(this:Effect) { return this.values ?? {}; },
  HandleCustomTransmitterData(this:Effect,data:Boost) { this.values=data; },
  DeclareFunctions() {
    return [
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
  GetModifierIncomingDamage_Percentage(this:Effect) {return this.values?.incoming ?? 0;},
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
    return {[ModifierState.STUNNED]:s.stun,[ModifierState.ROOTED]:s.root,
      [ModifierState.SILENCED]:s.silence,[ModifierState.DISARMED]:s.disarm,
      [ModifierState.INVISIBLE]:s.invisible,[ModifierState.MAGIC_IMMUNE]:s.immune,
      [ModifierState.INVULNERABLE]:s.invulnerable,[ModifierState.FLYING_FOR_PATHING_PURPOSES_ONLY]:s.flying,
      [ModifierState.TAUNTED]:s.taunt};
  },
};
