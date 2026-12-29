import {abilityName,Actor,Combat,live,retainedState} from "./combat";
import {prepare,refreshGrowth} from "./book";
import {award,balance,playerOf,spend} from "./playerHero";
import {extraSkills} from "./extraSkills";
import {heroStats} from "./heroStats";
import {heroXP} from "./experience";
import {exchange,idOf,Instance,inventory,Inventory,labels,locate,notify,stored} from "./items/state";
import {transferContracts} from "./items/story";
import {storyDifficulty} from "./east/monsters";
import {eastUnit} from "./east/cast";
import {applyUnitAppearance} from "./skin";
import {syncModelFx} from "./modelFx";

const levels=[100,103,106,109,111,111],seeds=[30,50,100,150,200,300];
// J 44610 使用原掉落表下标 88–106。每个玩家只抽取一次，重试保留结果。
const relics="I03N I03P I03O I03M I03T I03U I03R I03V I03S I043 I044 I045 I042 I041 I03Z I03W I03Y I03X I040".split(" ");
type Candidate=Actor & {wtdBag?:Inventory;wtdPlayer?:PlayerID;trial?:Challenge;relic?:string;heart?:number};
type Challenge={kind:"心魔"|"木桩"|"幻象";units:CDOTA_BaseNPC[];life:number;start:number;origin:Vector;hits:number};
function state(h:Actor) {return h.wtdPerm ?? (h.wtdPerm={});}
export function progress(h:Candidate) {
  const n=inventory(h).counters,r=state(h).rebirth ?? 0;
  const job=state(h).job===1;
  const next=r>=6?"已完成六转":levels[r]+" 级 · 证明 ×1 · 5000 金 · 50 木 · "+seeds[r]+" 种子";
  const test=h.trial;
  const task=test?test.kind+"试炼进行中":h.heart===1?"腾出一格后再次使用挑战心魔领取证明":job?"已转职":n.task===3?"再次使用转职令领取专属":n.task===2?"使用转职令，20 秒内击败 8 个幻象":n.task===1?"使用转职令，在木桩 600 范围内坚持 10 秒":h.relic?"提交 "+labels[h.relic]+" "+h.relic+"，再用转职令":"三转 111 级，携带心魔证明使用转职令";
  return {rebirth:r,job:job?1:0,next,task,difficulty:storyDifficulty()};
}
function slotOf(h:Actor,id:string) {
  for(let i=0;i<6;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined;
    if(it && idOf(it)===id && (id!=="I08B" || it.bound===playerOf(h))) return i;
  }
  return -1;
}
function effect(h:Actor) {
  return new Combat(h,h.GetAbilityByIndex(0)!);
}
export function setTier(h:Actor,r:number,job:boolean) {
  const s=state(h),prev=s.rebirth ?? 0;
  s.rebirth=r;
  inventory(h).counters.rebirth=r;
  const delta=100*(r-prev);
  if(delta!==0) {h.ModifyStrength(delta);h.ModifyAgility(delta);h.ModifyIntellect(delta);}
  if(job) {s.job=1;delete inventory(h).counters.task;}
  refreshGrowth(h);
  effect(h).fx(h.GetAbsOrigin(),420,job?"storm":"light");
}

