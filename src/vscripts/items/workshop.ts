/** 工坊只规划物品变化。背包持有、扣除、放回和实例标记由调用方一次提交。 */
export interface WorkshopState {
  /** 对应主栏第 0 至 5 格的龙晶解封进度。 */
  progress?: number[];
  /** 9、10 为开箱原件，-9、-10 为解封成品，0 为其他来源。 */
  source?: number[];
  /** 已满足黯夜寒星的称号加成条件。 */
  bonus?: boolean;
}

export interface WorkshopResult {
  consume: number[];
  give: string[];
  message: string;
  /** 龙晶成功积累进度时保留原件，更新指定格的实例。 */
  progressSlot?: number;
  progress?: number;
  /** 第一件新物的来源标记。 */
  source?: number;
}

type Slots = (string | undefined)[];

// 按原池位 1 至 171 排列。第 39 位同时属于 +3 和 +4，直出奖励单独判定。
export const prizes = [
  "I005", "I00A", "I008", "I006", "I007", "I009", // 1–6
  "I00L", "I00V", "I00M", "I00U", "I00T", "I00W", "I00P", "I00N", "I00O", "I00Q", "I00S", "I00R", "I00K", "I003", // 7–20
  "I01V", "I01T", "I01O", "I01N", "I01W", "I022", "I01Y", "I023", "I01R", "I01S", // 21–30
  "I020", "I01U", "I01P", "I01Q", "I01X", "I025", "I024", "I01Z", "I000", // 31–39
  "I02N", "I02H", "I02I", "I02J", "I02C", "I02A", "I027", "I029", "I02M", // 40–48
  "I02G", "I02E", "I02F", "I02L", "I02D", "I02B", "I028", "I02K", // 49–56
  "I032", "I02Y", "I031", "I02U", "I02P", "I02R", "I02Z", "I02T", // 57–64
  "I02S", "I033", "I034", "I02W", "I02V", "I030", "I02X", // 65–71
  "I03G", "I038", "I03F", "I036", "I03E", "I03L", "I03C", "I03K", // 72–79
  "I03J", "I035", "I03I", "I03H", "I03A", "I039", "I03D", "I037", // 80–87
  "I03N", "I03P", "I03O", "I03M", "I03T", "I03U", "I03R", "I03V", "I03S", // 88–96
  "I043", "I044", "I045", "I042", "I041", "I03Z", "I03W", "I03Y", "I03X", "I040", // 97–106
  "I04U", "I04F", "I04R", "I04L", "I04T", "I04E", "I04Q", "I04M", "I04P", "I04A", // 107–116
  "I04H", "I04B", "I046", "I047", "I04D", "I049", "I04J", "I04O", "I04V", "I04X", // 117–126
  "I04G", "I04S", "I04K", "I04W", "I04C", "I048", "I04I", "I04N", // 127–134
  "I09S", "I09U", "I09V", "I09T", // 135–138
  "I0AD", "I0A9", "I0AF", "I0AE", "I0AB", "I0AA", "I0A8", "I0AC", "I0AG", // 139–147
  "I0AI", "I0AH", "I0AJ", "I0AK", "I0AL", "I0AN", "I0AO", "I0AM", "I0A6", // 148–156
  "I0C2", "I0C6", "I0C5", "I0C3", "I0BV", "I0BW", "I0BX", "I0BY", // 157–164
  "I0C1", "I0C0", "I0BZ", "I0BS", "I0BU", "I0BT", "I0C4", // 165–171
];

