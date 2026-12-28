import {eastUnit} from "./cast";
import {storyDifficulty,storyHaste,storyMoveFactor} from "./monsters";
import {valid} from "./storyMagic";
import {storyAttackLanded,storyAttackStart} from "./storyBoss";
import type {Unit} from "./storyMagic";

type Mod=CDOTA_Modifier_Lua;
const env=getfenv();

// 只在攻击者、受击者自身处理一次。所有其他首领的全局事件尽早返回。
env.modifier_wtd_story_boss={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){
    return [ModifierFunction.ON_ATTACK_START,ModifierFunction.ON_ATTACK_LANDED,ModifierFunction.ON_TAKEDAMAGE,
      ModifierFunction.EVASION_CONSTANT,ModifierFunction.PREATTACK_CRITICALSTRIKE,
      ModifierFunction.PHYSICAL_CONSTANT_BLOCK];
  },
  OnTakeDamage(this:Mod,e:ModifierInstanceEvent) {
    if(!IsServer() || e.attacker!==this.GetParent() || e.damage_category!==DamageCategory.ATTACK ||
      e.damage<=0 || e.unit.IsBuilding() || e.unit.HasModifier("modifier_wtd_fort")) return;
    const s=(e.attacker as Unit).wtdStoryBoss;
    if(s?.raw==="N009" && valid(s) && !s.u.PassivesDisabled() && e.unit.GetTeamNumber()!==s.u.GetTeamNumber())
      s.u.Heal(e.damage*.25,undefined);
  },
  OnAttackStart(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer()) return;
    const u=this.GetParent() as Unit;
    if(e.attacker!==u && e.target!==u) return;
    if(u.wtdStoryBoss) storyAttackStart(u.wtdStoryBoss,e);
  },
  OnAttackLanded(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer()) return;
    const u=this.GetParent() as Unit;
    if(e.attacker===u && u.wtdStoryBoss) storyAttackLanded(u.wtdStoryBoss,e);
  },
  GetModifierPreAttack_CriticalStrike(this:Mod) {
    if(!IsServer()) return;
    const u=this.GetParent() as Unit;
    if(u.wtdStoryBoss?.raw==="H00E" && !u.PassivesDisabled() && RandomInt(1,5)===1) return 200;
  },
  GetModifierEvasion_Constant(this:Mod) {return this.GetParent().PassivesDisabled()?0:this.GetStackCount();},
  GetModifierPhysical_ConstantBlock(this:Mod,e:ModifierAttackEvent) {
    if(!IsServer() || e.inflictor || e.damage<=1) return 0;
    const u=this.GetParent() as Unit;
    if(u.wtdStoryBoss?.raw!=="h00J" || u.PassivesDisabled() || RandomInt(1,100)>40) return 0;
    return Math.min(100,e.damage-1);
  },
  IsAura(this:Mod) {return this.GetParent().GetUnitName()===eastUnit("N00R",true);},
  GetAuraRadius(){return 900;},
  GetAuraDuration(){return .5;},
  GetAuraSearchTeam(){return UnitTargetTeam.FRIENDLY;},
  GetAuraSearchType(){return UnitTargetType.HEROES_AND_CREEPS;},
  GetAuraSearchFlags(){return UnitTargetFlags.NONE;},
  GetModifierAura(){return "modifier_wtd_story_aura";},
};

// A07J 与 A10G 在原图相加。华雄本人的攻速已写入 monsterStats。
env.modifier_wtd_story_aura={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  OnCreated(this:Mod){if(IsServer()) this.SetStackCount(storyDifficulty());},
  DeclareFunctions(){return [ModifierFunction.MOVESPEED_BONUS_PERCENTAGE,ModifierFunction.ATTACKSPEED_BONUS_CONSTANT];},
  GetModifierMoveSpeedBonus_Percentage(this:Mod){
    const base=this.GetParent().GetBaseMoveSpeed();
    return base>0?Math.max(0,Math.min(15/storyMoveFactor(this.GetStackCount()),(522/base-1)*100)):0;
  },
  GetModifierAttackSpeedBonus_Constant(this:Mod){return this.GetCaster()===this.GetParent()?0:15/storyHaste(this.GetStackCount());},
};
env.modifier_wtd_story_hex={
  IsDebuff(){return true;},
  GetTexture(){return "lion_voodoo";},
  CheckState(){return {
    [ModifierState.HEXED]:true,[ModifierState.SILENCED]:true,[ModifierState.DISARMED]:true,
    [ModifierState.MUTED]:true,
  };},
  DeclareFunctions(){return [ModifierFunction.MODEL_CHANGE];},
  GetModifierModelChange(){return "models/props_gameplay/sheep01.vmdl";},
};
env.modifier_wtd_story_lift={
  IsHidden(){return true;},
  IsPurgable(){return false;},
  DeclareFunctions(){return [ModifierFunction.VISUAL_Z_DELTA];},
  GetVisualZDelta(this:Mod){
    const t=Math.min(1,Math.max(0,this.GetElapsedTime()/Math.max(.01,this.GetDuration())));
    return 4*t*(1-t)*this.GetStackCount();
  },
};
