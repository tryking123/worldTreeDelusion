import type {Inventory} from "./state";

/** 原图 J56078–56092 同时按英雄编号和礼包凭证发放的四组。 */
export const trialGear:Record<string,[string,string]>={
  E00X:["I0E3","I0E2"], H01G:["I0EC","I0EB"], E010:["I0EU","I0ET"], H01H:["I0EY","I0F2"]
};

/** 开局只给初始形态。私人定制按原物编、角色关联和 J56101–56941 的赠送组合核对。 */
export const startingItems:Record<string,string[]>={
  ...trialGear,
  H01G:[...trialGear.H01G,"I0EO"], // 妖精公主另有妖精之魂
  E00Y:["I0FC"],                // 夜刀神十香
  H01K:["I0FI","I0FN","I0FM"], // 佐助
  N01P:["I0FP","I0FO"],        // 谏山黄泉
  E015:["I0GP","I0FH"],        // 赤瞳
  H01N:["I0G0","I0FZ"],        // 呆萌冰兰喵
  O00K:["I0H1","I0H6"],        // 辰南
  H01Q:["I0G5"],               // 四糸乃
  E01M:["I0HK","I0HJ","I0HS"], // 百夜丶优一郎
  O00L:["I0HD","I0FY"],        // 超级赛亚人之神
  N01X:["I0H7","I0H6"]         // 禁忌人偶
};

/** 保留勋章和原有武器、符石的格位顺序。礼包共用九格，随身背包也能领取。 */
export function openingItems(id:string) {
  return ["I0IL",...(startingItems[id] ?? []),"I0BH"];
}

export const vipLevels=[1,10,20,30];
export const vipRewards=["I0BI","I0A5","I002","I0CX"];

/** 开局和旧测试凭证共用一份本局权益。仅在 I0BH 成功放入物品栏后调用。 */
export function activateVip(b:Inventory) {
  const n=b.counters;
  if(n.pack===1) return;
  n.vip=1;
  n.pack=1;
  n.seed=(n.seed ?? 0)+100;
  b.permanent.xpPct=(b.permanent.xpPct ?? 0)+30;
  b.permanent.goldPct=(b.permanent.goldPct ?? 0)+20;
  b.permanent.respawnReduction=(b.permanent.respawnReduction ?? 0)+3;
}
