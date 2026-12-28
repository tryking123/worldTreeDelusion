import type {Kits} from "./types";

// 隐藏继承职业只由 I09L 获得，不进入初始选将池。
export const kits:Kits={
  U006:[
    {mode:"self",icon:"axe_berserkers_call",cd:13, jobCd: 4.5,mana:20,desc:"将周围敌人拖到前方并眩晕 2 秒，造成当前生命 35% 与当前法力 400% 的伤害。转职后冷却 4.5 秒。",
      cast:c=>{
        const p=c.toward(c.o,c.o,110);
        for(const t of c.enemies(c.o,600)) {
          c.move(t,p);c.buff(t,2,{stun:true});c.hit(t,c.h.GetHealth()*.35+c.h.GetMana()*4);
        }
        c.fx(p,440,"earth");
        if(c.job) {c.mark("job");}
      }},
    {mode:"self",icon:"bloodseeker_bloodrage",cd:1,mana:0,desc:"开关血气。每秒消耗 3% 生命与 4% 法力，烧伤附近敌人，伤害为当前生命 5% 加法力 70%。血罗刹改为扣除敌方生命。",
      cast:c=>{c.s.blood=c.s.blood===1?0:1;c.s.bloodAt=0;},
      tick:c=>{
        if(c.s.blood!==1 || c.now<(c.s.bloodAt ?? 0)) return;
        c.s.bloodAt=c.now+1;
        const h=c.h,cost=h.GetMaxMana()*.04,life=h.GetMaxHealth()*.03;
        if(h.GetMana()<cost || (!c.job && h.GetHealth()<=life+1)) {c.s.blood=0;return;}
        const damage=h.GetHealth()*.05+h.GetMana()*.7;
        h.SpendMana(cost,c.a);
        if(!c.job) h.SetHealth(Math.max(1,Math.floor(h.GetHealth()-life)));
        for(const u of c.enemies(c.o,450)) {
          if(c.job) c.hit(u,u.GetHealth()*.03,"pure");
          c.hit(u,damage);
        }
        c.fx(c.o,450,"blood");
      }},
    {mode:"passive",icon:"bloodseeker_thirst",desc:"每次攻击回复自身 2% 最大生命。",hit:c=>c.heal(c.h,c.h.GetMaxHealth()*.02)},
    {mode:"passive",icon:"axe_counter_helix",desc:"获得 300 力量，前五转每转再增加 140 力量。",growth:c=>{
      c.buff(c.h,-1,{str:300+140*Math.min(5,c.rebirth)},"asura");
      if(c.rebirth>0) c.mark("rebirth");
    }},
  ],
};
