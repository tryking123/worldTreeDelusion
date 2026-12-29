import {live,particle,visuals} from "../combat";
import {enemySpell} from "../audio";
import {findActor} from "./locations";

type Unit=CDOTA_BaseNPC & {wtdTroop?:Troop};
type Mod=CDOTA_Modifier_Lua;
type Troop={raw:string;ready:number;second:number;revive:number;shield:boolean;effects:CDOTA_Buff[]};

// 第 12–41 波。ncim 与前段共用火箭，交给 storyBoss。普通攻击单位无需挂空事件。
const magic="modifier_wtd_siege_spell",strike="modifier_wtd_siege_strike",armor="modifier_wtd_siege_armor";
const thorns="modifier_wtd_siege_thorns",skin="modifier_wtd_siege_skin",shield="modifier_wtd_siege_mana";
const crit="modifier_wtd_siege_crit",life="modifier_wtd_siege_life",ghost="modifier_wtd_siege_ghost";
const net="modifier_wtd_siege_net",blood="modifier_wtd_siege_blood",poison="modifier_wtd_siege_poison";
const fire="modifier_wtd_siege_fire",chill="modifier_wtd_siege_chill",ice="modifier_wtd_siege_ice";
const frenzy="modifier_wtd_siege_frenzy",howl="modifier_wtd_siege_howl",purge="modifier_wtd_siege_purge";
const lightning="modifier_wtd_siege_lightning",unholy="modifier_wtd_siege_unholy",vampire="modifier_wtd_siege_vampire";
const endurance="modifier_wtd_siege_endurance",drum="modifier_wtd_siege_drum";
const passive:Record<string,string>={
  nhhr:magic,nsra:magic,nvdg:magic,nane:strike,ehpr:armor,nrzt:thorns,nhrq:shield,nfel:strike,
  hrif:strike,emtg:skin,ncnk:life,otau:strike,nubw:strike,nfgu:strike,hkni:crit
};
const aura:Record<string,string>={nsth:unholy,nrvi:vampire,ncnk:endurance,even:drum,nfgu:vampire};
const range:Record<string,number>={orai:500,ndtp:250,nomg:600,nfrb:700,nlpr:800,nsth:600,nwzg:700,ncnk:250,nubw:500,nfgu:800};
let installed=false;
export function installTroops() {
  if(installed) return;
  installed=true;
  for(const name of [magic,strike,armor,thorns,skin,shield,crit,life,ghost,net,blood,poison,fire,chill,ice,
    frenzy,howl,purge,lightning,unholy,vampire,endurance,drum,unholy+"_aura",vampire+"_aura",endurance+"_aura",drum+"_aura"])
    LinkLuaModifier(name,"east/siegeTroops",LuaModifierMotionType.NONE);
}

function active(u:Unit|undefined) {
  if(live(u) && u.GetTeamNumber()===DotaTeam.BADGUYS) return u.wtdTroop;
}
export function troopSpawn(raw:string,u:Unit) {
  if((!passive[raw] && !aura[raw] && range[raw]===undefined) || !live(u) ||
      u.wtdTroop || u.GetTeamNumber()!==DotaTeam.BADGUYS || u.IsIllusion()) return;
  // J31887–90，女妖出生开盾。ACmf 物编覆盖为耗魔 5，每点魔法抵 5 点伤害。
  const on=raw==="nhrq" && u.GetMana()>=5;
  if(on) {u.SetMana(u.GetMana()-5);enemySpell(u,"ACmf");}
  u.wtdTroop={raw,ready:0,second:0,revive:0,shield:on,effects:[]};
  if(passive[raw]) u.AddNewModifier(u,undefined,passive[raw],{});
  if(aura[raw]) u.AddNewModifier(u,undefined,aura[raw]+"_aura",{});
  if(raw==="hkni") u.SetRenderAlpha(179); // J32156
}

