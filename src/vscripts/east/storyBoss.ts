import {live} from "../combat";
import {eastFlight} from "../spellFx";
import {groundLayer,handLayers,waveImpact} from "./spellLayers";
import {enemyImpact,enemySpell} from "../audio";
import type {Effect} from "../combat";
import {city} from "./city";
import {bearStats,storyHaste,storyMoveFactor} from "./monsters";
import {warStats} from "../warStats";
import type {Boss,Unit} from "./storyMagic";
import {arc,burst,channel,direction,distance,effect,finish,hit,hostile,later,lift,pay,ready,
  sequence,slide,stats,stun,targets,valid} from "./storyMagic";

// 主动技以物编的施法距离、魔耗和冷却为准。攻击事件中的随机指令只在出手时掷骰。
// J26747–26878、27614–27844、28960–29002、29279–29584、31029–31069、46559–46649。
const enabled=["H00D","H00E","E000","N00J","U001","N00R","O005","E002","N009","H00K",
  "H00L","H00M","U003","H00V","U008","h00J","e001","o006","nskf","ncim","u002","nnsw","efon","e00P"];
const ranges:Record<string,number>={H00D:700,E000:800,U001:500,O005:750,H00K:175,H00L:800,U008:800,nnsw:500};
const preplaced:Record<string,number>={N00R:15,U001:20,O005:15};
const registered=new Map<Unit,Boss>();

export function installStoryBoss() {
  for(const id of ["boss","lift","hex","aura"]) {
    LinkLuaModifier("modifier_wtd_story_"+id,"east/storyModifiers",LuaModifierMotionType.NONE);
  }
}
export function storyBossSpawn(raw:string,u:Unit,defense=false) {
  if(!enabled.includes(raw) || !live(u) || u.wtdStoryBoss!==undefined) return;
  // J4973、5148、5306 预放的三位将领在开局已开始回蓝。按剧情才创建的单位补足等待时间。
  if(!defense && preplaced[raw]!==undefined) {
    const elapsed=Math.max(0,GameRules.GetDOTATime(false,false));
    u.SetMana(Math.min(u.GetMaxMana(),preplaced[raw]+elapsed*u.GetManaRegen()));
    delete preplaced[raw];
  }
  const state:Boss={raw,u,defense,busy:0,ready:{},bears:[],markers:[]};
  registered.set(u,state);
  u.wtdStoryBoss=state;
  const m=u.AddNewModifier(u,undefined,"modifier_wtd_story_boss",{});
  if(m!==undefined) m.SetStackCount(raw==="H00E"?30:raw==="N009"?25:0);
  if(raw==="U003") equipStaff(state);
}
export function storyBossRemove(raw:string,u:Unit) {
  const s=registered.get(u);
  if(!s || s.raw!==raw) return;
  registered.delete(u);
  finish(s);
  if(IsValidEntity(u) && !u.IsNull()) {
    u.wtdStoryBoss=undefined;
    u.RemoveModifierByName("modifier_wtd_story_boss");
    if(live(u) && (raw==="H00D" || raw==="O005" || raw==="E002")) {
      for(const m of u.FindAllModifiersByName("modifier_wtd_effect") as Effect[]) {
        if(m.GetCaster()===u && (m.key==="storyLeap" || m.key==="A023" || m.key==="storyRage")) m.Destroy();
      }
    }
    if(raw==="O005") u.SetRenderColor(255,255,255);
  }
  for(const bear of s.bears) {
    if(live(bear) && bear.GetTeamNumber()===DotaTeam.BADGUYS) UTIL_Remove(bear);
  }
  s.bears=[];
}
export function storyBossBusy(u:Unit) {
  return live(u) && (u.wtdStoryBoss?.busy ?? 0)>GameRules.GetGameTime();
}

