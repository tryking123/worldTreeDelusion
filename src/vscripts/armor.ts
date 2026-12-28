import {physicalMultiplier,warStats} from "./warStats";

const modifier="modifier_wtd_armor",piercing="modifier_wtd_pierce";
export function setupAttributes(mode:CDOTABaseGameMode) {
  LinkLuaModifier(modifier,"armor",LuaModifierMotionType.NONE);
  LinkLuaModifier(piercing,"armor",LuaModifierMotionType.NONE);
  mode.SetCustomAttributeDerivedStatValue(AttributeDerivedStats.STRENGTH_HP,warStats.hp);
  mode.SetCustomAttributeDerivedStatValue(AttributeDerivedStats.AGILITY_ARMOR,1/warStats.agilityPerArmor);
  mode.SetCustomAttributeDerivedStatValue(AttributeDerivedStats.AGILITY_ATTACK_SPEED,100/warStats.agilityPerDoubleSpeed);
  mode.SetCustomAttributeDerivedStatValue(AttributeDerivedStats.INTELLIGENCE_MANA,warStats.mana);
  // 生命和法力回复、智力魔抗在 modifier_wtd_runtime 单独处理。
  for(const stat of [AttributeDerivedStats.STRENGTH_DAMAGE,AttributeDerivedStats.AGILITY_DAMAGE,AttributeDerivedStats.INTELLIGENCE_DAMAGE])
    mode.SetCustomAttributeDerivedStatValue(stat,warStats.damage);
}
export function attachArmor(unit:CDOTA_BaseNPC) {
  if(!unit.HasModifier(modifier)) unit.AddNewModifier(unit,undefined,modifier,{});
}

// J51793–51826。A0QG 不叠加，下一次大于 1 的受伤事件移除它。
export function pierceArmor(h:CDOTA_BaseNPC,target:CDOTA_BaseNPC,a:CDOTABaseAbility) {
  if(!target.HasModifier(piercing)) target.AddNewModifier(h,a,piercing,{});
}
const env=getfenv();
env[piercing]={
  IsHidden(){return true;},IsPurgable(){return false;},IsDebuff(){return true;},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS,ModifierFunction.ON_TAKEDAMAGE];},
  GetModifierPhysicalArmorBonus(){return -99999;},
  OnTakeDamage(this:CDOTA_Modifier_Lua,e:ModifierInstanceEvent) {
    if(IsServer() && e.unit===this.GetParent() && e.damage>1) this.Destroy();
  }
};
env[modifier]={
  IsHidden(){return true;},IsPurgable(){return false;},RemoveOnDeath(){return false;},
  GetAttributes(){return ModifierAttribute.PERMANENT | ModifierAttribute.IGNORE_INVULNERABLE;},
  DeclareFunctions(){return [ModifierFunction.INCOMING_PHYSICAL_DAMAGE_PERCENTAGE];},
  GetModifierIncomingPhysicalDamage_Percentage(this:CDOTA_Modifier_Lua,e:ModifierAttackEvent) {
    if(!IsServer() || !e || (e.damage_flags & DamageFlag.IGNORES_PHYSICAL_ARMOR)!==0) return 0;
    const armor=this.GetParent().GetPhysicalArmorValue((e.damage_flags & DamageFlag.IGNORES_BASE_PHYSICAL_ARMOR)!==0);
    // 保留面板与增减甲技能读取的真实甲值，只替换引擎已计入的物理承伤倍率。
    const native=armor>=0?1/(1+.06*armor):2-1/(1-.06*armor);
    return 100*(physicalMultiplier(armor)/native-1);
  }
};
