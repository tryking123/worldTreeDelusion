import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";

// 只读取本机已转码并编译的纹理。公开构建不依赖原图、转码工具或本地清单。
const root=resolve(import.meta.dirname,"../..");
const file=resolve(root,".local/war-art/icons.json");
const useLocal=process.env.WTD_PUBLIC!=="1";
const index=useLocal && existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{};
const portraitsFile=resolve(root,".local/war-art/portrait.json");
const portraits=useLocal && existsSync(portraitsFile)?JSON.parse(readFileSync(portraitsFile,"utf8")):{};
const folders={items:"items",slots:"spellicons",skills:"spellicons",heroes:"heroes"};

export function warIcon(group,key,fallback) {
  const portrait=portraits[key];
  if(group==="heroes" && typeof portrait==="string" && /^icons\/npc_wtd_preview_[a-z0-9]{4}$/.test(portrait)
    && existsSync(resolve(root,"content/panorama/images/heroes/"+portrait+".png"))
    && existsSync(resolve(root,"game/panorama/images/heroes/"+portrait+"_png.vtex_c"))) return portrait;
  const hash=index[group]?.[key],folder=folders[group];
  if(!folder || typeof hash!=="string" || !/^[a-f0-9]{18}$/.test(hash)) return fallback;
  const icon="wtd_war3/"+hash,path="panorama/images/"+folder+"/"+icon;
  if(!existsSync(resolve(root,"content",path+".png")) ||
     !existsSync(resolve(root,"game",path+"_png.vtex_c"))) return fallback;
  return icon;
}
