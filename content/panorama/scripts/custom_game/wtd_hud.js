"use strict";

// 同一帧的服务端快照同时给出白字和合计。差值也包括减益与临时效果。
function WtdStatRows(first, second, totals) {
  const rows = [];
  function part(parent, type, cls) {
    const p = $.CreatePanel(type,parent,"");
    p.AddClass(cls);
    p.hittest = false;
    return p;
  }
  function fill(p, value) {
    if (p.text !== value) p.text = value;
  }
  function numeric(x) {
    return x !== undefined && x !== null && x !== "" && isFinite(Number(x)) ? Number(x) : undefined;
  }
  function fmt(n) {
    return n === undefined ? "—" : String(Math.round(n*100)/100);
  }
  first.RemoveAndDeleteChildren();
  if (second) second.RemoveAndDeleteChildren();
  for (const [key,name,base] of [["str","力量","baseStr"],["agi","敏捷","baseAgi"],["int","智力","baseInt"],
      ["attack","攻击","baseAttack"],["armor","护甲","baseArmor"],["speed","移速","baseSpeed"]]) {
    const row = part(second && rows.length >= 3 ? second : first,"Panel","StatLine");
    row.AddClass(key);
    fill(part(row,"Label","StatName"),name);
    rows.push({key,base,name,white:part(row,"Label","StatWhite"),bonus:part(row,"Label","StatExtra"),
      total:totals ? part(row,"Label","StatTotal") : undefined});
  }
  let snapshot;
  function update(info) {
    const next = info.stats || null;
    if (snapshot === next) return;
    snapshot = next;
    const values = next || {};
    for (const r of rows) {
      const total = numeric(values[r.key]), base = numeric(values[r.base]);
      const amount = total !== undefined && base !== undefined ? Math.round((total-base)*100)/100 : 0;
      // 过渡帧没有基础值时只保留已知合计，绝不把总值误判为加成。
      fill(r.white,fmt(base === undefined && second ? total : base));
      fill(r.bonus,amount ? (amount > 0 ? "+" : "") + fmt(amount) : totals ? "—" : "");
      r.bonus.SetHasClass("Loss",amount < 0);
      r.bonus.SetHasClass("Zero",!amount);
      if (r.total) fill(r.total,fmt(total));
      if (r.key === "attack" && totals) {
        const value = $("#CmdAttackBonus");
        fill($("#CmdAttackRange"),range());
        fill(value,amount ? r.bonus.text : "");
        value.SetHasClass("Loss",amount < 0);
      }
    }
  }
  function range() {
    const s = snapshot || {}, lo = numeric(s.baseAttackMin), hi = numeric(s.baseAttackMax);
    return lo === undefined || hi === undefined ? fmt(numeric(s.baseAttack)) : lo === hi ? fmt(lo) : fmt(lo)+" – "+fmt(hi);
  }
  function combat() {
    const s = snapshot || {}, reduction = numeric(s.armorReduction);
    const armor = reduction === undefined ? "" : "      " + (reduction < 0 ? "负甲增伤  " : "护甲减伤  ") + fmt(Math.abs(reduction)) + "%";
    return "每秒攻击  " + fmt(numeric(s.rate)) + "      攻击距离  " + fmt(numeric(s.range)) + armor;
  }
  function summary() {
    if (!snapshot) return "正在同步属性";
    return rows.map(r => {
      const total = fmt(numeric(snapshot[r.key]));
      const base = r.key === "attack" ? range() : r.white.text;
      return r.name + "   " + (base === "—" ? total : base + (r.bonus.text ? "  " + r.bonus.text : ""));
    }).join("\n") + "\n平均攻击  " + fmt(numeric(snapshot.attack)) + "      " + combat();
  }
  return {update,combat,summary};
}

