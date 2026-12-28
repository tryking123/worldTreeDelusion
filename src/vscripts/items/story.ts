import {Actor,Combat,live} from "../combat";
import {award,playerOf} from "../playerHero";
import {exchange,idOf,Instance,inventory,labels,notify} from "./state";
import {invite} from "./invitations";
import {trialGear} from "./starting";
import {hunts,storyItems,unlockPrices} from "./contracts";
export {storyItems} from "./contracts";

type Contract={hero:Actor;id:string;left:Record<string,number>;targets:Target[];test:boolean};
type Target=CDOTA_BaseNPC & {wtdContract?:Contract;wtdSource?:string};
type Participant=Actor & {contracts?:Record<string,Contract>};
let base:CDOTA_BaseNPC|undefined,level=0,stoppedUntil=0,protectedUntil=0;
const army:Target[]=[];
const models:Record<string,string>={nban:"treant",nbrg:"spirit",ngno:"wolf",nkob:"spider",nslh:"dragon",
  nskg:"treant",U001:"spirit",n00U:"spirit",n00V:"golem",e00P:"treant",E003:"dragon"};

function practiceBase(h:Actor) {
  if(live(base)) return base;
  level=0;protectedUntil=0;
  const o=h.GetAbsOrigin();
  const target=CreateUnitByName("npc_wtd_ward",Vector(o.x-210,o.y,o.z),true,undefined,undefined,h.GetTeamNumber());
  target.SetOwner(h);
  target.SetBaseMaxHealth(4000);target.SetMaxHealth(4000);target.SetHealth(4000);
  target.SetBaseDamageMin(50);target.SetBaseDamageMax(50);
  base=target;
  // 只有本地工具的守城道具会创建这座测试据点。计时器随单位退出而结束。
  target.SetContextThink("wtd_siege",()=>{
    if(!live(target)) return undefined;
    if(GameRules.GetGameTime()<stoppedUntil) return 1;
    const p=target.GetAbsOrigin();
    const u=CreateUnitByName("npc_wtd_golem",Vector(p.x+650,p.y,p.z),true,undefined,undefined,DotaTeam.BADGUYS);
    u.SetBaseDamageMin(15);u.SetBaseDamageMax(15);
    u.AddNewModifier(target,undefined,"modifier_kill",{duration:35});
    u.MoveToTargetToAttack(target);
    army.push(u);
    while(army.length>0 && !live(army[0])) army.shift();
    return 12;
  },8);
  return target;
}

function spawnWave(q:Contract) {
  const h=q.hero;
  if(!live(h)) return;
  q.targets=q.targets.filter(live);
  const o=h.GetAbsOrigin();
  for(const code in q.left) {
    const existing=q.targets.filter(t=>t.wtdSource===code).length;
    for(let i=existing;i<q.left[code] && q.targets.length<4;i++) {
      const theta=q.targets.length*Math.PI*.5;
      const point=Vector(o.x+Math.cos(theta)*360,o.y+Math.sin(theta)*360,o.z);
      const u=CreateUnitByName("npc_wtd_"+models[code],point,true,undefined,undefined,DotaTeam.BADGUYS) as Target;
      u.wtdContract=q;u.wtdSource=code;
      const hp=hunts[q.id].challenge?2500:code==="U001"?1000:180;
      u.SetBaseMaxHealth(hp);u.SetMaxHealth(hp);u.SetHealth(hp);
      u.SetBaseDamageMin(5);u.SetBaseDamageMax(5);
      u.MoveToTargetToAttack(h);
      q.targets.push(u);
    }
  }
}
function finish(q:Contract) {
  const owner=q.hero as Participant;
  const contracts=owner.contracts;
  if(!contracts || contracts[q.id]!==q) return;
  delete contracts[q.id];
  const {xp,gold,challenge}=hunts[q.id];
  if(challenge) inventory(owner).counters["done"+q.id]=1;
  if(gold>0) award(owner,gold,ModifyGoldReason.UNSPECIFIED);
  if(xp>0) owner.AddExperience(xp,ModifyXpReason.TOME_OF_KNOWLEDGE,false,true,0);
  notify(owner,labels[q.id]+" · 完成"+(gold>0?"，金币 +"+gold+"，经验 +"+xp:""));
}

export function transferContracts(h:Participant,next:Participant) {
  next.contracts=h.contracts;
  if(base && live(base) && base.GetOwner()===h) base.SetOwner(next);
  if(!next.contracts) return;
  for(const id in next.contracts) {
    const q=next.contracts[id];
    q.hero=next;
    for(const t of q.targets) if(live(t)) t.MoveToTargetToAttack(next);
    if(q.test) next.SetContextThink("wtd_contract_"+id,()=>{
      if(next.contracts?.[id]!==q) return undefined;
      spawnWave(q);return 1;
    },.2);
  }
  h.contracts=undefined;
}

