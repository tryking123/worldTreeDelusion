import {Actor,live,particle,visuals} from "../combat";
import {eastArt,eastFlight,groundParticle} from "../spellFx";
import {groundLayer,handLayers} from "./spellLayers";
import {enemySpell} from "../audio";
import {inventory,notify} from "../items/state";
import {playerOf} from "../playerHero";
import {eastUnit} from "./cast";
import {point} from "./locations";
import {grounds} from "./wild";
import type {Enemy} from "./monsterUnit";

// 战斗状态只跟随这次出生的实体。删除、招降或回营后，旧施法不能继续伤人。
type Unit=Enemy & {wtdWild?:Fight};
type Fight={
  raw:string;
  ready:number;
  blink:number;
  fireUntil:number;
  pierce?:boolean;
  home?:Vector;
};
type Mod=CDOTA_Modifier_Lua;
const core="modifier_wtd_wild_boss",root="modifier_wtd_wild_ensnare",slow="modifier_wtd_wild_slow";
const poison="modifier_wtd_wild_poison",howl="modifier_wtd_wild_howl",frenzy="modifier_wtd_wild_frenzy";
const magic="modifier_wtd_wild_shell",armor="modifier_wtd_wild_armor",casting="modifier_wtd_wild_cast";
const wild=["ngrk","nssp","otbr","ninf","nsbm","nbld","ntrd","nbzd","nwwd","hphx","nlrv","N01W","H00G"];
const radius:Record<string,number>={ngrk:600,otbr:800,ninf:600,nsbm:700,nbld:800,nwwd:800};
let installed=false;
let nian:Unit|undefined;
export function nianCamp() {
  return live(nian) && nian.GetTeamNumber()===DotaTeam.BADGUYS?nian.wtdWild?.home:undefined;
}
export function installWildBoss() {
  if(installed) return;
  installed=true;
  for(const name of [core,root,slow,poison,howl,frenzy,magic,armor,casting])
    LinkLuaModifier(name,"east/wildBoss",LuaModifierMotionType.NONE);
}

export function wildBossSpawn(raw:string,u:Unit) {
  if(!wild.includes(raw) || !live(u) || u.IsIllusion()) return;
  u.wtdWild={raw,ready:0,blink:0,fireUntil:0};
  if(raw==="N01W") {nian=u;u.wtdWild.home=u.GetAbsOrigin();}
  if(!u.HasModifier(core)) u.AddNewModifier(u,undefined,core,{});
}

export function wildBossHome(u:Unit) {
  return IsValidEntity(u) && !u.IsNull()?u.wtdWild?.home:undefined;
}

export function wildBossRemove(raw:string,u:Unit,attacker?:CDOTA_BaseNPC) {
  if(nian===u) nian=undefined;
  if(!IsValidEntity(u) || u.IsNull()) return;
  const state=u.wtdWild;
  if(!state || state.raw!==raw) return;
  u.wtdWild=undefined;
  // J54553–62 趁火打劫，按击杀者归属发放原图自动使用的攻击之书 I0D0。
  if(raw==="hphx" && !u.IsAlive() && state.fireUntil>GameRules.GetGameTime() &&
     attacker && IsValidEntity(attacker) && !attacker.IsNull() && attacker.GetTeamNumber()===DotaTeam.GOODGUYS) {
    const pid=playerOf(attacker);
    const h=pid>=0?PlayerResource.GetSelectedHeroEntity(pid):undefined;
    if(h && !h.IsNull() && h.IsRealHero() && !h.IsIllusion() && inventory(h).counters.A0U4!==1) {
      inventory(h).counters.A0U4=1;
      h.SetBaseDamageMax(h.GetBaseDamageMax()+100);
      notify(h,"三十六计 · 趁火打劫，最大攻击 +100");
    }
  }
  if(u.IsAlive()) for(const name of [core,frenzy,magic,armor,casting]) u.RemoveModifierByName(name);
}

