"use strict";
(function () {
  const root = $.GetContextPanel(), search = $("#HeroSearch"), scene = $("#HeroScene");
  const guide = WtdSkillGuide($("#GuideTabs"),$("#GuideRows"),basic => { $("#Skills").visible = basic; });
  const groups = ["全部","常规","口令","积分","专属","限定"];
  const attr = {"力":"力量","敏":"敏捷","智":"智力"};
  const kind = {passive:"被动",point:"地点",enemy:"敌方",self:"自身",both:"单位",ally:"友方",auto:"右键切换"};
  const aliases = {skeleton_king:"wraith king",windrunner:"windranger",necrolyte:"necrophos",
    obsidian_destroyer:"outworld destroyer outworld devourer",shredder:"timbersaw"};
  const size = 20, tabs = [], cards = [], skillRows = [], slots = [], heroes = {}, index = {};
  let group = "全部", page = 0, chosen, rows = [], locked = false, pending = false, expired = false;
  let model = "", loaded = false, viewMode = 0, generation = 0, failed = false, actor;
  let pauseRequest, paused = false;
  const table = key => CustomNetTables.GetTableValue("wtd_selection", String(key));
  const blocked = () => locked || pending || expired;
  const normalize = s => s.toLowerCase().replace(/[\s_·'-]/g,"");
  const reach = h => h.range > 200 ? "远程" : "近战";
  WTD_CATALOG.forEach(h => {
    heroes[h.id] = h;
    index[h.id] = normalize([h.name,h.id,attr[h.stat],reach(h),h.promotion,h.group,h.starter || "",h.skills.map(s=>s[1]).join("|"),h.extras.map(s=>s.name).join("|"),
      "npc_dota_hero_"+h.base,aliases[h.base] || ""].join("|"));
  });
  function make(tag,parent,cls,text) {
    const el = $.CreatePanel(tag,parent,"");
    if (cls) el.AddClass(cls);
    if (text) el.text = text;
    if (tag !== "Button") el.hittest = false;
    return el;
  }
  function portrait(panel,hero) {
    panel.SetImage("file://{images}/heroes/"+(hero.portrait || "npc_dota_hero_"+hero.base)+".png");
    if (panel.style) panel.style.washColor = hero.portrait && hero.portrait.indexOf("wtd_") === 0 ? "#ffffff" : hero.tint || "#ffffff";
  }
  // SetUnit 会切到单位头像镜头。全身预览须在创建场景时就指定单位，切换前销毁旧场景。
  function view() {
    const ready = viewMode !== 2 && loaded && !failed;
    $("#Stage").SetHasClass("ModelReady",ready);
    scene.hittest = ready;
    $("#SwitchText").text = failed ? "重试模型" : ["查看近景","查看头像","查看全身"][viewMode];
    $("#SceneHint").text = ready ? (viewMode === 0 ? "全身    ·    拖动旋转" : "近景    ·    拖动旋转") :
      viewMode === 2 ? "英雄头像" : failed ? "模型暂不可用" : "模型载入中…";
  }
  function preview() {
    const token = ++generation, h = chosen;
    const key = h.id + "/" + viewMode;
    failed = false;
    if (model === key && loaded) { view(); return; }
    loaded = false;
    view();
    if (viewMode === 2) { scene.RemoveAndDeleteChildren(); actor = undefined; model = ""; return; }
    $.Schedule(0.14,() => {
      if (!root.IsValid() || token !== generation) return;
      scene.RemoveAndDeleteChildren();
      model = key;
      function ready() {
        if (!root.IsValid() || token !== generation || key !== model) return;
        loaded = true;
        failed = false;
        view();
      }
      try {
        actor = $.CreatePanelWithProperties("DOTAScenePanel",scene,"",{
          unit:h.scene,environment:"full_body","pin-fov":"horizontal",drawbackground:"false",
          allowrotation:"true",antialias:"true",particleonly:"false",light:"light_hero",renderdeferred:"false"
        });
        actor.style.width = "100%";
        actor.style.height = "100%";
        actor.style.washColor = h.tint || "#ffffff";
        if ($.RegisterEventHandler) $.RegisterEventHandler("DOTAScenePanelSceneLoaded",actor,ready);
        if (viewMode === 1) actor.SetUnit(h.scene,"full_body",false);
      } catch (error) {
        failed = true;
        view();
        return;
      }
      $.Schedule(0.85,() => {
        if (!root.IsValid() || token !== generation || loaded) return;
        if (actor && actor.BReadyForDisplay && actor.BReadyForDisplay()) ready();
        else { failed = true; view(); }
      });
    });
  }
  $("#SwitchView").SetPanelEvent("onactivate",() => {
    if (!failed) viewMode = (viewMode + 1) % 3;
    preview();
  });
  function controls() {
    const frozen = blocked(), empty = !rows.length;
    $("#Empty").visible = empty;
    $("#Window").SetHasClass("NoResults",empty);
    $("#Prev").enabled = $("#Next").enabled = !frozen && rows.length > size;
    tabs.forEach(el => el.enabled = !frozen);
    cards.forEach(c => c.el.enabled = !frozen);
    search.enabled = $("#ResetSearch").enabled = !frozen;
    $("#Confirm").enabled = !frozen && !empty;
    $("#ConfirmText").text = empty ? "暂无匹配英雄" :
      (locked ? "已锁定    " : pending ? "正在确认    " : expired ? "选将结束" : "确认出战    ") +
      (expired && !pending && !locked ? "" : chosen.name);
    $("#Tip").text = pending ? "正在等待服务器确认…" :
      paused ? (locked ? "已锁定，任一队员都可以继续游戏。" : "暂停不限时，仍可浏览和确认出战。") :
      locked ? "已确定出战，等待队友。" : expired ? "等待服务器分配英雄…" : "确认后锁定，超时默认盾牌守卫。";
  }
  function show(hero) {
    cards.forEach(c => c.el.SetHasClass("Focused",!!hero && c.hero === hero));
    if (!hero || chosen === hero) return;
    chosen = hero;
    guide.update(hero,true);
    portrait($("#Portrait"),hero);
    $("#Portrait").SetHasClass("SquarePortrait",hero.portrait.indexOf("npc_dota_hero_") !== 0);
    $("#ChosenName").text = hero.name;
    $("#Origin").text = hero.group+"    /    "+hero.id;
    $("#Type").text = attr[hero.stat]+"    ·    "+reach(hero)+"    ·    攻击距离 "+hero.range;
    $("#Promotion").text = hero.promotion && hero.promotion !== hero.name ? "转职    "+hero.promotion : "基础职业    "+hero.name;
    $("#ModelName").SetHasClass("HasStarter", !!hero.starter);
    $("#ModelName").text = hero.starter ? "开局获得    " + hero.starter :
      hero.scene && hero.scene.indexOf("npc_wtd_preview_") === 0 ? "原图模型   ·   " + hero.id : "替代模型   ·   " + hero.base.replace(/_/g," ").toUpperCase();
    hero.skills.forEach((s,i) => {
      const line = skillRows[i];
      line.pic.SetImage("file://{images}/spellicons/"+s[6]+".png");
      line.title.text = s[1];
      line.cost.text = s[3] === "passive" ? "被动" : kind[s[3]]+"    冷却 "+s[4]+" 秒    法力 "+s[5];
      const book = table("lessons") && WTD_LESSONS[s[0].slice(-1)];
      line.desc.text = (book ? book.level + " 级 · " + book.name + " · " + book.source + "\n" : "") + s[2];
    });
    $("#Skills").ScrollToTop();
    preview();
  }
  function refresh(target) {
    $("#HeroSearchHint").visible = !search.text.length;
    const query = normalize(search.text);
    rows = WTD_CATALOG.filter(h => (group === "全部" || group === h.group) && index[h.id].indexOf(query) >= 0);
    tabs.forEach((el,i) => el.SetHasClass("On",group === groups[i]));
    const pages = Math.ceil(rows.length/size);
    page = pages ? (page+pages)%pages : 0;
    cards.forEach((c,i) => {
      c.hero = rows[page*size+i];
      c.el.visible = !!c.hero;
      if (!c.hero) return;
      portrait(c.pic,c.hero);
      c.name.text = c.hero.name;
      c.meta.text = attr[c.hero.stat]+"  ·  "+reach(c.hero);
    });
    $("#Page").text = (pages ? page+1 : 0)+"  /  "+pages;
    $("#Count").text = "英雄名册    "+rows.length+" 人";
    show(target || rows[page*size]);
    controls();
  }
  function reset(hero) {
    group = "全部";
    if (search.text) search.text = "";
    page = hero ? Math.floor(WTD_CATALOG.indexOf(hero)/size) : 0;
    refresh(hero);
  }
  function updateDifficulty() {
    const state = table("difficulty"), mine = Game.GetLocalPlayerID();
    $("#SelectionDifficulty").visible = !!state;
    $("#SelectionChapter").text = state ? "东卷选将" : "选择英雄";
    if (!state) return;
    const level = Number(state.enabled), host = mine >= 0 && mine === Number(state.host);
    const editable = host && !!table("clock") && !expired;
    $("#DifficultyName").text = "难" + "一二三四五六七"[level] + " · " + state.id;
    $("#DifficultyHint").text = expired ? "难度已锁定" : host ? "由你调整" : "由房主调整";
    $("#DifficultyLower").enabled = editable && level > 0;
    $("#DifficultyRaise").enabled = editable && level < 6;
  }
  function updatePause() {
    if (!root.IsValid()) return;
    const state = table("pause"), clock = table("clock");
    const held = !!state && Number(state.enabled) === 1;
    const external = !held && Game.IsGamePaused();
    if (pauseRequest && state && pauseRequest.revision !== Number(state.revision)) pauseRequest = undefined;
    if (held !== paused) {
      paused = held;
      controls();
    }
    $("#Window").SetHasClass("Paused", held || external);
    $("#SelectionStatus").text = held ? "已暂停    ·    " + (state.id || "队友") + " 发起" :
      external ? "游戏已由其他方式暂停" : "全部免费    ·    可与队友同选";
    $("#SelectionPauseText").text = pauseRequest ? "正在同步…" : held ? "继续游戏" : "暂停游戏";
    $("#SelectionPause").enabled = !!state && !pauseRequest && !external && (held || !!clock && !expired) &&
      Game.GetPlayerIDsOnTeam(DOTATeam_t.DOTA_TEAM_GOODGUYS).indexOf(Game.GetLocalPlayerID()) >= 0;
    return held ? Number(state.deadline) : undefined;
  }
  function sync() {
    if (!root.IsValid()) return;
    const mine = Game.GetLocalPlayerID(), clock = table("clock"), local = table(mine);
    const remaining = updatePause();
    if (clock && clock.deadline !== undefined) {
      const duration = table("gallery") ? 600 : 90;
      const seconds = Math.min(duration,Math.max(0,Math.ceil(remaining === undefined ? Number(clock.deadline)-Game.GetGameTime() : remaining)));
      $("#Timer").text = seconds+" 秒";
      $("#Window").SetHasClass("Urgent",seconds <= 10 && !locked);
      $("#TimeLeft").style.width = (100*seconds/duration)+"%";
      if (expired !== (seconds === 0)) {
        expired = seconds === 0;
        controls();
      }
    }
    updateDifficulty();
    if (local && heroes[local.id] && !locked) {
      locked = true;
      pending = false;
      if (!rows.length || chosen !== heroes[local.id]) reset(heroes[local.id]);
      else controls();
    }
    const team = Game.GetPlayerIDsOnTeam(DOTATeam_t.DOTA_TEAM_GOODGUYS);
    slots.forEach((slot,i) => {
      const pid = team[i], player = pid !== undefined ? table(pid) : null;
      const pick = player && heroes[player.id];
      const name = pid === undefined ? "" : pid === mine ? "你" : Players.GetPlayerName(pid) || "队友 "+(i+1);
      const key = name+"|"+(pick ? pick.id : "");
      if (slot.key === key) return;
      slot.key = key;
      slot.el.SetHasClass("Picked",!!pick);
      slot.el.SetHasClass("Local",pid === mine);
      slot.pic.visible = !!pick;
      if (pick) portrait(slot.pic,pick);
      slot.name.text = name || "空位";
      slot.state.text = !name ? "" : pick ? pick.name : "选将中";
    });
    $.Schedule(0.25,sync);
  }
  groups.forEach(g => {
    const el = make("Button",$("#Tabs"),"Tab");
    make("Label",el,"",g);
    el.SetPanelEvent("onactivate",() => {
      if (blocked() || group === g) return;
      group = g;
      page = 0;
      refresh();
    });
    tabs.push(el);
  });
  for (let row=0; row<4; ++row) {
    const line = make("Panel",$("#Cards"),"CardRow");
    for (let col=0; col<5; ++col) {
      const cell = make("Panel",line,"Cell");
      const el = make("Button",cell,"Card");
      const card = {el:el,pic:make("Image",el),name:make("Label",el,"CardName"),meta:make("Label",el,"CardMeta")};
      el.SetPanelEvent("onactivate",() => {
        if (blocked() || !card.hero) return;
        show(card.hero);
        GameEvents.SendCustomGameEventToServer("wtd_voice_select",{id:card.hero.id});
        controls();
      });
      cards.push(card);
    }
    const team = make("Panel",$("#Team"),"TeamSlot");
    slots.push({el:team,pic:make("Image",team),name:make("Label",team,"Member"),state:make("Label",team,"State")});
  }
  ["Q","W","E","R"].forEach(k => {
    const el = make("Panel",$("#Skills"),"Skill");
    const header = make("Panel",el,"SkillHead"), pic = make("Image",header);
    const body = make("Panel",header,"SkillBody");
    make("Label",header,"Key",k);
    skillRows.push({pic:pic,title:make("Label",body,"SkillName"),cost:make("Label",body,"SkillCost"),desc:make("Label",el,"Description")});
  });
  search.SetMaxChars(64);
  search.SetPanelEvent("ontextentrychange",() => {
    // 工具模式重载界面时，旧输入框销毁也会发一次文本事件。
    if (!root.IsValid() || !$("#HeroSearchHint")) return;
    $("#HeroSearchHint").visible = !search.text.length;
    if (!blocked()) { page = 0; refresh(); }
  });
  search.SetPanelEvent("ontextentrysubmit",() => $.DispatchEvent("DropInputFocus"));
  $("#ResetSearch").SetPanelEvent("onactivate",() => { if (!blocked()) reset(); });
  $("#Prev").SetPanelEvent("onactivate",() => { if (!blocked()) { page--; refresh(); } });
  $("#Next").SetPanelEvent("onactivate",() => { if (!blocked()) { page++; refresh(); } });
  function difficultyButton(id,step) {
    const button = $(id);
    button.SetPanelEvent("onactivate",() => {
      if (button.enabled) GameEvents.SendCustomGameEventToServer("wtd_difficulty",{step});
    });
  }
  difficultyButton("#DifficultyLower",-1);
  difficultyButton("#DifficultyRaise",1);
  $("#SelectionPause").SetPanelEvent("onactivate",() => {
    const state = table("pause");
    if (!state || pauseRequest || !$("#SelectionPause").enabled || (Number(state.enabled) === 1) !== paused) return;
    const request = pauseRequest = {action:paused ? "resume" : "pause", revision:Number(state.revision)};
    updatePause();
    GameEvents.SendCustomGameEventToServer("wtd_selection_pause", request);
    // 网络未回执时只恢复按钮，绝不按真实时间自动继续游戏。
    $.Schedule(2, () => {
      if (root.IsValid() && pauseRequest === request) { pauseRequest = undefined; updatePause(); }
    });
  });
  CustomNetTables.SubscribeNetTableListener("wtd_selection", (_,key) => {
    if (key === "pause") updatePause();
    if (key === "difficulty" && root.IsValid()) updateDifficulty();
  });
  $("#Confirm").SetPanelEvent("onactivate",() => {
    if (blocked() || !rows.length) return;
    pending = true;
    controls();
    GameEvents.SendCustomGameEventToServer("wtd_pick",{id:chosen.id});
    $.Schedule(3,() => {
      if (!root.IsValid() || !pending) return;
      pending = false;
      controls();
      if (!expired) $("#Tip").text = "暂未收到确认，请重试。";
    });
  });
  const saved = table(Game.GetLocalPlayerID());
  reset(saved && heroes[saved.id]);
  sync();
})();
