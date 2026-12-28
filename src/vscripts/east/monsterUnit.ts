import {monsterStats,units} from "./monsters";

export type Enemy=CDOTA_BaseNPC & {wtdMonsterStats?:ReturnType<typeof monsterStats>};

/** 固定营地与行军队伍使用同一份难七属性，升级或人数变化时按比例保留当前生命。 */
export function applyMonster(u:Enemy,raw:string,stats:ReturnType<typeof monsterStats>,first=true) {
  const ratio=first?1:u.GetHealth()/Math.max(1,u.GetMaxHealth());
  const mana=first?units[raw].mana0:u.GetMana();
  if(u.GetLevel()<stats.level) (u as CDOTA_BaseNPC_Creature).CreatureLevelUp(stats.level-u.GetLevel());
  u.SetBaseMaxHealth(stats.hp);
  u.SetMaxHealth(stats.hp);
  u.SetHealth(Math.max(1,Math.round(stats.hp*ratio)));
  u.SetBaseHealthRegen(stats.regenHP);
  u.SetMaxMana(stats.mana);
  u.SetMana(Math.min(stats.mana,mana));
  u.SetBaseManaRegen(stats.regenMana);
  u.SetPhysicalArmorBaseValue(stats.armor);
  u.SetBaseDamageMin(stats.min);
  u.SetBaseDamageMax(stats.max);
  if(stats.interval>0) u.SetBaseAttackTime(stats.interval);
  u.SetBaseMoveSpeed(stats.speed);
  u.wtdMonsterStats=stats;
}
