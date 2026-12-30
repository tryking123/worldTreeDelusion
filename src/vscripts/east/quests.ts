import {Actor, live} from "../combat";
import {hunts} from "../items/contracts";
import {exchange, inventory, labels} from "../items/state";
import {award, playerOf} from "../playerHero";
import {drop, storyParticipant} from "./loot";
import {heroName, playScene, sceneDone, scenePending} from "./story";
import {waterAct, waterNear, waterOptions, waterTrack} from "./questWater";
import type {EastOption} from "./types";

export {questCancelWater, questLevel, questWaterAuto} from "./questWater";

// 只在本局共享。0 清兵，1 西岸问讯，2 三营，3 常山已交；4/6/8 为虎牢接取，5/7/9 为交清。
let stage = 0;
const shared: Record<string, number> = {nban: 0, nbrg: 0, ngno: 0, nkob: 0, N00J: 0, efon: 0};
const camps: Record<string, string> = {H00D: "张梁", H00E: "张宝", E000: "张角"};
const side: Partial<Record<string, number>> = {};
type Counts = Record<string, number>;
type Journal = {active: Record<string, Counts>; pending: string[]};
const journals: Partial<Record<PlayerID, Journal>> = {};

/** 仅复制本人的委托和未领取奖励，不因查询创建或结算任务。 */
export function questSnapshot(pid: PlayerID) {
  const entry = journals[pid], active: Record<string, Counts> = {}, pending: Counts = {};
  if (entry) {
    for (const id in entry.active) active[id] = {...entry.active[id]};
    for (const id of entry.pending) pending[id] = (pending[id] ?? 0) + 1;
  }
  return {stage, shared: {...shared}, side: {...side}, active, pending};
}

function journal(pid: PlayerID): Journal {
  return journals[pid] ?? (journals[pid] = {active: {}, pending: []});
}

function eachPlayer(visit: (this: void, pid: PlayerID, hero?: Actor) => void) {
  const team = DotaTeam.GOODGUYS;
  for (let i = 1; i <= PlayerResource.GetPlayerCountForTeam(team); i++) {
    const pid = PlayerResource.GetNthPlayerIDOnTeam(team, i);
    if (pid < 0 || !storyParticipant(pid)) continue;
    const h = PlayerResource.GetSelectedHeroEntity(pid);
    const ready = PlayerResource.GetConnectionState(pid) === ConnectionState.CONNECTED && live(h) &&
      h.IsRealHero() && !h.IsIllusion() && h.GetTeamNumber() === team && playerOf(h) === pid;
    visit(pid, ready ? h : undefined);
  }
}

// 主线先推进，再结算每名玩家的份额。死亡、暂离或满包都保留个人凭据，换英雄也不重置。
function grant(h: Actor, id: string) {
  if (id !== "seed") return exchange(h, [], [id]);
  const n = inventory(h).counters;
  n.seed = (n.seed ?? 0) + 10;
  return true;
}
export function shareQuestReward(id: string) {
  eachPlayer((pid, h) => {
    if (!h || !grant(h, id)) journal(pid).pending.push(id);
  });
}
function rewardName(id: string) {return id === "seed" ? "10 种子" : labels[id];}

export function dropQuestReward(id: string, position: Vector) {
  drop(id, position);
}

export function questStage() {return stage;}
export function northOpen() {return stage >= 3 && !scenePending("changshanDone");}
export function questChallenge(id: string): boolean {return (side[id] ?? 0) > 0;}

