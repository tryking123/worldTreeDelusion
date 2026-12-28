// v2.04z4 war3mapMisc.txt 的 NeedHeroXP 是累计门槛，首项对应升到 2 级。
export const heroLevelCap=150;
function buildExperienceTable() {
  const xp:Record<number,number>={1:0,2:10};
  // 模拟原图正数单精度向下截断。乘加中保留小数，只在填表时取整。
  // 输入依次递增，跨过 2 的幂时增大最小步长。直接用双精度会令 150 级偏高 2 点。
  let step=2**-23;
  function truncate(value:number) {
    while(value>=step*2**24) step*=2;
    return Math.floor(value/step)*step;
  }
  const a=truncate(1.02);
  let previous=xp[2];
  for(let level=3;level<=heroLevelCap;level++) {
    previous=truncate(truncate(previous*a)+10*level);
    xp[level]=Math.floor(previous);
  }
  return xp;
}
export const heroXP=buildExperienceTable();

// J4638、27855、29734、30358、31208、33128。第三章使用触发器里的独立数值。
const chapterLimits=[2362,10762,26975,49517,148523,396359];
export const towerXpLimit=112289; // J30509，n00C 箭塔
export const orbXpLimit=51490; // J39574，I00E 资源球
export function chapterXpLimit(chapter:number) {
  return chapterLimits[Math.max(1,Math.min(chapter,chapterLimits.length))-1];
}

/** J38684–38705。人数包含已到本章门槛的队友，各人独立按自己的等级和倍率结算。 */
export function killExperience(monster:number,hero:number,count:number,rate:number) {
  if(count<1 || monster<=1 || hero>=heroLevelCap) return 0;
  const share=rate*monster*(2/count);
  return Math.floor((monster+10)/(hero+10)*share*(1+.25*(count-1)));
}

export function setupLevels(mode:CDOTABaseGameMode) {
  mode.SetUseCustomHeroLevels(true);
  mode.SetCustomHeroMaxLevel(heroLevelCap);
  mode.SetCustomXPRequiredToReachNextLevel(heroXP);
  // 原图原生击杀经验为 0。项目的击杀、任务、道具和继承均由脚本显式发放。
  mode.SetModifyExperienceFilter(function(e) {
    return e.experience<=0 || e.reason_const===ModifyXpReason.TOME_OF_KNOWLEDGE;
  },mode);
}
