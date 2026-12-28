// J6692 剧情模式从 5 开始计数，J31911–20、31950–93 每 150 秒开启一个周期。
// J32041–79 普通周期每秒三路各一名。独立首领占一个中路周期，不与同号普通波合并。
export const siegeInterval=150;
export const siegeTick=1;
export const siegeBatches=20;

export type SiegeWave={
  wave:number;raw:string;name:string;boss:boolean;skills:string[];
  heroName?:string;extra?:string;
};

// J6404–6445，顺序即周期顺序。技能来自 UnitAbilities，省去英雄物品栏 AInv。
// J32120–30 第 6 波最后一批后 1 秒，中路另出 35 级骷髅法王（原 U001 加 5 级）。
export const siegeWaves:SiegeWave[]=[
  {wave:6,raw:"nskg",name:"骷髅战士",boss:false,skills:[],extra:"U001"},
  {wave:7,raw:"h00J",name:"盾战士",boss:false,skills:["A03L"]},
  {wave:8,raw:"e001",name:"弓箭手",boss:false,skills:["A006","A03M"]},
  {wave:9,raw:"o006",name:"刀斧手",boss:false,skills:["A03N"]},
  {wave:10,raw:"nskf",name:"火焰弓箭手",boss:false,skills:["A03O"]},
  {wave:11,raw:"u002",name:"死灵法",boss:false,skills:["A03J"]},
  {wave:12,raw:"hmil",name:"民兵",boss:false,skills:[]},
  {wave:13,raw:"nmcf",name:"小鱼人",boss:false,skills:[]},
  {wave:14,raw:"ncim",name:"半人马刺客",boss:false,skills:["A03O"]},
  {wave:15,raw:"orai",name:"掠夺者",boss:false,skills:["Aens"]},
  {wave:16,raw:"ndtp",name:"黑魔影子牧师",boss:false,skills:["Anh1"]},
  {wave:16,raw:"N00E",name:"水人",boss:true,skills:["A0FX"],heroName:"周泰"},
  {wave:17,raw:"nsc3",name:"蜘蛛螃蟹巨兽",boss:false,skills:[]},
  {wave:18,raw:"nhhr",name:"异教徒",boss:false,skills:["A066"]},
  {wave:19,raw:"nomg",name:"食人鬼魔法师",boss:false,skills:["ACbb"]},
  {wave:20,raw:"nowb",name:"迅猛野兽",boss:false,skills:[]},
  {wave:21,raw:"nane",name:"沙漠蝎子",boss:false,skills:["ACvs"]},
  {wave:21,raw:"O007",name:"暗影猎手",boss:true,skills:["A0HG"],heroName:"太史慈"},
  {wave:22,raw:"nfrb",name:"熊怪追踪者",boss:false,skills:["ACff"]},
  {wave:23,raw:"ehpr",name:"角鹰兽骑士",boss:false,skills:["A00W"]},
  {wave:24,raw:"nlpr",name:"巨虾",boss:false,skills:["ACf2"]},
  {wave:25,raw:"nsra",name:"风暴撕裂者巫师",boss:false,skills:["A067"]},
  {wave:26,raw:"nrzt",name:"豪猪",boss:false,skills:["ANth"]},
  {wave:26,raw:"O008",name:"潮汐猎人",boss:true,skills:["A0HC","A05S","A0FY"],heroName:"黄盖"},
  {wave:27,raw:"nhrq",name:"女妖女皇",boss:false,skills:["ACmf"]},
  {wave:28,raw:"nfel",name:"邪恶漫步者",boss:false,skills:["A068"]},
  {wave:29,raw:"hrif",name:"矮人火枪手",boss:false,skills:["A069"]},
  {wave:30,raw:"nsth",name:"赛特斯",boss:false,skills:["ACbl","ACua"]},
  {wave:31,raw:"nrvi",name:"冰之幽魂",boss:false,skills:["ACvp"]},
  {wave:31,raw:"U004",name:"血魔",boss:true,skills:["A0FZ"],heroName:"程普"},
  {wave:32,raw:"nwzg",name:"巫师变节者",boss:false,skills:["ACpu","ACls"]},
  {wave:33,raw:"emtg",name:"山岭巨人",boss:false,skills:["Assk"]},
  {wave:34,raw:"narg",name:"傀儡战士",boss:false,skills:[]},
  {wave:35,raw:"ncnk",name:"半人马可汗",boss:false,skills:["SCae","ACrn","Awrs"]},
  {wave:36,raw:"otau",name:"红牛魔",boss:false,skills:["Awar"]},
  {wave:36,raw:"N00F",name:"末日守卫",boss:true,skills:["A0G0"],heroName:"甘宁"},
  {wave:37,raw:"even",name:"复仇之魂",boss:false,skills:["Aakb"]},
  {wave:38,raw:"nubw",name:"黑暗舞者",boss:false,skills:["A03N","ACuf"]},
  {wave:39,raw:"nvdg",name:"虚无行者",boss:false,skills:["A06A"]},
  {wave:40,raw:"nfgu",name:"狂暴守卫",boss:false,skills:["Acht","A0GC","ACvp"]},
  {wave:41,raw:"hkni",name:"幻影刺客",boss:false,skills:["A06B"]},
  {wave:41,raw:"E003",name:"卢瑟儿",boss:true,skills:["A0G2","A0G1","A09C","A03S","A03R","A05O","A0EE","A0EM"],heroName:"幽鬼之身"},
];

// J32746–62、32815–28。补给系数和 udg_Wupin 的闭区间只看首领编号。
// J32045–56 的人数、难度乘区用于出战三围，不参与死亡掉落。
export const siegePrizes:Record<string,{factor:number;low:number;high:number}>={
  N00E:{factor:2,low:72,high:87},
  O007:{factor:4,low:72,high:87},
  O008:{factor:8,low:88,high:106},
  U004:{factor:16,low:88,high:106},
  N00F:{factor:32,low:107,high:134},
  E003:{factor:64,low:107,high:134},
};