function active(u:Unit) {
  if(live(u) && u.GetTeamNumber()===DotaTeam.BADGUYS && u.GetAcquisitionRange()>0) return u.wtdWild;
}
function later(u:Unit,delay:number,fn:(this:void)=>void) {
  const cast=u.wtdWild;
  u.SetContextThink(DoUniqueString("wtd_wild"),()=>{
    if(cast && active(u)===cast) fn();
    return undefined;
  },delay);
}
function distance(a:Vector,b:Vector) {return a.__sub(b).Length2D();}
function foe(u:Unit,v?:Unit):v is Unit {
  return live(v) && v.GetTeamNumber()!==u.GetTeamNumber() && !v.IsInvulnerable() && !v.IsBuilding();
}
function around(u:Unit,p:Vector,r:number,flags=UnitTargetFlags.NONE) {
  return FindUnitsInRadius(u.GetTeamNumber(),p,undefined,r,UnitTargetTeam.ENEMY,
    UnitTargetType.HEROES_AND_CREEPS,flags,FindOrder.CLOSEST,false);
}
function burn(u:Unit,v:Unit) {
  if(live(u) && foe(u,v) && !v.IsMagicImmune())
    ApplyDamage({attacker:u,victim:v,damage_type:DamageTypes.MAGICAL,damage:u.GetMaxMana()});
}
function ground(u:Unit,p:Vector,asset:string,size:number,duration?:number) {
  const at=GetGroundPosition(p,u);
  const id=groundParticle(asset,u,size,at);
  if(asset===visuals.storm && !eastArt(u)?.bolt) {
    ParticleManager.SetParticleControl(id,0,Vector(at.x,at.y,at.z+780));
    ParticleManager.SetParticleControl(id,1,at);
    ParticleManager.SetParticleControl(id,2,at);
  } else {
    ParticleManager.SetParticleControl(id,1,Vector(size,1,1));
    if(asset===visuals.ice) ParticleManager.SetParticleControl(id,2,at);
  }
  if(duration===undefined) ParticleManager.ReleaseParticleIndex(id);
  else GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_wild_marker"),()=>{
    ParticleManager.DestroyParticle(id,false);
    ParticleManager.ReleaseParticleIndex(id);
    return undefined;
  },duration);
}
function beam(u:Unit,v:Unit,asset:string) {
  const id=ParticleManager.CreateParticle(particle(asset),ParticleAttachment.WORLDORIGIN,u);
  ParticleManager.SetParticleControlEnt(id,0,u,ParticleAttachment.POINT_FOLLOW,"attach_hitloc",u.GetAbsOrigin(),true);
  ParticleManager.SetParticleControlEnt(id,1,v,ParticleAttachment.POINT_FOLLOW,"attach_hitloc",v.GetAbsOrigin(),true);
  ParticleManager.ReleaseParticleIndex(id);
}
function ready(u:Unit,s:Fight,now:number,cost:number,cool:number) {
  if(now<s.ready || u.IsStunned() || u.IsSilenced() || u.IsHexed() || u.IsInvulnerable() || u.GetMana()<cost) return false;
  s.ready=now+cool;
  if(cost>0) u.SetMana(u.GetMana()-cost);
  return true;
}

// J32236–68 网住目标后按施法时方向突进 0.3 秒。落脚前先检查地形连通性。
function rush(u:Unit,s:Fight,v:Unit) {
  enemySpell(u,"ACen",v);
  const start=u.GetAbsOrigin(),end=v.GetAbsOrigin(),blink=s.blink;
  v.AddNewModifier(u,undefined,root,{duration:3});
  beam(u,v,"zuus/zuus_arc_lightning_head");
  if(u.IsRooted() || !GridNav.CanFindPath(start,end)) return;
  let step=0;
  u.SetContextThink(DoUniqueString("wtd_web"),()=>{
    if(active(u)!==s || s.blink!==blink || u.IsRooted() || u.IsStunned()) return undefined;
    const t=++step/6;
    const p=GetGroundPosition(Vector(start.x+(end.x-start.x)*t,start.y+(end.y-start.y)*t,start.z),u);
    if(!GridNav.IsTraversable(p) || GridNav.IsBlocked(p)) return undefined;
    FindClearSpaceForUnit(u,p,true);
    return step<6 ? .05 : undefined;
  },.05);
}

