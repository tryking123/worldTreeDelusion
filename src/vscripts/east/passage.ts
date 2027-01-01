import {Actor, live} from "../combat";
import {playModelGesture} from "../modelFx";
import {playerOf} from "../playerHero";
import {findActor, point} from "./locations";
import {dropQuestReward, questStage, shareQuestReward} from "./quests";
import {tournament, tournamentPending} from "./arena";
import {heroName, playScene, scenePending} from "./story";
import {feint,qualified} from "./stratagems";
import type {EastOption} from "./types";

type Phase = "waiting" | "hua" | "audience" | "test" | "seek" | "lu" | "cross" | "gates";
type Spawn = {raw: string; anchor: string; count: number};
type Gate = {soldier: string; name: string; initial: number; target: number; bosses: [string, string][]};
const gates: Gate[] = [
  {soldier: "h00J", name: "盾战士", initial: 20, target: 50, bosses: [["E002", "孔秀"]]},
  {soldier: "e001", name: "弓箭手", initial: 13, target: 60, bosses: [["N009", "韩福"], ["H00K", "孟坦"]]},
  {soldier: "o006", name: "刀斧手", initial: 15, target: 50, bosses: [["H00L", "卞喜"]]},
  {soldier: "nskf", name: "火焰弓箭手", initial: 13, target: 70, bosses: [["H00M", "王植"]]},
  {soldier: "u002", name: "死灵法", initial: 15, target: 80, bosses: [["U003", "秦琪"]]}
];
let phase: Phase = "waiting", testUntil = 0, passed = 0, soldiers = 0;
const struck:Partial<Record<PlayerID,boolean>>={};
let dongOpen=false,dongUntil=0;
const defeated: Record<string, boolean> = {};
let escort: Actor | undefined, checkpoint = 0, lastMoved = 0, previous: Vector | undefined;

export function passageProgress() {
  // J28540、28749–56。第一届比武结束或人数不足跳过，冰龙才现身。
  return {luDead: phase === "gates" || (phase === "cross" && !scenePending("luDone") && !tournamentPending(1)), gates: passed};
}

/** 对话单位与敌人由两个不同的实体承载。试探期间保留交谈身份，不计入正式击杀。 */
export function passageHidden(id: string): boolean {
  if (id === "dragon") return !passageProgress().luDead;
  if (id === "hua") return phase === "hua";
  if (id === "dong" || id === "lu" || id === "horse") return phase === "lu" || phase === "cross" || phase === "gates";
  return false;
}

function checkpointName() {
  return checkpoint === 0 ? "关南马场" : "牵马路标 " + checkpoint;
}

// 下达跟随命令时保留本体。脱离、断线和寻路失败只回退马匹，不移动任何玩家。
function escortTick() {
  if (!escort) return;
  const horse = findActor("horse"), lu = findActor("lu");
  if (!horse) {escort = undefined; return;}
  const pos = horse.GetAbsOrigin(), now = GameRules.GetGameTime();
  if (lu && pos.__sub(lu.GetAbsOrigin()).Length2D() <= 500) {
    horse.Stop();
    escort = undefined;
    phase = "lu";
    playScene("horseReturned");
    dongOpen=true;
    dongUntil=now+4;
    return;
  }
  for (let i = checkpoint + 1; i <= 3; i++) {
    const stop = point("wtd_c02_horse_stop_0" + i);
    if (stop && stop.__sub(pos).Length2D() <= 540) checkpoint = i;
  }
  const pid = live(escort) ? playerOf(escort) : undefined;
  if (pid !== undefined && pid >= 0 && PlayerResource.GetSelectedHeroEntity(pid) === escort &&
      PlayerResource.GetConnectionState(pid) === ConnectionState.CONNECTED) {
    const distance = pos.__sub(escort.GetAbsOrigin()).Length2D();
    if (distance < 180 || !previous || previous.__sub(pos).Length2D() > 64) {
      previous = pos;
      lastMoved = now;
    }
    if (distance <= 2200 && now - lastMoved < 12) {
      if (distance > 160 && !horse.IsMoving()) horse.MoveToNPC(escort);
      return;
    }
  }
  horse.Stop();
  escort = undefined;
  const safe = point(checkpoint > 0 ? "wtd_c02_horse_stop_0" + checkpoint : "wtd_c02_steed");
  if (safe) FindClearSpaceForUnit(horse, safe, true);
}