// 八种翅膀与斩影千幻分别按白板至 +11 排列，强化只接受有下一阶的物品。
const upgradePaths = [
  ["I04Z", "I05J", "I05K", "I05L", "I05M", "I05N", "I05O", "I05P", "I05Q", "I05R", "I05S", "I05T"], // 恶魔之翼
  ["I052", "I05U", "I05V", "I05W", "I05X", "I05Y", "I05Z", "I060", "I061", "I062", "I063", "I064"], // 粉色翅膀
  ["I054", "I065", "I066", "I067", "I068", "I069", "I06A", "I06B", "I06C", "I06D", "I06E", "I06F"], // 疾风之翼
  ["I04Y", "I06G", "I06H", "I06I", "I06J", "I06K", "I06L", "I06M", "I06N", "I06O", "I06P", "I06Q"], // 金色翅膀
  ["I050", "I06R", "I06S", "I06T", "I06U", "I06V", "I06W", "I06X", "I06Y", "I06Z", "I070", "I071"], // 精灵之翼
  ["I055", "I072", "I073", "I074", "I075", "I076", "I077", "I078", "I079", "I07A", "I07B", "I07C"], // 暮光之翼
  ["I051", "I07D", "I07E", "I07F", "I07G", "I07H", "I07I", "I07J", "I07K", "I07L", "I07M", "I07N"], // 天使之翼
  ["I053", "I07O", "I07P", "I07Q", "I07R", "I07S", "I07T", "I07U", "I07V", "I07W", "I07X", "I07Y"], // 紫炎之翼
  ["I056", "I058", "I059", "I05A", "I05B", "I05C", "I05D", "I05E", "I05F", "I05G", "I05H", "I05I"], // 斩影千幻
];

// 非宝箱来源的可解封物品也在此表内，解封资格与融合资格分别判定。
const unsealed: Record<string, string> = {
  I0AD: "I0AR", I0A9: "I0AS", I0AF: "I0AT", I0AE: "I0AU", I0AB: "I0AV", I0A6: "I0AZ",
  I0AI: "I0B0", I0AH: "I0B1", I0AA: "I0AY", I0A8: "I0AX", I0AC: "I0AW", I0AJ: "I0B2",
  I0AK: "I0B3", I0AL: "I0B4", I0AN: "I0B6", I0AO: "I0B7", I0AM: "I0B8", I0AG: "I0B5",
  I0C4: "I0CA", I0BN: "I0CB", I0BP: "I0CC", I0BL: "I0CD", I0BO: "I0CE", I0C2: "I0CF",
  I0BQ: "I0CG", I0BM: "I0CH", I0C6: "I0CI", I0BV: "I0CJ", I0BW: "I0CK", I0BX: "I0CL",
  I0BY: "I0CM", I0C5: "I0CO", I0C3: "I0CN", I0C1: "I0CP", I0C0: "I0CQ", I0BZ: "I0CR",
  I0BS: "I0CU", I0BU: "I0CT", I0BT: "I0CS", I0D1: "I0DY", I0E5: "I0E6", I0E9: "I0EA",
  I0EE: "I0EF", I0ER: "I0ES", I0F5: "I0F6", I0F0: "I0F1", I0FA: "I0FB", I0FE: "I0FF",
  I0EW: "I0EX", I0FK: "I0FL", I0FR: "I0FS", I0FV: "I0FW", I0G2: "I0G3", I0G7: "I0G8",
  I0GI: "I0GJ", I0GN: "I0GO", I0GD: "I0GC", I0GR: "I0GS", I0H3: "I0H4", I0H9: "I0HA",
  I0HF: "I0HG", I0HM: "I0HN", I0FM: "I0FX", I0BE: "I0CZ",
};

// 保留原合成检索顺序。六件套没有第七格放券，允许直接在对应胸甲上合成。
interface PetRecipe {
  item: string;
  name: string;
  parts: string[];
  armor?: string;
}

