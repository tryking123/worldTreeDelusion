import {Actor,Combat,Effect,abilityName,live} from "../combat";
import {award} from "../playerHero";
import {heroXP} from "../experience";
import {actions,fiveGatesFerry,lessons,scrolls} from "./actions";
import {unlockPrices} from "./contracts";
import {legacy} from "./legacy";
import {gear,gearSets} from "./gear";
import {runeGrowth} from "./growth";
import {names} from "./names";
import {inventoryModifier} from "./passives";
import {exchange,idOf,Instance,inventory} from "./state";
import {clearScenarios,storyItems} from "./story";
import {cast} from "./use";
import {workshop,sampleParts} from "./workshop";
import {labEnabled} from "./lab";

export function sweepEnabled() {
  return labEnabled() && !!GlobalSys.CommandLineCheck("-wtd_item_sweep");
}

/** 在本地空局使用真实主英雄轮换物品。直接调用脚本入口，真实按键、施法前摇和目标过滤另由专项实测。 */
export function beginSweep() {
  if(!sweepEnabled()) return;
  const mode=GameRules.GetGameModeEntity();
  let pos=0,failed=0,held=0,casts=0,blocked=0;
  let home:Vector|undefined,enemy:CDOTA_BaseNPC|undefined,friend:CDOTA_BaseNPC|undefined;
  // 四位专属英雄之一，按正确次序验收启用凭证和礼包整批交付。
  const order=names.map(row=>row[0]).filter(id=>id!=="I0EM");
  order.splice(order.indexOf("I0BG"),0,"I0EM");
  const sets:Record<string,string[]>={};
  for(const [code] of names) {
    const set=gear[code]?.set;
    if(set) {
      const list=sets[set] ?? (sets[set]=[]);
      const slot=gear[code].slot;
      // 一套可能提供互斥的两把主手，或双手与主副手两种搭配。
      if(slot==="双手" && names.some(([other])=>gear[other]?.set===set && gear[other].slot==="主手")) continue;
      if(!list.some(k=>gear[k].slot===slot)) list.push(code);
    }
  }
  const tiers:[string,number][]=[];
  for(const name in gearSets) for(const n in gearSets[name]) tiers.push([name,Number(n)]);
  mode.SetContextThink("wtd_sweep",()=>{
    const h=PlayerResource.GetSelectedHeroEntity(0 as PlayerID) as Actor|undefined;
    if(!live(h)) return .4;
    const b=inventory(h);
    const m=h.FindModifierByName("modifier_wtd_inventory") as CDOTA_Modifier_Lua;
    if(!m) return .2;
    if(!home) {
      for(let i=0;i<9;i++) if(h.GetItemInSlot(i)) {print("[WTD-SWEEP] occupied");return undefined;}
      home=h.GetAbsOrigin();
      // 裸装仅 10 生命和 1 法力。给自动验收的英雄留足受伤与施法空间。
      h.ModifyStrength(60);h.ModifyIntellect(500);h.CalculateStatBonus(true);
      award(h,5000,ModifyGoldReason.UNSPECIFIED);
      h.SetIdleAcquire(false);h.SetAcquisitionRange(0);
      b.counters.tryOn=1;
      print("[WTD-SWEEP] BEGIN");
    }
    const reset=()=>{
      h.Stop();
      const remove:number[]=[];
      for(let i=0;i<9;i++) if(idOf(h.GetItemInSlot(i))) remove.push(i);
      if(remove.length>0 && !exchange(h,remove,[])) throw "remove";
      b.audit=undefined;
      b.timed={};b.xpPotions=[];b.permanent={};b.nextRune=undefined;
      b.counters.mutant=0;b.counters.attackFruit=0;
      b.counters.wood=100;b.counters.seed=2000;b.counters.pulse=-1;
      for(const e of h.FindAllModifiersByName("modifier_wtd_effect") as Effect[]) if(e.key!=="passive") e.Destroy();
      inventoryModifier.OnIntervalThink.call(m);
    };
    const refresh=()=>{b.counters.pulse=-1;inventoryModifier.OnIntervalThink.call(m);};
    let current="init";
    try {
      reset();
      if(pos<names.length) {
        const id=order[pos++];
        current=id;
        if(unlockPrices[id]) delete b.counters["own"+h.wtdId];
        b.counters.storyPoints=500;b.counters.rebirthPoints=500;
        const g=gear[id],a=actions[id] ?? legacy[id] ?? storyItems[id];
        const parts=workshop[id]?sampleParts(id):[];
        if(!exchange(h,[],[id],0 as PlayerID)) throw "give";
        const it=h.GetItemInSlot(0) as Instance;
        if(!it || idOf(it)!==id || it.labOwner!==0) throw "identity";
        let result="stored";
        const use=()=>{
          const audit:{result?:boolean;message?:string}={};
          b.audit=audit;
          cast.call(it);
          b.audit=undefined;
          if(audit.result===undefined) throw "missing response";
          if(audit.result===false && idOf(h.GetItemInSlot(0))!==id) throw "consumed on rejection";
          return audit;
        };
        if(g?.slot==="宠物" || g?.slot==="符石") {
          if(!use().result) throw "toggle";
        }
        refresh();
        if(g!==undefined) {
          if(!b.active.some(v=>v.item===it && v.id===id)) throw "inactive";
          for(const k of ["str","agi","int"] as const) {
            const actual=k==="str"?h.GetStrength():k==="agi"?h.GetAgility():h.GetIntellect(false);
            const base=k==="str"?h.GetBaseStrength():k==="agi"?h.GetBaseAgility():h.GetBaseIntellect();
            const expected=base+(g[k] ?? 0)+(it.medal?.[k] ?? 0)+(g.allPerLevel ?? 0)*h.GetLevel();
            if(Math.abs(actual-expected)>.51) throw k+" "+actual+"/"+expected;
          }
          if(g.slot==="宠物" && !live(b.familiar)) throw "summon";
          held++;result="worn";
        }
        if(a!==undefined || workshop[id]!==undefined) {
          if(parts.length>0 && !exchange(h,[],parts,0 as PlayerID)) throw "parts";
          const targetMode=(a as {mode?:string}|undefined)?.mode;
          if(!live(enemy) || enemy.GetTeamNumber()===h.GetTeamNumber()) {
            const o=h.GetAbsOrigin();
            enemy=CreateUnitByName("npc_wtd_golem",Vector(o.x+175,o.y,o.z),true,undefined,undefined,DotaTeam.BADGUYS);
            enemy.SetIdleAcquire(false);enemy.SetAcquisitionRange(0);enemy.SetBaseMoveSpeed(0);
            enemy.SetBaseMaxHealth(200000);enemy.SetMaxHealth(200000);enemy.SetHealth(200000);
            enemy.AddNewModifier(h,undefined,"modifier_kill",{duration:18});
          }
          if(!live(friend)) {
            friend=CreateUnitByName("npc_wtd_wolf",h.GetAbsOrigin(),true,h,h,DotaTeam.GOODGUYS);
            friend.SetIdleAcquire(false);friend.SetAcquisitionRange(0);
            friend.AddNewModifier(h,undefined,"modifier_kill",{duration:18});
          }
          const o=h.GetAbsOrigin();
          if(id==="gfor" || id==="sfog") {
            const pos=h.GetAbsOrigin();
            const tower=CreateUnitByName("npc_wtd_ward",Vector(pos.x+210,pos.y,pos.z),true,undefined,undefined,
              id==="sfog"?DotaTeam.BADGUYS:DotaTeam.GOODGUYS);
            tower.AddNewModifier(h,undefined,"modifier_kill",{duration:1});
          }
          let actor:Actor|undefined,aim:CDOTA_BaseNPC|undefined;
          if(id==="gsou" || id==="gvsm" || id==="rspl") {
            actor=CreateUnitByName(h.GetUnitName(),Vector(o.x+165,o.y+150,o.z),true,undefined,undefined,
              id==="rspl"?DotaTeam.GOODGUYS:DotaTeam.BADGUYS) as Actor;
            actor.SetIdleAcquire(false);actor.SetAcquisitionRange(0);
            if(id==="gsou") aim=actor;
            if(id==="gvsm") aim=new Combat(actor,actor.GetAbilityByIndex(0)!).summon(o,4,10,500,"wolf");
          }
          if(id==="schl") friend.SetHealth(50);
          if(id==="woms") {enemy.SetMaxMana(150);enemy.SetMana(150);}
          if(id==="I01M") FindClearSpaceForUnit(h,Vector(fiveGatesFerry.x,fiveGatesFerry.y,0),true);
          h.SetCursorCastTarget(aim ?? (targetMode==="point"?undefined:targetMode==="enemy"||targetMode==="both"?enemy:
            ["tmsc","ssan","spre","stwp","schl","stel"].includes(id)?friend:h));
          h.SetCursorPosition(Vector(o.x+240,o.y+60,o.z));
          h.SetHealth(Math.max(1,Math.floor(h.GetMaxHealth()*.6)));
          h.SetMana(Math.min(h.GetMaxMana()-10,Math.max(350,h.GetMaxMana()*.6)));
          if(id==="I00G" || id==="I00H") {
            const location=Entities.FindByName(undefined,id==="I00G"?"wtd_c01_well":"wtd_shop_c01");
            if(location) FindClearSpaceForUnit(h,location.GetAbsOrigin(),true);
          }
          it.souls=5;
          const charge=it.GetCurrentCharges(),r=use();
          if(aim && aim!==actor && live(aim)) UTIL_Remove(aim);
          if(live(actor)) UTIL_Remove(actor);
          if(r.result) {
            if(runeGrowth[id]) {
              for(let j=0;j<2;j++) {
                it.kills=runeGrowth[id][j];
                refresh();
                const value=j===0?88:150;
                print("[WTD-SWEEP] RUNE",id,j+2,h.GetStrength(),h.GetBaseStrength(),b.bonuses.str,b.bonuses.mana,b.bonuses.xpPct ?? 0);
                if(Math.abs(h.GetStrength()-h.GetBaseStrength()-value)>.51 || b.bonuses.str!==value || b.bonuses.mana!==(j===0?200:1000) ||
                    (b.bonuses.xpPct ?? 0)!==(j===0?30:0)) throw "rune stage "+(j+2);
              }
            }
            if(id==="I0DE" && b.counters.I0DE!==1) throw "transport title";
            if(id==="I0BG" && !["I0BH","I0E2","I0E3"].every((k,i)=>idOf(h.GetItemInSlot(i))===k)) throw "missing exclusive gear";
            if(scrolls[id] && !b.timed.shrine) throw "no shrine";
            if(!workshop[id] && charge>0 && idOf(h.GetItemInSlot(0))===id && it.GetCurrentCharges()!==charge-1) throw "charges";
            casts++;result="used";
          } else {
            if(!["I000","I001","I002","I003","I08A","I08C","I0BK","I09L","I09Y","I09Z","I0DL"].includes(id)) throw "rejected "+r.message;
            if(h.GetItemInSlot(0)!==it || it.GetCurrentCharges()!==charge) throw "rejection consumed item";
            blocked++;result="condition";
          }
          h.SetCursorCastTarget(undefined);
          if(home && (Math.abs(h.GetAbsOrigin().x-home.x)>400 || Math.abs(h.GetAbsOrigin().y-home.y)>400)) FindClearSpaceForUnit(h,home,true);
          print("[WTD-SWEEP]",id,result,r.message ?? "");
        } else print("[WTD-SWEEP]",id,result);
      } else if(pos<names.length+tiers.length) {
        const [name,count]=tiers[pos++-names.length];
        current=name+"-"+count;
        const codes=sets[name].slice(0,count);
        if(!exchange(h,[],codes,0 as PlayerID)) throw "set give";
        refresh();
        if(!b.active.some(v=>v.id==="set_"+name && v.bonus===gearSets[name][count])) throw "set bonus";
        print("[WTD-SWEEP] SET",current,"OK");
      } else if(pos<names.length+tiers.length+4) {
        // 物品测试场预开四招。单独暂时降为零级验证四本技能书真正学习的效果。
        const id=["I001","I002","I003","I000"][pos++-names.length-tiers.length];
        current="lesson "+id;
        if(h.GetLevel()<60) h.AddExperience(heroXP[60]-h.GetCurrentXP(),ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
        const a=h.FindAbilityByName(abilityName(h.wtdId!,lessons[id]));
        if(!a || !exchange(h,[],[id],0 as PlayerID)) throw "lesson preparation";
        const it=h.GetItemInSlot(0) as Instance;
        a.SetLevel(0);
        if(a.GetLevel()!==0) throw "lesson reset";
        const audit:{result?:boolean;message?:string}={};
        b.audit=audit;
        cast.call(it);
        b.audit=undefined;
        if(!audit.result || a.GetLevel()!==1 || h.GetItemInSlot(0)===it) throw "lesson "+audit.message;
        print("[WTD-LESSON]",id,a.GetAbilityName(),a.GetLevel(),"OK");
      } else {
        if(live(enemy)) UTIL_Remove(enemy);
        if(live(friend)) UTIL_Remove(friend);
        clearScenarios(h);
        delete b.counters.tryOn;
        h.SetHealth(h.GetMaxHealth());h.SetMana(h.GetMaxMana());
        print("[WTD-SWEEP] END",names.length,held,casts,blocked,tiers.length,failed);
        return undefined;
      }
    } catch(err) {
      failed++;
      print("[WTD-SWEEP] FAIL",current,tostring(err));
      if(current==="init" || failed>100) return undefined;
    }
    return .035;
  },1);
}
