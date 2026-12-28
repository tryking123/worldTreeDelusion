/** 触发伤害按各来源的百分比计算，未指定概率时每次触发。时间单位为秒。 */
export interface GearProc {
    /** attack 在普攻命中时结算，damage 按已造成的伤害结算，排除物品连锁触发。 */
    on: "attack" | "hurt" | "spell" | "tick" | "damage";
    chance?: number;
    radius?: number;
    /** 沿目标方向的距离，直线技能的 radius 表示半宽。 */
    line?: number;
    /** 连锁命中的目标上限，含首个目标。每跳的搜索距离取 radius。 */
    chain?: number;
    /** 自身起跳的治疗波目标数，每次跳转扣除初始治疗量的十分之一。 */
    healChain?: number;
    /** 箭雨每波的箭数。radius 为爆炸半径，碰撞半径固定为 40。 */
    rain?: number;
    /** 基础攻击削减百分数，持续时间取 duration。 */
    weaken?: number;
    /** 极光沿射线检测的圆数，每个敌人只命中一次。 */
    beams?: number;
    /** 渐宽波起始半径，末端半径取 radius。 */
    startRadius?: number;
    /** 匹配该英雄编号时，以 heroProc 完整替换本段触发。 */
    hero?: string;
    heroProc?: GearProc;
    /** 范围技能改以持有者为圆心。 */
    centerSelf?: boolean;
    /** 以本次已结算伤害为基数追加的百分数。受击时取承受伤害。 */
    dealt?: number;
    /** 本次伤害未达到门槛时跳过判定。 */
    minDamage?: number;
    /** 以本次受伤数值的百分比恢复生命。 */
    restore?: number;
    /** 主副手同组触发共用一次判定，装备的组员提供各自的概率。 */
    pair?: string;
    /** 同时降低移动和攻击速度的百分数，持续时间由 duration 指定。 */
    slow?: number;
    /** 使用物理伤害结算。 */
    physical?: boolean;
    /** 本次同时缴械的秒数。 */
    disarm?: number;
    /** 击退距离。 */
    knockback?: number;
    damage?: number;
    str?: number;
    agi?: number;
    int?: number;
    mana?: number;
    hp?: number;
    targetHp?: number;
    currentHp?: number;
    heal?: number;
    /** 按自身生命上限的百分比恢复生命。 */
    healHp?: number;
    /** 按自身法力上限的百分比恢复生命。 */
    healMana?: number;
    single?: boolean;
    attack?: number;
    gold?: number;
    armorBreak?: number;
    poison?: number;
    duration?: number;
    purge?: boolean;
    bonusMana?: number;
    stun?: number;
    interval?: number;
}

/** 持有加成。百分比以百分数表示，暴击伤害 150 表示 1.5 倍。 */
export interface GearBonus {
    str?: number;
    agi?: number;
    int?: number;
    damage?: number;
    hp?: number;
    mana?: number;
    armor?: number;
    regen?: number;
    manaRegen?: number;
    speed?: number;
    attackSpeed?: number;
    resist?: number;
    block?: number;
    evasion?: number;
    crit?: number;
    critDamage?: number;
    lifesteal?: number;
    spellAmp?: number;
    range?: number;
    manaRegenPct?: number;
    regenPct?: number;
    hpPct?: number;
    manaPct?: number;
    speedPct?: number;
    baseDamagePct?: number;
    outgoing?: number;
    reduction?: number;
    spellLifesteal?: number;
    cleave?: number;
    blockChance?: number;
    bash?: number;
    bashTime?: number;
    bashDamage?: number;
    arrows?: number;
    armorBreak?: number;
    xpPct?: number;
    goldPct?: number;
    armorPct?: number;
    armorPerStr?: number;
    hpPerLevel?: number;
    hpPerRebirth?: number;
    manaPerInt?: number;
    damagePerMana?: number;
    damagePerStat?: number;
    damagePerHp?: number;
    allPerLevel?: number;
    healAmp?: number;
    reflect?: number;
    bossDamage?: number;
    ignoreArmor?: number;
    execute?: number;
    killHeal?: number;
    killHealChance?: number;
    slow?: number;
    auraArmor?: number;
    /** 敌方护甲改变量，负值为削甲。 */
    enemyAuraArmor?: number;
    auraSpeed?: number;
    auraAttackSpeed?: number;
    auraDamage?: number;
    auraDamagePct?: number;
    auraRegen?: number;
    auraManaRegen?: number;
    auraLifesteal?: number;
    rangedReduction?: number;
    respawnReduction?: number;
    /** 濒死保护的无敌秒数。 */
    lethalGuard?: number;
    poisonAmp?: number;
    killStr?: number;
    killAgi?: number;
    killAll?: number;
    killRandom?: number;
    killAllEvery?: number;
    lancerW?: number;
    lancerE?: number;
    procs?: GearProc[];
}

/** 同名的主副手、成长和强化版本均按各自编号查找。 */
export interface Gear extends GearBonus {
    slot: string;
    quality?: string;
    requireStr?: number;
    requireAgi?: number;
    requireInt?: number;
    set?: string;
}

/** 一组套装取已达到的最高档，每档都含需保留的低档效果。 */
export const gearSets: Record<string, Record<number, GearBonus>> = {
    "初心者": { 2: { evasion: 15 }, 3: { evasion: 15, str: 12, agi: 12, int: 12 }, 4: { evasion: 15, str: 12, agi: 12, int: 12, hp: 600 } },
    "裂创": { 2: { damage: 20 }, 3: { damage: 50 } },
    "汉斯": { 2: { hpPct: 15 }, 3: { hpPct: 30 }, 4: { hpPct: 45 }, 5: { hpPct: 60 } },
    "贪婪": { 2: { goldPct: 25 }, 3: { goldPct: 50 } },
    "赤色盐石": { 2: { agi: 25 }, 3: { agi: 50 }, 4: { agi: 75 }, 5: { agi: 100 } },
    "剑与魔法": { 2: { attackSpeed: 35 } },
    "风之守护": { 2: { resist: 30 }, 3: { resist: 30, hp: 750 }, 4: { resist: 30, hp: 750, int: 30 }, 5: { resist: 30, hp: 1500, int: 30 }, 6: { resist: 30, hp: 1500, int: 60 } },
    "毒蛛": { 2: { str: 30 }, 3: { str: 30, agi: 30 }, 4: { str: 60, agi: 30 }, 5: { str: 60, agi: 60 }, 6: { str: 90, agi: 60 } },
    "能量": { 2: { mana: 60 }, 3: { mana: 120 }, 4: { mana: 180 }, 5: { mana: 240 }, 6: { mana: 300 } },
    "幻璃": { 1: { healAmp: 10 }, 2: { healAmp: 20 }, 3: { healAmp: 30 }, 4: { healAmp: 40 }, 5: { healAmp: 50 }, 6: { healAmp: 60 } },
    "死亡领主": { 2: { str: 15, agi: 15, int: 15 }, 3: { str: 30, agi: 30, int: 30 }, 4: { str: 45, agi: 45, int: 45 }, 5: { str: 60, agi: 60, int: 60 }, 6: { str: 75, agi: 75, int: 75 } },
    "青龙": { 2: { str: 50 }, 3: { str: 100 }, 4: { str: 150 } },
    "白虎": { 2: { agi: 40 }, 3: { agi: 80 }, 4: { agi: 120 }, 5: { agi: 160 } },
    "朱雀": { 2: { int: 40 }, 3: { int: 80 }, 4: { int: 120 }, 5: { int: 160 } },
    "玄武": { 2: { armor: 30 }, 3: { armor: 60 }, 4: { armor: 100 } },
    "黄金破坏": { 2: { damage: 200 } },
    "黑凤凰": { 2: { regenPct: 1 }, 3: { regenPct: 2 } },
    "北落": { 2: { agi: 90 }, 3: { agi: 180 }, 4: { agi: 270 }, 5: { agi: 360 } },
    "法神": { 2: { int: 100 }, 3: { int: 200 } },
    "战神": { 2: { str: 100 }, 3: { str: 200 } },
    "华雄": { 2: { auraDamage: 35 } },
    "新年": { 5: { str: 200, agi: 200, int: 200 } },
    "初学者": { 2: { mana: 40 }, 3: { mana: 100 }, 4: { mana: 100, int: 50 } },
    "倚天青虹": { 2: { str: 15, agi: 15, int: 15 } },
};