const pets: PetRecipe[] = [
  { item: "I0I0", name: "小精灵", parts: ["I00K", "I00R", "I00Q", "I00S"] },
  { item: "I0I1", name: "阴影", parts: ["I09T", "I09S", "I09V", "I09U"] },
  { item: "I0I2", name: "熊猫", parts: ["I09I", "I09J"] },
  { item: "I0I3", name: "屠夫", parts: ["I022", "I020", "I023", "I024", "I025"] },
  { item: "I0I4", name: "幽冥之狼", parts: ["I01O", "I01P", "I01R"] },
  { item: "I0I5", name: "雷霆战鹰", parts: ["I0A0", "I0A1"] },
  { item: "I0I6", name: "猫头鹰", parts: ["I02M", "I02N", "I02L", "I02I", "I02J", "I02K"], armor: "I02L" },
  { item: "I0I7", name: "岩石傀儡", parts: ["I02E", "I02F", "I02D", "I02B", "I02C", "I02A"], armor: "I02D" },
  { item: "I0I8", name: "飞行机器", parts: ["I02G", "I02H"] },
  { item: "I0I9", name: "火焰蜘蛛", parts: ["I02T", "I02X", "I02U", "I02Y", "I02V", "I02W"], armor: "I02U" },
  { item: "I0IA", name: "龙卷风", parts: ["I02Z", "I030", "I031", "I032", "I034", "I033"], armor: "I031" },
  { item: "I0IB", name: "雪拉比", parts: ["I035", "I037", "I038", "I036", "I03A", "I039"], armor: "I036" },
  { item: "I0IC", name: "死亡守卫", parts: ["I03E", "I03D", "I03F", "I03G", "I03H", "I03I"], armor: "I03F" },
  { item: "I0ID", name: "毒之球", parts: ["I03M", "I03N", "I03O", "I03P"] },
  { item: "I0IF", name: "电之球", parts: ["I03R", "I03S", "I03U", "I03T", "I03V"] },
  { item: "I0IG", name: "火之球", parts: ["I03W", "I03X", "I03Y", "I03Z", "I041", "I040"], armor: "I03Z" },
  { item: "I0IE", name: "暗之球", parts: ["I042", "I043", "I044", "I045"] },
  { item: "I0HY", name: "黑凤凰", parts: ["I04E", "I04F", "I04G"] },
  { item: "I0IH", name: "深海傀儡", parts: ["I04O", "I04N", "I04M", "I04L", "I04K"] },
  { item: "I0II", name: "小恶魔", parts: ["I04Q", "I04R", "I04S"] },
  { item: "I0IJ", name: "狼神", parts: ["I04T", "I04U", "I04V"] },
  { item: "I0IK", name: "奇美拉", parts: ["I047", "I048"] },
];

// 同一对材料可能制作不同翅膀，用卷轴编号确定产物。
interface Recipe {
  parts: string[];
  item: string;
  description: string;
}

const recipes: Record<string, Recipe> = {
  I08D: { parts: ["I08N", "I08L"], item: "I04Z", description: "消耗龟壳和龙鳞，合成恶魔之翼。" },
  I08E: { parts: ["I08N", "I08O"], item: "I052", description: "消耗龟壳和虎爪，合成粉色翅膀。" },
  I08F: { parts: ["I08N", "I08M"], item: "I054", description: "消耗龟壳和凤羽，合成疾风之翼。" },
  I08G: { parts: ["I08L", "I08M"], item: "I04Y", description: "消耗龙鳞和凤羽，合成金色翅膀。" },
  I08I: { parts: ["I08L", "I08M"], item: "I050", description: "消耗龙鳞和凤羽，合成精灵之翼。" },
  I08H: { parts: ["I08N", "I08O"], item: "I055", description: "消耗龟壳和虎爪，合成暮光之翼。" },
  I08J: { parts: ["I08M", "I08O"], item: "I051", description: "消耗凤羽和虎爪，合成天使之翼。" },
  I08K: { parts: ["I08L", "I08O"], item: "I053", description: "消耗龙鳞和虎爪，合成紫炎之翼。" },
  I0A5: { parts: ["I0A5", "I0A5", "I0A5", "I0A5", "I0A5"], item: "I0BC", description: "开启 +1 宝箱有几率获得。主栏集齐六颗黯夜寒星，自动合成增强版。" },
  I09W: { parts: ["I0BC"], item: "I0BD", description: "与增强版黯夜寒星同放主栏，自动合成豪华版。" },
  I08L: { parts: ["I0BD", "I08N", "I08M", "I08O"], item: "I0BE", description: "主栏集齐龙鳞、龟壳、凤羽、虎爪和豪华版黯夜寒星，自动合成超级版。" },
  I03C: { parts: ["I0CY"], item: "I0D1", description: "与炎之眷念 +11 合成炎龙无霜。" },
};

