import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {dirname} from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";

// 名册和招式都是纯数据 + 回调，构建阶段只读取参数，不执行对局代码。
async function load(file) {
  const source=readFileSync("src/vscripts/"+file+".ts","utf8");
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  return import("data:text/javascript;base64,"+Buffer.from(outputText).toString("base64"));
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
const {roster}=await load("roster");
const kits={};
for(const part of ["a","b","c"]) {
  const data=(await load("kits/"+part)).kits;
  for(const [id,skills] of Object.entries(data)) {
    assert(!kits[id],"重复定义 "+id);
    kits[id]=skills;
  }
}
assert.equal(roster.length,82);
assert.equal(new Set(roster.map(h=>h[0])).size,82);
assert.equal(new Set(roster.map(h=>h[2])).size,82);
assert.equal(Object.keys(kits).length,82,"技能组不完整");
const modes={self:"NO_TARGET",point:"POINT",ally:"UNIT_TARGET",enemy:"UNIT_TARGET",both:"UNIT_TARGET",auto:"NO_TARGET",passive:"PASSIVE"};
const teams={ally:"FRIENDLY",enemy:"ENEMY",both:"BOTH"};
const primary={"敏":"AGILITY","智":"INTELLECT","力":"STRENGTH"};
const tokens={DOTA_Tooltip_modifier_wtd_effect:"战技",DOTA_Tooltip_modifier_wtd_effect_Description:"技能效果正在持续。护盾层数为剩余吸收量。"};
const heroes={},list={},abilities={},preview=[];
let passive=0;
for(const [id,name,base,group,stat,range,promotion,names,sourceIds] of roster) {
  const hero="npc_dota_hero_"+base, custom="npc_dota_hero_wtd_"+id.toLowerCase();
  const skills=kits[id];
  assert.equal(skills?.length,4,id);
  const info={override_hero:hero,AbilityLayout:4,AttributePrimary:"DOTA_ATTRIBUTE_"+primary[stat],
    AttributeBaseStrength:20,AttributeBaseIntelligence:20,AttributeBaseAgility:20,
    AttributeStrengthGain:stat==="力"?3:1.6,AttributeIntelligenceGain:stat==="智"?3:1.6,AttributeAgilityGain:stat==="敏"?3:1.6,
    AttackDamageMin:80,AttackDamageMax:80,AttackRate:1.2,BaseAttackSpeed:100,
    AttackRange:range,AttackAnimationPoint:range>200?0.25:0.32,MovementSpeed:305,
    ArmorPhysical:1,StatusHealth:600,StatusMana:260,StatusManaRegen:9,StatusHealthRegen:3,
    AttackCapabilities:range>200?"DOTA_UNIT_CAP_RANGED_ATTACK":"DOTA_UNIT_CAP_MELEE_ATTACK",
    ...(range>200?{ProjectileSpeed:1500,ProjectileModel:"particles/base_attacks/ranged_goodguy.vpcf"}:{}),
    Facets:""};
  for(let i=1;i<=24;i++) info["Ability"+i]="generic_hidden";
  const cards=[];
  for(const [i,s] of skills.entries()) {
    const key="wtd_"+id.toLowerCase()+"_"+"qwer"[i];
    assert(names[i] && sourceIds[i] && modes[s.mode] && s.desc && s.icon,key+" 缺少元数据");
    const always=s.mode==="passive";
    if(always) passive++;
    assert(always? s.stats || s.tick || s.kill || s.hit || s.hurt || s.block || s.death : s.cast,key+" 缺少执行函数");
    const cd=s.cd ?? (always?0:8), mana=s.mana ?? (always?0:35);
    const flags=[modes[s.mode],"NOT_LEARNABLE"];
    if(s.mode==="auto") flags.push("AUTOCAST");
    if(s.mode==="point" && s.radius) flags.push("AOE");
    const ability={BaseClass:"ability_lua",ScriptFile:"wtd_skills",MaxLevel:1,
      AbilityType:"DOTA_ABILITY_TYPE_"+(i===3?"ULTIMATE":"BASIC"),
      AbilityTextureName:s.icon,AbilityBehavior:flags.map(f=>"DOTA_ABILITY_BEHAVIOR_"+f).join(" | "),
      AbilityCastPoint:0,AbilityCastAnimation:"ACT_DOTA_CAST_ABILITY_"+(i+1),
      AbilityCastRange:s.range ?? (s.mode==="point" || teams[s.mode] ? 700:0),
      AbilityCooldown:cd,AbilityManaCost:mana,AOERadius:s.radius ?? 0};
    if(teams[s.mode]) Object.assign(ability,{AbilityUnitTargetTeam:"DOTA_UNIT_TARGET_TEAM_"+teams[s.mode],
      AbilityUnitTargetType:s.mode==="ally"?"DOTA_UNIT_TARGET_HERO":"DOTA_UNIT_TARGET_HERO | DOTA_UNIT_TARGET_BASIC"});
    info["Ability"+[1,2,3,6][i]]=key;
    abilities[key]=ability;
    tokens["DOTA_Tooltip_ability_"+key]=names[i];
    tokens["DOTA_Tooltip_ability_"+key+"_Description"]=s.desc.replaceAll("%","％");
    tokens["DOTA_Tooltip_ability_"+key+"_SummaryDescription"]=s.desc.replaceAll("%","％");
    cards.push([key,names[i],s.desc,s.mode,cd,mana,s.icon]);
  }
  tokens[hero]=name;tokens[custom]=name;
  heroes[custom]=info; list[hero]=1;
  preview.push({id,name,base,group,stat,range,promotion,skills:cards});
}
const units={
  wolf:["heroes/lycan/lycan_wolf","狼",150],snake:["heroes/shadowshaman/shadowshaman_totem","灵蛇",500],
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
for(const [file,key,obj] of [["npc_heroes_custom","DOTAHeroes",heroes],["npc_abilities_custom","DOTAAbilities",abilities],
  ["herolist","CustomHeroList",list],["npc_units_custom","DOTAUnits",summons]]) {
  write("game/scripts/npc/"+file+".txt",kv(key,obj));
}
for(const lang of ["schinese","english"]) {
  const title=lang==="schinese"?"神降三国 · 世界树幻境":"World Tree Delusion";
  write("game/resource/addon_"+lang+".txt",kv("lang",{Language:lang,Tokens:{addon_game_name:title,...tokens}}));
}
write("content/panorama/scripts/custom_game/wtd_catalog.js","// 由 npm run heroes 生成\nvar WTD_CATALOG = [\n"+preview.map(h=>JSON.stringify(h)).join(",\n")+"\n];");
console.log("名册 "+roster.length+"，主动 "+(328-passive)+"，被动 "+passive+"，召唤物 "+Object.keys(summons).length);
