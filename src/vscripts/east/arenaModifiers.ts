import {arenaDamage} from "./arena";
const armor="modifier_wtd_champion",fighter="modifier_wtd_arena",down="modifier_wtd_arena_down";
const protection="modifier_wtd_arena_guard",freeze="modifier_wtd_arena_pause";
type Mod=CDOTA_Modifier_Lua;
const env=getfenv();
const fixed={IsHidden(){return true;},IsPurgable(){return false;},AllowIllusionDuplicate(){return false;}};
env[fighter]={
  ...fixed,
  DeclareFunctions(){return [ModifierFunction.MIN_HEALTH,ModifierFunction.HEALTH_BONUS,ModifierFunction.ON_TAKEDAMAGE];},
  GetMinHealth(){return 1;},
  GetModifierHealthBonus(this:Mod){return this.GetStackCount();},
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(IsServer() && e.unit===this.GetParent()) arenaDamage(e);
  }
};
env[down]={...fixed,CheckState(){return {[ModifierState.INVULNERABLE]:true,[ModifierState.STUNNED]:true,
  [ModifierState.OUT_OF_GAME]:true,[ModifierState.NO_HEALTH_BAR]:true};}};
env[protection]={...fixed,CheckState(){return {[ModifierState.INVULNERABLE]:true};}};
env[freeze]={...fixed,CheckState(){return {[ModifierState.INVULNERABLE]:true,[ModifierState.STUNNED]:true};}};
// A0G5 容器中的 A0G6，900 范围友军固定增加 12 护甲。
env[armor]={...fixed,RemoveOnDeath(){return false;},IsAura(){return true;},GetAuraRadius(){return 900;},
  GetAuraDuration(){return .5;},GetAuraSearchTeam(){return UnitTargetTeam.FRIENDLY;},
  GetAuraSearchType(){return UnitTargetType.HEROES_AND_CREEPS;},GetAuraSearchFlags(){return UnitTargetFlags.NONE;},
  GetModifierAura(){return "modifier_wtd_champion_armor";}};
env.modifier_wtd_champion_armor={...fixed,DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS];},
  GetModifierPhysicalArmorBonus(){return 12;}};
