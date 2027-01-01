"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");

// 以编译后的外部资源表为准，同时检查源模型的挂点、动作及粒子控制点。
module.exports=function verify({root,work,out,sources,read,write}){
  const models=read(path.join(work,"models.json")),groups=read(path.join(work,"particles.json"));
  const assets=new Set(),data=new Map(),stats={};
  const text=file=>fs.readFileSync(path.join(out,file),"utf8");
  const count=(key,n=1)=>stats[key]=(stats[key]||0)+n;
  function compiled(file){
    if(data.has(file)) return data.get(file);
    const bytes=fs.readFileSync(path.join(root,"game",file+"_c"));
    assert(bytes.length>64,file);
    const s=bytes.toString("latin1");
    data.set(file,s);assets.add(file);count(path.extname(file).slice(1));
    return s;
  }
  function particle(file,slots,chain=new Set()){
    assert(!chain.has(file),"粒子循环依赖 "+file);
    chain.add(file);
    const src=text(file),bytes=compiled(file);
    for(const [,ref] of src.matchAll(/resource:"(particles\/wtd_war3\/fx\/\w+\.v(?:pcf|tex))"/g)){
      assert(bytes.includes(ref),file+" 未编入 "+ref);
      if(ref.endsWith(".vpcf")) particle(ref,slots,chain);
      else compiled(ref);
    }
    for(const [,cp] of src.matchAll(/m_nControlPoint(?:Number)?\s*=\s*(\d+)/g)) slots.add(Number(cp));
    chain.delete(file);
  }
  assert.equal(Object.keys(models).length,Object.keys(sources).length);
  for(const file in groups) assert(models[file],"未找到模型 "+file);
  for(const [file,row] of Object.entries(models)){
    const src=text(file),bytes=compiled(file);
    if(!row.materials) {assert(!groups[file]);continue;}
    count(row.kind);
    for(const k of ["glow","blend","pre2","prem","light","ribbon"]) count(k,row[k]);
    assert(src.includes("/wfx_body.smd"),"未接入特效网格 "+file);
    for(const mat of row.materials){
      assert(bytes.includes(mat),"模型未编入材质 "+file+" "+mat);
      const maps=compiled(mat).match(/materials\/wtd_war3\/fx\/\w+\.vtex/g);
      assert(maps?.length,mat);
      for(const map of maps) compiled(map);
    }
    const cfg=groups[file]||{},attached=new Set(),windows=new Map();
    for(const group of Object.values(cfg)){
      count("groups");
      const slots=new Set();
      particle(group.path,slots);
      const expected=[];
      for(let cp=group.first;cp<group.first+group.count;cp++){
        assert(src.includes('name = "wfx'+cp+'" parent_bone = "wfp'+cp+'"'),file+" CP"+cp);
        attached.add(cp);expected.push(cp);
      }
      assert.deepEqual([...slots].sort((a,b)=>a-b),expected,group.path);
      const durations=group.duration.split(",").map(Number);
      for(const [i,name] of ["idle","walk","attack","cast","death"].entries()){
        let last=0;
        if(!group[name]) continue;
        for(const range of group[name].split(",")){
          const [a,b]=range.split("-").map(Number);
          assert(a>=last&&b>a&&b<=durations[i],file+" "+name+" "+range);
          // 一根挂点可分时复用不同发射参数，但同一动作的任一时刻只能命中一组。
          for(const cp of expected){
            const key=name+":"+cp;
            if(!windows.has(key)) windows.set(key,[]);
            const seen=windows.get(key);
            assert(seen.every(([start,end])=>b<=start||a>=end),file+" CP"+cp+" 时间窗重叠 "+name+" "+range);
            seen.push([a,b]);
          }
          last=b;count("windows");
        }
      }
    }
    assert.equal(attached.size,row.pre2+row.prem+row.light,file);
    for(const [,smd] of src.matchAll(/source_filename = "(models\/[^"]+\.smd)"/g)){
      const anim=text(smd);
      assert(!/NaN|Infinity|undefined/.test(anim),smd);
      for(const cp of attached) assert(anim.includes('"wfp'+cp+'"'),smd+" CP"+cp);
    }
  }
  assert(stats.groups&&stats.vmat&&stats.vpcf);
  write(path.join(root,".local/war-art/model-fx.json"),JSON.stringify({stats,assets:[...assets].sort(),groups},null,2)+"\n");
  console.log("War3 FX",stats);
};
