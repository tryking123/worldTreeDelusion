"use strict";
// 离线核对本机 MDX、导出动作和实际的模型特效脚本。需沿用 war-fx.cjs 的 NODE_PATH。
// 默认读取游戏 KV。也可传入转换中的 particles.json，先验证时间窗再编译资源。
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const assert=require("node:assert/strict"),ts=require("typescript");
const {vec3,quat}=require("gl-matrix");
const {examine}=require("./war-fx.cjs");
const root=path.resolve(__dirname,"../.."),out=path.resolve(root,process.argv[3]||".local/model-fx-review");
const text=file=>fs.readFileSync(path.resolve(root,file),"utf8");
const actions=["idle","walk","attack","cast","death"];
const activity=["IDLE","RUN","ATTACK","CAST_ABILITY_1","DIE"];
const sources=JSON.parse(text(".local/fx-analysis/sources.json"));
function readKv(){
  const tokens=text("game/scripts/npc/wtd_model_fx.txt").match(/"[^"]*"|[{}]/g);
  let i=0;
  function value(){
    const token=tokens[i++];
    if(token!=="{") return JSON.parse(token);
    const data={};
    while(tokens[i]!=="}"){
      const key=value();
      assert(!Object.hasOwn(data,key),key);
      data[key]=value();
    }
    i++;
    return data;
  }
  assert.equal(value(),"WtdModelFx");
  return value();
}
const bank=process.argv[2]?JSON.parse(text(process.argv[2])):readKv();
const rows=[],totals={hero:0,unit:0,particles:0,groups:0,attachments:0,hands:0,windows:0,poses:0,ribbons:0,ribbonPoses:0,
  samples:0,handles:0,hiddenFaces:0,hiddenFrames:0,waterFrames:0,waterPoses:0};
