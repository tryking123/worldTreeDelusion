"use strict";
// 私有资源构建。先 bake，再由本机 Workshop Tools 编译，最后 verify 安装清单。
const fs = require("node:fs");
const {join,win32} = require("node:path");
const assert = require("node:assert/strict");
const {PNG} = require("pngjs");
const {render} = require("./war-spell-render.cjs");
const {kv,vpcf,vtex,literal,curve} = require("./war-fx-particles.cjs");
const folder="particles/wtd_war3/spells/";
const out="content";
const root=".local/spell-source";
const json=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const save=(file,data)=>fs.writeFileSync(file,JSON.stringify(data,null,2)+"\n");
const canonical=p=>p.replaceAll("/","\\").toLowerCase().replace(/\.mdl$/,".mdx");
const sources=json(join(root,"sources.json"));
const byName={};
for(const path in sources) {
  const key=win32.basename(path,".mdx");
  if(byName[key] && byName[key]!==path) byName[key]=false;
  else byName[key]=path;
}
const source=name=>name.includes("\\")?canonical(name):byName[name.toLowerCase()];
const keys=["missile","hit","area","cast"];

// 仅用于无独立物编或脚本美术的动作。按技能的现有效果类别选用本地图同系法术。
const defaults={
  flame:"FlameStrike1",nova:"FrostNovaTarget",quake:"WarStompCaster",water:"CrushingWaveDamage",
  holy:"HolyBoltSpecialArt",blood:"BloodTornado",shadow:"DeathPactTarget",venom:"ChimaeraAcidTargetArt",
  wave:"HowlCaster",grove:"EntanglingRootsTarget",spin:"zhanji-blue",rage:"war3mapImported\\RoarCaster.mdx",guard:"DefendCaster",
  wind:"SpeedTarget",totem:"RaiseSkeleton",departure:"BlinkCaster",arrival:"BlinkTarget",
  arrow:"ColdArrowMissile",shard:"FreezingBreathMissile",ember:"FireBallMissile",orb:"FrostWyrmMissile",
  cut:"CleaveDamageTarget",pierce:"GryphonRiderMissileTarget",hammer:"StampedeMissileDeath",
  spark:"ForkedLightningTarget",chill:"FrostArmorDamage",burn:"BreathOfFireDamage",
  splash:"CrushingWaveDamage",bite:"PoisonStingTarget",biteHeal:"VampiricAuraTarget",crit:"BloodImpact",
  flash:"SpellBreakerAttack",spirit:"DeathCoilSpecialArt",heal:"HolyBoltSpecialArt",
  barrier:"ManaShieldCaster",reflect:"SpellShieldCaster",summon:"feralspiritdone",meteor:"war3mapImported\\InfernalBirth.mdx",
  coldStar:"StarfallTarget"
};
const shots=new Set(["arrow","shard","ember","orb"]);
const records=new Map();
const missing=[];
const assets=new Set();
function write(file,text) {
  fs.writeFileSync(join(out,file),text);
  if(/\.(vtex|vpcf)$/.test(file)) assets.add(file);
}
function bake(path,mode) {
  const item=sources[path];
  assert(item,"未取出模型 "+path);
  const key=mode+"_"+win32.basename(path,".mdx").replace(/[^a-z0-9_]/g,"").slice(0,22)+"_"+win32.basename(item.mdx).slice(0,8);
  if(records.has(key)) return records.get(key)?.file;
  records.set(key,undefined);
  const sheet=render(item,mode);
  if(!sheet) {
    missing.push({path,mode});
    return;
  }
  const {frames,size,radius,seconds,sequence}=sheet;
  const cols=Math.ceil(Math.sqrt(frames.length)),rows=Math.ceil(frames.length/cols);
  const image=new PNG({width:cols*size,height:rows*size});
  const mks=["packmode flat","sequence 0"];
  for(const [i,frame] of frames.entries()) {
    const x=(i%cols)*size,y=Math.floor(i/cols)*size;
    PNG.bitblt({...frame,width:size,height:size},image,0,0,size,size,x,y);
    mks.push("frame "+key+".png("+[x,y,x+size-1,y+size-1].join(",")+") 1");
  }
  const base=folder+key,file=base+".vpcf";
  write(base+".png",PNG.sync.write(image,{deflateLevel:4}));
  write(base+".mks",mks.join("\n")+"\n");
  write(base+".vtex",vtex+kv({
    m_inputTextureArray:[{m_name:"0",m_fileName:base+".mks",m_colorSpace:"srgb",m_typeString:"2D"}],
    m_outputTypeString:"2D",m_outputFormat:"DXT5",m_vClamp:[1,1,1],
    m_textureOutputChannelArray:[{m_srcChannels:"rgba",m_dstChannels:"rgba",m_outputColorSpace:"srgb",
      m_mipAlgorithm:{m_algorithm:"Box"},m_inputTextureArray:["0"]}]
  })+"\n");
  const travel=mode==="missile";
  const transform={m_nType:"PT_TYPE_CONTROL_POINT",m_nControlPoint:0,m_bUseOrientation:false};
  const operators=[{_class:"C_OP_PositionLock",m_TransformInput:transform},{_class:"C_OP_Decay"}];
  // PositionLock 同步更新当前位置和上一帧位置。脚本飞行显式传入镜头平面上的角度。
  if(travel) operators.push({_class:"C_OP_SetFloat",m_nOutputField:4,m_nSetMethod:"PARTICLE_SET_REPLACE_VALUE",
      m_InputValue:{m_nType:"PF_TYPE_CONTROL_POINT_COMPONENT",m_nControlPoint:1,m_nVectorComponent:0}},
    {_class:"C_OP_EndCapTimedDecay",m_flDecayTime:.035,m_nOpEndCapState:1});
  else operators.push(curve(7,[{index:0,time:0},{index:1,time:.65},{index:2,time:1}],[1,1,0]));
  // CP0 由单位、飞行计时器或引擎远程攻击更新。飞行期间重播，销毁时停止发射。
  const life=travel?seconds:Math.min(mode==="area"?1.25:.74,seconds);
  const extent=travel?Math.min(190,Math.max(48,radius*.93)):
    mode==="area"?Math.min(425,Math.max(125,radius*1.22)):Math.min(174,Math.max(52,radius));
  const system={
    _class:"CParticleSystemDefinition",m_nBehaviorVersion:5,m_nMaxParticles:1,m_nInitialParticles:1,
    m_flConstantRadius:extent,m_flConstantLifespan:life,
    ...(travel?{m_Emitters:[{_class:"C_OP_ContinuousEmitter",m_flEmitRate:literal(32)}]}:{}),
    m_Initializers:[{_class:"C_INIT_CreateWithinSphereTransform",m_TransformInput:transform}],
    m_Operators:operators,
    m_Renderers:[{_class:"C_OP_RenderSprites",m_vecTexturesInput:[{m_hTexture:base+".vtex"}],
      m_nAnimationType:"ANIMATION_TYPE_FIT_LIFETIME",m_nOutputBlendMode:"PARTICLE_OUTPUT_BLEND_MODE_ALPHA"}]
  };
  write(file,vpcf+kv(system)+"\n");
  records.set(key,{file,path,mode,sequence,frames:frames.length,life,radius,extent,system});
  return file;
}

