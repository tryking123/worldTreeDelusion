import {Actor, live} from "../combat";
import {exchange, idOf, Instance, inventory, stored} from "../items/state";
import {award, playerOf} from "../playerHero";
import type {EastOption} from "./types";

const west = "wtd_c01_west", well = "wtd_c01_well";
type Route = {hero: Actor; life: number; issuing: boolean};
const routes: Partial<Record<PlayerID, Route>> = {};
const packedHint = "请从大背包取出水瓶";

function packedBottle(h: Actor) {
  const pid = playerOf(h);
  const own = (it: Instance) => it.labOwner === undefined && it.bound === pid;
  return stored(h, "I00G", own) || stored(h, "I00H", own);
}

// 只认本人领到的实物。背包也能交，测试瓶及队友的瓶子均不参与正式委托。
function bottle(h: Actor) {
  for (let i = 0; i < 9; i++) {
    const item = h.GetItemInSlot(i) as Instance | undefined;
    const id = idOf(item);
    if (item && (id === "I00G" || id === "I00H") && item.labOwner === undefined && item.bound === playerOf(h))
      return {index: i, full: id === "I00H"};
  }
}

/** 转生时等级基准归一，继承修罗和同等级的重复回调都不重发种子。 */
export function questLevel(h: Actor) {
  if (!h.IsRealHero() || h.IsIllusion() || PlayerResource.GetSelectedHeroEntity(playerOf(h)) !== h) return;
  const n = inventory(h).counters, rebirth = n.rebirth ?? 0, level = h.GetLevel();
  const before = n.eastRebirth === rebirth ? (n.eastLevel ?? 1) : 1;
  n.eastRebirth = rebirth;
  n.eastLevel = level;
  if (level > before) n.seed = (n.seed ?? 0) + (level - before) * ((n.deliveries ?? 0) >= 7 ? 3 : 2);
}

function route(h: Actor) {
  const pid = playerOf(h), current = routes[pid];
  if (current && (current.hero !== h || current.life !== (h.wtdLife ?? 0) || !live(h) || !bottle(h)
      || PlayerResource.GetConnectionState(pid) !== ConnectionState.CONNECTED)) delete routes[pid];
  return routes[pid];
}

/** 外部下令时只取消往返，不覆盖玩家刚下达的指令。 */
export function questCancelWater(pid: PlayerID) {
  if (!routes[pid]?.issuing) delete routes[pid];
}

function travel(h: Actor, target: string) {
  const current = route(h), marker = Entities.FindByName(undefined, target);
  if (!current || !marker) {
    questCancelWater(playerOf(h));
    return false;
  }
  // 只在抵达并成功换瓶后下达下一程，不按帧重发移动指令。
  current.issuing = true;
  h.MoveToPosition(marker.GetAbsOrigin());
  current.issuing = false;
  return true;
}

export function questWaterAuto(h: Actor): string {
  const pid = playerOf(h);
  if (route(h)) {
    questCancelWater(pid);
    h.Stop();
    return "已停止自动送水，保留当前水瓶";
  }
  const marker = Entities.FindByName(undefined, west);
  if (!live(h) || !marker || marker.GetAbsOrigin().__sub(h.GetAbsOrigin()).Length2D() > 256)
    return "请先靠近西岸图斯卡，再输入 ZDSS";
  const owned = bottle(h);
  if (owned?.full) return "请先将满瓶交给图斯卡";
  if (!owned && packedBottle(h)) return packedHint;
  if (!owned && !exchange(h, [], ["I00G"])) return "请腾出一个空格再领瓶";
  routes[pid] = {hero: h, life: h.wtdLife ?? 0, issuing: false};
  return travel(h, well) ? "已开启自动送水，手动下令或输入 ZDSS 可停止" : "取水岸暂不可用，已保留空瓶";
}

export function waterTrack(h: Actor) {
  const owned = bottle(h);
  if (!owned) {
    questCancelWater(playerOf(h));
    return packedBottle(h) ? "送水 · " + packedHint : "";
  }
  return (route(h) ? "自动" : "") + "送水 · " + (owned.full ? "回西岸找图斯卡" : "沿河北上取水");
}

export function waterOptions(h: Actor): EastOption[] {
  const n = inventory(h).counters, count = n.deliveries ?? 0;
  const active = route(h) !== undefined, detail = waterTrack(h);
  const lock = !active && packedBottle(h) ? "请先取出水瓶" : undefined;
  return [
    {id: "quest_water", tag: "个人", label: detail.length > 0 ? detail : "接取送水 · 领取空瓶", icon: "I00G",
      detail: "每瓶 " + (n.I0DD === 1 ? 45 : 35) + " 金、20 经验，" +
        (count >= 7 ? "累计 " + count + " 瓶，混水摸鱼已生效" : "已送 " + count + "/7 瓶，达标后每级多得 1 种子"),
      disabled: lock ?? (detail.length > 0 ? "已接取" : undefined)},
    {id: "quest_auto", tag: "个人", label: active ? "停止自动送水" : "自动送水 · ZDSS",
      detail: "自动领瓶并往返取水岸。手动下令或再次输入 ZDSS 即停止。", disabled: lock}
  ];
}

export function waterAct(h: Actor, action: string) {
  if (action === "quest_auto") return questWaterAuto(h);
  if (action !== "quest_water" || bottle(h)) return "送水状态已更新";
  if (packedBottle(h)) return packedHint;
  return exchange(h, [], ["I00G"]) ? "已领取空瓶，沿河向北走到取水岸" : "请腾出一格再领空瓶";
}

/** 与领瓶分开处理。换瓶失败时保留原物和进度，重复靠近不会凭空得奖。 */
export function waterNear(h: Actor, npc: string) {
  const owned = bottle(h);
  if (!owned || (owned.full ? npc !== "n000" : npc !== "well")) return "";
  const auto = route(h) !== undefined;
  const give = !owned.full ? ["I00H"] : auto ? ["I00G"] : [];
  if (!exchange(h, [owned.index], give)) {
    questCancelWater(playerOf(h));
    return "换瓶失败，原瓶已保留";
  }
  if (!owned.full) {
    if (auto) travel(h, west);
    return "海水已装满，返回西岸找图斯卡";
  }
  const n = inventory(h).counters, gold = n.I0DD === 1 ? 45 : 35;
  award(h, gold, ModifyGoldReason.UNSPECIFIED);
  h.AddExperience(20, ModifyXpReason.TOME_OF_KNOWLEDGE, false, true, 0);
  n.deliveries = (n.deliveries ?? 0) + 1;
  if (auto) travel(h, well);
  return "送水 " + n.deliveries + " 瓶 · +" + gold + " 金，+20 经验" +
    (n.deliveries === 7 ? " · 混水摸鱼，今后每级多得 1 种子" : "");
}