// J32275–32320 蜘蛛感应。与出生点共用区域 048，避免随机跳出营地。
function evade(u:Unit) {
  const start=u.GetAbsOrigin(),angle=RandomFloat(0,Math.PI*2);
  const [cx,cy,rx,ry]=grounds.nsbm;
  let x=start.x+256*Math.cos(angle),y=start.y+256*Math.sin(angle);
  for(let i=0;i<12;i++) {
    if(i>0 || Math.abs(x-cx)>rx || Math.abs(y-cy)>ry) {
      x=cx+RandomInt(-rx,rx);
      y=cy+RandomInt(-ry,ry);
    }
    const p=GetGroundPosition(Vector(x,y,start.z),u);
    if(!GridNav.IsTraversable(p) || GridNav.IsBlocked(p) || !GridNav.CanFindPath(start,p)) continue;
    ground(u,start,"antimage/antimage_blink_start",100);
    FindClearSpaceForUnit(u,p,true);
    ground(u,u.GetAbsOrigin(),"antimage/antimage_blink_end",100);
    break;
  }
}

// J32701–27 逐个枚举 375 范围的活敌军，原触发器每次伤害的是 GetTriggerUnit，
// 并非 GetEnumUnit。周围单位越多，原目标受到的次数越多，施法者只回复一次。
function coil(u:Unit,v:Unit) {
  if(!foe(u,v) || v.IsMagicImmune()) return;
  enemySpell(u,"ACdc",v);
  beam(u,v,"rubick/rubick_fade_bolt_head");
  const count=around(u,v.GetAbsOrigin(),375,UnitTargetFlags.MAGIC_IMMUNE_ENEMIES+UnitTargetFlags.INVULNERABLE).length;
  for(let i=0;i<count && live(u) && live(v);i++) burn(u,v);
  if(live(u)) {
    u.Heal(u.GetMaxMana(),undefined);
    ground(u,u.GetAbsOrigin(),visuals.heal,100);
  }
}

// J32327–36、32389–405。A0FR 和 Abof 两段火焰的 0.1 标记都由最大魔法值替代。
function flame(u:Unit,p:Vector,phoenix:boolean) {
  const size=phoenix?400:150,windup=phoenix?1.33:0;
  if(phoenix) {
    u.AddNewModifier(u,undefined,casting,{duration:2});
    ground(u,p,"leshrac/leshrac_split_earth_aoe",size,windup);
  }
  const pulse=(show:boolean,embers=false)=>{
    if(show && !(phoenix && embers && groundLayer(u,p,size,"embers"))) {
      ground(u,p,visuals.fire,size);
      if(phoenix && !embers) {
        groundLayer(u,p,size,"flame2");
        groundLayer(u,p,size,"flame3");
      }
    }
    for(const v of around(u,p,size)) burn(u,v);
  };
  later(u,windup,()=>{
    if(u.IsStunned() || u.IsSilenced()) return;
    enemySpell(u,phoenix?"A0FR":"Abof",undefined,p);
    if(!phoenix) eastFlight(u,p,.21);
    pulse(true);
    const step=phoenix ? .33 : .5;
    for(let i=1;i<=(phoenix?5:2);i++) later(u,step*i,()=>pulse(false));
    for(let i=1;i<=(phoenix?6:2);i++) later(u,(phoenix?1.67:1.01)+i,()=>pulse(true,true));
  });
}

// ACen、ACdc、Afzy 等物编技能由原地图中立 AI 决定施法时机。
// 在仇恨目标或可见敌人进入施法距离时尝试，耗魔和冷却均按原始数据。
export function wildBossTick(raw:string,u:Unit,now:number) {
  const range=radius[raw];
  if(range===undefined) return;
  const s=active(u);
  if(!s || s.raw!==raw || now<s.ready || u.IsStunned() || u.IsSilenced()) return;
  const p=u.GetAbsOrigin();
  const target=u.GetAttackTarget() ?? u.GetAggroTarget();
  const v=foe(u,target) && !target.IsMagicImmune() && distance(p,target.GetAbsOrigin())<=range &&
    u.CanEntityBeSeenByMyTeam(target)?target:around(u,p,range,UnitTargetFlags.FOW_VISIBLE+UnitTargetFlags.NO_INVIS)[0];
  if(!foe(u,v)) return;
  if(raw==="ninf" && ready(u,s,now,1,2)) {
    enemySpell(u,"A065",v);
    // A065 凤凰火焰，J31804–08 负标记命中后再等半秒。
    ground(u,v.GetAbsOrigin(),"leshrac/leshrac_split_earth_aoe",100,.5);
    later(u,.5,()=>{if(foe(u,v)) {ground(u,v.GetAbsOrigin(),visuals.fire,100);burn(u,v);}});
  } else if(raw==="nsbm" && ready(u,s,now,20,10)) rush(u,s,v);
  else if(raw==="nbld" && ready(u,s,now,75,8)) coil(u,v);
  else if(raw==="ngrk" && !v.HasModifier(slow) && ready(u,s,now,50,8)) {
    enemySpell(u,"ACsw",v);
    v.AddNewModifier(u,undefined,slow,{duration:v.IsHero()?10:20});
  }
  else if(raw==="otbr" && ready(u,s,now,10,10)) flame(u,v.GetAbsOrigin(),false);
  else if(raw==="nwwd" && ready(u,s,now,0,30)) {
    enemySpell(u,"A0FT");
    const buff=u.AddNewModifier(u,undefined,frenzy,{duration:10});
    if(!handLayers(u,buff,"blood")) ground(u,p,visuals.blood,150);
  }
}

