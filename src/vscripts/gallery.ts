import {prepare} from "./book";
import {Actor,live} from "./combat";
import {asura,roster} from "./roster";

declare global {
  interface CustomGameEventDeclarations {
    wtd_gallery_step:{page:number};
    wtd_gallery_state:{page:number;x:number;y:number;z:number};
  }
}

/** 只供显式指定 -wtd_gallery 的本地空局按页对照模型，不占用玩家英雄槽。 */
export function installGallery() {
  const heroes=[...roster,asura];
  let group:Actor[]=[],generation=0;
  CustomGameEventManager.RegisterListener("wtd_gallery_step",(source,e)=>{
    const pid=e.PlayerID;
    if(pid!==0 || GameRules.State_Get()!==GameState.GAME_IN_PROGRESS) return;
    const client=PlayerResource.GetPlayer(pid);
    if(!client || client.entindex()!==source || typeof e.page!=="number" || e.page!==Math.floor(e.page)) return;
    const token=++generation;
    for(const h of group) if(IsValidEntity(h)) UTIL_Remove(h);
    group=[];
    if(e.page<0 || e.page>=Math.ceil(heroes.length/7)) return;
    const page=e.page;
    const center=GetGroundPosition(Vector(-5392,-4496,0),undefined);
    CustomGameEventManager.Send_ServerToPlayer(client,"wtd_gallery_state",{page,x:center.x,y:center.y,z:center.z});
    const row=heroes.slice(page*7,page*7+7);
    function show(i:number) {
      if(token!==generation || i>=row.length) return;
      const [id,,base]=row[i];
      const unit="npc_dota_hero_"+base;
      PrecacheUnitByNameAsync(unit,()=>{
        if(token!==generation) return;
        const pos=Vector(center.x+(i-3)*222,center.y,center.z+40);
        const h=CreateUnitByName(unit,pos,false,undefined,undefined,DotaTeam.GOODGUYS) as Actor;
        if(!live(h) || h.GetPlayerOwnerID()>=0) {print("[WTD-GALLERY] failed",id);show(i+1);return;}
        group.push(h);
        h.SetAbsOrigin(pos);
        h.SetIdleAcquire(false);h.SetAcquisitionRange(0);h.SetForwardVector(Vector(0,-1,0));
        prepare(h,id);
        h.SetContextThink("wtd_gallery_log",()=>{
          if(!live(h) || generation!==token) return undefined;
          print("[WTD-GALLERY]",id,h.GetModelName(),h.GetModelScale(),h.GetSequence(),h.GetRenderAlpha(),h.GetChildren().filter(child=>child.GetClassname()==="dota_item_wearable").length);
          return undefined;
        },1.5);
        show(i+1);
      });
    }
    show(0);
  });
}
