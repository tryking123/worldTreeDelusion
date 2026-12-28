import {warStats} from "../warStats";

// J6819–6902、6925–6931。普通到诛神内部下标为 0–6，离线生成的 KV 保持默认难七。
export const STORY_DIFFICULTY=6;
let difficultyIndex=STORY_DIFFICULTY;
export function setStoryDifficulty(index:number) {
  if(index>=0 && index<=6 && Math.floor(index)===index) difficultyIndex=index;
}
export function storyDifficulty() {return difficultyIndex;}
export function storyXpRate() {return 1+storyDifficulty()/5;}
export const STORY_XP=storyXpRate();

// A10G 的一级继承 AIae，二至七级取物编 Oae1 和 Oae2。
const attackSpeeds=[105,115,125,135,150,170,200];
// 弓箭手 A006、赵云心魔银枪、黄盖 A05S、魔神 A02U 与华雄自身的 A07J。
const extraHaste:Record<string,number>={e001:3,H00G:.66,O008:.5,nlrv:.15,N00R:.15};
function movePercent(difficulty:number) {return 110+10*difficulty;}
export function storyHaste(difficulty=storyDifficulty()) {return attackSpeeds[difficulty]/100;}
export function storyMoveFactor(difficulty=storyDifficulty()) {return movePercent(difficulty)/100;}

// J6863–6865 仅诛神给三支敌军设置 150% 生命让分。
function healthPercent(difficulty:number) {return difficulty===6?150:100;}

// ngz4 物编 200 生命、1 + 1d10 攻击、3 甲，不受 R005 影响。J28969–71 另计华雄力量。
export const bearLevel=14;
export function bearStats(strength:number,difficulty=storyDifficulty()) {
  const bonus=Math.floor(strength*30/100);
  return {
    hp:scaled(200,healthPercent(difficulty))+3*strength-200,
    min:2+bonus,max:11+bonus,armor:3,
    interval:1.5/storyHaste(difficulty),speed:Math.min(522,scaled(370,movePercent(difficulty)))
  };
}
type UnitData={
  level:number;hp:number;mana:number;mana0:number;regenHP:number;regenMana:number;
  min:number;max:number;damageUp:number;armor:number;armorUp:number;
  speed:number;range:number;acquire:number;cooldown:number;attackPoint:number;
  missileSpeed:number;sight:number;nightSight:number;r005:boolean;
};