export function troopRemove(raw:string,u:Unit) {
  if(!IsValidEntity(u) || u.IsNull()) return;
  const s=u.wtdTroop;
  if(!s || s.raw!==raw) return;
  delete u.wtdTroop;
  for(const m of s.effects) if(!m.IsNull() && m.GetCaster()===u) m.Destroy();
  if(!u.IsAlive()) return;
  if(passive[raw]) u.RemoveModifierByName(passive[raw]);
  if(aura[raw]) u.RemoveModifierByName(aura[raw]+"_aura");
  if(raw==="hkni") u.SetRenderAlpha(255);
  if(raw==="ncnk") u.RemoveModifierByName(ghost);
}

function enemy(u:Unit,v?:Unit):v is Unit {
  return live(v) && v.GetTeamNumber()!==u.GetTeamNumber() && !v.IsInvulnerable();
}
// haro 接受普通攻击。原技能的 ground,organic 目标与建筑分开，主城的防护不受净化影响。
function organic(u:Unit,v?:Unit):v is Unit {
  return enemy(u,v) && !v.IsMagicImmune() && !v.IsBuilding() && v!==findActor("city");
}
function near(u:Unit,v:Unit,r:number) {return u.GetAbsOrigin().__sub(v.GetAbsOrigin()).Length2D()<=r;}
function around(u:Unit,v:Unit,r:number,friendly=false,flags=UnitTargetFlags.NONE) {
  return FindUnitsInRadius(u.GetTeamNumber(),v.GetAbsOrigin(),undefined,r,
    friendly?UnitTargetTeam.FRIENDLY:UnitTargetTeam.ENEMY,UnitTargetType.HEROES_AND_CREEPS,
    flags,FindOrder.CLOSEST,false);
}
function hurt(u:Unit,v:Unit,amount:number,physical=false) {
  if(!active(u) || amount<=0 || !(physical?enemy(u,v):organic(u,v))) return;
  ApplyDamage({attacker:u,victim:v,damage:amount,damage_type:physical?DamageTypes.PHYSICAL:DamageTypes.MAGICAL});
}
function show(u:Unit,v:Unit,name:string,r:number) {
  const id=ParticleManager.CreateParticle(particle(name,u,r),ParticleAttachment.WORLDORIGIN,u);
  if(id===undefined) return;
  const p=v.GetAbsOrigin();
  ParticleManager.SetParticleControl(id,0,p);
  ParticleManager.SetParticleControl(id,1,Vector(r,1,1));
  if(name===visuals.ice) ParticleManager.SetParticleControl(id,2,p);
  ParticleManager.ReleaseParticleIndex(id);
}
function bolt(u:Unit,v:Unit) {
  const id=ParticleManager.CreateParticle(particle("zuus/zuus_arc_lightning_head"),ParticleAttachment.WORLDORIGIN,u);
  if(id===undefined) return;
  ParticleManager.SetParticleControlEnt(id,0,u,ParticleAttachment.POINT_FOLLOW,"attach_hitloc",u.GetAbsOrigin(),true);
  ParticleManager.SetParticleControlEnt(id,1,v,ParticleAttachment.POINT_FOLLOW,"attach_hitloc",v.GetAbsOrigin(),true);
  ParticleManager.ReleaseParticleIndex(id);
}

// 同名状态刷新，不累加数值。保留当前施法者的句柄，阵亡、招降和清场同步取消。
function mark(u:Unit,v:Unit,name:string,seconds:number) {
  const s=active(u);
  if(!s || !live(v) || v.IsInvulnerable()) return;
  const old=v.FindModifierByName(name);
  if(old) {
    if(old.GetCaster()===u) old.SetDuration(seconds,true);
    return;
  }
  const m=v.AddNewModifier(u,undefined,name,{duration:seconds});
  if(!m) return;
  s.effects=s.effects.filter(f=>!f.IsNull());
  s.effects.push(m);
}
const spells:Record<string,string>={
  ndtp:"Anh1",nomg:"ACbb",nsth:"ACbl",nlpr:"ACf2",nubw:"ACuf",orai:"Aens",nfrb:"ACff",
  nwzg:"ACpu",ncnk:"Awrs",nfgu:"Acht",nvdg:"A06A",nhhr:"A066",nsra:"A067"
};
function cast(u:Unit,s:Troop,now:number,cost:number,cd:number,second=false) {
  if(!active(u) || (second?s.second:s.ready)>now || u.IsStunned() || u.IsHexed() || u.IsSilenced() ||
      u.IsInvulnerable() || u.GetMana()<cost) return false;
  if(second) s.second=now+cd;
  else s.ready=now+cd;
  if(cost>0) u.SetMana(u.GetMana()-cost);
  const id=second?"ACls":spells[s.raw];
  if(id!==undefined) enemySpell(u,id,u.GetAttackTarget());
  return true;
}
function pick(u:Unit,r:number) {
  const v=u.GetAttackTarget() ?? u.GetAggroTarget();
  if(organic(u,v) && near(u,v,r) && u.CanEntityBeSeenByMyTeam(v)) return v;
  return around(u,u,r,false,UnitTargetFlags.FOW_VISIBLE+UnitTargetFlags.NO_INVIS).find(t=>organic(u,t));
}
function ally(u:Unit,r:number,buff:string) {
  return around(u,u,r,true).find(v=>live(v) && !v.IsBuilding() && !v.IsInvulnerable() &&
    !v.IsMagicImmune() && !v.HasModifier(buff));
}