const forged: Record<string, string> = {
  I0GX: "I0GT", I0GY: "I0GU", I0GZ: "I0GV", I0H0: "I0GW",
};

export const workshop: Record<string, string> = {
  I00F: "先后判定沙之愤怒、树枝 +11、黯夜寒星，未中则获得一件劣质装备。",
  I00X: "有 1/14 概率获得飞毛腿，否则从普通奖励和初学者套装中抽取一件。",
  I021: "从高级装备与神级技能书中随机获得一件。",
  I02O: "从稀有装备与神级技能书中随机获得一件。",
  I02Q: "随机获得一件罕见装备。",
  I03B: "随机获得一件极品装备。",
  I03Q: "随机获得一件四圣兽宝器。",
  I057: "随机获得一件神器或魔器。",
  I0AP: "随机获得一件未解封魂器，可用龙晶解封。",
  I0C7: "随机获得一件未解封禁器，可用龙晶解封。",
  I0BR: "优先精炼方天画戟 LV3，否则精炼龙胆亮银枪。",
  I08P: "强化主栏首件可升级的翅膀或斩影千幻。成功率为（20 − 当前等级）/ 30，失败保留装备。",
  I0AQ: "解封主栏首件可解封物品。成功率为（20 − 当前阶段）/ 30，达到 10 阶后再成功一次完成解封。",
  I0CW: "优先融合两件未解封的 +9 箱原件，否则融合两件 +10 箱原件，获得同档宝箱。",
  I0IM: "回收主栏首件 +9 箱魂器。未解封得一本生命手册，已解封得两本。",
  I0HZ: "按配方顺序将首套完整装备合成宠物。六件套可直接点击该套胸甲合成。",
};

for (const id in recipes) workshop[id] = recipes[id].description;
for (const id in forged) workshop[id] = "锻造主栏第一件 +11 翅膀。成功率 1/5，失败保留原翼。";
for (const pet of pets) {
  if (pet.armor) workshop[pet.armor] = "集齐本套六件装备后，点击胸甲消耗整套，合成宠物「" + pet.name + "」。";
}

const origins: Record<string, number> = {};
for (let i = 139; i <= 171; i++) {
  const item = prizes[i - 1];
  const tier = i <= 156 ? 9 : 10;
  origins[item] = tier;
  origins[unsealed[item]] = -tier;
}

/** 测试直发时模拟同编号的宝箱来源。正式加工只沿用实物标记。 */
export function sourceOf(id: string): number {
  return origins[id] ?? 0;
}

/** 轮测只补齐一次点击所需的其他材料，不改变实际的扣料、来源检查或成功率。 */
export function sampleParts(id: string): string[] {
  if (recipes[id]) return recipes[id].parts.slice();
  if (forged[id]) return [upgradePaths[0][11]];
  if (id === "I08P") return [upgradePaths[0][0]];
  if (id === "I0BR") return ["I0A4"];
  if (id === "I0AQ" || id === "I0IM") return ["I0AD"];
  if (id === "I0CW") return ["I0AD", "I0A9"];
  if (id === "I0HZ") return pets[0].parts.slice();
  for (const pet of pets) {
    if (id === pet.armor) return pet.parts.filter(part => part !== id);
  }
  return [];
}

const upgrades: Record<string, { item: string; level: number }> = {};
const finalWings: Record<string, boolean> = {};
for (const path of upgradePaths) {
  for (let level = 0; level < 11; level++) {
    upgrades[path[level]] = { item: path[level + 1], level };
  }
  if (path[0] !== "I056") finalWings[path[11]] = true;
}

function reject(message: string): WorkshopResult {
  return { consume: [], give: [], message };
}

export function draw(low: number, high: number): string {
  return prizes[RandomInt(low, high) - 1];
}

