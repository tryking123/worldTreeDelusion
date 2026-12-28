import {appearanceModel} from "./skin";
import {playerOf} from "./playerHero";
import { book, prepare } from "./book";
import { Actor, abilityName, Combat, Effect, live } from "./combat";
import { roster, asura } from "./roster";

// 仅在本地 Workshop Tools 显式指定 -wtd_trial 时开跑，普通游戏和其他玩家不受影响。
export function trialEnabled() {
  return IsInToolsMode() && !IsDedicatedServer() && !!GlobalSys.CommandLineCheck("-wtd_trial");
}
function target(at:Vector,health:number) {
  const u=CreateUnitByName("npc_wtd_golem",at,true,undefined,undefined,DotaTeam.BADGUYS);
  u.SetIdleAcquire(false);u.SetAcquisitionRange(0);u.SetBaseMoveSpeed(0);
  u.SetBaseMaxHealth(health);u.SetMaxHealth(health);u.SetHealth(health);
  u.SetBaseDamageMin(10);u.SetBaseDamageMax(10);
  return u;
}
const dummies:Partial<Record<PlayerID,CDOTA_BaseNPC>>={};
export function practice(id:PlayerID) {
  const h=PlayerResource.GetSelectedHeroEntity(id);
  if((!IsInToolsMode() && !GameRules.IsCheatMode()) || !live(h)) return;
  const prev=dummies[id];
  if(live(prev)) {UTIL_Remove(prev);delete dummies[id];return;}
  const p=h.GetAbsOrigin(),f=h.GetForwardVector();
  const t=target(Vector(p.x+f.x*220,p.y+f.y*220,p.z),100000);
  dummies[id]=t;
  t.AddNewModifier(h,undefined,"modifier_kill",{duration:180});
}

