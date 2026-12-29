import type {Actor, Combat} from "../combat";
import {award,playerOf} from "../playerHero";
import type {Inventory} from "./state";

interface Action {
  desc:string;
  mode?:"point"|"enemy"|"ally";
  cd?:number;
  keep?:boolean;
  range?:number;
}

// 原图 ItemData.slk 的 usable 条目。效果量、半径、持续时间和冷却按 AbilityData.slk 第一级取值。
// 固定技能、无可操作尸体及建筑生产队列等差异直接体现在道具说明中。
export const legacy:Record<string,Action>={};
function register(ids:string,desc:string,cd=0,mode?:Action["mode"],keep=false) {
  for(const id of ids.split(" ")) legacy[id]={desc,mode,cd,keep};
}

// 生命、法力、持续时间、范围、冷却。范围 -1 表示单个友方，0 表示自身。
const restoration:Record<string,[number,number,number,number,number]>={
  phea:[250,0,0,0,20],pghe:[500,0,0,0,40],hlst:[500,0,0,0,40],shrs:[50,0,0,0,0],
  pman:[0,150,0,0,20],pgma:[0,300,0,0,40],mnst:[0,300,0,0,40],pres:[500,200,0,0,40],
  esaz:[250,0,0,0,60],schl:[200,0,0,-1,5],hslv:[400,0,45,-1,0],
  pclr:[0,200,45,0,0],plcl:[0,100,30,0,0],envl:[200,75,30,0,0],
  rej1:[100,25,30,0,0],rej2:[150,50,30,0,0],rej3:[200,75,30,0,0],rej4:[400,125,30,0,0],
  rej5:[250,100,45,600,0],rej6:[450,150,45,600,0],sreg:[225,0,45,600,0],
  rhe1:[125,0,0,800,0],rhe2:[250,0,0,800,0],rhe3:[400,0,0,800,0],
  rman:[0,125,0,1200,0],rma2:[0,300,0,1200,0],rres:[300,150,0,1200,40],
  shea:[150,0,0,600,25],sman:[0,100,0,600,0],sres:[300,150,0,600,40],arsc:[150,100,0,600,0]
};
for(const id in restoration) {
  const [hp,mp,seconds,radius,cd]=restoration[id];
  const who=radius>0?radius+" 范围内友军":radius<0?"友方目标":"自身";
  register(id,who+(seconds>0?"在 "+seconds+" 秒内":"立即")+"回复 "+(hp>0?hp+" 生命":"")+
    (hp>0&&mp>0?"和 ":"")+(mp>0?mp+" 法力":"")+"。"+(seconds>0?"受到伤害时中止。":"")+
    (id==="arsc"?"护甲 +2，持续 30 秒。":""),cd,radius<0?"ally":undefined,id==="schl"||id==="esaz");
}

// 力量、敏捷、智力、生命上限。
const books:Record<string,[number,number,number,number]>={
  tstr:[1,0,0,0],tst2:[2,0,0,0],tdex:[0,1,0,0],tdx2:[0,2,0,0],tint:[0,0,1,0],
  tin2:[0,0,2,0],tpow:[1,1,1,0],manh:[0,0,0,50],grsl:[0,0,0,20]
};
for(const id in books) {
  const [s,a,i,hp]=books[id];
  register(id,"本局永久提高"+(id==="tpow"?"三围各 1":hp>0?"生命上限 "+hp:s>0?"力量 "+s:a>0?"敏捷 "+a:"智力 "+i)+"。");
}
register("gold","获得 250 金币。");
register("lmbr","获得 250 木材。");
register("texp","获得 150 经验。");
register("tgxp","获得 500 经验。");
register("tkno","英雄提升一级。");
register("tret","刷新本英雄四个技能的冷却。");