/** 直出依次独立掷骰，不能合成同权奖池。 */
function openChest(id: string, bonus: boolean): string | undefined {
  switch (id) {
    case "I00F":
      if (RandomInt(1, 25) === 1) return "I0C9";
      if (RandomInt(1, 20) === 1) return "I0C8";
      if (RandomInt(1, bonus ? 5 : 8) === 1) return "I0A5";
      return draw(1, 6);
    case "I00X":
      if (RandomInt(1, 14) === 1) return "I0HR";
      return RandomInt(1, 18) <= 14 ? draw(7, 20) : draw(135, 138);
    case "I021": return draw(21, 39);
    case "I02O": return draw(39, 56);
    case "I02Q": return draw(57, 71);
    case "I03B": return draw(72, 87);
    case "I03Q": return draw(88, 106);
    case "I057": return draw(107, 134);
    case "I0AP": return RandomInt(1, 3) === 1 ? draw(139, 147) : draw(148, 156);
    case "I0C7": return draw(157, 171);
  }
}

/** 主栏有空格时 Lua 数组长度不可靠，固定扫描六格。每份材料占用不同的实物。 */
function selectMaterials(slots: Slots, parts: string[], index?: number): number[] | undefined {
  const used = index === undefined ? [] : [index];
  for (const part of parts) {
    let found = -1;
    for (let slot = 0; slot < 6; slot++) {
      if (slots[slot] === part && !used.includes(slot)) {
        found = slot;
        break;
      }
    }
    if (found < 0) return undefined;
    used.push(found);
  }
  return used;
}

function combinePet(id: string, slots: Slots, index?: number): WorkshopResult {
  for (const pet of pets) {
    if (id !== "I0HZ" && id !== pet.armor) continue;
    const parts = pet.armor === id ? pet.parts.filter(part => part !== id) : pet.parts;
    const consume = selectMaterials(slots, parts, index);
    if (consume) return { consume, give: [pet.item], message: "已合成宠物「" + pet.name + "」。" };
  }
  return reject("主栏缺少完整套装。六件套请集齐后直接点击对应胸甲。");
}

type ServicePlan = WorkshopResult & { chancesIn30?: number };

/** 柜台操作不占一格卷轴。预览时只找材料、检查顺序，确认提交才抽强化结果。 */
export function planService(id: string, slots: Slots): ServicePlan {
  if (id === "I0HZ") return combinePet(id, slots);
  if (id === "I08P") {
    for (let slot = 0; slot < 6; slot++) {
      const target = slots[slot];
      const next = target ? upgrades[target] : undefined;
      if (next) return {
        consume: [slot], give: [next.item], chancesIn30: 20 - next.level,
        message: "强化成功，装备升至 +" + (next.level + 1) + "。",
      };
    }
    return reject("主栏没有可继续强化的翅膀或斩影千幻。");
  }
  const recipe = recipes[id];
  if (!recipe || !id.startsWith("I08")) return reject("没有对应的工坊服务。");
  const consume = selectMaterials(slots, recipe.parts);
  if (!consume) return reject("主栏材料不足。" + recipe.description);
  return { consume, give: [recipe.item], message: "合成成功。" };
}

function upgrade(slots: Slots, index: number, output?: string): WorkshopResult {
  if (!output) {
    const plan = planService("I08P", slots);
    if (plan.chancesIn30 === undefined) return reject(plan.message);
    if (RandomInt(1, 30) > plan.chancesIn30) return { consume: [index], give: [], message: "强化失败，保留原装备。" };
    return { consume: [index, plan.consume[0]], give: plan.give, message: plan.message };
  }
  for (let slot = 0; slot < 6; slot++) {
    const target = slots[slot];
    if (!target || !finalWings[target]) continue;
    if (RandomInt(1, 5) > 1) return { consume: [index], give: [], message: "锻造失败，保留原翼。" };
    return { consume: [index, slot], give: [output], message: "翅膀锻造成功。" };
  }
  return reject("主栏需要一件 +11 翅膀。");
}