// 张梁冲锋、吕布横扫八方。后者以实际着陆点计算范围，落点外的玩家可躲过。
function leap(s:Boss,t:Unit) {
  const lu=s.raw==="O005",duration=lu?.5:.4;
  if(!pay(s,lu?"A02D":"A022",lu?10:5,lu?13:11)) return;
  const end=t.GetAbsOrigin();
  s.busy=GameRules.GetGameTime()+duration;
  stun(s,t,lu?.1:2);
  effect(s,s.u,duration,{disarm:true,root:true},"storyLeap");
  if(!lu) later(s,.3,()=>hit(s,t,stats(s).str*.5));
  slide(s,s.u,end,duration,lu?150:0,()=>{
    const p=s.u.GetAbsOrigin();
    burst(s,p,lu?250:125,"quake");
    if(!lu) return;
    groundLayer(s.u,p,250,"stomp");
    const power=stats(s).str*(s.u.GetLevel()===150?.5:2);
    for(const victim of targets(s,p,250)) {
      stun(s,victim,2.5);
      lift(s,victim,250,1);
      hit(s,victim,power);
    }
  });
}

// J30786、31193、31219–31223：进入荆州开启守城后才禁止中立单位施放 A02C。
// 虎牢关期间以及第五章由玩家 9 派出的第六波援军均可使用。
function skeleton(s:Boss,t:Unit) {
  const u=s.u;
  if((s.defense || city.stage==="waiting") && distance(u,t)<=450 && t.GetMana()>0 && pay(s,"A02C",50,8,t)) {
    const p=t.GetAbsOrigin(),push=direction(u,p).__mul(1000),burn=u.GetMaxMana()*.5;
    t.SetMana(Math.max(0,t.GetMana()-burn));
    arc(s,t,true);
    const victims=targets(s,p,275);
    for(const v of victims) slide(s,v,v.GetAbsOrigin().__add(push),.5,0);
    later(s,.2,()=>{for(const v of victims) hit(s,v,burn*5);});
  } else if(pay(s,"A02B",0,16,t)) {
    const power=u.GetMaxMana()/8;
    slide(s,t,u.GetAbsOrigin(),1,350);
    channel(s,8,.2,i=>{
      if(!hostile(s,t) || distance(u,t)>600) return false;
      if(i%4===1) arc(s,t);
      hit(s,t,power);
      if(valid(s)) u.Heal(power,undefined);
    });
  }
}
function hammer(s:Boss,t:Unit) {
  const shield=s.raw==="H00K";
  if(!pay(s,shield?"A03U":"A03W",shield?10:15,shield?16:14)) return;
  const dt=distance(s.u,t)/(shield?1000:600);
  if(!eastFlight(s.u,t.GetAbsOrigin(),dt,t)) arc(s,t);
  later(s,Math.max(.03,dt),()=>{
    if(!hostile(s,t)) return;
    enemyImpact(s.u,shield?"A03U":"A03W",t);
    stun(s,t,shield?3.5:2);
    burst(s,t.GetAbsOrigin(),110,shield?"ice":"thunder");
    hit(s,t,shield?100:stats(s).str*(s.raw==="H00L"?1.2:2));
  });
}

