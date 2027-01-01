"use strict";
// 私有资源构建。先 bake，再由本机 Workshop Tools 编译，最后 verify 安装清单。
const fs = require("node:fs");
const {join,win32} = require("node:path");
const assert = require("node:assert/strict");
const {PNG} = require("pngjs");
const {render,auraPlane} = require("./war-spell-render.cjs");
const {kv,vpcf,vtex,literal,curve,emitParticle} = require("./war-fx-particles.cjs");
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
const handDurations={weapon:5,rage:8,frenzy:10};
// war3map.w3a 的 abuf 有些先写 2 级 B014，按等级取实际使用的 1 级，再查 w3h 的 TargetArt。
const statusModels={
  A10L:"UnsummonTarget",A11X:"orgia mode6",A12U:"orgia mode4",A14V:"poweraura",A15Y:"holyaurora",
  A10S:"DivineShieldTarget",A12K:"DivineShieldTarget",A10Y:"DrainCaster",
  A00F:"GeneralAuraTarget",A11V:"GeneralAuraTarget",A0I2:"UnholyFrenzyTarget",A0Z1:"MusicTarget",
  A00O:"Aura[green]",S000:"CommandAura",A0PL:"UnholyAura",A0PN:"DrumsCasterHeal",
  // 脚本持续层。war3map.j:9971、12381、26085、16455/16459。
  A0HN:"DivineShieldTarget",A0KN:"HeadhunterWEAPONSRight",A168:"saiyanaura3",A0SL:"xly jhxcom_2000",
  A15T:"HolyBoltMissile", // J25501、25530 四重痛楚蓄满后挂在右手，攻击消耗时清除。
  A0O0:"Phoenix_Missile" // J14242–14246、14289 不屈触发后由 A0NX 挂在左手武器。
};
const teamAuras=new Set(["S000","A0PL","A0PN"]);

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
// CP3.x 独立表示技能半径。未传入时沿用模型原始大小，不占用连线和弹道的方向控制点。
function areaRadius(extent) {
  const domain=3200;
  const op=curve(3,[0,1,domain].map((time,index)=>({time,index})),[extent,1,domain]);
  Object.assign(op.m_InputValue,{m_nType:"PF_TYPE_CONTROL_POINT_COMPONENT",m_nControlPoint:3,m_nVectorComponent:0});
  return op;
}

