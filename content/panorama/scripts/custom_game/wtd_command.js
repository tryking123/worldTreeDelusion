"use strict";
(function () {
  const root = $.GetContextPanel();
  const guide = WtdSkillGuide($("#CmdGuideTabs"),$("#CmdGuideRows"),() => draw());
  const cfg = GameUI.CustomUIConfig();
  const generation = cfg.wtdCmdGeneration = (cfg.wtdCmdGeneration || 0) + 1;
  const currentPanel = () => generation === cfg.wtdCmdGeneration && root.IsValid();
  const slots = [0, 1, 2, 5];
  const modes = {passive:"被动", self:"直接施放", ally:"友方英雄", enemy:"敌方单位", both:"指定单位", point:"指定地点", auto:"右键切换"};
  const tabs = ["Skills", "Bag", "Keys"];
  const skillRows = [], bagRows = [], orderRows = [], letters = [], items = {};
  const extra = cfg.wtdExtraKeys || (cfg.wtdExtraKeys = {});
  const registered = cfg.wtdKeyCommands || (cfg.wtdKeyCommands = {});
  let hero = -1, data, info = {}, tab = "", spell = 0, cell = 0, moving, armed;
  $("#Command").visible = false;
  $("#CmdSheet").visible = false;
  let lastOpen = 0, messageUntil = 0, detailKey = "", reserved = {}, indexed = false;

  function create(type, parent, cls) {
    const el = $.CreatePanel(type, parent, "");
    el.AddClass(cls);
    el.hittest = type === "Button";
    return el;
  }
  function label(el, value) {
    if (el.text !== value) el.text = value;
  }
  function picture(el, path) {
    if (el.wtdFile === path) return;
    el.wtdFile = path;
    el.visible = !!path;
    if (path) el.SetImage("file://{images}/" + path + ".png");
  }
  function notify(text) {
    messageUntil = Date.now() + 3200;
    label($("#CmdMessage"), text);
  }
  function send(action, from, to) {
    GameEvents.SendCustomGameEventToServer("wtd_panel", {
      action:action, from:from || 0, to:to || 0,
      source:action === "swap" ? armed.ent : -1,
      target:action === "swap" ? orderRows[to].ent : -1
    });
  }
  function makeRow(parent, bag, index, activate) {
    const button = create("Button", $(parent), bag ? "CmdSlot" : "CmdRow");
    if (bag && index % 3 === 1) button.AddClass("CmdMiddle");
    const frame = create("Panel", button, "CmdFrame");
    const pic = create("Image", frame, "CmdImage");
    const shade = create("Panel", frame, "CmdShade");
    const cd = create("Label", frame, "CmdSeconds");
    const count = create("Label", frame, "CmdCount");
    const text = create("Panel", button, "CmdLineText");
    const name = create("Label", text, "CmdLineName");
    const sub = create("Label", text, "CmdLineSmall");
    const bind = bag ? undefined : create("Label", button, "CmdRowKey");
    button.SetPanelEvent("onactivate", () => { activate(index); draw(); });
    if (parent === "#CmdSpellRows") button.SetPanelEvent("oncontextmenu", () => {
      const skill = skillAt(index), ent = Entities.GetAbility(hero, slots[index]);
      if (!skill || skill[3] !== "auto" || ent < 0) return;
      Game.PrepareUnitOrders({OrderType:dotaunitorder_t.DOTA_UNIT_ORDER_CAST_TOGGLE_AUTO,
        UnitIndex:hero, AbilityIndex:ent, OrderIssuer:PlayerOrderIssuer_t.DOTA_ORDER_ISSUER_PASSED_UNIT_ONLY, Queue:false});
    });
    return {button, pic, shade, cd, count, name, sub, bind, ent:-1};
  }
  function cooldown(ent) {
    return ent >= 0 ? Math.max(0, Math.ceil(Abilities.GetCooldownTimeRemaining(ent))) : 0;
  }
  function paint(row, ent, selected, path, title, status, charges, key) {
    row.ent = ent;
    row.button.SetHasClass("Selected", selected);
    row.button.SetHasClass("Empty", ent < 0);
    picture(row.pic, path);
    label(row.name, title);
    label(row.sub, status);
    if (row.bind) label(row.bind, key || "—");
    const seconds = cooldown(ent);
    row.cd.visible = row.shade.visible = seconds > 0;
    if (seconds) label(row.cd, String(seconds));
    row.count.visible = charges > 0;
    if (charges) label(row.count, String(charges));
  }
  function skillAt(i) {
    const ent = Entities.GetAbility(hero, slots[i]);
    if (ent < 0) return;
    const name = Abilities.GetAbilityName(ent);
    return data.skills.find(s => s[0] === name);
  }
  function shortcut(name) {
    for (const k in extra) if (extra[k] === name) return k;
    return "";
  }
  function mainKey(i) {
    const ent = Entities.GetAbility(hero, slots[i]);
    return (Game.GetKeybindForAbility(slots[i]) || (ent >= 0 && Abilities.GetKeybind(ent)) || "").toUpperCase();
  }
  function scanKeys() {
    reserved = {};
    // 镜头、英雄指令、聊天、技能、物品、编队等对局内的既有绑定。
    for (let n = 1; n <= 244; n++) {
      if (n >= 156 && n <= 238) continue; // 商店与观战专用
      const key = Game.GetKeybindForCommand(n);
      if (key) reserved[key.toUpperCase()] = true;
    }
    for (let i = 0; i < 4; i++) reserved[mainKey(i)] = true;
    for (let i = 0; i < 6; i++) reserved[(Game.GetKeybindForInventorySlot(i) || "").toUpperCase()] = true;
  }
  function execute(ent) {
    if (ent < 0 || !Entities.IsAlive(hero) || Abilities.IsPassive(ent)) return;
    if (Players.GetLocalPlayerPortraitUnit() !== hero) {
      if (tab) notify("请先选中自己的英雄");
      return;
    }
    Abilities.ExecuteAbility(ent, hero, false);
  }
  cfg.wtdDispatchKey = function (k) {
    if (!currentPanel() || !extra[k] || hero < 0 || !data || (cfg.wtdLabTyping && cfg.wtdLabTyping())) return;
    if (hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID())) return;
    if (slots.some((slot,i) => mainKey(i) === k)) return;
    for (let i = 0; i < 6; i++) if ((Game.GetKeybindForInventorySlot(i) || "").toUpperCase() === k) return;
    for (const slot of slots) {
      const ent = Entities.GetAbility(hero, slot);
      if (ent >= 0 && Abilities.GetAbilityName(ent) === extra[k]) { execute(ent); return; }
    }
  };
  function bind(k) {
    const s = skillAt(spell);
    if (!s || s[3] === "passive") return;
    scanKeys();
    if (extra[k] !== s[0] && (reserved[k] || extra[k])) { notify("该键已占用，请选择其他副键"); return; }
    const old = shortcut(s[0]);
    if (old) delete extra[old];
    if (old !== k) {
      if (!registered[k]) {
        const cmd = "wtd_alt_" + k;
        Game.CreateCustomKeyBind(k, "+" + cmd);
        Game.AddCommand("+" + cmd, () => cfg.wtdDispatchKey(k), "", 1 << 32);
        Game.AddCommand("-" + cmd, () => {}, "", 1 << 32);
        registered[k] = true;
      }
      extra[k] = s[0];
      notify(s[1] + " 已绑定副键 " + k + "，本局有效");
    } else notify("已移除副键 " + old);
    armed = undefined;
    draw();
  }
  function chooseSpell(i) {
    spell = i;
    messageUntil = 0;
  }
  function chooseOrder(i) {
    const ent = orderRows[i].ent;
    if (ent < 0) return;
    messageUntil = 0;
    if (!armed) {
      spell = i;
      armed = {i, ent};
      return;
    }
    if (i !== armed.i) {
      if (Entities.GetAbility(hero, slots[armed.i]) === armed.ent && Entities.GetAbility(hero, slots[i]) === ent) {
        send("swap", armed.i, i);
        spell = i;
      } else notify("技能位置发生变化，请重新选择");
    }
    armed = undefined;
  }
  function chooseItem(i) {
    messageUntil = 0;
    if (moving && i !== cell) {
      if (Entities.GetItemInSlot(hero, cell) === moving && Entities.GetItemInSlot(hero, i) === bagRows[i].ent) {
        Game.PrepareUnitOrders({
          OrderType:dotaunitorder_t.DOTA_UNIT_ORDER_MOVE_ITEM, TargetIndex:i, AbilityIndex:moving,
          UnitIndex:hero, OrderIssuer:PlayerOrderIssuer_t.DOTA_ORDER_ISSUER_PASSED_UNIT_ONLY,
          Queue:false, ShowEffects:false
        });
      } else notify("物品位置发生变化，请重新选择");
    }
    moving = undefined;
    cell = i;
  }
  function show(next) {
    tab = next;
    moving = armed = undefined;
    messageUntil = 0;
    detailKey = "";
    for (const t of tabs) $("#Cmd" + t).SetHasClass("Selected", t === tab);
    $("#CmdSheet").visible = !!next;
    if (!next) { send("close"); return; }
    send("open");
    lastOpen = Date.now();
    if (tab === "Keys") scanKeys();
    $("#CmdSection").visible = tab !== "Skills";
    $("#CmdBackpack").visible = tab === "Bag";
    $("#CmdBindings").visible = tab === "Keys";
    draw();
  }
  function costs(ent, passive) {
    if (passive || ent < 0) return "";
    const cost = Abilities.GetManaCost(ent);
    const cd = Math.round(Abilities.GetCooldown(ent) * 10) / 10;
    return (cost > 0 ? "   法力 " + cost : "") + (cd > 0 ? "   冷却 " + cd + " 秒" : "");
  }
  function detail(ent, title, state, meta, desc, enabled) {
    const bag = tab === "Bag";
    label($("#CmdName"), title);
    label($("#CmdState"), state);
    label($("#CmdMeta"), meta);
    label($("#CmdDescription"), desc);
    const next = tab + "/" + ent;
    if (detailKey !== next) { detailKey = next; $("#CmdTextScroll").ScrollToTop(); }
    label($("#CmdEditText"), bag ? (moving ? "取消移动" : "移动到…") : "调整按键");
    $("#CmdEdit").enabled = ent >= 0;
    const wait = cooldown(ent);
    $("#CmdUse").enabled = !!enabled && !wait && Entities.IsAlive(hero);
    label($("#CmdUseText"), !enabled ? (bag ? (cell >= 6 ? "背包内" : "不可使用") : "被动技能") :
      wait ? wait + " 秒" : (bag ? "使用道具" : "施放技能"));
  }
  function drawBag() {
    if (!indexed && cfg.wtdItems) {
      cfg.wtdItems.forEach(t => { items[t.key] = t; });
      indexed = true;
    }
    let occupied = 0;
    for (let i = 0; i < 9; i++) {
      const row = bagRows[i], ent = Entities.GetItemInSlot(hero, i);
      const key = ent >= 0 ? Abilities.GetAbilityName(ent) : "";
      const item = items[key], passive = ent < 0 || Abilities.IsPassive(ent);
      const entry = info.slots && info.slots[String(i)];
      const current = entry && Number(entry.ent) === ent ? entry : undefined;
      const active = current ? current.state : (i >= 6 ? "背包" : item ? "同步中" : passive ? "持有" : "可使用");
      const title = item ? item.name : (key ? $.Localize("#DOTA_Tooltip_ability_" + key) : "空位 " + (i + 1));
      const hotkey = i < 6 ? Game.GetKeybindForInventorySlot(i) : "";
      const locked = ["部位冲突","属性不足","暂时失效","等待复活"].indexOf(active) >= 0;
      if (i < 6 && key) occupied++;
      row.sub.SetHasClass("Warn", !!key && locked);
      row.sub.SetHasClass("Active", !!key && active === "生效中");
      const texture = item ? item.icon : key.replace(/^item_/, "");
      paint(row, ent, i === cell, texture ? "items/" + texture : "", title,
        key ? active : (moving ? "移到此处" : i < 6 ? "主栏" : "背包"), ent >= 0 ? Items.GetCurrentCharges(ent) : 0);
      if (i === cell) {
        if (moving && moving !== ent) moving = undefined;
        const meta = [];
        if (item) meta.push(item.id, item.quality || item.category, item.kind);
        if (current && current.detail) meta.push(current.detail);
        if (hotkey) meta.push("按键 " + hotkey);
        detail(ent, title, key ? active : "", meta.join("  ·  ") + costs(ent, passive),
          item ? item.desc : (key ? $.Localize("#DOTA_Tooltip_ability_" + key + "_Description") :
            "主栏有 6 格，背包有 3 格。选中一件物品，点击「移动到…」后再点目标格，可移动或交换物品。"),
          i < 6 && !passive && !moving && !Abilities.IsMuted(ent));
      }
    }
    label($("#CmdTitle"), "装备与道具");
    label($("#CmdNote"), "主栏 " + occupied + " / 6" + (Number(info.fit) === 1 ? "    测试试穿中" : ""));
    return moving ? "请选择目标格，再点原格可取消" : "点击物品查看说明与成长进度，交换时保留原有冷却";
  }
  function drawSkills() {
    const editing = tab === "Keys";
    const rows = editing ? orderRows : skillRows;
    for (let i = 0; i < 4; i++) {
      const ent = Entities.GetAbility(hero, slots[i]), s = skillAt(i);
      if (!s) continue;
      const key = mainKey(i), alt = shortcut(s[0]), passive = s[3] === "passive";
      const arrow = s[0] === "wtd_h000_q", fire = arrow && Abilities.GetAutoCastState(ent);
      const mode = arrow ? (fire ? "火箭 · 右键切换" : "毒箭 · 右键切换") : s[3] === "auto" ? (Abilities.GetAutoCastState(ent) ? "已开启 · 右键切换" : "已关闭 · 右键切换") : modes[s[3]];
      const state = mode + costs(ent, passive);
      const keys = key + (alt ? " / " + alt : "");
      paint(rows[i], ent, spell === i, "spellicons/" + (fire ? "clinkz_searing_arrows" : s[6]), s[1], editing ?
        (armed && armed.i === i ? "已选中，点另一行交换位置" : (passive ? "被动  ·  可交换位置" : alt ? "副键 " + alt : "可设置额外快捷键")) :
        state, 0, keys);
      if (spell === i && !editing) detail(ent, s[1], passive ? "常驻" : keys, state, s[2], !passive);
    }
    label($("#CmdTitle"), editing ? "技能顺序" : "英雄战技");
    label($("#CmdNote"), editing ? "依次点击两个技能交换位置" : "点击技能查看详情");
    if (!editing) return "施放时请选中英雄，指向型技能需在战场上选取目标";
    const s = skillAt(spell);
    if (!s) return "正在同步技能栏";
    const passive = s[3] === "passive", alt = shortcut(s[0]);
    label($("#CmdKeyInfo"), s[1] + (passive ? " 为被动技能，仅支持交换位置。" :
      "  ·  " + (alt ? "当前副键 " + alt : "选择亮起的按键作为副键") + "。灰色键已占用，副键仅本局有效。"));
    for (const row of letters) {
      row.button.enabled = !passive && !reserved[row.k] && (!extra[row.k] || row.k === alt);
      row.button.SetHasClass("Selected", row.k === alt);
    }
    $("#CmdUnbind").enabled = !!alt;
    return armed ? "点另一行交换位置，再点选中行取消" : "沿用当前 Dota 技能栏键位，恢复默认会清除本局副键";
  }
  function draw() {
    if (!tab || !data || hero < 0) return;
    const basic = guide.update(data,tab === "Skills",info);
    $("#CmdSpellRows").visible = tab === "Skills" && basic;
    $("#CmdDetail").visible = tab === "Bag" || (tab === "Skills" && basic);
    $("#CmdPortrait").SetHasClass("SquarePortrait",data.portrait.indexOf("npc_dota_hero_") !== 0);
    picture($("#CmdPortrait"), "heroes/" + (data.portrait || "npc_dota_hero_" + data.base));
    label($("#CmdHero"), (Number(info.job) ? data.promotion : data.name) + "   Lv." + Entities.GetLevel(hero) + " · " + (info.rebirth || 0) + " 转");
    label($("#CmdHeroSub"), data.group + "  ·  " + ({力:"力量",敏:"敏捷",智:"智力"})[data.stat] + "  ·  " + "射程 " + Entities.GetAttackRange(hero));
    label($("#CmdWood"), "木材  " + (info.wood || 0));
    label($("#CmdSeed"), "种子  " + (info.seed || 0));
    const hint = tab === "Bag" ? drawBag() : tab === "Skills" && !basic ?
      (info.task || "滚动查看解锁条件与效果。") : drawSkills();
    if (Date.now() >= messageUntil) label($("#CmdMessage"), hint);
  }
  function tick() {
    if (!currentPanel()) return;
    const pid = Game.GetLocalPlayerID();
    const h = Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS) && pid >= 0 ?
      Players.GetPlayerHeroEntityIndex(pid) : -1;
    const pick = h >= 0 && CustomNetTables.GetTableValue("wtd_selection", String(pid));
    if (h !== hero || (!data && h >= 0) || (pick && data && pick.id !== data.id)) {
      if (tab) show("");
      hero = h;
      spell = cell = 0;
      info = {};
      data = h >= 0 && pick && pick.id === "U006" ? WTD_INHERITED : h >= 0 && WTD_CATALOG.find(t => (pick ? t.id === pick.id : "npc_dota_hero_" + t.base === Entities.GetUnitName(h)));
      $("#Command").visible = !!data;
    }
    if (data && data.id === "U006" && slots.some((_,i) => !!skillAt(i))) {
      for (const k in extra) if (!data.skills.some(s => s[0] === extra[k])) delete extra[k];
    }
    if (tab) {
      if (Date.now() - lastOpen > 20000) {
        send("open");
        lastOpen = Date.now();
        if (tab === "Keys") scanKeys();
      }
      draw();
    }
    $.Schedule(tab ? 0.15 : 0.45, tick);
  }

  for (const key of ["CmdOrder","CmdBelt","CmdKeyboard","CmdSpellRows","CmdReserve"]) $("#" + key).RemoveAndDeleteChildren();
  for (let i = 0; i < 4; i++) {
    skillRows.push(makeRow("#CmdSpellRows", false, i, chooseSpell));
    orderRows.push(makeRow("#CmdOrder", false, i, chooseOrder));
  }
  for (let i = 0; i < 9; i++) bagRows.push(makeRow(i < 6 ? "#CmdBelt" : "#CmdReserve", true, i, chooseItem));
  for (const k of "1234567890QWERTYUIOPASDFGHJKLZXCVBNM".split("")) {
    const button = create("Button", $("#CmdKeyboard"), "CmdLetter");
    create("Label", button, "CmdLetterText").text = k;
    button.SetPanelEvent("onactivate", () => bind(k));
    letters.push({button,k});
  }
  for (const t of tabs) $("#Cmd" + t).SetPanelEvent("onactivate", () => show(tab === t ? "" : t));
  $("#CmdClose").SetPanelEvent("onactivate", () => show(""));
  $("#CmdSheet").SetPanelEvent("oncancel", () => show(""));
  $("#CmdEdit").SetPanelEvent("onactivate", () => {
    if (tab === "Skills") { show("Keys"); return; }
    moving = moving ? undefined : bagRows[cell].ent;
    messageUntil = 0;
    draw();
  });
  $("#CmdUse").SetPanelEvent("onactivate", () => {
    if (!tab || tab === "Keys" || !$("#CmdUse").enabled) return;
    const bag = tab === "Bag";
    const ent = bag ? bagRows[cell].ent : skillRows[spell].ent;
    if (ent !== (bag ? Entities.GetItemInSlot(hero, cell) : Entities.GetAbility(hero, slots[spell]))) return;
    execute(ent);
  });
  $("#CmdUnbind").SetPanelEvent("onactivate", () => {
    const s = skillAt(spell);
    if (s && shortcut(s[0])) bind(shortcut(s[0]));
  });
  $("#CmdReset").SetPanelEvent("onactivate", () => {
    armed = undefined;
    send("reset");
  });
  GameEvents.Subscribe("wtd_panel_info", e => { if (currentPanel() && tab) { info = e; draw(); } });
  GameEvents.Subscribe("wtd_panel_result", e => {
    if (!currentPanel()) return;
    if (Number(e.reset) === 1) { for (const k in extra) delete extra[k]; spell = 0; }
    notify(e.message);
    draw();
  });
  tick();
})();