// 以已预载的单位承载原图召唤。固定兵种按 UnitBalance.slk 和 UnitWeapons.slk，
// 无固定兵种的复活类道具在本图召唤战魂。末尾依次为攻击上限、攻击间隔与基础护甲。
type Troop=[string,string,number,number,number,number,number,number?,number?,number?];
const troops:Record<string,Troop>={
  axas:["先祖战士","spirit",2,60,23,450,60,27,2.31,0],fgdg:["毁灭守卫","dragon",1,180,41,1600,20,48,1.8,3],
  fgfh:["漫步者","wolf",1,180,101,4000,20,150,1.35,48.1],fgrd:["红龙","dragon",1,180,36,950,20,47,1.8,2],
  fgrg:["岩石傀儡","golem",1,180,29,675,20,33,1.35,4],fgsk:["近战与远程亡灵各四名","treant",8,120,14,180,20,15,2,1],
  rnec:["骷髅战士","treant",2,65,14,180,22,15,2,1],rots:["海族战士","wolf",2,60,6,300,20,10,1.35,0],
  shar:["冰冻幽灵","spider",1,180,131,4860,20,205,1.35,52],totw:["两栖战士","wolf",1,180,18,550,20,21,1.35,2],
  wild:["熊怪战士","treant",1,180,49,1100,20,55,1.35,4],mcri:["侦察兵","spider",1,180,1,200,0],
  cosl:["阵亡英灵","spirit",6,90,40,550,240],stre:["战魂","spirit",1,60,80,950,90],
  sand:["亡灵","spirit",6,40,45,500,0],scul:["亡灵","spirit",6,40,45,500,0],
  rre1:["战魂","spirit",1,90,55,700,0],rre2:["战魂","spirit",3,90,55,700,0],
  srrc:["战魂","spirit",6,90,55,700,0]
};
const skills:Record<string,string>={
  axas:"遇敌狂暴 12 秒，移速 +20%，攻速 +50，承伤 +50%。",
  fgdg:"自动施放战争践踏、残废、火雨，并驱散敌方召唤物。",
  fgfh:"普攻燃烧至多 10 法力，并附加等额伤害。",
  fgrg:"魔法免疫，每 8 秒投掷雷霆之锤，造成 100 伤害并眩晕 2 秒。",
  rots:"每 10 秒诱捕一名普通敌军 10 秒。",
  shar:"900 范围内友方近战单位获得 20% 攻击吸血。",
  wild:"900 范围友军基础攻击 +10%，近敌时自动践踏。"
};
for(const id in troops) {
  const [name,,n,duration,,,cd]=troops[id];
  register(id,"召唤"+(id==="fgsk"?"":n+" 名")+name+"协战 "+duration+" 秒。"+(skills[id] ?? ""),cd,id==="axas"?"point":undefined,
    id==="axas"||id==="cosl"||id==="stre");
}
register("infs","落点 250 范围造成 50 伤害并眩晕 4 秒，英雄减半。召唤地狱火 180 秒，每 2 秒发射一次地狱火焰，造成其法力上限等值的魔法伤害。",20,"point");
register("stpg","放出一只跟随你的玩具使者，持续 30 秒。",30,undefined,true);
register("will","复制友方英雄，幻象持续 60 秒，不能造成伤害，承受双倍伤害。",0,"ally");
register("tmsc","消耗 50 法力，牺牲自己控制的一名随从，按其当前生命治疗自己。",15,"ally",true);
register("ccmd","永久控制一名 5 级及以下的普通敌军。",0,"enemy");
register("rreb","获得一名普通怪物的控制权。",0,"enemy");
register("gvsm","消耗 25 法力，控制敌方召唤物 60 秒。",5,"enemy",true);
register("gsou","禁锢一名敌方英雄 20 秒。使用者阵亡时提前解放。",0,"enemy");
register("pams","魔法免疫 15 秒。",30);
register("pdiv","无敌 25 秒。",60);
register("pnvl","无敌 7 秒。",45);
register("pnvu","无敌 15 秒。",45);
register("pinv","隐形 120 秒，攻击或施法时解除。");
register("pgin","隐形 180 秒，攻击或施法时解除。");
register("pspd","移动速度 +60%，持续 45 秒。");
register("vamp","攻击 +12，吸血 +75%，持续 20 秒。",60);
register("hbth","攻速 +50，移速 +20%，受到的伤害增加 50%，持续 12 秒。",30,undefined,true);
register("spro","600 范围友军护甲 +2，持续 30 秒。");
register("sror","500 范围友军攻击提高 25%，持续 45 秒。");
register("shas","600 范围友军获得极速，持续 10 秒。",60);
register("rspd","1200 范围友军获得极速，持续 60 秒。",60);
register("rsps","1400 范围友方英雄各抵挡一次敌方指向法术。");
register("rspl","1400 范围内友方英雄分担彼此受到的 50% 伤害，持续 75 秒。");
register("wlsd","给友军施加闪电护盾，20 秒内每秒对 160 范围敌军造成 20 伤害。",10,"ally");
register("wcyc","吹起目标 20 秒，英雄 5.6 秒。期间眩晕且无敌。",0,"enemy");
register("silk","蛛网禁锢目标 20 秒，英雄 7 秒。",20,"enemy");
register("shtm","净化并减速目标 15 秒，英雄 5 秒。对召唤物额外造成 150 伤害。",8,"enemy",true);
register("crdt","向目标射出痛苦之箭，造成 250 伤害。",30,"enemy",true);
register("thdm","闪电最多弹跳 4 个目标，初始伤害 100，每跳衰减 25%。",9,"enemy",true);
register("woms","窃取敌方目标最多 50 法力。",10,"enemy");
register("ssil","沉默目标区域 225 范围内的敌军 12 秒，英雄减半。",20,"point",true);
register("sfog","乌云使 300 范围敌方塔和守卫失去攻击能力 30 秒。",15,"point",true);
register("sbok","随机施放缠绕、驱散或咆哮。",12,undefined,true);
register("rdis","驱散 800 范围的敌军增益与友军减益，对敌方召唤物造成 250 伤害。");
register("wneg","驱散 200 范围的敌军增益与友军减益，对敌方召唤物造成 200 伤害。",0,"point");
register("sneg",legacy.wneg.desc,7.5,"point",true);
register("wneu","从目标开始弹跳驱散最多 8 名敌人的增益。",0,"enemy");
register("desc","向目标点闪烁最多 1000 距离。",30,"point",true);
register("dtsb","将自己和附近的随从传送回出生点。",90,undefined,true);
register("stwp",legacy.dtsb.desc);
register("spre","送自己或受控随从回出生点。",30,"ally",true);
register("ssan","送自己或受控随从回出生点，眩晕并每秒恢复 15 生命，最多 15 秒。",45,"ally",true);
register("stel","闪烁到友军身边。",90,"ally",true);
register("amrc","将目标区域 700 范围内最多 12 名自己的随从召回身边。",0,"point");
register("dsum",legacy.amrc.desc,90,"point",true);
register("moon","创造人造夜晚，持续 30 秒。",70);
register("guvi","使自己与现有随从的夜间视野提升至白昼水平。");
register("dust","揭露周围 1000 范围的隐形敌军 20 秒。",20);
register("gomn pomn","获得全图视野 5 秒。");
register("crys","揭开 900 范围的迷雾并侦测隐形，持续 10 秒。",60,"point",true);
register("fgun","揭开 1800 范围的迷雾，持续 45 秒。",0,"point");
register("wshs","跟踪目标并获得其周围视野，直至被驱散或目标阵亡。",0,"enemy");
register("whwd","放置治疗守卫，每秒恢复 500 范围内友军 2% 生命，持续 30 秒。",0,"point");
register("wswd","放置侦测隐形的岗哨守卫，持续 300 秒。",0,"point");
register("rwat","建立无敌的岗哨守卫，持续 300 秒。");
register("gobm","埋设隐形地雷，敌军接近时爆炸。150 范围内造成 700 伤害，400 范围内造成 300 伤害。",0,"point");
register("lure","消耗 75 法力，放置诱饵守卫吸引附近普通怪物，持续 60 秒。",0,"point");
register("skul","在目标处创造 350 范围的荒地，每秒伤害范围内的敌军，持续 30 秒。",0,"point");
register("gfor","强化己方建筑和部署的据点，护甲 +5，生命上限提高 20%。");
const buildings:Record<string,string>={
  tbak:"祭坛每秒为周围友军恢复 10 法力",tbar:"兵营每 15 秒训练一名战士",tbsm:"铁匠铺令周围友军攻击 +20",
  tcas:"城堡远程攻击敌军",tfar:"农场每秒为周围友军恢复 15 生命",tgrh:"大厅使周围友军护甲 +4",
  tlum:"伐木场每 10 秒生产 1 木材",tsct:"哨塔远程攻击并侦测隐形敌军"
};
for(const id in buildings) register(id,"部署临时据点 90 秒。"+buildings[id]+"。",0,"point");

