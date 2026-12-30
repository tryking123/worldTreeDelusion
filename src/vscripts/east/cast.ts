// 生成 KV 和服务器共用。一个角色可有多个摊位，交付、库存和路由按实例分开。
export type Character={id:string;raw:string;name:string;english:string;role:string;model:string;scale:number;
  anchor:string;dx:number;dy:number;yaw?:number;line:string;portrait:string;pin?:string};
export const cast:Character[]=[];
// 东卷与原图共用 XY。偏移量相对 east-points.csv 中的 Hammer 锚点，朝向用 JASS 的度数。
function place(id:string,raw:string,name:string,english:string,role:string,model:string,anchor:string,
               dx:number,dy:number,line:string,pin?:string,scale=1,yaw=270) {
  const portrait=model.includes("/")?"":model==="tuskarr"?"tusk":model==="witchdoctor"?"witch_doctor":
    model==="treant_protector"?"treant":model==="shopkeeper"?"":model;
  cast.push({id,raw,name,english,role,model:!model.includes("/")?"heroes/"+model+"/"+model:model,
    scale,anchor:"wtd_"+anchor,dx,dy,yaw,line,portrait:portrait!==""?"npc_dota_hero_"+portrait:"",pin});
}
const board="props_structures/xp_shrine/xp_shrine";
const guard="creeps/lane_creeps/creep_radiant_melee/radiant_melee";
const hunter="creeps/ice_biome/tuskfolk/tuskfolk001a_f";
const medicine="小瓶适用于三十级及以下，中瓶能用到六十级。喝下后三分钟内，杀敌的历练就能翻倍。";
const fruit="种子换果实，选好当场吃。三种变异果实共用本局限额。";
place("zhao","H00G","赵云","Zhao Yun","常山主将","huskar","c01_guide",.2,.1,"山下五条岔路都有黄巾军。先清掉士兵和精英各二十人，再回来报我。","story",1.12);
place("tuska","n000","图斯卡","Tuska","送水与补给","tuskarr","c01_west",0,0,"伤兵等着换药。沿西岸往北走，看见浅滩的水纹就能装水。满瓶带回我这里。","story",1,110);
place("shore","well","取水岸","Water's Edge","浅滩","props_gameplay/rune_water","c01_well",0,0,"带上图斯卡给的空瓶。想换称号，沿东北坡绕上高地，或点旁边的称号使者自动寻路。","story",1.4);
place("county","n00T","县榜","County Board","悬赏",board,"c01_patrol_01",1166,-111,"剿匪令按战果分批张榜。各自揭榜，同行者须在战场附近，回到这里领赏。","board",.5);
place("titleBank","n01H","称号使者","Title Keeper","剧情点换称号","invoker","shop_c01",0,0,"本局剧情点不写入账号。首次送水得 15 点，送满七瓶共 100 点。常山终报、击败吕布、秦琪、曹操各得 100 点。","shop");
place("scout","guide","巡路斥候","Scout","常山驿卒",guard,"shop_c01",206,-206,"顺坡往西南是图斯卡的渡口，取水岸在这儿西边。北边的称号使者可用本局剧情点兑换称号。");
// 两名引路渡夫站在 J5401–5402 触发区旁，避开双向落点。
place("ferry","north","北口渡夫","North Ferry","常山北口","kunkka","c01_exit",192,-48,"向赵将军报捷后，可从这里过河。上了对岸，还得沿路北上进城。","travel");
place("south","south","北岸渡夫","Return Ferry","北岸渡口","kunkka","c02_shore",-192,128,"往北走，过皇榜再进城。想回常山，就从这里渡回南岸。","travel",1,90);
// J4961、5260–5264、5307、5324。委托人在虎牢城内，城外保留皇榜和富商 nvil_0201。
place("imperial","n00W","皇榜","Imperial Board","悬赏",board,"c02_commission_01",1531,-852,"豺狼林、白骨坡、蜥蜴谷的委托陆续在此张榜。骷髅出没在白骨坡南面。","board",.57);
place("li","n001","李儒","Li Ru","虎牢城西","warlock","shop_c02",-1046,-62.1,"从南门出城，往西南走就是豺狼林。清掉成群的豺狼，再回城来找我。","story");
place("apprentice","n006","药剂师学徒","Apothecary","虎牢药铺","witchdoctor","shop_c02",0,0,"南门外往东南走，白骨坡上的狗头人带着药引。骨头凑齐十根，就够我熬这一锅了。","story");
place("seeds","n005","果实能力者","Seed Merchant","虎牢果摊","treant_protector","shop_c02",1856,768,"蜥蜴谷在城外西南的河边，背生巨角的才是领主。小蜥蜴不算。","story",.85);
place("rich","nvil","富商","Wealthy Trader","商路见闻","shopkeeper","c02_commission_02",-524.6,1478,"想靠顺手牵羊扬名？得先有村民的案卷。如今这条路上只剩我的商队了。",undefined,1,30.521);
place("hunter","n003","猎人图斯罗","Tusro","虎牢猎人",hunter,"shop_c02",-512,-1216,"往西北走，城里找李儒接委托。出南门，豺狼林东边的皇榜也有悬赏。","shop");
place("mercenary","n004","佣兵马里恩","Marion","佣兵商人","bounty_hunter","shop_c02",3136,-1472,"想穿过峡谷，得先把家伙备齐。");
place("hua","N00R","华雄","Hua Xiong","虎牢守将","beastmaster","c02_axe",.5,0,"想进后山亭？先替城里三位委托人解围，再来会我。","story",1.15,245.45);
place("dong","n002","董卓","Dong Zhuo","后山亭","brewmaster","c02_mirror",-.2,.1,"奉先的赤兔不见了。你若有本事，就替他把马找回来。",undefined,1,204.901);
place("lu","O005","吕布","Lu Bu","寻马","sven","c02_arena",-.3,.2,"赤兔在关南马场。它认得路，别走太快，带到我身边来。","story",1.17,0);
place("horse","h00I","赤兔","Red Hare","马场","courier/godhorse/godhorse","c02_steed",-.4,0,"赤兔扬起前蹄，朝虎牢关的方向长嘶。","story",1.8,68.47);
place("dragon","n007","冰龙","Ice Drake","渡海","courier/baby_winter_wyvern/baby_winter_wyvern_flying","c02_exit",0,0,"吕布伏诛之时，便是飞渡五关之日。","travel",1.7);
place("phoenix","n008","凤凰","Phoenix","返程","phoenix","c03_entry",-688,1168,"要回虎牢关？我送你去北岸渡口。");
place("gatekeeper","n00S","五关传送员","Gate Keeper","驿路","keeper_of_the_light","shop_c03",0,0,"往西北找守关兵。前一关守将落败后，才能雇马前往下一关。","travel",1,0);
// J5265、5275–5277 的四座店铺沿 y=-6144 排列，盘问由南侧 h00H_0261 触发（J29786）。
place("apprentice3","n006","药剂师学徒","Apothecary","五关药铺","witchdoctor","shop_c03",-1472,3392,medicine);
place("seeds3","n005","果实能力者","Seed Merchant","五关果摊","treant_protector","shop_c03",-1280,3392,fruit,undefined,.8);
place("hunter3","n00A","猎人图斯特","Tust","五关猎人",hunter,"shop_c03",-1088,3392,"凑齐高级技能书和宝箱，再去闯五关。","shop");
place("mercenary3","n00B","佣兵马里奥","Mario","五关佣兵","juggernaut","shop_c03",-896,3392,"第二关的两位守将，少一个都过不了关。");
place("guard","h00H","守关兵","Gate Sentry","关前盘问",guard,"c03_gate_01",1154.3,2345.4,"来者何人？没有通行手令，就得从我这五道关闯过去。","story",1.2,0);
place("guard2","h00H","守关兵","Gate Sentry","关前警戒",guard,"c03_gate_01",1157.1,2650.9,"往西依次是孔秀、韩福和孟坦、卞喜、王植、秦琪。",undefined,1.2,0);
place("dock","nshp","地精船坞","Shipyard","江东水路","props_structures/secretshop_asian001","shop_c04",0,0,"水深不能徒涉。你守住登船的地方，我来掌舵。","travel",.48);
// J30360、31184 的华佗和木牛流马各取当时的复活区中心，江东华佗只在剧情中出现。
place("doctor4","n00D","华佗","Hua Tuo","江东行医","witchdoctor","c04_entry",0,0,"东岸战事紧急。等荆州通路开放，到心魔场南面来找我问诊。");
place("pier","pier","水寨船夫","Fleet Ferryman","水寨渡口","kunkka","c04_exit",0,0,"水寨以北是曹操的坐舰，打通水路后便可往荆州。","travel");
place("city","haro","荆州主城","Jingzhou","城防与兑换","props_structures/radiant_tower001","c05_city",0,0,"三路兵马在城北汇合。城西有军需市集，城东可寻副本传送员。","story",.52);
place("donkey","nfbr","木牛流马","Wooden Ox","军需驮兽","courier/mech_donkey/mech_donkey","c05_entry",0,0,"木牌上刻着各路军需的去向。",undefined,1.6);
// 荆州集市 J4945–4959，以 n00P 军需商人为原点。
place("travel","n00G","副本传送","Expedition Guide","荆州驿站","chen","shop_c05",2976,128,"只送你本人。回程可向沿路驿使问路，或输入 -hc。","travel");
place("vault","n00I","宝箱专卖店","Magic Vault","宝箱与书","shopkeeper","shop_c05",-320,640,"四阶起要凭战绩进货。击败王植，最先开的是四阶。","shop");
place("medicine","n00H","药剂师大师","Master Apothecary","药剂","dazzle","shop_c05",1536,0,"想练得更快，先看看你现在能喝哪一瓶。",undefined,1,90);
place("seeds5","n005","果实能力者","Seed Merchant","荆州果摊","treant_protector","shop_c05",640,0,fruit,undefined,.8,90);
place("seedsPlus","n01G","果实能力者二世","Orchard Keeper","荆州果摊","enchantress","shop_c05",448,0,fruit);
place("supply","n00P","军需商人","Quartermaster","杂货","lina","shop_c05",0,0,"补给在我这儿，强化和合翼要去西边的地精实验室。",undefined,1,90);
place("lab","ngad","地精实验室","Workshop","工坊","tinker","shop_c05",-928,-64,"加工只用你主栏里的材料，请先核对摆放顺序。");
for(const [raw,tier,en,x,y,model] of [
  ["n00O","白品","Common",-256,0,"sniper"],["n00N","高级","Advanced",-512,0,"rattletrap"],
  ["n00K","稀有","Rare",-1024,448,"ogre_magi"],["n00L","罕见","Exceptional",-1024,704,"alchemist"],
  ["n00M","极品","Epic",-1024,1024,"rubick"]
] as const) place(raw,raw,tier+"装备店",en+" Gear","装备",model,"shop_c05",x,y,"这里是"+tier+"装备铺。主栏同部位只认第一件，买前先看属性要求。",undefined,1,y===0?90:0);
// J5274、5268。管理员和修罗使者在虎牢关，比武场仍在中央驿站。
place("manager","n00Y","战场管理员","Field Marshal","战场服务","omniknight","shop_c02",2368,-1472,"购买邀请函后对附近的队友使用，对方应战即可进入比武场。个人决斗与红蓝团队竞技均为三条命。","shop");
place("asura","n00X","修罗使者","Asura Envoy","职业继承","terrorblade","shop_c02",-2240,1856,"修罗一途不可回头。须在第一次转生前，基础力量达到一百，智力达到五十。","shop");
place("post","n00S","驿站传送员","Station Keeper","驿路","keeper_of_the_light","hub",252,13,"此处只通往你们已经抵达的章节。");
place("titles","n01H","称号使者","Title Keeper","剧情点换称号","invoker","hub",0,-229,"本局称号与取水岸旁的使者互通。兑换即获得加成，再次选择即可显示。换下称号仍保留加成。");
place("mind","mind","试炼守卫","Trial Keeper","心魔挑战","abaddon","trial_mind_entry",0,0,"心魔会化作你的模样。百级以后方可挑战，击败它可得本人的心魔证明。","story");
place("doctor","n00D","华佗","Hua Tuo","问诊与转职","witchdoctor","trial_huatuo",.4,-.3,"三转以后，带着自己的心魔证明来问诊。我要先验一件信物。",undefined,1,60);
place("temple","nshr","神殿碑文","Temple Inscription","神殿线索",board,"c05_temple",-206,-155,"先于骷髅法王击破东北侧神殿，可完成暗渡陈仓。神殿只掉落一次宝箱。",undefined,.43);

