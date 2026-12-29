import {live} from "./combat";
import {syncModelFx} from "./modelFx";

type Skin={Model:string;ModelScale:number};
let table:Record<string,Skin>|undefined;
const unitSkins:Record<string,Skin>={};
function models() {
  if(!table) {
    const units=LoadKeyValues("scripts/npc/npc_units_custom.txt") as Record<string,{Model:string;ModelScale:string}>;
    table={};
    for(const name in units) {
      const u=units[name];
      if(u.Model.startsWith("models/wtd_war3/units/")) {
        unitSkins[name]={Model:u.Model,ModelScale:Number(u.ModelScale)};
        continue;
      }
      if(!name.startsWith("npc_wtd_preview_") || !u.Model.startsWith("models/wtd_war3/")) continue;
      const id=name.substring("npc_wtd_preview_".length).toUpperCase();
      table[id]={Model:u.Model,ModelScale:Number(u.ModelScale)};
    }
  }
  return table;
}

export function localSkins() {
  const skins=models(),list:Skin[]=[];
  for(const id in skins) list.push(skins[id]);
  return list;
}

export function appearanceModel(id:string) {
  return models()[id]?.Model;
}

/** 借用同一份原图外观，保留试炼和模拟委托各自的战斗模板。 */
export function applyUnitAppearance(u:CDOTA_BaseNPC,name:string,scale=1) {
  models();
  const skin=unitSkins[name];
  if(!skin) return;
  u.SetOriginalModel(skin.Model);
  u.SetModel(skin.Model);
  u.SetModelScale(skin.ModelScale*scale);
  syncModelFx(u);
}

/** 完整外观独立装配。只卸下本英雄的原生穿戴，技能、物品与召唤物不受影响。 */
export function applyAppearance(hero:CDOTA_BaseNPC_Hero,id:string) {
  const skin=models()[id];
  const color=skin!==undefined?undefined:id==="E009"?[255,154,255]:id==="N015"?[155,150,164]:undefined;
  if(!skin && !color) return;
  if(skin!==undefined) {
    if(hero.GetModelName()!==skin.Model) hero.SetModel(skin.Model);
    hero.SetModelScale(skin.ModelScale);
    syncModelFx(hero);
    // 原天怒法师、末日使者等骨架的血条高度会让细身角色的血条偏到相邻单位上方。
    hero.SetHealthBarOffsetOverride(id==="E01K" || id==="N01J" || id==="O00H"?185:158);
    if(IsInToolsMode()) print("[WTD-SKIN]",id,hero.GetModelName(),hero.GetModelScale());
  }
  if(color) hero.SetRenderColor(color[0],color[1],color[2]);
  const wear=()=>{
    if(!live(hero)) return;
    // 先取子实体快照。仅处理本局载体自带的饰品，不能在 NextMovePeer 链上边走边删。
    for(const child of hero.GetChildren()) {
      if(!IsValidEntity(child)) continue;
      if(child.GetClassname()!=="dota_item_wearable") continue;
      if(skin!==undefined) child.RemoveSelf();
      else if(color) (child as CBaseModelEntity).SetRenderColor(color[0],color[1],color[2]);
    }
  };
  wear();
  let scans=0;
  hero.SetContextThink("wtd_skin_finish",()=>{
    if(!live(hero)) return undefined;
    wear();
    return ++scans<3?.45:undefined;
  },.1);
}
