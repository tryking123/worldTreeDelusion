import type {GearBonus} from "./gear";

/** 成长装备原位替换。仅扣除本阶段门槛，同一轮中多出的击杀计入下一阶。 */
export const growth: Record<string, [number, string]> = {
    I0A2: [500, "I0A3"],
    I0A3: [2000, "I0A4"],
    I0A7: [1500, "I0DZ"],
    I0GE: [3000, "I0GF"],
    I0HB: [3000, "I0HC"],

    // 成长武器的两段熟练度。后续龙晶解封由工坊结算。
    I0E3: [500, "I0E4"],
    I0E4: [2500, "I0E5"],
    I0E7: [500, "I0E8"],
    I0E8: [2000, "I0E9"],
    I0EC: [500, "I0ED"],
    I0ED: [2500, "I0EE"],
    I0EP: [500, "I0EQ"],
    I0EQ: [2500, "I0ER"],
    I0EU: [500, "I0EV"],
    I0EV: [2500, "I0EW"],
    I0EY: [500, "I0EZ"],
    I0EZ: [2500, "I0F0"],
    I0F3: [500, "I0F4"],
    I0F4: [2500, "I0F5"],
    I0F8: [500, "I0F9"],
    I0F9: [2500, "I0FA"],
    I0FC: [500, "I0FD"],
    I0FD: [2500, "I0FE"],
    I0FI: [500, "I0FJ"],
    I0FJ: [2500, "I0FK"],
    I0FP: [500, "I0FQ"],
    I0FQ: [2500, "I0FR"],
    I0FT: [500, "I0FU"],
    I0FU: [2500, "I0FV"],
    I0G0: [500, "I0G1"],
    I0G1: [2500, "I0G2"],
    I0G5: [500, "I0G6"],
    I0G6: [2500, "I0G7"],
    I0GA: [500, "I0GB"],
    I0GB: [2500, "I0GD"],
    I0GG: [500, "I0GH"],
    I0GH: [2500, "I0GI"],
    I0GL: [500, "I0GM"],
    I0GM: [2500, "I0GN"],
    I0GP: [500, "I0GQ"],
    I0GQ: [2500, "I0GR"],
    I0H1: [500, "I0H2"],
    I0H2: [2500, "I0H3"],
    I0H7: [500, "I0H8"],
    I0H8: [2500, "I0H9"],
    I0HD: [500, "I0HE"],
    I0HE: [2500, "I0HF"],
    I0HK: [500, "I0HL"],
    I0HL: [2500, "I0HM"],
};

// 主动消耗的灵魂数与阶段击杀数分别计数。魂离及其改造版从 +5 开始收集灵魂。
export const soulLimit: Record<string, number> = {
    I0G5: 25, I0G6: 50, I0G7: 75, I0G8: 100,
    I0GH: 50, I0GI: 50, I0GJ: 50,
    I0H8: 50, I0H9: 50, I0HA: 50,
};

/** 符石不换物品。记录每件的累计击杀，七星遁二阶需额外击杀 2500 名敌人。 */
export const runeGrowth: Record<string, [number, number]> = {
    I0EN: [500, 2500], I0FN: [500, 2500], I0FY: [500, 3000],
};

export function runeStage(id:string,kills=0):0|1|2|3 {
    const limits=runeGrowth[id];
    if(!limits) return 0;
    return kills>=limits[1]?3:kills>=limits[0]?2:1;
}

/** 二阶、三阶整档替换初始加成，终阶不再提供闪烁及经验加成。 */
export const runeBonuses: Record<number,GearBonus> = {
    2: {
        str:88,agi:88,int:88,mana:200,resist:25,reduction:25,xpPct:30,
        procs:[{on:"attack",chance:100/6,radius:500,centerSelf:true,healHp:10,stun:1,
            str:150,agi:150,int:150,mana:150}],
    },
    3: {
        str:150,agi:150,int:150,mana:1000,attackSpeed:66,resist:40,reduction:30,killAll:4,
        procs:[{on:"attack",chance:100/6,radius:500,centerSelf:true,healHp:10,stun:1,
            str:200,agi:200,int:200,mana:200}],
    },
};