export type Foe={raw:string;name:string;english:string;model:string;scale:number;boss:boolean};
export const foes:Record<string,Foe>={};
function foe(raw:string,name:string,english:string,model:string,scale=1,boss=false) {
  foes[raw]={raw,name,english,model:model.includes("/")?model:"heroes/"+model+"/"+model,scale,boss};
}
const blade="creeps/lane_creeps/creep_bad_melee/creep_bad_melee";
const spear="creeps/lane_creeps/creep_bad_ranged/lane_dire_ranged";
const wild="creeps/neutral_creeps/";
foe("nban","黄巾士兵","Yellow Turban",blade);
foe("nbrg","黄巾精英","Yellow Turban Elite",spear,1.05);
foe("H00D","张梁","Zhang Liang","axe",1.1,true);
foe("H00G","赵云心魔","Zhao Yun's Inner Demon","huskar",1.3,true);
foe("H00E","张宝","Zhang Bao",wild+"n_creep_troll_dark_b/n_creep_troll_dark_b",1.25,true);
foe("E000","张角","Zhang Jiao","furion",1.12,true);
foe("n00U","邓茂","Deng Mao",blade+"_mega",1.3,true);
foe("n00V","程远志","Cheng Yuanzhi",spear+"_mega",1.3,true);
foe("ngno","豺狼","Gnoll",wild+"n_creep_gnoll/n_creep_gnoll");
foe("nkob","狗头人","Kobold",wild+"n_creep_kobold/kobold_a/n_creep_kobold_a",1.15);
foe("nslh","火蜥蜴","Salamander",wild+"n_creep_thunder_lizard/n_creep_thunder_lizard_small",.6);
foe("N00J","蜥蜴领主","Salamander Lord",wild+"n_creep_thunder_lizard/n_creep_thunder_lizard_big",.83,true);
foe("nskg","骷髅战士","Skeleton",wild+"n_creep_troll_skeleton/n_creep_skeleton_melee");
foe("U001","骷髅法王","Skeleton King","lich",1.1,true);
foe("nshr","神殿","Shrine","props_structures/dark_statue/dark_statue",.62);
foe("nnsw","娜迦海妖","Naga Siren","siren",.9);
foe("efon","树人","Treant","heroes/furion/treant");
foe("e00P","树王","Treant King","treant_protector",1.3,true);
foe("N00R","华雄","Hua Xiong","beastmaster",1.2,true);
foe("O005","吕布","Lu Bu","sven",1.3,true);
foe("n002","董卓","Dong Zhuo","brewmaster");
foe("h00J","盾战士","Shield Guard",blade);
foe("e001","弓箭手","Archer",spear,1);
foe("o006","刀斧手","Axeman",blade);
foe("nskf","火焰弓箭手","Fire Archer",spear+"_mega",1);
foe("u002","死灵法","Necromancer","necrolyte",.8);
foe("E002","孔秀","Kong Xiu","huskar",1.1,true);
foe("N009","韩福","Han Fu","heroes/drow/drow_base",1.1,true);
foe("H00K","孟坦","Meng Tan","dragon_knight",1.1,true);
foe("H00L","卞喜","Bian Xi","brewmaster",1.1,true);
foe("H00M","王植","Wang Zhi","omniknight",1.1,true);
foe("U003","秦琪","Qin Qi","warlock",1.1,true);
foe("U008","曹操","Cao Cao","kunkka",1.25,true);
export function eastUnit(raw:string,enemy=false) {return "npc_wtd_east_"+(enemy?"foe_":"")+raw.toLowerCase();}