// 战斗栏只接管玩家自己的主英雄。切到召唤物、队友或观察单位时保留引擎原栏。
function WtdBattleHud(api) {
  const bar = $("#BattleBar"), cfg = GameUI.CustomUIConfig(), keys = [0,1,2,5];
  const stats = WtdStatRows($("#HudAttributes"),$("#HudCombat"),false);
  const skill = [], items = [], columns = [], catalog = {};
  const defaults = ["ACTION_PANEL","INVENTORY_PANEL"]
    .map(name => DotaDefaultUIElement_t["DOTA_DEFAULT_UI_" + name]).filter(n => typeof n === "number");
  let active, hero = -1, info = {}, index;
  function panel(parent, type, style) {
    const child = $.CreatePanel(type, parent, "");
    child.AddClass(style);
    child.hittest = type === "Button";
    return child;
  }
  function label(id, text) {
    const el = typeof id === "string" ? $(id) : id, value = String(text);
    if (el.text !== value) el.text = value;
  }
  function amount(id, value) {
    const el = $(id), n = Math.round(Math.max(0,Math.min(value,1)) * 1000);
    if (el.wtdPercent !== n) {
      el.wtdPercent = n;
      el.style.width = (n/10) + "%";
    }
  }
  function tip(btn, get) {
    btn.SetPanelEvent("onmouseover", () => {
      const value = get();
      if (value) $.DispatchEvent("DOTAShowTextTooltip", btn, value);
    });
    btn.SetPanelEvent("onmouseout", () => $.DispatchEvent("DOTAHideTextTooltip", btn));
  }
  function activeSlot(row) {
    if (hero < 0 || !Entities.IsValidEntity(hero) || Players.GetLocalPlayerPortraitUnit() !== hero) return false;
    return row.ent >= 0 && row.ent === (row.bag ? Entities.GetItemInSlot(hero,row.slot) : Entities.GetAbility(hero,keys[row.slot]));
  }
  function cell(parent, slot, bag) {
    const btn = panel(parent,"Button","HudCell");
    const row = {btn, slot, bag, ent:-1, empty:panel(btn,"Label","HudEmpty"),
      pic:panel(btn,"Image","HudIcon"), dark:panel(btn,"Panel","HudDark"), key:panel(btn,"Label","HudKey"),
      cost:panel(btn,"Label","HudCost"), time:panel(btn,"Label","HudCD")};
    if (bag && slot >= 6) btn.AddClass("Reserve");
    if (bag) api.bindItemDrag(btn,row,slot);
    if (!bag && slot === 3) btn.AddClass("Last");
    label(row.empty, slot + 1);
    btn.SetPanelEvent("onactivate", () => {
      if ((bag && api.draggingItem()) || !activeSlot(row)) return;
      if (bag && (slot >= 6 || Abilities.IsPassive(row.ent))) { api.bag(slot); return; }
      api.execute(row.ent);
    });
    btn.SetPanelEvent("oncontextmenu", () => {
      if (bag) { if (!api.draggingItem()) api.bag(slot); }
      else if (activeSlot(row)) api.toggle(slot);
    });
    tip(btn, () => !api.draggingItem() && row.tip);
    return row;
  }
  function paint(row, ent, path, key, cost, tooltip, warn, lit, auto) {
    row.ent = ent;
    const lesson = row.bag ? null : api.locked(ent);
    row.tip = lesson ? lesson.text + "\n" + tooltip : tooltip;
    const present = ent >= 0;
    row.empty.visible = !present;
    api.picture(row.pic, path);
    row.btn.SetHasClass("Empty", !present);
    row.btn.SetHasClass("Warn", !!warn);
    row.btn.SetHasClass("Active", !!lit);
    row.btn.SetHasClass("Auto", !!auto);
    row.btn.SetHasClass("Muted", present && ((!lit && Abilities.IsMuted(ent)) || !Entities.IsAlive(hero)));
    row.btn.SetHasClass("Locked", !!lesson);
    row.btn.SetHasClass("CanLearn", !!lesson && lesson.ready);
    row.key.visible = !!key;
    if (key) label(row.key,key);
    row.cost.visible = !lesson && cost > 0;
    if (cost > 0) label(row.cost,cost);
    const wait = present ? Abilities.GetCooldownTimeRemaining(ent) : 0;
    row.time.visible = !!lesson || wait > 0;
    row.dark.visible = !lesson && wait > 0;
    if (lesson) { label(row.time,lesson.label); return; }
    if (wait > 0) {
      label(row.time,wait > 1 ? Math.ceil(wait) : wait.toFixed(1));
      const remaining = Math.min(1,wait/Math.max(.01, Abilities.GetCooldown(ent)));
      row.dark.style.clip = "radial(50% 50%, 0deg, " + Math.ceil(remaining*360) + "deg)";
    }
  }
  function spells() {
    for (let i=0;i<4;i++) {
      const e = Entities.GetAbility(hero,keys[i]), s = api.skillAt(i);
      if (!s || e < 0) { paint(skill[i],-1,"","","",""); continue; }
      const passive = s[3] === "passive", auto = s[3] === "auto" && Abilities.GetAutoCastState(e);
      const key = api.mainKey(i), extra = api.shortcut(s[0]);
      const hint = s[1] + "   " + (passive ? "被动" : key + (extra ? " / " + extra : "")) +
        (s[3] === "auto" ? "  ·  右键切换" : "") + api.costs(e,passive) + "\n" + s[2];
      const texture = auto && s[7] ? s[7] : s[6];
      const mana = passive ? 0 : Abilities.GetManaCost(e);
      paint(skill[i],e,"spellicons/"+texture,passive ? "被动" : key + (extra ? "/"+extra : ""),mana,hint,
        mana > Entities.GetMana(hero),false,auto);
    }
  }
  function equipment() {
    if (cfg.wtdItems && cfg.wtdItems !== index) {
      index = cfg.wtdItems;
      index.forEach(row => { catalog[row.key] = row; });
    }
    for (let i=0;i<9;i++) {
      const ent = Entities.GetItemInSlot(hero,i), k = ent < 0 ? "" : Abilities.GetAbilityName(ent);
      const item = catalog[k], image = item ? item.icon : k.replace(/^item_/,"");
      const status = info.slots && info.slots[String(i)];
      const state = status && ent >= 0 && Number(status.ent) === ent ? status.state : "";
      const hot = [i < 6 && Game.GetKeybindForInventorySlot(i),state && api.runeHotkey(status)].filter(Boolean).join("/");
      const title = item ? item.name : k ? $.Localize("#DOTA_Tooltip_ability_"+k) : i < 6 ? "装备空位" : "背包空位";
      const description = title + (state ? "  ·  " + state : "") + (item ? "\n" + item.desc : "") +
        (state && status.detail ? "\n" + status.detail : "") + "\n左键拖动换格，右键打开行囊";
      paint(items[i],ent,image ? "items/"+image : "",hot && hot.toUpperCase(),ent<0 ? 0 : Items.GetCurrentCharges(ent),
        description,["部位冲突","属性不足","暂时失效"].indexOf(state)>=0,state==="生效中");
    }
  }
  function visible(on) {
    if (active !== on) {
      bar.visible = active = on;
      defaults.forEach(n => GameUI.SetDefaultUIEnabled(n,!on));
    }
    label("#HudStyle",cfg.wtdStockHud ? "战斗栏" : "原生栏");
  }
  function update(h, data, payload) {
    hero = h;
    const show = !cfg.wtdStockHud && !!data && h >= 0 && Entities.IsValidEntity(h) && Players.GetLocalPlayerPortraitUnit() === h;
    if (!show) { visible(false); return; }
    info = Number(payload.hero) === h ? payload : {};
    const level = Entities.GetLevel(h), hp = Entities.GetHealth(h), max = Entities.GetMaxHealth(h);
    const mana = Math.floor(Entities.GetMana(h)), limit = Math.floor(Entities.GetMaxMana(h));
    // 继承修罗时实体与选将表可能分帧到达，picture 按路径去重。
    api.picture($("#HudPortrait"),"heroes/" + (data.portrait || "npc_dota_hero_" + data.base));
    bar.SetHasClass("Narrow",Game.GetScreenWidth()/Game.GetScreenHeight() < 1.55);
    label("#HudName",Number(info.job) ? data.promotion : data.name);
    label("#HudLevel","Lv. " + level);
    label("#HudStage",(Number(info.vip) === 1 ? "VIP  ·  " : "") + (info.rebirth || 0) + " 转");
    const alive = Entities.IsAlive(h);
    $("#HudFallen").visible = !alive;
    if (!alive) label("#HudRevive",Math.max(0,Math.ceil(Players.GetRespawnSeconds(Game.GetLocalPlayerID()))));
    const s = info.stats;
    amount("#HudXP",!s ? 0 : level >= s.levelCap ? 1 : (s.xp-s.xpStart)/Math.max(1,s.xpNext-s.xpStart));
    label("#HudHP",hp + " / " + max);
    label("#HudMP",mana + " / " + limit);
    amount("#HudHealth",hp/Math.max(1,max));
    amount("#HudMana",mana/Math.max(1,limit));
    label("#HudGold","金 " + (info.gold || 0));
    label("#HudWood","木 " + (info.wood || 0));
    label("#HudSeed","种 " + (info.seed || 0));
    stats.update(info);
    spells();
    equipment();
    visible(true);
  }
  for (const id of ["#HudSpells","#HudItems"]) $(id).RemoveAndDeleteChildren();
  $("#HudProfile").SetPanelEvent("onactivate", () => { if (api.stats) api.stats(); });
  function xpSummary() {
    const s = info.stats;
    if (!s) return "";
    if (Entities.GetLevel(hero) >= s.levelCap) return "\n已达 " + s.levelCap + " 级上限";
    return "\n累计经验 " + s.xp + " / " + s.xpNext + "　距升级还需 " + Math.max(0,s.xpNext-s.xp) +
      (s.xp >= s.xpLimit ? "\n本章普通击杀经验已达上限" : "\n本章普通击杀经验上限 " + s.xpLimit);
  }
  tip($("#HudProfile"), () => stats.summary() + xpSummary() + (info.next ? "\n下次转生   " + info.next : "") +
    "\n点击查看属性明细");
  for(let i=0;i<4;i++) {
    skill.push(cell($("#HudSpells"),i,false));
    columns.push(panel($("#HudItems"),"Panel","HudColumn"));
  }
  for(let i=0;i<9;i++) items.push(cell(columns[i<6 ? i%3 : 3],i,true));
  $("#HudFace").SetPanelEvent("onactivate",() => {
    if (hero >= 0) { GameUI.SelectUnit(hero,false); GameUI.SetCameraTargetPosition(Entities.GetAbsOrigin(hero),.18); }
  });
  $("#CmdHud").SetPanelEvent("onactivate",() => { cfg.wtdStockHud = !cfg.wtdStockHud; });
  return (h,data,payload) => {
    try { update(h,data,payload); }
    catch (error) {
      visible(false);
      cfg.wtdStockHud = true;
      $.Msg("[WTD-HUD] ",String(error),error.stack);
    }
  };
}
