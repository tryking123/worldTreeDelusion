import {ascend,challengeHeart} from "../ascension";
import {healingWave} from "./procExtras";
import {Actor,Combat,abilityName,live} from "../combat";
import {award,balance,playerOf,spend} from "../playerHero";
import {actions,arrivalSpread,destinations,fruits,gates,lessons,potions,scrolls,titles} from "./actions";
import {gear,GearBonus} from "./gear";
import {runeStage} from "./growth";
import {legacy,legacySource,useLegacy} from "./legacy";
import {processItem,workshop} from "./workshop";
import {storyItems,useStory} from "./story";
import {buff,byName,exchange,idOf,Instance,inventory,labels,locate,notify} from "./state";

function gold(h:Actor,n:number) {award(h,n,ModifyGoldReason.UNSPECIFIED);}
function xp(h:Actor,n:number) {h.AddExperience(n,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);}
function base(h:Actor,s:number,a:number,i:number) {
  h.ModifyStrength(s);h.ModifyAgility(a);h.ModifyIntellect(i);
  h.CalculateStatBonus(true);
}

function craft(h:Actor,id:string,slot:number) {
  const slots:(string|undefined)[]=[],progress:number[]=[],source:number[]=[];
  for(let i=0;i<6;i++) {
    const item=h.GetItemInSlot(i) as Instance|undefined;
    slots[i]=idOf(item);
    progress[i]=item?.seal ?? 0;
    source[i]=item?.originTier ?? 0;
  }
  const r=processItem(id,slots,slot,{progress,source,bonus:!!inventory(h).counters.I0DH});
  if(!r || r.consume.length===0) return r?.message ?? "没有对应配方";
  const next=r.progressSlot!==undefined ? h.GetItemInSlot(r.progressSlot) as Instance:undefined;
  if(!exchange(h,r.consume,r.give,undefined,r.source)) return "请腾出足够的物品栏空间";
  if(next && r.progress!==undefined) next.seal=r.progress;
  notify(h,r.message+(r.give.length>0?" · "+r.give.map(k=>labels[k]).join("、"):""));
}

function firecracker(c:Combat,slot:number) {
  const h=c.h,b=inventory(h),r=RandomInt(1,70);
  if((b.counters.wood ?? 0)<1) return "开启需要 1 木材";
  const prizes:Record<number,string>={1:"I03C",2:"I0AG",3:"I04X",61:"I0DX",62:"I0DP",63:"I0DW",64:"I0DV",
    66:"I0HV",67:"I09M",68:"I09N",69:"I09O",70:"I09P"};
  if(r===4 && RandomInt(1,2)===1) prizes[4]="I04Y";
  if(r===65 && RandomInt(1,3)===1) prizes[65]="I0BS";
  const prize=prizes[r];
  if(!exchange(h,[slot],prize!==undefined?[prize]:[],undefined,prize==="I0AG"?9:0)) return "请检查物品栏";
  b.counters.wood--;
  const rewards:[string,GearBonus][]=[["力量 +3",{str:3}],["敏捷 +3",{agi:3}],["智力 +3",{int:3}],
    ["攻击 +5",{damage:5}],["生命 +50",{hp:50}],["法力 +10",{mana:10}],["护甲 +1",{armor:1}]];
  let result=labels[prize] ?? "未中奖";
  if(!prize && r>=5 && r<=60) {
    const [label,stat]=rewards[Math.floor((r-5)/8)];
    result=label;
    if(stat.str || stat.agi || stat.int) base(h,stat.str ?? 0,stat.agi ?? 0,stat.int ?? 0);
    else for(const k in stat) {
      const prop=k as keyof Omit<GearBonus,"procs">;
      b.permanent[prop]=(b.permanent[prop] ?? 0)+(stat[prop] ?? 0);
    }
  }
  notify(h,"爆竹 · "+result);
}