// J32352–67 远交近攻。玄武必须在被青龙攻击的英雄身边 300 以内。
function dragonReward(u:Unit,v:Unit) {
  if(!v.IsRealHero() || v.IsIllusion() || v.GetTeamNumber()!==DotaTeam.GOODGUYS) return;
  const h=v as Actor,b=inventory(h);
  if(b.counters.A0VC===1) return;
  const allies=FindUnitsInRadius(u.GetTeamNumber(),v.GetAbsOrigin(),undefined,300,UnitTargetTeam.FRIENDLY,
    UnitTargetType.HEROES_AND_CREEPS,UnitTargetFlags.INVULNERABLE,FindOrder.ANY,false);
  if(!allies.some(other=>live(other) && other.GetUnitName()===eastUnit("ntrd",true))) return;
  b.counters.A0VC=1;
  b.permanent.hp=(b.permanent.hp ?? 0)+750;
  b.permanent.mana=(b.permanent.mana ?? 0)+75;
  notify(h,"三十六计 · 远交近攻，生命 +750，魔法 +75");
}

// J54340–67 调虎离山。按相邻两次白虎造成伤害时白虎所在的位置判断。
function tigerReward(u:Unit,v:Unit) {
  if(!v.IsRealHero() || v.IsIllusion() || v.GetTeamNumber()!==DotaTeam.GOODGUYS) return;
  const h=v as Actor,b=inventory(h),n=b.counters,p=u.GetAbsOrigin();
  if(n.A0K6===1) return;
  if(n.tigerX!==undefined && distance(p,Vector(n.tigerX,n.tigerY,p.z))>=1200) {
    n.A0K6=1;
    b.permanent.lifesteal=(b.permanent.lifesteal ?? 0)+5;
    notify(h,"三十六计 · 调虎离山，攻击吸血 +5%");
  }
  n.tigerX=p.x;
  n.tigerY=p.y;
}

function attack(u:Unit,s:Fight,v:Unit) {
  const now=GameRules.GetGameTime();
  if(s.raw==="H00G") {
    // J46669–46722 银枪出手时掷骰，命中后延迟 0.1 秒触发破胆。
    s.pierce=RandomInt(1,4)===1;
  } else if(s.raw==="nbzd") {
    dragonReward(u,v);
    if(RandomInt(1,10)<=3) {
      enemySpell(u,"Alit",v);
      ground(u,v.GetAbsOrigin(),visuals.storm,100);
      later(u,.1,()=>burn(u,v));
    }
  } else if(s.raw==="hphx" && RandomInt(1,10)<=3) {
    // J32399–405 成就窗口跟随下令时间，冷却中也会尝试下令。
    s.fireUntil=now+2;
    if(ready(u,s,now,100,10)) flame(u,v.GetAbsOrigin(),true);
  } else if(s.raw==="ntrd" && RandomInt(1,7)===1 && ready(u,s,now,100,25)) {
    // J32417–21 A0FS 风雪之力。
    enemySpell(u,"A0FS");
    ground(u,u.GetAbsOrigin(),visuals.ice,800);
    for(const enemy of around(u,u.GetAbsOrigin(),800))
      enemy.AddNewModifier(u,undefined,howl,{duration:10});
  } else if(s.raw==="nlrv" && !u.IsIllusion() && RandomInt(1,7)===1) {
    // J32462–75 首次为 A0FV 魔免，之后每次触发交替 A0FW +9999 护甲。
    const physical=u.HasModifier(magic);
    enemySpell(u,physical?"A0FW":"A0FV");
    u.RemoveModifierByName(physical?magic:armor);
    u.AddNewModifier(u,undefined,physical?armor:magic,{});
    ground(u,u.GetAbsOrigin(),physical?visuals.light:visuals.dark,180);
  }
}

