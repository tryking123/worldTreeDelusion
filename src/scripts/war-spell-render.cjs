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
const project = (x,y,z,u,v) => [x,-sn*y-cs*z,sn*z-cs*y,u,v];

// 复用渲染器解析的骨骼、纹理变换和 PRE2 顶点。RIBB 三角带使用同一时钟。
function frame(r, textures, travel) {
  const m = r.model, d = r.rendererData;
  const tris = [];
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
  function quad(v,uv,k,shift) {
    return project(v[k*3]-shift,v[k*3+1],v[k*3+2],uv[k*2],uv[k*2+1]);
  }
  for (const e of r.ribbonsController.emitters) {
    const mat=e.props.MaterialID, count=e.creationTimes.length;
    if(count<2) continue;
    for(const [i,l] of m.Materials[mat].Layers.entries()) {
      const tex=textures[d.materialLayerTextureID[mat][i]];
      const tint=[...(e.props.Color||colors),scalar(e.props.Alpha)*scalar(l.Alpha)];
      const strip=[];
      for(let j=0;j<count*2;j++) {
        const age=Date.now()-e.creationTimes[floor(j/2)];
        strip.push(quad(e.vertices,e.texCoords,j,travel ? min(105,age*.53) : 0));
        if(j>1) tri(strip[j-2],strip[j-1],strip[j],tex,l.FilterMode,tint);
      }
    }
  }
  for (const e of r.particlesController.emitters) {
    const tex = textures[e.props.TextureID];
    const mode = [2,4,5,6,1][e.props.FilterMode]??2;
    for (let i=0;i<e.particles.length;i++) {
      const shift=travel && !(e.props.Flags&524288) ? min(100,(e.props.LifeSpan-e.particles[i].lifeSpan)*350) : 0;
      const tint=e.colors.slice(i*16,i*16+4);
      for(const part of ["head","tail"]) {
        const v=e[part+"Vertices"],uv=e[part+"TexCoords"];
        if(!v) continue;
        const [a,b,c,d]=[0,1,2,3].map(n=>quad(v,uv,i*4+n,shift));
        tri(a,b,c,tex,mode,tint);
        tri(b,c,d,tex,mode,tint);
      }
    }
  }
  return tris;
}

// 深度测试实体面，半透明与发光层在预乘颜色空间内合成。最后一次性转回直通 alpha。
function raster(tris,size,radius) {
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
      const alpha=tint[3]*(mode===0||mode===3 ? 1 : pix[off+3]/255);
      if(!(alpha>.001)) continue;
      const j=p*4,add=mode===3||mode===4;
      if(mode<=1) depth[p]=z;
      if(!add) rgba[j+3]=rgba[j+3]*(1-alpha)+alpha;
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
    data[i+3]=round(a*255);
    energy+=a;
  }
  return {data,energy};
}

function render(source,mode) {
  const m=parseMDX(bytes(source.mdx));
  const textures=source.textures.map((path,i)=>{
    const {width,height,data}=getBLPImageData(decodeBLP(bytes(path)),0);
    return {width,height,data,wrap:m.Textures[i].Flags};
  });
  const travel=mode==="missile";
  const find=name=>m.Sequences.findIndex(s=>s.Name.toLowerCase().trim().startsWith(name));
  const birth=m.Sequences[find("birth")]?.Interval;
  const brief=birth && birth[1]-birth[0]<125;
  const seq=[mode==="death"?"death":travel||brief?"stand":"birth","stand","birth"].map(find).find(i=>i>=0)??0;
  if(mode==="death" && seq!==find("death")) return;
  // 轴锁定的箭身在源引擎中绕飞行轴朝向镜头。离线相机保持 X 为飞行轴。
  if(travel) for(const node of m.Nodes) if(node && (node.Flags&112)) node.Flags&=~112;
  const r=new ModelRenderer(m);
  r.setSequence(seq);
  r.setCamera([0,-cs*1000,sn*1000],quat.fromEuler([],0,-60,-90));
  const [start,end]=m.Sequences[seq].Interval;
  // 仅在 Death 段显式关闭的丝带，其他动作应默认可见。
  for(const e of m.RibbonEmitters) if(e.Visibility?.Keys && e.Visibility.GlobalSeqId==null &&
    !e.Visibility.Keys.some(k=>k.Frame>=start && k.Frame<=end)) e.Visibility=1;
  const length=max(1,end-start);
  const duration=travel?clamp(length,320,850):clamp(length,330,1800);
  const steps=clamp(round(duration/48),8,32);
  // war3-model 使用系统时间清理丝带，并用随机数初始化粒子。离线转换期间固定这两个输入。
  const random=Math.random, now=Date.now;
  let time=0,seed=137;
  const layers=[];
  try {
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    Date.now=()=>time;
    const dt=duration/steps/3;
    for(let i=travel?-steps:0;i<steps;i++) {
      for(let j=0;j<3;j++) {
        time+=dt;
        r.rendererData.frame=start+(travel ? time%length : min(time,length))-dt;
        r.update(dt);
      }
      if(i>=0) layers.push(frame(r,textures,travel));
    }
  } finally {
    Math.random=random;
    Date.now=now;
  }
  const bounds=[];
  for(const layer of layers) for(const {a,b,c} of layer) for(const p of [a,b,c]) {
    const d=max(abs(p[0]),abs(p[1]));
    if(d>0 && Number.isFinite(d)) bounds.push(d);
  }
  if(!bounds.length) return;
  bounds.sort((a,b)=>a-b);
  const radius=clamp(bounds[floor(bounds.length*.993)],10,travel?850:1000);
  const size=travel?128:radius>145?224:160;
  const frames=layers.map(tris=>raster(tris,size,radius));
  const energy=max(...frames.map(f=>f.energy));
  if(energy<4) return;
  // 删除不可见的头尾帧，使伤害事件发生时就呈现第一帧可辨识的冲击。
  while(frames[0].energy<energy*.025) frames.shift();
  while(frames.at(-1).energy<energy*.025) frames.pop();
  return {frames,size,radius,seconds:Math.max(.25,duration*frames.length/steps/1000),sequence:m.Sequences[seq].Name};
}

module.exports={render};