function cleared() {return shared.nban >= 20 && shared.nbrg >= 20;}
function remainingCamps() {
  const names: string[] = [];
  for (const raw in camps) if (shared[raw] !== 1) names.push(camps[raw]);
  return names;
}
function objective() {
  switch (stage) {
    case 0: return cleared() ? "回常山大牢向赵云首报" : "常山 · 黄巾士兵 " + shared.nban + "/20，精英 " + shared.nbrg + "/20";
    case 1: return "到常山西岸向图斯卡打听三营";
    case 2: {
      const remaining = remainingCamps();
      return remaining.length > 0 ? "三营 · 讨伐" + remaining.join("、") : "回常山大牢向赵云终报";
    }
    case 3: return "虎牢关 · 进城后到城西找李儒";
    case 4: return shared.ngno >= 20 ? "回虎牢关城西向李儒交付" : "南门外西南方的豺狼林 · 豺狼 " + shared.ngno + "/20";
    case 5: return "到虎牢关城中找药剂师学徒";
    case 6: return shared.nkob >= 10 ? "回虎牢关城中向药剂师学徒交付" : "南门外东南方的白骨坡 · 狗头人骨头 " + shared.nkob + "/10";
    case 7: return "到虎牢关城东北找果实能力者";
    case 8: return shared.N00J === 1 ? "回虎牢关城东北向果实能力者交付" : "城外西南河边的蜥蜴谷 · 击败蜥蜴领主";
    default: return "虎牢三项委托已交清，前往关口找华雄";
  }
}

// 接取通路与结算地点分开，猎人代办接取，仍须返回对应榜单领取报酬。
type Listing = {id: string; name: string; board: string; lock: () => string};
const listings: Listing[] = [
  {id: "I09B", name: "剿匪一", board: "n00T", lock: () => shared.nban >= 20 ? "" : "先击败 20 名黄巾士兵"},
  {id: "I09C", name: "剿匪二", board: "n00T", lock: () => shared.nbrg >= 20 ? "" : "先击败 20 名黄巾精英"},
  {id: "I09E", name: "清理一", board: "n00W", lock: () => shared.ngno >= 20 ? "" : "先完成李儒的讨伐目标"},
  {id: "I09F", name: "清理二", board: "n00W", lock: () => shared.nkob >= 10 ? "" : "先为药师集齐 10 根骨头"},
  {id: "I09G", name: "清理三", board: "n00W", lock: () => shared.nkob >= 10 ? "" : "先为药师集齐 10 根骨头"},
  {id: "I09H", name: "清理四", board: "n00W", lock: () => shared.N00J === 1 ? "" : "先完成种子商的讨伐目标"}
];
const targetNames: Record<string, string> = {
  nban: "黄巾士兵", nbrg: "黄巾精英", ngno: "豺狼", nkob: "狗头人", nslh: "火蜥蜴", nskg: "骷髅战士", U001: "骷髅法王"
};
function progress(id: string, counts?: Counts) {
  return hunts[id].units.map(([raw, need]) => targetNames[raw] + " " +
    (counts ? (counts[raw] ?? 0) + "/" : "×") + need).join("、");
}
function done(id: string, counts: Counts) {
  return hunts[id].units.every(([raw, need]) => (counts[raw] ?? 0) >= need);
}
function collect(h: Actor, board: string) {
  const {active} = journal(playerOf(h)), names: string[] = [];
  let gold = 0, xp = 0;
  for (const row of listings) {
    const id = row.id;
    if (row.board !== board || !active[id] || !done(id, active[id])) continue;
    delete active[id];
    names.push(row.name);
    gold += hunts[id].gold;
    xp += hunts[id].xp;
  }
  if (names.length === 0) return "";
  award(h, gold, ModifyGoldReason.UNSPECIFIED);
  h.AddExperience(xp, ModifyXpReason.TOME_OF_KNOWLEDGE, false, true, 0);
  return names.join("、") + "已交付 · +" + gold + " 金，+" + xp + " 经验";
}

/** J54101–14、54593 按目标死亡结算。主线计数、骨头和个人委托另要求友方击杀。 */
export function questKill(raw: string, position: Vector, allied: boolean): void {
  if (raw === "e00P" && questChallenge("I0D2")) side.I0D2 = 0;
  if ((raw === "n00U" || raw === "n00V") && questChallenge("I09D")) {
    side.I09D = side.I09D! - 1;
    if (side.I09D === 0) dropQuestReward("I09J", position);
  }
  if (!allied) return;
  if (stage === 0 && (raw === "nban" || raw === "nbrg")) shared[raw] = Math.min(20, shared[raw] + 1);
  if (stage === 2 && camps[raw]) shared[raw] = 1;
  if (stage === 4 && raw === "ngno") shared.ngno = Math.min(20, shared.ngno + 1);
  if (stage === 6 && raw === "nkob" && shared.nkob < 10 && RandomInt(1, 3) === 1) shared.nkob++;
  if (stage === 8 && raw === "N00J") shared.N00J = 1;
  if (raw === "efon") shared.efon = Math.min(100, shared.efon + 1);
  if (!targetNames[raw]) return;
  eachPlayer((pid, h) => {
    const active = journals[pid]?.active;
    if (!active || !h || h.GetAbsOrigin().__sub(position).Length2D() > 800) return;
    for (const id in active) for (const [code, need] of hunts[id].units) {
      if (raw === code) active[id][raw] = Math.min(need, (active[id][raw] ?? 0) + 1);
    }
  });
}