/** 仅在生效栏位结算。符石、宠物由出战状态控制。 */
export const gear: Record<string, Gear> = {
    // 基础装备与低阶套装
    I004: { slot: "饰品", quality: "劣质", str: 1, agi: 1, int: 1, damage: 1, mana: 1, regen: 1 },
    I005: { slot: "主手", quality: "劣质", damage: 10 },
    I006: { slot: "副手", quality: "劣质", blockChance: 100, block: 5 },
    I007: { slot: "主手", quality: "劣质", mana: 20 },
    I008: { slot: "衣甲", quality: "劣质", hp: 150 },
    I009: { slot: "头盔", quality: "劣质", damage: 5, mana: 8 },
    I00A: { slot: "鞋子", quality: "劣质", speed: 20, attackSpeed: 10 },
    I00J: {
        slot: "双手", quality: "神器", damage: 350, attackSpeed: 66, cleave: 55, agi: 200, requireAgi: 1000,
        procs: [
            { on: "attack", chance: 25, agi: 280 },
        ],
    },
    I00K: { slot: "饰品", quality: "普通", regen: 9, manaRegenPct: 20, set: "初心者" },
    I00L: { slot: "主手", quality: "普通", damage: 25 },
    I00M: { slot: "衣甲", quality: "普通", hp: 300, armor: 3 },
    I00N: { slot: "饰品", quality: "普通", regen: 7 },
    I00O: { slot: "鞋子", quality: "普通", speed: 30, attackSpeed: 15 },
    I00P: { slot: "头盔", quality: "普通", damage: 10, mana: 20 },
    I00Q: { slot: "衣甲", quality: "普通", hp: 400, armor: 5, set: "初心者" },
    I00R: { slot: "鞋子", quality: "普通", speed: 40, attackSpeed: 20, set: "初心者" },
    I00S: { slot: "头盔", quality: "普通", damage: 15, mana: 30, set: "初心者" },
    I00T: { slot: "双手", quality: "普通", damage: 30, attackSpeed: 30 },
    I00U: { slot: "副手", quality: "普通", armor: 2, blockChance: 100, block: 8 },
    I00V: { slot: "副手", quality: "普通", damage: 15 },
    I00W: { slot: "主手", quality: "普通", mana: 40, manaRegenPct: 20 },
    I01N: { slot: "主手", quality: "高级", damage: 35, attackSpeed: 15, crit: 15, critDamage: 150 },
    I01O: {
        slot: "主手", quality: "高级", damage: 30, attackSpeed: 20, set: "裂创",
        procs: [
            { on: "attack", chance: 10, currentHp: 10, pair: "I01O" },
        ],
    },
    I01P: {
        slot: "副手", quality: "高级", damage: 20, attackSpeed: 15, set: "裂创",
        procs: [
            { on: "attack", chance: 10, currentHp: 10, pair: "I01O" },
        ],
    },
    I01Q: { slot: "副手", quality: "高级", damage: 25, attackSpeed: 10, crit: 15, critDamage: 150 },
    I01R: { slot: "头盔", quality: "高级", damage: 25, mana: 50, lifesteal: 10, set: "裂创" },
    I01S: { slot: "头盔", quality: "高级", damage: 20, mana: 40 },
    I01T: { slot: "主手", quality: "高级", damage: 45, cleave: 15 },
    I01U: { slot: "副手", quality: "高级", damage: 35, cleave: 15 },
    I01V: { slot: "双手", quality: "高级", damage: 80, attackSpeed: 35, arrows: 3 },
    I01W: { slot: "主手", quality: "高级", mana: 80, manaRegenPct: 30, auraManaRegen: 1 },
    I01X: { slot: "副手", quality: "高级", armor: 3, blockChance: 40, block: 25 },
    I01Y: { slot: "衣甲", quality: "高级", hp: 500, armor: 6 },
    I01Z: { slot: "饰品", quality: "高级", regen: 12, manaRegenPct: 25 },
    I020: { slot: "副手", quality: "高级", hp: 400, armor: 4, str: 10, set: "汉斯" },
    I022: { slot: "衣甲", quality: "高级", hp: 600, armor: 7, str: 15, set: "汉斯" },
    I023: { slot: "头盔", quality: "高级", damage: 25, mana: 50, str: 10, set: "汉斯" },
    I024: { slot: "鞋子", quality: "高级", speed: 50, attackSpeed: 25, str: 10, set: "汉斯" },
    I025: { slot: "饰品", quality: "高级", regen: 15, manaRegenPct: 30, str: 10, set: "汉斯" },
    I027: { slot: "饰品", quality: "稀有", regen: 18, manaRegenPct: 35, lifesteal: 10, spellLifesteal: 10, str: 12, agi: 12, int: 12, set: "贪婪" },
    I028: { slot: "头盔", quality: "稀有", damage: 30, mana: 60, str: 12, agi: 12, int: 12, set: "贪婪" },
    I029: { slot: "鞋子", quality: "稀有", speed: 60, attackSpeed: 30, str: 12, agi: 12, int: 12, set: "贪婪" },
    I02A: { slot: "饰品", quality: "稀有", regen: 18, manaRegenPct: 35, lifesteal: 10, spellLifesteal: 10, crit: 15, critDamage: 200, set: "赤色盐石" },
    I02B: { slot: "头盔", quality: "稀有", damage: 30, mana: 60, lifesteal: 15, set: "赤色盐石" },
    I02C: { slot: "鞋子", quality: "稀有", speed: 60, attackSpeed: 30, evasion: 15, set: "赤色盐石" },
    I02D: { slot: "衣甲", quality: "稀有", hp: 700, armor: 8, set: "赤色盐石", enemyAuraArmor: -15 },
    I02E: { slot: "双手", quality: "稀有", damage: 180, arrows: 4, set: "赤色盐石" },
    I02F: { slot: "双手", quality: "稀有", damage: 80, attackSpeed: 30, cleave: 35, set: "赤色盐石" },
    I02G: { slot: "主手", quality: "稀有", damage: 25, attackSpeed: 50, mana: 110, set: "剑与魔法" },
    I02H: { slot: "副手", quality: "稀有", manaRegenPct: 50, mana: 66, resist: 30, set: "剑与魔法" },
    I02I: { slot: "饰品", quality: "稀有", regen: 18, manaRegenPct: 35, agi: 15, lifesteal: 10, spellLifesteal: 10, set: "风之守护" },
    I02J: { slot: "鞋子", quality: "稀有", speed: 60, attackSpeed: 30, agi: 15, set: "风之守护" },
    I02K: { slot: "头盔", quality: "稀有", damage: 30, mana: 60, int: 15, set: "风之守护" },
    I02L: { slot: "衣甲", quality: "稀有", hp: 700, armor: 8, str: 15, set: "风之守护" },
    I02M: { slot: "主手", quality: "稀有", mana: 110, manaRegenPct: 40, int: 15, set: "风之守护" },
    I02N: { slot: "副手", quality: "稀有", armor: 5, str: 15, blockChance: 40, block: 38, set: "风之守护" },
    I02P: {
        slot: "双手", quality: "罕见", damage: 120, attackSpeed: 40,
        procs: [
            { on: "attack", chance: 30, str: 130, agi: 130, radius: 150, line: 800 },
        ],
    },
    I02R: { slot: "双手", quality: "罕见", damage: 120, attackSpeed: 40, arrows: 5 },
    I02S: { slot: "主手", quality: "罕见", mana: 150, manaRegenPct: 50 },
    I02T: {
        slot: "主手", quality: "罕见", damage: 50, attackSpeed: 35, set: "毒蛛",
        procs: [
            { on: "attack", chance: 15, radius: 300, str: 40, agi: 40, int: 40, pair: "I02T" },
        ],
    },
    I02U: { slot: "衣甲", quality: "罕见", hp: 950, armor: 10, set: "毒蛛", procs: [{ on: "hurt", chance: 10, radius: 300, str: 40, agi: 40, int: 40 }] },
    I02V: { slot: "饰品", quality: "罕见", regen: 23, manaRegenPct: 40, lifesteal: 15, spellLifesteal: 15, set: "毒蛛", poisonAmp: 15 },
    I02W: { slot: "鞋子", quality: "罕见", speed: 70, attackSpeed: 35, evasion: 20, set: "毒蛛", poisonAmp: 15 },
    I02X: {
        slot: "副手", quality: "罕见", damage: 30, attackSpeed: 25, set: "毒蛛",
        procs: [
            { on: "attack", chance: 15, radius: 300, str: 40, agi: 40, int: 40, pair: "I02T" },
        ],
    },
    I02Y: { slot: "头盔", quality: "罕见", damage: 40, mana: 80, set: "毒蛛", poisonAmp: 15 },
    I02Z: { slot: "主手", quality: "罕见", mana: 150, manaRegenPct: 50, set: "能量", procs: [{ on: "spell", mana: 150, radius: 600 }] },
    I030: { slot: "副手", quality: "罕见", armor: 6, int: 20, blockChance: 40, block: 50, set: "能量" },
    I031: { slot: "衣甲", quality: "罕见", hp: 950, armor: 10, int: 20, set: "能量" },
    I032: { slot: "头盔", quality: "罕见", damage: 40, mana: 80, int: 20, set: "能量" },
    I033: { slot: "饰品", quality: "罕见", regen: 23, manaRegenPct: 40, int: 20, lifesteal: 15, spellLifesteal: 15, set: "能量" },
    I034: { slot: "鞋子", quality: "罕见", speed: 70, attackSpeed: 35, int: 20, set: "能量" },

    // 高阶套装与武器
    I035: { slot: "主手", quality: "极品", mana: 200, manaRegenPct: 60, set: "幻璃" },
    I036: { slot: "衣甲", quality: "极品", hp: 1200, armor: 12, set: "幻璃", procs: [{ on: "hurt", chance: 100 / 14, healMana: 50, healChain: 4, radius: 800 }] },
    I037: { slot: "副手", quality: "极品", armor: 7, hp: 700, blockChance: 40, block: 75, set: "幻璃" },
    I038: { slot: "头盔", quality: "极品", damage: 40, mana: 100, set: "幻璃", procs: [{ on: "spell", chance: 50, healMana: 50, healChain: 4, radius: 800 }] },
    I039: { slot: "饰品", quality: "极品", regen: 30, manaRegenPct: 45, lifesteal: 20, spellLifesteal: 20, set: "幻璃" },
    I03A: { slot: "鞋子", quality: "极品", speed: 80, attackSpeed: 40, set: "幻璃", auraSpeed: 15, auraAttackSpeed: 15 },
    I03C: {
        slot: "主手", quality: "极品", damage: 80, attackSpeed: 30, mana: 100, lifesteal: 20, spellLifesteal: 20, set: "死亡领主",
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I03D: { slot: "副手", quality: "极品", armor: 7, blockChance: 40, block: 75, set: "死亡领主" },
    I03E: { slot: "主手", quality: "极品", damage: 100, attackSpeed: 25, cleave: 35, set: "死亡领主" },
    I03F: {
        slot: "衣甲", quality: "极品", hp: 1200, armor: 12, set: "死亡领主",
        procs: [
            { on: "tick", interval: 1, radius: 300, str: 50, agi: 50, int: 50 },
        ],
    },
    I03G: { slot: "头盔", quality: "极品", damage: 40, mana: 100, hp: 600, set: "死亡领主" },
    I03H: { slot: "饰品", quality: "极品", regen: 30, manaRegenPct: 45, lifesteal: 20, spellLifesteal: 20, set: "死亡领主", auraLifesteal: 15 },
    I03I: { slot: "鞋子", quality: "极品", speed: 80, attackSpeed: 40, set: "死亡领主", auraRegen: 20, auraSpeed: 15 },
    I03J: { slot: "双手", quality: "极品", damage: 160, attackSpeed: 50, arrows: 6 },
    I03K: { slot: "主手", quality: "极品", damage: 80, attackSpeed: 30, procs: [{ on: "attack", chance: 20, radius: 300, str: 150, agi: 150 }] },
    I03L: { slot: "副手", quality: "极品", damage: 60, attackSpeed: 35, outgoing: 30 },
    I03M: { slot: "双手", quality: "宝器", damage: 250, attackSpeed: 60, cleave: 50, set: "青龙" },
    I03N: { slot: "衣甲", quality: "宝器", hp: 1600, armor: 15, damage: 50, set: "青龙" },
    I03O: { slot: "头盔", quality: "宝器", damage: 115, mana: 130, set: "青龙" },
    I03P: { slot: "饰品", quality: "宝器", regen: 40, manaRegenPct: 50, damage: 50, lifesteal: 25, spellLifesteal: 25, set: "青龙" },
    I03R: {
        slot: "主手", quality: "宝器", damage: 80, attackSpeed: 60, crit: 15, critDamage: 300, set: "白虎",
        procs: [
            { on: "attack", chance: 15, radius: 375, pair: "I03R", dealt: 200 },
        ],
    },
    I03S: {
        slot: "副手", quality: "宝器", damage: 60, attackSpeed: 50, crit: 15, critDamage: 250, set: "白虎",
        procs: [
            { on: "attack", chance: 15, radius: 375, pair: "I03R", dealt: 200 },
        ],
    },
    I03T: { slot: "衣甲", quality: "宝器", hp: 1600, armor: 15, attackSpeed: 15, set: "白虎" },
    I03U: { slot: "头盔", quality: "宝器", damage: 65, mana: 130, attackSpeed: 15, set: "白虎" },
    I03V: { slot: "饰品", quality: "宝器", regen: 40, manaRegenPct: 50, attackSpeed: 15, lifesteal: 25, spellLifesteal: 25, set: "白虎" },
    I03W: { slot: "双手", quality: "宝器", damage: 250, attackSpeed: 60, mana: 240, arrows: 7, set: "朱雀" },
    I03X: { slot: "主手", quality: "宝器", mana: 340, manaRegenPct: 70, set: "朱雀" },
    I03Y: { slot: "副手", quality: "宝器", mana: 260, manaRegenPct: 50, set: "朱雀" },
    I03Z: { slot: "衣甲", quality: "宝器", hp: 1600, armor: 15, mana: 60, set: "朱雀" },
    I040: { slot: "饰品", quality: "宝器", regen: 40, manaRegenPct: 50, mana: 60, lifesteal: 25, spellLifesteal: 25, set: "朱雀" },
    I041: { slot: "头盔", quality: "宝器", damage: 65, mana: 190, set: "朱雀" },
    I042: { slot: "副手", quality: "宝器", armor: 8, hp: 800, blockChance: 40, block: 100, set: "玄武" },
    I043: { slot: "衣甲", quality: "宝器", hp: 2400, armor: 15, set: "玄武" },
    I044: { slot: "头盔", quality: "宝器", damage: 65, mana: 130, hp: 800, set: "玄武" },
    I045: { slot: "饰品", quality: "宝器", regen: 40, manaRegenPct: 50, hp: 600, lifesteal: 25, spellLifesteal: 25, set: "玄武" },
    I046: {
        slot: "双手", quality: "神器", mana: 620, manaRegenPct: 80, attackSpeed: 60,
        procs: [
            { on: "damage", chance: 12.5, mana: 180, radius: 150, minDamage: 0.1, interval: 0.11, line: 980, beams: 5 },
        ],
    },
    I047: {
        slot: "主手", quality: "神器", damage: 160, attackSpeed: 40, cleave: 35, crit: 15, critDamage: 250, set: "黄金破坏",
        procs: [
            { on: "attack", chance: 10, str: 220, agi: 220, int: 220, pair: "I047", purge: true, slow: 50, duration: 0.5 },
        ],
    },
    I048: {
        slot: "副手", quality: "神器", damage: 115, attackSpeed: 30, cleave: 25, crit: 15, critDamage: 250, set: "黄金破坏",
        procs: [
            { on: "attack", chance: 10, str: 220, agi: 220, int: 220, pair: "I047", purge: true, slow: 50, duration: 0.5 },
        ],
    },
    I049: { slot: "主手", quality: "神器", mana: 360, manaRegenPct: 80, manaPct: 30 },
    I04A: { slot: "双手", quality: "魔器", damage: 320, attackSpeed: 70, cleave: 70, mana: -300, killHeal: 8 },
    I04B: {
        slot: "主手", quality: "神器", damage: 180, attackSpeed: 35,
        procs: [
            { on: "attack", chance: 15, radius: 700, str: 200, agi: 200, pair: "I04B", chain: 10 },
        ],
    },
    I04C: {
        slot: "副手", quality: "神器", damage: 130, attackSpeed: 25,
        procs: [
            { on: "attack", chance: 15, radius: 700, str: 200, agi: 200, pair: "I04B", chain: 10 },
        ],
    },
    I04D: { slot: "主手", quality: "魔器", damage: 280, attackSpeed: 40, armor: -30, bash: 15, bashTime: 1, bashDamage: 1000 },
    I04E: { slot: "衣甲", quality: "魔器", hp: 2000, armor: 33, set: "黑凤凰" },
    I04F: { slot: "头盔", quality: "魔器", damage: 80, mana: 160, armor: 15, set: "黑凤凰" },
    I04G: { slot: "饰品", quality: "魔器", regen: 50, manaRegenPct: 55, armor: 15, lifesteal: 30, spellLifesteal: 30, set: "黑凤凰" },
    I04H: { slot: "主手", quality: "魔器", damage: 160, attackSpeed: 40, cleave: 35, baseDamagePct: 70, hp: 1600 },
    I04I: { slot: "副手", quality: "神器", damage: 115, attackSpeed: 30, int: 100, procs: [{ on: "spell", mana: 165, radius: 600 }] },
    I04J: { slot: "双手", quality: "神器", damage: 320, attackSpeed: 70, arrows: 8 },
    I04K: { slot: "饰品", quality: "神器", regen: 50, manaRegenPct: 55, damage: 60, lifesteal: 30, spellLifesteal: 30, set: "北落" },
    I04L: { slot: "头盔", quality: "神器", damage: 140, mana: 160, set: "北落" },
    I04M: { slot: "衣甲", quality: "神器", hp: 2000, armor: 18, damage: 60, set: "北落" },
    I04N: {
        slot: "副手", quality: "神器", damage: 175, attackSpeed: 30, evasion: 15, crit: 15, critDamage: 250, set: "北落",
        procs: [
            { on: "attack", chance: 20, radius: 375, pair: "I04N", dealt: 200 },
        ],
    },
    I04O: {
        slot: "主手", quality: "神器", damage: 220, attackSpeed: 40, evasion: 15, crit: 15, critDamage: 250, set: "北落",
        procs: [
            { on: "attack", chance: 20, radius: 375, pair: "I04N", dealt: 200 },
        ],
    },
    I04P: {
        slot: "主手", quality: "魔器", damage: 320, attackSpeed: -30, lifesteal: 50,
        procs: [
            { on: "attack", chance: 20, armorBreak: 100, duration: 2 },
        ],
    },
    I04Q: { slot: "衣甲", quality: "神器", hp: 1600, armor: 18, mana: 130, set: "法神" },
    I04R: { slot: "头盔", quality: "神器", damage: 80, mana: 290, set: "法神" },
    I04S: { slot: "饰品", quality: "神器", regen: 50, manaRegenPct: 55, mana: 130, lifesteal: 30, spellLifesteal: 30, set: "法神" },
    I04T: { slot: "衣甲", quality: "神器", hp: 2000, armor: 18, str: 50, set: "战神" },
    I04U: { slot: "头盔", quality: "神器", damage: 80, mana: 160, str: 50, set: "战神" },
    I04V: { slot: "饰品", quality: "神器", regen: 50, manaRegenPct: 55, str: 50, lifesteal: 30, spellLifesteal: 30, set: "战神" },
    I04W: { slot: "副手", quality: "神器", armor: 15, str: 100, blockChance: 40, block: 200 },
    I04X: { slot: "其他", quality: "神器", str: 30, agi: 30, int: 30 },

    // 翅膀、成长武器及各级强化
    I04Y: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 5, agi: 5, int: 5, damage: 27, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I04Z: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 15, agi: 5, int: 5, damage: 7, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I050: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 5, agi: 5, int: 15, damage: 7, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I051: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 5, agi: 5, int: 5, damage: 7, armor: 1, hp: 100, mana: 30, regen: 2, manaRegenPct: 3 },
    I052: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 5, agi: 15, int: 5, damage: 7, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I053: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 9, agi: 9, int: 9, damage: 7, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I054: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 50, str: 5, agi: 5, int: 5, damage: 7, armor: 1, hp: 100, mana: 10, regen: 2, manaRegenPct: 3 },
    I055: { slot: "鞋子", quality: "宝器", speed: 90, attackSpeed: 45, str: 5, agi: 5, int: 5, damage: 7, armor: 1, hp: 300, mana: 10, regen: 2, manaRegenPct: 3 },
    I056: { slot: "双手", quality: "稀有", damage: 100, attackSpeed: 30, mana: 200, manaRegenPct: 40, str: 5, agi: 5, int: 5, cleave: 30, arrows: 4 },
    I058: { slot: "双手", quality: "稀有", damage: 110, attackSpeed: 30, mana: 220, manaRegenPct: 40, str: 5, agi: 5, int: 5, cleave: 30, arrows: 4 },
    I059: { slot: "双手", quality: "稀有", damage: 120, attackSpeed: 35, mana: 240, manaRegenPct: 45, str: 15, agi: 15, int: 15, cleave: 30, arrows: 4 },
    I05A: { slot: "双手", quality: "罕见", damage: 130, attackSpeed: 40, mana: 260, manaRegenPct: 45, str: 20, agi: 20, int: 20, cleave: 35, arrows: 5 },
    I05B: { slot: "双手", quality: "罕见", damage: 140, attackSpeed: 40, mana: 280, manaRegenPct: 45, str: 25, agi: 25, int: 25, cleave: 35, lifesteal: 20, arrows: 5 },
    I05C: { slot: "双手", quality: "罕见", damage: 150, attackSpeed: 45, mana: 300, manaRegenPct: 50, str: 30, agi: 30, int: 30, cleave: 35, lifesteal: 20, arrows: 5 },
    I05D: { slot: "双手", quality: "罕见", damage: 160, attackSpeed: 48, mana: 320, manaRegenPct: 50, str: 35, agi: 35, int: 35, cleave: 40, lifesteal: 20, arrows: 6 },
    I05E: { slot: "双手", quality: "罕见", damage: 170, attackSpeed: 51, mana: 340, manaRegenPct: 55, str: 40, agi: 40, int: 40, cleave: 40, lifesteal: 20, crit: 10, critDamage: 200, arrows: 6 },
    I05F: { slot: "双手", quality: "宝器", damage: 180, attackSpeed: 54, mana: 360, manaRegenPct: 55, str: 45, agi: 45, int: 45, cleave: 45, lifesteal: 20, crit: 10, critDamage: 200, arrows: 7 },
    I05G: { slot: "双手", quality: "宝器", damage: 190, attackSpeed: 57, mana: 380, manaRegenPct: 55, str: 50, agi: 50, int: 50, cleave: 45, lifesteal: 20, crit: 10, critDamage: 200, bash: 10, bashTime: 1, arrows: 7 },
    I05H: { slot: "双手", quality: "神器", damage: 200, attackSpeed: 60, mana: 400, manaRegenPct: 60, str: 55, agi: 55, int: 55, cleave: 50, lifesteal: 20, crit: 10, critDamage: 200, bash: 10, bashTime: 1, arrows: 8 },
    I05I: { slot: "双手", quality: "神器", damage: 210, attackSpeed: 63, mana: 420, manaRegenPct: 60, str: 60, agi: 60, int: 60, cleave: 50, lifesteal: 20, crit: 10, critDamage: 200, bash: 10, bashTime: 1, arrows: 8 },
    I05J: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 30, agi: 10, int: 10, damage: 14, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I05K: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 45, agi: 15, int: 15, damage: 21, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I05L: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 60, agi: 20, int: 20, damage: 28, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I05M: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 75, agi: 25, int: 25, damage: 35, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I05N: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 90, agi: 30, int: 30, damage: 42, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I05O: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 105, agi: 35, int: 35, damage: 49, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I05P: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 120, agi: 40, int: 40, damage: 56, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I05Q: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 135, agi: 45, int: 45, damage: 63, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I05R: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 150, agi: 50, int: 50, damage: 70, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I05S: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 165, agi: 55, int: 55, damage: 77, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I05T: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 180, agi: 60, int: 60, damage: 84, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },
    I05U: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 10, agi: 30, int: 10, damage: 14, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I05V: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 15, agi: 45, int: 15, damage: 21, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I05W: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 20, agi: 60, int: 20, damage: 28, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I05X: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 25, agi: 75, int: 25, damage: 35, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I05Y: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 30, agi: 90, int: 30, damage: 42, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I05Z: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 35, agi: 105, int: 35, damage: 49, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I060: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 40, agi: 120, int: 40, damage: 56, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I061: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 45, agi: 135, int: 45, damage: 63, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I062: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 50, agi: 150, int: 50, damage: 70, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I063: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 55, agi: 165, int: 55, damage: 77, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I064: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 60, agi: 180, int: 60, damage: 84, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },
    I065: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 58, str: 10, agi: 10, int: 10, damage: 14, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I066: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 66, str: 15, agi: 15, int: 15, damage: 21, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I067: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 74, str: 20, agi: 20, int: 20, damage: 28, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I068: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 82, str: 25, agi: 25, int: 25, damage: 35, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I069: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 90, str: 30, agi: 30, int: 30, damage: 42, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I06A: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 98, str: 35, agi: 35, int: 35, damage: 49, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I06B: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 106, str: 40, agi: 40, int: 40, damage: 56, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I06C: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 114, str: 45, agi: 45, int: 45, damage: 63, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I06D: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 122, str: 50, agi: 50, int: 50, damage: 70, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I06E: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 129, str: 55, agi: 55, int: 55, damage: 77, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I06F: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 138, str: 60, agi: 60, int: 60, damage: 84, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },
    I06G: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 10, agi: 10, int: 10, damage: 54, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I06H: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 15, agi: 15, int: 15, damage: 81, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I06I: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 20, agi: 20, int: 20, damage: 108, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I06J: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 25, agi: 25, int: 25, damage: 135, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I06K: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 30, agi: 30, int: 30, damage: 162, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I06L: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 35, agi: 35, int: 35, damage: 189, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I06M: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 40, agi: 40, int: 40, damage: 216, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I06N: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 45, agi: 45, int: 45, damage: 243, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I06O: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 50, agi: 50, int: 50, damage: 270, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I06P: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 55, agi: 55, int: 55, damage: 297, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I06Q: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 60, agi: 60, int: 60, damage: 334, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },
    I06R: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 10, agi: 10, int: 30, damage: 14, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I06S: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 15, agi: 15, int: 45, damage: 21, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I06T: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 20, agi: 20, int: 60, damage: 28, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I06U: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 25, agi: 25, int: 75, damage: 35, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I06V: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 30, agi: 30, int: 90, damage: 42, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I06W: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 35, agi: 35, int: 105, damage: 49, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I06X: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 40, agi: 40, int: 120, damage: 56, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I06Y: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 45, agi: 45, int: 135, damage: 63, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I06Z: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 50, agi: 50, int: 150, damage: 70, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I070: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 55, agi: 55, int: 165, damage: 77, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I071: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 60, agi: 60, int: 180, damage: 84, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },
    I072: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 10, agi: 10, int: 10, damage: 14, armor: 2, hp: 600, mana: 20, regen: 4, manaRegenPct: 6 },
    I073: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 15, agi: 15, int: 15, damage: 21, armor: 3, hp: 900, mana: 30, regen: 6, manaRegenPct: 9 },
    I074: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 20, agi: 20, int: 20, damage: 28, armor: 4, hp: 1200, mana: 40, regen: 8, manaRegenPct: 12 },
    I075: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 25, agi: 25, int: 25, damage: 35, armor: 5, hp: 1500, mana: 50, regen: 10, manaRegenPct: 15 },
    I076: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 30, agi: 30, int: 30, damage: 42, armor: 6, hp: 1800, mana: 60, regen: 12, manaRegenPct: 18 },
    I077: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 35, agi: 35, int: 35, damage: 49, armor: 7, hp: 2100, mana: 70, regen: 14, manaRegenPct: 21 },
    I078: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 40, agi: 40, int: 40, damage: 56, armor: 8, hp: 2400, mana: 80, regen: 16, manaRegenPct: 24 },
    I079: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 45, agi: 45, int: 45, damage: 63, armor: 9, hp: 2700, mana: 90, regen: 18, manaRegenPct: 27 },
    I07A: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 50, agi: 50, int: 50, damage: 70, armor: 10, hp: 3000, mana: 100, regen: 20, manaRegenPct: 30 },
    I07B: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 55, agi: 55, int: 55, damage: 77, armor: 11, hp: 3300, mana: 110, regen: 22, manaRegenPct: 33 },
    I07C: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 60, agi: 60, int: 60, damage: 84, armor: 12, hp: 3600, mana: 120, regen: 23, manaRegenPct: 35 },
    I07D: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 10, agi: 10, int: 10, damage: 14, armor: 2, hp: 200, mana: 60, regen: 4, manaRegenPct: 6 },
    I07E: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 15, agi: 15, int: 15, damage: 21, armor: 3, hp: 300, mana: 90, regen: 6, manaRegenPct: 9 },
    I07F: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 20, agi: 20, int: 20, damage: 28, armor: 4, hp: 400, mana: 120, regen: 8, manaRegenPct: 12 },
    I07G: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 25, agi: 25, int: 25, damage: 35, armor: 5, hp: 500, mana: 150, regen: 10, manaRegenPct: 15 },
    I07H: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 30, agi: 30, int: 30, damage: 42, armor: 6, hp: 600, mana: 180, regen: 12, manaRegenPct: 18 },
    I07I: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 35, agi: 35, int: 35, damage: 49, armor: 7, hp: 700, mana: 210, regen: 14, manaRegenPct: 21 },
    I07J: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 40, agi: 40, int: 40, damage: 56, armor: 8, hp: 800, mana: 240, regen: 16, manaRegenPct: 24 },
    I07K: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 45, agi: 45, int: 45, damage: 63, armor: 9, hp: 900, mana: 270, regen: 18, manaRegenPct: 27 },
    I07L: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 50, agi: 50, int: 50, damage: 70, armor: 10, hp: 1000, mana: 300, regen: 20, manaRegenPct: 30 },
    I07M: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 55, agi: 55, int: 55, damage: 77, armor: 11, hp: 1100, mana: 330, regen: 22, manaRegenPct: 33 },
    I07N: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 60, agi: 60, int: 60, damage: 84, armor: 12, hp: 1200, mana: 360, regen: 23, manaRegenPct: 35 },
    I07O: { slot: "鞋子", quality: "宝器", speed: 100, attackSpeed: 48, str: 18, agi: 18, int: 18, damage: 14, armor: 2, hp: 200, mana: 20, regen: 4, manaRegenPct: 6 },
    I07P: { slot: "鞋子", quality: "宝器", speed: 110, attackSpeed: 51, str: 27, agi: 27, int: 27, damage: 21, armor: 3, hp: 300, mana: 30, regen: 6, manaRegenPct: 9 },
    I07Q: { slot: "鞋子", quality: "宝器", speed: 120, attackSpeed: 54, str: 36, agi: 36, int: 36, damage: 28, armor: 4, hp: 400, mana: 40, regen: 8, manaRegenPct: 12 },
    I07R: { slot: "鞋子", quality: "宝器", speed: 130, attackSpeed: 57, str: 45, agi: 45, int: 45, damage: 35, armor: 5, hp: 500, mana: 50, regen: 10, manaRegenPct: 15 },
    I07S: { slot: "鞋子", quality: "宝器", speed: 140, attackSpeed: 60, str: 54, agi: 54, int: 54, damage: 42, armor: 6, hp: 600, mana: 60, regen: 12, manaRegenPct: 18 },
    I07T: { slot: "鞋子", quality: "宝器", speed: 150, attackSpeed: 63, str: 63, agi: 63, int: 63, damage: 49, armor: 7, hp: 700, mana: 70, regen: 14, manaRegenPct: 21 },
    I07U: { slot: "鞋子", quality: "宝器", speed: 160, attackSpeed: 66, str: 72, agi: 72, int: 72, damage: 56, armor: 8, hp: 800, mana: 80, regen: 16, manaRegenPct: 24 },
    I07V: { slot: "鞋子", quality: "宝器", speed: 170, attackSpeed: 69, str: 81, agi: 81, int: 81, damage: 63, armor: 9, hp: 900, mana: 90, regen: 18, manaRegenPct: 27 },
    I07W: { slot: "鞋子", quality: "宝器", speed: 180, attackSpeed: 72, str: 90, agi: 90, int: 90, damage: 70, armor: 10, hp: 1000, mana: 100, regen: 20, manaRegenPct: 30 },
    I07X: { slot: "鞋子", quality: "神器", speed: 190, attackSpeed: 75, str: 99, agi: 99, int: 99, damage: 77, armor: 11, hp: 1100, mana: 110, regen: 22, manaRegenPct: 33 },
    I07Y: { slot: "鞋子", quality: "神器", speed: 200, attackSpeed: 78, str: 108, agi: 108, int: 108, damage: 84, armor: 12, hp: 1200, mana: 120, regen: 23, manaRegenPct: 35 },

    // 节庆、成长装备与魂器
    I09I: { slot: "主手", quality: "稀有", damage: 60, attackSpeed: 30, set: "华雄" },
    I09J: { slot: "副手", quality: "稀有", damage: 40, attackSpeed: 20, set: "华雄" },
    I09K: {
        slot: "衣甲", quality: "稀有", hp: 800, armor: 15, reflect: 15,
        procs: [
            { on: "hurt", chance: 100 / 7, radius: 450, str: 30, agi: 30, int: 30 },
        ],
    },
    I09M: { slot: "衣甲", quality: "节庆", hp: 1000, str: 40, agi: 40, int: 40, set: "新年" },
    I09N: { slot: "头盔", quality: "节庆", armor: 20, str: 45, agi: 45, int: 45, set: "新年" },
    I09O: { slot: "饰品", quality: "节庆", regenPct: 1, str: 35, agi: 35, int: 35, set: "新年" },
    I09P: { slot: "鞋子", quality: "节庆", speedPct: 15, str: 40, agi: 40, int: 40, set: "新年" },
    I09S: { slot: "衣甲", quality: "普通", hp: 400, armor: 5, set: "初学者" },
    I09T: { slot: "饰品", quality: "普通", regen: 9, manaRegenPct: 20, set: "初学者" },
    I09U: { slot: "鞋子", quality: "普通", speed: 40, attackSpeed: 20, set: "初学者" },
    I09V: { slot: "头盔", quality: "普通", damage: 15, mana: 30, set: "初学者" },
    I09W: { slot: "其他", quality: "成就", str: 18, agi: 18, int: 18, goldPct: 20 },
    I0A0: { slot: "主手", quality: "罕见", damage: 50, attackSpeed: 35, set: "倚天青虹" },
    I0A1: { slot: "副手", quality: "罕见", damage: 50, attackSpeed: 25, set: "倚天青虹" },
    I0A2: {
        slot: "双手", quality: "稀有", damage: 100, attackSpeed: 30, cleave: 40, str: 50, requireStr: 150,
        procs: [
            { on: "attack", chance: 25, str: 150, heal: 100 },
        ],
    },
    I0A3: {
        slot: "双手", quality: "极品", damage: 200, attackSpeed: 45, cleave: 50, str: 100, requireStr: 300,
        procs: [
            { on: "attack", chance: 25, str: 150, heal: 100 },
        ],
    },
    I0A4: {
        slot: "双手", quality: "神器", damage: 400, attackSpeed: 60, cleave: 60, str: 200, requireStr: 1000,
        procs: [
            { on: "attack", chance: 25, str: 150, heal: 100 },
        ],
    },
    I0A5: { slot: "其他", quality: "特殊", procs: [{ on: "tick", interval: 0.5, single: true, radius: 600, damage: 15 }] },
    I0A6: { slot: "衣甲", quality: "魂器", hp: 3000, armor: 20, str: 100 },
    I0A7: {
        slot: "副手", quality: "极品", mana: 150, manaRegenPct: 50, int: 100, requireInt: 200,
        procs: [
            {
                on: "tick", interval: 1, radius: 600, mana: 40, hero: "U003",
                heroProc: { on: "tick", interval: 1, radius: 600, mana: 10 },
            },
        ],
    },
    I0A8: { slot: "副手", quality: "魂器", armor: 18, mana: 300, blockChance: 30, block: 1000, procs: [{ on: "hurt", chance: 25, mana: 20 }] },
    I0A9: { slot: "主手", quality: "魂器", mana: 500, manaRegenPct: 100, attackSpeed: 50, procs: [{ on: "attack", radius: 350, mana: 25 }] },
    I0AA: { slot: "副手", quality: "魂器", armor: 18, hp: 1500, blockChance: 30, block: 1000, procs: [{ on: "hurt", chance: 25, str: 50 }] },
    I0AB: {
        slot: "主手", quality: "魂器", damage: 300, attackSpeed: 50, lifesteal: 25, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", chance: 25, str: 100, agi: 100, radius: 320, pair: "I0AB" },
        ],
    },
    I0AC: {
        slot: "副手", quality: "魂器", damage: 200, attackSpeed: 40, lifesteal: 20, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", chance: 25, str: 100, agi: 100, radius: 320, pair: "I0AB" },
        ],
    },
    I0AD: {
        slot: "双手", quality: "魂器", damage: 500, attackSpeed: 80, arrows: 9,
        procs: [
            { on: "damage", chance: 100 / 12, agi: 200, armorBreak: 150, minDamage: 0.1, interval: 0.11, knockback: 300, duration: 2.5 },
        ],
    },
    I0AE: {
        slot: "双手", quality: "魂器", damage: 1000, cleave: 85, str: 200,
        procs: [
            { on: "attack", chance: 10, str: 300, radius: 330, stun: 1, centerSelf: true },
        ],
    },
    I0AF: {
        slot: "双手", quality: "魂器", mana: 800, attackSpeed: 80, int: 200,
        procs: [
            { on: "tick", interval: 0.5, radius: 600, int: 50 },
        ],
    },
    I0AG: { slot: "其他", quality: "魂器", str: 40, agi: 40, int: 40 },
    I0AH: { slot: "衣甲", quality: "魂器", hp: 3000, armor: 20, int: 100 },
    I0AI: { slot: "衣甲", quality: "魂器", hp: 3000, armor: 20, agi: 100 },
    I0AJ: { slot: "头盔", quality: "魂器", damage: 100, mana: 200, str: 50, agi: 50, int: 50 },
    I0AK: { slot: "头盔", quality: "魂器", damage: 100, mana: 200, attackSpeed: 35 },
    I0AL: { slot: "头盔", quality: "魂器", damage: 100, mana: 200, regen: 100 },
    I0AM: { slot: "饰品", quality: "魂器", regen: 80, manaRegenPct: 60, mana: 200, lifesteal: 35, spellLifesteal: 35 },
    I0AN: { slot: "饰品", quality: "魂器", regen: 80, manaRegenPct: 60, damage: 150, lifesteal: 35, spellLifesteal: 35 },
    I0AO: { slot: "饰品", quality: "魂器", regen: 80, manaRegenPct: 60, hp: 2000, lifesteal: 35, spellLifesteal: 35 },
    I0AR: {
        slot: "双手", quality: "魂器", damage: 1000, attackSpeed: 120, arrows: 9,
        procs: [
            { on: "damage", chance: 100 / 12, agi: 200, armorBreak: 150, minDamage: 0.1, interval: 0.11, knockback: 300, duration: 2.5 },
        ],
    },
    I0AS: { slot: "主手", quality: "魂器", mana: 1000, manaRegenPct: 130, attackSpeed: 80, procs: [{ on: "attack", radius: 350, mana: 25 }] },
    I0AT: {
        slot: "双手", quality: "魂器", mana: 1600, attackSpeed: 120, int: 400,
        procs: [
            { on: "tick", interval: 0.5, radius: 600, int: 50 },
        ],
    },
    I0AU: {
        slot: "双手", quality: "魂器", damage: 2000, cleave: 100, str: 400,
        procs: [
            { on: "attack", chance: 10, str: 300, radius: 330, stun: 1, centerSelf: true },
        ],
    },
    I0AV: {
        slot: "主手", quality: "魂器", damage: 600, attackSpeed: 80, lifesteal: 30, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", chance: 25, str: 100, agi: 100, radius: 320, pair: "I0AB" },
        ],
    },
    I0AW: {
        slot: "副手", quality: "魂器", damage: 400, attackSpeed: 70, lifesteal: 25, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", chance: 25, str: 100, agi: 100, radius: 320, pair: "I0AB" },
        ],
    },
    I0AX: { slot: "副手", quality: "魂器", armor: 25, mana: 600, blockChance: 30, block: 2000, procs: [{ on: "hurt", chance: 25, mana: 20 }] },
    I0AY: { slot: "副手", quality: "魂器", armor: 25, hp: 3000, blockChance: 30, block: 2000, procs: [{ on: "hurt", chance: 25, str: 50 }] },
    I0AZ: { slot: "衣甲", quality: "魂器", hp: 6000, armor: 30, str: 200 },
    I0B0: { slot: "衣甲", quality: "魂器", hp: 6000, armor: 30, agi: 200 },
    I0B1: { slot: "衣甲", quality: "魂器", hp: 6000, armor: 30, int: 200 },
    I0B2: { slot: "头盔", quality: "魂器", damage: 200, mana: 400, str: 100, agi: 100, int: 100, resist: 30 },
    I0B3: { slot: "头盔", quality: "魂器", damage: 200, mana: 400, attackSpeed: 70, resist: 30 },
    I0B4: { slot: "头盔", quality: "魂器", damage: 200, mana: 400, regen: 200, resist: 30 },
    I0B5: { slot: "其他", quality: "魂器", str: 80, agi: 80, int: 80 },
    I0B6: { slot: "饰品", quality: "魂器", regen: 160, manaRegenPct: 80, damage: 300, evasion: 35, lifesteal: 40, spellLifesteal: 40 },
    I0B7: { slot: "饰品", quality: "魂器", regen: 160, manaRegenPct: 80, hp: 4000, evasion: 35, lifesteal: 40, spellLifesteal: 40 },
    I0B8: { slot: "饰品", quality: "魂器", regen: 160, manaRegenPct: 80, mana: 400, evasion: 35, lifesteal: 40, spellLifesteal: 40 },
    I0BC: {
        slot: "其他", quality: "特殊", str: 12, agi: 12, int: 12,
        procs: [
            { on: "tick", interval: 0.5, single: true, radius: 600, str: 22, agi: 22, int: 22 },
        ],
    },
    I0BD: {
        slot: "其他", quality: "特殊", str: 20, agi: 20, int: 20,
        procs: [
            { on: "tick", interval: 0.5, single: true, radius: 600, str: 25, agi: 25, int: 25 },
        ],
    },
    I0BE: {
        slot: "其他", quality: "特殊", str: 30, agi: 30, int: 30,
        procs: [
            { on: "tick", interval: 0.5, single: true, radius: 600, str: 28, agi: 28, int: 28 },
        ],
    },

    // 禁器与衍生装备
    I0BL: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, str: 150, agi: 150, int: 150, arrows: 10,
        procs: [
            {
                on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, str: 100, agi: 100, int: 100, hero: "N018",
                heroProc: { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, str: 30, agi: 30, int: 30 },
            },
        ],
    },
    I0BM: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, cleave: 70, str: 300, requireStr: 1500,
        procs: [
            {
                on: "attack", chance: 25, str: 300, radius: 325, centerSelf: true, slow: 40, duration: 3, hero: "N019",
                heroProc: { on: "attack", chance: 25, str: 30, radius: 325, centerSelf: true, slow: 40, duration: 3 },
            },
        ],
    },
    I0BN: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, cleave: 70, agi: 300, requireAgi: 1500,
        procs: [
            {
                on: "attack", chance: 20, agi: 300, weaken: 150, duration: 3, hero: "U00K",
                heroProc: { on: "attack", chance: 20, agi: 75, weaken: 150, duration: 3 },
            },
        ],
    },
    I0BO: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, cleave: 70, str: 150, agi: 150, int: 150,
        procs: [
            {
                on: "attack", chance: 30, radius: 400, str: 150, agi: 150, int: 150, centerSelf: true, hero: "O00D",
                heroProc: { on: "attack", chance: 30, radius: 400, str: 30, agi: 30, int: 30, centerSelf: true },
            },
        ],
    },
    I0BP: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, cleave: 70, agi: 300, requireAgi: 1500,
        procs: [
            {
                on: "attack", chance: 25, agi: 300, stun: 0.5, hero: "H012",
                heroProc: { on: "attack", chance: 25, agi: 50, stun: 0.5 },
            },
        ],
    },
    I0BQ: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, cleave: 70, str: 300, requireStr: 1500,
        procs: [
            {
                on: "attack", chance: 25, str: 200, heal: 100, hero: "O005",
                heroProc: { on: "attack", chance: 25, str: 25, heal: 100 },
            },
        ],
    },
    I0BS: { slot: "饰品", quality: "禁器", regen: 120, manaRegenPct: 70, ignoreArmor: 100 / 7, lifesteal: 40, spellLifesteal: 40 },
    I0BT: { slot: "饰品", quality: "禁器", regen: 120, manaRegenPct: 70, hp: 4000, lifesteal: 40, spellLifesteal: 40 },
    I0BU: { slot: "饰品", quality: "禁器", regen: 120, manaRegenPct: 70, mana: 400, lifesteal: 40, spellLifesteal: 40 },
    I0BV: { slot: "衣甲", quality: "禁器", hp: 5000, armor: 25, evasion: 25, str: 150 },
    I0BW: { slot: "衣甲", quality: "禁器", hp: 5000, armor: 25, evasion: 25, agi: 150 },
    I0BX: { slot: "衣甲", quality: "禁器", hp: 5000, armor: 25, evasion: 25, int: 150 },
    I0BY: { slot: "衣甲", quality: "禁器", hp: 5000, armor: 25, evasion: 25, str: 80, agi: 80, int: 80 },
    I0BZ: { slot: "头盔", quality: "禁器", damage: 150, mana: 300, resist: 30, crit: 10, critDamage: 350 },
    I0C0: { slot: "头盔", quality: "禁器", damage: 150, mana: 300, resist: 30, procs: [{ on: "attack", chance: 30, bonusMana: 500, duration: 2 }] },
    I0C1: { slot: "头盔", quality: "禁器", damage: 150, mana: 300, resist: 30, procs: [{ on: "hurt", chance: 20, healHp: 3 }] },
    I0C2: {
        slot: "双手", quality: "禁器", mana: 1200, manaRegenPct: 120, attackSpeed: 90, manaPerInt: 1,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 220, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0C3: { slot: "副手", quality: "禁器", hp: 3000, regen: 160, blockChance: 30, block: 2000 },
    I0C4: { slot: "主手", quality: "禁器", damage: 500, attackSpeed: 60, cleave: 45, crit: 15, critDamage: 350, execute: 10 },
    I0C5: { slot: "副手", quality: "禁器", damage: 300, attackSpeed: 50, lifesteal: 25, evasion: 30, execute: 7 },
    I0C6: {
        slot: "双手", quality: "禁器", damage: 750, attackSpeed: 90, str: 180, agi: 180, arrows: 10,
        procs: [
            { on: "damage", chance: 100 / 7, agi: 225, str: 225, minDamage: 0.1 },
        ],
    },
    I0C8: { slot: "饰品", quality: "劣质", str: 11, agi: 11, int: 11, damage: 11, mana: 11 },
    I0C9: { slot: "头盔", quality: "精品", damage: 10, mana: 20, procs: [{ on: "tick", interval: 1, radius: 225, damage: 50 }] },
    I0CA: { slot: "主手", quality: "禁器", damage: 1000, attackSpeed: 80, cleave: 50, crit: 15, critDamage: 350, execute: 15 },
    I0CB: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, cleave: 70, agi: 600, requireAgi: 2000,
        procs: [
            {
                on: "attack", chance: 20, agi: 300, weaken: 150, duration: 3, hero: "U00K",
                heroProc: { on: "attack", chance: 20, agi: 75, weaken: 150, duration: 3 },
            },
        ],
    },
    I0CC: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, cleave: 70, agi: 600, requireAgi: 2000,
        procs: [
            {
                on: "attack", chance: 25, agi: 300, stun: 0.5, hero: "H012",
                heroProc: { on: "attack", chance: 25, agi: 50, stun: 0.5 },
            },
        ],
    },
    I0CD: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, arrows: 10,
        procs: [
            {
                on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, str: 100, agi: 100, int: 100, hero: "N018",
                heroProc: { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, str: 30, agi: 30, int: 30 },
            },
        ],
    },
    I0CE: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, cleave: 70, str: 300, agi: 300, int: 300,
        procs: [
            {
                on: "attack", chance: 30, radius: 400, str: 150, agi: 150, int: 150, centerSelf: true, hero: "O00D",
                heroProc: { on: "attack", chance: 30, radius: 400, str: 30, agi: 30, int: 30, centerSelf: true },
            },
        ],
    },
    I0CF: {
        slot: "双手", quality: "禁器", mana: 2400, manaRegenPct: 150, attackSpeed: 110, manaPerInt: 1,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 220, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0CG: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, cleave: 70, str: 600, requireStr: 2000,
        procs: [
            {
                on: "attack", chance: 25, str: 200, heal: 100, hero: "O005",
                heroProc: { on: "attack", chance: 25, str: 25, heal: 100 },
            },
        ],
    },
    I0CH: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, cleave: 70, str: 600, requireStr: 2000,
        procs: [
            {
                on: "attack", chance: 25, str: 300, radius: 325, centerSelf: true, slow: 40, duration: 3, hero: "N019",
                heroProc: { on: "attack", chance: 25, str: 30, radius: 325, centerSelf: true, slow: 40, duration: 3 },
            },
        ],
    },
    I0CI: {
        slot: "双手", quality: "禁器", damage: 1500, attackSpeed: 110, str: 360, agi: 360, arrows: 10,
        procs: [
            { on: "damage", chance: 100 / 7, agi: 225, str: 225, minDamage: 0.1 },
        ],
    },
    I0CJ: { slot: "衣甲", quality: "禁器", hp: 10000, armor: 40, evasion: 40, str: 300 },
    I0CK: { slot: "衣甲", quality: "禁器", hp: 10000, armor: 40, evasion: 40, agi: 300 },
    I0CL: { slot: "衣甲", quality: "禁器", hp: 10000, armor: 40, evasion: 40, int: 300 },
    I0CM: { slot: "衣甲", quality: "禁器", hp: 10000, armor: 40, evasion: 40, str: 160, agi: 160, int: 160 },
    I0CN: { slot: "副手", quality: "禁器", hp: 6000, regen: 300, blockChance: 30, block: 4000 },
    I0CO: { slot: "副手", quality: "禁器", damage: 600, attackSpeed: 70, lifesteal: 30, evasion: 40, execute: 11 },
    I0CP: { slot: "头盔", quality: "禁器", damage: 300, mana: 600, resist: 40, procs: [{ on: "hurt", chance: 20, healHp: 5 }] },
    I0CQ: { slot: "头盔", quality: "禁器", damage: 300, mana: 600, resist: 40, procs: [{ on: "attack", chance: 30, bonusMana: 1000, duration: 2 }] },
    I0CR: { slot: "头盔", quality: "禁器", damage: 300, mana: 600, resist: 40, crit: 10, critDamage: 400 },
    I0CS: { slot: "饰品", quality: "禁器", regen: 240, manaRegenPct: 100, hp: 8000, lifesteal: 45, spellLifesteal: 45 },
    I0CT: { slot: "饰品", quality: "禁器", regen: 240, manaRegenPct: 100, mana: 800, lifesteal: 45, spellLifesteal: 45 },
    I0CU: { slot: "饰品", quality: "禁器", regen: 240, manaRegenPct: 100, ignoreArmor: 20, lifesteal: 45, spellLifesteal: 45 },
    I0CX: {
        slot: "主手", quality: "专属", damage: 40, attackSpeed: 30, mana: 50, resist: 30,
        procs: [
            { on: "attack", radius: 300, str: 10, agi: 10, int: 10 },
        ],
    },
    I0CY: {
        slot: "主手", quality: "专属", damage: 80, attackSpeed: 30, mana: 100, resist: 30,
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I0CZ: {
        slot: "其他", quality: "特殊", str: 55, agi: 55, int: 55,
        procs: [
            { on: "tick", interval: 0.5, single: true, radius: 600, str: 30, agi: 30, int: 30 },
        ],
    },
    I0D1: {
        slot: "双手", quality: "圣器", damage: 200, attackSpeed: 50, mana: 200, resist: 30, lifesteal: 20, spellLifesteal: 20,
        procs: [
            { on: "attack", radius: 300, str: 35, agi: 35, int: 35 },
        ],
    },

    // 符石、专属装备与强化阶段
    I0DN: { slot: "符石", quality: "E级" },
    I0DO: { slot: "符石", quality: "E级", respawnReduction: 3 },
    I0DP: {
        slot: "符石", quality: "SS级",
        procs: [
            { on: "attack", chance: 15, radius: 300, str: 100, agi: 125, int: 150, line: 800, startRadius: 100 },
        ],
    },
    I0DQ: { slot: "符石", quality: "F级", evasion: 15, crit: 15, critDamage: 200 },
    I0DR: { slot: "符石", quality: "F级" },
    I0DS: { slot: "符石", quality: "E级", damage: 100, hp: 200 },
    I0DT: { slot: "符石", quality: "D级", bash: 30, bashTime: 0.1, bashDamage: 200 },
    I0DU: { slot: "符石", quality: "D级" },
    I0DV: { slot: "符石", quality: "C级", hp: 1000, armor: 20 },
    I0DW: { slot: "符石", quality: "B级", attackSpeed: 40, agi: 50 },
    I0DX: { slot: "符石", quality: "A级", str: 70, agi: 70, int: 70, mana: 200 },
    I0DY: {
        slot: "双手", quality: "超圣器", damage: 1000, attackSpeed: 100, mana: 1000, resist: 40, lifesteal: 25, spellLifesteal: 25,
        procs: [
            { on: "attack", radius: 300, str: 50, agi: 50, int: 50 },
        ],
    },
    I0DZ: {
        slot: "副手", quality: "神器", mana: 300, manaRegenPct: 100, int: 200, requireInt: 1000,
        procs: [
            {
                on: "tick", interval: 1, radius: 600, mana: 100, targetHp: 2, hero: "U003",
                heroProc: { on: "tick", interval: 1, radius: 600, mana: 10 },
            },
        ],
    },
    I0E2: { slot: "符石", quality: "SSS级", str: 33, agi: 33, int: 33, goldPct: 20, procs: [{ on: "attack", gold: 2 }] },
    I0E3: { slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, agi: 30, cleave: 30, lifesteal: 15 },
    I0E4: { slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, agi: 100, cleave: 40, lifesteal: 30, crit: 15, critDamage: 300 },
    I0E5: { slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, agi: 300, cleave: 50, lifesteal: 40, crit: 15, critDamage: 350, bash: 20, bashTime: 0.2, bashDamage: 4000 },
    I0E6: { slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, agi: 600, cleave: 70, lifesteal: 50, crit: 15, critDamage: 350, bash: 20, bashTime: 0.2, bashDamage: 4000 },
    I0E7: {
        slot: "双手", quality: "专属", attackSpeed: 30, int: 30, mana: 60, resist: 25,
        procs: [
            { on: "tick", interval: 0.8, radius: 600, mana: 25 },
        ],
    },
    I0E8: {
        slot: "双手", quality: "专属", attackSpeed: 40, int: 100, mana: 200, resist: 30, manaPct: 30,
        procs: [
            { on: "tick", interval: 0.8, radius: 600, mana: 50 },
        ],
    },
    I0E9: {
        slot: "双手", quality: "专属", attackSpeed: 70, int: 300, mana: 600, resist: 35, manaPct: 40, lifesteal: 20, spellLifesteal: 20,
        procs: [
            { on: "tick", interval: 0.8, radius: 600, mana: 80 },
        ],
    },
    I0EA: {
        slot: "双手", quality: "专属", attackSpeed: 100, int: 600, mana: 1200, resist: 40, manaPct: 50, lifesteal: 25, spellLifesteal: 25,
        procs: [
            { on: "tick", interval: 0.8, radius: 600, mana: 110, targetHp: 2 },
        ],
    },
    I0EB: { slot: "符石", quality: "SSS级", agi: 50, hp: 1000 },
    I0EC: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, agi: 30, resist: 25, lifesteal: 15, arrows: 3,
        procs: [
            { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, agi: 50 },
        ],
    },
    I0ED: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, agi: 100, resist: 30, lifesteal: 25, arrows: 5,
        procs: [
            { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, agi: 100 },
        ],
    },
    I0EE: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, agi: 300, resist: 35, lifesteal: 30, arrows: 8,
        procs: [
            { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, agi: 200 },
        ],
    },
    I0EF: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, agi: 600, resist: 40, lifesteal: 40, arrows: 10,
        procs: [
            { on: "attack", chance: 100 / 7, rain: 7, radius: 200, duration: 3, agi: 300 },
        ],
    },
    I0EG: { slot: "符石", quality: "S级", str: 170, damage: 340 },
    I0EH: { slot: "符石", quality: "S级", int: 200, mana: 300 },
    I0EI: { slot: "符石", quality: "S级", agi: 180, attackSpeed: 50 },
    I0EJ: { slot: "符石", quality: "S级", hp: 3500, armor: 35 },
    I0EK: { slot: "符石", quality: "SSS级", str: 500, agi: 500, int: 500, attackSpeed: -500 },
    I0EN: {
        slot: "符石", quality: "SSS级", str: 33, agi: 33, int: 33, mana: 50, resist: 25, reduction: 20,
        procs: [
            { on: "attack", chance: 100 / 6, radius: 500, mana: 100, healHp: 10, str: 100, agi: 100, int: 100, centerSelf: true },
        ],
    },
    I0EO: { slot: "其他", quality: "专属", str: 12, agi: 12, int: 12, hp: 500, hpPerRebirth: 2000, hpPerLevel: 20 },
    I0EP: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, lifesteal: 15, resist: 25,
        procs: [
            { on: "attack", radius: 300, str: 10, agi: 10, int: 10 },
        ],
    },
    I0EQ: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, lifesteal: 25, resist: 30, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I0ER: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, lifesteal: 30, resist: 35, crit: 15, critDamage: 350, bash: 15, bashTime: 1, bashDamage: 1000,
        procs: [
            { on: "attack", radius: 300, str: 35, agi: 35, int: 35 },
        ],
    },
    I0ES: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, lifesteal: 40, resist: 40, crit: 15, critDamage: 400, bash: 15, bashTime: 1, bashDamage: 1000,
        procs: [
            { on: "attack", radius: 300, str: 50, agi: 50, int: 50 },
        ],
    },
    I0ET: { slot: "符石", quality: "SSS级", agi: 50, lifesteal: 15, spellLifesteal: 15, bossDamage: 40 },
    I0EU: { slot: "双手", quality: "专属", lancerW: 5, damage: 50, attackSpeed: 30, lifesteal: 20, agi: 30, bash: 5, bashTime: 1 },
    I0EV: { slot: "双手", quality: "专属", lancerW: 5, lancerE: 3, damage: 200, attackSpeed: 40, lifesteal: 30, agi: 100, bash: 5, bashTime: 1 },
    I0EW: { slot: "双手", quality: "专属", lancerW: 5, lancerE: 4, damage: 750, attackSpeed: 75, lifesteal: 40, agi: 300, evasion: 35, bash: 5, bashTime: 1 },
    I0EX: { slot: "双手", quality: "专属", lancerW: 5, lancerE: 5, damage: 1500, attackSpeed: 110, lifesteal: 50, agi: 600, evasion: 50, bash: 5, bashTime: 1 },
    I0EY: { slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, agi: 30, cleave: 30, lifesteal: 15 },
    I0EZ: { slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, agi: 100, cleave: 40, lifesteal: 30, crit: 15, critDamage: 300 },
    I0F0: { slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, agi: 300, cleave: 50, lifesteal: 40, crit: 15, critDamage: 350, armorBreak: 150 },
    I0F1: { slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, agi: 600, cleave: 70, lifesteal: 50, crit: 10, critDamage: 500, armorBreak: 300 },
    I0F2: { slot: "符石", quality: "SSS级", agi: 77, str: 33 },
    I0F3: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, lifesteal: 15, resist: 25, cleave: 30, arrows: 3,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 10, str: 40, agi: 40, int: 40, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0F4: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, lifesteal: 25, resist: 30, cleave: 40, str: 50, agi: 50, int: 50, crit: 15, critDamage: 300, arrows: 5,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 15, str: 75, agi: 75, int: 75, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0F5: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, lifesteal: 30, resist: 35, cleave: 50, str: 150, agi: 150, int: 150, crit: 15, critDamage: 350, bash: 15, bashTime: 1, arrows: 8, bashDamage: 1000,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 20, str: 140, agi: 140, int: 140, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0F6: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, lifesteal: 40, resist: 40, evasion: 40, cleave: 70, str: 300, agi: 300, int: 300, crit: 15, critDamage: 400, bash: 15, bashTime: 1, arrows: 10, bashDamage: 1000,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 30, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0F7: {
        slot: "符石", quality: "SSS级", str: 22, agi: 22, int: 22, killRandom: 100 / 15,
        procs: [
            { on: "attack", chance: 100 / 6, str: 150, agi: 150, int: 150, radius: 350 },
        ],
    },
    I0F8: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, cleave: 30, agi: 30,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 100, radius: 400 },
        ],
    },
    I0F9: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, cleave: 40, agi: 100,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 200, radius: 400 },
        ],
    },
    I0FA: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, cleave: 50, agi: 300,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 300, radius: 400 },
        ],
    },
    I0FB: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, cleave: 70, agi: 600, lifesteal: 35,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 600, radius: 400 },
        ],
    },
    I0FC: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 30,
        procs: [
            { on: "attack", chance: 20, radius: 325, str: 70, slow: 40, duration: 3 },
        ],
    },
    I0FD: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 100,
        procs: [
            { on: "attack", chance: 20, radius: 325, str: 100, slow: 40, duration: 3 },
        ],
    },
    I0FE: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 300,
        procs: [
            { on: "attack", chance: 20, radius: 325, str: 200, slow: 40, duration: 3 },
        ],
    },
    I0FF: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 600, evasion: 35,
        procs: [
            { on: "attack", chance: 20, radius: 325, str: 300, slow: 40, duration: 3 },
        ],
    },
    I0FG: {
        slot: "符石", quality: "SSS级", attackSpeed: 40, allPerLevel: 1,
        procs: [
            { on: "attack", chance: 100 / 6, str: 100, agi: 100, int: 100, radius: 200, line: 800 },
        ],
    },
    I0FH: {
        slot: "符石", quality: "SSS级", hp: 1000, str: 50, evasion: 30, attackSpeed: 40, ignoreArmor: 20,
        procs: [
            { on: "attack", chance: 20, str: 300 },
        ],
    },
    I0FI: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, agi: 30, cleave: 30, resist: 25, lifesteal: 15, killAgi: 5,
        procs: [
            { on: "attack", chance: 100 / 11, gold: 20 },
        ],
    },
    I0FJ: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, agi: 100, cleave: 40, resist: 25, lifesteal: 25, killAgi: 6,
        procs: [
            { on: "attack", chance: 100 / 11, gold: 20 },
        ],
    },
    I0FK: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, agi: 300, cleave: 50, resist: 30, lifesteal: 30, killAgi: 7,
        procs: [
            { on: "attack", chance: 100 / 11, gold: 20 },
        ],
    },
    I0FL: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, agi: 600, cleave: 70, resist: 35, lifesteal: 40, killAgi: 9,
        procs: [
            { on: "attack", chance: 100 / 11, gold: 20 },
        ],
    },
    I0FM: { slot: "其他", quality: "专属", str: 12, agi: 12, int: 12, hp: 500, bash: 10, bashTime: 1, hpPerRebirth: 2000, hpPerLevel: 20 },
    I0FN: {
        slot: "符石", quality: "SSS级", str: 33, agi: 33, int: 33, mana: 50, reduction: 20, resist: 25,
        procs: [
            { on: "attack", chance: 100 / 6, radius: 500, mana: 100, healHp: 10, str: 100, agi: 100, int: 100, centerSelf: true },
        ],
    },
    I0FO: { slot: "符石", quality: "SSS级", agi: 50, hp: 500, evasion: 30, crit: 15, critDamage: 350 },
    I0FP: { slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, cleave: 30, lifesteal: 20, agi: 30 },
    I0FQ: { slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, cleave: 40, lifesteal: 30, agi: 100, resist: 30, crit: 15, critDamage: 300 },
    I0FR: { slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, cleave: 50, lifesteal: 40, agi: 300, resist: 35, evasion: 35, crit: 15, critDamage: 350 },
    I0FS: { slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, cleave: 70, lifesteal: 50, agi: 600, resist: 40, evasion: 50, crit: 15, critDamage: 400 },
    I0FT: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, lifesteal: 15, resist: 25,
        procs: [
            { on: "attack", radius: 300, str: 10, agi: 10, int: 10 },
        ],
    },
    I0FU: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, lifesteal: 25, resist: 30, str: 70, agi: 70,
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I0FV: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, lifesteal: 30, resist: 35, str: 200, agi: 200, bash: 15, bashTime: 1, bashDamage: 1000,
        procs: [
            { on: "attack", radius: 300, str: 35, agi: 35, int: 35 },
        ],
    },
    I0FW: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, lifesteal: 40, evasion: 40, str: 450, agi: 450, bash: 15, bashTime: 1, bashDamage: 1000,
        procs: [
            { on: "attack", radius: 300, str: 50, agi: 50, int: 50 },
            { on: "attack", chance: 20, targetHp: 15 },
        ],
    },
    I0FX: { slot: "其他", quality: "专属", str: 50, agi: 50, int: 50, hp: 500, bash: 15, bashTime: 1, hpPerRebirth: 2000, hpPerLevel: 20, bashDamage: 1000 },
    I0FY: {
        slot: "符石", quality: "SSS级", str: 33, agi: 33, int: 33, mana: 50, reduction: 20, resist: 25,
        procs: [
            { on: "attack", chance: 100 / 6, radius: 500, mana: 100, healHp: 10, str: 100, agi: 100, int: 100, centerSelf: true },
        ],
    },
    I0FZ: {
        slot: "符石", quality: "SSS级", hp: 1000, mana: 200, resist: 30, lifesteal: 15, spellLifesteal: 15, xpPct: 30, bossDamage: 40, damagePerMana: 1, lethalGuard: 2,
        procs: [
            { on: "hurt", chance: 100 / 7, healHp: 5 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0G0: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 15, agi: 15, int: 15,
        procs: [
            { on: "attack", chance: 20, targetHp: 10 },
            { on: "damage", chance: 100 / 7, mana: 40, str: 40, agi: 40, int: 40, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G1: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 50, agi: 50, int: 50, mana: 200, cleave: 40, arrows: 5,
        procs: [
            { on: "attack", chance: 20, targetHp: 11 },
            { on: "damage", chance: 100 / 7, mana: 75, str: 75, agi: 75, int: 75, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G2: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 150, agi: 150, int: 150, mana: 600, cleave: 50, lifesteal: 20, spellLifesteal: 20, arrows: 8,
        procs: [
            { on: "attack", chance: 20, targetHp: 13 },
            { on: "damage", chance: 100 / 7, mana: 140, str: 140, agi: 140, int: 140, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0G3: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, mana: 1200, cleave: 70, lifesteal: 25, spellLifesteal: 25, evasion: 40, manaPct: 50, arrows: 10,
        procs: [
            { on: "attack", chance: 20, targetHp: 15 },
            { on: "damage", chance: 100 / 7, mana: 200, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0G5: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 15, agi: 15, int: 15, lifesteal: 10, spellLifesteal: 10,
        procs: [
            { on: "damage", chance: 100 / 7, str: 50, agi: 50, int: 50, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G6: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 50, agi: 50, int: 50, lifesteal: 15, spellLifesteal: 15, evasion: 25,
        procs: [
            { on: "damage", chance: 100 / 7, str: 100, agi: 100, int: 100, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G7: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 150, agi: 150, int: 150, lifesteal: 20, spellLifesteal: 20, evasion: 35, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G8: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, lifesteal: 25, spellLifesteal: 25, evasion: 40, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 300, agi: 300, int: 300, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0G9: {
        slot: "符石", quality: "SSS级", str: 50, killAll: 100 / 34,
        procs: [
            { on: "attack", chance: 100 / 6, str: 200, agi: 200, radius: 475, centerSelf: true },
        ],
    },
    I0GA: { slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, cleave: 30 },
    I0GB: { slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, cleave: 40, lifesteal: 30 },
    I0GC: { slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, cleave: 70, lifesteal: 50, crit: 15, critDamage: 400, armorBreak: 200 },
    I0GD: { slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, cleave: 50, lifesteal: 40, armorBreak: 100 },
    I0GE: {
        slot: "其他", quality: "专属", str: 22, agi: 22, int: 22, outgoing: 25, attackSpeed: 30,
        procs: [
            { on: "damage", chance: 100 / 7, str: 80, agi: 80, int: 80, radius: 400, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0GF: {
        slot: "其他", quality: "专属", str: 50, agi: 50, int: 50, outgoing: 25, attackSpeed: 30,
        procs: [
            { on: "damage", chance: 100 / 7, str: 180, agi: 180, int: 180, radius: 400, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0GG: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 15, agi: 15, int: 15, lifesteal: 15,
        procs: [
            { on: "attack", radius: 300, str: 10, agi: 10, int: 10 },
        ],
    },
    I0GH: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 50, agi: 50, int: 50, lifesteal: 25, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I0GI: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 150, agi: 150, int: 150, lifesteal: 35, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 35, agi: 35, int: 35 },
            { on: "attack", chance: 20, stun: 0.5, str: 200, agi: 200, int: 200 },
        ],
    },
    I0GJ: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, lifesteal: 40, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 50, agi: 50, int: 50 },
            { on: "attack", chance: 20, stun: 0.5, str: 200, agi: 200, int: 200 },
        ],
    },
    I0GK: {
        slot: "符石", quality: "SSS级", attackSpeed: 40, evasion: 30, lifesteal: 15, spellLifesteal: 15, reduction: 25, bossDamage: 40, killAll: 100 / 34,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 150, str: 150, agi: 150, int: 150, radius: 450, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0GL: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 15, agi: 15, int: 15, killAgi: 5,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 40, str: 40, agi: 40, int: 40, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", radius: 300, mana: 8, str: 8, agi: 8, int: 8 },
        ],
    },
    I0GM: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 50, agi: 50, int: 50, mana: 200, killAgi: 6,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 75, str: 75, agi: 75, int: 75, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", radius: 300, mana: 15, str: 15, agi: 15, int: 15 },
        ],
    },
    I0GN: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 150, agi: 150, int: 150, mana: 600, lifesteal: 20, spellLifesteal: 20, killAgi: 7,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 140, str: 140, agi: 140, int: 140, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", radius: 300, mana: 28, str: 28, agi: 28, int: 28 },
        ],
    },
    I0GO: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, mana: 1200, lifesteal: 25, spellLifesteal: 25, evasion: 40, killAgi: 9,
        procs: [
            { on: "damage", chance: 100 / 7, mana: 200, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", radius: 300, mana: 40, str: 40, agi: 40, int: 40 },
        ],
    },
    I0GP: { slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, cleave: 30, lifesteal: 20, agi: 30 },
    I0GQ: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, cleave: 40, lifesteal: 30, agi: 100, crit: 15, critDamage: 300,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 200, radius: 400 },
        ],
    },
    I0GR: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, cleave: 50, lifesteal: 40, agi: 300, evasion: 35, crit: 15, critDamage: 350,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 300, radius: 400 },
        ],
    },
    I0GS: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, cleave: 70, lifesteal: 50, agi: 600, evasion: 50, crit: 15, critDamage: 400,
        procs: [
            { on: "attack", chance: 100 / 7, agi: 600, radius: 400 },
        ],
    },
    I0GT: { slot: "鞋子", quality: "禁器", speed: 222, attackSpeed: 120, str: 622, agi: 222, int: 222, damage: 1000, armor: 33, hp: 10000, mana: 1000, regen: 300, manaRegenPct: 100, evasion: 35 },
    I0GU: { slot: "鞋子", quality: "禁器", speed: 222, attackSpeed: 120, str: 222, agi: 622, int: 222, damage: 1000, armor: 33, hp: 10000, mana: 1000, regen: 300, manaRegenPct: 100, evasion: 35 },
    I0GV: { slot: "鞋子", quality: "禁器", speed: 222, attackSpeed: 120, str: 222, agi: 222, int: 622, damage: 1000, armor: 33, hp: 10000, mana: 1000, regen: 300, manaRegenPct: 100, evasion: 35 },
    I0GW: { slot: "鞋子", quality: "禁器", speed: 222, attackSpeed: 120, str: 422, agi: 422, int: 422, damage: 1000, armor: 33, hp: 10000, mana: 1000, regen: 300, manaRegenPct: 100, evasion: 35 },
    I0H1: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 30, cleave: 30, resist: 25, arrows: 3,
        procs: [
            { on: "damage", chance: 100 / 7, str: 100, hp: 10, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0H2: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 100, cleave: 40, resist: 30, arrows: 5, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 150, hp: 15, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0H3: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 300, cleave: 50, resist: 35, arrows: 8, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 300, hp: 20, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", chance: 20, targetHp: 4, heal: 100 },
            { on: "damage", chance: 10, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0H4: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 600, cleave: 70, resist: 40, arrows: 10, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 400, hp: 30, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", chance: 20, targetHp: 4, heal: 100 },
            { on: "damage", chance: 10, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0H5: { slot: "符石", quality: "SSS级", str: 50, mana: 50, evasion: 30, bossDamage: 40, armorPerStr: 0.1, killHealChance: 50, killHeal: 5 },
    I0H6: {
        slot: "符石", quality: "SSS级", str: 50, agi: 50, int: 50, attackSpeed: 40, evasion: 30, lifesteal: 15, spellLifesteal: 15, reduction: 25, bossDamage: 40, killAll: 100 / 34,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 15, str: 150, agi: 150, int: 150, radius: 450, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0H7: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 15, agi: 15, int: 15, lifesteal: 15,
        procs: [
            { on: "attack", radius: 300, str: 10, agi: 10, int: 10 },
        ],
    },
    I0H8: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 50, agi: 50, int: 50, lifesteal: 25, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 20, agi: 20, int: 20 },
        ],
    },
    I0H9: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 150, agi: 150, int: 150, lifesteal: 35, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 35, agi: 35, int: 35 },
            { on: "attack", chance: 20, stun: 0.5, str: 200, agi: 200, int: 200 },
        ],
    },
    I0HA: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 300, agi: 300, int: 300, lifesteal: 40, killAllEvery: 33,
        procs: [
            { on: "attack", radius: 300, str: 50, agi: 50, int: 50 },
            { on: "attack", chance: 20, stun: 0.5, str: 200, agi: 200, int: 200 },
        ],
    },
    I0HB: {
        slot: "其他", quality: "专属", str: 22, agi: 22, int: 22, outgoing: 25, xpPct: 30, execute: 100 / 11,
        procs: [
            { on: "damage", chance: 100 / 7, str: 80, agi: 80, int: 80, radius: 400, minDamage: 0.1, interval: 0.3 },
            { on: "hurt", chance: 100 / 7, healHp: 3 },
        ],
    },
    I0HC: {
        slot: "其他", quality: "专属", str: 50, agi: 50, int: 50, outgoing: 25, xpPct: 30, execute: 100 / 11,
        procs: [
            { on: "hurt", chance: 100 / 7, healHp: 5 },
            { on: "damage", chance: 100 / 7, str: 180, agi: 180, int: 180, radius: 400, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0HD: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, str: 30, lifesteal: 15,
        procs: [
            { on: "attack", chance: 20, stun: 0.5, radius: 350, str: 100, agi: 100, int: 100 },
        ],
    },
    I0HE: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, str: 100, lifesteal: 25, killStr: 5,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 15, str: 75, agi: 75, int: 75, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", chance: 20, stun: 0.5, radius: 350, str: 150, agi: 150, int: 150 },
        ],
    },
    I0HF: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, str: 300, lifesteal: 35, crit: 5, critDamage: 800, killStr: 7,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 20, str: 140, agi: 140, int: 140, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", chance: 20, stun: 0.5, radius: 350, str: 200, agi: 200, int: 200 },
        ],
    },
    I0HG: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, str: 600, lifesteal: 45, crit: 5, critDamage: 800, killStr: 9,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 30, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "attack", chance: 20, stun: 0.5, radius: 350, str: 300, agi: 300, int: 300 },
        ],
    },
    I0HI: {
        slot: "其他", quality: "专属", str: 50, agi: 50, int: 50, hp: 500, mana: 200, xpPct: 30, attackSpeed: 40,
        procs: [
            { on: "hurt", chance: 100 / 6, healHp: 5 },
            { on: "damage", chance: 100 / 7, str: 140, agi: 140, int: 140, radius: 400, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0HJ: {
        slot: "符石", quality: "SSS级", str: 50, agi: 50, int: 50, attackSpeed: 40, evasion: 30, lifesteal: 15, spellLifesteal: 15, hp: 1000, reduction: 25, bossDamage: 40, damagePerHp: 1 / 7, killAll: 100 / 34,
        procs: [
            { on: "damage", chance: 100 / 7, str: 150, agi: 150, int: 150, radius: 450, mana: 150, minDamage: 0.1, interval: 0.3 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0HK: {
        slot: "双手", quality: "专属", damage: 50, attackSpeed: 30, lifesteal: 15, resist: 25, cleave: 30, arrows: 3,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 10, str: 40, agi: 40, int: 40, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0HL: {
        slot: "双手", quality: "专属", damage: 200, attackSpeed: 40, lifesteal: 25, resist: 30, cleave: 40, str: 50, agi: 50, int: 50, crit: 15, critDamage: 300, arrows: 5,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 15, str: 75, agi: 75, int: 75, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0HM: {
        slot: "双手", quality: "专属", damage: 750, attackSpeed: 75, lifesteal: 30, resist: 35, cleave: 50, str: 150, agi: 150, int: 150, crit: 15, critDamage: 350, bash: 15, bashTime: 1, arrows: 8, bashDamage: 1000,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 20, str: 140, agi: 140, int: 140, radius: 475, minDamage: 0.1, interval: 0.3 },
        ],
    },
    I0HN: {
        slot: "双手", quality: "专属", damage: 1500, attackSpeed: 110, lifesteal: 40, resist: 40, cleave: 70, str: 300, agi: 300, int: 300, crit: 15, critDamage: 400, bash: 15, bashTime: 1, arrows: 10, bashDamage: 1000,
        procs: [
            { on: "damage", chance: 100 / 7, hp: 30, str: 200, agi: 200, int: 200, radius: 475, minDamage: 0.1, interval: 0.3 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0HO: {
        slot: "符石", quality: "SSS级", str: 50, agi: 50, int: 50, attackSpeed: 40, evasion: 30, lifesteal: 15, spellLifesteal: 15, hp: 1000, mana: 200, reduction: 25, bossDamage: 40, killAll: 100 / 34,
        procs: [
            { on: "damage", chance: 100 / 7, str: 150, agi: 150, int: 150, radius: 450, mana: 150, minDamage: 0.1, interval: 0.3 },
            { on: "damage", chance: 10, dealt: 100, minDamage: 3.34 },
            { on: "damage", chance: 5, dealt: 200, minDamage: 3.34 },
        ],
    },
    I0HP: { slot: "符石", quality: "SS级", hp: 5000, mana: 500, str: 100, int: 100 },
    I0HR: { slot: "其他", quality: "活动", speedPct: 20, attackSpeed: 20, evasion: 20, str: 11, agi: 11, int: 11, regen: 12 },
    I0HS: {
        slot: "其他", quality: "专属", str: 50, agi: 50, int: 50, hp: 500, xpPct: 30, attackSpeed: 40, execute: 100 / 11, damagePerStat: 0.5, lethalGuard: 2,
        procs: [
            { on: "hurt", chance: 100 / 6, healHp: 5 },
            { on: "damage", chance: 100 / 7, str: 140, agi: 140, int: 140, radius: 400, minDamage: 0.1, interval: 0.3 },
            { on: "hurt", chance: 15, minDamage: 1, dealt: 100, restore: 100, stun: 1, knockback: 200 },
        ],
    },
    I0HU: { slot: "头盔", quality: "活动", hp: 1000, str: 100, agi: 100, int: 100, damage: 100, mana: 100, manaRegenPct: 35, attackSpeed: 20, evasion: 20, resist: 20, armor: 20, regen: 23 },
    I0HV: { slot: "双手", quality: "节庆", damage: 200, mana: 400, str: 40, agi: 40, int: 40, set: "新年" },

    // 宠物与勋章
    I0HY: { slot: "宠物", str: 190, agi: 190, int: 190 },
    I0I0: { slot: "宠物", str: 20, agi: 20, int: 20 },
    I0I1: { slot: "宠物", str: 20, agi: 20, int: 20 },
    I0I2: { slot: "宠物", str: 20, agi: 20, int: 20 },
    I0I3: { slot: "宠物", str: 30, agi: 30, int: 30 },
    I0I4: { slot: "宠物", str: 30, agi: 30, int: 30 },
    I0I5: { slot: "宠物", str: 40, agi: 40, int: 40 },
    I0I6: { slot: "宠物", str: 50, agi: 50, int: 50 },
    I0I7: { slot: "宠物", str: 50, agi: 50, int: 50 },
    I0I8: { slot: "宠物", str: 50, agi: 50, int: 50 },
    I0I9: { slot: "宠物", str: 75, agi: 75, int: 75 },
    I0IA: { slot: "宠物", str: 75, agi: 75, int: 75 },
    I0IB: { slot: "宠物", str: 100, agi: 100, int: 100 },
    I0IC: { slot: "宠物", str: 100, agi: 100, int: 100 },
    I0ID: { slot: "宠物", str: 140, agi: 140, int: 140 },
    I0IE: { slot: "宠物", str: 140, agi: 140, int: 140 },
    I0IF: { slot: "宠物", str: 150, agi: 150, int: 150 },
    I0IG: { slot: "宠物", str: 150, agi: 150, int: 150 },
    I0IH: { slot: "宠物", str: 200, agi: 200, int: 200 },
    I0II: { slot: "宠物", str: 190, agi: 190, int: 190 },
    I0IJ: { slot: "宠物", str: 190, agi: 190, int: 190 },
    I0IK: { slot: "宠物", str: 180, agi: 180, int: 180 },
    I0IL: { slot: "其他", quality: "勋章" },

    // 通用物品的持有效果。主动与死亡触发按物品编号另行处理。
    afac: { slot: "其他", auraDamagePct: 10 },
    ajen: { slot: "其他", auraAttackSpeed: 5, auraSpeed: 10 },
    anfg: { slot: "其他", int: 1 },
    ankh: { slot: "其他" },
    arsh: { slot: "其他", armor: 5, rangedReduction: 70 },
    asbl: { slot: "其他", damage: 5, slow: 50, procs: [{ on: "attack", poison: 4, duration: 5 }] },
    axas: { slot: "其他", auraAttackSpeed: 5, auraSpeed: 10 },
    belv: { slot: "其他", agi: 6 },
    bfhr: { slot: "其他", agi: 10 },
    bgst: { slot: "其他", str: 6 },
    blba: { slot: "其他", armor: 7, auraArmor: 1 },
    brac: { slot: "其他", resist: 33 },
    brag: { slot: "其他", agi: 1 },
    bspd: { slot: "其他", speed: 60 },
    ciri: { slot: "其他", int: 6 },
    ckng: { slot: "其他", str: 5, agi: 5, int: 5 },
    clfm: { slot: "其他", procs: [{ on: "tick", interval: 1, radius: 160, damage: 10 }] },
    clsd: { slot: "其他" },
    cnhn: { slot: "其他", regen: 2, hp: 200 },
    cnob: { slot: "其他", str: 2, agi: 2, int: 2 },
    crdt: { slot: "其他", hp: 150, mana: 100 },
    drph: { slot: "其他", int: 1 },
    dtsb: { slot: "其他", mana: 75, resist: 33 },
    evtl: { slot: "其他", evasion: 15 },
    frgd: { slot: "其他", damage: 5, armor: 5, slow: 25 },
    frhg: { slot: "其他", armor: 5, attackSpeed: 20 },
    fwss: { slot: "其他", armor: 2, resist: 33 },
    gcel: { slot: "其他", attackSpeed: 15 },
    gemt: { slot: "其他" },
    gldo: { slot: "其他", damage: 6, procs: [{ on: "attack", radius: 140, damage: 6 }] },
    gvsm: { slot: "其他", int: 6 },
    hbth: { slot: "其他", agi: 4, str: 4 },
    hcun: { slot: "其他", agi: 4, int: 4 },
    hlst: { slot: "其他", regen: 1 },
    horl: { slot: "其他", auraAttackSpeed: 5, auraSpeed: 10 },
    hval: { slot: "其他", agi: 4, str: 4 },
    iwbr: { slot: "其他", str: 1 },
    jdrn: { slot: "其他", agi: 1 },
    kgal: { slot: "其他", manaRegenPct: 50, regen: 2 },
    klmm: { slot: "其他", damage: 20, lifesteal: 50 },
    kpin: { slot: "其他", auraManaRegen: 0.75 },
    lgdh: { slot: "其他", auraSpeed: 10, auraRegen: 0.5 },
    lhst: { slot: "其他", auraArmor: 1 },
    lnrn: { slot: "其他", agi: 1 },
    mcou: { slot: "其他", str: 4, int: 4 },
    mlst: { slot: "其他", str: 1 },
    mnsf: { slot: "其他", mana: 200, auraManaRegen: 0.75 },
    mnst: { slot: "其他", manaRegenPct: 25 },
    modt: { slot: "其他", lifesteal: 50 },
    nspi: { slot: "其他", attackSpeed: -50, armor: -30 },
    ocor: { slot: "其他", damage: 5, armorBreak: 5 },
    odef: { slot: "其他", damage: 6 },
    ofir: { slot: "其他", damage: 5, procs: [{ on: "attack", radius: 140, damage: 5 }] },
    ofro: { slot: "其他", damage: 6, slow: 25 },
    oli2: { slot: "其他", damage: 5 },
    olig: { slot: "其他", damage: 6, procs: [{ on: "attack", purge: true }] },
    oslo: { slot: "其他", damage: 6 },
    oven: { slot: "其他", damage: 5, procs: [{ on: "attack", poison: 9, duration: 10 }] },
    penr: { slot: "其他", mana: 150 },
    pmna: { slot: "其他", mana: 250 },
    prvt: { slot: "其他", hp: 150 },
    rag1: { slot: "其他", agi: 3 },
    ram1: { slot: "其他", str: 1, agi: 1, int: 1 },
    ram2: { slot: "其他", str: 2, agi: 2, int: 2 },
    ram3: { slot: "其他", str: 3, agi: 3, int: 3 },
    ram4: { slot: "其他", auraManaRegen: 0.75, str: 3, agi: 3, int: 3 },
    rat3: { slot: "其他", damage: 3 },
    rat6: { slot: "其他", damage: 6 },
    rat9: { slot: "其他", damage: 9 },
    ratc: { slot: "其他", damage: 12 },
    ratf: { slot: "其他", damage: 15 },
    rde0: { slot: "其他", armor: 1 },
    rde1: { slot: "其他", armor: 2 },
    rde2: { slot: "其他", armor: 3 },
    rde3: { slot: "其他", armor: 4 },
    rde4: { slot: "其他", armor: 5 },
    rhth: { slot: "其他", hp: 300 },
    rin1: { slot: "其他", int: 3 },
    rlif: { slot: "其他", regen: 2 },
    rnsp: { slot: "其他", str: 1, agi: 1, int: 1 },
    rots: { slot: "其他", str: 2, agi: 2, int: 2 },
    rst1: { slot: "其他", str: 3 },
    rugt: { slot: "其他", armor: 3, str: 3 },
    rump: { slot: "其他", damage: 1, bash: 15, bashTime: 2, bashDamage: 25 },
    rwiz: { slot: "其他", manaRegenPct: 50 },
    sbch: { slot: "其他", auraLifesteal: 15 },
    schl: { slot: "其他" },
    shcw: { slot: "其他", damage: 12 },
    shdt: { slot: "其他", hp: 150, mana: 100, armor: 10, procs: [{ on: "tick", interval: 1, radius: 160, damage: 10 }] },
    shen: { slot: "其他", armor: 2, hp: 50 },
    shhn: { slot: "其他", armor: 8, auraDamagePct: 10 },
    sksh: { slot: "其他", str: 1 },
    sor1: { slot: "其他", damage: 1 },
    sor2: { slot: "其他", damage: 2 },
    sor3: { slot: "其他", damage: 3 },
    sor4: { slot: "其他", damage: 4, armor: 1 },
    sor5: { slot: "其他", damage: 5, armor: 1 },
    sor6: { slot: "其他", damage: 6, armor: 1 },
    sor7: { slot: "其他", damage: 7, armor: 2 },
    sor8: { slot: "其他", damage: 8, armor: 2 },
    sor9: { slot: "其他", damage: 9, armor: 2, regen: 2 },
    sora: { slot: "其他", damage: 10, armor: 3, regen: 2 },
    sprn: { slot: "其他", agi: 1 },
    spsh: { slot: "其他" },
    srbd: { slot: "其他", damage: 10, crit: 20, critDamage: 200, procs: [{ on: "attack", radius: 100, damage: 10 }] },
    srtl: { slot: "其他", attackSpeed: 15, damage: 15 },
    stwa: { slot: "其他", damage: 5 },
    tels: { slot: "其他" },
    tmmt: { slot: "其他", str: 1 },
    tmsc: { slot: "其他", mana: 100 },
    vddl: { slot: "其他", int: 1 },
    ward: { slot: "其他", auraDamagePct: 10 },
};
