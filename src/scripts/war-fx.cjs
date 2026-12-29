"use strict";
// 私有原图资源单独转换。编译通过后才将运行时清单写到游戏目录。
const fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
const {parseMDX,ModelRenderer}=require("war3-model");
const root=path.resolve(__dirname,"../.."), out=path.join(root,"content"), work=path.join(root,".local/war-fx");
const inputs=path.join(root,".local/fx-analysis");
const read=file=>JSON.parse(fs.readFileSync(file,"utf8"));
const sources=read(path.join(inputs,"sources.json")), prem=read(path.join(inputs,"prem.json"));
const actions=["idle","walk","attack","cast","death"];
const particleDir="particles/wtd_war3/fx/";
const write=(file,data)=>{
  fs.mkdirSync(path.dirname(file),{recursive:true});
  if(!fs.existsSync(file)||fs.readFileSync(file,"utf8")!==data) fs.writeFileSync(file,data);
};
const json=(file,data)=>write(path.join(work,file+".json"),JSON.stringify(data,null,2)+"\n");
const parse=file=>parseMDX(new Uint8Array(fs.readFileSync(path.resolve(root,file))).buffer);
const peaks=v=>typeof v==="number"?v:Math.max(0,...(v?.Keys??[]).map(k=>k.Vector[0]));

// 除 30 FPS 网格外保留亚帧上的瞬发关键帧，避免丢失只有一个关键帧的爆点。
function examine(source) {
  const {id,dir,kind}=source;
  const model=parse(source.mdx), report=read(path.resolve(root,source.clips));
  const renderer=new ModelRenderer(model), data=renderer.rendererData;
  const num=(x,def=0)=>renderer.interp.animVectorVal(x,def);
  const nodes=[];
  for(const [type,group] of Object.entries({pre2:model.ParticleEmitters2,prem:model.ParticleEmitters,light:model.Lights,ribbon:model.RibbonEmitters})){
    for(const e of group) nodes.push({type,e,peak:0,spans:{}});
  }
  const layers=[];
  for(const [i,g] of model.Geosets.entries()){
    // 个别 MDX 空层把六个索引都指向同一个点，不能交给 Source 2 网格编译器。
    if(new Set(Array.from(g.Faces,v=>g.Vertices.slice(3*v,3*v+3).join(","))).size<3) continue;
    const ga=model.GeosetAnims.find(a=>a.GeosetId===i);
    for(const [j,l] of model.Materials[g.MaterialID].Layers.entries()){
      // 传送门的冲击波与遮罩。盾牌守卫的另一套攻击暗影不属于已接入的动作。
      const extra=id==="hprt"&&[3,7].includes(i);
      if(![3,4].includes(l.FilterMode)&&!extra) continue;
      layers.push({g,i,j,l,ga,peak:0,min:1,extra});
    }
  }
  const clips={},duration=[];
  for(const action of actions){
    const clip=report.clips[action],[a,b]=clip.interval,n=clip.frames-1,ms=b-a;
    const index=model.Sequences.findIndex(q=>q.Interval[0]===a&&q.Interval[1]===b);
    assert(index>=0&&ms>0&&n>0,id+" "+action);
    const reverse=clip.name==="Birth"&&!source.mdx.startsWith(".local/war-art/");
    const select=()=>renderer.setSequence(index);
    const sample=(t,pose=false)=>{
      const offset=reverse?ms-t:t;
      data.frame=a+offset;
      model.GlobalSequences?.forEach((p,j)=>data.globalSequencesFrames[j]=p?offset%p:0);
      if(pose) renderer.updateNode(data.rootNode);
    };
    clips[action]={n,ms,select,sample};
    duration.push(ms);
    select();
    const times=new Set(Array.from({length:n+1},(_,i)=>ms*i/n));
    for(const item of nodes){
      const {e}=item;
      item.spans[action]=[];
      item.on=false;
      for(const v of [e.Visibility,e.EmissionRate,e.Intensity,e.AmbIntensity,e.Alpha]){
        if(v?.Keys&&v.GlobalSeqId==null) for(const k of v.Keys){
          if(k.Frame>=a&&k.Frame<=b) times.add(reverse?b-k.Frame:k.Frame-a);
        }
      }
    }
    for(const t of [...times].sort((x,y)=>x-y)){
      sample(t);
      for(const item of nodes){
        const {type,e,spans}=item;
        const rate=type==="light"?Math.max(num(e.Intensity),num(e.AmbIntensity)):num(e.EmissionRate);
        const on=num(e.Visibility,type==="ribbon"?0:1)>0&&rate>0&&(type!=="ribbon"||num(e.Alpha,1)>0);
        if(on&&!item.on) spans[action].push([Math.round(t),ms]);
        if(!on&&item.on) spans[action].at(-1)[1]=Math.round(t);
        if(on) item.peak=Math.max(item.peak,rate);
        item.on=on;
      }
      for(const x of layers){
        const alpha=Math.min(1,Math.max(0,num(x.l.Alpha,1)*num(x.ga?.Alpha,1)));
        x.peak=Math.max(x.peak,alpha);
        x.min=Math.min(x.min,alpha);
      }
    }
  }
  const groups=new Map(), ribbons=[];
  for(const item of nodes.filter(x=>x.peak>0)){
    if(item.type==="ribbon"){ribbons.push(item);continue;}
    const light=Number(item.type==="light"), timing={duration:duration.join(","),light};
    for(const action of actions) timing[action]=item.spans[action].map(([a,b])=>a+"-"+b).join(",");
    const key=JSON.stringify(timing);
    if(!groups.has(key)) groups.set(key,{timing,items:[]});
    groups.get(key).items.push(item);
  }
  let cp=0;
  for(const group of groups.values()) for(const item of group.items) item.cp=++cp;
  assert(cp<63,"超过粒子控制点上限 "+id);
  const key=(kind==="hero"?"h_":"u_")+id.toLowerCase();
  const file=dir+(kind==="hero"?"hero":"unit")+".vmdl";
  return {source,model,report,clips,num,renderer,groups,ribbons,key,file,out,work,write,
    layers:layers.filter(x=>x.peak>0),fx:nodes.filter(x=>x.cp)};
}

