import assert from "node:assert/strict";
import * as en from "./item-en.mjs";
import {warIcon} from "./war-art.mjs";

// 从执行表生成短说明。省去未设置字段，百分比与实际值分开显示。
const units={
  str:"力量 STR",agi:"敏捷 AGI",int:"智力 INT",damage:"攻击 Damage",hp:"生命 HP",mana:"法力 Mana",armor:"护甲 Armor",
  regen:"回血 HP/s",manaRegen:"回魔 Mana/s",speed:"移速 MS",attackSpeed:"攻速 AS",resist:"魔抗 Resist%",block:"物理格挡 Block",
  evasion:"闪避 Evasion%",crit:"暴击率 Crit%",critDamage:"暴击倍率 Critical%",lifesteal:"吸血 Lifesteal%",
  spellAmp:"技能增强 SpellAmp%",range:"射程 Range",manaRegenPct:"回魔 ManaRegen%",regenPct:"每秒回血 HPRegen%",
  hpPct:"生命 HP%",manaPct:"法力 Mana%",speedPct:"移速 MS%",baseDamagePct:"基础攻击 Attack%",outgoing:"伤害 Damage%",
  reduction:"减伤 Reduction%",spellLifesteal:"技能吸血 SpellDrain%",cleave:"分裂 Cleave%",blockChance:"格挡率 Block%",
  bash:"重击 Bash%",bashTime:"眩晕秒数 Stun(s)",bashDamage:"重击伤害 BashDamage",arrows:"箭数 Arrows",armorBreak:"破甲 Pierce",
  xpPct:"击杀经验 XP%",goldPct:"击杀金钱 Gold%",armorPct:"基础护甲 Armor%",armorPerStr:"每力量护甲 Armor/STR",
  hpPerLevel:"每级生命 HP/level",manaPerInt:"每智力法力 Mana/INT",damagePerMana:"每法力攻击 Damage/mana",
  damagePerStat:"每点三围攻击 Damage/stat",damagePerHp:"每生命攻击 Damage/HP",allPerLevel:"每级全属性 Stats/level",
  healAmp:"治疗增幅 Healing%",reflect:"反伤 Reflect%",bossDamage:"首领增伤 Boss%",ignoreArmor:"无视护甲 Pierce%",
  execute:"斩杀小怪 Execute%",killHeal:"击杀回血 Restore%",killHealChance:"回复概率 RestoreChance%",slow:"减速 Slow%",
  enemyAuraArmor:"敌方护甲 EnemyArmor",auraArmor:"护甲光环 ArmorAura",auraSpeed:"移速光环 SpeedAura%",auraAttackSpeed:"攻速光环 HasteAura",auraDamage:"攻击光环 DamageAura",
  auraDamagePct:"攻击光环 DamageAura%",auraRegen:"恢复光环 RegenAura",auraManaRegen:"回魔光环 ManaAura%",auraLifesteal:"吸血光环 DrainAura%",
  rangedReduction:"远程减伤 RangedBlock%",respawnReduction:"复活缩短秒数 RespawnReduction(s)",poisonAmp:"毒伤加成 Poison%",
  killStr:"击杀加力量 StrengthOnKill%",killAgi:"击杀加敏捷 AgilityOnKill%",killAll:"击杀加三围 StatsOnKill%",
  killRandom:"击杀加随机属性 RandomStat%",killAllEvery:"三围成长所需击杀 Kills/stat",
  lancerW:"魔枪士W概率 LancerW%",lancerE:"魔枪士E概率 LancerE%",hpPerRebirth:"每转生命 HP/rebirth",
  requireStr:"需要基础力量 RequiresSTR",requireAgi:"需要基础敏捷 RequiresAGI",requireInt:"需要基础智力 RequiresINT"
};
function stats(g,english=false) {
  const parts=[];
  for(const [k,unit] of Object.entries(units)) if(g[k]) {
    const [cn,eng]=unit.split(" ");
    parts.push((english?eng.replace("%",""):cn)+" "+(g[k]>0&&k!=="critDamage"&&!k.startsWith("require")?"+":"")+Number(g[k].toFixed(3))+(eng.endsWith("%")?"%":""));
  }
  for(const p of g.procs??[]) {
    const event={attack:["攻击","On hit"],damage:["造成伤害","On damage dealt"],spell:["施法","On cast"],hurt:["受击","On damage"],tick:["周期","Pulse"]}[p.on];
    const effects=[];
    for(const [k,txt] of Object.entries({damage:"伤害 Damage",str:"力量 STR",agi:"敏捷 AGI",int:"智力 INT",mana:"法力 Mana",hp:"生命 HP",attack:"攻击 ATK",gold:"持有金币折算伤害 DamageFromGold",targetHp:"目标生命 TargetHP",currentHp:"当前生命 CurrentHP",
      dealt:"本次伤害 DamageDealt",restore:"本次受伤回复 Restore",slow:"减速 Slow",disarm:"缴械 Disarm",knockback:"击退 Knockback",minDamage:"伤害门槛 Threshold",stun:"眩晕 Stun",healHp:"回复生命 RestoreHP",healMana:"法力转治疗 ManaToHP",heal:"吸血 Drain",poison:"每秒毒伤 Poison/s",bonusMana:"临时法力 ManaBonus",armorBreak:"破甲 Pierce",radius:"范围 Radius"})) {
      if(p[k]) effects.push(txt.split(" ")[+english]+" "+p[k]+(k==="stun"||k==="disarm"?"s":["damage","knockback","minDamage","radius","armorBreak","poison","bonusMana"].includes(k)?"":"%"));
    }
    if(p.purge) effects.push(english?"Purge":"驱散");
    if(p.healChain) effects.push((english?"Healing wave targets ":"治疗波目标 ")+p.healChain+(english?", -10% per jump":"，每跳减首跳的 10%"));
    if(p.rain) effects.push((english?"Arrows per wave ":"每轮箭数 ")+p.rain);
    if(p.weaken) effects.push((english?"Base damage -":"基础攻击降低 ")+p.weaken+"%");
    if(p.beams) effects.push((english?"Overlapping circles ":"沿射线判定圆数 ")+p.beams);
    if(p.startRadius) effects.push((english?"Initial radius ":"起始半径 ")+p.startRadius);
    if(p.line) effects.push((english?"Line ":"直线距离 ")+p.line);
    if(p.chain) effects.push((english?"Targets ":"连锁目标 ")+p.chain);
    if(p.pair) effects.push(english?"Combined roll":"双持概率相加");
    if(p.physical) effects.push(english?"Physical":"物理");
    if(p.centerSelf) effects.push(english?"Around you":"自身周围");
    if(p.single) effects.push(english?"Single target":"单体");
    if(p.duration) effects.push((english?"Duration ":"持续 ")+p.duration+"s");
    parts.push(event[+english]+(p.interval?" "+p.interval+"s":"")+(p.chance?" "+Number(p.chance.toFixed(2))+"%":"")+" · "+effects.join(" / "));
    if(p.hero && p.heroProc) parts.push(p.hero+" · "+stats({procs:[p.heroProc]},english));
  }
  return parts.join("  ");
}
const specials={
  afac:["攻击光环只对远程英雄生效。","Attack aura affects ranged heroes only."],
  sbch:["吸血光环只对近战英雄生效。","Lifesteal aura affects melee heroes only."],
  schl:["500 范围内非远古友军每秒恢复 2% 生命。","Restore 2% HP each second to non-ancient allies within 500."],
  odef:["普攻击杀或命中后 3 秒内击杀普通怪物，召唤黑暗奴仆 80 秒。","Summon a dark minion for 80s if a struck creep dies within 3s."],
  oslo:["命中普通单位、英雄、召唤物的减速概率分别为 15%、5%、35%。","Slow on hit against creeps, heroes and summons: 15%, 5%, 35%."],
  oli2:["命中普通单位、英雄、召唤物的净化概率分别为 35%、10%、35%。","Purge on hit against creeps, heroes and summons: 35%, 10%, 35%."],
  shcw:["命中普通单位、英雄、召唤物的净化概率分别为 35%、10%、35%。","Purge on hit against creeps, heroes and summons: 35%, 10%, 35%."],
  ankh:["阵亡 7 秒后复生，生命为 500。东卷在原地复生。消耗一件。","Revive after 7s with 500 HP, consuming one. In the Eastern Campaign, revive where you fell."],
  clsd:["夜间静止时隐身。","Invisible when stationary at night."],gemt:["显露 1100 范围的隐形敌人。","Reveals invisible enemies within 1100."],
  tels:["夜间视野 +800。","Night vision +800."],spsh:["抵挡一次指向性法术，冷却 40 秒。","Blocks one targeted spell every 40s."],
  I0IL:["三围各随机增加 5 至 20。击杀有 20% 概率使一项随机属性成长 1，三项总和上限 600。","Roll +5–20 to each stat. 20% chance to gain +1 to a random stat on kill, up to a combined 600."],
  I0A5:["死亡时消失。","Lost on death."],I0AG:["召唤守护龙。","Summons a dragon."],I0B5:["召唤守护龙。","Summons a dragon."],
  I0FM:["召唤凤凰。","Summons a fire spirit."],I0FX:["召唤凤凰。","Summons a fire spirit."]
};
const extra=[];
function also(ids,cn,en) {extra.push([ids.split(" "),cn,en]);}
also("I0EB","攻击有 30% 概率造成木材数 × 8 的物理伤害。","30% chance to inflict 8 times your wood in physical damage.");
also("I0HI I0HS","达到 60 级后获得神级技能书。","Receive a divine skill book at level 60.");
also("I0HB","达到 30 级后获得高级技能书。","Receive an advanced skill book at level 30.");
also("I0F2","命中英雄窃取 5% 基础敏捷，持续 60 秒，最多 10 层。","Steal 5% base agility on hero hit for 60s. Up to 10 stacks.");
also("I0F6 I0HN","命中英雄窃取 1% 基础三围，持续 10 秒。","Steal 1% base attributes on hero hit for 10s.");
also("I0FB","命中英雄有 10% 概率获得目标敏捷的 20%，持续 10 秒。","10% chance to gain 20% of the target hero's agility for 10s.");
also("I0H5","命中英雄有 20% 概率窃取 8% 基础力量并增加 50 攻速，持续 8 秒。","20% chance to steal 8% base strength from a hero and gain 50 attack speed for 8s.");
also("I0GA I0GB I0GC I0GD","生命在一半及以上时基础攻击和基础护甲增加 100%，不足一半时降低 50%。","Double base damage and armor while at or above half HP. Halve both below half HP.");
also("I03D","受击有 7% 概率增加 15 护甲，持续 6 秒。","7% chance on damage to gain 15 armor for 6s.");
also("I03E","攻击有 20% 概率增加 30 力量，持续 12 秒。叠满 10 层时消耗层数，造成 5 倍力量的范围伤害。","20% chance on hit to gain 30 strength for 12s. Spend 10 stacks to deal 5 times strength in area damage.");
also("I0BN I0CB","攻击有 20% 概率缴械 1 秒。","20% chance on hit to disarm for 1s.");
also("I0F1","另有独立 15% 概率造成 3.5 倍暴击，取较高倍率。","Separate 15% chance to crit for 350%. The higher multiplier wins.");
const story={
  I084:"基地每级增加 500 生命、3 护甲和 5 点每秒回血，最多 30 级。",
  I089:"守关期间暂停敌军进攻 180 秒。",I096:"基地获得 30 秒无敌。",
  I08B:"挑战心魔后取得，转生时需提交。",I08C:"首次转生需达到 100 级，并准备心魔证明和 30 颗种子。",
  I09B:"讨伐黄巾士兵 20 名，奖励 40 经验和 30 金币。",I09C:"讨伐黄巾精英 20 名，奖励 60 经验和 40 金币。",
  I09D:"三名黄巾首领伏诛后，继续追击两名继任者。",I09E:"讨伐豺狼 20 只，奖励 100 经验和 80 金币。",
  I09F:"讨伐狗头人 20 只，奖励 120 经验和 100 金币。",I09G:"讨伐火蜥蜴 20 只，奖励 160 经验和 140 金币。",
  I09H:"击败 15 名骷髅战士和 1 名骷髅法王，奖励 200 经验和 180 金币。",
  I09L:"转生前，基础力量达到 100 且基础智力达到 50 时可申请继承。",
  I09Y:"请求单人决斗。",I09Z:"请求团队竞技。",I0B9:"进入最终挑战并领取焚寂。",
  I0BK:"转生至少 3 次、达到 111 级并完成三个转职任务。",I0D2:"触发树王事件。",
  I0DL:"向队友发出求婚邀请。",I0DE:"运输船移动速度增加 200。",I0E1:"解除姻缘和美人计的角色限制。"
};
const categoryEn={主手:"Main hand",双手:"Two-handed",副手:"Off hand",衣甲:"Chest",头盔:"Head",鞋子:"Feet",饰品:"Accessory",
  其他装备:"Equipment",宠物:"Pet",符石:"Runestone",工坊:"Crafting",宝箱:"Chest",任务:"Quest",传送:"Travel",技能书:"Skill book",
  消耗品:"Consumable",特殊:"Special",材料:"Material",原生:"Legacy"};