// J28981–90 双头年兽只有 AInv。仅华雄攻击年兽的剧情特判将其移至 129 中心。
function relocate(u:Unit,s:Fight) {
  const p=point("wtd_c05_tree");
  if(!p) return;
  FindClearSpaceForUnit(u,p,true);
  s.home=u.GetAbsOrigin();
}

const env=getfenv();
env[core]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [
    ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ATTACK_LANDED,ModifierFunction.ON_TAKEDAMAGE,
    ModifierFunction.TOTAL_CONSTANT_BLOCK,ModifierFunction.PREATTACK_CRITICALSTRIKE,
    ModifierFunction.EVASION_CONSTANT,ModifierFunction.MAGICAL_RESISTANCE_BONUS
  ];},
  OnAttackStart(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer()) return;
    const u=this.GetParent() as Unit;
    if(e.attacker!==u && e.target!==u) return;
    const s=active(u);
    if(!s) return;
    if(s.raw==="N01W" && e.target===u && live(e.attacker) && e.attacker.GetUnitName()===eastUnit("N00R",true))
      relocate(u,s);
    else if(e.attacker===u && foe(u,e.target)) attack(u,s,e.target);
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer()) return;
    const u=this.GetParent() as Unit;
    if(e.attacker!==u || !e.target || !IsValidEntity(e.target) || e.target.IsNull() ||
       e.target.IsBuilding() || e.target.GetTeamNumber()===u.GetTeamNumber()) return;
    const s=active(u);
    if(!s) return;
    if(s.raw==="nsbm" || s.raw==="nssp") {
      if(foe(u,e.target) && !e.target.IsMagicImmune()) {
        enemySpell(u,"ACvs",e.target);
        e.target.AddNewModifier(u,undefined,poison,{duration:3.05});
      }
    } else if(s.raw==="otbr" && foe(u,e.target)) {
      enemySpell(u,"A06C",e.target);
    } else if((s.raw==="nwwd" || s.raw==="H00G") && e.original_damage>0) {
      const zhao=s.raw==="H00G",damage=e.original_damage*(zhao ? .55 : .4);
      if(zhao && s.pierce) {
        s.pierce=false;
        const target=e.target;
        later(u,.1,()=>{
          if(!foe(u,target) || target.IsMagicImmune() || !u.wtdMonsterStats) return;
          ground(u,target.GetAbsOrigin(),visuals.earth,130);
          ApplyDamage({attacker:u,victim:target,damage:u.wtdMonsterStats.agi*2.8,damage_type:DamageTypes.MAGICAL});
        });
      }
      for(const v of around(u,e.target.GetAbsOrigin(),350,UnitTargetFlags.MAGIC_IMMUNE_ENEMIES))
        if(v!==e.target && foe(u,v)) ApplyDamage({attacker:u,victim:v,damage,damage_type:DamageTypes.PHYSICAL});
    }
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.damage<=0 || !e.unit || !IsValidEntity(e.unit) || e.unit.IsNull()) return;
    const u=this.GetParent() as Unit;
    const s=u.wtdWild;
    if(!s || (e.unit!==u && e.attacker!==u && s.raw!=="nbld") || !active(u)) return;
    if(s.raw==="ntrd" && e.unit===u && e.damage>=1 && foe(u,e.attacker) &&
       (e.damage_flags & (DamageFlag.HPLOSS | DamageFlag.REFLECTION))===0) {
      // J32432–46 玄武的神圣反伤，最低一点。标记反射伤害防止来回触发。
      ApplyDamage({attacker:u,victim:e.attacker,damage:Math.max(1,e.damage*.2),
        damage_type:DamageTypes.PURE,damage_flags:DamageFlag.REFLECTION});
    }
    if(s.raw==="nwwd" && e.attacker===u) tigerReward(u,e.unit);
    if(e.damage_category!==DamageCategory.ATTACK || !live(e.attacker) || e.unit.IsBuilding() ||
       e.attacker.GetTeamNumber()!==u.GetTeamNumber() || e.unit.GetTeamNumber()===u.GetTeamNumber()) return;
    if(s.raw==="nlrv" && e.attacker===u) u.Heal(e.damage*.3,undefined);
    // A06D 吸血光环只对 900 范围内的友方近战有效，包括死亡骑士自身。
    if(s.raw==="nbld" && !e.ranged_attack && distance(u.GetAbsOrigin(),e.attacker.GetAbsOrigin())<=900)
      e.attacker.Heal(e.damage*.4,undefined);
  },
  GetModifierTotal_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.report_max || (e.damage ?? 0)<1 || (e.damage_flags & DamageFlag.HPLOSS)!==0) return 0;
    const u=this.GetParent() as Unit,s=active(u),now=GameRules.GetGameTime();
    if(!s || s.raw!=="nsbm" || s.blink>now || RandomInt(1,6)!==1) return 0;
    s.blink=now+2.5;
    later(u,0,()=>evade(u));
    return e.damage;
  },
  GetModifierPreAttack_CriticalStrike(this:Mod) {
    if(!IsServer()) return;
    const raw=(this.GetParent() as Unit).wtdWild?.raw;
    if(raw==="nwwd" && RandomInt(1,100)<=20) return 200;
    if(raw==="nlrv" && RandomInt(1,100)<=15) return 300;
  },
  GetModifierEvasion_Constant(this:Mod) {return this.GetParent().GetUnitName()===eastUnit("nlrv",true)?25:0;},
  GetModifierMagicalResistanceBonus(this:Mod) {return this.GetParent().GetUnitName()===eastUnit("H00G",true)?40:0;}
};

