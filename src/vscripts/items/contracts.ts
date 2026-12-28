// 合作模式里的委托按接受者独立计数。测试品在附近生成替身，正式事件可按原单位编号登记击杀。
export type Hunt={units:[string,number][],gold:number,xp:number,challenge?:boolean};
export const hunts:Record<string,Hunt>={
  I09B:{units:[["nban",20]],xp:40,gold:30},I09C:{units:[["nbrg",20]],xp:60,gold:40},
  I09E:{units:[["ngno",20]],xp:100,gold:80},I09F:{units:[["nkob",20]],xp:120,gold:100},
  I09G:{units:[["nslh",20]],xp:160,gold:140},I09H:{units:[["nskg",15],["U001",1]],xp:200,gold:180},
  I09D:{units:[["n00U",1],["n00V",1]],xp:0,gold:0,challenge:true},
  I0D2:{units:[["e00P",1]],xp:0,gold:0,challenge:true},
  I0B9:{units:[["E003",1]],xp:0,gold:0,challenge:true}
};
type Contract={desc:string;english:string;category:"任务"|"特殊";test?:boolean;mode?:"ally";range?:number};
export const storyItems:Record<string,Contract>={};
const targets:Record<string,[string,string]>={
  nban:["黄巾士兵","soldiers"],nbrg:["黄巾精英","elites"],ngno:["豺狼","gnolls"],nkob:["狗头人","kobolds"],
  nslh:["火蜥蜴","salamanders"],nskg:["骷髅战士","skeletons"],U001:["骷髅法王","skeleton king"],
  n00U:["邓茂","Deng Mao"],n00V:["程远志","Cheng Yuanzhi"],e00P:["树王","treant king"],E003:["卢瑟儿","final challenger"]
};
for(const id in hunts) {
  const {units,xp,gold}=hunts[id];
  const cn=units.map(([code,n])=>targets[code][0]+" × "+n).join("、");
  const en=units.map(([code,n])=>targets[code][1]+" × "+n).join(", ");
  storyItems[id]={category:"任务",desc:"讨伐 "+cn+"。"+(xp>0?"完成后获得 "+xp+" 经验和 "+gold+" 金币。":"")+
    (id==="I0B9"?"同时获得焚寂。":"")+"本地测试时分批生成替身，仅计本人和随从击杀。",
    english:"Defeat "+en+". "+(xp>0?"Earn "+xp+" XP and "+gold+" gold. ":"")+
      (id==="I0B9"?"Receive the sword. ":"")+"Local testing uses practice targets. Only your kills and your summons' kills count."};
}
function local(id:string,desc:string,english:string,base=false) {
  storyItems[id]={category:base?"任务":"特殊",test:true,desc:"本局测试。"+desc,english:"Practice only. "+english};
}
local("I084","升级模拟基地，生命 +500、护甲 +3、每秒回血 +5，最多 30 级。","Upgrade the practice base by 500 HP, 3 armor and 5 HP/s, up to level 30.",true);
local("I096","模拟基地无敌 30 秒。","Protect the practice base from damage for 30s.",true);
local("I089","暂停后续模拟攻城波次 180 秒，不会清除场上敌人。","Pause new practice siege waves for 180s. Existing enemies remain.",true);
local("I0BF","启用本局体验资格，之后使用 I0BG 领取礼包。无需付费。","Enable a trial for this match, then use I0BG to claim the pack. No payment.");
local("I0EM","旧礼包测试凭证。吉尔加美什、妖精公主、魔枪士和白玉京开局自动获得配套武器与符石，已发放后不能再次领取。","Legacy pack test. Gilgamesh, Fairy Princess, Magic Lancer and Bai Yujing receive their weapon and rune at match start. No duplicate grant.");
local("I0BG","先用 I0BF，再领取礼包和 100 种子。击杀经验 +30%、击杀金币 +20%、复活缩短 3 秒。每局一次，不补发开局物品。","Use I0BF first. Claim a pack, 100 seeds, +30% kill XP, +20% kill gold and 3s faster respawn once per match. Starting items cannot be reclaimed.");
local("I0HW","领取 1 木材和 1 爆竹。不扣平台积分。","Receive 1 wood and a firecracker without platform points.");