// 原生自动施法改为沿路索敌；有 JASS 攻击事件的闪电与冰霜在下方 OnAttackStart 单独处理。
export function troopTick(raw:string,u:Unit,now:number) {
  const r=range[raw];
  if(r===undefined) return;
  const s=active(u);
  if(!s || raw!==s.raw || (s.ready>now && (raw!=="nwzg" || s.second>now)) ||
      u.IsStunned() || u.IsSilenced() || u.IsInvulnerable()) return;
  if(raw==="ndtp") {
    // J31817–20，Anh1 的原生治疗为 0，额外恢复施法者最大法力值。
    const v=around(u,u,r,true).find(t=>live(t) && !t.IsInvulnerable() && !t.IsBuilding() && t.GetHealth()<t.GetMaxHealth());
    if(v && cast(u,s,now,2,1)) {v.Heal(u.GetMaxMana(),undefined);show(u,v,visuals.heal,90);}
    return;
  }
  if(raw==="nomg" || raw==="nsth" || raw==="nlpr" || raw==="nubw") {
    const t=u.GetAttackTarget() ?? u.GetAggroTarget();
    if(!enemy(u,t) && !pick(u,r)) return;
    const name=raw==="nlpr"?ice:raw==="nubw"?frenzy:blood;
    const v=ally(u,r,name);
    if(!v) return;
    if(name===blood && cast(u,s,now,raw==="nomg"?50:75,8)) mark(u,v,blood,40);
    if(name===ice && cast(u,s,now,40,5)) mark(u,v,ice,45);
    if(name===frenzy && cast(u,s,now,50,5)) mark(u,v,frenzy,45);
    return;
  }
  const v=pick(u,r);
  if(!v) return;
  if(raw==="orai" && !v.HasModifier(net) && cast(u,s,now,0,12)) mark(u,v,net,v.IsHero()?3:12);
  if(raw==="nfrb" && !v.HasModifier(fire) && cast(u,s,now,45,8)) mark(u,v,fire,v.IsHero()?15:30);
  if(raw==="nwzg") {
    // J32186–89，净化在驱散之外另造成最大法力值的伤害。闪电盾有独立冷却。
    if(!v.HasModifier(purge) && cast(u,s,now,30,5)) {
      v.Purge(true,false,false,false,false);
      mark(u,v,purge,5);bolt(u,v);
      hurt(u,v,u.GetMaxMana()+(v.IsSummoned()?400:0));
    } else if(near(u,v,600) && !v.HasModifier(lightning) && cast(u,s,now,100,8,true)) mark(u,v,lightning,20);
  }
  if(raw==="ncnk" && cast(u,s,now,90,6)) {
    show(u,u,visuals.earth,250);
    for(const t of around(u,u,250)) if(active(u) && organic(u,t)) {
      t.AddNewModifier(u,undefined,"modifier_stunned",{duration:t.IsHero()?2:3});
      hurt(u,t,25);
    }
  }
  if(raw==="nfgu" && !v.HasModifier(howl) && cast(u,s,now,100,12)) {
    show(u,u,visuals.dark,800);
    for(const t of around(u,u,800)) if(organic(u,t)) mark(u,t,howl,10);
  }
}

