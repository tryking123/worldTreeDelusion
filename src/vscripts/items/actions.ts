import type {GearBonus} from "./gear";

/** 装备主动与消耗物品的施法信息，构建 KV、测试面板和服务端共用。 */
export interface Action {
  desc:string;
  mode?:"point"|"enemy"|"ally"|"both";
  mana?:number;
  range?:number;
  keep?:boolean;
  cd?:number;
  category?:string;
  castPoint?:number;
}
export const actions:Record<string,Action>={};
function active(ids:string,desc:string,cd:number,mana=0,mode?:Action["mode"],range?:number,castPoint=0) {
  for(const id of ids.split(" ")) actions[id]={desc,mode,cd,mana,range,keep:true,castPoint};
}
active("I00W","召唤远程骷髅射手协战 70 秒。",70);
active("I02M","将敌人、友军或自身吹起 2.5 秒，期间无敌。",20,30,"both",600);
active("I02S","使落点 500 范围内的敌人沉默 4 秒。",20,10,"point",700);
active("I035","向友军释放医疗波，最多治疗 4 个单位。第一跳回复施法者法力上限的 50%，之后每跳减少首跳的 10%。",17,90,"ally",700);
active("I0IL","主栏或背包首枚生效。主动使用开局勋章领取 1 个爆竹和 1 木材，每人每局一次。领取后在行囊中强化，也可随时输入 -xz。每级增加 1% 生命上限，最多 15 级，每次消耗 500 + 当前等级 × 1000 金币。",.5);
// 原图 ItemData.slk 的 A0ZG 仅查看当前武器的熟练度，不额外发奖或增加击杀。
export const inspectWeapons="I0E7 I0E8 I0EC I0ED I0EP I0EQ I0EU I0EV I0EY I0EZ I0F3 I0F4 I0F8 I0F9 I0FC I0FD I0FI I0FJ I0FP I0FQ I0FT I0FU I0GL I0GM I0GP I0GQ I0HD I0HE I0HK I0HL".split(" ");
active(inspectWeapons.join(" "),"在主栏使用可查看本阶击杀进度和下一阶武器。",0);
active("I039","回复 200 法力。",50,10);
active("I04D","10 秒内攻速 +150，每秒失去 200 生命。",60,10);
active("I04X I05I","制造两个持续 10 秒的幻象，造成 40% 伤害，承受双倍伤害。",50,50);
active("I0A0","蓄力 3 秒，向前方连续释放三道剑气。每次对 300 范围造成五倍三围总和的伤害。",30,50,"point",700,3);
active("I0A1","蓄力 3 秒，向目标点 450 范围造成五倍三围总和的伤害。",30,50,"point",700,3);
active("I0BC","使自身或友方目标魔法免疫 6 秒。主栏放入无中生有可合成豪华版。穿齐贪婪三件套，持金不足 50 时在刷钱房开始刷金，累计收入和余额均满 20000 后再击杀一次可得无中生有。",30,10,"ally",500);
active("I0BD","使自身或友方目标魔法免疫 6 秒，英雄三围各 +222。主栏集齐龙鳞、龟壳、凤羽和虎爪，自动合成超级版。",30,10,"ally",500);
const starShell="使自身或友方目标魔法免疫 6 秒，英雄三围各 +222。1 秒后对目标原位置 550 范围内的敌人造成目标三围总和四倍的伤害。";
active("I0BE",starShell+"用龙晶成功解封 11 次可升至究极版。",30,10,"ally",500);
active("I0CZ",starShell+"主栏生效。聊天输入 -sd1500 设置推进速度（最低 1000），-sd 关闭推进。输入 -gd500 飞行（高度 300–1000），-gd 落地。仅限当前区域。",30,10,"ally",500);
active("I0CY","封锁目标技能和物品 5 秒。",50,10,"enemy",700);
active("I0D1 I0FV","封锁目标技能和物品 5 秒，并冻结 2 秒。",50,10,"enemy",700);
active("I0DY I0FW","封锁目标技能和物品 5 秒，冻结并削减 1000 护甲 2 秒。",50,10,"enemy",700);
active("I0EF","冻结目标 2 秒。",9,0,"enemy",600);
active("I0EO I0FM I0FX I0GE I0GF I0HC","闪烁到目标位置，距离 100 至 700。",20,20,"point",700);
active("I0HB","闪烁 100 至 700 距离，震晕周围 400 范围的敌人 2 秒。",20,20,"point",700);
active("I0HI I0HS","闪烁 100 至 700 距离，震晕周围 400 范围的敌人 2 秒，回复 30% 法力。",20,20,"point",700);
active("I0F5 I0F6 I0HM I0HN","三围翻倍 8 秒。",60,10);
active("I0G0 I0G1 I0G2 I0G3","7 秒内伤害会冻结目标 0.1 秒。",15,50);
active("I0G5 I0G6 I0G7 I0G8","消耗储存的灵魂，对目标造成灵魂数 × 三围总和的伤害。",15,10,"enemy",800);
active("I0GA I0GB I0GC I0GD","攻击与护甲 +200%，闪避 +30%，持续 10 秒。",30,10);
active("I0GH I0H8","消耗灵魂，对周围 600 范围造成灵魂数 × 三围总和 × 0.15 的伤害。",35,50);
active("I0GI I0H9","消耗灵魂，对周围 600 范围造成灵魂数 × 三围总和 × 0.5 的伤害。",35,50);
active("I0GJ I0HA","消耗灵魂，对周围 600 范围造成灵魂数 × 三围总和的伤害。",35,50);
active("I0H1 I0H2 I0H3 I0H4","力量翻倍，生命不会低于 1，持续 7 秒。",100,10);
active("I0DN","无敌 1.5 秒。",15,25);
active("I0DR","造成三倍法力上限的伤害。",15,10,"enemy",800);
active("I0DU","对周围 300 范围的敌人造成五倍力量伤害，并降低 40% 移速和 40 攻速 3 秒。",12,15);
active("I0EN I0FN","闪烁 100 至 600 距离，回复 20% 生命和法力。",15,30,"point",600);
active("I0FY","闪烁 100 至 700 距离，回复 20% 生命和法力。",15,30,"point",700);
active("I0F2","攻击力提高 100%，持续 7 秒。",20,10);
active("I0G9 I0GK I0FZ I0H5 I0H6 I0HJ I0HO","闪烁 100 至 800 距离并震晕 400 范围内的敌人 2 秒。",15,30,"point",800);

