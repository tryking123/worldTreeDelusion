"use strict";
(function () {
  const cfg = GameUI.CustomUIConfig(), root = $.GetContextPanel();
  const generation = cfg.wtdSaveGeneration = (cfg.wtdSaveGeneration || 0) + 1;
  const current = () => generation === cfg.wtdSaveGeneration && root.IsValid();
  const card = $("#SaveCard"), entry = $("#SaveCode"), toggle = $("#EastSaveToggle");
  const yes = $("#SaveYes"), no = $("#SaveNo"), copy = $("#SaveCopy");
  toggle.visible = card.visible = false;
  cfg.wtdSaveTyping = () => current() && card.visible && entry.visible && entry.BHasKeyFocus();
  let ready = false, pending, code = "";
  const note = "选择「不保存」可以继续游戏，稍后可从右侧任务栏重新打开。";
  const tip = "请把完整存档码粘贴到自己的笔记中保存。码中含账号编号，请勿公开分享。";

  // WTD1 用固定 12 位 LZW 压缩重复的物品和字段名，每个字典编号写成两个可复制字符。
  // CRC32 只检查复制是否完整。校验对象是压缩前的 UTF-8 字节。
  function encode(json) {
    const bytes = encodeURIComponent(json).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const dictionary = Object.create(null);
    let next = 256, prefix = -1, crc = -1, payload = "";
    function emit(n) { payload += alphabet[n >> 6] + alphabet[n & 63]; }
    for (let i = 0; i < bytes.length; ++i) {
      const b = bytes.charCodeAt(i);
      crc ^= b;
      for (let bit = 0; bit < 8; ++bit) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      if (prefix < 0) { prefix = b; continue; }
      const key = prefix * 256 + b;
      if (dictionary[key] !== undefined) {
        prefix = dictionary[key];
      } else {
        emit(prefix);
        if (next < 4096) dictionary[key] = next++;
        prefix = b;
      }
    }
    emit(prefix);
    return "WTD1." + payload + "." + ("00000000" + ((~crc) >>> 0).toString(16)).slice(-8);
  }

  function display(title, description, hint, confirm) {
    $("#SaveTitle").text = title;
    $("#SaveDescription").text = description;
    $("#SaveHint").text = hint;
    const showCode = !!code && !pending;
    $("#SaveNoLabel").text = pending ? "取消" : showCode ? "关闭" : "不保存";
    $("#SaveYesLabel").text = confirm;
    yes.enabled = !pending;
    yes.SetHasClass("Primary", !showCode);
    entry.visible = copy.visible = $("#SaveSummary").visible = showCode;
    card.visible = true;
  }
  function close() {
    if (entry.BHasKeyFocus()) $.DispatchEvent("DropInputFocus");
    pending = undefined;
    card.visible = false;
  }
  function showCode() {
    display("东卷存档码", "共 " + code.length + " 个字符。点击「一键复制」后，请在离开对局前自行保管。", tip, "重新生成");
    select();
  }
  function open() {
    if (!ready || pending) return;
    if (code) return showCode();
    display("荆州守成", "要为当前英雄生成存档码吗？等级、技能、装备、仓库和剧情进度都会保留。", note, "保存");
  }
  function failed(reason) {
    pending = undefined;
    display("生成失败", reason, code ? "下方仍是上次的存档码，可以继续复制。" : note, "重试");
    if (code) select();
  }
  function select() {
    entry.text = code;
    entry.SetFocus();
    entry.SelectAll();
  }
  function copyCode() {
    if (!code || pending || !card.visible) return;
    // 文本框允许手动选择。复制前还原原码，防止误输入或只选中了一部分。
    select();
    try {
      $.DispatchEvent("TextEntryCopyToClipboard", entry);
      $("#SaveHint").text = "已复制完整存档码。请粘贴到自己的笔记中保存，离开对局后无法再次查看。";
    } catch (err) {
      $("#SaveHint").text = "已全选，请按 Ctrl+C 复制，再粘贴到自己的笔记中保存。";
    }
  }

  function finish(raw) {
    const s = JSON.parse(raw);
    if (s.format !== "wtd.east" || s.version !== 1 || s.map !== "wtd_east" ||
        s.player.hero.id !== s.heroId || s.player.hero.level !== s.level) throw new Error("invalid snapshot");
    s.player.preferences = {extraKeys: Object.assign({}, cfg.wtdExtraKeys || {})};
    s.savedAt = new Date().toISOString();
    const next = encode(JSON.stringify(s));
    entry.SetMaxChars(Math.max(next.length, code.length) + 1);
    entry.text = next;
    if (entry.text !== next) throw new Error("truncated code");
    code = next;
    $("#SaveSummary").text = s.heroId + "　·　" + s.level + " 级　·　难度 " + s.difficulty +
      "　·　" + s.player.resources.gold + " 金　·　" + Object.keys(s.player.items).length + " 件物品";
    showCode();
  }
  function request() {
    if (!ready || pending) return;
    close();
    const id = cfg.wtdSaveRequest = (cfg.wtdSaveRequest || 0) + 1;
    pending = {id, parts: [], received: 0};
    display("正在生成存档码", "正在读取你的英雄和随身物品…", "取消后可以重新生成。", "请稍候");
    GameEvents.SendCustomGameEventToServer("wtd_east_save", {request: id});
    $.Schedule(8, () => {
      if (current() && pending && pending.id === id) failed("未收到完整存档，请检查连接后重试。");
    });
  }
  GameEvents.Subscribe("wtd_east_part", e => {
    if (!current() || !pending || Number(e.request) !== pending.id) return;
    const i = Number(e.index), n = Number(e.count);
    if (n === 0) return failed(e.text);
    if (!Number.isInteger(n) || n < 1 || n > 48 || !Number.isInteger(i) || i < 0 || i >= n ||
        (pending.count && pending.count !== n) || typeof e.text !== "string") return failed("存档分段无效。");
    if (pending.parts[i] !== undefined) return;
    pending.count = n;
    pending.parts[i] = e.text;
    if (++pending.received !== n) return;
    const raw = pending.parts.join("");
    pending = undefined;
    try { finish(raw); } catch (err) { failed("存档内容不完整，无法生成存档码。"); }
  });
  GameEvents.Subscribe("wtd_east_state", e => {
    if (!current()) return;
    ready = Number(e.saveReady) === 1;
    toggle.visible = ready;
    if (!ready) { if (pending || card.visible) close(); return; }
    if (cfg.wtdSavePrompted) return;
    cfg.wtdSavePrompted = true;
    open();
  });
  toggle.SetPanelEvent("onactivate", open);
  yes.SetPanelEvent("onactivate", request);
  no.SetPanelEvent("onactivate", close);
  copy.SetPanelEvent("onactivate", copyCode);
})();
