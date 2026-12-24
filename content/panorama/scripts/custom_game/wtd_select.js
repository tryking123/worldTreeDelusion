"use strict";
(function () {
  const root = $.GetContextPanel();
  const groups = ["全部","常规","口令","积分","专属","限定"];
  const attr = {"力":"力量","敏":"敏捷","智":"智力"};
  const kind = {passive:"被动",point:"地点",enemy:"敌方",self:"自身",both:"单位",ally:"友方",auto:"右键切换"};
  const size = 24;
  let group = "全部", page = 0, chosen = WTD_CATALOG[0], rows = [], locked = false;
  const tabs = [], cards = [], skillRows = [];
  function make(tag, parent, cls, text) {
    const panel = $.CreatePanel(tag, parent, "");
    if (cls) panel.AddClass(cls);
    if (text) panel.text = text;
    return panel;
  }
  function portrait(panel, hero) {
    panel.SetImage("file://{images}/heroes/npc_dota_hero_" + hero.base + ".png");
  }
  function show(hero) {
    if (!hero) return;
    chosen = hero;
    cards.forEach(c => c.el.SetHasClass("Focused", c.hero === chosen));
    portrait($("#Portrait"), chosen);
    $("#ChosenName").text = hero.name;
    $("#Origin").text = (hero.group==="常规" ? "常规英雄" : "原图"+hero.group) + "   ·   免费";
    $("#Type").text = attr[hero.stat]+"   /   "+(hero.range>200?"远程":"近战")+"  "+hero.range+
      (hero.promotion!==hero.name?"   /   转职名  "+hero.promotion:"");
    hero.skills.forEach((s, i) => {
      const line = skillRows[i];
      line.pic.SetImage("file://{images}/spellicons/"+s[6]+".png");
      line.title.text = s[1];
      line.cost.text = s[3]==="passive" ? "被动" : kind[s[3]]+"   "+s[4]+"秒   "+s[5]+"法";
      line.desc.text = s[2];
    });
    $("#ConfirmText").text = (locked?"已选择    ":"选择    ") + hero.name;
  }
  function refresh() {
    rows = WTD_CATALOG.filter(h => group==="全部" || group===h.group);
    tabs.forEach((el,i) => el.SetHasClass("On",group===groups[i]));
    const pages = Math.ceil(rows.length/size);
    page = (page + pages) % pages;
    cards.forEach((c,i) => {
      c.hero = rows[page*size+i];
      c.el.visible = !!c.hero;
      if (!c.hero) return;
      portrait(c.pic, c.hero);
      c.name.text = c.hero.name;
      c.meta.text = c.hero.group+"   ·   "+attr[c.hero.stat];
    });
    $("#Page").text = (page+1)+"  /  "+pages;
    $("#Count").text = "英雄名册    "+rows.length+" 人";
    $("#Prev").enabled = $("#Next").enabled = pages>1;
    show(rows[page*size]);
  }
  function update() {
    if (!root.IsValid()) return;
    const mine=Game.GetLocalPlayerID();
    const table=k => CustomNetTables.GetTableValue("wtd_selection",String(k));
    const clock=table("clock"), local=table(mine);
    if (clock) $("#Timer").text = Math.max(0,Math.ceil(clock.deadline-Game.GetGameTime()))+"s";
    if(local && local.id && !locked) {
      locked=true;
      $("#Confirm").enabled=false;
      show(WTD_CATALOG.filter(h=>h.id===local.id)[0]);
      $("#Tip").text="已确认出战，等待其余队友。";
    }
    const team=[];
    Game.GetPlayerIDsOnTeam(DOTATeam_t.DOTA_TEAM_GOODGUYS).forEach(pid=>{
      const val=table(pid);
      const pick=val && WTD_CATALOG.filter(h=>h.id===val.id)[0];
      team.push((pid===mine?"你":"队友 "+(pid+1))+" · "+(pick?pick.name:"选将中"));
    });
    $("#Team").text=team.join("       ");
    $.Schedule(0.25,update);
  }
  groups.forEach(g => {
    const el=make("Button",$("#Tabs"),"Tab");
    make("Label",el,"",g);
    el.SetPanelEvent("onactivate",()=>{if(!locked){group=g;page=0;refresh();}});
    tabs.push(el);
  });
  for(let i=0;i<size;i++) {
    const el=make("Button",$("#Cards"),"Card");
    const card={el:el,pic:make("Image",el),name:make("Label",el,"CardName"),meta:make("Label",el,"CardMeta")};
    el.SetPanelEvent("onactivate",()=>{if(!locked) show(card.hero);});
    cards.push(card);
  }
  ["Q","W","E","R"].forEach(k=>{
    const el=make("Panel",$("#Skills"),"Skill");
    const side=make("Panel",el,"Key");
    const pic=make("Image",side);
    make("Label",side,"",k);
    const body=make("Panel",el,"SkillBody"), heading=make("Panel",body,"SkillHead");
    skillRows.push({pic:pic,title:make("Label",heading,"SkillName"),cost:make("Label",heading,"SkillCost"),desc:make("Label",body,"Description")});
  });
  $("#Prev").SetPanelEvent("onactivate",()=>{if(!locked){page--;refresh();}});
  $("#Next").SetPanelEvent("onactivate",()=>{if(!locked){page++;refresh();}});
  $("#Confirm").SetPanelEvent("onactivate",()=>{
    if(locked) return;
    GameEvents.SendCustomGameEventToServer("wtd_pick",{id:chosen.id});
    $("#Tip").text="正在确认 "+chosen.name+" …";
  });
  $("#Tip").text="选择一名英雄查看四招，确认后锁定。超时将选择盾牌守卫。";
  refresh();
  update();
})();