// 心魔证明为绑定交付品，无单独施放动作。其余剧情物品在已校验的主英雄上使用。
storyItems.I08C={category:"任务",desc:"消耗心魔证明、5000金、50木和30/50/100/150/200/300种子。需100/103/106/109/111/111级。回到1级，永久全属性+100。",english:"Rebirth at level 100/103/106/109/111/111. Costs a personal proof, 5000 gold, 50 wood and 30/50/100/150/200/300 seeds. Return to level 1 with +100 all stats."};
storyItems.I0BK={category:"任务",desc:"至少三转且111级。携带本人心魔证明，依次点击接受任务、归还装备、承受木桩攻击10秒、20秒内消灭8个幻象。",english:"At level 111 after three rebirths, present your proof, return a relic, endure attacks for 10s and defeat eight copies in 20s. Use again for each step."};
storyItems.I09L={category:"任务",desc:"转生前需基础力量100、智力50。继承修罗的四个技能，保留经验、道具和永久成长。",english:"Before rebirth, with 100 base strength and 50 base intellect, become Asura. Keeps XP, inventory and permanent growth."};
storyItems.I09Y={category:"任务",mode:"ally",range:1200,
  desc:"指定一名队友发起个人决斗。对方在30秒内点击接受即可，无需自备邀请函。双方进入比武场，每人3条命。开战时只消耗发起人的1封邀请函。",
  english:"Target an ally to challenge them to a duel. They have 30s to click Accept and need no invitation of their own. Each fighter has 3 lives. Only the challenger spends one invitation when the duel starts."};
storyItems.I09Z={category:"任务",mode:"ally",range:1200,
  desc:"指定一名队友发起团队竞技。对方在30秒内点击接受，双方分任红蓝队长。其他玩家有10秒选队。每人3条命。开战时只消耗发起人的1封邀请函，其他人无需自备。",
  english:"Target an ally for a team match. They have 30s to click Accept. You lead red and they lead blue. Other players have 10s to choose a side. Each fighter has 3 lives. Only the challenger needs an invitation and spends one when the match starts."};
storyItems.I0DL={category:"任务",mode:"ally",range:1200,
  desc:"向一名队友发出结缘邀请。对方在30秒内用同一道具回选你即可接受，结缘成功后双方各消耗1件。",
  english:"Invite an ally to form a bond. They have 30s to use the same item on you. Each player spends one item when the bond is formed."};
local("I0DE","消耗30模拟剧情点，使自己的信使移动速度增加200。本局没有信使时会在身边创建一只。","Spend 30 trial story points to grant your courier +200 speed. Creates one if needed.",true);
local("I0E1","解除结缘的角色限制，消耗100模拟剧情点。","Spend 100 trial story points to remove the pairing restriction.",true);
local("I0CV","消耗10模拟剧情点清空本局逃跑记录。","Clear local abandonment records for 10 trial story points.");
local("I0HT","消耗20模拟剧情点清空本局速通和挑战成绩。","Reset local speedrun and challenge scores for 20 trial story points.");
local("I0D5","将50模拟剧情点兑换为50模拟转生点。","Convert 50 trial story points into 50 trial rebirth points.");
local("I0DJ","启用本局体验资格。可再领取 I0BG，不补发开局物品。","Enable this match's trial and claim I0BG. Starting items cannot be reclaimed.");
local("I0HH","共享本局已解锁的当前英雄给同队玩家。","Share this match’s locally unlocked hero with allies.");
export const unlockPrices:Record<string,number>={I0D3:50,I0D4:75,I0EL:100,I0HX:200,I0G4:300,I0E0:500};
for(const id in unlockPrices)
  local(id,"登记当前英雄的本局体验资格，花费"+unlockPrices[id]+"模拟转生点，不改变账号。","Register this hero locally for "+unlockPrices[id]+" trial rebirth points. No account changes.");