place("beach","landing","登陆接应使","Beach Pilot","江东浅滩","tidehunter","c04_switch",240,-80,"军营的防护罩开关在西岸，我送你去。毁掉开关后，记得把两岸和侧岛的箭塔都拆掉。");
place("eastBank","eastBank","西岸接应使","West Pilot","塔阵渡口","tidehunter","c04_tower_01",32,-352,"我能送你去东岸或侧岛。岛上有三座箭塔，别漏了。");
place("sideBank","eastBank","侧岛接应使","Island Pilot","侧岛渡口","tidehunter","c04_side",-416,-48,"沿长堤往西还有两座箭塔。清完这座岛，我送你回岸。");
place("bridge","hprt","前线栈桥","Gangplank","水寨捷径","props_structures/boat_dragonknight","c04_pier",0,0,"二十七座箭塔全部拔除后，便可直达水寨。",undefined,.43,90);
foe("hSwitch","军营开关","Camp Switch","props_gameplay/rune_point001",1.1);
foe("hTower","水寨箭塔","Watchtower","props_structures/dire_tower001",.46);
foe("hbsh","战舰","Warship","props_structures/boat_dragonknight",.24);
foe("H00V","夏侯恩","Xiahou En","juggernaut",1.12,true);
foe("e004","金钱怪","Gold Keeper",wild+"n_creep_kobold/kobold_b/n_creep_kobold_b");
foe("e005","果实妖","Orchard Sprite","heroes/furion/treant",1.25);