function system(key,fields) {
  const file=particleDir+key+".vpcf";
  write(path.join(out,file),'<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:vpcf13:version{10b35a8e-b1ee-4f14-87a6-a7b6aae37699} -->\n{\n'+
    ' _class = "CParticleSystemDefinition"\n m_nBehaviorVersion = 5\n m_nFirstMultipleOverride_BackwardCompat = 5\n'+fields+"\n}\n");
  return file;
}
function lightSystem({e,cp,peak},scale,key) {
  const end=peaks(e.AttenuationEnd), radius=Math.max(1,end*scale);
  const color=e.Color?.Keys?e.Color.Keys[0].Vector:e.Color;
  return system(key,[
    ' m_nMaxParticles = 1',' m_nInitialParticles = 1',
    ' m_flConstantRadius = '+radius.toFixed(3),
    ' m_Renderers = [ { _class = "C_OP_RenderDeferredLight" m_bUseTexture = false',
    ' m_ColorScale = [ '+Array.from(color,v=>Math.round(v*255)).join(", ")+' ]',
    ' m_flAlphaScale = '+(end>0?Math.min(4,peak*.3):0).toFixed(3),
    ' m_flStartFalloff = '+Math.min(.95,peaks(e.AttenuationStart)/Math.max(end,1)).toFixed(4)+' } ]',
    ' m_Initializers = [ { _class = "C_INIT_CreateWithinSphere" m_nControlPointNumber = '+cp+' } ]',
    ' m_Operators = [ { _class = "C_OP_PositionLock" m_nControlPointNumber = '+cp+' } ]'
  ].join("\n"));
}
// 旧式 PREM 以碎片模型为粒子。取其自身贴图和包围盒换算精灵，保留抛物线与寿命。
function debris(e) {
  const asset=prem[e.Path.toLowerCase()], model=parse(asset.mdx);
  const v=model.Geosets[0].Vertices, radius=Math.max(...Array.from(v,Math.abs));
  const uv=[0,0,1];
  return {texture:asset.textures[0],emitter:{...e,Speed:peaks(e.InitVelocity),Latitude:peaks(e.Latitude)*180/Math.PI,
    Width:0,Length:0,Variation:0,Time:.8,FilterMode:0,FrameFlags:1,Rows:1,Columns:1,
    Alpha:[255,255,0],SegmentColor:[[1,1,1],[1,1,1],[1,1,1]],ParticleScaling:[radius,radius,radius*.6],
    LifeSpanUVAnim:uv,DecayUVAnim:uv,TailUVAnim:uv,TailDecayUVAnim:uv}};
}
function particles(ctx,scale){
  const {emitParticle}=require("./war-fx-particles.cjs");
  const {source,groups,key}=ctx,result={};
  let g=0;
  for(const {timing,items} of groups.values()){
    const paths=items.flatMap(item=>{
      const {e,cp,type,peak:rate}=item, name=key+"_p"+cp;
      if(type==="light") return lightSystem(item,scale,name);
      const {texture,emitter}=type==="prem"?debris(e):{texture:source.textures[e.TextureID],emitter:e};
      return emitParticle({source,emitter,cp,scale,texture:path.resolve(root,texture),out,key:name,rate});
    });
    assert(paths.length&&paths.every(p=>p.startsWith(particleDir)));
    const name="g"+(++g);
    const file=paths.length===1?paths[0]:system(key+"_"+name,
      ' m_nMaxParticles = 0\n m_Children = [\n'+paths.map(p=>'  { m_ChildRef = resource:"'+p+'" }').join(",\n")+
      '\n ]\n m_BoundingBoxMin = [ -600.0, -600.0, -350.0 ]\n m_BoundingBoxMax = [ 600.0, 600.0, 800.0 ]');
    result[name]={path:file,first:items[0].cp,count:items.length,...timing};
  }
  return result;
}

