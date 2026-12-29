import {existsSync, readFileSync} from "node:fs";
import {resolve} from "node:path";

const root=resolve(import.meta.dirname,"../..");
function manifest(name) {
  const file=resolve(root,".local/war-art",name+".json");
  return process.env.WTD_PUBLIC!=="1" && existsSync(file)?JSON.parse(readFileSync(file,"utf8")):{};
}
const meshes={...manifest("game-meshes"),...manifest("meshes")};

// 每个角色单独判断，未提供原包、缺主体贴图或未完成本地编译时保持原生外观。
export function importedModel(id) {
  const row=meshes[id];
  if(!row || !/^[A-Z0-9]{4}$/.test(id)) return;
  const Model="models/wtd_war3/"+id.toLowerCase()+"/hero.vmdl";
  if(!existsSync(resolve(root,"content",Model)) || !existsSync(resolve(root,"game",Model+"_c"))) return;
  if(!Number.isFinite(row.scale) || row.scale<=0 || row.scale>5) return;
  // 俯视时细身人形在默认血条下过小。飞翼、坐骑和长柄武器需保留横向空间。
  const large=["N015","N01D","O00K","E01K","N01I","N01J","U00L","O009","N01O","U00J","N016","N011","N017"];
  const slender=["E00D","N01B","H00P","E00O","E00N","H01G","E010","N01P","E015","H01N","N01X","H01K","E01L","E01M","O00I","N01M","H01E",
    "E006","N01S","U000","E00G"];
  const factor=large.includes(id)?1.09:slender.includes(id)?1.33:1.21;
  return {Model,ModelScale:Number((row.scale*factor).toFixed(6))};
}
