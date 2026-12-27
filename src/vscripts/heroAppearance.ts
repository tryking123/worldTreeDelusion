/** 按原生载体的默认骨骼校准体型和动作，沿用随英雄装配的武器与服饰。 */
type Cast = number|string;
type Look = [carrier:string,model:string,scale:number,casts:[Cast,Cast,Cast,Cast],projectile?:string];

// 模型相对 models/heroes，弹道相对 particles/units/heroes。比例为绝对值。
// 翅膀、坐骑和重型长柄武器预留横向空间，低矮角色适当放大，保留盾卫等重装轮廓。
// E009、O00C、E00C 等沿用原图单位原型。另有相同长枪和刀剑职业，按装备和站姿区分。
// E00Y 使用原生双手剑动作，N010 独立使用冥魂大帝。任何换装都只发生在对应英雄实体。
const looks:Record<string,Look>={
  U006: ["chaos_knight", "chaos_knight/chaos_knight", 0.88, [1, 2, 3, 4]],
  H000: ["drow_ranger", "drow/drow_base", 1.01, [1, 3, 2, 3], "hero_drow/drow_base_attack"],
  H007: ["invoker", "invoker/invoker", 0.75, ["CAST_COLD_SNAP", "CAST_CHAOS_METEOR", "CAST_EMP", "CAST_SUN_STRIKE"], "hero_invoker/invoker_base_attack"],
  O004: ["troll_warlord", "troll_warlord/troll_warlord", 0.96, [3, 1, 3, 4]],
  H00B: ["enchantress", "enchantress/enchantress", 0.75, [2, 3, 2, 5], "hero_enchantress/enchantress_base_attack"],
  H006: ["dragon_knight", "dragon_knight/dragon_knight", 0.94, [2, 2, 2, 1]],
  H00C: ["phantom_lancer", "phantom_lancer/phantom_lancer", 0.87, [1, 1, 1, 1]],
  O000: ["juggernaut", "juggernaut/juggernaut", 0.88, [1, 3, 3, 4]],
  O001: ["dazzle", "dazzle/dazzle", 0.81, [3, 1, 3, 3], "hero_dazzle/dazzle_base_attack"],
  U000: ["lich", "lich/lich", 0.76, [1, 2, 3, 5], "hero_lich/lich_base_attack"],
  E006: ["night_stalker", "nightstalker/nightstalker", 0.82, [1, 2, 5, 4]],
  E007: ["riki", "rikimaru/rikimaru", 0.91, [1, 2, 4, 5]],
  E008: ["antimage", "antimage/antimage", 1.02, [2, 3, 4, 4]],
  H00P: ["abaddon", "abaddon/abaddon", 0.79, [1, 2, 2, 4]],
  O009: ["monkey_king", "monkey_king/monkey_king", 0.83, ["MK_SPRING_CAST", 2, 2, 2]],
  N00Z: ["clinkz", "clinkz/clinkz", 0.70, [2, 1, 4, 6], "hero_clinkz/clinkz_base_attack"],
  E009: ["furion", "furion/furion", 0.83, [6, 1, 4, 3], "hero_furion/furion_base_attack"],
  U007: ["abyssal_underlord", "abyssal_underlord/abyssal_underlord_v2", 0.79, [1, 2, 1, 4]],
  O00A: ["shadow_shaman", "shadowshaman/shadowshaman", 0.94, [1, 4, 2, 3], "hero_shadowshaman/shadowshaman_base_attack"],
  H00U: ["meepo", "meepo/meepo", 1.01, [2, 2, 2, 7]],
  N010: ["skeleton_king", "wraith_king/wraith_king", 0.99, [1, 2, 1, 2]],
  U00J: ["life_stealer", "life_stealer/life_stealer", 0.87, [3, 3, 6, 3]],
  U00I: ["death_prophet", "death_prophet/death_prophet", 0.92, [1, 2, 1, 4], "hero_death_prophet/death_prophet_base_attack"],
  E00A: ["windrunner", "windrunner/windrunner", 1.01, [2, 1, 1, 2], "hero_windrunner/windrunner_base_attack"],
  N014: ["warlock", "warlock/warlock", 0.95, [2, 4, 3, 4], "hero_warlock/warlock_base_attack"],
  E00C: ["sniper", "sniper/sniper", 0.89, [1, 5, 1, 4], "hero_sniper/sniper_base_attack"],
  H00X: ["crystal_maiden", "crystal_maiden/crystal_maiden", 0.85, [1, 2, 1, 5], "hero_crystalmaiden/maiden_base_attack"],
  H00Y: ["omniknight", "omniknight/omniknight", 0.78, [1, 2, 4, 1]],
  N015: ["venomancer", "venomancer/venomancer", 0.76, [1, 1, 3, 4], "hero_venomancer/venomancer_base_attack"],
  E00D: ["skywrath_mage", "skywrath_mage/skywrath_mage", 0.72, [1, 2, 3, 4]],
  E00G: ["leshrac", "leshrac/leshrac", 0.83, [2, 4, 1, 5], "hero_leshrac/leshrac_base_attack"],
  O00C: ["witch_doctor", "witchdoctor/witchdoctor", 0.89, [1, 5, 3, 4], "hero_witchdoctor/witchdoctor_base_attack"],
  N016: ["earth_spirit", "earth_spirit/earth_spirit", 0.90, [1, 3, 5, 6]],
  N011: ["ember_spirit", "ember_spirit/ember_spirit", 1.14, [1, 2, 3, 4]],
  N017: ["storm_spirit", "storm_spirit/storm_spirit", 1.10, [1, 2, 5, 4], "hero_stormspirit/stormspirit_base_attack"],
  N01B: ["marci", "marci/marci_base", 1.05, [2, 3, 3, 4]],
  E00H: ["terrorblade", "terrorblade/terrorblade", 1.00, [1, 2, 3, 4]],
  U00L: ["lycan", "lycan/lycan", 0.90, [1, 2, 1, "OVERRIDE_ABILITY_4"]],
  H013: ["void_spirit", "void_spirit/void_spirit", 0.92, [2, 1, 3, 4]],
  H015: ["medusa", "medusa/medusa", 0.85, [2, 3, 2, 3]],
  O00E: ["pangolier", "pangolier/pangolier", 0.82, [1, 1, 2, 4]],
  E00Z: ["legion_commander", "legion_commander/legion_commander", 1.03, [2, 1, 4, 4]],
  O00F: ["shadow_demon", "shadow_demon/shadow_demon", 0.87, [1, 2, 3, 5], "hero_shadow_demon/shadow_demon_base_attack"],
  N01C: ["ogre_magi", "ogre_magi/ogre_magi", 0.91, [1, 2, 3, 3]],
  E00O: ["zuus", "zeus/zeus", 0.98, [1, 2, 5, 3]],
  N01D: ["hoodwink", "hoodwink/hoodwink", 0.82, [4, 1, 2, 2], "hero_hoodwink/hoodwink_base_attack"],
  O00H: ["axe", "axe/axe", 1.09, [3, 3, 4, "OVERRIDE_ABILITY_1"]],
  O00G: ["naga_siren", "siren/siren", 0.80, [2, 1, 3, 4]],
  E00N: ["vengefulspirit", "vengeful/vengeful", 1.03, [1, 2, "OVERRIDE_ABILITY_3", 4]],
  H016: ["spirit_breaker", "spirit_breaker/spirit_breaker", 0.79, [2, 2, 5, 4]],
  E00X: ["silencer", "silencer/silencer", 0.77, [1, 3, 1, 4]],
  H01G: ["dark_willow", "dark_willow/dark_willow", 0.98, [1, 2, 3, 4], "hero_dark_willow/dark_willow_base_attack"],
  N01O: ["undying", "undying/undying", 1.12, ["UNDYING_DECAY", "UNDYING_SOUL_RIP", "UNDYING_TOMBSTONE", "UNDYING_SOUL_RIP"]],
  E010: ["huskar", "huskar/huskar", 0.85, [1, 1, 1, 1]],
  H01H: ["kunkka", "kunkka/kunkka", 0.87, [1, 3, 4, 4]],
  N01P: ["spectre", "spectre/spectre", 0.70, [1, 3, 3, "OVERRIDE_ABILITY_4"]],
  E015: ["phantom_assassin", "phantom_assassin/phantom_assassin", 0.88, [2, 2, 3, 3]],
  H01K: ["bounty_hunter", "bounty_hunter/bounty_hunter", 0.91, [3, 4, 1, 3]],
  O00K: ["beastmaster", "beastmaster/beastmaster", 0.89, [4, 3, 4, 1]],
  H01N: ["mirana", "mirana/mirana", 0.77, [1, "OVERRIDE_ABILITY_3", 1, 2], "hero_mirana/mirana_base_attack"],
  N01V: ["luna", "luna/luna", 0.76, [1, 1, 4, 4], "hero_luna/luna_base_attack"],
  H01T: ["mars", "mars/mars", 0.86, [5, 4, 1, 1]],
  N01X: ["rattletrap", "rattletrap/rattletrap", 0.92, [1, 3, 1, 1]],
  O00M: ["brewmaster", "brewmaster/brewmaster", 0.82, [1, 2, 3, 4]],
  H01J: ["faceless_void", "faceless_void/faceless_void", 0.90, [1, 2, 4, 4]],
  H01M: ["arc_warden", "arc_warden/arc_warden", 0.97, [1, 3, 1, "OVERRIDE_ABILITY_4"], "hero_arc_warden/arc_warden_base_attack"],
  O00L: ["tusk", "tuskarr/tuskarr", 0.93, [3, 4, 3, 4]],
  E01K: ["doom_bringer", "doom/doom", 0.83, [1, 2, 3, 6]],
  H01Q: ["winter_wyvern", "winterwyvern/winterwyvern", 0.91, [2, 2, 3, 4], "hero_winter_wyvern/winter_wyvern_base_attack"],
  E01L: ["kez", "kez/kez_base", 1.02, [1, 2, 1, 1]],
  E01M: ["slark", "slark/slark", 0.94, [1, 4, 1, 4]],
  O00I: ["dawnbreaker", "dawnbreaker/dawnbreaker", 1.04, [1, 2, 4, 4]],
  N01I: ["ursa", "ursa/ursa", 0.81, [1, "OVERRIDE_ABILITY_3", 1, "OVERRIDE_ABILITY_4"]],
  H014: ["grimstroke", "grimstroke/grimstroke", 0.76, [1, 3, 4, 4], "hero_grimstroke/grimstroke_base_attack"],
  N01J: ["queenofpain", "queenofpain/queenofpain", 0.84, [1, 2, 3, 4]],
  N01K: ["lina", "lina/lina", 0.84, [1, 2, 3, 4]],
  O00J: ["bloodseeker", "blood_seeker/blood_seeker", 0.91, [2, 1, 3, 6]],
  N01L: ["templar_assassin", "lanaya/lanaya", 0.91, [2, 4, 5, 4]],
  E00Y: ["sven", "sven/sven", 0.91, ["OVERRIDE_ABILITY_3", 1, 1, "OVERRIDE_ABILITY_4"]],
  N01M: ["muerta", "muerta/muerta_base", 0.97, [1, 2, 6, 4], "hero_muerta/muerta_base_attack"],
  N01S: ["necrolyte", "necrolyte/necrolyte", 0.77, [1, 5, 4, 1], "hero_necrolyte/necrolyte_base_attack"],
  E00M: ["puck", "puck/puck", 0.92, [1, 2, 1, 5]],
  H01E: ["dark_seer", "dark_seer/dark_seer", 0.82, [2, 1, 3, 4]],
};

/** 给出没有本机完整模型时的原生外观，以及远程攻击弹道。 */
export function heroVisuals(id:string,base:string,range:number) {
  const row=looks[id];
  if(!row || row[0]!==base || (range>200)!==(row[4]!==undefined))
    throw new Error("英雄外观和载体不一致 "+id);
  const result:{Model:string;ModelScale:number;ProjectileModel?:string}={
    Model:"models/heroes/"+row[1]+".vmdl",ModelScale:row[2],
  };
  if(row[4]) result.ProjectileModel="particles/units/heroes/"+row[4]+".vpcf";
  return result;
}

/** 只选择当前骨骼中实际存在的活动。被动没有施法过程。 */
export function castAnimation(id:string,slot:number,mode:string) {
  const animation=looks[id][3][slot];
  if(mode==="passive") return "ACT_INVALID";
  return typeof animation==="number"?"ACT_DOTA_CAST_ABILITY_"+animation:"ACT_DOTA_"+animation;
}

/** 仅在首次安装英雄运行时调用。刀客的双斧骨骼提供了独立近战组。 */
export function prepareAppearance(hero:CDOTA_BaseNPC_Hero,id:string) {
  if(id==="O004" && !hero.IsIllusion()) hero.AddActivityModifier("melee");
}
