import {Actor,Combat,abilityName,live,Effect} from "./combat";
import {book,fire,prepare} from "./book";
import {roster,asura} from "./roster";
import {balance,playerOf} from "./playerHero";
import {progress,setTier,trainingKit} from "./ascension";
import {heroLevelCap,heroXP} from "./experience";
import {extraSkills} from "./extraSkills";
import {heroStats} from "./heroStats";
import {exchange,Instance,inventory,idOf} from "./items/state";
import {cast} from "./items/use";

export function growthTrialEnabled() {
  return IsInToolsMode() && !IsDedicatedServer() && !!GlobalSys.CommandLineCheck("-wtd_growth_trial");
}
function later(t:number,fn:(this:void)=>void) {
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("growth"),()=>{
    fn();return undefined;
  },t);
}
function main() {return PlayerResource.GetSelectedHeroEntity(0 as PlayerID) as Actor;}
function item(h:Actor,id:string) {
  for(let i=0;i<6;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined;
    if(it && idOf(it)===id) return it;
  }
}
function use(h:Actor,id:string) {
  const it=item(h,id);
  if(it) cast.call(it);
  else print("[WTD-PATH] missing",id);
}
function result(label:string,ok:boolean) {print("[WTD-PATH]",label,ok?"OK":"FAIL");return ok;}

// 让真实玩家英雄逐个交出材料和费用，核对重建后归属、经验、属性与同一件装备。
function path(i=1) {
  const h=main();
  if(!live(h)) {later(.3,()=>path(i));return;}
  if(i===1) {
    exchange(h,[],["I03R","I08C"],0 as PlayerID);
    use(h,"I08C");
    result(h.GetLevel()<100?"low-level":"missing-proof",!!item(h,"I08C") && progress(h).rebirth===0);
    exchange(h,[1],[]);
    h.ModifyStrength(7);
  }
  const kit=trainingKit(h,"rebirth"),n=inventory(h).counters;
  const before=balance(h),seeds=n.seed,wood=n.wood,blade=item(h,"I03R");
  print("[WTD-PATH] attempt",i,h.GetLevel(),h.GetCurrentXP(),before,h.GetBaseStrength(),kit ?? "");
  if(i===1) {
    const p=item(h,"I08B")!;
    p.bound=1 as PlayerID; p.labOwner=1 as PlayerID;
    use(h,"I08C");
    result("wrong-owner",item(h,"I08B")===p && balance(h)===before && n.seed===seeds);
    p.bound=0 as PlayerID;p.labOwner=0 as PlayerID;
  }
  use(h,"I08C");
  later(.32,()=>{
    const hero=main();
    if(!result("rebirth-"+i,live(hero) && hero!==h && hero.GetLevel()===1 && progress(hero).rebirth===i &&
       playerOf(hero)===0 && PlayerResource.GetPlayer(0 as PlayerID)?.GetAssignedHero()===hero)) return;
    result("inventory-"+i,!!blade && item(hero,"I03R")===blade && !item(hero,"I08C") && !item(hero,"I08B") &&
      balance(hero)===before-5000 && n.seed===seeds-[30,50,100,150,200,300][i-1] && n.wood===wood-50);
    print("[WTD-PATH] base",hero.GetBaseStrength(),hero.GetBaseAgility(),hero.GetBaseIntellect(),balance(hero));
    const initial=heroStats[hero.wtdId!];
    result("permanent-"+i,Math.abs(hero.GetBaseStrength()-(initial.str+7+100*i))<.01 &&
      Math.abs(hero.GetBaseAgility()-(initial.agi+100*i))<.01 && Math.abs(hero.GetBaseIntellect()-(initial.int+100*i))<.01);
    if(i<6) {path(i+1);return;}
    trainingKit(hero,"rebirth");
    use(hero,"I08C");
    result("seventh-refused",!!item(hero,"I08C") && progress(hero).rebirth===6);
    exchange(hero,[1,2],[]);
    hero.SetIdleAcquire(false);hero.SetAcquisitionRange(0);
    trainingKit(hero,"challenge");
    use(hero,"I08A");
    later(.45,()=>{
      const c=new Combat(hero,hero.GetAbilityByIndex(0)!);
      const t=c.enemies(c.o,800)[0];
      if(live(t)) c.hit(t,5000000,"pure");
      later(.4,()=>{
        result("heart-proof",item(hero,"I08B")?.bound===0);
        exchange(hero,[],["I0BK"],0 as PlayerID);
        use(hero,"I0BK");
        trainingKit(hero,"career");
        use(hero,"I0BK");
        if(!result("relic",inventory(hero).counters.task===1)) return;
        c.buff(hero,12,{incoming:-99},"trial-safety");
        use(hero,"I0BK");
        later(10.6,()=>{
          if(!result("endurance",inventory(hero).counters.task===2)) return;
          use(hero,"I0BK");
          const targets=c.enemies(hero.GetAbsOrigin(),800);
          result("eight-mirrors",targets.length===8);
          later(.4,()=>{
            for(const target of targets) c.hit(target,5000000,"pure");
            later(.45,()=>{
              result("career",progress(hero).job===1 && !item(hero,"I0BK"));
              const str=hero.GetStrength();
              exchange(hero,[],["I0BK"],0 as PlayerID);
              use(hero,"I0BK");
              result("repeat-refused",!!item(hero,"I0BK") && str===hero.GetStrength());
              print("[WTD-PATH] END");
            });
          });
        });
      });
    });
  });
}