export function countContractKill(h:Participant,t:Target,killer:CDOTA_BaseNPC|undefined) {
  const code=t.wtdSource;
  if(!code || !killer || !h.contracts || t.GetTeamNumber()===h.GetTeamNumber()) return;
  if(killer!==h && killer.GetOwner()!==h) return;
  for(const id in h.contracts) {
    const q=h.contracts[id];
    if((q.test && q!==t.wtdContract) || (!q.test && t.wtdContract) || (q.left[code] ?? 0)<=0) continue;
    q.left[code]--;
    let left=0;
    for(const k in q.left) left+=q.left[k];
    if(left===0) finish(q);
    else if(left%5===0 || left<=2) notify(h,labels[id]+" · 剩余 "+left);
    break;
  }
}
export function clearScenarios(h:Participant) {
  if(h.contracts) for(const id in h.contracts) {
    const q=h.contracts[id];
    if(!q.test) continue;
    delete h.contracts[id];
    for(const t of q.targets) if(live(t)) UTIL_Remove(t);
  }
  if(base && !base.IsNull() && base.GetOwner()===h) {
    for(const u of army) if(live(u)) UTIL_Remove(u);
    UTIL_Remove(base);base=undefined;stoppedUntil=0;
  }
}

// 转生会更换英雄实体，信使按玩家归属查找，避免影响共用队伍的其他玩家。
function transport(h:Actor) {
  const team=h.GetTeamNumber(),pid=playerOf(h);
  const controller=PlayerResource.GetPlayer(pid);
  if(!controller) return;
  const count=PlayerResource.GetNumCouriersForTeam(team);
  for(let i=0;i<count;i++) {
    const courier=PlayerResource.GetNthCourierForTeam(i,team);
    if(courier && !courier.IsNull() && courier.GetPlayerOwnerID()===pid) return courier;
  }
  return controller.SpawnCourierAtPosition(h.GetAbsOrigin());
}

// 正式称号摊与本地试用品共享加成标记。称号本身不占行囊，转生沿用同一份背包数据。
export function enableTitle(h:Actor,id:string) {
  const b=inventory(h),n=b.counters;
  if(n[id]===1) return "该称号已生效";
  if(id==="I0DE") {
    const u=transport(h);
    if(!u || u.IsNull() || u.GetPlayerOwnerID()!==playerOf(h)) return "未找到自己的信使";
    if(!u.AddNewModifier(u,undefined,"modifier_wtd_transport",{})) return "信使未获得加速";
  }
  if(id==="I0DF") n.seed=(n.seed ?? 0)+50;
  if(id==="I0DK") award(h,396,ModifyGoldReason.UNSPECIFIED);
  if(id==="I0HQ") b.permanent.speed=(b.permanent.speed ?? 0)+50;
  n[id]=1;
}