async function main(){
  const [task,...ids]=process.argv.slice(2);
  assert(["models","particles","verify"].includes(task),"war-fx.cjs models|particles|verify [u_ninf ...]");
  if(task==="verify") return require("./war-fx-verify.cjs")({root,work,out,sources,read,write});
  const {importedModel,unitModel}=await import("./war-models.mjs");
  const reports={},manifest={};
  for(const source of Object.values(sources)){
    const {id,kind}=source;
    if(ids.length&&!ids.includes((kind==="hero"?"h_":"u_")+id.toLowerCase())) continue;
    const ctx=examine(source), {file,key,layers,ribbons,fx,report}=ctx;
    const row=reports[file]={id,kind,bones:report.bones.length,glow:layers.filter(l=>!l.extra).length,
      blend:layers.filter(l=>l.extra).length,ribbon:ribbons.length};
    for(const t of ["pre2","prem","light"]) row[t]=fx.filter(i=>i.type===t).length;
    if(!fx.length&&!layers.length&&!ribbons.length) {
      const dest=path.join(out,file),original=path.join(work,"original",file);
      if(task==="models"&&fs.existsSync(original)&&fs.readFileSync(dest,"utf8").includes("/wfx_body.smd"))
        write(dest,fs.readFileSync(original,"utf8"));
      continue;
    }
    if(task==="models") Object.assign(row,require("./war-fx-mesh.cjs")(ctx));
    if(task==="particles"&&fx.length){
      const model=kind==="hero"?importedModel(id):unitModel(id);
      assert.equal(model.Model,file);
      manifest[file]=particles(ctx,model.ModelScale);
    }
    console.log(key,JSON.stringify(row));
  }
  if(!ids.length){
    assert.equal(Object.keys(reports).length,217);
    if(task==="models") json("models",reports);
    else json("particles",manifest);
  }
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