export const scrolls:Record<string,[string,GearBonus]>={
  I018:["攻击 +30",{damage:30}],I019:["攻速 +30，移速 +70",{attackSpeed:30,speed:70}],
  I01A:["护甲 +10",{armor:10}],I01B:["每秒回血 +10",{regen:10}],
  I01C:["力量 +30",{str:30}],I01D:["敏捷 +30",{agi:30}],I01E:["智力 +30",{int:30}],
  I08Q:["力量 +60",{str:60}],I08R:["护甲 +20",{armor:20}],I08S:["攻击 +80",{damage:80}],
  I08T:["每秒回血 +20",{regen:20}],I08U:["敏捷 +60",{agi:60}],I08W:["法力 +100",{mana:100}],
  I08X:["智力 +60",{int:60}],I0BI:["移速 +550",{speed:550}]
};
export const fruits:Record<string,[number,number,number]>={
  I00Y:[1,0,-1],I00Z:[-1,1,0],I010:[0,-1,1],I011:[10,0,-10],I012:[-10,10,0],
  I013:[0,-10,10],I0BA:[0,10,-10],I0BB:[0,1,-1],I0DB:[10,-10,0],I0DC:[-10,0,10]
};
// 五关渡口的凤凰（J5267）。返程道具和试用入口共用这个位置。
export const fiveGatesFerry={x:3488,y:-8192};