const labels=Object.fromEntries([...text("game/resource/addon_schinese.txt").matchAll(/"(npc_\w+)"\s+"([^"]+)"/g)].map(([,id,label])=>[id,label]));
const names={};
for(const [,id,file] of text("game/scripts/npc/npc_units_custom.txt").matchAll(/"(npc_wtd_\w+)"\s*\{[^{}]*?"Model"\s+"(models\/wtd_war3\/[^"]+)"/g)){
  const key=id.replace("npc_wtd_preview_","npc_dota_hero_wtd_");
  (names[file]??=new Set()).add(labels[key]??id);
}
const weaponFile=".local/warstats-orig/all.json";
const weapons=fs.existsSync(path.resolve(root,weaponFile))?JSON.parse(text(weaponFile)):{};
let now=0;
const open=new Map(),env={};
const globals={
  getfenv:()=>env,LoadKeyValues:()=>bank,GameRules:{GetGameTime:()=>now},
  IsServer:()=>true,IsValidEntity:u=>!u.deleted,IsMarkedForDeletion:()=>false,
  GameActivity:{DOTA_ATTACK:2,DOTA_CAST_ABILITY_1:3,DOTA_CAST_ABILITY_4:4},
  ParticleAttachment:{ABSORIGIN_FOLLOW:1,POINT_FOLLOW:2},
  ParticleManager:{
    CreateParticle(file,attach,u){
      assert.equal(attach,1);
      const id=++totals.handles;
      open.set(id,{file,u,slots:[]});
      return id;
    },
    SetParticleControlEnt(id,cp,u,attach,name){
      const p=open.get(id);
      assert(p.u===u && attach===2 && name==="wfx"+cp);
      p.slots.push(cp);
    },
    DestroyParticle(id){assert(!open.get(id).destroyed);open.get(id).destroyed=true;},
    ReleaseParticleIndex(id){assert(open.get(id).destroyed);open.delete(id);}
  }
};
function load(file){
  const src=text("src/vscripts/"+file+".ts");
  const {outputText}=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  vm.runInNewContext(outputText,{...globals,exports,require:name=>{assert.equal(name,"./modelFx");return runtime;}});
  return exports;
}
const runtime=load("modelFx");
load("wtd_model_fx");

function fixture(model,lengths){
  const u={
    seq:"idle0",cycle:0,alive:true,hidden:false,
    GetModelName:()=>model,GetSequence:()=>u.seq,GetCycle:()=>u.cycle,GetAttackSpeed:()=>2,
    SequenceDuration:name=>lengths[name],StartGesture:n=>u.playing=n,IsAlive:()=>u.alive,
    IsNull:()=>false,IsHexed:()=>false,IsOutOfGame:()=>false,IsInvisible:()=>u.hidden,
    GetRenderAlpha:()=>255,GetAbsOrigin:()=>[11,22,33],FindModifierByName:()=>u.mod,
    AddNewModifier(){
      u.mod={...env.modifier_wtd_model_fx,GetParent:()=>u,StartIntervalThink(){},
        ForceRefresh(){this.OnRefresh();},Destroy(){this.OnDestroy();delete u.mod;}};
      u.mod.OnCreated();
    }
  };
  runtime.syncModelFx(u);
  return u;
}

function spans(g,action){return !g[action]?[]:g[action].split(",").map(pair=>pair.split("-").map(Number));}
function checkHandles(u,groups,action,ms){
  const expected=Object.keys(groups).filter(k=>spans(groups[k],action).some(([a,b])=>ms>=a && ms<b));
  assert.deepEqual(Object.keys(u.mod.handles).sort(),expected.sort(),[u.GetModelName(),action,ms].join(" "));
  for(const k of expected){
    const g=groups[k],p=open.get(u.mod.handles[k]);
    assert.equal(p.file,g.path);
    assert.deepEqual(p.slots,Array.from({length:+g.count},(_,i)=>+g.first+i));
  }
  assert.equal(open.size,expected.length);
  totals.samples++;
}

function simulate(ctx,lengths,groups){
  const u=fixture(ctx.file,lengths),m=u.mod;
  if(!ctx.fx.length){assert(!m);return;}
  assert(m);
  const attack={attacker:u,record:123},spell={unit:u,ability:{IsNull:()=>false,IsItem:()=>false}};
  for(const [i,name] of actions.entries()){
    const ms=ctx.clips[name].ms,times=new Set([0,ms/2,ms-.25]);
    for(const g of Object.values(groups)) for(const [a,b] of spans(g,name)){
      totals.windows++;
      for(const t of [a-.25,a+.25,b-.25,b+.25]) if(t>=0 && t<ms) times.add(t);
    }
    const seq=name+i,points=[...times].sort((a,b)=>a-b);
    u.seq=seq;
    if(i===4){u.alive=false;m.OnDeath({unit:u});}
    const start=now;
    for(const t of points){
      u.cycle=t/ms;
      now=start+t/1000;
      m.OnIntervalThink();
      checkHandles(u,groups,name,t);
    }
    now+=1;
    if(i!==2 && i!==3) continue;
    u.seq="walk1";u.cycle=0;m.OnRefresh();
    for(const manual of [false,true]){
      const start=now;
      if(manual){runtime.playModelGesture(u,name);assert.equal(u.playing,i);}
      else if(i===2) m.OnAttackStart(attack);
      else m.OnAbilityStart(spell);
      for(const t of points){
        now=start+lengths[seq]*t/ms/(!manual && i===2?2:1);
        if(!manual && i===3 && t===ms/2) m.OnAbilityExecuted(spell);
        m.OnIntervalThink();
        checkHandles(u,groups,name,t);
      }
      now+=1;m.OnIntervalThink();checkHandles(u,groups,"walk",0);
    }
    if(i===2){m.OnAttackStart(attack);m.OnAttackCancelled(attack);checkHandles(u,groups,"walk",0);}
  }
  m.OnIntervalThink();assert.equal(open.size,0);
  u.seq="idle0";u.cycle=0;u.alive=true;m.OnRespawn({unit:u});checkHandles(u,groups,"idle",0);
  u.hidden=true;m.OnIntervalThink();assert.equal(open.size,0);
  u.hidden=false;m.OnIntervalThink();checkHandles(u,groups,"idle",0);
  runtime.syncModelFx(u,true);assert.equal(open.size,0);
  runtime.syncModelFx(u);u.deleted=true;u.mod.OnIntervalThink();assert.equal(open.size,0);
}

// MDX 飘带的上下边沿局部 Y 轴展开。首段按原图骨骼求出，后续各段回溯相应寿命的历史帧。
function checkRibbons(ctx,name,first,frames){
  const {report,renderer,num}=ctx,clip=ctx.clips[name],loop=name==="idle" || name==="walk";
  for(const {e,peak} of ctx.ribbons){
    const segments=Math.min(18,Math.max(2,Math.ceil(e.LifeSpan*peak)));
    const alpha=typeof e.Alpha==="number"?e.Alpha:Math.max(...e.Alpha.Keys.map(k=>k.Vector[0]));
    const edges=frames.map((_,i)=>{
      clip.sample(i*clip.ms/clip.n,true);
      const matrix=renderer.rendererData.nodes[e.ObjectId].matrix;
      const visible=num(e.Visibility,0)>0 && num(e.EmissionRate)>0;
      return [-num(e.HeightBelow),num(e.HeightAbove)].map(height=>{
        const point=Array.from(e.PivotPoint);
        if(visible && alpha) point[1]+=height*num(e.Alpha,1)/alpha;
        return vec3.transformMat4([],point,matrix).map(x=>x/(report.sourceScale||1));
      });
    });
    for(let j=0;j<=segments;j++){
      const age=e.LifeSpan*j/segments;
      for(const [i,frame] of frames.entries()){
        const back=i-age*1000*clip.n/clip.ms;
        const time=back>=0?back:loop?((back%clip.n)+clip.n)%clip.n:0;
        const k=Math.floor(time);
        for(let side=0;side<2;side++){
          const p=vec3.lerp([],edges[k][side],edges[Math.min(clip.n,k+1)][side],time-k);
          p[2]-=(e.Gravity||0)*age*age/2;
          assert(vec3.distance(frame[first+side],p)<.001,ctx.file+" "+name+" 飘带 "+e.Name+" 帧 "+i+" 段 "+j);
          totals.ribbonPoses++;
        }
      }
      first+=2;
    }
  }
}

// 水纹底图与高光共用几何和 UV，分别按各自的 MDX 时间轴采样。
function checkWater(ctx){
  const {source,model,key}=ctx;
  const {decodeBLP,getBLPImageData}=require("war3-model"),{PNG}=require("pngjs");
  const entries=text("content/"+source.dir+"wfx_body.smd").split(/\r?\ntriangles\r?\n/)[1].trim().split(/\r?\n/);
  const mesh=new Map();
  for(let i=0;i<entries.length-1;i+=4){
    if(!mesh.has(entries[i])) mesh.set(entries[i],[]);
    mesh.get(entries[i]).push(...entries.slice(i+1,i+4));
  }
  for(const i of [0,1]){
    const g=model.Geosets[i],layers=model.Materials[g.MaterialID].Layers;
    let base;
    for(const [j,layer] of layers.entries()){
      const name="wf_"+key+"_"+(i+(j===0?7:2)),lines=mesh.get(name);
      assert.equal(lines.length,g.Faces.length,name);
      if(j===0)base=lines;
      else assert.deepEqual(lines,base,"水纹主体与高光顶点不一致");
      const material=text("content/materials/wtd_war3/fx/"+name+".vmat");
      const ms=model.GlobalSequences[layer.TextureID.GlobalSeqId];
      const scroll=model.GlobalSequences[model.TextureAnims[layer.TVertexAnimId].Translation.GlobalSeqId];
      assert(material.includes("floor(frac(time() / "+ms/1000+") * 8.0) / 8.0")&&material.includes("frac(time() / "+scroll/1000+")"),name);
      const png=PNG.sync.read(fs.readFileSync(path.resolve(root,"content",material.match(/TextureColor "([^"]+)"/)[1])));
      const uv=g.TVertices[layer.CoordId];
      for(const [k,index] of g.Faces.entries()){
        const [u,v]=lines[k].split(" ").slice(7,9).map(Number);
        assert(Math.abs(u*32-1-uv[index*2])<.00002&&Math.abs(1-v-uv[index*2+1])<.00001,name+" 水纹坐标");
      }
      for(const [frame,k] of layer.TextureID.Keys.entries()){
        assert.equal(frame,Math.floor((k.Frame+.5)*8/ms));
        const src=fs.readFileSync(path.resolve(root,source.textures[k.Vector[0]]));
        const image=getBLPImageData(decodeBLP(new Uint8Array(src).buffer),0);
        assert.equal(png.width,image.width*32);assert.equal(png.height,image.height);
        for(let y=0;y<image.height;y++){
          const stride=image.width*4,offset=y*png.width*4+frame*4*stride;
          const row=png.data.subarray(offset,offset+stride);
          for(let p=1;p<4;p++)assert(row.equals(png.data.subarray(offset+p*stride,offset+(p+1)*stride)));
          if(j===0)assert(row.equals(Buffer.from(image.data.subarray(y*stride,(y+1)*stride))),name+" 第 "+frame+" 帧");
        }
        totals.waterFrames++;
      }
    }
  }
}

// 用渲染器最终绑定的 Alpha 轨道判定隐藏帧。按 Source 2 的三个 8 位权重还原
// 顶点，防止导出时引用静态占位层，或在图层完全透明时留下一片可见的三角面。
function checkLayers(ctx){
  const {model,renderer,file,source,layers,num}=ctx;
  const hidden=[];
  for(const [index,layer] of layers.entries()){
    const {i,l,ga}=layer;
    assert.equal(ga,renderer.rendererData.geosetAnims[i],file+" g"+i+" 未绑定最终透明度轨道");
    assert(Math.round(layer.peak*255)>0,file+" g"+i+" 未剔除透明层");
    if(layer.min<1e-10) hidden.push({mat:"wf_"+ctx.key+"_"+(index+ctx.ribbons.length),i,l,ga,faces:[]});
  }
  for(const [i,g] of model.Geosets.entries()){
    const track=renderer.rendererData.geosetAnims[i];
    const sourceTracks=model.GeosetAnims.filter(a=>a.GeosetId===i);
    if(sourceTracks.length<2) continue;
    assert.equal(track,sourceTracks.at(-1),file+" g"+i);
    for(const l of model.Materials[g.MaterialID].Layers) if(l.FilterMode===3||l.FilterMode===4){
      let peak=0;
      for(const clip of Object.values(ctx.clips)){
        clip.select();
        for(let k=0;k<=clip.n;k++){
          clip.sample(clip.ms*k/clip.n);
          peak=Math.max(peak,num(l.Alpha,1)*num(track.Alpha,1));
        }
      }
      assert.equal(layers.some(x=>x.i===i&&x.l===l),Math.round(peak*255)>0,file+" g"+i+" 最终轨道可见性错误");
    }
  }
  if(!hidden.length) return;
  const [header,body]=text("content/"+source.dir+"wfx_body.smd").split(/\r?\ntriangles\r?\n/);
  const ref=[];
  for(const line of header.split(/\r?\ntime 0\r?\n/)[1].trim().split(/\r?\n/)){
    if(line==="end") break;
    const [b,x,y,z]=line.split(" ").map(Number);
    ref[b]=[x,y,z];
  }
  const entries=body.trim().split(/\r?\n/);
  const byMat=new Map(hidden.map(h=>[h.mat,h]));
  for(let i=0;i<entries.length-1;i+=4){
    const layer=byMat.get(entries[i]);
    if(!layer)continue;
    layer.faces.push(entries.slice(i+1,i+4).map(line=>{
      const values=line.split(" ").map(Number),links=[];
      assert(values[9]>=1&&values[9]<=3,file+" "+layer.mat+" SMD 权重数量超限");
      for(let k=0;k<values[9];k++){
        const b=values[10+k*2],w=Math.round(values[11+k*2]*255);
        links.push([b,w]);
      }
      assert.equal(links.reduce((s,[,w])=>s+w,0),255,file+" "+layer.mat+" 权重归一化");
      const offset=values.slice(1,4);
      for(const [b,w] of links) vec3.scaleAndAdd(offset,offset,ref[b],-w/255);
      return {offset,links};
    }));
  }
  for(const layer of hidden)assert(layer.faces.length,file+" "+layer.mat+" 缺少模型面");
  return (bones,smd,frame)=>{
    for(const {i,l,ga,faces} of hidden){
      const visible=num(ga?.Alpha,1)*num(l.Alpha,1)>1e-10;
      if(visible&&(source.id!=="N00E"||i>1))continue;
      for(const [tri,face] of faces.entries()){
        const points=face.map(({offset,links})=>{
          const p=offset.slice();
          for(const [b,w] of links)vec3.scaleAndAdd(p,p,bones[b],w/255);
          return p;
        });
        if(visible){
          const g=model.Geosets[i];
          for(const [k,p] of points.entries()){
            const index=g.Faces[tri*3+k],v=g.Vertices.slice(index*3,index*3+3),ids=g.Groups[g.VertexGroup[index]];
            const expected=[0,0,0];
            for(const id of ids)vec3.scaleAndAdd(expected,expected,vec3.transformMat4([],v,renderer.rendererData.nodes[id].matrix),
              1/(ids.length*(ctx.report.sourceScale||1)));
            assert(vec3.distance(expected,p)<.4,smd+" 水纹顶点偏离 "+index+" 帧 "+frame);
            totals.waterPoses++;
          }
          continue;
        }
        const spread=Math.max(vec3.distance(points[0],points[1]),vec3.distance(points[0],points[2]));
        assert(spread<.01,smd+" g"+i+" 隐藏帧 "+frame+" 三角面未收拢，误差 "+spread);
        totals.hiddenFaces++;
      }
      if(!visible)totals.hiddenFrames++;
    }
  };
}

// 逐帧核对每个 wfp 骨骼在根节点坐标系中的位置，并合并同挂点各变体的互斥窗口。
function check(ctx){
  const {file,source,fx,renderer,model,report}=ctx,groups=bank[file]??{},lengths={};
  const vmdl=text("content/"+file);
  const bindings=Object.fromEntries([...vmdl.matchAll(/name = "(\w+)" parent_bone = "(\w+)"/g)].map(([,name,bone])=>[name,bone]));
  for(const key of ["attack1","attack2","hitloc","origin","head","healthbar"]) assert(bindings["attach_"+key],file+" "+key);
  const hands=Object.keys(bindings).filter(key=>/^wfx_(hand|weapon)_|^attach_(mouth|keg)$/.test(key));
  assert.deepEqual(hands.sort(),ctx.attachments.map(k=>k.startsWith("attach_")?k:"wfx_"+k).sort(),source.id+" 模型动作挂点");
  if(source.id==="E01L")assert.deepEqual(hands.sort(),["wfx_hand_left","wfx_hand_right"],"四重痛楚需要左右手挂点");
  if(source.id==="H00Y")assert.deepEqual(hands.sort(),["wfx_hand_left","wfx_weapon_left"],"缺少左手或左武器挂点");
  if(source.id==="nwwd")assert.deepEqual(hands.sort(),["wfx_hand_left","wfx_hand_right"],"白虎狂暴需要前掌挂点");
  totals.hands+=hands.length;
  const weapon=weapons[source.id];
  const launch=weapon?.rangeN1>200?[weapon.launchX??0,weapon.launchY??0,weapon.launchZ??0].join(" "):"";
  const files=[...vmdl.matchAll(/_class\s*=\s*"AnimFile"\s+name\s*=\s*"(\w+)"\s+activity_name\s*=\s*"ACT_DOTA_(\w+)"[^}]*source_filename\s*=\s*"([^"]+)"[^}]*framerate\s*=\s*([\d.]+)/g)];
  const mats=vmdl.match(/from = "wf_[hu]_\w+\.vmat"/g)??[];
  if(source.id==="N00E")checkWater(ctx);
  if(source.id==="o003")assert.deepEqual(ctx.layers.map(x=>x.i),[1,2],"图腾不应在常规动作中显示 Death Alternate 冲击波");
  assert.equal(mats.length,ctx.layers.length+ctx.ribbons.length+(source.id==="N00E"?2:0),file);
  const checkHidden=checkLayers(ctx);
  totals[source.kind]++;
  totals.ribbons+=ctx.ribbons.length;
  if(fx.length) totals.particles++;
  totals.attachments+=fx.length;
  totals.groups+=Object.keys(groups).length;
  for(const g of Object.values(groups)){
    assert(+g.first>0 && +g.count>0 && +g.first+Number(g.count)<=fx.length+1,file);
    assert.equal(g.duration,actions.map(name=>ctx.clips[name].ms).join(","));
  }
  for(const {cp} of fx) assert(vmdl.includes('name = "wfx'+cp+'" parent_bone = "wfp'+cp+'"'),file+" CP"+cp);
  renderer.setCamera([480,0,690],quat.setAxisAngle([],[0,1,0],-.965));
  if(report.vanish) for(const b of report.bones) if(b.parent===0) model.Nodes[b.id].Scaling=undefined;
  for(const [i,name] of actions.entries()){
    const clip=ctx.clips[name],seq=name+i;
    const [,,act,smd,fps]=files.find(m=>m[1]===seq);
    assert.equal(act,activity[i],file+" "+name);
    lengths[seq]=clip.n/Number(fps);
    const [nodes,...frames]=text("content/"+smd).split(/\r?\ntime /);
    assert.equal(frames.length,clip.n+1,smd);
    const slots=new Map();
    for(const item of fx){
      const cp=item.cp,match=nodes.match(new RegExp('^(\\d+) "wfp'+cp+'" 0\\r?$','m'));
      assert(match,smd+" CP"+cp);
      const windows=Object.values(groups).filter(g=>+g.first<=cp && cp<+g.first+Number(g.count))
        .flatMap(g=>spans(g,name)).sort(([a],[b])=>a-b);
      for(let j=1;j<windows.length;j++) assert(windows[j-1][1]<=windows[j][0],smd+" 重叠 CP"+cp);
      assert.deepEqual(windows,item.spans[name],smd+" CP"+cp);
      slots.set(+match[1],item);
    }
    for(const key of hands){
      const [,kind,side]=key.split("_");
      const e=model.Attachments.find(a=>source.id==="nwwd"?a.ObjectId===(side==="left"?67:66):
        key==="attach_keg"?a.ObjectId===30:key==="attach_mouth"?a.ObjectId===28:
        kind==="weapon"?/^weapon ref$/i.test(a.Name.trim()):
        /hand/i.test(a.Name) && a.Name.toLowerCase().includes(side));
      const match=nodes.match(new RegExp('^(\\d+) "'+bindings[key]+'" 0\\r?$','m'));
      assert(match && e,file+" "+key);
      slots.set(+match[1],{cp:key,e});
    }
    clip.select();
    const ribbonFrames=[];
    if(slots.size || ctx.ribbons.length || checkHidden) for(const [index,frame] of frames.entries()){
      clip.sample(clip.ms*index/clip.n,true);
      const bones=[];
      if(ctx.ribbons.length) ribbonFrames.push(bones);
      let count=0;
      for(const line of frame.split("\n")){
        const separator=line.indexOf(" ");
        if(separator<1) continue;
        const bone=Number(line.slice(0,separator)),item=slots.get(bone);
        if((ctx.ribbons.length || checkHidden) && bone>=report.bones.length+slots.size) bones[bone]=line.split(" ").slice(1,4).map(Number);
        if(!item) continue;
        const matrix=renderer.rendererData.nodes[item.e.ObjectId].matrix;
        const sourcePos=vec3.transformMat4([],item.e.PivotPoint,matrix);
        const actual=line.split(" ").slice(1,4).map(Number);
        assert(vec3.distance(actual,sourcePos.map(x=>x/(report.sourceScale||1)))<.001,smd+" 帧 "+index+" CP"+item.cp);
        count++;totals.poses++;
      }
      assert.equal(count,slots.size,smd);
      checkHidden?.(bones,smd,index);
    }
    checkRibbons(ctx,name,report.bones.length+slots.size,ribbonFrames);
    const active=fx.filter(item=>item.spans[name].length).map(item=>item.cp).sort((a,b)=>a-b);
    rows.push([source.id,[...(names[file]??[])].join("、"),source.kind,name,report.clips[name].name,clip.ms,frames.length,fx.length,
      active.join(" "),ctx.layers.length,ctx.ribbons.length,ctx.ribbons.filter(r=>r.spans[name].length).length,Math.round(lengths[seq]*1000),hands.join(" "),
      bindings.attach_attack1,launch,file]);
  }
  simulate(ctx,lengths,groups);
}
for(const source of Object.values(sources)) check(examine(source));
assert.equal(totals.hero,83);assert.equal(totals.unit,134);
// 召唤物不在原有 217 个常驻模型的预载清单中。只在检查含独立召唤资源的 KV 时核对这一批。
if(Object.keys(bank).some(file=>!sources[path.posix.dirname(file)+"/"])){
  const summons=JSON.parse(text(process.argv[4]||".local/dual-fx/models/summons/fx-sources.json"));
  assert.deepEqual(Object.keys(summons).sort(),["n01E","n01U","o003","u00M"]);
  for(const source of Object.values(summons)) check(examine(source));
}
assert.equal(totals.particles,Object.keys(bank).length);
fs.mkdirSync(out,{recursive:true});
const header=["编号","名称","类别","动作","原图动作","原图毫秒","帧数","粒子挂点数","本动作启用挂点","模型发光及混合层","模型飘带",
  "本动作启用飘带","导出毫秒","额外手部挂点","普攻挂点父骨","原图远程发射点 XYZ","模型路径"];
fs.writeFileSync(path.join(out,"models.csv"),"\uFEFF"+[header,...rows].map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(",")).join("\n")+"\n");
console.log("模型动作和粒子脚本离线核对",totals,rows.length+" 个动作",out);