// 只把弹头附近、全程连续发射的世界空间粒子独立出来。子粒子不锁定 CP0，
// 转向后已发出的尾迹保留在原位置，父粒子停止时一并停止发射。
function trail(emitter,item,key,scale) {
  const file=emitParticle({emitter,cp:0,scale,texture:item.textures[emitter.TextureID],out,dir:folder,
    key:"trail_"+key+"_"+emitter.ObjectId,rate:emitter.EmissionRate});
  assert(file.startsWith(folder),file);
  assets.add(file);
  const def=fs.readFileSync(join(out,file),"utf8");
  for(const [,texture] of def.matchAll(/resource:"([^"]+\.vtex)"/g)) assets.add(texture);
  return {m_ChildRef:file};
}
function bake(path,mode) {
  const item=sources[path];
  assert(item,"未取出模型 "+path);
  const key=mode+"_"+win32.basename(path,".mdx").replace(/[^a-z0-9_]/g,"").slice(0,22)+"_"+win32.basename(item.mdx).slice(0,8);
  if(records.has(key)) return records.get(key)?.file;
  records.set(key,undefined);
  const plane=auraPlane(path,mode);
  const sheet=render(item,mode,true,plane);
  if(!sheet) {
    missing.push({path,mode});
    return;
  }
  const {frames,size,radius,seconds,sequence,trails}=sheet;
  const cols=Math.ceil(Math.sqrt(frames.length)),rows=Math.ceil(frames.length/cols);
  const image=new PNG({width:cols*size,height:rows*size});
  const mks=["packmode flat","sequence 0"];
  for(const [i,frame] of frames.entries()) {
    const x=(i%cols)*size,y=Math.floor(i/cols)*size;
    PNG.bitblt({...frame,width:size,height:size},image,0,0,size,size,x,y);
    mks.push("frame "+key+".png("+[x,y,x+size-1,y+size-1].join(",")+") 1");
  }
  // 右手附魔和双手狂暴按实际增益时长重复 Stand，复用同一张图集。
  const weapon=handDurations[mode];
  if(weapon) {
    const cycle=mks.slice(2);
    for(let i=1;i<Math.round(weapon/seconds);i++) mks.push(...cycle);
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
  const travel=mode==="missile",status=mode==="status",intro=mode==="intro";
  const loop=travel||status;
  const transform={m_nType:"PT_TYPE_CONTROL_POINT",m_nControlPoint:0,m_bUseOrientation:false};
  const operators=[{_class:"C_OP_PositionLock",m_TransformInput:transform}];
  // PositionLock 同步更新当前位置和上一帧位置。脚本飞行显式传入镜头平面上的角度。
  if(travel) operators.push({_class:"C_OP_SetFloat",m_nOutputField:4,m_nSetMethod:"PARTICLE_SET_REPLACE_VALUE",
      m_InputValue:{m_nType:"PF_TYPE_CONTROL_POINT_COMPONENT",m_nControlPoint:1,m_nVectorComponent:0}});
  // 同一精灵按原动作帧率循环，避免上一轮死亡和下一轮补发之间出现空帧。
  if(loop) operators.push({_class:"C_OP_EndCapTimedDecay",m_flDecayTime:.035,m_nOpEndCapState:"PARTICLE_ENDCAP_ENDCAP_ON"});
  else operators.push({_class:"C_OP_Decay"},curve(7,[{index:0,time:0},{index:1,time:weapon ? .98 : .8},{index:2,time:1}],[1,1,0]));
  const life=weapon??seconds;
  const extent=travel?Math.min(190,Math.max(48,radius*.93)):
    mode==="area"?Math.min(425,Math.max(125,radius*1.22)):weapon||status||intro?radius:Math.min(174,Math.max(52,radius));
  if(mode==="area") operators.push(areaRadius(extent));
  const children=trails.map(e=>trail(e,item,key,Math.min(1,extent/radius)));
  const initializers=[{_class:"C_INIT_CreateWithinSphereTransform",m_TransformInput:transform}];
  if(plane!==undefined) {
    // 山坡实测高差 19.6，区域环从 16 抬到 28。沿 60° 镜头回退 12 / tan(60°) 保持投影圆心。
    const areaOffset=mode==="area"?[0,-7,28]:undefined;
    const offset={m_nType:"PVEC_TYPE_LITERAL",m_vLiteralValue:areaOffset??[0,0,plane]};
    initializers.push({_class:"C_INIT_PositionOffset",m_TransformInput:transform,m_bLocalCoords:false,
      m_OffsetMin:offset,m_OffsetMax:offset});
    // 移动或重绑后直接取当帧的控制点高度，避免初始偏移被吸回地面产生横向深度条纹。
    operators.push({_class:"C_OP_SetVec",m_nOutputField:0,m_nSetMethod:"PARTICLE_SET_REPLACE_VALUE",
      m_InputValue:{m_nType:"PVEC_TYPE_CP_RELATIVE_POSITION",m_nControlPoint:0,m_vCPRelativePosition:areaOffset??[0,0,Math.max(16,plane)]}});
  }
  const system={
    _class:"CParticleSystemDefinition",m_nBehaviorVersion:5,m_nMaxParticles:1,m_nInitialParticles:1,
    m_flConstantRadius:extent,m_flConstantLifespan:life,
    ...(children.length?{m_Children:children}:{}),
    ...(plane!==undefined?{m_ConstantNormal:[0,0,1]}:{}),
    m_Initializers:initializers,
    m_Operators:operators,
    m_Renderers:[{_class:"C_OP_RenderSprites",m_vecTexturesInput:[{m_hTexture:base+".vtex"}],
      ...(plane!==undefined?{m_nOrientationType:"PARTICLE_ORIENTATION_ALIGN_TO_PARTICLE_NORMAL"}:{}),
      // 按实际帧数播完整段，含手部附魔的重复段。一次性动作仍由 Decay 在寿命到期时结束。
      m_nAnimationType:"ANIMATION_TYPE_FIXED_RATE",m_bAnimateInFPS:true,m_flAnimationRate:(mks.length-2)/life,
      m_nOutputBlendMode:"PARTICLE_OUTPUT_BLEND_MODE_ALPHA"}]
  };
  write(file,vpcf+kv(system)+"\n");
  records.set(key,{file,path,mode,sequence,frames:frames.length,life,radius,extent,plane,system,
    ...(children.length?{trails:children.map(c=>c.m_ChildRef)}:{})});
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
    for(const code of row.raw.split("+")) if(statusModels[code]) {
      entry.status=bake(source(statusModels[code]),"status");
      // 心剑诀的 B017 仅 0.1 秒。后续 7 秒头顶效果由 war3map.j:22252–22255 控制。
      if(code==="A10Y") entry.statusIntro=bake(source("GeneralAuraTarget"),"intro");
      // 守护者的三种光环各有施法者模型，队友端共享同一种增益模型。
      if(teamAuras.has(code)) entry.allyAura=bake(source("GeneralAuraTarget"),"status");
      if(code==="A00O") entry.hit=bake(source("GeneralAuraTarget"),"hit");
    }
    // A158 与 A15A 共用一个 R 槽，原图切换会先销毁上一形态的光环。
    if(id==="wtd_n01v_r") {
      entry.ghost=bake(source("darklightningaura"),"status");
      entry.human=bake(source("redchakra"),"status");
    }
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
  for(const key of ["wtd_h000_q","wtd_h000_q_fire"])
    bank.skills[key].weapon=bake(canonical(stages[key].weapon),"weapon");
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
  const notes=json(".local/spell-map/east_notes.json").sources;
  const bomb=notes.find(s=>s.raw==="otbr" && s.secondary);
  for(const [id,row] of Object.entries(east)) {
    const effects=bank.east["npc_wtd_east_foe_"+id.toLowerCase()]={};
    for(const [key,path] of Object.entries(row)) {
      const asset=canonical(path);
      if(/(frostwyrm|stormbolt|annihilation)missile\.mdx$/.test(asset)) {
        effects.missile=bake(asset,"missile");
        effects[key]=bake(asset,"death");
      } else if(id==="E002" && key==="flame") effects[key]=bake(asset,"rage");
      else if(id==="nwwd" && key==="blood") effects[key]=bake(asset,"frenzy");
      else effects[key]=bake(asset,"area");
    }
    // 主效果以外的分层、手部和逐目标命中各有独立触发点。
    const extra={
      O005:{warstompcaster:["stomp","area"]},E002:{headhunterweaponsright:["right","rage"]},
      H00M:{purgebufftarget:["impact","hit"]},U003:{impalehittarget:["impact","hit"]},
      hphx:{flamestrike2:["flame2","area"],flamestrike:["flame3","area"],flamestrikeembers:["embers","area"]},
      nwwd:{bloodlustspecial:["right","frenzy"]}
    }[id];
    if(extra) for(const [model,[key,mode]] of Object.entries(extra)) {
      const item=notes.find(s=>s.raw===id && s.secondary && win32.basename(canonical(s.path),".mdx")===model);
      assert(item,id+" 缺少附加层 "+model);
      effects[key]=bake(canonical(item.path),mode);
    }
    if(id==="otbr") effects.missile=bake(canonical(bomb.path),"missile");
  }
  // 只有引擎普攻使用 EndCap 命中子粒子。独立法术的伤害、取消和撞击由游戏脚本决定。
  const invisible={_class:"CParticleSystemDefinition",m_nBehaviorVersion:5,m_nMaxParticles:1,
    m_nInitialParticles:1,m_Operators:[{_class:"C_OP_EndCapTimedDecay",m_flDecayTime:.035}]};
  bank.attacks.N01V=bank.attacks.o002=folder+"instant.vpcf";
  write(bank.attacks.N01V,vpcf+kv(invisible)+"\n");
  function nativeLayer(file,cp,source=fs.readFileSync(join(out,file),"utf8")) {
    const name=folder+"native_"+win32.basename(file);
    assert(/m_nControlPoint = 0\b/.test(source),file);
    write(name,source.replace(/m_nControlPoint = 0\b/g,"m_nControlPoint = "+cp));
    return name;
  }
  const details=json(join(root,"attack-details.json")),arcs=new Map();
  function attackParticle(id,model,impact=true,arc=Number(details[id].arc)) {
    const instant=id==="hrif";
    assert(Number.isFinite(arc) && arc>=0,id);
    const path=canonical(model);
    const flight=instant?undefined:bake(path,"missile");
    const hit=impact && bake(path,instant?"hit":"death");
    const base=folder+(impact?"attack_":"buff_")+win32.basename(flight||hit);
    // 同一弹头可能同时供直线和弧线武器使用，只区分母粒子，贴图和子层仍共用。
    if(!arcs.has(base)) arcs.set(base,arc);
    const attack=arc===arcs.get(base)?base:base.replace(".vpcf","_arc"+Math.round(arc*1000)+".vpcf");
    // 原生普攻只给出起点 CP0、目标 CP1 和速度 CP2。用单粒子驱动 CP3，精灵换帧不能重置飞行位置。
    const system={...invisible,m_Children:[]};
    if(flight) {
      const {m_Children=[],...sprite}=records.get(win32.basename(flight,".vpcf")).system;
      const operators=sprite.m_Operators.map(op=>op._class==="C_OP_SetFloat"
        ?{_class:"C_OP_Orient2DRelToCP",m_nCP:1,m_flRotOffset:0}:op);
      const head=nativeLayer(flight,3,vpcf+kv({...sprite,m_Operators:operators})+"\n");
      system.m_Children.push({m_ChildRef:head});
      for(const trail of m_Children) system.m_Children.push({m_ChildRef:nativeLayer(trail.m_ChildRef,3)});
      system.m_Initializers=sprite.m_Initializers;
      system.m_nBehaviorVersion=12;
      system.m_Operators=[{_class:"C_OP_BasicMovement"},
        {_class:"C_OP_MaxVelocity",m_flMaxVelocity:{m_nType:"PF_TYPE_CONTROL_POINT_COMPONENT",m_nControlPoint:2,m_nVectorComponent:0}},
        {_class:"C_OP_SetControlPointsToParticle",m_nFirstControlPoint:3,m_bSetOrientation:true}];
      // 直线追踪和限速保持不变。按实际路程比例给视觉层叠加 4t(1-t) 的高度，
      // 最后写回 CP3，弹头与轨迹共用。m_nOuputCP 是资源编译器实际使用的字段名。
      if(arc>0) {
        const steps=8,height=t=>4*arc*t*(1-t);
        let from=3;
        for(let i=0;i<steps;i++) {
          const a=i/steps,b=(i+1)/steps,to=i===steps-1?3:4+i%2;
          system.m_Operators.push({_class:"C_OP_CPOffsetToPercentageBetweenCPs",
            m_nStartCP:0,m_nEndCP:1,m_nInputCP:3,m_nOffsetCP:from,m_nOuputCP:to,
            m_flInputMin:a,m_flInputMax:b,m_flInputBias:.5,m_bScaleOffset:true,m_vecOffset:[0,0,height(b)-height(a)]});
          from=to;
        }
      }
      system.m_Operators.push({_class:"C_OP_EndCapTimedDecay",m_flDecayTime:.035,m_nOpEndCapState:"PARTICLE_ENDCAP_ENDCAP_ON"});
      system.m_ForceGenerators=[{_class:"C_OP_AttractToControlPoint",
        m_TransformInput:{m_nType:"PT_TYPE_CONTROL_POINT",m_nControlPoint:1,m_bUseOrientation:false},
        m_fFalloffPower:0,m_fForceAmount:literal(1000000)}];
    }
    if(hit) system.m_Children.push({m_bEndCap:true,m_ChildRef:nativeLayer(hit,1)});
    write(attack,vpcf+kv(system)+"\n");
    return attack;
  }
  for(const [id,model] of Object.entries(attacks)) bank.attacks[id]=attackParticle(id,model);
  for(const key of ["wtd_h000_q","wtd_h000_q_fire","wtd_n015_w","wtd_h01n_q","wtd_n01s_r"])
    bank.skills[key].attack=attackParticle(key.split("_")[1].toUpperCase(),skills[key].missile,false);
  // A0ST 的 Ulsu 指向临时剑魂 u00M，保留项目召唤物的实际普攻速度。
  (bank.skills.wtd_o00e_w??={}).attack=attackParticle("u00M",source("LocustMissile"),true,.15);
  save(join(root,"animations.json"),[...records.values()].filter(Boolean).map(({system,...rest})=>rest));
  save(join(root,"empty.json"),missing);
  bank.motion=require("./war-spell-motion.cjs")(skills,bank.skills);
  bank.motion.wtd_o001_w={...bank.motion.wtd_o001_w,hit:"attach_origin"}; // B003 继承 BHab 的 origin。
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
    for(const code of row.raw.split("+")) if(statusModels[code]) {
      assert(skills[name]?.status?.startsWith(folder+"status_"),name+" 缺少持续效果");
      if(code==="A10Y") assert(skills[name]?.statusIntro?.startsWith(folder+"intro_"),name+" 缺少起手光环");
      if(teamAuras.has(code)) assert(skills[name].allyAura?.startsWith(folder+"status_"),name+" 缺少队友光环");
      if(code==="A00O") assert(skills[name].hit?.startsWith(folder+"hit_"),name+" 缺少治疗光环");
    }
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
  assert(skills.wtd_n01v_r.ghost && skills.wtd_n01v_r.human && skills.wtd_n01v_r.ghost!==skills.wtd_n01v_r.human);
  save(".local/war-art/spell-fx.json",data);
  console.log({particles,textures:available.size-particles,refs});
}

if(process.argv[2]==="bake") build();
else if(process.argv[2]==="verify") verify();
else throw Error("war-spells.cjs bake | verify");