// J32198–32224 ACvs 不叠加。连续命中刷新覆盖时间，保留一秒一次的伤害节奏。
env[poison]={
  IsDebuff(){return true;},
  GetTexture(){return "viper_poison_attack";},
  OnCreated(this:Mod) {if(IsServer()) this.StartIntervalThink(1);},
  OnIntervalThink(this:Mod) {
    if(!IsServer()) return;
    const u=this.GetCaster(),v=this.GetParent();
    if(!u || !active(u) || !foe(u,v)) {this.Destroy();return;}
    burn(u,v);
  }
};
env[root]={
  IsDebuff(){return true;},
  GetTexture(){return "naga_siren_ensnare";},
  CheckState(){return {[ModifierState.ROOTED]:true};}
};
env[slow]={
  IsDebuff(){return true;},
  GetTexture(){return "ogre_magi_ignite";},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.ATTACKSPEED_BONUS_CONSTANT];},
  GetModifierMoveSpeedBonus_Percentage(){return -60;},
  GetModifierAttackSpeedBonus_Constant(){return -25;}
};
env[howl]={
  IsDebuff(){return true;},
  GetTexture(){return "lycan_howl";},
  DeclareFunctions(){return [ModifierFunction.BASEDAMAGEOUTGOING_PERCENTAGE,ModifierFunction.PHYSICAL_ARMOR_BONUS];},
  GetModifierBaseDamageOutgoing_Percentage(){return -50;},
  GetModifierPhysicalArmorBonus(){return -80;}
};
env[frenzy]={
  GetTexture(){return "ogre_magi_bloodlust";},
  DeclareFunctions(){return [ModifierFunction.ATTACKSPEED_BONUS_CONSTANT,
    ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.MODEL_SCALE];},
  // A10G 的 100% 攻速已在基础攻击间隔内，从两倍提至三倍相当于再加 50%。
  GetModifierAttackSpeedBonus_Constant(){return 50;},
  GetModifierMoveSpeedBonus_Percentage(){return 25;},
  GetModifierModelScale(){return 30;}
};
env[magic]={
  IsPurgable(){return false;},
  GetTexture(){return "item_black_king_bar";},
  CheckState(){return {[ModifierState.MAGIC_IMMUNE]:true,[ModifierState.DEBUFF_IMMUNE]:true};},
  DeclareFunctions(){return [ModifierFunction.MAGICAL_RESISTANCE_BONUS];},
  GetModifierMagicalResistanceBonus(){return 100;}
};
env[armor]={
  IsPurgable(){return false;},
  GetTexture(){return "sven_warcry";},
  DeclareFunctions(){return [ModifierFunction.PHYSICAL_ARMOR_BONUS];},
  GetModifierPhysicalArmorBonus(){return 9999;}
};
env[casting]={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  CheckState(){return {[ModifierState.DISARMED]:true,[ModifierState.ROOTED]:true};}
};
