const modifier="modifier_wtd_model_fx";
type Row={
  path:string;first:string;count:string;light:string;duration:string;
  idle:string;walk:string;attack:string;cast:string;death:string;
};
type Track={duration:number;windows:number[];full:boolean};
export type FxGroup={
  name:string;path:string;first:number;count:number;light:boolean;
  tracks:Track[];
};
export type FxModel={
  groups:FxGroup[];sample:boolean[];changes:boolean;walk:boolean;attack:boolean;cast:boolean;deathEnd:number;
};
export type ModelModifier=CDOTA_Modifier_Lua & {manual?:2|3};
let models:Record<string,FxModel>|undefined;

// 每个模型只解析一次时间窗。同一模型的所有实例共享只读数据，粒子句柄由各自的 modifier 持有。
function track(text:string,duration:number):Track {
  const windows:number[]=[];
  if(text && text!=="") for(const part of text.split(",")) {
    const pair=part.split("-");
    const start=Number(pair[0]),end=Number(pair[1]);
    if(end>start) windows.push(start,end);
  }
  return {duration,windows,full:windows.length===2 && windows[0]===0 && windows[1]>=duration};
}

function load() {
  if(models) return models;
  models={};
  const data=LoadKeyValues("scripts/npc/wtd_model_fx.txt") as Record<string,Record<string,Row>>|undefined;
  if(!data) return models;
  for(const path in data) {
    const model:FxModel={groups:[],sample:[false,false,false,false,false],changes:false,walk:false,attack:false,cast:false,deathEnd:0};
    for(const name in data[path]) {
      const row=data[path][name];
      const count=Number(row.count),first=Number(row.first);
      if(!row.path || !(count>0) || !(first>=0)) continue;
      const durations=row.duration.split(",");
      const tracks=[row.idle ?? "",row.walk ?? "",row.attack ?? "",row.cast ?? "",row.death ?? ""]
        .map((text,i)=>track(text,Number(durations[i])));
      for(let i=0;i<4;i++) {
        const t=tracks[i];
        if(t.windows.length>0 && !t.full) model.sample[i]=true;
        if(model.sample[i] || t.full!==tracks[0].full) model.changes=true;
      }
      // 上身手势也会关掉待机光晕或切换移动尾迹，不能只统计攻击、施法独占的发射器。
      if(tracks[0].full!==tracks[1].full || model.sample[0] || model.sample[1]) model.walk=true;
      if(model.walk || model.sample[2] || tracks[2].full!==tracks[0].full) model.attack=true;
      if(model.walk || model.sample[3] || tracks[3].full!==tracks[0].full) model.cast=true;
      if(tracks[4].windows.length>0) {
        const death=tracks[4].windows;
        model.deathEnd=Math.max(model.deathEnd,death[death.length-1]);
      }
      model.groups.push({name,path:row.path,first,count,light:Number(row.light)===1,tracks});
    }
    if(model.groups.length>0) models[path]=model;
  }
  return models;
}

export function precacheModelFx(context:CScriptPrecacheContext) {
  const bank=load(),seen:Record<string,boolean>={};
  for(const model in bank) for(const group of bank[model].groups) {
    if(seen[group.path]) continue;
    seen[group.path]=true;
    PrecacheResource("particle",group.path,context);
  }
}

export function modelFxFor(path:string):FxModel|undefined {return load()[path];}

/** 剧情直接播放手势时没有攻击或技能事件。原图模型的施法动作统一登记在第一槽。 */
export function playModelGesture(u:CDOTA_BaseNPC,action:"attack"|"cast") {
  const imported=u.GetModelName().startsWith("models/wtd_war3/");
  u.StartGesture(action==="attack"?GameActivity.DOTA_ATTACK:
    imported?GameActivity.DOTA_CAST_ABILITY_1:GameActivity.DOTA_CAST_ABILITY_4);
  const active=u.FindModifierByName(modifier) as ModelModifier|undefined;
  if(!active) return;
  active.manual=action==="attack"?2:3;
  active.ForceRefresh();
}

/** 隐藏、换装和复活都走同一入口。变羊期间保留检查器，以便解除时重新绑定骨骼。 */
export function syncModelFx(u:CDOTA_BaseNPC,hidden=false) {
  if(!IsServer() || !IsValidEntity(u) || u.IsNull() || IsMarkedForDeletion(u)) return;
  const active=u.FindModifierByName(modifier);
  if(hidden || (!modelFxFor(u.GetModelName()) && !u.IsHexed())) {
    if(active) active.Destroy();
  } else if(active) active.ForceRefresh();
  else u.AddNewModifier(u,undefined,modifier,{});
}