// 目标施法按技能表 Rng1，地图级施法覆盖东卷对角线。闪烁距离受 DataA1 约束。
const ranges:Record<string,number>={
  amrc:50000,crys:50000,dsum:50000,fgun:50000,stel:50000,
  desc:1000,sfog:1000,infs:900,axas:800,crdt:800,schl:800,tmsc:800,wshs:800,
  ccmd:750,gvsm:700,shtm:700,spre:700,ssan:700,ssil:700,thdm:700,wneu:700,
  woms:650,wcyc:600,wlsd:600,gsou:500,hslv:500,lure:500,skul:500,sneg:500,
  whwd:500,will:500,wneg:500,wswd:500,silk:400,gobm:100,rreb:700
};
for(const id in buildings) ranges[id]=100;
for(const id in ranges) legacy[id].range=ranges[id];

type Unit=CDOTA_BaseNPC;
type Mark=CDOTA_Buff & {key?:string};
type Player=Actor & {wtdLink?:Player[]};
function effect(u:Unit,key:string) {
  return (u.FindAllModifiersByName("modifier_wtd_effect") as Mark[]).find(m=>m.key===key);
}
export function breakLegacyInvisibility(h:Actor) {
  effect(h,"legacyInvisible")?.Destroy();
}
export function absorbLegacy(h:Actor):boolean {
  const m=effect(h,"rsps");
  if(!m) return false;
  m.Destroy();
  return true;
}

// 先由锁链减免一半，再将同量真实伤害分摊给仍在链中的其他英雄。反射伤害不递归。
export function shareLegacy(h:Actor,damage:number,flags:number):void {
  const group=(h as Player).wtdLink;
  if(!group || damage<=0 || (flags & (DamageFlag.REFLECTION|DamageFlag.HPLOSS))!==0 || !effect(h,"rspl")) return;
  const peers=group.filter(u=>u!==h && IsValidEntity(u) && u.IsAlive() && u.wtdLink===group && effect(u,"rspl")!==undefined);
  if(peers.length===0) return;
  for(const u of peers) ApplyDamage({attacker:h,victim:u,damage:damage/peers.length,damage_type:DamageTypes.PURE,
    damage_flags:DamageFlag.REFLECTION|DamageFlag.HPLOSS|DamageFlag.NON_LETHAL|DamageFlag.NO_SPELL_AMPLIFICATION});
}

function nearby(h:Actor,p:Vector,r:number,side=UnitTargetTeam.FRIENDLY,type=UnitTargetType.HEROES_AND_CREEPS) {
  return FindUnitsInRadius(h.GetTeamNumber(),p,undefined,r,side,type,UnitTargetFlags.NONE,FindOrder.CLOSEST,false);
}
function follower(h:Actor,u:Unit) {
  return !u.IsHero() && !u.IsBuilding() && u.GetTeamNumber()===h.GetTeamNumber() && u.GetOwner()===h && u.GetUnitName()!=="npc_wtd_ward";
}
function ordinary(u:Unit) {
  return !u.IsHero() && !u.IsConsideredHero() && !u.IsAncient() && !u.IsBoss() && !u.IsBossCreature() &&
    !u.IsBuilding() && !u.IsOther() && u.IsCreature();
}
function summoned(u:Unit) {
  return u.IsSummoned() || (u as Unit & {wtdSummon?:boolean}).wtdSummon===true;
}
function legal(p:Vector) {
  return GridNav.IsTraversable(p) && !GridNav.IsBlocked(p);
}
function reveal(h:Actor,p:Vector,r:number,seconds:number) {
  for(const u of nearby(h,p,r,UnitTargetTeam.ENEMY)) u.AddNewModifier(h,undefined,"modifier_truesight",{duration:seconds});
}