// 每名英雄由引擎按真实 KV 创建。给英雄下达施法和普攻指令，记录引擎实际触发的回调。
export function beginTrial() {
  const subjects=[...roster,asura];
  const mode=GameRules.GetGameModeEntity();
  let index=0, casts=0, passives=0, missed=0, wrong=0, checks=0, failed=0;
  function verify(label:string,ok:boolean) {
    checks++;
    if(!ok) failed++;
    print("[WTD-TEST] CHECK",label,ok?"OK":"FAIL");
  }
  const schedule=(time:number,fn:(this:void)=>void)=>{
    mode.SetContextThink(DoUniqueString("wtd_step"),()=>{fn();return undefined;},time);
  };
  function next() {
    const player=PlayerResource.GetSelectedHeroEntity(0 as PlayerID);
    if(!live(player)) {schedule(0.5,()=>next());return;}
    if(index>=subjects.length) {
      const pid=0 as PlayerID;
      const selected=()=>playerOf(player)===pid && PlayerResource.GetSelectedHeroEntity(pid)===player &&
        PlayerResource.GetPlayer(pid)?.GetAssignedHero()===player;
      verify("assigned-owner",selected());
      // 只在专门的测试局验证主英雄死亡后仍能被控制和使用原有技能。
      player.ForceKill(false);
      player.SetTimeUntilRespawn(2);
      schedule(3,()=>{
        verify("assigned-respawn",live(player) && selected() && player.HasModifier("modifier_wtd_runtime") &&
          !!player.FindAbilityByName(abilityName((player as Actor).wtdId!,0)));
        print("[WTD-TEST] END",index,casts,passives,missed,wrong,checks,failed);
      });
      return;
    }
    const [id,,base]=subjects[index++];
    const name="npc_dota_hero_"+base;
    const pos=player.GetAbsOrigin();
    const home=Vector(pos.x-330,pos.y-350,pos.z),spot=Vector(home.x+115,home.y,home.z);
    print("[WTD-TEST] BEGIN",index,id,name);
    PrecacheUnitByNameAsync(name,()=>{
      const hero=CreateUnitByName(name,home,true,undefined,undefined,DotaTeam.GOODGUYS) as Actor;
      if(!live(hero) || hero.GetPlayerOwnerID()>=0) {
        print("[WTD-TEST] invalid NPC",id);wrong++;schedule(0.2,()=>next());return;
      }
      hero.SetIdleAcquire(false);hero.SetAcquisitionRange(0);
      hero.wtdTrace={};
      const slots=[0,1,2,5];
      for(let i=0;i<4;i++) {
        const actual=hero.GetAbilityByIndex(slots[i])?.GetAbilityName();
        if(actual!==abilityName(id,i)) {print("[WTD-TEST] KV",id,i,actual);wrong++;}
      }
      prepare(hero,id);
      // 该场景检查全部技能的引擎回调，额外提供测试属性以满足各招式的法力和受击要求。
      hero.ModifyStrength(80);hero.ModifyAgility(80);hero.ModifyIntellect(500);hero.CalculateStatBonus(true);
      if(id==="U006") {
        const bonus=hero.FindAllModifiersByName("modifier_wtd_effect").find(m=>(m as Effect).key==="asura") as Effect|undefined;
        const ready=bonus?.values?.str===300 && hero.GetStrength()>=hero.GetBaseStrength()+299.5;
        verify("asura-strength",ready);
        if(ready) hero.wtdTrace[abilityName(id,3)]="stats";
      }
      if(id==="H000") {
        const arrow=hero.FindAbilityByName(abilityName(id,0))!;
        const poison=arrow.GetCooldown(1);
        arrow.ToggleAutoCast();
        verify("arrow-switch",poison===16 && arrow.GetCooldown(1)===17);
        arrow.ToggleAutoCast();
      }
      const model=appearanceModel(id);
      if(model!==undefined) verify("model-"+id,hero.GetModelName()===model && hero.GetRenderAlpha()===255);
      const dummy=target(spot,100000);
      hero.SetHealth(Math.floor(hero.GetMaxHealth()*0.82));
      const initial=hero.GetHealth();
      let slot=0,waits=0;
      function step() {
        while(slot<4 && book[id][slot].mode==="passive") slot++;
        // 举盾与自我禁锢期间，正常等待英雄恢复施法能力。
        if(slot<4 && live(hero) && (hero.IsSilenced() || hero.IsStunned()) && waits++<65) {
          schedule(0.1,()=>step());
          return;
        }
        if(slot>=4 || !live(hero)) {
          schedule(0.14,()=>strike());
          return;
        }
        const skill=book[id][slot];
        const ability=hero.FindAbilityByName(abilityName(id,slot++));
        if(ability && live(dummy)) {
          hero.Stop();
          hero.SetMana(hero.GetMaxMana());
          const o=hero.GetAbsOrigin(),p=dummy.GetAbsOrigin();
          if(Math.abs(p.x-o.x)+Math.abs(p.y-o.y)>320) FindClearSpaceForUnit(hero,home,true);
          const h=hero.GetAbsOrigin();
          hero.SetForwardVector((Vector(p.x-h.x,p.y-h.y,0)).Normalized());
          if(skill.mode==="ally") hero.CastAbilityOnTarget(hero,ability,-1);
          else if(skill.mode==="enemy" || skill.mode==="both") hero.CastAbilityOnTarget(dummy,ability,-1);
          else if(skill.mode==="point") hero.CastAbilityOnPosition(p,ability,-1);
          else hero.CastAbilityNoTarget(ability,-1);
        }
        schedule(0.32,()=>step());
      }
      function strike() {
        if(live(hero) && live(dummy)) {
          for(let i=0;i<6 && live(dummy);i++) hero.PerformAttack(dummy,false,true,true,true,false,false,true);
          if(live(dummy)) dummy.PerformAttack(hero,false,true,true,true,false,false,true);
          const minion=target(home,40);
          hero.PerformAttack(minion,false,true,true,true,false,false,true);
          if(live(minion)) UTIL_Remove(minion);
        }
        if(id==="H000") {
          const a=hero.FindAbilityByName("wtd_h000_e")!;
          const ctx=new Combat(hero,a);
          const friendly=PlayerResource.GetSelectedHeroEntity(0 as PlayerID)!;
          const hp=friendly.GetHealth();
          verify("friendly-fire",ctx.hit(friendly,150)===0 && hp===friendly.GetHealth());
          verify("real-hit",live(dummy) && dummy.GetHealth()<100000);
          const spent=target(home,35);
          ctx.hit(spent,90,"pure");
          ctx.later(0.15,()=>verify("delayed-dead-target",!live(spent) && ctx.hit(spent,90)===0));
          // 场上的玩家与测试英雄各自拥有鹰眼。第二次施加只刷新一份。
          const other=new Combat(friendly,friendly.FindAbilityByName("wtd_h000_e")!);
          other.buff(hero,0.36,{attack:15},"sharedSight");
          const seen=()=>hero.FindAllModifiersByName("modifier_wtd_effect").filter(m=>(m as Effect).key==="sharedSight").length;
          verify("two-sources-one-buff",seen()===1);
          ctx.later(0.55,()=>verify("buff-expired",seen()===0));
        }
        if(id==="H006" && live(hero)) {
          const hp=hero.GetHealth();
          ApplyDamage({victim:hero,attacker:dummy,damage:45,damage_type:DamageTypes.PURE});
          verify("shield-block",hero.GetHealth()===hp);
        }
        schedule(id==="H007" || id==="H01E" ? 2.7 : 0.75,()=>finish());
      }
      function finish() {
        const trace=hero.wtdTrace ?? {};
        if(id==="H007") verify("full-charge-ended",hero.wtdState?.lightEnd===0 && (hero.wtdState?.lightEcho===1 || !hero.FindAbilityByName("wtd_h007_r")?.IsCooldownReady()));
        if(id==="O001") verify("healing",hero.GetHealth()>initial);
        if(id==="H01E") verify("ultimate-power",hero.GetAverageTrueAttackDamage(undefined)>=250);
        let status="";
        for(let i=0;i<4;i++) {
          const key=abilityName(id,i),flag=trace[key];
          if(flag==="cast") casts++;
          else if(flag && book[id][i].mode==="passive") passives++;
          else {missed++;print("[WTD-TEST] MISS",key,book[id][i].mode);}
          status+=" "+(flag ?? "-");
        }
        print("[WTD-TEST] RESULT",id,status,"target lost",live(dummy)?100000-dummy.GetHealth():100000,
          "self delta",live(hero)?hero.GetHealth()-initial:0);
        if(IsValidEntity(dummy)) UTIL_Remove(dummy);
        if(IsValidEntity(hero)) UTIL_Remove(hero);
        schedule(0.15,()=>next());
      }
      schedule(0.18,()=>{
        // 先测试一次未被护盾、反伤或无敌完全抵消的敌方来伤，再开始施法连招。
        if(book[id].some(s=>s.mode==="passive" && (s.hurt!==undefined || s.block!==undefined)) && live(hero) && live(dummy)) {
          ApplyDamage({victim:hero,attacker:dummy,damage:50,damage_type:DamageTypes.PURE});
        }
        step();
      });
    });
  }
  schedule(0.5,()=>next());
}
