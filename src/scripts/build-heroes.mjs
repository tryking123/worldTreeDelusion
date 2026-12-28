import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";
import {buildItems} from "./build-items.mjs";
import {importedModel} from "./war-models.mjs";
import {warIcon} from "./war-art.mjs";

// 名册和招式都是纯数据 + 回调，构建阶段只读取参数，不执行对局代码。
function moduleURL(file) {
  const source=readFileSync("src/vscripts/"+file+".ts","utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  // legacy 的运行时代码使用玩家归属工具。转换为同样的数据模块，不在构建时调用游戏 API。
  const code=file==="items/legacy"?outputText.replace(/from ["']\.\.\/playerHero["']/g,()=>`from "${moduleURL("playerHero")}"`):outputText;
  return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");
}
async function load(file) {
  return import(moduleURL(file));
}
function write(path,text) {
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,text+"\n");
}
function kv(name,obj,pad="") {
  const indent=pad+"    ";
  const q=s=>'"'+String(s).replaceAll('"','\\"').replace(/[\n\r]/g," ")+'"';
  const rows=Object.entries(obj).map(([key,val])=>typeof val==="object" ? kv(key,val,indent) : indent+q(key)+" "+q(val));
  return pad+q(name)+"\n"+pad+"{\n"+rows.join("\n")+"\n"+pad+"}";
}
const {roster,asura}=await load("roster");
const {startingItems}=await load("items/starting");
const itemNames=new Map((await load("items/names")).names);
const {lessons,gates,bookSources}=await load("items/actions");
const learn={};
for(const [id,i] of Object.entries(lessons)) learn["qwer"[i]]={level:gates[i],name:itemNames.get(id),source:bookSources[i]};
const {gear}=await load("items/gear");
for(const [id,items] of Object.entries(startingItems)) {
  assert(roster.some(row=>row[0]===id),"未找到开局英雄 "+id);
  assert(items.length>0 && items.length<=3 && new Set(items).size===items.length,"开局背包配置错误 "+id);
  for(const key of items) assert(itemNames.has(key) && gear[key],"未找到开局装备 "+id+" "+key);
}
const {extraSkills}=await load("extraSkills");
assert.equal(Object.keys(extraSkills).length,roster.length+1,"成长档案不完整");
const {heroVisuals,castAnimation}=await load("heroAppearance");
const kits={};
for(const part of ["a","b","c","asura"]) {
  const data=(await load("kits/"+part)).kits;
  for(const [id,skills] of Object.entries(data)) {
    assert(!kits[id],"重复定义 "+id);
    kits[id]=skills;
  }
}
assert.equal(roster.length,82);
assert.equal(new Set([...roster,asura].map(h=>h[0])).size,roster.length+1);
assert.equal(new Set([...roster,asura].map(h=>h[2])).size,roster.length+1);
assert.equal(Object.keys(kits).length,83,"技能组不完整");
const modes={self:"NO_TARGET",point:"POINT",ally:"UNIT_TARGET",enemy:"UNIT_TARGET",both:"UNIT_TARGET",auto:"NO_TARGET",passive:"PASSIVE"};
const teams={ally:"FRIENDLY",enemy:"ENEMY",both:"BOTH"};
const primary={"敏":"AGILITY","智":"INTELLECT","力":"STRENGTH"};
const tokens={DOTA_Tooltip_modifier_wtd_effect:"战技",DOTA_Tooltip_modifier_wtd_effect_Description:"技能效果正在持续。护盾层数为剩余吸收量。"};
const heroes={},list={},abilities={},preview=[],previews={};
let passive=0;
for(const [id,name,base,group,stat,range,promotion,names,sourceIds] of [...roster,asura]) {
  const hero="npc_dota_hero_"+base, custom="npc_dota_hero_wtd_"+id.toLowerCase();
  const skills=kits[id];
  assert.equal(skills?.length,4,id);
  const skin=importedModel(id);
  const scene=skin?"npc_wtd_preview_"+id.toLowerCase():hero;
  if(skin) previews[scene]={BaseClass:"npc_dota_creature",...skin,StatusHealth:100,MovementCapabilities:"DOTA_UNIT_CAP_MOVE_NONE",AttackCapabilities:"DOTA_UNIT_CAP_NO_ATTACK"};
  const tint=skin?"#ffffff":id==="E009"?"#ff9aff":id==="N015"?"#9b96a4":"#ffffff";
  const info={override_hero:hero,AbilityLayout:4,AttributePrimary:"DOTA_ATTRIBUTE_"+primary[stat],
    AttributeBaseStrength:20,AttributeBaseIntelligence:20,AttributeBaseAgility:20,
    AttributeStrengthGain:stat==="力"?3:1.6,AttributeIntelligenceGain:stat==="智"?3:1.6,AttributeAgilityGain:stat==="敏"?3:1.6,
    AttackDamageMin:80,AttackDamageMax:80,AttackRate:1.2,BaseAttackSpeed:100,
    AttackRange:range,AttackAnimationPoint:range>200?0.25:0.32,MovementSpeed:305,
    ArmorPhysical:1,StatusHealth:600,StatusMana:260,StatusManaRegen:9,StatusHealthRegen:3,
    AttackCapabilities:range>200?"DOTA_UNIT_CAP_RANGED_ATTACK":"DOTA_UNIT_CAP_MELEE_ATTACK",
    ...(range>200?{ProjectileSpeed:1500}:{}),
    ...heroVisuals(id,base,range),
    // 在客户端创建英雄前禁用载体穿戴。运行时替换模型无法卸下客户端独立生成的饰品。
    ...(skin?{...skin,DisableWearables:1}:{}),
    Facets:""};
  for(let i=1;i<=24;i++) info["Ability"+i]="generic_hidden";
  const cards=[];
  for(const [i,s] of skills.entries()) {
    const key="wtd_"+id.toLowerCase()+"_"+"qwer"[i];
    assert(names[i] && sourceIds[i] && modes[s.mode] && s.desc && s.icon,key+" 缺少元数据");
    const always=s.mode==="passive";
    for(const time of [s.jobCd,s.rebirthCd]) {
      if(time!==undefined) assert(!always && Number.isFinite(time) && time>=0,key+" 成长冷却无效");
    }
    if(always) passive++;
    assert(always? s.stats || s.growth || s.damage || s.afterCast || s.attackStart || s.absorb || s.summonHit || s.nearbyAttack || s.tick || s.kill || s.hit || s.hurt || s.block || s.death : s.cast,key+" 缺少执行函数");
    const cd=s.cd ?? (always?0:8), mana=s.mana ?? (always?0:35);
    const flags=[modes[s.mode],"NOT_LEARNABLE"];
    if(s.mode==="auto") flags.push("AUTOCAST");
    if(s.mode==="point" && s.radius) flags.push("AOE");
    const ability={BaseClass:"ability_lua",ScriptFile:"wtd_skills",MaxLevel:1,
      AbilityType:"DOTA_ABILITY_TYPE_"+(i===3?"ULTIMATE":"BASIC"),
      AbilityTextureName:warIcon("slots",key,s.icon),AbilityBehavior:flags.map(f=>"DOTA_ABILITY_BEHAVIOR_"+f).join(" | "),
      AbilityCastPoint:0,AbilityCastAnimation:skin&&!always?"ACT_DOTA_CAST_ABILITY_1":castAnimation(id,i,s.mode),
      AbilityCastRange:s.range ?? (s.mode==="point" || teams[s.mode] ? 700:0),
      AbilityCooldown:cd,AbilityManaCost:mana,AOERadius:s.radius ?? 0};
    if(teams[s.mode]) Object.assign(ability,{AbilityUnitTargetTeam:"DOTA_UNIT_TARGET_TEAM_"+teams[s.mode],
      AbilityUnitTargetType:s.mode==="ally"?"DOTA_UNIT_TARGET_HERO":"DOTA_UNIT_TARGET_HERO | DOTA_UNIT_TARGET_BASIC"});
    info["Ability"+[1,2,3,6][i]]=key;
    abilities[key]=ability;
    tokens["DOTA_Tooltip_ability_"+key]=names[i];
    tokens["DOTA_Tooltip_ability_"+key+"_Description"]=s.desc.replaceAll("%","％");
    tokens["DOTA_Tooltip_ability_"+key+"_SummaryDescription"]=s.desc.replaceAll("%","％");
    cards.push([key,names[i],s.desc,s.mode,cd,mana,ability.AbilityTextureName]);
  }
  tokens[hero]=name;tokens[custom]=name;
  heroes[custom]=info; list[hero]=1;
  const portrait=warIcon("heroes",id,hero);
  const rows=extraSkills[id];
  for(const kind of ["转生","转职","专属被动"]) assert(rows?.some(r=>r.kind===kind),id+" 缺少"+kind);
  const promotions=rows.filter(r=>r.kind==="转职");
  assert.equal(promotions.length,1,id+" 转职数量异常");
  assert.equal(promotions[0].name,promotion,id+" 转职名称与名册不一致");
  assert(promotions[0].grants && Object.values(promotions[0].grants).every(Number.isFinite),id+" 缺少转职属性");
  assert.equal(rows.filter(r=>r.kind==="专属被动").length,1,id+" 专属被动数量异常");
  const extras=rows.map(r=>{
    assert(r.name && r.desc && r.condition && r.ids.length && r.ids.every(v=>/^[a-zA-Z0-9]{4}$/.test(v)),id+" 成长信息缺失");
    if(r.slot!==undefined) assert(cards[r.slot],id+" 关联技能不存在");
    // 仅首个编号是这条能力本身，其他编号有时属于升级后的基础技能。
    const key=r.ids[0],item=key.startsWith("I"),art=warIcon(item?"items":"skills",key);
    let icon;
    if(art) icon=(item?"items/":"spellicons/")+art;
    else if(r.slot!==undefined) icon="spellicons/"+cards[r.slot][6];
    else if(r.kind==="转生") icon="spellicons/skeleton_king_reincarnation";
    else if(r.kind==="转职") icon="spellicons/attribute_bonus";
    else icon="heroes/"+portrait;
    return {...r,icon};
  });
  const starter=id===asura[0]?undefined:["I0IL",...(startingItems[id]??[])].map(key=>itemNames.get(key)).join("、");
  preview.push({id,name,base,scene,tint,portrait,group,stat,range,promotion,skills:cards,extras,starter});
}
const units={
  wolf:["heroes/lycan/lycan_wolf","狼",150],snake:["heroes/shadowshaman/shadowshaman_totem","灵蛇",500],
  bear:["heroes/lone_druid/spirit_bear","战熊",128],
  spirit:["heroes/invoker/forge_spirit","灵体",475],dragon:["creeps/neutral_creeps/n_creep_black_dragon/n_creep_black_dragon","魔龙",450],
  golem:["creeps/neutral_creeps/n_creep_golem_a/neutral_creep_golem_a","魔像",150],
  ward:["heroes/venomancer/venomancer_ward","图腾",575],treant:["heroes/furion/treant","树灵",150],
  spider:["heroes/broodmother/spiderling","影蛛",130],
};
const summons={};
for(const [key,[model,label,range]] of Object.entries(units)){
  const ranged=range>200;
  summons["npc_wtd_"+key]={BaseClass:"npc_dota_creature",Model:"models/"+model+".vmdl",
    ModelScale:key==="dragon"?0.55:1,SoundSet:"Creep_Good_Melee",StatusHealth:500,StatusMana:0,
    AttackCapabilities:ranged?"DOTA_UNIT_CAP_RANGED_ATTACK":"DOTA_UNIT_CAP_MELEE_ATTACK",AttackRate:1.4,
    AttackAnimationPoint:0.25,AttackRange:range,AttackDamageMin:40,AttackDamageMax:40,AttackAcquisitionRange:800,
    ...(ranged?{ProjectileModel:"particles/base_attacks/ranged_goodguy.vpcf",ProjectileSpeed:1150}:{}),
    MovementCapabilities:key==="ward"?"DOTA_UNIT_CAP_MOVE_NONE":"DOTA_UNIT_CAP_MOVE_GROUND",
    MovementSpeed:335,VisionDaytimeRange:700,VisionNighttimeRange:500,BountyGoldMin:0,BountyGoldMax:0,BountyXP:0};
  tokens["npc_wtd_"+key]=label;
}
// ngz4 仅由华雄召唤，按剧情难七设置初值。力量加成在召唤时依华雄当前属性结算。
Object.assign(summons.npc_wtd_bear,{
  Level:14,StatusHealth:300,StatusHealthRegen:2,ArmorPhysical:3,
  AttackRate:.75,AttackAnimationPoint:.315,AttackDamageMin:2,AttackDamageMax:11,
  AttackAcquisitionRange:500,MovementSpeed:522,VisionDaytimeRange:1400,VisionNighttimeRange:800,
});
const {cast,foes,eastUnit}=await load("east/cast");
const {units:enemyUnits,monsterStats}=await load("east/monsters");
const {siegeWaves}=await load("east/siegeData");
assert.equal(siegeWaves.length,42);
for(const [i,row] of siegeWaves.entries()) {
  assert(foes[row.raw] && foes[row.raw].boss===row.boss && (!row.extra || foes[row.extra]?.boss),"守城单位未登记 "+row.raw);
  assert.equal(row.wave,i===0?6:siegeWaves[i-1].wave+(row.boss?0:1));
}
assert.equal(siegeWaves.at(-1).raw,"E003");
assert.deepEqual(Object.keys(enemyUnits).sort(),Object.keys(foes).sort(),"东卷战斗配置与单位名册不一致");
for(const id of Object.keys(enemyUnits)) for(let n=1;n<=4;n++) {
  const stats=monsterStats(id,n);
  assert(Object.values(stats).every(Number.isFinite) && stats.hp>0 && stats.max>=stats.min &&
    (enemyUnits[id].range===0 || stats.interval>0 && stats.min>0),"东卷敌人属性异常 "+id+" / "+n);
}
const {catalogue,prices}=await load("east/shopCatalogue");
for(const [shop,goods] of Object.entries(catalogue)) {
  assert(cast.some(c=>c.raw===shop),"未放置东卷商人 "+shop);
  assert.equal(new Set(goods).size,goods.length,"货单重复 "+shop);
  for(const key of goods) assert(itemNames.has(key) && prices[key],"东卷商品缺少物品或价格 "+shop+" "+key);
}
const east={},labels={schinese:{},english:{}};
labels.english.npc_wtd_bear="War Bear";
assert.equal(new Set(cast.map(c=>c.id)).size,cast.length,"东卷实例名重复");
for(const row of [...cast,...Object.values(foes)]) {
  const enemy=!("id" in row), name=eastUnit(enemy?row.raw:row.id,enemy);
  assert(!east[name],"东卷单位重名 "+name);
  const base=enemy?enemyUnits[row.raw]:undefined,stats=base && monsterStats(row.raw,1);
  const ranged=base?.range>150,interval=stats?.interval || 1.65;
  const attackPoint=base?.cooldown?Math.min(.95,base.attackPoint/base.cooldown)*interval:.32;
  east[name]={BaseClass:"npc_dota_creature",Model:"models/"+row.model+".vmdl",ModelScale:row.scale,
    Level:stats?.level??1,StatusHealth:stats?.hp??100,StatusMana:stats?.mana??0,StatusHealthRegen:stats?.regenHP??0,
    StatusManaRegen:stats?.regenMana??0,ArmorPhysical:stats?.armor??0,IsAncient:enemy&&row.boss?1:0,
    AttackCapabilities:!base?.range?"DOTA_UNIT_CAP_NO_ATTACK":ranged?"DOTA_UNIT_CAP_RANGED_ATTACK":"DOTA_UNIT_CAP_MELEE_ATTACK",
    AttackRate:interval,AttackAnimationPoint:attackPoint,AttackDamageMin:stats?.min??0,AttackDamageMax:stats?.max??0,
    AttackRange:base?.range??0,AttackAcquisitionRange:base?.acquire??0,
    ...(ranged?{ProjectileModel:"particles/base_attacks/ranged_badguy.vpcf",ProjectileSpeed:base.missileSpeed}:{}),
    MovementCapabilities:stats?.speed || row.id==="horse"?"DOTA_UNIT_CAP_MOVE_GROUND":"DOTA_UNIT_CAP_MOVE_NONE",
    MovementSpeed:stats?.speed??(row.id==="horse"?380:0),VisionDaytimeRange:base?.sight??0,VisionNighttimeRange:base?.nightSight??0,
    BountyGoldMin:0,BountyGoldMax:0,BountyXP:0,ConsideredHero:0};
  labels.schinese[name]=row.name;
  labels.english[name]=row.english;
}
for(const [file,key,obj] of [["npc_heroes_custom","DOTAHeroes",heroes],["npc_abilities_custom","DOTAAbilities",abilities],
  ["herolist","CustomHeroList",list],["npc_units_custom","DOTAUnits",{...summons,...previews,...east}]]) {
  write("game/scripts/npc/"+file+".txt",kv(key,obj));
}
const title="猛男三国";
const items=await buildItems(load,write,kv);
for(const lang of ["schinese","english"]) {
  write("game/resource/addon_"+lang+".txt",kv("lang",{Language:lang,Tokens:{addon_game_name:title,...tokens,...labels[lang],...items[lang],
    DOTA_Tooltip_modifier_wtd_ganning:lang==="english"?"Gan Ning's Doom":"甘宁 · 末日",
    DOTA_Tooltip_modifier_wtd_ganning_Description:lang==="english"?"Silenced and muted. Takes 1000 magic damage per second.":"无法施法或使用物品，每秒受到 1000 点魔法伤害。",
    DOTA_Tooltip_modifier_wtd_weaken:lang==="english"?"Weakened":"削弱",
    DOTA_Tooltip_modifier_wtd_weaken_Description:lang==="english"?"Base attack damage reduced.":"基础攻击力降低。"}}));
}
write("content/panorama/scripts/custom_game/wtd_catalog.js","// 由 npm run heroes 生成\nvar WTD_CATALOG = [\n"+preview.slice(0,-1).map(h=>JSON.stringify(h)).join(",\n")+"\n];\nvar WTD_INHERITED = "+JSON.stringify(preview.at(-1))+";\nvar WTD_LESSONS = "+JSON.stringify(learn)+";");
console.log("开局名册 "+roster.length+"，含继承职业 "+preview.length+"，主动 "+(4*preview.length-passive)+"，被动 "+passive+"，召唤物 "+Object.keys(summons).length+"，本机模型 "+Object.keys(previews).length);