// 原生物件只有外部图标引用时，按物编编号选用同类 Dota 图标。
// 相同中文名可能指向不同物件，空瓶、满瓶、守卫等需要分开辨认。卷轴和建造图纸沿用原有图标。
const legacyIcons={
  afac:"pipe",ajen:"ancient_janggo",amrc:"shadow_amulet",anfg:"idol_of_screeauk",ankh:"aegis",
  azhr:"ocean_heart",bfhr:"philosophers_stone",bgst:"belt_of_strength",brac:"vambrace",brag:"band_of_elvenskin",
  btst:"roshans_banner",bzbe:"bottle_empty",bzbf:"bottle_water",ches:"cheese",cnhn:"minotaur_horn",
  desc:"blink",dphe:"precious_egg",drph:"stonefeather_satchel",dsum:"seer_stone",dust:"dust",
  engs:"gem_of_true_sight",envl:"bottle",esaz:"ocean_heart",evtl:"talisman_of_evasion",
  fgdg:"idol_of_screeauk",fgrd:"precious_egg",fgrg:"echo_stone",flag:"roshans_banner",frgd:"shivas_guard",
  frhg:"gunpowder_gauntlets",gcel:"gloves",gemt:"gem",glsk:"preserved_skull",gmfr:"aghanims_shard",
  gobm:"firework_mine",gold:"furion_gold_bag",grsl:"soul_booster",gsou:"bloodstone",gvsm:"duelist_gloves",
  hcun:"headdress",hlst:"vitality_booster",horl:"relic",hslv:"flask",infs:"blight_stone",iwbr:"branches",
  k3m1:"moon_shard",kpin:"pipe",ktrm:"urn_of_shadows",ledg:"red_ledger",lgdh:"horn_of_battle_greater",
  lhst:"horn_of_battle",lmbr:"madstone_bundle",lure:"ward_observer",mcou:"medallion_of_courage",
  mcri:"cog_common",mdpb:"blight_stone",mnst:"energy_booster",modt:"lifesteal",moon:"moon_shard",
  nflg:"roshans_banner",oflg:"roshans_banner",penr:"energy_booster",pmna:"point_booster",prvt:"holy_locket",
  rat3:"imp_claw",rat6:"imp_claw",rat9:"imp_claw",ratc:"imp_claw",ratf:"imp_claw",rhth:"vitality_booster",
  rin1:"mantle",rnec:"magic_wand",rst1:"gauntlets",rugt:"blitz_knuckles",rump:"trusty_shovel",rwiz:"sobi_mask",
  sbch:"vladmir",sehr:"heart",sfog:"horn_of_battle",shar:"orb_of_frost",shcw:"imp_claw",shtm:"ogre_seal_totem",
  shwd:"seeds_of_serenity",silk:"sign_of_the_arachnid",skrt:"orb_of_corrosion",skul:"preserved_skull",
  soul:"soul_booster",srtl:"greater_crit",tels:"keen_optic",thdm:"gem_of_true_sight",thle:"precious_egg",
  tmmt:"ogre_seal_totem",totw:"longclaws_amulet",uflg:"roshans_banner",vddl:"grisgris",ward:"ancient_janggo",
  whwd:"ward_observer",wild:"polliwog_charm",wswd:"ward_sentry",
};
const icons={主手:"broadsword",双手:"claymore",副手:"stout_shield",衣甲:"platemail",头盔:"helm_of_iron_will",鞋子:"boots",
  饰品:"circlet",其他装备:"ultimate_orb",宠物:"helm_of_the_dominator",符石:"bloodstone",工坊:"recipe",宝箱:"trusty_shovel",
  任务:"tome_of_knowledge",传送:"tpscroll",技能书:"tome_of_knowledge",消耗品:"flask",特殊:"royal_jelly",材料:"mithril_hammer",原生:"recipe"};