// 独立创建一级英雄以真正重置英雄经验。先核实控制器与每件物品，再交接，失败时退回原槽。
// 沿用原英雄的永久资源、永久属性增量、同一物品实例和技能键位，结束旧生命的延时战斗。
function changeBody(h:Candidate,remove:number[],asura:boolean):Candidate|undefined {
  const pid=playerOf(h),owner=PlayerResource.GetPlayer(pid);
  if(!owner || owner.GetAssignedHero()!==h || PlayerResource.GetSelectedHeroEntity(pid)!==h || !h.wtdId) return;
  const target=asura?"U006":h.wtdId;
  const pos=h.GetAbsOrigin(),bag=inventory(h);
  const next=CreateUnitByName(asura?"npc_dota_hero_chaos_knight":h.GetUnitName(),pos,false,undefined,undefined,h.GetTeamNumber()) as Candidate;
  if(!live(next) || next.GetPlayerOwnerID()>=0) return;
  if(!next.IsRealHero() || next.GetLevel()!==1 || !next.FindAbilityByName(abilityName(target,0))) {UTIL_Remove(next);return;}
  const items:[number,Instance][]=[];
  for(let i=0;i<9;i++) {
    const it=h.GetItemInSlot(i) as Instance|undefined;
    if(it && !remove.includes(i)) items.push([i,it]);
  }
  const restore=(to:Candidate)=>{
    for(const [slot,it] of items) {
      if(locate(to,it,9)<0) to.AddItem(it);
      const now=locate(to,it,9);
      if(now<0) return false;
      if(now!==slot) to.SwapItems(now,slot);
    }
    return true;
  };
  const rollback=()=>{
    owner.SetAssignedHeroEntity(h);
    for(const [,it] of items) if(locate(next,it,9)>=0) next.TakeItem(it);
    restore(h);
    UTIL_Remove(next);
  };
  next.SetOwner(owner);next.SetControllableByPlayer(pid,true);
  next.wtdSpawn=h.wtdSpawn ?? pos;
  next.SetRespawnPosition(next.wtdSpawn);next.SetForwardVector(h.GetForwardVector());
  for(const [,it] of items) h.TakeItem(it);
  if(!restore(next)) {rollback();return;}
  owner.SetAssignedHeroEntity(next);
  if(owner.GetAssignedHero()!==next || PlayerResource.GetSelectedHeroEntity(pid)!==next || !exchange(h,remove,[])) {
    rollback();return;
  }
  next.wtdPlayer=pid;
  for(const [,it] of items) if(it.GetPurchaser()===h) it.SetPurchaser(next);
  // 大背包中的原实例随 bag 交接，不经过主栏，避免临时触发装备或合成。
  if(bag.storage) for(let slot=9;slot<45;slot++) {
    const it=bag.storage[slot];
    if(it && !it.IsNull() && it.GetPurchaser()===h) it.SetPurchaser(next);
  }
  for(const q of bag.guards ?? []) if(live(q.unit)) UTIL_Remove(q.unit);
  bag.guards=[];bag.familiar=undefined;bag.active=[];bag.bonuses={};bag.counters.pulse=-1;
  next.wtdBag=bag;
  transferContracts(h,next);
  next.wtdPerm=asura?{}:state(h);next.relic=h.relic;next.heart=h.heart;
  const level=h.GetLevel()-1,initial=heroStats[h.wtdId];
  // 剔除升级本身的增长，保留果实、击杀等永久收益。
  const inherited=(base:number,gain:number,start:number)=>Math.round(base-level*gain-start);
  next.ModifyStrength(inherited(h.GetBaseStrength(),h.GetStrengthGain(),initial.str));
  next.ModifyAgility(inherited(h.GetBaseAgility(),h.GetAgilityGain(),initial.agi));
  next.ModifyIntellect(inherited(h.GetBaseIntellect(),h.GetIntellectGain(),initial.int));
  if(asura) next.AddExperience(h.GetCurrentXP(),ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
  prepare(next,target,h.wtdLessons!==undefined);
  if(!asura) next.wtdState=retainedState(h);
  if(bag.counters.championArmor===1) next.AddNewModifier(next,undefined,"modifier_wtd_champion",{});
  if(!asura) {
    for(const i of [0,1,2,5]) {
      const a=h.GetAbilityByIndex(i),b=next.GetAbilityByIndex(i);
      if(!a || !b) continue;
      const name=a.GetAbilityName(),dest=next.FindAbilityByName(name);
      if(!dest) continue;
      if(dest!==b) next.SwapAbilities(name,b.GetAbilityName(),true,true);
      if(a.GetCooldownTimeRemaining()>0) dest.StartCooldown(a.GetCooldownTimeRemaining());
      if(a.GetAutoCastState()!==dest.GetAutoCastState()) dest.ToggleAutoCast();
    }
    const s=state(next);
    setTier(next,(s.rebirth ?? 0)+1,s.job===1);
  }
  next.AddNewModifier(next,undefined,"modifier_wtd_inventory",{});
  next.SetHealth(next.GetMaxHealth());next.SetMana(next.GetMaxMana());
  CustomNetTables.SetTableValue("wtd_selection",String(pid),{id:target,deadline:0});
  PlayerResource.SetCameraTarget(pid,next);
  next.SetContextThink("wtd_arrive",()=>{PlayerResource.SetCameraTarget(pid,undefined);return undefined;},.2);
  h.wtdLife=(h.wtdLife ?? 0)+1;
  h.RemoveModifierByName("modifier_wtd_runtime");
  h.RemoveModifierByName("modifier_wtd_inventory");
  syncModelFx(h,true);
  h.AddNoDraw();
  h.SetContextThink("wtd_retire",()=>{UTIL_Remove(h);return undefined;},.03);
  return next;
}

function clear(h:Candidate,q:Challenge) {
  if(h.trial===q) h.trial=undefined;
  for(const unit of q.units) if(live(unit)) UTIL_Remove(unit);
}
function proof(h:Candidate) {
  if(!exchange(h,[],["I08B"])) {
    h.heart=1;
    return false;
  }
  h.heart=0;
  notify(h,"击败心魔 · 收到本人绑定的心魔证明");return true;
}
function promote(h:Candidate,index:number) {
  if(index<0 || idOf(h.GetItemInSlot(index))!=="I0BK" || !exchange(h,[index],[])) {
    inventory(h).counters.task=3;
    notify(h,"试炼已完成，将转职令放在主栏后再次使用即可领取",false);return;
  }
  setTier(h,state(h).rebirth ?? 0,true);
  const role=extraSkills[h.wtdId!].find(x=>x.kind==="转职")!;
  notify(h,"转职成功 · "+role.name+"，专属被动已生效");
}

function start(h:Candidate,kind:Challenge["kind"]) {
  const c=effect(h),n=inventory(h).counters,pid=playerOf(h);
  const q:Challenge={kind,life:h.wtdLife ?? 0,units:[],start:c.now,origin:c.o,hits:0};
  const stake=kind==="木桩",heart=kind==="心魔",count=kind==="幻象"?8:1;
  const scale=heart?Math.max(3,5-Math.min(2,c.rebirth)):1;
  for(let i=0;i<count;i++) {
    const theta=i*2*Math.PI/count;
    const p=GetGroundPosition(Vector(c.o.x+250*Math.cos(theta),c.o.y+250*Math.sin(theta),c.o.z),h);
    const u=CreateUnitByName(stake?"npc_wtd_ward":"npc_wtd_golem",p,true,undefined,undefined,DotaTeam.BADGUYS);
    if(!live(u)) {clear(h,q);return false;}
    q.units.push(u);
    if(stake) {
      // 原图木桩 h011 与李儒 n001 同为 Acolyte，物编比例分别为 1 和 1.2。
      applyUnitAppearance(u,eastUnit("li"),1/1.2);
      u.SetIdleAcquire(false);u.SetAcquisitionRange(0);
      c.buff(u,12,{invulnerable:true,disarm:true},"training");
    } else {
      u.SetModel(h.GetModelName());u.SetModelScale(h.GetModelScale()*(heart?1.14:.84));
      syncModelFx(u);
      u.SetRenderColor(heart?218:125,heart?75:177,heart?95:255);
      const hp=Math.ceil(heart?6383+20*h.GetBaseStrength()*scale:h.GetMaxHealth()*.2);
      u.SetBaseMaxHealth(hp);u.SetMaxHealth(hp);u.SetHealth(hp);
      if(heart) u.SetBaseMagicalResistanceValue(40);
      const ad=Math.floor(heart?h.GetBaseAgility()*scale:c.ad*.08);
      u.SetBaseDamageMin(ad);u.SetBaseDamageMax(ad);u.MoveToTargetToAttack(h);
    }
    c.fx(u.GetAbsOrigin(),130,heart?"blood":"dark");
  }
  h.trial=q;
  notify(h,heart?"心魔已出现，击败它获取证明":stake?"留在木桩 600 范围内坚持 10 秒":"在 20 秒内消灭 8 个幻象");
  GameRules.GetGameModeEntity().SetContextThink(DoUniqueString("wtd_task"),()=>{
    if(GameRules.IsGamePaused()) return .1;
    if(!live(h) || h.trial!==q || PlayerResource.GetSelectedHeroEntity(pid)!==h ||
        PlayerResource.GetConnectionState(pid)===ConnectionState.DISCONNECTED || (h.wtdLife ?? 0)!==q.life) {
      if(IsValidEntity(h)) {clear(h,q);notify(h,"挑战中断，进度已保留",false);}
      else for(const u of q.units) if(live(u)) UTIL_Remove(u);
      return undefined;
    }
    const passed=GameRules.GetGameTime()-q.start,u=q.units[0];
    if(stake) {
      if(!live(u) || h.GetRangeToUnit(u)>=600) {clear(h,q);notify(h,"离开木桩，试炼失败，可重试",false);return undefined;}
      if(q.hits===20) {clear(h,q);n.task=2;notify(h,"通过木桩训练，点击转职令挑战八个幻象");return undefined;}
      const physical=q.hits++%2===1;
      c.fx(h.GetAbsOrigin(),120,physical?"earth":"storm");
      ApplyDamage({attacker:u,victim:h,damage:h.GetMaxHealth()*(physical?.33:.16),damage_type:physical?DamageTypes.PHYSICAL:DamageTypes.MAGICAL});
      return .5;
    }
    if(q.units.every(t=>!live(t))) {
      clear(h,q);
      if(heart) {if(!proof(h)) notify(h,"证明已保留，请腾出一格后再次使用挑战心魔",false);}
      else promote(h,slotOf(h,"I0BK"));
      return undefined;
    }
    if(passed>=(heart?180:20)) {clear(h,q);notify(h,"挑战超时，可重新尝试",false);return undefined;}
    return .1;
  },stake?.05:.1);
  return true;
}
export function challengeHeart(h:Candidate):string|undefined {
  if(h.trial || inventory(h).counters.sparring===1) return "请先完成当前挑战或切磋";
  if(h.heart===1) return proof(h)?undefined:"请先腾出一格，证明已保留";
  if(h.GetLevel()<100) return "心魔挑战需要 100 级";
  if(!start(h,"心魔")) return "无法生成心魔";
}

export function ascend(h:Candidate,index:number,id:string):string|undefined {
  const s=state(h),r=s.rebirth ?? 0,n=inventory(h).counters;
  const time=GameRules.GetGameTime();
  if(h.HasModifier("modifier_wtd_recast") || h.IsChanneling() ||
    ["lightEnd","absolute","returnAt","chantUntil"].some(k=>(h.wtdState?.[k] ?? 0)>time)) return "请先结束当前施法或二段窗口";
  if(h.trial || n.sparring===1) return "请先完成当前试炼或切磋";
  if(id==="I09L") {
    if(r>0 || h.wtdId==="U006") return "仅限转生前继承一次";
    if(h.GetBaseStrength()<100 || h.GetBaseIntellect()<50) return "继承需基础力量 100、基础智力 50";
    const next=changeBody(h,[index],true);
    if(!next) return "交接失败，保留原英雄";
    notify(next,"已继承修罗，经验与永久属性保留");return;
  }
  const pi=slotOf(h,"I08B");
  const proofOK=pi>=0;
  if(id==="I08C") {
    if(r>=6) return "已达六转";
    if(h.GetLevel()<levels[r]) return "需要 "+levels[r]+" 级";
    if(!proofOK) return stored(h,"I08B")?"请将大背包中的本人心魔证明移到主栏":"主栏需要属于自己的心魔证明";
    if((n.seed ?? 0)<seeds[r] || (n.wood ?? 0)<50 || balance(h)<5000) return "需要 5000 金、50 木和 "+seeds[r]+" 种子";
    const next=changeBody(h,[pi,index],false);
    if(!next) return "转生失败，未扣资源";
    spend(next,5000,ModifyGoldReason.ABILITY_COST);
    n.wood-=50;n.seed-=seeds[r];
    notify(next,"第 "+(r+1)+" 转 · 回到 1 级，基础全属性 +100");return;
  }
  if(s.job===1) return "已经完成转职";
  if(r<3 || h.GetLevel()<111) return "需要至少三转且等级达到 111";
  if(n.task===3) {promote(h,index);return;}
  if(n.task===1 || n.task===2) return start(h,n.task===1?"木桩":"幻象")?undefined:"无法创建试炼";
  if(!h.relic) {
    if(!proofOK) return stored(h,"I08B")?"请将大背包中的本人心魔证明移到主栏":"请再次挑战心魔，携带本人证明寻找华佗";
    h.relic=relics[RandomInt(0,relics.length-1)];
  }
  const slot=slotOf(h,h.relic);
  if(slot<0) {notify(h,"华佗需要 "+labels[h.relic]+"（"+h.relic+"），放入主栏后再点转职令");return;}
  if(!exchange(h,[slot],[])) return "物品已变动";
  n.task=1;
  notify(h,"已归还 "+labels[h.relic]+"，再次使用转职令进行木桩训练");
}

// 作弊房间的发放请求已验证连接。本地命令行验证也会直接使用这些测试包。
export function trainingKit(h:Candidate,action:string) {
  if((!GameRules.IsCheatMode() && (!IsInToolsMode() || IsDedicatedServer())) || h.trial) return "当前无法发放";
  const n=inventory(h).counters;
  if(action==="maxjob" && (state(h).rebirth ?? 0)===6 && state(h).job===1) return "已经六转并完成转职";
  const give=action==="rebirth"?["I08B","I08C"]:action==="challenge"?["I08A"]:action==="career"?
    (h.relic && !n.task?[h.relic]:["I08B","I0BK"]):[];
  if(give.length>0 && !exchange(h,[],give,playerOf(h))) return "需要 "+give.length+" 个空格";
  if(action==="maxjob") {
    setTier(h,6,true);
    h.SetHealth(h.GetMaxHealth());h.SetMana(h.GetMaxMana());
    return;
  }
  if(action==="career" || action==="rebirth" || action==="challenge") {
    if(h.GetLevel()<111) h.AddExperience(heroXP[111]-h.GetCurrentXP(),ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
    if(action==="career" && (state(h).rebirth ?? 0)<3) setTier(h,3,false);
    if(action==="rebirth") {
      award(h,5000,ModifyGoldReason.UNSPECIFIED);n.wood=(n.wood ?? 0)+50;n.seed=(n.seed ?? 0)+300;
    }
  }
}
