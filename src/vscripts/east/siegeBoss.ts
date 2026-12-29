import {live,particle,visuals} from "../combat";
import {eastFlight} from "../spellFx";
import {enemySpell} from "../audio";
import {eastUnit} from "./cast";
import {arenaBoundary} from "./arenaRules";
import {city} from "./city";
import {applyMonster,Enemy} from "./monsterUnit";

type General=Enemy & {wtdCommand?:Fight};
type Fight={raw:string;ready:number;strike:number;images:CDOTA_BaseNPC[];targets:CDOTA_BaseNPC[]};
type Mod=CDOTA_Modifier_Lua;
const master="modifier_wtd_commander",curse="modifier_wtd_ganning",image="modifier_wtd_mirror";
const officers=["N00E","O007","O008","U004","N00F","E003"];
const foes=UnitTargetType.HERO+UnitTargetType.BASIC;
function enemy(v:CDOTA_BaseNPC|undefined):v is CDOTA_BaseNPC {
  return live(v) && v.GetTeamNumber()===DotaTeam.GOODGUYS && !v.IsInvulnerable() && !v.HasModifier("modifier_wtd_npc");
}
function active(u:General,f:Fight) {
  return city.stage==="defending" && live(u) && u.GetTeamNumber()===DotaTeam.BADGUYS && u.wtdCommand===f;
}
function area(pos:Vector,r:number) {
  return FindUnitsInRadius(DotaTeam.BADGUYS,pos,undefined,r,UnitTargetTeam.ENEMY,foes,
    UnitTargetFlags.MAGIC_IMMUNE_ENEMIES,FindOrder.CLOSEST,false).filter(enemy);
}
function fx(u:General,p:Vector,asset:string,size:number) {
  const id=ParticleManager.CreateParticle(particle(asset,u,size),ParticleAttachment.WORLDORIGIN,u);
  ParticleManager.SetParticleControl(id,0,p);
  ParticleManager.SetParticleControl(id,1,Vector(size,0,0));
  ParticleManager.ReleaseParticleIndex(id);
}
function damage(u:General,v:CDOTA_BaseNPC,n:number,kind=DamageTypes.MAGICAL) {
  if(enemy(v) && live(u)) ApplyDamage({attacker:u,victim:v,damage:n,damage_type:kind,damage_flags:DamageFlag.NO_SPELL_LIFESTEAL});
}
function free(u:CDOTA_BaseNPC) {return !u.IsStunned() && !u.IsSilenced() && !u.IsHexed();}
function pay(u:General,mana:number) {
  if(!free(u) || u.GetMana()<mana) return false;
  u.SetMana(u.GetMana()-mana);
  return true;
}

// J32529–32576 毁灭。以施法点为圆心连续刺出十道，每道独立判定，死亡打断后续地刺。
function ravage(u:General,f:Fight) {
  const center=u.GetAbsOrigin();
  u.StartGesture(GameActivity.DOTA_CAST_ABILITY_4);
  fx(u,center,visuals.earth,260);
  let i=0;
  u.SetContextThink("wtd_ravage",()=>{
    if(!active(u,f) || (i===0 && !free(u))) return undefined;
    i++;
    const a=i*Math.PI/5,dir=Vector(Math.cos(a),Math.sin(a),0);
    const end=center.__add(dir.__mul(700));
    fx(u,center.__add(dir.__mul(500)),visuals.earth,200);
    for(const v of FindUnitsInLine(DotaTeam.BADGUYS,center,end,undefined,200,UnitTargetTeam.ENEMY,foes,UnitTargetFlags.NONE)) {
      if(!enemy(v) || v===city.fort || v.IsMagicImmune()) continue;
      v.AddNewModifier(u,undefined,"modifier_stunned",{duration:2});
      damage(u,v,u.GetMaxMana()*1.5);
    }
    return i<10?.1:undefined;
  },.5);
}