function dummy(p:Vector,hp=5000000) {
  const u=CreateUnitByName("npc_wtd_golem",p,true,undefined,undefined,DotaTeam.BADGUYS);
  u.SetIdleAcquire(false);u.SetAcquisitionRange(0);u.SetBaseMoveSpeed(0);
  u.SetBaseMaxHealth(hp);u.SetMaxHealth(hp);u.SetHealth(hp);
  u.SetBaseDamageMin(80);u.SetBaseDamageMax(80);
  return u;
}
export function beginGrowthTrial() {
  if(!growthTrialEnabled()) return;
  if(!GlobalSys.CommandLineCheck("-wtd_combat_only")) later(.8,()=>{
    const h=main();
    if(!live(h)) return;
    if(!!GlobalSys.CommandLineCheck("-wtd_inherit")) {
      exchange(h,[],["I09L"],0 as PlayerID);
      h.AddExperience(heroXP[heroLevelCap]-h.GetCurrentXP(),ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
      const xp=h.GetCurrentXP();
      use(h,"I09L");
      later(.55,()=>{
        const next=main();
        result("inheritance",live(next) && next.wtdId==="U006" && next.GetLevel()===heroLevelCap && next.GetCurrentXP()===xp && !item(next,"I09L"));
        path();
      });
    } else path();
  });
  if(!!GlobalSys.CommandLineCheck("-wtd_path_only")) return;
  const list=[...roster,asura];
  let index=0,missed=0,done=0;
  const focus=String(GlobalSys.CommandLineStr("-wtd_focus",""));
  const next= function(this:void){
    const owner=main();
    if(!live(owner)) {later(.4,next);return;}
    while(index<list.length && focus!=="" && !focus.includes(list[index][0])) index++;
    if(index>=list.length) {
      print("[WTD-GROW] END",done,missed);
      return;
    }
    const [id,,base]=list[index++];
    const name="npc_dota_hero_"+base;
    print("[WTD-GROW] BEGIN",id);
    const p=owner.GetAbsOrigin();
    PrecacheUnitByNameAsync(name,()=>{
      const home=Vector(p.x-580,p.y-660,p.z);
      const h=CreateUnitByName(name,home,true,undefined,undefined,DotaTeam.GOODGUYS) as Actor;
      if(!live(h) || h.GetPlayerOwnerID()>=0) {print("[WTD-GROW] FAIL",id,"spawn");later(.2,next);return;}
      const units:CDOTA_BaseNPC[]=[];
      const create=(hp?:number)=>{
        const o=h.GetAbsOrigin();
        const t=dummy(Vector(o.x+130,o.y,o.z),hp);
        units.push(t);
        return t;
      };
      h.SetIdleAcquire(false);h.SetAcquisitionRange(0);h.wtdTrace={}; h.wtdProcs={};h.wtdRoll=0;
      prepare(h,id);
      const before=h.GetBaseStrength();
      let good=true;
      for(let tier=1;tier<=6;tier++) {
        setTier(h,tier,false);
        good=good && h.GetBaseStrength()===before+tier*100 && progress(h).rebirth===tier && progress(h).job===0;
      }
      setTier(h,6,true);
      const job=extraSkills[id].find(r=>r.kind==="转职")!;
      const grants=job.grants!;
      const buff=h.FindAllModifiersByName("modifier_wtd_effect").filter(m=>(m as Effect).key==="promotion") as Effect[];
      good=good && buff.length===1 && progress(h).job===1;
      for(const k in grants) if(buff[0]?.values?.[k as keyof typeof grants]!==grants[k as keyof typeof grants]) good=false;
      for(let k=0;k<4;k++) {
        const s=book[id][k],expected=s.jobCd ?? s.rebirthCd ?? (id==="H000" && k===0?7:undefined);
        if(expected===undefined) continue;
        const actual=h.FindAbilityByName(abilityName(id,k))!.GetCooldown(1);
        if(Math.abs(actual-expected)>.01) {good=false;print("[WTD-GROW] FAIL",id,"cooldown",k,actual,expected);}
      }
      if(!good) print("[WTD-GROW] FAIL",id,"awards");
      let target=create(),slot=0,wait=0;
      const near=()=>{
        if(!live(target)) target=create();
        if(h.GetRangeToUnit(target)>270) {
          const o=h.GetAbsOrigin();
          FindClearSpaceForUnit(target,Vector(o.x+115,o.y,o.z),true);
        }
        return target;
      };
      const attack=()=>{
        if(!live(h)) return;
        const t=near();
        // PerformAttack 跳过前摇，按正常攻击顺序派发前摇判定。
        if(id==="O009" || id==="U00J") fire(h,"attackStart",t);
        h.PerformAttack(t,false,true,true,true,false,false,true);
      };
      const finish= function(this:void){
        const records=extraSkills[id],tr=h.wtdProcs!;
        let absent="",hits=0,total=0,casts=0;
        for(const [key,count] of [["job",1],["combo",records.filter(r=>r.kind==="组合分支").length],
          ["rebirth",records.filter(r=>r.kind==="转生").length-1]] as const) {
          for(let j=1;j<=count;j++) {
            total++;
            if((tr[key+j] ?? 0)>0) hits++;else absent+=key+j+",";
          }
        }
        for(let j=0;j<4;j++) if(h.wtdTrace?.[abilityName(id,j)]==="cast") casts++;
        const active=book[id].filter(s=>s.mode!=="passive").length;
        const loss=units.reduce((v,t)=>v+(live(t)?t.GetMaxHealth()-t.GetHealth():0),0);
        print("[WTD-GROW] RESULT",id,good?1:0,hits,total,casts,active,tr.fx ?? 0,tr.particles ?? 0,loss,absent || "-");
        missed+=total-hits;done++;
        for(const u of units) if(IsValidEntity(u)) UTIL_Remove(u);
        if(IsValidEntity(h)) UTIL_Remove(h);
        later(.1,next);
      };
      const end=()=>{
        if(live(h)) {
          if(id==="N01V") {
            fire(h,"block",near(),240,DamageTypes.PHYSICAL);
            attack();
            const q=h.FindAbilityByName(abilityName(id,0))!;
            q.EndCooldown();
            h.CastAbilityOnPosition(near().GetAbsOrigin(),q,-1);
            later(.81,()=>{
              if(live(h)) h.CastAbilityNoTarget(h.FindAbilityByName(abilityName(id,3))!,-1);
            });
          }
          if(id==="E00N") {h.wtdRoll=5;attack();h.wtdRoll=0;}
          for(let i=0;i<12;i++) attack();
          if(live(h)) {
            const t=near();
            t.PerformAttack(h,false,true,true,true,false,false,true);
            fire(h,"hurt",t,h.GetMaxHealth()*.3,DamageTypes.PHYSICAL);
            if(id==="H006" || id==="E009" || id==="E01K") fire(h,"block",t,h.GetMaxHealth()*3,DamageTypes.PHYSICAL);
            if(id==="O00I") fire(h,"absorb",t);
            for(let i=0;i<3;i++) {
              const weak=create(20);
              new Combat(h,h.GetAbilityByIndex(0)!).hit(weak,1000,"pure");
            }
          }
        }
        later(id==="H007" || id==="H01E"?2.8:id==="N01V"?1.45:.85,finish);
      };
      const step= function(this:void){
        while(slot<4 && book[id][slot].mode==="passive") slot++;
        if(slot>=4 || !live(h)) {end();return;}
        if((h.IsStunned() || h.IsSilenced()) && wait++<24) {later(.14,step);return;}
        const i=slot++,spec=book[id][i],a=h.FindAbilityByName(abilityName(id,i))!;
        h.Stop();h.SetMana(h.GetMaxMana());
        const t=near(),p=t.GetAbsOrigin(),o=h.GetAbsOrigin();
        h.SetForwardVector(Vector(p.x-o.x,p.y-o.y,0).Normalized());
        if(spec.mode==="ally") h.CastAbilityOnTarget(h,a,-1);
        else if(spec.mode==="enemy" || spec.mode==="both") h.CastAbilityOnTarget(t,a,-1);
        else if(spec.mode==="point") h.CastAbilityOnPosition(p,a,-1);
        else h.CastAbilityNoTarget(a,-1);
        const again=(id==="E007" && i===0) || (id==="E00Z" && i===0) || (id==="N01L" && i===1) || (id==="H01Q" && i===1);
        if(again) {
          later(.47,()=>{
            if(!live(h)) {end();return;}
            if(id==="N01L") fire(h,"block",near(),240,DamageTypes.PHYSICAL);
            if(id==="E007") h.CastAbilityOnTarget(near(),a,-1);
            else if(id==="N01L") h.CastAbilityNoTarget(a,-1);
            else h.CastAbilityOnPosition(near().GetAbsOrigin(),a,-1);
            later(.36,step);
          });
          return;
        }
        later(.32,step);
      };
      h.SetHealth(Math.floor(h.GetMaxHealth()*(id==="H016"?.15:.65)));
      later(.1,()=>{
        if(live(h) && live(target)) {
          // 先实际损失至少 15% 生命并结算回复，再累计承伤触发破甲吸血。
          if(id==="E01L") {h.SetHealth(Math.floor(h.GetMaxHealth()*.6));fire(h,"tick");}
          target.PerformAttack(h,false,true,true,true,false,false,true);
          if(id==="E01K") fire(h,"block",target,h.GetMaxHealth()*3,DamageTypes.PHYSICAL);
          if(id==="E01L" || id==="E01M") fire(h,"hurt",target,h.GetMaxHealth()*.26,DamageTypes.PHYSICAL);
          attack();
          fire(h,"block",near(),h.GetMaxHealth()*.3,DamageTypes.PHYSICAL);
        }
        step();
      });
    });
  };
  later(!!GlobalSys.CommandLineCheck("-wtd_combat_only")?.6:19,next);
}
