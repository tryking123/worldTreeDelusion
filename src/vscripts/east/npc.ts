import {city,strikeFort} from "./city";
import {fleetDamage} from "./stratagems";

// 头顶标牌交给 Panorama。多人同时对话时可以从单位身旁穿过。
const env=getfenv();
env.modifier_wtd_rock={
  // 开局站在附近不会自行砍岩石，玩家仍可主动攻击。
  CanParentBeAutoAttacked(){return false;},
  IsHidden(){return true;},
  IsPurgable(){return false;},
  CheckState(){return {[ModifierState.NO_UNIT_COLLISION]:true,[ModifierState.LOW_ATTACK_PRIORITY]:true,
    [ModifierState.MAGIC_IMMUNE]:true,[ModifierState.ROOTED]:true,[ModifierState.DISARMED]:true};}
};
env.modifier_wtd_npc={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  CheckState(){return {
    [ModifierState.INVULNERABLE]:true,[ModifierState.NO_UNIT_COLLISION]:true,
    [ModifierState.NO_HEALTH_BAR]:true,[ModifierState.DISARMED]:true,
    [ModifierState.UNSELECTABLE]:true,[ModifierState.NOT_ON_MINIMAP]:true,
  };}
};

env.modifier_wtd_fort={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  CheckState(){return {[ModifierState.NO_UNIT_COLLISION]:true,[ModifierState.DISARMED]:true,
    [ModifierState.MAGIC_IMMUNE]:true,[ModifierState.ROOTED]:true};},
  DeclareFunctions(){return [ModifierFunction.MIN_HEALTH,ModifierFunction.ON_TAKEDAMAGE];},
  GetMinHealth(){return city.rescue?1:0;},
  OnTakeDamage(this:CDOTA_Buff,e:ModifierInstanceEvent){
    if(IsServer() && e.unit===this.GetParent()) strikeFort(e.unit);
  }
};

env.modifier_wtd_lu_feint={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  CheckState(){return {[ModifierState.INVULNERABLE]:true,[ModifierState.STUNNED]:true};},
  DeclareFunctions(){return [ModifierFunction.DISABLE_HEALING,ModifierFunction.OVERRIDE_ANIMATION];},
  GetDisableHealing(){return 1;},
  GetOverrideAnimation(){return GameActivity.DOTA_DIE;}
};
env.modifier_wtd_retreat={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  RemoveOnDeath(){return false;},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE];},
  GetModifierMoveSpeedBonus_Percentage(){return 10;}
};
env.modifier_wtd_chain={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  RemoveOnDeath(){return false;},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE];},
  GetModifierBaseDamageOutgoing_Percentage(){return 10;}
};
env.modifier_wtd_beauty={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS];},
  GetModifierPhysicalArmorBonus(this:CDOTA_Buff){return -Math.max(0,this.GetParent().GetPhysicalArmorBaseValue())*.1;}
};
env.modifier_wtd_temple={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE];},
  GetModifierMoveSpeedBonus_Percentage(){return -5;}
};
env.modifier_wtd_twins={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE];},
  GetModifierBaseDamageOutgoing_Percentage(){return -10;}
};
// 只在夏侯恩身上监听伤害，避免四十艘战舰分别监听整张地图的受击事件。
env.modifier_wtd_xiahou_watch={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.ON_TAKEDAMAGE];},
  OnTakeDamage(this:CDOTA_Buff,e:ModifierInstanceEvent){
    if(IsServer()) fleetDamage(this.GetParent(),e);
  }
};
env.modifier_wtd_ship_guns={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.PREATTACK_BONUS_DAMAGE];},
  GetModifierPreAttack_BonusDamage(){return 35;}
};
// A0K3 的 Hab1=0.01、Hab2=1，按当前最大法力动态计算每秒恢复。
env.modifier_wtd_snake_mana={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  RemoveOnDeath(){return false;},
  DeclareFunctions(){return [ModifierFunction.MANA_REGEN_CONSTANT];},
  GetModifierConstantManaRegen(this:CDOTA_Buff){return this.GetParent().GetMaxMana()*.01;}
};
