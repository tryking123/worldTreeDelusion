"use strict";
// 主英雄与发言人都按玩家编号取称号。召唤物、分身和临时选中的单位不继承。
(function() {
  const root = $.GetContextPanel(), layer = $("#WtdTitleLayer");
  const plates = {};
  const vip = "<font color='#ffbf43'>[VIP]</font>";
  const icon = typeof WTD_VIP_ICON === "string" && WTD_VIP_ICON;
  function colored(text, rgb) {
    const safe = text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    return "<font color='" + rgb + "'>" + safe + "</font>";
  }
  function update(key, data) {
    if (!layer.IsValid() || !/^\d+$/.test(key) || !data) return;
    let plate = plates[key];
    if (!plate) {
      const panel = $.CreatePanel("Panel",layer,"HeroTitle"+key);
      panel.AddClass("HeroTitle");
      panel.visible = false;
      const strip = $.CreatePanel("Panel",panel,"");
      strip.AddClass("HeroTitleStrip");
      const badge = $.CreatePanel("Image",strip,"");
      if (icon) badge.SetImage("file://{images}/"+icon);
      const title = $.CreatePanel("Label",strip,"");
      title.html = true;
      plate = plates[key] = {pid:Number(key),panel,badge,title};
    }
    const hasVip = Number(data.vip) === 1;
    const text = String(data.text || "");
    const color = /^#[a-f0-9]{6}$/i.test(data.rgb) ? data.rgb : "#ffe630";
    const name = Number(data.split) === 1 && text === "[香菇蓝瘦]" ?
      colored("[香菇",color)+colored("蓝瘦]","#0080ff") : colored(text,color);
    plate.prefix = (hasVip ? vip+" " : "") + (text ? name+" " : "");
    plate.badge.visible = !!icon && hasVip;
    plate.title.visible = !!text || (!icon && hasVip);
    plate.title.text = !icon ? plate.prefix.trim() : (text ? name : "");
    if (!plate.prefix) plate.panel.visible = false;
  }
  CustomNetTables.SubscribeNetTableListener("wtd_titles",(_,key,data)=>update(key,data));
  for (const pid of Game.GetPlayerIDsOnTeam(DOTATeam_t.DOTA_TEAM_GOODGUYS)) {
    update(String(pid),CustomNetTables.GetTableValue("wtd_titles",String(pid)));
  }

  function project() {
    const sx = layer.actualuiscale_x || 1, sy = layer.actualuiscale_y || 1;
    const width = Game.GetScreenWidth()/sx, height = Game.GetScreenHeight()/sy;
    const placed = [];
    for (const key in plates) {
      const p = plates[key];
      if (!p.prefix) continue;
      const id = Players.GetPlayerHeroEntityIndex(p.pid);
      if (id < 0 || !Entities.IsValidEntity(id) || !Entities.IsAlive(id) || Entities.IsEnemy(id)) {
        p.panel.visible = false;
        continue;
      }
      const pos = Entities.GetAbsOrigin(id);
      if (!pos) { p.panel.visible = false; continue; }
      const z = pos[2] + Math.max(110,Entities.GetHealthBarOffset(id));
      const x = Math.round(Game.WorldToScreenX(pos[0],pos[1],z)/sx);
      let y = Math.round(Game.WorldToScreenY(pos[0],pos[1],z)/sy)-56;
      const radius = (p.badge.visible ? 21 : 0) + (p.title.visible ? p.title.actuallayoutwidth/sx/2 : 0);
      while (placed.some(at=>Math.abs(x-at.x) < radius+at.radius && Math.abs(y-at.y) < 32)) y -= 33;
      p.panel.visible = x > 0 && x < width && y > 50 && y < height-165;
      if (!p.panel.visible) continue;
      p.panel.SetPositionInPixels(x-190,y,0);
      placed.push({x,y,radius});
    }
  }

  // 原生聊天的临时标签只保留最新一条富文本。用原生 Label 校验整行，
  // 仅在玩家名和玩家色均吻合时插入前缀，不重发消息，也不修改旧行。
  const check = $.CreatePanel("Label",layer,"");
  check.html = true;
  check.visible = false;
  let lines, template, previous;
  function lastRow() {
    const n = lines.GetChildCount();
    return n ? lines.GetChild(n-1) : null;
  }
  function findChat() {
    if (!layer.IsValid()) return;
    let hud = root;
    while (hud.GetParent()) hud = hud.GetParent();
    const chat = hud.FindChildTraverse("HudChat");
    lines = chat && chat.FindChildTraverse("ChatLinesPanel");
    template = chat && chat.FindChildTraverse("ChatMessageTempLabel");
    if (lines && template) previous = lastRow();
    else $.Schedule(1,findChat);
  }
  function playerColor(pid) {
    const c = Players.GetPlayerColor(pid);
    return "#" + [0,8,16].map(n=>("0"+((c>>>n)&255).toString(16)).slice(-2)).join("");
  }
  function decorate() {
    if (!lines || !template) return;
    if (!lines.IsValid() || !template.IsValid()) { findChat(); return; }
    const row = lastRow();
    if (!row || row === previous) return;
    previous = row;
    if (!row.BHasClass("ChatLine") || !row.html) return;
    const raw = template.text;
    if (!/^<span class="Game(?:Allies|All)Chat[ "]/.test(raw)) return;
    const sender = /<span class="ChatPersona">(?:<span class="PlayerColor\d+">)?<font color=['"](#[a-f0-9]{6})['"]>([^<]*)<\/font>/i.exec(raw);
    if (!sender) return;
    check.text = raw;
    if (check.text !== row.text) return;
    check.text = sender[2];
    const matches = Object.keys(plates).filter(key=>{
      const pid = plates[key].pid;
      return playerColor(pid) === sender[1].toLowerCase() && Players.GetPlayerName(pid) === check.text;
    });
    if (matches.length !== 1) return;
    const prefix = plates[matches[0]].prefix;
    if (!prefix) return;
    const at = sender.index + sender[0].indexOf("<font");
    row.text = raw.slice(0,at) + prefix + raw.slice(at);
  }
  function tick() {
    if (!layer.IsValid()) return;
    // 先安排下一帧，防止 HUD 重建时某个原生控件失效导致两处永久停更。
    $.Schedule(1/60,tick);
    project();
    decorate();
  }
  findChat();
  tick();
})();
