"use strict";
// 离线采样原图 MDX。整段动画共用投影和原点，避免逐帧裁剪造成弹头、光环和爆点漂移。
const fs = require("node:fs");
const {parseMDX, ModelRenderer, decodeBLP, getBLPImageData} = require("war3-model");
const {vec3, quat} = require("gl-matrix");
const {abs, min, max, round, floor, ceil} = Math;
const bytes = file => new Uint8Array(fs.readFileSync(file)).buffer;
const colors = [1,1,1];
const white = [1,1,1,1];
const clamp = (n,a,b) => min(b,max(a,n));
const pitch = 60*Math.PI/180;
const sn = Math.sin(pitch), cs = Math.cos(pitch);
// 地面环、波纹、冲击和烟尘。落冰、火雨、雷柱等有明显升降过程的动作仍面向相机。
const groundAreas=new Set([
  "frostnovatarget","warstompcaster","crushingwavedamage","howlcaster","entanglingrootstarget",
  "zhanji-blue","tauntcaster","cloudoffog","thunderclapcaster","steamtankimpact","stampedemissiledeath",
  "crystalballcaster","replenishhealthcaster","holy_fire_slam2","firestomp","amaterasu",
  "blind aura","sakura round","radioactivecloud_2c","impaletargetdust","silenceareabirth","ensnaretarget",
  "impalemisstarget","flamestrikeembers","cleavedamagetarget","180"
]);
// 按原模型的环面高度放置，最低留 8 单位，避免地面和光环深度重合。
// 头顶、武器和飞行模型仍面向相机。
function auraPlane(path,mode) {
  const name=path.split("\\").at(-1).replace(/\.mdx$/,"");
  if(mode==="area" && groundAreas.has(name)) return 12;
  if(name==="generalauratarget" && ["intro","hit","status"].includes(mode)) return 12;
  if(mode!=="status") return;
  return ({
    "aura[green]":13,commandaura:16,unholyaura:14,drumscasterheal:48,"xly jhxcom_2000":8,
    holyaurora:43,darklightningaura:8,redchakra:8,poweraura:12,saiyanaura3:8,
    "orgia mode4":12,"orgia mode6":12,unsummontarget:12
  })[name];
}

// 仅分离有独立弹头、整段可见、低速近轴的世界空间烟尘。高速爆点、单次喷发和
// 模型空间的粒子仍与主动画一起采样，避免把撞击碎片错误地挂到整段飞行上。
function worldTrail(e,start,end) {
  if((e.Flags&524288) || e.Squirt || e.FrameFlags!==1 || !(e.LifeSpan>0 && e.LifeSpan<=.8) ||
     !(e.EmissionRate>0) || !(Math.abs(e.Speed)<=110) || Math.hypot(...e.PivotPoint)>50) return false;
  if(typeof e.Visibility==="number") return e.Visibility>0;
  if(!e.Visibility) return true;
  if(e.Visibility.GlobalSeqId!=null) return false;
  const keys=e.Visibility.Keys.filter(k=>k.Frame>=start && k.Frame<=end);
  return !keys.length || (keys[0].Frame===start && keys.every(k=>k.Frame===end || k.Vector[0]>0));
}

// 依照 PRE2 两段格表选择 UV，支持反向、重复播放以及越过最后一格的结束值。
function cellUV(e,age,tail) {
  const cols=max(1,e.Columns),rows=max(1,e.Rows),last=cols*rows-1;
  const first=age<e.Time, span=first?e.Time:1-e.Time;
  const [a,b,n]=tail?(first?e.TailUVAnim:e.TailDecayUVAnim):(first?e.LifeSpanUVAnim:e.DecayUVAnim);
  const start=clamp(a,0,last),end=clamp(b,0,last),count=1+abs(end-start);
  const t=span>0?clamp((age-(first?0:e.Time))/span,0,1):0;
  const steps=count*clamp(n,1,64);
  const cell=start+min(steps-1,floor(t*steps))%count*Math.sign(end-start);
  const x=cell%cols,y=floor(cell/cols);
  return [x/cols,y/rows,x/cols,(y+1)/rows,(x+1)/cols,y/rows,(x+1)/cols,(y+1)/rows];
}

