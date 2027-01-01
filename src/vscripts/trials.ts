import {appearanceModel} from "./skin";
import {playerOf} from "./playerHero";
import { book, prepare, refreshGrowth } from "./book";
import { Actor, abilityName, Combat, Effect, live } from "./combat";
import { roster, asura } from "./roster";
import {syncModelFx} from "./modelFx";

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
  let subjects=[...roster,asura];
  const mode=GameRules.GetGameModeEntity();
  const review=trialEnabled() && !!GlobalSys.CommandLineCheck("-wtd_fx_review");
  const passiveReview=review && !!GlobalSys.CommandLineCheck("-wtd_passive_review");
  // 专项局跳过无关主动技能，避免先把假人斩杀或先将施法者回满。
  const focus:Record<string,number>={O000:3,E007:2,H00P:1,O009:3,U007:1,U00I:3,N014:3,N015:2,O00C:1,
    N016:2,H015:2,E00N:3,H01N:2,O00M:1,H01J:2,O00L:0,E01L:0,N01I:2,U006:3};
  if(passiveReview) {
    subjects=subjects.filter(row=>focus[row[0]]!==undefined);
    subjects.push(subjects.find(row=>row[0]==="O00L")!); // 单独创建转职英雄，对比两次阵亡。
  }
  if(review) {
    CustomNetTables.SetTableValue("wtd_selection","items",{id:"",deadline:0,enabled:0});
    mode.SetCameraDistanceOverride(passiveReview?1450:1180);
  }
  let stage:Vector|undefined;
  let index=0, casts=0, passives=0, missed=0, wrong=0, checks=0, failed=0;
  function verify(label:string,ok:boolean) {
    checks++;
    if(!ok) failed++;
    print("[WTD-TEST] CHECK",label,ok?"OK":"FAIL");
  }
  const schedule=(time:number,fn:(this:void)=>void)=>{
    mode.SetContextThink(DoUniqueString("wtd_step"),()=>{fn();return undefined;},time);
  };
  // 专项工具局按日志顺序保存引擎截图。被动共享该英雄的攻防场景。
  function capture(label:string,delay:number) {
    if(!review) return;
    schedule(delay,()=>{
      print("[WTD-SHOT]",label);
      SendToServerConsole("screenshot");
    });
  }
  function next() {
    const player=PlayerResource.GetSelectedHeroEntity(0 as PlayerID);
    if(!live(player)) {schedule(0.5,()=>next());return;}
    if(index>=subjects.length) {
      if(stage) {
        player.RemoveNoDraw();
        syncModelFx(player);
        mode.SetCameraDistanceOverride(1450);
      }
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
    if(review && !passiveReview && !stage) {
      // 固定对照场地，避免主英雄遮住施法和命中画面。
      stage=GetGroundPosition(Vector(pos.x-90,pos.y-220,pos.z),player);
      player.AddNoDraw();
      syncModelFx(player,true);
    }
    const home=stage??Vector(pos.x-330,pos.y-350,pos.z),spot=Vector(home.x+115,home.y,home.z);
    print("[WTD-TEST] BEGIN",index,id,name);
    PrecacheUnitByNameAsync(name,()=>{
      const hero=CreateUnitByName(name,home,true,undefined,undefined,DotaTeam.GOODGUYS) as Actor;
      if(!live(hero) || hero.GetPlayerOwnerID()>=0) {
        print("[WTD-TEST] invalid NPC",id);wrong++;schedule(0.2,()=>next());return;
      }
      hero.SetIdleAcquire(false);hero.SetAcquisitionRange(0);
      hero.wtdTrace={};
      if(review) {
        hero.wtdFxReview=true;
        hero.wtdFxSummons=[];
        hero.wtdRoll=0;
        PlayerResource.SetCameraTarget(0 as PlayerID,hero);
      }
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
      const second=review && (id==="O00H" || id==="E00X" || id==="H01K" || id==="H00Y" || id==="E00N" || id==="E01L")?
        target(Vector(spot.x,spot.y+110,spot.z),100000):undefined;
      hero.SetHealth(Math.floor(hero.GetMaxHealth()*0.82));
      const initial=hero.GetHealth();
      let slot=0,waits=0;
      function testPassive() {
        const key=abilityName(id,focus[id]);
        const progress=hero.wtdPerm ?? (hero.wtdPerm={});
        const attack=()=>hero.PerformAttack(dummy,false,true,true,true,false,false,true);
        const hurt=(ratio:number)=>ApplyDamage({victim:hero,attacker:dummy,damage:hero.GetMaxHealth()*ratio,damage_type:DamageTypes.PURE});
        const promote=()=>{progress.job=1;refreshGrowth(hero);};
        const values=()=> (hero.FindAllModifiersByName("modifier_wtd_effect") as Effect[])
          .filter(m=>m.GetAbility()?.GetAbilityName()===key).map(m=>m.values);
        const hp=hero.GetHealth();
        capture(key+"_base",.15);
        if(id==="E007" || id==="H00P") {
          hero.wtdRoll=100;
          if(id==="H00P") {
            const min=hero.GetBaseDamageMin(),max=hero.GetBaseDamageMax(),primary=hero.GetPrimaryStatValue();
            // 依次实杀 9、1、10 个假人，等待引擎派发死亡事件，再清理并核对实际攻击区间。
            const kills=(from:number,to:number)=>{
              const victims:CDOTA_BaseNPC[]=[];
              for(let i=from;i<to;i++) {
                const minion=target(Vector(home.x+900+i%5*85,home.y+220+Math.floor(i/5)*85,home.z),100);
                victims.push(minion);
                ApplyDamage({victim:minion,attacker:hero,damage:500,damage_type:DamageTypes.PURE});
              }
              schedule(.2,()=>{
                const low=hero.GetBaseDamageMin(),high=hero.GetBaseDamageMax(),bonus=Math.floor(to/10);
                const dead=victims.every(u=>!live(u));
                print("[WTD-TEST] SWORD",to,dead,hero.wtdState?.souls,primary,min,max,low,high);
                verify("sword-kills-"+to,dead && hero.wtdState?.souls===to%10 && hero.GetPrimaryStatValue()===primary &&
                  low===min+bonus && high===max+bonus);
                for(const u of victims) if(IsValidEntity(u)) UTIL_Remove(u);
                if(to<20) kills(to,to===9?10:20);
              });
            };
            kills(0,9);
          }
          attack();
          const delay=id==="H00P"?.38:0;
          schedule(.35+delay,()=>promote());
          schedule(.75+delay,()=>{hero.wtdRoll=0;attack();});
          capture(key+"_promoted",.88+delay);
        } else if(id==="N014") {
          hero.SetMana(hero.GetMaxMana());
          hero.CastAbilityOnPosition(dummy.GetAbsOrigin(),hero.FindAbilityByName("wtd_n014_q")!,-1);
          schedule(.52,()=>hero.CastAbilityNoTarget(hero.FindAbilityByName("wtd_n014_w")!,-1));
          capture(key+"_shadows",.96);
          schedule(1.25,()=>{
            const pets=FindUnitsInRadius(hero.GetTeamNumber(),hero.GetAbsOrigin(),undefined,1800,
              UnitTargetTeam.FRIENDLY,UnitTargetType.BASIC,UnitTargetFlags.NONE,FindOrder.CLOSEST,false).filter(u=>u.GetOwner()===hero);
            for(const kind of ["wolf","dragon"]) {
              const group=pets.filter(u=>u.GetUnitName()==="npc_wtd_"+kind);
              const copy=group.find(u=>u.GetRenderAlpha()===153);
              verify("shadow-"+kind,!!copy && group.some(u=>u.GetRenderAlpha()===255) &&
                (kind==="dragon"?copy.GetRenderColor().x===0:copy.GetRenderColor().x>0));
            }
            for(const u of pets) UTIL_Remove(u);
          });
        } else if(id==="N016") {
          hurt(.02);
          verify("no-early-revive",!hero.wtdState?.reprieve);
          schedule(.48,()=>{
            hero.SetHealth(Math.floor(hero.GetMaxHealth()*.4));
            hurt(1);
            verify("lethal-revive",live(hero) && (hero.wtdState?.reprieve ?? 0)>GameRules.GetGameTime());
          });
          capture(key+"_revive",.66);
        } else if(id==="E01L") {
          // 先排除 E 的概率格挡，再跨过 Q 的 10% 受伤门槛。
          hero.wtdRoll=100;hurt(.05);
          verify("pain-below",!values().some(v=>v?.cannotMiss));
          schedule(.25,()=>{hurt(.08);verify("pain-ready",values().some(v=>v?.cannotMiss));});
          capture(key+"_ready",.44);
          schedule(.76,()=>attack());
          capture(key+"_spent",.89);
          schedule(1.2,()=>verify("pain-released",!values().some(v=>v?.cannotMiss)));
        } else if(id==="O00L") {
          const promoted=index===subjects.length;
          if(promoted) promote();
          schedule(.45,()=>hurt(2));
          schedule(.8,()=>{
            print("[WTD-TEST] DEATH",promoted,live(hero),hero.wtdLife,hero.wtdPerm?.revival,hero.wtdTrace?.[key]);
            verify("bloodline-death",hero.wtdPerm?.revival===5 && !live(hero));
          });
          capture(key+(promoted?"_promoted":"_unpromoted"),.63);
        } else if(id==="H01N") {
          hero.wtdRoll=100;hurt(.02);
          schedule(.45,()=>{hero.wtdRoll=0;const before=hero.GetHealth();hurt(.02);verify("combat-block",hero.GetHealth()===before);});
          capture(key+"_block",.58);
        } else if(id==="N015" || id==="E00N") {
          hero.wtdRoll=5; // 避开碎刃同英雄 Q 的 3% 斩杀，同时命中 R 的 10% 暴击。
          attack();
          if(id==="N015") verify("lifesteal",hero.GetHealth()>hp);
          else verify("crit-target-survived",live(dummy) && dummy.GetHealth()<100000);
        } else if(id==="O000" || id==="U00I" || id==="U006") {
          schedule(.44,()=>{
            progress.rebirth=1;refreshGrowth(hero);
            verify("rebirth-"+id,values().some(v=>(v?.agi ?? v?.str ?? v?.int)===440));
          });
          capture(key+"_rebirth",.6);
        } else schedule(1.22,()=>{
          if(id==="O009" || id==="O00C" || id==="H015") verify("recovery-"+id,hero.GetHealth()>hp);
          else verify("passive-buff-"+id,values().some(v=>v?.attack!==undefined || v?.mana!==undefined));
        });
        schedule(1.45,()=>finish());
      }
      function step() {
        while(slot<4 && book[id][slot].mode==="passive") slot++;
        // 举盾与自我禁锢期间，正常等待英雄恢复施法能力。
        if(slot<4 && live(hero) && (hero.IsSilenced() || hero.IsStunned()) && waits++<65) {
          schedule(0.1,()=>step());
          return;
        }
        if(slot>=4 || !live(hero)) {
          if(review && id==="H00Y" && live(hero) && live(dummy)) {
            // 蓄满与消费错开一帧以上，防止同帧普攻让左侧武器效果完全跳过截图。
            ApplyDamage({victim:hero,attacker:dummy,damage:hero.GetMaxHealth()*.18,damage_type:DamageTypes.PURE});
            capture("wtd_h00y_e_ready",.16);
            schedule(.4,()=>strike());
            return;
          }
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
          if(review && id==="H00C" && slot===4) FindClearSpaceForUnit(hero,Vector(p.x-280,p.y,p.z),true);
          const h=hero.GetAbsOrigin();
          hero.SetForwardVector((Vector(p.x-h.x,p.y-h.y,0)).Normalized());
          if(skill.mode==="ally") hero.CastAbilityOnTarget(hero,ability,-1);
          else if(skill.mode==="enemy" || skill.mode==="both") hero.CastAbilityOnTarget(dummy,ability,-1);
          else if(skill.mode==="point") hero.CastAbilityOnPosition(p,ability,-1);
          else hero.CastAbilityNoTarget(ability,-1);
          const key=ability.GetAbilityName();
          capture(key,.18);
          if(review) capture(key+"_follow",.43);
          if(key==="wtd_h00p_r") capture(key+"_orbit",.55);
          if(key==="wtd_h01e_q") capture(key+"_fire",2.25);
          if(key==="wtd_h000_r" || key==="wtd_h007_q" || key==="wtd_h01q_w" || key==="wtd_h01e_w")
            capture(key+"_late",key==="wtd_h000_r"?.88:.58);
        }
        schedule(review?.62:.32,()=>step());
      }
      function strike() {
        capture(id+"_attack",.18);
        if(live(hero) && live(dummy)) {
          // 工具局补足触发条件，避免仅记录到计数回调。剑魔从十九层打到二十层。
          if(review && id==="N010" && hero.wtdState) hero.wtdState.blood=19;
          if(review && id==="H00X" && hero.wtdState) hero.wtdState.frost=.01;
          if(review && id==="N011") for(let i=0;i<7;i++)
            ApplyDamage({victim:hero,attacker:dummy,damage:5,damage_type:DamageTypes.PURE});
          if(review && id==="H016") hero.SetHealth(Math.floor(hero.GetMaxHealth()*.35));
          if(review && id==="N016") ApplyDamage({victim:hero,attacker:dummy,damage:hero.GetMaxHealth(),damage_type:DamageTypes.PURE});
          const attacks=review && (id==="N01O" || id==="E008" || id==="E00C")?9:6;
          for(let i=0;i<attacks && live(dummy);i++) hero.PerformAttack(dummy,false,true,true,true,false,false,true);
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
          if(review) schedule(.42,()=>{
            if(!live(hero) || !live(dummy)) return;
            const arrow=hero.FindAbilityByName("wtd_h000_q")!;
            arrow.EndCooldown();
            arrow.ToggleAutoCast();
            hero.CastAbilityNoTarget(arrow,-1);
            schedule(.18,()=>{
              verify("fire-arrow",hero.wtdState?.fire===1);
              if(live(hero) && live(dummy)) hero.PerformAttack(dummy,false,true,true,true,false,false,true);
            });
            capture("wtd_h000_q_fire",.33);
          });
        }
        if(id==="H006" && live(hero)) {
          const hp=hero.GetHealth();
          ApplyDamage({victim:hero,attacker:dummy,damage:45,damage_type:DamageTypes.PURE});
          verify("shield-block",hero.GetHealth()===hp);
        }
        schedule(id==="H007" || id==="H01E" ? 2.7 : review?1.1:.75,()=>finish());
      }
      function finish() {
        const trace=hero.wtdTrace ?? {};
        if(id==="H007") verify("full-charge-ended",hero.wtdState?.lightEnd===0 && (hero.wtdState?.lightEcho===1 || !hero.FindAbilityByName("wtd_h007_r")?.IsCooldownReady()));
        if(id==="O001") verify("healing",hero.GetHealth()>initial);
        if(id==="H01E") verify("ultimate-power",hero.GetAverageTrueAttackDamage(undefined)>=250);
        let status="";
        for(let i=0;i<4;i++) {
          if(passiveReview && i!==focus[id]) continue;
          const key=abilityName(id,i),flag=trace[key];
          if(flag==="cast") casts++;
          else if(flag && book[id][i].mode==="passive") passives++;
          else {missed++;print("[WTD-TEST] MISS",key,book[id][i].mode);}
          status+=" "+(flag ?? "-");
        }
        print("[WTD-TEST] RESULT",id,status,"target lost",live(dummy)?100000-dummy.GetHealth():100000,
          "self delta",live(hero)?hero.GetHealth()-initial:0);
        // 普通轮测已记录后再单独验证转职眩晕和诅咒，避免影响其他技能的基线。
        if(review && !passiveReview && (id==="O004" || id==="E00C") && live(hero)) {
          (hero.wtdPerm ?? (hero.wtdPerm={})).job=1;
          refreshGrowth(hero);
          const enemy=target(hero.GetAbsOrigin(),100000);
          if(id==="O004") {
            hero.wtdState!.bloodBlade=-1000;
            hero.SetHealth(hero.GetMaxHealth());
            ApplyDamage({victim:hero,attacker:enemy,damage:50,damage_type:DamageTypes.PURE});
          } else hero.PerformAttack(enemy,false,true,true,true,false,false,true);
          capture(abilityName(id,2)+"_promoted",.14);
          schedule(.42,()=>{if(IsValidEntity(enemy)) UTIL_Remove(enemy);cleanup();});
          return;
        }
        cleanup();
      }
      function cleanup() {
        if(review) PlayerResource.SetCameraTarget(0 as PlayerID,undefined);
        // 只回收本名测试英雄创建的单位，避免召唤物干扰下一名英雄的命中和截图。
        for(const pet of hero.wtdFxSummons??[]) if(IsValidEntity(pet)) UTIL_Remove(pet);
        if(second && IsValidEntity(second)) UTIL_Remove(second);
        if(IsValidEntity(dummy)) UTIL_Remove(dummy);
        if(IsValidEntity(hero)) UTIL_Remove(hero);
        schedule(0.15,()=>next());
      }
      schedule(0.18,()=>{
        if(passiveReview) {testPassive();return;}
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