// 消耗后物品实体立即移除，计时任务只依赖存活单位，不再读取物品实体。
function pulse(u:Unit,n:number,dt:number,fn:(this:void,i:number)=>void|false) {
  let tick=0;
  const life=(u as Actor).wtdLife;
  u.SetContextThink(DoUniqueString("legacy"),()=>{
    if(!u.IsAlive() || life!==(u as Actor).wtdLife || fn(++tick)===false) return undefined;
    return tick<n?dt:undefined;
  },dt);
}
function restore(id:string,c:Combat) {
  const [hp,mp,duration,r]=restoration[id];
  if(id==="schl" && (c.t===c.h || c.t.IsAncient())) return "请选择另一名非远古友军";
  const allies=r>0?nearby(c.h,c.o,r):[r<0?c.t:c.h];
  if(id!=="arsc" && !allies.some(u=>(hp>0 && u.GetHealth()<u.GetMaxHealth()) || (mp>0 && u.GetMana()<u.GetMaxMana())))
    return "当前无需恢复";
  for(const u of allies) {
    if(duration>0) {
      // 同类缓回刷新，受伤则中断。用原生每秒回复避免每次取整损失。
      effect(u,"legacyRegen")?.Destroy();
      c.buff(u,duration,{regen:hp/duration,manaRegen:mp/duration},"legacyRegen");
      const m=effect(u,"legacyRegen"),last=u.GetLastDamageTime();
      if(m) pulse(u,duration*4,0.25,()=>{
        if(m.IsNull()) return false;
        if(u.GetLastDamageTime()>last) {m.Destroy();return false;}
      });
    } else {
      if(hp>0) c.heal(u,hp);
      if(mp>0) u.GiveMana(mp);
    }
    if(id==="arsc") c.buff(u,30,{armor:2},"spro");
  }
  c.fx(r<0?c.p:c.o,r>0?r:160,"heal");
}
function dispel(c:Combat,p:Vector,r:number,damage:number) {
  for(const u of nearby(c.h,p,r)) u.Purge(false,true,false,false,false);
  for(const u of c.enemies(p,r)) {
    u.Purge(true,false,false,false,false);
    if(summoned(u)) c.hit(u,damage);
  }
  c.fx(p,r,"light");
}
function chain(id:string,c:Combat) {
  const zap=id==="thdm",hit:Unit[]=[];
  let current:Unit|undefined=c.t;
  while(current && hit.length<(zap?4:8)) {
    const p=c.pos(current);
    if(zap) c.hit(current,100*0.75**hit.length);
    else current.Purge(true,false,false,false,false);
    c.fx(p,120,zap?"storm":"light");
    hit.push(current);
    current=c.enemies(p,zap?500:400).find(u=>!hit.includes(u));
  }
}
function report(h:Actor,p:Vector) {
  const team=h.GetTeamNumber();
  AddFOWViewer(team,p,900,10,false);
  reveal(h,p,900,1.1);
  pulse(h,9,1,()=>reveal(h,p,900,1.1));
}
function travel(id:string,c:Combat) {
  const {h,t,p,o}=c;
  if(id==="desc") {
    if(c.dist(o,p)<1) return "请选择闪烁方向";
    c.move(h,c.toward(o,p,Math.min(c.dist(o,p),1000)));
    return;
  }
  if(id==="stel") {
    if(t===h) return "请选择其他友军";
    FindClearSpaceForUnit(h,c.pos(t),true);
    return;
  }
  if(id==="amrc" || id==="dsum") {
    const units=nearby(h,p,700).filter(u=>follower(h,u)).slice(0,12);
    if(units.length===0) return "目标区域没有你的随从";
    for(const u of units) FindClearSpaceForUnit(u,o,true);
    return;
  }
  const home=Entities.FindByName(undefined,"wtd_camp_spawn_0"+(playerOf(h)%4+1)) ??
    Entities.FindByClassname(undefined,"info_player_start_goodguys");
  if(!home) return "未找到本图出生点";
  const dest=home.GetAbsOrigin();
  if(!legal(dest)) return "出生位置无法通行";
  if(id==="spre" || id==="ssan") {
    if(t!==h && !follower(h,t)) return "只能送自己和自己的随从回营";
    FindClearSpaceForUnit(t,dest,true);
    if(id==="ssan" && t.GetHealth()<t.GetMaxHealth()) {
      c.buff(t,15,{stun:true,regen:15},id);
      const m=effect(t,id);
      if(m) pulse(t,60,0.25,()=>{
        if(m.IsNull()) return false;
        if(t.GetHealth()>=t.GetMaxHealth()) {m.Destroy();return false;}
      });
    }
  } else {
    for(const u of nearby(h,o,1100)) if(follower(h,u)) FindClearSpaceForUnit(u,dest,true);
    FindClearSpaceForUnit(h,dest,true);
  }
}

function control(id:string,c:Combat) {
  const {t,h}=c;
  if(!ordinary(t)) return "只能控制普通非首领单位";
  if(id==="ccmd" && t.GetLevel()>5) return "目标等级超过 5 级";
  if(id==="gvsm" && !summoned(t)) return "需要敌方召唤物";
  if(id==="gvsm" && h.GetMana()<25) return "需要 25 法力";
  const prior=t.GetOwner(),team=t.GetTeamNumber(),pid=playerOf(t);
  t.Stop();
  t.SetTeam(h.GetTeamNumber());
  t.SetOwner(h);
  t.SetControllableByPlayer(playerOf(h),true);
  if(id==="gvsm") {
    h.SetMana(h.GetMana()-25);
    pulse(t,1,60,()=>{
      if(t.GetOwner()!==h) return;
      t.Stop();
      t.SetTeam(team);
      t.SetOwner(prior && IsValidEntity(prior)?prior:GameRules.GetGameModeEntity());
      if(pid>=0) t.SetControllableByPlayer(pid,true);
      else t.SetControllableByAllPlayers(false);
    });
  }
}
type Minion=Unit & {wtdFeedback?:boolean;wtdVampireEnd?:number;wtdSummon?:boolean};

/** 每名英雄只结算自己和本人所属单位的普攻，队友光环不重复吸血。 */
export function legacySummonDamage(h:Actor,e:ModifierInstanceEvent) {
  if(e.damage<=0 || e.inflictor || e.damage_type!==DamageTypes.PHYSICAL) return;
  const u=e.attacker as Minion|undefined,t=e.unit;
  if(!u || !IsValidEntity(u) || (u!==h && u.GetOwner()!==h) || !u.IsAlive() ||
      t.GetTeamNumber()===u.GetTeamNumber() || t.IsBuilding()) return;
  if((u.wtdVampireEnd ?? -1)>GameRules.GetGameTime() && !u.IsRangedAttacker()) u.Heal(e.damage*.2,undefined);
  if(!u.wtdFeedback || !t.IsAlive() || t.IsMagicImmune()) return;
  const amount=Math.min(10,t.GetMana());
  if(amount<=0) return;
  t.SetMana(t.GetMana()-amount);
  ApplyDamage({attacker:u,victim:t,ability:legacySource(h),damage:amount,damage_type:DamageTypes.MAGICAL});
}

