"use strict";
// 仅检查本地素材及生成结果。使用与 war-spells.cjs 相同的 NODE_PATH，从仓库根目录运行。
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict"),ts=require("typescript");
const {PNG}=require("pngjs"),{render,auraPlane}=require("./war-spell-render.cjs");
const out=".local/verify-spell-fx",preview=process.argv.includes("--preview");
const text=file=>fs.readFileSync(file,"utf8");
const json=file=>JSON.parse(text(file));
const file=name=>path.join(preview?out:".local/spell-source",name+".json");
const content=name=>path.join(preview?out:".","content",name);
const map=name=>json(".local/spell-map/"+name+".json");
const canonical=s=>s.replaceAll("/","\\").toLowerCase().replace(/\.mdl$/,".mdx");
const {bank,assets}=json(file("bank"));
const all=new Set(assets),animations=json(file("animations"));
const sources=json(".local/spell-source/sources.json"),skills=map("skills"),stages=map("stages"),raw=map("raw");
const models=new Map(animations.map(a=>[a.file,a]));
const totals={animations:animations.length,frames:0,edges:0,darkMissiles:0,trails:0,ground:0};
fs.mkdirSync(out,{recursive:true});
function write(name,rows) {
  const table=rows.map(row=>row.map(v=>String(v??"").replace(/[\t\r\n]/g," ")).join("\t"));
  fs.writeFileSync(path.join(out,name+".tsv"),"\uFEFF"+table.join("\n")+"\n");
}
function load(name) {
  const {outputText}=ts.transpileModule(text("src/vscripts/"+name+".ts"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  const exports={};
  vm.runInNewContext(outputText,{exports});
  return exports;
}

// 循环播放由同一粒子持续换帧，不能等旧粒子死亡后再补发。原生弹头共用脚本飞行的图集。
const fixedRate=new Set(),oneShot=new Set();
function checkRate(file,def,animation,count) {
  assert(animation && animation.life>0,file);
  assert.match(def,/m_nInitialParticles = 1\b/);
  assert.match(def,/m_nMaxParticles = 1\b/);
  assert(!/m_Emitters|C_OP_ContinuousEmitter|ANIMATION_TYPE_FIT_LIFETIME/.test(def),file);
  assert(def.includes('m_nAnimationType = "ANIMATION_TYPE_FIXED_RATE"') && def.includes("m_bAnimateInFPS = true"),file);
  const rate=Number(def.match(/m_flAnimationRate = ([\d.]+)/)?.[1]);
  assert(Math.abs(rate-count/animation.life)<.00001,file+" 帧率 "+rate);
  if(animation.mode==="missile" || animation.mode==="status") {
    assert(!def.includes("C_OP_Decay"),file);
    assert(def.includes("C_OP_EndCapTimedDecay") && def.includes("PARTICLE_ENDCAP_ENDCAP_ON"),file);
    assert.match(def,/m_flDecayTime = 0\.035\b/);
  } else {
    assert(def.includes("C_OP_Decay") && !def.includes("C_OP_EndCapTimedDecay"),file);
    oneShot.add(file);
  }
  fixedRate.add(file);
}

// 亮色冲击波要覆盖八个方向且向外扩展。仅比对图集字节无法发现采样器本身把环压成竖线。
function pulseRadius(data,size,file) {
  const sectors=new Set();
  let sum=0,count=0;
  for(let i=0;i<data.length;i+=4) {
    if(data[i+1]<=135 || data[i+3]<=100) continue;
    const x=i/4%size-size/2,y=Math.floor(i/4/size)-size/2;
    const radius=Math.hypot(x,y);
    if(radius<size*.05) continue;
    sectors.add(Math.floor((Math.atan2(y,x)+Math.PI)*4/Math.PI)%8);
    sum+=radius; count++;
  }
  assert.equal(sectors.size,8,file+" 冲击环方向缺失");
  return sum/count;
}

// 从 MDX 重采样每一帧，按 MKS 中的实际矩形逐行比对 PNG。检查边缘串帧和飞行中途消失。
const frames=[["文件","原图模型","动作","模式","帧数","秒数","最弱帧/峰值","触边帧","独立轨迹数"]];
for(const a of animations) {
  assert.equal(a.plane,auraPlane(a.path,a.mode),a.file);
  const base=content(a.file).slice(0,-5),sheet=render(sources[a.path],a.mode,true,a.plane);
  assert.equal(sheet.sequence,a.sequence,a.file);
  assert.equal(sheet.frames.length,a.frames,a.file);
  const image=PNG.sync.read(fs.readFileSync(base+".png"));
  const rects=[...text(base+".mks").matchAll(/^frame (\S+)\((\d+),(\d+),(\d+),(\d+)\) 1\r?$/gm)];
  const repeat={weapon:5,rage:8,frenzy:10}[a.mode];
  assert.equal(rects.length,a.frames*(repeat?Math.round(repeat/sheet.seconds):1),a.file);
  const {size}=sheet;
  if(path.win32.basename(a.path)==="warstompcaster.mdx") {
    const radiusAt=t=>pulseRadius(sheet.frames[Math.floor(t*a.frames)].data,size,a.file);
    assert(radiusAt(.6)>radiusAt(.3)*1.5,a.file+" 冲击环没有向外扩展");
  }
  let touches=0;
  for(const [index,[,name,left,top,right,bottom]] of rects.entries()) {
    assert.equal(name,path.basename(base)+".png");
    assert.equal(right-left+1,size);assert.equal(bottom-top+1,size);
    const frame=sheet.frames[index%a.frames];
    let edge=0;
    for(let i=0;i<size;i++) {
      const p=((Number(top)+i)*image.width+Number(left))*4;
      const row=image.data.subarray(p,p+size*4);
      assert(row.equals(frame.data.subarray(i*size*4,(i+1)*size*4)),a.file+" 第 "+index+" 帧");
      edge=Math.max(edge,row[3],row.at(-1));
      if(i===0 || i===size-1) for(let j=3;j<row.length;j+=4) edge=Math.max(edge,row[j]);
    }
    if(edge>0) touches++;
  }
  const energy=sheet.frames.map(f=>f.energy),ratio=Math.min(...energy)/Math.max(...energy);
  const particle=text(content(a.file));
  assert(particle.includes("C_OP_PositionLock"),a.file);
  if(a.plane!==undefined) {
    assert(a.plane>=8 && ["status","intro","hit","area"].includes(a.mode),a.file);
    assert(particle.includes('m_nOrientationType = "PARTICLE_ORIENTATION_ALIGN_TO_PARTICLE_NORMAL"'),a.file);
    assert(particle.includes("m_ConstantNormal = [ 0, 0, 1 ]") && particle.includes("C_INIT_PositionOffset"),a.file);
    const area=a.mode==="area";
    const offset=area?[0,-7,28]:[0,0,a.plane];
    assert.deepEqual([...particle.matchAll(/m_vLiteralValue = \[ ([\d, -]+) \]/g)].map(m=>m[1].split(", ").map(Number)),[offset,offset],a.file);
    assert.match(particle,/C_OP_SetVec"[^}]*m_nOutputField = 0[^}]*PVEC_TYPE_CP_RELATIVE_POSITION[^}]*m_nControlPoint = 0/);
    const delta=area?offset:[0,0,Math.max(16,a.plane)];
    assert(particle.includes("m_vCPRelativePosition = [ "+delta.join(", ")+" ]"),a.file);
    totals.ground++;
  } else assert(!particle.includes("PARTICLE_ORIENTATION_ALIGN_TO_PARTICLE_NORMAL"),a.file);
  checkRate(a.file,particle,a,rects.length);
  if(a.mode==="area") {
    if(a.plane!==undefined) {
      const original=render(sources[a.path],a.mode);
      assert.deepEqual([a.frames,a.radius,a.life],[original.frames.length,original.radius,original.seconds],a.file);
      assert.equal(a.extent,Math.min(425,Math.max(125,original.radius*1.22)),a.file);
    }
    assert.match(particle,/m_nOutputField = 3[\s\S]*?m_nControlPoint = 3[\s\S]*?m_nVectorComponent = 0/);
    const points=[...particle.slice(particle.indexOf("m_nOutputField = 3")).matchAll(/x = ([\d.]+)\s+y = ([\d.]+)/g)];
    assert.equal(points.length,3);
    assert(Math.abs(+points[0][2]-a.extent)<.0001);
    assert.deepEqual(points.slice(1).map(p=>[+p[1],+p[2]]),[[1,1],[3200,3200]]);
  }
  if(a.mode==="status") {
    assert.match(a.sequence,/^Stand/);
    assert.equal(a.life,sheet.seconds);
    assert.equal(a.extent,sheet.radius);
    assert(ratio>.01,a.file);
    assert(!particle.includes("m_nOutputField = 7"),a.file);
  }
  if(a.mode==="intro") {
    assert.equal(a.life,.1);
    assert(!particle.includes("C_OP_ContinuousEmitter"));
  }
  if(a.mode==="missile") {
    if(ratio<.01) totals.darkMissiles++;
    assert.match(particle,/C_INIT_CreateWithinSphereTransform[\s\S]*?m_nControlPoint = 0\b/);
    assert.match(particle,/C_OP_PositionLock[\s\S]*?m_nControlPoint = 0\b/);
    assert.match(particle,/m_nOutputField = 4[\s\S]*?m_nControlPoint = 1/);
    assert.match(particle,/m_nOpEndCapState = "PARTICLE_ENDCAP_ENDCAP_ON"/);
    assert.equal(sheet.trails.length,a.trails?.length??0);
    for(const t of a.trails??[]) {
      const def=text(content(t));
      assert(all.has(t) && particle.includes(t) && def.includes("C_OP_BasicMovement"),t);
      assert(!def.includes("C_OP_PositionLock") && def.includes("C_OP_Decay"),t);
      totals.trails++;
    }
  }
  totals.edges+=touches;
  totals.frames+=a.frames;
  frames.push([a.file,a.path,a.sequence,a.mode,a.frames,a.life.toFixed(3),ratio.toFixed(4),touches,sheet.trails.length]);
}
write("frames",frames);
assert.equal(totals.edges,0);
assert.equal(totals.darkMissiles,0);

function checkAsset(file,original,mode) {
  const a=models.get(file);
  assert(a && all.has(file),file||original);
  assert.equal(a.path,canonical(original),file);
  if(mode) assert.equal(a.mode,mode,file);
}
const {roster,asura}=load("roster"),{extraSkills}=load("extraSkills");
const kits=Object.assign({},...["a","b","c","asura"].map(name=>load("kits/"+name).kits));
const profileFile=path.join(out,"abilities.json");
const profile=fs.existsSync(profileFile)?json(profileFile):undefined;
const jassFile=".local/item-lab/j.txt";
const jass=fs.existsSync(jassFile)?text(jassFile).split(/\r?\n/):undefined;
function checkScript(file,lines,point) {
  assert.equal(models.get(file)?.mode,"status",file);
  if(jass) for(const line of lines) {
    const original=jass[line-1].match(/AddSpecialEffectTarget\("([^"]+)".*,"([^"]+)"\)/);
    assert(original,"war3map.j:"+line);
    assert.equal(original[2],point);
    checkAsset(file,original[1].replaceAll("\\\\","\\"),"status");
  }
  return "war3map.j:"+lines.join(",");
}
let statusCount=0;
const modes={passive:"被动",self:"自身",auto:"切换",ally:"友方",enemy:"敌方",point:"点地"};
const report=[["英雄编号","英雄","技能","内部名","原图编号","来源","施法","命中","范围","飞行","其余阶段","挂点及速度","检查结论","目标","物编和 Buff 补充参考"]];
const byRaw=new Map(),entries=["cast","hit","area","missile"];
for(const row of [...roster,asura]) {
  const [id,hero]=row;
  for(const [i,ids] of row.at(-1).entries()) {
    const name="wtd_"+id.toLowerCase()+"_"+"qwer"[i],variants=[name];
    if(skills[name+"_fire"]) variants.push(name+"_fire");
    assert.equal(variants.map(key=>skills[key].raw).join("+"),ids,name);
    for(const key of variants) {
      const rec=skills[key],fx=bank.skills[key]??{};
      for(const code of rec.raw.split("+")) {
        // A0XU 和 A0XQ 被多个英雄共用，不能用缓存中最后登记的英雄覆盖其他关联。
        assert(raw[code],code);
        if(!byRaw.has(code)) byRaw.set(code,[]);
        byRaw.get(code).push(key);
      }
      const source={...rec.source};
      if(key==="wtd_o00e_w") source.attack="A0ST Ulsu -> u00M missileart";
      if(key==="wtd_n01o_q") source.hit="A10O -> B024 targetart";
      const script={wtd_o004_r:[9971],wtd_n010_w:[12381],wtd_e01m_r:[26085],wtd_h014_r:[16455,16459],wtd_e01l_q:[25501]}[key];
      if(script) {
        source.status=checkScript(fx.status,script,key==="wtd_n010_w"?"overhead":key==="wtd_e01l_q"?"hand right":"origin");
        statusCount++;
      } else if(key==="wtd_h00y_e") {
        if(jass) {
          assert(jass[14241].includes("UNIT_STATE_MAX_LIFE)*0.15"));
          assert(jass[14245].includes("UnitAddAbility") && jass[14245].includes("'A0NX'"));
          assert(jass[14288].includes("UnitRemoveAbility") && jass[14288].includes("'A0NX'"));
        }
        source.status="war3map.j:14242–14246,14289 -> A0NX targetart (left,weapon)";
        checkAsset(fx.status,profile?.A0NX?.paths.targetart??"Abilities\\Weapons\\PhoenixMissile\\Phoenix_Missile.mdl","status");
        statusCount++;
      } else if(key==="wtd_n01v_r") {
        source.ghost=checkScript(fx.ghost,[24804],"origin");
        source.human=checkScript(fx.human,[24993],"origin");
        statusCount++;
      } else if(fx.status) {
        statusCount++;
        const code=rec.raw.split("+")[0];
        const buff={A10L:"B023",A10Y:"B017",A11X:"B028",A12U:"B02C",A14V:"B02K",A15Y:"B02L",A10S:"B025",A12K:"BHds",
          A00F:"B001",A11V:"B027",A0I2:"B00R",A0Z1:"B01Z",A00O:"B003",S000:"B017",A0PL:"B018",A0PN:"B01A"}[code];
        assert(buff,key);
        const aura=["S000","A0PL","A0PN"].includes(code);
        const stage=code==="A10Y"?"statusIntro":aura?"allyAura":code==="A00O"?"hit":"status";
        assert.equal(models.get(fx.status)?.mode,"status",key);
        source[stage]=code+" -> "+buff+" targetart";
        if(profile) checkAsset(fx[stage],profile[code].links[buff].targetart,stage==="statusIntro"?"intro":stage==="hit"?"hit":"status");
        if(stage==="statusIntro") {
          source.status="war3map.j:22252–22255";
          checkAsset(fx.status,"Abilities\\Spells\\Other\\Drain\\DrainCaster.mdl","status");
        } else if(aura || code==="A00O") {
          source.status=code+" targetart";
          if(profile) checkAsset(fx.status,profile[code].paths.targetart,"status");
          if(code==="A00O") assert.equal(bank.motion[key]?.hit,"attach_origin");
        }
      }
      for(const k of entries) if(rec[k]) {
        if(key==="wtd_h007_q" && k==="missile") {
          checkAsset(fx.area,rec[k],"area");
          checkAsset(fx.missile,skills.wtd_h01q_w.missile,"missile");
        } else checkAsset(fx[k],rec[k],k==="cast"?"hit":k);
      }
      const stage=stages[key];
      if(stage?.weapon) checkAsset(fx.weapon,stage.weapon,"weapon");
      if(stage?.recastMissile) checkAsset(fx.recast,stage.recastMissile,"missile");
      stage?.area?.forEach((p,i)=>checkAsset(fx["tree"+i],p,"area"));
      stage?.hits?.forEach((p,i)=>checkAsset(fx["slash"+i],p,"hit"));
      stage?.missiles?.forEach((p,i)=>checkAsset(fx[["left","missile","right"][i]],p,"missile"));
      for(const value of Object.values(fx)) assert(all.has(value),value);
      const others=Object.entries(fx).filter(([k])=>!entries.includes(k)).map(([k,v])=>k+"="+path.basename(v));
      const reference=new Set(),mode=kits[id][i].mode;
      if(profile) for(const code of rec.raw.split("+")) {
        const info=profile[code];
        if(!info) continue;
        for(const p of [info.paths,...Object.values(info.links)]) for(const paths of Object.values(p))
          for(const name of paths.split(",")) if(!entries.some(k=>rec[k] && canonical(name)===canonical(rec[k])))
            reference.add(path.win32.basename(name));
      }
      report.push([id,hero,row.at(-2)[i],key,rec.raw,JSON.stringify({...source,stage:stage?.source}),
        ...entries.map(k=>fx[k]&&path.basename(fx[k])),others.join(" "),JSON.stringify(bank.motion[key]??{}),
        Object.keys(fx).length?"独立资源已核对":"未配置独立资源，需结合被动或通用效果检查",
        modes[mode]??mode,profile?[...reference].join(" "):"未读取额外物编"]);
    }
  }
}
assert.equal(report.length-1,Object.keys(skills).length);
assert.equal(statusCount,23);
assert.equal(byRaw.size,Object.keys(raw).length);
for(const [code,keys] of byRaw) assert(keys.some(k=>k.replace(/_fire$/,"")===raw[code].key),code);
write("skills",report);

// 成长档案中的专属被动、组合和转生可能共用基础技能，单列以免当成独立施法。
const extra=[["英雄编号","类别","名称","原图编号","关联四槽或变体","可对应的四槽资源","另有物编或 Buff 来源的编号"]];
for(const [id,list] of Object.entries(extraSkills)) for(const item of list) {
  const keys=new Set(item.ids.flatMap(code=>byRaw.get(code)??[]).filter(k=>k.startsWith("wtd_"+id.toLowerCase()+"_")));
  const effects=[...new Set([...keys].flatMap(k=>Object.values(bank.skills[k]??{})))];
  const additional=item.ids.filter(code=>!byRaw.has(code) && profile?.[code] &&
    (Object.keys(profile[code].paths).length || Object.keys(profile[code].links).length));
  extra.push([id,item.kind,item.name,item.ids.join(" "),[...keys].join(" "),
    effects.map(f=>path.basename(f)).join(" "),profile?additional.join(" "):"未读取额外物编"]);
}
write("extra",extra);

const east=[["单位编号","阶段","半径","原图模型","参考来源","已映射阶段","说明"]];
for(const row of map("east_notes").sources) {
  const effects=bank.east["npc_wtd_east_foe_"+row.raw.toLowerCase()];
  const matches=Object.entries(effects).filter(([,file])=>models.get(file)?.path===canonical(row.path));
  assert(matches.length,row.raw+" "+row.key);
  east.push([row.raw,row.key,row.radius,row.path,row.source,matches.map(([k])=>k).join(" ")||"未单独映射",row.note]);
}
write("east",east);
// 原生攻击共享一个只做运动的母粒子。头部可循环，但不能在换帧后把 CP3 退回发射点。
const nativeUsed=new Set(),drivers=new Set(),arcs=new Set();
function checkArc(file,def,arc) {
  const segments=[...def.matchAll(/C_OP_CPOffsetToPercentageBetweenCPs"([^}]*)/g)];
  if(!arc) return assert.equal(segments.length,0,file);
  assert.equal(segments.length,8,file);
  arcs.add(file);
  const ops=segments.map(([,op])=>{
    const p=Object.fromEntries([...op.matchAll(/(m_\w+) = ([\d.]+)/g)].map(([,key,value])=>[key,+value]));
    assert.deepEqual([p.m_nStartCP,p.m_nEndCP,p.m_nInputCP,p.m_flInputBias],[0,1,3,.5],file);
    assert(op.includes("m_bScaleOffset = true"),file);
    const height=Number(op.match(/m_vecOffset = \[ 0, 0, ([-.\d]+) \]/)?.[1]);
    return {...p,height};
  });
  // 用生成结果反算全程高度，确认起点、终点都归零，峰值对应原图弧度。
  for(let i=0;i<=128;i++) {
    const t=i/128,z={3:0};
    for(const op of ops) {
      const f=Math.max(0,Math.min(1,(t-op.m_flInputMin)/(op.m_flInputMax-op.m_flInputMin)));
      z[op.m_nOuputCP]=z[op.m_nOffsetCP]+op.height*f;
    }
    const error=Math.abs(z[3]-4*t*(1-t)*arc);
    assert(error<=(i%16?arc/64:0)+1e-6,file+" t="+t+" 高度误差 "+error);
  }
}
function nativeLayer(source,cp) {
  const name=source.replace(/\/([^/]+)$/,"/native_$1");
  assert(all.has(name),name);
  nativeUsed.add(name);
  const def=text(content(name)),base=text(content(source));
  if(name.includes("/native_missile_")) {
    checkRate(name,def,models.get(source),models.get(source).frames);
    assert(def.includes("C_OP_PositionLock"),name);
    assert(!def.includes("m_Children") && !def.includes("C_OP_BasicMovement"),name);
    const texture=source.replace(/\.vpcf$/,".vtex");
    assert(def.includes(texture),name);
    assert.match(def,/C_OP_Orient2DRelToCP[^}]*?m_nCP = 1\b[^}]*?m_flRotOffset = 0\b/);
    const points=[...def.matchAll(/m_nControlPoint = (\d+)/g)].map(m=>+m[1]);
    assert.deepEqual(points,[3,3],name);
  } else {
    if(models.has(source)) checkRate(name,def,models.get(source),models.get(source).frames);
    assert(base.includes("m_nControlPoint = 0"),source);
    assert.equal(def,base.replace(/m_nControlPoint = 0\b/g,"m_nControlPoint = "+cp),name);
  }
  return name;
}
function checkAttack(id,file,model,instant=false,buff=false) {
  assert(all.has(file),file);
  const def=text(content(file)),expected=[];
  if(!model) {
    assert(["N01V","o002"].includes(id) && file.endsWith("/instant.vpcf"),id);
    assert(!def.includes("m_Renderers") && !def.includes("m_Children"),id);
    return ["无","无","无独立弹道"];
  }
  if(!instant) {
    drivers.add(file);
    assert.match(def,/m_nMaxParticles = 1\b[\s\S]*?m_nInitialParticles = 1\b/);
    assert.match(def,/C_INIT_CreateWithinSphereTransform[\s\S]*?m_nControlPoint = 0\b/);
    assert.match(def,/C_OP_BasicMovement[\s\S]*?C_OP_MaxVelocity[\s\S]*?C_OP_SetControlPointsToParticle[\s\S]*?m_nFirstControlPoint = 3\b[\s\S]*?m_bSetOrientation = true/);
    // 旧字段 m_nOverrideCP、m_nControlPointNumber 会被本机的资源编译器静默丢弃。
    assert.match(def,/C_OP_MaxVelocity[^}]*?m_flMaxVelocity = \{[^}]*?PF_TYPE_CONTROL_POINT_COMPONENT[^}]*?m_nControlPoint = 2\b[^}]*?m_nVectorComponent = 0\b/);
    assert.match(def,/C_OP_AttractToControlPoint[\s\S]*?m_TransformInput = \{[^}]*?PT_TYPE_CONTROL_POINT[^}]*?m_nControlPoint = 1\b/);
    assert(!/C_OP_PositionLock|C_OP_ContinuousEmitter|m_Renderers/.test(def),file);
    assert(def.includes("PARTICLE_ENDCAP_ENDCAP_ON"),file);
    const unit=buff?id.split("_")[1].toUpperCase():id;
    checkArc(file,def,unit==="u00M"?.15:Number(details[unit].arc));
    const original=file.replace(buff?"/buff_":"/attack_","/").replace(/_arc\d+\.vpcf$/,".vpcf");
    checkAsset(original,model,"missile");
    expected.push(nativeLayer(original,3));
    for(const trail of models.get(original).trails??[]) expected.push(nativeLayer(trail,3));
  }
  const hit=!buff && animations.find(a=>a.mode===(instant?"hit":"death") && a.path===canonical(model));
  if(hit) expected.push(nativeLayer(hit.file,1));
  const children=[...def.matchAll(/m_ChildRef = resource:"([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(children,expected,id);
  const endcaps=[...def.matchAll(/m_bEndCap = true\s+m_ChildRef = resource:"([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(endcaps,hit?[expected.at(-1)]:[],id);
  return [children.some(v=>v.includes("/native_trail_"))?"有":"无",hit?"有":"无",
    instant?"CP1 即时命中":"CP0 起点 / CP1 命中 / CP2 速度 / CP3 弹头"+(arcs.has(file)?" / CP4、5 弧线":""),...children];
}
const attacks=[["编号","原图名称","原图模型","弹道文件","原图速度","原图弧度","原图追踪","独立轨迹","命中子粒子","控制点","原生分层"]];
const details=json(".local/spell-source/attack-details.json");
for(const [id,file] of Object.entries(bank.attacks)) {
  const info=details[id];
  const [trail,hit,cp,...children]=checkAttack(id,file,info?.art,id==="hrif");
  attacks.push([id,info?.name,info?.art,file,info?.speed,info?.arc,info?.homing,trail,hit,cp,children.join(" ")]);
}
write("attacks",attacks);
const buffs=[["技能","原图模型","强化普攻","独立轨迹","命中子粒子","控制点","原生分层"]];
const summon=bank.skills.wtd_o00e_w.attack;
assert.equal(skills.wtd_o00e_w.raw,"A0ST");
checkAttack("u00M",summon,"Abilities\\Weapons\\LocustMissile\\LocustMissile.mdl");
for(const [name,row] of Object.entries(bank.skills)) if(row.attack && name!=="wtd_o00e_w") {
  const model=skills[name].missile;
  const [trail,hit,cp,...children]=checkAttack(name,row.attack,model,false,true);
  buffs.push([name,model,row.attack,trail,hit,cp,children.join(" ")]);
}
assert.equal(buffs.length-1,5);
assert.deepEqual([...nativeUsed].sort(),assets.filter(f=>f.includes("/native_")).sort());
write("buff-attacks",buffs);
console.log({...totals,skills:report.length-1,withArt:Object.keys(bank.skills).length,statusCount,extra:extra.length-1,
  drivers:drivers.size,arcDrivers:arcs.size,nativeLayers:nativeUsed.size,buffAttacks:buffs.length-1,fixedRate:fixedRate.size,
  oneShot:oneShot.size,attackRows:attacks.length-1,east:east.length-1,unmappedEast:east.filter(r=>r[5]==="未单独映射").length});