// J27286–27433、27911–28155。先登记接取或交付，队友在对话期间完成的目标也会计数。
// 下一次交付要等上一段对白结束。队友已站在下一人身边时，下一轮靠近检查会自动接续。
const stageScenes = ["opening", "zhaoReport", "tuska", "changshanDone", "liAccept", "liDone",
  "apothecaryAccept", "apothecaryDone", "seedsAccept", "seedsDone"];
function advance(h: Actor, next: number, reward?: string) {
  stage = next;
  playScene(stageScenes[next], undefined, heroName(h));
  if (reward) shareQuestReward(reward);
}
function storyNear(h: Actor, npc: string) {
  if (scenePending(stageScenes[stage]) || (stage === 3 && !sceneDone("hulao"))) return "";
  if (stage === 0 && npc === "H00G" && cleared()) {
    advance(h, 1, "I001");
    return "赵云首报 · 每人一本初级技能书，去西岸找图斯卡";
  }
  if (stage === 1 && npc === "n000") {
    advance(h, 2);
    return "图斯卡已指明三营，从现在起分别击败张梁、张宝、张角";
  }
  if (stage === 2 && npc === "H00G" && remainingCamps().length === 0) {
    advance(h, 3);
    return "三营已平，听完赵云的话再去常山北口过河";
  }
  if (npc === "n001") {
    if (stage === 3) {advance(h, 4); return "李儒委托 · 合力消灭 20 只豺狼";}
    if (stage === 4 && shared.ngno >= 20) {advance(h, 5, "I00X"); return "李儒已收报 · 每人宝箱 +2，去城中找药剂师学徒";}
  }
  if (npc === "n006") {
    if (stage === 5) {advance(h, 6); return "药师委托 · 击败狗头人，合力收集 10 根骨头";}
    if (stage === 6 && shared.nkob >= 10) {advance(h, 7, "I01F"); return "药师已收骨头 · 每人小型双倍经验药水，去城东北找果实能力者";}
  }
  if (npc === "n005") {
    if (stage === 7) {advance(h, 8); return "种子商委托 · 合力消灭蜥蜴领主";}
    if (stage === 8 && shared.N00J === 1) {advance(h, 9, "seed"); return "蜥蜴领主已伏诛 · 每人 10 种子，县榜已张贴宝刀初现";}
  }
  return "";
}

/** 仅由东卷交互层核对存活主英雄、指定实例及 256 距离后调用。 */
export function questNear(h: Actor, npc: string): string {
  if (npc === "n00T" || npc === "n00W") return collect(h, npc);
  const story = storyNear(h, npc);
  const water = npc === "n000" || npc === "well" ? waterNear(h, npc) : "";
  return story + (story.length > 0 && water.length > 0 ? " · " : "") + water;
}

function sideOption(board: string): EastOption {
  const axe = board === "n00T", id = axe ? "I09D" : "I0D2";
  const requirement = axe ? (stage >= 9 ? "" : "先向种子商交付") :
    (shared.efon >= 100 ? "" : "木头房树人 " + shared.efon + "/100");
  const status = side[id] === undefined ? requirement : side[id] === 0 ? "已完成" : "还需击败 " + side[id] + " 名";
  const detail = axe ? "常山西北巡营路，击败邓茂、程远志，拾取双板斧。" : "击败树王，荆州首次遭到致命攻击时无敌 15 秒，再恢复至半血。";
  return {id: "quest_" + id, tag: "队伍", icon: id, label: labels[id], detail,
    disabled: status.length > 0 ? status : undefined, confirm: "全队只可接取一次。" + detail};
}