function unlock(slots: Slots, index: number, state?: WorkshopState): WorkshopResult {
  for (let slot = 0; slot < 6; slot++) {
    const target = slots[slot];
    if (!target || !unsealed[target]) continue;
    const progress = state?.progress?.[slot] ?? 0;
    if (RandomInt(1, 30) > 20 - progress) {
      return { consume: [index], give: [], message: "解封失败，保留原物和阶段。" };
    }
    if (progress < 10) {
      return {
        consume: [index], give: [], progressSlot: slot, progress: progress + 1,
        message: "第 " + (slot + 1) + " 格解封进度 +" + (progress + 1) + "。达到 10 阶后再成功一次即可解封。",
      };
    }
    const tier = state?.source?.[slot] ?? 0;
    return {
      consume: [index, slot], give: [unsealed[target]], source: tier === 9 || tier === 10 ? -tier : 0,
      message: "解封完成，已获得强化成品。",
    };
  }
  return reject("主栏没有可解封的物品，龙晶已保留。");
}

function fuse(slots: Slots, index: number, state?: WorkshopState): WorkshopResult {
  for (const tier of [9, 10]) {
    let first = -1;
    for (let slot = 0; slot < 6; slot++) {
      if (slot === index || !slots[slot] || state?.source?.[slot] !== tier) continue;
      if (first < 0) first = slot;
      else return {
        consume: [index, first, slot], give: [tier === 9 ? "I0AP" : "I0C7"],
        message: "融合成功，获得 +" + tier + " 宝箱。",
      };
    }
  }
  return reject("需要同档宝箱开出的两件未解封魂器或禁器。");
}

function recycle(slots: Slots, index: number, state?: WorkshopState): WorkshopResult {
  for (let slot = 0; slot < 6; slot++) {
    const tier = state?.source?.[slot];
    if (slot === index || !slots[slot] || (tier !== 9 && tier !== -9)) continue;
    return {
      consume: [index, slot], give: tier === -9 ? ["I0IN", "I0IN"] : ["I0IN"],
      message: tier === -9 ? "已回收解封魂器，获得两本生命手册。" : "已回收魂器，获得一本生命手册。",
    };
  }
  return reject("主栏没有可回收的 +9 箱魂器。");
}

/** 只处理一次点击。拒绝不扣物，概率失败仅消耗本次使用的卷轴或龙晶。 */
export function processItem(id: string, slots: Slots, index: number, state?: WorkshopState): WorkshopResult | undefined {
  if (!workshop[id]) return undefined;
  if (index < 0 || index >= 6 || slots[index] !== id) return reject("物品位置已变化，请在主栏重试。");
  const prize = openChest(id, state?.bonus === true);
  if (prize) {
    const source = id === "I0AP" ? 9 : id === "I0C7" ? 10 : 0;
    return { consume: [index], give: [prize], source, message: "已开启宝箱。" };
  }
  if (id === "I0AQ") return unlock(slots, index, state);
  if (id === "I0CW") return fuse(slots, index, state);
  if (id === "I0IM") return recycle(slots, index, state);
  if (id === "I08P" || forged[id]) return upgrade(slots, index, forged[id]);
  if (id === "I0BR") {
    // 原配方先检查画戟，再检查银枪，优先级与装备槽次无关。
    for (const part of ["I0A4", "I00J"]) {
      const consume = selectMaterials(slots, [part], index);
      if (consume) return { consume, give: [part === "I0A4" ? "I0BQ" : "I0BP"], message: "武器精炼成功。" };
    }
    return reject("主栏需要方天画戟 LV3 或龙胆亮银枪。");
  }
  const recipe = recipes[id];
  if (recipe !== undefined) {
    const consume = selectMaterials(slots, recipe.parts, index);
    if (!consume) return reject("主栏材料不足。" + recipe.description);
    return { consume, give: [recipe.item], message: "合成成功。" };
  }
  return combinePet(id, slots, index);
}
