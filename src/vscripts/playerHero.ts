/** 需要完整外观的自定义英雄先独立创建，再交给玩家，以免客户端自动装配账号饰品。 */
type Assigned = CDOTA_BaseNPC_Hero & {wtdPlayer?:PlayerID};

/** 逻辑归属只在服务器设置。独立创建的英雄即使已交由玩家控制，原生归属也可能仍为 -1。 */
export function playerOf(hero:CDOTA_BaseNPC):PlayerID {
  const pid=(hero as Assigned).wtdPlayer;
  if(pid!==undefined && PlayerResource.GetSelectedHeroEntity(pid)===hero) return pid;
  return hero.GetPlayerOwnerID();
}

export function balance(hero:CDOTA_BaseNPC):number {
  const pid=playerOf(hero);
  return pid>=0?PlayerResource.GetGold(pid):0;
}
export function award(hero:CDOTA_BaseNPC,amount:number,reason:ModifyGoldReason) {
  const pid=playerOf(hero);
  if(pid>=0) PlayerResource.ModifyGold(pid,amount,true,reason);
}
export function spend(hero:CDOTA_BaseNPC,amount:number,reason:ModifyGoldReason) {
  const pid=playerOf(hero);
  if(pid>=0) PlayerResource.SpendGold(pid,amount,reason);
}

/** 仅在选将结束、初始英雄尚无物品时交接。交接失败保留原英雄。 */
export function assignCustomHero(original:CDOTA_BaseNPC_Hero,pid:PlayerID) {
  const controller=PlayerResource.GetPlayer(pid);
  if(!controller || controller.GetAssignedHero()!==original || PlayerResource.GetSelectedHeroEntity(pid)!==original) return original;
  for(let i=0;i<9;i++) if(original.GetItemInSlot(i)) return original;
  const spawn=original.GetAbsOrigin();
  const hero=CreateUnitByName(original.GetUnitName(),spawn,false,undefined,undefined,original.GetTeamNumber()) as Assigned;
  if(!hero || hero.IsNull() || hero.GetPlayerOwnerID()>=0) return original;
  if(!hero.IsRealHero()) { UTIL_Remove(hero); return original; }
  hero.SetOwner(controller);
  hero.SetControllableByPlayer(pid,true);
  hero.SetRespawnPosition(spawn);
  hero.SetForwardVector(original.GetForwardVector());
  controller.SetAssignedHeroEntity(hero);
  if(controller.GetAssignedHero()!==hero || PlayerResource.GetSelectedHeroEntity(pid)!==hero) {
    controller.SetAssignedHeroEntity(original);
    UTIL_Remove(hero);
    return original;
  }
  hero.wtdPlayer=pid;
  UTIL_Remove(original);
  PlayerResource.SetCameraTarget(pid,hero);
  hero.SetContextThink("wtd_release",()=>{PlayerResource.SetCameraTarget(pid,undefined);return undefined;},.15);
  if(IsInToolsMode()) print("[WTD-CUSTOM] assigned",pid,hero.GetUnitName(),hero.GetModelName(),hero.entindex());
  return hero;
}
