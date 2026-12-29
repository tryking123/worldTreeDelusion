import type {Actor,Combat} from "./combat";
import {playerOf} from "./playerHero";

type Unit=CDOTA_BaseNPC;
type Cues=Partial<Record<string,string>>;
type Bank={
  hero:Record<string,Cues>;monster:Record<string,Cues>;skill:Record<string,Cues>;
  units:Record<string,string>;materials:Record<string,{weapon:string;armor:string}>;
  weapon:Record<string,Cues>;durations:Record<string,string>;
};
let bank:Bank|undefined;
function load() {
  const data=LoadKeyValues("scripts/npc/wtd_sounds.txt") as Bank|undefined;
  if(data?.hero && data.monster && data.skill) bank=data;
}
export function precacheAudio(context:CScriptPrecacheContext) {
  load();
  if(bank) PrecacheResource("soundfile","soundevents/wtd_war3.vsndevts",context);
}

// 语音按玩家冷却。切换英雄、英雄重生和再次选择共用一个频道。
const nextLine:Partial<Record<PlayerID,number>>={};
function voice(pid:PlayerID,id:string,action:string) {
  const name=bank?.hero[id]?.[action];
  if(!name || !bank || pid<0) return;
  const p=PlayerResource.GetPlayer(pid),now=GameRules.GetGameTime();
  if(!p || (nextLine[pid] ?? -1000)>now) return;
  const order=action==="move" || action==="attack";
  nextLine[pid]=now+Math.max(order?3.2:.65,Number(bank.durations[name] ?? 0)+.12);
  EmitSoundOnClient(name,p);
}
export function medalSound(h:Actor) {
  const name=bank?.skill.medal?.upgrade;
  if(!name) return;
  const p=PlayerResource.GetPlayer(playerOf(h));
  if(p) EmitSoundOnClient(name,p);
}
export function readySound(h:Actor) {
  if(!bank || !h.wtdId || !h.IsAlive() || h.IsIllusion()) return;
  const pid=playerOf(h);
  if(pid>=0 && PlayerResource.GetSelectedHeroEntity(pid)===h) voice(pid,h.wtdId,"spawn");
}
export function orderSound(e:ExecuteOrderFilterEvent) {
  const pid=e.issuer_player_id_const,order=e.order_type;
  if(!bank || pid<0 || GameRules.IsGamePaused() || !PlayerResource.IsValidPlayerID(pid)) return;
  const attack=order===UnitOrder.ATTACK_MOVE || order===UnitOrder.ATTACK_TARGET;
  if(!attack && order!==UnitOrder.MOVE_TO_POSITION && order!==UnitOrder.MOVE_TO_TARGET) return;
  const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
  if(!h?.wtdId || !h.IsAlive() || h.IsIllusion() || playerOf(h)!==pid) return;
  for(const k in e.units) if(e.units[k]===h.entindex()) {
    voice(pid,h.wtdId,attack?"attack":"move");
    break;
  }
}

// 音效跟随播放位置。相互远离的队员不会抢占对方战斗区域的混音额度。
const deadlines=new WeakMap<Unit,Record<string,number>>();
const nearby:Record<string,number>={};
function admit(u:Unit,channel:string,delay:number,areaDelay=0) {
  const now=GameRules.GetGameTime();
  let timers=deadlines.get(u);
  if(!timers) {timers={};deadlines.set(u,timers);}
  if((timers[channel] ?? -1000)>now) return false;
  if(areaDelay>0) {
    const p=u.GetAbsOrigin(),key=channel+"_"+Math.floor(p.x/1400)+"_"+Math.floor(p.y/1400);
    if((nearby[key] ?? -1000)>now) return false;
    nearby[key]=now+areaDelay;
  }
  timers[channel]=now+delay;
  return true;
}
function raw(u:Unit) {
  return (u as Actor).wtdId ?? (u as Unit & {wtdSource?:string}).wtdSource ?? bank?.units[u.GetUnitName()];
}
export function deathSound(u:Unit) {
  if(!bank || !IsValidEntity(u)) return;
  const id=raw(u);
  if(!id || u.IsIllusion()) return;
  const hero=!!(u as Actor).wtdId;
  const sound=(hero?bank.hero:bank.monster)[id]?.death;
  if(sound && admit(u,"death",.25,hero || u.IsAncient()?0:.34))
    EmitSoundOnLocationWithCaster(u.GetAbsOrigin(),sound,u);
}

