"use strict";
(function () {
  const root = $.GetContextPanel(), cfg = GameUI.CustomUIConfig();
  const generation = cfg.wtdAtlasGeneration = (cfg.wtdAtlasGeneration || 0) + 1;
  const current = () => generation === cfg.wtdAtlasGeneration && root.IsValid();
  const sheet = $("#AtlasSheet"), map = $("#AtlasMap"), restore = $("#AtlasRestore");
  const nativeMap = DotaDefaultUIElement_t.DOTA_DEFAULT_UI_ACTION_MINIMAP;
  const kinds = {story:"剧情", shop:"商人", board:"悬赏", travel:"通行", place:"地标"};
  const chapters = {
    east:[["常山",8548,-6581],["虎牢关",6516,7548],["五关",-4129,-7710],
      ["江东",-1484,-1129],["荆州",-4903,5742]],
    west:[["龙之幻境",1677,-5032],["帝都",1548,1065],["八卦迷阵",-3032,3355]]
  };
  const west = [
    ["龙印结界",3072,-9088],["飞狼侧谷",672,-9344],["龙巢",617,-3958],
    ["帝都入口",3408,-2832],["帝都主城",2048,5568],["英雄台",2064,7776],
    ["八阵入口",32,6528],["水阵",-2928,4480],["阵心终战",-1152,-8352]
  ].map(p => ({name:p[0], x:p[1], y:p[2], kind:"place"}));
  let volume, pins = [], expanded = false, active = false, pendingLayout = false, pinKey = "";
  cfg.wtdMapOpen = () => current() && expanded;

  // J5745、5857–5889。距离是客户端个人设置，和小地图缩放、单位视野相互独立。
  const normal = 2300, near = 500, far = 3500;
  let distance = cfg.wtdCameraDistance || normal, cameraReady = false, cameraEnabled = false, cameraNote;
  function camera(value, flight, quiet) {
    if (!current() || !volume || !Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS)) return;
    if (!cameraEnabled || !isFinite(value)) return;
    const next = Math.max(near, Math.min(far, Math.round(value)));
    GameUI.SetCameraDistance(next);
    distance = next;
    if (!flight) cfg.wtdCameraDistance = next;
    $("#AtlasDistance").text = String(next);
    $("#AtlasNear").enabled = next > near;
    $("#AtlasFar").enabled = next < far;
    if (!quiet) {
      const note = $("#AtlasCameraNote");
      note.text = "镜头距离  " + next + (flight ? "  ·  飞行" : "  ·  JT0 复位");
      note.visible = true;
      if (cameraNote) $.CancelScheduled(cameraNote);
      cameraNote = $.Schedule(2, () => { if (current()) note.visible = false; cameraNote = undefined; });
    }
    if (Game.IsInToolsMode()) $.Schedule(.4, () => {
      if (!current() || distance !== next) return;
      const from = GameUI.GetCameraPosition(), to = GameUI.GetCameraLookAtPosition();
      if (!from || !to) return;
      const x = from[0] - to[0], y = from[1] - to[1], z = from[2] - to[2];
      $.Msg("[WTD-CAMERA] player=", Game.GetLocalPlayerID(), " requested=", next, " measured=", Math.round(Math.sqrt(x*x + y*y + z*z)));
    });
  }

  // 两卷总览中心均在原点，西卷两侧的留白也要计入。坐标只供标记层显示，
  // 缩放后的移动、镜头拖动、单位视野和战争迷雾由 DOTAMinimap 自身处理。
  function position(p, x, y, dx, dy) {
    // 两卷的 overview 均居中铺在 80 × 80 地块的方图上，西卷两侧留空。
    const span = 80 * 256;
    p.SetPositionInPixels(Math.round((span / 2 + Number(x)) * 648 / span - dx),
      Math.round((span / 2 - Number(y)) * 648 / span - dy), 0);
  }
  function text(parent, cls, value) {
    const label = $.CreatePanel("Label", parent, "");
    label.hittest = false;
    label.AddClass(cls);
    label.text = value;
    return label;
  }
  function focus(pos) {
    toggle(false);
    GameUI.SetCameraTargetPosition(pos, 0.22);
  }
  function places() {
    const entries = volume === "west" ? west : pins;
    const key = JSON.stringify(entries);
    if (key === pinKey) return;
    pinKey = key;
    $("#AtlasPins").RemoveAndDeleteChildren();
    $("#AtlasPlaces").RemoveAndDeleteChildren();
    entries.forEach((entry, i) => {
      const n = String(i+1), pin = text($("#AtlasPins"), "AtlasNumber", n);
      pin.AddClass(entry.kind);
      position(pin, entry.x, entry.y, 10, 10);
      const button = $.CreatePanel("Button", $("#AtlasPlaces"), "");
      button.AddClass("AtlasPlace");
      text(button, "AtlasNumber", n).AddClass(entry.kind);
      text(button, "AtlasName", entry.name);
      text(button, "AtlasKind", kinds[entry.kind] || "");
      button.SetPanelEvent("onmouseover", () => pin.AddClass("Focus"));
      button.SetPanelEvent("onmouseout", () => pin.RemoveClass("Focus"));
      button.SetPanelEvent("onactivate", () => focus([Number(entry.x), Number(entry.y), 0]));
    });
  }
  function toggle(show) {
    expanded = show;
    sheet.SetHasClass("Expanded", show);
    $("#AtlasScale").text = show ? "收起  ×" : "展开";
    if (show) {
      places();
      if (volume === "east" && !pins.length)
        GameEvents.SendCustomGameEventToServer("wtd_east_act", {action:"sync", npc:"", token:0});
    }
  }
  function stock(on) {
    active = false;
    pendingLayout = false;
    GameUI.SetDefaultUIEnabled(nativeMap, true);
    sheet.visible = false;
    restore.visible = on;
    toggle(false);
  }
  function start() {
    if (!current() || active || pendingLayout) return;
    if (!Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS)) return;
    const info = Game.GetMapInfo();
    const match = (info.map_name + " " + info.map_display_name).match(/\bwtd_(east|west)\b/i);
    if (!match) return;
    volume = match[1].toLowerCase();
    if (!cameraReady) {
      cameraReady = true;
      cameraEnabled = typeof GameUI.SetCameraDistance === "function" && !Players.IsSpectator(Game.GetLocalPlayerID()) &&
        !CustomNetTables.GetTableValue("wtd_selection", "gallery");
      $("#AtlasCamera").visible = cameraEnabled;
      if (cameraEnabled) camera(distance, false, true);
    }
    $("#AtlasTitle").text = volume === "east" ? "东卷 · 舆图" : "西卷 · 舆图";
    $("#AtlasHeading").text = volume === "east" ? "人物与驿站" : "沿途地标";
    $("#AtlasRegions").RemoveAndDeleteChildren();
    for (const [name, x, y] of chapters[volume]) {
      const region = text($("#AtlasRegions"), "AtlasRegion", name);
      position(region, x, y, name.length * 9 + 7, 12);
    }
    toggle(false);
    restore.visible = false;
    sheet.visible = true;
    pendingLayout = true;
    // 新地图完成布局后再隐藏默认控件。引擎未创建地图时保留默认视图。
    $.Schedule(0.3, () => {
      if (!current() || !pendingLayout) return;
      if (!map || !map.IsValid() || !(map.actuallayoutwidth > 0 && map.actuallayoutheight > 0)) {
        stock(true);
        return;
      }
      GameUI.SetDefaultUIEnabled(nativeMap, false);
      active = true;
      pendingLayout = false;
    });
  }
  function update() {
    if (!current()) return;
    if (!Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS)) {
      if (active || pendingLayout || restore.visible) stock(false);
      $("#AtlasCameraNote").visible = false;
    } else if (!restore.visible) start();
  }
  function collision() {
    if (!current()) return;
    if (expanded && ((cfg.wtdCmdOpen && cfg.wtdCmdOpen()) || (cfg.wtdLabOpen && cfg.wtdLabOpen())))
      toggle(false);
    $.Schedule(0.2, collision);
  }
  $("#AtlasStock").SetPanelEvent("onactivate", () => stock(true));
  $("#AtlasNear").SetPanelEvent("onactivate", () => camera(distance - 100, false));
  $("#AtlasFar").SetPanelEvent("onactivate", () => camera(distance + 100, false));
  $("#AtlasDefault").SetPanelEvent("onactivate", () => camera(normal, false));
  restore.SetPanelEvent("onactivate", start);
  $("#AtlasExpand").SetPanelEvent("onactivate", () => toggle(!expanded));
  sheet.SetPanelEvent("oncancel", () => toggle(false));
  $("#AtlasSelf").SetPanelEvent("onactivate", () => {
    const hero = Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID());
    if (hero >= 0 && Entities.IsValidEntity(hero)) focus(Entities.GetAbsOrigin(hero));
  });
  GameEvents.Subscribe("wtd_east_state", state => {
    if (!current() || !state.pins) return;
    pins = Object.keys(state.pins).map(k => state.pins[k]);
    if (expanded && volume === "east") places();
  });
  GameEvents.Subscribe("game_rules_state_change", update);
  GameEvents.Subscribe("wtd_camera", e => {
    if (!current() || !cameraEnabled) return;
    const value = Number(e.distance);
    // 手动设置始终优先。装置只临时拉远画面，落地恢复用户上次指定的镜头。
    if (Number(e.flight) === 1 && value === 0) camera(cfg.wtdCameraDistance || normal, false, true);
    else camera(value === 0 ? normal : value, Number(e.flight) === 1);
  });
  update();
  collision();
})();