export function useStory(h:Participant,item:Instance,id:string,index:number):string|undefined {
  const test=item.labOwner===playerOf(h) && (GameRules.IsCheatMode() || (IsInToolsMode() && !IsDedicatedServer()));
  if(storyItems[id].test && !test) return "此项仅用于本地模拟";
  if(index<0 || index>=6 || h.GetItemInSlot(index)!==item || idOf(item)!==id) return "物品已变动";
  const b=inventory(h),n=b.counters,now=GameRules.GetGameTime();
  const use=(output?:string)=>exchange(h,[index],output?[output]:[],undefined,0);
  if(id==="I09Y" || id==="I09Z" || id==="I0DL") return invite(h,item,id,index);
  // 平台道具只在本地工具测试品上生效。不会创建、购买或保存账号权益。
  if(unlockPrices[id] || ["I0CV","I0HT","I0D5","I0DJ","I0HH","I0DE","I0E1"].includes(id)) {
    const price=unlockPrices[id],access="own"+h.wtdId;
    const cost=id==="I0CV"?10:id==="I0HT"?20:id==="I0D5"?50:id==="I0DE"?30:id==="I0E1"?100:0;
    if(price && (n.rebirthPoints ?? 0)<price) return "模拟转生点不足，点测试补给";
    if(cost && (n.storyPoints ?? 0)<cost) return "模拟剧情点不足，点测试补给";
    if(id==="I0HH" && !n[access]) return "请先解锁本局角色";
    if((price && n[access]) || (id==="I0HH" && n["shared"+h.wtdId]) || (["I0DE","I0E1","I0DJ"].includes(id) && n[id])) return "本局已启用";
    let bonus:CDOTA_Buff|undefined;
    if(id==="I0DE") {
      const u=transport(h);
      if(!u || u.IsNull() || u.GetPlayerOwnerID()!==playerOf(h)) return "未找到自己的信使";
      const speed=u.GetBaseMoveSpeed(),before=u.GetMoveSpeedModifier(speed,false);
      bonus=u.AddNewModifier(u,undefined,"modifier_wtd_transport",{});
      if(!bonus) return "信使未获得加速";
      const after=u.GetMoveSpeedModifier(speed,false);
      if(b.audit) print("[WTD-TRANSPORT]",u.GetUnitName(),speed,before,after);
    }
    if(!use()) {bonus?.Destroy();return "物品已变动";}
    if(cost>0) n.storyPoints-=cost;
    if(price!==undefined) {n.rebirthPoints-=price;n[access]=1;}
    else if(id==="I0CV") n.escapes=0;
    else if(id==="I0HT") {n.speedRecord=0;n.challengeRecord=0;}
    else if(id==="I0D5") n.rebirthPoints=(n.rebirthPoints ?? 0)+50;
    else if(id==="I0DJ") {n[id]=1;n.vip=1;n[access]=1;n["trialGear"+h.wtdId]=1;}
    else if(id==="I0HH") {
      n["shared"+h.wtdId]=1;
      for(let i=0;i<4;i++) {
        const pid=i as PlayerID;
        if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==h.GetTeamNumber()) continue;
        const u=PlayerResource.GetSelectedHeroEntity(pid);
        if(live(u)) inventory(u).counters["shared"+h.wtdId]=1;
      }
    } else n[id]=1;
    notify(h,"本局模拟 · "+labels[id]+" · 剧情 "+(n.storyPoints ?? 0)+" / 转生 "+(n.rebirthPoints ?? 0));
    return;
  }
  if(hunts[id]) {
    const contracts=h.contracts ?? (h.contracts={});
    if(contracts[id]!==undefined || n["done"+id]===1) return "已经接受或完成本次挑战";
    if(!use(id==="I0B9"?"I04D":undefined)) return "物品已变动";
    const q:Contract={hero:h,id,left:{},targets:[],test};
    for(const [code,count] of hunts[id].units) q.left[code]=count;
    contracts[id]=q;
    if(test && !b.audit) h.SetContextThink("wtd_contract_"+id,()=>{
      if(contracts[id]!==q) return undefined;
      spawnWave(q);
      return 1;
    },.2);
    notify(h,"已接受 · "+labels[id]);
    return;
  }
  if(id==="I0HW" || id==="I0BF" || id==="I0BG" || id==="I0EM") {
    const hero=h.wtdId ?? "",gear=trialGear[hero],key="trialGear"+hero;
    if(id==="I0EM") {
      if(!gear) return "仅吉尔加美什、妖精公主、魔枪士和白玉京可启用";
      if(n.startingGear===1) return "开局已发放专属装备和符石";
      if(n.pack===1) return "本局已领取礼包，请在领取前启用";
      if(n[key]===1) return "本局已启用专属装备";
      if(!use()) return "物品已变动";
      n[key]=1;
      notify(h,"领取 I0BG 时将额外获得"+labels[gear[0]]+"和"+labels[gear[1]]);
      return;
    }
    if(id==="I0BF" && n.vip===1) return "本局体验资格已启用";
    if(id==="I0BG" && n.vip!==1) return "请先使用 I0BF 启用本局体验资格";
    if(id==="I0BG" && n.pack===1) return "本局已领取";
    if(id==="I0BG" && gear && n[key]===1 && n.startingGear!==1) {
      // 沿用凭证的测试归属，不赋予宝箱来源。整批交付后才能结算额外收益。
      if(!exchange(h,[index],["I0BH",gear[0],gear[1]],undefined,0)) return "礼包未领取，请确认主栏和背包还有两个空格";
    } else if(!use(id==="I0BG"?"I0BH":id==="I0HW"?"I09Q":undefined)) return "物品已变动";
    if(id==="I0BF") n.vip=1;
    else if(id==="I0HW") n.wood=(n.wood ?? 0)+1;
    else {
      n.pack=1;n.seed=(n.seed ?? 0)+100;
      b.permanent.xpPct=(b.permanent.xpPct ?? 0)+30;
      b.permanent.goldPct=(b.permanent.goldPct ?? 0)+20;
      b.permanent.respawnReduction=(b.permanent.respawnReduction ?? 0)+3;
    }
    notify(h,"本局试用 · "+labels[id]+"，未扣平台积分");
    return;
  }
  const fort=practiceBase(h);
  if(id==="I084" && level>=30) return "模拟基地已满级";
  if(id==="I096" && protectedUntil>now) return "基地正在保护中";
  if(id==="I089" && stoppedUntil>now) return "后续波次已暂停";
  if(!use()) return "物品已变动";
  if(id==="I084") {
    level++;
    const hp=fort.GetMaxHealth()+500;
    fort.SetBaseMaxHealth(hp);fort.SetMaxHealth(hp);fort.SetHealth(Math.min(hp,fort.GetHealth()+500));
    fort.SetPhysicalArmorBaseValue(fort.GetPhysicalArmorBaseValue()+3);
    fort.SetBaseHealthRegen(fort.GetBaseHealthRegen()+5);
    notify(h,"模拟基地 · "+level+"/30 级");
  } else if(id==="I096") {
    protectedUntil=now+30;
    new Combat(h,h.GetAbilityByIndex(0)!).buff(fort,30,{invulnerable:true},"siege");
    notify(h,"模拟基地已获得 30 秒保护");
  } else {
    stoppedUntil=now+180;
    notify(h,"后续模拟攻城波次已暂停 180 秒");
  }
}