// 固定点被障碍覆盖时只在近处找落脚格。随机点优先在原传送区内抽取。
function destination(id:string,h:Actor) {
  const [x,y]=destinations[id],spread=arrivalSpread[id];
  for(let i=0;i<17;i++) {
    const radius=i<=8?64:128;
    const dx=spread!==undefined?(i===16?0:RandomInt(-spread[0],spread[0])):i===0?0:Math.cos(i*Math.PI/4)*radius;
    const dy=spread!==undefined?(i===16?0:RandomInt(-spread[1],spread[1])):i===0?0:Math.sin(i*Math.PI/4)*radius;
    const p=GetGroundPosition(Vector(x+dx,y+dy,0),h);
    if(!GridNav.IsBlocked(p) && GridNav.IsTraversable(p)) return p;
  }
}

const chapterXP=[2362,10762,26975,49517,148523,396359];
function consume(id:string,c:Combat,item:Instance):string|undefined {
  const h=c.h,b=inventory(h),n=b.counters;
  if(legacy[id]) return useLegacy(id,c,b);
  if(titles[id]) {
    if(n[id]) return "该称号已生效";
    n[id]=1;
    if(id==="I0DF") n.seed=(n.seed ?? 0)+50;
    if(id==="I0DK") gold(h,396);
    if(id==="I0HQ") b.permanent.speed=(b.permanent.speed ?? 0)+50;
  } else if(destinations[id]) {
    if(GetMapName()!=="wtd_east") return "此传送点仅存在于东卷";
    if(id==="I01M" && c.dist(c.o,Vector(5406,-12698,0))>620) return "请靠近五关渡口再渡海";
    const p=destination(id,h);
    if(!p) return "落点不可通行";
    if(id==="I08A" && h.GetLevel()<100) return "心魔挑战需要100级";
    FindClearSpaceForUnit(h,p,true);
    if(id==="I08A") {
      const err=challengeHeart(h);
      if(err) {FindClearSpaceForUnit(h,c.o,true);return err;}
    }
    h.Stop();
    PlayerResource.SetCameraTarget(playerOf(h),h);
    h.SetContextThink("wtd_arrive",()=>{PlayerResource.SetCameraTarget(playerOf(h),undefined);return undefined;},0.3);
  } else if(scrolls[id]) {
    if((b.nextRune ?? 0)>c.now) return "神符冷却中，剩余 "+Math.ceil(b.nextRune!-c.now)+" 秒";
    b.nextRune=c.now+180;
    buff(h,"shrine",180,scrolls[id][1]);
  } else if(potions[id]!==undefined) {
    if(potions[id]>0 && h.GetLevel()>potions[id]) return "已超过药水适用等级";
    b.xpPotions.push({end:c.now+180,multiplier:id==="I09X"?2.5:2});
  } else if(lessons[id]!==undefined) {
    const i=lessons[id];
    const skill=h.wtdId?h.FindAbilityByName(abilityName(h.wtdId,i)):undefined;
    if(!skill) return "本英雄没有对应技能，已保留技能书";
    if(skill.GetLevel()>0) return "本英雄当前已开放这档技能，无需重复学习";
    if(h.GetLevel()<gates[i]) return "需要 "+gates[i]+" 级";
    skill.SetLevel(1);
  } else if(fruits[id]) {
    const [s,a,i]=fruits[id],cost=Math.max(s,a,i);
    if((n.seed ?? 0)<cost) return "需要 "+cost+" 种子";
    if(h.GetBaseStrength()+s<1 || h.GetBaseAgility()+a<1 || h.GetBaseIntellect()+i<1) return "基础属性不足";
    n.seed-=cost;
    base(h,s,a,i);
  } else if(["I014","I015","I016","I0D7","I0D8","I0D9"].includes(id)) {
    const limit=n.I0DM===1?200:150;
    const times=Math.min(id.startsWith("I0D")?limit:1,limit-(n.mutant ?? 0),Math.floor((n.seed ?? 0)/10));
    if(times<=0) return "需要 10 种子且变异果实次数未满";
    const amount=RandomInt(1,3)*times;
    base(h,id==="I014"||id==="I0D7"?amount:0,id==="I015"||id==="I0D8"?amount:0,id==="I016"||id==="I0D9"?amount:0);
    n.mutant=(n.mutant ?? 0)+times;
    n.seed-=times*10;
  } else if(id==="I017" || id==="I0D6" || id==="I01G" || id==="I0DA" || id==="I0D0") {
    const fruit=id==="I017" || id==="I0D6";
    const times=id==="I0D6"?100:1;
    if(fruit && (n.attackFruit ?? 0)+times>100) return times===100?"已吃过攻击果实，无法整批使用":"攻击果实已达 100 颗上限";
    if(fruit && (n.seed ?? 0)<3*times) return "需要 "+3*times+" 种子";
    if(fruit) {n.attackFruit=(n.attackFruit ?? 0)+times;n.seed-=times*3;}
    // 果实已合并科技和负值攻击书的净效果，直接使用攻击书时只结算物编本身。
    h.SetBaseDamageMax(h.GetBaseDamageMax()+(id==="I0DA"?-200:id==="I0D0"?100:id==="I01G"?-2:2*times));
  } else if(id==="I00B" || id==="I00C" || id==="I00D" || id==="I00E") {
    const amount=Math.max(0,Math.floor(item.dropAmount ?? 1));
    for(const u of c.allies(c.o,1200) as Actor[]) {
      const resources=inventory(u).counters;
      if(id==="I00B") gold(u,amount);
      if(id==="I00C") resources.wood=(resources.wood ?? 0)+amount;
      if(id==="I00D") resources.seed=(resources.seed ?? 0)+amount;
      if(id==="I00E" && u.GetCurrentXP()<51490) xp(u,amount);
    }
  } else if(id==="I01H" || id==="I01I" || id==="I0BJ") {
    const qty=id==="I01H"?1:id==="I01I"?10:100;
    if((n.wood ?? 0)<qty) return "需要 "+qty+" 木材";
    n.wood-=qty;gold(h,100*qty);
  } else if(id==="I01J" || id==="I01K") {
    const qty=id==="I01J"?1:10;
    if(balance(h)<qty*110) return "需要 "+qty*110+" 金币";
    spend(h,qty*110,ModifyGoldReason.ABILITY_COST);n.wood=(n.wood ?? 0)+qty;
  } else if(id==="I095") {
    const chapter=Math.max(1,Math.min(chapterXP.length,n.chapter ?? 1));
    if(h.GetCurrentXP()<chapterXP[chapter-1]) xp(h,1100+100*(n.difficulty ?? 1));
    else gold(h,1000);
  }
  else if(id==="I09R") h.SetHealth(h.GetMaxHealth());
  else if(id==="I0IN") b.permanent.hp=(b.permanent.hp ?? 0)+250;
  else if(id==="I00H") {
    const shop=Entities.FindByName(undefined,"wtd_shop_c01");
    if(!shop || c.dist(c.o,shop.GetAbsOrigin())>320) return "请在常山整备点交付";
    gold(h,n.I0DD===1?45:35);xp(h,20);
    n.deliveries=(n.deliveries ?? 0)+1;
  } else return "此道具需要对应剧情";
}