// 复用渲染器解析的骨骼、纹理变换和 PRE2 顶点。RIBB 三角带使用同一时钟。
function frame(r, textures, travel, trails, plane) {
  const m = r.model, d = r.rendererData;
  const tris = [];
  // 地面精灵在引擎中会再次经过相机投影，先还原到水平面，保留离地火焰的屏幕偏移。
  const project = (x,y,z,u,v) => [x,plane===undefined?-sn*y-cs*z:-y-(z-plane)*cs/sn,sn*z-cs*y,u,v];
  const scalar = (x,f=1) => r.interp.animVectorVal(x,f);
  function tri(a,b,c,tex,mode,tint) {
    if (!tex || !(tint[3]>0.002)) return;
    tris.push({a,b,c,tex,mode,tint});
  }
  for (const [index,g] of m.Geosets.entries()) {
    if (!(d.geosetAlpha[index]>.002)) continue;
    const anim = m.GeosetAnims.find(a=>a.GeosetId===index);
    const color = anim?.Color?.Keys ? r.interp.vec3([],anim.Color) : anim?.Color;
    const vertices = [];
    for (let k=0;k<g.Vertices.length;k+=3) {
      // blizmissile 的部分顶点越界，整个网格仅定义了一组绑定。
      const group = g.Groups[g.VertexGroup[k/3]] ?? (g.Groups.length===1 ? g.Groups[0] : undefined);
      const p = [0,0,0], v = g.Vertices.subarray(k,k+3);
      for (const id of group) vec3.scaleAndAdd(p,p,vec3.transformMat4([],v,d.nodes[id].matrix),1/group.length);
      vertices.push(project(...p,0,0));
    }
    for (const [i,l] of m.Materials[g.MaterialID].Layers.entries()) {
      const alpha = scalar(l.Alpha)*d.geosetAlpha[index];
      if (!(alpha>.002)) continue;
      const tex = textures[d.materialLayerTextureID[g.MaterialID][i]];
      const uv = g.TVertices[l.CoordId] || g.TVertices[0];
      const t = r.getTexCoordMatrix(l);
      const points = vertices.map((p,j)=>{
        const u=uv[2*j],v=uv[2*j+1];
        return [p[0],p[1],p[2],t[0]*u+t[3]*v+t[6],t[1]*u+t[4]*v+t[7]];
      });
      const tint = [...(color || colors),alpha];
      for (let j=0;j<g.Faces.length;j+=3) {
        tri(points[g.Faces[j]],points[g.Faces[j+1]],points[g.Faces[j+2]],tex,l.FilterMode,tint);
      }
    }
  }
  function quad(v,uv,k,shift,j=k) {
    return project(v[k*3]-shift,v[k*3+1],v[k*3+2],uv[j*2],uv[j*2+1]);
  }
  for (const e of r.ribbonsController.emitters) {
    const mat=e.props.MaterialID, count=e.creationTimes.length;
    if(count<2) continue;
    for(const [i,l] of m.Materials[mat].Layers.entries()) {
      const tex=textures[d.materialLayerTextureID[mat][i]];
      const color=e.props.Color?.Keys?r.interp.vec3([],e.props.Color):e.props.Color;
      const tint=[...(color||colors),scalar(e.props.Alpha)*scalar(l.Alpha)];
      const strip=[];
      for(let j=0;j<count*2;j++) {
        const age=Date.now()-e.creationTimes[floor(j/2)];
        strip.push(quad(e.vertices,e.texCoords,j,travel ? min(105,age*.53) : 0));
        if(j>1) tri(strip[j-2],strip[j-1],strip[j],tex,l.FilterMode,tint);
      }
    }
  }
  for (const e of r.particlesController.emitters) {
    if(trails.includes(e.props)) continue;
    const tex = textures[e.props.TextureID];
    const mode = [2,4,5,6,1][e.props.FilterMode]??2;
    for (let i=0;i<e.particles.length;i++) {
      const shift=travel && !(e.props.Flags&524288) ? min(100,(e.props.LifeSpan-e.particles[i].lifeSpan)*350) : 0;
      const tint=e.colors.slice(i*16,i*16+4);
      for(const part of ["head","tail"]) {
        const v=e[part+"Vertices"];
        if(!v) continue;
        const uv=cellUV(e.props,1-e.particles[i].lifeSpan/e.props.LifeSpan,part==="tail");
        const [a,b,c,d]=[0,1,2,3].map(n=>quad(v,uv,i*4+n,shift,n));
        tri(a,b,c,tex,mode,tint);
        tri(b,c,d,tex,mode,tint);
      }
    }
  }
  return tris;
}

