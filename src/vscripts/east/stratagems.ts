import {Actor,live} from "../combat";
import {group as beautyHeroes} from "../items/invitations";
import {inventory,notify} from "../items/state";
import {playerOf} from "../playerHero";
import {eastUnit} from "./cast";

// J41752、54188 两个全局一次性的奖励。重连、换英雄和怪物补位均沿用队伍记录。
let retreat=false;
type Progress="待完成"|"已完成"|"错过";
let beauty:Progress="待完成",chain:Progress="待完成",temple:Progress="待完成";
let snake:Progress="待完成";
let twins=false;

/** 队伍成就仅保存进度，临时战斗效果由地图自行处理。 */
export function stratagemSnapshot() {
  return {retreat,beauty,chain,temple,snake,twins};
}
export const feint="modifier_wtd_lu_feint";
const haste="modifier_wtd_retreat",armor="modifier_wtd_beauty";
const attack="modifier_wtd_chain";
const slow="modifier_wtd_temple",weak="modifier_wtd_twins";
const watch="modifier_wtd_xiahou_watch",mana="modifier_wtd_snake_mana",guns="modifier_wtd_ship_guns";
export function record() {
  return "走为上计"+(retreat?"已完成 · 友军移速 +10%":"待完成 · 生命不高于 2% 时输入 -hc")+
    "　美人计"+beauty+(beauty==="已完成"?" · 敌军护甲 −10%":"")+
    "　连环计"+chain+(chain==="已完成"?" · 友军攻击 +10%":"")+
    "　打草惊蛇"+snake+(snake==="已完成"?" · 友军每秒回蓝 1%，在场战舰攻击 +35":"")+
    "　暗渡陈仓"+temple+(temple==="已完成"?" · 敌军移速 −5%":"")+
    "　李代桃僵"+(twins?"已完成 · 敌军攻击 −10%":"待完成");
}
export function qualified(h:Actor) {
  return beautyHeroes.includes(h.wtdId!) || inventory(h).counters.I0E1===1;
}
function grant(u:CDOTA_BaseNPC) {
  if(!live(u) || !u.IsBaseNPC() || u.IsBuilding() || u.HasModifier("modifier_wtd_npc") || u.HasModifier("modifier_wtd_fort")) return;
  // 原图 A0MS、A0HO 均作用于全图地面和空中敌军，不作用于建筑。
  if(u.GetTeamNumber()===DotaTeam.BADGUYS && u.HasMovementCapability()) {
    if(temple==="已完成" && !u.HasModifier(slow)) u.AddNewModifier(u,undefined,slow,{});
    if(twins && !u.HasModifier(weak)) u.AddNewModifier(u,undefined,weak,{});
  }
  if(u.GetTeamNumber()===DotaTeam.GOODGUYS && chain==="已完成" && !u.HasModifier(attack)) u.AddNewModifier(u,undefined,attack,{});
  if(u.GetTeamNumber()===DotaTeam.GOODGUYS && snake==="已完成" && !u.HasModifier(mana)) u.AddNewModifier(u,undefined,mana,{});
  const mod=u.GetTeamNumber()===DotaTeam.GOODGUYS && retreat?haste:
    u.GetTeamNumber()===DotaTeam.BADGUYS && beauty==="已完成"?armor:undefined;
  if(mod && !u.HasModifier(mod)) u.AddNewModifier(u,undefined,mod,{});
}
function announce(text:string) {
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS) continue;
    const h=PlayerResource.GetSelectedHeroEntity(pid);
    if(h) notify(h,text);
  }
  for(const u of FindUnitsInRadius(DotaTeam.GOODGUYS,Vector(0,0,0),undefined,FIND_UNITS_EVERYWHERE,
    UnitTargetTeam.BOTH,UnitTargetType.HERO+UnitTargetType.BASIC,
    UnitTargetFlags.INVULNERABLE+UnitTargetFlags.MAGIC_IMMUNE_ENEMIES,FindOrder.ANY,false)) grant(u);
}
export function markRetreat() {
  if(retreat) return "";
  retreat=true;
  const text="三十六计 · 走为上计已完成，友军本局移速 +10%";
  announce(text);
  return text;
}
export function dongDefeated(attacker?:CDOTA_BaseNPC) {
  if(beauty!=="待完成") return;
  const pid=attacker?playerOf(attacker):-1;
  const h=pid>=0?PlayerResource.GetSelectedHeroEntity(pid as PlayerID) as Actor|undefined:undefined;
  const eligible=h && h.GetTeamNumber()===DotaTeam.GOODGUYS &&
    (h.wtdId==="E00N" || inventory(h).counters.I0E1===1 || (attacker===h && !h.IsIllusion() && qualified(h)));
  beauty=eligible?"已完成":"错过";
  announce(eligible?"三十六计 · 美人计已完成，敌军本局护甲 −10%":
    "美人计未完成 · 须由符合条件的英雄抢在吕布之前击杀董卓");
}
export function chainFleet(alive:boolean) {
  if(chain!=="待完成") return;
  chain=alive?"已完成":"错过";
  announce(alive?"三十六计 · 连环计已完成，友军本局攻击力 +10%":"连环计未完成 · 须在夏侯恩存活时击沉全部战舰");
}