function blink(id:string,c:Combat) {
  const distance=c.dist(c.o,c.p);
  if(distance<100) return "闪烁距离至少 100";
  const p=c.toward(c.o,c.p,Math.min(distance,actions[id].range!));
  c.move(c.h,p);
  const end=c.h.GetAbsOrigin();
  if(c.dist(c.o,end)<1) return "闪烁落点不可通行";
  if(["I0EN","I0FN","I0FY"].includes(id)) {
    c.heal(c.h,c.h.GetMaxHealth()/5);
    c.h.GiveMana(c.h.GetMaxMana()/5);
  } else if(!["I0EO","I0FM","I0FX","I0GE","I0GF","I0HC"].includes(id)) {
    for(const u of c.enemies(end,400)) c.buff(u,2,{stun:true},"blink");
    if(id==="I0HI" || id==="I0HS") c.h.GiveMana(c.h.GetMaxMana()*0.3);
  }
}

// 这些倍率按施放瞬间的面板取值。同组效果要等上轮属性从面板撤销后才能重新取值。
function boost(h:Actor,group:string,seconds:number,bonus:GearBonus) {
  if(inventory(h).timed[group]) return "同类强化仍在生效，请等待效果结束";
  buff(h,group,seconds,bonus);
}

function special(id:string,c:Combat,it:Instance):string|undefined {
  const h=c.h,b=inventory(h),all=h.GetStrength()+h.GetAgility()+h.GetIntellect(false);
  if(legacy[id]) return useLegacy(id,c,b);
  if(id==="I0IL") {
    const rank=it.ranks ?? 0,cost=500+1000*rank;
    if(!it.medal || rank>=15) return "纪念勋章已达到强化上限";
    if(balance(h)<cost) return "强化至 +"+(rank+1)+" 需要 "+cost+" 金币";
    spend(h,cost,ModifyGoldReason.ABILITY_COST);
    it.ranks=rank+1;
    it.medal.hpPct=it.ranks;
  } else if(id==="I00W") c.summon(c.o,70,c.ad*0.75,h.GetMaxHealth()/2,"spirit");
  else if(id==="I02M") c.t.AddNewModifier(h,it,"modifier_eul_cyclone",{duration:2.5});
  else if(id==="I02S") for(const t of c.enemies(c.p,500)) c.buff(t,4,{silence:true},"staff");
  else if(id==="I035") healingWave(c,c.t);
  else if(id==="I039") h.GiveMana(200);
  else if(id==="I04D") {
    buff(h,"berserk",10,{attackSpeed:150});
    c.repeat(10,1,()=>h.SetHealth(Math.max(1,h.GetHealth()-200)));
  } else if(id==="I04X" || id==="I05I") {
    c.clone(c.o,10,40);c.clone(c.o,10,40);
  } else if(id==="I0A0") c.repeat(3,0.1,i=>{
    const p=c.toward(c.o,c.p,300*i-200);
    c.fx(p,300,"light");
    c.aoe(p,300,all*5);
  });
  else if(id==="I0A1") c.aoe(c.p,450,all*5);
  else if(["I0BC","I0BD","I0BE","I0CZ"].includes(id)) {
    const t=c.t as Actor;
    c.buff(t,6,{immune:true},"shell");
    if(id!=="I0BC" && t.IsRealHero() && !t.IsIllusion()) buff(t,"shell",6,{str:222,agi:222,int:222});
    if(id==="I0BE" || id==="I0CZ") c.later(1,()=>{
      if(!live(t)) return;
      const total=t.IsRealHero()?t.GetStrength()+t.GetAgility()+t.GetIntellect(false):0;
      c.fx(c.p,550,"storm");
      c.aoe(c.p,550,total*4);
    });
  } else if(["I0CY","I0D1","I0FV","I0DY","I0FW","I0EF"].includes(id)) {
    if(id!=="I0EF") c.buff(c.t,5,{silence:true,mute:true},"judgment");
    if(id!=="I0CY") c.buff(c.t,2,{stun:true,armor:id==="I0DY" || id==="I0FW"?-1000:0},"freeze");
  } else if(id==="I0DN") c.buff(h,1.5,{invulnerable:true},"holyArmor");
  else if(id==="I0DR") c.later(0.15,()=>c.hit(c.t,h.GetMaxMana()*3));
  else if(id==="I0DU") {
    for(const u of c.enemies(c.o,300)) {c.hit(u,h.GetStrength()*5);c.buff(u,3,{move:-40,speed:-40},"quake");}
  } else if(id==="I0F2") return boost(h,"dragon",7,{damage:c.ad});
  else if(["I0F5","I0F6","I0HM","I0HN"].includes(id)) return boost(h,"moon",8,{str:h.GetStrength(),agi:h.GetAgility(),int:h.GetIntellect(false)});
  else if(["I0G0","I0G1","I0G2","I0G3"].includes(id)) buff(h,"frozen",7,{});
  else if(["I0GA","I0GB","I0GC","I0GD"].includes(id)) return boost(h,"sun",10,{damage:c.ad*2,armor:h.GetPhysicalArmorValue(false)*2,evasion:30});
  else if(["I0H1","I0H2","I0H3","I0H4"].includes(id)) return boost(h,"undying",7,{str:h.GetStrength()});
  else if(actions[id]?.mode==="point") return blink(id,c);
  else {
    if(it.souls===undefined || it.souls<=0) return "此武器尚未积攒击杀";
    const multiplier=id==="I0GH" || id==="I0H8"?0.15:id==="I0GI" || id==="I0H9"?0.5:1;
    const count=it.souls;
    it.souls=0;
    c.later(0.15,()=>{
      if(actions[id].mode==="enemy") c.hit(c.t,all*count);
      else c.aoe(c.o,600,all*count*multiplier);
    });
  }
}

