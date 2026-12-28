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

type Loot={id:string;amount?:number};
// J6165–69、6221–6284 原物品表下标 16–20、135–138、72–87、88–106、107–134。
// 构建单位定义时也读取此模块，不能在模块初始化时加载游戏服务。
const equipment=[
  "I00Q I00S I00R I00K I003".split(" "),
  "I09S I09U I09V I09T".split(" "),
  "I03G I038 I03F I036 I03E I03L I03C I03K I03J I035 I03I I03H I03A I039 I03D I037".split(" "),
  "I03N I03P I03O I03M I03T I03U I03R I03V I03S I043 I044 I045 I042 I041 I03Z I03W I03Y I03X I040".split(" "),
  "I04U I04F I04R I04L I04T I04E I04Q I04M I04P I04A I04H I04B I046 I047 I04D I049 I04J I04O I04V I04X I04G I04S I04K I04W I04C I048 I04I I04N".split(" "),
];
const factors:Record<string,number>={N00E:2,O007:4,O008:8,U004:16,N00F:32,E003:64};
function prize(pool:number) {
  const choices=equipment[pool];
  return {id:choices[RandomInt(0,choices.length-1)]};
}

/** 在登记过的守城单位首次死亡时调用。amount 为补给数额，仅未拾取的补给在 120 秒后回收。 */
export function siegeLoot(raw:string):Loot[] {
  const drops:Loot[]=[];
  if(raw==="U001") {
    // J28554–28648 骷髅法王走早期首领掉落，35 级，额外符石单独判定。
    for(let i=0;i<9;i++) {
      const roll=RandomInt(1,9);
      if(roll<=3) drops.push({id:"I00B",amount:17});
      else if(roll<=5) drops.push({id:"I00E",amount:35});
      else if(roll<=7) drops.push({id:"I00D",amount:1});
      else if(roll===8) drops.push({id:"I00C",amount:1});
      else drops.push(prize(RandomInt(1,9)<=5?0:1));
    }
    if(RandomInt(1,4)===1) drops.push({id:RandomInt(1,2)===1?"I0DO":"I0DN"});
  }
  // J32737–32845 六名攻城首领各掷 16 次，金币、经验、种子、木材、装备各占 20%。
  const s=factors[raw];
  if(s!==undefined) for(let i=0;i<16;i++) {
    const roll=RandomInt(1,10);
    if(roll<=2) drops.push({id:"I00B",amount:s*50});
    else if(roll<=4) drops.push({id:"I00E",amount:s*10});
    else if(roll<=6) drops.push({id:"I00D",amount:5});
    else if(roll<=8) drops.push({id:"I00C",amount:s});
    else drops.push(prize(s<=4?2:s<=16?3:4));
  }
  return drops;
}