const env=getfenv();
// J31841–76。A066 和 A067 各 1 个目标，A06A 的主目标与范围伤害均是 0.1 触发标记。
env[magic]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.ON_ATTACK_START];},
  OnAttackStart(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==this.GetParent()) return;
    const u=e.attacker,v=e.target,s=active(u);
    if(!s || !organic(u,v)) return;
    const frost=s.raw==="nvdg",chain=s.raw==="nhhr";
    if(!near(u,v,frost?800:chain?700:600) || !cast(u,s,GameRules.GetGameTime(),frost?15:chain?8:9,1)) return;
    if(frost) {
      show(u,v,visuals.ice,200);
      for(const t of around(u,v,200)) if(organic(u,t)) {
        mark(u,t,chill,4);
        hurt(u,t,u.GetMaxMana());
      }
    } else bolt(u,v);
    hurt(u,v,u.GetMaxMana());
  }
};

env[strike]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.ON_ATTACK_LANDED];},
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.attacker!==this.GetParent()) return;
    const u=e.attacker,v=e.target,s=active(u);
    if(!s || !enemy(u,v) || u.PassivesDisabled()) return;
    if(s.raw==="nfgu") {
      for(const t of around(u,v,350,false,UnitTargetFlags.MAGIC_IMMUNE_ENEMIES))
        if(t!==v && !t.IsBuilding() && t!==findActor("city")) hurt(u,t,e.original_damage*.66,true);
    } else if(s.raw==="otau" && RandomInt(1,4)===1) {
      // J31829–32 粉碎的 -0.1 标记按当前最大法力替换。边缘衰减仍落在判定区间。
      show(u,v,visuals.earth,350);
      for(const t of around(u,v,350)) hurt(u,t,u.GetMaxMana());
    } else if(organic(u,v)) {
      if(s.raw==="nane") {enemySpell(u,"ACvs",v);mark(u,v,poison,3.05);}
      if(s.raw==="nfel") {
        const burn=Math.min(10,v.GetMana());
        if(burn>0) {enemySpell(u,"A068",v);v.SetMana(v.GetMana()-burn);hurt(u,v,burn);}
      }
      const gun=s.raw==="hrif";
      if((gun || s.raw==="nubw") && RandomInt(1,100)<=(gun?10:20)) {
        v.AddNewModifier(u,undefined,"modifier_stunned",{duration:gun?.02:1});
        hurt(u,v,gun?50+e.original_damage:20,true);
      }
    }
  }
};
env[armor]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.MAGICAL_RESISTANCE_BONUS];},
  GetModifierMagicalResistanceBonus(){return 85;}
};
env[skin]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_CONSTANT_BLOCK];},
  GetModifierPhysical_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    return IsServer() && !e.inflictor && active(this.GetParent())?Math.min(250,Math.max(0,e.damage-1)):0;
  }
};
env[shield]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.TOTAL_CONSTANT_BLOCK];},
  GetModifierTotal_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.damage<=0 || (e.damage_flags & DamageFlag.HPLOSS)!==0) return 0;
    const u=this.GetParent(),s=active(u);
    if(!s?.shield) return 0;
    const blocked=Math.min(e.damage,u.GetMana()*5);
    u.SetMana(u.GetMana()-blocked/5);
    if(u.GetMana()<=0) s.shield=false;
    return blocked;
  }
};
env[crit]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.EVASION_CONSTANT,ModifierFunction.PREATTACK_CRITICALSTRIKE];},
  GetModifierEvasion_Constant(){return 35;},
  GetModifierPreAttack_CriticalStrike(this:Mod) {
    if(IsServer() && active(this.GetParent()) && RandomInt(1,100)<=15) return 400;
  }
};
env[thorns]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.ON_TAKEDAMAGE];},
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.unit!==this.GetParent() || e.damage<=0 || e.ranged_attack ||
      e.damage_category!==DamageCategory.ATTACK || (e.damage_flags & DamageFlag.REFLECTION)!==0) return;
    if(active(e.unit) && organic(e.unit,e.attacker)) ApplyDamage({attacker:e.unit,victim:e.attacker,
      damage:e.damage*.3,damage_type:DamageTypes.MAGICAL,damage_flags:DamageFlag.REFLECTION});
  }
};