// 东卷按原图坐标放置。传送区取原矩形中心，随机范围为两轴半径。
export const destinations:Record<string,[number,number,string]>={
  I07Z:[-7296,3872,"黑石谷"],I080:[-7296,6336,"血毒林"],I081:[-9088,8704,"燃烧岛"],
  I083:[-592,5376,"圣兽地"],I082:[-400,7840,"神魔冢"],
  I08Y:[5696,-5296,"常山"],I08Z:[8784,-2112,"骷髅地"],I092:[4400,-2464,"蜥蜴区"],
  I090:[1008,-6816,"第一关"],I091:[-1888,-8464,"第二关"],I093:[-6448,-8576,"第四关"],I094:[-9200,-7120,"第五关"],
  I097:[-1888,-8464,"第二关"],I098:[-4080,-8736,"第三关"],I099:[-6448,-8576,"第四关"],I09A:[-9200,-7120,"第五关"],
  I085:[-7632,-304,"刷钱房"],I086:[-7440,2832,"木头房"],I087:[-7568,1040,"种子房"],I088:[-7616,-1792,"练功房"],
  I01L:[4176,-9360,"五关东岸"],I01M:[1792,3664,"北岸渡口"],I08A:[-9104,-8416,"心魔场入口"]
};
export const arrivalSpread:Record<string,[number,number]>={
  I081:[256,128],I083:[112,160],I082:[176,128],I085:[176,240],I086:[176,112],I087:[112,208],
  I088:[192,224],I01L:[176,176],I01M:[96,112]
};
export const potions:Record<string,number>={I01F:30,I026:60,I08V:101,I09X:0};
export const lessons:Record<string,number>={I001:0,I002:1,I003:2,I000:3};
export const gates=[10,20,30,60];
export const bookSources=["常山赵云首报或图斯卡","虎牢猎人图斯罗","五关猎人图斯特","荆州宝箱专卖店"];
const single:Record<string,string>={
  I00B:"周围 1200 内友方英雄各获对应掉落量的金币，测试直发为 1。",I00C:"周围 1200 内友方英雄各获对应掉落量的木材，测试直发为 1。",
  I00D:"周围 1200 内友方英雄各获对应掉落量的种子，测试直发为 1。",I00E:"周围 1200 内经验低于 51490 的友方英雄各获对应掉落量的经验，测试直发为 1。",
  I017:"消耗 3 种子，最大攻击 +2。每局最多食用 100 颗。",I0D6:"需本局尚未吃过攻击果实。一次消耗 300 种子吃满 100 颗，最大攻击 +200。",
  I01G:"单独使用最大攻击 −2。",I0D0:"最大攻击 +100。",I0DA:"最大攻击 −200。单独使用会降低攻击，请谨慎。",
  I01H:"1 木材兑换 100 金币。",I01I:"10 木材兑换 1000 金币。",I0BJ:"100 木材兑换 10000 金币。",
  I01J:"110 金币兑换 1 木材。",I01K:"1100 金币兑换 10 木材。",
  I095:"经验未达章节上限时获得 1700 经验，否则获得 1000 金币。",I09R:"恢复全部生命。",I0IN:"本局生命上限 +250。",
  I09Q:"消耗 1 木材和 1 个爆竹抽奖，可能获得物品、永久属性或未中奖。木材不足时保留爆竹。",
  I00G:"带着自己领取的空瓶走到常山取水岸，自动装满海水。",
  I00I:"到常山西岸找图斯卡领空瓶，沿河向北取水。",
  I00H:"带着自己装满的水瓶靠近西岸图斯卡，自动交付，获得 35 金币和 20 经验。"
};
for(const id in single) actions[id]={desc:single[id]};
for(const id in scrolls) actions[id]={desc:scrolls[id][0]+"，持续 180 秒。神符共享冷却。"};
for(const id in destinations) actions[id]={category:"传送",desc:"东卷传送至"+destinations[id][2]+"。缺少落点时保留道具。"};
for(const id in potions) actions[id]={desc:"180 秒内击杀经验 ×"+(potions[id]?"2，限 "+potions[id]+" 级及以下。":"2.5。")};
for(const id in lessons) actions[id]={category:"技能书",desc:gates[lessons[id]]+" 级可学习第 "+(lessons[id]+1)+" 档技能，换键不改变档位。等级不足或已学会时保留书。可从"+bookSources[lessons[id]]+"获得。"};
for(const id in fruits) {
  const [s,a,i]=fruits[id],price=Math.max(s,a,i);
  actions[id]={desc:"消耗 "+price+" 种子。力量 "+s+"，敏捷 "+a+"，智力 "+i+"。"};
}
for(const id of ["I014","I015","I016","I0D7","I0D8","I0D9"]) actions[id]={
  desc:(id.startsWith("I0D")?"批量食用，整批共用一次随机点数。每颗":"单次")+"消耗 10 种子，对应属性 +1 至 3。三种变异果实共享 150 颗上限。"
};

actions.I01M.desc="在五关渡口附近使用，渡海至北岸渡口。";
actions.I09R.cd=3;
actions.I0BH={cd:3,desc:"开局自动获得本局 VIP 和 100 种子。击杀经验 +30%、击杀金币 +20%、复活缩短 3 秒。可在主栏或随身背包依次领取 1 级神速神符、10 级黯夜寒星、20 级中级技能书和 30 级炎之眷念。领完仍保留 VIP 权益。",keep:true};
export const titles:Record<string,string>={
  I0DD:"送水额外获得 10 金币",I0DF:"获得 50 种子",I0DG:"攻击建筑额外造成 200 伤害",
  I0DH:"提高一阶宝箱的寒星概率",I0DI:"复活时间减少 3 秒",I0DK:"获得 396 金币",
  I0DM:"变异果实上限增加 50",I0HQ:"移动速度增加 50"
};
for(const id in titles) actions[id]={desc:"本局试用称号，"+titles[id]+"。",category:"特殊"};
