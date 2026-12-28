import {arrange} from "../command_panel";
import {Actor,Combat,Effect,live} from "../combat";
import {balance} from "../playerHero";
import {clearScenarios} from "./story";
import {actions,destinations} from "./actions";
import {runeGrowth} from "./growth";
import {labEnabled} from "./lab";
import {names} from "./names";
import {exchange,idOf,Instance,inventory,key} from "./state";
import {quickRune} from "./use";

export function itemTrialEnabled() {
  return labEnabled() && !!GlobalSys.CommandLineCheck("-wtd_item_trial");
}

/** 显式启动的本地单人验收。只在空物品栏运行，不占用玩家现有物品。 */
export function beginItemTrial() {
  const mode=GameRules.GetGameModeEntity();
  let pos=0,step=0,errors=0,base=0,gold=0,xp=0;
  let primary:CDOTA_BaseNPC|undefined,secondary:CDOTA_BaseNPC|undefined;
  function check(label:string,ok:boolean) {
    if(!ok) errors++;
    print("[WTD-ITEM-TEST]",label,ok?"OK":"FAIL");
  }
  // 经验书升级后基础力量含小数。引擎按单精度返回面板值，装备本身的加成仍精确核对。
  function matches(actual:number|undefined,expected:number) {
    return actual!==undefined && Math.abs(actual-expected)<.001;
  }
  mode.SetContextThink("wtd_item_trial",()=>{
    const h=PlayerResource.GetSelectedHeroEntity(0 as PlayerID) as Actor|undefined;
    if(!live(h)) return .5;
    const item=(n:number)=>h.GetItemInSlot(n);
    const id=(n:number)=>idOf(item(n));
    const give=(...list:string[])=>exchange(h,[],list,0 as PlayerID);
    const clear=()=>{
      const remove:number[]=[];
      for(let i=0;i<9;i++) if(id(i)) remove.push(i);
      return exchange(h,remove,[]);
    };
    const use=(i:number)=>{const a=item(i);if(a) h.CastAbilityNoTarget(a,0 as PlayerID);};
    const effect=(key:string)=>(h.FindAllModifiersByName("modifier_wtd_effect") as Effect[]).find(m=>m.key===key);
    if(pos<names.length) {
      for(let n=0;n<20 && pos<names.length;n++) {
        const [code]=names[pos++];
        const a=CreateItem(key(code),undefined,h);
        if(!a || idOf(a)!==code) check(code,false);
        if(a) UTIL_Remove(a);
      }
      if(pos===names.length) print("[WTD-ITEM-TEST] catalog",pos,errors);
      return .06;
    }
    if(step===0) {
      for(let i=0;i<9;i++) if(item(i)) {print("[WTD-ITEM-TEST] occupied");return undefined;}
      // 枪客一级裸装。先验证实际属性，再为后续治疗、回蓝和符石施法准备测试容量。
      check("initial stats",h.GetStrength()===1 && h.GetAgility()===1 && h.GetIntellect(false)===1 &&
        h.GetMaxHealth()===10 && h.GetMaxMana()===1 && matches(h.GetPhysicalArmorValue(false),.1) &&
        h.GetBaseDamageMin()===6 && h.GetBaseDamageMax()===8 && matches(h.GetAttackSpeed(false),1.001));
      h.ModifyStrength(60);h.ModifyIntellect(500);h.CalculateStatBonus(true);
      check("derived stats",h.GetMaxHealth()===610 && h.GetMaxMana()===501 && matches(h.GetHealthRegen(),12.45) &&
        matches(h.GetManaRegen(),10.03) && matches(h.GetBaseMagicalResistanceValue(),0));
      h.SetHealth(h.GetMaxHealth());h.SetMana(h.GetMaxMana());
      const pos=h.GetAbsOrigin();
      primary=CreateUnitByName("npc_wtd_golem",Vector(pos.x+400,pos.y,pos.z),true,undefined,undefined,DotaTeam.BADGUYS);
      primary.SetIdleAcquire(false);primary.SetAcquisitionRange(0);primary.SetBaseMoveSpeed(0);
      primary.SetBaseMaxHealth(50000);primary.SetMaxHealth(50000);primary.SetHealth(50000);
      base=h.GetStrength();
      check("give",give("I004","I004"));
    } else if(step===1) {
      check("duplicate",h.GetStrength()===base+1 && h.GetMaxHealth()===620 && id(1)==="I004");
      // 与引擎真实结算比对，用固定期望值防止面板和实际伤害一起算错。
      const target=primary!;
      const hit=(kind=DamageTypes.PHYSICAL,flags=DamageFlag.NONE)=>
        ApplyDamage({attacker:h,victim:target,damage:1000,damage_type:kind,damage_flags:flags});
      target.SetPhysicalArmorBaseValue(-20);
      check("negative armor",matches(hit(),1182.093));
      target.SetPhysicalArmorBaseValue(100);
      check("positive armor",matches(hit(),500) && matches(hit(DamageTypes.PHYSICAL,DamageFlag.IGNORES_PHYSICAL_ARMOR),1000));
      check("nonphysical",matches(hit(DamageTypes.MAGICAL),1000) && matches(hit(DamageTypes.PURE),1000));
      const c=new Combat(h,h.GetAbilityByIndex(0)!,target);
      c.pierce();c.pierce();
      check("pierce once",matches(target.GetPhysicalArmorValue(false),-99899) && matches(hit(),2000) && matches(hit(),500));
      UTIL_Remove(target);
      primary=undefined;
      exchange(h,[0],[]);
    } else if(step===2) {
      check("remove one",h.GetStrength()===base+1);
      if(item(1)) h.SwapItems(1,6);
    } else if(step===3) {
      check("backpack",id(6)==="I004" && h.GetStrength()===base);
      clear();give("I08D","I08L","I08N");
    } else if(step===4) use(0);
    else if(step===5) {
      check("craft",id(0)==="I04Z" && !item(1) && !item(2));
      clear();give("I00F");
    } else if(step===6) use(0);
    else if(step===7) {
      check("chest",!!id(0) && id(0)!=="I00F");
      clear();give("I09R");h.SetHealth(100);
    } else if(step===8) use(0);
    else if(step===9) {
      check("consume",!item(0) && h.GetHealth()===h.GetMaxHealth());
      clear();give("I08P","I005");
    } else if(step===10) use(0);
    else if(step===11) {
      check("missing material",id(0)==="I08P" && id(1)==="I005");
      clear();give("I004","I005","I006","I007","I008","I009","I00A","I00B","I00C");
      check("full",!give("I004") && id(8)==="I00C");
      clear();give("I0I0","I0I1");
    } else if(step===12) use(0);
    else if(step===13) {
      check("pet",inventory(h).pet===item(0) && live(inventory(h).familiar));use(1);
    } else if(step===14) {
      check("switch",inventory(h).pet===item(1) && h.GetStrength()===base+20);
      clear();give("I018");
    } else if(step===15) use(0);
    else if(step===16) {
      check("rune",!item(0) && inventory(h).bonuses.damage===30);
      delete inventory(h).timed.shrine;inventory(h).nextRune=undefined;
      clear();give("shrs");h.SetHealth(100);
    } else if(step===17) use(0);
    else if(step===18) {
      check("charges",item(0)?.GetCurrentCharges()===5 && h.GetHealth()>=150);
      clear();give("I00K","I00Q","I00R","I00S");
    } else if(step===19) {
      check("set",inventory(h).bonuses.evasion===15 && h.GetStrength()>=base+12);
      clear();give("I039");h.SetMana(20);
    } else if(step===20) use(0);
    else if(step===21) {
      check("active",h.GetMana()>200 && id(0)==="I039" && (item(0)?.GetCooldownTimeRemaining() ?? 0)>0);
      clear();give("pspd");
    } else if(step===22) use(0);
    else if(step===23) {
      check("after consumption",!item(0) && effect("pspd")?.values?.move===60);
      effect("pspd")?.Destroy();
      clear();give("I0DN");
    } else if(step===24) use(0);
    else if(step===25) {
      check("runestone",inventory(h).rune===item(0) && !!item(0) && !h.IsInvulnerable());
      use(0);
    } else if(step===26) {
      check("runestone active",h.IsInvulnerable() && !!item(0));
      clear();give("I0A2");
    } else if(step===27) {
      check("requirement",h.GetStrength()===base);
      inventory(h).counters.tryOn=1;
    } else if(step===28) {
      check("fit",h.GetStrength()===base+50);
      clear();exchange(h,[],["I0A2"]);
    } else if(step===29) {
      check("fit scope",h.GetStrength()===base && id(0)==="I0A2" && (item(0) as Instance).labOwner===undefined);
      delete inventory(h).counters.tryOn;
      clear();give("I0G5");h.SwapItems(0,3);
    } else if(step===30) {
      // 加速至 499 次，最后一次通过真实单位的死亡回调进阶。
      const a=item(3) as Instance;
      a.kills=499;a.souls=24;
      const victim=CreateUnitByName("npc_wtd_golem",h.GetAbsOrigin(),true,undefined,undefined,DotaTeam.BADGUYS);
      victim.Kill(a,h);
    } else if(step===31) {
      const a=item(3) as Instance|undefined;
      check("growth",id(3)==="I0G6" && a?.labOwner===0 && a.souls===25 && !a.kills);
      secondary=CreateUnitByName("npc_wtd_golem",h.GetAbsOrigin(),true,undefined,undefined,DotaTeam.BADGUYS);
      const soulTarget=secondary;
      soulTarget.SetBaseMaxHealth(1000000);soulTarget.SetMaxHealth(1000000);soulTarget.SetHealth(1000000);
      soulTarget.AddNewModifier(h,undefined,"modifier_kill",{duration:2});
      if(a) h.CastAbilityOnTarget(soulTarget,a,0 as PlayerID);
    } else if(step===32) {
      check("souls",(item(3) as Instance|undefined)?.souls===0);
      check("delayed soul damage",live(secondary) && secondary.GetHealth()<995000);
      if(live(secondary)) UTIL_Remove(secondary);
      clear();give("I0HS");
    } else if(step===33) {
      const enemy=CreateUnitByName("npc_wtd_golem",h.GetAbsOrigin(),true,undefined,undefined,DotaTeam.BADGUYS);
      h.SetHealth(h.GetMaxHealth());
      ApplyDamage({attacker:enemy,victim:h,damage_type:DamageTypes.PURE,damage:h.GetMaxHealth()+100});
      check("guard",live(h) && h.GetHealth()===h.GetMaxHealth() && inventory(h).counters.guard>GameRules.GetGameTime());
      if(live(enemy)) UTIL_Remove(enemy);
    } else if(step===34) {
      check("protected",h.IsInvulnerable() && !!effect("itemGuard"));
      clear();give("I0A5","I0A5","I0A5","I0A5","I0A5","I0A5");
    } else if(step===35) use(3);
    else if(step===36) {
      check("six pieces",id(0)==="I0BC" && !item(1) && !item(2) && !item(3) && !item(4) && !item(5));
      clear();give("wlsd");
    } else if(step===37) {
      const wand=item(0)!;
      wand.SetCurrentCharges(1);
      h.CastAbilityOnTarget(h,wand,0 as PlayerID);
    } else if(step===38) {
      check("last charge",!item(0) && !!effect("wlsd"));
    } else if(step===39) {
      check("timed spell",(effect("wlsd")?.GetRemainingTime() ?? 0)>17);
      effect("wlsd")?.Destroy();
      check("cleanup",h.GetStrength()===base && !live(inventory(h).familiar));
      clear();give("gold","texp");
    } else if(step===40) {gold=balance(h);use(0);}
    else if(step===41) {
      check("gold",!item(0) && balance(h)>=gold+250);
      xp=h.GetCurrentXP();use(1);
    } else if(step===42) {
      check("experience",!item(1) && h.GetCurrentXP()>=xp+150);
      clear();give("I0IL","gold");
    } else if(step===43) use(0);
    else if(step===44) {
      check("medal price",balance(h)===gold+250 && id(0)==="I0IL" && !(item(0) as Instance).ranks);
      use(1);
    } else if(step===45) use(0);
    else if(step===46) {
      check("medal rank",balance(h)===gold && inventory(h).bonuses.hpPct===1 && (item(0) as Instance).ranks===1);
      clear();give("I0GG");
    } else if(step===47) {
      const o=h.GetAbsOrigin();
      const spawn=(dy:number)=>{
        const unit=CreateUnitByName("npc_wtd_golem",Vector(o.x+180,o.y+dy,o.z),true,undefined,undefined,DotaTeam.BADGUYS);
        unit.SetIdleAcquire(false);unit.SetAcquisitionRange(0);unit.SetBaseMoveSpeed(0);
        unit.SetBaseMaxHealth(10000);unit.SetMaxHealth(10000);unit.SetHealth(10000);
        return unit;
      };
      primary=spawn(0);secondary=spawn(110);
      h.PerformAttack(primary,true,true,true,false,false,false,true);
    } else if(step===48) {
      check("attack",live(primary) && primary.GetHealth()<10000);
      check("attack splash",live(secondary) && secondary.GetHealth()<10000);
      if(live(primary)) UTIL_Remove(primary);
      if(live(secondary)) UTIL_Remove(secondary);
      clear();give("I0I0","I0AG");
    } else if(step===49) use(0);
    else if(step===50) {
      check("two companions",inventory(h).guards?.filter(q=>live(q.unit)).length===2);
      clear();give("I0F5","I0F6");h.SetMana(h.GetMaxMana());
    } else if(step===51) use(0);
    else if(step===52) {
      check("moon snapshot",matches(inventory(h).timed.moon?.bonus.str,h.GetBaseStrength()+150));
      h.SwapItems(0,1);
    } else if(step===53) use(0);
    else if(step===54) {
      check("moon lock",id(0)==="I0F6" && item(0)?.IsCooldownReady()===true &&
        matches(inventory(h).timed.moon?.bonus.str,h.GetBaseStrength()+150) && matches(h.GetStrength(),2*h.GetBaseStrength()+450));
      delete inventory(h).timed.moon;
      clear();give("I0EN");
    } else if(step===55 || step===56 || step===57) {
      const stone=item(0) as Instance;
      if(step===55) {
        const o=h.GetAbsOrigin();
        h.CastAbilityOnPosition(Vector(o.x+300,o.y,o.z),stone,0 as PlayerID);
      } else {
        const bonus=step===56?33:88;
        check(step===56?"rune I":"rune II",inventory(h).rune===stone && inventory(h).bonuses.str===bonus &&
          matches(h.GetStrength(),h.GetBaseStrength()+bonus));
        stone.kills=step===56?499:2499;
        const enemy=CreateUnitByName("npc_wtd_golem",h.GetAbsOrigin(),true,undefined,undefined,DotaTeam.BADGUYS);
        enemy.Kill(stone,h);
      }
    } else if(step===58) {
      check("rune III",inventory(h).bonuses.str===150 && matches(h.GetStrength(),h.GetBaseStrength()+150) &&
        inventory(h).bonuses.mana===1000 && !inventory(h).bonuses.xpPct);
      clear();give("I0D2","I0D2");
    } else if(step===59) use(0);
    else if(step===60) {
      const q=(h as Actor & {contracts?:Record<string,{targets:CDOTA_BaseNPC[]}>}).contracts?.I0D2;
      const target=q?.targets[0];
      check("contract accepted",!item(0) && live(target));
      if(live(target)) target.Kill(undefined,h);
    } else if(step===61) {
      check("contract kill",inventory(h).counters.doneI0D2===1);
      use(1);
    } else if(step===62) {
      check("contract no duplicate",id(1)==="I0D2" && inventory(h).counters.doneI0D2===1);
      clearScenarios(h);
      clear();
      check("backpack runes",exchange(h,[],["I0DN","I0FY"],0 as PlayerID,0,true));
    } else if(step===63) {
      const armor=item(6),blink=item(7),o=h.GetAbsOrigin();
      h.SetMana(h.GetMaxMana());
      const mana=h.GetMana();
      if(blink) quickRune(h,7,blink.entindex(),-1,o.x+300,o.y);
      check("inactive rune",!!blink && blink.IsCooldownReady() && h.GetMana()===mana);
      if(armor) {
        quickRune(h,6,armor.entindex(),-1);
        quickRune(h,6,armor.entindex(),-1);
      }
      check("backpack cast once",!!armor && item(6)===armor && !inventory(h).rune && !!effect("holyArmor")?.values?.invulnerable &&
        !armor.IsCooldownReady() && h.GetMana()===mana-actions.I0DN.mana!);
      h.SwapItems(6,7);
    } else {
      // 同帧能读到修饰器和法力变化，等引擎刷新单位状态后再验证无敌。
      check("backpack invulnerability",h.IsInvulnerable());
      const blink=item(6) as Instance|undefined,o=h.GetAbsOrigin(),mana=h.GetMana();
      if(blink) quickRune(h,6,blink.entindex(),-1,o.x+20,o.y);
      check("short blink refund",!!blink && inventory(h).active.some(a=>a.item===blink) &&
        blink.IsCooldownReady() && h.GetMana()===mana);
      if(blink) {
        blink.kills=runeGrowth.I0FY[1];
        quickRune(h,6,blink.entindex(),-1,o.x+300,o.y);
      }
      check("stage III no blink",!!blink && blink.IsCooldownReady() && h.GetMana()===mana && !inventory(h).rune);
      clear();
      if(GetMapName()==="wtd_east") for(const code in destinations) {
        const [x,y]=destinations[code];
        const point=GetGroundPosition(Vector(x,y,0),h);
        check("destination "+code,GridNav.IsTraversable(point) && !GridNav.IsBlocked(point));
      }
      const q=h.GetAbilityByIndex(0),r=h.GetAbilityByIndex(5);
      if(q) q.StartCooldown(6);
      check("swap",!!q && !!r && arrange(h,0,3) && h.GetAbilityByIndex(0)===r && h.GetAbilityByIndex(5)===q);
      check("preserve",!!q && q.GetCooldownTimeRemaining()>5 && q.GetLevel()===1);
      check("reset",arrange(h,0,0,true) && h.GetAbilityByIndex(0)===q && h.GetAbilityByIndex(5)===r);
      if(q) q.EndCooldown();
      h.SetHealth(h.GetMaxHealth());
      print("[WTD-ITEM-TEST] END",pos,errors);
      return undefined;
    }
    step++;
    return .8;
  },1);
}
