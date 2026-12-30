import {assignCustomHero,playerOf} from "./playerHero";
import {publishTitle} from "./playerTitle";
import {installGallery} from "./gallery";
import {localSkins,appearanceModel} from "./skin";
import {precacheModelFx,syncModelFx} from "./modelFx";
import {precacheSpellFx} from "./spellFx";
import {Actor,live,summons} from "./combat";
import {byUnit,prepare} from "./book";
import {roster} from "./roster";
import {trialEnabled, beginTrial, practice} from "./trials";
import {beginItemTrial,itemTrialEnabled} from "./items/trial";
import {beginSweep,sweepEnabled} from "./items/sweep";
import {installPanel} from "./command_panel";
import {growthTrialEnabled,beginGrowthTrial} from "./growthTrial";
import {installDifficulty} from "./difficulty";
import {arenaOrder,installArena} from "./east/arena";
import {alchemyOrder} from "./east/alchemy";
import {setupLevels} from "./experience";
import {attachArmor,setupAttributes} from "./armor";
import {installLab} from "./items/lab";
import {installBonuses} from "./items/passives";
import {installStorage} from "./items/storage";
import {activateVip,openingItems,startingItems} from "./items/starting";
import {exchange,inventory,labels,notify} from "./items/state";
import {eastOrder,installEast} from "./east/interaction";
import {canPickEastLoot,installEastLoot} from "./east/loot";
import {precacheEast} from "./east/locations";
import {installSelectionPause} from "./selectionPause";
import {installCamera} from "./camera";
import {installAudio,orderSound,precacheAudio,readySound} from "./audio";