// 深度测试实体面，半透明与发光层在预乘颜色空间内合成。最后一次性转回直通 alpha。
function raster(tris,size,radius,plane) {
  const rgba=new Float32Array(size*size*4), depth=new Float32Array(size*size).fill(-Infinity);
  const half=size/2, s=(half-3)/radius;
  for(const {a,b,c,tex,mode,tint=white} of tris) {
    const x1=half+a[0]*s,y1=half+a[1]*s,x2=half+b[0]*s,y2=half+b[1]*s,x3=half+c[0]*s,y3=half+c[1]*s;
    const denom=(y2-y3)*(x1-x3)+(x3-x2)*(y1-y3);
    if(!(abs(denom)>.001)) continue;
    const left=max(0,floor(min(x1,x2,x3))),right=min(size-1,ceil(max(x1,x2,x3)));
    const top=max(0,floor(min(y1,y2,y3))),bottom=min(size-1,ceil(max(y1,y2,y3)));
    const {width:w,height:h,data:pix,wrap}=tex;
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
      const u=((y2-y3)*(x+.5-x3)+(x3-x2)*(y+.5-y3))/denom;
      const v=((y3-y1)*(x+.5-x3)+(x1-x3)*(y+.5-y3))/denom;
      const t=1-u-v;
      if(u<0||v<0||t<0) continue;
      const p=y*size+x,z=u*a[2]+v*b[2]+t*c[2];
      if(z<depth[p]-.001) continue;
      const tx=floor((u*a[3]+v*b[3]+t*c[3])*w),ty=floor((u*a[4]+v*b[4]+t*c[4])*h);
      const off=4*((wrap&1 ? (tx%w+w)%w : clamp(tx,0,w-1))+w*(wrap&2 ? (ty%h+h)%h : clamp(ty,0,h-1)));
      if(mode===1&&pix[off+3]<150) continue;
      // 由地底向上喷发的粒子在原始三维空间逐渐显现，防止负高度整片铺在地面。
      const fade=plane===undefined?1:clamp(1+(sn*z-sn*cs*((y+.5-half)/s)+cs*cs*plane)/64,0,1);
      const alpha=tint[3]*(mode===0||mode===3 ? 1 : pix[off+3]/255)*fade;
      if(!(alpha>.001)) continue;
      const j=p*4,add=mode===3||mode===4;
      if(mode<=1) depth[p]=z;
      // 调制贴图中白色（双倍调制为中灰）代表不改变背景，不能合成实心黑方块。
      if(!add) {
        const coverage=mode<5?alpha:alpha*clamp(1-(mode===6?2:1)*
          (tint[0]*pix[off]+tint[1]*pix[off+1]+tint[2]*pix[off+2])/765,0,1);
        rgba[j+3]=rgba[j+3]*(1-coverage)+coverage;
      }
      for(let i=0;i<3;i++) {
        const value=tint[i]*pix[off+i]/255;
        rgba[j+i]=mode>=5 ? rgba[j+i]*(1-alpha+(mode===6?2:1)*value*alpha) :
          rgba[j+i]*(add?1:1-alpha)+value*alpha;
      }
    }
  }
  const data=Buffer.alloc(rgba.length);
  let energy=0;
  for(let i=0;i<rgba.length;i+=4) {
    const a=min(1,max(rgba[i],rgba[i+1],rgba[i+2],rgba[i+3]));
    if(!(a>.012)) continue;
    for(let j=0;j<3;j++) data[i+j]=round(min(1,rgba[i+j]/a)*255);
    const x=i/4%size,y=floor(i/4/size);
    const fade=clamp(min(x,y,size-1-x,size-1-y)/3,0,1);
    data[i+3]=round(a*fade*255);
    energy+=a*fade;
  }
  return {data,energy};
}

// 同一动画固定原点，给外圈碎片留空间。极远的离群顶点不参与无限缩小主体。
function radiusOf(layers) {
  const bounds=[];
  for(const layer of layers) for(const {a,b,c} of layer) for(const p of [a,b,c]) {
    const d=max(abs(p[0]),abs(p[1]));
    if(d>0 && Number.isFinite(d)) bounds.push(d);
  }
  if(!bounds.length) return 0;
  bounds.sort((a,b)=>a-b);
  return max(10,min(bounds.at(-1),bounds[floor(bounds.length*.993)]*1.8));
}

// WarStomp 等把发射平面旋转存在长度为 0 的全局序列中，唯一关键帧仍带原动作的时间戳。
// 按静态旋转读取，否则 war3-model 会忽略它，整个水平冲击环会坍成一根竖线。
function setupLineEmitters(r) {
  const rings=new Set();
  for(const e of r.model.ParticleEmitters2) {
    const rot=e.Rotation;
    if(!(e.Flags&131072) || rot?.Keys.length!==1 || rot.GlobalSeqId==null ||
      r.model.GlobalSequences[rot.GlobalSeqId]!==0 || !rot.Keys[0].Frame) continue;
    rot.Keys[0].Frame=0;
    if(e.Squirt && e.Latitude===180 && e.Variation===0 && typeof e.Speed==="number") rings.add(e);
  }
  if(!rings.size) return;
  // LineEmitter 的 180° 扇角覆盖整个局部 YZ 圆。直接将等速径向向量转到世界空间，
  // 避免库先给速度随机偏航、再清零 X 分量造成同一圈脉冲的半径参差。
  const controller=r.particlesController,create=controller.createParticle.bind(controller);
  controller.createParticle=(emitter,matrix)=>{
    const p=create(emitter,matrix);
    if(rings.has(emitter.props)) {
      const y=emitter.props.Speed*Math.sin(p.angle),z=emitter.props.Speed*Math.cos(p.angle);
      for(let i=0;i<3;i++) p.speed[i]=matrix[4+i]*y+matrix[8+i]*z;
    }
    return p;
  };
}

