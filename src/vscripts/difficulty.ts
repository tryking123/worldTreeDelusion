import {setStoryDifficulty,storyDifficulty} from "./east/monsters";

declare global {
  interface CustomGameEventDeclarations {
    wtd_difficulty:{step:number};
  }
}

// J6924–6932，设置的是难度下标，界面从难一开始编号。
const labels=["普通","困难","疯狂","恶魔","地狱","天神","诛神"];

/** 房主缺席时按玩家编号交给首位在线真人，重连时重新核验权限。 */
function difficultyHost() {
  let first:PlayerID|undefined;
  for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
    const pid=i as PlayerID;
    if(!PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS ||
        PlayerResource.IsFakeClient(pid) || PlayerResource.GetConnectionState(pid)!==ConnectionState.CONNECTED) continue;
    const player=PlayerResource.GetPlayer(pid);
    if(!player) continue;
    if(GameRules.PlayerHasCustomGameHostPrivileges(player)) return pid;
    if(first===undefined) first=pid;
  }
  return first;
}

export function installDifficulty() {
  let previousHost:PlayerID|undefined,previousLevel=-1;
  function sync() {
    if(GameRules.State_Get()!==GameState.HERO_SELECTION) return undefined;
    const host=difficultyHost(),level=storyDifficulty();
    if(host!==previousHost || level!==previousLevel) {
      previousHost=host;
      previousLevel=level;
      CustomNetTables.SetTableValue("wtd_selection","difficulty",{id:labels[level],deadline:0,enabled:level,host:host ?? -1});
    }
    return .5;
  }
  ListenToGameEvent("game_rules_state_change",()=>{
    if(GameRules.State_Get()!==GameState.HERO_SELECTION) return;
    sync();
    GameRules.GetGameModeEntity().SetContextThink("wtd_difficulty_host",sync,.5);
  },undefined);
  CustomGameEventManager.RegisterListener("wtd_difficulty",(source,e)=>{
    if(GameRules.State_Get()!==GameState.HERO_SELECTION || (e.step!==1 && e.step!==-1)) return;
    const host=difficultyHost();
    if(host===undefined || host!==e.PlayerID || PlayerResource.GetPlayer(host)?.entindex()!==source) return;
    const clock=CustomNetTables.GetTableValue("wtd_selection","clock");
    if(!clock || GameRules.GetGameTime()>=clock.deadline) return;
    const next=storyDifficulty()+e.step;
    if(next<0 || next>=labels.length) return;
    setStoryDifficulty(next);
    sync();
  });
}