// ACrn 保留同一行军实体，冷却 240 秒，避免首次濒死时提前触发波次和击杀奖励。
env[life]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.MIN_HEALTH,ModifierFunction.ON_TAKEDAMAGE];},
  GetMinHealth(this:Mod) {
    const s=active(this.GetParent());
    return s && s.revive<=GameRules.GetGameTime()?1:0;
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.unit!==this.GetParent() || e.damage<=0 || e.unit.GetHealth()>1) return;
    const u=e.unit,s=active(u),now=GameRules.GetGameTime();
    if(!s || s.revive>now) return;
    s.revive=now+240;
    u.AddNewModifier(u,undefined,ghost,{duration:7.1});
    u.SetContextThink(DoUniqueString("wtd_siege_rebirth"),()=>{
      if(active(u)===s && u.HasModifier(ghost)) {
        enemySpell(u,"ACrn");
        u.SetHealth(u.GetMaxHealth());u.SetMana(u.GetMaxMana());
        u.RemoveModifierByName(ghost);
        show(u,u,visuals.heal,200);
      }
      return undefined;
    },7);
  }
};
env[ghost]={
  IsPurgable(){return false;},
  GetTexture(){return "skeleton_king_reincarnation";},
  CheckState(){return {[ModifierState.INVULNERABLE]:true,[ModifierState.STUNNED]:true,[ModifierState.NO_UNIT_COLLISION]:true};},
  DeclareFunctions(){return [ModifierFunction.OVERRIDE_ANIMATION];},
  GetOverrideAnimation(){return GameActivity.DOTA_DIE;}
};

// 仅用原生光环分发同名效果，重叠的同种光环共用一份，离开范围后 0.5 秒移除。
for(const effect of [unholy,vampire,endurance,drum]) {
  env[effect+"_aura"]={
    IsHidden(){return true;},
    IsPurgable(){return false;},
    IsAura(this:Mod) {
      const u=this.GetParent();
      return u.GetTeamNumber()===DotaTeam.BADGUYS && !u.IsInvulnerable() && !u.PassivesDisabled();
    },
    GetModifierAura(){return effect;},
    GetAuraRadius(){return 900;},
    GetAuraDuration(){return .5;},
    GetAuraSearchTeam(){return UnitTargetTeam.FRIENDLY;},
    GetAuraSearchType(){return UnitTargetType.HEROES_AND_CREEPS;},
    GetAuraSearchFlags(){return UnitTargetFlags.NONE;},
    GetAuraEntityReject(this:Mod,u:Unit){return effect===vampire && u.IsRangedAttacker();}
  };
}
env[unholy]={
  IsPurgable(){return false;},
  GetTexture(){return "abaddon_frostmourne";},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.HEALTH_REGEN_CONSTANT];},
  GetModifierMoveSpeedBonus_Percentage(){return 10;},
  GetModifierConstantHealthRegen(){return .5;}
};
env[drum]={
  IsPurgable(){return false;},
  GetTexture(){return "item_ancient_janggo";},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE];},
  GetModifierBaseDamageOutgoing_Percentage(){return 30;}
};
env[endurance]={
  IsPurgable(){return false;},
  GetTexture(){return "centaur_stampede";},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.ATTACKSPEED_BONUS_CONSTANT];},
  GetModifierMoveSpeedBonus_Percentage(){return 10;},
  // A10G 已在基础攻击间隔中将攻速翻倍，新增 5% 相对原始速度。
  GetModifierAttackSpeedBonus_Constant(){return 2.5;}
};
env[vampire]={
  IsPurgable(){return false;},
  GetTexture(){return "item_vladmir";},
  DeclareFunctions(){return [ModifierFunction.ON_TAKEDAMAGE];},
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.attacker!==this.GetParent() || e.damage<=0 || e.ranged_attack ||
      e.damage_category!==DamageCategory.ATTACK || e.unit.IsBuilding() || e.unit===findActor("city")) return;
    if(active(this.GetCaster()) && live(e.attacker) && e.attacker.GetTeamNumber()===DotaTeam.BADGUYS &&
      e.unit.GetTeamNumber()!==DotaTeam.BADGUYS) e.attacker.Heal(e.damage*.2,undefined);
  }
};

