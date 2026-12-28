import {Actor,live} from "../combat";
import {inventory} from "../items/state";
import {dropQuestReward,questStage} from "./quests";
import type {EastOption} from "./types";

// J39787–39803 攻击常山赵云改为对话确认。先交清常山主线，避免挑战中无法报告。
let phase:"ready"|"fighting"|"done"="ready";
const gift="modifier_wtd_zhao_gift";

export function zhaoFighting() {return phase==="fighting";}
export function zhaoCompleted() {return phase==="done";}
export function zhaoRecord() {return "反客为主"+(phase==="done"?"已完成 · 友军每秒回血 +35":phase==="fighting"?"挑战中":"待完成");}
export function zhaoSpawns() {
  return zhaoFighting()?[{raw:"H00G",anchor:"wtd_c01_guide",count:1}]:[];
}

export function zhaoOffer(h:Actor):EastOption {
  const disabled=phase==="done"?"已完成":zhaoFighting()?"挑战中":questStage()<3?"先向赵云终报":
    h.GetLevel()<100?"需要 100 级":!live(h) || h.IsIllusion() || !h.IsRealHero() ||
    h.GetTeamNumber()!==DotaTeam.GOODGUYS || (h as Actor & {trial?:unknown}).trial!==undefined ||
    inventory(h).counters.sparring===1?"当前无法挑战":undefined;
  return {id:"zhao_challenge",tag:"队伍",icon:"I00J",label:"反客为主 · 挑战赵云心魔",
    detail:phase==="done"?"已获得全队增益，友军每秒恢复 35 点生命。":
      "常山终报后，100 级可发起。击败心魔掉落一把龙胆亮银枪，全队每秒回血 +35。",
    disabled,confirm:"将在常山大牢迎战 111 级赵云心魔。全队仅可完成一次，龙胆亮银枪掉在地上。确认挑战？"};
}

export function challengeZhao(h:Actor) {
  const lock=zhaoOffer(h).disabled;
  if(lock!==undefined) return lock;
  phase="fighting";
  GameRules.SendCustomMessage("反客为主 · 赵云心魔现身常山大牢，击败他可获得龙胆亮银枪。",0,0);
  return "赵云 · 过了我的心魔这一关，就把龙胆亮银枪送给你们。";
}

function grant(u:CDOTA_BaseNPC) {
  if(!live(u) || u.GetTeamNumber()!==DotaTeam.GOODGUYS || u.IsBuilding() || u.HasModifier(gift) ||
     u.GetUnitName().startsWith("npc_wtd_east_") || u.HasModifier("modifier_wtd_npc")) return;
  u.AddNewModifier(u,undefined,gift,{});
}

/** J54377–54401 首次击杀结算一把实物和全队 A0KK。复活、换体及后续召唤只补增益。 */
export function zhaoDefeated(pos:Vector) {
  if(!zhaoFighting()) return;
  phase="done";
  dropQuestReward("I00J",pos);
  for(const u of FindUnitsInRadius(DotaTeam.GOODGUYS,pos,undefined,FIND_UNITS_EVERYWHERE,UnitTargetTeam.FRIENDLY,
    UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.INVULNERABLE,FindOrder.ANY,false)) grant(u);
  GameRules.SendCustomMessage("反客为主已完成 · 友军每秒回血 +35。龙胆亮银枪落在赵云心魔倒下的位置。",0,0);
}

export function installZhao() {
  LinkLuaModifier(gift,"east/zhaoChallenge",LuaModifierMotionType.NONE);
  ListenToGameEvent("npc_spawned",e=>{
    if(phase!=="done") return;
    const u=EntIndexToHScript(e.entindex);
    if(u && u.IsBaseNPC()) grant(u);
  },undefined);
}

getfenv()[gift]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  RemoveOnDeath(){return false;},
  DeclareFunctions(){return [ModifierFunction.HEALTH_REGEN_CONSTANT];},
  GetModifierConstantHealthRegen(){return 35;}
};