export function storyBossTick(raw:string,u:Unit,now:number) {
  const s=u.wtdStoryBoss;
  if(!s || s.raw!==raw) return;
  if(raw==="N00R") {
    s.bears=s.bears.filter(b=>live(b) && b.GetTeamNumber()===DotaTeam.BADGUYS);
    for(const b of s.bears) if(distance(b,u)>1100) b.MoveToPosition(u.GetAbsOrigin());
  }
  const range=ranges[raw];
  if(range===undefined || s.busy>now || !ready(s)) return;
  const target=u.GetAttackTarget() ?? u.GetAggroTarget();
  const t=hostile(s,target) && distance(u,target)<=range && !target.IsInvisible()?target:
    targets(s,u.GetAbsOrigin(),range,UnitTargetTeam.ENEMY,UnitTargetFlags.NO_INVIS+UnitTargetFlags.FOW_VISIBLE)[0];
  if(!hostile(s,t)) return;
  if(raw==="H00D" || raw==="O005") leap(s,t);
  else if(raw==="U001") skeleton(s,t);
  else if(raw==="E000") {
    if(pay(s,"A021",10,15,t)) {
      arc(s,t,true);
      later(s,.15,()=>hit(s,t,u.GetMaxMana()*3));
    } else if(t.GetLevel()<=100 && pay(s,"A025",5,13,t)) {
      t.AddNewModifier(u,undefined,"modifier_wtd_story_hex",{duration:3});
      burst(s,t.GetAbsOrigin(),100,"dark");
    }
  } else if(raw==="nnsw") {
    if(pay(s,"A04Y",50,12,t)) {
      effect(s,t,t.IsHero()?3:4,{root:true},"A04Y");
      burst(s,t.GetAbsOrigin(),120,"ice");
    }
  } else hammer(s,t);
}

/** 战熊不占营地出生位。只有由华雄召唤的真实敌对战熊能消费一次击杀记录。 */
export function takeBearKill(u:Unit) {
  if(!IsValidEntity(u) || u.IsNull() || u.IsAlive() || u.GetTeamNumber()!==DotaTeam.BADGUYS || u.IsIllusion()) return false;
  if(u.wtdStoryBoss?.raw!=="ngz4" || u.wtdStoryBoss.u!==u) return false;
  u.wtdStoryBoss=undefined;
  return true;
}

function bears(s:Boss,t:Unit) {
  if(!pay(s,"A0HL",50,20)) return;
  const a=bearStats(stats(s).str);
  const p=s.u.GetAbsOrigin();
  burst(s,p,200,"quake");
  for(let i=0;i<5;i++) {
    const angle=2*Math.PI*i/5;
    const q=GetGroundPosition(p.__add(Vector(Math.cos(angle)*160,Math.sin(angle)*160,0)),s.u);
    const place=GridNav.IsTraversable(q) && !GridNav.IsBlocked(q) && GridNav.CanFindPath(p,q)?q:p;
    const b:Unit & {wtdSummon?:boolean}=CreateUnitByName("npc_wtd_bear",place,true,s.u,s.u,DotaTeam.BADGUYS);
    if(!live(b)) continue;
    b.wtdSummon=true;
    b.SetBaseMaxHealth(a.hp);
    b.SetMaxHealth(a.hp);
    b.SetHealth(a.hp);
    b.SetBaseDamageMin(a.min);
    b.SetBaseDamageMax(a.max);
    b.SetPhysicalArmorBaseValue(a.armor);
    b.SetBaseAttackTime(a.interval);
    b.SetBaseMoveSpeed(a.speed);
    b.wtdStoryBoss={raw:"ngz4",u:b,defense:false,busy:0,ready:{},bears:[],markers:[]};
    b.AddNewModifier(b,undefined,"modifier_wtd_story_boss",{});
    b.AddNewModifier(s.u,undefined,"modifier_kill",{duration:30});
    b.MoveToTargetToAttack(t);
    s.bears.push(b);
  }
}

// R005 和 A10G 已合入基础移速、攻击间隔，狂暴只加物编上的额外倍率。
function rage(s:Boss) {
  const lu=s.raw==="O005";
  if(!pay(s,lu?"A02F":"A03P",lu?15:10,lu?50:20)) return;
  const speed=100/(storyHaste()+stats(s).agi/warStats.agilityPerDoubleSpeed);
  const buff=effect(s,s.u,lu?6:8,{speed,move:lu?0:20/storyMoveFactor(),incoming:lu?-100:30},"storyRage");
  if(lu || !handLayers(s.u,buff,"flame")) burst(s,s.u.GetAbsOrigin(),170,"fire");
  if(lu) {
    s.u.SetRenderColor(25,25,25);
    s.u.SetContextThink(DoUniqueString("wtd_berserk"),()=>{
      if(live(s.u) && s.u.wtdStoryBoss===s) s.u.SetRenderColor(255,255,255);
      return undefined;
    },6);
  }
}

