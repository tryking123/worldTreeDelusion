"use strict";
// 仅在显式启动的工具验收局中，同时预览同一批真实英雄和选人模型。
(function() {
  const root = $.GetContextPanel();
  const list = [];
  let current = -1, built = false;
  function start() {
    if (built || !root.IsValid() || !CustomNetTables.GetTableValue("wtd_selection","gallery")) return;
    if (!Game.GameStateIs(DOTA_GameState.DOTA_GAMERULES_STATE_GAME_IN_PROGRESS)) {
      $.Schedule(.5,start); return;
    }
    built = true;
    const heroes = WTD_CATALOG.concat(WTD_INHERITED);
    const page = i => GameEvents.SendCustomGameEventToServer("wtd_gallery_step",{page:i});
    const gallery = $.CreatePanel("Panel",root,"Gallery");
    gallery.style.width = "100%"; gallery.style.height = "490px";
    gallery.style.flowChildren = "right"; gallery.hittest = false;
    const bar = $.CreatePanel("Panel",root,"GalleryBar");
    bar.style.horizontalAlign = "center"; bar.style.marginTop = "494px"; bar.style.flowChildren = "right";
    const button = (caption,fn) => {
      const b = $.CreatePanel("Button",bar,"");
      b.style.backgroundColor = "#173532"; b.style.padding = "4px 20px"; b.style.marginRight = "6px";
      const t = $.CreatePanel("Label",b,""); t.text = caption; t.style.color = "#ffde94"; t.hittest = false;
      b.SetPanelEvent("onactivate",fn);
    };
    for(let i=0;i<7;i++){
      const card=$.CreatePanel("Panel",gallery,"");
      card.style.width="14.28%"; card.style.height="100%"; card.style.flowChildren="down";
      card.style.backgroundColor="#102b28"; card.style.border="1px solid #51796e";
      const scene=$.CreatePanel("Panel",card,"");
      scene.style.width="100%"; scene.style.height="383px";
      const name=$.CreatePanel("Label",card,""); name.style.color="#fbe4b1"; name.style.horizontalAlign="center";
      const icons=$.CreatePanel("Panel",card,""); icons.style.horizontalAlign="center";icons.style.flowChildren="right";
      const imgs=[];
      for(let j=0;j<5;j++){
        const img=$.CreatePanel("Image",icons,"");img.style.width="48px";img.style.height="48px";imgs.push(img);
      }
      list.push({card,scene,name,imgs});
    }
    for(let n=0;n<Math.ceil(heroes.length/7);n++) button(String(n+1),()=>page(n));
    button("收起",()=>{
      gallery.visible=false;bar.visible=false;gallery.RemoveAndDeleteChildren();page(-1);GameUI.SetCameraDistance(1134);
      GameUI.SetCameraTargetPosition(Entities.GetAbsOrigin(Players.GetPlayerHeroEntityIndex(0)),.1);
    });
    GameEvents.Subscribe("wtd_gallery_state", e=>{
      if(!root.IsValid())return;
      current=Number(e.page);
      list.forEach((v,i)=>{
        const h=heroes[current*7+i];
        v.card.visible=!!h;
        if(!h)return;
        v.scene.RemoveAndDeleteChildren();
        const preview=$.CreatePanelWithProperties("DOTAScenePanel",v.scene,"",{
          unit:h.scene,environment:"full_body","pin-fov":"horizontal",drawbackground:"false",allowrotation:"true",antialias:"true",
          particleonly:"false",light:"light_hero",renderdeferred:"false"
        });
        preview.style.width="100%";preview.style.height="100%";preview.style.washColor=h.tint;
        v.name.text=h.id+"   "+h.name;
        v.imgs[0].SetImage("file://{images}/heroes/"+h.portrait+".png");
        h.skills.forEach((s,j)=>v.imgs[j+1].SetImage("file://{images}/spellicons/"+s[6]+".png"));
      });
      GameUI.SetCameraDistance(1100);
      GameUI.SetCameraTargetPosition([e.x,e.y+275,e.z],0);
    });
    page(0);
  }
  CustomNetTables.SubscribeNetTableListener("wtd_selection",(k,key)=>{if(key==="gallery")start();});
  start();
})();