// 同一次施法的范围伤害、持续伤害和附加状态只认第一个落点。
type Spell=Combat & {soundKey?:string;impactPlayed?:boolean};
export function castSound(c:Spell) {
  if(!bank) return;
  const key=c.a.GetAbilityName();
  c.soundKey=key==="wtd_h000_q" && c.a.GetAutoCastState()?key+"_fire":key;
  const row=bank.skill[c.soundKey];
  if(!row) return;
  // 盾牌守卫先格挡，1.2 秒后才扇扫。打断时没有落点音。
  if(key==="wtd_h006_q") return;
  if(row.cast) EmitSoundOn(row.cast,c.h);
  if(row.loop) EmitSoundOnLocationWithCaster(c.p,row.loop,c.h);
  if(!row.cast && !row.loop && row.hit) {
    // 只有目标音的技能包含召唤、祝福、驱散等无伤害能力。
    EmitSoundOnLocationWithCaster(c.p,row.hit,c.h);
    c.impactPlayed=true;
  }
}
export function spellContact(c:Spell,u:Unit,p?:Vector) {
  if(!bank || c.impactPlayed || !IsValidEntity(c.h)) return;
  if(!c.soundKey && !c.a.IsPassive()) return;
  const key=c.soundKey ?? c.a.GetAbilityName();
  const id=key==="wtd_h000_q" && c.s.fire===1?key+"_fire":key;
  const row=bank.skill[id];
  if(!row) return;
  const sound=row.hit ?? (!c.soundKey?row.cast:undefined);
  if(!sound || (!c.soundKey && !admit(c.h,"contact",.5))) return;
  c.impactPlayed=true;
  EmitSoundOnLocationWithCaster(p ?? u.GetAbsOrigin(),sound,c.h);
}
export function igniteSound(c:Spell,p:Vector) {
  const sound=bank?.skill.wtd_h01e_q_fire?.cast;
  if(sound && IsValidEntity(c.h)) EmitSoundOnLocationWithCaster(p,sound,c.h);
}

/** 敌人成功支付技能消耗后播放一次，命中音优先放在目标处。 */
export function enemySpell(u:Unit,id:string,t?:Unit,point?:Vector) {
  const row=bank?.skill[id];
  if(!row || !admit(u,"spell_"+id,.48,.16)) return;
  if(row.cast) EmitSoundOn(row.cast,u);
  const p=point ?? (t ?? u).GetAbsOrigin();
  if(row.loop) EmitSoundOnLocationWithCaster(p,row.loop,u);
  if(row.hit && id!=="A03W" && id!=="A03U" && id!=="A0KZ" && (t || !row.cast))
    EmitSoundOnLocationWithCaster(p,row.hit,u);
}
export function enemyImpact(u:Unit,id:string,t:Unit) {
  const hit=bank?.skill[id]?.hit;
  if(hit && admit(u,"impact_"+id,.38,.12)) EmitSoundOnLocationWithCaster(t.GetAbsOrigin(),hit,u);
}

// 全局攻击事件由英雄常驻修饰器接收，同一攻击者只在第一个回调播放。
export function launchSound(u:Unit) {
  if(!bank || (u as Actor).wtdId || u.IsIllusion()) return;
  const id=raw(u),row=id && bank.monster[id];
  if(!row || !admit(u,"launch",.24)) return;
  // 首领第一次出手才播放登场音，避免开局全图营地同时喊话。
  if(row.spawn && u.IsAncient() && admit(u,"arrival",60,1.4)) {
    EmitSoundOn(row.spawn,u);
    return;
  }
  if(!row.attack) return;
  const speech=bank.durations[row.attack]!==undefined;
  if(speech?admit(u,"shout",9,3.5):admit(u,"swing",.35,.12)) EmitSoundOn(row.attack,u);
}
export function strikeSound(u:Unit,t:Unit) {
  if(!bank || u.IsIllusion() || !IsValidEntity(t)) return;
  const from=raw(u),to=raw(t);
  if(!from || !to) return;
  const weapon=bank.materials[from]?.weapon,armor=bank.materials[to]?.armor;
  const sound=(weapon && armor && bank.weapon[weapon]?.[armor]) || bank.monster[from]?.hit;
  if(sound && admit(u,"strike",.24,.11)) EmitSoundOnLocationWithCaster(t.GetAbsOrigin(),sound,u);
}

declare global {
  interface CustomGameEventDeclarations {wtd_voice_select:{id:string}}
}
export function installAudio() {
  if(!bank) load();
  if(!bank) return;
  CustomGameEventManager.RegisterListener("wtd_voice_select",(source,e)=>{
    const pid=e.PlayerID,p=PlayerResource.GetPlayer(pid);
    if(!p || p.entindex()!==source || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS || typeof e.id!=="string") return;
    if(GameRules.State_Get()===GameState.HERO_SELECTION) {
      if(e.id.length===4 && e.id!=="U006") voice(pid,e.id,"select");
      return;
    }
    const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
    if(h?.wtdId && h.IsAlive() && !h.IsIllusion() && playerOf(h)===pid) voice(pid,h.wtdId,"select");
  });
}