// J29575 的条件是秦琪造成的 0~0.2 小额伤害，未限定技能。穿刺和凤凰之火都是 0.1 标记。
// J46839–46843 持杖攻击带 B00Y 的目标时另结算 10% 最大法力。
function qinHit(s:Boss,t:Unit) {
  const mana=s.u.GetMaxMana();
  const mark=s.staffMarks?.get(t);
  const marked=mark?.arrived && mark.expires>GameRules.GetGameTime();
  hit(s,t,mana);
  if(marked) hit(s,t,mana*.1);
}

// J30204 秦琪出场即持有传说之杖。I0A7 → A0KX 包含 A0A7、A06M、A05P、A0KZ。
// 先按难度人数放大基础三围，再加物品的 100 智力、150 法力和 50% 回魔。
function equipStaff(s:Boss) {
  const u=s.u,a=stats(s),mana=u.GetMana();
  const armed={...a,int:a.int+100,min:a.min+100,max:a.max+100,mana:a.mana+250,regenMana:(a.regenMana+2)*1.5};
  u.wtdMonsterStats=armed;
  u.SetBaseDamageMin(armed.min);
  u.SetBaseDamageMax(armed.max);
  u.SetMaxMana(armed.mana);
  u.SetMana(mana);
  u.SetBaseManaRegen(armed.regenMana);
  const marks=new Map<Unit,{expires:number;arrived:boolean}>();
  s.staffMarks=marks;
  u.SetContextThink(DoUniqueString("wtd_qin_staff"),()=>{
    if(!live(u) || u.wtdStoryBoss!==s || u.GetTeamNumber()!==DotaTeam.BADGUYS) return undefined;
    const now=GameRules.GetGameTime();
    for(const [v,mark] of marks) if(!live(v) || mark.expires<=now) marks.delete(v);
    if(!valid(s) || u.PassivesDisabled() || u.IsMuted()) return .2;
    const pool=targets(s,u.GetAbsOrigin(),600,UnitTargetTeam.ENEMY,UnitTargetFlags.NO_INVIS+UnitTargetFlags.FOW_VISIBLE);
    const t=pool.find(v=>!marks.has(v));
    if(t!==undefined) {
      // 凤凰之火每 0.2 秒选择一个目标，弹道飞行期间占位，命中后 1 秒内不再选中。
      const dt=Math.max(.03,distance(u,t)/1500);
      s.ready.A0KZ=now+.2;
      enemySpell(u,"A0KZ",t);
      marks.set(t,{expires:now+dt+1,arrived:false});
      arc(s,t);
      later(s,dt,()=>{
        if(!hostile(s,t)) {marks.delete(t);return;}
        enemyImpact(u,"A0KZ",t);
        marks.set(t,{expires:GameRules.GetGameTime()+1,arrived:true});
        qinHit(s,t);
      });
    }
    return .2;
  },.2);
}

