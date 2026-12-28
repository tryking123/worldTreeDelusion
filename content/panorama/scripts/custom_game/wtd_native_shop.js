"use strict";
(function () {
  // 原生商店与东卷 NPC 货单相互独立。切换选中单位时也不恢复购买入口。
  const root = $.GetContextPanel(), config = GameUI.CustomUIConfig();
  const generation = config.wtdShopGeneration = (config.wtdShopGeneration || 0) + 1;
  const current = () => root.IsValid() && generation === config.wtdShopGeneration;
  for (const name of ["INVENTORY_SHOP","INVENTORY_QUICKBUY","INVENTORY_GOLD","SHOP_SUGGESTEDITEMS","SHOP_COMMONITEMS"]) {
    const element = DotaDefaultUIElement_t["DOTA_DEFAULT_UI_" + name];
    if (typeof element === "number") GameUI.SetDefaultUIEnabled(element,false);
  }
  let closing = false;
  function closeShop() {
    if (closing || !current() || !Game.IsShopOpen()) return;
    closing = true;
    try { $.DispatchEvent("DOTAHUDToggleShop"); }
    finally { closing = false; }
  }
  // 商店快捷键与搜索框能绕过右下角按钮。沿用玩家原本的键位，关闭引擎商店。
  $.RegisterForUnhandledEvent("DOTAHUDShopOpened", closeShop);
  GameEvents.Subscribe("dota_tutorial_shop_toggled", closeShop);
  GameEvents.Subscribe("dota_player_update_selected_unit", closeShop);
  function guard() {
    if (!current()) return;
    closeShop();
    $.Schedule(.15,guard);
  }
  guard();
})();