/** J54273–54305 以受击单位为圆心。只有触发那一刻的敌舰获得额外攻击，之后的补位不继承。 */
export function fleetDamage(xiahou:CDOTA_BaseNPC,e:ModifierInstanceEvent) {
  if(snake!=="待完成" || !live(xiahou) || xiahou.GetTeamNumber()!==DotaTeam.BADGUYS ||
    !e.attacker || e.attacker.IsNull() || e.attacker.GetUnitName()!==eastUnit("hbsh",true) ||
    e.unit.GetAbsOrigin().__sub(xiahou.GetAbsOrigin()).Length2D()>600) return;
  snake="已完成";
  for(const ship of FindUnitsInRadius(DotaTeam.BADGUYS,Vector(0,0,0),undefined,FIND_UNITS_EVERYWHERE,
    UnitTargetTeam.FRIENDLY,UnitTargetType.BASIC,UnitTargetFlags.INVULNERABLE,FindOrder.ANY,false)) {
    if(live(ship) && ship.GetTeamNumber()===DotaTeam.BADGUYS && ship.GetUnitName()===eastUnit("hbsh",true) &&
      !ship.HasModifier(guns)) ship.AddNewModifier(ship,undefined,guns,{});
  }
  announce("三十六计 · 打草惊蛇已完成，友军每秒回复 1% 最大法力，当前敌方战舰攻击 +35");
}

export function closeFleetChallenge() {
  if(snake==="待完成") snake="错过";
}

/** J54479–54500 首次阵亡决定结果。法王复活或同名攻城首领不再参与。 */
export function templeFallen(shrineFirst:boolean) {
  if(temple!=="待完成") return;
  temple=shrineFirst?"已完成":"错过";
  announce(shrineFirst?"三十六计 · 暗渡陈仓已完成，敌军本局移速 −5%":
    "暗渡陈仓未完成 · 须抢在骷髅法王之前击破神殿");
}

/** J54101–54118 邓茂和程远志双双倒下，双板斧由任务模块单独发放。 */
export function twinDefeated() {
  if(twins) return;
  twins=true;
  announce("三十六计 · 李代桃僵已完成，敌军本局攻击 −10%");
}
export function installStratagems() {
  for(const name of [feint,haste,armor,attack,slow,weak,watch,mana,guns]) LinkLuaModifier(name,"east/npc",LuaModifierMotionType.NONE);
  ListenToGameEvent("npc_spawned",e=>{
    const u=EntIndexToHScript(e.entindex);
    if(!u || !u.IsBaseNPC()) return;
    if(snake==="待完成" && u.GetUnitName()===eastUnit("H00V",true) && !u.HasModifier(watch))
      u.AddNewModifier(u,undefined,watch,{});
    if(retreat || beauty==="已完成" || chain==="已完成" || temple==="已完成" || twins || snake==="已完成") grant(u);
  },undefined);
}
