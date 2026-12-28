// 原图 war3mapMisc.txt。每 10 敏捷 +1 护甲，每 1000 敏捷 +100% 攻速。
export const warStats={
  hp:10,healthRegen:.2,mana:1,manaRegen:.02,damage:1,
  agilityPerArmor:10,agilityPerDoubleSpeed:1000,defenseArmor:.01,
};

// 原图 J69–71、3541–3575 的 YDWEGetUnitArmor 分两段反推护甲。这里还原承伤倍率。
export function physicalMultiplier(armor:number) {
  const k=warStats.defenseArmor;
  return armor>=0?1/(1+k*armor):2-(1-k)**(-armor);
}