function icon(name,cat,id) {
  if(cat==="原生" && legacyIcons[id]) return legacyIcons[id];
  const fixed={I004:"branches",I005:"quelling_blade",I006:"stout_shield",I007:"staff_of_wizardry",I0AQ:"aghanims_shard",I08P:"mithril_hammer",
    I0BR:"gem",I00G:"bottle",I00H:"bottle",I09Q:"faerie_fire",I08L:"dragon_scale",I08M:"phoenix_ash",I08N:"buckler",I08O:"blades_of_attack",
    I0IL:"medallion_of_courage",I0A5:"moon_shard",I00C:"branches",I00D:"seeds_of_serenity",I09R:"cheese"};
  if(fixed[id]) return fixed[id];
  if(cat==="符石") return ["bloodstone","gem","point_booster","energy_booster","vitality_booster","ultimate_orb","void_stone"][parseInt(id.slice(1),36)%7];
  if(cat==="宠物") return ["helm_of_the_dominator","spider_legs","pelt_of_the_old_wolf","phoenix_ash","dragon_scale"][parseInt(id.slice(1),36)%5];
  if(cat==="宝箱") return "tier"+Math.min(5,Math.ceil(Number(name.split("+")[1])/2))+"_token";
  if(["工坊","任务","特殊","传送","技能书"].includes(cat)) return icons[cat];
  for(const [re,icon] of [[/经验|书|手册/,"tome_of_knowledge"],[/智力果/,"mantle"],[/敏捷果/,"slippers"],[/力量果/,"gauntlets"],
    [/果实|糖果/,"enchanted_mango"],[/魔法药水|净化/,"clarity"],[/神符|药水/,"bottle"],[/杖|权杖/,"mystic_staff"],
    [/弓|弩/,"eagle"],[/盾/,"vanguard"],[/鞋|靴|腿/,"phase_boots"],[/链|坠/,"mystic_staff"],[/戒|环/,"ring_of_health"],
    [/翼|翅膀/,"butterfly"],[/斧/,"bfury"],[/戟|矛|枪/,"dragon_lance"],[/锤/,"mjollnir"],[/刀|剑|刃/,"greater_crit"],
    [/盔|冠|帽|面具/,"helm_of_iron_will"],[/衣|甲|袍|凯/,"platemail"],[/球/,"ultimate_orb"],[/卷轴/,"recipe"]]) if(re.test(name)) return icon;
  return icons[cat];
}
export async function buildItems(load,write,kv) {
  const {names}=await load("items/names"),{gear,gearSets}=await load("items/gear"),{workshop}=await load("items/workshop");
  const {actions,inspectWeapons}=await load("items/actions"),{legacy}=await load("items/legacy");
  const {growth,soulLimit,runeGrowth,runeBonuses}=await load("items/growth");
  const englishActions={...en.englishActions};
  for(const id of inspectWeapons) {
    assert(growth[id] && !englishActions[id],id+" 查看武器缺少成长阶段或覆盖了其他主动效果");
    englishActions[id]="Use in the main inventory to see this weapon's kill progress and next upgrade.";
  }
  const {killIncome}=await load("items/killIncome");
  for(const id of Object.keys(killIncome)) assert(gear[id],id+" 缺少击杀奖励对应的装备");
  const {storyItems}=await load("items/contracts");
  const all={...actions,...legacy,...storyItems},ids=new Set(names.map(t=>t[0])),defs={},catalog=[],tokens={schinese:{},english:{}};
  assert.equal(ids.size,950);
  assert.deepEqual(Object.keys(en.englishNames).sort(),[...ids].sort());
  assert.deepEqual(Object.keys(englishActions).sort(),[...Object.keys(actions),...Object.keys(legacy),...Object.keys(workshop)].sort());
  assert.deepEqual(Object.keys(en.englishSets).sort(),Object.keys(gearSets).sort());
  assert.equal(Object.keys(growth).length,49);
  for(const [id,[required,next]] of Object.entries(growth)) {
    assert(required>0 && gear[id] && gear[next] && gear[id].slot===gear[next].slot,id+" 成长配置异常");
    const path=new Set();
    for(let at=id;growth[at];at=growth[at][1]) {
      assert(!path.has(at),id+" 循环升级");
      path.add(at);
    }
  }
  for(const id of [...Object.keys(all),...Object.keys(gear),...Object.keys(workshop)]) assert(ids.has(id),id);
  for(const [i,[id,name,uses]] of names.entries()) {
    const key="item_wtd_"+id.toLowerCase(),g=gear[id],a=all[id],recipe=workshop[id];
    assert(!defs[key] && en.englishNames[id] && /^[a-zA-Z0-9]{4}$/.test(id),id);
    const toggle=g?.slot==="符石"||g?.slot==="宠物";
    const category=!id.startsWith("I")?"原生":g?(g.slot==="其他"?"其他装备":g.slot):
      name.startsWith("宝箱")?"宝箱":/^I08[L-O]$/.test(id)?"材料":recipe?"工坊":a?.category??
      (/^I00[GHI]$/.test(id)?"任务":a?"消耗品":story[id]?"任务":"特殊");
    const enabled=!!(a||recipe||toggle),kind=toggle?"点击启用":g?(enabled?"主动装备":"被动装备"):
      category==="宝箱"?"点击开启":recipe?"点击加工":a?(a.keep?"主动使用":"消耗使用"):category==="材料"?"合成材料":id==="I08B"?"绑定交付":"参考物件";
    const texture=warIcon("items",id,icon(name,category,id));
    assert(texture,category);
    const charges=uses??(a&&!a.keep?1:0);
    const mode=a?.mode==="point"?"POINT":a?.mode?"UNIT_TARGET":enabled?"NO_TARGET":"PASSIVE";
    defs[key]={BaseClass:"item_lua",ID:21000+i,ScriptFile:"wtd_items",AbilityTextureName:"item_"+texture,MaxLevel:1,
      AbilityBehavior:"DOTA_ABILITY_BEHAVIOR_"+mode,AbilityCastPoint:a?.castPoint??0,AbilityCooldown:a?.cd??0,
      ...(a?.mode?{AbilityCastRange:a.range??1000}:{}),
      ...(mode==="UNIT_TARGET"?{AbilityUnitTargetTeam:"DOTA_UNIT_TARGET_TEAM_"+(a.mode==="enemy"?"ENEMY":a.mode==="both"?"BOTH":"FRIENDLY"),
        AbilityUnitTargetType:"DOTA_UNIT_TARGET_HERO | DOTA_UNIT_TARGET_BASIC"}:{}),
      ItemCost:0,ItemPurchasable:0,ItemSellable:0,ItemDroppable:1,ItemShareability:"ITEM_NOT_SHAREABLE",
      ItemDisassembleRule:"DOTA_ITEM_DISASSEMBLE_NEVER",ItemStackable:0,ItemPermanent:1,ItemInitialCharges:charges};
    for(const lang of ["schinese","english"]) {
      const english=lang==="english",t=tokens[lang],code="DOTA_Tooltip_ability_"+key;
      const lines=[];
      if(g?.slot==="符石") {
        lines.push(english?"The first runestone in your backpack takes effect automatically. Use a runestone in your main inventory to give it priority. Use it again to cast or dismiss.":
          "随身背包首枚符石自动生效。主栏点击启用的符石优先，再次使用可施放主动效果或收回。");
        if(a) {
          lines.push(english?"Bind Runestone in Hotkeys to cast from your backpack. Cooldowns tick at half speed in the backpack.":
            "在「改键」绑定「符石技能」即可从随身背包施放。背包内冷却速度减半。");
          if(a.mode==="point") lines.push(english?"Aim at the ground when pressing the key.":"按键时将鼠标指向落点。");
          if(a.mode==="enemy") lines.push(english?"Aim at an enemy when pressing the key.":"按键时将鼠标指向敌人。");
        }
      } else if(toggle) lines.push(english?"Equip one per type. Use again to activate or dismiss.":"点击启用，同类只保留一件。再次使用可施放主动效果或收回。");
      if(id==="I0EO") lines.push(english?"Summons a guard while equipped. Move to the backpack to dismiss it.":"装备时召唤灵体护卫，移到背包即可收回。攻击为三属性之和的 80%，生命为召唤时最大生命的 40%（至少 300）。");
      if(g?.slot==="宠物") lines.push(english?"Summon a companion. Every 6s it strikes a nearby foe for 10% current HP and 15x its attack (7x against players).":"召唤宠物跟随。每 6 秒对 666 范围内一个敌人造成当前生命 10% 的纯粹伤害，再造成宠物攻击 ×15 的魔法伤害，对玩家为 ×7。");
      if(g) lines.push(stats(g,english));
      if(specials[id]) lines.push(specials[id][+english]);
      for(const [ids,cn,en] of extra) if(ids.includes(id)) lines.push(english?en:cn);
      if(killIncome[id]) {
        const rune=g.slot==="符石";
        const drops=killIncome[id].map(([k,d,n])=>(100/d)+"% +"+n+" "+({gold:["金币","gold"],wood:["木材","wood"],seed:["种子","seed"]})[k][+english]);
        lines.push((english?(rune?"Hero or summon kills":"Direct hero kills"):(rune?"英雄或召唤物击杀":"英雄亲自击杀"))+" · "+drops.join(english?" and independently ":"，独立判定 "));
      }
      if(id==="I08B") lines.push(english?"Bound proof for rebirth or promotion. Keep it in the main inventory.":"绑定本人。放在主栏，转生时消耗一份，转职时用于验证。");
      if(id==="I03H") lines.push(english?"Lifesteal aura only affects melee heroes.":"吸血光环只对近战英雄生效。");
      if(growth[id]) {
        const [needed,next]=growth[id];
        lines.push(english?"Defeat "+needed+" enemies to upgrade into "+en.englishNames[next]+".":"本阶击杀 "+needed+" 名敌人后进阶为「"+names.find(t=>t[0]===next)[1]+"」。");
      }
      if(soulLimit[id]) lines.push(english?"Soul capacity: "+soulLimit[id]:"最多储存 "+soulLimit[id]+" 个灵魂。");
      if(["I0HS","I0FZ"].includes(id)) lines.push(english?"Block lethal damage and become invulnerable for 2s. Shared cooldown 35s.":"抵挡致命伤害并无敌 2 秒，共享 35 秒冷却。");
      if(id==="I0FZ") lines.push(english?"1 in 7 chance to block damage.":"受伤时有 1/7 概率抵挡本次伤害。");
      if(["I0HJ","I0HO","I0H5"].includes(id)) lines.push(english?"Respawn in 4s, where you fell in the Eastern Campaign. Shared cooldown 150s.":"阵亡 4 秒后复生，东卷在原地复生。共享 150 秒冷却。");
      if(id==="I08A") lines.push(english?"Level 100 required. Defeat your mirror to earn a bound proof.":"需100级，击败心魔可获得本人绑定的证明。");
      if(recipe||a) lines.push(english?(a?.english??englishActions[id]):recipe??a.desc);
      if(runeGrowth[id]) {
        for(const [idx,kills] of runeGrowth[id].entries()) {
          lines.push((english?"Stage "+(idx+2)+" at "+kills+" kills · ":"累计 "+kills+" 杀升至"+(idx===0?"二":"三")+"阶 · ")+stats(runeBonuses[idx+2],english));
        }
        lines.push(english?"Each stage replaces the previous stats. Stage 3 removes Blink and the XP bonus.":"高阶属性替换前一阶。三阶移除闪烁和经验加成，仍可切换符石。");
      }
      if(a?.mana) lines.push((english?"Mana cost ":"消耗法力 ")+a.mana);
      if(g?.set) {
        assert(gearSets[g.set],id+" "+g.set);
        const tiers=Object.entries(gearSets[g.set]).map(([n,b])=>n+" · "+stats(b,english));
        lines.push((english?"Set ":"套装 ")+(english?en.englishSets[g.set]:g.set)+"\n"+tiers.join("\n"));
      }
      if(!lines.some(Boolean)) lines.push(category==="材料"?(english?"Combine with a wing recipe.":"翅膀或寒星合成材料。"):
        english?"Reference object. Its external system is unavailable.":category==="特殊"?"原平台功能凭证。仅供发放和辨认，不写入账号。":
        category==="任务"?"剧情或任务凭证，尚未开放对应事件。":"原图引用物件，无独立使用效果。");
      const desc=lines.filter(Boolean).join("\n");
      assert(desc && !desc.includes("undefined") && categoryEn[category],id+" 道具说明缺失");
      const label=(english?categoryEn[category]:category)+" · "+id;
      t[code]=english?en.englishNames[id]:name;
      t[code+"_Description"]=(label+"\n"+desc).replaceAll("\n","<br>").replaceAll("%","％");
      if(!english) catalog.push({id,name,key,icon:texture,category,quality:g?.quality??"",kind,desc,charges});
    }
  }
  write("game/scripts/npc/npc_items_custom.txt",kv("DOTAAbilities",defs));
  write("content/panorama/scripts/custom_game/wtd_item_catalog.js","// 由物品目录生成\nGameUI.CustomUIConfig().wtdItems = [\n"+catalog.map(row=>JSON.stringify(row)).join(",\n")+"\n];");
  console.log("物品 "+names.length+"，持有 "+Object.keys(gear).length+"，套装 "+Object.keys(gearSets).length+"，工坊 "+Object.keys(workshop).length);
  return tokens;
}