/** 仅声明当前阶段允许的战斗实体。每批兵的补位及死亡去重交给统一遭遇管理。 */
export function passageSpawns(): Spawn[] {
  if (phase === "test" && GameRules.GetGameTime() >= testUntil) phase = "seek";
  if (phase === "seek") escortTick();
  if (phase === "hua") return [{raw: "N00R", anchor: "wtd_c02_axe", count: 1}];
  if (phase === "lu") {
    const rows=[{raw:"O005",anchor:"wtd_c02_arena",count:1}];
    if(dongOpen) rows.push({raw:"n002",anchor:"wtd_c02_mirror",count:1});
    return rows;
  }
  if (phase !== "gates" || passed >= gates.length) return [];
  const gate = gates[passed], anchor = "wtd_c03_gate_0" + (passed + 1);
  if (soldiers < gate.target) return [{raw: gate.soldier, anchor, count: gate.initial}];
  return gate.bosses.filter(([raw]) => !defeated[raw]).map(([raw]) => ({raw, anchor, count: 1}));
}

export function passageKill(raw: string, position: Vector): void {
  if(raw==="n002") {dongOpen=false;return;}
  if (phase === "hua" && raw === "N00R") {
    phase = "audience";
    dropQuestReward("I09I", position);
    playScene("huaDone");
    return;
  }
  if (phase === "lu" && raw === "O005") {
    phase = "cross";
    shareQuestReward("I021");
    dropQuestReward("I0A2", position);
    playScene("luDone", () => tournament(1));
    return;
  }
  if (phase !== "gates" || passed >= gates.length) return;
  const gate = gates[passed];
  if (soldiers < gate.target) {
    if (raw === gate.soldier) soldiers++;
    return;
  }
  if (defeated[raw] || !gate.bosses.some(([unit]) => unit === raw)) return;
  defeated[raw] = true;
  if (!gate.bosses.every(([unit]) => defeated[unit])) return;
  passed++;
  soldiers = 0;
  if (passed === gates.length) dropQuestReward("I0A7", position);
}

export function passageTrack(): string {
  if (phase === "cross" && !passageProgress().luDead) {
    return scenePending("luDone") ? "虎牢关 · 吕布已伏诛，听取下一步线索" : "第一届比武大会结束后，冰龙会在城西出现";
  }
  switch (phase) {
    case "waiting": return "";
    case "hua": return "虎牢关 · 击败守将华雄";
    case "audience": return "关门已开 · 到东北后山亭见董卓";
    case "test": return "吕布试探 · 只剩 1 血时输入 -hc 完成走为上计 · " + Math.max(0, Math.ceil(testUntil - GameRules.GetGameTime())) + " 秒";
    case "seek": return escort ? "护送赤兔到吕布身旁，别甩下马匹" : "到" + checkpointName() + "找赤兔，带回吕布身旁";
    case "lu": return dongOpen?"美人计 · 抢在吕布前击杀董卓 "+Math.max(0,Math.ceil(dongUntil-GameRules.GetGameTime()))+" 秒":"赤兔已归还 · 在后山亭击败吕布";
    case "cross": return scenePending("gate") ? "五关 · 等守卫盘问结束" : "找冰龙渡海，从五关东岸向西北找守关兵";
    case "gates": {
      if (passed >= gates.length) return "";
      const gate = gates[passed];
      const target = soldiers < gate.target ? gate.name + " " + soldiers + "/" + gate.target :
        gate.bosses.filter(([raw]) => !defeated[raw]).map(([, name]) => name).join("、");
      return "第 " + (passed + 1) + " 关 · 击败" + target;
    }
  }
}