declare global {
  interface CustomNetTableDeclarations {
    wtd_selection: Record<string,{id:string;deadline:number;enabled?:number;host?:number}>;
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
  setupAttributes(mode);
  const items=itemTrialEnabled();
  const sweep=sweepEnabled();
  const growth=growthTrialEnabled();
  const trial=growth || trialEnabled() || items || sweep;
  const inspect=IsInToolsMode() && !IsDedicatedServer() && !!GlobalSys.CommandLineCheck("-wtd_ui_trial");
  const east=GetMapName()==="wtd_east" && !trial && !gallery && !inspect;
  if(!gallery) installAudio();
  // 两卷允许查看未探索区域的地形，敌方单位仍受昼夜视野和侦察效果限制。
  if(GetMapName()==="wtd_east" || GetMapName()==="wtd_west") mode.SetUnseenFogOfWarEnabled(false);
  let started=false;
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
  // 原生商店货单在 scripts/shops.txt 留空，快捷购买和信使订单仍由服务端拦截。
  // NPC 交易走 wtd_east_act，正常拾取、换格、存取和脚本发放不经过购买指令。
  GameRules.SetUseUniversalShopMode(false);
  mode.SetStashPurchasingDisabled(true);
  mode.SetRecommendedItemsDisabled(true);
  mode.SetStickyItemDisabled(true);
  mode.SetExecuteOrderFilter(function(e) {
    const order=e.order_type;
    if(east && (!arenaOrder(e) || order===UnitOrder.TRAIN_ABILITY || (order===UnitOrder.PICKUP_ITEM && !canPickEastLoot(e)))) return false;
    if(order===UnitOrder.PURCHASE_ITEM || order===UnitOrder.SELL_ITEM ||
        order===UnitOrder.SET_ITEM_MARK_FOR_SELL || order===UnitOrder.PREGAME_ADJUST_ITEM_ASSIGNMENT) return false;
    // 点金会接管攻击指令，也要先取消自动前往 NPC 和送水。
    eastOrder(e.issuer_player_id_const);
    if(east && !alchemyOrder(e)) return false;
    if(!gallery) orderSound(e);
    return true;
  },mode);
  setupLevels(mode);
  installLab();
  installPanel();
  installSelectionPause(()=>deadline);
  if(!trial && !gallery && !inspect) installCamera();
  installBonuses();
  installStorage();
  if(east) {
    installDifficulty();installArena();
    installEastLoot();
    installEast();
    CustomNetTables.SetTableValue("wtd_selection","lessons",{id:"east",deadline:0,enabled:1});
  }
  CustomGameEventManager.RegisterListener("wtd_pick",(source,e)=>{
    const player=PlayerResource.GetPlayer(e.PlayerID);
    if(player && player.entindex()===source && typeof e.id==="string") submit(e.PlayerID,e.id);
    else if(IsInToolsMode()) print("[WTD] rejected picker source",source,player?.entindex());
  });
  ListenToGameEvent("game_rules_state_change",()=>{
    if(GameRules.State_Get()===GameState.GAME_IN_PROGRESS && !started && !trial && !gallery && !inspect) {
      started=true;
      // 等待选将后的主英雄交接完成。只在开局执行，复活、转职或重连均不检查缺件。
      for(let i=0;i<DOTA_MAX_TEAM_PLAYERS;i++) {
        const pid=i as PlayerID,id=selected[pid];
        if(!id || !PlayerResource.IsValidPlayerID(pid) || PlayerResource.GetTeam(pid)!==DotaTeam.GOODGUYS) continue;
        let attempts=0;
        mode.SetContextThink("wtd_opening_"+pid,()=>{
          const h=PlayerResource.GetSelectedHeroEntity(pid) as Actor|undefined;
          if(!h || !IsValidEntity(h) || !h.IsRealHero() || h.IsIllusion() || playerOf(h)!==pid || h.wtdId!==id) {
            if(++attempts<20) return .15;
            print("[WTD] missing opening hero",pid,id);
            return undefined;
          }
          const bag=inventory(h);
          if(bag.counters.startingGear===1) return undefined;
          const items=bag.counters.pack===1?["I0IL",...(startingItems[id] ?? [])]:openingItems(id);
          if(exchange(h,[],items,undefined,0,true)) {
            activateVip(bag);
            publishTitle(h);
            bag.counters.startingGear=1;
            notify(h,"本局 VIP 已开启 · "+items.map(key=>labels[key]).join("、")+
              "。行囊中使用勋章领爆竹和木材，VIP 礼包可按等级领取");
          } else notify(h,"开局物品发放失败，请检查背包空间",false);
          return undefined;
        },.15);
      }
    }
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
      if(GameRules.IsGamePaused() || GameRules.GetGameTime()<deadline) return .25;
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
    prepare(h,id,east);
    if(!gallery) readySound(h);
    if(!h.HasModifier("modifier_wtd_inventory")) h.AddNewModifier(h,undefined,"modifier_wtd_inventory",{});
    selected[pid]=id;
    CustomNetTables.SetTableValue("wtd_selection",String(pid),{id,deadline});
    if(IsInToolsMode()) print("[WTD] loadout",id,h.GetAbilityByIndex(0)?.GetAbilityName(),
      h.GetAbilityByIndex(1)?.GetAbilityName(),h.GetAbilityByIndex(2)?.GetAbilityName(),h.GetAbilityByIndex(5)?.GetAbilityName());
  }
  ListenToGameEvent("npc_spawned",e=>{
    const h=EntIndexToHScript(e.entindex) as Actor | undefined;
    if(!h || !IsValidEntity(h)) return;
    attachArmor(h);
    if(h.GetModelName().startsWith("models/wtd_war3/")) syncModelFx(h);
    if(!h.IsRealHero() || h.IsIllusion()) return;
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
    if(!live(h) || !(h as Actor).wtdId) return;
    h.SetAbilityPoints(0);
    // J41020，百级时累计阵亡不足十次，转生后保留且不重复领取。
    if(h.GetLevel()>=100 && PlayerResource.GetDeaths(e.player_id)<10) inventory(h).counters.centuryXp=1;
  },undefined);
}

env.Precache=function(this:void,context:CScriptPrecacheContext) {
  precacheAudio(context);
  precacheModelFx(context);
  precacheEast(context);
  precacheSpellFx(context);
  PrecacheUnitByNameSync("npc_wtd_bear",context);
  PrecacheResource("model","models/props_gameplay/sheep01.vmdl",context);
  for(const skin of localSkins()) PrecacheResource("model",skin.Model,context);
  PrecacheUnitByNameSync("npc_dota_hero_chaos_knight",context);
  for(const unit of summons) PrecacheUnitByNameSync("npc_wtd_"+unit,context);
};
env.Activate=function(this:void) {
  LinkLuaModifier("modifier_wtd_model_fx","wtd_model_fx",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_weaken","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_transport","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_inventory","wtd_items",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_recast","wtd_skills",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_runtime","wtd_skills",LuaModifierMotionType.NONE);
  LinkLuaModifier("modifier_wtd_effect","wtd_skills",LuaModifierMotionType.NONE);
  setup();
  print("[world_tree_delusion] Activate",roster.length);
};