// 按原单位技能和法力表自动选取附近目标。计时器绑定召唤物，物品耗尽后仍可施法。
function summonSkills(id:string,c:Combat,u:Minion,duration:number) {
  if(!skills[id] && id!=="infs") return;
  if(id==="fgfh") {u.wtdFeedback=true;return;}
  const {h}=c,team=h.GetTeamNumber();
  const mana=id==="infs"?130:id==="fgrg"?400:id==="fgdg" || id==="wild"?500:0;
  if(mana>0) {
    u.SetMaxMana(mana);u.SetMana(mana);
    u.SetBaseManaRegen(id==="infs"?.5:mana/400);
  }
  if(id==="fgrg") c.buff(u,duration,{immune:true},"golemImmune");
  if(id==="infs") u.SetBaseHealthRegen(50);
  const next:Record<string,number>={};
  const ready=(key:string,cd:number,cost=0)=>{
    const now=GameRules.GetGameTime();
    if((next[key] ?? -1)>now || u.GetMana()<cost) return false;
    next[key]=now+cd;
    if(cost>0) u.SetMana(u.GetMana()-cost);
    return true;
  };
  const valid=()=>IsValidEntity(h) && u.GetTeamNumber()===team && u.GetOwner()===h;
  const hurt=(t:Unit,damage:number)=>{
    if(c.alive(t) && !t.IsMagicImmune() && t.GetTeamNumber()!==team)
      ApplyDamage({attacker:u,victim:t,ability:legacySource(h),damage,damage_type:DamageTypes.MAGICAL});
  };
  pulse(u,duration*2,.5,()=>{
    if(!IsValidEntity(h)) return false;
    if(!valid()) return;
    const p=u.GetAbsOrigin();
    if(id==="shar" || id==="wild") {
      for(const ally of nearby(h,p,900)) {
        if(id==="shar") (ally as Minion).wtdVampireEnd=GameRules.GetGameTime()+.65;
        else {
          const m=effect(ally,"bearCommand");
          if(m) m.SetDuration(.65,true);
          else c.buff(ally,.65,{attack:(ally.GetBaseDamageMin()+ally.GetBaseDamageMax())*.05},"bearCommand");
        }
      }
      if(id==="shar") return;
    }
    if(u.IsStunned() || u.IsSilenced()) return;
    const foes=c.enemies(p,id==="rots"?500:id==="infs"?600:id==="wild"?250:800);
    const t=foes[0];
    if(!t) return;
    if(id==="axas") {
      if(ready(id,30)) c.buff(u,12,{move:20,speed:50,incoming:50},"berserk");
    } else if(id==="rots") {
      const prey=foes.find(v=>ordinary(v) && !effect(v,"seaNet"));
      if(prey && ready(id,10)) c.buff(prey,10,{root:true},"seaNet");
    } else if(id==="fgrg") {
      if(ready(id,8,75)) {
        c.fx(c.pos(t),100,"storm");c.buff(t,2,{stun:true},"rockBolt");hurt(t,100);
      }
    } else if(id==="infs") {
      // 原图 A065 的微量命中在 J31804–31808 触发延时伤害。
      if(ready(id,2,1)) pulse(u,1,.5,()=>{
        if(valid() && c.alive(t)) {c.fx(c.pos(t),100,"fire");hurt(t,u.GetMaxMana());}
      });
    } else if(c.dist(p,c.pos(t))<=250 && ready("stomp",6,90)) {
      c.fx(p,250,"earth");
      for(const enemy of foes) if(c.dist(p,c.pos(enemy))<=250) {
        c.buff(enemy,enemy.IsHero()?2:3,{stun:true},"stomp");hurt(enemy,25);
      }
    } else if(id==="fgdg") {
      const summon=foes.find(v=>summoned(v) && c.dist(p,c.pos(v))<=500);
      if(summon && ready("dispel",8,75)) {
        for(const enemy of c.enemies(c.pos(summon),200)) {
          enemy.Purge(true,false,false,false,false);
          if(summoned(enemy)) hurt(enemy,200);
        }
      } else if(ready("rain",12,125)) {
        const spot=c.pos(t);
        pulse(u,6,.5,()=>{
          if(!valid() || u.IsStunned() || u.IsSilenced()) return false;
          c.fx(spot,200,"fire");
          for(const enemy of c.enemies(spot,200)) hurt(enemy,25);
        });
      } else if(c.dist(p,c.pos(t))<=600 && !effect(t,"cripple") && ready("cripple",10,175)) {
        c.buff(t,t.IsHero()?10:60,{move:-75,speed:-50,attack:-t.GetAverageTrueAttackDamage(undefined)*.5},"cripple");
      }
    }
  });
}

function summon(id:string,c:Combat) {
  const [,model,n,duration,attack,hp,,max,interval,armor]=troops[id];
  const p=id==="axas"?c.p:c.o;
  if(id==="axas" && !legal(p)) return "该位置无法召唤";
  for(let i=0;i<n;i++) {
    const archer=id==="fgsk" && i>=4;
    const u=c.summon(p,duration,archer?13:attack,hp,archer?"spirit":model);
    summonSkills(id,c,u,duration);
    if(max!==undefined && interval!==undefined && armor!==undefined) {
      u.SetBaseDamageMax(max);
      u.SetBaseAttackTime(archer?1.8:interval);
      u.SetPhysicalArmorBaseValue(archer?0:armor);
      const meleeSkeleton=!archer && (id==="fgsk" || id==="rnec");
      u.SetDayTimeVisionRange(meleeSkeleton?800:1400);
      u.SetNightTimeVisionRange(meleeSkeleton?600:800);
    }
    if(id==="mcri") {
      u.SetDayTimeVisionRange(1600);
      u.SetNightTimeVisionRange(1600);
    }
  }
}
export function legacySource(h:Actor) {
  return h.FindAbilityByName("generic_hidden") ?? h.GetAbilityByIndex(0);
}

