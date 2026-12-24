import {Actor,live,particle,summons,visuals} from "./combat";
import {byUnit,prepare} from "./book";
import {roster} from "./roster";
import {trialEnabled, beginTrial, practice} from "./trials";

declare global {
  interface CustomNetTableDeclarations {
    wtd_selection: Record<string,{id:string;deadline:number}>;
  }
  interface CustomGameEventDeclarations {
    wtd_pick: {id:string};
  }
}

const env=getfenv();
const selected:Partial<Record<PlayerID,string>>={};
let deadline=0;
const modeSeconds=90;

function submit(playerId:PlayerID,id:string) {
  if (GameRules.State_Get()!==GameState.HERO_SELECTION || selected[playerId] ||
      !PlayerResource.IsValidPlayerID(playerId) || PlayerResource.GetTeam(playerId)!==DotaTeam.GOODGUYS) return;
  const player=PlayerResource.GetPlayer(playerId);
  if(!player) return;
  for(const [key,,base] of roster) {
    if(key!==id) continue;
    const carrier="npc_dota_hero_"+base;
    player.SetSelectedHero(carrier);
    selected[playerId]=key;
    CustomNetTables.SetTableValue("wtd_selection",String(playerId),{id:key,deadline});
    print("[WTD] selected",playerId,key,carrier);
    return;
  }
}

function setup() {
  const mode=GameRules.GetGameModeEntity();
  const trial=trialEnabled();
  if(trial) GameRules.SetCustomGameSetupAutoLaunchDelay(1);
  GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.GOODGUYS,4);
  GameRules.SetCustomGameTeamMaxPlayers(DotaTeam.BADGUYS,0);
  GameRules.SetSameHeroSelectionEnabled(true);
  GameRules.SetHeroSelectionTime(modeSeconds+5);
  GameRules.SetHeroSelectPenaltyTime(2);
  mode.SetDraftingBanningTimeOverride(0);
  mode.SetDraftingHeroPickSelectTimeOverride(modeSeconds+5);
  GameRules.SetStrategyTime(1);
  GameRules.SetShowcaseTime(0);
  GameRules.SetPreGameTime(3);
  GameRules.SetStartingGold(0);
  GameRules.SetGoldPerTick(0);
  CustomGameEventManager.RegisterListener("wtd_pick",(source,e)=>{
    const player=PlayerResource.GetPlayer(e.PlayerID);
    if(player && player.entindex()===source && typeof e.id==="string") submit(e.PlayerID,e.id);
    else if(IsInToolsMode()) print("[WTD] rejected picker source",source,player?.entindex());
  });
  ListenToGameEvent("game_rules_state_change",()=>{
    if(trial && GameRules.State_Get()===GameState.GAME_IN_PROGRESS) beginTrial();
    if(GameRules.State_Get()!==GameState.HERO_SELECTION) return;
    if(trial) mode.SetContextThink("wtd_test_pick",()=>{submit(0 as PlayerID,"H000");return undefined;},2);
    deadline=GameRules.GetGameTime()+modeSeconds;
    CustomNetTables.SetTableValue("wtd_selection","clock",{id:"",deadline});
    mode.SetContextThink("wtd_recommend",()=>{
      if(GameRules.State_Get()!==GameState.HERO_SELECTION) return undefined;
      for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
        const pid=i as PlayerID;
        if(PlayerResource.IsValidPlayerID(pid) && !selected[pid]) submit(pid,"H006");
      }
      return undefined;
    },modeSeconds);
  },undefined);
  if(IsInToolsMode()) ListenToGameEvent("player_chat",e=>{
    if(e.text==="-dummy") practice(e.playerid);
  },undefined);
  ListenToGameEvent("npc_spawned",e=>{
    const h=EntIndexToHScript(e.entindex) as Actor | undefined;
    if(!h || !h.IsRealHero() || h.IsIllusion() || h.GetPlayerOwnerID()<0) return;
    const pid=h.GetPlayerOwnerID();
    const id=byUnit[h.GetUnitName()] ?? byUnit[PlayerResource.GetSelectedHeroName(pid)];
    if(!id) {print("[WTD] unknown hero",h.GetUnitName());return;}
    if(selected[pid] && selected[pid]!==id) print("[WTD] mismatched selection",selected[pid],id);
    prepare(h,id);
    selected[pid]=id;
    CustomNetTables.SetTableValue("wtd_selection",String(pid),{id,deadline});
    if(IsInToolsMode()) print("[WTD] loadout",id,h.GetAbilityByIndex(0)?.GetAbilityName(),
      h.GetAbilityByIndex(1)?.GetAbilityName(),h.GetAbilityByIndex(2)?.GetAbilityName(),h.GetAbilityByIndex(5)?.GetAbilityName());
  },undefined);
  ListenToGameEvent("dota_player_gained_level",e=>{
    const h=PlayerResource.GetSelectedHeroEntity(e.player_id);
    if(live(h) && (h as Actor).wtdId) h.SetAbilityPoints(0);
  },undefined);
}

env.Precache=function(this:void,context:CScriptPrecacheContext) {
  for(const name in visuals) PrecacheResource("particle",particle(visuals[name as keyof typeof visuals]),context);
  for(const unit of summons) PrecacheUnitByNameSync("npc_wtd_"+unit,context);
};
env.Activate=function(this:void) {
  LinkLuaModifier("modifier_wtd_runtime","wtd_skills",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_effect","wtd_skills",LuaModifierMotionType.NONE);
  setup();
  print("[world_tree_delusion] Activate",roster.length);
};
