"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {vec3,mat4,quat}=require("gl-matrix");
const {emitMaterial}=require("./war-fx-material.cjs");
const zero=[0,0,0],white=[1,1,1];
const fmt=v=>{assert(Number.isFinite(v),"非法骨架数值");return +v.toFixed(6);};
const xyz=(array,i)=>Array.from(array.slice(3*i,3*i+3));
const average=points=>zero.map((_,k)=>points.reduce((s,p)=>s+p[k],0)/points.length);
const point=(v,mat)=>vec3.transformMat4([],v,mat);
const mix=(a,b,t)=>vec3.lerp([],a,b,t);
function euler(matrix){
  const q=mat4.getRotation([],matrix);
  if(!q.every(Number.isFinite)||quat.squaredLength(q)<1e-10) return zero;
  const [x,y,z,w]=quat.normalize([],q);
  return [Math.atan2(2*(x*w+y*z),1-2*(x*x+y*y)),Math.asin(Math.max(-1,Math.min(1,2*(w*y-x*z)))),
    Math.atan2(2*(z*w+x*y),1-2*(z*z+y*y))];
}
function offset(anim){
  const keys=anim?.Translation?.Keys;
  if(!keys?.length) return;
  const a=keys[0],b=keys.at(-1);
  if(b.Frame>a.Frame) return [0,1].map(k=>(b.Vector[k]-a.Vector[k])*1000/(b.Frame-a.Frame));
}
// N00E 主体和高光使用同一套水纹，但主体每 83 ms 换帧，高光每 55 ms 换帧。
// 首尾控制点在直线上，平移轨道为等速运动，另按自己的全局周期循环。
function waterSequence(model,source,layer,uv) {
  const {Keys:keys,GlobalSeqId,LineType}=layer.TextureID;
  const ms=model.GlobalSequences[GlobalSeqId],step=ms/keys.length;
  assert(LineType===0&&keys.length===8&&keys.every((k,i)=>k.Frame===i*step));
  const translation=model.TextureAnims[layer.TVertexAnimId].Translation;
  const [a,b]=translation.Keys,period=model.GlobalSequences[translation.GlobalSeqId];
  assert(translation.LineType===3&&a.Frame===0&&b.Frame===period);
  const repeat=4;
  for(let k=0;k<2;k++){
    assert(b.Vector[k]===0&&Math.abs(a.OutTan[k]-a.Vector[k]*2/3)<.0001&&Math.abs(b.InTan[k]-a.Vector[k]/3)<.0001);
  }
  for(let i=0;i<uv.length;i+=2)assert(uv[i]+1>.25&&uv[i]+1+a.Vector[0]<repeat-.25);
  const alpha=typeof layer.Alpha==="number"?layer.Alpha:layer.Alpha.Keys[0].Vector[0];
  assert(!layer.Alpha?.Keys||layer.Alpha.Keys.every(k=>k.Vector[0]===alpha));
  return {files:keys.map(k=>path.resolve(source.textures[k.Vector[0]])),period:ms/1000,repeat,alpha,
    scroll:{period:period/1000,x:a.Vector[0],y:a.Vector[1]}};
}
function pulse(track,max){
  if(track?.GlobalSeqId==null||track.Keys.length<2) return;
  const a=track.Keys.map(k=>k.Vector[0]);
  const peak=Math.max(...a),min=Math.min(...a);
  if(peak>min) return {min:max*min/peak,max,period:(track.Keys.at(-1).Frame-track.Keys[0].Frame)/1000};
}
// Dota 的编译网格只保留三个 8 位权重。用四面体会丢掉最小权重，导致
// E00O 的冰锥在隐藏帧仍有残面。投影到邻近三角形，量化后再求参考顶点，
// 让三个平移骨重合时顶点也恰好重合。非平面网格超出容差时补独立控制骨。
function basis(points,bone) {
  const corners=[],cache=new Map(),indices=new Map();
  function project(p){
    const near=corners.map((v,i)=>({v,i,d:vec3.squaredDistance(v,p)})).sort((a,b)=>a.d-b.d).slice(0,12);
    let best;
    for(let i=0;i<near.length;i++) for(let j=0;j<i;j++) for(let k=0;k<j;k++){
      const a=near[i].v,b=vec3.sub([],near[j].v,a),c=vec3.sub([],near[k].v,a);
      const u=vec3.sub([],p,a),bb=vec3.dot(b,b),cc=vec3.dot(c,c),bc=vec3.dot(b,c),den=bb*cc-bc*bc;
      if(den<1e-8) continue;
      const bu=vec3.dot(b,u),cu=vec3.dot(c,u);
      const y=Math.round(255*(cc*bu-bc*cu)/den),z=Math.round(255*(bb*cu-bc*bu)/den),x=255-y-z;
      if(Math.min(x,y,z)<0) continue;
      const v=a.map((n,l)=>n+(y*b[l]+z*c[l])/255),d=vec3.squaredDistance(v,p);
      if(!best||d<best.d) best={v,d,weights:[[near[i].i,x],[near[j].i,y],[near[k].i,z]].filter(([,w])=>w>0)};
    }
    return best;
  }
  const unique=[...new Map(points.map(p=>[p.join(","),p])).values()];
  const center=average(unique);
  unique.sort((a,b)=>vec3.squaredDistance(b,center)-vec3.squaredDistance(a,center));
  if(unique.length>8){
    const min=zero.map((_,i)=>Math.min(...unique.map(p=>p[i])));
    const max=zero.map((_,i)=>Math.max(...unique.map(p=>p[i])));
    for(let j=0;j<8;j++) corners.push(min.map((v,i)=>j&(1<<i)?max[i]:v));
  }
  for(const p of unique){
    let fit=unique.length>4&&project(p);
    if(!fit||fit.d>.35**2){
      fit={v:p,weights:[[corners.length,255]]};
      corners.push(p);
    }
    cache.set(p.join(","),fit);
  }
  function bind(p,n,uv){
    // halo 裁圆产生的点不在原始顶点表中，按同一组控制骨重新求权重。
    const fit=cache.get(p.join(","))??project(p);
    assert(fit,"未找到特效顶点的控制三角形");
    const links=fit.weights.map(([i,w])=>{
      if(!indices.has(i)) indices.set(i,bone(corners[i]));
      return [indices.get(i),w/255];
    });
    return vertex(fit.v,n,uv,links);
  }
  return {corners,indices,bind};
}
function appendNodes(smd,nodes){
  assert(smd.includes("\nend\nskeleton\n"));
  return smd.replace("\nend\nskeleton\n","\n"+nodes+"end\nskeleton\n");
}
function vertex(v,n,uv,weights){
  return [weights[0][0],...v,...n,...uv,weights.length,...weights.flat()].map(fmt).join(" ");
}
// Dota 会把透明加色面片的完整外形投到地面。对独立的圆形光晕裁去黑色四角，
// 按原 UV 做双线性插值，保留原平面位置、朝向、骨骼变换和贴图比例。
function halo(g,uv,start,bind,radius,grid=false) {
  // 等距网格也只取 UV 四角。H00P 的光晕在第二个纵向贴图周期内，
  // E008 与 E00H 则只用了贴图中央一段，插值时须保留原始覆盖范围。
  const verts=grid?[...new Set(g.Faces)]:[...new Set(g.Faces.slice(start,start+6))];
  const corners=grid?verts.filter(v=>[uv[2*v],uv[2*v+1]].every(k=>k===0||k===1)):verts;
  if(corners.length!==4||corners.some(v=>g.VertexGroup[v]!==g.VertexGroup[corners[0]])) return;
  const tile=Math.round(Math.min(...corners.map(v=>uv[2*v+1])));
  const lo=[0,1].map(k=>Math.min(...corners.map(v=>uv[2*v+k]))-(k?tile:0));
  const hi=[0,1].map(k=>Math.max(...corners.map(v=>uv[2*v+k]))-(k?tile:0));
  const inset=radius===.32&&lo.every(v=>v>.005&&v<.1)&&hi.every(v=>v>.9&&v<.995);
  const positions=[];
  for(const v of corners) {
    const x=inset?(uv[2*v]-lo[0])/(hi[0]-lo[0]):uv[2*v];
    const y=inset?(uv[2*v+1]-tile-lo[1])/(hi[1]-lo[1]):uv[2*v+1]-tile;
    if(Math.abs(x-Math.round(x))>.005||Math.abs(y-Math.round(y))>.005||x<-.005||x>1.005||y<-.005||y>1.005) return;
    const index=Math.round(x)+2*Math.round(y);
    if(positions[index]) return;
    positions[index]=xyz(g.Vertices,v);
  }
  const n=xyz(g.Normals,corners[0]);
  const position=(x,y)=>mix(mix(positions[0],positions[1],x),mix(positions[2],positions[3],x),y);
  if(grid&&verts.some(v=>vec3.distance(position(uv[2*v],uv[2*v+1]),xyz(g.Vertices,v))>.001)) return;
  const points=[];
  for(let i=0;i<16;i++){
    const x=.5+radius*Math.cos(i*Math.PI/8),y=.5+radius*Math.sin(i*Math.PI/8);
    const p=inset?position((x-lo[0])/(hi[0]-lo[0]),(y-lo[1])/(hi[1]-lo[1])):position(x,y);
    points.push(bind(p,Math.hypot(...n)>.001?n:[0,0,1],[x,1-y]));
  }
  return points;
}
const pose=(i,v,r=zero)=>[i,...v,...r].map(fmt).join(" ")+"\n";
function exportMesh(ctx){
  const {out,work,key,source,model:m,report,renderer:rr,num,clips,layers,ribbons,fx,file,write}=ctx;
  const {id,dir}=source,read=name=>fs.readFileSync(path.join(out,dir,name),"utf8").replaceAll("\r","");
  const original=path.join(work,"original",file),dest=path.join(out,file);
  const current=fs.readFileSync(dest,"utf8");
  if(!current.includes("/wfx_body.smd")) write(original,current);
  let vmdl=fs.readFileSync(original,"utf8").replaceAll("\r","");
  const base=read("body.smd"),bones=report.bones,byId=new Map(bones.map(b=>[b.id,b.index]));
  const newBones=[],tracks=[],attachments=[],materials=[],triangles=[],replace=new Set();
  const state=rr.rendererData;
  // 标准游廊俯角。粒子使用相机精灵，原图的网格广告板按俯视镜头采样。
  rr.setCamera([480,0,690],quat.setAxisAngle([],[0,1,0],-.965));
  if(report.vanish) for(const b of bones) if(b.parent===0) m.Nodes[b.id].Scaling=undefined;
  const matrix=id=>state.nodes[id].matrix;
  const sourceScale=report.sourceScale||1;
  function transformed(v,ids){
    const p=average(ids.map(id=>point(v,matrix(id))));
    return vec3.scale(p,p,1/sourceScale);
  }
  function bone(ref,name){
    const i=bones.length+newBones.length;
    newBones.push({i,name:name||"wfd"+i,ref});
    return i;
  }
  function material(opts) {
    const mat=emitMaterial({...opts,out,texture:path.resolve(opts.texture),key:"wf_"+key+"_"+materials.length});
    const name=path.basename(mat,".vmat");
    materials.push({name,mat});
    return name;
  }
  function attach(e,name,parent) {
    const index=bone(Array.from(e.PivotPoint),parent);
    attachments.push('{ _class = "Attachment" name = "'+name+'" parent_bone = "'+parent+'" relative_origin = [ 0.0, 0.0, 0.0 ] relative_angles = [ 0.0, 0.0, 0.0 ] weight = 1.0 ignore_rotation = false }');
    tracks.push(lines=>lines.push(pose(index,transformed(e.PivotPoint,[e.ObjectId]),euler(matrix(e.ObjectId)))));
  }
  for(const {cp,e} of fx) attach(e,"wfx"+cp,"wfp"+cp);
  // 强化箭和手持法术跟随手部 Ref 的动作轨道。普攻的出射点可能固定在根骨骼上。
  for(const slot of ctx.attachments) {
    // 扫地僧继承酒仙的引擎粒子。原图只有左手和头部 Ref，使用这两个跟随动作的节点。
    if(slot==="attach_keg"||slot==="attach_mouth"){
      const ref=slot==="attach_keg"?"hand left":"head ref";
      const node=m.Attachments.find(a=>a.Name.trim().toLowerCase()===ref);
      assert(node,id+" 缺少原图挂点 "+ref);
      attach(node,slot,"wfp_"+slot);
      continue;
    }
    const [kind,side]=slot.split("_");
    // 白虎的 Hand Second Left 是背部位置。狂暴特效使用成对的 Hand First 前掌。
    const node=m.Attachments.find(a=>id==="nwwd"?a.Name.trim().toLowerCase()==="hand first "+side+" ref":
      kind==="weapon"?/^weapon ref$/i.test(a.Name.trim()):
      /hand/i.test(a.Name)&&a.Name.toLowerCase().includes(side));
    assert(node,id+" 缺少原图挂点 "+slot);
    attach(node,"wfx_"+slot,"wfp_"+slot);
  }
  // 每个截面取发射器历史时刻的上下边，关停后只让已生成部分走完寿命。
  const strips=[];
  for(const {e,peak} of ribbons){
    const l=m.Materials[e.MaterialID].Layers[0];
    const tex=typeof l.TextureID==="number"?l.TextureID:l.TextureID.Keys[0].Vector[0];
    const alpha=typeof e.Alpha==="number"?e.Alpha:Math.max(...e.Alpha.Keys.map(k=>k.Vector[0]));
    const mat=material({texture:source.textures[tex],color:e.Color||white,alpha,mode:l.FilterMode});
    const segments=Math.min(18,Math.max(2,Math.ceil(peak*e.LifeSpan)));
    const origin=Array.from(e.PivotPoint),points=[];
    for(let i=0;i<=segments;i++){
      const pair=[];
      for(const side of [0,1]){
        const v=[origin[0]+i,origin[1]+side,origin[2]],b=bone(v);
        pair.push({b,line:vertex(v,[0,0,1],[i/segments,1-side],[[b,1]])});
      }
      if(i){
        const [a,b]=points[i-1],[c,d]=pair;
        triangles.push(mat,a.line,b.line,c.line,mat,b.line,d.line,c.line);
      }
      points.push(pair);
    }
    strips.push({points,e,alpha,segments});
  }
  // 特殊半透明建筑以前使用不透明占位面。在带特效的副本里剔除重复三角面。
  const signature=vertices=>vertices.flat().map(fmt).join("/");
  const tint=source.rgb.map(c=>c/255);
  const waterFaces=new Map(),waterSlots=new Map();
  for(const {g,i,l,ga,peak,min,extra} of layers){
    const texture=typeof l.TextureID==="number"?l.TextureID:l.TextureID.Keys[0].Vector[0];
    const team=m.Textures[texture].ReplaceableId;
    const color=ga?.Color?.Keys?ga.Color.Keys[0].Vector:ga?.Color||white;
    const uv=g.TVertices[l.CoordId]||g.TVertices[0],lines=[],groups=new Map(),bindings=new Map();
    const sequence=id==="N00E"&&l.TextureID.Keys?waterSequence(m,source,l,uv):undefined;
    const baseLayer=sequence&&m.Materials[g.MaterialID].Layers[0];
    const baseSequence=baseLayer&&waterSequence(m,source,baseLayer,uv);
    // 两种幽灵在本体转换时已有一层着色网格，叠加时保留轮廓和脸部细节。
    const existing=id==="n00S"&&i===0||id==="E00G"&&i<=1;
    const alpha=sequence?.alpha??peak*(existing ? .23 : 1);
    const paint={texture:source.textures[texture],color:tint.map((c,k)=>c*color[k])};
    const mat=material({...paint,mode:extra?2:l.FilterMode,alpha,sequence,
      uv:offset(m.TextureAnims[l.TVertexAnimId]),pulse:pulse(l.Alpha,alpha)||pulse(ga?.Alpha,alpha)});
    const basePaint=baseSequence&&{...paint,mode:baseLayer.FilterMode,alpha:baseSequence.alpha,sequence:baseSequence};
    const radius=team===2 ? .32 : /glow/i.test(m.Textures[texture].Image) ? .46 : 0;
    for(const v of new Set(g.Faces)){
      const group=g.VertexGroup[v];
      if(!groups.has(group)) groups.set(group,[]);
      groups.get(group).push(v);
    }
    const center=average([...new Set(g.Faces)].map(v=>xyz(g.Vertices,v)));
    const first=g.Groups[g.VertexGroup[g.Faces[0]]];
    for(const [group,verts] of groups){
      const ids=g.Groups[group];
      assert(ids.length>0);
      const points=verts.map(v=>xyz(g.Vertices,v)),ref=average(points);
      const dynamic=min<peak-.001||extra||ids.some(id=>m.Nodes[id].Flags&120||m.Nodes[id].Scaling?.Keys);
      const originalBones=ids.map(id=>byId.get(id)).filter(n=>n>0);
      let bind=(v,n,uv)=>vertex(v,n,uv,originalBones.map(b=>[b,1/originalBones.length]));
      if(dynamic||!originalBones.length||originalBones.length>3){
        const controls=basis(points,bone);
        bind=controls.bind;
        tracks.push(lines=>{
          // 恒定的水纹亮度写到材质，不对网格做缩放；只在原图隐藏本体时收拢。
          const opacity=Math.max(0,num(ga?.Alpha,1)*(sequence?1:num(l.Alpha,1)));
          const ratio=Math.min(1,Math.sqrt(opacity/peak));
          const target=ratio>=1?null:transformed(team===2?ref:center,team===2?ids:first);
          for(const [j,index] of controls.indices){
            const p=transformed(controls.corners[j],ids);
            lines.push(pose(index,target?mix(target,p,ratio):p));
          }
        });
      }
      bindings.set(group,bind);
      for(const v of verts){
        const p=xyz(g.Vertices,v),n=xyz(g.Normals,v);
        const u=sequence?(uv[2*v]+1)/(sequence.repeat*sequence.files.length):uv[2*v];
        lines[v]=bind(p,Math.hypot(...n)>.0001?n:[0,0,1],[u,1-uv[2*v+1]]);
      }
    }
    if(team===2&&groups.size===1&&g.Faces.length>6){
      const ring=halo(g,uv,0,bindings.get(g.VertexGroup[g.Faces[0]]),radius,true);
      if(ring){
        for(let k=2;k<ring.length;k++) triangles.push(mat,ring[0],ring[k-1],ring[k]);
        continue;
      }
    }
    for(let f=0;f<g.Faces.length;f+=3){
      const ring=radius&&halo(g,uv,f,bindings.get(g.VertexGroup[g.Faces[f]]),radius);
      if(ring){
        for(let k=2;k<ring.length;k++) triangles.push(mat,ring[0],ring[k-1],ring[k]);
        f+=3;
        continue;
      }
      const tri=Array.from(g.Faces.slice(f,f+3));
      triangles.push(mat,...tri.map(v=>lines[v]));
      if(basePaint) waterFaces.set(signature(tri.map(v=>xyz(g.Vertices,v))),{paint:basePaint,vertices:tri.map(v=>lines[v])});
      if(id==="hprt"&&[5,6].includes(i)||(id==="haro"||id==="n00G")&&i===15)
        replace.add(signature(tri.map(v=>xyz(g.Vertices,v))));
    }
  }
  const nodes=newBones.map(b=>b.i+' "'+b.name+'" 0\n').join("");
  let [reference,body]=base.split("\ntriangles\n");
  assert(reference&&body);
  if(newBones.length) reference=appendNodes(reference,nodes).replace(/\nend$/,"\n"+newBones.map(b=>pose(b.i,b.ref)).join("")+"end");
  let dropped=0;
  if(replace.size||waterFaces.size){
    const lines=body.trim().split("\n"),keep=[];
    for(let i=0;i<lines.length-1;i+=4){
      const face=lines.slice(i,i+4);
      const sig=signature(face.slice(1).map(v=>v.split(" ").slice(1,4).map(Number)));
      const water=waterFaces.get(sig);
      if(water){
        // 同一三角形的底色与高光共享量化后的控制骨，避免原始四权重被编译器裁剪后两层分开。
        if(!waterSlots.has(face[0])) waterSlots.set(face[0],material(water.paint));
        keep.push(waterSlots.get(face[0]),...water.vertices);
        waterFaces.delete(sig);
      }else if(replace.has(sig)) dropped++;
      else keep.push(...face);
    }
    assert(dropped>=replace.size,id+" 重复面处理失败 "+dropped+"/"+replace.size);
    assert(!waterFaces.size,id+" 缺少水纹底层网格");
    for(const slot of waterSlots.keys())vmdl=vmdl.replace(new RegExp('\\{ from = "'+slot+'\\.vmat"[^}]+\\},?'),"");
    body=keep.join("\n")+"\nend\n";
  }
  const save=(name,data)=>write(path.join(out,dir,"wfx_"+name+".smd"),data);
  save("body",reference+"\ntriangles\n"+body.replace(/end\s*$/,"")+(triangles.length?triangles.join("\n")+"\n":"")+"end\n");
  vmdl=vmdl.replace(dir+"body.smd",dir+"wfx_body.smd");
  const remaps=materials.map(({name,mat})=>'{ from = "'+name+'.vmat" to = "'+mat+'" }');
  if(remaps.length) vmdl=vmdl.replace("remaps = [","remaps = [\n"+remaps.join(",\n")+",");
  if(attachments.length) vmdl=vmdl.replace('"AttachmentList" children = [','"AttachmentList" children = [\n'+attachments.join(",\n")+",");
  if(newBones.length) for(const [action,clip] of Object.entries(clips)){
    clip.select();
    const anim=appendNodes(read(action+".smd"),nodes);
    const blocks=anim.trimEnd().slice(0,-3).split("\ntime ");
    assert.equal(blocks.length,clip.n+2,key+" "+action+" 帧数不一致");
    const poses=[];
    for(let i=0;i<=clip.n;i++){
      clip.sample(clip.ms*i/clip.n,true);
      const lines=[];
      tracks.forEach(update=>update(lines));
      poses.push(lines);
      for(const strip of strips){
        const {e,alpha}=strip;
        if(!i) strip.frames=[];
        const p=Array.from(e.PivotPoint);
        const visible=num(e.Visibility,0)>0&&num(e.EmissionRate)>0;
        const ratio=visible&&alpha?num(e.Alpha,1)/alpha:0;
        strip.frames.push([-num(e.HeightBelow),num(e.HeightAbove)].map(delta=>
          transformed([p[0],p[1]+ratio*delta,p[2]],[e.ObjectId])));
      }
    }
    for(let i=0;i<=clip.n;i++){
      for(const {points,e,segments,frames} of strips){
        for(let j=0;j<=segments;j++){
          const t=e.LifeSpan*j/segments,back=i-t*clip.n*1000/clip.ms;
          const frame=back>=0?back:action==="idle"||action==="walk"?((back%clip.n)+clip.n)%clip.n:0;
          const a=Math.floor(frame),b=Math.min(a+1,clip.n);
          for(const s of [0,1]){
            const pos=mix(frames[a][s],frames[b][s],frame-a);
            pos[2]-=.5*(e.Gravity||0)*t*t;
            poses[i].push(pose(points[j][s].b,pos));
          }
        }
      }
      assert.equal(poses[i].length,newBones.length);
      blocks[i+1]=blocks[i+1].trimEnd()+"\n"+poses[i].sort((a,b)=>parseInt(a)-parseInt(b)).join("").trimEnd();
    }
    save(action,blocks.join("\ntime ")+"\nend\n");
    vmdl=vmdl.replaceAll(dir+action+".smd",dir+"wfx_"+action+".smd");
  }
  assert(vmdl.includes("wfx_body.smd")&&(!fx.length||vmdl.includes('"wfx1"')));
  write(dest,vmdl);
  return {extraBones:newBones.length,triangles:triangles.length/4,dropped,materials:materials.map(o=>o.mat)};
}
module.exports=exportMesh;