// 攻击法球以目标类别决定持续时间和概率。相同毒素刷新计时，末跳后自然结束。
type MarkedUnit=Unit & {wtdDarkArrow?:{hero:Actor,end:number}};
export function legacyAttack(id:string,c:Combat,b:Inventory):boolean {
  const {t,h}=c;
  if(id==="odef") {
    if(ordinary(t)) (t as MarkedUnit).wtdDarkArrow={hero:h,end:c.now+3};
  } else if(id==="ofir" || id==="gldo" || id==="srbd") {
    // 主目标已由攻击加成结算，只对其他目标附加溅射。
    const radius=id==="srbd"?100:140,damage=id==="srbd"?10:id==="gldo"?6:5;
    for(const u of c.enemies(c.pos(t),radius)) if(u!==t) c.hit(u,damage);
  } else if(id==="frgd" || id==="ofro") {
    c.buff(t,t.IsHero()?1:3,{move:-25,speed:-25},"legacyFrost");
  } else if(id==="asbl" || id==="oven") {
    const slow=id==="asbl",duration=slow?(t.IsHero()?1:5):10;
    const key="legacyPoison_"+id+"_"+h.entindex();
    effect(t,key)?.Destroy();
    c.buff(t,duration+0.1,slow?{move:-50,speed:-25}:{},key);
    const mark=effect(t,key);
    const amount=(slow?4:9)*(1+(b.bonuses.poisonAmp ?? 0)/100);
    if(mark) pulse(t,duration,1,()=>{
      if(mark.IsNull() || !IsValidEntity(h)) return false;
      ApplyDamage({attacker:h,victim:t,ability:legacySource(h),damage:amount,damage_type:DamageTypes.MAGICAL});
    });
  } else if(id==="oslo") {
    if(c.chance(t.IsHero()?5:summoned(t)?35:15)) c.buff(t,t.IsHero()?20:60,{move:-60,speed:-25},id);
  } else if(id==="oli2" || id==="shcw" || id==="olig") {
    const old=id==="olig";
    if(!old && !c.chance(t.IsHero()?10:35)) return true;
    t.Purge(true,false,false,false,false);
    if(summoned(t)) c.hit(t,old?35:150);
    c.buff(t,old?(t.IsHero()?0.3:3):(t.IsHero()?5:15),{move:old?-50:-80},"legacyPurge");
  } else return false;
  return true;
}

/** 致命普攻可能先触发死亡事件，再触发命中。即时击杀和已标记击杀共用一次死亡结算。 */
export function legacyDeath(h:Actor,t:Unit,inflictor?:CDOTABaseAbility) {
  if(!ordinary(t) || t.IsIllusion() || t.GetTeamNumber()===h.GetTeamNumber()) return;
  const arrow=(t as MarkedUnit).wtdDarkArrow;
  const tagged=arrow?.hero===h && arrow.end>=GameRules.GetGameTime();
  if(!tagged) {
    if(inflictor) return;
    let equipped=false;
    for(let i=0;i<6;i++) {
      const item=h.GetItemInSlot(i);
      if(item && !item.IsMuted() && item.GetAbilityName()==="item_wtd_odef") {equipped=true;break;}
    }
    if(!equipped) return;
  }
  const u=CreateUnitByName("npc_wtd_treant",t.GetAbsOrigin(),true,h,h,h.GetTeamNumber());
  (u as Minion).wtdSummon=true;
  u.SetBaseMaxHealth(200);u.SetMaxHealth(200);u.SetHealth(200);
  u.SetBaseDamageMin(14);u.SetBaseDamageMax(15);
  u.SetBaseAttackTime(2);u.SetPhysicalArmorBaseValue(1);
  u.SetDayTimeVisionRange(800);u.SetNightTimeVisionRange(600);
  u.SetControllableByPlayer(playerOf(h),true);
  u.AddNewModifier(h,undefined,"modifier_kill",{duration:80});
}
function damageArea(h:Actor,p:Vector,r:number,damage:number) {
  for(const u of nearby(h,p,r,UnitTargetTeam.ENEMY))
    ApplyDamage({attacker:h,victim:u,ability:legacySource(h),damage,damage_type:DamageTypes.MAGICAL});
}
function fortify(c:Combat) {
  const {h,o}=c;
  const targets=nearby(h,o,FIND_UNITS_EVERYWHERE,UnitTargetTeam.FRIENDLY,UnitTargetType.BUILDING)
    .concat(nearby(h,o,FIND_UNITS_EVERYWHERE).filter(u=>u.GetUnitName()==="npc_wtd_ward"));
  const fresh=targets.filter(u=>!effect(u,"gfor"));
  if(fresh.length===0) return "没有可强化的建筑或据点";
  for(const u of fresh) {
    const old=u.GetMaxHealth(),bonus=Math.ceil(old*0.2);
    u.SetBaseMaxHealth(u.GetBaseMaxHealth()+bonus);
    u.SetMaxHealth(old+bonus);
    u.SetHealth(Math.min(u.GetMaxHealth(),u.GetHealth()+bonus));
    c.buff(u,-1,{armor:5},"gfor");
  }
}
function deploy(id:string,c:Combat,b:Inventory) {
  const {h}=c,p=id==="rwat"?c.o:c.p;
  if(id!=="rwat" && !legal(p)) return "该位置无法部署";
  if(id==="lure" && h.GetMana()<75) return "需要 75 法力";
  if(id==="skul") {
    c.fx(p,350,"dark");
    pulse(h,30,1,()=>{c.fx(p,350,"dark");damageArea(h,p,350,25);});
    return;
  }
  const structure=buildings[id]!==undefined;
  const duration=structure?90:id==="whwd"?30:id==="lure"?60:300;
  const atk=id==="tcas"?100:id==="tsct"?55:0;
  const health:Record<string,number>={tbak:900,tbar:1500,tbsm:1200,tcas:250000,tfar:500,tgrh:1500,tlum:900,tsct:500,
    whwd:5,lure:200,gobm:100,wswd:200,rwat:200};
  const ward=c.summon(p,duration,atk,health[id],"ward");
  ward.SetPhysicalArmorBaseValue(structure?id==="tcas"?100:5:0);
  const spot=ward.GetAbsOrigin();
  if(atk===0) ward.SetAttackCapability(UnitAttackCapability.NO_ATTACK);
  if(id==="rwat") c.buff(ward,duration,{invulnerable:true},id);
  if(id==="rwat" || id==="wswd" || id==="tsct") {
    ward.SetDayTimeVisionRange(1600);
    ward.SetNightTimeVisionRange(1600);
    pulse(ward,duration,1,()=>{if(!IsValidEntity(h)) return false;reveal(h,spot,1100,1.2);});
  } else if(id==="gobm") {
    c.buff(ward,duration,{invisible:true},id);
    pulse(ward,duration*5,0.2,()=>{
      if(!IsValidEntity(h)) return false;
      if(c.enemies(spot,200).length===0) return;
      c.fx(spot,400,"fire");
      for(const u of c.enemies(spot,400)) ApplyDamage({attacker:h,victim:u,ability:legacySource(h),
        damage:c.dist(spot,u.GetAbsOrigin())<=150?700:300,damage_type:DamageTypes.MAGICAL});
      ward.ForceKill(false);
      return false;
    });
  } else if(id==="lure") {
    h.SetMana(h.GetMana()-75);
    pulse(ward,duration,1,()=>{
      if(!IsValidEntity(h)) return false;
      for(const u of c.enemies(spot,1750).filter(ordinary).slice(0,5)) u.MoveToTargetToAttack(ward);
    });
  } else if(id==="tbar") {
    pulse(ward,5,15,()=>{
      if(!IsValidEntity(h)) return false;
      const u=CreateUnitByName("npc_wtd_treant",spot,true,h,h,h.GetTeamNumber());
      (u as Minion).wtdSummon=true;
      u.SetControllableByPlayer(playerOf(h),true);
      u.AddNewModifier(h,undefined,"modifier_kill",{duration:45});
    });
  } else if(id==="tlum") {
    pulse(ward,9,10,()=>{b.counters.wood=(b.counters.wood ?? 0)+1;});
  } else if(id!=="tcas") {
    pulse(ward,duration,1,()=>{
      if(!IsValidEntity(h)) return false;
      for(const u of nearby(h,spot,id==="whwd"?500:600)) {
        if(id==="tbak") u.GiveMana(10);
        else if(id==="tbsm" || id==="tgrh") {
          // 离开光环后自然消失。由据点施加，不引用已消耗的物品。
          let m=effect(u,id);
          if(m) m.SetDuration(1.2,true);
          else {
            const aura=u.AddNewModifier(ward,undefined,"modifier_wtd_effect",{duration:1.2}) as
              (CDOTA_Modifier_Lua & {key?:string,values?:{attack?:number,armor?:number}})|undefined;
            if(aura) {
              aura.key=id;
              aura.values=id==="tbsm"?{attack:20}:{armor:4};
              aura.SendBuffRefreshToClients();
            }
          }
        } else u.Heal(id==="whwd"?u.GetMaxHealth()*0.02:15,undefined);
      }
    });
  }
}

