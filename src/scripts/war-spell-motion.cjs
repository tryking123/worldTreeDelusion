"use strict";
const {readFileSync,existsSync}=require("node:fs");

// 只给有物编或触发器依据的阶段指定挂点，未指定的阶段继续使用通用命中点。
const points={
  origin:"attach_origin",chest:"attach_hitloc",head:"attach_head",overhead:"attach_healthbar",
  hand:"wfx_hand_right","hand right":"wfx_hand_right","hand left":"wfx_hand_left"
};
module.exports=function motion(skills,compiled) {
  const raw=JSON.parse(readFileSync(".local/spell-map/raw.json","utf8"));
  const source=".local/item-lab/j.txt";
  const script=existsSync(source)?readFileSync(source,"utf8").split(/\r?\n/):[];
  const result={};
  for(const [key,entry] of Object.entries(compiled)) {
    const skill=skills[key];
    if(!skill) continue;
    const rows=skill.raw.split("+").map(id=>raw[id]?.art).filter(Boolean);
    const info={};
    if(entry.missile) {
      const speed=rows.find(a=>Number(a.missilespeed)>0)?.missilespeed;
      if(speed) info.speed=Number(speed);
    }
    for(const stage of ["cast","hit"]) {
      if(!entry[stage]) continue;
      const line=skill.source[stage]?.match(/^war3map\.j:(\d+)/)?.[1];
      const kind=stage==="cast"?"caster":"target";
      const mark=line?script[Number(line)-1]?.match(/AddSpecialEffectTarget(?:UnitBJ)?\(.*?"(origin|chest|head|overhead|hand(?: left| right)?)"/i)?.[1]:
        rows.find(a=>a[kind+"art"]===skill[stage])?.[kind+"attach"];
      const point=points[mark?.toLowerCase().replaceAll(","," ")];
      if(point) info[stage]=point;
    }
    if(Object.keys(info).length) result[key]=info;
  }
  return result;
};