export function cast(this:Instance) {
  if(!IsServer()) return;
  const h=this.GetCaster() as Actor,id=byName[this.GetAbilityName()];
  if(!id || !live(h) || !h.IsRealHero() || h.IsIllusion() || PlayerResource.GetSelectedHeroEntity(playerOf(h))!==h) return;
  const index=locate(h,this),b=inventory(h),g=gear[id],action=actions[id] ?? legacy[id];
  const deny=(message:string)=>{this.EndCooldown();notify(h,message,false);};
  if(index<0) return deny("请放入主物品栏");
  if(id==="I08C" || id==="I0BK" || id==="I09L") {
    const reason=ascend(h,index,id);
    if(reason) deny(reason);
    return;
  }
  if(storyItems[id]) {
    const reason=useStory(h,this,id,index);
    if(reason) deny(reason);
    return;
  }
  if(workshop[id]) {
    const reason=craft(h,id,index);
    if(reason) deny(reason);
    return;
  }
  if(g?.slot==="宠物" || g?.slot==="符石") {
    const slot=g.slot==="宠物"?"pet":"rune";
    const hasAction=action!==undefined && runeStage(id,this.kills)!==3;
    if(b[slot]!==this || !hasAction) {
      b[slot]=b[slot]===this?undefined:this;
      this.EndCooldown();
      notify(h,(b[slot]?"已启用 ":"已收回 ")+labels[id]+(hasAction?"，再次使用才会施放技能":""));
      return;
    }
  }
  if(id==="I0BH") {
    const i=b.counters.gift ?? 0;
    if(i>=4 || h.GetLevel()<[1,10,20,30][i]) return deny(i>=4?"本局已全部领取":"尚未达到下次领取等级");
    const prize=["I0BI","I0A5","I002","I0CX"][i];
    if(!exchange(h,i===3?[index]:[],[prize],this.labOwner)) return deny("请腾出一个空格");
    b.counters.gift=i+1;
    notify(h,"已领取 "+labels[prize]);
    return;
  }
  if(id==="I00G" || id==="I00I") {
    const well=Entities.FindByName(undefined,"wtd_c01_well");
    if(id==="I00G" && (!well || well.GetAbsOrigin().__sub(h.GetAbsOrigin()).Length2D()>320)) return deny("请前往取水岸");
    const prize=id==="I00G"?"I00H":"I00G";
    if(!exchange(h,[index],[prize])) return deny("物品栏已变动");
    notify(h,"收到 "+labels[prize]);return;
  }
  if(g && !b.active.some(a=>a.item===this)) return deny("同部位仅首件生效，请检查基础属性要求");
  const target=action?.mode && action.mode!=="point"?this.GetCursorTarget():h;
  if(!live(target) || (action?.mode!=="both" && (target.GetTeamNumber()===h.GetTeamNumber())!==(action?.mode!=="enemy"))) return deny("无效目标");
  // 末次使用会销毁物品。持续效果、定时伤害和召唤物使用英雄常驻技能作为来源。
  const source=legacy[id] && !action.keep ? legacySource(h) ?? this : this;
  const c=new Combat(h,source,target,0,action?.mode==="point"?this.GetCursorPosition():target.GetAbsOrigin());
  if(id==="I09Q") {
    const reason=firecracker(c,index);
    if(reason) deny(reason);
    return;
  }
  // 主动符石首次只切换装备，不消耗法力。失败返还本次施法消耗。
  const mana=actions[id]?.mana ?? 0;
  if(h.GetMana()<mana) return deny("法力不足，需要 "+mana+" 点法力");
  if(mana>0) h.SpendMana(mana,this);
  const reason=action?.keep?special(id,c,this):consume(id,c,this);
  if(reason) {
    if(mana>0) h.GiveMana(mana);
    return deny(reason);
  }
  c.fx(c.p,135,action?.mode==="enemy"?"storm":"heal");
  if(!action?.keep) {
    const left=this.GetCurrentCharges();
    if(left>1) this.SetCurrentCharges(left-1);
    else h.RemoveItem(this);
  }
  notify(h,id==="I0IL"?"纪念勋章 +"+this.ranks+" · 生命上限 +"+this.ranks+"%":"已使用 "+labels[id]);
}