export function useLegacy(id:string,c:Combat,b:Inventory):string|undefined {
  const {h,t,p,o}=c;
  const action=legacy[id];
  if(!action) return "该物品没有主动效果";
  if(action.mode==="enemy" || action.mode==="ally") {
    if(!t || !c.alive(t) || (action.mode==="ally")!==(t.GetTeamNumber()===h.GetTeamNumber())) return "无效目标";
  }
  if(restoration[id]) return restore(id,c);
  if(troops[id]) return summon(id,c);
  if(buildings[id] || ["whwd","wswd","rwat","lure","gobm","skul"].includes(id)) return deploy(id,c,b);
  if(["dtsb","stwp","desc","spre","ssan","stel","amrc","dsum"].includes(id)) return travel(id,c);
  if(books[id]) {
    const [s,a,i,hp]=books[id];
    if(hp>0) {b.permanent.hp=(b.permanent.hp ?? 0)+hp;}
    else {
      h.ModifyStrength(s);h.ModifyAgility(a);h.ModifyIntellect(i);h.CalculateStatBonus(true);
    }
    c.fx(o,130,"light");
  } else if(id==="gold") award(h,250,ModifyGoldReason.UNSPECIFIED);
  else if(id==="lmbr") b.counters.wood=(b.counters.wood ?? 0)+250;
  else if(id==="texp" || id==="tgxp") {
    if(!h.AddExperience(id==="texp"?150:500,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0)) return "本次无法获得经验";
  } else if(id==="tkno") {
    const level=h.GetLevel();
    h.HeroLevelUp(true);
    if(h.GetLevel()===level) return "当前无法继续升级";
  } else if(id==="tret") {
    for(let i=0;i<4;i++) c.ready(i);
  } else if(id==="infs") {
    if(!legal(p)) return "该位置无法召唤";
    c.fx(p,250,"fire");
    for(const u of c.enemies(p,250)) {c.hit(u,50);c.buff(u,u.IsHero()?2:4,{stun:true},id);}
    const infernal=c.summon(p,180,98,5500,"golem");
    summonSkills(id,c,infernal,180);
    infernal.SetBaseDamageMax(144);
    infernal.SetBaseAttackTime(1.35);
    infernal.SetPhysicalArmorBaseValue(60);
    infernal.SetDayTimeVisionRange(1400);
    infernal.SetNightTimeVisionRange(800);
  } else if(id==="stpg") {
    const toy=c.summon(o,30,0,100,"spider");
    toy.SetAttackCapability(UnitAttackCapability.NO_ATTACK);
    toy.MoveToNPC(h);
  } else if(id==="will") {
    if(!t.IsRealHero() || t.IsIllusion()) return "请选择友方英雄";
    const settings={duration:60,outgoing_damage:-100,incoming_damage:100,bounty_base:0,bounty_growth:0};
    const [u]=CreateIllusions(h,t as Actor,settings,1,64,false,true);
    if(!u) return "无法复制目标";
    u.AddNewModifier(h,undefined,"modifier_kill",{duration:60});
    u.SetControllableByPlayer(playerOf(h),true);
  } else if(id==="tmsc") {
    if(!follower(h,t)) return "请选择自己的随从";
    if(h.GetHealth()>=h.GetMaxHealth()) return "生命已满";
    if(h.GetMana()<50) return "需要 50 法力";
    h.SetMana(h.GetMana()-50);
    c.heal(h,t.GetHealth());
    t.ForceKill(false);
  } else if(id==="ccmd" || id==="rreb" || id==="gvsm") return control(id,c);
  else if(id==="gsou") {
    if(!t.IsHero()) return "需要敌方英雄";
    c.buff(t,20,{stun:true,invulnerable:true},id);
    const m=effect(t,id),life=h.wtdLife;
    if(m) pulse(t,80,0.25,()=>{
      if(m.IsNull()) return false;
      if(!c.alive(h) || life!==h.wtdLife) {m.Destroy();return false;}
    });
  } else if(id==="pams") c.buff(h,15,{immune:true},id);
  else if(id==="pnvl" || id==="pnvu" || id==="pdiv") c.buff(h,id==="pdiv"?25:id==="pnvu"?15:7,{invulnerable:true},"pdiv");
  else if(id==="pinv" || id==="pgin") {
    breakLegacyInvisibility(h);
    c.buff(h,id==="pgin"?180:120,{invisible:true},"legacyInvisible");
  } else if(id==="pspd") c.buff(h,45,{move:60},id);
  else if(id==="vamp") {
    b.timed[id]={end:c.now+20,bonus:{damage:12,lifesteal:75}};
  } else if(id==="hbth") {
    c.buff(h,12,{speed:50,move:20,incoming:50},id);
  } else if(id==="spro" || id==="sror" || id==="shas" || id==="rspd") {
    for(const u of nearby(h,o,id==="sror"?500:id==="rspd"?1200:600)) {
      if(id==="spro") c.buff(u,30,{armor:2},id);
      else if(id==="sror") c.buff(u,45,{attack:u.GetAverageTrueAttackDamage(undefined)*0.25},id);
      else c.buff(u,id==="rspd"?60:10,{move:200},"shas");
    }
  } else if(id==="rsps") {
    for(const u of c.allies(o,1400)) {
      effect(u,id)?.Destroy();
      c.buff(u,-1,{},id);
    }
  } else if(id==="rspl") {
    const group=c.allies(o,1400) as Player[];
    if(group.length<2) return "附近需要另一名友方英雄";
    for(const u of group) {
      effect(u,id)?.Destroy();
      u.wtdLink=group;
      c.buff(u,75,{incoming:-50},id);
      pulse(u,75,1,()=>{
        if(u.wtdLink!==group) return false;
        const m=effect(u,id);
        if(!m || !group.some(v=>v!==u && c.alive(v) && v.wtdLink===group && effect(v,id)!==undefined)) {
          m?.Destroy();u.wtdLink=undefined;return false;
        }
      });
    }
  } else if(id==="wlsd") {
    effect(t,id)?.Destroy();
    c.buff(t,20.1,{},id);
    const m=effect(t,id);
    pulse(t,20,1,()=>{
      if(!IsValidEntity(h) || !m || m.IsNull()) return false;
      const pos=t.GetAbsOrigin();
      damageArea(h,pos,160,20);
      c.fx(pos,160,"storm");
    });
  } else if(id==="wcyc") t.AddNewModifier(h,undefined,"modifier_eul_cyclone",{duration:t.IsHero()?5.6:20});
  else if(id==="silk") c.buff(t,t.IsHero()?7:20,{root:true},id);
  else if(id==="shtm") {
    t.Purge(true,false,false,false,false);
    if(summoned(t)) c.hit(t,150);
    c.buff(t,t.IsHero()?5:15,{move:-80},id);
  } else if(id==="crdt") c.hit(t,250);
  else if(id==="thdm" || id==="wneu") chain(id,c);
  else if(id==="woms") {
    const amount=Math.min(t.GetMana(),50,h.GetMaxMana()-h.GetMana());
    if(amount<=0) return "无法窃取更多法力";
    t.SetMana(t.GetMana()-amount);
    h.GiveMana(amount);
  } else if(id==="ssil") {
    for(const u of c.enemies(p,225)) c.buff(u,u.IsHero()?6:12,{silence:true},id);
  } else if(id==="sfog") {
    const towers=nearby(h,p,300,UnitTargetTeam.ENEMY,UnitTargetType.BUILDING)
      .concat(c.enemies(p,300).filter(u=>u.GetUnitName()==="npc_wtd_ward"));
    if(towers.length===0) return "范围内没有敌方塔或守卫";
    for(const u of towers) c.buff(u,30,{disarm:true},id);
  } else if(id==="sbok") {
    const roll=RandomInt(1,3),enemy=c.enemies(o,800)[0];
    if(roll===1 && enemy) c.buff(enemy,5,{root:true},id);
    else if(roll===2) dispel(c,o,600,200);
    else return useLegacy("sror",c,b);
  } else if(id==="rdis") dispel(c,o,800,250);
  else if(id==="wneg" || id==="sneg") dispel(c,p,200,200);
  else if(id==="moon") GameRules.BeginNightstalkerNight(30);
  else if(id==="guvi") {
    for(const u of nearby(h,o,FIND_UNITS_EVERYWHERE)) if(u===h || follower(h,u))
      u.SetNightTimeVisionRange(Math.max(u.GetDayTimeVisionRange(),u.GetNightTimeVisionRange()));
  } else if(id==="dust") reveal(h,o,1000,20);
  else if(id==="gomn" || id==="pomn") {
    // 以每卷实际边界铺满视野。每块最长边 4000，半径 3000 可以覆盖四角。
    const x0=GetWorldMinX(),y0=GetWorldMinY(),width=GetWorldMaxX()-x0,height=GetWorldMaxY()-y0;
    const cols=Math.ceil(width/4000),rows=Math.ceil(height/4000);
    for(let i=0;i<cols;i++) for(let j=0;j<rows;j++)
      AddFOWViewer(h.GetTeamNumber(),Vector(x0+(i+.5)*width/cols,y0+(j+.5)*height/rows,0),3000,5,false);
  } else if(id==="crys") report(h,p);
  else if(id==="fgun") AddFOWViewer(h.GetTeamNumber(),p,1800,45,false);
  else if(id==="wshs") {
    effect(t,id)?.Destroy();
    c.buff(t,3600,{},id);
    const m=effect(t,id),team=h.GetTeamNumber();
    AddFOWViewer(team,p,650,1,false);
    pulse(t,7200,0.5,()=>{
      if(!m || m.IsNull()) return false;
      AddFOWViewer(team,t.GetAbsOrigin(),650,0.6,false);
    });
  } else if(id==="gfor") return fortify(c);
  else return "该物品没有主动效果";
}
