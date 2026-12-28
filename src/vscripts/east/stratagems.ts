import {Actor,live} from "../combat";
import {group as beautyHeroes} from "../items/invitations";
import {inventory,notify} from "../items/state";
import {playerOf} from "../playerHero";

// J41752、54188 两个全局一次性的奖励。重连、换英雄和怪物补位均沿用队伍记录。
let retreat=false;
type Progress="待完成"|"已完成"|"错过";
let beauty:Progress="待完成",chain:Progress="待完成";
export const feint="modifier_wtd_lu_feint";
const haste="modifier_wtd_retreat",armor="modifier_wtd_beauty";
const attack="modifier_wtd_chain";
export function record() {
  return "走为上计"+(retreat?"已完成 · 友军移速 +10%":"待完成 · 生命不高于 2% 时输入 -hc")+
    "　美人计"+beauty+(beauty==="已完成"?" · 敌军护甲 −10%":"")+
    "　连环计"+chain+(chain==="已完成"?" · 友军攻击 +10%":"");
}
export function qualified(h:Actor) {
  return beautyHeroes.includes(h.wtdId!) || inventory(h).counters.I0E1===1;
}
function grant(u:CDOTA_BaseNPC) {
  if(!live(u) || !u.IsBaseNPC() || u.IsBuilding() || u.HasModifier("modifier_wtd_npc") || u.HasModifier("modifier_wtd_fort")) return;
  if(u.GetTeamNumber()===DotaTeam.GOODGUYS && chain==="已完成" && !u.HasModifier(attack)) u.AddNewModifier(u,undefined,attack,{});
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
export function installStratagems() {
  for(const name of [feint,haste,armor,attack]) LinkLuaModifier(name,"east/npc",LuaModifierMotionType.NONE);
  ListenToGameEvent("npc_spawned",e=>{
    if(!retreat && beauty!=="已完成" && chain!=="已完成") return;
    const u=EntIndexToHScript(e.entindex);
    if(u && u.IsBaseNPC()) grant(u);
  },undefined);
}