function build() {
  fs.mkdirSync(join(out,folder),{recursive:true});
  const bank={defaults:{},skills:{},attacks:{},east:{}};
  const skills=json(".local/spell-map/skills.json");
  const stages=json(".local/spell-map/stages.json");
  const attacks=json(join(root,"attacks.json"));
  assert.equal(Object.keys(skills).length,334);
  for(const [name,model] of Object.entries(defaults)) {
    const mode=shots.has(name)?"missile":/^(flame|nova|quake|water|holy|blood|shadow|venom|wave|grove|spin|meteor|summon)$/.test(name)?"area":"hit";
    const path=source(model);
    assert(path,"无唯一来源 "+model);
    bank.defaults[name]=bake(path,mode);
  }
  for(const [id,row] of Object.entries(skills)) {
    const entry={};
    for(const kind of keys) if(row[kind]) {
      const path=canonical(row[kind]);
      // XHbz 是含落冰和碎片的地面效果，不能把落地后的碎片也绑在空中。
      if(id==="wtd_h007_q" && kind==="missile") {
        entry.missile=bake(canonical(skills.wtd_h01q_w.missile),"missile");
        entry.area=bake(path,"area");
        continue;
      }
      const file=bake(path,kind==="cast"?"hit":kind);
      if(file) entry[kind]=file;
    }
    if(Object.keys(entry).length) bank.skills[id]=entry;
  }
  for(const name of ["wtd_h000_q_fire","wtd_h016_q","wtd_h01q_w","wtd_e007_q","wtd_n01d_q","wtd_o00f_q"]) {
    const row=bank.skills[name];
    if(row.missile && !row.hit) row.hit=bake(canonical(skills[name].missile),"death");
  }
  const arrows=stages.wtd_h000_r.missiles;
  bank.skills.wtd_h000_r.left=bake(canonical(arrows[0]),"missile");
  bank.skills.wtd_h000_r.right=bake(canonical(arrows[2]),"missile");
  bank.skills.wtd_h01q_w.recast=bake(canonical(stages.wtd_h01q_w.recastMissile),"missile");
  for(const [i,path] of stages.wtd_h01e_q.area.entries())
    bank.skills.wtd_h01e_q["tree"+i]=bake(canonical(path),"area");
  for(const [i,path] of stages.wtd_n01l_r.hits.entries())
    (bank.skills.wtd_n01l_r??={})["slash"+i]=bake(canonical(path),"hit");
  const lines=require("./war-spell-lines.cjs").writeLines(out);
  Object.assign(bank.defaults,lines);
  bank.skills.wtd_h007_e.ray=lines.chim;
  for(const file of fs.readdirSync(join(out,folder))) if(/^line_.*\.(vpcf|vtex)$/.test(file)) assets.add(folder+file);
  const east=json(".local/spell-map/east.json");
  for(const [id,row] of Object.entries(json(".local/spell-map/east_variants.json")))
    for(const [key,sizes] of Object.entries(row)) for(const [radius,path] of Object.entries(sizes))
      east[id][key+"_"+radius]=path;
  const bomb=json(".local/spell-map/east_notes.json").sources.find(s=>s.raw==="otbr" && s.secondary);
  for(const [id,row] of Object.entries(east)) {
    const effects=bank.east["npc_wtd_east_foe_"+id.toLowerCase()]={};
    for(const [key,path] of Object.entries(row)) {
      const asset=canonical(path);
      if(/(frostwyrm|stormbolt|annihilation)missile\.mdx$/.test(asset)) {
        effects.missile=bake(asset,"missile");
        effects[key]=bake(asset,"death");
      } else effects[key]=bake(asset,"area");
    }
    if(id==="otbr") effects.missile=bake(canonical(bomb.path),"missile");
  }
  // 只有引擎普攻使用 EndCap 命中子粒子。独立法术的伤害、取消和撞击由游戏脚本决定。
  const invisible={_class:"CParticleSystemDefinition",m_nBehaviorVersion:5,m_nMaxParticles:1,
    m_nInitialParticles:1,m_Operators:[{_class:"C_OP_EndCapTimedDecay",m_flDecayTime:.035}]};
  bank.attacks.N01V=bank.attacks.o002=folder+"instant.vpcf";
  write(bank.attacks.N01V,vpcf+kv(invisible)+"\n");
  function attackParticle(model,instant=false,impact=true) {
    const path=canonical(model);
    const flight=instant?undefined:bake(path,"missile");
    const hit=impact && bake(path,instant?"hit":"death");
    const system=flight?records.get(win32.basename(flight,".vpcf")).system:invisible;
    const attack=folder+(impact?"attack_":"buff_")+win32.basename(flight||hit);
    // 原生投射物的 CP0 偏航与屏幕精灵的正转方向相反，先写标量暂存槽再反向。
    const operators=system.m_Operators.flatMap(op=>op._class==="C_OP_SetFloat"?[
      {_class:"C_OP_RemapControlPointOrientationToRotation",m_nFieldOutput:20},
      {_class:"C_OP_SetFloat",m_nOutputField:4,m_nSetMethod:"PARTICLE_SET_REPLACE_VALUE",
        m_InputValue:{m_nType:"PF_TYPE_PARTICLE_FLOAT",m_nScalarAttribute:20,m_nMapType:"PF_MAP_TYPE_MULT",m_flMultFactor:-1}}
    ]:[op]);
    write(attack,vpcf+kv({...system,m_Operators:operators,...(hit?{m_Children:[{m_bEndCap:true,m_ChildRef:hit}]}:{})})+"\n");
    return attack;
  }
  for(const [id,model] of Object.entries(attacks)) bank.attacks[id]=attackParticle(model,id==="hrif");
  for(const key of ["wtd_h000_q","wtd_h000_q_fire","wtd_n015_w","wtd_h01n_q","wtd_n01s_r"])
    bank.skills[key].attack=attackParticle(skills[key].missile,false,false);
  save(join(root,"animations.json"),[...records.values()].filter(Boolean).map(({system,...rest})=>rest));
  save(join(root,"empty.json"),missing);
  save(join(root,"bank.json"),{bank,assets:[...assets]});
  console.log("资源",assets.size,"技能",Object.keys(bank.skills).length,"弹道",Object.keys(bank.attacks).length,"空动画",missing.length);
  assert(missing.every(s=>s.mode==="death"),"存在空白动画，检查 empty.json");
}

