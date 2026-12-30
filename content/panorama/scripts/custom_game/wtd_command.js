"use strict";
(function () {
  const root = $.GetContextPanel();
  const guide = WtdSkillGuide($("#CmdGuideTabs"),$("#CmdGuideRows"),() => draw());
  const cfg = GameUI.CustomUIConfig();
  const generation = cfg.wtdCmdGeneration = (cfg.wtdCmdGeneration || 0) + 1;
  const currentPanel = () => generation === cfg.wtdCmdGeneration && root.IsValid();
  const slots = [0, 1, 2, 5];
  const modes = {passive:"被动", self:"直接施放", ally:"友方英雄", enemy:"敌方单位", both:"指定单位", point:"指定地点", auto:"右键切换"};
  const tabs = ["Skills", "Stats", "Bag", "Storage", "Keys"];
  const heroStats = WtdStatRows($("#CmdStatRows"),null,true);
  const bagStats = WtdStatRows($("#CmdBagStatRows"),null,false);
  const skillRows = [], bagRows = [], orderRows = [], letters = [], items = {}, byId = {};
  const storeRows = [];
  let store, bagDrop, quickWait, lastQuick = 0;
  const extra = cfg.wtdExtraKeys || (cfg.wtdExtraKeys = {});
  const registered = cfg.wtdKeyCommands || (cfg.wtdKeyCommands = {});
  // 符石键跟随生效的物品，不占用英雄的四个技能槽。
  const runeKey = "wtd_runestone";
  let editingRune = false;
  let hero = -1, data, info = {}, tab = "", spell = 0, cell = 0, moving, armed;
  cfg.wtdCmdOpen = () => currentPanel() && !!tab;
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
    if (parent === "#CmdSpellRows") button.SetPanelEvent("oncontextmenu", () => toggleAuto(index));
    return {button, pic, shade, cd, count, name, sub, bind, ent:-1};
  }
  function toggleAuto(index) {
    const s = skillAt(index), ent = Entities.GetAbility(hero, slots[index]);
    if (!s || s[3] !== "auto" || ent < 0 || Abilities.GetLevel(ent) < 1) return;
    Game.PrepareUnitOrders({OrderType:dotaunitorder_t.DOTA_UNIT_ORDER_CAST_TOGGLE_AUTO,
      UnitIndex:hero, AbilityIndex:ent, OrderIssuer:PlayerOrderIssuer_t.DOTA_ORDER_ISSUER_PASSED_UNIT_ONLY, Queue:false});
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
  function activeRune() {
    if (Number(info.hero) !== hero || !info.slots) return;
    for (let i = 0; i < 9; i++) {
      const row = info.slots[i];
      if (!row || !row.rune) continue;
      const ent = Number(row.ent);
      if (ent >= 0 && ent === Entities.GetItemInSlot(hero,i)) return {i,ent,mode:row.rune};
    }
  }
  function runeHotkey(row) {
    return row && row.rune && row.rune !== "passive" ? shortcut(runeKey) : "";
  }
  function runeError(message) {
    if (tab) notify(message);
    else if (cfg.wtdItemError) cfg.wtdItemError(message);
  }
  function castRune(rune) {
    if (!Entities.IsAlive(hero)) return;
    if (Players.GetLocalPlayerPortraitUnit() !== hero) return runeError("请先选中自己的英雄");
    if (!rune) return runeError("请先在随身背包放入符石，或在主栏启用符石");
    if (rune.mode === "passive") return runeError("当前生效的符石没有主动技能");
    const wait = cooldown(rune.ent);
    if (wait) return runeError("符石技能冷却中");
    const request = {action:"rune", from:rune.i, source:rune.ent, target:hero, to:-1};
    if (rune.mode === "point") {
      const p = GameUI.GetScreenWorldPosition(GameUI.GetCursorPosition());
      if (!p) return runeError("请将鼠标指向战场");
      request.x = p[0];
      request.y = p[1];
    } else if (rune.mode === "enemy") {
      const targets = GameUI.FindScreenEntities(GameUI.GetCursorPosition()).filter(t =>
        Entities.IsValidEntity(t.entityIndex) && Entities.IsEnemy(t.entityIndex) && Entities.IsAlive(t.entityIndex));
      const target = targets.find(t => t.accurateCollision) || targets[0];
      if (!target) return runeError("请将鼠标指向敌人");
      request.to = target.entityIndex;
    }
    GameEvents.SendCustomGameEventToServer("wtd_panel", request);
  }
  function binding() {
    if (editingRune) return {name:runeKey, title:"符石技能", passive:false};
    const s = skillAt(spell);
    return s && {name:s[0], title:s[1], passive:s[3] === "passive"};
  }
  function mainKey(i) {
    const ent = Entities.GetAbility(hero, slots[i]);
    return (Game.GetKeybindForAbility(slots[i]) || (ent >= 0 && Abilities.GetKeybind(ent)) || "").toUpperCase();
  }
  function scanKeys() {
    reserved = {};
    // 镜头、英雄指令、聊天、技能、物品、编队等对局内的既有绑定。
    const commands = typeof DOTAKeybindCommand_t === "undefined" ? {} : DOTAKeybindCommand_t;
    for (let n = 1; n < (commands.DOTA_KEYBIND_COUNT || 250); n++) {
      if (n >= (commands.DOTA_KEYBIND_SHOP_CONSUMABLES || 162) &&
          n <= (commands.DOTA_KEYBIND_SPEC_COACH_VIEWTOGGLE || 243)) continue;
      const key = Game.GetKeybindForCommand(n);
      if (key) reserved[key.toUpperCase()] = true;
    }
    for (let i = 0; i < 4; i++) reserved[mainKey(i)] = true;
    for (let i = 0; i < 6; i++) reserved[(Game.GetKeybindForInventorySlot(i) || "").toUpperCase()] = true;
  }
  function execute(ent) {
    if (ent < 0 || !Entities.IsAlive(hero)) return;
    const lesson = locked(ent);
    if (lesson) { notify(lesson.text); return; }
    if (Abilities.IsPassive(ent)) return;
    if (Players.GetLocalPlayerPortraitUnit() !== hero) {
      if (tab) notify("请先选中自己的英雄");
      return;
    }
    Abilities.ExecuteAbility(ent, hero, false);
  }
  function locked(ent) {
    if (ent < 0 || Abilities.GetLevel(ent) > 0) return;
    const name = Abilities.GetAbilityName(ent);
    if (name.indexOf("wtd_") !== 0) return;
    const book = WTD_LESSONS[name.slice(-1)];
    if (!book) return;
    const ready = Entities.GetLevel(hero) >= book.level;
    return {ready, label:ready ? "可学" : book.level + "级",
      text:(ready ? "可学习" : "需 " + book.level + " 级") + " · 使用" + book.name + " · " + book.source};
  }
  cfg.wtdDispatchKey = function (k) {
    if (!currentPanel() || !extra[k] || hero < 0 || !data || (cfg.wtdLabTyping && cfg.wtdLabTyping()) ||
        (cfg.wtdSaveTyping && cfg.wtdSaveTyping())) return;
    if (hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID())) return;
    if (slots.some((slot,i) => mainKey(i) === k)) return;
    for (let i = 0; i < 6; i++) if ((Game.GetKeybindForInventorySlot(i) || "").toUpperCase() === k) return;
    if (extra[k] === runeKey) return castRune(activeRune());
    for (const slot of slots) {
      const ent = Entities.GetAbility(hero, slot);
      if (ent >= 0 && Abilities.GetAbilityName(ent) === extra[k]) { execute(ent); return; }
    }
  };
  function bind(k) {
    const s = binding();
    if (!s || s.passive) return;
    scanKeys();
    if (extra[k] !== s.name && (reserved[k] || extra[k])) { notify("该键已占用，请选择其他副键"); return; }
    const old = shortcut(s.name);
    if (old) delete extra[old];
    if (old !== k) {
      if (!registered[k]) {
        const cmd = "wtd_alt_" + k;
        Game.CreateCustomKeyBind(k, "+" + cmd);
        Game.AddCommand("+" + cmd, () => cfg.wtdDispatchKey(k), "", 1 << 32);
        Game.AddCommand("-" + cmd, () => {}, "", 1 << 32);
        registered[k] = true;
      }
      extra[k] = s.name;
      notify(s.title + " 已绑定副键 " + k + "，本局有效");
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
    editingRune = false;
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
  function chooseRune() {
    editingRune = true;
    armed = undefined;
    messageUntil = 0;
  }
  // 行囊和战斗栏共用引擎的换格指令，物品实体、充能和背包冷却交给引擎维护。
  function moveItem(from, to, source, target) {
    if (from === to || source < 0 || !currentPanel() || hero < 0 || !Entities.IsValidEntity(hero) ||
        hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID())) return;
    if (Entities.GetItemInSlot(hero, from) !== source || Entities.GetItemInSlot(hero, to) !== target) {
      if (tab === "Bag") notify("物品位置发生变化，请重新选择");
      return;
    }
    Game.PrepareUnitOrders({
      OrderType:dotaunitorder_t.DOTA_UNIT_ORDER_MOVE_ITEM, TargetIndex:to, AbilityIndex:source,
      UnitIndex:hero, OrderIssuer:PlayerOrderIssuer_t.DOTA_ORDER_ISSUER_PASSED_UNIT_ONLY,
      Queue:false, ShowEffects:false
    });
    cell = to;
  }
  let itemDrag, released = false;
  function draggingItem() { return !!itemDrag || released; }
  function bindItemDrag(button, row, slot, inStore = false) {
    button.SetDraggable(true);
    $.RegisterEventHandler("DragStart", button, (_, callbacks) => {
      const session = readyStore() && !store.review ? store : undefined;
      if (itemDrag || !currentPanel() || hero < 0 || row.ent < 0 || !Entities.IsValidEntity(hero) ||
          hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID()) ||
          (inStore ? !session || !Entities.IsAlive(hero) : Players.GetLocalPlayerPortraitUnit() !== hero) ||
          storeEntity(slot) !== row.ent) return false;
      // 仓库和战斗栏可交叉拖动。源格、目标格都必须保持起拖时的实体，避免刷新后误换。
      const before = [];
      for (let i = 0; i < (session ? 45 : 9); i++) before.push(storeEntity(i));
      const ghost = create("Image",root,"ItemDragIcon");
      picture(ghost,row.pic.wtdFile);
      callbacks.displayPanel = ghost;
      callbacks.offsetX = 26;
      callbacks.offsetY = 20;
      moving = undefined;
      itemDrag = {hero,slot,before,ghost,inStore,session};
      button.AddClass("ItemDragging");
      $.DispatchEvent("DOTAHideTextTooltip",button);
      return true;
    });
    function canDrop(ghost) {
      return itemDrag && itemDrag.ghost === ghost && itemDrag.slot !== slot && !itemDrag.dropped &&
        itemDrag.hero === hero && currentPanel() && (inStore || Players.GetLocalPlayerPortraitUnit() === hero) &&
        (!(inStore || itemDrag.inStore) || (readyStore() && !store.review && itemDrag.session === store)) &&
        itemDrag.before[slot] === row.ent && storeEntity(slot) === row.ent;
    }
    $.RegisterEventHandler("DragEnter", button, (_, ghost) => {
      if (!canDrop(ghost)) return false;
      button.AddClass("ItemDropTarget");
      itemDrag.over = button;
      return true;
    });
    $.RegisterEventHandler("DragLeave", button, () => {
      button.RemoveClass("ItemDropTarget");
      return true;
    });
    $.RegisterEventHandler("DragDrop", button, (_, ghost) => {
      if (!canDrop(ghost)) return false;
      itemDrag.dropped = true;
      if (inStore || itemDrag.inStore) {
        store.chosen = {i:itemDrag.slot,ent:itemDrag.before[itemDrag.slot]};
        transfer(slot);
      } else moveItem(itemDrag.slot,slot,itemDrag.before[itemDrag.slot],itemDrag.before[slot]);
      return true;
    });
    $.RegisterEventHandler("DragEnd", button, (_, ghost) => {
      if (!itemDrag || itemDrag.ghost !== ghost) return false;
      button.RemoveClass("ItemDragging");
      if (itemDrag.over) itemDrag.over.RemoveClass("ItemDropTarget");
      ghost.DeleteAsync(0);
      itemDrag = undefined;
      // 同一帧的松键不再触发使用物品或打开行囊。
      released = true;
      $.Schedule(0, () => { released = false; });
      return true;
    });
  }
  function chooseItem(i) {
    if (draggingItem()) return;
    messageUntil = 0;
    if (moving && i !== cell) moveItem(cell,i,moving,bagRows[i].ent);
    moving = undefined;
    cell = i;
  }
  function show(next) {
    const carry = tab === "Bag" && next === "Storage" ? cell : -1;
    if (store) {
      store = undefined;
      sendStore("close");
    }
    tab = next;
    if (tab !== "Keys") editingRune = false;
    moving = armed = undefined;
    messageUntil = 0;
    detailKey = "";
    for (const t of tabs) $("#Cmd" + t).SetHasClass("Selected", t === tab);
    $("#CmdSheet").visible = !!next;
    $("#CmdSheet").SetHasClass("StorageOpen", next === "Storage");
    $("#CmdSheet").SetHasClass("BagOpen", next === "Bag");
    $("#CmdStore").visible = next === "Storage";
    $("#CmdStoreTools").visible = next === "Storage";
    $("#CmdNote").visible = next !== "Storage";
    $("#CmdBagDrop").visible = next === "Bag";
    $("#CmdStatsPage").visible = next === "Stats";
    $("#CmdBagPage").visible = next === "Bag";
    if (!next) return;
    if (tab === "Storage") {
      store = {slots:{}, carried:{}, ready:false, moving:false};
      if (carry >= 0 && bagRows[carry].ent >= 0) store.chosen = {i:carry, ent:bagRows[carry].ent};
      requestStore();
    }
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
  function indexItems() {
    if (!indexed && cfg.wtdItems) {
      cfg.wtdItems.forEach(t => { items[t.key] = byId[t.id] = t; });
      indexed = true;
    }
  }
  function drawBag() {
    indexItems();
    bagStats.update(info);
    let occupied = 0;
    for (let i = 0; i < 9; i++) {
      const row = bagRows[i], ent = Entities.GetItemInSlot(hero, i);
      const key = ent >= 0 ? Abilities.GetAbilityName(ent) : "";
      const item = items[key], passive = ent < 0 || Abilities.IsPassive(ent);
      const entry = info.slots && info.slots[String(i)];
      const current = entry && Number(entry.ent) === ent ? entry : undefined;
      row.medalRank = current && current.medalRank !== undefined ? Number(current.medalRank) : -1;
      row.medalGift = row.medalRank >= 0 && Number(current.medalGift) === 1;
      row.quick = i >= 6 && row.medalRank < 0 && !!current && Number(current.quick) === 1;
      const active = current ? current.state : (i >= 6 ? "背包" : item ? "同步中" : passive ? "持有" : "可使用");
      const title = item ? item.name : (key ? $.Localize("#DOTA_Tooltip_ability_" + key) : "空位 " + (i + 1));
      const hotkey = i < 6 ? Game.GetKeybindForInventorySlot(i) : "", alt = runeHotkey(current);
      const rune = i >= 6 && current && current.rune && current.rune !== "passive";
      const locked = ["部位冲突","属性不足","暂时失效","等待复活"].indexOf(active) >= 0;
      if (i < 6 && key) occupied++;
      row.sub.SetHasClass("Warn", !!key && locked);
      row.sub.SetHasClass("Active", !!key && active === "生效中");
      const texture = item ? item.icon : key.replace(/^item_/, "");
      paint(row, ent, i === cell, texture ? "items/" + texture : "", title,
        key ? active + (alt ? " · " + alt : "") : (moving ? "移到此处" : i < 6 ? "主栏" : "背包"), ent >= 0 ? Items.GetCurrentCharges(ent) : 0);
      if (i === cell) {
        if (moving && moving !== ent) moving = undefined;
        $("#CmdBagDrop").enabled = !!current && Number(current.drop) === 1 && !moving && !quickWait && !bagDrop && Entities.IsAlive(hero);
        const meta = [];
        if (item && row.medalRank < 0) meta.push(item.id, item.quality || item.category, item.kind);
        if (current && current.detail) meta.push(current.detail);
        if (hotkey && row.medalRank < 0) meta.push("按键 " + hotkey);
        const medal = row.medalRank >= 0;
        detail(ent, title, key ? active : "", meta.join("  ·  ") + (medal ? "" : costs(ent, passive)),
          item ? item.desc : (key ? $.Localize("#DOTA_Tooltip_ability_" + key + "_Description") :
            "主栏有 6 格，背包有 3 格。选中一件物品，点击「移动到…」后再点目标格，可移动或交换物品。"),
          !moving && (medal ? active === "生效中" && (row.medalGift || row.medalRank < 15) && (i >= 6 || !Abilities.IsMuted(ent))
            : rune || row.quick || (i < 6 && !passive && !Abilities.IsMuted(ent))));
        if (rune && !moving && !cooldown(ent)) {
          label($("#CmdUseText"), current.rune === "self" ? "施放符石" : (alt ? "调整符石按键" : "绑定符石按键"));
        }
        if (medal && !cooldown(ent)) label($("#CmdUseText"), row.medalGift ? "领取补给" : row.medalRank >= 15 ? "已满级" : "强化勋章");
        if (row.quick && !moving && !cooldown(ent)) {
          const waiting = quickWait && quickWait.ent === ent;
          $("#CmdUse").enabled = !waiting && Entities.IsAlive(hero);
          label($("#CmdUseText"), waiting ? "使用中…" : item && item.id === "I0BH" ? "领取礼包" : "快捷使用");
        }
      }
    }
    label($("#CmdTitle"), "装备与道具");
    label($("#CmdNote"), "主栏 " + occupied + " / 6" + (Number(info.fit) === 1 ? "    测试试穿中" : ""));
    return moving ? "请选择目标格，再点原格可取消" : "左键拖动物品可移动或交换，单击查看详情";
  }
  // 主栏、随身背包与仓库分别占 0–5、6–8、9–44。仓库实体不一定对客户端可见。
  function sendStore(action, from = -1, to = -1, source = -1, target = -1, sale = {}) {
    const token = store ? store.token || 0 : 0;
    GameEvents.SendCustomGameEventToServer("wtd_storage", {action,from,to,source,target,hero,token,
      count:sale.count || 0,gold:sale.gold || 0,wood:sale.wood || 0});
  }
  function dropBagItem() {
    if (!currentPanel() || tab !== "Bag" || draggingItem() || !$("#CmdBagDrop").enabled ||
        hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID()) || !Entities.IsAlive(hero)) return;
    const ent = bagRows[cell].ent;
    if (ent < 0 || Entities.GetItemInSlot(hero,cell) !== ent) { notify("物品位置已变化，请重新选择"); return; }
    const ticket = bagDrop = {ent};
    sendStore("drop",cell,-1,ent);
    draw();
    $.Schedule(3, () => {
      if (!currentPanel() || bagDrop !== ticket) return;
      bagDrop = undefined;
      if (tab === "Bag") { send("open"); notify("请核对行囊和脚下的物品"); draw(); }
    });
  }
  function requestStore() {
    const session = store;
    sendStore("open");
    $.Schedule(3, () => {
      if (currentPanel() && store === session && !session.ready) notify("仓库尚未同步，请关闭后重新打开");
    });
  }
  function storeEntity(i) {
    if (i < 9) return Entities.GetItemInSlot(hero,i);
    const entry = store.slots[i], n = entry ? Number(entry.ent) : -1;
    return n >= 0 ? n : -1;
  }
  function storeName(i) {
    return i >= 9 ? "仓库 " + (i-8) : i >= 6 ? "背包 " + (i-5) : "主栏 " + (i+1);
  }
  function room(first, end) {
    for (let i = first; i < end; i++) if (storeEntity(i) < 0) return true;
    return false;
  }
  function readyStore() {
    return currentPanel() && tab === "Storage" && store && store.ready && !store.pending &&
      hero === Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID()) && Entities.IsValidEntity(hero);
  }
  function submitStore(action, from, to, source, target, sale) {
    if (!readyStore() || Date.now() < (store.next || 0) || !Entities.IsAlive(hero)) return;
    const ticket = store.pending = {action};
    store.next = Date.now()+200;
    store.chosen = store.review = undefined;
    store.moving = false;
    messageUntil = 0;
    draw();
    sendStore(action,from,to,source,target,sale);
    $.Schedule(3, () => {
      if (!currentPanel() || !store || store.pending !== ticket) return;
      store.pending = undefined;
      store.ready = false;
      notify("未收到回执，正在核对库存");
      requestStore();
    });
  }
  function transfer(to) {
    if (!readyStore() || store.review || !store.chosen || Date.now() < (store.next || 0)) return;
    const {i,ent} = store.chosen;
    if (to === i || (to === -1 && i >= 9) || (to < -1 && i < 9)) return;
    if (!Entities.IsAlive(hero)) { notify("请在英雄复活后存取物品"); return; }
    const target = to < 0 ? -1 : storeRows[to].ent;
    if (ent < 0 || storeEntity(i) !== ent || (to >= 0 && storeEntity(to) !== target)) {
      store.chosen = undefined;
      store.moving = false;
      notify("物品位置已变化，请重新选择");
      draw();
      return;
    }
    if (to === -1 && !room(9,45)) { notify("仓库已满，可用「移动或交换」替换已有物品"); return; }
    if (to === -2 && !room(0,6)) { notify("主栏已满，请取到背包或与主栏物品交换"); return; }
    if (to === -3 && !room(6,9)) { notify("随身背包已满，请取到主栏或指定交换位置"); return; }
    submitStore("move",i,to,ent,target);
  }
  function saleValue(gold,wood) {
    return [gold ? gold + " 金" : "",wood ? wood + " 木" : ""].filter(Boolean).join(" + ");
  }
  function singleStoreAction(action) {
    if (!readyStore() || !store.chosen || store.review || store.moving || draggingItem()) return;
    const {i,ent} = store.chosen, row = storeRows[i];
    if (ent < 0 || row.ent !== ent || storeEntity(i) !== ent) { notify("物品位置已变化，请重新选择"); return; }
    if (action === "drop" && row.drop) submitStore("drop",i,-1,ent);
    if (action === "sell" && row.value) submitStore("sell",i,-1,ent,-1,{count:1,gold:row.gold,wood:row.wood});
  }
  // 批量出售只处理仓库内的装备。确认页锁定同一批次、件数和金额，物品有变化就重新预览。
  function reviewSale() {
    if (!readyStore() || draggingItem() || store.review || !Entities.IsAlive(hero)) return;
    const sale = {token:store.token,count:0,gold:0,wood:0}, names = [];
    for (let i = 9; i < 45; i++) {
      const row = storeRows[i];
      if (!row.value) continue;
      names.push(row.name);
      sale.count++;
      sale.gold += row.gold;
      sale.wood += row.wood;
    }
    if (!sale.count) return;
    sale.list = names.join("、");
    store.review = sale;
    store.moving = false;
    messageUntil = 0;
    draw();
  }
  function chooseStore(i, fast) {
    if (!readyStore() || store.review || draggingItem() || Date.now() < (store.next || 0)) return;
    messageUntil = 0;
    const row = storeRows[i], previous = store.chosen;
    if (row.ent !== storeEntity(i)) {
      store.chosen = undefined;
      store.moving = false;
      notify("物品位置已变化，请重新选择");
    } else if (fast && row.ent >= 0) {
      store.chosen = {i,ent:row.ent};
      store.moving = false;
      if (i >= 9 && !room(0,9)) notify("主栏和随身背包均已满，可用「移动或交换」换位");
      else transfer(i < 9 ? -1 : room(0,6) ? -2 : -3);
    } else if (previous && previous.i === i) {
      store.chosen = undefined;
      store.moving = false;
    } else if (previous && !fast && (store.moving || row.ent < 0)) {
      transfer(i);
    } else if (row.ent >= 0) {
      store.chosen = {i,ent:row.ent};
    }
    draw();
  }
  function makeStoreCell(i) {
    const btn = create("Button", $(i < 6 ? "#CmdCarryMain" : i < 9 ? "#CmdCarryPack" : "#CmdVault"), "StoreCell");
    btn.AddClass(i < 9 ? "Carried" : "Stored");
    const row = {btn,ent:-1,index:create("Label",btn,"StoreIndex"),pic:create("Image",btn,"StoreImage"),
      count:create("Label",btn,"CmdCount"),caption:i < 9 ? create("Label",btn,"StoreCaption") : undefined};
    bindItemDrag(btn,row,i,true);
    label(row.index, String(i < 6 ? i+1 : i < 9 ? i-5 : i-8));
    btn.SetPanelEvent("onactivate", () => chooseStore(i,false));
    btn.SetPanelEvent("oncontextmenu", () => chooseStore(i,true));
    btn.SetPanelEvent("onmouseover", () => {
      if (store && row.ent >= 0 && !draggingItem()) $.DispatchEvent("DOTAShowTextTooltip",btn,row.tip);
    });
    btn.SetPanelEvent("onmouseout", () => $.DispatchEvent("DOTAHideTextTooltip",btn));
    return row;
  }
  function drawStore() {
    indexItems();
    let used = 0, main = 0, pack = 0, sellable = 0;
    if (store.chosen && store.chosen.ent !== storeEntity(store.chosen.i)) {
      store.chosen = undefined;
      store.moving = false;
    }
    if (store.review && (store.review.token !== store.token || !Entities.IsAlive(hero))) {
      store.review = undefined;
      notify("出售已取消，请重新核对装备");
    }
    const choice = store.chosen, review = store.review;
    const active = store.ready && !store.pending && !review && Entities.IsAlive(hero);
    for (let i = 0; i < 45; i++) {
      const row = storeRows[i], ent = storeEntity(i), present = ent >= 0;
      const snapshot = i < 9 ? store.carried[i] : store.slots[i];
      const entry = present && snapshot && Number(snapshot.ent) === ent ? snapshot : undefined;
      const key = i < 9 && present ? Abilities.GetAbilityName(ent) : "";
      const item = i < 9 ? items[key] : entry && byId[entry.id];
      const carried = i < 9 && info.slots && info.slots[i];
      const detail = (carried && Number(carried.ent) === ent && carried.detail) || (entry && entry.detail) || "";
      const count = !present ? 0 : i < 9 ? Items.GetCurrentCharges(ent) : Number(entry.count || 0);
      const icon = item ? item.icon : key.replace(/^item_/, "");
      const title = item ? item.name : key ? $.Localize("#DOTA_Tooltip_ability_" + key) : "物品";
      if (present) { if (i < 6) main++; else if (i < 9) pack++; else used++; }
      row.ent = ent;
      row.name = title;
      row.drop = i < 9 && !!entry && Number(entry.drop) === 1;
      row.gold = entry ? Number(entry.price) || 0 : 0;
      row.wood = entry ? Number(entry.wood) || 0 : 0;
      row.value = saleValue(row.gold,row.wood);
      if (i >= 9 && row.value) sellable++;
      row.desc = [detail,item && item.desc].filter(Boolean).join("\n");
      row.tip = title + "  ·  " + storeName(i) + (count > 0 ? " ×" + count : "") +
        (detail ? "\n" + detail : "") + (i >= 9 ? "\n存放期间不生效" : "") +
        (row.value ? "\n售价  " + row.value : "\n不可出售");
      row.btn.enabled = !!itemDrag || (store.ready && !store.pending && !review);
      row.btn.SetHasClass("Selected",review ? i >= 9 && !!row.value : !!choice && choice.i === i);
      row.btn.SetHasClass("Empty",!present);
      row.btn.SetHasClass("Target",!review && !!choice && choice.i !== i && (store.moving || !present));
      row.index.visible = !present || !icon;
      picture(row.pic,present && icon ? "items/" + icon : "");
      if (row.caption) label(row.caption,present ? title : "");
      row.count.visible = count > 0;
      if (count > 0) label(row.count,String(count));
    }
    label($("#CmdTitle"), store.ready ? "个人仓库    " + used + " / 36" : "个人仓库    同步中…");
    label($("#CmdCarryTitle"), "主栏    " + main + " / 6");
    label($("#CmdPackTitle"), "随身背包    " + pack + " / 3");
    const picked = choice && storeRows[choice.i];
    $("#CmdStoreActions").visible = !review;
    $("#CmdSellReview").visible = !!review;
    if (review) {
      label($("#CmdStoreName"), "出售仓库中的 " + review.count + " 件装备？");
      label($("#CmdStoreDescription"), review.list);
      label($("#CmdSellTotal"), "可得  " + saleValue(review.gold,review.wood));
    } else {
      label($("#CmdStoreName"), picked ? picked.name + "    ·    " + storeName(choice.i) : "存取与整理");
      label($("#CmdStoreDescription"), picked ? picked.desc || "这件物品没有额外说明。" :
        "一键存入会收起主栏和随身背包的物品。取出时优先放入主栏，格满即停。\n仓库里的物品不生效。批量出售只处理仓库中的可售装备。");
    }
    const key = "Storage/" + (review ? "sale" : choice ? choice.ent : "");
    if (key !== detailKey) { detailKey = key; $("#CmdStoreScroll").ScrollToTop(); }
    $("#CmdDepositAll").enabled = active && main + pack > 0 && used < 36;
    $("#CmdWithdrawAll").enabled = active && used > 0 && main + pack < 9;
    $("#CmdSellAll").enabled = active && sellable > 0;
    const can = !!choice && active;
    $("#CmdDeposit").enabled = can && choice.i < 9;
    $("#CmdTakeMain").enabled = $("#CmdTakePack").enabled = can && choice.i >= 9;
    $("#CmdRelocate").enabled = can;
    $("#CmdSell").enabled = can && !store.moving && !!picked.value;
    $("#CmdStoreDrop").enabled = can && !store.moving && picked.drop;
    label($("#CmdSellText"), picked ? (picked.value ? "出售 " + picked.value : "不可出售") : "出售");
    label($("#CmdRelocateText"), store.moving ? "取消移动" : "移动或交换");
    if (!store.ready) return "正在读取个人仓库…";
    if (store.pending) return "正在核对物品位置…";
    if (!Entities.IsAlive(hero)) return "复活后可存取物品";
    if (review) return "只出售金框内的仓库装备，保留主栏和随身背包里的物品。";
    if (store.moving) return "请点击目标格，点击原格可取消";
    return picked ? "物品存入仓库后暂时失效。选中主栏或随身背包中的物品，可丢在脚下。" :
      "选中单件装备可直接出售。按住左键拖到空格或另一件物品上即可移动或交换。";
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
      const lesson = locked(ent);
      const state = lesson ? lesson.text : mode + costs(ent, passive);
      const keys = key + (alt ? " / " + alt : "");
      paint(rows[i], ent, !editingRune && spell === i, "spellicons/" + (fire && s[7] ? s[7] : s[6]), s[1], editing ?
        (armed && armed.i === i ? "已选中，点另一行交换位置" : (passive ? "被动  ·  可交换位置" : alt ? "副键 " + alt : "可设置额外快捷键")) :
        state, 0, keys);
      if (spell === i && !editing) detail(ent, s[1], lesson ? "未学习" : passive ? "常驻" : keys, state, s[2], !passive && !lesson);
    }
    label($("#CmdTitle"), editing ? "技能与按键" : "英雄战技");
    label($("#CmdNote"), editing ? "依次点击两个英雄技能交换位置" : "点击技能查看详情");
    if (!editing) return "施放时请选中英雄，指向型技能需在战场上选取目标";
    indexItems();
    const rune = activeRune(), item = rune && items[Abilities.GetAbilityName(rune.ent)];
    const hint = !rune ? "可提前绑定，自动跟随生效的符石" :
      rune.mode === "passive" ? "当前符石只有被动，换符石后沿用此键" :
      (rune.i >= 6 ? "随身背包  ·  冷却速度减半" : "主栏") + "  ·  " +
      (rune.mode === "point" ? "指向地面按键施放" : rune.mode === "enemy" ? "指向敌人按键施放" : "按键直接施放");
    paint(runeRow, rune ? rune.ent : -1, editingRune, "items/" + (item ? item.icon : "bloodstone"),
      "符石技能" + (item ? "  ·  " + item.name.replace(/^符石：/, "") : ""), hint, 0, shortcut(runeKey));
    runeRow.button.SetHasClass("Empty", false);
    const s = binding();
    if (!s) return "正在同步技能栏";
    const passive = s.passive, alt = shortcut(s.name);
    label($("#CmdKeyInfo"), s.title + (passive ? " 为被动技能，仅支持交换位置。" :
      "  ·  " + (alt ? "当前副键 " + alt : "选择亮起的按键作为副键") + "。灰色键已占用，副键仅本局有效。"));
    for (const row of letters) {
      row.button.enabled = !passive && !reserved[row.k] && (!extra[row.k] || row.k === alt);
      row.button.SetHasClass("Selected", row.k === alt);
    }
    $("#CmdUnbind").enabled = !!alt;
    return editingRune ? "符石键跟随当前生效的符石，主栏和随身背包均可使用" :
      armed ? "点另一个英雄技能交换位置，再点选中行取消" : "沿用当前 Dota 技能栏键位，恢复默认会清除本局副键";
  }
  function drawStats() {
    heroStats.update(info);
    label($("#CmdTitle"),"英雄属性");
    label($("#CmdNote"),"白字为基础，绿字为加成，红字为减益");
    label($("#CmdStatCombat"),heroStats.combat());
    return Number(info.vip) === 1 ? "本局 VIP · 击杀经验 +30%  ·  击杀金币 +20%  ·  复活缩短 3 秒" :
      "攻击按平均值显示，装备、技能与临时效果均计入合计。";
  }
  function draw() {
    if (!tab || !data || hero < 0) return;
    const basic = guide.update(data,tab === "Skills",info);
    $("#CmdSpellRows").visible = tab === "Skills" && basic;
    $("#CmdDetail").visible = tab === "Bag" || (tab === "Skills" && basic);
    $("#CmdPortrait").SetHasClass("SquarePortrait",data.portrait.indexOf("npc_dota_hero_") !== 0);
    picture($("#CmdPortrait"), "heroes/" + (data.portrait || "npc_dota_hero_" + data.base));
    label($("#CmdHero"), (Number(info.job) ? data.promotion : data.name) + "   Lv." + Entities.GetLevel(hero) + " · " + (info.rebirth || 0) + " 转");
    label($("#CmdHeroSub"), (Number(info.vip) === 1 ? "VIP  ·  " : "") + data.group + "  ·  " + ({力:"力量",敏:"敏捷",智:"智力"})[data.stat] + "  ·  射程 " + Entities.GetAttackRange(hero));
    label($("#CmdWood"), "木材  " + (info.wood || 0));
    label($("#CmdSeed"), "种子  " + (info.seed || 0));
    const hint = tab === "Stats" ? drawStats() : tab === "Storage" ? drawStore() : tab === "Bag" ? drawBag() : tab === "Skills" && !basic ?
      (info.task || "滚动查看解锁条件与效果。") : drawSkills();
    if (Date.now() >= messageUntil) label($("#CmdMessage"), hint);
  }
  const hud = WtdBattleHud({execute, picture, skillAt, shortcut, runeHotkey, mainKey, costs, locked, toggle:toggleAuto,
    bindItemDrag, draggingItem,
    stats:() => show(tab === "Stats" ? "" : "Stats"),
    bag:i => { cell = i; show("Bag"); }});
  // 换体时选将表、英雄实体、背包消息可能先后到达。操作和接收面板数据前也核对一次。
  function syncHero() {
    const pid = Game.GetLocalPlayerID();
    const h = Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS) && pid >= 0 ?
      Players.GetPlayerHeroEntityIndex(pid) : -1;
    const pick = h >= 0 && CustomNetTables.GetTableValue("wtd_selection", String(pid));
    if (h !== hero || (!data && h >= 0) || (pick && data && pick.id !== data.id)) {
      if (tab) show("");
      hero = h;
      quickWait = bagDrop = undefined;
      lastOpen = 0;
      spell = cell = 0;
      // 选将表晚于新实体的首份属性抵达时，继续显示已经匹配的资料。
      if (Number(info.hero) !== h) info = {};
      data = h >= 0 && pick && pick.id === "U006" ? WTD_INHERITED : h >= 0 && WTD_CATALOG.find(t => (pick ? t.id === pick.id : "npc_dota_hero_" + t.base === Entities.GetUnitName(h)));
      $("#Command").visible = !!data;
    }
  }
  function tick() {
    if (!currentPanel()) return;
    syncHero();
    if (data && data.id === "U006" && slots.some((_,i) => !!skillAt(i))) {
      for (const k in extra) if (extra[k] !== runeKey && !data.skills.some(s => s[0] === extra[k])) delete extra[k];
    }
    if (data && Date.now() - lastOpen > 20000) {
      send("open");
      lastOpen = Date.now();
      if (tab === "Keys") scanKeys();
    }
    if (quickWait && (Entities.GetItemInSlot(hero,quickWait.cell) !== quickWait.ent ||
        Items.GetCurrentCharges(quickWait.ent) !== quickWait.count || cooldown(quickWait.ent))) quickWait = undefined;
    hud(hero,data,info);
    if (tab) draw();
    $.Schedule(data ? 0.12 : 0.45, tick);
  }

  for (const key of ["CmdOrder","CmdBelt","CmdKeyboard","CmdSpellRows","CmdReserve","CmdVault","CmdCarryMain","CmdCarryPack"]) $("#" + key).RemoveAndDeleteChildren();
  for (let i = 0; i < 4; i++) {
    skillRows.push(makeRow("#CmdSpellRows", false, i, chooseSpell));
    orderRows.push(makeRow("#CmdOrder", false, i, chooseOrder));
  }
  const runeRow = makeRow("#CmdOrder", false, 4, chooseRune);
  for (let i = 0; i < 9; i++) {
    const row = makeRow(i < 6 ? "#CmdBelt" : "#CmdReserve", true, i, chooseItem);
    bindItemDrag(row.button,row,i);
    bagRows.push(row);
  }
  for (let i = 0; i < 45; i++) storeRows.push(makeStoreCell(i));
  for (const k of "1234567890QWERTYUIOPASDFGHJKLZXCVBNM".split("")) {
    const button = create("Button", $("#CmdKeyboard"), "CmdLetter");
    create("Label", button, "CmdLetterText").text = k;
    button.SetPanelEvent("onactivate", () => bind(k));
    letters.push({button,k});
  }
  for (const t of tabs) $("#Cmd" + t).SetPanelEvent("onactivate", () => {
    syncHero();
    show(tab === t ? "" : t);
  });
  $("#CmdClose").SetPanelEvent("onactivate", () => show(""));
  $("#CmdBagProfile").SetPanelEvent("onactivate", () => show("Stats"));
  $("#CmdToBag").SetPanelEvent("onactivate", () => show("Bag"));
  $("#CmdSheet").SetPanelEvent("oncancel", () => show(""));
  $("#CmdDeposit").SetPanelEvent("onactivate", () => transfer(-1));
  $("#CmdTakeMain").SetPanelEvent("onactivate", () => transfer(-2));
  $("#CmdTakePack").SetPanelEvent("onactivate", () => transfer(-3));
  $("#CmdBagDrop").SetPanelEvent("onactivate", dropBagItem);
  $("#CmdStoreDrop").SetPanelEvent("onactivate", () => singleStoreAction("drop"));
  $("#CmdSell").SetPanelEvent("onactivate", () => singleStoreAction("sell"));
  $("#CmdSellAll").SetPanelEvent("onactivate", reviewSale);
  $("#CmdSellCancel").SetPanelEvent("onactivate", () => {
    if (!store) return;
    store.review = undefined;
    draw();
  });
  $("#CmdSellConfirm").SetPanelEvent("onactivate", () => {
    if (!readyStore() || !store.review || store.token !== store.review.token) return;
    submitStore("sell_all",-1,-1,-1,-1,store.review);
  });
  for (const [id,action] of [["#CmdDepositAll","deposit_all"],["#CmdWithdrawAll","withdraw_all"]]) {
    $(id).SetPanelEvent("onactivate", () => {
      if (readyStore() && $(id).enabled && !store.review && !draggingItem()) submitStore(action);
    });
  }
  $("#CmdRelocate").SetPanelEvent("onactivate", () => {
    if (!readyStore() || !store.chosen || store.review) return;
    store.moving = !store.moving;
    messageUntil = 0;
    draw();
  });
  $("#CmdEdit").SetPanelEvent("onactivate", () => {
    if (tab === "Skills") { show("Keys"); return; }
    if (tab !== "Bag") return;
    moving = moving ? undefined : bagRows[cell].ent;
    messageUntil = 0;
    draw();
  });
  $("#CmdUse").SetPanelEvent("onactivate", () => {
    if ((tab !== "Bag" && tab !== "Skills") || !$("#CmdUse").enabled || !Entities.IsAlive(hero)) return;
    const bag = tab === "Bag";
    const ent = bag ? bagRows[cell].ent : skillRows[spell].ent;
    if (ent !== (bag ? Entities.GetItemInSlot(hero, cell) : Entities.GetAbility(hero, slots[spell]))) return;
    if (bag && bagRows[cell].medalRank >= 0) {
      GameEvents.SendCustomGameEventToServer("wtd_panel", {
        action:bagRows[cell].medalGift ? "medalGift" : "medal", from:cell, to:bagRows[cell].medalRank, source:ent, target:hero
      });
      return;
    }
    if (bag && cell >= 6) {
      const rune = activeRune();
      if (rune && rune.i === cell && rune.mode !== "passive" && !moving) {
        if (rune.mode === "self") return castRune(rune);
        chooseRune();
        show("Keys");
        return;
      }
      if (!bagRows[cell].quick || moving || quickWait || cooldown(ent) || Date.now()-lastQuick < 250 ||
          hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID())) return;
      const ticket = quickWait = {ent,cell,count:Items.GetCurrentCharges(ent) || 0};
      lastQuick = Date.now();
      GameEvents.SendCustomGameEventToServer("wtd_panel", {
        action:"quick", from:cell, to:ticket.count, source:ent, target:hero
      });
      draw();
      $.Schedule(3, () => {
        if (!currentPanel() || quickWait !== ticket) return;
        quickWait = undefined;
        if (tab === "Bag") { send("open"); notify("请核对物品数量与使用结果"); draw(); }
      });
      return;
    }
    execute(ent);
  });
  $("#CmdUnbind").SetPanelEvent("onactivate", () => {
    const s = binding();
    if (s && shortcut(s.name)) bind(shortcut(s.name));
  });
  $("#CmdReset").SetPanelEvent("onactivate", () => {
    armed = undefined;
    send("reset");
  });
  GameEvents.Subscribe("dota_player_update_selected_unit", () => {
    if (currentPanel() && hero > 0 && Players.GetLocalPlayerPortraitUnit() === hero &&
        Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID()) === hero)
      GameEvents.SendCustomGameEventToServer("wtd_voice_select",{id:""});
  });
  GameEvents.Subscribe("wtd_storage_info", e => {
    if (!currentPanel() || Number(e.hero) !== hero || hero !== Players.GetPlayerHeroEntityIndex(Game.GetLocalPlayerID())) return;
    if (e.action === "drop" && bagDrop) {
      bagDrop = undefined;
      if (tab === "Bag") { notify(e.message); draw(); }
    }
    if (tab !== "Storage" || !store) return;
    store.slots = e.slots || {};
    store.carried = e.carried || {};
    store.token = Number(e.token);
    store.ready = true;
    // 定时刷新可更新格子，但只有服务端的操作回执才能解除提交锁。
    if (store.pending && e.action === store.pending.action) store.pending = undefined;
    if (e.message) notify(e.message);
    draw();
  });
  GameEvents.Subscribe("wtd_panel_info", e => {
    if (!currentPanel()) return;
    if (Number(e.hero) !== hero) syncHero();
    if (Number(e.hero) !== hero) return;
    info = e;
    hud(hero,data,info);
    if (tab) draw();
  });
  GameEvents.Subscribe("wtd_panel_result", e => {
    if (!currentPanel()) return;
    if (Number(e.reset) === 1) { for (const k in extra) delete extra[k]; spell = 0; editingRune = false; }
    notify(e.message);
    draw();
  });
  GameEvents.Subscribe("wtd_item_result", e => {
    if (!currentPanel() || !quickWait || Number(e.quickEnt) !== quickWait.ent) return;
    quickWait = undefined;
    if (tab === "Bag" && e.message) { notify(e.message); draw(); }
  });
  tick();
})();
