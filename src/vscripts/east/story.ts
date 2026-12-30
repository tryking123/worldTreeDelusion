import type { Actor } from "../combat";
import { asura, roster } from "../roster";
import { earlyScenes } from "./storyEarly";
import { lateScenes } from "./storyLate";

type Subtitle = { speaker: string; text: string; index: number; total: number };
type Scene = { id: string; hero: string; after?: (this: void) => void };
declare global {
  interface CustomNetTableDeclarations { wtd_story: { current: Subtitle } }
}

const scenes = {...earlyScenes, ...lateScenes};
const queue: Scene[] = [];
const state: Partial<Record<string, "queued" | "done">> = {};
let index = 0, until = 0;

export function heroName(h: Actor): string {
  if (h.wtdId === asura[0]) return asura[1];
  return roster.find(row => row[0] === h.wtdId)?.[1] ?? "主角";
}

export function scenePending(id: string) { return state[id] === "queued"; }
export function sceneDone(id: string) { return state[id] === "done"; }

/** 主线是队伍共享的。收到第一笔触发时锁定说话人和后续动作，重进区域不重放。 */
export function playScene(id: string, after?: (this: void) => void, hero = "主角"): boolean {
  if (state[id]) return false;
  state[id] = "queued";
  queue.push({id, hero, after});
  return true;
}

/** 每局只在东卷主循环推进一次。使用游戏时间，暂停和重连不会跳过台词或重复发奖。 */
export function tickStory() {
  if (queue.length === 0) return;
  const now = GameRules.GetGameTime();
  if (now < until) return;
  const scene = queue[0], lines = scenes[scene.id];
  if (!lines || index >= lines.length) {
    if (!lines) print("[WTD-EAST] missing scene", scene.id);
    queue.shift();
    state[scene.id] = "done";
    index = until = 0;
    CustomNetTables.SetTableValue("wtd_story", "current", {speaker: "", text: "", index: 0, total: 0});
    scene.after?.();
    return;
  }
  const [name, line, delay] = lines[index++];
  const speaker = name === "主角" ? scene.hero : name;
  const text = line.split("{hero}").join(scene.hero);
  CustomNetTables.SetTableValue("wtd_story", "current", {speaker, text, index, total: lines.length});
  // J27421、27872 以含说话人的 UTF-8 字节数除以 15。短句至少留出阅读时间。
  until = now + (delay ?? Math.max(1.5, (speaker + "：" + text).length / 15));
}
