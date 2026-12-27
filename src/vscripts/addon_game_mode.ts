import {assignCustomHero,playerOf} from "./playerHero";
import {installGallery} from "./gallery";
import {localSkins,appearanceModel} from "./skin";
import {skillParticles} from "./skillVisuals";
import {Actor,live,particle,summons,visuals} from "./combat";
import {byUnit,prepare} from "./book";
import {roster} from "./roster";
import {trialEnabled, beginTrial, practice} from "./trials";
import {beginItemTrial,itemTrialEnabled} from "./items/trial";
import {beginSweep,sweepEnabled} from "./items/sweep";
import {installPanel} from "./command_panel";
import {growthTrialEnabled,beginGrowthTrial} from "./growthTrial";
import {setupLevels} from "./ascension";
import {installLab} from "./items/lab";
import {installBonuses} from "./items/passives";

declare global {
  interface CustomNetTableDeclarations {
    wtd_selection: Record<string,{id:string;deadline:number;enabled?:number}>;
  }
  interface CustomGameEventDeclarations {
    wtd_pick: {id:string};
  }
}

const env=getfenv();
const selected:Partial<Record<PlayerID,string>>={};
let deadline=0;
const selectedSkin:Partial<Record<PlayerID,boolean>>={};
const gallery=IsInToolsMode() && !IsDedicatedServer() && !!GlobalSys.CommandLineCheck("-wtd_gallery");
const modeSeconds=gallery?600:90;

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
  const items=itemTrialEnabled();
  const sweep=sweepEnabled();
  const growth=growthTrialEnabled();
  const trial=growth || trialEnabled() || items || sweep;
  const inspect=IsInToolsMode() && !IsDedicatedServer() && !!GlobalSys.CommandLineCheck("-wtd_ui_trial");
  if(gallery) {
    installGallery();
    CustomNetTables.SetTableValue("wtd_selection","gallery",{id:"gallery",deadline:0,enabled:1});
  }
  if(trial || inspect || gallery) GameRules.SetCustomGameSetupAutoLaunchDelay(1);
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
  setupLevels(mode);
  installLab();
  installPanel();
  installBonuses();
  CustomGameEventManager.RegisterListener("wtd_pick",(source,e)=>{
    const player=PlayerResource.GetPlayer(e.PlayerID);
    if(player && player.entindex()===source && typeof e.id==="string") submit(e.PlayerID,e.id);
    else if(IsInToolsMode()) print("[WTD] rejected picker source",source,player?.entindex());
  });
  ListenToGameEvent("game_rules_state_change",()=>{
    if(trial && GameRules.State_Get()===GameState.GAME_IN_PROGRESS) {
      if(growth) beginGrowthTrial();else if(sweep) beginSweep();else if(items) beginItemTrial();else beginTrial();
    }
    if(GameRules.State_Get()!==GameState.HERO_SELECTION) return;
    if(trial) mode.SetContextThink("wtd_test_pick",()=>{
      const fighter=appearanceModel("H006")!==undefined?"H006":"H000";
      submit(0 as PlayerID,sweep?"E00X":items?"H00C":fighter);
      return undefined;
    },2);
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
  function equip(h:Actor,id:string,pid:PlayerID) {
    prepare(h,id);
    if(!h.HasModifier("modifier_wtd_inventory")) h.AddNewModifier(h,undefined,"modifier_wtd_inventory",{});
    selected[pid]=id;
    CustomNetTables.SetTableValue("wtd_selection",String(pid),{id,deadline});
    if(IsInToolsMode()) print("[WTD] loadout",id,h.GetAbilityByIndex(0)?.GetAbilityName(),
      h.GetAbilityByIndex(1)?.GetAbilityName(),h.GetAbilityByIndex(2)?.GetAbilityName(),h.GetAbilityByIndex(5)?.GetAbilityName());
  }
  ListenToGameEvent("npc_spawned",e=>{
    const h=EntIndexToHScript(e.entindex) as Actor | undefined;
    if(!h || !h.IsRealHero() || h.IsIllusion()) return;
    const pid=playerOf(h);
    if(pid<0) return;
    const id=byUnit[h.GetUnitName()] ?? byUnit[PlayerResource.GetSelectedHeroName(pid)];
    if(!id) {print("[WTD] unknown hero",h.GetUnitName());return;}
    if(selected[pid] && selected[pid]!==id) print("[WTD] mismatched selection",selected[pid],id);
    if(!selectedSkin[pid] && appearanceModel(id) && GameRules.State_Get()<GameState.GAME_IN_PROGRESS) {
      selectedSkin[pid]=true;
      mode.SetContextThink("wtd_custom_creation_"+pid,()=>{
        if(live(h)) equip(assignCustomHero(h,pid) as Actor,id,pid);
        return undefined;
      },.1);
      return;
    }
    equip(h,id,pid);
  },undefined);
  ListenToGameEvent("player_reconnected",e=>{
    const pid=e.PlayerID;
    let retries=0;
    mode.SetContextThink("wtd_reconnect_"+pid,()=>{
      const p=PlayerResource.GetPlayer(pid),h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
      if(!p || !h || !IsValidEntity(h) || playerOf(h)!==pid || !h.wtdId) return ++retries<15?.25:undefined;
      h.SetOwner(p);h.SetControllableByPlayer(pid,true);
      if(p.GetAssignedHero()!==h) p.SetAssignedHeroEntity(h);
      CustomNetTables.SetTableValue("wtd_selection",String(pid),{id:h.wtdId,deadline});
      return undefined;
    },.2);
  },undefined);
  ListenToGameEvent("dota_player_gained_level",e=>{
    const h=PlayerResource.GetSelectedHeroEntity(e.player_id);
    if(live(h) && (h as Actor).wtdId) h.SetAbilityPoints(0);
  },undefined);
}

env.Precache=function(this:void,context:CScriptPrecacheContext) {
  for(const name in visuals) PrecacheResource("particle",particle(visuals[name as keyof typeof visuals]),context);
  for(const skin of localSkins()) PrecacheResource("model",skin.Model,context);
  for(const path of skillParticles) PrecacheResource("particle",path,context);
  PrecacheUnitByNameSync("npc_dota_hero_chaos_knight",context);
  for(const unit of summons) PrecacheUnitByNameSync("npc_wtd_"+unit,context);
};
env.Activate=function(this:void) {
  LinkLuaModifier("modifier_wtd_weaken","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_transport","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_inventory","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_recast","wtd_skills",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_runtime","wtd_skills",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_effect","wtd_skills",LuaModifierMotionType.NONE);
  setup();
  print("[world_tree_delusion] Activate",roster.length);
};