const hints: Record<string, string> = {
  H00G: "大牢往西沿山路下坡，向北可见黄巾巡兵。三营需等图斯卡指路后再讨伐。",
  n000: "西岸往北是取水岸。张宝在西北，张梁在东北小岛对岸的接战点，张角驻守南营。展开舆图可定位三营。",
  well: "空瓶装满后沿河向南，回到西岸的图斯卡身旁交付。",
  n001: "接下我的委托后再清理林道。豺狼满 20 只就回报，我会给每人一只宝箱 +2。",
  n006: "白骨坡的狗头人有三分之一的机会留下骨头，队伍共用。交齐可得小型双倍经验药水。",
  n005: "认准蜥蜴领主，普通火蜥蜴交不了差。回报后每人得 10 种子，县榜也会张贴新告示。"
};
export function questOptions(h: Actor, npc: string): EastOption[] {
  const {active, pending} = journal(playerOf(h)), result: EastOption[] = [];
  if (hints[npc]) result.push({id: "quest_hint", tag: "队伍", label: "听取线索", detail: objective()});
  for (const id of pending) result.push({id: "quest_claim_" + id, tag: "个人", label: "补领 · " + rewardName(id),
    detail: "此前队伍交付时为你保留的奖励", icon: id === "seed" ? undefined : id});
  if (npc === "n000") result.push(...waterOptions(h));
  if (npc === "n00T" || npc === "n00W") result.push(sideOption(npc));
  for (const row of listings) {
    if (npc !== row.board && npc !== "n003") continue;
    const {id, name, board} = row, counts = active[id], {xp, gold} = hunts[id];
    const where = board === "n00T" ? "县榜" : "皇榜";
    const status = counts !== undefined ? (done(id, counts) ? "回" + where + "交付" : "进行中") : row.lock();
    result.push({id: "quest_" + id, icon: id, tag: "个人", label: name + " · " + progress(id, counts),
      detail: "目标附近 800 内计数，回" + where + "领 " + gold + " 金、" + xp + " 经验，可重接。",
      disabled: status.length > 0 ? status : undefined});
  }
  return result;
}

export function questAct(h: Actor, npc: string, action: string): string {
  const option = questOptions(h, npc).find(o => o.id === action);
  if (!option || option.disabled) return option?.disabled ?? "任务已更新";
  if (action === "quest_hint") return hints[npc];
  if (action === "quest_water" || action === "quest_auto") return waterAct(h, action);
  const {active, pending} = journal(playerOf(h));
  if (action.startsWith("quest_claim_")) {
    const id = action.slice("quest_claim_".length), index = pending.indexOf(id);
    if (index < 0 || !grant(h, id)) return "请腾出一个空格，奖励已保留";
    pending.splice(index, 1);
    return "已补领" + rewardName(id);
  }
  const id = action.slice("quest_".length);
  if (id === "I09D" || id === "I0D2") {
    side[id] = id === "I09D" ? 2 : 1;
    return "全队已接取" + labels[id] + " · " + option.detail;
  }
  active[id] = {};
  return "已接取" + option.label;
}

export function questTrack(h: Actor) {
  const {active, pending} = journal(playerOf(h));
  const personal: string[] = [];
  if (pending.length > 0) personal.push("找任务人补领奖励 ×" + pending.length);
  const water = waterTrack(h);
  if (water.length > 0) personal.push(water);
  if (questChallenge("I09D")) personal.push("队伍 · 宝刀剩 " + side.I09D);
  if (questChallenge("I0D2")) personal.push("队伍 · 讨伐树王");
  for (const row of listings) {
    const {id, board} = row;
    if (!active[id]) continue;
    personal.push(done(id, active[id]) ? row.name + "回" + (board === "n00T" ? "县榜" : "皇榜") : progress(id, active[id]));
  }
  return {track: objective(), personal: personal.slice(0, 2).join(" · ") + (personal.length > 2 ? " 等 " + personal.length + " 项" : "")};
}
