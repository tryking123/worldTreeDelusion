"use strict";
(function () {
  const root = $.GetContextPanel(), cfg = GameUI.CustomUIConfig();
  const generation = cfg.wtdEastGeneration = (cfg.wtdEastGeneration || 0) + 1;
  const current = () => generation === cfg.wtdEastGeneration && root.IsValid();
  const playing = () => Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS);
  const blocked = () => (cfg.wtdCmdOpen && cfg.wtdCmdOpen()) || (cfg.wtdLabOpen && cfg.wtdLabOpen());
  const available = () => current() && !!state && playing() && !blocked() && !(cfg.wtdMapOpen && cfg.wtdMapOpen());
  const plates = [], choices = [], rows = [], items = {};
  let state, options = [], folded = false, trading = false, review, pending, closing, toast, lastClick;
  cfg.wtdEastOpen = () => current() && !!(state && state.npc && !closing);
  const list = data => Object.keys(data || {}).map(k => data[k]);
  const goods = o => o.id.indexOf("buy_") === 0;
  let helping = false;

  // 仅供查阅。聊天指令由玩家自行输入，展开分类不会触发传送或扣款。
  function initHelp() {
    const panel = $("#EastHelpList");
    panel.RemoveAndDeleteChildren();
    function group(name, lines, expanded) {
      const header = create("Button", panel, "EastGroup");
      label(create("Label", header, "EastGroupName"), name);
      const sign = create("Label", header, "EastGroupSign");
      const entries = lines.map(line => {
        const row = create("Panel", panel, "EastHelpRow");
        label(create("Label", row, "EastKey"), line[0]);
        label(create("Label", row, "EastMeaning"), line[1]);
        return row;
      });
      function show(on) {
        expanded = on;
        label(sign, on ? "−" : "+");
        entries.forEach(row => { row.visible = on; });
      }
      header.SetPanelEvent("onactivate", () => show(!expanded));
      show(expanded);
    }
    group("回城与驿路", [
      ["-hc", "回当前章节入口，仅移动自己。也可输入 hg。"],
      ["-tp", "查看已开放驿路。五关分站需付路费。"],
      ["-hc2", "荆州开放后回主城。也可用 -tp 1，冷却 10 秒。"]
    ], true);
    group("荆州 · 练级与资源", [
      ["-tp 2", "前往练功房"], ["-tp 3", "前往刷钱房"],
      ["-tp 4", "前往木头房"], ["-tp 5", "前往种子房"]
    ], false);
    group("任务与成就", [
      ["zdss", "在西岸图斯卡旁自动送水。再输一次或手动下令可停止。"],
      ["-36", "查计策进度。击碎常山五处岩石堆后，按 A 攻击地面装备可点金。"]
    ], false);
    group("勋章与称号", [
      ["-xz", "花金币强化主栏或随身背包中的首枚纪念勋章。"],
      ["-vip", "显示或隐藏头顶及聊天中的 VIP 标记，保留权益和其他称号。"],
      ["-CH1常山客", "兑换自定义称号后，用 1 至 16 选颜色。称号最多 24 字节。"]
    ], false);
    group("镜头距离", [
      ["JT2600", "只调整自己的镜头。数字可选 500 至 3500。"],
      ["JT0", "恢复默认距离 2300。"]
    ], false);
    group("飞行 · 黯夜寒星究极版 +11", [
      ["-gd 600", "装备在主栏生效后，从平地起飞，高度 300 至 1000。"],
      ["-gd", "落地。推进需单独关闭。"],
      ["-sd 1500", "设置推进速度，最低 1000。"],
      ["-sd", "关闭推进，保留飞行高度。"]
    ], false);
  }

  function create(type, parent, cls) {
    const p = $.CreatePanel(type, parent, "");
    p.AddClass(cls);
    p.hittest = type === "Button";
    return p;
  }
  function label(p, value) {
    p.visible = !!value;
    if (value && p.text !== value) p.text = value;
  }
  function image(p, path) {
    p.visible = !!path;
    if (path && p.wtdPath !== path) {
      p.SetImage("file://{images}/" + path + ".png");
      p.wtdPath = path;
    }
  }
  function notify(message) {
    const box = $("#EastToast");
    label(box, message);
    if (toast) $.CancelScheduled(toast);
    toast = $.Schedule(message.length > 80 ? 10 : 4, () => {
      if (current()) box.visible = false;
      toast = undefined;
    });
  }
  function send(action, npc) {
    GameEvents.SendCustomGameEventToServer("wtd_east_act", {
      action, npc:npc || "", token:state ? Number(state.token) : 0
    });
  }
  function close() {
    if (!state || !state.npc || closing) return;
    review = undefined;
    $("#EastDialog").visible = false;
    const ticket = closing = {token:state.token, submitted:!!pending};
    send("close", state.npc);
    $.Schedule(1, () => {
      if (!current() || closing !== ticket) return;
      closing = undefined;
      send("sync");
    });
  }
  function interact(action, npc) {
    if (!available() || pending || closing) return;
    const now = Date.now();
    if (lastClick && now - lastClick.time < (lastClick.action === "open" && action !== "open" ? 70 : 250)) return;
    lastClick = {action, time:now};
    // 先锁本次选项再发送。附近状态或任务进度的变化不能冒充本次交易的回执。
    const ticket = pending = {token:state.token, opening:action === "open"};
    review = undefined;
    if (!ticket.opening) drawMenu();
    send(action, npc);
    $.Schedule(4, () => {
      if (!current() || pending !== ticket) return;
      pending = undefined;
      send("sync");
      notify(ticket.opening ? "未收到交谈回应，请重新靠近。" : "尚未收到回执，请核对背包和任务进度。");
      if (state.npc) drawMenu();
    });
  }

  function person(parent, floating) {
    const p = create("Button", $(parent), floating ? "EastPlate" : "EastChoice");
    const ref = {
      p, mark:create("Label", p, "EastMark"), name:create("Label", p, "EastWho"),
      job:floating ? null : create("Label", p, "EastJob")
    };
    p.SetPanelEvent("onactivate", () => {
      if (ref.data && !state.npc && (floating || !folded)) interact("open", ref.data.id);
    });
    return ref;
  }
  function nearby(pool, data, floating) {
    data.forEach((npc, i) => {
      const r = pool[i] || (pool[i] = person(floating ? "#EastPlates" : "#EastNearby", floating));
      if (floating && (!r.data || r.data.id !== npc.id)) r.p.visible = false;
      r.data = npc;
      label(r.mark, npc.mark);
      label(r.name, npc.name);
      r.p.SetHasClass("InReach", Number(npc.range) <= 256);
      if (r.job) {
        label(r.job, Number(npc.range) <= 256 ? npc.role : npc.role + "  ›");
        r.p.visible = true;
      }
    });
    for (let i = data.length; i < pool.length; i++) {
      pool[i].data = undefined;
      pool[i].p.visible = false;
    }
  }
  function project() {
    const canvas = $("#EastPlates"), sx = canvas.actualuiscale_x || 1, sy = canvas.actualuiscale_y || 1;
    const width = Game.GetScreenWidth() / sx, height = Game.GetScreenHeight() / sy;
    const placed = [];
    for (const r of plates) {
      if (!r.data) break;
      const id = Number(r.data.entity);
      if (!Entities.IsValidEntity(id) || !Entities.IsAlive(id)) { r.p.visible = false; continue; }
      const pos = Entities.GetAbsOrigin(id);
      if (!pos) { r.p.visible = false; continue; }
      const z = pos[2] + Math.max(110, Entities.GetHealthBarOffset(id));
      const x = Math.round(Game.WorldToScreenX(pos[0],pos[1],z) / sx - 74);
      let y = Math.round(Game.WorldToScreenY(pos[0],pos[1],z) / sy - 38);
      // 密集摊位按行错开，仍可在附近列表中按名字选取。
      while (placed.some(at => Math.abs(x-at.x) < 150 && Math.abs(y-at.y) < 33)) y -= 34;
      r.p.visible = x >= 0 && x + 148 <= width && y > 65 && y < height - 220;
      if (!r.p.visible) continue;
      r.p.SetPositionInPixels(x, y, 0);
      placed.push({x, y});
    }
  }
  function makeRow() {
    const p = create("Button", $("#EastOptions"), "EastOption");
    const tag = create("Label", p, "EastTag"), pic = create("Image", p, "EastIcon");
    const body = create("Panel", p, "EastText");
    const row = {
      p, tag, pic, title:create("Label", body, "EastLabel"), detail:create("Label", body, "EastDetail"),
      reason:create("Label", body, "EastReason"), arrow:create("Label", p, "EastArrow")
    };
    p.SetPanelEvent("onactivate", () => {
      const o = row.data;
      if (!o || !available() || (o.disabled && !goods(o)) || pending || closing || review || !state.npc) return;
      // 补领等奖励会直接移除一行，避免第二下落在刚补位的任务上。
      if (lastClick && lastClick.action !== "open" && Date.now() - lastClick.time < 250) return;
      if (!o.confirm && !goods(o)) { interact(o.id, state.npc); return; }
      const ticket = review = {option:o, token:state.token, ready:false};
      $("#EastDescription").ScrollToTop();
      drawMenu();
      // 列表切到确认页时，连点的第二下不能直接命中确认按钮。
      if (!o.disabled) $.Schedule(0.25, () => {
        if (!current() || review !== ticket || !reviewing()) return;
        if (!available()) { review = undefined; drawMenu(); return; }
        ticket.ready = true;
        $("#EastConfirm").enabled = true;
      });
    });
    return row;
  }
  function reviewing() {
    if (!review || review.token !== state.token) return;
    const old = review.option;
    return options.find(o => o.id === old.id && o.label === old.label && o.tag === old.tag &&
      !!o.disabled === !!old.disabled && (o.disabled || (o.confirm === old.confirm && o.detail === old.detail)));
  }
  function drawMenu() {
    const checked = reviewing(), count = options.filter(goods).length;
    const mixed = count > 0 && count < options.length;
    if (!mixed) trading = count > 0;
    label($("#EastTalkCount"), "交谈  " + (options.length - count));
    label($("#EastTradeCount"), "货单  " + count);
    $("#EastWait").visible = !!pending;
    $("#EastTalk").visible = $("#EastTrade").visible = !checked && mixed;
    $("#EastTalk").SetHasClass("Active", !trading);
    $("#EastTrade").SetHasClass("Active", trading);
    label($("#EastSection"), checked ? (checked.disabled ? "物品详情" : "确认操作") :
      mixed ? "" : trading ? "货单" : options.length ? "交谈" : "当前任务");
    $("#EastOptions").visible = !checked && options.length > 0;
    $("#EastJournal").visible = !options.length;
    label($("#EastCurrent"),state.track);
    label($("#EastSide"),state.personal && "我的委托 · " + state.personal);
    $("#EastReview").visible = !!checked;
    if (checked) {
      const item = items[checked.icon];
      image($("#EastItem"), item && "items/" + item.icon);
      label($("#EastOrder"), checked.label);
      label($("#EastCost"), checked.disabled ? checked.detail + " · " + checked.disabled : checked.confirm || checked.detail);
      label($("#EastEffect"), goods(checked) && checked.tag !== "城防" && item && item.desc);
      $("#EastConfirm").enabled = !checked.disabled && review.ready;
      const verb = {食用:"食用", 兑换:"兑换", 工坊:"加工"}[checked.tag] || "购买";
      label($("#EastSubmit"), checked.disabled ? "暂不可用" : goods(checked) ? "确认" + verb : "确认");
      return;
    }
    review = undefined;
    const visible = options.filter(o => goods(o) === trading);
    visible.forEach((o, i) => {
      const row = rows[i] || (rows[i] = makeRow());
      row.data = o;
      row.p.visible = true;
      row.p.enabled = !pending && (!o.disabled || goods(o));
      row.p.SetHasClass("Locked", !!o.disabled);
      label(row.tag, o.tag);
      row.tag.SetHasClass("Trade", goods(o));
      const item = items[o.icon];
      image(row.pic, item && "items/" + item.icon);
      label(row.title, o.label);
      label(row.detail, o.detail);
      label(row.reason, o.disabled);
      label(row.arrow, o.disabled ? (goods(o) ? "详情" : "") : "›");
    });
    for (let i = visible.length; i < rows.length; i++) {
      rows[i].data = undefined;
      rows[i].p.visible = false;
    }
  }
  function tab(shop) {
    if (!available() || !state.npc || closing || review || trading === shop) return;
    trading = shop;
    $("#EastOptions").ScrollToTop();
    drawMenu();
  }
  // 守城血量在折叠或交谈时仍可见。三行战况固定在可滚动的个人委托上方。
  function track(next) {
    const max = Number(next.cityMax) || 0;
    const hp = Math.max(0, Math.min(max, Number(next.cityHP) || 0));
    const defending = max > 0, critical = defending && hp <= max * 0.35;
    const pct = defending ? hp * 100 / max : 0;
    if (next.npc) helping = false;
    const expanded = !folded && !next.npc && !helping;
    $("#EastDock").visible = defending || !next.npc;
    $("#EastRibbon").SetHasClass("InDialog", !!next.npc);
    $("#EastHelpToggle").visible = !next.npc;
    $("#EastHelpToggle").SetHasClass("Active", helping);
    label($("#EastHelpTitle"), helping ? "关闭 ×" : "指令");
    $("#EastHelp").visible = helping;
    $("#EastTracker").visible = $("#EastNearby").visible = expanded;
    $("#EastToggle").SetHasClass("Defending", defending);
    $("#EastToggle").SetHasClass("Critical", critical);
    $("#EastToggle").enabled = !next.npc;
    label($("#EastFold"), next.npc ? "" : helping ? "返回" : folded ? "展开" : "收起");
    label($("#EastHeading"), defending ? (critical ? "告急 " : "荆州 ") + Math.ceil(pct) + "%" : "东卷 · 任务");
    $("#EastFortBar").visible = defending;
    $("#EastDefense").visible = defending && expanded;
    $("#EastMain").visible = !defending;
    label($("#EastTeam"), defending ? "" : next.track);
    if (defending) {
      $("#EastFortFill").style.width = (Math.round(pct * 10) / 10) + "%";
      const lines = (next.track || "").split("\n");
      label($("#EastFort"), lines[0] || "荆州 " + Math.ceil(hp) + "/" + max);
      label($("#EastWave"), lines[1]);
      label($("#EastNext"), lines[2]);
      $("#EastAlarm").visible = critical;
    }
  }
  function receive(next) {
    if (!current()) return;
    if (state && Number(next.token) < Number(state.token)) return;
    const changed = !state || state.npc !== next.npc;
    state = next;
    $("#EastUI").visible = available();
    if (changed || (pending && (pending.token !== next.token || (pending.opening && next.message)))) pending = undefined;
    if (changed) {
      closing = undefined;
      review = undefined;
      trading = false;
      $("#EastOptions").ScrollToTop();
      $("#EastSpeech").ScrollToTop();
      $("#EastJournal").ScrollToTop();
    } else if (closing && closing.token !== next.token) {
      // 点击提交后立即离开，首次关闭请求可能持有上一张票。沿用新回执只关闭，不重交。
      if (closing.submitted) {
        closing = undefined;
        close();
      } else closing = undefined;
    }
    if (next.message) notify(next.message);
    track(next);
    $("#EastMine").visible = !!next.personal;
    label($("#EastPersonal"), next.personal);
    const near = list(next.near);
    nearby(plates, near, true);
    // 低分辨率下，出生点附近的赵云可能在屏幕外。列表也可发起走近交谈。
    const sorted = near.filter(n => Number(n.range) <= 256).concat(near.filter(n => Number(n.range) > 256));
    if (sorted.length && (!choices[0] || !choices[0].data || choices[0].data.id !== sorted[0].id)) $("#EastNearby").ScrollToTop();
    nearby(choices, sorted, false);
    $("#EastPlates").visible = !next.npc;
    $("#EastDialog").visible = !!next.npc && !closing;
    if (!next.npc || closing) return;
    if (cfg.wtdItems && !items.I001) cfg.wtdItems.forEach(o => { items[o.id] = o; });
    label($("#EastRole"), next.role);
    label($("#EastName"), next.name);
    label($("#EastLine"), next.line);
    label($("#EastWallet"), next.wallet);
    image($("#EastPortrait"), next.portrait && "heroes/" + next.portrait);
    $("#EastSeal").visible = !next.portrait;
    label($("#EastStamp"), next.name.slice(0,1));
    const incoming = list(next.options);
    if (!changed && incoming.length !== options.length) $("#EastOptions").ScrollToTop();
    options = incoming;
    if (review && !reviewing() && !next.message) notify("可用条件已变化，请重新选择。");
    drawMenu();
  }
  function tick() {
    if (!current()) return;
    const show = available();
    if (!show && review) { review = undefined; drawMenu(); }
    $("#EastUI").visible = show;
    const moving = show && !state.npc && plates.length && !!plates[0].data;
    if (moving) project();
    $.Schedule(moving ? 0.03 : 0.12, tick);
  }
  function sync() {
    if (current() && playing() && !state) send("sync");
  }
  for (const id of ["#EastOptions", "#EastPlates", "#EastNearby"]) $(id).RemoveAndDeleteChildren();
  initHelp();
  $("#EastHelpToggle").SetPanelEvent("onactivate", () => {
    if (!available() || state.npc) return;
    helping = !helping;
    track(state);
    if (helping) $("#EastHelpList").ScrollToTop();
  });
  $("#EastToggle").SetPanelEvent("onactivate", () => {
    if (!state || state.npc) return;
    folded = helping ? false : !folded;
    helping = false;
    track(state);
  });
  $("#EastTalk").SetPanelEvent("onactivate", () => tab(false));
  $("#EastTrade").SetPanelEvent("onactivate", () => tab(true));
  $("#EastClose").SetPanelEvent("onactivate", close);
  $("#EastBack").SetPanelEvent("onactivate", () => { review = undefined; drawMenu(); });
  $("#EastDialog").SetPanelEvent("oncancel", () => {
    if (review) { review = undefined; drawMenu(); } else close();
  });
  $("#EastConfirm").SetPanelEvent("onactivate", () => {
    const o = reviewing();
    if (o && !o.disabled && review.ready) interact(o.id, state.npc);
  });
  // 剧情与交易菜单独立，重连和面板重载都从本局正在播放的句子继续。
  function story(data) {
    if (!current()) return;
    $("#EastStory").visible = !!(data && data.text);
    if (!data || !data.text) return;
    label($("#EastStoryName"), data.speaker);
    label($("#EastStoryIndex"), data.index + " / " + data.total);
    label($("#EastStoryText"), data.text);
  }
  CustomNetTables.SubscribeNetTableListener("wtd_story", (_, key, data) => {
    if (key === "current") story(data);
  });
  story(CustomNetTables.GetTableValue("wtd_story", "current"));
  GameEvents.Subscribe("wtd_east_state", receive);
  GameEvents.Subscribe("game_rules_state_change", sync);
  sync();
  tick();
})();