// 王植剑气在 800 距离内逐段扩至 225，秦琪穿刺宽 200，行进 600。
function wave(s:Boss,t:Unit,impale:boolean) {
  const start=s.u.GetAbsOrigin(),dir=direction(s.u,t.GetAbsOrigin());
  const length=impale?600:800,agility=stats(s).agi;
  const struck=new Set<Unit>();
  sequence(s,.05,8,i=>{
    const p=start.__add(dir.__mul(length*i/8)),radius=impale?200:150+75*i/8;
    if(i%2===1) burst(s,p,radius,impale?"quake":"dark");
    for(const victim of targets(s,p,radius)) {
      if(struck.has(victim)) continue;
      struck.add(victim);
      if(hostile(s,victim)) waveImpact(s.u,victim,impale);
      if(impale) {
        lift(s,victim,180,.65);
        stun(s,victim,2);
        later(s,.65,()=>qinHit(s,victim));
      } else hit(s,victim,agility);
    }
  });
}
function sword(s:Boss,t:Unit) {
  const single=RandomInt(1,8)===1,series=RandomInt(1,20)===1;
  if(!single && !series) return;
  if(!pay(s,"A0HY",20,10,t,series)) return;
  wave(s,t,false);
  if(series) {
    s.busy=GameRules.GetGameTime()+2.5;
    sequence(s,.5,4,()=>{
      if(!hostile(s,t) || !pay(s,"A0HY",20,10,t,true)) return false;
      wave(s,t,false);
    });
  }
}
function impale(s:Boss,t:Unit) {
  if(distance(s.u,t)<=700 && pay(s,"A03Y",80,7,t)) wave(s,t,true);
  s.busy=GameRules.GetGameTime()+.5;
  later(s,.5,()=>{
    if(!hostile(s,t) || distance(s.u,t)>600 || !pay(s,"A03Z",25,7,t)) return;
    arc(s,t);
    channel(s,4,1,()=>{
      if(!hostile(s,t) || distance(s.u,t)>850 || t.GetMana()<=0) return false;
      const mana=Math.min(25,t.GetMana());
      t.SetMana(t.GetMana()-mana);
      s.u.GiveMana(mana);
      arc(s,t);
    });
  });
}

// 青虹剑气随机选点，倚天剑气锁定原攻击方向。读条时显示真实落点，结算时再取范围内单位。
function riverSword(s:Boss,t:Unit) {
  const u=s.u,cao=s.raw==="U008",start=u.GetAbsOrigin();
  const pool=cao?[t]:targets(s,start,600);
  if(pool.length===0) return;
  const aim=pool[cao?0:RandomInt(0,pool.length-1)].GetAbsOrigin();
  if(aim.__sub(start).Length2D()>700 || !pay(s,cao?"A0JX":"A0JW",50,30,t)) return;
  const dir=direction(u,aim),r=cao?300:450;
  const points=cao?[100,400,700].map(d=>start.__add(dir.__mul(d))):[aim];
  for(const p of points) burst(s,p,r,"marker");
  const strike=(p:Vector)=>{
    const a=stats(s);
    for(const victim of targets(s,p,r)) {
      hit(s,victim,(a.str+a.agi+a.int)*(victim.IsHero() && victim.GetPlayerOwnerID()>=0?2.5:5));
    }
  };
  channel(s,3,3,()=>{
    if(cao) {
      burst(s,points[0],r,"dark");
      sequence(s,.1,3,i=>{
        strike(points[i-1]);
        if(i<3) burst(s,points[i],r,"dark");
      });
    } else {
      burst(s,aim,r,"ice");
      for(let i=0;i<5;i++) {
        const a=2*Math.PI*i/5;
        burst(s,aim.__add(Vector(Math.cos(a)*200,Math.sin(a)*200,0)),125,"ice");
      }
      strike(aim);
    }
  });
}

function necromancy(s:Boss) {
  if(!pay(s,"A03J",10,5)) return;
  const mana=s.u.GetMaxMana(),p=s.u.GetAbsOrigin();
  burst(s,p,500,"dark");
  // 原图用 -0.1 伤害辨别死灵术。本作不再触发第二轮伤害事件。
  for(const v of targets(s,p,500,UnitTargetTeam.BOTH)) {
    const dt=Math.max(.03,distance(s.u,v)/500);
    later(s,dt,()=>{
      if(!live(v)) return;
      if(v.GetTeamNumber()===s.u.GetTeamNumber()) v.Heal(mana,undefined);
      else hit(s,v,mana);
    });
  }
}

