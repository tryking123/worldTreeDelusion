declare global {
  interface CustomGameEventDeclarations {
    wtd_selection_pause: {action:string;revision:number};
  }
}

/** 无限期暂停只归本轮选将所有。发起人离线不影响暂停，任一在线队员均可继续。 */
export function installSelectionPause(getDeadline:()=>number) {
  let held=false, revision=0;
  function publish(name="") {
    const state={id:name,enabled:held?1:0,revision:++revision,
      deadline:held?Math.max(0,getDeadline()-GameRules.GetGameTime()):0};
    CustomNetTables.SetTableValue("wtd_selection","pause",state);
  }
  function release() {
    if(!held) return;
    held=false;
    if(GameRules.IsGamePaused()) PauseGame(false);
    publish();
  }
  ListenToGameEvent("game_rules_state_change",()=>{
    if(GameRules.State_Get()!==GameState.HERO_SELECTION) {release();return;}
    publish();
    // 原生快捷键也能解除暂停。这里只跟随引擎状态，不设置恢复期限。
    GameRules.GetGameModeEntity().SetContextThink("wtd_selection_pause",()=>{
      if(GameRules.State_Get()!==GameState.HERO_SELECTION) {release();return undefined;}
      if(held && !GameRules.IsGamePaused()) release();
      return .25;
    },.25);
  },undefined);
  CustomGameEventManager.RegisterListener("wtd_selection_pause",(source,e)=>{
    const pid=e.PlayerID;
    if(GameRules.State_Get()!==GameState.HERO_SELECTION || e.revision!==revision ||
        !PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS ||
        PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) return;
    const player=PlayerResource.GetPlayer(pid);
    if(!player || player.entindex()!==source) return;
    if(e.action==="resume") {release();return;}
    if(e.action!=="pause" || held || GameRules.IsGamePaused() || getDeadline()<=GameRules.GetGameTime()) return;
    held=true;
    PauseGame(true);
    publish(PlayerResource.GetPlayerName(pid));
  });
}