function verify() {
  const data=json(join(root,"bank.json"));
  const available=new Set(data.assets);
  const {defaults,skills,east,attacks}=data.bank;
  const config=fs.readFileSync("src/vscripts/spellFx.ts","utf8").split("export const assets={")[1].split("};")[0];
  for(const [,key] of config.matchAll(/(\w+):"/g)) assert(defaults[key],"缺少默认粒子 "+key);
  for(const [name,row] of Object.entries(json(".local/spell-map/skills.json"))) {
    for(const key of keys) if(row[key]) assert(skills[name]?.[key],name+" 缺少 "+key);
  }
  for(const name in json(join(root,"attacks.json"))) assert(attacks[name],"缺少弹道 "+name);
  for(const [raw,row] of Object.entries(json(".local/spell-map/east.json"))) {
    for(const key in row) assert(east["npc_wtd_east_foe_"+raw.toLowerCase()][key],raw+" 缺少 "+key);
  }
  let refs=0,particles=0;
  for(const file of available) {
    assert(/^particles\/wtd_war3\/spells\/[a-z0-9_]+\.(vtex|vpcf)$/.test(file),file);
    const bytes=fs.readFileSync(join("game",file+"_c"));
    assert(bytes.length>100,file);
    if(!file.endsWith(".vpcf")) continue;
    particles++;
    const source=fs.readFileSync(join(out,file),"utf8");
    for(const [,dependency] of source.matchAll(/resource:"([^"]+)"/g)) {
      assert(available.has(dependency) && bytes.includes(dependency),"编译依赖不一致 "+file+" -> "+dependency);
      refs++;
    }
  }
  const volley=skills.wtd_h000_r;
  assert.equal(new Set([volley.left,volley.missile,volley.right]).size,3);
  assert.equal(skills.wtd_h000_q_fire.missile,volley.missile);
  assert.equal(skills.wtd_h000_q.missile,volley.right);
  assert.notEqual(skills.wtd_h01q_w.recast,skills.wtd_h01q_w.missile);
  save(".local/war-art/spell-fx.json",data);
  console.log({particles,textures:available.size-particles,refs});
}

if(process.argv[2]==="bake") build();
else if(process.argv[2]==="verify") verify();
else throw Error("war-spells.cjs bake | verify");