export function passageNear(h: Actor, id: string): string {
  if (questStage() < 9) return "";
  // J28178–28203、28234–52、28267–92。战斗和十秒试探都从对白结束时算起。
  if (phase === "waiting" && id === "hua" && !scenePending("seedsDone") && !scenePending("huaChallenge")) {
    if (playScene("huaChallenge", () => {phase = "hua";})) return "华雄拔斧拦路，击败他方可进关";
  }
  if (phase === "audience" && id === "dong" && !scenePending("huaDone") && !scenePending("dong")) {
    playScene("dong", () => {
      phase = "test";
      testUntil = GameRules.GetGameTime() + 10;
    }, heroName(h));
  }
  if(phase==="test" && (id==="dong" || id==="lu") && !struck[playerOf(h)] && GameRules.GetGameTime()<testUntil) {
    const lu=findActor("lu");
    if(!lu) return "";
    struck[playerOf(h)]=true;
    lu.FaceTowards(h.GetAbsOrigin());
    playModelGesture(lu,"attack");
    h.Stop();
    h.AddNewModifier(lu,undefined,feint,{duration:10});
    h.SetHealth(1);
    return "吕布一击 · 剩余 1 生命，输入 -hc 回城完成走为上计";
  }
  if (phase === "seek" && id === "horse" && !escort) {
    const horse = findActor("horse");
    if (!horse) return "";
    escort = h;
    lastMoved = GameRules.GetGameTime();
    previous = horse.GetAbsOrigin();
    horse.MoveToNPC(h);
    return "赤兔已跟随你。"+beautyHint(h);
  }
  if (phase === "cross" && id === "guard" && passageProgress().luDead && !scenePending("gate")) {
    // J29710–88。守卫盘问完毕才解除第一关的保护，重复靠近不会重开关卡。
    playScene("gate", () => {
      phase = "gates";
      GameRules.SendCustomMessage("第三章 · 卢瑟儿的影子　击破五关，消灭影子军团的六名头领。",0,0);
    }, heroName(h));
  }
  return "";
}

export function dongExpired() {return dongOpen && (phase!=="lu" || GameRules.GetGameTime()>=dongUntil);}
function beautyHint(h:Actor) {
  return qualified(h)?"你符合美人计条件，交马后 4 秒内抢在吕布之前击杀董卓。":"你不符合美人计条件，交马后请符合条件的队友在 4 秒内击杀董卓。";
}

function hint(id: string) {
  if (id === "hua") return phase === "waiting" ? "李儒、药师、种子商三件差事，办完再找我。" : "关门已开，到东北角后山亭见董卓。";
  if (id === "guard" || id === "guard2") return "逐关击破守军引出守将。第二关的韩福与孟坦须全部击败。";
  if (id === "dong" || id === "lu" || id === "horse") {
    if (phase === "test") return "生命不超过 2% 时输入 -hc 回城，全队可获 10% 移速。";
    if (phase === "seek") return "靠近" + checkpointName() + "的赤兔，慢行带它回后山亭。走散时回最近经过的路标接手。";
    if (passageProgress().luDead) return "赤兔已归，向西找冰龙渡海。";
    return "先在虎牢关见过华雄，再到后山亭问董卓。";
  }
  return "";
}
export function passageOptions(h: Actor, id: string): EastOption[] {
  const clue = hint(id);
  if (clue.length === 0) return [];
  const track = passageTrack();
  const result: EastOption[] = [{id: "pass_hint", tag: "队伍", label: "询问行程", detail: track.length > 0 ? track : clue}];
  if (phase==="seek" && ["dong","lu","horse"].includes(id))
    result.push({id:"pass_beauty",tag:"三十六计",label:"美人计 · "+(qualified(h)?"符合条件":"不符合条件"),detail:beautyHint(h)});
  if (phase === "seek" && id === "horse" && escort && escort !== h)
    result.push({id: "pass_take", tag: "队伍", label: "接手牵马", detail: "赤兔将改为跟随你，沿路带它回后山亭。"});
  return result;
}

export function passageAct(h: Actor, id: string, action: string): string {
  if (!passageOptions(h, id).some(o => o.id === action)) return "行程已更新";
  if (action==="pass_beauty") return beautyHint(h);
  if (action === "pass_take") {
    escort = undefined;
    return passageNear(h, id);
  }
  return hint(id);
}