// 真实攻击单位承担镜像的寻路、目标选择与受击。镜像不登记为攻城本体，也不复制召唤技能。
function split(u:General,f:Fight) {
  const origin=u.GetAbsOrigin();
  fx(u,origin,visuals.dark,260);
  u.SetContextThink("wtd_mirrors",()=>{
    if(!active(u,f) || !u.wtdMonsterStats) return undefined;
    for(let i=1;i<=9;i++) {
      const a=i*2*Math.PI/9,p=origin.__add(Vector(185*Math.cos(a),185*Math.sin(a),0));
      const copy=CreateUnitByName(eastUnit("E003",true),p,true,u,u,DotaTeam.BADGUYS);
      if(!live(copy)) continue;
      applyMonster(copy,"E003",u.wtdMonsterStats);
      copy.SetHealth(Math.max(1,u.GetHealth()));
      copy.AddNewModifier(u,undefined,image,{duration:10});
      copy.AddNewModifier(u,undefined,"modifier_kill",{duration:10});
      copy.SetIdleAcquire(true);
      const v=u.GetAttackTarget();
      if(enemy(v)) copy.MoveToTargetToAttack(v);
      else if(live(city.fort)) copy.MoveToPositionAggressive(city.fort.GetAbsOrigin());
      f.images.push(copy);
    }
    return undefined;
  },.5);
}

export function commandSpawn(raw:string,u:General) {
  if(!officers.includes(raw)) return;
  u.wtdCommand={raw,ready:0,strike:0,images:[],targets:[]};
  u.AddNewModifier(u,undefined,master,{});
}
export function commandRemove(u:General) {
  if(!IsValidEntity(u) || u.IsNull() || !u.wtdCommand) return;
  const f=u.wtdCommand;
  delete u.wtdCommand;
  for(const v of f.images) if(live(v)) UTIL_Remove(v);
  for(const v of f.targets) if(live(v)) v.RemoveModifierByNameAndCaster(curse,u);
  if(u.IsAlive()) u.RemoveModifierByName(master);
}

export function commandTick(u:General,now:number) {
  const f=u.wtdCommand;
  if(!f || f.raw!=="E003" || now<f.strike || !active(u,f) || !free(u)) return;
  f.images=f.images.filter(live);
  const v=area(u.GetAbsOrigin(),800).find(t=>t.IsRealHero() && !t.IsIllusion() && !t.IsMagicImmune());
  if(!v || !pay(u,150)) return;
  // J32677–32690，负伤害信号触发瞬击，拉向技能命中当刻的位置。
  f.strike=now+20;
  enemySpell(u,"A0G2",v);
  eastFlight(u,v.GetAbsOrigin(),.12,v);
  const p=u.GetAbsOrigin();
  fx(u,v.GetAbsOrigin(),visuals.dark,145);
  v.AddNewModifier(u,undefined,"modifier_stunned",{duration:1.5});
  damage(u,v,u.wtdMonsterStats?.agi ?? 0);
  u.SetContextThink("wtd_shadow_pull",()=>{
    if(active(u,f) && enemy(v) && !v.IsMagicImmune()) FindClearSpaceForUnit(v,p,true);
    return undefined;
  },.3);
}

export function installCommanders() {
  for(const name of [master,curse,image]) LinkLuaModifier(name,"east/siegeBoss",LuaModifierMotionType.NONE);
  // J32596–32625 黄盖在受击前的生命上先扣 1 点，再结算 1 点神圣伤害。
  // 过滤器只处理这一本体，阻止高额单击抢在补血触发之前击杀。
  const mode=GameRules.GetGameModeEntity();
  mode.SetDamageFilter(function(e) {
    if(!arenaBoundary(e.entindex_attacker_const,e.entindex_victim_const)) return false;
    if(city.stage!=="defending" || e.damage<=.2) return true;
    const v=EntIndexToHScript(e.entindex_victim_const) as General|undefined;
    if(v?.wtdCommand?.raw==="O008") e.damage=2;
    return true;
  },mode);
}

function attack(u:General,f:Fight,v:CDOTA_BaseNPC) {
  const now=GameRules.GetGameTime();
  if(now<f.ready || !enemy(v)) return;
  if(f.raw==="O008" && RandomInt(1,3)===1 && pay(u,90)) {
    enemySpell(u,"A0FY");
    f.ready=now+35;ravage(u,f);
  } else if(f.raw==="N00F" && v!==city.fort && !v.IsMagicImmune() && RandomInt(1,7)===1 && pay(u,500)) {
    // A0G0 最高物编等级 5，每秒 1000，持续 5 秒。
    f.ready=now+60;f.targets=[v];
    enemySpell(u,"A0G0",v);
    fx(u,v.GetAbsOrigin(),visuals.fire,150);
    v.AddNewModifier(u,undefined,curse,{duration:5});
  } else if(f.raw==="E003" && RandomInt(1,7)===1 && pay(u,50)) {
    enemySpell(u,"A0G1");
    f.ready=now+40;split(u,f);
  }
}

