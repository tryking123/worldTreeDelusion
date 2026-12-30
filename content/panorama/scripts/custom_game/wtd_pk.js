"use strict";
(function () {
  const root = $.GetContextPanel(), cfg = GameUI.CustomUIConfig();
  const generation = cfg.wtdPkGeneration = (cfg.wtdPkGeneration || 0) + 1;
  const current = () => generation === cfg.wtdPkGeneration && root.IsValid();
  const card = $("#PkCard");
  const buttons = {
    accept: $("#PkAccept"), decline: $("#PkDecline"), cancel: $("#PkCancel"),
    red: $("#PkRed"), blue: $("#PkBlue"), skip: $("#PkSkip"),
    ask: $("#PkAsk"), forfeit: $("#PkForfeit"), resume: $("#PkContinue")
  };
  const actions = {
    invite: ["accept", "decline"], waiting: ["cancel"], join: ["red", "blue", "skip"],
    ready: [], notice: [], fight: ["ask"], result: []
  };
  const shortTitle = {invite:"比武邀请", waiting:"等待应战", join:"比武选队", ready:"比武准备",
    notice:"比武预告", fight:"比武中", result:"比武结果"};
  let phase = "hide", token = 0, title = "", detail = "", expanded = false;
  let confirming = false, pending = false, timeout;
  // 尚未收到服务端状态时不要露出 XML 中的全套操作按钮。
  function showCard(show) {
    card.SetHasClass("PkShown", show);
    card.visible = show;
  }
  showCard(false);
  $("#PkActions").visible = false;

  function renderActions() {
    const choices = !expanded ? [] : confirming ? ["forfeit", "resume"] : actions[phase];
    card.SetHasClass("PkCompact", !expanded);
    $("#PkTitle").text = expanded ? title : shortTitle[phase];
    $("#PkFoldHint").text = expanded ? "收起" : "展开";
    $("#PkScore").visible = expanded && !!$("#PkScore").text;
    card.SetHasClass("Confirming", confirming);
    $("#PkDetail").text = confirming ? "确定认输并退出本场战斗？" : detail;
    $("#PkDetail").visible = expanded && (confirming || !!detail);
    $("#PkActions").visible = choices.length > 0;
    // 确认认输放在左边，原按钮的位置变为继续战斗，双击不会直接退出。
    $("#PkSpacer").visible = phase === "fight" && !confirming;
    for (const action of Object.keys(buttons)) {
      buttons[action].visible = choices.indexOf(action) >= 0;
      buttons[action].enabled = !pending;
    }
  }
  function clearAction() {
    if (timeout !== undefined) $.CancelScheduled(timeout);
    timeout = undefined;
    confirming = pending = false;
  }
  $("#PkFold").SetPanelEvent("onactivate", () => {
    if (!current() || !card.visible || !actions[phase]) return;
    expanded = !expanded;
    if (confirming) clearAction();
    renderActions();
  });
  function act(action) {
    if (!current() || !expanded || !$("#EastUI").visible || !card.visible || pending || !buttons[action].visible) return;
    clearAction();
    confirming = action === "ask";
    pending = !confirming && action !== "resume";
    if (confirming || pending) {
      timeout = $.Schedule(confirming ? 5 : 1.5, () => {
        if (!current()) return;
        timeout = undefined;
        confirming = pending = false;
        renderActions();
      });
    }
    renderActions();
    // 只提交动作和场次。网络延迟时短暂禁用，等待服务端复核并返回状态。
    if (pending) GameEvents.SendCustomGameEventToServer("wtd_pk_action", {token, action});
  }
  for (const action of Object.keys(buttons)) buttons[action].SetPanelEvent("onactivate", () => act(action));
  GameEvents.Subscribe("wtd_pk_state", next => {
    if (!current()) return;
    const changed = next.phase !== phase || next.token !== token;
    if (next.token !== token || phase === "hide") expanded = false;
    if (changed) clearAction();
    phase = next.phase;
    token = next.token;
    showCard(!!actions[phase]);
    if (!card.visible) return;
    detail = next.detail || "";
    title = next.title || "比武";
    $("#PkScore").text = next.score || "";
    const seconds = Math.max(0, Math.ceil(Number(next.remaining) || 0));
    // 若其他玩家已发起下一轮，上一场的非参赛者可能不再收到关闭消息。
    if (changed && phase === "result") {
      timeout = $.Schedule(seconds || 6, () => {
        if (!current()) return;
        timeout = undefined;
        showCard(false);
      });
    }
    const timer = $("#PkTime");
    timer.visible = phase !== "result" && seconds > 0;
    timer.text = Math.floor(seconds / 60) + ":" + (seconds % 60 < 10 ? "0" : "") + seconds % 60;
    timer.SetHasClass("Urgent", seconds <= 10);
    renderActions();
  });
})();
