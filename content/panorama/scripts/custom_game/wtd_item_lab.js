"use strict";
(function () {
  const root = $.GetContextPanel();
  const config = GameUI.CustomUIConfig();
  const catalog = config.wtdItems;
  // 服务端会对最近的请求去重，热重载沿用计数，重连时从新的区间开始。
  if (!config.wtdItemSeq) config.wtdItemSeq = Math.floor(Math.random() * 10000000);
  const search = $("#LabSearch");
  config.wtdLabTyping = () => root.IsValid() && search.BHasKeyFocus();
  const cards = [], groups = [], amounts = [];
  const pageSize = 21;
  let category = "", matches = [], page = 0, selected, count = 1;
  let open = false, ready = false, pending = 0;
  config.wtdLabOpen = () => root.IsValid() && open;
  let clearArmed = false, clearTimer, toastTimer;

  function allowed() {
    const state = CustomNetTables.GetTableValue("wtd_selection", "items");
    return !!state && (state.enabled === 1 || state.enabled === "1") &&
      Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS);
  }

  function create(type, parent, cls, text) {
    const el = $.CreatePanel(type, parent, "");
    el.AddClass(cls);
    if (type !== "Button") el.hittest = false;
    if (text !== undefined) el.text = text;
    return el;
  }

  function icon(panel, item) {
    panel.SetImage("file://{images}/items/" + item.icon + ".png");
  }

  function feedback(text, error, notify) {
    const status = $("#LabStatus");
    status.text = text;
    status.SetHasClass("LabError", error);
    if (open || !notify) return;
    const toast = $("#LabToast");
    toast.text = text;
    toast.SetHasClass("LabError", error);
    toast.visible = true;
    if (toastTimer) $.CancelScheduled(toastTimer);
    toastTimer = $.Schedule(4, () => {
      toastTimer = undefined;
      if (root.IsValid()) toast.visible = false;
    });
  }

  config.wtdItemError = message => { if (root.IsValid()) feedback(message, true, true); };

  function armClear(armed) {
    clearArmed = armed;
    $("#LabClear").SetHasClass("LabArmed", armed);
    $("#LabClearText").text = armed ? "再次点击确认回收" : "回收我的测试物品";
    if (clearTimer) $.CancelScheduled(clearTimer);
    clearTimer = undefined;
    if (armed) {
      clearTimer = $.Schedule(4, () => {
        clearTimer = undefined;
        if (root.IsValid()) armClear(false);
      });
    }
  }

  function refreshActions() {
    $("#LabGiveText").text = selected ? "发给自己    × " + count : "请选择物品";
    $("#LabGive").enabled = !!selected && !pending;
    amounts.forEach((el, i) => {
      el.SetHasClass("LabChosen", count === i + 1);
      el.enabled = !!selected && !pending;
    });
    ["Challenge","Rebirth","Career","Maxjob"].forEach(k => { $("#Lab"+k).enabled = !pending; });
    $("#LabDummy").enabled = $("#LabFit").enabled = $("#LabSupplies").enabled = $("#LabClear").enabled = !pending;
  }

  function choose(item) {
    if (clearArmed) armClear(false);
    if (item !== selected) count = 1;
    selected = item;
    cards.forEach(c => c.el.SetHasClass("LabChosen", !!item && c.item === item));
    $("#LabItem").visible = !!item;
    if (item) {
      icon($("#LabIcon"), item);
      $("#LabName").text = item.name;
      $("#LabCode").text = item.id + "    ·    " + item.category;
      $("#LabAttributes").text = [item.quality, item.kind, item.charges > 0 ? "每份 " + item.charges + " 次" : ""]
        .filter(Boolean).join("   ·   ");
      $("#LabDescription").text = item.desc || "暂无物品说明。";
      $("#LabScroll").ScrollToTop();
    }
    refreshActions();
  }

  function showPage(n) {
    const pages = Math.ceil(matches.length / pageSize);
    page = pages ? (n + pages) % pages : 0;
    cards.forEach((card, i) => {
      const item = matches[page * pageSize + i];
      card.item = item;
      card.el.visible = !!item;
      if (!item) return;
      icon(card.image, item);
      card.name.text = item.name;
      card.meta.text = [item.id, item.category, item.quality].filter(Boolean).join(" · ");
    });
    $("#LabEmpty").visible = !pages;
    $("#LabTotal").text = (category || "全部物品") + "    " + matches.length + " 件";
    $("#LabPage").text = (pages ? page + 1 : 0) + " / " + pages;
    $("#LabPrev").enabled = $("#LabNext").enabled = pages > 1;
    choose(matches[page * pageSize]);
  }

  function filter() {
    $("#LabSearchHint").visible = search.text.length === 0;
    const query = search.text.trim().toLowerCase();
    matches = catalog.filter(item => (!category || category === item.category ||
      (category === "非装备" && !["被动装备","主动装备","点击启用"].includes(item.kind)) ||
      (category === "成长试炼" && ["I08A","I08B","I08C","I0BK","I09L"].includes(item.id))) &&
      (!query || item.name.toLowerCase().includes(query) || item.id.toLowerCase().includes(query) ||
        item.key.toLowerCase().includes(query)));
    groups.forEach(g => g.el.SetHasClass("LabChosen", g.name === category));
    showPage(0);
  }

  // 只在首次打开时创建这一页的控件，搜索和翻页都复用原面板。
  function build() {
    const categories = ["","非装备","成长试炼"];
    catalog.forEach(item => {
      if (categories.indexOf(item.category) === -1) categories.push(item.category);
    });
    categories.forEach(name => {
      const el = create("Button", $("#LabGroups"), "LabGroup");
      create("Label", el, "LabGroupName", name || "全部");
      el.SetPanelEvent("onactivate", () => { category = name; filter(); });
      groups.push({el, name});
    });
    for (let n = 0; n < pageSize; n++) {
      const el = create("Button", $("#LabCards"), "LabCard");
      const image = create("Image", el, "LabThumb");
      const body = create("Panel", el, "LabCardBody");
      const name = create("Label", body, "LabCardName");
      const meta = create("Label", body, "LabCardMeta");
      const card = {el, image, name, meta};
      el.SetPanelEvent("onactivate", () => { if (card.item) choose(card.item); });
      cards.push(card);
    }
    for (let n = 1; n <= 6; n++) {
      const el = create("Button", $("#LabAmounts"), "LabAmount");
      create("Label", el, "LabNumber", String(n));
      el.SetPanelEvent("onactivate", () => { count = n; refreshActions(); });
      amounts.push(el);
    }
    search.SetMaxChars(64);
    search.SetPanelEvent("ontextentrychange", filter);
    search.SetPanelEvent("ontextentrysubmit", () => $.DispatchEvent("DropInputFocus"));
    search.SetPanelEvent("oncancel", () => toggle(false));
    $("#LabReset").SetPanelEvent("onactivate", () => {
      category = "";
      search.text = "";
      $("#LabGroups").ScrollToTop();
      filter();
    });
    $("#LabPrev").SetPanelEvent("onactivate", () => showPage(page - 1));
    $("#LabNext").SetPanelEvent("onactivate", () => showPage(page + 1));
    filter();
    ready = true;
  }

  function toggle(show) {
    open = show && allowed();
    if (open && !ready) build();
    if (!open && search.BHasKeyFocus()) $.DispatchEvent("DropInputFocus");
    armClear(false);
    $("#LabOpen").visible = !open;
    $("#LabWindow").visible = open;
    $("#LabToast").visible = false;
  }

  function request(action) {
    if (!open || pending || !allowed()) return;
    const give = action === "give";
    if (give && !selected) return;
    if (action === "clear" && !clearArmed) {
      armClear(true);
      return;
    }
    armClear(false);
    const seq = ++config.wtdItemSeq;
    pending = seq;
    refreshActions();
    feedback("正在等待服务器回应…", false, false);
    // 发送目录中保留大小写的原 ID。英雄归属、背包与测试资格由服务器核实。
    GameEvents.SendCustomGameEventToServer("wtd_item_request", {
      action, id: give ? selected.id : "", count: give ? count : 1, seq
    });
    $.Schedule(6, () => {
      if (!root.IsValid() || pending !== seq) return;
      pending = 0;
      refreshActions();
      feedback("服务器尚未回应，请先检查背包再重试。", true, true);
    });
  }

  function sync() {
    if (!root.IsValid()) return;
    const enabled = allowed();
    if (!enabled) {
      if (pending) {
        pending = 0;
        refreshActions();
        feedback("测试状态已变化，请先检查背包再重试。", true, false);
      }
      if (open) toggle(false);
    }
    $("#LabUI").visible = enabled;
  }

  $("#LabOpen").SetPanelEvent("onactivate", () => toggle(true));
  $("#LabClose").SetPanelEvent("onactivate", () => toggle(false));
  $("#LabWindow").SetPanelEvent("oncancel", () => toggle(false));
  ["Give","Dummy","Fit","Supplies","Clear","Challenge","Rebirth","Career","Maxjob"].forEach(key => {
    $("#Lab" + key).SetPanelEvent("onactivate", () => request(key.toLowerCase()));
  });
  GameEvents.Subscribe("wtd_item_result", data => {
    if (!root.IsValid()) return;
    const seq = Number(data.seq);
    if (seq !== 0) {
      if (!allowed() || seq !== pending) return;
      pending = 0;
      refreshActions();
    }
    feedback(data.message, Number(data.ok) !== 1, true);
  });
  GameEvents.Subscribe("game_rules_state_change", () => {
    sync();
    $.Schedule(0.1, sync);
  });
  CustomNetTables.SubscribeNetTableListener("wtd_selection", (_, key) => {
    if (key === "items") sync();
  });
  feedback("本转材料会补足等级与费用。转职材料可重复领取，六转与专属直接生效。", false, false);
  sync();
})();