// 荆州野外五地。商店解锁只认这些登记的首领本体。
foe("ngrk","黑石傀儡","Basalt Golem",wild+"n_creep_golem_a/neutral_creep_golem_a",.76);
foe("nssp","毒液蜘蛛","Venom Spider","heroes/broodmother/spiderling",1.3);
foe("otbr","火焰蝙蝠","Fire Bat","heroes/batrider/batrider_mount",.85);
foe("nwen","冰之雪怪","Frost Giant","creeps/ice_biome/giant/ice_giant01",.75);
foe("ngh2","上古幽魂","Ancient Shade",wild+"n_creep_ghost_a/n_creep_ghost_a",1);
foe("ninf","地狱火","Infernal","heroes/warlock/warlock_demon",1.1,true);
foe("nsbm","血浴之母","Blood Matriarch","heroes/broodmother/broodmother_original",1.3,true);
foe("nbld","死亡骑士","Death Knight","abaddon",1.35,true);
foe("ntrd","玄武","Black Tortoise","courier/turtle_rider/turtle_rider",2.6,true);
foe("nbzd","青龙","Azure Dragon","heroes/dragon_knight/dragon_knight_dragon",1.1,true);
foe("nwwd","白虎","White Tiger","heroes/mirana/mount",1.4,true);
foe("hphx","朱雀","Vermilion Bird","phoenix",1.45,true);
foe("nlrv","魔神","Demon Lord","heroes/terrorblade/demon",1.3,true);
foe("N01W","双头年兽","Twin-Headed Nian","creeps/nian/nian_creep",1,true);