function state(m:Mod) {return (m.GetParent() as General).wtdCommand;}
const env=getfenv();
env[master]={
  IsHidden(){return true;},IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ATTACK_LANDED,
    ModifierFunction.ON_TAKEDAMAGE,ModifierFunction.HEALTH_REGEN_PERCENTAGE,ModifierFunction.PREATTACK_CRITICALSTRIKE,
    ModifierFunction.EVASION_CONSTANT,ModifierFunction.MAGICAL_RESISTANCE_BONUS];},
  GetModifierHealthRegenPercentage(this:Mod){return state(this)?.raw==="N00E"?23:0;},
  GetModifierPreAttack_CriticalStrike(this:Mod){if(IsServer() && state(this)?.raw==="E003" && RandomInt(1,100)<=15) return 250;},
  GetModifierEvasion_Constant(this:Mod){return state(this)?.raw==="E003"?25:0;},
  GetModifierMagicalResistanceBonus(this:Mod){
    const raw=state(this)?.raw;
    return raw==="O008"?99:raw==="E003"?30:0;
  },
  OnAttackStart(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==this.GetParent()) return;
    const u=e.attacker as General,f=u.wtdCommand;
    if(f && active(u,f)) attack(u,f,e.target);
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    // OnAttackLanded 中的攻击力尚未扣护甲。程普与卢瑟儿只按实际普攻伤害回血。
    if(!IsServer() || e.attacker!==this.GetParent() || e.damage_category!==DamageCategory.ATTACK ||
       e.damage<=0 || e.unit===city.fort || e.unit.IsBuilding() || e.unit.GetTeamNumber()!==DotaTeam.GOODGUYS) return;
    const u=e.attacker as General,f=u.wtdCommand;
    if(f && (f.raw==="U004" || f.raw==="E003") && active(u,f)) u.Heal(e.damage*(f.raw==="U004"?1:.25),undefined);
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==this.GetParent()) return;
    const u=e.attacker as General,f=u.wtdCommand,v=e.target;
    if(!f || !active(u,f) || !live(v) || v.GetTeamNumber()!==DotaTeam.GOODGUYS) return;
    if(f.raw==="O007") {
      enemySpell(u,"A0HG",v);
      // J32487–32517 太史慈，A0HG 主箭以外至多六个目标。额外伤害不再触发箭矢。
      const hits=[v,...area(u.GetAbsOrigin(),750).filter(t=>t!==v).slice(0,6)];
      for(const t of hits) {
        if(t!==v) damage(u,t,e.original_damage,DamageTypes.PHYSICAL);
        const structure=t===city.fort || t.IsBuilding();
        damage(u,t,structure?50.01:t.GetMaxHealth()*.03,structure?DamageTypes.PURE:DamageTypes.MAGICAL);
      }
    } else if(f.raw==="E003" && v!==city.fort && !v.IsBuilding()) {
      if(RandomInt(1,100)<=10) v.AddNewModifier(u,undefined,"modifier_stunned",{duration:1});
      for(const t of area(v.GetAbsOrigin(),350)) if(t!==v) damage(u,t,e.original_damage*.4,DamageTypes.PHYSICAL);
    }
  }
};
env[image]={
  IsHidden(){return true;},IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.DAMAGEOUTGOING_PERCENTAGE,ModifierFunction.INCOMING_DAMAGE_PERCENTAGE];},
  GetModifierDamageOutgoing_Percentage(){return -80;},
  GetModifierIncomingDamage_Percentage(){return 100;}
};
env[curse]={
  IsPurgable(){return false;},
  GetTexture(){return "doom_bringer_doom";},
  CheckState(){return {[ModifierState.SILENCED]:true,[ModifierState.MUTED]:true};},
  OnCreated(this:Mod){
    if(!IsServer()) return;
    this.StartIntervalThink(1);
    this.OnIntervalThink!();
  },
  OnIntervalThink(this:Mod){
    const u=this.GetCaster() as General|undefined,t=this.GetParent();
    if(!u || !live(u) || !u.wtdCommand || !active(u,u.wtdCommand) || !enemy(t)) {this.Destroy();return;}
    if(this.GetStackCount()>=5) return;
    this.IncrementStackCount();damage(u,t,1000);
  }
};