// v2.04z4 UnitBalance、UnitWeapons、UnitUI。使用 HP 与出战等级，骰子已折算到上下限。
// hTower 为 n00C，hSwitch 为 DTlv。箭塔的经验奖励等级另算。
export const units:Record<string,UnitData>={
  H00G:{level:111,hp:0,mana:0,mana0:0,regenHP:0.25,regenMana:0.01,min:5,max:100,damageUp:0,armor:0,armorUp:0,speed:300,range:100,acquire:500,cooldown:1.22,attackPoint:0.35,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  n002:{level:1,hp:60,mana:0,mana0:0,regenHP:0,regenMana:0,min:0,max:0,damageUp:0,armor:0,armorUp:0,speed:0,range:0,acquire:0,cooldown:0,attackPoint:0,missileSpeed:0,sight:0,nightSight:0,r005:false},
  nshr:{level:1,hp:1200,mana:0,mana0:0,regenHP:0,regenMana:0,min:0,max:0,damageUp:0,armor:0,armorUp:2,speed:0,range:0,acquire:0,cooldown:0,attackPoint:0,missileSpeed:0,sight:900,nightSight:800,r005:false},
  nban:{level:2,hp:10,mana:0,mana0:0,regenHP:0.1,regenMana:0,min:2,max:2,damageUp:1,armor:0,armorUp:1,speed:270,range:100,acquire:200,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nbrg:{level:5,hp:25,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:5,max:8,damageUp:2,armor:5,armorUp:2,speed:270,range:500,acquire:600,cooldown:1.6,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  H00D:{level:10,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:1,max:3,damageUp:0,armor:1,armorUp:0,speed:270,range:100,acquire:500,cooldown:2.22,attackPoint:0.35,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  H00E:{level:10,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:1,max:6,damageUp:0,armor:1,armorUp:0,speed:270,range:100,acquire:500,cooldown:1,attackPoint:0.35,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  E000:{level:10,hp:1,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:1,max:4,damageUp:0,armor:2,armorUp:2,speed:270,range:600,acquire:600,cooldown:1.5,attackPoint:0.4,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  n00U:{level:22,hp:10,mana:0,mana0:0,regenHP:0.1,regenMana:0,min:2,max:2,damageUp:1,armor:0,armorUp:1,speed:350,range:100,acquire:200,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  n00V:{level:22,hp:25,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:5,max:8,damageUp:2,armor:5,armorUp:2,speed:350,range:500,acquire:600,cooldown:1.6,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  ngno:{level:8,hp:220,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:10,max:26,damageUp:8,armor:5,armorUp:2.5,speed:270,range:100,acquire:400,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nkob:{level:10,hp:280,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:12,max:33,damageUp:9,armor:6,armorUp:3,speed:270,range:100,acquire:400,cooldown:1.35,attackPoint:0.38,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nslh:{level:13,hp:160,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:9,max:21,damageUp:6,armor:100,armorUp:50,speed:270,range:400,acquire:500,cooldown:0.33,attackPoint:0.5,missileSpeed:500,sight:1400,nightSight:800,r005:true},
  N00J:{level:20,hp:1,mana:0,mana0:0,regenHP:0.5,regenMana:0.01,min:2,max:12,damageUp:0,armor:0,armorUp:0,speed:300,range:100,acquire:500,cooldown:1.25,attackPoint:0.8,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  nskg:{level:15,hp:400,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:21,max:51,damageUp:17,armor:8,armorUp:4,speed:270,range:90,acquire:500,cooldown:1.7,attackPoint:0.56,missileSpeed:0,sight:800,nightSight:600,r005:true},
  U001:{level:30,hp:1,mana:0,mana0:100,regenHP:0,regenMana:0.01,min:2,max:8,damageUp:0,armor:6,armorUp:0,speed:270,range:600,acquire:600,cooldown:1.9,attackPoint:0.46,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  nnsw:{level:28,hp:770,mana:200,mana0:200,regenHP:1,regenMana:0.5,min:51,max:75,damageUp:25,armor:8,armorUp:7,speed:270,range:600,acquire:700,cooldown:1.75,attackPoint:0.5,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  efon:{level:1,hp:4000,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:201,max:300,damageUp:100,armor:20,armorUp:8,speed:220,range:100,acquire:500,cooldown:1.1,attackPoint:0.467,missileSpeed:0,sight:1200,nightSight:800,r005:true},
  e00P:{level:100,hp:40000,mana:0,mana0:0,regenHP:200,regenMana:0,min:501,max:600,damageUp:250,armor:20,armorUp:8,speed:300,range:100,acquire:500,cooldown:1.1,attackPoint:0.467,missileSpeed:0,sight:1200,nightSight:800,r005:true},
  N00R:{level:25,hp:100,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:2,max:12,damageUp:0,armor:1,armorUp:0,speed:320,range:128,acquire:500,cooldown:1.45,attackPoint:0.3,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  O005:{level:35,hp:3000,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:1,max:50,damageUp:60,armor:1,armorUp:0,speed:350,range:128,acquire:500,cooldown:1.3,attackPoint:0.36,missileSpeed:0,sight:1800,nightSight:800,r005:true},
  h00J:{level:17,hp:500,mana:0,mana0:0,regenHP:10,regenMana:0,min:16,max:34,damageUp:10,armor:20,armorUp:8,speed:270,range:100,acquire:500,cooldown:1.4,attackPoint:0.5,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  e001:{level:19,hp:300,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:10,max:20,damageUp:4,armor:10,armorUp:4,speed:270,range:500,acquire:800,cooldown:1.5,attackPoint:0.72,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  o006:{level:21,hp:450,mana:0,mana0:0,regenHP:0.25,regenMana:0,min:21,max:49,damageUp:15,armor:15,armorUp:6,speed:270,range:100,acquire:500,cooldown:1.6,attackPoint:0.33,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nskf:{level:23,hp:600,mana:52,mana0:52,regenHP:0.5,regenMana:0.3,min:8,max:17,damageUp:5,armor:13,armorUp:5,speed:270,range:500,acquire:600,cooldown:1.6,attackPoint:0.7,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  u002:{level:25,hp:750,mana:100,mana0:100,regenHP:0.5,regenMana:0.5,min:18,max:42,damageUp:13,armor:17,armorUp:7,speed:240,range:500,acquire:500,cooldown:1.8,attackPoint:0.53,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  E002:{level:37,hp:1,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:1,max:10,damageUp:0,armor:0,armorUp:0,speed:300,range:600,acquire:650,cooldown:1.46,attackPoint:0.31,missileSpeed:1200,sight:1800,nightSight:800,r005:false},
  N009:{level:40,hp:1,mana:0,mana0:100,regenHP:2,regenMana:0.01,min:2,max:12,damageUp:0,armor:0,armorUp:0,speed:320,range:600,acquire:650,cooldown:1.1,attackPoint:0.7,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  H00K:{level:40,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:2,max:12,damageUp:0,armor:50,armorUp:0,speed:270,range:100,acquire:500,cooldown:2.2,attackPoint:0.433,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  H00L:{level:43,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:2,max:12,damageUp:0,armor:1,armorUp:0,speed:270,range:100,acquire:500,cooldown:2.22,attackPoint:0.35,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  H00M:{level:47,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:2,max:12,damageUp:0,armor:2,armorUp:0,speed:270,range:100,acquire:500,cooldown:1.2,attackPoint:0.433,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  U003:{level:50,hp:1,mana:0,mana0:100,regenHP:2,regenMana:0.01,min:2,max:12,damageUp:0,armor:0,armorUp:0,speed:270,range:600,acquire:600,cooldown:1.75,attackPoint:0.43,missileSpeed:1100,sight:1800,nightSight:800,r005:false},
  U008:{level:60,hp:1,mana:0,mana0:100,regenHP:2,regenMana:0.01,min:2,max:12,damageUp:0,armor:2,armorUp:0,speed:360,range:100,acquire:500,cooldown:1.23,attackPoint:0.56,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  hSwitch:{level:1,hp:500,mana:0,mana0:0,regenHP:0,regenMana:0,min:0,max:0,damageUp:0,armor:0,armorUp:0,speed:0,range:0,acquire:0,cooldown:0,attackPoint:0,missileSpeed:0,sight:0,nightSight:0,r005:false},
  hTower:{level:1,hp:500,mana:0,mana0:0,regenHP:0,regenMana:0,min:31,max:40,damageUp:8,armor:40,armorUp:16,speed:0,range:600,acquire:600,cooldown:1,attackPoint:0.3,missileSpeed:1200,sight:1900,nightSight:800,r005:true},
  hbsh:{level:32,hp:1000,mana:0,mana0:0,regenHP:0,regenMana:0,min:38,max:58,damageUp:21,armor:30,armorUp:12,speed:270,range:750,acquire:750,cooldown:2,attackPoint:0.3,missileSpeed:900,sight:1600,nightSight:1200,r005:true},
  H00V:{level:55,hp:1,mana:0,mana0:200,regenHP:0.25,regenMana:0.01,min:24,max:34,damageUp:0,armor:2,armorUp:0,speed:330,range:100,acquire:500,cooldown:1.25,attackPoint:0.433,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  e004:{level:1,hp:1300,mana:40,mana0:35,regenHP:0.5,regenMana:0,min:2,max:2,damageUp:0,armor:0,armorUp:0,speed:220,range:450,acquire:500,cooldown:1.35,attackPoint:0.467,missileSpeed:750,sight:1200,nightSight:800,r005:true},
  e005:{level:1,hp:5000,mana:99,mana0:99,regenHP:0.5,regenMana:0,min:2,max:2,damageUp:0,armor:0,armorUp:0,speed:220,range:450,acquire:500,cooldown:1.1,attackPoint:0.467,missileSpeed:750,sight:1200,nightSight:800,r005:true},
  ngrk:{level:35,hp:1000,mana:50,mana0:0,regenHP:0.5,regenMana:0.5,min:51,max:75,damageUp:25,armor:35,armorUp:17,speed:240,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nssp:{level:40,hp:1350,mana:40,mana0:0,regenHP:0.5,regenMana:0,min:27,max:39,damageUp:13,armor:30,armorUp:12,speed:270,range:600,acquire:600,cooldown:1.8,attackPoint:0.4,missileSpeed:1200,sight:1400,nightSight:800,r005:true},
  otbr:{level:45,hp:1800,mana:50,mana0:0,regenHP:0.25,regenMana:0.5,min:51,max:75,damageUp:25,armor:40,armorUp:16,speed:320,range:300,acquire:400,cooldown:1.6,attackPoint:0.6,missileSpeed:900,sight:1400,nightSight:1400,r005:true},
  nwen:{level:50,hp:3500,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:121,max:180,damageUp:60,armor:45,armorUp:18,speed:320,range:128,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ngh2:{level:60,hp:5000,mana:400,mana0:400,regenHP:0.5,regenMana:1,min:121,max:180,damageUp:60,armor:50,armorUp:20,speed:270,range:500,acquire:500,cooldown:1.2,attackPoint:0.56,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  ninf:{level:60,hp:5500,mana:130,mana0:0,regenHP:50,regenMana:0.5,min:98,max:144,damageUp:48,armor:60,armorUp:24,speed:320,range:100,acquire:500,cooldown:1.35,attackPoint:0.26,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nsbm:{level:80,hp:10000,mana:100,mana0:0,regenHP:100,regenMana:0.5,min:152,max:220,damageUp:75,armor:40,armorUp:16,speed:320,range:100,acquire:500,cooldown:1.35,attackPoint:0.5,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nbld:{level:100,hp:15000,mana:660,mana0:500,regenHP:150,regenMana:1.25,min:202,max:300,damageUp:100,armor:80,armorUp:32,speed:320,range:100,acquire:500,cooldown:1.35,attackPoint:0.5,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ntrd:{level:150,hp:30000,mana:600,mana0:600,regenHP:250,regenMana:1.5,min:222,max:330,damageUp:110,armor:200,armorUp:100,speed:270,range:128,acquire:500,cooldown:1.1,attackPoint:0.6,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nbzd:{level:150,hp:30000,mana:750,mana0:750,regenHP:250,regenMana:1,min:303,max:450,damageUp:150,armor:60,armorUp:24,speed:300,range:500,acquire:500,cooldown:1,attackPoint:0.94,missileSpeed:1500,sight:1400,nightSight:800,r005:true},
  nwwd:{level:150,hp:25000,mana:400,mana0:400,regenHP:250,regenMana:1,min:282,max:420,damageUp:140,armor:50,armorUp:20,speed:350,range:90,acquire:500,cooldown:0.85,attackPoint:0.33,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  hphx:{level:150,hp:25000,mana:400,mana0:400,regenHP:250,regenMana:2,min:202,max:300,damageUp:100,armor:40,armorUp:16,speed:320,range:600,acquire:600,cooldown:1.3,attackPoint:0.43,missileSpeed:1800,sight:1600,nightSight:900,r005:true},
  nlrv:{level:200,hp:35000,mana:600,mana0:300,regenHP:350,regenMana:1.5,min:402,max:600,damageUp:200,armor:0,armorUp:0,speed:320,range:600,acquire:650,cooldown:1,attackPoint:0.26,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  N01W:{level:15,hp:500,mana:0,mana0:0,regenHP:0.5,regenMana:0.01,min:2,max:12,damageUp:0,armor:0,armorUp:0,speed:300,range:100,acquire:500,cooldown:1.25,attackPoint:0.8,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  // 荆州第 6–11 波复用前章兵种。J6404–6445、32052–56，独立攻城首领出战时均为 100 级。
  hmil:{level:21,hp:693,mana:0,mana0:0,regenHP:0.25,regenMana:0,min:43,max:63,damageUp:21,armor:27,armorUp:11,speed:270,range:90,acquire:500,cooldown:1.2,attackPoint:0.39,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nmcf:{level:22,hp:792,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:45,max:66,damageUp:22,armor:28.6,armorUp:11.44,speed:270,range:100,acquire:500,cooldown:1.2,attackPoint:0.38,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ncim:{level:23,hp:713,mana:120,mana0:100,regenHP:0.5,regenMana:0.5,min:11,max:15,damageUp:5,armor:23,armorUp:9.2,speed:350,range:500,acquire:500,cooldown:1.6,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  orai:{level:24,hp:1008,mana:0,mana0:0,regenHP:0.25,regenMana:0,min:49,max:72,damageUp:24,armor:31.2,armorUp:12.48,speed:350,range:100,acquire:500,cooldown:1.4,attackPoint:0.5,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ndtp:{level:25,hp:875,mana:25,mana0:20,regenHP:0.5,regenMana:0.5,min:37,max:53,damageUp:17,armor:25,armorUp:10,speed:270,range:600,acquire:600,cooldown:1.7,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  nsc3:{level:26,hp:1248,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:53,max:78,damageUp:26,armor:33.8,armorUp:13.52,speed:270,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nhhr:{level:27,hp:1053,mana:108,mana0:100,regenHP:0.5,regenMana:1,min:51,max:51,damageUp:20,armor:27,armorUp:10.8,speed:270,range:600,acquire:600,cooldown:1.8,attackPoint:0.53,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  nomg:{level:28,hp:1512,mana:100,mana0:100,regenHP:0.5,regenMana:1,min:57,max:84,damageUp:28,armor:36.4,armorUp:14.56,speed:270,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nowb:{level:29,hp:1653,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:61,max:90,damageUp:30,armor:37.7,armorUp:15.08,speed:300,range:128,acquire:500,cooldown:1.1,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nane:{level:30,hp:1350,mana:100,mana0:50,regenHP:0.5,regenMana:0.5,min:43,max:68,damageUp:26,armor:30,armorUp:12,speed:270,range:500,acquire:600,cooldown:1.6,attackPoint:0.53,missileSpeed:1500,sight:1400,nightSight:800,r005:true},
  nfrb:{level:31,hp:2148,mana:100,mana0:100,regenHP:0.5,regenMana:1,min:71,max:105,damageUp:35,armor:40.3,armorUp:16.12,speed:320,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ehpr:{level:32,hp:1881,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:51,max:75,damageUp:25,armor:32,armorUp:12.8,speed:350,range:400,acquire:500,cooldown:1.1,attackPoint:0.633,missileSpeed:1500,sight:1600,nightSight:800,r005:true},
  nlpr:{level:33,hp:2846,mana:100,mana0:30,regenHP:0.5,regenMana:0.5,min:77,max:114,damageUp:38,armor:42.9,armorUp:17.16,speed:270,range:100,acquire:500,cooldown:1.35,attackPoint:0.38,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nsra:{level:34,hp:2342,mana:136,mana0:132,regenHP:0.5,regenMana:0.5,min:51,max:51,damageUp:20,armor:34,armorUp:13.6,speed:270,range:500,acquire:500,cooldown:1.8,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:900,r005:true},
  nrzt:{level:35,hp:3400,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:91,max:135,damageUp:45,armor:45.5,armorUp:18.2,speed:270,range:500,acquire:600,cooldown:1.6,attackPoint:0.6,missileSpeed:1500,sight:1400,nightSight:800,r005:true},
  nhrq:{level:36,hp:2565,mana:100,mana0:100,regenHP:0.5,regenMana:1,min:91,max:135,damageUp:45,armor:36,armorUp:14.4,speed:350,range:500,acquire:500,cooldown:1.5,attackPoint:0.35,missileSpeed:1000,sight:1400,nightSight:800,r005:true},
  nfel:{level:37,hp:4000,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:101,max:150,damageUp:50,armor:48.1,armorUp:19.24,speed:350,range:100,acquire:500,cooldown:1.35,attackPoint:0.4,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  hrif:{level:38,hp:3129,mana:0,mana0:0,regenHP:0.25,regenMana:0,min:61,max:90,damageUp:30,armor:38,armorUp:15.2,speed:270,range:750,acquire:750,cooldown:0.8,attackPoint:0.17,missileSpeed:1900,sight:1400,nightSight:800,r005:true},
  nsth:{level:39,hp:4750,mana:100,mana0:0,regenHP:1,regenMana:0.5,min:121,max:180,damageUp:60,armor:50.7,armorUp:20.28,speed:320,range:100,acquire:500,cooldown:1,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nrvi:{level:40,hp:4860,mana:0,mana0:0,regenHP:1,regenMana:0,min:131,max:205,damageUp:75,armor:52,armorUp:20.8,speed:270,range:128,acquire:500,cooldown:1.35,attackPoint:0.6,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nwzg:{level:41,hp:3845,mana:100,mana0:200,regenHP:0.5,regenMana:1,min:66,max:98,damageUp:33,armor:41,armorUp:16.4,speed:270,range:600,acquire:600,cooldown:1.8,attackPoint:0.55,missileSpeed:1200,sight:1400,nightSight:800,r005:true},
  emtg:{level:42,hp:6000,mana:0,mana0:0,regenHP:1.5,regenMana:0,min:252,max:380,damageUp:130,armor:0,armorUp:0,speed:270,range:128,acquire:500,cooldown:2.5,attackPoint:0.49,missileSpeed:0,sight:1200,nightSight:800,r005:true},
  narg:{level:43,hp:6666,mana:0,mana0:0,regenHP:0.5,regenMana:0,min:151,max:225,damageUp:75,armor:10000,armorUp:0,speed:240,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  ncnk:{level:44,hp:6500,mana:100,mana0:500,regenHP:1,regenMana:1.25,min:161,max:240,damageUp:80,armor:57.2,armorUp:22.88,speed:320,range:100,acquire:500,cooldown:1.35,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  otau:{level:45,hp:7200,mana:150,mana0:0,regenHP:0.25,regenMana:0,min:91,max:135,damageUp:45,armor:58.5,armorUp:23.4,speed:522,range:100,acquire:500,cooldown:0.5,attackPoint:0.467,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  even:{level:46,hp:6500,mana:0,mana0:0,regenHP:1.6,regenMana:0,min:101,max:150,damageUp:50,armor:46,armorUp:18.4,speed:270,range:450,acquire:500,cooldown:1.1,attackPoint:0.33,missileSpeed:1200,sight:1200,nightSight:800,r005:true},
  nubw:{level:47,hp:8000,mana:200,mana0:200,regenHP:0.5,regenMana:0.5,min:161,max:240,damageUp:80,armor:61.1,armorUp:24.44,speed:300,range:100,acquire:500,cooldown:0.9,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  nvdg:{level:48,hp:7000,mana:192,mana0:192,regenHP:1,regenMana:1,min:71,max:71,damageUp:35,armor:48,armorUp:19.2,speed:270,range:450,acquire:500,cooldown:1.6,attackPoint:0.3,missileSpeed:900,sight:1400,nightSight:800,r005:true},
  nfgu:{level:49,hp:9000,mana:200,mana0:0,regenHP:0.5,regenMana:0,min:252,max:380,damageUp:125,armor:63.7,armorUp:25.48,speed:270,range:100,acquire:500,cooldown:1.35,attackPoint:0.4,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  hkni:{level:50,hp:10000,mana:0,mana0:0,regenHP:0.25,regenMana:0,min:201,max:300,damageUp:100,armor:65,armorUp:26,speed:350,range:100,acquire:500,cooldown:0.88,attackPoint:0.3,missileSpeed:0,sight:1400,nightSight:800,r005:true},
  N00E:{level:100,hp:1,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:1,max:10,damageUp:0,armor:0,armorUp:0,speed:320,range:550,acquire:600,cooldown:1.2,attackPoint:0.5,missileSpeed:1300,sight:1800,nightSight:800,r005:false},
  O007:{level:100,hp:1,mana:0,mana0:100,regenHP:0.25,regenMana:0.01,min:2,max:2,damageUp:0,armor:0,armorUp:0,speed:320,range:600,acquire:600,cooldown:0.5,attackPoint:0.3,missileSpeed:900,sight:1800,nightSight:800,r005:false},
  O008:{level:100,hp:1,mana:0,mana0:100,regenHP:0,regenMana:0.01,min:1,max:10,damageUp:0,armor:1,armorUp:0,speed:330,range:128,acquire:500,cooldown:1.4,attackPoint:0.36,missileSpeed:0,sight:1800,nightSight:800,r005:false},
  U004:{level:100,hp:40000,mana:0,mana0:100,regenHP:1,regenMana:0.01,min:1,max:10,damageUp:0,armor:0,armorUp:0,speed:400,range:100,acquire:500,cooldown:1,attackPoint:0.55,missileSpeed:0,sight:1800,nightSight:800,r005:true},
  N00F:{level:100,hp:50000,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:1,max:10,damageUp:0,armor:1,armorUp:0,speed:450,range:128,acquire:500,cooldown:1.2,attackPoint:0.3,missileSpeed:0,sight:1800,nightSight:800,r005:true},
  E003:{level:100,hp:200000,mana:0,mana0:100,regenHP:0.5,regenMana:0.01,min:1,max:10,damageUp:0,armor:0,armorUp:0,speed:522,range:100,acquire:650,cooldown:0.9,attackPoint:0.3,missileSpeed:1200,sight:1800,nightSight:800,r005:true},
};

type Stat=[number,number];
type Growth={primary:"str"|"agi"|"int";str:Stat;agi:Stat;int:Stat};
const growth:Record<string,Growth>={
  // J39793–39801 手动覆盖三围，物编的每级成长不再参与。
  H00G:{primary:"agi",str:[2000,0],agi:[2000,0],int:[500,0]},
  H00D:{primary:"str",str:[1,4.5],agi:[1,1.5],int:[1,1.5]},
  H00E:{primary:"agi",str:[1,3.5],agi:[1,4],int:[1,1]},
  E000:{primary:"int",str:[1,4.5],agi:[1,1],int:[1,3]},
  N00J:{primary:"agi",str:[6,7],agi:[5,5],int:[14,0]},
  U001:{primary:"int",str:[7,7],agi:[4,4],int:[3,3]},
  N00R:{primary:"str",str:[7,8],agi:[3,3],int:[3,3]},
  O005:{primary:"str",str:[1,7],agi:[1,3],int:[1,2]},
  E002:{primary:"str",str:[1,10],agi:[1,5],int:[1,1]},
  N009:{primary:"agi",str:[1,7],agi:[1,6],int:[1,1]},
  H00K:{primary:"str",str:[1,11],agi:[1,2],int:[1,2]},
  H00L:{primary:"str",str:[1,16],agi:[1,3],int:[1,2]},
  H00M:{primary:"agi",str:[1,15],agi:[1,7],int:[1,5]},
  U003:{primary:"int",str:[1,15],agi:[1,2],int:[4,6.2]},
  U008:{primary:"agi",str:[1,13],agi:[1,10],int:[1,1]},
  H00V:{primary:"str",str:[1,12],agi:[1,8],int:[1,1]},
  N00E:{primary:"agi",str:[2,4],agi:[6,6],int:[2,2.5]},
  O007:{primary:"int",str:[13,20],agi:[40,40],int:[1,0]},
  O008:{primary:"int",str:[12,0],agi:[1,1],int:[20,20]},
  U004:{primary:"agi",str:[10,10],agi:[15,15],int:[2,2]},
  N00F:{primary:"int",str:[45,60],agi:[5,5],int:[20,20]},
  E003:{primary:"agi",str:[35,44],agi:[18,20],int:[10,10]},
};

// 按整百分数计算，避免 Lua 中 3.30 × 100 截断时差一点。离场与生成在原图走不同分支。
function scaled(value:number,percent:number) {return Math.floor(value*percent/100);}
// J54862–54881 直接覆盖年兽三围。首场 15 级，第二至四场加 100，第五至八场加 150，随后翻倍。
function nianBase(level:number) {
  const round=Math.floor(level/15);
  if(round<=4) return 50+100*(round-1);
  if(round<=8) return 350+150*(round-4);
  return 950*2**(round-8);
}
export function monsterStats(raw:string,players:number,bonusLevels=0,afterLeave=false,leaveLevels=bonusLevels,difficulty=storyDifficulty()) {
  const base=units[raw],hero=growth[raw];
  const n=Math.max(1,Math.min(4,players));
  // J6898、38775 初生和重生走乘法，J39508–11 离场仅重算存活中立英雄，人数与难度改为相加。
  const factor=afterLeave?75+25*n+40*difficulty:75+(25+10*difficulty)*n;
  const level=base.level+bonusLevels,tech=base.r005?difficulty:0;
  const structure=raw==="hTower" || raw==="hSwitch" || raw==="nshr";
  // J6779、28191、28386、29812、30601。先按等级取整原值，再逐项缩放。
  const grow=(stat:Stat)=>scaled(Math.floor(stat[0]+(level-1-(afterLeave?leaveLevels:0))*stat[1]),factor);
  const nian=raw==="N01W"?scaled(nianBase(level),factor):0;
  const str=hero!==undefined?grow(hero.str):nian,int=hero!==undefined?grow(hero.int):nian;
  // 赵云心魔的 A0GK 与龙胆亮银枪在难度缩放之后获得，银枪附带敏捷也计入普攻和破胆。
  const agi=(hero!==undefined?grow(hero.agi):nian)+(raw==="H00G"?200:0);
  let damage=tech*base.damageUp+warStats.damage*(hero!==undefined?(hero.primary==="str"?str:hero.primary==="agi"?agi:int):nian);
  let life=0;
  if(raw==="H00G") {life=30000;damage+=350;}
  // J27500–27506 的额外奖值不参与基础科技。J30407–30426 箭塔只加攻击。
  if(raw==="n00U" || raw==="n00V") {
    life=scaled(raw==="n00U"?1500:1200,factor);
    damage+=scaled(raw==="n00U"?60:80,factor);
  }
  if(raw==="hTower") damage+=7*(n-1);
  // R005 只升级具有该科技的类型。DTlv 是可破坏物，既不受让分也不受光环。
  const hp=scaled(scaled(base.hp,100+40*tech)+warStats.hp*str,raw==="hSwitch" || raw==="n002"?100:healthPercent(difficulty))+life;
  const mana=scaled(base.mana,100+40*tech)+warStats.mana*int;
  const haste=structure?1:storyHaste(difficulty)+(extraHaste[raw] ?? 0);
  return {level,hp,mana,str,agi,int,regenHP:base.regenHP+warStats.healthRegen*str,regenMana:base.regenMana+warStats.manaRegen*int,
    armor:base.armor+tech*base.armorUp+agi/warStats.agilityPerArmor,min:base.min+damage,max:base.max+damage,
    speed:structure?0:Math.min(522,scaled(base.speed,movePercent(difficulty))),interval:base.cooldown/(haste+agi/warStats.agilityPerDoubleSpeed)};
}
