import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from "node:fs";
import {resolve,sep} from "node:path";
import {spawnSync} from "node:child_process";

// 本地清单按原图编号和动作分组。仅使用用户已提供的声音，不联网补素材。
const root=resolve(".local/audio");
const bin=resolve(root,"lib/imageio_ffmpeg/binaries");
const exe=existsSync(bin) && readdirSync(bin).find(f=>/^ffmpeg.*\.exe$/.test(f));
const ffmpeg=process.env.FFMPEG || (exe && resolve(bin,exe)) || "ffmpeg";
const json=file=>JSON.parse(readFileSync(resolve(root,file),"utf8").replace(/^\uFEFF/,""));
const directory="sounds/wtd_war3/";
mkdirSync("content/"+directory,{recursive:true});
mkdirSync("content/soundevents",{recursive:true});
const clips=new Map();
function convert(group,file) {
  const base=resolve(root,group),path=resolve(base,file);
  assert(path.startsWith(base+sep),file);
  const id=createHash("sha256").update("mono44-v1").update(readFileSync(path)).digest("hex").slice(0,20);
  if(clips.has(id)) return id;
  const dest="content/"+directory+id+".wav";
  if(!existsSync(dest)) {
    // 去掉原文件中可能导致无限循环的 smpl 标记，保留原速、音高和动态。
    const r=spawnSync(ffmpeg,["-v","error","-nostdin","-i",path,"-vn","-ac","1","-ar","44100","-f","s16le","-"],
      {windowsHide:true,maxBuffer:32*1024*1024});
    assert(r.status===0 && r.stdout.length>0,file+" "+(r.error ?? r.stderr));
    const pcm=r.stdout;
    let peak=0,sum=0;
    for(let i=0;i<pcm.length;i+=2) {
      const n=pcm.readInt16LE(i);
      peak=Math.max(peak,Math.abs(n));
      sum+=n*n;
    }
    assert(peak>0,"空音频 "+file);
    const gain=Math.min(4,27500/peak,3700/Math.sqrt(2*sum/pcm.length));
    for(let i=0;i<pcm.length;i+=2) pcm.writeInt16LE(Math.round(pcm.readInt16LE(i)*gain),i);
    const header=Buffer.from("524946460000000057415645666d7420100000000100010044ac000088580100020010006461746100000000","hex");
    header.writeUInt32LE(pcm.length+36,4);
    header.writeUInt32LE(pcm.length,40);
    writeFileSync(dest,Buffer.concat([header,pcm]));
  }
  const data=readFileSync(dest);
  assert(data.length===data.readUInt32LE(40)+44 && data.readUInt32LE(24)===44100,dest);
  clips.set(id,(data.length-44)/88200);
  return id;
}

const bank={},events=[],durations={};
const hits=json("monster/hits.json");
const evidence=json("monster/evidence.json");
const levels={
  hero:{select:.84,move:.74,attack:.78,spawn:.84,death:.81},
  monster:{attack:.35,hit:.27,death:.56,spawn:.55},
  weapon:{Flesh:.42,Metal:.39,Ethereal:.42,Wood:.42,Stone:.39},
  skill:{cast:.71,hit:.49,loop:.42,upgrade:.8}
};
for(const [group,mix] of Object.entries(levels)) {
  const manifest=group==="weapon"?hits:json(group+"/manifest.json");
  if(group==="hero" && existsSync(resolve(root,"hero/extra-responses.json"))) {
    for(const [id,row] of Object.entries(json("hero/extra-responses.json")))
      for(const [key,files] of Object.entries(row)) if(!manifest[id][key]?.length) manifest[id][key]=files;
  }
  if(group==="skill" && existsSync(resolve(root,"skill/passive.json")))
    Object.assign(manifest,json("skill/passive.json"));
  if(group==="skill" && existsSync(resolve(root,"skill/fallback.json"))) {
    for(const [id,row] of Object.entries(json("skill/fallback.json"))) {
      if(!Object.values(manifest[id] ?? {}).some(files=>files.length)) manifest[id]=row;
    }
  }
  if(group==="skill" && existsSync(resolve(root,"skill/eGem.wav"))) manifest.medal={upgrade:["eGem.wav"]};
  const table=bank[group]={};
  for(const [key,row] of Object.entries(manifest)) {
    assert(/^[A-Za-z0-9_]+$/.test(key),key);
    const entry={};
    for(const [action,files] of Object.entries(row)) {
      assert(Object.hasOwn(mix,action) && Array.isArray(files),key+" "+action);
      if(!files.length) continue;
      const ids=[...new Set(files.map(f=>convert(group==="weapon"?"monster":group,f)))];
      const event="Wtd."+group+"."+key+"."+action;
      const local=(group==="hero" && action!=="death") || action==="upgrade";
      const paths=ids.map(id=>directory+id+".vsnd");
      events.push("  "+event+" = {\n    type = \"dota_src1_"+(local?"2d":"3d")+"\"\n    volume = "+mix[action]+
        "\n    pitch = 1.0\n    soundlevel = "+(group==="monster"?"78.0":"85.0")+
        "\n    limiter_on = 1.0\n    vsnd_files = "+JSON.stringify(paths.length===1?paths[0]:paths)+"\n  }");
      entry[action]=event;
      if(local || group==="monster" && action==="attack" && evidence[key].choices.attack.source.startsWith("ack "))
        durations[event]=Math.ceil(Math.max(...ids.map(id=>clips.get(id)))*10)/10;
    }
    if(Object.keys(entry).length) table[key]=entry;
  }
  console.log(group,Object.keys(table).length,"组，累计",clips.size,"个音频文件");
}
bank.units=json("monster/runtime.json");
bank.materials=json("monster/hitmap.json");
bank.durations=durations;
assert.equal(new Set(events.map(s=>s.split(" = ")[0].trim().toLowerCase())).size,events.length,"声音事件名重复");
const source="<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:generic:version{7412167c-06e9-4698-aff2-e63eb59037e7} -->\n{\n"+events.join("\n")+"\n}\n";
writeFileSync("content/soundevents/wtd_war3.vsndevts",source);
writeFileSync(resolve(root,"bank.json"),JSON.stringify({bank,clips:[...clips.keys()]},null,2));
console.log(events.length,"个事件。请先编译 sounds/wtd_war3/*.wav 和 soundevents/wtd_war3.vsndevts，再运行 npm run check。");