function render(source,mode,splitTrails=true,plane) {
  const m=parseMDX(bytes(source.mdx));
  const textures=source.textures.map((path,i)=>{
    const {width,height,data}=getBLPImageData(decodeBLP(bytes(path)),0);
    return {width,height,data,wrap:m.Textures[i].Flags};
  });
  const travel=mode==="missile";
  const find=name=>m.Sequences.findIndex(s=>s.Name.toLowerCase().trim().startsWith(name));
  const birth=m.Sequences[find("birth")]?.Interval;
  const brief=birth && birth[1]-birth[0]<125;
  const status=mode==="status",intro=mode==="intro",area=mode==="area" && plane!==undefined;
  const layerPlane=area?undefined:plane;
  const loop=travel || mode==="weapon" || mode==="rage" || mode==="frenzy" || status || intro;
  const seq=[mode==="death"?"death":loop||brief?"stand":"birth","stand","birth"].map(find).find(i=>i>=0)??0;
  if(mode==="death" && seq!==find("death")) return;
  // 轴锁定的箭身在源引擎中绕飞行轴朝向镜头。离线相机保持 X 为飞行轴。
  if(travel) for(const node of m.Nodes) if(node && (node.Flags&112)) node.Flags&=~112;
  const r=new ModelRenderer(m);
  setupLineEmitters(r);
  r.setSequence(seq);
  r.setCamera([0,-cs*1000,sn*1000],quat.fromEuler([],0,-60,-90));
  const [start,end]=m.Sequences[seq].Interval;
  const trails=travel && splitTrails && m.Geosets.length?m.ParticleEmitters2.filter(e=>worldTrail(e,start,end)):[];
  const warmup=(travel || status) && seq===find("stand");
  // 仅在 Death 段显式关闭的丝带，其他动作应默认可见。
  for(const e of m.RibbonEmitters) if(e.Visibility?.Keys && e.Visibility.GlobalSeqId==null &&
    !e.Visibility.Keys.some(k=>k.Frame>=start && k.Frame<=end)) e.Visibility=1;
  const length=max(1,end-start);
  const duration=intro?100:status?clamp(length,330,4000):travel?clamp(length,320,850):clamp(length,330,1800);
  const steps=intro?3:clamp(round(duration/48),8,status?64:32);
  // war3-model 使用系统时间清理丝带，并用随机数初始化粒子。离线转换期间固定这两个输入。
  const random=Math.random, now=Date.now;
  let time=0,seed=137;
  const layers=[];
  try {
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    Date.now=()=>time;
    const dt=duration/steps/3;
    // 只有循环待机段才预热。只有 Birth / Death 的飞行模型需要保留首次喷发。
    for(let i=warmup?-steps:0;i<steps;i++) {
      for(let j=0;j<3;j++) {
        time+=dt;
        const phase=warmup ? ((time-duration)%length+length)%length : min(time,length);
        r.rendererData.frame=start+phase-dt;
        r.update(dt);
      }
      if(i>=0) layers.push(frame(r,textures,travel,trails,layerPlane));
    }
  } finally {
    Math.random=random;
    Date.now=now;
  }
  // 部分弹道只有死亡段使用网格。飞行段没有独立可见弹头时保留发射器。
  const radius=radiusOf(layers);
  if(!radius) return trails.length?render(source,mode,false):undefined;
  const size=travel?128:radius>145?224:160;
  let frames=layers.map(tris=>raster(tris,size,radius,layerPlane));
  const energy=max(...frames.map(f=>f.energy));
  if(energy<4) return trails.length?render(source,mode,false):undefined;
  // 删除不可见的头尾帧，使伤害事件发生时就呈现第一帧可辨识的冲击。
  while(frames[0].energy<energy*.025) frames.shift();
  const first=layers.length-frames.length;
  while(frames.at(-1).energy<energy*.025) frames.pop();
  if(area) {
    // 沿用原动作的可见帧区间与默认半径，贴地仅重投影几何，不改时长或 CP3.x 范围。
    const flat=p=>[p[0],(p[1]+cs*plane)/sn,p[2],p[3],p[4]];
    const ground=layers.slice(first,first+frames.length).map(layer=>
      layer.map(t=>({...t,a:flat(t.a),b:flat(t.b),c:flat(t.c)})));
    const fit=radiusOf(ground);
    frames=ground.map(tris=>raster(tris,size,fit));
  }
  return {frames,size,radius,seconds:intro?.1:Math.max(.25,duration*frames.length/steps/1000),sequence:m.Sequences[seq].Name,trails};
}

module.exports={render,auraPlane};