export function storyAttackStart(s:Boss,e:ModifierAttackEvent) {
  if(!valid(s)) return;
  const {raw,u}=s;
  if(e.target===u && e.attacker!==u) {
    if(raw==="H00D" && RandomInt(1,10)===1 && pay(s,"A023",10,25)) {
      effect(s,u,8,{health:300,armor:5,immune:true},"A023");
      burst(s,u.GetAbsOrigin(),175,"guard");
    }
    if(raw==="O005" && !s.defense && RandomInt(1,4)===1 && !storyBossBusy(u) && hostile(s,e.attacker,true)) {
      u.MoveToTargetToAttack(e.attacker);
    }
    return;
  }
  const t=e.target;
  if(e.attacker!==u || storyBossBusy(u) || !ready(s)) return;
  // 死灵术是无目标施法。攻击主城时也可为周围士兵回血。
  if(raw==="u002") {
    if(RandomInt(1,4)===1) necromancy(s);
    return;
  }
  if(!hostile(s,t,true)) return;
  if(raw==="N00R" && RandomInt(1,4)===1) bears(s,t);
  else if(raw==="O005" && RandomInt(1,7)===1 || raw==="E002" && RandomInt(1,10)===1) rage(s);
  else if(raw==="H00K" && RandomInt(1,6)===1 && distance(u,t)<=700 && pay(s,"A03T",20,20,t)) {
    const p=t.GetAbsOrigin();
    burst(s,p,300,"ice");
    for(const v of targets(s,p,300)) effect(s,v,4,{disarm:true},"A03T");
  } else if(raw==="H00L" && RandomInt(1,10)===1 && pay(s,"A03V",15,12)) {
    const p=u.GetAbsOrigin(),power=stats(s).str*.85;
    burst(s,p,300,"quake");
    for(const v of targets(s,p,300)) {
      effect(s,v,3,{move:-40,speed:-40},"A03V");
      hit(s,v,power);
    }
  } else if(raw==="H00M") sword(s,t);
  else if(raw==="U003" && RandomInt(1,5)===1) impale(s,t);
  else if((raw==="H00V" || raw==="U008") && RandomInt(1,7)===1) riverSword(s,t);
}

export function storyAttackLanded(s:Boss,e:ModifierAttackEvent) {
  const {u,raw}=s,t=e.target;
  if(!valid(s) || e.attacker!==u || !live(t) || t.IsBuilding() || u.PassivesDisabled()) return;
  if(t.HasModifier("modifier_wtd_fort") && raw!=="nskf" && raw!=="ncim") return;
  if(raw==="N00J") {enemySpell(u,"Alit",t);arc(s,t);} // Alit 只改变普通攻击的表现，物编单目标。
  else if(raw==="O005" || raw==="efon" || raw==="e00P") {
    const lu=raw==="O005",power=(e.original_damage ?? e.damage)*(lu?.4:.66);
    for(const v of targets(s,t.GetAbsOrigin(),lu?300:350,UnitTargetTeam.ENEMY,UnitTargetFlags.MAGIC_IMMUNE_ENEMIES)) {
      if(v!==t) hit(s,v,power,true);
    }
  } else if(raw==="E002" || raw==="o006" || raw==="ngz4") {
    const kong=raw==="E002",bear=raw==="ngz4";
    if(RandomInt(1,100)<=(kong?30:bear?25:20)) {
      stun(s,t,kong?.1:bear && !t.IsHero()?2:1);
      hit(s,t,kong?200:bear?25:20,true);
    }
  } else if((raw==="nskf" || raw==="ncim") && pay(s,"A03O",4,0,t)) {
    if(u.GetMana()>=4) hit(s,t,u.GetMaxMana()*.25);
  } else if(raw==="e001" && !e.no_attack_cooldown && pay(s,"A03M",0,2,t)) {
    let count=0;
    for(const v of targets(s,u.GetAbsOrigin(),600,UnitTargetTeam.ENEMY,UnitTargetFlags.NO_INVIS+UnitTargetFlags.FOW_VISIBLE)) {
      if(v===t) continue;
      u.PerformAttack(v,false,false,true,false,true,false,false);
      if(++count>=2) break;
    }
  }
}