// 守城第 6–11 波沿用前四章的兵种。其余吴军和中路首领单独登记。
foe("hmil","民兵","Militia",blade,.88);
foe("nmcf","小鱼人","Murloc","slark",.88);
foe("ncim","半人马刺客","Centaur Assassin",wild+"n_creep_centaur_med/n_creep_centaur_med",.88);
foe("orai","掠夺者","Raider","chaos_knight",.88);
foe("ndtp","黑魔影子牧师","Shadow Priest","creeps/neutral_creeps/n_creep_forest_trolls/n_creep_forest_troll_high_priest",.88);
foe("nsc3","蜘蛛螃蟹巨兽","Spider Crab","slardar",.88);
foe("nhhr","异教徒","Heretic","warlock",.88);
foe("nomg","食人鬼魔法师","Ogre Mage","ogre_magi",.88);
foe("nowb","迅猛野兽","Wild Beast",wild+"n_creep_beast/n_creep_beast",.88);
foe("nane","沙漠蝎子","Scorpion","sand_king",.88);
foe("nfrb","熊怪追踪者","Furbolg Tracker","creeps/neutral_creeps/n_creep_furbolg/n_creep_furbolg_disrupter",.88);
foe("ehpr","角鹰兽骑士","Hippogryph Rider",wild+"n_creep_harpy_b/n_creep_harpy_b",.88);
foe("nlpr","巨虾","Giant Prawn",wild+"n_creep_dragonspawn_b/n_creep_dragonspawn_b",.88);
foe("nsra","风暴撕裂者巫师","Stormreaver","razor",.88);
foe("nrzt","豪猪","Quillboar","bristleback",.88);
foe("nhrq","女妖女皇","Harpy Queen",wild+"n_creep_harpy_a/n_creep_harpy_a",.88);
foe("nfel","邪恶漫步者","Fel Stalker",wild+"n_creep_dragonspawn_a/n_creep_dragonspawn_a",.88);
foe("hrif","矮人火枪手","Rifleman","sniper",.88);
foe("nsth","赛特斯","Satyr","dark_seer",.88);
foe("nrvi","冰之幽魂","Ice Revenant",wild+"n_creep_ghost_b/n_creep_ghost_b",.88);
foe("nwzg","巫师变节者","Renegade Wizard","lich",.88);
foe("emtg","山岭巨人","Mountain Giant",wild+"n_creep_golem_b/n_creep_golem_b",.88);
foe("narg","傀儡战士","War Golem","creeps/neutral_creeps/n_creep_golem_a/neutral_creep_golem_a",.88);
foe("ncnk","半人马可汗","Centaur Khan",wild+"n_creep_centaur_lrg/n_creep_centaur_lrg",.88);
foe("otau","红牛魔","Tauren Warrior","spirit_breaker",.88);
foe("even","复仇之魂","Vengeful Spirit","vengeful",.88);
foe("nubw","黑暗舞者","Dark Dancer","slark",.88);
foe("nvdg","虚无行者","Voidwalker","enigma",.88);
foe("nfgu","狂暴守卫","Fel Guard","axe",.88);
foe("hkni","幻影刺客","Phantom Assassin","phantom_assassin",.88);
foe("N00E","周泰 · 水人","Zhou Tai","morphling",1.4,true);
foe("O007","太史慈 · 暗影猎手","Taishi Ci","shadowshaman",1.4,true);
foe("O008","黄盖 · 潮汐猎人","Huang Gai","tidehunter",1.4,true);
foe("U004","程普 · 血魔","Cheng Pu","blood_seeker",1.4,true);
foe("N00F","甘宁 · 末日守卫","Gan Ning","doom",1.4,true);
foe("E003","幽鬼之身 · 卢瑟儿","Luther","spectre",1.4,true);