env[net]={
  IsDebuff(){return true;},
  GetTexture(){return "naga_siren_ensnare";},
  CheckState(){return {[ModifierState.ROOTED]:true};}
};
env[blood]={
  GetTexture(){return "ogre_magi_bloodlust";},
  DeclareFunctions(){return [ModifierFunction.ATTACKSPEED_BONUS_CONSTANT,ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.MODEL_SCALE];},
  GetModifierAttackSpeedBonus_Constant(){return 20;},
  GetModifierMoveSpeedBonus_Percentage(){return 25;},
  GetModifierModelScale(){return 30;}
};
env[fire]={
  IsDebuff(){return true;},
  GetTexture(){return "slardar_amplify_damage";},
  CheckState(){return {[ModifierState.PROVIDES_VISION]:true};},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS];},
  GetModifierPhysicalArmorBonus(){return -20;}
};
env[howl]={
  IsDebuff(){return true;},
  GetTexture(){return "lycan_howl";},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE];},
  GetModifierBaseDamageOutgoing_Percentage(){return -25;}
};
env[purge]={
  IsDebuff(){return true;},
  GetTexture(){return "satyr_trickster_purge";},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE];},
  GetModifierMoveSpeedBonus_Percentage(this:Mod){return -Math.ceil(Math.max(0,this.GetRemainingTime()))*20;}
};
env[chill]={
  IsDebuff(){return true;},
  GetTexture(){return "lich_frost_nova";},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.ATTACKSPEED_BONUS_CONSTANT];},
  GetModifierMoveSpeedBonus_Percentage(){return -50;},
  GetModifierAttackSpeedBonus_Constant(){return -25;}
};
env[ice]={
  GetTexture(){return "lich_frost_shield";},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS,ModifierFunction.ON_ATTACK_LANDED];},
  GetModifierPhysicalArmorBonus(){return 3;},
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.target!==this.GetParent() || e.ranged_attack) return;
    const u=this.GetCaster();
    if(u && active(u) && organic(u,e.attacker)) mark(u,e.attacker,chill,5);
  }
};
env[poison]={
  IsDebuff(){return true;},
  GetTexture(){return "viper_poison_attack";},
  OnCreated(this:Mod){if(IsServer()) this.StartIntervalThink(1);},
  OnIntervalThink(this:Mod) {
    const u=this.GetCaster(),v=this.GetParent();
    if(!u || !active(u) || !enemy(u,v)) {this.Destroy();return;}
    // J32198–32224，剧毒长矛每秒一次最大法力值伤害，连续命中只刷新时长。
    hurt(u,v,u.GetMaxMana());
  }
};
env[lightning]={
  IsDebuff(){return true;},
  GetTexture(){return "razor_plasma_field";},
  OnCreated(this:Mod){if(IsServer()) this.StartIntervalThink(1);},
  OnIntervalThink(this:Mod) {
    const u=this.GetCaster(),v=this.GetParent();
    if(!u || !active(u) || !enemy(u,v)) {this.Destroy();return;}
    for(const t of around(u,v,160)) if(t!==v) hurt(u,t,20);
  }
};
env[frenzy]={
  GetTexture(){return "troll_warlord_battle_trance";},
  DeclareFunctions(){return [ModifierFunction.ATTACKSPEED_BONUS_CONSTANT];},
  GetModifierAttackSpeedBonus_Constant(){return 37.5;},
  OnCreated(this:Mod){if(IsServer()) this.StartIntervalThink(1);},
  OnIntervalThink(this:Mod) {
    const u=this.GetCaster(),v=this.GetParent();
    if(!u || !active(u) || !live(v) || u.GetTeamNumber()!==v.GetTeamNumber()) {this.Destroy();return;}
    if(!v.IsInvulnerable()) ApplyDamage({attacker:u,victim:v,damage:4,damage_type:DamageTypes.PURE,damage_flags:DamageFlag.HPLOSS});
  }
};
