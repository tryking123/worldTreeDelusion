"use strict";
// 两个面板共享只读资料。基础页沿用各自的施法、改键和选将逻辑。
var WtdSkillGuide = function (tabs, body, change) {
  const buttons = [], labels = [];
  let current = 0, hero, shown, last, lastPage = -1;
  function make(type, parent, cls, text) {
    const node = $.CreatePanel(type,parent,"");
    node.AddClass(cls);
    if (text) node.text = text;
    node.hittest = type === "Button";
    return node;
  }
  let progress, lastState;
  function card(row) {
    const block = make("Panel",body,"GuideEntry");
    const head = make("Panel",block,"GuideHead");
    make("Image",head,"GuideIcon").SetImage("file://{images}/" + row.icon + ".png");
    const title = make("Panel",head,"GuideTitle");
    make("Label",title,"GuideName",row.name);
    make("Label",title,"GuideKind",row.kind + "    ·    " + row.ids.join(" / "));
    const entry = row.ids[0] === "I08C", rank = progress && Number(progress.rebirth || 0);
    const job = row.kind === "专属被动" || row.kind === "转职";
    let status = job ? "转职解锁" : row.kind === "转生" ? "转生成长" : "技能联动";
    if (progress) status = job ? (Number(progress.job) ? "已转职" : "待转职") :
      row.kind === "转生" ? (rank + " / 6 转") : "触发技";
    const tag = make("Label",head,"GuideState",status);
    tag.SetHasClass("GuideLive",!job || !!(progress && Number(progress.job)));
    tag.SetHasClass("GuidePart",job && !(progress && Number(progress.job)));
    const when = progress && entry && progress.next ? "下次转生 · " + progress.next :
      (progress && row.kind === "转职" && progress.task ? progress.task : row.condition);
    make("Label",block,"GuideWhen",when);
    make("Label",block,"GuideDesc",row.desc);
  }
  function update(data, active, info) {
    progress = info;
    const state = info && [info.rebirth,info.job,info.task].join("|");
    hero = data;
    shown = active;
    tabs.visible = active;
    body.visible = active && current !== 0;
    if (!active || (hero === last && current === lastPage && state === lastState)) return current === 0;
    last = hero; lastState = state;
    lastPage = current;
    const sections = [hero.skills,
      hero.extras.filter(r => r.kind === "转生" || r.kind === "转职"),
      hero.extras.filter(r => r.kind === "专属被动").concat(hero.extras.filter(r => r.kind === "组合分支"))];
    buttons.forEach((b,i) => {
      b.SetHasClass("GuideOn",i === current);
      labels[i].text = ["基础招式","转生与转职","专属与联动"][i] + "  " + sections[i].length;
    });
    if (current !== 0) {
      body.RemoveAndDeleteChildren();
      sections[current].forEach(card);
      body.ScrollToTop();
    }
    return current === 0;
  }
  tabs.RemoveAndDeleteChildren();
  for (let i = 0; i < 3; i++) {
    const b = make("Button",tabs,"GuideTab");
    buttons.push(b);
    labels.push(make("Label",b,"GuideLabel"));
    b.SetPanelEvent("onactivate",() => {
      if (!shown || !hero || current === i) return;
      current = i;
      change(update(hero,true,progress));
    });
  }
  return {update};
};
