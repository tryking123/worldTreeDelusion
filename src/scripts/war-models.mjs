import {existsSync, readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {resolve} from "node:path";

const root=resolve(import.meta.dirname,"../..");
function manifest(name) {
  const file=resolve(root,".local/war-art",name+".json");
  if(process.env.WTD_PUBLIC!=="1" && existsSync(file)) return JSON.parse(readFileSync(file,"utf8"));
}
const meshes={...manifest("game-meshes"),...manifest("meshes")};
const unitMeshes=manifest("unit-meshes");
// 模型、子粒子和材质必须整套编译。仅在本地安装清单存在时启用。
export function modelEffects() {
  const fx=manifest("model-fx");
  if(!fx) return {};
  const summons=manifest("summon-fx");
  for(const name of [...fx.assets,...(summons?.assets??[])]) {
    assert(/^(models|materials|particles)\/wtd_war3\/[a-z0-9_/]+\.(vmdl|vmat|vpcf|vtex)$/.test(name) &&
      existsSync(resolve(root,"game",name+"_c")),"缺少编译后的原图特效资源 "+name);
  }
  return {...fx.groups,...summons?.groups};
}
if(process.env.WTD_PUBLIC!=="1" && existsSync(resolve(root,"content/models/wtd_war3/units"))) {
  assert(unitMeshes,"已安装 War3 单位模型，缺少 .local/war-art/unit-meshes.json");
}
if(unitMeshes) {
  const ids=Object.keys(unitMeshes);
  assert.equal(new Set(ids.map(id=>id.toLowerCase())).size,ids.length,"War3 单位模型目录存在大小写冲突");
}

// 原图编号区分大小写。地图物件、移植时新增的交互点和共用召唤模板单独对照。
const unitSources={
  hSwitch:"DTlv",hTower:"n00C",
  well:"nfoh",guide:"h00H",north:"hcth",south:"hcth",pier:"hcth",landing:"h00H",eastBank:"h00H",mind:"n00Y",
  wolf:"n013",snake:"o00B",bear:"ngz4",spirit:"n00Q",dragon:"e00B",golem:"e01F",ward:"o002",treant:"efon",spider:"n027"
};

const spells=manifest("spell-fx");
// 召唤单位仍使用原有战斗模板。只按施法技能替换可见模型，避免同为 ward 的图腾与蘑菇互相串图。
function summonSkins() {
  const rows=manifest("summon-meshes");
  if(!rows) return;
  const mapping={wtd_u000_r:"o003",wtd_n01d_r:"n01E",wtd_o00e_w:"u00M",wtd_e01k_w:"n01U"};
  const skins={};
  for(const [key,id] of Object.entries(mapping)) {
    if(rows[id]) skins[key]=checkedUnit(id,rows[id]);
  }
  if(spells && skins.wtd_u000_r) {
    // o003 与 o00B 使用同一枚毒蛇守卫弹。图腾不能普攻，复用不带原生追踪器的脚本弹道及落点。
    const file=spells.bank.attacks.o00B;
    if(file?.includes("/attack_missile_serpentwardmissile_")) {
      const missile=file.replace("/attack_","/"),hit=missile.replace("/missile_","/death_");
      if(spells.assets.includes(missile) && spells.assets.includes(hit))
        Object.assign(skins.wtd_u000_r,{missile,hit});
    }
  }
  // n01U 与 nbzd 的原图武器均为直线 ChimaeraLightningMissile。
  const angel=spells?.bank.attacks.nbzd;
  if(skins.wtd_e01k_w && angel?.includes("/attack_missile_chimaeralightning"))
    skins.wtd_e01k_w.attack=angel;
  const sword=spells?.bank.skills.wtd_o00e_w?.attack ?? spells?.bank.attacks.u00M;
  if(skins.wtd_o00e_w && sword) skins.wtd_o00e_w.attack=sword;
  return skins;
}

export function spellEffects() {
  const summons=summonSkins();
  if(!spells) return summons?{summons}:{};
  const assets=new Set(spells.assets);
  for(const path of assets) {
    assert(/^particles\/wtd_war3\/spells\/[a-z0-9_]+\.(vpcf|vtex)$/.test(path) &&
      existsSync(resolve(root,"game",path+"_c")),"缺少编译后的原图技能资源 "+path);
  }
  const {defaults,skills,east,attacks}=spells.bank;
  for(const group of [defaults,attacks,...Object.values(skills),...Object.values(east)]) {
    for(const path of Object.values(group)) assert(assets.has(path) && path.endsWith(".vpcf"),"无效技能资源 "+path);
  }
  return {defaults,skills,east,motion:spells.bank.motion ?? {},...(summons?{summons}:{})};
}

export function projectile(key,fallback) {
  if(!spells) return fallback;
  const path=spells.bank.attacks[unitSources[key]??key];
  assert(path,"未登记远程弹道 "+key);
  return path;
}

// 本机整套接入，漏编时指出具体资源，避免个别角色悄悄换回 Dota 外观。
export function unitModel(key,model,scale,portrait=false) {
  if(unitMeshes===undefined) return {Model:"models/"+model+".vmdl",ModelScale:scale};
  const id=unitSources[key]??key;
  const row=unitMeshes[id];
  assert(/^[a-zA-Z0-9]{4}$/.test(id) && row,"缺少 War3 单位模型 "+key+" / "+id);
  return checkedUnit(id,row,portrait);
}

function checkedUnit(id,row,portrait=false) {
  const Model="models/wtd_war3/units/"+id.toLowerCase()+"/unit.vmdl";
  assert(existsSync(resolve(root,"content",Model)) && existsSync(resolve(root,"game",Model+"_c")),"单位模型未编译 "+Model);
  if(portrait) {
    const path="panorama/images/heroes/wtd_war3/units/"+id.toLowerCase();
    assert(existsSync(resolve(root,"content",path+".png")) && existsSync(resolve(root,"game",path+"_png.vtex_c")),
      "缺少 NPC 对话头像 "+id);
  }
  assert(Number.isFinite(row.scale) && row.scale>0 && row.scale<=5,"单位模型比例无效 "+id);
  assert(Array.isArray(row.assets) && row.assets.length>0,"缺少单位材质清单 "+id);
  for(const file of row.assets) {
    assert(/^[a-z0-9_]+\.(vmat|vtex)$/.test(file) &&
      existsSync(resolve(root,"game/materials/wtd_war3/units",file+"_c")),"缺少单位材质或纹理 "+id+" / "+file);
  }
  return {Model,ModelScale:row.scale};
}

// 每个角色单独判断，未提供原包、缺主体贴图或未完成本地编译时保持原生外观。
export function importedModel(id) {
  const row=meshes[id];
  if(!row || !/^[A-Z0-9]{4}$/.test(id)) return;
  const Model="models/wtd_war3/"+id.toLowerCase()+"/hero.vmdl";
  if(!existsSync(resolve(root,"content",Model)) || !existsSync(resolve(root,"game",Model+"_c"))) return;
  if(!Number.isFinite(row.scale) || row.scale<=0 || row.scale>5) return;
  // 俯视时细身人形在默认血条下过小。飞翼、坐骑和长柄武器需保留横向空间。
  const large=["N015","N01D","O00K","E01K","N01I","N01J","U00L","O009","N01O","U00J","N016","N011","N017"];
  const slender=["E00D","N01B","H00P","E00O","E00N","H01G","E010","N01P","E015","H01N","N01X","H01K","E01L","E01M","O00I","N01M","H01E",
    "E006","N01S","U000","E00G"];
  const factor=large.includes(id)?1.09:slender.includes(id)?1.33:1.21;
  // 引擎会将接近 1 的预览比例归一化。保持预览、实装和粒子使用相同单位。
  const scale=Number((row.scale*factor).toFixed(6));
  return {Model,ModelScale:Math.abs(scale-1)<.001?1:scale};
}
