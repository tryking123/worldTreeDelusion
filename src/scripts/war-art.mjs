import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";

// 只读取本机已转码并编译的纹理。公开构建不依赖原图、转码工具或本地清单。
const root=resolve(import.meta.dirname,"../..");
const useLocal=process.env.WTD_PUBLIC!=="1";
function manifest(name) {
  const file=resolve(root,".local/war-art",name+".json");
  return useLocal && existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{};
}
const index=manifest("icons");
// 地图物编既引用本体图标，也会用内嵌图片覆盖同名路径。地图内的资源优先。
index.items={...manifest("item-icons"),...index.items};
index.heroes={...manifest("game-portraits"),...index.heroes};
// 完整清单按原图可见的主按钮选取复合技能图标，含本体继承图标和修罗的四个技能。
const spells=manifest("skill-icons");
index.slots={...index.slots,...spells.slots};
index.skills={...spells.skills,...index.skills};
const portraits=manifest("portrait");
const folders={items:"items",slots:"spellicons",skills:"spellicons",heroes:"heroes"};

function compiled(folder,icon) {
  const path="panorama/images/"+folder+"/"+icon;
  return existsSync(resolve(root,"content",path+".png")) && existsSync(resolve(root,"game",path+"_png.vtex_c"));
}

export const vipIcon=useLocal && compiled("heroes","wtd_war3/vip_title")?"heroes/wtd_war3/vip_title.png":"";

export function warIcon(group,key,fallback) {
  const hash=index[group]?.[key],folder=folders[group];
  if(folder && typeof hash==="string" && /^[a-f0-9]{18}$/.test(hash)) {
    const icon="wtd_war3/"+hash;
    if(compiled(folder,icon)) return icon;
  }
  // 物编头像优先，仅在缺图时使用本机生成的模型半身像。
  const portrait=portraits[key];
  if(group==="heroes" && typeof portrait==="string" &&
    /^(?:icons\/npc_wtd_preview_|wtd_war3\/render_)[a-z0-9]{4}$/.test(portrait) && compiled(folder,portrait)) return portrait;
  return fallback;
}
