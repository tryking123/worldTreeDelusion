import {weakenModifier} from "./items/procExtras";
import {inventoryModifier} from "./items/passives";
import {byName} from "./items/state";
import {cast} from "./items/use";

// 物品共享脚本入口。引擎按脚本环境读取内部名，实例状态保存在物品实体上。
const env=getfenv();
for(const name in byName) env[name]={OnSpellStart:cast};
env.modifier_wtd_inventory=inventoryModifier;
env.modifier_wtd_weaken=weakenModifier;

// 本地称号只加速本人的信使。信使升级、阵亡后仍保留固定加值。
env.modifier_wtd_transport={
  IsHidden() {return true;},
  IsPurgable() {return false;},
  RemoveOnDeath() {return false;},
  DeclareFunctions() {return [ModifierFunction.MOVESPEED_BONUS_CONSTANT];},
  GetModifierMoveSpeedBonus_Constant() {return 200;}
};
